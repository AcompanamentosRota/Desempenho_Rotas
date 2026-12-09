/* Fechamentos dos meses anteriores (Etapa B, 08/12/2026; Parte BF do front.test.js e bloco do conferencia_real.test.js).

   Recontagem INDEPENDENTE do fechamentos.json (sem nenhuma função do front: nem FECH, nem agrega): para um escopo
   {gc, sv, rota} e um mês, as linhas da página (total e unidades), com Meta e Real crus, e o texto esperado de cada
   célula (volume e % com uma casa, Dif com sinal, "—" sem valor). E o sintético do arquivo para o payload de teste.

   Regras (as do pedido, recontadas aqui): gerência → o total = GC do arquivo (não a soma) e as supervisões DO MÊS
   (SV_DA_ROTA das rotas com GC_DA_ROTA = gc), cada uma só com as rotas normais; "Neutraliza" (NEUTRALIZA_ROTAS do
   payload) por último; virtuais (VIRTUAIS_ROTAS sem as EV*) e EV* (EVENTUAIS_ROTAS ou sufixo -EV) sem linha, com nota.
   Supervisão → as rotas normais dela no mês ("Neutraliza" = as Neutraliza da gerência), total = a soma. Rota → só ela. */
'use strict';

const NEUTRA = 'Neutraliza';
const nat = (a, b) => String(a).localeCompare(String(b), 'pt-BR', {numeric: true, sensitivity: 'base'});

