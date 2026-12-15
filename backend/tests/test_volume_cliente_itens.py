"""
Volume por CLIENTE dos itens de volume da planilha nas rotas SEGMENTADAS: a chave opcional
VOLUME_CLIENTE_ITENS do payload e a sub-chave `volumeCliente` do `itensCaderno` do online.json
(gerador/volume_cliente_itens.py). Etapa A de 10/12/2026.

Sem rede. Cenário sintético, com códigos e nomes FICTÍCIOS: nada de cliente ou rota real; os nomes de
agrupador saem do próprio gerador/mapeamento.py (são públicos).

O que estes testes travam:
  - a classificação vem do campo "Segmentação Atual" da base (M.ColBase.SEGMENTACAO) e SÓ as duas variantes
    segmentadas entram; rota mista, Cokenet, Neutraliza, virtual, eventual, vazia ou desconhecida ficam fora;
  - a consulta por cliente leva as rotas segmentadas no $filter e os agrupadores dos itens, com a Meta NEG e
    o Vol Real (status de M.STATUS_NF_REAL) na mesma linha;
  - a forma da chave: IND_VOL = a tabela da CADERNO_ITENS, rotas na ordem do payload, `null` por item,
    cliente sem nada em item nenhum fora, 1 casa;
  - Σ do Vol Real dos clientes = Real do item na CADERNO_ITENS, e Σ da Meta NEG <= Meta da rota;
  - falha, estouro de tempo e falha da SEGMENTAÇÃO: a chave fica FORA e o payload sai byte a byte igual;
  - no online.json, o `volumeCliente` só nas rotas segmentadas, com Σ = o volume da rota, sem consulta nova,
    também na rodada só-online, e o arquivo byte a byte igual sem a sub-chave;
  - fechamento: a chave continua, no mês de referência do payload (M-1);
  - a validação só AVISA.
"""
import re
import time
import unittest
from datetime import date
from pathlib import Path

from gerador import fontes, itens_online as IO
from gerador import mapeamento as M
from gerador import volume_cliente_itens as VCI
from gerador.online import montar_online
from gerador.payload import montar_payload
from gerador.saida import serializar
from gerador.validacao import validar_online, validar_payload
from tests.test_caderno_itens import AGORA
from tests.test_itens_online import ONLINE, ComOnline

CM = M.ColMeta
B = M.ColBase
OUT = "202610"
SEG, MISTA = "G111", "G112"            # a G111 é 'Segmentada Mod'; a G112 fica 'Mista'
SAB, DVF, PWD = "SABORES TT", "DEL VALLE FRUT", "POWERADE"
AG_SAB, AG_DVF, AG_PWD = (M.ITENS_CADERNO_VOL[SAB], M.ITENS_CADERNO_VOL[DVF], M.ITENS_CADERNO_VOL[PWD])
# PVs do roster da G111 no sintético (fictícios) e um FORA dele, de propósito
PV1, PV2, PV3, FORA_ROSTER = 10001, 10002, 10003, 10099
MEDIDAS = {CM.VOL_MES, CM.META_VOLUME_CLIENTE}
# a segmentação de cada rota do sintético: só a G111 é segmentada (a G112 é mista, de propósito)
SEGMENTACAO = {SEG: "Segmentada Mod"}
PADRAO = "Mista"


def _vc(rota, pv, ag=AG_SAB, status="Acertado", vol=None, meta=None, anomes=OUT):
    """Linha da consulta nova: rota do cliente x cliente x agrupador x NF_STATUS, com as duas medidas."""
    return {CM.ANOMES: anomes, CM.ROTA: rota, CM.CLIENTE: f"{pv:010d}", CM.AGRUPADOR: ag,
            CM.NF_STATUS: status, CM.VOL_MES: vol, CM.META_VOLUME_CLIENTE: meta}


