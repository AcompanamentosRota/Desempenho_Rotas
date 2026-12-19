/* =====================================================================
   CADERNO DE VENDAS (tela e PDF) — Frente 2. Aba nova DENTRO da página do Back Office (backoffice.js),
   ao lado da tabela da R-BO-03, que não é tocada.

   Relatório MATINAL, como o Painel de Ritmo (R-BO-06, R-RIT-01): SÓ dados do payload.json. Nada do online.json
   (ONLINE, puxaOnline) nem dos campos do payload que dependem da venda de hoje (REVERTIDO_HOJE, OPORTUNIDADE_HOJE,
   SEM_COMPRA_HOJE, revertidoHoje, oportunidadeHoje, semDadoHoje), nada de Date/relógio: a data vem do próprio payload.

   NENHUM NÚMERO NOVO: Meta, Real, Dif, %, Tendência/Ritmo e Meta do dia saem de NUCLEO.agrega (o mesmo dos cards) e
   de NUCLEO.metaDiaCobertura; "Pré-v." sai da chave PRE_VENDA do payload, somada
   pelo ÍNDICE DO NOME do indicador (IND_VOL / IND_COB são tabelas de índice que só crescem no fim).

   LAYOUT EM CARTÕES (R-BO-07, decisões da Karen de 26 e 27/11/2026): no lugar das tabelas por Grupo Produto, a
   folha A4 traz UM CARTÃO POR ITEM, dois por linha, até 16 por folha. Cada cartão tem o título (tag de segmento,
   nome, selos), a situação do TOTAL (ATRÁS / NO RITMO) com o % em destaque e a tabela Unid. · Meta · Real ·
   Dif · % · Tend./Ritmo · Pré-v. · Dia, com o TOTAL na PRIMEIRA linha. A coluna "Plan. Dia" saiu.
   Só a APRESENTAÇÃO mudou: toda célula é a mesma célula (mesmo valor, mesmo formato) do Caderno em tabelas.

   - montaCaderno(P, escopo): FUNÇÃO PURA (sem DOM, sem ONLINE, sem relógio) -> as folhas A4 do escopo (Volume e,
     depois, Cobertura; mais de uma folha por tipo quando os cartões não cabem numa só).
     escopo = {nivel:'gc', gc} (gerência aberta por supervisão) | {nivel:'sv', gc, sv} (supervisão aberta por rota).
   - cadernoCompleto(P, gc): TAMBÉM PURA -> o caderno inteiro da gerência, folha a folha (cada folha = uma página A4).
   - CAD: a tela (seletores próprios, desenho das folhas) e o PDF (botão "Caderno em PDF", palco fora da tela).

   Divergências de propósito em relação ao painel (decisões da Karen; ver CLAUDE.md):
   - a supervisão só de rotas Neutraliza entra como a linha "Neutraliza · <rotas>", SEMPRE a última (R-NEU-10), e
     NÃO tem folha própria: nem no seletor Supervisão, nem no PDF (R-BO-12, decisão da Karen de 27/11/2026);
   - a SV.G3.3 (oculta no painel, R-ESC-14) entra com o código real dela e TEM folha própria (ela não é Neutraliza);
   - fora das linhas fica só a supervisão das rotas ocultas das EV*, que continua DENTRO do TOTAL (R-ESC-11/12), por
     isso a soma das linhas pode ficar abaixo do TOTAL — o resíduo vai no rodapé da folha, com o texto da notaVirtuais.
   ===================================================================== */

/* ---------- parte pura ---------- */

/* Rótulo curto de cada cartão, pela CHAVE do indicador (fonte 'ind') ou do item (fonte 'itv'/'itc'/'itf'): tabela de
   constantes, num lugar só. Desde 30/11/2026 o SELO não vem mais daqui — ele é o(s) PROGRAMA(s) que a planilha de
   segmentação atribui ao cartão naquele escopo (CAD_PROGRAMAS, abaixo), que é a informação que o campo usa.
   Cinco chaves servem às DUAS fontes de propósito (REFRI SABORES ZERO, EISENBAHN, KAPO, POWERADE e ARTD KO são
   cobertura no painel e VOLUME na planilha, R-BO-08): o rótulo é o mesmo nas duas, então uma entrada basta. */
const CAD_ROTULOS = {
  // macros de volume do painel (fonte 'ind')
  'VOL REFRIGERANTES': 'REFRI', 'VOL CERVEJAS': 'CERV', 'VOL STILL': 'STILL', 'VOL AGUA MINERAL': 'AGUA',
  'VOL DEST+ART+CND': 'NOVOS NEGÓCIOS', 'VOL DEL VALLE FRUT': 'DV FRUT',
  // coberturas do painel (fonte 'ind')
  'CCTM 2L PET': 'CCTM 2L PET', 'KS TT': 'KS TT', 'REFRI SABORES ZERO': 'REF. SAB ZERO',
  'CERVEJAS 600ML RETORNAVEL': 'CERV 600', 'CERVEJAS': 'CERV', 'EISENBAHN': 'EISENBAHN', 'KAPO': 'KAPO',
  'POWERADE': 'POWERADE', 'ARTD KO': 'ARTD KO', 'CAMPARI': 'CAMPARI', 'DREHER': 'DREHER',
  'PERFETTI TT': 'PERFETTI TT', 'APEROL': 'APEROL', 'INC HEINEKEN': 'HEINEKEN',
  'INC EISENBAHN 600ML': 'EISENBAHN 600', 'INC HEINEKEN 600ML': 'HEINEKEN 600',
  // itens da planilha de segmentação (chave CADERNO_ITENS; fontes 'itv', 'itc' e 'itf')
  'SABORES TT': 'SABORES TT', 'REFRI ZERO': 'REFRI ZERO', 'APERITIVO': 'APERITIVO', 'REFRI SS': 'REFRI SS',
  'REFRI RETORNAVEIS': 'REFRI RETORN', 'SPRITE': 'SPRITE', 'SUCOS': 'SUCOS', 'MONSTER': 'MONSTER', 'SOL': 'SOL',
  'EISENBAHN ESTILOS': 'EISENBAHN EST', 'DEL VALLE FRUT': 'DV FRUT',
  'SPRITE INDIVIDUAL': 'SPRITE IND', 'FINI': 'FINI', 'ARTD 3 SKUS': 'ARTD 3 SKUS', 'SKYY': 'SKYY', 'B2B': 'B2B',
};
/* Rótulo curto de cada PROGRAMA de acompanhamento (o selo do cartão). Os nomes dos que já apareciam no cartão não
   mudam ('ICS GC', 'Novos Neg.', 'Todos a Bordo'); os novos vêm da decisão da Karen de 30/11/2026. A chave é a
   grafia que a planilha usa (CAD_PLANILHA.ordemProgramas). */
const CAD_PROGRAMAS = {
  'FOCO': 'Foco', 'ICS GC': 'ICS GC', 'PERFORMANCE': 'Performance', 'TODOS A BORDO': 'Todos a Bordo',
  'NOVOS NEGÓCIOS': 'Novos Neg.', 'PREMIA BAND': 'Prêmia Band', 'PLUS': 'Plus', 'DESAFIO Q4': 'Desafio Q4',
  'CAMPARI CLUB': 'Campari Club',
};
// campo de CADERNO_ITENS e tabela de índice de cada fonte da planilha ('ind' não está aqui: vem do NUCLEO.agrega)
const CAD_FONTES = {itv: {campo: 'v', tab: 'IND_VOL'}, itc: {campo: 'c', tab: 'IND_COB'},
                    itf: {campo: 'f', tab: 'IND_FAT'}};
// o que aparece no lugar do % quando o item não tem dado nenhum naquele escopo (payload antigo, item fora da
// tabela de índice, ou todas as rotas com null): nunca um número simulado
const CAD_SEM_DADO = 'sem dado';
/* Tag do SEGMENTO DE CLIENTE que o item atende (decisão da Karen, 27/11/2026). Só estes dois itens têm segmento
   próprio (R-COB-04, R-COB-11); todos os demais valem para todos os segmentos e ficam SEM tag. A legenda do rodapé
   sai desta mesma tabela — a informação mora num lugar só. */
const CAD_TAG_SEGMENTO = {
  'KS TT':                     {tag: 'FOCO', segmentos: 'Boteco, Padarias, Restaurante e Lanchonete (KS TT)'},
  'CERVEJAS 600ML RETORNAVEL': {tag: 'FOCO 600',
    segmentos: 'Bar/Boteco, Lanchonete, Restaurante, Adegas e Outros canais (Cerv. 600ml Ret.)'},
};
// itens de cobertura que NÃO entram no Caderno (R-ESC-08, R-BO-06): Imperdoáveis e Venda Zero
const CAD_FORA_COB = ['IMPERDOAVEIS', 'VENDAZERO'];
/* Linha de REVERSÃO (Venda Zero; KO, 15/12/2026): um cartão próprio no FIM da folha de Cobertura, sempre começando numa
   linha nova da grade (abaixo dos cartões de cobertura), com as colunas da Venda Zero: Meta (máximo de equipamentos com
   venda zero) · Real (equipamentos com venda zero) · Reverter (o gap do NUCLEO.agrega, o "reverter N" do Painel de
   Ritmo) · % (Real ÷ Meta). Nada de online (R-BO-06): os revertidos de hoje ficam fora. Sem Venda Zero no escopo
   (fechamento, só Neutraliza) = sem o cartão. Com `escopo.cartoes` (o caderno do VENDEDOR) o cartão só entra com
   `escopo.reversao` (15/12/2026: a linha de Reversão do placar da rota é a linha da rota NESTE cartão). */
const CAD_REV = 'VENDAZERO';
const CAD_REV_COLS = [['un', 'Unid.'], ['meta', 'Meta'], ['real', 'Real'], ['rev', 'Reverter'], ['pct', '%']];
/* Colunas da tabela do cartão (decisão da Karen, 27/11/2026). A "Plan. Dia" saiu; a "R. M.A" (real do mês anterior
   inteiro, chave MES_ANT_CHEIO) saiu em 09/12/2026 (KO). O 3º item é o rótulo na folha de cobertura, quando ele
   difere do da folha de volume (Tend. % -> Ritmo). */
const CAD_COLS = [
  ['un', 'Unid.'], ['meta', 'Meta'], ['real', 'Real'], ['dif', 'Dif'],
  ['pct', '%'], ['tend', 'Tend. %', 'Ritmo'], ['pv', 'Pré-v.'], ['dia', 'Meta dia'],
];
/* Geometria da folha A4 a 96 dpi e da grade de cartões. A grade é a faixa `1fr` da .cadFolha (o CSS divide a altura
   que sobra entre as linhas do grid), então aqui basta decidir QUANTAS linhas de cartões a folha tem.
   `altGrade` é a altura FIXA dessa faixa, a mesma do --cad-grade do app.css (a Parte AR trava os dois juntos): com
   ela, o nº de cartões por folha não depende de quantas linhas o rodapé ocupou naquele escopo. */
const CAD_PAG = {larg: 794, alt: 1123, colunas: 2, linhas: 8, gap: 7, altGrade: 920};
/* Altura de que um cartão PRECISA, em px: a moldura, o título e o cabeçalho das colunas (base) mais `n` linhas de
   tabela (o TOTAL e as unidades). As letras da folha são fixas (não entram na escala --fs-* nem no encaixa()),
   então isto é aritmética de constantes: nada é medido e nada encolhe — quem cede é o nº de linhas de cartões da
   folha (R-BO-07: nunca cortar linha, nunca esconder unidade, nunca letra abaixo de 5,5 px). Os dois números saem
   da medição com dado real (a Parte AR confere que o cartão desenhado nunca passa do planejado). */
const CAD_CARTAO = {base: 34, linha: 9.8};
const cadAlturaCartao = n => CAD_CARTAO.base + n * CAD_CARTAO.linha;
// altura que cada linha de cartões ganha numa grade de L linhas
const cadAlturaLinha = L => (CAD_PAG.altGrade - (L - 1) * CAD_PAG.gap) / L;
// quantas linhas de cartões cabem numa folha cujos cartões têm `n` linhas de tabela (no máximo CAD_PAG.linhas)
function cadLinhasGrade(n){
  const precisa = cadAlturaCartao(n);
  for(let L = CAD_PAG.linhas; L > 1; L--) if(cadAlturaLinha(L) >= precisa) return L;
  return 1;
}
const CAD_MESES = ['JANEIRO', 'FEVEREIRO', 'MARCO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO',
                   'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
// 'AAAA-MM-DD' -> 'dd/mm/aa' (vazio sem a data ou fora do formato)
const cadDataBR = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : ''; };
const cadSemAcento = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '');
/* Primeiro nome capitalizado do supervisor ou do consultor, a MESMA regra do ritmo.js (que não a exporta):
   "ROTA SEM VENDEDOR" em qualquer caixa, ou vazio, vira "Sem vendedor" (R-ESC-14). */
const cadPrimeiroNome = s => { const n = String(s == null ? '' : s).trim();
  return !n || /SEM\s+VENDEDOR/i.test(n) ? 'Sem vendedor' : NUCLEO.titulo(n.split(/\s+/)[0]); };

/* Rotas de uma supervisão no payload e "essa supervisão é só de rotas Neutraliza?" — a regra mora num lugar SÓ
   (R-BO-12), porque três pontos fazem a mesma pergunta: a linha "Neutraliza · <rotas>" do montaCaderno, o seletor
   #cadSv e o cadernoCompleto (o PDF). As virtuais não contam (elas nunca viram linha).
   Decisão da Karen (27/11/2026): a supervisão só de Neutraliza NÃO tem folha própria — ela aparece só na folha da
   gerência, como aquela linha, dentro do TOTAL (R-NEU-10). */
const cadRotasSv = (P, gc, sv) => Object.keys((((P && P.DATA) || {})[gc] || {})[sv] || {});
function cadSoNeutraliza(P, gc, sv){
  const neutras = new Set((P && P.NEUTRALIZA_ROTAS) || []);
  const rs = cadRotasSv(P, gc, sv).filter(r => !NUCLEO.ehVirtual(P, r));
  return rs.length > 0 && rs.every(r => neutras.has(r));
}
/* Supervisões com FOLHA PRÓPRIA no Caderno: as do payload, menos a das rotas ocultas das EV* e menos a que só tem
   rotas Neutraliza (R-BO-12), em ordem natural. É a lista do seletor #cadSv — nos níveis Supervisão e Vendedor — e a
   do PDF do caderno do vendedor por gerência: a regra mora aqui, uma vez só. */
