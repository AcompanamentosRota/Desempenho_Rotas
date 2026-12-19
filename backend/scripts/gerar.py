"""
gerar.py — Busca os dados no SAP Datasphere e grava payload.json + online.json.

Uso (na pasta backend/):
    python scripts/gerar.py                     # gera os dois em ../frontend/data
    python scripts/gerar.py --so-online         # só online.json (mais rápido)
    python scripts/gerar.py --rota 111 --forcar # testa uma rota, grava em saida/rota_111/
    python scripts/gerar.py --hoje 2026-11-03 --saida saida/sim --forcar   # simula a data (teste, o cron não usa)
    python scripts/gerar.py --fechamento "Setembro/26"   # só sobrepõe o rótulo da tag de fechamento

Fechamento do mês: detectado sozinho (do dia 1 até o fim do 1º dia útil e, depois, enquanto alguma
gerência não tiver META_VOLUME e META_COBERTURA do mês). Nesse período o payload mostra o mês anterior
e o online.json leva fechamentoMes; com --so-online o rótulo sai do payload já publicado.

Janela de recarga do Datasphere: em dia útil, das 07:00 às 18:45, consulta sem nenhum cliente online com o
online.json publicado do mesmo dia com dados -> o publicado fica (não grava o vazio) e vai um aviso para o log.

Fechamentos dos meses anteriores (frontend/data/fechamentos.json, gerador/fechamentos.py): M-1, M-2 e M-3, só os 5
macros de volume, com o Real pela regra do Flash (gerência e rota da META). Consultas em threads daemon junto com as
do mês; M-2/M-3 reaproveitados do publicado se já consultados hoje. Falha = o mês fica com o publicado e a rodada
segue: nunca muda o payload.json nem o online.json. Não roda com --so-online nem com --rota.

Arquivos por gerência (frontend/data/gc/, gerador/por_gerencia.py): depois da gravação do completo, um
payload_<GC>.json e um online_<GC>.json por opção da entrada (as 8 gerências sozinhas e os 4 pares do Datasphere)
mais o indice.json, cada um uma cópia FILTRADA do que acabou de ser validado. Com --so-online só os online_* e o
índice mudam; com --rota não roda. O indice.json é o SELO do conjunto: gravado por último, só com tudo conferido;
qualquer falha (exceção ou divergência) o APAGA e a rodada segue — sem selo o front volta para o arquivo completo,
em vez de servir calado o arquivo por gerência da rodada anterior.

Fora da janela de execução (padrão 07:00-18:59, horário de Brasília) termina sem fazer nada,
a não ser com --forcar. Códigos de saída: 0 ok / nada a fazer, 1 erro de execução,
2 dados reprovados na validação (nada é gravado).
"""
from __future__ import annotations

import argparse
import dataclasses
import logging
import os
import sys
import time as relogio
from datetime import datetime, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from gerador import caderno_dias, caderno_itens, calendario, fechamentos, fontes, por_gerencia, saida, validacao  # noqa: E402
from gerador.consulta import Consulta  # noqa: E402
from gerador.online import do_publicado, manter_publicado, montar_online  # noqa: E402
from gerador.payload import montar_payload, online_ks_tt  # noqa: E402
from odata.config import PASTA_SAIDA, carregar_config  # noqa: E402
from odata.log import configurar_log  # noqa: E402


LIMITE_PAYLOAD_BYTES = 8_000_000


def _janela(texto: str) -> tuple[time, time]:
    ini, fim = texto.split("-")
    return time.fromisoformat(ini.strip()), time.fromisoformat(fim.strip())


def _github_output(**valores: str) -> None:
    destino = os.getenv("GITHUB_OUTPUT")
    if destino:
        with open(destino, "a", encoding="utf-8") as f:
            for k, v in valores.items():
                f.write(f"{k}={v}\n")


