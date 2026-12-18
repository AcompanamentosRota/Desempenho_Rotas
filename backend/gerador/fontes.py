"""
fontes.py — Consulta o Datasphere e normaliza as linhas em tipos.Fontes.

Consultas (todas analíticas, space DW_BND_COM_SAP; nomes e filtros em mapeamento.py):

  calendario  AM_BND_MTR_CALENDARIO_DATA_ATUAL  dias úteis do mês / dia útil de hoje
  base        AM_BND_BASE_CLIENTE               versão corrente dos clientes ativos das gerências do
                                                painel: rota, visita de hoje, supervisor, vendedor, rede
  vendas      AM_FAT_BND_ANALISE_META           rota x cliente x agrupador (os 17 agrupadores do painel, os
                                                extras de volume/GDM e os 3 do incentivo, M.AGRUPADORES_CONSULTA_VENDAS;
                                                uma consulta por gerência, em paralelo): cobertura do mês,
                                                compras e volume de hoje (online, só pedidos 'Inc. e Exp.' com
                                                DATA_MOVIMENTO depois do último dia útil fechado,
                                                filtro_online_depois), meta (META_NEG) por cliente, segmento do
                                                cliente; sem as NF canceladas; clientes em rotas EV* pela
                                                gerência comercial
  vol_real    AM_FAT_BND_ANALISE_META           rota x cliente x macro de volume x NF_STATUS (por gerência):
                                                Vol Real = FX_VOL_PADRAO_FAT com status em M.STATUS_NF_REAL;
                                                clientes em rotas EV* também pela gerência comercial (eventuais),
                                                só as vendas com rota da meta (como o SAC)
  meta_neg    AM_FAT_BND_ANALISE_META           rota x macro: soma de META_NEG do mês e da parte restante
                                                (DATA_MOVIMENTO de hoje ao fim do mês só no $filter)
  meta_dia    AM_FAT_BND_ANALISE_META           rota da meta x macro: META_RECUPERAVEL_ROTA com DATA_MOVIMENTO =
                                                hoje no $filter (se der erro, repete por gerência)
  neg_hoje    AM_FAT_BND_ANALISE_META           rota da meta x macro: META_NEG com DATA_MOVIMENTO = hoje no $filter
                                                (negHoje; pela rota do cliente se a curva cair nela; só dia útil
                                                fora do fechamento; falhou = negHoje null em todas as rotas)
  metas       AM_FAT_BND_ANALISE_META           rota x agrupador da meta: meta de cobertura e META_VOLUME
                                                (a meta de volume da rota, denominador do volume)
  metas_gc    AM_FAT_BND_ANALISE_META           META_VOLUME e META_COBERTURA do mês por rota -> gerência
                                                (decide o fim do fechamento do mês)
  comodato    AM_FAT_BND_COMODATO               geladeiras Total Ko em contrato: giro zero (Venda Zero)
                                                e ativas; meta de Venda Zero por gerência
  mês anterior AM_FAT_BND_ANALISE_META          Vol Real até o corte, META_VOLUME e META_NEG do mês anterior
                                                (chave MES_ANTERIOR, gerador/mes_anterior.py): threads daemon com
                                                limite de 60 s; falhou ou demorou = chave fora, a rodada segue
  caderno     AM_FAT_BND_ANALISE_META           pré-venda do último dia útil fechado (volume pela rota da meta e
                                                cobertura por rota x cliente, DATA_MOVIMENTO = DATA_ONTEM só no
                                                $filter) e o mês anterior INTEIRO (chaves PRE_VENDA e
                                                MES_ANT_CHEIO, gerador/caderno.py): threads daemon com limite
                                                próprio; falhou ou demorou = chave fora, a rodada segue
  itens       AM_FAT_BND_ANALISE_META           os itens da planilha de segmentação (chave CADERNO_ITENS,
                                                gerador/caderno_itens.py): Vol Real, metas, curva da META_NEG,
                                                meta do dia, cobertura e o B2B (ORIGEM_Pedido eq 'B2B', sem
                                                agrupador no groupby), mais a pré-venda e o mês anterior inteiro
                                                deles; threads daemon com limite próprio, chave fora se falhar

Todas agregam no servidor (modo analítico: o $select de dimensões é o groupby) e rodam em paralelo;
DATA_MOVIMENTO só aparece no $filter, nunca no groupby (por dia seriam ~25 mil linhas e ~150 s).

Fechamento do mês (calendario.em_fechamento): o payload inteiro passa a ser do mês anterior (cal.anomes),
Venda Zero fica indisponível e o online continua sendo o de hoje (pedidos do mês atual).

Falha no comodato não derruba a execução (Venda Zero fica indisponível); falha na meta do dia
deixa metaDia = null e na META_NEG de hoje, negHoje = null (registrado no log). Falha nas demais interrompe sem gravar nada.
"""
from __future__ import annotations

import logging
import re
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from . import calendario as calmod
from . import modelo
from . import mapeamento as M
from .consulta import Consulta, e, eq, ou
from .mapeamento import ColBase as B, ColCalendario as CC, ColComodato as CO, ColMeta as CM
from .texto import data, inteiro, limpar, normalizar, numero, titulo
from .tipos import Calendario, Cliente, Equipamento, Fontes, Online, VolumeRota

log = logging.getLogger(__name__)


class ErroMapeamento(Exception):
    """Coluna esperada não existe no modelo do Datasphere (ajuste gerador/mapeamento.py)."""


def _colunas(cons: Consulta, objeto: str, obrigatorias: list[str], opcionais: list[str] = ()) -> list[str]:
    existentes = set(cons.colunas(objeto))
    faltando = [c for c in obrigatorias if c not in existentes]
    if faltando:
        raise ErroMapeamento(f"{objeto}: colunas não encontradas no $metadata: {', '.join(faltando)}. "
                             f"Rode scripts/descobrir.py e ajuste gerador/mapeamento.py.")
    sem = [c for c in opcionais if c not in existentes]
    if sem:
        log.warning("%s: colunas opcionais ausentes (ignoradas): %s", objeto, ", ".join(sem))
    return list(dict.fromkeys(list(obrigatorias) + [c for c in opcionais if c in existentes]))


def _formatar_dias(valor: object) -> str:
    """'SEG-QUI' / 'Seg - Qui' -> 'Seg - Qui' (mesmo formato da tabela DIAS); '--' -> ''."""
    texto = limpar(valor)
    partes = [p.strip() for p in re.split(r"\s*-\s*|\s*/\s*|\s*,\s*", texto) if p.strip()]
    return " - ".join(p[:1].upper() + p[1:3].lower() for p in partes)


def _vazio(valor: object) -> bool:
    return normalizar(valor) in ("", "--", "#", "0", "NAO ATRIBUIDO", "NOT ASSIGNED", "INDETERMINADO")


def _rota(valor: object) -> str:
    return limpar(valor).upper()


# ------------------------------------------------------------------ calendário
def carregar_calendario(cons: Consulta, hoje: date) -> tuple[Calendario, list[dict]]:
    """Calendário do mês de hoje + as linhas do Datasphere (usadas também no fechamento; [] se falhou)."""
    linhas: list[dict] = []
    try:
        linhas = cons.linhas(M.OBJ_CALENDARIO, [CC.DATA, CC.DIAS_UTEIS_MES, CC.DIA_UTIL, CC.DIAS_RESTANTES])
        cal = calmod.do_datasphere(linhas, hoje)
        if cal:
            return cal, linhas
        log.warning("Calendário do Datasphere sem linha para %s; usando cálculo local.", hoje)
    except Exception as erro:   # noqa: BLE001 - qualquer falha cai no plano B
        log.warning("Calendário do Datasphere indisponível (%s); usando cálculo local.", erro)
    return calmod.calcular_local(hoje), linhas