function cadSvsComFolha(P, gc){
  const D = ((P && P.DATA) || {})[gc] || {}, evs = new Set((P && P.EVENTUAIS_ROTAS) || []);
  return Object.keys(D).filter(s => { const rs = Object.keys(D[s] || {});
    return rs.length && !rs.every(r => evs.has(r)) && !cadSoNeutraliza(P, gc, s); }).sort(NUCLEO.ordemNatural);
}

/* ---------- a planilha de segmentação decide QUAIS cartões a folha tem (R-BO-08, R-BO-12) ----------
   `CAD_PLANILHA` (frontend/js/caderno_planilha.js, gerado da planilha da Karen e congelado) traz, para cada
   unidade, o SEGMENTO da folha dela e, para cada item, em que programa / cargo / segmento ele entra. Até
   30/11/2026 a lista de cartões era fixa no código (os 5 macros + Del Valle Frut no Volume; os 13 do ICS GC / Novos
   Negócios + as 3 INC na Cobertura); agora ela sai da planilha, e com ela os itens novos da chave CADERNO_ITENS. */

/* Segmento da folha: o da unidade DONA dela (a gerência na folha da gerência, a supervisão na folha da supervisão —
   os dois níveis são independentes, R-BO-08).
   PREMISSA DECLARADA (decisão da Karen, 30/11/2026): supervisão que TEM folha mas está com segmento `null` na
   planilha usa o segmento da GERÊNCIA dela. Hoje isso vale para a SV.G3.3 e a SV.PA.4, que têm rotas sem página na
   planilha mas não são só de Neutraliza (essas continuam sem folha nenhuma, R-BO-12). Sem a planilha, null. */
function cadSegmento(gc, sv){
  const esc = (typeof CAD_PLANILHA !== 'undefined' && CAD_PLANILHA && CAD_PLANILHA.escopos) || {};
  return (sv ? esc[sv] : null) || esc[gc] || null;
}
/* Os cartões de uma folha, em ordem: {fonte, chave, tipo, progs} (um cartão por par fonte+chave, com TODOS os
   programas daquele escopo como selos — item em mais de um programa é UM cartão só, R-BO-07).
   Filtro: cargo (GERENTE COMERCIAL na folha da gerência, SUPERVISOR na da supervisão, `TODOS` nas duas) e segmento
   (o da folha ou `TODOS`). Ordem: pelo PRIMEIRO programa do cartão em `ordemProgramas`, empate pela ordem em que a
   linha aparece na planilha; os 5 macros de volume vêm sempre primeiro, na ordem do payload (R-VOL-04).
   `macros` = P.GROUPS.VOLUME (a ordem vem do payload, não daqui). Sem a planilha, devolve null. */
function cadCartoesPlanilha(gc, sv, macros){
  const PL = typeof CAD_PLANILHA !== 'undefined' ? CAD_PLANILHA : null;
  if(!PL || !Array.isArray(PL.itens) || !Array.isArray(PL.ordemProgramas)) return null;
  const cargo = sv ? 'SUPERVISOR' : 'GERENTE COMERCIAL', seg = cadSegmento(gc, sv);
  return cadCartoesDe(PL.itens, l => l.cargo === cargo || l.cargo === 'TODOS', seg, macros, PL.ordemProgramas,
    cadSegmento(gc));
}
/* Programas cujo segmento é SEMPRE o da GERÊNCIA, em qualquer folha (GC, SV e a rota do caderno do vendedor).
   Decisão da Karen (11/12/2026): "no ICS, os supervisores e as rotas são sempre iguais ao gerente" — a mesma regra
   dos cards do painel (R-ESC-15, PR #93). Os demais programas seguem o segmento da própria unidade (R-BO-08). */
const CAD_PROG_SEG_GC = Object.freeze(['ICS GC']);
/* O miolo da regra acima, num lugar só: as linhas da planilha que passam no filtro de CARGO (`cargoOk`) e no de
   SEGMENTO (o da folha ou `TODOS`) viram um cartão por par fonte+chave, na ordem dos programas, com os macros na
   frente. O Caderno do VENDEDOR (caderno_vendedor.js, R-BO-09) usa a MESMA função com as linhas do cargo CONSULTOR
   (caderno_planilha_cv.js) mais as de cargo TODOS: a ordem e a junção dos selos não são reescritas lá.
   `segGc` (opcional) = o segmento da GERÊNCIA, que vale para os programas de CAD_PROG_SEG_GC (o ICS GC). */
function cadCartoesDe(linhas, cargoOk, seg, macros, ordemProgramas, segGc){
  const ordem = p => { const i = ordemProgramas.indexOf(p); return i < 0 ? ordemProgramas.length : i; };
  // segmento que vale para a linha: o da GERÊNCIA nos programas de CAD_PROG_SEG_GC (sem ele, o da folha), o da
  // folha nos outros. Item que entra pelo ICS GC (segmento da GC) e por outro programa (o da unidade) continua UM
  // cartão, com os dois selos (R-INC-01); o tipo (folha de Volume ou de Cobertura) é o da 1ª linha que entrou.
  const segDa = l => CAD_PROG_SEG_GC.includes(l.programa) && segGc ? segGc : seg;
  const mapa = new Map();
  linhas.forEach((l, i) => {
    if(!cargoOk(l)) return;
    if(l.segmento !== segDa(l) && l.segmento !== 'TODOS') return;
    const id = l.fonte + '|' + l.chave;
    if(!mapa.has(id)) mapa.set(id, {fonte: l.fonte, chave: l.chave, tipo: l.tipo, i, progs: []});
    const c = mapa.get(id);
    if(!c.progs.includes(l.programa)) c.progs.push(l.programa);
  });
  const todos = [...mapa.values()];
  for(const c of todos) c.progs.sort((a, b) => ordem(a) - ordem(b));
  // macro de volume do painel: posição fixa na frente; o resto, pelo 1º programa e depois pela ordem da planilha
  // -1 (nunca `false`: `false >= 0` é true em JS e jogaria todo item da planilha para a frente da folha)
  const mac = c => c.fonte === 'ind' ? (macros || []).indexOf(c.chave) : -1;
  const peso = c => mac(c) >= 0 ? mac(c) : (macros || []).length + ordem(c.progs[0]);
  const ord = (a, b) => peso(a) - peso(b) || a.i - b.i;
  const dos = t => todos.filter(c => c.tipo === t).sort(ord);
  // folha de Volume = VOLUME e, no fim, FATURAMENTO (R-BO-12 g); folha de Cobertura = COBERTURA
  return {segmento: seg, vol: [...dos('VOLUME'), ...dos('FATURAMENTO')], cob: dos('COBERTURA')};
}

/* MES_LABEL ('Novembro/26') -> 'AAAAMM' do exercício. Vem do PAYLOAD, nunca do relógio; sem conseguir ler o rótulo,
   a data do último dia útil fechado (DATA_ONTEM) serve de reserva. */
function cadExercicio(P){
  const m = /^\s*([^/\s]+)\s*\/\s*(\d{2,4})\s*$/.exec((P && P.MES_LABEL) || '');
  if(m){
    const i = CAD_MESES.indexOf(cadSemAcento(m[1]).toUpperCase());
    if(i >= 0){ const a = m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
      return `${a}${String(i + 1).padStart(2, '0')}`; }
  }
  const d = /^(\d{4})-(\d{2})-\d{2}$/.exec((P && P.DATA_ONTEM) || '');
  return d ? d[1] + d[2] : '';
}

