"""
Fechamentos dos meses anteriores (gerador/fechamentos.py, arquivo frontend/data/fechamentos.json; Etapa A,
08/12/2026): forma do arquivo, Real pela regra do Flash (gerência e rota da META), reaproveitamento de M-2/M-3
consultados hoje, falha mantendo o publicado, rota extinta, fechamento do mês, validação e o gerar.py com o
Datasphere simulado (payload.json e online.json byte a byte iguais com e sem o módulo).
"""
import contextlib
import copy
import io
import json
import logging
import math
import re
import tempfile
import threading
import time
import unittest
from datetime import date, datetime
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from gerador import fechamentos as F
from gerador import mapeamento as M
from gerador import validacao
from tests.test_fontes import DADOS, ConsultaFalsa
from tests.test_conferir import ct
from tests.test_online_recarga import gerar

CM = M.ColMeta
REFRI, CERV, AGUA = "Refrigerantes", "Cervejas", "Agua Mineral"
HOJE = datetime(2026, 12, 8, 11, 51)
MEDIDAS = {CM.VOL_MES, CM.META_VOLUME, CM.META_NEG}


def _nf(anomes, rota, gc, vol, ag=REFRI, sv=None, status="Acertado"):
    """Linha de venda já agregada por rota da meta x gerência da meta (o cliente não importa ao Flash)."""
    return {CM.ANOMES: anomes, CM.META_ROTA: rota, M.COL_GC_META: gc, M.COL_SV_META: sv, CM.AGRUPADOR: ag,
            CM.NF_STATUS: status, CM.VOL_MES: vol}


def _meta(anomes, rota, gc, valor, ag=REFRI, sv=None):
    return {CM.META_ANOMES: anomes, CM.META_ROTA: rota, M.COL_GC_META: gc, M.COL_SV_META: sv, CM.META_AGRUPADOR: ag,
            CM.META_VOLUME: valor}


def _neg(anomes, rota, valor, ag=REFRI):
    return {CM.ANOMES: anomes, CM.META_ROTA: rota, CM.AGRUPADOR: ag, CM.META_NEG: valor}


class ConsultaFech:
    """Datasphere simulado das três consultas dos fechamentos: filtros de ANOMES e agrupador, agregação pelas
    dimensões do $select. `falha(select, filtro)` = HTTP 500; `espera` = segundos por consulta."""

    def __init__(self, fatos, metas, negs, falha=None, espera=0.0, sem_sv=False):
        self.fatos, self.metas, self.negs, self.falha, self.espera = fatos, metas, negs, falha, espera
        self.sem_sv = sem_sv
        self.chamadas = []
        self._trava = threading.Lock()

    def colunas(self, objeto):
        cols = [v for k, v in vars(CM).items() if not k.startswith("_") and isinstance(v, str)]
        return cols + [M.COL_GC_META] + ([] if self.sem_sv else [M.COL_SV_META])

    def tipo(self, objeto, coluna):
        return None

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        with self._trava:
            self.chamadas.append((objeto, tuple(select), filtro))
        if self.espera:
            time.sleep(self.espera)
        if self.falha and self.falha(select, filtro):
            raise RuntimeError("HTTP 500 (simulado)")
        if objeto == M.OBJ_CALENDARIO:
            return []
        f = filtro or ""
        fonte = self.metas if CM.META_VOLUME in select else self.negs if CM.META_NEG in select else self.fatos
        anomes = re.search(r"\bANOMES_REF eq '(\d{6})'", f)
        anomes_m = re.search(rf"{CM.META_ANOMES} eq '(\d{{6}})'", f)
        ags = re.findall(rf"{CM.AGRUPADOR} eq '([^']*)'", f)
        mags = re.findall(rf"{CM.META_AGRUPADOR} eq '([^']*)'", f)
        out = {}
        for l in fonte:
            if (anomes and l.get(CM.ANOMES) != anomes.group(1) or anomes_m and l.get(CM.META_ANOMES) != anomes_m.group(1)
                    or ags and l.get(CM.AGRUPADOR) not in ags or mags and l.get(CM.META_AGRUPADOR) not in mags):
                continue
            dims = tuple(l.get(c) for c in select if c not in MEDIDAS)
            a = out.setdefault(dims, {**{c: l.get(c) for c in select if c not in MEDIDAS},
                                      **{m: None for m in select if m in MEDIDAS}})
            for m in select:
                if m in MEDIDAS and l.get(m) not in (None, ""):
                    a[m] = (a[m] or 0.0) + float(l[m])
        return list(out.values())

    def em_paralelo(self, tarefas):
        return {n: self.linhas(*a) for n, a in tarefas.items()}

    def meses_consultados(self):
        return sorted({m for _, s, f in self.chamadas if M.COL_GC_META in s and CM.META_VOLUME not in s
                       for m in re.findall(r"ANOMES_REF eq '(\d{6})'", f or "")})


