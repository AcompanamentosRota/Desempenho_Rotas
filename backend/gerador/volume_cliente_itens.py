"""
volume_cliente_itens.py — O volume por CLIENTE dos itens de volume da planilha de segmentação, nas rotas
SEGMENTADAS: a chave opcional VOLUME_CLIENTE_ITENS do payload e a sub-chave `volumeCliente` do `itensCaderno`
do online.json (Etapa A de 10/12/2026; R-BO-08).

NENHUMA TELA LÊ as duas nesta etapa: a tela vem na Etapa B. Elas existem porque, nas gavetas dos cards de
incentivo das rotas segmentadas, os itens de VOLUME (Powerade, Sucos, Artd Ko, Refri SS, Refri Sabores Zero,
Sol, Eisenbahn, Eisenbahn Estilos...) precisam abrir com os CLIENTES — Meta, Real, Online e Dif —, como a
lista de clientes de volume dos macros já faz. Hoje esses itens só têm número por ROTA (a `CADERNO_ITENS` no
payload e o `itensCaderno.volume` no online.json).

**Só nas rotas SEGMENTADAS**, pelo campo "Segmentação Atual" da base de clientes
(`M.ColBase.SEGMENTACAO` = `DS_SEGMENTACAO_ATUAL`; PN-72): `Segmentada Mini` e `Segmentada Mod`
(`M.SEGMENTACOES_SEGMENTADAS`, casamento por `M.rota_segmentada`). Rota mista, Cokenet, Neutraliza, virtual e
EV* ficam fora das duas chaves. **O gerador não lê a planilha do front**: a classificação sai da fonte, e a
seção E20 do `conferir_tendencia.py` compara as duas listas rota por rota.

Em 10/12/2026 são **19 rotas** (9 Mini + 10 Mod) e **598 clientes** da base, contra 231 rotas e ~29 mil
clientes: é esse recorte que mantém o peso pequeno. A carteira inteira dos itens de volume por cliente ficaria
na casa de 1,5 a 2,5 MB no payload (hoje 7,44 MB, atenção em 8 MB) — foi por isso que ela ficou para um PR
próprio em 09/12/2026 (README, "Os volumes por cliente dos itens não existem no payload").

**Nenhuma chave existente muda**, e nenhuma consulta de hoje é ampliada:

  - o **payload** ganha UMA consulta própria (`consulta_volume_cliente`), por rota x cliente x agrupador x
    NF_STATUS, **com as rotas segmentadas no `$filter`** — por isso ela é pequena. As duas medidas vêm na
    mesma linha, como no `fontes.carregar_vendas` do painel: `META_NEG` (a Meta NEG do cliente, a MESMA do
    `VOLUME_CLIENTE`) e `FX_VOL_PADRAO_FAT` (o Vol Real, com os status de `M.STATUS_NF_REAL`, R-VOL-09). Não
    dá para reaproveitar a `caderno_itens.consulta_vol_real`: ela é por ROTA x agrupador x status, sem
    `CD_CLIENTE` no groupby — pôr o cliente lá multiplicaria as linhas nas 231 rotas, e a chave de cache da
    consulta dos itens mudaria;
  - o **online.json** não ganha consulta nenhuma: a `itens_online.consulta_itens` já tem `CD_CLIENTE` no
    groupby (a cobertura precisa de clientes DISTINTOS) e o volume por cliente era apenas descartado na
    agregação (decisão da Karen de 09/12/2026, quando a chave valia para as 231 rotas e pesava 189,2 KB). Aqui
    ele é guardado **só nas rotas segmentadas** — uma linha no `itens_online.agregar`, zero consulta nova.

A ROTA é a do CLIENTE (`CD_ROTA_Clien`), como na `CADERNO_ITENS` (decisão da Karen de 27/11/2026, para o item
ficar comparável ao macro rota por rota) e como no `VOLUME_CLIENTE`. As rotas ocultas das EV* (`{GC}-EV`) não
existem aqui: elas não são rotas da base e, portanto, nunca são segmentadas.

Forma da chave do payload (molde do `VOLUME_CLIENTE`, a ÚLTIMA do arquivo):

    "VOLUME_CLIENTE_ITENS": {"IND_VOL": [...],                      # a MESMA tabela da CADERNO_ITENS
                             "ROTAS": {rota: {pv: [[metaNeg, real] | null, ...]}}}

`IND_VOL` é `M.INDICADORES_CADERNO_ITENS_VOL` (tabela de índice, **só acrescentar no fim**). Dentro do
cliente, `null` = sem Meta NEG e sem venda naquele item. Cliente com meta e sem venda fica com 0 no Real, e **cliente
com venda e sem meta fica com 0 na meta** — aqui isso é de propósito, e difere do `VOLUME_CLIENTE` dos macros,
que só monta o bloco onde o cliente TEM Meta NEG: numa gaveta de "quem comprou o item" o cliente que comprou
precisa aparecer. **Cliente sem nada em item nenhum não aparece**
(forma esparsa, como o `itensCaderno` e o `COBERTOS_CADERNO`): o roster da rota já está no payload, e gravar
uma lista de 16 `null` por cliente custaria peso sem informação. O par é CRU, sem o `pct`/`status` do
`VOLUME_CLIENTE`: a Etapa B soma o online de hoje por cliente e recalcula, como o front já faz na barra da aba
Volume (`modelo.bloco_cliente_com_online`).

A **segmentação é uma consulta só por rodada**, compartilhada: `Segmentacao` resolve sob lock na 1ª chamada
(molde do `caderno.DiaPreVenda`), e o mesmo objeto vai para esta carga e para a do `itens_online` — inclusive
na rodada **só-online**, que é a que atualiza o online.json a cada 10 min.

Falha: a consulta por cliente roda em thread DAEMON (nunca ThreadPoolExecutor, que segura o fim do processo)
junto com as do mês, com limite próprio (`M.VOLUME_CLIENTE_ITENS_LIMITE_S`). Falha, estouro de tempo ou valor
não finito/negativo = a chave fica FORA do payload, com aviso no log, e a rodada segue com tudo o mais igual.
Se a **segmentação** falhar, ficam fora as duas (a chave do payload e o `volumeCliente` do online), também com
aviso: nunca um recorte diferente do pedido, nunca a base inteira.
"""
from __future__ import annotations

