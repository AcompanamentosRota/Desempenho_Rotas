"""
por_gerencia.py — Um payload.json e um online.json por opção da entrada, em `frontend/data/gc/`.

Por quê: hoje toda pessoa baixa o payload.json inteiro (~6 MB; ~1,5 MB compactado) a cada rodada, inclusive quem
só vê uma rota. Com 12 arquivos, cada uma baixa só a sua gerência (0,02-0,15 MB compactados).

**Nenhum número é recalculado**: cada arquivo é uma CÓPIA FILTRADA do payload (e do online) que o gerador acabou
de montar e validar, na MESMA ordem de chaves e na mesma forma — o front não precisa de ramo novo para ler.

As 12 opções (`opcoes()`) saem das tabelas que já existem: `M.GC_NOMES` (as 16, na ordem do painel) com os pares de
`M.GC_GRUPOS` (PA+DI, GU+PO, IT+MO, UR+RI) numa opção só, como a 1ª etapa da caixa da entrada (`opcoesGc` do
app.js). Nome do arquivo: `payload_G2.json`, `payload_IT-MO.json` (o `+` da chave vira `-`), e o online igual.

O FILTRO É GENÉRICO, decidido pela FORMA de cada chave, nunca por uma lista de nomes (`classe()`):

  - `rota`       dicionário cujas chaves são TODAS rotas do payload -> fica só com as rotas das gerências do arquivo
  - `gerencia`   chaves todas siglas de gerência -> só as siglas do arquivo
  - `supervisao` chaves todas supervisões do payload -> só as supervisões das gerências do arquivo
  - `aninhada`   dicionário que não é nenhum dos três e tem algum valor dicionário (MES_ANTERIOR, PRE_VENDA,
                 CADERNO_ITENS, VISITAS_DIA, itensCaderno...) -> cada valor filtrado pela mesma regra, chaves iguais
  - `global`     o resto (listas, números, textos, dicionário vazio ou de valores simples) -> cópia como está

Chave nova no payload: o padrão acima já cobre o caso comum (por rota, por gerência, ou um `{..., ROTAS: {...}}`),
sem mexer neste módulo. Duas guardas obrigam a decidir quando NÃO cobre:

  (G1) chave cujas chaves são EM PARTE rotas/siglas/supervisões (forma ambígua) levanta `FormaDesconhecida` na hora,
       dizendo o nome e o que fazer;
  (G2) chave de topo classificada como `global` acima de `LIMITE_GLOBAL_BYTES` faz o teste-guarda
       (`test_por_gerencia.TestGuarda`) FALHAR: uma chave grande que não é filtrada deixaria o arquivo por gerência
       quase do tamanho do completo.

Rotas de cada arquivo: as rotas de `DATA[gc]` das gerências dele — que já trazem as Neutraliza, as virtuais e a
oculta `<GC>-EV` de cada gerência (nenhuma lista nova; em 14/12/2026 toda rota de toda chave por rota está em
`DATA`, e a única da lista `NEUTRALIZA_ROTAS` que não está, a 551, não tem dado em chave nenhuma).

`indice.json`: o que a tela de entrada precisa ANTES de escolher a gerência (ela não pode baixar os 12), mais o
`{arquivo, bytes, sha256}` dos 12 payloads, dos 12 onlines e dos dois arquivos completos. Formato no README,
"Arquivos por gerência".

O ÍNDICE É O SELO DO CONJUNTO (14/12/2026). Ele é gravado POR ÚLTIMO: só depois de todos os `payload_*`/`online_*`
desta rodada estarem no disco e de `validacao.validar_por_gerencia` não achar divergência (união das rotas
diferente, rota em dois arquivos, sha256/bytes fora do arquivo gravado, ou opção com dados sem arquivo; "arquivo
maior que o completo" é só aviso e não conta). QUALQUER falha — exceção ao montar ou gravar, ou divergência — faz
o `indice.json` ser APAGADO (`remover_indice`, chamada aqui e no `except` do gerar.py), com aviso claro no log. Os
`payload_*`/`online_*` podem ficar onde estão: sem o selo o front não usa a pasta e volta para o arquivo completo.
É o que impede o pior caso — ninguém olhando o log e o painel servindo calado o arquivo da rodada anterior.

Falha ao montar ou gravar = aviso no log e a rodada segue com o completo (o front volta para ele): este módulo
NUNCA derruba a rodada (quem chama, o gerar.py, embrulha em try/except).
"""
from __future__ import annotations

import hashlib
import logging
from dataclasses import dataclass
from pathlib import Path

from . import mapeamento as M
from . import saida, validacao