def _cenario():
    """Novembro/26 (M-1), Outubro/26 (M-2) e Setembro/26 (M-3) com os casos da regra do Flash."""
    fatos, metas, negs = [], [], []
    for am in ("202611", "202610", "202609"):
        fatos += [_nf(am, "211", "Gc. G2", 100.0, sv="Sv. G2. 1"), _nf(am, "211", "Gc. G2", 7.0, status="Cancelada"),
                  _nf(am, "211", "Gc. G2", 40.0, ag=CERV, sv="Sv. G2. 1"),
                  _nf(am, "212", "Gc. G2", 50.5, sv="Sv. G2. 1"),
                  _nf(am, "EV1", "Gc. G2", 3.0), _nf(am, "EV1", "Gc. G3", 2.0),       # EV*: oculta da gerência da meta
                  _nf(am, "--", "Gc. G2", 9.0),                                      # sem rota da meta: fora
                  _nf(am, "M99", "Gc. Me", 11.0),                                    # gerência da meta fora do painel
                  _nf(am, "311", "Gc. G3", 80.0, sv="Sv. G3. 1"),
                  _nf(am, "511", "Gc. Ap", 60.0, sv="Sv. Ap. 1"),
                  _nf(am, "A31", "Gc. An", 4.0, sv="Sv. An. 1")]                     # sem meta nenhuma: meta 0
        metas += [_meta(am, "211", "Gc. G2", 300.0, sv="Sv. G2. 1"), _meta(am, "211", "Gc. G2", 90.0, ag=CERV),
                  _meta(am, "212", "Gc. G2", 200.0, sv="Sv. G2. 1"), _meta(am, "311", "Gc. G3", 250.0, sv="Sv. G3. 1"),
                  _meta(am, "512", "Gc. Ap", 70.0, sv="Sv. Ap. 2")]                  # meta sem Real
        negs += [_neg(am, "511", 120.0), _neg(am, "511", 30.0), _neg(am, "311", 999.0)]   # 511 sem META_VOLUME
    # rota extinta: só em Setembro/26 (não existe mais hoje), com a gerência e a supervisão daquele mês
    fatos.append(_nf("202609", "219", "Gc. G2", 33.0, sv="Sv. G2. 3"))
    metas.append(_meta("202609", "219", "Gc. G2", 66.0, sv="Sv. G2. 3"))
    return fatos, metas, negs


def _carga(cons, publicado=None, agora=HOJE, limite_s=10.0):
    c = F.iniciar(cons, agora, publicado, limite_s=limite_s)
    return c, *c.resultado()