import logging
import math
import threading
import time
from collections import defaultdict
from dataclasses import dataclass, field

from . import fontes
from . import mapeamento as M
from .consulta import Consulta, e, eq, ou
from .texto import inteiro, limpar, numero

log = logging.getLogger(__name__)

CM = M.ColMeta
B = M.ColBase
VOL = M.INDICADORES_CADERNO_ITENS_VOL      # itens de volume da planilha, na ordem do payload
CASAS = 2                                  # casas do par [Meta NEG, Vol Real] (ver `chave`)
CHAVE = M.CHAVE_VOLUME_CLIENTE_ITENS


# ------------------------------------------------------------------ a segmentação das rotas (uma consulta)
def consulta_segmentacao(cons: Consulta, rota: str | None = None) -> list[dict]:
    """A segmentação de cada rota pela base de clientes: rota x "Segmentação Atual", agregado no servidor.

    Consulta PRÓPRIA, estreita (3 colunas, ~260 linhas em 10/12/2026): o `$select` da base do painel
    (`fontes.carregar_clientes`) NÃO muda, então o cache das consultas de hoje continua o mesmo. O filtro é o
    mesmo da base do painel (`M.FILTRO_BASE_CLIENTE` + as gerências de origem), para não trazer histórico nem
    rota de fora.
    """
    sel = fontes._colunas(cons, M.OBJ_BASE_CLIENTE, [B.ROTA, B.SEGMENTACAO, B.QUANTIDADE])
    filtro = e(M.FILTRO_BASE_CLIENTE, ou(B.GC, M.GC_ORIGEM), eq(B.ROTA, rota) if rota else None)
    return cons.linhas(M.OBJ_BASE_CLIENTE, sel, filtro)


