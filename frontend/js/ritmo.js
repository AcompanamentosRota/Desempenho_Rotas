/* =====================================================================
   PAINEL DE RITMO EM PDF (relatório MATINAL) — botão "Painel de ritmo" na barra do Resumo de vendas.
   SÓ DADOS REAIS: tudo vem do payload.json (Real fechado até o último dia útil + metas). Nada do online.json
   (ONLINE, puxaOnline) nem dos campos do payload que dependem da venda de hoje (REVERTIDO_HOJE, OPORTUNIDADE_HOJE,
   SEM_COMPRA_HOJE, revertidoHoje, oportunidadeHoje, semDadoHoje).
   - montaRitmo(P, escopo): FUNÇÃO PURA (sem DOM, sem globais do app.js) -> modelo das páginas. Os números do nível
     agregado (coluna do GC ou da SV) são os dos cards (NUCLEO.agrega, sem os campos de hoje); as colunas de
     supervisão/rota são as linhas visíveis (sem Neutraliza, virtuais, '-EV' e ocultas; os números delas ficam no
     total do GC).
   - escopoRitmo(): o escopo pelo filtro atual (Diretoria "Todas" = as 16; uma gerência ou grupo; uma supervisão).
     exporta(escopo, alvo) aceita um escopo PRONTO e outro botão: é assim que o Back Office (backoffice.js) pede o PDF
     da MATRIZ ({tipo:'gc', gcs:['G1','G2','G3']}) — as páginas de G1, depois G2, depois G3, cada gerência com o
     montaRitmo dela. Nada aqui consolida gerências e o layout das páginas não muda.
   - itens do relatório (pedido do Fernandes, 22/12/2026): a tela do Back Office tem a barra de blocos do Resumo de
     vendas (Volume, ICS GC, Novos Neg., Todos a Bordo, Prêmia Band; comBlocos/barraBlocos/alterna). Sem `blocos` no
     escopo = Volume + ICS GC. A página é para ser PROJETADA na matinal, numa sala grande: só o % em cada card, letra do
     tamanho que as linhas e as colunas deixam, e no máximo MAX_LINHAS por página (o que passar vai para outra página da
     mesma unidade, sempre com o bloco inteiro); menos blocos = letra maior.
   - desenho (desenhaPagina) e PDF (exporta): página a página, 1280x720, html2canvas (escala 1.5) + jsPDF (JPEG 0.85),
     com as bibliotecas e a entrega (baixar/compartilhar) do Resumo (RS.carregaScript, RS.salvaPdf).
   ===================================================================== */

