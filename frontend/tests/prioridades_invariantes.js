/* Invariantes das "Prioridades de hoje" em caixas (R-BO-13; 07/12/2026), no Resumo do Back Office e na aba Executiva.
   Usadas pela Parte AW do front.test.js (dado sintético) e pelo bloco "Prioridades de hoje com dado real" do
   conferencia_real.test.js.

   A recontagem aqui é INDEPENDENTE: lê o payload.json como objeto e soma na mão, SEM nenhuma função do front (nem
   PRIO, nem agrega, nem NUCLEO, nem agendaDe). As somas de cobertura, volume, base e agenda são as do
   backoffice_staff_invariantes.js (também independentes), reaproveitadas daqui.

   Escopo: {nivel: 'dir' | 'gc' | 'sv' | 'rota', gcs: [...], sv, rota}
     'dir' = a Diretoria "Todas" (ranking entre as gerências, cada uma com o número da gerência inteira);
     'gc'  = uma gerência ou um grupo (gcs = os membros), unidades = supervisões com rota normal;
     'sv'  = uma supervisão (ou 'Neutraliza'), unidades = as rotas; 'rota' = uma rota.

   O que se confere em cada escopo:
   (1) quais prioridades aparecem, na ordem fixa (Venda Zero, sem compra, ICS GC, atenção, estrutura), numeradas 1..n,
       e a etiqueta de cada caixa (VENDA ZERO / CLIENTES / COBERTURAS / VOLUME / ESTRUTURA);
   (2) os números de cada uma: o gap da Venda Zero e as 3 unidades de maior gap; os sem compra (da agenda de hoje ou,
       em dia não útil, do mês) e as 3 maiores; a Neutraliza à parte; o 1º item do ICS GC fora do ritmo e quanto falta;
       a unidade da atenção com "x de n"; as rotas sem vendedor da estrutura (na Diretoria, a contagem).

   Na aba Executiva a caixa ESTRUTURA não aparece (KO, 10/12/2026): compara(..., {semEstrutura: true}).

   Nada daqui imprime nome ou código de cliente: só totais e códigos de gerência, supervisão e rota. */
'use strict';

const BOS_INV = require('./backoffice_staff_invariantes.js');
const {indices, somaCob, somaVol, tot} = BOS_INV;
const ord = (a, b) => String(a).localeCompare(String(b), 'pt-BR', {numeric: true});
const CAT = {vz: 'VENDA ZERO', semcompra: 'CLIENTES', ics: 'COBERTURAS', atencao: 'ATENÇÃO', estrutura: 'ESTRUTURA'};
const comMeta = b => !!b && b.meta > 0;
const semNome = s => !String(s || '').trim() || /SEM VENDEDOR/i.test(String(s));
const br = v => Number(v).toLocaleString('pt-BR');
const brN = v => (Math.round(v * 10) / 10).toLocaleString('pt-BR', {maximumFractionDigits: 1});

function escopo(P, idx, e){
  const gcs = (e.gcs || []).filter(g => P.DATA[g]);
  const todas = gcs.flatMap(g => Object.values(P.DATA[g]).flatMap(s => Object.keys(s)));
  const normal = r => !idx.neu.has(r) && !idx.virt.has(r);
  const svsVis = g => Object.keys(P.DATA[g]).filter(sv => Object.keys(P.DATA[g][sv]).some(normal)).sort(ord);
  if(e.nivel === 'dir') return {gcs, rotas: todas, us: gcs.map(g => ({cod: 'GC.' + g, gc: g,
    rotas: Object.values(P.DATA[g]).flatMap(s => Object.keys(s))}))};
  if(e.nivel === 'rota') return {gcs, rotas: [e.rota], us: [], neutra: idx.neu.has(e.rota)};
  if(e.nivel === 'sv'){
    const neutra = e.sv === 'Neutraliza';
    const rotas = neutra ? todas.filter(r => idx.neu.has(r)) : gcs.flatMap(g => Object.keys(P.DATA[g][e.sv] || {})).filter(normal);
    return {gcs, rotas, neutra, us: rotas.filter(r => !idx.virt.has(r)).sort(ord).map(r => ({cod: 'Rota ' + r, rota: r, rotas: [r],
      fora: idx.neu.has(r)}))};
  }
  return {gcs, rotas: todas, us: gcs.flatMap(g => svsVis(g).map(sv => ({cod: sv, sv,
    rotas: Object.keys(P.DATA[g][sv]).filter(normal), fora: idx.oculta(sv)})))};
}
const agendaSem = (P, idx, rotas) => rotas.reduce((s, r) => { const x = (P.SEM_COMPRA_HOJE || {})[r];
  return x == null || idx.virt.has(r) || idx.oculta(idx.svDe[r] || '') ? s : s + x.length; }, 0);

