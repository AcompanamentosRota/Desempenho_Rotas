/* Itens por SEGMENTO nas abas ICS GC, Novos Negócios, Todos a Bordo e Prêmia Band (KO, 09/12/2026): recontagem
   INDEPENDENTE, sem nenhuma função do front (só o payload, o online e as duas planilhas, lidas por fora do navegador).
   Usada pela Parte SG do front.test.js (dado sintético) e pela conferência com dado real.

   A regra (README, "Cards por segmento"):
   - ICS GC: os itens da planilha (programa ICS GC) do segmento da GERÊNCIA, em todos os níveis abaixo dela; cada item
     soma TODAS as rotas do escopo que têm o item (R-COB-10);
   - incentivos (NOVOS NEGÓCIOS, TODOS A BORDO, PREMIA BAND): o segmento da PRÓPRIA unidade (rota: escoposRota; sem ele,
     o da supervisão; sem ele, o da gerência; supervisão: o dela, sem ele o da gerência; gerência/grupo/Diretoria: os das
     supervisões, sem nenhum o da gerência); cada item soma só as rotas cuja SUPERVISÃO (sem segmento: a gerência) é do
     segmento do item; no escopo de uma rota, ela mesma;
   - Venda Zero e Imperdoáveis (fora da planilha) ficam no ICS GC como antes; ordem = GROUPS da aba e depois a planilha.
   Ajuste do PR #93 (KO, 09/12/2026):
   - seletor Mista | Segmentada: no escopo com os dois segmentos vale só o escolhido (padrão Mista);
   - ICS GC da MISTA = a lista de hoje (GROUPS.ICS_GC, todas as rotas); ICS GC "Segmentada" num escopo com os dois =
     os itens da segmentada somando só as rotas das gerências segmentadas;
   - a linha EISENBAHN do Todos a Bordo é o INC EISENBAHN 600ML (equivalência; nada de 6º card);
   - item da planilha que o escopo não tem (nenhuma rota com ele) não aparece; os itens da aba de antes (GROUPS) ficam.
   Nada aqui chama o front: as somas são feitas de novo, rota a rota. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PROG = {ICS_GC: 'ICS GC', NOVOS_NEG: 'NOVOS NEGÓCIOS', INCENTIVO: 'TODOS A BORDO', PREMIA: 'PREMIA BAND'};
const FONTES = {itv: ['IND_VOL', 'v'], itc: ['IND_COB', 'c'], itf: ['IND_FAT', 'f']};
const TIPOS = ['COBERTURA', 'VOLUME', 'FATURAMENTO'];
const EQUIV = {'TODOS A BORDO': {'EISENBAHN': 'INC EISENBAHN 600ML'}};

// as duas planilhas, lidas dos arquivos (o mesmo texto que o navegador recebe)
// trocaCv (opcional): a mesma troca de texto que o teste aplica ao caderno_planilha_cv.js servido
function lePlanilhas(dirJs, trocaCv = t => t){
  const c = {};
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(dirJs, 'caderno_planilha.js'), 'utf-8') + ';this.PL = CAD_PLANILHA;', c);
  vm.runInContext(trocaCv(fs.readFileSync(path.join(dirJs, 'caderno_planilha_cv.js'), 'utf-8')) + ';this.CV = CAD_PLANILHA_CV;', c);
  return {PL: c.PL, CV: c.CV};
}

function indice(P){
  const ix = {};
  for(const g in P.DATA) for(const s in P.DATA[g]) for(const r in P.DATA[g][s]) ix[r] = {gc: g, sv: s, no: P.DATA[g][s][r]};
  return ix;
}
const membros = g => String(g).split('+');
const ehVirtual = (P, r) => (P.VIRTUAIS_ROTAS || []).includes(r) || (P.EVENTUAIS_ROTAS || []).includes(r);
const ehNeutra = (P, r) => (P.NEUTRALIZA_ROTAS || []).includes(r);

// rotas do escopo {nivel:'dir'|'gc'|'sv'|'rota', gc, sv, rota} (gc pode ser 'IT+MO'), como os cards somam
function rotasEscopo(P, esc){
  const D = P.DATA, deGc = g => Object.keys(D[g] || {}).flatMap(s => Object.keys(D[g][s]));
  if(esc.nivel === 'dir') return Object.keys(D).flatMap(deGc);
  if(esc.nivel === 'rota') return [esc.rota];
  if(esc.nivel === 'sv') return Object.keys((D[esc.gc] || {})[esc.sv] || {}).filter(r => !ehNeutra(P, r) && !ehVirtual(P, r));
  return membros(esc.gc).flatMap(deGc);
}

function regras(P, {PL, CV}){
  const ix = indice(P), E = PL.escopos || {}, ER = CV.escoposRota || {};
  const segSv = (g, s) => E[s] || E[g] || null;
  const segSoma = r => ix[r] ? segSv(ix[r].gc, ix[r].sv) : null;
  const segRota = r => (ER[r] || {}).segmento || segSoma(r);
  const gcsDe = esc => esc.nivel === 'dir' ? Object.keys(P.DATA) : esc.nivel === 'rota' ? [ix[esc.rota].gc] : membros(esc.gc);
  const unicos = xs => { const s = [...new Set(xs.filter(Boolean))]; return s.length ? s : null; };
  function segmentosBrutos(aba, esc){
    const gcs = gcsDe(esc), deGc = unicos(gcs.map(g => E[g]));
    if(aba === 'ICS_GC') return deGc;
    if(esc.nivel === 'rota') return [segRota(esc.rota)];
    // ajuste 2 do #93: os segmentos da unidade são os das ROTAS dela (todas, Neutraliza e virtuais inclusive)
    if(!Object.keys(E).length) return deGc;
    if(esc.nivel === 'sv') return unicos(Object.keys((P.DATA[esc.gc] || {})[esc.sv] || {}).map(segRota)) || [segSv(esc.gc, esc.sv)];
    return unicos(gcs.flatMap(g => Object.keys(P.DATA[g] || {}).flatMap(s => Object.keys(P.DATA[g][s]))).map(segRota)) || deGc;
  }
  // o padrão do seletor: o segmento da PRÓPRIA unidade (ICS GC e Diretoria: Mista)
  const padrao = (aba, esc) => aba === 'ICS_GC' || esc.nivel === 'dir' ? 'MISTA'
    : (esc.nivel === 'sv' ? segSv(esc.gc, esc.sv) : E[membros(esc.gc)[0]]) === 'SEGMENTADA' ? 'SEGMENTADA' : 'MISTA';
  const escolhido = (aba, esc) => esc.seg || padrao(aba, esc);
  // o escopo tem o seletor: os dois segmentos decidem os itens da aba
  const temSeletor = (aba, esc) => { const s = segmentosBrutos(aba, esc) || []; return s.includes('MISTA') && s.includes('SEGMENTADA'); };
  // esc.seg = o botão escolhido (sem ele, o padrão)
  const segmentos = (aba, esc) => temSeletor(aba, esc) ? [escolhido(aba, esc)] : segmentosBrutos(aba, esc);
  // os itens do programa: um por par fonte+chave, com os segmentos; a ordem é a das linhas (consultor e depois GC/SV)
  function itensDoPrograma(prog){
    const m = new Map();
    for(const l of [...CV.itens, ...PL.itens]){
      if(l.programa !== prog || !TIPOS.includes(l.tipo) || !(l.fonte === 'ind' || FONTES[l.fonte])) continue;
      const chave = l.fonte === 'ind' ? ((EQUIV[prog] || {})[l.chave] || l.chave) : l.chave;
      const key = l.fonte === 'ind' ? chave : `PB ${l.fonte} ${chave}`;
      if(!m.has(key)) m.set(key, {key, fonte: l.fonte, chave, tipo: l.tipo, segs: new Set()});
      m.get(key).segs.add(l.segmento);
    }
    return [...m.values()];
  }
  function itens(aba, esc){
    const segs = segmentos(aba, esc), todos = itensDoPrograma(PROG[aba]);
    const G = aba === 'PREMIA' ? [] : (P.GROUPS[aba] || []), doProg = new Set(todos.map(d => d.key));
    // ICS GC da mista: a lista de hoje (GROUPS, fora o Imperdoáveis sem fonte e a regra da Venda Zero)
    if(aba === 'ICS_GC' && segs.length === 1 && segs[0] === 'MISTA')
      return G.map(k => ({key: k, fonte: 'ind', chave: k, tipo: 'COBERTURA', segs: null, fora: !COV(k)}));
    const fora = G.filter(k => !doProg.has(k)).map(k => ({key: k, fonte: 'ind', chave: k, tipo: 'COBERTURA', segs: null, fora: true}));
    const pos = d => G.includes(d.key) ? G.indexOf(d.key) : G.length;
    const rotas = rotasEscopo(P, esc);
    return [...todos.filter(d => segs.some(s => d.segs.has(s))), ...fora].map((d, i) => ({d, i}))
      .sort((a, b) => pos(a.d) - pos(b.d) || a.i - b.i).map(x => x.d)
      // item da planilha sem nenhuma rota com ele no escopo: não aparece (os da aba de antes ficam)
      .filter(d => G.includes(d.key) || rotasItem(aba, esc, d, rotas).length);
  }
  const COV = k => (P.COV_GRUPO.ICS_GC || []).includes(k);
  // a rota tem o item: indicador do painel disponível; da chave CADERNO_ITENS, o par não nulo
  function par(it, r){
    if(it.fonte === 'ind') { const b = ((ix[r] || {}).no || {indicators: {}}).indicators[it.chave];
      return b && !b.unavailable ? b : null; }
    const C = P.CADERNO_ITENS || {}, [tab, campo] = FONTES[it.fonte], i = (C[tab] || []).indexOf(it.chave);
    const p = i < 0 ? null : (((C.ROTAS || {})[r] || {})[campo] || [])[i];
    return p == null ? null : {meta: p[0], real: p[1]};
  }
  // rotas que somam no item: as do escopo com o item e, nos incentivos (fora do escopo de uma rota), só as do segmento
  // ICS GC "Segmentada" no seletor: só as rotas das gerências segmentadas
  // nos incentivos, cada rota pelo segmento DELA (segRota); com o seletor, só as do segmento escolhido
  const icsSeg = (aba, esc) => aba === 'ICS_GC' && temSeletor(aba, esc) && escolhido(aba, esc) === 'SEGMENTADA';
  const noSeg = (aba, esc, it, r) => {
    if(icsSeg(aba, esc)) return E[(ix[r] || {}).gc] === 'SEGMENTADA';
    if(aba === 'ICS_GC' || esc.nivel === 'rota' || !it.segs || !Object.keys(E).length) return true;
    const s = segRota(r);
    if(!s) return true;
    if(!it.segs.has(s) && !it.segs.has('TODOS')) return false;
    return !temSeletor(aba, esc) || s === escolhido(aba, esc);
  };
  function rotasItem(aba, esc, it, rotas){
    return rotas.filter(r => par(it, r) && noSeg(aba, esc, it, r));
  }
  // só o filtro do segmento (sem exigir o item na rota): o op.rotasItem do premia_invariantes.esperado
  const soSegmento = (aba, esc) => (it, rotas) => rotas.filter(r => noSeg(aba, esc, it, r));
  return {segmentos, segmentosBrutos, temSeletor, padrao, escolhido, itens, rotasItem, par, segSoma, segRota, soSegmento};
}

// o esperado de uma aba num escopo: itens na ordem e, de cada um, Meta e Real somados rota a rota (null = card "off")
function esperado(P, pls, aba, esc){
  const R = regras(P, pls), rotas = rotasEscopo(P, esc);
  // a Venda Zero fica fora do escopo só de Neutraliza (como no painel)
  const soNeutra = rotas.length && rotas.every(r => ehNeutra(P, r));
  return R.itens(aba, esc).filter(it => !it.fora || (it.key === 'VENDAZERO' && !soNeutra)).map(it => {
    const rs = R.rotasItem(aba, esc, it, rotas);
    if(!rs.length) return {key: it.key, fonte: it.fonte, off: true};
    const s = rs.reduce((a, r) => { const b = R.par(it, r); return {meta: a.meta + (b.meta || 0), real: a.real + (b.real || 0)}; },
      {meta: 0, real: 0});
    return {key: it.key, fonte: it.fonte, off: false, meta: s.meta, real: s.real, n: rs.length};
  });
}

/* lê os cards da aba (no navegador): chave (data-k, data-inc-off, data-pb-off; o card "indisponível" do painel não tem
   chave, vai o título), off e, dos cards com número, Meta e Real (data-meta/data-real dos cards da chave; nos do painel, o
   texto "Meta X" / "Real Y" do .cl, como a tela mostra) */
