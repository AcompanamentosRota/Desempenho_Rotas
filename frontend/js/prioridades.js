/* =====================================================================
   PRIORIDADES DE HOJE (R-BO-13) — a regra ÚNICA, usada pelo Back Office (Resumo) e pela aba Executiva.

   Até 07/12/2026 a conta morava no prioridades() do backoffice_staff.js e lia o estado da faixa do Back Office (S) e o
   `sel`. Saiu para cá, como função PURA: payload + escopo (nível e as gerências/supervisão/rota que dão as rotas),
   sem DOM, sem ONLINE, sem relógio e sem os globais do app.js — a soma é a do NUCLEO.agrega (a mesma conta dos cards;
   os campos "de hoje" do agrega do app.js, revertidoHoje/oportunidadeHoje/semDadoHoje, não são lidos aqui). Nenhum
   número novo e nenhum texto novo nos níveis que o Back Office já tinha (gerência, supervisão, rota): o Back Office
   chama PRIO.monta com o escopo da faixa e mostra exatamente o que mostrava, só que em caixas.

   As cinco, em ordem fixa (a que não tem nada a mostrar some e a numeração segue):
   (1) Venda Zero: o `gap` do escopo (o "reverter N" do Painel de Ritmo), em equipamentos, e as 3 rotas de maior gap
       (empate: menor código); some com 0 e no fechamento (o indicador vem indisponível).
   (2) Clientes sem compra da agenda de hoje (SEM_COMPRA_HOJE, sem virtuais/EV* e sem ocultas, como o agendaDe do
       painel); em dia não útil, os sem compra no mês (semCompra do nó). A Neutraliza vai à parte.
   (3) ICS GC: os itens fora do ritmo (sem a Venda Zero e sem Imperdoáveis) pelos clientes que faltam (Meta − Real),
       com a unidade mais distante (menor Real ÷ Meta).
   (4) Atenção: a unidade com MAIS indicadores abaixo (volume fora da tendência — no fechamento, Real ÷ Meta — e ICS/NN
       fora do ritmo, cada item uma vez); desempate pela menor tendência de Refrigerantes, depois o menor código; fora
       Neutraliza e ocultas; não existe no nível rota.
   (5) Estrutura: rota sem vendedor (fora Neutraliza, virtuais e EV*), supervisão sem supervisor (fora as ocultas) e
       gerência sem GERENTE_NOMES (só com a chave no payload).

   Escopo (`esc`): {nivel, gcs, sv, rota}
     nivel 'dir'  — a Diretoria com "Todas": unidades = as gerências de `gcs` (o ranking é ENTRE GERÊNCIAS, cada uma com
                    o número do card dela; a Neutraliza já está dentro de cada gerência, R-NEU-10, e não vai à parte);
     nivel 'gc'   — uma gerência ou um grupo (gcs = os membros): unidades = as supervisões visíveis (ordem natural,
                    gerência -> número) + a linha "Neutraliza"; rankings de rota (Venda Zero e sem compra);
     nivel 'sv'   — uma supervisão (sv = o código) ou a "Neutraliza" (sv = 'Neutraliza'): unidades = as rotas;
     nivel 'rota' — uma rota: sem unidades (a Atenção não existe).
   Rotas do escopo = as do painel naquele nível: gerência/Diretoria = todas (com Neutraliza, virtuais e EV*);
   supervisão = as normais dela; "Neutraliza" = as Neutraliza das gerências; rota = ela.

   Cada prioridade: {id, n, cat (etiqueta), tit, sub, tela (a do Back Office), botao, ...}; `cat` é a etiqueta da caixa
   (VENDA ZERO / CLIENTES / COBERTURAS / ATENÇÃO / ESTRUTURA). PRIO.caixas() desenha as caixas (HTML em texto, sem DOM).
   ===================================================================== */
