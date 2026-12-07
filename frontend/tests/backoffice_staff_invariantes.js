/* Invariantes do Back Office para staff (backoffice_staff.js), usadas pela Parte AT do front.test.js (dado sintético) e
   pelo bloco "Back Office para staff com dado real" do conferencia_real.test.js.

   A recontagem aqui é INDEPENDENTE: lê o payload.json como objeto e soma na mão, SEM nenhuma função do front (nem
   agrega, nem NUCLEO, nem ritmoGrupo, nem agendaDe). Se a tela e esta recontagem baterem, o caminho do front e a leitura
   crua do dado dizem o mesmo.

   O que se confere (por escopo: gerência, supervisão ou rota):
   (a) cartões do Resumo (3.2): base, compraram, sem compra (no mês e da agenda de hoje), Volume x/5, Coberturas x/n
       (ICS GC + Novos Negócios, a soma dos dois KPIs do painel) e a Venda Zero a reverter;
   (b) medidores (3.3): data-meta e data-real de cada .gCard = a soma das rotas;
   (c) ICS GC · quantos faltam (3.4): a ordem (faltam decrescente, "meta ok" no fim), o FALTAM, REAL / META e a COR de
       cada célula pela régua do ritmo do dia (verde no ritmo; âmbar até AMBAR_PP p.p. abaixo; vermelho abaixo; "—" sem
       meta), na GC e em cada supervisão (ou rota);
   (d) Novos Negócios e Todos a Bordo (3.5): % e REAL / META (Todos a Bordo só nas rotas com o item);
   (e) mapa de calor (3.6): % comprou, sem compra hoje e VZ de cada rota, a faixa de cor e a Neutraliza em cinza e no fim;
   (f) prioridades (3.1): quais aparecem, na ordem fixa, e os números de cada uma.

   Nada daqui imprime nome ou código de cliente: só totais e códigos de gerência, supervisão e rota. */
'use strict';

const AMBAR_PP = 10;
const FAIXAS = {comprou: {verde: 90, ambar: 80}, semHoje: {ambar: 5, vermelho: 10}, vz: {ambar: 10, vermelho: 20}};
const ord = (a, b) => String(a).localeCompare(String(b), 'pt-BR', {numeric: true});

/* índices diretos do payload */
function indices(P){
  const nodo = {}, gcDe = {}, svDe = {};
  for(const gc in P.DATA) for(const sv in P.DATA[gc]) for(const r in P.DATA[gc][sv]){
    nodo[r] = P.DATA[gc][sv][r]; gcDe[r] = gc; svDe[r] = sv; }
  const neu = new Set(P.NEUTRALIZA_ROTAS || []);
  const virt = new Set([...(P.VIRTUAIS_ROTAS || []), ...(P.EVENTUAIS_ROTAS || [])]);
  const semOc = new Set(P.GC_SEM_OCULTAS || []);
  const oculta = sv => !semOc.has(sv.split('.')[1]) && (P.OCULTAS || []).includes(sv);
  return {nodo, gcDe, svDe, neu, virt, oculta};
}
/* rotas do escopo, como o painel: gerência = todas; supervisão = as normais dela; "Neutraliza" = as Neutraliza da
   gerência; rota = ela */
