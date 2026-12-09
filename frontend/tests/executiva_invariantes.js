/* Invariantes da aba Executiva (seção 7 do pacote de implementação), conferidas no navegador com o filtro atual.
   Usadas pela Parte W de front.test.js (dado sintético) e por conferencia_real.test.js (dado real). Não é um arquivo de
   teste: só exporta a função. Nada aqui recalcula a regra por fora: compara a Executiva com os cards das abas, com a
   gaveta Sem compra e com uma recontagem direta do payload e do online (agenda).
   - KPIs Base, Sem compra e Visitas hoje = cards Base, Sem compra e "visitas hoje" com o mesmo filtro; "Categorias na
     tendência" = card do Volume; "Coberturas no ritmo" = cards do ICS GC + Novos Negócios;
   - Mapa por unidade (07/12/2026; era o "Tendência x Meta"): desvio da linha de total = Tendência / Meta - 1 (no fechamento,
     Real / Meta - 1) do agrega() das rotas do filtro (o do card de Volume); o % e a Meta do card batem; o medidor mostra a meta do dia e o
     online da caixa Online do card; a linha "faltam X para a meta" do medidor = Meta - (Real + online de hoje) (com Real +
     online >= Meta, "meta batida · +X", X = Real + online - Meta) do agrega() das rotas do filtro, recontado do payload e do
     online.json; sem online (fechamento, sem online.json) Meta - Real; sem a linha no medidor sem meta. O online do medidor
     (data-online) = o da linha da meta do dia dele = o da caixa Online do card de Volume; o "faltam" = o Faltam da linha de
     total da gaveta "Categoria por unidade" da mesma categoria; arco e % do medidor (10/11/2026) = (Real + online) / Meta em
     qualquer dia (data-pct exato; % com 1 casa; "Real + Online", sem online "real" e Real / Meta) e o quadro Meta | Real | Online,
     com as TRÊS CAIXAS LADO A LADO em qualquer largura (12/11/2026), sem número nem rótulo cortado;
   - coberturas (tabela nova, 07/12/2026): % da coluna de total = % dos cards do ICS GC, Novos Negócios e Todos a Bordo ("—" =
     card sem meta); o x/n da aba Todos a Bordo = "x / n itens na meta" do card da aba (contado só com o Real);
   - Sem compra (coluna do Mapa): soma das unidades = total = KPI; % = sem compra / base;
   - Agenda: soma das unidades = total; restam = sem compra hoje - pediram online hoje (por linha e recontado do payload e do
     online); "sem compra hoje" do total = itens da gaveta Sem compra; "pediram" = os riscados (Venda Online) dela.
   Devolve uma linha de resumo (só totais e códigos de unidade). */
'use strict';
const assert = require('node:assert/strict');
const {rotuloSemMetaDiaDe} = require('./semdia_teste');

/* mínimo do data-fit dos três números do quadro Meta | Real | Online (pintaMedidores): era 9 e passou a 7 em 12/11/2026,
   quando as três caixas ficaram lado a lado em qualquer largura e o padding lateral delas foi a 0. É PISO DE SEGURANÇA, para
   um número de 10 caracteres: no payload real a fonte que o encaixa() aplica nunca desce abaixo de 8 px (o maior número real
   tem 9 caracteres, "5.949.999", a Meta de Refrigerantes da BAND), e os 7 px só aparecem na variante sintética 'grande',
   que multiplica os volumes por 600. */
const MIN_QUADRO = '7';