# Cenário do mês nas duas rotas. Os totais da G111 (segmentada) são os MESMOS da CADERNO_ITENS do cenário
# compartilhado do test_caderno_itens (na G111: SABORES TT com Meta 100 e Vol Real 32,0 cx; DEL VALLE FRUT com
# Meta 200 e Vol Real 0), aqui distribuídos entre os clientes: é isso que faz a invariante "Σ dos clientes =
# Real do item naquela rota" valer de ponta a ponta. Também: um cliente só com meta, um só com venda, uma NF
# cancelada, um status fora do Vol Real, um macro (que não é item) e a G112 (mista), fora da chave.
MES = [
    _vc(SEG, PV1, vol=20.0, meta=8.0),                   # SABORES TT: 20 + 5 + 7 = 32,0 na rota
    _vc(SEG, PV1, status="Meta NEG", meta=4.0),          # a meta vem na linha de status dela: 8 + 4 = 12
    _vc(SEG, PV2, vol=5.0),                              # venda sem meta: entra com meta 0
    _vc(SEG, PV3, status="Meta NEG", meta=6.0),          # meta sem venda na linha dela...
    _vc(SEG, PV3, vol=7.0, status="Em Aberto"),          # ... e um status que CONTA no Vol Real
    _vc(SEG, PV1, ag=AG_DVF, meta=30.0),                 # DEL VALLE FRUT: meta sem venda (Real 0 na rota)
    _vc(SEG, PV1, vol=99.0, status="Cancelada"),         # NF cancelada: fora das duas medidas
    _vc(SEG, PV2, vol=3.0, status="Devolvida"),          # status fora do Vol Real: não soma no Real
    _vc(SEG, PV1, ag="Refrigerantes", vol=500.0, meta=400.0),   # macro, não é item: fora
    _vc(MISTA, 10004, vol=12.0, meta=9.0),               # rota mista: fora da chave
]


class ConsultaVci:
    """Modelo simulado só da consulta nova (rota x cliente x agrupador x NF_STATUS com VOL_MES e META_NEG):
    filtra ANOMES, agrupador, rota e a NF cancelada, e agrega pelas dimensões do $select, como o servidor."""

    def __init__(self, linhas=MES, falha=False, atraso=0.0):
        self.fatos, self.chamadas = list(linhas), []
        self.falha, self.atraso = falha, atraso

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        self.chamadas.append((objeto, tuple(select), filtro))
        if self.falha:
            raise RuntimeError("HTTP 500 (simulado)")
        if self.atraso:
            time.sleep(self.atraso)
        f = filtro or ""
        ags = re.findall(rf"{CM.AGRUPADOR} eq '([^']*)'", f)
        rotas = re.findall(rf"{CM.ROTA} eq '([^']*)'", f)
        anomes = re.search(r"\bANOMES_REF eq '(\d{6})'", f)
        sem_cancelada = f"{CM.NF_STATUS} ne 'Cancelada'" in f
        out = {}
        for l in self.fatos:
            if (anomes and l.get(CM.ANOMES) != anomes.group(1)
                    or ags and l.get(CM.AGRUPADOR) not in ags
                    or rotas and l.get(CM.ROTA) not in rotas
                    or sem_cancelada and l.get(CM.NF_STATUS) == "Cancelada"
                    or all(l.get(m) in (None, "") for m in MEDIDAS)):
                continue
            dims = tuple(l.get(c) for c in select if c not in MEDIDAS)
            a = out.setdefault(dims, {**{c: l.get(c) for c in select if c not in MEDIDAS},
                                      **{m: None for m in MEDIDAS if m in select}})
            for m in MEDIDAS:
                if m in select and l.get(m) not in (None, ""):
                    a[m] = (a[m] or 0.0) + float(l[m])
        return list(out.values())


def _e_da_vci(select) -> bool:
    """A consulta nova é a ÚNICA do gerador com cliente, NF_STATUS e Meta NEG no mesmo $select (a de vendas
    não tem o status, a do Vol Real não tem a meta por cliente e a dos itens não tem o cliente)."""
    return CM.CLIENTE in select and CM.NF_STATUS in select and CM.META_VOLUME_CLIENTE in select