# ------------------------------------------------------------------ base de clientes
def carregar_clientes(cons: Consulta, rota: str | None = None,
                      estatisticas: dict | None = None) -> tuple[list[Cliente], list[str]]:
    """Clientes do painel + valores originais de GC presentes (dividem a consulta de vendas).

    Nada sai em silêncio: as linhas ignoradas são contadas por gerência e motivo (em `estatisticas`,
    se informado, e no log), assim como os supervisores cujo prefixo não é sigla da gerência de origem.
    """
    ignoradas: dict = defaultdict(lambda: defaultdict(int))
    fora_padrao: dict = defaultdict(set)
    sel = _colunas(cons, M.OBJ_BASE_CLIENTE,
                   [B.ROTA, B.CLIENTE, B.NOME, B.SEGMENTO, B.DIA_VISITA, B.VISITA_HOJE, B.GC, B.SUPERVISOR,
                    B.NOME_SUPERVISOR, B.VENDEDOR, B.QUANTIDADE],
                   [B.REDE_NOME])
    filtro = e(M.FILTRO_BASE_CLIENTE, ou(B.GC, M.GC_ORIGEM), eq(B.ROTA, rota) if rota else None)
    linhas = cons.linhas(M.OBJ_BASE_CLIENTE, sel, filtro)
    clientes, gcs, ignorados = [], set(), 0
    for l in linhas:
        pv, r, sv = inteiro(l.get(B.CLIENTE)), _rota(l.get(B.ROTA)), M.codigo_sv(l.get(B.SUPERVISOR))
        origem = limpar(l.get(B.GC))
        motivo = ("sem PV" if pv is None else "rota vazia ou eventual (EV*)" if not M.rota_do_painel(r)
                  else "supervisor de balcão (SV.BL.*)" if sv.startswith(M.SV_IGNORAR_PREFIXOS)
                  else "supervisor fora do padrão SV.<sigla>.<n>" if not M.sv_do_painel(sv) else None)
        if motivo:
            ignorados += 1
            ignoradas[origem][motivo] += 1
            continue
        if not M.sigla_esperada(origem, M.gc_do_sv(sv)):
            fora_padrao[origem].add(sv)
        gcs.add(str(l.get(B.GC) or ""))
        rede = "" if _vazio(l.get(B.REDE_NOME)) else limpar(l.get(B.REDE_NOME)).upper()
        segmento = "" if _vazio(l.get(B.SEGMENTO)) else limpar(l.get(B.SEGMENTO))
        clientes.append(Cliente(
            pv=pv, nome=limpar(l.get(B.NOME)).upper(), rota=r, gc=M.gc_do_sv(sv), sv=sv,
            nome_sv=limpar(l.get(B.NOME_SUPERVISOR)).upper(), consultor=limpar(l.get(B.VENDEDOR)).upper(),
            segmento=segmento, dia_visita="" if _vazio(l.get(B.DIA_VISITA)) else _formatar_dias(l.get(B.DIA_VISITA)),
            visita_hoje=M.eh_sim(l.get(B.VISITA_HOJE)), rede=rede))
    log.info("Base de clientes: %d clientes em %d rotas (%d linhas fora do painel ignoradas)",
             len(clientes), len({c.rota for c in clientes}), ignorados)
    for origem, motivos in sorted(ignoradas.items()):
        log.info("  %s: ignoradas %s", origem or "(sem gerência)", dict(motivos))
    for origem, svs in sorted(fora_padrao.items()):
        log.warning("  %s: supervisores com prefixo fora das siglas da gerência (entram pelo prefixo): %s",
                    origem, ", ".join(sorted(svs)))
    if estatisticas is not None:
        estatisticas["ignoradas"] = {o: dict(m) for o, m in ignoradas.items()}
        estatisticas["fora_padrao"] = {o: sorted(v) for o, v in fora_padrao.items()}
    return clientes, sorted(g for g in gcs if g)


# ------------------------------------------------------------------ vendas do mês + online
def _por_gerencia(obj: str, sel: list[str], filtro: str | None, gcs_originais: list[str], rota: str | None) -> dict:
    """Uma consulta por gerência (rodam em paralelo; cada uma bem menor que a consulta inteira)."""
    if rota or not gcs_originais:
        return {"todas": (obj, sel, filtro)}
    return {g: (obj, sel, e(filtro, eq(CM.GC, g))) for g in gcs_originais}


def carregar_vendas(cons: Consulta, anomes: str, gcs_originais: list[str], rota: str | None, online: Online,
                    so_pedidos_hoje: bool = False, data_ontem: date | None = None):
    """Cobertura do mês, compras, meta por cliente e online de hoje.

    Sem as NF canceladas (M.FILTRO_SEM_NF_CANCELADA no $filter): não contam na cobertura nem nas compras do mês.
    Clientes em rotas EV*: a cobertura também vai para a rota oculta da gerência comercial do cliente
    (M.rota_eventuais); `carregar` só a mantém nas gerências com rotas no painel.
    so_pedidos_hoje: só as linhas WF Online (fechamento do mês: o online de hoje é do mês atual,
    enquanto o resto do payload é do mês anterior).
    data_ontem: último dia útil fechado (DATA_ONTEM do payload). Com ele, as linhas WF Online só entram se o
    DATA_MOVIMENTO for DEPOIS dele (filtro_online_depois): o online do painel fica só com os pedidos ainda não
    fechados. None (desconhecido) = o filtro de situação de sempre, como antes.
    """
    obj = M.OBJ_META
    sel = _colunas(cons, obj, [CM.ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.COB_MES, CM.VOL_MES],
                   [CM.COB_ONLINE, CM.COB_ONLINE_GERAL, CM.VOL_ONLINE, CM.META_VOLUME_CLIENTE, CM.SEGMENTO,
                    CM.GC_COMERCIAL])
    # só confere: entram no $filter, não no $select
    _colunas(cons, obj, [CM.FONTE, CM.SITUACAO_PEDIDO, CM.NF_STATUS])
    base = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_CONSULTA_VENDAS), M.FILTRO_PEDIDOS_ONLINE,
             filtro_online_depois(cons, data_ontem), M.FILTRO_SEM_NF_CANCELADA,
             eq(CM.FONTE, "WF Online") if so_pedidos_hoje else None,
             eq(CM.ROTA, rota) if rota else None)
    partes = _por_gerencia(obj, sel, base, gcs_originais, rota)
    linhas = [l for ls in cons.em_paralelo(partes).values() for l in ls]

    cobertos: dict = defaultdict(lambda: defaultdict(set))
    compraram: dict = defaultdict(set)
    meta_cli: dict = defaultdict(lambda: defaultdict(dict))
    segmento: dict[int, str] = {}
    ev_sem_gc: dict = defaultdict(set)   # cobertura de clientes em rotas EV* sem gerência comercial do painel
    for l in linhas:
        r, pv = _rota(l.get(CM.ROTA)), inteiro(l.get(CM.CLIENTE))
        if not r or pv is None:
            continue
        ag = l.get(CM.AGRUPADOR)
        # compras do mês, cobertura e "qualquer compra hoje" só com os 17 agrupadores do painel
        do_painel = M.agrupador_do_painel(ag)
        if do_painel:
            compraram[r]   # rota presente na fonte de vendas (mesmo sem compra)
        if not _vazio(l.get(CM.SEGMENTO)):
            segmento[pv] = limpar(l.get(CM.SEGMENTO))
        k_cob, k_vol = M.indicador_cobertura(ag), M.indicador_volume(ag)
        cob_mes, vol_mes = numero(l.get(CM.COB_MES)), numero(l.get(CM.VOL_MES))
        cob_on, cob_on_g = numero(l.get(CM.COB_ONLINE)), numero(l.get(CM.COB_ONLINE_GERAL))
        vol_on = numero(l.get(CM.VOL_ONLINE))
        if do_painel and (cob_mes > 0 or vol_mes > 0):
            compraram[r].add(pv)
        if k_cob and cob_mes > 0:
            cobertos[r][k_cob].add(pv)
            if M.rota_eventual(r):
                gc = _sigla_gc(l.get(CM.GC_COMERCIAL)) if CM.GC_COMERCIAL in sel else None
                if gc:
                    cobertos[M.rota_eventuais(gc)][k_cob].add(pv)
                else:
                    ev_sem_gc[k_cob].add(pv)
        if k_cob and cob_on > 0:
            online.clientes.setdefault(r, {}).setdefault(k_cob, set()).add(pv)
        if do_painel and (cob_on > 0 or cob_on_g > 0 or vol_on > 0):
            online.qualquer.setdefault(r, set()).add(pv)
        if vol_on and M.agrupador_gdm(ag):   # Desempenho GDM: online de hoje nos agrupadores do GDM
            g = online.gdm_cliente.setdefault(r, {})
            g[pv] = g.get(pv, 0.0) + vol_on
        if k_vol:
            if vol_on:
                online.volume.setdefault(r, {}).setdefault(k_vol, 0.0)
                online.volume[r][k_vol] += vol_on
                por_cli = online.volume_cliente.setdefault(r, {}).setdefault(pv, {})
                por_cli[k_vol] = por_cli.get(k_vol, 0.0) + vol_on
            meta_c = l.get(CM.META_VOLUME_CLIENTE)
            if meta_c not in (None, ""):
                meta_cli[r][pv][k_vol] = meta_cli[r][pv].get(k_vol, 0.0) + numero(meta_c)
    log.info("Vendas: %d linhas, %d rotas, %d com venda online hoje", len(linhas), len(compraram), len(online.qualquer))
    if ev_sem_gc:
        log.warning("Cobertura de clientes em rotas EV* sem gerência comercial do painel (%s; fica fora): %s",
                    CM.GC_COMERCIAL if CM.GC_COMERCIAL in sel else f"{CM.GC_COMERCIAL} fora do $metadata",
                    {M.LABELS.get(k, k): len(v) for k, v in sorted(ev_sem_gc.items())})
    return cobertos, compraram, meta_cli, segmento


# ------------------------------------------------------------------ volume (critério do SAC)
@dataclass
class VolumeMes:
    """Vol Real do mês (FX_VOL_PADRAO_FAT) separado por NF_STATUS."""
    real: dict = field(default_factory=dict)            # rota -> VOL -> Vol Real (status do SAC)
    real_cliente: dict = field(default_factory=dict)    # rota -> pv -> VOL -> Vol Real
    real_gdm_cliente: dict = field(default_factory=dict)  # rota -> pv -> faturado nos agrupadores do GDM
    todos_status: dict = field(default_factory=dict)    # rota -> VOL -> soma sem filtro de status (Real antigo)
    por_status: dict = field(default_factory=dict)      # status como veio -> [linhas, volume, conta no Vol Real]
    # gerência (sigla) -> VOL -> Vol Real dos clientes que estão em rotas EV*, pela gerência comercial do cliente
    # (só as vendas com rota da meta, como o SAC)
    eventuais: dict = field(default_factory=dict)


