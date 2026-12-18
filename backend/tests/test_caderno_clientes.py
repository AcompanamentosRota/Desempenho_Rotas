"""
Caderno do vendedor: as chaves opcionais GERENTE_NOMES e CADERNO_CLIENTES do payload
(gerador/caderno_clientes.py, PN-78; R-BO-09, R-BO-11), a validação e as consultas próprias.

Premissas desta etapa (a Karen confirma no PR): a meta do dia do CLIENTE é a META_NEG com DATA_MOVIMENTO = hoje
(M.MEDIDA_META_DIA_CLIENTE, o mesmo filtro do negHoje); os clientes são os da agenda de hoje (CLIENTES_HOJE); a
cobertura conta em QUALQUER rota; e em dia não útil ou no fechamento a chave CADERNO_CLIENTES não existe.

Cenário sintético, com códigos e nomes FICTÍCIOS: nada de cliente, rota, pessoa ou agrupador real além dos nomes
de agrupador do próprio modelo (que são públicos e já estão em gerador/mapeamento.py).
"""
import json
import re
import sys
import time
import unittest
from datetime import date, datetime
from pathlib import Path

from gerador import caderno_clientes as CC, fontes
from gerador import mapeamento as M
from gerador.payload import montar_payload
from gerador.saida import serializar
from gerador.texto import data
from gerador.tipos import Calendario
from gerador.validacao import CHAVES_PAYLOAD, validar_payload
from tests.test_fontes import ConsultaFalsa

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "frontend" / "tests"))
import sintetico  # noqa: E402

CM = M.ColMeta
CB = M.ColBase
OUT = "202610"
AGORA = datetime(2026, 10, 13, 10, 30)     # terça, dia útil 8 de 21 (DIA_ONTEM 7)
HOJE = date(2026, 10, 13)
NORMAL, OUTRA = "G111", "G112"
AG_REF = M.AGRUPADORES_VOLUME["VOL REFRIGERANTES"]        # 'Refrigerantes', macro
AG_SAB = M.ITENS_CADERNO_VOL["SABORES TT"]                # 'Sabores Tt', item da planilha (recorte do macro)
AG_DVF = M.ITENS_CADERNO_VOL["DEL VALLE FRUT"]            # 'Del Valle Frut': extra do painel E item da planilha
AG_CCTM = M.AGRUPADORES_COBERTURA["CCTM 2L PET"]
AG_FINI = M.ITENS_CADERNO_COB["FINI"]
MEDIDA = M.MEDIDA_META_DIA_CLIENTE   # a medida do VENDER (decisao da Karen: META_RECUPERAVEL_ROTA)
MEDIDAS = {MEDIDA, CM.META_NEG, CM.COB_MES, CB.QUANTIDADE}


def cal(fechamento=False, dia_hoje=8, dia_ontem=7) -> Calendario:
    return Calendario(hoje=HOJE, total_dias_uteis=21, dia_hoje=dia_hoje, dia_ontem=dia_ontem, semana_num=2,
                      semana_tipo="par", dia_semana="Terça-feira", mes_label="Outubro/26",
                      fechamento=fechamento, ref=date(2026, 10, 1) if fechamento else None,
                      data_ontem=date(2026, 10, 9))


# ---------------------------------------------------------------- linhas do cenário
def _neg(dia, pv, ag, valor, anomes=OUT):
    """Uma linha da meta do dia de um cliente, na medida de `M.MEDIDA_META_DIA_CLIENTE`."""
    return {CM.ANOMES: anomes, CM.DATA: dia, CM.CLIENTE: f"{pv:010d}", CM.ROTA: NORMAL, CM.AGRUPADOR: ag,
            MEDIDA: valor}


def _cob(pv, ag, cob=1, rota=NORMAL, anomes=OUT):
    return {CM.ANOMES: anomes, CM.CLIENTE: f"{pv:010d}", CM.ROTA: rota, CM.AGRUPADOR: ag, CM.COB_MES: cob}


def _b2b(pv, cob=1, origem="B2B", rota=NORMAL, anomes=OUT):
    return {CM.ANOMES: anomes, CM.CLIENTE: f"{pv:010d}", CM.ROTA: rota, CM.COB_MES: cob,
            CM.ORIGEM_PEDIDO: origem}


def _base(pv, dig="Sim", sv="Sv. G1. 1", gerente="GERENTE FICTICIO 1", rota=NORMAL):
    return {CB.ROTA: rota, CB.CLIENTE: f"{pv:010d}", M.COL_DIGITALIZADO_B2B: dig, CB.SUPERVISOR: sv,
            CB.GC: "Gc. G1", M.COL_NOME_GERENTE: gerente, CB.QUANTIDADE: 1}


