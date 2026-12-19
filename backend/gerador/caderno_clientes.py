"""
caderno_clientes.py — O caderno do vendedor: a chave opcional CADERNO_CLIENTES do payload (uma linha por
CLIENTE da agenda de hoje), mais a chave GERENTE_NOMES (R-BO-09, R-BO-11; PN-78; seção E16 do
conferir_tendencia.py).

NENHUMA TELA LÊ ESTAS CHAVES nesta etapa: o front as ignora, como já ignora `negHoje`, a `PRE_VENDA`, a
`MES_ANT_CHEIO` e a `CADERNO_ITENS`. Elas existem para a folha A4 por rota ler num PR seguinte.

O que a folha do vendedor precisa, por cliente da agenda:

  VENDER      os itens de VOLUME com **meta do dia do cliente** > 0 (pares [índice em IND_VOL, meta do dia],
              1 casa). PREMISSA desta etapa (a Karen confirma no PR): a meta do dia do cliente é a `META_NEG`
              com `DATA_MOVIMENTO eq hoje` — o MESMO filtro do `negHoje` —, por `CD_CLIENTE` x agrupador. A
              medida fica num lugar só (`M.MEDIDA_META_DIA_CLIENTE`): trocá-la é uma linha. A seção E16a mostra
              as candidatas do `$metadata` com a soma por rota de cada uma. Item com valor <= 0 não entra;
              itens de faturamento (B2B em R$) não entram no VENDER (R-BO-09).
  POSITIVAR   o front deriva (itens do consultor na planilha - cobertos). Aqui vai só o que o cliente **já
              comprou no mês**: um bitmask dos índices de IND_COB. Cobertura = `FX_COBERTURA_REALIZADO` > 0 no
              mês, sem NF cancelada (R-FNT-13), por `CD_CLIENTE` x agrupador, **em qualquer rota** (o vendedor
              quer saber se o cliente comprou o item no mês, não em que rota a venda caiu). O KS TT NÃO é
              filtrado aqui: quem decide a elegibilidade (os 4 segmentos, R-COB-04) é o front, pelo segmento do
              `CLIENT_ROSTER`.
  B2B         duas coisas diferentes, de propósito: o ITEM 'B2B' de IND_COB é "comprou pelo B2B no mês"
              (`ORIGEM_Pedido` eq 'B2B', sem agrupador no groupby) e o CAMPO `b2b` do cliente é o atributo
              "Digitalizado B2B" da base (`FL_DIGITALIZADO_B2B`, o ícone de celular da folha): 1 = Sim,
              0 = Não, null = sem a informação.

Clientes: os da agenda de hoje (`CLIENTES_HOJE` do próprio payload), nas rotas do payload que têm agenda. As
rotas virtuais e as ocultas das EV* não têm clientes e ficam fora.

**Nenhuma chave existente muda.** Como no caderno_itens.py, as consultas são PRÓPRIAS (nenhum `$select`/
`$filter` de hoje muda), então o cache de respostas (`gerar.py --gravar-cache`) desta versão é superconjunto do
da anterior e o `--replay` da main fecha o antes x depois exato nas chaves de sempre.

Dia não útil e fechamento: sem `Calendario.hoje_util` ou com `FECHAMENTO: true` a chave CADERNO_CLIENTES **não
é gerada** (não há meta do dia, R-MES-08). No fechamento só a consulta do nome do gerente roda; em dia não útil (o
sábado em que se imprime a rota antecipada de segunda) rodam também cobertura e B2B por cliente, que o caderno por dia
de visita usa (caderno_dias.py).

`null` x 0: `null` = sem o dado (a medida não veio); com o dado e sem compra ou sem meta, lista vazia / 0 —
nunca `null` virando 0 nem 0 virando `null`.

Falha: as consultas rodam em threads DAEMON (nunca ThreadPoolExecutor, que segura o fim do processo) junto com
as do mês, com limite próprio (`M.CADERNO_CLIENTES_LIMITE_S`) e no máximo `SIMULTANEAS` em voo. Falha, estouro
de tempo ou valor inválido = a chave fica FORA do payload, com aviso no log, e a rodada segue.
"""
from __future__ import annotations