def por_rota(linhas: list[dict]) -> dict[str, str]:
    """{rota: segmentação} pelo valor com MAIS clientes na rota (em 10/12/2026 cada rota tinha um valor só; o
    desempate existe para nunca depender da ordem das linhas)."""
    contagem: dict = defaultdict(lambda: defaultdict(float))
    for l in linhas:
        r, v = fontes._rota(l.get(B.ROTA)), limpar(l.get(B.SEGMENTACAO))
        if r and v:
            contagem[r][v] += numero(l.get(B.QUANTIDADE))
    return {r: max(sorted(vs), key=lambda v: vs[v]) for r, vs in contagem.items()}


class Segmentacao:
    """A segmentação das rotas, resolvida UMA vez sob lock na 1ª chamada de `exigir()` (molde do
    `caderno.DiaPreVenda`): a carga do payload e a do `itens_online` recebem o MESMO objeto, então a consulta
    roda uma vez por rodada, dentro da thread daemon de quem chegar primeiro.

    `segmentadas()` devolve o conjunto de rotas SEGMENTADAS (`M.rota_segmentada`), ou levanta o erro original
    se a consulta falhou — quem chama decide o que fica fora.
    """

    def __init__(self, cons: Consulta | None, rota: str | None = None):
        self.cons, self.rota = cons, rota
        self.valores: dict[str, str] = {}
        self.segundos = 0.0
        self._lock = threading.Lock()
        self._pronto = False
        self._erro: BaseException | None = None

    @classmethod
    def fixa(cls, valores: dict[str, str]) -> "Segmentacao":
        """Uma `Segmentacao` já resolvida, que NÃO consulta nada: para os testes e para um reprocessamento com
        a classificação conhecida."""
        s = cls(None)
        s.valores = dict(valores)
        s._pronto = True
        return s

    def exigir(self) -> dict[str, str]:
        with self._lock:
            if not self._pronto:
                inicio = time.monotonic()
                try:
                    self.valores = por_rota(consulta_segmentacao(self.cons, self.rota))
                    log.info("Segmentação das rotas (%s): %d rotas; %s.", B.SEGMENTACAO, len(self.valores),
                             {v: sum(1 for x in self.valores.values() if x == v)
                              for v in sorted(set(self.valores.values()))})
                except BaseException as erro:  # noqa: BLE001
                    self._erro = erro
                finally:
                    self.segundos = time.monotonic() - inicio
                    self._pronto = True
        if self._erro is not None:
            raise self._erro
        return self.valores

    def segmentadas(self) -> set[str]:
        """As rotas segmentadas (Segmentada Mini / Segmentada Mod)."""
        return {r for r, v in self.exigir().items() if M.rota_segmentada(v)}

    def rotas_de(self, valor: str) -> list[str]:
        """As rotas de um valor (ordenadas), para o log e a seção E20."""
        return sorted(r for r, v in self.valores.items() if limpar(v) == valor)


def segmentacao(cons: Consulta, rota: str | None = None) -> Segmentacao:
    """O objeto da segmentação das rotas, para esta carga e a do `itens_online` compartilharem a MESMA
    resposta (uma consulta só). Nada é consultado aqui: a consulta acontece na 1ª `exigir()`."""
    return Segmentacao(cons, rota)


# ------------------------------------------------------------------ consulta do mês (payload)
def consulta_volume_cliente(cons: Consulta, anomes: str, rotas: list[str]) -> list[dict]:
    """Meta NEG e Vol Real por rota do cliente x cliente x agrupador x NF_STATUS, só nas rotas pedidas.

    As duas medidas na MESMA linha, como o `fontes.carregar_vendas`: o `NF_STATUS` entra no `$select` (como no
    `fontes.carregar_volume_real`) para o Vol Real só somar os status de `M.STATUS_NF_REAL` sem depender da
    grafia exata no `$filter`; a `META_NEG` vem na linha de status dela ('Meta NEG'), fora do Vol Real.
    `M.FILTRO_SEM_NF_CANCELADA` está aqui como na consulta de vendas do painel: nota cancelada não é venda
    (R-FNT-13) e nenhuma das duas medidas a conta.
    """
    sel = fontes._colunas(cons, M.OBJ_META,
                          [CM.ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.NF_STATUS, CM.VOL_MES, CM.META_VOLUME_CLIENTE])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_CADERNO_ITENS_VOL),
               ou(CM.ROTA, rotas), M.FILTRO_PEDIDOS_ONLINE, M.FILTRO_SEM_NF_CANCELADA)
    return cons.linhas(M.OBJ_META, sel, filtro)


