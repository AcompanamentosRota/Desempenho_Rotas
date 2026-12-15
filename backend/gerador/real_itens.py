"""
real_itens.py — O Real e o online de COBERTURA dos itens da planilha que não contam "comprou o agrupador da
meta", e sim por OUTRA dimensão e com um limiar de SKUs distintos (`M.REAL_ITEM_CADERNO`).

REGRA DA KAREN (15/12/2026), copiada do cálculo do SAC "Real C Artd Ko 4 Skus". Hoje a tabela tem UM item,
ARTD 3 SKUS, mas nada aqui sabe o nome dele: tudo vem da entrada `RealItemCaderno(coluna, agrupador, skus)`.

    Meta       NÃO muda: continua a `META_COBERTURA` do agrupador da planilha ('Artd 5 Skus'), na consulta de
               metas de sempre (`caderno_itens.consulta_metas`). É o "Meta C Artd Ko 4 Skus" do SAC.
    Real       clientes DISTINTOS que, no mês, compraram **>= `skus` `CD_PRODUTO_Produto` distintos** cujo
               valor em `coluna` (o lado da chave de meta, `ColMeta.META_AGRUPADOR`) é `agrupador`.
    Online     a mesma conta com a medida de hoje (`FX_COBERTURA_WF_ONLINE`) e o filtro de hoje.

As consultas são PRÓPRIAS (molde das do `caderno_itens.py`) e nenhum `$select`/`$filter` do PAINEL muda. O
agrupador do item sai das listas de VENDA (`M.AGRUPADORES_VENDA_CADERNO_ITENS_COB`) e continua na lista das
METAS: é a única diferença nas consultas que já existiam.

**O produto entra no groupby só aqui.** `CD_PRODUTO_Produto` multiplica as linhas (3.784 numa gerência de cada
vez, ~23 s no mês de 15/12/2026, contra uma consulta por rota x cliente x agrupador), e é por isso que ele
nunca aparece nas consultas de hoje — nem nas dos outros itens.

A regra de rota e de EV* é a da cobertura do mês (R-COB-10, R-EV-04): o cliente conta na rota em que a venda
foi faturada (`CD_ROTA_Clien`) e, quando ela é uma EV*, também na rota oculta "{GC}-EV" da gerência comercial.

Falha: quem chama decide, e NUNCA cai na regra antiga (o agrupador do item já não está na consulta genérica,
então não há como ele voltar calado). No `caderno_itens.py` o item fica `null` em todas as rotas, com aviso, e
o resto da chave segue; no `itens_online.py` e no `caderno_clientes.py`, onde não existe `null` por item (a
chave é esparsa num e um bitmask no outro), a chave inteira fica fora, com aviso.
"""
from __future__ import annotations

import logging
from collections import defaultdict
from datetime import date

from . import fontes
from . import mapeamento as M
from .consulta import Consulta, e, eq
from .texto import inteiro, limpar, numero

log = logging.getLogger(__name__)

CM = M.ColMeta


def itens(ordem: list[str]) -> dict[str, M.RealItemCaderno]:
    """Os itens de `ordem` (uma tabela de índice) que têm regra própria de Real, na ordem dela."""
    return {k: M.REAL_ITEM_CADERNO[k] for k in ordem if k in M.REAL_ITEM_CADERNO}