def _sigla_gc(valor: object) -> str | None:
    """'Gc. An' -> 'AN'; só as siglas do painel ('Gc. Me', '--' e as agrupadas -> None)."""
    g = M.codigo_gc(valor)
    return g if g in M.GC_NOMES else None


def sem_rota_da_meta(l: dict) -> bool:
    """Venda sem chave de meta (CD_ROTA_Chave_Meta_SAP '--' ou vazia): o SAC não a soma em gerência nenhuma (conferido
    em 27/10/2026 contra o Flash de Vendas: quase só 'Venda A Consumidor Final' em rotas EV*). Linha sem a coluna (fora
    do $select): False, como antes."""
    return CM.META_ROTA in l and _vazio(l.get(CM.META_ROTA))


def carregar_volume_real(cons: Consulta, anomes: str, gcs_originais: list[str], rota: str | None) -> VolumeMes:
    """Vol Real por rota x cliente x macro: só NF com status em M.STATUS_NF_REAL (comparado por normalizar).

    Agregado no servidor por rota x cliente x agrupador x status (sem dia), uma consulta por gerência.
    O status entra no $select (e não no $filter) para a comparação não depender da grafia exata.
    Clientes em rotas EV* também vão para `eventuais`, pela gerência comercial do cliente (M.ColMeta.GC_COMERCIAL),
    como o SAC soma; sem a coluna no $metadata, ficam fora (aviso no log). Só as vendas com rota da meta
    (M.ColMeta.META_ROTA; decisão de 27/10/2026, como o SAC): as sem chave de meta ficam fora (log por gerência e rota);
    sem a coluna no $metadata, entram todas (aviso).
    """
    obj = M.OBJ_META
    sel = _colunas(cons, obj, [CM.ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.NF_STATUS, CM.VOL_MES],
                   [CM.GC_COMERCIAL, CM.META_ROTA])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_VOL_REAL),
               M.FILTRO_PEDIDOS_ONLINE, eq(CM.ROTA, rota) if rota else None)
    linhas = [l for ls in cons.em_paralelo(_por_gerencia(obj, sel, filtro, gcs_originais, rota)).values() for l in ls]
    vm = VolumeMes()
    sem_gc: dict = defaultdict(float)    # Real de clientes em rotas EV* sem gerência comercial do painel
    sem_meta: dict = defaultdict(lambda: defaultdict(float))   # "GC rota EV*" -> VOL -> Real sem rota da meta
    for l in linhas:
        r, pv, ag = _rota(l.get(CM.ROTA)), inteiro(l.get(CM.CLIENTE)), l.get(CM.AGRUPADOR)
        vol, status = numero(l.get(CM.VOL_MES)), l.get(CM.NF_STATUS)
        conta = M.status_nf_real(status)
        # Desempenho GDM: mesmo filtro de NF_STATUS, somando os agrupadores do GDM (só nesse quadrinho)
        if r and pv is not None and conta and M.agrupador_gdm(ag):
            g = vm.real_gdm_cliente.setdefault(r, {})
            g[pv] = g.get(pv, 0.0) + vol
        k = M.indicador_volume(ag)
        if not r or not k:
            continue
        if k in M.INDICADORES_VOLUME:   # estatística por status e "Real atual" só dos 5 macros (conferência)
            st = vm.por_status.setdefault(limpar(status), [0, 0.0, conta])
            st[0] += 1
            st[1] += vol
            tot = vm.todos_status.setdefault(r, {})
            tot[k] = tot.get(k, 0.0) + vol
        if not conta:
            continue
        rr = vm.real.setdefault(r, {})
        rr[k] = rr.get(k, 0.0) + vol
        if pv is not None:
            rc = vm.real_cliente.setdefault(r, {}).setdefault(pv, {})
            rc[k] = rc.get(k, 0.0) + vol
        if M.rota_eventual(r) and CM.GC_COMERCIAL in sel:
            gc = _sigla_gc(l.get(CM.GC_COMERCIAL))
            if sem_rota_da_meta(l):
                sem_meta[f"{M.codigo_gc(l.get(CM.GC_COMERCIAL)) or '--'} {r}"][k] += vol
            elif gc:
                ev = vm.eventuais.setdefault(gc, {})
                ev[k] = ev.get(k, 0.0) + vol
            else:
                sem_gc[k] += vol
    fora = {s: round(v[1], 1) for s, v in vm.por_status.items() if not v[2]}
    log.info("Vol Real: %d linhas, %d rotas; status fora do Vol Real: %s", len(linhas), len(vm.real), fora or "nenhum")
    if vm.eventuais:
        log.info("Vol Real de clientes em rotas EV* por gerência comercial: %s",
                 {g: {M.LABELS.get(k, k): round(v, 1) for k, v in ks.items()} for g, ks in sorted(vm.eventuais.items())})
    if sem_meta:
        log.info("Vol Real de rotas EV* sem rota da meta (fica fora, como o SAC): %s",
                 {gr: {M.LABELS.get(k, k): round(v, 1) for k, v in ks.items()} for gr, ks in sorted(sem_meta.items())})
    if sem_gc:
        log.warning("Vol Real de clientes em rotas EV* sem gerência comercial do painel (%s; fica fora): %s",
                    CM.GC_COMERCIAL, {M.LABELS.get(k, k): round(v, 1) for k, v in sem_gc.items()})
    if linhas and CM.GC_COMERCIAL not in sel:
        log.warning("%s fora do $metadata: o Real dos clientes em rotas EV* fica fora do total da gerência.",
                    CM.GC_COMERCIAL)
    elif linhas and CM.META_ROTA not in sel:
        log.warning("%s fora do $metadata: o Real das rotas EV* entra inteiro, também as vendas sem rota da meta "
                    "(o SAC não as soma).", CM.META_ROTA)
    if linhas and not vm.real:
        log.error("Nenhum NF_STATUS bateu com %s (vieram: %s). Ajuste M.STATUS_NF_REAL.",
                  M.STATUS_NF_REAL, sorted(vm.por_status))
    return vm


def volume_eventuais(vm: VolumeMes, gc_da_rota: dict[str, str]) -> dict[str, tuple[str, dict[str, float]]]:
    """{rota oculta (M.rota_eventuais): (gerência, {VOL: Vol Real})} dos clientes em rotas EV*.

    Só nas gerências com rotas no painel e nos volumes da gerência (M.volume_extra_da_gc); o resto vai para o log.
    Com --rota a consulta do Vol Real já vem só com a rota pedida (nunca uma EV*): fica vazio.
    """
    gcs_painel = set(gc_da_rota.values())
    out = {}
    for gc, ks in sorted(vm.eventuais.items()):
        if gc not in gcs_painel:
            log.warning("Real de clientes em rotas EV* da %s fica fora: gerência sem rotas no painel (%s).", gc,
                        {M.LABELS.get(k, k): round(v, 1) for k, v in ks.items()})
            continue
        vols = {k: v for k, v in ks.items() if v and M.volume_extra_da_gc(k, gc)}
        if vols:
            out[M.rota_eventuais(gc)] = (gc, vols)
    return out


def ultimo_dia(d: date) -> date:
    """Último dia do mês de `d`."""
    return (date(d.year, d.month, 28) + timedelta(days=4)).replace(day=1) - timedelta(days=1)


def literal_data(cons: Consulta, d: date) -> str:
    """Literal OData de DATA_MOVIMENTO para `d`, pelo tipo do $metadata.

    Edm.Date -> 2026-10-17; Edm.DateTime* -> 2026-10-17T00:00:00Z; texto -> '2026-10-17' ou '20261017'
    (o formato do texto sai de uma linha de amostra, consultada uma vez por execução).
    """
    tipo = cons.tipo(M.OBJ_META, CM.DATA) if hasattr(cons, "tipo") else None
    if tipo and "String" not in tipo:
        return f"{d.isoformat()}T00:00:00Z" if "DateTime" in tipo else d.isoformat()
    formato = getattr(cons, "_formato_data", None)
    if formato is None:
        amostra = cons.linhas(M.OBJ_META, [CM.DATA, CM.VOL_MES],
                              e(eq(CM.ANOMES, d.strftime("%Y%m")), eq(CM.AGRUPADOR, M.AGRUPADORES_VOLUME["VOL REFRIGERANTES"])),
                              top=1)
        bruto = limpar(amostra[0].get(CM.DATA)) if amostra else ""
        formato = "%Y%m%d" if len(bruto) == 8 and bruto.isdigit() else "%Y-%m-%d"
        cons._formato_data = formato
    return "'" + d.strftime(formato) + "'"


def filtro_restante(cons: Consulta, hoje: date) -> str:
    """DATA_MOVIMENTO de hoje (inclusive) até o último dia do mês de hoje."""
    return f"{CM.DATA} ge {literal_data(cons, hoje)} and {CM.DATA} le {literal_data(cons, ultimo_dia(hoje))}"


def filtro_hoje(cons: Consulta, hoje: date) -> str:
    return f"{CM.DATA} eq {literal_data(cons, hoje)}"