class TestForma(unittest.TestCase):
    def setUp(self):
        self.cons = ConsultaFech(*_cenario())
        self.c, self.obj, self.avisos = _carga(self.cons)
        self.nov = self.obj["MESES"][0]

    def test_meses_e_chaves(self):
        self.assertEqual(list(self.obj), ["GERADO_EM", "MESES"])
        self.assertEqual(self.obj["GERADO_EM"], "2026-12-08T11:51")
        self.assertEqual([m["ANOMES"] for m in self.obj["MESES"]], ["202611", "202610", "202609"])
        self.assertEqual([m["MES_LABEL"] for m in self.obj["MESES"]], ["Novembro/26", "Outubro/26", "Setembro/26"])
        self.assertEqual(list(self.nov), ["ANOMES", "MES_LABEL", "TOTAL_DIAS_UTEIS", "CONSULTADO_EM", "IND", "GC",
                                          "ROTAS", "SV_DA_ROTA", "GC_DA_ROTA"])
        self.assertEqual(self.nov["IND"], M.INDICADORES_VOLUME)
        self.assertEqual(self.nov["CONSULTADO_EM"], "2026-12-08T11:51")
        self.assertEqual(self.nov["TOTAL_DIAS_UTEIS"], 19)   # cálculo local (o calendário simulado vem vazio)
        self.assertEqual(self.avisos, [])

    def test_real_pela_gerencia_e_rota_da_meta(self):
        g, r = self.nov["GC"], self.nov["ROTAS"]
        # G2: 100 + 50,5 + 3 (EV1 da G2) em Refri; a NF cancelada, a venda sem rota da meta e a 'Gc. Me' ficam fora
        self.assertEqual(g["G2"][0], [500.0, 153.5])
        self.assertEqual(g["G2"][1], [90.0, 40.0])
        self.assertEqual(r["211"][0], [300.0, 100.0])
        self.assertEqual(r["G2-EV"][0], [0.0, 3.0])          # oculta: meta 0
        self.assertEqual(r["G3-EV"][0], [0.0, 2.0])          # a mesma EV1 na G3 vai para a oculta da G3
        self.assertEqual(g["G3"][0], [250.0, 82.0])          # META_VOLUME vale; a META_NEG da 311 não
        self.assertEqual(r["511"][0], [150.0, 60.0])         # sem META_VOLUME: Σ META_NEG
        self.assertEqual(r["512"][0], [70.0, 0.0])           # meta sem Real
        self.assertEqual(r["A31"][0], [0.0, 4.0])            # Real sem meta: meta 0 (R-VOL-13)
        self.assertNotIn("M99", r)
        self.assertNotIn("--", r)
        self.assertEqual(g["BAND"][0], [970.0, 299.5])
        self.assertIsNone(g["AP"][1])                         # AP sem Cervejas: null
        self.assertIsNone(r["311"][1])

    def test_soma_das_rotas_igual_ao_gc(self):
        for mes in self.obj["MESES"]:
            for i in range(len(M.INDICADORES_VOLUME)):
                for gc in [k for k in mes["GC"] if k != "BAND"]:
                    rotas = [v[i] for rr, v in mes["ROTAS"].items() if mes["GC_DA_ROTA"][rr] == gc and v[i]]
                    par = mes["GC"][gc][i]
                    soma = (round(sum(p[0] for p in rotas), 1), round(sum(p[1] for p in rotas), 1)) if rotas else None
                    self.assertEqual(tuple(par) if par else None, soma, (mes["ANOMES"], gc, i))

    def test_ordem_e_estrutura(self):
        self.assertEqual(list(self.nov["GC"]), ["AN", "AP", "G2", "G3", "BAND"])
        self.assertEqual(list(self.nov["ROTAS"]), ["A31", "511", "512", "211", "212", "G2-EV", "311", "G3-EV"])
        self.assertEqual(self.nov["SV_DA_ROTA"]["211"], "SV.G2.1")
        self.assertEqual(self.nov["SV_DA_ROTA"]["512"], "SV.AP.2")        # só da meta
        self.assertEqual(self.nov["SV_DA_ROTA"]["G2-EV"], "SV.G2.EV")
        self.assertEqual(self.nov["GC_DA_ROTA"]["G3-EV"], "G3")
        self.assertEqual(set(self.nov["ROTAS"]), set(self.nov["SV_DA_ROTA"]))

    def test_rota_extinta(self):
        set_ = self.obj["MESES"][2]
        self.assertEqual(set_["ROTAS"]["219"][0], [66.0, 33.0])
        self.assertEqual((set_["GC_DA_ROTA"]["219"], set_["SV_DA_ROTA"]["219"]), ("G2", "SV.G2.3"))
        self.assertNotIn("219", self.nov["ROTAS"])

    def test_fora_e_ev_na_conferencia(self):
        mes = self.c.meses_novos()["202611"]
        self.assertEqual(mes.real.fora[F.FORA_SEM_META]["VOL REFRIGERANTES"], 9.0)
        self.assertEqual(mes.real.fora_gc, {"ME": 11.0})
        self.assertEqual(mes.real.ev, {"G2": {"EV1": 3.0}, "G3": {"EV1": 2.0}})
        self.assertEqual(mes.divergencias, [])

    def test_serializa(self):
        txt = json.dumps(self.obj, allow_nan=False)
        self.assertLess(len(txt), 5000)

    def test_sem_supervisao_no_metadata(self):
        _, obj, _ = _carga(ConsultaFech(*_cenario(), sem_sv=True))
        self.assertEqual(obj["MESES"][0]["GC"], self.nov["GC"])
        self.assertEqual(set(obj["MESES"][0]["SV_DA_ROTA"].values()) - {None}, {"SV.G2.EV", "SV.G3.EV"})

    def test_divergencia_de_gerencia_na_mesma_rota(self):
        fatos, metas, negs = _cenario()
        fatos.append(_nf("202611", "212", "Gc. G1", 5.0))
        c, obj, _ = _carga(ConsultaFech(fatos, metas, negs))
        nov = obj["MESES"][0]
        self.assertEqual(nov["GC"]["G1"][0], [0.0, 5.0])         # o Flash soma na gerência da linha
        self.assertEqual(nov["ROTAS"]["212"][0], [200.0, 55.5])  # a rota leva tudo
        self.assertEqual(nov["GC_DA_ROTA"]["212"], "G2")
        self.assertEqual(c.meses_novos()["202611"].divergencias, [F.Divergencia("212", "G2", {"G1": 5.0})])

    def test_consulta_por_macro_se_a_inteira_falhar(self):
        def falha(sel, filtro):
            return M.COL_GC_META in sel and CM.META_VOLUME not in sel and f" or {CM.AGRUPADOR}" in (filtro or "")
        _, obj, avisos = _carga(ConsultaFech(*_cenario(), falha=falha))
        self.assertEqual(obj["MESES"][0]["GC"], self.nov["GC"])
        self.assertEqual(avisos, [])


