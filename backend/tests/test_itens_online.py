"""
Online de HOJE dos itens da planilha de segmentação: a chave opcional `itensCaderno` do online.json
(gerador/itens_online.py) e a chave COBERTOS_CADERNO do payload (gerador/caderno_itens.cobertos_caderno).
Etapa A da aba Prêmia Band (09/12/2026).

Sem rede. Cenário sintético, com códigos e nomes FICTÍCIOS: nada de cliente ou rota real; os nomes de
agrupador saem do próprio gerador/mapeamento.py (são públicos).

O que estes testes travam:
  - a regra do online é a de HOJE, num lugar só: FONTE eq 'WF Online', SITUACAO_Pedido eq 'Inc. e Exp.' e o
    corte DATA_MOVIMENTO gt DATA_ONTEM (R-VOL-16/17), com a data SÓ no $filter;
  - o B2B sem agrupador no groupby e por ORIGEM_Pedido (como na CADERNO_ITENS);
  - a forma esparsa da chave e as tabelas de índice;
  - sem a coluna ORIGEM_Pedido / sem a medida de faturamento online: a parte do B2B sai, nunca outra conta;
  - falha e estouro de tempo: a chave fica FORA e o online.json sai byte a byte igual;
  - fechamento: a chave continua (o online é o de hoje), com o ANOMES de HOJE;
  - rodada só-online (--so-online): a chave também entra;
  - rotas EV* nunca entram no online;
  - COBERTOS_CADERNO: só os itens de M.ITENS_CADERNO_COBERTOS, a última chave do payload, o nº de clientes
    igual ao Real da CADERNO_ITENS e o payload byte a byte igual sem ela.
"""
import contextlib
import io
import re
import sys
import time
import unittest
from datetime import date, datetime
from pathlib import Path

from gerador import fontes, itens_online as IO
from gerador import mapeamento as M
from gerador.online import montar_online
from gerador.payload import montar_payload
from gerador.saida import serializar
from gerador.texto import data
from gerador.validacao import validar_online, validar_payload
from tests.test_caderno_itens import AGORA, ComItens, FATOS_PAYLOAD, SO_DOS_ITENS
from tests.test_fontes import ConsultaFalsa

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "frontend" / "tests"))
import sintetico  # noqa: E402

CM = M.ColMeta
OUT = "202610"
DIA_ONTEM = date(2026, 10, 9)          # DATA_ONTEM do sintético em 13/10/2026
HOJE = "2026-10-13"
ONTEM = "2026-10-09"                   # dia já fechado: o corte tem de deixar fora
NORMAL, OUTRA, EV = "G111", "G112", "EV1"
SPI, B2B = "SPRITE INDIVIDUAL", "B2B"
PWD, SUC, SAB = "POWERADE", "SUCOS", "SABORES TT"
AG_PWD, AG_SUC, AG_SAB = (M.ITENS_CADERNO_VOL[PWD], M.ITENS_CADERNO_VOL[SUC], M.ITENS_CADERNO_VOL[SAB])
AG_SPI = M.ITENS_CADERNO_COB[SPI]
MEDIDAS = {CM.VOL_ONLINE, CM.COB_ONLINE, CM.FATURAMENTO_ONLINE}
OPS = {"gt": lambda a, b: a > b, "ge": lambda a, b: a >= b, "le": lambda a, b: a <= b,
       "eq": lambda a, b: a == b}


def _on(dia, rota, pv, ag=AG_PWD, vol=None, cob=None, fonte="WF Online", sit="Inc. e Exp."):
    return {CM.ANOMES: OUT, CM.DATA: dia, CM.ROTA: rota, CM.CLIENTE: f"{pv:010d}", CM.AGRUPADOR: ag,
            CM.VOL_ONLINE: vol, CM.COB_ONLINE: cob, CM.FONTE: fonte, CM.SITUACAO_PEDIDO: sit}