/* o que as caixas têm de mostrar */
function esperado(P, e){
  const idx = indices(P), x = escopo(P, idx, e), out = [], dir = e.nivel === 'dir';
  const rank = dir ? x.us.map((u, i) => ({r: u.cod, i, rotas: u.rotas}))
    : x.rotas.filter(r => !idx.virt.has(r) && !idx.neu.has(r) && !idx.oculta(idx.svDe[r] || '')).map(r => ({r, rotas: [r]}));
  const top = xs => xs.filter(y => y.n > 0).sort((p, q) => q.n - p.n || (dir ? p.i - q.i : ord(p.r, q.r))).slice(0, 3);
  // (1) Venda Zero
  const vz = P.FECHAMENTO ? null : somaCob(P, idx, x.rotas, 'VENDAZERO');
  if(vz && vz.gap > 0) out.push({id: 'vz', n: vz.gap, top: e.nivel === 'rota' ? []
    : top(rank.map(y => { const z = somaCob(P, idx, y.rotas, 'VENDAZERO'); return {...y, n: z ? z.gap : 0}; }))});
  // (2) sem compra
  const sdu = !P.FECHAMENTO && P.DIA_HOJE === P.DIA_ONTEM;
  const porR = r => sdu ? ((idx.nodo[r] || {}).semCompra || 0) : ((P.SEM_COMPRA_HOJE || {})[r] || []).length;
  const N = sdu ? (tot(idx, x.rotas).sem || 0) : agendaSem(P, idx, x.rotas);
  if(N > 0){
    const val = y => dir ? (sdu ? (tot(idx, y.rotas).sem || 0) : agendaSem(P, idx, y.rotas)) : porR(y.r);
    out.push({id: 'semcompra', n: N, mes: sdu, top: e.nivel === 'rota' ? [] : top(rank.map(y => ({...y, n: val(y)}))),
      neu: dir || x.neutra ? 0 : x.rotas.filter(r => idx.neu.has(r)).reduce((s, r) => s + porR(r), 0)});
  }
  // (3) ICS GC
  const icsItens = (P.GROUPS.ICS_GC || []).filter(k => k !== 'VENDAZERO' && k !== 'IMPERDOAVEIS');
  const fora = icsItens.map((k, i) => ({k, i, b: somaCob(P, idx, x.rotas, k)})).filter(y => comMeta(y.b) && !y.b.onPace)
    .map(y => ({...y, f: y.b.meta - y.b.real})).sort((p, q) => q.f - p.f || p.i - q.i).slice(0, 3);
  if(fora.length){
    // a unidade mais distante do 1º item (menor Real ÷ Meta; empate pelo código)
    const c = x.us.filter(u => !u.fora).map(u => ({u, b: somaCob(P, idx, u.rotas, fora[0].k)})).filter(y => comMeta(y.b))
      .sort((p, q) => p.b.real / p.b.meta - q.b.real / q.b.meta || ord(p.u.cod, q.u.cod));
    out.push({id: 'ics', itens: fora.map(y => y.k), faltam: fora.map(y => y.f), longe: c.length ? c[0].u.cod : null});
  }
  // (4) atenção
  if(e.nivel !== 'rota'){
    const covs = [...new Set([...(P.COV_GRUPO.ICS_GC || []), ...(P.COV_GRUPO.NOVOS_NEG || [])])];
    const cand = x.us.filter(u => !u.fora).map(u => {
      const vol = (P.GROUPS.VOLUME || []).map(k => somaVol(P, idx, u.rotas, k)).filter(comMeta);
      const cob = covs.map(k => somaCob(P, idx, u.rotas, k)).filter(comMeta);
      const rf = somaVol(P, idx, u.rotas, 'VOL REFRIGERANTES');
      return {cod: u.cod, x: vol.filter(b => !b.onPace).length + cob.filter(b => !b.onPace).length, n: vol.length + cob.length,
        tr: comMeta(rf) ? (P.FECHAMENTO ? rf.real : rf.tend) / rf.meta : null};
    }).filter(c => c.x > 0).sort((p, q) => q.x - p.x || (p.tr == null) - (q.tr == null) || (p.tr == null ? 0 : p.tr - q.tr)
      || ord(p.cod.replace(/^Rota /, ''), q.cod.replace(/^Rota /, '')));
    if(cand[0]) out.push({id: 'atencao', unidade: cand[0].cod, x: cand[0].x, n: cand[0].n});
  }
  // (5) estrutura
  const rs = x.rotas.filter(r => !idx.virt.has(r) && !idx.neu.has(r) && semNome((idx.nodo[r] || {}).consultor));
  const svs = e.nivel === 'rota' ? [] : e.nivel === 'sv' ? (x.neutra ? [] : [e.sv]).filter(sv => !idx.oculta(sv)
    && semNome((P.NOME_SUPERVISOR || {})[sv])) : x.gcs.flatMap(g => Object.keys(P.DATA[g])
    .filter(sv => Object.keys(P.DATA[g][sv]).some(r => !idx.neu.has(r) && !idx.virt.has(r))))
    .filter(sv => !idx.oculta(sv) && semNome((P.NOME_SUPERVISOR || {})[sv]));
  const gers = (e.nivel === 'gc' || dir) && P.GERENTE_NOMES ? x.gcs.filter(g => !String(P.GERENTE_NOMES[g] || '').trim()) : [];
  if(rs.length || svs.length || gers.length) out.push({id: 'estrutura', rotas: rs, svs, gers,
    porGc: dir ? top(x.us.map((u, i) => ({r: u.cod, i, n: rs.filter(r => u.rotas.includes(r)).length}))) : []});
  return out.map((p, i) => ({...p, ordem: i + 1, cat: CAT[p.id]}));
}

