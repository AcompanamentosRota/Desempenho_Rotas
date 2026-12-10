"""
payload.py — Monta o payload.json (base do mês) a partir das Fontes normalizadas.

O formato é exatamente o que o front lê (frontend/js/main.js -> aplicaPayload):
mesmas chaves, mesma ordem, mesmos índices de SEGS/DIAS e mesmas fórmulas
(modelo.py). Não grava nada: devolve um dict pronto para saida.gravar().

Cobertura (COBERTOS e o real de cada indicador) conta para a rota da venda, mesmo de cliente
transferido ou desativado; no KS TT, só PVs dos segmentos elegíveis (M.SEGMENTOS_KS_TT).
O online.json segue a mesma regra (online_ks_tt).

Volume (critério do SAC, modelo.indicador_volume): meta = Meta NEG, real = Vol Real, tendência =
Vol Real + Neg Restante. No fechamento do mês (FECHAMENTO = true) todo o payload é do mês anterior:
sem tendência e sem meta do dia, Venda Zero indisponível.

Clientes em rotas EV* (Fontes.eventuais): uma rota oculta por gerência (M.rota_eventuais), sem clientes, só com o
Real de volume e de cobertura (meta 0; ICS GC, Novos Negócios e Todos a Bordo), numa supervisão própria
(M.sv_eventuais); em VIRTUAIS_ROTAS e EVENTUAIS_ROTAS.

Chaves opcionais no fim (o front ignora as que não conhece): MES_ANTERIOR (mes_anterior.py), depois delas
PRE_VENDA e MES_ANT_CHEIO (caderno.py, Caderno de Vendas), CADERNO_ITENS (caderno_itens.py, os itens da
planilha de segmentação, que também acrescenta os itens no FIM das tabelas de índice das duas) e, por último,
GERENTE_NOMES e CADERNO_CLIENTES (caderno_clientes.py, o caderno do vendedor: uma linha por cliente da agenda
de hoje; a CADERNO_CLIENTES não existe no fechamento nem em dia não útil) e, por último, COBERTOS_CADERNO
(quem já comprou no mês nos itens de cobertura da Prêmia Band que não são do painel, Etapa A de 09/12/2026).
"""
from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import replace

from . import calendario as calmod
from . import mapeamento as M
from . import caderno, caderno_clientes, caderno_itens, mes_anterior, modelo, volume_cliente_itens
from .texto import limpar, normalizar
from .tipos import Cliente, Fontes, Online


class TabelaIndice:
    """SEGS / DIAS: lista cujo índice vai dentro de cada cliente. Só cresce no fim."""

    def __init__(self, inicial: list[str]):
        self.valores = list(inicial)
        self._pos = {normalizar(v): i for i, v in enumerate(self.valores)}

    def indice(self, valor: str) -> int:
        chave = normalizar(valor)
        if chave not in self._pos:
            self._pos[chave] = len(self.valores)
            self.valores.append(limpar(valor))
        return self._pos[chave]


def _mais_comum(valores: list[str]) -> str:
    valores = [v for v in valores if v]
    return Counter(valores).most_common(1)[0][0] if valores else ""


def _ordem_gc(gcs: set[str]) -> list[str]:
    fixas = [g for g in M.GC_ATIVAS if g in gcs]
    return fixas + sorted(gcs - set(fixas))


def _indices_ks_tt(segs: list[str]) -> set[int]:
    return {i for i, s in enumerate(segs) if normalizar(s) in M.SEGMENTOS_KS_TT}


def _filtra_ks_tt(por_ind: dict[str, set[int]], seg_roster: dict[int, int], ks_tt: set[int],
                  segmento_venda: dict[int, str]) -> dict[str, set[int]]:
    """KS TT só com PVs dos segmentos elegíveis; os demais indicadores passam inteiros. A meta não passa por aqui.

    O segmento é o da base (roster da rota: índice de SEGS); para quem saiu dela, o da venda.
    """
    def elegivel(pv: int) -> bool:
        if pv in seg_roster:
            return seg_roster[pv] in ks_tt
        return normalizar(segmento_venda.get(pv)) in M.SEGMENTOS_KS_TT

    return {k: {pv for pv in pvs if elegivel(pv)} if k == "KS TT" else set(pvs) for k, pvs in por_ind.items()}


