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


module.exports = {LE_RV, rvNo, rvVolume, rvOnlCob, rvFmt};