const LE = `() => [...document.querySelectorAll('#lista .ind')].filter(c => !c.classList.contains('filtrado') || true).map(c => {
  const k = c.dataset.k || c.dataset.incOff || c.dataset.pbOff || null, cl = c.querySelector('.cl');
  const linhas = cl ? [...cl.children].map(d => d.textContent.trim()) : [];
  return {k, off: c.classList.contains('off'), tit: (c.querySelector('.tit') || {}).textContent || '',
    meta: c.dataset.meta != null && c.dataset.pb !== 'ind' ? Number(c.dataset.meta) : null,
    real: c.dataset.real != null && c.dataset.pb !== 'ind' ? Number(c.dataset.real) : null,
    metaTxt: (linhas.find(t => /^Meta /.test(t)) || '').slice(5), realTxt: (linhas.find(t => /^Real /.test(t)) || '').slice(5)};
})`;

const fmtCob = v => v.toLocaleString('pt-BR');
const fmtVol = v => Math.round(v).toLocaleString('pt-BR');
// diferenças entre o esperado e o lido (lista vazia = igual)
function compara(P, e, lido, onde = ''){
  const out = [];
  if(e.length !== lido.length) out.push(`${onde}: ${lido.length} cards x ${e.length} esperados (${lido.map(c => c.k).join(',')} x ${e.map(x => x.key).join(',')})`);
  e.forEach((x, i) => {
    const c = lido[i];
    if(!c) return;
    const lab = (P.LABELS || {})[x.key] || '';
    const sa = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
    if(c.k ? c.k !== x.key : !((lab && c.tit.startsWith(lab)) || sa(c.tit) === sa(x.key))) out.push(`${onde}: card ${i} = ${c.k || c.tit} x ${x.key}`);
    if(!!c.off !== !!x.off){ out.push(`${onde} ${x.key}: off ${c.off} x ${x.off}`); return; }
    if(x.off || x.key === 'VENDAZERO') return;
    if(x.fonte !== 'ind'){
      if(Math.abs(c.meta - x.meta) > 1e-6 || Math.abs(c.real - x.real) > 1e-6)
        out.push(`${onde} ${x.key}: ${c.meta}/${c.real} x ${x.meta}/${x.real}`);
      return;
    }
    const vol = /^VOL /.test(x.key), f = vol ? fmtVol : fmtCob;
    if(c.metaTxt !== f(x.meta) || c.realTxt !== f(x.real)) out.push(`${onde} ${x.key}: ${c.metaTxt}/${c.realTxt} x ${f(x.meta)}/${f(x.real)}`);
  });
  return out;
}