def sem_incentivo(por_ind: dict) -> list[set]:
    """Clientes por indicador sem as chaves INC do incentivo: "qualquer compra hoje" (revertido da Venda Zero, sem
    compra hoje) continua só com os 17 agrupadores do painel."""
    return [v for k, v in por_ind.items() if k not in M.INDICADORES_INCENTIVO]


def _rotas_com_meta_incentivo(p: dict | None) -> dict[str, set[str]]:
    """{rota: chaves INC com meta} pelo payload (sem payload: nenhuma)."""
    out: dict[str, set[str]] = {}
    for svs in (p or {}).get("DATA", {}).values():
        for rotas in svs.values():
            for r, d in rotas.items():
                out[r] = {k for k in M.INDICADORES_INCENTIVO if not (d["indicators"].get(k) or {"unavailable": True})["unavailable"]}
    return out


def online_ks_tt(o: Online, p: dict | None, segmento_venda: dict[int, str]) -> Online:
    """Online por indicador com a mesma regra do COBERTOS, pelo roster do payload `p`
    (sem payload, vale só o segmento da venda). As chaves INC do incentivo só nas rotas com meta do item no payload.

    QUALQUER (revertido do Venda Zero, sem compra hoje) continua com todo PV que comprou hoje (nos 17 agrupadores).
    """
    ks_tt = _indices_ks_tt(p["SEGS"]) if p else set()
    com_meta = _rotas_com_meta_incentivo(p)
    clientes, qualquer = {}, dict(o.qualquer)
    for r, por_ind in o.clientes.items():
        seg_roster = {c[0]: c[2] for c in p["CLIENT_ROSTER"].get(r, [])} if p else {}
        clientes[r] = {k: v for k, v in _filtra_ks_tt(por_ind, seg_roster, ks_tt, segmento_venda).items()
                       if k not in M.INDICADORES_INCENTIVO or k in com_meta.get(r, ())}
        qualquer[r] = set(o.qualquer.get(r, set())).union(*sem_incentivo(por_ind))
    return replace(o, clientes=clientes, qualquer=qualquer)