class TestFrequencia(unittest.TestCase):
    def _publicado(self, consultado):
        _, obj, _ = _carga(ConsultaFech(*_cenario()), agora=consultado)
        return obj

    def test_m2_m3_do_mesmo_dia_sao_reaproveitados(self):
        pub = self._publicado(datetime(2026, 12, 8, 7, 5))
        cons = ConsultaFech(*_cenario())
        _, obj, avisos = _carga(cons, pub)
        self.assertEqual(cons.meses_consultados(), ["202611"])
        self.assertEqual(obj["MESES"][1], pub["MESES"][1])
        self.assertEqual(obj["MESES"][1]["CONSULTADO_EM"], "2026-12-08T07:05")
        self.assertEqual(obj["MESES"][0]["CONSULTADO_EM"], "2026-12-08T11:51")
        self.assertEqual(avisos, [])

    def test_de_outro_dia_consulta_de_novo(self):
        pub = self._publicado(datetime(2026, 12, 7, 18, 0))
        cons = ConsultaFech(*_cenario())
        _carga(cons, pub)
        self.assertEqual(cons.meses_consultados(), ["202609", "202610", "202611"])

    def test_virada_do_mes(self):
        pub = self._publicado(datetime(2026, 12, 31, 18, 0))
        cons = ConsultaFech(*_cenario())
        _, obj, _ = _carga(cons, pub, agora=datetime(2027, 1, 4, 8, 0))
        self.assertEqual([m["ANOMES"] for m in obj["MESES"]], ["202612", "202611", "202610"])
        self.assertEqual(cons.meses_consultados(), ["202610", "202611", "202612"])

    def test_forma_antiga_no_publicado_nao_e_reaproveitada(self):
        pub = self._publicado(datetime(2026, 12, 8, 7, 5))
        pub["MESES"][1]["IND"] = ["VOL REFRIGERANTES"]
        cons = ConsultaFech(*_cenario())
        _carga(cons, pub)
        self.assertEqual(cons.meses_consultados(), ["202610", "202611"])


class TestFalha(unittest.TestCase):
    def setUp(self):
        _, self.pub, _ = _carga(ConsultaFech(*_cenario()), agora=datetime(2026, 12, 8, 7, 5))

    @staticmethod
    def _falha_nov(sel, filtro):
        return "202611" in (filtro or "")

    def test_falha_mantem_o_publicado(self):
        _, obj, avisos = _carga(ConsultaFech(*_cenario(), falha=self._falha_nov), self.pub)
        self.assertEqual(obj["MESES"][0], self.pub["MESES"][0])
        self.assertEqual(len(avisos), 1)
        self.assertIn("consulta de Novembro/26 falhou (RuntimeError: HTTP 500 (simulado)); fica o publicado "
                      "(consultado em 2026-12-08T07:05)", avisos[0])

    def test_falha_sem_publicado_deixa_o_mes_fora(self):
        _, obj, avisos = _carga(ConsultaFech(*_cenario(), falha=self._falha_nov))
        self.assertEqual([m["ANOMES"] for m in obj["MESES"]], ["202610", "202609"])
        self.assertIn("o mês fica fora (nada publicado)", avisos[0])

    def test_tudo_falha_sem_publicado(self):
        _, obj, avisos = _carga(ConsultaFech(*_cenario(), falha=lambda s, f: True))
        self.assertIsNone(obj)
        self.assertEqual(len(avisos), 3)

    def test_estouro_do_limite(self):
        t0 = time.monotonic()
        _, obj, avisos = _carga(ConsultaFech(*_cenario(), espera=1.0), self.pub, limite_s=0.2)
        self.assertLess(time.monotonic() - t0, 0.9)
        self.assertEqual(obj["MESES"], self.pub["MESES"])
        self.assertTrue(all("passou de 0 s" in a for a in avisos), avisos)

    def test_real_negativo_mantem_o_publicado(self):
        fatos, metas, negs = _cenario()
        fatos.append(_nf("202611", "212", "Gc. G2", -80.0))
        _, obj, avisos = _carga(ConsultaFech(fatos, metas, negs), self.pub)
        self.assertEqual(obj["MESES"][0], self.pub["MESES"][0])
        self.assertIn("Real negativo ou valor inválido", avisos[0])
        self.assertIn("212/Refrigerantes", avisos[0])


