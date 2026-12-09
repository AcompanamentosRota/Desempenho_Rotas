/* Invariantes da tela da ROTA na aba Executiva (tela "Rota" mais leve, KO 08/12/2026; PN-60, R-EXE-10).
   Recontagem INDEPENDENTE: só os JSONs (payload, o online que a página está usando e as planilhas do caderno), sem
   nenhuma função do front (nada de agrega, onlineVol, metaBatida, listaCobertura...). Usada pela Parte BB do
   front.test.js (sintético) e pelo bloco "Tela da rota com dado real" do conferencia_real.test.js.

   - esperado(P, ON, rota, op): o que a tela tem de mostrar. op = {incentivo: bool (CONFIG.INCENTIVO_ATIVO !== false),
     cv: CAD_PLANILHA_CV, pl: CAD_PLANILHA} (as planilhas, lidas por fora; sem elas, nenhum item da Prêmia Band).
   - LE_ROTA: o texto de uma função para o page.evaluate, que lê a mesma estrutura do DOM (só data-* e textos).
   - compara(esp, tela): a lista das diferenças (vazia = igual). Nunca nome nem PV de cliente: só chaves e contagens. */
'use strict';

const DIAS_RL = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab'];
const KSTT = new Set(['LANCHONETE', 'RESTAURANTE', 'BOTECO', 'PADARIAS']);
const semAc = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const fmt0 = v => Math.round(v).toLocaleString('pt-BR');
const pct1 = v => v.toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1});

function noDaRota(P, rota){
  for(const gc of Object.keys(P.DATA || {}))
    for(const sv of Object.keys(P.DATA[gc]))
      if(P.DATA[gc][sv][rota]) return {gc, sv, no: P.DATA[gc][sv][rota]};
  return null;
}
const hojeRl = P => { const d = semAc(P.DIA_SEMANA).trim().slice(0, 3); return DIAS_RL.find(x => semAc(x) === d) || ''; };
const disp = b => !!b && !b.unavailable;