class ComVci(ComOnline):
    """O sintético do front + os itens + o online deles + a segmentação na base + a consulta nova."""

    def __init__(self, mes=MES, segmentacao=SEGMENTACAO, padrao=PADRAO, falha_vci=False, atraso_vci=0.0,
                 falha_seg=False, **kw):
        super().__init__(**kw)
        self.vci = ConsultaVci(mes, falha=falha_vci, atraso=atraso_vci)
        self.falha_seg = falha_seg
        base = self.dados.get(M.OBJ_BASE_CLIENTE) or []
        self.dados = {**self.dados, M.OBJ_BASE_CLIENTE: [
            {**l, B.SEGMENTACAO: segmentacao.get(l.get(B.ROTA), padrao)} for l in base]}

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        if objeto == M.OBJ_BASE_CLIENTE and B.SEGMENTACAO in select and self.falha_seg:
            raise RuntimeError("HTTP 500 na base (simulado)")
        if objeto == M.OBJ_META and _e_da_vci(select):
            return self.vci.linhas(objeto, select, filtro, top, orderby)
        return super().linhas(objeto, select, filtro, top, orderby)


def _carrega(agora=AGORA, **kw):
    cons = ComVci(**kw)
    f = fontes.carregar(cons, agora)
    return cons, f


def _payload(**kw):
    cons, f = _carrega(**kw)
    return cons, f, montar_payload(f)


# ---------------------------------------------------------------- a classificação das rotas (puro)
class TestSegmentacao(unittest.TestCase):
    def test_so_as_duas_variantes_segmentadas(self):
        for v in ("Segmentada Mini", "Segmentada Mod", "segmentada mod", "SEGMENTADA MINI"):
            self.assertTrue(M.rota_segmentada(v), v)
        for v in ("Mista", "Cokenet", "Neutraliza", "Virtual", "Eventual", "Segmentada", "", None, "--"):
            self.assertFalse(M.rota_segmentada(v), v)

    def test_por_rota_pelo_valor_com_mais_clientes(self):
        linhas = [{B.ROTA: "111", B.SEGMENTACAO: "Mista", B.QUANTIDADE: 30},
                  {B.ROTA: "111", B.SEGMENTACAO: "Segmentada Mod", B.QUANTIDADE: 2},
                  {B.ROTA: "131", B.SEGMENTACAO: "Segmentada Mini", B.QUANTIDADE: 48},
                  {B.ROTA: "132", B.SEGMENTACAO: "", B.QUANTIDADE: 5},
                  {B.ROTA: "", B.SEGMENTACAO: "Mista", B.QUANTIDADE: 1}]
        self.assertEqual(VCI.por_rota(linhas), {"111": "Mista", "131": "Segmentada Mini"})

    def test_segmentacao_fixa_nao_consulta(self):
        s = VCI.Segmentacao.fixa({"131": "Segmentada Mini", "111": "Mista"})
        self.assertEqual(s.segmentadas(), {"131"})
        self.assertEqual(s.rotas_de("Mista"), ["111"])

    def test_uma_consulta_por_rodada(self):
        """A `Segmentacao` é compartilhada: a 1ª `exigir()` consulta e as seguintes repetem a resposta."""
        cons = ComVci()
        s = VCI.segmentacao(cons)
        antes = len([c for c in cons.chamadas if c[0] == M.OBJ_BASE_CLIENTE])
        for _ in range(3):
            self.assertEqual(s.segmentadas(), {SEG})
        depois = [c for c in cons.chamadas if c[0] == M.OBJ_BASE_CLIENTE and B.SEGMENTACAO in c[1]]
        self.assertEqual(len(depois), 1, depois)
        self.assertGreaterEqual(antes, 0)

    def test_consulta_estreita_e_com_o_filtro_da_base_do_painel(self):
        cons = ComVci()
        VCI.segmentacao(cons).exigir()
        objeto, select, filtro = [c for c in cons.chamadas if B.SEGMENTACAO in c[1]][0]
        self.assertEqual(objeto, M.OBJ_BASE_CLIENTE)
        self.assertEqual(list(select), [B.ROTA, B.SEGMENTACAO, B.QUANTIDADE])
        self.assertIn(M.FILTRO_BASE_CLIENTE, filtro)
        self.assertIn(f"{B.GC} eq '{M.GC_ORIGEM[0]}'", filtro)