function rotasEscopo(P, idx, {gc, sv = '', rota = ''}){
  const todas = Object.values(P.DATA[gc] || {}).flatMap(s => Object.keys(s));
  if(rota) return [rota];
  if(sv === 'Neutraliza') return todas.filter(r => idx.neu.has(r));
  if(sv) return Object.keys(P.DATA[gc][sv] || {}).filter(r => !idx.neu.has(r) && !idx.virt.has(r));
  return todas;
}
const bl = (idx, r, k) => ((idx.nodo[r] || {}).indicators || {})[k];
/* soma de cobertura (e Venda Zero): meta, real, pct inteiro, no ritmo e o gap */
function somaCob(P, idx, rotas, k){
  let meta = 0, real = 0, n = 0;
  rotas.forEach(r => { const b = bl(idx, r, k); if(!b || b.unavailable) return; meta += b.meta || 0; real += b.real || 0; n++; });
  if(!n) return null;
  const pct = meta ? Math.round(real / meta * 100) : null;
  const vz = k === 'VENDAZERO';
  return {meta, real, pct, onPace: pct != null && (vz ? pct <= 100 : pct >= P.PACE_ONTEM_PCT),
    gap: vz ? Math.max(0, Math.ceil(real - meta)) : null};
}
function somaVol(P, idx, rotas, k){
  let meta = 0, real = 0, tend = 0, n = 0;
  rotas.forEach(r => { const b = bl(idx, r, k); if(!b || b.unavailable) return;
    meta += b.meta || 0; real += b.real || 0; tend += b.tendencia || 0; n++; });
  if(!n) return null;
  const fech = !!P.FECHAMENTO;
  const pT = !fech && meta ? Math.round(tend / meta * 100) : null, pR = meta ? Math.round(real / meta * 100) : null;
  return {meta, real, tend, pct: fech ? pR : pT, onPace: fech ? pR != null && pR >= 100 : pT != null && pT >= 100};
}
const comMeta = b => !!b && b.meta > 0;
function ritmo(P, idx, rotas, g){
  const ks = (P.COV_GRUPO[g] || []);
  const bs = ks.map(k => (g === 'VOLUME' ? somaVol : somaCob)(P, idx, rotas, k)).filter(Boolean);
  return {x: bs.filter(b => b.onPace).length, n: bs.length};
}
function tot(idx, rotas){
  const t = {base: 0, compraram: null, sem: null};
  rotas.forEach(r => { if(idx.virt.has(r)) return; const d = idx.nodo[r] || {};
    t.base += d.baseTotal || 0;
    if(d.compraram != null){ t.compraram = (t.compraram || 0) + d.compraram; t.sem = (t.sem || 0) + d.semCompra; } });
  return t;
}
/* agenda de hoje: rotas com SEM_COMPRA_HOJE, sem virtuais e sem as das supervisões ocultas */
function agenda(P, idx, rotas){
  const o = {ag: 0, sem: 0};
  rotas.forEach(r => { const s = (P.SEM_COMPRA_HOJE || {})[r];
    if(s == null || idx.virt.has(r) || idx.oculta(idx.svDe[r] || '')) return;
    o.ag += (P.VISITAS_DIA.geral || {})[r] || 0; o.sem += s.length; });
  return o;
}
const corRitmo = (P, b) => !b || !(b.meta > 0) || b.pct == null ? null : b.onPace ? 'ok'
  : b.pct >= P.PACE_ONTEM_PCT - AMBAR_PP ? 'amb' : 'no';
const faixa = (v, f, alto) => v == null ? '' : alto ? (v >= f.vermelho ? 'R' : v >= f.ambar ? 'A' : 'V')
  : (v >= f.verde ? 'V' : v >= f.ambar ? 'A' : 'R');
const icsItens = P => (P.GROUPS.ICS_GC || []).filter(k => k !== 'VENDAZERO' && k !== 'IMPERDOAVEIS');
/* unidades do nível de baixo (colunas do 3.4): na gerência, as supervisões com rota normal (sem a linha Neutraliza);
   na supervisão, as rotas não virtuais */
function unidades(P, idx, e, rotas){
  if(e.rota) return [];
  if(e.sv) return rotas.filter(r => !idx.virt.has(r)).sort(ord).map(r => ({cod: r, rotas: [r], neutra: idx.neu.has(r)}));
  return Object.keys(P.DATA[e.gc]).filter(sv => Object.keys(P.DATA[e.gc][sv]).some(r => !idx.neu.has(r) && !idx.virt.has(r)))
    .sort(ord).map(sv => ({cod: sv, rotas: Object.keys(P.DATA[e.gc][sv]).filter(r => !idx.neu.has(r) && !idx.virt.has(r)),
      oculta: idx.oculta(sv)}));
}

