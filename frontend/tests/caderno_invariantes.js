/* Invariantes do Caderno de Vendas (Frente 2), usadas pela Parte AR do front.test.js e pela conferência com
   DADO REAL (conferencia_real.test.js).

   A recontagem aqui é INDEPENDENTE: lê o payload.json como objeto, soma na mão e NÃO usa nenhuma função do front
   (nem montaCaderno, nem agrega, nem NUCLEO). É isso que dá valor à conferência.

   (a) TOTAL = a agregação de TODAS as rotas do escopo (com Neutraliza, virtuais e a oculta das EV*), ao formato da
       coluna — o mesmo número do card do painel —, e é a PRIMEIRA linha de cada cartão (R-BO-07).
   (b) Σ das linhas + a parcela das rotas que não viraram linha = TOTAL (tolerância 0,05 no volume e 0 na cobertura);
       onde houver resíduo, a nota está no rodapé da folha com o valor certo.
   (c) Dif e % recalculados dos valores CRUS batem com a tela, célula a célula (R-QLD-15). Conta também em quantas
       células a conta ERRADA (arredondar antes de subtrair/dividir) daria outro número.
   (d) Pré-v. somada do payload pelo ÍNDICE DO NOME do indicador bate com a tela; rota com null não entrou como 0
       e linha toda null ficou "sem meta" (ou vazia, na coluna). A coluna R. M.A (MES_ANT_CHEIO) saiu em
       09/12/2026 (KO): nenhuma folha a tem, nem no cabeçalho nem nas células.
   (e) Ritmo recalculado dos valores crus bate com a coluna (nunca o % já arredondado). Conta também em quantas
       células a conta errada daria outro número.
   (f) Rótulos das unidades (R-BO-07): "SV.G2.1 · <primeiro nome>" na gerência, "<rota> · <primeiro nome>" na
       supervisão, "Sem vendedor" onde o payload diz ROTA SEM VENDEDOR, e a ordem (Neutraliza por último).
   (g) Neutraliza: a supervisão só de rotas Neutraliza aparece como "Neutraliza · <rotas>", na ÚLTIMA linha, com os
       números das rotas dela.
   (h) Situação do cartão (ATRÁS / NO RITMO) e o % em destaque = os valores crus do TOTAL; o % em fundo preto marca
       exatamente as unidades atrás.
   (i) Tags de segmento: FOCO só no KS TT, FOCO 600 só na Cervejas 600ml Retornável, nenhum outro cartão com tag.
   (j) Geometria (só no navegador): nenhum texto cortado, nenhum cartão transbordando, o rodapé sem sobrepor cartão,
       a quebra a cada `porFolha` cartões e o cartão com a mesma altura em todas as folhas do escopo.
   (k) Composição do PDF (R-BO-12, decisão da Karen de 27/11/2026): 2 + 2 x (supervisões COM FOLHA) conjuntos de
       folhas, na ordem da tela. Supervisão com folha = a do payload que não é só de rotas ocultas das EV* e não é
       só de rotas Neutraliza (esta aparece apenas como a linha "Neutraliza · <rotas>" da folha da gerência).
       A lista é recontada aqui do payload, sem nenhuma função do front.

   Nada daqui imprime nome ou código de cliente: só totais e códigos de gerência, supervisão e rota. */
'use strict';

const assert = require('node:assert/strict');

const FORA_COB = ['IMPERDOAVEIS', 'VENDAZERO'];
// as mesmas tags do CAD_TAG_SEGMENTO do caderno.js, recriadas aqui (a conferência não importa nada do front)
const TAGS = {'KS TT': 'FOCO', 'CERVEJAS 600ML RETORNAVEL': 'FOCO 600'};

/* ---------- leitura crua do payload ---------- */
function indices(P){
  const nodo = {};
  for(const gc in P.DATA) for(const sv in P.DATA[gc]) for(const r in P.DATA[gc][sv]) nodo[r] = P.DATA[gc][sv][r];
  return nodo;
}
const bloco = (nodo, r, k) => ((nodo[r] || {}).indicators || {})[k];
const ehVirtual = (P, r) => (P.VIRTUAIS_ROTAS || []).includes(r) || (P.EVENTUAIS_ROTAS || []).includes(r);

/* ---------- a planilha de segmentação, lida aqui por fora do front ----------
   Desde 30/11/2026 quem decide os cartões de cada folha é a planilha (R-BO-08). A conferência continua
   INDEPENDENTE: ela lê o MESMO arquivo de dados que o navegador lê (`frontend/js/caderno_planilha.js`, que é só uma
   constante congelada) e reimplementa as regras aqui — não importa nada do caderno.js. */
function lePlanilha(dir){
  const vm = require('node:vm'), fsx = require('node:fs'), px = require('node:path');
  const ctx = vm.createContext({});
  vm.runInContext(fsx.readFileSync(px.join(dir, 'caderno_planilha.js'), 'utf-8')
    + ';globalThis.__PL = CAD_PLANILHA;', ctx);
  return ctx.__PL;
}
// rótulo de cada programa (o selo), recriado aqui como as TAGS
const PROGRAMAS = {'FOCO': 'Foco', 'ICS GC': 'ICS GC', 'PERFORMANCE': 'Performance', 'TODOS A BORDO': 'Todos a Bordo',
  'NOVOS NEGÓCIOS': 'Novos Neg.', 'PREMIA BAND': 'Prêmia Band', 'PLUS': 'Plus', 'DESAFIO Q4': 'Desafio Q4',
  'CAMPARI CLUB': 'Campari Club'};
// campo e tabela de índice de cada fonte de item da chave CADERNO_ITENS
const FONTES = {itv: {campo: 'v', tab: 'IND_VOL'}, itc: {campo: 'c', tab: 'IND_COB'},
                itf: {campo: 'f', tab: 'IND_FAT'}};
// segmento da folha: o da unidade dona dela; supervisão com null na planilha herda o da gerência (premissa de 30/11)
const segmentoDe = (PL, gc, sv) => ((sv ? PL.escopos[sv] : null) || PL.escopos[gc] || null);
/* segmento que vale para UMA linha da planilha (KO, 11/12/2026: "no ICS, os supervisores e as rotas são sempre
   iguais ao gerente", R-ESC-15): o ICS GC usa o da GERÊNCIA em qualquer folha; os outros programas, o da folha.
   Sem segmento na gerência, o da folha. Recriado aqui, sem nenhuma função do front. */
