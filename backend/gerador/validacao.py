"""
validacao.py — Confere os JSONs antes de publicar.

Se algo estiver errado (consulta vazia, mapeamento quebrado, queda brusca de
clientes/rotas), o gerador NÃO grava e termina com erro: o site continua com a
última versão boa e o GitHub Actions marca a execução como falha (e-mail de aviso).

Gerência de M.GC_ATIVAS sem rotas, sem metas ou sem Real gera só aviso (uma gerência nova não para o
painel). As quedas são medidas por gerência, só para as que já estavam na versão publicada.
"""
from __future__ import annotations

import hashlib
import math
import re

from . import mapeamento as M
from . import saida
from .texto import normalizar

CHAVES_PAYLOAD = ["MES_LABEL", "TOTAL_DIAS_UTEIS", "DIA_ONTEM", "DIA_HOJE", "PACE_ONTEM_PCT", "SEMANA_NUM",
                  "SEMANA_TIPO", "DIA_SEMANA", "GC_ATIVAS", "NOME_SUPERVISOR", "DATA", "LABELS", "GROUPS",
                  "COV_GRUPO", "LABELS_CURTO", "SEGS", "DIAS", "CLIENT_ROSTER", "CLIENTES_HOJE",
                  "OPORTUNIDADES_DIA", "VISITAS_DIA", "COBERTOS", "SEM_COMPRA_HOJE", "VENDAZERO_CLIENTES",
                  "COMODATO_ATIVOS", "REVERTIDO_HOJE", "OPORTUNIDADE_HOJE", "VOLUME_CLIENTE", "REDES_CLIENTE",
                  "FONTES", "FECHAMENTO", "GC_NOMES", "NEUTRALIZA_ROTAS", "VIRTUAIS_ROTAS", "EVENTUAIS_ROTAS", "OCULTAS",
                  "VOLUME_EXTRA", "COMODATO_CLIENTE"]

# limites de queda em relação à versão publicada do MESMO mês de referência (MES_LABEL);
# na virada (fechamento -> mês novo, ou mês anterior -> fechamento) a queda só gera aviso
MIN_ROTAS = 0.8
MIN_CLIENTES = 0.7
MIN_VOLUME = 0.7
MIN_INDICADORES_DISPONIVEIS = 0.5


def _rotas(p: dict) -> dict:
    return {r: d for svs in p.get("DATA", {}).values() for rotas in svs.values() for r, d in rotas.items()}


def _rotas_por_gc(p: dict) -> dict[str, dict]:
    return {gc: {r: d for rotas in svs.values() for r, d in rotas.items()} for gc, svs in p.get("DATA", {}).items()}


def _tem_meta(rotas: dict) -> bool:
    return any(not (d.get("indicators", {}).get(k) or {"unavailable": True}).get("unavailable", True)
               for d in rotas.values() for k in M.INDICADORES_COBERTURA + M.INDICADORES_VOLUME)


def _gerencias(novo: dict) -> list[str]:
    """Avisos de gerência sem rotas, sem metas ou sem Real (gerência nova não reprova)."""
    avisos = []
    por_gc = _rotas_por_gc(novo)
    for gc in M.GC_ATIVAS:
        rotas = por_gc.get(gc)
        if not rotas:
            avisos.append(f"{gc}: gerência sem rotas na base de clientes")
            continue
        if not _tem_meta(rotas):
            avisos.append(f"{gc}: gerência sem metas (cobertura e volume)")
        if not _volume_real(rotas) and not any((novo["COBERTOS"].get(r) or {}) for r in rotas):
            avisos.append(f"{gc}: gerência sem Real no mês (volume e cobertura)")
    return avisos


def _incentivo(p: dict) -> list[str]:
    """Aba Incentivo: aviso só para o item sem meta em NENHUMA rota da BAND. Gerência sem meta do item (BARRACUDA não
    tem meta de Heineken) não é erro nem aviso."""
    rotas = _rotas(p)
    return [f"Incentivo: {M.LABELS.get(k, k)} sem meta em nenhuma rota da BAND (o item fica \"Sem meta\" em todo o painel)"
            for k in M.GROUPS["INCENTIVO"]
            if not any(not b.get("unavailable", True) and (b.get("meta") or 0) > 0
                       for b in ((d.get("indicators") or {}).get(k) or {"unavailable": True} for d in rotas.values()))]


TOL_NEG_HOJE = 0.1   # caixas: negHoje e negRestante saem com 1 casa cada


def _neg_hoje(p: dict) -> list[str]:
    """negHoje (Neg de hoje, chave opcional do volume): aviso por rota x macro fora de 0 <= negHoje <= negRestante
    (com a tolerância do arredondamento de 1 casa); nunca reprova. Sem o campo (payload antigo) ou null: nada a conferir."""
    fora = []
    for r, d in _rotas(p).items():
        for k in M.INDICADORES_VOLUME_TODOS:
            b = (d.get("indicators") or {}).get(k) or {}
            nh, rest = b.get("negHoje"), b.get("negRestante")
            if b.get("unavailable") or nh is None:
                continue
            if nh < -TOL_NEG_HOJE or (rest is not None and nh > rest + TOL_NEG_HOJE):
                fora.append(f"{r}/{M.LABELS.get(k) or M.VOLUME_EXTRA[k]['label']} ({nh:,.1f} x {rest if rest is None else f'{rest:,.1f}'})")
    if not fora:
        return []
    return [f"negHoje fora de 0..negRestante em {len(fora)} rota(s) x macro (negHoje x negRestante): "
            + ", ".join(fora[:20]) + (" …" if len(fora) > 20 else "")]


def _sem_compra_mes(p: dict) -> list[str]:
    """SEM_COMPRA_MES (chave opcional): aviso, nunca erro, se o tamanho da lista da rota for diferente de semCompra ou
    se o SEM_COMPRA_HOJE da rota não estiver contido nela. Payload sem a chave: nada."""
    scm = p.get("SEM_COMPRA_MES")
    if scm is None:
        return []
    tamanho, fora = [], []
    for r, d in _rotas(p).items():
        lista = scm.get(r)
        if (None if lista is None else len(lista)) != d.get("semCompra"):
            tamanho.append(r)
        hoje = (p.get("SEM_COMPRA_HOJE") or {}).get(r) or []
        if hoje and not set(hoje) <= set(lista or []):
            fora.append(r)
    avisos = []
    if tamanho:
        avisos.append(f"SEM_COMPRA_MES com tamanho diferente de semCompra em {len(tamanho)} rota(s): "
                      f"{', '.join(tamanho[:20])}")
    if fora:
        avisos.append(f"SEM_COMPRA_HOJE fora do SEM_COMPRA_MES em {len(fora)} rota(s): {', '.join(fora[:20])}")
    return avisos


