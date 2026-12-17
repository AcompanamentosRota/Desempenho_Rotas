/* =====================================================================
   RESUMO DE VENDAS NAS ANÁLISES (KO, 16/12/2026; mockup aprovado pelo Fernandes em 15/12/2026)
   Tela para o supervisor mandar ao vendedor no meio e no fim do dia: o andamento de hoje da rota. Mora no item
   "Análises" da Diretoria, da Gerência e da Supervisão (app.js, ANA.tela 'resvendas') e na seção "Análises" do menu do
   Back Office (backoffice_staff.js, tela 'resvendas'). O Resumo de vendas de antes (resumo.js, a barra .rsBox no fim
   das abas) sai das abas com CONFIG.RESUMO_NA_EXECUTIVA = false; o link ?resumo= continua.
   NENHUM NÚMERO NOVO: cada célula sai de metricas(k, rotas) (painel) ou de metricasPb(it, rotas) (itens da chave
   CADERNO_ITENS da Prêmia Band) — as MESMAS da linha da cascata e da caixa Online do card:
     Meta = b.meta · Real = b.real · Meta dia = md (volume: b.metaDia; cobertura: NUCLEO.metaDiaCobertura, o "faltam X
     hoje"; R$: mdFatPb) · Online = onl (online de hoje; "—" sem online.json) · Dif = Online − Meta dia (valores crus,
     arredondado só no fim, R-QLD-15). Cor do Online: a da caixaOnline/meioLinha (verde com Online >= Meta dia ou meta
     batida; vermelho abaixo; neutro sem meta do dia, no fechamento e, no volume, em dia não útil).
   Três visões (decisão do Fernandes): "Por <nível>" = uma pessoa por coluna (M.dia · Online · Dif), com o total do macro
   na 1ª; "Rota" = Meta | Real | Meta dia | Online | Dif de uma rota do macro; "Consolidado" = o mesmo para o macro inteiro.
   Blocos como o Resumo de hoje (liga e desliga): Volume, ICS GC, Novos Neg., Todos a Bordo (só com a aba; cada item nas
   rotas do rotasInc, a regra do card) e Prêmia Band (só com a aba; itens da planilha, cada um nas rotas que o têm).
   Colunas (as do Resumo de antes, RS.colunas): Diretoria = total BAND + as gerências com dados (faixas de 8); gerência =
   total + supervisões visíveis (sem Neutraliza nem virtuais; o total soma tudo); grupo (IT+MO) = total + as duas;
   supervisão = total + as rotas normais dela.
   A folha cabe na tela do PC sem rolagem (encolhe por transform, nunca corta) e vira PDF do jeito que está na tela.
   ===================================================================== */