/* ---------- o que a tela tem de mostrar ---------- */
function esperado(P, e){
  const idx = indices(P), rotas = rotasEscopo(P, idx, e), t = tot(idx, rotas), ag = agenda(P, idx, rotas);
  const v = ritmo(P, idx, rotas, 'VOLUME'), ics = ritmo(P, idx, rotas, 'ICS_GC'), nn = ritmo(P, idx, rotas, 'NOVOS_NEG');
  const vz = P.FECHAMENTO ? null : somaCob(P, idx, rotas, 'VENDAZERO');
  const us = unidades(P, idx, e, rotas).filter(u => !u.neutra);
  const cards = {base: t.base, compraram: t.compraram, semcompra: t.sem, semHoje: ag.sem,
    volume: `${v.x} / ${v.n}`, coberturas: `${ics.x + nn.x} / ${ics.n + nn.n}`, vz: vz ? vz.gap : null};
  const gauges = {};
  (P.GROUPS.VOLUME || []).forEach(k => { const b = somaVol(P, idx, rotas, k); if(comMeta(b)) gauges[k] = {meta: b.meta, real: b.real}; });
  // 3.4: faltam decrescente, meta ok no fim (empate e meta ok: a ordem do grupo)
  const it = icsItens(P).map((k, i) => ({k, i, b: somaCob(P, idx, rotas, k)})).filter(x => x.b);
  const falta = x => comMeta(x.b) && x.b.real < x.b.meta ? x.b.meta - x.b.real : null;
  it.sort((p, q) => (falta(q) ?? -1) - (falta(p) ?? -1) || (comMeta(q.b) - comMeta(p.b)) || p.i - q.i);
  const tab34 = it.map(x => ({k: x.k, faltam: falta(x), real: x.b.real, meta: x.b.meta,
    cores: [corRitmo(P, x.b), ...us.map(u => corRitmo(P, somaCob(P, idx, u.rotas, x.k)))]}));
  const nn35 = (P.GROUPS.NOVOS_NEG || []).map(k => ({k, b: somaCob(P, idx, rotas, k)}));
  const tab35 = (P.GROUPS.INCENTIVO || []).map(k => { const rs = rotas.filter(r => { const b = bl(idx, r, k); return b && !b.unavailable; });
    return {k, b: rs.length ? somaCob(P, idx, rs, k) : null}; });
  // 3.6 mapa
  const mapa = {};
  const mrotas = e.rota ? rotas : e.sv ? rotas.filter(r => !idx.virt.has(r))
    : Object.keys(P.DATA[e.gc]).flatMap(sv => Object.keys(P.DATA[e.gc][sv])).filter(r => !idx.virt.has(r)
      && (idx.neu.has(r) || us.some(u => u.rotas.includes(r))));
  mrotas.forEach(r => { const d = idx.nodo[r] || {}, n = idx.neu.has(r);
    const comp = d.compraram != null && d.baseTotal ? Math.round(d.compraram / d.baseTotal * 100) : null;
    const s = (P.SEM_COMPRA_HOJE || {})[r], sch = s == null ? null : s.length;
    const z = n || P.FECHAMENTO ? null : somaCob(P, idx, [r], 'VENDAZERO');
    const vzr = z ? z.gap : null;
    mapa[r] = {comp, sch, vz: vzr, neutra: n, cores: n ? ['N', 'N', 'N']
      : [faixa(comp, FAIXAS.comprou), faixa(sch, FAIXAS.semHoje, true), faixa(vzr, FAIXAS.vz, true)]}; });
  return {rotas, cards, gauges, tab34, nn35, tab35, mapa, us, prios: prioridades(P, idx, e, rotas, us, ag, vz)};
}
/* 3.1: ids na ordem fixa, só os que têm o que mostrar, com os números */
function prioridades(P, idx, e, rotas, us, ag, vz){
  const out = [];
  const rank = rotas.filter(r => !idx.virt.has(r) && !idx.neu.has(r) && !idx.oculta(idx.svDe[r] || ''));
  const top = xs => xs.filter(x => x.n > 0).sort((p, q) => q.n - p.n || ord(p.r, q.r)).slice(0, 3);
  if(vz && vz.gap > 0) out.push({id: 'vz', n: vz.gap,
    top: e.rota ? [] : top(rank.map(r => { const z = somaCob(P, idx, [r], 'VENDAZERO'); return {r, n: z ? z.gap : 0}; }))});
  const sdu = !P.FECHAMENTO && P.DIA_HOJE === P.DIA_ONTEM;
  const porR = r => sdu ? ((idx.nodo[r] || {}).semCompra || 0) : ((P.SEM_COMPRA_HOJE || {})[r] || []).length;
  const N = sdu ? (tot(idx, rotas).sem || 0) : ag.sem;
  if(N > 0) out.push({id: 'semcompra', n: N, top: e.rota ? [] : top(rank.map(r => ({r, n: porR(r)}))),
    neu: e.sv === 'Neutraliza' || (e.rota && idx.neu.has(e.rota)) ? 0 : rotas.filter(r => idx.neu.has(r)).reduce((s, r) => s + porR(r), 0)});
  const fora = icsItens(P).map((k, i) => ({k, i, b: somaCob(P, idx, rotas, k)})).filter(x => comMeta(x.b) && !x.b.onPace)
    .map(x => ({...x, f: x.b.meta - x.b.real})).sort((p, q) => q.f - p.f || p.i - q.i).slice(0, 3);
  if(fora.length) out.push({id: 'ics', itens: fora.map(x => x.k), faltam: fora.map(x => x.f)});
  if(!e.rota){
    const covs = [...new Set([...(P.COV_GRUPO.ICS_GC || []), ...(P.COV_GRUPO.NOVOS_NEG || [])])];
    const cand = us.filter(u => !u.oculta && !u.neutra).map(u => {
      const vol = (P.GROUPS.VOLUME || []).map(k => somaVol(P, idx, u.rotas, k)).filter(comMeta);
      const cob = covs.map(k => somaCob(P, idx, u.rotas, k)).filter(comMeta);
      const rf = somaVol(P, idx, u.rotas, 'VOL REFRIGERANTES');
      return {cod: u.cod, x: vol.filter(b => !b.onPace).length + cob.filter(b => !b.onPace).length, n: vol.length + cob.length,
        tr: comMeta(rf) ? (P.FECHAMENTO ? rf.real : rf.tend) / rf.meta : null};
    }).filter(c => c.x > 0).sort((p, q) => q.x - p.x || (p.tr == null) - (q.tr == null) || (p.tr == null ? 0 : p.tr - q.tr) || ord(p.cod, q.cod));
    if(cand[0]) out.push({id: 'atencao', unidade: cand[0].cod, x: cand[0].x, n: cand[0].n});
  }
  const semNome = s => !String(s || '').trim() || /SEM VENDEDOR/i.test(String(s));
  const rs = rotas.filter(r => !idx.virt.has(r) && !idx.neu.has(r) && semNome((idx.nodo[r] || {}).consultor)).sort(ord);
  const svs = e.rota ? [] : (e.sv ? (e.sv === 'Neutraliza' ? [] : [e.sv]) : us.map(u => u.cod))
    .filter(sv => !idx.oculta(sv) && semNome((P.NOME_SUPERVISOR || {})[sv]));
  const ger = !e.sv && !e.rota && !!P.GERENTE_NOMES && !String(P.GERENTE_NOMES[e.gc] || '').trim();
  if(rs.length || svs.length || ger) out.push({id: 'estrutura', rotas: rs, svs, gerente: ger});
  return out;
}