def _mes_anterior(p: dict) -> tuple[list[str], list[str]]:
    """MES_ANTERIOR (chave opcional, só Volume): (erros, avisos). Aviso se faltar com dia útil fechado (DIA_ONTEM > 0),
    se o Real BAND do mês anterior for 0 ou se alguma meta vier negativa; erro só para NaN/inf ou Real negativo (o
    gerador já tira a chave nesses casos, então o erro só pega um payload montado por fora). Nenhuma chave obrigatória."""
    ma = p.get(M.CHAVE_MES_ANTERIOR)
    if ma is None:
        return [], ([f"{M.CHAVE_MES_ANTERIOR} ausente (consulta do mês anterior falhou ou passou do limite?): a "
                     "Executiva fica sem a comparação"] if (p.get("DIA_ONTEM") or 0) > 0 else [])
    erros, ruins, negativos, metas_neg, real = [], [], [], [], 0.0
    for r, vals in (ma.get("ROTAS") or {}).items():
        for par in vals or []:
            if par is None:
                continue
            v, m = par
            for x in (v, m):
                if x is not None and (not isinstance(x, (int, float)) or not math.isfinite(x)):
                    ruins.append(r)
            if isinstance(v, (int, float)) and math.isfinite(v):
                real += v
                if v < 0:
                    negativos.append(r)
            if isinstance(m, (int, float)) and math.isfinite(m) and m < 0:
                metas_neg.append(r)
    if ruins:
        erros.append(f"{M.CHAVE_MES_ANTERIOR} com valor não finito (NaN/inf) em: {', '.join(sorted(set(ruins))[:20])}")
    if negativos:
        erros.append(f"{M.CHAVE_MES_ANTERIOR} com Real negativo em: {', '.join(sorted(set(negativos))[:20])}")
    avisos = []
    if not ruins and real == 0:
        avisos.append(f"{M.CHAVE_MES_ANTERIOR}: Real BAND de {ma.get('MES_LABEL')} até {ma.get('DATA_CORTE')} = 0 "
                      "(filtro de DATA_MOVIMENTO ou NF_STATUS?)")
    if metas_neg:
        avisos.append(f"{M.CHAVE_MES_ANTERIOR}: meta negativa em {len(set(metas_neg))} rota(s): "
                      f"{', '.join(sorted(set(metas_neg))[:20])}")
    return erros, avisos


TOL_CADERNO = 0.1   # caixas: a pré-venda sai com 1 casa, como o Vol Real
# caixas: resíduo tolerado entre a Σ do Vol Real dos clientes (VOLUME_CLIENTE_ITENS) e o Real do item na rota
# (CADERNO_ITENS). São consultas diferentes com a mesma regra; 0,5 cx é o que a Karen pediu em 10/12/2026.
TOL_VCI = 0.5
# CADERNO_ITENS: posições de cada par que podem ser negativas (a meta do dia é assinada de propósito — metaDia <= 0
# é "Meta batida!", R-UI-11 — e o faturamento do B2B pode ter devolução); ver caderno_itens.NEGATIVO_OK
NEGATIVO_OK_ITENS = {"vol": {3}, "cob": set(), "fat": {1}}
# CADERNO_CLIENTES: a soma do VENDER dos clientes da agenda x a meta do dia da ROTA no payload são contas de
# fontes DIFERENTES de propósito (META_NEG do dia por CLIENTE x META_RECUPERAVEL_ROTA pela rota da meta), e os
# dois números não têm de bater: um é a agenda de hoje, o outro a rota inteira. Então aqui só entra o que é
# "muito longe" — fora de escala por um fator de 10, o sinal de que a medida ou a unidade está errada (ex.: Cx
# Unitária em vez de caixa padrão). Só avisa.
FORA_DE_ESCALA_CLIENTES = 10


def _soma_real(rotas: dict, k: str) -> float:
    """Vol Real do mês somado nas rotas onde o indicador existe (a mesma base da pré-venda)."""
    return sum((d.get("indicators", {}).get(k) or {}).get("real") or 0.0
               for d in rotas.values() if not (d.get("indicators", {}).get(k) or {"unavailable": True})["unavailable"])


def _pre_venda_no_mes_ref(p: dict) -> bool:
    """A data da PRE_VENDA está no mês de referência do payload?

    Desde 07/12/2026 a pré-venda é do último dia com FATURAMENTO antes de hoje, e esse dia pode estar em outro
    mês: no 1º dia útil do mês ele é do mês anterior, e no fechamento (payload de M-1) ele costuma ser de M. Só
    no MESMO mês faz sentido comparar "o dia não pode passar o mês" — fora dele a comparação é entre meses
    diferentes e não diz nada. O mês de referência vem do `DATA_ONTEM` (a única data ISO dele no payload); sem
    ele (1º dia útil), não há comparação.
    """
    dia = (p.get(M.CHAVE_PRE_VENDA) or {}).get("DATA") or ""
    ontem = p.get("DATA_ONTEM") or ""
    return len(dia) >= 7 and len(ontem) >= 7 and dia[:7] == ontem[:7]