log = logging.getLogger(__name__)

PASTA = "gc"                     # subpasta de frontend/data
ARQ_INDICE = "indice.json"
VERSAO_INDICE = 1
PREFIXO_PAYLOAD = "payload"
PREFIXO_ONLINE = "online"
# (G2) chave de topo `global` (copiada inteira em todos os arquivos) acima disto: o teste-guarda falha e quem
# acrescentou a chave decide se ela é filtrável ou se entra em EXCECOES com o motivo. A maior de hoje tem 4,3 KB.
LIMITE_GLOBAL_BYTES = 50 * 1024

# Exceções do filtro: chave de topo -> (classe forçada, motivo). O padrão decide pela FORMA; só entra aqui o que a
# forma classificaria de um jeito que o front não aceita. Tabela única, curta de propósito.
EXCECOES: dict[str, tuple[str, str]] = {
    "GC_NOMES": ("global", "as 16 gerências com o nome da praça: o front lista TODAS na entrada (as sem dados "
                           "desabilitadas) e rotula a gerência de qualquer arquivo; 0,3 KB, fica inteira"),
}

CLASSES = ("rota", "gerencia", "supervisao", "aninhada", "global")


class FormaDesconhecida(Exception):
    """(G1) Chave com forma ambígua: parte das chaves é rota/sigla/supervisão e parte não."""


@dataclass(frozen=True)
class Opcao:
    """Uma opção da entrada: uma gerência sozinha ('G2') ou um par do Datasphere ('IT+MO')."""

    chave: str
    membros: tuple[str, ...]

    @property
    def sufixo(self) -> str:
        return self.chave.replace("+", "-")

    def arquivo(self, prefixo: str) -> str:
        return f"{prefixo}_{self.sufixo}.json"


@dataclass(frozen=True)
class Forma:
    """Os universos que decidem a classe de cada chave, tirados do payload desta rodada."""

    rotas: frozenset[str]
    gcs: frozenset[str]
    svs: frozenset[str]


def opcoes() -> list[Opcao]:
    """As 12 opções da entrada, na ordem de M.GC_NOMES, com cada par de M.GC_GRUPOS na posição do 1º membro.

    Mesma regra do `gruposGc()` do app.js: par com menos de duas gerências conhecidas não forma grupo."""
    pares = [tuple(g for g in par if g in M.GC_NOMES) for par in M.GC_GRUPOS]
    do_membro = {g: par for par in pares if len(par) > 1 for g in par}
    vistas: set[str] = set()
    out: list[Opcao] = []
    for g in M.GC_NOMES:
        if g in vistas:
            continue
        membros = do_membro.get(g, (g,))
        vistas.update(membros)
        out.append(Opcao("+".join(membros), membros))
    return out


def forma_do_payload(payload: dict) -> Forma:
    """Os universos que dizem o que É rota, sigla e supervisão NESTE payload.

    A árvore `DATA` é a fonte principal, mas os universos levam também as rotas das listas especiais e as
    supervisões de `NOME_SUPERVISOR`: uma rota ou supervisão que esteja numa lista e não (mais) em `DATA` tem de
    continuar sendo reconhecida como tal, senão a chave que a cita vira "forma ambígua" e a pasta inteira cai por
    uma incoerência pequena. Quem entra em CADA arquivo continua saindo só de `DATA` (`filtrar`), então uma rota
    assim fica fora de todos — e `validacao.validar_por_gerencia` avisa com o nome da chave."""
    data = payload.get("DATA") or {}
    rotas: set[str] = set()
    svs: set[str] = set(payload.get("NOME_SUPERVISOR") or {})
    for por_sv in data.values():
        for sv, rs in (por_sv or {}).items():
            svs.add(sv)
            rotas |= set(rs or {})
    for lista in ("NEUTRALIZA_ROTAS", "VIRTUAIS_ROTAS", "EVENTUAIS_ROTAS"):
        rotas |= set(payload.get(lista) or [])
    gcs = set(data) | set(payload.get("GC_NOMES") or {}) | set(payload.get("GC_ATIVAS") or [])
    return Forma(frozenset(rotas), frozenset(gcs), frozenset(svs))


