"""Descoberta para o simulador Neutraliza: colunas (nome e tipo) das views de venda. Nenhum dado de cliente."""
from __future__ import annotations
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from odata.config import carregar_config
from gerador.consulta import Consulta

cfg = carregar_config(); cons = Consulta(cfg)
for nome in ["AM_FAT_BND_MOV_VENDA", "AM_BND_BASE_PRODUTO", "AM_FAT_BND_ANALISE_META", "AM_BND_BASE_CLIENTE"]:
    try:
        cols = cons.colunas(nome)
        print(f"### {nome} ({len(cols)})")
        for c in cols:
            print(f"COL {nome} {c} {cons.tipo(nome, c)}")
    except Exception as erro:  # noqa: BLE001
        print(f"### {nome} ERRO {str(erro)[:300]}")