function esperado(P, ON, rota, op){
  op = op || {};
  const ach = noDaRota(P, rota), no = ach.no, I = no.indicators || {};
  const fech = !!P.FECHAMENTO, sdu = !fech && P.DIA_HOJE === P.DIA_ONTEM, hj = hojeRl(P);
  const onlV = k => (fech || !ON) ? null : ((((ON.volume || {})[rota]) || {})[k] || 0);
  const pcob = b => b.meta ? Math.round(b.real / b.meta * 100) : null;
  const onPaceCob = b => { const p = pcob(b); return p != null && p >= P.PACE_ONTEM_PCT; };
  const pctT = b => b.meta && !fech ? Math.round(b.tendencia / b.meta * 100) : null;
  const onPaceVol = b => fech ? (b.meta ? Math.round(b.real / b.meta * 100) >= 100 : false) : (pctT(b) != null && pctT(b) >= 100);
  const ritmo = ks => { const d = ks.filter(k => disp(I[k])); return {x: d.filter(k => (P.GROUPS.VOLUME.includes(k) ? onPaceVol : onPaceCob)(I[k])).length, n: d.length}; };
  const e = {rota, gc: ach.gc, sv: ach.sv};
  e.pace = Math.round(P.DIA_HOJE / P.TOTAL_DIAS_UTEIS * 100);
  e.visitas = (P.VISITAS_DIA.geral || {})[rota] || 0;
  e.cat = ritmo(P.GROUPS.VOLUME);
  const ics = ritmo(P.COV_GRUPO.ICS_GC), nn = ritmo(P.COV_GRUPO.NOVOS_NEG);
  e.cobRitmo = {x: ics.x + nn.x, n: ics.n + nn.n};

  // medidores compactos
  e.medidores = P.GROUPS.VOLUME.map(k => {
    const b = I[k];
    if(!disp(b) || !(b.meta > 0)) return {k, off: true};
    const onl = onlV(k), base = b.real + (onl == null ? 0 : onl);
    const pt = fech ? null : (sdu && onl != null) ? Math.round((base + (b.negRestante || 0)) / b.meta * 100) : pctT(b);
    let dia;
    if(fech) dia = '';
    else if(b.metaDia == null) dia = 'dia —';
    else if(sdu) dia = 'sem meta do dia' + (/^sab/i.test(semAc(P.DIA_SEMANA)) ? ' · sábado' : /^dom/i.test(semAc(P.DIA_SEMANA)) ? ' · domingo' : ' · feriado');
    else if(b.metaDia <= 1e-9) dia = 'Meta batida!';
    else if(onl == null) dia = `dia ${fmt0(b.metaDia)} · sem online`;
    else { const d = Math.round(onl - b.metaDia); dia = `dia ${fmt0(b.metaDia)} · ${d > 0 ? '+' : d < 0 ? '−' : ''}${fmt0(Math.abs(d))}|${onl - b.metaDia >= 0 ? 'ok' : 'no'}`; }
    return {k, off: false, pct: pct1(base / b.meta * 100) + '%', seta: pt == null ? '' : pt >= 100 ? '▲' : '▼', pt, dia};
  });

  // Clientes de hoje
  const sch = (P.SEM_COMPRA_HOJE || {})[rota], qual = new Set(((((ON || {}).clientes || {})[rota]) || {}).QUALQUER || []);
  const hoje = (P.CLIENTES_HOJE[rota] || []).map(c => c[0]);
  e.hoje = fech ? null : {n: hoje.length};
  if(!fech && sch != null){
    const s = new Set(sch); Object.assign(e.hoje, {sc: 0, ped: 0, jaon: 0, ja: 0});
    for(const pv of hoje) e.hoje[s.has(pv) ? (qual.has(pv) ? 'ped' : 'sc') : (qual.has(pv) ? 'jaon' : 'ja')]++;
    e.hoje.semCompraHoje = sch.length;
  }

  // O que falta hoje
  e.falta = fech ? null : P.GROUPS.VOLUME.map(k => {
    const b = I[k];
    if(!disp(b)) return {k, md: null, falta: null, bat: false};
    const md = b.metaDia, onl = onlV(k) || 0, bat = md != null && !sdu && md <= 1e-9;
    return {k, md, onl, bat, falta: md == null || sdu || bat ? null : Math.max(0, md - onl)};
  });

  // Sem compra no mês por dia de visita
  const scm = (P.SEM_COMPRA_MES || {})[rota];
  if(P.SEM_COMPRA_MES && scm != null){
    const ids = new Set(scm), ros = (P.CLIENT_ROSTER[rota] || []).filter(c => ids.has(c[0]));
    const dias = DIAS_RL.filter(d => d !== 'Sab' || hj === 'Sab' || ros.some(c => (P.DIAS[c[3]] || '').includes('Sab')));
    e.semDia = Object.fromEntries(dias.map(d => [d, ros.filter(c => (P.DIAS[c[3]] || '').includes(d)).length]));
    e.hojeDia = hj;
  } else e.semDia = null;

  // Coberturas: Oportunidades
  const cov = P.COBERTOS[rota] || {}, ros = P.CLIENT_ROSTER[rota] || [];
  const its = [];
  const add = (k, s) => {
    const ja = its.find(x => x.fonte === 'ind' && x.k === k);
    if(ja){ if(!ja.selos.includes(s)) ja.selos.push(s); return; }
    if(!disp(I[k])) return;
    const c0 = new Set(cov[k] || []);
    const n = ros.filter(c => !(k === 'KS TT' && !KSTT.has(semAc(P.SEGS[c[2]]).toUpperCase())) && !(P.FONTES.venda && c0.has(c[0]))).length;
    its.push({fonte: 'ind', k, selos: [s], n, meta: I[k].meta, real: I[k].real});
  };
  P.COV_GRUPO.ICS_GC.forEach(k => add(k, 'ICS GC'));
  P.COV_GRUPO.NOVOS_NEG.forEach(k => add(k, 'Novos Neg.'));
  if(op.incentivo !== false) (P.GROUPS.INCENTIVO || []).forEach(k => add(k, 'Todos a Bordo'));
  if(op.cv && Array.isArray(op.cv.itens)){
    const er = (op.cv.escoposRota || {})[rota], esc = (op.pl && op.pl.escopos) || {};
    const seg = (er && er.segmento) || esc[ach.sv] || esc[ach.gc] || null;
    const linhas = [...op.cv.itens.filter(l => l.cargo === 'CONSULTOR'), ...((op.pl && op.pl.itens) || []).filter(l => l.cargo === 'TODOS')]
      .filter(l => l.programa === 'PREMIA BAND' && l.tipo === 'COBERTURA' && (l.segmento === seg || l.segmento === 'TODOS'));
    const CI = P.CADERNO_ITENS, CC = P.CADERNO_CLIENTES, vistos = new Set();
    for(const l of linhas){
      if(vistos.has(l.fonte + '|' + l.chave)) continue; vistos.add(l.fonte + '|' + l.chave);
      if(l.fonte === 'ind'){ const ja = its.find(x => x.fonte === 'ind' && x.k === l.chave);
        if(ja){ if(!ja.selos.includes('Prêmia Band')) ja.selos.push('Prêmia Band'); } else add(l.chave, 'Prêmia Band'); continue; }
      if(l.fonte !== 'itc' || !CI) continue;
      const i = CI.IND_COB.indexOf(l.chave), par = i < 0 ? null : (((CI.ROTAS || {})[rota] || {}).c || [])[i];
      if(!par) continue;
      const doDia = CC && CC.ROTAS ? CC.ROTAS[rota] : null, bit = CC ? CC.IND_COB.indexOf(l.chave) : -1;
      const n = doDia && bit >= 0 ? Object.values(doDia).filter(v => Math.floor((Number(v[1]) || 0) / Math.pow(2, bit)) % 2 !== 1).length : null;
      its.push({fonte: 'itc', k: l.chave, selos: ['Prêmia Band'], n, meta: par[0], real: par[1]});
    }
  }
  e.cob = its;

  // Venda Zero
  const vz = I.VENDAZERO;
  if(fech || !disp(vz) || (P.NEUTRALIZA_ROTAS || []).includes(rota)) e.vz = null;
  else {
    const eqs = (P.VENDAZERO_CLIENTES || {})[rota] || [], em = (x, d) => String(x.dia || '').split(' - ').map(s => s.trim()).includes(d);
    const dias = DIAS_RL.filter(d => d !== 'Sab' || hj === 'Sab' || eqs.some(x => em(x, 'Sab')));
    e.vz = {gap: Math.max(0, Math.ceil(vz.real - vz.meta)), ag: (P.OPORTUNIDADE_HOJE || {})[rota] || 0, rev: (P.REVERTIDO_HOJE || {})[rota] || 0,
            porDia: Object.fromEntries(dias.map(d => [d, eqs.filter(x => em(x, d)).length]))};
  }
  return e;
}

