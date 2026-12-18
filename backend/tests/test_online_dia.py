"""
O online só com os pedidos DEPOIS do último dia útil fechado (decisão da Karen, 04/12/2026), sem rede.

Confere o termo novo do $filter (`fontes.filtro_online_depois`) em cada caso de calendário — dia útil comum,
segunda, dia seguinte a feriado, sábado, fechamento e DATA_ONTEM nulo —, que ele entra SÓ na consulta de vendas
(as linhas Basis e Meta NEG continuam inteiras) e que, com o Datasphere aplicando o filtro, o online fica só com
os pedidos do período aberto.
"""
import copy
import logging
import unittest
import unittest.mock
from datetime import date, datetime

from gerador import caderno, fontes, itens_online
from gerador import mapeamento as M
from gerador.online import montar_online
from gerador.payload import montar_payload
from gerador.tipos import Online
from tests.test_fontes import CC, CM, DADOS, ConsultaFalsa, _cliente, _meta, _venda, _vr

TERMO = f"({CM.FONTE} ne 'WF Online' or {CM.DATA} gt "


def _cal(*linhas, total=22):
    """Linhas do calendário do Datasphere: (data, nº do dia útil)."""
    return [{CC.DATA: d, CC.DIAS_UTEIS_MES: total, CC.DIA_UTIL: n, CC.DIAS_RESTANTES: total - n}
            for d, n in linhas]


def _on(pv, ag, dia, vol_on, fonte="WF Online"):
    """Linha 'WF Online' (pedido do dia `dia`)."""
    return dict(_venda(pv, ag, on=1, vol_on=vol_on), **{CM.DATA: dia, "_fonte": fonte})


def _basis(pv, ag, dia, vol):
    return dict(_venda(pv, ag, cob=1, vol=vol), **{CM.DATA: dia, "_fonte": "Basis"})


class ConsultaOnline(ConsultaFalsa):
    """ConsultaFalsa que também aplica o termo novo: a linha '_fonte' == 'WF Online' só passa com
    DATA_MOVIMENTO depois do corte (o servidor faz isso no $filter)."""

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        if objeto == M.OBJ_META and CM.COB_ONLINE in select and filtro and TERMO in filtro:
            corte = filtro.split(TERMO)[1].split(")")[0].strip().strip("'")[:10]
            guardado = self.dados["vendas"]
            try:
                self.dados["vendas"] = [l for l in guardado if l.get("_fonte") != "WF Online"
                                        or str(l.get(CM.DATA))[:10] > corte]
                return super().linhas(objeto, select, filtro, top, orderby)
            finally:
                self.dados["vendas"] = guardado
        return super().linhas(objeto, select, filtro, top, orderby)


class ConsultaSemMetaDoMes(ConsultaOnline):
    """Nenhuma gerência com META_VOLUME/META_COBERTURA do mês de hoje: força o fechamento."""

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        if objeto == M.OBJ_META and CM.META_COBERTURA in select and "ANOMES_REF_Chave_Meta_SAP eq '2026" in (
                filtro or "") and "eq '202611'" not in (filtro or ""):
            return []
        return super().linhas(objeto, select, filtro, top, orderby)


def _dados(cal_linhas, hoje: str, ontem: str, antes: str):
    """Rota 111 (G1) com um pedido online de hoje, um de `ontem` e um faturado (Basis) em `antes`."""
    d = copy.deepcopy(DADOS)
    d[M.OBJ_CALENDARIO] = list(cal_linhas)
    d[M.OBJ_BASE_CLIENTE] = [_cliente(1, "111", "A", "Boteco", "Seg", True),
                             _cliente(2, "111", "B", "Boteco", "Seg", True)]
    d["vendas"] = [_basis(1, "Refrigerantes", antes, 10.0),
                   _on(1, "Refrigerantes", hoje, 5.0),
                   _on(2, "Refrigerantes", ontem, 7.0)]
    d["vol_real"] = [_vr(1, "Refrigerantes", "Acertado", 10.0, rota="111")]
    d["metas"] = [_meta("Refrigerantes", cob="2", vol="120.0")]
    d["meta_neg"] = []
    d["meta_dia"] = []
    d["comodato"] = []
    return d


def _vendas(cons):
    """As chamadas da consulta de vendas do mês: cobertura do MÊS e do online no mesmo $select.

    Desde 09/12/2026 a consulta do online dos itens da planilha (itens_online.py, chave `itensCaderno`)
    também traz COB_ONLINE, mas sem a COB_MES: ela fica fora daqui (tests/test_itens_online.py confere os
    filtros dela, que são os mesmos).
    """
    return [c for c in cons.chamadas
            if c[0] == M.OBJ_META and CM.COB_ONLINE in c[1] and CM.COB_MES in c[1]]