def montar_payload(f: Fontes) -> dict:
    cal = f.cal
    segs, dias = TabelaIndice(M.SEGS_INICIAL), TabelaIndice(M.DIAS_INICIAL)

    # ---- clientes por rota (sem duplicar PV) e árvore GC > SV > rota
    por_rota: dict[str, dict[int, Cliente]] = defaultdict(dict)
    for c in f.clientes:
        por_rota[c.rota].setdefault(c.pv, c)

    info_rota = {}
    nomes_sv: dict[str, list[str]] = defaultdict(list)
    for r in sorted(por_rota):
        cs = list(por_rota[r].values())
        gc = _mais_comum([c.gc for c in cs])
        sv = _mais_comum([c.sv for c in cs])
        info_rota[r] = (gc, sv, _mais_comum([c.consultor for c in cs]))
        nomes_sv[sv] += [c.nome_sv for c in cs]
    # rota oculta com o Real dos clientes em rotas EV* (sem clientes; supervisão própria, que nunca aparece)
    for r, gc in sorted(f.eventuais.items()):
        info_rota[r] = (gc, M.sv_eventuais(gc), "")
        nomes_sv[M.sv_eventuais(gc)] += []
        por_rota[r] = {}
    rotas = sorted(por_rota)

    arvore: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    for r in rotas:
        gc, sv, _ = info_rota[r]
        arvore[gc][sv].append(r)
    ordem_gc = _ordem_gc(set(arvore))

    roster, clientes_hoje, visitas_geral = {}, {}, {}
    for r in rotas:
        cs = sorted(por_rota[r].values(), key=lambda c: c.pv)
        roster[r] = [[c.pv, c.nome, segs.indice(c.segmento), dias.indice(c.dia_visita), 1 if c.visita_hoje else 0]
                     for c in cs]
        clientes_hoje[r] = [linha for linha in roster[r] if linha[4] == 1]
        visitas_geral[r] = len(clientes_hoje[r])

    ks_tt = _indices_ks_tt(segs.valores)
    # incentivo: a rota oculta das EV* só soma o item na gerência com alguma rota com meta dele (as BARRACUDA não têm
    # meta de Heineken: lá o item continua sem meta, e a Diretoria fecha com as linhas das gerências)
    inc_da_gc = {gc: {k for rs in arvore[gc].values() for r in rs for k in M.INDICADORES_INCENTIVO
                      if f.metas.get(r, {}).get(k)} for gc in arvore}

    # ---- Venda Zero (revertido = cliente com venda online hoje)
    vz_ativo = f.vendazero is not None
    vendazero_clientes, revertido_hoje, oportunidade_hoje = {}, {}, {}
    for r in rotas:
        qualquer = f.online.qualquer.get(r, set()) | set().union(*sem_incentivo(f.online.clientes.get(r, {})))
        lista = []
        for e in sorted((f.vendazero or {}).get(r, []), key=lambda e: (e.pv, e.tipo)):
            lista.append({
                "pv": e.pv, "nome": e.nome, "dia": e.dia, "hoje": 1 if e.hoje else 0, "tipo": e.tipo,
                "vdz": e.vdz, "metaComodato": modelo._r1(e.meta_comodato), "volume": modelo._r1(e.volume),
                "dif": modelo._r1(e.meta_comodato - e.volume), "revertido": e.pv in qualquer,
            })
        if lista:
            vendazero_clientes[r] = lista
        revertido_hoje[r] = sum(e["vdz"] for e in lista if e["revertido"])
        oportunidade_hoje[r] = sum(e["vdz"] for e in lista if e["hoje"] == 1 and not e["revertido"])

    # ---- nós por rota
    data: dict = {}
    cobertos_out, oportunidades, sem_compra_hoje, sem_compra_mes, visitas_sem = {}, {}, {}, {}, {}
    volume_cliente, redes_out, comodato_out, comodato_cliente = {}, {}, {}, {}
    for gc in ordem_gc:
        data[gc] = {}
        for sv in sorted(arvore[gc]):
            data[gc][sv] = {}
            for r in sorted(arvore[gc][sv]):
                lista_roster = roster[r]
                pvs_roster = {c[0] for c in lista_roster}
                cob = _filtra_ks_tt(f.cobertos.get(r, {}), {c[0]: c[2] for c in lista_roster}, ks_tt,
                                    f.segmento_venda)

                # compras do mês (rota sem nenhuma venda no mês = sem dado); sem compra no mês = roster - comprou
                # (mesmo tamanho de semCompra; contém o SEM_COMPRA_HOJE)
                if r in f.compraram:
                    comprou = f.compraram[r] & pvs_roster
                    n_comp = len(comprou)
                    sch = [c[0] for c in clientes_hoje[r] if c[0] not in comprou]
                    sem_compra_hoje[r], visitas_sem[r] = sch, len(sch)
                    sem_compra_mes[r] = sorted(pvs_roster - comprou)
                else:
                    n_comp = None
                    sem_compra_hoje[r], visitas_sem[r] = None, None
                    sem_compra_mes[r] = None

                ind = {}
                metas_rota = f.metas.get(r, {})
                # "rota tem meta" (real informado nos indicadores sem meta) continua só pelo ICS/NN, sem o incentivo
                tem_meta_cob = any(k not in M.INDICADORES_INCENTIVO for k in metas_rota)
                # rota oculta dos clientes em rotas EV*: cobertura só com o Real (meta 0), em todos os itens
                eventual = r in f.eventuais
                for k in M.INDICADORES_COBERTURA:
                    n = len(cob.get(k, ()))
                    ind[k] = (modelo.cobertura_eventuais(n, cal) if eventual else
                              modelo.indicador_cobertura(metas_rota.get(k), n, cal, rota_tem_meta=tem_meta_cob))
                ind["IMPERDOAVEIS"] = modelo.cobertura_indisponivel()
                vz_lista = vendazero_clientes.get(r, [])
                ind["VENDAZERO"] = modelo.indicador_vendazero(
                    f.vz_meta.get(r) if vz_ativo else None, sum(e["vdz"] for e in vz_lista),
                    revertido_hoje[r], oportunidade_hoje[r])
                vol_online = f.online.volume.get(r)
                # volume extra (Del Valle Frut): só quando a montagem trouxe o dado (gerências de M.VOLUME_EXTRA)
                extras = [k for k in M.INDICADORES_VOLUME_EXTRA if k in f.volume.get(r, {})]
                ks_vol = M.INDICADORES_VOLUME + extras

                def volume_ind(k):
                    v = f.volume.get(r, {}).get(k)
                    sem_dado = bool(v is not None and v.meta is not None and round(v.real, 1) == 0
                                    and vol_online is not None and k not in vol_online)
                    return modelo.indicador_volume(v, cal, sem_dado)

                for k in M.INDICADORES_VOLUME:
                    ind[k] = volume_ind(k)
                # incentivo (chaves INC): como o ICS. Meta AUSENTE (rota sem linha de meta do item na fonte) = indisponível
                # com meta e real null; meta 0 (linha com META_COBERTURA 0) = meta 0 e o Real, como os itens do ICS
                # (PN-50, 11/11/2026; antes o `if meta` jogava o Real dessas rotas fora). A oculta das EV*: só o Real,
                # na gerência com meta do item. O volume extra continua no fim do nó
                for k in M.INDICADORES_INCENTIVO:
                    meta, n = metas_rota.get(k), len(cob.get(k, ()))
                    ind[k] = (modelo.cobertura_eventuais(n if k in inc_da_gc[gc] else 0, cal) if eventual else
                              modelo.cobertura_indisponivel() if meta is None else modelo.indicador_cobertura(meta, n, cal))
                for k in extras:
                    ind[k] = volume_ind(k)
                inc_com_meta = [k for k in M.INDICADORES_INCENTIVO if not ind[k]["unavailable"]]

                data[gc][sv][r] = {
                    "consultor": info_rota[r][2],
                    "baseTotal": len(lista_roster),
                    "baseKsTt": sum(1 for c in lista_roster if c[2] in ks_tt),
                    "compraram": n_comp,
                    "semCompra": None if n_comp is None else len(lista_roster) - n_comp,
                    "indicators": ind,
                }

                # incentivo: Real e oportunidades só nas rotas com o item disponível (meta > 0 ou meta 0)
                cobertos_out[r] = {k: sorted(cob[k]) for k in M.INDICADORES_COBERTURA + inc_com_meta if cob.get(k)}
                op = {}
                for k in M.INDICADORES_COBERTURA + inc_com_meta:
                    ja = cob.get(k, set())
                    op[k] = sum(1 for c in clientes_hoje[r]
                                if c[0] not in ja and (k != "KS TT" or c[2] in ks_tt))
                oportunidades[r] = op

                vc = f.volume_cliente.get(r, {})
                volume_cliente[r] = {
                    str(c[0]): [modelo.bloco_volume_cliente(*vc[c[0]][k], cal.pace_ontem_pct)
                                if c[0] in vc and k in vc[c[0]] else None
                                for k in ks_vol]
                    for c in lista_roster
                }

                redes: dict[str, list[int]] = defaultdict(list)
                for cl in sorted(por_rota[r].values(), key=lambda c: c.pv):
                    if cl.rede:
                        redes[cl.rede].append(cl.pv)
                redes_out[r] = {nome: {"nome": nome, "clientes": pvs} for nome, pvs in sorted(redes.items())}

                ativos = f.comodato_ativos.get(r)
                if ativos:
                    comodato_out[r] = {str(pv): n for pv, n in sorted(ativos.items())}
                # Desempenho GDM e tag de geladeira: só clientes do roster (os que a busca encontra)
                cc = {str(pv): [modelo._r1(m), modelo._r1(real), sit, n]
                      for pv, (m, real, sit, n) in sorted(f.comodato_cliente.get(r, {}).items()) if pv in pvs_roster}
                if cc:
                    comodato_cliente[r] = cc

    fontes = dict(M.FONTES_PADRAO)
    fontes["vendazero"] = vz_ativo
    rotas_ord = [r for gc in data for sv in data[gc] for r in data[gc][sv]]

    def por_ordem(d: dict) -> dict:
        return {r: d[r] for r in rotas_ord if r in d}

    payload = {
        "MES_LABEL": cal.mes_label,
        "TOTAL_DIAS_UTEIS": cal.total_dias_uteis,
        "DIA_ONTEM": cal.dia_ontem,
        "DIA_HOJE": cal.dia_hoje,
        "PACE_ONTEM_PCT": cal.pace_ontem_pct,
        "SEMANA_NUM": cal.semana_num,
        "SEMANA_TIPO": cal.semana_tipo,
        "DIA_SEMANA": cal.dia_semana,
        "GC_ATIVAS": ordem_gc,
        "NOME_SUPERVISOR": {sv: _mais_comum(nomes_sv[sv]) for gc in data for sv in data[gc]},
        "DATA": data,
        "LABELS": M.LABELS,
        "GROUPS": M.GROUPS,
        "COV_GRUPO": M.COV_GRUPO,
        "LABELS_CURTO": M.LABELS_CURTO,
        "SEGS": segs.valores,
        "DIAS": dias.valores,
        "CLIENT_ROSTER": por_ordem(roster),
        "CLIENTES_HOJE": por_ordem(clientes_hoje),
        "OPORTUNIDADES_DIA": por_ordem(oportunidades),
        "VISITAS_DIA": {"geral": por_ordem(visitas_geral), "semCompra": por_ordem(visitas_sem)},
        "COBERTOS": por_ordem(cobertos_out),
        "SEM_COMPRA_HOJE": por_ordem(sem_compra_hoje),
        "VENDAZERO_CLIENTES": por_ordem(vendazero_clientes),
        "COMODATO_ATIVOS": por_ordem(comodato_out),
        "REVERTIDO_HOJE": por_ordem(revertido_hoje),
        "OPORTUNIDADE_HOJE": por_ordem(oportunidade_hoje),
        "VOLUME_CLIENTE": por_ordem(volume_cliente),
        "REDES_CLIENTE": por_ordem(redes_out),
        "FONTES": fontes,
        "FECHAMENTO": cal.fechamento,
        "GC_NOMES": M.GC_NOMES,
        "NEUTRALIZA_ROTAS": M.NEUTRALIZA_ROTAS,
        # as rotas ocultas dos clientes em rotas EV* também vão em VIRTUAIS_ROTAS: o front as esconde como as virtuais
        "VIRTUAIS_ROTAS": M.VIRTUAIS_ROTAS + sorted(f.eventuais),
        "EVENTUAIS_ROTAS": sorted(f.eventuais),
        "OCULTAS": M.OCULTAS,
        "GC_SEM_OCULTAS": M.GC_SEM_OCULTAS,
        "VOLUME_EXTRA": M.VOLUME_EXTRA,
        "COMODATO_CLIENTE": por_ordem(comodato_cliente),
        # último dia útil fechado (o dia útil DIA_ONTEM do mês de referência): AAAA-MM-DD e "sexta-feira" (Painel de Ritmo)
        "DATA_ONTEM": cal.data_ontem.isoformat() if cal.data_ontem else None,
        "DIA_ONTEM_NOME": calmod.nome_dia(cal.data_ontem),
        # clientes do roster sem compra no mês (PVs em ordem crescente; None = rota sem dado), como o SEM_COMPRA_HOJE
        "SEM_COMPRA_MES": por_ordem(sem_compra_mes),
    }
    # mês anterior no mesmo dia útil (só Volume; opcional): fica fora sem o dado ou com valor inválido
    if f.mes_anterior is not None:
        chave, aviso = mes_anterior.chave(f.mes_anterior, rotas_ord, f.eventuais)
        if chave is not None:
            payload[M.CHAVE_MES_ANTERIOR] = chave
        if aviso:
            f.avisos.append(aviso)
    # Caderno de Vendas (as duas últimas chaves, opcionais): pré-venda do último dia útil fechado e mês anterior
    # INTEIRO. O `null` segue a disponibilidade do indicador na rota (o que o payload acabou de montar) e o KS TT
    # da cobertura passa pelo mesmo _filtra_ks_tt dos COBERTOS, com o segmento do roster e, fora dele, o da venda.
    def filtra_cob(r: str, por_ind: dict, segmentos: dict) -> dict:
        return _filtra_ks_tt(por_ind, {c[0]: c[2] for c in roster.get(r, [])}, ks_tt,
                             {**segmentos, **f.segmento_venda})

    if f.caderno is not None:
        disponiveis = {r: {k for k, b in d["indicators"].items() if not b.get("unavailable")}
                       for gc in data for sv in data[gc] for r, d in data[gc][sv].items()}
        pre, cheio, avisos_cad = caderno.chaves(f.caderno, rotas_ord, f.eventuais, disponiveis, filtra_cob)
        if pre is not None:
            payload[M.CHAVE_PRE_VENDA] = pre
        if cheio is not None:
            payload[M.CHAVE_MES_ANT_CHEIO] = cheio
        f.avisos += avisos_cad
    # itens da planilha de segmentação (a ÚLTIMA chave; nenhuma tela lê ainda). Com a chave montada, os itens com
    # agrupador vão também no FIM das tabelas de índice da PRE_VENDA e da MES_ANT_CHEIO, com o `null` seguindo a
    # disponibilidade deles aqui; sem a chave, as duas ficam com as posições de sempre.
    if f.caderno_itens is not None:
        itens, avisos_itens = caderno_itens.chave(f.caderno_itens, cal, rotas_ord, f.eventuais, filtra_cob)
        if itens is not None:
            payload[M.CHAVE_CADERNO_ITENS] = itens
            avisos_itens += caderno_itens.acrescentar(
                payload.get(M.CHAVE_PRE_VENDA), payload.get(M.CHAVE_MES_ANT_CHEIO), f.caderno_itens, rotas_ord,
                f.eventuais, caderno_itens.disponiveis(itens), filtra_cob)
        f.avisos += avisos_itens
    # caderno do vendedor: GERENTE_NOMES (nome do gerente comercial de cada gerência, cabeçalho da folha) e, por
    # último, CADERNO_CLIENTES (uma linha por cliente da agenda de hoje). Nenhuma tela lê ainda. No fechamento e
    # em dia não útil a CADERNO_CLIENTES não existe (não há meta do dia); a GERENTE_NOMES continua.
    if f.caderno_clientes is not None:
        gerentes = caderno_clientes.gerente_nomes(f.caderno_clientes)
        if gerentes:
            payload[M.CHAVE_GERENTE_NOMES] = gerentes
        clientes, avisos_cli = caderno_clientes.chave(
            f.caderno_clientes, cal, rotas_ord, clientes_hoje, {r: info_rota[r][0] for r in rotas_ord},
            set(payload["VIRTUAIS_ROTAS"]))
        if clientes is not None:
            payload[M.CHAVE_CADERNO_CLIENTES] = clientes
        f.avisos += avisos_cli
    # compra do MÊS por cliente dos itens de cobertura da Prêmia Band que não são do painel (Etapa A,
    # 09/12/2026): a ÚLTIMA chave, no molde do COBERTOS e sem nenhuma consulta nova — os PVs já vieram na
    # carga dos itens (caderno_itens.consulta_cobertura e consulta_b2b). Ela entra mesmo que a CADERNO_ITENS
    # tenha ficado fora por valor inválido: são dados independentes. Rota sem nenhum dos itens não aparece.
    if f.caderno_itens is not None:
        cob_cad = caderno_itens.cobertos_caderno(f.caderno_itens, rotas_ord, f.eventuais, filtra_cob)
        if cob_cad:
            payload[M.CHAVE_COBERTOS_CADERNO] = por_ordem(cob_cad)
    # volume por CLIENTE dos itens de volume nas rotas SEGMENTADAS (Etapa A, 10/12/2026): a ÚLTIMA chave.
    # Consulta própria (volume_cliente_itens.py), rotas na ordem do payload; nenhuma tela lê ainda.
    if f.volume_cliente_itens is not None:
        vci, avisos_vci = volume_cliente_itens.chave(f.volume_cliente_itens, rotas_ord)
        if vci is not None:
            payload[M.CHAVE_VOLUME_CLIENTE_ITENS] = vci
        f.avisos += avisos_vci
    return payload
