"""
Real e online de cobertura por OUTRA dimensão e com limiar de SKUs distintos (gerador/real_itens.py e a tabela
M.REAL_ITEM_CADERNO).

REGRA DA KAREN (15/12/2026), com o limiar corrigido em 16/12/2026 (era 4, do SAC "Real C Artd Ko 4 Skus"): no item
ARTD 3 SKUS a META continua a do agrupador 'Artd 5 Skus' da planilha, mas o Real e o online contam os clientes que
compraram **3 ou mais `CD_PRODUTO_Produto` distintos** cujo AGRUPADOR DA CHAVE DE META é 'Artd Ko'.

Cenário sintético, com códigos FICTÍCIOS: nada de cliente ou rota real; os nomes de agrupador são os do próprio
gerador/mapeamento.py (públicos).
"""
from __future__ import annotations

import contextlib
import io
import logging
import re
import tempfile
import unittest
from datetime import date
from pathlib import Path

from gerador import caderno_clientes as CC, caderno_itens as CI, itens_online as IO, real_itens
from gerador import mapeamento as M
from gerador.texto import data
from tests.test_caderno_itens import (AG_FINI, AG_SAB, AG_SPI, FATOS, NORMAL, OUTRA, OUT, SET, DIA, _cb, _carga,
                                      ConsultaItens, cal, _dia_pre)

CM = M.ColMeta
ITEM = "ARTD 3 SKUS"
REGRA = M.REAL_ITEM_CADERNO[ITEM]
AG_PLANILHA = M.ITENS_CADERNO_COB[ITEM]            # 'Artd 5 Skus': a META, que NÃO muda
HOJE, ONTEM = "2026-10-13", "2026-10-09"
EV = "EV1"


def _sku(anomes, dia, rota, pv, sku, cob=1, gcc=None, mag=None, online=False):
    """Uma linha de venda do item, na dimensão da META e com o SKU no groupby."""
    l = {CM.ANOMES: anomes, CM.DATA: dia, CM.ROTA: rota, CM.CLIENTE: f"{pv:010d}",
         CM.META_AGRUPADOR: REGRA.agrupador if mag is None else mag, CM.PRODUTO: sku,
         CM.GC_COMERCIAL: gcc, CM.SEGMENTO: "Boteco"}
    l[CM.COB_ONLINE if online else CM.COB_MES] = cob
    if online:
        l[CM.FONTE], l[CM.SITUACAO_PEDIDO] = "WF Online", "Inc. e Exp."
    return l


# 3 SKUs no PV 1 (conta), 2 no PV 2 (não conta), 3 na G112 no PV 3, 3 numa EV* no PV 9 (vai para a oculta) e 5
# SKUs de OUTRO agrupador da meta no PV 2 (não pode contar: a dimensão é a da regra)
SKUS = [
    *[_sku(OUT, "2026-10-05", NORMAL, 1, f"p{i}") for i in range(1, 4)],
    *[_sku(OUT, "2026-10-06", NORMAL, 2, f"p{i}") for i in range(1, 3)],
    *[_sku(OUT, "2026-10-06", NORMAL, 2, f"q{i}", mag="Outro Agrupador") for i in range(1, 6)],
    *[_sku(OUT, "2026-10-06", OUTRA, 3, f"p{i}") for i in range(1, 4)],
    *[_sku(OUT, "2026-10-06", EV, 9, f"p{i}", gcc="Gc. G1") for i in range(1, 4)],
    _sku(OUT, "2026-10-06", NORMAL, 4, "p1", cob=0),            # medida 0/1 zerada: não é compra
    # pré-venda do dia (2 SKUs: fica de fora) e setembro inteiro (3 SKUs no PV 1)
    *[_sku(OUT, DIA, NORMAL, 1, f"p{i}") for i in range(1, 3)],
    *[_sku(SET, "2026-09-03", NORMAL, 1, f"p{i}") for i in range(1, 4)],
]
# a META do item continua vindo do agrupador da planilha, na consulta de metas de sempre
METAS = [{CM.META_ANOMES: OUT, CM.META_ROTA: NORMAL, CM.META_AGRUPADOR: AG_PLANILHA, CM.META_COBERTURA: 3.0},
         {CM.META_ANOMES: OUT, CM.META_ROTA: OUTRA, CM.META_AGRUPADOR: AG_PLANILHA, CM.META_COBERTURA: 2.0}]