class TestFiltroOnlineDepois(unittest.TestCase):
    """A função pura: o literal segue o tipo do $metadata e None desliga o termo."""

    def _cons(self, tipo):
        return ConsultaFalsa({}, tipo_data=tipo)

    def test_edm_date(self):
        self.assertEqual(fontes.filtro_online_depois(self._cons("Edm.Date"), date(2026, 12, 3)),
                         "(FONTE ne 'WF Online' or DATA_MOVIMENTO gt 2026-12-03)")

    def test_datetime(self):
        self.assertEqual(fontes.filtro_online_depois(self._cons("Edm.DateTimeOffset"), date(2026, 12, 3)),
                         "(FONTE ne 'WF Online' or DATA_MOVIMENTO gt 2026-12-03T00:00:00Z)")

    def test_texto(self):
        cons = self._cons("Edm.String")
        cons._formato_data = "%Y%m%d"
        self.assertEqual(fontes.filtro_online_depois(cons, date(2026, 12, 3)),
                         "(FONTE ne 'WF Online' or DATA_MOVIMENTO gt '20261203')")

    def test_sem_data_ontem(self):
        self.assertIsNone(fontes.filtro_online_depois(self._cons("Edm.Date"), None))

    def test_so_a_fonte_online(self):
        """O termo nunca toca as linhas Basis (cobertura e compras do mês) nem as Meta NEG."""
        termo = fontes.filtro_online_depois(self._cons("Edm.Date"), date(2026, 12, 3))
        self.assertTrue(termo.startswith(f"({CM.FONTE} ne 'WF Online' or "))


class TestCortePorCalendario(unittest.TestCase):
    """O corte em cada caso de calendário, pelo DATA_ONTEM que a própria rodada monta."""

    def _roda(self, hoje: date, cal_linhas, classe=ConsultaOnline, ontem="2026-12-03", antes="2026-12-02"):
        cons = classe(_dados(cal_linhas, hoje.isoformat(), ontem, antes))
        f = fontes.carregar(cons, datetime.combine(hoje, datetime.min.time().replace(hour=10)))
        return cons, f

    def _corte(self, cons):
        filtros = [c[2] for c in _vendas(cons)]
        self.assertTrue(filtros, "nenhuma consulta de vendas")
        cortes = {c.split(TERMO)[1].split(")")[0] if TERMO in c else None for c in filtros}
        self.assertEqual(len(cortes), 1, f"cortes diferentes entre as consultas de vendas: {cortes}")
        return cortes.pop()

    def test_dia_util_comum(self):
        # sexta 04/12/2026: o último dia útil fechado é a quinta 03/12 -> só os pedidos de hoje ficam
        cons, f = self._roda(date(2026, 12, 4), _cal(("2026-12-03", 3), ("2026-12-04", 4)))
        self.assertEqual(f.cal.data_ontem, date(2026, 12, 3))
        self.assertEqual(self._corte(cons), "2026-12-03")

    def test_segunda_pega_o_fim_de_semana(self):
        # segunda 07/12/2026: o corte é a sexta 04/12, então sábado, domingo e segunda ficam
        cons, f = self._roda(date(2026, 12, 7), _cal(("2026-12-04", 4), ("2026-12-07", 5)))
        self.assertEqual(f.cal.data_ontem, date(2026, 12, 4))
        self.assertEqual(self._corte(cons), "2026-12-04")

    def test_dia_seguinte_a_feriado(self):
        # terça 13/10/2026 (12/10 é feriado): o corte é a sexta 09/10, então o feriado e hoje ficam
        cons, f = self._roda(date(2026, 10, 13), _cal(("2026-10-13", 8), total=21),
                             ontem="2026-10-12", antes="2026-10-09")
        self.assertEqual(f.cal.data_ontem, date(2026, 10, 9))
        self.assertEqual(self._corte(cons), "2026-10-09")

    def test_sabado(self):
        # sábado 05/12/2026 (rodada manual, antecipação): o DATA_ONTEM é a sexta 04/12, mas o corte do online
        # recua um dia útil (quinta 03/12), então a sexta (pedidos ainda não faturados) e o sábado ficam
        cons, f = self._roda(date(2026, 12, 5), [])
        self.assertEqual(f.cal.data_ontem, date(2026, 12, 4))
        self.assertEqual(self._corte(cons), "2026-12-03")

    def test_sabado_com_calendario_do_datasphere(self):
        # sábado 19/12/2026 com a linha do calendário repetindo o dia útil da sexta
        cons, f = self._roda(date(2026, 12, 19), _cal(("2026-12-18", 14), ("2026-12-19", 14)),
                             ontem="2026-12-18", antes="2026-12-17")
        self.assertEqual(f.cal.data_ontem, date(2026, 12, 18))
        self.assertFalse(f.cal.hoje_util)
        self.assertEqual(self._corte(cons), "2026-12-17")

    def test_sabado_so_online(self):
        # rodada só-online do sábado 19/12/2026: corte pelo calendário local, também na quinta 17/12
        cons = ConsultaOnline(_dados([], "2026-12-19", "2026-12-18", "2026-12-17"))
        fontes.carregar(cons, datetime(2026, 12, 19, 10), so_online=True)
        self.assertEqual(self._corte(cons), "2026-12-17")

    def test_fechamento_corta_no_ultimo_dia_util_do_mes_de_referencia(self):
        # 01/12/2026 (1º dia útil): o painel mostra Novembro/26 e o corte é o último dia útil dele (30/11),
        # então TODO o mês novo fica 'dentro' e o online não muda
        cons, f = self._roda(date(2026, 12, 1), _cal(("2026-12-01", 1)), classe=ConsultaSemMetaDoMes)
        self.assertTrue(f.cal.fechamento)
        self.assertEqual(f.cal.data_ontem, date(2026, 11, 30))
        self.assertEqual(self._corte(cons), "2026-11-30")
        # as duas consultas do fechamento (mês de referência e só-pedidos-de-hoje) levam o mesmo termo
        self.assertEqual(len(_vendas(cons)), 2)


