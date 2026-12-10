/* Invariantes da aba Prêmia Band e do selo "BATEU!" das abas de incentivo (KO, 09/12/2026).
   Recontagem INDEPENDENTE: só os JSONs (payload, o online que a página está usando) e as planilhas de segmentação lidas por
   fora (caderno_planilha_cv.js / caderno_planilha.js, que são só constantes de dados), sem nenhuma função do front (nada de
   agrega, NUCLEO, realOnline, itensEm100...). Usada pela Parte PB do front.test.js (sintético) e pelo bloco "Prêmia Band com
   dado real" do conferencia_real.test.js.

   - itensPb(cv, pl): os itens do programa PREMIA BAND, na ordem da planilha, um por par (fonte, chave); key = a do card.
   - rotasEscopo(P, esc): as rotas que o painel soma em cada escopo ({nivel:'dir'} | {nivel:'gc', gc: 'G1' | 'IT+MO'} |
     {nivel:'sv', gc, sv} | {nivel:'neu', gc} | {nivel:'rota', rota}).
   - esperado(P, ON, rotas, itens, op): por item, Meta, Real, tendência e meta do dia (volume), rotas com o item, o online de
     hoje e o Real + online (KS TT: online.json do painel; os itens da chave, desde a Etapa B: itensCaderno do online.json,
     a cobertura pela união com o COBERTOS_CADERNO), as oportunidades do dia (agenda de hoje fora do COBERTOS_CADERNO) e o
     selo; e o card do topo (x / n itens na meta). op.statusOnline = CONFIG.STATUS_INCLUI_ONLINE.
   - listaPb(P, ON, rotas, chave): a lista de clientes de uma cobertura da chave (roster − COBERTOS_CADERNO) por rota, com
     quantos estão riscados (pedido de hoje); só contagens.
   - LE_PB: texto de uma função para o page.evaluate, que lê os cards e o card do topo (só data-* e textos).
   - compara(esp, tela): a lista das diferenças (vazia = igual). Nunca nome nem PV de cliente: só chaves e totais.
   - bateuNn(P, ON, rotas, ks) / LE_BATEU: o selo nos cards de Novos Negócios e Todos a Bordo (cobertura: clientes distintos
     no Real ou no online de hoje). */
'use strict';

const FONTES = {itv: {campo: 'v', tab: 'IND_VOL'}, itc: {campo: 'c', tab: 'IND_COB'}, itf: {campo: 'f', tab: 'IND_FAT'}};
const ONL = {itv: 'volume', itc: 'clientes', itf: 'faturamento'};
// online de hoje do item da chave nas rotas (null sem o dado: sem online, sem itensCaderno, item fora das IND_*)
function onlChave(ON, it, rs){
  const I = ON && ON.itensCaderno;
  if(!I || !Array.isArray(I[FONTES[it.fonte].tab]) || !I[FONTES[it.fonte].tab].includes(it.chave) || !I[ONL[it.fonte]]) return null;
  let t = 0;
  for(const r of rs){
    if(it.fonte === 'itf') t += I.faturamento[r] || 0;
    else if(it.fonte === 'itv') t += (I.volume[r] || {})[it.chave] || 0;
    else t += ((I.clientes[r] || {})[it.chave] || []).length;
  }
  return t;
}
const pvsHoje = (ON, it, r) => ((((ON || {}).itensCaderno || {}).clientes || {})[r] || {})[it.chave] || [];
const cobCad = (P, it, r) => ((P.COBERTOS_CADERNO || {})[r] || {})[it.chave] || [];
function listaPb(P, ON, rotas, chave){
  const it = {fonte: 'itc', chave}, out = {};
  for(const r of rotas){
    const ja = new Set(cobCad(P, it, r)), hoje = new Set(pvsHoje(ON, it, r));
    const l = ((P.CLIENT_ROSTER || {})[r] || []).filter(c => !ja.has(c[0]));
    out[r] = {n: l.length, riscados: l.filter(c => hoje.has(c[0])).length};
  }
  return out;
}
const disp = b => !!b && !b.unavailable;

function itensPb(cv, pl){
  const linhas = [...((cv && cv.itens) || []), ...((pl && pl.itens) || [])], out = [];
  for(const l of linhas){
    if(l.programa !== 'PREMIA BAND' || !(l.fonte === 'ind' || FONTES[l.fonte])) continue;
    if(out.some(x => x.fonte === l.fonte && x.chave === l.chave)) continue;
    out.push({key: l.fonte === 'ind' ? l.chave : `PB ${l.fonte} ${l.chave}`, fonte: l.fonte, chave: l.chave, tipo: l.tipo});
  }
  return out;
}
// os cargos que trazem o programa em cada planilha (para o Passo 0: o GERENTE COMERCIAL não tem)
const cargosPb = pl => [...new Set(((pl && pl.itens) || []).filter(l => l.programa === 'PREMIA BAND').map(l => l.cargo))];

