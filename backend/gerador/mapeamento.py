"""
mapeamento.py — TODAS as tabelas fixas e nomes de colunas usados pelo gerador.

Este é o único arquivo que precisa ser ajustado quando o modelo do Datasphere
mudar (nome de coluna, grafia de um agrupador, novo segmento...). Os valores
abaixo foram conferidos em 13/10/2026 com scripts/descobrir.py contra os dados
reais e contra o painel publicado (rota 111: metas de cobertura e de volume,
meta do dia, meta por cliente e Venda Zero idênticas).

Regra importante: SEGS e DIAS são tabelas de ÍNDICE (o front guarda o número da
posição em cada cliente). Nunca reordene; valores novos são acrescentados no fim
automaticamente em tempo de execução.
"""
from __future__ import annotations

import re
from typing import NamedTuple

from .texto import normalizar

# ---------------------------------------------------------------------------
# Objetos (views) do space DW_BND_COM_SAP
# ---------------------------------------------------------------------------
OBJ_META = "AM_FAT_BND_ANALISE_META"          # "Análise Metas v2" (fonte principal; vem de DATASPHERE_ASSET)
OBJ_BASE_CLIENTE = "AM_BND_BASE_CLIENTE"      # "Base Clientes": roster, visita do dia, GC/SV/vendedor, rede
OBJ_COMODATO = "AM_FAT_BND_COMODATO"          # "Análise Comodato": geladeiras, giro zero (Venda Zero)
OBJ_CALENDARIO = "AM_BND_MTR_CALENDARIO_DATA_ATUAL"  # dias úteis do mês


class ColMeta:
    """Colunas do AM_FAT_BND_ANALISE_META."""
    ANOMES = "ANOMES_REF"
    ROTA = "CD_ROTA_Clien"
    GC = "DS_GC_AGRUPADA_ATUAL_Clien"
    GC_COMERCIAL = "DS_GERENCIA_COMERCIAL_AT_Clien"  # gerência comercial atual do cliente, não agrupada ('Gc. It'):
    #                                                  o SAC soma por ela (Real dos clientes em rotas EV*)
    CLIENTE = "CD_CLIENTE"
    SEGMENTO = "DS_SEGMENTO_Clien"                   # segmento na venda: vale também para quem saiu da base
    AGRUPADOR = "DS_AGRUPADOR_Agrupador_Prod"        # 'Cctm 2l Pet', 'Ks Tt', 'Refrigerantes'... (748 valores)
    AGRUPADOR_VOLUME = "DS_AGRUPADOR_Agrupador_Prod"  # os 5 grupos de volume estão na mesma coluna
    PRODUTO = "CD_PRODUTO_Produto"                # SKU: só o Real por nº de SKUs distintos usa
    #                                              (REAL_ITEM_CADERNO; nunca nas consultas de hoje)
    DATA = "DATA_MOVIMENTO"
    FONTE = "FONTE"                                  # 'Basis', 'WF Online', 'Meta NEG'
    SITUACAO_PEDIDO = "SITUACAO_Pedido"              # 'Inc. e Exp.', 'Cancelado', 'Reprovado', 'Meta NEG'
    # medidas (FONTE 'Basis' = faturado no mês; FONTE 'WF Online' = pedidos de hoje)
    COB_MES = "FX_COBERTURA_REALIZADO"               # cliente comprou o agrupador no mês (>0)
    COB_ONLINE = "FX_COBERTURA_WF_ONLINE"            # cliente comprou o agrupador hoje
    COB_ONLINE_GERAL = "FX_COBERTURA_WF_ONLINE_GERAL"  # cliente comprou qualquer coisa hoje
    VOL_MES = "FX_VOL_PADRAO_FAT"                    # volume padrão faturado no mês
    VOL_ONLINE = "FX_VOL_PADRAO_WF_ONLINE"           # volume padrão de hoje
    # chave de meta (lado "Chave_Meta_SAP" do modelo)
    META_ANOMES = "ANOMES_REF_Chave_Meta_SAP"
    META_ROTA = "CD_ROTA_Chave_Meta_SAP"
    META_AGRUPADOR = "AGRUPADOR_PRODU_Chave_Meta_SAP"
    META_COBERTURA = "META_COBERTURA_Chave_Meta_SAP"   # meta de cobertura (nº de clientes), ICS e Novos Negócios
    META_VOLUME = "META_VOLUME_Chave_Meta_SAP"         # meta de volume do mês
    META_NEG = "META_NEG"                              # meta de volume distribuída (por cliente e por dia):
    #                                                    denominador do volume em todos os níveis (critério do SAC)
    META_DIA = "META_DIA"                              # meta do dia ANTIGA: o gerador não usa (só a conferência)
    META_RECUPERAVEL = "META_RECUPERAVEL_ROTA"         # meta do dia do volume (DATA_MOVIMENTO = hoje), pela
    #                                                    rota da meta (META_ROTA), como o SAC
    NF_STATUS = "NF_STATUS_Nota_Fiscal"                # Vol Real só com os status de M.STATUS_NF_REAL
    CALENDARIO = "CALENDARIO"
    # meta de volume por cliente (barra de status por cliente na aba Volume): META_NEG por cliente x agrupador
    META_VOLUME_CLIENTE = "META_NEG"
    # B2B (itens da planilha de segmentação, chave CADERNO_ITENS; conferidos na seção E15 em 27/11/2026).
    # B2B NÃO é agrupador de produto: o pedido feito pelo B2B vem em ORIGEM_Pedido ('B2B', 'Coke ToGo', 'Infocom',
    # 'Cokenet', 'EDI', 'Pedido Basis'), então as duas consultas do B2B NÃO levam agrupador nenhum no groupby (com
    # agrupador as linhas se repetem nos 750 agrupadores sobrepostos e o faturamento seria somado muitas vezes).
    ORIGEM_PEDIDO = "ORIGEM_Pedido"
    FATURAMENTO = "FX_VL_FATURAMENTO_REALIZADO"   # faturamento realizado no mês (R$)
    META_B2B = "META_B2B"                         # meta de cobertura do B2B (nº de clientes), por ROTA
    META_B2B_FAT = "META_B2B_FAT"                 # meta de faturamento do B2B (R$), por ROTA
    # faturamento dos pedidos de HOJE (R$): a medida 'WF Online' que espelha a FATURAMENTO, como a COB_ONLINE
    # espelha a COB_MES e a VOL_ONLINE a VOL_MES. Conferida no $metadata em 09/12/2026 (Edm.Decimal). Sem ela, o
    # faturamento online do B2B fica FORA da chave, com aviso -- nunca outra conta.
    FATURAMENTO_ONLINE = "FX_VL_FATURAMENTO_WF_ONLINE"


class ColBase:
    """Colunas do AM_BND_BASE_CLIENTE."""
    ROTA = "CD_ROTA"
    CLIENTE = "CD_CLIENTE"
    NOME = "NM_NOME_FANTASIA"
    SEGMENTO = "DS_SEGMENTO"
    DIA_VISITA = "DIA_VIS"
    VISITA_HOJE = "VISITA_HOJE"
    GC = "DS_GC_AGRUPADA_ATUAL"
    SUPERVISOR = "DS_SUPERVISOR_ATUAL"
    NOME_SUPERVISOR = "DS_NOME_SUPERVISOR_ATUAL"
    VENDEDOR = "DS_VENDEDOR_ATUAL"
    REDE = "OM01_KEYACCNUM"
    REDE_NOME = "OM01_KEYACCNUM_T"
    STATUS = "STATUS_CLIENTE"
    # Segmentação da ROTA ("Segmentação Atual" na tela; conferida no $metadata em 10/12/2026). Valores vistos na
    # base naquele dia, um único por rota nas 256: 'Mista' (182), 'Eventual' (23), 'Cokenet' (12), 'Neutraliza'
    # (11), 'Segmentada Mod' (10), 'Segmentada Mini' (9), 'Virtual' (9). A DS_SEGMENTACAO_ANTERIOR é a de antes.
    SEGMENTACAO = "DS_SEGMENTACAO_ATUAL"
    QUANTIDADE = "QUANTIDADE"   # medida (o modo analítico exige ao menos uma)