# ------------------------------------------------------------------ agregação (pura)
def agregar(linhas: list[dict], rotas: set[str]) -> dict:
    """{rota: {pv: {item: (Meta NEG, Vol Real)}}}, só nas rotas pedidas.

    Meta NEG somada em qualquer status (é a meta do cliente, como no `carregar_vendas`); Vol Real só com os
    status de `M.STATUS_NF_REAL` (`M.status_nf_real`, R-VOL-09). O par existe se houver uma das duas: cliente
    com meta e sem venda fica (0 no Real) e cliente com venda e sem meta também (0 na meta).
    """
    out: dict = defaultdict(lambda: defaultdict(dict))
    for l in linhas:
        r, pv = fontes._rota(l.get(CM.ROTA)), inteiro(l.get(CM.CLIENTE))
        if not r or pv is None or r not in rotas:
            continue
        k = M.item_caderno_volume(l.get(CM.AGRUPADOR))
        if not k:
            continue
        meta = l.get(CM.META_VOLUME_CLIENTE)
        real = numero(l.get(CM.VOL_MES)) if M.status_nf_real(l.get(CM.NF_STATUS)) else 0.0
        if meta in (None, "") and not real:
            continue
        m, v = out[r][pv].get(k, (0.0, 0.0))
        out[r][pv][k] = (m + (0.0 if meta in (None, "") else numero(meta)), v + real)
    return {r: {pv: dict(ks) for pv, ks in sorted(por_pv.items())} for r, por_pv in out.items()}


# ------------------------------------------------------------------ carga (thread daemon, limite próprio)
@dataclass
class Dados:
    """O que a consulta por cliente trouxe (fontes.carregar -> payload.montar_payload)."""
    # rota -> pv -> item -> (Meta NEG, Vol Real) do mês
    clientes: dict = field(default_factory=dict)
    rotas: set = field(default_factory=set)       # as rotas segmentadas da rodada (mesmo sem venda)
    segmentacao: dict = field(default_factory=dict)   # rota -> valor do campo (log e seção E20)


class Carga:
    """A consulta por cliente numa thread daemon; `resultado()` espera até o limite contado do início."""

    def __init__(self, cons: Consulta, anomes: str, seg: Segmentacao, rota: str | None = None,
                 limite_s: float | None = None):
        self.limite_s = M.VOLUME_CLIENTE_ITENS_LIMITE_S if limite_s is None else limite_s
        self.inicio = time.monotonic()
        self.fim: float | None = None
        self._res: Dados | None = None
        self._erro: BaseException | None = None
        self._thread = threading.Thread(target=self._roda, args=(cons, anomes, seg, rota), daemon=True,
                                        name="volume-cliente-itens")
        self._thread.start()

    def _roda(self, cons, anomes, seg, rota):
        try:
            self._res = self._carregar(cons, anomes, seg, rota)
        except BaseException as erro:  # noqa: BLE001
            self._erro = erro
        finally:
            self.fim = time.monotonic()

    def _carregar(self, cons: Consulta, anomes: str, seg: Segmentacao, rota: str | None) -> Dados:
        rotas = seg.segmentadas()
        if rota is not None:
            rotas = {r for r in rotas if r == fontes._rota(rota)}
        if not rotas:
            log.info("%s: nenhuma rota segmentada no escopo desta rodada (a chave fica fora).", CHAVE)
            return Dados(rotas=set(), segmentacao=dict(seg.valores))
        linhas = consulta_volume_cliente(cons, anomes, sorted(rotas))
        clientes = agregar(linhas, rotas)
        log.info("%s: %d linhas em %d rotas segmentadas; %d clientes com dado em %d itens de volume.", CHAVE,
                 len(linhas), len(rotas), sum(len(v) for v in clientes.values()), len(VOL))
        return Dados(clientes=clientes, rotas=rotas, segmentacao=dict(seg.valores))

    @property
    def segundos(self) -> float:
        return (self.fim or time.monotonic()) - self.inicio

    def resultado(self) -> tuple[Dados | None, list[str]]:
        """(dados, avisos). Estourou o limite ou quebrou: (None, [aviso]) e a chave fica fora do payload."""
        self._thread.join(max(0.0, self.inicio + self.limite_s - time.monotonic()))
        if self._thread.is_alive():
            return None, [f"{CHAVE} fora do payload: a consulta do volume por cliente dos itens passou de "
                          f"{self.limite_s:.0f} s (a rodada segue sem ela)"]
        if self._erro is not None:
            return None, [f"{CHAVE} fora do payload: a carga do volume por cliente dos itens falhou "
                          f"({type(self._erro).__name__}: {self._erro})"]
        return self._res, []


