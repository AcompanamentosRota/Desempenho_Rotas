"""
itens_online.py — O online de HOJE dos itens da planilha de segmentação: a chave opcional `itensCaderno` do
online.json (Etapa A da aba Prêmia Band, 09/12/2026; R-INC-05).

NENHUMA TELA LÊ ESTA CHAVE nesta etapa: a tela vem na Etapa B. Ela existe porque a aba Prêmia Band (PR #89)
nasceu sem caixa Online, sem oportunidades do dia e sem lista de clientes nos itens que não são do painel — a
linha "online e lista de clientes: em construção (depende do gerador)" é justamente esta etapa.

Os itens da Prêmia Band fora do painel (o KS TT já tem tudo: é item do ICS GC):

    cobertura     SPRITE INDIVIDUAL, B2B (clientes)
    faturamento   B2B (R$)
    volume        POWERADE, SUCOS, ARTD KO, REFRI SS, REFRI SABORES ZERO

A chave traz TODOS os itens da CADERNO_ITENS, não só esses oito: é a MESMA consulta (a lista de agrupadores
entra num `or` do $filter), são as MESMAS tabelas de índice (IND_VOL / IND_COB / IND_FAT, que só crescem no
fim) e a tela do Caderno de Vendas já precisa do resto.

**Nenhuma chave existente muda.** Como no caderno_itens.py, as consultas são PRÓPRIAS: nenhum $select ou
$filter de hoje é tocado, e o índice dos itens continua fora de M.INDICE_VOLUME / INDICE_COBERTURA.

A REGRA DO ONLINE É A DE HOJE, sem nada novo (R-VOL-16/R-VOL-17, R-COB-03):

    FONTE eq 'WF Online' and SITUACAO_Pedido eq 'Inc. e Exp.' and DATA_MOVIMENTO gt <DATA_ONTEM>

O corte de data vem do MESMO `fontes.filtro_online_depois` do painel (com `FONTE eq 'WF Online'` ao lado, o
termo `(FONTE ne 'WF Online' or DATA gt X)` se reduz a `DATA gt X`): a regra mora num lugar só. `DATA_ONTEM`
nulo = sem corte, como no painel. A data só no $filter, NUNCA no groupby.

    volume        Σ `FX_VOL_PADRAO_WF_ONLINE` por rota e por cliente, como o `volume` e o `volumeCliente` de
                  hoje — sem exigir `Cob Online` (R-VOL-06).
    cobertura     clientes DISTINTOS com `FX_COBERTURA_WF_ONLINE` > 0 na rota da venda (R-COB-03).
    B2B           a mesma cobertura, mas por `ORIGEM_Pedido` eq 'B2B' e SEM agrupador no groupby (com
                  agrupador a mesma venda se repete nos ~750 agrupadores sobrepostos e o faturamento sairia
                  somado muitas vezes), como as duas consultas de B2B do caderno_itens.py.
    faturamento   Σ `FX_VL_FATURAMENTO_WF_ONLINE` dos pedidos de origem B2B (R$) — a medida 'WF Online' que
                  espelha a `FX_VL_FATURAMENTO_REALIZADO` do mês, conferida no $metadata em 09/12/2026. Sem
                  ela no $metadata, o faturamento fica FORA da chave, com aviso: nunca outra conta.

**Rotas EV\\* ficam FORA**, como no online de hoje do painel (as rotas ocultas "{GC}-EV" existem no Real do
mês e na cobertura do mês, nunca no online.json — R-EV-05): as rotas que não são do painel são descartadas
por `fontes.carregar`, como as do `volume`/`clientes` de sempre.

Forma (esparsa, como as chaves de hoje: só o que tem pedido):

    "itensCaderno": {"IND_VOL": [...], "IND_COB": [...], "IND_FAT": ["B2B"],
                     "volume":        {rota: {item: volume}},
                     "volumeCliente": {rota: {pv: {item: volume}}},
                     "clientes":      {rota: {item: [PVs]}},      # cobertura, com o B2B entre eles
                     "faturamento":   {rota: R$}}                 # B2B; pode ser negativo (devolução)

Rota ou item ausente = sem pedido online (0 / lista vazia). A distinção "a rota não tem o item" (`null`) vive
na CADERNO_ITENS do payload, que é quem sabe a disponibilidade: gravar os zeros aqui custaria peso sem
informação nova, e este arquivo é recarregado a cada 10 min no navegador.

Falha: a consulta roda em thread DAEMON (nunca ThreadPoolExecutor, que segura o fim do processo), com limite
próprio (`M.ITENS_ONLINE_LIMITE_S`). Falha, estouro de tempo ou valor não finito = a chave fica FORA do
online.json, com aviso no log, e a rodada segue com tudo o mais igual. Vale também na rodada só-online, que é
a que atualiza o arquivo a cada 10 min. No fechamento do mês o online continua sendo o de hoje (R-MES-08):
estas consultas usam o ANOMES de HOJE, como a consulta extra do online do fechamento.
"""
from __future__ import annotations