def consulta(cons: Consulta, anomes: str, gcs: list[str], rota: str | None, regra: M.RealItemCaderno,
             medida: str, *filtros: str | None, por_rota: bool = True) -> list[dict]:
    """Cliente x SKU do item, pela dimensão da regra. `filtros` = os termos de sempre de quem chama (o
    `FILTRO_PEDIDOS_ONLINE` + `FILTRO_SEM_NF_CANCELADA` do mês, o filtro de hoje do online, o dia da
    pré-venda...). `por_rota=False` = sem `CD_ROTA_Clien` no groupby (o caderno do vendedor conta o cliente em
    QUALQUER rota)."""
    chaves = [CM.ROTA, CM.CLIENTE] if por_rota else [CM.CLIENTE]
    sel = fontes._colunas(cons, M.OBJ_META, chaves + [CM.PRODUTO, medida],
                          [CM.GC_COMERCIAL] if por_rota else [])
    filtro = e(eq(CM.ANOMES, anomes), eq(regra.coluna, regra.agrupador), *filtros,
               eq(CM.ROTA, rota) if rota else None)
    from .mes_anterior import _linhas
    return _linhas(cons, sel, filtro, gcs, rota)


def _skus(linhas: list[dict], regra: M.RealItemCaderno, medida: str,
          chave) -> dict[object, set[str]]:
    """{chave: SKUs distintos comprados} — só as linhas com a medida 0/1 positiva e produto preenchido."""
    out: dict[object, set[str]] = defaultdict(set)
    for l in linhas:
        k = chave(l)
        if k is None or numero(l.get(medida)) <= 0:
            continue
        sku = limpar(l.get(CM.PRODUTO))
        if sku:
            out[k].add(sku)
    return out


def pvs_por_rota(linhas: list[dict], regra: M.RealItemCaderno,
                 medida: str) -> tuple[dict[str, set[int]], dict[str, set[int]]]:
    """({rota: PVs que atingiram o limiar}, {sigla da gerência comercial: PVs} das rotas EV*)."""
    def chave(l):
        r, pv = fontes._rota(l.get(CM.ROTA)), inteiro(l.get(CM.CLIENTE))
        return (r, pv) if r and pv is not None else None

    gc_ev: dict[tuple[str, int], str] = {}
    for l in linhas:
        r, pv = fontes._rota(l.get(CM.ROTA)), inteiro(l.get(CM.CLIENTE))
        if r and pv is not None and M.rota_eventual(r):
            gc = fontes._sigla_gc(l.get(CM.GC_COMERCIAL))
            if gc:
                gc_ev[(r, pv)] = gc
    cob: dict[str, set[int]] = defaultdict(set)
    ev: dict[str, set[int]] = defaultdict(set)
    for (r, pv), skus in _skus(linhas, regra, medida, chave).items():
        if len(skus) < regra.skus:
            continue
        cob[r].add(pv)
        gc = gc_ev.get((r, pv))
        if gc:
            ev[gc].add(pv)
    return dict(cob), dict(ev)


def pvs_por_cliente(linhas: list[dict], regra: M.RealItemCaderno, medida: str) -> set[int]:
    """PVs que atingiram o limiar, sem rota (o caderno do vendedor: o cliente comprou em qualquer rota)."""
    skus = _skus(linhas, regra, medida, lambda l: inteiro(l.get(CM.CLIENTE)))
    return {pv for pv, s in skus.items() if len(s) >= regra.skus}


def juntar(cob: dict, cob_ev: dict, item: str, por_rota: dict, por_gc: dict) -> None:
    """Põe os PVs do item nos dicionários {rota: {item: PVs}} / {gerência: {item: PVs}} de quem chama."""
    for r, pvs in por_rota.items():
        cob.setdefault(r, {})[item] = set(pvs)
    for gc, pvs in por_gc.items():
        cob_ev.setdefault(gc, {})[item] = set(pvs)


def do_mes(cons: Consulta, anomes: str, gcs: list[str], rota: str | None, regra: M.RealItemCaderno,
           dia: date | None = None) -> list[dict]:
    """A consulta do mês (ou de UM dia, com `dia`: a pré-venda), com os filtros da cobertura do mês."""
    return consulta(cons, anomes, gcs, rota, regra, CM.COB_MES, M.FILTRO_PEDIDOS_ONLINE,
                    M.FILTRO_SEM_NF_CANCELADA, fontes.filtro_hoje(cons, dia) if dia else None)