class ColComodato:
    """Colunas do AM_FAT_BND_COMODATO."""
    ROTA = "CD_ROTA_Clien"
    GC = "DS_GC_AGRUPADA_ATUAL_Clien"
    CLIENTE = "CD_CLIENTE_Clien"
    NOME = "NM_NOME_FANTASIA_Clien"
    DIA_VISITA = "DIA_VIS_Clien"
    VISITA_HOJE = "VISITA_HOJE_Clien"
    EQUIPAMENTO = "CD_EQUIPAMENTO_Equipame"
    TIPO = "TIPO_QUIPAMENTO_Equipame"
    AGRUPADOR = "AGRUPADOR_EQPTO"
    GIRO = "GIRO_STATUS_MES_ATUAL"
    STATUS = "STATUS_COMODATO"
    META_EQPTO = "META_EQPTO"
    VOLUME = "VL_PADRAO"
    # meta de Venda Zero: só existe por gerência; o gerador distribui pelas rotas
    META_GC = "GC_ATUAL_META_COMODATO"               # 'Gc. G1'...
    META_ANOMES = "ANOMES_REF_Gerncia_Comerc"
    META_VZ_GC = "META_COMODATO_VDZ_Gerncia_Comerc"  # G1 = 115 em out/26
    MEDIDA_AUX = "FX_QTD_CLIENTE"


class ColCalendario:
    DATA = "DATA"
    DIAS_UTEIS_MES = "NO_DIAS_UTEIS_MES"
    DIA_UTIL = "NO_DIA_UTIL"
    DIAS_RESTANTES = "NO_DIAS_UTEIS_RESTANTES"


# ---------------------------------------------------------------------------
# Filtros
# ---------------------------------------------------------------------------
# Gerências que o painel mostra (valor original de DS_GC_AGRUPADA_ATUAL). As agrupadas (It_Mo, Pa_Di, Ur_Ri,
# Gu_Po) são separadas pelo prefixo do supervisor (Sv. Pa. 3 -> SV.PA.3 -> PA), como IT e MO.
GC_ORIGEM = ["Gc. G1", "Gc. G2", "Gc. G3", "Gc. Ap", "Gc. It_Mo",
             # A CONFIRMAR (descoberta): grafias vistas no comodato, ainda não conferidas na base de clientes
             "Gc. At", "Gc. An", "Gc. Sl", "Gc. Rv", "Gc. Pa_Di", "Gc. Ur_Ri", "Gc. Gu_Po"]
# siglas do painel que cada gerência de origem pode ter (código de codigo_gc -> siglas dos supervisores)
GC_SIGLAS_ORIGEM = {
    "G1": ["G1"], "G2": ["G2"], "G3": ["G3"], "AP": ["AP"], "IT_MO": ["IT", "MO"],
    # A CONFIRMAR (descoberta): prefixo dos supervisores das gerências novas
    "AT": ["AT"], "AN": ["AN"], "SL": ["SL"], "RV": ["RV"],
    "PA_DI": ["PA", "DI"], "UR_RI": ["UR", "RI"], "GU_PO": ["GU", "PO"],
}
# Base de clientes guarda o histórico: só a versão corrente de clientes ativos
FILTRO_BASE_CLIENTE = "FL_CORRENTE eq 'S' and STATUS_CLIENTE eq 'Ativo'"
# Supervisões que não entram no painel (balcão) e rotas eventuais
SV_IGNORAR_PREFIXOS = ("SV.BL.",)
ROTAS_IGNORAR_PREFIXOS = ("EV",)
# Pedidos de hoje (WF Online): só a situação 'Inc. e Exp.' conta (fora 'Cancelado' e 'Reprovado').
# As linhas Basis (faturado) e Meta NEG (meta por cliente) vêm da mesma consulta e não são filtradas.
FILTRO_PEDIDOS_ONLINE = f"({ColMeta.FONTE} ne 'WF Online' or {ColMeta.SITUACAO_PEDIDO} eq 'Inc. e Exp.')"
# Nota fiscal cancelada não é venda (decisão de 26/10/2026): fora da consulta de vendas, ou seja, da cobertura do mês
# (todos os indicadores) e das compras do mês ("sem compra"); as linhas do online ('WF Online') e da meta por cliente
# ('Meta NEG') continuam. Toda linha tem NF_STATUS_Nota_Fiscal ('Acertado', 'Em Aberto', 'Cancelada', 'Meta NEG',
# 'WF Online'; medição de 26/10/2026: a cobertura contava as 19.473 linhas canceladas); o "eq null" guarda uma linha
# sem status. No $filter, e não no $select, para a consulta não crescer (com o status no $select, +66% de linhas).
# O Vol Real já fica só com STATUS_NF_REAL.
FILTRO_SEM_NF_CANCELADA = f"({ColMeta.NF_STATUS} ne 'Cancelada' or {ColMeta.NF_STATUS} eq null)"
# Venda Zero = geladeiras Coca-Cola (Total Ko) em contrato vigente com giro zero no mês
FILTRO_COMODATO = ("STATUS_COMODATO eq 'Concluído(Contrato)' and AGRUPADOR_EQPTO eq 'Total Ko' "
                   "and TIPO_QUIPAMENTO_Equipame eq 'Foutain - Equip. de Mercado'")
TIPO_EQUIPAMENTO_EXIBICAO = "Geladeira"
# Vol Real do volume (critério do SAC): FX_VOL_PADRAO_FAT do mês só com estes NF_STATUS_Nota_Fiscal.
# Comparação por normalizar() (sem acento e caixa); grafia exata: relatório do conferir_tendencia.py.
STATUS_NF_REAL = ["Acertado", "Meta Neg", "Em Aberto"]
GIRO_ZERO = {"GIRO ZERO"}   # valores de GIRO_STATUS_MES_ATUAL que contam como Venda Zero
# Situação da geladeira do cliente (tag e quadrinho "Desempenho GDM"): GIRO_STATUS_MES_ATUAL normalizado -> código
# do payload. A CONFIRMAR (descoberta): grafia de 'Baixo Giro' e '< 30 Dias'. Outro valor ('--'...) = desconhecido.
SITUACAO_GIRO = {"GIRO ZERO": "zero", "BAIXO GIRO": "baixo", "< 30 DIAS": "30d", "GIRO OK": "ok"}
# cliente com mais de uma geladeira: vale a pior situação
ORDEM_SITUACAO = ["zero", "baixo", "30d", "ok"]
VALORES_SIM = {"S", "SIM", "1", "X", "TRUE", "Y", "YES"}
# "Não" explícito (FL_DIGITALIZADO_B2B do caderno do vendedor): outro valor = sem informação, nunca "Não"
VALORES_NAO = {"N", "NAO", "0", "FALSE", "NO"}
# Meta de Novos Negócios (Campari, Dreher, Perfetti, Aperol) vem de META_COBERTURA, como o ICS
META_NOVOS_NEG_DE_META_NEG = False

# ---------------------------------------------------------------------------
# Estrutura do painel (copiada do payload.json que já estava publicado)
# ---------------------------------------------------------------------------
# As 16 gerências na ordem do painel (seletores, Diretoria, cascata, Resumo), com o nome da praça.
# ÚNICA fonte: vão para o payload em GC_NOMES (todas, nesta ordem: o front lista as 16, mesmo as sem dados) e
# GC_ATIVAS (as que têm dados, nesta ordem; é também a ordem de DATA). Rótulo no front: "GC.G1 · Goiânia 01".
GC_NOMES = {
    "AN": "Anápolis", "AP": "Aparecida", "AT": "Atacados", "G1": "Goiânia 01", "G2": "Goiânia 02",
    "G3": "Goiânia 03", "PA": "Palmas", "DI": "Dianópolis", "RV": "Rio Verde", "SL": "São Luís",
    "GU": "Gurupi", "PO": "Porangatu", "IT": "Itumbiara", "MO": "Morrinhos", "UR": "Uruaçu", "RI": "Rialma",
}
GC_ATIVAS = list(GC_NOMES)
# Gerências que o Datasphere junta num par (Pa_Di, Gu_Po, It_Mo, Ur_Ri; ver GC_ORIGEM e GC_SIGLAS_ORIGEM): na
# entrada do painel cada par é UMA opção ("GC.IT + GC.MO") e, nos arquivos por gerência (por_gerencia.py), um
# arquivo só. **Espelha CONFIG.GC_GRUPOS** do frontend/js/config.js (test_por_gerencia.TestEspelhoGrupos lê o
# config.js e falha se divergir): mudou lá, mude aqui.
GC_GRUPOS = [["PA", "DI"], ["GU", "PO"], ["IT", "MO"], ["UR", "RI"]]

