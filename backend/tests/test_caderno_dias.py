"""Caderno por dia de visita (gerador/caderno_dias.py) e a 2ª tentativa da CADERNO_ITENS (scripts/gerar.py)."""
import json
import logging
import re
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import gerar  # noqa: E402
from gerador import caderno_clientes as CC, caderno_dias as CD, mapeamento as M  # noqa: E402
from gerador.tipos import Calendario  # noqa: E402

CM = M.ColMeta
AG = M.AGRUPADORES_VOLUME["VOL REFRIGERANTES"]
REF = CC.POS_VOL["VOL REFRIGERANTES"]


def cal(dia, util=True, fech=False):
    return Calendario(hoje=dia, total_dias_uteis=22, dia_hoje=14, dia_ontem=13 if util else 14, semana_num=2,
                      semana_tipo="par", dia_semana="Sábado", mes_label="Dezembro/26", fechamento=fech,
                      ref=date(2026, 11, 1) if fech else None, data_ontem=date(2026, 12, 18))


SAB = cal(date(2026, 12, 19), util=False)


class Cons:
    """Responde só às consultas da meta do dia: {data: ({pv: valor}, {rota: valor})}."""

    def __init__(self, dados, falha=()):
        self.dados, self.falha, self.filtros = dados, falha, []

    def colunas(self, objeto):
        return [v for k, v in vars(CM).items() if not k.startswith("_") and isinstance(v, str)]

    def tipo(self, objeto, coluna):
        return "Edm.Date"

    def linhas(self, objeto, select, filtro=None, **kw):
        self.filtros.append((tuple(select), filtro))
        d = re.search(rf"{CM.DATA} eq ([0-9-]+)", filtro).group(1)
        if d in self.falha:
            raise RuntimeError("HTTP 500 (simulado)")
        cli, rota = self.dados.get(d, ({}, {}))
        chave, fonte = (CM.CLIENTE, cli) if CM.CLIENTE in select else (CM.META_ROTA, rota)
        return [{chave: str(k), CM.AGRUPADOR: AG, M.MEDIDA_META_DIA_CLIENTE: v} for k, v in fonte.items()]


DADOS = {"2026-12-21": ({1: 5.43, 2: 3, 9: -2}, {"111": 10, "AP-EV": 0}), "2026-12-24": ({2: 7}, {"111": -4, "112": 1}),
         "2026-12-22": ({1: 1}, {"111": 1}), "2026-12-23": ({1: 1}, {"111": 1})}


def payload(fech=False):
    return {"MES_LABEL": "Dezembro/26", "DATA_ONTEM": "2026-12-18", "DIA_SEMANA": "Sábado", "FECHAMENTO": fech,
            "DIAS": ["Seg", "Seg - Qui", "Ter", "", "Seg - Ter - Qua - Qui - Sex"],
            "VIRTUAIS_ROTAS": ["G1-EV"], "DATA": {"G1": {"SV.G1.1": {"111": {}}, "SV.G1.EV": {"G1-EV": {}}}},
            "CLIENTES_HOJE": {"111": [[2, "B", 0, 1, 1], [4, "D", 0, 3, 1]]},
            "CLIENT_ROSTER": {"111": [[1, "A", 0, 0, 0], [2, "B", 0, 1, 0], [3, "C", 0, 2, 0], [4, "D", 0, 3, 0],
                                      [5, "E", 0, 4, 0]]}}


def fontes(c=SAB, **kw):
    return SimpleNamespace(cal=c, caderno_clientes=CC.Dados(com_chave=False, cob={1: {CC.COB[0]}}, b2b_mes={2},
                                                           digitalizado={1: 1, 2: 0}, **kw))