import logging
import math
import threading
import time
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date
from typing import Callable

from . import caderno, fontes, modelo, real_itens
from . import mapeamento as M
from .consulta import Consulta, e, eq, ou
from .mes_anterior import _linhas
from .texto import inteiro, limpar, numero
from .tipos import Calendario

log = logging.getLogger(__name__)

# Quantas consultas DESTE módulo ficam em voo ao mesmo tempo (como no caderno_itens.py): o gerador já mantém
# muitas consultas abertas e a de metas de sempre é frágil (HTTP 500 depois de ~150 s em 27/11/2026).
SIMULTANEAS = 3

CM = M.ColMeta
CB = M.ColBase
VOL = M.INDICADORES_CADERNO_CLIENTES_VOL      # 5 macros + Del Valle Frut + os itens de volume da planilha
COB = M.INDICADORES_CADERNO_CLIENTES_COB      # 13 do ICS GC / NN + 3 INC + os itens de cobertura + B2B
B2B = M.ITEM_CADERNO_B2B
CHAVE = M.CHAVE_CADERNO_CLIENTES
POS_VOL = {k: i for i, k in enumerate(VOL)}
POS_COB = {k: i for i, k in enumerate(COB)}
# Itens de cobertura cujo "já comprou no mês" NÃO é "comprou o agrupador da meta" e sim a regra de
# `M.REAL_ITEM_CADERNO` (outra dimensão e um limiar de SKUs distintos): o agrupador deles já sai da
# `M.AGRUPADORES_CADERNO_CLIENTES_COB` e cada um ganha uma consulta própria, por CLIENTE e sem rota.
REGRAS_REAL = real_itens.itens(COB)


def chaves_volume(agrupador: object) -> list[str]:
    """Agrupador -> chaves de IND_VOL ('Del Valle Frut' é ao mesmo tempo o extra do painel
    'VOL DEL VALLE FRUT' e o item 'DEL VALLE FRUT' da planilha: as duas entram)."""
    return [k for k in (M.indicador_volume(agrupador), M.item_caderno_volume(agrupador)) if k in POS_VOL]


def chave_cobertura(agrupador: object) -> str | None:
    """Agrupador -> chave de IND_COB (1 para 1: nenhum agrupador de cobertura tem duas chaves)."""
    for k in (M.indicador_cobertura(agrupador), M.item_caderno_cobertura(agrupador)):
        if k in POS_COB:
            return k
    return None


# ------------------------------------------------------------------ consultas (próprias)
def consulta_meta_dia(cons: Consulta, anomes: str, gcs: list[str], rota: str | None, hoje: date) -> list[dict]:
    """A meta do dia por CLIENTE x agrupador: `M.MEDIDA_META_DIA_CLIENTE` com a data só no `$filter` (NUNCA no
    groupby, R-FNT-07), nos agrupadores de IND_VOL.

    Sem `CD_ROTA_Clien` no groupby de propósito: a rota é a da AGENDA (o `CLIENTES_HOJE` do payload), não a da
    linha de meta — cliente transferido no meio do mês tem a meta somada no cliente, como o vendedor espera.
    """
    sel = fontes._colunas(cons, M.OBJ_META, [CM.CLIENTE, CM.AGRUPADOR, M.MEDIDA_META_DIA_CLIENTE])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_CADERNO_CLIENTES_VOL),
               fontes.filtro_hoje(cons, hoje), ou(CM.GC, gcs), eq(CM.ROTA, rota) if rota else None)
    return _linhas(cons, sel, filtro, gcs, rota)