// formatação esperada, escrita à mão: 1 casa, ponto de milhar, vírgula decimal, .5 sobe; Dif com + e − (U+2212)
function f1(v){
  let x = Math.round(v * 10) / 10; if(x === 0) x = 0;
  const [i, d] = Math.abs(x).toFixed(1).split('.');
  return (x < 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + d;
}
const tVol = v => v == null ? '—' : f1(v);
const tDif = v => { if(v == null) return '—'; const x = Math.round(v * 10) / 10;
  return (x > 0 ? '+' : x < 0 ? '−' : '') + f1(Math.abs(v)); };
const tPct = v => v == null ? '—' : f1(v) + '%';

function classes(P){
  const ev = new Set(P.EVENTUAIS_ROTAS || []), virt = new Set(P.VIRTUAIS_ROTAS || []), neu = new Set(P.NEUTRALIZA_ROTAS || []);
  const ehEv = r => ev.has(r) || /-EV$/.test(r);
  return {ehEv, ehVirt: r => virt.has(r) && !ehEv(r), ehNeu: r => neu.has(r)};
}
function somaRotas(m, rotas, i){
  let meta = 0, real = 0, n = 0;
  rotas.forEach(r => { const x = m.ROTAS[r] && m.ROTAS[r][i]; if(x){ n++; meta += x[0]; real += x[1]; } });
  return n ? {meta, real} : null;
}
const celula = s => s ? {meta: s.meta, real: s.real, dif: s.real - s.meta, pct: s.meta > 0 ? s.real / s.meta * 100 : null}
  : {meta: null, real: null, dif: null, pct: null};

/* o mês `anomes` (padrão o mais recente) no escopo: {anomes, label, nivel, vazio, cats:[{k, total, linhas:[{u, ...}], notas}]} */
function esperado(F, P, e, anomes){
  const ms = F.MESES.slice().sort((a, b) => String(b.ANOMES).localeCompare(String(a.ANOMES)));
  const m = anomes ? ms.find(x => String(x.ANOMES) === String(anomes)) : ms[0];
  const C = classes(P);
  const daGc = Object.keys(m.ROTAS).filter(r => m.GC_DA_ROTA[r] === e.gc);
  let nivel, total, linhas, virt = [], ev = [], vazio = '';
  if(e.rota){
    nivel = 'rota'; total = {u: 'Rota ' + e.rota, rotas: m.ROTAS[e.rota] ? [e.rota] : []}; linhas = [];
    if(!m.ROTAS[e.rota]) vazio = 'rota';
  } else if(e.sv){
    nivel = 'sv';
    const rs = daGc.filter(r => !C.ehEv(r) && !C.ehVirt(r) && (e.sv === NEUTRA ? C.ehNeu(r) : !C.ehNeu(r) && m.SV_DA_ROTA[r] === e.sv)).sort(nat);
    total = {u: e.sv, rotas: rs}; linhas = rs.map(r => ({u: r, rotas: [r]}));
    if(!rs.length) vazio = 'sv';
  } else {
    nivel = 'gc'; total = {u: 'GC.' + e.gc, gcDoArquivo: true};
    const normais = daGc.filter(r => !C.ehEv(r) && !C.ehVirt(r) && !C.ehNeu(r));
    linhas = [...new Set(normais.map(r => m.SV_DA_ROTA[r]))].sort(nat)
      .map(sv => ({u: sv, rotas: normais.filter(r => m.SV_DA_ROTA[r] === sv)}));
    const neu = daGc.filter(r => C.ehNeu(r) && !C.ehEv(r) && !C.ehVirt(r));
    if(neu.length) linhas.push({u: NEUTRA, rotas: neu});
    virt = daGc.filter(C.ehVirt); ev = daGc.filter(C.ehEv);
    if(!m.GC[e.gc]) vazio = 'gc';
  }
  const ks = P.GROUPS.VOLUME;
  const cats = ks.map(k => {
    const i = m.IND.indexOf(k);
    const tot = total.gcDoArquivo ? (m.GC[e.gc] && m.GC[e.gc][i] ? {meta: m.GC[e.gc][i][0], real: m.GC[e.gc][i][1]} : null)
      : somaRotas(m, total.rotas, i);
    const notas = [];
    const sv_ = somaRotas(m, virt, i), se = somaRotas(m, ev, i);
    if(sv_) notas.push({tipo: 'virt', ...sv_}); if(se) notas.push({tipo: 'ev', ...se});
    return {k, total: {u: total.u, ...celula(tot)}, linhas: linhas.map(l => ({u: l.u, ...celula(somaRotas(m, l.rotas, i))})), notas,
      somaLinhas: linhas.length ? linhas.reduce((s, l) => { const x = somaRotas(m, l.rotas, i); return x ? {meta: s.meta + x.meta, real: s.real + x.real} : s; }, {meta: 0, real: 0}) : null};
  });
  return {anomes: String(m.ANOMES), label: m.MES_LABEL, nivel, vazio, cats};
}
// a evolução: por categoria, o % do total do escopo em cada mês, do mais antigo (M-3) para o mais recente (M-1)
function evolucao(F, P, e){
  const ms = F.MESES.slice().sort((a, b) => String(a.ANOMES).localeCompare(String(b.ANOMES)));
  const xs = ms.map(m => esperado(F, P, e, m.ANOMES));
  return P.GROUPS.VOLUME.map((k, j) => ({k, meses: xs.map(x => ({anomes: x.anomes, pct: x.vazio ? null : x.cats[j].total.pct}))}));
}

/* lê o painel aberto da página (roda no navegador): {anomes, nivel, selo, cats:[{k, linhas:[{u, meta, real, txt}], notas}]} */
const LE = () => {
  const pn = document.getElementById('fchPainel');
  if(!pn) return null;
  const s = document.getElementById('fchSelo');
  return {anomes: pn.dataset.anomes, nivel: pn.dataset.nivel, vazio: (document.getElementById('fchVazio') || {}).textContent || '',
    selo: s && {tipo: s.dataset.selo, data: s.dataset.data, texto: s.querySelector('.fchSeloT').textContent,
      sub: s.querySelector('.fchSeloS').textContent, cons: s.querySelector('.fchCons').textContent,
      cls: s.className},
    cats: [...pn.querySelectorAll('.fchCat')].map(c => ({k: c.dataset.k,
      linhas: [...c.querySelectorAll('tbody tr')].map(tr => ({u: tr.dataset.u, tot: tr.classList.contains('fchTot'),
        meta: tr.dataset.meta === '' ? null : +tr.dataset.meta, real: tr.dataset.real === '' ? null : +tr.dataset.real,
        txt: [...tr.querySelectorAll('td')].map(td => td.textContent)})),
      notas: [...c.querySelectorAll('.fchNota')].map(n => ({tipo: n.dataset.tipo, meta: +n.dataset.meta, real: +n.dataset.real}))}))};
};
const LE_EVO = () => [...document.querySelectorAll('#fchEvo .fchEvoC')].map(c => ({k: c.dataset.k,
  meses: [...c.querySelectorAll('.fchEvoM')].map(m => ({anomes: m.dataset.anomes, pct: m.dataset.pct === '' ? null : +m.dataset.pct,
    txt: m.querySelector('.fchEvoP').textContent}))}));

const perto = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 1e-6);
/* compara a recontagem com o lido; devolve as diferenças (vazio = igual) e quantas células conferiu */
function compara(x, l){
  const dif = []; let n = 0;
  if(!l){ dif.push('sem painel'); return {dif, n}; }
  if(l.anomes !== x.anomes) dif.push(`mês ${l.anomes} x ${x.anomes}`);
  if(l.nivel !== x.nivel) dif.push(`nível ${l.nivel} x ${x.nivel}`);
  if(x.vazio){ if(!l.vazio) dif.push('esperava o aviso de vazio'); return {dif, n}; }
  if(l.cats.map(c => c.k).join() !== x.cats.map(c => c.k).join()) dif.push(`categorias ${l.cats.map(c => c.k)} x ${x.cats.map(c => c.k)}`);
  x.cats.forEach((c, j) => {
    const lc = l.cats[j]; if(!lc) return;
    const esp = [{...c.total, tot: true}, ...c.linhas];
    if(lc.linhas.length !== esp.length) dif.push(`${c.k}: ${lc.linhas.length} linhas x ${esp.length}`);
    esp.forEach((e, i) => {
      const r = lc.linhas[i]; if(!r) return;
      if(r.u !== e.u) dif.push(`${c.k} linha ${i}: ${r.u} x ${e.u}`);
      if(!!r.tot !== !!e.tot) dif.push(`${c.k} ${e.u}: total`);
      if(!perto(r.meta, e.meta) || !perto(r.real, e.real)) dif.push(`${c.k} ${e.u}: meta/real ${r.meta}/${r.real} x ${e.meta}/${e.real}`);
      const t = [tVol(e.meta), tVol(e.real), tDif(e.dif), tPct(e.pct)];
      t.forEach((v, q) => { n++; if(r.txt[q] !== v) dif.push(`${c.k} ${e.u} col ${q}: "${r.txt[q]}" x "${v}"`); });
    });
    const nl = lc.notas.map(z => z.tipo).join(), ne = c.notas.map(z => z.tipo).join();
    if(nl !== ne) dif.push(`${c.k}: notas ${nl} x ${ne}`);
    c.notas.forEach((z, q) => { const lz = lc.notas[q]; if(lz && (!perto(lz.real, z.real) || !perto(lz.meta, z.meta))) dif.push(`${c.k}: nota ${z.tipo}`); });
  });
  return {dif, n};
}