import logging
import math
import threading
import time
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date

from . import fontes
from . import mapeamento as M
from .consulta import Consulta, e, eq, ou
from .texto import inteiro, numero

log = logging.getLogger(__name__)

CM = M.ColMeta
CHAVE = M.CHAVE_ITENS_ONLINE
VOL = M.INDICADORES_CADERNO_ITENS_VOL
COB = M.INDICADORES_CADERNO_ITENS_COB
FAT = M.INDICADORES_CADERNO_ITENS_FAT
B2B = M.ITEM_CADERNO_B2B
# São DUAS consultas (os itens com agrupador numa, o B2B na outra): o semáforo é a mesma precaução do
# caderno_itens.SIMULTANEAS — nunca mais que isto em voo ao mesmo tempo, mesmo se a lista crescer.
SIMULTANEAS = 2
# Agrupadores das duas medidas numa consulta só: o groupby é o mesmo (rota x cliente x agrupador) e as duas
# medidas vêm na mesma linha, como no fontes.carregar_vendas do painel.
AGRUPADORES = list(dict.fromkeys(M.AGRUPADORES_CADERNO_ITENS_VOL + M.AGRUPADORES_CADERNO_ITENS_COB))


# ------------------------------------------------------------------ consultas
def filtro_base(cons: Consulta, data_ontem: date | None) -> str | None:
    """Os pedidos de hoje: só 'WF Online' incluído e exportado, depois do último dia útil fechado."""
    return e(eq(CM.FONTE, "WF Online"), eq(CM.SITUACAO_PEDIDO, "Inc. e Exp."),
             fontes.filtro_online_depois(cons, data_ontem))


def consulta_itens(cons: Consulta, anomes: str, gcs: list[str], rota: str | None,
                   data_ontem: date | None) -> list[dict]:
    """Volume e cobertura online de hoje por rota x cliente x agrupador dos itens da planilha."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.VOL_ONLINE, CM.COB_ONLINE])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, AGRUPADORES), filtro_base(cons, data_ontem),
               eq(CM.ROTA, rota) if rota else None)
    return _linhas(cons, sel, filtro, gcs, rota)


def consulta_b2b(cons: Consulta, anomes: str, gcs: list[str], rota: str | None, data_ontem: date | None,
                 com_fat: bool) -> list[dict]:
    """Cobertura e faturamento online de hoje dos pedidos de origem B2B, por rota x cliente, SEM agrupador."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.ROTA, CM.CLIENTE, CM.COB_ONLINE]
                          + ([CM.FATURAMENTO_ONLINE] if com_fat else []))
    filtro = e(eq(CM.ANOMES, anomes), eq(CM.ORIGEM_PEDIDO, M.VALOR_ORIGEM_B2B), filtro_base(cons, data_ontem),
               eq(CM.ROTA, rota) if rota else None)
    return _linhas(cons, sel, filtro, gcs, rota)


def _linhas(cons: Consulta, sel: list[str], filtro: str | None, gcs: list[str],
            rota: str | None) -> list[dict]:
    """A consulta inteira; se falhar (ex.: HTTP 500), uma por gerência em paralelo (mes_anterior._linhas)."""
    from .mes_anterior import _linhas as por_gerencia
    return por_gerencia(cons, sel, filtro, gcs, rota)


# ------------------------------------------------------------------ agregação (pura)
@dataclass
class Dados:
    """O que as consultas do online dos itens trouxeram (fontes.carregar -> online.montar_online)."""
    volume: dict = field(default_factory=dict)          # rota -> item -> volume online de hoje
    volume_cliente: dict = field(default_factory=dict)  # rota -> pv -> item -> volume online de hoje
    clientes: dict = field(default_factory=dict)        # rota -> item de cobertura (com o B2B) -> PVs
    faturamento: dict = field(default_factory=dict)     # rota -> faturamento online do B2B (R$)
    com_faturamento: bool = True    # False = FX_VL_FATURAMENTO_WF_ONLINE fora do $metadata: a sub-chave sai
    com_b2b: bool = True            # False = ORIGEM_Pedido fora do $metadata: o B2B não entra em `clientes`

    @property
    def rotas(self) -> set[str]:
        return set(self.volume) | set(self.volume_cliente) | set(self.clientes) | set(self.faturamento)