def classe(caminho: str, valor, f: Forma) -> str:
    """A classe de uma chave, pela FORMA do valor (ver o cabeçalho). `caminho` = 'CHAVE' ou 'CHAVE.SUBCHAVE'."""
    if caminho in EXCECOES:
        return EXCECOES[caminho][0]
    if not isinstance(valor, dict) or not valor:
        return "global"
    ks = set(valor)
    universos = (("rota", f.rotas), ("gerencia", f.gcs), ("supervisao", f.svs))
    for nome, universo in universos:
        if ks <= universo:
            return nome
    parciais = [nome for nome, universo in universos if ks & universo]
    if len(parciais) > 1:
        raise FormaDesconhecida(
            f"a chave `{caminho}` tem forma ambígua: {len(ks)} chaves misturando {' e '.join(parciais)} "
            f"(ex.: {sorted(ks)[:5]}) — não dá para saber o que filtrar. Decida em gerador/por_gerencia.py: "
            f"separe a chave por nível, ou declare-a em EXCECOES com o motivo.")
    if parciais:
        # maioria de uma classe só: vale a classe, e o que está fora da árvore DATA fica fora de TODOS os
        # arquivos (ninguém o reivindica) — `residuos` avisa, mas a pasta inteira nunca cai por isso
        return parciais[0]
    return "aninhada" if any(isinstance(v, dict) and v for v in valor.values()) else "global"


def guarda(obj: dict, f: Forma) -> list[str]:
    """As duas guardas das chaves de TOPO de `obj` (payload ou online); lista vazia = o padrão cobre tudo.

    (G1) forma ambígua (parte das chaves é rota/sigla/supervisão); (G2) chave `global` — copiada inteira em todos os
    arquivos — acima de LIMITE_GLOBAL_BYTES. É o que o teste-guarda (test_por_gerencia.TestGuarda) exige que fique
    vazio: quem acrescentar uma chave ao payload é obrigado a decidir, e o padrão cobre o caso comum."""
    problemas: list[str] = []
    for k, v in obj.items():
        try:
            c = classe(k, v, f)
        except FormaDesconhecida as erro:
            problemas.append(str(erro))
            continue
        if c == "global" and k not in EXCECOES:
            tamanho = len(saida.serializar(v) if isinstance(v, (dict, list)) else saida.serializar({k: v}))
            if tamanho > LIMITE_GLOBAL_BYTES:
                problemas.append(
                    f"a chave `{k}` é global ({tamanho / 1024:.0f} KB, acima de "
                    f"{LIMITE_GLOBAL_BYTES / 1024:.0f} KB) e seria copiada inteira em cada arquivo por gerência. "
                    f"Decida em gerador/por_gerencia.py: se ela é por rota/gerência/supervisão (ou um dicionário "
                    f"com essas chaves dentro), acerte a forma; se tem de ficar inteira mesmo, declare-a em "
                    f"EXCECOES com o motivo.")
    return problemas


def residuos(obj: dict, f: Forma, data: dict) -> list[str]:
    """Chaves de topo que citam rota ou supervisão fora da árvore `DATA`: esse dado fica fora de TODOS os arquivos
    por gerência, porque nenhuma gerência o reivindica. Só aviso (em 14/12/2026 não há nenhum)."""
    na_arvore = {r for por_sv in data.values() for rs in por_sv.values() for r in (rs or {})}
    na_arvore |= {sv for por_sv in data.values() for sv in por_sv}
    na_arvore |= set(data)
    out = []
    for k, v in obj.items():
        try:
            c = classe(k, v, f)
        except FormaDesconhecida:
            continue
        if c in ("rota", "gerencia", "supervisao"):
            fora = sorted(set(v) - na_arvore)
            if fora:
                out.append(f"`{k}`: {len(fora)} ({', '.join(fora[:5])})")
    return out


def _filtra(caminho: str, valor, f: Forma, alvo: dict[str, frozenset[str]]):
    c = classe(caminho, valor, f)
    if c == "global":
        return valor
    if c == "aninhada":
        return {k: _filtra(f"{caminho}.{k}", v, f, alvo) for k, v in valor.items()}
    return {k: v for k, v in valor.items() if k in alvo[c]}


def filtrar(obj: dict, membros: tuple[str, ...], f: Forma, data: dict) -> dict:
    """Cópia de `obj` (payload ou online) só com as gerências `membros`, na mesma ordem de chaves."""
    gcs = frozenset(membros)
    svs = frozenset(sv for g in membros for sv in (data.get(g) or {}))
    rotas = frozenset(r for g in membros for rs in (data.get(g) or {}).values() for r in (rs or {}))
    alvo = {"rota": rotas, "gerencia": gcs, "supervisao": svs}
    return {k: _filtra(k, v, f, alvo) for k, v in obj.items()}