LABELS = {
    "CCTM 2L PET": "CCTM 2L Pet",
    "KS TT": "KS TT",
    "REFRI SABORES ZERO": "Refri Sabores Zero",
    "POWERADE": "Powerade",
    "KAPO": "Kapo",
    "CERVEJAS": "Cervejas",
    "CERVEJAS 600ML RETORNAVEL": "Cervejas 600ml Retornável",
    "EISENBAHN": "Eisenbahn",
    "DREHER": "Dreher",
    "CAMPARI": "Campari",
    "ARTD KO": "Artd KO",
    "PERFETTI TT": "Perfetti TT",
    "APEROL": "Aperol",
    "INC HEINEKEN": "Heineken",
    "INC EISENBAHN 600ML": "Eisenbahn - 600ml",
    "INC HEINEKEN 600ML": "Heineken - 600ml",
    "IMPERDOAVEIS": "Imperdoáveis",
    "VENDAZERO": "Venda Zero",
    "VOL AGUA MINERAL": "Água Mineral",
    "VOL CERVEJAS": "Cervejas",
    "VOL DEST+ART+CND": "Dest+Art+Cnd",
    "VOL REFRIGERANTES": "Refrigerantes",
    "VOL STILL": "Still",
}
LABELS_CURTO = {
    "CCTM 2L PET": "CCTM 2L Pet",
    "KS TT": "KS TT",
    "REFRI SABORES ZERO": "Refri Sabores Zero",
    "POWERADE": "Powerade",
    "KAPO": "Kapo",
    "CERVEJAS": "Cervejas",
    "CERVEJAS 600ML RETORNAVEL": "Cerv. 600ml Retorn.",
    "EISENBAHN": "Eisenbahn",
    "CAMPARI": "Campari",
    "DREHER": "Dreher",
    "PERFETTI TT": "Perfetti TT",
    "ARTD KO": "Artd KO",
    "APEROL": "Aperol",
    "INC HEINEKEN": "Heineken",
    "INC EISENBAHN 600ML": "Eisenbahn - 600ml",
    "INC HEINEKEN 600ML": "Heineken - 600ml",
}
# Campanha "Todos a Bordo 3.0" (aba Incentivo, cobertura de cervejas): os 5 itens na ordem da aba. CERVEJAS e
# CERVEJAS 600ML RETORNAVEL são os indicadores do ICS (continuam lá, como ARTD KO está em ICS e Novos Negócios);
# as 3 chaves INC são só da aba: fora de ICS_GC, NOVOS_NEG, COV_GRUPO e de tudo que conta ou lista o ICS e os
# Novos Negócios. Mesmas regras de dado do ICS (meta por rota, Real = clientes distintos com cobertura > 0,
# online = clientes com compra hoje), sem filtro de segmento; rota sem meta do item (as BARRACUDA não têm meta
# de Heineken) = indicador indisponível, com meta e real null.
INDICADORES_INCENTIVO = ["INC HEINEKEN", "INC EISENBAHN 600ML", "INC HEINEKEN 600ML"]
GROUPS = {
    "ICS_GC": ["CCTM 2L PET", "KS TT", "REFRI SABORES ZERO", "CERVEJAS 600ML RETORNAVEL", "CERVEJAS",
               "EISENBAHN", "KAPO", "POWERADE", "ARTD KO", "IMPERDOAVEIS", "VENDAZERO"],
    "NOVOS_NEG": ["CAMPARI", "DREHER", "PERFETTI TT", "ARTD KO", "APEROL"],
    "VOLUME": ["VOL REFRIGERANTES", "VOL CERVEJAS", "VOL STILL", "VOL AGUA MINERAL", "VOL DEST+ART+CND"],
    "INCENTIVO": ["CERVEJAS", "INC HEINEKEN", "INC EISENBAHN 600ML", "INC HEINEKEN 600ML", "CERVEJAS 600ML RETORNAVEL"],
}
COV_GRUPO = {
    "ICS_GC": [k for k in GROUPS["ICS_GC"] if k not in ("IMPERDOAVEIS", "VENDAZERO")],
    "NOVOS_NEG": list(GROUPS["NOVOS_NEG"]),
    "VOLUME": list(GROUPS["VOLUME"]),
}
SEGS_INICIAL = ["Lanchonete", "Boteco", "Mercearia", "As 1-4", "Outros Canais", "Super", "Restaurante",
                "Padarias", "Adegas", "Lj. Conveniências", "Atacado Grossista", "Hiper", "Cash & Carry"]
DIAS_INICIAL = ["Seg", "Qua", "Qui", "Ter", "Seg - Qui", "Sex", "Ter - Qui", "Ter - Sex", "Seg - Qua", "",
                "Seg - Ter - Qua - Qui - Sex", "Ter - Qua - Qui", "Qua - Sex", "Seg - Sex", "Qua - Qui",
                "Seg - Ter - Qua - Qui - Sex - Sab", "Seg - Qua - Qui", "Seg - Qua - Sex", "Qui - Sex",
                "Seg - Ter - Qui"]
FONTES_PADRAO = {"venda": True, "online": True, "real": "venda", "imperdoaveis": False, "vendazero": True}

# Indicadores de cobertura (nº de clientes que compraram o agrupador): ordem do nó "indicators"
INDICADORES_COBERTURA = list(dict.fromkeys(COV_GRUPO["ICS_GC"] + COV_GRUPO["NOVOS_NEG"]))
INDICADORES_NOVOS_NEG = set(GROUPS["NOVOS_NEG"]) - set(COV_GRUPO["ICS_GC"])
INDICADORES_VOLUME = list(GROUPS["VOLUME"])
# ordem do nó "indicators": os do ICS/NN, Imperdoáveis, Venda Zero, os 5 macros, as 3 chaves INC do incentivo e,
# no fim, o volume extra só nas rotas que têm o dado (VOLUME_EXTRA)
ORDEM_INDICADORES = INDICADORES_COBERTURA + ["IMPERDOAVEIS", "VENDAZERO"] + INDICADORES_VOLUME + INDICADORES_INCENTIVO

# Volume de uma gerência só (aba Volume): segue todas as regras de volume, mas NUNCA entra nas somas dos
# 5 macros (INDICADORES_VOLUME), no Resumo, na Diretoria, no "ritmo de coberturas" nem no "puxa a média";
# fica fora de GROUPS/COV_GRUPO. O nó do indicador (e o 6º bloco do VOLUME_CLIENTE) só existe nas rotas
# das gerências listadas e quando há dado. Vai para o payload em VOLUME_EXTRA.
VOLUME_EXTRA = {"VOL DEL VALLE FRUT": {"label": "Del Valle Frut", "gcs": ["G2"]}}
INDICADORES_VOLUME_EXTRA = list(VOLUME_EXTRA)
INDICADORES_VOLUME_TODOS = INDICADORES_VOLUME + INDICADORES_VOLUME_EXTRA

# Mês anterior no mesmo dia útil (chave opcional MES_ANTERIOR, a última do payload; gerador/mes_anterior.py). Decisões
# da Karen de 21/10/2026: só os 5 macros de volume (sem coberturas, Todos a Bordo, Del Valle Frut, Imperdoáveis e
# Venda Zero); Real até o corte pela rota ATUAL do cliente (ColMeta.ROTA), as EV* na rota oculta da gerência
# comercial; meta = a do mês anterior inteiro (META_VOLUME da rota da meta; sem ela, META_NEG). As consultas rodam
# junto com as do mês; passou de MES_ANTERIOR_LIMITE_S ou falhou: a chave fica fora (aviso) e a rodada segue.
CHAVE_MES_ANTERIOR = "MES_ANTERIOR"
INDICADORES_MES_ANTERIOR = list(INDICADORES_VOLUME)
MES_ANTERIOR_LIMITE_S = 60

# Fechamentos dos meses anteriores (Etapa A, 08/12/2026; gerador/fechamentos.py; README "Fechamentos dos meses
# anteriores"): ARQUIVO À PARTE (frontend/data/fechamentos.json), fora do payload.json. Os 3 meses anteriores ao de
# HOJE (M-1, M-2, M-3), só os 5 macros de volume nesta etapa, com o Real pela regra do Flash de Vendas: gerência da
# META (COL_GC_META) e rota da META (ColMeta.META_ROTA), venda sem chave de meta fora, EV* na rota oculta.
# M-1 é consultado a cada rodada (acertos e retornos de NF até o fechamento oficial do Flash, dias 09-12 do mês
# seguinte); M-2 e M-3 uma vez por dia (o publicado consultado HOJE é reaproveitado). Threads daemon com limite
# próprio; falhou ou demorou = o mês fica com o publicado (ou fora) e a rodada segue, sem tocar no payload.
ARQ_FECHAMENTOS = "fechamentos.json"
# gerência e supervisão da chave de meta DAQUELE mês (ANOMES_REF_Chave_Meta_SAP), do lado da meta do modelo de vendas:
# o Flash soma o Real do mês pela gerência da META (R-FNT-14; conferido em 27/10 e 08/12/2026). Fora da ColMeta de
# propósito (como COL_DIGITALIZADO_B2B): só o fechamentos.py as lê no gerador; a conferência tem as mesmas como
# COL_GC_COMERCIAL_META e COL_SV_META.
COL_GC_META = "DS_GERENCIA_COM_Chave_Meta_SAP"   # 'Gc. G2' (não agrupada: IT e MO separadas)
COL_SV_META = "DS_SUPERVISAO_Chave_Meta_SAP"     # 'Sv. G2. 1'