/* "puxa a média" esperado na Diretoria (gerências) e na Gerência (supervisões com rota normal, fora Neutraliza, ocultas e
   "sem vendedor"), nas abas ICS GC e Novos Negócios: cada unidade com os itens de cobertura do painel (COV_GRUPO) que a aba
   mostra PARA ELA, somados rota a rota; unidade sem item de cobertura com meta > 0 fica fora; a pior = a menor fração no
   ritmo (a 1ª na ordem, no empate); '' se nenhuma ou se a pior está toda no ritmo. Devolve "rótulo · x de n". */
function puxaEsperado(P, pls, aba, esc){
  const R = regras(P, pls), ordem = [...new Set([...Object.keys(P.GC_NOMES || {}), ...(P.GC_ATIVAS || [])])].filter(g => P.DATA[g]);
  const nat = (a, b) => a.localeCompare(b, 'pt-BR', {numeric: true});
  const unidades = esc.nivel === 'dir'
    ? ordem.map(g => ({rot: `GC.${g}${(P.GC_NOMES || {})[g] ? ' · ' + P.GC_NOMES[g] : ''}`, esc: {nivel: 'gc', gc: g}}))
    : membros(esc.gc).flatMap(g => Object.keys(P.DATA[g] || {}).sort(nat).map(s => ({g, s})))
      .filter(({g, s}) => Object.keys(P.DATA[g][s]).some(r => !ehNeutra(P, r) && !ehVirtual(P, r)))
      .filter(({g, s}) => g === 'AT' || (!(P.OCULTAS || []).includes(s) && !/SEM VENDEDOR/i.test((P.NOME_SUPERVISOR || {})[s] || '')))
      .map(({g, s}) => { const nome = String((P.NOME_SUPERVISOR || {})[s] || '').trim();
        return {rot: s, nome, esc: {nivel: 'sv', gc: g, sv: s}}; });
  if(unidades.length < 2) return '';
  // com o seletor no escopo: só as unidades do segmento escolhido (esc.seg, padrão MISTA)
  const sel = R.temSeletor(aba, esc) ? R.escolhido(aba, esc) : null;
  let pior = null;
  for(const u of unidades){
    if(sel && !(R.segmentosBrutos(aba, u.esc) || []).includes(sel)) continue;
    if(sel) u.esc = {...u.esc, seg: sel};
    const rotas = rotasEscopo(P, u.esc);
    const disp = R.itens(aba, u.esc).filter(it => !it.fora && it.fonte === 'ind' && P.COV_GRUPO[aba].includes(it.key)).map(it => {
      const rs = R.rotasItem(aba, u.esc, it, rotas);
      if(!rs.length) return null;
      const meta = rs.reduce((a, r) => a + (R.par(it, r).meta || 0), 0), real = rs.reduce((a, r) => a + (R.par(it, r).real || 0), 0);
      const pct = meta ? Math.round(real / meta * 100) : null;
      return {meta, ok: pct != null && pct >= P.PACE_ONTEM_PCT};
    }).filter(Boolean);
    if(!disp.length || !disp.some(b => b.meta > 0)) continue;
    const ok = disp.filter(b => b.ok).length, razao = ok / disp.length;
    if(!pior || razao < pior.razao) pior = {u, ok, tot: disp.length, razao};
  }
  return !pior || pior.ok === pior.tot ? '' : {cod: pior.u.rot, ok: pior.ok, tot: pior.tot};
}

module.exports = {PROG, lePlanilhas, rotasEscopo, regras, esperado, LE, compara, puxaEsperado};