def consulta_cobertura(cons: Consulta, anomes: str, gcs: list[str], rota: str | None) -> list[dict]:
    """Cobertura do mês por CLIENTE x agrupador, em qualquer rota (sem `CD_ROTA_Clien` no groupby), com os
    filtros da cobertura do mês (`FILTRO_PEDIDOS_ONLINE` e `FILTRO_SEM_NF_CANCELADA`)."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.CLIENTE, CM.AGRUPADOR, CM.COB_MES])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_CADERNO_CLIENTES_COB),
               M.FILTRO_PEDIDOS_ONLINE, M.FILTRO_SEM_NF_CANCELADA, ou(CM.GC, gcs),
               eq(CM.ROTA, rota) if rota else None)
    return _linhas(cons, sel, filtro, gcs, rota)


def consulta_b2b(cons: Consulta, anomes: str, gcs: list[str], rota: str | None) -> list[dict]:
    """Quem comprou pelo B2B no mês, por CLIENTE e **sem agrupador no groupby** (com agrupador a mesma venda se
    repete nos ~750 agrupadores sobrepostos): `ORIGEM_Pedido` eq 'B2B' só no `$filter`."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.CLIENTE, CM.COB_MES])
    filtro = e(eq(CM.ANOMES, anomes), eq(CM.ORIGEM_PEDIDO, M.VALOR_ORIGEM_B2B), M.FILTRO_PEDIDOS_ONLINE,
               M.FILTRO_SEM_NF_CANCELADA, ou(CM.GC, gcs), eq(CM.ROTA, rota) if rota else None)
    return _linhas(cons, sel, filtro, gcs, rota)


def consulta_digitalizado(cons: Consulta, rota: str | None) -> list[dict]:
    """"Digitalizado B2B" por cliente na base (`FL_DIGITALIZADO_B2B`), com o filtro de sempre da base
    (`FL_CORRENTE = 'S'` e cliente Ativo). Consulta própria e estreita (nada muda em `carregar_clientes`)."""
    sel = fontes._colunas(cons, M.OBJ_BASE_CLIENTE, [CB.CLIENTE, M.COL_DIGITALIZADO_B2B, CB.QUANTIDADE])
    return cons.linhas(M.OBJ_BASE_CLIENTE, sel,
                       e(M.FILTRO_BASE_CLIENTE, ou(CB.GC, M.GC_ORIGEM), eq(CB.ROTA, rota) if rota else None))


def consulta_gerentes(cons: Consulta, rota: str | None) -> list[dict]:
    """Nome do gerente comercial por supervisor (`M.COL_NOME_GERENTE` x `DS_SUPERVISOR_ATUAL`): a gerência do
    painel sai do prefixo do supervisor, como em `fontes.carregar_clientes`. 64 linhas, ~1 s."""
    sel = fontes._colunas(cons, M.OBJ_BASE_CLIENTE,
                          [M.COL_NOME_GERENTE, CB.SUPERVISOR, CB.GC, CB.QUANTIDADE])
    return cons.linhas(M.OBJ_BASE_CLIENTE, sel,
                       e(M.FILTRO_BASE_CLIENTE, ou(CB.GC, M.GC_ORIGEM), eq(CB.ROTA, rota) if rota else None))


# ------------------------------------------------------------------ agregações (puras)
def meta_dia_por_cliente(linhas: list[dict]) -> dict[int, dict[str, float]]:
    """{pv: {chave de IND_VOL: meta do dia}} (soma; cliente com linhas de mais de uma rota soma as duas)."""
    out: dict[int, dict[str, float]] = defaultdict(dict)
    med = M.MEDIDA_META_DIA_CLIENTE
    for l in linhas:
        pv = inteiro(l.get(CM.CLIENTE))
        if pv is None or l.get(med) in (None, ""):
            continue
        v = numero(l.get(med))
        for k in chaves_volume(l.get(CM.AGRUPADOR)):
            out[pv][k] = out[pv].get(k, 0.0) + v
    return dict(out)


def cobertos_por_cliente(linhas: list[dict]) -> dict[int, set[str]]:
    """{pv: chaves de IND_COB que o cliente já comprou no mês} (em qualquer rota)."""
    out: dict[int, set[str]] = defaultdict(set)
    for l in linhas:
        pv = inteiro(l.get(CM.CLIENTE))
        if pv is None or numero(l.get(CM.COB_MES)) <= 0:
            continue
        k = chave_cobertura(l.get(CM.AGRUPADOR))
        if k:
            out[pv].add(k)
    return dict(out)


