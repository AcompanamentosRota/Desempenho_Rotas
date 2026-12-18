"""
Arquivos por gerência (frontend/data/gc/, gerador/por_gerencia.py): um payload e um online por opção da entrada,
cópia FILTRADA do que o gerador acabou de validar — mesma forma, mesma ordem de chaves, nenhum número recalculado.

Sem rede: o payload de várias gerências é montado aqui e o fluxo do gerar.py usa o Datasphere simulado dos testes
de fontes (como o test_online_recarga.py).
"""
import contextlib
import copy
import importlib.util
import io
import json
import logging
import re
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from gerador import mapeamento as M
from gerador import por_gerencia as PG
from gerador import saida
from gerador.payload import montar_payload
from gerador.validacao import validar_por_gerencia
from tests.test_fontes import DADOS, ConsultaFalsa
from gerador import fontes

RAIZ = Path(__file__).resolve().parents[2]
_spec = importlib.util.spec_from_file_location("gerar", RAIZ / "backend" / "scripts" / "gerar.py")
gerar = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gerar)

AGORA = datetime(2026, 10, 13, 10, 0)     # terça-feira, a mesma dos testes de fontes


def _nodo(consultor: str) -> dict:
    return {"consultor": consultor, "baseTotal": 2, "indicators": {"KS TT": {"meta": 1, "real": 1}}}


def _payload() -> dict:
    """Payload pequeno com uma chave de CADA classe e quatro gerências: G1 (sozinha), IT e MO (um par de
    GC_GRUPOS), AT (sozinha, com uma rota Neutraliza)."""
    return {
        "MES_LABEL": "Dezembro/26",                                             # global (texto)
        "DIA_HOJE": 9,
        "TOTAL_DIAS_UTEIS": 22,
        "GC_ATIVAS": ["G1", "AT", "IT", "MO"],                                  # global (lista)
        "NOME_SUPERVISOR": {"SV.G1.1": "ANA PAULA", "SV.IT.1": "BRUNO", "SV.MO.1": "CARLA",
                            "SV.AT.1": "DINA", "SV.IT.EV": ""},                 # supervisao
        "DATA": {                                                               # gerencia
            "G1": {"SV.G1.1": {"111": _nodo("JOAO"), "151": _nodo("")}},
            "AT": {"SV.AT.1": {"411": _nodo("LIA")}},
            "IT": {"SV.IT.1": {"I11": _nodo("MARIA")}, "SV.IT.EV": {"IT-EV": _nodo("")}},
            "MO": {"SV.MO.1": {"M11": _nodo("NINA")}},
        },
        "LABELS": dict(M.LABELS),                                               # global (valores simples)
        "CLIENT_ROSTER": {r: [[1000 + i, f"CLI {i}", 0, 0, 1]]                   # rota
                          for i, r in enumerate(["111", "151", "411", "I11", "IT-EV", "M11"])},
        "VISITAS_DIA": {"geral": {"111": 3, "411": 1, "I11": 2, "M11": 1},        # aninhada (dois níveis)
                        "semCompra": {"111": 1, "I11": 1}},
        "VENDAZERO_CLIENTES": {},                                               # dicionário vazio = global (= {})
        "GC_NOMES": dict(M.GC_NOMES),                                           # EXCECOES: fica inteira
        "NEUTRALIZA_ROTAS": ["151"],
        "VIRTUAIS_ROTAS": ["IT-EV"],
        "EVENTUAIS_ROTAS": ["IT-EV"],
        "OCULTAS": list(M.OCULTAS),
        "GC_SEM_OCULTAS": list(M.GC_SEM_OCULTAS),
        "MES_ANTERIOR": {"MES_LABEL": "Novembro/26", "DIA_UTIL": 9, "IND": ["VOL REFRIGERANTES"],
                         "ROTAS": {"111": [[10.0, 12.0]], "151": None, "411": [[1.0, 2.0]],
                                   "I11": [[3.0, 4.0]], "IT-EV": [[5.0, 0.0]], "M11": [[6.0, 7.0]]}},
        "GERENTE_NOMES": {"G1": "GERENTE 1", "AT": "GERENTE A", "IT": "GERENTE I", "MO": "GERENTE I"},
    }