function montaCaderno(P, escopo){
  const N = NUCLEO, D = (P && P.DATA) || {}, e = escopo || {};
  const gc = e.gc || '', nivel = e.nivel === 'sv' ? 'sv' : 'gc', sv = e.sv || '';
  const T = P.TOTAL_DIAS_UTEIS, fech = !!P.FECHAMENTO;
  // índice rota -> nó (como o montaRitmo): tudo o que o Caderno lê do payload passa por aqui
  const idx = {};
  for(const g in D) for(const s in D[g]) for(const r in D[g][s]) idx[r] = D[g][s][r];
  const nodo = r => idx[r];

  /* ---- números ----
     Volume com UMA casa decimal e cobertura INTEIRA (decisão da Karen, 23/11/2026). TODA conta é feita com os valores
     CRUS e só o resultado é arredondado (R-QLD-15): a Dif é arredonda(real - meta), nunca arredonda(real) -
     arredonda(meta), que erra em 1. Math.round (.5 sobe), como o resto do painel. */
  const br = (n, casas) => n.toLocaleString('pt-BR', {minimumFractionDigits: casas, maximumFractionDigits: casas});
  const arred = (n, casas) => { const f = Math.pow(10, casas), r = Math.round((n || 0) * f) / f; return r === 0 ? 0 : r; };
  const num = (n, casas) => br(arred(n, casas), casas);
  // % com uma casa; Tend. % e Ritmo inteiros. Meta 0 ou ausente = "—" (nunca uma divisão por zero disfarçada)
  const pct = (cima, baixo, casas) => !baixo ? '—' : num(cima / baixo * 100, casas) + '%';

  /* ---- unidades (item 8 do pedido; rótulos da R-BO-07) ----
     Gerência aberta por supervisão: TODAS as supervisões da gerência presentes no payload, em ordem natural, com o
     código real e o PRIMEIRO NOME do supervisor — inclusive a oculta do painel (SV.G3.3). A supervisão cujas rotas
     são todas Neutraliza vira a linha "Neutraliza · <rotas>" e vai SEMPRE para o fim (decisão da Karen, 27/11/2026:
     muda só o rótulo e a posição; os números continuam os da supervisão). Fora fica só a supervisão das rotas
     ocultas das EV* (todas as rotas dela são eventuais), que não é uma supervisão de verdade e continua dentro do
     TOTAL. Supervisão aberta por rota: as rotas dela em ordem natural, sem as virtuais, com o nome do consultor. */
  const evs = new Set(P.EVENTUAIS_ROTAS || []);
  const svsGc = () => Object.keys(D[gc] || {});
  const rotasSv = s => Object.keys((D[gc] || {})[s] || {});
  const svEventual = s => { const rs = rotasSv(s); return rs.length > 0 && rs.every(r => evs.has(r)); };
  const svNeutraliza = s => cadSoNeutraliza(P, gc, s);        // a regra única, do topo do arquivo
  function unidadesDe(){
    if(nivel === 'sv') return rotasSv(sv).filter(r => !N.ehVirtual(P, r)).sort(N.ordemNatural)
      .map(r => ({cod: r, rotulo: `${r} · ${cadPrimeiroNome((nodo(r) || {}).consultor)}`, rotas: [r]}));
    const svs = svsGc().filter(s => rotasSv(s).length && !svEventual(s)).sort(N.ordemNatural);
    const linha = s => svNeutraliza(s)
      ? {cod: s, neutraliza: true, rotas: rotasSv(s),
         rotulo: 'Neutraliza · ' + rotasSv(s).filter(r => !N.ehVirtual(P, r)).sort(N.ordemNatural).join(', ')}
      : {cod: s, rotas: rotasSv(s), rotulo: `${s} · ${cadPrimeiroNome((P.NOME_SUPERVISOR || {})[s])}`};
    // as de Neutraliza por último, mantendo a ordem natural dentro de cada grupo
    return [...svs.filter(s => !svNeutraliza(s)), ...svs.filter(svNeutraliza)].map(linha);
  }
  const unidades = unidadesDe();
  const rotasEscopo = nivel === 'gc' ? svsGc().flatMap(rotasSv) : rotasSv(sv);
  // rotas do escopo que não viraram linha: a oculta das EV* (nível Gerência) ou as virtuais (nível Supervisão)
  const dentro = new Set(unidades.flatMap(u => u.rotas));
  const fora = rotasEscopo.filter(r => !dentro.has(r));
  const foraEv = fora.filter(r => evs.has(r));
  const foraVirt = fora.filter(r => !evs.has(r) && N.ehVirtual(P, r));

  /* Agregação de um conjunto de rotas: o mesmo agrega dos cards, UMA vez por conjunto (ele já devolve todos os
     indicadores de uma vez, e os conjuntos são sempre os mesmos — as linhas, o escopo e as rotas de fora). */
  const _ind = new Map();
  const indDe = rs => { let v = _ind.get(rs); if(!v){ v = N.agrega(P, rs, nodo).ind; _ind.set(rs, v); } return v; };
  const indEscopo = indDe(rotasEscopo);

  /* ---- a chave da pré-venda (Pré-v.) ----
     O índice vem do NOME do indicador na tabela de índice da própria chave (IND_VOL / IND_COB), nunca de uma posição
     fixa: são tabelas que só crescem no fim. Indicador fora da tabela, chave ausente (payload antigo, fechamento sem
     DATA_ONTEM, consulta que falhou) ou todas as rotas com null = célula vazia, sem erro. `null` numa rota é "a rota
     não tem o indicador": não soma e não vira 0. */
  function somaChave(chave, campo, k, rotas){
    const C = P[chave];
    if(!C || !C.ROTAS) return null;
    const tab = C[campo === 'v' ? 'IND_VOL' : 'IND_COB'];
    if(!Array.isArray(tab)) return null;
    const i = tab.indexOf(k);
    if(i < 0) return null;
    let s = 0, n = 0;
    for(const r of rotas){
      const x = (C.ROTAS[r] || {})[campo];
      const v = Array.isArray(x) ? x[i] : undefined;
      if(v == null) continue;
      s += v; n++;
    }
    return n ? s : null;
  }

  // Ritmo da cobertura, dos valores CRUS (nunca do % já arredondado): % da meta ÷ ritmo esperado do dia
  const ritmoCru = b => (!b.meta || !P.PACE_ONTEM_PCT) ? null : b.real / b.meta / (P.PACE_ONTEM_PCT / 100) * 100;
  /* Situação da linha: ATRÁS (true) quando a Tend. % (volume) ou o Ritmo (cobertura) ficam abaixo de 100, pelos
     valores CRUS (decisão da Karen, 27/11/2026). `null` = sem situação (sem meta, indicador indisponível, ou
     fechamento, que não tem tendência nem ritmo, R-MES-08): aí o cartão não mostra caixa de situação. */
  function atrasDe(tipo, b){
    if(fech || !b || b.unavailable || !b.meta) return null;
    if(tipo === 'vol') return b.tendencia == null ? null : b.tendencia / b.meta * 100 < 100;
    const r = ritmoCru(b);
    return r == null ? null : r < 100;
  }

  /* ---- o bloco de um ITEM da planilha (chave CADERNO_ITENS) ----
     Soma as rotas da linha, ignorando `null` (a rota não tem o item: não soma e NÃO vira 0). O índice sai do NOME
     na tabela de índice da própria chave (IND_VOL / IND_COB / IND_FAT), nunca de uma posição fixa: são tabelas que
     só crescem no fim. Devolve `null` quando não há dado nenhum (payload antigo, item fora da tabela, ou todas as
     rotas com null) — aí o cartão sai com as células vazias e "sem dado" no lugar do %.
     Volume: [meta, real, negRestante, metaDia, tendencia]; cobertura e faturamento: [meta, real]. A forma do bloco é
     a do NUCLEO.agrega (meta, real, pctTendencia, tendencia, metaDia, gap), para as células e a situação serem
     calculadas pelo MESMO caminho dos indicadores do painel — nenhuma fórmula nova. */
  function blocoItem(fonte, chave, rotas){
    const f = CAD_FONTES[fonte], C = P.CADERNO_ITENS;
    if(!f || !C || !C.ROTAS) return null;
    const tab = C[f.tab];
    if(!Array.isArray(tab)) return null;
    const i = tab.indexOf(chave);
    if(i < 0) return null;
    const vol = fonte === 'itv';
    let meta = 0, real = 0, dia = 0, tend = 0, n = 0, temDia = false, temTend = false;
    for(const r of rotas){
      const x = (C.ROTAS[r] || {})[f.campo];
      const par = Array.isArray(x) ? x[i] : undefined;
      if(par == null) continue;
      n++;
      meta += par[0] || 0;
      real += par[1] || 0;
      if(vol){
        if(par[3] != null){ dia += par[3]; temDia = true; }
        if(par[4] != null){ tend += par[4]; temTend = true; }
      }
    }
    if(!n) return null;
    const b = {meta, real, unavailable: false};
    if(vol){
      // Tend. % do agregado = Σtendência ÷ Σmeta, como o agrega faz com os macros (nunca a média dos %)
      b.tendencia = temTend ? tend : null;
      b.pctTendencia = (temTend && meta) ? Math.round(tend / meta * 100) : null;
      b.metaDia = temDia ? dia : null;
    } else {
      /* gap da cobertura: a MESMA conta do NUCLEO.agrega (teto(Meta x dia de hoje / dias úteis) - Real, nunca
         negativo), para a `metaDiaCobertura` devolver aqui o que devolve num indicador do painel. Nenhum item da
         planilha é invertido (INVERTIDOS = VENDAZERO), então vale só este ramo. */
      b.gap = Math.max(0, Math.ceil(meta * P.DIA_HOJE / T) - real);
    }
    return b;
  }

  /* ---- células de uma linha ----
     `cart` = {fonte, chave, tipo} do cartão. O bloco vem do NUCLEO.agrega (fonte 'ind', os indicadores do painel) ou
     da chave CADERNO_ITENS (fontes 'itv'/'itc'/'itf', os itens da planilha) — daí para baixo a conta é a mesma.
     Indicador indisponível em todas as rotas = linha "sem meta"; item sem dado nenhum = linha "sem dado" (nos dois
     casos as cinco células Meta…Tend. viram uma só; a Pré-v., que vem da chave do último dia com faturamento,
     continua com o número que tinha). */
  function celulas(cart, rotas){
    const k = cart.chave, item = cart.fonte !== 'ind';
    const vol = cart.tipo === 'VOLUME';                    // só o volume tem tendência e meta do dia própria
    const fat = cart.tipo === 'FATURAMENTO';               // R$ inteiro; o ritmo é o da cobertura (premissa)
    const conta = vol ? 'vol' : 'cob', casas = vol ? 1 : 0;
    // a chave da pré-venda é indexada por VOLUME/COBERTURA; o B2B não está nela
    const campo = fat ? null : (vol ? 'v' : 'c');
    const b = item ? blocoItem(cart.fonte, k, rotas) : indDe(rotas)[k];
    const pv = campo && somaChave('PRE_VENDA', campo, k, rotas);
    const dinheiro = n => 'R$ ' + br(arred(n, 0), 0);
    const nm = n => fat ? dinheiro(n) : num(n, casas);
    const cel = (txt, cls) => ({txt, cls: cls || ''});
    const vazio = cel('');
    const foraPv = (pv == null ? '' : num(pv, casas));     // a Pré-v. nunca é do faturamento
    if(!b || b.unavailable)
      return {semMeta: true, semDado: !!item, atras: null, pct: item ? CAD_SEM_DADO : '—',
        cels: [vazio, vazio, vazio, vazio, vazio, cel(foraPv), vazio]};
    const dif = arred(b.real - b.meta, casas);                 // arredondado SÓ no fim (R-QLD-15)
    const md = fat ? null : (vol ? b.metaDia : (fech ? null : N.metaDiaCobertura(b, T)));
    // Tend. % (volume) e Ritmo (cobertura e faturamento): no fechamento não há tendência nem meta do dia (R-MES-08)
    const tend = fech || b.pctTendencia == null ? '—' : b.pctTendencia + '%';
    const r = ritmoCru(b);
    const ritmo = fech || r == null ? '—' : num(r, 0) + '%';
    const pc = pct(b.real, b.meta, 1);
    return {semMeta: false, semDado: false, atras: atrasDe(conta, b), pct: pc, cels: [
      cel(nm(b.meta)),
      cel(nm(b.real)),
      cel(fat ? dinheiro(dif) : br(dif, casas), dif < 0 ? 'neg' : ''),
      cel(pc),
      cel(vol ? tend : ritmo),
      cel(foraPv),
      cel(md == null ? (fat ? '' : '—') : num(md, casas)),
    ]};
  }

  /* ---- itens (um cartão cada) ----
     Quem decide é a PLANILHA DE SEGMENTAÇÃO (R-BO-08): `cadCartoesPlanilha` devolve, para o escopo desta folha, um
     cartão por par fonte+chave, com os programas como selos e na ordem dos programas. Sem o arquivo da planilha
     (`CAD_PLANILHA` ausente), o Caderno volta à lista fixa de antes de 30/11/2026 — a folha continua saindo, com os
     cartões do painel, em vez de a página ficar em branco. */
  const G = (P.GROUPS) || {};
  const incentivo = CONFIG.INCENTIVO_ATIVO !== false && !!G.INCENTIVO;
  /* `escopo.cartoes` (opcional, {segmento, vol, cob} na forma do cadCartoesPlanilha) troca a lista da planilha por
     outra: é como o Caderno do VENDEDOR pede a folha da supervisão com os itens do CONSULTOR, para ler a linha da
     rota de cada cartão por ESTA função (R-BO-09: nenhuma conta nova). Sem ele, nada muda. Com ele, o cartão de
     Reversão só entra com `escopo.reversao` (o placar do vendedor pede). */
  const daPlanilha = e.cartoes || cadCartoesPlanilha(gc, nivel === 'sv' ? sv : '', G.VOLUME || []);
  function itensFixos(tipo){
    if(tipo === 'vol') return [...(G.VOLUME || []),
      ...Object.keys(P.VOLUME_EXTRA || {}).filter(k => indEscopo[k] && !indEscopo[k].unavailable)]
      .map(k => ({fonte: 'ind', chave: k, tipo: 'VOLUME', progs: []}));
    const cob = [...(G.ICS_GC || []), ...(G.NOVOS_NEG || []), ...(incentivo ? G.INCENTIVO : [])];
    return [...new Set(cob)].filter(k => !CAD_FORA_COB.includes(k))
      .map(k => ({fonte: 'ind', chave: k, tipo: 'COBERTURA', progs: []}));
  }
  const itens = tipo => daPlanilha ? daPlanilha[tipo] : itensFixos(tipo);
  /* Um cartão: o título (tag de segmento, nome, selos), a situação do TOTAL e a tabela, com o TOTAL na PRIMEIRA
     linha e as unidades (a de Neutraliza por último) depois. */
  function cartao(cart){
    const k = cart.chave;
    const rot = CAD_ROTULOS[k] || k;
    const selo = cart.progs.map(p => CAD_PROGRAMAS[p] || p).join(' · ');
    const seg = CAD_TAG_SEGMENTO[k] || null;
    const tot = celulas(cart, rotasEscopo);
    const linhas = [{cod: 'TOTAL', rotulo: 'TOTAL', tot: true, ...tot},
      ...unidades.map(u => ({cod: u.cod, rotulo: u.rotulo, tot: false, neutraliza: !!u.neutraliza,
        ...celulas(cart, u.rotas)}))];
    return {k, fonte: cart.fonte, rotulo: rot, selo, programas: cart.progs, tag: seg ? seg.tag : '', pct: tot.pct,
      situacao: tot.atras == null ? '' : tot.atras ? 'atras' : 'ritmo', linhas};
  }
  /* ---- o cartão de Reversão (Venda Zero), no fim da folha de Cobertura ---- */
  function celulasRev(rotas){
    const b = indDe(rotas)[CAD_REV];
    if(!b || b.unavailable) return {semMeta: true, semDado: false, atras: null, pct: '—', cels: []};
    const pc = pct(b.real, b.meta, 1);
    return {semMeta: false, semDado: false, atras: b.gap > 0, pct: pc, cels: [
      {txt: num(b.meta, 0), cls: ''}, {txt: num(b.real, 0), cls: ''},
      {txt: num(b.gap, 0), cls: b.gap > 0 ? 'neg' : ''}, {txt: pc, cls: ''}]};
  }
  function cartaoRev(){
    const b = indEscopo[CAD_REV];
    if((e.cartoes && !e.reversao) || fech || !b || b.unavailable) return null;
    const tot = celulasRev(rotasEscopo);
    const linhas = [{cod: 'TOTAL', rotulo: 'TOTAL', tot: true, rev: true, ...tot},
      ...unidades.map(u => ({cod: u.cod, rotulo: u.rotulo, tot: false, rev: true, neutraliza: !!u.neutraliza,
        ...celulasRev(u.rotas)}))];
    const c = {k: CAD_REV, fonte: 'ind', rotulo: 'VENDA ZERO', selo: 'Reversão', programas: [], tag: '', pct: tot.pct,
      rev: true, situacao: tot.atras ? 'atras' : 'ritmo', linhas};
    c.colunas = CAD_REV_COLS.map(([chave, rotulo], i) => {
      let ch = rotulo.length * CH_CAB;
      for(const l of linhas){ if(chave !== 'un' && l.semMeta) continue;
        ch = Math.max(ch, (chave === 'un' ? l.rotulo : ((l.cels[i - 1] || {}).txt || '')).length * CH_CEL); }
      return {chave, rotulo, peso: ch + FOLGA};
    });
    return c;
  }
  /* ---- larguras das colunas ----
     `table-layout:fixed` com as larguras em %, calculadas pelo MAIOR texto da folha em cada coluna (a Unid. alarga
     com o rótulo, as de número com o maior número): nada é cortado e nada vira reticências. São larguras RELATIVAS,
     então o que importa é a proporção — o cartão tem sempre a mesma largura. */
  const CH_CEL = 1, CH_CAB = 1.1;    // peso de um caractere do corpo e de um do cabeçalho (maiúsculas, mais largas)
  const FOLGA = 2;                   // o padding da célula, em "caracteres"
  function colunas(tipo, cartoes){
    const vol = tipo === 'vol';
    return CAD_COLS.map(([chave, rotVol, rotCob], i) => {
      const rotulo = (!vol && rotCob) ? rotCob : rotVol;
      let ch = rotulo.length * CH_CAB;
      for(const c of cartoes) for(const l of c.linhas){
        // a linha "sem meta" ocupa cinco colunas de uma vez: ela não manda na largura de nenhuma
        if(chave !== 'un' && l.semMeta) continue;
        const txt = chave === 'un' ? l.rotulo : ((l.cels[i - 1] || {}).txt || '');
        ch = Math.max(ch, txt.length * CH_CEL);
      }
      return {chave, rotulo, peso: ch + FOLGA};
    });
  }

  /* ---- rodapé: o resíduo das rotas que não viraram linha ----
     O MESMO texto da notaVirtuais do painel, por indicador (é por indicador que o resíduo existe), com o rótulo curto
     na frente para o valor ser atribuível. Sem resíduo, sem nota. */
  function notas(tipo, carts){
    const out = [];
    for(const cart of carts){
      const k = cart.chave, rot = CAD_ROTULOS[k] || k;
      // o faturamento é em R$: o resíduo dele sai no mesmo formato do cartão
      const fat = cart.tipo === 'FATURAMENTO', casas = cart.tipo === 'VOLUME' ? 1 : 0;
      const val = n => fat ? 'R$ ' + br(arred(n, 0), 0) : num(n, casas);
      const nota = (rs, texto) => {
        if(!rs.length) return;
        // o resíduo de um item da planilha vem da própria chave CADERNO_ITENS, pelo mesmo caminho do cartão
        const b = cart.fonte === 'ind' ? indDe(rs)[k] : blocoItem(cart.fonte, k, rs);
        if(!b || b.unavailable) return;
        out.push(`${rot} · ${texto(b)}`);
      };
      nota(foraVirt, b => `Inclui rotas virtuais: Meta ${val(b.meta)} · Real ${val(b.real)}`);
      nota(foraEv, b => `Inclui clientes de rotas eventuais (EV*): Real ${val(b.real)}`);
    }
    return out;
  }

  /* ---- cabeçalho da folha ---- */
  const exercicio = cadExercicio(P);
  const pvData = cadDataBR(((P.PRE_VENDA) || {}).DATA);
  const rotuloEscopo = nivel === 'sv' ? `${sv} · ${cadPrimeiroNome((P.NOME_SUPERVISOR || {})[sv])}` : 'GC. ' + gc;
  function cabecalho(tipo){
    const apoio = [`Dias úteis: ${T}`];
    if(fech) apoio.push(`Fechamento ${P.MES_LABEL || ''}`);
    else apoio.push(`Corridos: ${P.DIA_ONTEM}`, `Restantes: ${T - P.DIA_ONTEM}`);
    apoio.push(`Pré-venda: ${pvData || '—'}`);
    // dia de visita escolhido: a data da "Meta dia" desta folha (no "Hoje", nada a mais)
    if(P.CAD_DIA) apoio.push(`Meta dia: ${cadDataBR(P.CAD_META) || '—'} (${P.CAD_DIA === CAD_HJ ? 'próximo dia útil' : P.DIA_SEMANA.toLowerCase()})`);
    return {titulo: `CADERNO DE VENDAS · GC/GV · EXERCÍCIO ${exercicio}`, escopo: rotuloEscopo,
      tipo: tipo === 'vol' ? 'VOLUME' : 'COBERTURA', apoio,
      ritmo: P.PACE_ONTEM_PCT == null ? '—' : P.PACE_ONTEM_PCT + '%',
      // o rodapé mostra "GC n/N" ou "SV n/N" (a folha dentro do tipo) e a data do PAYLOAD, nunca a do relógio
      sigla: nivel === 'gc' ? 'GC' : 'SV', data: cadDataBR(P.DATA_ONTEM),
      aberto: nivel === 'gc' ? 'Aberto por supervisão' : 'Aberto por rota'};
  }
  // legenda das tags do rodapé: sai da própria CAD_TAG_SEGMENTO, na ordem em que os itens aparecem na folha
  function legendaTags(cartoes){
    const vistos = [];
    for(const c of cartoes) if(c.tag && !vistos.some(x => x.tag === c.tag))
      vistos.push({tag: c.tag, texto: CAD_TAG_SEGMENTO[c.k].segmentos});
    return vistos;
  }

  /* ---- as folhas A4 ----
     Um cartão por item, dois por linha. Quantas LINHAS de cartões a folha tem depende de quantas unidades o escopo
     tem (o cartão nunca encolhe nem corta linha: quem cede é o nº de linhas da grade, R-BO-07). A 1ª folha é
     preenchida até o limite e só o que passa vai para a seguinte, que repete o cabeçalho; a nota do resíduo sai só
     na última folha daquele tipo. Folha com menos cartões deixa o espaço em branco no pé: o cartão não estica. */
  const linhasTab = unidades.length + 1;                   // o TOTAL mais as unidades
  const linhasGrade = cadLinhasGrade(linhasTab);
  const porFolha = linhasGrade * CAD_PAG.colunas;
  // caso-limite: nem com uma linha de cartões o cartão cabe na A4 -> a folha cresce (nada é cortado nem escondido)
  const altura = Math.max(CAD_PAG.alt,
    Math.ceil(CAD_PAG.alt + cadAlturaCartao(linhasTab) - cadAlturaLinha(linhasGrade)));

  function folhasDe(tipo){
    const ks = itens(tipo), cartoes = ks.map(cartao);
    const cols = colunas(tipo, cartoes), nts = notas(tipo, ks), leg = legendaTags(cartoes);
    const pags = [];
    for(let i = 0; i < Math.max(1, Math.ceil(cartoes.length / porFolha)); i++)
      pags.push(cartoes.slice(i * porFolha, (i + 1) * porFolha));
    // a Reversão começa numa linha nova: ocupa a casa que sobrou na linha (nº ímpar de cartões) e a dela
    const rev = tipo === 'cob' ? cartaoRev() : null;
    if(rev){
      const ult = pags[pags.length - 1], n = ult.length;
      if(n + (n % CAD_PAG.colunas ? CAD_PAG.colunas - n % CAD_PAG.colunas : 0) + 1 <= porFolha) ult.push(rev);
      else pags.push([rev]);
    }
    const partes = pags.length;
    return pags.map((cs, i) => ({tipo, parte: i + 1, partes, cab: cabecalho(tipo), colunas: cols,
        cartoes: cs, altura, legendas: leg,
        grade: {linhas: linhasGrade, colunas: CAD_PAG.colunas, porFolha, linhasTabela: linhasTab},
        notas: i === partes - 1 ? nts : []}));
  }
  return {escopo: {nivel, gc, sv}, rotulo: rotuloEscopo, exercicio, nivel,
    // segmento da folha (MISTA / SEGMENTADA da planilha; null sem a planilha): é ele que decide os cartões
    segmento: daPlanilha ? daPlanilha.segmento : null,
    unidades: unidades.map(u => u.cod), rotulosUnidades: unidades.map(u => u.rotulo),
    grade: {linhas: linhasGrade, porFolha, linhasTabela: linhasTab, altura},
    folhas: [...folhasDe('vol'), ...folhasDe('cob')]};
}