FECHAMENTOS_MESES = 3
INDICADORES_FECHAMENTOS = list(INDICADORES_VOLUME)
# 90 s, como CADERNO_LIMITE_S: 3 consultas por mês, 9 no máximo (M-2/M-3 só na 1ª rodada do dia), em paralelo com as
# do mês; a maior delas (Real da BAND inteira por rota da meta) é do tamanho da MES_ANT_CHEIO de volume
FECHAMENTOS_LIMITE_S = 90
# queda do Real de M-1 da BAND contra o publicado (mesmo ANOMES) que vira aviso na validação (só aviso)
FECHAMENTOS_QUEDA_AVISO = 0.01

# Caderno de Vendas (Frente 2, 19/11/2026; gerador/caderno.py): duas chaves OPCIONAIS no fim do payload, depois da
# MES_ANTERIOR. Nenhuma tela lê ainda (o front as ignora, como já ignora negHoje).
#   PRE_VENDA     volume faturado e clientes cobertos no ÚLTIMO DIA COM FATURAMENTO antes de hoje (decisão da
#                 Karen de 07/12/2026, como o caderno antigo do SAC: inclui sábado, domingo e feriado se houve
#                 nota), por rota x indicador. A data sai da fonte (PRE_VENDA_DIAS_ATRAS), nunca do relógio.
#   MES_ANT_CHEIO o mesmo do mês anterior INTEIRO (do dia 1 ao último dia), sem corte de data. Não é a MES_ANTERIOR
#                 (aquela vai só até o mesmo dia útil e não muda em nada).
# Volume: os 5 macros + Del Valle Frut (INDICADORES_VOLUME_TODOS). Cobertura: os 13 itens do ICS GC e dos Novos
# Negócios + as 3 chaves INC do Todos a Bordo (16 no total). As duas listas vão no payload (IND_VOL, IND_COB) como
# tabelas de índice, como SEGS e DIAS: só acrescentar no fim.
CHAVE_PRE_VENDA = "PRE_VENDA"
CHAVE_MES_ANT_CHEIO = "MES_ANT_CHEIO"
# Quantos dias para trás a busca do último dia com faturamento vai (caderno.DiaPreVenda). A janela é fechada no
# $filter de UMA consulta agregada só por DATA_MOVIMENTO (dois meses = duas consultas, na virada do mês), então o
# número é o teto da procura, não um nº de consultas. Sem nenhuma nota na janela a PRE_VENDA fica fora, com aviso:
# uma pré-venda de duas semanas atrás não é pré-venda.
PRE_VENDA_DIAS_ATRAS = 10

# Itens da planilha de segmentação (chave CADERNO_ITENS; gerador/caderno_itens.py; R-BO-08, R-BO-11, R-BO-12;
# PN-77). LISTA FECHADA desde 30/11/2026 (decisões da Karen).
#
# Até 27/11/2026 a lista era DESCOBERTA: o item só entrava quando UM ÚNICO agrupador da fonte continha o nome dele E
# o casamento era exato (a regra da seção E15a). Por isso ficaram fora itens cujo nome exato EXISTE na fonte, só com
# variantes ao lado (Powerade, Kapo, Monster, Sucos, Sprite...). A Karen mandou do SAC o nome exato de cada
# agrupador: a regra de descoberta SAIU e a lista passou a ser FECHADA, declarada só aqui, nesta tabela única.
#
# Casamento item -> agrupador: igualdade EXATA depois de `normalizar` (NUNCA "contém"; ver `item_caderno_volume` /
# `item_caderno_cobertura`). Agrupador da lista que não exista na fonte = o item fica `null` em todas as rotas, com
# aviso no log, e aparece na seção E15 do conferir_tendencia.py — NUNCA outro agrupador no lugar.
#
# A ORDEM é a do payload: IND_VOL, IND_COB e IND_FAT são tabelas de índice como SEGS e DIAS — **só acrescentar no
# FIM**. As 6 entradas de 27/11/2026 ficam nas posições de sempre, e é por isso que o B2B vem aqui ANTES de
# ARTD 3 SKUS e SKYY: ele é o índice 2 de IND_COB no payload publicado.
#
# `macro` = o macro de volume que CONTÉM o item. Recorte conferido produto a produto na seção E15c (30/11/2026: o
# conjunto de `CD_PRODUTO_Produto` do item é subconjunto do do macro no mês). **Cada item de volume é RECORTE de UM
# macro: NUNCA somar um item a um macro nem a outro item** (R-VOL-01/02). Só a validação usa o campo (Real do item
# <= Real do macro); `None` = o item não é recorte de macro nenhum e não há o que comparar.
# Achado da E15c de 30/11/2026: 'Del Valle Frut' (8 produtos) é subconjunto de 'Still' (82) — então o item
# DEL VALLE FRUT é recorte de VOL STILL, e não do extra VOL DEL VALLE FRUT, que no painel só existe na G2.
#
# Nomes da planilha de segmentação que são o MESMO item já listado (não criam entrada nova):
#   REFRI SABORES   -> SABORES TT ('Sabores Tt'), decisão da Karen de 30/11/2026
#   CERVEJA TOTAL   -> CERVEJAS, o agrupador 'Cervejas' que já é o macro VOL CERVEJAS e o item do ICS (R-BO-12 b)
#   EISENBAHN 600ML -> a chave INC EISENBAHN 600ML do Todos a Bordo ('Eisenbahn - 600ml')
# Com isso nenhum item da planilha fica sem agrupador.
#
# POWERADE, KAPO e ARTD KO também são itens de COBERTURA do painel (ICS GC / Novos Negócios), com o mesmo
# agrupador: aqui é a medida de VOLUME (FX_VOL_PADRAO_FAT / META_VOLUME), na tabela IND_VOL da CADERNO_ITENS, e a
# cobertura deles no painel não é tocada. Os nomes vivem em tabelas diferentes, então não há colisão.
#
#                  item                  medida  agrupador exato na fonte      macro que contém (volume)
ITENS_CADERNO: list[tuple[str, str, str | None, str | None]] = [
    # --- entregues em 27/11/2026 (posições de sempre) ---------------------------------------------------------
    ("SABORES TT",         "vol", "Sabores Tt",               "VOL REFRIGERANTES"),
    ("REFRI ZERO",         "vol", "Refri Zero",               "VOL REFRIGERANTES"),
    ("APERITIVO",          "vol", "Aperitivo",                "VOL DEST+ART+CND"),
    ("SPRITE INDIVIDUAL",  "cob", "Sprite Individual",        None),
    ("FINI",               "cob", "Fini",                     None),
    ("B2B",                "cob", None,                       None),   # índice 2 de IND_COB: não mover
    ("B2B",                "fat", None,                       None),
    # --- entram em 30/11/2026, no FIM de cada tabela (decisões da Karen) --------------------------------------
    ("REFRI SS",           "vol", "Refrigerantes Individual", "VOL REFRIGERANTES"),
    ("REFRI SABORES ZERO", "vol", "Refri Sabores Zero",       "VOL REFRIGERANTES"),
    ("REFRI RETORNAVEIS",  "vol", "Refrigerantes Retornavel", "VOL REFRIGERANTES"),
    ("SPRITE",             "vol", "Sprite",                   "VOL REFRIGERANTES"),
    ("SUCOS",              "vol", "Sucos",                    "VOL STILL"),
    ("POWERADE",           "vol", "Powerade",                 "VOL STILL"),
    ("KAPO",               "vol", "Kapo",                     "VOL STILL"),
    ("ARTD KO",            "vol", "Artd Ko",                  "VOL DEST+ART+CND"),
    ("MONSTER",            "vol", "Monster",                  "VOL STILL"),
    ("SOL",                "vol", "Sol Premiun",              "VOL CERVEJAS"),   # "Premiun" é a grafia da fonte
    ("EISENBAHN",          "vol", "Eisenbahn",                "VOL CERVEJAS"),   # volume total da marca
    ("EISENBAHN ESTILOS",  "vol", "Eisenbahn Est",            "VOL CERVEJAS"),
    ("DEL VALLE FRUT",     "vol", "Del Valle Frut",           "VOL STILL"),      # em TODAS as gerências (E15c)
    ("ARTD 3 SKUS",        "cob", "Artd 5 Skus",              None),   # a planilha diz 3 SKUs; o agrupador é este
    ("SKYY",               "cob", "Skyy",                     None),   # pilar do Campari Club
]
# B2B não é agrupador: sai de ColMeta.ORIGEM_PEDIDO eq 'B2B' (cobertura = clientes distintos que compraram pelo B2B no
# mês; faturamento = FX_VL_FATURAMENTO_REALIZADO), com meta por ROTA em META_B2B e META_B2B_FAT. Fica só na
# CADERNO_ITENS: a PRE_VENDA e a MES_ANT_CHEIO são indexadas por agrupador (decisão da Karen, 27/11/2026).
ITEM_CADERNO_B2B = "B2B"
VALOR_ORIGEM_B2B = "B2B"
MEDIDAS_CADERNO_ITENS = ("vol", "cob", "fat")