def _online() -> dict:
    return {
        "updatedAt": "2026-12-14T10:05:00",
        "rotas": {"111": {"KS TT": 1}, "I11": {"KS TT": 2}},
        "clientes": {"111": {"QUALQUER": [1000]}, "M11": {"QUALQUER": [1005]}},
        "volume": {"411": {"VOL REFRIGERANTES": 3.0}},
        "volumeCliente": {},
        "gdmCliente": {},
        "itensCaderno": {"IND_VOL": ["SABORES TT"], "volume": {"111": {"SABORES TT": 1.0}},
                         "clientes": {"I11": {"B2B": [1003]}}},
    }


class TestOpcoes(unittest.TestCase):
    def test_as_doze_opcoes_na_ordem_da_entrada(self):
        chaves = [o.chave for o in PG.opcoes()]
        self.assertEqual(chaves, ["AN", "AP", "AT", "G1", "G2", "G3", "PA+DI", "RV", "SL", "GU+PO", "IT+MO", "UR+RI"])
        self.assertEqual(len(chaves), 12)
        self.assertEqual(sorted(g for o in PG.opcoes() for g in o.membros), sorted(M.GC_NOMES))

    def test_nome_do_arquivo_sem_o_mais(self):
        por_chave = {o.chave: o for o in PG.opcoes()}
        self.assertEqual(por_chave["G2"].arquivo("payload"), "payload_G2.json")
        self.assertEqual(por_chave["IT+MO"].arquivo("payload"), "payload_IT-MO.json")
        self.assertEqual(por_chave["IT+MO"].arquivo("online"), "online_IT-MO.json")
        self.assertTrue(all("+" not in o.arquivo("payload") for o in PG.opcoes()))


class TestEspelhoGrupos(unittest.TestCase):
    """M.GC_GRUPOS espelha CONFIG.GC_GRUPOS do frontend/js/config.js: falha se divergir."""

    def test_mesmos_pares_do_config_js(self):
        texto = (RAIZ / "frontend" / "js" / "config.js").read_text(encoding="utf-8")
        m = re.search(r"GC_GRUPOS:\s*\[(.*?)\]\s*,\s*\n", texto, re.S)
        self.assertIsNotNone(m, "CONFIG.GC_GRUPOS não encontrado no config.js")
        pares = [re.findall(r"'([A-Z0-9]+)'", g) for g in re.findall(r"\[([^\]]*)\]", m.group(1))]
        self.assertEqual(pares, M.GC_GRUPOS,
                         "CONFIG.GC_GRUPOS (config.js) e M.GC_GRUPOS (mapeamento.py) divergiram")


class TestClasse(unittest.TestCase):
    def setUp(self):
        self.p = _payload()
        self.f = PG.forma_do_payload(self.p)

    def test_uma_classe_por_chave(self):
        esperado = {
            "MES_LABEL": "global", "DIA_HOJE": "global", "TOTAL_DIAS_UTEIS": "global", "GC_ATIVAS": "global",
            "NOME_SUPERVISOR": "supervisao", "DATA": "gerencia", "LABELS": "global", "CLIENT_ROSTER": "rota",
            "VISITAS_DIA": "aninhada", "VENDAZERO_CLIENTES": "global", "GC_NOMES": "global",
            "NEUTRALIZA_ROTAS": "global", "VIRTUAIS_ROTAS": "global", "EVENTUAIS_ROTAS": "global",
            "OCULTAS": "global", "GC_SEM_OCULTAS": "global", "MES_ANTERIOR": "aninhada",
            "GERENTE_NOMES": "gerencia",
        }
        self.assertEqual({k: PG.classe(k, v, self.f) for k, v in self.p.items()}, esperado)
        self.assertEqual({k: PG.classe(k, v, self.f) for k, v in _online().items()},
                         {"updatedAt": "global", "rotas": "rota", "clientes": "rota", "volume": "rota",
                          "volumeCliente": "global", "gdmCliente": "global", "itensCaderno": "aninhada"})

    def test_a_forma_sai_da_arvore_mais_as_listas(self):
        """Os universos reconhecem também rota de lista e supervisão de NOME_SUPERVISOR fora da árvore, para uma
        incoerência pequena não virar "forma ambígua"; quem entra em cada arquivo continua saindo de DATA."""
        self.assertEqual(sorted(self.f.rotas), ["111", "151", "411", "I11", "IT-EV", "M11"])
        self.assertEqual(sorted(self.f.svs), ["SV.AT.1", "SV.G1.1", "SV.IT.1", "SV.IT.EV", "SV.MO.1"])
        self.assertEqual(self.f.gcs, frozenset(M.GC_NOMES))
        p = copy.deepcopy(self.p)
        p["NEUTRALIZA_ROTAS"] = ["151", "999"]
        p["NOME_SUPERVISOR"]["SV.ZZ.9"] = "X"
        f2 = PG.forma_do_payload(p)
        self.assertIn("999", f2.rotas)
        self.assertIn("SV.ZZ.9", f2.svs)
        self.assertEqual(PG.classe("CLIENT_ROSTER", p["CLIENT_ROSTER"], f2), "rota")

    def test_gc_nomes_e_a_unica_excecao(self):
        self.assertEqual(list(PG.EXCECOES), ["GC_NOMES"])
        self.assertTrue(PG.EXCECOES["GC_NOMES"][1])          # com o motivo escrito