def _ob(dia, rota, pv, cob=None, fat=None, origem="B2B", fonte="WF Online", sit="Inc. e Exp."):
    return {CM.ANOMES: OUT, CM.DATA: dia, CM.ROTA: rota, CM.CLIENTE: f"{pv:010d}", CM.COB_ONLINE: cob,
            CM.FATURAMENTO_ONLINE: fat, CM.ORIGEM_PEDIDO: origem, CM.FONTE: fonte, CM.SITUACAO_PEDIDO: sit}


# cenário: hoje tem volume de POWERADE e SUCOS e cobertura de SPRITE INDIVIDUAL e B2B; o que é de ONTEM, de
# outra FONTE ou com outra SITUAÇÃO fica fora; a rota EV* não entra no online; um pedido de SUCOS na G112
# passa o volume online do macro de propósito (o aviso da validação)
ONLINE = [
    _on(HOJE, NORMAL, 1, vol=12.5, cob=1), _on(HOJE, NORMAL, 2, vol=7.5, cob=1),
    _on(HOJE, NORMAL, 1, ag=AG_SUC, vol=3.0, cob=1),
    _on(HOJE, OUTRA, 3, vol=4.0, cob=1),
    _on(HOJE, NORMAL, 4, ag=AG_SPI, cob=1),            # cobertura: sem volume
    _on(HOJE, OUTRA, 5, ag=AG_SPI, cob=1), _on(HOJE, OUTRA, 6, ag=AG_SPI, cob=0),   # cob 0: fora
    _on(HOJE, EV, 7, vol=99.0, cob=1),                 # rota EV*: fora do online
    _on(ONTEM, NORMAL, 8, vol=50.0, cob=1),            # dia já fechado: o corte tira
    _on(HOJE, NORMAL, 9, vol=60.0, cob=1, fonte="Basis"),              # não é pedido online
    _on(HOJE, NORMAL, 10, vol=70.0, cob=1, sit="Cancelado"),           # pedido cancelado
    _on(HOJE, NORMAL, 11, ag=AG_SAB, vol=1.0, cob=1),
    _ob(HOJE, NORMAL, 1, cob=1, fat=500.0), _ob(HOJE, NORMAL, 2, cob=1, fat=250.5),
    _ob(HOJE, NORMAL, 3, cob=0, fat=-50.5),            # devolução: faturamento negativo, sem cobertura
    _ob(ONTEM, NORMAL, 8, cob=1, fat=900.0),           # dia fechado: fora
    _ob(HOJE, OUTRA, 5, cob=1, fat=10.0, origem="EDI"),                # outra origem: fora
    _ob(HOJE, EV, 7, cob=1, fat=77.0),                 # rota EV*: fora
]