const RV = (()=>{
  const FAIXA = 8;                     // colunas de gerência por faixa na Diretoria (as 16 = duas faixas)
  const BLOCOS = [
    {k:'vol', rot:'Volume'}, {k:'ics', rot:'ICS GC'}, {k:'nn', rot:'Novos Neg.', tit:'Novos Negócios'},
    {k:'tab', rot:'Todos a Bordo', tit:'Todos a Bordo 3.0'}, {k:'pb', rot:'Prêmia Band'}];
  const NIVEL = {dir:'gerência', gc:'supervisão', sv:'rota', grupo:'gerência'};
  const TODAS = '*';                   // "Todas as rotas" no seletor da visão Rota: uma folha por rota (tela e PDF)
  const MAX_SEM_PERGUNTA = 12;         // acima disso o PDF de todas as rotas pergunta antes (como o Caderno)
  const st = {modo:'pessoa', rota:'', bl:{vol:true, ics:true, nn:false, tab:false, pb:false}};
  let ocupado = false, _ro = null;

  /* ---------- colunas do escopo ---------- */
  const consultorDe = r => { const c = String((nodo('', r) || {}).consultor || '').trim();
    if(!c || /SEM VENDEDOR/i.test(c)) return c ? 'sem vendedor' : ''; return titulo(c.split(/\s+/)[0]); };
  function colunas(e){
    if(e.nivel==='dir'){
      const gcs = gcsComDados();
      return {cod:'BAND', nome:'Todas as gerências', nivel:'dir',
        cols:[{cod:'BAND', nome:'Total', rotas:gcs.flatMap(g=>rotasDe(g,''))},
              ...gcs.map(g=>({cod:'GC.'+g, nome:nomesGc()[g] || '', rotas:rotasDe(g,'')}))]};
    }
    if(e.nivel==='sv'){
      const rs = rotasNormais(e.gc, e.sv).slice().sort(ordemNatural);
      return {cod:e.sv, nome:nomeSv(e.sv), nivel:'sv',
        cols:[{cod:e.sv, nome:'Total', rotas:rs}, ...rs.map(r=>({cod:r, nome:consultorDe(r), rotas:[r]}))]};
    }
    const cod = membrosGc(e.gc).map(g=>'GC.'+g).join(' + ');
    if(ehGrupo(e.gc)){
      const gs = membrosGc(e.gc).filter(g=>DATA[g]);
      return {cod, nome:gs.map(g=>nomesGc()[g] || '').filter(Boolean).join(' + '), nivel:'grupo',
        cols:[{cod, nome:'Total', rotas:rotasDe(e.gc,'')}, ...gs.map(g=>({cod:'GC.'+g, nome:nomesGc()[g] || '', rotas:rotasDe(g,'')}))]};
    }
    return {cod, nome:nomesGc()[e.gc] || '', nivel:'gc',
      cols:[{cod, nome:'Total', rotas:rotasDe(e.gc,'')},
            ...svsVisiveis(e.gc).slice().sort(ordemNatural).map(s=>({cod:s, nome:nomeSv(s), rotas:rotasNormais(e.gc, s)}))]};
  }
  // rotas que a visão "Rota" oferece: as do macro que aparecem no painel (Neutraliza sim; virtuais e EV* não)
  const rotasDoMacro = C => C.cols[0].rotas.filter(r=>!ehVirtual(r)).slice().sort(ordemNatural);

  /* ---------- itens de cada bloco: [{key, rot, t:'v'|'c'|'r', m(rotas) -> {meta, real, md, onl, bat} | null}] ---------- */
  const ativo = k => st.bl[k] && (k!=='tab' || incentivoAtivo()) && (k!=='pb' || (premiaAtivo() && !!P.CADERNO_ITENS));
  const blocosAtivos = () => BLOCOS.filter(b=>ativo(b.k));
  // volume em dia não útil: sem meta do dia (a meta vem 0; a caixa Online diz "sem meta do dia", neutra): "—"
  const semMdVol = t => t==='v' && semDiaUtil();
  const deM = (m, t, bat) => m ? {meta:m.b.meta, real:m.b.real, md:semMdVol(t) ? null : m.md, onl:ONLINE ? m.onl : null,
    bat:!semMdVol(t) && bat} : null;
  function itemPainel(k, filtro){
    const t = ehVolume(k) ? 'v' : 'c';
    return {key:k, rot:rotuloInd(k), t, m:rotas => {
      const rs = filtro ? filtro(rotas) : rotas;
      const m = rs.length ? metricas(k, rs) : null;
      return m && deM(m, t, t==='v' ? metaBatida(m.md) : m.md!=null && coberturaBatida(m.b));
    }};
  }
  function itemPb(it){
    if(it.fonte==='ind') return {...itemPainel(it.chave, rotas=>rotas.filter(r=>temItemPb(it, r))), key:it.key, rot:it.rot || rotuloInd(it.chave)};
    const t = it.fonte==='itv' ? 'v' : it.fonte==='itc' ? 'c' : 'r';
    return {key:it.key, rot:it.chave==='B2B' ? 'B2B' : (it.rot || it.chave), t, m:rotas => {
      const rs = rotasPb(it, rotas), m = rs.length ? metricasPb(it, rs) : null;
      if(!m) return null;
      const bat = t==='v' ? metaBatida(m.md) : m.md!=null && coberturaBatida(m.b);
      return {meta:m.b.meta, real:m.b.real, md:semMdVol(t) ? null : m.md, onl:ONLINE ? m.onl : null, bat:!semMdVol(t) && bat};
    }};
  }
  function itensDe(k){
    if(k==='vol') return GROUPS.VOLUME.map(x=>itemPainel(x));
    if(k==='ics') return GROUPS.ICS_GC.filter(x=>x!=='VENDAZERO' && x!=='IMPERDOAVEIS').map(x=>itemPainel(x));
    if(k==='nn') return (GROUPS.NOVOS_NEG || []).map(x=>itemPainel(x));
    if(k==='tab') return itensInc().map(x=>itemPainel(x, rotas=>rotasInc(x, rotas)));
    return itensProg('PREMIA BAND').map(d=>itemPb({...d, rot:rotItemSeg(d)}));
  }

  /* ---------- números e células ---------- */
  const abrev = v => { const a = Math.abs(v);
    if(a >= 1e6) return (v/1e6).toLocaleString('pt-BR', {maximumFractionDigits:1}) + ' mi';
    if(a >= 1e3) return (v/1e3).toLocaleString('pt-BR', {maximumFractionDigits:1}) + ' mil';
    return fmt0(v); };
  // R$ sem o símbolo nas colunas (pedido do Fernandes): a marca "R$" fica só ao lado do nome do item
  const fv = (v, t) => v==null ? '—' : t==='r' ? abrev(v) : t==='v' ? fmt0(v) : fmtN(v);
  function fd(v, t){
    if(v==null) return '—';
    const r = t==='c' ? Math.round(v*10)/10 : Math.round(v);
    if(!r) return '0';
    return (r > 0 ? '+' : '−') + fv(Math.abs(r), t);
  }
  // meta do dia batida (volume: meta do dia <= 0; cobertura: Real >= Meta do mês; R$: Real >= Meta): a célula diz
  // "batida", como a caixa Online ("Meta batida!"), e a Dif fica "—" (a meta do dia negativa não é um alvo)
  const dif = x => x && !x.bat && x.md!=null && x.onl!=null ? x.onl - x.md : null;
  const mdTxt = (x, t) => x.bat ? '<span class="rvBat">batida</span>' : fv(x.md, t);
  // cor do Online (a regra da caixa Online): ok / no / nd
  function cor(x, t){
    if(!x || x.md==null || P.FECHAMENTO) return 'nd';
    if(t==='v' && semDiaUtil()) return 'nd';
    if(x.bat) return 'ok';
    if(x.onl==null) return 'nd';
    return x.onl >= x.md ? 'ok' : 'no';
  }
  const CV = {v:'V', c:'C', r:'R$'}, CV_T = {v:'volume', c:'cobertura', r:'faturamento em R$'};
  const nomeItem = it => `${esc(it.rot)}<span class="rvCv" title="${CV_T[it.t]}">${CV[it.t]}</span>`;
  const difCls = d => d==null ? 'nd' : (Math.round(d*10)/10 < 0 ? 'neg' : 'pos');
  const ds = x => x ? ` data-meta="${x.meta}" data-real="${x.real}" data-md="${x.md==null ? '' : x.md}" data-onl="${x.onl==null ? '' : x.onl}"` : '';

  /* ---------- cabeçalho e rodapé da folha ---------- */
  function cab(tit, sub){
    const fech = !!P.FECHAMENTO, h = horaAgenda();
    const tag = fech ? `<span class="rvTag rvTagOff">Fechamento ${esc(P.MES_LABEL)}</span>`
      : ONLINE ? `<span class="rvTag rvTagOn">Online até ${esc(h)}</span>` : `<span class="rvTag rvTagNd">Sem online de hoje</span>`;
    return `<div class="rvCab"><div><div class="rvMarca">COMERCIAL BANDEIRANTES · RESUMO DE VENDAS</div>`+
      `<h3 class="rvTit">${esc(tit)}</h3><div class="rvSub">${esc(sub)} · ${esc(P.MES_LABEL)} · dia útil ${P.DIA_HOJE} de ${P.TOTAL_DIAS_UTEIS}</div></div>`+
      `<div class="rvTags">${tag}<span class="rvTag rvTagRit">Ritmo esperado ${P.PACE_ONTEM_PCT}%</span></div></div>`;
  }
  const rod = t => `<div class="rvRod"><span>${t}</span><span>Volume em caixas · cobertura em clientes · faturamento em R$ (V / C / R$ ao lado do item)</span></div>`;

  /* ---------- visão "Por <nível>": uma pessoa por coluna ---------- */
  function vPessoa(C){
    const tot = C.cols[0], resto = C.cols.slice(1), faixas = [];
    if(C.nivel==='dir' && resto.length > FAIXA) for(let i=0; i<resto.length; i+=FAIXA) faixas.push(resto.slice(i, i+FAIXA));
    else faixas.push(resto);
    faixas[0] = [tot, ...faixas[0]];
    const bls = blocosAtivos().map(b=>({b, its:itensDe(b.k)}));
    const tabs = faixas.map((us, fi)=>{
      const foco = i => fi===0 && i===0;
      const head = `<thead><tr><th class="rvNm" rowspan="2">Indicador</th>${us.map((u, i)=>
        `<th class="rvPes${foco(i) ? ' rvFoco' : ''}" colspan="3" data-u="${esc(u.cod)}">${esc(u.cod)}<small>${esc(u.nome || '')}</small></th>`).join('')}</tr>`+
        `<tr class="rvSubCab">${us.map((u, i)=>['M.dia', 'Online', 'Dif'].map(t=>`<th${foco(i) ? ' class="rvFoco"' : ''}>${t}</th>`).join('')).join('')}</tr></thead>`;
      const corpo = bls.map(({b, its})=>{
        const xs = its.map(it=>({it, v:us.map(u=>it.m(u.rotas))})).filter(l=>l.v[0] || fi>0 ? l.v.some(Boolean) : false);
        if(!xs.length) return '';
        const cont = us.map(()=>[0, 0]);
        const linhas = xs.map(({it, v})=>`<tr data-k="${esc(it.key)}"><td class="rvNm">${nomeItem(it)}</td>${v.map((x, j)=>{
          const c = cor(x, it.t), d = dif(x), z = foco(j) ? ' rvC0' : '';
          if(c!=='nd'){ cont[j][1]++; if(c==='ok') cont[j][0]++; }
          if(!x) return `<td class="rvMd${z}">—</td><td class="rvOn${z}"></td><td class="rvDf${z}"></td>`;
          return `<td class="rvMd${z}" data-u="${esc(us[j].cod)}"${ds(x)}>${mdTxt(x, it.t)}</td>`+
            `<td class="rvOn${z}"><span class="rvOnl ${c}">${fv(x.onl, it.t)}</span></td>`+
            `<td class="rvDf ${difCls(d)}${z}">${fd(d, it.t)}</td>`; }).join('')}</tr>`).join('');
        const conta = `<tr class="rvTot"><td class="rvNm">Bateram a meta do dia</td>${cont.map(([o, n], j)=>
          `<td colspan="3" class="${foco(j) ? 'rvC0' : ''}" data-x="${o}" data-n="${n}">${n ? `${o}/${n}` : '—'}</td>`).join('')}</tr>`;
        return `<tbody data-b="${b.k}"><tr class="rvBt"><td colspan="${1 + us.length*3}">${esc(b.tit || b.rot)}</td></tr>${linhas}${conta}</tbody>`;
      }).join('');
      return `<table class="rvTab rvTabP">${head}${corpo}</table>`;
    }).join('');
    const tit = C.nivel==='dir' ? 'Diretoria · por gerência' : `${C.cod} · por ${NIVEL[C.nivel]}`;
    return cab(tit, C.nome || C.cod) + tabs +
      rod('M.dia = meta de hoje (na cobertura, os clientes que faltam hoje para o ritmo) · Online verde quando bate a meta do dia · Dif = Online − M.dia');
  }

  /* ---------- visões "Rota" e "Consolidado": Meta | Real | Meta dia | Online | Dif ---------- */
  /* cartões da visão Rota e do Consolidado (pedido do Fernandes, 16/12/2026): nenhum número novo.
     Agenda de hoje = clientes da agenda (CLIENTES_HOJE, a lista da gaveta "Visitas de hoje") e, deles, os com pedido
     online hoje (QUALQUER do online.json, o critério do "Pediu online" + "Comprou + online hoje" da tela da rota);
     Coberturas no ritmo = ritmoGrupo do ICS GC + Novos Negócios (o KPI da Executiva e a faixa da tela da rota; verde
     com x × 2 >= n); Venda Zero hoje = revertidos hoje x clientes VDZ na agenda de hoje (os números do bloco Venda Zero
     = os clientes do VENDAZERO_CLIENTES com visita hoje e, deles, os revertidos (pedido online hoje), contados por
     cliente; fora no fechamento, sem a Venda Zero e só com Neutraliza);
     Sem compra hoje (pedido do Fernandes, 17/12/2026) = os clientes da agenda de hoje sem compra no mês
     (SEM_COMPRA_HOJE, a lista da gaveta "Sem compra hoje" e o "sem" da Agenda da Executiva) e, deles, os revertidos =
     com pedido online hoje (QUALQUER, o "pediu" da agendaDe); rota sem SEM_COMPRA_HOJE fica fora; fora no fechamento.
     NÃO é a Venda Zero: aquela é cliente com geladeira sem giro, com ou sem compra no mês;
     Itens com a meta do dia = como antes. */
  function kpis(rotas){
    const a = agrega(rotas), ind = a.ind;
    let ag = 0, ped = 0;
    rotas.forEach(r=>{ const l = CLIENTES_HOJE[r] || [], on = new Set(onlineIds(r));
      ag += l.length; ped += l.filter(c=>on.has(c[0])).length; });
    const temOn = !!ONLINE;
    const ics = ritmoGrupo(ind, 'ICS_GC'), nn = ritmoGrupo(ind, 'NOVOS_NEG'), cx = ics.x + nn.x, cn = ics.n + nn.n;
    const vz = ind.VENDAZERO, temVz = !P.FECHAMENTO && vz && !vz.unavailable && !rotas.every(ehNeutraliza);
    // clientes (PVs distintos; a lista tem uma linha por cliente x tipo) do VENDAZERO_CLIENTES com visita hoje e, deles,
    // os revertidos (pedido online hoje, o campo "revertido" da lista: o mesmo da gaveta e da tela da rota)
    let vAg = null, vRev = null;
    if(temVz){ const dia = new Set(), rev = new Set();
      rotas.forEach(r=>(VENDAZERO_CLIENTES[r] || []).forEach(e=>{ if(e.hoje!==1) return; const id = r + '|' + e.pv;
        dia.add(id); if(e.revertido) rev.add(id); }));
      vAg = dia.size; vRev = rev.size; }
    let sc = null, scRev = null;
    if(!P.FECHAMENTO) rotas.forEach(r=>{ const l = (P.SEM_COMPRA_HOJE || {})[r]; if(l==null) return;
      const on = new Set(onlineIds(r)); sc = (sc || 0) + l.length; scRev = (scRev || 0) + l.filter(pv=>on.has(pv)).length; });
    let x = 0, n = 0;
    blocosAtivos().filter(b=>b.k!=='vol').forEach(b=>itensDe(b.k).forEach(it=>{ const v = it.m(rotas), c = cor(v, it.t);
      if(c!=='nd'){ n++; if(c==='ok') x++; } }));
    const xs = (a, b) => `${fmt0(a)} <small>/ ${fmt0(b)}</small>`;
    return `<div class="rvKpis">`+
      `<div class="rvK" id="rvKAg" data-ag="${ag}" data-ped="${temOn ? ped : ''}"><div class="l">Agenda de hoje</div>`+
        `<div class="n">${ag ? (temOn ? xs(ped, ag) : `— <small>/ ${fmt0(ag)}</small>`) : '—'}</div>`+
        `<div class="x">${!ag ? 'sem visitas agendadas hoje' : temOn ? `com pedido de ${fmt0(ag)} visitas agendadas` : 'visitas agendadas · sem online de hoje'}</div></div>`+
      `<div class="rvK ${cn ? (cx*2 >= cn ? 'ok' : 'no') : ''}" id="rvKCob" data-x="${cx}" data-n="${cn}"><div class="l">Coberturas no ritmo</div>`+
        `<div class="n">${cn ? xs(cx, cn) : '—'}</div><div class="x">${cn ? 'ICS GC e Novos Negócios' : 'sem cobertura com meta'}</div></div>`+
      `<div class="rvK" id="rvKVz" data-ag="${vAg==null ? '' : vAg}" data-rev="${vRev==null ? '' : vRev}"><div class="l">Venda Zero hoje</div>`+
        `<div class="n">${vAg==null || !vAg ? '—' : xs(vRev, vAg)}</div>`+
        `<div class="x">${vAg==null ? (P.FECHAMENTO ? 'indisponível no fechamento' : 'sem Venda Zero') : vAg ? `revertidos de ${fmt0(vAg)} clientes VDZ do dia` : 'nenhum cliente VDZ na agenda de hoje'}</div></div>`+
      `<div class="rvK" id="rvKSc" data-sem="${sc==null ? '' : sc}" data-rev="${sc==null || !temOn ? '' : scRev}"><div class="l">Sem compra hoje</div>`+
        `<div class="n">${!sc ? '—' : temOn ? xs(scRev, sc) : `— <small>/ ${fmt0(sc)}</small>`}</div>`+
        `<div class="x">${sc==null ? (P.FECHAMENTO ? 'indisponível no fechamento' : 'sem dado de compras') : !sc ? 'todos da agenda já compraram no mês' : temOn ? `revertidos de ${fmt0(sc)} da agenda sem compra no mês` : 'da agenda sem compra no mês · sem online de hoje'}</div></div>`+
      `<div class="rvK" data-x="${x}" data-n="${n}"><div class="l">Itens com a meta do dia</div><div class="n">${n ? `${x} / ${n}` : '—'}</div>`+
        `<div class="x">${n ? 'coberturas e itens dos blocos ligados' : 'ligue um bloco de itens'}</div></div></div>`;
  }
  function tabelas(rotas){
    const bls = blocosAtivos().map(b=>{
      const xs = itensDe(b.k).map(it=>({it, x:it.m(rotas)})).filter(l=>l.x);
      if(!xs.length) return '';
      return `<div class="rvBloco" data-b="${b.k}"><h4>${esc(b.tit || b.rot)}</h4><table class="rvTab rvTabR"><thead><tr><th class="rvNm">Indicador</th>`+
        `<th>Meta</th><th>Real</th><th>Meta dia</th><th>Online</th><th>Dif</th></tr></thead><tbody>${xs.map(({it, x})=>{
          const c = cor(x, it.t), d = dif(x);
          return `<tr data-k="${esc(it.key)}"${ds(x)}><td class="rvNm">${nomeItem(it)}</td><td>${fv(x.meta, it.t)}</td><td>${fv(x.real, it.t)}</td>`+
            `<td>${mdTxt(x, it.t)}</td><td><span class="rvOnl ${c}">${fv(x.onl, it.t)}</span></td><td class="rvDf ${difCls(d)}">${fd(d, it.t)}</td></tr>`;
        }).join('')}</tbody></table></div>`;
    }).filter(Boolean);
    return `<div class="rvBlocos${bls.length > 1 ? ' rvDuas' : ''}">${bls.join('')}</div>`;
  }
  function vRota(C, r){
    const sv = ehNeutraliza(r) ? SV_NEUTRA : rotaSv('', r), nome = consultorDe(r);
    return cab(`Rota ${r}${nome ? ' · ' + nome : ''}`, [C.nivel==='dir' ? '' : C.cod, sv].filter((x, i, l)=>x && l.indexOf(x)===i).join(' · ')) + kpis([r]) + tabelas([r]) +
      rod('Meta e Real do mês até ontem · Meta dia e Online de hoje · Dif = Online − Meta dia');
  }
  function vCons(C){
    return cab(`Consolidado ${C.cod}`, C.nome || C.cod) + kpis(C.cols[0].rotas) + tabelas(C.cols[0].rotas) +
      rod('Soma de todas as rotas do escopo, como os cards do painel · Dif = Online − Meta dia');
  }

  /* ---------- a página: barra + palco com a folha ---------- */
  function barra(C, rotas){
    const pes = C.nivel==='dir' ? 'Por gerência' : `Por ${NIVEL[C.nivel]}`;
    const modo = (k, t) => `<button type="button" class="rvB" data-rv-modo="${k}" aria-pressed="${st.modo===k}">${esc(t)}</button>`;
    const bl = BLOCOS.filter(b=>b.k!=='tab' || incentivoAtivo()).filter(b=>b.k!=='pb' || (premiaAtivo() && !!P.CADERNO_ITENS))
      .map(b=>`<button type="button" class="rvB rvChk" data-rv-bl="${b.k}" aria-pressed="${!!st.bl[b.k]}">${esc(b.rot)}</button>`).join('');
    return `<div class="rvBarra" role="group" aria-label="Resumo de vendas">`+
      `<div class="rvGrp" role="group" aria-label="Visão">${modo('pessoa', pes)}${modo('rota', 'Rota')}${modo('cons', 'Consolidado ' + C.cod)}</div>`+
      `<label class="rvRota"${st.modo==='rota' ? '' : ' hidden'}><span class="sr-only">Rota</span><select id="rvRota">`+
      (rotas.length > 1 ? `<option value="${TODAS}"${st.rota===TODAS ? ' selected' : ''}>Todas as rotas (${rotas.length})</option>` : '')+
      `${rotas.map(r=>
        `<option value="${esc(r)}"${r===st.rota ? ' selected' : ''}>${esc(r)}${consultorDe(r) ? ' · ' + esc(consultorDe(r)) : ''}</option>`).join('')}</select></label>`+
      `<span class="rvDiv" aria-hidden="true"></span><div class="rvGrp" role="group" aria-label="Blocos"><span class="rvRot">Blocos</span>${bl}</div>`+
      `<button type="button" class="rvPdf" id="rvPdf">Exportar PDF</button>`+
      `<span id="rvAviso" class="sr-only" role="status" aria-live="polite"></span></div>`;
  }
  // a folha encolhe para caber no palco (largura e, no PC, a altura que sobra na janela); nunca corta nem rola
  // com "Todas as rotas" as folhas vêm uma embaixo da outra (.rvSlot), todas na mesma escala, só pela largura
  function encaixa(raiz){
    const pc = raiz.querySelector('.rvPalco');
    if(!pc) return;
    const multi = pc.classList.contains('rvPalcoN');
    const slots = multi ? [...pc.querySelectorAll('.rvSlot')] : [pc];
    const fs = slots.map(s=>s.querySelector('.rvFolha')).filter(Boolean);
    if(!fs.length) return;
    fs.forEach(f=>{ f.style.transform = ''; });
    const w = Math.max(...fs.map(f=>f.offsetWidth)), pc0 = pc.getBoundingClientRect();
    let k = Math.min(1, pc.clientWidth / w);
    if(!multi && innerWidth >= 1000){
      const altDisp = Math.max(320, innerHeight - Math.max(0, pc0.top) - 12);
      k = Math.min(k, altDisp / fs[0].offsetHeight);
    }
    fs.forEach((f, i)=>{ const h = f.offsetHeight;
      f.style.transform = `scale(${k})`;
      slots[i].style.height = Math.ceil(h*k) + 'px';
      f.dataset.escala = k.toFixed(3); });
  }
  function monta(raiz, e){
    if(!raiz || !P) return;
    const C = colunas(e), rotas = rotasDoMacro(C);
    if(!rotas.includes(st.rota) && !(st.rota===TODAS && rotas.length > 1)) st.rota = rotas[0] || '';
    if(st.modo==='rota' && !st.rota) st.modo = 'pessoa';
    if(!blocosAtivos().length) st.bl.vol = true;
    const foco = document.activeElement && raiz.contains(document.activeElement) ? document.activeElement : null;
    const fk = foco ? (foco.id || foco.dataset.rvModo && 'm' + foco.dataset.rvModo || foco.dataset.rvBl && 'b' + foco.dataset.rvBl) : '';
    const fl = (html, i, r) => `<div class="rvFolha rvF-${st.modo}"${i ? '' : ' id="rvFolha"'} data-modo="${st.modo}" data-escopo="${esc(C.cod)}"`+
      `${r ? ` data-rota="${esc(r)}"` : ''}>${html}</div>`;
    raiz.innerHTML = barra(C, rotas) + (st.modo==='rota' && st.rota===TODAS
      ? `<div class="rvPalco rvPalcoN" data-n="${rotas.length}">${rotas.map((r, i)=>`<div class="rvSlot">${fl(vRota(C, r), i, r)}</div>`).join('')}</div>`
      : `<div class="rvPalco">${fl(st.modo==='rota' ? vRota(C, st.rota) : st.modo==='cons' ? vCons(C) : vPessoa(C), 0, st.modo==='rota' ? st.rota : '')}</div>`);
    raiz.dataset.rv = '1';
    raiz.onclick = ev => {
      const m = ev.target.closest('[data-rv-modo]'), b = ev.target.closest('[data-rv-bl]');
      if(m){ st.modo = m.dataset.rvModo; return monta(raiz, e); }
      if(b){ const k = b.dataset.rvBl;
        if(st.bl[k] && blocosAtivos().length===1){ aviso('Deixe pelo menos um bloco ligado.'); return; }
        st.bl[k] = !st.bl[k]; return monta(raiz, e); }
      if(ev.target.closest('#rvPdf')) return exporta(C);
    };
    raiz.onchange = ev => { if(ev.target.id==='rvRota'){ st.rota = ev.target.value; monta(raiz, e); } };
    if(fk){ const n = fk[0]==='m' && !raiz.querySelector('#'+fk) ? raiz.querySelector(`[data-rv-modo="${fk.slice(1)}"]`)
      : fk[0]==='b' && !raiz.querySelector('#'+fk) ? raiz.querySelector(`[data-rv-bl="${fk.slice(1)}"]`) : raiz.querySelector('#'+fk);
      if(n) n.focus({preventScroll:true}); }
    encaixa(raiz);
    if(_ro) _ro.disconnect();
    if(typeof ResizeObserver!=='undefined'){ _ro = new ResizeObserver(()=>encaixa(raiz)); _ro.observe(raiz); }
    if(!monta._rs){ monta._rs = true; addEventListener('resize', ()=>{ document.querySelectorAll('[data-rv="1"]').forEach(encaixa); }); }
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(()=>encaixa(raiz));
  }
  const aviso = t => { const el = document.getElementById('rvAviso'); if(el) el.textContent = t; };

  /* ---------- PDF: a folha como está na tela (tamanho natural), uma página do tamanho dela ---------- */
  function nomeArq(C){
    const u = ONLINE && ONLINE.updatedAt ? String(ONLINE.updatedAt) : '';
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(u);
    const quando = m ? `${m[1]}${m[2]}${m[3]}_${m[4]}${m[5]}` : RT.diaArq();
    const esc0 = (st.modo==='rota' ? (st.rota===TODAS ? C.cod + '_rotas' : st.rota) : C.cod).replace(/\s+/g, '').replace(/[^\w.+-]+/g, '_');
    return `Resumo_Vendas_${esc0}_${quando}.pdf`;
  }
  async function exporta(C){
    const b = document.getElementById('rvPdf'), fs = [...document.querySelectorAll('.rvPalco .rvFolha')];
    if(ocupado || !b || !fs.length) return;
    // "Todas as rotas": uma página por rota; acima de MAX_SEM_PERGUNTA pergunta antes de carregar as bibliotecas
    if(fs.length > MAX_SEM_PERGUNTA && !confirm(`Exportar ${fs.length} páginas?`)) return;
    ocupado = true; b.setAttribute('aria-busy', 'true'); b.disabled = true; b.textContent = 'Gerando…';
    let palco = null, msg = '';
    try{
      try{ await Promise.all([RS.carregaScript(CONFIG.CDN.html2canvas, 'html2canvas'), RS.carregaScript(CONFIG.CDN.jspdf, 'jspdf')]); }
      catch(err){ msg = 'Sem conexão para gerar o PDF'; return; }
      if(document.fonts) await document.fonts.ready;
      palco = document.createElement('div'); palco.className = 'rvPalcoPdf'; palco.setAttribute('aria-hidden', 'true');
      document.body.appendChild(palco);
      let pdf = null;
      for(let i = 0; i < fs.length; i++){
        if(fs.length > 1) b.textContent = `Gerando ${i + 1}/${fs.length}`;
        const cl = fs[i].cloneNode(true); cl.removeAttribute('id'); cl.style.transform = '';
        palco.replaceChildren(cl);
        const W = cl.offsetWidth, H = cl.offsetHeight, ori = W >= H ? 'landscape' : 'portrait';
        let canvas = await html2canvas(cl, {scale:1.5, backgroundColor:'#ffffff', useCORS:true, width:W, height:H, windowWidth:W, windowHeight:H, logging:false});
        if(!pdf) pdf = new window.jspdf.jsPDF({orientation:ori, unit:'px', format:[W, H], hotfixes:['px_scaling'], compress:true});
        else pdf.addPage([W, H], ori);
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, W, H);
        canvas.width = canvas.height = 0; canvas = null;
        await new Promise(r=>setTimeout(r, 0));
      }
      const quem = st.modo==='rota' ? (st.rota===TODAS ? `${C.cod} · todas as rotas` : 'Rota ' + st.rota) : C.cod;
      pdf.setProperties({title:`Resumo de vendas · ${quem} · dia útil ${P.DIA_HOJE}/${P.TOTAL_DIAS_UTEIS}` +
        (horaAgenda() ? ` · online até ${horaAgenda()}` : ''), author:'Comercial Bandeirantes'});
      const nome = nomeArq(C), r = await RS.salvaPdf(pdf.output('blob'), nome);
      if(r==='salvo') msg = 'PDF salvo';
    }catch(err){ msg = 'Não foi possível gerar o PDF'; }
    finally{
      if(palco) palco.remove();
      ocupado = false; b.removeAttribute('aria-busy'); b.disabled = false; b.textContent = 'Exportar PDF';
      if(msg){ aviso(msg); b.textContent = msg; setTimeout(()=>{ if(!ocupado && b.isConnected) b.textContent = 'Exportar PDF'; }, 4000); }
    }
  }

  // os testes leem: colunas (as rotas de cada coluna), o estado, os itens e as contas de uma célula
  return {monta, colunas, estado:() => ({...st, bl:{...st.bl}}), zera:() => { st.modo = 'pessoa'; st.rota = ''; },
    itens:k => itensDe(k), nomeArq};
})();
