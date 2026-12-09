/* =====================================================================
   FECHAMENTOS DOS 3 MESES ANTERIORES — Etapa B, a tela no Back Office para staff (KO, 08/12/2026).

   Lê o frontend/data/fechamentos.json (Etapa A, gerado pelo backend/gerador/fechamentos.py; fora do payload) e monta a
   página "Fechamentos" do menu lateral do Back Office (backoffice_staff.js chama FECH.tela). Só front. NENHUM NÚMERO
   NOVO: Meta e Real saem do arquivo como estão; Dif = Real − Meta e % = Real ÷ Meta com os valores CRUS, arredondados só
   na hora de mostrar (R-QLD-15: volume com uma casa, % com uma casa).

   Regra do arquivo (R-FNT-14, a do Flash): Real e Meta pela gerência e pela rota da META daquele mês; a supervisão e a
   gerência de cada rota são as da chave de meta DAQUELE mês (SV_DA_ROTA, GC_DA_ROTA) — não as de hoje. Então as linhas
   desta página são as supervisões do MÊS, e o total da gerência é o GC do arquivo, nunca uma soma feita aqui.

   Linhas (como o painel): gerência → o total (GC do arquivo) e as supervisões, em ordem natural, cada uma só com as rotas
   normais dela; "Neutraliza" (rotas de NEUTRALIZA_ROTAS) por último; rotas virtuais e as ocultas das EV* (<GC>-EV) não
   viram linha e ficam no total, com a nota "Inclui ...". Supervisão → as rotas dela no mês (o total = a soma delas).
   Rota → só ela. Uma gerência por vez (R-ESC-10): a MATRIZ e os pares nunca são somados aqui.

   Selo do fechamento oficial do Flash: CONFIG.FLASH_FECHAMENTO_OFICIAL[AAAAMM] = 'AAAA-MM-DD' (a Karen preenche quando o
   Flash fecha); mês sem data = "Prévia". O mês NUNCA é congelado (decisão da Karen, 08/12/2026): o número é sempre o da
   fonte de hoje; o selo só explica por que ele pode diferir do Flash.

   As funções do topo (monta, selo, evolucao) são PURAS: só o arquivo, o payload e o escopo (sem DOM, sem ONLINE, sem
   relógio). A carga (fetch no-store) e o desenho ficam embaixo.
   ===================================================================== */