def agregar(linhas: list[dict]) -> tuple[dict, dict, dict]:
    """({rota: {item: volume}}, {rota: {pv: {item: volume}}}, {rota: {item: PVs}}) dos itens com agrupador."""
    vol: dict = defaultdict(dict)
    vol_cli: dict = defaultdict(dict)
    cob: dict = defaultdict(lambda: defaultdict(set))
    for l in linhas:
        r, pv = fontes._rota(l.get(CM.ROTA)), inteiro(l.get(CM.CLIENTE))
        if not r or pv is None:
            continue
        ag = l.get(CM.AGRUPADOR)
        v = numero(l.get(CM.VOL_ONLINE))
        k_vol = M.item_caderno_volume(ag)
        if k_vol and v:
            vol[r][k_vol] = vol[r].get(k_vol, 0.0) + v
            por_cli = vol_cli[r].setdefault(pv, {})
            por_cli[k_vol] = por_cli.get(k_vol, 0.0) + v
        k_cob = M.item_caderno_cobertura(ag)
        if k_cob and numero(l.get(CM.COB_ONLINE)) > 0:
            cob[r][k_cob].add(pv)
    return dict(vol), {r: dict(v) for r, v in vol_cli.items()}, {r: dict(v) for r, v in cob.items()}


def agregar_b2b(linhas: list[dict], com_fat: bool) -> tuple[dict, dict]:
    """({rota: PVs que pediram pelo B2B hoje}, {rota: faturamento online do B2B})."""
    cob: dict = defaultdict(set)
    fat: dict = defaultdict(float)
    for l in linhas:
        r, pv = fontes._rota(l.get(CM.ROTA)), inteiro(l.get(CM.CLIENTE))
        if not r:
            continue
        if com_fat:
            fat[r] += numero(l.get(CM.FATURAMENTO_ONLINE))
        if pv is not None and numero(l.get(CM.COB_ONLINE)) > 0:
            cob[r].add(pv)
    return dict(cob), dict(fat)


# ------------------------------------------------------------------ carga (thread daemon, limite próprio)
class Carga:
    """As duas consultas do online dos itens numa thread daemon; `resultado()` espera até o limite."""

    def __init__(self, cons: Consulta, anomes: str, data_ontem: date | None, gcs: list[str],
                 rota: str | None, limite_s: float | None = None):
        self.limite_s = M.ITENS_ONLINE_LIMITE_S if limite_s is None else limite_s
        self.inicio = time.monotonic()
        self.fim: float | None = None
        self._res: Dados | None = None
        self._erro: BaseException | None = None
        self._thread = threading.Thread(target=self._roda, args=(cons, anomes, data_ontem, gcs, rota),
                                        daemon=True, name="itens-online")
        self._thread.start()

    def _roda(self, cons, anomes, data_ontem, gcs, rota):
        try:
            self._res = self._carregar(cons, anomes, data_ontem, gcs, rota)
        except BaseException as erro:  # noqa: BLE001
            self._erro = erro
        finally:
            self.fim = time.monotonic()

    def _carregar(self, cons: Consulta, anomes: str, data_ontem: date | None, gcs: list[str],
                  rota: str | None) -> Dados:
        colunas = set(cons.colunas(M.OBJ_META))
        com_b2b = CM.ORIGEM_PEDIDO in colunas
        com_fat = com_b2b and CM.FATURAMENTO_ONLINE in colunas
        if not com_b2b:
            log.warning("%s: %s fora do $metadata de %s: o online do B2B fica fora da chave.", CHAVE,
                        CM.ORIGEM_PEDIDO, M.OBJ_META)
        elif not com_fat:
            log.warning("%s: %s fora do $metadata de %s: o faturamento online do B2B fica fora da chave "
                        "(a cobertura do B2B continua).", CHAVE, CM.FATURAMENTO_ONLINE, M.OBJ_META)
        vagas = threading.Semaphore(SIMULTANEAS)

        def com_vaga(fn):
            def roda():
                with vagas:
                    return fn()
            return roda

        tarefas = {"itens": com_vaga(lambda: consulta_itens(cons, anomes, gcs, rota, data_ontem))}
        if com_b2b:
            tarefas["b2b"] = com_vaga(lambda: consulta_b2b(cons, anomes, gcs, rota, data_ontem, com_fat))
        from .mes_anterior import _paralelo
        r = _paralelo(tarefas)

        d = Dados(com_faturamento=com_fat, com_b2b=com_b2b)
        d.volume, d.volume_cliente, d.clientes = agregar(r["itens"])
        if com_b2b:
            cob_b2b, d.faturamento = agregar_b2b(r["b2b"], com_fat)
            for rota_b2b, pvs in cob_b2b.items():
                d.clientes.setdefault(rota_b2b, {})[B2B] = pvs
        log.info("%s: online de hoje em %d rotas (%d com volume de item, %d com cobertura).", CHAVE,
                 len(d.rotas), len(d.volume), len(d.clientes))
        return d

    @property
    def segundos(self) -> float:
        return (self.fim or time.monotonic()) - self.inicio

    def resultado(self) -> tuple[Dados | None, list[str]]:
        """(dados, avisos). Estourou o limite ou quebrou: (None, [aviso]) e a chave fica fora do online.json."""
        self._thread.join(max(0.0, self.inicio + self.limite_s - time.monotonic()))
        if self._thread.is_alive():
            return None, [f"{CHAVE} fora do online.json: as consultas do online dos itens passaram de "
                          f"{self.limite_s:.0f} s (a rodada segue sem ela)"]
        if self._erro is not None:
            return None, [f"{CHAVE} fora do online.json: a carga do online dos itens falhou "
                          f"({type(self._erro).__name__}: {self._erro})"]
        return self._res, []