# ---------------------------------------------------------------------------------------------------------------
# Real e online de COBERTURA por OUTRA dimensão que a da meta, e com limiar de SKUs distintos. Tabela ÚNICA: o nome
# do item não aparece em `if` nenhum do gerador (REGRA DA KAREN, 15/12/2026).
#
# O caso que a criou: o item ARTD 3 SKUS (programa Novos Negócios, só nas rotas SEGMENTADAS da planilha). A META
# dele continua sendo a `META_COBERTURA` do agrupador 'Artd 5 Skus' (a entrada de ITENS_CADERNO acima, intocada;
# é o "Meta C Artd Ko 4 Skus" do SAC, conferida: 184 = 184 nas 19 rotas do export de 15/12/2026). O **Real** e o
# **online**, porém, contam o cliente que comprou no mês **3 ou mais `CD_PRODUTO_Produto` distintos** cujo
# AGRUPADOR DA CHAVE DE META é 'Artd Ko' — a dimensão do lado da meta (`ColMeta.META_AGRUPADOR`), não a
# `DS_AGRUPADOR_Agrupador_Prod` do produto.
#
# LIMIAR = 3 (correção pedida pelo Fernandes em 16/12/2026: "a regra é de 3 SKUs diferentes do ARTD, o cliente já
# conta como coberto", como diz o nome do item). Até então era 4, copiado da medida do SAC "Real C Artd Ko 4 Skus"
# (a medição abaixo, de 15/12/2026, é a que sustentava o 4 e fica no registro).
#
# Medido com dado real em 15/12/2026 (202612, dia útil 10 de 22), nas 19 rotas do export do SAC:
#   >= 1 SKU   216 clientes      >= 3 SKUs    91          SAC "Real C Artd Ko 4 Skus"   13
#   >= 2 SKUs  111 clientes      >= 4 SKUs    13  <-- bate célula a célula nas 19 rotas
# É ">= 4", não "= 4" (na rota 511 o SAC diz 4, com >= 4 = 4 e >= 5 = 2). Na BAND inteira: 3.333 clientes com
# >= 1 SKU e **32** com >= 4; nas 102 rotas em que o item tem linha de meta, 21.
#
# Achado do mesmo dia, que explica por que a troca de dimensão SOZINHA não resolveria: META/'Artd Ko',
# PRODUTO/'Artd 5 Skus' e PRODUTO/'Artd Ko' têm EXATAMENTE os mesmos 12 produtos, e a contagem de clientes com
# compra dá o mesmo 3.333 nas três — quem muda o número é o LIMIAR DE SKUs, não a coluna.
#
# `skus = 1` = qualquer compra (o comportamento de sempre): a entrada serve então só para trocar a dimensão.
class RealItemCaderno(NamedTuple):
    """Como contar o Real/online de um item de cobertura, quando não é "comprou o agrupador da meta"."""
    coluna: str       # dimensão do $filter (ColMeta.META_AGRUPADOR = o lado da chave de meta)
    agrupador: str    # valor EXATO nessa coluna
    skus: int         # nº mínimo de CD_PRODUTO_Produto distintos para o cliente contar (1 = qualquer compra)


REAL_ITEM_CADERNO: dict[str, RealItemCaderno] = {
    "ARTD 3 SKUS": RealItemCaderno(ColMeta.META_AGRUPADOR, "Artd Ko", 3),
}


def _itens_caderno(medida: str) -> list[str]:
    """Os itens de uma medida, na ordem da tabela (a ordem do payload)."""
    return [k for k, m, _, _ in ITENS_CADERNO if m == medida]


# tabelas de índice da chave CADERNO_ITENS (IND_VOL / IND_COB / IND_FAT do payload): só crescem no FIM
INDICADORES_CADERNO_ITENS_VOL = _itens_caderno("vol")
INDICADORES_CADERNO_ITENS_COB = _itens_caderno("cob")
INDICADORES_CADERNO_ITENS_FAT = _itens_caderno("fat")
# item -> agrupador exato, por medida (o B2B não entra: não é agrupador)
ITENS_CADERNO_VOL = {k: ag for k, m, ag, _ in ITENS_CADERNO if m == "vol" and ag}
ITENS_CADERNO_COB = {k: ag for k, m, ag, _ in ITENS_CADERNO if m == "cob" and ag}
# Macro que contém cada item de volume (seção E15c): só a validação usa (Real do item <= Real do macro)
MACRO_DO_ITEM_CADERNO = {k: macro for k, m, _, macro in ITENS_CADERNO if m == "vol" and macro}
LABELS_CADERNO_ITENS = {
    "SABORES TT": "Sabores TT", "REFRI ZERO": "Refri Zero", "APERITIVO": "Aperitivo",
    "SPRITE INDIVIDUAL": "Sprite Individual", "FINI": "Fini", "B2B": "B2B",
    "REFRI SS": "Refri SS", "REFRI SABORES ZERO": "Refri Sabores Zero",
    "REFRI RETORNAVEIS": "Refri Retornáveis", "SPRITE": "Sprite", "SUCOS": "Sucos", "POWERADE": "Powerade",
    "KAPO": "Kapo", "ARTD KO": "Artd Ko", "MONSTER": "Monster", "SOL": "Sol", "EISENBAHN": "Eisenbahn",
    "EISENBAHN ESTILOS": "Eisenbahn Estilos", "DEL VALLE FRUT": "Del Valle Frut",
    "ARTD 3 SKUS": "Artd 3 SKUs", "SKYY": "Skyy",
}
# Nomes da planilha que apontam para um item/agrupador que JÁ existe (só para a E15 relatar; nunca viram entrada)
EQUIVALENCIAS_CADERNO_ITENS = {
    "REFRI SABORES": "SABORES TT",             # mesmo item (decisão da Karen, 30/11/2026)
    "CERVEJA TOTAL": "CERVEJAS",               # macro VOL CERVEJAS / item CERVEJAS do ICS (R-BO-12 b)
    "EISENBAHN 600ML": "INC EISENBAHN 600ML",  # chave INC do Todos a Bordo
}
CHAVE_CADERNO_ITENS = "CADERNO_ITENS"
# limite de tempo das consultas dos itens (próprio, como o CADERNO_LIMITE_S): passou ou falhou, a chave fica fora e a
# rodada segue, sem mexer em nenhuma chave existente
CADERNO_ITENS_LIMITE_S = 90

# ---------------------------------------------------------------------------------------------------------------
# Online de hoje dos itens da planilha (chave `itensCaderno` do online.json; gerador/itens_online.py) e a compra
# do mês por cliente dos itens de cobertura (chave COBERTOS_CADERNO do payload). Etapa A da aba Prêmia Band
# (09/12/2026): os itens dela que NÃO são do painel só tinham Meta e Real por rota na CADERNO_ITENS, então a aba
# saiu sem caixa Online, sem oportunidades do dia e sem lista de clientes ("em construção (depende do gerador)").
#
# Os itens da Prêmia Band fora do painel (o KS TT já tem tudo, porque é item do ICS GC):
#     cobertura     SPRITE INDIVIDUAL, B2B (clientes)
#     faturamento   B2B (R$)
#     volume        POWERADE, SUCOS, ARTD KO, REFRI SS, REFRI SABORES ZERO
# A chave traz TODOS os itens da CADERNO_ITENS, não só esses 8: é a MESMA consulta (a lista de agrupadores entra
# num `or` do $filter), as MESMAS tabelas de índice (IND_VOL / IND_COB / IND_FAT, só crescem no fim) e a tela do
# Caderno de Vendas já precisa do resto. Nenhuma lista nova escrita à mão.
CHAVE_ITENS_ONLINE = "itensCaderno"
# limite de tempo das consultas do online dos itens (próprio, como o CADERNO_ITENS_LIMITE_S, mas menor: são
# consultas de UM dia e precisam caber também na rodada só-online, que roda a cada 10 min). Passou ou falhou: a
# chave fica fora do online.json, com aviso, e NENHUMA chave existente muda.
ITENS_ONLINE_LIMITE_S = 45
# Itens de cobertura da CADERNO_ITENS cuja compra do MÊS por cliente vai no payload (COBERTOS_CADERNO), para a
# lista "quem falta", as oportunidades do dia e a união Real ∪ online do "BATEU!" funcionarem como nas outras abas.
# Pedido da Karen (09/12/2026): só as duas coberturas da Prêmia Band que não são do painel. Os outros itens
# (FINI, ARTD 3 SKUS, SKYY) já vêm na mesma consulta do caderno_itens.py: acrescentar um é uma linha aqui, com o
# peso de mais um conjunto de PVs por rota.
ITENS_CADERNO_COBERTOS = [k for k in INDICADORES_CADERNO_ITENS_COB if k in ("SPRITE INDIVIDUAL", ITEM_CADERNO_B2B)]
CHAVE_COBERTOS_CADERNO = "COBERTOS_CADERNO"