# ---------------------------------------------------------------- a forma da chave (pura)
class TestFormaDaChave(unittest.TestCase):
    def test_sem_carga_nao_ha_chave(self):
        self.assertEqual(VCI.chave(None, ["G111"]), (None, []))

    def test_sem_rota_segmentada_nao_ha_chave_e_nem_aviso(self):
        self.assertEqual(VCI.chave(VCI.Dados(), ["G111"]), (None, []))

    def test_tabela_de_indice_e_a_da_caderno_itens(self):
        d, _ = VCI.chave(VCI.Dados(clientes={SEG: {1: {PWD: (1.0, 2.0)}}}, rotas={SEG}), [SEG])
        self.assertEqual(d["IND_VOL"], M.INDICADORES_CADERNO_ITENS_VOL)

    def test_null_por_item_e_cliente_sem_nada_fora(self):
        d, avisos = VCI.chave(VCI.Dados(clientes={SEG: {1: {PWD: (8.041, 10.067)}, 2: {}}}, rotas={SEG}), [SEG])
        self.assertEqual(avisos, [])
        i = M.INDICADORES_CADERNO_ITENS_VOL.index(PWD)
        linha = d["ROTAS"][SEG]["1"]
        self.assertEqual(len(linha), len(M.INDICADORES_CADERNO_ITENS_VOL))
        # 2 casas (VCI.CASAS), não a 1 casa do VOLUME_CLIENTE: os itens de valor pequeno (Artd Ko, Sol,
        # Eisenbahn Estilos) vêm em frações de caixa e 1 casa zerava o cliente e tirava a Σ da rota do lugar
        self.assertEqual(VCI.CASAS, 2)
        self.assertEqual(linha[i], [8.04, 10.07])
        self.assertTrue(all(x is None for j, x in enumerate(linha) if j != i))
        self.assertNotIn("2", d["ROTAS"][SEG])                        # cliente sem nada em item nenhum

    def test_rotas_na_ordem_do_payload_e_nunca_fora_dele(self):
        dados = VCI.Dados(clientes={"B": {1: {PWD: (1.0, 1.0)}}, "A": {2: {PWD: (1.0, 1.0)}},
                                    "X": {3: {PWD: (1.0, 1.0)}}},
                          rotas={"A", "B", "X"})
        d, _ = VCI.chave(dados, ["B", "A"])            # "X" não está no payload
        self.assertEqual(list(d["ROTAS"]), ["B", "A"])

    def test_valor_invalido_tira_a_chave(self):
        for ruim in (float("nan"), float("inf"), -1.0):
            d, avisos = VCI.chave(VCI.Dados(clientes={SEG: {1: {PWD: (1.0, ruim)}}}, rotas={SEG}), [SEG])
            self.assertIsNone(d)
            self.assertTrue(avisos and M.CHAVE_VOLUME_CLIENTE_ITENS in avisos[0], avisos)


