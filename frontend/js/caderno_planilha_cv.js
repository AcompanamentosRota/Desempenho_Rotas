/* Planilha de segmentação — CADERNO DO VENDEDOR (cargo CONSULTOR, R-BO-08/R-BO-09). Gerado da planilha da Karen
   (Segmentacao_e_Itens_atualizada_26-11.xlsx, abas Itens e Escopos) em 02/12/2026. NÃO editar à mão: regenerar.
   Complementa o caderno_planilha.js (GC e SV), que NÃO muda. Mesma forma de item: fonte 'ind' = indicador do painel
   (NUCLEO.agrega), 'itv'/'itc'/'itf' = CADERNO_ITENS (IND_VOL/IND_COB/IND_FAT); chave = a MESMA do caderno_planilha.js
   para o mesmo item (CERVEJA TOTAL -> CERVEJAS / VOL CERVEJAS; REFRI SABORES -> SABORES TT).
   escoposRota: segmento de cada rota (MISTA/SEGMENTADA; null = sem segmento na planilha) e se a rota tem página.
   Decisões aplicadas: VENDA ZERO (Reversão) fora (R-BO-12 f); Cokenet com página (KO 26/11; segmento null na
   planilha); Neutraliza e virtuais sem página; EISENBAHN 600ML (Todos a Bordo, MISTA) acrescentada como no PR #71
   (KO 30/11) — a mesma linha precisa entrar na planilha de origem. As 8 linhas de cargo TODOS ficam no
   caderno_planilha.js e valem também para o consultor.
   SUCOS (VOLUME, PREMIA BAND, MISTA) acrescentada À MÃO em 21/12/2026 (pedido do Fernandes: pilar da mista), no fim do bloco da
   Prêmia Band (a ordem da segmentada não muda); a mesma linha precisa entrar na planilha de origem. */