const virtual = (P, r) => (P.VIRTUAIS_ROTAS || []).includes(r) || (P.EVENTUAIS_ROTAS || []).includes(r);
const neutra = (P, r) => (P.NEUTRALIZA_ROTAS || []).includes(r);
const membros = g => String(g).split('+');
function rotasEscopo(P, esc){
  const D = P.DATA, deGc = g => Object.values(D[g] || {}).flatMap(s => Object.keys(s));
  if(esc.nivel === 'dir') return Object.keys(D).flatMap(deGc);
  if(esc.nivel === 'gc') return membros(esc.gc).flatMap(deGc);
  if(esc.nivel === 'neu') return membros(esc.gc).flatMap(deGc).filter(r => neutra(P, r));
  if(esc.nivel === 'sv') return membros(esc.gc).flatMap(g => Object.keys((D[g] || {})[esc.sv] || {}))
    .filter(r => !neutra(P, r) && !virtual(P, r));
  return [esc.rota];
}
function noDe(P){
  const m = {};
  for(const g of Object.keys(P.DATA)) for(const s of Object.keys(P.DATA[g])) for(const r of Object.keys(P.DATA[g][s])) m[r] = P.DATA[g][s][r];
  return m;
}

function esperado(P, ON, rotas, itens, op){
  op = op || {};
  const fech = !!P.FECHAMENTO, nos = noDe(P), C = P.CADERNO_ITENS, online = !fech && !!ON;
  const vis = rs => rs.filter(r => !virtual(P, r)).length;
  const out = [];
  for(const it of itens){
    const e = {key: it.key, fonte: it.fonte};
    let rs = [], meta = 0, real = 0, tend = 0, md = null, ro = null, onl = null, opo = null;
    const reais = {};
    // itens por segmento (KO, 09/12/2026): op.rotasItem(it, rotas) = as rotas do escopo que somam no item (as do segmento
    // dele; segmento_invariantes.js); sem ela, todas
    const base = op.rotasItem ? op.rotasItem(it, rotas) : rotas;
    if(it.fonte === 'ind'){
      rs = base.filter(r => disp(((nos[r] || {}).indicators || {})[it.chave]));
      for(const r of rs){ const b = nos[r].indicators[it.chave]; meta += b.meta || 0; real += b.real || 0; }
      if(online){
        ro = 0;
        for(const r of rs){
          const cob = new Set(((P.COBERTOS || {})[r] || {})[it.chave] || []);
          const hoje = (((ON.clientes || {})[r]) || {})[it.chave] || [];
          ro += (nos[r].indicators[it.chave].real || 0) + hoje.filter(pv => !cob.has(pv)).length;
        }
      }
    } else if(C && Array.isArray(C[FONTES[it.fonte].tab])){
      const i = C[FONTES[it.fonte].tab].indexOf(it.chave);
      for(const r of base){
        const par = i < 0 ? null : (((C.ROTAS || {})[r] || {})[FONTES[it.fonte].campo] || [])[i];
        if(par == null) continue;
        rs.push(r); meta += par[0] || 0; real += par[1] || 0; reais[r] = par[1] || 0;
        if(it.fonte === 'itv'){ tend += par[4] || 0; if(par[3] != null) md = (md || 0) + par[3]; }
      }
    }
    if(it.fonte !== 'ind' && rs.length){
      onl = onlChave(ON, it, rs);
      const temCob = !!P.COBERTOS_CADERNO;
      if(online && onl != null && (it.fonte !== 'itc' || temCob)){
        if(it.fonte !== 'itc') ro = real + onl;
        else { ro = 0; for(const r of rs){ const ja = new Set(cobCad(P, it, r)); ro += reais[r] + pvsHoje(ON, it, r).filter(pv => !ja.has(pv)).length; } }
      }
      if(it.fonte === 'itc') opo = !temCob ? 0 : rs.reduce((a, r) => { const ja = new Set(cobCad(P, it, r));
        return a + ((P.CLIENTES_HOJE || {})[r] || []).filter(c => !ja.has(c[0])).length; }, 0);
    }
    e.n = rs.length;
    e.nRotas = vis(rs) < vis(rotas) ? vis(rs) : null;      // "· n rotas" só quando nem todas têm o item
    if(!rs.length){ e.off = true; out.push(e); continue; }
    Object.assign(e, {off: false, meta, real, ro, onl, opo});
    if(it.fonte === 'itv'){ e.tend = fech ? null : tend; e.md = fech ? null : md; }
    /* faturamento (R$), decisão da Karen (09/12/2026): meta do dia = (Meta − Real) ÷ (TOTAL_DIAS_UTEIS − DIA_ONTEM), crua;
       caixa: fechamento "online hoje" neutra; dia não útil "sem meta do dia" neutra; Real >= Meta "Meta batida!" verde;
       senão "meta do dia R$ X" (X arredondado só no fim), verde com online >= meta do dia, vermelha abaixo, neutra sem online */
    if(it.fonte === 'itf'){
      const rest = (P.TOTAL_DIAS_UTEIS || 0) - (P.DIA_ONTEM || 0), semDia = !fech && P.DIA_HOJE === P.DIA_ONTEM;
      e.mdFat = fech || !(meta > 0) || rest <= 0 ? null : (meta - real) / rest;
      const rs$ = v => `R$ ${Math.round(v).toLocaleString('pt-BR')}`, onC = online ? onl : null;
      e.caixa = fech ? {cor: 'nd', rot: 'online hoje'}
        : semDia ? {cor: 'nd', rot: /^sem meta do dia/}
        : meta > 0 && real >= meta ? {cor: 'ok', rot: 'Meta batida!'}
        : e.mdFat == null ? {cor: 'nd', rot: 'meta do dia —'}
        : {cor: onC == null ? 'nd' : onC >= e.mdFat ? 'ok' : 'no', rot: `meta do dia ${rs$(e.mdFat)}`};
    }
    e.bateu = meta > 0 && (ro == null ? real : ro) >= meta;
    e.naMeta = meta > 0 && (real >= meta || (!!op.statusOnline && ro != null && ro >= meta));
    out.push(e);
  }
  const comMeta = out.filter(e => !e.off && e.meta > 0);
  return {itens: out, topo: {n: comMeta.length, x: comMeta.filter(e => e.naMeta).length}};
}