# ---------------------------------------------------------------- a agregação (pura)
class TestAgregar(unittest.TestCase):
    def test_so_as_rotas_pedidas_meta_em_qualquer_status_e_real_so_nos_do_vol_real(self):
        d = VCI.agregar(ConsultaVci().linhas(
            M.OBJ_META, [CM.ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.NF_STATUS, CM.VOL_MES, CM.META_VOLUME_CLIENTE],
            f"ANOMES_REF eq '{OUT}' and {CM.NF_STATUS} ne 'Cancelada'"), {SEG})
        self.assertEqual(set(d), {SEG})                                  # a rota mista nunca entra
        self.assertEqual(d[SEG][PV1][SAB], (12.0, 20.0))                 # 8 + 4 de meta; a venda de 20
        self.assertEqual(d[SEG][PV1][DVF], (30.0, 0.0))
        self.assertEqual(d[SEG][PV2][SAB], (0.0, 5.0))                   # venda sem meta
        self.assertEqual(d[SEG][PV3][SAB], (6.0, 7.0))                   # meta + venda 'Em Aberto'
        self.assertNotIn(PWD, d[SEG][PV1])                               # item sem linha nenhuma
        self.assertEqual(sum(v[1] for ks in d[SEG].values() for k, v in ks.items() if k == SAB), 32.0)