def iniciar(cons: Consulta, anomes: str, seg: Segmentacao, rota: str | None = None,
            limite_s: float | None = None) -> Carga:
    """Dispara a consulta por cliente dos itens de volume nas rotas segmentadas. `anomes` é o do mês de
    REFERÊNCIA do payload (no fechamento, M-1, como a `CADERNO_ITENS`)."""
    log.info("%s: volume por cliente de %d itens de volume nas rotas segmentadas (%s).", CHAVE, len(VOL), anomes)
    return Carga(cons, anomes, seg, rota, limite_s)


# ------------------------------------------------------------------ a chave do payload
def _finito(x: object) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def chave(d: Dados | None, rotas_ord: list[str]) -> tuple[dict | None, list[str]]:
    """(VOLUME_CLIENTE_ITENS, avisos). None = a chave fica fora (sem dado ou valor inválido).

    `rotas_ord` = as rotas do payload na ordem dele: a chave segue a MESMA ordem (como a `MES_ANTERIOR` e a
    `CADERNO_ITENS`) e nunca traz rota que não esteja no payload. Cliente com `null` em todos os itens não
    entra; Meta NEG e Vol Real com **2 casas** (`CASAS`), não com a 1 casa do `VOLUME_CLIENTE` dos macros: medido
    com dado real em 10/12/2026, 1 casa zerava o Real de 122 clientes (e a Meta de 362) nos itens de valor
    pequeno — Artd Ko, Sol, Eisenbahn Estilos vêm em frações de caixa — e deixava a Σ dos clientes 0,58 cx abaixo
    do Real do item na rota, acima da tolerância do próprio aviso da validação (0,5 cx). Com 2 casas o resíduo
    máximo caiu para 0,08 cx e a chave subiu 11,3 KB (108,4 -> 119,7 KB).
    """
    if d is None:
        return None, []
    ruins = [f"{r}/{M.rotulo_item_caderno(k)}" for r, por_pv in d.clientes.items() for ks in por_pv.values()
             for k, par in ks.items() if not all(_finito(x) and x >= 0 for x in par)]
    if ruins:
        return None, [f"{CHAVE} fora do payload: valor inválido em {len(ruins)} cliente x item "
                      f"({', '.join(sorted(set(ruins))[:20])})"]
    rotas = {}
    for r in rotas_ord:
        if r not in d.rotas:
            continue
        por_pv = {}
        for pv, ks in sorted(d.clientes.get(r, {}).items()):
            linha = [[round(ks[k][0], CASAS), round(ks[k][1], CASAS)] if k in ks else None for k in VOL]
            if any(x is not None for x in linha):
                por_pv[str(pv)] = linha
        if por_pv:
            rotas[r] = por_pv
    if not rotas:
        # nenhuma rota segmentada no escopo (ex.: --rota de uma rota mista, ou o Datasphere simulado dos
        # testes, que não tem a coluna preenchida): não é problema, e o `_carregar` já registrou no log
        if not d.rotas:
            return None, []
        return None, [f"{CHAVE} fora do payload: as {len(d.rotas)} rota(s) segmentada(s) do escopo não têm "
                      f"cliente com Meta NEG nem venda em nenhum item de volume"]
    return {"IND_VOL": list(VOL), "ROTAS": rotas}, []