CENARIO = FATOS + SKUS + METAS


class TestTabela(unittest.TestCase):
    def test_a_regra_mora_num_lugar_so(self):
        self.assertEqual((REGRA.coluna, REGRA.agrupador, REGRA.skus), (CM.META_AGRUPADOR, "Artd Ko", 3))
        self.assertEqual(real_itens.itens(CI.COB), {ITEM: REGRA})
        self.assertEqual(CI.REGRAS_REAL, IO.REGRAS_REAL)
        self.assertEqual(CI.REGRAS_REAL, CC.REGRAS_REAL)

    def test_o_agrupador_da_planilha_sai_so_das_consultas_de_venda(self):
        """A META continua a de 'Artd 5 Skus' (lista das metas inteira); o Real/online não o usa em lugar nenhum."""
        self.assertIn(AG_PLANILHA, M.AGRUPADORES_CADERNO_ITENS_COB)          # metas
        self.assertNotIn(AG_PLANILHA, M.AGRUPADORES_VENDA_CADERNO_ITENS_COB)
        self.assertNotIn(AG_PLANILHA, M.AGRUPADORES_CADERNO_CLIENTES_COB)
        self.assertNotIn(AG_PLANILHA, IO.AGRUPADORES)
        # e o índice continua mapeando o agrupador da planilha (é o que casa a META com o item)
        self.assertEqual(M.item_caderno_cobertura(AG_PLANILHA), ITEM)

    def test_o_item_segue_nas_tabelas_de_indice_na_mesma_posicao(self):
        """Nenhuma posição se move: o front acha o item pelo nome, mas as tabelas só crescem no fim."""
        self.assertEqual(M.INDICADORES_CADERNO_ITENS_COB.index(ITEM), 3)
        self.assertEqual(CI.COB_AG, [k for k in M.ITENS_CADERNO_COB])        # o item continua na PRE_VENDA
        self.assertIn(ITEM, M.INDICADORES_CADERNO_COB)
        self.assertIn(ITEM, M.INDICADORES_CADERNO_CLIENTES_COB)


class TestContagem(unittest.TestCase):
    """As funções puras: o limiar de SKUs e a rota (EV* na oculta da gerência comercial)."""

    def _linhas(self, medida=CM.COB_MES):
        """As linhas que a consulta devolveria: o mês de referência, sem o dia da pré-venda, e **só a dimensão
        da regra** (ela vive no `$filter`, nunca no groupby — por isso as funções puras não a filtram)."""
        return [l for l in SKUS if l.get(CM.ANOMES) == OUT and l.get(CM.DATA) != DIA and medida in l
                and l.get(REGRA.coluna) == REGRA.agrupador]

    def test_limiar_de_skus(self):
        cob, ev = real_itens.pvs_por_rota(self._linhas(), REGRA, CM.COB_MES)
        self.assertEqual(cob.get(NORMAL), {1})          # o PV 2 tem 2 SKUs do item (e 5 de outro agrupador)
        self.assertEqual(cob.get(OUTRA), {3})
        self.assertEqual(ev, {"G1": {9}})               # a EV* vai para a oculta da gerência comercial
        self.assertEqual(cob.get(EV), {9})

    def test_um_sku_a_menos_tira_o_cliente(self):
        dois = [l for l in self._linhas() if not (l[CM.CLIENTE].endswith("1") and l[CM.PRODUTO] == "p3")]
        cob, _ = real_itens.pvs_por_rota(dois, REGRA, CM.COB_MES)
        self.assertNotIn(1, cob.get(NORMAL, set()))

    def test_por_cliente_ignora_a_rota(self):
        """O caderno do vendedor conta o cliente em QUALQUER rota: o PV 3 da G112 entra igual."""
        self.assertEqual(real_itens.pvs_por_cliente(self._linhas(), REGRA, CM.COB_MES), {1, 3, 9})