def montar(payload: dict, online: dict | None) -> dict[str, dict]:
    """{'payload_G2.json': {...}, 'online_G2.json': {...}} das opções COM DADOS (alguma gerência em DATA).

    Opção sem dados não ganha arquivo (o antigo dela é apagado em `gravar`)."""
    data = payload.get("DATA") or {}
    f = forma_do_payload(payload)
    out: dict[str, dict] = {}
    for o in opcoes():
        if not any(data.get(g) for g in o.membros):
            continue
        out[o.arquivo(PREFIXO_PAYLOAD)] = filtrar(payload, o.membros, f, data)
        if online is not None:
            out[o.arquivo(PREFIXO_ONLINE)] = filtrar(online, o.membros, f, data)
    return out


def _bytes_gravado(pasta: Path, nome: str) -> bytes | None:
    try:
        return (pasta / nome).read_bytes()
    except OSError:
        return None


def _sobre(nome: str, dados: bytes | None) -> dict | None:
    if dados is None:
        return None
    return {"arquivo": nome, "bytes": len(dados), "sha256": hashlib.sha256(dados).hexdigest()}


def montar_indice(payload: dict, online: dict | None, bytes_de) -> dict:
    """O `indice.json`: o que a entrada lê antes de saber a gerência + o `{arquivo, bytes, sha256}` dos arquivos.

    `bytes_de(nome)` devolve os bytes gravados de um arquivo (`payload_G2.json`, `../payload.json`) ou None."""
    data = payload.get("DATA") or {}
    arvore = {gc: {sv: sorted(rs or {}) for sv, rs in (por_sv or {}).items()} for gc, por_sv in data.items()}
    consultor = {r: (d or {}).get("consultor", "")
                 for por_sv in data.values() for rs in por_sv.values() for r, d in (rs or {}).items()}
    arquivos: dict[str, dict] = {}
    for o in opcoes():
        if not any(data.get(g) for g in o.membros):
            continue
        p = _sobre(o.arquivo(PREFIXO_PAYLOAD), bytes_de(o.arquivo(PREFIXO_PAYLOAD)))
        on = _sobre(o.arquivo(PREFIXO_ONLINE), bytes_de(o.arquivo(PREFIXO_ONLINE)))
        arquivos[o.chave] = {"gerencias": list(o.membros), "payload": p, "online": on}
    indice = {
        "VERSAO": VERSAO_INDICE,
        # carimbo da rodada: o online.json é o único arquivo com hora (o payload não tem)
        "updatedAt": (online or {}).get("updatedAt"),
        "MES_LABEL": payload.get("MES_LABEL"),
        "FECHAMENTO": payload.get("FECHAMENTO"),
        "DIA_HOJE": payload.get("DIA_HOJE"),
        "DIA_ONTEM": payload.get("DIA_ONTEM"),
        "TOTAL_DIAS_UTEIS": payload.get("TOTAL_DIAS_UTEIS"),
        "PACE_ONTEM_PCT": payload.get("PACE_ONTEM_PCT"),
        "DIA_SEMANA": payload.get("DIA_SEMANA"),
        "DATA_ONTEM": payload.get("DATA_ONTEM"),
        "DIA_ONTEM_NOME": payload.get("DIA_ONTEM_NOME"),
        # entrada: as 16 na ordem do painel, as com dados, a árvore gerência > supervisão > rotas (sem clientes),
        # os nomes que a caixa mostra e as listas que escondem supervisão e rota
        "GC_NOMES": payload.get("GC_NOMES"),
        "GC_ATIVAS": payload.get("GC_ATIVAS"),
        "DATA": arvore,
        "NOME_SUPERVISOR": payload.get("NOME_SUPERVISOR"),
        "CONSULTOR": consultor,
        "NEUTRALIZA_ROTAS": payload.get("NEUTRALIZA_ROTAS"),
        "VIRTUAIS_ROTAS": payload.get("VIRTUAIS_ROTAS"),
        "EVENTUAIS_ROTAS": payload.get("EVENTUAIS_ROTAS"),
        "OCULTAS": payload.get("OCULTAS"),
        "GC_SEM_OCULTAS": payload.get("GC_SEM_OCULTAS"),
        "COMPLETO": {"payload": _sobre("payload.json", bytes_de("../payload.json")),
                     "online": _sobre("online.json", bytes_de("../online.json"))},
        "ARQUIVOS": arquivos,
    }
    return indice