const PRIO = (()=>{
  // quantas rotas/itens/unidades cada prioridade cita
  const TOP = 3;
  // etiqueta de cada caixa (o texto, não só a cor)
  const CAT = Object.freeze({vz:'VENDA ZERO', semcompra:'CLIENTES', ics:'COBERTURAS', atencao:'ATENÇÃO', estrutura:'ESTRUTURA'});
  const SV_NEUTRA = 'Neutraliza';

  /* ---------- formatos (os do Back Office) ---------- */
  const n0 = v => (v || 0).toLocaleString('pt-BR');
  const fmtN = n => (n || 0).toLocaleString('pt-BR', {maximumFractionDigits:1});
  const r1 = v => Math.round(v * 10) / 10;
  const lista = (xs, fmt = x => x) => xs.length <= 1 ? xs.map(fmt).join('')
    : xs.slice(0, -1).map(fmt).join(', ') + ' e ' + fmt(xs[xs.length - 1]);
  const ESC = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
  const esc = v => String(v==null ? '' : v).replace(/[&<>"']/g, ch => ESC[ch]);
  const titulo = s => NUCLEO.titulo(s);
  const ordemNatural = NUCLEO.ordemNatural;

  /* ---------- leitura do payload (só predicados e caminhos; nenhuma conta) ---------- */
  function base(P){
    const idx = {};
    Object.keys(P.DATA || {}).forEach(g => Object.keys(P.DATA[g]).forEach(s =>
      Object.keys(P.DATA[g][s]).forEach(r => { idx[r] = [g, s]; })));
    const neu = new Set(P.NEUTRALIZA_ROTAS || []);
    const virt = r => NUCLEO.ehVirtual(P, r);
    const gcDoSv = sv => String(sv || '').split('.')[1] || '';
    const semOcultas = sv => (P.GC_SEM_OCULTAS || ['AT']).includes(gcDoSv(sv));
    const excl = P.OCULTAS || (typeof CONFIG!=='undefined' && CONFIG.SV_EXCLUIDOS) || [];
    const oculta = sv => !semOcultas(sv) && excl.includes(sv);
    const nodo = r => { const i = idx[r]; return i ? P.DATA[i[0]][i[1]][r] : undefined; };
    const svDe = r => (idx[r] || [])[1];
    const comDados = gcs => gcs.filter(g => P.DATA && P.DATA[g]);
    const rotasDe = (gcs, sv) => comDados(gcs).flatMap(g => sv ? Object.keys(P.DATA[g][sv] || {})
      : Object.keys(P.DATA[g]).flatMap(s => Object.keys(P.DATA[g][s])));
    const normal = r => !neu.has(r) && !virt(r);
    const svsVisiveis = g => Object.keys((P.DATA || {})[g] || {}).filter(s => rotasDe([g], s).some(normal));
    // agrega das rotas (NUCLEO, sem os campos de hoje), com memória dentro de um monta()
    const memo = new Map();
    const A = rotas => { const ch = rotas.join('|');
      if(!memo.has(ch)) memo.set(ch, NUCLEO.agrega(P, rotas, nodo)); return memo.get(ch); };
    return {idx, neu, virt, oculta, nodo, svDe, comDados, rotasDe, normal, svsVisiveis, A};
  }
  const rotuloInd = (P, k) => rotuloFront(k, (P.LABELS || {})[k] || (((P.VOLUME_EXTRA || {})[k]) || {}).label);
  const comMeta = b => !!b && !b.unavailable && b.meta > 0;
  const semNome = s => !String(s || '').trim() || /SEM VENDEDOR/i.test(String(s));
  const primeiro = s => { const n = String(s || '').trim();
    return !n || /SEM VENDEDOR/i.test(n) ? 'Sem vendedor' : titulo(n.split(/\s+/)[0]); };

  /* ---------- escopo: rotas, unidades e os textos do nível ---------- */
  function escopo(P, B, esc){
    const gcs = B.comDados(esc.gcs || []);
    const nivel = esc.nivel;
    if(nivel==='dir'){
      const us = gcs.map((g, i) => ({cod:'GC.' + g, rot:'GC.' + g, nome:(P.GC_NOMES || {})[g] || '', rotas:B.rotasDe([g], ''),
        gc:g, pos:i}));
      return {nivel, gcs, rotas:B.rotasDe(gcs, ''), rot:'na BAND', us};
    }
    if(nivel==='rota') return {nivel, gcs, rotas:[esc.rota], rot:'na rota', neutra:B.neu.has(esc.rota), us:[]};
    if(nivel==='sv'){
      const neutra = esc.sv===SV_NEUTRA;
      const rotas = neutra ? B.rotasDe(gcs, '').filter(r => B.neu.has(r)) : B.rotasDe(gcs, esc.sv).filter(B.normal);
      const us = rotas.filter(r => !B.virt(r)).sort(ordemNatural).map(r => { const c = (B.nodo(r) || {}).consultor;
        return {cod:r, rot:'Rota ' + r, nome:primeiro(c), semNome:semNome(c), rotas:[r], neutra:B.neu.has(r), fora:B.neu.has(r)}; });
      return {nivel, gcs, sv:esc.sv, rotas, rot:neutra ? 'na Neutraliza' : 'na supervisão', neutra, us};
    }
    // gerência ou grupo: as supervisões visíveis (ordem natural, gerência -> número) + a linha "Neutraliza"
    const us = gcs.flatMap(g => B.svsVisiveis(g).sort(ordemNatural)).map(sv => { const nm = (P.NOME_SUPERVISOR || {})[sv];
      return {cod:sv, rot:sv, nome:primeiro(nm), semNome:semNome(nm), rotas:B.rotasDe(gcs, sv).filter(B.normal), fora:B.oculta(sv)}; });
    const n = B.rotasDe(gcs, '').filter(r => B.neu.has(r));
    if(n.length) us.push({cod:SV_NEUTRA, rot:SV_NEUTRA, nome:n.slice().sort(ordemNatural).join(', '), rotas:n, neutra:true, fora:true});
    return {nivel:'gc', gcs, rotas:B.rotasDe(gcs, ''), rot:'na GC', us};
  }

  /* ---------- as cinco ---------- */
  function monta(P, esc){
    if(!P || !P.DATA || !esc) return [];
    const B = base(P), e = escopo(P, B, esc), us = e.us, out = [], A = B.A;
    const dir = e.nivel==='dir';
    // quem entra nos rankings: na Diretoria, as gerências (o número do card de cada uma); nos outros níveis, as rotas sem
    // virtuais, sem Neutraliza e sem as das supervisões ocultas
    const rotasRank = e.rotas.filter(r => !B.virt(r) && !B.neu.has(r) && !B.oculta(B.svDe(r)));
    const ranking = dir ? us.map(u => ({r:u.rot, pos:u.pos, rotas:u.rotas}))
      : rotasRank.map(r => ({r, rotas:[r]}));
    const ordem = (p, q) => q.n - p.n || (dir ? p.pos - q.pos : ordemNatural(p.r, q.r));
    const quem = (n, um, varios) => n===1 ? um : varios;
    const vzDe = rotas => { const b = A(rotas).ind.VENDAZERO; return P.FECHAMENTO || !b || b.unavailable ? null : b; };

    // 1. Venda Zero: o gap do escopo, em equipamentos; as 3 rotas (na Diretoria, gerências) de maior gap
    const vz = vzDe(e.rotas);
    if(vz && vz.gap > 0){
      const rs = ranking.map(x => ({...x, b:A(x.rotas).ind.VENDAZERO})).filter(x => x.b && !x.b.unavailable && x.b.gap > 0)
        .map(x => ({r:x.r, pos:x.pos, n:x.b.gap})).sort(ordem).slice(0, TOP);
      const tit = e.nivel==='rota' || !rs.length ? `Venda Zero: ${n0(vz.gap)} equipamentos a reverter`
        : `Venda Zero: ${dir ? quem(rs.length, 'gerência', 'gerências') : quem(rs.length, 'rota', 'rotas')} ` +
          `${lista(rs, x => `${x.r} (${n0(x.n)})`)} ${quem(rs.length, 'lidera', 'lideram')}`;
      out.push({id:'vz', tit, sub:`${n0(vz.gap)} equipamentos a reverter ${e.rot} · meta ${n0(vz.meta)}`,
        tela:'vz', botao:'Abrir Venda Zero'});
    }
    // 2. Clientes sem compra: os da agenda de hoje (SEM_COMPRA_HOJE); em dia não útil, os sem compra no mês
    const sdu = !P.FECHAMENTO && P.DIA_HOJE===P.DIA_ONTEM;
    const SCH = P.SEM_COMPRA_HOJE || {};
    // agenda (como o agendaDe do painel): só rotas com SEM_COMPRA_HOJE, sem virtuais e sem ocultas
    const agSem = rotas => rotas.reduce((s, r) => { const x = SCH[r];
      return x==null || B.virt(r) || B.oculta(B.svDe(r)) ? s : s + x.length; }, 0);
    const porRota = r => sdu ? ((B.nodo(r) || {}).semCompra || 0) : ((SCH[r] || []).length);
    const N = sdu ? (A(e.rotas).tot.semCompra || 0) : agSem(e.rotas);
    if(N > 0){
      const valor = x => dir ? (sdu ? (A(x.rotas).tot.semCompra || 0) : agSem(x.rotas)) : porRota(x.r);
      const rs = ranking.map(x => ({r:x.r, pos:x.pos, n:valor(x)})).filter(x => x.n > 0).sort(ordem).slice(0, TOP);
      const neu = dir ? 0 : e.rotas.filter(r => B.neu.has(r)).reduce((s, r) => s + porRota(r), 0);
      const sub = [rs.length && e.nivel!=='rota' ? `Mais na ${lista(rs, x => `${x.r} (${n0(x.n)})`)}` : '',
        neu > 0 && !e.neutra ? `a Neutraliza tem ${n0(neu)}, sem vendedor` : ''].filter(Boolean).join(' · ');
      out.push({id:'semcompra', tit:sdu ? `${n0(N)} clientes sem compra no mês`
        : `Visitar os ${n0(N)} clientes sem compra da agenda de hoje`, sub, tela:'semcompra', botao:'Abrir lista',
        sc:sdu ? 'Todos' : 'Hoje'});
    }
    // 3. Maiores oportunidades do ICS GC: itens fora do ritmo, pelos clientes que faltam (Meta - Real)
    const ind = A(e.rotas).ind;
    const icsItens = ((P.GROUPS || {}).ICS_GC || []).filter(k => k!=='VENDAZERO' && k!=='IMPERDOAVEIS');
    const fora = icsItens.map((k, i) => ({k, i, b:ind[k]})).filter(x => comMeta(x.b) && !x.b.onPace)
      .map(x => ({...x, f:x.b.meta - x.b.real})).sort((p, q) => q.f - p.f || p.i - q.i).slice(0, TOP);
    if(fora.length){
      const [p1, ...resto] = fora;
      const rk = us.filter(u => !u.fora);
      const longe = fora.map(x => {
        const c = rk.map(u => ({u, b:A(u.rotas).ind[x.k]})).filter(y => comMeta(y.b))
          .map(y => ({u:y.u, p:y.b.real / y.b.meta})).sort((p, q) => p.p - q.p || ordemNatural(p.u.cod, q.u.cod));
        return c.length ? c[0].u.rot : null;
      }).filter(Boolean);
      const unic = [...new Set(longe)];
      const nos = fora.length===1 ? '' : fora.length===2 ? ' nos dois' : ' nos três';
      const dist = !unic.length ? '' : unic.length===1 && longe.length===fora.length
        ? `${unic[0]} é a mais distante${nos}` : `${lista(unic)} são as mais distantes`;
      const faltam = resto.length ? resto.map((x, j) => `${rotuloInd(P, x.k)}${j===0 ? ' faltam' : ''} ${fmtN(r1(x.f))}`)
        .join(resto.length===2 ? ' e ' : '') : '';
      out.push({id:'ics', tit:`${rotuloInd(P, p1.k)}: faltam ${fmtN(r1(p1.f))} clientes para a meta`,
        sub:[faltam, dist].filter(Boolean).join(' · '), tela:'ics', botao:'Abrir ICS GC', itens:fora.map(x => x.k)});
    }
    // 4. Atenção: a unidade com MAIS indicadores abaixo (volume fora da tendência + coberturas fora do ritmo)
    if(e.nivel!=='rota'){
      const G = P.COV_GRUPO || {};
      const covs = [...new Set([...(G.ICS_GC || []), ...(G.NOVOS_NEG || [])])];
      const cand = us.filter(u => !u.fora).map(u => {
        const ui = A(u.rotas).ind;
        const vol = ((P.GROUPS || {}).VOLUME || []).filter(k => comMeta(ui[k])), cob = covs.filter(k => comMeta(ui[k]));
        const vAbx = vol.filter(k => !ui[k].onPace), cAbx = cob.filter(k => !ui[k].onPace);
        const refri = ui['VOL REFRIGERANTES'];
        const tr = comMeta(refri) ? (P.FECHAMENTO ? refri.real : refri.tendencia) / refri.meta : null;
        return {u, x:vAbx.length + cAbx.length, n:vol.length + cob.length, vAbx, cAbx, tr};
      }).filter(c => c.x > 0);
      cand.sort((p, q) => q.x - p.x || (p.tr==null) - (q.tr==null) || (p.tr==null ? 0 : p.tr - q.tr)
        || ordemNatural(p.u.cod, q.u.cod));
      const c = cand[0];
      if(c){
        const det = [c.vAbx.length ? `Volume: ${c.vAbx.map(k => rotuloInd(P, k)).join(', ')}` : '',
          c.cAbx.length ? `Coberturas: ${c.cAbx.map(k => rotuloInd(P, k)).join(', ')}` : ''].filter(Boolean).join(' · ');
        out.push({id:'atencao', tit:`Atenção: ${c.u.rot} · ${c.u.nome} com ${c.x} de ${c.n} indicadores abaixo do ritmo`,
          sub:det, tela:'tendencia', botao:'Abrir Tendência', unidade:c.u.cod, unidadeRot:c.u.rot, ks:[...c.vAbx, ...c.cAbx]});
      }
    }
    // 5. Estrutura: rota sem vendedor, supervisão sem supervisor, gerência sem gerente
    const est = faltasEstrutura(P, B, e);
    if(est.rotas.length || est.svs.length || est.gerentes.length){
      const partes = [];
      const sub = [];
      if(dir){
        // a Diretoria cita a contagem e as gerências com mais rotas sem vendedor (ranking entre gerências)
        if(est.rotas.length) partes.push(`${n0(est.rotas.length)} ${quem(est.rotas.length, 'rota', 'rotas')} sem vendedor`);
        if(est.svs.length) partes.push(est.svs.length <= TOP ? `${lista(est.svs)} sem supervisor`
          : `${n0(est.svs.length)} supervisões sem supervisor`);
        const rs = us.map(u => ({r:u.rot, pos:u.pos, n:est.rotas.filter(r => (B.idx[r] || [])[0]===u.gc).length}))
          .filter(x => x.n > 0).sort(ordem).slice(0, TOP);
        if(rs.length) sub.push(`Mais na ${lista(rs, x => `${x.r} (${n0(x.n)})`)}`);
      } else {
        if(est.rotas.length) partes.push(`${quem(est.rotas.length, 'Rota', 'Rotas')} ${lista(est.rotas)} sem vendedor`);
        if(est.svs.length) partes.push(`${lista(est.svs)} sem supervisor`);
      }
      est.gerentes.forEach(g => partes.push(`GC.${g} sem gerente`));
      if(est.rotas.length){
        const bs = est.rotas.reduce((s, r) => s + ((B.nodo(r) || {}).baseTotal || 0), 0);
        const sem = est.rotas.reduce((s, r) => s + ((B.nodo(r) || {}).semCompra || 0), 0);
        sub.push(`${n0(bs)} clientes na base · ${n0(sem)} sem compra no mês`);
      }
      out.push({id:'estrutura', tit:partes.join(' · '), sub:sub.join(' · '), tela:'estrutura', botao:'Abrir Estrutura',
        rotas:est.rotas});
    }
    return out.map((p, i) => ({...p, n:i + 1, cat:CAT[p.id]}));
  }
  // rotas sem vendedor (fora Neutraliza, virtuais e EV*), supervisões visíveis sem supervisor (fora as ocultas) e as
  // gerências sem GERENTE_NOMES (só quando o payload traz a chave; na gerência/grupo e na Diretoria)
  function faltasEstrutura(P, B, e){
    const rotas = e.rotas.filter(r => !B.virt(r) && !B.neu.has(r) && semNome((B.nodo(r) || {}).consultor))
      .sort(e.nivel==='dir' ? (a, b) => e.gcs.indexOf(B.idx[a][0]) - e.gcs.indexOf(B.idx[b][0]) || ordemNatural(a, b) : ordemNatural);
    const visiveis = () => e.gcs.flatMap(g => B.svsVisiveis(g).sort(ordemNatural));
    const svs = e.nivel==='rota' ? [] : (e.nivel==='gc' || e.nivel==='dir' ? visiveis() : (e.sv && e.sv!==SV_NEUTRA ? [e.sv] : []))
      .filter(sv => !B.oculta(sv) && semNome((P.NOME_SUPERVISOR || {})[sv]));
    if(e.nivel==='gc') svs.sort(ordemNatural);
    const gerentes = (e.nivel==='gc' || e.nivel==='dir') && P.GERENTE_NOMES
      ? e.gcs.filter(g => !String(P.GERENTE_NOMES[g] || '').trim()) : [];
    return {rotas, svs, gerentes};
  }

  /* ---------- as caixas (HTML em texto; quem chama põe na página e liga o botão) ----------
     botao(p) = o HTML do link "Abrir … →" da caixa (ou '' sem link: a Estrutura na Executiva). */
  function caixas(ps, botao, vazio = 'Nada a priorizar neste escopo.', clsVazio = 'prVazio'){
    if(!ps.length) return `<p class="${clsVazio}">${esc(vazio)}</p>`;
    return `<div class="prCont"><ol class="prCaixas">${ps.map(p => `<li class="prCx" data-prio="${esc(p.id)}" data-n="${p.n}" data-cat="${esc(p.cat)}">` +
      `<span class="prEtq"><span class="prN">${p.n}</span>${esc(p.cat)}</span>` +
      `<b class="prTit">${esc(p.tit)}</b>` + (p.sub ? `<span class="prSub">${esc(p.sub)}</span>` : '') +
      `${botao(p) || ''}</li>`).join('')}</ol></div>`;
  }

  return {monta, caixas, TOP, CAT};
})();