# ---------------------------------------------------------------------------------------------------------------
# Volume por CLIENTE dos itens de volume da planilha, nas rotas SEGMENTADAS (chave VOLUME_CLIENTE_ITENS do
# payload e sub-chave `volumeCliente` do `itensCaderno` do online.json; gerador/volume_cliente_itens.py).
# Etapa A de 10/12/2026: nas gavetas dos cards de incentivo das rotas segmentadas, os itens de VOLUME precisam
# abrir com os CLIENTES (Meta, Real, Online e Dif), como a lista de clientes de volume dos macros. Hoje esses
# itens só têm número por ROTA (CADERNO_ITENS e itensCaderno.volume).
#
# Só nas rotas SEGMENTADAS (as duas variantes do campo acima): em 10/12/2026 são 19 rotas e 598 clientes, contra
# 231 rotas e ~29 mil clientes da base inteira. É esse recorte que mantém o peso pequeno (a carteira inteira dos
# itens de volume por cliente ficaria na casa de 1,5-2,5 MB no payload, que hoje tem 7,44 MB e atenção em 8 MB).
SEGMENTACOES_SEGMENTADAS = ("Segmentada Mini", "Segmentada Mod")
_INDICE_SEGMENTADAS = {normalizar(v) for v in SEGMENTACOES_SEGMENTADAS}
CHAVE_VOLUME_CLIENTE_ITENS = "VOLUME_CLIENTE_ITENS"
# limite de tempo das consultas por cliente dos itens (próprio, como o CADERNO_ITENS_LIMITE_S). Passou ou falhou:
# a chave fica fora do payload (e o `volumeCliente` fora do online.json), com aviso, e a rodada segue.
VOLUME_CLIENTE_ITENS_LIMITE_S = 90

# PRE_VENDA e MES_ANT_CHEIO: os itens com agrupador entram no FIM das duas tabelas de índice (o B2B não). As
# POSIÇÕES ANTIGAS NÃO MUDAM. Os agrupadores das consultas de hoje (AGRUPADORES_CADERNO_VOL/COB) continuam os de
# antes: os itens novos vão em consultas próprias (caderno_itens.py), para que nenhuma consulta existente mude.
INDICADORES_CADERNO_VOL_PAINEL = list(INDICADORES_VOLUME_TODOS)
INDICADORES_CADERNO_COB_PAINEL = INDICADORES_COBERTURA + INDICADORES_INCENTIVO
INDICADORES_CADERNO_VOL = INDICADORES_CADERNO_VOL_PAINEL + list(ITENS_CADERNO_VOL)
INDICADORES_CADERNO_COB = INDICADORES_CADERNO_COB_PAINEL + list(ITENS_CADERNO_COB)
# limite de tempo das quatro consultas novas (espelha MES_ANTERIOR_LIMITE_S; a cobertura do mês anterior inteiro é
# do tamanho da consulta de vendas do mês). Passou do limite ou falhou: as chaves ficam fora e a rodada segue.
CADERNO_LIMITE_S = 90

# Caderno do vendedor (chave CADERNO_CLIENTES; gerador/caderno_clientes.py; R-BO-09, R-BO-11; PN-78): uma linha
# por CLIENTE da agenda de hoje, com o que VENDER (itens de volume com meta do dia do cliente) e o que o cliente
# JÁ COMPROU no mês (o front deriva o POSITIVAR: itens do consultor na planilha - cobertos). Nenhuma tela lê
# ainda. As duas tabelas de índice são as do Caderno de hoje, sem lista nova escrita à mão:
#   IND_VOL  os 5 macros + o extra Del Valle Frut + os itens de volume da planilha (INDICADORES_CADERNO_VOL)
#   IND_COB  os 13 do ICS GC / Novos Negócios + as 3 chaves INC + os itens de cobertura da planilha + o B2B
#            no FIM (o B2B não é agrupador: vem de ColMeta.ORIGEM_PEDIDO, como na CADERNO_ITENS)
# São tabelas de índice como SEGS e DIAS: **só acrescentar no FIM**.
CHAVE_CADERNO_CLIENTES = "CADERNO_CLIENTES"
INDICADORES_CADERNO_CLIENTES_VOL = list(INDICADORES_CADERNO_VOL)
INDICADORES_CADERNO_CLIENTES_COB = list(INDICADORES_CADERNO_COB) + [ITEM_CADERNO_B2B]
# A MEDIDA DA META DO DIA DO CLIENTE, num lugar só. DECISÃO DA KAREN (01/12/2026): é a **META_RECUPERAVEL_ROTA com
# DATA_MOVIMENTO = hoje, por CD_CLIENTE x agrupador** — a MESMA medida da meta do dia da rota no painel
# (fontes.carregar_meta_dia), para a folha do vendedor e o card da rota falarem do mesmo número. A
# META_RECUP_ROTA_CONGELADA fica só como prova do mês fechado (ela é assinada e não bate com a meta do dia), e a
# META_NEG de hoje continua sendo só a base do negHoje, por ROTA.
#
# CUIDADO, medido na E16a em 01/12/2026: no grão do cliente esta medida aceita o groupby (devolve linha), mas veio
# ZERADA em 202610, 202611 e 202612 — por rota E por cliente —, que é o mesmo motivo de o painel estar em
# fechamento (o planejamento do mês novo não entrou). Enquanto ela estiver zerada, o VENDER sai `null` em todos os
# clientes, com aviso (nunca 0 fingindo "nada a vender"). O ACEITE da medida (decisão da Karen) é: Σ da medida por
# cliente, agrupada pela rota da META, = a meta do dia da rota do painel, com até 1 cx de diferença, em pelo menos
# 95% das rotas — e só dá para medir num DIA ÚTIL de dezembro, depois que o painel sair do fechamento (seção E16a).
MEDIDA_META_DIA_CLIENTE = ColMeta.META_RECUPERAVEL
# Só para a E16a relatar: a "congelada" é a prova do mês fechado, nunca a medida do VENDER.
COL_META_DIA_CONGELADA = "META_RECUP_ROTA_CONGELADA"
# "Digitalizado B2B" do cliente (ícone de celular da folha): atributo da BASE, não "comprou pelo B2B no mês".
# Valores vistos em 01/12/2026: só 'Sim' (19.298 linhas) e 'Não' (74.380); outro valor = sem informação (null).
COL_DIGITALIZADO_B2B = "FL_DIGITALIZADO_B2B"
# Nome do gerente comercial (cabeçalho da folha, chave GERENTE_NOMES). ÚNICA candidata do $metadata da base:
# DS_NOME_GC_ATUAL (DS_NOME_GC_ANTERIOR é o gerente ANTERIOR e DS_NOME_GC_ATUAL_Clien é a mesma coluna vista do
# lado do cliente na view de vendas). Conferido em 01/12/2026: UM nome por gerência nas 16 (PA/DI, GU/PO, IT/MO e
# UR/RI compartilham o gerente, como as gerências agrupadas do Datasphere). Mais de um nome numa gerência do
# painel = a chave não é criada (aviso no log).
CHAVE_GERENTE_NOMES = "GERENTE_NOMES"
COL_NOME_GERENTE = "DS_NOME_GC_ATUAL"
COLUNAS_NOME_GERENTE_CANDIDATAS = [COL_NOME_GERENTE, "DS_NOME_GC_ANTERIOR"]
# limite de tempo das consultas por cliente (próprio, como CADERNO_ITENS_LIMITE_S)
CADERNO_CLIENTES_LIMITE_S = 90
# caderno por dia de visita (caderno_dias.py, arquivos gc/dias_<GC>.json): o dia de visita do cliente no modelo de
# vendas (só no $filter; o mesmo DIA_VISITA da base, conferido em 18/12/2026) e o limite das consultas, que rodam
# DEPOIS de o payload estar gravado
COL_DIA_VISITA_VENDA = "DIA_VIS_Clien"
CADERNO_DIAS_LIMITE_S = 90