class TestFechamentoDoMes(unittest.TestCase):
    """No fechamento (dia 1 ao 1º dia útil), o M-1 é o mês que está fechando e o payload é dele."""

    def _payload(self, real_211, fech=True):
        ind = lambda meta, real: {"meta": meta, "real": real, "unavailable": False}   # noqa: E731
        return {"MES_LABEL": "Novembro/26", "FECHAMENTO": fech, "DATA": {
            "G2": {"SV.G2.1": {"211": {"indicators": {"VOL REFRIGERANTES": ind(300.0, real_211),
                                                      "VOL CERVEJAS": ind(90.0, 40.0)}},
                               "212": {"indicators": {"VOL REFRIGERANTES": ind(200.0, 50.5)}}},
                   "SV.G2.EV": {"G2-EV": {"indicators": {"VOL REFRIGERANTES": ind(0.0, 3.0)}}}}}}

    def test_m1_e_o_mes_que_fecha(self):
        self.assertEqual([d.strftime("%Y%m") for d in F.meses(date(2026, 12, 1))], ["202611", "202610", "202609"])

    def test_igual_ao_payload_pela_mesma_regra(self):
        _, obj, _ = _carga(ConsultaFech(*_cenario()), agora=datetime(2026, 12, 1, 9, 0))
        so_g2 = copy.deepcopy(obj["MESES"][0])
        cmp = {(g, k): d for g, k, a, b, d in F.compara_payload(so_g2, self._payload(100.0)) if g == "G2"}
        self.assertEqual(cmp, {("G2", "VOL REFRIGERANTES"): 0.0, ("G2", "VOL CERVEJAS"): 0.0})
        cmp = {(g, k): d for g, k, a, b, d in F.compara_payload(so_g2, self._payload(90.0)) if g == "G2"}
        self.assertEqual(cmp[("G2", "VOL REFRIGERANTES")], 10.0)

    def test_fora_do_fechamento_nao_compara(self):
        _, obj, _ = _carga(ConsultaFech(*_cenario()))
        self.assertEqual(F.compara_payload(obj["MESES"][0], self._payload(100.0, fech=False)), [])
        self.assertEqual(F.compara_payload(obj["MESES"][1], self._payload(100.0)), [])   # outro mês


class TestValidacao(unittest.TestCase):
    ESPERADOS = ["202611", "202610", "202609"]

    def setUp(self):
        _, self.obj, _ = _carga(ConsultaFech(*_cenario()))

    def test_ok(self):
        erros, avisos = validacao.validar_fechamentos(self.obj, self.obj, self.ESPERADOS)
        self.assertEqual(erros, [])
        self.assertEqual(avisos, [f"fechamentos.json: {m} com Real da BAND 0 em {k}"
                                  for m in ("Novembro/26", "Outubro/26", "Setembro/26")
                                  for k in ("Still", "Água Mineral", "Dest+Art+Cnd")])

    def test_nan_e_erro(self):
        ruim = copy.deepcopy(self.obj)
        ruim["MESES"][0]["ROTAS"]["211"][0][1] = math.nan
        self.assertEqual(validacao.validar_fechamentos(ruim, None, self.ESPERADOS)[0],
                         ["fechamentos.json: valor NaN ou infinito"])

    def test_mes_ausente_e_queda(self):
        novo = copy.deepcopy(self.obj)
        del novo["MESES"][2]
        novo["MESES"][0]["GC"]["BAND"][0][1] = 290.0       # 299,5 -> 290 (−3,2%)
        avisos = validacao.validar_fechamentos(novo, self.obj, self.ESPERADOS)[1]
        self.assertIn("fechamentos.json: mês ausente: 202609", avisos)
        self.assertIn("fechamentos.json: Real de Novembro/26 na BAND caiu em Refrigerantes: 299.5 -> 290.0 (-3.2%)",
                      avisos)
        novo["MESES"][0]["GC"]["BAND"][0][1] = 297.0       # −0,8%: não avisa
        self.assertFalse(any("caiu" in a for a in validacao.validar_fechamentos(novo, self.obj, self.ESPERADOS)[1]))

    def test_nada_nesta_rodada(self):
        self.assertEqual(validacao.validar_fechamentos(None, self.obj, self.ESPERADOS),
                         ([], ["fechamentos.json: nenhum mês nesta rodada (o publicado fica como está)"]))


