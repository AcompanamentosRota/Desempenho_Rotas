"""Descoberta para o simulador Neutraliza: objetos do space e colunas das views de venda.
Só nomes de objetos e de colunas (nenhum dado de cliente)."""
from __future__ import annotations
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from odata.config import carregar_config
from odata.objetos import listar_objetos, ANALITICO
from odata.metadados import ler_metadados

cfg = carregar_config()
saida = Path(sys.argv[1] if len(sys.argv) > 1 else "saida/neutraliza"); saida.mkdir(parents=True, exist_ok=True)
objs = listar_objetos(cfg.space)
rel = {"space": cfg.space, "objetos": [o.nome for o in objs], "colunas": {}}
alvo = [o for o in objs if any(t in o.nome.upper() for t in ("VENDA", "MOV", "ANALISE_META", "PRODUTO", "FAT"))]
for o in alvo:
    try:
        m = ler_metadados(o, ANALITICO if ANALITICO in o.modos_disponiveis() else None)
        rel["colunas"][o.nome] = m.tipos_colunas
    except Exception as erro:  # noqa: BLE001
        rel["colunas"][o.nome] = {"__erro__": str(erro)[:300]}
(saida / "descoberta.json").write_text(json.dumps(rel, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(rel, ensure_ascii=False, indent=1)[:20000])