# Rotas Neutraliza e virtuais: listas POR ROTA (valem em qualquer gerência, inclusive na AT, e independem da
# supervisão). ÚNICA fonte: vão para o payload (NEUTRALIZA_ROTAS, VIRTUAIS_ROTAS) e o front lê de lá.
# Neutraliza: Meta e Real de Volume, ICS GC e Novos Negócios no total da gerência; na tela, uma linha "Neutraliza"
# por gerência (cascata e filtro de supervisão) com as rotas e os clientes dentro; fora do Resumo de Vendas, do
# "puxa a média" e da Venda Zero. A 551 não tem cliente corrente na base (só histórico na Ap/At): fica na lista
# para entrar como Neutraliza se voltar.
NEUTRALIZA_ROTAS = ["A41", "431", "251", "I31", "M31", "C31", "R31", "S31", "U31", "151", "O21", "551"]
# Virtuais: ocultas em todo o painel (cascata, listas, filtro, busca, Resumo); só no total da gerência
# (Volume, ICS GC, NN); fora da Venda Zero
VIRTUAIS_ROTAS = ["A42", "A43", "A44", "R32"]
# Clientes que estão hoje numa rota eventual (EV*): a rota fica fora do painel, mas o Real de volume deles entra no
# total da gerência, como no SAC (conferido em 20/10/2026, seção E7 do conferir_tendencia.py): uma rota oculta por
# gerência (rota_eventuais), na gerência comercial do cliente (ColMeta.GC_COMERCIAL), numa supervisão própria
# (sv_eventuais). Sem meta (as rotas EV não têm META_VOLUME nem META_NEG) e sem clientes; fora da Venda Zero e do
# online. A cobertura deles (ICS GC, Novos Negócios e Todos a Bordo) também entra no total da gerência, com meta 0
# (decisão de 26/10/2026). No payload vão em VIRTUAIS_ROTAS (ocultas como as virtuais) e em EVENTUAIS_ROTAS (nota
# própria).


def rota_eventual(rota: str) -> bool:
    """Rota eventual da base/vendas ('EV5', 'EVD'): fora do painel."""
    return bool(rota) and rota.upper().startswith(ROTAS_IGNORAR_PREFIXOS)


def rota_eventuais(gc: str) -> str:
    """Rota oculta com o Real dos clientes em rotas EV* da gerência ('AP' -> 'AP-EV'; nenhuma rota real tem '-')."""
    return f"{gc}-EV"


def sv_eventuais(gc: str) -> str:
    """Supervisão da rota oculta ('AP' -> 'SV.AP.EV'; fora do padrão SV.<sigla>.<n>, nunca aparece)."""
    return f"SV.{gc}.EV"
# Supervisões ocultas: fora do "puxa a média" e das listas de clientes (payload OCULTAS)
OCULTAS = ["SV.G3.3"]
# Gerências em que nenhuma supervisão é oculta (nem as de OCULTAS, nem "sem vendedor"); as listas por rota valem
GC_SEM_OCULTAS = ["AT"]

# Segmentos elegíveis ao KS TT (mesma regra do front: KSTT_SEG)
SEGMENTOS_KS_TT = {"LANCHONETE", "RESTAURANTE", "BOTECO", "PADARIAS"}

# ---------------------------------------------------------------------------
# Agrupador do Datasphere -> chave do painel (comparação sem acento/maiúsculas).
# Os valores exatos (como vêm da fonte) entram no $filter da consulta de vendas.
# Atenção: 'Cervejas' é ao mesmo tempo indicador de cobertura e grupo de volume, e
# 'Destilados' é outro agrupador (já contido em 'Dest+Art+Cnd'): não somar.
# ---------------------------------------------------------------------------
# Incentivo "Todos a Bordo 3.0": agrupadores exatos do Datasphere (venda e meta; seção E8 de 20/10/2026). O casamento
# é por igualdade depois de normalizar() (sem acento e caixa), nunca por pedaço: 'Heineken - 330ml', 'Heineken Zero',
# 'Heineken - 600ml Vr', 'Eisenbahn - 600ml Vr' e 'Cervejas 600ml Retornavel C/ Sol Ow' NÃO entram.
AGRUPADORES_INCENTIVO = {
    "INC HEINEKEN": "Heineken", "INC EISENBAHN 600ML": "Eisenbahn - 600ml", "INC HEINEKEN 600ML": "Heineken - 600ml",
}
AGRUPADORES_COBERTURA = {
    "CCTM 2L PET": "Cctm 2l Pet", "KS TT": "Ks Tt", "REFRI SABORES ZERO": "Refri Sabores Zero",
    "CERVEJAS 600ML RETORNAVEL": "Cervejas 600ml Retornavel", "CERVEJAS": "Cervejas", "EISENBAHN": "Eisenbahn",
    "KAPO": "Kapo", "POWERADE": "Powerade", "ARTD KO": "Artd Ko", "CAMPARI": "Campari", "DREHER": "Dreher",
    "PERFETTI TT": "Perfetti Tt", "APEROL": "Aperol",
    **AGRUPADORES_INCENTIVO,
}
AGRUPADORES_VOLUME = {
    "VOL REFRIGERANTES": "Refrigerantes", "VOL CERVEJAS": "Cervejas", "VOL STILL": "Still",
    "VOL AGUA MINERAL": "Agua Mineral", "VOL DEST+ART+CND": "Dest+Art+Cnd",
}
# os 17 agrupadores do painel (compras do mês, cobertura do ICS/NN, "qualquer compra hoje", virada do mês): sem os
# do incentivo, que não mudam a base, o "sem compra" nem os revertidos da Venda Zero
AGRUPADORES_ORIGEM = sorted({v for k, v in AGRUPADORES_COBERTURA.items() if k not in AGRUPADORES_INCENTIVO}
                            | set(AGRUPADORES_VOLUME.values()))
# volume extra (VOLUME_EXTRA). Agrupador oficial "Del Valle Frut" (conferido em 19/10/2026: META_VOLUME e META_NEG
# nas rotas da G2; "Dv Frut" traz os mesmos números, mas não é o oficial)
AGRUPADORES_VOLUME_EXTRA = {"VOL DEL VALLE FRUT": "Del Valle Frut"}
# consultas de volume (Vol Real, META_NEG, meta do dia, META_VOLUME): os 5 macros + os extras
AGRUPADORES_VOLUME_CONSULTA = list(AGRUPADORES_VOLUME.values()) + list(AGRUPADORES_VOLUME_EXTRA.values())

# Desempenho GDM (busca de cliente e ficha da rota): as geladeiras são as Total Ko (FILTRO_COMODATO) e o volume é SÓ o
# de Refrigerantes (pedido do Fernandes, 22/12/2026; antes somava também Água Mineral, Sucos, Ades e Powerade).
AGRUPADORES_GDM = ["Refrigerantes"]

# Consulta de vendas: os 17 agrupadores do painel + os extras de volume + os 3 do incentivo (cobertura do
# mês e online de hoje das chaves INC). Compras do mês, cobertura e "comprou qualquer coisa hoje" continuam só com
# os 17 (AGRUPADORES_ORIGEM).
AGRUPADORES_CONSULTA_VENDAS = sorted(set(AGRUPADORES_ORIGEM) | set(AGRUPADORES_VOLUME_EXTRA.values())
                                     | set(AGRUPADORES_GDM) | set(AGRUPADORES_INCENTIVO.values()))
