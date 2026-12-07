/* Invariantes do "Mapa por unidade" e das "Coberturas por unidade" da aba Executiva (07/12/2026; no lugar dos blocos
   "Tendência x Meta", "Sem compra" e "Coberturas" por unidade). Usadas pela Parte AX do front.test.js (dado sintético) e
   pelo bloco "Mapa e Coberturas por unidade com dado real" do conferencia_real.test.js.

   A recontagem aqui é INDEPENDENTE: lê o payload.json como objeto e soma na mão, SEM nenhuma função do front (nem agrega,
   nem NUCLEO, nem ritmoGrupo, nem rotasInc, nem itensEm100). As somas são as do backoffice_staff_invariantes.js (também
   independentes). Só a LISTA de unidades sai daqui também (a regra da cascata: Diretoria = as gerências com dados;
   gerência ou grupo = as supervisões com rota normal, na ordem natural, e a linha "Neutraliza" no fim; supervisão = as
   rotas normais; "Neutraliza" = as rotas Neutraliza).

   Escopo: {nivel: 'dir' | 'gc' | 'sv', gcs: [...], sv}   (sv = código da supervisão ou 'Neutraliza')

   O que se confere:
   (a) Mapa: a ordem das linhas (total primeiro), o código de cada uma e cada célula: Sem compra = sem compra ÷ base (1 casa;
       data-base/data-sem), o desvio de cada categoria = Tendência ÷ Meta − 1 (no fechamento Real ÷ Meta − 1) com o sinal e
       1 casa, cor verde (≥ 0) ou vermelha, "—" sem meta; Coberturas = x / n do ICS GC + Novos Negócios no ritmo (verde com
       x × 2 ≥ n), "—" sem item;
   (b) Coberturas por unidade: as abas e o x/n de cada uma (ICS GC e Novos Negócios no ritmo; Todos a Bordo = itens com
       Real ≥ Meta, o card da aba), as colunas (total + unidades), as linhas do pior para o melhor pelo % do total ("—" no
       fim), cada célula (% real inteiro; Todos a Bordo só nas rotas com o item) e a cor (verde no ritmo; âmbar até 10 p.p.
       abaixo do ritmo do dia; vermelho com "▼" abaixo disso; no fechamento só verde ≥ 100% e vermelho).

   Nada daqui imprime nome ou código de cliente: só totais e códigos de gerência, supervisão e rota. */
'use strict';

const BOS_INV = require('./backoffice_staff_invariantes.js');
const {indices, somaCob, somaVol, tot} = BOS_INV;
const ord = (a, b) => String(a).localeCompare(String(b), 'pt-BR', {numeric: true});
const AMBAR_COB = 10;
const br = (v, c) => v.toLocaleString('pt-BR', {minimumFractionDigits: c, maximumFractionDigits: c});
const fmtD = d => `${d >= 0 ? '+' : '−'}${br(Math.abs(d * 100), 1)}%`;

function escopo(P, idx, e){
  const gcs = (e.gcs || []).filter(g => P.DATA[g]);
  const todas = gs => gs.flatMap(g => Object.values(P.DATA[g]).flatMap(s => Object.keys(s)));
  const normal = r => !idx.neu.has(r) && !idx.virt.has(r);
  if(e.nivel === 'dir'){
    const ativas = (P.GC_NOMES ? Object.keys(P.GC_NOMES) : P.GC_ATIVAS).filter(g => P.DATA[g]);
    return {totCod: 'BAND', rotas: todas(ativas), us: ativas.map(g => ({cod: 'GC.' + g, rotas: todas([g])}))};
  }
  if(e.nivel === 'sv'){
    const neutra = e.sv === 'Neutraliza';
    const rotas = neutra ? todas(gcs).filter(r => idx.neu.has(r)) : gcs.flatMap(g => Object.keys(P.DATA[g][e.sv] || {})).filter(normal);
    return {totCod: e.sv, rotas, us: rotas.filter(r => !idx.virt.has(r)).sort(ord).map(r => ({cod: 'Rota ' + r, rotas: [r]}))};
  }
  const us = gcs.flatMap(g => Object.keys(P.DATA[g]).filter(sv => Object.keys(P.DATA[g][sv]).some(normal)).sort(ord)
    .map(sv => ({cod: sv, rotas: Object.keys(P.DATA[g][sv]).filter(normal)})));
  const neu = todas(gcs).filter(r => idx.neu.has(r));
  if(neu.length) us.push({cod: 'Neutraliza', rotas: neu});
  return {totCod: 'GC.' + gcs.join('+'), rotas: todas(gcs), us};
}
const ritmo = (P, idx, rotas, g) => { const bs = (P.COV_GRUPO[g] || []).map(k => somaCob(P, idx, rotas, k)).filter(Boolean);
  return {x: bs.filter(b => b.onPace).length, n: bs.length}; };