class TestFiltro(unittest.TestCase):
    def setUp(self):
        self.p = _payload()
        self.o = _online()
        self.arquivos = PG.montar(self.p, self.o)

    def test_mesmas_chaves_e_mesma_ordem_do_completo(self):
        for nome, obj in self.arquivos.items():
            base = self.p if nome.startswith("payload") else self.o
            self.assertEqual(list(obj), list(base), nome)

    def test_cada_classe_filtrada_pela_forma(self):
        g1 = self.arquivos["payload_G1.json"]
        self.assertEqual(list(g1["DATA"]), ["G1"])                                   # gerencia
        self.assertEqual(sorted(g1["CLIENT_ROSTER"]), ["111", "151"])                # rota
        self.assertEqual(sorted(g1["NOME_SUPERVISOR"]), ["SV.G1.1"])                 # supervisao
        self.assertEqual(g1["VISITAS_DIA"], {"geral": {"111": 3}, "semCompra": {"111": 1}})   # aninhada
        self.assertEqual(sorted(g1["MES_ANTERIOR"]["ROTAS"]), ["111", "151"])         # aninhada: só o ROTAS
        self.assertEqual(g1["MES_ANTERIOR"]["MES_LABEL"], "Novembro/26")             # o resto igual
        self.assertEqual(g1["MES_ANTERIOR"]["IND"], ["VOL REFRIGERANTES"])
        self.assertEqual(g1["GERENTE_NOMES"], {"G1": "GERENTE 1"})
        self.assertEqual(g1["MES_LABEL"], "Dezembro/26")                             # global
        self.assertEqual(g1["GC_NOMES"], self.p["GC_NOMES"])                         # exceção: inteira
        self.assertEqual(g1["GC_ATIVAS"], self.p["GC_ATIVAS"])
        for k in ("NEUTRALIZA_ROTAS", "VIRTUAIS_ROTAS", "EVENTUAIS_ROTAS"):
            self.assertEqual(g1[k], self.p[k], k)
        on = self.arquivos["online_G1.json"]
        self.assertEqual((sorted(on["rotas"]), sorted(on["clientes"]), on["volume"]), (["111"], ["111"], {}))
        self.assertEqual(on["itensCaderno"], {"IND_VOL": ["SABORES TT"],
                                              "volume": {"111": {"SABORES TT": 1.0}}, "clientes": {}})

    def test_o_valor_de_cada_rota_e_identico_ao_do_completo(self):
        for nome, obj in self.arquivos.items():
            base = self.p if nome.startswith("payload") else self.o
            for k, v in obj.items():
                if PG.classe(k, base[k], PG.forma_do_payload(self.p)) != "rota":
                    continue
                for r, valor in v.items():
                    self.assertEqual(valor, base[k][r], (nome, k, r))

    def test_neutraliza_virtual_e_oculta_das_ev_vao_com_a_gerencia(self):
        self.assertIn("151", self.arquivos["payload_G1.json"]["CLIENT_ROSTER"])       # Neutraliza
        it = self.arquivos["payload_IT-MO.json"]
        self.assertEqual(sorted(it["CLIENT_ROSTER"]), ["I11", "IT-EV", "M11"])        # virtual/oculta das EV*

    def test_grupo_num_arquivo_so(self):
        self.assertNotIn("payload_IT.json", self.arquivos)
        self.assertNotIn("payload_MO.json", self.arquivos)
        it = self.arquivos["payload_IT-MO.json"]
        self.assertEqual(list(it["DATA"]), ["IT", "MO"])
        self.assertEqual(sorted(it["NOME_SUPERVISOR"]), ["SV.IT.1", "SV.IT.EV", "SV.MO.1"])
        self.assertEqual(it["GERENTE_NOMES"], {"IT": "GERENTE I", "MO": "GERENTE I"})

    def test_gerencia_sem_dados_nao_ganha_arquivo(self):
        self.assertEqual(sorted(n for n in self.arquivos if n.startswith("payload")),
                         ["payload_AT.json", "payload_G1.json", "payload_IT-MO.json"])

    def test_uniao_das_rotas_e_a_do_completo_sem_repetir(self):
        todas = {r for por_sv in self.p["DATA"].values() for rs in por_sv.values() for r in rs}
        vistas: list[str] = []
        for nome, obj in self.arquivos.items():
            if nome.startswith("payload"):
                vistas += [r for por_sv in obj["DATA"].values() for rs in por_sv.values() for r in rs]
        self.assertEqual(sorted(vistas), sorted(todas))
        self.assertEqual(len(vistas), len(set(vistas)))

    def test_nenhum_arquivo_maior_que_o_completo(self):
        completo = len(saida.serializar(self.p))
        for nome, obj in self.arquivos.items():
            if nome.startswith("payload"):
                self.assertLess(len(saida.serializar(obj)), completo, nome)