/* ---------- o caderno inteiro da gerência (PDF) ----------
   Também PURO (sem DOM, sem ONLINE, sem relógio). Cada folha do layout em cartões JÁ é uma página A4: a quebra
   acontece a cada `porFolha` cartões (R-BO-07), então não há mais paginação por medição de blocos.
   A ordem é a que a Karen decidiu em 24/11/2026 — Gerência (Volume, Cobertura) e, depois, CADA supervisão COM FOLHA
   na mesma ordem da tela (Volume, Cobertura) —, cada folha saindo do montaCaderno, a mesma função pura da tela. Os
   seletores Nível e Supervisão da tela NÃO entram nisso: o PDF é sempre o caderno inteiro da gerência do seletor
   Gerência. São 2 + 2 x (supervisões com folha) conjuntos de folhas: a só de Neutraliza fica fora (R-BO-12). */
function cadernoCompleto(P, gc){
  const g = montaCaderno(P, {nivel: 'gc', gc});
  const out = g.folhas.map(f => ({nivel: 'gc', gc, sv: '', rotulo: g.rotulo, tipo: f.tipo, alt: f.altura, folha: f}));
  for(const sv of g.unidades){
    // a supervisão só de Neutraliza não tem folha própria: ela é a linha "Neutraliza · <rotas>" da folha da
    // gerência, e só (decisão da Karen, 27/11/2026; R-BO-12)
    if(cadSoNeutraliza(P, gc, sv)) continue;
    const m = montaCaderno(P, {nivel: 'sv', gc, sv});
    for(const f of m.folhas) out.push({nivel: 'sv', gc, sv, rotulo: m.rotulo, tipo: f.tipo, alt: f.altura, folha: f});
  }
  return out;
}

/* ---------- impressão por gerência (KO, 07/12/2026): o que vai em cada um dos dois arquivos ----------
   PURAS (sem DOM, sem ONLINE, sem relógio), como o cadernoCompleto. Cada uma devolve as páginas do arquivo inteiro
   (`pags`, na ordem de hoje) e os GRUPOS do seletor de páginas: cada grupo tem itens, e cada item diz QUAIS páginas
   (índices em `pags`) ele leva. O arquivo sai com as páginas dos itens marcados, na ordem original (cadImpPaginas).
   Nenhuma folha é montada de outro jeito: as páginas são os mesmos objetos que o PDF de hoje fotografa.
   - cadImpGcSv: o "Caderno GC e SV" = o cadernoCompleto (GC Volume, GC Cobertura, depois cada supervisão com folha;
     a só-Neutraliza fora, R-BO-12). Unidade de seleção = a FOLHA (impressão só frente).
   - cadImpRotas: o "Caderno das rotas" = o caderno do vendedor de todas as rotas com página da gerência, na ordem da
     tela (supervisão -> rota), cada rota com as frentes, os versos e o verso em branco quando ímpar (R-BO-10).
     Unidade de seleção = a ROTA inteira (PREMISSA): toda rota tem nº PAR de páginas, então qualquer seleção mantém
     cada rota começando numa página ímpar (frente) e a impressão frente e verso nunca desalinha. */
const CAD_TIPO_FOLHA = {vol: 'Volume', cob: 'Cobertura'};
function cadImpGcSv(P, gc){
  const pags = cadernoCompleto(P, gc), grupos = [];
  pags.forEach((it, i) => {
    const id = it.nivel === 'gc' ? 'GC.' + gc : it.sv;
    let g = grupos[grupos.length - 1];
    if(!g || g.id !== id){
      g = {id, rotulo: it.nivel === 'gc' ? 'GC.' + gc : `${it.sv} · ${cadPrimeiroNome(((P && P.NOME_SUPERVISOR) || {})[it.sv])}`,
        itens: []};
      grupos.push(g);
    }
    g.itens.push({id: `${id}|${it.tipo}|${it.folha.parte}`, rotulo: `${CAD_TIPO_FOLHA[it.tipo] || it.tipo} ` +
      `${it.folha.parte}/${it.folha.partes}`, paginas: [i]});
  });
  return {tipo: 'gcsv', gc, pags, grupos};
}
function cadImpRotas(P, gc){
  const alvo = cadCvEscopoPdf(P, 'gc', gc, '', '');
  const m = montaCadernoVendedor(P, {rotas: alvo}), grupos = [];
  let i = 0;
  for(const r of m.rotas){
    let g = grupos[grupos.length - 1];
    if(!g || g.id !== r.sv){
      g = {id: r.sv, rotulo: `${r.sv} · ${cadPrimeiroNome(((P && P.NOME_SUPERVISOR) || {})[r.sv])}`, itens: []};
      grupos.push(g);
    }
    const n = r.folhas.length, cons = ((((P && P.DATA) || {})[gc] || {})[r.sv] || {})[r.rota] || {};
    g.itens.push({id: r.rota, rotulo: `${r.rota} · ${cadPrimeiroNome(cons.consultor)}`,
      paginas: Array.from({length: n}, (_, k) => i + k), branco: r.folhas.some(f => f.vazio)});
    i += n;
  }
  return {tipo: 'rotas', gc, pags: m.folhas, grupos};
}
// as páginas dos itens marcados (`marcados` = Set de ids), na ordem original do arquivo
function cadImpPaginas(imp, marcados){
  const idx = new Set();
  for(const g of imp.grupos) for(const it of g.itens) if(marcados.has(it.id)) it.paginas.forEach(p => idx.add(p));
  return imp.pags.filter((_, i) => idx.has(i));
}
/* ---------- dia de visita (pedido do Fernandes, 18/12/2026) ----------
   O payload só traz a carteira e a meta do dia de HOJE. Escolhido outro dia, o Caderno inteiro é montado sobre uma cópia
   do payload em que só três coisas mudam, com os números do arquivo gc/dias_<GC>.json (gerador/caderno_dias.py):
   CADERNO_CLIENTES (os clientes com visita naquele dia, com a meta do dia DELES na data), DIA_SEMANA (a data no cabeçalho
   da folha) e a meta do dia da rota (metaDia dos macros e dos itens da planilha). Real, meta do mês, tendência, ritmo e
   pré-venda são os de sempre. PURA: o payload recebido não é alterado. Sem dia (ou 'Hoje') devolve o próprio payload. */
const CAD_DIAS = [['Seg', 'Segunda-feira'], ['Ter', 'Terça-feira'], ['Qua', 'Quarta-feira'], ['Qui', 'Quinta-feira'],
                  ['Sex', 'Sexta-feira']];
const CAD_HOJE = 'Hoje';
const CAD_HJ = 'Hj';      // no arquivo, o dia de HOJE quando ele não é útil (sábado, domingo, feriado)
// o arquivo é da mesma rodada do payload aberto? (o de outro dia nunca é misturado)
function cadDiasValido(P, D){
  return !!(P && D && D.ROTAS && D.METAS && D.DIAS && !P.FECHAMENTO &&
    ['MES_LABEL', 'DATA_ONTEM', 'DIA_SEMANA'].every(k => D[k] === P[k]));
}
function cadPayloadDoDia(P, D, gc, dia){
  if(!dia || dia === CAD_HOJE) return P;
  const ok = cadDiasValido(P, D) && !!D.DIAS[dia];
  const CI = P.CADERNO_ITENS, posCI = ok && CI && Array.isArray(CI.IND_VOL) ? D.IND_VOL.map(k => CI.IND_VOL.indexOf(k)) : [];
  const rotasCI = posCI.length ? {...CI.ROTAS} : null, dataGc = {};
  const hj = dia === CAD_HJ;                      // hoje, em dia não útil: a meta é a do próximo dia útil (D.HOJE.META)
  for(const sv in (P.DATA || {})[gc] || {}){
    dataGc[sv] = {};
    for(const r in P.DATA[gc][sv]){
      const nodo = P.DATA[gc][sv][r], m = ok && D.METAS[r] ? D.METAS[r][dia] : null, ind = {...nodo.indicators};
      // sem a meta daquela data: null ("—" na folha), nunca a de hoje no lugar
      const de = k => { const i = ok ? D.IND_VOL.indexOf(k) : -1; return m && i >= 0 ? m[i] : null; };
      for(const k in ind) if(ind[k] && 'metaDia' in ind[k] && !ind[k].unavailable) ind[k] = {...ind[k], metaDia: de(k)};
      dataGc[sv][r] = {...nodo, indicators: ind};
      if(rotasCI && rotasCI[r] && rotasCI[r].v) rotasCI[r] = {...rotasCI[r], v: rotasCI[r].v.map((par, i) => {
        if(!par) return par;
        const c = par.slice(); c[3] = de(CI.IND_VOL[i]); return c; })};
    }
  }
  const rotas = {};
  if(ok) for(const r in D.ROTAS){
    const do_ = Object.entries(D.ROTAS[r]).filter(([, x]) => x[2] && dia in x[2]);
    if(do_.length) rotas[r] = Object.fromEntries(do_.map(([pv, [cob, b2b, v]]) => [pv, [v[dia], cob, b2b]]));
  }
  return {...P, DATA: {...P.DATA, [gc]: dataGc}, ...(rotasCI ? {CADERNO_ITENS: {...CI, ROTAS: rotasCI}} : {}),
    DIA_SEMANA: hj ? P.DIA_SEMANA || 'Hoje' : (CAD_DIAS.find(x => x[0] === dia) || [])[1] || '',
    CAD_DIA: dia, CAD_DATA: ok ? D.DIAS[dia] : null, CAD_META: !ok ? null : hj ? (D.HOJE || {}).META || null : D.DIAS[dia],
    CADERNO_CLIENTES: ok ? {DATA: D.DIAS[dia], IND_VOL: D.IND_VOL, IND_COB: D.IND_COB, ROTAS: rotas} : null};
}