/* lê a aba (página no painel, aba Prêmia Band): cards na ordem e o card do topo */
const LE_PB = `() => {
  const num = s => s === '' || s == null ? null : Number(s);
  const cards = [...document.querySelectorAll('#lista .ind')].map(c => {
    if(c.dataset.pbOff != null) return {key: c.dataset.pbOff, off: true, txt: c.querySelector('.semdado').textContent,
      nRotas: ((c.querySelector('.pbRotas') || {}).textContent || '').replace(/\\D/g, '') || null};
    const nr = ((c.querySelector('.pbRotas') || {}).textContent || '').replace(/\\D/g, '');
    return {key: c.dataset.k, off: false, meta: num(c.dataset.meta), real: num(c.dataset.real), tend: num(c.dataset.tend),
      md: num(c.dataset.md), bateu: !!c.querySelector('.acao.bateu'), nRotas: nr ? Number(nr) : null,
      selo: (c.querySelector('.bateuSelo') || {}).textContent || '', falta: !!c.querySelector('.acao.falta'),
      onl: num(c.dataset.onl), ro: num(c.dataset.ro), constr: /em construção/.test(c.textContent),
      obox: !!c.querySelector('.cr .obox'), oboxNum: ((c.querySelector('.cr .obox b') || {}).textContent || '').trim(),
      oboxCor: ['ok', 'no', 'nd'].find(x => (c.querySelector('.cr .obox') || {classList: {contains: () => false}}).classList.contains(x)) || '',
      oboxRot: ((c.querySelector('.cr .obox span') || {}).textContent || '').trim(),
      opo: !!c.querySelector('.opo'), opoN: Number(((c.querySelector('.opo') || {}).textContent || '').match(/oportunidades do dia (\\d+)/)?.[1] || 0)};
  });
  const nr = document.getElementById('nRitmo').textContent.match(/(\\d+)\\s*\\/\\s*(\\d+)/);
  const st = document.getElementById('stRitmo');
  return {cards, topo: {rot: document.getElementById('lRitmo').textContent, x: nr ? Number(nr[1]) : null, n: nr ? Number(nr[2]) : null,
    status: st.hidden ? null : st.querySelector('.stMarca').textContent, faixa: document.getElementById('cRitmo').classList.contains('stBateu')}};
}`;

