"""
fechamentos.py — Fechamentos dos meses anteriores: arquivo frontend/data/fechamentos.json (Etapa A, 08/12/2026).

Decisão da Karen (08/12/2026): o painel passa a mostrar o fechamento do mês anterior, acompanhado até o fechamento
OFICIAL do Flash de Vendas (entre os dias 09 e 12 do mês seguinte: até lá os volumes mudam com acertos e retornos de
NF), e dos 3 últimos meses. Esta etapa é SÓ VOLUME (os 5 macros) e SÓ DADOS (nenhuma tela lê o arquivo ainda).

O arquivo fica FORA do payload.json (que já passa de 7,5 MB) e nada do payload nem do online muda.

Regra do Real = a do Flash (R-FNT-14): soma pela gerência da META (M.COL_GC_META, `DS_GERENCIA_COM_Chave_Meta_SAP`)
e pela rota da META (ColMeta.META_ROTA), FX_VOL_PADRAO_FAT com NF_STATUS em M.STATUS_NF_REAL (R-VOL-09), venda sem
chave de meta fora (fontes.sem_rota_da_meta, R-ESC-11) e rota da meta EV* na rota oculta "<GC>-EV" da gerência da
meta. Ao contrário da MES_ANTERIOR e da MES_ANT_CHEIO (rota ATUAL do cliente, só as rotas do payload de hoje), aqui
entram TODAS as rotas da meta do mês, inclusive as que não existem mais, com o código delas, e a gerência e a
supervisão são as da chave de meta DAQUELE mês.

Meta = META_VOLUME da rota da meta do mês (o maior valor por rota, como fontes.carregar_metas); sem ela, Σ META_NEG
da rota da meta; sem nenhuma e com Real, meta 0 (R-VOL-13); nenhuma das duas e sem Real = null (rota sem o indicador).
A rota oculta das EV* tem meta 0, como no payload.

Forma (o "GC" é o que o Flash mostra; "ROTAS" é a mesma soma aberta por rota da meta):

    {"GERADO_EM": "AAAA-MM-DDTHH:MM",
     "MESES": [{"ANOMES": "202611", "MES_LABEL": "Novembro/26", "TOTAL_DIAS_UTEIS": 19,
                "CONSULTADO_EM": "AAAA-MM-DDTHH:MM", "IND": [5 macros],
                "GC": {"AN": [[meta, real] | null x 5], ..., "BAND": [...]},
                "ROTAS": {rota: [[meta, real] | null x 5]},
                "SV_DA_ROTA": {rota: sv}, "GC_DA_ROTA": {rota: gc}}, M-2, M-3]}

Para receber as coberturas e os outros itens depois SEM mudar as chaves de volume, cada bloco novo entra no mês com
chaves próprias (ex.: IND_COB, GC_COB, ROTAS_COB); IND é tabela de índice: só acrescentar no fim.

Frequência: M-1 (o mês anterior ao de HOJE; no fechamento, o mês que está fechando) a cada rodada; M-2 e M-3 uma vez
por dia: o mês publicado com CONSULTADO_EM de HOJE é reaproveitado como está. As consultas rodam em threads DAEMON
(nunca ThreadPoolExecutor: ele segura o fim do processo) em paralelo com as do mês, com limite M.FECHAMENTOS_LIMITE_S.
Falha, estouro, valor negativo ou não finito = o mês fica com o conteúdo publicado (ou fora, se não houver) + aviso;
nunca derruba a rodada.
"""
from __future__ import annotations

import logging
import math
import re
import threading
import time
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import NamedTuple

from . import calendario as calmod
from . import fontes, modelo
from . import mapeamento as M
from . import mes_anterior as ma
from .consulta import Consulta, e, eq, ou
from .texto import numero

log = logging.getLogger(__name__)

CM = M.ColMeta
CC = M.ColCalendario
VOL = M.INDICADORES_FECHAMENTOS
BAND = "BAND"
FORA_SEM_META = "sem rota da meta"            # venda sem chave de meta: o Flash não soma em gerência nenhuma
FORA_GC = "gerência da meta fora do painel"   # 'Gc. Me', '--' e afins


def _agora_txt(agora: datetime) -> str:
    return agora.strftime("%Y-%m-%dT%H:%M")