# cenário: PV 1 vende 2 itens (macro e recorte) e já comprou CCTM + B2B; PV 2 só tem meta de valor que arredonda
# para 0,0 (não entra); PV 3 sem meta nenhuma (VENDER vazio) e comprou FINI em OUTRA rota; PV 4 sem linha na base
FATOS = [
    _neg("2026-10-13", 1, AG_REF, 12.34), _neg("2026-10-13", 1, AG_SAB, 4.0),
    _neg("2026-10-13", 1, AG_DVF, 9.0),                      # extra do painel: só nas gerências de VOLUME_EXTRA
    _neg("2026-10-13", 2, AG_REF, 0.04),                     # arredonda para 0,0: fora do VENDER
    _neg("2026-10-13", 1, AG_REF, -3.0),                     # soma com os 12,34 do mesmo cliente x item
    _neg("2026-10-20", 1, AG_REF, 500.0),                    # outro dia: fora (a data só no $filter)
    _cob(1, AG_CCTM), _cob(1, AG_CCTM, cob=0, rota=OUTRA), _cob(2, AG_FINI, cob=0),
    _cob(3, AG_FINI, rota=OUTRA),                            # comprou em OUTRA rota: conta para o cliente
    _b2b(1), _b2b(2, cob=0), _b2b(3, origem="Coke ToGo"),
    _base(1, dig="Sim"), _base(2, dig="Não"), _base(3, dig="--"),
]
OPS = {"ge": lambda a, b: a >= b, "le": lambda a, b: a <= b, "eq": lambda a, b: a == b}