def filtro_online_depois(cons: Consulta, data_ontem: date | None) -> str | None:
    """Termo do $filter que deixa no online só os pedidos DEPOIS do último dia útil fechado (decisão da Karen,
    04/12/2026).

    `(FONTE ne 'WF Online' or DATA_MOVIMENTO gt <DATA_ONTEM>)`: só as linhas 'WF Online' são afetadas — as Basis
    (cobertura e compras do mês) e as Meta NEG (meta por cliente) continuam inteiras. A data vai só no $filter,
    nunca no groupby (por dia a consulta explode: ~25 mil linhas e ~150 s por medida).

    Por que: a BAND trabalha com pedido imediato (digitado e faturado no mesmo dia), então o online tem de ser o
    que ainda não fechou. A linha 'WF Online' só sai da fonte quando o pedido é faturado; em 03/12/2026, com os
    pedidos de 02/12 não exportados (incidente da T.I.), o online trouxe 5.741,7 cx de Refrigerantes de um dia
    anterior (3,6% da BAND, 30% na DI).

    Em dia útil comum o corte deixa só hoje; na segunda, sábado + domingo + segunda; no dia seguinte a um feriado,
    o feriado e hoje. `data_ontem` None (desconhecido) = None, e o chamador segue com o filtro de sempre.
    """
    if data_ontem is None:
        return None
    return f"({CM.FONTE} ne 'WF Online' or {CM.DATA} gt {literal_data(cons, data_ontem)})"


def _por_rota(cons: Consulta, medida: str, anomes: str, gcs_originais: list[str], rota: str | None,
              filtro_extra: str | None = None, col_rota: str = CM.ROTA) -> dict:
    """{rota: {VOL: medida}} agregado no servidor por rota x agrupador (sem dia e sem cliente).

    col_rota: CD_ROTA_Clien (rota atual do cliente, padrão) ou CD_ROTA_Chave_Meta_SAP (rota da meta).
    Se a consulta inteira falhar (ex.: HTTP 500 do objeto analítico), repete dividindo por gerência.
    """
    obj = M.OBJ_META
    sel = _colunas(cons, obj, [col_rota, CM.AGRUPADOR, medida])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_VOLUME_CONSULTA), filtro_extra,
               eq(col_rota, rota) if rota else None)
    try:
        linhas = cons.linhas(obj, sel, filtro)
    except Exception as erro:   # noqa: BLE001
        if rota or not gcs_originais:
            raise
        log.warning("%s: consulta inteira falhou (%s); repetindo por gerência.", medida, erro)
        partes = _por_gerencia(obj, sel, filtro, gcs_originais, rota)
        linhas = [l for ls in cons.em_paralelo(partes).values() for l in ls]
    out: dict = defaultdict(dict)
    for l in linhas:
        r, k = _rota(l.get(col_rota)), M.indicador_volume(l.get(CM.AGRUPADOR))
        if r and k and l.get(medida) not in (None, ""):
            out[r][k] = out[r].get(k, 0.0) + numero(l.get(medida))
    return dict(out)


def _por_rota_dia(cons: Consulta, medida: str, anomes: str, rota: str | None) -> list[tuple[str, str, date | None, float]]:
    """(rota, VOL, DATA_MOVIMENTO, medida) por rota x macro x dia. Lenta (~150 s): só plano B do Neg Restante."""
    obj = M.OBJ_META
    sel = _colunas(cons, obj, [CM.ROTA, CM.AGRUPADOR, CM.DATA, medida])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_VOLUME_CONSULTA),
               eq(CM.ROTA, rota) if rota else None)
    out = []
    for l in cons.linhas(obj, sel, filtro):
        r, k = _rota(l.get(CM.ROTA)), M.indicador_volume(l.get(CM.AGRUPADOR))
        if r and k and l.get(medida) not in (None, ""):
            out.append((r, k, data(l.get(CM.DATA)), numero(l.get(medida))))
    return out


def meta_neg_e_restante(linhas: list[tuple[str, str, date | None, float]], hoje: date) -> tuple[dict, dict]:
    """Meta NEG do mês e Neg Restante (META_NEG de hoje, inclusive, até o fim do mês) a partir das linhas por dia."""
    meta: dict = defaultdict(dict)
    restante: dict = defaultdict(dict)
    sem_data = 0
    for r, k, d, v in linhas:
        meta[r][k] = meta[r].get(k, 0.0) + v
        restante[r].setdefault(k, 0.0)
        if d is None:
            sem_data += 1
        elif d >= hoje:
            restante[r][k] += v
    if sem_data:
        log.warning("META_NEG: %d linhas sem DATA_MOVIMENTO legível ficaram fora do Neg Restante.", sem_data)
    return dict(meta), dict(restante)


def carregar_meta_neg(cons: Consulta, anomes: str, gcs_originais: list[str], rota: str | None, hoje: date,
                      com_restante: bool = True, col_rota: str = CM.ROTA) -> tuple[dict, dict | None]:
    """Soma de META_NEG do mês e da parte restante (DATA_MOVIMENTO de hoje ao fim do mês) por rota x macro.

    Duas consultas em paralelo, sem a data no groupby. Se o filtro de data for recusado, o restante
    sai da consulta por dia (plano B, lento; só pela rota do cliente). com_restante=False (fechamento): só o mês.
    """
    if not com_restante:
        return _por_rota(cons, CM.META_NEG, anomes, gcs_originais, rota, col_rota=col_rota), None
    with ThreadPoolExecutor(max_workers=2) as ex:
        f_mes = ex.submit(_por_rota, cons, CM.META_NEG, anomes, gcs_originais, rota, None, col_rota)
        try:
            restante = _por_rota(cons, CM.META_NEG, anomes, gcs_originais, rota, filtro_restante(cons, hoje), col_rota)
        except Exception as erro:   # noqa: BLE001
            if col_rota != CM.ROTA:
                raise
            log.warning("META_NEG com filtro de DATA_MOVIMENTO falhou (%s); Neg Restante pela consulta por dia.", erro)
            restante = meta_neg_e_restante(_por_rota_dia(cons, CM.META_NEG, anomes, rota), hoje)[1]
        mes = f_mes.result()
    log.info("Meta NEG por %s: %d rotas", col_rota, len(mes))
    return mes, restante


ROTA_META, ROTA_CLIENTE = "rota_meta", "rota_cliente"


def carregar_curva_neg(cons: Consulta, anomes: str, gcs_originais: list[str], rota: str | None, hoje: date,
                       com_restante: bool = True) -> tuple[dict, dict | None, str]:
    """Curva da META_NEG (mês e restante) por rota: pela rota da META (CD_ROTA_Chave_Meta_SAP), como o SAC.

    Cliente transferido leva a META_NEG para a rota atual dele (CD_ROTA_Clien), então a rota da meta é a
    preferida. As duas consultas rodam juntas; se a da rota da meta falhar ou vier sem rota, vale a da
    rota do cliente (regra anterior, sempre escalonada). Devolve (mês, restante, ROTA_META | ROTA_CLIENTE).
    """
    with ThreadPoolExecutor(max_workers=2) as ex:
        f_meta = ex.submit(carregar_meta_neg, cons, anomes, gcs_originais, rota, hoje, com_restante, CM.META_ROTA)
        f_cli = ex.submit(carregar_meta_neg, cons, anomes, gcs_originais, rota, hoje, com_restante, CM.ROTA)
        try:
            mes, rest = f_meta.result()
            if any(v for ks in mes.values() for v in ks.values()):
                return mes, rest, ROTA_META
            log.warning("META_NEG por %s veio sem rota: usando a rota do cliente (%s).", CM.META_ROTA, CM.ROTA)
        except Exception as erro:   # noqa: BLE001
            log.warning("META_NEG por %s falhou (%s): usando a rota do cliente (%s).", CM.META_ROTA, erro, CM.ROTA)
        mes, rest = f_cli.result()
        return mes, rest, ROTA_CLIENTE


def carregar_neg_hoje(cons: Consulta, anomes: str, gcs_originais: list[str], rota: str | None, hoje: date,
                      col_rota: str = CM.META_ROTA) -> tuple[dict | None, float]:
    """META_NEG com DATA_MOVIMENTO = hoje no $filter (nunca no groupby), por rota x macro, pela coluna de rota da curva
    (CD_ROTA_Chave_Meta_SAP ou, no plano B da curva, CD_ROTA_Clien): a Neg de hoje bruta (modelo.neg_hoje).

    HTTP 500 da consulta inteira: repete por gerência (_por_rota). Devolve ({rota: {VOL: valor}} ou None, segundos):
    None se falhar ou vier sem nenhuma linha de hoje com valor (dia não útil); rota sem linha = 0 (fontes.carregar).
    """
    inicio = time.monotonic()
    try:
        dia = _por_rota(cons, CM.META_NEG, anomes, gcs_originais, rota, filtro_hoje(cons, hoje), col_rota)
    except Exception as erro:   # noqa: BLE001
        log.warning("META_NEG de hoje por %s falhou (%s): negHoje fica null.", col_rota, erro)
        return None, time.monotonic() - inicio
    if not any(v for ks in dia.values() for v in ks.values()):
        log.warning("META_NEG de hoje por %s sem linha com valor (dia não útil?): negHoje fica null.", col_rota)
        return None, time.monotonic() - inicio
    log.info("META_NEG de hoje por %s: %d rotas", col_rota, len(dia))
    return dia, time.monotonic() - inicio


