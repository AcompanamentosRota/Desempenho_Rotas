/* Invariantes da "Agenda de hoje por unidade" da aba Executiva (KO, 07/12/2026; no desenho do Mapa por unidade). Usadas pela
   Parte AY do front.test.js (dado sintético) e pelo bloco "Agenda de hoje com dado real" do conferencia_real.test.js.

   A recontagem aqui é INDEPENDENTE: lê o payload.json e o online.json como objetos e conta na mão, SEM nenhuma função do
   front (nem agendaDe, nem onlineIds, nem ehVirtual/ehOculta, nem unidadesExec). A LISTA de unidades é a do Mapa
   (mapa_invariantes.escopo, também independente). Regra da agenda (a do agendaDe, que não mudou): rota com
   SEM_COMPRA_HOJE não nulo, fora das virtuais e das EV* e fora das supervisões ocultas; Visitas = VISITAS_DIA.geral;
   sem = |SEM_COMPRA_HOJE|; Pediu hoje = os do SEM_COMPRA_HOJE no QUALQUER do online; Restam = sem − Pediu;
   Já comprou = Visitas − sem; Atendidos = (Já comprou + Pediu) ÷ Visitas, inteiro (Math.round), "—" sem visita;
   cor: verde ≥ 70, âmbar 50–69, vermelho < 50. Unidade sem visita: fora. Marca do expediente: (hh:mm do updatedAt −
   07:30) ÷ 10 h, limitada a 0–100%; sem online ou em dia não útil, sem marca.

   Escopo: {nivel: 'dir' | 'gc' | 'sv', gcs: [...], sv} (o do mapa_invariantes).
   Nada daqui imprime nome ou código de cliente: só totais e códigos de gerência, supervisão e rota. */
'use strict';

const MAPA_INV = require('./mapa_invariantes.js');
const {indices} = require('./backoffice_staff_invariantes.js');

function agendaRotas(P, ON, idx, rotas){
  const o = {ag: 0, sem: 0, ped: 0};
  rotas.forEach(r => {
    const sch = (P.SEM_COMPRA_HOJE || {})[r];
    if(sch == null || idx.virt.has(r) || idx.oculta(idx.svDe[r] || '')) return;
    const on = new Set((((ON && ON.clientes) || {})[r] || {}).QUALQUER || []);
    o.ag += ((P.VISITAS_DIA || {}).geral || {})[r] || 0;
    o.sem += sch.length;
    o.ped += sch.filter(pv => on.has(pv)).length;
  });
  o.restam = o.sem - o.ped; o.ja = o.ag - o.sem;
  o.at = o.ag ? Math.round((o.ja + o.ped) / o.ag * 100) : null;
  o.cor = o.at == null ? 'nd' : o.at >= 70 ? 'ok' : o.at >= 50 ? 'amb' : 'no';
  return o;
}
// posição esperada da marca (0..1) ou null
function marca(P, ON){
  const h = ON && ON.updatedAt ? String(ON.updatedAt).slice(11, 16) : '';
  if(!/^\d\d:\d\d$/.test(h) || (!P.FECHAMENTO && P.DIA_HOJE === P.DIA_ONTEM)) return null;
  const m = Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  return Math.min(1, Math.max(0, (m - 450) / 600));
}

/* o que a tela tem de mostrar (ordem do Mapa; com ord 'restam', Restam decrescente, sort estável, Neutraliza no fim) */
function esperado(P, ON, e, ord){
  const idx = indices(P), x = MAPA_INV.escopo(P, idx, e);
  const t = {u: x.totCod, tot: true, ...agendaRotas(P, ON, idx, x.rotas)};
  let us = x.us.map(u => ({u: u.cod, tot: false, ...agendaRotas(P, ON, idx, u.rotas)})).filter(l => l.ag > 0);
  const neu = us.filter(l => l.u === 'Neutraliza');
  us = us.filter(l => l.u !== 'Neutraliza');
  if(ord === 'restam') us.sort((p, q) => q.restam - p.restam);
  return {linhas: t.ag > 0 ? [t, ...us, ...neu] : [], marca: marca(P, ON),
    selo: ON && ON.updatedAt ? `online até ${String(ON.updatedAt).slice(11, 16)}` : 'sem online'};
}

/* lê a tela (no navegador) */
const LE_AGENDA = () => {
  const t = document.getElementById('exAgTab');
  const s = document.getElementById('exAg');
  return {
    vis: !s.hidden && s.getClientRects().length > 0,
    tit: document.getElementById('exTAg').textContent,
    selo: document.getElementById('exAgSelo').textContent,
    vazio: !!document.querySelector('#exAgenda .exVazio'),
    th: t ? [...t.querySelectorAll('thead th')].map(th => th.textContent.trim()) : [],
    sort: t ? (t.querySelector('thead th[aria-sort]') || {}).getAttribute?.('aria-sort') : null,
    leg: !!document.querySelector('#exAgenda .agLeg .agMkLg'),
    linhas: t ? [...t.querySelectorAll('tbody tr')].map(tr => {
      const c = k => tr.querySelector(`td[data-c="${k}"]`).textContent.trim();
      const et = tr.querySelector('.agEt'), br = tr.querySelector('.agTr'), mk = br.querySelector('.agMk');
      const w = cl => parseFloat(br.querySelector('i.' + cl).style.width);
      return {u: tr.dataset.u, tot: tr.classList.contains('tot'), nome: tr.querySelector('th.un').textContent.trim(),
        d: ['ag', 'ja', 'sem', 'ped', 'restam'].map(k => Number(tr.dataset[k])), at: tr.dataset.at,
        txt: ['ag', 'ja', 'ped', 'restam', 'at'].map(c), cor: ['ok', 'amb', 'no', 'nd'].find(k => et.classList.contains(k)),
        role: br.getAttribute('role'), aria: br.getAttribute('aria-label'), w: [w('ja'), w('ped'), w('rs')],
        mk: mk ? parseFloat(mk.style.left) : null, nomeBotao: !!tr.querySelector('th.un button'), restamBotao: !!tr.querySelector('td[data-c="restam"] button')};
    }) : [],
  };
};