def b2b_por_cliente(linhas: list[dict]) -> set[int]:
    """PVs que compraram pelo B2B no mês (clientes distintos, `FX_COBERTURA_REALIZADO` > 0)."""
    pvs = set()
    for l in linhas:
        pv = inteiro(l.get(CM.CLIENTE))
        if pv is not None and numero(l.get(CM.COB_MES)) > 0:
            pvs.add(pv)
    return pvs


def digitalizado_por_cliente(linhas: list[dict]) -> tuple[dict[int, int], dict[str, int]]:
    """({pv: 1 Sim | 0 Não}, {valor como veio: nº de linhas}).

    PV sem linha, ou com valor que não é Sim nem Não, fica FORA do mapa: no payload vira `null` (sem a
    informação), nunca 0 ("Não").
    """
    out: dict[int, int] = {}
    vistos: dict[str, int] = defaultdict(int)
    for l in linhas:
        pv = inteiro(l.get(CB.CLIENTE))
        if pv is None:
            continue
        bruto = limpar(l.get(M.COL_DIGITALIZADO_B2B))
        vistos[bruto] += 1
        if M.eh_sim(bruto):
            out[pv] = 1
        elif M.eh_nao(bruto):
            out.setdefault(pv, 0)
    return out, dict(vistos)


def gerentes_por_gc(linhas: list[dict]) -> tuple[dict[str, str], dict[str, list[str]]]:
    """({gerência do painel: nome do gerente}, {gerência: nomes} quando há mais de um).

    A gerência sai do prefixo do supervisor (`M.gc_do_sv`), a mesma regra do payload. Nome vazio é ignorado.
    Gerência com mais de um nome fica fora do mapa e vai para `ambiguas`: a chave só é criada com UM nome por
    gerência (R-BO-09).
    """
    nomes: dict[str, set[str]] = defaultdict(set)
    for l in linhas:
        sv = M.codigo_sv(l.get(CB.SUPERVISOR))
        gc = M.gc_do_sv(sv)
        nome = limpar(l.get(M.COL_NOME_GERENTE))
        if not M.sv_do_painel(sv) or gc not in M.GC_NOMES or fontes._vazio(nome):
            continue
        nomes[gc].add(nome)
    bons = {gc: next(iter(ns)) for gc, ns in nomes.items() if len(ns) == 1}
    ambiguas = {gc: sorted(ns) for gc, ns in nomes.items() if len(ns) > 1}
    return bons, ambiguas


# ------------------------------------------------------------------ carga junto com as consultas do mês
@dataclass
class Dados:
    """O que as consultas deste módulo trouxeram (fontes.carregar -> payload.montar_payload)."""
    meta_dia: dict | None = None                   # pv -> chave de IND_VOL -> meta do dia; None = sem o dado
    cob: dict = field(default_factory=dict)        # pv -> chaves de IND_COB compradas no mês
    b2b_mes: set = field(default_factory=set)      # PVs que compraram pelo B2B no mês
    com_b2b: bool = True                           # False = ORIGEM_Pedido ausente: o item B2B sai de IND_COB
    digitalizado: dict = field(default_factory=dict)   # pv -> 1 | 0 ("Digitalizado B2B" da base)
    com_digitalizado: bool = True                  # False = coluna ausente: o campo b2b fica null
    gerentes: dict = field(default_factory=dict)   # gerência do painel -> nome do gerente (GERENTE_NOMES)
    com_chave: bool = True                         # False = fechamento ou dia não útil: sem CADERNO_CLIENTES
    com_dias: bool = True                          # False = fechamento: sem cobertos/B2B (caderno_dias.py)


def _limitado(tarefas: dict[str, Callable[[], object]], n: int = SIMULTANEAS) -> dict[str, Callable[[], object]]:
    """As mesmas tarefas atrás de um semáforo de `n` vagas (como `caderno_itens._limitado`): seguem em threads
    daemon, mas no máximo `n` consultas deste módulo ficam em voo ao mesmo tempo."""
    vagas = threading.Semaphore(n)

    def com_vaga(fn):
        def roda():
            with vagas:
                return fn()
        return roda

    return {nome: com_vaga(fn) for nome, fn in tarefas.items()}