/* ---------- parte pura ---------- */
// 'AAAA-MM-DD' -> 'dd/mm' (vazio sem a data ou fora do formato): o subtítulo das páginas e as propriedades do PDF
const dataCurta = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}/${m[2]}` : ''; };

function montaRitmo(P, escopo){
  const MAX_LINHAS = 17;     // linhas do corpo por página (Volume 1 + 5, ICS GC 1 + 10): abaixo disso a letra fica pequena para a sala
  const N = NUCLEO, D = P.DATA || {};
  const VOL = ['VOL REFRIGERANTES','VOL CERVEJAS','VOL STILL','VOL AGUA MINERAL','VOL DEST+ART+CND'];
  const COB = ['CCTM 2L PET','KS TT','REFRI SABORES ZERO','POWERADE','KAPO','CERVEJAS','CERVEJAS 600ML RETORNAVEL',
               'EISENBAHN','ARTD KO','VENDAZERO'];
  const NOMES = {'VOL REFRIGERANTES':'Refrigerantes','VOL CERVEJAS':'Cervejas','VOL STILL':'Still',
    'VOL AGUA MINERAL':'Água Mineral','VOL DEST+ART+CND':rotuloFront('VOL DEST+ART+CND'),'CCTM 2L PET':'CCTM 2L Pet','KS TT':'KS TT',
    'REFRI SABORES ZERO':'Refri Sab. Zero','POWERADE':'Powerade','KAPO':'Kapo','CERVEJAS':'Cervejas',
    'CERVEJAS 600ML RETORNAVEL':'Cerv. 600ml Ret.','EISENBAHN':'Eisenbahn','ARTD KO':'Artd KO','VENDAZERO':'Venda Zero'};
  const fmt0 = n => { const r = Math.round(n||0); return (r===0 ? 0 : r).toLocaleString('pt-BR'); };
  const T = P.TOTAL_DIAS_UTEIS;

  // rotas: índice rota -> nó; Neutraliza, virtuais (com as '-EV') e normais; supervisões ocultas (na AT nenhuma)
  const idx = {};
  for(const gc in D) for(const sv in D[gc]) for(const r in D[gc][sv]) idx[r] = D[gc][sv][r];
  const nodo = r => idx[r];
  const ehNeutra = r => (P.NEUTRALIZA_ROTAS || []).includes(r);
  const ehNormal = r => !ehNeutra(r) && !N.ehVirtual(P, r);
  const gcDoSv = sv => String(sv||'').split('.')[1] || '';
  const ehOculta = sv => !(P.GC_SEM_OCULTAS || ['AT']).includes(gcDoSv(sv)) &&
    (P.OCULTAS ? P.OCULTAS.includes(sv) : (CONFIG.SV_EXCLUIDOS || []).includes(sv));
  const rotasGc = gc => Object.keys(D[gc] || {}).flatMap(s => Object.keys(D[gc][s]));
  const rotasSv = (gc, sv) => Object.keys((D[gc] || {})[sv] || {}).filter(ehNormal).sort(N.ordemNatural);
  // supervisões com coluna/página: alguma rota normal, fora as ocultas; em ordem crescente do código
  const svsGc = gc => Object.keys(D[gc] || {}).filter(s => rotasSv(gc, s).length && !ehOculta(s)).sort(N.ordemNatural);
  // nome curto do supervisor ou do consultor: o primeiro nome capitalizado; "ROTA SEM VENDEDOR" (qualquer caixa) ou
  // vazio = "Sem vendedor"
  const primeiroNome = s => { const n = String(s||'').trim();
    return !n || /SEM\s+VENDEDOR/i.test(n) ? 'Sem vendedor' : N.titulo(n.split(/\s+/)[0]); };
  const nomeSv = sv => primeiroNome((P.NOME_SUPERVISOR || {})[sv]);
  const nomeGc = gc => (P.GC_NOMES || {})[gc] || '';

  // cabeçalho: até quando vai o Real, os dias úteis corridos (a barra) e o ritmo esperado
  const dia = dataCurta(P.DATA_ONTEM);
  const cab = {ate: dia ? `Real até ontem: ${dia}` : `Real até o dia útil ${P.DIA_ONTEM}`,
    corridos: P.DIA_ONTEM, total: T, ritmo: P.PACE_ONTEM_PCT};

  /* células: só o % (pedido do Fernandes, 22/12/2026: sem meta do dia, "faltam" nem "Meta batida!"). Volume pela
     tendência (verde >= 100); cobertura pelo ritmo de ontem (onPace) ou com Real >= Meta; Venda Zero = o pendente do mês
     (gap), sem %: a linha diz "Venda Zero a reverter" */
  const cel = (ok, valor) => ({ok, seta: ok ? '▲' : '▼', valor});
  function celVol(b){
    if(!b || b.unavailable || !b.meta || b.pctTendencia==null) return null;
    return cel(!!b.onPace, b.pctTendencia + '%');
  }
  function celCob(k, b){
    if(!b || b.unavailable) return null;
    if(k==='VENDAZERO') return cel(b.gap === 0, fmt0(b.gap));
    if(!b.meta || b.pct==null) return null;
    return cel(b.real >= b.meta || !!b.onPace, b.pct + '%');
  }
  /* itens da Prêmia Band (escopo.premia = a lista da aba, [{key, fonte, chave, rot, cv}]): 'ind' = indicador do painel; os
     outros = a chave CADERNO_ITENS do payload, somada pelo mesmo NUCLEO.agrega dos cards (a conta do bPb do app.js) */
  const PB = escopo.premia || [], CI = P.CADERNO_ITENS || {};
  const TAB = {itv:['IND_VOL', 'v'], itc:['IND_COB', 'c'], itf:['IND_FAT', 'f']};
  const pbItens = PB.filter(it => TAB[it.fonte]);
  function nodoPb(r){
    const ind = {};
    pbItens.forEach(it => {
      const [tab, campo] = TAB[it.fonte], i = (CI[tab] || []).indexOf(it.chave);
      const x = i < 0 ? null : (((CI.ROTAS || {})[r] || {})[campo] || [])[i];
      if(x) ind[it.key] = {meta:x[0], real:x[1], tendencia:x[4]};
    });
    return {indicators: ind};
  }
  const P_PB = Object.assign({}, {GROUPS:{VOLUME: pbItens.filter(it => it.fonte==='itv').map(it => it.key),
    ICS_GC: pbItens.filter(it => it.fonte!=='itv').map(it => it.key), NOVOS_NEG: []}, VOLUME_EXTRA: {}},
    {PACE_ONTEM_PCT:P.PACE_ONTEM_PCT, DIA_HOJE:P.DIA_HOJE, TOTAL_DIAS_UTEIS:T, FECHAMENTO:P.FECHAMENTO});

  // blocos do relatório, na ordem da barra: rótulo da linha de contagem e os itens
  const G = P.GROUPS || {}, daAba = ks => (ks || []).map(k => ({key:k, rot:NOMES[k] || rotuloFront(k, (P.LABELS || {})[k]), cv:k==='VENDAZERO' ? 'a reverter' : ''}));
  const BLOCOS = [{k:'vol', rot:'Volume · na tendência', itens:daAba(VOL)}, {k:'ics', rot:'ICS GC · no ritmo', itens:daAba(COB)},
    {k:'nn', rot:'Novos Neg. · no ritmo', itens:daAba(G.NOVOS_NEG)}, {k:'tab', rot:'Todos a Bordo · no ritmo', itens:daAba(G.INCENTIVO)},
    {k:'pb', rot:'Prêmia Band · no ritmo', itens:PB}].filter(b => (escopo.blocos || ['vol', 'ics']).includes(b.k));
  const conta = cels => ({ok: cels.filter(c => c && c.ok).length, n: cels.filter(Boolean).length});

  /* a gerência tem item de cobertura do ICS GC (os COB) no segmento dela, pela planilha de segmentação (KO, 09/12/2026;
     a mesma regra dos cards do ICS GC no painel: o segmento da GERÊNCIA): a AT (SEGMENTADA) não tem. Sem a planilha ou sem
     segmento, tem (como antes). A planilha é constante de dados (caderno_planilha.js), não DOM nem online. */
  const PL = typeof CAD_PLANILHA !== 'undefined' && CAD_PLANILHA && CAD_PLANILHA.escopos ? CAD_PLANILHA : null;
  const icsDoGc = gc => { const s = PL && PL.escopos[gc];
    return !s || (PL.itens || []).some(l => l.programa==='ICS GC' && l.tipo==='COBERTURA' && l.segmento===s &&
      l.fonte==='ind' && COB.includes(l.chave)); };

  // páginas da unidade: colunas[0] = o nível (total), as demais = supervisões (página do GC) ou rotas (página da SV)
  function paginasDe(nivel, gc, sv){
    const cols = nivel==='gc'
      ? [{codigo:'GC.'+gc, nome:nomeGc(gc), rotas:rotasGc(gc), foco:true},
         ...svsGc(gc).map(s => ({codigo:s, nome:nomeSv(s), rotas:rotasSv(gc, s), chave:s}))]
      : [{codigo:sv, nome:nomeSv(sv), rotas:rotasSv(gc, sv), foco:true},
         ...rotasSv(gc, sv).map(r => ({codigo:'Rota '+r, nome:primeiroNome((nodo(r)||{}).consultor), rotas:[r], chave:r}))];
    const comCob = new Map();     // coluna -> tem item de cobertura com meta (fora do objeto da página: nada novo nela)
    cols.forEach(c => {
      const ind = c.ind = N.agrega(P, c.rotas, nodo).ind;
      const pb = pbItens.length ? N.agrega(P_PB, c.rotas, nodoPb).ind : {};
      c.cel = (b, it) => b.k==='vol' ? celVol(ind[it.key]) : it.fonte==='itv' ? celVol(pb[it.key])
        : TAB[it.fonte] ? celCob(it.key, pb[it.key]) : celCob(it.key, ind[it.key]);
      comCob.set(c, COB.some(k => k!=='VENDAZERO' && ind[k] && !ind[k].unavailable && ind[k].meta > 0));
      c.vol = VOL.map(k => celVol(ind[k]));
      c.cob = COB.map(k => celCob(k, ind[k]));
      c.contaVol = conta(c.vol); c.contaCob = conta(c.cob);
    });
    // quem puxa a média pra baixo: a coluna (fora o total) com a MENOR PROPORÇÃO de coberturas no ritmo (x ÷ n do "x / n";
    // pedido do Fernandes, 22/12/2026: até então era o menor x, e uma rota com 2/2 era apontada); empate: a com MAIS itens
    // fora do ritmo (n - x); persistindo, o menor código. Sem linha se não há coluna com cobertura ou se todas estão com
    // x = n (ninguém fora do ritmo).
    // Regra geral (KO, 09/12/2026): coluna sem NENHUM item de cobertura com meta (> 0; a Venda Zero não conta) fica fora,
    // como no "puxa a média" do painel; e a página de uma gerência cujo segmento não tem cobertura no ICS GC da planilha
    // (a AT, segmentada) não aponta ninguém (icsDoGc).
    const fora = c => c.contaCob.n - c.contaCob.ok;
    const cand = (icsDoGc(gc) ? cols.slice(1) : []).filter(c => c.contaCob.n && comCob.get(c))
      .sort((a, b) => a.contaCob.ok * b.contaCob.n - b.contaCob.ok * a.contaCob.n || fora(b) - fora(a) || N.ordemNatural(a.chave, b.chave));
    const pior = cand.some(c => fora(c) > 0) ? cand[0] : null;
    const rotPior = c => nivel==='gc' ? c.codigo + (c.nome ? ' · ' + c.nome : '') : c.codigo;
    // linhas de cada bloco (item sem dado em nenhuma coluna não aparece, como no Resumo de vendas) e a contagem por coluna
    const blocos = BLOCOS.map(b => {
      const linhas = b.itens.map(it => ({key:it.key, nome:it.rot, cv:it.cv || '', cels:cols.map(c => c.cel(b, it))}))
        .filter(l => l.cels.some(Boolean));
      return {k:b.k, rot:b.rot, linhas, conta:cols.map((c, i) => conta(linhas.map(l => l.cels[i])))};
    }).filter(b => b.linhas.length);
    cols.forEach(c => { delete c.ind; delete c.cel; });
    const partes = [];
    blocos.forEach(b => {
      const n = 1 + b.linhas.length, u = partes[partes.length - 1];
      if(u && u.n + n <= MAX_LINHAS){ u.blocos.push(b); u.n += n; } else partes.push({n, blocos:[b]});
    });
    // com o ICS GC fora do relatório, o "Puxando a média" (sempre pelo ICS GC) diz de onde vem a contagem
    const doIcs = BLOCOS.some(b => b.k==='ics') ? '' : ' do ICS GC';
    const pg = {nivel, gc, sv: sv || '',
      titulo: [`GC.${gc}`, nivel==='gc' ? 'Gerência' : sv, P.MES_LABEL].filter(Boolean).join(' · '),
      cab, puxa: pior ? `Puxando a média para baixo: ${rotPior(pior)} — ${pior.contaCob.ok}/${pior.contaCob.n} no ritmo${doIcs}` : '',
      colunas: cols};
    return partes.map((p, i) => ({...pg, blocos:p.blocos, linhas:p.n, parte:i + 1, partes:partes.length}));
  }

  // escopo: {tipo:'band'} = as gerências com dados na ordem de GC_ATIVAS; {tipo:'gc', gcs} = essas gerências (GC + SVs
  // de cada uma); {tipo:'sv', gcs:[gc], sv} = só a página da supervisão; blocos/premia = os itens (padrão Volume + ICS GC)
  const gcs = (escopo.tipo==='band' ? (P.GC_ATIVAS || Object.keys(D)) : (escopo.gcs || [])).filter(g => D[g]);
  const paginas = [];
  if(escopo.tipo==='sv'){
    const gc = gcs.find(g => svsGc(g).includes(escopo.sv));
    if(gc) paginas.push(...paginasDe('sv', gc, escopo.sv));
  } else {
    gcs.forEach(g => { paginas.push(...paginasDe('gc', g)); svsGc(g).forEach(s => paginas.push(...paginasDe('sv', g, s))); });
  }
  return {nome: escopo.nome || '', paginas};
}

/* ---------- desenho, escopo pelo filtro e PDF (navegador) ---------- */
const RT = (()=>{
  const LARG = 1280, ALT = 720, ESCALA = 1.5, QUALIDADE = 0.85;
  const TXT = {botao:'Painel de ritmo', fechamento:'Indisponível durante o fechamento',
    semConexao:'Sem conexão para gerar o PDF', erro:'Não foi possível gerar o PDF'};

  /* escopo pelo filtro: Diretoria "Todas" = BAND; Diretoria com uma gerência, perfil Gerência ou grupo = a gerência
     (no Total do grupo, as duas; com uma delas no seletor, só ela); supervisão no filtro (ou perfil Supervisão) = só
     ela ("Neutraliza" não tem página: vale a gerência). Perfil Rota: null (sem botão). */
  function escopoRitmo(){
    if(ACESSO && ACESSO.perfil==='rota') return null;
    if(sel.modo==='dir') return sel.dgc ? {tipo:'gc', gcs:[sel.dgc], nome:sel.dgc} : {tipo:'band', nome:'BAND'};
    if(sel.sv && sel.sv!==SV_NEUTRA) return {tipo:'sv', gcs:membrosGc(sel.gc), sv:sel.sv, nome:sel.sv};
    return {tipo:'gc', gcs:membrosGc(sel.gc).filter(g=>DATA[g]), nome:sel.gc};
  }

  /* ---------- itens do relatório: a barra de blocos (a mesma do Resumo de vendas, classes .rv*) ---------- */
  const BLOCOS = [['vol', 'Volume'], ['ics', 'ICS GC'], ['nn', 'Novos Neg.'], ['tab', 'Todos a Bordo'], ['pb', 'Prêmia Band']];
  const bl = {vol:true, ics:true, nn:false, tab:false, pb:false};
  const temBloco = k => k==='tab' ? incentivoAtivo() : k==='pb' ? premiaAtivo() && !!P.CADERNO_ITENS : true;
  const ligados = () => BLOCOS.map(b => b[0]).filter(k => bl[k] && temBloco(k));
  const CV = {itv:'V', itc:'C', itf:'R$'};
  // o escopo com os blocos ligados (e os itens da Prêmia Band, a lista da planilha como no Resumo de vendas)
  const comBlocos = e => e && {...e, blocos:ligados(), premia: !ligados().includes('pb') ? [] :
    itensProg('PREMIA BAND').map(d => ({key:d.key, fonte:d.fonte, chave:d.chave, cv:CV[d.fonte] || (ehVolume(d.chave) ? 'V' : 'C'),
      rot:d.chave==='B2B' ? 'B2B' : rotItemSeg(d)}))};
  const barraBlocos = () => `<div class="rvBarra" id="rtBarra" role="group" aria-label="Itens do relatório"><div class="rvGrp"><span class="rvRot">Blocos</span>` +
    BLOCOS.filter(b => temBloco(b[0])).map(([k, rot]) =>
      `<button type="button" class="rvB rvChk" data-rt-bl="${k}" aria-pressed="${bl[k]}">${rot}</button>`).join('') + '</div></div>';
  // liga ou desliga um bloco; false = era o único ligado (fica)
  function alterna(k){
    if(bl[k] && ligados().length===1) return false;
    bl[k] = !bl[k]; return true;
  }

  const ALT_CORPO = 550, LARG_UTIL = 1224, C0 = 212, VAO = 3;     // px: corpo da tabela, largura útil, 1ª coluna, vão
  function celula(c){
    if(!c) return '<td class="rt-vazio"><span class="rt-v">—</span></td>';
    return `<td class="${c.ok ? 'rt-ok' : 'rt-no'}"><span class="rt-v" data-fit=""><span class="rt-seta">${c.seta}</span>${esc(c.valor)}</span></td>`;
  }
  const contagem = ct => `<td><span class="rt-c" data-fit="">${ct.n ? `${ct.ok} / ${ct.n}` : '—'}</span></td>`;
  // barra dos dias úteis corridos: um traço por dia do mês, cheio até o último dia fechado
  const barraDias = c => `<div class="rt-dias" role="img" aria-label="${c.corridos} de ${c.total} dias úteis corridos">` +
    Array.from({length:c.total || 0}, (_, i) => `<i${i < c.corridos ? ' class="on"' : ''}></i>`).join('') + '</div>';
  /* uma página (1280x720). Esquerda: a marca, a unidade com o mês e quem puxa a média; direita: Real até ontem, a
     barra dos dias corridos e o ritmo esperado. É o desenho do cabeçalho do Resumo de vendas (.rvCab:
     marca, título, apoio e etiquetas à direita). Corpo: a altura da linha sai do nº de linhas e a letra, da altura da linha e da
     largura da coluna (a mesma em toda a página) */
  function desenhaPagina(pg){
    const cols = pg.colunas, c = pg.cab;
    const h = Math.min(56, Math.floor((ALT_CORPO - VAO) / pg.linhas) - VAO);
    const w = (LARG_UTIL - C0) / cols.length - VAO - 8;
    // supervisão: o % um pouco menor que na gerência (pedido do Fernandes, 22/12/2026), do tamanho do nome do item
    const fs = pg.nivel === 'sv' ? Math.min(h * .58, w / 5, 24) : Math.min(h * .72, w / 4.1, 32), fn = Math.min(h * .6, 22), fc = Math.min(w / 5.2, 20);
    const cab = cols.map(x => `<th class="${x.foco ? 'rt-foco' : ''}"><span class="rt-cod" data-fit="">${esc(x.codigo)}</span>` +
      `<span class="rt-nm" data-fit="">${esc(x.nome || '')}</span></th>`).join('');
    const bloco = b => `<tr class="rt-tot" data-b="${b.k}"><td class="rt-nome"><span data-fit="">${esc(b.rot)}</span></td>${b.conta.map(contagem).join('')}</tr>` +
      b.linhas.map(l => `<tr data-k="${esc(l.key)}"><td class="rt-nome"><span data-fit="">${esc(l.nome)}${l.cv ? `<small>${l.cv}</small>` : ''}</span></td>` +
        `${l.cels.map(celula).join('')}</tr>`).join('');
    return `<div class="rt-pag" data-colunas="${cols.length}" data-parte="${pg.parte}/${pg.partes}" style="--rt-h:${h}px;--rt-fs:${fs.toFixed(1)}px;--rt-fn:${fn.toFixed(1)}px;--rt-fc:${fc.toFixed(1)}px">
      <div class="rt-cab">
        <div class="rt-esq"><div class="rt-marca">COMERCIAL BANDEIRANTES · PAINEL DE RITMO</div>
          <h2 data-fit="">${esc(pg.titulo)}</h2>
          <div class="rt-puxa" data-fit="">${esc(pg.puxa)}</div></div>
        <div class="rt-dir"><span class="rt-tag rt-ate">${esc(c.ate)}</span>
          <div class="rt-corr">${barraDias(c)}<span>Dias corridos: ${c.corridos} de ${c.total}</span></div>
          <span class="rt-tag rt-rit">Ritmo esperado ${esc(c.ritmo)}%</span></div>
      </div>
      <table class="rt-tab"><colgroup><col class="rt-c0">${cols.map(() => '<col>').join('')}</colgroup>
        <thead><tr><th class="rt-nome"></th>${cab}</tr></thead>
        <tbody>${pg.blocos.map(bloco).join('')}</tbody>
      </table></div>`;
  }

  // AAAAMMDD de hoje em Brasília (só como reserva do diaArq)
  const hojeArq = () => { const a = agoraSP(); return `${a.ano}${String(a.mes).padStart(2,'0')}${String(a.dia).padStart(2,'0')}`; };
  // AAAAMMDD que DATA o PDF: o dia do PAYLOAD (DATA_ONTEM, o último dia útil fechado, até onde vão os dados reais da
  // página), nunca o relógio — o painel aberto antes da 1ª rodada do dia ainda está com o payload de ontem e o arquivo
  // precisa dizer isso. Sem a chave (payload antigo), null ou fora do formato: a data de hoje, como era antes.
  const diaArq = () => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(P && P.DATA_ONTEM || ''); return m ? m[1]+m[2]+m[3] : hojeArq(); };
  const espera = () => new Promise(r => setTimeout(r, 0));
  let ocupado = false;
  const btn = () => document.getElementById('btnRitmo');
  /* `alvo` = outro botão que chama a MESMA exportação (o "Painel de ritmo" do Back Office, backoffice.js):
     {el, rotulo, aviso}. Sem ele, tudo segue no #btnRitmo / #rtAviso da barra do Resumo, como antes. */
  const botaoDe = alvo => alvo ? alvo.el : btn();
  const avisoDe = alvo => document.getElementById(alvo ? alvo.aviso : 'rtAviso');
  const repoe = alvo => { if(!alvo) return estado();
    if(alvo.el){ alvo.el.disabled = false; alvo.el.removeAttribute('aria-busy'); alvo.el.textContent = alvo.rotulo; } };
  // mensagem curta no próprio botão por 5 s (o texto inteiro também na região viva #rtAviso, para leitores de tela)
  function avisa(curta, longa, alvo){
    const el = avisoDe(alvo); if(el) el.textContent = longa || curta;
    const b = botaoDe(alvo); if(!b) return;
    b.textContent = curta; clearTimeout(avisa.t);
    avisa.t = setTimeout(()=>{ if(!ocupado) repoe(alvo); }, 5000);
  }

  // botão: oculto no perfil Rota (a barra inteira some no render); desabilitado no fechamento do mês
  function estado(){
    const b = btn(); if(!b || ocupado || !P) return;
    const fech = !!P.FECHAMENTO;
    b.disabled = fech;
    b.textContent = TXT.botao;
    b.title = fech ? TXT.fechamento : 'Exportar o Painel de Ritmo em PDF (só dados reais)';
    b.setAttribute('aria-label', fech ? `${TXT.botao} — ${TXT.fechamento}` : TXT.botao);
  }

  /* escopoForcado = escopo pronto (o Back Office passa o da MATRIZ, {tipo:'gc', gcs:['G1','G2','G3']}: as páginas de
     G1, depois G2, depois G3, cada gerência com a página dela e as das supervisões, sem consolidar nada); sem ele, o
     escopo vem do filtro do painel, como sempre. `alvo` = o botão que chamou (ver botaoDe). */
  async function exporta(escopoForcado, alvo){
    if(ocupado || !P || P.FECHAMENTO) return;
    const escopo = escopoForcado || escopoRitmo(); if(!escopo) return;
    const modelo = montaRitmo(P, escopo), n = modelo.paginas.length;
    if(!n){ avisa('Nada para exportar neste filtro', '', alvo); return; }
    if(escopo.tipo==='band' && !confirm(`Exportar ${n} páginas?`)) return;
    ocupado = true;
    const b = botaoDe(alvo); b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = 'Preparando…';
    let palco = null, msg = '', longa = '';
    try{
      try{
        await Promise.all([RS.carregaScript(CONFIG.CDN.html2canvas, 'html2canvas'), RS.carregaScript(CONFIG.CDN.jspdf, 'jspdf')]);
      }catch(err){ msg = TXT.semConexao; return; }
      if(document.fonts) await document.fonts.ready;      // a captura usa a Inter
      palco = document.createElement('div'); palco.className = 'rt-palco'; palco.setAttribute('aria-hidden', 'true');
      document.body.appendChild(palco);
      const pdf = new window.jspdf.jsPDF({orientation:'landscape', unit:'px', format:[LARG, ALT], hotfixes:['px_scaling'], compress:true});
      for(let i = 0; i < n; i++){
        b.textContent = `Gerando ${i+1}/${n}`;
        palco.innerHTML = desenhaPagina(modelo.paginas[i]);
        encaixa(palco);
        let canvas = await html2canvas(palco.firstElementChild, {scale:ESCALA, backgroundColor:'#ffffff', useCORS:true,
          width:LARG, height:ALT, windowWidth:LARG, windowHeight:ALT, logging:false});
        if(i > 0) pdf.addPage([LARG, ALT], 'landscape');
        pdf.addImage(canvas.toDataURL('image/jpeg', QUALIDADE), 'JPEG', 0, 0, LARG, ALT);
        canvas.width = canvas.height = 0; canvas = null;    // libera a memória do canvas (celular)
        await espera();                                      // cede ao navegador: a interface não trava
      }
      palco.remove(); palco = null;
      // título do PDF (aba do leitor): o dia útil do payload e, com DATA_ONTEM, até quando vão os dados reais
      const curta = dataCurta(P.DATA_ONTEM);
      pdf.setProperties({title:'Painel de Ritmo · ' + modelo.nome + ' · dia útil ' + P.DIA_ONTEM + '/' + P.TOTAL_DIAS_UTEIS +
        (curta ? ' · dados até ' + curta : ''), author:'Comercial Bandeirantes'});
      const nomeArq = `Painel_Ritmo_${modelo.nome.replace(/[^\w.+-]+/g,'_')}_${diaArq()}.pdf`;
      const r = await RS.salvaPdf(pdf.output('blob'), nomeArq);
      if(r==='salvo'){ msg = 'PDF salvo'; longa = 'PDF salvo: ' + nomeArq; }
    }catch(err){ msg = TXT.erro; }
    finally{
      if(palco) palco.remove();
      ocupado = false; b.removeAttribute('aria-busy');
      repoe(alvo);
      if(msg) avisa(msg, longa, alvo);
    }
  }

  function liga(){
    const b = btn(); if(!b) return;
    b.onclick = () => exporta();
    estado();
  }
  return {liga, estado, escopoRitmo, desenhaPagina, exporta, diaArq, comBlocos, barraBlocos, alterna};
})();
