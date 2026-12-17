/* Caderno do VENDEDOR (R-BO-09, R-BO-10, R-BO-11, R-BO-12; PN-78): a variante sintética 'cadvend' e a conferência
   INDEPENDENTE da folha da rota, usadas pela Parte AS do front.test.js e pelo conferencia_real.test.js.

   Independente quer dizer: nada aqui chama montaCadernoVendedor, montaCaderno, NUCLEO.agrega nem cadCartoesDe. A
   lista de itens da folha, a carteira (clientes, VENDER, POSITIVAR, positivado / total) e o número de folhas são
   recontados direto do payload e das DUAS planilhas (os mesmos arquivos de dados que o navegador lê, que são só
   constantes congeladas). As células do placar são conferidas contra a TELA da folha da supervisão (a linha da rota
   no cartão do mesmo item) e contra a recontagem do caderno_invariantes.js, que também não usa o front.

   Nada daqui escreve nome de cliente nem de pessoa no relatório: só códigos de rota, contagens e totais. */
'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const CI = require('./caderno_invariantes.js');

/* ---------- as duas planilhas, lidas por fora do front ---------- */
function lePlanilhaCv(dir, texto){
  const ctx = vm.createContext({});
  vm.runInContext((texto != null ? texto : fs.readFileSync(path.join(dir, 'caderno_planilha_cv.js'), 'utf-8')) +
    ';globalThis.__PL = CAD_PLANILHA_CV;', ctx);
  return ctx.__PL;
}
const KSTT = new Set(['LANCHONETE', 'RESTAURANTE', 'BOTECO', 'PADARIAS']);
const semAcento = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '');
// o mesmo teto do caderno_vendedor.js, lido do próprio arquivo (a constante é UMA só: trocar 20 por 25 lá basta)
function maxClientes(dirJs){
  const m = /maxClientes:\s*(\d+)/.exec(fs.readFileSync(path.join(dirJs, 'caderno_vendedor.js'), 'utf-8'));
  return m ? Number(m[1]) : null;
}
// o teto do VERSO (duas colunas, sem o placar), lido do mesmo jeito
function maxClientesVerso(dirJs){
  const m = /maxClientesVerso:\s*(\d+)/.exec(fs.readFileSync(path.join(dirJs, 'caderno_vendedor.js'), 'utf-8'));
  return m ? Number(m[1]) : null;
}
/* a linha do cliente embaixo do nome, recontada por fora: "PV <pv> · <segmento com a 1ª maiúscula>"; sem segmento,
   só o PV. O segmento é o do SEGS pelo índice do CLIENTES_HOJE (ou do CLIENT_ROSTER, quem não está na agenda). */
/* + " · N geladeira(s)" (15/12/2026): o 4º valor do COMODATO_CLIENTE do cliente, só com 1 ou mais */
function gelEsperado(P, rota, pv){
  const x = ((P.COMODATO_CLIENTE || {})[rota] || {})[String(pv)];
  const q = x ? Math.round(Number(x[3])) : 0;
  return q >= 1 ? ` · ${q} ${q === 1 ? 'geladeira' : 'geladeiras'}` : '';
}
// clientes da rota na Venda Zero (VENDAZERO_CLIENTES do payload; o `revertido`, online de hoje, não conta)
const vdzEsperado = (P, rota) => new Set(((P.VENDAZERO_CLIENTES || {})[rota] || []).map(e => String(e.pv)));
/* o bloco Reversão do placar existe quando a SUPERVISÃO tem a Venda Zero (o cartão de Reversão da folha dela) */
function temReversao(P, gc, sv){
  if(P.FECHAMENTO) return false;
  const nodo = CI.indices(P);
  return Object.keys(((P.DATA || {})[gc] || {})[sv] || {}).some(r => {
    const b = ((nodo[r] || {}).indicators || {}).VENDAZERO; return !!(b && !b.unavailable);
  });
}
/* a linha de Reversão da rota, recontada do nó: Meta · Real · Reverter · % + 3 células vazias; sem a Venda Zero na
   rota = "#sem meta" + 3 vazias (como o LE_CV lê) */
function revEsperado(P, rota){
  const b = (((CI.indices(P)[rota] || {}).indicators) || {}).VENDAZERO;
  if(!b || b.unavailable) return {cels: ['#sem meta', '', '', ''], seta: ''};
  const gap = Math.max(0, Math.ceil(b.real - b.meta));
  return {cels: [CI.num(b.meta, 0), CI.num(b.real, 0), CI.num(gap, 0), CI.pctTxt(b.real, b.meta, 1), '', '', ''],
    seta: gap > 0 ? '▼' : '△'};
}
function idEsperado(P, rota, pv){
  let seg = '';
  for(const c of [...(P.CLIENT_ROSTER[rota] || []), ...(P.CLIENTES_HOJE[rota] || [])])
    if(String(c[0]) === String(pv)) seg = P.SEGS[c[2]] == null ? '' : String(P.SEGS[c[2]]);
  seg = seg.normalize('NFC').trim();
  if(seg && seg === seg.toUpperCase() && seg !== seg.toLowerCase()) seg = seg.toLowerCase();
  seg = seg ? seg[0].toUpperCase() + seg.slice(1) : '';
  return `PV ${pv}${seg ? ' · ' + seg : ''}${gelEsperado(P, rota, pv)}`;
}