class TestGuarda(unittest.TestCase):
    """Toda chave do payload e do online tem de cair numa classe; chave nova que não se encaixe FALHA aqui."""

    @classmethod
    def setUpClass(cls):
        with contextlib.redirect_stdout(io.StringIO()):
            f = fontes.carregar(ConsultaFalsa(copy.deepcopy(DADOS)), AGORA)
            cls.p = montar_payload(f)
        cls.f = PG.forma_do_payload(cls.p)

    def test_o_payload_do_gerador_passa_inteiro(self):
        self.assertEqual(PG.guarda(self.p, self.f), [])

    def test_chave_de_forma_ambigua_falha_dizendo_o_nome_e_o_que_fazer(self):
        """Chave inventada que mistura DOIS universos (uma rota e uma sigla): não dá para saber o que filtrar."""
        p = dict(self.p, NOVA={"111": 1, "G1": 2})
        problemas = PG.guarda(p, PG.forma_do_payload(p))
        self.assertEqual(len(problemas), 1, problemas)
        self.assertIn("`NOVA`", problemas[0])
        self.assertIn("EXCECOES", problemas[0])
        with self.assertRaises(PG.FormaDesconhecida):
            PG.montar(p, None)

    def test_residuo_de_uma_classe_so_vira_aviso_e_nao_derruba(self):
        """Chave por rota com uma chave que não é rota nenhuma: vale a classe `rota` e o resíduo fica fora de
        todos os arquivos, com aviso — a pasta inteira nunca cai por uma rota órfã."""
        p = dict(self.p, NOVA={"111": 1, "ZZZ": 2})
        f = PG.forma_do_payload(p)
        self.assertEqual(PG.classe("NOVA", p["NOVA"], f), "rota")
        self.assertEqual(PG.guarda(p, f), [])
        self.assertIn("`NOVA`: 1 (ZZZ)", PG.residuos(p, f, p["DATA"]))
        arq = PG.montar(p, None)[f"payload_{self.p['GC_ATIVAS'][0]}.json"]
        self.assertEqual(arq["NOVA"], {"111": 1})

    def test_chave_global_grande_falha(self):
        grande = {f"X{i}": "a" * 80 for i in range(900)}         # não é rota, nem sigla, nem supervisão
        p = dict(self.p, NOVA_GRANDE=grande)
        problemas = PG.guarda(p, PG.forma_do_payload(p))
        self.assertEqual(len(problemas), 1, problemas)
        self.assertIn("`NOVA_GRANDE`", problemas[0])
        self.assertIn("global", problemas[0])
        # a mesma chave declarada em EXCECOES passa
        with mock.patch.dict(PG.EXCECOES, {"NOVA_GRANDE": ("global", "motivo de teste")}):
            self.assertEqual(PG.guarda(p, PG.forma_do_payload(p)), [])

    def test_chave_nova_por_rota_ou_aninhada_passa_sozinha(self):
        rotas = sorted(r for por_sv in self.p["DATA"].values() for rs in por_sv.values() for r in rs)
        p = dict(self.p, NOVA_ROTA={r: [1, 2] for r in rotas},
                 NOVA_ANINHADA={"IND": ["X"], "ROTAS": {r: 1 for r in rotas}})
        self.assertEqual(PG.guarda(p, PG.forma_do_payload(p)), [])
        arq = PG.montar(p, None)[f"payload_{self.p['GC_ATIVAS'][0]}.json"]
        self.assertEqual(sorted(arq["NOVA_ROTA"]), rotas)
        self.assertEqual(sorted(arq["NOVA_ANINHADA"]["ROTAS"]), rotas)
        self.assertEqual(arq["NOVA_ANINHADA"]["IND"], ["X"])