// lê a Executiva do filtro atual (aba ativa: Executiva)
const LE_EXEC = () => {
  const t = id => document.getElementById(id).textContent.trim();
  return {
    k: catAtual(), fech: !!P.FECHAMENTO, semDia: !P.FECHAMENTO && P.DIA_HOJE === P.DIA_ONTEM, diaSem: P.DIA_SEMANA,
    texto: (document.getElementById('exDiaTxt') || {}).textContent || '',
    kpi: {base: t('exNBase'), sem: t('exNSem'), vis: t('exNVis'), cat: t('exNCat'), cob: t('exXCat')},
    gauges: [...document.querySelectorAll('#exGauges .gCard')].map(g => ({k: g.dataset.k,
      /* rodapé (KO, 07/12/2026): o texto VISÍVEL (sem o .sr-only, que repete o online para leitor de tela), a cor (ok/no) e o
         title (o online por extenso); a linha do faltam com o selo "META BATIDA!" (.gSelo) e o "+X acima da meta" */
      dia: (() => { const d = g.querySelector('.gDia'); if(!d) return ''; const c = d.cloneNode(true);
        c.querySelectorAll('.sr-only').forEach(x => x.remove()); return c.textContent; })(),
      diaCor: (g.querySelector('.gDia.ok') && 'ok') || (g.querySelector('.gDia.no') && 'no') || '',
      diaTit: (g.querySelector('.gDia') || {getAttribute: () => null}).getAttribute('title'),
      diaSr: (g.querySelector('.gDia .sr-only') || {}).textContent || null,
      falta: (g.querySelector('.gFalta') || {}).textContent || null, selo: (g.querySelector('.gFalta .gSelo') || {}).textContent || null,
      faltaOk: !!g.querySelector('.gFalta.ok'), meta: Number(g.dataset.meta), real: Number(g.dataset.real),
      online: g.dataset.online == null || g.dataset.online === '' ? null : Number(g.dataset.online),
      // arco, % (e o rótulo pequeno), Tendência mostrada e os data-tend/data-desvio (medidor com o online em dia não útil)
      arco: (g.querySelector('.gSvg .vl') || {getAttribute: () => null}).getAttribute('stroke-dasharray'),
      pct: g.querySelector('.gPct') ? g.querySelector('.gPct').firstChild.textContent : null,
      pctRot: (g.querySelector('.gPct small') || {}).textContent || null,
      // o % exato (data-pct) e o quadro Meta | Real | Online (rótulo e número de cada caixa)
      dataPct: g.dataset.pct == null ? null : Number(g.dataset.pct),
      mr: [...g.querySelectorAll('.gMR > div')].map(d => [(d.querySelector('small') || {}).textContent, (d.querySelector('b') || {}).textContent]),
      /* quadro: TRÊS CAIXAS LADO A LADO em qualquer largura (12/11/2026) e nenhum número ou rótulo cortado; o data-fit-min
         dos três números é o do quadro (8 desde essa etapa) */
      mrCols: g.querySelector('.gMR') ? getComputedStyle(g.querySelector('.gMR')).gridTemplateColumns.trim().split(/\s+/).length : null,
      mrFlex: [...g.querySelectorAll('.gMR > div')].some(d => getComputedStyle(d).display === 'flex'),
      mrCorte: [...g.querySelectorAll('.gMR b, .gMR small')].filter(e => e.scrollWidth > e.clientWidth + 0.5).map(e => e.textContent),
      mrMin: [...g.querySelectorAll('.gMR b')].map(b => b.getAttribute('data-fit-min')),
      tendTxt: (g.querySelector('.gTend b') || {}).textContent || null,
      tend: g.dataset.tend == null || g.dataset.tend === '' ? null : Number(g.dataset.tend),
      desvio: g.dataset.desvio == null ? null : Number(g.dataset.desvio),
      pill: (g.querySelector('.gTend .pill') || {}).className || null})),
    // Meta e Real do agrega() das rotas do filtro (o do card de Volume), para a linha "faltam" do medidor
    // e o online recontado direto do online.json (null no fechamento e sem online.json)
    mrP: Object.fromEntries(GROUPS.VOLUME.map(c => { const b = agrega(rotasAtuais()).ind[c];
      const onl = P.FECHAMENTO || !ONLINE ? null
        : rotasAtuais().reduce((s, r) => s + ((((ONLINE.volume || {})[r] || {})[c]) || 0), 0);
      return [c, b && !b.unavailable && b.meta > 0 ? {meta: b.meta, real: b.real, onl, neg: b.negRestante, tend: b.tendencia,
        pctReal: b.pctReal, md: b.metaDia} : null]; })),
    semDiaM: !P.FECHAMENTO && P.DIA_HOJE === P.DIA_ONTEM,
    /* desde 07/12/2026 os números do antigo "Tendência x Meta", do "Sem compra" e das "Coberturas" por unidade vivem no Mapa
       por unidade (#exMapaTab; só no modo nível do "Abrir por") e na tabela nova de Coberturas por unidade (#exCob): a linha
       de total do mapa e a coluna de total da tabela (td.tot) são os mesmos números de antes */
    totDesvio: GROUPS.VOLUME.map(k => {
      const td = document.querySelector(`#exMapaTab tbody tr.tot td[data-c="${k}"]`);
      return {k, d: td && td.dataset.desvio != null ? Number(td.dataset.desvio) : null, txt: td && td.dataset.desvio != null ? td.textContent.trim() : null,
              mapa: !!document.querySelector('#exMapaTab tbody tr')};
    }),
    // por grupo e item (o mesmo item pode estar em dois grupos: Artd KO; Cervejas e Cervejas 600ml Ret. no Todos a Bordo);
    // o "Status" do Todos a Bordo de antes é o x/n da aba Todos a Bordo da tabela
    cob: Object.fromEntries([...[...document.querySelectorAll('#exCob tbody td.tot')].map(td => [`${td.dataset.g}|${td.dataset.k}`,
      td.textContent.trim().replace(/^▼ /, '')]), ...[...document.querySelectorAll('#exCobAbas .fchip[data-g="INCENTIVO"]')]
      .map(b => ['INCENTIVO|STATUS', Number(b.dataset.n) ? `${b.dataset.x}/${b.dataset.n}` : '—'])]),
    sem: [...document.querySelectorAll('#exMapaTab tbody td[data-c="sem"][data-base]')].map(x => ({u: x.parentNode.dataset.u,
      tot: x.parentNode.classList.contains('tot'), base: Number(x.dataset.base), sem: Number(x.dataset.sem), txt: x.textContent.trim()})),
    ag: [...document.querySelectorAll('#exAgTab tbody tr')].map(x => ({u: x.dataset.u, tot: x.classList.contains('tot'),
      ag: Number(x.dataset.ag), sem: Number(x.dataset.sem), ped: Number(x.dataset.ped), restam: Number(x.dataset.restam)})),
    // recontagem direta (payload + online): rotas das listas de clientes com dado de compra no mês
    agendaP: (() => { let sem = 0, ped = 0;
      rotasListas().forEach(r => { const sch = SEM_COMPRA_HOJE[r]; if(sch == null) return; const on = new Set(onlineIds(r));
        sem += sch.length; ped += sch.filter(pv => on.has(pv)).length; });
      return {sem, ped, restam: sem - ped}; })(),
    // desvio do total pelo agrega() das rotas do filtro (o do card de Volume)
    desvioP: Object.fromEntries(GROUPS.VOLUME.map(c => { const b = agrega(rotasAtuais()).ind[c];
      return [c, b && !b.unavailable && b.meta > 0 ? {d: (P.FECHAMENTO ? b.real : b.tendencia) / b.meta - 1,
        pct: P.FECHAMENTO ? b.pctReal : b.pctTendencia, meta: Math.round(b.meta).toLocaleString('pt-BR')} : null]; })),
  };
};
// lê os cards da aba ativa: % (sem a seta), Meta, caixa Online; card do topo (ritmo) e Base/Sem compra
const LE_ABA = () => {
  const t = id => document.getElementById(id).textContent.trim();
  return {
    nBase: t('nBase'), nSem: t('nSem'), xBase: t('xBase'), ritmo: t('nRitmo'),
    cards: Object.fromEntries([...document.querySelectorAll('#lista .ind')].map(el => {
      const k = el.dataset.k || el.dataset.incOff;
      if(!k) return [null, null];
      if(el.classList.contains('off')) return [k, {off: true}];
      const big = el.querySelector('.big').cloneNode(true); big.querySelector('.seta').remove();
      return [k, {pct: big.textContent.trim(), meta: el.querySelector('.cl > div').textContent.trim(),
        on: el.querySelector('.obox b').textContent.trim(), onRot: el.querySelector('.obox span').textContent.trim()}];
    }).filter(([k]) => k)),
  };
};
const vaiAba = (page, aba) => page.evaluate(aba => document.querySelector(`.tab[data-g="${aba}"]`).click(), aba);
const num = t => Number(String(t).replace(/[^\d-]/g, ''));
const br1 = v => v.toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1});
const xn = s => s.replace(/\s/g, '').split('/').map(Number);