def _caderno_uma(p: dict, chave: str) -> tuple[list[str], list[str]]:
    """Uma das chaves do Caderno (PRE_VENDA, MES_ANT_CHEIO): (erros, avisos). Erro só para NaN/inf ou valor negativo
    (o gerador já tira a chave nesses casos, então o erro só pega um payload montado por fora)."""
    d = p.get(chave) or {}
    ind_vol, ind_cob = d.get("IND_VOL") or [], d.get("IND_COB") or []
    erros, avisos, ruins, negativos = [], [], [], []
    total_vol = 0.0
    por_rota_vol: dict[str, dict[str, float]] = {}
    por_rota_cob: dict[str, dict[str, int]] = {}
    for r, vals in (d.get("ROTAS") or {}).items():
        for ks, lista, destino in ((ind_vol, (vals or {}).get("v") or [], por_rota_vol),
                                   (ind_cob, (vals or {}).get("c") or [], por_rota_cob)):
            for k, x in zip(ks, lista):
                if x is None:
                    continue
                if not isinstance(x, (int, float)) or isinstance(x, bool) or not math.isfinite(x):
                    ruins.append(r)
                    continue
                if x < 0:
                    negativos.append(r)
                destino.setdefault(r, {})[k] = x
                if destino is por_rota_vol:
                    total_vol += x
    if ruins:
        erros.append(f"{chave} com valor não finito (NaN/inf) em: {', '.join(sorted(set(ruins))[:20])}")
    if negativos:
        erros.append(f"{chave} com valor negativo em: {', '.join(sorted(set(negativos))[:20])}")
    if not ruins and not negativos and total_vol == 0:
        avisos.append(f"{chave}: volume da BAND = 0 (filtro de DATA_MOVIMENTO ou NF_STATUS?)")
    if chave != M.CHAVE_PRE_VENDA or not _pre_venda_no_mes_ref(p):
        return erros, avisos   # pré-venda de outro mês (1º dia útil, fechamento): nada a comparar
    # um dia não pode passar o mês: a pré-venda de volume é comparada por GERÊNCIA e BAND (por rota não dá: o volume
    # vai pela rota da META e o Vol Real do mês pela rota do cliente), e a de cobertura por rota x item (as duas
    # contam na rota da venda, então a do dia é subconjunto da do mês)
    por_gc = _rotas_por_gc(p)
    acima = []
    # Só as posições do PAINEL de IND_VOL (os 5 macros + Del Valle Frut) são comparadas aqui; os itens da planilha,
    # que vêm no fim, são comparados em _caderno_itens contra o macro que contém cada um. O teste NÃO pode ser
    # "o nome existe como indicador no payload": desde 30/11/2026 os itens POWERADE, KAPO e ARTD KO têm o nome de um
    # indicador de COBERTURA do painel, e a comparação sairia contra o nº de clientes dele, não contra um volume.
    no_painel = set(M.INDICADORES_CADERNO_VOL_PAINEL) & _indicadores_do_payload(p)
    for gc, rotas_gc in list(por_gc.items()) + [("BAND", _rotas(p))]:
        for k in ind_vol:
            if k not in no_painel:
                continue   # item da planilha (fim de IND_VOL): a comparação é em _caderno_itens
            dia = sum(por_rota_vol.get(r, {}).get(k, 0.0) for r in rotas_gc)
            mes = _soma_real(rotas_gc, k)
            if dia > mes + TOL_CADERNO:
                acima.append(f"{gc}/{M.LABELS.get(k) or M.VOLUME_EXTRA.get(k, {}).get('label') or k} "
                             f"({dia:,.1f} x {mes:,.1f})")
    if acima:
        avisos.append(f"{chave}: volume do dia maior que o Vol Real do mês em {len(acima)} gerência x macro "
                      f"(dia x mês): {', '.join(acima[:20])}")
    rotas = _rotas(p)
    cob_acima = []
    no_painel_cob = set(M.INDICADORES_CADERNO_COB_PAINEL)
    for r, ks in por_rota_cob.items():
        for k, n in ks.items():
            if k not in no_painel_cob:
                continue   # item da planilha (fim de IND_COB): a comparação é em _caderno_itens
            mes = ((rotas.get(r, {}).get("indicators") or {}).get(k) or {}).get("real")
            if mes is not None and n > mes:
                cob_acima.append(f"{r}/{M.LABELS.get(k, k)} ({n} x {mes})")
    if cob_acima:
        avisos.append(f"{chave}: cobertura do dia maior que a do mês em {len(cob_acima)} rota x item "
                      f"(dia x mês): {', '.join(cob_acima[:20])}")
    return erros, avisos


def _caderno(p: dict) -> tuple[list[str], list[str]]:
    """Chaves opcionais PRE_VENDA e MES_ANT_CHEIO (Caderno de Vendas): (erros, avisos). Nenhuma é obrigatória e a
    ausência só avisa.

    A PRE_VENDA avisa SEMPRE que falta (desde 07/12/2026): a data dela é o último dia com faturamento antes de
    hoje, achado na fonte, então ela não depende mais do DATA_ONTEM do payload — existe inclusive no 1º dia útil
    do mês, com a data do mês anterior."""
    erros, avisos = [], []
    for chave in (M.CHAVE_PRE_VENDA, M.CHAVE_MES_ANT_CHEIO):
        if p.get(chave) is None:
            avisos.append(f"{chave} ausente (consulta do Caderno falhou ou passou do limite?): o Caderno de "
                          "Vendas fica sem a coluna")
            continue
        e_c, a_c = _caderno_uma(p, chave)
        erros += e_c
        avisos += a_c
    return erros, avisos


def _indicadores_do_payload(p: dict) -> set[str]:
    """Chaves que existem como indicador no payload (nó DATA). Os itens da planilha de segmentação não estão lá:
    eles vivem só na chave CADERNO_ITENS."""
    return {k for d in _rotas(p).values() for k in (d.get("indicators") or {})}


def _soma_item(chave: dict, rotas, campo: str, ks: list[str], pos: int = 1) -> dict[str, float]:
    """{item: soma de `pos` nas rotas} de um campo ('v', 'c' ou 'f') da CADERNO_ITENS (pos 0 = meta, 1 = real)."""
    out = {k: 0.0 for k in ks}
    for r in rotas:
        vals = ((chave.get("ROTAS") or {}).get(r) or {}).get(campo) or []
        for k, par in zip(ks, vals):
            if par:
                out[k] += par[pos] or 0.0
    return out


