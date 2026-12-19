"""
caderno_dias.py — A carteira do caderno do vendedor em CADA dia de visita (pedido do Fernandes, 18/12/2026).

A chave CADERNO_CLIENTES do payload só tem a agenda de HOJE, e em sábado, domingo e feriado ela nem existe. O comercial
antecipa rotas (no sábado, imprime as de segunda-feira), então a aba Caderno de Vendas ganhou o campo "Dia de visita".
Estes arquivos são o que ele lê: um por gerência, em `frontend/data/gc/dias_<GC>.json`, FORA do payload (que já está
perto do limite de tamanho) e baixado só quando alguém escolhe um dia.

Forma (tudo na ordem do payload):

  {MES_LABEL, DATA_ONTEM, DIA_SEMANA        o carimbo da rodada: o front só usa o arquivo se os três forem os do
                                            payload aberto (arquivo de outro dia nunca é misturado),
   IND_VOL, IND_COB                         as mesmas tabelas de índice da CADERNO_CLIENTES,
   DIAS:  {Seg: 'AAAA-MM-DD' | null, ...}   o próximo dia ÚTIL do mês com aquele dia da semana (hoje inclusive, se útil);
                                            null = não há mais nenhum até o fim do mês,
   METAS: {rota: {Seg: [meta do dia x IND_VOL] | null}}   meta do dia da ROTA naquela data (pela rota da meta, com a
                                            MESMA medida e a mesma regra do metaDia do painel; assinada de propósito),
   ROTAS: {rota: {pv: [cobertos, b2b, {Seg: vender, ...}]}}}   só os dias de visita do cliente; `vender` como na
                                            CADERNO_CLIENTES (null = a meta daquele dia não veio, nunca 0 no lugar).

Em dia NÃO útil (sábado, domingo, feriado) entra ainda o dia de HOJE, com a chave fixa `HOJE_NAO_UTIL` ('Hj', para não
colidir com a "Sex" da semana seguinte num feriado): DIAS['Hj'] = hoje e HOJE = {DIA: 'Sab', META: 'AAAA-MM-DD' | null}.
Os clientes são os do CLIENTES_HOJE do payload (VISITA_HOJE do SAP), nunca os da próxima visita (correção de 19/12/2026,
pedida pelo Fernandes: no sábado com antecipação, quem era da segunda passou para o sábado). A META_RECUPERAVEL_ROTA do
próprio dia não útil vem zerada (19/12: 24.254 linhas, 0 clientes com valor); a meta é a do próximo dia útil do mês, que já
está lançada para eles (21/12: 4.495 dos 6.043 clientes de sábado com valor). META diz de que data ela é.

Cliente do dia = o dia está no DIA_VISITA do cliente ("Seg - Qui" vale na Seg e na Qui), a regra das gavetas do painel.
Conferido em 18/12/2026: a agenda de hoje (VISITA_HOJE) e os clientes com "Sex" são os mesmos 6.097; e a meta do dia
por rota bate com o metaDia do payload nas 1.148 rotas x macro.

Cobertos e B2B saem das consultas que a CADERNO_CLIENTES já faz (caderno_clientes.Dados, agora também em dia não útil).
Novas são só as da meta do dia de cada data, DEPOIS de o payload estar gravado: nada aqui atrasa nem derruba as chaves
de sempre. Falhou = fica o publicado se for da mesma rodada do dia; senão, aquele dia sai sem a meta.
No fechamento do mês não há arquivo novo (R-MES-08): o carimbo do antigo não bate e o front não o usa.
"""
from __future__ import annotations

import logging
import time
from datetime import date, timedelta
from pathlib import Path

from . import caderno, caderno_clientes as cc, calendario, fontes, modelo, saida
from . import mapeamento as M
from .consulta import Consulta, e, eq, ou
from .mes_anterior import _linhas
from .tipos import Calendario

log = logging.getLogger(__name__)
CM = M.ColMeta
DIAS = ("Seg", "Ter", "Qua", "Qui", "Sex")      # weekday() 0..4
SEMANA = (*DIAS, "Sab", "Dom")                 # o nome do dia de hoje no DIA_VISITA
HOJE_NAO_UTIL = "Hj"
CARIMBO = ("MES_LABEL", "DATA_ONTEM", "DIA_SEMANA")
PREFIXO = "dias"