/* Dia não útil = a regra do semDiaUtil() do app.js (o calendário só iguala DIA_HOJE e DIA_ONTEM fora de dia útil), repetida
   aqui para o caderno.js não depender da ordem dos scripts. */
const cadDiaNaoUtil = P => !P.FECHAMENTO && P.DIA_HOJE === P.DIA_ONTEM;
// a data de HOJE em dia não útil, pelo payload (nunca o relógio): o 1º dia depois do DATA_ONTEM com o DIA_SEMANA dele
function cadDataHoje(P){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(P.DATA_ONTEM || ''), S = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
  const alvo = S.indexOf(cadSemAcento(P.DIA_SEMANA || '').toLowerCase().slice(0, 3));
  if(!m || alvo < 0) return null;
  const j0 = Math.floor(Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5), sem = (j0 + 4) % 7;      // 1970-01-01 = quinta
  return new Date((j0 + ((alvo - sem + 6) % 7) + 1) * 864e5).toISOString().slice(0, 10);
}
/* Dia não útil sem o "Hj" no arquivo (arquivo antigo, de outra rodada ou que não veio): os clientes de hoje são os do
   CLIENTES_HOJE do próprio payload, nunca os da próxima visita. A meta do dia fica null ("não carregada"); o que falta
   positivar sai da compra do mês na rota (COBERTOS e COBERTOS_CADERNO), só nos itens que eles trazem. PURA. */
function cadPayloadDaAgenda(P, gc){
  const tabs = [P.COBERTOS || {}, P.COBERTOS_CADERNO || {}], itens = new Set(), rotas = {};
  const doGc = Object.values((P.DATA || {})[gc] || {}).flatMap(x => Object.keys(x));
  for(const r of doGc) for(const t of tabs) for(const k in t[r] || {}) itens.add(k);
  const IND_COB = [...itens], virt = new Set(P.VIRTUAIS_ROTAS || []);
  for(const r of doGc){
    const hoje = (P.CLIENTES_HOJE || {})[r] || [];
    if(!hoje.length || virt.has(r)) continue;
    const quem = IND_COB.map(k => new Set(tabs.flatMap(t => (t[r] || {})[k] || [])));
    rotas[r] = Object.fromEntries(hoje.map(c => [c[0], [null, quem.reduce((a, s, i) => a + (s.has(c[0]) ? 2 ** i : 0), 0), null]]));
  }
  return {...P, CAD_DIA: CAD_HJ, CAD_DATA: cadDataHoje(P), CAD_META: null,
    CADERNO_CLIENTES: {DATA: cadDataHoje(P), IND_VOL: [], IND_COB, ROTAS: rotas}};
}

/* Por que o "Caderno das rotas" pode estar desligado: no fechamento do mês o caderno do vendedor não existe (R-BO-09). Em
   dia não útil ele sai (pedido do Fernandes, 18/12/2026: no sábado os gerentes olham o fechamento da sexta). '' = ligado. */
function cadImpRotasMotivo(P){
  if(!P) return 'Sem dados';
  if(P.FECHAMENTO) return 'Indisponível no fechamento do mês: o caderno do vendedor não existe (R-BO-09)';
  if(P.CAD_DIA) return P.CADERNO_CLIENTES ? '' : 'A carteira deste dia de visita não está disponível nesta atualização';
  return '';
}

/* Rodapé da folha: as definições das colunas, num lugar só. "Dif = Real − Meta" e "% = Real ÷ Meta" são as mesmas
   contas do montaCaderno — aqui é só o texto que explica a tabela ao leitor. A folha do vendedor (caderno_vendedor.js)
   repete o MESMO texto: por isso a constante fica fora do CAD. */
const CAD_DEFINICOES = 'Dif = Real − Meta · % = Real ÷ Meta, sem o online (caderno matinal) · ' +
  'Ritmo = % ÷ ritmo esperado · Pré-v. = último dia com faturamento antes de hoje. ' +
  'Item em mais de um grupo aparece uma vez, com todos os selos.';
// as logos do cabeçalho (as mesmas na folha do vendedor): classe, arquivo, texto alternativo, largura e altura
const CAD_LOGOS = [['cadLogoCoca', 'assets/coca-bandeirantes-preto.png', 'Coca-Cola Bandeirantes', 560, 251],
                   ['cadLogoIm', 'assets/logo-im.png', 'Inteligência de Mercado', 241, 240]];