def _caderno_itens(p: dict) -> tuple[list[str], list[str]]:
    """Chave opcional CADERNO_ITENS (itens da planilha de segmentação): (erros, avisos). Só AVISA — chave ausente,
    item sem nenhuma rota com dado, item de volume com Real da gerência maior que o macro que o contém (sinal de
    recorte errado) e pré-venda maior que o mês. Erro só para NaN/inf; o faturamento do B2B pode ser negativo
    (devolução), então negativo só avisa."""
    d = p.get(M.CHAVE_CADERNO_ITENS)
    if d is None:
        return [], [f"{M.CHAVE_CADERNO_ITENS} ausente (consulta dos itens falhou ou passou do limite?): o Caderno "
                    "de Vendas fica sem os itens da planilha"]
    erros, avisos = [], []
    ind = {c: d.get(f"IND_{c.upper()}") or [] for c in ("vol", "cob", "fat")}
    campos = {"vol": "v", "cob": "c", "fat": "f"}
    ruins, negativos, com_dado = [], [], {k: 0 for ks in ind.values() for k in ks}
    for r, vals in (d.get("ROTAS") or {}).items():
        for tipo, ks in ind.items():
            for k, par in zip(ks, (vals or {}).get(campos[tipo]) or []):
                if par is None:
                    continue
                com_dado[k] += 1
                for i, x in enumerate(par):
                    if x is None:
                        continue   # fechamento: Neg Restante, meta do dia e tendência saem nulas (R-MES-08)
                    if not isinstance(x, (int, float)) or isinstance(x, bool) or not math.isfinite(x):
                        ruins.append(f"{r}/{M.rotulo_item_caderno(k)}")
                    elif x < 0 and i not in NEGATIVO_OK_ITENS[tipo]:
                        negativos.append(f"{r}/{M.rotulo_item_caderno(k)}")
    if ruins:
        erros.append(f"{M.CHAVE_CADERNO_ITENS} com valor não finito (NaN/inf) em: "
                     + ", ".join(sorted(set(ruins))[:20]))
    if negativos:
        avisos.append(f"{M.CHAVE_CADERNO_ITENS} com valor negativo em {len(set(negativos))} rota x item: "
                      + ", ".join(sorted(set(negativos))[:20]))
    vazios = [M.rotulo_item_caderno(k) for k, n in com_dado.items() if not n]
    if vazios:
        avisos.append(f"{M.CHAVE_CADERNO_ITENS}: item sem nenhuma rota com dado: " + ", ".join(vazios))
    # recorte: o Real do item não pode passar o Real do macro que o contém, por gerência e BAND
    ind_vol = ind["vol"]
    acima = []
    for gc, rotas_gc in list(_rotas_por_gc(p).items()) + [("BAND", _rotas(p))]:
        reais = _soma_item(d, rotas_gc, "v", ind_vol)
        for k in ind_vol:
            macro = M.MACRO_DO_ITEM_CADERNO.get(k)
            if not macro:
                continue
            mes = _soma_real(rotas_gc, macro)
            if reais[k] > mes + TOL_CADERNO:
                acima.append(f"{gc}/{M.rotulo_item_caderno(k)} x {M.LABELS.get(macro, macro)} "
                             f"({reais[k]:,.1f} x {mes:,.1f})")
    if acima:
        avisos.append(f"{M.CHAVE_CADERNO_ITENS}: Real do item maior que o do macro que o contém em {len(acima)} "
                      f"gerência x item (item x macro): {', '.join(acima[:20])}")
    # itens com regra própria de Real (M.REAL_ITEM_CADERNO: outra dimensão e limiar de SKUs distintos): o Real
    # deles na BAND não pode passar o nº de clientes que compraram ALGUMA COISA no mês — é o teto de qualquer
    # cobertura, e é o aviso que pegaria uma consulta somando linha em vez de contar cliente distinto.
    regras = [k for k in ind["cob"] if k in M.REAL_ITEM_CADERNO]
    if regras:
        compraram = sum((d_r.get("compraram") or 0) for d_r in _rotas(p).values())
        reais_cob = _soma_item(d, _rotas(p), "c", ind["cob"])
        passou = [f"{M.rotulo_item_caderno(k)} ({reais_cob[k]:,.0f} x {compraram:,.0f})"
                  for k in regras if reais_cob[k] > compraram]
        if passou:
            avisos.append(f"{M.CHAVE_CADERNO_ITENS}: Real do item maior que o nº de clientes com compra no mês "
                          f"na BAND (item x compraram): {', '.join(passou)}")
    # pré-venda do dia (fim de IND_VOL/IND_COB da PRE_VENDA) não pode passar o mês do próprio item — só quando a
    # data dela está no mês de referência (_pre_venda_no_mes_ref)
    pre = (p.get(M.CHAVE_PRE_VENDA) or {}) if _pre_venda_no_mes_ref(p) else {}
    dia_acima = []
    for campo, ks in (("v", ind_vol), ("c", ind["cob"])):
        pos = {"v": (pre.get("IND_VOL") or []), "c": (pre.get("IND_COB") or [])}[campo]
        # `ks` é a tabela INTEIRA da chave: o `_soma_item` casa item com valor por POSIÇÃO, então uma lista
        # filtrada (sem o B2B, que não entra na PRE_VENDA) desalinharia tudo o que vem depois dele e o "mês" de um
        # item sairia o de outro. Quem não está na PRE_VENDA é descartado aqui dentro, pelo `pos`.
        for k in ks:
            if k not in pos:
                continue
            # os itens da planilha estão no FIM de IND_VOL/IND_COB da PRE_VENDA, então vale a ÚLTIMA ocorrência do
            # nome: POWERADE, KAPO e ARTD KO também são nomes de indicador do painel (cobertura), e a primeira
            # ocorrência poderia ser a do painel
            i = len(pos) - 1 - pos[::-1].index(k)
            dia = sum((((pre.get("ROTAS") or {}).get(r) or {}).get(campo) or [None] * (i + 1))[i] or 0.0
                      for r in _rotas(p))
            mes = _soma_item(d, _rotas(p), campo, ks)[k]
            if dia > mes + TOL_CADERNO:
                dia_acima.append(f"{M.rotulo_item_caderno(k)} ({dia:,.1f} x {mes:,.1f})")
    if dia_acima:
        avisos.append(f"{M.CHAVE_PRE_VENDA}: pré-venda do item maior que o mês dele na BAND em "
                      f"{len(dia_acima)} item (dia x mês): {', '.join(dia_acima[:20])}")
    return erros, avisos


def _cobertos_caderno(p: dict) -> list[str]:
    """Chave opcional COBERTOS_CADERNO (quem já comprou no mês nos itens de cobertura da Prêmia Band fora do
    painel): só AVISOS.

    A conferência forte é contra a própria CADERNO_ITENS: o nº de PVs da lista de uma rota x item TEM de ser o
    Real daquele item naquela rota (as duas saem da MESMA consulta do caderno_itens.py, uma como conjunto e a
    outra como contagem). Também avisa rota fora do payload.
    """
    d = p.get(M.CHAVE_COBERTOS_CADERNO)
    if d is None:
        return []
    avisos = []
    rotas = _rotas(p)
    fora = sorted(set(d) - set(rotas))
    if fora:
        avisos.append(f"{M.CHAVE_COBERTOS_CADERNO}: {len(fora)} rota(s) fora do payload: {', '.join(fora[:20])}")
    itens = p.get(M.CHAVE_CADERNO_ITENS) or {}
    ind_cob = itens.get("IND_COB") or []
    difs = []
    for r, por_item in d.items():
        vals = ((itens.get("ROTAS") or {}).get(r) or {}).get("c") or []
        for k, pvs in por_item.items():
            if k not in ind_cob:
                continue
            par = vals[ind_cob.index(k)] if len(vals) > ind_cob.index(k) else None
            real = (par or [None, None])[1]
            if real is not None and len(pvs) != real:
                difs.append(f"{r}/{M.rotulo_item_caderno(k)} ({len(pvs)} x {real})")
    if difs:
        avisos.append(f"{M.CHAVE_COBERTOS_CADERNO}: nº de clientes da lista diferente do Real da "
                      f"{M.CHAVE_CADERNO_ITENS} em {len(difs)} rota x item (lista x Real): "
                      f"{', '.join(difs[:20])}")
    return avisos