function compara(e, t){
  const dif = [], perto = (a, b) => a == null || b == null ? a === b : Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a));
  const ks = t.cards.map(c => c.key), ke = e.itens.map(x => x.key);
  if(ks.join('|') !== ke.join('|')) dif.push(`ordem: ${ks.join(', ')} x ${ke.join(', ')}`);
  for(const x of e.itens){
    const c = t.cards.find(y => y.key === x.key);
    if(!c){ dif.push(`${x.key}: sem card`); continue; }
    if(!!c.off !== !!x.off){ dif.push(`${x.key}: off ${c.off} x ${x.off}`); continue; }
    if((c.nRotas || null) !== (x.nRotas || null)) dif.push(`${x.key}: rotas ${c.nRotas} x ${x.nRotas}`);
    if(x.off){ if(c.txt !== 'Sem meta') dif.push(`${x.key}: "${c.txt}"`); continue; }
    for(const f of ['meta', 'real']) if(!perto(c[f], x[f])) dif.push(`${x.key}: ${f} ${c[f]} x ${x[f]}`);
    if(x.fonte === 'itv') for(const f of ['tend', 'md']) if(!perto(c[f], x[f])) dif.push(`${x.key}: ${f} ${c[f]} x ${x[f]}`);
    if(c.bateu !== x.bateu) dif.push(`${x.key}: BATEU! ${c.bateu} x ${x.bateu}`);
    if(c.bateu && c.selo !== '✓ BATEU!') dif.push(`${x.key}: selo "${c.selo}"`);
    if(c.bateu && c.falta) dif.push(`${x.key}: "faltam" junto do selo`);
    // os itens da chave (Etapa B): caixa Online com o online do itensCaderno ("—" sem ele), Real + online, oportunidades
    if(x.fonte !== 'ind'){
      if(c.constr) dif.push(`${x.key}: ainda "em construção"`);
      if(!c.obox) dif.push(`${x.key}: sem caixa Online`);
      if(!perto(c.onl, x.onl)) dif.push(`${x.key}: online ${c.onl} x ${x.onl}`);
      if(!perto(c.ro, x.ro)) dif.push(`${x.key}: Real + online ${c.ro} x ${x.ro}`);
      if(x.onl == null && c.oboxNum !== '—') dif.push(`${x.key}: caixa "${c.oboxNum}" sem online`);
      if(x.fonte === 'itc' && c.opoN !== x.opo) dif.push(`${x.key}: oportunidades ${c.opoN} x ${x.opo}`);
      if(x.fonte !== 'itc' && c.opo && x.fonte !== 'itv') dif.push(`${x.key}: oportunidades no card`);
      if(x.caixa){
        if(c.oboxCor !== x.caixa.cor) dif.push(`${x.key}: caixa ${c.oboxCor} x ${x.caixa.cor}`);
        const okRot = x.caixa.rot instanceof RegExp ? x.caixa.rot.test(c.oboxRot) : c.oboxRot === x.caixa.rot;
        if(!okRot) dif.push(`${x.key}: caixa "${c.oboxRot}" x "${x.caixa.rot}"`);
      }
    }
  }
  const tp = t.topo;
  if(tp.rot !== 'Itens na meta') dif.push(`topo: rótulo "${tp.rot}"`);
  if(tp.x !== e.topo.x || tp.n !== e.topo.n) dif.push(`topo: ${tp.x}/${tp.n} x ${e.topo.x}/${e.topo.n}`);
  const bat = e.topo.n > 0 && e.topo.x === e.topo.n;
  if(e.topo.n === 0 ? tp.status !== null : tp.status !== (bat ? 'BATEU!' : '-')) dif.push(`topo: Status "${tp.status}"`);
  if(tp.faixa !== bat) dif.push(`topo: faixa verde ${tp.faixa}`);
  return dif;
}

/* selo nas abas Novos Negócios e Todos a Bordo: por item (as rotas do card), Meta > 0 e (Real ou, com online, Real ∪ online)
   >= Meta. rotasDoItem(k) = as rotas que o card soma (Todos a Bordo: as com o item disponível). */
function bateuCob(P, ON, k, rs){
  const nos = noDe(P), online = !P.FECHAMENTO && !!ON;
  let meta = 0, real = 0, ro = 0, n = 0;
  for(const r of rs){
    const b = ((nos[r] || {}).indicators || {})[k];
    if(!disp(b)) continue;
    n++; meta += b.meta || 0; real += b.real || 0;
    const cob = new Set(((P.COBERTOS || {})[r] || {})[k] || []);
    ro += (b.real || 0) + ((((ON || {}).clientes || {})[r] || {})[k] || []).filter(pv => !cob.has(pv)).length;
  }
  if(!n) return null;
  return {meta, real, ro: online ? ro : null, bateu: meta > 0 && (online ? ro : real) >= meta,
          naMeta: meta > 0 && (real >= meta || (online && ro >= meta))};
}
const LE_BATEU = `() => Object.fromEntries([...document.querySelectorAll('#lista .ind[data-k]')].map(c => [c.dataset.k,
  {bateu: !!c.querySelector('.acao.bateu'), falta: !!c.querySelector('.acao.falta')}]))`;

module.exports = {itensPb, cargosPb, rotasEscopo, esperado, LE_PB, compara, bateuCob, LE_BATEU, FONTES, noDe, virtual, neutra,
  listaPb, onlChave};