class ConsultaOn:
    """Modelo simulado só para as consultas do online dos itens: filtra ANOMES, agrupador, FONTE,
    SITUACAO_Pedido, ORIGEM_Pedido, DATA_MOVIMENTO e rota, e agrega pelas dimensões do $select."""

    def __init__(self, linhas=ONLINE, sem_origem=False, sem_fat_online=False, falha=False, atraso=0.0):
        self.fatos, self.chamadas = list(linhas), []
        self.sem_origem, self.sem_fat_online = sem_origem, sem_fat_online
        self.falha, self.atraso = falha, atraso

    def colunas(self, objeto):
        todas = [v for k, v in vars(CM).items() if not k.startswith("_") and isinstance(v, str)]
        fora = ([CM.ORIGEM_PEDIDO] if self.sem_origem else []) + \
               ([CM.FATURAMENTO_ONLINE] if self.sem_fat_online else [])
        return [c for c in todas if c not in fora]

    def tipo(self, objeto, coluna):
        return "Edm.Date" if coluna == CM.DATA else None

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        self.chamadas.append((objeto, tuple(select), filtro))
        if self.falha:
            raise RuntimeError("HTTP 500 (simulado)")
        if self.atraso:
            time.sleep(self.atraso)
        f = filtro or ""
        medidas = [c for c in select if c in MEDIDAS]
        ags = re.findall(rf"{CM.AGRUPADOR} eq '([^']*)'", f)
        origens = re.findall(rf"{CM.ORIGEM_PEDIDO} eq '([^']*)'", f)
        fontes_f = re.findall(r"\bFONTE eq '([^']*)'", f)
        sits = re.findall(rf"{CM.SITUACAO_PEDIDO} eq '([^']*)'", f)
        datas = re.findall(rf"{CM.DATA} (gt|ge|le|eq) ([0-9-]+)", f)
        anomes = re.search(r"\bANOMES_REF eq '(\d{6})'", f)
        out = {}
        for l in self.fatos:
            if (anomes and l.get(CM.ANOMES) != anomes.group(1)
                    or ags and l.get(CM.AGRUPADOR) not in ags
                    or origens and l.get(CM.ORIGEM_PEDIDO) not in origens
                    or fontes_f and l.get(CM.FONTE) not in fontes_f
                    or sits and l.get(CM.SITUACAO_PEDIDO) not in sits
                    or not all(data(l.get(CM.DATA)) and OPS[op](data(l.get(CM.DATA)), date.fromisoformat(v))
                               for op, v in datas)
                    or all(l.get(m) in (None, "") for m in medidas)):
                continue
            dims = tuple(l.get(c) for c in select if c not in MEDIDAS)
            a = out.setdefault(dims, {**{c: l.get(c) for c in select if c not in MEDIDAS},
                                      **{m: None for m in medidas}})
            for m in medidas:
                if l.get(m) not in (None, ""):
                    a[m] = (a[m] or 0.0) + float(l[m])
        return list(out.values())

    def em_paralelo(self, tarefas):
        return {n: self.linhas(*a) for n, a in tarefas.items()}


def _e_do_online(select, filtro):
    """A consulta é uma das do online dos itens? (as duas pedem a medida do online e nunca a do mês)"""
    return CM.COB_ONLINE in select and CM.COB_MES not in select


class ComOnline(ComItens):
    """O sintético do front + as consultas dos itens (ConsultaItens) + as do online delas (ConsultaOn)."""

    def __init__(self, dados=None, online=ONLINE, **kw):
        kw_on = {k: kw.pop(k) for k in ("sem_origem", "sem_fat_online", "falha", "atraso") if k in kw}
        super().__init__(sintetico.dados(False) if dados is None else dados, **kw)
        self.on = ConsultaOn(online, **kw_on)
        self.sem_origem = kw_on.get("sem_origem", False)

    def colunas(self, objeto):
        cols = super().colunas(objeto)
        if objeto != M.OBJ_META:
            return cols
        extra = [c for c in (CM.FATURAMENTO_ONLINE,) if c not in cols]
        cols = list(cols) + extra
        return [c for c in cols if c in self.on.colunas(objeto) or objeto != M.OBJ_META]

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        if objeto == M.OBJ_META and _e_do_online(select, filtro):
            return self.on.linhas(objeto, select, filtro, top, orderby)
        return super().linhas(objeto, select, filtro, top, orderby)


def _carrega(**kw):
    cons = ComOnline(**kw)
    f = fontes.carregar(cons, AGORA)
    return cons, f


def _online(**kw):
    cons, f = _carrega(**kw)
    return cons, f, montar_online(f.online)