async function confereExecutiva(page, onde){
  await vaiAba(page, 'EXEC');
  const ex = await page.evaluate(LE_EXEC);
  const abas = {};
  for(const a of ['VOLUME', 'ICS_GC', 'NOVOS_NEG', 'INCENTIVO']){
    if(await page.isHidden(`.tab[data-g="${a}"]`)) continue;
    await vaiAba(page, a);
    abas[a] = await page.evaluate(LE_ABA);
  }
  await vaiAba(page, 'EXEC');
  // a gaveta Sem compra hoje pelo próprio KPI
  await page.evaluate(() => document.getElementById('exSem').click());
  const gav = await page.evaluate(() => ({itens: document.querySelectorAll('#dCorpo .item').length,
    riscados: document.querySelectorAll('#dCorpo .item.riscado').length, tit: document.getElementById('dTit').textContent}));
  await page.keyboard.press('Escape');
  assert.equal(gav.tit, 'Sem compra hoje', `${onde}: gaveta do KPI Sem compra`);
  const V = abas.VOLUME;
  // KPIs = cards das abas
  assert.equal(ex.kpi.base, V.nBase, `${onde}: Base`);
  assert.equal(ex.kpi.sem, V.nSem, `${onde}: Sem compra`);
  assert.equal(num(ex.kpi.vis), num(V.xBase), `${onde}: Visitas hoje x "visitas hoje" do card Base`);
  assert.equal(ex.kpi.cat.replace(/\s/g, ''), V.ritmo.replace(/\s/g, ''), `${onde}: Categorias na tendência`);
  const [ix, in_] = xn(abas.ICS_GC.ritmo), [nx, nn] = xn(abas.NOVOS_NEG.ritmo);
  assert.equal(ex.kpi.cob.replace(/\s/g, ''), `Coberturasnoritmo:${ix + nx}/${in_ + nn}`, `${onde}: Coberturas no ritmo`);
  // Tendência x Meta: total = Tendência / Meta - 1 do agrega() do card; % e Meta do card; medidor = caixa Online
  for(const {k, d, txt, mapa} of ex.totDesvio){
    const p = ex.desvioP[k], card = V.cards[k];
    if(!p){ assert.equal(d, null, `${onde} ${k}: sem meta, "—" no total do mapa`); continue; }
    // o mapa só existe no modo nível do "Abrir por" (no outro, o bloco por dimensão de sempre)
    if(!mapa){ assert.notEqual(await page.evaluate(() => modoAbrir()), 'nivel', `${onde}: o mapa no modo nível`); continue; }
    assert.ok(Math.abs(d - p.d) < 1e-12, `${onde} ${k}: desvio ${d} x ${p.d}`);
    assert.equal(card.pct, `${p.pct}%`, `${onde} ${k}: % do card`);
    assert.equal(card.meta, `Meta ${p.meta}`, `${onde} ${k}: Meta do card`);
    assert.equal(txt, `${d >= 0 ? '+' : '−'}${br1(Math.abs(d * 100))}%`, `${onde} ${k}: desvio na tela`);
    const g = ex.gauges.find(x => x.k === k);
    // rodapé (KO, 07/12/2026): "meta do dia X · dif ±Y" com a meta do dia da caixa Online do card e o online dela no title
    if(/ · dif /.test(g.dia)){
      assert.ok(g.dia.startsWith(`${card.onRot} · dif `), `${onde} ${k}: medidor "${g.dia}" x caixa Online "${card.onRot}"`);
      assert.equal(g.diaTit, `${card.onRot} · online ${card.on}`, `${onde} ${k}: title do rodapé x caixa Online`);
    }
    // dia útil: meta do dia batida = "Meta batida!" nos dois; dia não útil (DIA_HOJE = DIA_ONTEM fora do fechamento):
    // "sem meta do dia · sábado|domingo|feriado" nos dois, nunca "Meta batida!" nem "meta do dia batida"
    if(ex.semDia && !/—/.test(g.dia)){
      const rot = rotuloSemMetaDiaDe(ex.diaSem);
      assert.equal(card.onRot, rot, `${onde} ${k}: caixa Online em dia não útil`);
      assert.equal(g.dia, rot, `${onde} ${k}: medidor em dia não útil, só o rótulo, sem o online`);
      assert.equal(g.diaCor, '', `${onde} ${k}: medidor em dia não útil, cor neutra`);
      assert.ok(!/batida/.test(g.dia), `${onde} ${k}: sem "meta do dia batida" em dia não útil`);
    }
    if(/batida/.test(g.dia)) assert.equal(card.onRot, 'Meta batida!', `${onde} ${k}: meta do dia batida`);
  }
  // texto da meta do dia da Executiva em dia não útil: sem a frase "N de M ... alcançaram"
  if(ex.semDia && !/sem meta do dia do SAP/.test(ex.texto)){
    assert.match(ex.texto, /: hoje não é dia útil( \((sábado|domingo|feriado)\))?; não há meta do dia\. Online de hoje: [\d.]+\.$/,
      `${onde}: texto da meta do dia em dia não útil "${ex.texto}"`);
    assert.ok(!/alcanç|batida/.test(ex.texto), `${onde}: texto sem "alcançaram"/"batida" em dia não útil`);
  }
  // medidor: "faltam X para a meta" = Meta - (Real + online); "meta batida · +X" = Real + online - Meta; sem online
  // (fechamento, sem online.json) Meta - Real; sem meta, sem a linha
  const f0 = v => Math.round(v).toLocaleString('pt-BR');
  const medidor = [];
  for(const g of ex.gauges){
    const p = ex.mrP[g.k];
    if(!p){ assert.equal(g.falta, null, `${onde} ${g.k}: medidor sem meta, sem "faltam"`); continue; }
    assert.equal(g.meta, p.meta, `${onde} ${g.k}: Meta do medidor`);
    assert.equal(g.real, p.real, `${onde} ${g.k}: Real do medidor`);
    assert.equal(g.online, p.onl, `${onde} ${g.k}: online do medidor x online.json`);
    const base = p.onl == null ? p.real : p.real + p.onl, bat = base >= p.meta;
    // meta do mês batida (KO, 07/12/2026): o selo "META BATIDA!" e, embaixo, "+X acima da meta"
    assert.equal(g.falta, bat ? `META BATIDA!+${f0(base - p.meta)} acima da meta` : `faltam ${f0(p.meta - base)} para a meta`,
      `${onde} ${g.k}: linha "faltam" do medidor`);
    assert.equal(g.selo, bat ? 'META BATIDA!' : null, `${onde} ${g.k}: selo META BATIDA!`);
    assert.equal(g.faltaOk, bat, `${onde} ${g.k}: cor da linha "faltam"`);
    // arco e % (decisão da Karen, 10/11/2026): em QUALQUER dia sobre Real + online de hoje (sem online, fechamento ou sem
    // online.json, o Real), o % com 1 casa em pt-BR e "Real + Online" / "real"; data-pct = base / Meta exato. Tendência: dia útil
    // e fechamento a de sempre; dia não útil (DIA_HOJE = DIA_ONTEM fora do fechamento) com online, Real + online + Neg Restante e
    // o desvio sobre ela. Quadro: Meta | Real (faturado) | Online (o de hoje; "—" sem online).
    const sdu = ex.semDiaM && p.onl != null, tEsp = ex.fech ? null : sdu ? base + (p.neg || 0) : p.tend;
    assert.ok(g.dataPct != null && Math.abs(g.dataPct - base / p.meta) <= 1e-12 * Math.max(1, base / p.meta),
      `${onde} ${g.k}: data-pct ${g.dataPct} x (Real${p.onl == null ? '' : ' + online'}) / Meta ${base / p.meta}`);
    assert.equal(g.arco, `${Math.max(0, Math.min(100, g.dataPct * 100)).toFixed(2)} 100`, `${onde} ${g.k}: arco = data-pct (até 100)`);
    assert.equal(g.pct, `${br1(g.dataPct * 100)}%`, `${onde} ${g.k}: % do medidor = data-pct com 1 casa`);
    assert.equal(g.pctRot, p.onl != null ? 'Real + Online' : 'real', `${onde} ${g.k}: rótulo do %`);
    assert.deepEqual(g.mr, [['Meta', f0(p.meta)], ['Real', f0(p.real)], ['Online', p.onl == null ? '—' : f0(p.onl)]],
      `${onde} ${g.k}: quadro Meta | Real | Online`);
    /* três caixas lado a lado em QUALQUER largura (12/11/2026): nunca empilhadas (uma coluna / caixas flex), nenhum número
       nem rótulo cortado e o mínimo do data-fit dos três números igual ao do quadro */
    assert.equal(g.mrCols, 3, `${onde} ${g.k}: o quadro tem três colunas`);
    assert.equal(g.mrFlex, false, `${onde} ${g.k}: as caixas do quadro não viram linhas`);
    assert.deepEqual(g.mrCorte, [], `${onde} ${g.k}: número ou rótulo cortado no quadro`);
    assert.deepEqual(g.mrMin, [MIN_QUADRO, MIN_QUADRO, MIN_QUADRO], `${onde} ${g.k}: data-fit-min dos três números do quadro`);
    if(!ex.fech){
      assert.ok(tEsp != null && Math.abs(g.tend - tEsp) <= 1e-6 * Math.max(1, Math.abs(tEsp)), `${onde} ${g.k}: data-tend ${g.tend} x ${tEsp}`);
      assert.equal(g.tendTxt, f0(tEsp), `${onde} ${g.k}: Tendência mostrada`);
      const dEsp = tEsp / p.meta - 1;
      assert.ok(Math.abs(g.desvio - dEsp) < 1e-12, `${onde} ${g.k}: desvio ${g.desvio} x ${dEsp}`);
      assert.equal(g.pill, `pill ${dEsp >= 0 ? 'pos' : 'neg'}`, `${onde} ${g.k}: cor do desvio`);
    } else assert.equal(g.tend, null, `${onde} ${g.k}: sem data-tend no fechamento`);
    // o online do medidor = o da linha da meta do dia dele = o da caixa Online do card de Volume
    if(p.onl != null){
      const card = V.cards[g.k];
      if(card && !card.off) assert.equal(card.on, f0(p.onl), `${onde} ${g.k}: online do medidor x caixa Online do card`);
      // o online do quadro do medidor = o recontado = o da caixa Online do card (era lido também no "· online Y" do rodapé)
      assert.equal(g.mr[2][1], f0(p.onl), `${onde} ${g.k}: online do quadro do medidor`);
    }
    /* rodapé (KO, 07/12/2026): a dif = online − meta do dia (crus, arredondada só no fim), cor pelo sinal do valor cru; meta
       do dia <= 0 = "meta do dia batida" verde; sem online = "· sem online"; dia não útil = o rótulo (acima); nula = "—" */
    if(!ex.fech){
      const md = p.md, rotD = md == null ? 'meta do dia —' : ex.semDiaM ? null : md <= 1e-9 ? 'meta do dia batida'
        : p.onl == null ? `meta do dia ${f0(md)} · sem online` : null;
      if(ex.semDiaM && md != null) assert.equal(g.dia, rotuloSemMetaDiaDe(ex.diaSem), `${onde} ${g.k}: rodapé em dia não útil`);
      else if(rotD){
        assert.equal(g.dia, rotD, `${onde} ${g.k}: rodapé`);
        assert.equal(g.diaCor, /batida/.test(rotD) ? 'ok' : '', `${onde} ${g.k}: cor do rodapé`);
      } else {
        const dr = Math.round(p.onl - md);
        assert.equal(g.dia, `meta do dia ${f0(md)} · dif ${dr > 0 ? '+' : dr < 0 ? '−' : ''}${f0(Math.abs(dr))}`, `${onde} ${g.k}: dif da meta do dia`);
        assert.equal(g.diaCor, p.onl >= md ? 'ok' : 'no', `${onde} ${g.k}: cor da dif da meta do dia`);
        assert.equal(g.diaTit, `meta do dia ${f0(md)} · online ${f0(p.onl)}`, `${onde} ${g.k}: title do rodapé`);
        assert.equal(g.diaSr, ` (online ${f0(p.onl)})`, `${onde} ${g.k}: online para leitor de tela`);
      }
    } else assert.equal(g.dia, '', `${onde} ${g.k}: sem rodapé no fechamento`);
    // o "faltam" = o Faltam da linha de total da gaveta da categoria (no modo de abertura padrão, pelo nível)
    if(await page.evaluate(() => modoAbrir() === 'nivel')){
      const ct = await page.evaluate(k => { abreCategoria(k); const td = document.querySelector('#dCorpo .ctTot .ctFalt');
        const r = td ? {txt: td.textContent, ok: td.classList.contains('ok')} : null; fecha(); return r; }, g.k);
      assert.ok(ct, `${onde} ${g.k}: linha de total da gaveta`);
      assert.equal(ct.txt, bat ? `+${f0(base - p.meta)}` : f0(p.meta - base), `${onde} ${g.k}: faltam do medidor x Faltam da gaveta`);
      assert.equal(ct.ok, bat, `${onde} ${g.k}: cor do Faltam da gaveta`);
    }
    medidor.push({k: g.k, meta: p.meta, real: p.real, onl: p.onl, antes: p.meta - p.real, novo: p.meta - base, pct: g.pct,
      dataPct: g.dataPct});
  }
  // coberturas: linha de total = % dos cards
  const conf = (k, card, cel, aba) => {
    if(!card || card.off) assert.equal(cel, '—', `${onde} ${aba} ${k}: card sem meta = "—"`);
    else assert.equal(cel, card.pct, `${onde} ${aba} ${k}`);
  };
  for(const aba of ['ICS_GC', 'NOVOS_NEG'])
    for(const k of await page.evaluate(a => P.COV_GRUPO[a], aba)) conf(k, abas[aba].cards[k], ex.cob[`${aba}|${k}`], aba);
  if(abas.INCENTIVO){
    for(const k of await page.evaluate(() => itensInc())) conf(k, abas.INCENTIVO.cards[k], ex.cob[`INCENTIVO|${k}`], 'INCENTIVO');
    const [x, n] = xn(abas.INCENTIVO.ritmo);
    assert.equal(ex.cob['INCENTIVO|STATUS'], n ? `${x}/${n}` : '—', `${onde}: Status`);
  }
  // Sem compra: soma das unidades = total = KPI; % = sem / base
  const sTot = ex.sem.find(x => x.tot), sUn = ex.sem.filter(x => !x.tot);
  if(sTot){
    assert.equal(sUn.reduce((s, x) => s + x.sem, 0), sTot.sem, `${onde}: Σ sem compra`);
    assert.equal(sTot.sem.toLocaleString('pt-BR'), ex.kpi.sem, `${onde}: total sem compra = KPI`);
    for(const x of ex.sem) assert.equal(x.txt, `${br1(x.sem / x.base * 100)}%`, `${onde} ${x.u}: % sem compra`);
  }
  // Agenda (fora do fechamento): soma = total; restam = sem - pediram; = recontagem; total = gaveta Sem compra hoje
  const aTot = ex.ag.find(x => x.tot), aUn = ex.ag.filter(x => !x.tot);
  if(ex.fech) assert.equal(ex.ag.length, 0, `${onde}: sem Agenda no fechamento`);
  if(aTot){
    for(const c of ['ag', 'sem', 'ped', 'restam']) assert.equal(aUn.reduce((s, x) => s + x[c], 0), aTot[c], `${onde}: Σ agenda ${c}`);
    for(const x of ex.ag) assert.equal(x.restam, x.sem - x.ped, `${onde} ${x.u}: restam`);
    assert.deepEqual({sem: aTot.sem, ped: aTot.ped, restam: aTot.restam}, ex.agendaP, `${onde}: agenda x payload/online`);
    assert.equal(aTot.sem, gav.itens, `${onde}: sem compra hoje x itens da gaveta`);
    assert.equal(aTot.ped, gav.riscados, `${onde}: pediram online x riscados da gaveta`);
  }
  const k0 = ex.totDesvio.find(x => x.k === ex.k) || {};
  const g0 = ex.gauges.find(x => x.k === ex.k) || {};
  return {onde, base: ex.kpi.base, sem: ex.kpi.sem, vis: ex.kpi.vis, cat: ex.kpi.cat.replace(/\s/g, ''),
    cob: ex.kpi.cob.replace(/^.*: /, ''), desvio: k0.txt || '—', falta: g0.falta || '—', status: ex.cob['INCENTIVO|STATUS'] || '—',
    ag: aTot ? aTot.ag : '—', semHoje: aTot ? aTot.sem : '—', ped: aTot ? aTot.ped : '—', restam: aTot ? aTot.restam : '—',
    gaveta: gav.itens, medidor};
}

