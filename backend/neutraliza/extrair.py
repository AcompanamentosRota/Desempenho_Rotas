"""Extração para o simulador Neutraliza (AM_FAT_BND_MOV_VENDA), set a dez/2026 e mai a ago para conferência.
No log só saem totais sem cliente. O que é por cliente vai para dados.json, que o rodar.sh criptografa
(chave pública pub.pem) antes de virar artifact; nada é commitado."""
from __future__ import annotations
import json, sys, time
from collections import defaultdict
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from odata.config import carregar_config
from gerador.consulta import Consulta, ou, e
from gerador import mapeamento as M

OBJ = "AM_FAT_BND_MOV_VENDA"
MESES = ["202605", "202606", "202607", "202608", "202609", "202610", "202611", "202612"]
ROTAS = sorted(set(M.NEUTRALIZA_ROTAS) | {"411", "412", "421", "131", "111", "112", "214"})
saida = Path(sys.argv[1]); saida.mkdir(parents=True, exist_ok=True)
cons = Consulta(carregar_config())
MED = ["VL_CXF", "VL_CXU", "VL_FATURAMENTO", "FX_VL_RECEITA_LIQUIDA"]
f_mes = ou("ANOMES_REF", MESES)

def q(select, filtro):
    t = time.monotonic(); l = cons.linhas(OBJ, select, filtro)
    print(f"# consulta {len(l)} linhas {time.monotonic()-t:.1f}s"); return l

dims = ["ANOMES_REF", "NEUTRALIZA_Tabela_Preo", "FONTE", "NF_STATUS_Nota_Fiscal"]
for l in sorted(q(dims + MED, f_mes), key=lambda x: tuple(str(x.get(d)) for d in dims)):
    print("TOT", " | ".join(str(l.get(d)) for d in dims), "|", " ".join(f"{m}={float(l.get(m) or 0):.0f}" for m in MED))

flag = q(["ANOMES_REF", "CD_CLIENTE_Cliente", "NEUTRALIZA_Tabela_Preo", "VL_CXF"], e(f_mes, "NEUTRALIZA_Tabela_Preo ne null"))
cnt = defaultdict(set)
for l in flag: cnt[(l["ANOMES_REF"], l.get("NEUTRALIZA_Tabela_Preo"))].add(l["CD_CLIENTE_Cliente"])
for k in sorted(cnt, key=str): print("CLIFLAG", k, len(cnt[k]))
sel = ["ANOMES_REF", "CD_CLIENTE_Cliente", "CD_PRODUTO_Produto", "NEUTRALIZA_Tabela_Preo", "FONTE", "NF_STATUS_Nota_Fiscal"] + MED
venda = []
for r in ROTAS:
    venda += q(sel, e(f_mes, ou("CD_ROTA_Cliente", [r])))
porflag = sorted({c for k, s in cnt.items() if k[1] not in (None, "", "N", "Não", "NAO") for c in s})
for i in range(0, len(porflag), 40):
    venda += q(sel, e(f_mes, ou("CD_CLIENTE_Cliente", porflag[i:i+40])))
clis = sorted({l["CD_CLIENTE_Cliente"] for l in venda})
info = []
for i in range(0, len(clis), 60):
    info += q(["CD_CLIENTE_Cliente", "NM_NOME_FANTASIA_Cliente", "CD_ROTA_Cliente", "OM01_KEYACCNUM_Cliente", "DS_KEY_ACCOUNT_Cliente", "ANOMES_REF", "VL_CXF"],
              e(f_mes, ou("CD_CLIENTE_Cliente", clis[i:i+60])))
prods = defaultdict(float)
for l in q(["CD_PRODUTO_Produto", "DS_PRODUTO_Produto", "VL_FATOR_CONVERSAO_Produto", "VL_FATOR_CX_Produto", "DS_COMPANHIA_Produto", "VL_CXF"], e(f_mes, ou("CD_ROTA_Cliente", ROTAS))):
    prods[(l["CD_PRODUTO_Produto"], l.get("DS_PRODUTO_Produto"), l.get("VL_FATOR_CONVERSAO_Produto"), l.get("VL_FATOR_CX_Produto"), l.get("DS_COMPANHIA_Produto"))] += float(l.get("VL_CXF") or 0)
for k, v in sorted(prods.items(), key=lambda x: -x[1])[:120]: print("PROD", " | ".join(map(str, k)), f"| cxf={v:.0f}")
(saida / "dados.json").write_text(json.dumps({"venda": venda, "info": info, "prods": [list(k) + [v] for k, v in prods.items()]}, ensure_ascii=False), encoding="utf-8")
print("OK linhas", len(venda), "clientes", len(clis))
