/* Conferência automática da aba Executiva com DADO REAL (Etapa 5; invariantes da seção 7 do pacote de implementação).
   Só roda quando as variáveis de ambiente PAYLOAD_REAL e ONLINE_REAL apontam para os JSONs (uma cópia FORA do
   repositório, ex.: `git show origin/main:frontend/data/payload.json > /tmp/real/payload.json`, idem online.json); sem
   elas, pula sem falhar:

       PAYLOAD_REAL=/tmp/real/payload.json ONLINE_REAL=/tmp/real/online.json node --test frontend/tests/conferencia_real.test.js

   Precisa do pacote "playwright" (local, NODE_PATH ou global) e do Chromium dele. Os arquivos do front são servidos por
   interceptação (sem servidor), com os dois JSONs no lugar de data/. Escopos: a Diretoria, cada gerência com dados (filtro
   da Diretoria), cada grupo de gerências no Total (perfil Gerência) e uma supervisão (perfil Supervisão). As invariantes
   (KPIs = cards das abas, desvio do total = Tendência / Meta - 1 do card de Volume, % da linha de total das coberturas =
   cards do ICS GC / Novos Negócios / Todos a Bordo, Status, somas e "restam" de Sem compra e Agenda, gaveta Sem compra)
   estão em executiva_invariantes.js. Imprime uma tabela-resumo (só totais e códigos; nada de clientes).
   Gavetas com barra de dias (Etapa 6; invariantes em gavetas_invariantes.js): a Diretoria, G1, G2, AP, o grupo IT+MO no
   Total e uma supervisão, cada chip contra a recontagem do payload e do online e as contagens contra os cards; e, em cada
   gerência (e gerência do grupo), supervisão, "Neutraliza" e rota, o "Hoje" e o "Todos" das duas gavetas contra os cards
   (o "Todos" do Sem compra = semCompra). Sem rolagem lateral nem erro no console em 360, 390, 1000 e 1440 px, nos dois
   fundos da entrada.
   Evolução contra o mês anterior (barras pareadas; invariantes em evolucao_invariantes.js): a Diretoria, cada gerência com
   dados (filtro da Diretoria), cada grupo no Total e uma supervisão, com todas as categorias abertas: Real e Meta de cada
   linha = medidor (e agrega() das unidades); % atual e anterior; Δ p.p. com o sinal exato; Σ unidades abertas + rotas fora
   delas (virtuais, "{GC}-EV", ocultas) = total; BAND = MES_ANTERIOR.ROTAS inteira; sem meta anterior = "—"; largura das
   barras = % (até 100). Pula o bloco se o payload não tiver MES_ANTERIOR. Antes x depois contra a main antes do redesenho
   (REF_PRE_EVO), com o mesmo payload: cards, cabeçalho, cascata, Resumo e a Executiva sem o bloco iguais.
   Gaveta "Categoria por unidade" (tocar num medidor; invariantes (a)-(f) em categoria_invariantes.js, as mesmas da Parte AC):
   a Diretoria, cada gerência, cada grupo no Total e uma supervisão, nas 5 categorias; 360, 390, 1000 e 1440 px nos dois fundos
   sem rolagem lateral nem texto cortado; antes x depois contra a main antes da etapa (REF_PRE_CAT), com o mesmo payload.
   Resumo de vendas, bloco "Todos a Bordo 3.0" (invariantes (a)-(d) em resumo_tab_invariantes.js, as mesmas da Parte AF): a
   Diretoria, cada gerência com dados (filtro da Diretoria), cada grupo no Total e uma supervisão, em 1440 e 390 px; e o antes x
   depois contra a main antes do bloco (REF_PRE_TAB), com o mesmo payload: Resumo sem o bloco (padrão e com Novos Negócios),
   Executiva, cards das 4 abas e o 1º nível da cascata iguais (HTML).
   "Faltam" do medidor com o online de hoje (30/10/2026): a conta nova está em confereExecutiva (tabela por escopo e categoria:
   Meta, Real, online, faltam antigo e novo); antes x depois contra REF_PRE_FALTA e 360/390/1000/1440 px no último bloco. */
'use strict';
const {test, before, after, describe} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execSync} = require('node:child_process');
const {confereExecutiva, desfazFalta, desfazMed} = require('./executiva_invariantes.js');
const {confereGavetas, leChips} = require('./gavetas_invariantes.js');
const {confereEvolucao, ABRE_TODAS} = require('./evolucao_invariantes.js');
const ROT = require('./rotulos_invariantes.js');
const {confereResumoTab} = require('./resumo_tab_invariantes.js');
const CASC_INV = require('./cascata_invariantes.js');
const {trocaHash, trocaLiberadas, trocaRsBox, digitaSenha, trocaNomes, SENHA_BO, trocaHashBo} = require('./senha_teste.js');
const BO_INV = require('./backoffice_invariantes.js');
const CAD_INV = require('./caderno_invariantes.js');
/* HTML da Executiva SEM o bloco "Prioridades de hoje" (#exPrio, 07/12/2026): os antes x depois comparam o resto da
   aba byte a byte (o bloco é novo de propósito e tem a conferência própria, no fim deste arquivo) */
const MAPA_INV = require('./mapa_invariantes.js');
/* (e, desde o Mapa por unidade, 07/12/2026, sem os blocos por unidade que ele trocou, nos dois lados: MAPA_INV.TIRA_UN) */
const execHtml = page => page.evaluate(src => { const c = document.getElementById('exec').cloneNode(true);
  const pr = c.querySelector('#exPrio'); if(pr) pr.remove(); return (0, eval)(src)(c).innerHTML.replace(/>\s+</g, '><'); }, MAPA_INV.TIRA_UN)
  /* (e, desde a Dif da meta do dia, 07/12/2026, KO, com o rodapé e a linha do faltam do medidor como marcador, nos dois
     lados: desfazDif; a conta das duas linhas é conferida à parte) */
  .then(require('./executiva_invariantes.js').desfazDif);

const FRONT = path.resolve(__dirname, '..');
/* Fronts antigos servidos só pelo app.js: o index.html (e, sem app.css próprio, o app.css) da main de antes do Mapa por
   unidade (07/12/2026), a página que a main servia (o app.js de antes escreve nos blocos que o Mapa trocou) */
const MOLDE_PRE_MAPA = (() => { try {
  const arq = f => execSync(`git show 8555620:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
  const [html, css] = ['index.html', 'css/app.css'].map(arq); return {'/index.html': () => html, '/css/app.css': () => css};
} catch(e) { return null; } })();
const comMoldePreMapa = t => t['/js/app.js'] && !t['/index.html'] && MOLDE_PRE_MAPA
  ? {'/index.html': MOLDE_PRE_MAPA['/index.html'], ...(t['/css/app.css'] ? {} : {'/css/app.css': MOLDE_PRE_MAPA['/css/app.css']}), ...t} : t;
// pasta dos js do front: a conferência do Caderno lê daí o `caderno_planilha.js` (R-BO-08), o mesmo arquivo que o navegador lê
const DIR_JS = path.join(FRONT, 'js');
const PAYLOAD = process.env.PAYLOAD_REAL, ONLINE = process.env.ONLINE_REAL;
// Fechamentos (Etapa B; bloco "Fechamentos dos meses anteriores com dado real"): FECHAMENTOS_REAL = o fechamentos.json
// copiado FORA do repo; sem ela, o arquivo de frontend/data/ (o da branch)
const FECHAMENTOS = process.env.FECHAMENTOS_REAL;

function carregaPlaywright(){
  try { return require('playwright'); } catch(e) { /* tenta o global */ }
  try { return require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); } catch(e) { return null; }
}
const pw = (PAYLOAD && ONLINE) ? carregaPlaywright() : null;
const pular = !(PAYLOAD && ONLINE) ? 'sem PAYLOAD_REAL e ONLINE_REAL (conferência com dado real só sob demanda)'
  : !(fs.existsSync(PAYLOAD) && fs.existsSync(ONLINE)) ? 'PAYLOAD_REAL ou ONLINE_REAL não existe'
  : !pw ? 'Playwright não instalado' : false;

const TIPOS = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.png':'image/png', '.woff2':'font/woff2', '.webmanifest':'application/manifest+json'};
const CHROMIUM = ['/opt/pw-browsers/chromium'].find(p => fs.existsSync(p));
let browser;
before(async () => { if(!pular) browser = await pw.chromium.launch(CHROMIUM ? {executablePath: CHROMIUM} : {}); });
after(async () => { if(browser) await browser.close(); });

/* Etapa 7 do pacote v3 (PC ~90%/~85% por variáveis): nos "antes x depois" o CSS do front antigo leva o mesmo trecho de escala do
   PC do app.css atual (do comentário "PC mais compacto" ao "fim do PC mais compacto"), para os dois fronts terem os mesmos
   tamanhos (o encaixa() grava o font-size de partida no HTML) e o resto (HTML, textos, números) continuar comparado inteiro. */
const ESCALA_PC_CSS = (() => { const css = fs.readFileSync(path.join(FRONT, 'css', 'app.css'), 'utf-8');
  const i = css.indexOf('/* ---------- PC mais compacto'), j = css.indexOf('/* fim do PC mais compacto');
  return i >= 0 && j > i ? css.slice(i, j) : ''; })();
// tema = fundo da entrada guardado ('preta' | 'branca'; sem ele, o padrão); troca = {'/js/app.js': () => texto} (front antigo)
/* O card do Del Valle Frut (volume extra da G2) saiu do painel em 21/12/2026 (pedido do Fernandes): o app.js de um front
   de antes disso (reconhecido pela linha dos extras no cardsDaAba, que o atual não tem) é servido sem os extras, para os
   antes x depois compararem só o que cada etapa mudou. O mesmo do front.test.js. */
const semDvAntigo = corpo => { const t = String(corpo); return t.includes("const extras = (aba==='VOLUME'")
  ? t.replace('const volExtras = () => Object.keys((P && P.VOLUME_EXTRA) || {});', 'const volExtras = () => [];') : corpo; };
async function abre(largura = 1440, tema, troca = {}, {rsbox = true, altura = 1000} = {}){
  troca = comMoldePreMapa(troca);
  if(troca['/css/app.css']){ const css = troca['/css/app.css']; troca = {...troca, '/css/app.css': () => String(css()) + '\n' + ESCALA_PC_CSS}; }
  const ctx = await browser.newContext({viewport: {width: largura, height: altura}});
  const page = await ctx.newPage();
  if(tema) await page.addInitScript(t => { try { localStorage.setItem('drotas_entrada', t); } catch(e){} }, tema);
  const erros = [];
  page.on('pageerror', e => erros.push(String(e)));
  page.on('console', m => { if(m.type() === 'error') erros.push(m.text()); });
  await page.route('https://painel.test/**', async rota => {
    const url = new URL(rota.request().url());
    const arq = url.pathname === '/data/payload.json' ? PAYLOAD : url.pathname === '/data/online.json' ? ONLINE
      : url.pathname === '/data/fechamentos.json' && FECHAMENTOS ? FECHAMENTOS : path.join(FRONT, url.pathname);
    if(!troca[url.pathname] && !fs.existsSync(arq)) return rota.fulfill({status: 404, body: ''});
    let body = troca[url.pathname] ? troca[url.pathname]() : fs.readFileSync(arq);
    // online de outro dia não conta (README, "Online de outro dia"): os blocos antigos conferem o online como "de hoje",
    // então a data do updatedAt vira o dia de trabalho da página (a hora fica); ONLINE_CRU=1 serve o arquivo como está
    const dia = url.pathname === '/data/online.json' && !process.env.ONLINE_CRU
      ? await page.evaluate(() => typeof diaTrabalho === 'function' ? diaTrabalho() : '').catch(() => '') : '';
    if(dia) body = String(body).replace(/("updatedAt":")\d{4}-\d\d-\d\d(T)/, `$1${dia}$2`);
    // senha da Diretoria: hashes de teste; e todas as gerências liberadas na entrada (senha_teste.js)
    // e a barra do Resumo de vendas de antes (rsbox: true = como os blocos antigos; 'config' = a do config.js)
    if(url.pathname === '/js/config.js') body = trocaRsBox(trocaHashBo(trocaNomes(trocaLiberadas(trocaHash(body)))), rsbox);
    // app.js de um front de antes de 21/12/2026 (antes x depois): sem o card do Del Valle Frut, que saiu do painel
    if(url.pathname === '/js/app.js') body = semDvAntigo(body);
    rota.fulfill({status: 200, contentType: TIPOS[path.extname(arq)] || 'application/octet-stream', body});
  });
  await page.route(/cdnjs\.cloudflare\.com/, r => r.abort());
  await page.goto('https://painel.test/index.html');
  await page.waitForFunction(() => typeof P !== 'undefined' && P && document.getElementById('carga').hidden);
  return {page, ctx, erros};
}
/* escopo da Tabela do Back Office (gerência, MATRIZ ou par): pelo filtro do menu (#bosGcMenu, que vale para todas as
   páginas desde 02/12/2026; o #boGc da Tabela fica escondido e segue o mesmo valor); sem o menu, pelo #boGc */
async function escopoBo(page, v){
  await page.selectOption(await page.$('#bosGcMenu') ? '#bosGcMenu' : '#boGc', v);
}
// entra pela tela de entrada (a casa volta para ela): {perfil: 'dir'} | {perfil: 'gc', gc} | {perfil: 'sv', gc, sv} |
// {perfil: 'rota', gc, rota}
async function entra(page, {perfil, gc, sv, rota, tela}){
  if(await page.isHidden('#entrada')) await page.click(await page.isHidden('#bo') ? '#btnCasa'
    : await page.isVisible('#boCasa') ? '#boCasa' : '#bosCasa');
  await page.click(`#entrada [data-perfil="${perfil}"]`);
  if(perfil === 'dir') return digitaSenha(page);
  // Back Office (Frente 1): senha própria e, depois dela, a gerência (as 16 separadas, sem grupos)
  if(perfil === 'bo'){
    await page.fill('#entSenha', SENHA_BO);
    await page.press('#entSenha', 'Enter');
    // desde 02/12/2026 a página abre direto depois da senha e a gerência se escolhe no filtro do menu (#bosGcMenu);
    // o front antigo (antes x depois) ainda pede a gerência na caixa
    await page.waitForFunction(() => !document.getElementById('bo').hidden ||
      !!document.querySelector('#entOpcoes [data-gc]'));
    if(await page.isVisible('#entOpcoes [data-gc]')) await page.click(`#entOpcoes [data-gc="${gc}"]`);
    else if(gc){
      const campo = await page.$('#bosGcMenu') ? '#bosGcMenu' : '#boGc';
      if(await page.inputValue(campo) !== 'gc:' + gc){
        await page.selectOption(campo, 'gc:' + gc);
        await page.waitForFunction(([c, v]) => document.querySelector(c).value === v, [campo, 'gc:' + gc]);
      }
    }
    // Back Office para staff: a página abre no Resumo; os blocos da Tabela e do Caderno partem da Tabela (o item do
    // menu tem o id da barra de antes); front sem o BOS já abre nela
    await page.waitForFunction(() => !document.getElementById('bo').hidden &&
      (document.getElementById('boCorpo').innerHTML !== '' || !!(document.getElementById('bosCorpo') || {}).innerHTML));
    if(tela === null) return;
    await page.evaluate(() => { const e = typeof BOS !== 'undefined' && BOS.estado();
      // a Tabela saiu do menu em 14/12/2026 (seção Matinais): abre pelo BOS.vai; front antigo, pelo item do menu
      const b = document.getElementById('boAba-tabela');
      if(e && e.tela !== 'tabela'){ if(b) b.click(); else BOS.vai('tabela'); } });
    return page.waitForFunction(() => document.getElementById('boCorpo').innerHTML !== '' &&
      !!document.getElementById('boCorpo').offsetParent);
  }
  await page.click(`#entOpcoes [data-gc="${gc}"]`);
  if(perfil === 'sv') await page.click(`#entOpcoes [data-sv="${sv}"]`);
  if(perfil === 'rota') await page.click(`#entOpcoes [data-rota="${rota}"]`);
}

describe('Conferência da Executiva com dado real (seção 7)', {skip: pular}, () => {
  for(const largura of [1440, 390])
  test(`${largura} px: Diretoria, cada gerência, cada grupo no Total e uma supervisão: invariantes da seção 7`, async () => {
    const {page, ctx, erros} = await abre(largura);
    const info = await page.evaluate(() => ({gcs: gcsComDados(), grupos: gruposGc().map(g => g.chave).filter(temDados),
      mes: P.MES_LABEL, dia: `${P.DIA_HOJE}/${P.TOTAL_DIAS_UTEIS}`, fech: !!P.FECHAMENTO}));
    const linhas = [];
    await entra(page, {perfil: 'dir'});
    assert.equal(await page.evaluate(() => aba), 'EXEC', 'a Diretoria abre na Executiva');
    linhas.push(await confereExecutiva(page, 'BAND'));
    for(const g of info.gcs){
      await page.selectOption('#fgc', g);
      linhas.push(await confereExecutiva(page, `GC.${g}`));
    }
    for(const g of info.grupos){
      await entra(page, {perfil: 'gc', gc: g});
      assert.equal(await page.evaluate(() => aba), 'EXEC', `${g}: a Gerência abre na Executiva`);
      linhas.push(await confereExecutiva(page, `Total ${g}`));
    }
    const sv = await page.evaluate(() => { const g = gcsComDados()[0]; return {gc: g, sv: svsDaEntrada(g)[0]}; });
    await entra(page, {perfil: 'sv', gc: sv.gc, sv: sv.sv});
    assert.equal(await page.evaluate(() => aba), 'EXEC', 'a Supervisão abre na Executiva');
    linhas.push(await confereExecutiva(page, sv.sv));
    const upd = await page.evaluate(() => (ONLINE || {}).updatedAt);
    assert.deepEqual(erros, []);
    await ctx.close();
    const cab = ['Escopo', 'Base', 'Sem compra', 'Visitas hoje', 'Categ. tend.', 'Cob. no ritmo', 'Desvio Refri (total)',
                 'Status TaB', 'Agendados', 'Sem compra hoje', 'Pediram online', 'Restam', 'Gaveta Sem compra'];
    console.log(`# Conferência com dado real (${largura} px): ${info.mes}, dia útil ${info.dia}${info.fech ? ' (fechamento)' : ''}, online ${upd}`);
    console.log(`# | ${cab.join(' | ')} |`);
    console.log(`# |${cab.map(() => '---').join('|')}|`);
    for(const l of linhas) console.log(`# | ${[l.onde, l.base, l.sem, l.vis, l.cat, l.cob, l.desvio, l.status, l.ag, l.semHoje,
                                              l.ped, l.restam, l.gaveta].join(' | ')} |`);
    // "faltam" do medidor (Meta − (Real + online); sem online, Meta − Real), por escopo e categoria: só totais e códigos
    if(largura === 1440){
      const n = v => v == null ? '—' : Math.round(v).toLocaleString('pt-BR');
      const f = v => v > 0 ? n(v) : `+${n(-v)} (batida)`;
      console.log('# "Faltam" do medidor: antigo = Meta − Real; novo = Meta − (Real + online de hoje)');
      console.log('# | Escopo | Categoria | Meta | Real | Online | Faltam antigo | Faltam novo |');
      console.log('# |---|---|---|---|---|---|---|');
      for(const l of linhas) for(const m of l.medidor)
        console.log(`# | ${l.onde} | ${m.k} | ${n(m.meta)} | ${n(m.real)} | ${n(m.onl)} | ${f(m.antes)} | ${f(m.novo)} |`);
    }
  });
});

// textos cortados no bloco Evolução (scrollWidth > clientWidth, só o que está à vista)
// (fora das áreas com rolagem própria)
const ESTOUROS_EVO = () => [...document.querySelectorAll('#exEvo, #exEvo *')].filter(el => el.clientWidth > 0 && el.getClientRects().length
  && !/auto|scroll/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth + 1).map(el => `${el.className || el.tagName}: ${el.textContent.trim().slice(0, 40)}`);

// "Hoje" e "Todos" das gavetas Base e Sem compra no filtro atual, contra os cards (números da tela) e o semCompra das rotas
// (instalada na página como window.__gavetaXCards)
const GAVETA_X_CARDS = () => {
  const n = id => { const t = document.getElementById(id).textContent; return /\d/.test(t) ? Number(t.replace(/\D/g, '')) : null; };
  const tot = () => { const v = [...document.querySelectorAll('#dCorpo .vazio')].map(x => x.textContent.match(/^\+ ([\d.]+) clientes/))
    .filter(Boolean); return document.querySelectorAll('#dCorpo .item').length + (v.length ? Number(v[0][1].replace(/\./g, '')) : 0); };
  const le = (id, chip) => { document.getElementById(id).click();
    if(chip) document.querySelector(`#dCorpo .dchip[data-d="${chip}"]`).click(); const x = tot(); fecha(); return x; };
  const rs = rotasAtuais().filter(r => !ehVirtual(r));
  return {cards: {base: n('nBase'), vis: n('xBase'), sem: n('nSem'), semHoje: n('xSem')},
    semRotas: rs.reduce((a, r) => a + (nodo('', r).semCompra || 0), 0), ocultas: rs.filter(r => ehOculta(rotaSv('', r))).length,
    semHojeRotas: rs.reduce((a, r) => a + (VISITAS_DIA.semCompra[r] || 0), 0), semDado: rs.filter(r => VISITAS_DIA.semCompra[r] == null).length,
    gav: {baseHoje: le('cBase'), baseTodos: le('cBase', 'Todos'), semHoje: le('cSem'), semTodos: P.SEM_COMPRA_MES ? le('cSem', 'Todos') : null}};
};

describe('Gavetas com barra de dias com dado real (Etapa 6)', {skip: pular}, () => {
  test('Diretoria, G1, G2, AP, IT+MO no Total e uma supervisão: cada chip x payload/online e x cards; cada unidade: Hoje e Todos x cards', async () => {
    const {page, ctx, erros} = await abre(1440);
    await page.evaluate(`window.__gavetaXCards = ${GAVETA_X_CARDS}`);
    const linhas = [], unidades = [];
    const info = await page.evaluate(() => ({mes: P.MES_LABEL, dia: `${P.DIA_HOJE}/${P.TOTAL_DIAS_UTEIS}`, scm: !!P.SEM_COMPRA_MES}));
    assert.ok(info.scm, 'o payload real traz SEM_COMPRA_MES');
    await entra(page, {perfil: 'dir'});
    linhas.push(await confereGavetas(page, 'BAND'));
    for(const gc of ['G1', 'G2', 'AP', 'IT+MO']){
      if(!(await page.evaluate(gc => temDados(gc), gc))) continue;
      await entra(page, {perfil: 'gc', gc});
      const onde = gc.includes('+') ? `Total ${gc}` : `GC.${gc}`;
      linhas.push(await confereGavetas(page, onde));
      // a gerência (e cada gerência do grupo), cada supervisão, a "Neutraliza" e cada rota: Hoje e Todos das duas gavetas x cards
      const escopos = await page.evaluate(gc => [{gc, sv: '', rota: ''}, ...(gc.includes('+') ? membrosGc(gc) : []).map(g => ({gc: g, sv: '', rota: ''})),
        ...svsEmOrdem(gc).map(sv => ({gc, sv, rota: ''})), ...(rotasNeutraliza(gc).length ? [{gc, sv: 'Neutraliza', rota: ''}] : []),
        ...rotasDe(gc, '').filter(r => !ehVirtual(r)).sort(ordemNatural).map(rota => ({gc, sv: svDaRota(rota), rota}))], gc);
      const conta = {gc: onde, n: 0, rotas: 0, sv: 0, ocultas: 0, semDado: 0, dif: []};
      for(const f of escopos){
        const x = await page.evaluate(f => { sel = {...sel, ...f}; render(); return window.__gavetaXCards(); }, f);
        const u = f.rota ? `rota ${f.rota}` : f.sv ? f.sv : `GC ${f.gc}`;
        conta.n++; if(f.rota) conta.rotas++; else if(f.sv) conta.sv++;
        if(x.ocultas){ conta.ocultas++; continue; }     // (nenhuma nessas gerências: a SV.G3.3 é da G3)
        // card "sem compra hoje" sem número ("sem venda do dia": rota do filtro sem venda no mês): a soma das rotas com dado
        if(x.cards.semHoje == null) conta.semDado++;
        const esp = {baseHoje: x.cards.vis, baseTodos: x.cards.base, semHoje: x.cards.semHoje == null ? x.semHojeRotas : x.cards.semHoje,
                     semTodos: x.cards.sem == null ? x.semRotas : x.cards.sem};
        for(const k of Object.keys(esp)) if(esp[k] !== x.gav[k]) conta.dif.push(`${u} ${k}: gaveta ${x.gav[k]} x card ${esp[k]}`);
        if(x.semRotas !== x.gav.semTodos) conta.dif.push(`${u} semTodos: gaveta ${x.gav.semTodos} x semCompra ${x.semRotas}`);
        if(x.semHojeRotas !== x.gav.semHoje) conta.dif.push(`${u} semHoje: gaveta ${x.gav.semHoje} x soma das rotas ${x.semHojeRotas}`);
      }
      unidades.push(conta);
      assert.equal(conta.ocultas, 0, `${onde}: unidade com oculta`);
      assert.deepEqual(conta.dif, [], `${onde}: gavetas x cards por unidade`);
    }
    const sv = await page.evaluate(() => ({gc: 'G1', sv: svsDaEntrada('G1')[0]}));
    await entra(page, {perfil: 'sv', gc: sv.gc, sv: sv.sv});
    linhas.push(await confereGavetas(page, sv.sv));
    const upd = await page.evaluate(() => (ONLINE || {}).updatedAt);
    assert.deepEqual(erros, []);
    await ctx.close();
    const cab = ['Escopo', 'Rotas ocultas', 'Base (card)', 'Base Todos', 'Visitas hoje (card)', 'Base Hoje', 'Sem compra (card)', 'Sem compra Todos',
                 'Sem compra hoje (card)', 'Sem compra Hoje', 'Riscados no Hoje', 'Seg..Sex (Base/Sem)', 'Clientes de 2+ dias'];
    console.log(`# Gavetas com dado real: ${info.mes}, dia útil ${info.dia}, online ${upd}`);
    console.log(`# | ${cab.join(' | ')} |`);
    console.log(`# |${cab.map(() => '---').join('|')}|`);
    for(const l of linhas) console.log(`# | ${[l.onde, l.ocultas, l.base, l.baseTodos, l.vis, l.baseHoje, l.sem, l.semTodos, l.semHoje, l.semHojeGav,
                                              l.riscHoje, l.dias, l.multi].join(' | ')} |`);
    console.log('# Por unidade (a gerência e as do grupo, supervisões, "Neutraliza" e rotas): Hoje e Todos das duas gavetas x cards');
    for(const u of unidades) console.log(`# | ${u.gc} | ${u.n} unidades (${u.sv} supervisões/Neutraliza, ${u.rotas} rotas) | ` +
      `com o card "sem venda do dia": ${u.semDado} | divergências: ${u.dif.length} |`);
  });

  for(const largura of [360, 390, 1000, 1440])
  test(`${largura} px, fundos preto e branco: sem rolagem lateral nem erro no console (abas, cascata de volume, gavetas com a barra; Evolução sem texto cortado)`, async () => {
    for(const tema of ['preta', 'branca']){
      const {page, ctx, erros} = await abre(largura, tema);
      const rola = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      const sv = await page.evaluate(() => svsDaEntrada('G2')[0]);
      for(const e of [{perfil: 'dir'}, {perfil: 'gc', gc: 'IT+MO'}, {perfil: 'sv', gc: 'G2', sv}]){
        await entra(page, e);
        const onde = `${largura} ${tema} ${JSON.stringify(e)}`;
        for(const a of ['EXEC', 'VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
          if(await page.isHidden(`.tab[data-g="${a}"]`)) continue;
          await page.evaluate(a => document.querySelector(`.tab[data-g="${a}"]`).click(), a);
          assert.ok(await rola(), `${onde} ${a}`);
        }
        // Evolução contra o mês anterior (barras pareadas): nenhum texto cortado no bloco, com as categorias fechadas e todas
        // abertas (as unidades embaixo)
        if(await page.evaluate(() => !!P.MES_ANTERIOR)){
          await page.evaluate(() => document.querySelector('.tab[data-g="EXEC"]').click());
          assert.deepEqual(await page.evaluate(ESTOUROS_EVO), [], `${onde} evolução`);
          await page.evaluate(ABRE_TODAS);
          assert.equal(await page.evaluate(() => document.querySelectorAll('#exEvLinhas .evDet:not([hidden])').length), 5, `${onde} evolução aberta`);
          assert.deepEqual(await page.evaluate(ESTOUROS_EVO), [], `${onde} evolução aberta`);
          assert.ok(await rola(), `${onde} evolução aberta`);
        }
        // cascata de volume até os clientes (com a barra) e as gavetas Base / Sem compra em alguns chips
        await page.evaluate(() => document.querySelector('.tab[data-g="VOLUME"]').click());
        await page.click('#lista .ind[data-k="VOL REFRIGERANTES"]');
        while(await page.$('#dCorpo .cLin[data-i]')) await page.click('#dCorpo .cLin[data-i]');
        for(const d of ['Hoje', 'Seg', 'Todos']){ await page.click(`#dLista .dchip[data-d="${d}"]`); assert.ok(await rola(), `${onde} volume ${d}`); }
        await page.keyboard.press('Escape');
        for(const id of ['cBase', 'cSem']){
          await page.evaluate(id => document.getElementById(id).click(), id);
          for(const d of ['Seg', 'Todos', 'Hoje']){ await page.click(`#dCorpo .dchip[data-d="${d}"]`); assert.ok(await rola(), `${onde} ${id} ${d}`); }
          await page.keyboard.press('Escape');
        }
      }
      assert.deepEqual(erros, [], `${largura} ${tema}`);
      await ctx.close();
    }
  });
});

describe('Evolução contra o mês anterior com dado real (barras pareadas)', {skip: pular}, () => {
  for(const largura of [1440, 390])
  test(`${largura} px: Diretoria, cada gerência, cada grupo no Total e uma supervisão: invariantes (a) a (f), com as unidades abertas`, async (t) => {
    const {page, ctx, erros} = await abre(largura);
    const info = await page.evaluate(() => ({gcs: gcsComDados(), grupos: gruposGc().map(g => g.chave).filter(temDados),
      mes: P.MES_LABEL, dia: `${P.DIA_HOJE}/${P.TOTAL_DIAS_UTEIS}`, fech: !!P.FECHAMENTO, ma: P.MES_ANTERIOR ?
      {mes: P.MES_ANTERIOR.MES_LABEL, dia: `${P.MES_ANTERIOR.DIA_UTIL}/${P.MES_ANTERIOR.TOTAL_DIAS_UTEIS}`, corte: P.MES_ANTERIOR.DATA_CORTE,
       fechado: P.MES_ANTERIOR.FECHADO} : null}));
    if(!info.ma){ await ctx.close(); t.skip('payload sem MES_ANTERIOR'); return; }
    const linhas = [];
    await entra(page, {perfil: 'dir'});
    linhas.push(await confereEvolucao(page, 'BAND'));
    for(const g of info.gcs){
      await page.selectOption('#fgc', g);
      // trocar o filtro recolhe as categorias abertas
      assert.equal(await page.evaluate(() => document.querySelectorAll('#exEvLinhas .evLin.cat[aria-expanded="true"]').length), 0, `GC.${g}: recolhido`);
      linhas.push(await confereEvolucao(page, `GC.${g}`));
    }
    for(const g of info.grupos){
      await entra(page, {perfil: 'gc', gc: g});
      linhas.push(await confereEvolucao(page, `Total ${g}`));
    }
    const sv = await page.evaluate(() => { const g = gcsComDados()[0]; return {gc: g, sv: svsDaEntrada(g)[0]}; });
    await entra(page, {perfil: 'sv', gc: sv.gc, sv: sv.sv});
    linhas.push(await confereEvolucao(page, sv.sv));
    const sub = await page.evaluate(() => document.getElementById('exSEvo').textContent);
    assert.deepEqual(erros, []);
    await ctx.close();
    const ks = ['VOL REFRIGERANTES', 'VOL CERVEJAS', 'VOL STILL', 'VOL AGUA MINERAL', 'VOL DEST+ART+CND'];
    const cab = ['Escopo', 'Unidades (—)', 'Rotas fora', 'Refri: Real ant.', 'Meta ant.', 'Real atual', ...ks.map(k => k.replace('VOL ', 'Δ '))];
    console.log(`# Evolução com dado real (${largura} px): ${info.ma.mes} dia útil ${info.ma.dia} (corte ${info.ma.corte}${info.ma.fechado ? ', fechado' : ''})` +
      ` x ${info.mes} dia útil ${info.dia}${info.fech ? ' (fechamento)' : ''}. Subtítulo: ${sub}`);
    console.log(`# | ${cab.join(' | ')} |`);
    console.log(`# |${cab.map(() => '---').join('|')}|`);
    const n = v => v.toLocaleString('pt-BR');
    for(const l of linhas) console.log(`# | ${[l.onde, `${l.unidades} (${l.nd})`, l.fora, n(l.realAnt), n(l.metaAnt), n(l.real),
                                              ...ks.map(k => l.cats[k])].join(' | ')} |`);
  });
});

/* Ajuste de rótulos com dado real: o macro VOL DEST+ART+CND como "Novos Negócios" (card de Volume com a 2ª linha
   "Dest+Art+Cnd"), o nome da aba EXEC por perfil e as notas menores (invariantes em rotulos_invariantes.js); antes x depois
   contra o front da main antes do ajuste (REF_ROTULOS), com o mesmo payload: textos de cards, cabeçalho, visão executiva,
   gavetas e Resumo iguais, fora o nome novo, a 2ª linha e o nome da aba. */
const REF_ROTULOS = '20728ac';
const FRONT_PRE_ROTULOS = (() => {
  try {
    const arq = f => execSync(`git show ${REF_ROTULOS}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    const fs_ = ['index.html', 'css/app.css', 'js/config.js', 'js/nucleo.js', 'js/app.js', 'js/resumo.js', 'js/ritmo.js', 'js/main.js'];
    return Object.fromEntries(fs_.map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; }
})();
/* Fronts de antes de 26/10/2026 (REF_ROTULOS, REF_PRE_EVO, REF_PRE_CAT): o Todos a Bordo de hoje soma também a rota oculta
   das EV* com cliente coberto no item (rotasInc; decisão de 26/10), que esses fronts não somam. Para o antes x depois
   comparar só o que a etapa de cada um mudou, os dois fronts recebem o mesmo payload sem os itens do Todos a Bordo nessas
   rotas ocultas (também Cervejas e Cervejas 600ml Retornável, que estão no ICS GC: os dois fronts somam o mesmo). */
const SEM_INC_EV = {'/data/payload.json': (() => { let t = null; return () => {
  if(t) return t;
  const p = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8')), ev = new Set(p.EVENTUAIS_ROTAS || []), inc = new Set((p.GROUPS || {}).INCENTIVO || []);
  for(const svs of Object.values(p.DATA)) for(const rotas of Object.values(svs)) for(const [r, d] of Object.entries(rotas)) if(ev.has(r))
    for(const k of inc) if(d.indicators[k]){ d.indicators[k] = {meta: null, real: null, pct: null, onPace: null, gap: null, unavailable: true};
      delete ((p.COBERTOS || {})[r] || {})[k]; }
  return (t = JSON.stringify(p));
}; })()};
// perfis: Diretoria, G1, o grupo IT+MO no Total, a 1ª supervisão e a 1ª rota da G2 (pela própria entrada)
const perfisRotulos = page => page.evaluate(() => [{perfil: 'dir'}, {perfil: 'gc', gc: 'G1'}, {perfil: 'gc', gc: 'IT+MO'},
  {perfil: 'sv', gc: 'G2', sv: svsDaEntrada('G2')[0]}, {perfil: 'rota', gc: 'G2', rota: rotasDaEntrada('G2')[0]}].filter(e => !e.gc || temDados(e.gc)));
const ABAS = ['EXEC', 'VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO'];
const vaiAba = (page, a) => page.evaluate(a => { const t = document.querySelector(`.tab[data-g="${a}"]`); if(t.hidden) return false; t.click(); return true; }, a);

describe('Ajuste de rótulos com dado real (Novos Negócios, aba por perfil, notas)', {skip: pular}, () => {
  for(const largura of [1440, 390])
  test(`${largura} px, fundos preto e branco: 2ª linha só no card de Volume, nenhum "${ROT.SUB}" fora dela, nome da aba, notas AA`, async () => {
    for(const tema of ['preta', 'branca']){
      const {page, ctx, erros} = await abre(largura, tema);
      const linhas = [];
      for(const e of await perfisRotulos(page)){
        await entra(page, e);
        const onde = `${largura} ${tema} ${e.perfil}${e.gc ? ' ' + e.gc : ''}${e.sv ? ' ' + e.sv : ''}${e.rota ? ' ' + e.rota : ''}`;
        const a = await page.evaluate(ROT.ABA_EXEC_PAGINA);
        // PN-60: no perfil Rota a aba existe com o nome "Rota", mas a aba ABERTA continua o Volume (abTit = "Volume")
        if(e.perfil === 'rota') assert.deepEqual([a.visivel, a.span, a.title, a.aria, a.on, a.abTit],
          [true, ROT.NOME_EXEC.rota, ROT.NOME_EXEC.rota, ROT.NOME_EXEC.rota, false, 'Volume'], onde);
        else assert.deepEqual([a.visivel, a.span, a.title, a.aria, a.abTit], [true, ...Array(4).fill(ROT.NOME_EXEC[e.perfil])], onde);
        for(const ab of ABAS){
          if(!await vaiAba(page, ab)) continue;
          assert.deepEqual(await page.evaluate(ROT.RASTRO_PAGINA, ROT.SUB), [], `${onde} ${ab}`);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${onde} ${ab}: rolagem lateral`);
        }
        await vaiAba(page, 'VOLUME');
        const cs = await page.evaluate(ROT.CARDS_VOLUME_PAGINA, ROT.K_NOVOS);
        const nn = cs.find(x => x.k === ROT.K_NOVOS || (x.off && x.tit === ROT.NOVOS));
        assert.ok(nn && nn.sub === ROT.SUB, `${onde}: card ${ROT.NOVOS}`);
        assert.deepEqual(cs.filter(x => x !== nn && x.sub).map(x => x.k), [], `${onde}: outro card com a 2ª linha`);
        if(!nn.off){
          assert.ok(nn.sFs < nn.tFs && nn.sLum > nn.tLum && nn.sContraste >= 4.5, `${onde}: estilo ${JSON.stringify(nn)}`);
          const vol = cs.filter(x => x.vol), porLinha = {};
          for(const x of vol) (porLinha[x.topo] = porLinha[x.topo] || []).push(x.h);
          for(const hs of Object.values(porLinha)) assert.ok(Math.max(...hs) - Math.min(...hs) <= 1, `${onde}: alturas ${hs}`);
        }
        await page.click(`#lista .ind[data-k="${ROT.K_NOVOS}"]`).catch(() => {});
        if(await page.isVisible('#drw')){
          assert.ok((await page.textContent('#dTit')).startsWith(ROT.NOVOS + ' · '), `${onde}: gaveta`);
          assert.deepEqual(await page.evaluate(ROT.RASTRO_PAGINA, ROT.SUB), [], `${onde} gaveta`);
          await page.keyboard.press('Escape');
        }
        if(e.perfil !== 'rota'){
          await page.click('#btnResumo');
          assert.deepEqual(await page.evaluate(ROT.RASTRO_PAGINA, ROT.SUB), [], `${onde} Resumo`);
          await page.click('#rsVoltar');
          const rt = await page.evaluate(() => { const m = montaRitmo(P, RT.escopoRitmo());
            return JSON.stringify(m) + m.paginas.map(pg => { const x = RT.desenhaPagina(pg); return typeof x === 'string' ? x : x.outerHTML; }).join(''); });
          assert.ok(!rt.includes(ROT.SUB) && rt.includes(ROT.NOVOS), `${onde}: Painel de Ritmo`);
        }
        const notas = await page.evaluate(ROT.NOTAS_PAGINA);
        for(const [n, v] of Object.entries(notas)) assert.ok(v.contraste >= 4.5, `${onde}: ${n} contraste ${v.contraste}`);
        linhas.push([onde, a.visivel ? a.span : '(sem aba)', nn.off ? 'indisponível' : `${nn.sFs}px x ${nn.tFs}px, ${nn.sContraste.toFixed(2)}:1`,
          Object.entries(notas).map(([n, v]) => `${n} ${v.fs}px ${v.contraste.toFixed(1)}:1`).join(', ')]);
      }
      assert.deepEqual(erros, [], `${largura} ${tema}`);
      await ctx.close();
      console.log(`# Rótulos com dado real (${largura} px, fundo ${tema})`);
      console.log('# | Perfil | Aba EXEC | 2ª linha (tamanho x título, contraste) | Notas (tamanho, contraste) |');
      console.log('# |---|---|---|---|');
      for(const l of linhas) console.log(`# | ${l.join(' | ')} |`);
    }
  });

  test('antes x depois com o mesmo payload real: cards, cabeçalho, visão executiva, gavetas e Resumo iguais aos da main (fora o nome novo, a 2ª linha e o nome da aba); notas menores', {skip: !FRONT_PRE_ROTULOS && `sem o commit ${REF_ROTULOS}`}, async () => {
    const [novo, velho] = [await abre(1440, undefined, SEM_INC_EV), await abre(1440, undefined, {...FRONT_PRE_ROTULOS, ...SEM_INC_EV})];
    const linhas = [];
    for(const e of await perfisRotulos(novo.page)){
      for(const {page} of [novo, velho]) await entra(page, e);
      const onde = `${e.perfil}${e.gc ? ' ' + e.gc : ''}${e.sv ? ' ' + e.sv : ''}${e.rota ? ' ' + e.rota : ''}`;
      const comp = [];
      // a Executiva do escopo de rota é nova (PN-60): o front antigo não tem a aba, então ela fica fora deste antes x depois
      for(const ab of (e.perfil === 'rota' ? ABAS.filter(x => x !== 'EXEC') : ABAS)){
        const [ta, tb] = [await vaiAba(novo.page, ab), await vaiAba(velho.page, ab)];
        assert.equal(ta, tb, `${onde} ${ab}`);
        if(!ta) continue;
        const [a, b] = [await novo.page.evaluate(ROT.TEXTOS_TELA_PAGINA), await velho.page.evaluate(ROT.TEXTOS_TELA_PAGINA)];
        assert.deepEqual(ROT.desfazAE(a), ROT.comNomeNovo(b), `${onde} ${ab}`);
        comp.push(`${ab} (${a.lista.length || 'visão executiva'})`);
        // gavetas: o macro de volume e o 1º card de cada aba de coberturas
        const k = ab === 'VOLUME' ? ROT.K_NOVOS : ab === 'EXEC' ? null : await novo.page.$eval('#lista .ind[data-k]', x => x.dataset.k).catch(() => null);
        if(!k || !(await novo.page.$(`#lista .ind[data-k="${k}"]`))) continue;
        // (no front atual, o texto da gaveta com a cascata desfeita do que a Etapa 3 do pacote v3 trocou: CASC_INV.desfazCasc)
        const gav = async (p, desfaz) => { await p.click(`#lista .ind[data-k="${k}"]`);
          const html = await p.innerHTML('#dCorpo');
          const t = await p.evaluate(h => { const d = document.createElement('div'); d.innerHTML = h;
            return [document.getElementById('dTit').textContent, d.textContent]; }, desfaz ? CASC_INV.desfazCasc(html) : html);
          await p.keyboard.press('Escape'); return t; };
        assert.deepEqual(await gav(novo.page, true), ROT.comNomeNovo(await gav(velho.page)), `${onde} ${ab} gaveta ${k}`);
        comp.push(`gaveta ${k}`);
      }
      if(e.perfil !== 'rota'){
        const rs = async p => { await p.click('#btnResumo'); const t = await p.evaluate(() => document.getElementById('rsFolha').textContent);
          await p.click('#rsVoltar'); return t; };
        assert.equal(await rs(novo.page), ROT.comNomeNovo([await rs(velho.page)])[0], `${onde} Resumo`);
        comp.push('Resumo');
      }
      linhas.push([onde, comp.join(', ')]);
    }
    const [na, nb] = [await novo.page.evaluate(ROT.NOTAS_PAGINA), await velho.page.evaluate(ROT.NOTAS_PAGINA)];
    for(const n of Object.keys(nb)) assert.ok(na[n].fs < nb[n].fs, `${n}: ${na[n].fs} x ${nb[n].fs}`);
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log('# Antes x depois (main antes do ajuste x branch), mesmo payload real: tudo igual fora o nome novo, a 2ª linha e o nome da aba');
    console.log('# | Perfil | Comparado |');
    console.log('# |---|---|');
    for(const l of linhas) console.log(`# | ${l.join(' | ')} |`);
    console.log(`# Notas (main -> branch): ${Object.keys(nb).map(n => `${n} ${nb[n].fs} -> ${na[n].fs}px`).join(', ')}`);
  });
});

/* Antes x depois do redesenho da Evolução (barras pareadas) com dado real: o front da main antes desta etapa (REF_PRE_EVO;
   só index.html, app.css e app.js mudaram) x o atual, com o mesmo payload real: a Executiva sem o bloco, o cabeçalho e os
   cards de Volume, ICS GC, Novos Negócios e Todos a Bordo, a cascata dos 2 primeiros cards de cada aba até os clientes e o
   Resumo, iguais (HTML). */
const REF_PRE_EVO = '7674ca2';
const FRONT_PRE_EVO = (() => {
  try {
    const arq = f => execSync(`git show ${REF_PRE_EVO}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; }
})();
// a Executiva sem o bloco "Evolução contra o mês anterior" e o comentário dele (com os espaços em volta)
const SEM_EVO = src => { const c = (0, eval)(src)(document.getElementById('exec').cloneNode(true));
  [...c.childNodes].filter(n => n.nodeType === 8 && /Evolução/.test(n.data))
    .forEach(n => { n.previousSibling.remove(); n.nextSibling.remove(); n.remove(); });
  c.querySelector('#exEvo').remove(); const pr = c.querySelector('#exPrio'); if(pr) pr.remove();
  return c.innerHTML.replace(/>\s+</g, '><'); };
// (sem o botão "Clientes" da Etapa 4 do pacote v3, que os fronts de antes não têm: o espaço antes dele sai junto)
const TELA_ABA = () => ({topo: document.getElementById('abaTopo').innerHTML.replace(/\s*<button class="abCli"[^>]*>[\s\S]*?<\/button>/, ''), lista: document.getElementById('lista').innerHTML,
  n: document.querySelectorAll('#lista .ind').length});

describe('Antes x depois do redesenho da Evolução com dado real', {skip: pular || (!FRONT_PRE_EVO && `sem o commit ${REF_PRE_EVO}`)}, () => {
  test('Diretoria, G1, IT+MO, a 1ª supervisão e a 1ª rota da G2: Executiva sem o bloco, cabeçalho, cards, cascata e Resumo iguais aos da main', async () => {
    const [novo, velho] = [await abre(1440, undefined, SEM_INC_EV), await abre(1440, undefined, {...FRONT_PRE_EVO, ...SEM_INC_EV})];
    const linhas = [];
    for(const e of await perfisRotulos(novo.page)){
      for(const {page} of [novo, velho]) await entra(page, e);
      const onde = `${e.perfil}${e.gc ? ' ' + e.gc : ''}${e.sv ? ' ' + e.sv : ''}${e.rota ? ' ' + e.rota : ''}`;
      const comp = [];
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await vaiAba(page, 'EXEC');
        // (o lado de antes passa pelo desfazMed: só o font-size do encaixa() nos números do quadro do medidor, 10/11/2026)
        assert.equal(ROT.desfazAE(await novo.page.evaluate(SEM_EVO, MAPA_INV.TIRA_UN)), desfazMed(await velho.page.evaluate(SEM_EVO, MAPA_INV.TIRA_UN)), `${onde}: Executiva sem o bloco`);
        comp.push('Executiva sem o bloco');
      }
      for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        const [ta, tb] = [await vaiAba(novo.page, ab), await vaiAba(velho.page, ab)];
        assert.equal(ta, tb, `${onde} ${ab}`);
        if(!ta) continue;
        const [a, b] = [await novo.page.evaluate(TELA_ABA), await velho.page.evaluate(TELA_ABA)];
        assert.deepEqual(CASC_INV.desfazCasc(ROT.desfazAE(a)), b, `${onde} ${ab}: cabeçalho e cards`);
        let niveis = 0;
        const ks = (await novo.page.$$eval('#lista .ind[data-k]', els => els.map(x => x.dataset.k))).slice(0, 2);
        for(const k of ks){
          for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
          for(let nivel = 0; nivel < 5; nivel++){
            assert.equal(CASC_INV.desfazCasc(await novo.page.innerHTML('#drw')), await velho.page.innerHTML('#drw'), `${onde} ${ab} ${k}: cascata nível ${nivel}`);
            niveis++;
            // (na Diretoria a gerência abre direto a lista de clientes desde a Etapa 3 do pacote v3: só o 1º nível)
            if(e.perfil === 'dir' || !(await novo.page.$('#dCorpo .cLin[data-i]'))) break;
            for(const {page} of [novo, velho]) await page.click('#dCorpo .cLin[data-i]');
          }
          for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        }
        comp.push(`${ab} (${a.n} cards, ${niveis} telas de cascata)`);
      }
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await page.click('#btnResumo');
        assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo`);
        for(const {page} of [novo, velho]) await page.click('#rsVoltar');
        comp.push('Resumo');
      }
      linhas.push([onde, comp.join(', ')]);
    }
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois (main ${REF_PRE_EVO} x branch), mesmo payload real: tudo igual fora o bloco da Evolução`);
    console.log('# | Perfil | Comparado (igual) |');
    console.log('# |---|---|');
    for(const l of linhas) console.log(`# | ${l.join(' | ')} |`);
  });
});

/* Gaveta "Categoria por unidade" da Executiva com dado real (invariantes (a)-(f) em categoria_invariantes.js, as mesmas da
   Parte AC): a Diretoria, cada gerência com dados (filtro da Diretoria), cada grupo no Total e uma supervisão, nas 5 categorias;
   em 360, 390, 1000 e 1440 px, nos dois fundos, sem rolagem lateral nem texto cortado (g); e o antes x depois contra a main antes
   da etapa (REF_PRE_CAT), com o mesmo payload: Executiva, cabeçalho e cards das 4 abas, cascata, gavetas Base e Sem compra e
   Resumo iguais (HTML). Imprime tabelas-resumo só de totais e códigos. */
const CAT = require('./categoria_invariantes.js');
const REF_PRE_CAT = 'ec60a88';
const FRONT_PRE_CAT = (() => {
  try {
    const arq = f => execSync(`git show ${REF_PRE_CAT}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; }
})();
const KS_VOL = ['VOL REFRIGERANTES', 'VOL CERVEJAS', 'VOL STILL', 'VOL AGUA MINERAL', 'VOL DEST+ART+CND'];
const CURTO_VOL = {'VOL REFRIGERANTES': 'Refri', 'VOL CERVEJAS': 'Cervejas', 'VOL STILL': 'Still', 'VOL AGUA MINERAL': 'Água',
                   'VOL DEST+ART+CND': 'Novos Neg.'};

describe('Gaveta "Categoria por unidade" com dado real', {skip: pular}, () => {
  for(const largura of [1440, 390])
  test(`${largura} px: Diretoria, cada gerência, cada grupo no Total e uma supervisão, nas 5 categorias: invariantes (a) a (f)`, async () => {
    const {page, ctx, erros} = await abre(largura);
    const info = await page.evaluate(() => ({gcs: gcsComDados(), grupos: gruposGc().map(g => g.chave).filter(temDados),
      mes: P.MES_LABEL, dia: `${P.DIA_HOJE}/${P.TOTAL_DIAS_UTEIS}`, fech: !!P.FECHAMENTO}));
    const linhas = [];
    await entra(page, {perfil: 'dir'});
    linhas.push(await CAT.confereCategoria(page, 'BAND'));
    for(const g of info.gcs){
      await page.selectOption('#fgc', g);
      linhas.push(await CAT.confereCategoria(page, `GC.${g}`));
    }
    for(const g of info.grupos){
      await entra(page, {perfil: 'gc', gc: g});
      linhas.push(await CAT.confereCategoria(page, `Total ${g}`));
    }
    const sv = await page.evaluate(() => { const g = gcsComDados()[0]; return {gc: g, sv: svsDaEntrada(g)[0]}; });
    await entra(page, {perfil: 'sv', gc: sv.gc, sv: sv.sv});
    linhas.push(await CAT.confereCategoria(page, sv.sv));
    const upd = await page.evaluate(() => (ONLINE || {}).updatedAt);
    assert.deepEqual(erros, []);
    await ctx.close();
    // por categoria: unidades na gaveta (verde/âmbar/vermelho), % real e % tendência do total, unidades sem meta e rotas fora
    const cel = c => c === 'sem meta' ? 'sem meta' : `${c.n} (${c.bat}/${c.am}/${c.abx})${c.neutra ? ' +N' : ''} · ${c.pct}%` +
      (c.tend == null ? '' : ` / ${c.tend}%`) + (c.semMeta ? ` · ${c.semMeta} s/meta` : '') + (c.fora ? ` · ${c.fora} fora` : '');
    console.log(`# Gaveta Categoria por unidade com dado real (${largura} px): ${info.mes}, dia útil ${info.dia}${info.fech ? ' (fechamento)' : ''}, online ${upd}`);
    console.log('# Cada célula: unidades na gaveta (verde/âmbar/vermelho; +N = com a linha Neutraliza) · % real / % tendência do total' +
      ' · unidades sem meta na categoria · rotas fora das unidades (virtuais, -EV)');
    console.log(`# | Escopo | ${KS_VOL.map(k => CURTO_VOL[k]).join(' | ')} |`);
    console.log(`# |---|${KS_VOL.map(() => '---').join('|')}|`);
    for(const l of linhas) console.log(`# | ${l.onde} | ${KS_VOL.map(k => cel(l.cats[k])).join(' | ')} |`);
  });

  for(const largura of [360, 390, 1000, 1440])
  test(`${largura} px, fundos preto e branco: a gaveta das 5 categorias sem rolagem lateral nem texto cortado, sem erro no console (g)`, async () => {
    for(const tema of ['preta', 'branca']){
      const {page, ctx, erros} = await abre(largura, tema);
      const sv = await page.evaluate(() => svsDaEntrada('G2')[0]);
      for(const e of [{perfil: 'dir'}, {perfil: 'gc', gc: 'IT+MO'}, {perfil: 'gc', gc: 'AT'}, {perfil: 'sv', gc: 'G2', sv}]){
        await entra(page, e);
        const onde = `${largura} ${tema} ${JSON.stringify(e)}`;
        for(const k of KS_VOL){
          if(await page.$eval(`#exGauges .gCard[data-k="${k}"]`, g => g.classList.contains('off'))) continue;
          await page.click(`#exGauges .gCard[data-k="${k}"]`);
          await page.waitForTimeout(260);
          assert.ok(await page.evaluate(() => document.getElementById('drw').classList.contains('on')), `${onde} ${k}: abre`);
          assert.deepEqual(await page.evaluate(CAT.CORTES_CAT), [], `${onde} ${k}: texto cortado`);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${onde} ${k}: rolagem lateral`);
          await page.keyboard.press('Escape');
        }
      }
      assert.deepEqual(erros, [], `${largura} ${tema}`);
      await ctx.close();
    }
  });

  test('antes x depois (main antes da etapa, mesmo payload real): Executiva, cabeçalho e cards das 4 abas, cascata, gavetas Base e Sem compra e Resumo iguais', {skip: !FRONT_PRE_CAT && `sem o commit ${REF_PRE_CAT}`}, async () => {
    const [novo, velho] = [await abre(1440, undefined, SEM_INC_EV), await abre(1440, undefined, {...FRONT_PRE_CAT, ...SEM_INC_EV})];
    const linhas = [];
    const gaveta = async (p, abrir) => { await abrir(p); const h = await p.innerHTML('#drw'); await p.keyboard.press('Escape'); return h; };
    const clica = id => p => p.evaluate(id => document.getElementById(id).click(), id);
    for(const e of await perfisRotulos(novo.page)){
      for(const {page} of [novo, velho]) await entra(page, e);
      const onde = `${e.perfil}${e.gc ? ' ' + e.gc : ''}${e.sv ? ' ' + e.sv : ''}${e.rota ? ' ' + e.rota : ''}`;
      const comp = [];
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await vaiAba(page, 'EXEC');
        assert.equal(ROT.desfazAE(await execHtml(novo.page)), desfazMed(await execHtml(velho.page)), `${onde}: Executiva`);
        for(const id of ['exBase', 'exSem', 'exVis'])
          assert.equal(await gaveta(novo.page, clica(id)), await gaveta(velho.page, clica(id)), `${onde}: gaveta do KPI ${id}`);
        comp.push('Executiva (HTML) e as gavetas dos KPIs');
      }
      for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        const [ta, tb] = [await vaiAba(novo.page, ab), await vaiAba(velho.page, ab)];
        assert.equal(ta, tb, `${onde} ${ab}`);
        if(!ta) continue;
        const [a, b] = [await novo.page.evaluate(TELA_ABA), await velho.page.evaluate(TELA_ABA)];
        assert.deepEqual(CASC_INV.desfazCasc(ROT.desfazAE(a)), b, `${onde} ${ab}: cabeçalho e cards`);
        let niveis = 0;
        const ks = (await novo.page.$$eval('#lista .ind[data-k]', els => els.map(x => x.dataset.k))).slice(0, 2);
        for(const k of ks){
          for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
          for(let nivel = 0; nivel < 5; nivel++){
            assert.equal(CASC_INV.desfazCasc(await novo.page.innerHTML('#drw')), await velho.page.innerHTML('#drw'), `${onde} ${ab} ${k}: cascata nível ${nivel}`);
            niveis++;
            // (na Diretoria a gerência abre direto a lista de clientes desde a Etapa 3 do pacote v3: só o 1º nível)
            if(e.perfil === 'dir' || !(await novo.page.$('#dCorpo .cLin[data-i]'))) break;
            for(const {page} of [novo, velho]) await page.click('#dCorpo .cLin[data-i]');
          }
          for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        }
        for(const id of ['cBase', 'cSem'])
          assert.equal(await gaveta(novo.page, clica(id)), await gaveta(velho.page, clica(id)), `${onde} ${ab}: gaveta ${id}`);
        comp.push(`${ab} (${a.n} cards, ${niveis} telas de cascata, Base e Sem compra)`);
      }
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await page.click('#btnResumo');
        assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo`);
        for(const {page} of [novo, velho]) await page.click('#rsVoltar');
        comp.push('Resumo');
      }
      linhas.push([onde, comp.join(', ')]);
    }
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois (main ${REF_PRE_CAT} x branch), mesmo payload real: tudo igual (a gaveta nova só abre no medidor)`);
    console.log('# | Perfil | Comparado (igual) |');
    console.log('# |---|---|');
    for(const l of linhas) console.log(`# | ${l.join(' | ')} |`);
  });
});

/* Ajustes visuais da Executiva e nome na Diretoria (Parte AE de front.test.js), com dado real: antes x depois contra a main
   antes da etapa (REF_PRE_AE), com o mesmo payload, em 1440 e 390 px: a Executiva inteira (KPIs, medidores, Tendência x
   Meta, Sem compra, Agenda, Coberturas e Evolução) igual em HTML, tirando só o que a etapa acrescenta (ROT.desfazAE: a
   linha "faltam" do medidor, os data-meta/data-real dele, o rótulo e o placeholder da busca; zebra e hachura são só CSS);
   cabeçalho e cards das 4 abas, cascata e Resumo iguais. A invariante "Meta − Real = faltam" está em confereExecutiva. */
const REF_PRE_AE = '783ba5d';
const FRONT_PRE_AE = (() => {
  try {
    const arq = f => execSync(`git show ${REF_PRE_AE}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; }
})();
describe('Ajustes visuais da Executiva com dado real: antes x depois', {skip: pular || (!FRONT_PRE_AE && `sem o commit ${REF_PRE_AE}`)}, () => {
  for(const largura of [1440, 390])
  test(`${largura} px: Diretoria, G1, IT+MO, a 1ª supervisão e a 1ª rota da G2: Executiva, abas, cascata e Resumo iguais aos da main`, async () => {
    const [novo, velho] = [await abre(largura), await abre(largura, undefined, FRONT_PRE_AE)];
    const linhas = [];
    for(const e of await perfisRotulos(novo.page)){
      for(const {page} of [novo, velho]) await entra(page, e);
      const onde = `${e.perfil}${e.gc ? ' ' + e.gc : ''}${e.sv ? ' ' + e.sv : ''}${e.rota ? ' ' + e.rota : ''}`;
      const comp = [];
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await vaiAba(page, 'EXEC');
        // todas as categorias da Evolução abertas nos dois
        for(const {page} of [novo, velho])
          await page.evaluate(() => document.querySelectorAll('#exEvLinhas .evLin.cat[aria-expanded="false"]').forEach(el => el.click()));
        const [a, b] = [await execHtml(novo.page), await execHtml(velho.page)];
        assert.equal(ROT.desfazAE(a), desfazMed(b), `${onde}: Executiva`);
        const nf = (a.match(/class="gFalta/g) || []).length;
        comp.push(`Executiva (HTML; ${nf} linhas "faltam")`);
      }
      for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        const [ta, tb] = [await vaiAba(novo.page, ab), await vaiAba(velho.page, ab)];
        assert.equal(ta, tb, `${onde} ${ab}`);
        if(!ta) continue;
        const [a, b] = [await novo.page.evaluate(TELA_ABA), await velho.page.evaluate(TELA_ABA)];
        assert.deepEqual(CASC_INV.desfazCasc(ROT.desfazAE(a)), b, `${onde} ${ab}: cabeçalho e cards`);
        let niveis = 0;
        const ks = (await novo.page.$$eval('#lista .ind[data-k]', els => els.map(x => x.dataset.k))).slice(0, 2);
        for(const k of ks){
          for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
          for(let nivel = 0; nivel < 5; nivel++){
            assert.equal(CASC_INV.desfazCasc(await novo.page.innerHTML('#drw')), await velho.page.innerHTML('#drw'), `${onde} ${ab} ${k}: cascata nível ${nivel}`);
            niveis++;
            // (na Diretoria a gerência abre direto a lista de clientes desde a Etapa 3 do pacote v3: só o 1º nível)
            if(e.perfil === 'dir' || !(await novo.page.$('#dCorpo .cLin[data-i]'))) break;
            for(const {page} of [novo, velho]) await page.click('#dCorpo .cLin[data-i]');
          }
          for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        }
        comp.push(`${ab} (${a.n} cards, ${niveis} telas de cascata)`);
      }
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await page.click('#btnResumo');
        assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo`);
        for(const {page} of [novo, velho]) await page.click('#rsVoltar');
        comp.push('Resumo');
      }
      linhas.push([onde, comp.join(', ')]);
    }
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois (main ${REF_PRE_AE} x branch), ${largura} px, mesmo payload real: tudo igual fora a linha "faltam" e o rótulo da busca`);
    console.log('# | Perfil | Comparado (igual) |');
    console.log('# |---|---|');
    for(const l of linhas) console.log(`# | ${l.join(' | ')} |`);
  });

  for(const largura of [360, 390, 1000, 1440])
  test(`${largura} px, fundos preto e branco: Executiva e abas sem rolagem lateral nem erro, zebra e hachura aplicadas`, async () => {
    for(const tema of ['preta', 'branca']){
      const {page, ctx, erros} = await abre(largura, tema);
      for(const e of [{perfil: 'dir'}, {perfil: 'gc', gc: 'IT+MO'}]){
        await entra(page, e);
        for(const ab of ['EXEC', 'VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
          if(!(await vaiAba(page, ab))) continue;
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
            `${largura} ${tema} ${e.perfil} ${ab}: rolagem lateral`);
        }
        await vaiAba(page, 'EXEC');
        const r = await page.evaluate(() => ({
          // (a zebra das tabelas por unidade: desde 07/12/2026 a do Mapa por unidade)
          tot: getComputedStyle(document.querySelector('#exMapaTab tbody tr.tot td[data-c="sem"]')).backgroundColor,
          par: getComputedStyle(document.querySelector('#exMapaTab tbody tr:nth-child(2) td[data-c="sem"]')).backgroundColor,
          atu: (document.querySelector('#exEvo:not([hidden]) .evTr .atu') ? getComputedStyle(document.querySelector('#exEvo .evTr .atu')).backgroundImage : 'sem Evolução')}));
        assert.equal(r.tot, 'rgb(228, 228, 232)');
        assert.equal(r.par, 'rgb(246, 246, 248)');
        assert.ok(/repeating-linear-gradient|sem Evolução/.test(r.atu), r.atu);
      }
      assert.deepEqual(erros, [], `${largura} ${tema}`);
      await ctx.close();
    }
  });
});

describe('Resumo de vendas: bloco Todos a Bordo 3.0 com dado real', {skip: pular}, () => {
  for(const largura of [1440, 390])
  test(`${largura} px: Diretoria, cada gerência, cada grupo no Total e uma supervisão: células = regra do ICS só nas rotas com meta; total x cards da aba; "—" sem meta`, async () => {
    const {page, ctx, erros} = await abre(largura);
    const info = await page.evaluate(() => ({gcs: gcsComDados(), grupos: gruposGc().map(g => g.chave).filter(temDados), ativo: incentivoAtivo(),
      mes: P.MES_LABEL, dia: `${P.DIA_HOJE}/${P.TOTAL_DIAS_UTEIS}`, fech: !!P.FECHAMENTO}));
    assert.ok(info.ativo, 'o payload real traz GROUPS.INCENTIVO');
    const linhas = [];
    await entra(page, {perfil: 'dir'});
    linhas.push(await confereResumoTab(page, 'BAND'));
    // gerências sem nenhuma rota com meta de Heineken (BARRACUDA): "—" na coluna delas na Diretoria
    // "—" no Resumo = coluna sem Meta do item (celInd precisa de Meta > 0); desde a PN-68 o rotasInc não é mais a
    // pergunta certa aqui (ele devolve as rotas de meta 0 também, que o card mostra e a célula do Resumo não)
    const barracuda = await page.evaluate(() => gcsComDados()
      .filter(g => !rotasDe(g, '').some(r => temMetaInc('INC HEINEKEN', r))).map(g => 'GC.' + g));
    const hein = (linhas[0].semMeta['Heineken'] || []);
    assert.deepEqual(hein.filter(c => c.startsWith('GC.')), barracuda, 'Diretoria: Heineken "—" exatamente nas BARRACUDA');
    for(const g of info.gcs){
      await page.selectOption('#fgc', g);
      linhas.push(await confereResumoTab(page, `GC.${g}`));
    }
    for(const g of info.grupos){
      await entra(page, {perfil: 'gc', gc: g});
      linhas.push(await confereResumoTab(page, `Total ${g}`));
    }
    const sv = await page.evaluate(() => { const g = gcsComDados()[0]; return {gc: g, sv: svsDaEntrada(g)[0]}; });
    await entra(page, {perfil: 'sv', gc: sv.gc, sv: sv.sv});
    linhas.push(await confereResumoTab(page, sv.sv));
    const upd = await page.evaluate(() => (ONLINE || {}).updatedAt);
    assert.deepEqual(erros, []);
    await ctx.close();
    const nomes = linhas[0].itens.map(x => x[0]);
    console.log(`# Resumo, bloco Todos a Bordo com dado real (${largura} px): ${info.mes}, dia útil ${info.dia}${info.fech ? ' (fechamento)' : ''}, online ${upd}`);
    console.log(`# Heineken "—" na Diretoria (BARRACUDA): ${barracuda.join(' ') || 'nenhuma'}`);
    const cab = ['Escopo', 'Colunas', 'Células', '"—"', ...nomes.map(n => `${n}: bloco / card / online`)];
    console.log(`# | ${cab.join(' | ')} |`);
    console.log(`# |${cab.map(() => '---').join('|')}|`);
    for(const l of linhas) console.log(`# | ${[l.onde, l.colunas, l.celulas, l.tracos, ...l.itens.map(x => `${x[1]} / ${x[2]} / ${x[3]}`)].join(' | ')} |`);
  });
});

/* ---------- Todos a Bordo sem meta no escopo, com dado real (PN-68, 24/11/2026) ----------
   Decisão da Karen: o item DISPONÍVEL na rota com meta 0 em todas as rotas do escopo passa a aparecer com o Real,
   como o ICS GC (R-INC-01), porque o total da gerência já conta esse Real (R-COB-10). O item INDISPONÍVEL em todas
   as rotas do escopo (sem linha de meta na fonte: as BARRACUDA sem CD da Heineken) continua escondido com
   "Exclusivo portfólio Full" / "Sem meta".
   (a) recontagem INDEPENDENTE, direto do payload (sem rotasInc, sem agrega, sem navegador): as células que passam a
       aparecer por nível (Diretoria/BAND, gerência, supervisão e rota), quantas têm Real > 0 e quantos clientes
       cobertos elas revelam; em cada uma, o Real do payload = o nº de clientes contados do COBERTOS (com o filtro de
       KS TT, que não alcança nenhum item do incentivo). A Diretoria tem de dar ZERO célula nova.
   (b) na tela: em cada supervisão do painel que ganha uma célula, o card mostra Meta 0 e o Real recontado.
   (c) fecho da R-INC-01: CERVEJAS e CERVEJAS 600ML RETORNAVEL (os dois itens que estão no ICS GC e no Todos a Bordo)
       têm Meta e Real IDÊNTICOS nos dois cards, em todo escopo. */
describe('Todos a Bordo sem meta no escopo, com dado real (PN-68)', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const ITENS = (P.GROUPS || {}).INCENTIVO || [];
  const SEGS_KSTT = new Set(['TRADICIONAL', 'FRIO', 'BAR', 'RESTAURANTE']);   // M.SEGMENTOS_KS_TT, só para a KS TT

  // índice rota -> nó, e as rotas por gerência / supervisão, direto do DATA
  const NO = {}, PORGC = {}, SV = {};
  for(const gc of Object.keys(P.DATA)){
    PORGC[gc] = []; SV[gc] = {};
    for(const sv of Object.keys(P.DATA[gc])){
      SV[gc][sv] = Object.keys(P.DATA[gc][sv]);
      for(const r of SV[gc][sv]){ NO[r] = P.DATA[gc][sv][r]; PORGC[gc].push(r); }
    }
  }
  const VIRT = new Set([...(P.VIRTUAIS_ROTAS || []), ...(P.EVENTUAIS_ROTAS || [])]);
  const EV = new Set(P.EVENTUAIS_ROTAS || []);
  const NEU = new Set(P.NEUTRALIZA_ROTAS || []);
  const bloco = (k, r) => ((NO[r] || {}).indicators || {})[k];
  const disp = (k, r) => { const b = bloco(k, r); return !!b && !b.unavailable; };
  const comMeta = (k, r) => { const b = bloco(k, r); return !!b && !b.unavailable && b.meta > 0; };
  const soma = (campo, k, rotas) => rotas.reduce((a, r) => a + (disp(k, r) ? (bloco(k, r)[campo] || 0) : 0), 0);
  // clientes cobertos do item numa rota, contados do COBERTOS (KS TT: só os 4 segmentos, como payload._filtra_ks_tt)
  const segDo = (r, pv) => { const c = (P.CLIENT_ROSTER[r] || []).find(x => x[0] === pv);
    return c ? String((P.SEGS || [])[c[2]] || '').toUpperCase() : null; };
  function cobertosDoItem(k, r){
    const pvs = ((P.COBERTOS[r] || {})[k] || []);
    if(k !== 'KS TT') return pvs;
    return pvs.filter(pv => { const sg = segDo(r, pv); return sg == null || SEGS_KSTT.has(sg); });
  }
  const realCob = (k, rotas) => rotas.reduce((a, r) => a + (disp(k, r) ? cobertosDoItem(k, r).length : 0), 0);

  /* escopos, como o painel os monta (rotasAtuais): BAND = todas as rotas; gerência = todas as rotas dela; supervisão
     = cada supervisão com TODAS as rotas dela, menos a oculta das EV* (a que só tem rotas de EVENTUAIS_ROTAS, que
     nunca aparece); rota = cada rota que não é virtual nem '-EV'. A coluna "no painel" marca os escopos que o usuário
     chega a abrir (a supervisão precisa de alguma rota normal: svsVisiveis). */
  function escopos(){
    const svs = [];
    for(const gc of Object.keys(SV)) for(const sv of Object.keys(SV[gc])){
      const rs = SV[gc][sv];
      if(rs.every(r => EV.has(r))) continue;
      svs.push({nome: sv, gc, rotas: rs, noPainel: rs.some(r => !VIRT.has(r) && !NEU.has(r))});
    }
    return {
      'Diretoria / BAND': [{nome: 'BAND', rotas: Object.keys(NO), noPainel: true}],
      'Gerência': Object.keys(PORGC).sort().map(gc => ({nome: gc, gc, rotas: PORGC[gc], noPainel: true})),
      'Supervisão': svs.sort((a, b) => a.nome < b.nome ? -1 : 1),
      'Rota': Object.keys(NO).filter(r => !VIRT.has(r)).sort().map(r => ({nome: r, rotas: [r], noPainel: true})),
    };
  }
  // células que passam a aparecer num nível: item disponível em alguma rota e Meta 0 em todas elas
  function novas(lista){
    const out = [];
    for(const e of lista) for(const k of ITENS){
      if(!e.rotas.some(r => disp(k, r))) continue;          // indisponível em todas: segue escondido
      if(e.rotas.some(r => comMeta(k, r))) continue;         // já aparecia
      const rs = e.rotas.filter(r => disp(k, r));
      out.push({...e, k, rotas: rs, meta: soma('meta', k, rs), real: soma('real', k, rs), cob: realCob(k, rs)});
    }
    return out;
  }

  test('(a) recontagem independente do payload: células que passam a aparecer por nível; a Diretoria não muda; Real = clientes do COBERTOS', () => {
    assert.ok(ITENS.length, 'o payload real traz GROUPS.INCENTIVO');
    assert.ok(!ITENS.includes('KS TT'), 'o filtro de KS TT não alcança os itens do incentivo');
    const tabela = [], casos = [];
    for(const [nivel, lista] of Object.entries(escopos())){
      const ns = novas(lista);
      const indisp = lista.reduce((a, e) => a + ITENS.filter(k => !e.rotas.some(r => disp(k, r))).length, 0);
      for(const c of ns){
        assert.equal(c.meta, 0, `${nivel} ${c.nome} ${c.k}: célula nova com Meta ${c.meta} (deveria ser 0)`);
        assert.equal(c.real, c.cob, `${nivel} ${c.nome} ${c.k}: Real ${c.real} x clientes do COBERTOS ${c.cob}`);
        if(c.real > 0) casos.push({nivel, nome: c.nome, k: c.k, real: c.real, rotas: c.rotas.length, noPainel: c.noPainel});
      }
      tabela.push({nivel, celulas: ns.length, comReal: ns.filter(c => c.real > 0).length,
                   clientes: ns.reduce((a, c) => a + c.real, 0), indisp});
    }
    // a melhor invariante da etapa: nada muda na Diretoria
    assert.equal(tabela[0].celulas, 0, 'a Diretoria/BAND ganha células novas (não deveria ganhar nenhuma)');
    console.log(`# Todos a Bordo sem meta no escopo (PN-68), dado real: ${P.MES_LABEL}, dia útil ${P.DIA_ONTEM} de `
      + `${P.TOTAL_DIAS_UTEIS}, dados até ${P.DATA_ONTEM}${P.FECHAMENTO ? ' (fechamento)' : ''}`);
    console.log('# | escopo | células que passam a aparecer | dessas, com Real > 0 | clientes cobertos revelados | indisponíveis (seguem escondidas) |');
    console.log('# |---|---|---|---|---|');
    for(const l of tabela) console.log(`# | ${l.nivel} | ${l.celulas} | ${l.comReal} | ${l.clientes} | ${l.indisp} |`);
    console.log('# | nível | escopo | item | Real | rotas | no painel |');
    console.log('# |---|---|---|---|---|---|');
    for(const c of casos) console.log(`# | ${c.nivel} | ${c.nome} | ${c.k} | ${c.real} | ${c.rotas} | ${c.noPainel ? 'sim' : 'não'} |`);
  });

  test('(b) na tela: em cada supervisão do painel que ganha uma célula, o card mostra Meta 0 e o Real recontado', async () => {
    const casos = novas(escopos()['Supervisão']).filter(c => c.noPainel && c.real > 0);
    const {page, ctx, erros} = await abre(1440);
    const vistos = [];
    for(const c of casos){
      await entra(page, {perfil: 'sv', gc: c.gc, sv: c.nome});
      assert.ok(await vaiAba(page, 'INCENTIVO'), `${c.nome}: sem a aba Todos a Bordo`);
      const card = await page.evaluate(k => {
        const el = document.querySelector(`#lista .ind[data-k="${k}"]`);
        if(!el) return {off: !!document.querySelector(`#lista .ind[data-inc-off="${k}"]`)};
        const cl = el.querySelector('.cl').textContent.replace(/\s+/g, ' ');
        const m = cl.match(/Meta ([\d.]+) Real ([\d.]+)/), num = t => Number(String(t).replace(/\./g, ''));
        return {off: false, meta: num(m[1]), real: num(m[2]), big: el.querySelector('.big').textContent.trim()};
      }, c.k);
      assert.equal(card.off, false, `${c.nome} ${c.k}: o card continua escondido`);
      assert.deepEqual([card.meta, card.real], [0, c.real], `${c.nome} ${c.k}: Meta e Real do card`);
      assert.match(card.big, /—$/, `${c.nome} ${c.k}: % do card com Meta 0`);
      vistos.push(`${c.nome}/${c.k}=${card.real}`);
    }
    assert.deepEqual(erros, []);
    await ctx.close();
    console.log(`# (b) supervisões do painel com célula nova e venda: ${vistos.join(', ') || 'nenhuma neste payload'}`);
  });

  test('(c) R-INC-01: CERVEJAS e CERVEJAS 600ML RETORNAVEL com Meta e Real iguais no card do Todos a Bordo e no do ICS GC, em todo escopo', async () => {
    const ks = ITENS.filter(k => (P.GROUPS.ICS_GC || []).includes(k));
    assert.deepEqual(ks, ['CERVEJAS', 'CERVEJAS 600ML RETORNAVEL'], 'os itens compartilhados com o ICS GC');
    const {page, ctx, erros} = await abre(1440);
    const info = await page.evaluate(() => ({gcs: gcsComDados(), grupos: gruposGc().map(g => g.chave).filter(temDados)}));
    const LE = ks => page.evaluate(ks => Object.fromEntries(ks.map(k => {
      const el = document.querySelector(`#lista .ind[data-k="${k}"]`);
      if(!el) return [k, null];
      const cl = el.querySelector('.cl').textContent.replace(/\s+/g, ' ');
      const m = cl.match(/Meta ([\d.]+) Real ([\d.]+)/), num = t => Number(String(t).replace(/\./g, ''));
      return [k, [num(m[1]), num(m[2])]];
    })), ks);
    const linhas = [];
    const confere = async onde => {
      assert.ok(await vaiAba(page, 'ICS_GC'), `${onde}: sem a aba ICS GC`);
      const ics = await LE(ks);
      assert.ok(await vaiAba(page, 'INCENTIVO'), `${onde}: sem a aba Todos a Bordo`);
      const inc = await LE(ks);
      for(const k of ks) assert.deepEqual(inc[k], ics[k], `${onde} ${k}: Todos a Bordo x ICS GC`);
      linhas.push(`${onde}: ${ks.map(k => `${k} ${ics[k] ? ics[k].join('/') : '—'}`).join(' · ')}`);
    };
    await entra(page, {perfil: 'dir'});
    await confere('BAND');
    for(const g of info.gcs){ await page.selectOption('#fgc', g); await confere(`GC.${g}`); }
    for(const g of info.grupos){ await entra(page, {perfil: 'gc', gc: g}); await confere(`Total ${g}`); }
    const sv = await page.evaluate(() => { const g = gcsComDados()[0]; return {gc: g, sv: svsDaEntrada(g)[0]}; });
    await entra(page, {perfil: 'sv', gc: sv.gc, sv: sv.sv});
    await confere(sv.sv);
    assert.ok(linhas.length >= 1 + info.gcs.length, linhas.length + ' escopos');
    assert.deepEqual(erros, []);
    await ctx.close();
    console.log('# (c) Meta/Real dos dois itens compartilhados (card do Todos a Bordo = card do ICS GC):');
    for(const l of linhas) console.log(`#   ${l}`);
  });
});

/* Antes x depois do bloco Todos a Bordo no Resumo: a main antes da etapa (index.html, CSS e resumo.js) com o mesmo payload */
const REF_PRE_TAB = '9f82f15';
const FRONT_PRE_TAB = (() => {
  try {
    const arq = f => execSync(`git show ${REF_PRE_TAB}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    // o index.html de lá com o botão "Clientes" (Etapa 4 do pacote v3), que o app.js atual liga ao carregar
    const botao = fs.readFileSync(path.join(FRONT, 'index.html'), 'utf-8').match(/\n\s*<button class="abCli"[^\n]*/)[0];
    const com = {'index.html': t => t.replace(/(<h2 id="abTit"><\/h2>)/, `$1${botao}`)};
    return Object.fromEntries(['index.html', 'css/app.css', 'js/resumo.js'].map(f => { const t = (com[f] || (x => x))(arq(f));
      return ['/' + f, () => t]; }));
  } catch(e) { return null; }
})();
describe('Resumo: bloco Todos a Bordo com dado real: antes x depois', {skip: pular || (!FRONT_PRE_TAB && `sem o commit ${REF_PRE_TAB}`)}, () => {
  for(const largura of [1440, 390])
  test(`${largura} px: Diretoria, G1, IT+MO, a 1ª supervisão e a 1ª rota da G2: Resumo sem o bloco, Executiva, cards e cascata iguais aos da main`, async () => {
    const [novo, velho] = [await abre(largura), await abre(largura, undefined, FRONT_PRE_TAB)];
    const linhas = [];
    for(const e of await perfisRotulos(novo.page)){
      for(const {page} of [novo, velho]) await entra(page, e);
      const onde = `${e.perfil}${e.gc ? ' ' + e.gc : ''}${e.sv ? ' ' + e.sv : ''}${e.rota ? ' ' + e.rota : ''}`;
      const comp = [];
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await vaiAba(page, 'EXEC');
        assert.equal(desfazFalta(await execHtml(novo.page)), desfazFalta(await execHtml(velho.page)), `${onde}: Executiva`);
        comp.push('Executiva');
      }
      for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        const [ta, tb] = [await vaiAba(novo.page, ab), await vaiAba(velho.page, ab)];
        assert.equal(ta, tb, `${onde} ${ab}`);
        if(!ta) continue;
        const [a, b] = [await novo.page.evaluate(TELA_ABA), await velho.page.evaluate(TELA_ABA)];
        assert.deepEqual(a, b, `${onde} ${ab}: cabeçalho e cards`);
        const k = await novo.page.evaluate(() => (document.querySelector('#lista .ind[data-k]') || {dataset: {}}).dataset.k);
        if(k){
          for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
          assert.equal(await novo.page.innerHTML('#drw'), await velho.page.innerHTML('#drw'), `${onde} ${ab}: cascata`);
          for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        }
        comp.push(`${ab} (${a.n} cards)`);
      }
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await page.click('#btnResumo');
        assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo (padrão)`);
        for(const {page} of [novo, velho]) await page.click('#rsOverlay [data-rsb="nov"]');
        assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo com Novos Negócios`);
        for(const {page} of [novo, velho]) await page.click('#rsOverlay [data-rsb="nov"]');
        for(const {page} of [novo, velho]) await page.click('#rsVoltar');
        comp.push('Resumo (padrão e com Novos Negócios)');
      }
      linhas.push([onde, comp.join(', ')]);
    }
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois (main ${REF_PRE_TAB} x branch), ${largura} px, mesmo payload real: tudo igual sem o bloco marcado`);
    console.log('# | Perfil | Comparado (igual) |');
    console.log('# |---|---|');
    for(const l of linhas) console.log(`# | ${l.join(' | ')} |`);
  });
});

/* Cascata com Dif (Real + Online), selo de meta batida e cards com Real + online (Etapa 3 do pacote v3; invariantes (a)-(g) em
   cascata_invariantes.js, as mesmas da Parte AG): em cada aba (Volume, ICS GC, Novos Negócios, Todos a Bordo) e cada card, a
   Diretoria (gerências; a 1ª gerência abre direto a lista de clientes), uma gerência pelo filtro da Diretoria (supervisões e as
   rotas da 1ª), o grupo IT+MO no Total e uma supervisão; ordenação por %, Dif e Online (2º clique inverte; volta ao código)
   na Diretoria e na gerência; (h) o texto da coluna "Real + Online" de cada linha = fmt0 do data-ro dela = o recontado aqui do
   payload e do online (Volume: Real da linha + Σ do online das rotas; coberturas: |COBERTOS ∪ online|), nas quatro abas;
   (f) a "Diferença" de cada card da Gerência G1 (= (Real + online) − Meta) = a Dif da linha GC.G1
   da cascata da Diretoria; sem rolagem lateral nem erro em 360, 390, 1000 e 1440 px com a cascata e a lista abertas. Antes x depois contra
   a main antes da etapa (REF_PRE_CASC), com o mesmo payload: Executiva, Resumo e Venda Zero idênticos; cards e cascata
   iguais depois de desfeito só o que a etapa trocou (CASC_INV.desfazCasc: a Diferença do card volta a Real − Meta). Imprime totais e códigos (nada de clientes). */
const REF_PRE_CASC = '515b1e9';
const FRONT_PRE_CASC = (() => {
  try {
    const arq = f => execSync(`git show ${REF_PRE_CASC}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; }
})();
// main de 10/11/2026, antes da coluna "Real + Online" (nesta etapa só a cascata muda: CASC_INV.desfazRo)
const REF_PRE_RO = 'f5f9fcc';
const FRONT_PRE_RO = (() => {
  try {
    const arq = f => execSync(`git show ${REF_PRE_RO}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; }
})();
const ABAS_CASC = ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO'];
const cardsK = page => page.$$eval('#lista .ind[data-k]', els => els.map(e => e.dataset.k));

describe('Cascata com Dif (Real + Online) e cards com Real + online, com dado real (Etapa 3 do pacote v3)', {skip: pular}, () => {
  for(const largura of [1440, 390])
  test(`${largura} px: invariantes (a)-(e) e (g) na Diretoria, uma gerência, IT+MO e uma supervisão; ordenação; (f) card x linha`, async () => {
    const {page, ctx, erros} = await abre(largura);
    const info = await page.evaluate(() => ({gc: gcsComDados().includes('G1') ? 'G1' : gcsComDados()[0], grupo: gruposGc().map(g => g.chave).find(temDados),
      mes: P.MES_LABEL, dia: `${P.DIA_HOJE}/${P.TOTAL_DIAS_UTEIS}`, fech: !!P.FECHAMENTO, upd: (ONLINE || {}).updatedAt}));
    const res = [], listas = [];
    const percorre = async (onde, {desce = 0, ordem = false, lista = false} = {}) => {
      for(const ab of ABAS_CASC){
        if(!await vaiAba(page, ab)) continue;
        for(const k of await cardsK(page)){
          await page.click(`#lista .ind[data-k="${k}"]`);
          res.push(await CASC_INV.confereNivel(page, `${onde} ${ab} ${k}`));
          if(ordem && k !== 'VENDAZERO' && (ab === 'VOLUME' || ab === 'ICS_GC')) await CASC_INV.confereOrdem(page, `${onde} ${k}`);
          for(let n = 0; n < desce && await page.$('#dCorpo .cLin[data-i]'); n++){
            await page.click('#dCorpo .cLin[data-i]');
            if(await page.$('#dCorpo .cLin')) res.push(await CASC_INV.confereNivel(page, `${onde} ${ab} ${k} nível ${n + 1}`));
          }
          if(lista && await page.$('#dCorpo .cLin[data-i]')){
            await page.click('#dCorpo .cLin[data-i]');
            assert.equal(await page.evaluate(() => CASC.pilha[CASC.pilha.length - 1].nivel), 'cli', `${onde} ${k}: GC > Clientes`);
            if(k.startsWith('VOL ')) listas.push(await CASC_INV.confereLista(page, `${onde} ${k} ${await page.textContent('#dTit')}`));
          }
          await page.keyboard.press('Escape');
        }
      }
    };
    await entra(page, {perfil: 'dir'});
    await percorre('BAND', {ordem: true, lista: true});
    // (f) Diretoria: Dif de cada linha GC.<gc> por card
    const difDir = {};
    for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
      if(!await vaiAba(page, ab)) continue;
      for(const k of await cardsK(page)){
        if(k === 'VENDAZERO') continue;
        await page.click(`#lista .ind[data-k="${k}"]`);
        difDir[`${ab}|${k}`] = await page.evaluate(gc => { const l = [...document.querySelectorAll('#dCorpo .cLin')].find(x =>
          ((x.querySelector('.cNomeL b') || x.querySelector('b')).textContent).startsWith(`GC.${gc} ·`));
          return l ? (l.querySelector('.cDif b') || {}).textContent || null : null; }, info.gc);
        await page.keyboard.press('Escape');
      }
    }
    await page.selectOption('#fgc', info.gc);
    await percorre(`GC.${info.gc}`, {desce: 1, ordem: true});
    if(info.grupo){ await entra(page, {perfil: 'gc', gc: info.grupo}); await percorre(`Total ${info.grupo}`); }
    const sv = await page.evaluate(gc => svsDaEntrada(gc)[0], info.gc);
    await entra(page, {perfil: 'sv', gc: info.gc, sv});
    await percorre(sv, {desce: 1});
    // (f) Gerência: linha "Real + online" de cada card = Dif da linha da gerência na cascata da Diretoria
    await entra(page, {perfil: 'gc', gc: info.gc});
    let nF = 0;
    for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
      if(!await vaiAba(page, ab)) continue;
      // a "Diferença" do card (= (Real + online) − Meta desde 29/10/2026; sem online, Real − Meta)
      const ro = await page.$$eval('#lista .ind[data-k]', els => els.map(el => { const d = el.querySelector('.cl .dif');
        return [el.dataset.k, d && d.dataset.ro != null ? d.textContent : null]; }));
      for(const [k, t] of ro){
        const d = difDir[`${ab}|${k}`];
        if(d === undefined) continue;
        assert.equal(t, d == null || d === '—' ? null : `Diferença ${d}`, `(f) ${info.gc} ${ab} ${k}`);
        nF++;
      }
    }
    assert.deepEqual(erros, []);
    await ctx.close();
    console.log(`# Cascata com Real + Online, dado real (${largura} px): ${info.mes}, dia útil ${info.dia}${info.fech ? ' (fechamento)' : ''}, online ${info.upd}`);
    console.log(`# (f) card x linha da cascata da Diretoria: ${nF} cards da Gerência ${info.gc} conferidos`);
    console.log(`# Coluna "Real + Online" (10/11/2026): o texto de cada linha = fmt0(data-ro) = o recontado do payload e do online`);
    console.log('# | Escopo · indicador | Nível | Linhas | Coluna Real + Online | Com selo | Real + online > Real | Meta / Real do card |');
    console.log('# |---|---|---|---|---|---|---|');
    const f = n => n == null ? '—' : (Math.round(n * 10) / 10).toLocaleString('pt-BR');
    for(const r of res) console.log(`# | ${r.onde} | ${r.nivel} | ${r.linhas} | ${r.coluna} | ${r.selos} | ${r.comOnline} | ${r.card ? `${f(r.card.meta)} / ${f(r.card.real)}` : '—'} |`);
    console.log('# | Lista de clientes (GC > Clientes) | Clientes exibidos | Com online |');
    console.log('# |---|---|---|');
    for(const l of listas) console.log(`# | ${l.onde} | ${l.clientes} | ${l.comOnline} |`);
  });

  test('360, 390, 1000 e 1440 px: cascata, cabeçalho/chips e lista de clientes sem rolagem lateral nem texto cortado; sem erro', async () => {
    const corte = () => [...document.querySelectorAll('#drw *')].filter(el => el.clientWidth > 0 && el.getClientRects().length
      && !/auto|scroll/.test(getComputedStyle(el).overflowX) && getComputedStyle(el).textOverflow !== 'ellipsis'
      && el.scrollWidth > el.clientWidth + 1).map(el => `${el.className}: ${el.textContent.trim().slice(0, 30)}`);
    for(const largura of [360, 390, 1000, 1440]){
      for(const tema of ['preta', 'branca']){
        const {page, ctx, erros} = await abre(largura, tema);
        await entra(page, {perfil: 'dir'});
        for(const ab of ABAS_CASC){
          if(!await vaiAba(page, ab)) continue;
          for(const k of await cardsK(page)){
            await page.click(`#lista .ind[data-k="${k}"]`);
            assert.deepEqual(await page.evaluate(corte), [], `${largura} ${tema} ${k}: gerências`);
            const pc = await page.evaluate(() => ({cab: !!(document.querySelector('#dCorpo .cOrd') || {}).offsetParent,
              chips: !!(document.querySelector('#dCorpo .cOrdCh') || {}).offsetParent}));
            if(k !== 'VENDAZERO') assert.deepEqual(pc, {cab: largura >= 1000, chips: largura < 1000}, `${largura} ${k}`);
            await page.click('#dCorpo .cLin[data-i]');
            assert.deepEqual(await page.evaluate(corte), [], `${largura} ${tema} ${k}: lista`);
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${largura} ${k}`);
            await page.keyboard.press('Escape');
          }
        }
        assert.deepEqual(erros, [], `${largura} ${tema}`);
        await ctx.close();
      }
    }
  });

  test('antes x depois (main antes da etapa, mesmo payload real): Executiva, Resumo e Venda Zero idênticos; cards e cascata iguais fora o que a etapa trocou',
       {skip: !FRONT_PRE_CASC && `sem o commit ${REF_PRE_CASC}`}, async () => {
    const [novo, velho] = [await abre(1440), await abre(1440, undefined, FRONT_PRE_CASC)];
    const linhas = [];
    for(const e of await perfisRotulos(novo.page)){
      for(const {page} of [novo, velho]) await entra(page, e);
      const onde = `${e.perfil}${e.gc ? ' ' + e.gc : ''}${e.sv ? ' ' + e.sv : ''}${e.rota ? ' ' + e.rota : ''}`;
      const comp = [];
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await vaiAba(page, 'EXEC');
        assert.equal(desfazFalta(await execHtml(novo.page)), desfazFalta(await execHtml(velho.page)), `${onde}: Executiva`);
        comp.push('Executiva');
      }
      let telas = 0, vz = 0;
      for(const ab of ABAS_CASC){
        const [ta, tb] = [await vaiAba(novo.page, ab), await vaiAba(velho.page, ab)];
        assert.equal(ta, tb, `${onde} ${ab}`);
        if(!ta) continue;
        const [a, b] = [await novo.page.evaluate(TELA_ABA), await velho.page.evaluate(TELA_ABA)];
        assert.deepEqual(CASC_INV.desfazCasc(a), b, `${onde} ${ab}: cabeçalho e cards (com a Diferença de antes)`);
        for(const k of await cardsK(novo.page)){
          for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
          for(let nivel = 0; nivel < 5; nivel++){
            const [hn, hv] = [await novo.page.innerHTML('#drw'), await velho.page.innerHTML('#drw')];
            if(k === 'VENDAZERO'){ assert.equal(hn, hv, `${onde} Venda Zero nível ${nivel}`); vz++; }
            else assert.equal(CASC_INV.desfazCasc(hn), hv, `${onde} ${ab} ${k}: cascata nível ${nivel}`);
            telas++;
            if(e.perfil === 'dir' || !(await novo.page.$('#dCorpo .cLin[data-i]'))) break;
            for(const {page} of [novo, velho]) await page.click('#dCorpo .cLin[data-i]');
          }
          for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        }
        comp.push(`${ab} (${a.n} cards)`);
      }
      comp.push(`${telas} telas de cascata (${vz} da Venda Zero, HTML idêntico)`);
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await page.click('#btnResumo');
        assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo`);
        for(const {page} of [novo, velho]) await page.click('#rsVoltar');
        comp.push('Resumo');
      }
      linhas.push([onde, comp.join(', ')]);
    }
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois (main ${REF_PRE_CASC} x branch), mesmo payload real: Executiva, Resumo e Venda Zero idênticos; cards e cascata iguais fora a etapa`);
    console.log('# | Perfil | Comparado (igual) |');
    console.log('# |---|---|');
    for(const l of linhas) console.log(`# | ${l.join(' | ')} |`);
  });

  /* Coluna "Real + Online" (10/11/2026): antes x depois contra a main de antes dela, com o mesmo payload real. Só a cascata
     muda (CASC_INV.desfazRo: a célula .cRo, a coluna do cabeçalho e o rótulo do botão de ordenar por diferença); Executiva,
     cabeçalho das abas, cards, Venda Zero, gavetas e Resumo idênticos byte a byte, sem nenhum desfaz. */
  test('antes x depois da coluna "Real + Online" (mesmo payload real): só a cascata muda',
       {skip: !FRONT_PRE_RO && `sem o commit ${REF_PRE_RO}`}, async () => {
    const [novo, velho] = [await abre(1440), await abre(1440, undefined, FRONT_PRE_RO)];
    const linhas = [];
    for(const e of await perfisRotulos(novo.page)){
      for(const {page} of [novo, velho]) await entra(page, e);
      const onde = `${e.perfil}${e.gc ? ' ' + e.gc : ''}${e.sv ? ' ' + e.sv : ''}${e.rota ? ' ' + e.rota : ''}`;
      const comp = [];
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await vaiAba(page, 'EXEC');
        // (desde 10/11/2026 o medidor com Real + Online: desfazMed só nele)
        assert.equal(desfazMed(await execHtml(novo.page)), desfazMed(await execHtml(velho.page)), `${onde}: Executiva`);
        comp.push('Executiva (byte a byte fora do medidor)');
      }
      let telas = 0, vz = 0;
      for(const ab of ABAS_CASC){
        if(!await vaiAba(novo.page, ab) || !await vaiAba(velho.page, ab)) continue;
        assert.equal(await novo.page.innerHTML('#abaTopo'), await velho.page.innerHTML('#abaTopo'), `${onde} ${ab}: cabeçalho`);
        assert.equal(await novo.page.innerHTML('#lista'), await velho.page.innerHTML('#lista'), `${onde} ${ab}: cards`);
        for(const k of await cardsK(novo.page)){
          for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
          for(let nivel = 0; nivel < 5; nivel++){
            const [hn, hv] = [await novo.page.innerHTML('#drw'), await velho.page.innerHTML('#drw')];
            if(k === 'VENDAZERO'){ assert.equal(hn, hv, `${onde} Venda Zero nível ${nivel}`); vz++; }
            else assert.equal(CASC_INV.desfazRo(hn), hv, `${onde} ${ab} ${k}: cascata nível ${nivel}`);
            telas++;
            if(e.perfil === 'dir' || !(await novo.page.$('#dCorpo .cLin[data-i]'))) break;
            for(const {page} of [novo, velho]) await page.click('#dCorpo .cLin[data-i]');
          }
          for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        }
        comp.push(`${ab} (cabeçalho e cards idênticos)`);
      }
      comp.push(`${telas} telas de cascata (${vz} da Venda Zero, idênticas)`);
      for(const sel of ['cBase', 'cSem', 'btnClientes']){
        if(!(await novo.page.$(`#${sel}`))) continue;
        for(const {page} of [novo, velho]) await page.evaluate(id => document.getElementById(id).click(), sel);
        assert.equal(await novo.page.innerHTML('#drw'), await velho.page.innerHTML('#drw'), `${onde} #${sel}: gaveta`);
        for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        comp.push(`gaveta #${sel}`);
      }
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await page.click('#btnResumo');
        assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo`);
        for(const {page} of [novo, velho]) await page.click('#rsVoltar');
        comp.push('Resumo');
      }
      linhas.push([onde, comp.join(', ')]);
    }
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois (main ${REF_PRE_RO} x branch), mesmo payload real: só a cascata muda (desfazRo)`);
    console.log('# | Perfil | Comparado (igual) |');
    console.log('# |---|---|');
    for(const l of linhas) console.log(`# | ${l.join(' | ')} |`);
  });
});

/* Botão "Clientes" por agrupador, com busca (Etapa 4 do pacote v3; invariantes (a)-(d) em clientes_invariantes.js, as
   mesmas da Parte AH): a Diretoria, uma gerência (a 1ª com dados), uma supervisão e uma rota dela, nas 4 abas e em cada
   agrupador: lista do botão = cascata (na Diretoria, a união das listas por gerência na ordem da lista, sem as rotas sem o
   agrupador), só rotas com o agrupador (no Todos a Bordo, com meta), busca por PV e por parte do nome = a lista filtrada.
   Config servido sem limite nas listas (semLimite). Imprime uma tabela só de contagens (nada de nomes nem PVs). */
const CLI_INV = require('./clientes_invariantes.js');
const REF_PRE_CLI = '9364d62';      // main antes da etapa (PR #44 mesclado)
const FRONT_PRE_CLI = (() => {
  try {
    const arq = f => execSync(`git show ${REF_PRE_CLI}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; }
})();
describe('Botão "Clientes" por agrupador com dado real', {skip: pular}, () => {
  test('Diretoria, uma gerência, uma supervisão e uma rota: lista do botão = cascata, só rotas com o agrupador, busca', async () => {
    const cfg = fs.readFileSync(path.join(FRONT, 'js', 'config.js'), 'utf-8');
    const {page, ctx, erros} = await abre(1440, undefined, {'/js/config.js': () => CLI_INV.semLimite(cfg)});
    const e = await page.evaluate(() => { const g = gcsComDados()[0], sv = svsDaEntrada(g)[0];
      return {g, sv, rota: rotasNormais(g, sv)[0],
              // PV em mais de uma rota do roster (sem virtuais): a busca por PV pode dar mais de uma linha
              pvMulti: (() => { const m = new Map(); for(const [r, cs] of Object.entries(CLIENT_ROSTER)) if(!ehVirtual(r))
                cs.forEach(c => m.set(c[0], (m.get(c[0]) || 0) + 1)); return [...m.values()].filter(n => n > 1).length; })()}; });
    const linhas = [];
    for(const [nome, ent] of [['BAND', {perfil: 'dir'}], [`GC.${e.g}`, {perfil: 'gc', gc: e.g}],
                              [e.sv, {perfil: 'sv', gc: e.g, sv: e.sv}], [`rota ${e.rota}`, {perfil: 'rota', gc: e.g, rota: e.rota}]]){
      await entra(page, ent);
      for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        const ok = await page.evaluate(ab => { const t = document.querySelector(`.tab[data-g="${ab}"]`);
          if(!t || t.hidden) return false; t.click(); return true; }, ab);
        if(!ok) continue;
        const r = await CLI_INV.confereAba(page, `${nome} ${ab}`);
        for(const [k, x] of Object.entries(r.porK)){
          const pv = x.buscas.filter(b => b.tipo === 'pv');
          linhas.push({escopo: nome, aba: ab, k, clientes: x.n, rotas: x.rotas, foraDir: x.foraDir,
                       pv1: pv.length ? pv.map(b => b.n).join('/') : '-', nome: x.buscas.filter(b => b.tipo === 'nome').map(b => b.n).join('/')});
          // a busca por PV acha a linha dele: 1 (mais só se o PV casar com outro PV/nome, o "contém")
          for(const b of pv) assert.ok(b.n >= 1, `${nome} ${ab} ${k}: busca por PV`);
        }
      }
    }
    // nome sem acento acha o nome com acento: o 1º nome com acento da lista do Volume da Diretoria
    await entra(page, {perfil: 'dir'});
    await page.evaluate(() => document.querySelector('.tab[data-g="ICS_GC"]').click());
    const acento = await page.evaluate(() => {
      abreClientes(); document.querySelector('#dLista .dchip[data-d="Todos"]').click();
      const nms = [...document.querySelectorAll('#dLista > .item .nm')].map(n => n.firstChild.textContent.replace(/ $/, ''));
      const com = nms.find(n => /[À-ÿ]/.test(n));
      if(!com){ fecha(); return null; }
      const q = semAcento(com).slice(0, 12), i = document.getElementById('cliQ');
      i.value = q; i.dispatchEvent(new Event('input'));
      const achou = [...document.querySelectorAll('#dLista > .item .nm')].some(n => n.firstChild.textContent.replace(/ $/, '') === com);
      fecha(); return {achou, q: q.length};
    });
    if(acento) assert.ok(acento.achou, 'busca sem acento acha o nome com acento');
    console.log(`\nBotão "Clientes" com dado real (PVs em mais de uma rota do roster: ${e.pvMulti}; nome com acento achado sem acento: ${acento ? acento.achou : 'sem nome com acento'})`);
    console.log('| escopo | aba | agrupador | clientes | rotas | fora (Diretoria) | busca PV | busca nome |\n|---|---|---|---:|---:|---:|---|---|');
    for(const l of linhas) console.log(`| ${l.escopo} | ${l.aba} | ${l.k} | ${l.clientes} | ${l.rotas} | ${l.foraDir} | ${l.pv1} | ${l.nome} |`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test('antes x depois (main antes da etapa, mesmo payload real): Executiva, cabeçalho sem o botão, cards, cascata, Base, Sem compra e Resumo idênticos',
       {skip: !FRONT_PRE_CLI && `sem o commit ${REF_PRE_CLI}`}, async () => {
    const [novo, velho] = [await abre(1440), await abre(1440, undefined, FRONT_PRE_CLI)];
    const linhas = [];
    for(const e of await perfisRotulos(novo.page)){
      for(const {page} of [novo, velho]) await entra(page, e);
      const onde = `${e.perfil}${e.gc ? ' ' + e.gc : ''}${e.sv ? ' ' + e.sv : ''}${e.rota ? ' ' + e.rota : ''}`;
      const comp = [];
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await vaiAba(page, 'EXEC');
        assert.equal(desfazFalta(await execHtml(novo.page)), desfazFalta(await execHtml(velho.page)), `${onde}: Executiva`);
        comp.push('Executiva');
      }
      let telas = 0;
      for(const ab of ABAS_CASC){
        const [ta, tb] = [await vaiAba(novo.page, ab), await vaiAba(velho.page, ab)];
        assert.equal(ta, tb, `${onde} ${ab}`);
        if(!ta) continue;
        const [a, b] = [await novo.page.evaluate(TELA_ABA), await velho.page.evaluate(TELA_ABA)];
        assert.deepEqual(a, b, `${onde} ${ab}: cabeçalho (sem o botão) e cards`);
        for(const k of await cardsK(novo.page)){
          for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
          // todos os níveis pelo 1º caminho, até a lista de clientes (dia "Todos" também)
          for(let nivel = 0; nivel < 5; nivel++){
            // a coluna "Real + Online" (10/11/2026) sai antes da comparação; o resto da gaveta é byte a byte
            assert.equal(CASC_INV.desfazRo(await novo.page.innerHTML('#drw')), await velho.page.innerHTML('#drw'), `${onde} ${ab} ${k}: cascata nível ${nivel}`);
            telas++;
            if(await novo.page.$('#dLista .dchip[data-d="Todos"]:not(.on)')){
              for(const {page} of [novo, velho]) await page.click('#dLista .dchip[data-d="Todos"]');
              assert.equal(CASC_INV.desfazRo(await novo.page.innerHTML('#drw')), await velho.page.innerHTML('#drw'), `${onde} ${ab} ${k}: lista no Todos`);
              telas++;
            }
            if(!(await novo.page.$('#dCorpo .cLin[data-i]'))) break;
            for(const {page} of [novo, velho]) await page.click('#dCorpo .cLin[data-i]');
          }
          for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        }
        comp.push(`${ab} (${a.n} cards)`);
      }
      comp.push(`${telas} telas de cascata`);
      for(const id of ['cBase', 'cSem']){
        const gav = async p => { await p.evaluate(id => document.getElementById(id).click(), id); const h = await p.innerHTML('#drw'); await p.keyboard.press('Escape'); return h; };
        assert.equal(await gav(novo.page), await gav(velho.page), `${onde}: gaveta ${id}`);
      }
      comp.push('Base e Sem compra');
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await page.click('#btnResumo');
        assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo`);
        for(const {page} of [novo, velho]) await page.click('#rsVoltar');
        comp.push('Resumo');
      }
      linhas.push([onde, comp.join(', ')]);
    }
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois (main ${REF_PRE_CLI} x branch), mesmo payload real`);
    console.log('# | Perfil | Comparado (igual) |');
    console.log('# |---|---|');
    for(const l of linhas) console.log(`# | ${l.join(' | ')} |`);
  });

  test('360, 390, 1000 e 1440 px: sem rolagem lateral nas 4 abas e na gaveta, console sem erro', async () => {
    for(const largura of [360, 390, 1000, 1440]){
      const {page, ctx, erros} = await abre(largura);
      for(const ent of [{perfil: 'dir'}, {perfil: 'gc', gc: await page.evaluate(() => gcsComDados()[0])}]){
        await entra(page, ent);
        for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
          const ok = await page.evaluate(ab => { const t = document.querySelector(`.tab[data-g="${ab}"]`);
            if(!t || t.hidden) return false; t.click(); return true; }, ab);
          if(!ok) continue;
          const lat = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
          assert.ok(await lat(), `${largura} ${ent.perfil} ${ab}: aba`);
          await page.click('#btnClientes');
          assert.ok(await lat(), `${largura} ${ent.perfil} ${ab}: gaveta`);
          assert.ok(await page.evaluate(() => { const d = document.getElementById('dCorpo'); return d.scrollWidth <= d.clientWidth + 1; }),
            `${largura} ${ent.perfil} ${ab}: corpo da gaveta`);
          await page.keyboard.press('Escape');
        }
      }
      assert.deepEqual(erros, [], `${largura}: console`);
      await ctx.close();
    }
  });
});

/* "Abrir por" da Executiva com dado real (Etapa 5 do pacote v3; invariantes (b)-(f) em dimensoes_invariantes.js, as mesmas da
   Parte AI): a Diretoria, cada gerência com dados (filtro da Diretoria), cada grupo no Total e uma supervisão, em 1440 e 390 px;
   (a) o modo padrão idêntico à main antes da etapa (REF_PRE_ABRIR), com o mesmo payload: Executiva (com a Evolução aberta), gaveta
   da categoria e as 4 abas iguais (HTML), também depois de passar pelos modos; e 360/390/1000/1440 px sem rolagem lateral nem
   erro no console, em cada modo, na gaveta e na ficha da busca. Imprime o % da meta oficial que a Meta NEG somada cobre, por
   categoria e escopo (só totais e códigos de gerência; nada de clientes). */
const DIMI = require('./dimensoes_invariantes.js');
const REF_PRE_ABRIR = '0f6fbfe';
const FRONT_PRE_ABRIR = (() => {
  try {
    const arq = f => execSync(`git show ${REF_PRE_ABRIR}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; }
})();

describe('"Abrir por" e busca da Executiva com dado real', {skip: pular}, () => {
  for(const largura of [1440, 390])
  test(`${largura} px: Diretoria, cada gerência, cada grupo no Total e uma supervisão: invariantes (b) a (f)`, async () => {
    const {page, ctx, erros} = await abre(largura);
    const info = await page.evaluate(() => ({gcs: gcsComDados(), grupos: gruposGc().map(g => g.chave).filter(temDados),
      mes: P.MES_LABEL, dia: `${P.DIA_HOJE}/${P.TOTAL_DIAS_UTEIS}`, fech: !!P.FECHAMENTO}));
    const linhas = [];
    await entra(page, {perfil: 'dir'});
    linhas.push(await DIMI.confereDimensoes(page, 'BAND'));
    for(const g of info.gcs){
      await page.selectOption('#fgc', g);
      linhas.push(await DIMI.confereDimensoes(page, `GC.${g}`, {gaveta: largura === 1440}));
    }
    for(const g of info.grupos){
      await entra(page, {perfil: 'gc', gc: g});
      linhas.push(await DIMI.confereDimensoes(page, `Total ${g}`));
    }
    const sv = await page.evaluate(() => { const g = gcsComDados()[0]; return {gc: g, sv: svsDaEntrada(g)[0]}; });
    await entra(page, {perfil: 'sv', gc: sv.gc, sv: sv.sv});
    linhas.push(await DIMI.confereDimensoes(page, sv.sv));
    assert.deepEqual(erros, []);
    await ctx.close();
    console.log(`# "Abrir por" com dado real (${largura} px): ${info.mes}, dia útil ${info.dia}${info.fech ? ' (fechamento)' : ''}`);
    console.log('# Cada célula: % da meta oficial coberto pela Meta NEG somada dos clientes · canais / clientes / Key Accounts exibidos');
    console.log(`# | Escopo | ${KS_VOL.map(k => CURTO_VOL[k]).join(' | ')} |`);
    console.log(`# |---|${KS_VOL.map(() => '---').join('|')}|`);
    for(const l of linhas) console.log(`# | ${l.onde} | ${KS_VOL.map(k => { const c = l.cats[k];
      return c ? `${c.pctOf}% · ${c.canal}/${c.cli}/${c.ka}` : '—'; }).join(' | ')} |`);
  });

  test('(a) modo padrão idêntico à main antes da etapa (mesmo payload): Executiva com a Evolução aberta, gaveta da categoria e as 4 abas', {skip: !FRONT_PRE_ABRIR && `sem o commit ${REF_PRE_ABRIR}`}, async () => {
    for(const largura of [1440, 390]){
      const [novo, velho] = [await abre(largura), await abre(largura, undefined, FRONT_PRE_ABRIR)];
      const sv = await novo.page.evaluate(() => { const g = gcsComDados()[0]; return {gc: g, sv: svsDaEntrada(g)[0]}; });
      const escopos = [{perfil: 'dir'}, ...(await novo.page.evaluate(() => gcsComDados())).slice(0, 4).map(g => ({perfil: 'dir', dgc: g})),
        {perfil: 'gc', gc: 'IT+MO'}, {perfil: 'sv', gc: sv.gc, sv: sv.sv}];
      for(const e of escopos){
        for(const {page} of [novo, velho]){ await entra(page, e); if(e.dgc) await page.selectOption('#fgc', e.dgc); }
        const onde = `${largura} ${JSON.stringify(e)}`;
        const exec = async p => { await p.evaluate(() => document.querySelectorAll('#exEvLinhas .evLin.cat').forEach(el => el.click()));
          const h = await execHtml(p); await p.evaluate(() => document.querySelectorAll('#exEvLinhas .evLin.cat').forEach(el => el.click())); return h; };
        assert.equal(desfazFalta(await exec(novo.page)), desfazFalta(await exec(velho.page)), `${onde}: Executiva`);
        for(const ab of ['canal', 'cli', 'ka', 'nivel']) await DIMI.clicaAbrir(novo.page, ab);
        assert.equal(desfazFalta(await exec(novo.page)), desfazFalta(await exec(velho.page)), `${onde}: Executiva depois dos modos`);
        const k = await novo.page.$eval('#exGauges .gCard[role="button"]', g => g.dataset.k);
        // a gaveta virou tabela na Etapa 6 do pacote v3 (de propósito): os números de cada unidade (cartão de lá, linha daqui), o
        // título e o subtítulo (sem a ordem) iguais
        const gav = async p => { await p.click(`#exGauges .gCard[data-k="${k}"]`);
          const h = await p.evaluate(() => ({tit: dTit.textContent, sub: dSub.textContent.replace(/ · ordenado por .*$/, ''),
            un: [...document.querySelectorAll('#dCorpo .cuCard, #dCorpo .ctLin')].map(c => ['u', 'st', 'meta', 'real', 'tend', 'pct', 'pctTend'].map(x => c.dataset[x]))}));
          await p.keyboard.press('Escape'); return h; };
        assert.deepEqual(await gav(novo.page), await gav(velho.page), `${onde}: gaveta da categoria (números)`);
        for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
          for(const {page} of [novo, velho]) await page.evaluate(ab => document.querySelector(`.tab[data-g="${ab}"]`).click(), ab);
          const tela = p => p.evaluate(() => ({topo: document.getElementById('abaTopo').outerHTML, lista: document.getElementById('lista').innerHTML}));
          assert.deepEqual(await tela(novo.page), await tela(velho.page), `${onde} ${ab}: cabeçalho e cards`);
        }
        for(const {page} of [novo, velho]) await page.evaluate(() => document.querySelector('.tab[data-g="EXEC"]').click());
      }
      assert.deepEqual([novo.erros, velho.erros], [[], []]);
      await novo.ctx.close(); await velho.ctx.close();
    }
  });

  for(const largura of [360, 390, 1000, 1440])
  test(`${largura} px: cada modo, a gaveta e a ficha da busca sem rolagem lateral, sem erro no console`, async () => {
    const {page, ctx, erros} = await abre(largura);
    for(const e of [{perfil: 'dir'}, {perfil: 'gc', gc: 'G1'}]){
      await entra(page, e);
      for(const ab of ['nivel', 'canal', ...(e.perfil === 'dir' ? ['marca'] : []), 'cli', 'ka']){
        await DIMI.clicaAbrir(page, ab);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${largura} ${e.perfil} ${ab}`);
        if(ab !== 'nivel'){
          await page.click('#exGauges .gCard[role="button"]');
          await page.waitForTimeout(260);
          assert.ok(await page.evaluate(() => document.getElementById('dCorpo').scrollWidth <= document.getElementById('dCorpo').clientWidth + 1), `${largura} ${ab}: gaveta`);
          await page.keyboard.press('Escape');
        }
      }
      // ficha: a 1ª sugestão de uma Key Account e a de um cliente (sem imprimir nomes)
      for(const q of ['a', '1']){
        if(largura < 1000 && !(await page.evaluate(() => document.getElementById('abaTopo').classList.contains('buscaAberta')))) await page.click('#exLupa');
        await page.fill('#exQ', q);
        const n = await page.$$eval('#exSug .sugItem', els => els.length);
        assert.ok(n > 0 && n <= 12, `${largura} ${e.perfil}: sugestões ${n}`);
        await page.click('#exSug .sugItem');
        await page.waitForTimeout(260);
        assert.ok(await page.evaluate(() => document.getElementById('drw').classList.contains('on') && document.querySelectorAll('#dCorpo .cuCard').length === GROUPS.VOLUME.length &&
          !document.querySelector('#dCorpo .cuB2')), `${largura} ${e.perfil}: ficha`);
        assert.ok(await page.evaluate(() => document.getElementById('dCorpo').scrollWidth <= document.getElementById('dCorpo').clientWidth + 1 &&
          document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${largura} ${e.perfil}: ficha sem rolagem lateral`);
        await page.keyboard.press('Escape');
      }
    }
    assert.deepEqual(erros, []);
    await ctx.close();
  });
});

/* Tabela da categoria e escopo do nível acima na Executiva com dado real (Etapa 6 do pacote v3): as invariantes da tabela
   (categoria_invariantes.js, (a)-(g), também no escopo de cima: Gerência em BAND e Supervisão em GC); (e) Gerência em BAND =
   Diretoria "Todas" (#exec com o mesmo HTML: KPIs, quadros, medidores e blocos) e Supervisão em GC = Gerência da mesma gerência,
   para cada gerência com dados e a 1ª supervisão de cada uma; as 4 abas de indicadores continuam no acesso com o nível de cima
   marcado; e o antes x depois contra a main antes da etapa (REF_PRE_ESC), com o mesmo payload: Executiva no escopo do acesso,
   cabeçalho e cards das 4 abas, cascata e Resumo iguais (só a gaveta da categoria muda). Imprime só totais e códigos. */
const REF_PRE_ESC = '7e88b8a';
const FRONT_PRE_ESC = (() => {
  try {
    const arq = f => execSync(`git show ${REF_PRE_ESC}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; }
})();
const clicaEsc = (page, i) => page.evaluate(i => document.querySelector(`#exEsc .fchip[data-esc="${i}"]`).click(), i);
// cabeçalho e cards de uma aba com os atributos em ordem (a ordem do DOM depende do histórico de hidden/data-*)
const TELA_CANON = () => { const canon = n => n.nodeType === 3 ? n.data : n.nodeType !== 1 ? '' :
  `<${n.localName}${[...n.attributes].map(a => ` ${a.name}="${a.value}"`).sort().join('')}>${[...n.childNodes].map(canon).join('')}</${n.localName}>`;
  return {topo: canon(document.getElementById('abaTopo')), lista: canon(document.getElementById('lista'))}; };

describe('Tabela da categoria e escopo do nível acima com dado real', {skip: pular}, () => {
  for(const largura of [1440, 390])
  test(`${largura} px: Gerência em BAND = Diretoria "Todas" e Supervisão em GC = Gerência (cada gerência); invariantes da tabela no escopo de cima; abas no acesso`, async () => {
    const {page, ctx, erros} = await abre(largura);
    const info = await page.evaluate(() => ({gcs: gcsComDados(), grupos: gruposGc().filter(g => temDados(g.chave)).map(g => g.chave)}));
    await entra(page, {perfil: 'dir'});
    const dir = await execHtml(page);
    const linhas = [], resumo = [];
    // Gerência (cada opção da entrada: gerência ou grupo) em BAND
    const opcoes = [...info.gcs.filter(g => !info.grupos.some(x => x.split('+').includes(g))), ...info.grupos];
    for(const gc of opcoes){
      await entra(page, {perfil: 'gc', gc});
      const bts = await page.$$eval('#exEsc .fchip', bs => bs.map(b => b.textContent));
      assert.deepEqual(bts, [gc.split('+').map(g => 'GC.' + g).join(' + '), 'BAND'], `${gc}: botões`);
      const antes = {exec: await execHtml(page), vol: (await vaiAba(page, 'VOLUME')) && await page.evaluate(TELA_CANON)};
      await vaiAba(page, 'EXEC');
      await clicaEsc(page, 1);
      assert.equal(await execHtml(page), dir, `${gc} em BAND = Diretoria "Todas"`);
      if(gc === opcoes[0]) linhas.push(await CAT.confereCategoria(page, `GC.${gc} em BAND`, {ordena: largura === 1440}));
      await vaiAba(page, 'VOLUME');
      assert.deepEqual(await page.evaluate(TELA_CANON), antes.vol, `${gc}: Volume continua no acesso com BAND marcado`);
      await vaiAba(page, 'EXEC');
      await clicaEsc(page, 0);
      await page.evaluate(() => { catExec = ''; render(); });
      assert.equal(await execHtml(page), antes.exec, `${gc}: de volta ao acesso`);
      resumo.push(`${gc} → BAND`);
    }
    // Supervisão (a 1ª de cada gerência com dados) em GC = Gerência da gerência dela
    for(const g of info.gcs){
      const sv = await page.evaluate(g => svsDaEntrada(g)[0], g);
      if(!sv) continue;
      const grupo = info.grupos.find(x => x.split('+').includes(g));
      await entra(page, {perfil: 'gc', gc: grupo || g});
      if(grupo) await page.selectOption('#fgc', g);
      const gcHtml = await execHtml(page);
      await entra(page, {perfil: 'sv', gc: grupo || g, sv});
      assert.deepEqual(await page.$$eval('#exEsc .fchip', bs => bs.map(b => b.textContent)), [sv, 'GC.' + g], `${sv}: botões`);
      const antes = (await vaiAba(page, 'VOLUME')) && await page.evaluate(TELA_CANON);
      await vaiAba(page, 'EXEC');
      await clicaEsc(page, 1);
      assert.equal(await execHtml(page), gcHtml, `${sv} em GC = Gerência ${g}`);
      if(g === info.gcs[0]) linhas.push(await CAT.confereCategoria(page, `${sv} em GC.${g}`, {ordena: largura === 1440}));
      await vaiAba(page, 'VOLUME');
      assert.deepEqual(await page.evaluate(TELA_CANON), antes, `${sv}: Volume continua na supervisão`);
      await vaiAba(page, 'EXEC');
      resumo.push(`${sv} → GC.${g}`);
    }
    assert.deepEqual(erros, []);
    await ctx.close();
    const cel = c => c === 'sem meta' ? 'sem meta' : `${c.n} (${c.bat}/${c.am}/${c.abx}) selo ${c.selo} · ${c.pct}%` + (c.tend == null ? '' : ` / ${c.tend}%`) +
      ` · online ${c.onl == null ? '—' : c.onl.toLocaleString('pt-BR')}`;
    console.log(`# Escopo do nível acima (${largura} px): ${resumo.length} conferidos (${resumo.join('; ')})`);
    console.log('# Tabela no escopo de cima — cada célula: linhas (verde/âmbar/vermelho) · selos · % real / % tendência do total · online do total');
    console.log(`# | Escopo | ${KS_VOL.map(k => CURTO_VOL[k]).join(' | ')} |`);
    console.log(`# |---|${KS_VOL.map(() => '---').join('|')}|`);
    for(const l of linhas) console.log(`# | ${l.onde} | ${KS_VOL.map(k => cel(l.cats[k])).join(' | ')} |`);
  });

  for(const largura of [360, 390, 1000, 1440])
  test(`${largura} px, fundos preto e branco: botão de escopo e a tabela em BAND/GC sem rolagem lateral nem texto cortado, sem erro no console`, async () => {
    for(const tema of ['preta', 'branca']){
      const {page, ctx, erros} = await abre(largura, tema);
      const sv = await page.evaluate(() => svsDaEntrada('G2')[0]);
      for(const e of [{perfil: 'gc', gc: 'G1'}, {perfil: 'gc', gc: 'IT+MO'}, {perfil: 'sv', gc: 'G2', sv}]){
        await entra(page, e);
        for(const i of [0, 1]){
          await clicaEsc(page, i);
          const onde = `${largura} ${tema} ${JSON.stringify(e)} ${i ? 'acima' : 'acesso'}`;
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${onde}: rolagem lateral`);
          for(const k of KS_VOL){
            if(await page.$eval(`#exGauges .gCard[data-k="${k}"]`, g => g.classList.contains('off'))) continue;
            await page.click(`#exGauges .gCard[data-k="${k}"]`);
            await page.waitForTimeout(200);
            assert.deepEqual(await page.evaluate(CAT.CORTES_CAT), [], `${onde} ${k}: texto cortado`);
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${onde} ${k}: rolagem lateral`);
            await page.keyboard.press('Escape');
          }
        }
      }
      assert.deepEqual(erros, [], `${largura} ${tema}`);
      await ctx.close();
    }
  });

  test('antes x depois (main antes da etapa, mesmo payload real): Executiva no escopo do acesso, cabeçalho e cards das 4 abas, cascata e Resumo iguais', {skip: !FRONT_PRE_ESC && `sem o commit ${REF_PRE_ESC}`}, async () => {
    const [novo, velho] = [await abre(1440), await abre(1440, undefined, FRONT_PRE_ESC)];
    const comp = [];
    for(const e of await perfisRotulos(novo.page)){
      for(const {page} of [novo, velho]) await entra(page, e);
      const onde = `${e.perfil}${e.gc ? ' ' + e.gc : ''}${e.sv ? ' ' + e.sv : ''}${e.rota ? ' ' + e.rota : ''}`;
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await vaiAba(page, 'EXEC');
        assert.equal(desfazFalta(await execHtml(novo.page)), desfazFalta(await execHtml(velho.page)), `${onde}: Executiva`);
        // o cabeçalho fixo: o de antes mais o botão de escopo (Gerência e Supervisão)
        const cab = p => p.evaluate(() => { const c = document.querySelector('#abaTopo .abCab').cloneNode(true);
          c.querySelectorAll('#exEsc, .exTraco').forEach(x => x.remove()); return c.innerHTML; });
        assert.equal(await cab(novo.page), await cab(velho.page), `${onde}: cabeçalho fixo (sem o botão de escopo)`);
      }
      for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        const [ta, tb] = [await vaiAba(novo.page, ab), await vaiAba(velho.page, ab)];
        assert.equal(ta, tb, `${onde} ${ab}`);
        if(!ta) continue;
        assert.deepEqual(await novo.page.evaluate(TELA_CANON), await velho.page.evaluate(TELA_CANON), `${onde} ${ab}: cabeçalho e cards`);
        const k = await novo.page.$eval('#lista .ind[data-k]', x => x.dataset.k);
        for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
        // a coluna "Real + Online" (10/11/2026) sai antes da comparação
        assert.equal(CASC_INV.desfazRo(await novo.page.innerHTML('#drw')), await velho.page.innerHTML('#drw'), `${onde} ${ab} ${k}: cascata`);
        for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
      }
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await page.click('#btnResumo');
        assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo`);
        for(const {page} of [novo, velho]) await page.click('#rsVoltar');
      }
      comp.push(onde);
    }
    console.log(`# Antes x depois contra ${REF_PRE_ESC} (escopo do acesso): ${comp.join('; ')} — Executiva, cabeçalho fixo, cards das 4 abas, 1º nível da cascata e Resumo iguais`);
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
  });
});

/* Correção do "faltam" do medidor da Executiva com o online de hoje (decisão da Karen, 30/10/2026): antes x depois contra a main
   antes da correção (REF_PRE_FALTA), com o mesmo payload real, em 1440 e 390 px: no #exec a ÚNICA diferença é o texto (e a cor)
   da .gFalta e o data-online novo (desfazFalta); a linha só muda nos medidores com online > 0; abas (cabeçalho e cards), 1º nível
   da cascata, a gaveta "Categoria por unidade" de cada medidor e o Resumo idênticos. A conta nova (a)-(c) está em
   confereExecutiva (executiva_invariantes.js), na conferência da Executiva acima. E 360/390/1000/1440 px nos dois fundos sem
   rolagem lateral nem corte do texto da .gFalta. */
const REF_PRE_FALTA = '1af3c6d';
const FRONT_PRE_FALTA = (() => {
  try {
    const arq = f => execSync(`git show ${REF_PRE_FALTA}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; }
})();
const LE_FALTA = () => [...document.querySelectorAll('#exGauges .gCard')].map(g => { const f = g.querySelector('.gFalta');
  return {k: g.dataset.k, txt: f ? f.textContent : null, onl: g.dataset.online == null || g.dataset.online === '' ? null : Number(g.dataset.online)}; });
describe('"Faltam" do medidor com o online de hoje: dado real', {skip: pular}, () => {
  for(const largura of [1440, 390])
  test(`${largura} px: antes x depois (main antes da correção, mesmo payload): só a .gFalta muda; abas, cascata, gaveta da categoria e Resumo iguais`, {skip: !FRONT_PRE_FALTA && `sem o commit ${REF_PRE_FALTA}`}, async () => {
    const [novo, velho] = [await abre(largura), await abre(largura, undefined, FRONT_PRE_FALTA)];
    const linhas = [];
    let mudou = 0, igual = 0;
    for(const e of await perfisRotulos(novo.page)){
      for(const {page} of [novo, velho]) await entra(page, e);
      const onde = `${e.perfil}${e.gc ? ' ' + e.gc : ''}${e.sv ? ' ' + e.sv : ''}${e.rota ? ' ' + e.rota : ''}`;
      const comp = [];
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await vaiAba(page, 'EXEC');
        for(const {page} of [novo, velho])
          await page.evaluate(() => document.querySelectorAll('#exEvLinhas .evLin.cat[aria-expanded="false"]').forEach(el => el.click()));
        assert.equal(desfazFalta(await execHtml(novo.page)), desfazFalta(await execHtml(velho.page)), `${onde}: Executiva fora da .gFalta`);
        const [fn, fv] = [await novo.page.evaluate(LE_FALTA), await velho.page.evaluate(LE_FALTA)];
        for(let i = 0; i < fn.length; i++){
          if(fn[i].txt == null){ assert.equal(fv[i].txt, null, `${onde} ${fn[i].k}: sem meta nos dois`); continue; }
          // sem online (ou online 0) a linha fica como antes; com online, muda
          if(!fn[i].onl) { assert.equal(fn[i].txt, fv[i].txt, `${onde} ${fn[i].k}: sem online, igual`); igual++; }
          else if(fn[i].txt !== fv[i].txt) mudou++; else igual++;
        }
        // a gaveta "Categoria por unidade" de cada medidor com meta: idêntica
        const ks = await novo.page.$$eval('#exGauges .gCard[role="button"]', gs => gs.map(g => g.dataset.k));
        for(const k of ks){
          const h = [];
          for(const {page} of [novo, velho]){ await page.click(`#exGauges .gCard[data-k="${k}"]`); h.push(await page.innerHTML('#drw')); await page.keyboard.press('Escape'); }
          // (a coluna "Real + Online" de 10/11/2026 sai antes: desfazMed)
          assert.equal(desfazMed(h[0]), h[1], `${onde} ${k}: gaveta da categoria`);
        }
        comp.push(`Executiva (só .gFalta), ${ks.length} gavetas da categoria`);
      }
      for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        const [ta, tb] = [await vaiAba(novo.page, ab), await vaiAba(velho.page, ab)];
        assert.equal(ta, tb, `${onde} ${ab}`);
        if(!ta) continue;
        assert.deepEqual(await novo.page.evaluate(TELA_CANON), await velho.page.evaluate(TELA_CANON), `${onde} ${ab}: cabeçalho e cards`);
        const k = await novo.page.$eval('#lista .ind[data-k]', x => x.dataset.k);
        for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
        // a coluna "Real + Online" (10/11/2026) sai antes da comparação
        assert.equal(CASC_INV.desfazRo(await novo.page.innerHTML('#drw')), await velho.page.innerHTML('#drw'), `${onde} ${ab} ${k}: cascata`);
        for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        comp.push(ab);
      }
      if(e.perfil !== 'rota'){
        for(const {page} of [novo, velho]) await page.click('#btnResumo');
        assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo`);
        for(const {page} of [novo, velho]) await page.click('#rsVoltar');
        comp.push('Resumo');
      }
      linhas.push([onde, comp.join(', ')]);
    }
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois (main ${REF_PRE_FALTA} x branch), ${largura} px, mesmo payload real: só a .gFalta muda (${mudou} medidores com texto novo, ${igual} iguais)`);
    console.log('# | Perfil | Comparado (igual) |');
    console.log('# |---|---|');
    for(const l of linhas) console.log(`# | ${l.join(' | ')} |`);
  });

  for(const largura of [360, 390, 1000, 1440])
  test(`${largura} px, fundos preto e branco: Executiva sem rolagem lateral nem corte da .gFalta, sem erro no console`, async () => {
    for(const tema of ['preta', 'branca']){
      const {page, ctx, erros} = await abre(largura, tema);
      for(const e of [{perfil: 'dir'}, {perfil: 'gc', gc: 'G1'}, {perfil: 'gc', gc: 'IT+MO'}]){
        await entra(page, e);
        await vaiAba(page, 'EXEC');
        const onde = `${largura} ${tema} ${JSON.stringify(e)}`;
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${onde}: rolagem lateral`);
        const cortes = await page.$$eval('#exGauges .gFalta', fs => fs.filter(f => f.scrollWidth > f.clientWidth + 0.5 ||
          f.getBoundingClientRect().right > f.closest('.gCard').getBoundingClientRect().right + 0.5).map(f => f.textContent));
        assert.deepEqual(cortes, [], `${onde}: .gFalta cortada`);
      }
      assert.deepEqual(erros, [], `${largura} ${tema}`);
      await ctx.close();
    }
  });
});

/* "Sem meta do dia" em dia não útil (decisão da Karen, 31/10/2026): rode com o payload de um dia NÃO útil (ex.: o de sábado,
   `git show 1f72a2b:frontend/data/payload.json`, DIA_HOJE = DIA_ONTEM, FECHAMENTO false) e com o de um dia ÚTIL (ex.:
   `git show efb4f3a:frontend/data/payload.json`), cada um com o online do mesmo commit, copiados FORA do repositório.
   Escopos: a Diretoria, cada gerência com dados (filtro da Diretoria), cada grupo no Total e uma supervisão; as 5 categorias.
   (a) dia não útil: nenhum "Meta batida!" nem caixa verde pela meta do dia; os cinco lugares (caixa Online do card e da
       cascata, .gDia do medidor, tooltip e cor do Online da gaveta da categoria, texto da Executiva) com o rótulo novo;
   (b) dia não útil: antes x depois contra a main antes da etapa (REF_PRE_SEMDIA), mesmo payload: Executiva, gavetas da
       categoria, cards e cascata de Volume iguais fora desses rótulos e classes (NORMALIZA_SEMDIA); ICS GC, Novos Negócios,
       Todos a Bordo e Resumo idênticos;
   (c) dia útil: a tela inteira (Executiva, gavetas da categoria, cards e 1º nível da cascata das 4 abas, Resumo) idêntica à
       da main. Imprime só escopo, categoria, meta do dia somada e rótulo (nada de clientes). */
const REF_PRE_SEMDIA = '97a19db';
const FRONT_PRE_SEMDIA = (() => {
  try {
    const t = execSync(`git show ${REF_PRE_SEMDIA}:frontend/js/app.js`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return {'/js/app.js': () => t};
  } catch(e) { return null; }
})();
const {rotuloSemMetaDiaDe} = require('./semdia_teste.js');
const VOL5 = ['VOL REFRIGERANTES', 'VOL CERVEJAS', 'VOL STILL', 'VOL AGUA MINERAL', 'VOL DEST+ART+CND'];
const escoposSemDia = page => page.evaluate(() => {
  const gcs = gcsComDados(), grupos = gruposGc().map(g => g.chave).filter(temDados), g0 = gcs[0];
  return [{e: {perfil: 'dir'}, dgc: '', onde: 'BAND'}, ...gcs.map(g => ({e: {perfil: 'dir'}, dgc: g, onde: 'GC.' + g})),
    ...grupos.map(g => ({e: {perfil: 'gc', gc: g}, onde: 'GC.' + g})),
    {e: {perfil: 'sv', gc: g0, sv: svsDaEntrada(g0)[0]}, onde: svsDaEntrada(g0)[0]}];
});
async function vaiEscopo(page, s){
  await entra(page, s.e);
  if(s.e.perfil === 'dir' && s.dgc) await page.selectOption('#fgc', s.dgc);
}
// normaliza SÓ o que a etapa troca: rótulo e classe das caixas Online de volume (card e cascata), .gDia, texto da meta do
// dia da Executiva, cor e tooltip do Online da gaveta da categoria
const NORMALIZA_SEMDIA = sel => { const el = document.querySelector(sel); if(!el) return null; const c = el.cloneNode(true);
  const vol = new Set(GROUPS.VOLUME);
  c.querySelectorAll('.ind[data-k]').forEach(i => { if(!vol.has(i.dataset.k)) return; const o = i.querySelector('.obox');
    if(o){ o.className = 'obox'; const s = o.querySelector('span'); if(s) s.textContent = ''; } });
  c.querySelectorAll('.cLin .cMeio').forEach(m => { const on = m.querySelector('.cOn'), sm = m.querySelector('small');
    if(on && sm && /meta do dia|Meta batida!/.test(sm.textContent)){ on.className = 'cOn'; sm.textContent = ''; } });
  // (desde 07/12/2026, KO, o rodapé também tem classe e title: os dois saem com o texto)
  c.querySelectorAll('.gDia:not(.gSem)').forEach(g => { g.textContent = ''; g.className = 'gDia'; g.removeAttribute('title'); });
  c.querySelectorAll('.gFalta').forEach(g => { g.textContent = '·'; g.className = 'gFalta'; });
  const t = c.querySelector('#exDiaTxt'); if(t) t.textContent = '';
  c.querySelectorAll('tr.ctLin').forEach(tr => { tr.removeAttribute('data-dica'); const o = tr.querySelector('.ctOnl'); if(o) o.className = 'ctOnl'; });
  return c.innerHTML; };
const escolheCatReal = (page, k) => page.evaluate(k => { catExec = k; render(); }, k);

describe('"Sem meta do dia" em dia não útil, com dado real', {skip: pular}, () => {
  test('(a) dia não útil: os cinco lugares com o rótulo novo e a cor neutra, nenhum "Meta batida!" pela meta do dia', async (t) => {
    const {page, ctx, erros} = await abre(1440);
    const dia = await page.evaluate(() => ({nao: !P.FECHAMENTO && P.DIA_HOJE === P.DIA_ONTEM, ds: P.DIA_SEMANA}));
    if(!dia.nao){ t.skip('o payload é de um dia útil (ou do fechamento): ver (c)'); await ctx.close(); return; }
    const rot = rotuloSemMetaDiaDe(dia.ds), tab = [];
    for(const s of await escoposSemDia(page)){
      await vaiEscopo(page, s);
      await vaiAba(page, 'EXEC');
      for(const k of VOL5){
        await escolheCatReal(page, k);
        const r = await page.evaluate(k => { const b = agrega(rotasAtuais()).ind[k] || {}, g = document.querySelector(`#exGauges .gCard[data-k="${k}"]`);
          return {md: b.unavailable ? null : b.metaDia, gDia: (g.querySelector('.gDia') || {}).textContent, gSem: !!g.querySelector('.gSem'),
            btn: g.getAttribute('role') === 'button', texto: document.getElementById('exDiaTxt').textContent}; }, k);
        const q = `${s.onde} ${k}`;
        if(r.md != null){
          if(!r.gSem) assert.ok(r.gDia.startsWith(`${rot} · online `), `${q}: medidor "${r.gDia}"`);
          assert.ok(/: hoje não é dia útil/.test(r.texto) && !/alcanç|batida/.test(r.texto), `${q}: texto "${r.texto}"`);
        }
        if(r.btn){
          await page.click(`#exGauges .gCard[data-k="${k}"]`);
          const gav = await page.$$eval('#dCorpo tr.ctLin', trs => trs.map(tr => ({cls: tr.querySelector('.ctOnl').className, dica: tr.dataset.dica})));
          await page.keyboard.press('Escape');
          for(const l of gav){
            assert.equal(l.cls, 'ctOnl', `${q}: Online da gaveta sem cor`);
            assert.ok(!/meta do dia (batida|\d)/.test(l.dica), `${q}: tooltip da gaveta`);
          }
        }
        tab.push([s.onde, k, r.md == null ? '—' : Math.round(r.md), r.md == null ? 'meta do dia —' : rot]);
      }
      await vaiAba(page, 'VOLUME');
      const cards = await page.$$eval('#lista .ind.vol[data-k]', els => els.map(el => ({k: el.dataset.k, cls: el.querySelector('.obox').className,
        rot: el.querySelector('.obox span').textContent.trim()})));
      for(const c of cards){
        assert.notEqual(c.rot, 'Meta batida!', `${s.onde} ${c.k}: card`);
        if(c.rot !== 'meta do dia —') assert.deepEqual([c.cls, c.rot], ['obox nd', rot], `${s.onde} ${c.k}: caixa do card`);
        await page.click(`#lista .ind[data-k="${c.k}"]`);
        const ls = await page.$$eval('#dCorpo .cLin:not(.off)', ls => ls.map(l => [l.querySelector('.cOn').className, l.querySelector('.cMeio small').textContent]));
        await page.keyboard.press('Escape');
        for(const [cls, sm] of ls) if(sm !== 'meta do dia —') assert.deepEqual([cls, sm], ['cOn nd', rot], `${s.onde} ${c.k}: cascata`);
      }
    }
    assert.deepEqual(erros, []);
    await ctx.close();
    console.log(`# Dia não útil (${dia.ds}): rótulo "${rot}"`);
    console.log('# | Escopo | Categoria | Meta do dia somada | Rótulo |');
    console.log('# |---|---|---|---|');
    for(const l of tab) console.log(`# | ${l.join(' | ')} |`);
  });

  test('(b)/(c) antes x depois contra a main antes da etapa, mesmo payload: dia útil idêntico; dia não útil igual fora dos rótulos da meta do dia', {skip: !FRONT_PRE_SEMDIA && `sem o commit ${REF_PRE_SEMDIA}`}, async () => {
    const [novo, velho] = [await abre(1440), await abre(1440, undefined, FRONT_PRE_SEMDIA)];
    const nao = await novo.page.evaluate(() => !P.FECHAMENTO && P.DIA_HOJE === P.DIA_ONTEM);
    // (o medidor e a coluna "Real + Online" de 10/11/2026 saem antes: desfazMed, um no-op no front de antes)
    const h = (p, s) => (nao ? p.evaluate(NORMALIZA_SEMDIA, s) : p.innerHTML(s)).then(desfazMed);
    const linhas = [];
    let mudou = 0;
    for(const s of await escoposSemDia(novo.page)){
      for(const {page} of [novo, velho]) await vaiEscopo(page, s);
      const comp = [];
      for(const {page} of [novo, velho]) await vaiAba(page, 'EXEC');
      for(const k of VOL5){
        for(const {page} of [novo, velho]) await escolheCatReal(page, k);
        assert.equal(await h(novo.page, '#exec'), await h(velho.page, '#exec'), `${s.onde} ${k}: Executiva`);
        if(nao && await execHtml(novo.page) !== await execHtml(velho.page)) mudou++;
        if(await novo.page.$(`#exGauges .gCard[data-k="${k}"][role="button"]`)){
          const g = [];
          for(const {page} of [novo, velho]){ await page.click(`#exGauges .gCard[data-k="${k}"]`); g.push(await h(page, '#drw')); await page.keyboard.press('Escape'); }
          assert.equal(g[0], g[1], `${s.onde} ${k}: gaveta da categoria`);
        }
      }
      comp.push('Executiva x 5 categorias + gavetas');
      for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        const [ta, tb] = [await vaiAba(novo.page, ab), await vaiAba(velho.page, ab)];
        assert.equal(ta, tb, `${s.onde} ${ab}`);
        if(!ta) continue;
        // volume: normalizado em dia não útil; as coberturas e o Todos a Bordo, sempre idênticos
        // a coluna "Real + Online" (10/11/2026) sai antes da comparação da gaveta (no volume, depois do NORMALIZA_SEMDIA)
        const hh = ab === 'VOLUME' ? h : (p, x) => p.innerHTML(x);
        assert.equal(await hh(novo.page, '#lista'), await hh(velho.page, '#lista'), `${s.onde} ${ab}: cards`);
        assert.equal(await novo.page.innerHTML('#abaTopo'), await velho.page.innerHTML('#abaTopo'), `${s.onde} ${ab}: cabeçalho`);
        const ks = await novo.page.$$eval('#lista .ind[data-k]', xs => xs.map(x => x.dataset.k));
        for(const k of ab === 'VOLUME' ? ks : ks.slice(0, 1)){
          for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
          assert.equal(CASC_INV.desfazRo(await hh(novo.page, '#drw')), await hh(velho.page, '#drw'), `${s.onde} ${ab} ${k}: cascata`);
          for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        }
        comp.push(ab);
      }
      for(const {page} of [novo, velho]) await page.click('#btnResumo');
      assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${s.onde}: Resumo`);
      for(const {page} of [novo, velho]) await page.click('#rsVoltar');
      comp.push('Resumo');
      linhas.push([s.onde, comp.join(', ')]);
    }
    if(nao) assert.ok(mudou > 0, 'em dia não útil a etapa muda os rótulos');
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois (main ${REF_PRE_SEMDIA} x branch), ${nao ? 'dia NÃO útil: igual fora dos rótulos da meta do dia' : 'dia útil: idêntico'}` +
      `${nao ? ` (${mudou} telas da Executiva com rótulo novo)` : ''}`);
    console.log('# | Escopo | Comparado (igual) |');
    console.log('# |---|---|');
    for(const l of linhas) console.log(`# | ${l.join(' | ')} |`);
  });

  for(const largura of [360, 390, 1000, 1440])
  test(`${largura} px, fundos preto e branco: rótulo novo sem corte (card e cascata), sem rolagem lateral nem erro no console`, async () => {
    for(const tema of ['preta', 'branca']){
      const {page, ctx, erros} = await abre(largura, tema);
      for(const e of [{perfil: 'dir'}, {perfil: 'gc', gc: 'G1'}, {perfil: 'gc', gc: 'IT+MO'}]){
        await entra(page, e);
        for(const ab of ['EXEC', 'VOLUME']){
          await vaiAba(page, ab);
          const onde = `${largura} ${tema} ${JSON.stringify(e)} ${ab}`;
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${onde}: rolagem lateral`);
          const corta = await page.$$eval('#lista .ind.vol .obox span, #exGauges .gDia', ss => ss.filter(s => s.offsetParent &&
            (s.scrollWidth > s.clientWidth + 0.5)).map(s => s.textContent));
          assert.deepEqual(corta, [], `${onde}: rótulo cortado`);
        }
        await page.click('#lista .ind.vol');
        const corta = await page.$$eval('#dCorpo .cLin .cMeio small', ss => ss.filter(s => s.scrollWidth > s.clientWidth + 0.5 ||
          s.getBoundingClientRect().right > s.closest('.cLin').getBoundingClientRect().right + 0.5).map(s => s.textContent));
        assert.deepEqual(corta, [], `${largura} ${tema}: rótulo da cascata cortado`);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${largura} ${tema}: rolagem lateral na gaveta`);
        await page.keyboard.press('Escape');
      }
      assert.deepEqual(erros, [], `${largura} ${tema}`);
      await ctx.close();
    }
  });
});

/* Medidor da Executiva com o online em dia não útil (decisão da Karen, 31/10/2026). Rode com o payload de sábado (`1f72a2b`) e
   com o de um dia útil (`efb4f3a`), cada um com o online do mesmo commit, copiados FORA do repositório.
   (a) dia não útil: em cada escopo (Diretoria, cada gerência com dados, cada grupo no Total, uma supervisão) e nas 5
       categorias, arco e % = (Real + online) ÷ Meta, rótulo "real + online", Tendência = Real + online + Neg Restante e o
       desvio sobre ela, recontados do payload e do online (Σ das rotas do escopo); Meta | Real no faturado;
   (b) dia útil: o #exec das 5 categorias idêntico ao da main antes da etapa (REF_PRE_MED), fora o data-tend novo.
   Imprime só escopo, categoria e números agregados. */
const REF_PRE_MED = '3647363';
const FRONT_PRE_MED = (() => {
  try { const t = execSync(`git show ${REF_PRE_MED}:frontend/js/app.js`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return {'/js/app.js': () => t}; } catch(e) { return null; }
})();
const LE_MED = k => { const g = document.querySelector(`#exGauges .gCard[data-k="${k}"]`);
  const s = rotasAtuais().reduce((a, r) => { const b = nodo('', r).indicators[k];
    a.onl += ONLINE ? (((ONLINE.volume || {})[r] || {})[k] || 0) : 0;
    if(b && !b.unavailable){ a.meta += b.meta || 0; a.real += b.real || 0; a.neg += b.negRestante || 0; }
    return a; }, {meta: 0, real: 0, neg: 0, onl: 0});
  return {s, off: g.classList.contains('off'), arco: (g.querySelector('.gSvg .vl') || {getAttribute: () => null}).getAttribute('stroke-dasharray'),
    pct: g.querySelector('.gPct') ? g.querySelector('.gPct').firstChild.textContent : null, rot: (g.querySelector('.gPct small') || {}).textContent || null,
    tendTxt: (g.querySelector('.gTend b') || {}).textContent || null, pill: (g.querySelector('.gTend .pill') || {}).textContent || null,
    tend: g.dataset.tend, desvio: g.dataset.desvio, mr: [...g.querySelectorAll('.gMR b')].map(b => b.textContent)}; };
const fmt0R = v => Math.round(v).toLocaleString('pt-BR');
const pctBrR = v => `${Math.abs(v).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}%`;

describe('Medidor da Executiva com o online em dia não útil, com dado real', {skip: pular}, () => {
  test('(a) dia não útil: arco, % e Tendência = (Real + online) ÷ Meta e Real + online + Neg Restante, recontados', async (t) => {
    const {page, ctx, erros} = await abre(1440);
    const dia = await page.evaluate(() => ({nao: !P.FECHAMENTO && P.DIA_HOJE === P.DIA_ONTEM, ds: P.DIA_SEMANA}));
    if(!dia.nao){ t.skip('o payload é de um dia útil (ou do fechamento): ver (b)'); await ctx.close(); return; }
    const tab = [];
    for(const s of await escoposSemDia(page)){
      await vaiEscopo(page, s);
      await vaiAba(page, 'EXEC');
      for(const k of VOL5){
        const m = await page.evaluate(LE_MED, k), q = `${s.onde} ${k}`, x = m.s;
        if(!(x.meta > 0)){ assert.ok(m.off, `${q}: sem meta = off`); continue; }
        const base = x.real + x.onl, tend = base + x.neg, d = tend / x.meta - 1;
        assert.equal(m.arco, `${Math.max(0, Math.min(100, base / x.meta * 100)).toFixed(2)} 100`, `${q}: arco`);
        // (desde 10/11/2026: % com 1 casa e "Real + Online", em qualquer dia)
        assert.deepEqual([m.pct, m.rot], [`${(base / x.meta * 100).toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1})}%`, 'Real + Online'], `${q}: %`);
        assert.ok(Math.abs(Number(m.tend) - tend) <= 1e-6 * Math.max(1, tend), `${q}: data-tend ${m.tend} x ${tend}`);
        assert.equal(m.tendTxt, fmt0R(tend), `${q}: Tendência`);
        assert.ok(Math.abs(Number(m.desvio) - d) < 1e-9, `${q}: desvio`);
        assert.equal(m.pill, `${d >= 0 ? '↑' : '↓'} ${pctBrR(d * 100)}`, `${q}: desvio mostrado`);
        assert.deepEqual(m.mr, [fmt0R(x.meta), fmt0R(x.real), fmt0R(x.onl)], `${q}: Meta | Real faturado | Online`);
        tab.push([s.onde, k, fmt0R(x.meta), fmt0R(x.real), fmt0R(x.onl), fmt0R(x.neg),
          `${Math.round(x.real / x.meta * 100)}% → ${m.pct}`, m.tendTxt, m.pill]);
      }
    }
    assert.deepEqual(erros, []);
    await ctx.close();
    console.log(`# Medidor em dia não útil (${dia.ds}): arco/% = (Real + online) ÷ Meta, Tendência = Real + online + Neg Restante`);
    console.log('# | Escopo | Categoria | Meta | Real | Online | Neg Restante | % real → % real + online | Tendência | Desvio |');
    console.log('# |---|---|---|---|---|---|---|---|---|');
    for(const l of tab) console.log(`# | ${l.join(' | ')} |`);
  });

  test('(b) dia útil: a Executiva das 5 categorias idêntica à da main antes da etapa (fora o data-tend novo)', {skip: !FRONT_PRE_MED && `sem o commit ${REF_PRE_MED}`}, async (t) => {
    const [novo, velho] = [await abre(1440), await abre(1440, undefined, FRONT_PRE_MED)];
    const nao = await novo.page.evaluate(() => !P.FECHAMENTO && P.DIA_HOJE === P.DIA_ONTEM);
    if(nao){ t.skip('o payload é de um dia não útil: ver (a)'); for(const {ctx} of [novo, velho]) await ctx.close(); return; }
    // (o medidor com Real + Online de 10/11/2026 sai antes: desfazMed)
    const h = p => execHtml(p).then(x => desfazMed(x).replace(/ data-tend="[^"]*"/g, ''));
    const linhas = [];
    for(const s of await escoposSemDia(novo.page)){
      for(const {page} of [novo, velho]){ await vaiEscopo(page, s); await vaiAba(page, 'EXEC'); }
      for(const k of VOL5){
        for(const {page} of [novo, velho]) await escolheCatReal(page, k);
        assert.equal(await h(novo.page), await h(velho.page), `${s.onde} ${k}: Executiva`);
      }
      linhas.push(s.onde);
    }
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois (main ${REF_PRE_MED} x branch), dia útil: #exec idêntico nas 5 categorias em ${linhas.length} escopos: ${linhas.join(', ')}`);
  });

  for(const largura of [360, 390, 1000, 1440])
  test(`${largura} px, fundos preto e branco: rótulo do % do medidor sem corte, sem rolagem lateral nem erro no console`, async () => {
    for(const tema of ['preta', 'branca']){
      const {page, ctx, erros} = await abre(largura, tema);
      for(const e of [{perfil: 'dir'}, {perfil: 'gc', gc: 'G2'}, {perfil: 'gc', gc: 'IT+MO'}]){
        await entra(page, e);
        await vaiAba(page, 'EXEC');
        const onde = `${largura} ${tema} ${JSON.stringify(e)}`;
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${onde}: rolagem lateral`);
        const corta = await page.$$eval('#exGauges .gCard:not(.off) .gPct small', ss => ss.filter(s => s.scrollWidth > s.clientWidth + 0.5 ||
          s.getBoundingClientRect().right > s.closest('.gCard').getBoundingClientRect().right + 0.5).map(s => s.textContent));
        assert.deepEqual(corta, [], `${onde}: rótulo cortado`);
      }
      assert.deepEqual(erros, [], `${largura} ${tema}`);
      await ctx.close();
    }
  });
});

/* Medidor da Executiva com Real + Online e coluna "Real + Online" na gaveta "Categoria por unidade" (decisões da Karen,
   10/11/2026; Parte AN de front.test.js). Recontagem INDEPENDENTE, no Node, direto dos JSONs (PAYLOAD_REAL e ONLINE_REAL), sem
   agrega(), realOnline nem onlineVol: rotas do escopo pelo próprio DATA (Diretoria = todas; gerência e grupo = todas as rotas
   das supervisões delas, com Neutraliza, virtuais e as ocultas das EV*; supervisão = as rotas dela sem Neutraliza nem
   virtuais), Meta e Real = Σ indicators[k] disponíveis, online = Σ online.volume[r][k] (fora do fechamento). Em cada escopo
   (Diretoria, cada gerência pelo filtro, cada grupo no Total e uma supervisão) e categoria: data-pct x (Real + online) ÷ Meta,
   texto do % = data-pct com 1 casa, rótulo, quadro Meta | Real | Online; na gaveta, a coluna nova = fmt0 do data-ro de cada
   linha e, no total (e em cada gerência na Diretoria), = Real + online recontado. Antes x depois contra a main antes da etapa
   (REF_PRE_MEDRO, mesmo payload): só o medidor e a coluna mudam (desfazMed). Larguras 360/390/1000/1200/1280/1440, painel aberto e
   recolhido, nos dois fundos. Imprime só totais e códigos de gerência/supervisão.
   Três caixas lado a lado em QUALQUER largura (12/11/2026): checagens (a) e (b) da etapa — grid com três faixas, caixas em
   `block` e nenhum número cortado — na Diretoria e em cada gerência, nas 15 larguras da medição (1920 a 360) com o painel
   aberto e recolhido; a tabela impressa traz a menor fonte aplicada pelo encaixa() e a menor folga por largura. */
const REF_PRE_MEDRO = 'ac94f8b';
const FRONT_PRE_MEDRO = (() => {
  try {
    const arq = f => execSync(`git show ${REF_PRE_MEDRO}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    const out = {};
    for(const f of ['js/app.js', 'css/app.css', 'js/config.js', 'js/nucleo.js', 'js/resumo.js', 'js/ritmo.js', 'js/main.js', 'index.html']){
      const t = arq(f); out['/' + f] = () => t;
    }
    return out;
  } catch(e) { return null; }
})();
const JSON_REAL = (() => { try { return {p: JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8')), o: JSON.parse(fs.readFileSync(ONLINE, 'utf-8'))}; }
  catch(e) { return null; } })();
// as rotas do escopo, direto do DATA do payload
function rotasIndep(p, s){
  const D = p.DATA, fora = new Set([...(p.NEUTRALIZA_ROTAS || []), ...(p.VIRTUAIS_ROTAS || []), ...(p.EVENTUAIS_ROTAS || [])]);
  const daGc = g => Object.values(D[g] || {}).flatMap(sv => Object.keys(sv));
  if(s.e.perfil === 'dir') return s.dgc ? daGc(s.dgc) : Object.keys(D).flatMap(daGc);
  if(s.e.perfil === 'gc') return s.e.gc.split('+').flatMap(daGc);
  return Object.keys((D[s.e.gc] || {})[s.e.sv] || {}).filter(r => !fora.has(r));
}
function somaIndep(p, o, rotas, k){
  const D = p.DATA, ix = {};
  for(const g of Object.keys(D)) for(const sv of Object.keys(D[g])) for(const r of Object.keys(D[g][sv])) ix[r] = D[g][sv][r];
  const a = {meta: 0, real: 0, onl: 0, n: 0};
  for(const r of rotas){
    const b = ((ix[r] || {}).indicators || {})[k];
    if(b && !b.unavailable){ a.meta += b.meta || 0; a.real += b.real || 0; a.n++; }
    if(!p.FECHAMENTO) a.onl += (((o.volume || {})[r] || {})[k]) || 0;
  }
  return a;
}
const br1M = v => v.toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1});
const f0M = v => Math.round(v).toLocaleString('pt-BR');
const relM = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const LE_MED_RO = () => [...document.querySelectorAll('#exGauges .gCard:not(.off)')].map(g => ({k: g.dataset.k, dataPct: Number(g.dataset.pct),
  pct: g.querySelector('.gPct').firstChild.textContent, rot: g.querySelector('.gPct small').textContent,
  arco: g.querySelector('.gSvg .vl').getAttribute('stroke-dasharray'),
  mr: [...g.querySelectorAll('.gMR > div')].map(d => [d.querySelector('small').textContent, d.querySelector('b').textContent])}));
const LE_GAV_RO = () => [...document.querySelectorAll('#dCorpo .ctLin')].map(tr => ({u: tr.dataset.u, tot: tr.classList.contains('ctTot'),
  ro: tr.dataset.ro === '' ? null : Number(tr.dataset.ro), real: Number(tr.dataset.real), txt: tr.querySelector('.ctRo').textContent,
  dica: tr.dataset.dica}));

describe('Medidor com Real + Online e coluna "Real + Online" da gaveta, com dado real (10/11/2026)', {skip: pular || (!JSON_REAL && 'JSONs ilegíveis')}, () => {
  test('recontagem independente (payload + online.json): data-pct e % do medidor; quadro; coluna da gaveta = data-ro', async () => {
    const {page, ctx, erros} = await abre(1440);
    const {p, o} = JSON_REAL, fech = !!p.FECHAMENTO, tab = [];
    let nMed = 0, nLin = 0, comOnline = 0;
    for(const s of await escoposSemDia(page)){
      await vaiEscopo(page, s);
      await vaiAba(page, 'EXEC');
      const rotas = rotasIndep(p, s);
      assert.deepEqual(await page.evaluate(() => [...rotasAtuais()].sort()), [...rotas].sort(), `${s.onde}: rotas do escopo`);
      const meds = await page.evaluate(LE_MED_RO);
      for(const m of meds){
        const x = somaIndep(p, o, rotas, m.k), q = `${s.onde} ${m.k}`, base = fech ? x.real : x.real + x.onl, esp = base / x.meta;
        assert.ok(relM(m.dataPct, esp), `${q}: data-pct ${m.dataPct} x (Real + online) / Meta recontado ${esp}`);
        assert.equal(m.pct, `${br1M(m.dataPct * 100)}%`, `${q}: % = data-pct com 1 casa`);
        assert.equal(m.pct, `${br1M(esp * 100)}%`, `${q}: % = recontado com 1 casa`);
        assert.equal(m.rot, fech ? 'real' : 'Real + Online', `${q}: rótulo`);
        assert.equal(m.arco, `${Math.max(0, Math.min(100, m.dataPct * 100)).toFixed(2)} 100`, `${q}: arco`);
        assert.deepEqual(m.mr, [['Meta', f0M(x.meta)], ['Real', f0M(x.real)], ['Online', fech ? '—' : f0M(x.onl)]], `${q}: quadro`);
        if(!fech && x.onl > 0) comOnline++;
        // a gaveta da categoria: a coluna nova = fmt0(data-ro) em cada linha; o total = Real + online recontado
        await page.evaluate(k => abreCategoria(k), m.k);
        const ls = await page.evaluate(LE_GAV_RO);
        for(const l of ls){
          assert.equal(l.txt, f0M(l.ro == null ? l.real : l.ro), `${q} ${l.u}: Real + Online = fmt0(data-ro)`);
          assert.ok(String(l.dica).includes(`Real + Online &lt;b&gt;${l.txt}&lt;/b&gt;`) || String(l.dica).includes(`Real + Online <b>${l.txt}</b>`), `${q} ${l.u}: dica`);
          nLin++;
        }
        const t = ls.find(l => l.tot);
        assert.equal(t.txt, f0M(base), `${q}: total da gaveta x recontado`);
        if(s.onde === 'BAND') for(const l of ls.filter(l => !l.tot)){
          const y = somaIndep(p, o, rotasIndep(p, {e: {perfil: 'dir'}, dgc: l.u.replace(/^GC\./, '')}), m.k);
          assert.equal(l.txt, f0M(fech ? y.real : y.real + y.onl), `${q} ${l.u}: Real + Online recontado`);
        }
        await page.keyboard.press('Escape');
        tab.push([s.onde, m.k.replace(/^VOL /, ''), f0M(x.meta), f0M(x.real), fech ? '—' : f0M(x.onl), `${br1M(esp * 100)}%`, m.pct, t.txt]);
        nMed++;
      }
    }
    assert.ok(nMed > 0 && nLin > 0);
    if(!fech) assert.ok(comOnline > 0, 'algum medidor com online > 0');
    assert.deepEqual(erros, []);
    await ctx.close();
    console.log(`# Medidor com Real + Online (dado real ${p.MES_LABEL}, dia útil ${p.DIA_HOJE}/${p.TOTAL_DIAS_UTEIS}${fech ? ', fechamento' : ''}, online ${o.updatedAt}): ${nMed} medidores, ${nLin} linhas da gaveta`);
    console.log('# | Escopo | Categoria | Meta | Real | Online | (R+O)/Meta recontado | % do medidor | Real + Online (total da gaveta) |');
    console.log('# |---|---|---|---|---|---|---|---|');
    for(const l of tab) console.log(`# | ${l.join(' | ')} |`);
  });

  test(`antes x depois (${REF_PRE_MEDRO}, mesmo payload real): só o medidor e a coluna da gaveta mudam; o resto idêntico`,
       {skip: !FRONT_PRE_MEDRO && `sem o commit ${REF_PRE_MEDRO}`}, async () => {
    const [novo, velho] = [await abre(1440), await abre(1440, undefined, FRONT_PRE_MEDRO)];
    const linhas = [];
    for(const s of await escoposSemDia(novo.page)){
      for(const {page} of [novo, velho]){ await vaiEscopo(page, s); await vaiAba(page, 'EXEC'); }
      const comp = [];
      // Executiva com a Evolução aberta (KPIs, quadros, medidores, Tendência x Meta, Sem compra, Agenda, coberturas, Evolução)
      for(const {page} of [novo, velho])
        await page.evaluate(() => document.querySelectorAll('#exEvLinhas .evLin.cat[aria-expanded="false"]').forEach(el => el.click()));
      const [a, b] = [await execHtml(novo.page), await execHtml(velho.page)];
      assert.notEqual(a, b, `${s.onde}: o medidor mudou`);
      assert.equal(desfazMed(a), desfazMed(b), `${s.onde}: Executiva fora do medidor`);
      comp.push('Executiva');
      for(const k of await novo.page.$$eval('#exGauges .gCard[role="button"]', gs => gs.map(g => g.dataset.k))){
        const h = [];
        for(const {page} of [novo, velho]){ await page.click(`#exGauges .gCard[data-k="${k}"]`); h.push(await page.innerHTML('#drw')); await page.keyboard.press('Escape'); }
        assert.equal(desfazMed(h[0]), h[1], `${s.onde} ${k}: gaveta da categoria`);
      }
      comp.push('gavetas da categoria');
      for(const id of ['exBase', 'exSem']){
        const h = [];
        for(const {page} of [novo, velho]){ await page.evaluate(id => document.getElementById(id).click(), id); h.push(await page.innerHTML('#drw')); await page.keyboard.press('Escape'); }
        assert.equal(h[0], h[1], `${s.onde} ${id}: gaveta`);
      }
      for(const ab of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        const [ta, tb] = [await vaiAba(novo.page, ab), await vaiAba(velho.page, ab)];
        assert.equal(ta, tb, `${s.onde} ${ab}`);
        if(!ta) continue;
        assert.equal(await novo.page.innerHTML('#abaTopo'), await velho.page.innerHTML('#abaTopo'), `${s.onde} ${ab}: cabeçalho`);
        assert.equal(await novo.page.innerHTML('#lista'), await velho.page.innerHTML('#lista'), `${s.onde} ${ab}: cards`);
        // a cascata de cada card (1º nível) e a gaveta Clientes
        for(const k of await novo.page.$$eval('#lista .ind[data-k]', els => els.map(e => e.dataset.k))){
          const h = [];
          for(const {page} of [novo, velho]){ await page.click(`#lista .ind[data-k="${k}"]`); h.push(await page.innerHTML('#drw')); await page.keyboard.press('Escape'); }
          assert.equal(h[0], h[1], `${s.onde} ${ab} ${k}: cascata`);
        }
        if(!(await novo.page.isHidden('#btnClientes'))){
          const h = [];
          for(const {page} of [novo, velho]){ await page.click('#btnClientes'); h.push(await page.innerHTML('#drw')); await page.keyboard.press('Escape'); }
          assert.equal(h[0], h[1], `${s.onde} ${ab}: gaveta Clientes`);
        }
      }
      comp.push('cabeçalho, cards, cascata (1º nível) e Clientes das 4 abas', 'gavetas Base e Sem compra');
      const rt = pg => pg.evaluate(() => { const e = RT.escopoRitmo(); return e ? JSON.stringify(montaRitmo(P, e)) : null; });
      assert.equal(await rt(novo.page), await rt(velho.page), `${s.onde}: Painel de Ritmo`);
      comp.push('Painel de Ritmo');
      if(await novo.page.$('#btnResumo:not([hidden])')){
        for(const {page} of [novo, velho]) await page.click('#btnResumo');
        assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${s.onde}: Resumo`);
        comp.push('Resumo');
        for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
      }
      linhas.push(`${s.onde}: ${comp.join(', ')}`);
    }
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois (main ${REF_PRE_MEDRO} x branch), mesmo payload real; iguais (Executiva e gaveta da categoria com desfazMed):`);
    for(const l of linhas) console.log(`#   ${l}`);
  });

  /* Três caixas lado a lado em QUALQUER largura (12/11/2026): checagens (a) e (b) da etapa, na Diretoria e em cada gerência,
     nas larguras da medição, com o painel aberto e recolhido. (a) o grid do .gMR tem três faixas e as caixas não viram linhas;
     (b) nenhum número é cortado. Também o veredito do data-fit-min 7 (decisão da Karen de 12/11/2026): ele é PISO DE
     SEGURANÇA para um número de 10 caracteres, e com DADO REAL a fonte que o encaixa() aplica nunca desce abaixo de
     PISO_REAL (8 px) em nenhuma combinação de largura, painel e escopo — os 7 px só aparecem na variante sintética
     'grande'. Imprime só larguras, fontes e códigos de gerência. */
  const PISO_REAL = 8;
  // as 15 larguras da medição na Diretoria (onde está o maior número) e, em cada gerência, as larguras críticas
  const LARG_MED = [1920, 1680, 1440, 1366, 1280, 1200, 1100, 1000, 900, 700, 600, 500, 430, 390, 360];
  const LARG_GC = new Set([1440, 1280, 1200, 390, 360]);
  /* com o painel recolhido o seletor de gerência fica fora de vista (só ícones), então o filtro é trocado pelo próprio
     select, sem clique: aqui o que importa é o escopo desenhado, não a interação do seletor (essa é conferida à parte) */
  const poeGc = (page, g) => page.evaluate(g => { const s = document.getElementById('fgc');
    s.value = g; s.dispatchEvent(new Event('change', {bubbles: true})); }, g);
  for(const lado of ['aberto', 'recolhido'])
  test(`(a) e (b) com dado real, painel ${lado}: três caixas lado a lado e nenhum número cortado, de 1920 a 360 px`, {timeout: 900000}, async () => {
    const tab = [];
    let menor = Infinity;
    for(const largura of LARG_MED){
      const {page, ctx, erros} = await abre(largura);
      // entra uma vez na Diretoria e percorre as gerências pelo filtro (o painel é recolhido/aberto uma vez só)
      await entra(page, {perfil: 'dir'});
      await vaiAba(page, 'EXEC');
      if(largura >= 1000 && (lado === 'recolhido') !== (await page.evaluate(() => document.body.classList.contains('recolhido')))) await page.click('#ladoMenu');
      await page.waitForTimeout(200);
      for(const dgc of ['', ...(LARG_GC.has(largura) ? await page.evaluate(() => gcsComDados()) : [])]){
        await poeGc(page, dgc);
        await page.waitForTimeout(120);
        const onde = `${largura} ${lado} ${dgc ? 'GC.' + dgc : 'BAND'}`;
        const gs = await page.$$eval('#exGauges .gCard:not(.off)', gs => gs.map(g => { const mr = g.querySelector('.gMR');
          const divs = [...mr.querySelectorAll(':scope > div')];
          return {k: g.dataset.k, cols: getComputedStyle(mr).gridTemplateColumns.trim().split(/\s+/).length,
            display: divs.map(d => getComputedStyle(d).display), rot: divs.map(d => d.querySelector('small').textContent),
            corte: divs.map(d => d.querySelector('b')).filter(b => b.scrollWidth > b.clientWidth + 0.5).map(b => b.textContent),
            fs: Math.min(...divs.map(d => parseFloat(getComputedStyle(d.querySelector('b')).fontSize))),
            folga: Math.min(...divs.map(d => { const b = d.querySelector('b'), r = document.createRange(); r.selectNodeContents(b);
              return b.getBoundingClientRect().width - r.getBoundingClientRect().width; }))}; }));
        assert.ok(gs.length > 0, `${onde}: medidores com meta`);
        for(const g of gs){
          assert.equal(g.cols, 3, `${onde} ${g.k}: (a) três faixas no grid, não ${g.cols}`);
          assert.deepEqual(g.display, ['block', 'block', 'block'], `${onde} ${g.k}: (a) caixas não viram linhas`);
          assert.deepEqual(g.rot, ['Meta', 'Real', 'Online'], `${onde} ${g.k}: ordem dos rótulos`);
          assert.deepEqual(g.corte, [], `${onde} ${g.k}: (b) número cortado`);
          // veredito do piso: com dado real a fonte aplicada nunca chega ao mínimo 7
          assert.ok(g.fs >= PISO_REAL, `${onde} ${g.k}: fonte ${g.fs} px abaixo do piso real de ${PISO_REAL} px`);
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${onde}: rolagem lateral`);
        menor = Math.min(menor, ...gs.map(g => g.fs));
        tab.push([largura, lado, dgc ? 'GC.' + dgc : 'BAND', Math.min(...gs.map(g => g.fs)), Math.min(...gs.map(g => g.folga)).toFixed(2)]);
      }
      assert.deepEqual(erros, [], `${largura} ${lado}`);
      await ctx.close();
    }
    console.log(`# Quadro do medidor (dado real), painel ${lado}: menor fonte aplicada pelo encaixa() e menor folga, por largura e escopo`);
    console.log(`# Veredito: menor fonte em TODAS as combinações = ${menor} px (piso real exigido: >= ${PISO_REAL} px; o data-fit-min 7 é só piso de segurança)`);
    console.log('# | Largura | Painel | Escopo | Menor fonte (px) | Menor folga (px) |');
    console.log('# |---|---|---|---|---|');
    for(const l of tab) console.log(`# | ${l.join(' | ')} |`);
  });

  for(const largura of [360, 390, 1000, 1200, 1280, 1440])
  test(`${largura} px, fundos preto e branco${largura >= 1000 ? ', painel aberto e recolhido' : ''}: medidores e gaveta sem corte, sem rolagem lateral nem erro`, async () => {
    for(const tema of ['preta', 'branca']) for(const lado of largura >= 1000 ? ['aberto', 'recolhido'] : ['aberto']){
      const {page, ctx, erros} = await abre(largura, tema);
      for(const e of [{perfil: 'dir'}, {perfil: 'gc', gc: 'G2'}, {perfil: 'gc', gc: 'IT+MO'}]){
        await entra(page, e);
        await vaiAba(page, 'EXEC');
        if(lado === 'recolhido' && !(await page.evaluate(() => document.body.classList.contains('recolhido')))) await page.click('#ladoMenu');
        await page.waitForTimeout(200);
        const onde = `${largura} ${tema} ${lado} ${JSON.stringify(e)}`;
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${onde}: rolagem lateral`);
        const corta = await page.$$eval('#exGauges .gCard:not(.off)', gs => gs.flatMap(g => [...g.querySelectorAll('.gMR b, .gMR small, .gPct, .gPct small')]
          .filter(x => x.scrollWidth > x.clientWidth + 0.5 || x.getBoundingClientRect().right > g.getBoundingClientRect().right + 0.5)
          .map(x => `${g.dataset.k}: ${x.textContent}`)));
        assert.deepEqual(corta, [], `${onde}: medidor cortado`);
        // três caixas lado a lado em qualquer largura (12/11/2026)
        const empilhado = await page.$$eval('#exGauges .gCard:not(.off) .gMR', ms => ms.filter(m =>
          getComputedStyle(m).gridTemplateColumns.trim().split(/\s+/).length !== 3
          || [...m.querySelectorAll(':scope > div')].some(d => getComputedStyle(d).display !== 'block')).length);
        assert.equal(empilhado, 0, `${onde}: quadro empilhado`);
        for(const k of await page.$$eval('#exGauges .gCard[role="button"]', gs => gs.map(g => g.dataset.k))){
          await page.click(`#exGauges .gCard[data-k="${k}"]`);
          await page.waitForTimeout(100);
          assert.deepEqual(await page.evaluate(CAT.CORTES_CAT), [], `${onde} ${k}: texto cortado na gaveta`);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${onde} ${k}: rolagem lateral`);
          await page.keyboard.press('Escape');
        }
      }
      assert.deepEqual(erros, [], `${largura} ${tema} ${lado}`);
      await ctx.close();
    }
  });
});

/* ---------- Back Office (Frente 1) com DADO REAL ----------
   Recontagem INDEPENDENTE (backoffice_invariantes.js: lê o payload.json e o online.json como objetos e soma na mão,
   sem nenhuma função do front) do Real, do Real + Online e do % de cada gerência e de cada categoria, comparada com a
   tela e com o Excel; e a reconciliação da soma das 16 gerências com o card da Diretoria (só aqui: o Back Office
   nunca soma nada). Imprime tabelas-resumo só com totais e códigos de gerência e de rota. */
const LIB_XLSX_REAL = (() => {
  const busca = [path.resolve(FRONT, '..'), ...(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)];
  try { busca.push(execSync('npm root -g', {stdio: ['ignore', 'pipe', 'ignore']}).toString().trim()); } catch(e) { /* sem npm */ }
  try {
    return {arq: require.resolve('exceljs/dist/exceljs.min.js', {paths: busca}),
            mod: require(require.resolve('exceljs', {paths: busca}))};
  } catch(e) { return null; }
})();
// onde ficam os arquivos gerados na conferência (FORA do repositório); BO_SAIDA troca a pasta
const SAIDA_BO = process.env.BO_SAIDA || path.join(require('node:os').tmpdir(), 'drotas-backoffice');

describe('Back Office com dado real (Frente 1)', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const O = JSON.parse(fs.readFileSync(ONLINE, 'utf-8'));
  const GCS = (P.GC_ATIVAS || Object.keys(P.DATA)).filter(g => P.DATA[g]);
  const MATRIZ = ['G1', 'G2', 'G3'].filter(g => P.DATA[g]);

  test('(a) cada gerência e cada categoria: Meta, Real, Real + Online e % da tela = a recontagem independente', async () => {
    const {page, ctx, erros} = await abre(1440);
    const resumo = [];
    // uma gerência sozinha (todas as 16), a MATRIZ e um grupo de duas
    await entra(page, {perfil: 'bo', gc: GCS[0]});
    for(const g of GCS){
      await escopoBo(page, 'gc:' + g);
      await page.waitForFunction(g => document.getElementById('boGc').value === g, 'gc:' + g);
      resumo.push(...await BO_INV.confereBackOffice(page, P, O, [g], `GC.${g}`));
    }
    for(const [chave, gcs] of [['MATRIZ', MATRIZ], ['IT+MO', ['IT', 'MO'].filter(x => P.DATA[x])]]){
      if(gcs.length < 2) continue;
      await escopoBo(page, 'grp:' + chave);
      await page.waitForFunction(v => document.getElementById('boGc').value === v, 'grp:' + chave);
      await BO_INV.confereBackOffice(page, P, O, gcs, chave);
    }
    // tabela-resumo do PR: só totais e códigos de gerência
    const porCat = {};
    for(const r of resumo){
      const c = porCat[r.cat] = porCat[r.cat] || {meta: 0, real: 0, ro: 0, gcs: 0};
      c.meta += r.meta; c.real += r.real; c.ro += r.ro || 0; c.gcs++;
    }
    console.log('# Back Office (dado real): soma das gerências por categoria, recontada do payload e do online');
    console.log('# | Categoria | Gerências | Meta | Real | Real + Online | % |');
    console.log('# |---|---|---|---|---|---|');
    for(const [k, c] of Object.entries(porCat))
      console.log(`# | ${k} | ${c.gcs} | ${Math.round(c.meta)} | ${Math.round(c.real)} | ${Math.round(c.ro)} |`
        + ` ${c.meta ? Math.round(c.real / c.meta * 100) : '—'}% |`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test('(b) a soma das gerências = o card da Diretoria (no Todos a Bordo, a diferença é o Real das rotas só da BAND)', async () => {
    const linhas = BO_INV.reconcilia(P, O, GCS);
    assert.ok(linhas.length >= 15, `categorias reconciliadas: ${linhas.length}`);
    console.log('# Reconciliação (só no teste: o Back Office nunca soma): Σ das 16 gerências x o card da Diretoria');
    console.log('# | Painel | Categoria | Σ gerências (Real) | BAND (Real) | Dif | Rotas só na BAND | Real delas |');
    console.log('# |---|---|---|---|---|---|---|');
    for(const l of linhas){
      const dif = l.realBand - l.real;
      console.log(`# | ${l.grupo} | ${l.cat} | ${Math.round(l.real)} | ${Math.round(l.realBand)} | ${Math.round(dif)}`
        + ` | ${l.fora} | ${Math.round(l.realFora)} |`);
      if(l.grupo === 'INCENTIVO'){
        // a diferença esperada é exatamente o Real das rotas que entram no escopo da BAND e em nenhuma gerência
        assert.ok(BO_INV.perto(dif, l.realFora, 0.05), `${l.cat}: dif ${dif} x Real das rotas só da BAND ${l.realFora}`
          + (l.rotasFora.length ? ` (rotas ${l.rotasFora.join(', ')})` : ''));
      } else {
        assert.ok(BO_INV.perto(l.real, l.realBand, 0.05), `${l.cat}: Real Σ gerências x BAND`);
        assert.ok(BO_INV.perto(l.meta, l.metaBand, 0.05), `${l.cat}: Meta Σ gerências x BAND`);
        if(l.ro != null) assert.ok(BO_INV.perto(l.ro, l.roBand, 0.05), `${l.cat}: Real + Online Σ gerências x BAND`);
      }
    }
  });

  test('(c) Excel: as células do arquivo = a tela, com os números da recontagem',
       {skip: !LIB_XLSX_REAL && 'exceljs não instalado (npm)'}, async () => {
    fs.mkdirSync(SAIDA_BO, {recursive: true});
    const {page, ctx, erros} = await abre(1440);
    await page.route(/cdnjs\.cloudflare\.com/, r => r.fulfill({status: 200, contentType: 'text/javascript',
      body: fs.readFileSync(LIB_XLSX_REAL.arq), headers: {'access-control-allow-origin': '*'}}));
    await entra(page, {perfil: 'bo', gc: GCS[0]});
    const feitos = [];
    for(const [escopo, nivel, nome] of [['gc:' + GCS[0], 'sv', GCS[0]], ['grp:MATRIZ', 'gc', 'MATRIZ']]){
      if(escopo === 'grp:MATRIZ' && MATRIZ.length < 3) continue;
      await escopoBo(page, escopo);
      await page.selectOption('#boNivel', nivel);
      await page.waitForFunction(([e, n]) => document.getElementById('boGc').value === e &&
        document.getElementById('boNivel').value === n, [escopo, nivel]);
      const tela = await page.evaluate(BO_INV.LE_BO);
      const [dl] = await Promise.all([page.waitForEvent('download', {timeout: 120000}), page.click('#boXlsx')]);
      const arq = path.join(SAIDA_BO, dl.suggestedFilename());
      await dl.saveAs(arq);
      feitos.push(arq);
      const dia = await page.evaluate(() => RT.diaArq());
      assert.equal(dl.suggestedFilename(), `BackOffice_${nome}_${dia}.xlsx`);
      const wb = new LIB_XLSX_REAL.mod.Workbook();
      await wb.xlsx.readFile(arq);
      const ws = wb.getWorksheet('Back Office');
      const cab = ws.getRow(1).values.slice(1);
      const esperado = tela.flatMap(t => t.linhas.map(l => ({t, l})));
      assert.equal(ws.rowCount - 1, esperado.length, `${escopo}: uma linha por categoria x unidade`);
      const cel = (i, j) => { const v = ws.getRow(i).getCell(j).value; return v === undefined ? null : v; };
      esperado.forEach(({t, l}, i) => {
        const onde = `${escopo} ${t.k} ${l.nome}`;
        assert.equal(cel(i + 2, 2), t.tit, `${onde}: categoria`);
        assert.equal(cel(i + 2, cab.length - 5), l.nome, `${onde}: unidade`);
        if(l.off) return;
        // Meta, Real e Real + Online do Excel = os valores exatos da linha, arredondados como a tela os mostra
        const [m, re, ro, pct] = [cel(i + 2, cab.length - 4), cel(i + 2, cab.length - 3), cel(i + 2, cab.length - 2),
                                  cel(i + 2, cab.length - 1)];
        for(const [v, x, qual] of [[m, l.meta, 'Meta'], [re, l.real, 'Real'], [ro, l.ro == null ? l.real : l.ro, 'Real + Online']]){
          assert.equal(typeof v, 'number', `${onde}: ${qual} tem de ser número`);
          assert.ok(Math.abs(v - x) <= 0.5, `${onde}: ${qual} ${v} x ${x}`);
        }
        assert.equal(pct, l.dir, `${onde}: %`);
      });
    }
    console.log(`# Arquivos da conferência (fora do repositório): ${feitos.join(' ')}`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  for(const largura of [360, 390, 1000, 1440])
  test(`(d) ${largura} px, fundos preto e branco: sem rolagem lateral da página, sem corte e sem erro`, async () => {
    for(const tema of ['preta', 'branca']){
      const {page, ctx, erros} = await abre(largura, tema);
      await entra(page, {perfil: 'bo', gc: GCS[0]});
      for(const [escopo, nivel] of [['gc:' + GCS[0], 'gc'], ['gc:' + GCS[0], 'sv'], ['gc:' + GCS[0], 'rota'],
                                    ['grp:MATRIZ', 'sv']]){
        if(escopo === 'grp:MATRIZ' && MATRIZ.length < 3) continue;
        await escopoBo(page, escopo);
        await page.selectOption('#boNivel', nivel);
        await page.waitForFunction(([e, n]) => document.getElementById('boGc').value === e &&
          document.getElementById('boNivel').value === n && document.getElementById('boCorpo').innerHTML !== '', [escopo, nivel]);
        const onde = `${largura} ${tema} ${escopo}/${nivel}`;
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 0.5),
          `${onde}: rolagem lateral da página`);
        assert.ok(await page.evaluate(() => [...document.querySelectorAll('.boCat')]
          .every(c => c.scrollWidth <= c.clientWidth + 0.5)), `${onde}: a tabela rola dentro do quadro`);
        const corta = await page.$$eval('#bo .boTab td, #bo .boTab th',
          es => es.filter(e => e.scrollWidth > e.clientWidth + 0.5).length);
        assert.equal(corta, 0, `${onde}: célula cortada`);
      }
      assert.deepEqual(erros, [], `${largura} ${tema}`);
      await ctx.close();
    }
  });

  test('(e) Painel de ritmo da MATRIZ: as páginas de G1, G2 e G3, idênticas às da gerência isolada', async () => {
    if(MATRIZ.length < 3) return;
    const {page, ctx, erros} = await abre(1440);
    await entra(page, {perfil: 'bo', gc: GCS[0]});
    await escopoBo(page, 'grp:MATRIZ');
    await page.waitForFunction(() => document.getElementById('boGc').value === 'grp:MATRIZ');
    const r = await page.evaluate(gcs => {
      const m = montaRitmo(P, BO.escopoRitmo());
      const sep = gcs.flatMap(g => montaRitmo(P, {tipo: 'gc', gcs: [g], nome: g}).paginas);
      return {gcs: m.paginas.map(p => p.gc), n: m.paginas.length, nSep: sep.length,
        iguais: m.paginas.every((p, i) => sep[i] && RT.desenhaPagina(p) === RT.desenhaPagina(sep[i]))};
    }, MATRIZ);
    assert.equal(r.n, r.nSep, 'o mesmo nº de páginas das três gerências isoladas');
    assert.deepEqual([...new Set(r.gcs)], MATRIZ, 'G1, depois G2, depois G3');
    assert.equal(r.iguais, true, 'cada página igual à do Painel de Ritmo da gerência isolada');
    console.log(`# Painel de Ritmo da MATRIZ (dado real): ${r.n} páginas (${MATRIZ.join(' + ')})`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });
});

/* ====================================================================================================
   Caderno de Vendas com dado real (Frente 2) — a aba nova da página do Back Office, no layout em CARTÕES
   (R-BO-07).
   (a)-(j): as invariantes de caderno_invariantes.js (recontagem INDEPENDENTE do payload, sem montaCaderno e sem
   agrega), nas gerências pedidas (G2, AT, GU, RI e PO) e em TODAS as supervisões delas, nas duas visões (GC aberta
   por supervisão e SV aberta por rota): TOTAL na 1ª linha, Neutraliza por último, rótulos com o primeiro nome, tags
   de segmento, situação ATRÁS/NO RITMO pelos valores crus, a quebra em folhas A4 e a geometria (nada cortado, nada
   transbordando, rodapé sem sobrepor cartão). Imprime a tabela do caso-limite (escopo x unidades x altura do
   cartão x cartões por folha). (f): o HTML das folhas com e sem o online.json. (h): 360/390/1000/1440 px nos dois
   fundos. (j): o PDF — a composição (2 + 2N escopos, uma página por folha) e cada célula das páginas igual à da
   tela, folha por folha. (i): antes x depois contra a main anterior a esta etapa — os DOIS arquivos que ela toca
   (js/caderno.js e css/app.css) servidos de lá, com o MESMO payload: Executiva, as 4 abas, cascata, Resumo, Painel
   de Ritmo e a aba "Tabela" do Back Office iguais. (k): a R-BO-12 (27/11/2026) — a supervisão só de rotas
   Neutraliza NÃO tem folha própria (fora do seletor e do PDF), continua sendo a linha "Neutraliza · <rotas>" da
   folha da gerência, e o antes x depois contra a main de então mostra que NENHUM número mudou: nas 16 gerências,
   toda célula da folha da GC e das folhas de SV que continuam é idêntica, e as únicas diferenças são o rótulo da
   coluna "Dia" -> "Meta dia" e a frase do rodapé. Só totais e códigos de gerência, supervisão e rota são impressos.
   ==================================================================================================== */
describe('Caderno de Vendas com dado real (Frente 2)', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const GCS = (P.GC_ATIVAS || Object.keys(P.DATA)).filter(g => P.DATA[g]);
  // as gerências pedidas para esta etapa (G2 tem o Del Valle Frut e a SV.G2.5 só de Neutraliza; RI e PO têm as
  // supervisões de 9 rotas, o caso-limite medido); o que não existir no payload sai da lista
  const ESCOLHIDAS = ['G2', 'AT', 'GU', 'RI', 'PO'].filter(g => GCS.includes(g));
  // a main de antes desta etapa (os dois arquivos que ela toca)
  const REF_PRE_CAD = 'a153450';
  const daMain = (arq, ref) => { try { return execSync(`git show ${ref || REF_PRE_CAD}:frontend/${arq}`,
    {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024}).toString(); }
    catch(e) { return null; } };

  /* PDF de verdade: html2canvas e jsPDF (as versões do CONFIG.CDN) vindos dos pacotes npm, servidos no lugar do
     cdnjs — o mesmo jeito do front.test.js. Sem os pacotes, a parte do PDF é pulada (as capturas continuam). */
  const LIBS_PDF = (() => {
    const busca = [path.resolve(FRONT, '..'), ...(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)];
    try {
      return {html2canvas: require.resolve('html2canvas/dist/html2canvas.min.js', {paths: busca}),
              jspdf: require.resolve('jspdf/dist/jspdf.umd.min.js', {paths: busca})};
    } catch(e) { return null; }
  })();
  const serveLibs = async page => page.route(/cdnjs\.cloudflare\.com/, r => {
    const arq = /html2canvas/.test(r.request().url()) ? LIBS_PDF.html2canvas : LIBS_PDF.jspdf;
    r.fulfill({status: 200, contentType: 'text/javascript', body: fs.readFileSync(arq),
               headers: {'access-control-allow-origin': '*'}});
  });

  const vaiCaderno = async page => {
    await page.click('#boAba-caderno');
    await page.waitForFunction(() => !document.getElementById('cad').hidden &&
      document.getElementById('cadFolhas').innerHTML !== '');
  };
  // a gerência do Caderno segue o filtro do menu do Back Office (o #cadGc fica escondido, 02/12/2026): com o menu,
  // escolhe por ele; front antigo (antes x depois), pelo #cadGc como antes
  const escolhe = async (page, campo, valor) => {
    if(campo === 'cadGc' && await page.$('#bosGcMenu')) await page.selectOption('#bosGcMenu', 'gc:' + valor);
    else await page.selectOption('#' + campo, valor);
    await page.waitForFunction(([c, v]) => document.getElementById(c).value === v, [campo, valor]);
  };

  test('(a)-(j): G2, AT, GU, RI e PO, cada supervisão, contra a recontagem do payload', async () => {
    const {page, ctx, erros} = await abre(1440);
    await entra(page, {perfil: 'bo', gc: GCS[0]});
    await vaiCaderno(page);
    const linhas = [];
    for(const gc of ESCOLHIDAS){
      await escolhe(page, 'cadNivel', 'gc');
      await escolhe(page, 'cadGc', gc);
      linhas.push(await CAD_INV.confereCaderno(page, P, {nivel: 'gc', gc}, `GC.${gc}`, DIR_JS));
      await escolhe(page, 'cadNivel', 'sv');
      const svs = await page.$$eval('#cadSv option', os => os.map(o => o.value));
      // R-BO-12: o seletor traz as supervisões COM FOLHA (sem a das rotas ocultas das EV* e sem a só de Neutraliza)
      assert.deepEqual(svs, CAD_INV.svsComFolha(P, gc), `${gc}: as supervisões do seletor`);
      for(const sv of svs){
        await escolhe(page, 'cadSv', sv);
        linhas.push(await CAD_INV.confereCaderno(page, P, {nivel: 'sv', gc, sv}, sv, DIR_JS));
      }
    }
    assert.deepEqual(erros, []);
    await ctx.close();
    const cab = ['Escopo', 'Unidades', 'Rotas fora das linhas', 'Folhas A4', 'Linhas de cartões', 'Altura do cartão px',
                 'Cartões', 'Células', 'Notas de resíduo', 'Linhas sem o indicador', '% em preto',
                 'Dif: ordem importa', '%: ordem importa', 'Ritmo: ordem importa'];
    console.log(`# Caderno de Vendas em cartões (dado real): ${P.MES_LABEL}, dia útil ${P.DIA_ONTEM}/${P.TOTAL_DIAS_UTEIS}` +
      `${P.FECHAMENTO ? ' (fechamento)' : ''}, pré-venda ${(P.PRE_VENDA || {}).DATA || '—'}`);
    console.log(`# | ${cab.join(' | ')} |`);
    console.log(`# |${cab.map(() => '---').join('|')}|`);
    for(const l of linhas) console.log(`# | ${[l.onde, l.unidades, l.fora, l.folhas, l.grade, l.altCartao, l.cartoes,
      l.celulas, l.notas, l.vazias, l.atras, l.trapDif, l.trapPct, l.trapRitmo].join(' | ')} |`);
    const soma = c => linhas.reduce((a, l) => a + l[c], 0);
    console.log(`# Total: ${soma('celulas')} células conferidas; a ordem do arredondamento muda o número em ` +
      `${soma('trapDif')} Dif, ${soma('trapPct')} % e ${soma('trapRitmo')} Ritmo (R-QLD-15).`);
  });

  test('(f) nada de online: o HTML das folhas é o mesmo com e sem o online.json', async () => {
    const html = [];
    for(const semOnline of [false, true]){
      const troca = semOnline ? {'/data/online.json': () => '{"updatedAt":null,"rotas":{},"clientes":{},"volume":{}}'} : {};
      const {page, ctx, erros} = await abre(1440, undefined, troca);
      await entra(page, {perfil: 'bo', gc: GCS[0]});
      await vaiCaderno(page);
      await escolhe(page, 'cadGc', ESCOLHIDAS[0]);
      html.push(await page.innerHTML('#cadFolhas'));
      assert.deepEqual(erros, [], String(semOnline));
      await ctx.close();
    }
    assert.equal(html[0], html[1], 'o Caderno é matinal: não lê o online.json');
  });

  test('(h) 360, 390, 1000 e 1440 px, nos dois fundos: sem rolagem lateral e sem erro', async () => {
    for(const largura of [360, 390, 1000, 1440]) for(const tema of ['preta', 'branca']){
      const {page, ctx, erros} = await abre(largura, tema);
      await entra(page, {perfil: 'bo', gc: GCS[0]});
      await vaiCaderno(page);
      for(const nivel of ['gc', 'sv']){
        await escolhe(page, 'cadNivel', nivel);
        const r = await page.evaluate(() => ({
          pagina: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          folhas: document.querySelectorAll('.cadFolha').length,
          larguras: [...new Set([...document.querySelectorAll('.cadFolha')].map(f =>
            Math.round(f.getBoundingClientRect().width)))],
          cortada: [...document.querySelectorAll('.cadRola')].some(e => e.clientWidth <= 0),
        }));
        assert.equal(r.pagina, false, `${largura} px ${tema} (${nivel}): rolagem lateral na página`);
        assert.ok(r.folhas >= 2, `${largura} px ${tema} (${nivel}): ${r.folhas} folhas`);
        assert.deepEqual(r.larguras, [794], `${largura} px ${tema} (${nivel}): a folha é uma A4`);
        assert.equal(r.cortada, false, `${largura} px ${tema} (${nivel}): caixa de rolagem da folha`);
      }
      assert.deepEqual(erros, [], `${largura} px ${tema}`);
      await ctx.close();
    }
  });

  /* (j) Caderno em PDF: com o layout em cartões cada folha JÁ é uma página A4 (a quebra é a cada `porFolha`
     cartões). Confere a composição (2 + 2N escopos, na ordem) e — o que de fato importa — que cada célula das
     PÁGINAS é a MESMA célula da tela, folha por folha, na mesma ordem. Imprime a tabela de medição. */
  test('(j) PDF: composição, uma página A4 por folha e as células das páginas iguais às da tela', async () => {
    const {page, ctx, erros} = await abre(1440);
    await entra(page, {perfil: 'bo', gc: GCS[0]});
    await vaiCaderno(page);
    const linhas = [], composicao = [];
    for(const gc of ESCOLHIDAS){
      await escolhe(page, 'cadGc', gc);
      const svs = await page.$$eval('#cadSv option', os => os.map(o => o.value));
      const r = await page.evaluate(() => {
        const {pags, medidas} = CAD.paginas(), n = pags.length, caixa = document.createElement('div');
        document.body.appendChild(caixa);
        const folhas = new Map();
        const paginas = pags.map((pg, i) => {
          caixa.innerHTML = CAD.htmlPagina(pg, i + 1, n);
          const sec = caixa.querySelector('.cadFolha');
          const chave = pg.nivel + '|' + pg.sv + '|' + pg.tipo;
          // cada cartão da página: o item e, por linha, o rótulo da unidade e as células
          const cels = [...sec.querySelectorAll('.cadCart')].map(c => [c.dataset.k,
            ...[...c.querySelectorAll('tbody tr')].map(tr => [...tr.querySelectorAll('th, td')]
              .map(td => td.textContent).join('§'))].join('¶'));
          const f = folhas.get(chave) || {chave, cels: [], notas: [], paginas: 0};
          f.cels.push(...cels);
          f.notas = [...sec.querySelectorAll('.cadNota')].map(d => d.textContent);
          f.paginas++;
          folhas.set(chave, f);
          return {chave, folio: (caixa.querySelector('.cadFolio') || {}).textContent,
            cab: !!sec.querySelector('.cadCab'), th: sec.querySelectorAll('.cadCart:first-child thead th').length,
            logos: sec.querySelectorAll('.cadLogos img').length,
            cartoes: sec.querySelectorAll('.cadCart').length, porFolha: pg.folha.grade.porFolha,
            parte: pg.folha.parte, partes: pg.folha.partes,
            alta: Math.round(caixa.querySelector('.cadPag').getBoundingClientRect().height), alt: pg.alt,
            transborda: sec.getBoundingClientRect().bottom >
              caixa.querySelector('.cadPag').getBoundingClientRect().bottom + 0.5,
            notas: sec.querySelectorAll('.cadNota').length};
        });
        caixa.remove();
        return {n, medidas, paginas, folhas: [...folhas.values()]};
      });
      const esperado = ['gc||vol', 'gc||cob', ...svs.flatMap(sv => ['sv|' + sv + '|vol', 'sv|' + sv + '|cob'])];
      assert.deepEqual(r.folhas.map(f => f.chave), esperado, `${gc}: os 2 + 2N escopos, na ordem`);
      // (k) R-BO-12: 2 + 2 x (supervisões com folha), recontadas do payload; nenhuma folha da só de Neutraliza
      const comp = await CAD_INV.confereComposicaoPdf(page, P, gc, `GC.${gc}`);
      assert.equal(r.folhas.length, 2 + 2 * CAD_INV.svsComFolha(P, gc).length, `${gc}: 2 + 2N conjuntos de folhas`);
      composicao.push(comp);
      r.paginas.forEach((pg, i) => {
        const onde = `${gc} página ${i + 1}/${r.n} (${pg.chave})`;
        assert.ok(pg.cab && pg.th === 8, `${onde}: cabeçalho da folha e as 8 colunas (a R. M.A saiu em 09/12/2026)`);
        assert.equal(pg.logos, 2, `${onde}: as duas logos`);
        assert.equal(pg.folio, `Folha ${i + 1} de ${r.n}`, `${onde}: Folha X de Y`);
        assert.equal(pg.alta, pg.alt, `${onde}: a altura desenhada é a do modelo`);
        if(pg.alt !== 1123) console.log(`# ATENÇÃO ${onde}: página de ${pg.alt} px (um cartão maior que a A4)`);
        assert.equal(pg.transborda, false, `${onde}: transbordou`);
        assert.ok(pg.cartoes > 0 && pg.cartoes <= pg.porFolha,
          `${onde}: ${pg.cartoes} cartões num limite de ${pg.porFolha}`);
        if(pg.parte !== pg.partes) assert.equal(pg.notas, 0, `${onde}: a nota do resíduo só na última folha`);
      });
      // as células das páginas são as MESMAS da tela, folha por folha e na ordem
      for(const f of r.folhas){
        const [nivel, sv] = f.chave.split('|');
        await escolhe(page, 'cadNivel', nivel);
        if(nivel === 'sv') await escolhe(page, 'cadSv', sv);
        const tela = await page.evaluate(CAD_INV.LE_CAD);
        const tipo = f.chave.split('|')[2];
        const naTela = tela.filter(x => x.tipo === tipo).flatMap(x => x.cartoes).map(c => [c.k,
          ...c.linhas.map(l => [l.cod, ...l.cels.map(y => y.txt)].join('§'))].join('¶'));
        assert.deepEqual(f.cels, naTela, `${gc}/${f.chave}: as células do PDF são as da tela`);
        const notasTela = tela.filter(x => x.tipo === tipo).flatMap(x => x.notas);
        assert.deepEqual(f.notas, notasTela, `${gc}/${f.chave}: a nota do resíduo`);
      }
      assert.equal(r.folhas.reduce((a, f) => a + f.paginas, 0), r.n);
      for(const m of r.medidas) linhas.push({gc, ...m});
      linhas.push({gc, tipo: 'TOTAL', escopo: '', alt: '', cartoes: '', linhas: '', porFolha: '', unidades: '',
        parte: '', partes: r.n});
      await escolhe(page, 'cadNivel', 'gc');
    }
    assert.deepEqual(erros, []);
    await ctx.close();
    console.log(`# Caderno em PDF (dado real): A4 retrato 794x1123 px, ${P.MES_LABEL}, dia útil ` +
      `${P.DIA_ONTEM}/${P.TOTAL_DIAS_UTEIS}${P.FECHAMENTO ? ' (fechamento)' : ''}`);
    const cab = ['Gerência', 'Escopo', 'Folha', 'Parte', 'Unidades', 'Linhas de cartões', 'Cartões por folha',
                 'Cartões', 'Altura px'];
    console.log(`# | ${cab.join(' | ')} |`);
    console.log(`# |${cab.map(() => '---').join('|')}|`);
    for(const l of linhas) console.log(`# | ${[l.gc, l.escopo, l.tipo, l.tipo === 'TOTAL' ? l.partes + ' páginas'
      : `${l.parte}/${l.partes}`, l.unidades, l.linhas, l.porFolha, l.cartoes, l.alt].join(' | ')} |`);
    console.log('# Composição (R-BO-12): ' + composicao.map(c => `${c.gc} ${c.svsComFolha} SV com folha, ` +
      `${c.paginas} páginas${c.soNeutraliza ? ` (sem folha: ${c.soNeutraliza})` : ''}`).join('; '));
  });

  /* Capturas e PDFs da etapa dos cartões pela planilha (R-BO-08). As imagens e os PDFs vão para uma pasta FORA do
     repositório (`CAPTURAS_CAD`, ou a pasta temporária do sistema): nada disso é versionado. Além de gravar, o teste
     confere o que importa — sem rolagem lateral, nada cortado (as invariantes de geometria) e nenhum erro no
     console — nas duas larguras pedidas. */
  test('(l) capturas 1440 e 390 px da GC.G2, GC.AT e SV.G2.3, e o PDF da G2 e da AT', async () => {
    const destino = process.env.CAPTURAS_CAD || path.join(require('node:os').tmpdir(), 'caderno-capturas');
    fs.mkdirSync(destino, {recursive: true});
    const alvos = [{gc: 'G2'}, {gc: 'AT'}, {gc: 'G2', sv: 'SV.G2.3'}]
      .filter(a => GCS.includes(a.gc) && (!a.sv || CAD_INV.svsComFolha(P, a.gc).includes(a.sv)));
    const feitas = [];
    for(const larg of [1440, 390]){
      const {page, ctx, erros} = await abre(larg);
      await entra(page, {perfil: 'bo', gc: GCS[0]});
      await vaiCaderno(page);
      for(const a of alvos){
        await escolhe(page, 'cadNivel', 'gc');
        await escolhe(page, 'cadGc', a.gc);
        if(a.sv){ await escolhe(page, 'cadNivel', 'sv'); await escolhe(page, 'cadSv', a.sv); }
        const nome = (a.sv || 'GC.' + a.gc).replace(/[^\w.+-]/g, '_');
        // a folha de Volume e a de Cobertura: uma imagem por FOLHA desenhada
        const folhas = await page.$$('#cadFolhas .cadFolha');
        for(let i = 0; i < folhas.length; i++){
          const t = await folhas[i].evaluate(f => f.dataset.folha + f.dataset.parte);
          const arq = path.join(destino, `${nome}_${t}_${larg}px.png`);
          await folhas[i].screenshot({path: arq});
          feitas.push(path.basename(arq));
        }
        // sem rolagem lateral da PÁGINA e nada cortado nas folhas (as invariantes de geometria)
        const rola = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        assert.equal(rola, false, `${nome} em ${larg}px: a página rolou de lado`);
        for(const g of await page.evaluate(CAD_INV.LE_GEO)){
          assert.deepEqual(g.cortes, [], `${nome} em ${larg}px/${g.tipo}${g.parte}: texto cortado`);
          assert.equal(g.estoura, 0, `${nome} em ${larg}px/${g.tipo}${g.parte}: cartão transbordando`);
        }
      }
      assert.deepEqual(erros, [], `erros no console em ${larg}px`);
      await ctx.close();
    }
    // os PDFs da G2 e da AT, do mesmo jeito que o botão gera (só com os pacotes npm das versões do CONFIG.CDN)
    const pdfs = [];
    for(const gc of (LIBS_PDF ? ['G2', 'AT'] : []).filter(g => GCS.includes(g))){
      const {page, ctx, erros} = await abre(1440);
      await serveLibs(page);
      await entra(page, {perfil: 'bo', gc: GCS[0]});
      await vaiCaderno(page);
      await escolhe(page, 'cadGc', gc);
      const n = await page.evaluate(() => CAD.paginas().pags.length);
      page.on('dialog', d => d.accept());        // só pergunta acima de 12 páginas
      const [baixado] = await Promise.all([page.waitForEvent('download', {timeout: 600000}),
        page.click('#cadPdf')]);
      const arq = path.join(destino, `Caderno_${gc}.pdf`);
      await baixado.saveAs(arq);
      const kb = Math.round(fs.statSync(arq).size / 1024);
      pdfs.push(`${path.basename(arq)} (${n} páginas, ${kb} KB)`);
      assert.deepEqual(erros, [], `erros no console ao gerar o PDF da ${gc}`);
      await ctx.close();
    }
    console.log(`# Caderno pela planilha — capturas em ${destino}: ${feitas.length} imagens ` +
      `(${feitas.join(', ')}); PDFs: ${LIBS_PDF ? pdfs.join('; ') : 'pulados (html2canvas/jspdf não instalados)'}.`);
  });

  test('(i) antes x depois: painel, Resumo, Painel de Ritmo e a aba "Tabela" do Back Office iguais à main', async () => {
    const velhos = {'/js/caderno.js': daMain('js/caderno.js'), '/css/app.css': daMain('css/app.css')};
    for(const [k, v] of Object.entries(velhos)) assert.ok(v, `não achei ${k} em ${REF_PRE_CAD}`);
    const troca = Object.fromEntries(Object.entries(velhos).map(([k, v]) => [k, () => v]));
    const novo = await abre(1440), velho = await abre(1440, undefined, troca);
    const vistos = [];
    // painel: Diretoria "Todas", uma gerência pelo filtro e uma supervisão
    for(const quem of [{perfil: 'dir'}, {perfil: 'gc', gc: GCS[0]}]){
      for(const {page} of [novo, velho]) await entra(page, quem);
      const onde = quem.perfil === 'dir' ? 'Diretoria' : `GC.${quem.gc}`;
      assert.equal(await execHtml(novo.page), await execHtml(velho.page), `${onde}: Executiva`);
      for(const aba of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        for(const {page} of [novo, velho]) await page.evaluate(a => {
          const t = document.querySelector(`.tab[data-g="${a}"]`);
          if(t && !t.hidden && !t.classList.contains('on')) t.click();
        }, aba);
        assert.equal(await novo.page.innerHTML('#abaTopo'), await velho.page.innerHTML('#abaTopo'), `${onde} ${aba}: cabeçalho`);
        assert.equal(await novo.page.innerHTML('#lista'), await velho.page.innerHTML('#lista'), `${onde} ${aba}: cards`);
        // cascata do 1º card da aba
        const k = await novo.page.evaluate(() => (document.querySelector('#lista .ind[data-k]') || {dataset: {}}).dataset.k);
        if(k){
          for(const {page} of [novo, velho]){
            await page.click(`#lista .ind[data-k="${k}"]`);
            await page.waitForFunction(() => document.getElementById('drw').classList.contains('on'));
          }
          assert.equal(await novo.page.innerHTML('#dCorpo'), await velho.page.innerHTML('#dCorpo'), `${onde} ${aba}: cascata`);
          for(const {page} of [novo, velho]){
            await page.keyboard.press('Escape');
            await page.waitForFunction(() => !document.getElementById('drw').classList.contains('on'));
          }
        }
        vistos.push(`${onde} ${aba}`);
      }
      // Resumo de vendas
      for(const {page} of [novo, velho]) await page.click('#btnResumo');
      assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo`);
      for(const {page} of [novo, velho]) await page.click('#rsVoltar');
      // Painel de Ritmo: o HTML da 1ª página do escopo (o PDF é essa página fotografada)
      const pg = p => p.evaluate(() => RT.desenhaPagina(montaRitmo(P, RT.escopoRitmo()).paginas[0]));
      assert.equal(await pg(novo.page), await pg(velho.page), `${onde}: Painel de Ritmo`);
      vistos.push(`${onde} Resumo+Ritmo`);
    }
    // Back Office, aba "Tabela": os filtros e o corpo, em três escopos x três níveis
    for(const {page} of [novo, velho]) await entra(page, {perfil: 'bo', gc: GCS[0]});
    for(const escopo of ['gc:' + GCS[0], 'gc:G2', 'grp:MATRIZ']) for(const nivel of ['gc', 'sv', 'rota']){
      for(const {page} of [novo, velho]){
        await escopoBo(page, escopo);
        await page.selectOption('#boNivel', nivel);
        await page.waitForFunction(([e, n]) => document.getElementById('boGc').value === e &&
          document.getElementById('boNivel').value === n && document.getElementById('boCorpo').innerHTML !== '', [escopo, nivel]);
      }
      assert.equal(await novo.page.innerHTML('#boCorpo'), await velho.page.innerHTML('#boCorpo'),
        `Back Office ${escopo}/${nivel}: tabela`);
      assert.equal(await novo.page.evaluate(() => document.querySelector('#bo .boFiltros').outerHTML),
        await velho.page.evaluate(() => document.querySelector('#bo .boFiltros').outerHTML),
        `Back Office ${escopo}/${nivel}: filtros`);
      assert.equal(await novo.page.textContent('#boEsc'), await velho.page.textContent('#boEsc'),
        `Back Office ${escopo}/${nivel}: cabeçalho`);
      vistos.push(`BO ${escopo}/${nivel}`);
    }
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois contra ${REF_PRE_CAD.slice(0, 7)}: ${vistos.length} telas iguais — ${vistos.join(', ')}`);
  });

  /* (k) R-BO-12 (27/11/2026): o antes x depois contra a main de ANTES desta etapa (o merge do #68), com o MESMO
     payload, servindo dela o caderno.js e o app.css. NENHUM número muda: nas 16 gerências, cada célula da folha
     da GC (Volume e Cobertura) e das folhas de SV que CONTINUAM é idêntica, com a mesma unidade e a mesma ordem.
     As ÚNICAS diferenças permitidas: o rótulo da coluna "Dia" -> "Meta dia" e a frase do rodapé (saiu a definição
     "Dia = meta do dia"). Mais: as folhas que SAEM são exatamente as das supervisões só de Neutraliza, e a linha
     "Neutraliza · <rotas>" continua a última de cada cartão da folha da gerência, com os mesmos números. */
  const REF_PRE_NEU = 'cd15079';
  test('(k) antes x depois: toda célula igual nas 16 gerências; muda só o rótulo da coluna e o rodapé', async () => {
    const velhos = {'/js/caderno.js': daMain('js/caderno.js', REF_PRE_NEU),
                    '/css/app.css': daMain('css/app.css', REF_PRE_NEU)};
    for(const [k, v] of Object.entries(velhos)) assert.ok(v, `não achei ${k} em ${REF_PRE_NEU}`);
    const troca = Object.fromEntries(Object.entries(velhos).map(([k, v]) => [k, () => v]));
    const novo = await abre(1440), velho = await abre(1440, undefined, troca);
    for(const {page} of [novo, velho]){ await entra(page, {perfil: 'bo', gc: GCS[0]}); await vaiCaderno(page); }
    /* As DEFINIÇÕES do rodapé (a frase fixa), sem as notas do resíduo que vêm concatenadas depois dela: as notas
       são comparadas cartão por cartão acima, e a ORDEM delas segue a ordem dos cartões, que a planilha mudou de
       propósito. Também dedupe: a frase se repete em cada folha, e o nº de folhas mudou. */
    const leDef = async pg => [...new Set((await pg.evaluate(() =>
      [...document.querySelectorAll('.cadFolha .cadDef span:first-child')].map(x => x.textContent)))
      .map(t => t.split('todos os selos.')[0] + 'todos os selos.'))];
    let celulas = 0, escopos = 0, folhasSaem = [];
    const linhas = [], saiuCartao = new Set();
    /* chaves que a planilha traz como ITEM (fonte itv/itc/itf) e chaves que ela traz do PAINEL: um mesmo
       nome pode ser os dois (POWERADE é cobertura no painel e volume na planilha), então a interseção do
       antes x depois usa as do painel. */
    const PL_REAL = CAD_INV.lePlanilha(DIR_JS);
    const ITENS_PL = new Set(PL_REAL.itens.filter(l => l.fonte !== 'ind').map(l => l.chave));
    const PAINEL_PL = new Set(PL_REAL.itens.filter(l => l.fonte === 'ind').map(l => l.chave));
    for(const gc of GCS){
      // as supervisões que continuam (recontadas do payload) e as que saem
      const comFolha = CAD_INV.svsComFolha(P, gc), neutras = CAD_INV.svsSoNeutraliza(P, gc);
      const svsVelho = await (async () => { await escolhe(velho.page, 'cadGc', gc);
        await escolhe(velho.page, 'cadNivel', 'sv');
        return velho.page.$$eval('#cadSv option', os => os.map(o => o.value)); })();
      await escolhe(novo.page, 'cadGc', gc);
      await escolhe(novo.page, 'cadNivel', 'sv');
      const svsNovo = await novo.page.$$eval('#cadSv option', os => os.map(o => o.value));
      assert.deepEqual(svsNovo, comFolha, `${gc}: as supervisões do seletor`);
      assert.deepEqual(svsVelho.filter(sv => !neutras.includes(sv)), svsNovo,
        `${gc}: o seletor perdeu exatamente as supervisões só de Neutraliza`);
      for(const sv of neutras) assert.ok(svsVelho.includes(sv), `${gc}: ${sv} estava no seletor da main`);
      folhasSaem.push(...neutras.map(sv => `${gc}/${sv}`));
      // os escopos: a folha da GC e as folhas de SV que continuam
      for(const e of [{nivel: 'gc'}, ...comFolha.map(sv => ({nivel: 'sv', sv}))]){
        escopos++;
        for(const {page} of [novo, velho]){
          await escolhe(page, 'cadNivel', e.nivel);
          if(e.sv) await escolhe(page, 'cadSv', e.sv);
        }
        const [a2, b2] = [await velho.page.evaluate(CAD_INV.LE_CAD), await novo.page.evaluate(CAD_INV.LE_CAD)];
        const onde = `${gc}${e.sv ? '/' + e.sv : ''}`;
        /* Desde 30/11/2026 a planilha de segmentação decide QUAIS cartões a folha tem (R-BO-08): a lista, a
           posição, os selos e o nº de folhas mudam de propósito. O que este antes x depois trava é que o NÚMERO
           de um cartão que CONTINUA não mudou: a comparação é por CHAVE, só dos cartões que vêm do painel e
           existem nos dois lados, e o teste ainda diz quais saíram e quais entraram. */
        const q = onde;
        assert.deepEqual([b2[0].titulo, b2[0].escopo, b2[0].pace, b2[0].apoio],
          [a2[0].titulo, a2[0].escopo, a2[0].pace, a2[0].apoio], `${q}: o cabeçalho da 1ª folha`);
        for(const tipo of ['vol', 'cob']){
          const fa = a2.filter(x => x.tipo === tipo), fb = b2.filter(x => x.tipo === tipo);
          assert.ok(fa.length && fb.length, `${q}/${tipo}: a folha existe nos dois lados`);
          // a ÚNICA diferença das colunas: o rótulo da coluna da meta do dia
          // e, desde 09/12/2026, a R. M.A, que saiu
          assert.deepEqual(fb[0].colunas, fa[0].colunas.filter(c => c !== 'R. M.A').map(c => c === 'Dia' ? 'Meta dia' : c), `${q}: as colunas`);
          const ind = cs => cs.filter(c => !ITENS_PL.has(c.k) || PAINEL_PL.has(c.k));
          const mapa = cs => Object.fromEntries(cs.map(c => [c.k, c]));
          const antes = mapa(fa.flatMap(x => x.cartoes)), depois = mapa(ind(fb.flatMap(x => x.cartoes)));
          const comuns = Object.keys(antes).filter(k => depois[k]);
          assert.ok(comuns.length, `${q}/${tipo}: algum cartão do painel continua`);
          for(const k of Object.keys(antes)) if(!depois[k]) saiuCartao.add(`${tipo}/${k}`);
          for(const k of comuns){
            const ca = antes[k], cb = depois[k];
            // o rótulo, a tag, a situação e o % são os mesmos; o SELO mudou de propósito (agora é o programa)
            assert.deepEqual([cb.rotulo, cb.tag, cb.situacao, cb.pct], [ca.rotulo, ca.tag, ca.situacao, ca.pct],
              `${q}/${tipo}/${k}: título e situação`);
            assert.deepEqual(cb.linhas.map(l => l.cod), ca.linhas.map(l => l.cod), `${q}/${tipo}/${k}: as unidades`);
            ca.linhas.forEach((la, z) => {
              const lb = cb.linhas[z];
              assert.deepEqual([lb.tot, lb.neutraliza, lb.semMeta, lb.atras],
                [la.tot, la.neutraliza, la.semMeta, la.atras], `${q}/${tipo}/${k}/${la.cod}: a linha`);
              // a 1ª célula da main era a R. M.A, que saiu em 09/12/2026
              assert.deepEqual(lb.cels.map(x => x.txt), la.cels.slice(1).map(x => x.txt),
                `${q}/${tipo}/${k}/${la.cod}: as células`);
              celulas += la.cels.length - 1;
            });
            // a nota do resíduo daquele cartão continua, com o mesmo texto
            const notasB = fb.flatMap(x => x.notas);
            for(const nt of fa.flatMap(x => x.notas))
              if(nt.startsWith(ca.rotulo + ' · ')) assert.ok(notasB.includes(nt), `${q}/${tipo}/${k}: "${nt}"`);
          }
        }
        // o rodapé: só saiu a definição da coluna da meta do dia
        /* o rodapé repete as MESMAS definições em cada folha, e o nº de folhas mudou (a Cobertura da mista tem
           17 cartões = 2 folhas): a comparação é do CONJUNTO de definições, não da lista posicional */
        const [da, db] = [await leDef(velho.page), await leDef(novo.page)];
        assert.deepEqual(db, da.map(t => CAD_INV.semRmaHtml(t.replace('Dia = meta do dia · ', ''))),
          `${onde}: as definições do rodapé (e, desde 09/12/2026, sem a R. M.A e com a Pré-v. do PR #78)`);
        for(const t of db) assert.ok(!/Dia = meta do dia/.test(t), `${onde}: o rodapé ainda define a Dia`);
      }
      // a linha "Neutraliza · <rotas>" continua a última de cada cartão da folha da gerência
      if(neutras.length){
        await escolhe(novo.page, 'cadNivel', 'gc');
        const f = await novo.page.evaluate(CAD_INV.LE_CAD);
        for(const c of f[0].cartoes){
          const u = c.linhas[c.linhas.length - 1];
          assert.ok(/^Neutraliza · /.test(u.cod), `${gc}/${c.k}: a última linha é "${u.cod}"`);
          assert.equal(u.neutraliza, true, `${gc}/${c.k}: a classe da linha Neutraliza`);
        }
      }
      linhas.push({gc, antes: svsVelho.length, depois: svsNovo.length, saiu: neutras.join(', ') || '—'});
    }
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Caderno (R-BO-12) antes x depois contra ${REF_PRE_NEU}: ${celulas} células comparadas em ` +
      `${escopos} escopos das ${GCS.length} gerências — todas idênticas; ${folhasSaem.length} supervisões ` +
      `perderam a folha (${folhasSaem.join(', ')}). Cartões do painel que a planilha tirou de alguma folha: ` +
      `${[...saiuCartao].sort().join(', ') || 'nenhum'}.`);
    const cab = ['Gerência', 'SVs com folha antes', 'depois', 'Supervisões que saíram'];
    console.log(`# | ${cab.join(' | ')} |`);
    console.log(`# |${cab.map(() => '---').join('|')}|`);
    for(const l of linhas) console.log(`# | ${[l.gc, l.antes, l.depois, l.saiu].join(' | ')} |`);
  });
});

/* =====================================================================
   Caderno do VENDEDOR com dado real (PN-78; R-BO-09, R-BO-10): a folha A4 paisagem da rota, no nível Vendedor da
   aba Caderno. (1) cada célula do placar = a da linha da rota no cartão da folha da supervisão (lida da TELA) e
   Meta/Real recontados do payload; (2) com a CADERNO_CLIENTES: clientes, VENDER, POSITIVAR e positivado / total
   recontados (caderno_vendedor_invariantes.js, sem montaCadernoVendedor nem agrega), ≤ máximo por folha e folhas
   pares; (3) sem a chave (fechamento): a frase de indisponível e nenhum cliente; (4) 360/390/1000/1440 px sem
   rolagem lateral da página, nada cortado e nenhum erro no console. E o antes x depois contra a main (a070d16): o
   Caderno de GC e de SV das 16 gerências, a aba Tabela, a Executiva e os cards idênticos.
   Só códigos de rota, contagens e totais no relatório: nunca nome de cliente nem de pessoa.
   ===================================================================== */
const CV_INV = require('./caderno_vendedor_invariantes.js');
describe('Caderno do vendedor com dado real (PN-78)', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const GCS = (P.GC_ATIVAS || Object.keys(P.DATA)).filter(g => P.DATA[g]);
  const ESCOLHIDAS = ['G2', 'AT', 'GU', 'RI', 'PO'].filter(g => GCS.includes(g));
  const PL = CAD_INV.lePlanilha(DIR_JS), PLCV = CV_INV.lePlanilhaCv(DIR_JS), ROT = CV_INV.rotulos(DIR_JS);
  const MAX = CV_INV.maxClientes(DIR_JS), MAX_VERSO = CV_INV.maxClientesVerso(DIR_JS);
  const REF = 'a070d16';
  const daMain2 = arq => { try { return execSync(`git show ddb5710:frontend/${arq}`, {cwd: path.resolve(FRONT, '..'),
    stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024}).toString(); } catch(e) { return null; } };
  const daMain = arq => { try { return execSync(`git show ${REF}:frontend/${arq}`, {cwd: path.resolve(FRONT, '..'),
    stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024}).toString(); } catch(e) { return null; } };
  // a gerência do Caderno segue o filtro do menu do Back Office (o #cadGc fica escondido, 02/12/2026): com o menu,
  // escolhe por ele; front antigo (antes x depois), pelo #cadGc como antes
  const escolhe = async (page, campo, valor) => {
    if(campo === 'cadGc' && await page.$('#bosGcMenu')) await page.selectOption('#bosGcMenu', 'gc:' + valor);
    else await page.selectOption('#' + campo, valor);
    await page.waitForFunction(([c, v]) => document.getElementById(c).value === v, [campo, valor]);
  };
  const vaiCaderno = async page => {
    await page.click('#boAba-caderno');
    await page.waitForFunction(() => !document.getElementById('cad').hidden &&
      document.getElementById('cadFolhas').innerHTML !== '');
  };
  const svsComPagina = gc => CAD_INV.svsComFolha(P, gc).filter(sv =>
    Object.keys(P.DATA[gc][sv]).some(r => ((PLCV.escoposRota || {})[r] || {}).pagina === true));
  const rotasComPagina = (gc, sv) => Object.keys(P.DATA[gc][sv])
    .filter(r => ((PLCV.escoposRota || {})[r] || {}).pagina === true && !CAD_INV.ehVirtual(P, r)).sort(CAD_INV.ordemNatural);

  test('(1)-(3): G2, AT, GU, RI e PO — cada rota com página de uma supervisão de cada', async () => {
    const {page, ctx, erros} = await abre(1440);
    await entra(page, {perfil: 'bo', gc: GCS[0]});
    await vaiCaderno(page);
    const linhas = [];
    for(const gc of ESCOLHIDAS){
      const sv = svsComPagina(gc)[0];
      if(!sv) continue;
      await escolhe(page, 'cadGc', gc);
      await escolhe(page, 'cadNivel', 'sv');
      await escolhe(page, 'cadSv', sv);
      const rotas = rotasComPagina(gc, sv), cards = {};
      for(const r of rotas) cards[r] = await page.evaluate(CV_INV.LE_SV_ROTA, r);
      await escolhe(page, 'cadNivel', 'cv');
      assert.deepEqual(await page.$$eval('#cadRota option', os => os.map(o => o.value)), rotas, `${sv}: rotas com página`);
      for(const r of rotas){
        await escolhe(page, 'cadRota', r);
        await page.waitForFunction(r => document.querySelector('#cadFolhas .cadCv') &&
          [...document.querySelectorAll('#cadFolhas .cadCv')].every(f => f.dataset.rota === r), r);
        const folhas = await page.evaluate(CV_INV.LE_CV);
        linhas.push(CV_INV.confereRota(P, PL, PLCV, ROT, gc, sv, r, folhas, cards[r], MAX, MAX_VERSO));
        assert.deepEqual(await page.evaluate(CV_INV.GEO_CV), [], `${r}: geometria`);
      }
    }
    assert.ok(linhas.length >= ESCOLHIDAS.length, `rotas conferidas: ${linhas.length}`);
    console.log(`# Caderno do vendedor (dado real): ${P.MES_LABEL}, ${P.FECHAMENTO ? 'FECHAMENTO' : 'dia útil ' + P.DIA_ONTEM}` +
      `, CADERNO_CLIENTES ${P.CADERNO_CLIENTES ? 'presente' : 'AUSENTE'}, GERENTE_NOMES ${P.GERENTE_NOMES ? 'presente' : 'ausente'}`);
    console.log('# | rota | gc | sv | segmento | itens | células = folha da SV | Meta/Real recontados | clientes | folhas | verso |');
    console.log('# |---|---|---|---|---|---|---|---|---|---|');
    for(const l of linhas) console.log(`# | ${[l.rota, l.gc, l.sv, l.segmento, l.itens, l.celulasSv, l.celulasRec,
      l.clientes, l.folhas, l.verso].join(' | ')} |`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test('(4) 360, 390, 1000 e 1440 px: sem rolagem lateral da página, nada cortado, sem erro', async () => {
    const gc = ESCOLHIDAS[0], sv = svsComPagina(gc)[0], r = rotasComPagina(gc, sv)[0];
    for(const largura of [360, 390, 1000, 1440]){
      const {page, ctx, erros} = await abre(largura);
      await entra(page, {perfil: 'bo', gc});
      await vaiCaderno(page);
      await escolhe(page, 'cadGc', gc);
      await escolhe(page, 'cadNivel', 'cv');
      await escolhe(page, 'cadSv', sv);
      await escolhe(page, 'cadRota', r);
      const rola = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      assert.equal(rola, false, `${largura} px: rolagem lateral na página`);
      assert.deepEqual(await page.evaluate(CV_INV.GEO_CV), [], `${largura} px`);
      assert.deepEqual(erros, [], String(largura));
      await ctx.close();
    }
  });

  test('(5) composição do PDF (sem gerar o arquivo): rota, supervisão e gerência, cada rota com número par de folhas', async () => {
    const {page, ctx, erros} = await abre(1440);
    await entra(page, {perfil: 'bo', gc: ESCOLHIDAS[0]});
    await vaiCaderno(page);
    const linhas = [];
    for(const gc of ESCOLHIDAS){
      const sv = svsComPagina(gc)[0];
      if(!sv) continue;
      await escolhe(page, 'cadGc', gc);
      await escolhe(page, 'cadNivel', 'cv');
      await escolhe(page, 'cadSv', sv);
      const r = await page.evaluate(() => Object.fromEntries(['rota', 'sv', 'gc'].map(t => {
        const fs = CV.paginas(P, t, CAD.escopoCaderno());
        const porRota = {};
        for(const f of fs) porRota[f.rota] = (porRota[f.rota] || 0) + 1;
        return [t, {paginas: fs.length, rotas: Object.keys(porRota), pares: Object.values(porRota).every(n => n % 2 === 0)}];
      })));
      const esperadas = CAD_INV.svsComFolha(P, gc).flatMap(s => rotasComPagina(gc, s));
      assert.deepEqual(r.gc.rotas, esperadas, `${gc}: as rotas da gerência, na ordem da tela`);
      assert.deepEqual(r.sv.rotas, rotasComPagina(gc, sv), `${sv}: as rotas da supervisão`);
      for(const t of ['rota', 'sv', 'gc']) assert.ok(r[t].pares, `${gc}/${t}: número par de folhas por rota`);
      linhas.push([gc, sv, r.rota.paginas, r.sv.paginas, r.gc.rotas.length, r.gc.paginas]);
    }
    console.log('# | gerência | supervisão | páginas da rota | páginas da SV | rotas da GC | páginas da GC |');
    console.log('# |---|---|---|---|---|---|');
    for(const l of linhas) console.log(`# | ${l.join(' | ')} |`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  /* (7) geometria em TODAS as rotas com página das 16 gerências (nada cortado, nada fora da folha, cliente nunca
     mais alto que o previsto, letra >= 6,5 px) e as invariantes da folha (sem a comparação célula a célula com a SV,
     que o (1) já faz por amostra): só contagens */
  test('(7) todas as rotas com página das 16 gerências: geometria e invariantes da folha', async () => {
    const {page, ctx, erros} = await abre(1440);
    await entra(page, {perfil: 'bo', gc: GCS[0]});
    await vaiCaderno(page);
    let n = 0, folhas = 0;
    for(const gc of GCS){
      await escolhe(page, 'cadGc', gc);
      await escolhe(page, 'cadNivel', 'cv');
      for(const sv of svsComPagina(gc)){
        await escolhe(page, 'cadSv', sv);
        for(const r of rotasComPagina(gc, sv)){
          await escolhe(page, 'cadRota', r);
          await page.waitForFunction(r => document.querySelector('#cadFolhas .cadCv') &&
            [...document.querySelectorAll('#cadFolhas .cadCv')].every(f => f.dataset.rota === r), r);
          const fl = await page.evaluate(CV_INV.LE_CV);
          CV_INV.confereRota(P, PL, PLCV, ROT, gc, sv, r, fl, {}, MAX, MAX_VERSO);
          assert.deepEqual(await page.evaluate(CV_INV.GEO_CV), [], `${r}: geometria`);
          n++; folhas += fl.length;
        }
      }
    }
    console.log(`# Caderno do vendedor (dado real): ${n} rotas com página, ${folhas} folhas, nada cortado`);
    assert.ok(n > 100, `rotas: ${n}`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  /* (8) carteira SIMULADA sobre o payload real (só no teste; a tela real nunca mostra valor simulado): agendas e
     nomes reais, VENDER com todos os itens e POSITIVAR cheio alternados — o pior caso. Nada cortado, nada fora da
     folha, ≤ máximo de clientes, folhas pares e os clientes da agenda todos lá, em G2, GU, RI e PO. */
  test('(8) carteira simulada (pior caso) sobre agendas e nomes reais: geometria, quebra e verso', async () => {
    const Q = CV_INV.carteiraSimulada(P);
    const {page, ctx, erros} = await abre(1440, undefined, {'/data/payload.json': () => JSON.stringify(Q)});
    await entra(page, {perfil: 'bo', gc: GCS[0]});
    await vaiCaderno(page);
    const linhas = [];
    for(const gc of ['G2', 'GU', 'RI', 'PO'].filter(g => GCS.includes(g))){
      await escolhe(page, 'cadGc', gc);
      await escolhe(page, 'cadNivel', 'cv');
      for(const sv of svsComPagina(gc)){
        await escolhe(page, 'cadSv', sv);
        for(const r of rotasComPagina(gc, sv)){
          await escolhe(page, 'cadRota', r);
          await page.waitForFunction(r => document.querySelector('#cadFolhas .cadCv') &&
            [...document.querySelectorAll('#cadFolhas .cadCv')].every(f => f.dataset.rota === r), r);
          const fl = await page.evaluate(CV_INV.LE_CV);
          const c = CV_INV.confereRota(Q, PL, PLCV, ROT, gc, sv, r, fl, {}, MAX, MAX_VERSO);
          assert.deepEqual(await page.evaluate(CV_INV.GEO_CV), [], `${r}: geometria`);
          const porFolha = fl.filter(f => !f.vazio).map(f => (f.verso ? 'v' : '') + f.clientes.length);
          linhas.push([gc, r, c.clientes, porFolha.join('+'), fl.length]);
        }
      }
    }
    console.log('# Carteira simulada (pior caso) sobre o payload real: | gerência | rota | clientes | por folha | folhas |');
    const maior = [...linhas].sort((a, b) => b[2] - a[2]).slice(0, 8);
    for(const l of maior) console.log(`# | ${l.join(' | ')} |`);
    console.log(`# ${linhas.length} rotas, ${linhas.reduce((a, l) => a + l[4], 0)} folhas, nada cortado`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  /* (9) PV e segmento na carteira; frente e verso (04/12/2026): antes x depois contra a main de antes da etapa
     (REF_PRE_VERSO), com o MESMO payload (o real com a carteira simulada, pior caso e típica: a chave real ainda não
     existe no payload da main). Em todas as rotas com página de G2, AT, GU, RI e PO: os clientes (por PV, comparados
     por dentro) e os números de cada um iguais nas duas versões, só redistribuídos nas folhas; o placar da frente = o
     de hoje; as folhas de GC e SV iguais (HTML). Imprime só códigos de rota e contagens. */
  const REF_PRE_VERSO = 'ddb5710';
  test(`(9) PV e segmento; frente e verso: antes x depois contra a main ${REF_PRE_VERSO} (carteira simulada)`, async t => {
    const antesCv = daMain2('js/caderno_vendedor.js'), antesCss = daMain2('css/app.css'), antesCad = daMain2('js/caderno.js');
    if(antesCv == null || antesCss == null || antesCad == null) return t.skip(`sem o commit ${REF_PRE_VERSO}`);
    // o caderno.js da mesma época vai junto: o placar de lá copia as células do cartão com a R. M.A (saiu em 09/12/2026)
    const ANTES = {'/js/caderno_vendedor.js': () => antesCv, '/css/app.css': () => antesCss, '/js/caderno.js': () => antesCad};
    const tabela = [];
    for(const [nome, Q] of [['pior', CV_INV.carteiraSimulada(P)], ['tipica', CV_INV.carteiraTipica(P)]]){
      const fotos = [];
      for(const troca of [{}, ANTES]){
        const {page, ctx, erros} = await abre(1440, undefined, {...troca, '/data/payload.json': () => JSON.stringify(Q)});
        await entra(page, {perfil: 'bo', gc: ESCOLHIDAS[0]});
        await vaiCaderno(page);
        const out = {rotas: {}, html: {}};
        for(const gc of ESCOLHIDAS){
          await escolhe(page, 'cadGc', gc);
          await escolhe(page, 'cadNivel', 'gc');
          out.html[gc] = await page.innerHTML('#cadFolhas');
          await escolhe(page, 'cadNivel', 'sv');
          for(const sv of await page.$$eval('#cadSv option', os => os.map(o => o.value))){
            await escolhe(page, 'cadSv', sv);
            out.html[sv] = await page.innerHTML('#cadFolhas');
          }
          await escolhe(page, 'cadNivel', 'cv');
          for(const sv of svsComPagina(gc)){
            await escolhe(page, 'cadSv', sv);
            for(const r of rotasComPagina(gc, sv)){
              await escolhe(page, 'cadRota', r);
              await page.waitForFunction(r => document.querySelector('#cadFolhas .cadCv') &&
                [...document.querySelectorAll('#cadFolhas .cadCv')].every(f => f.dataset.rota === r), r);
              const fl = await page.evaluate(CV_INV.LE_CV);
              if(!fotos.length){
                CV_INV.confereRota(Q, PL, PLCV, ROT, gc, sv, r, fl, {}, MAX, MAX_VERSO);
                assert.deepEqual(await page.evaluate(CV_INV.GEO_CV), [], `${nome}/${r}: geometria`);
              }
              out.rotas[r] = {gc, folhas: fl.length, frente: fl.filter(f => !f.verso && !f.vazio).map(f => f.clientes.length),
                verso: fl.filter(f => f.verso && !f.vazio).map(f => f.clientes.length),
                placar: fl[0].placar, placarCols: fl[0].placarCols, clientes: fl.flatMap(f => f.clientes.map(({id, ...c}) => c))};
            }
          }
        }
        assert.deepEqual(erros, [], nome);
        fotos.push(out);
        await ctx.close();
      }
      const [dep, ant] = fotos;
      assert.deepEqual(Object.keys(dep.html), Object.keys(ant.html));
      // a R. M.A saiu em 09/12/2026: as folhas dos dois lados passam por CAD_INV.semRmaHtml
      for(const k of Object.keys(ant.html)) assert.equal(CAD_INV.semRmaHtml(dep.html[k]), CAD_INV.semRmaHtml(ant.html[k]),
        `${nome}: folha de ${k} igual`);
      assert.deepEqual(Object.keys(dep.rotas), Object.keys(ant.rotas), `${nome}: as mesmas rotas`);
      for(const r of Object.keys(ant.rotas)){
        const a = ant.rotas[r], d = dep.rotas[r];
        // por dentro: a sequência de PVs e os números de cada cliente (VENDER, POSITIVAR, positivado / total, B2B)
        assert.deepEqual(d.clientes, a.clientes, `${nome}/${r}: clientes e números iguais`);
        // a posição da R. M.A no placar da main sai do próprio cabeçalho dele; na linha "sem meta" (1ª célula '#', que
        // cobre as 5 primeiras colunas) ela fica 4 posições antes
        const m = ((a.placarCols || [])[0] || []).indexOf('R. M.A');
        assert.ok(m >= 0, `${nome}/${r}: a main tinha a R. M.A no placar`);
        const tiraMa = cels => cels.filter((_, i) => i !== (String(cels[0]).startsWith('#') ? m - 4 : m));
        assert.deepEqual(d.placar, a.placar.map(l => ({...l, cels: tiraMa(l.cels)})), `${nome}/${r}: o placar da frente = o de hoje`);
        tabela.push([nome, a.gc, r, a.clientes.length, a.folhas, d.folhas, d.frente.join('+') + (d.verso.length ? ' | ' + d.verso.join('+') : '')]);
      }
    }
    console.log('# | carteira | gerência | rota | clientes | folhas antes | folhas depois | frente(s) | verso(s) |');
    console.log('# |---|---|---|---|---|---|---|');
    for(const l of tabela) console.log(`# | ${l.join(' | ')} |`);
    for(const nome of ['pior', 'tipica']){
      const ls = tabela.filter(l => l[0] === nome);
      console.log(`# ${nome}: ${ls.length} rotas, ${ls.reduce((a, l) => a + l[4], 0)} folhas antes -> ` +
        `${ls.reduce((a, l) => a + l[5], 0)} depois; ${ls.reduce((a, l) => a + l[3], 0)} clientes iguais nas duas versões`);
    }
  });

  /* (10) PDF real da G2, antes x depois (carteira simulada típica): páginas e tamanho; cada rota numa página ímpar */
  test(`(10) PDF real da G2 (rotas da gerência), antes x depois contra ${REF_PRE_VERSO}: páginas e tamanho`, async t => {
    const busca = [path.resolve(FRONT, '..'), ...(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)];
    let libs = null;
    try { libs = {html2canvas: require.resolve('html2canvas/dist/html2canvas.min.js', {paths: busca}),
      jspdf: require.resolve('jspdf/dist/jspdf.umd.min.js', {paths: busca})}; } catch(e) {}
    const antesCv = daMain2('js/caderno_vendedor.js'), antesCss = daMain2('css/app.css');
    if(!libs) return t.skip('sem html2canvas/jspdf');
    if(antesCv == null || antesCss == null) return t.skip(`sem o commit ${REF_PRE_VERSO}`);
    const Q = CV_INV.carteiraTipica(P), gc = 'G2', res = [];
    for(const [lado, troca] of [['depois', {}], ['antes', {'/js/caderno_vendedor.js': () => antesCv, '/css/app.css': () => antesCss}]]){
      const {page, ctx, erros} = await abre(1440, undefined, {...troca, '/data/payload.json': () => JSON.stringify(Q)});
      await page.unroute(/cdnjs\.cloudflare\.com/);
      await page.route(/cdnjs\.cloudflare\.com/, r => r.fulfill({status: 200, contentType: 'text/javascript',
        body: fs.readFileSync(/html2canvas/.test(r.request().url()) ? libs.html2canvas : libs.jspdf),
        headers: {'access-control-allow-origin': '*'}}));
      page.on('dialog', d => d.accept());                       // "Exportar N páginas?" (acima de 12)
      await entra(page, {perfil: 'bo', gc});
      await vaiCaderno(page);
      await escolhe(page, 'cadGc', gc);
      await escolhe(page, 'cadNivel', 'cv');
      await page.selectOption('#cadCvEsc', 'gc');
      const comp = await page.evaluate(() => { const fs = CV.paginas(P, 'gc', CAD.escopoCaderno()); const ini = [];
        fs.forEach((f, i) => { if(!i || fs[i - 1].rota !== f.rota) ini.push(i + 1); }); return {n: fs.length, ini}; });
      const [dl] = await Promise.all([page.waitForEvent('download', {timeout: 600000}), page.click('#cadCvPdf')]);
      const arq = await dl.path(), kb = Math.round(fs.statSync(arq).size / 1024);
      const bytes = fs.readFileSync(arq).toString('latin1');
      const pags = (bytes.match(/\/Type\s*\/Page[^s]/g) || []).length;
      assert.equal(pags, comp.n, `${lado}: páginas do PDF = as folhas`);
      if(lado === 'depois') assert.ok(comp.ini.every(i => i % 2 === 1), 'cada rota começa numa página ímpar');
      res.push(`${lado}: ${pags} páginas, ${kb} KB`);
      assert.deepEqual(erros.filter(e => !/net::ERR_FAILED|cdnjs/.test(e)), [], lado);
      await ctx.close();
    }
    console.log(`# PDF do Caderno do vendedor da G2 (todas as rotas, carteira simulada típica): ${res.join(' · ')}`);
  });

  test(`(6) antes x depois (main ${REF}, mesmo payload): Caderno de GC e SV das 16 gerências, Tabela, Executiva e cards`, async t => {
    const antes = {caderno: daMain('js/caderno.js'), backoffice: daMain('js/backoffice.js'), css: daMain('css/app.css'),
      html: daMain('index.html')};
    if(Object.values(antes).some(x => x == null)) return t.skip(`sem o commit ${REF}`);
    const ANTES = {'/js/caderno.js': () => antes.caderno, '/js/backoffice.js': () => antes.backoffice,
      '/css/app.css': () => antes.css, '/index.html': () => antes.html};
    const fotos = [];
    for(const troca of [{}, ANTES]){
      const {page, ctx, erros} = await abre(1440, undefined, troca);
      await entra(page, {perfil: 'bo', gc: GCS[0]});
      const out = {tabela: await page.innerHTML('#boCorpo')};
      await vaiCaderno(page);
      for(const gc of GCS){
        await escolhe(page, 'cadGc', gc);
        await escolhe(page, 'cadNivel', 'gc');
        out[gc] = await page.innerHTML('#cadFolhas');
        await escolhe(page, 'cadNivel', 'sv');
        for(const sv of await page.$$eval('#cadSv option', os => os.map(o => o.value))){
          await escolhe(page, 'cadSv', sv);
          out[sv] = await page.innerHTML('#cadFolhas');
        }
      }
      await entra(page, {perfil: 'gc', gc: 'G2'});
      await page.waitForFunction(() => (document.getElementById('exGauges') || {}).innerHTML);
      out.exec = await execHtml(page);
      await page.evaluate(() => document.querySelector('.tab[data-g="ICS_GC"]').click());
      await page.waitForFunction(() => document.getElementById('lista').innerHTML !== '');
      out.lista = await page.innerHTML('#lista');
      assert.deepEqual(erros, []);
      fotos.push(out);
      await ctx.close();
    }
    const ks = Object.keys(fotos[1]);
    assert.deepEqual(Object.keys(fotos[0]), ks);
    // a R. M.A saiu em 09/12/2026: as folhas do Caderno dos dois lados passam por CAD_INV.semRmaHtml
    const semRma = k => k !== 'exec' && k !== 'lista' && k !== 'tabela' && !k.endsWith(':esc') ? CAD_INV.semRmaHtml : (x => x);
    for(const k of ks) assert.equal(semRma(k)(fotos[0][k]), semRma(k)(fotos[1][k]), k);
    console.log(`# Caderno do vendedor: antes x depois contra ${REF} (dado real): ${ks.length} telas idênticas — ` +
      `${GCS.length} folhas de GC, ${ks.filter(k => /^SV\./.test(k)).length} de SV, aba Tabela, Executiva e cards da G2`);
  });
});

/* Back Office para staff com dado real (02/12/2026; backoffice_staff.js). Invariantes em backoffice_staff_invariantes.js
   (recontagem INDEPENDENTE do payload, as mesmas da Parte AT): (a) G2, AT, GU, RI e PO, cada uma na GC, na 1ª supervisão
   e numa rota: cartões, medidores, ICS faltam e a cor, NN/TaB, mapa e cada prioridade, com a tabela-resumo só de
   totais e códigos; (b) antes x depois contra a main (REF_PRE_BOS) com o mesmo payload: Tabela (HTML e Excel), Caderno
   GC/SV e do vendedor, Executiva e cards; (c) 360/390/1000/1366/1440 px, menu aberto e recolhido. O estado do dia (dia
   útil ou fechamento) é o do payload: a tabela diz qual foi conferido. */
const BOS_INV = require('./backoffice_staff_invariantes.js');
describe('Back Office para staff com dado real', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const GCS = ['G2', 'AT', 'GU', 'RI', 'PO'].filter(g => P.DATA[g]);
  const REF = '0e09f32';
  const FRONT_PRE = (() => { try {
    const arq = f => execSync(`git show ${REF}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js', 'js/backoffice.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; } })();
  const naFaixa = async (page, {sv = '', rota = ''}) => {
    await page.selectOption('#bosSv', sv); await page.waitForFunction(v => BOS.estado().sv === v, sv);
    if(rota){ await page.selectOption('#bosRota', rota); await page.waitForFunction(v => BOS.estado().rota === v, rota); }
  };

  test('(a) G2, AT, GU, RI e PO: GC, 1ª supervisão e uma rota = a recontagem do payload', async () => {
    const {page, ctx, erros} = await abre(1440);
    await entra(page, {perfil: 'bo', gc: GCS[0], tela: null});
    const linhas = [];
    for(const gc of GCS){
      await page.selectOption('#bosGcMenu', 'gc:' + gc);
      await page.waitForFunction(g => BOS.estado().gc === g, gc);
      const svs = await page.evaluate(() => [...document.querySelectorAll('#bosSv option')].map(o => o.value).filter(v => v && v !== 'Neutraliza'));
      await naFaixa(page, {sv: svs[0]});
      const rota = await page.evaluate(() => [...document.querySelectorAll('#bosRota option')].map(o => o.value).filter(Boolean)[0]);
      for(const e of [{gc}, {gc, sv: svs[0]}, {gc, sv: svs[0], rota}]){
        await naFaixa(page, e);
        const tela = await page.evaluate(BOS_INV.LE_RESUMO);
        const r = BOS_INV.compara(P, e, tela);
        assert.deepEqual(r.dif, [], `${gc} ${e.sv || ''} ${e.rota || ''}`);
        const c = r.x.cards, n = r.x.tab34.filter(l => l.faltam != null).length;
        linhas.push(`${(e.rota ? 'Rota ' + e.rota : e.sv || 'GC.' + gc).padEnd(10)} | base ${String(c.base).padStart(5)} | sem ${String(c.semcompra).padStart(4)} ` +
          `(hoje ${String(c.semHoje).padStart(3)}) | vol ${c.volume} | cob ${c.coberturas.padStart(7)} | VZ ${c.vz == null ? '—' : c.vz} | ` +
          `ICS faltam ${n} itens | mapa ${Object.keys(r.x.mapa).length} rotas | prioridades ${r.x.prios.map(p => p.id).join('+') || '—'}`);
      }
      await naFaixa(page, {});
    }
    console.log(`# Back Office para staff, dado real (${P.FECHAMENTO ? 'fechamento ' + P.MES_LABEL : 'dia útil ' + P.DIA_HOJE + '/' + P.TOTAL_DIAS_UTEIS}):\n` +
      linhas.map(l => '#   ' + l).join('\n'));
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test('(b) antes x depois contra a main: Tabela (HTML e Excel), Caderno GC/SV e do vendedor, Executiva e cards', {skip: false}, async (t) => {
    if(!FRONT_PRE){ t.skip('sem o histórico do git'); return; }
    const novo = await abre(1440), velho = await abre(1440, undefined, FRONT_PRE);
    for(const pg of [novo, velho]) await entra(pg.page, {perfil: 'bo', gc: 'G2'});
    let n = 0;
    for(const escopo of [...GCS.map(g => 'gc:' + g), 'grp:MATRIZ', 'grp:GU+PO', 'grp:UR+RI'])
      for(const nivel of ['gc', 'sv', 'rota']){
        for(const {page} of [novo, velho]){
          await escopoBo(page, escopo);
          await page.waitForFunction(e => document.getElementById('boGc').value === e, escopo);
          await page.selectOption('#boNivel', nivel);
          await page.waitForFunction(v => document.getElementById('boNivel').value === v, nivel);
        }
        assert.equal(await novo.page.innerHTML('#boCorpo'), await velho.page.innerHTML('#boCorpo'), `Tabela ${escopo} ${nivel}`);
        n++;
      }
    // Excel da Tabela: as células (a aba de dados; a de Metadados também) iguais
    const lib = (() => { try { return require(require.resolve('exceljs', {paths: [path.resolve(FRONT, '..')]})); } catch(e) { return null; } })();
    if(lib){
      const arq = require.resolve('exceljs/dist/exceljs.min.js', {paths: [path.resolve(FRONT, '..')]});
      const cel = [];
      for(const {page} of [novo, velho]){
        await page.unroute(/cdnjs\.cloudflare\.com/);
        await page.route(/cdnjs\.cloudflare\.com/, r => /exceljs/.test(r.request().url()) ? r.fulfill({status: 200,
          contentType: 'text/javascript', headers: {'access-control-allow-origin': '*'}, body: fs.readFileSync(arq)}) : r.abort());
        await escopoBo(page, 'gc:G2');
        await page.waitForFunction(() => document.getElementById('boGc').value === 'gc:G2');
        const [d] = await Promise.all([page.waitForEvent('download'), page.click('#boXlsx')]);
        const wb = new lib.Workbook(); await wb.xlsx.load(fs.readFileSync(await d.path()));
        cel.push([d.suggestedFilename(), wb.worksheets.map(w => [w.name, w.getSheetValues()])]);
      }
      assert.deepEqual(cel[0], cel[1], 'Excel da Tabela idêntico');
    }
    // Caderno GC e SV (a G2 e cada supervisão dela) e o do vendedor (a 1ª rota de cada SV)
    for(const {page} of [novo, velho]){
      await page.click('#boAba-caderno');
      await page.waitForFunction(() => !document.getElementById('cad').hidden && document.getElementById('cadFolhas').innerHTML !== '');
    }
    await velho.page.selectOption('#cadGc', 'G2');
    for(const {page} of [novo, velho]) await page.waitForFunction(() => document.getElementById('cadGc').value === 'G2');
    const lado = async (page, nivel, sv, rota) => {
      await page.selectOption('#cadNivel', nivel);
      if(sv) await page.selectOption('#cadSv', sv);
      if(rota) await page.selectOption('#cadRota', rota);
      await page.waitForTimeout(150);
      return page.innerHTML('#cadFolhas');
    };
    assert.equal(await lado(novo.page, 'gc'), await lado(velho.page, 'gc'), 'Caderno GC.G2');
    const svs = await novo.page.$$eval('#cadSv option', os => os.map(o => o.value));
    for(const sv of svs){ assert.equal(await lado(novo.page, 'sv', sv), await lado(velho.page, 'sv', sv), `Caderno ${sv}`); n++; }
    if(await novo.page.$('#cadNivel option[value="cv"]')) for(const sv of svs){
      await novo.page.selectOption('#cadNivel', 'cv'); await novo.page.selectOption('#cadSv', sv);
      const r = await novo.page.$$eval('#cadRota option', os => os.map(o => o.value)[0]);
      if(!r) continue;
      assert.equal(await lado(novo.page, 'cv', sv, r), await lado(velho.page, 'cv', sv, r), `Caderno do vendedor ${r}`); n++;
    }
    await novo.ctx.close(); await velho.ctx.close();
    // o painel: Executiva e cards da G2
    const pn = await abre(1440), pv = await abre(1440, undefined, FRONT_PRE);
    for(const {page} of [pn, pv]) await entra(page, {perfil: 'gc', gc: 'G2'});
    const semTam = h => String(h).replace(/ style="font-size: [\d.]+px;"/g, '');
    assert.equal(semTam(await execHtml(pn.page)), semTam(await execHtml(pv.page)), 'Executiva G2');
    for(const aba of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
      for(const {page} of [pn, pv]) await page.evaluate(a => { const b = document.querySelector(`.tab[data-g="${a}"]`); if(b) b.click(); }, aba);
      assert.equal(semTam(await pn.page.innerHTML('#lista')), semTam(await pv.page.innerHTML('#lista')), `cards ${aba}`);
    }
    console.log(`# Back Office para staff: antes x depois contra ${REF} (dado real): ${n} telas da Tabela e do Caderno idênticas, ` +
      `Excel da Tabela idêntico${lib ? '' : ' (pulado: sem exceljs)'}, Executiva e cards da G2 idênticos`);
    await pn.ctx.close(); await pv.ctx.close();
  });

  test('(c) 360/390/1000/1366/1440 px, menu aberto e recolhido: sem rolagem lateral, nada cortado, sem erro', async () => {
    const tab = [];
    for(const largura of [360, 390, 1000, 1366, 1440]){
      const {page, ctx, erros} = await abre(largura);
      await entra(page, {perfil: 'bo', gc: 'G2', tela: null});
      for(const rec of largura >= 1000 ? [false, true] : [false]){
        if(rec) await page.click('#bosRecolhe');
        for(const t of ['resumo', 'base', 'semcompra', 'tendencia', 'dim', 'evolucao', 'ics', 'nn', 'tab', 'vz', 'estrutura']){
          await page.evaluate(t => BOS.vai(t), t);
          await page.waitForFunction(t => BOS.estado().tela === t, t);
          const g = await page.evaluate(() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
            corta: [...document.querySelectorAll('#bosCorpo .bosCardN, #bosCorpo .prTit, #bosCorpo .prSub, #bosMenu .bosMItN')]
              .filter(e => e.scrollWidth > e.clientWidth + 1).length}));
          assert.ok(g.sw <= g.cw, `${largura}${rec ? ' recolhido' : ''} ${t}: rolagem lateral`);
          assert.equal(g.corta, 0, `${largura} ${t}: número cortado`);
        }
        tab.push(`${largura}${rec ? ' recolhido' : ''}`);
      }
      assert.deepEqual(erros, [], `${largura}: erro no console`);
      await ctx.close();
    }
    console.log(`# Back Office para staff (dado real, G2): 11 telas sem rolagem lateral nem número cortado em ${tab.join(', ')}`);
  });
});

/* Prioridades de hoje em caixas com dado real (R-BO-13 no Back Office e na aba Executiva; 07/12/2026; prioridades.js).
   Invariantes em prioridades_invariantes.js (recontagem INDEPENDENTE do payload, as mesmas da Parte AW do front.test.js):
   (a) Executiva na Diretoria (ranking entre gerências), em cada gerência (filtro da Diretoria), no grupo IT+MO e na 1ª
       supervisão de cada gerência; Back Office na GC e na 1ª supervisão de cada gerência: o MESMO texto e os mesmos
       números da Executiva no mesmo escopo; tabela-resumo só de códigos e números;
   (b) antes x depois contra a main (c9d7105) com o mesmo payload: a Executiva sem o bloco novo e o Resumo do Back Office
       fora das prioridades iguais, e o conteúdo das prioridades do Back Office = o de antes (só o desenho muda);
   (c) 360/390/1000/1440 px, painel aberto e recolhido, Diretoria e G2: sem rolagem lateral nem texto cortado, link
       focável, sem erro no console. */
const PRIO_INV = require('./prioridades_invariantes.js');
describe('Prioridades de hoje com dado real', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const GCS = (P.GC_ATIVAS || []).filter(g => P.DATA[g]);
  const REF = 'c9d7105';
  const FRONT_PRE = (() => { try {
    const arq = f => execSync(`git show ${REF}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js', 'js/backoffice_staff.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; } })();
  const caixas = (page, raiz) => page.evaluate(PRIO_INV.LE_CAIXAS, raiz);
  const tira = cx => cx.map(c => ({id: c.id, n: c.n, cat: c.cat, tit: c.tit, sub: c.sub}));
  const exec = async (page, f) => { await page.evaluate(f => { Object.assign(sel, f); document.querySelector('.tab[data-g="EXEC"]').click(); render(); }, f); };
  const naFaixa = async (page, {gc, sv = '', rota = ''}) => {
    if(gc){ await page.selectOption('#bosGcMenu', 'gc:' + gc); await page.waitForFunction(g => BOS.estado().gc === g, gc); }
    await page.selectOption('#bosSv', sv); await page.waitForFunction(v => BOS.estado().sv === v, sv);
    if(rota){ await page.selectOption('#bosRota', rota); await page.waitForFunction(v => BOS.estado().rota === v, rota); }
    await page.waitForSelector('#bosPrioridades');
  };
  const primeiraSv = g => Object.keys(P.DATA[g]).filter(sv => Object.keys(P.DATA[g][sv]).some(r =>
    !(P.NEUTRALIZA_ROTAS || []).includes(r) && !(P.VIRTUAIS_ROTAS || []).includes(r) && !(P.EVENTUAIS_ROTAS || []).includes(r)))
    .sort((a, b) => a.localeCompare(b, 'pt-BR', {numeric: true}))[0];

  test('(a) recontagem: Diretoria, cada gerência, IT+MO e a 1ª supervisão de cada gerência; Back Office = Executiva no mesmo escopo', async () => {
    const linhas = [], vistos = {};
    const confere = async (page, e, raiz, onde) => {
      const cx = await caixas(page, raiz);
      // a Executiva não desenha a caixa ESTRUTURA (KO, 10/12/2026); o Back Office continua com ela
      const {dif, x} = PRIO_INV.compara(P, e, cx, {semEstrutura: raiz === '#exPrio'});
      assert.deepEqual(dif, [], `${onde}: ${dif.join(' | ')}`);
      return {cx, x};
    };
    const d = await abre(1440);
    await entra(d.page, {perfil: 'dir'});
    await exec(d.page, {});
    let r = await confere(d.page, {nivel: 'dir', gcs: GCS}, '#exPrio', 'BAND');
    linhas.push(`${'BAND'.padEnd(9)} | ${PRIO_INV.resumo(r.x)}`);
    for(const g of GCS){
      await exec(d.page, {dgc: g});
      r = await confere(d.page, {nivel: 'gc', gcs: [g]}, '#exPrio', 'GC.' + g);
      vistos['GC.' + g] = r.cx; linhas.push(`${('GC.' + g).padEnd(9)} | ${PRIO_INV.resumo(r.x)}`);
    }
    await d.ctx.close();
    const gr = await abre(1440);
    await entra(gr.page, {perfil: 'gc', gc: 'IT+MO'});
    await exec(gr.page, {});
    r = await confere(gr.page, {nivel: 'gc', gcs: ['IT', 'MO']}, '#exPrio', 'IT+MO');
    linhas.push(`${'IT+MO'.padEnd(9)} | ${PRIO_INV.resumo(r.x)}`);
    // a 1ª supervisão de cada gerência, pelo filtro do painel (perfil Gerência)
    for(const g of GCS){
      const sv = primeiraSv(g);
      await exec(gr.page, {gc: g, sv, rota: ''});
      r = await confere(gr.page, {nivel: 'sv', gcs: [g], sv}, '#exPrio', sv);
      vistos[sv] = r.cx; linhas.push(`${sv.padEnd(9)} | ${PRIO_INV.resumo(r.x)}`);
    }
    await gr.ctx.close();
    // Back Office: GC e a 1ª supervisão de cada gerência, o MESMO texto da Executiva
    const bo = await abre(1440);
    await entra(bo.page, {perfil: 'bo', gc: GCS[0], tela: null});
    for(const g of GCS){
      await naFaixa(bo.page, {gc: g});
      r = await confere(bo.page, {nivel: 'gc', gcs: [g]}, '#bosPrioridades', 'BO GC.' + g);
      const semEst = c => tira(c.filter(x => x.id !== 'estrutura'));
      assert.deepEqual(semEst(r.cx), tira(vistos['GC.' + g]), `GC.${g}: Back Office x Executiva`);
      const sv = primeiraSv(g);
      await naFaixa(bo.page, {sv});
      r = await confere(bo.page, {nivel: 'sv', gcs: [g], sv}, '#bosPrioridades', 'BO ' + sv);
      assert.deepEqual(semEst(r.cx), tira(vistos[sv]), `${sv}: Back Office x Executiva`);
    }
    console.log(`# Prioridades de hoje, dado real (${P.FECHAMENTO ? 'fechamento ' + P.MES_LABEL : 'dia útil ' + P.DIA_HOJE + '/' +
      P.TOTAL_DIAS_UTEIS}${!P.FECHAMENTO && P.DIA_HOJE === P.DIA_ONTEM ? ', dia não útil' : ''}); Back Office = Executiva em ` +
      `${GCS.length} GC + ${GCS.length} SV:\n` + linhas.map(l => '#   ' + l).join('\n'));
    assert.deepEqual([...d.erros, ...gr.erros, ...bo.erros], []);
    await bo.ctx.close();
  });

  test('(b) antes x depois contra a main: Executiva fora do bloco novo e Resumo do Back Office fora das prioridades iguais; mesmo conteúdo', async (t) => {
    if(!FRONT_PRE){ t.skip('sem o histórico do git'); return; }
    let n = 0;
    const novo = await abre(1440), velho = await abre(1440, undefined, FRONT_PRE);
    for(const pg of [novo, velho]) await entra(pg.page, {perfil: 'dir'});
    for(const f of [{dgc: ''}, ...GCS.map(g => ({dgc: g}))]){
      for(const {page} of [novo, velho]) await exec(page, f);
      assert.equal(await execHtml(novo.page), await execHtml(velho.page), `Executiva ${f.dgc || 'BAND'}`);
      n++;
    }
    for(const pg of [novo, velho]){ await entra(pg.page, {perfil: 'gc', gc: 'G2'}); await exec(pg.page, {sv: primeiraSv('G2'), rota: ''}); }
    assert.equal(await execHtml(novo.page), await execHtml(velho.page), 'Executiva SV G2'); n++;
    const semPrio = page => page.evaluate(() => { const c = document.getElementById('bosCorpo').cloneNode(true);
      c.querySelector('#bosPrioridades').innerHTML = ''; return c.innerHTML; });
    const conteudo = page => page.evaluate(() => [...document.querySelectorAll('#bosPrioridades .prCx, #bosPrioridades .bosPrio')]
      .map(c => ({id: c.dataset.prio, n: c.dataset.n, tit: (c.querySelector('.prTit, .bosPrioTx b') || {}).textContent,
        sub: (c.querySelector('.prSub, .bosPrioTx small') || {}).textContent || '', ir: (c.querySelector('.bosIr') || {}).dataset.ir}))
      .concat([(document.querySelector('#bosPrioridades .bosAgenda') || {}).outerHTML || '']));
    for(const pg of [novo, velho]) await entra(pg.page, {perfil: 'bo', gc: GCS[0], tela: null});
    let m = 0;
    for(const g of GCS){
      const sv = primeiraSv(g);
      for(const {page} of [novo, velho]) await naFaixa(page, {gc: g});
      for(const e of [{}, {sv}, {sv, rota: Object.keys(P.DATA[g][sv]).sort()[0]}]){
        for(const {page} of [novo, velho]) await naFaixa(page, e);
        assert.equal(await semPrio(novo.page), await semPrio(velho.page), `BO ${g} ${e.sv || ''} ${e.rota || ''}: Resumo fora das prioridades`);
        assert.deepEqual(await conteudo(novo.page), await conteudo(velho.page), `BO ${g} ${e.sv || ''} ${e.rota || ''}: conteúdo`);
        m++;
      }
    }
    console.log(`# Prioridades (dado real): antes x depois contra ${REF}: ${n} Executivas iguais fora do bloco; ${m} Resumos do ` +
      'Back Office iguais fora das prioridades, com o mesmo conteúdo');
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    await novo.ctx.close(); await velho.ctx.close();
  });

  test('(c) 360/390/1000/1440 px, painel aberto e recolhido: sem rolagem lateral nem texto cortado; link focável', async () => {
    const tab = [];
    for(const largura of [360, 390, 1000, 1440]) for(const rec of largura >= 1000 ? [false, true] : [false])
      for(const e of [{perfil: 'dir'}, {perfil: 'gc', gc: 'G2'}]){
        const {page, ctx, erros} = await abre(largura);
        await entra(page, e);
        await exec(page, {});
        if(rec) await page.click('#ladoMenu');
        await page.waitForTimeout(50);
        const g = await page.evaluate(() => {
          const cx = [...document.querySelectorAll('#exPrio .prCx')], tops = cx.map(c => Math.round(c.getBoundingClientRect().top));
          const b = document.querySelector('#exPrio .prIr'); if(b) b.focus();
          return {sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, n: cx.length,
            porLinha: tops.filter(t => t === tops[0]).length, foco: !!b && document.activeElement === b,
            corta: [...document.querySelectorAll('#exPrio .prEtq, #exPrio .prTit, #exPrio .prSub, #exPrio .prIr')]
              .filter(el => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > el.closest('.prCx').getBoundingClientRect().right + 1).length};
        });
        const onde = `${largura}${rec ? ' recolhido' : ''} ${e.gc || 'BAND'}`;
        assert.ok(g.sw <= g.cw, `${onde}: rolagem lateral (${g.sw} > ${g.cw})`);
        assert.equal(g.corta, 0, `${onde}: texto cortado`);
        assert.ok(g.n === 0 || g.foco, `${onde}: link focável`);
        if(largura <= 390) assert.equal(g.porLinha, 1, `${onde}: empilhadas`);
        if(largura === 1440) assert.equal(g.porLinha, Math.min(4, g.n), `${onde}: 4 por linha`);
        tab.push(`${onde}: ${g.n} caixas, ${g.porLinha} por linha`);
        assert.deepEqual(erros, [], `${onde}: erro no console`);
        await ctx.close();
      }
    console.log('# Prioridades (dado real), larguras:\n' + tab.map(l => '#   ' + l).join('\n'));
  });
});

/* ---------- Mapa por unidade e Coberturas por unidade com dado real (07/12/2026; R-EXE; Parte AX do front.test.js) ----------
   (a) recontagem INDEPENDENTE (mapa_invariantes.js, sem nenhuma função do front) na Diretoria, em cada gerência, em IT+MO e na
       1ª supervisão de cada gerência; e cada célula = a do bloco antigo da main (REF_PRE_MAPA, mesmo payload), célula a célula;
   (b) antes x depois contra a main: o #exec fora dos blocos trocados, cabeçalho e cards das 4 abas, 1º nível da cascata,
       gavetas Base e Sem compra e Resumo iguais;
   (c) 360/390/1000/1200/1440 px, painel aberto e recolhido: sem rolagem lateral da página, nada cortado, sem erro.
   Imprime só códigos de gerência/supervisão e totais. */
describe('Mapa e Coberturas por unidade com dado real', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const GCS = (P.GC_ATIVAS || []).filter(g => P.DATA[g]);
  const REF = '8555620';
  const FRONT_PRE = (() => { try {
    const arq = f => execSync(`git show ${REF}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; } })();
  const exec = (page, f) => page.evaluate(f => { Object.assign(sel, f); document.querySelector('.tab[data-g="EXEC"]').click(); render(); }, f);
  const primeiraSv = g => Object.keys(P.DATA[g]).filter(sv => Object.keys(P.DATA[g][sv]).some(r =>
    !(P.NEUTRALIZA_ROTAS || []).includes(r) && !(P.VIRTUAIS_ROTAS || []).includes(r) && !(P.EVENTUAIS_ROTAS || []).includes(r)))
    .sort((a, b) => a.localeCompare(b, 'pt-BR', {numeric: true}))[0];
  // os escopos: [perfil de entrada, filtro do sel, escopo da recontagem]
  const ESCOPOS = [[{perfil: 'dir'}, {}, {nivel: 'dir'}],
    ...GCS.map(g => [{perfil: 'dir'}, {dgc: g}, {nivel: 'gc', gcs: [g]}]),
    [{perfil: 'gc', gc: 'IT+MO'}, {}, {nivel: 'gc', gcs: ['IT', 'MO']}],
    ...GCS.map(g => [{perfil: 'gc', gc: 'IT+MO'}, {gc: g, sv: primeiraSv(g), rota: ''}, {nivel: 'sv', gcs: [g], sv: primeiraSv(g)}])];
  const nome = e => e.nivel === 'dir' ? 'BAND' : e.nivel === 'sv' ? e.sv : 'GC.' + e.gcs.join('+');

  test('(a) recontagem e cada célula = a do bloco antigo da main', {skip: !FRONT_PRE && `sem o commit ${REF}`}, async () => {
    const tab = []; let antigas = 0, perfil = null, novo, velho;
    for(const [ent, f, e] of ESCOPOS){
      const chave = JSON.stringify(ent);
      if(chave !== perfil){
        if(novo){ await novo.ctx.close(); await velho.ctx.close(); }
        [novo, velho] = [await abre(1440), await abre(1440, null, FRONT_PRE)];
        for(const x of [novo, velho]) await entra(x.page, ent);
        perfil = chave;
      }
      for(const x of [novo, velho]) await exec(x.page, f);
      const onde = nome(e), tela = await novo.page.evaluate(MAPA_INV.LE_MAPA);
      tab.push(MAPA_INV.compara(assert, tela, MAPA_INV.esperado(P, e), onde));
      antigas += MAPA_INV.comparaAntigo(assert, tela, await velho.page.evaluate(MAPA_INV.LE_ANTIGO), onde);
      assert.deepEqual([...novo.erros, ...velho.erros], [], onde);
    }
    await novo.ctx.close(); await velho.ctx.close();
    console.log('# Mapa e Coberturas por unidade (dado real): escopo | total | unidades | sem compra | 1ª categoria | coberturas | abas | células\n' +
      tab.map(r => '#   ' + Object.values(r).join(' | ')).join('\n') + `\n#   células iguais às do bloco antigo: ${antigas}`);
  });

  test('(b) antes x depois: #exec fora dos blocos trocados, cards, cascata, gavetas e Resumo iguais', {skip: !FRONT_PRE && `sem o commit ${REF}`}, async () => {
    let n = 0;
    for(const [ent, f] of [[{perfil: 'dir'}, {}], [{perfil: 'dir'}, {dgc: 'G2'}], [{perfil: 'gc', gc: 'IT+MO'}, {}],
                           [{perfil: 'gc', gc: 'IT+MO'}, {gc: 'IT', sv: primeiraSv('IT'), rota: ''}]]){
      const onde = `${JSON.stringify(ent)} ${JSON.stringify(f)}`;
      const [novo, velho] = [await abre(1440), await abre(1440, null, FRONT_PRE)];
      for(const x of [novo, velho]){ await entra(x.page, ent); await exec(x.page, f); }
      assert.equal(await execHtml(novo.page), await execHtml(velho.page), `${onde}: Executiva fora dos blocos`); n++;
      for(const aba of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        if(!(await vaiAba(novo.page, aba))) continue;
        await vaiAba(velho.page, aba);
        assert.equal(await novo.page.innerHTML('#lista'), await velho.page.innerHTML('#lista'), `${onde} ${aba}: cards`); n++;
        assert.equal(await novo.page.innerHTML('#abaTopo'), await velho.page.innerHTML('#abaTopo'), `${onde} ${aba}: cabeçalho`); n++;
        const k = (await novo.page.$$eval('#lista .ind[data-k]', es => es.map(e => e.dataset.k)))[0];
        if(k){
          for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
          assert.equal(await novo.page.innerHTML('#drw'), await velho.page.innerHTML('#drw'), `${onde} ${aba} ${k}: cascata`); n++;
          for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        }
      }
      for(const id of ['cBase', 'cSem']){
        const gav = async p => { await p.evaluate(id => document.getElementById(id).click(), id); const h = await p.innerHTML('#drw');
          await p.keyboard.press('Escape'); return h; };
        assert.equal(await gav(novo.page), await gav(velho.page), `${onde}: gaveta ${id}`); n++;
      }
      for(const {page} of [novo, velho]) await page.click('#btnResumo');
      assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo`); n++;
      assert.deepEqual([...novo.erros, ...velho.erros], [], onde);
      await novo.ctx.close(); await velho.ctx.close();
    }
    console.log(`# Mapa e Coberturas (dado real): ${n} comparações antes x depois iguais`);
  });

  test('(c) 360/390/1000/1200/1440 px, painel aberto e recolhido: sem rolagem lateral, nada cortado, sem erro', async () => {
    const tab = [];
    for(const largura of [360, 390, 1000, 1200, 1440]) for(const rec of largura >= 1000 ? [false, true] : [false])
      for(const [ent, f] of [[{perfil: 'dir'}, {}], [{perfil: 'gc', gc: 'G2'}, {}], [{perfil: 'gc', gc: 'IT+MO'}, {}]]){
        const {page, ctx, erros} = await abre(largura);
        await entra(page, ent);
        await exec(page, f);
        if(rec) await page.click('#ladoMenu');
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(50);
        const onde = `${largura}${rec ? ' recolhido' : ''} ${ent.gc || 'BAND'}`;
        for(const g of ['ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
          const b = await page.$(`#exCobAbas .fchip[data-g="${g}"]`); if(!b) continue;
          await b.click();
          const r = await page.evaluate(() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
            corta: [...document.querySelectorAll('#exMapaTab .mpB, #exMapaTab .mpV, #exMapaTab th, #exCob td, #exCob thead th, #exCobAbas .fchip')]
              .filter(el => el.getClientRects().length && el.scrollWidth > el.clientWidth + 1).map(el => el.textContent),
            mapa: document.getElementById('exMapaTab').getBoundingClientRect().width}));
          assert.ok(r.sw <= r.cw, `${onde} ${g}: rolagem lateral (${r.sw} > ${r.cw})`);
          assert.deepEqual(r.corta, [], `${onde} ${g}: cortado`);
          if(g === 'ICS_GC') tab.push(`${onde}: mapa ${Math.round(r.mapa)} px`);
        }
        assert.deepEqual(erros, [], `${onde}: erro no console`);
        await ctx.close();
      }
    console.log('# Mapa e Coberturas (dado real), larguras:\n' + tab.map(l => '#   ' + l).join('\n'));
  });
});

/* ---------- Agenda de hoje no desenho do Mapa com dado real (KO, 07/12/2026; R-EXE; Parte AY do front.test.js) ----------
   (a) recontagem INDEPENDENTE (agenda_invariantes.js, sem nenhuma função do front) na Diretoria, em cada gerência, em IT+MO e
       na 1ª supervisão de cada gerência: Visitas, Já comprou, Pediu hoje, Restam e Atendidos de cada linha; e Visitas, Pediu
       hoje e Restam de cada unidade = os da Agenda antiga da main (REF_PRE_AG, mesmo payload e online), unidade a unidade;
   (b) total da tabela = gaveta Sem compra "Hoje" (pelo Restam do total e pelo KPI Sem compra: itens = Pediu + Restam,
       riscados = Pediu) e Visitas x KPI Visitas hoje (a diferença = rotas sem dado de compra ou ocultas, como antes);
   (c) antes x depois contra a main: o #exec fora da Agenda, as Prioridades sem o link novo, cards, cascata, gavetas e Resumo;
   (e) 360/390/1000/1200/1440 px, painel aberto e recolhido: sem rolagem lateral, nada cortado, sem erro.
   Imprime só códigos de gerência/supervisão e totais. */
const AG_INV = require('./agenda_invariantes.js');
describe('Agenda de hoje no desenho do Mapa com dado real', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8')), ON = JSON.parse(fs.readFileSync(ONLINE, 'utf-8'));
  const GCS = (P.GC_ATIVAS || []).filter(g => P.DATA[g]);
  const REF = 'eebfd5d';      // REF_PRE_AG: a main com o Mapa por unidade (#80) e a Agenda antiga
  const FRONT_PRE = (() => { try {
    const arq = f => execSync(`git show ${REF}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; } })();
  const exec = (page, f) => page.evaluate(f => { Object.assign(sel, f); document.querySelector('.tab[data-g="EXEC"]').click(); render(); }, f);
  const primeiraSv = g => Object.keys(P.DATA[g]).filter(sv => Object.keys(P.DATA[g][sv]).some(r =>
    !(P.NEUTRALIZA_ROTAS || []).includes(r) && !(P.VIRTUAIS_ROTAS || []).includes(r) && !(P.EVENTUAIS_ROTAS || []).includes(r)))
    .sort((a, b) => a.localeCompare(b, 'pt-BR', {numeric: true}))[0];
  const ESCOPOS = [[{perfil: 'dir'}, {}, {nivel: 'dir'}],
    ...GCS.map(g => [{perfil: 'dir'}, {dgc: g}, {nivel: 'gc', gcs: [g]}]),
    [{perfil: 'gc', gc: 'IT+MO'}, {}, {nivel: 'gc', gcs: ['IT', 'MO']}],
    ...GCS.map(g => [{perfil: 'gc', gc: 'IT+MO'}, {gc: g, sv: primeiraSv(g), rota: ''}, {nivel: 'sv', gcs: [g], sv: primeiraSv(g)}])];
  const nome = e => e.nivel === 'dir' ? 'BAND' : e.nivel === 'sv' ? e.sv : 'GC.' + e.gcs.join('+');
  const gaveta = async (page, sel) => { await page.evaluate(s => document.querySelector(s).click(), sel);
    const g = await page.evaluate(() => ({tit: document.getElementById('dTit').textContent, itens: document.querySelectorAll('#dCorpo .item').length,
      riscados: document.querySelectorAll('#dCorpo .item.riscado').length,
      hoje: (document.querySelector('#dCorpo .dchip.on') || {}).dataset?.d || 'Hoje'}));
    await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('drw').classList.contains('on'));
    return g; };

  test('(a)(b) recontagem, Agenda antiga da main e o total = gaveta Sem compra "Hoje" = KPI', {skip: !FRONT_PRE && `sem o commit ${REF}`}, async () => {
    const tab = [], kpi = []; let antigas = 0, perfil = null, novo, velho;
    for(const [ent, f, e] of ESCOPOS){
      const chave = JSON.stringify(ent);
      if(chave !== perfil){
        if(novo){ await novo.ctx.close(); await velho.ctx.close(); }
        [novo, velho] = [await abre(1440), await abre(1440, null, FRONT_PRE)];
        for(const x of [novo, velho]) await entra(x.page, ent);
        perfil = chave;
      }
      for(const x of [novo, velho]) await exec(x.page, f);
      const onde = nome(e), tela = await novo.page.evaluate(AG_INV.LE_AGENDA);
      tab.push(AG_INV.compara(assert, tela, AG_INV.esperado(P, ON, e), onde, {nomeIr: e.nivel !== 'sv'}));
      antigas += AG_INV.comparaAntigo(assert, tela, await velho.page.evaluate(AG_INV.LE_ANTIGO), onde);
      // (b) o total = a gaveta Sem compra "Hoje" (pelo Restam do total e pelo KPI) e Visitas x KPI Visitas hoje
      const t = tela.linhas[0];
      const gR = await gaveta(novo.page, '#exAgTab tbody tr.tot td[data-c="restam"] button');
      const gK = await gaveta(novo.page, '#exSem');
      assert.deepEqual([gR.itens, gR.riscados], [t.d[3] + t.d[4], t.d[3]], `${onde}: gaveta pelo Restam do total`);
      assert.deepEqual([gK.itens, gK.riscados], [gR.itens, gR.riscados], `${onde}: gaveta pelo KPI Sem compra`);
      const vis = await novo.page.evaluate(() => Number(document.getElementById('exNVis').textContent.replace(/\D/g, '')));
      assert.ok(t.d[0] <= vis, `${onde}: Visitas ${t.d[0]} <= KPI ${vis}`);
      kpi.push(`${onde}: Visitas ${t.d[0]} | KPI Visitas hoje ${vis} | gaveta Hoje ${gR.itens} (riscados ${gR.riscados})`);
      assert.deepEqual([...novo.erros, ...velho.erros], [], onde);
    }
    await novo.ctx.close(); await velho.ctx.close();
    console.log(`# Agenda de hoje (dado real; online até ${String(ON.updatedAt).slice(11, 16)}): escopo | total | unidades | visitas | já comprou | pediu | restam | atendidos\n` +
      tab.map(r => '#   ' + Object.values(r).join(' | ')).join('\n') + `\n#   linhas iguais às da Agenda antiga: ${antigas}\n` +
      '# Total x gaveta Sem compra "Hoje" x KPI:\n' + kpi.map(l => '#   ' + l).join('\n'));
  });

  test('(c) antes x depois: #exec fora da Agenda, Prioridades sem o link novo, cards, cascata, gavetas e Resumo iguais', {skip: !FRONT_PRE && `sem o commit ${REF}`}, async () => {
    let n = 0;
    const prio = p => p.evaluate(() => { const c = document.getElementById('exPrio'); if(!c) return '';
      const x = c.cloneNode(true); x.querySelectorAll('.prAg, .prCx[data-prio="estrutura"]').forEach(b => b.remove()); return x.innerHTML; });
    for(const [ent, f] of [[{perfil: 'dir'}, {}], [{perfil: 'dir'}, {dgc: 'G2'}], [{perfil: 'gc', gc: 'IT+MO'}, {}],
                           [{perfil: 'gc', gc: 'IT+MO'}, {gc: 'IT', sv: primeiraSv('IT'), rota: ''}]]){
      const onde = `${JSON.stringify(ent)} ${JSON.stringify(f)}`;
      const [novo, velho] = [await abre(1440), await abre(1440, null, FRONT_PRE)];
      for(const x of [novo, velho]){ await entra(x.page, ent); await exec(x.page, f); }
      assert.equal(await execHtml(novo.page), await execHtml(velho.page), `${onde}: Executiva fora da Agenda`); n++;
      assert.equal(await prio(novo.page), await prio(velho.page), `${onde}: Prioridades sem o link novo`); n++;
      for(const aba of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        if(!(await vaiAba(novo.page, aba))) continue;
        await vaiAba(velho.page, aba);
        assert.equal(await novo.page.innerHTML('#lista'), await velho.page.innerHTML('#lista'), `${onde} ${aba}: cards`); n++;
        assert.equal(await novo.page.innerHTML('#abaTopo'), await velho.page.innerHTML('#abaTopo'), `${onde} ${aba}: cabeçalho`); n++;
        const k = (await novo.page.$$eval('#lista .ind[data-k]', es => es.map(e => e.dataset.k)))[0];
        if(k){
          for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
          assert.equal(await novo.page.innerHTML('#drw'), await velho.page.innerHTML('#drw'), `${onde} ${aba} ${k}: cascata`); n++;
          for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        }
      }
      for(const id of ['cBase', 'cSem']){
        const gav = async p => { await p.evaluate(id => document.getElementById(id).click(), id); const h = await p.innerHTML('#drw');
          await p.keyboard.press('Escape'); return h; };
        assert.equal(await gav(novo.page), await gav(velho.page), `${onde}: gaveta ${id}`); n++;
      }
      for(const {page} of [novo, velho]) await page.click('#btnResumo');
      assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo`); n++;
      assert.deepEqual([...novo.erros, ...velho.erros], [], onde);
      await novo.ctx.close(); await velho.ctx.close();
    }
    console.log(`# Agenda de hoje (dado real): ${n} comparações antes x depois iguais`);
  });

  test('(e) 360/390/1000/1200/1440 px, painel aberto e recolhido: sem rolagem lateral, nada cortado, sem erro', async () => {
    const tab = [];
    for(const largura of [360, 390, 1000, 1200, 1440]) for(const rec of largura >= 1000 ? [false, true] : [false])
      for(const [ent, f] of [[{perfil: 'dir'}, {}], [{perfil: 'gc', gc: 'G2'}, {}], [{perfil: 'gc', gc: 'IT+MO'}, {}]]){
        const {page, ctx, erros} = await abre(largura);
        await entra(page, ent);
        await exec(page, f);
        if(rec) await page.click('#ladoMenu');
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(50);
        const onde = `${largura}${rec ? ' recolhido' : ''} ${ent.gc || 'BAND'}`;
        const r = await page.evaluate(() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
          corta: [...document.querySelectorAll('#exAgTab th, #exAgTab td.agN, #exAgTab .agEt, #exAgTab .agB, #exAgSelo')]
            .filter(el => el.getClientRects().length && el.scrollWidth > el.clientWidth + 1).map(el => el.closest('tr') ? el.closest('tr').dataset.u || 'cab' : el.id),
          tab: document.getElementById('exAgTab').getBoundingClientRect().width,
          rola: (b => b.scrollWidth > b.clientWidth)(document.querySelector('#exAgenda .rolaX'))}));
        assert.ok(r.sw <= r.cw, `${onde}: rolagem lateral (${r.sw} > ${r.cw})`);
        assert.deepEqual(r.corta, [], `${onde}: cortado`);
        tab.push(`${onde}: tabela ${Math.round(r.tab)} px${r.rola ? ' (rola dentro do bloco)' : ''}`);
        assert.deepEqual(erros, [], `${onde}: erro no console`);
        await ctx.close();
      }
    console.log('# Agenda de hoje (dado real), larguras:\n' + tab.map(l => '#   ' + l).join('\n'));
  });
});

/* ---------- Medidor: Dif da meta do dia no rodapé e "META BATIDA!" em destaque, com dado real (KO, 07/12/2026) ----------
   (a) recontagem INDEPENDENTE, sem nenhuma função do front (só os dois JSONs e as rotas do escopo pelo DATA): na BAND, em cada
   gerência (filtro da Diretoria), em cada grupo no Total e na 1ª supervisão de cada gerência, nos 5 macros: o rodapé =
   "meta do dia X · dif ±Y" com Y = online recontado − meta do dia recontada (crus, arredondada só no fim), verde com online >=
   meta do dia e vermelho abaixo; meta do dia <= 0 "meta do dia batida" verde; dia não útil só o rótulo; a meta do dia e o online
   da caixa Online = os de antes; o selo com a meta do mês batida e o "faltam" abaixo dela. Tabela só com códigos e contagens.
   (b) antes x depois contra a main REF_PRE_DIF com o mesmo payload: #exec igual fora da .gDia e da .gFalta (desfazDif nos dois
   lados); abas, cascata, gaveta da categoria e Resumo iguais. (c) larguras, painel aberto e recolhido, dois fundos. */
const {desfazDif} = require('./executiva_invariantes.js');
const REF_PRE_DIF = 'a385ce6';
const FRONT_PRE_DIF = (() => {
  try {
    const arq = f => execSync(`git show ${REF_PRE_DIF}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; }
})();
const escoposDif = page => page.evaluate(() => {
  const gcs = gcsComDados(), grupos = gruposGc().map(g => g.chave).filter(temDados);
  return [{e: {perfil: 'dir'}, dgc: '', onde: 'BAND'}, ...gcs.map(g => ({e: {perfil: 'dir'}, dgc: g, onde: 'GC.' + g})),
    ...grupos.map(g => ({e: {perfil: 'gc', gc: g}, onde: 'GC.' + g})),
    // (a entrada da Supervisão escolhe a gerência agrupada pelo grupo; as rotas recontadas são as da gerência da supervisão)
    ...gcs.filter(g => svsDaEntrada(g).length).map(g => ({e: {perfil: 'sv', gc: (gruposGc().find(x => membrosGc(x.chave).includes(g)) || {chave: g}).chave,
      sv: svsDaEntrada(g)[0]}, gcR: g, onde: svsDaEntrada(g)[0]}))];
});
const rotasDif = (p, s) => rotasIndep(p, s.gcR ? {...s, e: {...s.e, gc: s.gcR}} : s);
// meta, real, meta do dia (null se nenhuma rota tem) e online, direto dos JSONs
function somaDif(p, o, rotas, k){
  const D = p.DATA, ix = {};
  for(const g of Object.keys(D)) for(const sv of Object.keys(D[g])) for(const r of Object.keys(D[g][sv])) ix[r] = D[g][sv][r];
  const a = {meta: 0, real: 0, md: null, onl: 0};
  for(const r of rotas){
    const b = ((ix[r] || {}).indicators || {})[k];
    if(b && !b.unavailable){ a.meta += b.meta || 0; a.real += b.real || 0; if(b.metaDia != null) a.md = (a.md || 0) + b.metaDia; }
    if(!p.FECHAMENTO) a.onl += (((o.volume || {})[r] || {})[k]) || 0;
  }
  return a;
}
const LE_DIF = () => [...document.querySelectorAll('#exGauges .gCard')].map(g => { const d = g.querySelector('.gDia'), f = g.querySelector('.gFalta');
  const c = d && d.cloneNode(true); if(c) c.querySelectorAll('.sr-only').forEach(x => x.remove());
  return {k: g.dataset.k, off: g.classList.contains('off'), dia: c ? c.textContent : null,
    cor: d ? (d.classList.contains('ok') ? 'ok' : d.classList.contains('no') ? 'no' : '') : null, tit: d ? d.getAttribute('title') : null,
    falta: f ? f.textContent : null, selo: !!g.querySelector('.gSelo'), onl: (g.querySelectorAll('.gMR b')[2] || {}).textContent || null}; });
const difTxt = v => { const r = Math.round(v); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${f0M(Math.abs(r))}`; };
const semDiaUtilP = p => !p.FECHAMENTO && p.DIA_HOJE === p.DIA_ONTEM;
const ROT_SEM_DIA = p => { const d = String(p.DIA_SEMANA || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return /sabado/.test(d) ? 'sem meta do dia · sábado' : /domingo/.test(d) ? 'sem meta do dia · domingo' : d ? 'sem meta do dia · feriado' : 'sem meta do dia'; };

describe('Medidor: Dif da meta do dia e selo META BATIDA!, com dado real (KO, 07/12/2026)', {skip: pular || (!JSON_REAL && 'JSONs ilegíveis')}, () => {
  test('(a) recontagem independente: dif = online − meta do dia, cor pelo sinal; caixa Online = recontado; selo com a meta do mês batida', async () => {
    const {page, ctx, erros} = await abre(1440);
    const {p, o} = JSON_REAL, fech = !!p.FECHAMENTO, sdu = semDiaUtilP(p), tab = [];
    let n = 0;
    for(const s of await escoposDif(page)){
      await vaiEscopo(page, s);
      await vaiAba(page, 'EXEC');
      const rotas = rotasDif(p, s);
      assert.deepEqual(await page.evaluate(() => [...rotasAtuais()].sort()), [...rotas].sort(), `${s.onde}: rotas do escopo`);
      const c = {verde: 0, verm: 0, bat: 0, neutro: 0, selo: 0};
      for(const g of (await page.evaluate(LE_DIF)).filter(x => !x.off)){
        const x = somaDif(p, o, rotas, g.k), q = `${s.onde} ${g.k}`, base = fech ? x.real : x.real + x.onl;
        assert.equal(g.onl, fech ? '—' : f0M(x.onl), `${q}: caixa Online = online recontado`);
        if(fech) assert.equal(g.dia, null, `${q}: sem rodapé no fechamento`);
        else if(x.md == null){ assert.equal(g.dia, 'meta do dia —', q); c.neutro++; }
        else if(sdu){ assert.deepEqual([g.dia, g.cor], [ROT_SEM_DIA(p), ''], q); c.neutro++; }
        else if(x.md <= 1e-9){ assert.deepEqual([g.dia, g.cor], ['meta do dia batida', 'ok'], q); c.bat++; }
        else {
          assert.equal(g.dia, `meta do dia ${f0M(x.md)} · dif ${difTxt(x.onl - x.md)}`, `${q}: dif`);
          assert.equal(g.cor, x.onl >= x.md ? 'ok' : 'no', `${q}: cor`);
          assert.equal(g.tit, `meta do dia ${f0M(x.md)} · online ${f0M(x.onl)}`, `${q}: title`);
          x.onl >= x.md ? c.verde++ : c.verm++;
        }
        if(base >= x.meta){ assert.equal(g.selo, true, q); assert.equal(g.falta, `META BATIDA!+${f0M(base - x.meta)} acima da meta`, q); c.selo++; }
        else { assert.equal(g.selo, false, q); assert.equal(g.falta, `faltam ${f0M(x.meta - base)} para a meta`, q); }
        n++;
      }
      tab.push([s.onde, c.verde, c.verm, c.bat, c.neutro, c.selo]);
    }
    assert.ok(n > 0);
    assert.deepEqual(erros, []);
    await ctx.close();
    console.log(`# Dif da meta do dia (dado real ${p.MES_LABEL}, dia útil ${p.DIA_HOJE}/${p.TOTAL_DIAS_UTEIS}${fech ? ', fechamento' : ''}, online ${o.updatedAt}): ${n} medidores`);
    console.log('# | Escopo | dif verde | dif vermelha | meta do dia batida | neutro | selo META BATIDA! |');
    console.log('# |---|---|---|---|---|---|');
    for(const l of tab) console.log(`# | ${l.join(' | ')} |`);
  });

  test(`(b) antes x depois (${REF_PRE_DIF}, mesmo payload real): #exec igual fora da .gDia e da .gFalta; abas, cascata, gaveta da categoria e Resumo iguais`,
       {skip: !FRONT_PRE_DIF && `sem o commit ${REF_PRE_DIF}`}, async () => {
    const [novo, velho] = [await abre(1440), await abre(1440, undefined, FRONT_PRE_DIF)];
    let n = 0;
    for(const s of (await escoposDif(novo.page)).filter((x, i) => i < 4 || x.e.perfil !== 'dir')){
      for(const {page} of [novo, velho]){ await vaiEscopo(page, s); await vaiAba(page, 'EXEC'); }
      assert.equal(desfazDif(await execHtml(novo.page)), desfazDif(await execHtml(velho.page)), `${s.onde}: Executiva`);
      for(const k of await novo.page.$$eval('#exGauges .gCard[role="button"]', gs => gs.map(g => g.dataset.k))){
        const gav = async pg => { await pg.evaluate(k => abreCategoria(k), k); const h = await pg.innerHTML('#drw'); await pg.keyboard.press('Escape'); return h; };
        assert.equal(await gav(novo.page), await gav(velho.page), `${s.onde} ${k}: gaveta da categoria`);
      }
      for(const aba of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        if(await novo.page.isHidden(`.tab[data-g="${aba}"]`)) continue;
        for(const {page} of [novo, velho]) await vaiAba(page, aba);
        assert.equal(await novo.page.innerHTML('#lista'), await velho.page.innerHTML('#lista'), `${s.onde} ${aba}: cards`);
        const k = (await novo.page.$$eval('#lista .ind[data-k]', es => es.map(e => e.dataset.k)))[0];
        if(k){
          for(const {page} of [novo, velho]) await page.click(`#lista .ind[data-k="${k}"]`);
          assert.equal(await novo.page.innerHTML('#drw'), await velho.page.innerHTML('#drw'), `${s.onde} ${aba} ${k}: cascata`);
          for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
        }
      }
      if(await novo.page.isVisible('#btnResumo')){
        for(const {page} of [novo, velho]) await page.click('#btnResumo');
        assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${s.onde}: Resumo`);
        for(const {page} of [novo, velho]) await page.keyboard.press('Escape');
      }
      n++;
    }
    assert.ok(n > 5, `${n} escopos`);
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();
    console.log(`# Antes x depois (main ${REF_PRE_DIF} x branch), mesmo payload real: ${n} escopos iguais fora da .gDia e da .gFalta`);
  });

  for(const largura of [360, 390, 1000, 1200, 1440])
  test(`(c) ${largura} px, painel aberto e recolhido, dois fundos: sem rolagem lateral, nada cortado, cartões da fileira alinhados, sem erro`, async () => {
    /* desalinhamento da fileira: com o mesmo payload, a main (REF_PRE_DIF) já desalinha onde o "faltam X para a meta" quebra em
       duas linhas num medidor e não no vizinho (390 px, BAND: "faltam" de 7 dígitos); a etapa não pode PIORAR nenhuma fileira
       (o selo reserva a altura dele), e o caso de antes vai na tabela */
    const medeFila = () => { const gs = [...document.querySelectorAll('#exGauges .gCard:not(.off)')], filas = {};
      gs.forEach(g => { const t = Math.round(g.getBoundingClientRect().top); (filas[t] = filas[t] || []).push(g); });
      return Object.values(filas).map(f => { const mr = f.map(g => g.querySelector('.gMR').getBoundingClientRect().top - g.getBoundingClientRect().top),
        h = f.map(g => g.getBoundingClientRect().height); return Math.max(Math.max(...mr) - Math.min(...mr), Math.max(...h) - Math.min(...h)); }); };
    const antes = [];
    for(const rec of largura >= 1000 ? [false, true] : [false]) for(const tema of ['preta', 'branca']){
      const {page, ctx, erros} = await abre(largura, tema);
      const velho = FRONT_PRE_DIF ? await abre(largura, tema, FRONT_PRE_DIF) : null;
      for(const pg of [page, velho && velho.page].filter(Boolean))
        if(rec) await pg.evaluate(() => { const b = document.getElementById('ladoMenu'); if(b && !document.body.classList.contains('recolhido')) b.click(); });
      // (o filtro de gerência da Diretoria fica no painel lateral, que no celular é outro: BAND, os grupos e as supervisões)
      for(const s of (await escoposDif(page)).filter(x => !x.dgc).filter((x, i, a) => i < 2 || i === a.length - 1)){
        await vaiEscopo(page, s); await vaiAba(page, 'EXEC');
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const onde = `${largura} ${rec ? 'recolhido' : 'aberto'} ${tema} ${s.onde}`;
        const m = await page.evaluate(() => {
          const gs = [...document.querySelectorAll('#exGauges .gCard:not(.off)')], filas = {};
          gs.forEach(g => { const t = Math.round(g.getBoundingClientRect().top); (filas[t] = filas[t] || []).push(g); });
          return {rola: document.documentElement.scrollWidth > document.documentElement.clientWidth,
            corte: [...document.querySelectorAll('#exGauges .gSelo, #exGauges .gDia, #exGauges .gFalta, #exGauges .gFalta small')]
              .filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 0.5).map(e => e.className),
            fila: Object.values(filas).map(f => { const mr = f.map(g => g.querySelector('.gMR').getBoundingClientRect().top - g.getBoundingClientRect().top),
              h = f.map(g => g.getBoundingClientRect().height); const d = Math.max(Math.max(...mr) - Math.min(...mr), Math.max(...h) - Math.min(...h));
              return d <= 0.5 ? d : d + ' ' + f.map(g => g.dataset.k + ' ' + ['.gTit', '.gPct', '.gFalta', '.gDia'].map(s => Math.round(g.querySelector(s).getBoundingClientRect().height)).join('/')).join(', '); })};
        });
        assert.equal(m.rola, false, `${onde}: rolagem lateral`);
        assert.deepEqual(m.corte, [], `${onde}: texto cortado`);
        const num = d => typeof d === 'number' ? d : parseFloat(d);
        if(velho){
          await vaiEscopo(velho.page, s); await vaiAba(velho.page, 'EXEC');
          await velho.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
          const v = await velho.page.evaluate(medeFila);
          assert.equal(v.length, m.fila.length, `${onde}: fileiras`);
          m.fila.forEach((d, i) => assert.ok(num(d) <= v[i] + 0.5, `${onde}: fileira ${i + 1} desalinhada (${d}) e antes ${v[i]}`));
          v.forEach((d, i) => { if(d > 0.5) antes.push(`${onde} fileira ${i + 1}: ${d.toFixed(1)} px antes e ${num(m.fila[i]).toFixed(1)} px agora`); });
        } else assert.ok(m.fila.every(d => num(d) <= 0.5), `${onde}: cartões da fileira alinhados (${m.fila.join('; ')})`);
      }
      assert.deepEqual([...erros, ...(velho ? velho.erros : [])], []);
      await ctx.close(); if(velho) await velho.ctx.close();
    }
    for(const l of antes) console.log(`# desalinhamento que já existia na main: ${l}`);
  });
});

/* ---------- Impressão por gerência com dado real (KO, 07/12/2026) ----------
   "Caderno GC e SV" e "Caderno das rotas" (seletor de páginas e "Imprimir"): na G2, AT, GU, RI e PO,
   (a) tudo marcado = o PDF de hoje (o #cadPdf e o do vendedor com "todas as rotas da gerência"), página a página e na
       mesma ordem, cada rota começando em página ímpar e o total de páginas das rotas par;
   (b) desmarcar uma supervisão / uma rota tira exatamente as folhas dela, e as rotas continuam em página ímpar;
   (d) antes x depois contra a main (o caderno.js e o app.css de REF_PRE_IMP): os botões de hoje geram as MESMAS páginas
       (HTML do palco) e os mesmos nomes de arquivo; o seletor com tudo marcado gera as mesmas páginas que eles.
   As bibliotecas do PDF são de mentira (o html2canvas guarda o HTML de cada página); só contagens e códigos na tabela. */
describe('Impressão por gerência com dado real (dois botões e seletor de páginas)', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const GCS = (P.GC_ATIVAS || Object.keys(P.DATA)).filter(g => P.DATA[g]);
  const ESCOLHIDAS = ['G2', 'AT', 'GU', 'RI', 'PO'].filter(g => GCS.includes(g));
  const REF_PRE_IMP = '25aa7d6';
  const daMain = arq => { try { return execSync(`git show ${REF_PRE_IMP}:frontend/${arq}`, {cwd: path.resolve(FRONT, '..'),
    stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024}).toString(); } catch(e) { return null; } };
  const escolhe = async (page, campo, valor) => {
    if(campo === 'cadGc' && await page.$('#bosGcMenu')) await page.selectOption('#bosGcMenu', 'gc:' + valor);
    else await page.selectOption('#' + campo, valor);
    await page.waitForFunction(([c, v]) => document.getElementById(c).value === v, [campo, valor]);
  };
  const vaiCaderno = async page => {
    await page.click('#boAba-caderno');
    await page.waitForFunction(() => !document.getElementById('cad').hidden &&
      document.getElementById('cadFolhas').innerHTML !== '');
  };
  const FALSAS = () => {
    window.__html = [];
    window.html2canvas = async el => { window.__html.push(el.outerHTML);
      return {width: 1, height: 1, toDataURL: () => 'data:image/jpeg;base64,AA'}; };
    window.jspdf = {jsPDF: function(){
      this.addPage = () => {}; this.addImage = () => {}; this.setProperties = () => {}; this.viewerPreferences = () => {};
      this.output = () => { window.__pdf = window.__html.slice(); return new Blob(['x'], {type: 'text/plain'}); };
    }};
    window.__nomes = [];
    RS.salvaPdf = async (blob, nome) => { window.__nomes.push(nome); return 'salvo'; };
  };
  // gera pelo botão e devolve {html: [página...], nome}
  const gera = async (page, clica) => {
    await page.evaluate(() => { window.__pdf = null; window.__html = []; });
    await clica();
    await page.waitForFunction(() => window.__pdf && !document.querySelector('.cadAcoes [aria-busy]'), null, {timeout: 600000});
    const r = await page.evaluate(() => ({html: window.__pdf, nome: window.__nomes[window.__nomes.length - 1]}));
    // a coluna R. M.A saiu em 09/12/2026: as páginas dos dois lados são comparadas sem ela (CAD_INV.semRmaHtml)
    return {...r, html: r.html.map(h => CAD_INV.semRmaHtml(h))};
  };
  const viaSeletor = (page, t, antesDeGerar) => gera(page, async () => {
    await page.click(t === 'rotas' ? '#cadImpRotas' : '#cadImpGcSv');
    await page.waitForFunction(() => !document.getElementById('cadSel').hidden);
    if(antesDeGerar) await antesDeGerar();
    await page.click('#cadSelPdf');
  });
  const rotaDe = h => (/data-rota="([^"]+)"/.exec(h) || [])[1];
  const folhaDe = h => h.replace(/<div class="cadFolio">Folha \d+ de \d+<\/div>/, '');
  const iniciosImpares = hs => { const ini = {}; hs.forEach((h, i) => { const r = rotaDe(h); if(!(r in ini)) ini[r] = i + 1; });
    return Object.values(ini).every(i => i % 2 === 1); };

  test('(a)(b)(d) G2, AT, GU, RI e PO: tudo marcado = o PDF de hoje; seleção parcial; antes x depois contra a main',
    {skip: (!daMain('js/caderno.js') && `sem o commit ${REF_PRE_IMP}`) || (P.FECHAMENTO && 'payload em fechamento')}, async () => {
    // a main: os dois botões de hoje (#cadPdf e o do vendedor com "todas as rotas da gerência")
    const velho = await abre(1440, undefined, {'/js/caderno.js': () => daMain('js/caderno.js'),
      '/js/caderno_vendedor.js': () => daMain('js/caderno_vendedor.js'), '/css/app.css': () => daMain('css/app.css')});
    await entra(velho.page, {perfil: 'bo', gc: GCS[0]});
    await vaiCaderno(velho.page);
    velho.page.on('dialog', d => d.accept());
    await velho.page.evaluate(FALSAS);
    const novo = await abre(1440);
    await entra(novo.page, {perfil: 'bo', gc: GCS[0]});
    await vaiCaderno(novo.page);
    novo.page.on('dialog', d => d.accept());
    await novo.page.evaluate(FALSAS);
    const tabela = [];
    for(const gc of ESCOLHIDAS){
      const res = {};
      for(const [lado, {page}] of [['main', velho], ['branch', novo]]){
        await escolhe(page, 'cadGc', gc);
        await escolhe(page, 'cadNivel', 'gc');
        res[lado + 'Gc'] = await gera(page, () => page.click('#cadPdf'));
        await escolhe(page, 'cadNivel', 'cv');
        await page.selectOption('#cadCvEsc', 'gc');
        res[lado + 'Rotas'] = await gera(page, () => page.click('#cadCvPdf'));
        await escolhe(page, 'cadNivel', 'gc');
      }
      // (d) os botões de hoje continuam gerando as mesmas páginas e os mesmos nomes
      assert.deepEqual(res.branchGc, res.mainGc, `${gc}: #cadPdf igual à main`);
      assert.deepEqual(res.branchRotas, res.mainRotas, `${gc}: PDF do vendedor da gerência igual à main`);
      // (a) o seletor com tudo marcado = o PDF de hoje, página a página (folio incluído), com o sufixo no nome
      const page = novo.page;
      const gcsv = await viaSeletor(page, 'gcsv');
      assert.deepEqual(gcsv.html, res.mainGc.html, `${gc}: Caderno GC e SV = o PDF de hoje`);
      assert.equal(gcsv.nome, res.mainGc.nome.replace(/\.pdf$/, '_GC_SV.pdf'));
      const rotas = await viaSeletor(page, 'rotas');
      assert.deepEqual(rotas.html, res.mainRotas.html, `${gc}: Caderno das rotas = o PDF de hoje da gerência`);
      assert.equal(rotas.nome, res.mainRotas.nome.replace(/\.pdf$/, '_rotas.pdf'));
      assert.equal(rotas.html.length % 2, 0, `${gc}: total de páginas das rotas par`);
      assert.ok(iniciosImpares(rotas.html), `${gc}: cada rota começa em página ímpar`);
      const nRotas = new Set(rotas.html.map(rotaDe)).size;
      const brancos = rotas.html.filter(h => /data-vazio="1"/.test(h)).length;
      // (b) desmarcar a 1ª supervisão com folha / a 1ª rota tira exatamente as folhas dela
      const sv = await page.evaluate(gc => cadSvsComFolha(P, gc)[0], gc);
      const semSv = await viaSeletor(page, 'gcsv', () => page.click(`#cadSelLista .cadSelGrupo[data-g="${sv}"] legend input`));
      const esperaSv = res.mainGc.html.filter(h => !h.includes(`<span class="cadEsc">${sv} · `)).map(folhaDe);
      assert.deepEqual(semSv.html.map(folhaDe), esperaSv, `${gc}: sem as folhas da ${sv}`);
      let r1 = '';
      if(rotas.html.length){
        r1 = rotaDe(rotas.html[0]);
        const semR = await viaSeletor(page, 'rotas', () => page.click(`#cadSelLista input[value="${r1}"]`));
        assert.deepEqual(semR.html.map(folhaDe), res.mainRotas.html.filter(h => rotaDe(h) !== r1).map(folhaDe),
          `${gc}: sem as folhas da rota ${r1}`);
        assert.ok(iniciosImpares(semR.html) && semR.html.length % 2 === 0, `${gc}: sem a ${r1}, rotas em página ímpar`);
      }
      tabela.push([gc, gcsv.html.length, nRotas, rotas.html.length, brancos, `${sv} −${gcsv.html.length - semSv.html.length}`,
        r1 ? `${r1} −${res.mainRotas.html.filter(h => rotaDe(h) === r1).length}` : '—']);
    }
    console.log(`# Impressão por gerência (dado real): ${P.MES_LABEL}, dia útil ${P.DIA_ONTEM}/${P.TOTAL_DIAS_UTEIS}`);
    console.log('# | GC | páginas GC/SV | rotas | páginas das rotas | versos em branco | sem 1 SV | sem 1 rota |');
    console.log('# |---|---|---|---|---|---|---|');
    for(const l of tabela) console.log(`# | ${l.join(' | ')} |`);
    assert.deepEqual(velho.erros, []); assert.deepEqual(novo.erros, []);
    await velho.ctx.close(); await novo.ctx.close();
  });

  test('(e) o seletor em 360/390/1000/1440 px com dado real (G2): sem rolagem lateral, lista rolando por dentro', async () => {
    for(const largura of [360, 390, 1000, 1440]){
      const {page, ctx, erros} = await abre(largura);
      await entra(page, {perfil: 'bo', gc: GCS[0]});
      await vaiCaderno(page);
      await escolhe(page, 'cadGc', ESCOLHIDAS[0]);
      for(const t of ['gcsv', 'rotas']){
        if(await page.evaluate(t => document.getElementById(t === 'rotas' ? 'cadImpRotas' : 'cadImpGcSv').disabled, t)) continue;
        await page.click(t === 'rotas' ? '#cadImpRotas' : '#cadImpGcSv');
        await page.waitForFunction(() => !document.getElementById('cadSel').hidden);
        const g = await page.evaluate(() => {
          const c = document.querySelector('.cadSelCaixa').getBoundingClientRect(), l = document.getElementById('cadSelLista');
          return {lateral: document.documentElement.scrollWidth - innerWidth,
            dentro: c.left >= 0 && c.right <= innerWidth + .5 && c.top >= 0 && c.bottom <= innerHeight + .5,
            listaLat: l.scrollWidth - l.clientWidth, rolaDentro: l.scrollHeight > l.clientHeight};
        });
        assert.ok(g.lateral <= 0 && g.listaLat <= 0, `${largura} ${t}: sem rolagem lateral`);
        assert.ok(g.dentro, `${largura} ${t}: a caixa dentro da tela`);
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => document.getElementById('cadSel').hidden), true, `${largura} ${t}: ESC fecha`);
      }
      assert.deepEqual(erros, []);
      await ctx.close();
    }
  });
});

/* ---------- Tela da rota mais leve com dado real (KO, 08/12/2026; PN-60, R-EXE-10, R-UI-16) ----------
   (a) recontagem INDEPENDENTE (rota_invariantes.js, só os JSONs e as planilhas do caderno) numa rota de cada gerência
   liberada (G1 G2 G3 AP IT MO) e numa Neutraliza, entrando pelo perfil Rota (abre na aba "Rota"); (b) antes x depois
   contra a main f27ab58: fora da rota (Diretoria, gerência, grupo, supervisão) o #exec, os cards e a 1ª cascata iguais;
   (c) 360/390/430/1000/1440 px nos dois fundos sem rolagem lateral nem corte, e o cabeçalho + faixa + Categorias em
   390 x 700. Só códigos de rota e contagens no log (nunca nome nem PV de cliente). */
const RL_INV = require('./rota_invariantes.js');
describe('Tela da rota com dado real', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const REF = 'f27ab58';
  const FRONT_PRE = (() => { try {
    const arq = f => execSync(`git show ${REF}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; } })();
  const N = new Set(P.NEUTRALIZA_ROTAS || []), V = new Set([...(P.VIRTUAIS_ROTAS || []), ...(P.EVENTUAIS_ROTAS || [])]);
  const ordem = (a, b) => a.localeCompare(b, 'pt-BR', {numeric: true});
  const opcao = g => ({IT: 'IT+MO', MO: 'IT+MO', PA: 'PA+DI', DI: 'PA+DI', GU: 'GU+PO', PO: 'GU+PO', UR: 'UR+RI', RI: 'UR+RI'})[g] || g;
  const rotaDe = (g, neu) => { for(const sv of Object.keys(P.DATA[g] || {}).sort(ordem)) for(const r of Object.keys(P.DATA[g][sv]).sort(ordem))
    if(!V.has(r) && N.has(r) === !!neu) return {gc: g, sv, rota: r}; return null; };
  const ROTAS = [...['G1', 'G2', 'G3', 'AP', 'IT', 'MO'].map(g => rotaDe(g)), rotaDe('G2', true) || rotaDe('G1', true)].filter(Boolean);
  const cv = CV_INV.lePlanilhaCv(DIR_JS), pl = CAD_INV.lePlanilha(DIR_JS);
  const confere = async (page, x) => {
    await page.waitForSelector('#rlTopo');
    await page.waitForFunction(() => !ONLINE || !document.querySelector('#exGauges .gCard.rlG[data-online=""]') || P.FECHAMENTO);
    const ON = await page.evaluate(() => ONLINE), inc = await page.evaluate(() => CONFIG.INCENTIVO_ATIVO !== false);
    const e = RL_INV.esperado(P, ON, x.rota, {incentivo: inc, cv, pl});
    return {e, dif: RL_INV.compara(e, await RL_INV.le(page))};
  };

  test('(a) recontagem independente numa rota de cada gerência liberada e numa Neutraliza; abre na aba "Rota"', async () => {
    assert.ok(ROTAS.length >= 7, ROTAS.map(x => x.rota).join(' '));
    const tab = [];
    for(const x of ROTAS){
      const {page, ctx, erros} = await abre(390);
      await entra(page, {perfil: 'rota', gc: opcao(x.gc), rota: x.rota});
      assert.equal(await page.$eval('.tab.on', t => t.dataset.g), 'EXEC', `${x.rota}: aba inicial`);
      const {e, dif} = await confere(page, x);
      assert.deepEqual(dif, [], x.rota);
      const h = e.hoje || {};
      tab.push(`| ${x.gc} | ${x.rota}${N.has(x.rota) ? ' (Neutraliza)' : ''} | ${e.pace}% | ${e.visitas} | ${e.cat.x}/${e.cat.n} | ` +
        `${e.cobRitmo.x}/${e.cobRitmo.n} | ${[h.sc, h.ped, h.jaon, h.ja].map(v => v == null ? '—' : v).join('/')} | ` +
        `${e.semDia ? Object.entries(e.semDia).map(([d, n]) => d + ' ' + n).join(', ') : '—'} | ` +
        `${e.vz ? Object.entries(e.vz.porDia).map(([d, n]) => d + ' ' + n).join(', ') : '—'} | ${e.cob.length} |`);
      assert.deepEqual(erros, [], x.rota);
      await ctx.close();
    }
    console.log(['| GC | Rota | Ritmo | Visitas | Cat. | Cob. | Sem compra/Pediu/Comprou+on/Já | Sem compra por dia | VZ por dia | Itens |',
      '|---|---|---|---|---|---|---|---|---|---|', ...tab].join('\n'));
  });

  test(`(b) antes x depois (main ${REF}): fora da rota a Executiva, os cards e a cascata iguais`, {skip: !FRONT_PRE && `sem o commit ${REF}`}, async () => {
    const g2 = rotaDe('G2');
    for(const ent of [{perfil: 'dir'}, {perfil: 'gc', gc: 'G1'}, {perfil: 'gc', gc: 'IT+MO'}, {perfil: 'sv', gc: 'G2', sv: g2.sv}]){
      const onde = JSON.stringify(ent);
      const [novo, velho] = [await abre(1280), await abre(1280, null, FRONT_PRE)];
      for(const x of [novo, velho]){ await entra(x.page, ent); await x.page.waitForSelector('#exGauges .gCard'); }
      assert.equal(await execHtml(novo.page), await execHtml(velho.page), `${onde}: Executiva`);
      for(const aba of ['VOLUME', 'ICS_GC']){
        for(const x of [novo, velho]) await x.page.evaluate(a => document.querySelector(`.tab[data-g="${a}"]`).click(), aba);
        assert.equal(await novo.page.innerHTML('#lista'), await velho.page.innerHTML('#lista'), `${onde} ${aba}: cards`);
        const k = (await novo.page.$$eval('#lista .ind[data-k]', es => es.map(e => e.dataset.k)))[0];
        for(const x of [novo, velho]) await x.page.click(`#lista .ind[data-k="${k}"]`);
        assert.equal(await novo.page.innerHTML('#drw'), await velho.page.innerHTML('#drw'), `${onde} ${aba}: cascata`);
        for(const x of [novo, velho]) await x.page.keyboard.press('Escape');
      }
      assert.deepEqual([...novo.erros, ...velho.erros], [], onde);
      for(const x of [novo, velho]) await x.ctx.close();
    }
  });

  test('(c) 360/390/430/1000/1440 px nos dois fundos: sem rolagem lateral nem corte; 390 x 700 até as Categorias', async () => {
    const x = rotaDe('G2'), linhas = [];
    for(const larg of [360, 390, 430, 1000, 1440]) for(const tema of ['preta', 'branca']){
      const {page, ctx, erros} = await abre(larg, tema);
      await page.setViewportSize({width: larg, height: 700});
      await entra(page, {perfil: 'rota', gc: x.gc, rota: x.rota});
      await page.waitForSelector('#rlTopo');
      const m = await page.evaluate(() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
        fim: Math.round(document.getElementById('exGauges').getBoundingClientRect().bottom + scrollY),
        corte: [...document.querySelectorAll('#rlTopo *, #exGauges *, #exRota *')].filter(e => e.getClientRects().length &&
          getComputedStyle(e).overflow === 'hidden' && e.scrollWidth > e.clientWidth + 1 && !e.closest('.rolaX') &&
          !e.classList.contains('sr-only')).length}));
      assert.ok(m.sw <= m.cw, `${larg} ${tema}: rolagem lateral`);
      assert.equal(m.corte, 0, `${larg} ${tema}: cortado`);
      if(larg === 390) assert.ok(m.fim <= 700, `390 x 700: Categorias até ${m.fim} px`);
      linhas.push(`${larg} ${tema}: Categorias até ${m.fim} px`);
      assert.deepEqual(erros, [], `${larg} ${tema}`);
      await ctx.close();
    }
    console.log(linhas.join('\n'));
  });
});

/* =====================================================================
   Fechamentos dos meses anteriores com dado real (Etapa B, 08/12/2026; fechamentos.js; as invariantes da Parte BF em
   fechamentos_invariantes.js, recontagem INDEPENDENTE do arquivo, sem nenhuma função do front).
   FECHAMENTOS_REAL=/tmp/real/fechamentos.json (`git show origin/main:frontend/data/fechamentos.json`).
   (a) as 16 gerências e a 1ª supervisão de cada (e a Neutraliza, se houver), nos 3 meses: cada célula = o arquivo; o
   total da gerência = o GC do arquivo, com a tabela do resíduo (GC − Σ linhas − notas: arredondamento do arquivo, que
   grava cada rota com uma casa); (b) o arquivo servido = o da main (o aceite contra o Flash é o da Etapa A, PR #86);
   (c) selo com e sem a data no CONFIG; (d) 360/390/1000/1440 px nas duas maiores gerências, sem rolagem nem corte.
   ===================================================================== */
const FECH_INV = require('./fechamentos_invariantes.js');
describe('Fechamentos dos meses anteriores com dado real', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const ARQ_F = FECHAMENTOS || path.join(FRONT, 'data', 'fechamentos.json');
  const F = fs.existsSync(ARQ_F) ? JSON.parse(fs.readFileSync(ARQ_F, 'utf-8')) : null;
  const ordem = () => F.MESES.map(m => m.ANOMES).sort().reverse();
  const vai = async page => { await page.click('#bosMenu [data-tela="fechamentos"]');
    await page.waitForFunction(() => BOS.estado().tela === 'fechamentos' && !!document.getElementById('fchPainel')); };
  const gcMenu = async (page, gc) => { await page.selectOption('#bosGcMenu', 'gc:' + gc);
    await page.waitForFunction(g => BOS.estado().gc === g && !!document.getElementById('fchPainel'), gc); };
  const naFaixa = async (page, sv) => { await page.selectOption('#bosSv', sv); await page.waitForFunction(v => BOS.estado().sv === v, sv); };
  const mes = async (page, a) => { await page.click(`#fchAba-${a}`);
    await page.waitForFunction(a => document.getElementById('fchPainel').dataset.anomes === a, a); };

  test('(a) 16 gerências e a 1ª supervisão de cada, nos 3 meses: cada célula = o arquivo; total = GC do arquivo', {skip: !F && 'sem o fechamentos.json'}, async () => {
    const {page, ctx, erros} = await abre(1440);
    await entra(page, {perfil: 'bo', gc: P.GC_ATIVAS[0], tela: null});
    await vai(page);
    const tab = [], res = [];
    let cel = 0;
    for(const gc of P.GC_ATIVAS){
      await gcMenu(page, gc);
      const svs = await page.$$eval('#bosSv option', os => os.map(o => o.value).filter(Boolean));
      const escopos = [{gc, sv: ''}, {gc, sv: svs.find(v => v !== 'Neutraliza')}, ...(svs.includes('Neutraliza') ? [{gc, sv: 'Neutraliza'}] : [])];
      for(const e of escopos){
        await naFaixa(page, e.sv);
        for(const a of ordem()){
          await mes(page, a);
          const x = FECH_INV.esperado(F, P, e, a), r = FECH_INV.compara(x, await page.evaluate(FECH_INV.LE));
          assert.deepEqual(r.dif, [], `${gc} ${e.sv} ${a}`);
          cel += r.n;
          if(!e.sv && !x.vazio){
            const c = x.cats[0], notas = c.notas.reduce((s, n) => s + n.real, 0);
            const m = F.MESES.find(q => q.ANOMES === a);
            assert.ok(Math.abs(c.total.real - m.GC[gc][m.IND.indexOf(c.k)][1]) < 1e-9, `${gc} ${a}: total = GC do arquivo`);
            // o resíduo de cada categoria (GC − Σ linhas − notas), só arredondamento
            x.cats.forEach(q => { if(q.total.real == null) return;
              const rr = q.total.real - (q.somaLinhas ? q.somaLinhas.real : 0) - q.notas.reduce((s, n) => s + n.real, 0);
              const rm = q.total.meta - (q.somaLinhas ? q.somaLinhas.meta : 0) - q.notas.reduce((s, n) => s + n.meta, 0);
              res.push(Math.max(Math.abs(rr), Math.abs(rm)));
              assert.ok(Math.abs(rr) < 0.5 && Math.abs(rm) < 0.5, `${gc} ${a} ${q.k}: resíduo ${rr.toFixed(2)} / ${rm.toFixed(2)}`); });
            tab.push(`${('GC.' + gc).padEnd(6)} | ${a} | Refri Meta ${FECH_INV.tVol(c.total.meta).padStart(11)} | Real ${FECH_INV.tVol(c.total.real).padStart(11)} | ` +
              `${FECH_INV.tPct(c.total.pct).padStart(7)} | linhas ${c.linhas.length} | notas Real ${FECH_INV.tVol(notas)}`);
          }
        }
      }
      await naFaixa(page, '');
    }
    console.log('# Fechamentos (a) | gerência | mês | Refrigerantes do total (= GC do arquivo) | linhas | notas (virtuais + EV*) |\n' +
      tab.map(t => '# ' + t).join('\n') + `\n# células conferidas: ${cel}; maior resíduo GC − Σ linhas − notas: ${Math.max(...res).toFixed(2)} cx`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test('(b) o arquivo servido é o da main (o aceite contra o Flash do M-1 é o da Etapa A, PR #86)', {skip: !F && 'sem o fechamentos.json'}, () => {
    let main;
    try { main = execSync('git show origin/main:frontend/data/fechamentos.json', {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26}).toString(); }
    catch(e) { return; }
    assert.deepEqual(F, JSON.parse(main));
    const m1 = F.MESES.slice().sort((a, b) => b.ANOMES.localeCompare(a.ANOMES))[0];
    console.log(`# Fechamentos (b) M-1 = ${m1.MES_LABEL} (${m1.ANOMES}), consultado em ${m1.CONSULTADO_EM}; BAND Refrigerantes ` +
      `Meta ${FECH_INV.tVol(m1.GC.BAND[0][0])} · Real ${FECH_INV.tVol(m1.GC.BAND[0][1])}`);
  });

  test('(c) selo: sem data no CONFIG = Prévia; com data = Fechado oficialmente em dd/mm', {skip: !F && 'sem o fechamentos.json'}, async () => {
    const [m1, m2] = ordem();
    const cfg = fs.readFileSync(path.join(FRONT, 'js', 'config.js'), 'utf-8').replace(/FLASH_FECHAMENTO_OFICIAL: Object\.freeze\(\{[^}]*\}\)/,
      `FLASH_FECHAMENTO_OFICIAL: Object.freeze({"${m2}": "2026-11-11"})`);
    const {page, ctx, erros} = await abre(1440, undefined, {'/js/config.js': () => cfg});
    await entra(page, {perfil: 'bo', gc: 'G2', tela: null});
    await vai(page);
    await mes(page, m2);
    let s = (await page.evaluate(FECH_INV.LE)).selo;
    assert.deepEqual([s.tipo, s.texto], ['fechado', 'Fechado oficialmente em 11/11']);
    await mes(page, m1);
    s = (await page.evaluate(FECH_INV.LE)).selo;
    assert.equal(s.tipo, 'previa');
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test('(d) 360/390/1000/1440 px nas duas maiores gerências: sem rolagem lateral nem número cortado', {skip: !F && 'sem o fechamentos.json'}, async () => {
    const m1 = F.MESES.slice().sort((a, b) => b.ANOMES.localeCompare(a.ANOMES))[0];
    const maiores = P.GC_ATIVAS.slice().sort((a, b) => Object.values(m1.GC_DA_ROTA).filter(g => g === b).length -
      Object.values(m1.GC_DA_ROTA).filter(g => g === a).length).slice(0, 2);
    for(const largura of [360, 390, 1000, 1440]){
      const {page, ctx, erros} = await abre(largura);
      await entra(page, {perfil: 'bo', gc: maiores[0], tela: null});
      await vai(page);
      for(const gc of maiores){
        await gcMenu(page, gc);
        for(const a of ordem()){
          await mes(page, a);
          const g = await page.evaluate(() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
            corta: [...document.querySelectorAll('#fchPainel td, #fchPainel th, .fchEvoP, .fchAba')].filter(e => e.scrollWidth > e.clientWidth + 1).length}));
          assert.ok(g.sw <= g.cw, `${largura} ${gc} ${a}: rolagem lateral`);
          assert.equal(g.corta, 0, `${largura} ${gc} ${a}: cortado`);
        }
      }
      assert.deepEqual(erros, []);
      await ctx.close();
    }
  });
});

/* Aba Prêmia Band e o selo "BATEU!" com dado real (KO, 09/12/2026; invariantes em premia_invariantes.js, as mesmas da Parte PB
   do front.test.js). (a) recontagem INDEPENDENTE de cada item na Diretoria, em cada gerência, no IT+MO, numa supervisão de
   cada gerência e em 3 rotas (mista, segmentada, Neutraliza); KS TT da Prêmia = KS TT do ICS GC no mesmo escopo; e as
   mesmas somas = o TOTAL dos cartões do Caderno de Vendas (montaCaderno com os 9 itens) da gerência e de cada supervisão.
   (b) o selo nos cards da Prêmia, de Novos Negócios e do Todos a Bordo e o topo, com e sem o online. (c) antes x depois
   contra a main (REF): Volume, ICS GC, a Executiva, a cascata e o Resumo iguais; em Novos Negócios e Todos a Bordo só o
   selo (onde Real + online >= Meta) e o card do topo mudam. (d) 360/390/1000/1440 px, painel aberto e recolhido. Imprime
   só totais e códigos. */
const PB_INV = require('./premia_invariantes.js');
describe('Prêmia Band e o selo BATEU! com dado real (KO, 09/12/2026)', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8')), ONF = JSON.parse(fs.readFileSync(ONLINE, 'utf-8'));
  const REF = '2317f03';
  const FRONT_PRE = (() => { try {
    const arq = f => execSync(`git show ${REF}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js', 'js/config.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; } })();
  const CV = CV_INV.lePlanilhaCv(DIR_JS), PL = CAD_INV.lePlanilha(DIR_JS), ITENS = PB_INV.itensPb(CV, PL);
  const N = new Set(P.NEUTRALIZA_ROTAS || []), V = new Set([...(P.VIRTUAIS_ROTAS || []), ...(P.EVENTUAIS_ROTAS || [])]);
  const ordem = (a, b) => a.localeCompare(b, 'pt-BR', {numeric: true});
  const opcao = g => ({IT: 'IT+MO', MO: 'IT+MO', PA: 'PA+DI', DI: 'PA+DI', GU: 'GU+PO', PO: 'GU+PO', UR: 'UR+RI', RI: 'UR+RI'})[g] || g;
  const GCS = Object.keys(P.DATA);
  const svDe = g => Object.keys(P.DATA[g]).sort(ordem).find(s => Object.keys(P.DATA[g][s]).some(r => !N.has(r) && !V.has(r)));
  const gcDaRota = r => GCS.find(g => Object.values(P.DATA[g]).some(s => s[r]));
  const segRota = r => ((CV.escoposRota || {})[r] || {}).segmento;
  const todasRotas = GCS.flatMap(g => Object.values(P.DATA[g]).flatMap(s => Object.keys(s))).filter(r => !V.has(r)).sort(ordem);
  const ROTAS = [todasRotas.find(r => !N.has(r) && segRota(r) === 'MISTA'), todasRotas.find(r => !N.has(r) && segRota(r) === 'SEGMENTADA'),
    todasRotas.find(r => N.has(r))].filter(Boolean);
  const poeGc = (page, g) => page.evaluate(g => { const s = document.getElementById('fgc');
    s.value = g; s.dispatchEvent(new Event('change', {bubbles: true})); }, g);
  const vaiPb = (page, a) => page.evaluate(a => { const t = document.querySelector(`.tab[data-g="${a}"]`); if(t && !t.hidden) t.click(); }, a);
  const fmt = v => v == null ? '—' : Math.round(v).toLocaleString('pt-BR');
  const leNum = s => { const t = String(s || '').replace('R$', '').replace(/\./g, '').replace(',', '.').replace('−', '-').trim();
    return t === '' || t === '—' ? null : Number(t); };
  // TOTAL do cartão do Caderno (montaCaderno com os 9 itens da Prêmia como cartões): Meta e Real como texto da folha
  const caderno = (page, esc) => page.evaluate(([esc, its]) => {
    const cart = t => its.filter(it => t(it.tipo)).map(it => ({fonte: it.fonte, chave: it.chave, tipo: it.tipo, progs: []}));
    const m = montaCaderno(P, {...esc, cartoes: {segmento: 'MISTA', vol: cart(t => t !== 'COBERTURA'), cob: cart(t => t === 'COBERTURA')}});
    const out = {};
    for(const f of m.folhas) for(const c of f.cartoes){ const t = c.linhas[0]; out[`${c.fonte}|${c.k}`] = [t.cels[0].txt, t.cels[1].txt]; }
    return out;
  }, [esc, ITENS]);
  const confereCaderno = (cad, e, onde) => {
    for(const x of e.itens){
      const it = ITENS.find(i => i.key === x.key), c = cad[`${it.fonte}|${it.chave}`];
      if(x.off){ assert.ok(!c || c[0] === '', `${onde} ${x.key}: Caderno com número e o painel sem o item`); continue; }
      const casas = it.fonte === 'itv' ? 1 : 0, tol = casas ? 0.051 : 0.51;
      assert.ok(Math.abs(leNum(c[0]) - x.meta) <= tol, `${onde} ${x.key}: Meta do Caderno ${c[0]} x ${x.meta}`);
      assert.ok(Math.abs(leNum(c[1]) - x.real) <= tol, `${onde} ${x.key}: Real do Caderno ${c[1]} x ${x.real}`);
    }
  };
  const tabela = [];
  const linhaTab = (onde, e) => tabela.push(`| ${onde} | ${e.itens.map(x => x.off ? '—' :
    `${fmt(x.meta)}/${fmt(x.real)}${x.fonte === 'itv' ? `/${fmt(x.tend)}/${fmt(x.md)}` : ''}${x.bateu ? ' ✓' : ''}`).join(' | ')} | ${e.topo.x}/${e.topo.n} |`);
  const confereAba = async (page, rotas, onde) => {
    await vaiPb(page, 'PREMIA');
    const ON = await page.evaluate(() => ONLINE), st = await page.evaluate(() => CONFIG.STATUS_INCLUI_ONLINE === true);
    const e = PB_INV.esperado(P, ON, rotas, ITENS, {statusOnline: st});
    assert.deepEqual(PB_INV.compara(e, await page.evaluate(eval(PB_INV.LE_PB))), [], onde);
    // KS TT da Prêmia = KS TT do ICS GC no mesmo escopo (o MESMO card: Meta, Real e Diferença)
    const ks = await page.$eval('#lista .ind[data-k="KS TT"] .cl', el => el.textContent.replace(/\s+/g, ' ')).catch(() => null);
    await vaiPb(page, 'ICS_GC');
    const ics = await page.$eval('#lista .ind[data-k="KS TT"] .cl', el => el.textContent.replace(/\s+/g, ' ')).catch(() => null);
    assert.equal(ks, ics, `${onde}: KS TT da Prêmia x ICS GC`);
    // o selo em Novos Negócios e no Todos a Bordo, pela recontagem (as rotas do card: todas no NN; com o item, no Todos a Bordo)
    for(const a of ['NOVOS_NEG', 'INCENTIVO']){
      await vaiPb(page, a);
      const tela = await page.evaluate(eval(PB_INV.LE_BATEU));
      for(const [k, c] of Object.entries(tela)){
        const r = PB_INV.bateuCob(P, ON, k, rotas);
        assert.equal(c.bateu, !!(r && r.bateu), `${onde} ${a} ${k}: BATEU!`);
        if(c.bateu) assert.ok(!c.falta, `${onde} ${a} ${k}: "faltam" com o selo`);
      }
    }
    return e;
  };

  test('(a) e (b) recontagem independente por escopo, KS TT = ICS GC, = Caderno, e o selo BATEU!', {timeout: 900000}, async () => {
    assert.equal(ITENS.length, 9, ITENS.map(i => i.key).join(', '));
    assert.deepEqual(PB_INV.cargosPb(PL), ['SUPERVISOR'], 'o GERENTE COMERCIAL não tem a Prêmia Band');
    const {page, ctx, erros} = await abre(1440);
    await entra(page, {perfil: 'dir'});
    for(const g of ['', ...GCS]){
      await poeGc(page, g);
      const rotas = PB_INV.rotasEscopo(P, g ? {nivel: 'gc', gc: g} : {nivel: 'dir'});
      const e = await confereAba(page, rotas, g ? `GC.${g}` : 'BAND');
      linhaTab(g ? `GC.${g}` : 'BAND', e);
      if(g) confereCaderno(await caderno(page, {nivel: 'gc', gc: g}), e, `Caderno GC.${g}`);
    }
    assert.deepEqual(erros, [], 'Diretoria');
    await ctx.close();
    const casos = [{ent: {perfil: 'gc', gc: 'IT+MO'}, esc: {nivel: 'gc', gc: 'IT+MO'}, onde: 'GC.IT+MO'},
      ...GCS.map(g => ({ent: {perfil: 'sv', gc: opcao(g), sv: svDe(g)}, esc: {nivel: 'sv', gc: g, sv: svDe(g)}, onde: svDe(g), gc: g})),
      ...ROTAS.map(r => ({ent: {perfil: 'rota', gc: opcao(gcDaRota(r)), rota: r}, esc: {nivel: 'rota', rota: r},
        onde: `Rota ${r} (${N.has(r) ? 'Neutraliza' : segRota(r)})`}))];
    for(const x of casos){
      const {page, ctx, erros} = await abre(1440);
      await entra(page, x.ent);
      const e = await confereAba(page, PB_INV.rotasEscopo(P, x.esc), x.onde);
      linhaTab(x.onde, e);
      if(x.esc.nivel === 'sv'){
        // a folha da supervisão soma todas as rotas dela (as Neutraliza e as virtuais também); o card, só as normais
        const todas = Object.keys(P.DATA[x.gc][x.esc.sv]);
        confereCaderno(await caderno(page, {nivel: 'sv', gc: x.gc, sv: x.esc.sv}),
          PB_INV.esperado(P, null, todas, ITENS, {}), `Caderno ${x.onde}`);
      }
      // sem online.json: o selo e o topo só pelo Real
      await page.evaluate(() => { ONLINE = null; render(); });
      await vaiPb(page, 'PREMIA');
      assert.deepEqual(PB_INV.compara(PB_INV.esperado(P, null, PB_INV.rotasEscopo(P, x.esc), ITENS, {statusOnline: true}),
        await page.evaluate(eval(PB_INV.LE_PB))), [], `${x.onde} sem online`);
      assert.deepEqual(erros, [], x.onde);
      await ctx.close();
    }
    console.log(['| Escopo | ' + ITENS.map(i => i.key.replace(/^PB it. /, '')).join(' | ') + ' | na meta |',
      '|---|' + ITENS.map(() => '---|').join('') + '---|', ...tabela].join('\n'));
  });

  test(`(c) antes x depois (main ${REF}): Volume, ICS GC, Executiva, cascata e Resumo iguais; NN e Todos a Bordo só o selo e o topo`,
       {skip: !FRONT_PRE && `sem o commit ${REF}`, timeout: 900000}, async () => {
    const resumo = [];
    for(const ent of [{perfil: 'dir'}, {perfil: 'gc', gc: 'G1'}, {perfil: 'gc', gc: 'IT+MO'}, {perfil: 'sv', gc: 'G2', sv: svDe('G2')}]){
      const onde = JSON.stringify(ent);
      const [novo, velho] = [await abre(1280), await abre(1280, null, FRONT_PRE)];
      for(const x of [novo, velho]){ await entra(x.page, ent); await x.page.waitForSelector('#exGauges .gCard'); }
      assert.equal(await execHtml(novo.page), await execHtml(velho.page), `${onde}: Executiva`);
      const ON = await novo.page.evaluate(() => ONLINE), rotas = await novo.page.evaluate(() => rotasAtuais());
      let mud = 0;
      for(const aba of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
        for(const x of [novo, velho]) await vaiPb(x.page, aba);
        if(aba === 'VOLUME' || aba === 'ICS_GC'){
          assert.equal(await novo.page.innerHTML('#lista'), await velho.page.innerHTML('#lista'), `${onde} ${aba}: cards`);
          assert.equal(await novo.page.innerHTML('#cRitmo'), await velho.page.innerHTML('#cRitmo'), `${onde} ${aba}: topo`);
        } else {
          // card a card: igual, ou o selo no lugar da linha de ação (e só onde Real + online >= Meta)
          const cards = p => p.$$eval('#lista .ind', es => es.map(e => ({k: e.dataset.k || '', h: e.outerHTML,
            semAcao: (() => { const c = e.cloneNode(true); const a = c.querySelector('.acao'); if(a) a.remove(); return c.outerHTML; })(),
            bateu: !!e.querySelector('.acao.bateu')})));
          const [cn, cv] = [await cards(novo.page), await cards(velho.page)];
          assert.equal(cn.length, cv.length, `${onde} ${aba}: nº de cards`);
          cn.forEach((c, i) => {
            if(!c.bateu) return assert.equal(c.h, cv[i].h, `${onde} ${aba} ${c.k}: card`);
            mud++;
            assert.equal(c.semAcao, cv[i].semAcao, `${onde} ${aba} ${c.k}: fora do selo`);
            const rs = aba === 'INCENTIVO' ? rotas.filter(r => { const b = (PB_INV.noDe(P)[r] || {indicators: {}}).indicators[c.k];
              return b && !b.unavailable; }) : rotas;
            const r = PB_INV.bateuCob(P, ON, c.k, rs);
            assert.ok(r && r.meta > 0 && (r.ro == null ? r.real : r.ro) >= r.meta, `${onde} ${aba} ${c.k}: selo sem Real + online >= Meta`);
          });
          // topo: o rótulo e a contagem com o online (x pode subir; n igual)
          const topo = p => p.evaluate(() => ({n: document.getElementById('nRitmo').textContent, rot: document.getElementById('lRitmo').textContent}));
          const [tn, tv] = [await topo(novo.page), await topo(velho.page)];
          const nn = s => Number((s.match(/\/\s*(\d+)/) || [])[1]), xx = s => Number((s.match(/^(\d+)/) || [])[1]);
          if(aba === 'INCENTIVO'){ assert.equal(tv.rot, 'Itens em 100%'); assert.equal(tn.rot, 'Itens na meta'); assert.equal(nn(tn.n), nn(tv.n), `${onde}: n`); }
          resumo.push(`${onde} ${aba}: topo ${tv.n.replace(/\s/g, '')} -> ${tn.n.replace(/\s/g, '')}`);
          assert.ok(aba !== 'INCENTIVO' || xx(tn.n) >= xx(tv.n), `${onde} ${aba}: x desceu`);
        }
        const k = (await novo.page.$$eval('#lista .ind[data-k]', es => es.map(e => e.dataset.k)))[0];
        if(k){
          for(const x of [novo, velho]) await x.page.click(`#lista .ind[data-k="${k}"]`);
          assert.equal(await novo.page.innerHTML('#drw'), await velho.page.innerHTML('#drw'), `${onde} ${aba}: cascata`);
          for(const x of [novo, velho]) await x.page.keyboard.press('Escape');
        }
      }
      assert.equal(await novo.page.innerHTML('#rsFolha'), await velho.page.innerHTML('#rsFolha'), `${onde}: Resumo`);
      resumo.push(`${onde}: ${mud} card(s) com o selo`);
      assert.deepEqual([...novo.erros, ...velho.erros], [], onde);
      for(const x of [novo, velho]) await x.ctx.close();
    }
    console.log(resumo.join('\n'));
  });

  for(const lado of ['aberto', 'recolhido'])
  test(`(d) 360/390/1000/1440 px, painel ${lado}: sem rolagem lateral, sem número cortado, abas rolando no celular`, {timeout: 600000}, async () => {
    for(const larg of [360, 390, 1000, 1440]) for(const ent of [{perfil: 'dir'}, {perfil: 'gc', gc: 'G2'}]){
      const {page, ctx, erros} = await abre(larg);
      await entra(page, ent);
      if(larg >= 1000 && (lado === 'recolhido') !== await page.evaluate(() => document.body.classList.contains('recolhido'))) await page.click('#ladoMenu');
      await vaiPb(page, 'PREMIA');
      await page.evaluate(() => mostraAbaAtiva());
      await page.waitForTimeout(150);
      const m = await page.evaluate(() => {
        const tabs = document.querySelector('.tab[data-g="PREMIA"]').parentNode, t = document.querySelector('.tab[data-g="PREMIA"]');
        const rb = tabs.getBoundingClientRect(), rt = t.getBoundingClientRect();
        return {sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
          corte: [...document.querySelectorAll('#lista [data-fit], #lista .obox b, #lista .bateuSelo, #lista .cl div')]
            .filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent),
          rola: tabs.scrollWidth > tabs.clientWidth + 1, aVista: rt.left >= rb.left - 1 && rt.right <= rb.right + 1,
          cards: document.querySelectorAll('#lista .ind').length};
      });
      const onde = `${larg} ${lado} ${JSON.stringify(ent)}`;
      assert.ok(m.sw <= m.cw, `${onde}: rolagem lateral`);
      assert.deepEqual(m.corte, [], `${onde}: cortado`);
      assert.equal(m.cards, ITENS.length, `${onde}: cards`);
      assert.ok(m.aVista, `${onde}: a aba Prêmia Band fora de vista`);
      if(larg < 1000) assert.ok(m.rola, `${onde}: a barra de abas rola de lado`);
      assert.deepEqual(erros, [], onde);
      await ctx.close();
    }
  });
});

/* =====================================================================
   Caderno sem a coluna "R. M.A" com dado real (KO, 09/12/2026). A coluna do real do mês anterior inteiro (chave
   MES_ANT_CHEIO, que continua no payload) saiu das folhas de GC e SV e do placar do caderno do vendedor; o rodapé
   perdeu a definição dela e a da pré-venda passou a ser a do PR #78 ("último dia com faturamento antes de hoje").
   Antes x depois contra a main de antes desta etapa (b5ada6c), servindo dela os três arquivos que a etapa toca
   (caderno.js, caderno_vendedor.js e app.css), com o MESMO payload:
   (a) nas 16 gerências, a folha da GC e cada supervisão com folha: as colunas = as de antes sem a R. M.A, os mesmos
       cartões na mesma ordem e nas mesmas folhas, cabeçalho, situação, % e cada célula que continua = a da main;
       o rodapé novo; a altura do cartão e o nº de linhas da grade iguais;
   (b) três rotas do caderno do vendedor (uma MISTA, uma SEGMENTADA e uma com DEL VALLE FRUT no placar): as colunas
       do placar sem a R. M.A, cada célula que continua = a da main, a carteira e o nº de folhas iguais;
   (c) o nº de páginas dos PDFs (cadernoCompleto e o das rotas) da G2 e das 16 gerências, antes x depois.
   Só códigos de gerência, supervisão e rota, contagens e totais no relatório.
   ===================================================================== */
describe('Caderno sem a coluna R. M.A com dado real (09/12/2026)', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const GCS = (P.GC_ATIVAS || Object.keys(P.DATA)).filter(g => P.DATA[g]);
  const PLCV = CV_INV.lePlanilhaCv(DIR_JS);
  const REF_PRE_RMA = 'b5ada6c';
  const daMain = arq => { try { return execSync(`git show ${REF_PRE_RMA}:frontend/${arq}`, {cwd: path.resolve(FRONT, '..'),
    stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024}).toString(); } catch(e) { return null; } };
  const ARQS = ['js/caderno.js', 'js/caderno_vendedor.js', 'css/app.css'];
  const escolhe = async (page, campo, valor) => {
    if(campo === 'cadGc' && await page.$('#bosGcMenu')) await page.selectOption('#bosGcMenu', 'gc:' + valor);
    else await page.selectOption('#' + campo, valor);
    await page.waitForFunction(([c, v]) => document.getElementById(c).value === v, [campo, valor]);
  };
  const vaiCaderno = async page => {
    await page.click('#boAba-caderno');
    await page.waitForFunction(() => !document.getElementById('cad').hidden &&
      document.getElementById('cadFolhas').innerHTML !== '');
  };
  // tira a R. M.A de uma linha LIDA DA TELA da main: é sempre a 1ª célula (na linha "sem meta" também)
  const semMa = cels => cels.slice(1);

  test('(a)-(c) antes x depois: 16 gerências, cada supervisão com folha, 3 rotas do vendedor e o nº de páginas',
    async t => {
    const velhos = Object.fromEntries(ARQS.map(a => ['/' + a, daMain(a)]));
    if(Object.values(velhos).some(v => !v)){ t.skip(`sem o commit ${REF_PRE_RMA}`); return; }
    const troca = Object.fromEntries(Object.entries(velhos).map(([k, v]) => [k, () => v]));
    const novo = await abre(1440), velho = await abre(1440, undefined, troca);
    for(const {page} of [novo, velho]){ await entra(page, {perfil: 'bo', gc: GCS[0]}); await vaiCaderno(page); }
    const tab = [];
    let celulas = 0, escopos = 0, diferencas = 0, cartoes = 0;
    const altCartao = new Set();
    for(const gc of GCS){
      const svs = CAD_INV.svsComFolha(P, gc);
      let celGc = 0;
      for(const e of [{nivel: 'gc'}, ...svs.map(sv => ({nivel: 'sv', sv}))]){
        escopos++;
        for(const {page} of [novo, velho]){
          await escolhe(page, 'cadGc', gc);
          await escolhe(page, 'cadNivel', e.nivel);
          if(e.sv) await escolhe(page, 'cadSv', e.sv);
        }
        const q = `${gc}${e.sv ? '/' + e.sv : ''}`;
        const [fa, fb] = [await velho.page.evaluate(CAD_INV.LE_CAD), await novo.page.evaluate(CAD_INV.LE_CAD)];
        const [ga, gb] = [await velho.page.evaluate(CAD_INV.LE_GEO), await novo.page.evaluate(CAD_INV.LE_GEO)];
        assert.equal(fb.length, fa.length, `${q}: o nº de folhas`);
        fa.forEach((a, i) => {
          const b = fb[i], qq = `${q}/${a.tipo} ${a.parte}`;
          assert.deepEqual([b.tipo, b.parte, b.titulo, b.escopo, b.caixaTipo, b.pace, b.apoio, b.linhasGrade, b.pagina, b.notas],
            [a.tipo, a.parte, a.titulo, a.escopo, a.caixaTipo, a.pace, a.apoio, a.linhasGrade, a.pagina, a.notas],
            `${qq}: cabeçalho, grade, folio e notas`);
          assert.ok(a.colunas.includes('R. M.A'), `${qq}: a main tinha a R. M.A`);
          assert.deepEqual(b.colunas, a.colunas.filter(c => c !== 'R. M.A'), `${qq}: as colunas = as de antes sem a R. M.A`);
          assert.deepEqual(b.colunas, CAD_INV.COLUNAS[b.tipo], `${qq}: as colunas`);
          assert.ok(b.definicoes.startsWith(CAD_INV.DEFINICOES), `${qq}: o rodapé novo`);
          assert.ok(!/M\.A/.test(b.definicoes), `${qq}: o rodapé ainda define a R. M.A`);
          assert.deepEqual(b.cartoes.map(c => c.k), a.cartoes.map(c => c.k), `${qq}: os mesmos cartões, na ordem`);
          a.cartoes.forEach((ca, z) => {
            const cb = b.cartoes[z];
            cartoes++;
            assert.deepEqual([cb.rotulo, cb.selo, cb.tag, cb.situacao, cb.pct], [ca.rotulo, ca.selo, ca.tag, ca.situacao, ca.pct],
              `${qq}/${ca.k}: título e situação`);
            ca.linhas.forEach((la, w) => {
              const lb = cb.linhas[w];
              assert.deepEqual([lb.cod, lb.tot, lb.neutraliza, lb.semMeta, lb.semDado, lb.atras],
                [la.cod, la.tot, la.neutraliza, la.semMeta, la.semDado, la.atras], `${qq}/${ca.k}/${la.cod}: a linha`);
              const esp = semMa(la.cels);
              if(JSON.stringify(lb.cels) !== JSON.stringify(esp)) diferencas++;
              assert.deepEqual(lb.cels, esp, `${qq}/${ca.k}/${la.cod}: as células que continuam`);
              celulas += esp.length; celGc += esp.length;
            });
          });
          assert.deepEqual(gb[i].alturas, ga[i].alturas, `${qq}: a altura do cartão`);
          assert.deepEqual(gb[i].cortes, [], `${qq}: texto cortado`);
          for(const h of gb[i].alturas) altCartao.add(h);
        });
      }
      const pags = async (page, g) => page.evaluate(g => ({
        gcsv: cadernoCompleto(P, g).length,
        rotas: typeof montaCadernoVendedor === 'function' && typeof cadCvEscopoPdf === 'function'
          ? montaCadernoVendedor(P, {rotas: cadCvEscopoPdf(P, 'gc', g)}).folhas.length : null}), g);
      const [pa, pb] = [await pags(velho.page, gc), await pags(novo.page, gc)];
      assert.deepEqual(pb, pa, `${gc}: nº de páginas dos PDFs`);
      tab.push({gc, svs: svs.length, celulas: celGc, gcsv: `${pa.gcsv} → ${pb.gcsv}`, rotas: `${pa.rotas} → ${pb.rotas}`});
    }

    // (b) três rotas do caderno do vendedor: uma MISTA, uma SEGMENTADA e uma com DEL VALLE FRUT no placar
    const rotasCv = [];
    for(const gc of GCS) for(const sv of CAD_INV.svsComFolha(P, gc))
      for(const r of Object.keys(P.DATA[gc][sv]).sort(CAD_INV.ordemNatural))
        if(((PLCV.escoposRota || {})[r] || {}).pagina === true && !CAD_INV.ehVirtual(P, r)) rotasCv.push({gc, sv, r});
    const vistas = {}, linhasCv = [];
    let celCv = 0;
    for(const x of rotasCv){
      if(vistas.MISTA && vistas.SEGMENTADA && vistas.DVF) break;
      for(const {page} of [novo, velho]){
        await escolhe(page, 'cadGc', x.gc);
        await escolhe(page, 'cadNivel', 'cv');
        await escolhe(page, 'cadSv', x.sv);
        await escolhe(page, 'cadRota', x.r);
        await page.waitForFunction(r => document.querySelector('#cadFolhas .cadCv') &&
          [...document.querySelectorAll('#cadFolhas .cadCv')].every(f => f.dataset.rota === r), x.r);
      }
      const [va, vb] = [await velho.page.evaluate(CV_INV.LE_CV), await novo.page.evaluate(CV_INV.LE_CV)];
      const seg = (vb[0] || {}).segmento || '';
      const dvf = vb.some(f => f.placar.some(l => /DEL VALLE/.test(l.k)));
      const papel = dvf && !vistas.DVF ? 'DVF' : (seg === 'MISTA' || seg === 'SEGMENTADA') && !vistas[seg] ? seg : null;
      if(!papel) continue;
      vistas[papel] = x.r;
      const q = `${x.gc}/${x.sv}/${x.r}`;
      assert.equal(vb.length, va.length, `${q}: o nº de folhas`);
      let n = 0;
      va.forEach((a, i) => {
        const b = vb[i];
        assert.deepEqual([b.verso, b.vazio, b.temPlacar, b.colunas, b.porColuna, b.folhaDe, b.segmento, b.visitas],
          [a.verso, a.vazio, a.temPlacar, a.colunas, a.porColuna, a.folhaDe, a.segmento, a.visitas], `${q} folha ${i + 1}`);
        assert.deepEqual(b.clientes, a.clientes, `${q} folha ${i + 1}: a carteira`);
        for(const cab of b.placarCols) assert.ok(!cab.includes('R. M.A'), `${q}: o placar ainda tem a R. M.A`);
        assert.deepEqual(b.placarCols, a.placarCols.map(c => c.filter(x => x !== 'R. M.A')), `${q}: as colunas do placar`);
        if(b.definicoes != null) assert.equal(b.definicoes, CAD_INV.DEFINICOES, `${q}: o rodapé novo`);
        assert.deepEqual(b.placar.map(l => [l.tipo, l.k, l.rotulo, l.seta]), a.placar.map(l => [l.tipo, l.k, l.rotulo, l.seta]),
          `${q}: os itens do placar`);
        a.placar.forEach((la, z) => {
          const esp = semMa(la.cels);
          if(JSON.stringify(b.placar[z].cels) !== JSON.stringify(esp)) diferencas++;
          assert.deepEqual(b.placar[z].cels, esp, `${q}/${la.k}: as células do placar que continuam`);
          n += esp.length;
        });
      });
      assert.deepEqual(await novo.page.evaluate(CV_INV.GEO_CV), [], `${q}: geometria`);
      celCv += n;
      linhasCv.push({papel, rota: x.r, gc: x.gc, seg, folhas: vb.length, clientes: vb.reduce((s, f) => s + f.clientes.length, 0), celulas: n});
    }
    assert.ok(vistas.MISTA && vistas.SEGMENTADA && vistas.DVF, `rotas do vendedor achadas: ${JSON.stringify(vistas)}`);
    assert.deepEqual([...novo.erros, ...velho.erros], []);
    for(const {ctx} of [novo, velho]) await ctx.close();

    assert.equal(diferencas, 0);
    console.log(`# Caderno sem a R. M.A contra ${REF_PRE_RMA} (${P.MES_LABEL}, dia útil ${P.DIA_ONTEM}/${P.TOTAL_DIAS_UTEIS}): ` +
      `${celulas} células de ${cartoes} cartões em ${escopos} escopos (16 GCs e cada SV com folha) + ${celCv} células do placar ` +
      `do vendedor em ${linhasCv.length} rotas — ${diferencas} diferenças. Altura do cartão: ${[...altCartao].join(', ')} px.`);
    console.log('# | Gerência | SVs com folha | células comparadas | páginas GC e SV (antes → depois) | páginas das rotas (antes → depois) |');
    console.log('# |---|---|---|---|---|');
    for(const l of tab) console.log(`# | ${[l.gc, l.svs, l.celulas, l.gcsv, l.rotas].join(' | ')} |`);
    const soma = k => tab.reduce((s, l) => s + Number(l[k].split(' → ')[1]), 0);
    const somaA = k => tab.reduce((s, l) => s + Number(l[k].split(' → ')[0]), 0);
    console.log(`# | TOTAL | ${tab.reduce((s, l) => s + l.svs, 0)} | ${celulas} | ${somaA('gcsv')} → ${soma('gcsv')} | ${somaA('rotas')} → ${soma('rotas')} |`);
    console.log('# | rota do vendedor | papel | gc | segmento | folhas | clientes | células do placar |');
    console.log('# |---|---|---|---|---|---|---|');
    for(const l of linhasCv) console.log(`# | ${[l.rota, l.papel, l.gc, l.seg, l.folhas, l.clientes, l.celulas].join(' | ')} |`);
  });
});

/* Análises da Diretoria e a prioridade ESTRUTURA só no Back Office, com dado real (KO, 10/12/2026; as mesmas checagens da
   Parte DA do front.test.js):
   (a) na Diretoria, G2, AT e IT (pelo filtro da Diretoria; a G2 também pelo seletor de "Todas"): cada uma das três telas
       (Análise sem compra, Fechamentos, Estrutura comercial), na gerência e na 1ª supervisão, = a mesma tela do Back Office
       com a mesma gerência (HTML do #bosCorpo, a faixa sem o title da gerência e as abas do Excel) e o Excel baixado igual
       célula a célula (com o exceljs); nenhuma das três sabe mostrar a BAND (são por gerência no Back Office);
   (b) prioridades da Executiva: na Diretoria, cada gerência, IT+MO e a 1ª supervisão de cada gerência, as caixas = as da
       main sem a ESTRUTURA (texto e ordem, numeração contínua); o Back Office continua com ela; tabela de onde ela aparecia;
   (c) antes x depois contra a main (b10bc9e): Executiva fora das prioridades, painel lateral fora do item novo; painel lateral
       da Diretoria sem rolagem em 1920x1080/1440x900/1366x768/1280x720 aberto e recolhido; as três telas em 360/390/1000/1440
       px sem rolagem lateral nem erro no console. Só códigos e contagens. */
describe('Análises da Diretoria e a ESTRUTURA só no Back Office, com dado real (KO, 10/12/2026)', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const GCS = (P.GC_ATIVAS || []).filter(g => P.DATA[g]);
  const REF = 'b10bc9e';
  const FRONT_PRE = (() => { try {
    const arq = f => execSync(`git show ${REF}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js', 'js/backoffice_staff.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; } })();
  const TELAS = ['semcompra', 'fechamentos', 'estrutura'];
  const primeiraSv = g => Object.keys(P.DATA[g]).filter(sv => Object.keys(P.DATA[g][sv]).some(r =>
    !(P.NEUTRALIZA_ROTAS || []).includes(r) && !(P.VIRTUAIS_ROTAS || []).includes(r) && !(P.EVENTUAIS_ROTAS || []).includes(r)))
    .sort((a, b) => a.localeCompare(b, 'pt-BR', {numeric: true}))[0];
  const LE = () => ({corpo: document.getElementById('bosCorpo').innerHTML, tela: document.getElementById('bosCorpo').dataset.tela,
    faixa: document.getElementById('bosFaixa').innerHTML.replace(/(<span class="bosFGc" title=")[^"]*"/, '$1"')
      // o botão do Painel de ritmo saiu da faixa em 14/12/2026 (virou tela das Matinais)
      .replace(/<button type="button" class="bosBtn" id="bosRitmo"[^>]*>[^<]*<\/button>/, '')});
  const pronta = (page, t) => page.waitForFunction(t => { const c = document.getElementById('bosCorpo');
    return !!c && c.dataset.tela === t && (t !== 'fechamentos' || !!c.querySelector('.fchAbas, #fchAviso:not(.fchCarga)')); }, t, {timeout: 60000});
  const ana = async (page, tela) => {
    await page.click('.tab[data-g="ANALISES"]'); await page.waitForSelector('#ana .anaB');
    if(await page.getAttribute(`.anaB[data-ana="${tela}"]`, 'aria-pressed') !== 'true') await page.click(`.anaB[data-ana="${tela}"]`);
    await pronta(page, tela);
  };
  const svAna = async (page, tela, sv) => { if(await page.inputValue('#bosSv') !== sv){ await page.selectOption('#bosSv', sv);
    await page.waitForFunction(v => BOS.estadoDir().sv === v, sv); await pronta(page, tela); } };
  const boTela = async (page, gc, tela, sv) => {
    if(await page.inputValue('#bosGcMenu') !== 'gc:' + gc){ await page.selectOption('#bosGcMenu', 'gc:' + gc);
      await page.waitForFunction(g => BOS.estado().gc === g, gc); }
    await page.evaluate(t => BOS.vai(t), tela); await pronta(page, tela);
    if(await page.inputValue('#bosSv') !== sv){ await page.selectOption('#bosSv', sv); await page.waitForFunction(v => BOS.estado().sv === v, sv); }
    await pronta(page, tela);
  };
  const dgc = (page, g) => page.evaluate(g => { sel = {...sel, dgc: g}; render(); }, g);
  const xlsx = async page => {
    await page.unroute(/cdnjs\.cloudflare\.com/);
    await page.route(/cdnjs\.cloudflare\.com\/.*exceljs/, r => r.fulfill({status: 200, contentType: 'text/javascript',
      body: fs.readFileSync(LIB_XLSX_REAL.arq), headers: {'access-control-allow-origin': '*'}}));
  };
  const celulas = async page => {
    await page.waitForFunction(() => !document.getElementById('bosXlsx').disabled);
    const [d] = await Promise.all([page.waitForEvent('download', {timeout: 120000}), page.click('#bosXlsx')]);
    const wb = new LIB_XLSX_REAL.mod.Workbook(); await wb.xlsx.load(fs.readFileSync(await d.path()));
    return {arq: d.suggestedFilename(), abas: wb.worksheets.map(w => { const l = []; w.eachRow({includeEmpty: true}, r => l.push(r.values.slice(1)));
      return [w.name, l]; })};
  };

  test('(a) G2, AT e IT: as três telas das Análises = as do Back Office (corpo, faixa, abas do Excel e o arquivo baixado)', async () => {
    const d = await abre(1440), bo = await abre(1440);
    await entra(d.page, {perfil: 'dir'});
    await entra(bo.page, {perfil: 'bo', gc: 'G2', tela: null});
    if(LIB_XLSX_REAL) for(const pg of [d, bo]) await xlsx(pg.page);
    const tab = [];
    for(const [g, modo] of [['G2', 'filtro'], ['AT', 'filtro'], ['IT', 'filtro'], ['G2', 'seletor']]){
      await dgc(d.page, modo === 'filtro' ? g : '');
      await d.page.click('.tab[data-g="ANALISES"]'); await d.page.waitForSelector('#ana .anaB');
      if(modo === 'seletor') await d.page.selectOption('#anaGc', g);
      for(const tela of TELAS) for(const sv of ['', primeiraSv(g)]){
        await ana(d.page, tela); await svAna(d.page, tela, sv);
        await boTela(bo.page, g, tela, sv);
        const [a, b] = [await d.page.evaluate(LE), await bo.page.evaluate(LE)];
        const onde = `${g} ${modo} ${tela} ${sv || 'GC'}`;
        assert.equal(a.corpo, b.corpo, `${onde}: corpo`);
        assert.equal(a.faixa, b.faixa, `${onde}: faixa`);
        const [xa, xb] = [await d.page.evaluate(() => BOS.abasDir()), await bo.page.evaluate(() => BOS.abasDe(false))];
        assert.deepEqual(xa, xb, `${onde}: abas do Excel`);
        let cel = '';
        if(LIB_XLSX_REAL && !sv && modo === 'filtro'){
          const [ca, cb] = [await celulas(d.page), await celulas(bo.page)];
          assert.equal(ca.arq, cb.arq, `${onde}: nome do arquivo`);
          assert.deepEqual(ca.abas, cb.abas, `${onde}: células`);
          cel = ` · Excel ${ca.abas.length} abas, ${ca.abas.reduce((s, x) => s + x[1].length, 0)} linhas iguais`;
        }
        tab.push(`${onde.padEnd(32)} | ${xa.map(x => `${x.nome} ${x.linhas.length}`).join(' · ')}${cel}`);
      }
    }
    console.log(`# Análises x Back Office (dado real, ${P.FECHAMENTO ? 'fechamento' : 'dia útil ' + P.DIA_HOJE + '/' + P.TOTAL_DIAS_UTEIS}):\n` +
      tab.map(l => '#   ' + l).join('\n'));
    assert.deepEqual([...d.erros, ...bo.erros], []);
    await d.ctx.close(); await bo.ctx.close();
  });

  test('(b) prioridades: a Executiva sem a ESTRUTURA (as outras, renumeradas) e o Back Office com ela; onde ela aparecia', async () => {
    const caixas = page => page.evaluate(PRIO_INV.LE_CAIXAS, '#exPrio');
    const exec = async (page, f) => { await page.evaluate(f => { Object.assign(sel, f); document.querySelector('.tab[data-g="EXEC"]').click(); render(); }, f); };
    const linhas = []; let com = 0, n = 0;
    const confere = async (page, e, onde) => {
      const cx = await caixas(page), {dif} = PRIO_INV.compara(P, e, cx, {semEstrutura: true});
      assert.deepEqual(dif, [], `${onde}: ${dif.join(' | ')}`);
      const monta = await page.evaluate(e => PRIO.monta(P, e), e), tem = monta.some(p => p.id === 'estrutura');
      assert.ok(!cx.some(c => c.id === 'estrutura'), `${onde}: ESTRUTURA na Executiva`);
      assert.deepEqual(cx.map(c => c.id), monta.filter(p => p.id !== 'estrutura').map(p => p.id), `${onde}: ordem`);
      assert.deepEqual(cx.map(c => c.n), cx.map((c, i) => i + 1), `${onde}: numeração`);
      n++; if(tem){ com++; linhas.push(`${onde.padEnd(9)} | ${(monta.find(p => p.id === 'estrutura') || {}).tit}`); }
    };
    const d = await abre(1440);
    await entra(d.page, {perfil: 'dir'});
    await exec(d.page, {dgc: ''}); await confere(d.page, {nivel: 'dir', gcs: GCS}, 'BAND');
    for(const g of GCS){ await exec(d.page, {dgc: g}); await confere(d.page, {nivel: 'gc', gcs: [g]}, 'GC.' + g); }
    await d.ctx.close();
    const gr = await abre(1440);
    await entra(gr.page, {perfil: 'gc', gc: 'IT+MO'});
    await exec(gr.page, {}); await confere(gr.page, {nivel: 'gc', gcs: ['IT', 'MO']}, 'IT+MO');
    for(const g of GCS){ const sv = primeiraSv(g); await exec(gr.page, {gc: g, sv, rota: ''}); await confere(gr.page, {nivel: 'sv', gcs: [g], sv}, sv); }
    await gr.ctx.close();
    // Back Office: a ESTRUTURA continua onde a regra a dá
    const bo = await abre(1440); let noBo = 0;
    await entra(bo.page, {perfil: 'bo', gc: GCS[0], tela: null});
    for(const g of GCS){
      await bo.page.selectOption('#bosGcMenu', 'gc:' + g); await bo.page.waitForFunction(x => BOS.estado().gc === x, g);
      await bo.page.waitForSelector('#bosPrioridades');
      const [tem, cx] = [await bo.page.evaluate(() => BOS.prioridades().some(p => p.id === 'estrutura')),
        await bo.page.evaluate(PRIO_INV.LE_CAIXAS, '#bosPrioridades')];
      assert.equal(cx.some(c => c.id === 'estrutura'), tem, `BO GC.${g}`);
      if(tem) noBo++;
    }
    // só códigos e contagens: o título da caixa traz códigos de rota/supervisão/gerência (nunca nome de pessoa)
    console.log(`# ESTRUTURA (dado real): aparecia na Executiva em ${com} de ${n} escopos (Diretoria, ${GCS.length} gerências, IT+MO e ` +
      `${GCS.length} supervisões); continua no Back Office em ${noBo} de ${GCS.length} gerências:\n` + linhas.map(l => '#   ' + l).join('\n'));
    assert.deepEqual([...gr.erros, ...bo.erros], []);
    await bo.ctx.close();
  });

  test('(c) antes x depois contra a main; painel lateral da Diretoria sem rolagem; as três telas em 360/390/1000/1440 px', async (t) => {
    if(FRONT_PRE){
      const lado = page => page.evaluate(() => { const c = document.querySelector('.lado').cloneNode(true);
        const a = c.querySelector('.tab[data-g="ANALISES"]'); if(a) a.remove();
        return c.innerHTML.replace(/\s*<!-- Análises[^>]*-->/, '').replace(/\n\s*\n/g, '\n'); });
      const novo = await abre(1440), velho = await abre(1440, undefined, FRONT_PRE);
      for(const pg of [novo, velho]) await entra(pg.page, {perfil: 'dir'});
      for(const g of ['', ...GCS]){
        for(const {page} of [novo, velho]) await page.evaluate(g => { sel = {...sel, dgc: g}; document.querySelector('.tab[data-g="EXEC"]').click(); render(); }, g);
        assert.equal(await execHtml(novo.page), await execHtml(velho.page), `Executiva ${g || 'BAND'}`);
      }
      assert.equal(await lado(novo.page), await lado(velho.page), 'painel lateral');
      assert.deepEqual([...novo.erros, ...velho.erros], []);
      await novo.ctx.close(); await velho.ctx.close();
    } else t.diagnostic('sem o commit ' + REF);
    const LADO = () => { const l = document.querySelector('aside.lado'), a = document.querySelector('.tab[data-g="ANALISES"]').getBoundingClientRect();
      return {sh: l.scrollHeight, ch: l.clientHeight, ok: a.bottom <= innerHeight + .5 && a.top >= 0, fim: Math.round(a.bottom)}; };
    const tab = [];
    for(const [w, h] of [[1920, 1080], [1440, 900], [1366, 768], [1280, 720]]) for(const rec of [false, true]){
      const {page, ctx: c2, erros} = await abre(w);
      await page.setViewportSize({width: w, height: h});
      await entra(page, {perfil: 'dir'});
      if(rec) await page.click('#ladoMenu');
      await page.waitForTimeout(50);
      const r = await page.evaluate(LADO);
      assert.equal(r.sh, r.ch, `${w}x${h}${rec ? ' recolhido' : ''}: painel rola (${r.sh} > ${r.ch})`);
      assert.ok(r.ok, `${w}x${h}: item Análises à vista`);
      tab.push(`${w}x${h}${rec ? ' recolhido' : ''}: sem rolagem (painel ${r.ch} px; item Análises termina em ${r.fim} px)`);
      assert.deepEqual(erros, []); await c2.close();
    }
    for(const largura of [360, 390, 1000, 1440]){
      const {page, ctx, erros} = await abre(largura);
      await entra(page, {perfil: 'dir'});
      await dgc(page, 'G2');
      for(const tela of TELAS){
        await ana(page, tela);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${largura} ${tela}: rolagem lateral`);
      }
      assert.deepEqual(erros, [], `${largura}`);
      await ctx.close();
    }
    console.log('# Análises (dado real), painel lateral da Diretoria:\n' + tab.map(l => '#   ' + l).join('\n'));
  });
});

/* Aba "Análises" também na Gerência e na Supervisão, com dado real (KO, 11/12/2026; as mesmas checagens da Parte DB do
   front.test.js): (a) Gerência G2, AT e IT+MO (IT e MO pelo seletor do grupo) e Supervisão SV.G2.1, SV.AT.1 e SV.IT.1:
   cada tela = a do Back Office com o mesmo escopo (HTML do #bosCorpo, a faixa sem o title da gerência e o seletor da
   supervisão travada, as abas do Excel e o arquivo baixado célula a célula); (b) a trava: nenhum código de outra
   supervisão (perfil Supervisão) nem de outra gerência (perfil Gerência) no corpo, na faixa, nos seletores e no Excel;
   (c) antes x depois contra a main (69c4e8a): Executiva e painel lateral fora do item; painel lateral sem rolagem em
   1920x1080/1440x900/1366x768/1280x720 aberto e recolhido; as três telas em 360/390/1000/1440 px. Só códigos e contagens. */
describe('Análises na Gerência e na Supervisão, com dado real (KO, 11/12/2026)', {skip: pular}, () => {
  const P = JSON.parse(fs.readFileSync(PAYLOAD, 'utf-8'));
  const REF = '69c4e8a';
  const FRONT_PRE = (() => { try {
    const arq = f => execSync(`git show ${REF}:frontend/${f}`, {cwd: path.resolve(FRONT, '..'), stdio: ['ignore', 'pipe', 'ignore']}).toString();
    return Object.fromEntries(['index.html', 'css/app.css', 'js/app.js', 'js/backoffice_staff.js'].map(f => { const t = arq(f); return ['/' + f, () => t]; }));
  } catch(e) { return null; } })();
  const TELAS = ['semcompra', 'fechamentos', 'estrutura'];
  const LE = () => ({corpo: document.getElementById('bosCorpo').innerHTML,
    faixa: document.getElementById('bosFaixa').innerHTML.replace(/(<span class="bosFGc" title=")[^"]*"/, '$1"')
      // o botão do Painel de ritmo saiu da faixa em 14/12/2026 (virou tela das Matinais)
      .replace(/<button type="button" class="bosBtn" id="bosRitmo"[^>]*>[^<]*<\/button>/, '')});
  const semSv = f => f.replace(/<select id="bosSv">[\s\S]*?<\/select>/, '');
  const pronta = (page, t) => page.waitForFunction(t => { const c = document.getElementById('bosCorpo');
    return !!c && c.dataset.tela === t && (t !== 'fechamentos' || !!c.querySelector('.fchAbas, #fchAviso:not(.fchCarga)')); }, t, {timeout: 60000});
  const ana = async (page, tela) => {
    await page.click('.tab[data-g="ANALISES"]'); await page.waitForSelector('#ana .anaB');
    if(await page.getAttribute(`.anaB[data-ana="${tela}"]`, 'aria-pressed') !== 'true') await page.click(`.anaB[data-ana="${tela}"]`);
    await pronta(page, tela);
  };
  const boTela = async (page, gc, tela, sv) => {
    if(await page.inputValue('#bosGcMenu') !== 'gc:' + gc){ await page.selectOption('#bosGcMenu', 'gc:' + gc);
      await page.waitForFunction(g => BOS.estado().gc === g, gc); }
    await page.evaluate(t => BOS.vai(t), tela); await pronta(page, tela);
    if(await page.inputValue('#bosSv') !== sv){ await page.selectOption('#bosSv', sv); await page.waitForFunction(v => BOS.estado().sv === v, sv); }
    await pronta(page, tela);
  };
  const xlsx = async page => {
    await page.unroute(/cdnjs\.cloudflare\.com/);
    await page.route(/cdnjs\.cloudflare\.com\/.*exceljs/, r => r.fulfill({status: 200, contentType: 'text/javascript',
      body: fs.readFileSync(LIB_XLSX_REAL.arq), headers: {'access-control-allow-origin': '*'}}));
  };
  const celulas = async page => {
    await page.waitForFunction(() => !document.getElementById('bosXlsx').disabled);
    const [d] = await Promise.all([page.waitForEvent('download', {timeout: 120000}), page.click('#bosXlsx')]);
    const wb = new LIB_XLSX_REAL.mod.Workbook(); await wb.xlsx.load(fs.readFileSync(await d.path()));
    return {arq: d.suggestedFilename(), abas: wb.worksheets.map(w => { const l = []; w.eachRow({includeEmpty: true}, r => l.push(r.values.slice(1)));
      return [w.name, l]; })};
  };
  const codigos = txt => ({svs: [...new Set(String(txt).match(/SV\.[A-Z0-9]+\.[0-9]+\b/g) || [])],
    gcs: [...new Set((String(txt).match(/GC\.[A-Z0-9]+\b/g) || []).map(g => g.slice(3)))]});
  const TEXTO = () => document.getElementById('bosCorpo').innerText + '\n' + document.getElementById('bosFaixa').innerText + '\n' +
    [...document.querySelectorAll('#bosFaixa option, #anaGc option')].map(o => o.value + ' ' + o.textContent).join('\n') + '\n' +
    JSON.stringify(BOS.abasDir());
  const CASOS = [['GC.G2', {perfil: 'gc', gc: 'G2'}, ['G2'], ''], ['GC.AT', {perfil: 'gc', gc: 'AT'}, ['AT'], ''],
    ['IT+MO', {perfil: 'gc', gc: 'IT+MO'}, ['IT', 'MO'], ''], ['SV.G2.1', {perfil: 'sv', gc: 'G2', sv: 'SV.G2.1'}, ['G2'], 'SV.G2.1'],
    ['SV.AT.1', {perfil: 'sv', gc: 'AT', sv: 'SV.AT.1'}, ['AT'], 'SV.AT.1'], ['SV.IT.1', {perfil: 'sv', gc: 'IT+MO', sv: 'SV.IT.1'}, ['IT'], 'SV.IT.1']];

  test('(a) e (b) Gerência G2, AT, IT+MO e Supervisão SV.G2.1, SV.AT.1, SV.IT.1: as três telas = as do Back Office; a trava', async () => {
    const bo = await abre(1440);
    await entra(bo.page, {perfil: 'bo', gc: 'G2', tela: null});
    if(LIB_XLSX_REAL) await xlsx(bo.page);
    const tab = [];
    for(const [nome, acesso, gcs, sv] of CASOS){
      const d = await abre(1440);
      await entra(d.page, acesso);
      if(LIB_XLSX_REAL) await xlsx(d.page);
      for(const g of gcs.filter(x => P.DATA[x])){
        for(const tela of TELAS){
          await ana(d.page, tela);
          if(gcs.length > 1 && await d.page.inputValue('#anaGc') !== g){ await d.page.selectOption('#anaGc', g); await pronta(d.page, tela); }
          assert.equal(await d.page.evaluate(() => BOS.estadoDir().gc), g, `${nome} ${tela}: gerência`);
          assert.equal(await d.page.evaluate(() => BOS.estadoDir().sv), sv, `${nome} ${tela}: supervisão`);
          if(sv) assert.deepEqual(await d.page.$$eval('#bosSv option', os => os.map(o => o.value)), [sv], `${nome}: seletor travado`);
          await boTela(bo.page, g, tela, sv);
          const [a, b] = [await d.page.evaluate(LE), await bo.page.evaluate(LE)];
          const onde = `${nome} ${g} ${tela}`;
          assert.equal(a.corpo, b.corpo, `${onde}: corpo`);
          assert.equal(sv ? semSv(a.faixa) : a.faixa, sv ? semSv(b.faixa) : b.faixa, `${onde}: faixa`);
          const xa = await d.page.evaluate(() => BOS.abasDir());
          assert.deepEqual(xa, await bo.page.evaluate(() => BOS.abasDe(false)), `${onde}: abas do Excel`);
          // a trava
          const c = codigos(await d.page.evaluate(TEXTO));
          assert.deepEqual(c.gcs.filter(x => !gcs.includes(x)), [], `${onde}: outra gerência`);
          if(sv) assert.deepEqual(c.svs.filter(x => x !== sv), [], `${onde}: outra supervisão`);
          let cel = '';
          if(LIB_XLSX_REAL){
            const [ca, cb] = [await celulas(d.page), await celulas(bo.page)];
            assert.equal(ca.arq, cb.arq, `${onde}: nome do arquivo`);
            assert.deepEqual(ca.abas, cb.abas, `${onde}: células`);
            cel = ` · Excel ${ca.abas.length} abas, ${ca.abas.reduce((s, x) => s + x[1].length, 0)} linhas iguais`;
          }
          tab.push(`${onde.padEnd(26)} | igual | ${xa.map(x => `${x.nome} ${x.linhas.length}`).join(' · ')}${cel} | ${c.svs.length} sv no texto`);
        }
      }
      assert.deepEqual(d.erros, [], nome);
      await d.ctx.close();
    }
    console.log(`# Análises na Gerência e na Supervisão x Back Office (dado real, ${P.FECHAMENTO ? 'fechamento' : 'dia útil ' + P.DIA_HOJE + '/' + P.TOTAL_DIAS_UTEIS}):\n` +
      tab.map(l => '#   ' + l).join('\n'));
    assert.deepEqual(bo.erros, []); await bo.ctx.close();
  });

  test('(c) antes x depois contra a main; painel lateral sem rolagem (G2, IT+MO, SV.G2.1); as três telas em 360/390/1000/1440 px', async (t) => {
    const lado = page => page.evaluate(() => { const c = document.querySelector('.lado').cloneNode(true);
      const a = c.querySelector('.tab[data-g="ANALISES"]'); if(a) a.remove(); return c.innerHTML; });
    if(FRONT_PRE){
      for(const [nome, acesso] of CASOS){
        const novo = await abre(1440), velho = await abre(1440, undefined, FRONT_PRE);
        for(const pg of [novo, velho]) await entra(pg.page, acesso);
        assert.equal(await execHtml(novo.page), await execHtml(velho.page), `${nome}: Executiva`);
        assert.equal(await lado(novo.page), await lado(velho.page), `${nome}: painel lateral`);
        assert.deepEqual([...novo.erros, ...velho.erros], []);
        await novo.ctx.close(); await velho.ctx.close();
      }
    } else t.diagnostic('sem o commit ' + REF);
    const tab = [];
    for(const [nome, acesso] of [CASOS[0], CASOS[2], CASOS[3]])
      for(const [w, h] of [[1920, 1080], [1440, 900], [1366, 768], [1280, 720]]) for(const rec of [false, true]){
        const {page, ctx: c2, erros} = await abre(w);
        await page.setViewportSize({width: w, height: h});
        await entra(page, acesso);
        if(rec) await page.click('#ladoMenu');
        await page.waitForTimeout(50);
        const r = await page.evaluate(() => { const l = document.querySelector('aside.lado'), a = document.querySelector('.tab[data-g="ANALISES"]').getBoundingClientRect();
          return {sh: l.scrollHeight, ch: l.clientHeight, ok: a.bottom <= innerHeight + .5 && a.top >= 0, fim: Math.round(a.bottom)}; });
        assert.equal(r.sh, r.ch, `${nome} ${w}x${h}${rec ? ' recolhido' : ''}: painel rola (${r.sh} > ${r.ch})`);
        assert.ok(r.ok, `${nome} ${w}x${h}: item Análises à vista`);
        tab.push(`${nome} ${w}x${h}${rec ? ' recolhido' : ''}: sem rolagem (item Análises termina em ${r.fim} px)`);
        assert.deepEqual(erros, []); await c2.close();
      }
    for(const [nome, acesso] of [CASOS[2], CASOS[3]]) for(const largura of [360, 390, 1000, 1440]){
      const {page, ctx, erros} = await abre(largura);
      await entra(page, acesso);
      for(const tela of TELAS){
        await ana(page, tela);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${nome} ${largura} ${tela}: rolagem lateral`);
      }
      assert.deepEqual(erros, [], `${nome} ${largura}`);
      await ctx.close();
    }
    console.log('# Análises (dado real), painel lateral:\n' + tab.map(l => '#   ' + l).join('\n'));
  });
});

/* ---------- Resumo de vendas nas Análises com dado real (KO, 16/12/2026; README, "Resumo de vendas nas Análises") ----------
   Diretoria, cada gerência (e grupo) e a 1ª supervisão de G2, AT e IT: colunas, cada célula do Volume recontada direto dos
   JSONs (meta do dia = Σ metaDia das rotas, online = Σ do online.json) e "Bateram" = as células verdes; a barra de antes
   escondida com o config.js de verdade; a folha inteira na tela em 1440x900, 1366x768 e 1280x720; o Back Office. Só
   códigos e contagens no log. */
const {LE_RV, rvVolume, rvFmt, rvCartoes, LE_CARTOES} = require('./resumo_vendas_invariantes.js');
// gerências que só entram como grupo na caixa (CONFIG.GC_GRUPOS)
const GRUPOS_REAL = new Set(['PA', 'DI', 'GU', 'PO', 'IT', 'MO', 'UR', 'RI']);
describe('Resumo de vendas nas Análises com dado real (KO, 16/12/2026)', {skip: pular}, () => {
  const vaiRv = async page => {
    await page.click('.tab[data-g="ANALISES"]');
    await page.waitForSelector('#ana .anaB');
    if(await page.getAttribute('.anaB[data-ana="resvendas"]', 'aria-pressed') !== 'true') await page.click('.anaB[data-ana="resvendas"]');
    await page.waitForSelector('#rvAna #rvFolha');
  };
  const confere = async (page, P, O, onde) => {
    const e = await page.evaluate(() => escopoRv());
    const C = await page.evaluate(e => RV.colunas(e).cols.map(c => ({cod: c.cod, rotas: c.rotas})), e);
    const rotasDe = Object.fromEntries(C.map(c => [c.cod, c.rotas])), r = await page.evaluate(LE_RV);
    assert.deepEqual(r.cols, C.map(c => c.cod), `${onde}: colunas`);
    let n = 0, ok = 0;
    for(const l of r.linhas.filter(l => l.b === 'vol')) for(const c of l.cels){
      const x = rvVolume(P, O, l.k, rotasDe[c.cod]);
      if(!x){ assert.equal(c.mdTxt, '—', onde); continue; }
      assert.ok(Math.abs(+c.md - x.md) < 1e-6, `${onde} ${l.k} ${c.cod}: meta do dia`);
      assert.ok(Math.abs(+c.onl - x.onl) < 1e-6, `${onde} ${l.k} ${c.cod}: online`);
      assert.equal(c.onlTxt, rvFmt(x.onl), `${onde} ${l.k} ${c.cod}: online na tela`);
      if(x.md > 1e-9){ const d = Math.round(x.onl - x.md);
        assert.equal(c.dif, d ? (d > 0 ? '+' : '−') + rvFmt(Math.abs(d)) : '0', `${onde} ${l.k} ${c.cod}: Dif`); }
      n++; if(c.cls === 'ok') ok++;
    }
    for(const [b, ct] of Object.entries(r.conta)) ct.forEach(({cod, x, n: nn}) => {
      const cs = r.linhas.filter(l => l.b === b).flatMap(l => l.cels).filter(c => c.cod === cod && (c.cls === 'ok' || c.cls === 'no'));
      assert.deepEqual([x, nn], [cs.filter(c => c.cls === 'ok').length, cs.length], `${onde} ${b} ${cod}`);
    });
    return {cols: r.cols.length, n, ok};
  };

  test('Diretoria, as gerências, os grupos e uma supervisão: colunas e células recontadas; a barra de antes escondida', async () => {
    const {page, ctx, erros} = await abre(1440, undefined, {}, {rsbox: 'config', altura: 900});
    const P = await page.evaluate(() => P), O = await page.evaluate(() => ONLINE), tab = [];
    const casos = [{perfil: 'dir'}, ...P.GC_ATIVAS.filter(g => !GRUPOS_REAL.has(g)).map(gc => ({perfil: 'gc', gc})),
      ...['IT+MO', 'PA+DI', 'GU+PO', 'UR+RI'].map(gc => ({perfil: 'gc', gc})),
      ...[['G2', 'G2'], ['AT', 'AT'], ['IT+MO', 'IT']].map(([gc, g]) => ({perfil: 'sv', gc, sv: Object.keys(P.DATA[g]).sort()[0]}))];
    for(const c of casos){
      await entra(page, c);
      await page.waitForFunction(() => !document.getElementById('entrada') || document.getElementById('entrada').hidden);
      assert.equal(await page.evaluate(() => document.querySelector('.rsBox').hidden), true, `${JSON.stringify(c)}: barra de antes`);
      await vaiRv(page);
      const onde = c.perfil === 'dir' ? 'BAND' : c.sv || c.gc;
      const x = await confere(page, P, O, onde);
      tab.push(`${onde}: ${x.cols} colunas · ${x.n} células de volume · ${x.ok} verdes`);
    }
    console.log('# Resumo de vendas com dado real\n# ' + tab.join('\n# '));
    assert.deepEqual(erros, []); await ctx.close();
  });

  test('a folha cabe na tela do PC (1440x900, 1366x768, 1280x720) nas três visões, com todos os blocos ligados', async () => {
    const tab = [];
    for(const [w, h] of [[1440, 900], [1366, 768], [1280, 720]]){
      const {page, ctx, erros} = await abre(w, undefined, {}, {rsbox: 'config', altura: h});
      for(const c of [{perfil: 'dir'}, {perfil: 'gc', gc: 'G2'}, {perfil: 'sv', gc: 'G2', sv: 'SV.G2.1'}]){
        await entra(page, c);
        await page.waitForFunction(() => document.getElementById('entrada').hidden);
        await vaiRv(page);
        for(const k of ['nn', 'tab', 'pb']) if(await page.$(`[data-rv-bl="${k}"][aria-pressed="false"]`)) await page.click(`[data-rv-bl="${k}"]`);
        for(const modo of ['pessoa', 'rota', 'cons']){
          await page.click(`[data-rv-modo="${modo}"]`);
          await page.waitForFunction(m => RV.estado().modo === m, modo);
          const g = await page.evaluate(() => { const f = document.getElementById('rvFolha').getBoundingClientRect(),
            pc = document.querySelector('#rvAna .rvPalco').getBoundingClientRect();
            return {b: f.bottom + scrollY, l: f.left, r: f.right, pl: pc.left, pr: pc.right, ih: innerHeight,
              k: document.getElementById('rvFolha').dataset.escala}; });
          const onde = `${w}x${h} ${c.sv || c.gc || 'BAND'} ${modo}`;
          assert.ok(g.b <= g.ih + 1 && g.l >= g.pl - 1 && g.r <= g.pr + 1, `${onde}: fora da tela`);
          tab.push(`${onde}: escala ${g.k}`);
        }
        // volta ao padrão para o próximo escopo
        for(const k of ['nn', 'tab', 'pb']) if(await page.$(`[data-rv-bl="${k}"][aria-pressed="true"]`)) await page.click(`[data-rv-bl="${k}"]`);
        await page.click('[data-rv-modo="pessoa"]');
      }
      assert.deepEqual(erros, []); await ctx.close();
    }
    console.log('# ' + tab.join('\n# '));
  });

  test('cartões da Rota (agenda, coberturas no ritmo, Venda Zero) e "Todas as rotas": a 1ª supervisão de cada gerência, toda rota recontada', async () => {
    const {page, ctx, erros} = await abre(1440, undefined, {}, {rsbox: 'config', altura: 900});
    const P = await page.evaluate(() => P), O = await page.evaluate(() => ONLINE), tab = [];
    let nRotas = 0;
    const casos = P.GC_ATIVAS.map(g => {
      const gc = GRUPOS_REAL.has(g) ? ['IT+MO', 'PA+DI', 'GU+PO', 'UR+RI'].find(x => x.split('+').includes(g)) : g;
      const sv = Object.keys(P.DATA[g]).sort((a, b) => a.localeCompare(b, 'pt-BR', {numeric: true}))
        .find(s => Object.keys(P.DATA[g][s]).some(r => !(P.NEUTRALIZA_ROTAS || []).includes(r) && !(P.VIRTUAIS_ROTAS || []).includes(r)));
      return {perfil: 'sv', gc, sv};
    });
    for(const c of casos){
      await entra(page, c);
      await page.waitForFunction(() => document.getElementById('entrada').hidden);
      await vaiRv(page);
      await page.click('[data-rv-modo="rota"]');
      await page.waitForSelector('#rvRota');
      const rotas = await page.$$eval('#rvRota option', os => os.map(o => o.value).filter(v => v !== '*'));
      if(rotas.length > 1){
        await page.selectOption('#rvRota', '*');
        await page.waitForFunction(() => document.querySelector('.rvPalcoN'));
        const fs = await page.$$eval('.rvPalcoN .rvFolha', fs => fs.map(f => f.dataset.rota));
        assert.deepEqual(fs, rotas, `${c.sv}: uma folha por rota`);
      }
      let agT = 0, pedT = 0, vzT = 0, revT = 0, scT = 0, scRevT = 0, cobOk = 0;
      for(const r of rotas){
        await page.selectOption('#rvRota', r);
        await page.waitForFunction(x => RV.estado().rota === x && document.getElementById('rvFolha').dataset.rota === x, r);
        const k = await page.evaluate(LE_CARTOES), e = rvCartoes(P, O, [r]);
        for(const x of ['ag', 'ped', 'cx', 'cn', 'vAg', 'vRev', 'sc', 'scRev']) assert.equal(k[x], e[x], `${c.sv} ${r}: ${x}`);
        agT += e.ag; pedT += e.ped || 0; vzT += e.vAg || 0; revT += e.vRev || 0; scT += e.sc || 0; scRevT += e.scRev || 0; if(e.cn && e.cx * 2 >= e.cn) cobOk++;
        nRotas++;
      }
      // Consolidado da supervisão: agenda e Venda Zero = soma das rotas; coberturas = KPI da Executiva
      await page.click('[data-rv-modo="cons"]');
      await page.waitForFunction(() => RV.estado().modo === 'cons');
      const kc = await page.evaluate(LE_CARTOES), ec = rvCartoes(P, O, rotas);
      for(const x of ['ag', 'ped', 'vAg', 'vRev', 'sc', 'scRev']) assert.equal(kc[x], ec[x], `${c.sv} consolidado: ${x}`);
      tab.push(`${c.sv}: ${rotas.length} rotas · agenda ${pedT}/${agT} com pedido · VDZ ${revT}/${vzT} revertidos · sem compra ${scRevT}/${scT} revertidos · ${cobOk} rotas com coberturas no ritmo · consolidado cob ${kc.cx}/${kc.cn}`);
      await page.click('[data-rv-modo="pessoa"]');
    }
    console.log(`# Cartões da Rota com dado real (${nRotas} rotas)\n# ` + tab.join('\n# '));
    assert.deepEqual(erros, []); await ctx.close();
  });

  test('Back Office: a seção "Análises" com o Resumo de vendas, G2 e uma supervisão, células recontadas', async () => {
    const {page, ctx, erros} = await abre(1440, undefined, {}, {rsbox: 'config', altura: 900});
    const P = await page.evaluate(() => P), O = await page.evaluate(() => ONLINE);
    await entra(page, {perfil: 'bo', gc: 'G2', tela: null});
    await page.click('#bosMenu [data-tela="resvendas"]');
    await page.waitForSelector('#bosCorpo #rvFolha');
    const conf = async onde => {
      const C = await page.evaluate(() => { const e = BOS.estado(); return RV.colunas(e.sv ? {nivel:'sv', gc:e.gc, sv:e.sv} : {nivel:'gc', gc:e.gc})
        .cols.map(c => ({cod: c.cod, rotas: c.rotas})); });
      const rotasDe = Object.fromEntries(C.map(c => [c.cod, c.rotas])), r = await page.evaluate(LE_RV);
      assert.deepEqual(r.cols, C.map(c => c.cod), onde);
      for(const l of r.linhas.filter(l => l.b === 'vol')) for(const c of l.cels){
        const x = rvVolume(P, O, l.k, rotasDe[c.cod]); if(!x) continue;
        assert.ok(Math.abs(+c.md - x.md) < 1e-6 && Math.abs(+c.onl - x.onl) < 1e-6, `${onde} ${l.k} ${c.cod}`);
      }
    };
    await conf('BO G2');
    await page.selectOption('#bosSv', 'SV.G2.1');
    await page.waitForFunction(() => (document.querySelector('#rvFolha thead th.rvPes') || {}).dataset?.u === 'SV.G2.1');
    await conf('BO SV.G2.1');
    assert.deepEqual(erros, []); await ctx.close();
  });
});