# ---------------------------------------------------------------- a rodada completa (payload)
class TestRodadaCompleta(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cons, cls.f, cls.p = _payload()
        cls.d = cls.p[M.CHAVE_VOLUME_CLIENTE_ITENS]

    def test_e_a_ultima_chave_do_payload(self):
        self.assertEqual(list(self.p)[-1], M.CHAVE_VOLUME_CLIENTE_ITENS)

    def test_uma_consulta_so_com_as_rotas_segmentadas_e_os_agrupadores_dos_itens(self):
        self.assertEqual(len(self.cons.vci.chamadas), 1)
        _, select, filtro = self.cons.vci.chamadas[0]
        self.assertEqual(list(select), [CM.ROTA, CM.CLIENTE, CM.AGRUPADOR, CM.NF_STATUS, CM.VOL_MES,
                                        CM.META_VOLUME_CLIENTE])
        self.assertIn(f"{CM.ROTA} eq '{SEG}'", filtro)
        self.assertNotIn(f"{CM.ROTA} eq '{MISTA}'", filtro)
        self.assertIn(f"{CM.AGRUPADOR} eq '{AG_PWD}'", filtro)
        self.assertIn(M.FILTRO_SEM_NF_CANCELADA, filtro)
        self.assertIn(f"ANOMES_REF eq '{OUT}'", filtro)
        self.assertNotIn(CM.DATA, filtro)          # nenhuma data: é o mês inteiro

    def test_so_a_rota_segmentada_entra(self):
        self.assertEqual(list(self.d["ROTAS"]), [SEG])

    def test_os_pares_do_cliente(self):
        i, j = (M.INDICADORES_CADERNO_ITENS_VOL.index(k) for k in (SAB, DVF))
        self.assertEqual(self.d["ROTAS"][SEG][str(PV1)][i], [12.0, 20.0])
        self.assertEqual(self.d["ROTAS"][SEG][str(PV1)][j], [30.0, 0.0])
        self.assertEqual(self.d["ROTAS"][SEG][str(PV2)][i], [0.0, 5.0])
        self.assertEqual(self.d["ROTAS"][SEG][str(PV3)][i], [6.0, 7.0])

    def test_soma_do_real_dos_clientes_e_o_real_do_item_na_rota(self):
        """A invariante da seção E20: Σ do Vol Real dos clientes = Real do item naquela rota."""
        itens = self.p[M.CHAVE_CADERNO_ITENS]
        for k in (SAB, DVF):
            i = self.d["IND_VOL"].index(k)
            soma = sum((linha[i] or [0.0, 0.0])[1] for linha in self.d["ROTAS"][SEG].values())
            bloco = itens["ROTAS"][SEG]["v"][itens["IND_VOL"].index(k)]
            self.assertIsNotNone(bloco, k)
            self.assertAlmostEqual(soma, bloco[1], places=1, msg=k)

    def test_a_validacao_nao_reprova_nem_avisa(self):
        erros, avisos = validar_payload(self.p, None)
        self.assertEqual(erros, [])
        self.assertEqual([a for a in avisos if M.CHAVE_VOLUME_CLIENTE_ITENS in a], [])

    def test_aviso_quando_a_soma_dos_clientes_nao_bate_com_o_real_da_rota(self):
        i = self.d["IND_VOL"].index(SAB)
        linha = list(self.d["ROTAS"][SEG][str(PV1)])
        linha[i] = [12.0, 999.0]
        p = {**self.p, M.CHAVE_VOLUME_CLIENTE_ITENS:
             {**self.d, "ROTAS": {**self.d["ROTAS"], SEG: {**self.d["ROTAS"][SEG], str(PV1): linha}}}}
        erros, avisos = validar_payload(p, None)
        self.assertEqual(erros, [])
        self.assertTrue([a for a in avisos if M.CHAVE_VOLUME_CLIENTE_ITENS in a and "diferente" in a], avisos)

    def test_aviso_de_cliente_fora_do_roster(self):
        cons, f, p = _payload(mes=MES + [_vc(SEG, FORA_ROSTER, vol=1.0, meta=1.0)])
        erros, avisos = validar_payload(p, None)
        self.assertEqual(erros, [])
        self.assertTrue([a for a in avisos if "CLIENT_ROSTER" in a and M.CHAVE_VOLUME_CLIENTE_ITENS in a],
                        avisos)
        # e o cliente ENTRA na chave (transferido ou desativado com venda no mês: o dado é real)
        self.assertIn(str(FORA_ROSTER), p[M.CHAVE_VOLUME_CLIENTE_ITENS]["ROTAS"][SEG])

    def test_tempos_no_log(self):
        self.assertIn("volume_cliente_itens_s", self.f.tempos)
        self.assertIn("segmentacao_s", self.f.tempos)


# ---------------------------------------------------------------- nada muda quando a chave fica fora
def _sem_chave(p: dict) -> dict:
    return {k: v for k, v in p.items() if k != M.CHAVE_VOLUME_CLIENTE_ITENS}


class TestNadaMudaSemAChave(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.base = _payload()[2]

    def _igual_sem_a_chave(self, p):
        self.assertNotIn(M.CHAVE_VOLUME_CLIENTE_ITENS, p)
        self.assertEqual(serializar(p), serializar(_sem_chave(self.base)))

    def test_consulta_falha(self):
        cons, f, p = _payload(falha_vci=True)
        self._igual_sem_a_chave(p)
        self.assertTrue([a for a in f.avisos if M.CHAVE_VOLUME_CLIENTE_ITENS in a and "falhou" in a], f.avisos)

    def test_estouro_de_tempo(self):
        cons = ComVci(atraso_vci=0.3)
        carga = VCI.iniciar(cons, OUT, VCI.segmentacao(cons), limite_s=0.05)
        d, avisos = carga.resultado()
        self.assertIsNone(d)
        self.assertTrue(avisos and "passou de" in avisos[0], avisos)

    def test_segmentacao_falha(self):
        cons, f, p = _payload(falha_seg=True)
        self._igual_sem_a_chave(p)
        self.assertTrue([a for a in f.avisos if M.CHAVE_VOLUME_CLIENTE_ITENS in a], f.avisos)
        # o resto do online dos itens continua inteiro, só sem o volume por cliente
        o = montar_online(f.online)
        self.assertIn(M.CHAVE_ITENS_ONLINE, o)
        self.assertNotIn("volumeCliente", o[M.CHAVE_ITENS_ONLINE])

    def test_nenhuma_rota_segmentada(self):
        cons, f, p = _payload(segmentacao={})
        self._igual_sem_a_chave(p)
        self.assertEqual([a for a in f.avisos if M.CHAVE_VOLUME_CLIENTE_ITENS in a], [])


# ---------------------------------------------------------------- fechamento do mês
class TestFechamento(unittest.TestCase):
    def test_a_chave_continua_no_mes_de_referencia(self):
        """No fechamento o payload é de M-1 (R-MES-08): a consulta por cliente vai no mês de REFERÊNCIA, como
        a CADERNO_ITENS — e não no mês de hoje, que é o do online."""
        from datetime import datetime
        from tests.test_tendencia_fechamento import _dados_fechamento
        mes = [_vc("111", PV1, vol=10.0, meta=8.0, anomes="202610"),
               _vc("111", PV1, vol=4.0, meta=1.0, anomes="202611")]    # o mês novo nunca entra
        cons, f, p = _payload(agora=datetime(2026, 11, 3, 9, 30), dados=_dados_fechamento(),
                              mes=mes, segmentacao={"111": "Segmentada Mini"},
                              online=[{CM.ANOMES: "202611", CM.DATA: "2026-11-03", CM.ROTA: "111",
                                       CM.CLIENTE: "0000000001", CM.AGRUPADOR: AG_PWD, CM.VOL_ONLINE: 5.0,
                                       CM.COB_ONLINE: 1, CM.FONTE: "WF Online",
                                       CM.SITUACAO_PEDIDO: "Inc. e Exp."}])
        self.assertTrue(p["FECHAMENTO"])
        _, _, filtro = cons.vci.chamadas[0]
        self.assertIn(f"ANOMES_REF eq '{f.cal.anomes}'", filtro)   # M-1, como a CADERNO_ITENS
        self.assertEqual(f.cal.anomes, "202610")
        self.assertEqual(p[M.CHAVE_VOLUME_CLIENTE_ITENS]["ROTAS"]["111"][str(PV1)][
            M.INDICADORES_CADERNO_ITENS_VOL.index(SAB)], [8.0, 10.0])


# ---------------------------------------------------------------- o online.json (sub-chave volumeCliente)
class TestOnline(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cons, cls.f = _carrega()
        cls.o = montar_online(cls.f.online)
        cls.d = cls.o[M.CHAVE_ITENS_ONLINE]

    def test_nenhuma_consulta_nova(self):
        """O volume por cliente sai da MESMA consulta do `itensCaderno` (os itens e o B2B; as dos itens com
        regra própria de Real não trazem volume e não contam aqui)."""
        self.assertEqual(len(self.cons.on.chamadas), 2 + len(IO.REGRAS_REAL))

    def test_e_a_ultima_subchave_e_so_na_rota_segmentada(self):
        self.assertEqual(list(self.d)[-1], "volumeCliente")
        self.assertEqual(list(self.d["volumeCliente"]), [SEG])
        self.assertNotIn(MISTA, self.d["volumeCliente"])

    def test_soma_por_cliente_e_o_volume_da_rota(self):
        for k, v in self.d["volume"][SEG].items():
            soma = sum(ks.get(k, 0.0) for ks in self.d["volumeCliente"][SEG].values())
            self.assertAlmostEqual(soma, v, places=4, msg=k)

    def test_so_online_tambem_traz(self):
        cons = ComVci()
        f = fontes.carregar(cons, AGORA, so_online=True)
        o = montar_online(f.online)
        self.assertEqual(list(o[M.CHAVE_ITENS_ONLINE]["volumeCliente"]), [SEG])

    def test_sem_a_subchave_o_arquivo_e_igual(self):
        f = _carrega(segmentacao={})[1]
        o = montar_online(f.online)
        self.assertNotIn("volumeCliente", o[M.CHAVE_ITENS_ONLINE])
        d = dict(self.d)
        d.pop("volumeCliente")
        self.assertEqual(serializar({**self.o, M.CHAVE_ITENS_ONLINE: d}), serializar(o))

    def test_a_validacao_nao_reprova(self):
        erros, avisos = validar_online(self.o)
        self.assertEqual(erros, [])
        self.assertFalse([a for a in avisos if "volume online por cliente" in a], avisos)

    def test_aviso_quando_a_soma_por_cliente_nao_bate(self):
        o = {**self.o, M.CHAVE_ITENS_ONLINE: {**self.d, "volumeCliente": {SEG: {"1": {SAB: 999.0}}}}}
        erros, avisos = validar_online(o)
        self.assertEqual(erros, [])
        self.assertTrue([a for a in avisos if "volume online por cliente" in a], avisos)

    def test_rota_ev_nunca_entra(self):
        online = ONLINE + [{CM.ANOMES: OUT, CM.DATA: "2026-10-13", CM.ROTA: "EV1", CM.CLIENTE: "0000000077",
                            CM.AGRUPADOR: AG_PWD, CM.VOL_ONLINE: 42.0, CM.COB_ONLINE: 1,
                            CM.FONTE: "WF Online", CM.SITUACAO_PEDIDO: "Inc. e Exp."}]
        f = _carrega(online=online, segmentacao={**SEGMENTACAO, "EV1": "Segmentada Mod"})[1]
        o = montar_online(f.online)
        self.assertNotIn("EV1", o[M.CHAVE_ITENS_ONLINE].get("volumeCliente", {}))


# ---------------------------------------------------------------- a seção E20 do conferir (sem rede)
class TestConferirE20(unittest.TestCase):
    """A parte sem rede da E20 (do payload e do online.json gerados): formato, sigilo e a planilha do front."""

    @classmethod
    def setUpClass(cls):
        import sys
        from pathlib import Path
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
        import conferir_tendencia as ct
        cls.ct = ct
        cons, f = _carrega()
        cls.p = montar_payload(f)
        cls.o = montar_online(f.online)

    def _secao(self, payload, online=None, ref=None, tempo=None) -> str:
        import contextlib
        import io as _io
        rel = self.ct.Relatorio()
        with contextlib.redirect_stdout(_io.StringIO()):
            self.ct.secao_volume_cliente_itens_payload(rel, payload, online, ref, tempo)
        return "\n".join(rel.linhas)

    def test_so_codigos_de_rota_e_de_item(self):
        """Nunca um código de cliente no relatório (as duas chaves são dado por cliente)."""
        texto = self._secao(self.p, self.o, tempo=12.3)
        pvs = {pv for por_pv in self.p[M.CHAVE_VOLUME_CLIENTE_ITENS]["ROTAS"].values() for pv in por_pv}
        self.assertTrue(pvs)
        self.assertEqual([pv for pv in pvs if pv in texto], [])
        self.assertIn(SEG, texto)
        self.assertIn("volumeCliente", texto)
        self.assertIn("volume_cliente_itens_s", texto)

    def test_sem_payload_e_sem_as_chaves(self):
        self.assertIn("não gerado", self._secao(None))
        sem = {k: v for k, v in self.p.items() if k != M.CHAVE_VOLUME_CLIENTE_ITENS}
        self.assertIn("nenhuma outra chave muda", self._secao(sem))
        d = dict(self.o[M.CHAVE_ITENS_ONLINE])
        d.pop("volumeCliente")
        texto = self._secao(self.p, {**self.o, M.CHAVE_ITENS_ONLINE: d})
        self.assertIn("sem a sub-chave `volumeCliente`", texto)

    def test_as_duas_somas_batem_no_relatorio(self):
        texto = self._secao(self.p, self.o)
        self.assertIn("a soma dos clientes bate com o Real do item em todas as rotas", texto)
        self.assertIn("as duas somas saem da MESMA agregação", texto)

    def test_a_planilha_do_front_classifica_as_mesmas_rotas(self):
        """O campo da base e a planilha do front usam o MESMO vocabulário (Mista, Segmentada Mod...)."""
        tipos = self.ct.planilha_cv_tipos()
        self.assertTrue(tipos, "caderno_planilha_cv.js não encontrado")
        self.assertTrue({v for v in tipos.values() if M.rota_segmentada(v)})
        self.assertEqual(self.ct.planilha_cv_tipos(Path("nao_existe.js")), {})


if __name__ == "__main__":
    unittest.main()