/* ---------- a variante sintética 'cadvend' ----------
   Sobre o sintético 'normal' (que já traz CADERNO_CLIENTES e CADERNO_ITENS), com nomes FICTÍCIOS. Dois perfis:
   - SIMPLES (uma linha de formas em cima e no máximo uma embaixo: o cliente "típico", 32 px): G211 mista com 20
     clientes (1 folha -> 2 com o verso), G212 mista com 21 (2 folhas) e G221 segmentada com 41 (3 -> 4 com o verso);
   - PESADO (o pior caso): G222 Cokenet (segmento null na planilha -> o da SV.G2.2, MISTA), AT21 Cokenet (-> o da
     SV.AT.2, SEGMENTADA) e AT22 segmentada: vender de 1 a 13 itens (com o VOL DEL VALLE FRUT e o DEL VALLE FRUT
     juntos, para provar que o extra do painel não aparece), nomes longos que quebram, cobertos 0 (POSITIVAR com 16+
     itens, em duas linhas) e tudo comprado;
   - nos dois: b2b 1 / 0 / null, vender null e [], segmentos em volta (KS TT só para Lanchonete, Boteco, Restaurante
     e Padarias); itens de cobertura da planilha com meta (SPRITE INDIVIDUAL, FINI, B2B, ARTD 3 SKUS) e o SKYY com
     meta 0 (fora do POSITIVAR e do total); a 251 (Neutraliza) sem página; GERENTE_NOMES fictícios. */
const ROTAS_CV = {G211: ['MISTA', 'Mista', 20, 's'], G212: ['MISTA', 'Mista', 21, 's'],
  G221: ['SEGMENTADA', 'Segmentada Mini', 41, 's'], G222: [null, 'Cokenet', 20, 'p'], AT21: [null, 'Cokenet', 9, 'p'],
  AT22: ['SEGMENTADA', 'Segmentada Mod', 12, 'p'],
  AT12: ['SEGMENTADA', 'Segmentada Mod', 3, 's'], '251': [null, 'Neutraliza', 0, 's']};
const NOMES = ['MERCEARIA FICTICIA', 'BAR TESTE', 'LANCHONETE EXEMPLO', 'PADARIA MODELO', 'SUPER DEMONSTRACAO',
  'RESTAURANTE SIMULADO', 'ADEGA DE MENTIRA', 'CONVENIENCIA AMOSTRA'];
function montaCadvend(p){
  const C = p.CADERNO_CLIENTES, IV = C.IND_VOL, IC = C.IND_COB, todos = Math.pow(2, IC.length) - 1;
  const volIdx = ['VOL REFRIGERANTES', 'VOL CERVEJAS', 'VOL STILL', 'VOL AGUA MINERAL', 'VOL DEST+ART+CND',
    'VOL DEL VALLE FRUT', 'DEL VALLE FRUT', 'SABORES TT', 'REFRI RETORNAVEIS', 'SUCOS', 'POWERADE', 'REFRI SS',
    'REFRI ZERO', 'SOL', 'MONSTER', 'APERITIVO', 'KAPO', 'SPRITE'].map(k => IV.indexOf(k)).filter(i => i >= 0);
  Object.entries(ROTAS_CV).forEach(([r, [, , n, perfil]], ir) => {
    if(!n) return;
    const hoje = [], rost = (p.CLIENT_ROSTER[r] = p.CLIENT_ROSTER[r] || []), doDia = {};
    for(let i = 0; i < n; i++){
      const pv = 900000 + ir * 1000 + i, pesado = perfil === 'p';
      const nome = pesado && i % 4 === 3 ? `${NOMES[i % NOMES.length]} COM NOME BEM COMPRIDO ${i}`
        : `${NOMES[i % NOMES.length]} ${i}`;
      const c = [pv, nome, i % 13, i % 5, 1];          // os 13 segmentos do SEGS, em volta
      hoje.push(c); rost.push(c);
      // vender: null, [] e de 1 a 13 pares (pesado) ou de 1 a 3 (simples)
      const kv = pesado ? i % 15 : i % 5;
      const vender = kv === 0 ? null : volIdx.slice(0, kv - 1).map((ix, j) => [ix, Math.round((j + 1) * 1.37 * 10) / 10]);
      // cobertos: pesado = nada comprado (POSITIVAR longo), tudo comprado ou uma mistura; simples = só uns 3 faltando
      const falta = IC.map((_, j) => j).filter(j => j % 7 === i % 7).reduce((a, j) => a + Math.pow(2, j), 0);
      const bits = !pesado ? todos - falta : i % 3 === 0 ? 0 : i % 3 === 1 ? todos : (i * 2654435761) % (todos + 1);
      doDia[String(pv)] = [vender, bits, [1, 0, null][i % 3]];
    }
    p.CLIENTES_HOJE[r] = hoje;
    C.ROTAS[r] = doDia;
  });
  // itens de cobertura da planilha com meta (o SKYY com meta 0: não entra no POSITIVAR nem no total)
  const CIt = p.CADERNO_ITENS, ic = k => CIt.IND_COB.indexOf(k);
  for(const r of ['G211', 'G212', 'G221', 'G222', 'AT21', 'AT22']){
    const c = CIt.ROTAS[r].c;
    c[ic('SPRITE INDIVIDUAL')] = [12, 5]; c[ic('FINI')] = [8, 3]; c[ic('B2B')] = [10, 4]; c[ic('SKYY')] = [0, 1];
    c[ic('ARTD 3 SKUS')] = [6, 2];
  }
  p.GERENTE_NOMES = {G1: 'GERENTE FICTICIO UM', G2: 'GERENTE FICTICIA DOIS SILVA', AT: 'GERENTE TESTE TRES'};
  return p;
}
/* ---------- a variante sintética 'cvverso' (Parte AV: frente e verso) ----------
   Sobre o 'cadvend', rotas com 1, 20, 21, 60 e 61 clientes LEVES (nome curto, VENDER [] e tudo comprado: o cliente
   ocupa a linha do nome e a do PV, 28 px), para a quebra ser pelo TETO e não pela altura:
   - G211 (mista)  1 cliente  -> frente 1 + verso em branco
   - G212 (mista) 20          -> frente cheia (20) + verso em branco
   - G221 (segm.) 21          -> frente 20 + verso 1
   - G222 (mista) 60          -> frente 20 + verso cheio (40)
   - AT22 (segm.) 61          -> frente 20 + verso 40 + frente 1 + verso em branco
   Os segmentos dos clientes dão a volta no SEGS (a linha do PV muda) e um quinto não tem segmento (índice fora). */