/* "Antes x depois" contra a main de antes do medidor com Real + Online (10/11/2026; decisão da Karen): desfaz no front atual, em
   HTML (strings dentro de objetos e listas também), SÓ o que essa etapa trocou de propósito, e o resto continua comparado byte a
   byte. No front de antes nada disto existe, então em HTML antigo só o último item vale (pode ser aplicada nos dois lados):
   - o arco e o .gPct voltam aos de antes: Real / Meta (arco até 100, stroke-dasharray com 2 casas) e Math.round(Real / Meta *
     100) (= o pctReal de agrega()) com "real"; em dia não útil com online, (Real + online) / Meta e "real + online" (o ramo do
     PR #53). Os números vêm dos data-meta/data-real/
     data-online exatos do próprio .gCard; o dia não útil, do texto "sem meta do dia" (sem o "do SAP") ou "hoje não é dia útil"
     no mesmo HTML (o .gDia do medidor ou o quadro da meta do dia);
   - o data-pct novo do .gCard e a 3ª caixa (Online) do .gMR saem;
   - na gaveta "Categoria por unidade", a célula .ctRo, o título "Real + Online" e a linha "Real + Online" da dica saem;
   - o font-size que o encaixa() grava nos números do quadro sai, e o data-fit-min deles volta a "9": com três caixas a largura
     de cada número mudou, e um número de 7 dígitos encolhe numa largura e não na outra. Em 12/11/2026 (três caixas em qualquer
     largura, sem padding lateral) o mínimo dos três passou de 9 para 7, e o atributo é a ÚNICA diferença de HTML dessa etapa:
     a normalização pega só os `<b data-fit="" data-fit-min="7|8|9">` do quadro (nenhum outro elemento do front usa essa forma;
     o .gTend usa 10 e os `div.nums` com mínimo 8 não são `<b data-fit="">`). Isto vale também no HTML de antes, onde é a ÚNICA
     coisa que a função faz: nos antes x depois em que o lado de antes é comparado cru, ele passa por desfazMed também.
   A conta nova (data-pct, % com 1 casa, rótulo, 3ª caixa, coluna da gaveta) é conferida à parte (confereExecutiva e
   categoria_invariantes.js). */