class TestDatas(unittest.TestCase):
    def test_sabado_vai_para_a_semana_seguinte_e_pula_feriado(self):
        self.assertEqual({k: v and v.isoformat() for k, v in CD.datas(SAB).items()},
                         {"Seg": "2026-12-21", "Ter": "2026-12-22", "Qua": "2026-12-23", "Qui": "2026-12-24",
                          "Sex": None})                                    # 25/12 é feriado e 01/01 é outro mês

    def test_hoje_util_conta_para_o_proprio_dia(self):
        d = CD.datas(cal(date(2026, 12, 18)))
        self.assertEqual((d["Sex"], d["Seg"]), (date(2026, 12, 18), date(2026, 12, 21)))

    def test_feriado_no_meio_do_mes_vai_para_a_outra_semana(self):
        # 12/10/2026 (segunda) é feriado: a próxima segunda útil é 19/10
        self.assertEqual(CD.datas(cal(date(2026, 10, 9)))["Seg"], date(2026, 10, 19))


class TestGerar(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        logging.disable(logging.CRITICAL)
        self.addCleanup(logging.disable, logging.NOTSET)

    def _gera(self, cons, f=None, p=None):
        out = CD.gerar(cons, f or fontes(), p or payload(), self.dir, limite_s=20)
        arq = self.dir / "gc" / "dias_G1.json"
        return out, json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else None

    def test_arquivo(self):
        cons = Cons(DADOS)
        (gravados, avisos), d = self._gera(cons)
        self.assertEqual((gravados, avisos), (["dias_G1.json"], []))
        self.assertEqual([d[k] for k in CD.CARIMBO], ["Dezembro/26", "2026-12-18", "Sábado"])
        r = d["ROTAS"]["111"]
        self.assertEqual(set(r), {"1", "2", "3", "4", "5"})               # 4 só tem a visita de hoje
        self.assertEqual(r["4"], [0, None, {"Hj": []}])
        self.assertEqual(r["1"], [1 << 0, 1, {"Seg": [[REF, 5.4]]}])
        self.assertEqual(r["2"], [1 << CC.POS_COB[CC.B2B], 0, {"Seg": [[REF, 3.0]], "Qui": [[REF, 7.0]],
                                                                 "Hj": [[REF, 3.0]]}])
        self.assertEqual(r["3"], [0, None, {"Ter": []}])                  # com o dado e sem meta: nada a vender
        self.assertIsNone(r["5"][2]["Sex"])                               # sem data no mês: null, nunca []
        self.assertEqual(d["METAS"]["111"]["Seg"][REF], 10.0)
        self.assertEqual(d["METAS"]["111"]["Qui"][REF], -4.0)             # assinada, como o metaDia
        self.assertNotIn("G1-EV", d["ROTAS"])
        # a data e o dia de visita vão só no $filter
        for sel, f in cons.filtros:
            self.assertNotIn(CM.DATA, sel)
            self.assertEqual(f"contains({M.COL_DIA_VISITA_VENDA}," in f, CM.CLIENTE in sel)

    def test_dia_nao_util_traz_os_clientes_de_hoje(self):
        """Sábado: os clientes do CLIENTES_HOJE (nunca os da próxima visita), com a meta do próximo dia útil."""
        cons = Cons(DADOS)
        _, d = self._gera(cons)
        self.assertEqual((d["DIAS"]["Hj"], d["HOJE"]), ("2026-12-19", {"DIA": "Sab", "META": "2026-12-21"}))
        self.assertEqual({pv for pv, x in d["ROTAS"]["111"].items() if "Hj" in x[2]}, {"2", "4"})
        self.assertEqual(d["METAS"]["111"]["Hj"], d["METAS"]["111"]["Seg"])
        self.assertEqual(sum("'Sab'" in f for _, f in cons.filtros), 1)
        self.assertFalse([f for _, f in cons.filtros if "2026-12-19" in f])        # a do próprio sábado é zerada

    def test_dia_util_sem_o_dia_de_hoje_a_parte(self):
        cons = Cons({**DADOS, "2026-12-18": ({1: 1}, {"111": 1})})
        _, d = self._gera(cons, f=fontes(cal(date(2026, 12, 18))))
        self.assertNotIn("HOJE", d)
        self.assertNotIn("Hj", d["DIAS"])
        self.assertFalse([x for x in d["ROTAS"]["111"].values() if "Hj" in x[2]])

    def test_sem_proximo_dia_util_no_mes_a_meta_de_hoje_e_null(self):
        _, d = self._gera(Cons({}), f=fontes(cal(date(2027, 1, 31), util=False)))
        self.assertEqual(d["HOJE"], {"DIA": "Dom", "META": None})
        self.assertEqual(d["ROTAS"]["111"]["4"][2], {"Hj": None})

    def test_falha_nao_mantem_publicado_sem_o_dia_de_hoje(self):
        _, d = self._gera(Cons(DADOS))
        del d["DIAS"]["Hj"]
        (self.dir / "gc" / "dias_G1.json").write_text(json.dumps(d), encoding="utf-8")
        (gravados, _), novo = self._gera(Cons(DADOS, falha=("2026-12-24",)))
        self.assertEqual(gravados, ["dias_G1.json"])
        self.assertIn("Hj", novo["DIAS"])

    def test_falha_mantem_o_publicado_do_mesmo_dia(self):
        _, bom = self._gera(Cons(DADOS))
        (gravados, avisos), d = self._gera(Cons(DADOS, falha=("2026-12-21",)))
        self.assertEqual((gravados, d), ([], bom))
        self.assertTrue(any("2026-12-21" in a for a in avisos))

    def test_falha_com_publicado_de_outro_dia_sai_sem_a_meta(self):
        self._gera(Cons(DADOS), p={**payload(), "DATA_ONTEM": "2026-12-17"})
        (gravados, _), d = self._gera(Cons(DADOS, falha=("2026-12-21",)))
        self.assertEqual(gravados, ["dias_G1.json"])
        self.assertIsNone(d["ROTAS"]["111"]["1"][2]["Seg"])
        self.assertIsNone(d["METAS"]["111"]["Seg"])
        self.assertEqual(d["ROTAS"]["111"]["2"][2]["Qui"], [[REF, 7.0]])

    def test_data_sem_nenhum_valor_na_fonte_e_null(self):
        (_, avisos), d = self._gera(Cons({**DADOS, "2026-12-21": ({1: 0}, {"111": 0})}))
        self.assertIsNone(d["ROTAS"]["111"]["1"][2]["Seg"])
        self.assertEqual(len(avisos), 4)                                  # Seg e o Hj, que usa a meta da Seg

    def test_fechamento_e_sem_cobertura_nao_gravam(self):
        cons = Cons(DADOS)
        self.assertEqual(self._gera(cons, p=payload(fech=True)), (([], []), None))
        f = fontes()
        f.caderno_clientes = None
        (gravados, avisos), d = self._gera(cons, f=f)
        self.assertEqual((gravados, len(avisos), d, cons.filtros), ([], 1, None, []))


class TestSegundaTentativa(unittest.TestCase):
    """gerar._repete_itens: a CADERNO_ITENS que ficou fora é buscada mais uma vez, sozinha."""

    def _repete(self, dados, refeito=None):
        from gerador.tipos import Fontes
        f = mock.Mock(spec=Fontes, cal=SAB)
        carga = mock.Mock()
        carga.resultado.return_value = (dados, [] if dados else ["demorou"])
        log = mock.Mock()
        with mock.patch.object(gerar.fontes, "carregar_calendario", return_value=(SAB, [])), \
                mock.patch.object(gerar.caderno_itens, "iniciar", return_value=carga) as ini, \
                mock.patch.object(gerar.dataclasses, "replace", return_value=SimpleNamespace(avisos=[])) as rep, \
                mock.patch.object(gerar, "montar_payload", return_value=refeito):
            out = gerar._repete_itens(object(), f, SimpleNamespace(date=lambda: SAB.hoje), {"A": 1}, log)
        self.assertEqual(ini.call_count, 1)
        return out, rep, log

    def test_deu_certo_remonta(self):
        novo = {"A": 1, M.CHAVE_CADERNO_ITENS: {}}
        out, rep, _ = self._repete("dados", novo)
        self.assertIs(out, novo)
        self.assertEqual(rep.call_args.kwargs["caderno_itens"], "dados")

    def test_falhou_de_novo_fica_o_que_veio(self):
        out, _, log = self._repete(None)
        self.assertEqual(out, {"A": 1})
        self.assertTrue(log.warning.called)


if __name__ == "__main__":
    unittest.main()