// Todos a Bordo: o item só nas rotas em que ele está disponível
const incDe = (P, idx, rotas, k) => { const rs = rotas.filter(r => { const b = ((idx.nodo[r] || {}).indicators || {})[k];
  return b && !b.unavailable; }); return rs.length ? somaCob(P, idx, rs, k) : null; };
const corCob = (P, b) => !b || b.pct == null ? 'nd' : b.onPace ? 'ok' : !P.FECHAMENTO && b.pct >= P.PACE_ONTEM_PCT - AMBAR_COB ? 'amb' : 'no';

/* o que a tela tem de mostrar */
function esperado(P, e){
  const idx = indices(P), x = escopo(P, idx, e), fech = !!P.FECHAMENTO;
  const cols = [{cod: x.totCod, rotas: x.rotas, tot: true}, ...x.us];
  const mapa = cols.map(u => {
    const t = tot(idx, u.rotas), sem = t.base > 0 && t.sem != null
      ? {txt: `${br(t.sem / t.base * 100, 1)}%`, base: t.base, sem: t.sem} : {txt: '—'};
    const cats = Object.fromEntries((P.GROUPS.VOLUME || []).map(k => { const b = somaVol(P, idx, u.rotas, k);
      if(!b || !(b.meta > 0)) return [k, {txt: '—', cls: 'nd'}];
      const d = (fech ? b.real : b.tend) / b.meta - 1;
      return [k, {txt: fmtD(d), cls: d >= 0 ? 'pos' : 'neg', d}]; }));
    const i = ritmo(P, idx, u.rotas, 'ICS_GC'), n = ritmo(P, idx, u.rotas, 'NOVOS_NEG'), cx = i.x + n.x, cn = i.n + n.n;
    return {u: u.cod, sem, cats, cob: cn ? {txt: `${cx} / ${cn}`, cls: cx * 2 >= cn ? 'pos' : 'neg'} : {txt: '—', cls: 'nd'}};
  });
  const inc = P.GROUPS.INCENTIVO || [];
  const grupos = [['ICS_GC', P.COV_GRUPO.ICS_GC], ['NOVOS_NEG', P.COV_GRUPO.NOVOS_NEG], ...(inc.length ? [['INCENTIVO', inc]] : [])]
    .map(([g, ks]) => {
      const bDe = (k, rotas) => g === 'INCENTIVO' ? incDe(P, idx, rotas, k) : somaCob(P, idx, rotas, k);
      let xn;
      if(g === 'INCENTIVO'){ let a = 0, b = 0;
        ks.forEach(k => { const s = incDe(P, idx, x.rotas, k); if(!s || !(s.meta > 0)) return; b++; if(s.real >= s.meta) a++; });
        xn = {x: a, n: b};
      } else xn = ritmo(P, idx, x.rotas, g);
      const pt = k => { const b = bDe(k, x.rotas); return b && b.pct != null ? b.pct : Infinity; };
      const linhas = ks.map((k, i) => ({k, i, p: pt(k)})).sort((p, q) => p.p - q.p || p.i - q.i).map(({k}) => ({k,
        cels: cols.map(u => { const b = bDe(k, u.rotas), c = corCob(P, b);
          return {u: u.cod, cls: c, txt: c === 'nd' ? '—' : `${c === 'no' ? '▼ ' : ''}${b.pct}%`}; })}));
      return {g, ...xn, linhas};
    });
  return {mapa, cols: cols.map(u => u.cod), grupos};
}