const DIA_NAO_UTIL_HTML = /sem meta do dia(?! do SAP)|hoje não é dia útil/;
/* os três números do quadro: o font-size do encaixa() sai e o data-fit-min volta ao "9" de antes de 12/11/2026 (hoje "7").
   Só esta forma de `<b>` existe no quadro; o resto do front não a usa (ver o comentário acima). */
const B_QUADRO = /<b data-fit="" data-fit-min="[789]"(?: style="font-size: [^"]*")?>/g;
/* Dif da meta do dia e selo "META BATIDA!" do medidor (KO, 07/12/2026): o rodapé .gDia (fora o "sem meta neste escopo" do
   medidor sem meta) e a linha .gFalta mudaram de texto, classe e marcação de propósito; nos DOIS lados viram um marcador
   neutro (desfazDif, chamada no fim da desfazMed, então todo antes x depois que já passava por ela a aplica). A conta das duas
   linhas é conferida à parte (confereExecutiva, acima, e a Parte AZ do front.test.js). */
const DIA_MED = /<div class="gDia(?! gSem)[^"]*"[^>]*>(?:(?!<\/div>)[\s\S])*<\/div>/g;
const FALTA_MED = /<div class="gFalta[^"]*">(?:(?!<\/div>)[\s\S])*<\/div>/g;
const desfazDif = x => {
  if(Array.isArray(x)) return x.map(desfazDif);
  if(x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, desfazDif(v)]));
  if(typeof x !== 'string') return x;
  return x.replace(DIA_MED, '<div class="gDia">·</div>').replace(FALTA_MED, '<div class="gFalta">·</div>');
};
const desfazMed = x => {
  if(Array.isArray(x)) return x.map(desfazMed);
  if(x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, desfazMed(v)]));
  if(typeof x !== 'string') return x;
  return desfazBateu(desfazDif(desfazMed1(x)));
};
/* Antes x depois contra fronts de antes da Prêmia Band (09/12/2026): o card do topo das abas Todos a Bordo e Novos Negócios
   passou de "Itens em 100%" / "todos em 100%" / "abaixo de 100%" / Status "✓" para "Itens na meta" / "todos na meta" /
   "abaixo da meta" / "BATEU!" (com a faixa .stBateu), e o card do item na meta ganhou o selo "✓ BATEU!" no lugar da linha
   "faltam N hoje" / "no ritmo". Aqui o lado de agora volta EXATAMENTE ao de antes: os textos do card do topo só dentro dos
   elementos dele (#lRitmo, #xRitmo, .stMarca), e a linha do item pelo data-gap que o selo guarda (a mesma conta do linha()).
   O selo da Prêmia Band não tem data-gap (a aba não existe nos fronts de antes) e não é tocado. Em TEXTO (innerText), o
   mesmo pelo desfazBateuTxt, que só não sabe refazer o selo (sem o data-gap): quem lê texto troca o selo no DOM antes. */
