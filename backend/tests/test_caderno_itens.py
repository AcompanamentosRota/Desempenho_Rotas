"""
Itens da planilha de segmentação: a chave opcional CADERNO_ITENS do payload (gerador/caderno_itens.py), o FIM das
tabelas de índice da PRE_VENDA e da MES_ANT_CHEIO, a validação e o casamento item -> agrupador da seção E15.

Decisões da Karen de 26 e 27/11/2026: o item só entra com UM candidato de agrupador e casamento EXATO (nunca o
"mais parecido"); o Real do volume vai pela rota do CLIENTE, como os macros; o B2B sai de ORIGEM_Pedido eq 'B2B'
(não é agrupador) e fica só na CADERNO_ITENS. Nenhuma chave existente muda.

Cenário sintético, com códigos e nomes FICTÍCIOS: nada de cliente, rota ou agrupador real além dos nomes de
agrupador do próprio modelo (que são públicos e já estão em gerador/mapeamento.py).
"""
import contextlib
import io
import json
import math
import sys
import threading
import time
import unittest
from datetime import date, datetime
from pathlib import Path
from unittest import mock

from gerador import caderno, caderno_itens as CI, fontes, modelo
from gerador import mapeamento as M
from gerador.payload import montar_payload
from gerador.saida import serializar
from gerador.texto import data
from gerador.tipos import Calendario, VolumeRota
from gerador.validacao import CHAVES_PAYLOAD, validar_payload
from tests.test_fontes import ConsultaFalsa

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "frontend" / "tests"))
import sintetico  # noqa: E402

CM = M.ColMeta
OUT, SET = "202610", "202609"
DIA = "2026-10-09"                     # DATA_ONTEM do sintético em 13/10/2026
AGORA = datetime(2026, 10, 13, 10, 30)
# rotas do cenário (fictícias): duas normais da G1, a Neutraliza e a virtual das listas do mapeamento, e a oculta
NORMAL, OUTRA, NEUTRALIZA, VIRTUAL, OCULTA = "G111", "G112", "151", "A42", "G1-EV"
SAB, RZERO, APER = "SABORES TT", "REFRI ZERO", "APERITIVO"
SPI, FINI, B2B = "SPRITE INDIVIDUAL", "FINI", "B2B"
AG_SAB, AG_FINI, AG_SPI = M.ITENS_CADERNO_VOL[SAB], M.ITENS_CADERNO_COB[FINI], M.ITENS_CADERNO_COB[SPI]
DVF, PWD = "DEL VALLE FRUT", "POWERADE"
AG_DVF = M.ITENS_CADERNO_VOL[DVF]          # 'Del Valle Frut', o mesmo agrupador do extra do painel
# Desde 30/11/2026 a lista FECHADA dos itens REPETE agrupadores do painel de propósito: POWERADE, KAPO, ARTD KO e
# REFRI SABORES ZERO são itens de COBERTURA do painel e viraram itens de VOLUME aqui; EISENBAHN é do Todos a Bordo;
# DEL VALLE FRUT é o extra da G2; SUCOS já entrava na consulta de vendas. Então o teste NÃO pode reconhecer uma
# consulta "dos itens" por qualquer agrupador da lista: só pelos que SÓ as consultas dos itens filtram (todas elas
# têm pelo menos um: 'Sabores Tt' no volume e 'Sprite Individual' na cobertura).
PAINEL_AG = set().union(M.AGRUPADORES_ORIGEM, M.AGRUPADORES_CONSULTA_VENDAS, M.AGRUPADORES_CONSULTA_METAS,
                        M.AGRUPADORES_VOLUME_CONSULTA, M.AGRUPADORES_VOL_REAL, M.AGRUPADORES_CADERNO_VOL,
                        M.AGRUPADORES_CADERNO_COB, M.AGRUPADORES_METAS_INCENTIVO, M.AGRUPADORES_GDM)
SO_DOS_ITENS = sorted(set(M.AGRUPADORES_CADERNO_ITENS.values()) - PAINEL_AG)


def cal(fechamento=False, dia_ontem=7, data_ontem=date(2026, 10, 9)) -> Calendario:
    return Calendario(hoje=date(2026, 10, 13), total_dias_uteis=21, dia_hoje=8 if not fechamento else dia_ontem,
                      dia_ontem=dia_ontem, semana_num=2, semana_tipo="par", dia_semana="Terça-feira",
                      mes_label="Outubro/26", fechamento=fechamento,
                      ref=date(2026, 10, 1) if fechamento else None, data_ontem=data_ontem)


# ---------------------------------------------------------------- Datasphere simulado (só o que os itens pedem)
def _nf(anomes, dia, rota, vol, ag=AG_SAB, status="Acertado", gcc=None, meta_rota=None):
    return {CM.ANOMES: anomes, CM.DATA: dia, CM.ROTA: rota, CM.AGRUPADOR: ag, CM.NF_STATUS: status,
            CM.VOL_MES: vol, CM.GC_COMERCIAL: gcc, CM.META_ROTA: rota if meta_rota is None else meta_rota}


def _cb(anomes, dia, rota, pv, ag=AG_FINI, cob=1, gcc=None, seg="Boteco"):
    return {CM.ANOMES: anomes, CM.DATA: dia, CM.ROTA: rota, CM.CLIENTE: f"{pv:010d}", CM.AGRUPADOR: ag,
            CM.COB_MES: cob, CM.GC_COMERCIAL: gcc, CM.SEGMENTO: seg}


def _b2b(anomes, dia, rota, pv, cob=1, fat=100.0, gcc=None, origem="B2B"):
    return {CM.ANOMES: anomes, CM.DATA: dia, CM.ROTA: rota, CM.CLIENTE: f"{pv:010d}", CM.COB_MES: cob,
            CM.FATURAMENTO: fat, CM.GC_COMERCIAL: gcc, CM.ORIGEM_PEDIDO: origem}


def _neg(anomes, dia, rota, ag, valor):
    return {CM.ANOMES: anomes, CM.DATA: dia, CM.META_ROTA: rota, CM.ROTA: rota, CM.AGRUPADOR: ag,
            CM.META_NEG: valor}


def _dia(anomes, dia, rota, ag, valor):
    return {CM.ANOMES: anomes, CM.DATA: dia, CM.META_ROTA: rota, CM.AGRUPADOR: ag, CM.META_RECUPERAVEL: valor}


def _meta(anomes, rota, ag, mv=None, mc=None, mn=None):
    return {CM.META_ANOMES: anomes, CM.META_ROTA: rota, CM.META_AGRUPADOR: ag, CM.META_VOLUME: mv,
            CM.META_COBERTURA: mc, CM.META_NEG: mn}


def _meta_b2b(anomes, rota, cob=None, fat=None):
    return {CM.META_ANOMES: anomes, CM.META_ROTA: rota, CM.META_B2B: cob, CM.META_B2B_FAT: fat}


MEDIDAS = {CM.VOL_MES, CM.COB_MES, CM.META_NEG, CM.META_VOLUME, CM.META_COBERTURA, CM.META_RECUPERAVEL,
           CM.FATURAMENTO, CM.META_B2B, CM.META_B2B_FAT}
OPS = {"ge": lambda a, b: a >= b, "le": lambda a, b: a <= b, "eq": lambda a, b: a == b}