def meses(hoje: date, n: int = M.FECHAMENTOS_MESES) -> list[date]:
    """[M-1, M-2, M-3]: o 1º dia de cada um dos `n` meses anteriores ao de `hoje`, do mais recente para trás."""
    out, d = [], hoje.replace(day=1)
    for _ in range(n):
        d = calmod.mes_anterior(d)
        out.append(d)
    return out


def _natural(r: str):
    return [(0, int(p), "") if p.isdigit() else (1, 0, p) for p in re.split(r"(\d+)", r) if p]


def _sigla_gc(valor: object) -> str | None:
    g = M.codigo_gc(valor)
    return g if g in M.GC_NOMES else None


# ------------------------------------------------------------------ consultas (uma por medida, mês inteiro)
def consulta_real(cons: Consulta, anomes: str) -> list[dict]:
    """Vol Real do mês por rota da meta x gerência da meta x supervisão da meta x agrupador x NF_STATUS, agregado no
    servidor (sem cliente nem dia), da BAND inteira: SEM filtro de gerência do cliente (o Flash soma pela gerência da
    meta, venha o cliente de onde vier). Filtros do Vol Real do gerador (os 5 macros, FILTRO_PEDIDOS_ONLINE). Se a
    consulta inteira falhar (ex.: HTTP 500), uma por macro, em paralelo (threads daemon)."""
    sel = fontes._colunas(cons, M.OBJ_META, [CM.META_ROTA, M.COL_GC_META, CM.AGRUPADOR, CM.NF_STATUS, CM.VOL_MES],
                          [M.COL_SV_META])
    ags = {k: M.AGRUPADORES_VOLUME[k] for k in VOL}
    try:
        return cons.linhas(M.OBJ_META, sel, e(eq(CM.ANOMES, anomes), ou(CM.AGRUPADOR, list(ags.values())),
                                              M.FILTRO_PEDIDOS_ONLINE))
    except Exception:  # noqa: BLE001
        partes = {k: (lambda a=a: cons.linhas(M.OBJ_META, sel, e(eq(CM.ANOMES, anomes), eq(CM.AGRUPADOR, a),
                                                                   M.FILTRO_PEDIDOS_ONLINE)))
                  for k, a in ags.items()}
        return [l for ls in ma._paralelo(partes).values() for l in ls]


def consulta_meta(cons: Consulta, anomes: str) -> tuple[dict, dict]:
    """({rota: {VOL: META_VOLUME}}, {rota: (gerência, supervisão)}) da chave de meta do mês. A gerência e a
    supervisão vêm junto (são atributos da chave de meta daquele mês); se a consulta com elas falhar ou elas não
    existirem no $metadata, a consulta estreita de sempre (mes_anterior.carregar_meta_volume) e sem estrutura."""
    extras = [c for c in (M.COL_GC_META, M.COL_SV_META) if c in set(cons.colunas(M.OBJ_META))]
    if extras:
        sel = fontes._colunas(cons, M.OBJ_META, [CM.META_ROTA, CM.META_AGRUPADOR, CM.META_VOLUME], extras)
        try:
            linhas = cons.linhas(M.OBJ_META, sel, e(eq(CM.META_ANOMES, anomes),
                                                    ou(CM.META_AGRUPADOR, [M.AGRUPADORES_VOLUME[k] for k in VOL])))
        except Exception as erro:  # noqa: BLE001
            log.warning("%s: meta de %s com gerência e supervisão falhou (%s); vai a consulta estreita.",
                        M.ARQ_FECHAMENTOS, anomes, erro)
            return ma.carregar_meta_volume(cons, anomes), {}
        metas: dict = defaultdict(dict)
        estrutura: dict = {}
        for l in linhas:
            r, k = fontes._rota(l.get(CM.META_ROTA)), M.indicador_volume(l.get(CM.META_AGRUPADOR))
            if not r or k not in VOL:
                continue
            gc, sv = _sigla_gc(l.get(M.COL_GC_META)), M.codigo_sv(l.get(M.COL_SV_META)) or None
            if r not in estrutura or (not estrutura[r][0] and gc):
                estrutura[r] = (gc, sv)
            if l.get(CM.META_VOLUME) not in (None, ""):
                metas[r][k] = max(metas[r].get(k, 0.0), numero(l.get(CM.META_VOLUME)))
        return dict(metas), estrutura
    return ma.carregar_meta_volume(cons, anomes), {}


