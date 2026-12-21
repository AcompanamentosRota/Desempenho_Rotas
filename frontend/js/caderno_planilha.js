/* Gerado da planilha de segmentação da Karen (R-BO-08). NÃO editar à mão: regenerar da planilha.
   escopos: segmento da unidade dona da folha (null = sem página / só Neutraliza).
   itens: uma linha por item x programa x cargo x segmento; fonte 'ind' = indicador do painel (NUCLEO.agrega),
   'itv'/'itc'/'itf' = CADERNO_ITENS (IND_VOL / IND_COB / IND_FAT) do payload.

   ATENÇÃO — DUAS LINHAS ACRESCENTADAS À MÃO em 30/11/2026, por decisão da Karen ("o item eisenbahn 600ml deve
   aparecer"): `EISENBAHN 600ML` -> chave `INC EISENBAHN 600ML`, COBERTURA, TODOS A BORDO, segmento MISTA, nos
   cargos GERENTE COMERCIAL e SUPERVISOR (espelhando como o `HEINEKEN 600ML` já estava). O arquivo gerado não as
   tinha: no bloco Todos a Bordo havia só uma linha `EISENBAHN` apontando para a chave `EISENBAHN`, que é a
   cobertura do ICS GC — então o Eisenbahn 600ml do Todos a Bordo não aparecia em folha nenhuma.
   **A MESMA LINHA PRECISA ENTRAR NA PLANILHA DE ORIGEM**, senão a próxima regeneração deste arquivo derruba o
   cartão de novo. (Dúvida em aberto para a Karen: a linha `EISENBAHN` do bloco Todos a Bordo deveria apontar para
   a chave do 600ml em vez da do ICS GC? Hoje ela faz o cartão EISENBAHN do ICS carregar os dois selos.)

   MAIS UMA LINHA ACRESCENTADA À MÃO em 21/12/2026, pedido do Fernandes ("no acompanhamento do Prêmia Band ajuste o
   volume de sucos para a SV/RT mista, pois é pilar deles"; "gerente também"): `SUCOS` -> chave `SUCOS`, VOLUME,
   PREMIA BAND, segmento MISTA, cargo SUPERVISOR (a mesma no caderno_planilha_cv.js, cargo CONSULTOR), no fim do bloco da
   Prêmia Band (depois do REFRI SABORES ZERO: a ordem dos cards da segmentada não muda). A aba Prêmia Band segue o segmento das rotas, então a gerência mista ganha o card também.
   **A MESMA LINHA PRECISA ENTRAR NA PLANILHA DE ORIGEM**, senão a próxima regeneração derruba o card. */