class TestSemDataOntem(unittest.TestCase):
    """DATA_ONTEM nulo (desconhecido): fica o filtro de situação de sempre, com aviso no log — nunca outra conta."""

    def test_sem_termo_no_filtro(self):
        dados = _dados(_cal(("2026-12-04", 4)), "2026-12-04", "2026-12-03", "2026-12-02")
        cons = ConsultaOnline(dados)
        fontes.carregar_vendas(cons, "202612", ["Gc. G1"], None,
                               Online(atualizado_em=datetime(2026, 12, 4, 10, 0, 0)), data_ontem=None)
        filtros = [c[2] for c in _vendas(cons)]
        self.assertTrue(filtros)
        self.assertTrue(all(TERMO not in f for f in filtros))
        self.assertTrue(all(M.FILTRO_PEDIDOS_ONLINE in f for f in filtros))

    def test_aviso_no_log(self):
        with self.assertLogs("gerador.fontes", level=logging.WARNING) as reg:
            fontes._avisa_sem_data_ontem(None)
        self.assertTrue(any("DATA_ONTEM" in m for m in reg.output))

    def test_com_data_ontem_sem_aviso(self):
        log = logging.getLogger("gerador.fontes")
        with unittest.mock.patch.object(log, "warning") as aviso:
            fontes._avisa_sem_data_ontem(date(2026, 12, 3))
        aviso.assert_not_called()


class TestSoAConsultaDeVendas(unittest.TestCase):
    """Nenhuma outra consulta muda: o termo só aparece onde o online é lido."""

    @classmethod
    def setUpClass(cls):
        cls.cons = ConsultaOnline(_dados(_cal(("2026-12-03", 3), ("2026-12-04", 4)), "2026-12-04",
                                         "2026-12-03", "2026-12-02"))
        cls.f = fontes.carregar(cls.cons, datetime(2026, 12, 4, 10, 0, 0))

    def test_so_as_vendas_tem_o_termo(self):
        """O termo do corte só aparece onde o online é lido: a consulta de vendas do mês e, desde 09/12/2026,
        as do online dos itens da planilha (itens_online.py), que são o MESMO online com outra lista de
        agrupadores — duas, mais uma por item com regra própria de Real (M.REAL_ITEM_CADERNO, 15/12/2026).
        Nenhuma outra consulta ganha o termo."""
        com = [c for c in self.cons.chamadas if TERMO in (c[2] or "")]
        self.assertTrue(com)
        itens = [c for c in self.cons.chamadas
                 if CM.COB_ONLINE in c[1] and CM.COB_MES not in c[1]]
        self.assertEqual(len(itens), 2 + len(itens_online.REGRAS_REAL))
        self.assertTrue(all(TERMO in (c[2] or "") for c in itens), itens)
        # as dos itens rodam em thread daemon, então a ORDEM das chamadas varia: compara o conjunto
        self.assertEqual(sorted(com), sorted(_vendas(self.cons) + itens))

    def test_data_nunca_no_groupby(self):
        """A única exceção é a busca do último dia com faturamento (caderno.DiaPreVenda, 07/12/2026): ali o
        groupby é dia x status, sem rota, sem agrupador e sem cliente, e a janela vai fechada no $filter."""
        com_data = [c for c in self.cons.chamadas if CM.DATA in c[1]]
        self.assertTrue(all(caderno.eh_busca_do_dia(c[1]) for c in com_data), com_data)

    def test_o_filtro_de_situacao_continua(self):
        self.assertTrue(all(M.FILTRO_PEDIDOS_ONLINE in c[2] for c in _vendas(self.cons)))
        self.assertTrue(all(M.FILTRO_SEM_NF_CANCELADA in c[2] for c in _vendas(self.cons)))