const PROGS_SEG_GC = ['ICS GC'];
const segDaLinha = (l, segFolha, segGc) => PROGS_SEG_GC.includes(l.programa) && segGc ? segGc : segFolha;

/* itens de cada folha, na ordem em que o Caderno os desenha: um cartão por par fonte+chave, com os programas do
   escopo como selos, os 5 macros de volume na frente (R-VOL-04) e o resto pelo 1º programa e pela ordem da planilha.
   Sem a planilha, a lista fixa de antes de 30/11/2026 (é o que o caderno.js também faz). */
function itensFolha(P, tipo, rotasEscopo, nodo, PL, gc, sv){
  if(!PL){
    if(tipo === 'vol'){
      const disp = k => rotasEscopo.some(r => { const b = bloco(nodo, r, k); return b && !b.unavailable; });
      return [...(P.GROUPS.VOLUME || []), ...Object.keys(P.VOLUME_EXTRA || {}).filter(disp)]
        .map(k => ({fonte: 'ind', chave: k, tipo: 'VOLUME', progs: []}));
    }
    const cob = [...(P.GROUPS.ICS_GC || []), ...(P.GROUPS.NOVOS_NEG || []), ...(P.GROUPS.INCENTIVO || [])];
    return [...new Set(cob)].filter(k => !FORA_COB.includes(k))
      .map(k => ({fonte: 'ind', chave: k, tipo: 'COBERTURA', progs: []}));
  }
  const cargo = sv ? 'SUPERVISOR' : 'GERENTE COMERCIAL', seg = segmentoDe(PL, gc, sv), segGc = segmentoDe(PL, gc, '');
  const pos = p => { const i = PL.ordemProgramas.indexOf(p); return i < 0 ? PL.ordemProgramas.length : i; };
  const mapa = new Map();
  PL.itens.forEach((l, i) => {
    if(l.cargo !== cargo && l.cargo !== 'TODOS') return;
    if(l.segmento !== segDaLinha(l, seg, segGc) && l.segmento !== 'TODOS') return;
    const id = l.fonte + '|' + l.chave;
    if(!mapa.has(id)) mapa.set(id, {fonte: l.fonte, chave: l.chave, tipo: l.tipo, i, progs: []});
    const c = mapa.get(id);
    if(!c.progs.includes(l.programa)) c.progs.push(l.programa);
  });
  const todos = [...mapa.values()];
  for(const c of todos) c.progs.sort((a, b) => pos(a) - pos(b));
  const macros = P.GROUPS.VOLUME || [];
  const mac = c => c.fonte === 'ind' ? macros.indexOf(c.chave) : -1;
  const peso = c => mac(c) >= 0 ? mac(c) : macros.length + pos(c.progs[0]);
  const ord = (a, b) => peso(a) - peso(b) || a.i - b.i;
  const dos = t => todos.filter(c => c.tipo === t).sort(ord);
  return tipo === 'vol' ? [...dos('VOLUME'), ...dos('FATURAMENTO')] : dos('COBERTURA');
}
// selo esperado de um cartão: os programas do escopo, na ordem, com o rótulo curto
const seloDe = cart => cart.progs.map(p => PROGRAMAS[p] || p).join(' · ');

/* unidades e rotas do escopo, pela regra do item 8 e pelos rótulos da R-BO-07: no nível Gerência, todas as
   supervisões do payload (inclusive a oculta SV.G3.3), menos a das rotas ocultas das EV*, com o código e o primeiro
   nome do supervisor — e a que só tem rotas Neutraliza vira "Neutraliza · <rotas>", por último. No nível Supervisão,
   as rotas dela sem as virtuais, com o primeiro nome do consultor.
   A ORDEM das rotas dentro de cada conjunto é a do payload: a soma de float tem de ser a mesma do front. */
