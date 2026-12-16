"""
caderno_itens.py — Os itens da planilha de segmentação: a chave opcional CADERNO_ITENS do payload
(Caderno de Vendas, R-BO-08 / R-BO-11 / R-BO-12; PN-77; descoberta na seção E15 do conferir_tendencia.py).

NENHUMA TELA LÊ ESTA CHAVE nesta etapa: o front a ignora, como já ignora `negHoje`, a `PRE_VENDA` e a
`MES_ANT_CHEIO`. Ela existe para a tela do Caderno ler num PR seguinte.

Desde 09/12/2026 (Etapa A da aba Prêmia Band) este módulo monta também a chave **COBERTOS_CADERNO** do
payload (`cobertos_caderno`): quem já comprou no MÊS, por cliente, nos itens de cobertura da Prêmia Band que
não são do painel (`M.ITENS_CADERNO_COBERTOS`). **Nenhuma consulta nova**: os PVs já vinham da
`consulta_cobertura` e da `consulta_b2b` daqui. O online de HOJE desses itens fica no `itens_online.py`
(chave `itensCaderno` do online.json), porque ele precisa rodar também na rodada só-online.

**Nenhuma chave existente muda.** É por isso que este módulo tem consultas PRÓPRIAS em vez de ampliar as
listas de agrupadores das consultas de hoje:

  - os itens têm índice próprio (`M.item_caderno_volume` / `M.item_caderno_cobertura`), FORA de
    `M.INDICE_VOLUME` e `M.INDICE_COBERTURA`. Se entrassem lá, `M.indicador_volume('Sabores Tt')` passaria a
    responder dentro de `fontes.carregar_volume_real` e o item viraria um nó de indicador no payload — também
    na rota oculta das EV*, via `fontes.volume_eventuais`;
  - nenhum `$select`/`$filter` do PAINEL muda, então o `--replay` da versão anterior acha, no cache
    (`gerar.py --gravar-cache`) desta versão, todas as respostas das consultas do painel, e o "antes x depois"
    do payload sai exato, byte a byte, em todas as chaves existentes.

    ATENÇÃO (medido em 30/11/2026): isso vale para as consultas do PAINEL, não para as DOS ITENS. Quando a lista
    de itens muda, a lista de agrupadores destas consultas muda com ela, e com ela a chave de cache: o cache da
    versão nova NÃO contém as consultas (mais estreitas) da versão antiga, e o `--replay` da antiga sai SEM a
    CADERNO_ITENS (a Carga falha, com aviso — exatamente o que deve acontecer). Para o "antes x depois" da
    própria CADERNO_ITENS, grave o cache nas DUAS versões e dê `--replay` na UNIÃO das duas pastas: as consultas
    compartilhadas (todas as do painel) vêm das mesmas respostas, e cada versão acha as suas dos itens.

Os itens são uma LISTA FECHADA desde 30/11/2026 (decisões da Karen), declarada numa tabela única em
`M.ITENS_CADERNO` (item, medida, agrupador EXATO da fonte, macro que o contém). A regra de DESCOBERTA de
27/11/2026 — o item só entrava com UM candidato e casamento exato — SAIU: ela deixava fora itens cujo nome
exato existe na fonte, só com variantes ao lado (Powerade, Kapo, Monster, Sucos, Sprite...). O casamento é
igualdade EXATA depois de `normalizar`, NUNCA "contém", e agrupador da lista que não exista na fonte deixa o
item `null` em todas as rotas, com aviso, e aparece na E15 — nunca outro agrupador no lugar.

  volume (Cx Unitária, recorte contido em UM macro)   16 itens: SABORES TT, REFRI ZERO, APERITIVO (27/11) +
                                                      REFRI SS, REFRI SABORES ZERO, REFRI RETORNAVEIS, SPRITE,
                                                      SUCOS, POWERADE, KAPO, ARTD KO, MONSTER, SOL, EISENBAHN,
                                                      EISENBAHN ESTILOS, DEL VALLE FRUT (30/11)
  cobertura (clientes)                                SPRITE INDIVIDUAL, FINI, B2B (27/11) + ARTD 3 SKUS, SKYY
  faturamento (R$)                                    B2B

POWERADE, KAPO e ARTD KO também são itens de COBERTURA do painel, com o mesmo agrupador: aqui é a medida de
VOLUME, na tabela IND_VOL, e a cobertura deles no painel não é tocada. DEL VALLE FRUT entra em TODAS as
gerências (decisão da Karen: o SAC tem meta nas 16), ao contrário do extra VOL DEL VALLE FRUT do painel, que
só aparece na G2 — na G2 os dois têm de dar o mesmo número rota a rota, porque a conta é a mesma.

As contas são as de hoje, sem nenhuma fórmula nova:

  volume      Real = `FX_VOL_PADRAO_FAT` com `NF_STATUS` em `M.STATUS_NF_REAL` pela rota do CLIENTE
              (`CD_ROTA_Clien`), como os macros (decisão da Karen de 27/11/2026), com as EV* na rota oculta
              "{GC}-EV" da gerência comercial e só as vendas com rota da meta; Meta = `META_VOLUME` da rota da
              meta (sem ela, soma de `META_NEG`; sem nenhuma e com Real, meta 0 e tendência = Real, R-VOL-13);
              Neg Restante e caso por `modelo.meta_e_restante` (DIRETO/CURVA/SEM_CURVA/SEM_META_ROTA), curva
              pela rota da meta; tendência = `modelo.tendencia`; meta do dia = `META_RECUPERAVEL_ROTA` pela
              rota da meta com `DATA_MOVIMENTO` = hoje. No fechamento, sem Neg Restante, meta do dia e
              tendência, como os macros (R-MES-08).
  cobertura   clientes distintos com `FX_COBERTURA_REALIZADO` > 0 na rota da venda, sem NF cancelada
              (R-FNT-13), EV* na rota oculta; Meta = `META_COBERTURA` pelo MAIOR valor por rota (R-COB-12);
              rota sem LINHA de meta = indisponível (null), linha com meta 0 = meta 0 com o Real (R-INC-04).
  faturamento `FX_VL_FATURAMENTO_REALIZADO` e meta `META_B2B_FAT`, com a mesma regra da cobertura. Pode vir
              NEGATIVO (devolução): a validação só avisa, nunca reprova.

B2B não é agrupador de produto: o pedido feito pelo B2B vem em `ORIGEM_Pedido` eq 'B2B' (valores vistos em
27/11/2026: B2B, Coke ToGo, Infocom, Cokenet, EDI, Pedido Basis) e as metas vêm por ROTA em `META_B2B`
(clientes) e `META_B2B_FAT` (R$) — um único valor por rota nas 243 rotas conferidas. As duas consultas do B2B
NÃO levam agrupador no groupby: com agrupador a mesma venda se repete nos ~750 agrupadores sobrepostos e o
faturamento seria somado muitas vezes. Sem a coluna `ORIGEM_Pedido` no `$metadata`, os dois itens de B2B ficam
`null` em todas as rotas, com aviso no log (nunca outra conta no lugar).

`DATA_MOVIMENTO` só no `$filter`, nunca no groupby (por dia são ~25 mil linhas e ~150 s por medida). As metas
vêm em consulta separada das vendas (R-QLD-16).

Falha: as consultas rodam em threads DAEMON (nunca ThreadPoolExecutor, que segura o fim do processo) junto com
as do mês, com limite próprio (`M.CADERNO_ITENS_LIMITE_S`). Falha, estouro de tempo, valor negativo (fora o
faturamento) ou não finito = a chave fica FORA do payload, com aviso no log, a rodada segue e NENHUMA chave
existente muda — inclusive a `PRE_VENDA` e a `MES_ANT_CHEIO`, que nesse caso continuam com as posições de
sempre (os itens novos vão no FIM das tabelas de índice delas por `acrescentar`).
"""
from __future__ import annotations