def carregar_meta_dia(cons: Consulta, anomes: str, gcs_originais: list[str], rota: str | None, hoje: date) -> dict | None:
    """META_RECUPERAVEL_ROTA com DATA_MOVIMENTO = hoje no $filter, por rota da META x macro (sem linha = 0).

    Pela rota da meta (CD_ROTA_Chave_Meta_SAP), como o SAC: a meta de um cliente que está hoje numa rota EV* (ou
    foi transferido) fica na rota dona da meta (pela rota do cliente, AP perdia 783 cx e PO 137 em 20/10/2026).
    Se a consulta pela rota da meta falhar ou vier sem rota, vale a rota do cliente (regra anterior; aviso no log).
    None (metaDia = null no payload) se a medida não existir ou se as duas consultas falharem (inteiras e por gerência).
    """
    if CM.META_RECUPERAVEL not in set(cons.colunas(M.OBJ_META)):
        log.error("%s não existe no $metadata de %s: meta do dia fica null.", CM.META_RECUPERAVEL, M.OBJ_META)
        return None
    filtro = filtro_hoje(cons, hoje)
    try:
        dia = _por_rota(cons, CM.META_RECUPERAVEL, anomes, gcs_originais, rota, filtro, col_rota=CM.META_ROTA)
        if dia:
            return dia
    except Exception as erro:   # noqa: BLE001
        log.warning("%s por %s falhou (%s): usando a rota do cliente (%s).", CM.META_RECUPERAVEL, CM.META_ROTA,
                    erro, CM.ROTA)
    try:
        dia = _por_rota(cons, CM.META_RECUPERAVEL, anomes, gcs_originais, rota, filtro)
    except Exception as erro:   # noqa: BLE001
        log.error("Consulta de %s falhou (%s): meta do dia fica null.", CM.META_RECUPERAVEL, erro)
        return None
    if dia:
        log.warning("%s por %s veio sem rota: meta do dia pela rota do cliente (%s).", CM.META_RECUPERAVEL,
                    CM.META_ROTA, CM.ROTA)
    return dia


def carregar_metas_incentivo(cons: Consulta, anomes: str, rota: str | None) -> list[dict]:
    """META_COBERTURA dos 3 agrupadores do incentivo por rota (consulta à parte, só rota, agrupador e META_COBERTURA).

    Se falhar, o resto do painel segue: os itens do incentivo ficam sem meta ("Sem meta" na aba) e vai aviso no log.
    """
    try:
        return cons.linhas(M.OBJ_META, _colunas(cons, M.OBJ_META, [CM.META_ROTA, CM.META_AGRUPADOR, CM.META_COBERTURA]),
                           e(eq(CM.META_ANOMES, anomes), ou(CM.META_AGRUPADOR, M.AGRUPADORES_METAS_INCENTIVO),
                             eq(CM.META_ROTA, rota) if rota else None))
    except ErroMapeamento:
        raise
    except Exception as erro:   # noqa: BLE001
        log.warning("Metas do incentivo (Todos a Bordo 3.0) indisponíveis (%s): os itens ficam sem meta.", erro)
        return []


def carregar_metas(cons: Consulta, anomes: str, rota: str | None):
    """Metas por rota x agrupador: cobertura {rota: {ind: meta}} e META_VOLUME {rota: {VOL: meta}}.

    META_VOLUME é a meta de volume da rota (denominador do volume, como no SAC). A meta de cobertura do incentivo
    (chaves INC) vem de carregar_metas_incentivo, em paralelo, com a mesma regra (o maior valor por rota).
    """
    obj = M.OBJ_META
    sel = _colunas(cons, obj, [CM.META_ROTA, CM.META_AGRUPADOR, CM.META_COBERTURA, CM.META_VOLUME], [CM.META_NEG])
    f_rota = eq(CM.META_ROTA, rota) if rota else None
    with ThreadPoolExecutor(max_workers=2) as ex:
        f_inc = ex.submit(carregar_metas_incentivo, cons, anomes, rota)
        linhas = cons.linhas(obj, sel, e(eq(CM.META_ANOMES, anomes), ou(CM.META_AGRUPADOR, M.AGRUPADORES_CONSULTA_METAS),
                                         f_rota))
        linhas = linhas + f_inc.result()
    metas: dict = defaultdict(dict)
    metas_vol: dict = defaultdict(dict)
    for l in linhas:
        r = _rota(l.get(CM.META_ROTA))
        if not r:
            continue
        ag = l.get(CM.META_AGRUPADOR)
        k_cob, k_vol = M.indicador_cobertura(ag), M.indicador_volume(ag)
        if k_cob:
            usa_neg = k_cob in M.INDICADORES_NOVOS_NEG and M.META_NOVOS_NEG_DE_META_NEG
            fonte = l.get(CM.META_NEG) if usa_neg else l.get(CM.META_COBERTURA)
            if fonte not in (None, ""):
                metas[r][k_cob] = max(metas[r].get(k_cob, 0.0), numero(fonte))
        if k_vol and l.get(CM.META_VOLUME) not in (None, ""):
            metas_vol[r][k_vol] = max(metas_vol[r].get(k_vol, 0.0), numero(l.get(CM.META_VOLUME)))
    log.info("Metas: cobertura em %d rotas, META_VOLUME em %d rotas", len(metas), len(metas_vol))
    return metas, dict(metas_vol)


# ------------------------------------------------------------------ fechamento do mês
def metas_por_gerencia(cons: Consulta, anomes: str, gc_da_rota: dict[str, str]) -> dict[str, tuple[float, float]]:
    """(META_VOLUME, META_COBERTURA) do mês por gerência de origem ('G1', ..., 'IT_MO').

    A meta vem por rota (lado Chave_Meta_SAP) e a gerência sai da base de clientes (gc_da_rota).
    """
    obj = M.OBJ_META
    sel = _colunas(cons, obj, [CM.META_ROTA, CM.META_VOLUME, CM.META_COBERTURA])
    linhas = cons.linhas(obj, sel, e(eq(CM.META_ANOMES, anomes), ou(CM.META_AGRUPADOR, M.AGRUPADORES_ORIGEM)))
    por_gc: dict[str, list[float]] = {}
    for l in linhas:
        gc = gc_da_rota.get(_rota(l.get(CM.META_ROTA)))
        if gc:
            t = por_gc.setdefault(M.gc_origem(gc), [0.0, 0.0])
            t[0] += numero(l.get(CM.META_VOLUME))
            t[1] += numero(l.get(CM.META_COBERTURA))
    return {g: (v, c) for g, (v, c) in por_gc.items()}


def todas_com_meta(por_gc: dict[str, tuple[float, float]], gerencias: list[str]) -> bool:
    """Critério de virada: toda gerência com META_VOLUME > 0 e META_COBERTURA > 0."""
    return all(por_gc.get(g, (0.0, 0.0))[0] > 0 and por_gc.get(g, (0.0, 0.0))[1] > 0 for g in gerencias)


def gerencias_origem(gc_da_rota: dict[str, str]) -> list[str]:
    """Gerências exigidas na virada: as de M.GC_ORIGEM presentes na base de clientes
    (todas no dia a dia; com --rota, só a da rota consultada)."""
    presentes = {M.gc_origem(g) for g in gc_da_rota.values()}
    return [g for g in (M.codigo_gc(x) for x in M.GC_ORIGEM) if g in presentes]


def fechamento_pelo_payload(p: dict | None, hoje: date) -> str | None:
    """Rodada só-online: o payload publicado decide; se ele é de outro mês, é o rótulo do fechamento."""
    if p and p.get("MES_LABEL") and p["MES_LABEL"] != calmod.rotulo_mes(hoje):
        return p["MES_LABEL"]
    return None


# ------------------------------------------------------------------ comodato / Venda Zero
def _distribuir(total: float, pesos: dict[str, int]) -> dict[str, int]:
    """Divide `total` inteiro entre as chaves proporcionalmente aos pesos (maiores restos)."""
    soma = sum(pesos.values())
    if not soma or total is None:
        return {k: 0 for k in pesos}
    alvo = int(round(total))
    brutos = {k: alvo * p / soma for k, p in pesos.items()}
    base = {k: int(v) for k, v in brutos.items()}
    sobra = alvo - sum(base.values())
    for k in sorted(brutos, key=lambda k: (brutos[k] - base[k], pesos[k]), reverse=True)[:sobra]:
        base[k] += 1
    return base