# Consulta de metas (carregar_metas): os 17 + os extras de volume, como antes. Os 3 do incentivo vão numa consulta
# à parte, só com rota, agrupador e META_COBERTURA (AGRUPADORES_METAS_INCENTIVO): na mesma consulta, com META_VOLUME e
# META_NEG, o Datasphere devolve HTTP 500 depois de ~150 s (20/10/2026; a separada leva ~9 s, como na seção E8).
AGRUPADORES_CONSULTA_METAS = AGRUPADORES_ORIGEM + list(AGRUPADORES_VOLUME_EXTRA.values())
AGRUPADORES_METAS_INCENTIVO = list(AGRUPADORES_INCENTIVO.values())
# Vol Real: macros de volume + extras + GDM (o GDM usa o mesmo filtro de NF_STATUS)
AGRUPADORES_VOL_REAL = sorted(set(AGRUPADORES_VOLUME_CONSULTA) | set(AGRUPADORES_GDM))
# Caderno de Vendas: volume = os mesmos 6 agrupadores das consultas de volume (5 macros + Del Valle Frut);
# cobertura = os 16 itens de INDICADORES_CADERNO_COB, na mesma ordem
AGRUPADORES_CADERNO_VOL = list(AGRUPADORES_VOLUME_CONSULTA)
AGRUPADORES_CADERNO_COB = [AGRUPADORES_COBERTURA[k] for k in INDICADORES_CADERNO_COB_PAINEL]
# itens da planilha de segmentação (CADERNO_ITENS): agrupadores das consultas próprias, na ordem das tabelas de índice
AGRUPADORES_CADERNO_ITENS_VOL = list(ITENS_CADERNO_VOL.values())
AGRUPADORES_CADERNO_ITENS_COB = list(ITENS_CADERNO_COB.values())
AGRUPADORES_CADERNO_ITENS = {**ITENS_CADERNO_VOL, **ITENS_CADERNO_COB}
# Os agrupadores de cobertura das consultas de VENDA (Real do mês, online de hoje, pré-venda, mês anterior inteiro
# e cobertura por cliente do caderno do vendedor): os itens de REAL_ITEM_CADERNO saem daqui, porque o Real deles
# vem de uma consulta própria, por outra dimensão e com limiar de SKUs (gerador/real_itens.py). A lista das METAS
# (AGRUPADORES_CADERNO_ITENS_COB, acima) continua inteira: a meta de todos eles é a do agrupador da planilha.
AGRUPADORES_VENDA_CADERNO_ITENS_COB = [ag for k, ag in ITENS_CADERNO_COB.items() if k not in REAL_ITEM_CADERNO]
# caderno do vendedor (CADERNO_CLIENTES): os agrupadores das duas tabelas de índice dele, sem repetir
# ('Del Valle Frut' é ao mesmo tempo o extra do painel e o item da planilha). São consultas PRÓPRIAS: nenhuma
# consulta de hoje muda de $select ou $filter.
AGRUPADORES_CADERNO_CLIENTES_VOL = list(dict.fromkeys(AGRUPADORES_CADERNO_VOL + AGRUPADORES_CADERNO_ITENS_VOL))
AGRUPADORES_CADERNO_CLIENTES_COB = list(dict.fromkeys(AGRUPADORES_CADERNO_COB
                                                      + AGRUPADORES_VENDA_CADERNO_ITENS_COB))

APELIDOS_COBERTURA: dict[str, list[str]] = {k: [v] for k, v in AGRUPADORES_COBERTURA.items()}
APELIDOS_VOLUME: dict[str, list[str]] = {k: [v] for k, v in
                                         {**AGRUPADORES_VOLUME, **AGRUPADORES_VOLUME_EXTRA}.items()}


def _indice(apelidos: dict[str, list[str]]) -> dict[str, str]:
    return {normalizar(a): chave for chave, lista in apelidos.items() for a in lista}


INDICE_COBERTURA = _indice(APELIDOS_COBERTURA)
INDICE_VOLUME = _indice(APELIDOS_VOLUME)


def indicador_cobertura(agrupador: object) -> str | None:
    return INDICE_COBERTURA.get(normalizar(agrupador))


def indicador_volume(agrupador: object) -> str | None:
    """Chave de volume (os 5 macros ou um extra, ex.: 'VOL DEL VALLE FRUT')."""
    return INDICE_VOLUME.get(normalizar(agrupador))


# Itens da planilha (CADERNO_ITENS): índice PRÓPRIO, de propósito FORA de INDICE_VOLUME e INDICE_COBERTURA. Se
# entrassem lá, `indicador_volume` passaria a devolver 'SABORES TT' dentro de carregar_volume_real e o item viraria
# um nó de indicador no payload (inclusive na rota oculta das EV*, por volume_eventuais): nenhuma chave existente
# pode mudar nesta etapa.
_INDICE_ITENS_CADERNO_VOL = {normalizar(v): k for k, v in ITENS_CADERNO_VOL.items()}
_INDICE_ITENS_CADERNO_COB = {normalizar(v): k for k, v in ITENS_CADERNO_COB.items()}


def item_caderno_volume(agrupador: object) -> str | None:
    """Agrupador -> item de volume da planilha ('Sabores Tt' -> 'SABORES TT'); None fora deles."""
    return _INDICE_ITENS_CADERNO_VOL.get(normalizar(agrupador))


def item_caderno_cobertura(agrupador: object) -> str | None:
    """Agrupador -> item de cobertura da planilha ('Fini' -> 'FINI'); None fora deles."""
    return _INDICE_ITENS_CADERNO_COB.get(normalizar(agrupador))


def rota_segmentada(valor: object) -> bool:
    """O campo "Segmentação Atual" da rota é uma das variantes SEGMENTADAS ('Segmentada Mini' / 'Segmentada
    Mod')? Comparação por `normalizar`, como todo casamento de texto da fonte. 'Mista', 'Cokenet', 'Neutraliza',
    'Virtual', 'Eventual', vazio ou desconhecido = False."""
    return normalizar(valor) in _INDICE_SEGMENTADAS


def rotulo_item_caderno(k: str) -> str:
    """Rótulo curto do item para log, avisos e relatório (nunca vai para o payload)."""
    return LABELS_CADERNO_ITENS.get(k, k)


_INDICE_ORIGEM = {normalizar(a) for a in AGRUPADORES_ORIGEM}
_INDICE_GDM = {normalizar(a) for a in AGRUPADORES_GDM}


def agrupador_do_painel(agrupador: object) -> bool:
    """Um dos 17 agrupadores originais (compras do mês, cobertura, "qualquer compra hoje")."""
    return normalizar(agrupador) in _INDICE_ORIGEM


def agrupador_gdm(agrupador: object) -> bool:
    return normalizar(agrupador) in _INDICE_GDM


def volume_extra_da_gc(k: str, gc: str) -> bool:
    """O volume extra `k` existe na gerência `gc`? (os 5 macros existem em todas)."""
    return k not in VOLUME_EXTRA or gc in VOLUME_EXTRA[k]["gcs"]


# ---------------------------------------------------------------------------
# GC e supervisor: o painel usa códigos curtos ('G1', 'SV.G1.1').
# Fonte: 'Gc. G1', 'Sv. G1.1', 'Sv. G3. 1' (com espaço), 'Sv. It. 1'.
# ---------------------------------------------------------------------------
_SV = re.compile(r"^SV\.([A-Z0-9]+)\.(\d+)$")


def codigo_sv(valor: object) -> str:
    """'Sv. G3. 1' -> 'SV.G3.1'."""
    return normalizar(valor).replace(" ", "")


def sv_do_painel(sv: str) -> bool:
    return bool(_SV.match(sv)) and not sv.startswith(SV_IGNORAR_PREFIXOS)


def gc_do_sv(sv: str) -> str:
    """'SV.IT.1' -> 'IT' (separa IT e MO, que vêm juntas na gerência de origem)."""
    m = _SV.match(sv)
    return m.group(1) if m else ""


def codigo_gc(valor: object) -> str:
    """'Gc. G1' -> 'G1'; 'Gc. It_Mo' -> 'IT_MO'."""
    chave = normalizar(valor).replace(" ", "")
    return chave[3:] if chave.startswith("GC.") else chave


def rota_do_painel(rota: str) -> bool:
    return bool(rota) and not rota.upper().startswith(ROTAS_IGNORAR_PREFIXOS)


def status_nf_real(valor: object) -> bool:
    return normalizar(valor) in {normalizar(s) for s in STATUS_NF_REAL}


_ORIGEM_DA_SIGLA = {sigla: origem for origem, siglas in GC_SIGLAS_ORIGEM.items() for sigla in siglas}


def gc_origem(gc: str) -> str:
    """Sigla do painel -> gerência de origem: 'IT'/'MO' -> 'IT_MO', 'PA' -> 'PA_DI', 'G1' -> 'G1'."""
    return _ORIGEM_DA_SIGLA.get(gc, gc)


def sigla_esperada(gc_original: object, sigla: str) -> bool:
    """O prefixo do supervisor é uma das siglas da gerência de origem? ('Gc. Pa_Di', 'PA' -> True)."""
    return sigla in GC_SIGLAS_ORIGEM.get(codigo_gc(gc_original), [codigo_gc(gc_original)])


def eh_sim(valor: object) -> bool:
    return normalizar(valor) in VALORES_SIM


def eh_nao(valor: object) -> bool:
    """"Não" explícito; valor desconhecido NÃO é "não" (vira "sem informação")."""
    return normalizar(valor) in VALORES_NAO