class TestOnlineFiltrado(unittest.TestCase):
    """Com o Datasphere aplicando o termo, o online fica só com o pedido de hoje; o mês não muda."""

    def _roda(self, com_corte: bool):
        dados = _dados(_cal(("2026-12-03", 3), ("2026-12-04", 4)), "2026-12-04", "2026-12-03", "2026-12-02")
        cons = ConsultaOnline(dados) if com_corte else ConsultaFalsa(dados)
        f = fontes.carregar(cons, datetime(2026, 12, 4, 10, 0, 0))
        return f, montar_payload(f), montar_online(f.online)

    def test_sai_o_pedido_do_dia_fechado(self):
        f, _, o = self._roda(True)
        self.assertEqual(o["volume"]["111"]["VOL REFRIGERANTES"], 5.0)
        self.assertEqual(sorted(o["clientes"]["111"]["QUALQUER"]), [1])

    def test_sem_o_corte_o_online_traz_os_dois(self):
        f, _, o = self._roda(False)
        self.assertEqual(o["volume"]["111"]["VOL REFRIGERANTES"], 12.0)
        self.assertEqual(sorted(o["clientes"]["111"]["QUALQUER"]), [1, 2])

    def test_o_mes_nao_muda(self):
        """Cobertura, compras do mês e Vol Real são iguais com e sem o corte (só as linhas WF Online saem)."""
        _, com, _ = self._roda(True)
        _, sem, _ = self._roda(False)
        for chave in ("COBERTOS", "CLIENT_ROSTER", "SEM_COMPRA_MES", "VOLUME_CLIENTE"):
            self.assertEqual(com.get(chave), sem.get(chave), chave)
        self.assertEqual(com["DATA"]["G1"], sem["DATA"]["G1"])


class TestSabadoDeAntecipacao(unittest.TestCase):
    """Sábado 19/12/2026 (antecipação das rotas de segunda): o pedido digitado na sexta e ainda não faturado
    aparece no online, junto com o de sábado; o da quinta (dia útil anterior) continua fora."""

    def _roda(self, so_online=False):
        dados = _dados(_cal(("2026-12-18", 14), ("2026-12-19", 14)), "2026-12-19", "2026-12-18", "2026-12-16")
        dados["vendas"].append(_on(2, "Refrigerantes", "2026-12-17", 100.0))
        cons = ConsultaOnline(dados)
        f = fontes.carregar(cons, datetime(2026, 12, 19, 10, 0, 0), so_online=so_online)
        return montar_online(f.online)

    def test_sexta_e_sabado_no_online(self):
        o = self._roda()
        self.assertEqual(o["volume"]["111"]["VOL REFRIGERANTES"], 12.0)
        self.assertEqual(sorted(o["clientes"]["111"]["QUALQUER"]), [1, 2])

    def test_so_online_igual(self):
        o = self._roda(so_online=True)
        self.assertEqual(o["volume"]["111"]["VOL REFRIGERANTES"], 12.0)


class TestCorteOnlinePuro(unittest.TestCase):
    """calendario.corte_online: só muda em dia NÃO útil fora do fechamento."""

    def test_casos(self):
        from gerador import calendario as calmod
        sab = calmod.calcular_local(date(2026, 12, 19))
        self.assertEqual(sab.data_ontem, date(2026, 12, 18))
        self.assertEqual(calmod.corte_online(sab), date(2026, 12, 17))
        dom = calmod.calcular_local(date(2026, 12, 20))
        self.assertEqual(calmod.corte_online(dom), date(2026, 12, 17))
        sex = calmod.calcular_local(date(2026, 12, 18))
        self.assertEqual(calmod.corte_online(sex), sex.data_ontem)
        seg = calmod.calcular_local(date(2026, 12, 21))
        self.assertEqual(calmod.corte_online(seg), date(2026, 12, 18))
        # sábado 26/12 (25/12 feriado): DATA_ONTEM quinta 24/12, corte quarta 23/12
        self.assertEqual(calmod.corte_online(calmod.calcular_local(date(2026, 12, 26))), date(2026, 12, 23))
        fech = calmod.fechado(date(2026, 12, 5), date(2026, 11, 1), 19)
        self.assertEqual(calmod.corte_online(fech), fech.data_ontem)


if __name__ == "__main__":
    unittest.main()