class ConsultaItens:
    """Modelo simulado só para as consultas de caderno_itens.py: filtra ANOMES, agrupador, rota, ORIGEM_Pedido e
    DATA_MOVIMENTO e agrega pelas dimensões do $select (como o modo analítico)."""

    def __init__(self, linhas, sem_b2b=False, falha=None, atraso=0.0):
        self.fatos = list(linhas)
        self.sem_b2b, self.falha, self.atraso = sem_b2b, falha, atraso
        self.chamadas = []

    def colunas(self, objeto):
        todas = [v for k, v in vars(CM).items() if not k.startswith("_") and isinstance(v, str)]
        todas += ["CD_PRODUTO_Produto"]
        if self.sem_b2b:
            todas = [c for c in todas if c not in (CM.ORIGEM_PEDIDO, CM.FATURAMENTO, CM.META_B2B, CM.META_B2B_FAT)]
        return todas

    def tipo(self, objeto, coluna):
        return "Edm.Date" if coluna == CM.DATA else None

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        import re
        self.chamadas.append((objeto, tuple(select), filtro))
        if self.falha and self.falha(select, filtro):
            raise RuntimeError("HTTP 500 (simulado)")
        if self.atraso:
            time.sleep(self.atraso)
        f = filtro or ""
        medidas = [c for c in select if c in MEDIDAS]
        anomes = re.search(r"\bANOMES_REF eq '(\d{6})'", f)
        anomes_meta = re.search(rf"{CM.META_ANOMES} eq '(\d{{6}})'", f)
        ags = re.findall(rf"{CM.AGRUPADOR} eq '([^']*)'", f)
        mags = re.findall(rf"{CM.META_AGRUPADOR} eq '([^']*)'", f)
        origens = re.findall(rf"{CM.ORIGEM_PEDIDO} eq '([^']*)'", f)
        datas = re.findall(rf"{CM.DATA} (ge|le|eq) ([0-9-]+)", f)
        out = {}
        for l in self.fatos:
            if (anomes and l.get(CM.ANOMES) != anomes.group(1)
                    or anomes_meta and l.get(CM.META_ANOMES) != anomes_meta.group(1)
                    or ags and l.get(CM.AGRUPADOR) not in ags
                    or mags and l.get(CM.META_AGRUPADOR) not in mags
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


# cenário: SABORES TT com meta na G111 (contido em Refrigerantes), Real sem meta nenhuma na G112 (R-VOL-13),
# APERITIVO só com META_NEG (sem META_VOLUME), FINI com meta 0 na G111 e SEM linha de meta na G112,
# SPRITE INDIVIDUAL com meta nas duas, EV* com e sem rota da meta, Neutraliza e virtual com dado
FATOS = [
    # volume do mês (rota do CLIENTE, como os macros)
    _nf(OUT, "2026-10-05", NORMAL, 10.0), _nf(OUT, "2026-10-12", NORMAL, 20.0),
    _nf(OUT, "2026-10-05", NORMAL, 99.0, status="Cancelada"),          # NF cancelada: fora do Vol Real
    _nf(OUT, "2026-10-05", OUTRA, 7.0),                                # Real sem meta nenhuma: meta 0
    _nf(OUT, "2026-10-05", NEUTRALIZA, 4.0), _nf(OUT, "2026-10-05", VIRTUAL, 3.0),
    _nf(OUT, "2026-10-06", "EV1", 5.0, gcc="Gc. G1", meta_rota="EV1"),   # com rota da meta: entra na oculta
    _nf(OUT, "2026-10-06", "EV2", 8.0, gcc="Gc. G1", meta_rota="--"),    # sem rota da meta: fora (como o SAC)
    _nf(OUT, "2026-10-05", NORMAL, 6.0, ag=M.ITENS_CADERNO_VOL[APER]),
    # pré-venda do dia (volume pela rota da META) e setembro inteiro
    _nf(OUT, DIA, NORMAL, 2.0), _nf(SET, "2026-09-03", NORMAL, 30.0),
    # cobertura do mês (rota da venda)
    _cb(OUT, "2026-10-05", NORMAL, 1), _cb(OUT, "2026-10-06", NORMAL, 2), _cb(OUT, "2026-10-06", OUTRA, 3),
    _cb(OUT, "2026-10-05", NORMAL, 4, ag=AG_SPI), _cb(OUT, "2026-10-05", OUTRA, 5, ag=AG_SPI),
    _cb(OUT, "2026-10-06", "EV1", 9, gcc="Gc. G1"),                    # cobertura das EV*: entra na oculta
    _cb(OUT, DIA, NORMAL, 1), _cb(SET, "2026-09-03", NORMAL, 1), _cb(SET, "2026-09-04", NORMAL, 2),
    # B2B (não é agrupador: ORIGEM_Pedido)
    _b2b(OUT, "2026-10-05", NORMAL, 1, fat=500.0), _b2b(OUT, "2026-10-06", NORMAL, 2, fat=250.5),
    _b2b(OUT, "2026-10-06", NORMAL, 3, cob=0, fat=-50.5),              # devolução: faturamento negativo
    _b2b(OUT, "2026-10-06", OUTRA, 4, fat=100.0),
    _b2b(OUT, "2026-10-06", NORMAL, 7, fat=900.0, origem="Coke ToGo"),  # outra origem: fora
    _b2b(OUT, "2026-10-06", "EV1", 8, fat=70.0, gcc="Gc. G1"),
    # curva da META_NEG (rota da meta) e meta do dia
    _neg(OUT, "2026-10-05", NORMAL, AG_SAB, 40.0), _neg(OUT, "2026-10-20", NORMAL, AG_SAB, 60.0),
    _neg(OUT, "2026-10-20", NORMAL, M.ITENS_CADERNO_VOL[APER], 15.0),
    _dia(OUT, "2026-10-13", NORMAL, AG_SAB, 5.0),
    # metas (consulta à parte das vendas)
    _meta(OUT, NORMAL, AG_SAB, mv=100.0, mn=100.0), _meta(OUT, NORMAL, M.ITENS_CADERNO_VOL[APER], mn=15.0),
    _meta(OUT, NORMAL, AG_FINI, mc=0.0), _meta(OUT, NORMAL, AG_SPI, mc=3.0), _meta(OUT, OUTRA, AG_SPI, mc=2.0),
    _meta(OUT, NEUTRALIZA, AG_SAB, mv=20.0, mn=20.0),
    _meta_b2b(OUT, NORMAL, cob=5, fat=1000.0), _meta_b2b(OUT, OUTRA, cob=2, fat=200.0),
    # DEL VALLE FRUT na G1 (fora da G2): no painel o extra VOL DEL VALLE FRUT só existe na G2, mas o ITEM da
    # planilha vale em TODAS as gerências (decisão da Karen, 30/11/2026) e a conta é a mesma dos macros
    _nf(OUT, "2026-10-05", NORMAL, 50.0, ag=AG_DVF), _nf(OUT, "2026-10-12", NORMAL, 25.0, ag=AG_DVF),
    _meta(OUT, NORMAL, AG_DVF, mv=200.0, mn=200.0),
    _neg(OUT, "2026-10-05", NORMAL, AG_DVF, 80.0), _neg(OUT, "2026-10-20", NORMAL, AG_DVF, 120.0),
    _dia(OUT, "2026-10-13", NORMAL, AG_DVF, 9.0),
]


def _dia_pre(cal_):
    """A data da pré-venda já resolvida: a BUSCA dela, desde 07/12/2026, é do caderno.py (TestDiaPreVenda)."""
    return caderno.DiaPreVenda.fixo(cal_, date.fromisoformat(DIA))


def _carga(linhas=FATOS, c=None, **kw):
    cons = ConsultaItens(linhas, **kw)
    # a data da pré-venda vem pronta (DiaPreVenda.fixo): a BUSCA dela, desde 07/12/2026, é do caderno.py e está
    # coberta em tests/test_caderno.py (TestDiaPreVenda). Aqui o cenário é o dos itens.
    cal_ = c or cal()
    carga = CI.Carga(cons, cal_, _dia_pre(cal_), date(2026, 9, 1), ["Gc. G1"], None, limite_s=30)
    return cons, carga.resultado()


ROTAS = [NORMAL, OUTRA, NEUTRALIZA, VIRTUAL, OCULTA]
EVENTUAIS = {OCULTA: "G1"}


def _chave(c=None, linhas=FATOS, rotas=ROTAS, **kw):
    _, (d, avisos) = _carga(linhas, c, **kw)
    assert d is not None, avisos
    return CI.chave(d, c or cal(), rotas, EVENTUAIS, lambda r, por_ind, segs: por_ind)


# ---------------------------------------------------------------- mapeamento e casamento do item
class TestMapeamento(unittest.TestCase):
    def test_itens_nao_entram_nos_indices_do_painel(self):
        """O índice dos itens é próprio: nenhum nó de indicador novo no payload (nem na oculta das EV*)."""
        self.assertEqual(M.item_caderno_volume(AG_SAB), SAB)
        self.assertEqual(M.item_caderno_cobertura(AG_FINI), FINI)
        self.assertIsNone(M.item_caderno_volume("Refrigerantes"))
        self.assertIsNone(M.item_caderno_cobertura("Cctm 2l Pet"))
        # o índice dos itens é SEPARADO do do painel: um agrupador que serve aos dois (Powerade, Kapo, Artd Ko,
        # Refri Sabores Zero, Eisenbahn, Del Valle Frut) responde em cada um com a chave daquele índice, e o item
        # nunca vira nó de indicador novo — é isso que mantém as consultas e o nó do payload como estão
        self.assertEqual(M.item_caderno_volume("Powerade"), "POWERADE")        # item de VOLUME da planilha
        self.assertEqual(M.indicador_cobertura("Powerade"), "POWERADE")        # cobertura do painel (ICS GC)
        self.assertIsNone(M.indicador_volume("Powerade"))                      # nunca macro de volume
        self.assertIsNone(M.item_caderno_cobertura("Powerade"))                # nunca item de cobertura
        # nenhum item de volume da planilha vira macro de volume do painel
        for ag in M.ITENS_CADERNO_VOL.values():
            self.assertIn(M.indicador_volume(ag), (None, "VOL DEL VALLE FRUT"), ag)
        # nenhum item de COBERTURA da planilha é cobertura do painel (senão o `pos.index` da validação pegaria a
        # posição do painel em vez da do item na PRE_VENDA)
        for ag in M.ITENS_CADERNO_COB.values():
            self.assertIsNone(M.indicador_cobertura(ag), ag)
        for k in M.INDICADORES_CADERNO_ITENS_COB:
            self.assertNotIn(k, M.INDICADORES_CADERNO_COB_PAINEL, k)
        # os nomes dos itens de volume nunca colidem com os do painel na MESMA tabela de índice
        for k in M.INDICADORES_CADERNO_ITENS_VOL:
            self.assertNotIn(k, M.INDICADORES_CADERNO_VOL_PAINEL, k)
        # as listas de agrupador das consultas de HOJE não mudaram (os itens vão em consultas próprias)
        self.assertEqual(M.AGRUPADORES_CADERNO_VOL, M.AGRUPADORES_VOLUME_CONSULTA)
        self.assertEqual(M.AGRUPADORES_CADERNO_COB,
                         [M.AGRUPADORES_COBERTURA[k] for k in M.INDICADORES_CADERNO_COB_PAINEL])

    def test_tabelas_de_indice_so_crescem_no_fim(self):
        self.assertEqual(M.INDICADORES_CADERNO_VOL[:6], M.INDICADORES_CADERNO_VOL_PAINEL)
        self.assertEqual(M.INDICADORES_CADERNO_VOL[6:], M.INDICADORES_CADERNO_ITENS_VOL)
        self.assertEqual(M.INDICADORES_CADERNO_COB[:16], M.INDICADORES_CADERNO_COB_PAINEL)
        self.assertEqual(M.INDICADORES_CADERNO_COB[16:], list(M.ITENS_CADERNO_COB))
        self.assertEqual(CI.FAT, [B2B])
        self.assertNotIn(M.CHAVE_CADERNO_ITENS, CHAVES_PAYLOAD)
        # as 6 entradas de 27/11/2026 ficam nas posições publicadas: o B2B é o ÍNDICE 2 de IND_COB, não o último
        self.assertEqual(CI.VOL[:3], [SAB, RZERO, APER])
        self.assertEqual(CI.COB[:3], [SPI, FINI, B2B])
        self.assertEqual(CI.COB.index(B2B), 2)
        self.assertEqual(CI.COB[3:], ["ARTD 3 SKUS", "SKYY"])          # os de 30/11 vêm ATRÁS do B2B
        self.assertEqual(CI.COB_AG, [k for k in CI.COB if k != B2B])   # a ordem de COB, sem o B2B
        # nome repetido DENTRO de uma tabela de índice quebraria a busca por nome: nunca
        for tabela in (CI.VOL, CI.COB, CI.FAT, M.INDICADORES_CADERNO_VOL, M.INDICADORES_CADERNO_COB):
            self.assertEqual(len(tabela), len(set(tabela)), tabela)
        # o macro de cada item de volume está declarado e é um dos 5
        for k in M.INDICADORES_CADERNO_ITENS_VOL:
            self.assertIn(M.MACRO_DO_ITEM_CADERNO[k], M.INDICADORES_VOLUME)

    def test_lista_fechada_casa_exato_e_nunca_por_semelhanca(self):
        """Desde 30/11/2026 a lista é FECHADA (M.ITENS_CADERNO): item -> agrupador EXATO, nunca "contém"."""
        # a tabela única é a ÚNICA fonte: as derivadas saem dela, na mesma ordem
        self.assertEqual(CI.VOL, [k for k, m, _, _ in M.ITENS_CADERNO if m == "vol"])
        self.assertEqual(CI.COB, [k for k, m, _, _ in M.ITENS_CADERNO if m == "cob"])
        self.assertEqual(M.AGRUPADORES_CADERNO_ITENS,
                         {k: ag for k, _, ag, _ in M.ITENS_CADERNO if ag})
        self.assertNotIn(B2B, M.AGRUPADORES_CADERNO_ITENS)      # o B2B não é agrupador
        # casamento EXATO: a variante não entra, mesmo contendo o nome do agrupador da lista
        self.assertEqual(M.item_caderno_volume("Sprite"), "SPRITE")
        for variante in ("Sprite - 2000ml", "Sprite Individual", "Sprite 2l"):
            self.assertIsNone(M.item_caderno_volume(variante), variante)
        self.assertEqual(M.item_caderno_volume("Eisenbahn"), "EISENBAHN")
        for variante in ("Eisenbahn - 600ml", "Eisenbahn - 600ml Vr"):
            self.assertIsNone(M.item_caderno_volume(variante), variante)
        # "Refrigerantes Ss" NÃO é o agrupador de REFRI SS: a lista diz 'Refrigerantes Individual'
        self.assertIsNone(M.item_caderno_volume("Refrigerantes Ss"))
        self.assertEqual(M.item_caderno_volume("Refrigerantes Individual"), "REFRI SS")
        # ARTD 3 SKUS -> 'Artd 5 Skus' (a planilha diz 3 SKUs; o agrupador é este) e não 'Artd Ko'
        self.assertEqual(M.item_caderno_cobertura("Artd 5 Skus"), "ARTD 3 SKUS")
        self.assertEqual(M.item_caderno_volume("Artd Ko"), "ARTD KO")
        # a grafia da fonte manda: 'Sol Premiun', não 'Sol Premium'
        self.assertEqual(M.item_caderno_volume("Sol Premiun"), "SOL")
        self.assertIsNone(M.item_caderno_volume("Sol Premium"))
        # normalizar continua valendo (acento, caixa e espaço), só não vale "contém"
        self.assertEqual(M.item_caderno_volume("  refri   zero "), RZERO)
        # os 15 itens de 30/11/2026, na ordem decidida pela Karen
        self.assertEqual(CI.VOL[3:], ["REFRI SS", "REFRI SABORES ZERO", "REFRI RETORNAVEIS", "SPRITE", "SUCOS",
                                      "POWERADE", "KAPO", "ARTD KO", "MONSTER", "SOL", "EISENBAHN",
                                      "EISENBAHN ESTILOS", "DEL VALLE FRUT"])
        # REFRI SABORES = SABORES TT: é o MESMO item, não uma entrada nova (decisão da Karen, 30/11/2026)
        self.assertEqual(M.EQUIVALENCIAS_CADERNO_ITENS["REFRI SABORES"], SAB)
        self.assertNotIn("REFRI SABORES", CI.VOL)
        for nome, alvo in M.EQUIVALENCIAS_CADERNO_ITENS.items():
            self.assertNotIn(nome, CI.VOL + CI.COB, nome)
            self.assertTrue(alvo in CI.VOL + CI.COB or alvo in M.AGRUPADORES_COBERTURA
                            or f"VOL {alvo}" in M.INDICADORES_VOLUME, alvo)

    def test_agrupador_da_lista_fora_da_fonte_deixa_o_item_null(self):
        """Agrupador que não existe na fonte: o item sai `null` em todas as rotas, nunca com outro agrupador."""
        # 'Fini' existe na fonte do cenário; um agrupador inventado não casa com nada
        self.assertIsNone(M.item_caderno_cobertura("Fini Doces 2026"))
        chave, _ = _chave()
        i = CI.COB.index(FINI)
        self.assertIsNotNone(chave["ROTAS"][NORMAL]["c"][i])          # com o agrupador certo, tem valor
        # um item cujo agrupador não aparece em nenhuma linha fica null em TODAS as rotas (SKYY não está no cenário)
        j = CI.COB.index("SKYY")
        for r in ROTAS:
            self.assertIsNone(chave["ROTAS"][r]["c"][j], r)


# ---------------------------------------------------------------- agregações puras
class TestAgregacoes(unittest.TestCase):
    def test_metas_pelo_maior_valor_por_rota(self):
        linhas = [_meta(OUT, NORMAL, AG_SAB, mv=100.0, mn=40.0), _meta(OUT, NORMAL, AG_SAB, mv=100.0, mn=60.0),
                  _meta(OUT, NORMAL, AG_FINI, mc=3.0), _meta(OUT, NORMAL, AG_FINI, mc=5.0)]
        mv, mc, mn = CI.metas_por_rota(linhas)
        self.assertEqual(mv[NORMAL][SAB], 100.0)          # o maior, nunca a soma (o servidor não soma)
        self.assertEqual(mc[NORMAL][FINI], 5.0)
        self.assertEqual(mn[NORMAL][SAB], 100.0)          # META_NEG é somada

    def test_b2b_por_rota_com_as_ev(self):
        linhas = [_b2b(OUT, "2026-10-05", NORMAL, 1, fat=10.0), _b2b(OUT, "2026-10-06", NORMAL, 1, fat=5.0),
                  _b2b(OUT, "2026-10-06", NORMAL, 2, cob=0, fat=-2.0),
                  _b2b(OUT, "2026-10-06", "EV1", 9, fat=7.0, gcc="Gc. G1")]
        cob, cob_ev, fat, fat_ev = CI.b2b_por_rota(linhas)
        self.assertEqual(cob[NORMAL], {1})                # clientes DISTINTOS (o 1 comprou duas vezes)
        self.assertEqual(fat[NORMAL], 13.0)               # 10 + 5 - 2: a devolução entra
        self.assertEqual(cob_ev, {"G1": {9}})
        self.assertEqual(fat_ev, {"G1": 7.0})

    def test_metas_b2b_pelo_maior_por_rota(self):
        cob, fat = CI.metas_b2b_por_rota([_meta_b2b(OUT, NORMAL, 5, 100.0), _meta_b2b(OUT, NORMAL, 5, 100.0)])
        self.assertEqual((cob[NORMAL], fat[NORMAL]), (5.0, 100.0))

    def test_volume_pela_rota_do_cliente_como_os_macros(self):
        por_rota, ev = caderno.real_por_rota([l for l in FATOS if CM.NF_STATUS in l and l[CM.ANOMES] == OUT],
                                             CM.ROTA, M.item_caderno_volume, CI.VOL)
        self.assertEqual(por_rota[NORMAL][SAB], 32.0)     # 10 + 20 + 2 (o dia 09/10 também é do mês); sem a cancelada
        self.assertEqual(por_rota[NORMAL][APER], 6.0)
        self.assertEqual(ev, {"G1": {SAB: 5.0}})          # só a venda EV* com rota da meta
        self.assertEqual(por_rota["EV2"][SAB], 8.0)       # fica na rota EV*, que não existe no payload


# ---------------------------------------------------------------- a chave
class TestChave(unittest.TestCase):
    def test_forma(self):
        chave, avisos = _chave()
        self.assertEqual(avisos, [])
        self.assertEqual(list(chave), ["IND_VOL", "IND_COB", "IND_FAT", "AGRUPADOR", "ROTAS"])
        self.assertEqual(chave["IND_VOL"], M.INDICADORES_CADERNO_ITENS_VOL)
        self.assertEqual(chave["IND_COB"], M.INDICADORES_CADERNO_ITENS_COB)
        self.assertEqual(chave["IND_FAT"], [B2B])
        self.assertEqual(chave["AGRUPADOR"], dict(M.AGRUPADORES_CADERNO_ITENS))
        self.assertNotIn(B2B, chave["AGRUPADOR"])          # o B2B não tem agrupador
        self.assertEqual(list(chave["ROTAS"]), ROTAS)
        for vals in chave["ROTAS"].values():
            self.assertEqual((len(vals["v"]), len(vals["c"]), len(vals["f"])),
                             (len(CI.VOL), len(CI.COB), len(CI.FAT)))

    def test_del_valle_frut_vale_fora_da_g2_e_com_a_conta_dos_macros(self):
        """O item DEL VALLE FRUT não tem porteiro de gerência: o cenário é da G1 e ele sai com valor.

        No painel, o extra VOL DEL VALLE FRUT só existe na G2 (`M.VOLUME_EXTRA[...]['gcs']`); o ITEM da planilha
        vale nas 16 (decisão da Karen, 30/11/2026). Na G2 os dois têm de dar o MESMO número rota a rota, e é por
        isso que este teste confere o par do item contra `modelo.indicador_volume` com as MESMAS entradas: as duas
        contas são as mesmas funções (`meta_e_restante` + `tendencia`), sem fórmula nova.
        """
        self.assertFalse(M.volume_extra_da_gc("VOL DEL VALLE FRUT", "G1"))   # no painel, só na G2
        self.assertTrue(M.volume_extra_da_gc("VOL DEL VALLE FRUT", "G2"))
        chave, avisos = _chave()
        self.assertEqual(avisos, [])
        v = chave["ROTAS"][NORMAL]["v"][CI.VOL.index(DVF)]
        self.assertIsNotNone(v)                                   # rota da G1 COM valor: nenhum porteiro de GC
        meta, real, rest, dia, tend = v
        self.assertEqual((meta, real, dia), (200.0, 75.0, 9.0))   # META_VOLUME, Vol Real (50 + 25), meta do dia
        # a MESMA conta do painel: meta_e_restante (direto, pela rota da meta) + modelo.indicador_volume
        m2, r2, _caso = modelo.meta_e_restante(200.0, 200.0, 120.0, 21 - 7, 21, direto=True)
        bloco = modelo.indicador_volume(VolumeRota(meta=m2, real=75.0, neg_restante=r2, meta_dia_hoje=9.0), cal())
        self.assertEqual([meta, real, rest, dia, tend],
                         [bloco["meta"], bloco["real"], bloco["negRestante"], bloco["metaDia"],
                          bloco["tendencia"]])

    def test_powerade_de_volume_nao_mexe_na_cobertura_powerade(self):
        """POWERADE é item de VOLUME na planilha e indicador de COBERTURA no painel: dois índices, dois lugares."""
        self.assertIn(PWD, CI.VOL)                       # volume, na CADERNO_ITENS
        self.assertNotIn(PWD, CI.COB)                    # nunca cobertura dos itens
        self.assertIn(PWD, M.INDICADORES_CADERNO_COB_PAINEL)   # cobertura do painel, onde sempre esteve
        self.assertEqual(M.item_caderno_volume("Powerade"), PWD)
        self.assertIsNone(M.item_caderno_cobertura("Powerade"))
        self.assertEqual(M.indicador_cobertura("Powerade"), PWD)
        # o agrupador 'Powerade' não entrou na consulta de COBERTURA dos itens, só na de volume
        self.assertIn("Powerade", M.AGRUPADORES_CADERNO_ITENS_VOL)
        self.assertNotIn("Powerade", M.AGRUPADORES_CADERNO_ITENS_COB)
        # sem dado de Powerade no cenário, o item sai null — e nada é tomado da cobertura do painel
        chave, _ = _chave()
        for r in ROTAS:
            self.assertIsNone(chave["ROTAS"][r]["v"][CI.VOL.index(PWD)], r)

    def test_volume_com_meta_tendencia_e_meta_do_dia(self):
        v = _chave()[0]["ROTAS"][NORMAL]["v"][0]           # SABORES TT: META_VOLUME 100, META_NEG 100 (direto)
        meta, real, rest, dia, tend = v
        self.assertEqual((meta, real), (100.0, 32.0))
        self.assertEqual(rest, 60.0)                       # a META_NEG de hoje ao fim do mês, sem escalonar
        self.assertEqual(dia, 5.0)                         # META_RECUPERAVEL_ROTA de hoje pela rota da meta
        self.assertEqual(tend, 92.0)                       # Real + Neg Restante

    def test_volume_sem_meta_volume_usa_a_soma_da_meta_neg(self):
        v = _chave()[0]["ROTAS"][NORMAL]["v"][2]           # APERITIVO: só META_NEG (caso SEM_META_ROTA)
        self.assertEqual((v[0], v[1], v[2]), (15.0, 6.0, 15.0))
        self.assertEqual(v[4], 21.0)

    def test_real_sem_meta_nenhuma_entra_com_meta_0(self):
        """R-VOL-13: Real sem META_VOLUME nem META_NEG = meta 0 e tendência = Real (soma no total como o SAC)."""
        v = _chave()[0]["ROTAS"][OUTRA]["v"][0]
        self.assertEqual(v, [0, 7.0, 0.0, 0.0, 7.0])

    def test_null_onde_a_rota_nao_tem_o_item(self):
        chave = _chave()[0]
        self.assertIsNone(chave["ROTAS"][VIRTUAL]["v"][1])          # REFRI ZERO: sem meta e sem venda
        self.assertIsNone(chave["ROTAS"][OUTRA]["v"][2])            # APERITIVO só existe na G111
        self.assertEqual(chave["ROTAS"][VIRTUAL]["v"][0][1], 3.0)   # a virtual tem SABORES TT (Real sem meta)
        self.assertEqual(chave["ROTAS"][NEUTRALIZA]["v"][0][:2], [20.0, 4.0])

    def test_cobertura_meta_0_x_sem_linha_de_meta(self):
        """R-INC-04: linha com meta 0 = meta 0 com o Real; rota SEM linha de meta = indisponível (null)."""
        chave = _chave()[0]
        self.assertEqual(chave["ROTAS"][NORMAL]["c"][1], [0, 2])    # FINI: meta 0 e 2 clientes
        self.assertIsNone(chave["ROTAS"][OUTRA]["c"][1])            # FINI sem linha de meta na G112
        self.assertEqual(chave["ROTAS"][NORMAL]["c"][0], [3, 1])    # SPRITE INDIVIDUAL
        self.assertEqual(chave["ROTAS"][OUTRA]["c"][0], [2, 1])

    def test_b2b_cobertura_e_faturamento(self):
        chave = _chave()[0]
        self.assertEqual(chave["ROTAS"][NORMAL]["c"][2], [5, 2])    # 2 clientes distintos pelo B2B (o 3 tem cob 0)
        self.assertEqual(chave["ROTAS"][NORMAL]["f"][0], [1000.0, 700.0])   # 500 + 250,5 - 50,5
        self.assertEqual(chave["ROTAS"][OUTRA]["f"][0], [200.0, 100.0])
        self.assertIsNone(chave["ROTAS"][NEUTRALIZA]["c"][2])       # sem linha de META_B2B: indisponível
        self.assertIsNone(chave["ROTAS"][NEUTRALIZA]["f"][0])

    def test_rota_oculta_das_ev(self):
        """Meta 0, tendência = Real, meta do dia 0 e sem Neg Restante, como os macros."""
        vals = _chave()[0]["ROTAS"][OCULTA]
        self.assertEqual(vals["v"][0], [0, 5.0, 0.0, 0.0, 5.0])
        self.assertIsNone(vals["v"][1])
        self.assertEqual(vals["c"][1], [0, 1])                     # FINI: o cliente coberto da EV1
        self.assertEqual(vals["c"][2], [0, 1])                     # B2B cobertura das EV*
        self.assertEqual(vals["f"][0], [0, 70.0])

    def test_fechamento_sem_tendencia_nem_meta_do_dia(self):
        """R-MES-08: como os macros."""
        chave = _chave(c=cal(fechamento=True))[0]
        v = chave["ROTAS"][NORMAL]["v"][0]
        self.assertEqual(v[0], 100.0)
        self.assertEqual(v[2:], [None, None, None])
        self.assertEqual(chave["ROTAS"][OCULTA]["v"][0], [0, 5.0, None, None, None])
        self.assertEqual(chave["ROTAS"][NORMAL]["c"][1], [0, 2])   # a cobertura não muda no fechamento

    def test_sem_as_colunas_do_b2b_os_dois_itens_ficam_null(self):
        chave, avisos = _chave(sem_b2b=True)
        self.assertEqual(avisos, [])
        self.assertEqual(chave["IND_COB"], M.INDICADORES_CADERNO_ITENS_COB)   # a tabela de índice não muda
        for r in ROTAS:
            self.assertIsNone(chave["ROTAS"][r]["c"][2])
            self.assertIsNone(chave["ROTAS"][r]["f"][0])
        self.assertEqual(chave["ROTAS"][NORMAL]["c"][1], [0, 2])   # o resto continua


# ---------------------------------------------------------------- falhas
class TestFalhas(unittest.TestCase):
    def test_nan_tira_a_chave(self):
        linhas = [l for l in FATOS if l is not FATOS[0]] + [_nf(OUT, "2026-10-05", NORMAL, math.nan)]
        chave, avisos = _chave(linhas=linhas)
        self.assertIsNone(chave)
        self.assertTrue(avisos and avisos[0].startswith(f"{M.CHAVE_CADERNO_ITENS} fora do payload:"), avisos)

    def test_volume_negativo_tira_a_chave(self):
        linhas = [l for l in FATOS if not (CM.NF_STATUS in l and l.get(CM.ROTA) == VIRTUAL)]
        linhas += [_nf(OUT, "2026-10-05", VIRTUAL, -50.0)]
        chave, avisos = _chave(linhas=linhas)
        self.assertIsNone(chave)
        self.assertIn("negativo", avisos[0])

    def test_meta_do_dia_negativa_e_aceita(self):
        """R-UI-11: metaDia <= 0 é "Meta batida!" — no payload real de 27/11/2026 a meta do dia dos macros é
        negativa em 239 blocos. Rejeitá-la tirava a chave inteira do payload (achado da rodada com dado real)."""
        linhas = [l for l in FATOS if CM.META_RECUPERAVEL not in l]
        linhas += [_dia(OUT, "2026-10-13", NORMAL, AG_SAB, -2.5)]
        chave, avisos = _chave(linhas=linhas)
        self.assertEqual(avisos, [])
        self.assertEqual(chave["ROTAS"][NORMAL]["v"][0][3], -2.5)
        erros, _ = validar_payload({**_payload()[1], M.CHAVE_CADERNO_ITENS: chave})
        self.assertEqual([e for e in erros if M.CHAVE_CADERNO_ITENS in e], [])

    def test_faturamento_negativo_e_aceito(self):
        """Devolução: o faturamento pode ser negativo (a validação só avisa)."""
        linhas = [l for l in FATOS if CM.ORIGEM_PEDIDO not in l]   # a META_B2B da G111 continua em FATOS
        linhas += [_b2b(OUT, "2026-10-06", NORMAL, 1, cob=0, fat=-900.0)]
        chave, avisos = _chave(linhas=linhas)
        self.assertEqual(avisos, [])
        self.assertEqual(chave["ROTAS"][NORMAL]["f"][0], [1000.0, -900.0])

    def test_falha_da_consulta_do_mes_tira_a_chave(self):
        _, (d, avisos) = _carga(falha=lambda sel, f: CM.META_COBERTURA in sel)
        self.assertIsNone(d)
        self.assertTrue(avisos[0].startswith(f"{M.CHAVE_CADERNO_ITENS} fora do payload:"), avisos)

    def test_falha_so_da_pre_venda_mantem_a_chave(self):
        """Os três blocos são independentes: a chave do mês continua e só o fim da PRE_VENDA fica fora."""
        _, (d, avisos) = _carga(falha=lambda sel, f: f and f"{CM.DATA} eq " in f and CM.NF_STATUS in sel)
        self.assertIsNotNone(d)
        self.assertEqual(avisos, [])
        self.assertTrue(d.pre.erro)
        self.assertFalse(d.cheio.erro)
        pre = {"IND_VOL": ["X"], "IND_COB": ["Y"], "ROTAS": {NORMAL: {"v": [1.0], "c": [2]}}}
        cheio = {"IND_VOL": ["X"], "IND_COB": ["Y"], "ROTAS": {NORMAL: {"v": [1.0], "c": [2]}}}
        avisos = CI.acrescentar(pre, cheio, d, [NORMAL], {}, {NORMAL: {SAB}}, lambda r, p, s: p)
        self.assertEqual(pre["IND_VOL"], ["X"])                    # intacta: o bloco com erro não acrescenta nada
        self.assertEqual(pre["ROTAS"][NORMAL], {"v": [1.0], "c": [2]})
        self.assertEqual(cheio["IND_VOL"], ["X"] + CI.VOL)          # o mês anterior inteiro entrou
        self.assertTrue(any(M.CHAVE_PRE_VENDA in a for a in avisos), avisos)

    def test_passou_do_limite_nao_espera(self):
        cons = ConsultaItens(FATOS, atraso=3.0)
        inicio = time.monotonic()
        c_ = cal()
        carga = CI.Carga(cons, c_, _dia_pre(c_), date(2026, 9, 1), ["Gc. G1"], None, limite_s=0.3)
        d, avisos = carga.resultado()
        self.assertLess(time.monotonic() - inicio, 2.5)
        self.assertIsNone(d)
        self.assertIn("passaram de", avisos[0])

    # ---- prazo (15/12/2026): o limite vale para o NÚCLEO; consulta acessória atrasada fica fora, a chave não
    def _carga_lenta(self, lenta, limite_s=1.5, folga=0.3, atraso=4.0):
        """Carga com só as consultas que casam `lenta(select, filtro)` atrasadas de `atraso` s."""
        class Lenta(ConsultaItens):
            def linhas(self_, objeto, select, filtro=None, top=None, orderby=None):
                if lenta(select, filtro or ""):
                    time.sleep(atraso)
                return super().linhas(objeto, select, filtro, top, orderby)
        c_ = cal()
        antes = CI.FOLGA_S
        CI.FOLGA_S = folga
        try:
            inicio = time.monotonic()
            carga = CI.Carga(Lenta(FATOS), c_, _dia_pre(c_), date(2026, 9, 1), ["Gc. G1"], None,
                             limite_s=limite_s)
            res = carga.resultado()
            return res, time.monotonic() - inicio
        finally:
            CI.FOLGA_S = antes

    def test_real_do_item_atrasado_nao_tira_a_chave(self):
        """O caso de 15/12/2026: as consultas do ARTD 3 SKUS (CD_PRODUTO no select) atrasam; a chave sai com os
        outros itens e só os itens de REAL_ITEM_CADERNO ficam sem Real (null), nos três blocos."""
        (d, avisos), seg = self._carga_lenta(lambda sel, f: "CD_PRODUTO_Produto" in sel)
        self.assertLess(seg, 2.5)
        self.assertIsNotNone(d, avisos)
        self.assertEqual(avisos, [])
        itens = set(CI.REGRAS_REAL)
        self.assertTrue(itens)
        self.assertEqual((d.sem_real, d.pre_sem_real, d.cheio_sem_real), (itens, itens, itens))
        _, normal = _carga()
        self.assertEqual(d.vol, normal[0].vol)          # o volume dos itens não muda
        chave = CI.chave(d, cal(), ROTAS, EVENTUAIS, lambda r, por_ind, segs: por_ind)
        self.assertIsNotNone(chave)

    def test_pre_venda_atrasada_nao_tira_a_chave(self):
        (d, avisos), _ = self._carga_lenta(lambda sel, f: f"{CM.DATA} eq {DIA}" in f)
        self.assertIsNotNone(d, avisos)
        self.assertTrue(d.pre.erro)
        self.assertIn("TempoEsgotado", d.pre.erro)
        # (16/12/2026) a pré-venda lenta segura as 3 vagas da fila, e o mês anterior inteiro, que vem DEPOIS
        # dela na ordem de prioridade, também pode ficar fora: o que não pode é o núcleo sair

    def test_mes_anterior_atrasado_nao_tira_a_pre_venda(self):
        """O mês anterior inteiro é o ÚLTIMO da fila: atrasado, ele não segura nem a chave nem a pré-venda."""
        (d, avisos), _ = self._carga_lenta(lambda sel, f: f"{CM.ANOMES} eq '{SET}'" in f)
        self.assertIsNotNone(d, avisos)
        self.assertTrue(d.cheio.erro)
        self.assertIn("TempoEsgotado", d.cheio.erro)
        self.assertFalse(d.pre.erro)
        self.assertEqual(d.sem_real, set())             # o Real do ARTD 3 SKUS do mês entrou

    def test_nucleo_atrasado_ainda_tira_a_chave(self):
        (d, avisos), seg = self._carga_lenta(lambda sel, f: CM.META_COBERTURA in sel)
        self.assertLess(seg, 2.5)
        self.assertIsNone(d)
        self.assertIn("passaram de", avisos[0])

    def test_nucleo_vem_antes_na_fila(self):
        """(16/12/2026) Com o Datasphere lento, a fila de `SIMULTANEAS` dava a vaga na ordem do dicionário e o mês
        anterior inteiro passava na frente do B2B: uma consulta do NÚCLEO estourou o prazo e a chave saiu
        inteira. Agora toda acessória espera o núcleo; e entre elas, Real do item < pré-venda < mês anterior."""
        ordem, trava = [], threading.Lock()

        def tarefa(nome):
            def fn():
                with trava:
                    ordem.append(nome)
                time.sleep(0.02)
                return nome
            return fn

        nomes = ["cheio_vol", "vol", "pre_vol", "real|X", "cheio_real|X", "metas_b2b", "pre_real|X", "b2b"]
        res = caderno._tolerante(
            CI._limitado({n: tarefa(n) for n in nomes}, 1))
        self.assertEqual({n: v for n, (v, _) in res.items()}, {n: n for n in nomes})
        self.assertEqual(ordem, ["vol", "metas_b2b", "b2b", "real|X", "pre_vol", "pre_real|X",
                                 "cheio_vol", "cheio_real|X"])
        self.assertEqual([CI.prioridade(n) for n in ordem], [0, 0, 0, 1, 2, 2, 3, 3])

    def test_fila_respeita_o_limite_de_simultaneas(self):
        em_voo, pico, trava = [0], [0], threading.Lock()

        def fn():
            with trava:
                em_voo[0] += 1
                pico[0] = max(pico[0], em_voo[0])
            time.sleep(0.03)
            with trava:
                em_voo[0] -= 1

        nomes = ["vol", "cob", "pre_vol", "cheio_cob", "real|X", "neg_mes", "pre_cob", "metas_vol"]
        res = caderno._tolerante(CI._limitado({n: fn for n in nomes}, 3))
        self.assertTrue(all(erro is None for _, erro in res.values()))
        self.assertEqual(pico[0], 3)

    def test_vaga_depois_do_prazo_nem_consulta(self):
        """Quem só ganha a vaga depois do prazo volta como TempoEsgotado SEM consultar (não pesa no Datasphere)."""
        chamou = []

        def lenta():
            time.sleep(0.4)
            return 1

        def rapida():
            chamou.append(1)
            return 2

        prazo = time.monotonic() + 0.2
        res = caderno._tolerante(CI._limitado({"vol": lenta, "cheio_vol": rapida}, 1, prazo=prazo), prazo)
        self.assertIsInstance(res["vol"][1], caderno.TempoEsgotado)
        self.assertIsInstance(res["cheio_vol"][1], caderno.TempoEsgotado)
        time.sleep(0.4)                                   # a lenta termina e libera a vaga depois do prazo
        self.assertEqual(chamou, [])

    def test_aviso_diz_quais_consultas_do_nucleo_atrasaram(self):
        (d, avisos), _ = self._carga_lenta(lambda sel, f: CM.META_COBERTURA in sel)
        self.assertIsNone(d)
        self.assertIn("metas_cob", avisos[0])

    def test_threads_daemon(self):
        """Uma consulta presa não segura o fim do processo (ThreadPoolExecutor seguraria)."""
        c_ = cal()
        carga = CI.Carga(ConsultaItens(FATOS, atraso=5.0), c_, _dia_pre(c_), date(2026, 9, 1),
                         ["Gc. G1"], None, limite_s=0.2)
        carga.resultado()
        self.assertTrue(all(t.daemon for t in __import__("threading").enumerate() if t.name.startswith("caderno")))


# ---------------------------------------------------------------- o fim da PRE_VENDA e da MES_ANT_CHEIO
class TestAcrescentar(unittest.TestCase):
    def setUp(self):
        _, (self.d, _) = _carga()

    def _chaves(self):
        pre = {"DATA": DIA, "IND_VOL": list(M.INDICADORES_CADERNO_VOL_PAINEL),
               "IND_COB": list(M.INDICADORES_CADERNO_COB_PAINEL),
               "ROTAS": {r: {"v": [1.0] * 6, "c": [2] * 16} for r in ROTAS}}
        cheio = {"MES_LABEL": "Setembro/26", "TOTAL_DIAS_UTEIS": 21,
                 "IND_VOL": list(M.INDICADORES_CADERNO_VOL_PAINEL),
                 "IND_COB": list(M.INDICADORES_CADERNO_COB_PAINEL),
                 "ROTAS": {r: {"v": [1.0] * 6, "c": [2] * 16} for r in ROTAS}}
        return pre, cheio

    def test_posicoes_antigas_intactas_e_itens_no_fim(self):
        pre, cheio = self._chaves()
        chave, _ = _chave()
        avisos = CI.acrescentar(pre, cheio, self.d, ROTAS, EVENTUAIS, CI.disponiveis(chave),
                                lambda r, p, s: p)
        self.assertEqual(avisos, [])
        for d in (pre, cheio):
            self.assertEqual(d["IND_VOL"][:6], M.INDICADORES_CADERNO_VOL_PAINEL)
            self.assertEqual(d["IND_COB"][:16], M.INDICADORES_CADERNO_COB_PAINEL)
            self.assertEqual(d["IND_VOL"][6:], CI.VOL)
            self.assertEqual(d["IND_COB"][16:], list(M.ITENS_CADERNO_COB))   # o B2B NÃO entra aqui
            self.assertNotIn(B2B, d["IND_COB"])
            for r in ROTAS:
                self.assertEqual(d["ROTAS"][r]["v"][:6], [1.0] * 6)          # byte a byte o que já estava
                self.assertEqual(d["ROTAS"][r]["c"][:16], [2] * 16)
                self.assertEqual(len(d["ROTAS"][r]["v"]), 6 + len(CI.VOL))
                self.assertEqual(len(d["ROTAS"][r]["c"]), 16 + len(CI.COB_AG))
        self.assertEqual(pre["ROTAS"][NORMAL]["v"][6], 2.0)        # a pré-venda do dia 09/10 (rota da META)
        self.assertEqual(pre["ROTAS"][NORMAL]["c"][17], 1)         # FINI é a 2ª dos itens de cobertura
        self.assertEqual(pre["ROTAS"][NORMAL]["c"][16], 0)         # SPRITE INDIVIDUAL: tem o item, sem venda no dia
        self.assertEqual(cheio["ROTAS"][NORMAL]["v"][6], 30.0)     # setembro inteiro
        self.assertEqual(cheio["ROTAS"][NORMAL]["c"][17], 2)
        self.assertIsNone(pre["ROTAS"][VIRTUAL]["v"][7])           # null segue a disponibilidade na CADERNO_ITENS
        self.assertEqual(pre["ROTAS"][OUTRA]["v"][6], 0.0)         # tem o item e não vendeu no dia = 0, não null


# ---------------------------------------------------------------- payload completo e validação
# No payload completo o item tem de ser recorte do macro (é o que a validação confere), mas aqui o painel vem do
# sintético e os itens do ConsultaItens, que são dois cenários independentes: o sintético não tem Real em
# Dest+Art+Cnd nem em Still, então as linhas de Vol Real de APERITIVO e de DEL VALLE FRUT ficam fora do cenário do
# payload (como o FATOS_PAYLOAD do test_caderno.py). A meta delas continua, e o recorte com dado REAL é conferido
# pela seção E15 do conferir_tendencia.py.
FATOS_PAYLOAD = [l for l in FATOS
                 if l.get(CM.AGRUPADOR) not in (M.ITENS_CADERNO_VOL[APER], AG_DVF)]


class ComItens(ConsultaFalsa):
    """O sintético do front (mês de hoje) + as consultas dos itens respondidas pelo ConsultaItens."""

    def __init__(self, dados, linhas=FATOS_PAYLOAD, falha_itens=False, **kw):
        super().__init__(dados)
        self.simulado = ConsultaItens(linhas, falha=(lambda s, f: True) if falha_itens else None, **kw)

    def _dos_itens(self, select, filtro):
        f = filtro or ""
        return (any(f"'{ag}'" in f for ag in SO_DOS_ITENS)
                or CM.ORIGEM_PEDIDO in f or CM.META_B2B in select)

    def linhas(self, objeto, select, filtro=None, top=None, orderby=None):
        if objeto == M.OBJ_META and top is None and self._dos_itens(select, filtro):
            return self.simulado.linhas(objeto, select, filtro, top, orderby)
        return super().linhas(objeto, select, filtro, top, orderby)


def _payload(**kw):
    cons = ComItens(sintetico.dados(False), **kw)
    f = fontes.carregar(cons, AGORA)
    return f, montar_payload(f)


def _sem_itens(p: dict) -> dict:
    """O payload sem a chave nova e com a PRE_VENDA/MES_ANT_CHEIO truncadas nas posições do painel.

    As duas chaves do caderno do vendedor (GERENTE_NOMES e CADERNO_CLIENTES, PN-78) também saem: as consultas
    dele levam os agrupadores dos itens, então o `falha_itens` do ComItens derruba as dele junto; o que este
    teste prova é que nenhuma chave EXISTENTE muda. A COBERTOS_CADERNO (Etapa A da Prêmia Band) sai pelo mesmo
    motivo: ela vem da mesma carga dos itens.
    """
    fora = (M.CHAVE_CADERNO_ITENS, M.CHAVE_GERENTE_NOMES, M.CHAVE_CADERNO_CLIENTES,
            M.CHAVE_COBERTOS_CADERNO)
    out = {k: v for k, v in p.items() if k not in fora}
    for nome in (M.CHAVE_PRE_VENDA, M.CHAVE_MES_ANT_CHEIO):
        d = out.get(nome)
        if d is None:
            continue
        nv, nc = len(M.INDICADORES_CADERNO_VOL_PAINEL), len(M.INDICADORES_CADERNO_COB_PAINEL)
        out[nome] = {**d, "IND_VOL": d["IND_VOL"][:nv], "IND_COB": d["IND_COB"][:nc],
                     "ROTAS": {r: {"v": v["v"][:nv], "c": v["c"][:nc]} for r, v in d["ROTAS"].items()}}
    return out


class TestPayload(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.f, cls.p = _payload()

    def test_e_a_ultima_chave_e_opcional(self):
        # depois dela só as duas do caderno do vendedor (GERENTE_NOMES e CADERNO_CLIENTES, PN-78) e a
        # COBERTOS_CADERNO (Etapa A da Prêmia Band), opcionais
        sem_vendedor = [k for k in self.p if k not in (M.CHAVE_GERENTE_NOMES, M.CHAVE_CADERNO_CLIENTES,
                                                       M.CHAVE_COBERTOS_CADERNO)]
        self.assertEqual(sem_vendedor[-1], M.CHAVE_CADERNO_ITENS)
        self.assertEqual(sem_vendedor[-2], M.CHAVE_MES_ANT_CHEIO)
        self.assertNotIn(M.CHAVE_CADERNO_ITENS, CHAVES_PAYLOAD)

    def test_todas_as_rotas_do_payload_na_ordem(self):
        rotas = [r for svs in self.p["DATA"].values() for rs in svs.values() for r in rs]
        chave = self.p[M.CHAVE_CADERNO_ITENS]
        self.assertEqual(list(chave["ROTAS"]), rotas)
        for r in self.p["NEUTRALIZA_ROTAS"] + self.p["EVENTUAIS_ROTAS"]:
            if r in rotas:
                self.assertIn(r, chave["ROTAS"])

    def test_nenhuma_chave_existente_muda(self):
        """A chave fora (consulta falhou) = o resto do payload byte a byte igual."""
        _, sem = _payload(falha_itens=True)
        self.assertNotIn(M.CHAVE_CADERNO_ITENS, sem)
        self.assertEqual(serializar(_sem_itens(self.p)), serializar(_sem_itens(sem)))
        # e o nó do payload não ganhou indicador nenhum: toda chave de `indicators` é do PAINEL. Não dá para
        # procurar os nomes dos itens ali, porque desde 30/11/2026 POWERADE, KAPO, ARTD KO, REFRI SABORES ZERO e
        # EISENBAHN são, com o mesmo nome, indicadores de COBERTURA do painel (os itens são a medida de VOLUME,
        # e vivem só na CADERNO_ITENS)
        painel = {k for ks in M.GROUPS.values() for k in ks} | set(M.INDICADORES_VOLUME_TODOS)
        so_dos_itens = set(M.INDICADORES_CADERNO_ITENS_VOL + M.INDICADORES_CADERNO_ITENS_COB) - painel
        self.assertIn("DEL VALLE FRUT", so_dos_itens)        # o item não é o extra 'VOL DEL VALLE FRUT'
        for svs in self.p["DATA"].values():
            for rotas in svs.values():
                for d in rotas.values():
                    self.assertLessEqual(set(d["indicators"]), painel, sorted(set(d["indicators"]) - painel))
                    for k in so_dos_itens:
                        self.assertNotIn(k, d["indicators"])

    def test_tempos_e_validacao(self):
        self.assertIn("caderno_itens_s", self.f.tempos)
        self.assertIn("caderno_itens_espera_s", self.f.tempos)
        erros, avisos = validar_payload(self.p)
        self.assertEqual(erros, [])
        self.assertFalse([a for a in avisos if "maior que o do macro" in a], avisos)

    def test_tamanho(self):
        b = len(serializar({M.CHAVE_CADERNO_ITENS: self.p[M.CHAVE_CADERNO_ITENS]})) - 1
        self.assertLess(b, 40_000)
        # pior caso realista: 250 rotas com TODOS os itens preenchidos e números de 7 dígitos
        grande = dict(self.p[M.CHAVE_CADERNO_ITENS],
                      ROTAS={f"R{i:03d}": {"v": [[1234567.8, 2345678.9, 1000.0, 50.0, 3000.0]] * len(CI.VOL),
                                           "c": [[999, 888]] * len(CI.COB),
                                           "f": [[1234567.89, 2345678.9]] * len(CI.FAT)}
                             for i in range(250)})
        self.assertLess(len(serializar({M.CHAVE_CADERNO_ITENS: grande})), 1_000_000)


class TestMantemPublicado(unittest.TestCase):
    """A CADERNO_ITENS fora desta rodada (consulta presa no Datasphere) = fica a do payload publicado do MESMO
    dia (16/12/2026; caderno_itens.manter_publicado)."""

    @classmethod
    def setUpClass(cls):
        _, cls.pub = _payload()
        _, cls.sem = _payload(falha_itens=True)
        # o falha_itens derruba também as do caderno do vendedor (as consultas dele levam os itens)
        cls.fora = (M.CHAVE_GERENTE_NOMES, M.CHAVE_CADERNO_CLIENTES)

    def _atual(self):
        return json.loads(serializar(self.sem))

    def _pub(self):
        return json.loads(serializar(self.pub))

    def test_mesmo_dia_volta_a_chave_inteira_no_lugar_dela(self):
        atual = self._atual()
        self.assertNotIn(M.CHAVE_CADERNO_ITENS, atual)
        avisos = CI.manter_publicado(atual, self._pub())
        self.assertTrue(any("mantida a do payload publicado" in a for a in avisos), avisos)
        esperado = {k: v for k, v in self._pub().items() if k not in self.fora}
        # chaves, ORDEM e valores: CADERNO_ITENS, o fim da PRE_VENDA/MES_ANT_CHEIO e a COBERTOS_CADERNO
        self.assertEqual(list(atual), list(esperado))
        self.assertEqual(serializar(atual), serializar(esperado))
        erros, _ = validar_payload(atual)
        self.assertEqual(erros, [])

    def test_chave_desta_rodada_presente_nada_muda(self):
        atual = self._pub()
        outro = self._pub()
        outro[M.CHAVE_CADERNO_ITENS]["ROTAS"] = {}
        self.assertEqual(CI.manter_publicado(atual, outro), [])
        self.assertEqual(serializar(atual), serializar(self.pub))

    def test_sem_publicado_nada_muda(self):
        for pub in (None, {}, self._atual()):
            atual = self._atual()
            self.assertEqual(CI.manter_publicado(atual, pub), [])
            self.assertEqual(serializar(atual), serializar(self.sem))

    def test_outro_dia_nada_muda(self):
        for campo, valor in (("DIA_HOJE", 99), ("DIA_SEMANA", "Domingo"), ("MES_LABEL", "Janeiro/27"),
                             ("FECHAMENTO", True), ("DATA_ONTEM", "2000-01-01"), ("DIA_ONTEM", 98)):
            atual, pub = self._atual(), self._pub()
            pub[campo] = valor
            avisos = CI.manter_publicado(atual, pub)
            self.assertTrue(any("outro dia" in a and campo in a for a in avisos), (campo, avisos))
            self.assertEqual(serializar(atual), serializar(self.sem), campo)

    def test_outra_tabela_de_indice_nada_muda(self):
        atual, pub = self._atual(), self._pub()
        pub[M.CHAVE_CADERNO_ITENS]["IND_VOL"] = pub[M.CHAVE_CADERNO_ITENS]["IND_VOL"][:-1]
        avisos = CI.manter_publicado(atual, pub)
        self.assertTrue(any("outras tabelas de índice" in a for a in avisos), avisos)
        self.assertEqual(serializar(atual), serializar(self.sem))

    def test_rota_nova_fica_nula_e_rota_que_saiu_fica_fora(self):
        atual, pub = self._atual(), self._pub()
        rotas = list(pub[M.CHAVE_CADERNO_ITENS]["ROTAS"])
        nova = rotas[0]
        del pub[M.CHAVE_CADERNO_ITENS]["ROTAS"][nova]
        pub[M.CHAVE_CADERNO_ITENS]["ROTAS"]["ZZZ"] = pub[M.CHAVE_CADERNO_ITENS]["ROTAS"][rotas[1]]
        avisos = CI.manter_publicado(atual, pub)
        self.assertTrue(any(nova in a for a in avisos), avisos)
        r = atual[M.CHAVE_CADERNO_ITENS]["ROTAS"]
        self.assertEqual(list(r), rotas)
        self.assertNotIn("ZZZ", r)
        self.assertEqual(r[nova], {"v": [None] * len(CI.VOL), "c": [None] * len(CI.COB), "f": [None] * len(CI.FAT)})

    def test_pre_venda_de_outra_data_fica_sem_os_itens(self):
        atual, pub = self._atual(), self._pub()
        if M.CHAVE_PRE_VENDA not in atual:
            self.skipTest("sintético sem PRE_VENDA")
        pub[M.CHAVE_PRE_VENDA]["DATA"] = "2000-01-01"
        antes = serializar(atual[M.CHAVE_PRE_VENDA])
        avisos = CI.manter_publicado(atual, pub)
        self.assertTrue(any(M.CHAVE_PRE_VENDA in a and "outro DATA" in a for a in avisos), avisos)
        self.assertEqual(serializar(atual[M.CHAVE_PRE_VENDA]), antes)
        self.assertIn(M.CHAVE_CADERNO_ITENS, atual)


class TestValidacao(unittest.TestCase):
    def setUp(self):
        self.f, self.p = _payload()

    def test_chave_ausente_so_avisa(self):
        _, p = _payload(falha_itens=True)
        erros, avisos = validar_payload(p)
        self.assertEqual(erros, [])
        self.assertTrue(any(f"{M.CHAVE_CADERNO_ITENS} ausente" in a for a in avisos), avisos)

    def test_nan_na_chave_e_erro(self):
        self.p[M.CHAVE_CADERNO_ITENS]["ROTAS"][list(self.p[M.CHAVE_CADERNO_ITENS]["ROTAS"])[0]]["v"][0] = \
            [1.0, math.inf, 0.0, 0.0, 1.0]
        erros, _ = validar_payload(self.p)
        self.assertTrue(any("não finito" in e for e in erros), erros)

    def test_real_do_item_maior_que_o_macro_avisa(self):
        chave = self.p[M.CHAVE_CADERNO_ITENS]
        r = list(chave["ROTAS"])[0]
        chave["ROTAS"][r]["v"][0] = [1.0, 9_999_999.0, 0.0, 0.0, 9_999_999.0]
        erros, avisos = validar_payload(self.p)
        self.assertEqual(erros, [])
        self.assertTrue(any("maior que o do macro" in a for a in avisos), avisos)

    def test_item_sem_nenhuma_rota_com_dado_avisa(self):
        chave = self.p[M.CHAVE_CADERNO_ITENS]
        for vals in chave["ROTAS"].values():
            vals["c"][1] = None
        erros, avisos = validar_payload(self.p)
        self.assertEqual(erros, [])
        self.assertTrue(any("sem nenhuma rota com dado" in a for a in avisos), avisos)

    def test_valor_negativo_so_avisa(self):
        chave = self.p[M.CHAVE_CADERNO_ITENS]
        r = list(chave["ROTAS"])[0]
        chave["ROTAS"][r]["c"][0] = [1, -5]
        erros, avisos = validar_payload(self.p)
        self.assertEqual(erros, [])
        self.assertTrue(any("negativo" in a for a in avisos), avisos)


# ---------------------------------------------------------------- a seção E15 do relatório (sem rede)
class TestSecaoE15(unittest.TestCase):
    """A parte da E15 que roda sobre o payload gerado: existe, não quebra sem a chave e não traz nome nem código de
    cliente (só contagens, totais e códigos de rota e gerência)."""

    @classmethod
    def setUpClass(cls):
        from tests.test_conferir import conferir_tendencia as ct
        cls.ct = ct
        cls.f, cls.p = _payload()

    def _texto(self, payload, ref=None, tempo=None):
        rel = self.ct.Relatorio()
        with contextlib.redirect_stdout(io.StringIO()):
            self.ct.secao_itens_payload(rel, payload, ref, tempo)
        return rel.texto("teste")

    def test_traz_os_itens_e_o_agrupador(self):
        txt = self._texto(self.p, tempo=61.0)
        for k in CI.VOL + CI.COB_AG + [B2B]:
            self.assertIn(M.rotulo_item_caderno(k), txt)
        self.assertIn(AG_SAB, txt)                       # a chave AGRUPADOR aparece
        self.assertIn("61.0 s", txt)
        self.assertIn("as posições do painel são as primeiras: sim", txt)
        self.assertIn(f"{{({6 + len(CI.VOL)}, {16 + len(CI.COB_AG)})}}", txt)   # em todas as rotas

    def test_sem_a_chave_e_sem_payload_nao_quebra(self):
        sem = {k: v for k, v in self.p.items() if k != M.CHAVE_CADERNO_ITENS}
        self.assertIn(M.CHAVE_CADERNO_ITENS, self._texto(sem))
        self.assertIn("E15", self._texto(None))

    def test_so_contagens_totais_e_codigos_de_rota(self):
        txt = self._texto(self.p)
        nomes = {c[1] for rs in self.p["CLIENT_ROSTER"].values() for c in rs}
        for nome in nomes:
            if len(nome) > 4:
                self.assertNotIn(nome, txt, nome)
        pvs = {str(c[0]) for rs in self.p["CLIENT_ROSTER"].values() for c in rs}
        achados = [pv for pv in pvs if pv in txt]
        self.assertEqual(achados, [], achados)

    def test_variantes_do_item_so_dao_contexto(self):
        """E15a não escolhe mais nada: a lista é FECHADA e as variantes entram só como contexto do relatório."""
        fonte = sorted(set(M.AGRUPADORES_CADERNO_ITENS.values())
                       | {"Sprite - 2000ml", "Sprite 2l", "Eisenbahn - 600ml", "Refrigerantes Ss"})
        # o agrupador da própria lista nunca aparece como "variante" do item dele
        self.assertNotIn("Sprite", self.ct.variantes_do_item("SPRITE", "Sprite", fonte))
        self.assertEqual(self.ct.variantes_do_item("SPRITE", "Sprite", fonte),
                         ["Sprite - 2000ml", "Sprite 2l", "Sprite Individual"])
        self.assertEqual(self.ct.variantes_do_item("FINI", "Fini", fonte), [])
        # REFRI SS não "contém" nada: a lista aponta 'Refrigerantes Individual' e é só isso que vale
        self.assertEqual(self.ct.variantes_do_item("REFRI SS", "Refrigerantes Individual", fonte), [])
        self.assertEqual(M.item_caderno_volume("Refrigerantes Individual"), "REFRI SS")

    def test_todo_agrupador_da_lista_existe_na_fonte_de_hoje(self):
        """Guarda da lista fechada: o agrupador de cada item é um dos nomes vistos na fonte em 30/11/2026."""
        # os nomes conferidos na E15a com dado real (venda e meta de novembro/26)
        fonte = {"Sabores Tt", "Refri Zero", "Aperitivo", "Refrigerantes Individual", "Refri Sabores Zero",
                 "Refrigerantes Retornavel", "Sprite", "Sucos", "Powerade", "Kapo", "Artd Ko", "Monster",
                 "Sol Premiun", "Eisenbahn", "Eisenbahn Est", "Del Valle Frut", "Sprite Individual", "Fini",
                 "Artd 5 Skus", "Skyy"}
        self.assertEqual(set(M.AGRUPADORES_CADERNO_ITENS.values()), fonte)
        for k, ag in M.AGRUPADORES_CADERNO_ITENS.items():
            self.assertEqual(M.item_caderno_volume(ag) or M.item_caderno_cobertura(ag), k, ag)


if __name__ == "__main__":
    unittest.main()