def _volume_cliente_itens(p: dict) -> list[str]:
    """Chave opcional VOLUME_CLIENTE_ITENS (volume por cliente dos itens de volume nas rotas segmentadas):
    só AVISOS (pedido da Karen, 10/12/2026).

    (1) Σ do Vol Real dos clientes x o Real daquele item na rota, na `CADERNO_ITENS` (tolerância
        `TOL_VCI` = 0,5 cx): as duas saem de consultas diferentes com a MESMA regra, então o resíduo tem de
        ser pequeno — o que sobra é cliente que o `CD_ROTA_Clien` da linha de venda não põe nesta rota;
    (2) rota da chave fora do payload e cliente fora do `CLIENT_ROSTER` da rota (cliente transferido ou
        desativado com venda no mês: aviso, nunca erro);
    (3) valor não finito ou negativo (a chave já é montada sem eles; aqui é rede de segurança).

    A Σ da Meta NEG dos clientes x a Meta do item na rota (a Meta NEG somada fica ABAIXO da META_VOLUME, como
    o `metaNegClientes` dos macros) é relatada na seção E20 do conferir_tendencia.py, com a %, não aqui.
    """
    d = p.get(M.CHAVE_VOLUME_CLIENTE_ITENS)
    if d is None:
        return []
    avisos = []
    chave = M.CHAVE_VOLUME_CLIENTE_ITENS
    ind_vol = d.get("IND_VOL") or []
    rotas_chave = d.get("ROTAS") or {}
    fora = sorted(set(rotas_chave) - set(_rotas(p)))
    if fora:
        avisos.append(f"{chave}: {len(fora)} rota(s) fora do payload: {', '.join(fora[:20])}")
    itens = p.get(M.CHAVE_CADERNO_ITENS) or {}
    ind_itens = itens.get("IND_VOL") or []
    difs, sem_meta, fora_roster = [], [], []
    for r, por_pv in rotas_chave.items():
        roster = {str(c[0]) for c in (p.get("CLIENT_ROSTER") or {}).get(r) or []}
        if roster:
            n = len([pv for pv in por_pv if pv not in roster])
            if n:
                fora_roster.append(f"{r} ({n})")
        vals = ((itens.get("ROTAS") or {}).get(r) or {}).get("v") or []
        for i, k in enumerate(ind_vol):
            soma_meta = sum((linha[i] or [0.0, 0.0])[0] for linha in por_pv.values() if len(linha) > i)
            soma_real = sum((linha[i] or [0.0, 0.0])[1] for linha in por_pv.values() if len(linha) > i)
            if k not in ind_itens:
                continue
            j = ind_itens.index(k)
            bloco = vals[j] if len(vals) > j else None
            if not bloco:
                if soma_real or soma_meta:
                    sem_meta.append(f"{r}/{M.rotulo_item_caderno(k)}")
                continue
            meta, real = bloco[0], bloco[1]
            if real is not None and abs(soma_real - real) > TOL_VCI:
                difs.append(f"{r}/{M.rotulo_item_caderno(k)} ({soma_real:.1f} x {real:.1f})")
    if difs:
        avisos.append(f"{chave}: Σ do Vol Real dos clientes diferente do Real do item na "
                      f"{M.CHAVE_CADERNO_ITENS} em {len(difs)} rota x item (clientes x rota): "
                      f"{', '.join(sorted(difs)[:20])}")
    if sem_meta:
        avisos.append(f"{chave}: cliente com dado em item que a {M.CHAVE_CADERNO_ITENS} não tem na rota "
                      f"({len(sem_meta)}): {', '.join(sorted(sem_meta)[:20])}")
    if fora_roster:
        avisos.append(f"{chave}: cliente fora do CLIENT_ROSTER da rota em {len(fora_roster)} rota(s) "
                      f"(transferido ou desativado com venda no mês): {', '.join(sorted(fora_roster)[:20])}")
    ruins = [f"{r}/{M.rotulo_item_caderno(ind_vol[i]) if i < len(ind_vol) else i}"
             for r, por_pv in rotas_chave.items() for linha in por_pv.values()
             for i, par in enumerate(linha) if par is not None
             and any(not isinstance(x, (int, float)) or isinstance(x, bool) or not math.isfinite(x) or x < 0
                     for x in par)]
    if ruins:
        avisos.append(f"{chave} com valor inválido em: {', '.join(sorted(set(ruins))[:20])}")
    return avisos


def _itens_online(novo: dict) -> list[str]:
    """Chave opcional `itensCaderno` do online.json (online de hoje dos itens da planilha): só AVISOS.

    (1) o volume online do item não pode passar o do macro que o contém (R-VOL-01/02: o item é RECORTE do
        macro), por rota x item e na BAND;
    (2) cliente na cobertura online de um item sem aparecer no QUALQUER da rota (quem pediu online hoje) —
        o QUALQUER só tem os 17 agrupadores do painel, então isto é aviso, nunca erro;
    (3) Σ do volume online por CLIENTE (sub-chave `volumeCliente`, só nas rotas segmentadas) diferente do
        volume daquela rota x item: as duas somas saem da MESMA consulta, então o resíduo tem de ser 0;
    (4) valor não finito ou negativo (a chave já é montada sem eles; aqui é rede de segurança).
    """
    d = novo.get(M.CHAVE_ITENS_ONLINE)
    if d is None:
        return []
    avisos = []
    ind_vol = d.get("IND_VOL") or []
    vol_itens, vol_macros = d.get("volume") or {}, novo.get("volume") or {}
    acima, band_item, band_macro = [], {k: 0.0 for k in ind_vol}, {}
    for r, ks in vol_itens.items():
        for k, v in ks.items():
            macro = M.MACRO_DO_ITEM_CADERNO.get(k)
            if not macro:
                continue
            band_item[k] = band_item.get(k, 0.0) + (v or 0.0)
            band_macro[macro] = band_macro.get(macro, 0.0) + ((vol_macros.get(r) or {}).get(macro) or 0.0)
            if (v or 0.0) > ((vol_macros.get(r) or {}).get(macro) or 0.0) + TOL_CADERNO:
                acima.append(f"{r}/{M.rotulo_item_caderno(k)}")
    band = [f"BAND/{M.rotulo_item_caderno(k)}" for k in ind_vol
            if M.MACRO_DO_ITEM_CADERNO.get(k)
            and band_item.get(k, 0.0) > band_macro.get(M.MACRO_DO_ITEM_CADERNO[k], 0.0) + TOL_CADERNO]
    if acima or band:
        avisos.append(f"{M.CHAVE_ITENS_ONLINE}: volume online do item maior que o do macro que o contém em "
                      f"{len(acima) + len(band)} caso(s): {', '.join((band + acima)[:20])}")
    sem_cliente = []
    for r, por_item in (d.get("clientes") or {}).items():
        qualquer = set((novo.get("clientes") or {}).get(r, {}).get("QUALQUER") or [])
        fora = {pv for pvs in por_item.values() for pv in pvs} - qualquer
        if fora:
            sem_cliente.append(f"{r} ({len(fora)})")
    if sem_cliente:
        avisos.append(f"{M.CHAVE_ITENS_ONLINE}: cobertura online com cliente fora do QUALQUER da rota em "
                      f"{len(sem_cliente)} rota(s): {', '.join(sem_cliente[:20])}")
    # (4) Σ do volume por cliente (rotas segmentadas) x o volume da rota, item por item: as duas somas saem da
    #     MESMA consulta, então o resíduo tem de ser 0 (tolerância de arredondamento)
    difs = []
    for r, por_pv in (d.get("volumeCliente") or {}).items():
        por_item: dict = {}
        for ks in por_pv.values():
            for k, v in ks.items():
                por_item[k] = por_item.get(k, 0.0) + (v or 0.0)
        for k, v in por_item.items():
            da_rota = (vol_itens.get(r) or {}).get(k) or 0.0
            if abs(v - da_rota) > TOL_CADERNO:
                difs.append(f"{r}/{M.rotulo_item_caderno(k)} ({v:.1f} x {da_rota:.1f})")
    if difs:
        avisos.append(f"{M.CHAVE_ITENS_ONLINE}: Σ do volume online por cliente diferente do volume da rota em "
                      f"{len(difs)} rota x item (clientes x rota): {', '.join(sorted(difs)[:20])}")
    ruins = [f"{r}/{k}" for r, ks in vol_itens.items() for k, v in ks.items()
             if not isinstance(v, (int, float)) or isinstance(v, bool) or not math.isfinite(v) or v < 0]
    ruins += [f"{r}/R$" for r, v in (d.get("faturamento") or {}).items()
              if not isinstance(v, (int, float)) or isinstance(v, bool) or not math.isfinite(v)]
    ruins += [f"{r}/{k}" for r, por_pv in (d.get("volumeCliente") or {}).items() for ks in por_pv.values()
              for k, v in ks.items()
              if not isinstance(v, (int, float)) or isinstance(v, bool) or not math.isfinite(v) or v < 0]
    if ruins:
        avisos.append(f"{M.CHAVE_ITENS_ONLINE} com valor inválido em: {', '.join(sorted(set(ruins))[:20])}")
    return avisos