/* lê a tela (no navegador) */
const LE_MAPA = () => {
  const t = document.getElementById('exMapaTab');
  const cls = td => ['pos', 'neg', 'nd'].find(c => td.classList.contains(c)) || '';
  return {
    vis: !document.getElementById('exMapa').hidden && t.getClientRects().length > 0,
    tit: document.getElementById('exTDiv').textContent,
    mapa: [...t.querySelectorAll('tbody tr')].map(tr => ({u: tr.dataset.u, tot: tr.classList.contains('tot'),
      cels: Object.fromEntries([...tr.querySelectorAll('td')].map(td => [td.dataset.c, {txt: td.textContent.trim(), cls: cls(td),
        base: td.dataset.base == null ? null : Number(td.dataset.base), sem: td.dataset.sem == null ? null : Number(td.dataset.sem),
        d: td.dataset.desvio == null ? null : Number(td.dataset.desvio), botao: !!td.querySelector('button.mpIr')}]))})),
    abas: [...document.querySelectorAll('#exCobAbas .fchip')].map(b => ({g: b.dataset.g, x: Number(b.dataset.x), n: Number(b.dataset.n),
      txt: b.textContent, on: b.getAttribute('aria-pressed') === 'true'})),
    cols: [...document.querySelectorAll('#exCob thead th[data-u]')].map(th => th.dataset.u),
    grupos: [...document.querySelectorAll('#exCob tbody')].map(tb => ({g: tb.dataset.g, hidden: tb.hidden,
      linhas: [...tb.querySelectorAll('tr')].map(tr => ({k: tr.dataset.k, cels: [...tr.querySelectorAll('td')].map(td => ({u: td.dataset.u,
        cls: ['ok', 'amb', 'no', 'nd'].find(c => td.classList.contains(c)), txt: td.textContent.trim()}))}))})),
  };
};

/* confere a tela contra a recontagem; devolve as linhas do resumo (só códigos e totais) */
function compara(assert, tela, esp, onde){
  assert.ok(tela.vis, `${onde}: o mapa aparece`);
  assert.deepEqual(tela.mapa.map(l => l.u), esp.mapa.map(l => l.u), `${onde}: linhas do mapa`);
  assert.deepEqual(tela.mapa.map(l => l.tot), esp.mapa.map((_, i) => i === 0), `${onde}: total na 1ª linha`);
  let n = 0;
  tela.mapa.forEach((l, i) => { const e = esp.mapa[i];
    assert.equal(l.cels.sem.txt, e.sem.txt, `${onde} ${l.u}: Sem compra`);
    if(e.sem.base != null) assert.deepEqual([l.cels.sem.base, l.cels.sem.sem], [e.sem.base, e.sem.sem], `${onde} ${l.u}: base e sem compra`);
    for(const k in e.cats){
      const c = l.cels[k];
      assert.ok(c, `${onde} ${l.u} ${k}: célula`);
      assert.deepEqual([c.txt, c.cls], [e.cats[k].txt, e.cats[k].cls], `${onde} ${l.u} ${k}: desvio`);
      if(e.cats[k].d != null) assert.ok(Math.abs(c.d - e.cats[k].d) < 1e-9, `${onde} ${l.u} ${k}: desvio exato ${c.d} x ${e.cats[k].d}`);
      assert.equal(c.botao, e.cats[k].cls !== 'nd', `${onde} ${l.u} ${k}: clicável só com meta`);
      n++;
    }
    assert.deepEqual([l.cels.cob.txt, l.cels.cob.cls], [e.cob.txt, e.cob.cls], `${onde} ${l.u}: Coberturas`);
    n += 2;
  });
  assert.deepEqual(tela.cols, esp.cols, `${onde}: colunas das coberturas`);
  assert.deepEqual(tela.abas.map(a => [a.g, a.x, a.n]), esp.grupos.map(g => [g.g, g.x, g.n]), `${onde}: abas x/n`);
  assert.equal(tela.abas.filter(a => a.on).length, 1, `${onde}: uma aba marcada`);
  assert.deepEqual(tela.grupos.map(g => g.g), esp.grupos.map(g => g.g), `${onde}: grupos`);
  assert.equal(tela.grupos.filter(g => !g.hidden).length, 1, `${onde}: um grupo à vista`);
  tela.grupos.forEach((g, i) => { const e = esp.grupos[i];
    assert.deepEqual(g.linhas.map(l => l.k), e.linhas.map(l => l.k), `${onde} ${g.g}: ordem dos itens (pior para melhor)`);
    g.linhas.forEach((l, j) => { assert.deepEqual(l.cels, e.linhas[j].cels, `${onde} ${g.g} ${l.k}: células`); n += l.cels.length; });
  });
  const t = esp.mapa[0], k0 = Object.keys(t.cats)[0];
  return {onde, total: t.u, unidades: esp.mapa.length - 1, semCompra: t.sem.txt, [k0 || 'refri']: k0 ? t.cats[k0].txt : '—',
    coberturas: t.cob.txt, abas: esp.grupos.map(g => `${g.x}/${g.n}`).join(' · '), celulas: n};
}