class TestChaveCadernoItens(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cons, (cls.d, cls.avisos) = _carga(CENARIO)
        cls.chave, cls.av = CI.chave(cls.d, cal(), [NORMAL, OUTRA, "151", "A42", "G1-EV"], {"G1-EV": "G1"},
                                    lambda r, cru, segs: cru)

    def _par(self, rota):
        i = self.chave["IND_COB"].index(ITEM)
        return self.chave["ROTAS"][rota]["c"][i]

    def test_meta_da_planilha_e_real_pela_regra_nova(self):
        self.assertEqual(self._par(NORMAL), [3, 1])    # meta de 'Artd 5 Skus'; só o PV com >= 3 SKUs
        self.assertEqual(self._par(OUTRA), [2, 1])
        self.assertEqual(self._par("151"), None)       # sem linha de meta: indisponível (R-INC-04)

    def test_a_oculta_das_ev_entra_com_meta_0(self):
        self.assertEqual(self._par("G1-EV"), [0, 1])

    def test_a_consulta_do_item(self):
        """A dimensão da META no $filter, o SKU no groupby e o agrupador da planilha em lugar nenhum."""
        suas = [c for c in self.cons.chamadas if CM.PRODUTO in c[1]]
        self.assertEqual(len(suas), 3)                 # mês, pré-venda e mês anterior inteiro
        for _, select, filtro in suas:
            self.assertIn(f"{REGRA.coluna} eq '{REGRA.agrupador}'", filtro)
            self.assertIn(M.FILTRO_SEM_NF_CANCELADA, filtro)
            self.assertNotIn(CM.AGRUPADOR, select)
            self.assertNotIn(f"'{AG_PLANILHA}'", filtro)
        # e a consulta genérica de cobertura dos itens não pede mais o agrupador da planilha
        generica = [c for c in self.cons.chamadas if CM.AGRUPADOR in c[1] and CM.COB_MES in c[1]][0]
        self.assertEqual(sorted(re.findall(rf"{CM.AGRUPADOR} eq '([^']*)'", generica[2])),
                         sorted(M.AGRUPADORES_VENDA_CADERNO_ITENS_COB))

    def test_o_produto_so_entra_no_groupby_do_item(self):
        """`CD_PRODUTO_Produto` multiplica as linhas: nenhuma outra consulta da rodada o leva."""
        for objeto, select, _ in self.cons.chamadas:
            if CM.PRODUTO in select:
                self.assertIn(CM.CLIENTE, select)
                self.assertNotIn(CM.AGRUPADOR, select)


class TestPreVendaEMesAnteriorInteiro(unittest.TestCase):
    """As duas chaves do Caderno seguem a MESMA regra (o item está no IND_COB das duas)."""

    def setUp(self):
        self.cons, (self.d, _) = _carga(CENARIO)

    def _acrescenta(self):
        pre = {"IND_VOL": [], "IND_COB": [], "ROTAS": {NORMAL: {"v": [], "c": []}, OUTRA: {"v": [], "c": []}}}
        cheio = {"IND_VOL": [], "IND_COB": [], "ROTAS": {NORMAL: {"v": [], "c": []}}}
        chave, _ = CI.chave(self.d, cal(), [NORMAL, OUTRA], {}, lambda r, cru, segs: cru)
        avisos = CI.acrescentar(pre, cheio, self.d, [NORMAL, OUTRA], {}, CI.disponiveis(chave),
                                lambda r, cru, segs: cru)
        return pre, cheio, avisos

    def test_a_pre_venda_do_dia_usa_o_limiar(self):
        pre, cheio, avisos = self._acrescenta()
        i = pre["IND_COB"].index(ITEM)
        self.assertEqual(pre["ROTAS"][NORMAL]["c"][i], 0)     # 2 SKUs no dia: ninguém atinge o limiar
        j = cheio["IND_COB"].index(ITEM)
        self.assertEqual(cheio["ROTAS"][NORMAL]["c"][j], 1)   # setembro inteiro: 3 SKUs no PV 1
        self.assertEqual(avisos, [])


class TestFalha(unittest.TestCase):
    """Falha na consulta do item: `null`, nunca a conta pelo agrupador da planilha no lugar."""

    @staticmethod
    def _so_o_item(select, filtro):
        return CM.PRODUTO in select

    def test_o_item_fica_null_e_o_resto_da_chave_segue(self):
        with self.assertLogs("gerador.caderno_itens", level=logging.WARNING) as reg:
            cons, (d, avisos) = _carga(CENARIO, falha=self._so_o_item)
        self.assertEqual(d.sem_real, {ITEM})
        self.assertTrue(any("null" in m for m in reg.output), reg.output)
        chave, _ = CI.chave(d, cal(), [NORMAL, OUTRA], {}, lambda r, cru, segs: cru)
        i, j = chave["IND_COB"].index(ITEM), chave["IND_COB"].index("SPRITE INDIVIDUAL")
        self.assertIsNone(chave["ROTAS"][NORMAL]["c"][i])      # o item sai null
        self.assertEqual(chave["ROTAS"][NORMAL]["c"][j], [3, 1])   # os outros itens continuam inteiros
        self.assertIsNotNone(chave["ROTAS"][NORMAL]["v"][0])
        self.assertEqual(avisos, [])                           # a chave NÃO fica fora do payload

    def test_so_a_pre_venda_falha(self):
        def falha(select, filtro):
            return CM.PRODUTO in select and f"{CM.DATA} eq {DIA}" in (filtro or "")

        cons, (d, _) = _carga(CENARIO, falha=falha)
        self.assertEqual((d.sem_real, d.pre_sem_real, d.cheio_sem_real), (set(), {ITEM}, set()))
        pre = {"IND_VOL": [], "IND_COB": [], "ROTAS": {NORMAL: {"v": [], "c": []}}}
        chave, _ = CI.chave(d, cal(), [NORMAL], {}, lambda r, cru, segs: cru)
        CI.acrescentar(pre, None, d, [NORMAL], {}, CI.disponiveis(chave), lambda r, cru, segs: cru)
        self.assertIsNone(pre["ROTAS"][NORMAL]["c"][pre["IND_COB"].index(ITEM)])


# ---------------------------------------------------------------- online de hoje e caderno do vendedor
class ConsultaSkus:
    """Datasphere simulado para o online dos itens e para o caderno do vendedor: filtra ANOMES, agrupador,
    dimensão da meta, ORIGEM_Pedido, FONTE, SITUACAO_Pedido e DATA_MOVIMENTO, e agrega pelo $select."""

    MEDIDAS = {CM.COB_MES, CM.COB_ONLINE, CM.VOL_ONLINE, CM.FATURAMENTO_ONLINE, CM.META_RECUPERAVEL,
               CM.META_NEG}
    OPS = {"gt": lambda a, b: a > b, "ge": lambda a, b: a >= b, "le": lambda a, b: a <= b,
           "eq": lambda a, b: a == b}

    def __init__(self, linhas, falha=None):
        self.fatos, self.chamadas, self.falha = list(linhas), [], falha

    def colunas(self, objeto):
        if objeto == M.OBJ_BASE_CLIENTE:
            from gerador.mapeamento import ColBase
            return [v for k, v in vars(ColBase).items() if not k.startswith("_") and isinstance(v, str)]
        return [v for k, v in vars(CM).items() if not k.startswith("_") and isinstance(v, str)] + [CM.PRODUTO]

    def tipo(self, objeto, coluna):
        return "Edm.Date" if coluna == CM.DATA else None

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        self.chamadas.append((objeto, tuple(select), filtro))
        if self.falha and self.falha(select, filtro):
            raise RuntimeError("HTTP 500 (simulado)")
        # os dois termos compostos do gerador têm `ne` e `or` dentro: o simulado não os interpreta (as linhas
        # do cenário não têm FONTE nem NF_STATUS no mês), como os outros Datasphere simulados dos testes
        f = (filtro or "").replace(M.FILTRO_PEDIDOS_ONLINE, "").replace(M.FILTRO_SEM_NF_CANCELADA, "")
        medidas = [c for c in select if c in self.MEDIDAS]
        termos = {col: re.findall(rf"{col} eq '([^']*)'", f)
                  for col in (CM.AGRUPADOR, CM.META_AGRUPADOR, CM.ORIGEM_PEDIDO, CM.FONTE, CM.SITUACAO_PEDIDO)}
        anomes = re.search(r"\bANOMES_REF eq '(\d{6})'", f)
        datas = re.findall(rf"{CM.DATA} (gt|ge|le|eq) ([0-9-]+)", f)
        out: dict = {}
        for l in self.fatos:
            if anomes and l.get(CM.ANOMES) != anomes.group(1):
                continue
            if any(v and l.get(col) not in v for col, v in termos.items()):
                continue
            if not all(data(l.get(CM.DATA)) and self.OPS[op](data(l.get(CM.DATA)), date.fromisoformat(v))
                       for op, v in datas):
                continue
            if all(l.get(m) in (None, "") for m in medidas):
                continue
            dims = tuple(l.get(c) for c in select if c not in self.MEDIDAS)
            a = out.setdefault(dims, {**{c: l.get(c) for c in select if c not in self.MEDIDAS},
                                      **{m: None for m in medidas}})
            for m in medidas:
                if l.get(m) not in (None, ""):
                    a[m] = (a[m] or 0.0) + float(l[m])
        return list(out.values())

    def em_paralelo(self, tarefas):
        return {n: self.linhas(*a) for n, a in tarefas.items()}


ONLINE = [
    *[_sku(OUT, HOJE, NORMAL, 1, f"p{i}", online=True) for i in range(1, 4)],     # 3 SKUs hoje: conta
    *[_sku(OUT, HOJE, NORMAL, 2, f"p{i}", online=True) for i in range(1, 3)],     # 2 SKUs: não conta
    *[_sku(OUT, ONTEM, NORMAL, 5, f"p{i}", online=True) for i in range(1, 4)],    # dia fechado: fora
    {CM.ANOMES: OUT, CM.DATA: HOJE, CM.ROTA: NORMAL, CM.CLIENTE: "0000000004", CM.AGRUPADOR: AG_SPI,
     CM.COB_ONLINE: 1, CM.FONTE: "WF Online", CM.SITUACAO_PEDIDO: "Inc. e Exp."},
]


class TestOnline(unittest.TestCase):
    def setUp(self):
        self.cons = ConsultaSkus(ONLINE)
        self.carga = IO.iniciar(self.cons, OUT, date(2026, 10, 9), ["Gc. G1"], None, limite_s=30)

    def test_o_online_do_item_pela_regra_nova(self):
        d, avisos = self.carga.resultado()
        chave, av = IO.chave(d)
        self.assertEqual(avisos + av, [])
        self.assertEqual(chave["clientes"][NORMAL][ITEM], [1])      # só o PV com >= 3 SKUs hoje
        self.assertEqual(chave["clientes"][NORMAL]["SPRITE INDIVIDUAL"], [4])

    def test_a_consulta_leva_o_corte_do_dia_e_a_dimensao_da_meta(self):
        self.carga.resultado()
        sua = [c for c in self.cons.chamadas if CM.PRODUTO in c[1]][0]
        self.assertIn(f"{REGRA.coluna} eq '{REGRA.agrupador}'", sua[2])
        self.assertIn("FONTE eq 'WF Online'", sua[2])
        self.assertIn(f"{CM.DATA} gt 2026-10-09", sua[2])
        self.assertIn(CM.COB_ONLINE, sua[1])
        self.assertNotIn(CM.DATA, sua[1])                          # a data só no $filter

    def test_falha_tira_a_chave_inteira(self):
        """Em `clientes` não existe `null` por item: um item ausente seria lido como "ninguém pediu hoje"."""
        cons = ConsultaSkus(ONLINE, falha=lambda select, filtro: CM.PRODUTO in select)
        d, avisos = IO.iniciar(cons, OUT, date(2026, 10, 9), ["Gc. G1"], None, limite_s=30).resultado()
        self.assertIsNone(d)
        self.assertTrue(avisos and M.CHAVE_ITENS_ONLINE in avisos[0], avisos)


CLIENTES = [
    *[_sku(OUT, "2026-10-05", NORMAL, 1, f"p{i}") for i in range(1, 4)],
    *[_sku(OUT, "2026-10-06", OUTRA, 2, f"p{i}") for i in range(1, 3)],
    {CM.ANOMES: OUT, CM.DATA: "2026-10-05", CM.ROTA: NORMAL, CM.CLIENTE: "0000000002",
     CM.AGRUPADOR: AG_FINI, CM.COB_MES: 1},
    {CM.ANOMES: OUT, CM.DATA: "2026-10-13", CM.ROTA: NORMAL, CM.CLIENTE: "0000000001",
     CM.AGRUPADOR: AG_SAB, CM.META_RECUPERAVEL: 5.0},
]


class TestCadernoClientes(unittest.TestCase):
    def test_o_bit_do_item_no_cobertos(self):
        cons = ConsultaSkus(CLIENTES)
        d, avisos = CC.iniciar(cons, cal(), ["Gc. G1"], None, limite_s=30).resultado()
        self.assertEqual(avisos, [])
        self.assertIn(ITEM, d.cob[1])              # 3 SKUs: o cliente já comprou o item no mês
        self.assertNotIn(ITEM, d.cob.get(2, set()))   # 2 SKUs
        self.assertIn("FINI", d.cob[2])            # os itens de sempre continuam
        # a consulta por cliente do item não leva rota no groupby (o cliente conta em qualquer rota)
        sua = [c for c in cons.chamadas if CM.PRODUTO in c[1]][0]
        self.assertNotIn(CM.ROTA, sua[1])
        self.assertIn(f"{REGRA.coluna} eq '{REGRA.agrupador}'", sua[2])

    def test_falha_tira_a_chave_inteira(self):
        """O `cobertos` é um bitmask e o item está no MEIO de IND_COB: um bit 0 seria a regra antiga calada."""
        cons = ConsultaSkus(CLIENTES, falha=lambda select, filtro: CM.PRODUTO in select)
        d, avisos = CC.iniciar(cons, cal(), ["Gc. G1"], None, limite_s=30).resultado()
        self.assertIsNone(d)
        self.assertTrue(avisos and M.CHAVE_CADERNO_CLIENTES in avisos[0], avisos)



# ---------------------------------------------------------------- a seção E22 do conferir (sem rede)
# O export do SAC do item, como ele sai (vírgula, BOM, célula vazia = 0, apêndice no fim). Rotas e supervisões
# FICTÍCIAS, com os nomes de medida do SAC.
SAC_CSV = (
    "﻿Nivel,Nome,Superior,Meta C Artd Ko 4 Skus,Real C Artd Ko 4 Skus,Hoje C Artd Ko 4 Skus,"
    "Dif C Artd Ko 4 Skus\n"
    f"Rota,{NORMAL},Gc. G1,3,1,,-2\n"
    f"Rota,{OUTRA},Gc. G1,2,,,-2\n"
    "Supervisão,Sv. G1. 1,Gc. G1,5,1,,-4\n"
    "\n"
    "Informações técnicas,,,,,,\n"
)
DIA_SAC = date(2026, 10, 13)


class TestConferirE22(unittest.TestCase):
    """A seção E22: o leitor do export do SAC, o aceite por rota e por supervisão e a parte do payload.

    Só contagens, totais e códigos de rota, supervisão e gerência — nunca nome nem código de cliente.
    """

    @classmethod
    def setUpClass(cls):
        from tests.test_caderno_itens import _payload
        from tests.test_conferir import conferir_tendencia as ct
        cls.ct = ct
        cls.medidas = ct.MEDIDAS_SAC_REAL_ITEM[ITEM]
        cls.p = _payload()[1]

    def _sac(self, texto=SAC_CSV):
        pasta = Path(tempfile.mkdtemp())
        arq = pasta / self.ct.ARQ_SAC_REAL_ITEM[ITEM].format(d=DIA_SAC)
        arq.write_bytes(texto.encode("utf-8"))
        return pasta, arq

    def _aceite(self, por_rota, texto=SAC_CSV):
        pasta, _ = self._sac(texto)
        rel = self.ct.Relatorio()
        with contextlib.redirect_stdout(io.StringIO()):
            resumo = self.ct._aceite_sac_item(rel, ITEM, por_rota, {NORMAL: "SV.G1.1", OUTRA: "SV.G1.1"},
                                              DIA_SAC, pasta)
        return rel.texto("teste"), resumo

    def _secao(self, payload, ref=None):
        rel = self.ct.Relatorio()
        with contextlib.redirect_stdout(io.StringIO()):
            self.ct.secao_real_itens_payload(rel, payload, None, ref, Path(tempfile.mkdtemp()))
        return rel.texto("teste")

    def test_le_o_export_como_o_sac_exporta(self):
        _, arq = self._sac()
        d = self.ct.ler_export_sac_item(arq, self.medidas)
        self.assertEqual(sorted(d), [("rota", NORMAL), ("rota", OUTRA), ("sv", "SV.G1.1")])
        self.assertEqual(d[("rota", NORMAL)], {"meta": 3.0, "real": 1.0, "hoje": None})
        self.assertIsNone(d[("rota", OUTRA)]["real"])        # célula VAZIA: o aceite a lê como 0
        self.assertEqual(d[("sv", "SV.G1.1")]["meta"], 5.0)  # 'Sv. G1. 1' -> SV.G1.1

    def test_export_sem_a_coluna_da_medida(self):
        _, arq = self._sac(SAC_CSV.replace("Real C Artd Ko 4 Skus", "Outra Coisa"))
        with self.assertRaises(self.ct.ErroTelaSac):
            self.ct.ler_export_sac_item(arq, self.medidas)

    def test_aceite_bate_celula_a_celula(self):
        txt, resumo = self._aceite({NORMAL: [3.0, 1, 0], OUTRA: [2.0, 0, 0]})
        self.assertEqual(resumo["rotas_diferentes"], 0)
        self.assertEqual(resumo["svs_diferentes"], 0)       # 3 + 2 = 5 de Meta e 1 + 0 = 1 de Real
        self.assertNotIn("DIVERGE", txt)
        self.assertFalse(resumo["com_online"])
        self.assertIn("export sem online", txt)

    def test_aceite_acusa_um_cliente_de_diferenca(self):
        """Tolerância 0: um cliente a mais no Real já é DIVERGE (na rota e na supervisão)."""
        txt, resumo = self._aceite({NORMAL: [3.0, 2, 0], OUTRA: [2.0, 0, 0]})
        self.assertEqual(resumo["rotas_diferentes"], 1)
        self.assertEqual(resumo["svs_diferentes"], 1)
        self.assertIn("DIVERGE", txt)

    def test_aceite_confere_o_online_quando_o_export_tem_a_coluna(self):
        com_hoje = SAC_CSV.replace(f"Rota,{NORMAL},Gc. G1,3,1,,-2", f"Rota,{NORMAL},Gc. G1,3,1,1,-2")
        txt, resumo = self._aceite({NORMAL: [3.0, 1, 1], OUTRA: [2.0, 0, 0]}, com_hoje)
        self.assertTrue(resumo["com_online"])
        self.assertEqual(resumo["rotas_diferentes"], 0)
        self.assertIn("conferida abaixo", txt)

    def test_sem_o_arquivo_do_dia(self):
        rel = self.ct.Relatorio()
        with contextlib.redirect_stdout(io.StringIO()):
            resumo = self.ct._aceite_sac_item(rel, ITEM, {}, {}, DIA_SAC, Path(tempfile.mkdtemp()))
        self.assertIsNone(resumo)
        self.assertIn("sem tela do SAC para o", rel.texto("teste"))

    def test_rota_do_export_fora_da_chave(self):
        txt, resumo = self._aceite({NORMAL: [3.0, 1, 0]})
        self.assertIn("rota fora da chave", txt)
        self.assertEqual(resumo["rotas_diferentes"], 1)

    def test_a_secao_do_payload_traz_a_regra_e_o_item(self):
        txt = self._secao(self.p)
        self.assertIn(M.rotulo_item_caderno(ITEM), txt)
        self.assertIn(REGRA.coluna, txt)
        self.assertIn(f">= {REGRA.skus} SKUs", txt)
        self.assertIn(AG_PLANILHA, txt)              # a META continua a do agrupador da planilha
        self.assertIn("resíduo do Real", txt)

    def _ref(self, extra_band=0.0):
        """Um `e22_real_itens.json` que casa com a chave do payload, mais UMA rota que a chave tem como `null`.

        É o caso real de 15/12/2026: a consulta direta acha Real em rota sem LINHA de meta do item, onde a regra de
        sempre dos itens de cobertura deixa o item indisponível e o Real não entra na chave.
        """
        ch = self.p[M.CHAVE_CADERNO_ITENS]
        i = ch["IND_COB"].index(ITEM)
        por_rota, nula = {}, None
        for r, vals in ch["ROTAS"].items():
            par = ((vals or {}).get("c") or [None] * len(ch["IND_COB"]))[i]
            if par is None:
                nula = nula or r
            else:
                por_rota[r] = [par[0] or 0.0, par[1] or 0, 0]
        self.assertIsNotNone(nula, "a fixture precisa de uma rota com o item null")
        por_rota[nula] = [0.0, 2, 0]                      # Real na rota que a chave não traz
        real = sum(b[1] for b in por_rota.values())
        return nula, {"hoje": "2026-12-15", "itens": {ITEM: {
            "por_rota": por_rota, "por_gc": {"BAND": [0.0, real + extra_band, 0]}, "ev": {}}}}

    def test_o_residuo_do_real_e_explicado_rota_a_rota(self):
        nula, ref = self._ref()
        txt = self._secao(self.p, ref)
        self.assertIn("com diferença de Meta ou Real: **0**", txt)     # as rotas comuns batem exatamente
        self.assertIn("O resíduo vem das rotas fora da chave", txt)
        self.assertIn(nula, txt)
        self.assertNotIn("ATENÇÃO", txt)

    def test_residuo_sem_explicacao_vira_atencao(self):
        _, ref = self._ref(extra_band=5)
        self.assertIn("ATENÇÃO", self._secao(self.p, ref))

    def test_a_secao_nao_quebra_sem_a_chave_nem_sem_payload(self):
        sem = {k: v for k, v in self.p.items() if k != M.CHAVE_CADERNO_ITENS}
        self.assertIn(M.CHAVE_CADERNO_ITENS, self._secao(sem))
        self.assertIn("sem dados", self._secao(None))

    def test_so_codigos_de_rota_supervisao_e_gerencia(self):
        txt = self._secao(self.p)
        pvs = {str(c[0]) for rs in self.p["CLIENT_ROSTER"].values() for c in rs}
        self.assertTrue(pvs)
        self.assertEqual([pv for pv in pvs if pv in txt], [])
        for nome in {c[1] for rs in self.p["CLIENT_ROSTER"].values() for c in rs}:
            if len(nome) > 4:
                self.assertNotIn(nome, txt, nome)

class TestValidacaoItens(unittest.TestCase):
    """O aviso da pré-venda casa item com valor pela POSIÇÃO: a tabela passada ao `_soma_item` tem de ser a INTEIRA.

    O B2B está no MEIO da `IND_COB` da CADERNO_ITENS e NÃO entra na PRE_VENDA: uma lista filtrada desalinharia tudo
    o que vem depois dele e o "mês" de um item sairia o de outro (achado de 15/12/2026, com dado real: o Real novo
    do ARTD 3 SKUS virou o "mês" do SKYY e o aviso disparou sem motivo).
    """

    def test_o_mes_de_cada_item_e_o_dele(self):
        from gerador import validacao as V
        from tests.test_caderno_itens import _payload
        p = _payload()[1]
        ch, pre = p[M.CHAVE_CADERNO_ITENS], p[M.CHAVE_PRE_VENDA]
        self.assertTrue(V._pre_venda_no_mes_ref(p))          # senão a comparação nem roda
        ind = ch["IND_COB"]
        self.assertLess(ind.index(M.ITEM_CADERNO_B2B), ind.index(ITEM))   # o B2B no meio é o que desalinha
        i_item, i_skyy = ind.index(ITEM), ind.index("SKYY")
        j_skyy = pre["IND_COB"].index("SKYY")
        for vals in ch["ROTAS"].values():
            if vals.get("c"):
                vals["c"][i_item] = [1, 0]                   # o item logo antes do SKYY, sem Real no mês
                vals["c"][i_skyy] = [1, 1]                   # SKYY com 1 cliente no mês
        for vals in pre["ROTAS"].values():
            if vals.get("c"):
                vals["c"][j_skyy] = 0
        primeira = next(v for v in pre["ROTAS"].values() if v.get("c"))
        primeira["c"][j_skyy] = 1                            # 1 no dia <= 1 no mês: nada a avisar
        erros, avisos = V._caderno_itens(p)
        self.assertEqual(erros, [])
        self.assertEqual([a for a in avisos if "pré-venda do item maior" in a], [])


if __name__ == "__main__":
    unittest.main()