const ROTAS_VERSO = {G211: 1, G212: 20, G221: 21, G222: 60, AT22: 61};
function montaCvVerso(p){
  const C = p.CADERNO_CLIENTES, todos = Math.pow(2, C.IND_COB.length) - 1;
  Object.entries(ROTAS_VERSO).forEach(([r, n], ir) => {
    const hoje = [], doDia = {};
    for(let i = 0; i < n; i++){
      const pv = 700000 + ir * 1000 + i;
      hoje.push([pv, `CLIENTE LEVE ${i}`, i % 5 === 4 ? 99 : i % p.SEGS.length, i % 5, 1]);
      doDia[String(pv)] = [[], todos, [1, 0, null][i % 3]];
    }
    p.CLIENTES_HOJE[r] = hoje;
    p.CLIENT_ROSTER[r] = hoje.slice();
    C.ROTAS[r] = doDia;
  });
  return p;
}
/* Carteira SIMULADA sobre um payload real, SÓ para a geometria (conferencia_real.test.js): a agenda real
   (CLIENTES_HOJE, com os nomes e segmentos reais) e, por cliente, o pior caso alternado — todos os itens de volume
   no VENDER e nada comprado (POSITIVAR cheio), ou o contrário. Nunca vai para a tela real: é para provar que nomes
   reais de até 35 letras e o VENDER/POSITIVAR cheios não cortam nada nem passam da folha. As tabelas de índice são
   as do gerador (M.INDICADORES_CADERNO_CLIENTES_VOL / _COB, 01/12/2026). */
const IND_CC_VOL = ['VOL REFRIGERANTES', 'VOL CERVEJAS', 'VOL STILL', 'VOL AGUA MINERAL', 'VOL DEST+ART+CND',
  'VOL DEL VALLE FRUT', 'SABORES TT', 'REFRI ZERO', 'APERITIVO', 'REFRI SS', 'REFRI SABORES ZERO', 'REFRI RETORNAVEIS',
  'SPRITE', 'SUCOS', 'POWERADE', 'KAPO', 'ARTD KO', 'MONSTER', 'SOL', 'EISENBAHN', 'EISENBAHN ESTILOS', 'DEL VALLE FRUT'];
const IND_CC_COB = ['CCTM 2L PET', 'KS TT', 'REFRI SABORES ZERO', 'CERVEJAS 600ML RETORNAVEL', 'CERVEJAS', 'EISENBAHN',
  'KAPO', 'POWERADE', 'ARTD KO', 'CAMPARI', 'DREHER', 'PERFETTI TT', 'APEROL', 'INC HEINEKEN', 'INC EISENBAHN 600ML',
  'INC HEINEKEN 600ML', 'SPRITE INDIVIDUAL', 'FINI', 'ARTD 3 SKUS', 'SKYY', 'B2B'];