import heapq
import itertools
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
from .mes_anterior import _linhas, _paralelo, corte_mes_anterior
from .texto import inteiro, limpar, numero
from .tipos import Calendario, VolumeRota

log = logging.getLogger(__name__)

# Quantas consultas DOS ITENS rodam ao mesmo tempo. O gerador já mantém muitas em voo (as do mês, as do mês
# anterior e as do Caderno); em 27/11/2026, com as minhas todas de uma vez, a consulta de metas do gerador levou
# HTTP 500 depois de ~150 s. Com este limite a pressão extra sobre a view fica pequena e a rodada segue.
SIMULTANEAS = 3
# Em que ordem as consultas dos itens ganham uma das `SIMULTANEAS` vagas (16/12/2026): primeiro o NÚCLEO (as
# consultas do mês, sem as quais a chave inteira sai), depois o Real do mês dos itens de REAL_ITEM_CADERNO (o card
# do item no painel), depois a pré-venda e, por último, o mês anterior inteiro. Antes, a vaga ia para quem chegasse
# primeiro na ordem do dicionário, e as consultas do mês anterior inteiro passavam na frente do B2B e das metas
# do B2B: na rodada completa de 16/12/2026 10:33 BRT, com o Datasphere lento, as 16 consultas dos itens levaram
# 85 s em fila de 3, uma consulta do NÚCLEO não terminou no prazo e a CADERNO_ITENS saiu inteira (ARTD KO de
# volume, ARTD 3 SKUS e os outros itens dos incentivos sumiram do painel).
PRIORIDADE = (("real|", 1), ("pre_", 2), ("cheio_", 3))


def prioridade(nome: str) -> int:
    """0 = núcleo; os prefixos de `PRIORIDADE` são as acessórias, na ordem em que entram na fila."""
    return next((p for pre, p in PRIORIDADE if nome.startswith(pre)), 0)


# segundos ANTES do limite da carga em que as consultas acessórias que ainda rodam são dadas como falha (o resto
# da chave precisa desse tempo para ser montado e o `resultado()` ainda o encontrar pronto)
FOLGA_S = 5.0

CM = M.ColMeta
VOL = M.INDICADORES_CADERNO_ITENS_VOL      # itens de volume, na ordem do payload
COB = M.INDICADORES_CADERNO_ITENS_COB      # itens de cobertura, COM o B2B no índice 2 (posição publicada)
FAT = M.INDICADORES_CADERNO_ITENS_FAT      # B2B
COB_AG = list(M.ITENS_CADERNO_COB)         # os de cobertura que têm agrupador (sem o B2B), p/ PRE_VENDA/MES_ANT_CHEIO
B2B = M.ITEM_CADERNO_B2B
CHAVE = M.CHAVE_CADERNO_ITENS
# itens de cobertura cujo Real/online NÃO é "comprou o agrupador da meta" (gerador/real_itens.py): o
# agrupador deles sai das consultas de VENDA e o Real vem de uma consulta própria, por item.
REGRAS_REAL = real_itens.itens(COB)


# ------------------------------------------------------------------ consultas (mês de referência)
def consulta_vol_real(cons: Consulta, anomes: str, gcs: list[str], rota: str | None) -> list[dict]:
    """Vol Real por rota do cliente x agrupador x NF_STATUS, com os filtros do Vol Real do gerador. A gerência
    comercial e a rota da meta vêm junto (rota oculta das EV*, só as vendas com rota da meta)."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.ROTA, CM.AGRUPADOR, CM.NF_STATUS, CM.VOL_MES],
                          [CM.GC_COMERCIAL, CM.META_ROTA])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_CADERNO_ITENS_VOL),
               M.FILTRO_PEDIDOS_ONLINE, eq(CM.ROTA, rota) if rota else None)
    return _linhas(cons, sel, filtro, gcs, rota)


def consulta_metas(cons: Consulta, anomes: str, rota: str | None, medida: str,
                   agrupadores: list[str]) -> list[dict]:
    """A meta de uma medida por rota da meta x agrupador (consulta separada das vendas, R-QLD-16).

    **Uma medida por consulta, 3 colunas**, como `fontes.carregar_metas_incentivo`, e NUNCA a forma de 5 colunas da
    consulta de metas de sempre (`META_COBERTURA` + `META_VOLUME` + `META_NEG`): em 27/11/2026, com uma consulta
    minha dessa forma rodando ao lado, a do gerador levou **HTTP 500 depois de ~150 s** e derrubou a rodada. É a
    mesma armadilha que fez a meta do incentivo virar consulta à parte em 20/10/2026.
    """
    sel = fontes._colunas(cons, M.OBJ_META, [CM.META_ROTA, CM.META_AGRUPADOR, medida])
    return cons.linhas(M.OBJ_META, sel, e(eq(CM.META_ANOMES, anomes), ou(CM.META_AGRUPADOR, agrupadores),
                                          eq(CM.META_ROTA, rota) if rota else None))


def consulta_neg(cons: Consulta, anomes: str, gcs: list[str], rota: str | None, col_rota: str,
                 filtro_extra: str | None = None) -> list[dict]:
    """META_NEG do mês (ou da parte restante, com `filtro_extra`) por rota x agrupador dos itens de volume."""
    sel = fontes._colunas(cons, M.OBJ_META, [col_rota, CM.AGRUPADOR, CM.META_NEG])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_CADERNO_ITENS_VOL), filtro_extra,
               eq(col_rota, rota) if rota else None)
    return _linhas(cons, sel, filtro, gcs, rota)


def consulta_meta_dia(cons: Consulta, anomes: str, gcs: list[str], rota: str | None, hoje: date) -> list[dict]:
    """META_RECUPERAVEL_ROTA de hoje por rota da META x agrupador (a data só no $filter), como o gerador."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.META_ROTA, CM.AGRUPADOR, CM.META_RECUPERAVEL])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_CADERNO_ITENS_VOL),
               fontes.filtro_hoje(cons, hoje), eq(CM.META_ROTA, rota) if rota else None)
    return _linhas(cons, sel, filtro, gcs, rota)


def consulta_cobertura(cons: Consulta, anomes: str, gcs: list[str], rota: str | None) -> list[dict]:
    """Cobertura do mês por rota x cliente x agrupador dos itens de cobertura (como `fontes.carregar_vendas`:
    FILTRO_PEDIDOS_ONLINE e FILTRO_SEM_NF_CANCELADA). Por cliente porque o Real é de clientes DISTINTOS e a rota
    oculta das EV* precisa dos PVs."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.COB_MES], [CM.GC_COMERCIAL])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_VENDA_CADERNO_ITENS_COB),
               M.FILTRO_PEDIDOS_ONLINE, M.FILTRO_SEM_NF_CANCELADA, eq(CM.ROTA, rota) if rota else None)
    return _linhas(cons, sel, filtro, gcs, rota)


def consulta_b2b(cons: Consulta, anomes: str, gcs: list[str], rota: str | None) -> list[dict]:
    """Cobertura e faturamento do B2B por rota x cliente, SEM agrupador no groupby e com
    `ORIGEM_Pedido` eq 'B2B' só no $filter (uma consulta serve os dois itens)."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.ROTA, CM.CLIENTE, CM.COB_MES, CM.FATURAMENTO], [CM.GC_COMERCIAL])
    filtro = e(eq(CM.ANOMES, anomes), eq(CM.ORIGEM_PEDIDO, M.VALOR_ORIGEM_B2B), M.FILTRO_PEDIDOS_ONLINE,
               M.FILTRO_SEM_NF_CANCELADA, eq(CM.ROTA, rota) if rota else None)
    return _linhas(cons, sel, filtro, gcs, rota)