const br = v => v.toLocaleString('pt-BR');
/* confere a tela contra a recontagem; devolve uma linha do resumo (só códigos e totais) */
function compara(assert, tela, esp, onde, op = {}){
  if(!esp.linhas.length){ assert.ok(tela.vazio, `${onde}: "Nenhuma visita"`); return {onde, total: '—'}; }
  assert.ok(tela.vis, `${onde}: a agenda aparece`);
  assert.deepEqual(tela.th.slice(1, 6).map(x => x.replace(/ ↓$/, '')), ['Visitas', 'Já comprou', 'Pediu hoje', 'Restam', 'Atendidos'], `${onde}: colunas`);
  assert.equal(tela.selo, esp.selo, `${onde}: selo`);
  assert.equal(tela.leg, esp.marca != null, `${onde}: a marca na legenda`);
  assert.deepEqual(tela.linhas.map(l => l.u), esp.linhas.map(l => l.u), `${onde}: linhas (ordem)`);
  assert.deepEqual(tela.linhas.map(l => l.tot), esp.linhas.map((_, i) => i === 0), `${onde}: total na 1ª linha`);
  tela.linhas.forEach((l, i) => { const e = esp.linhas[i], o = `${onde} ${l.u}`;
    assert.deepEqual(l.d, [e.ag, e.ja, e.sem, e.ped, e.restam], `${o}: contagens`);
    assert.deepEqual(l.txt, [br(e.ag), br(e.ja), br(e.ped), br(e.restam), e.at == null ? '—' : e.at + '%'], `${o}: textos`);
    assert.equal(l.cor, e.cor, `${o}: cor do Atendidos`);
    assert.equal(l.role, 'img', `${o}: barra com role img`);
    assert.ok(l.aria.includes(`${br(e.ja)} já comprou`) && l.aria.includes(`${br(e.ped)} pediu online hoje`) &&
      l.aria.includes(`${br(e.restam)} restam`), `${o}: aria-label da barra`);
    const s = l.w[0] + l.w[1] + l.w[2];
    assert.ok(Math.abs(s - 100) < 0.05, `${o}: barra soma 100% (${s})`);
    assert.ok(Math.abs(l.w[2] - e.restam / e.ag * 100) < 0.01, `${o}: largura do restam`);
    if(esp.marca == null) assert.equal(l.mk, null, `${o}: sem marca`);
    else assert.ok(Math.abs(l.mk - esp.marca * 100) < 0.01, `${o}: marca ${l.mk} x ${esp.marca * 100}`);
    assert.ok(l.restamBotao, `${o}: Restam clicável`);
    if(op.nomeIr != null) assert.equal(l.nomeBotao, !l.tot && op.nomeIr, `${o}: nome clicável`);
  });
  // o total = soma das unidades (todas as unidades da agenda; a rota sem agenda não soma nada)
  const [t, ...us] = esp.linhas;
  for(const k of ['ag', 'ja', 'ped', 'restam']) assert.equal(us.reduce((a, x) => a + x[k], 0), t[k], `${onde}: Σ ${k} = total`);
  return {onde, total: t.u, unidades: us.length, visitas: t.ag, jaComprou: t.ja, pediu: t.ped, restam: t.restam, atendidos: t.at + '%'};
}

/* a Agenda ANTIGA da main (as barras .hRow): lida no front de antes, no mesmo escopo */
const LE_ANTIGO = () => Object.fromEntries([...document.querySelectorAll('#exAgenda .hRow')].map(r => [r.dataset.u,
  {ag: Number(r.dataset.ag), ped: Number(r.dataset.ped), restam: Number(r.dataset.restam), sem: Number(r.dataset.sem)}]));
/* cada unidade da tabela nova = a da Agenda antiga (Visitas, Pediu hoje e Restam), e as mesmas unidades */
function comparaAntigo(assert, tela, antigo, onde){
  assert.deepEqual(tela.linhas.map(l => l.u).sort(), Object.keys(antigo).sort(), `${onde}: unidades x Agenda antiga`);
  tela.linhas.forEach(l => { const a = antigo[l.u];
    assert.deepEqual([l.d[0], l.d[3], l.d[4], l.d[2]], [a.ag, a.ped, a.restam, a.sem], `${onde} ${l.u}: x Agenda antiga`); });
  return tela.linhas.length;
}

module.exports = {esperado, compara, LE_AGENDA, LE_ANTIGO, comparaAntigo, agendaRotas, marca};