def arquivo(gc: str) -> str:
    return f"{PREFIXO}_{gc}.json"


def datas(cal: Calendario) -> dict[str, date | None]:
    """{dia: próximo dia útil do mês de hoje naquele dia da semana}; hoje conta se for útil."""
    out: dict[str, date | None] = {}
    for i, nome in enumerate(DIAS):
        d = cal.hoje + timedelta(days=(i - cal.hoje.weekday()) % 7)
        while d.month == cal.hoje.month and not (calendario.eh_dia_util(d) and (d != cal.hoje or cal.hoje_util)):
            d += timedelta(days=7)
        out[nome] = d if d.month == cal.hoje.month else None
    return out


def data_meta_hoje(cal: Calendario) -> date | None:
    """Em dia não útil, a data da meta do dia de quem é visitado hoje: o próximo dia útil do mês (None = não há)."""
    return min((d for d in datas(cal).values() if d), default=None)


def consulta_clientes(cons: Consulta, anomes: str, gcs: list[str], dia: str, data: date) -> list[dict]:
    """A `consulta_meta_dia` do caderno do vendedor na data pedida, só dos clientes com visita naquele dia da semana."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.CLIENTE, CM.AGRUPADOR, M.MEDIDA_META_DIA_CLIENTE])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_CADERNO_CLIENTES_VOL),
               fontes.filtro_hoje(cons, data), ou(CM.GC, gcs), f"contains({M.COL_DIA_VISITA_VENDA},'{dia}')")
    return _linhas(cons, sel, filtro, gcs)


def consulta_rotas(cons: Consulta, anomes: str, gcs: list[str], data: date) -> list[dict]:
    """A meta do dia por rota da META x agrupador na data pedida (a do metaDia do painel, com os itens da planilha)."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.META_ROTA, CM.AGRUPADOR, M.MEDIDA_META_DIA_CLIENTE])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_CADERNO_CLIENTES_VOL),
               fontes.filtro_hoje(cons, data), ou(CM.GC, gcs))
    return _linhas(cons, sel, filtro, gcs)


def metas_por_rota(linhas: list[dict]) -> dict[str, dict[str, float]]:
    out: dict[str, dict[str, float]] = {}
    for l in linhas:
        r = fontes._rota(l.get(CM.META_ROTA))
        if not r:
            continue
        for k in cc.chaves_volume(l.get(CM.AGRUPADOR)):
            d = out.setdefault(r, {})
            d[k] = d.get(k, 0.0) + fontes.numero(l.get(M.MEDIDA_META_DIA_CLIENTE))
    return out


def _tem_valor(d: dict | None) -> bool:
    """Sem nenhum valor > 0 = planejamento da data não carregado: é "sem o dado", não "nada a vender"."""
    return any(v > 0 for ks in (d or {}).values() for v in ks.values())


def carregar(cons: Consulta, cal: Calendario, gcs: list[str],
             limite_s: float | None = None) -> tuple[dict[str, tuple[dict | None, dict | None]], list[str]]:
    """({dia: (metas por cliente, metas por rota)}, avisos). Threads daemon, no máximo `cc.SIMULTANEAS` em voo."""
    prazo = time.monotonic() + (M.CADERNO_DIAS_LIMITE_S if limite_s is None else limite_s)
    alvo = {n: d for n, d in datas(cal).items() if d}
    tarefas = {}
    for n, d in alvo.items():
        tarefas[f"{n}|cli"] = lambda n=n, d=d: cc.meta_dia_por_cliente(consulta_clientes(cons, cal.anomes, gcs, n, d))
        tarefas[f"{n}|rota"] = lambda d=d: metas_por_rota(consulta_rotas(cons, cal.anomes, gcs, d))
    # dia não útil: os clientes de HOJE com a meta do próximo dia útil (a por rota é a daquele dia, já pedida acima)
    quando = None if cal.hoje_util else data_meta_hoje(cal)
    if quando:
        tarefas[f"{HOJE_NAO_UTIL}|cli"] = lambda: cc.meta_dia_por_cliente(
            consulta_clientes(cons, cal.anomes, gcs, SEMANA[cal.hoje.weekday()], quando))
        irmao = next(n for n, d in alvo.items() if d == quando)
    res = caderno._tolerante(cc._limitado(tarefas), prazo)
    out, avisos = {}, []
    if quando:
        res[f"{HOJE_NAO_UTIL}|rota"] = res[f"{irmao}|rota"]
        alvo[HOJE_NAO_UTIL] = quando
    for n, d in alvo.items():
        par = []
        for parte, nome in (("cli", "por cliente"), ("rota", "por rota")):
            v, erro = res[f"{n}|{parte}"]
            if erro is not None:
                avisos.append(f"caderno por dia de visita: meta do dia {nome} de {d} falhou ({type(erro).__name__})")
                v = None
            elif not _tem_valor(v):
                avisos.append(f"caderno por dia de visita: meta do dia {nome} de {d} sem nenhum valor na fonte")
                v = None
            par.append(v)
        out[n] = (par[0], par[1])
    return out, avisos