function carteiraSimulada(P){
  const q = JSON.parse(JSON.stringify(P)), rotas = {};
  for(const [r, ag] of Object.entries(P.CLIENTES_HOJE || {})){
    if(!ag || !ag.length || (P.VIRTUAIS_ROTAS || []).includes(r)) continue;
    rotas[r] = Object.fromEntries(ag.map((c, i) => [String(c[0]), i % 2 === 0
      ? [IND_CC_VOL.map((_, j) => [j, 1234.5 + j]), 0, 1] : [[], Math.pow(2, IND_CC_COB.length) - 1, 0]]));
  }
  q.CADERNO_CLIENTES = {DATA: P.DATA_ONTEM || '2026-12-01', IND_VOL: IND_CC_VOL, IND_COB: IND_CC_COB, ROTAS: rotas};
  // o cabeçalho com o rótulo Gerente (a chave real ainda não existe no payload da main)
  q.GERENTE_NOMES = Object.fromEntries(Object.keys(P.DATA).map(g => [g, 'GERENTE COM NOME BASTANTE COMPRIDO DE TESTE']));
  return q;
}
/* Carteira SIMULADA "típica" sobre um payload real (só no teste, como a de cima): por cliente, de 0 a 6 pares no
   VENDER e ~6 dos 21 itens de cobertura comprados (a média medida com dado real em 01/12/2026: 3,40 pares e 5,93
   cobertos), b2b Sim em ~20%. Sorteio determinístico (a mesma carteira em toda rodada). */
function carteiraTipica(P){
  const q = carteiraSimulada(P);
  let h = 7;
  const rnd = () => { h = (h * 1103515245 + 12345) % 2147483648; return h / 2147483648; };
  for(const r of Object.keys(q.CADERNO_CLIENTES.ROTAS).sort()) for(const pv of Object.keys(q.CADERNO_CLIENTES.ROTAS[r])){
    const v = [];
    for(let j = 0, n = Math.floor(rnd() * 7); j < n; j++){        // índices distintos, como o gerador entrega
      const i = Math.floor(rnd() * IND_CC_VOL.length);
      if(!v.some(x => x[0] === i)) v.push([i, 1 + Math.round(rnd() * 300) / 10]);
    }
    let bits = 0;
    for(let j = 0; j < IND_CC_COB.length; j++) if(rnd() < 6 / 21) bits += Math.pow(2, j);
    q.CADERNO_CLIENTES.ROTAS[r][pv] = [v, bits, rnd() < 0.2 ? 1 : 0];
  }
  return q;
}
/* o caderno_planilha_cv.js servido no teste: o arquivo REAL (os itens do consultor não mudam) com as rotas do
   sintético no escoposRota (as rotas reais não existem no sintético) */
function planilhaCvTeste(texto){
  const extra = Object.entries(ROTAS_CV).map(([r, [seg, tipo]]) =>
    `${JSON.stringify(r)}: {"segmento": ${JSON.stringify(seg)}, "pagina": ${tipo !== 'Neutraliza'}, "tipo": ${JSON.stringify(tipo)}}`)
    .join(',\n');
  assert.ok(texto.includes('"escoposRota": {'));
  return texto.replace('"escoposRota": {', `"escoposRota": {\n${extra},`);
}