/* ---------- o que a tela mostra (roda DENTRO da página: page.evaluate(LE_RESUMO)) ---------- */
const LE_RESUMO = () => {
  const t = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : null;
  const cor = el => !el ? null : el.classList.contains('bosV') ? 'ok' : el.classList.contains('bosA') ? 'amb'
    : el.classList.contains('bosR') ? 'no' : null;
  const mc = el => !el ? '' : (['bosV', 'bosA', 'bosR', 'bosN'].find(c => el.classList.contains(c)) || ' ').slice(3);
  const q = s => document.querySelector(s), qa = (s, r = document) => [...r.querySelectorAll(s)];
  return {
    tela: (q('#bosCorpo') || {}).dataset && q('#bosCorpo').dataset.tela,
    cards: Object.fromEntries(qa('#bosCartoes .bosCard').map(c => [c.dataset.card, [t(c.querySelector('.bosCardN')), t(c.querySelector('.bosCardX'))]])),
    gauges: qa('#bosGauges .gCard[data-k]').map(g => ({k: g.dataset.k, meta: +g.dataset.meta, real: +g.dataset.real})),
    tab34: qa('#bosIcs tbody tr').map(tr => { const td = qa('td', tr);
      return {k: tr.dataset.k, faltam: t(td[1]), rm: t(td[2]), cores: td.slice(3).map(c => cor(c.querySelector('.bosPill'))),
        nd: td.slice(3).map(c => !!c.querySelector('.bosNd'))}; }),
    selo: t(q('#bosIcs .bosSelo')),
    nn35: qa('#bosNN .bosBarL').map(l => ({k: l.dataset.k, p: t(l.querySelector('.bosBarP')), v: t(l.querySelector('.bosBarV'))})),
    tab35: qa('#bosTaB .bosBarL').map(l => ({k: l.dataset.k, p: t(l.querySelector('.bosBarP')), v: t(l.querySelector('.bosBarV'))})),
    mapa: qa('#bosMapa tr[data-rota]').map(tr => ({r: tr.dataset.rota, comp: tr.dataset.comp, sch: tr.dataset.sch, vz: tr.dataset.vz,
      cores: qa('.bosCel', tr).map(mc), neutra: !!tr.closest('.bosNeu')})),
    blocosMapa: qa('#bosMapa .bosMB').map(b => b.dataset.u),
    // desde 07/12/2026 as prioridades são caixas (.prCx, PRIO.caixas do prioridades.js), com o mesmo conteúdo
    prios: qa('#bosPrioridades .prCx').map(p => ({id: p.dataset.prio, n: +p.dataset.n, tit: t(p.querySelector('.prTit')),
      sub: t(p.querySelector('.prSub'))})),
    agenda: q('.bosAgenda') ? {ag: +q('.bosAgenda').dataset.ag, sem: +q('.bosAgenda').dataset.sem} : null,
  };
};