/* Sintético do arquivo para o payload de teste (determinístico): 3 meses, uma linha por rota do payload, com
   - meta e real variando por rota, item e mês (rota acima e abaixo da meta), um item null por rota de vez em quando e uma
     rota com meta 0 e Real (% "—");
   - no M-2, a 1ª rota da 1ª supervisão da G2 numa OUTRA supervisão (a linha segue o mês, não o payload de hoje);
   - no M-3, uma rota extinta (X99) na G2, uma oculta "G2-EV" e a última gerência ativa sem dado (aviso de vazio);
   - o GC = Σ das rotas + 0,1 cx em Refrigerantes (o total da página tem de ser o GC do ARQUIVO, nunca a soma). */
function sintetico(P, {meses = [['202609', 'Setembro/26', 22], ['202608', 'Agosto/26', 21], ['202607', 'Julho/26', 23]]} = {}){
  const IND = ['VOL REFRIGERANTES', 'VOL CERVEJAS', 'VOL STILL', 'VOL AGUA MINERAL', 'VOL DEST+ART+CND'];
  const rotas = [];
  for(const gc of Object.keys(P.DATA)) for(const sv of Object.keys(P.DATA[gc])) for(const r of Object.keys(P.DATA[gc][sv])) rotas.push([gc, sv, r]);
  const h = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
  const r1 = v => Math.round(v * 10) / 10;
  const out = {GERADO_EM: '2026-10-13T07:20', MESES: []};
  meses.forEach(([anomes, label, dias], j) => {
    const m = {ANOMES: anomes, MES_LABEL: label, TOTAL_DIAS_UTEIS: dias, CONSULTADO_EM: `2026-10-13T0${7 - j}:${20 + j}`,
      IND, GC: {}, ROTAS: {}, SV_DA_ROTA: {}, GC_DA_ROTA: {}};
    const lista = rotas.slice();
    if(j === 2 && P.DATA.G2){ const sv = Object.keys(P.DATA.G2).sort(nat)[0]; lista.push(['G2', sv, 'X99'], ['G2', 'SV.G2.EV', 'G2-EV']); }
    const semGc = j === 2 ? (P.GC_ATIVAS || [])[P.GC_ATIVAS.length - 1] : null;
    lista.forEach(([gc, sv, r], q) => {
      if(gc === semGc) return;
      const x = h(r + anomes);
      m.ROTAS[r] = IND.map((_, i) => {
        if((x + i) % 7 === 0) return null;
        const meta = i === 0 ? r1(800 + x % 900 + i) : r1((x % 300) / (i + 1) + 10.25);
        const real = r1(meta * (0.7 + ((x + 13 * i + j) % 60) / 100));
        return [q === 3 && i === 1 ? 0 : meta, real];
      });
      m.SV_DA_ROTA[r] = sv; m.GC_DA_ROTA[r] = gc;
    });
    if(j === 1 && P.DATA.G2){
      const svs = Object.keys(P.DATA.G2).filter(s => !/EV$/.test(s)).sort(nat);
      const r = Object.keys(P.DATA.G2[svs[0]]).sort(nat)[0];
      if(svs[1]) m.SV_DA_ROTA[r] = svs[1];
    }
    const gcs = [...new Set(Object.values(m.GC_DA_ROTA))];
    for(const gc of gcs){
      m.GC[gc] = IND.map((_, i) => {
        const rs = Object.keys(m.ROTAS).filter(r => m.GC_DA_ROTA[r] === gc && m.ROTAS[r][i]);
        if(!rs.length) return null;
        const s = rs.reduce((a, r) => [a[0] + m.ROTAS[r][i][0], a[1] + m.ROTAS[r][i][1]], [0, 0]);
        return [r1(s[0]), r1(s[1] + (i === 0 ? 0.1 : 0))];
      });
    }
    m.GC.BAND = IND.map((_, i) => { const xs = gcs.map(g => m.GC[g][i]).filter(Boolean);
      return xs.length ? [r1(xs.reduce((a, v) => a + v[0], 0)), r1(xs.reduce((a, v) => a + v[1], 0))] : null; });
    out.MESES.push(m);
  });
  return out;
}

module.exports = {esperado, evolucao, LE, LE_EVO, compara, sintetico, tVol, tDif, tPct, NEUTRA};