class Carga:
    """As consultas numa thread daemon; `resultado()` espera até o limite contado do início."""

    def __init__(self, cons: Consulta, cal: Calendario, gcs: list[str], rota: str | None,
                 limite_s: float | None = None):
        self.cal = cal
        self.com_chave = cal.hoje_util            # a chave do payload: só em dia útil, fora do fechamento
        self.com_dias = not cal.fechamento        # cobertos e B2B (também no sábado): só fora do fechamento
        self.limite_s = M.CADERNO_CLIENTES_LIMITE_S if limite_s is None else limite_s
        self.inicio = time.monotonic()
        self.fim: float | None = None
        self._res: Dados | None = None
        self._erro: BaseException | None = None
        self._thread = threading.Thread(target=self._roda, args=(cons, gcs, rota), daemon=True,
                                        name="caderno-clientes")
        self._thread.start()

    def _roda(self, cons, gcs, rota):
        try:
            self._res = self._carregar(cons, gcs, rota)
        except BaseException as erro:  # noqa: BLE001
            self._erro = erro
        finally:
            self.fim = time.monotonic()

    def _carregar(self, cons: Consulta, gcs: list[str], rota: str | None) -> Dados:
        cal, anomes = self.cal, self.cal.anomes
        colunas = set(cons.colunas(M.OBJ_META))
        colunas_base = set(cons.colunas(M.OBJ_BASE_CLIENTE))
        com_b2b = CM.ORIGEM_PEDIDO in colunas
        com_dig = M.COL_DIGITALIZADO_B2B in colunas_base
        com_ger = M.COL_NOME_GERENTE in colunas_base
        if not com_b2b:
            log.warning("%s: %s ausente no $metadata de %s: o item %s sai de IND_COB (nunca 0 no lugar).",
                        CHAVE, CM.ORIGEM_PEDIDO, M.OBJ_META, B2B)
        if not com_dig:
            log.warning("%s: %s ausente no $metadata de %s: o campo b2b do cliente fica null.",
                        CHAVE, M.COL_DIGITALIZADO_B2B, M.OBJ_BASE_CLIENTE)
        if not com_ger:
            log.warning("%s: %s ausente no $metadata de %s: sem a chave.", M.CHAVE_GERENTE_NOMES,
                        M.COL_NOME_GERENTE, M.OBJ_BASE_CLIENTE)

        tarefas: dict[str, Callable[[], object]] = {}
        if com_ger:
            tarefas["gerentes"] = lambda: consulta_gerentes(cons, rota)
        if self.com_chave:
            tarefas["meta_dia"] = lambda: consulta_meta_dia(cons, anomes, gcs, rota, cal.hoje)
        if self.com_dias:
            tarefas["cob"] = lambda: consulta_cobertura(cons, anomes, gcs, rota)
            # Falha aqui tira a chave INTEIRA (como as outras consultas dela): no bitmask `cobertos` não existe
            # "não sei" por item, e o item está no MEIO de IND_COB (índice 18), então tirá-lo de lá moveria a
            # posição dos de trás. Um bit 0 fingindo "não comprou" seria a regra antiga calada no lugar.
            for k, regra in REGRAS_REAL.items():
                tarefas[f"real|{k}"] = (
                    lambda regra=regra: real_itens.consulta(cons, anomes, gcs, rota, regra, CM.COB_MES,
                                                            M.FILTRO_PEDIDOS_ONLINE, M.FILTRO_SEM_NF_CANCELADA,
                                                            por_rota=False))
            if com_b2b:
                tarefas["b2b"] = lambda: consulta_b2b(cons, anomes, gcs, rota)
            if com_dig:
                tarefas["dig"] = lambda: consulta_digitalizado(cons, rota)
        # uma falha em qualquer consulta DA CHAVE tira a chave inteira; a do gerente é independente
        bruto = caderno._tolerante(_limitado(tarefas))
        for nome in (n for n in bruto if n != "gerentes"):
            if bruto[nome][1] is not None:
                raise bruto[nome][1]
        r = {n: v for n, (v, _) in bruto.items()}

        d = Dados(com_b2b=com_b2b, com_digitalizado=com_dig, com_chave=self.com_chave,
                  com_dias=self.com_dias)
        if com_ger:
            if bruto["gerentes"][1] is not None:
                log.warning("%s: consulta do nome do gerente falhou (%s): sem a chave.", M.CHAVE_GERENTE_NOMES,
                            bruto["gerentes"][1])
            else:
                d.gerentes, ambiguas = gerentes_por_gc(r["gerentes"])
                if ambiguas:
                    log.warning("%s: gerência com mais de um nome em %s (%s): sem a chave.",
                                M.CHAVE_GERENTE_NOMES, M.COL_NOME_GERENTE, ambiguas)
                    d.gerentes = {}
        if not self.com_chave:
            log.info("%s: %s: sem a chave (não há meta do dia).", CHAVE,
                     "fechamento do mês" if cal.fechamento else "hoje não é dia útil")
        if not self.com_dias:
            return d
        d.meta_dia = meta_dia_por_cliente(r["meta_dia"]) if self.com_chave else None
        if self.com_chave and not any(v > 0 for ks in d.meta_dia.values() for v in ks.values()):
            # como o negHoje: sem nenhuma linha de hoje com valor, o VENDER fica null em todos os clientes —
            # nunca uma lista vazia, que no papel seria "nada a vender hoje"
            log.warning("%s: %s de hoje sem nenhuma linha com valor (planejamento do dia não carregado?): o "
                        "VENDER fica null em todos os clientes.", CHAVE, M.MEDIDA_META_DIA_CLIENTE)
            d.meta_dia = None
        d.cob = cobertos_por_cliente(r["cob"])
        for k, regra in REGRAS_REAL.items():
            for pv in real_itens.pvs_por_cliente(r[f"real|{k}"], regra, CM.COB_MES):
                d.cob.setdefault(pv, set()).add(k)
        if com_b2b:
            d.b2b_mes = b2b_por_cliente(r["b2b"])
        if com_dig:
            d.digitalizado, vistos = digitalizado_por_cliente(r["dig"])
            log.info("%s: %s na base por valor: %s", CHAVE, M.COL_DIGITALIZADO_B2B,
                     {k or "(vazio)": n for k, n in sorted(vistos.items())})
        return d

    @property
    def segundos(self) -> float:
        """Duração das consultas (até agora, se ainda rodam)."""
        return (self.fim or time.monotonic()) - self.inicio

    def resultado(self) -> tuple[Dados | None, list[str]]:
        """(dados, avisos). Passou do limite ou a thread quebrou: (None, [aviso]); a chave fica fora e a thread
        segue sozinha, morrendo com o processo."""
        self._thread.join(max(0.0, self.inicio + self.limite_s - time.monotonic()))
        if self._thread.is_alive():
            return None, [f"{CHAVE} fora do payload: as consultas por cliente passaram de "
                          f"{self.limite_s:.0f} s (a rodada segue sem ela)"]
        if self._erro is not None:
            return None, [f"{CHAVE} fora do payload: a carga por cliente falhou "
                          f"({type(self._erro).__name__}: {self._erro})"]
        return self._res, []