/* ---------- recontagem da folha de uma rota (sem nenhuma função do front) ---------- */
function itensVendedor(P, PL, PLCV, gc, sv, rota){
  const e = (PLCV.escoposRota || {})[rota] || {};
  const seg = e.segmento || CI.segmentoDe(PL, gc, sv), segGc = CI.segmentoDe(PL, gc, '');
  const linhas = [...PLCV.itens.filter(l => l.cargo === 'CONSULTOR'), ...PL.itens.filter(l => l.cargo === 'TODOS')];
  const pos = p => { const i = PL.ordemProgramas.indexOf(p); return i < 0 ? PL.ordemProgramas.length : i; };
  const mapa = new Map();
  linhas.forEach((l, i) => {
    if(l.segmento !== CI.segDaLinha(l, seg, segGc) && l.segmento !== 'TODOS') return;
    if(!['VOLUME', 'FATURAMENTO', 'COBERTURA'].includes(l.tipo)) return;
    const id = l.fonte + '|' + l.chave;
    if(!mapa.has(id)) mapa.set(id, {fonte: l.fonte, chave: l.chave, tipo: l.tipo, i, progs: []});
    if(!mapa.get(id).progs.includes(l.programa)) mapa.get(id).progs.push(l.programa);
  });
  const todos = [...mapa.values()];
  for(const c of todos) c.progs.sort((a, b) => pos(a) - pos(b));
  const macros = P.GROUPS.VOLUME || [];
  const mac = c => c.fonte === 'ind' ? macros.indexOf(c.chave) : -1;
  const peso = c => mac(c) >= 0 ? mac(c) : macros.length + pos(c.progs[0]);
  const dos = t => todos.filter(c => c.tipo === t).sort((a, b) => peso(a) - peso(b) || a.i - b.i);
  return {segmento: seg, VOLUME: dos('VOLUME'), FATURAMENTO: dos('FATURAMENTO'), COBERTURA: dos('COBERTURA')};
}
function rotulos(dirJs){
  // CAD_ROTULOS é dado (uma tabela de constantes); lido do texto do arquivo, sem rodar o caderno.js
  const src = fs.readFileSync(path.join(dirJs, 'caderno.js'), 'utf-8');
  const m = /const CAD_ROTULOS = (\{[\s\S]*?\n\});/.exec(src);
  return vm.runInNewContext('(' + m[1] + ')');
}
function carteiraEsperada(P, PL, PLCV, gc, sv, rota, ROT){
  const C = P.CADERNO_CLIENTES, doDia = C && C.ROTAS ? C.ROTAS[rota] : null;
  if(!doDia || !Object.keys(doDia).length) return null;
  const its = itensVendedor(P, PL, PLCV, gc, sv, rota);
  const nodo = CI.indices(P)[rota] || {};
  const CIt = P.CADERNO_ITENS;
  const temMeta = c => {
    if(c.fonte === 'ind'){ const b = (nodo.indicators || {})[c.chave]; return !!(b && !b.unavailable && b.meta > 0); }
    const i = CIt ? CIt.IND_COB.indexOf(c.chave) : -1;
    const par = i < 0 ? null : (((CIt.ROTAS || {})[rota] || {}).c || [])[i];
    return !!(par && par[0] > 0);
  };
  const cob = its.COBERTURA.filter(temMeta).filter(c => C.IND_COB.includes(c.chave));
  const vol = its.VOLUME.filter(c => c.chave !== 'VOL DEL VALLE FRUT' && C.IND_VOL.includes(c.chave));
  const seg = {}, nome = {};
  for(const c of [...(P.CLIENT_ROSTER[rota] || []), ...(P.CLIENTES_HOJE[rota] || [])]){ seg[c[0]] = P.SEGS[c[2]]; nome[c[0]] = c[1]; }
  // ordem alfabética pelo nome (16/12/2026): sem acento nem caixa, empate pelo PV; sem nome no fim, pelo PV
  const temNome = pv => nome[pv] != null && String(nome[pv]).trim() !== '';
  const cmp = (a, b) => String(a).localeCompare(String(b), 'pt-BR', {sensitivity: 'base', numeric: true});
  const ordem = Object.keys(doDia).sort((a, b) => (temNome(b) - temNome(a))
    || (temNome(a) ? cmp(String(nome[a]).trim(), String(nome[b]).trim()) : 0) || cmp(a, b));
  const rot = k => ROT[k] || k;
  const vdz = vdzEsperado(P, rota);
  return ordem.map(pv => {
    const [vender, bits, b2b] = doDia[pv];
    const tem = i => Math.floor(bits / Math.pow(2, i)) % 2 === 1;
    const val = cob.filter(c => c.chave !== 'KS TT' || KSTT.has(semAcento(seg[pv]).toUpperCase()));
    const v = vender == null ? null : vol.map(c => {
      const par = vender.find(x => x[0] === C.IND_VOL.indexOf(c.chave));
      return par && par[1] > 0 ? `${rot(c.chave)} ${CI.num(par[1], 1)}` : null;
    }).filter(Boolean);
    // o cliente na Venda Zero: a marca "• VDZ" antes do nome e a forma VDZ no fim do POSITIVAR (fora do positivado / total)
    return {pv, id: idEsperado(P, rota, pv), b2b: b2b === 1, vdz: vdz.has(pv), vender: v,
      positivar: [...val.filter(c => !tem(C.IND_COB.indexOf(c.chave))).map(c => rot(c.chave)), ...(vdz.has(pv) ? ['VDZ'] : [])],
      pos: `${val.filter(c => tem(C.IND_COB.indexOf(c.chave))).length} / ${val.length}`};
  });
}

/* ---------- leitura da tela ---------- */
const LE_CV = () => [...document.querySelectorAll('#cadFolhas .cadCv')].map(f => ({
  rota: f.dataset.rota, parte: Number(f.dataset.parte), verso: f.dataset.verso === '1', vazio: f.dataset.vazio === '1',
  temPlacar: !!f.querySelector('.cadCvPlacar'), colunas: f.querySelectorAll('.cadCvCart').length,
  porColuna: [...f.querySelectorAll('.cadCvCart')].map(c => c.querySelectorAll('.cadCvCli').length),
  temRodape: !!f.querySelector('.cadCvRod'),
  visitas: ((f.querySelector('.cadCvPe span') || {}).textContent || '').replace(/\s+/g, ' '),
  folhaDe: ((f.querySelector('.cadCvPg') || {}).textContent || '').replace(/^.* · folha /, ''),
  w: f.offsetWidth, h: f.offsetHeight,
  segmento: (f.querySelector('.cadCvCab .cadTipo') || {}).textContent || '',
  pessoas: [...f.querySelectorAll('.cadCvPessoas span')].map(s => s.querySelector('small').textContent),
  // o cabeçalho de cada bloco do placar (sem a 1ª célula, o título do bloco) e o rodapé das definições
  placarCols: [...f.querySelectorAll('.cadCvBlocoCab')].map(tr => [...tr.querySelectorAll('th')].slice(1).map(t => t.textContent)),
  definicoes: (f.querySelector('.cadCvDef') || {}).textContent || null,
  placar: [...f.querySelectorAll('.cadCvTab tbody tr[data-k]')].map(tr => ({
    tipo: tr.closest('tbody').dataset.tipo, k: tr.dataset.k,
    rotulo: tr.querySelector('th b').textContent,
    cels: [...tr.querySelectorAll('td')].map(td => td.classList.contains('cadCvSemMeta') ? '#' + td.textContent
      : td.textContent.replace(/[▼△]/g, '')),
    seta: (tr.querySelector('.cadCvSeta') || {}).textContent || ''})),
  indisp: !!f.querySelector('.cadCvIndisp'),
  clientes: [...f.querySelectorAll('.cadCvCli')].map(c => ({pv: c.dataset.pv,
    id: (c.querySelector('.cadCvNome .cadCvId') || {}).textContent || null,
    b2b: !!c.querySelector('.cadCvNome .cadCvCel'),
    vdz: ((c.querySelector('.cadCvNome .cadCvVdz') || {}).textContent || '') === '• VDZ' && !!c.querySelector('.cadCvNome .cadCvVdz u'),
    vender: c.querySelector('.cadCvNada') ? null : [...c.querySelectorAll('.cadCvVender')].map(x => x.textContent),
    positivar: [...c.querySelectorAll('.cadCvPositivar')].map(x => x.textContent),
    pos: c.querySelector('.cadCvPos').textContent.trim()})),
}));
/* a linha da rota em cada cartão da folha da SUPERVISÃO na tela (nível Supervisão aberto): {'vol|k' | 'cob|k':
   células}, com a célula "sem meta"/"sem dado" marcada com '#', como o LE_CV lê o placar */