// leitura da tela (para o page.evaluate): só data-* e textos
const LE_ROTA = `() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const num = v => v === '' || v == null ? null : Number(v);
  const t = {};
  t.pace = num(($('#rlRitmo') || {dataset: {}}).dataset.pace);
  t.ritmoTxt = ($('#rlRitmo b') || {}).textContent;
  t.visitas = num(($('#rlFVis') || {dataset: {}}).dataset.n);
  const xn = id => { const e = $(id); return e ? {x: num(e.dataset.x), n: num(e.dataset.n)} : null; };
  t.cat = xn('#rlFCat'); t.cobRitmo = xn('#rlFCob');
  t.medidores = $$('#exGauges .gCard').map(g => g.classList.contains('off') ? {k: g.dataset.k, off: true} : {k: g.dataset.k, off: false,
    pct: g.querySelector('.gPct').firstChild.textContent,
    seta: (g.querySelector('.rlBola') || {}).textContent || '',
    pt: g.dataset.pctTend === '' ? null : Number(g.dataset.pctTend),
    dia: (() => { const d = g.querySelector('.gDia'); if(!d) return '';
      const c = d.cloneNode(true); c.querySelectorAll('.sr-only').forEach(x => x.remove());
      const cor = d.classList.contains('ok') ? 'ok' : d.classList.contains('no') ? 'no' : '';
      return c.textContent + (/· [+−]?[\\d.]+$/.test(c.textContent) ? '|' + cor : ''); })(),
    temQuadro: !!g.querySelector('.gMR, .gFalta')});
  const h = $('#exrHoje');
  t.hoje = h ? {n: num(h.dataset.n)} : null;
  if(h) $$('#exrHoje .rlGr').forEach(g => { t.hoje[g.dataset.g] = num(g.dataset.n); });
  if(h && $$('#exrHoje .rlGr').length) ['sc', 'ped', 'jaon', 'ja'].forEach(g => { if(t.hoje[g] == null) t.hoje[g] = 0; });
  t.falta = $('#exrFalta') ? $$('#exrFalta tbody tr').map(r => ({k: r.dataset.k, md: num(r.dataset.md),
    falta: num(r.dataset.falta), bat: r.dataset.bat === 'true', cel: r.lastElementChild.textContent})) : null;
  t.semDia = $('#exrSc') ? Object.fromEntries($$('#exrSc .rlBar').map(b => [b.dataset.d, num(b.dataset.n)])) : null;
  t.hojeDia = ($('#exrSc .rlBar.hoje') || {dataset: {}}).dataset.d || '';
  t.cob = $$('#exrCob .rlCob').map(c => ({fonte: c.dataset.fonte, k: c.dataset.k, n: num(c.dataset.n),
    selos: [...c.querySelectorAll('.rlSelo')].map(s => s.textContent), meta: num(c.dataset.meta), real: num(c.dataset.real)}));
  t.vz = $('#exrVz') ? {gap: num($('#exrVz').dataset.gap), ag: num($('#rlVzAg').dataset.n), rev: num($('#rlVzRev').dataset.n),
    porDia: Object.fromEntries($$('#exrVzB .rlVzD').map(b => [b.dataset.d, num(b.dataset.n)]))} : null;
  return t;
}`;