class ConsultaCliente:
    """Modelo simulado só para as consultas de caderno_clientes.py: filtra ANOMES, agrupador, rota,
    ORIGEM_Pedido e DATA_MOVIMENTO e agrega pelas dimensões do $select (como o modo analítico)."""

    def __init__(self, linhas=FATOS, sem_b2b=False, sem_dig=False, sem_gerente=False, falha=None, atraso=0.0,
                 gerentes=None):
        self.fatos = [dict(l) for l in linhas]
        self.sem_b2b, self.sem_dig, self.sem_gerente = sem_b2b, sem_dig, sem_gerente
        self.falha, self.atraso = falha, atraso
        self.chamadas = []
        if gerentes:   # {pv: nome} para o caso de duas candidatas na mesma gerência
            for l in self.fatos:
                if M.COL_NOME_GERENTE in l and int(l[CB.CLIENTE]) in gerentes:
                    l[M.COL_NOME_GERENTE] = gerentes[int(l[CB.CLIENTE])]

    def colunas(self, objeto):
        if objeto == M.OBJ_BASE_CLIENTE:
            cols = [v for k, v in vars(CB).items() if not k.startswith("_") and isinstance(v, str)]
            if not self.sem_dig:
                cols.append(M.COL_DIGITALIZADO_B2B)
            if not self.sem_gerente:
                cols.append(M.COL_NOME_GERENTE)
            return cols
        cols = [v for k, v in vars(CM).items() if not k.startswith("_") and isinstance(v, str)]
        return [c for c in cols if c != CM.ORIGEM_PEDIDO] if self.sem_b2b else cols

    def tipo(self, objeto, coluna):
        return "Edm.Date" if coluna == CM.DATA else None

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        self.chamadas.append((objeto, tuple(select), filtro))
        if self.falha and self.falha(select, filtro):
            raise RuntimeError("HTTP 500 (simulado)")
        if self.atraso:
            time.sleep(self.atraso)
        f = filtro or ""
        medidas = [c for c in select if c in MEDIDAS]
        anomes = re.search(r"\bANOMES_REF eq '(\d{6})'", f)
        ags = re.findall(rf"{CM.AGRUPADOR} eq '([^']*)'", f)
        origens = re.findall(rf"{CM.ORIGEM_PEDIDO} eq '([^']*)'", f)
        datas = re.findall(rf"{CM.DATA} (ge|le|eq) ([0-9-]+)", f)
        out = {}
        for l in self.fatos:
            if (anomes and l.get(CM.ANOMES) != anomes.group(1)
                    or ags and l.get(CM.AGRUPADOR) not in ags
                    or origens and l.get(CM.ORIGEM_PEDIDO) not in origens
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


def _carga(c=None, **kw) -> CC.Dados:
    cons = ConsultaCliente(**kw)
    carga = CC.Carga(cons, c or cal(), list(M.GC_ORIGEM), None, limite_s=60)
    d, avisos = carga.resultado()
    return d, avisos, cons


AGENDA = {NORMAL: [[1, "A", 0, 0, 1], [2, "B", 0, 0, 1], [3, "C", 0, 0, 1], [4, "D", 0, 0, 1]],
          OUTRA: [],                                   # rota sem agenda hoje: fica fora
          "A42": [[5, "E", 0, 0, 1]]}                  # virtual (escondida no painel): fica fora


def _chave(c=None, gc="G1", escondidas=frozenset({"A42"}), **kw):
    d, avisos, cons = _carga(c, **kw)
    ch, av = CC.chave(d, c or cal(), [NORMAL, OUTRA, "A42"], AGENDA, {NORMAL: gc, OUTRA: gc, "A42": gc},
                      escondidas)
    return ch, av + avisos, d, cons


class TestForma(unittest.TestCase):
    def test_tabelas_de_indice(self):
        """IND_VOL e IND_COB só crescem no FIM: as posições do Caderno de hoje, com o B2B por último."""
        self.assertEqual(CC.VOL, M.INDICADORES_CADERNO_VOL)
        self.assertEqual(CC.VOL[:6], M.INDICADORES_CADERNO_VOL_PAINEL)       # 5 macros + Del Valle Frut
        self.assertEqual(CC.COB, M.INDICADORES_CADERNO_COB + [M.ITEM_CADERNO_B2B])
        self.assertEqual(CC.COB[:16], M.INDICADORES_CADERNO_COB_PAINEL)      # 13 do ICS/NN + 3 INC
        self.assertEqual(CC.COB[-1], "B2B")
        self.assertEqual(len(set(CC.VOL)), len(CC.VOL))                      # sem nome repetido na mesma tabela
        self.assertEqual(len(set(CC.COB)), len(CC.COB))

    def test_agrupadores_das_consultas(self):
        """Os agrupadores das duas tabelas, sem repetir; 'Del Valle Frut' responde pelas DUAS chaves de volume."""
        self.assertEqual(CC.chaves_volume(AG_DVF), ["VOL DEL VALLE FRUT", "DEL VALLE FRUT"])
        self.assertEqual(CC.chaves_volume(AG_REF), ["VOL REFRIGERANTES"])
        self.assertEqual(CC.chaves_volume(AG_SAB), ["SABORES TT"])
        self.assertEqual(CC.chave_cobertura(AG_CCTM), "CCTM 2L PET")
        self.assertEqual(CC.chave_cobertura(AG_FINI), "FINI")
        self.assertIsNone(CC.chave_cobertura("Nada"))
        for ag in M.AGRUPADORES_CADERNO_CLIENTES_VOL:
            self.assertTrue(CC.chaves_volume(ag), ag)
        for ag in M.AGRUPADORES_CADERNO_CLIENTES_COB:
            self.assertTrue(CC.chave_cobertura(ag), ag)
        self.assertEqual(len(set(M.AGRUPADORES_CADERNO_CLIENTES_VOL)), len(M.AGRUPADORES_CADERNO_CLIENTES_VOL))

    def test_chave(self):
        ch, avisos, d, _ = _chave()
        self.assertEqual(avisos, [])
        self.assertEqual(ch["DATA"], "2026-10-13")
        self.assertEqual(ch["IND_VOL"], CC.VOL)
        self.assertEqual(ch["IND_COB"], CC.COB)
        self.assertEqual(sorted(ch["ROTAS"]), [NORMAL])            # só as rotas com agenda e no painel
        self.assertEqual(sorted(ch["ROTAS"][NORMAL]), ["1", "2", "3", "4"])
        vender, bits, b2b = ch["ROTAS"][NORMAL]["1"]
        # VENDER: só itens com meta do dia > 0, 1 casa, na ordem de IND_VOL; 12,34 - 3 = 9,3 (1 casa)
        self.assertEqual(vender, [[CC.POS_VOL["VOL REFRIGERANTES"], 9.3], [CC.POS_VOL["SABORES TT"], 4.0],
                                  [CC.POS_VOL["DEL VALLE FRUT"], 9.0]])
        self.assertEqual(b2b, 1)
        # POSITIVAR: bitmask do que o cliente JÁ comprou (CCTM do painel + o B2B do mês)
        self.assertEqual(bits, (1 << CC.POS_COB["CCTM 2L PET"]) | (1 << CC.POS_COB["B2B"]))

    def test_vender_so_com_meta_maior_que_zero(self):
        ch = _chave()[0]
        self.assertEqual(ch["ROTAS"][NORMAL]["2"][0], [])          # 0,04 arredonda para 0,0: não entra
        self.assertEqual(ch["ROTAS"][NORMAL]["3"][0], [])          # sem meta nenhuma: lista vazia, nunca null
        self.assertEqual(ch["ROTAS"][NORMAL]["4"][0], [])
        for vender, _, _ in ch["ROTAS"][NORMAL].values():
            for _, valor in vender:
                self.assertGreater(valor, 0)
                self.assertEqual(valor, round(valor, 1))

    def test_extra_del_valle_frut_segue_a_regra_do_painel(self):
        """O extra 'VOL DEL VALLE FRUT' só existe nas gerências de M.VOLUME_EXTRA; o item da planilha, nas 16."""
        g1 = _chave(gc="G1")[0]["ROTAS"][NORMAL]["1"][0]
        g2 = _chave(gc="G2")[0]["ROTAS"][NORMAL]["1"][0]
        self.assertNotIn(CC.POS_VOL["VOL DEL VALLE FRUT"], [i for i, _ in g1])
        self.assertIn(CC.POS_VOL["VOL DEL VALLE FRUT"], [i for i, _ in g2])
        self.assertIn(CC.POS_VOL["DEL VALLE FRUT"], [i for i, _ in g1])     # o item vale em todas

    def test_cobertura_em_qualquer_rota(self):
        """O cliente 3 comprou FINI numa OUTRA rota: conta para ele (é o que o vendedor quer saber)."""
        ch = _chave()[0]
        self.assertTrue(ch["ROTAS"][NORMAL]["3"][1] & (1 << CC.POS_COB["FINI"]))
        self.assertFalse(ch["ROTAS"][NORMAL]["2"][1] & (1 << CC.POS_COB["FINI"]))   # cobertura 0: não comprou
        self.assertEqual(ch["ROTAS"][NORMAL]["4"][1], 0)                            # sem compra nenhuma

    def test_b2b_sem_agrupador_no_groupby(self):
        _, _, _, cons = _chave()
        b2b = [c for c in cons.chamadas if CM.ORIGEM_PEDIDO in (c[2] or "")]
        self.assertEqual(len(b2b), 1)
        self.assertEqual(b2b[0][1], (CM.CLIENTE, CM.COB_MES))      # sem agrupador e sem rota
        self.assertNotIn(CM.AGRUPADOR, b2b[0][1])
        self.assertIn(f"{CM.ORIGEM_PEDIDO} eq '{M.VALOR_ORIGEM_B2B}'", b2b[0][2])

    def test_data_so_no_filtro(self):
        _, _, _, cons = _chave()
        dia = [c for c in cons.chamadas if "DATA_MOVIMENTO eq" in (c[2] or "")]
        self.assertEqual(len(dia), 1)
        self.assertEqual(dia[0][1], (CM.CLIENTE, CM.AGRUPADOR, M.MEDIDA_META_DIA_CLIENTE))
        self.assertNotIn(CM.DATA, dia[0][1])
        self.assertIn("DATA_MOVIMENTO eq 2026-10-13", dia[0][2])
        for _, sel, _ in cons.chamadas:
            self.assertNotIn(CM.DATA, sel)

    def test_sem_b2b_no_metadata_o_item_sai_da_tabela(self):
        """Sem ORIGEM_Pedido o item B2B sai do FIM de IND_COB: nunca um bit 0 fingindo "não comprou"."""
        ch, _, d, cons = _chave(sem_b2b=True)
        self.assertFalse(d.com_b2b)
        self.assertNotIn("B2B", ch["IND_COB"])
        self.assertEqual(ch["IND_COB"], CC.COB[:-1])               # as posições de antes não se movem
        self.assertFalse([c for c in cons.chamadas if CM.ORIGEM_PEDIDO in (c[2] or "")])
        self.assertTrue(ch["ROTAS"][NORMAL]["1"][1] & (1 << CC.POS_COB["CCTM 2L PET"]))


class TestDigitalizado(unittest.TestCase):
    def test_sim_nao_e_sem_informacao(self):
        ch = _chave()[0]["ROTAS"][NORMAL]
        self.assertEqual(ch["1"][2], 1)        # 'Sim'
        self.assertEqual(ch["2"][2], 0)        # 'Não'
        self.assertIsNone(ch["3"][2])          # '--': sem informação, nunca 0
        self.assertIsNone(ch["4"][2])          # sem linha na base

    def test_sem_a_coluna_fica_null(self):
        ch, _, d, cons = _chave(sem_dig=True)
        self.assertFalse(d.com_digitalizado)
        self.assertTrue(all(v[2] is None for v in ch["ROTAS"][NORMAL].values()))
        self.assertFalse([c for c in cons.chamadas
                          if c[0] == M.OBJ_BASE_CLIENTE and M.COL_DIGITALIZADO_B2B in c[1]])


class TestGerente(unittest.TestCase):
    def test_um_nome_por_gerencia(self):
        d = _carga()[0]
        self.assertEqual(CC.gerente_nomes(d), {"G1": "GERENTE FICTICIO 1"})

    def test_duas_candidatas_na_mesma_gerencia_sem_chave(self):
        d = _carga(gerentes={2: "GERENTE FICTICIO 2"})[0]
        self.assertEqual(d.gerentes, {})
        self.assertIsNone(CC.gerente_nomes(d))

    def test_sem_a_coluna_sem_chave(self):
        d, _, cons = _carga(sem_gerente=True)
        self.assertIsNone(CC.gerente_nomes(d))
        self.assertFalse([c for c in cons.chamadas if M.COL_NOME_GERENTE in c[1]])

    def test_nome_vazio_e_supervisor_fora_do_painel_ficam_fora(self):
        linhas = FATOS + [_base(11, sv="Sv. Bl. 1", gerente="GERENTE DE BALCAO"),
                          _base(12, sv="Sv. G1. 2", gerente="  ")]
        d = _carga(linhas=linhas)[0]
        self.assertEqual(CC.gerente_nomes(d), {"G1": "GERENTE FICTICIO 1"})

    def test_ordem_do_painel(self):
        linhas = FATOS + [_base(21, sv="Sv. G2. 1", gerente="GERENTE FICTICIO 2", rota="G211")]
        d = _carga(linhas=linhas)[0]
        self.assertEqual(list(CC.gerente_nomes(d)), [g for g in M.GC_NOMES if g in ("G1", "G2")])


class TestDiaNaoUtilEFechamento(unittest.TestCase):
    def test_fechamento_sem_a_chave(self):
        ch, avisos, d, cons = _chave(c=cal(fechamento=True, dia_hoje=21, dia_ontem=21))
        self.assertIsNone(ch)
        self.assertEqual(avisos, [])
        self.assertFalse(d.com_chave)
        # nenhuma consulta de dado: só a do nome do gerente (que a folha da gerência usa no fechamento também)
        self.assertEqual([c[0] for c in cons.chamadas], [M.OBJ_BASE_CLIENTE])
        self.assertEqual(CC.gerente_nomes(d), {"G1": "GERENTE FICTICIO 1"})

    def test_dia_nao_util_sem_a_chave(self):
        ch, _, d, cons = _chave(c=cal(dia_hoje=7, dia_ontem=7))    # sábado/feriado: DIA_HOJE = DIA_ONTEM
        self.assertIsNone(ch)
        self.assertFalse(d.com_chave)
        # cobertura e B2B por cliente rodam (o caderno por dia de visita usa, caderno_dias.py); a meta de hoje, não
        self.assertTrue(d.com_dias)
        self.assertEqual(CC._cobertos(d, 1), CC._cobertos(_carga()[0], 1))
        self.assertIsNone(d.meta_dia)
        self.assertFalse([c for c in cons.chamadas if MEDIDA in c[1]])

    def test_sem_linha_de_hoje_o_vender_fica_null(self):
        """Como o negHoje: sem nenhuma linha de hoje com valor, VENDER = null (nunca lista vazia)."""
        sem_dia = [l for l in FATOS if l.get(CM.DATA) != "2026-10-13"]
        ch, _, d, _ = _chave(linhas=sem_dia)
        self.assertIsNone(d.meta_dia)
        self.assertTrue(all(v[0] is None for v in ch["ROTAS"][NORMAL].values()))
        # e e o caso real de 01/12/2026: a META_RECUPERAVEL_ROTA esta zerada na fonte (seçao E16a)
        self.assertTrue(all(isinstance(v[1], int) for v in ch["ROTAS"][NORMAL].values()))


class TestFalha(unittest.TestCase):
    def test_a_medida_do_vender_e_a_do_painel(self):
        """DECISAO DA KAREN (01/12/2026): a MESMA medida da meta do dia da rota no painel, nunca a congelada."""
        self.assertEqual(M.MEDIDA_META_DIA_CLIENTE, CM.META_RECUPERAVEL)
        self.assertNotEqual(M.MEDIDA_META_DIA_CLIENTE, M.COL_META_DIA_CONGELADA)
        self.assertNotEqual(M.MEDIDA_META_DIA_CLIENTE, CM.META_NEG)
        _, _, _, cons = _chave()
        pedidas = {med for _, sel, _ in cons.chamadas for med in sel if med in MEDIDAS}
        self.assertIn(CM.META_RECUPERAVEL, pedidas)
        self.assertNotIn(M.COL_META_DIA_CONGELADA, pedidas)

    def test_consulta_que_falha_tira_a_chave(self):
        d, avisos, _ = _carga(falha=lambda sel, f: CM.COB_MES in sel and CM.AGRUPADOR in sel)
        self.assertIsNone(d)
        self.assertEqual(len(avisos), 1)
        self.assertIn("fora do payload", avisos[0])

    def test_estouro_de_tempo_tira_a_chave(self):
        carga = CC.Carga(ConsultaCliente(atraso=5.0), cal(), list(M.GC_ORIGEM), None, limite_s=0.3)
        d, avisos = carga.resultado()
        self.assertIsNone(d)
        self.assertIn("passaram de", avisos[0])

    def test_falha_do_gerente_nao_tira_a_chave(self):
        d, avisos, _ = _carga(falha=lambda sel, f: M.COL_NOME_GERENTE in sel)
        self.assertIsNotNone(d)
        self.assertEqual(avisos, [])
        self.assertIsNone(CC.gerente_nomes(d))
        self.assertIsNotNone(d.meta_dia)

    def test_valor_invalido_tira_a_chave(self):
        d = _carga()[0]
        d.meta_dia[1]["VOL REFRIGERANTES"] = float("inf")
        ch, avisos = CC.chave(d, cal(), [NORMAL], AGENDA, {NORMAL: "G1"})
        self.assertIsNone(ch)
        self.assertIn("valor inválido", avisos[0])

    def test_no_maximo_simultaneas_em_voo(self):
        """O semáforo do módulo limita as consultas em voo (como no caderno_itens.py)."""
        self.assertEqual(CC.SIMULTANEAS, 3)
        tarefas = CC._limitado({str(i): (lambda: None) for i in range(5)}, 2)
        self.assertEqual(len(tarefas), 5)


# ---------------------------------------------------------------- payload inteiro (o sintético do front)
class ComClientes(ConsultaFalsa):
    """O sintético do front + as consultas do caderno do vendedor respondidas pelo ConsultaCliente."""

    def __init__(self, dados, linhas=None, **kw):
        super().__init__(dados)
        base = dados[M.OBJ_BASE_CLIENTE]
        # uma linha por cliente do sintético: 'Sim' em um de cada três, 'Não' nos outros, e o gerente da gerência
        extra = [{CB.ROTA: b[CB.ROTA], CB.CLIENTE: b[CB.CLIENTE], CB.SUPERVISOR: b[CB.SUPERVISOR],
                  CB.GC: b[CB.GC], CB.QUANTIDADE: 1,
                  M.COL_DIGITALIZADO_B2B: "Sim" if int(b[CB.CLIENTE]) % 3 == 0 else "Não",
                  M.COL_NOME_GERENTE: f"GERENTE FICTICIO {M.gc_do_sv(M.codigo_sv(b[CB.SUPERVISOR]))}"}
                 for b in base]
        # meta do dia e cobertura por cliente, nos dois agrupadores que o sintético tem
        for b in base:
            pv = int(b[CB.CLIENTE])
            extra += [{CM.ANOMES: OUT, CM.DATA: "2026-10-13", CM.CLIENTE: b[CB.CLIENTE], CM.AGRUPADOR: AG_REF,
                       MEDIDA: 10.0 + pv % 7},
                      {CM.ANOMES: OUT, CM.CLIENTE: b[CB.CLIENTE], CM.AGRUPADOR: AG_CCTM,
                       CM.COB_MES: 1 if pv % 2 else 0},
                      {CM.ANOMES: OUT, CM.CLIENTE: b[CB.CLIENTE], CM.COB_MES: 1 if pv % 5 == 0 else 0,
                       CM.ORIGEM_PEDIDO: "B2B"}]
        self.simulado = ConsultaCliente(linhas if linhas is not None else extra, **kw)

    def colunas(self, objeto):
        cols = list(super().colunas(objeto))
        if objeto == M.OBJ_BASE_CLIENTE:
            cols += [M.COL_DIGITALIZADO_B2B, M.COL_NOME_GERENTE]
        return cols

    def _do_vendedor(self, objeto, select):
        if objeto == M.OBJ_BASE_CLIENTE:
            return M.COL_DIGITALIZADO_B2B in select or M.COL_NOME_GERENTE in select
        return CM.CLIENTE in select and (M.MEDIDA_META_DIA_CLIENTE in select or CM.COB_MES in select) \
            and CM.ROTA not in select

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        if self._do_vendedor(objeto, select):
            return self.simulado.linhas(objeto, select, filtro, top, orderby)
        return super().linhas(objeto, select, filtro, top, orderby)


def _payload(**kw):
    cons = ComClientes(sintetico.dados(False), **kw)
    f = fontes.carregar(cons, AGORA)
    return f, montar_payload(f)


def _sem_vendedor(p: dict) -> dict:
    return {k: v for k, v in p.items() if k not in (M.CHAVE_GERENTE_NOMES, M.CHAVE_CADERNO_CLIENTES)}


class TestPayload(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.f, cls.p = _payload()

    def test_sao_as_duas_ultimas_chaves_e_opcionais(self):
        # depois delas só a COBERTOS_CADERNO (Etapa A da Prêmia Band, 09/12/2026), também opcional
        sem_cob = [k for k in self.p if k != M.CHAVE_COBERTOS_CADERNO]
        self.assertEqual(sem_cob[-1], M.CHAVE_CADERNO_CLIENTES)
        self.assertEqual(sem_cob[-2], M.CHAVE_GERENTE_NOMES)
        self.assertEqual(sem_cob[-3], M.CHAVE_CADERNO_ITENS)
        for k in (M.CHAVE_GERENTE_NOMES, M.CHAVE_CADERNO_CLIENTES):
            self.assertNotIn(k, CHAVES_PAYLOAD)

    def test_clientes_sao_os_da_agenda_de_hoje(self):
        d = self.p[M.CHAVE_CADERNO_CLIENTES]
        for r, clientes in d["ROTAS"].items():
            self.assertEqual(sorted(clientes), sorted(str(c[0]) for c in self.p["CLIENTES_HOJE"][r]))
            self.assertTrue(clientes, r)
        # rota com agenda vazia, virtuais e as ocultas das EV* ficam fora
        com_agenda = {r for r, linhas in self.p["CLIENTES_HOJE"].items()
                      if linhas and r not in self.p["VIRTUAIS_ROTAS"]}
        self.assertEqual(set(d["ROTAS"]), com_agenda)
        for r in self.p["EVENTUAIS_ROTAS"] + self.p["VIRTUAIS_ROTAS"]:
            self.assertNotIn(r, d["ROTAS"])
        self.assertIn("151", d["ROTAS"])                 # Neutraliza TEM vendedor e continua

    def test_gerente_nomes(self):
        nomes = self.p[M.CHAVE_GERENTE_NOMES]
        self.assertEqual(list(nomes), [g for g in M.GC_NOMES if g in self.p["GC_ATIVAS"]])
        self.assertTrue(all(v.startswith("GERENTE FICTICIO") for v in nomes.values()))

    def test_validacao_sem_erro_nem_aviso(self):
        erros, avisos = validar_payload(self.p)
        self.assertEqual(erros, [])
        self.assertFalse([a for a in avisos if M.CHAVE_CADERNO_CLIENTES in a], avisos)

    def test_validacao_avisa_fora_de_escala(self):
        """A soma do VENDER x a meta do dia da rota só avisa fora de escala (fator de 10): é outra medida."""
        from gerador.validacao import FORA_DE_ESCALA_CLIENTES, _caderno_clientes
        p = json.loads(serializar(self.p))
        r = next(iter(p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"]))
        pv = next(iter(p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"][r]))
        self.assertEqual(_caderno_clientes(p)[1], [])
        p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"][r][pv][0] = [[0, 1e6]]     # outra unidade, por exemplo
        avisos = _caderno_clientes(p)[1]
        self.assertTrue(any("fora de escala" in a and f"{FORA_DE_ESCALA_CLIENTES}x" in a for a in avisos), avisos)

    def test_tempos(self):
        self.assertIn("caderno_clientes_s", self.f.tempos)
        self.assertIn("caderno_clientes_espera_s", self.f.tempos)

    def test_nenhuma_chave_existente_muda(self):
        """A chave fora (consulta falhou) = o resto do payload byte a byte igual."""
        f, sem = _payload(falha=lambda sel, f: CM.CLIENTE in sel and CM.AGRUPADOR in sel)
        self.assertNotIn(M.CHAVE_CADERNO_CLIENTES, sem)
        self.assertEqual(serializar(_sem_vendedor(self.p)), serializar(_sem_vendedor(sem)))
        self.assertTrue(any(M.CHAVE_CADERNO_CLIENTES in a for a in f.avisos), f.avisos)

    def test_nenhum_no_de_indicador_novo(self):
        """O nó `indicators` continua só com as chaves do PAINEL: os itens vivem nas chaves do Caderno."""
        painel = {k for ks in M.GROUPS.values() for k in ks} | set(M.INDICADORES_VOLUME_TODOS)
        painel |= {"IMPERDOAVEIS", "VENDAZERO"}
        for svs in self.p["DATA"].values():
            for rotas in svs.values():
                for d in rotas.values():
                    self.assertLessEqual(set(d["indicators"]), painel)

    def test_json_sem_nan(self):
        texto = serializar(self.p).decode("utf-8")
        self.assertNotIn("NaN", texto)
        self.assertNotIn("Infinity", texto)
        json.loads(texto)

    def test_tamanho_da_chave(self):
        """A chave é a última: tirá-la devolve exatamente o payload de antes."""
        inteiro = len(serializar(self.p))
        sem = len(serializar(_sem_vendedor(self.p)))
        self.assertGreater(inteiro, sem)


class TestValidacao(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.p = _payload()[1]

    def _valida(self, muda) -> tuple[list[str], list[str]]:
        p = json.loads(serializar(self.p))
        muda(p)
        from gerador.validacao import _caderno_clientes
        return _caderno_clientes(p)

    def test_chave_ausente_em_dia_util_avisa(self):
        erros, avisos = self._valida(lambda p: p.pop(M.CHAVE_CADERNO_CLIENTES))
        self.assertEqual(erros, [])
        self.assertTrue(any("ausente em dia útil" in a for a in avisos), avisos)

    def test_chave_ausente_no_fechamento_nao_avisa(self):
        def muda(p):
            p.pop(M.CHAVE_CADERNO_CLIENTES)
            p["FECHAMENTO"] = True
        self.assertEqual(self._valida(muda), ([], []))

    def test_cliente_fora_da_agenda_avisa(self):
        def muda(p):
            r = next(iter(p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"]))
            p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"][r]["999999"] = [[], 0, None]
        erros, avisos = self._valida(muda)
        self.assertEqual(erros, [])
        self.assertTrue(any("fora do CLIENTES_HOJE" in a for a in avisos), avisos)

    def test_rota_com_agenda_sem_cliente_avisa(self):
        def muda(p):
            r = next(iter(p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"]))
            p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"].pop(r)
        erros, avisos = self._valida(muda)
        self.assertEqual(erros, [])
        self.assertTrue(any("sem cliente na chave" in a for a in avisos), avisos)

    def test_nan_e_meta_negativa_sao_erro(self):
        def nan(p):
            r = next(iter(p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"]))
            pv = next(iter(p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"][r]))
            p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"][r][pv][0] = [[0, float("nan")]]
        self.assertTrue(any("não finito" in e for e in self._valida(nan)[0]))

        def negativa(p):
            r = next(iter(p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"]))
            pv = next(iter(p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"][r]))
            p[M.CHAVE_CADERNO_CLIENTES]["ROTAS"][r][pv][0] = [[0, -1.0]]
        self.assertTrue(any("negativa" in e for e in self._valida(negativa)[0]))


# ---------------------------------------------------------------- seção E16 do conferir_tendencia.py
class TestConferirE16(unittest.TestCase):
    """A parte sem rede da E16 (do payload gerado): formato, sigilo e onde entra no relatório."""

    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
        import conferir_tendencia as ct
        cls.ct = ct
        cls.p = _payload()[1]

    def _secao(self, payload, ref=None, tempo=None) -> str:
        import contextlib
        import io
        rel = self.ct.Relatorio()
        with contextlib.redirect_stdout(io.StringIO()):
            self.ct.secao_clientes_payload(rel, payload, ref, tempo)
        return "\n".join(rel.linhas)

    def test_so_codigos_de_rota_e_gerencia(self):
        """Nunca um código de cliente no relatório (a chave é dado por cliente)."""
        texto = self._secao(self.p)
        pvs = {str(c[0]) for linhas in self.p["CLIENTES_HOJE"].values() for c in linhas}
        self.assertTrue(pvs)
        self.assertEqual([pv for pv in pvs if pv in texto], [])
        self.assertIn("Cobertura x COBERTOS do painel", texto)
        self.assertIn("Soma do VENDER", texto)

    def test_sem_a_chave_e_sem_payload(self):
        self.assertIn("não aplicável", self._secao(None))
        sem = {k: v for k, v in self.p.items() if k != M.CHAVE_CADERNO_CLIENTES}
        self.assertIn("em dia útil isto é um problema", self._secao(sem))
        fech = {**sem, "FECHAMENTO": True}
        texto = self._secao(fech)
        self.assertIn("esperado neste caso", texto)
        self.assertNotIn("isto é um problema", texto)

    def test_aceite_da_medida_do_vender(self):
        """O aceite da Karen (01/12/2026): >= 95% das rotas com <= 1 cx de diferenca, pela rota da META."""
        painel = {f"R{i:02d}": 100.0 for i in range(20)}
        igual = {r: 100.0 for r in painel}
        dentro, total, pct, passou, piores = self.ct.aceite_meta_dia(igual, painel)
        self.assertEqual((dentro, total, round(pct), passou, piores), (20, 20, 100, True, []))
        # 1 rota fora de 20 = 95%: passa (o minimo e inclusivo); 2 fora = 90%: nao passa
        uma = {**igual, "R00": 102.0}
        self.assertTrue(self.ct.aceite_meta_dia(uma, painel)[3])
        duas = {**uma, "R01": 90.0}
        d, t, pct, passou, piores = self.ct.aceite_meta_dia(duas, painel)
        self.assertEqual((d, t, passou), (18, 20, False))
        self.assertEqual(len(piores), 2)
        self.assertTrue(piores[0].startswith("R01"))          # o pior primeiro
        # 1,0 cx exato entra na tolerancia; 1,1 nao
        self.assertTrue(self.ct.aceite_meta_dia({**igual, "R00": 101.0}, painel)[3])
        self.assertEqual(self.ct.aceite_meta_dia({**igual, "R00": 101.1}, painel)[0], 19)
        # rota sem meta do dia no painel nao entra na conta; sem nenhuma, o aceite NAO foi medido
        self.assertEqual(self.ct.aceite_meta_dia(igual, {**painel, "R99": 0.0})[1], 20)
        self.assertEqual(self.ct.aceite_meta_dia(igual, {r: 0.0 for r in painel}), (0, 0, 0.0, False, []))

    def test_aceite_so_julga_as_rotas_medidas(self):
        """PN-88 (04/12/2026): a E16a consulta por cliente so a amostra, e o aceite nao pode julgar o resto.

        Sem o escopo, cada rota fora da amostra entra como "0 x meta" e o veredito sai DIVERGE sem divergencia
        nenhuma (foi o que aconteceu na rodada de 04/12: 28,1% com as 231 rotas, 0 fora na amostra).
        """
        amostra = {f"R{i:02d}" for i in range(20)}
        painel = {r: 100.0 for r in amostra} | {f"X{i:02d}": 100.0 for i in range(211)}
        por_cliente = {r: 100.0 for r in amostra}            # so a amostra foi medida por cliente
        # (a) amostra batendo + rotas fora da amostra = OK, e so as 20 da amostra entram na conta
        d, t, pct, passou, piores = self.ct.aceite_meta_dia(por_cliente, painel, amostra)
        self.assertEqual((d, t, round(pct), passou, piores), (20, 20, 100, True, []))
        # sem o escopo, as 211 de fora entram e o veredito desaba (o defeito que esta etapa conserta)
        d0, t0, pct0, passou0, _ = self.ct.aceite_meta_dia(por_cliente, painel)
        self.assertEqual((d0, t0, passou0), (20, 231, False))
        self.assertLess(pct0, self.ct.ACEITE_E16_PCT)
        # (b) rota DA AMOSTRA sem nenhuma linha por cliente continua contando como fora
        d, t, pct, passou, piores = self.ct.aceite_meta_dia(
            {r: v for r, v in por_cliente.items() if r != "R00"}, painel, amostra)
        self.assertEqual((d, t, passou), (19, 20, True))      # 19/20 = 95%: passa, mas a rota aparece
        self.assertEqual(len(piores), 1)
        self.assertTrue(piores[0].startswith("R00"))
        # (c) mais de 5% da amostra fora = DIVERGE
        duas = {**por_cliente, "R00": 0.0, "R01": 90.0}
        d, t, pct, passou, piores = self.ct.aceite_meta_dia(duas, painel, amostra)
        self.assertEqual((d, t, round(pct), passou), (18, 20, 90, False))
        self.assertEqual(len(piores), 2)
        # escopo com rota que o painel nao tem (ou com meta do dia 0) nao infla o total
        self.assertEqual(self.ct.aceite_meta_dia(por_cliente, painel, amostra | {"Z99"})[1], 20)
        self.assertEqual(self.ct.aceite_meta_dia(por_cliente, {**painel, "R00": 0.0}, amostra)[1], 19)


    def test_insere_antes_da_secao_9(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            pasta = Path(tmp)
            (pasta / "relatorio_tendencia.md").write_text(
                "# rel\n\n## E15\ntexto\n\n## 9. Tempo das consultas\nfim\n", encoding="utf-8")
            alvo = pasta / "payload.json"
            alvo.write_text(serializar(self.p).decode("utf-8"), encoding="utf-8")
            (pasta / self.ct.ARQ_E16).write_text(json.dumps({"DATA": "2026-10-13", "MEDIDA": "META_NEG"}),
                                                 encoding="utf-8")
            import contextlib
            import io
            with contextlib.redirect_stdout(io.StringIO()):
                self.ct.main_e16(alvo, pasta, 9.9)
            texto = (pasta / "relatorio_tendencia.md").read_text(encoding="utf-8")
        self.assertLess(texto.index("E16 (payload)"), texto.index("## 9. Tempo das consultas"))
        self.assertIn("## E15", texto)
        self.assertTrue(texto.rstrip().endswith("fim"))


if __name__ == "__main__":
    unittest.main()