def _caderno_clientes(p: dict) -> tuple[list[str], list[str]]:
    """Chave opcional CADERNO_CLIENTES (caderno do vendedor, por cliente da agenda): (erros, avisos).

    Só AVISA — chave ausente em dia útil, rota com agenda e sem nenhum cliente na chave, cliente da chave fora
    do CLIENTES_HOJE e soma do VENDER da rota longe da meta do dia da rota (o que o painel mostra). ERRO só
    para NaN/inf e meta do dia negativa dentro do VENDER (o VENDER só tem item com meta > 0; a meta do dia
    assinada do painel, que pode ser negativa, não entra aqui).
    """
    d = p.get(M.CHAVE_CADERNO_CLIENTES)
    util = not p["FECHAMENTO"] and p["DIA_HOJE"] > p["DIA_ONTEM"]
    if d is None:
        if util:
            return [], [f"{M.CHAVE_CADERNO_CLIENTES} ausente em dia útil (consulta por cliente falhou ou passou "
                        "do limite?): o caderno do vendedor fica sem os clientes"]
        return [], []
    erros, avisos = [], []
    n_vol = len(d.get("IND_VOL") or [])
    rotas_chave = d.get("ROTAS") or {}
    hoje = p.get("CLIENTES_HOJE") or {}
    ruins, negativos, fora_agenda, soma_rota = [], [], [], {}
    for r, clientes in rotas_chave.items():
        agenda = {str(c[0]) for c in (hoje.get(r) or [])}
        fora = [pv for pv in clientes if pv not in agenda]
        if fora:
            fora_agenda.append(f"{r} ({len(fora)})")
        total = 0.0
        for pv, bloco in clientes.items():
            vender = (bloco or [None])[0]
            for par in vender or ():
                i, x = (par + [None, None])[:2] if isinstance(par, list) else (None, None)
                if not isinstance(x, (int, float)) or isinstance(x, bool) or not math.isfinite(x):
                    ruins.append(f"{r}/{i}")
                elif x < 0:
                    negativos.append(f"{r}/{i}")
                elif isinstance(i, int) and 0 <= i < n_vol and (d["IND_VOL"][i] in M.INDICADORES_VOLUME):
                    total += x   # só os 5 macros: os itens da planilha são recorte deles (R-VOL-01/02)
        soma_rota[r] = total
    if ruins:
        erros.append(f"{M.CHAVE_CADERNO_CLIENTES} com valor não finito (NaN/inf) em: "
                     + ", ".join(sorted(set(ruins))[:20]))
    if negativos:
        erros.append(f"{M.CHAVE_CADERNO_CLIENTES} com meta do dia negativa no VENDER em: "
                     + ", ".join(sorted(set(negativos))[:20]))
    # as rotas que o painel esconde (virtuais e as ocultas das EV*) ficam fora da chave de propósito
    escondidas = set(p.get("VIRTUAIS_ROTAS") or [])
    sem_cliente = [r for r, linhas in hoje.items()
                   if linhas and r not in escondidas and not rotas_chave.get(r)]
    if sem_cliente:
        avisos.append(f"{M.CHAVE_CADERNO_CLIENTES}: {len(sem_cliente)} rota(s) com agenda hoje e sem cliente na "
                      f"chave: {', '.join(sorted(sem_cliente)[:20])}")
    if fora_agenda:
        avisos.append(f"{M.CHAVE_CADERNO_CLIENTES}: cliente fora do CLIENTES_HOJE em: "
                      + ", ".join(sorted(fora_agenda)[:20]))
    # a soma do VENDER dos clientes da agenda x a meta do dia da rota no payload (os 5 macros): só o que está
    # fora de escala (fator de FORA_DE_ESCALA_CLIENTES), o sinal de medida ou unidade errada
    longe = []
    for r, d_rota in _rotas(p).items():
        if r not in soma_rota:
            continue
        blocos = [d_rota["indicators"].get(k) or {} for k in M.INDICADORES_VOLUME]
        metas = [b.get("metaDia") for b in blocos if not b.get("unavailable")]
        if not metas or any(m is None for m in metas):
            continue
        meta = sum(m for m in metas if m > 0)
        n = FORA_DE_ESCALA_CLIENTES
        if meta > 0 and soma_rota[r] > 0 and not (meta / n <= soma_rota[r] <= meta * n):
            longe.append(f"{r} ({soma_rota[r]:,.0f} x {meta:,.0f})")
    if longe:
        avisos.append(f"{M.CHAVE_CADERNO_CLIENTES}: soma do VENDER fora de escala contra a meta do dia da rota "
                      f"(fator de {FORA_DE_ESCALA_CLIENTES}x) em {len(longe)} rota(s) (VENDER x meta do dia): "
                      + ", ".join(longe[:20]))
    return erros, avisos


def _volume_real(rotas: dict) -> float:
    return sum((d.get("indicators", {}).get(k) or {}).get("real") or 0 for d in rotas.values() for k in M.INDICADORES_VOLUME)


def _meta_nao_distribuida(p: dict) -> dict[str, dict[str, float]]:
    """Por gerência e macro: meta da rota - soma de META_NEG dos clientes (só informativo)."""
    out: dict[str, dict[str, float]] = {}
    for gc, svs in p.get("DATA", {}).items():
        difs = {}
        for k in M.INDICADORES_VOLUME:
            blocos = [d["indicators"].get(k) or {} for rotas in svs.values() for d in rotas.values()]
            blocos = [b for b in blocos if not b.get("unavailable") and b.get("meta") is not None]
            dif = sum(b["meta"] - (b.get("metaNegClientes") or 0) for b in blocos)
            if abs(dif) >= 0.5:
                difs[k] = dif
        if difs:
            out[gc] = difs
    return out