class ConsultaGerar(ConsultaFalsa):
    """O Datasphere simulado do test_fontes (13/10/2026) + as consultas dos fechamentos (as que levam a gerência da
    meta; a META_NEG por rota da meta é a mesma consulta da MES_ANTERIOR e vai para o simulado de sempre)."""

    def __init__(self, dados, fech: ConsultaFech):
        super().__init__(dados)
        self.fech = fech

    def colunas(self, objeto):
        return super().colunas(objeto) + ([M.COL_GC_META, M.COL_SV_META] if objeto == M.OBJ_META else [])

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        if objeto == M.OBJ_META and M.COL_GC_META in select:
            return self.fech.linhas(objeto, select, filtro, top, orderby)
        return super().linhas(objeto, select, filtro, top, orderby)


def _cenario_set():
    """O mesmo cenário um mês antes (o gerar.py simulado roda em 13/10/2026: M-1 = Setembro/26)."""
    troca = {"202611": "202609", "202610": "202608", "202609": "202607"}
    fatos, metas, negs = _cenario()
    for l in fatos + metas + negs:
        for c in (CM.ANOMES, CM.META_ANOMES):
            if c in l:
                l[c] = troca[l[c]]
    return fatos, metas, negs


class TestGerar(unittest.TestCase):
    """gerar.main com o Datasphere simulado: payload.json e online.json byte a byte com e sem os fechamentos."""

    def _rodar(self, pasta: Path, sem_fechamentos: bool, *extra: str) -> tuple[int, list[str]]:
        cfg = SimpleNamespace(objeto=M.OBJ_META, space="TESTE", pasta_dados=pasta)
        log = logging.getLogger("gerar.teste")
        cons = ConsultaGerar(copy.deepcopy(DADOS), ConsultaFech(*_cenario_set()))
        self.cons = cons
        sem = mock.patch.object(gerar.fechamentos, "iniciar", side_effect=RuntimeError("desligado no teste")) \
            if sem_fechamentos else contextlib.nullcontext()
        with mock.patch.object(gerar, "carregar_config", return_value=cfg), \
                mock.patch.object(gerar, "Consulta", return_value=cons), \
                mock.patch.object(gerar, "configurar_log", return_value=log), \
                mock.patch.object(gerar.calendario, "agora", return_value=datetime(2026, 10, 13, 9, 28)), \
                mock.patch("sys.argv", ["gerar.py", "--saida", str(pasta), "--forcar", *extra]), \
                sem, contextlib.redirect_stdout(io.StringIO()), \
                self.assertLogs("gerar.teste", "INFO") as logs:
            codigo = gerar.main()
        return codigo, logs.output

    def test_payload_e_online_byte_a_byte(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            ca, _ = self._rodar(Path(a), sem_fechamentos=True)
            cb, logs = self._rodar(Path(b), sem_fechamentos=False)
            self.assertEqual((ca, cb), (0, 0))
            for nome in ("payload.json", "online.json"):
                self.assertEqual((Path(a) / nome).read_bytes(), (Path(b) / nome).read_bytes(), nome)
            self.assertFalse((Path(a) / M.ARQ_FECHAMENTOS).exists())
            fech = json.loads((Path(b) / M.ARQ_FECHAMENTOS).read_text(encoding="utf-8"))
            self.assertEqual([m["ANOMES"] for m in fech["MESES"]], ["202609", "202608", "202607"])
            self.assertEqual(fech["MESES"][0]["GC"]["G2"][0], [500.0, 153.5])
            self.assertTrue(any("fechamentos.json: consultas em" in m for m in logs), logs)

    def test_so_online_nao_roda(self):
        with tempfile.TemporaryDirectory() as d:
            self._rodar(Path(d), False, "--so-online")
            self.assertFalse((Path(d) / M.ARQ_FECHAMENTOS).exists())

    def test_segunda_rodada_reaproveita_m2_m3(self):
        with tempfile.TemporaryDirectory() as d:
            self._rodar(Path(d), False)
            primeiro = json.loads((Path(d) / M.ARQ_FECHAMENTOS).read_text(encoding="utf-8"))
            self.assertEqual(self.cons.fech.meses_consultados(), ["202607", "202608", "202609"])
            self._rodar(Path(d), False)
            self.assertEqual(self.cons.fech.meses_consultados(), ["202609"])
            segundo = json.loads((Path(d) / M.ARQ_FECHAMENTOS).read_text(encoding="utf-8"))
            self.assertEqual(segundo["MESES"][1:], primeiro["MESES"][1:])


FLASH = """# Flash de Vendas, digitado no teste
GC;Categoria;Real
G2;Refrigerantes;153,5
G3;Refrigerantes;82,4
AP;Refrigerantes;60,0
AN;Refrigerantes;4,0
BAND;Refrigerantes;299.5
G2;Cervejas;1.040,0
"""


class TestE18(unittest.TestCase):
    """Seção E18 do conferir: CSV do Flash, aceite, a parte com rede (simulada) e a do arquivo gravado."""

    def _flash(self, pasta: Path, texto=FLASH, anomes="202611", hoje=date(2026, 12, 8)) -> Path:
        arq = ct.arquivo_flash(anomes, hoje, pasta)
        arq.write_text(texto, encoding="utf-8")
        return arq

    def test_le_o_csv_do_flash(self):
        with tempfile.TemporaryDirectory() as d:
            com, dados = ct.ler_flash_mes(self._flash(Path(d)))
        self.assertEqual(com, "Flash de Vendas, digitado no teste")
        self.assertEqual(dados[("BAND", "VOL REFRIGERANTES")], 299.5)
        self.assertEqual(dados[("G2", "VOL CERVEJAS")], 1040.0)
        for ruim in ("GC;Real\nG2;1", "GC;Categoria;Real\nXX;Refrigerantes;1", "GC;Categoria;Real\nG2;Suco;1",
                     "GC;Categoria;Real\nG2;Refrigerantes;1\nG2;Refrigerantes;2"):
            with tempfile.TemporaryDirectory() as d, self.assertRaises(ct.ErroTelaSac):
                ct.ler_flash_mes(self._flash(Path(d), ruim))

    def test_aceite_com_tolerancia(self):
        _, obj, _ = _carga(ConsultaFech(*_cenario()))
        with tempfile.TemporaryDirectory() as d:
            _, flash = ct.ler_flash_mes(self._flash(Path(d)))
        linhas, ok, n = ct.aceite_flash(obj["MESES"][0]["GC"], M.INDICADORES_VOLUME, flash)
        self.assertEqual((ok, n), (5, 6))                    # G3 a 0,4 cx passa; Cervejas da G2 a 1.000 não
        self.assertEqual([l[0] for l in linhas], ["AN", "AP", "G2", "G2", "G3", "BAND"])
        self.assertEqual(linhas[3][5], "**DIVERGE**")

    def _estado(self):
        return {"gcs": list(M.GC_ORIGEM), "gc_da_rota": {"211": "G2", "212": "G2", "311": "G1", "511": "AP"},
                "linhas_cal": []}

    def test_parte_com_rede_e_anexo(self):
        rel = ct.Relatorio()
        with tempfile.TemporaryDirectory() as d:
            self._flash(Path(d))
            with mock.patch.object(ct, "consulta_volume", return_value=[]):
                ct.fechamentos_conferencia(rel, ConsultaFech(*_cenario()), self._estado(), date(2026, 12, 8), Path(d))
        txt = "\n".join(rel.linhas)
        self.assertNotIn("FALHA", txt)
        for t in ("E18a. Novembro/26 (M-1)", "E18b. Outubro/26 (M-2)", "E18c. Setembro/26 (M-3)",
                  "**DIVERGE — 5 de 6 células**", "sem Flash para este mês nesta data (`flash_mes_202610_2026-12-08.csv`)",
                  "| sem rota da meta | 9,0 |", "Gerência da meta fora do painel (código: Real dos 5 macros): ME 11,0",
                  "G2: EV1 3,0", "MAIS DE UMA gerência da meta no mês: **0**.", "1 rota(s) diferente(s): 311 (G3 -> G1)",
                  "Rotas do mês que não estão no painel de hoje (extintas, balcão e outras): 2 (512, A31)",
                  "| gerência | rota do cliente | rota da meta (Flash) |"):
            self.assertIn(t, txt)
        anexo = rel.anexos[ct.ARQ_E18]
        self.assertEqual([m["anomes"] for m in anexo["meses"]], ["202611", "202610", "202609"])
        self.assertEqual(anexo["meses"][0]["GC"]["G2"][0], [500.0, 153.5])
        self.assertEqual(anexo["meses"][0]["aceite"]["ok"], 5)

    def test_sem_a_coluna_no_metadata(self):
        class SemGc(ConsultaFech):
            def colunas(self, objeto):
                return [c for c in super().colunas(objeto) if c != M.COL_GC_META]
        rel = ct.Relatorio()
        ct.fechamentos_conferencia(rel, SemGc(*_cenario()), self._estado(), date(2026, 12, 8))
        self.assertIn("a E18 não pode ser calculada", "\n".join(rel.linhas))

    def test_parte_do_arquivo(self):
        _, obj, _ = _carga(ConsultaFech(*_cenario()))
        rel = ct.Relatorio()
        with mock.patch.object(ct, "consulta_volume", return_value=[]):
            ct.fechamentos_conferencia(rel, ConsultaFech(*_cenario()), self._estado(), date(2026, 12, 8))
        with tempfile.TemporaryDirectory() as d:
            pasta = Path(d)
            self._flash(pasta)
            (pasta / ct.ARQ_E18).write_text(json.dumps(rel.anexos[ct.ARQ_E18]), encoding="utf-8")
            (pasta / M.ARQ_FECHAMENTOS).write_text(json.dumps(obj), encoding="utf-8")
            (pasta / "relatorio_tendencia.md").write_text("# r\n\n## 9. Tempo das consultas\n", encoding="utf-8")
            ct.main_e18(pasta / M.ARQ_FECHAMENTOS, pasta, pasta / "payload.json", pasta)
            txt = (pasta / "relatorio_tendencia.md").read_text(encoding="utf-8")
        self.assertLess(txt.index("E18 (arquivo)"), txt.index("## 9. Tempo"))
        self.assertIn("**0** gerência x macro diferentes", txt)
        self.assertIn("Σ meta das rotas por GC_DA_ROTA = meta do GC (arredondamento de 1 casa por rota): sim", txt)
        self.assertIn("Aceite contra o Flash (arquivo gravado", txt)
        self.assertIn("Novembro/26 (consultado em 2026-12-08T11:51, 8 rotas)", txt)

    def test_mes_ant_cheio_do_payload(self):
        """A parte do arquivo lê a MES_ANT_CHEIO do payload (mesmo mês), pela gerência do DATA, e mostra a diferença."""
        _, obj, _ = _carga(ConsultaFech(*_cenario()))
        mes = obj["MESES"][0]
        ind = [*M.INDICADORES_CADERNO_VOL]
        refri = ind.index("VOL REFRIGERANTES")
        v211, v212 = [None] * len(ind), [None] * len(ind)
        v211[refri], v212[refri] = 100.0, 40.0                      # G2: 140 x 153,5 do arquivo
        payload = {"DATA": {"G2": {"SV.G2.1": ["211", "212"]}},
                   "MES_ANT_CHEIO": {"MES_LABEL": mes["MES_LABEL"], "IND_VOL": ind,
                                     "ROTAS": {"211": {"v": v211}, "212": {"v": v212}}}}
        por_gc = ct.mes_ant_cheio_por_gc(mes, payload)
        self.assertEqual(por_gc["G2"]["VOL REFRIGERANTES"], 140.0)
        self.assertEqual(por_gc["BAND"]["VOL REFRIGERANTES"], 140.0)
        rel = ct.Relatorio()
        ct._secao_mes_ant_cheio(rel, mes, payload)
        txt = "\n".join(rel.linhas)
        self.assertIn("| G2 | Refrigerantes | 140,0 | 153,5 | -13,5 |", txt)
        outro = dict(payload, MES_ANT_CHEIO=dict(payload["MES_ANT_CHEIO"], MES_LABEL="Outubro/26"))
        self.assertEqual(ct.mes_ant_cheio_por_gc(mes, outro), {})

    def test_arquivo_ausente(self):
        with tempfile.TemporaryDirectory() as d:
            ct.main_e18(Path(d) / M.ARQ_FECHAMENTOS, Path(d))
            self.assertIn("fechamentos.json não foi gravado",
                          (Path(d) / "relatorio_tendencia.md").read_text(encoding="utf-8"))

    def test_csv_do_flash_de_novembro_commitado(self):
        """O CSV que a Karen digitou em 08/12/2026 (Refrigerantes de Novembro/26): 16 gerências + BAND.

        Como a Karen digitou, a BAND é 2 cx maior que a soma das 16 (5.982.171 x 5.982.169): fica registrado aqui e
        no PR, sem mexer no número dela (o aceite é por gerência, e a BAND da E18 é a soma das 16)."""
        arq = ct.arquivo_flash("202611", date(2026, 12, 8))
        com, dados = ct.ler_flash_mes(arq)
        self.assertIn("digitado pela Karen em 08/12/2026 11:51", com)
        self.assertEqual(len(dados), 17)
        soma = sum(v for (g, _), v in dados.items() if g != "BAND")
        self.assertAlmostEqual(dados[("BAND", "VOL REFRIGERANTES")] - soma, 2.0)


if __name__ == "__main__":
    unittest.main()