def consulta_neg(cons: Consulta, anomes: str) -> dict:
    """Σ META_NEG do mês por rota da meta x macro (a meta da rota sem META_VOLUME): mes_anterior.carregar_meta_neg."""
    return ma.carregar_meta_neg(cons, anomes, list(M.GC_ORIGEM))


# ------------------------------------------------------------------ o Real pela regra do Flash
@dataclass
class RealFlash:
    """O Real de um mês pela gerência e rota da meta."""
    rota: dict = field(default_factory=dict)        # rota da meta (EV* já na oculta) -> VOL -> Real
    gc: dict = field(default_factory=dict)          # sigla da gerência da meta -> VOL -> Real (o Flash)
    gcs_da_rota: dict = field(default_factory=dict)  # rota -> {gerência: Real} (mais de uma = divergência)
    sv_da_rota: dict = field(default_factory=dict)   # rota -> {supervisão: Real}
    fora: dict = field(default_factory=dict)        # motivo -> VOL -> Real que fica fora (venda sem meta, gerência)
    fora_gc: dict = field(default_factory=dict)     # código da gerência fora do painel -> Real (todos os macros)
    ev: dict = field(default_factory=dict)          # gerência -> {rota EV* da meta: Real (todos os macros)}
    linhas: int = 0


def real_flash(linhas: list[dict]) -> RealFlash:
    """Soma as linhas da consulta_real pela regra do Flash."""
    rf = RealFlash(linhas=len(linhas))
    for l in linhas:
        k = M.indicador_volume(l.get(CM.AGRUPADOR))
        if k not in VOL or not M.status_nf_real(l.get(CM.NF_STATUS)):
            continue
        v = numero(l.get(CM.VOL_MES))
        if fontes.sem_rota_da_meta(l):
            f = rf.fora.setdefault(FORA_SEM_META, {})
            f[k] = f.get(k, 0.0) + v
            continue
        r, gc = fontes._rota(l.get(CM.META_ROTA)), _sigla_gc(l.get(M.COL_GC_META))
        if gc is None:
            f = rf.fora.setdefault(FORA_GC, {})
            f[k] = f.get(k, 0.0) + v
            cod = M.codigo_gc(l.get(M.COL_GC_META)) or "--"
            rf.fora_gc[cod] = rf.fora_gc.get(cod, 0.0) + v
            continue
        if M.rota_eventual(r):
            rf.ev.setdefault(gc, {})[r] = rf.ev.get(gc, {}).get(r, 0.0) + v
            r, sv = M.rota_eventuais(gc), M.sv_eventuais(gc)
        else:
            sv = M.codigo_sv(l.get(M.COL_SV_META)) or None
        rr = rf.rota.setdefault(r, {})
        rr[k] = rr.get(k, 0.0) + v
        g = rf.gc.setdefault(gc, {})
        g[k] = g.get(k, 0.0) + v
        rf.gcs_da_rota.setdefault(r, {})[gc] = rf.gcs_da_rota.get(r, {}).get(gc, 0.0) + abs(v)
        if sv:
            rf.sv_da_rota.setdefault(r, {})[sv] = rf.sv_da_rota.get(r, {}).get(sv, 0.0) + abs(v)
    return rf


def _maior(d: dict) -> str | None:
    """A chave de maior valor (empate: a menor chave)."""
    return min(d, key=lambda x: (-d[x], x)) if d else None


class Divergencia(NamedTuple):
    """Rota da meta com venda em mais de uma gerência da meta no mês."""
    rota: str
    gc: str                  # a gerência da rota no arquivo (a de mais volume)
    outras: dict             # outra gerência -> Real (todos os macros) que o GC soma nela e não na da rota


@dataclass
class Mes:
    """Um mês montado (o dict do arquivo) e o que a conferência quer saber dele."""
    dados: dict
    divergencias: list = field(default_factory=list)
    real: RealFlash | None = None
    estrutura_de_hoje: list = field(default_factory=list)   # rotas sem gerência da meta no mês (ficaram sem GC)
    ev_com_meta: dict = field(default_factory=dict)         # rota EV* -> meta que fica fora (a oculta tem meta 0)