def gravar(destino: Path, payload: dict, online: dict | None,
           bytes_completo: dict[str, bytes] | None = None) -> tuple[list[str], list[str]]:
    """Monta e grava `destino/gc/`: devolve (arquivos gravados, avisos).

    Só levanta pelas guardas de forma (`FormaDesconhecida`, chave nova com forma ambígua), e aí quem chama tem de
    apagar o selo com `remover_indice` — é o que o `gerar.py` faz no `except`.

    `payload` = o completo desta rodada ou, com --so-online, o publicado (os `payload_*.json` saem iguais aos que
    já estão lá, então a regra de sempre — só grava o que mudou — não regrava nenhum). `online = None` na janela de
    recarga: os `online_*.json` publicados ficam e o índice usa os bytes deles.
    `bytes_completo` = os bytes já serializados do payload.json/online.json desta rodada (para o hash do índice)."""
    pasta = destino / PASTA
    data = payload.get("DATA") or {}
    objetos = montar(payload, online)
    conteudo = {nome: saida.serializar(obj) for nome, obj in objetos.items()}
    # arquivos a apagar: só os das opções SEM DADOS nesta rodada. Na janela de recarga (online None) os
    # `online_*.json` publicados não foram montados e FICAM como estão.
    com_dados = {g for g, por_sv in data.items() if por_sv}
    sobrando = {o.arquivo(pre) for o in opcoes() if not (set(o.membros) & com_dados)
                for pre in (PREFIXO_PAYLOAD, PREFIXO_ONLINE)}

    def bytes_de(nome: str) -> bytes | None:
        if nome.startswith("../"):
            curto = nome[3:]
            if bytes_completo and curto in bytes_completo:
                return bytes_completo[curto]
            try:
                return (destino / curto).read_bytes()
            except OSError:
                return None
        if nome in conteudo:
            return conteudo[nome]
        try:
            return (pasta / nome).read_bytes()
        except OSError:
            return None

    indice = montar_indice(payload, online if online is not None else saida.ler(destino / "online.json"), bytes_de)
    avisos: list[str] = []
    divergencias: list[str] = []
    faltando = [c for c, d in (indice.get("ARQUIVOS") or {}).items()
                if not d.get("payload") or not d.get("online")]
    if faltando:
        divergencias.append(f"{PASTA}/{ARQ_INDICE}: sem o arquivo gravado de {', '.join(faltando)}")
    # 1º os 24 arquivos da rodada; o índice (o SELO) só no fim, e só se nada divergir
    gravados = [nome for nome, obj in objetos.items() if saida.gravar(pasta / nome, obj)]
    # gerência que perdeu os dados (ou nome de arquivo que não está mais na lista): o arquivo antigo sai
    for velho in sorted(pasta.glob("*.json")):
        if velho.name in sobrando:
            velho.unlink()
            gravados.append(f"-{velho.name}")
    # confere os arquivos JÁ GRAVADOS contra o completo e contra o índice (validacao.validar_por_gerencia)
    f = forma_do_payload(payload)
    avisos += [f"gc/: {x}" for x in guarda(payload, f)]
    sobras = residuos(payload, f, data) + residuos(online or {}, f, data)
    if sobras:
        avisos.append("gc/: dado de rota/supervisão fora da árvore DATA, que fica fora de todos os arquivos por "
                      "gerência: " + "; ".join(sobras[:5]))
    if online is not None:
        avisos += [f"gc/ (online.json): {x}" for x in guarda(online, f)]
    tamanhos = {n: len(b) for n, b in conteudo.items()}
    completo = bytes_de("../payload.json")
    if completo is not None:
        tamanhos["payload.json"] = len(completo)
    div, mais = validacao.validar_por_gerencia(payload, objetos, tamanhos, indice,
                                               lambda n: _bytes_gravado(pasta, n))
    avisos += mais
    divergencias += div
    # O ÍNDICE É O SELO DO CONJUNTO: gravado por último, só depois de todos os arquivos da rodada e da validação
    # sem divergência. Com divergência ele é APAGADO, e sem ele o front não usa a pasta (volta para o arquivo
    # completo) — melhor que servir calado um arquivo por gerência da rodada anterior.
    if divergencias:
        avisos += divergencias
        tinha = remover_indice(destino)
        avisos.append(f"{PASTA}/{ARQ_INDICE} " + ("removido" if tinha else "não foi gravado")
                      + ": o painel usa o arquivo completo até a próxima rodada boa")
        if tinha:
            gravados.append(f"-{ARQ_INDICE}")
    elif saida.gravar(pasta / ARQ_INDICE, indice):
        gravados.append(ARQ_INDICE)
    return gravados, avisos


def remover_indice(destino: Path) -> bool:
    """Tira o selo: apaga o `gc/indice.json` se houver um (True se havia). Nunca levanta.

    É o que `gerar.py` chama quando a etapa por gerência falha com exceção: os `payload_*`/`online_*` podem ficar
    onde estão (velhos ou pela metade), porque sem o índice o front não os usa."""
    try:
        (destino / PASTA / ARQ_INDICE).unlink()
        return True
    except OSError:
        return False