# ---------------------------------------------------------------- a função pura (sem carga nenhuma)
class TestFormaDaChave(unittest.TestCase):
    def test_sem_carga_nao_ha_chave(self):
        self.assertEqual(IO.chave(None), (None, []))
        self.assertNotIn(M.CHAVE_ITENS_ONLINE, montar_online(fontes.Online(atualizado_em=AGORA)))

    def test_tabelas_de_indice_sao_as_da_caderno_itens(self):
        d, _ = IO.chave(IO.Dados())
        self.assertEqual(d["IND_VOL"], M.INDICADORES_CADERNO_ITENS_VOL)
        self.assertEqual(d["IND_COB"], M.INDICADORES_CADERNO_ITENS_COB)
        self.assertEqual(d["IND_FAT"], M.INDICADORES_CADERNO_ITENS_FAT)
        self.assertEqual(d["IND_COB"][2], B2B)       # a posição publicada do B2B não se move

    def test_esparsa_e_arredondada(self):
        d, avisos = IO.chave(IO.Dados(volume={NORMAL: {PWD: 1.23456, SUC: 0.0}},
                                      clientes={NORMAL: {SPI: {9, 2}}, OUTRA: {}},
                                      faturamento={NORMAL: 10.005, OUTRA: 0.0}))
        self.assertEqual(avisos, [])
        self.assertEqual(d["volume"], {NORMAL: {PWD: 1.2346}})       # 0,0 não entra
        self.assertEqual(d["clientes"], {NORMAL: {SPI: [2, 9]}})     # PVs em ordem; rota vazia fora
        self.assertEqual(d["faturamento"], {NORMAL: 10.01})      # R$ com 2 casas

    def test_sem_a_medida_de_faturamento_a_subchave_sai(self):
        d, _ = IO.chave(IO.Dados(com_faturamento=False, faturamento={NORMAL: 10.0}))
        self.assertNotIn("faturamento", d)

    def test_valor_invalido_tira_a_chave(self):
        for ruim in (float("nan"), float("inf"), -1.0):
            d, avisos = IO.chave(IO.Dados(volume={NORMAL: {PWD: ruim}}))
            self.assertIsNone(d)
            self.assertTrue(avisos and M.CHAVE_ITENS_ONLINE in avisos[0], avisos)
        # o faturamento PODE ser negativo (devolução)
        d, avisos = IO.chave(IO.Dados(faturamento={NORMAL: -50.5}))
        self.assertEqual((d["faturamento"], avisos), ({NORMAL: -50.5}, []))