def validar_payload(novo: dict, anterior: dict | None = None) -> tuple[list[str], list[str]]:
    erros, avisos = [], []
    faltando = [k for k in CHAVES_PAYLOAD if k not in novo]
    if faltando:
        return [f"payload sem as chaves: {', '.join(faltando)}"], avisos

    rotas = _rotas(novo)
    if not rotas:
        return ["payload sem nenhuma rota (base de clientes vazia?)"], avisos
    if not (1 <= novo["DIA_HOJE"] <= novo["TOTAL_DIAS_UTEIS"]):
        erros.append(f"DIA_HOJE {novo['DIA_HOJE']} fora de 1..{novo['TOTAL_DIAS_UTEIS']}")

    base = sum(d["baseTotal"] for d in rotas.values())
    if base == 0:
        erros.append("nenhum cliente na base")
    for r, d in rotas.items():
        ks = list(d["indicators"])
        extras = ks[len(M.ORDEM_INDICADORES):]
        if ks[:len(M.ORDEM_INDICADORES)] != M.ORDEM_INDICADORES or extras != [k for k in M.INDICADORES_VOLUME_EXTRA
                                                                               if k in extras]:
            erros.append(f"rota {r}: indicadores fora do padrão")
            break
    ks_tt = {i for i, s in enumerate(novo["SEGS"]) if normalizar(s) in M.SEGMENTOS_KS_TT}
    # rotas ocultas dos clientes em rotas EV*: sem base de clientes (o KS TT delas vem pelo segmento da venda)
    eventuais = set(novo.get("EVENTUAIS_ROTAS") or [])
    ks_fora_seg, ks_acima = [], []
    for r, d in rotas.items():
        seg = {c[0]: c[2] for c in novo["CLIENT_ROSTER"].get(r, [])}
        if any(pv in seg and seg[pv] not in ks_tt for pv in (novo["COBERTOS"].get(r) or {}).get("KS TT", [])):
            ks_fora_seg.append(r)
        real = (d["indicators"].get("KS TT") or {}).get("real")
        if real is not None and real > d["baseKsTt"] and r not in eventuais:
            ks_acima.append(r)
    if ks_fora_seg:
        erros.append(f"KS TT contando cliente de segmento não elegível em {len(ks_fora_seg)} rota(s): "
                     f"{', '.join(ks_fora_seg[:20])}")
    if ks_acima:
        avisos.append(f"KS TT com real acima da base elegível (clientes que saíram da rota) em: {', '.join(ks_acima[:20])}")

    # disponibilidade só nas gerências com alguma meta (as sem meta já viram aviso em _gerencias); as rotas ocultas
    # dos clientes em rotas EV* não têm meta de cobertura (só o Real, nos itens com cliente coberto) e ficam fora
    com_meta = {r: d for g in _rotas_por_gc(novo).values() if _tem_meta(g) for r, d in g.items()
                if r not in eventuais} or rotas
    cob = [d["indicators"][k] for d in com_meta.values() for k in M.INDICADORES_COBERTURA]
    disp = sum(1 for b in cob if not b["unavailable"]) / max(1, len(cob))
    if disp < MIN_INDICADORES_DISPONIVEIS:
        erros.append(f"só {disp:.0%} dos indicadores de cobertura têm meta (mapeamento de agrupador/meta?)")
    vol = [d["indicators"][k] for d in rotas.values() for k in M.INDICADORES_VOLUME]
    if vol and all(b["unavailable"] for b in vol):
        erros.append("nenhuma rota com meta de volume (mapeamento de volume?)")
    if all(not v for v in novo["COBERTOS"].values()):
        erros.append("nenhum cliente coberto no mês (medida de cobertura?)")
    if novo["FECHAMENTO"]:
        avisos.append(f"fechamento do mês: painel em {novo['MES_LABEL']}, sem tendência, meta do dia e Venda Zero")
    elif not novo["FONTES"].get("vendazero"):
        avisos.append("Venda Zero indisponível nesta execução (fonte de comodato falhou)")
    nao_distribuida = _meta_nao_distribuida(novo)
    for gc, difs in nao_distribuida.items():
        avisos.append(f"{gc}: meta da rota não distribuída nos clientes (META_VOLUME - soma META_NEG): "
                      + "; ".join(f"{M.LABELS[k]} {v:,.1f}" for k, v in difs.items()))
    if not novo["FECHAMENTO"] and vol and all(b.get("metaDia") is None for b in vol if not b["unavailable"]):
        avisos.append("meta do dia do volume indisponível (META_RECUPERAVEL_ROTA não veio): metaDia = null")
    avisos += _gerencias(novo)
    avisos += _incentivo(novo)
    avisos += _sem_compra_mes(novo)
    avisos += _neg_hoje(novo)
    e_ma, a_ma = _mes_anterior(novo)
    erros += e_ma
    avisos += a_ma
    e_cad, a_cad = _caderno(novo)
    erros += e_cad
    avisos += a_cad
    e_it, a_it = _caderno_itens(novo)
    erros += e_it
    avisos += a_it
    e_cli, a_cli = _caderno_clientes(novo)
    erros += e_cli
    avisos += a_cli
    avisos += _cobertos_caderno(novo)
    avisos += _volume_cliente_itens(novo)
    if sum(novo["VISITAS_DIA"]["geral"].values()) == 0:
        avisos.append("nenhuma visita agendada hoje (fim de semana/feriado ou VISITA_HOJE mudou?)")

    if anterior:
        rotas_ant = _rotas(anterior)
        por_gc, por_gc_ant = _rotas_por_gc(novo), _rotas_por_gc(anterior)
        quedas = []
        # por gerência; gerência que não estava na versão publicada (nova) não é comparada
        for gc, ant in por_gc_ant.items():
            nov = por_gc.get(gc, {})
            base_ant = sum(d.get("baseTotal", 0) for d in ant.values())
            base_gc = sum(d.get("baseTotal", 0) for d in nov.values())
            vol_ant, vol_novo = _volume_real(ant), _volume_real(nov)
            # nº de rotas sem as rotas ocultas dos clientes em rotas EV* (aparecem e somem com esse Real)
            n_ant = len(set(ant) - set(anterior.get("EVENTUAIS_ROTAS") or []))
            n_novo = len(set(nov) - eventuais)
            if n_ant and n_novo < MIN_ROTAS * n_ant:
                quedas.append(f"{gc}: rotas caíram de {n_ant} para {n_novo}")
            if base_ant and base_gc < MIN_CLIENTES * base_ant:
                quedas.append(f"{gc}: clientes na base caíram de {base_ant} para {base_gc}")
            if vol_ant > 0 and vol_novo < MIN_VOLUME * vol_ant:
                quedas.append(f"{gc}: volume real caiu de {vol_ant:.0f} para {vol_novo:.0f} (NF_STATUS / STATUS_NF_REAL?)")
        if anterior.get("MES_LABEL") == novo["MES_LABEL"]:
            erros += quedas
        else:   # virada do mês de referência: só avisa
            avisos += [f"virada {anterior.get('MES_LABEL')} -> {novo['MES_LABEL']}: {q}" for q in quedas]
        # a rota oculta dos clientes em rotas EV* some quando a gerência fica sem esse Real: não é aviso
        sumiram = sorted(set(rotas_ant) - set(rotas) - set(anterior.get("EVENTUAIS_ROTAS") or []))
        if sumiram:
            avisos.append(f"rotas que saíram: {', '.join(sumiram[:20])}")
    return erros, avisos