def iniciar(cons: Consulta, anomes: str, data_ontem: date | None, gcs: list[str], rota: str | None = None,
            limite_s: float | None = None) -> Carga:
    """Dispara as consultas do online dos itens. `anomes` é sempre o de HOJE (no fechamento o online também é
    o de hoje) e `data_ontem` é o mesmo corte do painel (None = sem corte, com aviso de lá)."""
    log.info("%s: online de hoje de %d itens de volume, %d de cobertura e %d de faturamento (%s).", CHAVE,
             len(VOL), len(COB), len(FAT), anomes)
    return Carga(cons, anomes, data_ontem, gcs, rota, limite_s)


# ------------------------------------------------------------------ a chave do online.json
def _finito(x: object) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def chave(d: Dados | None) -> tuple[dict | None, list[str]]:
    """(itensCaderno, avisos). None = a chave fica fora (sem dado ou valor inválido).

    Esparsa, como o `volume` e o `clientes` de hoje: só o que tem pedido online. Volume com 4 casas (como o
    `volume`), faturamento com 2 (R$) e PVs em ordem crescente, como o resto do arquivo.
    """
    if d is None:
        return None, []
    ruins = [f"{r}/{M.rotulo_item_caderno(k)}" for r, ks in d.volume.items() for k, v in ks.items()
             if not _finito(v) or v < 0]
    ruins += [f"{r}/{M.rotulo_item_caderno(B2B)}" for r, v in d.faturamento.items() if not _finito(v)]
    if ruins:
        return None, [f"{CHAVE} fora do online.json: valor inválido em {len(ruins)} rota x item "
                      f"({', '.join(sorted(set(ruins))[:20])})"]
    volume = {r: v for r, v in ((r, {k: round(ks[k], 4) for k in VOL if round(ks.get(k, 0.0), 4)})
                                for r, ks in sorted(d.volume.items())) if v}
    por_cliente = {}
    for r, por_pv in sorted(d.volume_cliente.items()):
        cli = {}
        for pv, ks in sorted(por_pv.items()):
            v = {k: round(ks[k], 4) for k in VOL if round(ks.get(k, 0.0), 4)}
            if v:
                cli[str(pv)] = v
        if cli:
            por_cliente[r] = cli
    clientes = {r: v for r, v in ((r, {k: sorted(ks[k]) for k in COB if ks.get(k)})
                                  for r, ks in sorted(d.clientes.items())) if v}
    out = {"IND_VOL": list(VOL), "IND_COB": list(COB), "IND_FAT": list(FAT),
           "volume": volume, "volumeCliente": por_cliente, "clientes": clientes}
    if d.com_faturamento:
        out["faturamento"] = {r: round(v, 2) for r, v in sorted(d.faturamento.items()) if round(v, 2)}
    return out, []