const FECH = (()=>{
  const ARQ = 'fechamentos.json';
  const TXT = Object.freeze({
    indisponivel: 'Fechamentos indisponíveis',
    indisponivelSub: 'O arquivo dos fechamentos não foi encontrado ou não pôde ser lido. O resto do Back Office não muda.',
    carregando: 'Carregando os fechamentos…',
    previa: 'Prévia · atualiza até o fechamento oficial do Flash (entre os dias 09 e 12)',
    previaSub: 'O painel atualiza a cada rodada e o Flash uma vez por dia (06:40); até o fechamento oficial, pequenas ' +
      'diferenças são acertos de NF lançados hoje.',
    fechado: d => `Fechado oficialmente em ${d}`,
    fechadoSub: 'O painel continua recebendo os ajustes de NF depois do fechamento (a base é usada em análises); ' +
      'diferenças para o Flash após essa data são notas canceladas ou ajustadas depois do fechamento.',
    semGc: 'sem dados desta gerência neste mês',
    semSv: 'esta supervisão não tem rotas neste mês',
    semRota: 'esta rota não tem dados neste mês',
    neutra: 'Neutraliza',
  });

  /* ---------- formatos (valores crus, arredondados só aqui) ---------- */
  const r1 = v => { const x = Math.round(v * 10) / 10; return x===0 ? 0 : x; };     // .5 sobe (R-QLD-15)
  const num1 = v => r1(v).toLocaleString('pt-BR', {minimumFractionDigits:1, maximumFractionDigits:1});
  const vol = v => v==null ? '—' : num1(v);
  const dif = v => v==null ? '—' : (r1(v) > 0 ? '+' : r1(v) < 0 ? '−' : '') + num1(Math.abs(v));
  const pct = v => v==null ? '—' : num1(v) + '%';
  const ddmm = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}/${m[2]}` : ''; };
  const ddmmhh = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso || ''); return m ? `${m[3]}/${m[2]} ${m[4]}:${m[5]}` : ''; };
  const escH = v => String(v==null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const natural = (a, b) => String(a).localeCompare(String(b), 'pt-BR', {numeric:true, sensitivity:'base'});

  /* ---------- modelo (puro) ---------- */
  // o arquivo tem a forma da Etapa A? (MESES com IND, GC, ROTAS, SV_DA_ROTA e GC_DA_ROTA)
  const valido = F => !!F && Array.isArray(F.MESES) && F.MESES.length > 0 && F.MESES.every(m => m && Array.isArray(m.IND) &&
    m.GC && typeof m.GC==='object' && m.ROTAS && typeof m.ROTAS==='object' && m.SV_DA_ROTA && m.GC_DA_ROTA);
  // os meses do mais recente (M-1) para o mais antigo (M-3)
  const meses = F => F.MESES.slice().sort((a, b) => String(b.ANOMES).localeCompare(String(a.ANOMES)));
  // selo do Flash: {tipo: 'fechado' | 'previa', data ('dd/mm' | ''), iso}
  function selo(anomes, oficiais){
    const iso = (oficiais || {})[anomes];
    return /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? {tipo:'fechado', data:ddmm(iso), iso} : {tipo:'previa', data:'', iso:''};
  }
  // as listas do payload de hoje (premissa: Neutraliza e virtuais pela lista de hoje; EV* também pelo sufixo "-EV",
  // porque a oculta de uma gerência pode não existir no payload de hoje, como a AP-EV de Novembro/26)
  function listas(P){
    const ev = new Set(P.EVENTUAIS_ROTAS || []);
    const virt = new Set(P.VIRTUAIS_ROTAS || []);
    const neu = new Set(P.NEUTRALIZA_ROTAS || []);
    const ehEv = r => ev.has(r) || /-EV$/.test(r);
    return {ehEv, ehVirt:r => virt.has(r) && !ehEv(r), ehNeu:r => neu.has(r)};
  }
  // Σ [meta, real] de rotas num item (null não soma; nenhuma = null)
  function soma(m, rotas, i){
    let meta = 0, real = 0, tem = false;
    for(const r of rotas){ const x = (m.ROTAS[r] || [])[i]; if(!x) continue; tem = true; meta += x[0]; real += x[1]; }
    return tem ? [meta, real] : null;
  }
  // uma célula: {meta, real, dif, pct} crus (null = "—")
  const cel = par => !par ? {meta:null, real:null, dif:null, pct:null}
    : {meta:par[0], real:par[1], dif:par[1] - par[0], pct:par[0] > 0 ? par[1] / par[0] * 100 : null};

  /* escopo = {gc, sv ('' | código | 'Neutraliza'), rota ('' | código)}; devolve as unidades (linhas) e o total do mês:
     {nivel, total:{cod, rotas | null (null = o GC do arquivo)}, linhas:[{cod, rot, rotas, neutra}], virt, ev, vazio} */
  function unidadesMes(m, P, e){
    const L = listas(P), daGc = Object.keys(m.ROTAS).filter(r => m.GC_DA_ROTA[r]===e.gc);
    if(e.rota){
      const tem = !!m.ROTAS[e.rota];
      return {nivel:'rota', total:{cod:'Rota ' + e.rota, rotas:tem ? [e.rota] : []}, linhas:[], virt:[], ev:[],
        vazio:tem ? '' : TXT.semRota, sv:m.SV_DA_ROTA[e.rota] || '', gcRota:m.GC_DA_ROTA[e.rota] || ''};
    }
    if(e.sv){
      const rs = daGc.filter(r => !L.ehVirt(r) && !L.ehEv(r) &&
        (e.sv===TXT.neutra ? L.ehNeu(r) : !L.ehNeu(r) && m.SV_DA_ROTA[r]===e.sv)).sort(natural);
      return {nivel:'sv', total:{cod:e.sv, rotas:rs}, linhas:rs.map(r => ({cod:r, rot:'Rota ' + r, rotas:[r], neutra:L.ehNeu(r)})),
        virt:[], ev:[], vazio:rs.length ? '' : TXT.semSv};
    }
    const normais = daGc.filter(r => !L.ehVirt(r) && !L.ehEv(r) && !L.ehNeu(r));
    const svs = [...new Set(normais.map(r => m.SV_DA_ROTA[r]))].sort(natural);
    const linhas = svs.map(sv => ({cod:sv, rot:sv, rotas:normais.filter(r => m.SV_DA_ROTA[r]===sv).sort(natural)}));
    const neu = daGc.filter(r => L.ehNeu(r) && !L.ehVirt(r) && !L.ehEv(r)).sort(natural);
    if(neu.length) linhas.push({cod:TXT.neutra, rot:TXT.neutra, rotas:neu, neutra:true, detalhe:neu.join(', ')});
    return {nivel:'gc', total:{cod:'GC.' + e.gc, rotas:null}, linhas, virt:daGc.filter(L.ehVirt).sort(natural),
      ev:daGc.filter(L.ehEv).sort(natural), vazio:m.GC[e.gc] ? '' : TXT.semGc};
  }

  /* o mês inteiro no escopo: {anomes, label, dias, consultado, selo, nivel, vazio, cats:[{k, rot, i, total, linhas,
     notas}]}. `ks` = os 5 macros na ordem do painel (GROUPS.VOLUME); `rotulo(k)` = o rótulo do painel (rotuloInd). */
  function mes(m, P, e, ks, rotulo, oficiais){
    const u = unidadesMes(m, P, e);
    const cats = ks.map(k => {
      const i = m.IND.indexOf(k);
      if(i < 0) return {k, rot:rotulo(k), i, ausente:true, total:cel(null), linhas:[], notas:[]};
      const total = u.total.rotas===null ? cel((m.GC[e.gc] || [])[i]) : cel(soma(m, u.total.rotas, i));
      const linhas = u.linhas.map(l => ({cod:l.cod, rot:l.rot, neutra:!!l.neutra, detalhe:l.detalhe || '', rotas:l.rotas,
        ...cel(soma(m, l.rotas, i))}));
      const notas = [];
      const v = soma(m, u.virt, i), ev = soma(m, u.ev, i);
      if(v) notas.push({tipo:'virt', meta:v[0], real:v[1], rotas:u.virt.filter(r => (m.ROTAS[r] || [])[i])});
      if(ev) notas.push({tipo:'ev', meta:ev[0], real:ev[1], rotas:u.ev.filter(r => (m.ROTAS[r] || [])[i])});
      return {k, rot:rotulo(k), i, total, linhas, notas};
    });
    return {anomes:String(m.ANOMES), label:m.MES_LABEL || String(m.ANOMES), dias:m.TOTAL_DIAS_UTEIS,
      consultado:m.CONSULTADO_EM || '', selo:selo(String(m.ANOMES), oficiais), nivel:u.nivel, vazio:u.vazio,
      totalCod:u.total.cod, cats};
  }
  // a página inteira (pura): os meses do mais recente ao mais antigo e a evolução (M-3, M-2, M-1) por categoria
  function monta(F, P, e, {ks, rotulo = k => k, oficiais = {}} = {}){
    if(!valido(F)) return null;
    const ms = meses(F).map(m => mes(m, P, e, ks, rotulo, oficiais));
    const evolucao = ks.map((k, j) => ({k, rot:rotulo(k),
      meses:ms.slice().reverse().map(x => ({anomes:x.anomes, label:x.label, pct:x.vazio ? null : x.cats[j].total.pct,
        meta:x.vazio ? null : x.cats[j].total.meta, real:x.vazio ? null : x.cats[j].total.real}))}));
    return {gerado:F.GERADO_EM || '', meses:ms, evolucao};
  }

  /* ---------- carga (fetch no-store) ---------- */
  let EST = {dados:null, erro:false, carregando:null, quando:0};
  function carrega(){
    if(EST.carregando) return EST.carregando;
    const url = (typeof CONFIG!=='undefined' && CONFIG.DATA_BASE || 'data/') + ARQ + '?t=' + Date.now();
    EST.carregando = fetch(url, {cache:'no-store'})
      .then(r => { if(!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(F => { if(!valido(F)) throw new Error('forma'); EST = {dados:F, erro:false, carregando:null, quando:Date.now()}; })
      .catch(() => { EST = {dados:null, erro:true, carregando:null, quando:Date.now()}; });
    return EST.carregando;
  }
  // carrega se ainda não carregou ou se a última carga tem mais de PAYLOAD_POLL_MS (o ritmo do payload)
  const velho = () => !EST.quando || Date.now() - EST.quando > ((typeof CONFIG!=='undefined' && CONFIG.PAYLOAD_POLL_MS) || 9e5);
  const garante = () => EST.carregando || (velho() ? carrega() : Promise.resolve());
  const precisa = () => !EST.carregando && velho();
  const zera = () => { EST = {dados:null, erro:false, carregando:null, quando:0}; };

  /* ---------- desenho ---------- */
  const seloHtml = (x) => {
    const s = x.selo, cons = ddmmhh(x.consultado);
    return `<div class="fchSelo ${s.tipo==='fechado' ? 'fchFechado' : 'fchPrevia'}" id="fchSelo" data-anomes="${escH(x.anomes)}"` +
      ` data-selo="${s.tipo}" data-data="${escH(s.iso)}" data-consultado="${escH(x.consultado)}">` +
      `<b class="fchSeloT">${escH(s.tipo==='fechado' ? TXT.fechado(s.data) : TXT.previa)}</b>` +
      `<span class="fchSeloS">${escH(s.tipo==='fechado' ? TXT.fechadoSub : TXT.previaSub)}</span>` +
      `<span class="fchCons">${escH(x.label)}${x.dias ? ` · ${x.dias} dias úteis` : ''}` +
      `${cons ? ` · consultado em ${escH(cons)}` : ''}</span></div>`;
  };
  const sinal = v => v==null ? '' : r1(v) > 0 ? ' fchPos' : r1(v) < 0 ? ' fchNeg' : '';
  const corPct = v => v==null ? '' : r1(v) >= 100 ? ' fchPos' : ' fchNeg';
  const linhaHtml = (cls, cod, rot, c, extra = '') => `<tr class="${cls}" data-u="${escH(cod)}" data-meta="${c.meta==null ? '' : c.meta}"` +
    ` data-real="${c.real==null ? '' : c.real}"${extra}><th scope="row" class="fchUn">${rot}</th>` +
    `<td class="bosNum fchMeta">${vol(c.meta)}</td><td class="bosNum fchReal">${vol(c.real)}</td>` +
    `<td class="bosNum fchDif${sinal(c.dif)}">${dif(c.dif)}</td><td class="bosNum fchPct${corPct(c.pct)}">${pct(c.pct)}</td></tr>`;
  function tabelaCat(x, c){
    const nomeTot = x.nivel==='gc' ? `${escH(x.totalCod)} <small>total</small>` : x.nivel==='sv' ? `${escH(x.totalCod)} <small>total</small>` : escH(x.totalCod);
    const linhas = c.linhas.map(l => linhaHtml('fchLin' + (l.neutra ? ' fchNeu' : ''), l.cod,
      escH(l.rot) + (l.detalhe ? ` <small>${escH(l.detalhe)}</small>` : ''), l)).join('');
    const notas = c.notas.map(n => `<p class="fchNota" data-tipo="${n.tipo}" data-meta="${n.meta}" data-real="${n.real}">` +
      (n.tipo==='virt' ? `Inclui rotas virtuais (${escH(n.rotas.join(', '))}): Meta ${vol(n.meta)} · Real ${vol(n.real)}`
        : `Inclui clientes de rotas eventuais (EV*): Real ${vol(n.real)}`) + '</p>').join('');
    return `<section class="bosBloco fchCat" data-k="${escH(c.k)}" aria-labelledby="fchT-${escH(x.anomes)}-${c.i}">` +
      `<div class="bosBCab"><div><h4 class="bosBTit" id="fchT-${escH(x.anomes)}-${c.i}">${escH(c.rot)}</h4></div></div>` +
      (c.ausente ? '<p class="bosVazio">categoria fora do arquivo deste mês</p>'
        : `<div class="bosRola"><table class="bosTab fchTab"><thead><tr><th scope="col">${x.nivel==='gc' ? 'Supervisão' : x.nivel==='sv' ? 'Rota' : 'Unidade'}</th>` +
          '<th scope="col" class="bosNum">Meta</th><th scope="col" class="bosNum">Real</th>' +
          '<th scope="col" class="bosNum">Dif</th><th scope="col" class="bosNum">%</th></tr></thead><tbody>' +
          linhaHtml('fchTot', x.totalCod, nomeTot, c.total) + linhas + '</tbody></table></div>' + notas) + '</section>';
  }
  function evolucaoHtml(md){
    const cab = md.meses[md.meses.length - 1] ? md.evolucao[0].meses : [];
    return `<section class="bosBloco fchEvo" id="fchEvo"><div class="bosBCab"><div><h3 class="bosBTit">Evolução dos 3 meses</h3>` +
      `<p class="bosBSub">% do Real sobre a Meta de ${cab.map(m => escH(m.label)).join(', ').replace(/, ([^,]*)$/, ' e $1')}, ` +
      `no total do escopo</p></div></div><div class="fchEvoG">` +
      md.evolucao.map(c => `<div class="fchEvoC" data-k="${escH(c.k)}"><h4 class="fchEvoT">${escH(c.rot)}</h4><ol class="fchEvoL">` +
        c.meses.map(m => `<li class="fchEvoM" data-anomes="${escH(m.anomes)}" data-pct="${m.pct==null ? '' : m.pct}">` +
          `<span class="fchEvoR">${escH(m.label)}</span><b class="fchEvoP${corPct(m.pct)}">${pct(m.pct)}</b></li>`).join('') +
        '</ol></div>').join('') + '</div></section>';
  }
  /* a página: {html, abas (Excel), md}; `ativo` = o ANOMES da aba aberta (padrão: o M-1) */
  function html(md, ativo){
    const x = md.meses.find(m => m.anomes===ativo) || md.meses[0];
    const abas = `<div class="fchAbas" role="tablist" aria-label="Meses fechados">` + md.meses.map((m, j) =>
      `<button type="button" role="tab" class="fchAba${m.anomes===x.anomes ? ' on' : ''}" id="fchAba-${escH(m.anomes)}" ` +
      `data-fm="${escH(m.anomes)}" aria-selected="${m.anomes===x.anomes}" aria-controls="fchPainel" ` +
      `tabindex="${m.anomes===x.anomes ? 0 : -1}" title="M-${j + 1}">${escH(m.label)}<small>M-${j + 1}</small></button>`).join('') + '</div>';
    const corpo = x.vazio ? `<p class="bosAvisoTela" id="fchVazio">${escH(x.vazio)}</p>`
      : x.cats.map(c => tabelaCat(x, c)).join('');
    return evolucaoHtml(md) + abas + `<div class="fchPainel" id="fchPainel" role="tabpanel" aria-labelledby="fchAba-${escH(x.anomes)}"` +
      ` data-anomes="${escH(x.anomes)}" data-nivel="${x.nivel}">${seloHtml(x)}<div class="fchCats">${corpo}</div></div>`;
  }
  /* Excel: uma aba por mês (Mês · Gerência · Supervisão · Rota · Categoria · Meta · Real · Dif · %), números já
     arredondados como a tela, "—" = vazio; e as regras para a aba Metadados (selo, consultado em, notas) */
  function abasExcel(md, e){
    const gcCod = 'GC.' + e.gc, out = [];
    md.meses.forEach(x => {
      const linhas = [];
      const linha = (cat, sv, rota, c) => linhas.push([x.label, gcCod, sv, rota, cat, c.meta==null ? null : r1(c.meta),
        c.real==null ? null : r1(c.real), c.dif==null ? null : r1(c.dif), c.pct==null ? null : r1(c.pct)]);
      if(!x.vazio) x.cats.filter(c => !c.ausente).forEach(c => {
        if(x.nivel==='gc'){ linha(c.rot, '', '', c.total); c.linhas.forEach(l => linha(c.rot, l.cod, l.neutra ? l.detalhe : '', l)); }
        else if(x.nivel==='sv'){ linha(c.rot, x.totalCod, '', c.total); c.linhas.forEach(l => linha(c.rot, x.totalCod, l.cod, l)); }
        else linha(c.rot, '', x.totalCod.replace(/^Rota /, ''), c.total);
      });
      if(!linhas.length) linhas.push([x.label, gcCod, '', '', x.vazio || 'sem dados', null, null, null, null]);
      const regras = [['Selo', x.selo.tipo==='fechado' ? TXT.fechado(x.selo.data) : TXT.previa],
        ['Fechamento oficial do Flash', x.selo.iso || 'em aberto'], ['Consultado em', ddmmhh(x.consultado) || x.consultado || ''],
        ['Total', x.nivel==='gc' ? 'o GC do arquivo (gerência da meta), não a soma das linhas' : 'a soma das linhas'],
        ...x.cats.flatMap(c => c.notas.map(n => [c.rot, n.tipo==='virt'
          ? `Inclui rotas virtuais (${n.rotas.join(', ')}): Meta ${vol(n.meta)} · Real ${vol(n.real)}`
          : `Inclui clientes de rotas eventuais (EV*): Real ${vol(n.real)}`]))];
      out.push({nome:`Fechamento ${x.label.replace(/\//g, '-')}`,
        cab:['Mês', 'Gerência', 'Supervisão', 'Rota', 'Categoria', 'Meta', 'Real', 'Dif', '%'], linhas, regras});
    });
    return out;
  }
  // a aba de aviso quando o arquivo não veio (o "Exportar tudo" não quebra)
  const abaIndisponivel = () => ({nome:'Fechamentos', cab:['Aviso'], linhas:[[TXT.indisponivel]], regras:[]});

  // teclado nas abas dos meses: ← → Home End (o padrão de tablist)
  function teclaAbas(ev, troca){
    const t = ev.target.closest('[role="tab"]'); if(!t) return;
    const ts = [...t.parentNode.querySelectorAll('[role="tab"]')], i = ts.indexOf(t);
    const j = ev.key==='ArrowRight' ? (i + 1) % ts.length : ev.key==='ArrowLeft' ? (i - 1 + ts.length) % ts.length
      : ev.key==='Home' ? 0 : ev.key==='End' ? ts.length - 1 : -1;
    if(j < 0) return;
    ev.preventDefault();
    troca(ts[j].dataset.fm, true);
  }

  return {ARQ, TXT, valido, meses, selo, unidadesMes, monta, html, abasExcel, abaIndisponivel, teclaAbas,
    carrega, garante, precisa, zera, estado:() => ({...EST}), r1, vol, dif, pct};
})();