def validar_online(novo: dict) -> tuple[list[str], list[str]]:
    erros, avisos = [], []
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}", str(novo.get("updatedAt", ""))):
        erros.append(f"updatedAt inválido: {novo.get('updatedAt')!r}")
    for k in ("rotas", "clientes", "volume"):
        if not isinstance(novo.get(k), dict):
            erros.append(f"online.{k} ausente")
    if not erros and not novo["clientes"] and not novo["volume"]:
        avisos.append("nenhuma venda online hoje até agora")
    if not erros:
        avisos += _itens_online(novo)
    return erros, avisos


# ------------------------------------------- arquivos por gerência (frontend/data/gc/, gerador/por_gerencia.py)
def _rotas_de(obj: dict) -> set[str]:
    return {r for por_sv in (obj.get("DATA") or {}).values() for rs in por_sv.values() for r in (rs or {})}


def validar_por_gerencia(payload: dict, objetos: dict[str, dict], tamanhos: dict[str, int], indice: dict,
                         lido) -> tuple[list[str], list[str]]:
    """Confere os arquivos por gerência já gravados; devolve (DIVERGÊNCIAS, avisos). **Nunca derruba a rodada**: a
    fonte é o payload completo, que já passou pela validação, e os arquivos são cópia filtrada dele.

    Uma DIVERGÊNCIA não reprova nada, mas faz o `gc/indice.json` ser APAGADO (`por_gerencia.gravar`), e sem o selo
    o front não usa a pasta: melhor cair no arquivo completo do que servir um arquivo por gerência velho. São
    divergências: a união das rotas dos payloads por gerência não ser a do completo, uma rota em dois arquivos e o
    sha256/bytes do índice não baterem com o arquivo gravado. Arquivo por gerência maior que o completo é só aviso
    (não compromete o conjunto).

    `objetos` = {'payload_G2.json': {...}, ...} como foram montados, `tamanhos` = os bytes de cada um (já
    serializados por quem chama, incluindo 'payload.json' = o completo) e `lido(nome)` = os bytes GRAVADOS (ou None)."""
    divergencias: list[str] = []
    avisos: list[str] = []
    completo = tamanhos.get("payload.json") or len(saida.serializar(payload))
    grandes = [n for n in objetos if n.startswith("payload_") and tamanhos.get(n, 0) > completo]
    if grandes:
        avisos.append(f"gc/: arquivo por gerência maior que o payload.json completo: {', '.join(sorted(grandes))}")

    todas = _rotas_de(payload)
    vistas: dict[str, str] = {}
    repetidas: list[str] = []
    for nome, obj in sorted(objetos.items()):
        if not nome.startswith("payload_"):
            continue
        for r in sorted(_rotas_de(obj)):
            if r in vistas:
                repetidas.append(f"{r} ({vistas[r]} e {nome})")
            vistas[r] = nome
    if repetidas:
        divergencias.append(f"gc/: rota em mais de um arquivo: {', '.join(repetidas[:10])}")
    faltam = sorted(todas - set(vistas))
    sobram = sorted(set(vistas) - todas)
    if faltam or sobram:
        divergencias.append(f"gc/: a união das rotas dos arquivos por gerência ({len(vistas)}) não é a do payload "
                      f"({len(todas)}): faltam {faltam[:10]}, sobram {sobram[:10]}")

    fora: list[str] = []
    for d in (indice.get("ARQUIVOS") or {}).values():
        for lado in ("payload", "online"):
            info = d.get(lado)
            if not info:
                continue
            dados = lido(info["arquivo"])
            if dados is None or hashlib.sha256(dados).hexdigest() != info.get("sha256") \
                    or len(dados) != info.get("bytes"):
                fora.append(info["arquivo"])
    if fora:
        divergencias.append(f"gc/indice.json: sha256/bytes diferentes do arquivo gravado em: {', '.join(sorted(fora))}")
    return divergencias, avisos

# ------------------------------------------------------------------ fechamentos.json (gerador/fechamentos.py)
def _numeros(obj) -> list[float]:
    if isinstance(obj, bool):
        return []
    if isinstance(obj, (int, float)):
        return [obj]
    if isinstance(obj, dict):
        return [x for v in obj.values() for x in _numeros(v)]
    if isinstance(obj, (list, tuple)):
        return [x for v in obj for x in _numeros(v)]
    return []


def _real_band(mes: dict) -> dict[str, float | None]:
    band = (mes.get("GC") or {}).get("BAND") or []
    return {k: (par[1] if par else None) for k, par in zip(mes.get("IND") or [], band)}


def validar_fechamentos(novo: dict | None, anterior: dict | None, meses_esperados: list[str]) -> tuple[list[str], list[str]]:
    """Confere o fechamentos.json. Erro só NaN/inf (o arquivo não é gravado; a rodada e o payload seguem). Avisos:
    mês esperado ausente, Real da BAND 0 num macro e Real de M-1 da BAND que caiu mais de M.FECHAMENTOS_QUEDA_AVISO
    contra o publicado do MESMO mês. `meses_esperados` = ANOMES de M-1, M-2 e M-3, nessa ordem."""
    erros, avisos = [], []
    if novo is None:
        return erros, ["fechamentos.json: nenhum mês nesta rodada (o publicado fica como está)"]
    if any(not math.isfinite(x) for x in _numeros(novo)):
        erros.append("fechamentos.json: valor NaN ou infinito")
        return erros, avisos
    meses = {m.get("ANOMES"): m for m in novo.get("MESES") or []}
    faltam = [a for a in meses_esperados if a not in meses]
    if faltam:
        avisos.append(f"fechamentos.json: mês ausente: {', '.join(faltam)}")
    for a, mes in meses.items():
        for k, v in _real_band(mes).items():
            if not v:
                avisos.append(f"fechamentos.json: {mes.get('MES_LABEL')} com Real da BAND 0 em {M.LABELS.get(k, k)}")
    if meses_esperados and anterior:
        m1 = meses_esperados[0]
        ant = {m.get("ANOMES"): m for m in anterior.get("MESES") or [] if isinstance(m, dict)}.get(m1)
        if ant and m1 in meses:
            novo_b, ant_b = _real_band(meses[m1]), _real_band(ant)
            for k, v in novo_b.items():
                a = ant_b.get(k)
                if a and v is not None and v < a * (1 - M.FECHAMENTOS_QUEDA_AVISO):
                    avisos.append(f"fechamentos.json: Real de {meses[m1].get('MES_LABEL')} na BAND caiu em "
                                  f"{M.LABELS.get(k, k)}: {a:.1f} -> {v:.1f} ({(v / a - 1) * 100:.1f}%)")
    return erros, avisos