def iniciar(cons: Consulta, cal: Calendario, gcs: list[str], rota: str | None = None,
            limite_s: float | None = None) -> Carga:
    """Dispara as consultas do caderno do vendedor. No fechamento só o nome do gerente roda."""
    if cal.hoje_util:
        log.info("%s: agenda de %s, %d itens de volume e %d de cobertura.", CHAVE, cal.hoje.isoformat(),
                 len(VOL), len(COB))
    return Carga(cons, cal, gcs, rota, limite_s)


# ------------------------------------------------------------------ as chaves do payload
def _vender(d: Dados, pv: int, gc: str) -> list | None:
    """[[índice em IND_VOL, meta do dia], ...] dos itens com meta do dia > 0; `null` sem o dado.

    `VOL DEL VALLE FRUT` é o extra do painel e só existe nas gerências de `M.VOLUME_EXTRA` (o item
    `DEL VALLE FRUT` da planilha vale nas 16): a regra do painel vale aqui, para a folha não mostrar na G1 um
    item que o painel não tem.
    """
    if d.meta_dia is None:
        return None
    ks = d.meta_dia.get(pv, {})
    out = []
    for k, v in sorted(ks.items(), key=lambda kv: POS_VOL[kv[0]]):
        if not M.volume_extra_da_gc(k, gc):
            continue
        r1 = modelo._r1(v)
        if r1 > 0:
            out.append([POS_VOL[k], r1])
    return out