const CAD_PLANILHA = Object.freeze({
 "versao": "Segmentacao_e_Itens_atualizada_26-11.xlsx (aba Itens e Escopos), gerado em 30/11/2026",
 "ordemProgramas": [
  "FOCO",
  "ICS GC",
  "PERFORMANCE",
  "TODOS A BORDO",
  "NOVOS NEGÓCIOS",
  "PREMIA BAND",
  "PLUS",
  "DESAFIO Q4",
  "CAMPARI CLUB"
 ],
 "escopos": {
  "AN": "MISTA",
  "AP": "MISTA",
  "AT": "SEGMENTADA",
  "DI": "MISTA",
  "G1": "MISTA",
  "G2": "MISTA",
  "G3": "MISTA",
  "GU": "MISTA",
  "IT": "MISTA",
  "MO": "MISTA",
  "PA": "MISTA",
  "PO": "MISTA",
  "RI": "MISTA",
  "RV": "MISTA",
  "SL": "MISTA",
  "UR": "MISTA",
  "SV.AN.1": "SEGMENTADA",
  "SV.AN.2": "MISTA",
  "SV.AN.3": "MISTA",
  "SV.AN.4": null,
  "SV.AP.1": "SEGMENTADA",
  "SV.AP.2": "MISTA",
  "SV.AP.3": "MISTA",
  "SV.AT.1": "SEGMENTADA",
  "SV.AT.2": "SEGMENTADA",
  "SV.AT.3": null,
  "SV.DI.1": "MISTA",
  "SV.G1.1": "MISTA",
  "SV.G1.2": "MISTA",
  "SV.G1.3": "SEGMENTADA",
  "SV.G1.5": null,
  "SV.G2.1": "MISTA",
  "SV.G2.2": "MISTA",
  "SV.G2.3": "SEGMENTADA",
  "SV.G2.5": null,
  "SV.G3.1": "MISTA",
  "SV.G3.2": "MISTA",
  "SV.G3.3": null,
  "SV.GU.1": "MISTA",
  "SV.GU.2": "MISTA",
  "SV.IT.1": "MISTA",
  "SV.IT.2": "MISTA",
  "SV.IT.3": null,
  "SV.MO.1": "MISTA",
  "SV.MO.2": "MISTA",
  "SV.MO.3": null,
  "SV.PA.1": "MISTA",
  "SV.PA.2": "MISTA",
  "SV.PA.3": "MISTA",
  "SV.PA.4": null,
  "SV.PO.1": "MISTA",
  "SV.PO.2": null,
  "SV.RI.1": "MISTA",
  "SV.RI.2": "MISTA",
  "SV.RI.3": null,
  "SV.RV.1": "MISTA",
  "SV.RV.2": "MISTA",
  "SV.RV.3": null,
  "SV.SL.1": "MISTA",
  "SV.SL.2": "MISTA",
  "SV.SL.3": null,
  "SV.UR.1": "MISTA",
  "SV.UR.2": "MISTA"
 },
 "itens": [
  {
   "item": "CCTM 2L PET",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CCTM 2L PET",
   "programa": "PERFORMANCE",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "REFRI SS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI SS",
   "programa": "PERFORMANCE",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "CCTM 2L PET",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CCTM 2L PET",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "KS TT",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "KS TT",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "REFRI SABORES ZERO",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "REFRI SABORES ZERO",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "CERVEJAS 600ML RETORNÁVEL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CERVEJAS 600ML RETORNAVEL",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "CERVEJA TOTAL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CERVEJAS",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "EISENBAHN",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "EISENBAHN",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "KAPO",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "KAPO",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "POWERADE",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "POWERADE",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "ARTD KO",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "ARTD KO",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "REFRI ZERO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI ZERO",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "REFRI SABORES",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SABORES TT",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "REFRI SS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI SS",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SOL",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SOL",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "EISENBAHN",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "EISENBAHN",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "MONSTER",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "MONSTER",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "POWERADE",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "POWERADE",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "DV FRUT",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "DEL VALLE FRUT",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "ARTD KO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "ARTD KO",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SPRITE",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SPRITE",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "KAPO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "KAPO",
   "programa": "ICS GC",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "B2B",
   "tipo": "COBERTURA",
   "fonte": "itc",
   "chave": "B2B",
   "programa": "PREMIA BAND",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "B2B",
   "tipo": "FATURAMENTO",
   "fonte": "itf",
   "chave": "B2B",
   "programa": "PREMIA BAND",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "SPRITE INDIVIDUAL",
   "tipo": "COBERTURA",
   "fonte": "itc",
   "chave": "SPRITE INDIVIDUAL",
   "programa": "PREMIA BAND",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "KS TT",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "KS TT",
   "programa": "PREMIA BAND",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "POWERADE",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "POWERADE",
   "programa": "PREMIA BAND",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "PREMIA BAND",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "ARTD KO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "ARTD KO",
   "programa": "PREMIA BAND",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "REFRI SS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI SS",
   "programa": "PREMIA BAND",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "REFRI SABORES ZERO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI SABORES ZERO",
   "programa": "PREMIA BAND",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "PREMIA BAND",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "PERFETTI TT",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "PERFETTI TT",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "DREHER",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "DREHER",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "CAMPARI",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CAMPARI",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "ARTD KO",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "ARTD KO",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "APEROL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "APEROL",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "FINI",
   "tipo": "COBERTURA",
   "fonte": "itc",
   "chave": "FINI",
   "programa": "PLUS",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "ARTD KO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "ARTD KO",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "CAMPARI",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CAMPARI",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "APEROL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "APEROL",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "DREHER",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "DREHER",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "ARTD 3 SKUS",
   "tipo": "COBERTURA",
   "fonte": "itc",
   "chave": "ARTD 3 SKUS",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "CERVEJA TOTAL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CERVEJAS",
   "programa": "TODOS A BORDO",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "HEINEKEN",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "INC HEINEKEN",
   "programa": "TODOS A BORDO",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "HEINEKEN 600ML",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "INC HEINEKEN 600ML",
   "programa": "TODOS A BORDO",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "EISENBAHN 600ML",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "INC EISENBAHN 600ML",
   "programa": "TODOS A BORDO",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "EISENBAHN",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "EISENBAHN",
   "programa": "TODOS A BORDO",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "CERVEJAS 600ML RETORNÁVEL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CERVEJAS 600ML RETORNAVEL",
   "programa": "TODOS A BORDO",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "CERVEJA TOTAL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CERVEJAS",
   "programa": "TODOS A BORDO",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "HEINEKEN",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "INC HEINEKEN",
   "programa": "TODOS A BORDO",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "HEINEKEN 600ML",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "INC HEINEKEN 600ML",
   "programa": "TODOS A BORDO",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "EISENBAHN 600ML",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "INC EISENBAHN 600ML",
   "programa": "TODOS A BORDO",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "EISENBAHN",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "EISENBAHN",
   "programa": "TODOS A BORDO",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "CERVEJAS 600ML RETORNÁVEL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CERVEJAS 600ML RETORNAVEL",
   "programa": "TODOS A BORDO",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "CERVEJA TOTAL",
   "tipo": "VOLUME",
   "fonte": "ind",
   "chave": "VOL CERVEJAS",
   "programa": "TODOS A BORDO",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SOL",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SOL",
   "programa": "TODOS A BORDO",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "EISENBAHN",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "EISENBAHN",
   "programa": "TODOS A BORDO",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "EISENBANH ESTILOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "EISENBAHN ESTILOS",
   "programa": "TODOS A BORDO",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "CERVEJA TOTAL",
   "tipo": "VOLUME",
   "fonte": "ind",
   "chave": "VOL CERVEJAS",
   "programa": "TODOS A BORDO",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SOL",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SOL",
   "programa": "TODOS A BORDO",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "EISENBAHN",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "EISENBAHN",
   "programa": "TODOS A BORDO",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "EISENBANH ESTILOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "EISENBAHN ESTILOS",
   "programa": "TODOS A BORDO",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SABORES TT",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SABORES TT",
   "programa": "FOCO",
   "cargo": "TODOS",
   "segmento": "TODOS"
  },
  {
   "item": "REFRIGERANTES",
   "tipo": "VOLUME",
   "fonte": "ind",
   "chave": "VOL REFRIGERANTES",
   "programa": "FOCO",
   "cargo": "TODOS",
   "segmento": "TODOS"
  },
  {
   "item": "CERVEJAS",
   "tipo": "VOLUME",
   "fonte": "ind",
   "chave": "VOL CERVEJAS",
   "programa": "FOCO",
   "cargo": "TODOS",
   "segmento": "TODOS"
  },
  {
   "item": "STILL",
   "tipo": "VOLUME",
   "fonte": "ind",
   "chave": "VOL STILL",
   "programa": "FOCO",
   "cargo": "TODOS",
   "segmento": "TODOS"
  },
  {
   "item": "ÁGUA MINERAL",
   "tipo": "VOLUME",
   "fonte": "ind",
   "chave": "VOL AGUA MINERAL",
   "programa": "FOCO",
   "cargo": "TODOS",
   "segmento": "TODOS"
  },
  {
   "item": "DEST+ART+CND",
   "tipo": "VOLUME",
   "fonte": "ind",
   "chave": "VOL DEST+ART+CND",
   "programa": "FOCO",
   "cargo": "TODOS",
   "segmento": "TODOS"
  },
  {
   "item": "SABORES TT",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SABORES TT",
   "programa": "DESAFIO Q4",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "REFRI RETORNÁVEIS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI RETORNAVEIS",
   "programa": "DESAFIO Q4",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "DESAFIO Q4",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "POWERADE",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "POWERADE",
   "programa": "DESAFIO Q4",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "SABORES TT",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SABORES TT",
   "programa": "DESAFIO Q4",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "REFRI SS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI SS",
   "programa": "DESAFIO Q4",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "POWERADE",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "POWERADE",
   "programa": "DESAFIO Q4",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "DESAFIO Q4",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "APERITIVO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "APERITIVO",
   "programa": "CAMPARI CLUB",
   "cargo": "TODOS",
   "segmento": "TODOS"
  },
  {
   "item": "SKYY",
   "tipo": "COBERTURA",
   "fonte": "itc",
   "chave": "SKYY",
   "programa": "CAMPARI CLUB",
   "cargo": "TODOS",
   "segmento": "TODOS"
  },
  {
   "item": "CCTM 2L PET",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CCTM 2L PET",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "KS TT",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "KS TT",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "REFRI SABORES ZERO",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "REFRI SABORES ZERO",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "CERVEJAS 600ML RETORNÁVEL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CERVEJAS 600ML RETORNAVEL",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "CERVEJA TOTAL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CERVEJAS",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "EISENBAHN",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "EISENBAHN",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "KAPO",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "KAPO",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "POWERADE",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "POWERADE",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "ARTD KO",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "ARTD KO",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "MISTA"
  },
  {
   "item": "REFRI ZERO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI ZERO",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "REFRI SABORES",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SABORES TT",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "REFRI SS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI SS",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SOL",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SOL",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "EISENBAHN",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "EISENBAHN",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "MONSTER",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "MONSTER",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "POWERADE",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "POWERADE",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "DV FRUT",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "DEL VALLE FRUT",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "ARTD KO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "ARTD KO",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SPRITE",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SPRITE",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "KAPO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "KAPO",
   "programa": "ICS GC",
   "cargo": "SUPERVISOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "PERFETTI TT",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "PERFETTI TT",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "DREHER",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "DREHER",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "CAMPARI",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CAMPARI",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "ARTD KO",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "ARTD KO",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "APEROL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "APEROL",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "MISTA"
  },
  {
   "item": "ARTD KO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "ARTD KO",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "CAMPARI",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CAMPARI",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "APEROL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "APEROL",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "DREHER",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "DREHER",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "ARTD 3 SKUS",
   "tipo": "COBERTURA",
   "fonte": "itc",
   "chave": "ARTD 3 SKUS",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "GERENTE COMERCIAL",
   "segmento": "SEGMENTADA"
  }
 ]
});