const CAD_PLANILHA_CV = Object.freeze({
 "versao": "Segmentacao_e_Itens_atualizada_26-11.xlsx (abas Itens e Escopos, cargo CONSULTOR), gerado em 02/12/2026",
 "escoposRota": {
  "111": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "112": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "113": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "114": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "115": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "116": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "117": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "121": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "122": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "123": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "124": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "125": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "126": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "127": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "131": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mini"
  },
  "132": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mod"
  },
  "133": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mod"
  },
  "151": {
   "segmento": null,
   "pagina": false,
   "tipo": "Neutraliza"
  },
  "211": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "212": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "213": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "214": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "215": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "216": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "217": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "221": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "222": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "223": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "224": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "225": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "226": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "227": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "231": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mod"
  },
  "232": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mod"
  },
  "233": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mod"
  },
  "234": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mod"
  },
  "251": {
   "segmento": null,
   "pagina": false,
   "tipo": "Neutraliza"
  },
  "311": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "312": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "313": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "314": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "315": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "316": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "317": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "321": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "322": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "323": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "324": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "325": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "331": {
   "segmento": null,
   "pagina": false,
   "tipo": "Virtual"
  },
  "411": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mini"
  },
  "421": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mod"
  },
  "431": {
   "segmento": null,
   "pagina": false,
   "tipo": "Neutraliza"
  },
  "511": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mini"
  },
  "512": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mini"
  },
  "513": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mini"
  },
  "514": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mini"
  },
  "515": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mini"
  },
  "521": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "522": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "523": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "524": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "525": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "526": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "527": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "528": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "531": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "532": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "533": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "534": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "535": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "536": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "537": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A11": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mod"
  },
  "A12": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mod"
  },
  "A13": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A14": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A15": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A16": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A21": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A22": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A23": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A24": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A25": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A26": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A27": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A31": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A32": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A33": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A34": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A35": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A36": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A37": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "A41": {
   "segmento": null,
   "pagina": false,
   "tipo": "Neutraliza"
  },
  "A42": {
   "segmento": null,
   "pagina": false,
   "tipo": "Virtual"
  },
  "A43": {
   "segmento": null,
   "pagina": false,
   "tipo": "Virtual"
  },
  "A44": {
   "segmento": null,
   "pagina": false,
   "tipo": "Virtual"
  },
  "C11": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C12": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C13": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C14": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C15": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C16": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C21": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C22": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C23": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C24": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C25": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C26": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C27": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "C28": {
   "segmento": null,
   "pagina": false,
   "tipo": "Virtual"
  },
  "C31": {
   "segmento": null,
   "pagina": false,
   "tipo": "Neutraliza"
  },
  "D11": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "D12": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "D13": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "D14": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "D15": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "G11": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mini"
  },
  "G12": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "G13": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "G14": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "G15": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "G16": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "G17": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "G21": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "G22": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "G23": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "G24": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "G25": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "G26": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "I11": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "I12": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "I13": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "I14": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "I15": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "I16": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "I19": {
   "segmento": null,
   "pagina": false,
   "tipo": "Virtual"
  },
  "I21": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "I22": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "I23": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "I24": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "I25": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "I31": {
   "segmento": null,
   "pagina": false,
   "tipo": "Neutraliza"
  },
  "M11": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "M12": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "M13": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "M14": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "M15": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "M21": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "M22": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "M23": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "M24": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "M25": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "M26": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "M31": {
   "segmento": null,
   "pagina": false,
   "tipo": "Neutraliza"
  },
  "O11": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "O12": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "O13": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "O14": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "O15": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "O16": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "O17": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "O18": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "O21": {
   "segmento": null,
   "pagina": false,
   "tipo": "Neutraliza"
  },
  "P11": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mini"
  },
  "P12": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P13": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P14": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P15": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P21": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P22": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P23": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P24": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P25": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P26": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P27": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P31": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P32": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P33": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P34": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P35": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P36": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "P41": {
   "segmento": null,
   "pagina": false,
   "tipo": "Virtual"
  },
  "P42": {
   "segmento": null,
   "pagina": false,
   "tipo": "Virtual"
  },
  "R11": {
   "segmento": "SEGMENTADA",
   "pagina": true,
   "tipo": "Segmentada Mod"
  },
  "R12": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "R13": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "R14": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "R15": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "R16": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "R21": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "R22": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "R23": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "R24": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "R25": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "R26": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "R31": {
   "segmento": null,
   "pagina": false,
   "tipo": "Neutraliza"
  },
  "R32": {
   "segmento": null,
   "pagina": false,
   "tipo": "Virtual"
  },
  "S11": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "S12": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "S13": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "S14": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "S15": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "S16": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "S21": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "S22": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "S23": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "S24": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "S25": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "S31": {
   "segmento": null,
   "pagina": false,
   "tipo": "Neutraliza"
  },
  "T07": {
   "segmento": null,
   "pagina": true,
   "tipo": "Cokenet"
  },
  "T17": {
   "segmento": null,
   "pagina": true,
   "tipo": "Cokenet"
  },
  "T24": {
   "segmento": null,
   "pagina": true,
   "tipo": "Cokenet"
  },
  "T29": {
   "segmento": null,
   "pagina": true,
   "tipo": "Cokenet"
  },
  "T30": {
   "segmento": null,
   "pagina": true,
   "tipo": "Cokenet"
  },
  "T31": {
   "segmento": null,
   "pagina": true,
   "tipo": "Cokenet"
  },
  "T35": {
   "segmento": null,
   "pagina": true,
   "tipo": "Cokenet"
  },
  "T37": {
   "segmento": null,
   "pagina": true,
   "tipo": "Cokenet"
  },
  "T39": {
   "segmento": null,
   "pagina": true,
   "tipo": "Cokenet"
  },
  "T40": {
   "segmento": null,
   "pagina": true,
   "tipo": "Cokenet"
  },
  "T59": {
   "segmento": null,
   "pagina": true,
   "tipo": "Cokenet"
  },
  "T61": {
   "segmento": null,
   "pagina": true,
   "tipo": "Cokenet"
  },
  "U11": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "U12": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "U13": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "U14": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "U15": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "U21": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "U22": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "U23": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "U24": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  },
  "U25": {
   "segmento": "MISTA",
   "pagina": true,
   "tipo": "Mista"
  }
 },
 "itens": [
  {
   "item": "CCTM 2L PET",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CCTM 2L PET",
   "programa": "PERFORMANCE",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "REFRI SS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI SS",
   "programa": "PERFORMANCE",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "B2B",
   "tipo": "COBERTURA",
   "fonte": "itc",
   "chave": "B2B",
   "programa": "PREMIA BAND",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "B2B",
   "tipo": "FATURAMENTO",
   "fonte": "itf",
   "chave": "B2B",
   "programa": "PREMIA BAND",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "SPRITE INDIVIDUAL",
   "tipo": "COBERTURA",
   "fonte": "itc",
   "chave": "SPRITE INDIVIDUAL",
   "programa": "PREMIA BAND",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "KS TT",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "KS TT",
   "programa": "PREMIA BAND",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "POWERADE",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "POWERADE",
   "programa": "PREMIA BAND",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "PREMIA BAND",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "ARTD KO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "ARTD KO",
   "programa": "PREMIA BAND",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "REFRI SS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI SS",
   "programa": "PREMIA BAND",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "REFRI SABORES ZERO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI SABORES ZERO",
   "programa": "PREMIA BAND",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "PREMIA BAND",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "PERFETTI TT",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "PERFETTI TT",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "DREHER",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "DREHER",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "CAMPARI",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CAMPARI",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "ARTD KO",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "ARTD KO",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "APEROL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "APEROL",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "FINI",
   "tipo": "COBERTURA",
   "fonte": "itc",
   "chave": "FINI",
   "programa": "PLUS",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "ARTD KO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "ARTD KO",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "CAMPARI",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CAMPARI",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "APEROL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "APEROL",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "DREHER",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "DREHER",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "ARTD 3 SKUS",
   "tipo": "COBERTURA",
   "fonte": "itc",
   "chave": "ARTD 3 SKUS",
   "programa": "NOVOS NEGÓCIOS",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "FINI",
   "tipo": "COBERTURA",
   "fonte": "itc",
   "chave": "FINI",
   "programa": "PLUS",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "CERVEJA TOTAL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CERVEJAS",
   "programa": "TODOS A BORDO",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "HEINEKEN",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "INC HEINEKEN",
   "programa": "TODOS A BORDO",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "HEINEKEN 600ML",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "INC HEINEKEN 600ML",
   "programa": "TODOS A BORDO",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "EISENBAHN",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "EISENBAHN",
   "programa": "TODOS A BORDO",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "CERVEJAS 600ML RETORNÁVEL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CERVEJAS 600ML RETORNAVEL",
   "programa": "TODOS A BORDO",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "CERVEJA TOTAL",
   "tipo": "VOLUME",
   "fonte": "ind",
   "chave": "VOL CERVEJAS",
   "programa": "TODOS A BORDO",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SOL",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SOL",
   "programa": "TODOS A BORDO",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "EISENBAHN",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "EISENBAHN",
   "programa": "TODOS A BORDO",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "EISENBANH ESTILOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "EISENBAHN ESTILOS",
   "programa": "TODOS A BORDO",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SABORES TT",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SABORES TT",
   "programa": "DESAFIO Q4",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "REFRI RETORNÁVEIS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI RETORNAVEIS",
   "programa": "DESAFIO Q4",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "DESAFIO Q4",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "POWERADE",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "POWERADE",
   "programa": "DESAFIO Q4",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "SABORES TT",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SABORES TT",
   "programa": "DESAFIO Q4",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "REFRI SS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI SS",
   "programa": "DESAFIO Q4",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "POWERADE",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "POWERADE",
   "programa": "DESAFIO Q4",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "DESAFIO Q4",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "CCTM 2L PET",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CCTM 2L PET",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "KS TT",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "KS TT",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "REFRI SABORES ZERO",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "REFRI SABORES ZERO",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "CERVEJAS 600ML RETORNÁVEL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CERVEJAS 600ML RETORNAVEL",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "CERVEJA TOTAL",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "CERVEJAS",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "EISENBAHN",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "EISENBAHN",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "KAPO",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "KAPO",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "POWERADE",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "POWERADE",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "ARTD KO",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "ARTD KO",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  },
  {
   "item": "REFRI ZERO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI ZERO",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "REFRI SABORES",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SABORES TT",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "REFRI SS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "REFRI SS",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SOL",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SOL",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "EISENBAHN",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "EISENBAHN",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "MONSTER",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "MONSTER",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "POWERADE",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "POWERADE",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "DV FRUT",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "DEL VALLE FRUT",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "ARTD KO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "ARTD KO",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SPRITE",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SPRITE",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "SUCOS",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "SUCOS",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "KAPO",
   "tipo": "VOLUME",
   "fonte": "itv",
   "chave": "KAPO",
   "programa": "ICS GC",
   "cargo": "CONSULTOR",
   "segmento": "SEGMENTADA"
  },
  {
   "item": "EISENBAHN 600ML",
   "tipo": "COBERTURA",
   "fonte": "ind",
   "chave": "INC EISENBAHN 600ML",
   "programa": "TODOS A BORDO",
   "cargo": "CONSULTOR",
   "segmento": "MISTA"
  }
 ]
});