def consulta_metas_b2b(cons: Consulta, anomes: str, rota: str | None) -> list[dict]:
    """META_B2B (clientes) e META_B2B_FAT (R$) por rota da meta: medidas de ROTA, sem agrupador."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.META_ROTA, CM.META_B2B, CM.META_B2B_FAT])
    return cons.linhas(M.OBJ_META, sel, e(eq(CM.META_ANOMES, anomes), eq(CM.META_ROTA, rota) if rota else None))


# ------------------------------------------------------------------ agregações (puras)
def _limitado(tarefas: dict[str, Callable[[], object]], n: int = SIMULTANEAS,
              prio: Callable[[str], int] = prioridade,
              prazo: float | None = None) -> dict[str, Callable[[], object]]:
    """As mesmas tarefas, cada uma atrás de uma fila de `n` vagas: continuam em threads daemon (nenhuma segura o
    fim do processo), mas no máximo `n` consultas dos itens ficam em voo ao mesmo tempo, e a vaga que abre vai
    para a tarefa de MENOR `prio(nome)` que espera (empate: a ordem do dicionário). O dicionário devolvido já
    vem nessa ordem, para as threads também nascerem nela. Com `prazo` (instante de `time.monotonic()`), a
    tarefa que só ganha a vaga depois dele nem consulta: volta como `TempoEsgotado` (o resultado dela já seria
    descartado por `caderno._tolerante`, e a consulta só pesaria no Datasphere)."""
    livres = [n]
    fila: list[tuple[int, int]] = []
    cond = threading.Condition()
    ordem = itertools.count()

    def com_vaga(fn, chave):
        def roda():
            with cond:
                heapq.heappush(fila, chave)
                while not (livres[0] > 0 and fila[0] == chave):
                    cond.wait()
                heapq.heappop(fila)
                if prazo is not None and time.monotonic() >= prazo:
                    cond.notify_all()
                    raise caderno.TempoEsgotado("a vaga na fila só abriu depois do prazo da carga")
                livres[0] -= 1
                cond.notify_all()
            try:
                return fn()
            finally:
                with cond:
                    livres[0] += 1
                    cond.notify_all()
        return roda

    nomes = sorted(tarefas, key=lambda nome: prio(nome))
    return {nome: com_vaga(tarefas[nome], (prio(nome), next(ordem))) for nome in nomes}


def _por_rota_item(linhas: list[dict], col_rota: str, medida: str, ind: Callable[[object], str | None]) -> dict:
    """{rota: {item: soma da medida}} (como `fontes._por_rota`, com o índice dos itens)."""
    out: dict = defaultdict(dict)
    for l in linhas:
        r, k = fontes._rota(l.get(col_rota)), ind(l.get(CM.AGRUPADOR))
        if r and k and l.get(medida) not in (None, ""):
            out[r][k] = out[r].get(k, 0.0) + numero(l.get(medida))
    return dict(out)


def metas_por_rota(linhas: list[dict]) -> tuple[dict, dict, dict]:
    """({rota: {item: META_VOLUME}}, {rota: {item: META_COBERTURA}}, {rota: {item: soma de META_NEG}}).

    META_VOLUME e META_COBERTURA pelo MAIOR valor da rota (o servidor não soma: vem uma linha por valor), como
    `fontes.carregar_metas`; META_NEG somada quando vier (as consultas de meta dos itens não a pedem: a curva vem
    do lado das vendas, `consulta_neg`, como nos macros).
    """
    vol: dict = defaultdict(dict)
    cob: dict = defaultdict(dict)
    neg: dict = defaultdict(dict)
    for l in linhas:
        r = fontes._rota(l.get(CM.META_ROTA))
        if not r:
            continue
        ag = l.get(CM.META_AGRUPADOR)
        k_vol, k_cob = M.item_caderno_volume(ag), M.item_caderno_cobertura(ag)
        if k_vol:
            if l.get(CM.META_VOLUME) not in (None, ""):
                vol[r][k_vol] = max(vol[r].get(k_vol, 0.0), numero(l.get(CM.META_VOLUME)))
            if l.get(CM.META_NEG) not in (None, ""):
                neg[r][k_vol] = neg[r].get(k_vol, 0.0) + numero(l.get(CM.META_NEG))
        if k_cob and l.get(CM.META_COBERTURA) not in (None, ""):
            cob[r][k_cob] = max(cob[r].get(k_cob, 0.0), numero(l.get(CM.META_COBERTURA)))
    return dict(vol), dict(cob), dict(neg)


def b2b_por_rota(linhas: list[dict]) -> tuple[dict, dict, dict, dict]:
    """({rota: PVs cobertos}, {gerência: PVs} das EV*, {rota: faturamento}, {gerência: faturamento} das EV*).

    Cobertura = cliente com `FX_COBERTURA_REALIZADO` > 0 (clientes distintos), na rota da venda; faturamento =
    soma de `FX_VL_FATURAMENTO_REALIZADO`, que pode ser negativo (devolução).
    """
    cob: dict = defaultdict(set)
    cob_ev: dict = defaultdict(set)
    fat: dict = defaultdict(float)
    fat_ev: dict = defaultdict(float)
    for l in linhas:
        r, pv = fontes._rota(l.get(CM.ROTA)), inteiro(l.get(CM.CLIENTE))
        if not r:
            continue
        gc = fontes._sigla_gc(l.get(CM.GC_COMERCIAL)) if M.rota_eventual(r) else None
        v = numero(l.get(CM.FATURAMENTO))
        fat[r] += v
        if gc:
            fat_ev[gc] += v
        if pv is not None and numero(l.get(CM.COB_MES)) > 0:
            cob[r].add(pv)
            if gc:
                cob_ev[gc].add(pv)
    return dict(cob), dict(cob_ev), dict(fat), dict(fat_ev)


def metas_b2b_por_rota(linhas: list[dict]) -> tuple[dict, dict]:
    """({rota: META_B2B}, {rota: META_B2B_FAT}), o maior valor por rota (o servidor não soma)."""
    cob: dict = {}
    fat: dict = {}
    for l in linhas:
        r = fontes._rota(l.get(CM.META_ROTA))
        if not r:
            continue
        for coluna, destino in ((CM.META_B2B, cob), (CM.META_B2B_FAT, fat)):
            if l.get(coluna) not in (None, ""):
                destino[r] = max(destino.get(r, 0.0), numero(l.get(coluna)))
    return cob, fat


# ------------------------------------------------------------------ carga junto com as consultas do mês
@dataclass
class Dados:
    """O que as consultas dos itens trouxeram (fontes.carregar -> payload.montar_payload)."""
    vol: dict = field(default_factory=dict)        # rota (do cliente) -> item -> Vol Real
    vol_ev: dict = field(default_factory=dict)     # gerência comercial -> item -> Vol Real das rotas EV*
    meta_vol: dict = field(default_factory=dict)   # rota da meta -> item -> META_VOLUME
    meta_cob: dict = field(default_factory=dict)   # rota da meta -> item -> META_COBERTURA
    neg_cli: dict = field(default_factory=dict)    # rota da meta -> item -> soma de META_NEG (conferência)
    neg_mes: dict = field(default_factory=dict)    # rota da curva -> item -> META_NEG do mês
    neg_rest: dict = field(default_factory=dict)   # rota da curva -> item -> META_NEG restante
    meta_dia: dict | None = None                   # rota da meta -> item -> META_RECUPERAVEL_ROTA de hoje
    cob: dict = field(default_factory=dict)        # rota da venda -> item -> PVs cobertos
    cob_ev: dict = field(default_factory=dict)     # gerência comercial -> item -> PVs das rotas EV*
    segmentos: dict = field(default_factory=dict)  # pv -> segmento na venda (compatibilidade com filtra_cob)
    b2b_cob: dict = field(default_factory=dict)    # rota -> PVs que compraram pelo B2B
    b2b_cob_ev: dict = field(default_factory=dict)
    b2b_fat: dict = field(default_factory=dict)    # rota -> faturamento B2B (R$)
    b2b_fat_ev: dict = field(default_factory=dict)
    meta_b2b: dict = field(default_factory=dict)   # rota -> META_B2B
    meta_b2b_fat: dict = field(default_factory=dict)
    com_b2b: bool = True                           # False = coluna ORIGEM_Pedido/metas ausentes: B2B fica null
    fonte_neg: str = fontes.ROTA_META               # coluna da curva de META_NEG (como carregar_curva_neg)
    # pré-venda e mês anterior inteiro dos itens (o FIM das tabelas de índice de PRE_VENDA e MES_ANT_CHEIO)
    pre: caderno.Bloco = field(default_factory=caderno.Bloco)
    cheio: caderno.Bloco = field(default_factory=caderno.Bloco)
    # itens com regra própria de Real (REAL_ITEM_CADERNO) cuja consulta falhou: ficam `null`, nunca com a
    # conta pelo agrupador da planilha no lugar (um conjunto por bloco: mês, pré-venda, mês anterior inteiro)
    sem_real: set = field(default_factory=set)
    pre_sem_real: set = field(default_factory=set)
    cheio_sem_real: set = field(default_factory=set)
    erro: str | None = None                        # a chave inteira fica fora do payload


class Carga:
    """As consultas dos itens numa thread daemon; `resultado()` espera até o limite contado do início."""

    def __init__(self, cons: Consulta, cal: Calendario, dia_pre: caderno.DiaPreVenda, mes_ant: date,
                 gcs: list[str], rota: str | None, limite_s: float | None = None):
        caderno._exige_dia_pre(dia_pre)
        self.cal, self.dia_pre, self.mes_ant = cal, dia_pre, mes_ant
        self.limite_s = M.CADERNO_ITENS_LIMITE_S if limite_s is None else limite_s
        self.inicio = time.monotonic()
        self.fim: float | None = None
        self._res: Dados | None = None
        self._erro: BaseException | None = None
        self._thread = threading.Thread(target=self._roda, args=(cons, gcs, rota), daemon=True,
                                        name="caderno-itens")
        self._thread.start()

    def _roda(self, cons, gcs, rota):
        try:
            self._res = self._carregar(cons, gcs, rota)
        except BaseException as erro:  # noqa: BLE001
            self._erro = erro
        finally:
            self.fim = time.monotonic()

    def _carregar(self, cons: Consulta, gcs: list[str], rota: str | None) -> Dados:
        cal, hoje, anomes = self.cal, self.cal.hoje, self.cal.anomes
        ant = self.mes_ant.strftime("%Y%m")
        colunas = set(cons.colunas(M.OBJ_META))
        com_b2b = all(c in colunas for c in (CM.ORIGEM_PEDIDO, CM.FATURAMENTO, CM.META_B2B, CM.META_B2B_FAT))
        if not com_b2b:
            log.warning("%s: colunas do B2B ausentes no $metadata de %s (%s): os itens de B2B ficam null.",
                        CHAVE, M.OBJ_META,
                        ", ".join(c for c in (CM.ORIGEM_PEDIDO, CM.FATURAMENTO, CM.META_B2B, CM.META_B2B_FAT)
                                  if c not in colunas))
        com_dia = not cal.fechamento and CM.META_RECUPERAVEL in colunas

        tarefas: dict[str, Callable[[], object]] = {
            "vol": lambda: consulta_vol_real(cons, anomes, gcs, rota),
            "metas_vol": lambda: consulta_metas(cons, anomes, rota, CM.META_VOLUME,
                                               M.AGRUPADORES_CADERNO_ITENS_VOL),
            "metas_cob": lambda: consulta_metas(cons, anomes, rota, CM.META_COBERTURA,
                                                M.AGRUPADORES_CADERNO_ITENS_COB),
            "cob": lambda: consulta_cobertura(cons, anomes, gcs, rota),
            "neg_mes": lambda: consulta_neg(cons, anomes, gcs, rota, CM.META_ROTA),
            # pré-venda e mês anterior inteiro dos itens: a MESMA forma das consultas do caderno.py, só com a
            # lista de agrupadores dos itens (consultas próprias, para as de lá não mudarem)
            "cheio_vol": lambda: caderno.consulta_volume(cons, ant, gcs, CM.ROTA, None, rota,
                                                         M.AGRUPADORES_CADERNO_ITENS_VOL),
            "cheio_cob": lambda: caderno.consulta_cobertura(cons, ant, gcs, None, rota,
                                                            M.AGRUPADORES_VENDA_CADERNO_ITENS_COB),
        }
        if not cal.fechamento:
            tarefas["neg_rest"] = lambda: consulta_neg(cons, anomes, gcs, rota, CM.META_ROTA,
                                                       fontes.filtro_restante(cons, hoje))
        if com_dia:
            tarefas["meta_dia"] = lambda: consulta_meta_dia(cons, anomes, gcs, rota, hoje)
        if com_b2b:
            tarefas["b2b"] = lambda: consulta_b2b(cons, anomes, gcs, rota)
            tarefas["metas_b2b"] = lambda: consulta_metas_b2b(cons, anomes, rota)
        # a pré-venda dos itens é do MESMO dia da do caderno.py (o último dia com faturamento antes de hoje):
        # as duas cargas compartilham o `DiaPreVenda`, então a busca da data é uma consulta só na rodada. O
        # ANOMES_REF vem dele, porque a data pode cair no mês anterior ao de referência.
        def pre(consultar):
            dia, am = self.dia_pre.exigir()
            return consultar(dia, am)

        tarefas["pre_vol"] = lambda: pre(lambda dia, am: caderno.consulta_volume(
            cons, am, gcs, CM.META_ROTA, dia, rota, M.AGRUPADORES_CADERNO_ITENS_VOL))
        tarefas["pre_cob"] = lambda: pre(lambda dia, am: caderno.consulta_cobertura(
            cons, am, gcs, dia, rota, M.AGRUPADORES_VENDA_CADERNO_ITENS_COB))
        # os itens com regra própria de Real (REAL_ITEM_CADERNO): uma consulta por item em cada um dos três
        # blocos (mês, pré-venda e mês anterior inteiro), com a MESMA regra de rota, EV* e filtros de cada um
        for k, regra in REGRAS_REAL.items():
            tarefas[f"real|{k}"] = (lambda regra=regra: real_itens.do_mes(cons, anomes, gcs, rota, regra))
            tarefas[f"cheio_real|{k}"] = (lambda regra=regra: real_itens.do_mes(cons, ant, gcs, rota, regra))
            tarefas[f"pre_real|{k}"] = (lambda regra=regra: pre(
                lambda dia, am: real_itens.do_mes(cons, am, gcs, rota, regra, dia)))
        # como o caderno.py: cada tarefa guarda o próprio erro. Uma falha nas consultas do MÊS tira a chave
        # inteira; uma falha só na pré-venda ou no mês anterior inteiro tira apenas o FIM das tabelas de índice
        # daquela chave (os três blocos são independentes).
        # PRAZO (15/12/2026): o limite da carga vale para o ESSENCIAL. Uma consulta acessória (pré-venda, mês
        # anterior inteiro ou o Real de um item de REAL_ITEM_CADERNO) que não terminou até `FOLGA_S` antes do
        # limite volta como falha daquela tarefa (o item fica null / o fim daquela tabela de índice fica fora,
        # com aviso) e a CADERNO_ITENS sai com o resto. Antes, uma consulta acessória atrasada tirava a chave
        # inteira: foi o que aconteceu depois das 3 consultas do ARTD 3 SKUS (52 s -> mais de 90 s) e os cards
        # dos incentivos das segmentadas sumiram do painel. Só o atraso do NÚCLEO (o mês) ainda tira a chave.
        prazo = self.inicio + max(0.0, self.limite_s - FOLGA_S)
        bruto = caderno._tolerante(_limitado(tarefas, prazo=prazo), prazo)
        nucleo = [n for n in bruto if prioridade(n) == 0]
        atrasadas = [n for n in bruto if isinstance(bruto[n][1], caderno.TempoEsgotado)]
        if atrasadas:
            log.warning("%s: consultas que não terminaram no prazo (%.0f s do início): %s.", CHAVE,
                        self.limite_s - FOLGA_S, ", ".join(atrasadas))
        nucleo_atrasado = [n for n in nucleo if n in atrasadas]
        if nucleo_atrasado:
            raise caderno.TempoEsgotado("consultas do mês que não terminaram no prazo: "
                                        + ", ".join(nucleo_atrasado))
        for n in nucleo:
            if bruto[n][1] is not None:
                raise bruto[n][1]
        r = {n: v for n, (v, _) in bruto.items()}

        d = Dados(com_b2b=com_b2b)
        d.vol, d.vol_ev = caderno.real_por_rota(r["vol"], CM.ROTA, M.item_caderno_volume, VOL)
        # as duas consultas de meta juntas: cada linha traz uma medida só, e metas_por_rota lê o que existir
        d.meta_vol, d.meta_cob, d.neg_cli = metas_por_rota(r["metas_vol"] + r["metas_cob"])
        d.cob, d.cob_ev, d.segmentos = caderno.cobertos_por_rota(r["cob"], M.item_caderno_cobertura)
        d.sem_real = _junta_real(bruto, "real", d.cob, d.cob_ev)
        d.neg_mes = _por_rota_item(r["neg_mes"], CM.META_ROTA, CM.META_NEG, M.item_caderno_volume)
        d.neg_rest = _por_rota_item(r.get("neg_rest") or [], CM.META_ROTA, CM.META_NEG, M.item_caderno_volume)
        if not any(v for ks in d.neg_mes.values() for v in ks.values()):
            # a curva pela rota da meta veio sem rota: vale a do cliente, sempre escalonada (carregar_curva_neg)
            log.warning("%s: META_NEG dos itens por %s veio sem rota: usando a rota do cliente (%s).", CHAVE,
                        CM.META_ROTA, CM.ROTA)
            d.fonte_neg = fontes.ROTA_CLIENTE
            d.neg_mes = _por_rota_item(consulta_neg(cons, anomes, gcs, rota, CM.ROTA), CM.ROTA, CM.META_NEG,
                                       M.item_caderno_volume)
            d.neg_rest = ({} if cal.fechamento else
                          _por_rota_item(consulta_neg(cons, anomes, gcs, rota, CM.ROTA,
                                                      fontes.filtro_restante(cons, hoje)),
                                         CM.ROTA, CM.META_NEG, M.item_caderno_volume))
        if com_dia:
            d.meta_dia = _por_rota_item(r["meta_dia"], CM.META_ROTA, CM.META_RECUPERAVEL, M.item_caderno_volume)
        if com_b2b:
            d.b2b_cob, d.b2b_cob_ev, d.b2b_fat, d.b2b_fat_ev = b2b_por_rota(r["b2b"])
            d.meta_b2b, d.meta_b2b_fat = metas_b2b_por_rota(r["metas_b2b"])
        d.cheio, d.cheio_sem_real = _bloco(bruto, "cheio")
        d.pre, d.pre_sem_real = _bloco(bruto, "pre")
        return d

    @property
    def segundos(self) -> float:
        """Duração das consultas (até agora, se ainda rodam)."""
        return (self.fim or time.monotonic()) - self.inicio

    def resultado(self) -> tuple[Dados | None, list[str]]:
        """(dados, avisos). Passou do limite ou a thread quebrou: (None, [aviso]) e a chave fica fora (a thread
        segue sozinha e morre com o processo)."""
        self._thread.join(max(0.0, self.inicio + self.limite_s - time.monotonic()))
        if self._thread.is_alive() or isinstance(self._erro, caderno.TempoEsgotado):
            # o NÚCLEO (as consultas do mês) não terminou no prazo; as acessórias atrasadas não chegam aqui
            quais = f"; {self._erro}" if self._erro is not None else ""
            return None, [f"{CHAVE} fora do payload: as consultas dos itens da planilha passaram de "
                          f"{self.limite_s:.0f} s (a rodada segue sem ela{quais})"]
        if self._erro is not None:
            return None, [f"{CHAVE} fora do payload: a carga dos itens da planilha falhou "
                          f"({type(self._erro).__name__}: {self._erro})"]
        return self._res, []


def _junta_real(bruto: dict, prefixo: str, cob: dict, cob_ev: dict) -> set[str]:
    """Põe em `cob`/`cob_ev` os PVs dos itens com regra própria de Real e devolve os que FALHARAM.

    O agrupador desses itens não está na consulta genérica, então um item que falhou aqui não tem como cair na
    regra antiga: ele fica `null` em todas as rotas (`_cobertura`), com aviso no log, e a chave segue inteira.
    """
    sem: set[str] = set()
    for k, regra in REGRAS_REAL.items():
        linhas, erro = bruto[f"{prefixo}|{k}"]
        if erro is not None:
            sem.add(k)
            log.warning("%s: o Real de %s por %s eq '%s' (>= %d SKUs) falhou (%s: %s): o item fica null "
                        "(nunca a conta pelo agrupador da planilha no lugar).", CHAVE,
                        M.rotulo_item_caderno(k), regra.coluna, regra.agrupador, regra.skus,
                        type(erro).__name__, erro)
            continue
        real_itens.juntar(cob, cob_ev, k, *real_itens.pvs_por_rota(linhas, regra, CM.COB_MES))
    return sem


def _bloco(bruto: dict, prefixo: str) -> tuple[caderno.Bloco, set[str]]:
    """(bloco da pré-venda ou do mês anterior inteiro dos itens, itens sem Real), com o índice próprio deles.
    Com erro em uma das duas consultas, só o FIM da tabela de índice daquela chave fica fora (a CADERNO_ITENS
    continua)."""
    lv, erro_v = bruto[f"{prefixo}_vol"]
    lc, erro_c = bruto[f"{prefixo}_cob"]
    erro = erro_v or erro_c
    if isinstance(erro, caderno.SemNotaRecente):
        return caderno.Bloco(erro=str(erro)), set()
    if erro is not None:
        qual = "volume" if erro_v is not None else "cobertura"
        return caderno.Bloco(erro=f"consulta de {qual} dos itens falhou ({type(erro).__name__}: {erro})"), set()
    vol, vol_ev = caderno.real_por_rota(lv, CM.META_ROTA if prefixo == "pre" else CM.ROTA,
                                        M.item_caderno_volume, VOL)
    cob, cob_ev, segs = caderno.cobertos_por_rota(lc, M.item_caderno_cobertura)
    sem = _junta_real(bruto, f"{prefixo}_real", cob, cob_ev)
    return caderno.Bloco(vol, vol_ev, cob, cob_ev, segs), sem


def iniciar(cons: Consulta, cal: Calendario, linhas_cal: list[dict], gcs: list[str], rota: str | None = None,
            limite_s: float | None = None, dia_pre: caderno.DiaPreVenda | None = None) -> Carga:
    """Dispara as consultas dos itens da planilha. A data da pré-venda é a do caderno.py — o último dia com
    faturamento antes de hoje, achado na fonte (nunca o relógio) —, e `dia_pre` é o MESMO objeto das duas cargas,
    para a busca ser uma consulta só."""
    c = corte_mes_anterior(cal, linhas_cal)
    log.info("%s: %d itens de volume, %d de cobertura e %d de faturamento em %s.", CHAVE, len(VOL), len(COB),
             len(FAT), cal.mes_label)
    return Carga(cons, cal, dia_pre or caderno.DiaPreVenda(cons, cal, gcs, rota), c.anterior, gcs, rota, limite_s)


# ------------------------------------------------------------------ a chave do payload
def _volume_da_rota(d: Dados, cal: Calendario, r: str, item: str, dias_restantes: int) -> list | None:
    """[meta, real, negRestante, metaDia, tendencia] de uma rota x item, ou None (a rota não tem o item).

    As mesmas contas dos macros (fontes.carregar + modelo.indicador_volume), sem fórmula nova.
    """
    real = d.vol.get(r, {}).get(item)
    nm = d.neg_mes.get(r, {}).get(item)
    meta, rest, caso = modelo.meta_e_restante(d.meta_vol.get(r, {}).get(item), nm,
                                              d.neg_rest.get(r, {}).get(item, 0.0), dias_restantes,
                                              cal.total_dias_uteis, direto=d.fonte_neg == fontes.ROTA_META)
    if meta is None and real is None:
        return None
    if meta is None and modelo._r1(real or 0.0):
        meta, rest = 0.0, 0.0           # Real sem META_VOLUME nem META_NEG: meta 0 e tendência = Real (R-VOL-13)
    elif meta is None:
        return None
    v = VolumeRota(meta=meta, real=real or 0.0, neg_restante=None if cal.fechamento else rest,
                   meta_dia_hoje=None if d.meta_dia is None else d.meta_dia.get(r, {}).get(item, 0.0))
    if cal.fechamento:
        return [modelo._r1(v.meta), modelo._r1(v.real), None, None, None]
    return [modelo._r1(v.meta), modelo._r1(v.real), modelo._r1(v.neg_restante or 0.0),
            modelo._r1_ou_none(v.meta_dia_hoje), modelo._r1(modelo.tendencia(v))]


def _volume_eventual(cal: Calendario, real: float | None) -> list | None:
    """Rota oculta das EV*: meta 0, sem Neg Restante (tendência = Real) e meta do dia 0, como os macros."""
    if real is None:
        return None
    if cal.fechamento:
        return [0, modelo._r1(real), None, None, None]
    return [0, modelo._r1(real), 0.0, 0.0, modelo._r1(real)]


def _cobertura(meta: float | None, real: int, eventual: bool) -> list | None:
    """[meta, real] de uma rota x item de cobertura; None = indisponível (rota sem LINHA de meta, R-INC-04).
    Rota oculta das EV*: meta 0 com o Real, e indisponível sem cliente coberto (modelo.cobertura_eventuais)."""
    if eventual:
        return [0, real] if real else None
    if meta is None:
        return None
    return [modelo._num(meta), real]


def _faturamento(meta: float | None, real: float, eventual: bool) -> list | None:
    """[meta, real] do faturamento (R$, 2 casas); mesma regra da cobertura. O Real pode ser negativo."""
    if eventual:
        return [0, round(real, 2)] if round(real, 2) else None
    if meta is None:
        return None
    return [round(meta, 2), round(real, 2)]


def _vals(d: Dados, cal: Calendario, r: str, gc_ev: str | None, dias_restantes: int,
          filtra_cob: Callable[[str, dict, dict], dict]) -> tuple[list, list, list]:
    """(v, c, f) de uma rota."""
    if gc_ev:
        v = [_volume_eventual(cal, d.vol_ev.get(gc_ev, {}).get(k)) for k in VOL]
        cru = d.cob_ev.get(gc_ev, {})
    else:
        v = [_volume_da_rota(d, cal, r, k, dias_restantes) for k in VOL]
        cru = d.cob.get(r, {})
    cob = filtra_cob(r, cru, d.segmentos)
    # O B2B tem conta própria e NÃO é o último da cobertura: ele é o índice 2 de IND_COB no payload publicado, e
    # os itens que entraram depois (ARTD 3 SKUS, SKYY) vêm atrás dele. Por isso `c` é montado na ordem de COB,
    # com o B2B despachado pelo nome — nunca "os com agrupador e o B2B no fim".
    if not d.com_b2b:
        b2b_cob, f = None, [None for _ in FAT]
    else:
        pvs = d.b2b_cob_ev.get(gc_ev, set()) if gc_ev else d.b2b_cob.get(r, set())
        fat = d.b2b_fat_ev.get(gc_ev, 0.0) if gc_ev else d.b2b_fat.get(r, 0.0)
        b2b_cob = _cobertura(d.meta_b2b.get(r), len(pvs), bool(gc_ev))
        f = [_faturamento(d.meta_b2b_fat.get(r), fat, bool(gc_ev))]
    # item com regra própria de Real cuja consulta falhou: `null`, nunca a conta pelo agrupador da planilha
    c = [None if k in d.sem_real else
         b2b_cob if k == B2B else _cobertura(d.meta_cob.get(r, {}).get(k), len(cob.get(k, ())), bool(gc_ev))
         for k in COB]
    return v, c, f


def disponiveis(chave: dict | None) -> dict[str, set[str]]:
    """{rota: itens com valor na chave} — é o que decide o `null` do FIM da PRE_VENDA e da MES_ANT_CHEIO
    (a mesma ideia do `unavailable` do payload: o item existe naquela rota)."""
    out: dict[str, set[str]] = {}
    for r, vals in ((chave or {}).get("ROTAS") or {}).items():
        ks = {k for k, x in zip(VOL, vals.get("v") or []) if x is not None}
        ks |= {k for k, x in zip(COB, vals.get("c") or []) if x is not None}   # COB, não COB_AG: o B2B está no meio
        out[r] = ks
    return out


# Posições de cada par que PODEM ser negativas. A **meta do dia** é assinada de propósito: metaDia <= 0 é
# "Meta batida!" no front (R-UI-11), e no payload real de 27/11/2026 ela é negativa em 239 blocos dos macros. O
# faturamento do B2B também, por devolução. Meta, Real, Neg Restante e tendência nunca são negativos.
NEGATIVO_OK = {"volume": {3}, "cobertura": set(), "faturamento": {1}}


def _confere(por_rota: dict) -> str | None:
    """Aviso (a chave fica fora) se algum valor for não finito, ou negativo onde não pode ser."""
    ruins = []
    for r, d in por_rota.items():
        for nome, ks, vals in (("volume", VOL, d["v"]), ("cobertura", COB, d["c"]), ("faturamento", FAT, d["f"])):
            for k, par in zip(ks, vals):
                for i, x in enumerate(par or ()):
                    # None dentro do par é normal: no fechamento a Neg Restante, a meta do dia e a tendência saem
                    # nulas (R-MES-08), como nos macros
                    if x is None:
                        continue
                    if (not isinstance(x, (int, float)) or isinstance(x, bool) or not math.isfinite(x)
                            or (x < 0 and i not in NEGATIVO_OK[nome])):
                        ruins.append(f"{r}/{nome}/{M.rotulo_item_caderno(k)}")
                        break
    if not ruins:
        return None
    return (f"{CHAVE} fora do payload: valor negativo ou inválido em {len(ruins)} rota x item "
            f"({', '.join(sorted(set(ruins))[:20])})")


def chave(d: Dados, cal: Calendario, rotas: list[str], eventuais: dict[str, str],
          filtra_cob: Callable[[str, dict, dict], dict]) -> tuple[dict | None, list[str]]:
    """(CADERNO_ITENS, avisos). None = a chave fica fora (valor inválido).

    `rotas` = todas as rotas do payload, na ordem dele (Neutraliza, virtuais e as ocultas das EV* inclusive);
    `eventuais` = rota oculta -> gerência; `filtra_cob(rota, {item: PVs}, {pv: segmento}) -> {item: PVs}` é o
    mesmo `_filtra_ks_tt` dos COBERTOS (nenhum item da planilha é KS TT, mas a regra é a mesma do gerador).
    """
    dias_restantes = cal.total_dias_uteis - cal.dia_ontem   # dias úteis de hoje (inclusive) ao fim do mês
    por_rota = {}
    for r in rotas:
        v, c, f = _vals(d, cal, r, eventuais.get(r), dias_restantes, filtra_cob)
        por_rota[r] = {"v": v, "c": c, "f": f}
    aviso = _confere(por_rota)
    if aviso:
        return None, [aviso]
    return {"IND_VOL": list(VOL), "IND_COB": list(COB), "IND_FAT": list(FAT),
            "AGRUPADOR": dict(M.AGRUPADORES_CADERNO_ITENS), "ROTAS": por_rota}, []


# ------------------------------------------------------------------ COBERTOS_CADERNO (compra do mês por cliente)
def cobertos_caderno(d: Dados, rotas: list[str], eventuais: dict[str, str],
                     filtra_cob: Callable[[str, dict, dict], dict]) -> dict:
    """{rota: {item: [PVs]}} — quem já comprou o item no MÊS, no molde do COBERTOS do painel.

    **Nenhuma consulta nova**: os PVs já vêm da `consulta_cobertura` e da `consulta_b2b` desta mesma carga
    (é por cliente porque o Real é de clientes DISTINTOS). A chave é o que permite ao front montar a lista
    "quem falta", as oportunidades do dia e a união Real ∪ online do "BATEU!" nos itens que não são do painel.

    Só os itens de `M.ITENS_CADERNO_COBERTOS` (pedido da Karen, 09/12/2026: as duas coberturas da Prêmia Band
    que não são do painel). Mesma regra da cobertura do mês: `FX_COBERTURA_REALIZADO` > 0, sem NF cancelada,
    pela rota da VENDA, com as EV* na rota oculta da gerência comercial. Rota sem nenhum dos itens não aparece.
    """
    itens = [k for k in M.ITENS_CADERNO_COBERTOS if k != B2B or d.com_b2b]
    out: dict[str, dict[str, list[int]]] = {}
    for r in rotas:
        gc_ev = eventuais.get(r)
        cru = d.cob_ev.get(gc_ev, {}) if gc_ev else d.cob.get(r, {})
        cob = filtra_cob(r, cru, d.segmentos)
        if B2B in itens:
            cob = {**cob, B2B: (d.b2b_cob_ev.get(gc_ev, set()) if gc_ev else d.b2b_cob.get(r, set()))}
        por_item = {k: sorted(cob[k]) for k in itens if cob.get(k)}
        if por_item:
            out[r] = por_item
    return out


# ------------------------------------------------------------------ o fim da PRE_VENDA e da MES_ANT_CHEIO
def acrescentar(pre: dict | None, cheio: dict | None, d: Dados, rotas: list[str], eventuais: dict[str, str],
                disp: dict[str, set[str]], filtra_cob: Callable[[str, dict, dict], dict]) -> list[str]:
    """Acrescenta os itens com agrupador no FIM de IND_VOL/IND_COB das duas chaves do caderno.py e, em cada
    rota, os valores no fim de `v`/`c`. As POSIÇÕES ANTIGAS NÃO MUDAM e o B2B não entra (decisão da Karen de
    27/11/2026: as duas chaves são indexadas por agrupador). Devolve os avisos.

    O `null` segue a disponibilidade do item na CADERNO_ITENS (`disponiveis`), como as posições de hoje seguem
    o `unavailable` do payload. Um bloco com erro deixa as duas chaves como estavam.
    """
    avisos: list[str] = []
    for alvo, bloco, sem, nome in ((pre, d.pre, d.pre_sem_real, M.CHAVE_PRE_VENDA),
                                   (cheio, d.cheio, d.cheio_sem_real, M.CHAVE_MES_ANT_CHEIO)):
        if alvo is None:
            continue
        if bloco.erro:
            avisos.append(f"{nome}: os itens da planilha ficaram fora ({bloco.erro}); as posições de sempre "
                          "continuam inteiras")
            continue
        alvo["IND_VOL"] = list(alvo["IND_VOL"]) + list(VOL)
        alvo["IND_COB"] = list(alvo["IND_COB"]) + list(COB_AG)
        for r in rotas:
            vals = alvo["ROTAS"].get(r)
            if vals is None:
                continue
            gc_ev = eventuais.get(r)
            ks = disp.get(r, set())
            vol = bloco.vol_ev.get(gc_ev, {}) if gc_ev else bloco.vol.get(r, {})
            cru = bloco.cob_ev.get(gc_ev, {}) if gc_ev else bloco.cob.get(r, {})
            cob = filtra_cob(r, cru, bloco.segmentos)
            vals["v"] = list(vals["v"]) + [None if k not in ks else modelo._r1(vol.get(k, 0.0)) for k in VOL]
            vals["c"] = list(vals["c"]) + [None if k not in ks or k in sem else len(cob.get(k, ()))
                                           for k in COB_AG]
    return avisos


# ---------------------------------------------------------------------------------------------------------------
# A CADERNO_ITENS publicada no MESMO DIA fica no lugar da que faltou (16/12/2026)
#
# Uma única consulta do núcleo presa no Datasphere (medido com dado real em 16/12/2026: a `neg_mes`, que leva 7-18
# s, ficou ~60 s sem resposta) tira a chave inteira, e com ela os cards dos itens nas abas de incentivo. Molde do
# `online.manter_publicado`: se a chave desta rodada ficou fora e o payload publicado é do MESMO dia (mesmo
# calendário) e traz a chave com as MESMAS tabelas de índice, ela fica, com aviso no log. Junto vão o fim das
# tabelas da PRE_VENDA/MES_ANT_CHEIO (só com a mesma data/mês e as mesmas posições antigas) e a COBERTOS_CADERNO
# (que sai da mesma carga). Nenhum número é recalculado: são os do publicado, de algumas horas antes. Rota nova
# no payload = `null` nos itens; rota que saiu = fora. Outro dia, outro mês, fechamento diferente ou índice
# diferente = nada é mantido (a chave fica fora, como antes).
# ---------------------------------------------------------------------------------------------------------------
MESMO_DIA = ("MES_LABEL", "FECHAMENTO", "DIA_HOJE", "DIA_ONTEM", "DATA_ONTEM", "DIA_SEMANA")

# ordem das chaves opcionais do fim do payload (CLAUDE.md, "Ordem do fim do payload"): a chave mantida entra no
# lugar dela, nunca no fim
ORDEM_FIM = (M.CHAVE_MES_ANTERIOR, M.CHAVE_PRE_VENDA, M.CHAVE_MES_ANT_CHEIO, M.CHAVE_CADERNO_ITENS,
             M.CHAVE_GERENTE_NOMES, M.CHAVE_CADERNO_CLIENTES, M.CHAVE_COBERTOS_CADERNO,
             M.CHAVE_VOLUME_CLIENTE_ITENS)


def _rotas_payload(p: dict) -> list[str]:
    return [r for gc in p.get("DATA") or {} for sv in p["DATA"][gc] for r in p["DATA"][gc][sv]]


def _insere(p: dict, chave: str, valor) -> None:
    """Põe `chave` no payload na posição de ORDEM_FIM (antes da 1ª chave presente que vem depois dela)."""
    depois = set(ORDEM_FIM[ORDEM_FIM.index(chave) + 1:])
    itens = [(k, v) for k, v in p.items() if k != chave]
    pos = next((i for i, (k, _) in enumerate(itens) if k in depois), len(itens))
    itens.insert(pos, (chave, valor))
    p.clear()
    p.update(itens)


def _cauda(atual: dict | None, pub: dict | None, igual: str, nome: str) -> str | None:
    """Acrescenta ao `atual` (PRE_VENDA ou MES_ANT_CHEIO sem os itens) o fim das tabelas do publicado. Devolve
    o aviso quando não dá (o `atual` fica como está)."""
    if atual is None or pub is None:
        return None
    if atual.get(igual) != pub.get(igual):
        return f"{nome}: o publicado é de outro {igual} ({pub.get(igual)} x {atual.get(igual)}); fica sem os itens"
    nv, nc = len(atual["IND_VOL"]), len(atual["IND_COB"])
    if (pub.get("IND_VOL") != list(atual["IND_VOL"]) + list(VOL)
            or pub.get("IND_COB") != list(atual["IND_COB"]) + COB_AG):
        return f"{nome}: tabelas de índice do publicado diferentes das de hoje; fica sem os itens"
    rotas_pub = pub.get("ROTAS") or {}
    for r, vals in atual["ROTAS"].items():
        if vals is None:
            continue
        vp = rotas_pub.get(r) or {}
        cauda_v = (vp.get("v") or [])[nv:]
        cauda_c = (vp.get("c") or [])[nc:]
        vals["v"] = list(vals["v"]) + (cauda_v if len(cauda_v) == len(VOL) else [None] * len(VOL))
        vals["c"] = list(vals["c"]) + (cauda_c if len(cauda_c) == len(COB_AG) else [None] * len(COB_AG))
    atual["IND_VOL"] = list(atual["IND_VOL"]) + list(VOL)
    atual["IND_COB"] = list(atual["IND_COB"]) + COB_AG
    return None


def manter_publicado(payload: dict, publicado: dict | None) -> list[str]:
    """Se a CADERNO_ITENS ficou fora desta rodada, põe a do payload publicado do MESMO dia (regras no bloco
    acima). Mexe no `payload` no lugar e devolve os avisos; lista vazia = nada a fazer ou nada mantido sem
    motivo a relatar."""
    if M.CHAVE_CADERNO_ITENS in payload or not publicado:
        return []
    pub = publicado.get(M.CHAVE_CADERNO_ITENS)
    if not pub:
        return []
    difere = [k for k in MESMO_DIA if payload.get(k) != publicado.get(k)]
    if difere:
        return [f"{M.CHAVE_CADERNO_ITENS} fora e o payload publicado é de outro dia ({', '.join(difere)}): "
                "nada foi mantido"]
    if (pub.get("IND_VOL") != list(VOL) or pub.get("IND_COB") != list(COB) or pub.get("IND_FAT") != list(FAT)
            or pub.get("AGRUPADOR") != dict(M.AGRUPADORES_CADERNO_ITENS)):
        return [f"{M.CHAVE_CADERNO_ITENS} fora e a publicada tem outras tabelas de índice: nada foi mantido"]
    rotas = _rotas_payload(payload)
    vazio = {"v": [None] * len(VOL), "c": [None] * len(COB), "f": [None] * len(FAT)}
    rotas_pub = pub.get("ROTAS") or {}
    novas = [r for r in rotas if r not in rotas_pub]
    chave = {**{k: v for k, v in pub.items() if k != "ROTAS"},
             "ROTAS": {r: rotas_pub[r] if r in rotas_pub else {k: list(v) for k, v in vazio.items()}
                       for r in rotas}}
    _insere(payload, M.CHAVE_CADERNO_ITENS, chave)
    avisos = [f"{M.CHAVE_CADERNO_ITENS} desta rodada ficou fora: mantida a do payload publicado hoje "
              f"({len(rotas)} rotas" + (f"; sem os itens nas rotas novas: {', '.join(novas)}" if novas else "")
              + "). Os números dos itens são os da última rodada boa."]
    for nome, igual in ((M.CHAVE_PRE_VENDA, "DATA"), (M.CHAVE_MES_ANT_CHEIO, "MES_LABEL")):
        aviso = _cauda(payload.get(nome), publicado.get(nome), igual, nome)
        if aviso:
            avisos.append(aviso)
    cob_pub = publicado.get(M.CHAVE_COBERTOS_CADERNO)
    if M.CHAVE_COBERTOS_CADERNO not in payload and cob_pub:
        cob = {r: cob_pub[r] for r in rotas if r in cob_pub}
        if cob:
            _insere(payload, M.CHAVE_COBERTOS_CADERNO, cob)
            avisos.append(f"{M.CHAVE_COBERTOS_CADERNO} desta rodada ficou fora: mantida a do payload publicado "
                          "hoje")
    return avisos