/* ---------- a tela (navegador) ---------- */
const CAD = (()=>{
  const NIVEIS = [['gc', 'Gerência (aberta por supervisão)'], ['sv', 'Supervisão (aberta por rota)']];
  /* O nível Vendedor (a folha da rota, caderno_vendedor.js) só existe com a planilha do vendedor e o próprio arquivo
     carregados: um index.html antigo no cache continua com os dois níveis de sempre, sem erro. */
  const temVendedor = () => typeof CAD_PLANILHA_CV !== 'undefined' && typeof CV !== 'undefined' &&
    typeof montaCadernoVendedor === 'function';
  const niveis = () => temVendedor() ? [...NIVEIS, ['cv', 'Vendedor (folha da rota)']] : NIVEIS;
  /* PDF: A4 retrato a 96 dpi, as medidas da .cadFolha do app.css (o "Folha X de Y" é absoluto, não entra no fluxo).
     CONFIRMA = acima disso o navegador pergunta antes de gerar, como o Painel de Ritmo faz na Diretoria "Todas". */
  const LARG = CAD_PAG.larg, ALT = CAD_PAG.alt, ESCALA = 1.5, QUALIDADE = 0.85, CONFIRMA = 12;
  const TXT = {botao: 'Caderno em PDF', dica: 'Gerar o caderno completo da gerência em PDF (só dados do payload)',
    semConexao: 'Sem conexão para gerar o PDF', erro: 'Não foi possível gerar o PDF',
    vazio: 'Nada para exportar nesta gerência'};
  const DEFINICOES = CAD_DEFINICOES;
  const LEG_SIT = [['atras', 'tendência/ritmo abaixo de 100%; na linha, o % em fundo preto marca a unidade atrás'],
                   ['ritmo', '100% ou mais']];
  const LOGOS = CAD_LOGOS;
  let ST = null;        // {gc, nivel:'gc'|'sv'|'cv', sv, rota, dia:'Hoje'|'Seg'..'Sex'}
  let ligado = false, ocupado = false;

  const $$ = id => document.getElementById(id);
  const ativo = () => !!ST && !!ACESSO && ACESSO.perfil === 'bo';
  const escopoCaderno = () => !ST ? null : ST.nivel === 'cv' ? {nivel: 'cv', gc: ST.gc, sv: ST.sv, rota: ST.rota}
    : {nivel: ST.nivel, gc: ST.gc, sv: ST.nivel === 'sv' ? ST.sv : ''};

  /* ---------- gerências e supervisões dos seletores ----------
     As 16 SEPARADAS (nunca grupos, nunca a MATRIZ) e todas habilitadas, como a 2ª etapa da entrada do Back Office
     (gcBackOffice; CONFIG.GC_LIBERADAS não vale aqui); sem dados = desabilitada. */
  const gcsCad = () => todasGcs();
  /* supervisões com FOLHA PRÓPRIA no Caderno: as do payload, menos a das rotas ocultas das EV* e menos a que só
     tem rotas Neutraliza (R-BO-12; essa continua na folha da gerência como a linha "Neutraliza · <rotas>").
     É a mesma lista que o cadernoCompleto percorre, pela mesma função pura: a regra não é duplicada aqui. */
  const svsCad = gc => cadSvsComFolha(P, gc);
  const primeiraCad = () => gcsCad().find(g => DATA[g]) || gcsCad()[0] || '';
  function ajusta(){
    if(!ST) return;
    if(!gcsCad().includes(ST.gc) || !DATA[ST.gc]) ST.gc = primeiraCad();
    const svs = svsCad(ST.gc);
    if((ST.nivel === 'sv' || ST.nivel === 'cv') && !svs.includes(ST.sv)) ST.sv = svs[0] || '';
    // nível Vendedor: as rotas COM PÁGINA da supervisão; trocar de gerência ou de supervisão pega a 1ª delas
    if(ST.nivel === 'cv'){ const rs = cadCvRotas(P, ST.gc, ST.sv); if(!rs.includes(ST.rota)) ST.rota = rs[0] || ''; }
  }

  /* ---------- dia de visita ----------
     Um arquivo por gerência (gc/dias_<GC>.json), baixado só quando alguém escolhe um dia, e de novo se o payload mudar.
     `versaoP` = o payload da carga em curso: a resposta de um payload anterior não entra. */
  let ARQ = {};         // gc -> {versao, estado: 'carregando' | 'ok' | 'erro', dados}
  let _agenda = null;   // a cópia com a agenda do payload (dia não útil sem o arquivo)
  let _doDia = null;    // a última cópia montada (um payload, uma gerência, um dia)
  const TXT_DIA = {carregando: 'Carregando a carteira do dia de visita…',
    erro: 'A carteira deste dia de visita não está disponível nesta atualização. Tente de novo depois da próxima, ou use o "Hoje".'};
  function arqDia(){
    const gc = ST.gc, a = ARQ[gc];
    if(a && a.versao === P) return a;
    const novo = ARQ[gc] = {versao: P, estado: 'carregando', dados: null};
    buscaJson(CONFIG.GC_DIR + `dias_${gc}.json`).then(D => { novo.dados = D; novo.estado = cadDiasValido(novo.versao, D) ? 'ok' : 'erro'; })
      .catch(() => { novo.estado = 'erro'; })
      .then(() => { if(ARQ[gc] === novo && ativo() && ST.gc === gc) aoChegar(); });
    return novo;
  }
  function aoChegar(){
    if(novoDia().estado === 'erro'){ const el = $$('cadMsg'); if(el) el.textContent = TXT_DIA.erro; }
    const c = $$('cad'); if(c && !c.hidden) repinta();
  }
  const ehHoje = () => !ST || ST.dia === CAD_HOJE;
  const novoDia = () => ehHoje() ? {estado: 'ok', dados: null} : arqDia();
  // o payload que o Caderno desenha e exporta: o próprio no "Hoje", ou a cópia do dia de visita
  const PD = () => ehHoje() ? P : copiaDoDia(ST.dia);
  function copiaDoDia(dia){
    const a = arqDia();
    if(!_doDia || _doDia.P !== P || _doDia.D !== a.dados || _doDia.gc !== ST.gc || _doDia.dia !== dia)
      _doDia = {P, D: a.dados, gc: ST.gc, dia, v: cadPayloadDoDia(P, a.dados, ST.gc, dia)};
    return _doDia.v;
  }
  /* O payload do caderno do VENDEDOR (tela e "Caderno das rotas"). Em dia não útil a CADERNO_CLIENTES
     não existe no payload: o "Hoje" usa o dia de HOJE do arquivo (CAD_HJ: os clientes com visita hoje, com a meta do próximo
     dia útil) ou, sem ele, a agenda do payload (cadPayloadDaAgenda). Nunca a carteira da próxima visita (19/12/2026). As folhas de GC e SV seguem o PD(). */
  const hojeNaoUtil = () => temVendedor() && ehHoje() && cadDiaNaoUtil(P);
  function VP(){
    if(!hojeNaoUtil()) return PD();
    const a = arqDia();
    if(a.estado === 'carregando') return P;
    if(a.estado === 'ok' && a.dados.DIAS[CAD_HJ]) return copiaDoDia(CAD_HJ);
    if(!_agenda || _agenda.P !== P || _agenda.gc !== ST.gc) _agenda = {P, gc: ST.gc, v: cadPayloadDaAgenda(P, ST.gc)};
    return _agenda.v;
  }
  const esperaVP = () => hojeNaoUtil() && arqDia().estado === 'carregando';
  const semDia = () => !ehHoje() && !PD().CADERNO_CLIENTES;      // carregando ou indisponível: nada a exportar
  function pintaDia(){
    const s = $$('cadDia'); if(!s) return;
    const D = (ARQ[ST.gc] && ARQ[ST.gc].versao === P && ARQ[ST.gc].estado === 'ok') ? ARQ[ST.gc].dados : null;
    const hj = D && D.DIAS[CAD_HJ];                  // sábado, domingo ou feriado: só quando o arquivo traz o dia
    if(D && !hj && ST.dia === CAD_HJ) ST.dia = CAD_HOJE;
    const html = `<option value="${CAD_HOJE}">Hoje</option>` + (hj || ST.dia === CAD_HJ ? `<option value="${CAD_HJ}">${esc(P.DIA_SEMANA || 'Hoje')}${
      hj ? ' · ' + esc(cadDataBR(hj)) : ''}</option>` : '') + CAD_DIAS.map(([d, nome]) => {
      const data = D && D.DIAS[d], sem = D && !data;
      return `<option value="${d}"${sem ? ' disabled' : ''}>${esc(nome)}${data ? ' · ' + esc(cadDataBR(data)) : sem ?
        ' · sem dia útil até o fim do mês' : ''}</option>`; }).join('');
    if(s.dataset.html !== html){ s.innerHTML = html; s.dataset.html = html; }
    if(P.FECHAMENTO) ST.dia = CAD_HOJE;              // no fechamento do mês não há meta do dia nem carteira (R-MES-08)
    s.value = ST.dia; s.disabled = !!P.FECHAMENTO;
    s.title = P.FECHAMENTO ? 'Indisponível no fechamento do mês' : 'Dia de visita dos clientes e data da meta do dia, na tela e na exportação';
  }

  /* ---------- desenho ---------- */
  function caixa(){
    let el = $$('cad');
    if(el) return el;
    const bo = $$('bo'), rod = $$('boRod');
    if(!bo) return null;
    el = document.createElement('div');
    el.className = 'cadWrap'; el.id = 'cad'; el.hidden = true;
    el.setAttribute('role', 'tabpanel');
    el.setAttribute('aria-labelledby', 'boAba-caderno');
    el.innerHTML = `<div class="cadFiltros">
      <div class="boCampo"><label class="boRot" for="cadGc">Gerência</label><select id="cadGc"></select></div>
      <div class="boCampo"><label class="boRot" for="cadNivel">Nível</label><select id="cadNivel">${
        niveis().map(([v, r]) => `<option value="${v}">${esc(r)}</option>`).join('')}</select></div>
      <div class="boCampo" id="cadCampoSv"><label class="boRot" for="cadSv">Supervisão</label>
        <select id="cadSv"></select></div>${temVendedor() ? `
      <div class="boCampo" id="cadCampoRota" hidden><label class="boRot" for="cadRota">Rota</label>
        <select id="cadRota"></select></div>
      <div class="boCampo" id="cadCampoDia"><label class="boRot" for="cadDia">Dia de visita</label>
        <select id="cadDia"></select></div>` : ''}
      <div class="cadAcoes"><button id="cadImpGcSv" class="boBtn boPri" type="button" aria-haspopup="dialog">${
        esc(IMP.gcsv.botao)}</button>${temVendedor() ? `<button id="cadImpRotas" class="boBtn boPri" type="button" ` +
        `aria-haspopup="dialog">${esc(IMP.rotas.botao)}</button>` : ''}<button id="cadPdf" class="boBtn boPri" type="button">${esc(TXT.botao)}</button>${
        temVendedor() ? `<span class="cadCvAcoes" id="cadCvAcoes" hidden><label class="sr-only" for="cadCvEsc">` +
        `Escopo do PDF do vendedor</label><select id="cadCvEsc">${CV.ESCOPOS.map(([v, r]) =>
        `<option value="${v}">${esc(r)}</option>`).join('')}</select><button id="cadCvPdf" class="boBtn boPri" ` +
        `type="button">${esc(CV.TXT.botao)}</button></span>` : ''}
        <span id="cadMsg" class="sr-only" role="status" aria-live="polite"></span></div></div>
      <p class="cadAviso" id="cadAviso"></p>
      <div class="cadFolhas" id="cadFolhas"></div>`;
    bo.insertBefore(el, rod || null);
    return el;
  }
  // O desenho da aba Caderno é pedido ao Back Office, nunca direto: só o BO.render() escreve a linha de escopo
  // do alto da página (#boEsc), e ele a monta a partir do CAD.escopoCaderno(). Chamando o render() local, as
  // folhas mudavam e o cabeçalho ficava na gerência da entrada (defeito achado em 23/11/2026).
  // O fallback é para o backoffice.js antigo em cache (sem a aba): aí o Caderno nem aparece, mas não quebra.
  const repinta = () => (typeof BO !== 'undefined' && BO.render) ? BO.render() : render();
  function liga(){
    if(ligado || !$$('cadGc')) return;
    ligado = true;
    $$('cadGc').onchange = ev => { ST = {...ST, gc: ev.target.value}; ajusta(); repinta(); };
    $$('cadNivel').onchange = ev => { ST = {...ST, nivel: ev.target.value}; ajusta(); repinta(); };
    $$('cadSv').onchange = ev => { ST = {...ST, sv: ev.target.value}; ajusta(); repinta(); };
    $$('cadPdf').onclick = () => exporta();     // sem o MouseEvent como 1º argumento
    if($$('cadRota')) $$('cadRota').onchange = ev => { ST = {...ST, rota: ev.target.value}; repinta(); };
    if($$('cadDia')) $$('cadDia').onchange = ev => { ST = {...ST, dia: ev.target.value}; repinta(); };
    if($$('cadCvPdf')) $$('cadCvPdf').onclick = () => { if(!semDia() && !esperaVP()) CV.exporta(VP(), $$('cadCvEsc').value, escopoCaderno()); };
    $$('cadImpGcSv').onclick = () => abreSel('gcsv');
    if($$('cadImpRotas')) $$('cadImpRotas').onclick = () => abreSel('rotas');
  }
  function pintaFiltros(){
    const g = $$('cadGc');
    const html = gcsCad().map(x => `<option value="${esc(x)}"${DATA[x] ? '' : ' disabled'}>${esc(rotuloGc(x))}${
      DATA[x] ? '' : ' · sem dados'}</option>`).join('');
    if(g.dataset.html !== html){ g.innerHTML = html; g.dataset.html = html; }
    g.value = ST.gc;
    $$('cadNivel').value = ST.nivel;
    const svs = svsCad(ST.gc), s = $$('cadSv');
    const htmlSv = svs.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
    if(s.dataset.html !== htmlSv){ s.innerHTML = htmlSv; s.dataset.html = htmlSv; }
    s.value = ST.sv;
    $$('cadCampoSv').hidden = ST.nivel !== 'sv' && ST.nivel !== 'cv';
    if(!temVendedor()) return;
    // nível Vendedor: as rotas com página, rotuladas "<rota> · <primeiro nome do consultor>", e o PDF do vendedor
    const cv = ST.nivel === 'cv', r = $$('cadRota');
    const htmlR = cv ? cadCvRotas(P, ST.gc, ST.sv).map(x => `<option value="${esc(x)}">${esc(x)} · ${
      esc(cadPrimeiroNome((((DATA[ST.gc] || {})[ST.sv] || {})[x] || {}).consultor))}</option>`).join('') : '';
    if(r.dataset.html !== htmlR){ r.innerHTML = htmlR; r.dataset.html = htmlR; }
    r.value = ST.rota || '';
    $$('cadCampoRota').hidden = !cv;
    $$('cadPdf').hidden = cv;
    $$('cadCvAcoes').hidden = !cv;
  }

  /* ---------- o HTML de um cartão ----------
     Título (tag de segmento, nome do item, selos) + situação do TOTAL + a tabela. O TOTAL é a PRIMEIRA linha; a
     linha sem o indicador troca as cinco células Meta…Tend. por uma só, "sem meta" (R-BO-07). Nada é recalculado
     aqui: todo texto vem pronto do montaCaderno. */
  /* "ritmo" e "ok" soltos são classes do painel (a .ritmo é a caixa preta do dia): os modificadores da caixa de
     situação levam o prefixo cad, como as colunas de número. */
  const SIT = {atras: ['cadAtras', 'ATRÁS'], ritmo: ['cadNoRitmo', 'NO RITMO']};
  const tagHtml = t => t ? `<span class="cadTag">${esc(t)}</span>` : '';
  const sitHtml = s => s ? `<span class="cadSit ${SIT[s][0]}">${esc(SIT[s][1])}</span>` : '';
  function linhaCartaoHtml(l, cols){
    const cls = [l.tot ? 'tot' : '', l.neutraliza ? 'neu' : ''].filter(Boolean).join(' ');
    const un = `<th scope="row" class="cadUn">${esc(l.rotulo)}</th>`;
    if(l.rev){
      // a linha de Reversão (Venda Zero): Meta · Real · Reverter · %; sem a Venda Zero na unidade = "sem meta"
      if(l.semMeta) return `<tr${cls ? ` class="${cls}"` : ''}>${un}<td class="cadSemMeta" colspan="${cols.length - 1}">sem meta</td></tr>`;
      return `<tr${cls ? ` class="${cls}"` : ''}>${un}` + l.cels.map((c, i) => { const ch = cols[i + 1].chave;
        return `<td class="${ch}${ch === 'pct' && l.atras ? ' atras' : ''}${c.cls ? ' ' + c.cls : ''}">${esc(c.txt)}</td>`; }).join('') + '</tr>';
    }
    if(l.semMeta){
      // a Pré-v. continua (não depende do mês); as cinco do meio viram uma célula só, e a Dia fica vazia.
      // "sem dado" = item da planilha sem nenhuma rota com valor (payload antigo, item fora da tabela de índice):
      // é diferente de "sem meta", que é o indicador do painel indisponível naquele escopo.
      const c = l.cels;
      return `<tr${cls ? ` class="${cls}"` : ''}>${un}` +
        `<td class="cadSemMeta" colspan="5">${l.semDado ? CAD_SEM_DADO : 'sem meta'}</td>` +
        `<td class="pv">${esc(c[5].txt)}</td><td class="dia"></td></tr>`;
    }
    const cels = l.cels.map((c, i) => {
      const col = cols[i + 1];
      // o % da unidade atrás vai em fundo preto com letra branca (a marca de "atrás" dentro da tabela)
      const marca = col.chave === 'pct' && l.atras ? ' atras' : '';
      return `<td class="${col.chave}${marca}${c.cls ? ' ' + c.cls : ''}">${esc(c.txt)}</td>`;
    }).join('');
    return `<tr${cls ? ` class="${cls}"` : ''}>${un}${cels}</tr>`;
  }
  function cartaoHtml(c, colsFolha){
    const cols = c.colunas || colsFolha;              // o cartão de Reversão tem colunas próprias
    const total = cols.reduce((a, x) => a + x.peso, 0);
    return `<article class="cadCart${c.rev ? ' cadCartRev' : ''}" data-k="${esc(c.k)}">
      <div class="cadCartTopo">
        <div class="cadCartTit">${tagHtml(c.tag)}<b class="cadNome">${esc(c.rotulo)}</b>${
          c.selo ? `<span class="cadSelo">${esc(c.selo)}</span>` : ''}</div>
        <div class="cadCartSit">${sitHtml(c.situacao)}<b class="cadCartPct">${esc(c.pct)}</b></div>
      </div>
      <table class="cadTab"><colgroup>${
        cols.map(x => `<col style="width:${(x.peso / total * 100).toFixed(3)}%">`).join('')}</colgroup>
        <thead><tr>${cols.map(x => `<th class="${x.chave}">${esc(x.rotulo)}</th>`).join('')}</tr></thead>
        <tbody>${c.linhas.map(l => linhaCartaoHtml(l, cols)).join('')}</tbody>
      </table></article>`;
  }
  /* A MESMA marcação da tela e do PDF (R-BO-06: uma fonte só). Sem `op`, a folha vai dentro do .cadRola, que é o que
     dá a rolagem lateral da tela; com `op.pdf` a <section> sai crua, para o palco. A folha tem sempre a altura de
     uma A4 (mais que isso só no caso-limite de um cartão altíssimo): folha com poucos cartões fica com o pé em
     branco, o cartão não estica. */
  function folhaHtml(f, op){
    const cols = f.colunas, o = op || {}, g = f.grade;
    const estilo = `--cad-linhas:${g.linhas}` + (f.altura !== ALT ? `;height:${f.altura}px` : '');
    const legTags = f.legendas.map(x => `${tagHtml(x.tag)} ${esc(x.texto)}`).join(' · ');
    const legSit = LEG_SIT.map(([s, txt]) => `${sitHtml(s)} ${esc(txt)}`).join(' · ');
    const pagina = `${esc(f.cab.sigla)} ${f.parte}/${f.partes}${f.cab.data ? ' · ' + esc(f.cab.data) : ''}`;
    const miolo = `<section class="cadFolha" data-folha="${esc(f.tipo)}" data-parte="${f.parte}" style="${estilo}">
      <header class="cadCab">
        <div class="cadCabAlto">
          <div class="cadLogos">${LOGOS.map(([cls, src, alt, w, h]) =>
            `<img class="${cls}" src="${src}" alt="${esc(alt)}" width="${w}" height="${h}">`).join('')}</div>
          <div class="cadCabTxt"><p class="cadTit">${esc(f.cab.titulo)}</p>
            <h3 class="cadEscL"><span class="cadEsc">${esc(f.cab.escopo)}</span>` +
              `<span class="cadTipo">${esc(f.cab.tipo)}</span></h3></div>
          <div class="cadPace"><b>${esc(f.cab.ritmo)}</b><span>ritmo esperado da meta hoje</span></div>
        </div>
        <div class="cadApoio">${f.cab.apoio.map(t => `<span>${esc(t)}</span>`).join('')}` +
          `<span class="cadAberto">${esc(f.cab.aberto)}</span></div>
      </header>
      <div class="cadGrade">${f.cartoes.map(c => cartaoHtml(c, cols)).join('') ||
        `<p class="cadVazio">Nada neste filtro.</p>`}</div>
      <footer class="cadRod">
        ${legTags ? `<p class="cadLeg">${legTags} · sem tag = todos os segmentos</p>` : ''}
        <p class="cadLeg">${legSit}</p>
        <p class="cadDef"><span>${esc(DEFINICOES)}${f.notas.length ? ' ' +
          f.notas.map(t => `<span class="cadNota">${esc(t)}</span>`).join(' · ') : ''}</span>` +
          `<span class="cadPg">${pagina}</span></p>
      </footer>
    </section>`;
    return o.pdf ? miolo : `<div class="cadRola">${miolo}</div>`;
  }

  /* ---------- o PDF ----------
     O PDF é SEMPRE o caderno inteiro da gerência do seletor Gerência (decisão da Karen, 24/11/2026): os seletores
     Nível e Supervisão governam só a tela. Molde: o exporta() do ritmo.js, que já resolveu memória (um canvas por
     vez, liberado em seguida), travamento (um await que cede ao navegador entre páginas) e entrega (RS.salvaPdf).
     Nada aqui lê o online.json nem o relógio (R-BO-06, R-RIT-01): a data do arquivo é a do PAYLOAD, por RT.diaArq().
     Ao contrário do Painel de Ritmo, o botão FUNCIONA no fechamento do mês (decisão da Karen, 24/11/2026).
     Com o layout em cartões cada folha JÁ é uma página A4 (a quebra é a cada `porFolha` cartões), então não há
     passada de medição: a composição sai pronta do cadernoCompleto, que é puro. */
  // 'AAAA-MM-DD' -> 'dd/mm' (só as propriedades do PDF; a folha já tem o cadDataBR da pré-venda)
  const curtaDe = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}/${m[2]}` : ''; };
  const espera = () => new Promise(r => setTimeout(r, 0));
  const btnPdf = () => $$('cadPdf');
  function repoe(){
    const b = btnPdf(); if(!b) return;
    b.disabled = false; b.removeAttribute('aria-busy'); b.textContent = TXT.botao;
  }
  // mensagem curta no próprio botão por 5 s (o texto inteiro na região viva #cadMsg, para leitores de tela)
  function avisa(curta, longa){
    const el = $$('cadMsg'); if(el) el.textContent = longa || curta;
    const b = btnPdf(); if(!b) return;
    b.textContent = curta; clearTimeout(avisa.t);
    avisa.t = setTimeout(() => { if(!ocupado) repoe(); }, 5000);
  }
  // o botão nunca é desabilitado pelo fechamento (ver acima); durante uma exportação, o render do online não o mexe
  function pintaBotao(){
    const b = btnPdf(); if(!b || ocupado) return;
    b.textContent = TXT.botao; b.title = TXT.dica; b.setAttribute('aria-label', TXT.botao);
  }

  /* uma página do PDF: a folha inteira (cabeçalho, cartões e rodapé) e o "Folha X de Y" do caderno inteiro no pé.
     `pg.alt` é a A4 (1123 px) ou, no caso-limite de um cartão mais alto que a página, a altura daquela folha. */
  const paginaHtml = (pg, i, n) => `<div class="cadPag"${pg.alt === ALT ? '' : ` style="height:${pg.alt}px"`}>${
    folhaHtml(pg.folha, {pdf: true})}<div class="cadFolio">Folha ${i} de ${n}</div></div>`;

  /* As páginas do caderno inteiro da gerência, sem capturar nada: uma por folha. Separada do exporta() para os
     testes conferirem a composição sem gerar o PDF; `medidas` é a tabela de medição (quantos cartões, quantas
     linhas de cartões e qual a altura de cada folha). */
  function paginasDoCaderno(folhas){
    const medidas = folhas.map(it => ({tipo: it.tipo, escopo: it.sv || 'GC.' + it.gc, alt: it.alt,
      parte: it.folha.parte, partes: it.folha.partes, cartoes: it.folha.cartoes.length,
      linhas: it.folha.grade.linhas, porFolha: it.folha.grade.porFolha,
      unidades: it.folha.grade.linhasTabela - 1}));
    return {pags: folhas, medidas};
  }

  async function exporta(){
    if(ocupado || !ativo() || !P) return;
    const b = btnPdf(); if(!b) return;
    if(semDia()){ avisa('Dia indisponível', TXT_DIA.erro); return; }
    const gc = ST.gc, folhas = cadernoCompleto(PD(), gc);
    if(!folhas.length){ avisa(TXT.vazio); return; }
    const pags = paginasDoCaderno(folhas).pags, n = pags.length;
    if(n > CONFIRMA && !confirm(`Exportar ${n} páginas?`)) return;
    ocupado = true;
    b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = 'Preparando…';
    let palco = null, msg = '', longa = '';
    try{
      if(document.fonts) await document.fonts.ready;     // medir e fotografar com a Inter, nunca com a fonte reserva
      try{
        await Promise.all([RS.carregaScript(CONFIG.CDN.html2canvas, 'html2canvas'),
                           RS.carregaScript(CONFIG.CDN.jspdf, 'jspdf')]);
      }catch(err){ msg = TXT.semConexao; return; }
      palco = document.createElement('div'); palco.className = 'cad-palco'; palco.setAttribute('aria-hidden', 'true');
      document.body.appendChild(palco);
      const pdf = new window.jspdf.jsPDF({orientation: 'portrait', unit: 'px', format: [LARG, pags[0].alt],
        hotfixes: ['px_scaling'], compress: true});
      for(let i = 0; i < n; i++){
        const alt = pags[i].alt;
        b.textContent = `Gerando ${i + 1}/${n}`;
        palco.innerHTML = paginaHtml(pags[i], i + 1, n);
        let canvas = await html2canvas(palco.firstElementChild, {scale: ESCALA, backgroundColor: '#ffffff',
          useCORS: true, width: LARG, height: alt, windowWidth: LARG, windowHeight: alt, logging: false});
        if(i > 0) pdf.addPage([LARG, alt], 'portrait');
        pdf.addImage(canvas.toDataURL('image/jpeg', QUALIDADE), 'JPEG', 0, 0, LARG, alt);
        canvas.width = canvas.height = 0; canvas = null;  // libera a memória do canvas (celular)
        await espera();                                   // cede ao navegador: a interface não trava
      }
      palco.remove(); palco = null;
      // título do PDF (aba do leitor): o dia útil do payload e, com DATA_ONTEM, até quando vão os dados reais
      const curta = curtaDe(P.DATA_ONTEM);
      pdf.setProperties({title: `Caderno de Vendas · ${gc} · dia útil ${P.DIA_ONTEM}/${P.TOTAL_DIAS_UTEIS}` +
        (curta ? ' · dados até ' + curta : ''), author: 'Comercial Bandeirantes'});
      // o nome leva a data do PAYLOAD (RT.diaArq: DATA_ONTEM, o último dia útil fechado), nunca a do relógio (R-RIT-02)
      const nomeArq = `Caderno_Vendas_${gc.replace(/[^\w.+-]+/g, '_')}_${RT.diaArq()}.pdf`;
      if(await RS.salvaPdf(pdf.output('blob'), nomeArq) === 'salvo'){
        msg = 'PDF salvo'; longa = 'PDF salvo: ' + nomeArq;
      }
    }catch(err){ msg = TXT.erro; }
    finally{
      if(palco) palco.remove();
      ocupado = false;
      repoe();
      if(msg) avisa(msg, longa);
    }
  }

  /* ---------- impressão por gerência: dois botões, seletor de páginas e "Imprimir" (KO, 07/12/2026) ----------
     "Caderno GC e SV" (cadImpGcSv, só frente) e "Caderno das rotas" (cadImpRotas, frente e verso) valem para a
     gerência do #cadGc em QUALQUER nível da tela. Cada um abre o SELETOR DE PÁGINAS (uma caixa do próprio painel,
     nunca confirm/prompt do navegador), com tudo marcado, e dali sai o PDF ("Exportar PDF") ou a janela de impressão
     do navegador ("Imprimir"). As folhas são as MESMAS do PDF de hoje (CAD.htmlPagina / CV.paginaHtml, byte a byte): muda
     só QUAIS vão para o arquivo e COMO ele sai. Os botões de antes (#cadPdf e o do vendedor) continuam como eram. */
  const IMP = {
    gcsv: {botao: 'Caderno GC e SV', tit: 'Caderno GC e SV',
      dica: 'Folhas da gerência e de cada supervisão (PDF ou impressão, só frente)', arq: '_GC_SV',
      nota: 'Impressão só frente. Cada folha é uma página A4 retrato.'},
    rotas: {botao: 'Caderno das rotas', tit: 'Caderno das rotas',
      dica: 'Caderno do vendedor de todas as rotas da gerência (PDF ou impressão, frente e verso)', arq: '_rotas',
      nota: 'Marque frente e verso (borda longa) na impressora. Cada rota começa numa frente; a rota com nº ímpar ' +
        'de folhas leva um verso só com o cabeçalho.'},
    imprimir: 'Imprimir', exportar: 'Exportar PDF',
    aba: ['PDF aberto em outra aba', 'Este navegador não imprime direto daqui: o PDF abriu numa aba nova; imprima por lá.'],
    baixado: ['PDF baixado', 'O navegador bloqueou a aba nova: o PDF foi baixado; imprima pelo arquivo.'],
    impresso: ['Janela de impressão aberta', 'Janela de impressão do navegador aberta.'],
  };
  let SEL = null;            // {imp, marcados: Set, volta: elemento que abriu}
  const btnImp = t => $$(t === 'rotas' ? 'cadImpRotas' : 'cadImpGcSv');
  function pintaImp(){
    const a = $$('cadImpGcSv'), b = $$('cadImpRotas');
    if(a && !a.hasAttribute('aria-busy')){ a.hidden = !ST.gc; a.disabled = semDia(); a.textContent = IMP.gcsv.botao;
      a.title = semDia() ? TXT_DIA.erro : IMP.gcsv.dica; }
    if(b && !b.hasAttribute('aria-busy')){
      const mot = esperaVP() ? TXT_DIA.carregando : cadImpRotasMotivo(VP());
      b.hidden = !ST.gc; b.textContent = IMP.rotas.botao; b.disabled = !!mot; b.title = mot || IMP.rotas.dica;
    }
  }
  const imp = t => t === 'rotas' ? cadImpRotas(VP(), ST.gc) : cadImpGcSv(PD(), ST.gc);
  const pl = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;

  function caixaSel(){
    let el = $$('cadSel');
    if(el) return el;
    el = document.createElement('div');
    el.className = 'cadSel'; el.id = 'cadSel'; el.hidden = true;
    el.innerHTML = `<div class="cadSelCaixa" role="dialog" aria-modal="true" aria-labelledby="cadSelTit"
        aria-describedby="cadSelNota">
      <div class="cadSelCab"><h2 class="cadSelTit" id="cadSelTit"></h2>
        <button type="button" class="cadSelX" id="cadSelX" aria-label="Fechar">×</button></div>
      <p class="cadSelNota" id="cadSelNota"></p>
      <div class="cadSelTodos"><button type="button" class="boBtn" id="cadSelTodas">Marcar todas</button>` +
        `<button type="button" class="boBtn" id="cadSelNenhuma">Desmarcar todas</button></div>
      <div class="cadSelLista" id="cadSelLista"></div>
      <p class="cadSelTotal" id="cadSelTotal" role="status" aria-live="polite"></p>
      <div class="cadSelPe"><button type="button" class="boBtn" id="cadSelCancela">Cancelar</button>` +
        `<button type="button" class="boBtn" id="cadSelImprime">${esc(IMP.imprimir)}</button>` +
        `<button type="button" class="boBtn boPri" id="cadSelPdf">${esc(IMP.exportar)}</button></div>
    </div>`;
    document.body.appendChild(el);
    el.addEventListener('mousedown', ev => { if(ev.target === el) fechaSel(true); });   // clique fora da caixa
    el.addEventListener('keydown', teclaSel);
    el.addEventListener('change', ev => {
      const x = ev.target; if(!SEL || x.type !== 'checkbox') return;
      if(x.dataset.grupo != null){
        const g = SEL.imp.grupos[+x.dataset.grupo];
        for(const it of g.itens) x.checked ? SEL.marcados.add(it.id) : SEL.marcados.delete(it.id);
      }else x.checked ? SEL.marcados.add(x.value) : SEL.marcados.delete(x.value);
      pintaMarcas();
    });
    $$('cadSelX').onclick = $$('cadSelCancela').onclick = () => fechaSel(true);
    $$('cadSelTodas').onclick = () => { marcaTodas(true); };
    $$('cadSelNenhuma').onclick = () => { marcaTodas(false); };
    $$('cadSelPdf').onclick = () => saiDoSel('pdf');
    $$('cadSelImprime').onclick = () => saiDoSel('imprimir');
    return el;
  }
  function marcaTodas(on){
    if(!SEL) return;
    for(const g of SEL.imp.grupos) for(const it of g.itens) on ? SEL.marcados.add(it.id) : SEL.marcados.delete(it.id);
    pintaMarcas();
  }
  // estado das caixas (a do grupo fica "meio marcada" com parte dos itens), o total e os botões de saída
  function pintaMarcas(){
    const {imp: I, marcados} = SEL;
    I.grupos.forEach((g, gi) => {
      const n = g.itens.filter(it => marcados.has(it.id)).length, cx = $$('cadSelLista').querySelector(`[data-grupo="${gi}"]`);
      cx.checked = n === g.itens.length; cx.indeterminate = n > 0 && n < g.itens.length;
    });
    for(const cx of $$('cadSelLista').querySelectorAll('input[value]')) cx.checked = marcados.has(cx.value);
    const pags = cadImpPaginas(I, marcados).length, tot = I.pags.length;
    let txt = `${pags} de ${pl(tot, 'página marcada', 'páginas marcadas')}`;
    if(I.tipo === 'rotas'){
      const rs = I.grupos.flatMap(g => g.itens), m = rs.filter(it => marcados.has(it.id)).length;
      txt += ` · ${m} de ${pl(rs.length, 'rota', 'rotas')}`;
    }
    $$('cadSelTotal').textContent = txt;
    $$('cadSelTotal').dataset.paginas = pags;
    $$('cadSelPdf').disabled = $$('cadSelImprime').disabled = pags === 0;
  }
  function listaSel(I){
    const rotas = I.tipo === 'rotas';
    return I.grupos.map((g, gi) => {
      const nPag = g.itens.reduce((a, it) => a + it.paginas.length, 0);
      return `<fieldset class="cadSelGrupo" data-g="${esc(g.id)}"><legend><label class="cadSelLin">` +
        `<input type="checkbox" data-grupo="${gi}"><b>${esc(g.rotulo)}</b></label>` +
        `<small>${rotas ? pl(g.itens.length, 'rota', 'rotas') + ' · ' : ''}${pl(nPag, 'folha', 'folhas')}</small></legend>` +
        `<ul>${g.itens.map(it => `<li><label class="cadSelLin"><input type="checkbox" value="${esc(it.id)}">` +
          `<span>${esc(it.rotulo)}</span></label>${rotas ? `<small>${pl(it.paginas.length, 'folha', 'folhas')}${
            it.branco ? ' · com verso em branco' : ''}</small>` : ''}</li>`).join('')}</ul></fieldset>`;
    }).join('') || '<p class="cadSelVazio">Nada para imprimir nesta gerência.</p>';
  }
  function abreSel(tipo){
    if(!ativo() || !P || !ST || !ST.gc || ocupado || (typeof CV !== 'undefined' && CV.ocupado && CV.ocupado())) return;
    if(semDia() || (tipo === 'rotas' && (!temVendedor() || esperaVP() || cadImpRotasMotivo(VP())))) return;
    const I = imp(tipo), el = caixaSel(), T = IMP[tipo], pd = tipo === 'rotas' ? VP() : PD();
    // a data do arquivo é a da carteira que abriu a caixa (o seletor de dia fica atrás dela)
    if(tipo === 'rotas') I.data = CV.diaArq(pd);
    if(pd.CAD_DIA) I.dia = `${pd.DIA_SEMANA}, ${cadDataBR(pd.CAD_DATA)}`;
    SEL = {imp: I, marcados: new Set(I.grupos.flatMap(g => g.itens.map(it => it.id))), volta: btnImp(tipo)};
    el.dataset.tipo = tipo;
    $$('cadSelTit').textContent = `${T.tit} · GC.${ST.gc}${I.dia ? ' · ' + I.dia : ''}`;
    $$('cadSelNota').textContent = T.nota;
    $$('cadSelLista').innerHTML = listaSel(I);
    $$('cadSelLista').scrollTop = 0;
    pintaMarcas();
    el.hidden = false;
    document.body.classList.add('cadSelAberto');
    $$('cadSelTodas').focus();
  }
  function fechaSel(volta){
    const el = $$('cadSel'); if(!el || el.hidden){ SEL = null; return; }
    el.hidden = true; document.body.classList.remove('cadSelAberto');
    const b = SEL && SEL.volta; SEL = null;
    if(volta && b && document.contains(b)) b.focus();
  }
  // foco preso na caixa enquanto aberta; ESC fecha
  function teclaSel(ev){
    if(ev.key === 'Escape'){ ev.preventDefault(); fechaSel(true); return; }
    if(ev.key !== 'Tab') return;
    const f = [...$$('cadSel').querySelectorAll('button, input')].filter(x => !x.disabled && x.offsetParent !== null);
    if(!f.length) return;
    const i = f.indexOf(document.activeElement);
    if(ev.shiftKey && i <= 0){ ev.preventDefault(); f[f.length - 1].focus(); }
    else if(!ev.shiftKey && i === f.length - 1){ ev.preventDefault(); f[0].focus(); }
  }
  /* Onde o PDF num iframe oculto não imprime: iPhone/iPad (o Safari imprime a página, não o PDF) e navegador sem
     leitor de PDF embutido (navigator.pdfViewerEnabled === false: Firefox com o pdf.js desligado, por exemplo). Aí o
     PDF abre numa aba nova — que precisa ser aberta NO CLIQUE, antes de gerar, senão o bloqueador de janelas a barra. */
  const semIframe = () => /iP(hone|ad|od)/.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || navigator.pdfViewerEnabled === false;
  function saiDoSel(modo){
    if(!SEL) return;
    const I = SEL.imp, pags = cadImpPaginas(I, SEL.marcados);
    if(!pags.length) return;
    const janela = modo === 'imprimir' && semIframe() ? window.open('', '_blank') : null;
    fechaSel(true);
    geraImp(I, pags, modo, janela);
  }
  function tiraIframe(){
    const fr = $$('cadImprime'); if(!fr) return;
    if(fr.dataset.url) URL.revokeObjectURL(fr.dataset.url);
    fr.remove();
  }
  // o PDF num iframe oculto (blob:) e a janela de impressão do navegador; o iframe fica até a próxima impressão
  function imprimeIframe(blob){
    return new Promise((ok, falha) => {
      tiraIframe();
      const fr = document.createElement('iframe'), url = URL.createObjectURL(blob);
      fr.id = 'cadImprime'; fr.className = 'cadImprime'; fr.title = 'Caderno para imprimir';
      fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1; fr.dataset.url = url;
      const t = setTimeout(() => falha(new Error('o PDF não carregou')), 20000);
      fr.onload = () => {
        clearTimeout(t);
        try{ const w = fr.contentWindow; w.focus(); w.print(); ok(); }catch(e){ falha(e); }
      };
      fr.src = url;
      document.body.appendChild(fr);
    });
  }
  /* "Imprimir": iframe + print(); onde não dá (ou o print lança), o PDF numa aba nova — com o autoPrint do jsPDF, que
     pede a impressão ao abrir nos leitores que obedecem —; com a aba bloqueada, o PDF é baixado. Não existe impressão
     "silenciosa": o navegador sempre mostra a janela de impressão. */
  async function imprime(pdf, blob, nomeArq, janela){
    if(!janela){
      try{ await imprimeIframe(blob); return 'impresso'; }catch(e){ tiraIframe(); }
    }
    let b2 = blob;
    try{ if(pdf.autoPrint){ pdf.autoPrint(); b2 = pdf.output('blob'); } }catch(e){ b2 = blob; }
    const url = URL.createObjectURL(b2);
    let w = janela;
    try{ if(w && !w.closed) w.location.href = url; else w = window.open(url, '_blank'); }catch(e){ w = null; }
    if(!w){ URL.revokeObjectURL(url); await RS.salvaPdf(blob, nomeArq); return 'baixado'; }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
    return 'aba';
  }
  function avisaImp(b, rot, curta, longa){
    const el = $$('cadMsg'); if(el) el.textContent = longa || curta;
    if(!b) return;
    b.textContent = curta; clearTimeout(avisaImp.t);
    avisaImp.t = setTimeout(() => { if(!b.hasAttribute('aria-busy')) b.textContent = rot; }, 5000);
  }
  /* A geração: o molde do exporta() (palco fora da tela, fontes carregadas, html2canvas escala 1,5, JPEG 0,85, uma página
     por vez com o progresso no botão, `ocupado`), só com as páginas marcadas, na ordem original. "Folha X de Y" conta o
     arquivo que sai. Nome e propriedades = os de hoje, com o sufixo _GC_SV / _rotas; a data é a do PAYLOAD (R-RIT-02). */
  async function geraImp(I, pags, modo, janela){
    if(ocupado || !P) return;
    const rotas = I.tipo === 'rotas', T = IMP[I.tipo], b = btnImp(I.tipo), n = pags.length, gc = I.gc;
    const larg = rotas ? CAD_CV.larg : LARG, orient = rotas ? 'landscape' : 'portrait';
    const altDe = pg => rotas ? pg.altura : pg.alt;
    const html = (pg, i) => rotas ? CV.paginaHtml(pg, i, n) : paginaHtml(pg, i, n);
    ocupado = true;
    // o botão fica FOCÁVEL durante a geração (o foco volta para ele quando a caixa fecha): aria-disabled no lugar do
    // disabled; um 2º clique não faz nada porque `ocupado` já é true
    if(b){ b.setAttribute('aria-disabled', 'true'); b.setAttribute('aria-busy', 'true'); b.textContent = 'Preparando…'; }
    let palco = null, msg = '', longa = '';
    try{
      if(document.fonts) await document.fonts.ready;
      try{
        await Promise.all([RS.carregaScript(CONFIG.CDN.html2canvas, 'html2canvas'),
                           RS.carregaScript(CONFIG.CDN.jspdf, 'jspdf')]);
      }catch(err){ msg = TXT.semConexao; if(janela) janela.close(); return; }
      palco = document.createElement('div');
      palco.className = rotas ? 'cad-palco cadCvPalco' : 'cad-palco'; palco.setAttribute('aria-hidden', 'true');
      document.body.appendChild(palco);
      const pdf = new window.jspdf.jsPDF({orientation: orient, unit: 'px', format: [larg, altDe(pags[0])],
        hotfixes: ['px_scaling'], compress: true});
      for(let i = 0; i < n; i++){
        const alt = altDe(pags[i]);
        if(b) b.textContent = `Gerando ${i + 1}/${n}`;
        palco.innerHTML = html(pags[i], i + 1);
        let canvas = await html2canvas(palco.firstElementChild, {scale: ESCALA, backgroundColor: '#ffffff',
          useCORS: true, width: larg, height: alt, windowWidth: larg, windowHeight: alt, logging: false});
        if(i > 0) pdf.addPage([larg, alt], orient);
        pdf.addImage(canvas.toDataURL('image/jpeg', QUALIDADE), 'JPEG', 0, 0, larg, alt);
        canvas.width = canvas.height = 0; canvas = null;
        await espera();
      }
      palco.remove(); palco = null;
      /* frente e verso: o PDF pede "frente e verso, borda longa" (/Duplex DuplexFlipLongEdge) no caderno das rotas e
         "só frente" (/Simplex) no de GC e SV; o leitor de PDF do Chrome e do Edge usa isso como padrão da janela de
         impressão quando a impressora tem frente e verso. Onde o leitor ignora, vale a linha do seletor. */
      if(pdf.viewerPreferences) pdf.viewerPreferences({Duplex: rotas ? 'DuplexFlipLongEdge' : 'Simplex'});
      let titulo, nomeArq;
      if(rotas){
        titulo = `Caderno do Vendedor · ${gc} · dia útil ${P.DIA_ONTEM}/${P.TOTAL_DIAS_UTEIS}${I.dia ? ' · visita de ' + I.dia : ''}`;
        nomeArq = `Caderno_Vendedor_${gc.replace(/[^\w.+-]+/g, '_')}_${I.data}${T.arq}.pdf`;
      }else{
        const curta = curtaDe(P.DATA_ONTEM);
        titulo = `Caderno de Vendas · ${gc} · dia útil ${P.DIA_ONTEM}/${P.TOTAL_DIAS_UTEIS}` +
          (curta ? ' · dados até ' + curta : '');
        nomeArq = `Caderno_Vendas_${gc.replace(/[^\w.+-]+/g, '_')}_${RT.diaArq()}${T.arq}.pdf`;
      }
      pdf.setProperties({title: titulo, author: 'Comercial Bandeirantes'});
      const blob = pdf.output('blob');
      if(modo === 'imprimir'){
        const r = await imprime(pdf, blob, nomeArq, janela);
        [msg, longa] = IMP[r];
      }else if(await RS.salvaPdf(blob, nomeArq) === 'salvo'){ msg = 'PDF salvo'; longa = 'PDF salvo: ' + nomeArq; }
    }catch(err){ msg = TXT.erro; if(janela) try{ janela.close(); }catch(e){} }
    finally{
      if(palco) palco.remove();
      ocupado = false;
      if(b){ b.removeAttribute('aria-busy'); b.removeAttribute('aria-disabled'); b.textContent = T.botao; }
      pintaImp();
      if(msg) avisaImp(b, T.botao, msg, longa);
    }
  }

  function render(){
    if(!ativo() || !P) return;
    if(!caixa()) return;
    liga();
    ajusta();
    VP();                               // dispara a carga do arquivo do dia, se ainda não veio
    pintaFiltros();
    pintaDia();
    pintaBotao();
    pintaImp();
    $$('cad').hidden = false;
    if(semDia()) return pintaSemDia();
    if(ST.nivel === 'cv' && temVendedor()){ renderVendedor(); return; }
    const m = montaCaderno(PD(), escopoCaderno());
    $$('cadAviso').textContent = m.unidades.length
      ? `Relatório matinal: só os dados do payload (sem os pedidos de hoje). ${m.unidades.length} ` +
        (m.nivel === 'gc' ? (m.unidades.length > 1 ? 'supervisões' : 'supervisão') : (m.unidades.length > 1 ? 'rotas' : 'rota')) +
        ` · ${P.MES_LABEL} · dia útil ${P.DIA_ONTEM}/${P.TOTAL_DIAS_UTEIS}${txtVisita()}`
      : 'Nada neste filtro.';
    $$('cadFolhas').innerHTML = m.folhas.map(f => folhaHtml(f)).join('');
  }
  function pintaSemDia(){
    $$('cadAviso').textContent = TXT_DIA[novoDia().estado === 'carregando' ? 'carregando' : 'erro'];
    $$('cadFolhas').innerHTML = '';
  }
  // " · visita de segunda-feira, 21/12/2026" no aviso de cima (nada no "Hoje")
  const txtVisita = (p = PD()) => p.CAD_DIA ? ` · visita de ${p.DIA_SEMANA.toLowerCase()}, ${cadDataBR(p.CAD_DATA)}` : '';
  /* nível Vendedor: a(s) folha(s) da rota escolhida, com o verso quando o número de folhas é ímpar (R-BO-10). O
     desenho é do caderno_vendedor.js (CV.folhaHtml); aqui só o aviso de cima. */
  function renderVendedor(){
    const e = escopoCaderno();
    const m = e.rota ? montaCadernoVendedor(VP(), e) : {rotas: [], folhas: []};
    const r = m.rotas[0];
    $$('cadAviso').textContent = r
      ? `Relatório matinal: só os dados do payload (sem os pedidos de hoje). Rota ${r.rota} · ` +
        `${r.disponivel ? r.clientes.length + (r.clientes.length === 1 ? ' cliente' : ' clientes') + ' na carteira'
          : 'carteira do dia indisponível'} · ${m.folhas.length} ${m.folhas.length === 1 ? 'folha' : 'folhas'}` +
        ` · ${P.MES_LABEL} · dia útil ${P.DIA_ONTEM}/${P.TOTAL_DIAS_UTEIS}${txtVisita(VP())}`
      : 'Nenhuma rota com página nesta supervisão.';
    $$('cadFolhas').innerHTML = m.folhas.map(f => CV.folhaHtml(f)).join('');
  }
  // esconde a caixa do Caderno (a aba "Tabela" voltou); nada é recalculado
  function estado(){
    const el = $$('cad');
    if(el) el.hidden = true;
  }
  /* Ao entrar no Back Office a caixa já é criada (escondida): assim o #cad existe desde o começo, mesmo antes de
     alguém abrir a aba. Padrão: a 1ª gerência com dados, aberta por supervisão. */
  function entra(a){
    ST = {gc: primeiraCad(), nivel: 'gc', sv: '', rota: '', dia: CAD_HOJE};   // SEMPRE abre no "Hoje"
    ajusta();
    if(caixa()) liga();
  }
  function sai(){
    fechaSel(false);
    tiraIframe();
    ST = null;
    const el = $$('cad');
    if(el){ el.hidden = true; $$('cadFolhas').innerHTML = ''; }
  }

  /* só o que o Back Office chama (entra/sai/render/estado) e o que os testes leem (escopoCaderno, monta e, do PDF,
     htmlPagina e paginas: a composição do caderno inteiro sem gerar o arquivo) */
  return {entra, sai, render, ativo, estado, escopoCaderno, monta: montaCaderno, exporta, htmlPagina: paginaHtml,
    paginas: () => paginasDoCaderno(cadernoCompleto(PD(), ST.gc)),
    // impressão por gerência: o seletor aberto (ou não) e o que ele vai gerar, para os testes
    impressao: {abre: abreSel, fecha: () => fechaSel(true), estado: () => SEL && {tipo: SEL.imp.tipo, gc: SEL.imp.gc,
      marcados: [...SEL.marcados], paginas: cadImpPaginas(SEL.imp, SEL.marcados).length}, IMP}};
})();