class TestGravar(unittest.TestCase):
    def _pasta(self) -> Path:
        d = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: None)
        return d

    def test_grava_vinte_e_cinco_arquivos_e_so_regrava_o_que_mudou(self):
        p, o = _payload(), _online()
        with tempfile.TemporaryDirectory() as d:
            destino = Path(d)
            saida.gravar(destino / "payload.json", p)
            saida.gravar(destino / "online.json", o)
            grav, avisos = PG.gravar(destino, p, o)
            self.assertEqual(avisos, [])
            self.assertEqual(len(grav), 7)        # 3 payloads + 3 onlines + o índice (3 gerências com dados)
            self.assertEqual(PG.gravar(destino, p, o), ([], []))
            self.assertTrue((destino / "gc" / "indice.json").exists())

    def test_gerencia_que_perdeu_os_dados_tem_o_arquivo_apagado(self):
        p, o = _payload(), _online()
        with tempfile.TemporaryDirectory() as d:
            destino = Path(d)
            PG.gravar(destino, p, o)
            self.assertTrue((destino / "gc" / "payload_AT.json").exists())
            p2 = copy.deepcopy(p)
            del p2["DATA"]["AT"]                      # como o gerador faria: a gerência sai de tudo
            del p2["NOME_SUPERVISOR"]["SV.AT.1"]
            del p2["GERENTE_NOMES"]["AT"]
            grav, _ = PG.gravar(destino, p2, o)
            self.assertFalse((destino / "gc" / "payload_AT.json").exists())
            self.assertFalse((destino / "gc" / "online_AT.json").exists())
            self.assertIn("-payload_AT.json", grav)

    def test_so_online_nao_regrava_os_payloads(self):
        """--so-online: o payload é o publicado, então os payload_*.json saem iguais e só os online_* e o índice mudam."""
        p, o = _payload(), _online()
        with tempfile.TemporaryDirectory() as d:
            destino = Path(d)
            PG.gravar(destino, p, o)
            o2 = dict(o, updatedAt="2026-12-14T10:20:00", volume={"411": {"VOL REFRIGERANTES": 9.0}})
            grav, avisos = PG.gravar(destino, p, o2)
            self.assertEqual(avisos, [])
            # o updatedAt está em TODOS os onlines, então os três mudam; nenhum payload_* é regravado
            self.assertEqual(sorted(grav), ["indice.json", "online_AT.json", "online_G1.json",
                                            "online_IT-MO.json"])
            idx = json.loads((destino / "gc" / "indice.json").read_text(encoding="utf-8"))
            self.assertEqual(idx["updatedAt"], "2026-12-14T10:20:00")

    def test_janela_de_recarga_mantem_os_online_publicados(self):
        """online = None (o publicado fica): nenhum online_*.json é tocado e o índice continua com o hash deles."""
        p, o = _payload(), _online()
        with tempfile.TemporaryDirectory() as d:
            destino = Path(d)
            saida.gravar(destino / "payload.json", p)
            saida.gravar(destino / "online.json", o)
            PG.gravar(destino, p, o)
            antes = (destino / "gc" / "online_G1.json").read_bytes()
            idx0 = json.loads((destino / "gc" / "indice.json").read_text(encoding="utf-8"))
            grav, avisos = PG.gravar(destino, p, None)
            self.assertEqual((grav, avisos), ([], []))
            self.assertEqual((destino / "gc" / "online_G1.json").read_bytes(), antes)
            idx = json.loads((destino / "gc" / "indice.json").read_text(encoding="utf-8"))
            self.assertEqual(idx["ARQUIVOS"]["G1"]["online"], idx0["ARQUIVOS"]["G1"]["online"])

    def test_indice(self):
        p, o = _payload(), _online()
        with tempfile.TemporaryDirectory() as d:
            destino = Path(d)
            saida.gravar(destino / "payload.json", p)
            saida.gravar(destino / "online.json", o)
            PG.gravar(destino, p, o, {"payload.json": saida.serializar(p), "online.json": saida.serializar(o)})
            idx = json.loads((destino / "gc" / "indice.json").read_text(encoding="utf-8"))
            self.assertEqual(idx["VERSAO"], PG.VERSAO_INDICE)
            self.assertEqual((idx["MES_LABEL"], idx["updatedAt"]), ("Dezembro/26", o["updatedAt"]))
            # a árvore da entrada: gerência > supervisão > rotas, sem clientes
            self.assertEqual(idx["DATA"]["G1"], {"SV.G1.1": ["111", "151"]})
            self.assertEqual(idx["CONSULTOR"]["111"], "JOAO")
            self.assertEqual(idx["NOME_SUPERVISOR"], p["NOME_SUPERVISOR"])
            self.assertEqual(idx["GC_NOMES"], p["GC_NOMES"])
            self.assertEqual(sorted(idx["ARQUIVOS"]), ["AT", "G1", "IT+MO"])
            # hash e tamanho de cada arquivo gravado
            for chave, dados in idx["ARQUIVOS"].items():
                for lado in ("payload", "online"):
                    arq = destino / "gc" / dados[lado]["arquivo"]
                    self.assertEqual(dados[lado]["bytes"], arq.stat().st_size, (chave, lado))
                    import hashlib
                    self.assertEqual(dados[lado]["sha256"], hashlib.sha256(arq.read_bytes()).hexdigest())
            self.assertEqual(idx["COMPLETO"]["payload"]["bytes"], (destino / "payload.json").stat().st_size)
            self.assertLess(len(saida.serializar(idx)), 60_000, "o índice tem de ser pequeno")

    def test_validacao_separa_divergencia_de_aviso(self):
        p, o = _payload(), _online()
        arquivos = PG.montar(p, o)
        idx = PG.montar_indice(p, o, lambda n: saida.serializar(arquivos[n]) if n in arquivos else None)
        tam = {n: len(saida.serializar(x)) for n, x in arquivos.items()}
        tam["payload.json"] = len(saida.serializar(p))
        divs, avisos = validar_por_gerencia(p, arquivos, tam, idx,
                                            lambda n: saida.serializar(arquivos[n]) if n in arquivos else None)
        self.assertEqual((divs, avisos), ([], []))
        # rota em dois arquivos, união diferente e hash fora: DIVERGÊNCIA (tira o selo), nunca reprovar a rodada
        ruim = copy.deepcopy(arquivos)
        ruim["payload_AT.json"]["DATA"]["G1"] = copy.deepcopy(p["DATA"]["G1"])
        del ruim["payload_IT-MO.json"]["DATA"]["MO"]
        divs, avisos = validar_por_gerencia(p, ruim, tam, idx, lambda n: b"outro")
        self.assertTrue(any("mais de um arquivo" in a for a in divs), divs)
        self.assertTrue(any("união das rotas" in a for a in divs), divs)
        self.assertTrue(any("sha256" in a for a in divs), divs)
        self.assertEqual(avisos, [])
        # arquivo por gerência maior que o completo continua sendo só AVISO
        divs, avisos = validar_por_gerencia(p, arquivos, {**tam, "payload.json": 1}, idx,
                                            lambda n: saida.serializar(arquivos[n]) if n in arquivos else None)
        self.assertEqual(divs, [])
        self.assertTrue(any("maior que o payload.json completo" in a for a in avisos), avisos)


