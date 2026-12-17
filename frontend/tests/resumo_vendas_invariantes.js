/* Resumo de vendas nas Análises (KO, 16/12/2026; resumo_vendas.js): leitura da folha e recontagem INDEPENDENTE direto
   dos JSONs (nenhuma função do front). Usadas pela Parte RV do front.test.js e pelo bloco "Resumo de vendas com dado real"
   do conferencia_real.test.js. Só números e códigos: nada de nome de pessoa nem de cliente nos logs. */
// as células da visão "Por <nível>": {colunas, linhas: [{b, k, cels: [{u, md, onl, dif, cls}]}], conta: {b: [[x, n]]}}
const LE_RV = () => {
  const f = document.getElementById('rvFolha');
  const cols = [...f.querySelectorAll('thead th.rvPes')].map(t => t.dataset.u);
  const linhas = [], conta = {};
  // a Diretoria quebra em faixas (uma tabela cada): cada célula leva o código da coluna da tabela dela
  f.querySelectorAll('table.rvTabP').forEach(tab => {
    const us = [...tab.querySelectorAll('thead th.rvPes')].map(t => t.dataset.u);
    tab.querySelectorAll('tbody[data-b]').forEach(tb => {
      const b = tb.dataset.b;
      tb.querySelectorAll('tr[data-k]').forEach(tr => {
        const tds = [...tr.querySelectorAll('td')].slice(1), cels = [];
        for(let i = 0; i < tds.length; i += 3){
          const m = tds[i];
          cels.push({cod: us[i / 3], u: m.dataset.u || null, md: m.dataset.md ?? null, onl: m.dataset.onl ?? null, mdTxt: m.textContent,
            onlTxt: tds[i + 1].textContent, dif: tds[i + 2].textContent,
            cls: (tds[i + 1].querySelector('.rvOnl') || {className: ''}).className.replace('rvOnl', '').trim()});
        }
        linhas.push({b, k: tr.dataset.k, cels});
      });
      [...tb.querySelectorAll('tr.rvTot td[data-n]')].forEach((t, j) => (conta[b] = conta[b] || []).push({cod: us[j], x: +t.dataset.x, n: +t.dataset.n}));
    });
  });
  return {cols, linhas, conta};
};
// recontagem direta dos JSONs: nó da rota, meta do dia do volume e online
const rvNo = (P, r) => { for(const g of Object.keys(P.DATA)) for(const s of Object.keys(P.DATA[g])) if(P.DATA[g][s][r]) return P.DATA[g][s][r]; return null; };
function rvVolume(P, O, k, rotas){
  let md = null, onl = 0, tem = false;
  for(const r of rotas){
    const b = ((rvNo(P, r) || {}).indicators || {})[k];
    if(!b || b.unavailable) continue;
    tem = true;
    if(b.metaDia != null) md = (md || 0) + b.metaDia;
    onl += ((O.volume || {})[r] || {})[k] || 0;
  }
  return tem ? {md, onl} : null;
}
const rvOnlCob = (O, k, rotas) => rotas.reduce((a, r) => a + (((O.rotas || {})[r] || {})[k] || 0), 0);
const rvFmt = v => Math.round(v).toLocaleString('pt-BR');

/* cartões da visão Rota e do Consolidado (16/12/2026), direto dos JSONs: agenda (CLIENTES_HOJE x QUALQUER do online),
   coberturas no ritmo da ROTA (Real ÷ Meta x PACE_ONTEM_PCT, ICS GC + NN pelo COV_GRUPO; o Consolidado soma rotas e o onPace sai do
   agrega, então lá a conferência é contra o KPI da Executiva) e Venda Zero (clientes do VENDAZERO_CLIENTES com visita hoje e, deles, os revertidos); Sem compra hoje (17/12/2026) =
   SEM_COMPRA_HOJE x os dele no QUALQUER do online (rota sem a chave fora) */
function rvCartoes(P, O, rotas){
  let ag = 0, ped = 0, vAg = 0, vRev = 0, sc = null, scRev = null;
  for(const r of rotas){
    const scl = (P.SEM_COMPRA_HOJE || {})[r];
    if(scl != null){ const on = new Set((((O || {}).clientes || {})[r] || {}).QUALQUER || []);
      sc = (sc || 0) + scl.length; scRev = (scRev || 0) + scl.filter(pv => on.has(pv)).length; }
    const l = (P.CLIENTES_HOJE || {})[r] || [], on = new Set((((O || {}).clientes || {})[r] || {}).QUALQUER || []);
    ag += l.length; ped += l.filter(c => on.has(c[0])).length;
    const dia = new Set(((P.VENDAZERO_CLIENTES || {})[r] || []).filter(e => e.hoje === 1).map(e => e.pv));
    vAg += dia.size;
    vRev += new Set(((P.VENDAZERO_CLIENTES || {})[r] || []).filter(e => e.hoje === 1 && e.revertido).map(e => e.pv)).size;
  }
  const out = {ag, ped: O ? ped : null, vAg, vRev, sc, scRev: O && sc != null ? scRev : null};
  if(rotas.length === 1){
    const ind = (rvNo(P, rotas[0]) || {}).indicators || {};
    const disp = g => P.COV_GRUPO[g].filter(k => ind[k] && !ind[k].unavailable);
    const ks = [...disp('ICS_GC'), ...disp('NOVOS_NEG')];
    // o ritmo pela conta do card (o onPace gravado no nó não é lido): % = Real ÷ Meta inteiro; VENDAZERO invertido
    const pace = k => { const b = ind[k], p = b.meta ? Math.round(b.real / b.meta * 100) : null;
      return p != null && (k === 'VENDAZERO' ? p <= 100 : p >= P.PACE_ONTEM_PCT); };
    out.cn = ks.length; out.cx = ks.filter(pace).length;
    const vz = ind.VENDAZERO, neu = (P.NEUTRALIZA_ROTAS || []).includes(rotas[0]);
    if(P.FECHAMENTO || !vz || vz.unavailable || neu){ out.vAg = null; out.vRev = null; }
  }
  if(P.FECHAMENTO){ out.vAg = null; out.vRev = null; out.sc = null; out.scRev = null; }
  return out;
}
const LE_CARTOES = () => { const g = id => document.getElementById(id);
  const d = (id, k) => { const v = g(id) && g(id).dataset[k]; return v === '' || v == null ? null : +v; };
  return {ag: d('rvKAg', 'ag'), ped: d('rvKAg', 'ped'), cx: d('rvKCob', 'x'), cn: d('rvKCob', 'n'), vAg: d('rvKVz', 'ag'), vRev: d('rvKVz', 'rev'),
    sc: d('rvKSc', 'sem'), scRev: d('rvKSc', 'rev'),
    txt: ['rvKAg', 'rvKCob', 'rvKVz', 'rvKSc'].map(i => g(i).querySelector('.n').textContent), cor: g('rvKCob').className}; };

module.exports = {LE_RV, rvNo, rvVolume, rvOnlCob, rvFmt, rvCartoes, LE_CARTOES};