/* o que as caixas mostram (roda DENTRO da página: page.evaluate(LE_CAIXAS, '#exPrio' | '#bosPrioridades')) */
const LE_CAIXAS = raiz => {
  const t = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  const r = document.querySelector(raiz);
  if(!r) return null;
  return [...r.querySelectorAll('.prCx')].map(c => ({id: c.dataset.prio, n: +c.dataset.n, cat: c.dataset.cat,
    etq: t(c.querySelector('.prEtq')), tit: t(c.querySelector('.prTit')), sub: t(c.querySelector('.prSub')),
    link: t(c.querySelector('.prIr')), focavel: !!c.querySelector('button.prIr')}));
};

/* comparação: lista de diferenças (vazia = tudo certo) */
/* op.semEstrutura (aba Executiva, desde 10/12/2026, KO): a caixa ESTRUTURA fica só no Back Office; a Executiva mostra as
   outras, na mesma ordem, renumeradas 1..n */
function compara(P, e, caixas, op = {}){
  const x = esperado(P, e).filter(p => !op.semEstrutura || p.id !== 'estrutura').map((p, i) => ({...p, ordem: i + 1}));
  const dif = [], ok = (c, m) => { if(!c) dif.push(m); };
  if(!caixas){ dif.push('sem o bloco das prioridades'); return {dif, x}; }
  ok(caixas.map(c => c.id).join() === x.map(p => p.id).join(), `(1) prioridades ${caixas.map(c => c.id)} x ${x.map(p => p.id)}`);
  caixas.forEach((c, i) => { ok(c.n === i + 1, `(1) numeração ${c.id}`);
    ok(c.cat === CAT[c.id] && c.etq === `${i + 1}${CAT[c.id]}`, `(1) etiqueta ${c.id}: "${c.etq}"`); });
  x.forEach(p => { const v = caixas.find(c => c.id === p.id); if(!v) return;
    const tx = `${v.tit} ${v.sub}`;
    if(p.id === 'vz' || p.id === 'semcompra'){
      // o total: no título do sem compra; na Venda Zero, no título ou no detalhe ("N equipamentos a reverter")
      ok((p.id === 'semcompra' ? v.tit : tx).includes(br(p.n)), `(2) ${p.id}: ${br(p.n)} fora da caixa`);
      if(p.id === 'vz') ok(v.sub.startsWith(`${br(p.n)} equipamentos a reverter`), `(2) vz: "${v.sub}"`);
      p.top.forEach(q => ok(tx.includes(`${q.r} (${br(q.n)})`), `(2) ${p.id}: ${q.r} (${q.n})`));
      if(p.neu) ok(tx.includes(`Neutraliza tem ${br(p.neu)}`), `(2) Neutraliza ${p.neu}`);
      else ok(!tx.includes('Neutraliza tem'), `(2) ${p.id}: Neutraliza à parte não esperada`);
      if(p.id === 'semcompra') ok(p.mes ? v.tit.endsWith('sem compra no mês') : v.tit.includes('da agenda de hoje'),
        `(2) sem compra: "${v.tit}" (${p.mes ? 'mês' : 'agenda'})`);
    }
    if(p.id === 'ics'){
      ok(v.tit.includes(`faltam ${brN(p.faltam[0])} clientes`), `(2) ics: ${v.tit} x ${p.faltam[0]}`);
      if(p.longe) ok(v.sub.includes(p.longe), `(2) ics: a mais distante ${p.longe} fora de "${v.sub}"`);
    }
    if(p.id === 'atencao') ok(v.tit.includes(`${p.unidade} · `) && v.tit.includes(`${p.x} de ${p.n}`),
      `(2) atenção: ${v.tit} x ${p.unidade} ${p.x}/${p.n}`);
    if(p.id === 'estrutura'){
      if(e.nivel === 'dir'){
        if(p.rotas.length) ok(v.tit.includes(`${br(p.rotas.length)} rota`), `(2) estrutura: ${p.rotas.length} rotas`);
        p.porGc.forEach(q => ok(v.sub.includes(`${q.r} (${br(q.n)})`), `(2) estrutura: ${q.r} (${q.n})`));
      } else p.rotas.forEach(r => ok(v.tit.includes(r), `(2) estrutura sem a rota ${r}`));
      p.svs.forEach(sv => ok(e.nivel !== 'dir' || p.svs.length > 3 || v.tit.includes(sv), `(2) estrutura sem ${sv}`));
      p.gers.forEach(g => ok(v.tit.includes(`GC.${g} sem gerente`), `(2) estrutura sem a GC.${g}`));
    }
  });
  return {dif, x};
}

/* linha da tabela-resumo (só códigos e números) */
const resumo = x => x.map(p => p.id === 'vz' || p.id === 'semcompra' ? `${p.id} ${p.n}`
  : p.id === 'ics' ? `ics ${p.itens.length} itens` : p.id === 'atencao' ? `atenção ${p.unidade} ${p.x}/${p.n}`
  : `estrutura ${p.rotas.length}r/${p.svs.length}sv`).join(' · ') || '—';

module.exports = {CAT, esperado, compara, LE_CAIXAS, resumo, escopo};