function ordemNatural(a, b){
  const x = String(a).toUpperCase().match(/\d+|\D+/g) || [], y = String(b).toUpperCase().match(/\d+|\D+/g) || [];
  for(let i = 0; i < Math.min(x.length, y.length); i++){
    const nx = /^\d/.test(x[i]), ny = /^\d/.test(y[i]);
    if(nx && ny){ if(Number(x[i]) !== Number(y[i])) return Number(x[i]) - Number(y[i]); continue; }
    if(nx !== ny) return nx ? -1 : 1;
    if(x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  }
  return x.length - y.length || (a < b ? -1 : a > b ? 1 : 0);
}
const titulo = s => String(s == null ? '' : s).toLowerCase().replace(/(^|\s)\S/g, m => m.toUpperCase());
const primeiroNome = s => { const n = String(s == null ? '' : s).trim();
  return !n || /SEM\s+VENDEDOR/i.test(n) ? 'Sem vendedor' : titulo(n.split(/\s+/)[0]); };

function escopoDe(P, escopo){
  const D = P.DATA || {}, gc = escopo.gc, evs = new Set(P.EVENTUAIS_ROTAS || []);
  const svs = Object.keys(D[gc] || {});
  const rotasSv = s => Object.keys((D[gc] || {})[s] || {});
  if(escopo.nivel === 'sv'){
    const rotas = rotasSv(escopo.sv);
    return {rotasEscopo: rotas, unidades: rotas.filter(r => !ehVirtual(P, r)).sort(ordemNatural)
      .map(r => ({cod: r, rotulo: `${r} · ${primeiroNome((D[gc][escopo.sv][r] || {}).consultor)}`, rotas: [r]}))};
  }
  const uteis = svs.filter(s => rotasSv(s).length && !rotasSv(s).every(r => evs.has(r))).sort(ordemNatural);
  // a mesma pergunta do svsComFolha, uma definição só neste arquivo (a supervisão continua sendo LINHA da folha
  // da gerência, mesmo sem folha própria)
  const soNeutra = s => soNeutraliza(P, gc, s);
  const linha = s => soNeutra(s)
    ? {cod: s, neutraliza: true, rotas: rotasSv(s),
       rotulo: 'Neutraliza · ' + rotasSv(s).filter(r => !ehVirtual(P, r)).sort(ordemNatural).join(', ')}
    : {cod: s, rotas: rotasSv(s), rotulo: `${s} · ${primeiroNome((P.NOME_SUPERVISOR || {})[s])}`};
  return {rotasEscopo: svs.flatMap(rotasSv),
    unidades: [...uteis.filter(s => !soNeutra(s)), ...uteis.filter(soNeutra)].map(linha)};
}

/* soma de um indicador num conjunto de rotas, do jeito mais direto possível (null = nenhuma rota tem o indicador) */
function soma(P, nodo, k, rotas){
  const fech = !!P.FECHAMENTO, T = P.TOTAL_DIAS_UTEIS;
  let meta = 0, real = 0, tend = 0, mdia = null, n = 0;
  for(const r of rotas){
    const b = bloco(nodo, r, k);
    if(!b || b.unavailable) continue;
    n++; meta += b.meta || 0; real += b.real || 0;
    if(b.tendencia != null) tend += b.tendencia || 0;
    if(b.metaDia != null) mdia = (mdia || 0) + b.metaDia;
  }
  if(!n) return null;
  const vol = (P.GROUPS.VOLUME || []).includes(k) || Object.keys(P.VOLUME_EXTRA || {}).includes(k);
  const gap = Math.max(0, Math.ceil(meta * P.DIA_HOJE / T) - real);
  return {meta, real, n,
    tend: fech ? null : tend,
    pctTend: (!fech && meta) ? Math.round(tend / meta * 100) : null,
    // meta do dia: volume = soma das rotas; cobertura = a conta da caixa dos cards (gap, ou teto(Meta / dias úteis))
    mdia: fech ? null : vol ? mdia : (gap > 0 ? gap : (meta ? Math.ceil(meta / T) : 0))};
}
/* soma de um ITEM da planilha (chave CADERNO_ITENS) num conjunto de rotas, recontada aqui: índice pelo NOME na
   tabela da própria chave, `null` na rota não soma e não vira 0, e nenhuma rota com valor = null ("sem dado").
   A forma devolvida é a do `soma` acima, para a conferência das células ser a mesma. */
function somaItem(P, cart, rotas){
  const f = FONTES[cart.fonte], C = P.CADERNO_ITENS;
  if(!f || !C || !C.ROTAS || !Array.isArray(C[f.tab])) return null;
  const i = C[f.tab].indexOf(cart.chave);
  if(i < 0) return null;
  const fech = !!P.FECHAMENTO, T = P.TOTAL_DIAS_UTEIS, vol = cart.tipo === 'VOLUME';
  let meta = 0, real = 0, tend = 0, mdia = null, n = 0;
  for(const r of rotas){
    const x = (C.ROTAS[r] || {})[f.campo];
    const par = Array.isArray(x) ? x[i] : undefined;
    if(par == null) continue;
    n++; meta += par[0] || 0; real += par[1] || 0;
    if(vol){
      if(par[4] != null) tend += par[4];
      if(par[3] != null) mdia = (mdia || 0) + par[3];
    }
  }
  if(!n) return null;
  const gap = Math.max(0, Math.ceil(meta * P.DIA_HOJE / T) - real);
  return {meta, real, n,
    tend: fech || !vol ? null : tend,
    pctTend: (!fech && vol && meta) ? Math.round(tend / meta * 100) : null,
    // volume: soma das rotas; cobertura e faturamento: a conta da caixa dos cards; faturamento não tem meta do dia
    mdia: fech || cart.tipo === 'FATURAMENTO' ? null
      : vol ? mdia : (gap > 0 ? gap : (meta ? Math.ceil(meta / T) : 0))};
}
// a soma de um cartão, venha ele do painel ('ind') ou da chave CADERNO_ITENS
const somaCart = (P, nodo, cart, rotas) =>
  cart.fonte === 'ind' ? soma(P, nodo, cart.chave, rotas) : somaItem(P, cart, rotas);

/* Pré-v.: índice pelo NOME do indicador na tabela de índice da própria chave. null na rota não soma;
   nenhuma rota com valor = null (célula vazia). */
function somaChave(P, chave, campo, k, rotas){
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

/* ---------- formato (as mesmas regras do Caderno, recriadas aqui) ---------- */
const arred = (n, c) => { const f = Math.pow(10, c), r = Math.round((n || 0) * f) / f; return r === 0 ? 0 : r; };
const br = (n, c) => n.toLocaleString('pt-BR', {minimumFractionDigits: c, maximumFractionDigits: c});
const num = (n, c) => br(arred(n, c), c);
const pctTxt = (cima, baixo, c) => !baixo ? '—' : num(cima / baixo * 100, c) + '%';

/* As colunas do cartão, na ordem (a R. M.A saiu em 09/12/2026, KO; a Plan. Dia em 27/11/2026). */
const COLUNAS = {vol: ['Unid.', 'Meta', 'Real', 'Dif', '%', 'Tend. %', 'Pré-v.', 'Meta dia'],
                 cob: ['Unid.', 'Meta', 'Real', 'Dif', '%', 'Ritmo', 'Pré-v.', 'Meta dia']};
/* O rodapé novo (09/12/2026): sem a definição da R. M.A e com a da pré-venda do PR #78 (R-BO-06, 07/12/2026). */
const DEFINICOES = 'Dif = Real − Meta · % = Real ÷ Meta, sem o online (caderno matinal) · ' +
  'Ritmo = % ÷ ritmo esperado · Pré-v. = último dia com faturamento antes de hoje. ' +
  'Item em mais de um grupo aparece uma vez, com todos os selos.';

/* Antes x depois contra uma main com a coluna R. M.A: tira dela, num resultado do montaCaderno ou do cadernoCompleto
   de ANTES (já passado por JSON), a coluna 'ma' do `colunas` de cada folha e a célula correspondente de cada linha
   (`cels`; na linha "sem meta" a R. M.A também era a 1ª célula). Nada mais é tocado: o que sobra tem de ser igual ao
   de agora, byte a byte. Devolve o próprio objeto. */
function tiraRma(x){
  const anda = (o, im) => {
    if(Array.isArray(o)){ o.forEach(y => anda(y, im)); return; }
    if(!o || typeof o !== 'object') return;
    let i = im;
    if(Array.isArray(o.colunas)){
      const j = o.colunas.findIndex(c => c && (c.chave === 'ma' || c === 'R. M.A'));
      if(j >= 0){ o.colunas.splice(j, 1); i = j - 1; }
    }
    if(i != null && i >= 0 && Array.isArray(o.cels)) o.cels.splice(i, 1);
    for(const k of Object.keys(o)) if(k !== 'cels') anda(o[k], i);
  };
  anda(x, null);
  return x;
}

/* O mesmo para o HTML do #cadFolhas (antes x depois de TELA contra uma main com a R. M.A): tira a célula e o
   cabeçalho de classe "ma" (cartão e placar do vendedor), a <col class="cadCvC-ma"> do placar, as <colgroup> do
   cartão (as larguras em % se redistribuem de propósito quando uma coluna sai: a conta é a mesma, colunas(), e a
   geometria tem os testes dela) e troca o rodapé antigo pelo novo. Aplicar NOS DOIS LADOS. */
const DEF_ANTIGA = 'Ritmo = % ÷ ritmo esperado · R. M.A = real do mês anterior inteiro · Pré-v. = último dia útil fechado.';
const DEF_NOVA = 'Ritmo = % ÷ ritmo esperado · Pré-v. = último dia com faturamento antes de hoje.';
const semRmaHtml = h => String(h)
  .replace(/<t([hd])( scope="col")? class="ma">[^<]*<\/t\1>/g, '')
  .replace(/<col class="cadCvC-ma">/g, '')
  .replace(/<table class="cadTab"><colgroup>.*?<\/colgroup>/g, '<table class="cadTab">')
  .split(DEF_ANTIGA).join(DEF_NOVA);

/* ---------- leitura da tela ----------
   Uma entrada por FOLHA A4 desenhada (o layout em cartões pode precisar de mais de uma folha por tipo). */
const LE_CAD = () => [...document.querySelectorAll('#cadFolhas .cadFolha')].map(f => ({
  tipo: f.dataset.folha,
  parte: Number(f.dataset.parte),
  titulo: f.querySelector('.cadTit').textContent,
  escopo: f.querySelector('.cadEsc').textContent,
  caixaTipo: f.querySelector('.cadTipo').textContent,
  pace: f.querySelector('.cadPace b').textContent,
  apoio: [...f.querySelectorAll('.cadApoio > span')].map(s => s.textContent),
  linhasGrade: Number(getComputedStyle(f).getPropertyValue('--cad-linhas')),
  pagina: (f.querySelector('.cadPg') || {}).textContent || '',
  notas: [...f.querySelectorAll('.cadNota')].map(n => n.textContent),
  // as colunas da folha = as do 1º cartão de item (o de Reversão, Venda Zero, tem colunas próprias)
  colunas: [...((f.querySelector('.cadCart:not(.cadCartRev)') || {querySelectorAll: () => []}).querySelectorAll('thead th'))].map(t => t.textContent),
  definicoes: (f.querySelector('.cadDef') || {}).textContent || '',
  cartoes: [...f.querySelectorAll('.cadCart')].map(c => ({
    k: c.dataset.k,
    rev: c.classList.contains('cadCartRev'),
    colsRev: c.classList.contains('cadCartRev') ? [...c.querySelectorAll('thead th')].map(t => t.textContent) : null,
    novaLinha: getComputedStyle(c).gridColumnStart === '1',
    rotulo: c.querySelector('.cadNome').textContent,
    selo: (c.querySelector('.cadSelo') || {}).textContent || '',
    tag: (c.querySelector('.cadCartTit .cadTag') || {}).textContent || '',
    situacao: (() => { const s = c.querySelector('.cadSit');
      return !s ? '' : s.classList.contains('cadAtras') ? 'atras' : 'ritmo'; })(),
    pct: c.querySelector('.cadCartPct').textContent,
    linhas: [...c.querySelectorAll('tbody tr')].map(tr => ({
      cod: tr.querySelector('th').textContent,
      tot: tr.classList.contains('tot'),
      neutraliza: tr.classList.contains('neu'),
      semMeta: !!tr.querySelector('td.cadSemMeta'),
      // "sem dado" (item da planilha sem nenhuma rota com valor) x "sem meta" (indicador do painel indisponível)
      semDado: (tr.querySelector('td.cadSemMeta') || {}).textContent === 'sem dado',
      atras: !!tr.querySelector('td.pct.atras'),
      cels: [...tr.querySelectorAll('td')].map(td => ({txt: td.textContent, cls: td.className})),
    })),
  })),
}));

/* Geometria da folha, só no navegador: nada cortado e nada transbordando. */
const LE_GEO = () => [...document.querySelectorAll('#cadFolhas .cadFolha')].map(f => {
  const rf = f.getBoundingClientRect(), rod = f.querySelector('.cadRod').getBoundingClientRect();
  const carts = [...f.querySelectorAll('.cadCart')];
  const cortes = [], alturas = [];
  let estoura = 0, fundo = 0, menorFonte = 99;
  for(const c of carts){
    const rc = c.getBoundingClientRect();
    alturas.push(Math.round(rc.height * 10) / 10);
    fundo = Math.max(fundo, rc.bottom);
    if(c.scrollHeight > c.clientHeight + 0.5) estoura++;
    for(const el of c.querySelectorAll('*'))
      if(el.textContent) menorFonte = Math.min(menorFonte, parseFloat(getComputedStyle(el).fontSize));
    for(const cel of c.querySelectorAll('th, td'))
      if(cel.scrollWidth > cel.clientWidth + 0.5) cortes.push([c.dataset.k, cel.className, cel.textContent]);
  }
  return {tipo: f.dataset.folha, parte: Number(f.dataset.parte), cartoes: carts.length, estoura, cortes, menorFonte,
    alturas: [...new Set(alturas)], larg: Math.round(rf.width),
    sobreRodape: fundo > rod.top + 0.5, transborda: fundo > rf.bottom + 0.5,
    rodapeDentro: rod.bottom <= rf.bottom + 0.5};
});

/* ---------- a linha de Reversão (Venda Zero; KO, 15/12/2026) ----------
   Recontagem INDEPENDENTE: o cartão existe só fora do fechamento e com a Venda Zero em alguma rota do escopo; é o
   ÚLTIMO da última folha de Cobertura, começa numa linha nova da grade (abaixo das coberturas) e vai para uma folha
   própria só quando não cabe; colunas Unid. · Meta · Real · Reverter · %, com TOTAL + as unidades da folha.
   Reverter = teto(Real − Meta), nunca negativo (o gap invertido do agrega); % = Real ÷ Meta, 1 casa. */
const COLUNAS_REV = ['Unid.', 'Meta', 'Real', 'Reverter', '%'];
const REV_K = 'VENDAZERO';
function confereReversao(P, nodo, folhas, unidades, rotasEscopo, onde){
  const cob = folhas.filter(f => f.tipo === 'cob');
  const revs = cob.flatMap((f, i) => f.cartoes.map((c, j) => ({c, i, j, n: f.cartoes.length})).filter(x => x.c.rev));
  const tot = soma(P, nodo, REV_K, rotasEscopo);
  if(P.FECHAMENTO || !tot){
    assert.equal(revs.length, 0, `${onde}: sem Venda Zero no escopo (ou fechamento), sem o cartão de Reversão`);
    return null;
  }
  assert.equal(revs.length, 1, `${onde}: um cartão de Reversão`);
  const {c, i, j, n} = revs[0];
  assert.equal(i, cob.length - 1, `${onde}: a Reversão na última folha de Cobertura`);
  assert.equal(j, n - 1, `${onde}: a Reversão é o último cartão`);
  assert.equal(c.k, REV_K);
  assert.equal(c.rotulo, 'VENDA ZERO');
  assert.equal(c.selo, 'Reversão');
  assert.equal(c.novaLinha, true, `${onde}: a Reversão começa numa linha nova da grade`);
  assert.deepEqual(c.colsRev, COLUNAS_REV, `${onde}: as colunas da Reversão`);
  // folha própria só quando não cabia: os itens da folha anterior + a casa vazia + ela passariam do limite
  const porFolha = cob[i].linhasGrade * 2, antes = i > 0 ? cob[i - 1].cartoes.length : 0;
  const folhaPropria = n === 1;
  if(folhaPropria) assert.ok(antes + antes % 2 + 1 > porFolha, `${onde}: a Reversão foi para outra folha sem precisar`);
  else assert.ok((n - 1) + (n - 1) % 2 + 1 <= porFolha, `${onde}: a Reversão passou do limite da folha`);
  assert.deepEqual(c.linhas.map(l => l.cod), ['TOTAL', ...unidades.map(u => u.rotulo)], `${onde}: linhas da Reversão`);
  let celulas = 0;
  const confere = (l, rotas, quem) => {
    const s = soma(P, nodo, REV_K, rotas);
    if(!s){ assert.ok(l.semMeta, `${onde}/Reversão/${quem}: "sem meta" sem a Venda Zero`); return null; }
    const gap = Math.max(0, Math.ceil(s.real - s.meta));
    assert.deepEqual(l.cels.map(x => x.txt), [num(s.meta, 0), num(s.real, 0), num(gap, 0), pctTxt(s.real, s.meta, 1)],
      `${onde}/Reversão/${quem}: Meta · Real · Reverter · %`);
    assert.equal(l.atras, gap > 0, `${onde}/Reversão/${quem}: % em fundo preto com algo a reverter`);
    celulas += 4;
    return {s, gap};
  };
  const t = confere(c.linhas[0], rotasEscopo, 'TOTAL');
  unidades.forEach((u, k) => confere(c.linhas[k + 1], u.rotas, u.cod));
  assert.equal(c.situacao, t.gap > 0 ? 'atras' : 'ritmo', `${onde}/Reversão: caixa de situação`);
  assert.equal(c.pct, pctTxt(t.s.real, t.s.meta, 1), `${onde}/Reversão: % do cartão`);
  return {folhaPropria, celulas, reverter: t.gap};
}
/* montaCaderno sem o cartão de Reversão (para as conferências que são só dos itens): a folha que só tinha ele sai e
   as partes das folhas de Cobertura são renumeradas. */
function semRev(m){
  const x = JSON.parse(JSON.stringify(m));
  const cob = x.folhas.filter(f => f.tipo === 'cob').map(f => ({...f, cartoes: f.cartoes.filter(c => !c.rev)}))
    .filter((f, i, xs) => f.cartoes.length || xs.length === 1);
  const todas = x.folhas.filter(f => f.tipo === 'cob');
  if(cob.length < todas.length) cob[cob.length - 1].notas = todas[todas.length - 1].notas;
  cob.forEach((f, i) => { f.parte = i + 1; f.partes = cob.length; });
  x.folhas = [...x.folhas.filter(f => f.tipo !== 'cob'), ...cob];
  return x;
}

/* cadernoCompleto sem o cartão de Reversão: cada folha sem ele, a folha que só tinha ele sai e as partes de cada
   conjunto (nível, supervisão, tipo) são renumeradas */
function semRevCompleto(lista){
  const xs = JSON.parse(JSON.stringify(lista)).map(x => ({...x, folha: {...x.folha,
    cartoes: x.folha.cartoes.filter(c => !c.rev)}}));
  const fica = xs.filter((x, i) => x.folha.cartoes.length || !xs.some((y, j) => j !== i && y.nivel === x.nivel &&
    y.sv === x.sv && y.tipo === x.tipo && y.folha.cartoes.length));
  const grupos = {};
  xs.forEach(x => { if(!fica.includes(x)){ const g = fica.filter(y => y.nivel === x.nivel && y.sv === x.sv && y.tipo === x.tipo);
    g[g.length - 1].folha.notas = x.folha.notas; } });
  fica.forEach(x => (grupos[`${x.nivel}|${x.sv}|${x.tipo}`] = grupos[`${x.nivel}|${x.sv}|${x.tipo}`] || []).push(x));
  Object.values(grupos).forEach(g => g.forEach((x, i) => { x.folha.parte = i + 1; x.folha.partes = g.length; }));
  return fica;
}
/* HTML do #cadFolhas sem o cartão de Reversão (antes x depois contra fronts de antes dele). Só serve quando ele coube
   na última folha de Cobertura (o teste confere que nada mais sobrou dele). */
const semRevHtml = h => String(h).replace(/<article class="cadCart cadCartRev"[\s\S]*?<\/article>/g, '');

/* ---------- supervisões com folha própria (R-BO-12) ----------
   Recontagem INDEPENDENTE, do payload: a supervisão só de rotas ocultas das EV* nunca foi uma supervisão de
   verdade, e a só de rotas Neutraliza passou a viver apenas na linha "Neutraliza · <rotas>" da folha da gerência
   (decisão da Karen, 27/11/2026). As virtuais não contam. */
function soEventual(P, gc, sv){
  const rs = Object.keys(((P.DATA || {})[gc] || {})[sv] || {});
  return rs.length > 0 && rs.every(r => (P.EVENTUAIS_ROTAS || []).includes(r));
}
function soNeutraliza(P, gc, sv){
  const rs = Object.keys(((P.DATA || {})[gc] || {})[sv] || {}).filter(r => !ehVirtual(P, r));
  return rs.length > 0 && rs.every(r => (P.NEUTRALIZA_ROTAS || []).includes(r));
}
const svsComFolha = (P, gc) => Object.keys((P.DATA || {})[gc] || {})
  .filter(sv => Object.keys(P.DATA[gc][sv] || {}).length && !soEventual(P, gc, sv) && !soNeutraliza(P, gc, sv))
  .sort(ordemNatural);
const svsSoNeutraliza = (P, gc) => Object.keys((P.DATA || {})[gc] || {})
  .filter(sv => soNeutraliza(P, gc, sv)).sort(ordemNatural);

/* (k) A composição do caderno em PDF de uma gerência, lida do próprio navegador (CAD.paginas()) e conferida
   contra a recontagem acima. Devolve uma linha de resumo (só contagens e códigos). */
async function confereComposicaoPdf(page, P, gc, onde){
  const r = await page.evaluate(() => {
    const {pags} = CAD.paginas();
    return {pags: pags.map(p => [p.nivel, p.sv, p.tipo, p.folha.parte, p.folha.partes]),
      gc: pags.length ? pags[0].gc : ''};
  });
  assert.equal(r.gc, gc, `${onde}: o PDF é o da gerência do seletor`);
  const svs = svsComFolha(P, gc);
  // os CONJUNTOS de folhas, na ordem: Gerência (Volume, Cobertura) e, depois, cada supervisão com folha
  const escopos = [...new Set(r.pags.map(p => `${p[0]}|${p[1]}|${p[2]}`))];
  const esperado = ['gc||vol', 'gc||cob', ...svs.flatMap(sv => [`sv|${sv}|vol`, `sv|${sv}|cob`])];
  assert.deepEqual(escopos, esperado, `${onde}: 2 + 2 x ${svs.length} conjuntos de folhas, na ordem`);
  assert.equal(escopos.length, 2 + 2 * svs.length, `${onde}: 2 + 2N conjuntos de folhas`);
  // nenhuma folha de supervisão só de Neutraliza
  const neu = svsSoNeutraliza(P, gc);
  for(const sv of neu) assert.ok(!r.pags.some(p => p[1] === sv),
    `${onde}: a supervisão ${sv} (só Neutraliza) não pode ter folha própria`);
  // o número de páginas = a soma das partes de cada conjunto
  for(const e of esperado){
    const minhas = r.pags.filter(p => `${p[0]}|${p[1]}|${p[2]}` === e);
    assert.deepEqual(minhas.map(p => p[3]), minhas.map((p, i) => i + 1), `${onde}/${e}: as partes em ordem`);
    assert.ok(minhas.every(p => p[4] === minhas.length), `${onde}/${e}: partes = ${minhas.length}`);
  }
  return {onde, gc, svsComFolha: svs.length, soNeutraliza: neu.join(', '), escopos: escopos.length,
    paginas: r.pags.length};
}

/* ---------- conferência de um escopo ---------- */
/* Devolve uma linha de resumo (só contagens e códigos) e falha em qualquer divergência. */
async function confereCaderno(page, P, escopo, onde, dirJs){
  // a planilha de segmentacao (R-BO-08) e lida do MESMO arquivo que o navegador le; sem `dirJs`, a lista fixa
  const PL = dirJs ? lePlanilha(dirJs) : null;
  const folhas = await page.evaluate(LE_CAD);
  const geo = await page.evaluate(LE_GEO);
  assert.ok(folhas.length >= 2, `${onde}: pelo menos a folha de Volume e a de Cobertura (${folhas.length})`);

  const nodo = indices(P);
  const {unidades, rotasEscopo} = escopoDe(P, escopo);
  const dentro = new Set(unidades.flatMap(u => u.rotas));
  const fora = rotasEscopo.filter(r => !dentro.has(r));
  const foraEv = fora.filter(r => (P.EVENTUAIS_ROTAS || []).includes(r));
  const foraVirt = fora.filter(r => !(P.EVENTUAIS_ROTAS || []).includes(r) && ehVirtual(P, r));
  const res = {onde, unidades: unidades.length, fora: fora.length, folhas: folhas.length, cartoes: 0, celulas: 0,
    notas: 0, trapDif: 0, trapPct: 0, trapRitmo: 0, vazias: 0, atras: 0,
    grade: folhas.map(f => f.linhasGrade).join('/')};

  // as folhas de cada tipo, na ordem: primeiro todas as de Volume, depois todas as de Cobertura
  const tipos = [...new Set(folhas.map(f => f.tipo))];
  assert.deepEqual(tipos, ['vol', 'cob'], `${onde}: Volume e depois Cobertura`);
  assert.deepEqual(folhas.map(f => f.tipo), [...folhas].sort((a, b) =>
    (a.tipo === 'cob') - (b.tipo === 'cob')).map(f => f.tipo), `${onde}: as folhas de um tipo ficam juntas`);

  // (k) a linha de Reversão (Venda Zero, 15/12/2026): um cartão no FIM da folha de Cobertura, numa linha nova da grade
  res.rev = confereReversao(P, nodo, folhas, unidades, rotasEscopo, onde);

  for(const tipo of tipos){
    // o cartão de Reversão já foi conferido: daqui para baixo, só os itens (a folha que só tinha ele sai)
    const todas = folhas.filter(f => f.tipo === tipo).map(f => ({...f, cartoes: f.cartoes.filter(c => !c.rev)}));
    const minhas = todas.filter((f, i, xs) => f.cartoes.length || xs.length === 1);
    // a nota do resíduo vai na última folha: se ela era a da Reversão sozinha, a conferência a lê na anterior
    if(minhas.length < todas.length) minhas[minhas.length - 1] = {...minhas[minhas.length - 1], notas: todas[todas.length - 1].notas};
    const ks = itensFolha(P, tipo, rotasEscopo, nodo, PL, escopo.gc, escopo.nivel === 'sv' ? escopo.sv : '');
    // (quebra) a 1ª folha é preenchida até o limite e só o que passa vai para a seguinte
    const porFolha = minhas[0].linhasGrade * 2;
    assert.deepEqual(minhas.map(f => f.parte), minhas.map((f, i) => i + 1), `${onde}/${tipo}: as partes em ordem`);
    assert.equal(minhas.length, Math.max(1, Math.ceil(ks.length / porFolha)),
      `${onde}/${tipo}: ${ks.length} cartões em folhas de ${porFolha}`);
    minhas.forEach((f, i) => {
      const esperados = ks.slice(i * porFolha, (i + 1) * porFolha).length;
      assert.equal(f.cartoes.length, esperados, `${onde}/${tipo}: cartões da folha ${i + 1}`);
      assert.equal(f.pagina.split(' ')[1].split(' ')[0], `${i + 1}/${minhas.length + (res.rev && res.rev.folhaPropria && tipo === 'cob' ? 1 : 0)}`,
        `${onde}/${tipo}: "${f.pagina}" na folha ${i + 1}`);
      assert.ok(f.pagina.startsWith(escopo.nivel === 'gc' ? 'GC ' : 'SV '), `${onde}/${tipo}: sigla "${f.pagina}"`);
    });
    const cartoes = minhas.flatMap(f => f.cartoes);
    assert.deepEqual(cartoes.map(c => c.k), ks.map(x => x.chave),
      `${onde}/${tipo}: um cartão por par fonte+chave, na ordem dos programas`);
    if(PL) assert.deepEqual(cartoes.map(c => c.selo), ks.map(seloDe),
      `${onde}/${tipo}: o selo de cada cartão = os programas da planilha naquele escopo`);
    res.cartoes += cartoes.length;
    // (i) tags de segmento: só os dois itens da tabela
    for(const c of cartoes) assert.equal(c.tag, TAGS[c.k] || '', `${onde}/${tipo}/${c.k}: tag de segmento`);
    // a nota do resíduo sai só na ÚLTIMA folha daquele tipo
    minhas.slice(0, -1).forEach((f, i) => assert.deepEqual(f.notas, [],
      `${onde}/${tipo}: a nota do resíduo só na última folha (folha ${i + 1})`));
    const notas = minhas[minhas.length - 1].notas;
    // (d) as colunas da folha, na ordem: a R. M.A saiu em 09/12/2026 (KO)
    for(const f of minhas){
      assert.deepEqual(f.colunas, COLUNAS[tipo], `${onde}/${tipo}: as colunas (sem a R. M.A)`);
      assert.ok(f.definicoes.startsWith(DEFINICOES), `${onde}/${tipo}: o rodapé das definições`);
    }
    res.notas += notas.length;

    cartoes.forEach((c, i) => {
      const cart = ks[i], k = cart.chave;
      // o faturamento (B2B em R$) sai na folha de Volume, inteiro, e nao esta na PRE_VENDA
      const fat = cart.tipo === 'FATURAMENTO', ehVol = cart.tipo === 'VOLUME';
      const casas = ehVol ? 1 : 0, campo = fat ? null : (ehVol ? 'v' : 'c');
      const valor = n => fat ? 'R$ ' + br(arred(n, 0), 0) : num(n, casas);
      // (a)/(f)/(g): o TOTAL é a PRIMEIRA linha e as unidades vêm depois, na ordem, com os rótulos da R-BO-07
      assert.deepEqual(c.linhas.map(l => l.cod), ['TOTAL', ...unidades.map(u => u.rotulo)],
        `${onde}/${tipo}/${k}: TOTAL primeiro e as unidades na ordem`);
      assert.equal(c.linhas[0].tot, true, `${onde}/${tipo}/${k}: a 1ª linha é a do TOTAL`);
      assert.deepEqual(c.linhas.slice(1).map(l => l.neutraliza), unidades.map(u => !!u.neutraliza),
        `${onde}/${tipo}/${k}: a linha Neutraliza`);

      const confere = (l, rotas, quem) => {
        const s = somaCart(P, nodo, cart, rotas);
        const pv = campo && somaChave(P, 'PRE_VENDA', campo, k, rotas);
        const c2 = l.cels;
        // (d) Pré-v.: soma pelo índice do nome, mesmo na linha sem o indicador
        if(l.semMeta){
          // sem o indicador: "sem meta" (cinco colunas) | Pré-v. | Dia vazia
          assert.equal(s, null, `${onde}/${tipo}/${k}/${quem}: "sem meta"/"sem dado" só sem o dado`);
          // item da planilha sem nenhuma rota com valor = "sem dado" (nunca "sem meta", que é do painel)
          assert.equal(!!l.semDado, cart.fonte !== 'ind', `${onde}/${tipo}/${k}/${quem}: "sem dado" é dos itens`);
          assert.equal(c2.length, 3, `${onde}/${tipo}/${k}/${quem}: 3 células na linha sem meta`);
          assert.equal(c2[1].txt, pv == null ? '' : num(pv, casas), `${onde}/${tipo}/${k}/${quem}: Pré-v.`);
          assert.equal(c2[2].txt, '', `${onde}/${tipo}/${k}/${quem}: Dia vazia`);
          res.vazias++; res.celulas += 3;
          return s;
        }
        assert.ok(s, `${onde}/${tipo}/${k}/${quem}: linha com números sem o indicador no payload`);
        assert.equal(c2.length, 7, `${onde}/${tipo}/${k}/${quem}: 7 colunas de número`);
        res.celulas += 7;
        assert.equal(c2[5].txt, pv == null ? '' : num(pv, casas), `${onde}/${tipo}/${k}/${quem}: Pré-v.`);
        assert.equal(c2[0].txt, valor(s.meta), `${onde}/${tipo}/${k}/${quem}: Meta`);
        assert.equal(c2[1].txt, valor(s.real), `${onde}/${tipo}/${k}/${quem}: Real`);
        // (c) Dif e %: dos valores CRUS, arredondados só no fim
        const dif = arred(s.real - s.meta, casas);
        assert.equal(c2[2].txt, fat ? valor(dif) : br(dif, casas), `${onde}/${tipo}/${k}/${quem}: Dif`);
        assert.equal(/\bneg\b/.test(c2[2].cls), dif < 0, `${onde}/${tipo}/${k}/${quem}: classe neg`);
        assert.equal(c2[3].txt, pctTxt(s.real, s.meta, 1), `${onde}/${tipo}/${k}/${quem}: %`);
        // quantas células a conta ERRADA mudaria (prova de que a ordem do arredondamento importa)
        if(Math.abs(dif - (arred(s.real, casas) - arred(s.meta, casas))) > 1e-9) res.trapDif++;
        if(s.meta && pctTxt(s.real, s.meta, 1) !== pctTxt(arred(s.real, casas), arred(s.meta, casas), 1)) res.trapPct++;
        // (h) ATRÁS pelos valores CRUS: Tend. % no volume, Ritmo na cobertura
        const ritmoCru = (!s.meta || !P.PACE_ONTEM_PCT) ? null : s.real / s.meta / (P.PACE_ONTEM_PCT / 100) * 100;
        const atras = P.FECHAMENTO || !s.meta ? null
          : ehVol ? (s.tend == null ? null : s.tend / s.meta * 100 < 100)
          : (ritmoCru == null ? null : ritmoCru < 100);
        assert.equal(l.atras, atras === true, `${onde}/${tipo}/${k}/${quem}: % em fundo preto`);
        if(l.atras) res.atras++;
        if(ehVol){
          assert.equal(c2[4].txt, P.FECHAMENTO || s.pctTend == null ? '—' : s.pctTend + '%',
            `${onde}/${tipo}/${k}/${quem}: Tend. %`);
        } else {
          // (e) Ritmo dos valores crus, nunca do % já arredondado
          const esperado = P.FECHAMENTO || ritmoCru == null ? '—' : num(ritmoCru, 0) + '%';
          assert.equal(c2[4].txt, esperado, `${onde}/${tipo}/${k}/${quem}: Ritmo`);
          if(s.meta && P.PACE_ONTEM_PCT && !P.FECHAMENTO &&
             esperado !== num(Math.round(s.real / s.meta * 100) / (P.PACE_ONTEM_PCT / 100), 0) + '%') res.trapRitmo++;
        }
        // o faturamento (B2B em R$) não tem meta do dia: a célula fica VAZIA, não '—'
        assert.equal(c2[6].txt, fat ? '' : (s.mdia == null ? '—' : num(s.mdia, casas)),
          `${onde}/${tipo}/${k}/${quem}: Dia`);
        return {s, atras};
      };

      const tot = confere(c.linhas[0], rotasEscopo, 'TOTAL');
      unidades.forEach((u, j) => confere(c.linhas[j + 1], u.rotas, u.cod));
      // (h) a caixa de situação e o % em destaque do título = os do TOTAL
      const esperaSit = !tot || tot.atras == null ? '' : tot.atras ? 'atras' : 'ritmo';
      assert.equal(c.situacao, esperaSit, `${onde}/${tipo}/${k}: caixa de situação do cartão`);
      /* o % do título: indicador do painel indisponível = "—"; item da planilha sem nenhuma rota com valor =
         "sem dado" (R-BO-08: nunca um número simulado) */
      assert.equal(c.pct, tot && tot.s ? pctTxt(tot.s.real, tot.s.meta, 1)
        : (cart.fonte === 'ind' ? '—' : 'sem dado'), `${onde}/${tipo}/${k}: % do cartão`);

      // (b) Σ das linhas + as rotas de fora = TOTAL
      const soLinhas = unidades.map(u => somaCart(P, nodo, cart, u.rotas)).filter(Boolean);
      const sFora = fora.length ? somaCart(P, nodo, cart, fora) : null;
      if(tot && tot.s){
        const tol = (ehVol || fat) ? 0.05 : 0;
        const sr = soLinhas.reduce((a, x) => a + x.real, 0) + (sFora ? sFora.real : 0);
        const sm = soLinhas.reduce((a, x) => a + x.meta, 0) + (sFora ? sFora.meta : 0);
        assert.ok(Math.abs(sr - tot.s.real) <= tol, `${onde}/${tipo}/${k}: Σ linhas + fora = TOTAL (Real)`);
        assert.ok(Math.abs(sm - tot.s.meta) <= tol, `${onde}/${tipo}/${k}: Σ linhas + fora = TOTAL (Meta)`);
      }
      // a nota do resíduo, com o valor certo (o mesmo texto da notaVirtuais do painel)
      const rotCurto = c.rotulo;
      const sv = foraVirt.length ? somaCart(P, nodo, cart, foraVirt) : null;
      const se = foraEv.length ? somaCart(P, nodo, cart, foraEv) : null;
      if(sv) assert.ok(notas.includes(`${rotCurto} · Inclui rotas virtuais: Meta ${valor(sv.meta)} · Real ${valor(sv.real)}`),
        `${onde}/${tipo}/${k}: nota das rotas virtuais`);
      if(se) assert.ok(notas.includes(`${rotCurto} · Inclui clientes de rotas eventuais (EV*): Real ${valor(se.real)}`),
        `${onde}/${tipo}/${k}: nota das rotas eventuais`);
    });
  }

  // (j) geometria: nada cortado, nada transbordando, o cartão com a mesma altura em todas as folhas do escopo
  const alturas = new Set();
  for(const g of geo){
    const q = `${onde}/${g.tipo} folha ${g.parte}`;
    assert.deepEqual(g.cortes, [], `${q}: texto cortado`);
    assert.equal(g.estoura, 0, `${q}: cartão com conteúdo maior que a caixa`);
    assert.equal(g.sobreRodape, false, `${q}: cartão sobre o rodapé`);
    assert.equal(g.transborda, false, `${q}: cartão fora da folha`);
    assert.equal(g.rodapeDentro, true, `${q}: rodapé fora da folha`);
    assert.equal(g.larg, 794, `${q}: a folha é uma A4 (794 px)`);
    // R-BO-07: nenhuma letra do cartão desce abaixo de 5,5 px (o cartão não encolhe: quem cede é a grade)
    assert.ok(g.cartoes === 0 || g.menorFonte >= 5.5, `${q}: letra de ${g.menorFonte} px (mínimo 5,5)`);
    assert.equal(g.alturas.length <= 1, true, `${q}: cartões de alturas diferentes (${g.alturas.join(', ')})`);
    for(const a of g.alturas) alturas.add(a);
  }
  assert.ok(alturas.size <= 1, `${onde}: o cartão muda de altura entre as folhas (${[...alturas].join(', ')})`);
  res.altCartao = [...alturas][0] || 0;
  return res;
}

module.exports = {COLUNAS, COLUNAS_REV, REV_K, semRev, semRevCompleto, semRevHtml, confereReversao, DEFINICOES, tiraRma, semRmaHtml, confereCaderno, confereComposicaoPdf, LE_CAD, LE_GEO, escopoDe, soma, somaChave, itensFolha,
  lePlanilha, somaItem, somaCart, seloDe, segmentoDe, segDaLinha, PROGRAMAS,
  indices, num, br, arred, pctTxt, ordemNatural, ehVirtual, primeiroNome, TAGS,
  svsComFolha, svsSoNeutraliza, soNeutraliza, soEventual};