/* ---------- comparação: devolve a lista de diferenças (vazia = tudo certo) ---------- */
const br = v => Number(v).toLocaleString('pt-BR');
const brN = v => { const r = Math.round(v * 10) / 10; return r.toLocaleString('pt-BR', {maximumFractionDigits: 1}); };
function compara(P, e, tela){
  const x = esperado(P, e), dif = [], ok = (c, m) => { if(!c) dif.push(m); };
  const c = tela.cards;
  ok(c.base && c.base[0] === br(x.cards.base), `(a) base ${c.base} x ${x.cards.base}`);
  ok(c.compraram && c.compraram[0] === (x.cards.compraram == null ? '—' : br(x.cards.compraram)), `(a) compraram ${c.compraram}`);
  ok(c.semcompra && c.semcompra[0] === (x.cards.semcompra == null ? '—' : br(x.cards.semcompra)), `(a) sem compra ${c.semcompra}`);
  ok(x.cards.semcompra == null || (c.semcompra[1] || '').endsWith(`· ${br(x.cards.semHoje)} hoje`), `(a) sem compra hoje ${c.semcompra}`);
  ok(c.volume && c.volume[0] === x.cards.volume, `(a) volume ${c.volume} x ${x.cards.volume}`);
  ok(c.coberturas && c.coberturas[0] === x.cards.coberturas, `(a) coberturas ${c.coberturas} x ${x.cards.coberturas}`);
  ok(c.vz && c.vz[0] === (x.cards.vz == null ? '—' : br(x.cards.vz)), `(a) vz ${c.vz} x ${x.cards.vz}`);
  // (b) medidores
  const gk = Object.keys(x.gauges);
  ok(tela.gauges.length === gk.length, `(b) ${tela.gauges.length} medidores x ${gk.length}`);
  tela.gauges.forEach(g => { const y = x.gauges[g.k];
    ok(y && Math.abs(g.meta - y.meta) < 1e-6 && Math.abs(g.real - y.real) < 1e-6, `(b) medidor ${g.k}`); });
  // (c) 3.4
  ok(tela.tab34.map(l => l.k).join() === x.tab34.map(l => l.k).join(), `(c) ordem ${tela.tab34.map(l => l.k)} x ${x.tab34.map(l => l.k)}`);
  x.tab34.forEach((l, i) => { const v = tela.tab34[i]; if(!v) return;
    const f = l.faltam == null ? (l.meta > 0 ? 'meta ok' : '—') : brN(l.faltam);
    ok(v.faltam === f, `(c) faltam ${l.k}: ${v.faltam} x ${f}`);
    ok(v.rm === `${brN(l.real)} / ${brN(l.meta)}`, `(c) real/meta ${l.k}: ${v.rm}`);
    ok(v.cores.join() === l.cores.join(), `(c) cores ${l.k}: ${v.cores} x ${l.cores}`);
    l.cores.forEach((co, j) => ok(co != null || v.nd[j], `(c) ${l.k} col ${j}: sem meta tem de ser "—"`)); });
  // (d) 3.5
  const barra = (lista, tl, rot) => lista.forEach((l, i) => { const v = tl[i];
    ok(v && v.k === l.k, `(d) ${rot} ordem ${l.k}`); if(!v || !l.b) return;
    ok(v.v === `${brN(l.b.real)} / ${brN(l.b.meta)}`, `(d) ${rot} ${l.k}: ${v.v}`);
    if(l.b.meta > 0) ok((v.p || '').endsWith(`${l.b.pct}%`), `(d) ${rot} ${l.k}: ${v.p} x ${l.b.pct}%`); });
  barra(x.nn35, tela.nn35, 'NN');
  if(tela.tab35.length) barra(x.tab35, tela.tab35, 'TaB');
  // (e) mapa
  const rs = Object.keys(x.mapa);
  ok(tela.mapa.length === rs.length, `(e) ${tela.mapa.length} rotas no mapa x ${rs.length}`);
  tela.mapa.forEach(m => { const y = x.mapa[m.r];
    if(!y){ dif.push(`(e) rota ${m.r} fora do esperado`); return; }
    const s = v => v == null ? '' : String(v);
    ok(m.comp === s(y.comp) && m.sch === s(y.sch) && m.vz === s(y.neutra ? null : y.vz), `(e) números ${m.r}`);
    ok(m.cores.join() === y.cores.join(), `(e) cores ${m.r}: ${m.cores} x ${y.cores}`);
    ok(m.neutra === y.neutra, `(e) Neutraliza ${m.r}`); });
  const iNeu = tela.blocosMapa.indexOf('Neutraliza');
  ok(iNeu === -1 || iNeu === tela.blocosMapa.length - 1, '(e) Neutraliza por último no mapa');
  // (f) prioridades
  ok(tela.prios.map(p => p.id).join() === x.prios.map(p => p.id).join(), `(f) prioridades ${tela.prios.map(p => p.id)} x ${x.prios.map(p => p.id)}`);
  tela.prios.forEach((p, i) => ok(p.n === i + 1, `(f) numeração ${p.id}`));
  x.prios.forEach(p => { const v = tela.prios.find(q => q.id === p.id); if(!v) return;
    const tx = `${v.tit} ${v.sub || ''}`;
    if(p.id === 'vz' || p.id === 'semcompra'){
      ok(tx.includes(br(p.n)), `(f) ${p.id}: ${br(p.n)} fora de "${v.tit}"`);
      p.top.forEach(q => ok(tx.includes(`${q.r} (${br(q.n)})`), `(f) ${p.id}: ${q.r} (${q.n})`));
      if(p.neu) ok(tx.includes(`Neutraliza tem ${br(p.neu)}`), `(f) Neutraliza ${p.neu}`);
    }
    if(p.id === 'ics') ok(v.tit.includes(`faltam ${brN(p.faltam[0])} clientes`), `(f) ics: ${v.tit} x ${p.faltam[0]}`);
    if(p.id === 'atencao') ok(v.tit.includes(`${p.unidade}`) && v.tit.includes(`${p.x} de ${p.n}`), `(f) atenção: ${v.tit} x ${p.unidade} ${p.x}/${p.n}`);
    if(p.id === 'estrutura') p.rotas.forEach(r => ok(v.tit.includes(r), `(f) estrutura sem a rota ${r}`)); });
  return {dif, x};
}

module.exports = {AMBAR_PP, FAIXAS, indices, rotasEscopo, somaCob, somaVol, ritmo, tot, agenda, esperado, compara, LE_RESUMO};