def montar_mes(ref: date, total_dias_uteis: int, consultado_em: str, linhas_real: list[dict], metas_vol: dict,
               estrutura: dict, neg: dict) -> Mes:
    """O dict de um mês a partir das três consultas."""
    rf = real_flash(linhas_real)
    rotas = set(rf.rota) | {r for r in metas_vol if not M.rota_eventual(r)} | {r for r in neg if not M.rota_eventual(r)}
    gc_rota: dict[str, str | None] = {}
    sv_rota: dict[str, str | None] = {}
    sem_gc = []
    for r in rotas:
        gc = _maior(rf.gcs_da_rota.get(r, {})) or (estrutura.get(r) or (None, None))[0]
        sv = _maior(rf.sv_da_rota.get(r, {})) or (estrutura.get(r) or (None, None))[1]
        if gc is None:
            sem_gc.append(r)
        gc_rota[r], sv_rota[r] = gc, sv
    # meta como o gerador (META_VOLUME; sem ela, META_NEG; sem nenhuma e com Real, 0; oculta das EV*: 0 com Real)
    meta = ma.meta_volume_por_rota(metas_vol, neg, {r: gc_rota[r] or "" for r in rotas}, rf.rota)
    ev_com_meta = {r: round(sum(v for v in ks.values()), 1)
                   for r, ks in list(metas_vol.items()) + list(neg.items()) if M.rota_eventual(r) and any(ks.values())}
    ordem = {g: i for i, g in enumerate(M.GC_NOMES)}
    chave_ordem = (lambda r: (ordem.get(gc_rota[r], len(ordem)), r.endswith("-EV"), _natural(r)))
    por_rota, ruins = {}, []
    meta_gc: dict = defaultdict(lambda: defaultdict(float))
    tem_gc: dict = defaultdict(set)
    for r in sorted(rotas, key=chave_ordem):
        vals = []
        for k in VOL:
            m = meta[r][k]
            if m is None:
                vals.append(None)
                continue
            v = rf.rota.get(r, {}).get(k, 0.0)
            if not (math.isfinite(v) and math.isfinite(m)) or modelo._r1(v) < 0 or m < 0:
                ruins.append(f"{r}/{M.LABELS[k]}")
            vals.append([modelo._r1(m), modelo._r1(v)])
            if gc_rota[r]:
                meta_gc[gc_rota[r]][k] += m
                tem_gc[gc_rota[r]].add(k)
        if any(x is not None for x in vals):
            por_rota[r] = vals
    for gc, ks in rf.gc.items():
        for k, v in ks.items():
            if not math.isfinite(v) or modelo._r1(v) < 0:
                ruins.append(f"{gc}/{M.LABELS[k]}")
    if ruins:
        raise ValueError(f"Real negativo ou valor inválido em {len(ruins)} rota/gerência x macro "
                         f"({', '.join(ruins[:20])})")
    gcs = [g for g in M.GC_NOMES if g in rf.gc or g in tem_gc]
    gc_out = {}
    band_meta, band_real, band_tem = defaultdict(float), defaultdict(float), set()
    for g in gcs:
        vals = []
        for k in VOL:
            real = rf.gc.get(g, {}).get(k)
            if k not in tem_gc[g] and not (real and modelo._r1(real)):
                vals.append(None)
                continue
            m = meta_gc[g][k]
            vals.append([modelo._r1(m), modelo._r1(real or 0.0)])
            band_meta[k] += m
            band_real[k] += real or 0.0
            band_tem.add(k)
        gc_out[g] = vals
    gc_out[BAND] = [[modelo._r1(band_meta[k]), modelo._r1(band_real[k])] if k in band_tem else None for k in VOL]
    divs = []
    for r, por_gc in sorted(rf.gcs_da_rota.items()):
        if len(por_gc) > 1:
            principal = gc_rota.get(r)
            divs.append(Divergencia(r, principal, {g: round(v, 1) for g, v in por_gc.items() if g != principal}))
    so = set(por_rota)
    dados = {"ANOMES": ref.strftime("%Y%m"), "MES_LABEL": calmod.rotulo_mes(ref), "TOTAL_DIAS_UTEIS": total_dias_uteis,
             "CONSULTADO_EM": consultado_em, "IND": list(VOL), "GC": gc_out, "ROTAS": por_rota,
             "SV_DA_ROTA": {r: sv_rota[r] for r in por_rota if r in so},
             "GC_DA_ROTA": {r: gc_rota[r] for r in por_rota if r in so}}
    return Mes(dados, divs, rf, sorted(set(sem_gc) & so, key=_natural), ev_com_meta)


# ------------------------------------------------------------------ o que reaproveitar do publicado
def _data_consulta(mes: dict) -> date | None:
    try:
        return date.fromisoformat(str(mes.get("CONSULTADO_EM") or "")[:10])
    except ValueError:
        return None