class TestSelo(unittest.TestCase):
    """O `indice.json` é o SELO do conjunto (14/12/2026): por último, e apagado em QUALQUER falha."""

    def _prepara(self, d: str):
        destino, pay, onl = Path(d), _payload(), _online()
        saida.gravar(destino / "payload.json", pay)
        saida.gravar(destino / "online.json", onl)
        return destino, pay, onl

    def test_o_indice_e_gravado_depois_de_todos_os_arquivos(self):
        ordem: list[str] = []
        original = saida.gravar

        def espia(caminho, obj):
            ordem.append(Path(caminho).name)
            return original(caminho, obj)

        with tempfile.TemporaryDirectory() as d:
            destino, pay, onl = self._prepara(d)
            with mock.patch.object(PG.saida, "gravar", espia):
                PG.gravar(destino, pay, onl)
        da_pasta = [n for n in ordem if n.startswith(("payload_", "online_")) or n == "indice.json"]
        self.assertEqual(len(da_pasta), 7)              # 3 payloads + 3 onlines + o selo
        self.assertEqual(da_pasta[-1], "indice.json")   # e o selo é o ÚLTIMO

    def test_divergencia_na_validacao_apaga_o_indice(self):
        with tempfile.TemporaryDirectory() as d:
            destino, pay, onl = self._prepara(d)
            PG.gravar(destino, pay, onl)
            idx = destino / "gc" / "indice.json"
            self.assertTrue(idx.exists())
            with mock.patch.object(PG.validacao, "validar_por_gerencia",
                                   return_value=(["gc/: divergência de teste"], [])):
                grav, avisos = PG.gravar(destino, pay, onl)
            self.assertFalse(idx.exists())
            self.assertIn(f"-{PG.ARQ_INDICE}", grav)
            self.assertTrue(any("divergência de teste" in a for a in avisos), avisos)
            self.assertTrue(any("removido" in a and "arquivo completo" in a for a in avisos), avisos)
            # os arquivos por gerência FICAM: sem o selo o front não os usa
            self.assertTrue((destino / "gc" / "payload_G1.json").exists())

    def test_rodada_boa_depois_da_ruim_traz_o_selo_de_volta(self):
        with tempfile.TemporaryDirectory() as d:
            destino, pay, onl = self._prepara(d)
            with mock.patch.object(PG.validacao, "validar_por_gerencia", return_value=(["ruim"], [])):
                PG.gravar(destino, pay, onl)
            idx = destino / "gc" / "indice.json"
            self.assertFalse(idx.exists())
            grav, avisos = PG.gravar(destino, pay, onl)
            self.assertTrue(idx.exists())
            self.assertEqual(grav, [PG.ARQ_INDICE])     # os 6 arquivos não mudaram; só o selo voltou
            self.assertEqual(avisos, [])

    def test_hash_que_nao_bate_apaga_o_indice(self):
        """--so-online: um `payload_*` do disco diferente do que o índice carimba = selo fora."""
        with tempfile.TemporaryDirectory() as d:
            destino, pay, onl = self._prepara(d)
            PG.gravar(destino, pay, onl)
            idx = destino / "gc" / "indice.json"
            publicado = copy.deepcopy(pay)              # o publicado mudou (outra rodada), o do disco não
            publicado["MES_ANTERIOR"]["ROTAS"]["111"] = [[99.0, 12.0]]   # muda só o arquivo da G1
            original = saida.gravar

            def sem_gravar_o_g1(caminho, obj):          # a gravação daquele arquivo falha em silêncio
                return False if Path(caminho).name == "payload_G1.json" else original(caminho, obj)

            with mock.patch.object(PG.saida, "gravar", sem_gravar_o_g1):
                _, avisos = PG.gravar(destino, publicado, onl)
            self.assertFalse(idx.exists())
            self.assertTrue(any("sha256" in a for a in avisos), avisos)
            self.assertTrue(any("removido" in a for a in avisos), avisos)

    def test_opcao_com_dados_e_sem_arquivo_apaga_o_indice(self):
        """Janela de recarga sem nenhum `online_*` publicado: o índice ficaria sem o hash deles."""
        with tempfile.TemporaryDirectory() as d:
            destino, pay, _ = self._prepara(d)
            _, avisos = PG.gravar(destino, pay, None)
            self.assertFalse((destino / "gc" / "indice.json").exists())
            self.assertTrue(any("sem o arquivo gravado de" in a for a in avisos), avisos)
            self.assertTrue((destino / "gc" / "payload_G1.json").exists())