def _cobertos(d: Dados, pv: int) -> int:
    """Bitmask dos índices de IND_COB que o cliente já comprou no mês (0 = nenhum)."""
    bits = 0
    for k in d.cob.get(pv, ()):
        bits |= 1 << POS_COB[k]
    if d.com_b2b and pv in d.b2b_mes:
        bits |= 1 << POS_COB[B2B]
    return bits


def _ind_cob(d: Dados) -> list[str]:
    """IND_COB da chave: sem a fonte do B2B o item sai do FIM da tabela (o front acha o item pelo NOME, então
    nenhuma posição se move) — nunca um bit 0 fingindo "não comprou"."""
    return list(COB) if d.com_b2b else [k for k in COB if k != B2B]


def _confere(rotas: dict) -> str | None:
    """Aviso (a chave fica fora) se algum valor for não finito, negativo ou de tipo errado."""
    ruins = []
    for r, clientes in rotas.items():
        for vender, bits, b2b in clientes.values():
            for par in vender or ():
                i, x = par
                if (not isinstance(i, int) or not 0 <= i < len(VOL) or isinstance(x, bool)
                        or not isinstance(x, (int, float)) or not math.isfinite(x) or x <= 0):
                    ruins.append(f"{r}/vender")
            if not isinstance(bits, int) or isinstance(bits, bool) or bits < 0 or b2b not in (None, 0, 1):
                ruins.append(f"{r}/cobertos")
    if not ruins:
        return None
    return (f"{CHAVE} fora do payload: valor inválido em {len(ruins)} cliente x item "
            f"({', '.join(sorted(set(ruins))[:20])})")


def chave(d: Dados, cal: Calendario, rotas: list[str], clientes_hoje: dict[str, list],
          gc_da_rota: dict[str, str], escondidas: set[str] = frozenset()) -> tuple[dict | None, list[str]]:
    """(CADERNO_CLIENTES, avisos). None = a chave fica fora (fechamento, dia não útil ou valor inválido).

    `rotas` = todas as rotas do payload, na ordem dele; `clientes_hoje` = o `CLIENTES_HOJE` do payload (as
    linhas do roster com visita hoje), que é quem decide os clientes e a rota de cada um; `gc_da_rota` = rota ->
    gerência do painel (só para o extra Del Valle Frut, `M.volume_extra_da_gc`); `escondidas` = as rotas que o
    painel esconde (`VIRTUAIS_ROTAS`, que já traz as ocultas das EV*): não têm vendedor e ficam fora, como em
    todas as listas de clientes do front.
    """
    if not d.com_chave:
        return None, []
    por_rota: dict[str, dict[str, list]] = {}
    for r in rotas:
        agenda = [] if r in escondidas else (clientes_hoje.get(r) or [])
        if not agenda:
            continue   # rota sem agenda hoje (e as escondidas, que no dado real não têm cliente) fica fora
        gc = gc_da_rota.get(r, "")
        por_rota[r] = {str(c[0]): [_vender(d, c[0], gc), _cobertos(d, c[0]),
                                   d.digitalizado.get(c[0]) if d.com_digitalizado else None]
                       for c in agenda}
    aviso = _confere(por_rota)
    if aviso:
        return None, [aviso]
    return {"DATA": cal.hoje.isoformat(), "IND_VOL": list(VOL), "IND_COB": _ind_cob(d),
            "ROTAS": por_rota}, []


def gerente_nomes(d: Dados) -> dict[str, str] | None:
    """A chave GERENTE_NOMES ({gerência: nome}), na ordem do painel; None sem UM nome por gerência."""
    if not d.gerentes:
        return None
    return {gc: d.gerentes[gc] for gc in M.GC_NOMES if gc in d.gerentes}
