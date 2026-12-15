"""
por_gerencia_teste.py — grava os arquivos por gerência (`gc/`) ao lado de cada conjunto de dados dos testes de front.

    python frontend/tests/por_gerencia_teste.py DIR [DIR ...]

Para cada DIR com `payload.json` (e `online.json`), chama o MESMO `gerador.por_gerencia.gravar` do `gerar.py`: os
`payload_<opção>.json`, `online_<opção>.json` e o `indice.json` (o selo) saem como o back-end publica. Conjunto que o
gerador não consegue dividir (payload antigo, forma estranha) fica sem o selo — é o caminho "volta para o completo"
do front — e a falha vai para a saída de erro, sem derrubar os outros.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "backend"))

from gerador import por_gerencia  # noqa: E402


def main(pastas: list[str]) -> int:
    for d in map(Path, pastas):
        pl, on = d / "payload.json", d / "online.json"
        if not pl.exists():
            continue
        try:
            payload = json.loads(pl.read_text(encoding="utf-8"))
            online = json.loads(on.read_text(encoding="utf-8")) if on.exists() else None
            por_gerencia.gravar(d, payload, online)
        except Exception as e:  # noqa: BLE001 — conjunto sem selo = o front usa o completo
            por_gerencia.remover_indice(d)
            print(f"{d.name}: sem gc/ ({type(e).__name__}: {e})", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