const LE_SV_ROTA = rota => {
  const out = {};
  for(const f of document.querySelectorAll('#cadFolhas .cadFolha')) for(const c of f.querySelectorAll('.cadCart')){
    const tr = [...c.querySelectorAll('tbody tr')].find(t => t.querySelector('th.cadUn').textContent.startsWith(rota + ' ·'));
    if(tr) out[f.dataset.folha + '|' + c.dataset.k] = [...tr.querySelectorAll('td')].map(td =>
      td.classList.contains('cadSemMeta') ? '#' + td.textContent : td.textContent);
  }
  return out;
};
/* geometria: nada transborda (cada célula, forma, nome, a folha), o corpo não passa da altura fixa, a carteira não
   passa do corpo, e o rodapé não encosta no corpo. Devolve os problemas (lista vazia = ok). */
const GEO_CV = () => {
  const out = [];
  const folhas = [...document.querySelectorAll('#cadFolhas .cadCv')];
  for(const f of folhas){
    const id = `${f.dataset.rota}/${f.dataset.parte}`;
    if(f.scrollHeight > f.clientHeight + 1 || f.scrollWidth > f.clientWidth + 1) out.push(`${id}: a folha transborda`);
    const corpo = f.querySelector('.cadCvCorpo');
    if(corpo){
      const rc = corpo.getBoundingClientRect();
      for(const col of corpo.children){
        const last = col.lastElementChild; if(!last) continue;
        const b = last.getBoundingClientRect().bottom;
        if(b > rc.bottom + 0.5) out.push(`${id}: ${col.className} passa do corpo (${(b - rc.bottom).toFixed(1)} px)`);
      }
      const rod = f.querySelector('.cadCvRod').getBoundingClientRect();
      if(rod.top < rc.bottom - 0.5) out.push(`${id}: o rodapé sobrepõe o corpo`);
      if(rod.bottom > f.getBoundingClientRect().bottom + 0.5) out.push(`${id}: o rodapé passa da folha`);
    }
    for(const el of f.querySelectorAll('.cadCvTab td, .cadCvTab th, .cadCvF, .cadCvNome, .cadCvId, .cadCvPos, .cadCvNada, ' +
      '.cadCvBarra, .cadCvPessoas span, .cadCvRota, .cadCvDia, .cadCvPe span'))
      if(el.scrollWidth > el.clientWidth + 1) out.push(`${id}: cortado ${el.className || el.tagName}`);
    // as formas, o nome e a linha do PV não podem sair da coluna da carteira (no verso, de cada uma das duas), e
    // nada se encavala dentro do cliente: a linha do PV fica embaixo do nome e dentro da coluna do nome, e nenhuma
    // forma cobre o nome, o PV ou o positivado / total
    for(const cart of f.querySelectorAll('.cadCvCart')){ const rc = cart.getBoundingClientRect();
      for(const el of cart.querySelectorAll('.cadCvF, .cadCvNome, .cadCvId, .cadCvPos'))
        if(el.getBoundingClientRect().right > rc.right + 0.5 || el.getBoundingClientRect().left < rc.left - 0.5)
          out.push(`${id}: ${el.className} sai da carteira`); }
    const cruza = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    for(const c of f.querySelectorAll('.cadCvCli')){
      const nome = c.querySelector('.cadCvNome').getBoundingClientRect(), idEl = c.querySelector('.cadCvId');
      if(idEl){ const r = idEl.getBoundingClientRect();
        if(r.right > nome.right + 0.5 || r.bottom > nome.bottom + 0.5) out.push(`${id}: a linha do PV sai da coluna do nome`); }
      const fixos = [nome, c.querySelector('.cadCvPos').getBoundingClientRect()];
      for(const fo of c.querySelectorAll('.cadCvF, .cadCvNada')){ const r = fo.getBoundingClientRect();
        if(fixos.some(x => cruza(x, r))) { out.push(`${id}: forma encavalada no nome/PV/positivado`); break; } }
    }
    // fonte mínima 6,5 px
    for(const el of f.querySelectorAll('*')){
      if(!el.childNodes.length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if(fs < 6.5 - 1e-6) { out.push(`${id}: letra de ${fs} px em ${el.className || el.tagName}`); break; }
    }
    // a altura estimada de cada cliente (data-alt) nunca é menor que a medida
    for(const c of f.querySelectorAll('.cadCvCli')){
      const h = c.getBoundingClientRect().height, est = Number(c.dataset.alt);
      if(h > est + 0.5) out.push(`${id}: cliente mais alto que o previsto (${h.toFixed(1)} > ${est})`);
    }
  }
  return out;
};

/* ---------- conferência de uma rota na tela ----------
   `folhas` = LE_CV() com a rota aberta; `cardsSv` = LE_SV_ROTA(rota) lido da TELA da folha da supervisão (a linha
   da rota em cada cartão; só os itens que a folha da SV também tem). Devolve uma linha de resumo (só códigos e contagens). */
function confereRota(P, PL, PLCV, ROT, gc, sv, rota, folhas, cardsSv, max, maxVerso){
  const onde = `${gc}/${sv}/${rota}`;
  assert.ok(folhas.length >= 2 && folhas.length % 2 === 0, `${onde}: número par de folhas (${folhas.length})`);
  assert.ok(folhas.every(f => f.rota === rota), `${onde}: só folhas da rota`);
  assert.deepEqual(folhas.map(f => f.parte), folhas.map((_, i) => i + 1), `${onde}: partes em ordem`);
  // frente e verso alternados: folhas ímpares = frente (com o placar), pares = verso (sem o placar); toda rota começa
  // numa frente; só o ÚLTIMO verso pode ser em branco (R-BO-10)
  folhas.forEach((f, i) => {
    assert.equal(f.verso, i % 2 === 1, `${onde}/${f.parte}: ${i % 2 ? 'verso' : 'frente'}`);
    assert.equal(f.temPlacar, !f.verso, `${onde}/${f.parte}: placar só na frente`);
    if(f.vazio) assert.ok(i === folhas.length - 1 && f.clientes.length === 0 && !f.temRodape && !f.colunas,
      `${onde}/${f.parte}: o verso em branco é a última folha, só com o cabeçalho`);
    else if(f.verso) assert.ok([1, 2].includes(f.colunas) && f.porColuna.every(n => n > 0) && f.temRodape,
      `${onde}/${f.parte}: verso com uma ou duas colunas de carteira (a da direita só com cliente) e o rodapé`);
    else assert.equal(f.colunas, 1, `${onde}/${f.parte}: frente com uma carteira`);
  });
  const its = itensVendedor(P, PL, PLCV, gc, sv, rota);
  assert.equal(folhas[0].segmento, its.segmento || '', `${onde}: segmento da folha`);
  const esperadoItens = [...['VOLUME', 'FATURAMENTO', 'COBERTURA'].flatMap(t => its[t].map(c => `${t}|${c.chave}`)),
    ...(temReversao(P, gc, sv) ? ['REVERSAO|VENDAZERO'] : [])];
  const frentes = folhas.filter(f => !f.verso), cheias = folhas.filter(f => !f.vazio);
  let celulasSv = 0, celulasRec = 0;
  const nodo = CI.indices(P);
  for(const f of frentes){
    // as colunas do placar, sem a R. M.A (09/12/2026, KO), e o rodapé novo
    for(const cab of f.placarCols) if(cab[2] === 'Reverter')
      assert.deepEqual(cab, ['Meta', 'Real', 'Reverter', '%', '', '', ''], `${onde}/${f.parte}: as colunas da Reversão`);
    else assert.deepEqual(cab.slice(0, 4).concat(cab.slice(5)), ['Meta', 'Real', 'Dif', '%', 'Pré-v.', 'Meta dia'],
      `${onde}/${f.parte}: as colunas do placar (sem a R. M.A)`);
    assert.equal(f.definicoes, CI.DEFINICOES, `${onde}/${f.parte}: o rodapé das definições`);
    assert.deepEqual(f.placar.map(l => `${l.tipo}|${l.k}`), esperadoItens, `${onde}/${f.parte}: itens e ordem do placar`);
    assert.deepEqual(f.placar, frentes[0].placar, `${onde}: o placar se repete igual em todas as frentes`);
  }
  // célula a célula: a linha da rota no cartão do mesmo item na folha da supervisão (TELA)
  const p0 = frentes[0].placar;
  for(const l of p0){
    if(l.tipo === 'REVERSAO'){
      // = a linha da rota no cartão de Reversão da folha da SV (4 células) e as 3 vazias; e a recontagem do nó
      const sv0 = cardsSv['cob|VENDAZERO'];
      if(sv0){ assert.deepEqual(l.cels.slice(0, sv0.length), sv0, `${onde}/Reversão: = a linha da rota no cartão da SV`); celulasSv += sv0.length; }
      const e = revEsperado(P, rota);
      assert.deepEqual(l.cels, e.cels, `${onde}/Reversão: Meta · Real · Reverter · %`);
      assert.equal(l.seta, e.seta, `${onde}/Reversão: ▼ com algo a reverter`);
      celulasRec += 4;
      continue;
    }
    const sv0 = cardsSv[(l.tipo === 'COBERTURA' ? 'cob' : 'vol') + '|' + l.k];
    if(sv0){ assert.deepEqual(l.cels, sv0, `${onde}/${l.k}: = a linha da rota no cartão da folha da SV`); celulasSv += 7; }
    // recontagem direta (caderno_invariantes): Meta e Real da rota
    // pelo bloco E pela chave: POWERADE, KAPO, ARTD KO... são volume (itv) e cobertura (ind); B2B é faturamento e cobertura
    const cart = its[l.tipo].find(c => c.chave === l.k);
    const s = CI.somaCart(P, nodo, cart, [rota]);
    const casas = cart.tipo === 'VOLUME' ? 1 : 0, fmt = n => cart.tipo === 'FATURAMENTO' ? 'R$ ' + CI.num(n, 0) : CI.num(n, casas);
    if(!s) assert.match(l.cels.join('|'), /#(sem meta|sem dado)/, `${onde}/${l.k}: sem o item = "sem meta"/"sem dado"`);
    else { assert.equal(l.cels[0], fmt(s.meta), `${onde}/${l.k}: Meta`); assert.equal(l.cels[1], fmt(s.real), `${onde}/${l.k}: Real`);
      celulasRec += 2; }
    assert.ok(['', '▼', '△'].includes(l.seta));
    if(P.FECHAMENTO) assert.equal(l.seta, '', `${onde}/${l.k}: sem situação no fechamento`);
  }
  // a carteira
  const esperada = carteiraEsperada(P, PL, PLCV, gc, sv, rota, ROT);
  const vistos = cheias.flatMap(f => f.clientes);
  if(!esperada){
    assert.ok(frentes.every(f => f.indisp), `${onde}: a frase de carteira indisponível`);
    assert.equal(vistos.length, 0, `${onde}: nenhum cliente sem a chave`);
    assert.deepEqual(folhas.map(f => [f.verso, f.vazio]), [[false, false], [true, true]], `${onde}: sem carteira, uma frente e o verso em branco`);
  } else {
    assert.deepEqual(vistos.map(c => c.pv), esperada.map(c => c.pv), `${onde}: clientes = a chave, em ordem alfabética`);
    vistos.forEach((c, i) => {
      const e = esperada[i];
      assert.equal(c.id, e.id, `${onde}/${i}: PV e segmento`);
      assert.equal(c.b2b, e.b2b, `${onde}/${i}: ícone do B2B`);
      assert.equal(c.vdz, e.vdz, `${onde}/${i}: marca • VDZ`);
      assert.deepEqual(c.vender, e.vender, `${onde}/${i}: VENDER`);
      assert.deepEqual(c.positivar, e.positivar, `${onde}/${i}: POSITIVAR`);
      assert.equal(c.pos, e.pos, `${onde}/${i}: positivado / total`);
    });
    for(const f of frentes) assert.ok(f.clientes.length <= max, `${onde}/${f.parte}: ${f.clientes.length} > ${max} clientes`);
    if(maxVerso) for(const f of cheias.filter(x => x.verso))
      assert.ok(f.clientes.length <= maxVerso, `${onde}/${f.parte}: ${f.clientes.length} > ${maxVerso} clientes no verso`);
    // a coluna da direita do verso só começa quando a da esquerda já não leva o próximo cliente; ninguém repete
    assert.equal(new Set(vistos.map(c => c.pv)).size, vistos.length, `${onde}: cliente repetido`);
    // rodapé: Visitas realizadas ___ / N (N = a carteira inteira) e "folha i/n" em toda folha com rodapé
    for(const f of cheias){
      assert.match(f.visitas, new RegExp(`/ ${esperada.length}$`), `${onde}/${f.parte}: Visitas realizadas / N`);
      assert.equal(f.folhaDe, `${f.parte}/${folhas.length}`, `${onde}/${f.parte}: folha i/n`);
    }
  }
  // o verso em branco existe só quando as folhas com conteúdo são em número ímpar (a última é uma frente)
  assert.equal(folhas.some(f => f.vazio), cheias.length % 2 === 1, `${onde}: verso em branco só com número ímpar`);
  return {rota, gc, sv, segmento: its.segmento || '—', itens: p0.length, celulasSv, celulasRec,
    clientes: esperada ? esperada.length : '—', folhas: folhas.length, verso: folhas.some(f => f.vazio) ? 'sim' : 'não'};
}

module.exports = {temReversao, revEsperado, vdzEsperado, gelEsperado, lePlanilhaCv, montaCadvend, planilhaCvTeste, itensVendedor, carteiraEsperada, rotulos,
  maxClientes, maxClientesVerso, idEsperado, montaCvVerso, ROTAS_VERSO, LE_CV, LE_SV_ROTA, GEO_CV, confereRota, ROTAS_CV, KSTT, carteiraSimulada, carteiraTipica};