def _repete_itens(cons, f, agora, payload, log):
    """A carga dos itens da planilha de novo, sozinha. Deu certo = o payload remontado com ela; senão, o que veio."""
    from gerador import mapeamento
    inicio = relogio.monotonic()
    try:
        _, linhas_cal = fontes.carregar_calendario(cons, agora.date())
        dados, avisos = caderno_itens.iniciar(cons, f.cal, linhas_cal, list(mapeamento.GC_ORIGEM)).resultado()
        if dados is None:
            log.warning("%s: a 2ª tentativa também falhou (%s).", mapeamento.CHAVE_CADERNO_ITENS, "; ".join(avisos))
            return payload
        novos = dataclasses.replace(f, caderno_itens=dados, avisos=[])
        refeito = montar_payload(novos)
        if mapeamento.CHAVE_CADERNO_ITENS not in refeito:
            log.warning("%s: a 2ª tentativa não gerou a chave (%s).", mapeamento.CHAVE_CADERNO_ITENS,
                        "; ".join(novos.avisos))
            return payload
        log.info("%s: veio na 2ª tentativa, em %.1f s.", mapeamento.CHAVE_CADERNO_ITENS, relogio.monotonic() - inicio)
        return refeito
    except Exception as erro:  # noqa: BLE001
        log.warning("%s: a 2ª tentativa falhou (%s: %s).", mapeamento.CHAVE_CADERNO_ITENS, type(erro).__name__, erro)
        return payload


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--saida", type=Path, help="pasta de destino (padrão: SAIDA_DIR ou ../frontend/data)")
    ap.add_argument("--so-online", action="store_true", help="gera só o online.json")
    ap.add_argument("--rota", help="restringe a uma rota (teste); grava em saida/rota_<ROTA>/")
    ap.add_argument("--hoje", help="simula a data (AAAA-MM-DD): teste do fechamento ou --replay; o cron não usa")
    ap.add_argument("--fechamento", help='sobrepõe o rótulo da tag de fechamento, ex.: "Setembro/26" '
                                         '(o período de fechamento é detectado sozinho)')
    ap.add_argument("--forcar", action="store_true", help="ignora a janela de horário")
    ap.add_argument("--gravar-cache", type=Path, help="salva as respostas do Datasphere nesta pasta")
    ap.add_argument("--replay", type=Path, help="usa respostas salvas (sem rede)")
    args = ap.parse_args()

    log = configurar_log("gerar")
    inicio = relogio.monotonic()
    agora = calendario.agora()
    if args.hoje:
        agora = datetime.combine(datetime.fromisoformat(args.hoje).date(), agora.time())

    ini, fim = _janela(os.getenv("JANELA_EXECUCAO", "07:00-18:59"))
    if not args.forcar and not (ini <= agora.time() <= fim):
        log.info("Fora da janela %s-%s (agora %s). Nada a fazer.", ini, fim, agora.time())
        _github_output(mudou="false")
        return 0

    cfg = carregar_config()
    destino = args.saida or (PASTA_SAIDA / f"rota_{args.rota}" if args.rota else cfg.pasta_dados)
    cons = Consulta(cfg, pasta_cache=args.replay or args.gravar_cache,
                    gravar=bool(args.gravar_cache), replay=bool(args.replay))
    log.info("Gerando dados de %s (space %s, modelo %s) -> %s", agora, cfg.space, cfg.objeto, destino)

    from gerador import mapeamento
    mapeamento.OBJ_META = cfg.objeto

    # fechamentos dos meses anteriores: começam antes das consultas do mês (threads daemon, limite próprio) e só são
    # lidos no fim; nada do payload nem do online depende deles
    fech_publicado = saida.ler(destino / mapeamento.ARQ_FECHAMENTOS)
    carga_fech = None
    if not (args.so_online or args.rota):
        try:
            carga_fech = fechamentos.iniciar(cons, agora, fech_publicado)
        except Exception as erro:  # noqa: BLE001
            log.warning("%s: não iniciou (%s); a rodada segue sem ele.", mapeamento.ARQ_FECHAMENTOS, erro)

    try:
        f = fontes.carregar(cons, agora, rota=args.rota, so_online=args.so_online, fechamento=args.fechamento)
    except Exception as erro:  # noqa: BLE001
        log.error("Falha ao consultar o Datasphere: %s", erro)
        return 1

    # tempo das consultas do mês anterior (MES_ANTERIOR): para a E11 do workflow "Conferir tendência"
    _github_output(**{k: f"{v:.1f}" for k, v in f.tempos.items()})

    # janela de recarga: consulta sem nenhum cliente online e o online.json publicado do mesmo dia com dados ->
    # fica o publicado (não grava o vazio); o payload desta rodada usa o online dele (revertidos da Venda Zero)
    online_publicado = saida.ler(destino / "online.json")
    recarga = manter_publicado(f.online, online_publicado, agora)
    if recarga:
        f.online = do_publicado(online_publicado, f.online)
    payload = None if args.so_online else montar_payload(f)
    # CADERNO_ITENS fora desta rodada (consulta presa no Datasphere): fica a do payload publicado do MESMO dia,
    # com aviso (caderno_itens.manter_publicado). Com --rota, nada.
    if payload is not None and not args.rota:
        try:
            for a in caderno_itens.manter_publicado(payload, saida.ler(destino / "payload.json")):
                log.warning("Aviso: %s", a)
        except Exception as erro:  # noqa: BLE001
            log.warning("%s: não deu para manter a publicada (%s); a rodada segue sem ela.",
                        mapeamento.CHAVE_CADERNO_ITENS, erro)
        # ainda fora e sem nenhuma do mesmo dia para manter (a 1ª rodada do dia; no sábado, a do caderno que vai para a
        # impressão): mais UMA tentativa, agora sem as consultas do mês disputando o Datasphere
        if mapeamento.CHAVE_CADERNO_ITENS not in payload:
            payload = _repete_itens(cons, f, agora, payload, log)
    # KS TT do online pelo segmento do roster (com --so-online, o do payload já publicado) ou, fora dele, o da venda
    base = payload or saida.ler(destino / "payload.json")
    if args.so_online and not f.online.fechamento_mes:
        f.online.fechamento_mes = fontes.fechamento_pelo_payload(base, agora.date())
    arquivos: dict[str, dict] = {}
    if recarga:
        erros, avisos = [], [recarga]
    else:
        arquivos["online.json"] = montar_online(online_ks_tt(f.online, base, f.segmento_venda))
        erros, avisos = validacao.validar_online(arquivos["online.json"])
    if payload is not None:
        arquivos["payload.json"] = payload
        anterior = None if args.rota else saida.ler(destino / "payload.json")
        e2, a2 = validacao.validar_payload(arquivos["payload.json"], anterior)
        erros, avisos = erros + e2, avisos + a2 + f.avisos
    for a in avisos:
        log.warning("Aviso: %s", a)
    if erros:
        for e in erros:
            log.error("Reprovado: %s", e)
        log.error("Nada foi gravado; o site continua com a versão anterior.")
        _github_output(mudou="false")
        return 2

    if carga_fech is not None:
        espera = relogio.monotonic()
        fech, avisos_fech = carga_fech.resultado()
        e_f, a_f = validacao.validar_fechamentos(fech, fech_publicado,
                                                 [d.strftime("%Y%m") for d in fechamentos.meses(agora.date())])
        for a in avisos_fech + a_f + [f"{x} (fechamentos.json não gravado; a rodada segue)" for x in e_f]:
            log.warning("Aviso: %s", a)
        # no fechamento do mês, o M-1 é o mês que está fechando: o Real dele pela regra do Flash ao lado do payload
        for mes in (fech or {}).get("MESES") or []:
            for g, k, a, b, d in fechamentos.compara_payload(mes, payload or {}):
                if abs(d) > 0.5:
                    log.info("%s x payload em fechamento (%s): %s %s arquivo %.1f, payload %.1f, dif %+.1f",
                             mapeamento.ARQ_FECHAMENTOS, mes.get("MES_LABEL"), g, mapeamento.LABELS[k], a, b, d)
        fech_s, fech_espera = carga_fech.segundos, relogio.monotonic() - espera
        log.info("%s: consultas em %.1f s; espera depois das do mês %.1f s.", mapeamento.ARQ_FECHAMENTOS, fech_s,
                 fech_espera)
        _github_output(fechamentos_s=f"{fech_s:.1f}", fechamentos_espera_s=f"{fech_espera:.1f}")
        if fech is not None and not e_f:
            arquivos[mapeamento.ARQ_FECHAMENTOS] = fech

    bytes_completo = {}
    for nome, obj in arquivos.items():
        bytes_completo[nome] = saida.serializar(obj)
        tamanho = len(bytes_completo[nome])
        log.info("%s: %.2f MB", nome, tamanho / 1e6)
        if tamanho > LIMITE_PAYLOAD_BYTES:
            log.warning("%s passou de %.0f MB (celular lento para baixar)", nome, LIMITE_PAYLOAD_BYTES / 1e6)
    mudou = [nome for nome, obj in arquivos.items() if saida.gravar(destino / nome, obj)]

    # arquivos por gerência (frontend/data/gc/): cópia FILTRADA do payload e do online desta rodada, um por opção
    # da entrada, mais o indice.json. Saem do mesmo dado já validado (nenhum número é recalculado) e só depois da
    # gravação do completo. Com --rota, nada. Falha aqui = aviso e a rodada segue com o completo.
    if not args.rota:
        inicio_gc = relogio.monotonic()
        try:
            if not base:          # o payload desta rodada ou, com --so-online, o publicado (lido acima)
                log.warning("%s/: sem payload (nem o publicado) para filtrar; nada gravado.", por_gerencia.PASTA)
                if por_gerencia.remover_indice(destino):
                    log.warning("%s/%s removido: o painel usa o arquivo completo até a próxima rodada boa.",
                                por_gerencia.PASTA, por_gerencia.ARQ_INDICE)
                    mudou.append(f"{por_gerencia.PASTA}/")
            else:
                gravados, avisos_gc = por_gerencia.gravar(destino, base, arquivos.get("online.json"),
                                                          bytes_completo)
                for a in avisos_gc:
                    log.warning("Aviso: %s", a)
                log.info("%s/: %d de %d arquivos atualizados em %.1f s.", por_gerencia.PASTA, len(gravados),
                         2 * len(por_gerencia.opcoes()) + 1, relogio.monotonic() - inicio_gc)
                if gravados:
                    mudou.append(f"{por_gerencia.PASTA}/")
        except Exception as erro:  # noqa: BLE001
            # o selo sai: sem o índice o front não usa a pasta, então ninguém vê o arquivo da rodada anterior
            tirou = por_gerencia.remover_indice(destino)
            log.warning("%s/: falhou (%s); %s. Os arquivos completos foram gravados normalmente e o front usa "
                        "eles até a próxima rodada boa.", por_gerencia.PASTA, erro,
                        f"{por_gerencia.ARQ_INDICE} removido" if tirou else f"sem {por_gerencia.ARQ_INDICE} para remover")
            if tirou and f"{por_gerencia.PASTA}/" not in mudou:
                mudou.append(f"{por_gerencia.PASTA}/")

    # caderno por dia de visita (frontend/data/gc/dias_<GC>.json): depois de tudo gravado, com limite próprio. Falha
    # aqui = aviso, e o campo "Dia de visita" do Caderno de Vendas fica só com o "Hoje" até a próxima rodada boa.
    if payload is not None and not args.rota:
        inicio_dias = relogio.monotonic()
        try:
            gravados, avisos_dias = caderno_dias.gerar(cons, f, payload, destino)
            for a in avisos_dias:
                log.warning("Aviso: %s", a)
            log.info("Caderno por dia de visita: %d arquivos atualizados em %.1f s.", len(gravados),
                     relogio.monotonic() - inicio_dias)
            if gravados and f"{por_gerencia.PASTA}/" not in mudou:
                mudou.append(f"{por_gerencia.PASTA}/")
        except Exception as erro:  # noqa: BLE001
            log.warning("Caderno por dia de visita: falhou (%s: %s); a rodada segue sem ele.", type(erro).__name__, erro)
    log.info("Arquivos atualizados: %s (%.0f s no total)", ", ".join(mudou) or "nenhum (dados iguais)",
             relogio.monotonic() - inicio)
    print("CHANGED=" + ",".join(mudou))
    _github_output(mudou="true" if mudou else "false", arquivos=" ".join(mudou))
    return 0


if __name__ == "__main__":
    sys.exit(main())