const SELO_GAP = /<div class="acao bateu" data-bateu="1" data-gap="(-?[\d.]+)"><span class="bateuSelo">✓ BATEU!<\/span><\/div>/g;
const TOPO_ANTES = {'Itens na meta': 'Itens em 100%', 'todos na meta': 'todos em 100%', 'abaixo da meta': 'abaixo de 100%'};
const desfazBateu = x => {
  if(Array.isArray(x)) return x.map(desfazBateu);
  if(x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, desfazBateu(v)]));
  if(typeof x !== 'string') return x;
  return x.replace(SELO_GAP, (_, g) => `<div class="acao ${+g > 0 ? 'falta' : ''}">${+g > 0 ? `faltam ${g} hoje` : 'no ritmo'}</div>`)
    .replace(/(<div class="l" id="lRitmo">)Itens na meta(<\/div>)/g, '$1Itens em 100%$2')
    .replace(/(<div class="x" id="xRitmo">)(todos na meta|abaixo da meta)(<\/div>)/g, (_, a, t, b) => a + TOPO_ANTES[t] + b)
    .replace(/(<span class="stMarca ok">)BATEU!(<\/span>)/g, '$1✓$2')
    .replace(/(<div class="[^"]*?) stBateu([^"]*" id="cRitmo")/g, '$1$2');
};
const desfazBateuTxt = t => typeof t !== 'string' ? t : t
  .replace(/\bItens na meta( \d+ \/ \d+ )(todos na meta|abaixo da meta)/g, (_, n, x) => `Itens em 100%${n}${TOPO_ANTES[x]}`)
  .replace(/\bStatus BATEU!/g, 'Status ✓');