def carregar_comodato(cons: Consulta, anomes: str, rota: str | None, gc_da_rota: dict[str, str]):
    obj = M.OBJ_COMODATO
    sel = _colunas(cons, obj, [CO.ROTA, CO.CLIENTE, CO.NOME, CO.DIA_VISITA, CO.VISITA_HOJE, CO.EQUIPAMENTO,
                               CO.GIRO, CO.META_EQPTO, CO.VOLUME])
    linhas = cons.linhas(obj, sel, e(M.FILTRO_COMODATO, ou(CO.GC, M.GC_ORIGEM), eq(CO.ROTA, rota) if rota else None))
    zerados: dict = {}
    vistos: set = set()
    ativos: dict = defaultdict(lambda: defaultdict(int))
    # Desempenho GDM: (rota, pv) -> [soma META_EQPTO, nº de geladeiras, situações das geladeiras]
    por_cliente: dict = {}
    for l in linhas:
        r, pv = _rota(l.get(CO.ROTA)), inteiro(l.get(CO.CLIENTE))
        equip = limpar(l.get(CO.EQUIPAMENTO))
        if not r or pv is None or (r, equip) in vistos:
            continue
        vistos.add((r, equip))
        cli = por_cliente.setdefault((r, pv), [0.0, 0, set()])
        cli[0] += numero(l.get(CO.META_EQPTO))
        cli[1] += 1
        cli[2].add(M.SITUACAO_GIRO.get(normalizar(l.get(CO.GIRO))))
        if normalizar(l.get(CO.GIRO)) in M.GIRO_ZERO:
            item = zerados.setdefault((r, pv), Equipamento(
                pv=pv, nome=titulo(l.get(CO.NOME)), dia="" if _vazio(l.get(CO.DIA_VISITA)) else _formatar_dias(l.get(CO.DIA_VISITA)),
                hoje=M.eh_sim(l.get(CO.VISITA_HOJE)), tipo=M.TIPO_EQUIPAMENTO_EXIBICAO, vdz=0,
                meta_comodato=0.0, volume=0.0))
            item.vdz += 1
            item.meta_comodato += numero(l.get(CO.META_EQPTO))
            item.volume = max(item.volume, numero(l.get(CO.VOLUME)))
        else:
            ativos[r][pv] += 1
    vendazero: dict = defaultdict(list)
    for (r, _), item in zerados.items():
        vendazero[r].append(item)

    # meta de Venda Zero: por gerência, distribuída pelas rotas na proporção dos equipamentos
    sel_m = _colunas(cons, obj, [CO.META_GC, CO.META_VZ_GC, CO.MEDIDA_AUX])
    metas_gc: dict[str, float] = {}
    for l in cons.linhas(obj, sel_m, eq(CO.META_ANOMES, anomes)):
        if l.get(CO.META_VZ_GC) not in (None, ""):
            metas_gc[M.codigo_gc(l.get(CO.META_GC))] = numero(l.get(CO.META_VZ_GC))
    equip_rota = defaultdict(int)
    for r, cli in ativos.items():
        equip_rota[r] += sum(cli.values())
    for r, itens in vendazero.items():
        equip_rota[r] += sum(i.vdz for i in itens)
    vz_meta: dict[str, float] = {}
    if not rota:
        por_gc: dict = defaultdict(dict)
        for r, gc in gc_da_rota.items():
            if gc in metas_gc and equip_rota.get(r):   # rota sem geladeira: Venda Zero indisponível
                por_gc[gc][r] = equip_rota[r]
        for gc, pesos in por_gc.items():
            vz_meta.update(_distribuir(metas_gc[gc], pesos))
    else:   # sondagem de uma rota: não há como ratear sem as demais rotas da gerência
        log.warning("Meta de Venda Zero não é calculada com --rota (é rateada entre as rotas da gerência).")
    log.info("Comodato: %d clientes com Venda Zero em %d rotas; meta de VZ em %d gerências",
             len(zerados), len(vendazero), len(metas_gc))
    return dict(vendazero), {r: dict(v) for r, v in ativos.items()}, vz_meta, por_cliente


def situacao_cliente(situacoes: set) -> str | None:
    """Pior situação entre as geladeiras do cliente (Zero > Baixo > < 30 dias > Ok); None se nenhuma conhecida."""
    return next((s for s in M.ORDEM_SITUACAO if s in situacoes), None)


def comodato_cliente(por_cliente: dict, real_gdm: dict, excluir: set[str]) -> dict:
    """{rota: {pv: [meta GDM, faturado GDM, situação, nº de geladeiras]}} (rotas em `excluir` ficam fora)."""
    out: dict = defaultdict(dict)
    desconhecidos = 0
    for (r, pv), (meta, n, situacoes) in por_cliente.items():
        if r in excluir:
            continue
        situacao = situacao_cliente(situacoes)
        desconhecidos += situacao is None
        out[r][pv] = [meta, real_gdm.get(r, {}).get(pv, 0.0), situacao, n]
    if desconhecidos:
        log.warning("Comodato: %d clientes com GIRO_STATUS_MES_ATUAL desconhecido (sem tag e quadrinho sem cor).",
                    desconhecidos)
    return dict(out)


# ------------------------------------------------------------------ tudo junto
def rotas_neutraliza(clientes: list[Cliente]) -> set[str]:
    """Rotas Neutraliza (M.NEUTRALIZA_ROTAS) presentes na base de clientes."""
    return {c.rota for c in clientes if c.rota in M.NEUTRALIZA_ROTAS}


def rotas_virtuais(clientes: list[Cliente]) -> set[str]:
    """Rotas virtuais (M.VIRTUAIS_ROTAS) presentes na base de clientes."""
    return {c.rota for c in clientes if c.rota in M.VIRTUAIS_ROTAS}


def decidir_fechamento(cons: Consulta, hoje: date, linhas_cal: list[dict], gc_da_rota: dict[str, str]) -> Calendario | None:
    """Calendário fechado do mês anterior se hoje está no período de fechamento; None se não está."""
    dia_util = calmod.dia_util_hoje(linhas_cal, hoje)
    if dia_util <= 1:
        motivo, metas_ok = f"dia útil {dia_util} (até o fim do 1º dia útil)", False
    else:
        por_gc = metas_por_gerencia(cons, hoje.strftime("%Y%m"), gc_da_rota)
        gerencias = gerencias_origem(gc_da_rota)
        metas_ok = todas_com_meta(por_gc, gerencias)
        faltam = [g for g in gerencias if not todas_com_meta(por_gc, [g])]
        motivo = f"gerências sem META_VOLUME/META_COBERTURA de {hoje:%m/%Y}: {', '.join(faltam)}"
    if not calmod.em_fechamento(dia_util, metas_ok):
        return None
    ref = calmod.mes_anterior(hoje)
    cal = calmod.com_data_ontem(calmod.fechado(hoje, ref, calmod.total_dias_uteis(linhas_cal, ref)), linhas_cal)
    log.warning("Fechamento do mês: painel em %s (%s).", cal.mes_label, motivo)
    return cal


def _avisa_sem_data_ontem(data_ontem: date | None) -> None:
    """Sem DATA_ONTEM o online fica com o filtro de sempre (nunca outra conta); o aviso vai para o log."""
    if data_ontem is None:
        log.warning("Sem DATA_ONTEM (último dia útil fechado): o online fica só com o filtro de situação "
                    "('Inc. e Exp.'), como antes; pedidos de dias anteriores ainda não faturados podem entrar.")


def _juntar_itens_online(online: Online, carga) -> list[str]:
    """Põe o online dos itens no `Online` da rodada (ou deixa None, com o aviso) e devolve os avisos."""
    if carga is None:
        return []
    dados, avisos = carga.resultado()
    online.itens = dados
    for a in avisos:   # na rodada só-online os avisos do Fontes não passam pelo log do gerar.py
        log.warning(a)
    return list(avisos)


def _itens_online_so_painel(online: Online, do_painel) -> None:
    """Tira da chave `itensCaderno` as rotas que não são do painel, como o `so_painel` faz com o resto do
    online (as rotas EV* nunca entram no online.json)."""
    d = online.itens
    if d is None:
        return
    for destino in (d.volume, d.clientes, d.faturamento, d.volume_cliente):
        for r in [r for r in destino if not do_painel(r)]:
            del destino[r]