def montar(payload: dict, d: cc.Dados, cal: Calendario, metas: dict[str, tuple[dict | None, dict | None]]) -> dict[str, dict]:
    """{gerência: conteúdo do arquivo dela}. Puro: payload já montado + cobertos/B2B da rodada + metas das datas."""
    dias_tab, escondidas = payload["DIAS"], set(payload["VIRTUAIS_ROTAS"])
    quando = {n: (x.isoformat() if x else None) for n, x in datas(cal).items()}
    hoje = None
    if not cal.hoje_util:
        quando[HOJE_NAO_UTIL] = cal.hoje.isoformat()
        meta = data_meta_hoje(cal)
        hoje = {"DIA": SEMANA[cal.hoje.weekday()], "META": meta.isoformat() if meta else None}
    do_dia = {n: cc.Dados(meta_dia=cli) for n, (cli, _) in metas.items()}
    out: dict[str, dict] = {}
    for gc, por_sv in payload["DATA"].items():
        rotas_gc, metas_gc = {}, {}
        for r in (r for rs in por_sv.values() for r in rs):
            metas_gc[r] = {n: None if por is None else [modelo._r1(por.get(r, {}).get(k, 0.0)) for k in cc.VOL]
                           for n, (_, por) in metas.items()}
            if r in escondidas:
                continue
            linhas, agenda = {}, {c[0] for c in payload["CLIENTES_HOJE"].get(r) or []} if hoje else set()
            for c in payload["CLIENT_ROSTER"].get(r) or []:
                visita = [n for n in DIAS if n in dias_tab[c[3]]]
                if c[0] in agenda:
                    visita.append(HOJE_NAO_UTIL)
                if visita:
                    linhas[str(c[0])] = [cc._cobertos(d, c[0]), d.digitalizado.get(c[0]) if d.com_digitalizado else None,
                                         {n: cc._vender(do_dia[n], c[0], gc) if n in do_dia else None for n in visita}]
            if linhas:
                rotas_gc[r] = linhas
        out[gc] = {**{k: payload.get(k) for k in CARIMBO}, "IND_VOL": list(cc.VOL), "IND_COB": cc._ind_cob(d),
                   "DIAS": quando, **({"HOJE": hoje} if hoje else {}), "METAS": metas_gc, "ROTAS": rotas_gc}
    return out


def gerar(cons: Consulta, f, payload: dict, destino: Path, limite_s: float | None = None) -> tuple[list[str], list[str]]:
    """Consulta, monta e grava os arquivos: (gravados, avisos). Fechamento ou sem os cobertos da rodada = nada."""
    d = f.caderno_clientes
    if payload.get("FECHAMENTO"):
        return [], []
    if d is None or not d.com_dias:
        return [], ["caderno por dia de visita: sem a cobertura por cliente nesta rodada; ficam os arquivos publicados"]
    metas, avisos = carregar(cons, f.cal, list(M.GC_ORIGEM), limite_s)
    falhou = any(x is None for par in metas.values() for x in par)
    gravados = []
    for gc, obj in montar(payload, d, f.cal, metas).items():
        caminho = destino / "gc" / arquivo(gc)
        if falhou:
            velho = saida.ler(caminho)
            if velho and all(velho.get(k) == obj[k] for k in (*CARIMBO, "DIAS")):
                continue        # o publicado é desta mesma data e está completo (ou tão incompleto quanto)
        if saida.gravar(caminho, obj):
            gravados.append(caminho.name)
    return gravados, avisos