const desfazMed1 = x => {
  const sdu = DIA_NAO_UTIL_HTML.test(x);
  return x.replace(B_QUADRO, '<b data-fit="" data-fit-min="9">').split(/(?=<div class="gCard)/).map(c => {
    const tag = c.match(/^<div class="gCard[^>]*? data-pct="[^"]*"[^>]*>/);
    if(!tag) return c;
    const at = n => (tag[0].match(new RegExp(` data-${n}="([^"]*)"`)) || [])[1];
    const meta = Number(at('meta')), real = Number(at('real')), onl = at('online');
    const semDia = sdu && onl !== '' && onl != null;
    const pct = semDia ? Math.round((real + Number(onl)) / meta * 100) : Math.round(real / meta * 100);
    const arco = Math.max(0, Math.min(100, (semDia ? real + Number(onl) : real) / meta * 100)).toFixed(2);
    return c.replace(/ data-pct="[^"]*"(?= data-tend=")/, '')
      .replace(/(<path class="vl" [^>]*stroke-dasharray=")[^ "]* 100"/, `$1${arco} 100"`)
      .replace(/<div class="gPct">[^<]*<small>[^<]*<\/small><\/div>/, `<div class="gPct">${pct}%<small>${semDia ? 'real + online' : 'real'}</small></div>`)
      .replace(/<div><small>Online<\/small><b data-fit="" data-fit-min="9"[^>]*>[^<]*<\/b><\/div>(?=<\/div>)/, '');
  }).join('')
    .replace(/<td class="ctRo">[^<]*<\/td>/g, '')
    .replace(/<th scope="col" class="ctRo">Real \+ Online<\/th>/g, '')
    .replace(/Real \+ Online (?:<b>|&lt;b&gt;)[^<&]*(?:<\/b>|&lt;\/b&gt;)(?:<br>|&lt;br&gt;)/g, '');
};

/* "Antes x depois" contra fronts de antes da correção do "faltam" do medidor com o online de hoje: a linha .gFalta (texto e
   cor) é a única coisa que muda de propósito no #exec (e o data-online novo do .gCard); nos dois lados, a linha vira um marcador
   neutro e o data-online sai (e o data-tend, desde o medidor com o online em dia não útil). A conta da linha é conferida à parte, em confereExecutiva (acima). */
const desfazFalta = x => {
  if(Array.isArray(x)) return x.map(desfazFalta);
  if(x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, desfazFalta(v)]));
  if(typeof x !== 'string') return x;
  // o medidor com Real + Online (desfazMed, acima) sai antes: com ele os data-* do .gCard ainda estão no HTML
  return desfazMed(x).replace(/ data-online="[^"]*"/g, '').replace(/ data-tend="[^"]*"/g, '').replace(/<div class="gFalta( ok)?">[^<]*<\/div>/g, '<div class="gFalta">·</div>');
};

module.exports = {confereExecutiva, LE_EXEC, LE_ABA, desfazFalta, desfazMed, desfazDif, desfazBateu, desfazBateuTxt, DIA_MED, FALTA_MED, B_QUADRO, MIN_QUADRO};