def carregar(cons: Consulta, agora: datetime, rota: str | None = None, so_online: bool = False,
             fechamento: str | None = None) -> Fontes:
    """`fechamento` (manual) só sobrepõe o rótulo da tag do online; o período é detectado sozinho."""
    hoje = agora.date()
    anomes_hoje = hoje.strftime("%Y%m")
    online = Online(atualizado_em=agora, fechamento_mes=fechamento)

    if so_online:
        # sem as consultas do mês não há calendário do Datasphere: o corte do online é o DATA_ONTEM do cálculo
        # local (o mesmo calendário que esta rodada devolve)
        cal_local = calmod.calcular_local(hoje)
        _avisa_sem_data_ontem(cal_local.data_ontem)
        # em dia não útil o corte recua um dia útil (calmod.corte_online): os pedidos do último dia útil que
        # ainda não foram faturados (antecipação no sábado) continuam no online
        corte_local = calmod.corte_online(cal_local)
        # online de hoje dos itens da planilha (chave `itensCaderno`): também aqui, que é a rodada que
        # atualiza o online.json a cada 10 min. Thread daemon, limite próprio; falhou ou demorou = a chave
        # fica fora e o arquivo sai como sempre.
        from . import itens_online, volume_cliente_itens
        # a segmentação das rotas (campo "Segmentação Atual" da base) também aqui: é dela que sai o
        # `volumeCliente` dos itens, e a consulta roda dentro da thread do itens_online (uma por rodada)
        seg = volume_cliente_itens.segmentacao(cons, rota)
        carga_io = itens_online.iniciar(cons, anomes_hoje, corte_local, list(M.GC_ORIGEM), rota,
                                        seg=seg)
        segmento = carregar_vendas(cons, anomes_hoje, list(M.GC_ORIGEM), rota, online,
                                   data_ontem=corte_local)[-1]
        avisos_io = _juntar_itens_online(online, carga_io)
        for d in (online.clientes, online.qualquer, online.volume, online.volume_cliente, online.gdm_cliente):
            for r in [r for r in d if not M.rota_do_painel(r)]:
                del d[r]
        _itens_online_so_painel(online, M.rota_do_painel)
        tempos_io = {"itens_online_s": round(carga_io.segundos, 1)}
        return Fontes(cal=cal_local, clientes=[], cobertos={}, compraram={}, metas={},
                      volume={}, volume_cliente={}, online=online, segmento_venda=segmento,
                      avisos=avisos_io, tempos=tempos_io)

    cal, linhas_cal = carregar_calendario(cons, hoje)
    clientes, gcs = carregar_clientes(cons, rota)
    rotas_painel = {c.rota for c in clientes}
    gc_da_rota = {c.rota: c.gc for c in clientes}
    cal = decidir_fechamento(cons, hoje, linhas_cal, gc_da_rota) or cal
    anomes = cal.anomes
    # mês anterior no mesmo dia útil (chave MES_ANTERIOR): threads daemon junto com as consultas do mês, com limite
    # próprio; se falhar ou demorar, a chave fica fora e a rodada segue (import aqui: o módulo usa este)
    from . import mes_anterior
    carga_ant = mes_anterior.iniciar(cons, cal, linhas_cal, gcs, rota)
    # Caderno de Vendas (chaves PRE_VENDA e MES_ANT_CHEIO): mesmas regras, limite próprio (M.CADERNO_LIMITE_S).
    # A data da pré-venda (último dia com faturamento antes de hoje) é a MESMA para as duas cargas: um objeto
    # só, resolvido sob lock na 1ª consulta de pré-venda que pedir (uma busca por rodada).
    from . import caderno
    dia_pre = caderno.dia_pre_venda(cons, cal, gcs, rota)
    carga_cad = caderno.iniciar(cons, cal, linhas_cal, gcs, rota, dia_pre=dia_pre)
    # itens da planilha de segmentação (chave CADERNO_ITENS): consultas próprias, limite próprio
    # (M.CADERNO_ITENS_LIMITE_S); falhou ou demorou = a chave fica fora e NENHUMA outra muda
    from . import caderno_itens
    carga_itens = caderno_itens.iniciar(cons, cal, linhas_cal, gcs, rota, dia_pre=dia_pre)
    # caderno do vendedor (chave CADERNO_CLIENTES, por cliente da agenda de hoje, e GERENTE_NOMES): consultas
    # próprias, limite próprio (M.CADERNO_CLIENTES_LIMITE_S). Em fechamento ou dia não útil só o nome do gerente
    # roda (sem meta do dia não há CADERNO_CLIENTES); falhou ou demorou = a chave fica fora e NENHUMA outra muda
    from . import caderno_clientes
    carga_cli = caderno_clientes.iniciar(cons, cal, gcs, rota)
    # online de hoje dos itens da planilha (chave `itensCaderno` do online.json): consultas próprias, limite
    # próprio (M.ITENS_ONLINE_LIMITE_S). O ANOMES é sempre o de HOJE, como a consulta extra do online no
    # fechamento, e o corte de data é o mesmo do painel (cal.data_ontem, abaixo).
    from . import itens_online, volume_cliente_itens
    # segmentação das rotas (campo "Segmentação Atual" da base): o MESMO objeto para as duas cargas abaixo, e
    # a consulta roda uma vez por rodada, dentro da thread daemon de quem chegar primeiro
    seg = volume_cliente_itens.segmentacao(cons, rota)
    carga_io = itens_online.iniciar(cons, anomes_hoje, calmod.corte_online(cal), gcs, rota, seg=seg)
    # volume por CLIENTE dos itens de volume nas rotas SEGMENTADAS (chave VOLUME_CLIENTE_ITENS): consulta
    # própria, limite próprio; falhou ou demorou = a chave fica fora e NENHUMA outra muda
    carga_vci = volume_cliente_itens.iniciar(cons, anomes, seg, rota)
    if cal.fechamento:
        online.fechamento_mes = fechamento or cal.mes_label
        log.warning("Fechamento do mês: Venda Zero indisponível (o giro do comodato já é do mês novo).")

    # corte do online: só os pedidos DEPOIS do último dia útil fechado (filtro_online_depois). No fechamento é o
    # último dia útil do mês de referência (M-1), então todo o mês novo passa: o online segue como antes. Em dia
    # NÃO útil o corte recua um dia útil (calmod.corte_online, 18/12/2026): no sábado de antecipação o online traz
    # também os pedidos da sexta ainda não faturados.
    corte_online = calmod.corte_online(cal)
    _avisa_sem_data_ontem(corte_online)

    def vendas():
        if not cal.fechamento:
            return carregar_vendas(cons, anomes, gcs, rota, online, data_ontem=corte_online)
        # payload do mês anterior; o online (pedidos de hoje) vem do mês atual
        cob, comp, mcli, seg = carregar_vendas(cons, anomes, gcs, rota, Online(atualizado_em=agora),
                                               data_ontem=corte_online)
        seg_hoje = carregar_vendas(cons, anomes_hoje, gcs, rota, online, so_pedidos_hoje=True,
                                   data_ontem=corte_online)[-1]
        return cob, comp, mcli, {**seg_hoje, **seg}

    # Neutraliza e virtuais nunca entram na Venda Zero: fora da lista, das geladeiras ativas e do rateio da meta.
    # A tag de geladeira e o Desempenho GDM (busca de cliente) valem para a Neutraliza; a virtual não aparece.
    virtuais = rotas_virtuais(clientes)
    fora_vz = rotas_neutraliza(clientes) | virtuais

    def comodato():
        if cal.fechamento:   # fechamento: Venda Zero, tag de geladeira e Desempenho GDM indisponíveis
            return None, {}, {}, {}
        try:
            vz, atv, vz_meta, por_cli = carregar_comodato(cons, anomes, rota,
                                                          {r: g for r, g in gc_da_rota.items() if r not in fora_vz})
            return ({r: v for r, v in vz.items() if r not in fora_vz},
                    {r: v for r, v in atv.items() if r not in fora_vz}, vz_meta, por_cli)
        except Exception as erro:   # noqa: BLE001
            log.warning("Comodato indisponível (%s); Venda Zero ficará indisponível nesta execução.", erro)
            return None, {}, {}, {}

    # todas as consultas do mês rodam ao mesmo tempo (vendas e Vol Real ainda se dividem por gerência)
    # Neg de hoje (negHoje): só em dia útil fora do fechamento; pela rota da meta junto com as demais e, se a curva
    # ficar na rota do cliente, de novo por ela (a mesma base da Neg Restante)
    com_neg_hoje = cal.hoje_util
    with ThreadPoolExecutor(max_workers=7) as ex:
        f_vendas = ex.submit(vendas)
        f_vm = ex.submit(carregar_volume_real, cons, anomes, gcs, rota)
        f_metas = ex.submit(carregar_metas, cons, anomes, rota)
        f_neg = ex.submit(carregar_curva_neg, cons, anomes, gcs, rota, hoje, not cal.fechamento)
        f_dia = None if cal.fechamento else ex.submit(carregar_meta_dia, cons, anomes, gcs, rota, hoje)
        f_com = ex.submit(comodato)
        f_hoje = ex.submit(carregar_neg_hoje, cons, anomes, gcs, rota, hoje) if com_neg_hoje else None
        cobertos, compraram, meta_cli, segmento = f_vendas.result()
        vm = f_vm.result()
        metas, metas_vol = f_metas.result()
        neg_mes, neg_rest, fonte_neg = f_neg.result()
        meta_dia = f_dia.result() if f_dia else None
        vendazero, ativos, vz_meta, por_cli_comodato = f_com.result()
        neg_hoje, neg_hoje_s = f_hoje.result() if f_hoje else (None, None)
    if com_neg_hoje and fonte_neg == ROTA_CLIENTE:
        neg_hoje, s_cli = carregar_neg_hoje(cons, anomes, gcs, rota, hoje, CM.ROTA)
        neg_hoje_s += s_cli

    # Meta = META_VOLUME da rota; Neg Restante = META_NEG restante pela rota da meta (direto se o mês bate com a
    # META_VOLUME em 1%; senão, escalonado) ou, sem a rota da meta, a curva pela rota do cliente escalonada
    dias_restantes = cal.total_dias_uteis - cal.dia_ontem   # dias úteis de hoje (inclusive) ao fim do mês
    volume: dict = defaultdict(dict)
    casos: dict[str, list[str]] = defaultdict(list)
    for r in sorted(rotas_painel):
        for k in M.INDICADORES_VOLUME_TODOS:
            if not M.volume_extra_da_gc(k, gc_da_rota.get(r, "")):
                continue
            nm, real = neg_mes.get(r, {}).get(k), vm.real.get(r, {}).get(k)
            mv = metas_vol.get(r, {}).get(k)
            meta, rest, caso = modelo.meta_e_restante(mv, nm,
                                                      (neg_rest or {}).get(r, {}).get(k, 0.0),
                                                      dias_restantes, cal.total_dias_uteis,
                                                      direto=fonte_neg == ROTA_META)
            if meta is None and real is None:
                continue
            if meta is None and modelo._r1(real or 0.0) and k in M.INDICADORES_VOLUME:
                # Real sem meta nenhuma na rota (R31 Cervejas, T07 em 27/10/2026): meta 0 e tendência = Real, para
                # somar no total da gerência como o SAC (antes: indisponível, fora do total). Real que arredonda para
                # 0,0 (resíduo de decimais) continua indisponível, sem card "Meta 0 · Real 0". Del Valle Frut não.
                meta, rest, caso = 0.0, 0.0, modelo.SEM_META
            if (caso in (modelo.SEM_CURVA, modelo.SEM_META_ROTA, modelo.SEM_META)
                    or (caso == modelo.CURVA and fonte_neg == ROTA_META)):
                casos[caso].append(f"{r}/{M.LABELS.get(k) or M.VOLUME_EXTRA[k]['label']}")
            volume[r][k] = VolumeRota(
                meta=meta, real=real or 0.0, meta_neg_clientes=nm,
                neg_restante=None if cal.fechamento else rest,
                meta_dia_hoje=None if meta_dia is None else meta_dia.get(r, {}).get(k, 0.0),
                neg_hoje=None if neg_hoje is None else modelo.neg_hoje(caso, meta, nm, neg_hoje.get(r, {}).get(k, 0.0),
                                                                      cal.total_dias_uteis))
    # clientes em rotas EV*: uma rota oculta por gerência com o Real deles (meta 0: só soma no total da gerência);
    # a cobertura deles já veio na rota oculta (carregar_vendas): só nas gerências com rotas no painel
    ev = volume_eventuais(vm, gc_da_rota)
    eventuais = {r: gc for r, (gc, _) in ev.items()}
    gcs_painel = set(gc_da_rota.values())
    for gc in M.GC_NOMES:
        r = M.rota_eventuais(gc)
        if not cobertos.get(r):
            continue
        if gc in gcs_painel:
            eventuais.setdefault(r, gc)
        else:
            log.warning("Cobertura de clientes em rotas EV* da %s fica fora: gerência sem rotas no painel (%s).", gc,
                        {M.LABELS.get(k, k): len(v) for k, v in sorted(cobertos[r].items())})
    for r, (_, ks) in ev.items():
        for k, real in ks.items():
            volume[r][k] = VolumeRota(meta=0.0, real=real, neg_restante=None if cal.fechamento else 0.0,
                                      meta_dia_hoje=None if meta_dia is None else 0.0,
                                      neg_hoje=None if neg_hoje is None else 0.0)
    avisos = []
    espera = time.monotonic()
    dados_ant, aviso_ant = carga_ant.resultado() if carga_ant else (None, None)
    tempos = {} if carga_ant is None else {"mes_anterior_s": round(carga_ant.segundos, 1),
                                           "mes_anterior_espera_s": round(time.monotonic() - espera, 1)}
    dados_cad, avisos_cad = carga_cad.resultado() if carga_cad else (None, [])
    if carga_cad:
        tempos["caderno_s"] = round(carga_cad.segundos, 1)
        tempos["caderno_espera_s"] = round(time.monotonic() - espera, 1)
    dados_itens, avisos_itens = carga_itens.resultado() if carga_itens else (None, [])
    if carga_itens:
        tempos["caderno_itens_s"] = round(carga_itens.segundos, 1)
        tempos["caderno_itens_espera_s"] = round(time.monotonic() - espera, 1)
    dados_cli, avisos_cli = carga_cli.resultado() if carga_cli else (None, [])
    if carga_cli:
        tempos["caderno_clientes_s"] = round(carga_cli.segundos, 1)
        tempos["caderno_clientes_espera_s"] = round(time.monotonic() - espera, 1)
    avisos_io = _juntar_itens_online(online, carga_io)
    if carga_io:
        tempos["itens_online_s"] = round(carga_io.segundos, 1)
        tempos["itens_online_espera_s"] = round(time.monotonic() - espera, 1)
    dados_vci, avisos_vci = carga_vci.resultado() if carga_vci else (None, [])
    if carga_vci:
        tempos["volume_cliente_itens_s"] = round(carga_vci.segundos, 1)
        tempos["volume_cliente_itens_espera_s"] = round(time.monotonic() - espera, 1)
        tempos["segmentacao_s"] = round(seg.segundos, 1)
    if neg_hoje_s is not None:
        tempos["neg_hoje_s"] = round(neg_hoje_s, 1)
    if com_neg_hoje and neg_hoje is None:
        avisos.append("META_NEG de hoje indisponível (consulta falhou ou sem linha de hoje): negHoje null em todas as rotas")
    if carga_ant:
        log.info("Mês anterior (%s): consultas em %.1f s; espera depois das do mês %.1f s.",
                 M.CHAVE_MES_ANTERIOR, tempos["mes_anterior_s"], tempos["mes_anterior_espera_s"])
    if carga_io:
        log.info("Online dos itens (%s): consultas em %.1f s; espera depois das do mês %.1f s.",
                 M.CHAVE_ITENS_ONLINE, tempos["itens_online_s"], tempos["itens_online_espera_s"])
    if carga_vci:
        log.info("Volume por cliente dos itens (%s): consulta em %.1f s (segmentação %.1f s); espera depois "
                 "das do mês %.1f s.", M.CHAVE_VOLUME_CLIENTE_ITENS, tempos["volume_cliente_itens_s"],
                 tempos["segmentacao_s"], tempos["volume_cliente_itens_espera_s"])
    if fonte_neg == ROTA_CLIENTE:
        avisos.append(f"META_NEG por {CM.META_ROTA} indisponível: Neg Restante escalonado pela curva da rota do cliente")
    elif casos[modelo.CURVA] and not cal.fechamento:
        avisos.append("Neg Restante escalonado (META_NEG da rota da meta difere mais de 1% da META_VOLUME) em: "
                      + ", ".join(casos[modelo.CURVA]))
    if casos[modelo.SEM_CURVA]:
        avisos.append("Neg Restante por dias úteis (META_VOLUME sem curva de META_NEG) em: "
                      + ", ".join(casos[modelo.SEM_CURVA]))
    if casos[modelo.SEM_META_ROTA]:
        avisos.append("meta = soma de META_NEG (sem META_VOLUME da rota) em: " + ", ".join(casos[modelo.SEM_META_ROTA]))
    if casos[modelo.SEM_META]:
        avisos.append("Real sem META_VOLUME nem META_NEG (meta 0, entra no total como o SAC) em: "
                      + ", ".join(casos[modelo.SEM_META]))
    # volume extra (Del Valle Frut): gerência sem META_VOLUME nem META_NEG fica sem o card (indicador indisponível)
    for k in M.INDICADORES_VOLUME_EXTRA:
        for gc in M.VOLUME_EXTRA[k]["gcs"]:
            rotas_gc = [r for r in rotas_painel if gc_da_rota.get(r) == gc]
            if rotas_gc and not any(volume.get(r, {}).get(k) and volume[r][k].meta is not None for r in rotas_gc):
                avisos.append(f"{M.VOLUME_EXTRA[k]['label']}: {gc} sem meta (META_VOLUME e META_NEG de "
                              f"'{M.AGRUPADORES_VOLUME_EXTRA[k]}' zeradas ou ausentes): o card não aparece")
    if aviso_ant:
        avisos.append(aviso_ant)
    avisos += avisos_cad + avisos_itens + avisos_cli + avisos_io + avisos_vci
    if carga_itens:
        log.info("Itens da planilha (%s): consultas em %.1f s.", M.CHAVE_CADERNO_ITENS,
                 tempos["caderno_itens_s"])
    if carga_cli:
        log.info("Caderno do vendedor (%s): consultas em %.1f s.", M.CHAVE_CADERNO_CLIENTES,
                 tempos["caderno_clientes_s"])
    if carga_cad:
        log.info("Caderno (%s e %s): consultas em %.1f s.", M.CHAVE_PRE_VENDA, M.CHAVE_MES_ANT_CHEIO,
                 tempos["caderno_s"])
    for a in avisos:
        log.warning(a)
    # barra por cliente: (Meta NEG do cliente, Vol Real do cliente) onde o cliente tem meta
    vol_cli = {r: {pv: {k: (m, vm.real_cliente.get(r, {}).get(pv, {}).get(k, 0.0)) for k, m in ks.items()}
                   for pv, ks in por_pv.items()}
               for r, por_pv in meta_cli.items()}

    def so_painel(d: dict) -> dict:
        return {r: v for r, v in d.items() if r in rotas_painel}

    # a rota "online" também se restringe às rotas do painel
    online.clientes = so_painel(online.clientes)
    online.qualquer = so_painel(online.qualquer)
    online.volume = so_painel(online.volume)
    online.volume_cliente = so_painel(online.volume_cliente)
    online.gdm_cliente = so_painel(online.gdm_cliente)
    # a chave `itensCaderno` segue a mesma regra do online de hoje: só rotas do painel, sem as ocultas das
    # EV* (R-EV-05; a cobertura e o Real do mês delas continuam onde sempre estiveram)
    _itens_online_so_painel(online, lambda r: r in rotas_painel)
    return Fontes(cal=cal, clientes=clientes,
                  cobertos={r: dict(v) for r, v in cobertos.items() if r in rotas_painel or r in eventuais},
                  compraram=so_painel(compraram), metas=so_painel(dict(metas)), volume=dict(volume),
                  volume_cliente=so_painel(vol_cli), online=online,
                  vendazero=so_painel(vendazero) if vendazero is not None else None,
                  vz_meta=vz_meta, comodato_ativos=so_painel(ativos), segmento_venda=segmento, avisos=avisos,
                  comodato_cliente=so_painel(comodato_cliente(por_cli_comodato, vm.real_gdm_cliente, virtuais)),
                  eventuais=eventuais, mes_anterior=dados_ant, caderno=dados_cad, caderno_itens=dados_itens,
                  caderno_clientes=dados_cli, volume_cliente_itens=dados_vci, tempos=tempos)