/* os blocos ANTIGOS da main (para o "= o número que o bloco antigo mostrava"): lidos no front de antes, no mesmo escopo */
const LE_ANTIGO = () => ({
  divs: Object.fromEntries([...document.querySelectorAll('#exDivs .dv')].map(dv => [dv.dataset.k,
    Object.fromEntries([...dv.querySelectorAll('.dRow')].map(r => [r.dataset.u, r.querySelector('.dVal').textContent.trim()]))])),
  sem: Object.fromEntries([...document.querySelectorAll('#exSemc .hRow')].map(r => [r.dataset.u, r.querySelector('.hVal').textContent.trim()])),
  cob: Object.fromEntries([...document.querySelectorAll('#exCob tbody tr')].map(tr => [tr.dataset.u,
    Object.fromEntries([...tr.querySelectorAll('td[data-g]')].map(td => [`${td.dataset.g}|${td.dataset.k}`, td.textContent.trim()]))])),
});
/* cada célula do mapa e da tabela nova = a do bloco antigo (unidade sem meta: fora do bloco antigo e "—" no novo) */
function comparaAntigo(assert, tela, antigo, onde){
  let n = 0;
  for(const l of tela.mapa){
    const s = antigo.sem[l.u];
    assert.equal(l.cels.sem.txt, s == null ? '—' : s, `${onde} ${l.u}: Sem compra x bloco antigo`); n++;
    for(const k in antigo.divs){
      const v = antigo.divs[k][l.u];
      assert.equal(l.cels[k].txt, v == null ? '—' : v, `${onde} ${l.u} ${k}: desvio x bloco antigo`); n++;
    }
  }
  for(const g of tela.grupos) for(const lin of g.linhas) for(const c of lin.cels){
    const v = (antigo.cob[c.u] || {})[`${g.g}|${lin.k}`];
    assert.ok(v != null, `${onde} ${c.u} ${g.g} ${lin.k}: célula no bloco antigo`);
    assert.equal(c.txt.replace(/^▼ /, ''), v, `${onde} ${c.u} ${g.g} ${lin.k}: % x bloco antigo`); n++;
  }
  return n;
}

/* os blocos por unidade que o Mapa por unidade (07/12/2026) trocou: a Tendência x Meta / Mapa (a section do #exTDiv, que no
   "Abrir por" canal, cliente ou KA traz o bloco por dimensão de sempre), o Sem compra (#exSemc), as Coberturas (#exCob) e a
   linha dupla de antes; desde a Agenda de hoje no desenho do Mapa (KO, 07/12/2026) também a Agenda (#exAgenda, a section
   #exAg com o cabeçalho), que tem conferência própria (agenda_invariantes.js, Parte AY). TIRA_UN é o código de uma função (clone do #exec) => clone, rodado no
   navegador por eval: os antes x depois tiram os blocos dos DOIS lados (e juntam os espaços entre as marcas, que mudam com a
   linha dupla) e comparam o resto byte a byte; os blocos novos têm conferência própria (Parte AX e o bloco "Mapa e Coberturas
   por unidade" do conferencia_real.test.js). */
const TIRA_UN = `c => {
  for(const s of ['#exTDiv', '#exSemc', '#exCob', '#exAgenda']){ const e = c.querySelector(s), b = e && e.closest('.bloco'); if(b) b.remove(); }
  const d = c.querySelector('.dupla');
  if(d){ const ag = d.querySelector('#exAg'); if(ag){ ag.hidden = d.hidden || d.classList.contains('exrOff') || ag.hidden; d.replaceWith(ag); } else d.remove(); }
  return c; }`;
const juntaEsp = h => h.replace(/>\s+</g, '><');

module.exports = {esperado, compara, LE_MAPA, LE_ANTIGO, comparaAntigo, escopo, AMBAR_COB, TIRA_UN, juntaEsp};
