"""
conferir_tendencia.py — Confere com os dados reais a tendência de volume do SAC e o modo fechamento.

Roda no workflow manual "Conferir tendência" (.github/workflows/conferir-tendencia.yml), sem commit:

    python scripts/conferir_tendencia.py                    # hoje
    python scripts/conferir_tendencia.py --hoje 2026-11-03  # simula a data (fechamento do mês)

Gera saida/conferencia/relatorio_tendencia.md (só totais e nomes de colunas: sem nomes de pessoas nem
nomes ou códigos de clientes) com:
  1. valores de NF_STATUS_Nota_Fiscal no mês (linhas e soma de FX_VOL_PADRAO_FAT) e quais entram no Vol Real;
  2. META_RECUPERAVEL_ROTA de hoje: (a) por rota, como o gerador; (b) soma e (c) máximo por rota x cliente;
  3. por gerência e rotas de amostra, por macro: Meta (META_VOLUME), fração restante da META_NEG, Neg Restante,
     Tendência e % novos, ao lado da versão anterior (soma de META_NEG), da linear antiga e da META_DIA antiga;
  4. aceite contra a tela do SAC (Refrigerantes) da data do relatório, lida de conferencia/sac/refri_AAAA-MM-DD.csv
     (sem o arquivo do dia: "sem tela do SAC para esta data");
  5. investigação: META_VOLUME por DATA_MOVIMENTO tem curva diária?
  6. sobreposição online x faturado de hoje (clientes e volume em WF Online e em NF de hoje, por status);
  7. META_VOLUME e META_COBERTURA por gerência no mês atual e no próximo (critério de virada);
  8. colunas do comodato que podem indicar giro do mês anterior (GIRO, MES, ANT): só nomes e contagens;
  9. tempo de cada consulta, total e antes x depois;
  E1-E6. 16 gerências, Gc. At, agrupadores novos (Del Valle Frut, Sucos, Ades, Powerade) e E3b Del Valle Frut na
     G2 (meta e real por rota), Desempenho GDM, E5 rotas Neutraliza e virtuais (por rota: gerência, supervisão,
     clientes, Meta e Real de Refrigerantes, aparece/oculta) e E5b rota 551, tamanho dos JSONs (este no workflow);
  E7. diferenças contra a tela do SAC por gerência (Refrigerantes; só com o CSV do dia): qual gerência do modelo de
     vendas reproduz o SAC, reconciliação (painel x SAC x contribuições x resíduo), contribuições por rota com a
     causa, deslocamentos entre gerências e uma linha de resumo por gerência. Só relata: nada muda no gerador.
  E8. descoberta do incentivo Todos a Bordo 3.0 (cobertura de cervejas, mês atual): agrupadores com HEINEKEN,
     EISENBAHN, CERVEJ ou 600, os 5 itens da campanha, meta por gerência e rota (FULL x BARRACUDA pela meta de
     Heineken), online de hoje, realizado e uma proposta de mapeamento. Só relata.
  E9. SEM_COMPRA_MES do payload que o gerar.py gravou (workflow: `--e9 PAYLOAD`, sem rede, acrescentada ao relatório):
     por gerência, soma dos tamanhos das listas x soma de semCompra, rotas com divergência, SEM_COMPRA_HOJE contido,
     tamanho que a chave acrescenta e tempo. Só contagens e códigos de rota.
  E10. mês anterior no mesmo dia útil (descoberta da Etapa 8, "Evolução contra o mês anterior"): data de corte no
     calendário (E10a), Real e cobertura do mês anterior até o corte e metas dele, com o filtro de DATA_MOVIMENTO
     conferido, linhas e tempo de cada consulta (E10b), amostra de 3 gerências e BAND (E10c), Refrigerantes por
     gerência (E10d), custo no gerador e peso da chave no payload (E10e) e riscos e decisões (E10f). Só relata; grava
     e10_mes_anterior.json ao lado do relatório (para a E11).
  E11. MES_ANTERIOR do payload que o gerar.py gravou (workflow: `--e11 PAYLOAD`, sem rede, acrescentada ao relatório):
     Real da chave x consulta direta da E10 x curva diária, Refrigerantes por gerência x E10d, tamanho, tempo, rotas e
     o caso do calendário. Só contagens e códigos de rota.
  E12. Neg de hoje (negHoje): com rede, a META_NEG de hoje pela rota da curva e a regra do gerador por caso
     (modelo.neg_hoje) por gerência e macro, com o caso de cada rota x macro, as violações e o tempo (grava
     e12_neg_hoje.json); do payload gravado (`--e12 PAYLOAD`, ou junto da `--e11`; sem rede): Σ negHoje x Σ negRestante,
     nulls, violações, diferença contra a parte com rede e o tamanho antes x depois. Só totais e códigos de rota.
  E14. pré-venda do último dia com faturamento e mês anterior INTEIRO (Caderno de Vendas, chaves PRE_VENDA e
     MES_ANT_CHEIO do gerador/caderno.py): com rede, depois da E10. A data escolhida e como foi achada (E14z);
     pré-venda de volume por gerência ao lado do Vol Real do mês, com a razão (E14a); pré-venda de cobertura por item
     e por gerência ao lado da cobertura do mês, com as violações (E14b); mês anterior inteiro x o truncado da
     MES_ANTERIOR, com as violações por rota x item (E14c); tempo de cada consulta nova e peso de cada chave no
     payload (E14d); rotas com null e por quê (E14e). Só relata.
  E17. online por DATA_MOVIMENTO (decisão da Karen de 04/12/2026: o online só com os pedidos depois do último dia
     útil fechado): E17a o online de hoje por data, dentro x fora do corte, por gerência e macro, mais a curva por
     dia da BAND e a sanidade contra o online que o gerador publica; E17b o Vol Real do mês com nota de HOJE
     (quanto do Real do painel é de hoje); E17c a sobreposição (cliente com pedido online de hoje E nota de hoje no
     mesmo macro, volume nos dois lados); E17d as colunas da linha 'WF Online' (só nomes e contagens). Só relata.
  E21. arquivos por gerência (frontend/data/gc/, gerador/por_gerencia.py; sem rede, `--e21 PASTA`): a classe de
     cada chave e as guardas (E21a), cada um dos 12 payloads e 12 onlines contra o completo — chaves e ordem, o
     JSON de CADA rota, as chaves globais, tamanho bruto e gzip (E21b) —, a união das rotas (E21c), os cards da
     Etapa B pelo NUCLEO.agrega do próprio front (E21d), o índice, os hashes e o tempo da montagem (E21e) e o
     veredito (E21f). Só contagens, tamanhos e códigos de rota e de gerência. (Chamada de "E20" no pedido; a E20
     já existia aqui, do VOLUME_CLIENTE_ITENS.)
  E13. Todos a Bordo com o Real como o ICS GC (PN-50): do payload gravado (`--e13 PAYLOAD`, ou junto da `--e11`; sem
     rede; inserida antes da seção 9): por gerência e BAND, nos 5 itens, meta, Real antes (só rotas com meta > 0) x
     depois (todas as rotas com o item disponível, meta 0 inclusive), %, rotas com o item, rotas com meta 0 e Real > 0
     (códigos), o Real e o online de hoje que entram por elas, gerências sem o item e a invariante Cervejas / Cervejas
     600ml Retornável = ICS GC. Só totais e códigos de rota e gerência.
"""
from __future__ import annotations

import argparse
import copy
import gzip
import hashlib
import json
import re
import shutil
import subprocess
import sys
import threading
import time
import traceback
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from typing import NamedTuple

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from gerador import calendario as calmod  # noqa: E402
from gerador import fontes, modelo  # noqa: E402
# E10: o corte, o Vol Real com corte e a meta por rota (CASO_*/FONTE_* ficam aqui para quem lê ct.CASO_..., os testes)
from gerador.mes_anterior import (  # noqa: E402, F401
    CASO_FECHAMENTO, CASO_LIMITADO, CASO_NORMAL, CASO_SEM_DIA, FONTE_DATASPHERE, FONTE_LOCAL, CorteMesAnterior,
    consulta_volume, corte_do_dia, corte_mes_anterior, dias_uteis_do_mes, filtro_ate, linhas_do_mes,
    meta_volume_por_rota, real_por_rota)
from gerador import caderno, saida  # noqa: E402
from gerador import por_gerencia as PG  # noqa: E402
from gerador import itens_online as IO  # noqa: E402
from gerador import fechamentos as fech  # noqa: E402
from gerador.mes_anterior import _paralelo  # noqa: E402
from gerador import mapeamento as M  # noqa: E402
from gerador.consulta import Consulta, e, eq, ou  # noqa: E402
from gerador.payload import _mais_comum  # noqa: E402
from gerador.texto import data, inteiro, limpar, normalizar, numero  # noqa: E402
from gerador.tipos import Online  # noqa: E402

CM, CO, CB = M.ColMeta, M.ColComodato, M.ColBase
VOL = M.INDICADORES_VOLUME
ROTAS_FIXAS = ["111", "211", "311"]
# rotas da conferência de 18/10 (514, 535, M21 e M24 puxavam a diferença da tendência em AP e MO)
AMOSTRA_ROTA_META = ["111", "211", "311", "511", "514", "535", "I11", "M11", "M21", "M22", "M24"]
# Tela do SAC (Refrigerantes) por dia: conferencia/sac/refri_AAAA-MM-DD.csv (README: como adicionar)
PASTA_SAC = Path(__file__).resolve().parents[1] / "conferencia" / "sac"
COLUNAS_SAC = ["GC", "Real", "Meta", "Tendencia", "MetaDia"]
K_REFRI = "VOL REFRIGERANTES"
# tolerâncias do aceite: Real ±0,1%; Meta exata (inteiros); Tendência ±0,2%; % ±0,1 p.p.; Meta do dia ±1%
TOL_REAL, TOL_TEND, TOL_PCT, TOL_META_DIA = 0.001, 0.002, 0.1, 0.01
# E7: colunas do modelo de vendas que só a conferência lê (as do painel ficam em mapeamento.py).
# Só códigos: gerência ('Gc. An'), supervisão ('Sv. G1. 1') e rota; nunca nomes nem clientes.
COL_GC_COMERCIAL = CM.GC_COMERCIAL                     # gerência comercial do cliente (o gerador usa)
COL_SV_CLIENTE = "DS_SUPERVISOR_ATUAL_Clien"           # código da supervisão atual do cliente
COL_GC_COMERCIAL_META = "DS_GERENCIA_COM_Chave_Meta_SAP"
COL_GC_AGRUPADA_META = "DS_GC_AGRUPADA__Chave_Meta_SAP"
COL_SV_META = "DS_SUPERVISAO_Chave_Meta_SAP"
E7_MAX_LINHAS = 12   # contribuições por gerência e medida (as demais vão somadas numa linha)
# causas das diferenças (E7b)
CAUSA_EV = "fora do painel: EV*"
CAUSA_BALCAO = "fora do painel: SV.BL.*"
CAUSA_INVALIDA = "fora do painel: INVALIDO / G*E / G*F / APE"
CAUSA_SEM_CLIENTE = "sem cliente corrente e ativo"
CAUSA_NEUTRALIZA = "Neutraliza (entra no total)"
CAUSA_VIRTUAL = "virtual (entra no total)"
CAUSA_EVENTUAIS = "clientes em rotas EV* (rota oculta, entra no total)"
CAUSA_OUTRA_GC = "gerência do modelo ≠ gerência do painel (rota atribuída a outra gerência)"
CAUSA_ROTA_META = "rota da meta ≠ rota do cliente"
ROTA_INVALIDA = re.compile(r"^(INVALIDO|G[A-Z0-9]{1,2}[EF]|APE)$")
_SV_SIGLA = re.compile(r"^SV\.(?:BL\.)?([A-Z0-9]+)(?:\.\d+)?$")
_CODIGO = re.compile(r"^[A-Z0-9][A-Z0-9_.-]{0,11}$")
# colunas do comodato que não podem ir para o relatório (identificam cliente)
COLUNAS_PROIBIDAS = re.compile(r"CLIENTE|(^|_)(NOME|NM|CD)(_|$)|FANTASIA|CNPJ|CPF|ENDERECO|EQUIPAMENTO|"
                               r"VENDEDOR|SUPERVISOR|CONSULTOR|GERENTE", re.I)
COLUNAS_GIRO = re.compile(r"GIRO|MES|(^|_)ANT", re.I)


class ConsultaCronometrada(Consulta):
    """Consulta com memória (a mesma consulta não vai duas vezes ao Datasphere) e tempo de cada uma."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.tempos: list[tuple[str, str, int, float]] = []
        self._memo: dict[str, list[dict]] = {}
        self._trava = threading.Lock()

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        chave = json.dumps([objeto, list(dict.fromkeys(select)), filtro, top, orderby])
        with self._trava:
            if chave in self._memo:
                return self._memo[chave]
        inicio = time.monotonic()
        linhas = super().linhas(objeto, select, filtro, top, orderby)
        with self._trava:
            self.tempos.append((objeto, ", ".join(select), len(linhas), time.monotonic() - inicio))
            self._memo[chave] = linhas
        return linhas


class Relatorio:
    def __init__(self):
        self.linhas: list[str] = []
        self.anexos: dict[str, dict] = {}    # nome do arquivo -> JSON gravado ao lado do relatório (só totais e rotas)

    def h(self, t: str):
        self.linhas += ["", f"## {t}", ""]
        print(f"\n== {t}")

    def h3(self, t: str):
        self.linhas += ["", f"### {t}", ""]
        print(f"\n-- {t}")

    def p(self, t: str = ""):
        self.linhas.append(t)
        print(t)

    def tabela(self, cab: list[str], linhas: list[list]):
        self.p("| " + " | ".join(cab) + " |")
        self.p("|" + "---|" * len(cab))
        for l in linhas:
            self.p("| " + " | ".join("—" if x is None else str(x) for x in l) + " |")

    def texto(self, titulo: str) -> str:
        return f"# {titulo}\n" + "\n".join(self.linhas) + "\n"


def _n(v: float | None, casas: int = 1) -> str | None:
    if v is None:
        return None
    return f"{v:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _cx(v: float | None) -> str | None:
    """Caixas inteiras (sem o '-0' de valores pequenos negativos)."""
    return None if v is None else _n(_inteiro(v) or 0.0, 0)


def _pct(v: float | None, meta: float | None) -> str | None:
    return None if v is None or not meta else f"{round(v / meta * 100)}%"


def _pct2(v: float | None, meta: float | None) -> str | None:
    return None if v is None or not meta else f"{v / meta * 100:.2f}%".replace(".", ",")


def _gc_painel(gc_da_rota: dict[str, str], rota: str) -> str | None:
    return gc_da_rota.get(rota)


def _sinal(v: float | None, casas: int = 2, sufixo: str = "") -> str | None:
    """'+0,04%' / '-0,11' (zero arredondado sai '+0,00', nunca '-0,00')."""
    return None if v is None else f"{round(v, casas) or 0.0:+.{casas}f}{sufixo}".replace(".", ",")


def _inteiro(v: float) -> int:
    """Inteiro arredondado (meio para cima), como as telas mostram: a Meta é comparada assim, nunca em float."""
    return int(Decimal(repr(float(v))).quantize(Decimal(1), rounding=ROUND_HALF_UP))


# ------------------------------------------------------------------ tela do SAC (CSV por dia)
class ErroTelaSac(ValueError):
    """CSV da tela do SAC fora do formato (cabeçalho, nº de colunas, gerência ou número)."""


def _numero_sac(txt: str, onde: str) -> float | None:
    """'141599', '141.599' ou '13647,5' -> float; vazio -> None (sem o dado na tela)."""
    t = txt.strip().replace(" ", "")
    if not t:
        return None
    if re.fullmatch(r"-?\d{1,3}(\.\d{3})+(,\d+)?", t):   # separador de milhar
        t = t.replace(".", "")
    try:
        return float(t.replace(",", "."))
    except ValueError:
        raise ErroTelaSac(f"{onde}: {txt.strip()!r} não é número") from None


def ler_tela_sac(caminho: Path) -> tuple[str, dict[str, dict[str, float | None]]]:
    """(comentário, {sigla: {Real, Meta, Tendencia, MetaDia}}) do CSV da tela do SAC.

    Separador ';'; linhas vazias e as que começam com '#' são ignoradas (a 1ª de comentário diz a fonte e o
    horário); o cabeçalho tem de ser GC;Real;Meta;Tendencia;MetaDia (sem diferença de acento ou maiúsculas).
    Valor vazio = a tela não tem o dado (a célula não é comparada).
    """
    bruto = caminho.read_bytes()
    try:
        texto = bruto.decode("utf-8-sig")
    except UnicodeDecodeError:   # salvo pelo Excel em ANSI
        texto = bruto.decode("cp1252")
    comentario, cabecalho, dados = "", False, {}
    for n, linha in enumerate(texto.splitlines(), 1):
        linha = linha.strip()
        if not linha or linha.startswith("#"):
            comentario = comentario or linha.lstrip("#").strip()
            continue
        campos = [c.strip() for c in linha.split(";")]
        onde = f"{caminho.name}, linha {n}"
        if not cabecalho:
            if [normalizar(c) for c in campos] != [normalizar(c) for c in COLUNAS_SAC]:
                raise ErroTelaSac(f"{onde}: o cabeçalho tem de ser {';'.join(COLUNAS_SAC)} (veio: {linha})")
            cabecalho = True
            continue
        if len(campos) != len(COLUNAS_SAC):
            raise ErroTelaSac(f"{onde}: {len(campos)} colunas; o esperado são {len(COLUNAS_SAC)} "
                              f"({';'.join(COLUNAS_SAC)})")
        gc = M.codigo_gc(campos[0])
        if gc not in M.GC_NOMES:
            raise ErroTelaSac(f"{onde}: gerência {campos[0]!r} não é uma das siglas do painel ({' '.join(M.GC_NOMES)})")
        if gc in dados:
            raise ErroTelaSac(f"{onde}: gerência {gc} repetida")
        dados[gc] = {c: _numero_sac(v, f"{onde}, {c}") for c, v in zip(COLUNAS_SAC[1:], campos[1:])}
    if not cabecalho:
        raise ErroTelaSac(f"{caminho.name}: sem o cabeçalho {';'.join(COLUNAS_SAC)}")
    if not dados:
        raise ErroTelaSac(f"{caminho.name}: nenhuma gerência")
    return comentario, dados


def arquivo_sac(hoje: date, pasta: Path = PASTA_SAC) -> Path:
    return pasta / f"refri_{hoje:%Y-%m-%d}.csv"


def comparar_sac(api: dict[str, tuple], sac: dict[str, dict]) -> tuple[list[list], bool]:
    """Linhas da seção 4 (gerências do CSV, na ordem do painel, e o total) e se tudo bateu.

    api: gc -> (Real, Meta, Tendência, Meta do dia | None). Cada comparação tem a sua coluna OK/DIVERGE;
    sem o valor no CSV, a célula não é comparada (vazia).
    """
    linhas, tudo_ok = [], True
    gcs = [g for g in M.GC_NOMES if g in sac]

    def soma(valores):
        return None if any(v is None for v in valores) else sum(valores)

    def linha(rotulo, a, s):
        real, meta, tend, dia = a if a else (None,) * 4
        s_real, s_meta, s_tend, s_dia = (s[c] for c in COLUNAS_SAC[1:])
        pct = tend / meta * 100 if tend is not None and meta else None
        s_pct = s_tend / s_meta * 100 if s_tend is not None and s_meta else None

        def marca(sv, av, ok):
            nonlocal tudo_ok
            if sv is None:
                return ""
            bate = av is not None and ok(av, sv)
            tudo_ok &= bate
            return "OK" if bate else "**DIVERGE**"

        def rel(av, sv):
            return None if av is None or sv is None or not sv else (av - sv) / sv * 100

        return [rotulo, _n(real, 0), _n(s_real, 0), None if real is None or s_real is None else _cx(real - s_real),
                marca(s_real, real, lambda x, y: abs(x - y) <= TOL_REAL * abs(y)),
                _n(meta, 0), _n(s_meta, 0), marca(s_meta, meta, lambda x, y: _inteiro(x) == _inteiro(y)),
                _n(tend, 0), _n(s_tend, 0), _sinal(rel(tend, s_tend), sufixo="%"),
                marca(s_tend, tend, lambda x, y: abs(x - y) <= TOL_TEND * abs(y)),
                _pct2(pct, 100), _pct2(s_pct, 100), _sinal(None if pct is None or s_pct is None else pct - s_pct),
                marca(s_pct, pct, lambda x, y: abs(x - y) <= TOL_PCT),
                _n(dia, 0), _n(s_dia, 0), _sinal(rel(dia, s_dia), sufixo="%"),
                marca(s_dia, dia, lambda x, y: abs(x - y) <= TOL_META_DIA * abs(y))]

    for gc in gcs:
        linhas.append(linha(gc, api.get(gc), sac[gc]))
    tot_api = None if any(g not in api for g in gcs) else tuple(soma([api[g][i] for g in gcs]) for i in range(4))
    tot_sac = {c: soma([sac[g][c] for g in gcs]) for c in COLUNAS_SAC[1:]}
    rotulo = "**TOTAL BAND**" if len(gcs) == len(M.GC_NOMES) else f"**TOTAL ({len(gcs)} gerências)**"
    linhas.append(linha(rotulo, tot_api, tot_sac))
    return linhas, tudo_ok


CAB_SAC = ["GC", "Real API", "Real SAC", "dif", "", "Meta API", "Meta SAC", "", "Tendência API", "SAC", "dif %", "",
           "% API", "% SAC", "dif p.p.", "", "Meta dia API", "SAC", "dif %", ""]


def rotas_do_painel(clientes) -> tuple[dict[str, str], dict[str, str]]:
    """(rota -> gerência, rota -> supervisão) pela regra do payload (a mais comum entre os clientes da rota)."""
    por_rota = defaultdict(dict)
    for c in clientes:
        por_rota[c.rota].setdefault(c.pv, c)
    gc = {r: _mais_comum([c.gc for c in cs.values()]) for r, cs in por_rota.items()}
    sv = {r: _mais_comum([c.sv for c in cs.values()]) for r, cs in por_rota.items()}
    return gc, sv


# ------------------------------------------------------------------ E7: diferenças contra o SAC, por rota
def _codigo(valor: object) -> str | None:
    """Código para o relatório (rota, gerência, supervisão): só letras, números, '.', '_' e '-', sem espaço;
    '--'/vazio -> None. Qualquer outra coisa vira 'outro' (nunca imprime texto livre que possa ser nome)."""
    t = normalizar(valor).replace(" ", "")
    if t in ("", "--", "#"):
        return None
    return t if _CODIGO.match(t) else "outro"


def _sigla_gc(valor: object) -> str | None:
    """'Gc. An' -> 'AN'; só as 16 siglas do painel ('Gc. Me', '--' e as agrupadas -> None)."""
    g = M.codigo_gc(valor)
    return g if g in M.GC_NOMES else None


def _sigla_agrupada(gc: object, sv: object) -> str | None:
    """Gerência agrupada + prefixo da supervisão, como o painel separa ('Gc. Pa_Di' + 'Sv. Bl. Di' -> 'DI')."""
    g = M.codigo_gc(gc)
    if g in M.GC_NOMES:
        return g
    m = _SV_SIGLA.match(M.codigo_sv(sv))
    return m.group(1) if m and m.group(1) in M.GC_SIGLAS_ORIGEM.get(g, []) else None


# gerência do modelo de vendas: candidatas testadas contra a tela do SAC (a que reproduz melhor é usada na E7)
CANDIDATAS_GC = [
    (f"`{COL_GC_COMERCIAL}` (gerência comercial atual do cliente)", [COL_GC_COMERCIAL],
     lambda l: _sigla_gc(l.get(COL_GC_COMERCIAL)), lambda l: l.get(COL_GC_COMERCIAL)),
    (f"`{CM.GC}` + prefixo de `{COL_SV_CLIENTE}` (como o painel separa as agrupadas)", [CM.GC, COL_SV_CLIENTE],
     lambda l: _sigla_agrupada(l.get(CM.GC), l.get(COL_SV_CLIENTE)), lambda l: l.get(CM.GC)),
    (f"`{COL_GC_COMERCIAL_META}` (gerência da meta)", [COL_GC_COMERCIAL_META],
     lambda l: _sigla_gc(l.get(COL_GC_COMERCIAL_META)), lambda l: l.get(COL_GC_COMERCIAL_META)),
    (f"`{COL_GC_AGRUPADA_META}` + prefixo de `{COL_SV_META}` (gerência agrupada da meta)",
     [COL_GC_AGRUPADA_META, COL_SV_META],
     lambda l: _sigla_agrupada(l.get(COL_GC_AGRUPADA_META), l.get(COL_SV_META)), lambda l: l.get(COL_GC_AGRUPADA_META)),
]


class Linha(NamedTuple):
    """Uma linha do modelo de vendas (Refrigerantes) já normalizada para a E7."""
    rota: str               # rota do cliente (CD_ROTA_Clien)
    rota_meta: str          # rota da meta (CD_ROTA_Chave_Meta_SAP); '' sem rota
    gc_modelo: str | None   # gerência do modelo (uma das 16 siglas) ou None
    cod_modelo: str | None  # a mesma gerência como código ('ME'), para a descrição
    sv: str | None          # supervisão do cliente no modelo (código)
    no_escopo: bool         # a consulta do painel pega a linha (gerência agrupada do cliente é do painel)
    valor: float
    gc_comercial: str | None = None   # gerência comercial do cliente: o painel soma por ela os clientes em EV*


class Painel(NamedTuple):
    """O que o painel publica, por rota, e a base de clientes sem os filtros do painel (para as causas)."""
    gc_rota: dict           # rota do painel -> gerência (regra do payload), com as rotas ocultas das EV*
    sv_rota: dict           # rota do painel -> supervisão
    base: dict              # rota da base (corrente e ativo, sem os filtros do painel) -> {supervisões}
    gc_base: dict           # rota da base -> sigla da gerência na base (None se não for uma das 16)


def tipo_rota(rota: str, p: Painel) -> str | None:
    """Neutraliza, virtual, rota oculta das EV* ou supervisão oculta (todas entram no total da gerência do painel)."""
    if rota in M.NEUTRALIZA_ROTAS:
        return CAUSA_NEUTRALIZA
    if rota in M.VIRTUAIS_ROTAS:
        return CAUSA_VIRTUAL
    if p.gc_rota.get(rota) and rota == M.rota_eventuais(p.gc_rota[rota]):
        return CAUSA_EVENTUAIS
    sv = p.sv_rota.get(rota)
    if sv in M.OCULTAS and p.gc_rota.get(rota) not in M.GC_SEM_OCULTAS:
        return f"oculta: {sv}"
    return None


def causa_fora_do_painel(rota: str, p: Painel) -> str:
    """Por que a rota não está no painel (a ordem decide quando há mais de um motivo)."""
    if not rota:
        return "outra: venda sem rota do cliente"
    if not M.rota_do_painel(rota):
        return CAUSA_EV
    svs = p.base.get(rota, set())
    if ROTA_INVALIDA.match(rota) or any("INVALIDO" in s for s in svs):
        return CAUSA_INVALIDA
    if rota not in p.base:
        return CAUSA_SEM_CLIENTE
    if any(s.startswith(M.SV_IGNORAR_PREFIXOS) for s in svs):
        return CAUSA_BALCAO
    if not any(M.sv_do_painel(s) for s in svs):
        return ("outra: supervisão fora do padrão SV.<sigla>.<n> ("
                + ", ".join(sorted(_codigo(s) or "—" for s in svs)) + ")")
    return "outra: rota fora do painel"


class Contribuicoes(NamedTuple):
    por_gc: dict            # gc -> {(rota do cliente, rota da meta, causa, detalhe): cx}; cx = painel - SAC
    deslocamentos: dict     # (rota, gc no painel, gc no modelo) -> cx (rota do painel em outra gerência no modelo)
    fora_outra_gc: dict     # (rota fora do painel, gc da rota na base, gc no modelo) -> cx
    hipoteses: dict         # cx: 'a' fora do painel, 'd' rota da meta ≠ rota do cliente (painel - SAC); 'b' deslocado


def rota_no_painel(l: Linha, p: Painel, por_rota_meta: bool) -> tuple[str, str | None]:
    """(rota em que o gerador conta a linha, gerência dela; None se o painel não conta).

    Real: rota do cliente, no escopo da consulta (gerência agrupada do cliente do painel); cliente em rota EV*: a
    rota oculta da gerência comercial dele, só a venda com rota da meta. Meta do dia: rota da meta, sem filtro de
    gerência.
    """
    if por_rota_meta:
        return l.rota_meta, (p.gc_rota.get(l.rota_meta) if l.rota_meta else None)
    if not l.no_escopo:
        return l.rota, None
    if l.rota in p.gc_rota:
        return l.rota, p.gc_rota[l.rota]
    if (M.rota_eventual(l.rota) and l.gc_comercial and l.rota_meta
            and p.gc_rota.get(M.rota_eventuais(l.gc_comercial))):
        return M.rota_eventuais(l.gc_comercial), l.gc_comercial
    return l.rota, None


def contribuicoes(linhas: list[Linha], p: Painel, por_rota_meta: bool) -> Contribuicoes:
    """Linhas que o painel e o modelo do SAC contam em gerências diferentes, com a causa.

    O painel conta a linha na gerência da rota em que o gerador a põe (rota_no_painel); o SAC, na gerência do
    modelo. Linha contada só pelo SAC entra com sinal negativo na gerência do modelo; só pelo painel, positivo na
    gerência do painel; assim, soma das contribuições = painel - modelo.
    """
    def c(r):
        return _codigo(r) or "—"

    por_gc = defaultdict(lambda: defaultdict(float))
    desloc, fora_gc, hip = defaultdict(float), defaultdict(float), defaultdict(float)
    for l in linhas:
        if not l.valor:
            continue
        rp, gp = rota_no_painel(l, p, por_rota_meta)
        gm = l.gc_modelo
        rm = l.rota_meta if l.rota_meta != l.rota else ""
        if gp is not None and gp == gm:
            continue
        if gm:   # o SAC conta na gerência do modelo e o painel não
            if gp:
                causa, det = CAUSA_OUTRA_GC, f"rota {c(rp)} na {gp} no painel"
            elif por_rota_meta:
                if not l.rota_meta:
                    causa, det = "outra: meta do dia sem rota da meta", f"cliente na rota {c(l.rota)}"
                else:
                    fora = causa_fora_do_painel(l.rota_meta, p)
                    hip["a"] -= l.valor
                    if rm and p.gc_rota.get(l.rota) == gm:   # pela rota do cliente (regra anterior) contaria
                        hip["d"] -= l.valor
                        causa = CAUSA_ROTA_META
                        det = f"rota da meta {c(rm)} ({fora}); cliente na rota {c(l.rota)} da {gm} no painel"
                    else:
                        causa, det = fora, (f"cliente na rota {c(l.rota)}" if rm else "")
            elif l.rota in p.gc_rota:
                causa = "outra: gerência agrupada do cliente fora das do painel"
                det = f"rota {c(l.rota)} da {p.gc_rota[l.rota]} no painel"
            else:
                causa = causa_fora_do_painel(l.rota, p)
                hip["a"] -= l.valor
                meta_no_painel = bool(rm) and p.gc_rota.get(rm) == gm
                if meta_no_painel:
                    hip["d"] -= l.valor
                gb = p.gc_base.get(l.rota)
                if gb and gb != gm:
                    fora_gc[(l.rota, gb, gm)] -= l.valor
                fora_oculta = ("" if not M.rota_eventual(l.rota) else
                               "venda sem rota da meta (fora da rota oculta)" if not l.rota_meta else
                               f"a {l.gc_comercial} não tem rota oculta das EV*" if l.gc_comercial else
                               "cliente sem gerência comercial do painel (fora da rota oculta)")
                det = "; ".join(x for x in [
                    fora_oculta,
                    f"supervisão no modelo {l.sv}" if l.sv else "",
                    f"rota da {gb} na base" if gb and gb != gm else "",
                    f"rota da meta {c(rm)}" + (" (no painel)" if meta_no_painel else "") if rm else ""] if x)
            por_gc[gm][(l.rota, l.rota_meta, causa, det)] -= l.valor
        if gp:   # o painel conta na gerência dele e o SAC não
            tipo = tipo_rota(rp, p)
            if gm:
                causa = CAUSA_OUTRA_GC
                det = "; ".join(x for x in [f"gerência do modelo {gm}",
                                            f"rota {c(rp)} no painel" if rp != l.rota and not por_rota_meta else "",
                                            tipo or ""] if x)
                desloc[(rp, gp, gm)] += l.valor
                hip["b"] += l.valor
            else:
                causa = tipo or f"outra: gerência do modelo fora das 16 ({l.cod_modelo or '—'})"
                det = f"gerência do modelo {l.cod_modelo or '—'}"
            por_gc[gp][(l.rota, l.rota_meta, causa, det)] += l.valor
    return Contribuicoes({g: dict(v) for g, v in por_gc.items()}, dict(desloc), dict(fora_gc), dict(hip))


def reconciliar(painel: float | None, sac: float | None, contrib: dict) -> tuple[float | None, float, float | None]:
    """(diferença painel - SAC, soma das contribuições, resíduo = diferença - contribuições)."""
    soma = sum(contrib.values())
    if painel is None or sac is None:
        return None, soma, None
    dif = painel - sac
    return dif, soma, dif - soma


def resumo_causas(contrib: dict) -> list[tuple[str, float]]:
    """Contribuições somadas por causa, da maior para a menor (valor absoluto)."""
    por = defaultdict(float)
    for (_, _, causa, _), v in contrib.items():
        por[causa] += v
    return sorted(((c, v) for c, v in por.items() if round(v) != 0 or abs(v) >= 0.5), key=lambda cv: -abs(cv[1]))


def linha_modelo(l: dict, candidata, gcs_painel: set[str] | None, valor: float) -> Linha:
    """Linha OData -> Linha (gcs_painel None: a coluna da gerência agrupada não existe; tudo no escopo)."""
    _, _, sigla, bruto = candidata
    rm = fontes._rota(l.get(CM.META_ROTA))
    return Linha(rota=fontes._rota(l.get(CM.ROTA)), rota_meta="" if rm in ("--", "#") else rm,
                 gc_modelo=sigla(l), cod_modelo=_codigo(M.codigo_gc(bruto(l))),
                 sv=_codigo(M.codigo_sv(l.get(COL_SV_CLIENTE))),
                 no_escopo=gcs_painel is None or limpar(l.get(CM.GC)) in gcs_painel, valor=valor,
                 gc_comercial=_sigla_gc(l.get(CM.GC_COMERCIAL)))


def painel_e7(gc_rota: dict, sv_rota: dict, linhas_base: list[dict]) -> Painel:
    """Rotas do painel (as do payload, com as rotas ocultas das EV*) e a base de clientes corrente e ativa sem os
    filtros do painel."""
    sv_rota = dict(sv_rota, **{r: M.sv_eventuais(g) for r, g in gc_rota.items() if r == M.rota_eventuais(g)})
    base, gcs = defaultdict(set), defaultdict(list)
    for l in linhas_base:
        r = fontes._rota(l.get(CB.ROTA))
        if not r:
            continue
        sv = M.codigo_sv(l.get(CB.SUPERVISOR))
        base[r].add(sv)
        m = _SV_SIGLA.match(sv)
        gcs[r].append(m.group(1) if m and m.group(1) in M.GC_NOMES else _sigla_gc(l.get(CB.GC)))
    gc_base = {r: _mais_comum([g for g in gs if g]) or None for r, gs in gcs.items()}
    return Painel(dict(gc_rota), sv_rota, dict(base), gc_base)


def consultas_e7(cons: Consulta, anomes: str, anomes_hoje: str, hoje: date, com_dia: bool) -> tuple[dict, set]:
    """Modelo de vendas SEM filtros de escopo (nenhuma gerência, rota ou base), só Refrigerantes, agregado no
    servidor por gerência x supervisão x rota do cliente x rota da meta (+ NF_STATUS no Real), e a base de
    clientes corrente e ativa sem os filtros do painel. Colunas que não existirem no $metadata ficam fora."""
    existentes = set(cons.colunas(M.OBJ_META))
    opcionais = [CM.GC, COL_SV_CLIENTE, CM.META_ROTA, COL_GC_COMERCIAL, COL_GC_COMERCIAL_META, COL_GC_AGRUPADA_META,
                 COL_SV_META]
    dims = [CM.ROTA, CM.AGRUPADOR] + [c for c in opcionais if c in existentes]
    refri = eq(CM.AGRUPADOR, M.AGRUPADORES_VOLUME[K_REFRI])
    tarefas = {
        "real": (M.OBJ_META, dims + [CM.NF_STATUS, CM.VOL_MES], e(eq(CM.ANOMES, anomes), refri, M.FILTRO_PEDIDOS_ONLINE)),
        "base": (M.OBJ_BASE_CLIENTE, [CB.ROTA, CB.GC, CB.SUPERVISOR, CB.QUANTIDADE], M.FILTRO_BASE_CLIENTE),
    }
    if com_dia:
        tarefas["dia"] = (M.OBJ_META, dims + [CM.META_RECUPERAVEL],
                          e(eq(CM.ANOMES, anomes_hoje), refri, fontes.filtro_hoje(cons, hoje)))
    return cons.em_paralelo(tarefas), existentes


def _tabela_contrib(rel: Relatorio, contrib: dict, por_rota_meta: bool):
    """As E7_MAX_LINHAS maiores contribuições (valor absoluto) e o total das demais."""
    itens = sorted(((k, v) for k, v in contrib.items() if abs(v) >= 0.05), key=lambda kv: (-abs(kv[1]), kv[0]))
    if not itens:
        rel.p("nenhuma contribuição encontrada")
        return
    linhas = []
    for (rc, rm, causa, det), v in itens[:E7_MAX_LINHAS]:
        rotas = [_codigo(rm) or "—", _codigo(rc) or "—"] if por_rota_meta else [_codigo(rc) or "—", _codigo(rm) or "—"]
        linhas.append(rotas + [causa, det or None, _n(v, 1)])
    resto = itens[E7_MAX_LINHAS:]
    if resto:
        linhas.append([f"demais ({len(resto)})", "", "", "", _n(sum(v for _, v in resto), 1)])
    cab = ["rota da meta", "rota do cliente"] if por_rota_meta else ["rota do cliente", "rota da meta"]
    rel.tabela(cab + ["causa", "detalhe", "cx (painel − SAC)"], linhas)


def _explicado(dif: float | None, contrib: dict, residuo: float | None) -> str:
    if dif is None:
        return "sem o dado na tela do SAC"
    causas = resumo_causas(contrib)
    txt = (f"{_cx(dif)} cx: explicado por: " + "; ".join(f"{c} ({_cx(v)} cx)" for c, v in causas)
           if causas else f"{_cx(dif)} cx: nenhuma contribuição encontrada")
    if residuo is not None and abs(residuo) >= 1:
        return txt + f" · **resíduo {_cx(residuo)} cx sem causa encontrada**"
    return txt + f" · resíduo {_cx(residuo) if residuo is not None else '—'} cx"


def incluir_eventuais(estado: dict, vm: fontes.VolumeMes) -> None:
    """Como o payload: a rota oculta de cada gerência, com o Real dos clientes em rotas EV*, entra nas rotas do
    painel (gerência, lista de rotas e Vol Real), para todas as seções somarem como o gerador."""
    ev = fontes.volume_eventuais(vm, estado["gc_da_rota"])
    for r, (gc, ks) in ev.items():
        vm.real[r] = dict(ks)
        estado["gc_da_rota"][r] = gc
        estado["gc_rota_painel"][r] = gc
    estado["rotas"] = sorted(estado["gc_da_rota"])
    estado["eventuais"] = {r: gc for r, (gc, _) in ev.items()}


def diferencas_sac(rel: Relatorio, cons: Consulta, estado: dict, anomes: str, anomes_hoje: str, hoje: date):
    """Seção E7: explica, rota a rota, a diferença entre o painel e a tela do SAC (Real e Meta do dia)."""
    nome, comentario, sac = estado["sac"]
    dia_painel = estado.get("meta_dia") if anomes == anomes_hoje else None
    tem_dia_sac = any(v["MetaDia"] is not None for v in sac.values())
    com_dia = tem_dia_sac and dia_painel is not None
    rel.p(f"Tela do SAC: `{nome}`" + (f" ({comentario})" if comentario else "") + ". Diferença = painel − SAC "
          "(negativa: o SAC soma mais). Painel = o da seção 4 (as funções do gerador, por rota, na gerência da rota "
          "no painel: Real pela rota do cliente, com os clientes em rotas EV* na rota oculta da gerência comercial "
          "deles; meta do dia pela rota da meta). Modelo de vendas consultado **sem filtros de escopo** (nenhuma "
          "gerência, rota ou base de clientes), só Refrigerantes, agregado no servidor por gerência x supervisão x "
          "rota do cliente "
          f"(`{CM.ROTA}`) x rota da meta (`{CM.META_ROTA}`): Real = `{CM.VOL_MES}` do mês com os NF_STATUS do Vol "
          f"Real; Meta do dia = `{CM.META_RECUPERAVEL}` com DATA_MOVIMENTO = hoje. Contribuição = o que só o painel "
          "conta na gerência (+) ou só o SAC (−); resíduo = diferença − contribuições (perto de 0 = explicado). "
          "**Só relata: esta seção não muda o gerador.**")
    if not com_dia:
        rel.p("Meta do dia fora desta seção: " + ("a tela do SAC não traz MetaDia." if not tem_dia_sac else
                                                  "o painel não tem a meta do dia (fechamento ou consulta falhou)."))
    linhas, existentes = consultas_e7(cons, anomes, anomes_hoje, hoje, com_dia)
    candidatas = [c for c in CANDIDATAS_GC if all(col in existentes for col in c[1])]
    if not candidatas:
        rel.p("Nenhuma coluna de gerência do modelo de vendas no $metadata ("
              + ", ".join(f"`{col}`" for c in CANDIDATAS_GC for col in c[1]) + "): a E7 não pode ser calculada.")
        return
    medidas = [("real", "Real", [(l, numero(l.get(CM.VOL_MES))) for l in linhas["real"]
                                 if M.status_nf_real(l.get(CM.NF_STATUS)) and M.indicador_volume(l.get(CM.AGRUPADOR)) == K_REFRI],
                False)]
    if com_dia:
        medidas.append(("dia", "MetaDia", [(l, numero(l.get(CM.META_RECUPERAVEL))) for l in linhas["dia"]
                                           if M.indicador_volume(l.get(CM.AGRUPADOR)) == K_REFRI], True))
    vm = estado.get("vm") or fontes.carregar_volume_real(cons, anomes, estado["gcs"], None)
    if "eventuais" not in estado:
        incluir_eventuais(estado, vm)
    p = painel_e7(estado["gc_rota_painel"], rotas_do_painel(estado["clientes"])[1], linhas["base"])
    painel = {"real": defaultdict(float), "dia": defaultdict(float)}
    # Neutraliza, virtuais, rotas ocultas das EV* e ocultas no total do painel: por gerência (hipótese c) e por tipo
    tipos = {"real": defaultdict(float), "dia": defaultdict(float)}
    por_tipo = {"real": defaultdict(float), "dia": defaultdict(float)}
    for r, g in p.gc_rota.items():
        v_dia = (dia_painel or {}).get(r, {}).get(K_REFRI, 0.0)
        tipo = tipo_rota(r, p)
        for m, v in (("real", vm.real.get(r, {}).get(K_REFRI, 0.0)), ("dia", v_dia)):
            painel[m][g] += v
            if tipo:
                tipos[m][g] += v
                por_tipo[m][tipo] += v
    gcs_painel = set(estado["gcs"]) if CM.GC in existentes else None

    # qual gerência do modelo reproduz a tela do SAC (Σ |modelo − SAC| nas gerências do CSV)
    pontos = {}
    for m, campo, lin, _ in medidas:
        for i, cand in enumerate(candidatas):
            agg = defaultdict(float)
            for l, v in lin:
                g = cand[2](l)
                if g:
                    agg[g] += v
            pontos[(m, i)] = sum(abs(agg.get(g, 0.0) - s[campo]) for g, s in sac.items() if s[campo] is not None)
    escolhida = {m: min(range(len(candidatas)), key=lambda i: (pontos[(m, i)], i)) for m, *_ in medidas}
    rel.p(f"\nGerência do modelo que reproduz a tela do SAC (Σ |modelo − SAC| nas {len(sac)} gerências do CSV; "
          "a menor é usada abaixo):")
    rel.tabela(["gerência do modelo de vendas", "Real", "Meta do dia"],
               [[cand[0]] + [(f"**{_cx(pontos[(m, i)])} (usada)**" if escolhida[m] == i else _cx(pontos[(m, i)]))
                             if (m, i) in pontos else None for m in ("real", "dia")]
                for i, cand in enumerate(candidatas)])

    # escopo do painel: o Real vem das consultas por gerência agrupada do cliente; a meta do dia, sem filtro de gerência
    res = {m: contribuicoes([linha_modelo(l, candidatas[escolhida[m]], gcs_painel if m == "real" else None, v)
                             for l, v in lin], p, rota_meta)
           for m, _, lin, rota_meta in medidas}
    rec = {}
    for m, campo, *_ in medidas:
        for g, s in sac.items():
            rec[(m, g)] = reconciliar(painel[m][g] if g in set(p.gc_rota.values()) else None, s[campo],
                                      res[m].por_gc.get(g, {}))
    com_dif = [g for g in M.GC_NOMES if g in sac and any(
        rec[(m, g)][0] is not None and (_inteiro(painel[m][g]) != _inteiro(sac[g][campo])) for m, campo, *_ in medidas)]

    # hipóteses, somando as gerências do CSV
    def soma_hip(m, chave):
        return res[m].hipoteses.get(chave, 0.0) if m in res else None

    rel.p("\n**Hipóteses** (somando as gerências; cx = painel − SAC):")
    for m, campo, _, _ in medidas:
        tot = defaultdict(float)
        for g in sac:
            for (_, _, causa, _), v in res[m].por_gc.get(g, {}).items():
                tot[causa] += v
        rotulo = "Real" if m == "real" else "Meta do dia"
        rel.p(f"- {rotulo}, por causa: " + ("; ".join(f"{c_} ({_cx(v)} cx)" for c_, v in
                                                   sorted(tot.items(), key=lambda cv: -abs(cv[1])) if abs(v) >= 0.5)
                                         or "nenhuma"))
    for letra, texto in [
        ("a", "(a) rotas fora do painel que o SAC soma (SV.BL.*, INVALIDO/G*E/G*F/APE, sem cliente corrente e ativo e "
              "outras; os clientes das EV* entram pela rota oculta da gerência, ver (c))"),
        ("b", "(b) rota do painel atribuída a outra gerência no modelo (total deslocado; sai de uma, entra na outra)"),
        ("d", "(d) rota da meta ≠ rota do cliente (Real: cliente fora do painel com a meta numa rota do painel; meta "
              "do dia: meta numa rota fora do painel de cliente que está no painel)")]:
        rel.p(f"- {texto}: Real {_cx(soma_hip('real', letra))} cx"
              + (f" · Meta do dia {_cx(soma_hip('dia', letra))} cx" if com_dia else ""))
    fora_b = sum(abs(v) for r_ in res.values() for v in r_.fora_outra_gc.values())
    rel.p(f"- (b) clientes de rotas fora do painel cuja gerência no modelo difere da gerência da rota na base: "
          f"{_cx(fora_b)} cx (Real e Meta do dia; ver E7c).")
    veredito = defaultdict(int)
    for m, campo, *_ in medidas:
        for g, a in tipos[m].items():
            residuo = rec.get((m, g), (None, 0, None))[2]
            if abs(a) < 1 or residuo is None:
                continue
            veredito["o SAC também soma (resíduo < 1 cx)" if abs(residuo) < 1 else
                      "compatível com o SAC sem elas (resíduo = o valor delas)" if abs(residuo - a) < 1 else
                      "inconclusivo"] += 1

    def tipos_txt(m):
        return "; ".join(f"{t} {_cx(v)} cx" for t, v in sorted(por_tipo[m].items())) or "nenhuma"
    rel.p("- (c) Neutraliza, virtuais, rotas ocultas das EV* e supervisões ocultas entram no total do painel. Real: "
          + tipos_txt("real")
          + (". Meta do dia: " + tipos_txt("dia") if com_dia else "")
          + ". Gerência x medida com essas rotas: "
          + ("; ".join(f"{k}: {v}" for k, v in sorted(veredito.items())) or "nenhuma") + ".")

    # E7a. reconciliação
    rel.h3("E7a. Reconciliação por gerência (só as que têm diferença)")
    if not com_dif:
        rel.p("Nenhuma gerência com diferença contra a tela do SAC.")
    cab = ["GC", "Real painel", "Real SAC", "dif", "contribuições", "resíduo"]
    if com_dia:
        cab += ["Meta dia painel", "Meta dia SAC", "dif", "contribuições", "resíduo"]

    def bloco(m, g):
        if m not in res:
            return []
        dif, soma_c, residuo = rec[(m, g)]
        return [_cx(painel[m][g]) if dif is not None else None, _cx(sac[g]["Real" if m == "real" else "MetaDia"]),
                _cx(dif), _cx(soma_c), _cx(residuo)]

    linhas_a = [[g] + bloco("real", g) + (bloco("dia", g) if com_dia else []) for g in com_dif]
    tot = ["**todas as gerências do CSV**"]
    for m, campo, *_ in medidas:
        vals = [rec[(m, g)] for g in sac if rec[(m, g)][0] is not None]
        tot += [_cx(sum(painel[m][g] for g in sac if rec[(m, g)][0] is not None)),
                _cx(sum(sac[g][campo] for g in sac if rec[(m, g)][0] is not None)),
                _cx(sum(v[0] for v in vals)), _cx(sum(v[1] for v in vals)), _cx(sum(v[2] for v in vals))]
    rel.tabela(cab, linhas_a + [tot])

    # E7b. contribuições por rota
    rel.h3(f"E7b. Contribuições por rota (as {E7_MAX_LINHAS} maiores por gerência; códigos de rota e supervisão)")
    for g in com_dif:
        for m, campo, _, rota_meta in medidas:
            dif, soma_c, residuo = rec[(m, g)]
            if dif is None or (_inteiro(painel[m][g]) == _inteiro(sac[g][campo]) and not res[m].por_gc.get(g)):
                continue
            rel.p(f"\n**{g} · {'Real' if m == 'real' else 'Meta do dia'}** (dif {_cx(dif)} cx; contribuições "
                  f"{_cx(soma_c)}; resíduo {_cx(residuo)})")
            _tabela_contrib(rel, res[m].por_gc.get(g, {}), rota_meta)

    # E7c. deslocamentos entre gerências
    rel.h3("E7c. Deslocamentos entre gerências")
    desloc = defaultdict(lambda: [0.0, 0.0])
    for i, m in enumerate(("real", "dia")):
        for k, v in (res[m].deslocamentos.items() if m in res else ()):
            desloc[k][i] += v
    rel.p("Rotas do painel que o modelo de vendas atribui a outra gerência (o painel soma na gerência da rota; o "
          "SAC, na do modelo):")
    rel.tabela(["rota", "gerência no painel", "gerência no modelo", "Real (cx)", "Meta do dia (cx)"],
               [[_codigo(r) or "—", gp, gm, _n(v[0], 1), _n(v[1], 1) if com_dia else None]
                for (r, gp, gm), v in sorted(desloc.items(), key=lambda kv: -abs(kv[1][0]) - abs(kv[1][1]))]
               or [["nenhuma", "—", "—", None, None]])
    fora = defaultdict(lambda: [0.0, 0.0])
    for i, m in enumerate(("real", "dia")):
        for k, v in (res[m].fora_outra_gc.items() if m in res else ()):
            fora[k][i] += v
    rel.p("\nRotas fora do painel com clientes de outra gerência no modelo (a rota é de uma gerência na base; o SAC "
          "soma o cliente na gerência do modelo):")
    rel.tabela(["rota (fora do painel)", "gerência na base", "gerência no modelo", "causa", "Real (cx)",
                "Meta do dia (cx)"],
               [[_codigo(r) or "—", gb, gm, causa_fora_do_painel(r, p), _n(v[0], 1), _n(v[1], 1) if com_dia else None]
                for (r, gb, gm), v in sorted(fora.items(), key=lambda kv: -abs(kv[1][0]) - abs(kv[1][1]))]
               or [["nenhuma", "—", "—", "—", None, None]])
    entre = [sum(v[i] for (_, gp, gm), v in desloc.items() if {gp, gm} == {"G2", "G3"}) for i in (0, 1)]
    par = []
    for g in ("G2", "G3"):
        if ("real", g) in rec and rec[("real", g)][0] is not None:
            par.append(f"{g} Real {_explicado(rec[('real', g)][0], res['real'].por_gc.get(g, {}), rec[('real', g)][2])}")
    rel.p(f"\nPar G2/G3: deslocamento direto entre as duas = Real {_cx(entre[0])} cx"
          + (f", Meta do dia {_cx(entre[1])} cx" if com_dia else "") + ". " + " | ".join(par))

    # E7d. resumo
    rel.h3("E7d. Resumo por gerência")
    if not com_dif:
        rel.p("Nenhuma gerência com diferença.")
    for g in com_dif:
        partes = [f"{'Real' if m == 'real' else 'Meta do dia'} "
                  + _explicado(rec[(m, g)][0], res[m].por_gc.get(g, {}), rec[(m, g)][2]) for m, *_ in medidas]
        rel.p(f"- **{g}** · " + " · ".join(partes))


# ------------------------------------------------------------------ E8: descoberta do incentivo Todos a Bordo 3.0
# Campanha de cobertura de cervejas (mês atual). Só relata o que existe no Datasphere; nada muda no gerador.
E8_TERMOS = ("HEINEKEN", "EISENBAHN", "CERVEJ", "600")
E8_TERMOS_MARCA = ("HEINEKEN", "EISENBAHN")
E8_COLUNAS = re.compile(r"AGRUPADOR|MARCA|FAMILIA|EMBALAGEM|PRODUTO|SKU", re.I)
E8_MAX_VALORES, E8_MAX_ROTAS, E8_MAX_PARECIDOS, E8_MAX_COM = 20, 40, 10, 10
ROTA_T = re.compile(r"^T\d+$")   # rotas T07, T29...: sem meta de Heineken em quase todas as gerências (20/10)
FORA = "fora"   # coluna das rotas fora do painel
# itens da campanha: (nome, chave interna sugerida, agrupador sem acento/caixa/espaços/pontuação)
ITENS_INCENTIVO = [
    ("Cervejas", "INC CERVEJAS", "CERVEJAS"),
    ("Heineken", "INC HEINEKEN", "HEINEKEN"),
    ("Eisenbahn 600ml", "INC EISENBAHN 600ML", "EISENBAHN600ML"),
    ("Heineken 600ml", "INC HEINEKEN 600ML", "HEINEKEN600ML"),
    ("Cervejas 600ml Retornável", "INC CERVEJAS 600ML RET", "CERVEJAS600MLRETORNAVEL"),
]


def chave_texto(valor: object) -> str:
    """'Cervejas 600ml Retornável' -> 'CERVEJAS600MLRETORNAVEL' (sem acento, caixa, espaço ou pontuação)."""
    return re.sub(r"[^A-Z0-9]", "", normalizar(valor))


def contem_termo(valor: object, termos=E8_TERMOS) -> bool:
    """O valor contém algum dos termos (comparação sem acento e sem diferenciar caixa)?"""
    chave = chave_texto(valor)
    return any(chave_texto(t) in chave for t in termos)


def mapear_itens(venda: list[str], meta: list[str]) -> dict[str, dict]:
    """Item da campanha -> {venda, meta: agrupador exato ou None; parecidos: outros que começam igual}."""
    out = {}
    chaves = {c for _, _, c in ITENS_INCENTIVO}   # parecidos não repetem os outros itens
    for nome, _, chave in ITENS_INCENTIVO:
        def exato(valores):
            return next((v for v in valores if chave_texto(v) == chave), None)
        parecidos = sorted({v for v in list(venda) + list(meta)
                            if chave_texto(v).startswith(chave) and chave_texto(v) not in chaves}, key=chave_texto)
        out[nome] = {"venda": exato(venda), "meta": exato(meta), "parecidos": parecidos[:E8_MAX_PARECIDOS]}
    return out


def rotas_por_gc(gc_rota: dict[str, str]) -> dict[str, list[str]]:
    """Rotas do painel por gerência, sem as rotas ocultas dos clientes em EV* (não têm meta nem cobertura)."""
    out = defaultdict(list)
    for r, g in gc_rota.items():
        if r != M.rota_eventuais(g):
            out[g].append(r)
    return {g: sorted(rs, key=_ordem_rota) for g, rs in out.items()}


def _ordem_rota(r: str):
    """Ordem natural (111, 112, A11...), como o front."""
    return [int(p) if p.isdigit() else p for p in re.split(r"(\d+)", r)]


def clientes_por_gc(linhas: list[dict], col_valor: str, col_medida: str, gc_rota: dict[str, str]) -> dict:
    """{(valor, gerência ou FORA): {clientes com medida > 0}} pela rota do cliente."""
    out = defaultdict(set)
    for l in linhas:
        if numero(l.get(col_medida)) > 0:
            r = fontes._rota(l.get(CM.ROTA))
            out[(limpar(l.get(col_valor)), gc_rota.get(r, FORA))].add(limpar(l.get(CM.CLIENTE)))
    return dict(out)


def meta_por_rota(linhas: list[dict]) -> dict[tuple[str, str], float]:
    """{(agrupador, rota da meta): meta de cobertura}; o maior valor da rota, como o gerador (carregar_metas)."""
    out: dict = {}
    for l in linhas:
        r, v = fontes._rota(l.get(CM.META_ROTA)), limpar(l.get(CM.META_AGRUPADOR))
        if r and l.get(CM.META_COBERTURA) not in (None, ""):
            out[(v, r)] = max(out.get((v, r), 0.0), numero(l.get(CM.META_COBERTURA)))
    return out


def meta_por_gc(metas: dict, gc_rota: dict[str, str]) -> dict[tuple[str, str], list]:
    """{(agrupador, gerência ou FORA): [soma da meta, nº de rotas com meta > 0]}."""
    out = defaultdict(lambda: [0.0, 0])
    for (v, r), m in metas.items():
        if m > 0:
            t = out[(v, gc_rota.get(r, FORA))]
            t[0] += m
            t[1] += 1
    return dict(out)


def com_sem_meta(metas: dict, valor: str, rotas: dict[str, list[str]]) -> dict[str, tuple[list[str], list[str]]]:
    """{gerência: (rotas do painel com meta > 0 do agrupador, rotas sem)}."""
    return {g: ([r for r in rs if metas.get((valor, r), 0.0) > 0], [r for r in rs if metas.get((valor, r), 0.0) <= 0])
            for g, rs in rotas.items()}


def rota_normal(rota: str) -> bool:
    """Nem Neutraliza nem virtual (as duas ficam fora da divisão FULL x BARRACUDA)."""
    return rota not in M.NEUTRALIZA_ROTAS and rota not in M.VIRTUAIS_ROTAS


def portfolio(com: list[str], sem: list[str]) -> str | None:
    """Portfólio pela meta de Heineken (definição da Karen, 20/10/2026; BARRACUDA = filial com CD da Heineken):
    rota com meta = FULL, sem = BARRACUDA; supervisão ou gerência com as duas fica com a da maioria das rotas
    (SV.G2.1: 4 de 7 com meta = FULL). Empate fica sem informação (None)."""
    if not com and not sem:
        return "sem rotas"
    return "FULL" if len(com) > len(sem) else "BARRACUDA" if len(sem) > len(com) else None


def divisao_portfolio(com: list[str], sem: list[str], sv_rota: dict[str, str]) -> tuple[str | None, dict[str, tuple]]:
    """(portfólio da gerência, {supervisão: (portfólio, rotas com meta, rotas sem)}), só com as rotas normais;
    supervisões em ordem natural, rota sem supervisão no painel em '—'."""
    com, sem = [r for r in com if rota_normal(r)], [r for r in sem if rota_normal(r)]
    por_sv = defaultdict(lambda: ([], []))
    for i, rs in enumerate((com, sem)):
        for r in rs:
            por_sv[_codigo(sv_rota.get(r)) or "—"][i].append(r)
    return portfolio(com, sem), {s: (portfolio(*por_sv[s]),) + por_sv[s] for s in sorted(por_sv, key=_ordem_rota)}


def grupos_txt(por: dict[str, str | None], sep: str = "; ") -> str:
    """{gerência ou supervisão: portfólio} -> 'BARRACUDA: AP, G1; FULL: RV' (na ordem de entrada; empate fica fora)."""
    grupos = defaultdict(list)
    for k, t in por.items():
        if t:
            grupos[t].append(k)
    return sep.join(f"{t}: {', '.join(ks)}" for t, ks in sorted(grupos.items()))


def diferentes_da_gc(por_sv: dict[str, tuple], por_gc: dict[str, str | None]) -> list[tuple[str, str, str]]:
    """[(supervisão, portfólio, gerência)] das supervisões com portfólio diferente do da gerência (empate fica fora)."""
    return [(s, t, g) for s, (g, t) in por_sv.items() if t and por_gc[g] and t != por_gc[g]]


def _gcs_com_dados(gc_rota: dict[str, str]) -> list[str]:
    presentes = set(gc_rota.values())
    return [g for g in M.GC_NOMES if g in presentes]


def descoberta_incentivo(rel: Relatorio, cons: Consulta, estado: dict, anomes: str):
    """Seção E8: o que o Datasphere tem para a aba "Incentivo" (Todos a Bordo 3.0) no mês `anomes`."""
    gc_rota, gcs = estado["gc_rota_painel"], estado["gcs"]
    rotas = rotas_por_gc(gc_rota)
    colunas_gc = _gcs_com_dados(gc_rota)
    rel.p(f"Mês {anomes}, `{M.OBJ_META}`. Itens: " + "; ".join(n for n, *_ in ITENS_INCENTIVO) + ". Agrupador da venda "
          f"`{CM.AGRUPADOR}` (o de M.AGRUPADORES_COBERTURA), da meta `{CM.META_AGRUPADOR}`; cobertura realizada "
          f"`{CM.COB_MES}` > 0, sem NF cancelada (como o gerador); meta `{CM.META_COBERTURA}` (o maior valor por rota, "
          f"como o gerador). Gerência = a da rota no painel; '{FORA}' = rota fora do painel. Só nomes de agrupador e de "
          f"coluna, contagens e códigos de rota.")

    # E8a. agrupadores com os termos da campanha
    venda = sorted({limpar(l.get(CM.AGRUPADOR)) for l in cons.linhas(M.OBJ_META, [CM.AGRUPADOR, CM.COB_MES],
                                                                       eq(CM.ANOMES, anomes))
                    if contem_termo(l.get(CM.AGRUPADOR))}, key=chave_texto)
    meta = sorted({limpar(l.get(CM.META_AGRUPADOR)) for l in cons.linhas(M.OBJ_META, [CM.META_AGRUPADOR, CM.META_COBERTURA],
                                                                           eq(CM.META_ANOMES, anomes))
                   if contem_termo(l.get(CM.META_AGRUPADOR))}, key=chave_texto)
    cob = [l for ls in cons.em_paralelo(fontes._por_gerencia(
        M.OBJ_META, [CM.ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.COB_MES],
        e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, venda), M.FILTRO_SEM_NF_CANCELADA), gcs, None)).values()
        for l in ls] if venda else []
    metas = meta_por_rota(cons.linhas(M.OBJ_META, [CM.META_ROTA, CM.META_AGRUPADOR, CM.META_COBERTURA],
                                      e(eq(CM.META_ANOMES, anomes), ou(CM.META_AGRUPADOR, meta)))) if meta else {}
    cli = clientes_por_gc(cob, CM.AGRUPADOR, CM.COB_MES, gc_rota)
    mgc = meta_por_gc(metas, gc_rota)
    n_linhas = defaultdict(int)
    for l in cob:
        n_linhas[limpar(l.get(CM.AGRUPADOR))] += 1

    def clientes(v, gcs_=None):
        return len(set().union(*[s for (vv, g), s in cli.items() if vv == v and (gcs_ is None or g in gcs_)] or [set()]))

    rel.h3("E8a. Agrupadores com HEINEKEN, EISENBAHN, CERVEJ ou 600 (sem acento e sem diferenciar caixa)")
    todos = sorted(set(venda) | set(meta), key=chave_texto)
    rel.p(f"{len(venda)} agrupadores na venda e {len(meta)} na meta. Linhas = rota x cliente (agregado no servidor, uma "
          "consulta por gerência, como o gerador).")
    rel.tabela(["agrupador (como veio)", "na venda", "na meta", "linhas", "clientes com cobertura > 0",
                "META_COBERTURA (soma)", "rotas com meta > 0"],
               [[repr(v), "sim" if v in venda else "não", "sim" if v in meta else "não", n_linhas.get(v, 0),
                 clientes(v) if v in venda else None,
                 _n(sum(t[0] for (vv, _), t in mgc.items() if vv == v), 0) if v in meta else None,
                 sum(t[1] for (vv, _), t in mgc.items() if vv == v) if v in meta else None] for v in todos] or [["nenhum"] + [None] * 6])
    rel.p("\nClientes com cobertura > 0, por gerência:")
    rel.tabela(["agrupador"] + colunas_gc + [FORA],
               [[repr(v)] + [len(cli.get((v, g), ())) for g in colunas_gc + [FORA]] for v in venda] or [["nenhum"]])
    rel.p("\nMeta de cobertura por gerência (soma · rotas com meta > 0):")
    rel.tabela(["agrupador"] + colunas_gc + [FORA],
               [[repr(v)] + [(f"{_n(mgc[(v, g)][0], 0)} · {mgc[(v, g)][1]}" if (v, g) in mgc else "—")
                             for g in colunas_gc + [FORA]] for v in meta] or [["nenhum"]])

    # E8b. os 5 itens
    rel.h3("E8b. Os 5 itens da campanha nos agrupadores")
    mapa = mapear_itens(venda, meta)

    def situacao(m):
        return ("encontrado" if m["venda"] and m["meta"] else "só na venda" if m["venda"] else "só na meta"
                if m["meta"] else "**não encontrado**")
    rel.tabela(["item", "agrupador na venda", "agrupador na meta", "situação", "parecidos (outros agrupadores)"],
               [[n, repr(m["venda"]) if m["venda"] else None, repr(m["meta"]) if m["meta"] else None, situacao(m),
                 ", ".join(repr(p) for p in m["parecidos"]) or None] for n, m in mapa.items()])
    faltam = [n for n in ("Eisenbahn 600ml", "Heineken 600ml") if not mapa[n]["venda"]]
    if faltam:
        rel.p(f"\n{' e '.join(faltam)} sem agrupador na venda: colunas do $metadata com AGRUPADOR, MARCA, FAMILIA, "
              "EMBALAGEM, PRODUTO ou SKU (texto; sem as que identificam cliente) e os valores com HEINEKEN ou EISENBAHN "
              f"(até {E8_MAX_VALORES} por coluna):")
        linhas = []
        for col in sorted(set(cons.colunas(M.OBJ_META))):
            if not E8_COLUNAS.search(col) or COLUNAS_PROIBIDAS.search(col) or "CLIEN" in col.upper():
                continue
            tipo = cons.tipo(M.OBJ_META, col) if hasattr(cons, "tipo") else None
            if tipo and "String" not in tipo:
                continue
            try:
                vals = sorted({limpar(l.get(col)) for l in cons.linhas(M.OBJ_META, [col, CM.COB_MES], eq(CM.ANOMES, anomes))
                               if contem_termo(l.get(col), E8_TERMOS_MARCA)}, key=chave_texto)
            except Exception as erro:   # noqa: BLE001
                linhas.append([f"`{col}`", f"**não** ({type(erro).__name__})", None])
                continue
            mais = f" (+{len(vals) - E8_MAX_VALORES})" if len(vals) > E8_MAX_VALORES else ""
            linhas.append([f"`{col}`", "sim", (", ".join(repr(v) for v in vals[:E8_MAX_VALORES]) + mais) or "nenhum"])
        rel.tabela(["coluna", "aceita agregação no servidor", "valores com HEINEKEN ou EISENBAHN"],
                   linhas or [["nenhuma", None, None]])

    # E8c. meta por item
    rel.h3("E8c. Meta de cobertura por item (rotas do painel com e sem meta)")
    rel.p("Portfólio pela meta dos itens Heineken (definição de 20/10/2026: BARRACUDA = filial com CD da Heineken): rota "
          "com meta = FULL, sem meta = BARRACUDA; supervisão e gerência com as duas ficam com a classificação da maioria "
          "das rotas (ex.: SV.G2.1 com 4 de 7 rotas com meta = FULL); empate fica sem informação (—). Só as rotas normais "
          "contam (Neutraliza e virtuais ficam fora; nas listas, marcadas (N) e (V)).")
    sv_rota = estado.get("sv_rota_painel", {})
    divisao, divisao_sv, mudam_sem_t, rotas_t = {}, {}, {}, defaultdict(set)

    def marca(r):
        return (_codigo(r) or "—") + (" (N)" if r in M.NEUTRALIZA_ROTAS else " (V)" if r in M.VIRTUAIS_ROTAS else "")

    def lista(rs, n):
        return (", ".join(marca(r) for r in rs[:n]) + (f" (+{len(rs) - n})" if len(rs) > n else "")) or None

    for nome, _, _ in ITENS_INCENTIVO:
        v = mapa[nome]["meta"]
        if not v:
            rel.p(f"\n**{nome}**: sem agrupador na meta.")
            continue
        cs = com_sem_meta(metas, v, rotas)
        heineken = "HEINEKEN" in chave_texto(nome)
        soma = sum(m for (vv, _), m in metas.items() if vv == v and m > 0)
        rel.p(f"\n**{nome}** (`{v}`): meta na BAND {_n(soma, 0)}")
        cab = ["gerência", "soma da meta", "rotas com meta", "rotas sem meta"]
        if heineken:
            cab += ["portfólio (maioria das rotas normais)", "rotas normais com · sem meta", "supervisões (maioria)",
                    f"rotas com meta (gerência mista, até {E8_MAX_COM})", f"rotas sem meta (até {E8_MAX_ROTAS})"]
        linhas, mistas = [], []
        for g in colunas_gc:
            com, sem = cs.get(g, ([], []))
            linha = [g, _n(mgc.get((v, g), [0.0])[0], 0), len(com), len(sem)]
            if heineken:
                t, svs = divisao_portfolio(com, sem, sv_rota)
                divisao.setdefault(nome, {})[g] = t
                divisao_sv.setdefault(nome, {}).update({s: (g, x[0]) for s, x in svs.items()})
                n_com, n_sem = sum(len(x[1]) for x in svs.values()), sum(len(x[2]) for x in svs.values())
                # leitura sem as rotas T<nn> sem meta (observação do dado de 20/10)
                t_sem, svs_sem = divisao_portfolio(com, [r for r in sem if not ROTA_T.match(r)], sv_rota)
                rotas_t[nome] |= {r for r in sem if rota_normal(r) and ROTA_T.match(r)}
                mudam_sem_t.setdefault(nome, []).extend(
                    [f"{k} {a or 'sem informação'} → {b or 'sem informação'}"
                     for k, a, b in [(g, t, t_sem)] + [(s, x[0], svs_sem.get(s, ("sem rotas",))[0])
                                                       for s, x in svs.items()] if a != b])
                mistas += [[s, g, len(c), len(sm), x, lista(c, E8_MAX_COM), lista(sm, E8_MAX_COM)]
                           for s, (x, c, sm) in svs.items() if c and sm]
                linha += [t, f"{n_com} · {n_sem}", grupos_txt({s: x[0] for s, x in svs.items()}) or None,
                          lista(com, E8_MAX_COM) if n_com and n_sem else None, lista(sem, E8_MAX_ROTAS)]
            linhas.append(linha)
        if (v, FORA) in mgc:
            linhas.append([FORA, _n(mgc[(v, FORA)][0], 0), mgc[(v, FORA)][1], None] + ([None] * 5 if heineken else []))
        rel.tabela(cab, linhas)
        if heineken:
            rel.p(f"\nSupervisões com rotas normais com e sem meta de {nome} (portfólio pela maioria):")
            rel.tabela(["supervisão", "gerência", "com meta", "sem meta", "portfólio",
                        f"rotas com meta (até {E8_MAX_COM})", f"rotas sem meta (até {E8_MAX_COM})"],
                       mistas or [["nenhuma"] + [None] * 6])

    for nome, por_gc in divisao.items():
        rel.p(f"\nDivisão FULL x BARRACUDA pela meta de {nome} (maioria das rotas normais): "
              f"{grupos_txt(por_gc) or 'sem informação'}.")
        difs = [f"{s} {t} ({g} {por_gc[g]})" for s, t, g in diferentes_da_gc(divisao_sv[nome], por_gc)]
        rel.p(f"Supervisões com portfólio diferente do da gerência: {', '.join(difs) or 'nenhuma'}.")
        if rotas_t[nome]:
            ts = sorted(rotas_t[nome], key=_ordem_rota)
            rel.p(f"Observação do dado: as rotas T<nn> ({', '.join(_codigo(r) or '—' for r in ts)}) estão sem meta de "
                  f"{nome} em {len({gc_rota[r] for r in ts})} gerências e contam como BARRACUDA; sem elas, "
                  + (f"muda: {', '.join(mudam_sem_t[nome])}." if mudam_sem_t[nome] else "nenhuma classificação muda."))

    # E8d. online de hoje
    rel.h3("E8d. Online de hoje (WF Online, 'Inc. e Exp.') por item")
    achados = {n: m["venda"] for n, m in mapa.items() if m["venda"]}
    on = [l for ls in cons.em_paralelo(fontes._por_gerencia(
        M.OBJ_META, [CM.ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.COB_ONLINE],
        e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, list(achados.values())), M.FILTRO_PEDIDOS_ONLINE,
          eq(CM.FONTE, "WF Online")), gcs, None)).values() for l in ls] if achados else []
    cli_on = clientes_por_gc(on, CM.AGRUPADOR, CM.COB_ONLINE, gc_rota)
    na_consulta = {normalizar(a) for a in M.AGRUPADORES_CONSULTA_VENDAS}
    rel.p(f"Clientes com `{CM.COB_ONLINE}` > 0 hoje. A consulta de vendas do gerador filtra "
          "M.AGRUPADORES_CONSULTA_VENDAS e só vira online por indicador o agrupador de M.AGRUPADORES_COBERTURA.")
    rel.tabela(["item", "agrupador", "a consulta do gerador traz?", "vira indicador no gerador?"] + colunas_gc
               + [FORA, "BAND"],
               [[n, repr(v), "sim" if normalizar(v) in na_consulta else "**não**",
                 M.indicador_cobertura(v) or "**não**"]
                + [len(cli_on.get((v, g), ())) for g in colunas_gc + [FORA]]
                + [len(set().union(*[s for (vv, _), s in cli_on.items() if vv == v] or [set()]))]
                for n, v in achados.items()] or [["nenhum item encontrado"] + [None] * (len(colunas_gc) + 5)])
    for n, v in achados.items():
        if M.indicador_cobertura(v):
            continue
        rel.p(f"- {n} (`{v}`): faltaria entrar em M.AGRUPADORES_COBERTURA com uma chave (ex.: "
              f"{next(c for nn, c, _ in ITENS_INCENTIVO if nn == n)}); isso o leva à consulta de vendas (cobertura do "
              "mês e online de hoje), à de metas (carregar_metas) e ao online por indicador; depois, a chave numa aba "
              "ou grupo de exibição (hoje GROUPS/COV_GRUPO não têm aba de incentivo). Rota sem meta fica com o "
              "indicador indisponível (regra atual de indicador_cobertura).")

    # E8e. realizado
    rel.h3("E8e. Clientes distintos com cobertura realizada > 0, por item e gerência")
    rel.tabela(["item", "agrupador"] + colunas_gc + [FORA, "BAND"],
               [[n, repr(v)] + [len(cli.get((v, g), ())) for g in colunas_gc + [FORA]] + [clientes(v)]
                for n, v in achados.items()] or [["nenhum item encontrado"] + [None] * (len(colunas_gc) + 3)])

    # E8f. proposta
    rel.h3("E8f. Proposta de mapeamento para a aba Incentivo")
    linhas = []
    for nome, chave, _ in ITENS_INCENTIVO:
        m = mapa[nome]
        v = m["venda"] or m["meta"]
        n_meta = sum(1 for (vv, _), x in metas.items() if vv == m["meta"] and x > 0) if m["meta"] else 0
        n_on = len(set().union(*[s for (vv, _), s in cli_on.items() if vv == m["venda"]] or [set()])) if m["venda"] else 0
        obs = []
        if m["venda"] and M.indicador_cobertura(m["venda"]):
            obs.append(f"já é o indicador {M.indicador_cobertura(m['venda'])} do painel")
        if m["venda"] and m["meta"] and m["venda"] != m["meta"]:
            obs.append(f"grafia diferente na meta ({m['meta']!r})")
        if not m["venda"] or not m["meta"]:
            obs.append("sem agrupador na " + ("venda" if not m["venda"] else "meta"))
        if m["parecidos"]:
            obs.append("também existe: " + ", ".join(repr(p) for p in m["parecidos"][:3]))
        if nome in divisao:
            difs = [f"{s} {t}" for s, t, _ in diferentes_da_gc(divisao_sv[nome], divisao[nome])]
            obs.append("portfólio (maioria das rotas normais) " + grupos_txt(divisao[nome], " / ")
                       + (f" (supervisões diferentes da gerência: {', '.join(difs)})" if difs else ""))
        linhas.append([nome, repr(v) if v else "**não encontrado**", chave,
                       f"sim ({n_meta} rotas)" if n_meta else "não",
                       f"sim ({n_on} clientes hoje)" if n_on else ("não hoje" if m["venda"] else "não"),
                       "; ".join(obs) or None])
    rel.tabela(["item", "agrupador no Datasphere", "chave interna sugerida", "tem meta?", "tem online?", "observações"],
               linhas)


# ------------------------------------------------------------------ E9: SEM_COMPRA_MES (do payload gerado)
# Roda depois do gerar.py, sobre o payload.json que ele gravou (workflow: --e9 PAYLOAD). Só contagens e códigos de
# rota e gerência: nunca nomes nem códigos de clientes.
E9_MAX_ROTAS = 40           # rotas listadas por motivo (as demais só contadas)
LIMITE_PAYLOAD_MB = 8.0     # limite de atenção do payload (E6)


def conta_sem_compra_mes(payload: dict) -> dict:
    """Por gerência (ordem do GC_ATIVAS) e no total: rotas, rotas com lista, soma dos tamanhos de SEM_COMPRA_MES, soma de
    semCompra, rotas com tamanho diferente de semCompra e rotas com SEM_COMPRA_HOJE fora do SEM_COMPRA_MES.
    Todas as rotas do DATA (Neutraliza, virtuais e as ocultas das EV* também: as listas seguem as do SEM_COMPRA_HOJE)."""
    scm = payload.get("SEM_COMPRA_MES") or {}
    sch = payload.get("SEM_COMPRA_HOJE") or {}
    por_gc: dict[str, dict] = {}
    for gc, svs in (payload.get("DATA") or {}).items():
        g = por_gc.setdefault(gc, {"rotas": 0, "com_lista": 0, "lista": 0, "semCompra": 0, "hoje": 0,
                                   "diverge": [], "fora": []})
        for rotas in svs.values():
            for r, d in rotas.items():
                lista, hoje, n = scm.get(r), sch.get(r) or [], d.get("semCompra")
                g["rotas"] += 1
                g["com_lista"] += lista is not None
                g["lista"] += len(lista or [])
                g["semCompra"] += n or 0
                g["hoje"] += len(hoje)
                if (None if lista is None else len(lista)) != n:
                    g["diverge"].append(r)
                if not set(hoje) <= set(lista or []):
                    g["fora"].append(r)
    ordem = [gc for gc in payload.get("GC_ATIVAS") or [] if gc in por_gc] + sorted(set(por_gc) - set(payload.get("GC_ATIVAS") or []))
    total = {"rotas": 0, "com_lista": 0, "lista": 0, "semCompra": 0, "hoje": 0, "diverge": [], "fora": []}
    for gc in ordem:
        for k, v in por_gc[gc].items():
            total[k] += v
    return {"ordem": ordem, "por_gc": por_gc, "total": total}


def peso_sem_compra_mes(payload: dict) -> tuple[int, int, float, float]:
    """(bytes do payload, bytes sem a chave SEM_COMPRA_MES, segundos para serializar com e sem a chave)."""
    from gerador.saida import serializar
    sem = {k: v for k, v in payload.items() if k != "SEM_COMPRA_MES"}
    t0 = time.monotonic()
    com_b = len(serializar(payload))
    t1 = time.monotonic()
    sem_b = len(serializar(sem))
    t2 = time.monotonic()
    return com_b, sem_b, t1 - t0, t2 - t1


def secao_sem_compra_mes(rel: Relatorio, payload: dict | None, duracao_gerar: float | None = None) -> None:
    """Seção E9: SEM_COMPRA_MES (clientes do roster sem compra no mês) do payload que o gerar.py gravou."""
    inicio = time.monotonic()
    if payload is None:
        rel.p("payload.json não gerado (o gerar.py falhou ou reprovou na validação): E9 sem dados.")
        return
    if "SEM_COMPRA_MES" not in payload:
        rel.p("payload.json sem a chave SEM_COMPRA_MES (gerado por uma versão anterior do gerador?).")
        return
    if payload.get("FECHAMENTO"):
        rel.p(f"Fechamento do mês: as listas são de {payload.get('MES_LABEL')} (mês fechado), como semCompra.")
    c = conta_sem_compra_mes(payload)

    def linha(nome, g):
        return [nome, g["rotas"], g["com_lista"], _n(g["lista"], 0), _n(g["semCompra"], 0),
                _n(g["lista"] - g["semCompra"], 0), len(g["diverge"]), _n(g["hoje"], 0), len(g["fora"])]
    rel.p("Por gerência (todas as rotas do payload, inclusive Neutraliza, virtuais e as ocultas das EV*):")
    rel.tabela(["gerência", "rotas", "rotas com lista", "Σ tamanho das listas", "Σ semCompra", "diferença",
                "rotas com divergência", "Σ SEM_COMPRA_HOJE", "rotas com SEM_COMPRA_HOJE fora"],
               [linha(gc, c["por_gc"][gc]) for gc in c["ordem"]] + [linha("TOTAL BAND", c["total"])])
    t = c["total"]
    if t["diverge"]:
        rel.p(f"\n**Divergência** (tamanho da lista ≠ semCompra) em {len(t['diverge'])} rota(s): "
              + ", ".join(t["diverge"][:E9_MAX_ROTAS]) + (" …" if len(t["diverge"]) > E9_MAX_ROTAS else ""))
    else:
        rel.p("\nTamanho da lista = semCompra em todas as rotas (sem divergência).")
    if t["fora"]:
        rel.p(f"**SEM_COMPRA_HOJE fora do SEM_COMPRA_MES** em {len(t['fora'])} rota(s): "
              + ", ".join(t["fora"][:E9_MAX_ROTAS]) + (" …" if len(t["fora"]) > E9_MAX_ROTAS else ""))
    else:
        rel.p("SEM_COMPRA_HOJE contido no SEM_COMPRA_MES em todas as rotas.")
    com_b, sem_b, t_com, t_sem = peso_sem_compra_mes(payload)
    rel.p(f"\nTamanho: payload {com_b / 1e6:.2f} MB; sem a chave {sem_b / 1e6:.2f} MB; a chave acrescenta "
          f"{(com_b - sem_b) / 1e3:.1f} KB ({(com_b - sem_b) / max(1, sem_b) * 100:.2f}%)"
          + (f". **Acima do limite de atenção de {LIMITE_PAYLOAD_MB:.0f} MB.**" if com_b / 1e6 > LIMITE_PAYLOAD_MB
             else f" (limite de atenção: {LIMITE_PAYLOAD_MB:.0f} MB)."))
    rel.p(f"Tempo: serializar o payload {t_com * 1000:.0f} ms com a chave e {t_sem * 1000:.0f} ms sem; esta seção "
          f"{(time.monotonic() - inicio) * 1000:.0f} ms"
          + (f"; gerar.py completo {duracao_gerar:.0f} s (antes da chave: 84 s em 20/10/2026)." if duracao_gerar
             else "; gerar.py completo: ver a seção 10."))


# ------------------------------------------------------------------ E11: MES_ANTERIOR do payload gerado
# Roda depois do gerar.py (workflow: --e11 PAYLOAD, sem rede), sobre o payload que ele gravou e o resumo da E10 (ARQ_E10,
# gravado pela parte com rede do mesmo workflow). Só totais, contagens e códigos de rota e gerência: nunca clientes.
LIMITE_GERAR_S = 120        # tempo total do gerar.py (meta)
TOL_E11 = 0.5               # caixas: diferença aceita além do arredondamento de 1 casa por rota


def _rotas_gc(payload: dict) -> dict[str, str]:
    """{rota: gerência} de todas as rotas do DATA (Neutraliza, virtuais e as ocultas das EV* inclusive)."""
    return {r: gc for gc, svs in (payload.get("DATA") or {}).items() for rotas in svs.values() for r in rotas}


def soma_chave(ma: dict, rotas=None) -> dict[str, list]:
    """{VOL: [Real, Meta, rotas com o indicador]} somando os pares da chave (só os não nulos) nas `rotas` (todas)."""
    out = {k: [0.0, 0.0, 0] for k in ma.get("IND") or []}
    for r, vals in (ma.get("ROTAS") or {}).items():
        if rotas is not None and r not in rotas:
            continue
        for k, par in zip(ma.get("IND") or [], vals or []):
            if par is not None:
                out[k][0] += par[0]
                out[k][1] += par[1]
                out[k][2] += 1
    return out


def real_hoje_gc(payload: dict, k: str) -> dict[str, list]:
    """{gerência: [Real, Meta, rotas]} do macro `k` no payload, como o card (só as rotas com o indicador) + 'BAND'."""
    out: dict = {}
    for gc, svs in (payload.get("DATA") or {}).items():
        for rotas in svs.values():
            for d in rotas.values():
                b = (d.get("indicators") or {}).get(k) or {}
                if b.get("unavailable", True) or b.get("meta") is None:
                    continue
                for g in (gc, "BAND"):
                    t = out.setdefault(g, [0.0, 0.0, 0])
                    t[0] += b.get("real") or 0.0
                    t[1] += b["meta"]
                    t[2] += 1
    return out


def reconcilia(ma: dict, ref: dict, rotas_gc: dict[str, str]) -> dict[str, dict[str, float]]:
    """Por macro: o Real da chave contra a consulta direta da E10 (todas as linhas por rota do cliente), separando o que
    fica fora da chave: rotas do painel sem o indicador no mês anterior (sem meta e sem Real; com Real entram com meta 0),
    EV* (na rota oculta ou fora dela) e rotas fora do painel. resíduo = consulta direta - (na chave pelas rotas + EV* na rota oculta + o que fica fora)."""
    real, ev = ref.get("REAL_ROTA") or {}, ref.get("EV") or {}
    eventuais = {r for r in (ma.get("ROTAS") or {}) if r.endswith("-EV")}
    ocultas = {r[:-3] for r in eventuais}
    ind, rotas = ma.get("IND") or [], ma.get("ROTAS") or {}
    out = {}
    for i, k in enumerate(ind):
        t = {"chave": sum(p[0] for vs in rotas.values() for p in [vs[i]] if p), "direta": 0.0, "nas_rotas": 0.0,
             "sem_meta": 0.0, "ev_oculta": 0.0, "ev_fora": 0.0, "fora": 0.0}
        for r, ks in real.items():
            v = ks.get(k, 0.0)
            t["direta"] += v
            if r in rotas and r not in eventuais:
                t["nas_rotas" if rotas[r][i] is not None else "sem_meta"] += v
            elif M.rota_eventual(r):
                pass                                 # entra pela gerência comercial (EV), abaixo
            else:
                t["fora"] += v
        ev_total = sum(v for r, ks in real.items() if M.rota_eventual(r) for kk, v in ks.items() if kk == k)
        for g, ks in ev.items():
            v = ks.get(k, 0.0)
            par = rotas.get(M.rota_eventuais(g), [None] * len(ind))[i] if g in ocultas else None
            t["ev_oculta" if par is not None else "ev_fora"] += v
        # EV* sem gerência comercial do painel ou sem rota da meta
        t["ev_fora"] += ev_total - sum(ks.get(k, 0.0) for ks in ev.values())
        t["residuo"] = t["direta"] - (t["nas_rotas"] + t["sem_meta"] + t["ev_oculta"] + t["ev_fora"] + t["fora"])
        t["dif_chave"] = t["chave"] - (t["nas_rotas"] + t["ev_oculta"])
        out[k] = t
    return out


def secao_mes_anterior_payload(rel: Relatorio, payload: dict | None, ref: dict | None = None,
                               tempos: dict | None = None, duracao_gerar: float | None = None) -> None:
    """Seção E11: a chave MES_ANTERIOR do payload que o gerar.py gravou, contra a E10 (`ref`, o ARQ_E10)."""
    tempos = tempos or {}
    if payload is None:
        rel.p("payload.json não gerado (o gerar.py falhou ou reprovou na validação): E11 sem dados.")
        return
    ma = payload.get(M.CHAVE_MES_ANTERIOR)
    if ma is None:
        motivo = ("sem dia útil fechado (DIA_ONTEM = 0): a chave não é gerada" if not payload.get("DIA_ONTEM") else
                  "consulta do mês anterior falhou ou passou do limite (ver o aviso no log do gerar.py), ou payload de "
                  "uma versão anterior do gerador")
        rel.p(f"payload.json sem a chave {M.CHAVE_MES_ANTERIOR}: {motivo}.")
        if tempos.get("mes_anterior_s") is not None:
            rel.p(f"Consultas do mês anterior: {tempos['mes_anterior_s']:.1f} s (limite {M.MES_ANTERIOR_LIMITE_S} s).")
        return
    rotas_gc = _rotas_gc(payload)
    ind, rotas = ma.get("IND") or [], ma.get("ROTAS") or {}
    lab = ma.get("MES_LABEL")
    rel.p(f"Chave do payload: {lab}, dia útil {ma.get('DIA_UTIL')} de {ma.get('TOTAL_DIAS_UTEIS')}, corte "
          f"{ma.get('DATA_CORTE')}, FECHADO = {str(bool(ma.get('FECHADO'))).lower()}; IND = "
          + ", ".join(f"`{k}`" for k in ind) + ". Mês do payload: " + str(payload.get("MES_LABEL"))
          + (" (fechamento)" if payload.get("FECHAMENTO") else "") + f", DIA_ONTEM {payload.get('DIA_ONTEM')}.")
    if ref is None:
        rel.p("Sem o resumo da E10 (`" + ARQ_E10 + "`, gravado pela parte com rede do workflow): (a), (b) e (c) só com o "
              "lado do payload.")
    elif ref.get("DATA_CORTE") != ma.get("DATA_CORTE"):
        rel.p(f"**Corte diferente**: E10 {ref.get('DATA_CORTE')} x chave {ma.get('DATA_CORTE')} (o relatório e o "
              "gerar.py rodaram com datas diferentes?).")

    # (a) Real de cada macro: chave x consulta direta x curva diária
    rel.h3("E11a. Real de cada macro: chave x consulta direta (E10) x curva diária")
    if ref and ref.get("REAL_ROTA") is not None:
        rec = reconcilia(ma, ref, rotas_gc)
        rel.p("Consulta direta = Vol Real com o filtro de data por rota do cliente (todas as linhas). Fica fora da chave: "
              "rota do painel sem o indicador no mês anterior (sem meta e sem Real, como o card), EV* sem a rota oculta de hoje (ou sem "
              "gerência comercial do painel) e rota fora do painel. 'chave - (rotas + EV*)' deve ser só arredondamento.")
        rel.tabela(["macro", "chave (todas as rotas)", "consulta direta", "nas rotas da chave", "EV* na rota oculta",
                    "rotas sem o indicador (fora)", "EV* fora", "fora do painel", "resíduo", "chave - (rotas + EV*)"],
                   [[M.LABELS.get(k, k), _n(t["chave"]), _n(t["direta"]), _n(t["nas_rotas"]), _n(t["ev_oculta"]),
                     _n(t["sem_meta"]), _n(t["ev_fora"]), _n(t["fora"]), _n(round(t["residuo"], 1) or 0.0),
                     _n(round(t["dif_chave"], 1) or 0.0)]
                    for k, t in rec.items()])
        lim = TOL_E11 + 0.05 * len(rotas)
        ok = all(abs(t["dif_chave"]) <= lim and abs(t["residuo"]) <= TOL_E11 for t in rec.values())
        rel.p("\n" + ("**Bate**: o Real da chave é o da consulta direta nas rotas da chave (+ EV* na rota oculta) em todos "
                      "os macros." if ok else "**Não bate** em algum macro (ver a tabela)."))
        direta = sum(t["direta"] for t in rec.values())
        curva = ref.get("CURVA_ATE_CORTE")
        if curva is not None:
            igual = abs(direta - curva) <= TOL_FILTRO * max(abs(curva), 1.0)
            rel.p(f"Consulta direta (5 macros, BAND) {_n(direta, 0)} x curva diária até o corte {_n(curva, 0)}: "
                  + ("**igual**." if igual else "**difere**."))
    else:
        rel.tabela(["macro", "chave (todas as rotas)", "rotas com o indicador"],
                   [[M.LABELS.get(k, k), _n(t[0]), t[2]] for k, t in soma_chave(ma).items()])

    # (b) e (c) Refrigerantes por gerência
    rel.h3(f"E11b/c. {M.LABELS[K_REFRI]} por gerência: chave x E10d e Real de hoje (payload) x E10d")
    por_gc = {gc: soma_chave(ma, {r for r, g in rotas_gc.items() if g == gc}).get(K_REFRI) for gc in
              (payload.get("GC_ATIVAS") or [])}
    por_gc["BAND"] = soma_chave(ma).get(K_REFRI)
    hoje = real_hoje_gc(payload, K_REFRI)
    refri = (ref or {}).get("REFRI_GC") or {}

    def ig(a, b):
        return None if a is None or b is None else ("ok" if abs(a - b) <= TOL_E11 + 0.05 * len(rotas) else "**difere**")
    linhas, difs = [], 0
    for g, t in por_gc.items():
        a = t if t and t[2] else None
        e10 = (refri.get(g) or {}).get("ant")
        e10r = (refri.get(g) or {}).get("ref")
        h = hoje.get(g)
        pa = a[0] / a[1] * 100 if a and a[1] else None
        ph = h[0] / h[1] * 100 if h and h[1] else None
        conf = [ig(a and a[0], e10 and e10[0]), ig(a and a[1], e10 and e10[1]), ig(h and h[0], e10r and e10r[0])]
        difs += sum(1 for x in conf if x == "**difere**")
        linhas.append([g, _n(a[0], 0) if a else None, _n(e10[0], 0) if e10 else None, conf[0],
                       _n(a[1], 0) if a else None, _n(e10[1], 0) if e10 else None, conf[1], _pct2(pa, 100),
                       _n(h[0], 0) if h else None, _n(e10r[0], 0) if e10r else None, conf[2], _pct2(ph, 100),
                       _sinal(None if pa is None or ph is None else ph - pa, 1),
                       _sinal((h[0] / a[0] - 1) * 100 if a and h and a[0] else None, 1, "%")])
    rel.tabela(["gerência", f"Real {lab} (chave)", "E10d", "", f"Meta {lab} (chave)", "E10d", "", f"% {lab}",
                f"Real {payload.get('MES_LABEL')} (payload)", "E10d", "", f"% {payload.get('MES_LABEL')}", "Δ p.p.",
                "Δ Real"], linhas)
    if ref:
        rel.p("\n" + ("Chave e payload iguais à E10d em todas as gerências." if not difs else
                      f"**{difs} diferença(s)** contra a E10d (ver a tabela)."))

    # (d) tamanho
    rel.h3("E11d. Tamanho")
    from gerador.saida import serializar
    total_b = len(serializar(payload))
    chave_b = peso_chave(ma)
    rel.p(f"Chave {chave_b / 1e3:.1f} KB; payload {total_b / 1e6:.2f} MB"
          + (f" **(acima do limite de atenção de {LIMITE_PAYLOAD_MB:.0f} MB)**" if total_b / 1e6 > LIMITE_PAYLOAD_MB
             else f" (limite de atenção: {LIMITE_PAYLOAD_MB:.0f} MB)") + "; a E10 estimou +19 KB.")

    # (e) tempo
    rel.h3("E11e. Tempo do gerador")
    s_ma, espera = tempos.get("mes_anterior_s"), tempos.get("mes_anterior_espera_s")
    rel.p("Consultas do mês anterior (em paralelo com as do mês): "
          + (f"{s_ma:.1f} s (limite {M.MES_ANTERIOR_LIMITE_S} s)" if s_ma is not None else "não informado")
          + "; espera depois das consultas do mês (o que a chave atrasou): "
          + (f"{espera:.1f} s" if espera is not None else "não informado")
          + "; gerar.py completo: " + (f"{duracao_gerar:.0f} s (meta: abaixo de {LIMITE_GERAR_S} s"
                                      + ("; **acima**" if duracao_gerar >= LIMITE_GERAR_S else "") + ")"
                                      if duracao_gerar else "ver a seção 10") + ". Antes da chave: ~64 s (21/10/2026).")

    # (f) rotas
    rel.h3("E11f. Rotas")
    no_payload = set(rotas_gc)
    faltam = sorted(no_payload - set(rotas), key=_ordem_rota)
    sobram = sorted(set(rotas) - no_payload, key=_ordem_rota)
    todas_null = sorted((r for r, vs in rotas.items() if all(v is None for v in vs)), key=_ordem_rota)
    alguma_null = sum(1 for vs in rotas.values() if any(v is None for v in vs))
    ev = sorted(r for r in rotas if r in set(payload.get("EVENTUAIS_ROTAS") or []))
    rel.tabela(["", "rotas"], [
        ["no payload (DATA)", len(no_payload)], ["na chave", len(rotas)],
        ["do payload fora da chave", f"{len(faltam)}" + (f" ({_rotas_txt(faltam)})" if faltam else "")],
        ["na chave fora do payload", f"{len(sobram)}" + (f" ({_rotas_txt(sobram)})" if sobram else "")],
        ["sem nenhum indicador no mês anterior (todos null)", f"{len(todas_null)}"
         + (f" ({_rotas_txt(todas_null)})" if todas_null else "")],
        ["com algum indicador null", alguma_null],
        ["ocultas das EV* (Real das rotas EV*)", f"{len(ev)}" + (f" ({_rotas_txt(ev)})" if ev else "")]])
    if ref and ref.get("EV"):
        sem = sorted(g for g in ref["EV"] if M.rota_eventuais(g) not in rotas)
        if sem:
            rel.p(f"\nGerências com Real de rotas EV* em {lab} sem a rota oculta hoje (fica fora da chave): "
                  + ", ".join(sem) + ".")

    # (g) caso
    rel.h3("E11g. Caso do calendário")
    if ma.get("FECHADO"):
        caso = f"fechamento: {payload.get('MES_LABEL')} fechado contra {lab} inteiro (corte = último dia)"
    elif (ma.get("DIA_UTIL") or 0) < (payload.get("DIA_ONTEM") or 0):
        caso = (f"mês limitado: DIA_ONTEM {payload.get('DIA_ONTEM')} > {ma.get('TOTAL_DIAS_UTEIS')} dias úteis de {lab} "
                "(vale ele inteiro)")
    else:
        caso = f"normal: dia útil {ma.get('DIA_UTIL')} de {lab}"
    rel.p(f"**{caso}**." + (f" E10: {ref.get('CASO')}." if ref else ""))



# ------------------------------------------------------------------ E12: Neg de hoje (negHoje)
# Parte com rede (no relatório, depois da comparação): a consulta nova (META_NEG com DATA_MOVIMENTO = hoje, pela rota da
# curva) e a regra do gerador por caso (modelo.neg_hoje), com o caso exato de cada rota x macro; grava ARQ_E12.
# Parte do payload (--e12 PAYLOAD, também junto da --e11, sem rede): o campo negHoje que o gerar.py gravou, o tamanho
# antes x depois e a diferença contra o ARQ_E12. Só totais, contagens e códigos de rota e gerência: nunca clientes.
ARQ_E12 = "e12_neg_hoje.json"
E12_CASOS = [modelo.DIRETO, modelo.CURVA, modelo.SEM_CURVA, modelo.SEM_META_ROTA, modelo.SEM_META, "ev", "null"]
E12_ROTULO = {modelo.DIRETO: "DIRETO", modelo.CURVA: "CURVA", modelo.SEM_CURVA: "SEM_CURVA",
              modelo.SEM_META_ROTA: "SEM_META_ROTA", modelo.SEM_META: "SEM_META", "ev": "EV*", "null": "null"}
E12_MAX_ROTAS = 40
TOL_E12 = 0.1               # caixas: arredondamento de 1 casa (como validacao.TOL_NEG_HOJE)


def violacao_neg_hoje(nh: float | None, nr: float | None) -> bool:
    """negHoje < 0 ou > negRestante (com a tolerância do arredondamento); null não viola."""
    return nh is not None and (nh < -TOL_E12 or (nr is not None and nh > nr + TOL_E12))


def soma_neg_hoje(itens: list[tuple], ordem: list[str]) -> dict:
    """itens = (gerência, macro, rota, caso, negHoje, negRestante); caso None = desconhecido (payload); negHoje None
    conta como "null".
    Devolve {(gc|'BAND', macro): {nh, nr, n_nh, casos: {caso: n}, viola: [rotas]}} na ordem das gerências."""
    out: dict = {}
    for gc, k, r, caso, nh, nr in itens:
        for g in (gc, "BAND"):
            a = out.setdefault((g, k), {"nh": 0.0, "nr": 0.0, "n_nh": 0, "casos": defaultdict(int), "viola": []})
            a["casos"][caso if nh is not None else "null"] += 1
            a["nr"] += nr or 0.0
            if nh is not None:
                a["nh"] += nh
                a["n_nh"] += 1
            if violacao_neg_hoje(nh, nr):
                a["viola"].append(r)
    gcs = [g for g in ordem if any((g, k) in out for k in VOL)] + ["BAND"]
    return {(g, k): out[(g, k)] for g in gcs for k in VOL if (g, k) in out}


def _tabela_e12(rel: Relatorio, somas: dict, com_casos: bool) -> list[str]:
    cab = ["gerência", "macro", "Σ negHoje", "Σ negRestante", "% (negHoje / negRestante)"]
    cab += [E12_ROTULO[c] for c in E12_CASOS] if com_casos else ["com negHoje", "null"]
    cab += ["violações"]
    linhas, viola = [], []
    for (g, k), a in somas.items():
        lin = [f"**{g}**" if g == "BAND" else g, M.LABELS[k], _n(a["nh"]) if a["n_nh"] else None, _n(a["nr"]),
               _pct2(a["nh"], a["nr"]) if a["n_nh"] else None]
        lin += [a["casos"].get(c, 0) for c in E12_CASOS] if com_casos else [a["n_nh"], a["casos"].get("null", 0)]
        lin.append(len(a["viola"]))
        linhas.append(lin)
        if g != "BAND":
            viola += [f"{r}/{M.LABELS[k]}" for r in a["viola"]]
    rel.tabela(cab, linhas)
    if viola:
        rel.p(f"\n**Violações** (negHoje < 0 ou > negRestante, tolerância {TOL_E12} cx) em {len(viola)} rota(s) x macro: "
              + ", ".join(viola[:E12_MAX_ROTAS]) + (" …" if len(viola) > E12_MAX_ROTAS else ""))
    else:
        rel.p("\nSem violações: 0 <= negHoje <= negRestante em todas as rotas x macro com o campo.")
    return viola


def neg_hoje_conferencia(rel: Relatorio, cons: Consulta, estado: dict, anomes: str, hoje: date) -> None:
    """E12 com rede: a Neg de hoje pela regra do gerador, com o caso exato (calc da comparação) e o tempo da consulta."""
    cal = estado["cal_ref"]
    if cal.fechamento or not cal.hoje_util:
        rel.p("Fechamento do mês ou dia não útil: o gerador nem consulta a META_NEG de hoje; negHoje = null em todas as "
              "rotas.")
        return
    if "calc" not in estado:
        rel.p("Sem a comparação (seção 3): E12 sem os casos.")
        return
    col = CM.META_ROTA if estado["fonte_neg"] == fontes.ROTA_META else CM.ROTA
    bruto, seg = fontes.carregar_neg_hoje(cons, anomes, estado["gcs"], None, hoje, col)
    curva_mes = estado["curva"][0]
    vm, eventuais, gc_da_rota = estado["vm"], estado.get("eventuais") or {}, estado["gc_da_rota"]
    itens = []
    for r in estado["rotas"]:
        for k in VOL:
            meta, rest, caso = estado["calc"][(r, k)]
            real = vm.real.get(r, {}).get(k)
            if r in eventuais:
                if real is None:
                    continue
                caso, meta, rest = "ev", 0.0, 0.0
            elif meta is None:
                if not modelo._r1(real or 0.0):
                    continue                                    # indisponível (fora do payload)
                meta, rest, caso = 0.0, 0.0, modelo.SEM_META
            if bruto is None:
                nh = None
            elif caso == "ev":
                nh = 0.0
            else:
                nh = modelo.neg_hoje(caso, meta, curva_mes.get(r, {}).get(k), bruto.get(r, {}).get(k, 0.0),
                                     cal.total_dias_uteis)
            itens.append((gc_da_rota[r], k, r, caso, None if nh is None else modelo._r1(nh), modelo._r1(rest)))
    rel.p(f"Consulta nova: `{CM.META_NEG}` com `{CM.DATA} eq {hoje.isoformat()}` (só no $filter) por `{col}` x agrupador "
          f"(a mesma rota da curva da Neg Restante: {'rota da meta' if col == CM.META_ROTA else 'rota do cliente'}); "
          f"{seg:.1f} s; " + ("**falhou ou veio sem linha de hoje: negHoje = null em todas as rotas**." if bruto is None
                              else f"{len(bruto)} rotas com linha de hoje (todas as rotas da fonte, também fora do painel)."))
    rel.p("Por gerência (rotas do painel + a oculta das EV*), cada rota x macro com 1 casa como no payload. Casos de "
          "modelo.meta_e_restante: DIRETO = bruto; CURVA = Meta x bruto / META_NEG do mês; SEM_CURVA = Meta / dias úteis "
          "do mês; SEM_META_ROTA = bruto; SEM_META e EV* = 0; null = sem o dado de hoje.")
    somas = soma_neg_hoje(itens, list(M.GC_NOMES))
    _tabela_e12(rel, somas, True)
    rel.anexos[ARQ_E12] = {"DATA": hoje.isoformat(), "TEMPO_S": round(seg, 1), "COLUNA": col,
                           "GC": {f"{g}|{k}": [round(a["nh"], 1) if a["n_nh"] else None, round(a["nr"], 1)]
                                  for (g, k), a in somas.items()}}


def itens_payload(payload: dict) -> list[tuple]:
    """(gerência, macro, rota, caso, negHoje, negRestante) de cada rota x macro disponível do payload; caso = 'ev' nas
    rotas ocultas das EV*, senão None (o payload não guarda o caso: a contagem por caso é a da parte com rede)."""
    ev = set(payload.get("EVENTUAIS_ROTAS") or [])
    out = []
    for gc, svs in (payload.get("DATA") or {}).items():
        for rotas in svs.values():
            for r, d in rotas.items():
                for k in VOL:
                    b = (d.get("indicators") or {}).get(k) or {}
                    if b and not b.get("unavailable"):
                        out.append((gc, k, r, "ev" if r in ev else None, b.get("negHoje"), b.get("negRestante")))
    return out


def peso_neg_hoje(payload: dict) -> tuple[int, int]:
    """(bytes do payload, bytes sem o campo negHoje) serializados como o gerar.py grava."""
    from gerador.saida import serializar
    sem = copy.deepcopy(payload)
    for svs in (sem.get("DATA") or {}).values():
        for rotas in svs.values():
            for d in rotas.values():
                for b in (d.get("indicators") or {}).values():
                    b.pop("negHoje", None)
    return len(serializar(payload)), len(serializar(sem))


def secao_neg_hoje_payload(rel: Relatorio, payload: dict | None, ref: dict | None = None, tempo: float | None = None,
                           duracao_gerar: float | None = None) -> None:
    """Seção E12 (payload): o campo negHoje do payload que o gerar.py gravou, contra a parte com rede (`ref`, ARQ_E12)."""
    if payload is None:
        rel.p("payload.json não gerado (o gerar.py falhou ou reprovou na validação): E12 sem dados.")
        return
    itens = itens_payload(payload)
    if payload.get("FECHAMENTO"):
        rel.p(f"Fechamento do mês ({payload.get('MES_LABEL')}): negHoje = null em todas as rotas, como a Neg Restante.")
    if not any(i[4] is not None for i in itens):
        rel.p("Nenhuma rota com negHoje (payload de uma versão anterior do gerador, dia não útil, fechamento ou a consulta "
              "de hoje falhou: ver o aviso no log do gerar.py).")
    somas = soma_neg_hoje(itens, list(payload.get("GC_ATIVAS") or []))
    rel.p("Do payload (todas as rotas do DATA, Neutraliza, virtuais e as ocultas das EV* inclusive; o payload não guarda "
          "o caso, que está na parte com rede):")
    _tabela_e12(rel, somas, False)
    if ref and ref.get("GC"):
        difs = []
        for (g, k), a in somas.items():
            nh_ref, nr_ref = ref["GC"].get(f"{g}|{k}", [None, None])
            nh = round(a["nh"], 1) if a["n_nh"] else None
            if (nh is None) != (nh_ref is None) or (nh is not None and abs(nh - nh_ref) > TOL_E12 * max(1, a["n_nh"])) \
                    or (nr_ref is not None and abs(a["nr"] - nr_ref) > TOL_E12 * max(1, a["n_nh"])):
                difs.append(f"{g}/{M.LABELS[k]} (payload {nh} x {nh_ref}; negRestante {_n(a['nr'])} x {_n(nr_ref)})")
        rel.p(f"\nContra a parte com rede ({ref.get('DATA')}, `{ARQ_E12}`): "
              + ("iguais em todas as gerências x macro." if not difs else
                 f"**{len(difs)} diferença(s)**: " + "; ".join(difs[:E12_MAX_ROTAS])
                 + " (o gerar.py e o relatório rodaram em horários diferentes?)"))
    com_b, sem_b = peso_neg_hoje(payload)
    rel.p(f"\nTamanho: payload {com_b / 1e6:.2f} MB; sem negHoje {sem_b / 1e6:.2f} MB; o campo acrescenta "
          f"{(com_b - sem_b) / 1e3:.1f} KB ({(com_b - sem_b) / max(1, sem_b) * 100:.2f}%)"
          + (f". **Acima do limite de atenção de {LIMITE_PAYLOAD_MB:.0f} MB.**" if com_b / 1e6 > LIMITE_PAYLOAD_MB
             else f" (limite de atenção: {LIMITE_PAYLOAD_MB:.0f} MB)."))
    tempo = tempo if tempo is not None else (ref or {}).get("TEMPO_S")
    rel.p("Tempo: consulta da META_NEG de hoje " + (f"{tempo:.1f} s" if tempo is not None else "não informado")
          + " (em paralelo com as do mês); gerar.py completo: "
          + (f"{duracao_gerar:.0f} s (meta: abaixo de {LIMITE_GERAR_S} s" + ("; **acima**" if duracao_gerar >= LIMITE_GERAR_S
                                                                            else "") + ")"
             if duracao_gerar else "ver a seção 10") + ".")

# ------------------------------------------------------------------ E13: Todos a Bordo com o Real como o ICS (PN-50)
# Roda depois do gerar.py (workflow: junto da --e11, ou --e13 PAYLOAD; sem rede), sobre o payload que ele gravou e o
# online.json ao lado. Regra do front (rotasInc): o escopo tem o item se alguma rota dele tem meta > 0; aí soma todas as
# rotas com o item disponível (meta > 0, meta 0 com o Real e a oculta das EV*). "Antes" = a regra de antes da PN-50 no
# mesmo payload (só as rotas com meta > 0 e a oculta das EV*). Só contagens, totais e códigos de rota e gerência.
E13_ITENS = list(M.GROUPS["INCENTIVO"])
E13_ICS = [k for k in E13_ITENS if k in M.INDICADORES_COBERTURA]   # Cervejas e Cervejas 600ml Retornável (os do ICS)
E13_MAX_ROTAS = 40


def _disp(b: dict | None) -> bool:
    return bool(b) and not b.get("unavailable")


def _meta_pos(b: dict | None) -> bool:
    return _disp(b) and (b.get("meta") or 0) > 0


def conta_incentivo(payload: dict, online: dict | None = None) -> dict:
    """{(escopo, item): {...}} por gerência (ordem do GC_ATIVAS) e 'BAND': meta, Real depois (regra nova), Real antes
    (só meta > 0 e a oculta das EV*), Σ linhas das gerências (BAND), rotas com o item disponível, rotas com meta 0 e Real
    > 0 (códigos), o Real e o online de hoje que entram por elas, o Real do ICS (todas as rotas disponíveis) nos itens do
    ICS e se o escopo tem o item (alguma rota com meta > 0)."""
    ev = set(payload.get("EVENTUAIS_ROTAS") or [])
    on_rotas = (online or {}).get("rotas") or {}
    rotas_gc: dict[str, list[tuple[str, dict]]] = defaultdict(list)
    for gc, svs in (payload.get("DATA") or {}).items():
        for rotas in svs.values():
            for r, d in rotas.items():
                rotas_gc[gc].append((r, d.get("indicators") or {}))
    ordem = [g for g in payload.get("GC_ATIVAS") or [] if g in rotas_gc] + sorted(set(rotas_gc) - set(payload.get("GC_ATIVAS") or []))

    def escopo(rs, k):
        tem = any(_meta_pos(ind.get(k)) for _, ind in rs)
        disp = [(r, ind[k]) for r, ind in rs if _disp(ind.get(k))]
        depois = [(r, b) for r, b in disp] if tem else []
        antes = [(r, b) for r, b in disp if (b.get("meta") or 0) > 0 or r in ev] if tem else []
        zero = sorted([r for r, b in disp if r not in ev and not (b.get("meta") or 0) > 0 and (b.get("real") or 0) > 0],
                      key=_ordem_rota)
        return {
            "tem": tem,
            "meta": sum(b.get("meta") or 0 for _, b in depois),
            "real": sum(b.get("real") or 0 for _, b in depois),
            "real_antes": sum(b.get("real") or 0 for _, b in antes),
            "rotas_disp": len(disp), "rotas_meta": sum(1 for _, b in disp if (b.get("meta") or 0) > 0),
            "zero": zero,
            "real_zero": sum(b.get("real") or 0 for r, b in disp if r in zero),
            "online_zero": sum((on_rotas.get(r) or {}).get(k, 0) or 0 for r in zero),
            "rotas_online_zero": sum(1 for r in zero if (on_rotas.get(r) or {}).get(k)),
            "real_disp": sum(b.get("real") or 0 for _, b in disp),   # o ICS soma todas as rotas disponíveis
            "zero_sem_item": [] if tem else zero,                    # meta 0 com Real num escopo sem meta > 0
        }

    out = {}
    for k in E13_ITENS:
        for gc in ordem:
            out[(gc, k)] = escopo(rotas_gc[gc], k)
        band = escopo([x for gc in ordem for x in rotas_gc[gc]], k)
        band["soma_gcs"] = sum(out[(gc, k)]["real"] for gc in ordem)
        out[("BAND", k)] = band
    return {"ordem": ordem, "itens": out}


def _pct_e13(real: float, meta: float) -> str | None:
    return f"{real / meta * 100:.0f}%" if meta else None


def secao_incentivo_payload(rel: Relatorio, payload: dict | None, online: dict | None = None) -> None:
    """Seção E13: Todos a Bordo com o Real como o ICS (PN-50), do payload que o gerar.py gravou."""
    if payload is None:
        rel.p("payload.json não gerado (o gerar.py falhou ou reprovou na validação): E13 sem dados.")
        return
    if not (payload.get("GROUPS") or {}).get("INCENTIVO"):
        rel.p("payload sem GROUPS.INCENTIVO (aba Todos a Bordo desligada): E13 sem dados.")
        return
    if payload.get("FECHAMENTO"):
        rel.p(f"Fechamento do mês: Real e meta de {payload.get('MES_LABEL')} (mês fechado); o online é o de hoje.")
    c = conta_incentivo(payload, online)
    rel.p("Regra (front, `rotasInc`): o escopo tem o item se alguma rota dele tem meta > 0; aí somam todas as rotas com o "
          "item disponível (meta > 0, meta 0 com o Real e a oculta das EV*). Antes = só as rotas com meta > 0 e a oculta "
          "das EV*. Sem rota com meta > 0: \"Exclusivo portfólio Full\"/\"Sem meta\" (sem soma). "
          + ("Online de hoje: do online.json ao lado do payload." if online is not None else "Sem online.json ao lado do payload."))
    for k in E13_ITENS:
        rel.h3(f"E13 · {M.LABELS.get(k, k)} ({k})")
        linhas = []
        for g in c["ordem"] + ["BAND"]:
            a = c["itens"][(g, k)]
            if not a["tem"]:
                linhas.append([g, "sem item", None, None, None, None, None, a["rotas_disp"], 0, len(a["zero"]),
                               _n(a["real_zero"], 0), None, ", ".join(a["zero"][:E13_MAX_ROTAS]) or None])
                continue
            linhas.append([g, "sim", _n(a["meta"], 0), _n(a["real_antes"], 0), _n(a["real"], 0),
                           _pct_e13(a["real_antes"], a["meta"]), _pct_e13(a["real"], a["meta"]), a["rotas_disp"],
                           a["rotas_meta"], len(a["zero"]), _n(a["real_zero"], 0),
                           f"{a['online_zero']} em {a['rotas_online_zero']} rota(s)" if online is not None else None,
                           ", ".join(a["zero"][:E13_MAX_ROTAS]) + (" …" if len(a["zero"]) > E13_MAX_ROTAS else "")
                           or None])
        rel.tabela(["escopo", "tem o item", "meta", "Real antes", "Real depois", "% antes", "% depois",
                    "rotas com o item", "rotas com meta > 0", "rotas meta 0 e Real > 0", "Real que entra por elas",
                    "online hoje nelas", "rotas (meta 0 e Real > 0)"], linhas)
        b = c["itens"][("BAND", k)]
        sem_item = [g for g in c["ordem"] if not c["itens"][(g, k)]["tem"]]
        rel.p(f"\nGerências sem o item (nenhuma rota com meta > 0): {len(sem_item)}"
              + (f" ({', '.join(sem_item)})" if sem_item else "") + ".")
        vaz = [(g, c["itens"][(g, k)]) for g in sem_item if c["itens"][(g, k)]["zero"]]
        if vaz:
            rel.p("**Atenção**: gerência sem o item com rota de meta 0 e Real > 0 (a BAND soma esse Real, a gerência mostra "
                  "\"Exclusivo portfólio Full\"/\"Sem meta\"): "
                  + "; ".join(f"{g} {_n(a['real_zero'], 0)} ({', '.join(a['zero'][:E13_MAX_ROTAS])})" for g, a in vaz) + ".")
        if b["tem"]:
            dif = b["real"] - b["soma_gcs"]
            rel.p(f"BAND: Real depois {_n(b['real'], 0)} x Σ das gerências {_n(b['soma_gcs'], 0)}"
                  + (" (iguais)." if abs(dif) < 1e-9 else f" (**diferença {_n(dif, 0)}**: Real de gerências sem o item)."))
        if k in E13_ICS:
            difs = [g for g in c["ordem"] + ["BAND"]
                    if c["itens"][(g, k)]["tem"] and c["itens"][(g, k)]["real"] != c["itens"][(g, k)]["real_disp"]]
            sem = [g for g in c["ordem"] if not c["itens"][(g, k)]["tem"] and c["itens"][(g, k)]["real_disp"]]
            rel.p("Invariante (item do ICS GC): Real do Todos a Bordo = Real do ICS GC no mesmo escopo: "
                  + ("igual em todos os escopos com o item." if not difs else f"**diferente em {', '.join(difs)}**.")
                  + (f" Escopos sem meta > 0 do item (o ICS mostra o Real, a aba \"Sem meta\"): {', '.join(sem)}." if sem
                     else ""))


def main_e13(caminho: Path, pasta: Path) -> int:
    """Acrescenta a seção E13 ao relatório da pasta, antes da seção 9 (se ela existir; senão no fim)."""
    payload = json.loads(caminho.read_text(encoding="utf-8")) if caminho.exists() else None
    arq_on = caminho.parent / "online.json"
    online = json.loads(arq_on.read_text(encoding="utf-8")) if arq_on.exists() else None
    rel = Relatorio()
    rel.h("E13. Todos a Bordo com o Real como o ICS GC (PN-50, do payload gerado)")
    secao_incentivo_payload(rel, payload, online)
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / "relatorio_tendencia.md"
    novo = "\n".join(rel.linhas) + "\n"
    atual = destino.read_text(encoding="utf-8") if destino.exists() else ""
    marca = "\n## 9. Tempo das consultas"
    i = atual.find(marca)
    destino.write_text(atual[:i] + novo + atual[i:] if i >= 0 else atual + novo, encoding="utf-8")
    return 0

# ------------------------------------------------------------------ E10: mês anterior no mesmo dia útil
# Descoberta da Etapa 8 da visão executiva (bloco "Evolução contra o mês anterior"): dá para comparar onde estamos com
# onde estávamos no MESMO dia útil do mês anterior (calendário de vendas)? Quanto custa? Só relata: nada muda no gerador
# nem no payload. Só nomes de colunas, contagens, totais por gerência e códigos de rota: nunca nomes nem códigos de clientes.
E10_AMOSTRA = ["G1", "AP", "IT"]       # gerências da amostra (E10c); sem dado, entram as próximas do painel
E10_N_AMOSTRA = 3
E10_MAX_ROTAS = 40                     # rotas listadas por motivo (as demais só contadas)
COB_E10 = list(M.INDICADORES_COBERTURA)  # ICS GC e Novos Negócios (13 itens; incentivo, Imperdoáveis e Venda Zero fora)
AGRUPADORES_COB_E10 = [M.AGRUPADORES_COBERTURA[k] for k in COB_E10]
CHAVE_E10 = M.CHAVE_MES_ANTERIOR       # chave opcional do payload (a última, fora de CHAVES_PAYLOAD; gerador/mes_anterior.py)
GERAR_HOJE_S = 64                      # gerar.py completo em 21/10/2026, sem a E10 (a seção 10 mede o desta execução)
PAYLOAD_PUBLICADO = Path(__file__).resolve().parents[2] / "frontend" / "data" / "payload.json"
TOL_FILTRO = 0.001                     # 0,1%: "igual" ao comparar a consulta com e sem o filtro de data
ARQ_E10 = "e10_mes_anterior.json"      # resumo da E10 para a E11 (gravado ao lado do relatório, no artifact)


def consulta_curva(cons: Consulta, anomes: str) -> list[dict]:
    """Vol Real da BAND por dia (DATA_MOVIMENTO x NF_STATUS, sem rota nem agrupador), para conferir o corte."""
    return cons.linhas(M.OBJ_META, [CM.DATA, CM.NF_STATUS, CM.VOL_MES],
                       e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, list(M.AGRUPADORES_VOLUME.values())),
                         M.FILTRO_PEDIDOS_ONLINE))


def consulta_cobertura(cons: Consulta, anomes: str, gcs: list[str], corte: date | None = None,
                       por_cliente: bool = True) -> list[dict]:
    """Cobertura (FX_COBERTURA_REALIZADO) e volume do mês por rota x cliente x agrupador nos 13 itens do ICS GC e dos
    Novos Negócios, uma consulta por gerência em paralelo (como fontes.carregar_vendas: sem NF cancelada); com
    `corte`, DATA_MOVIMENTO <= corte. por_cliente=False: só rota x agrupador (a medida já conta os clientes no
    servidor?)."""
    obrig = [CM.ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.COB_MES, CM.VOL_MES] if por_cliente else [CM.ROTA, CM.AGRUPADOR, CM.COB_MES]
    sel = fontes._colunas(cons, M.OBJ_META, obrig, [CM.SEGMENTO] if por_cliente else [])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, AGRUPADORES_COB_E10), M.FILTRO_PEDIDOS_ONLINE,
               M.FILTRO_SEM_NF_CANCELADA, filtro_ate(cons, corte) if corte else None)
    return [l for ls in cons.em_paralelo(fontes._por_gerencia(M.OBJ_META, sel, filtro, gcs, None)).values() for l in ls]


def consulta_gc_meta(cons: Consulta, anomes: str) -> list[dict] | None:
    """Gerência da chave de meta por rota no mês (COL_GC_COMERCIAL_META); None sem a coluna no $metadata."""
    if COL_GC_COMERCIAL_META not in set(cons.colunas(M.OBJ_META)):
        return None
    return cons.linhas(M.OBJ_META, [CM.META_ROTA, COL_GC_COMERCIAL_META, CM.META_VOLUME],
                       e(eq(CM.META_ANOMES, anomes), ou(CM.META_AGRUPADOR, list(M.AGRUPADORES_VOLUME.values()))))


def curva_por_dia(linhas: list[dict]) -> dict[date, float]:
    """{DATA_MOVIMENTO: Vol Real} com os NF_STATUS do Vol Real."""
    out: dict = defaultdict(float)
    for l in linhas:
        d = data(l.get(CM.DATA))
        if d and M.status_nf_real(l.get(CM.NF_STATUS)):
            out[d] += numero(l.get(CM.VOL_MES))
    return dict(out)


def _soma_vol(por_rota: dict | None, rotas=None) -> float | None:
    """Soma dos 5 macros nas rotas (todas, sem `rotas`); None sem o dado."""
    if por_rota is None:
        return None
    return sum(v for r, ks in por_rota.items() if rotas is None or r in rotas for k, v in ks.items() if k in VOL)


def volume_por_gc(real: dict, meta: dict, gc_rota: dict[str, str]) -> dict[str, dict[str, list]]:
    """{gerência: {VOL: [Real, Meta, rotas]}} como o card (NUCLEO.agrega): soma das rotas do painel em que o indicador
    existe (meta não None; a rota oculta das EV* tem meta 0). O Real de rota fora do painel ou sem meta fica fora."""
    out: dict = {}
    for r, gc in gc_rota.items():
        for k in VOL:
            m = meta.get(r, {}).get(k)
            if m is None:
                continue
            t = out.setdefault(gc, {kk: [0.0, 0.0, 0] for kk in VOL})[k]
            t[0] += real.get(r, {}).get(k, 0.0)
            t[1] += m
            t[2] += 1
    return out


def soma_por_gc(por_rota: dict | None, gc_rota: dict[str, str]) -> dict[str, dict[str, float]]:
    """{gerência: {VOL: soma}} de uma medida por rota (META_NEG), só nas rotas do painel."""
    out: dict = defaultdict(lambda: defaultdict(float))
    for r, ks in (por_rota or {}).items():
        if r in gc_rota:
            for k, v in ks.items():
                if k in VOL:
                    out[gc_rota[r]][k] += v
    return out


def com_band(por_gc: dict, ks: list[str], vazio) -> dict:
    """O mesmo dicionário com a linha 'BAND' (soma das gerências, posição a posição)."""
    band = {k: list(vazio) for k in ks}
    for g in por_gc.values():
        for k in ks:
            for i, v in enumerate(g.get(k, vazio)):
                band[k][i] += v
    return {**por_gc, "BAND": band}


def cobertura_por_rota(linhas: list[dict], seg_base: dict[tuple[str, int], str],
                       medida: str = CM.COB_MES) -> dict[str, dict[str, set[int]]]:
    """{rota: {item: {PVs com a medida > 0}}} nos 13 itens; KS TT só nos segmentos elegíveis (o da base da rota; quem
    saiu dela, o da venda), como payload._filtra_ks_tt. medida=CM.VOL_MES: clientes com volume faturado > 0."""
    out: dict = defaultdict(lambda: defaultdict(set))
    for l in linhas:
        r, pv, k = fontes._rota(l.get(CM.ROTA)), inteiro(l.get(CM.CLIENTE)), M.indicador_cobertura(l.get(CM.AGRUPADOR))
        if not r or pv is None or k not in COB_E10 or numero(l.get(medida)) <= 0:
            continue
        if k == "KS TT":
            seg = seg_base[(r, pv)] if (r, pv) in seg_base else limpar(l.get(CM.SEGMENTO))
            if normalizar(seg) not in M.SEGMENTOS_KS_TT:
                continue
        out[r][k].add(pv)
    return {r: dict(v) for r, v in out.items()}


def cobertura_por_gc(cob: dict, metas_cob: dict, gc_rota: dict[str, str]) -> dict[str, dict[str, list]]:
    """{gerência: {item: [Real, Meta, rotas]}} como o card: só as rotas do painel com meta do item (sem meta, o indicador
    da rota é indisponível e fica fora da soma)."""
    out: dict = {}
    for r, gc in gc_rota.items():
        for k in COB_E10:
            if k not in metas_cob.get(r, {}):
                continue
            t = out.setdefault(gc, {kk: [0, 0.0, 0] for kk in COB_E10})[k]
            t[0] += len(cob.get(r, {}).get(k, ()))
            t[1] += metas_cob[r][k]
            t[2] += 1
    return out


def clientes_na_amostra(cob: dict, rotas: set[str]) -> int:
    """Σ (rota x item) dos clientes distintos com cobertura nas `rotas` (a mesma conta do Real do card)."""
    return sum(len(s) for r, ks in cob.items() if r in rotas for s in ks.values())


def cobertura_sem_cliente(linhas: list[dict]) -> dict[tuple[str, str], float]:
    """{(rota, item): FX_COBERTURA_REALIZADO somado no servidor por rota x agrupador, sem cliente}."""
    out: dict = defaultdict(float)
    for l in linhas:
        r, k = fontes._rota(l.get(CM.ROTA)), M.indicador_cobertura(l.get(CM.AGRUPADOR))
        if r and k in COB_E10:
            out[(r, k)] += numero(l.get(CM.COB_MES))
    return dict(out)


def compara_sem_cliente(sem_cli: dict, cob: dict, rotas: set[str]) -> tuple[int, int]:
    """(rota x item iguais, total) entre a medida somada por rota (sem cliente) e o nº de clientes com cobertura > 0 nas
    `rotas`, sem o KS TT (o filtro de segmento precisa do cliente)."""
    pares = {(r, k) for r, k in sem_cli if r in rotas and k != "KS TT"}
    pares |= {(r, k) for r, ks in cob.items() if r in rotas for k in ks if k != "KS TT"}
    iguais = sum(1 for r, k in pares if abs(sem_cli.get((r, k), 0.0) - len(cob.get(r, {}).get(k, ()))) < 0.5)
    return iguais, len(pares)


def aceita_filtro(com: float | None, sem: float | None, esperado: float | None = None,
                  corte_no_fim: bool = False) -> str:
    """Veredito do filtro DATA_MOVIMENTO <= corte numa medida: a consulta com o filtro (com), sem ele (sem, o mês inteiro)
    e, quando houver, o esperado pela curva diária até o corte."""
    def igual(a, b):
        return abs(a - b) <= TOL_FILTRO * max(abs(a), abs(b), 1.0)
    if com is None:
        return "**erro** na consulta com o filtro"
    if sem is None:
        return "sem comparação (a consulta sem o filtro falhou)"
    if not sem:
        return "sem dado no mês"
    if esperado is not None and igual(com, esperado):
        return "sim (bate com a curva diária)"
    if igual(com, sem):
        return "sim (corte = fim do mês)" if corte_no_fim else "**não**: igual ao mês inteiro (filtro ignorado?)"
    if not com:
        return "**não**: veio vazio"
    if com < sem:
        return "sim (menor que o mês inteiro)" if esperado is None else "**a conferir**: difere da curva diária"
    return "**a conferir**: maior que o mês inteiro"


def gc_da_meta(linhas: list[dict]) -> dict[str, str]:
    """{rota da meta: sigla da gerência da meta (a mais comum entre as linhas da rota)}; só as 16 siglas."""
    por: dict = defaultdict(list)
    for l in linhas:
        r, g = fontes._rota(l.get(CM.META_ROTA)), _sigla_gc(l.get(COL_GC_COMERCIAL_META))
        if r and g:
            por[r].append(g)
    return {r: _mais_comum(gs) for r, gs in por.items()}


def rotas_que_mudaram(gc_ant: dict[str, str], gc_ref: dict[str, str],
                      gc_painel: dict[str, str]) -> list[tuple[str, str, str | None, str | None]]:
    """[(rota, gerência da meta no mês anterior, no de referência, no painel)] das rotas cuja gerência da meta no mês
    anterior é outra que a de hoje (a do painel; fora dele, a da meta do mês de referência)."""
    out = []
    for r in sorted(gc_ant, key=_ordem_rota):
        hoje_ = gc_painel.get(r) or gc_ref.get(r)
        if hoje_ and gc_ant[r] != hoje_:
            out.append((r, gc_ant[r], gc_ref.get(r), gc_painel.get(r)))
    return out


def amostra_gcs(com_dados: list[str], preferidas: list[str] = E10_AMOSTRA, n: int = E10_N_AMOSTRA) -> list[str]:
    """As gerências da amostra: as preferidas com dados e, faltando, as próximas na ordem do painel."""
    escolha = [g for g in preferidas if g in com_dados]
    return (escolha + [g for g in com_dados if g not in escolha])[:n]


def chave_mes_anterior(c: CorteMesAnterior, gc_rota: dict[str, str], real: dict, meta: dict,
                       cob: dict | None, metas_cob: dict | None) -> dict:
    """Proposta da chave opcional MES_ANTERIOR (só para medir o peso; nada é gravado): o calendário do corte e, por rota
    do painel, [Real até o corte, Meta] de cada item de IND (null onde o card não tem o indicador). cob=None: só volume."""
    ind = VOL + (COB_E10 if cob is not None else [])
    rotas = {}
    for r in sorted(gc_rota, key=_ordem_rota):
        vals = [None if meta.get(r, {}).get(k) is None else
                [modelo._r1(real.get(r, {}).get(k, 0.0)), modelo._r1(meta[r][k])] for k in VOL]
        if cob is not None:
            vals += [[len(cob.get(r, {}).get(k, ())), modelo._num(metas_cob[r][k])]
                     if k in (metas_cob or {}).get(r, {}) else None for k in COB_E10]
        if any(v is not None for v in vals):
            rotas[r] = vals
    return {"MES_LABEL": calmod.rotulo_mes(c.anterior), "DIA_UTIL": c.n_ant, "TOTAL_DIAS_UTEIS": c.total_ant,
            "DATA_CORTE": c.corte.isoformat() if c.corte else None, "IND": ind, "ROTAS": rotas}


def peso_chave(chave: dict) -> int:
    """Bytes que a chave acrescenta no fim do payload compacto (`,"MES_ANTERIOR":{...}`)."""
    from gerador.saida import serializar
    return len(serializar({CHAVE_E10: chave})) - 1


def resumo_e10(c: CorteMesAnterior, vol_ant: list[dict] | None, ev_ant: dict, curva_ate: float | None,
               vol_gc_ant: dict, vol_gc_ref: dict, gcs: list[str]) -> dict:
    """O que a E11 confere contra a chave MES_ANTERIOR do payload (arquivo ARQ_E10 ao lado do relatório): o corte, o Vol
    Real da consulta direta por rota do cliente (todas as linhas, inclusive EV* e fora do painel), o das EV* por gerência
    comercial, a curva diária até o corte e Refrigerantes por gerência (a E10d). Só códigos de rota e totais."""
    def par(t):
        return [round(t[0], 3), round(t[1], 3)] if t and t[2] else None
    return {"MES_LABEL": calmod.rotulo_mes(c.anterior), "DATA_CORTE": c.corte.isoformat() if c.corte else None,
            "DIA_UTIL": c.n_ant, "CASO": c.caso,
            "REAL_ROTA": None if vol_ant is None else
            {r: {k: round(v, 3) for k, v in ks.items()} for r, ks in sorted(real_por_rota(vol_ant)[0].items())},
            "EV": {g: {k: round(v, 3) for k, v in ks.items()} for g, ks in sorted(ev_ant.items())},
            "CURVA_ATE_CORTE": None if curva_ate is None else round(curva_ate, 3),
            "REFRI_GC": {g: {"ant": None if vol_ant is None else par(vol_gc_ant.get(g, {}).get(K_REFRI)),
                             "ref": par(vol_gc_ref.get(g, {}).get(K_REFRI))} for g in gcs + ["BAND"]}}


def _d(d: date | None) -> str | None:
    """'18/09/2026 (sexta-feira)'."""
    return None if d is None else f"{d:%d/%m/%Y} ({calmod.nome_dia(d)})"


def _rotas_txt(rotas: list[str]) -> str:
    """Códigos de rota (até E10_MAX_ROTAS, as demais contadas)."""
    mais = len(rotas) - E10_MAX_ROTAS
    return ", ".join(_codigo(r) or "—" for r in rotas[:E10_MAX_ROTAS]) + (f" … (+{mais})" if mais > 0 else "") or "nenhuma"


def _e10_calendario(rel: Relatorio, c: CorteMesAnterior, linhas_cal: list[dict]) -> None:
    lab_ref, lab_ant = calmod.rotulo_mes(c.ref), calmod.rotulo_mes(c.anterior)
    datas, _ = dias_uteis_do_mes(linhas_cal, c.anterior)
    rel.p(f"Calendário do Datasphere (`{M.OBJ_CALENDARIO}`, `{M.ColCalendario.DIA_UTIL}`): "
          f"{linhas_do_mes(linhas_cal, c.ref)} linhas em {lab_ref} e {linhas_do_mes(linhas_cal, c.anterior)} em "
          f"{lab_ant}; dias úteis de {lab_ant} pelo **{c.fonte}**. Caso de hoje: **{c.caso}**.")
    rel.tabela(["", f"{lab_ref} (referência)", f"{lab_ant} (anterior)"], [
        ["dias úteis no mês", c.total_ref, c.total_ant],
        ["dia útil comparado", f"{c.n} (DIA_ONTEM: dias úteis fechados)", c.n_ant],
        ["data do dia útil", _d(c.data_ref), _d(c.data_n)],
        ["data de corte (inclusive)", "o mês até agora (Vol Real do painel)", _d(c.corte)]])
    rel.p("\nVariantes (só a primeira é consultada; as outras ficam para a decisão):")
    rel.tabela(["variante", f"dia útil em {lab_ant}", "data do dia útil", "corte (inclusive)"], [
        ["mesmo nº de dias úteis, limitado ao total (**usada**)", c.n_ant, _d(c.data_n), _d(c.corte)],
        [f"proporcional ({c.n} / {c.total_ref} x {c.total_ant})", c.n_proporcional,
         _d(datas[c.n_proporcional - 1]) if c.n_proporcional else None,
         _d(corte_do_dia(datas, c.n_proporcional, c.anterior))],
        [f"{lab_ant} inteiro", c.total_ant, _d(datas[-1]) if datas else None, _d(fontes.ultimo_dia(c.anterior))]])
    rel.p("\nCasos de borda (regra usada aqui):")
    rel.p("- **Mês anterior com menos dias úteis**: o dia útil N fica limitado ao total dele (vale o mês anterior inteiro).")
    rel.p("- **Início do mês**: até o fim do 1º dia útil o painel está em fechamento (abaixo); sem dia útil fechado "
          "(DIA_ONTEM = 0) não há corte e a E10 não consulta nada.")
    rel.p("- **Fechamento** (decisão de 21/10/2026: fechamento x fechamento): o mês de referência é o fechado contra o "
          "anterior a ele INTEIRO (corte = o último dia dele), como a chave MES_ANTERIOR do gerador.")
    rel.p("- **Dias não úteis**: o corte inclui os dias logo depois do dia útil N (sábado, domingo, feriado), como o Real "
          "do mês de referência inclui as NF desses dias; o calendário do Datasphere manda (feriados regionais); sem as "
          "linhas do mês anterior, o cálculo local (só os feriados nacionais).")


def mes_anterior(rel: Relatorio, cons: Consulta, estado: dict, anomes: str, hoje: date,
                 payload_base: Path | None = PAYLOAD_PUBLICADO) -> None:
    """Seção E10: o mês anterior no mesmo dia útil (calendário, consultas, amostra, custo, riscos). Só relata."""
    cal, linhas_cal, gcs = estado["cal_ref"], estado.get("linhas_cal") or [], estado["gcs"]
    if "vm" not in estado:      # a seção 1 falhou: o Vol Real do mês (com a rota oculta das EV*) sai daqui
        estado["vm"] = fontes.carregar_volume_real(cons, anomes, gcs, None)
        incluir_eventuais(estado, estado["vm"])
    c = corte_mes_anterior(cal, linhas_cal)
    ant = c.anterior.strftime("%Y%m")
    lab_ref, lab_ant = calmod.rotulo_mes(c.ref), calmod.rotulo_mes(c.anterior)
    rel.p(f"Mês de referência {lab_ref} ({anomes}{', fechado' if cal.fechamento else ''}) contra {lab_ant} ({ant}) no "
          f"mesmo dia útil. `{M.OBJ_META}`: Vol Real = `{CM.VOL_MES}` nos 5 macros com `{CM.NF_STATUS}` em "
          f"M.STATUS_NF_REAL; cobertura = `{CM.COB_MES}` > 0, sem NF cancelada, nos 13 itens do ICS GC e dos Novos "
          f"Negócios; corte = "
          f"`{CM.DATA}` <= data de corte. Gerência e rota = as do painel de hoje. Só relata: nada muda no gerador nem no "
          "payload. Só nomes de colunas, contagens, totais por gerência e códigos de rota.")
    rel.h3("E10a. Calendário: o mesmo dia útil no mês anterior")
    _e10_calendario(rel, c, linhas_cal)
    if c.corte is None:
        rel.p(f"\n**Sem dia útil fechado em {lab_ref}**: nada a comparar; as consultas da E10 não rodam.")
        return

    gc_rota = dict(estado["gc_rota_painel"])
    amostra = amostra_gcs(_gcs_com_dados(gc_rota))
    origens = {M.gc_origem(s) for s in amostra}
    gcs_amostra = [g for g in gcs if M.codigo_gc(g) in origens]
    rotas_amostra = {r for r, g in gc_rota.items() if g in amostra}
    seg_base = {(cl.rota, cl.pv): cl.segmento for cl in estado.get("clientes", [])}
    med: dict[str, dict] = {}

    def medir(chave, nome, medida, com_data, fn, custo=""):
        antes = len(getattr(cons, "tempos", []))
        inicio = time.monotonic()
        try:
            res, erro = fn(), None
        except Exception as err:  # noqa: BLE001
            res, erro = None, f"{type(err).__name__}: {err}"
            print(traceback.format_exc(), file=sys.stderr)
        novos = getattr(cons, "tempos", [])[antes:]
        med[chave] = {"nome": nome, "medida": medida, "data": com_data, "s": time.monotonic() - inicio, "erro": erro,
                      "consultas": len(novos), "custo": custo, "resultado": None,
                      "linhas": sum(t[2] for t in novos) if novos else (len(res) if isinstance(res, list) else None)}
        return res

    ate = f"até {c.corte:%d/%m}"
    vol_ant = medir("vol", f"Vol Real {lab_ant} {ate}, por rota do cliente", CM.VOL_MES, True,
                    lambda: consulta_volume(cons, ant, gcs, c.corte), "volume")
    vol_ant_mes = medir("vol_mes", f"Vol Real {lab_ant}, mês inteiro (confere o filtro)", CM.VOL_MES, False,
                        lambda: consulta_volume(cons, ant, gcs))
    vol_ant_meta = medir("vol_meta", f"Vol Real {lab_ant} {ate}, por rota da meta (`{CM.META_ROTA}`)", CM.VOL_MES, True,
                         lambda: consulta_volume(cons, ant, gcs, c.corte, col_rota=CM.META_ROTA))
    curva_ant = medir("curva", f"curva diária {lab_ant} (BAND, por `{CM.DATA}`)", CM.VOL_MES, False,
                      lambda: consulta_curva(cons, ant))
    curva_ref = medir("curva_ref", f"curva diária {lab_ref} (BAND, por `{CM.DATA}`)", CM.VOL_MES, False,
                      lambda: consulta_curva(cons, anomes))
    metas_ant = medir("metas", f"metas {lab_ant} (fontes.carregar_metas)", f"{CM.META_VOLUME}, {CM.META_COBERTURA}",
                      False, lambda: fontes.carregar_metas(cons, ant, None), "volume")
    neg_ant = medir("neg", f"META_NEG {lab_ant}, mês inteiro, por rota da meta", CM.META_NEG, False,
                    lambda: fontes._por_rota(cons, CM.META_NEG, ant, gcs, None, col_rota=CM.META_ROTA), "volume")
    neg_ant_corte = medir("neg_corte", f"META_NEG {lab_ant} {ate}, por rota da meta", CM.META_NEG, True,
                          lambda: fontes._por_rota(cons, CM.META_NEG, ant, gcs, None, filtro_ate(cons, c.corte),
                                                   col_rota=CM.META_ROTA))
    cob_ant = medir("cob", f"cobertura {lab_ant} {ate}, rota x cliente (todas as gerências)", CM.COB_MES, True,
                    lambda: consulta_cobertura(cons, ant, gcs, c.corte), "cobertura")
    cob_ant_mes = medir("cob_mes", f"cobertura {lab_ant}, mês inteiro (amostra: {', '.join(amostra)})", CM.COB_MES,
                        False, lambda: consulta_cobertura(cons, ant, gcs_amostra))
    cob_ant_srv = medir("cob_srv", f"cobertura {lab_ant} {ate}, só rota x agrupador (amostra)", CM.COB_MES, True,
                        lambda: consulta_cobertura(cons, ant, gcs_amostra, c.corte, por_cliente=False))
    cob_ref = medir("cob_ref", f"cobertura {lab_ref}, rota x cliente (amostra)", CM.COB_MES, False,
                    lambda: consulta_cobertura(cons, anomes, gcs_amostra))
    gcm_ant = medir("gc_meta", f"gerência da meta por rota, {lab_ant}", COL_GC_COMERCIAL_META, False,
                    lambda: consulta_gc_meta(cons, ant))
    gcm_ref = medir("gc_meta_ref", f"gerência da meta por rota, {lab_ref}", COL_GC_COMERCIAL_META, False,
                    lambda: consulta_gc_meta(cons, anomes))
    # mês de referência: as consultas do gerador (em memória das seções anteriores)
    metas_ref = medir("metas_ref", f"metas {lab_ref} (as do gerador, em memória)", CM.META_VOLUME, False,
                      lambda: fontes.carregar_metas(cons, anomes, None))
    neg_ref = medir("neg_ref", f"META_NEG {lab_ref}, mês inteiro (a do gerador, em memória)", CM.META_NEG, False,
                    lambda: fontes._por_rota(cons, CM.META_NEG, anomes, gcs, None, col_rota=CM.META_ROTA))
    metas_cob_ref, metas_vol_ref = metas_ref or ({}, {})

    # mês anterior com a estrutura de hoje: rotas do painel + a rota oculta dos clientes em EV* (gerência comercial)
    real_ant, ev_ant = real_por_rota(vol_ant or [])
    gc_rota_ant = dict(gc_rota)
    for r, (g, ks) in fontes.volume_eventuais(fontes.VolumeMes(eventuais=ev_ant), estado["gc_da_rota"]).items():
        real_ant[r], gc_rota_ant[r] = dict(ks), g
    metas_cob_ant, metas_vol_ant = metas_ant or ({}, {})
    meta_ant = meta_volume_por_rota(metas_vol_ant, neg_ant, gc_rota_ant, real_ant)
    meta_ref = meta_volume_por_rota(metas_vol_ref, neg_ref, gc_rota, estado["vm"].real)
    vazio3 = [0.0, 0.0, 0]
    vol_gc_ant = com_band(volume_por_gc(real_ant, meta_ant, gc_rota_ant), VOL, vazio3)
    vol_gc_ref = com_band(volume_por_gc(estado["vm"].real, meta_ref, gc_rota), VOL, vazio3)
    neg_corte_gc = soma_por_gc(neg_ant_corte, gc_rota_ant)
    neg_corte_gc["BAND"] = {k: sum(g[k] for g in list(neg_corte_gc.values())) for k in VOL}
    cob_rota_ant = cobertura_por_rota(cob_ant or [], seg_base)
    cob_rota_mes = cobertura_por_rota(cob_ant_mes or [], seg_base)
    cob_gc_ant = cobertura_por_gc(cob_rota_ant, metas_cob_ant, gc_rota)
    cob_gc_mes = cobertura_por_gc(cob_rota_mes, metas_cob_ant, gc_rota)
    cob_gc_ref = cobertura_por_gc(cobertura_por_rota(cob_ref or [], seg_base), metas_cob_ref, gc_rota)

    # E10b. as consultas: o filtro de data funciona? -------------------------------------------------------------------
    curva = curva_por_dia(curva_ant or [])
    esperado = sum(v for d, v in curva.items() if d <= c.corte) if curva_ant is not None else None
    no_fim = c.corte >= fontes.ultimo_dia(c.anterior)
    v_com = _soma_vol(real_por_rota(vol_ant)[0]) if vol_ant is not None else None
    v_sem = _soma_vol(real_por_rota(vol_ant_mes)[0]) if vol_ant_mes is not None else None
    med["vol"]["resultado"] = aceita_filtro(v_com, v_sem, esperado, no_fim)
    med["vol_mes"]["resultado"] = (None if v_sem is None or curva_ant is None else "= curva diária do mês"
                                   if abs(v_sem - sum(curva.values())) <= TOL_FILTRO * max(v_sem, 1.0) else
                                   "**difere** da curva diária do mês")
    v_meta = _soma_vol(real_por_rota(vol_ant_meta, CM.META_ROTA)[0]) if vol_ant_meta is not None else None
    med["vol_meta"]["resultado"] = (None if vol_ant_meta is None else "**não**: veio sem rota" if not v_meta else
                                    f"sim (total {_n(v_meta, 0)} x {_n(v_com, 0)} pela rota do cliente)")
    med["neg_corte"]["resultado"] = aceita_filtro(_soma_vol(neg_ant_corte), _soma_vol(neg_ant), None, no_fim)
    c_com, c_sem = clientes_na_amostra(cob_rota_ant, rotas_amostra), clientes_na_amostra(cob_rota_mes, rotas_amostra)
    cv_com = clientes_na_amostra(cobertura_por_rota(cob_ant or [], seg_base, CM.VOL_MES), rotas_amostra)
    cv_sem = clientes_na_amostra(cobertura_por_rota(cob_ant_mes or [], seg_base, CM.VOL_MES), rotas_amostra)
    med["cob"]["resultado"] = (aceita_filtro(c_com if cob_ant is not None else None,
                                             c_sem if cob_ant_mes is not None else None, None, no_fim)
                               + f"; amostra: {_n(c_com, 0)} x {_n(c_sem, 0)} clientes x item no mês")
    iguais, pares = compara_sem_cliente(cobertura_sem_cliente(cob_ant_srv or []), cob_rota_ant, rotas_amostra)
    med["cob_srv"]["resultado"] = (None if cob_ant_srv is None else
                                   f"= nº de clientes em {iguais} de {pares} rota x item (sem o KS TT)")
    for k_, linhas_ in (("gc_meta", gcm_ant), ("gc_meta_ref", gcm_ref)):
        if med[k_]["erro"] is None:
            med[k_]["resultado"] = "coluna fora do $metadata" if linhas_ is None else f"{len(gc_da_meta(linhas_))} rotas"
    for k_, linhas_ in (("curva", curva_ant), ("curva_ref", curva_ref)):
        if linhas_ is not None:
            med[k_]["resultado"] = f"{len(curva_por_dia(linhas_))} dias com venda"
    if metas_ant is not None:
        med["metas"]["resultado"] = (f"META_VOLUME em {sum(1 for ks in metas_vol_ant.values() if ks)} rotas, "
                                     f"META_COBERTURA em {sum(1 for ks in metas_cob_ant.values() if ks)}")
    if neg_ant is not None:
        med["neg"]["resultado"] = f"{len(neg_ant)} rotas"

    rel.h3("E10b. Consultas: o filtro de data funciona e quanto custa")
    rel.p(f"Cada consulta como o gerador faria (agregada no servidor). Corte: `{CM.DATA} le "
          f"{fontes.literal_data(cons, c.corte)}`. Linhas = as que o Datasphere devolveu; 'custo' = entra na estimativa do "
          "gerador (E10e).")
    rel.tabela(["consulta", "medida", "filtro de data", "resultado", "linhas", "segundos", "custo"],
               [[m["nome"], f"`{m['medida']}`", "sim" if m["data"] else "não",
                 f"**erro**: `{m['erro']}`" if m["erro"] else m["resultado"], m["linhas"], f"{m['s']:.1f}",
                 m["custo"] or None] for m in med.values()])
    if curva:
        rel.p(f"\nCurva diária de {lab_ant} (BAND): Vol Real até o corte {_n(esperado, 0)} de {_n(sum(curva.values()), 0)} "
              f"no mês ({_pct(esperado, sum(curva.values()))}); a consulta com o filtro deu {_n(v_com, 0)}.")
    elif curva_ant is not None:
        rel.p(f"\nCurva diária de {lab_ant} sem `{CM.DATA}` legível: o corte é conferido só contra o mês inteiro.")
    if curva_ref is not None and not cal.fechamento:
        cref = curva_por_dia(curva_ref)
        de_hoje = sum(v for d, v in cref.items() if d >= hoje)
        rel.p(f"Vol Real de {lab_ref} com `{CM.DATA}` >= hoje: {_n(de_hoje, 0)} de {_n(sum(cref.values()), 0)}"
              + (" (o Real do painel não é só 'até ontem': o mês anterior vai até o corte e o atual até agora)."
                 if de_hoje else " (o Real do painel vai até ontem, como o corte)."))
    rel.p(f"Cobertura na amostra: clientes x item com `{CM.COB_MES}` > 0 {_n(c_com, 0)} até o corte x {_n(c_sem, 0)} no "
          f"mês; com `{CM.VOL_MES}` > 0, {_n(cv_com, 0)} x {_n(cv_sem, 0)}. Se a cobertura ignorar o corte e o volume não, "
          f"a cobertura até o corte pode sair de `{CM.VOL_MES}` > 0 (decisão).")
    if pares:
        rel.p(f"`{CM.COB_MES}` somada por rota x agrupador (sem cliente): "
              + ("**igual ao nº de clientes** em todas as rotas x item da amostra: a cobertura até o corte cabe numa "
                 "consulta por rota (pequena)." if iguais == pares else
                 f"igual ao nº de clientes em {iguais} de {pares}: a cobertura precisa da consulta por rota x cliente "
                 "(a mais pesada)."))

    # E10c. amostra --------------------------------------------------------------------------------------------------
    def pct(t):
        return t[0] / t[1] * 100 if t and t[1] else None

    def linha_vol(g, k):
        a, b = vol_gc_ant.get(g, {}).get(k), vol_gc_ref.get(g, {}).get(k)
        a = a if a and a[2] and vol_ant is not None else None      # consulta do mês anterior com erro: "—"
        b = b if b and b[2] else None
        neg = neg_corte_gc.get(g, {}).get(k)
        pa, pb = pct(a), pct(b)
        return [g, M.LABELS[k], _n(a[0], 0) if a else None, _n(a[1], 0) if a else None, _pct2(pa, 100),
                _n(neg, 0) if neg else None, _pct2(a[0], neg) if a and neg else None,
                _n(b[0], 0) if b else None, _n(b[1], 0) if b else None, _pct2(pb, 100),
                _sinal(None if pa is None or pb is None else pb - pa, 1),
                _sinal((b[0] / a[0] - 1) * 100 if a and b and a[0] else None, 1, "%")]

    rel.h3(f"E10c. Amostra: {', '.join(amostra)} e BAND ({lab_ant} {ate} x {lab_ref})")
    rel.p(f"Volume, como o card: Real e Meta (META_VOLUME; sem ela, a META_NEG) das rotas do painel com o indicador; % = "
          f"Real ÷ Meta do mês. {lab_ant}: Real até o corte; {lab_ref}: o Vol Real do painel. Δ p.p. = % {lab_ref} − % "
          f"{lab_ant}; Δ Real = Real {lab_ref} ÷ Real {lab_ant} até o corte − 1. A META_NEG até o corte é o ritmo da meta "
          f"distribuída (rota da meta).")
    rel.tabela(["gerência", "macro", f"Real {lab_ant} {ate}", f"Meta {lab_ant}", f"% {lab_ant}",
                f"META_NEG {lab_ant} {ate}", "Real ÷ META_NEG", f"Real {lab_ref}", f"Meta {lab_ref}", f"% {lab_ref}",
                "Δ p.p.", "Δ Real"],
               [linha_vol(g, k) for g in amostra + ["BAND"] for k in VOL])

    def linha_cob(g, k):
        a, m, b = (d.get(g, {}).get(k) if q is not None else None
                   for d, q in ((cob_gc_ant, cob_ant), (cob_gc_mes, cob_ant_mes), (cob_gc_ref, cob_ref)))
        a, m, b = (t if t and t[2] else None for t in (a, m, b))
        pa, pb = pct(a), pct(b)
        return [g, M.LABELS[k], a[0] if a else None, _n(a[1], 0) if a else None, _pct2(pa, 100), m[0] if m else None,
                b[0] if b else None, _n(b[1], 0) if b else None, _pct2(pb, 100),
                _sinal(None if pa is None or pb is None else pb - pa, 1)]

    rel.p(f"\nCoberturas (clientes distintos com `{CM.COB_MES}` > 0 por rota, só nas rotas com meta do item; KS TT pelos "
          "segmentos elegíveis):")
    rel.tabela(["gerência", "item", f"Real {lab_ant} {ate}", f"Meta {lab_ant}", f"% {lab_ant}",
                f"Real {lab_ant} mês inteiro", f"Real {lab_ref}", f"Meta {lab_ref}", f"% {lab_ref}", "Δ p.p."],
               [linha_cob(g, k) for g in amostra for k in COB_E10])

    # E10d. todas as gerências, Refrigerantes --------------------------------------------------------------------------
    rel.h3(f"E10d. Refrigerantes por gerência ({lab_ant} {ate} x {lab_ref})")
    rel.tabela(["gerência", f"Real {lab_ant} {ate}", f"Meta {lab_ant}", f"% {lab_ant}", f"Real {lab_ref}",
                f"Meta {lab_ref}", f"% {lab_ref}", "Δ p.p.", "Δ Real"],
               [[r[0]] + r[2:5] + r[7:] for r in (linha_vol(g, K_REFRI) for g in _gcs_com_dados(gc_rota) + ["BAND"])])
    rel.anexos[ARQ_E10] = resumo_e10(c, vol_ant, ev_ant, esperado, vol_gc_ant, vol_gc_ref, _gcs_com_dados(gc_rota))

    # E10e. custo ------------------------------------------------------------------------------------------------------
    rel.h3("E10e. Custo: tempo no gerador e peso no payload")
    custo = [m for m in med.values() if m["custo"]]
    so_vol = [m for m in custo if m["custo"] == "volume"]
    soma, maior = sum(m["s"] for m in custo), max((m["s"] for m in custo), default=0.0)
    soma_v = sum(m["s"] for m in so_vol)
    rel.p(f"O gerador precisaria de {len(custo)} grupos de consultas ({sum(m['consultas'] for m in custo)} consultas, "
          f"{_n(sum(m['linhas'] or 0 for m in custo), 0)} linhas): Real até o corte, metas e META_NEG de {lab_ant} "
          f"(volume, {soma_v:.0f} s) e a cobertura até o corte por rota x cliente ({soma - soma_v:.0f} s). Soma "
          f"{soma:.0f} s; a maior {maior:.0f} s.")
    rel.p(f"gerar.py hoje: ~{GERAR_HOJE_S} s (21/10/2026; a seção 10 mede o desta execução). Em paralelo com as consultas "
          f"do mês (como as de hoje em `fontes.carregar`), o acréscimo fica perto da maior consulta nova ({maior:.0f} s) "
          f"se o Datasphere tiver folga; em série, +{soma:.0f} s (~{GERAR_HOJE_S + soma:.0f} s). Só com o volume: "
          f"+{soma_v:.0f} s em série.")
    chave = chave_mes_anterior(c, gc_rota_ant, real_ant, meta_ant, cob_rota_ant, metas_cob_ant)
    chave_v = chave_mes_anterior(c, gc_rota_ant, real_ant, meta_ant, None, None)
    b_tudo, b_vol = peso_chave(chave), peso_chave(chave_v)
    base = payload_base.stat().st_size if payload_base and payload_base.exists() else None
    rel.p(f"\nProposta: chave opcional `{CHAVE_E10}`, a ÚLTIMA do payload (fora de CHAVES_PAYLOAD, como SEM_COMPRA_MES; "
          "payload sem ela = bloco oculto), com o calendário do corte e, por rota do painel, [Real até o corte, Meta] de "
          "cada item de `IND` (null onde o card não tem o indicador):")
    rel.p('`{"MES_LABEL": "' + calmod.rotulo_mes(c.anterior) + f'", "DIA_UTIL": {c.n_ant}, "TOTAL_DIAS_UTEIS": '
          f'{c.total_ant}, "DATA_CORTE": "{c.corte.isoformat()}", "IND": ["VOL REFRIGERANTES", ...], "ROTAS": '
          '{"<rota>": [[real, meta], ..., null]}}`')

    def total(b):
        if base is None:
            return "sem o payload publicado para comparar"
        mb = (base + b) / 1e6
        return f"{_n(mb, 2)} MB" + (f" **(acima do limite de atenção de {LIMITE_PAYLOAD_MB:.0f} MB)**"
                                    if mb > LIMITE_PAYLOAD_MB else "")
    rel.tabela(["variante", "rotas", "chave", "payload com a chave"], [
        ["5 macros + 13 coberturas", len(chave["ROTAS"]), f"{_n(b_tudo / 1e3)} KB", total(b_tudo)],
        ["só os 5 macros", len(chave_v["ROTAS"]), f"{_n(b_vol / 1e3)} KB", total(b_vol)]])
    rel.p("Payload publicado (`frontend/data/payload.json` do checkout): "
          + (f"{_n(base / 1e6, 2)} MB." if base is not None else "não encontrado.")
          + f" Limite de atenção: {LIMITE_PAYLOAD_MB:.0f} MB.")

    # E10f. riscos e dúvidas -------------------------------------------------------------------------------------------
    rel.h3("E10f. Riscos e dúvidas para decisão")
    gca, gcr = gc_da_meta(gcm_ant or []), gc_da_meta(gcm_ref or [])
    if gcm_ant is None:
        rel.p(f"- `{COL_GC_COMERCIAL_META}` fora do $metadata (ou a consulta falhou): sem a gerência da meta por mês.")
    else:
        mud = rotas_que_mudaram(gca, gcr, gc_rota)
        rel.p(f"- **Rotas que mudaram de gerência** (gerência da meta, `{COL_GC_COMERCIAL_META}`, em {lab_ant} x hoje): "
              f"{len(mud)}" + (": " + "; ".join(f"{_codigo(r)} {a} → {p or b}" for r, a, b, p in mud[:E10_MAX_ROTAS])
                               + (" …" if len(mud) > E10_MAX_ROTAS else "") if mud else "")
              + ". Pela estrutura de hoje, o Real e a meta delas contam na gerência de hoje.")
    fora_meta = sorted((r for r in metas_vol_ant if r not in gc_rota_ant), key=_ordem_rota)
    rel.p(f"- **Rotas com meta de volume em {lab_ant} fora do painel de hoje**: {len(fora_meta)} ({_rotas_txt(fora_meta)}); "
          f"META_VOLUME de Refrigerantes delas: {_n(sum(metas_vol_ant[r].get(K_REFRI, 0.0) for r in fora_meta), 0)} "
          "(fica fora da comparação).")
    sem_ind = meta_volume_por_rota(metas_vol_ant, neg_ant, gc_rota)   # sem o Real: None = sem META_VOLUME nem META_NEG
    sem_meta = sorted((r for r in gc_rota if r != M.rota_eventuais(gc_rota[r])
                       and all(sem_ind[r][k] is None for k in VOL)), key=_ordem_rota)
    rel.p(f"- **Rotas do painel sem meta de volume em {lab_ant}** (novas?): {len(sem_meta)} ({_rotas_txt(sem_meta)}); Real "
          f"de {lab_ant} até o corte nelas (Refrigerantes): {_n(sum(real_ant.get(r, {}).get(K_REFRI, 0.0) for r in sem_meta), 0)}"
          " (entra com meta 0, como o card, desde 27/10/2026).")
    ev_fora = _soma_vol({r: ks for r, ks in real_ant.items() if M.rota_eventual(r)})
    ocultas = _soma_vol({r: real_ant[r] for r, g in gc_rota_ant.items() if r == M.rota_eventuais(g) and r in real_ant})
    outras = sorted((r for r in real_ant if r not in gc_rota_ant and not M.rota_eventual(r)), key=_ordem_rota)
    rel.p(f"- **Real de {lab_ant} até o corte fora do painel**: rotas EV* {_n(ev_fora, 0)} (5 macros; entram na rota "
          f"oculta da gerência comercial, como no gerador: {_n(ocultas, 0)}); outras rotas "
          f"{_n(_soma_vol({r: real_ant[r] for r in outras}), 0)} ({_rotas_txt(outras)}).")
    if vol_ant_meta is not None:
        por_meta = soma_por_gc(real_por_rota(vol_ant_meta, CM.META_ROTA)[0], gc_rota)
        por_cli = soma_por_gc(real_ant, gc_rota_ant)
        dif = [[g, _n(por_cli[g][K_REFRI], 0), _n(por_meta[g][K_REFRI], 0), _cx(por_meta[g][K_REFRI] - por_cli[g][K_REFRI])]
               for g in _gcs_com_dados(gc_rota) if abs(por_meta[g][K_REFRI] - por_cli[g][K_REFRI]) >= 0.5]
        rel.p(f"- **Estrutura**: `{CM.ROTA}` é a rota ATUAL do cliente: o Real de {lab_ant} pela rota do cliente é o mês "
              f"anterior com a estrutura de hoje (cliente transferido leva a venda antiga para a rota nova); pela rota da "
              f"meta (`{CM.META_ROTA}`) fica mais perto do que o painel mostrou em {lab_ant}. Refrigerantes até o corte, "
              "gerências com diferença:")
        rel.tabela(["gerência", "pela rota do cliente (hoje)", "pela rota da meta", "diferença"],
                   dif or [["—", None, None, "nenhuma"]])
    rel.p("\nDecisões da Karen (21/10/2026), seguidas pela chave `MES_ANTERIOR` do gerador (gerador/mes_anterior.py):")
    rel.p(f"1. Mês anterior com menos dias úteis: o dia útil fica limitado ao total dele (vale ele inteiro; hoje: dia "
          f"{c.n_ant}; o proporcional seria {c.n_proporcional}).")
    rel.p("2. Fechamento: fechamento x fechamento (o mês fechado contra o anterior a ele inteiro, com as metas dele).")
    rel.p("3. Estrutura: Real do mês anterior pela rota ATUAL do cliente, na gerência de hoje; o Real das rotas EV* na "
          "rota oculta da gerência comercial, como o do mês de referência.")
    rel.p("4. Base do %: Real até o corte ÷ meta do mês anterior inteiro (META_VOLUME da rota da meta; sem ela, "
          "META_NEG), o % real dos medidores da Executiva.")
    rel.p("5. Por enquanto só Volume (os 5 macros): as coberturas ficam fora desta rodada (a E10 continua medindo).")
    rel.p("6. Ficam fora: Todos a Bordo (chaves INC), Del Valle Frut, Imperdoáveis e Venda Zero.")
    rel.p("7. KS TT do mês anterior pelo segmento de hoje: só quando as coberturas entrarem.")


# ------------------------------------------------------------------ E14: pré-venda do dia e mês anterior inteiro
# Caderno de Vendas, Frente 2 (19/11/2026): confere com o dado real as duas chaves novas do payload (PRE_VENDA e
# MES_ANT_CHEIO, gerador/caderno.py). Com rede, depois da E10. Só contagens, totais e códigos de rota e gerência:
# NUNCA nomes nem códigos de clientes.
VOL_CAD = M.INDICADORES_CADERNO_VOL     # 5 macros + Del Valle Frut
COB_CAD = M.INDICADORES_CADERNO_COB     # 13 do ICS GC / Novos Negócios + 3 chaves INC
E14_MAX_VIOL = 20                       # rota x item listadas nas violações (as demais só contadas)


def _rot(k: str) -> str:
    """Rótulo do indicador no relatório (os do volume extra não estão em M.LABELS)."""
    return M.LABELS.get(k) or M.VOLUME_EXTRA.get(k, {}).get("label") or k


def _razao(parte: float | None, total: float | None) -> str | None:
    """'12,3%' da parte sobre o total; None sem base."""
    return None if parte is None or not total else f"{parte / total * 100:.1f}%".replace(".", ",")


def disponiveis_do_payload(p: dict | None, rotas: list[str]) -> tuple[dict[str, set[str]], bool]:
    """({rota: indicadores disponíveis}, veio do payload?). Sem payload publicado, tudo disponível (o relatório diz)."""
    if not p or not p.get("DATA"):
        return {r: set(VOL_CAD) | set(COB_CAD) for r in rotas}, False
    return ({r: {k for k, b in d["indicators"].items() if not (b or {}).get("unavailable", True)}
             for svs in p["DATA"].values() for rs in svs.values() for r, d in rs.items()}, True)


def soma_vol_gc(por_rota: dict | None, gc_rota: dict[str, str], itens: list[str]) -> dict[str, dict[str, float]]:
    """{gerência: {indicador: soma}} de um volume por rota, nas rotas do painel. Como `soma_por_gc`, mas com a lista de
    indicadores por parâmetro: o Del Valle Frut não está em VOL (os 5 macros) e sairia zerado."""
    out: dict = {}
    for r, ks in (por_rota or {}).items():
        gc = gc_rota.get(r)
        if gc is None:
            continue
        for k, v in ks.items():
            if k in itens:
                out.setdefault(gc, {})[k] = out.setdefault(gc, {}).get(k, 0.0) + v
    return out


def com_band_num(por_gc: dict, gcs: list[str], itens: list[str]) -> dict[str, dict[str, float]]:
    """{gerência: {item: soma}} com todas as gerências (zero onde falta) e a linha 'BAND'."""
    out = {g: {k: float((por_gc.get(g) or {}).get(k, 0.0)) for k in itens} for g in gcs}
    out["BAND"] = {k: sum(g[k] for g in out.values()) for k in itens}
    return out


def soma_cob_gc(cob: dict, gc_rota: dict[str, str], itens: list[str]) -> dict[str, dict[str, int]]:
    """{gerência: {item: clientes cobertos}} somando as rotas do painel (a rota oculta das EV* inclusive), + BAND."""
    out: dict = {g: {k: 0 for k in itens} for g in set(gc_rota.values())}
    for r, ks in cob.items():
        gc = gc_rota.get(r)
        if gc is None:
            continue
        for k in itens:
            out[gc][k] += len(ks.get(k, ()))
    out["BAND"] = {k: sum(g[k] for g in out.values()) for k in itens}
    return out


def viola_inteiro(cheio: dict, ate: dict, itens: list[str], tamanho: bool = False) -> list[str]:
    """Rota x item em que o mês INTEIRO ficou menor que o truncado até o corte (impossível). `tamanho`: os valores são
    conjuntos de PVs (cobertura) e a comparação é pelo nº de clientes."""
    fora = []
    for r in sorted(set(cheio) | set(ate), key=_ordem_rota):
        for k in itens:
            a = ate.get(r, {}).get(k)
            if a is None:
                continue
            b = cheio.get(r, {}).get(k)
            va, vb = (len(a), len(b or ())) if tamanho else (a, b or 0.0)
            if vb + (0 if tamanho else TOL_FILTRO * max(abs(va), 1.0)) < va:
                fora.append(f"{_codigo(r)}/{_rot(k)} ({_n(vb, 0 if tamanho else 1)} x {_n(va, 0 if tamanho else 1)})")
    return fora


def caderno_conferencia(rel: Relatorio, cons: Consulta, estado: dict, anomes: str, hoje: date,
                        payload_base: Path | None = PAYLOAD_PUBLICADO) -> None:
    """Seção E14: as chaves PRE_VENDA e MES_ANT_CHEIO com o dado real. Só relata."""
    cal, linhas_cal, gcs = estado["cal_ref"], estado.get("linhas_cal") or [], estado["gcs"]
    if "vm" not in estado:      # a seção 1 falhou: o Vol Real do mês (com a rota oculta das EV*) sai daqui
        estado["vm"] = fontes.carregar_volume_real(cons, anomes, gcs, None)
        incluir_eventuais(estado, estado["vm"])
    c = corte_mes_anterior(cal, linhas_cal)
    ant = c.anterior.strftime("%Y%m")
    lab_ref, lab_ant = calmod.rotulo_mes(c.ref), calmod.rotulo_mes(c.anterior)
    # a data da pré-venda, como o gerador a acha: o último dia com faturamento antes de hoje (decisão da Karen de
    # 07/12/2026), nunca o DATA_ONTEM e nunca o relógio. A busca é uma consulta agregada só por dia x status.
    dia_pre = caderno.DiaPreVenda(cons, cal, gcs)
    estado["dia_pre"] = dia_pre   # a E15 (itens) usa a MESMA data, como o gerador: uma busca por rodada
    t_busca = time.monotonic()
    dia = dia_pre.resolver()
    t_busca = time.monotonic() - t_busca
    med_busca = {"nome": "busca do último dia com faturamento (dia x status)", "s": t_busca,
                 "erro": None if dia else dia_pre.motivo, "consultas": dia_pre.consultas, "linhas": None}
    anomes_dia = dia_pre.anomes or anomes
    gc_rota = dict(estado["gc_rota_painel"])
    eventuais = dict(estado.get("eventuais", {}))
    seg_base = {(cl.rota, cl.pv): cl.segmento for cl in estado.get("clientes", [])}
    rel.p(f"Chaves novas do payload (`{M.CHAVE_PRE_VENDA}` e `{M.CHAVE_MES_ANT_CHEIO}`, gerador/caderno.py), para o "
          f"Caderno de Vendas. **Nenhuma tela lê ainda.** Volume = `{CM.VOL_MES}` nos 6 agrupadores de volume "
          f"(5 macros + Del Valle Frut) com `{CM.NF_STATUS}` em M.STATUS_NF_REAL; cobertura = `{CM.COB_MES}` > 0 nos "
          "16 itens (ICS GC, Novos Negócios e as 3 chaves INC), sem NF cancelada, KS TT só nos 4 segmentos foco. "
          f"A pré-venda é do **último dia com faturamento antes de hoje** ({_d(dia) or 'nenhum'}; decisão da "
          "Karen de 07/12/2026, como o caderno antigo do SAC: sábado, domingo e feriado valem se houve nota), "
          f"**nunca o relógio da máquina e nunca o `DATA_ONTEM`**; o volume dela vai pela **rota da meta** "
          f"(`{CM.META_ROTA}`) e a cobertura "
          f"pela **rota em que a venda foi faturada** (`{CM.ROTA}`), de propósito. `{M.CHAVE_MES_ANT_CHEIO}` = "
          f"{lab_ant} INTEIRO, com o volume pela rota do cliente, como a `{M.CHAVE_MES_ANTERIOR}` (que não muda em "
          "nada). Só contagens, totais e códigos de rota.")

    med: dict[str, dict] = {}

    def medir(chave, nome, fn):
        antes = len(getattr(cons, "tempos", []))
        inicio = time.monotonic()
        try:
            res, erro = fn(), None
        except Exception as err:  # noqa: BLE001
            res, erro = None, f"{type(err).__name__}: {err}"
            print(traceback.format_exc(), file=sys.stderr)
        novos = getattr(cons, "tempos", [])[antes:]
        med[chave] = {"nome": nome, "s": time.monotonic() - inicio, "erro": erro, "consultas": len(novos),
                      "linhas": sum(t[2] for t in novos) if novos else (len(res) if isinstance(res, list) else None)}
        return res

    pre_vol = pre_cob = None
    if dia:
        pre_vol = medir("pre_vol", f"pré-venda de volume {dia:%d/%m} ({anomes_dia}), por rota da meta",
                        lambda: caderno.consulta_volume(cons, anomes_dia, gcs, CM.META_ROTA, dia))
        pre_cob = medir("pre_cob", f"pré-venda de cobertura {dia:%d/%m} ({anomes_dia}), rota x cliente",
                        lambda: caderno.consulta_cobertura(cons, anomes_dia, gcs, dia))
    cheio_vol = medir("cheio_vol", f"volume de {lab_ant} INTEIRO, por rota do cliente",
                      lambda: caderno.consulta_volume(cons, ant, gcs, CM.ROTA))
    cheio_cob = medir("cheio_cob", f"cobertura de {lab_ant} INTEIRO, rota x cliente",
                      lambda: caderno.consulta_cobertura(cons, ant, gcs))
    vendas_ref = medir("cob_ref", f"cobertura de {lab_ref} (mês de referência, fontes.carregar_vendas)",
                       lambda: fontes.carregar_vendas(cons, anomes, gcs, None, Online(atualizado_em=calmod.agora())))
    cob_ref = None if vendas_ref is None else vendas_ref[0]
    seg_venda = {} if vendas_ref is None else vendas_ref[-1]   # segmento na venda do mês (KS TT de quem saiu da rota)
    # o mês anterior ATÉ O CORTE: as mesmas consultas da E10 (a ConsultaCronometrada guarda a resposta: custo zero
    # se a E10 já rodou). O volume tem só os 5 macros e a cobertura, os 13 itens do ICS GC e dos Novos Negócios.
    ate_vol = ate_cob = None
    if c.corte:
        ate_vol = medir("ate_vol", f"volume de {lab_ant} até {c.corte:%d/%m} (o da {M.CHAVE_MES_ANTERIOR}, da E10)",
                        lambda: consulta_volume(cons, ant, gcs, c.corte))
        ate_cob = medir("ate_cob", f"cobertura de {lab_ant} até {c.corte:%d/%m} (a da E10, 13 itens)",
                        lambda: consulta_cobertura(cons, ant, gcs, c.corte))

    def bloco(lv, lc, col_rota):
        if lv is None or lc is None:
            return caderno.Bloco(erro="consulta falhou")
        vol, vol_ev = caderno.real_por_rota(lv, col_rota)
        cob, cob_ev, segs = caderno.cobertos_por_rota(lc)
        return caderno.Bloco(vol, vol_ev, cob, cob_ev, segs)

    pre = bloco(pre_vol, pre_cob, CM.META_ROTA) if dia else caderno.Bloco(erro=dia_pre.motivo)
    cheio = bloco(cheio_vol, cheio_cob, CM.ROTA)

    def filtra_cob(r: str, por_ind: dict, segs: dict) -> dict:
        """O KS TT do payload (payload._filtra_ks_tt): o segmento do roster da rota e, para quem saiu dela, o da
        venda — o do mês de referência na frente, como o gerador faz."""
        def elegivel(pv):
            s = seg_base.get((r, pv)) or seg_venda.get(pv) or segs.get(pv)
            return normalizar(s) in M.SEGMENTOS_KS_TT
        return {k: {pv for pv in pvs if elegivel(pv)} if k == "KS TT" else set(pvs) for k, pvs in por_ind.items()}

    # as rotas e a disponibilidade de cada indicador saem do payload publicado (é o que decide o null)
    base = saida.ler(payload_base) if payload_base else None
    rotas_pay = [r for svs in (base or {}).get("DATA", {}).values() for rs in svs.values() for r in rs]
    rotas = rotas_pay or sorted(gc_rota, key=_ordem_rota)
    disp, do_payload = disponiveis_do_payload(base, rotas)
    d = caderno.Dados(dia, c.anterior, c.total_ant, pre, cheio, anomes_dia=dia_pre.anomes)
    ev_rotas = {r: gc for r, gc in gc_rota.items() if r == M.rota_eventuais(gc)} or eventuais
    k_pre, k_cheio, avisos = caderno.chaves(d, rotas, ev_rotas, disp, filtra_cob)

    # E14z. a data da pré-venda e como foi achada --------------------------------------------------------------------
    rel.h3("E14z. A data da pré-venda (último dia com faturamento antes de hoje)")
    mesmo_mes = bool(dia) and dia.strftime("%Y%m") == anomes
    rel.tabela(["item", "valor"], [
        ["hoje (do calendário do payload)", _d(cal.hoje)],
        ["data escolhida", (_d(dia) if dia else "nenhuma")],   # o _d já traz o dia da semana
        ["dias corridos atrás", dia_pre.dias_atras],
        ["`ANOMES_REF` dela", dia_pre.anomes],
        ["mês de referência do payload", f"{anomes} ({lab_ref})"],
        ["é o mês de referência?", "sim" if mesmo_mes else "**não**"],
        ["`DATA_ONTEM` (a regra de ATÉ 07/12/2026)", _d(cal.data_ontem) or "nenhum"],
        ["mudou em relação ao `DATA_ONTEM`?", "não" if dia == cal.data_ontem else "**sim**"],
        ["consultas da busca", dia_pre.consultas],
        ["segundos da busca", f"{t_busca:.1f}"],
        ["janela da procura", f"{M.PRE_VENDA_DIAS_ATRAS} dias (`M.PRE_VENDA_DIAS_ATRAS`)"],
        ["como foi achada", dia_pre.motivo or "—"],
    ])
    rel.p(f"\nA busca é **uma consulta agregada só por `{CM.DATA}` x `{CM.NF_STATUS}`** (sem rota, sem agrupador "
          f"e sem cliente), com a janela fechada no `$filter` e o Vol Real (`{CM.VOL_MES}` com `{CM.NF_STATUS}` em "
          "M.STATUS_NF_REAL) > 0 na BAND; ela devolve poucas dezenas de linhas, então **não** é o caso da regra "
          '"`DATA_MOVIMENTO` nunca no groupby", que fala de rota x agrupador x dia (~25 mil linhas e ~150 s por '
          "medida). Na virada do mês a busca desce para o mês anterior (duas consultas) e as consultas da pré-venda "
          "usam o `ANOMES_REF` **daquela** data. Sem nenhuma nota na janela, a chave fica fora, com aviso.")
    if dia and not mesmo_mes:
        rel.p(f"\n> **A data NÃO está no mês de referência** ({anomes}): é de {dia_pre.anomes}. Acontece no 1º "
              "dia útil do mês (a última nota é do mês anterior) e no **fechamento** (o payload é de M-1 e hoje "
              "está em M). A regra é a mesma de propósito (decisão da Karen de 07/12/2026), mas então as "
              'comparações "o dia não pode passar o mês" da E14a e da E14b, e os avisos equivalentes de '
              "`validacao.py`, **não se aplicam** — são meses diferentes.")

    # E14a. pré-venda de volume x Vol Real do mês --------------------------------------------------------------------
    rel.h3(f"E14a. Pré-venda de volume ({_d(dia) or 'sem nenhum dia com faturamento'}) x Vol Real de {lab_ref}")
    if pre.erro:
        rel.p(f"Sem a pré-venda nesta execução ({pre.erro}).")
    else:
        gcs_tab = _gcs_com_dados(gc_rota)
        por_gc_dia = com_band_num(soma_vol_gc(pre.vol, gc_rota, VOL_CAD), gcs_tab, VOL_CAD)
        por_gc_mes = com_band_num(soma_vol_gc(estado["vm"].real, gc_rota, VOL_CAD), gcs_tab, VOL_CAD)
        linhas = []
        for g in gcs_tab + ["BAND"]:
            cel = []
            for k in VOL_CAD:
                v_dia, v_mes = por_gc_dia[g][k], por_gc_mes[g][k]
                cel.append(f"{_n(v_dia, 0)} / {_n(v_mes, 0)}" + (f" ({_razao(v_dia, v_mes)})" if v_mes else ""))
            linhas.append([g] + cel)
        rel.tabela(["gerência"] + [_rot(k) for k in VOL_CAD], linhas)
        rel.p(f"\nCélula: **pré-venda do dia / Vol Real do mês (razão)**, em caixas. Sanidade"
              + ("" if mesmo_mes else f" (NÃO vale aqui: a data é de {dia_pre.anomes}, outro mês — ver E14z)")
              + f": com o painel no dia "
              f"útil {cal.dia_ontem} de {cal.total_dias_uteis}, um dia sozinho deve ficar perto de "
              f"{_razao(1.0, float(cal.dia_ontem or 1))} do acumulado e nunca mais que o mês. **Zero numa gerência "
              "NÃO é defeito desde 07/12/2026**: a data é o último dia com faturamento da BAND, e gerência que não "
              "faturou nesse dia fica com 0, como no caderno antigo (num sábado, por exemplo, só a Matriz e algumas "
              "outras aparecem). Zero na BAND INTEIRA, sim, é para investigar. A pré-venda "
              "vai pela rota da META e o Vol Real do mês pela rota do CLIENTE: por rota os dois não se comparam; "
              "por gerência e na BAND, sim. A coluna do Del Valle Frut soma o agrupador CRU, em qualquer gerência; "
              f"na chave ele só tem valor nas rotas de {', '.join(M.VOLUME_EXTRA['VOL DEL VALLE FRUT']['gcs'])} "
              "(nas outras é `null`, como o painel), porque é só lá que o indicador existe.")

    # E14b. pré-venda de cobertura x cobertura do mês ----------------------------------------------------------------
    rel.h3(f"E14b. Pré-venda de cobertura x cobertura de {lab_ref}")
    if pre.erro or cob_ref is None:
        rel.p("Sem a pré-venda de cobertura nesta execução.")
    else:
        cob_mes = {r: filtra_cob(r, ks, {}) for r, ks in cob_ref.items()}
        cob_dia = {r: filtra_cob(r, pre.cob.get(r, {}), pre.segmentos) for r in pre.cob}
        for r, gc in ev_rotas.items():   # rota oculta das EV*: a cobertura vem pela gerência comercial
            cob_dia[r] = filtra_cob(r, pre.cob_ev.get(gc, {}), pre.segmentos)
        gc_dia, gc_mes = soma_cob_gc(cob_dia, gc_rota, COB_CAD), soma_cob_gc(cob_mes, gc_rota, COB_CAD)
        rel.p("Por item (BAND; clientes distintos que compraram o item **naquele dia** — não é \"quem entrou na "
              "cobertura no dia\": quem já tinha comprado antes no mês conta de novo):")
        rel.tabela(["item", f"pré-venda {dia:%d/%m}", f"cobertura {lab_ref}", "razão", "rotas com o item no dia"],
                   [[_rot(k), gc_dia["BAND"][k], gc_mes["BAND"][k], _razao(gc_dia["BAND"][k], gc_mes["BAND"][k]),
                     sum(1 for r, ks in cob_dia.items() if r in gc_rota and ks.get(k))] for k in COB_CAD])
        rel.p("\nPor gerência (soma dos 16 itens, clientes x item):")
        rel.tabela(["gerência", f"pré-venda {dia:%d/%m}", f"cobertura {lab_ref}", "razão"],
                   [[g, sum(gc_dia[g].values()), sum(gc_mes[g].values()),
                     _razao(sum(gc_dia[g].values()), sum(gc_mes[g].values()))]
                    for g in _gcs_com_dados(gc_rota) + ["BAND"]])
        fora = [f"{_codigo(r)}/{_rot(k)} ({len(ks.get(k, ()))} x {len(cob_mes.get(r, {}).get(k, ()))})"
                for r, ks in sorted(cob_dia.items(), key=lambda kv: _ordem_rota(kv[0])) for k in COB_CAD
                if r in gc_rota and len(ks.get(k, ())) > len(cob_mes.get(r, {}).get(k, ()))]
        rel.p(f"\nCobertura do dia maior que a do mês (impossível"
              + ("" if mesmo_mes else f", mas a data é de {dia_pre.anomes}, outro mês — ver E14z")
              + "; as duas contam na rota da venda): "
              f"**{len(fora)}** rota x item" + (": " + ", ".join(fora[:E14_MAX_VIOL]) if fora else "."))

    # E14c. mês anterior INTEIRO x MES_ANTERIOR (até o corte) --------------------------------------------------------
    rel.h3(f"E14c. {lab_ant} INTEIRO x {M.CHAVE_MES_ANTERIOR}"
           + (f" (até {c.corte:%d/%m})" if c.corte else " (sem corte nesta execução)"))
    if cheio.erro:
        rel.p(f"Sem o mês anterior inteiro nesta execução ({cheio.erro}).")
    else:
        real_ate = real_por_rota(ate_vol)[0] if ate_vol is not None else {}
        gcs_tab = _gcs_com_dados(gc_rota)
        gc_cheio = com_band_num(soma_vol_gc(cheio.vol, gc_rota, VOL), gcs_tab, VOL)
        gc_ate = com_band_num(soma_vol_gc(real_ate, gc_rota, VOL), gcs_tab, VOL)
        rel.p(f"Volume por gerência (os 5 macros da `{M.CHAVE_MES_ANTERIOR}`; célula: **inteiro / até o corte "
              "(razão do truncado)**):")
        rel.tabela(["gerência"] + [_rot(k) for k in VOL],
                   [[g] + [f"{_n(gc_cheio[g][k], 0)} / {_n(gc_ate[g][k], 0)}"
                           + (f" ({_razao(gc_ate[g][k], gc_cheio[g][k])})" if gc_cheio[g][k] else "")
                           for k in VOL]
                    for g in gcs_tab + ["BAND"]])
        viol_v = viola_inteiro(cheio.vol, real_ate, VOL)
        rel.p(f"\nVolume: rota x macro em que o mês inteiro ficou **menor** que o truncado (impossível): "
              f"**{len(viol_v)}**" + (": " + ", ".join(viol_v[:E14_MAX_VIOL]) if viol_v else "."))
        if ate_cob is None:
            rel.p("Cobertura até o corte indisponível (a consulta da E10 falhou): sem a comparação.")
        else:
            cob_ate = cobertura_por_rota(ate_cob, seg_base)
            cob_cheio = {r: filtra_cob(r, cheio.cob.get(r, {}), cheio.segmentos) for r in set(cheio.cob) | set(cob_ate)}
            rel.p(f"\nCobertura (BAND; os {len(COB_E10)} itens do ICS GC e dos Novos Negócios, que a E10 traz até o "
                  "corte; as 3 chaves INC ficam fora porque a E10 não as consulta):")
            rel.tabela(["item", f"{lab_ant} inteiro", f"até {c.corte:%d/%m}", "razão"],
                       [[_rot(k), sum(len(ks.get(k, ())) for ks in cob_cheio.values()),
                         sum(len(ks.get(k, ())) for ks in cob_ate.values()),
                         _razao(sum(len(ks.get(k, ())) for ks in cob_ate.values()),
                                sum(len(ks.get(k, ())) for ks in cob_cheio.values()))] for k in COB_E10])
            viol_c = viola_inteiro(cob_cheio, cob_ate, COB_E10, tamanho=True)
            rel.p(f"\nCobertura: rota x item em que o mês inteiro ficou **menor** que o truncado: **{len(viol_c)}**"
                  + (": " + ", ".join(viol_c[:E14_MAX_VIOL]) if viol_c else "."))

    # E14d. tempo e peso ---------------------------------------------------------------------------------------------
    rel.h3("E14d. Tempo das consultas novas e peso no payload")
    rel.tabela(["consulta", "consultas", "linhas", "segundos", "erro"],
               [[m["nome"], m["consultas"], m["linhas"], f"{m['s']:.1f}", m["erro"]]
                for m in [med_busca] + list(med.values())])
    base_b = len(saida.serializar(base)) if base else None
    rel.p("")
    linhas_peso = []
    for nome, chave in ((M.CHAVE_PRE_VENDA, k_pre), (M.CHAVE_MES_ANT_CHEIO, k_cheio)):
        if chave is None:
            linhas_peso.append([nome, None, None, "fora (consulta falhou ou valor inválido)"])
            continue
        b = len(saida.serializar({nome: chave})) - 1
        linhas_peso.append([nome, len(chave["ROTAS"]), f"{_n(b / 1e3)} KB",
                            f"{_n((base_b + b) / 1e6, 2)} MB" if base_b else None])
    rel.tabela(["chave", "rotas", "acrescenta", "payload publicado + ela"], linhas_peso)
    rel.p(f"Payload publicado (`frontend/data/payload.json` do checkout): "
          + (f"{_n(base_b / 1e6, 2)} MB." if base_b else "não encontrado.")
          + f" Limite de atenção: {LIMITE_PAYLOAD_MB:.0f} MB. O tempo acima é o da conferência (consultas em série); "
          "no gerador as quatro rodam em threads daemon junto com as do mês, com o limite de "
          f"{M.CADERNO_LIMITE_S:.0f} s, e a busca da data roda DENTRO da thread da 1ª consulta de pré-venda que a "
          "pede (uma só por rodada: o `caderno.py` e o `caderno_itens.py` compartilham o `DiaPreVenda`).")
    for a in avisos:
        rel.p(f"- **Aviso de `caderno.chaves`:** {a}")

    # E14e. rotas com null -------------------------------------------------------------------------------------------
    rel.h3("E14e. Rotas com `null` em cada chave")
    rel.p("`null` = a rota não tem o indicador no payload (`unavailable`: sem meta e sem dado). A disponibilidade "
          + ("saiu do payload publicado do checkout." if do_payload else
             "**não pôde ser lida** (payload publicado não encontrado): tudo contou como disponível."))
    for nome, chave in ((M.CHAVE_PRE_VENDA, k_pre), (M.CHAVE_MES_ANT_CHEIO, k_cheio)):
        if chave is None:
            rel.p(f"\n- `{nome}`: fora do payload nesta execução.")
            continue
        rs = chave["ROTAS"]
        tudo_v = sorted((r for r, v in rs.items() if all(x is None for x in v["v"])), key=_ordem_rota)
        tudo_c = sorted((r for r, v in rs.items() if all(x is None for x in v["c"])), key=_ordem_rota)
        rel.p(f"\n- `{nome}`: {len(rs)} rotas; **todo o volume null** em {len(tudo_v)} ({_rotas_txt(tudo_v)}); "
              f"**toda a cobertura null** em {len(tudo_c)} ({_rotas_txt(tudo_c)}).")
        rel.tabela(["indicador", "rotas com null"],
                   [[_rot(k), sum(1 for v in rs.values() if v["v"][i] is None)]
                    for i, k in enumerate(chave["IND_VOL"])]
                   + [[_rot(k), sum(1 for v in rs.values() if v["c"][i] is None)]
                      for i, k in enumerate(chave["IND_COB"])])


# ------------------------------------------------------------------ E15: itens da planilha de segmentação
# Descoberta e conferência dos itens da planilha de segmentação (chave CADERNO_ITENS; R-BO-08, R-BO-11, R-BO-12;
# PN-77). A parte com rede (`descoberta_itens`) acha a grafia do agrupador na fonte, a meta, o macro que contém cada
# item de volume e os campos do B2B, e mede o que o gerador vai publicar com as funções do próprio
# gerador/caderno_itens.py; grava ARQ_E15 ao lado do relatório, para a parte sem rede (`secao_itens_payload`, que
# confere a chave do payload gerado contra ela). Só nomes de agrupador e de coluna, contagens, totais e códigos de rota.
ARQ_E15 = "e15_caderno_itens.json"
E15_MAX_CANDIDATOS = 12
E15_MAX_ROTAS = 40
TOL_E15 = 0.1               # caixas: arredondamento de 1 casa, como a TOL_CADERNO da validação
COLUNAS_SAC_ITENS = ["GC", "Item", "Meta", "Real"]
E15_TIPOS = {"vol": "volume", "cob": "cobertura", "fat": "faturamento"}
# A lista de itens é FECHADA desde 30/11/2026 e mora em `M.ITENS_CADERNO` (item, medida, agrupador EXATO, macro):
# a E15 CONFERE essa tabela contra a fonte, não descobre mais nada. A regra de descoberta de 27/11/2026 (um
# candidato só + casamento exato) saiu porque deixava fora itens cujo nome exato existe na fonte, só com variantes
# ao lado (Powerade, Kapo, Monster, Sucos, Sprite...).


def variantes_do_item(item: str, agrupador: str | None, agrupadores: list[str]) -> list[str]:
    """Os OUTROS agrupadores da fonte cuja `chave_texto` contém a do item (contexto da E15a: é o que a regra antiga
    chamava de "candidatos" e o que a tornava frágil). Nunca escolhe nada: a lista fechada já decidiu."""
    chave = chave_texto(item)
    return sorted({a for a in agrupadores if chave in chave_texto(a) and a != agrupador}, key=chave_texto)


def ler_tela_sac_itens(caminho: Path) -> tuple[str, dict[tuple[str, str], dict[str, float | None]]]:
    """(comentário, {(sigla, chave_texto do item): {Meta, Real}}) do CSV `itens_AAAA-MM-DD.csv` (';',
    GC;Item;Meta;Real; '#' = comentário com a fonte e o horário). Mesmas regras do refri_*.csv."""
    bruto = caminho.read_bytes()
    try:
        texto = bruto.decode("utf-8-sig")
    except UnicodeDecodeError:
        texto = bruto.decode("cp1252")
    comentario, cabecalho, dados = "", False, {}
    for n, linha in enumerate(texto.splitlines(), 1):
        linha = linha.strip()
        if not linha or linha.startswith("#"):
            comentario = comentario or linha.lstrip("#").strip()
            continue
        campos = [c.strip() for c in linha.split(";")]
        onde = f"{caminho.name}, linha {n}"
        if not cabecalho:
            if [normalizar(c) for c in campos] != [normalizar(c) for c in COLUNAS_SAC_ITENS]:
                raise ErroTelaSac(f"{onde}: o cabeçalho tem de ser {';'.join(COLUNAS_SAC_ITENS)} (veio: {linha})")
            cabecalho = True
            continue
        if len(campos) != len(COLUNAS_SAC_ITENS):
            raise ErroTelaSac(f"{onde}: {len(campos)} colunas; o esperado são {len(COLUNAS_SAC_ITENS)} "
                              f"({';'.join(COLUNAS_SAC_ITENS)})")
        gc = M.codigo_gc(campos[0])
        if gc not in M.GC_NOMES:
            raise ErroTelaSac(f"{onde}: gerência {campos[0]!r} não é uma das siglas do painel ({' '.join(M.GC_NOMES)})")
        chave = (gc, chave_texto(campos[1]))
        if chave in dados:
            raise ErroTelaSac(f"{onde}: gerência {gc} e item {campos[1]!r} repetidos")
        dados[chave] = {c: _numero_sac(v, f"{onde}, {c}") for c, v in zip(COLUNAS_SAC_ITENS[2:], campos[2:])}
    if not cabecalho:
        raise ErroTelaSac(f"{caminho.name}: sem o cabeçalho {';'.join(COLUNAS_SAC_ITENS)}")
    return comentario, dados


def arquivo_sac_itens(hoje: date, pasta: Path = PASTA_SAC) -> Path:
    return pasta / f"itens_{hoje:%Y-%m-%d}.csv"


# ---- export do SAC como ele sai (metas_itens_*.csv e metas_b2b_*.csv) -------------------------------------------
# Formato do próprio SAP Analytics Cloud, sem edição: CSV com aspas e vírgula, 1ª linha com as medidas, 2ª com os
# nomes das dimensões e, no fim, um apêndice ("Informações técnicas", filtros) que não é dado. Duas formas:
#
#   metas_itens  "","Measures","Meta Cobertura","Meta Volume"          -> 2 dimensões (gerência, agrupador)
#                "Gerência Comercial (Meta SAP)","Agrupador Produto ","",""
#                "Gc. An","Agua Mineral","1880","421399.99"
#   metas_b2b    "Measures","Meta B2B","Meta B2B Faturamento"          -> 1 dimensão (gerência)
#                "Gerência Comercial (Meta SAP)","",""
#                "Gc. An","776","1960899.22"
#
# As duas são lidas pela mesma função: as medidas começam depois da célula "Measures" e o que sobra à esquerda são as
# dimensões. Só linhas cujo 1º campo é uma gerência 'Gc. *' são dado; o resto (vazias e o apêndice) é ignorado.
# NUNCA mexer no `itens_AAAA-MM-DD.csv` (ler_tela_sac_itens), que é o formato digitado à mão e segue valendo.
ARQS_SAC_METAS = {"itens": "metas_itens_{d:%Y-%m-%d}.csv", "b2b": "metas_b2b_{d:%Y-%m-%d}.csv"}
MEDIDA_SAC = {"vol": "Meta Volume", "cob": "Meta Cobertura"}          # metas_itens_*.csv, por agrupador
MEDIDA_SAC_B2B = {"cob": "Meta B2B", "fat": "Meta B2B Faturamento"}   # metas_b2b_*.csv, por gerência
# tolerâncias do aceite das metas (decisão da Karen, 30/11/2026)
TOL_SAC_VOL, TOL_SAC_COB, TOL_SAC_FAT = 0.5, 0.0, 1.0


def _numero_export_sac(txt: str, onde: str) -> float | None:
    """Número do export do SAC: ponto é separador DECIMAL ('421399.99'), vazio = sem o dado."""
    t = txt.strip().replace(" ", "").replace(" ", "")
    if not t:
        return None
    try:
        return float(t)
    except ValueError:
        raise ErroTelaSac(f"{onde}: {txt.strip()!r} não é número (o export do SAC usa ponto decimal)") from None


def ler_export_sac_metas(caminho: Path) -> tuple[list[str], dict[tuple[str, str], dict[str, float | None]]]:
    """(medidas, {(sigla da gerência, chave_texto da 2ª dimensão): {medida: valor}}) de um export do SAC.

    Sem 2ª dimensão (metas_b2b), a chave é (sigla, ''). Gerência fora das 16 do painel = erro (o arquivo é o export
    de "Gerência Comercial (Meta SAP)"); linha que não começa com uma gerência é ignorada (apêndice e vazias).
    """
    import csv
    bruto = caminho.read_bytes()
    try:
        texto = bruto.decode("utf-8-sig")
    except UnicodeDecodeError:
        texto = bruto.decode("cp1252")
    linhas = list(csv.reader(texto.splitlines()))
    cabecalho = next((l for l in linhas if "Measures" in l), None)
    if cabecalho is None:
        raise ErroTelaSac(f"{caminho.name}: sem a linha de medidas (célula 'Measures')")
    medidas = cabecalho[cabecalho.index("Measures") + 1:]
    n_dim = len(cabecalho) - len(medidas)
    if not medidas or n_dim < 1:
        raise ErroTelaSac(f"{caminho.name}: cabeçalho inesperado ({cabecalho})")
    dados: dict[tuple[str, str], dict[str, float | None]] = {}
    for n, campos in enumerate(linhas, 1):
        if len(campos) != len(cabecalho) or not normalizar(campos[0]).startswith("GC."):
            continue
        onde = f"{caminho.name}, linha {n}"
        gc = M.codigo_gc(campos[0])
        if gc not in M.GC_NOMES:
            raise ErroTelaSac(f"{onde}: gerência {campos[0]!r} não é uma das siglas do painel "
                              f"({' '.join(M.GC_NOMES)})")
        chave = (gc, chave_texto(campos[1]) if n_dim > 1 else "")
        if chave in dados:
            raise ErroTelaSac(f"{onde}: gerência {gc} e {campos[1]!r} repetidos")
        dados[chave] = {m: _numero_export_sac(v, f"{onde}, {m}")
                        for m, v in zip(medidas, campos[n_dim:])}
    if not dados:
        raise ErroTelaSac(f"{caminho.name}: nenhuma linha de gerência 'Gc. *'")
    return medidas, dados


def soma_itens_por_gc(chave: dict, gc_rota: dict[str, str], eventuais: dict[str, str]) -> dict:
    """{(gerência ou 'BAND', item): [meta, real, rotas com o item, rotas com null, tendência, meta do dia]} da chave
    CADERNO_ITENS, somando as rotas de cada gerência (a oculta das EV* na gerência dela, como o painel)."""
    ind = {c: chave.get(f"IND_{c.upper()}") or [] for c in ("vol", "cob", "fat")}
    out: dict = defaultdict(lambda: [0.0, 0.0, 0, 0, 0.0, 0.0])
    for r, vals in (chave.get("ROTAS") or {}).items():
        gc = gc_rota.get(r) or eventuais.get(r)
        if not gc:
            continue
        for tipo, ks in ind.items():
            for i, k in enumerate(ks):
                par = ((vals or {}).get({"vol": "v", "cob": "c", "fat": "f"}[tipo]) or [None] * len(ks))[i]
                for escopo in (gc, "BAND"):
                    t = out[(escopo, (tipo, k))]
                    if par is None:
                        t[3] += 1
                        continue
                    t[0] += par[0] or 0.0
                    t[1] += par[1] or 0.0
                    t[2] += 1
                    if tipo == "vol":
                        t[5] += (par[3] or 0.0)
                        t[4] += (par[4] if par[4] is not None else par[1] or 0.0)
    return dict(out)


def aceite_metas_sac(rel: Relatorio, chave: dict, somas: dict, colunas_gc: list[str], hoje: date,
                     pasta_sac: Path = PASTA_SAC) -> dict:
    """Aceite das METAS da chave CADERNO_ITENS contra os exports do SAC do dia (`metas_itens_*.csv` e
    `metas_b2b_*.csv`, como saíram do SAC).

    Por gerência x item: Σ da meta das rotas do payload daquela gerência (o que `soma_itens_por_gc` já somou, com a
    rota oculta das EV* na gerência dela) x a meta do SAC do agrupador do item — Meta Volume no volume, Meta
    Cobertura na cobertura e Meta B2B / Meta B2B Faturamento nos dois itens de B2B. Tolerância: 0,5 cx no volume,
    0 cliente na cobertura e R$ 1 no faturamento. Gerência que não aparece no CSV = "sem SAC", nunca erro.
    """
    arqs = {nome: pasta_sac / padrao.format(d=hoje) for nome, padrao in ARQS_SAC_METAS.items()}
    faltam = [a.name for a in arqs.values() if not a.exists()]
    if faltam:
        rel.p(f"\n**Metas do SAC**: sem o(s) export(s) do dia (`{'`, `'.join(faltam)}` em "
              "`backend/conferencia/sac/`; formato no README).")
        return {"sem_arquivo": faltam}
    try:
        _, sac_itens = ler_export_sac_metas(arqs["itens"])
        _, sac_b2b = ler_export_sac_metas(arqs["b2b"])
    except ErroTelaSac as erro:
        rel.p(f"\n**Metas do SAC: export fora do formato: {erro}**")
        return {"erro": str(erro)}
    gcs_itens = {g for g, _ in sac_itens}
    tol = {"vol": TOL_SAC_VOL, "cob": TOL_SAC_COB, "fat": TOL_SAC_FAT}
    casas = {"vol": 1, "cob": 0, "fat": 2}

    def do_sac(tipo: str, k: str, g: str) -> float | None:
        """Meta do SAC daquele item na gerência; None = a gerência não está no export (sem SAC)."""
        if k == M.ITEM_CADERNO_B2B:
            linha = sac_b2b.get((g, ""))
            return None if linha is None else (linha.get(MEDIDA_SAC_B2B[tipo]) or 0.0)
        ag = M.AGRUPADORES_CADERNO_ITENS.get(k)
        if ag is None or g not in gcs_itens:
            return None
        # gerência no export mas sem linha daquele agrupador = sem meta = 0 (não é "sem SAC")
        return (sac_itens.get((g, chave_texto(ag))) or {}).get(MEDIDA_SAC[tipo]) or 0.0

    rel.p(f"\n**Metas do SAC** (`{arqs['itens'].name}` e `{arqs['b2b'].name}`, exports como saíram do SAC). Por "
          "gerência x item: Σ da meta das rotas do payload daquela gerência x a meta do SAC do agrupador. "
          f"Tolerância: {_n(TOL_SAC_VOL)} cx no volume, {_n(TOL_SAC_COB, 0)} cliente na cobertura e "
          f"R$ {_n(TOL_SAC_FAT, 0)} no faturamento. Gerência fora do export = \"sem SAC\".")
    grade, totais, detalhe = [], [], []
    n_ok = n_div = n_sem = 0
    for tipo in M.MEDIDAS_CADERNO_ITENS:
        for k in chave.get(f"IND_{tipo.upper()}") or []:
            celulas, soma_chave, soma_sac, tem_sac = [], 0.0, 0.0, False
            for g in colunas_gc:
                meta = somas.get((g, (tipo, k)), [0.0])[0]
                sac = do_sac(tipo, k, g)
                if sac is None:
                    celulas.append("—")
                    n_sem += 1
                    continue
                tem_sac = True
                soma_chave += meta
                soma_sac += sac
                if abs(meta - sac) <= tol[tipo]:
                    celulas.append("OK")
                    n_ok += 1
                else:
                    celulas.append("**DIV**")
                    n_div += 1
                    detalhe.append([g, M.rotulo_item_caderno(k), E15_TIPOS[tipo], _n(meta, casas[tipo]),
                                    _n(sac, casas[tipo]), _sinal(meta - sac, casas[tipo])])
            grade.append([M.rotulo_item_caderno(k), E15_TIPOS[tipo]] + celulas)
            ok_tot = tem_sac and abs(soma_chave - soma_sac) <= tol[tipo] * max(1, len(colunas_gc))
            totais.append([M.rotulo_item_caderno(k), E15_TIPOS[tipo],
                           _n(soma_chave, casas[tipo]) if tem_sac else None,
                           _n(soma_sac, casas[tipo]) if tem_sac else None,
                           _sinal(soma_chave - soma_sac, casas[tipo]) if tem_sac else None,
                           "sem SAC" if not tem_sac else ("OK" if ok_tot else "**DIVERGE**")])
    rel.tabela(["item", "medida"] + colunas_gc, grade)
    rel.p("\nTotal das gerências com SAC (BAND das que o export traz):")
    rel.tabela(["item", "medida", "meta (chave)", "meta (SAC)", "dif", "aceite"], totais)
    if detalhe:
        rel.p(f"\n**{len(detalhe)} célula(s) gerência x item DIVERGEM:**")
        rel.tabela(["gerência", "item", "medida", "meta (chave)", "meta (SAC)", "dif"], detalhe)
    rel.p(f"\n{n_ok} de {n_ok + n_div} células de gerência x item com SAC bateram "
          f"({n_div} DIVERGE, {n_sem} sem SAC).")
    return {"ok": n_ok, "diverge": n_div, "sem_sac": n_sem,
            "detalhe": [f"{d[0]}/{d[1]}" for d in detalhe][:40]}


def descoberta_itens(rel: Relatorio, cons: Consulta, estado: dict, anomes: str, hoje: date,
                     pasta_sac: Path = PASTA_SAC) -> None:
    """Seção E15: o que o Datasphere tem para os itens da planilha de segmentação no mês `anomes`."""
    from gerador import caderno_itens as CI

    gc_rota, gcs = estado["gc_rota_painel"], estado["gcs"]
    cal = estado["cal_ref"]
    colunas_gc = _gcs_com_dados(gc_rota)
    rel.p(f"Mês {anomes}, `{M.OBJ_META}`. Lista FECHADA de {len(M.ITENS_CADERNO)} entradas "
          f"(`M.ITENS_CADERNO`; R-BO-08/R-BO-11/R-BO-12; PN-77). "
          f"Agrupador da venda `{CM.AGRUPADOR}`, da meta `{CM.META_AGRUPADOR}`; casamento pela `chave_texto` (sem "
          "acento, caixa, espaço ou pontuação), como a E8. Só nomes de agrupador e de coluna, contagens, totais e "
          "códigos de rota.")

    # E15a. a lista FECHADA contra a fonte ----------------------------------------------------------------
    rel.h3("E15a. Lista FECHADA: o agrupador de cada item existe na fonte?")
    t0 = time.monotonic()
    venda = sorted({limpar(l.get(CM.AGRUPADOR)) for l in
                    cons.linhas(M.OBJ_META, [CM.AGRUPADOR, CM.VOL_MES, CM.COB_MES], eq(CM.ANOMES, anomes))})
    meta_ag = sorted({limpar(l.get(CM.META_AGRUPADOR)) for l in
                      cons.linhas(M.OBJ_META, [CM.META_AGRUPADOR, CM.META_COBERTURA], eq(CM.META_ANOMES, anomes))})
    uniao = sorted(set(venda) | set(meta_ag), key=chave_texto)
    por_chave = {chave_texto(a): a for a in uniao}
    rel.p(f"{len(venda)} agrupadores distintos na venda e {len(meta_ag)} na meta ({len(uniao)} na união). "
          "**A lista é FECHADA desde 30/11/2026** (`M.ITENS_CADERNO`): item -> agrupador EXATO, igualdade depois de "
          "`normalizar`, NUNCA \"contém\". A regra de descoberta de 27/11/2026 (um candidato só + casamento exato) "
          "SAIU: ela deixava fora itens cujo nome exato existe na fonte, só com variantes ao lado. Aqui a E15 só "
          "CONFERE a tabela contra a fonte. Agrupador da lista que não esteja na fonte deixa o item `null` em todas "
          "as rotas, com aviso no log — nunca outro agrupador no lugar.")
    linhas, faltam_fonte = [], []
    for k, medida, ag, macro in M.ITENS_CADERNO:
        if ag is None:                      # B2B: não é agrupador de produto
            linhas.append([M.rotulo_item_caderno(k), E15_TIPOS[medida], "não é agrupador", "—", "—",
                           f"ver E15d (`{CM.ORIGEM_PEDIDO}`)", "—"])
            continue
        achado = por_chave.get(chave_texto(ag))
        exato = achado == ag
        if achado is None:
            faltam_fonte.append(f"{M.rotulo_item_caderno(k)} ({ag!r})")
        outras = variantes_do_item(k, ag, uniao)
        linhas.append([M.rotulo_item_caderno(k), E15_TIPOS[medida], repr(ag),
                       "sim" if ag in venda else "não", "sim" if ag in meta_ag else "não",
                       "**NÃO ESTÁ NA FONTE**" if achado is None else
                       ("ok" if exato else f"**só por grafia: fonte tem {achado!r}**"),
                       ", ".join(repr(a) for a in outras[:E15_MAX_CANDIDATOS])
                       + (" …" if len(outras) > E15_MAX_CANDIDATOS else "") or "—"])
    rel.tabela(["item", "medida", "agrupador da lista", "na venda", "na meta", "confere",
                "outros agrupadores que contêm o nome (contexto)"], linhas)
    n_vol = len(M.INDICADORES_CADERNO_ITENS_VOL)
    n_cob = len(M.INDICADORES_CADERNO_ITENS_COB)
    rel.p(f"\n{len(M.ITENS_CADERNO)} entradas na lista: {n_vol} de volume, {n_cob} de cobertura e "
          f"{len(M.INDICADORES_CADERNO_ITENS_FAT)} de faturamento (o B2B conta na cobertura e no faturamento, sem "
          f"agrupador). "
          + (f"**Agrupador da lista ausente na fonte: {', '.join(faltam_fonte)} — esse(s) item(ns) sai(em) `null` "
             "em todas as rotas.**" if faltam_fonte else "Todos os agrupadores da lista existem na fonte."))
    if M.EQUIVALENCIAS_CADERNO_ITENS:
        rel.p("\nNomes da planilha que são o MESMO item/agrupador já listado (não criam entrada nova, "
              "`M.EQUIVALENCIAS_CADERNO_ITENS`):")
        rel.tabela(["nome na planilha", "é o item/chave"],
                   [[nome, alvo] for nome, alvo in M.EQUIVALENCIAS_CADERNO_ITENS.items()])
    nomes_itens = [f"{k} ({E15_TIPOS[m]})" for k, m, _, _ in M.ITENS_CADERNO]

    # E15b. meta de cada item ------------------------------------------------------------------------------
    rel.h3("E15b. Meta de cada item que entrou (por gerência)")
    linhas_meta = cons.linhas(M.OBJ_META, [CM.META_ROTA, CM.META_AGRUPADOR, CM.META_COBERTURA, CM.META_VOLUME,
                                           CM.META_NEG],
                              e(eq(CM.META_ANOMES, anomes),
                                ou(CM.META_AGRUPADOR, list(M.AGRUPADORES_CADERNO_ITENS.values()))))
    mv, mc, mn = CI.metas_por_rota(linhas_meta)
    rel.p(f"`{CM.META_VOLUME}` e `{CM.META_COBERTURA}` pelo MAIOR valor por rota (o servidor não soma: vem uma linha "
          f"por valor), como `fontes.carregar_metas`; `{CM.META_NEG}` somada. Rotas do painel; a rota oculta das EV* "
          "não tem meta.")
    linhas = []
    for k in M.INDICADORES_CADERNO_ITENS_VOL:
        com_mv = [r for r in gc_rota if mv.get(r, {}).get(k, 0.0) > 0]
        com_mn = [r for r in gc_rota if mn.get(r, {}).get(k, 0.0) > 0]
        por_gc = Counter(gc_rota[r] for r in com_mv)
        linhas.append([M.rotulo_item_caderno(k), "volume", _n(sum(mv.get(r, {}).get(k, 0.0) for r in gc_rota), 0),
                       len(com_mv), len(com_mn),
                       "; ".join(f"{g} {por_gc[g]}" for g in colunas_gc if por_gc[g]) or "nenhuma"])
    for k in M.ITENS_CADERNO_COB:
        com = [r for r in gc_rota if mc.get(r, {}).get(k, 0.0) > 0]
        por_gc = Counter(gc_rota[r] for r in com)
        linhas.append([M.rotulo_item_caderno(k), "cobertura", _n(sum(mc.get(r, {}).get(k, 0.0) for r in gc_rota), 0),
                       len(com), None, "; ".join(f"{g} {por_gc[g]}" for g in colunas_gc if por_gc[g]) or "nenhuma"])
    rel.tabela(["item", "medida", "meta (soma)", "rotas com meta > 0", "rotas com META_NEG > 0",
                "rotas com meta por gerência"], linhas)
    sem_meta = [M.rotulo_item_caderno(k) for k in M.INDICADORES_CADERNO_ITENS_VOL
                if not any(mv.get(r, {}).get(k, 0.0) > 0 for r in gc_rota)]
    sem_meta += [M.rotulo_item_caderno(k) for k in M.ITENS_CADERNO_COB
                 if not any(mc.get(r, {}).get(k, 0.0) > 0 for r in gc_rota)]
    rel.p("\nOnde NÃO há meta o item entra com meta `null` (a tela do Caderno mostra \"sem meta\" e o Real), nunca "
          "com a meta de outra medida: "
          + (f"**sem meta em nenhuma rota: {', '.join(sem_meta)}**." if sem_meta
             else "todos os itens têm meta em alguma rota."))

    # E15c. recorte: o item está contido em qual macro? ----------------------------------------------------
    rel.h3("E15c. Recorte: o item de volume está contido em qual macro?")
    agrupadores_cont = list(M.AGRUPADORES_VOLUME.values()) + list(M.AGRUPADORES_CADERNO_ITENS_VOL)
    prod: dict = defaultdict(set)
    for l in cons.linhas(M.OBJ_META, [CM.AGRUPADOR, "CD_PRODUTO_Produto", CM.VOL_MES],
                         e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, agrupadores_cont))):
        prod[limpar(l.get(CM.AGRUPADOR))].add(limpar(l.get("CD_PRODUTO_Produto")))
    rel.p("Conjunto de `CD_PRODUTO_Produto` de cada agrupador no mês: o item é RECORTE do macro quando todo produto "
          "dele está no macro. **Os macros nunca se somam entre si e o item nunca se soma ao macro** (R-VOL-01/02).")
    linhas, soltos = [], []
    for k, ag in M.ITENS_CADERNO_VOL.items():
        ps = prod.get(ag, set())
        dentro = [km for km, am in M.AGRUPADORES_VOLUME.items() if ps and ps <= prod.get(am, set())]
        esperado_macro = M.MACRO_DO_ITEM_CADERNO.get(k)
        if not dentro:
            soltos.append(M.rotulo_item_caderno(k))
        linhas.append([M.rotulo_item_caderno(k), repr(ag), len(ps),
                       ", ".join(M.LABELS.get(d, d) for d in dentro) or "**NENHUM MACRO**",
                       M.LABELS.get(esperado_macro, esperado_macro),
                       "ok" if esperado_macro in dentro else "**DIVERGE**"])
    rel.tabela(["item", "agrupador", "produtos no mês", "contido em", "macro no mapeamento", "confere"], linhas)
    if soltos:
        rel.p(f"\n**Atenção: item de volume fora de todo macro: {', '.join(soltos)}.** (A validação compara o Real do "
              "item com o do macro que o contém; sem macro não há comparação.)")

    # E15d. B2B --------------------------------------------------------------------------------------------
    rel.h3("E15d. B2B: a coluna que identifica o pedido e o faturamento pelo B2B")
    colunas = set(cons.colunas(M.OBJ_META))
    colunas_base = set(cons.colunas(M.OBJ_BASE_CLIENTE))
    faltam = [c for c in (CM.ORIGEM_PEDIDO, CM.FATURAMENTO, CM.META_B2B, CM.META_B2B_FAT) if c not in colunas]
    rel.p(f"No `$metadata` de {M.OBJ_META}: `{CM.ORIGEM_PEDIDO}` (origem do pedido), `{CM.FATURAMENTO}` "
          f"(faturamento realizado, R$), `{CM.META_B2B}` (meta de clientes) e `{CM.META_B2B_FAT}` (meta em R$). "
          f"Na base de clientes, `FL_DIGITALIZADO_B2B` (\"Digitalizado B2B\", R-BO-11): "
          f"{'existe' if 'FL_DIGITALIZADO_B2B' in colunas_base else 'NÃO existe'}; é atributo do CLIENTE (está "
          "digitalizado), não \"comprou pelo B2B no mês\", então a cobertura NÃO sai dele.")
    if faltam:
        rel.p(f"**Colunas ausentes: {', '.join(faltam)}. Os dois itens de B2B ficam FORA (null em todas as rotas).**")
    else:
        origens = cons.linhas(M.OBJ_META, [CM.ORIGEM_PEDIDO, CM.FONTE, CM.FATURAMENTO, CM.COB_MES, CM.VOL_MES],
                              eq(CM.ANOMES, anomes))
        rel.p(f"\nValores de `{CM.ORIGEM_PEDIDO}` no mês (agregado no servidor, sem agrupador no groupby: com "
              "agrupador a mesma venda se repete nos agrupadores sobrepostos e o faturamento sairia somado muitas "
              "vezes):")
        rel.tabela([CM.ORIGEM_PEDIDO, CM.FONTE, "faturamento (R$)", "cobertura", "volume"],
                   [[repr(limpar(l.get(CM.ORIGEM_PEDIDO))), repr(limpar(l.get(CM.FONTE))),
                     _n(numero(l.get(CM.FATURAMENTO)), 2), _n(numero(l.get(CM.COB_MES)), 0),
                     _n(numero(l.get(CM.VOL_MES)))] for l in origens])
        tem_b2b = any(normalizar(l.get(CM.ORIGEM_PEDIDO)) == normalizar(M.VALOR_ORIGEM_B2B) for l in origens)
        rel.p(f"\nValor `{M.VALOR_ORIGEM_B2B}` presente: **{'sim' if tem_b2b else 'NÃO'}** — é o campo inequívoco "
              "para \"cobertura B2B\" (clientes distintos que compraram pelo B2B no mês) e \"faturamento B2B (R$)\", "
              "então os dois itens entram nesta etapa.")
        lin_mb = cons.linhas(M.OBJ_META, [CM.META_ROTA, CM.META_B2B, CM.META_B2B_FAT], eq(CM.META_ANOMES, anomes))
        por_rota: dict = defaultdict(lambda: (set(), set()))
        for l in lin_mb:
            r = fontes._rota(l.get(CM.META_ROTA))
            if r:
                por_rota[r][0].add(numero(l.get(CM.META_B2B)))
                por_rota[r][1].add(numero(l.get(CM.META_B2B_FAT)))
        multi = sorted(r for r, (a, b) in por_rota.items() if len(a) > 1 or len(b) > 1)
        mb, mbf = CI.metas_b2b_por_rota(lin_mb)
        rel.p(f"\n`{CM.META_B2B}` e `{CM.META_B2B_FAT}` são medidas de ROTA (não de agrupador): {len(por_rota)} rotas "
              f"na fonte, {len(multi)} com mais de um valor"
              + (f" (**{', '.join(multi[:E15_MAX_ROTAS])}**)" if multi else "")
              + f". Soma do maior por rota: {_n(sum(mb.values()), 0)} clientes e R$ {_n(sum(mbf.values()), 2)}; "
              f"rotas do painel com meta de clientes > 0: {sum(1 for r in gc_rota if mb.get(r, 0.0) > 0)}, "
              f"com meta em R$ > 0: {sum(1 for r in gc_rota if mbf.get(r, 0.0) > 0)}.")

    # E15e. o que a chave CADERNO_ITENS vai trazer ---------------------------------------------------------
    rel.h3("E15e. O que a chave CADERNO_ITENS vai trazer (pelas funções do gerador)")
    t_consultas = time.monotonic()
    # a data da pré-venda é a que a E14 achou (o gerador compartilha o mesmo DiaPreVenda); sem a E14, busca aqui
    dia_pre = estado.get("dia_pre") or caderno.dia_pre_venda(cons, cal, gcs)
    carga = CI.Carga(cons, cal, dia_pre, corte_mes_anterior(cal, estado["linhas_cal"]).anterior, gcs, None,
                     limite_s=10 * 60)
    dados, avisos = carga.resultado()
    segundos = carga.segundos
    rel.p(f"Consultas de `gerador/caderno_itens.py` (as mesmas que o gerar.py dispara em threads daemon): "
          f"{segundos:.1f} s" + (f" · **avisos: {'; '.join(avisos)}**" if avisos else "") + ".")
    if dados is None:
        rel.p("**A carga dos itens falhou: a chave ficaria fora do payload e nenhuma outra mudaria.**")
        rel.anexos[ARQ_E15] = {"mes": anomes, "entra": nomes_itens, "erro": "; ".join(avisos)}
        return
    # as rotas ocultas das EV* já estão em gc_rota_painel (incluir_eventuais), como no payload
    eventuais = dict(estado.get("eventuais") or {})
    rotas_chave = sorted(gc_rota)
    chave, avisos_chave = CI.chave(dados, cal, rotas_chave, eventuais, lambda r, por_ind, segs: por_ind)
    if chave is None:
        rel.p(f"**A chave ficaria FORA do payload: {'; '.join(avisos_chave)}.**")
        rel.anexos[ARQ_E15] = {"mes": anomes, "entra": nomes_itens, "erro": "; ".join(avisos_chave)}
        return
    somas = soma_itens_por_gc(chave, gc_rota, eventuais)
    # Real dos macros por gerência: o vm da seção 1 já tem a rota oculta das EV* (incluir_eventuais), como o payload
    real_macro: dict = defaultdict(lambda: defaultdict(float))
    for r, ks in estado["vm"].real.items():
        gc = gc_rota.get(r)
        if gc:
            for km, v in ks.items():
                real_macro[gc][km] += v
                real_macro["BAND"][km] += v
    rel.p(f"Por gerência e BAND, com a oculta das EV* na gerência dela (como o painel). Tendência e meta do dia só no "
          f"volume e fora do fechamento. Macro ao lado: o Real do item tem de ser **<=** o do macro (tolerância "
          f"{_n(TOL_E15)} cx).")
    for tipo in ("vol", "cob", "fat"):
        ks = chave.get(f"IND_{tipo.upper()}") or []
        for k in ks:
            macro = M.MACRO_DO_ITEM_CADERNO.get(k) if tipo == "vol" else None
            rel.h3(f"E15e · {M.rotulo_item_caderno(k)} ({E15_TIPOS[tipo]})")
            linhas = []
            for g in colunas_gc + ["BAND"]:
                meta, real, n_ok, n_null, tend, dia = somas.get((g, (tipo, k)), [0.0, 0.0, 0, 0, 0.0, 0.0])
                casas = 2 if tipo == "fat" else (1 if tipo == "vol" else 0)
                rm = real_macro[g].get(macro) if macro else None
                linhas.append([g, _n(meta, casas), _n(real, casas), _pct(real, meta), n_ok, n_null,
                               _n(tend, casas) if tipo == "vol" and not cal.fechamento else None,
                               _n(dia, casas) if tipo == "vol" and not cal.fechamento else None,
                               _n(rm, 1) if rm is not None else None,
                               None if rm is None else ("ok" if real <= rm + TOL_E15 else "**MAIOR QUE O MACRO**")])
            rel.tabela(["escopo", "meta", "Real", "%", "rotas com o item", "rotas com null", "tendência",
                        "meta do dia", f"Real do macro ({M.LABELS.get(macro, macro) if macro else '—'})",
                        "item <= macro"], linhas)
    tamanho = len(saida.serializar({M.CHAVE_CADERNO_ITENS: chave})) - 1
    rel.p(f"\nTamanho da chave: {tamanho / 1000:.1f} KB em {len(chave['ROTAS'])} rotas "
          f"({len(chave['IND_VOL'])} itens de volume, {len(chave['IND_COB'])} de cobertura, "
          f"{len(chave['IND_FAT'])} de faturamento).")
    pre_cheio = []
    for nome, bloco in ((M.CHAVE_PRE_VENDA, dados.pre), (M.CHAVE_MES_ANT_CHEIO, dados.cheio)):
        pre_cheio.append([nome, "erro: " + bloco.erro if bloco.erro else "ok", len(bloco.vol), len(bloco.cob),
                          _n(sum(v for ks in bloco.vol.values() for v in ks.values()), 1) if not bloco.erro else None])
    rel.p(f"\nFim das tabelas de índice da {M.CHAVE_PRE_VENDA} e da {M.CHAVE_MES_ANT_CHEIO} (os itens com agrupador; "
          "o B2B não entra nelas):")
    rel.tabela(["chave", "situação", "rotas com volume", "rotas com cobertura", "volume somado"], pre_cheio)

    # E15f. aceite contra a tela do SAC (opcional) --------------------------------------------------------
    rel.h3("E15f. Aceite contra a tela do SAC (opcional)")
    arq = arquivo_sac_itens(hoje, pasta_sac)
    if not arq.exists():
        rel.p(f"sem tela do SAC para os itens nesta data (`backend/conferencia/sac/{arq.name}`; formato no README).")
    else:
        try:
            comentario, sac = ler_tela_sac_itens(arq)
        except ErroTelaSac as erro:
            rel.p(f"**CSV do SAC fora do formato: {erro}**")
        else:
            rel.p(f"Fonte: {comentario or arq.name}. Tolerância: {_n(TOL_E15)} cx no volume e 0 cliente na "
                  "cobertura; meta comparada em inteiros.")
            linhas, difs = [], 0
            for (g, chave_item), v in sorted(sac.items()):
                achado = [(tipo, k) for tipo in ("vol", "cob", "fat")
                          for k in (chave.get(f"IND_{tipo.upper()}") or []) if chave_texto(k) == chave_item]
                if not achado:
                    linhas.append([g, chave_item, "—", "—", "—", "—", "item fora da chave"])
                    continue
                tipo, k = achado[0]
                meta, real = somas.get((g, (tipo, k)), [0.0, 0.0, 0, 0, 0.0, 0.0])[:2]
                tol = 0.0 if tipo == "cob" else TOL_E15
                ok_m = v["Meta"] is None or _inteiro(meta) == _inteiro(v["Meta"])
                ok_r = v["Real"] is None or abs(real - v["Real"]) <= tol
                difs += 0 if (ok_m and ok_r) else 1
                linhas.append([g, M.rotulo_item_caderno(k), _n(meta, 0), _n(v["Meta"], 0),
                               _n(real, 1 if tipo != "cob" else 0), _n(v["Real"], 1 if tipo != "cob" else 0),
                               "OK" if ok_m and ok_r else "**DIVERGE**"])
            rel.tabela(["gerência", "item", "meta (chave)", "meta (SAC)", "Real (chave)", "Real (SAC)", "aceite"],
                       linhas)
            rel.p(f"\n{len(linhas) - difs} de {len(linhas)} células do SAC bateram.")
    # as metas do SAC, dos exports do dia como saíram do SAC (obrigatório desde 30/11/2026)
    aceite_sac = aceite_metas_sac(rel, chave, somas, colunas_gc, hoje, pasta_sac)

    rel.anexos[ARQ_E15] = {
        "aceite_metas_sac": aceite_sac,
        "mes": anomes, "entra": nomes_itens, "fora": faltam_fonte,
        "segundos": round(segundos, 1), "tamanho_kb": round(tamanho / 1000, 1),
        "consultas_s": round(time.monotonic() - t_consultas, 1), "agrupadores_s": round(t_consultas - t0, 1),
        "ind": {c: chave.get(f"IND_{c.upper()}") for c in ("vol", "cob", "fat")},
        "por_gc": {f"{g}|{tipo}|{k}": [round(v[0], 2), round(v[1], 2), v[2], v[3]]
                   for (g, (tipo, k)), v in somas.items()},
        "macro": {g: {k: round(v, 1) for k, v in ks.items()} for g, ks in real_macro.items()},
    }


def secao_itens_payload(rel: Relatorio, payload: dict | None, ref: dict | None = None,
                        tempo: float | None = None) -> None:
    """Seção E15 (payload): a chave CADERNO_ITENS do payload que o gerar.py gravou, contra a consulta direta da
    E15e (ARQ_E15). Sem rede; só contagens, totais e códigos de rota."""
    if payload is None:
        rel.p("payload.json não gerado (o gerar.py falhou ou reprovou na validação): E15 (payload) sem dados.")
        return
    chave = payload.get(M.CHAVE_CADERNO_ITENS)
    if chave is None:
        rel.p(f"payload sem a chave `{M.CHAVE_CADERNO_ITENS}` (consulta dos itens falhou ou passou do limite): o "
              "Caderno fica sem os itens da planilha e nenhuma outra chave muda.")
        return
    gc_rota = {r: gc for gc, svs in (payload.get("DATA") or {}).items() for rotas in svs.values() for r in rotas}
    eventuais = {r: gc_rota[r] for r in (payload.get("EVENTUAIS_ROTAS") or []) if r in gc_rota}
    somas = soma_itens_por_gc(chave, {r: g for r, g in gc_rota.items() if r not in eventuais}, eventuais)
    ordem = [g for g in (payload.get("GC_ATIVAS") or []) if g in set(gc_rota.values())]
    rel.p(f"Mês {payload.get('MES_LABEL')} · caso: "
          f"{'FECHAMENTO' if payload.get('FECHAMENTO') else 'normal'} · {len(chave['ROTAS'])} rotas na chave "
          f"({len(eventuais)} ocultas das EV*) · itens: {len(chave['IND_VOL'])} de volume, "
          f"{len(chave['IND_COB'])} de cobertura, {len(chave['IND_FAT'])} de faturamento"
          + (f" · consultas no gerar.py: {tempo:.1f} s" if tempo is not None else "") + ".")
    rel.p(f"\nAgrupador de cada item (chave `AGRUPADOR`): "
          + "; ".join(f"{k} = {v!r}" for k, v in sorted((chave.get("AGRUPADOR") or {}).items())) + ".")
    for tipo in ("vol", "cob", "fat"):
        ks = chave.get(f"IND_{tipo.upper()}") or []
        if not ks:
            continue
        rel.h3(f"E15 (payload) · {E15_TIPOS[tipo]}")
        linhas = []
        for k in ks:
            casas = 2 if tipo == "fat" else (1 if tipo == "vol" else 0)
            tot = somas.get(("BAND", (tipo, k)), [0.0, 0.0, 0, 0, 0.0, 0.0])
            direto = ((ref or {}).get("por_gc") or {}).get(f"BAND|{tipo}|{k}")
            residuo = None if direto is None else tot[1] - direto[1]
            macro = M.MACRO_DO_ITEM_CADERNO.get(k) if tipo == "vol" else None
            rm = ((ref or {}).get("macro") or {}).get("BAND", {}).get(macro) if macro else None
            linhas.append([M.rotulo_item_caderno(k), _n(tot[0], casas), _n(tot[1], casas), _pct(tot[1], tot[0]),
                           tot[2], tot[3], None if direto is None else _n(direto[1], casas),
                           None if residuo is None else _sinal(residuo, casas),
                           _n(rm, 1) if rm is not None else None,
                           None if rm is None else ("ok" if tot[1] <= rm + TOL_E15 else "**MAIOR QUE O MACRO**")])
        rel.tabela(["item (BAND)", "meta", "Real", "%", "rotas com o item", "rotas com null", "Real da E15e",
                    "resíduo", "Real do macro", "item <= macro"], linhas)
        for k in ks:
            casas = 2 if tipo == "fat" else (1 if tipo == "vol" else 0)
            linhas_gc = []
            for g in ordem:
                meta, real, n_ok, n_null, tend, dia = somas.get((g, (tipo, k)), [0.0, 0.0, 0, 0, 0.0, 0.0])
                linhas_gc.append([g, _n(meta, casas), _n(real, casas), _pct(real, meta), n_ok, n_null,
                                  _n(tend, casas) if tipo == "vol" and not payload.get("FECHAMENTO") else None,
                                  _n(dia, casas) if tipo == "vol" and not payload.get("FECHAMENTO") else None])
            rel.p(f"\n{M.rotulo_item_caderno(k)} por gerência:")
            rel.tabela(["gerência", "meta", "Real", "%", "rotas com o item", "rotas com null", "tendência",
                        "meta do dia"], linhas_gc)
    nulos: dict = defaultdict(list)
    for r, vals in (chave.get("ROTAS") or {}).items():
        for tipo, campo in (("vol", "v"), ("cob", "c"), ("fat", "f")):
            for k, par in zip(chave.get(f"IND_{tipo.upper()}") or [], (vals or {}).get(campo) or []):
                if par is None:
                    nulos[(tipo, k)].append(r)
    rel.p("\nRotas com `null` (a rota não tem o item: sem meta e sem dado):")
    rel.tabela(["item", "medida", "rotas com null", "códigos"],
               [[M.rotulo_item_caderno(k), E15_TIPOS[tipo], len(rs), ", ".join(sorted(rs)[:E15_MAX_ROTAS])
                 + (" …" if len(rs) > E15_MAX_ROTAS else "")]
                for (tipo, k), rs in sorted(nulos.items())] or [["nenhuma", None, 0, None]])
    com = len(saida.serializar(payload))
    sem = len(saida.serializar({k: v for k, v in payload.items() if k != M.CHAVE_CADERNO_ITENS}))
    rel.p(f"\nTamanho: payload {com / 1e6:.2f} MB; a chave acrescenta {(com - sem) / 1000:.1f} KB "
          f"(limite de atenção 8 MB)."
          + (f" Na E15e a chave tinha {ref['tamanho_kb']:.1f} KB." if ref and ref.get("tamanho_kb") else ""))
    for nome in (M.CHAVE_PRE_VENDA, M.CHAVE_MES_ANT_CHEIO):
        d = payload.get(nome)
        if d is None:
            rel.p(f"\n{nome}: ausente.")
            continue
        itens_vol = [k for k in d.get("IND_VOL") or [] if k in M.INDICADORES_CADERNO_ITENS_VOL]
        itens_cob = [k for k in d.get("IND_COB") or [] if k in M.ITENS_CADERNO_COB]
        tamanhos = {(len(v["v"]), len(v["c"])) for v in (d.get("ROTAS") or {}).values()}
        rel.p(f"\n{nome}: {len(d.get('IND_VOL') or [])} de volume e {len(d.get('IND_COB') or [])} de cobertura "
              f"({len(itens_vol)} e {len(itens_cob)} dos itens da planilha, no FIM); tamanhos por rota {tamanhos}; "
              f"as posições do painel são as primeiras: "
              + ("sim." if (d.get("IND_VOL") or [])[:len(M.INDICADORES_CADERNO_VOL_PAINEL)]
                 == M.INDICADORES_CADERNO_VOL_PAINEL else "**NÃO**."))


def main_e15(caminho: Path, pasta: Path, tempo: float | None) -> int:
    """Acrescenta a seção E15 (payload) ao relatório da pasta, antes da seção 9 (se houver)."""
    payload = json.loads(caminho.read_text(encoding="utf-8")) if caminho.exists() else None
    arq = pasta / ARQ_E15
    ref = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else None
    rel = Relatorio()
    rel.h(f"E15 (payload). {M.CHAVE_CADERNO_ITENS} do payload gerado (itens da planilha de segmentação)")
    secao_itens_payload(rel, payload, ref, tempo)
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / "relatorio_tendencia.md"
    novo = "\n".join(rel.linhas) + "\n"
    atual = destino.read_text(encoding="utf-8") if destino.exists() else ""
    marca = "\n## 9. Tempo das consultas"
    i = atual.find(marca)
    destino.write_text(atual[:i] + novo + atual[i:] if i >= 0 else atual + novo, encoding="utf-8")
    return 0


# ------------------------------------------------------------------ E16: caderno do vendedor (CADERNO_CLIENTES)
ARQ_E16 = "e16_caderno_clientes.json"      # resumo da E16 para a parte sem rede (ao lado do relatório)
E16_MAX_ROTAS = 40                         # rotas listadas por motivo (as demais só contadas)
TOL_E16 = 1.0                              # caixas: diferença por rota no aceite da E16a (decisão da Karen)
ACEITE_E16_PCT = 95.0                      # % das rotas que têm de ficar dentro da TOL_E16 (decisão da Karen)
TOL_E16_SAC = 0.1                          # caixas: aceite por cliente x item contra o SAC (E16f)
# Candidatas de "meta do dia no grão do CLIENTE" (E16a). A escolhida está em M.MEDIDA_META_DIA_CLIENTE (desde
# 01/12/2026, a META_RECUPERAVEL_ROTA, por decisão da Karen); as outras continuam medidas para a comparação ficar
# por número: a 'META_RECUP_ROTA_CONGELADA' é a prova do mês fechado e 'FX_META_NEG_CXU' é a META_NEG em Cx Unitária.
E16_CANDIDATAS = [CM.META_RECUPERAVEL, M.COL_META_DIA_CONGELADA, CM.META_DIA, CM.META_NEG, "FX_META_NEG_CXU"]


def aceite_meta_dia(por_cliente: dict[str, float], do_painel: dict[str, float],
                    escopo: set[str] | None = None, tol: float = TOL_E16,
                    minimo: float = ACEITE_E16_PCT) -> tuple[int, int, float, bool, list[str]]:
    """O aceite da medida do VENDER (decisão da Karen, 01/12/2026), função pura.

    `por_cliente` = {rota da META: Σ da medida no grão do cliente}; `do_painel` = {rota da meta: meta do dia da
    rota, como o painel mostra}. Só as rotas em que o painel TEM meta do dia (> 0) entram: com a medida zerada na
    fonte não há o que comparar. Devolve (dentro, total, %, passou, piores) — `passou` é False com total 0, porque
    aí o aceite não foi medido, não é um "ok".

    `escopo` (PN-88, 04/12/2026) = as rotas que a E16a realmente MEDIU por cliente (a consulta das
    candidatas filtra as gerências da amostra `E10_AMOSTRA`): rota fora dele não tem soma por cliente e
    entraria como "0 x meta", acusando divergência que não existe. `None` = julga todas as rotas de
    `do_painel`. Rota DENTRO do escopo sem nenhuma linha por cliente continua contando como fora: essa é
    divergência de verdade.
    """
    rotas = sorted(r for r, v in do_painel.items() if v > 0 and (escopo is None or r in escopo))
    difs = [(r, (por_cliente.get(r) or 0.0) - do_painel[r]) for r in rotas]
    dentro = [r for r, d in difs if abs(d) <= tol]
    pct = len(dentro) / len(rotas) * 100 if rotas else 0.0
    piores = [f"{r} ({_n(por_cliente.get(r) or 0.0, 0)} x {_n(do_painel[r], 0)}, {d:+,.1f})"
              for r, d in sorted(difs, key=lambda rd: -abs(rd[1])) if abs(d) > tol]
    return len(dentro), len(rotas), pct, bool(rotas) and pct >= minimo, piores


def _agenda(estado: dict) -> dict[str, set[int]]:
    """{rota: PVs com visita hoje} pela base de clientes, a mesma regra do CLIENTES_HOJE do payload."""
    out: dict[str, set[int]] = defaultdict(set)
    for c in estado["clientes"]:
        if c.visita_hoje:
            out[c.rota].add(c.pv)
    return dict(out)


def _soma_por_gc(por_rota: dict, gc_rota: dict, ks: list[str]) -> dict[str, dict[str, float]]:
    """{gerência (e BAND): {indicador: soma}} das rotas do painel."""
    out: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for r, vals in por_rota.items():
        gc = gc_rota.get(r)
        if not gc:
            continue
        for k in ks:
            v = vals.get(k) or 0.0
            out[gc][k] += v
            out["BAND"][k] += v
    return {g: dict(ks_) for g, ks_ in out.items()}


def caderno_clientes_conferencia(rel: Relatorio, cons: Consulta, estado: dict, anomes: str, hoje: date,
                                 pasta_sac: Path = PASTA_SAC, payload_base: Path | None = PAYLOAD_PUBLICADO) -> None:
    """Seção E16: o caderno do vendedor (chaves GERENTE_NOMES e CADERNO_CLIENTES). Só relata.

    Só contagens, totais e códigos de ROTA e de gerência — **nunca** nome nem código de cliente.
    """
    from gerador import caderno_clientes as CC
    from gerador.saida import serializar
    gc_rota = estado["gc_rota_painel"]
    gcs, cal = estado["gcs"], estado["cal_ref"]
    agenda = _agenda(estado)
    colunas = set(cons.colunas(M.OBJ_META))
    colunas_base = set(cons.colunas(M.OBJ_BASE_CLIENTE))
    n_agenda = sum(len(pvs) for r, pvs in agenda.items() if r in gc_rota)
    rel.p(f"Clientes da agenda de hoje (`VISITA_HOJE`, a regra do `CLIENTES_HOJE`): **{n_agenda}** em "
          f"{sum(1 for r in agenda if r in gc_rota)} rotas do painel. A chave só existe em dia útil fora do "
          f"fechamento (hoje: **{'sim' if cal.hoje_util else 'NÃO'}**, "
          f"{'fechamento de ' + cal.mes_label if cal.fechamento else 'dia útil ' + str(cal.dia_hoje)}).")
    resumo: dict = {"DATA": hoje.isoformat(), "ANOMES": anomes, "AGENDA": n_agenda,
                    "MEDIDA": M.MEDIDA_META_DIA_CLIENTE, "HOJE_UTIL": cal.hoje_util}

    # E16a. candidatas de meta do dia por cliente ------------------------------------------------------------
    rel.h3("E16a. A meta do dia do CLIENTE: candidatas do $metadata")
    rel.p(f"Medida do VENDER (decisão da Karen, 01/12/2026): **`{M.MEDIDA_META_DIA_CLIENTE}` com "
          f"`DATA_MOVIMENTO` = hoje só no `$filter`, por `CD_CLIENTE` x agrupador** — a MESMA medida da meta do "
          f"dia da rota no painel —, em `M.MEDIDA_META_DIA_CLIENTE`. Abaixo, cada candidata do "
          f"`$metadata` medida no MESMO filtro, na amostra {', '.join(E10_AMOSTRA)} (uma consulta por "
          "candidata, nos 5 macros; uma gerência agrupada entra inteira no filtro, então a MO vem junto da "
          "IT), para a decisão ser por número e não por nome de coluna.")
    amostra_gcs = [M.gc_origem(g) for g in E10_AMOSTRA]
    gcs_amostra = [g for g in gcs if M.codigo_gc(g) in amostra_gcs]
    # O aceite abaixo só pode julgar o que esta subseção MEDIU: as consultas das candidatas filtram
    # `CM.GC` nas gerências da amostra, e uma gerência agrupada ('Gc. It_Mo') entra inteira (PN-88).
    siglas_medidas = sorted({s for g in gcs_amostra
                             for s in M.GC_SIGLAS_ORIGEM.get(M.codigo_gc(g), [M.codigo_gc(g)])})
    rotas_medidas = {r for r, g in gc_rota.items() if g in siglas_medidas}
    f_dia = fontes.filtro_hoje(cons, hoje)
    macros = list(M.AGRUPADORES_VOLUME.values())
    linhas, por_cand, por_cand_meta = [], {}, {}
    for med in E16_CANDIDATAS:
        if med not in colunas:
            linhas.append([f"`{med}`", "NÃO existe no $metadata", "—", "—", "—", "—"])
            continue
        try:
            # as DUAS rotas no groupby: a do cliente e a da META (o aceite é pela rota da meta, como o painel)
            lin = cons.linhas(M.OBJ_META, [CM.ROTA, CM.META_ROTA, CM.CLIENTE, CM.AGRUPADOR, med],
                              e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, macros), f_dia, ou(CM.GC, gcs_amostra)))
        except Exception as erro:   # noqa: BLE001
            linhas.append([f"`{med}`", f"consulta falhou ({type(erro).__name__})", "—", "—", "—", "—"])
            continue
        pvs, neg, soma = set(), 0, 0.0
        por_rota: dict[str, float] = defaultdict(float)
        por_rota_meta: dict[str, float] = defaultdict(float)
        for l in lin:
            if l.get(med) in (None, ""):
                continue
            v = numero(l.get(med))
            soma += v
            neg += v < 0
            if v > 0 and (pv := inteiro(l.get(CM.CLIENTE))) is not None:
                pvs.add(pv)
            por_rota[fontes._rota(l.get(CM.ROTA))] += v
            if not fontes.sem_rota_da_meta(l):
                por_rota_meta[fontes._rota(l.get(CM.META_ROTA))] += v
        por_cand[med] = dict(por_rota)
        por_cand_meta[med] = dict(por_rota_meta)
        linhas.append([f"`{med}`", "existe", len(lin), len(pvs), neg, _n(soma)])
    rel.tabela(["candidata", "no $metadata", "linhas", "clientes com valor > 0", "linhas negativas",
                "soma (cx)"], linhas)
    rel.p(f"\nA medida escolhida é **`{M.MEDIDA_META_DIA_CLIENTE}`** (decisão da Karen de 01/12/2026: a MESMA "
          f"medida da meta do dia da rota no painel). A `{M.COL_META_DIA_CONGELADA}` fica só como prova do mês "
          f"fechado e a `{CM.META_NEG}` de hoje segue só como base do `negHoje`, por rota.")

    # a mesma comparação pedida: por rota, contra a meta do dia da ROTA (painel) e o negHoje bruto
    dia_rota = estado.get("meta_dia") or {}
    if not dia_rota and CM.META_RECUPERAVEL in colunas:
        dia_rota = fontes.carregar_meta_dia(cons, anomes, gcs, None, hoje) or {}
    neg_bruto: dict = {}
    if cal.hoje_util:
        neg_bruto = fontes.carregar_neg_hoje(cons, anomes, gcs, None, hoje)[0] or {}
    soma_rota_painel = {r: sum(v for k, v in (dia_rota.get(r) or {}).items() if k in VOL) for r in gc_rota}
    soma_neg = {r: sum(v for k, v in (neg_bruto.get(r) or {}).items() if k in VOL) for r in gc_rota}
    rel.p(f"\nPor rota da amostra (5 macros): a candidata pela rota do CLIENTE x `{CM.META_RECUPERAVEL}` da ROTA "
          f"(a meta do dia do painel) x `negHoje` bruto (META_NEG de hoje pela rota da meta). Diferença > "
          f"{_n(TOL_E16)} cx conta como fora.")
    rotas_amostra = [r for r in sorted(gc_rota) if gc_rota[r] in E10_AMOSTRA][:E16_MAX_ROTAS]
    cab = ["rota", "gerência", f"{CM.META_RECUPERAVEL} (rota)", "negHoje bruto"] + [f"`{m}`" for m in por_cand]
    rel.tabela(cab, [[r, gc_rota[r], _n(soma_rota_painel.get(r, 0.0)), _n(soma_neg.get(r, 0.0))]
                     + [_n(por_cand[m].get(r, 0.0)) for m in por_cand] for r in rotas_amostra])
    rel.p(f"\nA mesma coisa somada pela **rota da META** (`{CM.META_ROTA}`), que é como o painel agrupa a meta do "
          "dia — é esta soma que o aceite usa (venda sem chave de meta fica fora, R-ESC-11):")
    rel.tabela(cab, [[r, gc_rota[r], _n(soma_rota_painel.get(r, 0.0)), _n(soma_neg.get(r, 0.0))]
                     + [_n(por_cand_meta[m].get(r, 0.0)) for m in por_cand_meta] for r in rotas_amostra])
    fora = {m: [r for r in rotas_amostra if abs(por_cand[m].get(r, 0.0) - soma_rota_painel.get(r, 0.0)) > TOL_E16]
            for m in por_cand}
    rel.p("\nRotas da amostra com diferença > %s cx contra a meta do dia da ROTA (pela rota do cliente):" % _n(TOL_E16))
    rel.tabela(["candidata", "rotas fora", "códigos"],
               [[f"`{m}`", len(fora[m]), ", ".join(fora[m][:E16_MAX_ROTAS]) or "nenhuma"] for m in por_cand])

    # ---- o ACEITE da medida (decisão da Karen, 01/12/2026) --------------------------------------------------
    escolhida = M.MEDIDA_META_DIA_CLIENTE
    dentro, total, pct, passou, piores = aceite_meta_dia(por_cand_meta.get(escolhida, {}),
                                                        soma_rota_painel, rotas_medidas)
    rel.p(f"\n**Aceite da medida do VENDER** (decisão da Karen, 01/12/2026): Σ de `{escolhida}` por CLIENTE, "
          f"agrupada pela rota da META, = a meta do dia da rota do painel, com até {_n(TOL_E16)} cx de diferença, "
          f"em pelo menos {_n(ACEITE_E16_PCT, 0)}% das rotas.")
    rel.p(f"\nAceite sobre as **{len(rotas_medidas)}** rotas da amostra ({', '.join(siglas_medidas)}) — "
          "as demais **não foram medidas por cliente** e ficam fora do veredito, porque a consulta das "
          "candidatas só pede estas gerências (rota da amostra sem nenhuma linha por cliente CONTA "
          "como fora).")
    if not total:
        rel.p(f"\n**NÃO MEDIDO: `{CM.META_RECUPERAVEL}` veio ZERADA em todas as rotas deste mês, então não há meta "
              "do dia da rota com que comparar.** (Em 01/12/2026 ela estava zerada em 202610, 202611 e 202612 — o "
              "planejamento do mês novo ainda não tinha entrado, que é o mesmo motivo de o painel estar em "
              "fechamento. Enquanto ela estiver assim, o VENDER sai `null` em todos os clientes, com aviso.) "
              "**Rodar de novo num dia útil de dezembro, depois que o painel sair do fechamento.**")
    else:
        rel.p(f"\nRotas com meta do dia > 0: **{total}** · dentro de {_n(TOL_E16)} cx: **{dentro}** "
              f"(**{pct:.1f}%**) · veredito: **{'OK' if passou else 'DIVERGE'}** "
              f"(mínimo {_n(ACEITE_E16_PCT, 0)}%)")
        if piores:
            rel.p(f"\nFora da tolerância (rota, por cliente x do painel, diferença): "
                  + ", ".join(piores[:E16_MAX_ROTAS]))
    resumo["E16A"] = {"escolhida": escolhida,
                      "candidatas": {m: {"soma": round(sum(v.values()), 1), "rotas": len(v),
                                         "soma_rota_meta": round(sum(por_cand_meta.get(m, {}).values()), 1)}
                                     for m, v in por_cand.items()},
                      "meta_dia_rota": round(sum(soma_rota_painel.values()), 1),
                      "neg_hoje_bruto": round(sum(soma_neg.values()), 1),
                      "fora": {m: len(v) for m, v in fora.items()},
                      "aceite": {"dentro": dentro, "total": total, "pct": round(pct, 1), "passou": passou,
                                 "tol_cx": TOL_E16, "minimo_pct": ACEITE_E16_PCT,
                                 "escopo": {"gcs": siglas_medidas, "rotas": len(rotas_medidas)}}}

    # E16e (a carga de verdade, que as demais subseções usam) ------------------------------------------------
    rel.h3("E16e. O que as chaves vão trazer (pelas funções do gerador)")
    t0 = time.monotonic()
    carga = CC.Carga(cons, cal, gcs, None, limite_s=10 * 60)
    dados, avisos = carga.resultado()
    rel.p(f"Consultas de `gerador/caderno_clientes.py` (as mesmas que o gerar.py dispara em threads daemon): "
          f"{carga.segundos:.1f} s" + (f" · **avisos: {'; '.join(avisos)}**" if avisos else "") + ".")
    if dados is None:
        rel.p("**A carga por cliente falhou: as duas chaves ficariam fora do payload e nenhuma outra mudaria.**")
        rel.anexos[ARQ_E16] = {**resumo, "erro": "; ".join(avisos)}
        return
    rotas_ord = sorted(gc_rota)
    agenda_payload = {r: [[pv] for pv in sorted(agenda.get(r, ()))] for r in rotas_ord}
    escondidas = set(M.VIRTUAIS_ROTAS) | set(estado.get("eventuais") or {})
    chave, avisos_chave = CC.chave(dados, cal, rotas_ord, agenda_payload, gc_rota, escondidas)
    if chave is None:
        rel.p(f"**A chave ficaria FORA do payload: {'; '.join(avisos_chave)}.**")
        rel.anexos[ARQ_E16] = {**resumo, "erro": "; ".join(avisos_chave)}
        return
    n_cli = sum(len(c) for c in chave["ROTAS"].values())
    vender = [len(v[0] or ()) for c in chave["ROTAS"].values() for v in c.values()]
    nulos = sum(1 for c in chave["ROTAS"].values() for v in c.values() if v[0] is None)
    n_cob = len(chave["IND_COB"])
    positivar = [n_cob - bin(v[1]).count("1") for c in chave["ROTAS"].values() for v in c.values()]
    kb = len(serializar({M.CHAVE_CADERNO_CLIENTES: chave})) / 1000
    nomes = CC.gerente_nomes(dados)
    rel.tabela(["medida", "valor"], [
        ["rotas na chave", len(chave["ROTAS"])],
        ["clientes na chave", n_cli],
        ["itens de volume (IND_VOL) / cobertura (IND_COB)", f"{len(chave['IND_VOL'])} / {n_cob}"],
        ["média de itens no VENDER por cliente", _n(sum(vender) / n_cli if n_cli else 0.0, 2)],
        ["clientes com VENDER vazio (tem o dado, nada a vender)", sum(1 for v in vender if not v) - nulos],
        ["clientes com VENDER null (sem o dado)", nulos],
        ["média de itens no POSITIVAR por cliente (itens de cobertura − cobertos)",
         _n(sum(positivar) / n_cli if n_cli else 0.0, 2)],
        ["tamanho da chave (KB)", _n(kb, 1)],
        ["segundos das consultas", _n(carga.segundos)],
        [f"{M.CHAVE_GERENTE_NOMES}", f"{len(nomes or {})} gerências com nome" if nomes else "sem a chave"],
    ])
    por_gc_vender: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for r, clientes in chave["ROTAS"].items():
        gc = gc_rota.get(r)
        for v in clientes.values():
            for i, x in v[0] or ():
                k = chave["IND_VOL"][i]
                if k in VOL:
                    por_gc_vender[gc][k] += x
                    por_gc_vender["BAND"][k] += x
    if not por_gc_vender:
        rel.p(f"\n**Nenhum item no VENDER nesta rodada: a `{M.MEDIDA_META_DIA_CLIENTE}` não trouxe valor (ver a "
              "E16a), então não há soma por gerência para mostrar.**")
    else:
        rel.p(f"\nSoma do VENDER (5 macros) por gerência, ao lado da meta do dia da ROTA do painel e do `negHoje` "
              f"bruto das MESMAS rotas. São medidas diferentes de propósito (cliente da agenda x rota inteira): a "
              f"validação só avisa quando a diferença é de escala (fator de 10).")
    dia_gc = _soma_por_gc({r: dia_rota.get(r, {}) for r in gc_rota}, gc_rota, VOL)
    neg_gc = _soma_por_gc({r: neg_bruto.get(r, {}) for r in gc_rota}, gc_rota, VOL)
    if por_gc_vender:
        rel.tabela(["gerência", "VENDER (cx)", f"{CM.META_RECUPERAVEL} da rota", "negHoje bruto", "VENDER / meta dia"],
                   [[g, _n(sum(por_gc_vender.get(g, {}).values())),
                     _n(sum(dia_gc.get(g, {}).values())), _n(sum(neg_gc.get(g, {}).values())),
                     _n(sum(por_gc_vender.get(g, {}).values()) / s * 100, 0) + "%"
                     if (s := sum(dia_gc.get(g, {}).values())) else "—"]
                    for g in list(M.GC_ATIVAS) + ["BAND"] if g in por_gc_vender])
    # só onde a rota TEM meta do dia: com a medida zerada na fonte a comparação viraria "VENDER > 0"
    com_meta = [r for r in rotas_ord if soma_rota_painel.get(r, 0.0) > 0]
    difs = [r for r in com_meta
            if abs(sum(x for i, x in _pares(chave, r) if chave["IND_VOL"][i] in VOL)
                   - soma_rota_painel.get(r, 0.0)) > TOL_E16]
    rel.p(f"\nRotas com meta do dia da rota > 0 na fonte: **{len(com_meta)}** de {len(rotas_ord)}"
          + (f"; com diferença > {_n(TOL_E16)} cx contra a soma do VENDER: **{len(difs)}**"
             + (f" ({', '.join(difs[:E16_MAX_ROTAS])})" if difs else "") if com_meta else
             f" — sem `{CM.META_RECUPERAVEL}` na fonte, não há o que comparar (ver a E16a)."))
    resumo["E16E"] = {"rotas": len(chave["ROTAS"]), "clientes": n_cli, "kb": round(kb, 1),
                      "vender_medio": round(sum(vender) / n_cli, 2) if n_cli else 0,
                      "positivar_medio": round(sum(positivar) / n_cli, 2) if n_cli else 0,
                      "segundos": round(carga.segundos, 1), "vender_por_gc":
                      {g: round(sum(ks.values()), 1) for g, ks in por_gc_vender.items()},
                      "rotas_fora": difs[:E16_MAX_ROTAS]}

    # E16b. cobertura por cliente x COBERTOS do painel --------------------------------------------------------
    rel.h3("E16b. Cobertura por cliente x COBERTOS do painel")
    pub = _ler_payload(payload_base)
    if not pub:
        rel.p("Sem payload publicado para comparar (a parte exata roda depois do gerar.py, com `--e16`).")
    else:
        itens = [k for k in M.INDICADORES_COBERTURA if k in CC.POS_COB]
        viol: dict[str, int] = defaultdict(int)
        rotas_viol, extra_gc = set(), defaultdict(int)
        for r, por_item in (pub.get("COBERTOS") or {}).items():
            if r not in chave["ROTAS"]:
                continue
            da_agenda = set(chave["ROTAS"][r])
            for k in itens:
                bit = 1 << CC.POS_COB[k]
                for pv in por_item.get(k, ()):
                    if str(pv) in da_agenda and not (chave["ROTAS"][r][str(pv)][1] & bit):
                        viol[f"{r}/{k}"] += 1
                        rotas_viol.add(r)
            for pv, v in chave["ROTAS"][r].items():
                for k in itens:
                    if v[1] & (1 << CC.POS_COB[k]) and int(pv) not in set(por_item.get(k, ())):
                        extra_gc[gc_rota.get(r, "?")] += 1
        rel.p(f"Payload publicado: {pub.get('MES_LABEL')} (mesmo mês de referência: "
              f"**{'sim' if pub.get('MES_LABEL') == cal.mes_label else 'NÃO — a comparação é indicativa'}**). "
              f"Todo cliente da agenda que está em `COBERTOS[rota][item]` tem de aparecer coberto aqui.")
        rel.p(f"\nViolações (esperado 0): **{sum(viol.values())}** em {len(rotas_viol)} rota(s) x item"
              + (f": {', '.join(sorted(viol)[:E16_MAX_ROTAS])}" if viol else ""))
        rel.p(f"\nClientes da agenda cobertos aqui e NÃO no `COBERTOS` da rota (compra em outra rota), por "
              f"gerência: " + (", ".join(f"{g} {n}" for g, n in sorted(extra_gc.items())) or "nenhum"))
        resumo["E16B"] = {"violacoes": sum(viol.values()), "rotas": sorted(rotas_viol)[:E16_MAX_ROTAS],
                          "em_outra_rota": dict(extra_gc), "mes_publicado": pub.get("MES_LABEL")}

    # E16c. B2B (Digitalizado da base e compra pelo B2B no mês) -----------------------------------------------
    rel.h3("E16c. B2B: Digitalizado B2B da base e compra pelo B2B no mês")
    rel.p(f"`{M.COL_DIGITALIZADO_B2B}` no $metadata de {M.OBJ_BASE_CLIENTE}: "
          f"**{'sim' if M.COL_DIGITALIZADO_B2B in colunas_base else 'NÃO'}** — é atributo do CLIENTE (está "
          f"digitalizado), diferente do item 'B2B' de IND_COB, que é \"comprou pelo B2B no mês\" "
          f"(`{CM.ORIGEM_PEDIDO}` eq '{M.VALOR_ORIGEM_B2B}').")
    if M.COL_DIGITALIZADO_B2B in colunas_base:
        lin = CC.consulta_digitalizado(cons, None)
        dig, vistos = CC.digitalizado_por_cliente(lin)
        rel.p(f"\nValores distintos de `{M.COL_DIGITALIZADO_B2B}` na base (linhas): "
              + ", ".join(f"`{v or '(vazio)'}` {n}" for v, n in sorted(vistos.items())))
        por_gc_b2b: dict[str, list[int]] = defaultdict(lambda: [0, 0, 0])
        mes_gc: dict[str, int] = defaultdict(int)
        for r, clientes in chave["ROTAS"].items():
            gc = gc_rota.get(r, "?")
            for pv, v in clientes.items():
                por_gc_b2b[gc][0 if v[2] == 1 else 1 if v[2] == 0 else 2] += 1
                mes_gc[gc] += bool(v[1] & (1 << CC.POS_COB["B2B"])) if "B2B" in chave["IND_COB"] else 0
        rel.p("\nClientes da agenda por gerência:")
        rel.tabela(["gerência", "Digitalizado = Sim", "= Não", "sem informação", "comprou pelo B2B no mês"],
                   [[g] + por_gc_b2b[g] + [mes_gc[g]] for g in M.GC_ATIVAS if g in por_gc_b2b])
        resumo["E16C"] = {"valores": vistos, "por_gc": {g: v for g, v in por_gc_b2b.items()},
                          "comprou_b2b": dict(mes_gc)}

    # E16d. nome do gerente ----------------------------------------------------------------------------------
    rel.h3("E16d. Nome do gerente comercial (chave GERENTE_NOMES)")
    cands = [c for c in M.COLUNAS_NOME_GERENTE_CANDIDATAS if c in colunas_base]
    rel.p(f"Candidatas no $metadata de {M.OBJ_BASE_CLIENTE}: "
          + (", ".join(f"`{c}`" for c in cands) or "nenhuma")
          + f". A escolhida é `{M.COL_NOME_GERENTE}` (`DS_NOME_GC_ANTERIOR` é o gerente ANTERIOR; "
            f"`DS_NOME_GC_ATUAL_Clien`, no modelo de vendas, é a MESMA coluna vista do lado do cliente). "
            f"A chave só é criada com UM nome por gerência do painel.")
    if M.COL_NOME_GERENTE in colunas_base:
        bons, ambiguas = CC.gerentes_por_gc(CC.consulta_gerentes(cons, None))
        rel.tabela(["gerência", "nomes de gerente"],
                   [[g, 1 if g in bons else len(ambiguas.get(g, []))] for g in M.GC_ATIVAS
                    if g in bons or g in ambiguas])
        rel.p(f"\nGerências com UM nome: **{len(bons)}** de {len([g for g in M.GC_ATIVAS if g in gc_rota.values()])} "
              f"com rotas no painel; com mais de um: {sorted(ambiguas) or 'nenhuma'}. A chave "
              f"{'ENTRA' if bons and not ambiguas else 'fica FORA'} do payload. (Nomes de pessoa não vão para "
              "este relatório.)")
        resumo["E16D"] = {"candidatas": cands, "com_um_nome": sorted(bons), "ambiguas": sorted(ambiguas)}

    # E16f. aceite opcional contra a tela do SAC -------------------------------------------------------------
    rel.h3("E16f. Aceite contra a tela do SAC (opcional)")
    arq = pasta_sac / f"cliente_dia_{hoje.isoformat()}.csv"
    sac = _ler_sac_cliente_dia(arq)
    if sac is None:
        rel.p(f"Sem tela do SAC para os clientes nesta data (`{arq.name}` não existe). Formato: `;` com as "
              "colunas `Rota;PV;Item;MetaDia` e a 1ª linha `#` com a fonte e o horário.")
    else:
        nome, comentario, linhas_sac = sac
        pos = {k: i for i, k in enumerate(chave["IND_VOL"])}
        ok, diverge, sem_rota = defaultdict(int), [], 0
        for (r, pv, item), meta in linhas_sac.items():
            clientes = chave["ROTAS"].get(r)
            if clientes is None or item not in pos:
                sem_rota += 1
                continue
            vals = dict((i, x) for i, x in (clientes.get(str(pv)) or [[], 0, None])[0] or ())
            nosso = vals.get(pos[item], 0.0)
            if abs(nosso - meta) <= TOL_E16_SAC:
                ok[f"{r}/{item}"] += 1
            else:
                diverge.append(f"{r}/{item} ({_n(nosso)} x {_n(meta)})")
        rel.p(f"Tela do SAC: `{nome}`" + (f" ({comentario})" if comentario else "")
              + f" · {len(linhas_sac)} linhas cliente x item, tolerância {_n(TOL_E16_SAC)} cx.")
        rel.tabela(["rota / item", "clientes OK"], [[k, n] for k, n in sorted(ok.items())])
        rel.p(f"\nOK: **{sum(ok.values())}** · DIVERGE: **{len(diverge)}** · fora do painel: {sem_rota}"
              + (f"\n\n**DIVERGE (rota/item, nosso x SAC): {', '.join(diverge[:E16_MAX_ROTAS])}** — pare e "
                 "relate." if diverge else ""))
        resumo["E16F"] = {"arquivo": nome, "ok": sum(ok.values()), "diverge": len(diverge),
                          "detalhe": diverge[:E16_MAX_ROTAS]}
    rel.anexos[ARQ_E16] = resumo


def _pares(chave: dict, rota: str) -> list[tuple[int, float]]:
    """Todos os pares [índice, meta do dia] do VENDER de uma rota (vazio se a rota não está na chave)."""
    return [par for v in (chave.get("ROTAS", {}).get(rota) or {}).values() for par in (v[0] or ())]


def _ler_payload(caminho: Path | None) -> dict | None:
    try:
        return json.loads(caminho.read_text(encoding="utf-8")) if caminho and caminho.exists() else None
    except Exception:   # noqa: BLE001
        return None


def _ler_sac_cliente_dia(arq: Path) -> tuple[str, str, dict] | None:
    """`Rota;PV;Item;MetaDia` (1ª linha `#` = fonte e horário) -> (nome, comentário, {(rota, pv, item): meta}).

    Formato digitado à mão, como o `itens_*.csv`: nada de aspas nem apêndice.
    """
    if not arq.exists():
        return None
    comentario, linhas = "", {}
    for i, bruta in enumerate(arq.read_text(encoding="utf-8-sig").splitlines()):
        texto = bruta.strip()
        if not texto:
            continue
        if texto.startswith("#"):
            comentario = comentario or texto.lstrip("#").strip()
            continue
        partes = [p.strip() for p in texto.split(";")]
        if len(partes) < 4 or normalizar(partes[0]) == "ROTA":
            continue
        meta = _numero_sac(partes[3], f"{arq.name}:{i + 1}")
        pv = inteiro(partes[1])
        if meta is None or pv is None:
            continue
        linhas[(fontes._rota(partes[0]), pv, normalizar(partes[2]).replace("  ", " "))] = meta
    return arq.name, comentario, linhas


def secao_clientes_payload(rel: Relatorio, payload: dict | None, ref: dict | None = None,
                           tempo: float | None = None) -> None:
    """E16 (payload): a chave CADERNO_CLIENTES do payload gravado x o que a E16 mediu (sem rede).

    Só contagens, totais e códigos de rota e de gerência.
    """
    from gerador import validacao
    from gerador.saida import serializar
    if not payload:
        rel.p("Sem o payload gerado (o gerar.py não gravou nesta rodada): seção não aplicável.")
        return
    d = payload.get(M.CHAVE_CADERNO_CLIENTES)
    util = not payload["FECHAMENTO"] and payload["DIA_HOJE"] > payload["DIA_ONTEM"]
    caso = ("fechamento" if payload["FECHAMENTO"] else "dia útil" if util else "dia não útil")
    nomes = payload.get(M.CHAVE_GERENTE_NOMES)
    rel.p(f"Payload de {payload['MES_LABEL']} · caso **{caso}** · `{M.CHAVE_GERENTE_NOMES}`: "
          f"{len(nomes) if nomes else 'ausente'}"
          + (f" gerências" if nomes else "") + ".")
    if d is None:
        rel.p(f"`{M.CHAVE_CADERNO_CLIENTES}` **ausente**"
              + (" — esperado neste caso (não há meta do dia)." if not util else
                 " — **em dia útil isto é um problema**: a consulta por cliente falhou ou passou do limite "
                 "(ver o aviso no log do gerar.py)."))
        return
    rotas = d.get("ROTAS") or {}
    hoje_rotas = payload.get("CLIENTES_HOJE") or {}
    escondidas = set(payload.get("VIRTUAIS_ROTAS") or [])
    gc_rota = {r: gc for gc, svs in payload["DATA"].items() for rs in svs.values() for r in rs}
    n_cli = sum(len(c) for c in rotas.values())
    vender = [len(v[0] or ()) for c in rotas.values() for v in c.values()]
    nulos = sum(1 for c in rotas.values() for v in c.values() if v[0] is None)
    n_cob = len(d.get("IND_COB") or [])
    cobertos = [bin(v[1]).count("1") for c in rotas.values() for v in c.values()]
    fora_agenda = {r: sum(1 for pv in c if pv not in {str(x[0]) for x in (hoje_rotas.get(r) or [])})
                   for r, c in rotas.items()}
    fora_agenda = {r: n for r, n in fora_agenda.items() if n}
    sem_chave = [r for r, linhas in hoje_rotas.items() if linhas and r not in escondidas and r not in rotas]
    kb = len(serializar({M.CHAVE_CADERNO_CLIENTES: d})) / 1000
    rel.tabela(["medida", "no payload", "na E16 (com rede)"], [
        ["DATA", d.get("DATA"), (ref or {}).get("DATA", "—")],
        ["medida da meta do dia", (ref or {}).get("MEDIDA", "—"), (ref or {}).get("MEDIDA", "—")],
        ["rotas", len(rotas), ((ref or {}).get("E16E") or {}).get("rotas", "—")],
        ["clientes", n_cli, ((ref or {}).get("E16E") or {}).get("clientes", "—")],
        ["itens IND_VOL / IND_COB", f"{len(d.get('IND_VOL') or [])} / {n_cob}", "—"],
        ["média de itens no VENDER", _n(sum(vender) / n_cli if n_cli else 0.0, 2),
         _n(((ref or {}).get("E16E") or {}).get("vender_medio"), 2) or "—"],
        ["média de itens no POSITIVAR", _n((n_cob * n_cli - sum(cobertos)) / n_cli if n_cli else 0.0, 2),
         _n(((ref or {}).get("E16E") or {}).get("positivar_medio"), 2) or "—"],
        ["clientes com VENDER null", nulos, "—"],
        ["tamanho da chave (KB)", _n(kb, 1), _n(((ref or {}).get("E16E") or {}).get("kb"), 1) or "—"],
        ["segundos das consultas no gerar.py", _n(tempo) or "—",
         _n(((ref or {}).get("E16E") or {}).get("segundos")) or "—"],
    ])
    rel.p(f"\nClientes fora do `CLIENTES_HOJE` (esperado nenhum): "
          + (", ".join(f"{r} ({n})" for r, n in sorted(fora_agenda.items())[:E16_MAX_ROTAS]) or "nenhum")
          + f" · rotas com agenda e sem cliente na chave: "
          + (", ".join(sorted(sem_chave)[:E16_MAX_ROTAS]) or "nenhuma")
          + f" · rotas escondidas (virtuais e ocultas das EV*) na chave: "
          + (", ".join(sorted(set(rotas) & escondidas)) or "nenhuma"))

    # a conferência exata da E16b: todo cliente da agenda em COBERTOS[rota][item] está coberto na chave
    pos = {k: i for i, k in enumerate(d.get("IND_COB") or [])}
    viol, rotas_viol, outra_rota = 0, set(), defaultdict(int)
    for r, por_item in (payload.get("COBERTOS") or {}).items():
        if r not in rotas:
            continue
        for k, pvs in por_item.items():
            if k not in pos:
                continue
            bit = 1 << pos[k]
            for pv in pvs:
                v = rotas[r].get(str(pv))
                if v is not None and not (v[1] & bit):
                    viol += 1
                    rotas_viol.add(f"{r}/{k}")
        for pv, v in rotas[r].items():
            for k, i in pos.items():
                if v[1] & (1 << i) and k in M.INDICADORES_COBERTURA and int(pv) not in set(por_item.get(k, ())):
                    outra_rota[gc_rota.get(r, "?")] += 1
    rel.p(f"\n**Cobertura x COBERTOS do painel** (itens do painel, clientes da agenda): violações **{viol}**"
          + (f" em {', '.join(sorted(rotas_viol)[:E16_MAX_ROTAS])}" if viol else " (esperado 0)")
          + " · cobertos na chave e não no COBERTOS da rota (compra em outra rota), por gerência: "
          + (", ".join(f"{g} {n}" for g, n in sorted(outra_rota.items())) or "nenhum"))
    # soma do VENDER x meta do dia da rota (as duas no mesmo payload)
    ind_vol = d.get("IND_VOL") or []
    difs = []
    for r, c in rotas.items():
        soma = sum(x for v in c.values() for i, x in (v[0] or ()) if ind_vol[i] in VOL)
        bloco = next((rs[r] for svs in payload["DATA"].values() for rs in svs.values() if r in rs), None)
        metas = [(bloco["indicators"].get(k) or {}).get("metaDia") for k in VOL] if bloco else []
        meta = sum(m for m in metas if m and m > 0)
        if meta and soma and not (meta / 10 <= soma <= meta * 10):
            difs.append(f"{r} ({_n(soma, 0)} x {_n(meta, 0)})")
    rel.p(f"\nSoma do VENDER x meta do dia da rota, fora de escala (fator de 10): "
          + (", ".join(difs[:E16_MAX_ROTAS]) if difs else "nenhuma rota") + ".")
    erros, avisos = validacao._caderno_clientes(payload)
    rel.p(f"\nValidação (`validacao._caderno_clientes`): erros {erros or 'nenhum'} · avisos "
          f"{avisos or 'nenhum'}.")


def main_e16(caminho: Path, pasta: Path, tempo: float | None) -> int:
    """Acrescenta a seção E16 (payload) ao relatório da pasta, antes da seção 9 (se houver)."""
    payload = json.loads(caminho.read_text(encoding="utf-8")) if caminho.exists() else None
    arq = pasta / ARQ_E16
    ref = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else None
    rel = Relatorio()
    rel.h(f"E16 (payload). {M.CHAVE_CADERNO_CLIENTES} do payload gerado (caderno do vendedor)")
    secao_clientes_payload(rel, payload, ref, tempo)
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / "relatorio_tendencia.md"
    novo = "\n".join(rel.linhas) + "\n"
    atual = destino.read_text(encoding="utf-8") if destino.exists() else ""
    marca = "\n## 9. Tempo das consultas"
    i = atual.find(marca)
    destino.write_text(atual[:i] + novo + atual[i:] if i >= 0 else atual + novo, encoding="utf-8")
    return 0


# ------------------------------------------------------------------ E17: online por DATA_MOVIMENTO
# Colunas que podem distinguir, na linha 'WF Online', o pedido só digitado do já faturado. Só o NOME da coluna e
# CONTAGENS vão para o relatório (nunca os valores: podem identificar pedido, cliente ou pessoa).
E17_CANDIDATAS = ["FLG_PEDIDO_EXPORTADO", "SITUACAO_Pedido", "DTA_FAT_Pedido", "DT_FATURAMENTO_Pedido",
                  "NF_STATUS_Nota_Fiscal", "DS_COD_OPER_Nota_Fiscal", "NR_PEDIDO_Pedido"]
E17_TOP = 20000          # teto de linhas das consultas de valores distintos da E17d
# resumo da E17 ao lado do relatório: só agregados (gerência x macro, data, contagens), nunca cliente.
# Com o arquivo de uma rodada anterior do MESMO dia na pasta, a E17e compara os dois horários.
ARQ_E17 = "e17_online_dia.json"


def online_por_data_linhas(cons: Consulta, anomes: str, gcs: list[str], por_cliente: bool = False) -> list[dict]:
    """Online (FONTE 'WF Online', 'Inc. e Exp.') por rota x DATA_MOVIMENTO x agrupador, com o cliente se pedido.

    Só aqui a data entra no $select: é justamente o que a E17 mede. No gerador o DATA_MOVIMENTO nunca vai para o
    groupby (por dia a consulta explode). O $filter é o da consulta de vendas SEM o termo novo do corte
    (fontes.filtro_online_depois): a E17 precisa do online CRU para dizer quanto o corte tira.
    """
    sel = [CM.ROTA] + ([CM.CLIENTE] if por_cliente else []) + [CM.DATA, CM.AGRUPADOR, CM.VOL_ONLINE]
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, list(M.AGRUPADORES_VOLUME.values())),
               M.FILTRO_PEDIDOS_ONLINE, eq(CM.FONTE, "WF Online"))
    return [l for ls in cons.em_paralelo(fontes._por_gerencia(M.OBJ_META, sel, filtro, gcs, None)).values()
            for l in ls]


def nf_por_data_linhas(cons: Consulta, anomes: str, gcs: list[str], desde: date) -> list[dict]:
    """Notas do mês por rota x cliente x DATA_MOVIMENTO x macro x status, de `desde` (inclusive) em diante."""
    sel = [CM.ROTA, CM.CLIENTE, CM.DATA, CM.AGRUPADOR, CM.NF_STATUS, CM.VOL_MES]
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, list(M.AGRUPADORES_VOLUME.values())),
               f"{CM.DATA} ge {fontes.literal_data(cons, desde)}")
    return [l for ls in cons.em_paralelo(fontes._por_gerencia(M.OBJ_META, sel, filtro, gcs, None)).values()
            for l in ls]


def parte_do_corte(d: date | None, corte: date | None) -> str:
    """'dentro' = DATA_MOVIMENTO depois do corte (o online que fica); 'fora' = até o corte (o que sai).

    Sem corte (DATA_ONTEM nulo) tudo fica 'dentro', como o filtro de hoje; linha sem data vai para 'sem data'.
    """
    if d is None:
        return "sem data"
    if corte is None or d > corte:
        return "dentro"
    return "fora"


def _e17_dia(d: date | None) -> str:
    return f"{d:%d/%m}" if d else "—"


def online_por_data(rel: Relatorio, cons: Consulta, estado: dict, anomes_hoje: str, hoje: date) -> None:
    """E17. O online por DATA_MOVIMENTO (dentro x fora do corte do último dia útil fechado), o Vol Real com nota
    de hoje e a sobreposição entre os dois, por data. Só relata; nada no gerador depende dela."""
    gc_da_rota, gcs = estado["gc_da_rota"], estado["gcs"]
    cal = estado["cal_ref"]
    corte = cal.data_ontem
    rel.p(f"Corte do online (`fontes.filtro_online_depois`): DATA_ONTEM = **{corte:%d/%m/%Y} "
          f"({calmod.nome_dia(corte)})** — ficam as linhas 'WF Online' com `DATA_MOVIMENTO gt` essa data."
          if corte else
          "Corte do online: **DATA_ONTEM nulo** — o termo novo não entra e o online fica como antes (aviso no log).")
    rel.p(f"Mês do online: {anomes_hoje} · modo "
          f"{'FECHAMENTO (' + cal.mes_label + ')' if cal.fechamento else 'normal'}"
          + (f" · no fechamento o corte é o último dia útil do mês de referência, então todo o mês {anomes_hoje} "
             "fica 'dentro' e o online não muda" if cal.fechamento else ""))

    # E17a. online por DATA_MOVIMENTO -------------------------------------------------
    rel.h3("E17a. Online por DATA_MOVIMENTO (o que o corte tira)")

    def por_data():
        lin = online_por_data_linhas(cons, anomes_hoje, gcs)
        por_gc: dict = defaultdict(float)        # (gc, macro, parte) -> volume
        por_dia: dict = defaultdict(lambda: [0, 0.0])
        fora_painel = [0, 0.0]
        for l in lin:
            r, k = fontes._rota(l.get(CM.ROTA)), M.indicador_volume(l.get(CM.AGRUPADOR))
            d, vol = data(l.get(CM.DATA)), numero(l.get(CM.VOL_ONLINE))
            if not k or not vol:
                continue
            gc = _gc_painel(gc_da_rota, r)
            if not gc:
                fora_painel[0] += 1
                fora_painel[1] += vol
                continue
            por_gc[(gc, k, parte_do_corte(d, corte))] += vol
            por_dia[d][0] += 1
            por_dia[d][1] += vol
        rel.p(f"{len(lin)} linhas (rota x dia x agrupador) · {fora_painel[0]} linhas de rota fora do painel "
              f"({_n(fora_painel[1])} cx, que nunca entram no online).")
        linhas = []
        for gc in list(M.GC_ATIVAS) + ["BAND"]:
            alvo = list(M.GC_ATIVAS) if gc == "BAND" else [gc]
            cel, tem = [], False
            for k in VOL:
                dentro = sum(por_gc.get((g, k, "dentro"), 0.0) for g in alvo)
                fora = sum(por_gc.get((g, k, "fora"), 0.0) for g in alvo)
                tem = tem or bool(dentro or fora)
                cel += [_n(dentro + fora), _n(fora), _pct(fora, dentro + fora)]
            if tem:
                linhas.append([f"**{gc}**" if gc == "BAND" else gc] + cel)
        rel.tabela(["gerência"] + [x for k in VOL for x in [f"{M.LABELS[k]} hoje", "sai", "% sai"]], linhas)
        rel.p("\n'hoje' = o online que o gerador publica agora (todas as datas); 'sai' = as linhas até o corte.")
        rel.p("\nPor DATA_MOVIMENTO (BAND, rotas do painel, 5 macros):")
        rel.tabela(["data", "dia da semana", "parte", "linhas", "volume"],
                   [[_e17_dia(d), calmod.nome_dia(d) or "—", parte_do_corte(d, corte),
                     n, _n(v)] for d, (n, v) in sorted(por_dia.items(), key=lambda x: (x[0] is None, x[0]))])
        # sanidade: o online que o gerador publica (carregar_vendas sem o corte) x esta consulta
        online = Online(atualizado_em=datetime.combine(hoje, datetime.min.time()))
        fontes.carregar_vendas(cons, anomes_hoje, gcs, None, online, so_pedidos_hoje=True)
        pub: dict = defaultdict(float)
        for r, ks in online.volume.items():
            if _gc_painel(gc_da_rota, r):
                for k, v in ks.items():
                    pub[k] += v
        rel.p("\nSanidade: o online que o `carregar_vendas` publica (sem o corte) x a soma desta consulta:")
        rel.tabela(["macro", "online publicado", "esta consulta (todas as datas)", "diferença"],
                   [[M.LABELS[k], _n(pub.get(k, 0.0)),
                     _n(t := sum(por_gc.get((g, k, p), 0.0)
                                 for g in M.GC_ATIVAS for p in ("dentro", "fora", "sem data"))),
                     _n(pub.get(k, 0.0) - t)] for k in VOL])
        estado["e17_datas"] = sorted(d for d in por_dia if d)
        estado["e17_por_gc"] = {f"{g}|{k}|{p}": round(v, 1) for (g, k, p), v in por_gc.items()}
        estado["e17_por_dia"] = {_e17_dia(d): [n, round(v, 1)] for d, (n, v) in por_dia.items()}
    _etapa_e17(rel, "E17a online por data", por_data)

    # E17b. Vol Real por DATA_MOVIMENTO ----------------------------------------------
    rel.h3("E17b. Vol Real do mês com nota de HOJE e dos dias que o online ainda traz")

    def real_hoje():
        datas = estado.get("e17_datas") or [hoje]
        desde = min(datas + [hoje])
        nf = nf_por_data_linhas(cons, anomes_hoje, gcs, desde)
        estado["e17_nf"] = nf
        ok = {normalizar(s) for s in M.STATUS_NF_REAL}
        por_gc: dict = defaultdict(float)        # (gc, macro, data) -> Vol Real
        for l in nf:
            r, k = fontes._rota(l.get(CM.ROTA)), M.indicador_volume(l.get(CM.AGRUPADOR))
            gc, vol = _gc_painel(gc_da_rota, r), numero(l.get(CM.VOL_MES))
            if not gc or not k or not vol or normalizar(l.get(CM.NF_STATUS)) not in ok:
                continue
            por_gc[(gc, k, data(l.get(CM.DATA)))] += vol
        vm = fontes.carregar_volume_real(cons, anomes_hoje, gcs, None)
        mes: dict = defaultdict(float)
        for r, ks in vm.real.items():
            gc = _gc_painel(gc_da_rota, r)
            if gc:
                for k, v in ks.items():
                    if k in VOL:
                        mes[(gc, k)] += v
        rel.p(f"Filtro: `{CM.DATA} ge {fontes.literal_data(cons, desde)}` + os status do Vol Real "
              f"({M.STATUS_NF_REAL}); {len(nf)} linhas. O Vol Real do mês é o do painel "
              "(`carregar_volume_real`), sem filtro de data.")
        linhas = []
        for gc in list(M.GC_ATIVAS) + ["BAND"]:
            alvo = list(M.GC_ATIVAS) if gc == "BAND" else [gc]
            cel, tem = [], False
            for k in VOL:
                m = sum(mes.get((g, k), 0.0) for g in alvo)
                h = sum(por_gc.get((g, k, hoje), 0.0) for g in alvo)
                tem = tem or bool(m or h)
                cel += [_n(m), _n(h), _pct(h, m)]
            if tem:
                linhas.append([f"**{gc}**" if gc == "BAND" else gc] + cel)
        rel.tabela(["gerência"] + [x for k in VOL for x in [f"{M.LABELS[k]} mês", "de hoje", "% de hoje"]], linhas)
        rel.p("\nVol Real da BAND por data (as datas que o online ainda traz):")
        rel.tabela(["data", "parte do corte"] + [M.LABELS[k] for k in VOL],
                   [[_e17_dia(d), parte_do_corte(d, corte)]
                    + [_n(sum(por_gc.get((g, k, d), 0.0) for g in M.GC_ATIVAS)) for k in VOL]
                    for d in sorted(set(datas) | {hoje}, key=lambda d: (d is None, d))])
        estado["e17_real_dia"] = {_e17_dia(d): {k: round(sum(por_gc.get((g, k, d), 0.0) for g in M.GC_ATIVAS), 1)
                                                for k in VOL}
                                  for d in sorted(set(datas) | {hoje}, key=lambda d: (d is None, d))}
    _etapa_e17(rel, "E17b Real por data", real_hoje)

    # E17c. sobreposição online x nota na MESMA data ---------------------------------
    rel.h3("E17c. Sobreposição: mesmo cliente x macro no online e em nota da MESMA data")

    def sobrepoe():
        nf = estado.get("e17_nf")
        if nf is None:
            rel.p("Sem a consulta da E17b: seção não medida.")
            return
        lin = online_por_data_linhas(cons, anomes_hoje, gcs, por_cliente=True)
        on: dict = defaultdict(float)            # (rota, pv, data, macro) -> volume online
        for l in lin:
            r, k = fontes._rota(l.get(CM.ROTA)), M.indicador_volume(l.get(CM.AGRUPADOR))
            pv, vol = inteiro(l.get(CM.CLIENTE)), numero(l.get(CM.VOL_ONLINE))
            if k and pv is not None and vol:
                on[(r, pv, data(l.get(CM.DATA)), k)] += vol
        # (data, gc) -> [pares, vol online, vol NF] ; e o total por data, mais a quebra por status
        ambos: dict = defaultdict(lambda: [0, 0.0, 0.0])
        por_status: dict = defaultdict(lambda: [0, 0.0])
        nf_pares: dict = defaultdict(float)
        for l in nf:
            r, k = fontes._rota(l.get(CM.ROTA)), M.indicador_volume(l.get(CM.AGRUPADOR))
            pv, vol = inteiro(l.get(CM.CLIENTE)), numero(l.get(CM.VOL_MES))
            gc, d = _gc_painel(gc_da_rota, r), data(l.get(CM.DATA))
            if not gc or not k or pv is None or not vol:
                continue
            nf_pares[(r, pv, d, k)] += vol
        for chave, vol_nf in nf_pares.items():
            r, pv, d, k = chave
            v_on = on.get(chave, 0.0)
            if not v_on:
                continue
            gc = _gc_painel(gc_da_rota, r)
            a = ambos[(d, gc)]
            a[0] += 1
            a[1] += v_on
            a[2] += vol_nf
        for l in nf:
            r, k = fontes._rota(l.get(CM.ROTA)), M.indicador_volume(l.get(CM.AGRUPADOR))
            pv, d = inteiro(l.get(CM.CLIENTE)), data(l.get(CM.DATA))
            if k and pv is not None and on.get((r, pv, d, k), 0.0):
                s = por_status[limpar(l.get(CM.NF_STATUS))]
                s[0] += 1
                s[1] += numero(l.get(CM.VOL_MES))
        rel.p(f"{len(on)} pares rota x cliente x data x macro no online. Um par conta como sobreposição quando o "
              "MESMO cliente, no MESMO macro e na MESMA data, tem volume no online e em nota fiscal — é aí que o "
              "painel somaria o mesmo pedido duas vezes (Real + online).")
        datas = sorted({d for d, _ in ambos}, key=lambda d: (d is None, d))
        linhas = [[_e17_dia(d), parte_do_corte(d, corte),
                   sum(ambos[(d, g)][0] for g in M.GC_ATIVAS if (d, g) in ambos),
                   _n(sum(ambos[(d, g)][1] for g in M.GC_ATIVAS if (d, g) in ambos)),
                   _n(sum(ambos[(d, g)][2] for g in M.GC_ATIVAS if (d, g) in ambos)),
                   ", ".join(g for g in M.GC_ATIVAS if ambos.get((d, g), [0])[0])[:60]] for d in datas]
        rel.tabela(["data", "parte do corte", "pares em ambos", "vol online desses", "vol NF desses", "gerências"],
                   linhas or [["—", "—", 0, None, None, None]])
        if not linhas:
            rel.p("\n**Nenhuma sobreposição**: o pedido faturado sai da linha 'WF Online' (fica só no Real) ou o "
                  "faturamento do dia ainda não ocorreu. Sem dupla contagem no painel.")
        else:
            rel.p("\nStatus da nota nos pares sobrepostos (só contagens):")
            rel.tabela(["status", "linhas", "volume NF"],
                       [[repr(s), n, _n(v)] for s, (n, v) in sorted(por_status.items())])
            rel.p("\nSobreposição em data **dentro** do corte = dupla contagem que o filtro novo NÃO resolve "
                  "(decisão da Karen); em data **fora** do corte = dupla contagem que ele tira.")
        estado["e17_ambos"] = {_e17_dia(d): [sum(ambos[(d, g)][0] for g in M.GC_ATIVAS if (d, g) in ambos),
                                             round(sum(ambos[(d, g)][1] for g in M.GC_ATIVAS if (d, g) in ambos), 1),
                                             round(sum(ambos[(d, g)][2] for g in M.GC_ATIVAS if (d, g) in ambos), 1)]
                               for d in datas}
    _etapa_e17(rel, "E17c sobreposição", sobrepoe)

    # E17d. campos que distinguem a linha WF Online ---------------------------------
    rel.h3("E17d. Campos da linha 'WF Online' (só nomes e contagens)")

    def campos():
        cols = cons.colunas(M.OBJ_META)
        existem = [c for c in E17_CANDIDATAS if c in cols]
        faltam = [c for c in E17_CANDIDATAS if c not in existem]
        rel.p(f"No $metadata: {', '.join(f'`{c}`' for c in existem) or 'nenhuma'}"
              + (f" · **fora do $metadata**: {', '.join(f'`{c}`' for c in faltam)}" if faltam else ""))
        filtro = e(eq(CM.ANOMES, anomes_hoje), ou(CM.AGRUPADOR, list(M.AGRUPADORES_VOLUME.values())),
                   M.FILTRO_PEDIDOS_ONLINE, eq(CM.FONTE, "WF Online"))
        linhas = []
        for c in existem:
            try:
                lin = cons.linhas(M.OBJ_META, [c, CM.VOL_ONLINE], filtro, top=E17_TOP)
            except Exception as erro:   # noqa: BLE001
                linhas.append([f"`{c}`", f"erro: {type(erro).__name__}", None, None])
                continue
            distintos = {limpar(l.get(c)) for l in lin}
            linhas.append([f"`{c}`", len(distintos), len(lin),
                           sum(1 for l in lin if limpar(l.get(c)) in ("", "--"))])
        rel.tabela(["coluna", "valores distintos", "linhas", "linhas com '--'/vazio"], linhas)
        rel.p("\nUm valor distinto só = a coluna não separa um dia do outro dentro do online. Só o nome da coluna "
              "e contagens: os valores podem identificar pedido ou cliente.")
    _etapa_e17(rel, "E17d campos", campos)

    # E17e. duas rodadas do mesmo dia: o pedido faturado sai do online e vai para o Real? -----------
    rel.h3("E17e. Antes x agora (duas rodadas do mesmo dia)")

    def antes_agora():
        resumo = {
            "hoje": hoje.isoformat(), "agora": f"{calmod.agora():%H:%M}",
            "corte": corte.isoformat() if corte else None,
            "fechamento": bool(cal.fechamento),
            "online_por_gc": estado.get("e17_por_gc", {}),
            "online_por_dia": estado.get("e17_por_dia", {}),
            "real_por_dia": estado.get("e17_real_dia", {}),
            "sobrepostos": estado.get("e17_ambos", {}),
        }
        rel.anexos[ARQ_E17] = resumo
        ant = estado.get("e17_anterior")
        if not ant or ant.get("hoje") != resumo["hoje"]:
            rel.p(f"Sem rodada anterior de hoje nesta pasta (`{ARQ_E17}`): esta é a 1ª medição do dia. Rodar de "
                  "novo mais tarde e comparar — é o que mostra se o pedido faturado sai do online e aparece no "
                  "Real durante o dia.")
            return
        rel.p(f"Rodada anterior às **{ant.get('agora')}**, esta às **{resumo['agora']}** "
              f"(corte {ant.get('corte')} x {resumo['corte']}).")
        d_hoje = _e17_dia(hoje)
        rel.tabela(["macro", "online de hoje (antes)", "online de hoje (agora)", "Real de hoje (antes)",
                    "Real de hoje (agora)"],
                   [[M.LABELS[k],
                     _n(sum(v for ch, v in ant.get("online_por_gc", {}).items() if ch.endswith(f"|{k}|dentro"))),
                     _n(sum(v for ch, v in resumo["online_por_gc"].items() if ch.endswith(f"|{k}|dentro"))),
                     _n((ant.get("real_por_dia", {}).get(d_hoje) or {}).get(k)),
                     _n((resumo["real_por_dia"].get(d_hoje) or {}).get(k))] for k in VOL])
        rel.tabela(["data", "linhas antes", "linhas agora", "volume antes", "volume agora"],
                   [[d, (ant.get("online_por_dia", {}).get(d) or [None, None])[0],
                     (resumo["online_por_dia"].get(d) or [None, None])[0],
                     _n((ant.get("online_por_dia", {}).get(d) or [None, None])[1]),
                     _n((resumo["online_por_dia"].get(d) or [None, None])[1])]
                    for d in sorted(set(ant.get("online_por_dia", {})) | set(resumo["online_por_dia"]))])
        rel.p()
        rel.p("Como ler: o online de hoje subindo **e** o Real de hoje saindo do zero, com a sobreposição "
              "(E17c) perto de zero, significa que o pedido faturado SAI da linha 'WF Online' e vai para o Real "
              "no mesmo dia — não há dupla contagem, mas o volume do pedido imediato acaba no Real. O online de "
              "hoje CAINDO com a sobreposição alta seria o contrário: o mesmo pedido nos dois lados.")
    _etapa_e17(rel, "E17e antes x agora", antes_agora)


def _etapa_e17(rel: Relatorio, nome: str, fn) -> None:
    try:
        fn()
    except Exception as erro:   # noqa: BLE001
        rel.p(f"**ERRO em {nome}:** `{type(erro).__name__}: {erro}`")
        print(traceback.format_exc(), file=sys.stderr)


# ------------------------------------------------------------------ E18: fechamentos dos meses anteriores
# Etapa A de 08/12/2026 (gerador/fechamentos.py, arquivo fechamentos.json; README "Fechamentos dos meses anteriores").
# Com rede (antes da seção 9): para M-1, M-2 e M-3, as três consultas do gerador com linhas e tempo, Meta e Real por
# gerência e BAND nos 5 macros pela regra do Flash, o que fica fora, as rotas com mais de uma gerência da meta, a
# gerência da meta x a do painel de hoje, M-1 pela rota ATUAL do cliente (a regra da MES_ANT_CHEIO) x pela regra do
# Flash e o aceite contra o Flash digitado (CSV opcional). Grava ARQ_E18. Do arquivo gravado (`--e18 FECHAMENTOS` ou
# junto da `--e11`, sem rede): o arquivo x a consulta direta, tamanho, reaproveitamento, o aceite contra o Flash e, no
# fechamento do mês, M-1 x o Real do payload. Só totais, contagens e códigos de rota e de gerência.
ARQ_E18 = "e18_fechamentos.json"
TOL_E18 = 0.5               # caixas por gerência x categoria contra o Flash (R-FNT-14)
E18_MAX_ROTAS = 40
COLUNAS_FLASH = ["GC", "Categoria", "Real"]
GCS_E18 = [*M.GC_NOMES, fech.BAND]


def arquivo_flash(anomes: str, hoje: date, pasta: Path = PASTA_SAC) -> Path:
    return pasta / f"flash_mes_{anomes}_{hoje:%Y-%m-%d}.csv"


def _macro_flash(txt: str) -> str | None:
    """'Refrigerantes', 'Água Mineral', 'VOL STILL'... -> chave do macro (None se não for um dos 5)."""
    n = normalizar(txt)
    for k in fech.VOL:
        if n in (normalizar(k), normalizar(M.LABELS[k]), normalizar(M.AGRUPADORES_VOLUME[k])):
            return k
    return None


def ler_flash_mes(caminho: Path) -> tuple[str, dict[tuple[str, str], float]]:
    """(comentário, {(sigla ou BAND, macro): Real}) do CSV do Flash do mês (`;`, cabeçalho GC;Categoria;Real, 1ª
    linha `#` = fonte e horário; números como na tela: '5.982.171,0' ou '5982171.0')."""
    bruto = caminho.read_bytes()
    try:
        texto = bruto.decode("utf-8-sig")
    except UnicodeDecodeError:
        texto = bruto.decode("cp1252")
    comentario, cabecalho, dados = "", False, {}
    for n, linha in enumerate(texto.splitlines(), 1):
        linha = linha.strip()
        if not linha or linha.startswith("#"):
            comentario = comentario or linha.lstrip("#").strip()
            continue
        campos = [c.strip() for c in linha.split(";")]
        onde = f"{caminho.name}, linha {n}"
        if not cabecalho:
            if [normalizar(c) for c in campos] != [normalizar(c) for c in COLUNAS_FLASH]:
                raise ErroTelaSac(f"{onde}: o cabeçalho tem de ser {';'.join(COLUNAS_FLASH)} (veio: {linha})")
            cabecalho = True
            continue
        if len(campos) != len(COLUNAS_FLASH):
            raise ErroTelaSac(f"{onde}: {len(campos)} colunas; o esperado são {len(COLUNAS_FLASH)}")
        gc = fech.BAND if normalizar(campos[0]) == fech.BAND else M.codigo_gc(campos[0])
        if gc not in GCS_E18:
            raise ErroTelaSac(f"{onde}: gerência {campos[0]!r} não é BAND nem uma das siglas do painel")
        k = _macro_flash(campos[1])
        if k is None:
            raise ErroTelaSac(f"{onde}: categoria {campos[1]!r} não é um dos 5 macros de volume")
        if (gc, k) in dados:
            raise ErroTelaSac(f"{onde}: {gc} x {campos[1]} repetido")
        v = _numero_sac(campos[2], onde)
        if v is not None:
            dados[(gc, k)] = v
    if not dados:
        raise ErroTelaSac(f"{caminho.name}: nenhuma linha")
    return comentario, dados


def aceite_flash(gc_mes: dict, ind: list[str], flash: dict[tuple[str, str], float],
                 tol: float = TOL_E18) -> tuple[list[list], int, int]:
    """Linhas (gerência, categoria, arquivo, Flash, dif, OK/DIVERGE) na ordem do painel, nº de OK e de células."""
    linhas, ok = [], 0
    for g in GCS_E18:
        for i, k in enumerate(ind):
            if (g, k) not in flash:
                continue
            par = (gc_mes.get(g) or [None] * len(ind))[i]
            nosso = par[1] if par else 0.0
            d = round(nosso - flash[(g, k)], 1)
            bate = abs(d) <= tol
            ok += bate
            linhas.append([g, M.LABELS[k], _n(nosso), _n(flash[(g, k)]), _sinal(d, 1), "OK" if bate else "**DIVERGE**"])
    return linhas, ok, len(linhas)


def _secao_aceite_flash(rel: Relatorio, mes: dict, hoje: date, pasta_sac: Path, rotulo: str) -> dict | None:
    arq = arquivo_flash(mes["ANOMES"], hoje, pasta_sac)
    if not arq.exists():
        rel.p(f"Aceite contra o Flash ({rotulo}): sem Flash para este mês nesta data (`{arq.name}`).")
        return None
    try:
        com, flash = ler_flash_mes(arq)
    except ErroTelaSac as erro:
        rel.p(f"**Flash de {mes['MES_LABEL']} ilegível:** {erro}")
        return None
    linhas, ok, n = aceite_flash(mes["GC"], mes["IND"], flash)
    rel.p(f"Aceite contra o Flash ({rotulo}; `{arq.name}`: {com or 'sem comentário'}), tolerância {TOL_E18} cx por "
          f"gerência x categoria: **{'OK' if ok == n else 'DIVERGE'} — {ok} de {n} células**.")
    rel.tabela(["gerência", "categoria", "Real (regra do Flash)", "Flash", "dif", "aceite"], linhas)
    return {"arquivo": arq.name, "ok": ok, "celulas": n,
            "diverge": [l[:2] + [l[4]] for l in linhas if l[5] != "OK"]}


def _tabela_meses_gc(rel: Relatorio, mes: dict) -> None:
    cab = ["gerência"] + [f"{M.LABELS[k]} {c}" for k in mes["IND"] for c in ("Meta", "Real")]
    linhas = []
    for g in GCS_E18:
        vals = mes["GC"].get(g)
        if vals is None:
            continue
        linhas.append([f"**{g}**" if g == fech.BAND else g]
                      + [x for par in vals for x in ((_n(par[0]), _n(par[1])) if par else (None, None))])
    rel.tabela(cab, linhas)


def _real_cliente_gc(cons: Consulta, anomes: str, estado: dict) -> dict[str, dict[str, float]]:
    """M-1 pela regra da MES_ANT_CHEIO: rota ATUAL do cliente, gerência do painel de hoje, EV* pela gerência
    comercial do cliente (só com rota da meta); rotas que não estão no painel de hoje ficam fora."""
    linhas = consulta_volume(cons, anomes, estado["gcs"])
    real, ev = real_por_rota(linhas)
    gc_rota = estado["gc_da_rota"]
    out: dict = defaultdict(lambda: defaultdict(float))
    for r, ks in real.items():
        g = gc_rota.get(r)
        if g:
            for k, v in ks.items():
                out[g][k] += v
                out[fech.BAND][k] += v
    for g, ks in ev.items():
        if g in set(gc_rota.values()):
            for k, v in ks.items():
                out[g][k] += v
                out[fech.BAND][k] += v
    return out


def fechamentos_conferencia(rel: Relatorio, cons: Consulta, estado: dict, hoje: date, pasta_sac: Path = PASTA_SAC):
    """E18 com rede: as consultas do gerador para M-1, M-2 e M-3 e o que elas mostram."""
    rel.p("Regra do Real (a do Flash, R-FNT-14): soma pela gerência da META (`" + M.COL_GC_META + "`) e pela rota da "
          "META (`" + CM.META_ROTA + "`), `FX_VOL_PADRAO_FAT` com os NF_STATUS do Vol Real, venda sem chave de meta "
          "fora e rota da meta EV* na rota oculta da gerência da meta. Meta = META_VOLUME da rota da meta do mês (sem "
          "ela, Σ META_NEG; sem nenhuma e com Real, 0). Todas as rotas da meta do mês, inclusive as extintas. "
          f"Consulta às {calmod.agora():%d/%m/%Y %H:%M} (Brasília): os números do mês anterior mudam até o fechamento "
          "oficial do Flash (dias 09-12).")
    anexo: dict = {"hoje": hoje.isoformat(), "consultado_em": f"{calmod.agora():%Y-%m-%dT%H:%M}", "meses": []}
    rel.anexos[ARQ_E18] = anexo
    if M.COL_GC_META not in set(cons.colunas(M.OBJ_META)):
        rel.p(f"\n**`{M.COL_GC_META}` fora do $metadata de {M.OBJ_META}: a E18 não pode ser calculada** (o gerador "
              "fica sem os meses e mantém o fechamentos.json publicado).")
        return
    gc_painel = estado.get("gc_da_rota") or {}
    for i, ref in enumerate(fech.meses(hoje)):
        am, lab = ref.strftime("%Y%m"), calmod.rotulo_mes(ref)
        rel.h3(f"E18{'abc'[i]}. {lab} (M-{i + 1})")
        tempos, res = {}, {}

        def mede(nome, fn):
            t0 = time.monotonic()
            res[nome] = fn()
            tempos[nome] = time.monotonic() - t0
        try:
            ma_paralelo = {n: (lambda n=n, fn=fn: mede(n, fn)) for n, fn in (
                ("real", lambda: fech.consulta_real(cons, am)), ("meta", lambda: fech.consulta_meta(cons, am)),
                ("neg", lambda: fech.consulta_neg(cons, am)))}
            t0 = time.monotonic()
            _paralelo(ma_paralelo)
            total_s = time.monotonic() - t0
            linhas_cal = estado.get("linhas_cal") or []
            mes = fech.montar_mes(ref, len(dias_uteis_do_mes(linhas_cal, ref)[0]), anexo["consultado_em"],
                                  res["real"], res["meta"][0], res["meta"][1], res["neg"])
        except Exception as erro:  # noqa: BLE001
            rel.p(f"**FALHA nas consultas de {lab}:** `{type(erro).__name__}: {erro}` (o gerador mantém o publicado)")
            continue
        d = mes.dados
        rel.p(f"Consultas (em paralelo, {total_s:.1f} s): Real {len(res['real'])} linhas em {tempos['real']:.1f} s; "
              f"META_VOLUME {len(res['meta'][0])} rotas em {tempos['meta']:.1f} s; META_NEG {len(res['neg'])} rotas em "
              f"{tempos['neg']:.1f} s. Dias úteis: {d['TOTAL_DIAS_UTEIS']}. Rotas no arquivo: {len(d['ROTAS'])} "
              f"(ocultas das EV*: {sum(r.endswith('-EV') for r in d['ROTAS'])}); gerências: "
              f"{len([g for g in d['GC'] if g != fech.BAND])}.\n")
        _tabela_meses_gc(rel, d)
        rf = mes.real
        fora = [[mot, *[_n(ks.get(k)) for k in fech.VOL]] for mot, ks in sorted(rf.fora.items())]
        rel.p("\nO que fica fora do Real (todos os NF_STATUS do Vol Real):")
        rel.tabela(["motivo", *[M.LABELS[k] for k in fech.VOL]], fora or [["nada", *[None] * len(fech.VOL)]])
        if rf.fora_gc:
            rel.p("Gerência da meta fora do painel (código: Real dos 5 macros): "
                  + "; ".join(f"{c} {_n(v)}" for c, v in sorted(rf.fora_gc.items())))
        if rf.ev:
            rel.p("Rotas da meta EV* (na oculta da gerência da meta; Real dos 5 macros): "
                  + "; ".join(f"{g}: " + ", ".join(f"{r} {_n(v)}" for r, v in sorted(rs.items()))
                              for g, rs in sorted(rf.ev.items())))
        if mes.ev_com_meta:
            rel.p("Meta em rota EV* que fica fora (a oculta tem meta 0): "
                  + ", ".join(f"{r} {_n(v)}" for r, v in sorted(mes.ev_com_meta.items())))
        rel.p(f"\nRotas da meta com venda em MAIS DE UMA gerência da meta no mês: **{len(mes.divergencias)}**"
              + (" — o GC soma cada venda na gerência da linha (o Flash) e a rota fica na de mais volume; a diferença "
                 "entre Σ rotas da gerência e o GC é a coluna 'outras': "
                 + "; ".join(f"{x.rota} ({x.gc}; " + ", ".join(f"{g} {_n(v)}" for g, v in x.outras.items()) + ")"
                             for x in mes.divergencias[:E18_MAX_ROTAS]) if mes.divergencias else "."))
        if mes.estrutura_de_hoje:
            rel.p("Rotas sem gerência da meta no mês (fora do GC): " + _rotas_txt(mes.estrutura_de_hoje))
        mudou = sorted(((r, g, gc_painel[r]) for r, g in d["GC_DA_ROTA"].items()
                        if r in gc_painel and g and g != gc_painel[r]), key=lambda x: x[0])
        extintas = sorted(r for r in d["ROTAS"] if r not in gc_painel and not r.endswith("-EV"))
        rel.p(f"Gerência da meta em {lab} x gerência no painel de hoje: {len(mudou)} rota(s) diferente(s)"
              + (": " + ", ".join(f"{r} ({g} -> {h})" for r, g, h in mudou[:E18_MAX_ROTAS]) if mudou else "")
              + f". Rotas do mês que não estão no painel de hoje (extintas, balcão e outras): {len(extintas)}"
              + (f" ({_rotas_txt(extintas)})" if extintas else "") + ".")
        item = {"anomes": am, "mes_label": lab, "segundos": round(total_s, 1),
                "tempos": {k: round(v, 1) for k, v in tempos.items()},
                "linhas_real": len(res["real"]), "rotas": len(d["ROTAS"]), "GC": d["GC"],
                "divergencias": [[x.rota, x.gc, x.outras] for x in mes.divergencias],
                "fora": {m: {k: round(v, 1) for k, v in ks.items()} for m, ks in rf.fora.items()},
                "gc_mudou": [list(x) for x in mudou], "extintas": len(extintas)}
        if i == 0:
            try:
                t0 = time.monotonic()
                cli = _real_cliente_gc(cons, am, estado)
                s_cli = time.monotonic() - t0
                k = K_REFRI
                rel.p(f"\n{lab} em Refrigerantes: pela rota ATUAL do cliente e gerência do painel de hoje (o Vol Real "
                      f"por rota do cliente da E10, mês inteiro; {s_cli:.1f} s; a `MES_ANT_CHEIO` do payload, com a regra "
                      f"dela, fica na parte do arquivo) x pela gerência e rota da META (a regra do Flash, deste arquivo):")
                linhas = []
                for g in GCS_E18:
                    par = (d["GC"].get(g) or [None] * 5)[fech.VOL.index(k)]
                    if par is None and not cli.get(g, {}).get(k):
                        continue
                    a, b = cli.get(g, {}).get(k, 0.0), par[1] if par else 0.0
                    linhas.append([g, _n(a), _n(b), _sinal(round(a - b, 1), 1)])
                rel.tabela(["gerência", "rota do cliente", "rota da meta (Flash)", "cliente − meta"],
                           linhas)
                item["refri_cliente"] = {g: round(v.get(k, 0.0), 1) for g, v in cli.items()}
            except Exception as erro:  # noqa: BLE001
                rel.p(f"(comparação pela rota do cliente falhou: `{type(erro).__name__}: {erro}`)")
        aceite = _secao_aceite_flash(rel, d, hoje, pasta_sac, "consulta direta")
        if aceite:
            item["aceite"] = aceite
        anexo["meses"].append(item)


def _tempo_do_log(pasta_logs: Path) -> list[str]:
    """As linhas 'fechamentos.json: consultas em ...' e 'Arquivos atualizados' do log do gerar.py mais recente."""
    logs = sorted(pasta_logs.glob("gerar_*.log"), key=lambda p: p.stat().st_mtime) if pasta_logs.exists() else []
    if not logs:
        return []
    out = [l.split(" | ")[-1].strip() for l in logs[-1].read_text(encoding="utf-8", errors="replace").splitlines()
           if "fechamentos.json: consultas em" in l or "Arquivos atualizados" in l or "fechamentos.json: 0" in l
           or "fechamentos.json x payload" in l]
    return out[-8:]


def mes_ant_cheio_por_gc(mes: dict, payload: dict) -> dict[str, dict[str, float]]:
    """{gerência ou BAND: {macro: Real}} da `MES_ANT_CHEIO` do payload, quando ela é do mesmo mês do arquivo (a regra
    dela: rota ATUAL do cliente, só as rotas do payload, gerência do painel de hoje); vazio se não for."""
    mac = payload.get("MES_ANT_CHEIO") or {}
    if not mac or mac.get("MES_LABEL") != mes.get("MES_LABEL"):
        return {}
    ind = list(mac.get("IND_VOL") or [])
    gc_rota = _rotas_gc(payload)
    out: dict = defaultdict(lambda: defaultdict(float))
    for r, blocos in (mac.get("ROTAS") or {}).items():
        g = gc_rota.get(r)
        vals = (blocos or {}).get("v") or []
        for k in fech.VOL:
            if k in ind and ind.index(k) < len(vals) and vals[ind.index(k)] is not None:
                v = vals[ind.index(k)]
                if g:
                    out[g][k] += v
                out[fech.BAND][k] += v
    return out


def _secao_mes_ant_cheio(rel: Relatorio, mes: dict, payload: dict) -> None:
    """Real do arquivo (regra do Flash) x `MES_ANT_CHEIO` do payload gravado, por gerência, nos 5 macros."""
    mac = mes_ant_cheio_por_gc(mes, payload)
    if not mac:
        return
    linhas, n_fora = [], 0
    for g in GCS_E18:
        for i, k in enumerate(mes["IND"]):
            par = (mes["GC"].get(g) or [None] * 5)[i]
            a, b = (par[1] if par else 0.0), mac.get(g, {}).get(k, 0.0)
            if not par and not b:
                continue
            d_ = round(b - a, 1)
            if abs(d_) > TOL_E18:
                n_fora += 1
            if g == fech.BAND or abs(d_) > TOL_E18:
                linhas.append([g, M.LABELS[k], _n(b), _n(a), _sinal(d_, 1)])
    rel.p(f"\n`MES_ANT_CHEIO` do payload ({mes.get('MES_LABEL')}; rota ATUAL do cliente, só as rotas do painel) x este "
          f"arquivo (gerência e rota da META, a regra do Flash): **{n_fora}** gerência x macro com |dif| > "
          f"{TOL_E18:g} cx (a BAND sempre na tabela).")
    rel.tabela(["gerência", "macro", "MES_ANT_CHEIO", "arquivo", "MES_ANT_CHEIO − arquivo"], linhas[:E18_MAX_ROTAS])


def secao_fechamentos_arquivo(rel: Relatorio, arq: dict | None, tamanho: int | None, ref: dict | None,
                              payload: dict | None, pasta_sac: Path = PASTA_SAC,
                              linhas_log: list[str] | None = None) -> None:
    """E18 do arquivo gravado (sem rede)."""
    if not arq:
        rel.p("**fechamentos.json não foi gravado** (consultas falharam, validação ou rodada reprovada; ver o log).")
        return
    rel.p(f"fechamentos.json: {tamanho / 1024:.1f} KB · GERADO_EM {arq.get('GERADO_EM')} · meses: "
          + ", ".join(f"{m.get('MES_LABEL')} (consultado em {m.get('CONSULTADO_EM')}, {len(m.get('ROTAS') or {})} rotas)"
                      for m in arq.get("MESES") or []))
    for l in linhas_log or []:
        rel.p(f"- log do gerar.py: `{l}`")
    dir_ = {x["anomes"]: x for x in (ref or {}).get("meses") or []}
    try:
        hoje = date.fromisoformat(str(arq.get("GERADO_EM"))[:10])
    except ValueError:
        hoje = None
    for mes in arq.get("MESES") or []:
        rel.h3(f"E18 (arquivo). {mes.get('MES_LABEL')}")
        x = dir_.get(mes.get("ANOMES"))
        if x:
            difs = []
            for g in GCS_E18:
                for i, k in enumerate(mes["IND"]):
                    a = (mes["GC"].get(g) or [None] * 5)[i]
                    b = (x["GC"].get(g) or [None] * 5)[i]
                    if (a is None) != (b is None) or (a and (abs(a[0] - b[0]) > 0.05 or abs(a[1] - b[1]) > 0.05)):
                        difs.append([g, M.LABELS[k], *(_n(a[j]) if a else None for j in (0, 1)),
                                     *(_n(b[j]) if b else None for j in (0, 1))])
            rel.p(f"Arquivo x consulta direta da E18 (feita antes do gerar.py; o Real pode ter mudado entre as duas): "
                  f"**{len(difs)}** gerência x macro diferentes.")
            if difs:
                rel.tabela(["gerência", "macro", "Meta arquivo", "Real arquivo", "Meta E18", "Real E18"],
                           difs[:E18_MAX_ROTAS])
        else:
            rel.p("Sem a consulta direta da E18 para este mês (parte com rede não rodou ou falhou).")
        soma_ok = True
        for i in range(len(mes["IND"])):
            for g in [g for g in mes["GC"] if g != fech.BAND]:
                rs = [v[i] for r, v in mes["ROTAS"].items() if mes["GC_DA_ROTA"].get(r) == g and v[i]]
                par = mes["GC"][g][i]
                if par and rs and abs(sum(p[0] for p in rs) - par[0]) > 0.05 * len(rs) + 0.05:
                    soma_ok = False
        rel.p(f"Σ meta das rotas por GC_DA_ROTA = meta do GC (arredondamento de 1 casa por rota): "
              f"{'sim' if soma_ok else '**não**'}.")
        if hoje:
            _secao_aceite_flash(rel, mes, hoje, pasta_sac, "arquivo gravado")
        _secao_mes_ant_cheio(rel, mes, payload or {})
        cmp = fech.compara_payload(mes, payload or {})
        if cmp:
            fora = [c for c in cmp if abs(c[4]) > 0.5]
            rel.p(f"\nPayload em fechamento de {mes.get('MES_LABEL')}: Real do arquivo (regra do Flash) x Real do payload "
                  f"(rota do cliente e rotas do painel): {len(fora)} de {len(cmp)} gerência x macro com |dif| > 0,5 cx.")
            rel.tabela(["gerência", "macro", "arquivo", "payload", "arquivo − payload"],
                       [[g, M.LABELS[k], _n(a), _n(b), _sinal(d_, 1)] for g, k, a, b, d_ in cmp
                        if g == fech.BAND or abs(d_) > 0.5])


def main_e18(caminho: Path, pasta: Path, payload: Path | None = None, pasta_sac: Path = PASTA_SAC,
             pasta_logs: Path | None = None) -> int:
    """Acrescenta a E18 do arquivo gravado ao relatório da pasta, antes da seção 9 (se houver)."""
    arq = json.loads(caminho.read_text(encoding="utf-8")) if caminho.exists() else None
    tam = caminho.stat().st_size if caminho.exists() else None
    ref_arq = pasta / ARQ_E18
    ref = json.loads(ref_arq.read_text(encoding="utf-8")) if ref_arq.exists() else None
    pay = json.loads(payload.read_text(encoding="utf-8")) if payload and payload.exists() else None
    rel = Relatorio()
    rel.h(f"E18 (arquivo). {M.ARQ_FECHAMENTOS} gravado pelo gerar.py")
    secao_fechamentos_arquivo(rel, arq, tam, ref, pay, pasta_sac,
                              _tempo_do_log(pasta_logs) if pasta_logs else [])
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / "relatorio_tendencia.md"
    novo = "\n".join(rel.linhas) + "\n"
    atual = destino.read_text(encoding="utf-8") if destino.exists() else ""
    marca = "\n## 9. Tempo das consultas"
    i = atual.find(marca)
    destino.write_text(atual[:i] + novo + atual[i:] if i >= 0 else atual + novo, encoding="utf-8")
    return 0


# ------------------------------------------------------------------ E19: online de hoje dos itens da planilha
# Etapa A da aba Prêmia Band (09/12/2026): a chave `itensCaderno` do online.json (gerador/itens_online.py) e a
# COBERTOS_CADERNO do payload (caderno_itens.cobertos_caderno). A parte com rede (`itens_online_conferencia`) roda
# as PRÓPRIAS consultas do gerador, mede o tempo de cada uma e soma o online de hoje por gerência e BAND, com o
# online dos MACROS ao lado (o item é RECORTE do macro: item <= macro, R-VOL-01/02); grava ARQ_E19 para a parte sem
# rede (`secao_itens_online_payload`), que confere as duas chaves gravadas contra ela e mede o peso em KB.
# Só itens, contagens, totais e códigos de rota — nunca nome nem código de cliente.
ARQ_E19 = "e19_itens_online.json"
TOL_E19 = 0.1               # caixas: arredondamento de 4 casas do online, com folga
E19_MAX_ROTAS = 40
# Os itens da Prêmia Band que NÃO são do painel (o KS TT já tem tudo): é por eles que a etapa existe. A chave traz
# todos os itens da CADERNO_ITENS; esta lista só marca, no relatório, quais a aba precisa.
E19_PREMIA = {"vol": ["POWERADE", "SUCOS", "ARTD KO", "REFRI SS", "REFRI SABORES ZERO"],
              "cob": ["SPRITE INDIVIDUAL", "B2B"], "fat": ["B2B"]}


def _e19_marca(tipo: str, k: str) -> str:
    return M.rotulo_item_caderno(k) + (" *" if k in E19_PREMIA.get(tipo, ()) else "")


def consulta_online_macros(cons: Consulta, anomes: str, gcs: list[str], data_ontem: date | None) -> list[dict]:
    """Volume online de hoje por rota x agrupador dos MACROS, com o MESMO filtro do online dos itens: é o
    denominador da checagem item <= macro na FONTE (só a E19 faz esta consulta)."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.ROTA, CM.AGRUPADOR, CM.VOL_ONLINE])
    filtro = e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, M.AGRUPADORES_VOLUME_CONSULTA),
               IO.filtro_base(cons, data_ontem))
    return IO._linhas(cons, sel, filtro, gcs, None)


def _e19_por_gc(d, gc_da_rota: dict[str, str]) -> dict:
    """{(gerência ou 'BAND', (tipo, item)): [valor, nº de rotas]} do online dos itens (itens_online.Dados)."""
    out: dict = defaultdict(lambda: [0.0, 0])
    def soma(gc, chave, v):
        for onde in (gc, "BAND"):
            out[(onde, chave)][0] += v
            out[(onde, chave)][1] += 1
    for r, ks in d.volume.items():
        gc = gc_da_rota.get(r)
        if gc:
            for k, v in ks.items():
                soma(gc, ("vol", k), v)
    for r, ks in d.clientes.items():
        gc = gc_da_rota.get(r)
        if gc:
            for k, pvs in ks.items():
                soma(gc, ("cob", k), len(pvs))
    for r, v in d.faturamento.items():
        gc = gc_da_rota.get(r)
        if gc:
            soma(gc, ("fat", M.ITEM_CADERNO_B2B), v)
    return dict(out)


def itens_online_conferencia(rel: Relatorio, cons: Consulta, estado: dict, anomes_hoje: str, hoje: date) -> None:
    """Seção E19 (com rede): o online de hoje dos itens pelas funções do gerador, por gerência e BAND."""
    cal = estado["cal_ref"]
    corte = cal.data_ontem
    gcs, gc_da_rota = estado["gcs"], estado["gc_rota_painel"]
    rel.p(f"Online de hoje dos itens da planilha (chave `{M.CHAVE_ITENS_ONLINE}`), pelas funções do "
          f"`gerador/itens_online.py`: mês de HOJE {anomes_hoje} (no fechamento também), "
          f"`FONTE eq 'WF Online'`, `SITUACAO_Pedido eq 'Inc. e Exp.'` e corte "
          + (f"`DATA_MOVIMENTO gt {corte:%d/%m/%Y}`" if corte else "**sem corte** (sem DATA_ONTEM)")
          + f". {len(IO.VOL)} itens de volume, {len(IO.COB)} de cobertura e {len(IO.FAT)} de faturamento; "
            "`*` marca os itens que a aba Prêmia Band precisa (os que não são do painel).")
    t0 = time.monotonic()
    linhas_itens = IO.consulta_itens(cons, anomes_hoje, gcs, None, corte)
    t_itens = time.monotonic() - t0
    colunas = set(cons.colunas(M.OBJ_META))
    com_b2b = CM.ORIGEM_PEDIDO in colunas
    com_fat = com_b2b and CM.FATURAMENTO_ONLINE in colunas
    t_b2b = None
    linhas_b2b: list[dict] = []
    if com_b2b:
        t0 = time.monotonic()
        linhas_b2b = IO.consulta_b2b(cons, anomes_hoje, gcs, None, corte, com_fat)
        t_b2b = time.monotonic() - t0
    else:
        rel.p(f"\n**`{CM.ORIGEM_PEDIDO}` fora do $metadata**: os dois itens de B2B ficam fora da chave.")
    if com_b2b and not com_fat:
        rel.p(f"\n**`{CM.FATURAMENTO_ONLINE}` fora do $metadata**: o faturamento online do B2B fica fora da "
              "chave (a cobertura do B2B continua).")
    t0 = time.monotonic()
    macros = consulta_online_macros(cons, anomes_hoje, gcs, corte)
    t_macros = time.monotonic() - t0

    d = IO.Dados(com_faturamento=com_fat, com_b2b=com_b2b)
    # a E19 não precisa do volume por cliente (a E20 cuida dele, com as rotas segmentadas): sem `segmentadas`,
    # o 3º valor sai vazio e a chave da E19 fica a mesma de antes
    d.volume, d.clientes, _ = IO.agregar(linhas_itens)
    if com_b2b:
        cob_b2b, d.faturamento = IO.agregar_b2b(linhas_b2b, com_fat)
        for r, pvs in cob_b2b.items():
            d.clientes.setdefault(r, {})[M.ITEM_CADERNO_B2B] = pvs
    # as rotas EV* nunca entram no online (como o `volume`/`clientes` de hoje): o gerador as descarta em
    # fontes._itens_online_so_painel, e aqui a soma por gerência já as deixa fora (não estão no gc_rota_painel)
    ev = sorted({r for r in (set(d.volume) | set(d.clientes) | set(d.faturamento))
                 if M.rota_eventual(r)})
    fora = sorted({r for r in (set(d.volume) | set(d.clientes) | set(d.faturamento))
                   if r not in gc_da_rota and not M.rota_eventual(r)})
    rel.h3("E19a · as consultas")
    rel.tabela(["consulta", "linhas", "segundos"],
               [["itens com agrupador (rota x cliente x agrupador)", len(linhas_itens), f"{t_itens:.1f}"],
                ["B2B (rota x cliente, sem agrupador)", len(linhas_b2b),
                 "—" if t_b2b is None else f"{t_b2b:.1f}"],
                ["macros de volume (só a E19: denominador do item <= macro)", len(macros), f"{t_macros:.1f}"]])
    rel.p(f"\nRotas do online dos itens: {len(set(d.volume) | set(d.clientes))} · rotas EV* "
          f"(ficam fora do online.json): {len(ev)}{(' — ' + ', '.join(ev[:E19_MAX_ROTAS])) if ev else ''} · "
          f"outras rotas fora do painel: {len(fora)}"
          + ((" — " + ", ".join(fora[:E19_MAX_ROTAS])) if fora else "") + ".")

    vol_macro: dict = defaultdict(lambda: defaultdict(float))
    for l in macros:
        r, k = fontes._rota(l.get(CM.ROTA)), M.indicador_volume(l.get(CM.AGRUPADOR))
        gc = gc_da_rota.get(r)
        if gc and k:
            v = numero(l.get(CM.VOL_ONLINE))
            vol_macro[gc][k] += v
            vol_macro["BAND"][k] += v
    somas = _e19_por_gc(d, gc_da_rota)
    ordem = [g for g in M.GC_NOMES if g in set(gc_da_rota.values())]

    rel.h3("E19b · online de hoje por item (BAND) e item <= macro")
    linhas = []
    for tipo in ("vol", "cob", "fat"):
        for k in {"vol": IO.VOL, "cob": IO.COB, "fat": IO.FAT}[tipo]:
            if tipo == "fat" and not com_fat:
                continue
            valor, nrotas = somas.get(("BAND", (tipo, k)), [0.0, 0])
            macro = M.MACRO_DO_ITEM_CADERNO.get(k) if tipo == "vol" else None
            vm = vol_macro["BAND"].get(macro) if macro else None
            linhas.append([_e19_marca(tipo, k), E15_TIPOS[tipo],
                           _n(valor, 2 if tipo == "fat" else (1 if tipo == "vol" else 0)), nrotas,
                           M.LABELS.get(macro, macro) if macro else None,
                           _n(vm, 1) if vm is not None else None,
                           None if vm is None else ("ok" if valor <= vm + TOL_E19 else "**MAIOR QUE O MACRO**")])
    rel.tabela(["item", "medida", "online de hoje", "rotas com o item", "macro", "online do macro",
                "item <= macro"], linhas)
    for tipo in ("vol", "cob", "fat"):
        ks = [k for k in {"vol": IO.VOL, "cob": IO.COB, "fat": IO.FAT}[tipo]
              if somas.get(("BAND", (tipo, k)), [0.0, 0])[1]]
        if not ks or (tipo == "fat" and not com_fat):
            continue
        casas = 2 if tipo == "fat" else (1 if tipo == "vol" else 0)
        rel.p(f"\n{E15_TIPOS[tipo].capitalize()} online de hoje por gerência:")
        linhas_gc = []
        for g in ordem:
            linha = [g]
            for k in ks:
                linha.append(_n(somas.get((g, (tipo, k)), [0.0, 0])[0], casas))
            linhas_gc.append(linha)
        total = ["**BAND**"] + [_n(somas.get(("BAND", (tipo, k)), [0.0, 0])[0], casas) for k in ks]
        rel.tabela(["gerência"] + [_e19_marca(tipo, k) for k in ks], linhas_gc + [total])
    acima = []
    for g in ordem:
        for k in IO.VOL:
            macro = M.MACRO_DO_ITEM_CADERNO.get(k)
            if not macro:
                continue
            v = somas.get((g, ("vol", k)), [0.0, 0])[0]
            if v > vol_macro[g].get(macro, 0.0) + TOL_E19:
                acima.append(f"{g}/{M.rotulo_item_caderno(k)}")
    rel.p(f"\nItem acima do macro por gerência: **{len(acima)}**"
          + ((" — " + ", ".join(acima[:20])) if acima else " (nenhum: o item é recorte do macro, como esperado)")
          + ".")
    chave, avisos = IO.chave(d)
    for a in avisos:
        rel.p(f"\n**{a}**")
    if chave is None:            # valor não finito: o gerador deixaria a chave FORA do online.json
        rel.p("\n**A chave ficaria FORA do online.json; nenhuma outra chave mudaria.**")
    else:
        rel.p(f"\nO que a chave vai trazer: {len(chave['volume'])} rotas com volume (por ROTA: o "
              f"volume por cliente NÃO entra na chave), {len(chave['clientes'])} com cobertura e "
              f"{len(chave.get('faturamento') or {})} com faturamento · "
              f"{len(saida.serializar(chave)) / 1000:.1f} KB.")
    rel.anexos[ARQ_E19] = {
        "hoje": hoje.isoformat(), "hora": calmod.agora().strftime("%H:%M"),
        "corte": corte.isoformat() if corte else None, "anomes": anomes_hoje,
        "com_b2b": com_b2b, "com_faturamento": com_fat,
        "tempos": {"itens_s": round(t_itens, 1), "b2b_s": None if t_b2b is None else round(t_b2b, 1),
                   "macros_s": round(t_macros, 1)},
        "linhas": {"itens": len(linhas_itens), "b2b": len(linhas_b2b), "macros": len(macros)},
        "tamanho_kb": None if chave is None else round(len(saida.serializar(chave)) / 1000, 1),
        "por_gc": {f"{g}|{tipo}|{k}": [v, n] for (g, (tipo, k)), (v, n) in somas.items()},
        "macro": {g: dict(ks) for g, ks in vol_macro.items()},
        "rotas_ev": ev, "rotas_fora": fora,
    }


def secao_itens_online_payload(rel: Relatorio, payload: dict | None, online: dict | None = None,
                               ref: dict | None = None, tempo: float | None = None) -> None:
    """Seção E19 (arquivos gerados): a chave `itensCaderno` do online.json e a COBERTOS_CADERNO do payload, contra
    a consulta direta da E19b (ARQ_E19) e contra a CADERNO_ITENS. Sem rede; só totais e códigos de rota."""
    if online is None:
        rel.p("online.json não gerado: E19 (arquivos) sem dados.")
        return
    d = online.get(M.CHAVE_ITENS_ONLINE)
    if d is None:
        rel.p(f"online.json sem a chave `{M.CHAVE_ITENS_ONLINE}` (a carga do online dos itens falhou ou passou "
              "do limite): a aba Prêmia Band fica sem o online e NENHUMA outra chave muda.")
    gc_rota = {r: gc for gc, svs in ((payload or {}).get("DATA") or {}).items()
               for rotas in svs.values() for r in rotas}
    eventuais = set((payload or {}).get("EVENTUAIS_ROTAS") or [])
    ordem = [g for g in M.GC_NOMES if g in set(gc_rota.values())]
    if d is not None:
        rel.h3("E19c · a chave `itensCaderno` do online.json x a consulta direta")
        hora_arq, hora_ref = (online.get("updatedAt") or "")[11:16], (ref or {}).get("hora")
        if hora_ref and hora_arq and hora_ref != hora_arq:
            rel.p(f"**O online de hoje muda a cada minuto** (pedido novo entra, pedido faturado sai da linha "
                  f"'WF Online' e vai para o Real): o `online.json` é de **{hora_arq}** e a consulta da E19b "
                  f"rodou às **{hora_ref}**, então o resíduo abaixo é o que se moveu entre os dois momentos, não "
                  "erro de conta. Com os dois da MESMA rodada o resíduo é 0 em todo item (é o que o teste "
                  "`test_o_residuo_contra_a_consulta_direta_e_zero` trava, e as duas somas saem da mesma "
                  "agregação).")
        elif not (ref or {}).get("por_gc"):
            rel.p("(sem o anexo da E19b nesta pasta: a coluna da consulta direta fica vazia.)")
        somas: dict = defaultdict(lambda: [0.0, 0])
        for campo, tipo in (("volume", "vol"), ("clientes", "cob")):
            for r, ks in (d.get(campo) or {}).items():
                gc = gc_rota.get(r)
                if not gc:
                    continue
                for k, v in ks.items():
                    val = float(v) if tipo == "vol" else len(v)
                    for onde in (gc, "BAND"):
                        somas[(onde, (tipo, k))][0] += val
                        somas[(onde, (tipo, k))][1] += 1
        for r, v in (d.get("faturamento") or {}).items():
            gc = gc_rota.get(r)
            if gc:
                for onde in (gc, "BAND"):
                    somas[(onde, ("fat", M.ITEM_CADERNO_B2B))][0] += float(v)
                    somas[(onde, ("fat", M.ITEM_CADERNO_B2B))][1] += 1
        linhas = []
        for tipo in ("vol", "cob", "fat"):
            for k in d.get(f"IND_{tipo.upper()}") or []:
                casas = 2 if tipo == "fat" else (1 if tipo == "vol" else 0)
                val, nrotas = somas.get(("BAND", (tipo, k)), [0.0, 0])
                direto = ((ref or {}).get("por_gc") or {}).get(f"BAND|{tipo}|{k}")
                macro = M.MACRO_DO_ITEM_CADERNO.get(k) if tipo == "vol" else None
                vm = ((ref or {}).get("macro") or {}).get("BAND", {}).get(macro) if macro else None
                if not nrotas and direto is None:
                    continue
                linhas.append([_e19_marca(tipo, k), E15_TIPOS[tipo], _n(val, casas), nrotas,
                               None if direto is None else _n(direto[0], casas),
                               None if direto is None else _sinal(val - direto[0], casas),
                               None if vm is None else ("ok" if val <= vm + TOL_E19 else "**MAIOR QUE O MACRO**")])
        rel.tabela(["item", "medida", "na chave (BAND)", "rotas", "consulta direta (E19b)", "resíduo",
                    "item <= macro"], linhas or [["nenhum item com pedido online hoje", None, None, None,
                                                  None, None, None]])
        for tipo in ("vol", "cob"):
            ks = [k for k in d.get(f"IND_{tipo.upper()}") or [] if somas.get(("BAND", (tipo, k)), [0.0, 0])[1]]
            if not ks:
                continue
            casas = 1 if tipo == "vol" else 0
            rel.p(f"\n{E15_TIPOS[tipo].capitalize()} online de hoje na chave, por gerência:")
            rel.tabela(["gerência"] + [_e19_marca(tipo, k) for k in ks],
                       [[g] + [_n(somas.get((g, (tipo, k)), [0.0, 0])[0], casas) for k in ks] for g in ordem]
                       + [["**BAND**"] + [_n(somas.get(("BAND", (tipo, k)), [0.0, 0])[0], casas) for k in ks]])
        macro_online = online.get("volume") or {}
        acima = [f"{r}/{M.rotulo_item_caderno(k)}"
                 for r, ks in (d.get("volume") or {}).items() for k, v in ks.items()
                 if M.MACRO_DO_ITEM_CADERNO.get(k)
                 and float(v) > (macro_online.get(r) or {}).get(M.MACRO_DO_ITEM_CADERNO[k], 0.0) + TOL_E19]
        rel.p(f"\nContra o `volume` do próprio online.json (item <= macro por ROTA): **{len(acima)}** caso(s)"
              + ((" — " + ", ".join(sorted(acima)[:20])) if acima else "") + ".")
    # ---- COBERTOS_CADERNO x o Real da CADERNO_ITENS
    rel.h3(f"E19d · `{M.CHAVE_COBERTOS_CADERNO}` x o Real da `{M.CHAVE_CADERNO_ITENS}`")
    cob = (payload or {}).get(M.CHAVE_COBERTOS_CADERNO)
    itens = (payload or {}).get(M.CHAVE_CADERNO_ITENS)
    if payload is None:
        rel.p("payload.json não gerado: sem a conferência da compra do mês por cliente.")
    elif cob is None:
        rel.p(f"payload sem a chave `{M.CHAVE_COBERTOS_CADERNO}` (a carga dos itens falhou, ou nenhuma rota tem "
              "os itens): a lista 'quem falta' e as oportunidades do dia ficam de fora.")
    else:
        ind = (itens or {}).get("IND_COB") or []
        por_gc: dict = defaultdict(lambda: defaultdict(lambda: [0, 0, 0]))   # gc -> item -> [PVs, Real, rotas]
        difs = []
        for r, ks in cob.items():
            gc = gc_rota.get(r)
            for k, pvs in ks.items():
                real = None
                if k in ind:
                    vals = ((itens.get("ROTAS") or {}).get(r) or {}).get("c") or []
                    i = ind.index(k)
                    real = (vals[i] or [None, None])[1] if len(vals) > i else None
                if gc:
                    por_gc[gc][k][0] += len(pvs)
                    por_gc[gc][k][1] += real or 0
                    por_gc[gc][k][2] += 1
                if real is not None and len(pvs) != real:
                    difs.append(f"{r}/{M.rotulo_item_caderno(k)} ({len(pvs)} x {real})")
        rel.p(f"Itens na chave: {', '.join(M.rotulo_item_caderno(k) for k in M.ITENS_CADERNO_COBERTOS)} · "
              f"{len(cob)} rotas ({len([r for r in cob if r in eventuais])} ocultas das EV*). Mesma regra da "
              "cobertura do mês (FX_COBERTURA_REALIZADO > 0, sem NF cancelada, pela rota da venda): a soma das "
              "listas de uma rota TEM de ser o Real daquele item na `CADERNO_ITENS` (as duas saem da mesma "
              "consulta).")
        linhas = []
        for g in ordem:
            for k in M.ITENS_CADERNO_COBERTOS:
                pvs, real, nr = por_gc.get(g, {}).get(k, [0, 0, 0])
                if not nr:
                    continue
                linhas.append([g, M.rotulo_item_caderno(k), nr, pvs, real, _sinal(pvs - real, 0)])
        tot = {k: [sum(por_gc[g][k][i] for g in por_gc) for i in range(3)] for k in M.ITENS_CADERNO_COBERTOS}
        linhas += [["**BAND**", M.rotulo_item_caderno(k), v[2], v[0], v[1], _sinal(v[0] - v[1], 0)]
                   for k, v in tot.items()]
        rel.tabela(["gerência", "item", "rotas", "Σ das listas", "Real da CADERNO_ITENS", "resíduo"], linhas)
        rel.p(f"\nRotas x item com diferença: **{len(difs)}**"
              + ((" — " + ", ".join(sorted(difs)[:E19_MAX_ROTAS])) if difs
                 else " (a lista e o Real batem em todas)") + ".")
        vazias = sorted(r for r, ks in cob.items() if not any(ks.values()))
        if vazias:
            rel.p(f"\nRotas com lista vazia: {len(vazias)} — {', '.join(vazias[:E19_MAX_ROTAS])}.")
    # ---- peso e tempo
    rel.h3("E19e · peso e tempo")
    linhas = []
    if online is not None:
        com = len(saida.serializar(online))
        sem = len(saida.serializar({k: v for k, v in online.items() if k != M.CHAVE_ITENS_ONLINE}))
        linhas.append([f"online.json / `{M.CHAVE_ITENS_ONLINE}`", f"{com / 1e6:.2f} MB",
                       f"{(com - sem) / 1000:.1f} KB",
                       f"{(ref or {}).get('tamanho_kb', '—')} KB (E19b)"])
    if payload is not None:
        com = len(saida.serializar(payload))
        sem = len(saida.serializar({k: v for k, v in payload.items()
                                    if k != M.CHAVE_COBERTOS_CADERNO}))
        linhas.append([f"payload.json / `{M.CHAVE_COBERTOS_CADERNO}`", f"{com / 1e6:.2f} MB",
                       f"{(com - sem) / 1000:.1f} KB", "limite de atenção 8 MB"])
    rel.tabela(["arquivo / chave", "tamanho", "a chave acrescenta", "nota"], linhas)
    if ref:
        t = ref.get("tempos") or {}
        rel.p(f"\nConsultas da E19b: itens {t.get('itens_s')} s, B2B {t.get('b2b_s')} s, macros "
              f"{t.get('macros_s')} s (linhas: {ref.get('linhas')}).")
    if tempo is not None:
        rel.p(f"\nNo gerar.py as duas consultas do online dos itens levaram **{tempo:.1f} s**, em paralelo com "
              "as do mês (`itens_online_s`).")


def main_e19(caminho: Path, pasta: Path, tempo: float | None) -> int:
    """Acrescenta a seção E19 ao relatório da pasta, antes da seção 9 (se houver)."""
    payload = json.loads(caminho.read_text(encoding="utf-8")) if caminho.exists() else None
    arq_online = caminho.parent / "online.json"
    online = json.loads(arq_online.read_text(encoding="utf-8")) if arq_online.exists() else None
    arq = pasta / ARQ_E19
    ref = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else None
    rel = Relatorio()
    rel.h(f"E19 (arquivos). `{M.CHAVE_ITENS_ONLINE}` do online.json e `{M.CHAVE_COBERTOS_CADERNO}` do payload")
    secao_itens_online_payload(rel, payload, online, ref, tempo)
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / "relatorio_tendencia.md"
    novo = "\n".join(rel.linhas) + "\n"
    atual = destino.read_text(encoding="utf-8") if destino.exists() else ""
    marca = "\n## 9. Tempo das consultas"
    i = atual.find(marca)
    destino.write_text(atual[:i] + novo + atual[i:] if i >= 0 else atual + novo, encoding="utf-8")
    return 0


# ------------------------------------------------------------------ E20: volume por CLIENTE dos itens (segmentadas)
# Etapa A de 10/12/2026: a chave VOLUME_CLIENTE_ITENS do payload e a sub-chave `volumeCliente` do `itensCaderno`
# do online.json (gerador/volume_cliente_itens.py), só nas rotas SEGMENTADAS (campo "Segmentação Atual" da base,
# PN-72). A parte com rede (`volume_cliente_itens_conferencia`) roda a consulta nova e confere, por rota x item:
# Σ do Vol Real dos clientes x o Real do item na FONTE (a mesma consulta da CADERNO_ITENS), Σ da Meta NEG x a
# META_VOLUME da rota (em %) e Σ do online por cliente x o volume da rota do `itensCaderno`; grava ARQ_E20 para a
# parte sem rede (`secao_volume_cliente_itens_payload`), que confere as duas chaves gravadas contra ela.
# Só itens, contagens, totais e códigos de rota — nunca nome nem código de cliente.
ARQ_E20 = "e20_volume_cliente_itens.json"
TOL_E20 = 0.5               # caixas por rota x item (o mesmo TOL_VCI da validação)
E20_MAX_ROTAS = 40
# a planilha de segmentação do front (gerada da planilha da Karen): a classificação das rotas tem de ser a MESMA
# que o campo da base devolve. O gerador NÃO lê este arquivo (R-BO-08); só a conferência o compara.
PLANILHA_CV = Path(__file__).resolve().parents[2] / "frontend" / "js" / "caderno_planilha_cv.js"


def planilha_cv_tipos(caminho: Path = PLANILHA_CV) -> dict[str, str]:
    """{rota: tipo} do `escoposRota` do caderno_planilha_cv.js (o arquivo é JSON gerado dentro de um
    `Object.freeze(...)`). Arquivo ausente ou ilegível = {} (a comparação da E20a fica de fora)."""
    try:
        texto = caminho.read_text(encoding="utf-8")
        i = texto.index("Object.freeze(") + len("Object.freeze(")
        dados = json.loads(texto[i:texto.rindex(");")])
        return {r: limpar(v.get("tipo")) for r, v in (dados.get("escoposRota") or {}).items()}
    except Exception:   # noqa: BLE001
        return {}


def _e20_somas(clientes: dict) -> dict:
    """{(rota, item): [Σ Meta NEG, Σ Vol Real, nº de clientes]} do {rota: {pv: {item: (meta, real)}}}."""
    out: dict = defaultdict(lambda: [0.0, 0.0, 0])
    for r, por_pv in clientes.items():
        for ks in por_pv.values():
            for k, (meta, real) in ks.items():
                a = out[(r, k)]
                a[0] += meta
                a[1] += real
                a[2] += 1
    return dict(out)


def volume_cliente_itens_conferencia(rel: Relatorio, cons: Consulta, estado: dict, anomes: str,
                                     anomes_hoje: str, hoje: date) -> None:
    """Seção E20 (com rede): a consulta nova por cliente nas rotas segmentadas e as três conferências."""
    from gerador import caderno_itens as CI
    from gerador import volume_cliente_itens as VCI
    cal = estado["cal_ref"]
    gcs, gc_rota = estado["gcs"], estado["gc_rota_painel"]
    itens_vol = list(VCI.VOL)

    # ---- E20a. a classificação das rotas
    rel.h3("E20a · as rotas por `Segmentação Atual` (base de clientes) x a planilha do front")
    t0 = time.monotonic()
    seg = VCI.segmentacao(cons)
    try:
        valores = seg.exigir()
    except Exception as erro:  # noqa: BLE001
        rel.p(f"**A consulta da segmentação falhou (`{type(erro).__name__}: {erro}`): a chave "
              f"`{M.CHAVE_VOLUME_CLIENTE_ITENS}` ficaria FORA do payload e o `volumeCliente` fora do "
              "online.json; nenhuma outra chave mudaria.**")
        rel.anexos[ARQ_E20] = {"hoje": hoje.isoformat(), "erro": f"{type(erro).__name__}: {erro}"}
        return
    t_seg = time.monotonic() - t0
    por_valor = Counter(valores.values())
    segmentadas = seg.segmentadas()
    rel.p(f"Campo `{CB.SEGMENTACAO}` da base ({M.OBJ_BASE_CLIENTE}), com o filtro da base do painel "
          f"(`{M.FILTRO_BASE_CLIENTE}`) e um valor por rota (o de mais clientes): {len(valores)} rotas em "
          f"{t_seg:.1f} s. Segmentadas (as duas variantes de `M.SEGMENTACOES_SEGMENTADAS`) = as rotas da chave; "
          "mista, Cokenet, Neutraliza, virtual, eventual e sem valor ficam fora.")
    plan = planilha_cv_tipos()
    plan_seg = {r for r, t in plan.items() if M.rota_segmentada(t)}
    linhas = [[v, n, "**sim**" if M.rota_segmentada(v) else "não",
               sum(1 for t in plan.values() if limpar(t) == v) if plan else None]
              for v, n in sorted(por_valor.items(), key=lambda x: (-x[1], x[0]))]
    rel.tabela(["valor na base", "rotas", "entra na chave", "rotas com o valor na planilha do front"], linhas)
    rel.p(f"\nRotas segmentadas na base: **{len(segmentadas)}** — {', '.join(sorted(segmentadas))}.")
    if not plan:
        rel.p(f"\n(`{PLANILHA_CV.name}` não encontrado ou ilegível: sem a comparação com a planilha do front.)")
    else:
        so_base = sorted(segmentadas - plan_seg)
        so_plan = sorted(plan_seg - segmentadas)
        outro = sorted(r for r, v in valores.items()
                       if r in plan and limpar(plan[r]) != limpar(v))
        rel.p(f"\nPlanilha do front (`{PLANILHA_CV.name}`, {len(plan)} rotas): {len(plan_seg)} segmentadas. "
              f"Só na base: **{len(so_base)}**{(' — ' + ', '.join(so_base[:E20_MAX_ROTAS])) if so_base else ''} · "
              f"só na planilha: **{len(so_plan)}**"
              f"{(' — ' + ', '.join(so_plan[:E20_MAX_ROTAS])) if so_plan else ''} · rotas nas duas com valor "
              f"diferente: **{len(outro)}**"
              + ((" — " + ", ".join(f"{r} ({limpar(valores[r])} x {plan[r]})"
                                    for r in outro[:E20_MAX_ROTAS])) if outro else "") + ".")
    fora_painel = sorted(r for r in segmentadas if r not in gc_rota)
    if fora_painel:
        rel.p(f"\nRotas segmentadas fora do painel (não entram na chave, que segue as rotas do payload): "
              f"{len(fora_painel)} — {', '.join(fora_painel[:E20_MAX_ROTAS])}.")

    # ---- E20b. a consulta nova e as duas conferências do mês
    rel.h3("E20b · a consulta por cliente x a fonte (Vol Real do item e Meta NEG)")
    if not segmentadas:
        rel.p("Nenhuma rota segmentada: a chave fica fora do payload, sem aviso, e nada mais muda.")
        rel.anexos[ARQ_E20] = {"hoje": hoje.isoformat(), "mes": anomes, "segmentacao": dict(por_valor),
                              "segmentadas": [], "planilha": len(plan_seg)}
        return
    rotas_q = sorted(segmentadas)
    t0 = time.monotonic()
    linhas_vci = VCI.consulta_volume_cliente(cons, anomes, rotas_q)
    t_vci = time.monotonic() - t0
    clientes = VCI.agregar(linhas_vci, segmentadas)
    somas = _e20_somas(clientes)
    # o Real do item por ROTA na FONTE: a MESMA consulta da CADERNO_ITENS (memorizada pela
    # ConsultaCronometrada se a E15 já rodou, então custa zero), pela rota do CLIENTE, como a chave nova
    t0 = time.monotonic()
    linhas_item = CI.consulta_vol_real(cons, anomes, gcs, None)
    t_item = time.monotonic() - t0
    real_rota, _ = caderno.real_por_rota(linhas_item, CM.ROTA, M.item_caderno_volume, itens_vol)
    t0 = time.monotonic()
    linhas_meta = CI.consulta_metas(cons, anomes, None, CM.META_VOLUME, M.AGRUPADORES_CADERNO_ITENS_VOL)
    t_meta = time.monotonic() - t0
    meta_rota, _, _ = CI.metas_por_rota(linhas_meta)
    rel.tabela(["consulta", "linhas", "segundos"],
               [[f"NOVA: por cliente nas {len(rotas_q)} rotas segmentadas (rota x cliente x agrupador x "
                 f"{CM.NF_STATUS})", len(linhas_vci), f"{t_vci:.1f}"],
                [f"Vol Real do item por rota (a da `{M.CHAVE_CADERNO_ITENS}`; memorizada se a E15 rodou)",
                 len(linhas_item), f"{t_item:.1f}"],
                [f"META_VOLUME dos itens por rota da meta (idem)", len(linhas_meta), f"{t_meta:.1f}"]])
    rel.p(f"\nΣ do Vol Real dos clientes **tem de ser** o Real daquele item na rota (as duas somas saem da mesma "
          f"medida `{CM.VOL_MES}` com os status de `M.STATUS_NF_REAL`, pela rota do cliente; tolerância "
          f"{_n(TOL_E20)} cx) — é a invariante da seção. A Meta NEG ao lado é só **referência**: é a meta "
          f"distribuída nos clientes, e a `{CM.META_VOLUME}` é a da rota da META, então as duas ficam perto mas "
          "não são iguais, nos dois sentidos (nos macros o painel registra o que falta distribuir; por item, "
          "pode sobrar). A lista abaixo é informativa, não é erro.")
    linhas, difs, acima = [], [], []
    tot = [0.0, 0.0, 0.0, 0.0, 0]
    for r in rotas_q:
        ks = [k for k in itens_vol if (r, k) in somas or (real_rota.get(r) or {}).get(k)]
        cli_real = sum(somas.get((r, k), [0.0, 0.0, 0])[1] for k in ks)
        fonte_real = sum((real_rota.get(r) or {}).get(k) or 0.0 for k in ks)
        cli_meta = sum(somas.get((r, k), [0.0, 0.0, 0])[0] for k in ks)
        meta_item = sum((meta_rota.get(r) or {}).get(k) or 0.0 for k in ks)
        npv = len({pv for pv in (clientes.get(r) or {})})
        tot = [tot[0] + cli_real, tot[1] + fonte_real, tot[2] + cli_meta, tot[3] + meta_item, tot[4] + npv]
        linhas.append([r, gc_rota.get(r) or "—", limpar(valores.get(r)), len(ks), npv,
                       _n(cli_real), _n(fonte_real), _sinal(cli_real - fonte_real, 1),
                       _n(cli_meta), _n(meta_item), _pct(cli_meta, meta_item)])
        for k in ks:
            c = somas.get((r, k), [0.0, 0.0, 0])
            f_ = (real_rota.get(r) or {}).get(k) or 0.0
            if abs(c[1] - f_) > TOL_E20:
                difs.append(f"{r}/{M.rotulo_item_caderno(k)} ({_n(c[1])} x {_n(f_)})")
            mi = (meta_rota.get(r) or {}).get(k) or 0.0
            if c[0] > mi + TOL_E20:
                acima.append(f"{r}/{M.rotulo_item_caderno(k)} ({_n(c[0])} x {_n(mi)})")
    linhas.append(["**total**", None, None, None, tot[4], _n(tot[0]), _n(tot[1]),
                   _sinal(tot[0] - tot[1], 1), _n(tot[2]), _n(tot[3]), _pct(tot[2], tot[3])])
    rel.tabela(["rota", "gerência", "segmentação", "itens", "clientes", "Σ Real dos clientes",
                "Real dos itens na fonte", "resíduo", "Σ Meta NEG", "Σ META_VOLUME dos itens",
                "Meta NEG / META_VOLUME"], linhas)
    rel.p(f"\nRotas x item com resíduo acima de {_n(TOL_E20)} cx: **{len(difs)}**"
          + ((" — " + ", ".join(sorted(difs)[:E20_MAX_ROTAS])) if difs
             else " (a soma dos clientes bate com o Real do item em todas)")
          + f" · rotas x item em que a Meta NEG distribuída passa a META_VOLUME da rota (referência, não erro): "
            f"**{len(acima)}**"
          + ((" — " + ", ".join(sorted(acima)[:E20_MAX_ROTAS])) if acima else "") + ".")
    rel.p("\nPor item (BAND, só as rotas segmentadas):")
    linhas = []
    for k in itens_vol:
        pares = [(r, somas[(r, k)]) for r in rotas_q if (r, k) in somas]
        if not pares:
            continue
        cli_real = sum(v[1] for _, v in pares)
        fonte_real = sum((real_rota.get(r) or {}).get(k) or 0.0 for r in rotas_q)
        linhas.append([M.rotulo_item_caderno(k), len(pares), sum(v[2] for _, v in pares),
                       _n(sum(v[0] for _, v in pares)), _n(cli_real), _n(fonte_real),
                       _sinal(cli_real - fonte_real, 1)])
    rel.tabela(["item", "rotas", "clientes x item", "Σ Meta NEG", "Σ Real dos clientes",
                "Real na fonte", "resíduo"], linhas or [["nenhum item com dado nas rotas segmentadas",
                                                         None, None, None, None, None, None]])

    # ---- E20c. o online de hoje por cliente
    rel.h3("E20c · o online de hoje por cliente x o volume da rota (`itensCaderno`)")
    corte = cal.data_ontem
    t0 = time.monotonic()
    linhas_on = IO.consulta_itens(cons, anomes_hoje, gcs, None, corte)
    t_on = time.monotonic() - t0
    vol_on, _cli_on, vol_cli = IO.agregar(linhas_on, segmentadas)
    rel.p(f"MESMA consulta do online dos itens da E19 (nenhuma consulta nova: {len(linhas_on)} linhas, "
          f"{t_on:.1f} s — memorizada se a E19 já rodou), só sem descartar o `{CM.CLIENTE}` que ela já traz no "
          f"groupby; corte "
          + (f"`DATA_MOVIMENTO gt {corte:%d/%m/%Y}`" if corte else "**sem corte** (sem DATA_ONTEM)")
          + f". Σ do online por cliente **tem de ser** o volume daquela rota x item do `{M.CHAVE_ITENS_ONLINE}`.")
    difs_on, linhas = [], []
    tot_cli = tot_rota = 0.0
    for r in rotas_q:
        por_pv = vol_cli.get(r) or {}
        ks = sorted({k for ks_ in por_pv.values() for k in ks_} | set((vol_on.get(r) or {})))
        ks = [k for k in itens_vol if k in ks]
        if not ks:
            continue
        soma_cli = sum(v for ks_ in por_pv.values() for k, v in ks_.items() if k in ks)
        soma_rota = sum((vol_on.get(r) or {}).get(k) or 0.0 for k in ks)
        tot_cli += soma_cli
        tot_rota += soma_rota
        linhas.append([r, gc_rota.get(r) or "—", len(ks), len(por_pv), _n(soma_cli, 4), _n(soma_rota, 4),
                       _sinal(soma_cli - soma_rota, 4)])
        for k in ks:
            c = sum(ks_.get(k) or 0.0 for ks_ in por_pv.values())
            v = (vol_on.get(r) or {}).get(k) or 0.0
            if abs(c - v) > TOL_E19:
                difs_on.append(f"{r}/{M.rotulo_item_caderno(k)} ({_n(c, 4)} x {_n(v, 4)})")
    if linhas:
        linhas.append(["**total**", None, None, None, _n(tot_cli, 4), _n(tot_rota, 4),
                       _sinal(tot_cli - tot_rota, 4)])
        rel.tabela(["rota", "gerência", "itens", "clientes com pedido", "Σ online por cliente",
                    "volume da rota (itensCaderno)", "resíduo"], linhas)
    else:
        rel.p("\nNenhuma rota segmentada com pedido online de hoje nos itens de volume (a sub-chave fica vazia "
              "nelas; nada no `volume` por rota muda).")
    rel.p(f"\nRotas x item com resíduo acima de {_n(TOL_E19)} cx: **{len(difs_on)}**"
          + ((" — " + ", ".join(sorted(difs_on)[:E20_MAX_ROTAS])) if difs_on
             else " (as duas somas saem da MESMA agregação, como esperado)") + ".")

    # ---- E20d. o que as duas chaves vão trazer
    rel.h3("E20d · o que a chave vai trazer e o peso")
    d = VCI.Dados(clientes=clientes, rotas=set(segmentadas), segmentacao=dict(valores))
    rotas_ord = sorted(gc_rota)
    chave, avisos = VCI.chave(d, rotas_ord)
    for a in avisos:
        rel.p(f"\n**{a}**")
    if chave is None:
        rel.p(f"\n**A chave `{M.CHAVE_VOLUME_CLIENTE_ITENS}` ficaria FORA do payload; nenhuma outra mudaria.**")
    else:
        npv = sum(len(v) for v in chave["ROTAS"].values())
        pares = sum(1 for v in chave["ROTAS"].values() for linha in v.values() for x in linha if x is not None)
        rel.p(f"\n`{M.CHAVE_VOLUME_CLIENTE_ITENS}`: {len(chave['ROTAS'])} rotas, {npv} clientes, {pares} pares "
              f"[Meta NEG, Vol Real] ({pares / npv:.2f} por cliente), {len(chave['IND_VOL'])} itens na "
              f"`IND_VOL` · **{len(saida.serializar(chave)) / 1000:.1f} KB** (limite de atenção do payload: 8 MB).")
    on_chave = {r: {str(pv): {k: round(v, 4) for k, v in ks.items()} for pv, ks in por_pv.items()}
                for r, por_pv in vol_cli.items() if por_pv}
    rel.p(f"\n`{M.CHAVE_ITENS_ONLINE}.volumeCliente`: {len(on_chave)} rotas, "
          f"{sum(len(v) for v in on_chave.values())} clientes · "
          f"**{len(saida.serializar(on_chave)) / 1000:.1f} KB**.")
    rel.anexos[ARQ_E20] = {
        "hoje": hoje.isoformat(), "hora": calmod.agora().strftime("%H:%M"), "mes": anomes,
        "anomes_hoje": anomes_hoje, "corte": corte.isoformat() if corte else None,
        "segmentacao": dict(por_valor), "segmentadas": rotas_q, "planilha": sorted(plan_seg),
        "tempos": {"segmentacao_s": round(t_seg, 1), "por_cliente_s": round(t_vci, 1),
                   "online_s": round(t_on, 1)},
        "linhas": {"por_cliente": len(linhas_vci), "online": len(linhas_on)},
        "por_rota_item": {f"{r}|{k}": [round(v[0], 1), round(v[1], 1), v[2]] for (r, k), v in somas.items()},
        "real_fonte": {f"{r}|{k}": round(v, 1) for r in rotas_q
                       for k, v in (real_rota.get(r) or {}).items()},
        "meta_rota": {f"{r}|{k}": round(v, 1) for r in rotas_q
                      for k, v in (meta_rota.get(r) or {}).items()},
        "online_por_rota_item": {f"{r}|{k}": round(v, 4) for r in rotas_q
                                 for k, v in (vol_on.get(r) or {}).items()},
        "tamanho_kb": None if chave is None else round(len(saida.serializar(chave)) / 1000, 1),
        "tamanho_online_kb": round(len(saida.serializar(on_chave)) / 1000, 1),
    }


def secao_volume_cliente_itens_payload(rel: Relatorio, payload: dict | None, online: dict | None = None,
                                       ref: dict | None = None, tempo: float | None = None) -> None:
    """Seção E20 (arquivos gerados): a chave `VOLUME_CLIENTE_ITENS` do payload e o `volumeCliente` do online.json
    contra a consulta direta da E20b/E20c (ARQ_E20) e contra a `CADERNO_ITENS`. Sem rede; só totais e rotas."""
    if payload is None:
        rel.p("payload.json não gerado: E20 (arquivos) sem dados.")
        return
    d = payload.get(M.CHAVE_VOLUME_CLIENTE_ITENS)
    itens = payload.get(M.CHAVE_CADERNO_ITENS)
    gc_rota = {r: gc for gc, svs in (payload.get("DATA") or {}).items()
               for rotas in svs.values() for r in rotas}
    roster = payload.get("CLIENT_ROSTER") or {}
    if d is None:
        rel.p(f"payload sem a chave `{M.CHAVE_VOLUME_CLIENTE_ITENS}` (a carga por cliente falhou, passou do "
              "limite, ou nenhuma rota segmentada tem cliente com dado): a gaveta dos itens das rotas "
              "segmentadas fica sem clientes e **nenhuma outra chave muda**.")
    else:
        rel.h3(f"E20 (arquivos) · a chave `{M.CHAVE_VOLUME_CLIENTE_ITENS}` x a consulta direta")
        ind = d.get("IND_VOL") or []
        ind_ci = (itens or {}).get("IND_VOL") or []
        rel.p(f"`IND_VOL` com {len(ind)} itens"
              + (" (a MESMA tabela da `CADERNO_ITENS`)" if ind == ind_ci else
                 f" **diferente da `IND_VOL` da CADERNO_ITENS ({len(ind_ci)} itens)**")
              + f" · {len(d.get('ROTAS') or {})} rotas · "
              f"{sum(len(v) for v in (d.get('ROTAS') or {}).values())} clientes.")
        somas: dict = defaultdict(lambda: [0.0, 0.0, 0])
        fora_roster = {}
        for r, por_pv in (d.get("ROTAS") or {}).items():
            no_roster = {str(c[0]) for c in (roster.get(r) or [])}
            fora = [pv for pv in por_pv if pv not in no_roster]
            if fora:
                fora_roster[r] = len(fora)
            for linha in por_pv.values():
                for i, par in enumerate(linha):
                    if par is None or i >= len(ind):
                        continue
                    a = somas[(r, ind[i])]
                    a[0] += par[0]
                    a[1] += par[1]
                    a[2] += 1
        linhas, difs = [], []
        tot = [0.0, 0.0, 0.0, 0]
        for r in sorted(d.get("ROTAS") or {}):
            vals = ((itens or {}).get("ROTAS") or {}).get(r) or {}
            v = vals.get("v") or []
            ks = [k for k in ind if (r, k) in somas]
            cli = sum(somas[(r, k)][1] for k in ks)
            real = sum(((v[ind_ci.index(k)] or [None, 0])[1] or 0.0) if k in ind_ci and
                       len(v) > ind_ci.index(k) and v[ind_ci.index(k)] else 0.0 for k in ks)
            meta = sum(somas[(r, k)][0] for k in ks)
            npv = len((d.get("ROTAS") or {}).get(r) or {})
            tot = [tot[0] + cli, tot[1] + real, tot[2] + meta, tot[3] + npv]
            direto = ((ref or {}).get("por_rota_item") or {})
            cli_ref = sum((direto.get(f"{r}|{k}") or [0, 0, 0])[1] for k in ks) if direto else None
            linhas.append([r, gc_rota.get(r) or "—", len(ks), npv, _n(cli), _n(real),
                           _sinal(cli - real, 1), _n(meta),
                           None if cli_ref is None else _sinal(cli - cli_ref, 1)])
            for k in ks:
                i = ind_ci.index(k) if k in ind_ci else None
                bloco = v[i] if i is not None and len(v) > i else None
                rl = (bloco or [None, 0.0])[1] or 0.0
                if abs(somas[(r, k)][1] - rl) > TOL_E20:
                    difs.append(f"{r}/{M.rotulo_item_caderno(k)} ({_n(somas[(r, k)][1])} x {_n(rl)})")
        cli_ref_tot = sum(v[1] for v in ((ref or {}).get("por_rota_item") or {}).values()) or None
        linhas.append(["**total**", None, None, tot[3], _n(tot[0]), _n(tot[1]), _sinal(tot[0] - tot[1], 1),
                       _n(tot[2]), None if cli_ref_tot is None else _sinal(tot[0] - cli_ref_tot, 1)])
        rel.tabela(["rota", "gerência", "itens", "clientes", "Σ Real dos clientes",
                    "Real do item na CADERNO_ITENS", "resíduo", "Σ Meta NEG", "x consulta direta (E20b)"],
                   linhas)
        rel.p(f"\nRotas x item com resíduo acima de {_n(TOL_E20)} cx contra a `{M.CHAVE_CADERNO_ITENS}`: "
              f"**{len(difs)}**"
              + ((" — " + ", ".join(sorted(difs)[:E20_MAX_ROTAS])) if difs
                 else " (a soma dos clientes bate com o Real do item em todas as rotas)") + ".")
        if ref and ref.get("segmentadas"):
            faltam = sorted(r for r in ref["segmentadas"]
                            if r in gc_rota and r not in (d.get("ROTAS") or {}))
            sobram = sorted(r for r in (d.get("ROTAS") or {}) if r not in ref["segmentadas"])
            rel.p(f"\nRotas segmentadas da E20a que ficaram FORA da chave (sem cliente com Meta NEG nem venda "
                  f"em item nenhum): **{len(faltam)}**"
                  + ((" — " + ", ".join(faltam[:E20_MAX_ROTAS])) if faltam else "")
                  + f" · rotas na chave que a E20a não classificou como segmentada: **{len(sobram)}**"
                  + ((" — " + ", ".join(sobram[:E20_MAX_ROTAS])) if sobram else "") + ".")
        if fora_roster:
            rel.p(f"\nRotas com cliente fora do `CLIENT_ROSTER` (transferido ou desativado com venda no mês; o "
                  f"dado é real e entra): {len(fora_roster)} — "
                  + ", ".join(f"{r} ({n})" for r, n in sorted(fora_roster.items())[:E20_MAX_ROTAS]) + ".")
    # ---- o online por cliente
    dio = (online or {}).get(M.CHAVE_ITENS_ONLINE) or {}
    vc = dio.get("volumeCliente")
    rel.h3(f"E20 (arquivos) · `{M.CHAVE_ITENS_ONLINE}.volumeCliente` do online.json")
    if online is None:
        rel.p("online.json não gerado: sem a conferência do online por cliente.")
    elif vc is None:
        rel.p("online.json sem a sub-chave `volumeCliente` (nenhuma rota segmentada com pedido online hoje, ou "
              "a segmentação não carregou): o `volume` por rota continua inteiro e nada mais muda.")
    else:
        difs, linhas = [], []
        tot_cli = tot_rota = 0.0
        for r in sorted(vc):
            por_pv = vc.get(r) or {}
            rota_vals = (dio.get("volume") or {}).get(r) or {}
            ks = sorted({k for ks_ in por_pv.values() for k in ks_} | set(rota_vals))
            cli = sum(float(v) for ks_ in por_pv.values() for v in ks_.values())
            soma_rota = sum(float(rota_vals.get(k) or 0.0) for k in ks)
            tot_cli += cli
            tot_rota += soma_rota
            linhas.append([r, gc_rota.get(r) or "—", len(ks), len(por_pv), _n(cli, 4), _n(soma_rota, 4),
                           _sinal(cli - soma_rota, 4)])
            for k in ks:
                c = sum(float(ks_.get(k) or 0.0) for ks_ in por_pv.values())
                v = float(rota_vals.get(k) or 0.0)
                if abs(c - v) > TOL_E19:
                    difs.append(f"{r}/{M.rotulo_item_caderno(k)} ({_n(c, 4)} x {_n(v, 4)})")
        linhas.append(["**total**", None, None, None, _n(tot_cli, 4), _n(tot_rota, 4),
                       _sinal(tot_cli - tot_rota, 4)])
        rel.tabela(["rota", "gerência", "itens", "clientes", "Σ online por cliente",
                    "volume da rota (mesma chave)", "resíduo"], linhas)
        rel.p(f"\nRotas x item com resíduo acima de {_n(TOL_E19)} cx: **{len(difs)}**"
              + ((" — " + ", ".join(sorted(difs)[:E20_MAX_ROTAS])) if difs
                 else " (as duas somas saem da MESMA agregação)") + ".")
    # ---- peso e tempo
    rel.h3("E20 (arquivos) · peso e tempo")
    linhas = []
    com = len(saida.serializar(payload))
    sem = len(saida.serializar({k: v for k, v in payload.items()
                                if k != M.CHAVE_VOLUME_CLIENTE_ITENS}))
    linhas.append([f"payload.json / `{M.CHAVE_VOLUME_CLIENTE_ITENS}`", f"{com / 1e6:.2f} MB",
                   f"{(com - sem) / 1000:.1f} KB",
                   f"E20d: {(ref or {}).get('tamanho_kb', '—')} KB · limite de atenção 8 MB"])
    if online is not None:
        com_o = len(saida.serializar(online))
        sem_o = len(saida.serializar(
            {k: ({kk: vv for kk, vv in v.items() if kk != "volumeCliente"}
                 if k == M.CHAVE_ITENS_ONLINE and isinstance(v, dict) else v)
             for k, v in online.items()}))
        linhas.append([f"online.json / `{M.CHAVE_ITENS_ONLINE}.volumeCliente`", f"{com_o / 1e6:.2f} MB",
                       f"{(com_o - sem_o) / 1000:.1f} KB",
                       f"E20d: {(ref or {}).get('tamanho_online_kb', '—')} KB"])
    rel.tabela(["arquivo / chave", "tamanho", "a chave acrescenta", "nota"], linhas)
    if ref:
        t = (ref.get("tempos") or {})
        rel.p(f"\nConsultas da E20: segmentação {t.get('segmentacao_s')} s, por cliente "
              f"{t.get('por_cliente_s')} s, online dos itens {t.get('online_s')} s (linhas: "
              f"{ref.get('linhas')}).")
    if tempo is not None:
        rel.p(f"\nNo gerar.py a consulta por cliente levou **{tempo:.1f} s**, em paralelo com as do mês "
              "(`volume_cliente_itens_s`).")


def main_e20(caminho: Path, pasta: Path, tempo: float | None) -> int:
    """Acrescenta a seção E20 ao relatório da pasta, antes da seção 9 (se houver)."""
    payload = json.loads(caminho.read_text(encoding="utf-8")) if caminho.exists() else None
    arq_online = caminho.parent / "online.json"
    online = json.loads(arq_online.read_text(encoding="utf-8")) if arq_online.exists() else None
    arq = pasta / ARQ_E20
    ref = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else None
    rel = Relatorio()
    rel.h(f"E20 (arquivos). `{M.CHAVE_VOLUME_CLIENTE_ITENS}` do payload e `volumeCliente` do online.json")
    secao_volume_cliente_itens_payload(rel, payload, online, ref, tempo)
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / "relatorio_tendencia.md"
    novo = "\n".join(rel.linhas) + "\n"
    atual = destino.read_text(encoding="utf-8") if destino.exists() else ""
    marca = "\n## 9. Tempo das consultas"
    i = atual.find(marca)
    destino.write_text(atual[:i] + novo + atual[i:] if i >= 0 else atual + novo, encoding="utf-8")
    return 0

# --------------------------------------------------------------------------- E21: arquivos por gerência (gc/)
# A seção nova pedida como "E20" virou E21: a E20 já existe nesta ferramenta (VOLUME_CLIENTE_ITENS, 10/12/2026).
JS_AGREGA = r"""
const fs = require('fs'), vm = require('vm');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[1], 'utf-8') + '\n;globalThis.NUCLEO = NUCLEO;', ctx);
const pedidos = JSON.parse(fs.readFileSync(0, 'utf-8'));
const out = pedidos.map(({arquivo, gerencias}) => {
  const P = JSON.parse(fs.readFileSync(arquivo, 'utf-8'));
  const nodo = {};
  Object.values(P.DATA).forEach(svs => Object.values(svs).forEach(rs => Object.assign(nodo, rs)));
  const por_gc = {};
  gerencias.forEach(g => {
    const rotas = Object.values(P.DATA[g] || {}).flatMap(rs => Object.keys(rs));
    const ind = ctx.NUCLEO.agrega(P, rotas, r => nodo[r]).ind;
    por_gc[g] = Object.fromEntries(Object.entries(ind).map(([k, b]) =>
      [k, b && !b.unavailable ? [b.meta, b.real] : null]));
  });
  return por_gc;
});
process.stdout.write(JSON.stringify(out));
"""


def _agrega_no_node(pedidos: list[dict]) -> list[dict] | None:
    """NUCLEO.agrega (frontend/js/nucleo.js, o mesmo dos cards) por gerência, em cada arquivo. None = sem node."""
    if not shutil.which("node") or not pedidos:
        return None
    nucleo = Path(__file__).resolve().parents[2] / "frontend" / "js" / "nucleo.js"
    if not nucleo.exists():
        return None
    try:
        res = subprocess.run(["node", "-e", JS_AGREGA, str(nucleo)],
                             input=json.dumps(pedidos), capture_output=True, text=True, check=True)
        return json.loads(res.stdout)
    except (subprocess.CalledProcessError, ValueError):
        return None


def _rotas_da_arvore(p: dict) -> set:
    return {r for por_sv in (p.get("DATA") or {}).values() for rs in por_sv.values() for r in (rs or {})}


def secao_por_gerencia(rel: Relatorio, pasta_dados: Path, tempo: float | None = None) -> None:
    """Seção E21 (arquivos gerados, sem rede): os 12 payloads e 12 onlines de `pasta_dados/gc/` contra o
    payload.json e o online.json completos da mesma pasta. Só contagens, tamanhos e códigos de rota e gerência."""
    completo = saida.ler(pasta_dados / "payload.json")
    completo_on = saida.ler(pasta_dados / "online.json")
    pasta = pasta_dados / PG.PASTA
    if completo is None:
        rel.p(f"sem payload.json em `{pasta_dados}`: E21 sem dados.")
        return
    if not pasta.exists():
        rel.p(f"sem a pasta `{PG.PASTA}/` em `{pasta_dados}` (rodada com --rota, ou a montagem falhou e a rodada "
              "seguiu com o completo, como deve): E21 sem arquivos para conferir.")
        return
    indice = saida.ler(pasta / PG.ARQ_INDICE)
    forma = PG.forma_do_payload(completo)
    classes = {k: PG.classe(k, v, forma) for k, v in completo.items()}
    classes_on = {k: PG.classe(k, v, forma) for k, v in (completo_on or {}).items()}

    rel.h3("E21a · classe de cada chave (o filtro decide pela FORMA, nunca por uma lista de nomes)")
    por_classe = defaultdict(list)
    for k, c in classes.items():
        por_classe[c].append(k)
    rel.tabela(["classe", "chaves do payload.json", "quantas"],
               [[c, ", ".join(f"`{k}`" for k in por_classe[c]) or "—", len(por_classe[c])]
                for c in PG.CLASSES if por_classe[c]])
    rel.p("")
    rel.p("No online.json: " + " · ".join(f"`{k}` {c}" for k, c in classes_on.items()) + ".")
    problemas = PG.guarda(completo, forma) + PG.guarda(completo_on or {}, forma)
    rel.p("")
    rel.p("**Guardas**: " + ("nenhum problema (toda chave cai numa classe e nenhuma chave global passa de "
                             f"{PG.LIMITE_GLOBAL_BYTES / 1024:.0f} KB)." if not problemas
                            else "\n".join(f"- ATENÇÃO: {x}" for x in problemas)))
    sobras = PG.residuos(completo, forma, completo.get("DATA") or {})
    if sobras:
        rel.p("")
        rel.p("Dado de rota/supervisão fora da árvore `DATA` (fica fora de todos os arquivos): "
              + "; ".join(sobras))

    # ---- cada arquivo: tamanho, rotas e as comparações (1), (2) e (3)
    rel.h3("E21b · cada arquivo contra o completo")
    todas = _rotas_da_arvore(completo)
    vistas: dict[str, str] = {}
    linhas, divergencias, pedidos = [], [], []
    tot_bruto = tot_gzip = 0
    for o in PG.opcoes():
        arq_p, arq_o = pasta / o.arquivo(PG.PREFIXO_PAYLOAD), pasta / o.arquivo(PG.PREFIXO_ONLINE)
        if not arq_p.exists():
            tem = [g for g in o.membros if (completo.get("DATA") or {}).get(g)]
            if tem:
                divergencias.append(f"{o.chave}: sem arquivo e a gerência TEM dados no completo")
            else:
                linhas.append([f"`{o.chave}`", "sem dados", None, None, None, None, "—"])
            continue
        bruto = arq_p.read_bytes()
        bruto_o = arq_o.read_bytes() if arq_o.exists() else b""
        p = json.loads(bruto.decode("utf-8"))
        on = json.loads(bruto_o.decode("utf-8")) if bruto_o else None
        tot_bruto += len(bruto) + len(bruto_o)
        gz = len(gzip.compress(bruto, 9)) + (len(gzip.compress(bruto_o, 9)) if bruto_o else 0)
        tot_gzip += gz
        ruins = 0

        # (forma) mesmas chaves e mesma ordem
        if list(p) != list(completo):
            divergencias.append(f"{o.chave}: chaves ou ordem diferentes do payload.json completo")
            ruins += 1
        if on is not None and completo_on is not None and list(on) != list(completo_on):
            divergencias.append(f"{o.chave}: chaves ou ordem do online diferentes do online.json completo")
            ruins += 1

        rotas = _rotas_da_arvore(p)
        for r in sorted(rotas):
            if r in vistas:
                divergencias.append(f"rota {r} em dois arquivos ({vistas[r]} e {o.chave})")
                ruins += 1
            vistas[r] = o.chave

        # (1) cada chave por rota: o JSON de CADA rota idêntico ao do completo
        for lado, obj, base, cls in (("payload", p, completo, classes), ("online", on, completo_on, classes_on)):
            if obj is None or base is None:
                continue
            for k, c in cls.items():
                if c != "rota":
                    continue
                for r, valor in (obj.get(k) or {}).items():
                    if valor != (base.get(k) or {}).get(r):
                        divergencias.append(f"{o.chave}: {lado}.{k} da rota {r} diferente do completo")
                        ruins += 1
                        break
                esperado = {r for r in (base.get(k) or {}) if r in rotas}
                if set(obj.get(k) or {}) != esperado:
                    divergencias.append(f"{o.chave}: {lado}.{k} com {len(obj.get(k) or {})} rotas, "
                                        f"esperado {len(esperado)}")
                    ruins += 1

        # (2) cada chave global idêntica
        for lado, obj, base, cls in (("payload", p, completo, classes), ("online", on, completo_on, classes_on)):
            if obj is None or base is None:
                continue
            for k, c in cls.items():
                if c == "global" and obj.get(k) != base.get(k):
                    divergencias.append(f"{o.chave}: {lado}.{k} (global) diferente do completo")
                    ruins += 1

        # dentro das chaves com ROTAS, o resto igual
        for k, c in classes.items():
            if c != "aninhada":
                continue
            for sub, valor in (completo.get(k) or {}).items():
                if PG.classe(f"{k}.{sub}", valor, forma) == "global" and (p.get(k) or {}).get(sub) != valor:
                    divergencias.append(f"{o.chave}: {k}.{sub} diferente do completo")
                    ruins += 1

        gcs = [g for g in o.membros if (p.get("DATA") or {}).get(g)]
        pedidos.append({"arquivo": str(arq_p), "gerencias": gcs, "chave": o.chave})
        linhas.append([f"`{o.chave}`", ", ".join(gcs), len(rotas), _n(len(bruto) / 1024, 0),
                       _n(gz / 1024, 0), _n(len(bruto_o) / 1024, 0), ruins])
    idx_bytes = (pasta / PG.ARQ_INDICE).read_bytes() if (pasta / PG.ARQ_INDICE).exists() else b""
    rel.tabela(["arquivo", "gerências", "rotas", "payload KB", "gzip KB (os dois)", "online KB", "divergências"],
               linhas)
    rel.p("")
    comp_b = (pasta_dados / "payload.json").stat().st_size
    comp_gz = len(gzip.compress((pasta_dados / "payload.json").read_bytes(), 9))
    rel.p(f"Completo: payload.json {_n(comp_b / 1024, 0)} KB ({_n(comp_gz / 1024, 0)} KB gzip) · online.json "
          f"{_n((pasta_dados / 'online.json').stat().st_size / 1024, 0)} KB · "
          f"`{PG.PASTA}/{PG.ARQ_INDICE}` {_n(len(idx_bytes) / 1024, 1)} KB "
          f"({_n(len(gzip.compress(idx_bytes, 9)) / 1024, 1)} KB gzip) · pasta `{PG.PASTA}/` inteira "
          f"{_n(tot_bruto / 1024 / 1024, 2)} MB ({_n(tot_gzip / 1024, 0)} KB gzip somados).")
    rel.p("")
    rel.p("Quem entra pela gerência baixa **um** payload + um online: a maior é "
          f"{_n(max((len(gzip.compress((pasta / o.arquivo(PG.PREFIXO_PAYLOAD)).read_bytes(), 9)) / 1024) for o in PG.opcoes() if (pasta / o.arquivo(PG.PREFIXO_PAYLOAD)).exists()), 0)} KB gzip "
          f"contra {_n(comp_gz / 1024, 0)} KB do completo.")

    # (3) união das rotas
    rel.h3("E21c · união das rotas dos arquivos x o completo")
    faltam = sorted(todas - set(vistas))
    sobram = sorted(set(vistas) - todas)
    rel.p(f"Rotas na árvore `DATA` do completo: {len(todas)} · soma das rotas dos arquivos: {len(vistas)} · "
          f"faltam: {len(faltam)}{' (' + ', '.join(faltam[:10]) + ')' if faltam else ''} · "
          f"sobram: {len(sobram)}{' (' + ', '.join(sobram[:10]) + ')' if sobram else ''} · "
          f"nenhuma rota em dois arquivos: {'sim' if not [x for x in divergencias if 'dois arquivos' in x] else 'NÃO'}.")

    # (4) os cards da Etapa B: NUCLEO.agrega por gerência, no arquivo x no completo
    rel.h3("E21d · os cards da Etapa B (NUCLEO.agrega por gerência: arquivo x completo)")
    no_arquivo = _agrega_no_node(pedidos)
    completo_pedido = [{"arquivo": str(pasta_dados / "payload.json"),
                        "gerencias": [g for p_ in pedidos for g in p_["gerencias"]]}]
    no_completo = _agrega_no_node(completo_pedido)
    if no_arquivo is None or no_completo is None:
        rel.p("`node` não disponível (ou frontend/js/nucleo.js ausente): a comparação dos cards foi PULADA. "
              "Os testes `backend/tests/test_por_gerencia.py` cobrem a igualdade chave a chave.")
    else:
        base = no_completo[0]
        piores, celulas = [], 0
        for pedido, por_gc in zip(pedidos, no_arquivo):
            for g, ind in por_gc.items():
                for k, par in ind.items():
                    celulas += 1
                    outro = (base.get(g) or {}).get(k)
                    if par is None or outro is None:
                        if par != outro:
                            piores.append([g, k, "indisponível" if par is None else "disponível",
                                           "indisponível" if outro is None else "disponível", "—"])
                        continue
                    d = max(abs(par[0] - outro[0]), abs(par[1] - outro[1]))
                    if d > 1e-9:
                        piores.append([g, k, _n(par[1], 3), _n(outro[1], 3), _n(d, 3)])
        if piores:
            rel.p(f"**{len(piores)} célula(s) diferentes** de {celulas}:")
            rel.tabela(["gerência", "indicador", "no arquivo", "no completo", "dif"], piores[:30])
        else:
            rel.p(f"Meta e Real IGUAIS nas {celulas} células (gerência x indicador) conferidas pelo "
                  f"`NUCLEO.agrega` do próprio front: resíduo 0,000.")

    # (5)/(6) índice, hashes e tempo
    rel.h3("E21e · índice (o selo), hashes e tempo")
    if indice is None:
        rel.p(f"**SEM SELO**: não há `{PG.PASTA}/{PG.ARQ_INDICE}`. É o que o gerador deixa quando a etapa por "
              "gerência falha (exceção ou divergência): os arquivos que estiverem na pasta não são usados e o "
              "front volta para o `payload.json` completo. A próxima rodada boa põe o selo de volta.")
    else:
        ruins = []
        for chave, d in (indice.get("ARQUIVOS") or {}).items():
            for lado in ("payload", "online"):
                info = d.get(lado) or {}
                arq = pasta / info.get("arquivo", "")
                if not arq.exists() or hashlib.sha256(arq.read_bytes()).hexdigest() != info.get("sha256") \
                        or arq.stat().st_size != info.get("bytes"):
                    ruins.append(f"{chave}/{lado}")
        rel.p(f"`{PG.ARQ_INDICE}` v{indice.get('VERSAO')} · {len(indice.get('ARQUIVOS') or {})} opções · "
              f"updatedAt {indice.get('updatedAt')} · {indice.get('MES_LABEL')}"
              f"{' (fechamento)' if indice.get('FECHAMENTO') else ''} · "
              f"árvore com {len(indice.get('DATA') or {})} gerências, "
              f"{sum(len(x) for x in (indice.get('DATA') or {}).values())} supervisões e "
              f"{sum(len(r) for x in (indice.get('DATA') or {}).values() for r in x.values())} rotas · "
              f"{len(indice.get('CONSULTOR') or {})} consultores e {len(indice.get('NOME_SUPERVISOR') or {})} "
              f"supervisores.")
        rel.p("")
        rel.p("sha256/bytes de cada arquivo: " + ("todos conferem." if not ruins
                                                  else f"**fora em {', '.join(ruins)}**."))
        c = indice.get("COMPLETO") or {}
        bate = all((c.get(lado) or {}).get("sha256")
                   == hashlib.sha256((pasta_dados / f"{lado}.json").read_bytes()).hexdigest()
                   for lado in ("payload", "online") if (pasta_dados / f"{lado}.json").exists())
        rel.p(f"Hash do payload.json/online.json completos no índice: {'confere' if bate else '**não confere**'} "
              "(é o que o front da Etapa B usa para saber se o arquivo da gerência é da mesma rodada).")
    inicio = time.monotonic()
    objetos = PG.montar(completo, completo_on)
    bytes_ = {n: saida.serializar(x) for n, x in objetos.items()}
    medido = time.monotonic() - inicio
    rel.p("")
    rel.p(f"Montagem + serialização dos {len(objetos)} arquivos, medida agora: **{medido:.2f} s** "
          f"({_n(sum(len(b) for b in bytes_.values()) / 1024 / 1024, 2)} MB)."
          + (f" No gerar.py desta rodada: {tempo:.1f} s." if tempo is not None else
             " (o tempo da rodada sai do log do gerar.py: \"gc/: N de 25 arquivos atualizados em X s\".)"))
    iguais = sum(1 for n, b in bytes_.items() if (pasta / n).exists() and (pasta / n).read_bytes() == b)
    rel.p(f"Remontando aqui, {iguais} de {len(bytes_)} arquivos saem **byte a byte** iguais aos gravados "
          "(a montagem é determinística).")

    rel.h3("E21f · veredito")
    if indice is None:
        rel.p(f"**Sem o selo** (`{PG.PASTA}/{PG.ARQ_INDICE}` não existe): com ou sem divergência abaixo, o front "
              "não usa a pasta.")
    if divergencias:
        rel.p(f"**{len(divergencias)} divergência(s)** (esperado 0):")
        for x in divergencias[:40]:
            rel.p(f"- {x}")
    else:
        rel.p("**Sem divergências**: cada chave por rota tem o JSON de cada rota idêntico ao do completo, cada "
              "chave global é idêntica, as chaves e a ordem são as mesmas e a união das rotas dos arquivos é a do "
              "payload.json, sem rota em dois arquivos.")


def main_e21(pasta_dados: Path, pasta: Path, tempo: float | None) -> int:
    """Acrescenta a seção E21 ao relatório da pasta, antes da seção 9 (se houver)."""
    rel = Relatorio()
    rel.h(f"E21. Arquivos por gerência (`{PG.PASTA}/`) x os arquivos completos")
    secao_por_gerencia(rel, pasta_dados, tempo)
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / "relatorio_tendencia.md"
    novo = "\n".join(rel.linhas) + "\n"
    atual = destino.read_text(encoding="utf-8") if destino.exists() else ""
    marca = "\n## 9. Tempo das consultas"
    i = atual.find(marca)
    destino.write_text(atual[:i] + novo + atual[i:] if i >= 0 else atual + novo, encoding="utf-8")
    return 0

# ------------------------------------------------- E22: Real dos itens pelo agrupador da META (15/12/2026)
# Decisão da Karen de 15/12/2026, copiada do cálculo do SAC "Real C Artd Ko 4 Skus": o Real e o online de um item
# de cobertura da planilha podem sair de OUTRA dimensão — o agrupador da CHAVE DE META
# (`AGRUPADOR_PRODU_Chave_Meta_SAP`), não o agrupador de PRODUTO —, contando só o cliente que comprou pelo menos
# `skus` `CD_PRODUTO_Produto` distintos. A META continua a do agrupador de produto da planilha.
# A regra mora numa tabela só (`M.REAL_ITEM_CADERNO`) e vale em todo lugar que conta o Real/online do item
# (CADERNO_ITENS, `itensCaderno` do online.json, CADERNO_CLIENTES, PRE_VENDA e MES_ANT_CHEIO).
# Esta seção NÃO sabe o nome de nenhum item: percorre a tabela, então um item novo nela entra aqui sozinho.
#   com rede (`real_itens_conferencia`): (a) as medidas "1 e 0" do $metadata, todas no MESMO filtro da META;
#   (b) os valores da dimensão da regra com o radical do agrupador e os SKUs de cada lado; (c) por gerência e
#   BAND, Meta x Real pela regra x Real sem o limiar x Real pelo agrupador de PRODUTO (a conta de antes) x o Real
#   do card do painel, com o online de hoje. Grava ARQ_E22 (por rota) para a parte sem rede.
#   sem rede (`secao_real_itens_payload`, `--e22`): a chave gravada e o online.json x essa consulta direta
#   (resíduo 0) e o aceite OPCIONAL contra o export do SAC do item.
# Só itens, contagens, totais e códigos de rota e de gerência — nunca nome nem código de cliente.
ARQ_E22 = "e22_real_itens.json"
# Export do SAC de cada item, COMO ELE SAI (vírgula, BOM, célula vazia = 0): nunca mexer no arquivo.
# Cabeçalho: Nivel,Nome,Superior,<Meta ...>,<Real ...>,<Hoje ...>,<Dif ...>; linhas 'Rota' (Nome = código da rota,
# Superior = a gerência, 'Gc. G1' / 'Gc. Gu_Po') e 'Supervisão' (Nome = 'Sv. An. 1').
ARQ_SAC_REAL_ITEM = {"ARTD 3 SKUS": "artd3_{d:%Y_%m_%d}.csv"}
MEDIDAS_SAC_REAL_ITEM = {"ARTD 3 SKUS": {"meta": "Meta C Artd Ko 4 Skus", "real": "Real C Artd Ko 4 Skus",
                                         "hoje": "Hoje C Artd Ko 4 Skus"}}
E22_PREFIXO_MEDIDA = "FX_COBERTURA"    # as medidas "1 e 0" do modelo de vendas (cobertura por cliente)
E22_MAX_ROTAS = 40
TOL_E22 = 0                            # clientes: o aceite contra o SAC é exato


def medidas_um_zero(cons: Consulta) -> list[str]:
    """As medidas "1 e 0" do $metadata (cobertura por cliente), na ordem em que o modelo as devolve."""
    return [c for c in cons.colunas(M.OBJ_META) if c.startswith(E22_PREFIXO_MEDIDA)]


def ler_export_sac_item(caminho: Path, medidas: dict[str, str]) -> dict[tuple[str, str], dict[str, float | None]]:
    """{('rota'|'sv', código): {medida: valor ou None}} do export do SAC de um item, como ele sai.

    Célula VAZIA volta como `None` (o chamador a lê como 0; na coluna do online é ela que diz se o export tem
    online). Linha que não for 'Rota' nem 'Supervisão' é ignorada (vazias e apêndice).
    """
    import csv
    bruto = caminho.read_bytes()
    try:
        texto = bruto.decode("utf-8-sig")
    except UnicodeDecodeError:
        texto = bruto.decode("cp1252")
    linhas = list(csv.reader(texto.splitlines()))
    cab = next((l for l in linhas if l and normalizar(l[0]) == "NIVEL"), None)
    if cab is None:
        raise ErroTelaSac(f"{caminho.name}: sem a linha de cabeçalho (1ª célula 'Nivel')")
    idx = {}
    for chave, titulo in medidas.items():
        if titulo not in cab:
            raise ErroTelaSac(f"{caminho.name}: sem a coluna {titulo!r} (cabeçalho: {', '.join(cab)})")
        idx[chave] = cab.index(titulo)
    dados: dict[tuple[str, str], dict[str, float | None]] = {}
    for n, campos in enumerate(linhas, 1):
        if len(campos) < len(cab):
            continue
        nivel = normalizar(campos[0])
        if nivel not in ("ROTA", "SUPERVISAO"):
            continue
        tipo = "rota" if nivel == "ROTA" else "sv"
        codigo = fontes._rota(campos[1]) if tipo == "rota" else M.codigo_sv(campos[1])
        if not codigo:
            continue
        if (tipo, codigo) in dados:
            raise ErroTelaSac(f"{caminho.name}, linha {n}: {campos[0]} {campos[1]!r} repetida")
        dados[(tipo, codigo)] = {k: _numero_export_sac(campos[i], f"{caminho.name}, linha {n}, {medidas[k]}")
                                 for k, i in idx.items()}
    if not dados:
        raise ErroTelaSac(f"{caminho.name}: nenhuma linha 'Rota' nem 'Supervisão'")
    return dados


def _e22_pvs_por_agrupador(cons: Consulta, anomes: str, gcs: list[str], agrupador: str,
                           medida: str, *filtros: str | None) -> dict[str, set[int]]:
    """{rota: PVs com a medida > 0} pelo agrupador de PRODUTO (a conta de antes e a do card do painel)."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.ROTA, CM.CLIENTE, medida])
    filtro = e(eq(CM.ANOMES, anomes), eq(CM.AGRUPADOR, agrupador), *filtros)
    out: dict[str, set[int]] = defaultdict(set)
    for l in IO._linhas(cons, sel, filtro, gcs, None):
        r, pv = fontes._rota(l.get(CM.ROTA)), inteiro(l.get(CM.CLIENTE))
        if r and pv is not None and numero(l.get(medida)) > 0:
            out[r].add(pv)
    return dict(out)


def _e22_por_gc(por_rota: dict[str, set], gc_da_rota: dict[str, str]) -> dict[str, int]:
    """{gerência ou 'BAND': Σ dos clientes das rotas do painel} (o Real do item é por rota, somado como na chave)."""
    out: dict[str, int] = defaultdict(int)
    for r, pvs in por_rota.items():
        gc = gc_da_rota.get(r)
        if gc:
            out[gc] += len(pvs)
            out["BAND"] += len(pvs)
    return dict(out)


def _e22_item(rel: Relatorio, cons: Consulta, estado: dict, anomes: str, anomes_hoje: str, corte: date | None,
              k: str, regra, ordem: list[str]) -> dict:
    """As três partes da E22 para UM item da `M.REAL_ITEM_CADERNO`; devolve o resumo que vai para o ARQ_E22."""
    from gerador import caderno_itens as CI
    from gerador import real_itens as RI

    gcs, gc_da_rota = estado["gcs"], estado["gc_rota_painel"]
    rotulo, planilha = M.rotulo_item_caderno(k), M.ITENS_CADERNO_COB[k]
    pedidos = (M.FILTRO_PEDIDOS_ONLINE, M.FILTRO_SEM_NF_CANCELADA)

    # (a) as medidas "1 e 0" do $metadata, todas no MESMO filtro --------------------------------------------
    rel.h3(f"E22a · {rotulo}: as medidas \"1 e 0\" do $metadata, no filtro da META")
    cands = medidas_um_zero(cons)
    sel_a = fontes._colunas(cons, M.OBJ_META, [CM.ROTA, CM.CLIENTE] + cands)
    t0 = time.monotonic()
    linhas_a = IO._linhas(cons, sel_a, e(eq(CM.ANOMES, anomes), eq(regra.coluna, regra.agrupador), *pedidos),
                          gcs, None)
    t_a = time.monotonic() - t0
    pvs: dict[str, dict[str, set[int]]] = {m: defaultdict(set) for m in cands}
    for l in linhas_a:
        pv = inteiro(l.get(CM.CLIENTE))
        gc = gc_da_rota.get(fontes._rota(l.get(CM.ROTA)))
        if pv is None:
            continue
        for m in cands:
            if numero(l.get(m)) > 0:
                pvs[m]["BAND"].add(pv)
                if gc:
                    pvs[m][gc].add(pv)
    usada = {CM.COB_MES: "sim (Real do mês)", CM.COB_ONLINE: "sim (online de hoje)"}
    rel.p(f"Consulta: rota x cliente x as {len(cands)} medidas, com `{regra.coluna}` eq '{regra.agrupador}', o mês "
          f"{anomes} e os filtros de sempre da cobertura (pedido incluído/exportado e sem NF cancelada) · "
          f"{len(linhas_a)} linhas · {t_a:.1f} s. Clientes DISTINTOS (o mesmo PV em duas rotas conta uma vez).")
    rel.tabela(["medida", "clientes > 0 (BAND)", "gerências com cliente", "o gerador usa"],
               [[m, len(pvs[m]["BAND"]), sum(1 for g in ordem if pvs[m][g]), usada.get(m, "—")] for m in cands])
    rel.p("\nClientes > 0 por gerência (a rota EV* não tem gerência do painel e fica fora desta tabela):")
    rel.tabela(["gerência"] + cands,
               [[g] + [len(pvs[m][g]) for m in cands] for g in ordem]
               + [["**BAND**"] + [len(pvs[m]["BAND"]) for m in cands]])
    difs = [m for m in cands if m != CM.COB_MES and len(pvs[m]["BAND"]) != len(pvs[CM.COB_MES]["BAND"])]
    rel.p(f"\nOutras candidatas com resultado diferente da do mês (`{CM.COB_MES}`): "
          + (", ".join(difs) + " — são medidas de OUTRA janela (ontem, geral) ou auxiliares, não outra forma de "
             "contar o mesmo mês; a do mês e a do online de hoje continuam sendo as duas que o gerador lê."
             if difs else "**nenhuma**."))

    # (b) os valores da dimensão da regra e os SKUs de cada lado --------------------------------------------
    rel.h3(f"E22b · {rotulo}: os valores de `{regra.coluna}` e os SKUs de cada agrupador")
    radical = normalizar(regra.agrupador).split()[0]
    sel_v = fontes._colunas(cons, M.OBJ_META, [regra.coluna, CM.COB_MES])
    valores = sorted({limpar(l.get(regra.coluna))
                      for l in cons.linhas(M.OBJ_META, sel_v, eq(CM.ANOMES, anomes))
                      if radical in normalizar(l.get(regra.coluna))})
    lados = list(dict.fromkeys([(regra.coluna, regra.agrupador), (CM.AGRUPADOR, planilha),
                                (CM.AGRUPADOR, regra.agrupador)]))
    prods: dict[tuple[str, str], set[str]] = {}
    for col, val in lados:
        sel_p = fontes._colunas(cons, M.OBJ_META, [CM.PRODUTO, CM.COB_MES])
        prods[(col, val)] = {limpar(l.get(CM.PRODUTO))
                             for l in cons.linhas(M.OBJ_META, sel_p, e(eq(CM.ANOMES, anomes), eq(col, val)))
                             if limpar(l.get(CM.PRODUTO))}
    rel.p(f"Valores de `{regra.coluna}` no mês {anomes} com \"{radical}\": "
          + (", ".join(f"'{v}'" for v in valores) or "nenhum") + ".")
    base = prods[lados[0]]
    rel.tabela(["lado", "coluna", "agrupador", "SKUs distintos", "em comum com o 1º"],
               [["META" if col == regra.coluna else "PRODUTO", col, val, len(prods[(col, val)]),
                 len(prods[(col, val)] & base)] for col, val in lados])
    iguais = bool(base) and all(prods[lado] == base for lado in lados)
    rel.p(f"\nOs conjuntos de `{CM.PRODUTO}` "
          + ("são **idênticos** em todos os lados: o que separa o Real da regra do Real de antes é só o LIMIAR "
             f"de SKUs ({regra.skus}), nunca outro produto." if iguais else
             "vieram **vazios** (nenhuma venda do agrupador no mês): nada a comparar." if not base else
             "são **diferentes** entre os lados: conferir com a Karen antes de mexer na regra."))

    # (c) o Real por gerência pelas duas regras -------------------------------------------------------------
    rel.h3(f"E22c · {rotulo}: Meta, Real pelas duas regras e online de hoje")
    t0 = time.monotonic()
    linhas_item = RI.do_mes(cons, anomes, gcs, None, regra)
    t_item = time.monotonic() - t0
    por_rota, por_gc_ev = RI.pvs_por_rota(linhas_item, regra, CM.COB_MES)
    um = M.RealItemCaderno(regra.coluna, regra.agrupador, 1)
    por_rota1, _ = RI.pvs_por_rota(linhas_item, um, CM.COB_MES)
    antes = _e22_pvs_por_agrupador(cons, anomes, gcs, planilha, CM.COB_MES, *pedidos)
    card = _e22_pvs_por_agrupador(cons, anomes, gcs, regra.agrupador, CM.COB_MES, *pedidos)
    metas = CI.metas_por_rota(CI.consulta_metas(cons, anomes, None, CM.META_COBERTURA, [planilha]))[1]
    t0 = time.monotonic()
    linhas_on = RI.consulta(cons, anomes_hoje, gcs, None, regra, CM.COB_ONLINE, IO.filtro_base(cons, corte))
    t_on = time.monotonic() - t0
    on_rota, on_gc_ev = RI.pvs_por_rota(linhas_on, regra, CM.COB_ONLINE)
    meta_rota = {r: ks[k] for r, ks in metas.items() if k in ks}
    g_meta: dict[str, float] = defaultdict(float)
    for r, v in meta_rota.items():
        if gc_da_rota.get(r):
            g_meta[gc_da_rota[r]] += v
            g_meta["BAND"] += v
    g_real, g_um = _e22_por_gc(por_rota, gc_da_rota), _e22_por_gc(por_rota1, gc_da_rota)
    g_antes, g_card = _e22_por_gc(antes, gc_da_rota), _e22_por_gc(card, gc_da_rota)
    g_on = _e22_por_gc(on_rota, gc_da_rota)
    rel.p(f"Consultas: a do item (rota x cliente x SKU, `{regra.coluna}` eq '{regra.agrupador}') {len(linhas_item)} "
          f"linhas em {t_item:.1f} s e a do online de hoje {len(linhas_on)} linhas em {t_on:.1f} s; a meta sai da "
          f"`META_COBERTURA` do agrupador '{planilha}' (maior valor por rota, como `fontes.carregar_metas`). "
          "As colunas de Real contam só as ROTAS DO PAINEL (as EV* vêm logo abaixo).")
    linhas_gc = []
    for g in ordem + ["BAND"]:
        linhas_gc.append([g if g != "BAND" else "**BAND**", _n(g_meta.get(g, 0.0), 0), g_real.get(g, 0),
                          g_um.get(g, 0), g_antes.get(g, 0), g_card.get(g, 0), g_on.get(g, 0)])
    rel.tabela(["gerência", f"Meta ('{planilha}')", f"Real (regra: >= {regra.skus} SKUs)", "Real (>= 1 SKU)",
                f"Real por PRODUTO '{planilha}' (a conta de antes)", f"Real do card '{regra.agrupador}'",
                "online de hoje (regra)"], linhas_gc)
    ev_real = {g: len(p) for g, p in por_gc_ev.items() if p}
    ev_on = {g: len(p) for g, p in on_gc_ev.items() if p}
    rel.p("\nRotas ocultas das EV* (entram no total da gerência comercial, `<GC>-EV`): Real "
          + (", ".join(f"{g} {v}" for g, v in sorted(ev_real.items())) or "nenhum")
          + " · online " + (", ".join(f"{g} {v}" for g, v in sorted(ev_on.items())) or "nenhum") + ".")
    com_item = sorted(set(meta_rota) | set(por_rota) | set(on_rota))
    so_regra = sorted(r for r in por_rota if r not in antes)
    rel.p(f"\nRotas com meta, Real ou online do item: **{len(com_item)}** · rotas com Real pela regra: "
          f"{len(por_rota)} · com Real pela conta de antes: {len(antes)} · rotas em que a regra conta cliente e a "
          f"conta de antes não: {len(so_regra)}"
          + ((" — " + ", ".join(so_regra[:E22_MAX_ROTAS])) if so_regra else "") + ".")
    return {
        "coluna": regra.coluna, "agrupador": regra.agrupador, "skus": regra.skus, "planilha": planilha,
        "medidas": cands, "clientes_medida": {m: len(pvs[m]["BAND"]) for m in cands},
        "skus_por_lado": {f"{col}|{val}": len(p) for (col, val), p in prods.items()},
        "skus_iguais": iguais,
        "por_rota": {r: [round(meta_rota.get(r, 0.0), 1), len(por_rota.get(r, ())), len(on_rota.get(r, ()))]
                     for r in com_item},
        "ev": {g: [len(por_gc_ev.get(g, ())), len(on_gc_ev.get(g, ()))]
               for g in sorted(set(por_gc_ev) | set(on_gc_ev))},
        "por_gc": {g: [round(g_meta.get(g, 0.0), 1), g_real.get(g, 0), g_on.get(g, 0)] for g in ordem + ["BAND"]},
        "antes_por_gc": {g: g_antes.get(g, 0) for g in ordem + ["BAND"]},
        "tempos": {"medidas_s": round(t_a, 1), "item_s": round(t_item, 1), "online_s": round(t_on, 1)},
        "linhas": {"medidas": len(linhas_a), "item": len(linhas_item), "online": len(linhas_on)},
    }


def real_itens_conferencia(rel: Relatorio, cons: Consulta, estado: dict, anomes: str, anomes_hoje: str,
                           hoje: date) -> None:
    """Seção E22 (com rede): a regra de Real de `M.REAL_ITEM_CADERNO`, medida na fonte."""
    from gerador import caderno_itens as CI
    from gerador import real_itens as RI

    regras = RI.itens(CI.COB)
    if not regras:
        rel.p("`M.REAL_ITEM_CADERNO` está vazia: nenhum item de cobertura tem regra própria de Real. "
              "Nada a conferir (todos contam pelo agrupador de PRODUTO da planilha).")
        return
    cal = estado["cal_ref"]
    gc_da_rota = estado["gc_rota_painel"]
    ordem = [g for g in M.GC_NOMES if g in set(gc_da_rota.values())]
    rel.p("Itens com regra própria de Real (`M.REAL_ITEM_CADERNO`): "
          + "; ".join(f"**{M.rotulo_item_caderno(k)}** = `{r.coluna}` eq '{r.agrupador}' com pelo menos "
                      f"{r.skus} SKU(s) distinto(s), meta pelo agrupador de produto '{M.ITENS_CADERNO_COB[k]}'"
                      for k, r in regras.items())
          + f". Mês de referência {anomes} (cobertura do mês) e {anomes_hoje} no online de hoje, com o corte "
          + (f"`DATA_MOVIMENTO gt {cal.data_ontem:%d/%m/%Y}`" if cal.data_ontem else "**sem corte** (sem DATA_ONTEM)")
          + ". A META não muda em nenhum deles.")
    itens: dict[str, dict] = {}
    for k, regra in regras.items():
        itens[k] = _e22_item(rel, cons, estado, anomes, anomes_hoje, cal.data_ontem, k, regra, ordem)
    rel.anexos[ARQ_E22] = {"hoje": hoje.isoformat(), "hora": calmod.agora().strftime("%H:%M"),
                           "anomes": anomes, "anomes_hoje": anomes_hoje,
                           "corte": cal.data_ontem.isoformat() if cal.data_ontem else None,
                           "gcs": ordem, "itens": itens}


def _aceite_sac_item(rel: Relatorio, k: str, por_rota: dict[str, list], sv_rota: dict[str, str],
                     hoje: date, pasta_sac: Path) -> dict | None:
    """Aceite da chave contra o export do SAC do item: por rota (Meta e Real, tolerância 0 cliente) e por
    supervisão (Σ das rotas do payload x a linha do SAC). `por_rota` = {rota: [meta, real, online]} da chave."""
    rotulo = M.rotulo_item_caderno(k)
    padrao, medidas = ARQ_SAC_REAL_ITEM.get(k), MEDIDAS_SAC_REAL_ITEM.get(k)
    if not padrao or not medidas:
        rel.p(f"\n**Aceite do SAC**: sem formato de export declarado para {rotulo} "
              "(`ARQ_SAC_REAL_ITEM` / `MEDIDAS_SAC_REAL_ITEM`): nada a conferir.")
        return None
    arq = pasta_sac / padrao.format(d=hoje)
    if not arq.exists():
        rel.p(f"\n**Aceite do SAC**: sem tela do SAC para o {rotulo} nesta data "
              f"(`backend/conferencia/sac/{arq.name}`; formato no README).")
        return None
    try:
        sac = ler_export_sac_item(arq, medidas)
    except ErroTelaSac as erro:
        rel.p(f"\n**Aceite do SAC**: `{arq.name}` ilegível — {erro}")
        return None
    rotas_sac = {c: v for (t, c), v in sac.items() if t == "rota"}
    svs_sac = {c: v for (t, c), v in sac.items() if t == "sv"}
    tem_hoje = any(v["hoje"] is not None for v in sac.values())
    rel.p(f"\n**Aceite do SAC** (`{arq.name}`, como o SAC exporta): {len(rotas_sac)} rotas e {len(svs_sac)} "
          f"supervisões; célula vazia = 0; tolerância {TOL_E22} cliente (exato). Coluna "
          f"`{medidas['hoje']}`: " + ("tem valor, conferida abaixo." if tem_hoje else
                                      "**vazia em todas as linhas — export sem online, online não conferido**."))
    linhas, difs = [], 0
    for r in sorted(rotas_sac):
        s = rotas_sac[r]
        bloco = por_rota.get(r)
        if bloco is None:
            linhas.append([r, _n(s["meta"] or 0.0, 0), None, _n(s["real"] or 0.0, 0), None, None,
                           "**rota fora da chave**"])
            difs += 1
            continue
        meta, real, onl = bloco
        d_meta = _inteiro(meta) - _inteiro(s["meta"] or 0.0)
        d_real = real - _inteiro(s["real"] or 0.0)
        d_hoje = (onl - _inteiro(s["hoje"] or 0.0)) if tem_hoje else None
        ok = abs(d_meta) <= TOL_E22 and abs(d_real) <= TOL_E22 and (d_hoje is None or abs(d_hoje) <= TOL_E22)
        difs += 0 if ok else 1
        linhas.append([r, _n(s["meta"] or 0.0, 0), _n(meta, 0), _n(s["real"] or 0.0, 0), real,
                       None if d_hoje is None else f"{_n(s['hoje'] or 0.0, 0)} x {onl}",
                       "OK" if ok else "**DIVERGE**"])
    rel.tabela(["rota", "Meta SAC", "Meta chave", "Real SAC", "Real chave", "online SAC x chave", "aceite"],
               linhas)
    rel.p(f"\nRotas do SAC: {len(rotas_sac)} · **{len(rotas_sac) - difs} OK** · divergências: **{difs}**.")
    linhas_sv, difs_sv = [], 0
    for sv in sorted(svs_sac):
        s = svs_sac[sv]
        rotas = [r for r, g in sv_rota.items() if g == sv and r in por_rota]
        meta = sum(por_rota[r][0] for r in rotas)
        real = sum(por_rota[r][1] for r in rotas)
        no_sac = [r for r in rotas if r in rotas_sac]
        d_meta, d_real = _inteiro(meta) - _inteiro(s["meta"] or 0.0), real - _inteiro(s["real"] or 0.0)
        ok = abs(d_meta) <= TOL_E22 and abs(d_real) <= TOL_E22
        difs_sv += 0 if ok else 1
        linhas_sv.append([sv, len(rotas), len(no_sac), _n(s["meta"] or 0.0, 0), _n(meta, 0),
                          _n(s["real"] or 0.0, 0), real, "OK" if ok else "**DIVERGE**"])
    rel.tabela(["supervisão", "rotas na chave", "dessas, no export", "Meta SAC", "Meta chave", "Real SAC",
                "Real chave", "aceite"], linhas_sv)
    rel.p(f"\nSupervisões do SAC: {len(svs_sac)} · **{len(svs_sac) - difs_sv} OK** · divergências: "
          f"**{difs_sv}**. A supervisão do export soma a supervisão INTEIRA, e as linhas `Rota` dele podem ser só "
          "uma amostra: a coluna \"dessas, no export\" diz quantas das rotas da chave aparecem lá.")
    fora = sorted(r for r, b in por_rota.items() if r not in rotas_sac and (b[0] or b[1] or b[2]))
    rel.p(f"\nRotas da chave com o item e FORA do export: **{len(fora)}** · Σ Meta "
          f"{_n(sum(por_rota[r][0] for r in fora), 0)} · Σ Real {sum(por_rota[r][1] for r in fora)}"
          + ((" — " + ", ".join(fora[:E22_MAX_ROTAS])) if fora else "") + ".")
    return {"arquivo": arq.name, "rotas": len(rotas_sac), "rotas_diferentes": difs, "svs": len(svs_sac),
            "svs_diferentes": difs_sv, "com_online": tem_hoje, "rotas_fora_do_export": len(fora)}


def secao_real_itens_payload(rel: Relatorio, payload: dict | None, online: dict | None = None,
                             ref: dict | None = None, pasta_sac: Path = PASTA_SAC) -> None:
    """Seção E22 (arquivos gerados): o Real e o online dos itens de `M.REAL_ITEM_CADERNO` na chave CADERNO_ITENS e
    no `itensCaderno` do online.json, contra a consulta direta da E22c (ARQ_E22), e o aceite contra o SAC.

    Sem rede; só contagens, totais e códigos de rota, supervisão e gerência.
    """
    from gerador import real_itens as RI
    from gerador import validacao
    if payload is None:
        rel.p("payload.json não gerado (o gerar.py falhou ou reprovou na validação): E22 (arquivos) sem dados.")
        return
    chave = payload.get(M.CHAVE_CADERNO_ITENS)
    if chave is None:
        rel.p(f"payload sem a chave `{M.CHAVE_CADERNO_ITENS}`: os itens da planilha ficaram fora desta rodada "
              "(a consulta falhou ou passou do limite) e nenhuma outra chave muda.")
        return
    ind = chave.get("IND_COB") or []
    regras = RI.itens(ind)
    if not regras:
        rel.p("Nenhum item de `M.REAL_ITEM_CADERNO` na `IND_COB` da chave: nada a conferir.")
        return
    gc_rota = {r: gc for gc, svs in (payload.get("DATA") or {}).items() for rotas in svs.values() for r in rotas}
    sv_rota = {r: sv for svs in (payload.get("DATA") or {}).values() for sv, rotas in svs.items() for r in rotas}
    eventuais = set(payload.get("EVENTUAIS_ROTAS") or [])
    ordem = [g for g in (payload.get("GC_ATIVAS") or []) if g in set(gc_rota.values())]
    clientes_on = ((online or {}).get(M.CHAVE_ITENS_ONLINE) or {}).get("clientes") or {}
    hora_arq, hora_ref = ((online or {}).get("updatedAt") or "")[11:16], (ref or {}).get("hora")
    rel.p(f"Mês {payload.get('MES_LABEL')} · caso: {'FECHAMENTO' if payload.get('FECHAMENTO') else 'normal'} · "
          "itens com regra própria de Real: "
          + ", ".join(f"**{M.rotulo_item_caderno(k)}** (`{r.coluna}` eq '{r.agrupador}', >= {r.skus} SKUs; meta "
                      f"pelo agrupador de produto '{M.ITENS_CADERNO_COB[k]}')" for k, r in regras.items()) + ".")
    if not ref:
        rel.p(f"\n(sem o `{ARQ_E22}` nesta pasta: as colunas da consulta direta ficam vazias.)")
    if online is None:
        rel.p("\n(online.json não gerado: as colunas do online de hoje ficam vazias.)")
    elif hora_ref and hora_arq and hora_ref != hora_arq:
        rel.p(f"\n**O online de hoje muda a cada minuto**: o `online.json` é de **{hora_arq}** e a consulta da "
              f"E22c rodou às **{hora_ref}** — o resíduo do online é o que se moveu entre os dois momentos, não "
              "erro de conta. O Real do mês não depende da hora.")
    for k, regra in regras.items():
        i = ind.index(k)
        rotulo = M.rotulo_item_caderno(k)
        direto = ((ref or {}).get("itens") or {}).get(k) or {}
        por_rota: dict[str, list] = {}
        nulos: list[str] = []
        for r, vals in (chave.get("ROTAS") or {}).items():
            par = ((vals or {}).get("c") or [None] * len(ind))[i]
            if par is None:
                nulos.append(r)
                continue
            por_rota[r] = [par[0] or 0.0, par[1] or 0, len((clientes_on.get(r) or {}).get(k) or ())]
        g_chave: dict[str, list] = {g: [0.0, 0, 0] for g in ordem + ["BAND"]}
        for r, bloco in por_rota.items():
            gc = gc_rota.get(r)
            if gc not in g_chave:
                continue
            for onde in (gc, "BAND"):
                for j in range(3):
                    g_chave[onde][j] += bloco[j]
        rel.h3(f"E22 (payload) · {rotulo}: a chave x a consulta direta")
        if nulos:
            rel.p(f"Rotas com o item `null` na chave (sem meta e sem dado, ou a consulta do item falhou): "
                  f"**{len(nulos)}** — " + ", ".join(sorted(nulos)[:E22_MAX_ROTAS]) + ".")
        linhas = []
        for g in ordem + ["BAND"]:
            meta, real, onl = g_chave[g]
            d = (direto.get("por_gc") or {}).get(g)
            linhas.append([g if g != "BAND" else "**BAND**", _n(meta, 0), real,
                           None if d is None else _n(d[0], 0), None if d is None else d[1],
                           None if d is None else _sinal(real - d[1], 0),
                           onl if online is not None else None,
                           None if d is None or online is None else _sinal(onl - d[2], 0),
                           (direto.get("antes_por_gc") or {}).get(g)])
        rel.tabela(["gerência", "Meta (chave)", "Real (chave)", "Meta (consulta)", "Real (consulta)",
                    "resíduo do Real", "online (online.json)", "resíduo do online",
                    "Real pela conta de antes"], linhas)
        if direto:
            res_real = g_chave["BAND"][1] - ((direto.get("por_gc") or {}).get("BAND") or [0, 0, 0])[1]
            piores = []
            for r, bloco in sorted(por_rota.items()):
                d_r = (direto.get("por_rota") or {}).get(r)
                if d_r and (bloco[1] != d_r[1] or _inteiro(bloco[0]) != _inteiro(d_r[0])):
                    piores.append(f"{r} (Meta {_n(bloco[0], 0)} x {_n(d_r[0], 0)}, Real {bloco[1]} x {d_r[1]})")
            # O resíduo tem duas parcelas: as rotas que as duas têm (que precisam bater exatamente) e as rotas
            # que a chave tem como `null` — sem LINHA de meta do item na fonte, onde a regra de sempre dos itens de
            # cobertura manda o item ficar indisponível e o Real da rota não entra (não é desta etapa: a conta de
            # antes também ficava de fora ali).
            nulas = sorted(r for r in nulos if ((direto.get("por_rota") or {}).get(r) or [0, 0, 0])[1])
            res_nulas = sum(((direto.get("por_rota") or {}).get(r) or [0, 0, 0])[1] for r in nulas)
            so_direto = sorted(r for r in (direto.get("por_rota") or {})
                               if r not in por_rota and r not in nulos
                               and ((direto.get("por_rota") or {}).get(r) or [0, 0, 0])[1])
            rel.p(f"\nResíduo do Real na BAND: **{_sinal(res_real, 0)}** · rotas que a chave e a consulta têm e "
                  f"com diferença de Meta ou Real: **{len(piores)}** (esperado 0: as duas saem da MESMA agregação)"
                  + ((" — " + "; ".join(piores[:E22_MAX_ROTAS])) if piores else "") + ".")
            if nulas or so_direto:
                rel.p(f"\nO resíduo vem das rotas fora da chave: **{len(nulas)}** com o item `null` (sem linha de "
                      f"meta na fonte, o item fica indisponível e o Real não entra) somam Real **{res_nulas}**"
                      + ((" — " + ", ".join(nulas[:E22_MAX_ROTAS])) if nulas else "")
                      + (f" · **{len(so_direto)}** fora do payload (rota que o painel não traz) — "
                         + ", ".join(so_direto[:E22_MAX_ROTAS]) if so_direto else "") + ".")
                falta = res_real + res_nulas + sum(((direto.get("por_rota") or {}).get(r) or [0, 0, 0])[1]
                                                   for r in so_direto)
                if falta:
                    rel.p(f"\n**ATENÇÃO**: {_sinal(falta, 0)} do resíduo continua sem explicação (nem rota `null`, "
                          f"nem rota fora do payload, nem diferença nas rotas comuns).")
            ev_direto = {g: v for g, v in (direto.get("ev") or {}).items() if v[0] or v[1]}
            ev_chave = {r: por_rota[r] for r in eventuais if r in por_rota and (por_rota[r][1] or por_rota[r][2])}
            rel.p("\nRotas ocultas das EV*: na chave "
                  + (", ".join(f"{r} Real {b[1]}" for r, b in sorted(ev_chave.items())) or "nenhuma com Real")
                  + " · na consulta direta "
                  + (", ".join(f"{g} Real {v[0]}" for g, v in sorted(ev_direto.items())) or "nenhuma") + ".")
        _aceite_sac_item(rel, k, por_rota, sv_rota,
                         date.fromisoformat(ref["hoje"]) if (ref or {}).get("hoje") else calmod.agora().date(),
                         pasta_sac)
    erros, avisos = validacao._caderno_itens(payload)
    rel.p(f"\nValidação (`validacao._caderno_itens`): erros {erros or 'nenhum'} · avisos {avisos or 'nenhum'}.")


def main_e22(caminho: Path, pasta: Path) -> int:
    """Acrescenta a seção E22 (arquivos) ao relatório da pasta, antes da seção 9 (se houver)."""
    payload = json.loads(caminho.read_text(encoding="utf-8")) if caminho.exists() else None
    arq_online = caminho.parent / "online.json"
    online = json.loads(arq_online.read_text(encoding="utf-8")) if arq_online.exists() else None
    arq = pasta / ARQ_E22
    ref = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else None
    rel = Relatorio()
    rel.h("E22 (arquivos). Real dos itens pelo agrupador da META (`M.REAL_ITEM_CADERNO`)")
    secao_real_itens_payload(rel, payload, online, ref)
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / "relatorio_tendencia.md"
    novo = "\n".join(rel.linhas) + "\n"
    atual = destino.read_text(encoding="utf-8") if destino.exists() else ""
    marca = "\n## 9. Tempo das consultas"
    i = atual.find(marca)
    destino.write_text(atual[:i] + novo + atual[i:] if i >= 0 else atual + novo, encoding="utf-8")
    return 0

def conferir(cons: Consulta, hoje: date, rotas_extra: list[str] | None = None,
             simulado: bool = False, pasta_sac: Path = PASTA_SAC,
             payload_base: Path | None = PAYLOAD_PUBLICADO,
             pasta_saida: Path | None = None) -> tuple[Relatorio, float]:
    """`pasta_saida` só serve à E17e: com o ARQ_E17 de uma rodada anterior do MESMO dia lá, ela compara os dois
    horários (nada mais do relatório depende dela)."""
    inicio = time.monotonic()
    rel = Relatorio()
    estado: dict = {}

    def etapa(nome, fn):
        try:
            fn()
        except Exception as erro:  # noqa: BLE001
            rel.p(f"**ERRO em {nome}:** `{type(erro).__name__}: {erro}`")
            print(traceback.format_exc(), file=sys.stderr)

    anomes_hoje = hoje.strftime("%Y%m")
    prox = (date(hoje.year, hoje.month, 28) + timedelta(days=4)).replace(day=1)

    # 0. contexto ----------------------------------------------------------------
    def contexto():
        cal, linhas_cal = fontes.carregar_calendario(cons, hoje)
        est_base: dict = {}
        clientes, gcs = fontes.carregar_clientes(cons, estatisticas=est_base)
        gc_da_rota = {c.rota: c.gc for c in clientes}
        gc_rota_painel, sv_rota_painel = rotas_do_painel(clientes)
        estado.update(clientes=clientes, est_base=est_base, gc_rota_painel=gc_rota_painel, sv_rota_painel=sv_rota_painel)
        fech = fontes.decidir_fechamento(cons, hoje, linhas_cal, gc_da_rota)
        estado.update(cal=cal, cal_ref=fech or cal, gcs=gcs, gc_da_rota=gc_da_rota, linhas_cal=linhas_cal,
                      rotas=sorted(gc_da_rota), dia_util=calmod.dia_util_hoje(linhas_cal, hoje))
        rel.p(f"Hoje: {hoje:%d/%m/%Y} ({calmod.DIAS_SEMANA[hoje.weekday()]}) · dia útil {estado['dia_util']} de "
              f"{cal.total_dias_uteis} · calendário: {'Datasphere' if calmod.do_datasphere(linhas_cal, hoje) else 'cálculo local'}")
        rel.p(f"Modo: **{'FECHAMENTO de ' + fech.mes_label if fech else 'normal'}** · mês de referência do payload "
              f"{(fech or cal).anomes} · {len(clientes)} clientes em {len(gc_da_rota)} rotas")
        rel.p(f"Status que entram no Vol Real (M.STATUS_NF_REAL): {M.STATUS_NF_REAL}")
    etapa("contexto", contexto)
    if "cal" not in estado:
        return rel, time.monotonic() - inicio
    gc_da_rota, gcs = estado["gc_da_rota"], estado["gcs"]
    anomes = estado["cal_ref"].anomes

    # 1. NF_STATUS ----------------------------------------------------------------
    rel.h(f"1. NF_STATUS_Nota_Fiscal em {anomes}")

    def status():
        vm = fontes.carregar_volume_real(cons, anomes, gcs, None)
        estado["vm"] = vm
        incluir_eventuais(estado, vm)
        if estado["eventuais"]:
            rel.p("Clientes em rotas EV* (rota oculta da gerência comercial, como o payload), Vol Real de Refrigerantes: "
                  + "; ".join(f"{gc} {_n(vm.real[r].get(K_REFRI, 0.0), 0)}"
                              for r, gc in sorted(estado["eventuais"].items(), key=lambda rg: list(M.GC_NOMES).index(rg[1])))
                  + "\n")
        todos = defaultdict(float)
        for l in cons.linhas(M.OBJ_META, [CM.NF_STATUS, CM.VOL_MES], eq(CM.ANOMES, anomes)):
            todos[limpar(l.get(CM.NF_STATUS))] += numero(l.get(CM.VOL_MES))
        nomes = sorted(set(vm.por_status) | set(todos), key=lambda s: normalizar(s))
        linhas = [[repr(s), vm.por_status.get(s, [0])[0], _n(vm.por_status.get(s, [0, 0.0])[1]), _n(todos.get(s)),
                   "sim" if M.status_nf_real(s) else "não"] for s in nomes]
        rel.p("Linhas = rota x cliente x macro de volume (agregado no servidor). Volume dos 5 macros e de todos "
              "os agrupadores do modelo.")
        rel.tabela(["status (como veio)", "linhas", "FX_VOL_PADRAO_FAT (5 macros)", "FX_VOL_PADRAO_FAT (tudo)",
                    "entra no Vol Real"], linhas)
        if not vm.real:
            rel.p("\n**Nenhum status bateu com M.STATUS_NF_REAL: ajuste a grafia em gerador/mapeamento.py.**")
    etapa("NF_STATUS", status)

    def por_dia():
        lin = cons.linhas(M.OBJ_META, [CM.DATA, CM.VOL_MES],
                          e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, list(M.AGRUPADORES_VOLUME.values()))))
        estado["datas_brutas"] = [l.get(CM.DATA) for l in lin]
        fora = [(l.get(CM.DATA), numero(l.get(CM.VOL_MES))) for l in lin
                if (d := data(l.get(CM.DATA))) is None or d.strftime("%Y%m") != anomes]
        rel.p(f"\nDATA_MOVIMENTO em {anomes}: {len(lin)} datas distintas; tipo no $metadata: "
              f"`{cons.tipo(M.OBJ_META, CM.DATA) if hasattr(cons, 'tipo') else '?'}`; exemplo: "
              f"`{estado['datas_brutas'][0] if lin else '—'}`. Datas fora do mês (ou ilegíveis): "
              + (", ".join(f"{d!r} ({_n(v)})" for d, v in fora[:10]) or "nenhuma"))
    etapa("datas", por_dia)

    # 2. META_RECUPERAVEL_ROTA -----------------------------------------------------
    rel.h("2. META_RECUPERAVEL_ROTA (meta do dia)")
    amostra = list(ROTAS_FIXAS) + list(rotas_extra or [])
    for gc in ("AP", "IT", "MO"):
        primeira = next((r for r in estado["rotas"] if gc_da_rota[r] == gc), None)
        if primeira:
            amostra.append(primeira)
    amostra = [r for r in dict.fromkeys(amostra)]

    def recuperavel():
        existe = CM.META_RECUPERAVEL in set(cons.colunas(M.OBJ_META))
        rel.p(f"`{CM.META_RECUPERAVEL}` no $metadata de {M.OBJ_META}: **{'sim' if existe else 'NÃO'}**")
        if not existe:
            return
        # (a) como o gerador: DATA_MOVIMENTO = hoje no $filter, agrupado por rota x macro
        dia = fontes.carregar_meta_dia(cons, anomes_hoje, gcs, None, hoje)
        if dia is None:
            rel.p("**(a) falhou também por gerência: o gerador publica metaDia = null.**")
            return
        estado["meta_dia"] = dia
        por_gc = defaultdict(lambda: defaultdict(float))
        for r, ks in dia.items():
            gc = _gc_painel(gc_da_rota, r)
            if gc:
                for k, v in ks.items():
                    por_gc[gc][k] += v
        rel.p(f"(a) soma por gerência, {fontes.filtro_hoje(cons, hoje)}, pela rota da meta (rotas do painel):")
        rel.tabela(["gerência"] + [M.LABELS[k] for k in VOL] + ["total"],
                   [[g] + [_n(por_gc[g].get(k, 0.0)) for k in VOL] + [_n(sum(por_gc[g].values()))]
                    for g in M.GC_ATIVAS if g in por_gc])
        # (b) e (c): a mesma medida por rota x cliente, para ver se o valor da rota se repete em cada cliente
        sel = [CM.META_ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.META_RECUPERAVEL]   # pela rota da meta, como o gerador
        filtro = e(eq(CM.ANOMES, anomes_hoje), ou(CM.AGRUPADOR, list(M.AGRUPADORES_VOLUME.values())),
                   fontes.filtro_hoje(cons, hoje), ou(CM.META_ROTA, [r for r in amostra if r in gc_da_rota]))
        lin = [l for ls in cons.em_paralelo(fontes._por_gerencia(M.OBJ_META, sel, filtro, gcs, None)).values()
               for l in ls]
        soma, maximo, n = defaultdict(float), defaultdict(float), defaultdict(int)
        for l in lin:
            r, k, v = fontes._rota(l.get(CM.META_ROTA)), M.indicador_volume(l.get(CM.AGRUPADOR)), numero(l.get(CM.META_RECUPERAVEL))
            if r and k:
                soma[(r, k)] += v
                maximo[(r, k)] = max(maximo[(r, k)], v)
                n[(r, k)] += v > 0
        linhas = []
        for r in amostra:
            if r not in gc_da_rota:
                continue
            for k in VOL:
                a = dia.get(r, {}).get(k, 0.0)
                rep = n[(r, k)] > 1 and a > 0 and abs(maximo[(r, k)] - a) <= 0.005 * a
                linhas.append([f"rota {r}", M.LABELS[k], _n(a), _n(soma[(r, k)]), _n(maximo[(r, k)]), n[(r, k)],
                               "**sim**" if rep else "não"])
        rel.p("\n(a) por rota da meta (o gerador usa esta) x (b) soma por rota da meta x cliente x (c) máximo por rota "
              "da meta x cliente e nº de clientes com valor > 0. 'Repetido' = o máximo de um cliente já é o valor da rota.")
        rel.tabela(["rota", "macro", "(a) por rota", "(b) soma rota x cliente", "(c) máx. por cliente",
                    "clientes > 0", "repetido?"], linhas)
    etapa("META_RECUPERAVEL_ROTA", recuperavel)

    # 3. comparação ----------------------------------------------------------------
    rel.h(f"3. Volume: painel atual x critério do SAC ({anomes})")

    def comparacao():
        vm = estado.get("vm") or fontes.carregar_volume_real(cons, anomes, gcs, None)
        # curva do gerador (rota da meta, se existir) e, para comparação, a soma pela rota do cliente
        curva_mes, curva_rest, fonte = fontes.carregar_curva_neg(cons, anomes, gcs, None, hoje)
        neg_mes, neg_rest = fontes.carregar_meta_neg(cons, anomes, gcs, None, hoje)
        _, metas_vol = fontes.carregar_metas(cons, anomes, None)
        sel_dia = [CM.META_ROTA, CM.META_AGRUPADOR, CM.META_DIA]
        antiga = defaultdict(lambda: defaultdict(float))
        for l in cons.linhas(M.OBJ_META, sel_dia, e(eq(CM.META_ANOMES, anomes),
                                                     ou(CM.META_AGRUPADOR, list(M.AGRUPADORES_VOLUME.values())))):
            r, k = fontes._rota(l.get(CM.META_ROTA)), M.indicador_volume(l.get(CM.META_AGRUPADOR))
            if r and k:
                antiga[r][k] += numero(l.get(CM.META_DIA))
        nova = estado.get("meta_dia") if anomes == anomes_hoje else None
        cal = estado["cal"]
        restantes = cal.total_dias_uteis - cal.dia_ontem
        # meta e Neg Restante de cada rota pela regra do gerador (modelo.meta_e_restante)
        calc = {}
        for r in estado["rotas"]:
            for k in VOL:
                calc[(r, k)] = modelo.meta_e_restante(metas_vol.get(r, {}).get(k), curva_mes.get(r, {}).get(k),
                                                      (curva_rest or {}).get(r, {}).get(k, 0.0), restantes,
                                                      cal.total_dias_uteis, direto=fonte == fontes.ROTA_META)
        estado.update(calc=calc, vm=vm, metas_vol=metas_vol, neg_a=(neg_mes, neg_rest), fonte_neg=fonte,
                      curva=(curva_mes, curva_rest))

        def valores(rotas: list[str], k: str) -> list:
            def s(d):
                return sum(d.get(r, {}).get(k, 0.0) for r in rotas)
            real_ant, real, nm, nr = s(vm.todos_status), s(vm.real), s(neg_mes), s(neg_rest)
            cm, cr = s(curva_mes), s(curva_rest or {})
            mvol, mdia_ant = s(metas_vol), s(antiga)
            meta = sum(calc[(r, k)][0] or 0.0 for r in rotas)
            rest = sum(calc[(r, k)][1] or 0.0 for r in rotas)
            tend, tend_neg = real + rest, real + nr
            linear = real_ant / cal.dia_ontem * cal.total_dias_uteis if cal.dia_ontem else real_ant
            return [_n(real_ant), _n(real), _n(meta), None if not cm else f"{cr / cm:.4f}".replace(".", ","),
                    _n(rest), _n(tend), _pct2(tend, meta), _n(nm), _n(nr), _n(tend_neg), _pct2(tend_neg, nm),
                    _n(mvol), _n(linear), _n(mdia_ant), None if nova is None else _n(s(nova))]

        cab = ["", "macro", "Real atual", "Vol Real", "Meta (META_VOLUME)", "fração restante", "Neg Rest. novo",
               "Tend. nova", "% novo", "META_NEG (rota cliente)", "Neg Rest. (NEG)", "Tend. (NEG)", "% (NEG)",
               "META_VOLUME bruta", "Tend. linear antiga", "META_DIA antiga", "Meta do dia"]
        linhas = []
        for gc in M.GC_ATIVAS:
            rotas = [r for r in estado["rotas"] if gc_da_rota[r] == gc]
            if rotas:
                linhas += [[f"**{gc}**", M.LABELS[k]] + valores(rotas, k) for k in VOL]
        for r in amostra:
            if r in gc_da_rota:
                linhas += [[f"rota {r} ({gc_da_rota[r]})", M.LABELS[k]] + valores([r], k) for k in VOL]
            else:
                linhas.append([f"rota {r}", "não está na base de clientes"] + [None] * (len(cab) - 2))
        rel.p("Real atual = FX_VOL_PADRAO_FAT do mês com todos os status (painel antigo). Vol Real = só os status do SAC. "
              f"**Novo** (o gerador publica; curva da META_NEG pela **{'rota da meta' if fonte == fontes.ROTA_META else 'rota do cliente'}**): "
              "Meta = META_VOLUME da rota; fração restante = META_NEG de hoje ao fim do mês / META_NEG do mês; "
              "Neg Rest. novo = restante direto (rota da meta, mês a até 1% da META_VOLUME) ou Meta x fração "
              "(casos-limite: modelo.meta_e_restante); Tendência = "
              "Vol Real + Neg Rest.; % sobre a Meta. **Versão anterior** (soma de META_NEG dos clientes) ao lado. "
              f"Linear antiga = Real atual / {cal.dia_ontem} x {cal.total_dias_uteis}. "
              "Gerência = soma das rotas do painel (Neutraliza incluída).")
        rel.tabela(cab, linhas)
    etapa("comparação", comparacao)

    # 3b. rota do cliente x rota da meta ---------------------------------------------------
    rel.h("3b. Curva da META_NEG: rota do cliente x rota da meta (Refrigerantes e Água Mineral)")

    def rota_cliente_x_meta():
        neg_a_mes, neg_a_rest = estado["neg_a"]
        metas_vol, calc, vm = estado["metas_vol"], estado["calc"], estado["vm"]
        try:
            neg_b_mes, neg_b_rest = fontes.carregar_meta_neg(cons, anomes, gcs, None, hoje, col_rota=CM.META_ROTA)
            if not any(v for ks in neg_b_mes.values() for v in ks.values()):
                rel.p(f"META_NEG por `{CM.META_ROTA}` veio sem rota: a medida não aceita essa dimensão.")
                neg_b_mes = neg_b_rest = None
        except Exception as erro:  # noqa: BLE001
            rel.p(f"META_NEG por `{CM.META_ROTA}` falhou: `{erro}`")
            neg_b_mes = neg_b_rest = None
        cal = estado["cal"]
        restantes = cal.total_dias_uteis - cal.dia_ontem

        def linha(rot: str, rotas: list[str], k: str) -> list:
            def s(d):
                return sum((d or {}).get(r, {}).get(k, 0.0) for r in rotas)
            mv, real = s(metas_vol), s(vm.real)
            esc_a = esc_b = 0.0
            for r in rotas:
                m_r = metas_vol.get(r, {}).get(k)
                esc_a += modelo.meta_e_restante(m_r, neg_a_mes.get(r, {}).get(k), neg_a_rest.get(r, {}).get(k, 0.0),
                                                restantes, cal.total_dias_uteis)[1] or 0.0
                if neg_b_mes is not None:
                    esc_b += modelo.meta_e_restante(m_r, neg_b_mes.get(r, {}).get(k), neg_b_rest.get(r, {}).get(k, 0.0),
                                                    restantes, cal.total_dias_uteis)[1] or 0.0
            ger = sum((calc.get((r, k)) or (0, 0, 0))[1] or 0.0 for r in rotas)
            tb = None if neg_b_mes is None else real + s(neg_b_rest)
            tbe = None if neg_b_mes is None else real + esc_b
            return [rot, M.LABELS[k], _n(s(neg_a_mes)), _n(s(neg_a_rest)),
                    None if neg_b_mes is None else _n(s(neg_b_mes)), None if neg_b_mes is None else _n(s(neg_b_rest)),
                    _n(mv), _n(real), _n(real + esc_a), _pct2(real + esc_a, mv), _n(tb), _pct2(tb, mv),
                    _n(tbe), _pct2(tbe, mv), _n(real + ger), _pct2(real + ger, mv)]

        linhas = []
        for k in ("VOL REFRIGERANTES", "VOL AGUA MINERAL"):
            for gc in M.GC_ATIVAS:
                rotas = [r for r in estado["rotas"] if gc_da_rota[r] == gc]
                if rotas:
                    linhas.append(linha(f"**{gc}**", rotas, k))
            for r in AMOSTRA_ROTA_META:
                linhas.append(linha(f"rota {r}", [r], k) if r in gc_da_rota else
                              [f"rota {r}", M.LABELS[k], "fora da base de clientes"] + [None] * 13)
        rel.p("(a) META_NEG agrupada pela rota atual do cliente (CD_ROTA_Clien); (b) pela rota da meta "
              "(CD_ROTA_Chave_Meta_SAP); (c) META_VOLUME. Tendências: atual = Real + Meta x fração de (a); "
              "(b) direto = Real + restante de (b); (b) escalonado = Real + Meta x fração de (b); gerador = regra "
              "publicada (b direto até 1% de diferença, senão escalonado). % sobre a META_VOLUME.")
        rel.tabela(["", "macro", "(a) mês", "(a) restante", "(b) mês", "(b) restante", "(c) META_VOLUME", "Real",
                    "Tend. atual", "%", "Tend. (b) direto", "%", "Tend. (b) escalonado", "%", "Tend. gerador", "%"],
                   linhas)

        # clientes cuja rota atual difere da rota da meta (sem códigos: só contagens e volume)
        sel = [CM.ROTA, CM.META_ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.META_NEG]
        lin = cons.linhas(M.OBJ_META, sel, e(eq(CM.ANOMES, anomes),
                                             ou(CM.AGRUPADOR, [M.AGRUPADORES_VOLUME["VOL REFRIGERANTES"],
                                                               M.AGRUPADORES_VOLUME["VOL AGUA MINERAL"]])))
        grupos = defaultdict(lambda: [set(), 0.0])
        for l in lin:
            rc, rm = fontes._rota(l.get(CM.ROTA)), fontes._rota(l.get(CM.META_ROTA))
            k, v = M.indicador_volume(l.get(CM.AGRUPADOR)), numero(l.get(CM.META_NEG))
            if not k or not v:
                continue
            if not rm:
                tipo, gc = "sem rota da meta", gc_da_rota.get(rc, "fora do painel")
            elif rm not in gc_da_rota:
                continue
            elif rc not in gc_da_rota:
                tipo, gc = "rota do cliente fora do painel", gc_da_rota[rm]
            elif rc != rm:
                tipo, gc = "rota do cliente diferente (transferido)", gc_da_rota[rm]
            else:
                continue
            g = grupos[(gc, M.LABELS[k], tipo)]
            g[0].add(inteiro(l.get(CM.CLIENTE)))
            g[1] += v
        rel.p("\nLinhas de META_NEG cuja rota do cliente difere da rota da meta (rota da meta no painel), por "
              "gerência da rota da meta:")
        rel.tabela(["gerência", "macro", "situação", "clientes", "META_NEG do mês"],
                   [[gc, mac, t, len(g[0]), _n(g[1])] for (gc, mac, t), g in sorted(grupos.items())]
                   or [["—", "—", "nenhuma", 0, None]])
    etapa("rota do cliente x rota da meta", rota_cliente_x_meta)

    # 4. aceite contra a tela do SAC (CSV do dia) -------------------------------------------
    rel.h(f"4. Aceite contra a tela do SAC (Refrigerantes, {hoje:%d/%m/%Y})")

    def aceite():
        caminho = arquivo_sac(hoje, pasta_sac)
        if not caminho.exists():
            rel.p(f"sem tela do SAC para esta data (para conferir, salve `conferencia/sac/{caminho.name}`: "
                  "ver o README).")
            return
        comentario, sac = ler_tela_sac(caminho)
        estado["sac"] = (caminho.name, comentario, sac)
        calc, vm, gc_rota = estado["calc"], estado["vm"], estado["gc_rota_painel"]
        dia = estado.get("meta_dia") if anomes == anomes_hoje else None
        api = {}
        for gc in sac:
            rotas = [r for r in estado["rotas"] if gc_rota.get(r) == gc]
            if rotas:
                real = sum(vm.real.get(r, {}).get(K_REFRI, 0.0) for r in rotas)
                meta = sum(calc[(r, K_REFRI)][0] or 0.0 for r in rotas)
                api[gc] = (real, meta, real + sum(calc[(r, K_REFRI)][1] or 0.0 for r in rotas),
                           None if dia is None else sum(dia.get(r, {}).get(K_REFRI, 0.0) for r in rotas))
        rel.p(f"Tela do SAC: `{caminho.name}`" + (f" ({comentario})" if comentario else "") + ". API = as mesmas "
              "funções do gerador (o que o payload publica); gerência = a da rota no painel.")
        if simulado:
            rel.p("Data simulada (--hoje): a API traz os dados de agora no Datasphere; diferença no Real é esperada.")
        rel.p("Tolerância: Real ±0,1%; Meta exata (inteiros arredondados); Tendência ±0,2%; % ±0,1 p.p.; "
              "Meta do dia ±1%. Célula sem valor no CSV não é comparada. Diferenças por rota: seção E7.")
        linhas, ok_total = comparar_sac(api, sac)
        rel.tabela(CAB_SAC, linhas)
        rel.p(f"\nResultado: **{'OK' if ok_total else 'DIVERGE'}**")
    etapa("aceite", aceite)

    # 5. curva da meta da rota ------------------------------------------------------------
    rel.h("5. Investigação: META_VOLUME por DATA_MOVIMENTO (curva diária da meta da rota?)")

    def curva_rota():
        sel = [CM.META_ROTA, CM.META_AGRUPADOR, CM.DATA, CM.META_VOLUME]
        lin = cons.linhas(M.OBJ_META, sel, e(eq(CM.META_ANOMES, anomes),
                                             ou(CM.META_AGRUPADOR, list(M.AGRUPADORES_VOLUME.values()))))
        _, metas_vol = fontes.carregar_metas(cons, anomes, None)
        por = defaultdict(list)
        for l in lin:
            r, k = fontes._rota(l.get(CM.META_ROTA)), M.indicador_volume(l.get(CM.META_AGRUPADOR))
            if r and k:
                por[(r, k)].append((data(l.get(CM.DATA)), numero(l.get(CM.META_VOLUME))))
        tipos = defaultdict(int)
        curva = {}
        for (r, k), vals in por.items():
            meta = metas_vol.get(r, {}).get(k, 0.0)
            datas = [d for d, _ in vals if d]
            soma, maior = sum(v for _, v in vals), max((v for _, v in vals), default=0.0)
            if len(datas) <= 1:
                t = "sem data (um valor só)"
            elif meta and abs(soma - meta) <= 0.01 * meta:
                t = "distribuída por dia (soma = meta)"
                curva[(r, k)] = sum(v for d, v in vals if d and d >= hoje)
            elif meta and abs(maior - meta) <= 0.01 * meta:
                t = "repetida em cada dia (= meta)"
            else:
                t = "outra"
            tipos[t] += 1
        rel.p(f"{len(lin)} linhas (rota x macro x dia). Classificação por rota x macro: "
              + (", ".join(f"{t}: {n}" for t, n in sorted(tipos.items())) or "nenhuma linha"))
        if not curva:
            rel.p("Sem curva diária utilizável na META_VOLUME: o Neg Restante segue escalonado pela curva da META_NEG.")
            return
        calc = estado.get("calc", {})
        linhas = []
        grupos = [(f"**{gc}**", [r for r in estado["rotas"] if gc_da_rota[r] == gc]) for gc in M.GC_ATIVAS]
        grupos += [(f"rota {r}", [r]) for r in amostra if r in gc_da_rota]
        for rot, rotas in grupos:
            for k in VOL:
                if not any((r, k) in curva for r in rotas):
                    continue
                esc = sum((calc.get((r, k)) or (0, 0, 0))[1] or 0.0 for r in rotas)
                linhas.append([rot, M.LABELS[k], _n(esc), _n(sum(curva.get((r, k), 0.0) for r in rotas))])
        rel.tabela(["", "macro", "Neg Restante escalonado (gerador)", "Neg Restante pela curva da META_VOLUME"], linhas)
    etapa("curva da meta da rota", curva_rota)

    # 6. sobreposição online x faturado de hoje -------------------------------------
    rel.h(f"6. Sobreposição online x faturado em {hoje:%d/%m/%Y}")

    def sobreposicao():
        online = Online(atualizado_em=datetime.combine(hoje, datetime.min.time()))
        fontes.carregar_vendas(cons, anomes_hoje, gcs, None, online, so_pedidos_hoje=True)
        sel = [CM.ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.NF_STATUS, CM.VOL_MES]
        filtro = e(eq(CM.ANOMES, anomes_hoje), ou(CM.AGRUPADOR, list(M.AGRUPADORES_VOLUME.values())),
                   fontes.filtro_hoje(cons, hoje))
        nf = [l for ls in cons.em_paralelo(fontes._por_gerencia(M.OBJ_META, sel, filtro, gcs, None)).values()
              for l in ls]
        rel.p(f"Filtro usado: `{fontes.filtro_hoje(cons, hoje)}` · {len(nf)} linhas de NF hoje "
              "(rota x cliente x macro x status)")
        on = online.volume_cliente
        # (gc, macro, status) -> [clientes em ambos, vol online desses, vol NF desses]
        ambos = defaultdict(lambda: [0, 0.0, 0.0])
        n_nf = defaultdict(set)
        for l in nf:
            r, k = fontes._rota(l.get(CM.ROTA)), M.indicador_volume(l.get(CM.AGRUPADOR))
            pv = inteiro(l.get(CM.CLIENTE))
            gc, vol = _gc_painel(gc_da_rota, r), numero(l.get(CM.VOL_MES))
            if not gc or not k or pv is None or not vol:
                continue
            st = limpar(l.get(CM.NF_STATUS))
            n_nf[(gc, k)].add(pv)
            v_on = on.get(r, {}).get(pv, {}).get(k, 0.0)
            if v_on:
                a = ambos[(gc, k, st)]
                a[0] += 1
                a[1] += v_on
                a[2] += vol
        n_on = defaultdict(int)
        for r, por_pv in on.items():
            gc = _gc_painel(gc_da_rota, r)
            for ks in por_pv.values():
                for k, v in ks.items():
                    if gc and v:
                        n_on[(gc, k)] += 1
        linhas = []
        for gc in M.GC_ATIVAS:
            for k in VOL:
                sts = sorted({s for g, kk, s in ambos if g == gc and kk == k})
                base = [gc, M.LABELS[k], n_on.get((gc, k), 0), len(n_nf.get((gc, k), ()))]
                if not sts:
                    if base[2] or base[3]:
                        linhas.append(base + ["—", 0, None, None])
                    continue
                for s in sts:
                    a = ambos[(gc, k, s)]
                    linhas.append(base + [repr(s), a[0], _n(a[1]), _n(a[2])])
        rel.p("Clientes com volume no WF Online de hoje ('Inc. e Exp.') e também em NF com DATA_MOVIMENTO = hoje. "
              "Se houver muitos, somar o online ao Real da barra por cliente conta o mesmo pedido duas vezes.")
        rel.tabela(["gerência", "macro", "clientes online", "clientes NF hoje", "status NF", "clientes em ambos",
                    "vol online desses", "vol NF desses"], linhas)
    etapa("sobreposição", sobreposicao)

    # 7. metas por gerência ------------------------------------------------------------
    rel.h("7. Metas por gerência (critério de virada do fechamento)")

    def metas_gc():
        gerencias = fontes.gerencias_origem(gc_da_rota)
        for ref in (hoje, prox):
            am = ref.strftime("%Y%m")
            por_gc = fontes.metas_por_gerencia(cons, am, gc_da_rota)
            rel.p(f"\nANOMES {am}: virada liberada = **{'sim' if fontes.todas_com_meta(por_gc, gerencias) else 'não'}**")
            rel.tabela(["gerência", "META_VOLUME", "META_COBERTURA", "ok"],
                       [[g, _n(por_gc.get(g, (0, 0))[0]), _n(por_gc.get(g, (0, 0))[1], 0),
                         "sim" if fontes.todas_com_meta(por_gc, [g]) else "não"] for g in gerencias])
    etapa("metas por gerência", metas_gc)

    # 8. comodato ------------------------------------------------------------------------
    rel.h("8. Comodato: colunas que podem indicar o giro do mês anterior")

    def comodato():
        cols = [c for c in cons.colunas(M.OBJ_COMODATO) if COLUNAS_GIRO.search(c) and not COLUNAS_PROIBIDAS.search(c)]
        rel.p(f"{len(cols)} colunas com GIRO, MES ou ANT no nome (sem as que identificam cliente/equipamento).")
        for c in cols:
            try:
                lin = cons.linhas(M.OBJ_COMODATO, [c, CO.MEDIDA_AUX], M.FILTRO_COMODATO, top=5000)
            except Exception as erro:  # noqa: BLE001
                rel.p(f"- `{c}`: erro `{erro}`")
                continue
            # privacidade: só o nome da coluna e contagens (nunca os valores)
            distintos = {limpar(l.get(c)) for l in lin}
            rel.p(f"- `{c}`: {len(distintos)} valores distintos em {len(lin)} linhas"
                  + (" (limite de 5000 linhas atingido)" if len(lin) >= 5000 else ""))
    etapa("comodato", comodato)

    # E1-E5. 16 gerências, At, agrupadores novos, GDM, Neutraliza (só contagens e códigos de SV/rota) ----
    rel.h("E1. Gerências nos 3 modelos")

    def gerencias():
        CB = M.ColBase
        modelos = [(M.OBJ_BASE_CLIENTE, CB.GC, CB.QUANTIDADE, M.FILTRO_BASE_CLIENTE),
                   (M.OBJ_META, CM.GC, CM.VOL_MES, eq(CM.ANOMES, anomes)),
                   (M.OBJ_COMODATO, CO.GC, CO.MEDIDA_AUX, M.FILTRO_COMODATO)]
        linhas = []
        for obj, col, med, filtro in modelos:
            try:
                vals = {limpar(l.get(col)) for l in cons.linhas(obj, [col, med], filtro)}
            except Exception as erro:  # noqa: BLE001
                linhas.append([obj, f"erro: {erro}", None, None])
                continue
            for v in sorted(vals):
                cod = M.codigo_gc(v)
                linhas.append([obj, repr(v), ", ".join(M.GC_SIGLAS_ORIGEM.get(cod, [])) or "**não mapeada**",
                               "sim" if v in M.GC_ORIGEM else "não"])
        rel.tabela(["modelo", "gerência (como veio)", "siglas no painel", "em M.GC_ORIGEM"], linhas)
        por = defaultdict(lambda: [set(), set(), 0])
        for c in estado["clientes"]:
            por[c.gc][0].add(c.sv)
            por[c.gc][1].add(c.rota)
            por[c.gc][2] += 1
        rel.p("\nNo painel (base de clientes já filtrada), por sigla:")
        rel.tabela(["sigla", "nome", "supervisões", "rotas", "clientes"],
                   [[g, M.GC_NOMES.get(g, "**fora de M.GC_NOMES**"),
                     len(por[g][0]), len(por[g][1]), por[g][2]] for g in M.GC_ATIVAS + sorted(set(por) - set(M.GC_ATIVAS))])
        est = estado["est_base"]
        rel.p("\nLinhas ignoradas da base de clientes, por gerência e motivo:")
        rel.tabela(["gerência", "motivo", "linhas"],
                   [[o, m, n] for o, ms in sorted(est.get("ignoradas", {}).items()) for m, n in sorted(ms.items())]
                   or [["—", "nenhuma", 0]])
        rel.p("\nSupervisores com prefixo fora das siglas da gerência (entram pelo prefixo): "
              + ("; ".join(f"{o}: {', '.join(v)}" for o, v in sorted(est.get("fora_padrao", {}).items())) or "nenhum"))
    etapa("E1 gerências", gerencias)

    rel.h("E2. Gc. At: supervisões e rotas por tipo")

    def atacados():
        CB = M.ColBase
        sel_at = [CB.ROTA, CB.SUPERVISOR, CB.NOME_SUPERVISOR, CB.QUANTIDADE]
        lin = cons.linhas(M.OBJ_BASE_CLIENTE, sel_at, e(M.FILTRO_BASE_CLIENTE, eq(CB.GC, "Gc. At")))
        grupos = defaultdict(float)
        for l in lin:
            r, sv = fontes._rota(l.get(CB.ROTA)), M.codigo_sv(l.get(CB.SUPERVISOR))
            # o nome do supervisor só classifica ("sem vendedor"); nunca vai para o relatório
            tipo = ("rota eventual (EV*)" if not M.rota_do_painel(r) else "balcão (SV.BL.*)"
                    if sv.startswith(M.SV_IGNORAR_PREFIXOS) else "fora do padrão" if not M.sv_do_painel(sv)
                    else "Neutraliza" if r in M.NEUTRALIZA_ROTAS else "virtual" if r in M.VIRTUAIS_ROTAS
                    else "sem vendedor" if "SEM VENDEDOR" in normalizar(l.get(CB.NOME_SUPERVISOR)) else "normal")
            grupos[(tipo, sv, r)] += numero(l.get(CB.QUANTIDADE))
        rel.p("Na At nenhuma supervisão é oculta; as listas por rota (Neutraliza e virtuais) valem; EV*, SV.BL.* e "
              "supervisor fora do padrão continuam fora (filtros globais).")
        rel.tabela(["tipo", "supervisão", "rota", "clientes"],
                   [[t, sv, r, int(n)] for (t, sv, r), n in sorted(grupos.items())] or [["—", "—", "—", 0]])
    etapa("E2 Gc. At", atacados)

    rel.h("E3. Agrupadores novos (FRUT, SUCO, ADES, POWER)")

    def agrupadores():
        lin = cons.linhas(M.OBJ_META, [CM.AGRUPADOR, CM.VOL_MES], eq(CM.ANOMES, anomes))
        alvo = re.compile(r"FRUT|SUCO|ADES|POWER")
        vals = defaultdict(float)
        for l in lin:
            if alvo.search(normalizar(l.get(CM.AGRUPADOR))):
                vals[limpar(l.get(CM.AGRUPADOR))] += numero(l.get(CM.VOL_MES))
        rel.tabela(["agrupador (como veio)", "FX_VOL_PADRAO_FAT no mês"], [[repr(v), _n(t)] for v, t in sorted(vals.items())]
                   or [["nenhum", None]])
        achados = {normalizar(v) for v in vals}
        esperados = list(M.AGRUPADORES_VOLUME_EXTRA.values()) + [a for a in M.AGRUPADORES_GDM if a not in
                                                                  M.AGRUPADORES_VOLUME.values()]
        rel.p("\nConfere a grafia em mapeamento.py: " + "; ".join(
            f"`{a}` {'encontrado' if normalizar(a) in achados else '**NÃO encontrado**'}" for a in esperados))
    etapa("E3 agrupadores", agrupadores)

    k_extra = M.INDICADORES_VOLUME_EXTRA[0]
    rel.h(f"E3b. {M.VOLUME_EXTRA[k_extra]['label']} na {', '.join(M.VOLUME_EXTRA[k_extra]['gcs'])}: meta e real por rota")

    def del_valle():
        k, ag = k_extra, M.AGRUPADORES_VOLUME_EXTRA[k_extra]
        vm = estado.get("vm") or fontes.carregar_volume_real(cons, anomes, gcs, None)
        metas_vol = estado.get("metas_vol") or fontes.carregar_metas(cons, anomes, None)[1]
        if "curva" in estado:
            (neg_mes, neg_rest), fonte = estado["curva"], estado["fonte_neg"]
        else:
            neg_mes, neg_rest, fonte = fontes.carregar_curva_neg(cons, anomes, gcs, None, hoje)
        direto = fonte == fontes.ROTA_META
        cal = estado["cal"]
        restantes = cal.total_dias_uteis - cal.dia_ontem
        linhas, metas, reais = [], [], []
        for gc in M.VOLUME_EXTRA[k]["gcs"]:
            for r in [r for r in estado["rotas"] if gc_da_rota[r] == gc]:
                mv, nm = metas_vol.get(r, {}).get(k), neg_mes.get(r, {}).get(k)
                meta = modelo.meta_e_restante(mv, nm, (neg_rest or {}).get(r, {}).get(k, 0.0), restantes,
                                              cal.total_dias_uteis, direto=direto)[0]
                real = vm.real.get(r, {}).get(k)
                metas.append(meta)
                reais.append(real or 0.0)
                tipo = ("Neutraliza" if r in M.NEUTRALIZA_ROTAS else "virtual" if r in M.VIRTUAIS_ROTAS else "normal")
                linhas.append([r, gc, tipo, _n(mv), _n(nm), _n(meta), _n(real), _pct(real, meta)])
        meta_tot = sum(m for m in metas if m is not None)
        linhas.append(["**total**", "", "", None, None, _n(meta_tot), _n(sum(reais)), _pct(sum(reais), meta_tot)])
        rel.p(f"Agrupador `{ag}` (M.AGRUPADORES_VOLUME_EXTRA). META_VOLUME pela rota da meta; META_NEG do mês pela "
              "rota da meta (a curva do gerador); Meta = a do gerador (META_VOLUME; sem ela, a META_NEG); Vol Real com "
              "os status do SAC.")
        rel.tabela(["rota", "gerência", "tipo", "META_VOLUME", "META_NEG do mês", "Meta (gerador)", "Vol Real", "% real"],
                   linhas)
        if any(m is not None for m in metas):
            rel.p(f"\nCard de {M.VOLUME_EXTRA[k]['label']}: **aparece** (rotas com meta: "
                  f"{sum(m is not None for m in metas)} de {len(metas)}).")
        else:
            rel.p(f"\n**Sem meta de `{ag}`: o card não aparece** (o gerar.py avisa no log).")
    etapa("E3b Del Valle Frut", del_valle)

    rel.h("E4. Desempenho GDM: amostra de 20 clientes com geladeira Total Ko (sem identificação)")

    def gdm():
        vz, atv, vz_meta, por_cli = fontes.carregar_comodato(cons, anomes, None, gc_da_rota)
        vm = estado.get("vm") or fontes.carregar_volume_real(cons, anomes, gcs, None)
        # VL_PADRAO por cliente (mesma consulta do comodato, já em memória)
        sel_co = fontes._colunas(cons, M.OBJ_COMODATO, [CO.ROTA, CO.CLIENTE, CO.NOME, CO.DIA_VISITA, CO.VISITA_HOJE,
                                                        CO.EQUIPAMENTO, CO.GIRO, CO.META_EQPTO, CO.VOLUME])
        vl, giros, vistos = defaultdict(list), defaultdict(int), set()
        for l in cons.linhas(M.OBJ_COMODATO, sel_co, e(M.FILTRO_COMODATO, ou(CO.GC, M.GC_ORIGEM))):
            r, pv, eq_ = fontes._rota(l.get(CO.ROTA)), inteiro(l.get(CO.CLIENTE)), limpar(l.get(CO.EQUIPAMENTO))
            if not r or pv is None or (r, eq_) in vistos:
                continue
            vistos.add((r, eq_))
            vl[(r, pv)].append(numero(l.get(CO.VOLUME)))
            giros[limpar(l.get(CO.GIRO))] += 1
        amostra = sorted(k_ for k_ in por_cli if k_[0] in gc_da_rota)[:20]
        linhas = []
        for i, (r, pv) in enumerate(amostra, 1):
            meta, n, sits = por_cli[(r, pv)]
            real = vm.real_gdm_cliente.get(r, {}).get(pv, 0.0)
            vls = vl.get((r, pv), [0.0])
            linhas.append([f"cliente {i}", gc_da_rota[r], n, fontes.situacao_cliente(sits) or "desconhecida", _n(meta),
                           _n(sum(vls)), _n(max(vls)), _n(real), _pct(real, meta)])
        rel.p("Faturado GDM = Vol Real (status do SAC) em Refrigerantes, Água Mineral, Sucos, Ades e Powerade. "
              "Compare as unidades: GDM x VL_PADRAO x META_EQPTO.")
        rel.tabela(["", "gerência", "geladeiras", "situação", "META_EQPTO", "VL_PADRAO (soma)", "VL_PADRAO (máx.)",
                    "faturado GDM", "% GDM"], linhas or [["—"] + [None] * 8])
        # situação pelo código do mapeamento; só o texto que NÃO bateu com M.SITUACAO_GIRO aparece (para corrigir grafia)
        por_cod, sem_mapa = defaultdict(int), defaultdict(int)
        for g, n in giros.items():
            cod = M.SITUACAO_GIRO.get(normalizar(g))
            if cod:
                por_cod[cod] += n
            else:
                sem_mapa[g] += n
        rel.p("\nGeladeiras por situação (M.SITUACAO_GIRO): " + "; ".join(f"{c}: {por_cod.get(c, 0)}" for c in M.ORDEM_SITUACAO)
              + " · sem correspondência: " + ("; ".join(f"{g!r}: {n}" for g, n in sorted(sem_mapa.items())) or "nenhuma"))
        dist = defaultdict(int)
        mistos = 0
        for meta, n, sits in por_cli.values():
            dist["3 ou mais" if n >= 3 else str(n)] += 1
            mistos += len({s_ for s_ in sits if s_}) > 1
        rel.p("Geladeiras por cliente: " + "; ".join(f"{k_}: {v} clientes" for k_, v in sorted(dist.items()))
              + f" · clientes com situações diferentes entre as geladeiras: {mistos}")
    etapa("E4 GDM", gdm)

    rel.h("E5. Rotas Neutraliza e virtuais")

    def neutraliza():
        por_rota = defaultdict(lambda: [defaultdict(int), defaultdict(int), set()])   # rota -> [gc, sv, PVs]
        for c in estado["clientes"]:
            if c.rota in M.NEUTRALIZA_ROTAS or c.rota in M.VIRTUAIS_ROTAS:
                p = por_rota[c.rota]
                p[0][c.gc] += 1
                p[1][c.sv] += 1
                p[2].add(c.pv)
        vz = fontes.carregar_comodato(cons, anomes, None, gc_da_rota)[0]
        vm = estado.get("vm") or fontes.carregar_volume_real(cons, anomes, gcs, None)
        metas_vol = estado.get("metas_vol") or fontes.carregar_metas(cons, anomes, None)[1]
        k = "VOL REFRIGERANTES"
        linhas = []
        for tipo, rotas in (("Neutraliza", M.NEUTRALIZA_ROTAS), ("virtual", M.VIRTUAIS_ROTAS)):
            for r in rotas:
                if r not in por_rota:
                    linhas.append([r, tipo, None, None, 0, None, None, None, "**fora da base de clientes** (não aparece)"])
                    continue
                gc_, sv_, pvs = por_rota[r]
                # meta como o gerador (META_VOLUME da rota; sem ela, soma de META_NEG)
                meta = (estado.get("calc", {}).get((r, k)) or (metas_vol.get(r, {}).get(k),))[0]
                linhas.append([r, tipo, max(gc_, key=gc_.get), max(sv_, key=sv_.get), len(pvs), _n(meta),
                               _n(vm.real.get(r, {}).get(k)), sum(e_.vdz for e_ in (vz or {}).get(r, [])),
                               "aparece (linha Neutraliza)" if tipo == "Neutraliza" else "oculta (só no total)"])
        rel.p("Listas por rota (M.NEUTRALIZA_ROTAS, M.VIRTUAIS_ROTAS). Neutraliza: no total da gerência (Meta/Real de "
              "Volume, ICS e NN) e numa linha \"Neutraliza\" da cascata e do filtro de supervisão; fora do Resumo, do "
              "\"puxa a média\" e da Venda Zero. Virtuais: ocultas em todo o painel, só no total da gerência; fora "
              "da Venda Zero. Meta e Real de Refrigerantes do mês de referência; geladeiras zeradas que ficam fora "
              "da Venda Zero.")
        rel.tabela(["rota", "tipo", "gerência", "supervisão", "clientes", "Meta Refrigerantes", "Real Refrigerantes",
                    "geladeiras zeradas (fora da VZ)", "no painel"], linhas)
    etapa("E5 Neutraliza e virtuais", neutraliza)

    rel.h("E5b. Rota 551 (Neutraliza que não aparece no payload)")

    def rota_551(r: str = "551"):
        CB = M.ColBase
        corrente = {c.pv for c in estado["clientes"] if c.rota == r}
        # todas as versões da base (sem o filtro de corrente/ativo): só gerência, supervisão, status e datas
        sel_b = fontes._colunas(cons, M.OBJ_BASE_CLIENTE, [CB.ROTA, CB.GC, CB.SUPERVISOR, CB.STATUS, CB.QUANTIDADE],
                                ["FL_CORRENTE", "DATA_FINAL"])
        versoes = defaultdict(lambda: [0.0, ""])
        for l in cons.linhas(M.OBJ_BASE_CLIENTE, sel_b, eq(CB.ROTA, r)):
            if fontes._rota(l.get(CB.ROTA)) != r:
                continue
            v = versoes[(limpar(l.get(CB.GC)), M.codigo_sv(l.get(CB.SUPERVISOR)), limpar(l.get(CB.STATUS)),
                         limpar(l.get("FL_CORRENTE")) or "—")]
            v[0] += numero(l.get(CB.QUANTIDADE))
            v[1] = max(v[1], limpar(l.get("DATA_FINAL"))[:10])
        # Análise Meta no mês de referência: venda pela rota do cliente, metas e META_NEG pela rota da meta
        vendas = [l for l in cons.linhas(M.OBJ_META, [CM.ROTA, CM.CLIENTE, CM.VOL_MES],
                                         e(eq(CM.ANOMES, anomes), eq(CM.ROTA, r))) if fontes._rota(l.get(CM.ROTA)) == r]
        metas = [l for l in cons.linhas(M.OBJ_META, [CM.META_ROTA, CM.META_VOLUME, CM.META_COBERTURA],
                                        e(eq(CM.META_ANOMES, anomes), eq(CM.META_ROTA, r)))
                 if fontes._rota(l.get(CM.META_ROTA)) == r]
        neg = [l for l in cons.linhas(M.OBJ_META, [CM.META_ROTA, CM.META_NEG], e(eq(CM.ANOMES, anomes), eq(CM.META_ROTA, r)))
               if fontes._rota(l.get(CM.META_ROTA)) == r]
        por_cli = fontes.carregar_comodato(cons, anomes, None, gc_da_rota)[3]
        geladeiras = sum(v[1] for (rr, _), v in por_cli.items() if rr == r)
        meta_vol = sum(numero(l.get(CM.META_VOLUME)) for l in metas)
        meta_cob = sum(numero(l.get(CM.META_COBERTURA)) for l in metas)
        meta_neg = sum(numero(l.get(CM.META_NEG)) for l in neg)
        rel.tabela(["base de clientes", "valor"], [
            ["clientes correntes e ativos (o que o painel lê)", len(corrente)],
            ["versões no histórico (todas as situações)", int(sum(v[0] for v in versoes.values()))],
            [f"clientes com venda no mês ({anomes}, rota do cliente)", len({l.get(CM.CLIENTE) for l in vendas})],
            ["FX_VOL_PADRAO_FAT no mês (todos os agrupadores)", _n(sum(numero(l.get(CM.VOL_MES)) for l in vendas))],
            ["META_VOLUME da rota (soma dos agrupadores)", _n(meta_vol)],
            ["META_COBERTURA da rota (soma dos agrupadores)", _n(meta_cob, 0)],
            ["META_NEG do mês (rota da meta)", _n(meta_neg)],
            ["geladeiras Total Ko em contrato", geladeiras]])
        rel.p("\nVersões da rota na base de clientes (sem o filtro FL_CORRENTE = 'S' e Ativo):")
        rel.tabela(["gerência", "supervisão", "situação", "FL_CORRENTE", "linhas", "último DATA_FINAL"],
                   [[*k_, int(v[0]), v[1] or None] for k_, v in sorted(versoes.items(), key=lambda kv: kv[1][1])]
                   or [["—", "—", "—", "—", 0, None]])
        if corrente:
            gc_ = gc_da_rota[r]
            rel.p(f"\nResultado: a {r} tem {len(corrente)} clientes correntes na {gc_} e entra como **Neutraliza** "
                  f"na gerência {gc_}.")
        else:
            ultima = max(versoes.items(), key=lambda kv: kv[1][1], default=None)
            rel.p(f"\nResultado: a {r} **não aparece** porque não tem cliente corrente e ativo na base de clientes"
                  + (f" (última versão: {ultima[0][0]} / {ultima[0][1]}, {ultima[0][2]}, até {ultima[1][1]})" if ultima else
                     " (nenhuma versão)")
                  + ("; também não tem venda nem meta no mês" if not vendas and not (meta_vol or meta_cob or meta_neg)
                     else "; **tem venda ou meta no mês: conferir a base de clientes**")
                  + ". Fica em M.NEUTRALIZA_ROTAS: se voltar à base, entra como Neutraliza na gerência a que pertencer.")
    etapa("E5b rota 551", rota_551)

    # E7. diferenças contra a tela do SAC, por gerência e rota (só com o CSV do dia) ----------------------
    if "sac" in estado:
        rel.h("E7. Diferenças contra o SAC, por gerência (Refrigerantes)")
        etapa("E7 diferenças contra o SAC", lambda: diferencas_sac(rel, cons, estado, anomes, anomes_hoje, hoje))

    # E8. descoberta do incentivo Todos a Bordo 3.0 (cobertura de cervejas, mês atual) ---------------------------
    rel.h("E8. Descoberta do incentivo Todos a Bordo 3.0")
    etapa("E8 incentivo", lambda: descoberta_incentivo(rel, cons, estado, anomes_hoje))

    # E10. mês anterior no mesmo dia útil (descoberta da Etapa 8: calendário, consultas, custo) --------------------------
    rel.h("E10. Mês anterior no mesmo dia útil")
    etapa("E10 mês anterior", lambda: mes_anterior(rel, cons, estado, anomes, hoje, payload_base))

    # E14. pré-venda do dia e mês anterior inteiro (Caderno de Vendas: PRE_VENDA e MES_ANT_CHEIO) -----------------
    rel.h("E14. Pré-venda do último dia com faturamento e mês anterior inteiro (Caderno de Vendas)")
    etapa("E14 Caderno", lambda: caderno_conferencia(rel, cons, estado, anomes, hoje, payload_base))

    # E15. itens da planilha de segmentação (chave CADERNO_ITENS: descoberta, meta, recorte, B2B e custo) -------------
    rel.h("E15. Itens da planilha de segmentação (chave CADERNO_ITENS)")
    etapa("E15 itens da planilha", lambda: descoberta_itens(rel, cons, estado, anomes, hoje, pasta_sac))

    # E12. Neg de hoje (negHoje) pela regra do gerador, com o caso de cada rota x macro ---------------------------------
    rel.h("E12. Neg de hoje (negHoje) por gerência e macro")
    etapa("E12 Neg de hoje", lambda: neg_hoje_conferencia(rel, cons, estado, anomes, hoje))

    # E16. caderno do vendedor (chaves GERENTE_NOMES e CADERNO_CLIENTES: dados por CLIENTE da agenda de hoje) -----
    rel.h("E16. Caderno do vendedor (chave CADERNO_CLIENTES)")
    etapa("E16 caderno do vendedor", lambda: caderno_clientes_conferencia(rel, cons, estado, anomes, hoje,
                                                                          pasta_sac, payload_base))

    # E17. online por DATA_MOVIMENTO: o que o corte do último dia útil fechado tira, o Real com nota de hoje
    # e a sobreposição entre os dois (só relata) ------------------------------------------------------------
    rel.h(f"E17. Online por DATA_MOVIMENTO e o corte do último dia útil fechado ({hoje:%d/%m/%Y})")
    arq_e17 = (pasta_saida / ARQ_E17) if pasta_saida else None
    if arq_e17 and arq_e17.exists():
        try:
            estado["e17_anterior"] = json.loads(arq_e17.read_text(encoding="utf-8"))
        except Exception as erro:   # noqa: BLE001
            rel.p(f"(rodada anterior da E17 ilegível: `{type(erro).__name__}`)")
    etapa("E17 online por data", lambda: online_por_data(rel, cons, estado, anomes_hoje, hoje))

    # E18. fechamentos dos meses anteriores (M-1, M-2, M-3; arquivo fechamentos.json; aceite contra o Flash) --------
    rel.h(f"E18. Fechamentos dos meses anteriores ({M.ARQ_FECHAMENTOS}, regra do Flash)")
    etapa("E18 fechamentos", lambda: fechamentos_conferencia(rel, cons, estado, hoje, pasta_sac))

    # E19. online de HOJE dos itens da planilha (chave itensCaderno; Etapa A da aba Prêmia Band) ------------
    rel.h(f"E19. Online de hoje dos itens da planilha (chave `{M.CHAVE_ITENS_ONLINE}`)")
    etapa("E19 online dos itens", lambda: itens_online_conferencia(rel, cons, estado, anomes_hoje, hoje))

    # E20. volume por CLIENTE dos itens nas rotas SEGMENTADAS (chave VOLUME_CLIENTE_ITENS; Etapa A de 10/12) ----
    rel.h(f"E20. Volume por cliente dos itens nas rotas segmentadas (chave `{M.CHAVE_VOLUME_CLIENTE_ITENS}`)")
    etapa("E20 volume por cliente dos itens",
          lambda: volume_cliente_itens_conferencia(rel, cons, estado, anomes, anomes_hoje, hoje))

    # E22. Real e online dos itens com regra própria (M.REAL_ITEM_CADERNO: ARTD 3 SKUS pelo agrupador da META) ----
    rel.h("E22. Real dos itens pelo agrupador da META (`M.REAL_ITEM_CADERNO`)")
    etapa("E22 Real pelo agrupador da meta",
          lambda: real_itens_conferencia(rel, cons, estado, anomes, anomes_hoje, hoje))

    # 9. tempos --------------------------------------------------------------------------
    total = time.monotonic() - inicio
    rel.h("9. Tempo das consultas")
    tempos = getattr(cons, "tempos", [])
    rel.tabela(["objeto", "colunas", "linhas", "segundos"],
               [[o, s[:90] + ("…" if len(s) > 90 else ""), n, f"{t:.1f}"] for o, s, n, t in tempos])
    rel.p(f"\nSoma das consultas: {sum(t for *_, t in tempos):.0f} s (várias rodam em paralelo) · "
          f"tempo total do relatório: {total:.0f} s")

    def medido(sel: tuple) -> str:
        ts = [t for o, cols, _, t in tempos if o == M.OBJ_META and cols == ", ".join(sel)]
        return " + ".join(f"{t:.1f} s" for t in ts) or "—"
    rel.p("\nAntes (17/10, consultas por DATA_MOVIMENTO) x agora (data só no $filter):")
    rel.tabela(["consulta", "antes", "agora"], [
        ["META_NEG (mês e restante)", "~150 s, ~24.570 linhas (por dia)",
         medido((CM.ROTA, CM.AGRUPADOR, CM.META_NEG))],
        ["META_RECUPERAVEL_ROTA (hoje)", "~150 s por dia; no gerar.py HTTP 500",
         medido((CM.ROTA, CM.AGRUPADOR, CM.META_RECUPERAVEL))],
        ["gerar.py completo", "189 s", "seção 10 (medido pelo workflow)"],
    ])
    return rel, total


def main() -> int:
    from odata.config import PASTA_SAIDA, carregar_config
    from odata.log import configurar_log

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--hoje", help="simula a data (AAAA-MM-DD)")
    ap.add_argument("--saida", type=Path, default=PASTA_SAIDA / "conferencia", help="pasta do relatório")
    ap.add_argument("--rotas", default="", help="rotas extras de amostra, separadas por vírgula")
    ap.add_argument("--e9", type=Path, metavar="PAYLOAD",
                    help="só a seção E9 (SEM_COMPRA_MES) deste payload.json, acrescentada ao relatório (sem rede)")
    ap.add_argument("--e9-duracao", type=float, help="segundos do gerar.py completo (para a E9 e a E11)")
    ap.add_argument("--e11", type=Path, metavar="PAYLOAD",
                    help="a seção E11 (MES_ANTERIOR) deste payload.json, acrescentada ao relatório (sem rede); usa o "
                         f"{ARQ_E10} da pasta do relatório")
    ap.add_argument("--e11-tempo", type=float, help="segundos das consultas do mês anterior no gerar.py (mes_anterior_s)")
    ap.add_argument("--e11-espera", type=float, help="espera pelo mês anterior no gerar.py (mes_anterior_espera_s)")
    ap.add_argument("--e12", type=Path, metavar="PAYLOAD",
                    help="a seção E12 (negHoje) deste payload.json, acrescentada ao relatório (sem rede); usa o "
                         f"{ARQ_E12} da pasta do relatório. Com --e11 e sem --e12, roda sobre o mesmo payload")
    ap.add_argument("--e12-tempo", type=float, help="segundos da consulta da META_NEG de hoje no gerar.py (neg_hoje_s)")
    ap.add_argument("--e13", type=Path, metavar="PAYLOAD",
                    help="a seção E13 (Todos a Bordo x ICS GC) deste payload.json, inserida no relatório antes da seção 9 "
                         "(sem rede; lê o online.json ao lado). Com --e11 e sem --e13, roda sobre o mesmo payload")
    ap.add_argument("--e15", type=Path, metavar="PAYLOAD",
                    help=f"a seção E15 (itens da planilha, {M.CHAVE_CADERNO_ITENS}) deste payload.json, inserida no "
                         f"relatório antes da seção 9 (sem rede); usa o {ARQ_E15} da pasta do relatório. Com --e11 e "
                         "sem --e15, roda sobre o mesmo payload")
    ap.add_argument("--e15-tempo", type=float,
                    help="segundos das consultas dos itens da planilha no gerar.py (caderno_itens_s)")
    ap.add_argument("--e16", type=Path, metavar="PAYLOAD",
                    help=f"a seção E16 (caderno do vendedor, {M.CHAVE_CADERNO_CLIENTES}) deste payload.json, "
                         f"inserida no relatório antes da seção 9 (sem rede); usa o {ARQ_E16} da pasta do "
                         "relatório. Com --e11 e sem --e16, roda sobre o mesmo payload")
    ap.add_argument("--e16-tempo", type=float,
                    help="segundos das consultas por cliente no gerar.py (caderno_clientes_s)")
    ap.add_argument("--e18", type=Path, metavar="FECHAMENTOS",
                    help=f"a E18 do {M.ARQ_FECHAMENTOS} gravado (sem rede), inserida antes da seção 9; usa o {ARQ_E18} "
                         "da pasta do relatório e o payload.json ao lado. Com --e11 e sem --e18, roda sobre o "
                         f"{M.ARQ_FECHAMENTOS} ao lado do payload")
    ap.add_argument("--e19", type=Path, metavar="PAYLOAD",
                    help=f"a seção E19 (`{M.CHAVE_ITENS_ONLINE}` do online.json e `{M.CHAVE_COBERTOS_CADERNO}` "
                         "deste payload.json), inserida no relatório antes da seção 9 (sem rede; lê o online.json "
                         f"ao lado e o {ARQ_E19} da pasta do relatório). Com --e11 e sem --e19, roda sobre o mesmo "
                         "payload")
    ap.add_argument("--e19-tempo", type=float,
                    help="segundos das consultas do online dos itens no gerar.py (itens_online_s)")
    ap.add_argument("--e20", type=Path, metavar="PAYLOAD",
                    help=f"a seção E20 (`{M.CHAVE_VOLUME_CLIENTE_ITENS}` deste payload.json e o `volumeCliente` "
                         "do online.json ao lado), inserida no relatório antes da seção 9 (sem rede; usa o "
                         f"{ARQ_E20} da pasta do relatório). Com --e11 e sem --e20, roda sobre o mesmo payload")
    ap.add_argument("--e20-tempo", type=float,
                    help="segundos da consulta por cliente dos itens no gerar.py (volume_cliente_itens_s)")
    ap.add_argument("--e21", type=Path, metavar="PASTA",
                    help=f"a seção E21 (os arquivos de PASTA/{PG.PASTA}/ contra o payload.json e o online.json "
                         "completos da mesma pasta), inserida no relatório antes da seção 9 (sem rede). "
                         "Com --e11 e sem --e21, roda sobre a pasta do payload do --e11")
    ap.add_argument("--e21-tempo", type=float,
                    help="segundos da montagem e gravação dos arquivos por gerência no gerar.py (do log)")
    ap.add_argument("--e22", type=Path, metavar="PAYLOAD",
                    help="a seção E22 (Real dos itens de `M.REAL_ITEM_CADERNO` neste payload.json e no online.json "
                         f"ao lado), inserida no relatório antes da seção 9 (sem rede; usa o {ARQ_E22} da pasta do "
                         "relatório e o export do SAC do item). Com --e11 e sem --e22, roda sobre o mesmo payload")
    args = ap.parse_args()
    if (args.e9 or args.e11 or args.e12 or args.e13 or args.e15 or args.e16 or args.e18 or args.e19
            or args.e20 or args.e21 or args.e22):
        if args.e9:
            main_e9(args.e9, args.saida, args.e9_duracao)
        if args.e11:
            main_e11(args.e11, args.saida, {"mes_anterior_s": args.e11_tempo, "mes_anterior_espera_s": args.e11_espera},
                     args.e9_duracao)
        if args.e12 or args.e11:
            main_e12(args.e12 or args.e11, args.saida, args.e12_tempo, args.e9_duracao)
        if args.e13 or args.e11:
            main_e13(args.e13 or args.e11, args.saida)
        if args.e15 or args.e11:
            main_e15(args.e15 or args.e11, args.saida, args.e15_tempo)
        if args.e16 or args.e11:
            main_e16(args.e16 or args.e11, args.saida, args.e16_tempo)
        if args.e18 or args.e11:
            arq18 = args.e18 or args.e11.parent / M.ARQ_FECHAMENTOS
            main_e18(arq18, args.saida, arq18.parent / "payload.json", pasta_logs=PASTA_SAIDA / "logs")
        if args.e19 or args.e11:
            main_e19(args.e19 or args.e11, args.saida, args.e19_tempo)
        if args.e20 or args.e11:
            main_e20(args.e20 or args.e11, args.saida, args.e20_tempo)
        if args.e21 or args.e11:
            main_e21(args.e21 or args.e11.parent, args.saida, args.e21_tempo)
        if args.e22 or args.e11:
            main_e22(args.e22 or args.e11, args.saida)
        return 0
    configurar_log("conferir")
    cfg = carregar_config()
    M.OBJ_META = cfg.objeto
    hoje = date.fromisoformat(args.hoje) if args.hoje else calmod.agora().date()
    cons = ConsultaCronometrada(cfg)
    rel, _ = conferir(cons, hoje, [r.strip().upper() for r in args.rotas.split(",") if r.strip()],
                      simulado=bool(args.hoje), pasta_saida=args.saida)
    args.saida.mkdir(parents=True, exist_ok=True)
    destino = args.saida / "relatorio_tendencia.md"
    destino.write_text(rel.texto(f"Conferência da tendência de volume e do fechamento · {hoje:%d/%m/%Y} "
                                 f"(gerado {calmod.agora():%d/%m/%Y %H:%M})"), encoding="utf-8")
    for nome, obj in rel.anexos.items():
        (args.saida / nome).write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\nRelatório: {destino}")
    return 0


def main_e9(caminho: Path, pasta: Path, duracao: float | None) -> int:
    """Acrescenta a seção E9 ao relatório da pasta (o workflow roda depois do gerar.py)."""
    payload = json.loads(caminho.read_text(encoding="utf-8")) if caminho.exists() else None
    rel = Relatorio()
    rel.h("E9. SEM_COMPRA_MES (clientes sem compra no mês, do payload gerado)")
    secao_sem_compra_mes(rel, payload, duracao)
    pasta.mkdir(parents=True, exist_ok=True)
    with (pasta / "relatorio_tendencia.md").open("a", encoding="utf-8") as arq:
        arq.write("\n".join(rel.linhas) + "\n")
    return 0


def main_e11(caminho: Path, pasta: Path, tempos: dict, duracao: float | None) -> int:
    """Acrescenta a seção E11 ao relatório da pasta (o workflow roda depois do gerar.py)."""
    payload = json.loads(caminho.read_text(encoding="utf-8")) if caminho.exists() else None
    arq = pasta / ARQ_E10
    ref = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else None
    rel = Relatorio()
    rel.h(f"E11. {M.CHAVE_MES_ANTERIOR} do payload gerado (mês anterior no mesmo dia útil, só Volume)")
    secao_mes_anterior_payload(rel, payload, ref, {k: v for k, v in tempos.items() if v is not None}, duracao)
    pasta.mkdir(parents=True, exist_ok=True)
    with (pasta / "relatorio_tendencia.md").open("a", encoding="utf-8") as f:
        f.write("\n".join(rel.linhas) + "\n")
    return 0


def main_e12(caminho: Path, pasta: Path, tempo: float | None, duracao: float | None) -> int:
    """Acrescenta a seção E12 (payload) ao relatório da pasta (depois do gerar.py)."""
    payload = json.loads(caminho.read_text(encoding="utf-8")) if caminho.exists() else None
    arq = pasta / ARQ_E12
    ref = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else None
    rel = Relatorio()
    rel.h("E12 (payload). negHoje do payload gerado")
    secao_neg_hoje_payload(rel, payload, ref, tempo, duracao)
    pasta.mkdir(parents=True, exist_ok=True)
    with (pasta / "relatorio_tendencia.md").open("a", encoding="utf-8") as f:
        f.write("\n".join(rel.linhas) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