def mes_valido(mes: object) -> bool:
    """Um mês publicado com a forma desta versão (os 5 macros na ordem de IND e as chaves de volume)."""
    return (isinstance(mes, dict) and mes.get("IND") == list(VOL) and isinstance(mes.get("GC"), dict)
            and isinstance(mes.get("ROTAS"), dict) and _data_consulta(mes) is not None)


class Plano(NamedTuple):
    ref: date
    anomes: str
    publicado: dict | None     # o mês no fechamentos.json publicado (None se não houver ou fora da forma)
    consultar: bool            # False = reaproveita o publicado (M-2/M-3 já consultados hoje)


def planejar(hoje: date, publicado: dict | None) -> list[Plano]:
    """M-1 sempre consultado; M-2 e M-3 só se o publicado não tiver o mês consultado HOJE."""
    pub = {m.get("ANOMES"): m for m in ((publicado or {}).get("MESES") or []) if mes_valido(m)}
    plano = []
    for i, ref in enumerate(meses(hoje)):
        am = ref.strftime("%Y%m")
        p = pub.get(am)
        plano.append(Plano(ref, am, p, not (i > 0 and p is not None and _data_consulta(p) == hoje)))
    return plano


# ------------------------------------------------------------------ carga em threads daemon
class Carga:
    """As consultas dos meses a consultar, uma thread daemon por mês (cada uma com as três consultas em paralelo);
    `resultado()` espera até o limite contado do início."""

    def __init__(self, cons: Consulta, agora: datetime, publicado: dict | None, limite_s: float | None = None):
        self.agora = agora
        self.plano = planejar(agora.date(), publicado)
        self.limite_s = M.FECHAMENTOS_LIMITE_S if limite_s is None else limite_s
        self.inicio = time.monotonic()
        self.fim: dict[str, float] = {}
        self.tempos: dict[str, dict[str, float]] = defaultdict(dict)   # anomes -> consulta -> segundos
        self._res: dict[str, Mes] = {}
        self._erro: dict[str, BaseException] = {}
        self._cal: list[dict] | None = None
        self._trava = threading.Lock()
        self._threads = {}
        for p in self.plano:
            if p.consultar:
                t = threading.Thread(target=self._roda, args=(cons, p), daemon=True, name=f"fechamentos-{p.anomes}")
                self._threads[p.anomes] = t
                t.start()

    def _calendario(self, cons: Consulta) -> list[dict]:
        with self._trava:
            if self._cal is None:
                try:
                    self._cal = cons.linhas(M.OBJ_CALENDARIO, [CC.DATA, CC.DIAS_UTEIS_MES, CC.DIA_UTIL,
                                                               CC.DIAS_RESTANTES])
                except Exception as erro:  # noqa: BLE001
                    log.warning("%s: calendário do Datasphere indisponível (%s); dias úteis pelo cálculo local.",
                                M.ARQ_FECHAMENTOS, erro)
                    self._cal = []
            return self._cal

    def _cronometra(self, anomes: str, nome: str, fn):
        def roda():
            t0 = time.monotonic()
            try:
                return fn()
            finally:
                self.tempos[anomes][nome] = round(time.monotonic() - t0, 1)
        return roda

    def _roda(self, cons: Consulta, p: Plano):
        try:
            r = ma._paralelo({"real": self._cronometra(p.anomes, "real", lambda: consulta_real(cons, p.anomes)),
                              "meta": self._cronometra(p.anomes, "meta", lambda: consulta_meta(cons, p.anomes)),
                              "neg": self._cronometra(p.anomes, "neg", lambda: consulta_neg(cons, p.anomes))})
            total = len(ma.dias_uteis_do_mes(self._calendario(cons), p.ref)[0])
            metas_vol, estrutura = r["meta"]
            self._res[p.anomes] = montar_mes(p.ref, total, _agora_txt(self.agora), r["real"], metas_vol, estrutura,
                                             r["neg"])
        except BaseException as erro:  # noqa: BLE001
            self._erro[p.anomes] = erro
        finally:
            self.fim[p.anomes] = time.monotonic()

    @property
    def segundos(self) -> float:
        """Do início até o fim do último mês consultado (até agora, se algum ainda roda)."""
        if not self._threads:
            return 0.0
        fins = [self.fim.get(a) for a in self._threads]
        return (max(fins) if all(fins) else time.monotonic()) - self.inicio

    def meses_novos(self) -> dict[str, Mes]:
        """Os meses consultados nesta rodada que deram certo (para o log e a conferência)."""
        return dict(self._res)

    def resultado(self) -> tuple[dict | None, list[str]]:
        """(conteúdo do fechamentos.json ou None se não houver mês nenhum, avisos)."""
        for t in self._threads.values():
            t.join(max(0.0, self.inicio + self.limite_s - time.monotonic()))
        avisos, out = [], []
        for p in self.plano:
            lab = calmod.rotulo_mes(p.ref)
            if not p.consultar:
                out.append(p.publicado)
                log.info("%s: %s reaproveitado (consultado em %s).", M.ARQ_FECHAMENTOS, lab,
                         p.publicado.get("CONSULTADO_EM"))
                continue
            if p.anomes in self._res:
                mes = self._res[p.anomes]
                out.append(mes.dados)
                if mes.divergencias:
                    log.info("%s: %s com rotas da meta em mais de uma gerência da meta (o GC soma pela linha): %s",
                             M.ARQ_FECHAMENTOS, lab, "; ".join(f"{d.rota} ({d.gc}; {d.outras})"
                                                               for d in mes.divergencias[:20]))
                if mes.estrutura_de_hoje:
                    avisos.append(f"{M.ARQ_FECHAMENTOS}: {lab} com {len(mes.estrutura_de_hoje)} rota(s) sem gerência "
                                  f"da meta no mês (fora do GC): {', '.join(mes.estrutura_de_hoje[:20])}")
                continue
            motivo = ("passou de %.0f s" % self.limite_s if self._threads[p.anomes].is_alive() else
                      f"falhou ({type(self._erro.get(p.anomes)).__name__}: {self._erro.get(p.anomes)})")
            if p.publicado is not None:
                out.append(p.publicado)
                avisos.append(f"{M.ARQ_FECHAMENTOS}: consulta de {lab} {motivo}; fica o publicado (consultado em "
                              f"{p.publicado.get('CONSULTADO_EM')})")
            else:
                avisos.append(f"{M.ARQ_FECHAMENTOS}: consulta de {lab} {motivo}; o mês fica fora (nada publicado)")
        if not out:
            return None, avisos
        return {"GERADO_EM": _agora_txt(self.agora), "MESES": out}, avisos