function compara(e, t){
  const dif = [], eq = (a, b, o) => { if(JSON.stringify(a) !== JSON.stringify(b)) dif.push(`${o}: esperado ${JSON.stringify(a)}, tela ${JSON.stringify(b)}`); };
  eq(e.pace, t.pace, 'ritmo hoje'); eq(e.pace + '%', t.ritmoTxt, 'ritmo hoje (texto)');
  eq(e.visitas, t.visitas, 'visitas'); eq(e.cat, t.cat, 'categorias na tendência'); eq(e.cobRitmo, t.cobRitmo, 'coberturas no ritmo');
  eq(e.medidores.map(m => m.k), t.medidores.map(m => m.k), 'medidores (ordem)');
  e.medidores.forEach((m, i) => { const x = t.medidores[i] || {};
    if(m.off){ eq(true, x.off, `${m.k} off`); return; }
    eq(m.pct, x.pct, `${m.k} %`); eq(m.seta, x.seta, `${m.k} seta`); eq(m.pt, x.pt, `${m.k} % da tendência`);
    eq(m.dia, x.dia, `${m.k} rodapé`); eq(false, x.temQuadro, `${m.k} sem quadro nem faltam`); });
  const {semCompraHoje, ...hoje} = e.hoje || {}, ord = o => o && Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
  eq(e.hoje ? ord(hoje) : null, ord(t.hoje), 'Clientes de hoje');
  if(e.falta == null) eq(null, t.falta, 'O que falta hoje (fora)');
  else { eq(e.falta.map(f => f.k), (t.falta || []).map(f => f.k), 'falta (ordem)');
    e.falta.forEach((f, i) => { const x = (t.falta || [])[i] || {};
      eq(f.md, x.md, `${f.k} meta do dia`); eq(f.bat, x.bat, `${f.k} batida`);
      if(f.falta != null) eq(Math.round(f.falta * 1e6) / 1e6, Math.round(x.falta * 1e6) / 1e6, `${f.k} falta`);
      else eq(null, x.falta, `${f.k} falta`); }); }
  eq(e.semDia, t.semDia, 'sem compra por dia');
  if(e.semDia) eq(e.semDia[e.hojeDia] == null ? '' : e.hojeDia, t.hojeDia, 'barra de hoje');
  eq(e.cob.map(c => c.fonte + '|' + c.k), t.cob.map(c => c.fonte + '|' + c.k), 'coberturas (itens e ordem)');
  e.cob.forEach(c => { const x = t.cob.find(y => y.k === c.k && y.fonte === c.fonte) || {};
    eq(c.n, x.n, `${c.k} N`); eq(c.selos, x.selos, `${c.k} selos`); eq(c.meta, x.meta, `${c.k} meta`); eq(c.real, x.real, `${c.k} real`); });
  eq(e.vz, t.vz, 'Venda Zero');
  return dif;
}

// lê a tela da página (Playwright)
const le = page => page.evaluate('(' + LE_ROTA + ')()');

module.exports = {esperado, LE_ROTA, le, compara, DIAS_RL};