class TestGerarPy(unittest.TestCase):
    """gerar.main com o Datasphere simulado (1 gerência: G1): a pasta gc/ sai junto e nunca derruba a rodada."""

    def _rodar(self, pasta: Path, *extra: str) -> tuple[int, list[str]]:
        cfg = SimpleNamespace(objeto=M.OBJ_META, space="TESTE", pasta_dados=pasta)
        log = logging.getLogger("gerar.teste.pg")
        with mock.patch.object(gerar, "carregar_config", return_value=cfg), \
                mock.patch.object(gerar, "Consulta", return_value=ConsultaFalsa(copy.deepcopy(DADOS))), \
                mock.patch.object(gerar, "configurar_log", return_value=log), \
                mock.patch.object(gerar.calendario, "agora", return_value=AGORA), \
                mock.patch("sys.argv", ["gerar.py", "--saida", str(pasta), "--forcar", *extra]), \
                contextlib.redirect_stdout(io.StringIO()), \
                self.assertLogs("gerar.teste.pg", "INFO") as logs:
            codigo = gerar.main()
        return codigo, logs.output

    def test_rodada_completa_grava_a_pasta_gc(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = Path(d)
            codigo, logs = self._rodar(pasta)
            self.assertEqual(codigo, 0)
            gc = pasta / "gc"
            self.assertEqual(sorted(x.name for x in gc.glob("*.json")),
                             ["dias_G1.json", "indice.json", "online_G1.json", "payload_G1.json"])
            p = json.loads((pasta / "payload.json").read_text(encoding="utf-8"))
            g1 = json.loads((gc / "payload_G1.json").read_text(encoding="utf-8"))
            self.assertEqual(list(g1), list(p))
            self.assertEqual(g1["DATA"], p["DATA"])          # uma gerência só: a cópia é igual
            self.assertTrue(any("gc/: 3 de 25 arquivos atualizados" in m for m in logs), logs)

    def test_so_online_nao_mexe_nos_payloads(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = Path(d)
            self._rodar(pasta)
            antes = (pasta / "gc" / "payload_G1.json").read_bytes()
            codigo, logs = self._rodar(pasta, "--so-online")
            self.assertEqual(codigo, 0)
            self.assertEqual((pasta / "gc" / "payload_G1.json").read_bytes(), antes)
            self.assertTrue(any("gc/:" in m for m in logs), logs)

    def test_com_rota_nao_gera_a_pasta(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = Path(d)
            codigo, _ = self._rodar(pasta, "--rota", "111")
            self.assertEqual(codigo, 0)
            self.assertFalse((pasta / "gc").exists())

    def test_validacao_reprovada_nao_grava_nada(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = Path(d)
            with mock.patch.object(gerar.validacao, "validar_payload", return_value=(["reprovado de teste"], [])):
                codigo, logs = self._rodar(pasta)
            self.assertEqual(codigo, 2)
            self.assertFalse((pasta / "payload.json").exists())
            self.assertFalse((pasta / "gc").exists())

    def test_falha_na_montagem_nao_derruba_a_rodada(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = Path(d)
            with mock.patch.object(gerar.por_gerencia, "gravar", side_effect=RuntimeError("falha de teste")):
                codigo, logs = self._rodar(pasta)
            self.assertEqual(codigo, 0)
            self.assertTrue((pasta / "payload.json").exists())
            self.assertTrue((pasta / "online.json").exists())
            # só o caderno por dia de visita, que não depende do índice (caderno_dias.py)
            self.assertEqual([x.name for x in (pasta / "gc").glob("*")], ["dias_G1.json"])
            self.assertTrue(any("falha de teste" in m and "gravados normalmente" in m for m in logs), logs)

    def test_excecao_no_meio_da_gravacao_apaga_o_selo_e_o_completo_grava(self):
        """A rodada boa deixa os 3 arquivos; a seguinte falha no meio: o selo sai e os velhos ficam sem ser usados."""
        with tempfile.TemporaryDirectory() as d:
            pasta = Path(d)
            self._rodar(pasta)
            gc = pasta / "gc"
            self.assertTrue((gc / "indice.json").exists())
            velho = (pasta / "payload.json").read_bytes()

            def meia_gravacao(destino, *a, **k):        # grava um arquivo e levanta no meio
                saida.gravar(destino / "gc" / "payload_G1.json", {"meia": True})
                raise OSError("disco cheio de teste")

            with mock.patch.object(gerar.por_gerencia, "gravar", meia_gravacao), \
                    mock.patch.object(gerar.calendario, "agora", return_value=AGORA):
                codigo, logs = self._rodar(pasta, "--so-online")
            self.assertEqual(codigo, 0)
            self.assertTrue((pasta / "payload.json").exists())
            self.assertEqual((pasta / "payload.json").read_bytes(), velho)   # o completo continua lá
            self.assertFalse((gc / "indice.json").exists())                  # o selo saiu
            self.assertTrue((gc / "payload_G1.json").exists())               # o arquivo pela metade pode ficar
            self.assertTrue(any("disco cheio de teste" in m and "indice.json removido" in m for m in logs), logs)

    def test_rodada_boa_depois_da_ruim_refaz_o_selo(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = Path(d)
            self._rodar(pasta)
            with mock.patch.object(gerar.por_gerencia, "gravar", side_effect=RuntimeError("falha de teste")):
                self._rodar(pasta)
            self.assertFalse((pasta / "gc" / "indice.json").exists())
            codigo, _ = self._rodar(pasta)
            self.assertEqual(codigo, 0)
            self.assertTrue((pasta / "gc" / "indice.json").exists())


if __name__ == "__main__":
    unittest.main()