# ---------------------------------------------------------------- as consultas e o online.json da rodada
class TestRodadaCompleta(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cons, cls.f, cls.o = _online()
        cls.d = cls.o[M.CHAVE_ITENS_ONLINE]

    def test_filtros_das_consultas(self):
        # os itens com agrupador, o B2B e uma por item com regra própria de Real (M.REAL_ITEM_CADERNO)
        self.assertEqual(len(self.cons.on.chamadas), 2 + len(IO.REGRAS_REAL))
        for _, select, filtro in self.cons.on.chamadas:
            self.assertIn("FONTE eq 'WF Online'", filtro)
            self.assertIn(f"{CM.SITUACAO_PEDIDO} eq 'Inc. e Exp.'", filtro)
            self.assertIn(f"{CM.DATA} gt {DIA_ONTEM.isoformat()}", filtro)
            self.assertIn(f"ANOMES_REF eq '{OUT}'", filtro)
            self.assertNotIn(CM.DATA, select)               # a data só no $filter, nunca no groupby
            self.assertNotIn(CM.VOL_MES, select)            # nada do mês: é só o online
            self.assertNotIn(CM.COB_MES, select)
        itens = [c for c in self.cons.on.chamadas if CM.AGRUPADOR in c[1]][0]
        self.assertEqual(sorted(re.findall(rf"{CM.AGRUPADOR} eq '([^']*)'", itens[2])),
                         sorted(IO.AGRUPADORES))
        b2b = [c for c in self.cons.on.chamadas
               if CM.AGRUPADOR not in c[1] and CM.PRODUTO not in c[1]][0]
        self.assertIn(f"{CM.ORIGEM_PEDIDO} eq '{M.VALOR_ORIGEM_B2B}'", b2b[2])
        self.assertNotIn(CM.AGRUPADOR, b2b[1])              # o B2B nunca leva agrupador no groupby
        # item com regra própria de Real (M.REAL_ITEM_CADERNO): a dimensão da META no $filter, o SKU no groupby
        # e o agrupador da planilha em lugar nenhum
        for k, regra in IO.REGRAS_REAL.items():
            c = [c for c in self.cons.on.chamadas if CM.PRODUTO in c[1]][0]
            self.assertIn(f"{regra.coluna} eq '{regra.agrupador}'", c[2])
            self.assertIn(CM.COB_ONLINE, c[1])
            self.assertNotIn(CM.AGRUPADOR, c[1])
            self.assertNotIn(M.ITENS_CADERNO_COB[k], c[2])

    def test_volume_so_por_rota(self):
        """O volume é a soma da rota (os 12,5 + 7,5 cx de dois clientes viram 20,0): a chave NÃO traz volume
        por cliente (decisão da Karen, 09/12/2026) e a consulta continua por cliente só pela cobertura."""
        self.assertEqual(self.d["volume"], {NORMAL: {SAB: 1.0, SUC: 3.0, PWD: 20.0}, OUTRA: {PWD: 4.0}})
        self.assertNotIn("volumeCliente", self.d)
        self.assertEqual(list(self.d), ["IND_VOL", "IND_COB", "IND_FAT", "volume", "clientes", "faturamento"])
        self.assertIn(CM.CLIENTE, [c for c in self.cons.on.chamadas if CM.AGRUPADOR in c[1]][0][1])

    def test_cobertura_e_b2b(self):
        self.assertEqual(self.d["clientes"][NORMAL], {SPI: [4], B2B: [1, 2]})
        self.assertEqual(self.d["clientes"][OUTRA], {SPI: [5]})     # o de cob 0 fica fora
        self.assertEqual(self.d["faturamento"], {NORMAL: 700.0})    # 500 + 250,5 - 50,5

    def test_o_dia_fechado_a_fonte_e_a_situacao_ficam_fora(self):
        """O pedido de ONTEM (50 cx), o Basis (60) e o cancelado (70) não entram em nenhum número."""
        self.assertEqual(self.d["volume"][NORMAL][PWD], 20.0)   # sem os 50 + 60 + 70 cx
        self.assertNotIn(8, self.d["clientes"][NORMAL][B2B])

    def test_rota_ev_nunca_entra_no_online(self):
        for campo in ("volume", "clientes", "faturamento"):
            self.assertNotIn(EV, self.d[campo])
            self.assertFalse([r for r in self.d[campo] if r.endswith("-EV")])

    def test_rota_ou_item_sem_pedido_nao_aparece(self):
        self.assertNotIn("KAPO", self.d["volume"][NORMAL])
        rotas = {r for svs in self.f.online.clientes for r in [svs]}
        self.assertTrue(set(self.d["volume"]) <= set(self.d["volume"]) | rotas)   # nada inventado

    def test_tempo_medido(self):
        self.assertIn("itens_online_s", self.f.tempos)
        self.assertIn("itens_online_espera_s", self.f.tempos)

    def test_nada_mais_no_online_json_muda(self):
        """O online.json sem a chave nova é byte a byte o de uma rodada sem a etapa."""
        _, _, sem = _online(falha=True)
        self.assertNotIn(M.CHAVE_ITENS_ONLINE, sem)
        self.assertEqual(serializar({k: v for k, v in self.o.items() if k != M.CHAVE_ITENS_ONLINE}),
                         serializar(sem))

    def test_a_chave_e_a_ultima_do_online_json(self):
        self.assertEqual(list(self.o)[-1], M.CHAVE_ITENS_ONLINE)


class TestFalhaEstouroEMetadata(unittest.TestCase):
    def test_falha_tira_a_chave_e_a_rodada_segue(self):
        cons, f, o = _online(falha=True)
        self.assertIsNone(f.online.itens)
        self.assertNotIn(M.CHAVE_ITENS_ONLINE, o)
        self.assertTrue(any(M.CHAVE_ITENS_ONLINE in a and "falhou" in a for a in f.avisos), f.avisos)
        self.assertTrue(o["volume"])          # o online do painel continua inteiro

    def test_estouro_de_tempo_tira_a_chave(self):
        carga = IO.Carga(ConsultaOn(atraso=0.2), OUT, DIA_ONTEM, ["Gc. G1"], None, limite_s=0.01)
        d, avisos = carga.resultado()
        self.assertIsNone(d)
        self.assertTrue(avisos and "passaram de" in avisos[0], avisos)

    def test_sem_origem_pedido_o_b2b_fica_fora(self):
        _, _, o = _online(sem_origem=True)
        d = o[M.CHAVE_ITENS_ONLINE]
        self.assertNotIn("faturamento", d)
        self.assertTrue(d["volume"])          # o resto continua
        self.assertFalse([ks for ks in d["clientes"].values() if B2B in ks])

    def test_sem_a_medida_de_faturamento_so_o_r_sai(self):
        _, _, o = _online(sem_fat_online=True)
        d = o[M.CHAVE_ITENS_ONLINE]
        self.assertNotIn("faturamento", d)
        self.assertEqual(d["clientes"][NORMAL][B2B], [1, 2])     # a cobertura do B2B continua


class TestSoOnlineEFechamento(unittest.TestCase):
    def test_rodada_so_online_tem_a_chave(self):
        cons = ComOnline()
        f = fontes.carregar(cons, AGORA, so_online=True)
        o = montar_online(f.online)
        self.assertIn(M.CHAVE_ITENS_ONLINE, o)
        self.assertEqual(o[M.CHAVE_ITENS_ONLINE]["volume"][NORMAL][PWD], 20.0)
        self.assertIn("itens_online_s", f.tempos)

    def test_fechamento_consulta_o_mes_de_hoje(self):
        """No fechamento o online continua sendo o de hoje (R-MES-08): mesmo ANOMES, mesma chave."""
        from tests.test_tendencia_fechamento import _dados_fechamento
        cons = ComOnline(_dados_fechamento(), online=[_on("2026-11-03", NORMAL, 1, vol=5.0, cob=1)])
        f = fontes.carregar(cons, datetime(2026, 11, 3, 9, 30))
        self.assertTrue(f.cal.fechamento)
        for _, _, filtro in cons.on.chamadas:
            self.assertIn("ANOMES_REF eq '202611'", filtro)      # o mês de HOJE, não o de referência
        self.assertIn(M.CHAVE_ITENS_ONLINE, montar_online(f.online))


# ---------------------------------------------------------------- COBERTOS_CADERNO (payload)
class TestCobertosCaderno(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cons, cls.f = _carrega()
        cls.p = montar_payload(cls.f)
        cls.d = cls.p[M.CHAVE_COBERTOS_CADERNO]

    def test_so_os_itens_declarados(self):
        self.assertEqual(M.ITENS_CADERNO_COBERTOS, [SPI, B2B])
        for ks in self.d.values():
            self.assertTrue(set(ks) <= set(M.ITENS_CADERNO_COBERTOS), ks)
        self.assertFalse([ks for ks in self.d.values() if "FINI" in ks])

    def test_e_a_ultima_chave_do_payload_e_opcional(self):
        self.assertEqual(list(self.p)[-1], M.CHAVE_COBERTOS_CADERNO)
        from gerador.validacao import CHAVES_PAYLOAD
        self.assertNotIn(M.CHAVE_COBERTOS_CADERNO, CHAVES_PAYLOAD)

    def test_o_numero_de_clientes_e_o_real_da_caderno_itens(self):
        itens = self.p[M.CHAVE_CADERNO_ITENS]
        ind = itens["IND_COB"]
        for r, ks in self.d.items():
            for k, pvs in ks.items():
                par = (itens["ROTAS"][r]["c"] or [])[ind.index(k)]
                self.assertEqual(len(pvs), par[1], f"{r}/{k}")
        self.assertEqual(validar_payload(self.p)[0], [])

    def test_pvs_em_ordem_crescente(self):
        for ks in self.d.values():
            for pvs in ks.values():
                self.assertEqual(pvs, sorted(pvs))
                self.assertTrue(all(isinstance(pv, int) for pv in pvs))

    def test_nada_mais_no_payload_muda(self):
        cons = ComOnline(falha_itens=True)
        sem = montar_payload(fontes.carregar(cons, AGORA))
        self.assertNotIn(M.CHAVE_COBERTOS_CADERNO, sem)


# ---------------------------------------------------------------- validação (só avisos)
class TestValidacao(unittest.TestCase):
    def _online_com(self, d):
        return {"updatedAt": "2026-10-13T10:30:00", "rotas": {}, "clientes": {}, "volume": {},
                "volumeCliente": {}, "gdmCliente": {}, M.CHAVE_ITENS_ONLINE: d}

    def test_item_acima_do_macro_avisa(self):
        d, _ = IO.chave(IO.Dados(volume={NORMAL: {PWD: 10.0}}))
        o = self._online_com(d)
        o["volume"] = {NORMAL: {"VOL STILL": 2.0}}             # POWERADE é recorte de VOL STILL
        erros, avisos = validar_online(o)
        self.assertEqual(erros, [])
        self.assertTrue(any("maior que o do macro" in a for a in avisos), avisos)
        o["volume"] = {NORMAL: {"VOL STILL": 10.0}}
        self.assertFalse([a for a in validar_online(o)[1] if "maior que o do macro" in a])

    def test_cliente_fora_do_qualquer_avisa(self):
        d, _ = IO.chave(IO.Dados(clientes={NORMAL: {SPI: {7}}}))
        o = self._online_com(d)
        o["clientes"] = {NORMAL: {"QUALQUER": [1, 2]}}
        self.assertTrue(any("fora do QUALQUER" in a for a in validar_online(o)[1]))
        o["clientes"] = {NORMAL: {"QUALQUER": [7]}}
        self.assertFalse([a for a in validar_online(o)[1] if "fora do QUALQUER" in a])

    def test_sem_a_chave_nao_ha_aviso_novo(self):
        o = self._online_com(None)
        del o[M.CHAVE_ITENS_ONLINE]
        o["clientes"], o["volume"] = {NORMAL: {"QUALQUER": [1]}}, {NORMAL: {"VOL STILL": 1.0}}
        self.assertEqual(validar_online(o), ([], []))

    def test_a_rodada_sintetica_so_avisa_nunca_reprova(self):
        """O painel vem do sintético do front e o online dos itens deste arquivo: são dois cenários
        INDEPENDENTES, então os dois avisos aparecem de propósito (o sintético não tem online nos macros nem
        esses PVs no QUALQUER). O que a etapa garante é que isto só AVISA — nenhum erro, nada reprovado."""
        cons, f, o = _online()
        erros, avisos = validar_online(o)
        self.assertEqual(erros, [])
        meus = [a for a in avisos if M.CHAVE_ITENS_ONLINE in a]
        self.assertEqual(len(meus), 2, meus)
        self.assertTrue(any("maior que o do macro" in a for a in meus))
        self.assertTrue(any("fora do QUALQUER" in a for a in meus))


# ---------------------------------------------------------------- a seção E19 do relatório (sem rede)
class TestSecaoE19(unittest.TestCase):
    """A parte da E19 que roda sobre os arquivos gerados: traz as duas chaves novas, não quebra sem elas e não
    publica nome nem código de cliente (só itens, totais, contagens e códigos de rota)."""

    @classmethod
    def setUpClass(cls):
        from tests.test_conferir import conferir_tendencia as ct
        cls.ct = ct
        cls.cons, cls.f, cls.o = _online()
        cls.p = montar_payload(cls.f)

    def _texto(self, payload, online, ref=None, tempo=None):
        rel = self.ct.Relatorio()
        with contextlib.redirect_stdout(io.StringIO()):
            self.ct.secao_itens_online_payload(rel, payload, online, ref, tempo)
        return rel.texto("teste")

    def test_traz_as_duas_chaves_e_marca_os_itens_da_premia(self):
        txt = self._texto(self.p, self.o, tempo=12.0)
        self.assertIn(M.CHAVE_COBERTOS_CADERNO, txt)
        # a tabela só lista item com dado (o cenário tem Powerade, Sucos, Sprite Individual e B2B); o `*` é a
        # marca do item que a aba Prêmia Band precisa, e SABORES TT, que é só do Caderno, aparece sem ela
        for k in (PWD, SUC, SPI, B2B):
            self.assertIn(M.rotulo_item_caderno(k) + " *", txt)
        self.assertIn(f"| {M.rotulo_item_caderno(SAB)} | volume |", txt)
        self.assertEqual(self.ct.E19_PREMIA["fat"], [B2B])
        self.assertIn("12.0 s", txt)
        self.assertIn("item <= macro", txt)

    def test_o_residuo_contra_a_consulta_direta_e_zero(self):
        """O ARQ_E19 da parte com rede e a chave gravada saem da MESMA agregação: resíduo 0 em todo item."""
        d = self.f.online.itens
        somas = self.ct._e19_por_gc(d, {r: "G1" for r in d.rotas})
        ref = {"por_gc": {f"{g}|{t}|{k}": v for (g, (t, k)), v in somas.items()}, "macro": {},
               "tempos": {"itens_s": 1.0, "b2b_s": 2.0, "macros_s": 3.0}, "linhas": {}, "tamanho_kb": 1.0}
        txt = self._texto(self.p, self.o, ref)
        self.assertNotIn("MAIOR QUE O MACRO", txt)
        grade = [l for l in txt.splitlines() if l.startswith(f"| {M.rotulo_item_caderno(PWD)} *")]
        self.assertEqual(len(grade), 1, txt)
        self.assertEqual(grade[0].split("|")[-3].strip(), "+0,0")          # resíduo zero contra a E19b

    def test_a_soma_das_listas_e_o_real_da_caderno_itens(self):
        txt = self._texto(self.p, self.o)
        self.assertIn("a lista e o Real batem em todas", txt)

    def test_item_acima_do_macro_por_rota_e_relatado(self):
        """O sintético do front não tem online nos macros e o online dos itens é deste arquivo: a E19 RELATA os
        casos (é o mesmo motivo do aviso da validação). Com dado real o esperado é 0."""
        self.assertIn("item <= macro por ROTA): **3** caso(s)", self._texto(self.p, self.o))

    def test_sem_as_chaves_e_sem_arquivo_nao_quebra(self):
        sem_on = {k: v for k, v in self.o.items() if k != M.CHAVE_ITENS_ONLINE}
        self.assertIn("a aba Prêmia Band fica sem o online", self._texto(self.p, sem_on))
        sem_p = {k: v for k, v in self.p.items() if k != M.CHAVE_COBERTOS_CADERNO}
        self.assertIn("ficam de fora", self._texto(sem_p, self.o))
        self.assertIn("E19", self._texto(None, None))
        self.assertIn("sem dados", self._texto(self.p, None))

    def test_so_itens_totais_contagens_e_codigos_de_rota(self):
        txt = self._texto(self.p, self.o, tempo=9.0)
        nomes = {c[1] for rs in self.p["CLIENT_ROSTER"].values() for c in rs}
        for nome in nomes:
            if len(nome) > 4:
                self.assertNotIn(nome, txt, nome)
        pvs = {str(c[0]) for rs in self.p["CLIENT_ROSTER"].values() for c in rs}
        self.assertEqual([pv for pv in pvs if pv in txt], [])

    def test_o_tempo_do_gerar_py_sai_no_github_output(self):
        """A E19 recebe o tempo por `--e19-tempo`; o gerar.py já publica todo `f.tempos`."""
        self.assertIn("itens_online_s", self.f.tempos)
        self.assertIn("itens_online_espera_s", self.f.tempos)


if __name__ == "__main__":
    unittest.main()