def iniciar(cons: Consulta, agora: datetime, publicado: dict | None, limite_s: float | None = None) -> Carga:
    c = Carga(cons, agora, publicado, limite_s)
    log.info("%s: %s.", M.ARQ_FECHAMENTOS, "; ".join(
        f"{calmod.rotulo_mes(p.ref)} {'consultado' if p.consultar else 'do publicado (consultado hoje)'}"
        for p in c.plano))
    return c


# ------------------------------------------------------------------ no fechamento: M-1 x o Real do payload
def real_do_payload(payload: dict) -> dict[str, dict[str, float]]:
    """{gerência e BAND: {VOL: Real}} do payload como o card (só as rotas com o indicador, ocultas das EV* inclusive)."""
    out: dict = defaultdict(lambda: defaultdict(float))
    for gc, svs in (payload.get("DATA") or {}).items():
        for rotas in svs.values():
            for d in rotas.values():
                for k in VOL:
                    b = (d.get("indicators") or {}).get(k) or {}
                    if b.get("unavailable", True) or b.get("meta") is None:
                        continue
                    out[gc][k] += b.get("real") or 0.0
                    out[BAND][k] += b.get("real") or 0.0
    return out


def compara_payload(mes: dict, payload: dict) -> list[tuple[str, str, float, float, float]]:
    """[(gerência ou BAND, macro, Real do arquivo, Real do payload, arquivo − payload)] de um mês contra o payload
    em fechamento do MESMO mês (vazio se o payload não estiver em fechamento desse mês)."""
    if not (payload and payload.get("FECHAMENTO") and payload.get("MES_LABEL") == mes.get("MES_LABEL")):
        return []
    pay = real_do_payload(payload)
    out = []
    for g in [*M.GC_NOMES, BAND]:
        for i, k in enumerate(VOL):
            par = (mes.get("GC", {}).get(g) or [None] * len(VOL))[i]
            a, b = (par[1] if par else 0.0), pay.get(g, {}).get(k, 0.0)
            if par or b:
                out.append((g, k, a, round(b, 1), round(a - b, 1)))
    return out
