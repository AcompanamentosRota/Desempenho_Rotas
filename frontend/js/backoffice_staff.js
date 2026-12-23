/* =====================================================================
   BACK OFFICE PARA STAFF (02/12/2026) — menu lateral, faixa de filtros, Resumo com prioridades e telas por item.

   Só front. NENHUM NÚMERO NOVO: cada valor sai das funções do painel (app.js) e do payload — agrega (NUCLEO.agrega),
   realOnline/onlineVol (dentro do pintaMedidores), ritmoGrupo, itensEm100, rotasInc, agendaDe, dimDados, evoDe,
   NUCLEO.mesAnterior, noDia, doRoster, listaClientes, onlineIds, gruposRede, kaDoCliente. Aqui só se escolhe O QUE
   mostrar (quais unidades, em que ordem, que cor) e se escreve o texto.

   Como as funções do painel leem o filtro global `sel` (rotasAtuais, rotasVisiveis, rotasListas, dimDados), cada
   desenho roda dentro de comSel(): o `sel` vira o escopo da faixa (gerência → supervisão → rota, as mesmas rotas que o
   painel usaria naquele nível) e VOLTA ao que era no fim (try/finally). No Back Office o painel está escondido; nada do
   painel é redesenhado aqui.

   Os medidores do Resumo são os da Executiva: o pintaMedidores do app.js desenha no #exGauges (os nós de lá saem antes,
   num fragmento, e voltam intactos, com os eventos), o HTML é copiado para cá e o #exGauges fica byte a byte como
   estava. Nada do app.js mudou.

   Gerência (pedido da Karen, 02/12/2026): a entrada do Back Office pede só a senha e a gerência é escolhida SÓ pelo
   filtro "Gerência" do menu lateral (#bosGcMenu), que vale para todas as páginas. As opções são as do seletor de sempre
   da Tabela: as 16 separadas e as visões agrupadas (MATRIZ e os pares), que só valem na Tabela (R-BO-03); nas outras
   páginas, que são sempre de UMA gerência, um grupo vale como a 1ª gerência dele. O escopo mora no backoffice.js
   (ST.escopo); aqui só se mostra e se pede a troca. A Tabela e o Caderno são as abas de sempre do backoffice.js e do
   caderno.js: o menu só as abre.

   Constantes (faixas do mapa de calor, os 10 p.p. do âmbar e o tamanho das listas das prioridades) no topo, aqui; não
   no config.js.
   ===================================================================== */
const BOS = (()=>{
  /* ---------- constantes ---------- */
  // mapa de calor por rota: % comprou verde >= 90 · âmbar 80-89 · vermelho < 80; sem compra hoje âmbar 5-9 · vermelho
  // >= 10; Venda Zero a reverter âmbar 10-19 · vermelho >= 20
  const FAIXAS_MAPA = Object.freeze({
    comprou: {verde: 90, ambar: 80},
    semHoje: {ambar: 5, vermelho: 10},
    vz: {ambar: 10, vermelho: 20},
  });
  // régua das coberturas pelo ritmo do dia: verde = no ritmo (onPace); âmbar = até 10 p.p. abaixo do ritmo esperado
  // (% >= PACE_ONTEM_PCT - 10); vermelho = mais de 10 p.p. abaixo
  const AMBAR_PP = 10;
  // quantas rotas/itens cada prioridade cita (a constante mora no prioridades.js, a regra única)
  const TOP_PRIORIDADE = typeof PRIO!=='undefined' ? PRIO.TOP : 3;
  const TELA_INICIAL = 'resumo';

  /* Telas do Back Office, na ordem das abas do "Exportar tudo". `nativa` = uma aba de sempre do backoffice.js (o
     Caderno); o id do botão continua boAba-<k> (o #cad aponta para ele no aria-labelledby). `arq` = o nome no arquivo.
     As seções, a ordem e os nomes do menu ficam no MENU, abaixo. A Tabela por categoria saiu do menu (`fora`: nenhum
     item a abre; a aba continua no backoffice.js, sem mudança, e o vai('tabela') a abre só para os testes da R-BO-03). O Painel de ritmo (14/12/2026)
     é uma tela das Matinais (`pdf`: sai em PDF, fora do Excel); o botão dele saiu da faixa das outras telas. */
  const TELAS = [
    {k:'resumo', rot:'Resumo (ICS)', arq:'Resumo'},
    {k:'base', rot:'Base de clientes', arq:'Base'},
    {k:'semcompra', rot:'Análise sem compra', arq:'SemCompra'},
    {k:'tendencia', rot:'Tendência por categoria', arq:'Tendencia'},
    {k:'dim', rot:'Cliente · canal · marca · KA', arq:'ClienteCanalKA', obra:true},
    {k:'evolucao', rot:'Evolução mês e ano', arq:'Evolucao', obra:true},
    // Fechamentos dos 3 meses anteriores (Etapa B, 08/12/2026): o fechamentos.json, à parte do payload (fechamentos.js)
    {k:'fechamentos', rot:'Fechamentos', arq:'Fechamentos'},
    {k:'ics', rot:'ICS GC', arq:'ICSGC'},
    {k:'nn', rot:'Novos Negócios', arq:'NovosNegocios'},
    {k:'tab', rot:'Todos a Bordo 3.0', arq:'TodosABordo'},
    {k:'vz', rot:'Venda Zero', arq:'VendaZero'},
    {k:'estrutura', rot:'Estrutura comercial', arq:'Estrutura'},
    {k:'tabela', rot:'Tabela por categoria', nativa:true, fora:true},
    {k:'caderno', rot:'Caderno de Vendas', nativa:true},
    {k:'ritmo', rot:'Painel de ritmo', arq:'PainelRitmo', pdf:true},
    /* Resumo de vendas (16/12/2026; resumo_vendas.js, RV). Sai em PDF pelo botão
       dele (`pdf`: fora do Excel); a supervisão é a da faixa e a rota se escolhe na visão "Rota" do próprio resumo. */
    {k:'resvendas', rot:'Resumo de vendas', arq:'ResumoVendas', pdf:true},
  ];
  /* O menu (22/12/2026, pedido do Fernandes: nenhum nome repetido e leitura mais limpa): cinco seções, as Matinais logo depois do Resumo, cada tela com um
     nome curto só do menu; o título da tela e a aba do Excel continuam com o `rot` do TELAS. Tela fora daqui não aparece. */
  const MENU = [
    ['Geral', [['resumo', 'Início'], ['resvendas', 'Resumo de vendas']]],
    ['Matinais', [['caderno', 'Caderno'], ['ritmo', 'Painel de ritmo'], ['semcompra', 'Sem compra'], ['vz', 'Venda Zero']]],
    ['Volume', [['tendencia', 'Tendência'], ['dim', 'Canal, marca e KA'], ['evolucao', 'Evolução']]],
    ['Coberturas', [['ics', 'ICS GC'], ['nn', 'Novos Negócios'], ['tab', 'Todos a Bordo']]],
    ['Consultas', [['base', 'Base de clientes'], ['estrutura', 'Estrutura comercial'], ['fechamentos', 'Fechamentos']]],
  ];
  const OBRA = 'em construção';
  // filtros que valem em cada tela (os outros ficam desabilitados com o title)
  const COM_DIA = new Set(['base', 'semcompra']);
  const COM_CANAL = new Set(['base', 'semcompra', 'dim']);
  const DIAS_FILTRO = [['Todos', 'Todos'], ['Hoje', 'Hoje'], ['Seg', 'Seg'], ['Ter', 'Ter'], ['Qua', 'Qua'], ['Qui', 'Qui'],
    ['Sex', 'Sex'], ['Sab', 'Sáb']];
  const DIM_MODOS = [['canal', 'Canal'], ['cli', 'Clientes'], ['ka', 'Key Account'], ['marca', 'Marca']];
  const TXT = {xlsx:'Exportar Excel', tudo:'Exportar tudo (Excel)', exportando:'Exportando…',
    semConexao:'Sem conexão para gerar o Excel', erro:'Não foi possível gerar o Excel', ritmo:'Exportar PDF',
    soGc:'Na visão agrupada vale cada gerência inteira', soRv:'A rota se escolhe na visão "Rota" do resumo',
    fechamento:'Indisponível durante o fechamento', soClientes:'Vale só para as telas de clientes',
    soCanal:'Vale só para as telas de clientes e de cliente · canal · marca · KA'};

  let S = null;        // estado: {gc, sv, rota, dia, canal, ka, sc ('Todos'|'Hoje'), q, dim, cat, recolhido}
  let ABA = TELA_INICIAL;
  let TROCA = null;    // a troca de tela do backoffice.js (trocaAba)
  let CTX = null;      // o escopo do backoffice.js: {escopo ('gc:G2' | 'grp:MATRIZ'...), opcoes (HTML), gc (a 1ª do grupo), muda,
                       //  gcs (as gerências do escopo, nunca somadas), nome ('G2' | 'MATRIZ' | 'IT+MO')}
  let ocupado = false;
  let _ag = null;      // cache de agrega() dentro de um desenho (o payload não muda no meio)

  /* Anfitrião das telas (10/12/2026): 'bo' = o Back Office (o de sempre) ou 'dir' = o item "Análises" da Diretoria
     (app.js), que mostra TRÊS destas telas (Análise sem compra, Fechamentos e Estrutura comercial) com as MESMAS funções
     de montagem, a mesma faixa de filtros e o mesmo Excel. A Diretoria tem estado próprio (DIR); emDir() troca S/ABA pelo
     dela só durante a chamada e devolve tudo no fim (os dois nunca estão abertos juntos: perfis diferentes). Os eventos
     ligados no anfitrião 'dir' (faixa e corpo) rodam de novo dentro do emDir (naHost). */
  let HOST = 'bo';
  const TELAS_DIR = Object.freeze(['semcompra', 'fechamentos', 'estrutura', 'vz']);
  const DIR = {S:null, aba:TELAS_DIR[0], raiz:null, topo:null, redesenha:null, trava:''};
  // perfis com o item "Análises" (11/12/2026: também Gerência e Supervisão); DIR.trava = a supervisão do acesso no perfil
  // Supervisão ('' = livre): a faixa não oferece outra e nenhum evento a troca
  const PERFIS_DIR = Object.freeze(['dir', 'gc', 'sv']);
  function emDir(fn){
    const s0 = S, a0 = ABA, h0 = HOST, c0 = CTX, t0 = TROCA;
    S = DIR.S; ABA = DIR.aba; HOST = 'dir'; CTX = null; TROCA = null;
    try{ return fn(); }
    finally{ DIR.S = S; DIR.aba = ABA; S = s0; ABA = a0; HOST = h0; CTX = c0; TROCA = t0; }
  }
  const naHost = (h, fn) => h==='dir' && HOST!=='dir' ? emDir(fn) : fn();
  const raiz = () => HOST==='dir' ? DIR.raiz : document.getElementById('bo');

  const $$ = id => document.getElementById(id);
  const ativo = () => !!S && !!ACESSO && (HOST==='dir' ? PERFIS_DIR.includes(ACESSO.perfil) : ACESSO.perfil==='bo');
  const trava = () => HOST==='dir' ? DIR.trava : '';
  const tela = k => TELAS.find(t => t.k===k);
  const ehTela = k => !!tela(k) && !tela(k).nativa;
  const temFech = () => typeof FECH!=='undefined';
  const telasDoMenu = () => TELAS.filter(t => !t.fora && (t.k!=='tab' || incentivoAtivo()) && (t.k!=='caderno' || typeof CAD!=='undefined') &&
    (t.k!=='fechamentos' || temFech()) && (t.k!=='resvendas' || typeof RV!=='undefined'));

  /* ---------- escopo da faixa (gerência -> supervisão -> rota) ---------- */
  // o sel do painel com o escopo da faixa, só durante fn(); volta sempre ao que era
  function comSel(fn){
    const antes = sel;
    sel = {...sel, modo:'gc', dgc:'', gc:S.gc, sv:S.sv, rota:S.rota};
    _ag = new Map();
    try{ return fn(); }
    finally{ sel = antes; _ag = null; }
  }
  const A = rotas => {
    const ch = rotas.join('|');
    if(_ag && _ag.has(ch)) return _ag.get(ch);
    const a = agrega(rotas);
    if(_ag) _ag.set(ch, a);
    return a;
  };
  const primeiro = s => { const n = String(s || '').trim();
    return !n || /SEM VENDEDOR/i.test(n) ? 'Sem vendedor' : titulo(n.split(/\s+/)[0]); };
  const semNome = s => !String(s || '').trim() || /SEM VENDEDOR/i.test(String(s));
  const consultor = r => (nodo(S.gc, r) || {}).consultor;
  const nomeSup = sv => ((P.NOME_SUPERVISOR || {})[sv]);
  // escopo: {nivel: 'gc'|'sv'|'rota', rotas (as de rotasAtuais), cod, rot (para os textos), neutra}
  function escopo(){
    const gc = S.gc;
    if(S.rota) return {nivel:'rota', rotas:[S.rota], cod:'Rota ' + S.rota, rot:'na rota', neutra:ehNeutraliza(S.rota)};
    if(S.sv===SV_NEUTRA) return {nivel:'sv', rotas:rotasNeutraliza(gc), cod:SV_NEUTRA, rot:'na Neutraliza', neutra:true};
    if(S.sv) return {nivel:'sv', rotas:rotasNormais(gc, S.sv), cod:S.sv, rot:'na supervisão'};
    return {nivel:'gc', rotas:rotasDe(gc, ''), cod:'GC.' + gc, rot:'na GC'};
  }
  /* unidades do nível de baixo: na gerência, as supervisões visíveis (svsVisiveis, em ordem natural; com a SV.G3.3, que o
     painel mostra na cascata) e a linha "Neutraliza" por último; na supervisão, as rotas (sem as virtuais); na rota,
     nenhuma. `fora` = fora dos rankings (Neutraliza e as ocultas, como o "puxa a média"). */
  function unidades(e){
    if(e.nivel==='gc'){
      const us = svsVisiveis(S.gc).slice().sort(ordemNatural).map(sv => ({cod:sv, rot:sv, nome:primeiro(nomeSup(sv)),
        semNome:semNome(nomeSup(sv)), rotas:rotasNormais(S.gc, sv), fora:ehOculta(sv)}));
      const n = rotasNeutraliza(S.gc);
      if(n.length) us.push({cod:SV_NEUTRA, rot:SV_NEUTRA, nome:n.slice().sort(ordemNatural).join(', '), rotas:n,
        neutra:true, fora:true});
      return us;
    }
    if(e.nivel==='sv') return e.rotas.filter(r => !ehVirtual(r)).sort(ordemNatural).map(r => ({cod:r, rot:'Rota ' + r,
      nome:primeiro(consultor(r)), semNome:semNome(consultor(r)), rotas:[r], neutra:ehNeutraliza(r), fora:ehNeutraliza(r)}));
    return [];
  }
  const nomeNivel = e => e.nivel==='gc' ? 'supervisão' : 'rota';

  /* ---------- formatos ---------- */
  const n0 = v => (v || 0).toLocaleString('pt-BR');
  const pct1 = v => pctBR(v, 1) + '%';
  const r1 = v => Math.round(v * 10) / 10;
  const dataCurtaIso = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}/${m[2]}` : ''; };
  const mesCurto = () => { const m = /^(\S+?)\/(\d+)$/.exec(String(P.MES_LABEL || ''));
    return m ? `${m[1].slice(0, 3)}/${m[2]}` : String(P.MES_LABEL || ''); };
  const horaOnline = () => ONLINE && ONLINE.updatedAt ? String(ONLINE.updatedAt).slice(11, 16) : '';
  /* cor da hora do online no menu = a da tag do painel (statusAtualizado): verde = online de hoje dentro da janela de
     vendas; vermelho = fora dela (a última atualização ficou para trás); fechamento sem cor */
  const corHora = st => 'bosMHora' + (st && st.cor==='verde' ? ' bosMHoraV' : st && st.cor==='vermelho' ? ' bosMHoraR' : '');
  const lista = (xs, fmt = x => x) => xs.length <= 1 ? xs.map(fmt).join('')
    : xs.slice(0, -1).map(fmt).join(', ') + ' e ' + fmt(xs[xs.length - 1]);
  const ICS_ITENS = () => (GROUPS.ICS_GC || []).filter(k => k!=='VENDAZERO' && k!=='IMPERDOAVEIS');
  // cor da cobertura pelo ritmo do dia (3.4): 'ok' | 'amb' | 'no' | null (sem meta)
  function corRitmo(b){
    if(!b || b.unavailable || !(b.meta > 0) || b.pct==null) return null;
    if(b.onPace) return 'ok';
    return b.pct >= P.PACE_ONTEM_PCT - AMBAR_PP ? 'amb' : 'no';
  }
  const CLS_COR = {ok:'bosV', amb:'bosA', no:'bosR'};
  const celPct = b => { const c = corRitmo(b);
    return c ? `<span class="bosPill ${CLS_COR[c]}">${c==='no' ? '▼ ' : ''}${b.pct}%</span>` : '<span class="bosNd">—</span>'; };
  // volume: no ritmo = tendência >= 100 (no fechamento, realizado >= 100): b.onPace do agrega
  const pctVol = b => P.FECHAMENTO ? b.pctReal : b.pctTendencia;
  const vzDe = rotas => { const b = A(rotas).ind.VENDAZERO; return P.FECHAMENTO || !b || b.unavailable ? null : b; };

  /* ---------- etiqueta do dia ---------- */
  function etiqueta(){
    const ate = dataCurtaIso(P.DATA_ONTEM);
    if(P.FECHAMENTO) return `Fechamento ${P.MES_LABEL}${ate ? ` · dados até ${ate}` : ''}`;
    return `${mesCurto()} · dia útil ${P.DIA_HOJE} de ${P.TOTAL_DIAS_UTEIS}${ate ? ` · D-1: ${ate}` : ''}` +
      ` · ritmo esperado ${P.PACE_ONTEM_PCT}%`;
  }

  /* ---------- números do menu (os mesmos dos cartões do Resumo) ---------- */
  function numerosMenu(){
    const e = escopo(), a = A(e.rotas), ind = a.ind;
    const v = ritmoGrupo(ind, 'VOLUME'), ics = ritmoGrupo(ind, 'ICS_GC'), nn = ritmoGrupo(ind, 'NOVOS_NEG');
    const inc = incentivoAtivo() ? itensEm100(itensInc().map(k => [k, rotasInc(k, e.rotas)])) : null;
    const vz = vzDe(e.rotas);
    return {base:n0(a.tot.baseTotal), semcompra:a.tot.semCompra==null ? '' : n0(a.tot.semCompra),
      tendencia:v.n ? `${v.x}/${v.n}` : '', ics:ics.n ? `${ics.x}/${ics.n}` : '', nn:nn.n ? `${nn.x}/${nn.n}` : '',
      tab:inc && inc.n ? `${inc.nOk}/${inc.n}` : '', vz:vz ? n0(vz.gap) : '',
      estrutura:`${e.rotas.filter(r => !ehVirtual(r)).length} rotas`};
  }

  /* ---------- 3.1 Prioridades de hoje ----------
     A regra mora no prioridades.js (PRIO.monta, pura: payload + escopo; R-BO-13), a MESMA da aba Executiva. Aqui só o
     escopo da faixa: gerência (a do menu; um grupo já chega como a 1ª gerência dele), supervisão (ou "Neutraliza") e rota.
     Cada prioridade: {id, n, cat, tit, sub, tela, botao, ...}; a que não tem nada a mostrar não entra (a numeração segue). */
  function prioridades(){
    const e = escopo();
    // sem o prioridades.js (index.html antigo, em cache ou servido por um antes x depois): nenhuma prioridade, sem erro
    return typeof PRIO==='undefined' ? [] : PRIO.monta(P, {nivel:e.nivel, gcs:[S.gc], sv:S.sv, rota:S.rota});
  }
  // rotas sem vendedor (fora Neutraliza, virtuais e EV*), supervisões visíveis sem supervisor (fora as ocultas) e a
  // gerência sem GERENTE_NOMES (só quando o payload traz a chave); usada pela tela Estrutura
  function faltasEstrutura(e){
    const rotas = e.rotas.filter(r => !ehVirtual(r) && !ehNeutraliza(r) && semNome(consultor(r))).sort(ordemNatural);
    const svs = e.nivel==='rota' ? [] : (e.nivel==='gc' ? svsVisiveis(S.gc) : (S.sv && S.sv!==SV_NEUTRA ? [S.sv] : []))
      .filter(sv => !ehOculta(sv) && semNome(nomeSup(sv))).sort(ordemNatural);
    const gerente = e.nivel==='gc' && !!P.GERENTE_NOMES && !String(P.GERENTE_NOMES[S.gc] || '').trim();
    return {rotas, svs, gerente};
  }

  /* ---------- peças de desenho ---------- */
  const bloco = (tit, sub, corpo, extra = '') =>
    `<section class="bosBloco"${extra}><div class="bosBCab"><div><h3 class="bosBTit">${esc(tit)}</h3>` +
    (sub ? `<p class="bosBSub">${esc(sub)}</p>` : '') + `</div></div>${corpo}</section>`;
  const botao = (tela, rot, extra = '', cls = '') => `<button type="button" class="bosIr${cls}" data-ir="${esc(tela)}"${extra}>${esc(rot)} →</button>`;
  // tabela simples a partir do modelo {cab:[...], num:[índices numéricos], linhas:[{cls, cel:[html]}]}
  const tabelaHtml = (cab, linhas, num = new Set(), cls = '') => `<div class="bosRola"><table class="bosTab ${cls}">` +
    `<thead><tr>${cab.map((t, i) => `<th scope="col"${num.has(i) ? ' class="bosNum"' : ''}>${esc(t)}</th>`).join('')}</tr></thead>` +
    `<tbody>${linhas.map(l => `<tr${l.cls ? ` class="${l.cls}"` : ''}${l.attr || ''}>` +
      l.cel.map((c, i) => `<td${num.has(i) ? ' class="bosNum"' : ''}>${c}</td>`).join('') + '</tr>').join('')}</tbody></table></div>`;
  // aba do Excel: {nome, cab, linhas (valores: número, texto ou null), regras: [[coluna, regra]]}
  const aba = (nome, cab, linhas, regras = []) => ({nome, cab, linhas, regras});
  const vOuNull = v => v==null || (typeof v==='number' && !isFinite(v)) ? null : v;

  /* ---------- cabeçalho de cada tela ---------- */
  function cabTela(tit){
    return `<header class="bosCab"><h2 class="bosTit" id="bosTit">${esc(tit)}</h2>` +
      `<span class="bosEtq" id="bosEtq">${esc(etiqueta())}</span></header>`;
  }
  const tituloNivel = (base, e) => `${base} ${e.nivel==='gc' ? 'da gerência' : e.nivel==='sv'
    ? (e.neutra ? 'da Neutraliza' : 'da supervisão') : 'da rota'}`;
  const rodXls = abas => `<p class="bosRodXls">Excel desta tela: ${abas.map(a => `<b>${esc(a.nome)}</b>`).join(' · ')} · <b>Metadados</b></p>`;

  /* ================= RESUMO ================= */
  function telaResumo(){
    const e = escopo(), a = A(e.rotas), ind = a.ind, us = unidades(e), fech = !!P.FECHAMENTO, abas = [];
    let html = cabTela(tituloNivel('Resumo', e));
    // 3.1 prioridades + barra da agenda
    const ps = prioridades(), ag = agendaDe(e.rotas);
    const agenda = ag.ag > 0 ? `<div class="bosAgenda" data-ag="${ag.ag}" data-ja="${ag.ja}" data-sem="${ag.sem}">` +
      `<div class="bosAgBar" aria-hidden="true"><i class="bosAgJa" style="width:${(ag.ja / ag.ag * 100).toFixed(2)}%"></i>` +
      `<i class="bosAgSem" style="width:${(ag.sem / ag.ag * 100).toFixed(2)}%"></i></div>` +
      `<div class="bosAgLeg"><span><b class="bosOkT">${n0(ag.ja)}</b> já compraram no mês</span>` +
      `<span><b class="bosNoT">${n0(ag.sem)}</b> sem compra no mês · visitar hoje</span></div></div>` : '';
    // as caixas (PRIO.caixas); o link "Abrir … →" é o botão de sempre (data-ir / data-sc), ligado pelo liga()
    const prios = typeof PRIO==='undefined' ? '<p class="bosVazio">Nada a priorizar neste escopo.</p>' : PRIO.caixas(ps, p => botao(p.tela, p.botao, p.sc ? ` data-sc="${p.sc}"` : '', ' prIr'),
      'Nada a priorizar neste escopo.', 'bosVazio');
    html += bloco('Prioridades de hoje', `${P.DIA_SEMANA || ''}${ag.ag ? ` · ${n0(ag.ag)} clientes na agenda` : ''}`,
      agenda + prios, ' id="bosPrioridades"');
    abas.push(aba('Prioridades', ['Nº', 'Prioridade', 'Detalhe', 'Tela'], ps.map(p => [p.n, p.tit, p.sub || null,
      tela(p.tela).rot]), [['Nº', 'ordem fixa: Venda Zero, sem compra, ICS GC, atenção, estrutura; a que não tem nada some']]));
    // 3.2 cartões
    const t = a.tot, sch = ag.sem;
    const v = ritmoGrupo(ind, 'VOLUME'), ics = ritmoGrupo(ind, 'ICS_GC'), nn = ritmoGrupo(ind, 'NOVOS_NEG');
    const abaixo = GROUPS.VOLUME.filter(k => comMeta(ind[k]) && !ind[k].onPace).map(rotuloInd);
    const vz = vzDe(e.rotas);
    const pctBase = x => t.baseTotal && x!=null ? Math.round(x / t.baseTotal * 100) : null;
    const nSv = e.nivel==='gc' ? svsVisiveis(S.gc).length : 0, nRot = e.rotas.filter(r => !ehVirtual(r)).length;
    const cards = [
      {g:'Clientes', id:'base', tela:'base', l:'Base de clientes', n:n0(t.baseTotal), v:t.baseTotal,
        x:`${nRot} ${nRot===1 ? 'rota' : 'rotas'}${nSv ? ` · ${nSv} ${nSv===1 ? 'supervisão' : 'supervisões'}` : ''}`},
      {g:'Clientes', id:'compraram', tela:'base', l:'Compraram no mês', n:t.compraram==null ? '—' : n0(t.compraram),
        v:t.compraram, x:pctBase(t.compraram)==null ? 'sem dado de compra' : `${pctBase(t.compraram)}% da base`, cor:'bosOkT'},
      {g:'Clientes', id:'semcompra', tela:'semcompra', l:'Sem compra no mês', n:t.semCompra==null ? '—' : n0(t.semCompra),
        v:t.semCompra, x:t.semCompra==null ? 'sem dado de compra' : `${pctBase(t.semCompra)}% · ${n0(sch)} hoje`, cor:'bosNoT'},
      {g:'Resultado', id:'volume', tela:'tendencia', l:fech ? 'Volume na meta' : 'Volume na tendência', n:`${v.x} / ${v.n}`,
        v:v.x, x:abaixo.length ? `${lista(abaixo)} abaixo` : (v.n ? 'todas no ritmo' : 'sem meta'), cor:v.ok ? 'bosOkT' : 'bosNoT'},
      {g:'Resultado', id:'coberturas', tela:'ics', l:'Coberturas no ritmo', n:`${ics.x + nn.x} / ${ics.n + nn.n}`,
        v:ics.x + nn.x, x:`${(ics.n + nn.n) - (ics.x + nn.x)} fora do ritmo`, cor:(ics.x + nn.x) * 2 >= (ics.n + nn.n) ? 'bosOkT' : 'bosNoT'},
      {g:'Resultado', id:'vz', tela:'vz', l:'Venda Zero a reverter', n:vz ? n0(vz.gap) : '—', v:vz ? vz.gap : null,
        x:vz ? `meta ${n0(vz.meta)}` : (fech ? 'indisponível no fechamento' : 'sem Venda Zero'), cor:vz && vz.gap > 0 ? 'bosNoT' : 'bosOkT'},
    ];
    const grupoCards = g => `<div class="bosCGrp"><div class="bosCGrpT">${g}</div><div class="bosCards">` +
      cards.filter(c => c.g===g).map(c => `<button type="button" class="bosCard" data-ir="${c.tela}" data-card="${c.id}">` +
        `<span class="bosCardL">${esc(c.l)}<i aria-hidden="true">›</i></span><b class="bosCardN ${c.cor || ''}">${esc(c.n)}</b>` +
        `<small class="bosCardX">${esc(c.x)}</small></button>`).join('') + '</div></div>';
    html += `<div class="bosCGrps" id="bosCartoes">${grupoCards('Clientes')}${grupoCards('Resultado')}</div>`;
    abas.push(aba('Resumo', ['Bloco', 'Cartão', 'Valor', 'Complemento'], cards.map(c => [c.g, c.l,
      typeof c.v==='number' ? c.v : null, c.x]), [['Valor', 'o mesmo número dos cards e KPIs do painel no mesmo escopo']]));
    // 3.3 medidores (os da Executiva)
    html += bloco('Volume por categoria', fech ? 'Real do mês fechado contra a meta do mês'
      : 'Medidor: (Real + Online) ÷ Meta · tendência e desvio pelo critério do SAC',
      `<div class="gauges bosGauges" id="bosGauges">${medidoresHtml(e.rotas, ind)}</div>`);
    abas.push(abaVolume(e, ind));
    // 3.4 ICS GC · quantos clientes faltam
    const r34 = icsFaltam(e, us, ind);
    html += r34.html; abas.push(r34.aba);
    // 3.5 Novos Negócios e Todos a Bordo
    const nnB = barrasCob('Novos Negócios', `Cobertura no mês · ${e.cod}`, (GROUPS.NOVOS_NEG || []).map(k => ({k, b:ind[k]})),
      'bosNN');
    let dupla = nnB.html;
    abas.push(nnB.aba);
    if(incentivoAtivo()){
      const tb = barrasCob('Todos a Bordo 3.0', 'Cobertura de cervejas · só nas rotas com o item',
        itensInc().map(k => { const rs = rotasInc(k, e.rotas);
          return {k, b:rs.length ? A(rs).ind[k] : null, msg:rs.length ? '' : msgSemMetaInc(k)}; }), 'bosTaB');
      dupla += tb.html; abas.push(tb.aba);
    }
    html += `<div class="bosDupla">${dupla}</div>`;
    // 3.6 mapa de calor
    const mp = mapa(e, us);
    html += mp.html; abas.push(mp.aba);
    // 3.7 por supervisão
    const ps7 = porUnidade(e, us);
    html += ps7.html; abas.push(ps7.aba);
    return {html: html + rodXls(abas), abas};
  }

  /* medidores: o pintaMedidores da Executiva desenha no #exGauges; os nós de lá saem antes (num fragmento) e voltam
     intactos, com os eventos. Categoria em análise nenhuma (k = null): nenhum medidor com a borda de selecionado. */
  function medidoresHtml(rotas, ind){
    const g = $$('exGauges'), s = $$('exSCat');
    if(!g || !s) return '';
    const frag = document.createDocumentFragment(), sub = s.textContent;
    while(g.firstChild) frag.appendChild(g.firstChild);
    try{ pintaMedidores(rotas, ind, null); return g.innerHTML; }
    finally{ g.innerHTML = ''; g.appendChild(frag); s.textContent = sub; }
  }
  function abaVolume(e, ind){
    const fech = !!P.FECHAMENTO;
    const ls = GROUPS.VOLUME.map(k => {
      const b = ind[k];
      if(!comMeta(b)) return [rotuloInd(k), null, null, null, null, null, null];
      const onl = fech || !ONLINE ? null : onlineVol(e.rotas, k), base = b.real + (onl || 0);
      return [rotuloInd(k), Math.round(b.meta), Math.round(b.real), onl==null ? null : Math.round(onl),
        r1(base / b.meta * 100), Math.round(base - b.meta), fech ? null : Math.round(b.tendencia),
        fech ? r1((b.real / b.meta - 1) * 100) : r1(desvioVol(b) * 100)].slice(0, 8);
    });
    return aba('Volume', ['Categoria', 'Meta', 'Real', 'Online', '% (Real + Online) ÷ Meta', 'Real + Online − Meta',
      fech ? 'Tendência (fechamento: —)' : 'Tendência', 'Desvio %'], ls,
      [['% (Real + Online) ÷ Meta', 'o % do medidor da Executiva, 1 casa'], ['Tendência', 'critério do SAC (Real + Neg Restante)'],
       ['Desvio %', 'Tendência ÷ Meta − 1 (fechamento: Real ÷ Meta − 1)']]);
  }
  // 3.4: item x (GC + unidades), pelo FALTAM; "meta ok" no fim
  function icsFaltam(e, us, ind){
    const cols = us.filter(u => !u.neutra);
    const itens = ICS_ITENS().map((k, i) => ({k, i, b:ind[k]})).filter(x => x.b && !x.b.unavailable);
    const falta = x => comMeta(x.b) && x.b.real < x.b.meta ? x.b.meta - x.b.real : null;
    itens.sort((p, q) => (falta(q) ?? -1) - (falta(p) ?? -1) || (comMeta(q.b) - comMeta(p.b)) || p.i - q.i);
    const ics = ritmoGrupo(ind, 'ICS_GC'), nn = ritmoGrupo(ind, 'NOVOS_NEG');
    const cab = ['Item', 'Faltam', 'Real / Meta', e.cod, ...cols.map(u => u.rot)];
    const linhas = itens.map(x => {
      const f = falta(x);
      return {attr:` data-k="${esc(x.k)}"`, cel:[esc(rotuloInd(x.k)),
        f!=null ? `<b class="bosNoT">${fmtN(r1(f))}</b>` : comMeta(x.b) ? '<span class="bosOkT">meta ok</span>' : '—',
        `${fmtN(x.b.real)} / ${fmtN(x.b.meta)}`, celPct(x.b),
        ...cols.map(u => celPct(A(u.rotas).ind[x.k]))]};
    });
    const num = new Set(cab.map((_, i) => i).filter(i => i > 0));
    const html = bloco('ICS GC · quantos clientes faltam',
      `Ordenado pelos clientes que faltam para a meta · cor pelo ritmo do dia (${P.PACE_ONTEM_PCT}%): verde no ritmo · ` +
      `âmbar até ${AMBAR_PP} p.p. abaixo · vermelho mais de ${AMBAR_PP} p.p. abaixo · "—" sem meta`,
      `<p class="bosSelo">${ics.x + nn.x} de ${ics.n + nn.n} no ritmo (ICS GC + Novos Neg.)</p>` +
      tabelaHtml(cab, linhas, num, 'bosTabIcs'), ' id="bosIcs"');
    const pctN = b => corRitmo(b) ? b.pct : null;
    return {html, aba:aba('ICS GC faltam', ['Item', 'Faltam', 'Real', 'Meta', ...cab.slice(3).map(c => `% ${c}`)],
      itens.map(x => [rotuloInd(x.k), falta(x)==null ? null : r1(falta(x)), vOuNull(x.b.real), vOuNull(x.b.meta), pctN(x.b),
        ...cols.map(u => pctN(A(u.rotas).ind[x.k]))]),
      [['Faltam', 'Meta − Real (clientes); vazio = meta ok ou sem meta'],
       ['%', `Real ÷ Meta; cor pelo ritmo do dia: no ritmo / até ${AMBAR_PP} p.p. abaixo / mais de ${AMBAR_PP} p.p. abaixo`]])};
  }
  // 3.5: uma linha por item com a barra, o % (régua do ritmo) e REAL / META
  function barrasCob(tit, sub, itens, id){
    const linhas = itens.map(({k, b, msg}) => {
      const ok = comMeta(b), larg = ok ? Math.max(0, Math.min(100, b.real / b.meta * 100)).toFixed(2) : 0, c = corRitmo(b);
      return `<div class="bosBarL" data-k="${esc(k)}"><span class="bosBarN">${esc(rotuloInd(k))}</span>` +
        `<span class="bosBar" aria-hidden="true"><i class="${c ? CLS_COR[c] : ''}" style="width:${larg}%"></i></span>` +
        `<span class="bosBarP">${ok ? celPct(b) : `<span class="bosNd">${esc(msg || '—')}</span>`}</span>` +
        `<span class="bosBarV">${b && !b.unavailable ? `${fmtN(b.real)} / ${fmtN(b.meta)}` : ''}</span></div>`;
    }).join('');
    return {html:bloco(tit, sub, `<div class="bosBarras">${linhas}</div>`, ` id="${id}"`),
      aba:aba(tit.replace(' 3.0', ''), ['Item', 'Real', 'Meta', '%'], itens.map(({k, b, msg}) => [rotuloInd(k),
        b && !b.unavailable ? vOuNull(b.real) : (msg || null), b && !b.unavailable ? vOuNull(b.meta) : null,
        comMeta(b) ? b.pct : null]), [['%', 'Real ÷ Meta, como o card da aba']])};
  }
  // 3.6 mapa de calor por rota
  function corFaixa(v, f, alto){      // alto = valor alto é ruim (sem compra hoje, VZ)
    if(v==null) return '';
    if(alto) return v >= f.vermelho ? 'bosR' : v >= f.ambar ? 'bosA' : 'bosV';
    return v >= f.verde ? 'bosV' : v >= f.ambar ? 'bosA' : 'bosR';
  }
  function linhaMapa(r){
    const d = nodo(S.gc, r) || {}, comp = d.compraram!=null && d.baseTotal ? Math.round(d.compraram / d.baseTotal * 100) : null;
    const sch = SEM_COMPRA_HOJE[r] == null ? null : SEM_COMPRA_HOJE[r].length;
    const vzb = ehNeutraliza(r) ? null : vzDe([r]);
    return {r, nome:primeiro(d.consultor), semV:semNome(d.consultor), comp, sch, vz:vzb ? vzb.gap : null};
  }
  function mapa(e, us){
    const blocos = e.nivel==='gc' ? us : [{cod:e.cod, rot:e.cod, nome:e.nivel==='sv' && !e.neutra ? primeiro(nomeSup(S.sv)) : '',
      rotas:e.rotas, neutra:!!e.neutra}];
    const linhas = [];
    const html = blocos.map(u => {
      const rs = u.rotas.filter(r => !ehVirtual(r)).sort(ordemNatural).map(linhaMapa);
      rs.forEach(x => linhas.push([u.cod, x.r, x.nome, x.comp, x.sch, u.neutra ? null : x.vz]));
      const cel = (v, cls) => `<td class="bosNum"><span class="bosCel ${u.neutra ? 'bosN' : cls}">${v==null ? '—' : n0(v) + ''}</span></td>`;
      return `<div class="bosMB${u.neutra ? ' bosNeu' : ''}" data-u="${esc(u.cod)}"><div class="bosMBCab">` +
        (u.neutra ? `<span class="bosEtqNeu">Neutraliza</span>` : `<span class="bosCod">${esc(u.cod)}</span>`) +
        `<b>${esc(u.neutra ? (rs.map(x => x.r).join(', ')) : u.nome)}</b></div><div class="bosRola"><table class="bosTab bosTabMapa">` +
        `<thead><tr><th scope="col">Rota</th><th scope="col" class="bosNum">% comprou</th><th scope="col" class="bosNum">` +
        `Sem compra hoje</th><th scope="col" class="bosNum">VZ</th></tr></thead><tbody>` +
        rs.map(x => `<tr data-rota="${esc(x.r)}" data-comp="${x.comp ?? ''}" data-sch="${x.sch ?? ''}" data-vz="${u.neutra || x.vz==null ? '' : x.vz}">` +
          `<td><b>${esc(x.r)}</b> <span class="${x.semV && !u.neutra ? 'bosNoT' : 'bosApoio'}">${esc(x.nome)}</span></td>` +
          `<td class="bosNum"><span class="bosCel ${u.neutra ? 'bosN' : corFaixa(x.comp, FAIXAS_MAPA.comprou)}">${x.comp==null ? '—' : x.comp + '%'}</span></td>` +
          cel(x.sch, corFaixa(x.sch, FAIXAS_MAPA.semHoje, true)) +
          (u.neutra ? '<td class="bosNum"><span class="bosCel bosN">—</span></td>' : cel(x.vz, corFaixa(x.vz, FAIXAS_MAPA.vz, true))) +
          '</tr>').join('') + '</tbody></table></div></div>';
    }).join('');
    const F = FAIXAS_MAPA;
    return {html:bloco('Mapa de calor por rota', `% comprou: verde ≥ ${F.comprou.verde} · âmbar ${F.comprou.ambar}–${F.comprou.verde - 1}` +
      ` · vermelho < ${F.comprou.ambar} · Sem compra hoje: âmbar ${F.semHoje.ambar}–${F.semHoje.vermelho - 1} · vermelho ≥ ` +
      `${F.semHoje.vermelho} · Venda Zero a reverter: âmbar ${F.vz.ambar}–${F.vz.vermelho - 1} · vermelho ≥ ${F.vz.vermelho}` +
      ' · Neutraliza em cinza, sem cor de alerta', `<div class="bosMapa">${html}</div>`, ' id="bosMapa"'),
      aba:aba('Rotas', ['Unidade', 'Rota', 'Consultor', '% comprou', 'Sem compra hoje', 'VZ a reverter'], linhas,
        [['% comprou', 'compraram ÷ base da rota'], ['Sem compra hoje', 'SEM_COMPRA_HOJE da rota'],
         ['VZ a reverter', 'gap da Venda Zero da rota (vazio na Neutraliza e no fechamento)']])};
  }
  // 3.7 por supervisão (na supervisão, por rota)
  function porUnidade(e, us){
    const linha = (nome, rotas, cls, neutra) => {
      const a = A(rotas), ind = a.ind, v = ritmoGrupo(ind, 'VOLUME'), ics = ritmoGrupo(ind, 'ICS_GC'), nn = ritmoGrupo(ind, 'NOVOS_NEG');
      const vz = neutra ? null : vzDe(rotas), t = a.tot;
      const cob = {x:ics.x + nn.x, n:ics.n + nn.n};
      return {nome, cls, rotas:rotas.filter(r => !ehVirtual(r)).length, base:t.baseTotal, comp:t.compraram, sem:t.semCompra,
        v, cob, vz:vz ? vz.gap : null};
    };
    const ls = [linha(`${e.cod} · total`, e.rotas, 'bosTot'),
      ...us.map(u => linha(u.neutra ? `Neutraliza · ${u.nome}` : `${u.rot} · ${u.nome}`, u.rotas, u.neutra ? 'bosNeuL' : '', u.neutra))];
    const fr = x => x.n ? `<span class="bosPill ${x.x * 2 >= x.n ? 'bosV' : 'bosA'}">${x.x}/${x.n}</span>` : '—';
    const cab = [e.nivel==='gc' ? 'Supervisão' : 'Rota', 'Rotas', 'Base', 'Compraram', 'Sem compra', 'Vol.', 'Cob.', 'VZ'];
    const html = bloco(e.nivel==='gc' ? 'Por supervisão' : 'Por rota',
      'Neutraliza por último, dentro do total · Vol. = categorias na tendência · Cob. = coberturas no ritmo (ICS GC + ' +
      'Novos Neg.) · VZ = a reverter',
      tabelaHtml(cab, ls.map(x => ({cls:x.cls, cel:[esc(x.nome), n0(x.rotas), n0(x.base), x.comp==null ? '—' : n0(x.comp),
        x.sem==null ? '—' : n0(x.sem), fr(x.v), fr(x.cob), x.vz==null ? '—' : n0(x.vz)]})), new Set([1, 2, 3, 4, 5, 6, 7])),
      ' id="bosPorUn"');
    return {html, aba:aba(e.nivel==='gc' ? 'Supervisões' : 'Rotas da supervisão', ['Unidade', 'Rotas', 'Base', 'Compraram',
      'Sem compra', 'Vol. na tendência', 'Vol. categorias', 'Cob. no ritmo', 'Cob. itens', 'VZ a reverter'],
      ls.map(x => [x.nome, x.rotas, x.base, x.comp, x.sem, x.v.x, x.v.n, x.cob.x, x.cob.n, x.vz]),
      [['Vol.', 'ritmoGrupo do Volume (tendência >= 100)'], ['Cob.', 'ritmoGrupo do ICS GC + o de Novos Negócios (o KPI do painel)']])};
  }

  /* ================= CLIENTES ================= */
  // filtros de canal e Key Account sobre [rota, cliente]
  function passaFiltros(r, c){
    if(S.canal && (SEGS[c[2]] || '') !== S.canal) return false;
    if(S.ka && kaDoCliente(r, c[0]) !== S.ka) return false;
    return true;
  }
  // a lista da tela (sem a busca): Base = CLIENTES_HOJE no "Hoje" e o roster pelo dia nos outros; Sem compra "Todos" =
  // SEM_COMPRA_MES pelo dia, "Hoje" = SEM_COMPRA_HOJE (a gaveta do painel). Rotas = rotasListas (sem virtuais nem ocultas).
  function listaClientesTela(k, chip){
    const rotas = rotasListas();
    let l;
    if(k==='semcompra' && S.sc==='Hoje'){
      l = [];
      rotas.forEach(r => { const ids = new Set(SEM_COMPRA_HOJE[r] || []);
        (CLIENTES_HOJE[r] || []).forEach(c => { if(ids.has(c[0])) l.push([r, c]); }); });
      porNome(l);
    } else if(k==='semcompra') l = P.SEM_COMPRA_MES ? doRoster(rotas, chip, r => P.SEM_COMPRA_MES[r]) : [];
    else l = chip==='Hoje' ? listaClientes(rotas) : doRoster(rotas, chip);
    return l.filter(([r, c]) => passaFiltros(r, c));
  }
  const buscaTela = q => { const casa = buscaCasa(q), t = semAcento(q).trim();
    return ([r, c]) => casa(c[0], c[1]) || (!!t && semAcento(kaDoCliente(r, c[0])).includes(t)); };
  function listaHtml(l){
    const LIM = CONFIG.LIMITE_LISTA, vis = l.filter(buscaTela(S.q));
    if(!vis.length) return `<p class="bosVazio">${l.length ? 'Ninguém com esta busca.' : 'Ninguém neste filtro.'}</p>`;
    const linhas = vis.slice(0, LIM).map(([r, c]) => { const on = onlineIds(r).includes(c[0]);
      return {cls:on ? 'bosRisc' : '', attr:` data-pv="${esc(c[0])}" data-rota="${esc(r)}"`, cel:[`<b>${esc(c[1])}</b>` +
        (on ? ' <span class="bosTagOn">Venda Online</span>' : ''), esc(c[0]), esc(r), esc(SEGS[c[2]] || '—'),
        esc(DIAS[c[3]] || 'sem agenda'), esc(kaDoCliente(r, c[0]) || '—')]}; });
    return `<p class="bosConta" id="bosConta">${n0(vis.length)} ${vis.length===1 ? 'cliente' : 'clientes'}</p>` +
      tabelaHtml(['Cliente', 'PV', 'Rota', 'Canal', 'Dias de visita', 'Key Account'], linhas) +
      (vis.length > LIM ? `<p class="bosVazio">+ ${n0(vis.length - LIM)} clientes — a lista inteira sai no Excel.</p>` : '');
  }
  function telaClientes(k){
    const e = escopo(), a = A(e.rotas), t = a.tot, sc = k==='semcompra', abas = [];
    const semMes = sc && !P.SEM_COMPRA_MES;
    if(semMes) S.sc = 'Hoje';
    const chip = sc && S.sc==='Hoje' ? 'Hoje' : S.dia;
    let html = cabTela(sc ? tituloNivel('Análise sem compra', e) : tituloNivel('Base de clientes', e));
    const ag = agendaDe(e.rotas);
    const cards = sc
      ? [['Sem compra no mês', t.semCompra, 'bosNoT'], ['Sem compra hoje (agenda)', ag.sem, 'bosNoT'],
         ['Pediram online hoje', ag.ped, 'bosOkT'], ['Base de clientes', t.baseTotal, '']]
      : [['Base de clientes', t.baseTotal, ''], ['Compraram no mês', t.compraram, 'bosOkT'],
         ['Sem compra no mês', t.semCompra, 'bosNoT'], ['Na agenda de hoje', ag.ag, '']];
    html += `<div class="bosCards bosCards4">${cards.map(([l, v, c]) => `<div class="bosCard bosCardF"><span class="bosCardL">` +
      `${esc(l)}</span><b class="bosCardN ${c}">${v==null ? '—' : n0(v)}</b></div>`).join('')}</div>`;
    if(sc) html += `<div class="bosSeg" role="group" aria-label="Sem compra">${['Todos', 'Hoje'].map(x =>
      `<button type="button" class="bosSegB" data-sc="${x}" aria-pressed="${S.sc===x}"${semMes && x==='Todos' ? ' disabled' : ''}>` +
      `${x==='Todos' ? 'Todos (sem compra no mês)' : 'Hoje (agenda)'}</button>`).join('')}</div>`;
    const l = listaClientesTela(k, chip);
    // por dia de visita: a lista com os mesmos filtros, sem o dia (o cliente com mais de um dia conta em cada um)
    const semDia = sc && S.sc==='Hoje' ? l : listaClientesTela(k, 'Todos');
    const dias = DIAS_FILTRO.slice(2).map(([v, rot]) => [rot, semDia.filter(([, c]) => noDia(c, v)).length]);
    const mx = Math.max(1, ...dias.map(d => d[1]));
    html += bloco('Por dia de visita', 'Cliente com mais de um dia de visita conta em cada um', `<div class="bosDias">` +
      dias.map(([rot, n]) => `<div class="bosDia" data-dia="${rot}"><span class="bosDiaB"><i style="height:${(n / mx * 100).toFixed(1)}%">` +
        `</i></span><b>${n0(n)}</b><small>${rot}</small></div>`).join('') + '</div>');
    abas.push(aba(sc ? 'Sem compra por dia' : 'Base por dia', ['Dia', 'Clientes'], dias,
      [['Clientes', 'clientes da lista com visita no dia (noDia do painel)']]));
    // por rota: supervisão -> rota
    const porR = new Map(); l.forEach(([r]) => porR.set(r, (porR.get(r) || 0) + 1));
    const rotasVis = rotasListas().sort(ordemNatural);
    const linhasR = rotasVis.map(r => { const d = nodo(S.gc, r) || {}, sv = ehNeutraliza(r) ? SV_NEUTRA : rotaSv(S.gc, r);
      return [sv, r, primeiro(d.consultor), porR.get(r) || 0, d.baseTotal || 0, d.semCompra==null ? null : d.semCompra]; })
      .sort((p, q) => (p[0]===SV_NEUTRA) - (q[0]===SV_NEUTRA) || ordemNatural(p[0], q[0]) || ordemNatural(p[1], q[1]));
    html += bloco('Por rota', 'Supervisão → rota · "no filtro" = a lista abaixo, com os filtros da faixa',
      tabelaHtml(['Supervisão', 'Rota', 'Consultor', 'No filtro', 'Base', 'Sem compra no mês'],
        linhasR.map(x => ({attr:` data-rota="${esc(x[1])}"`, cel:[esc(x[0]), `<b>${esc(x[1])}</b>`, esc(x[2]), n0(x[3]), n0(x[4]),
          x[5]==null ? '—' : n0(x[5])]})), new Set([3, 4, 5])), ' id="bosPorRota"');
    abas.push(aba(sc ? 'Sem compra por rota' : 'Base por rota', ['Supervisão', 'Rota', 'Consultor', 'No filtro', 'Base',
      'Sem compra no mês'], linhasR));
    html += bloco('Lista de clientes', sc && S.sc==='Hoje' ? 'Clientes da agenda de hoje sem compra no mês · riscados: pediram online hoje'
      : `Até ${n0(CONFIG.LIMITE_LISTA)} na tela; a lista inteira sai no Excel`,
      `<div class="bosBusca"><label class="bosBRot" for="bosQ">Busca por cliente</label><input id="bosQ" type="search" ` +
      `placeholder="Digite nome, código ou rede" value="${esc(S.q)}" autocomplete="off"></div><div id="bosLista">${listaHtml(l)}</div>`,
      ' id="bosClientes"');
    const vis = l.filter(buscaTela(S.q));
    abas.push(aba(sc ? 'Sem compra' : 'Base de clientes', ['Cliente', 'PV', 'Rota', 'Canal', 'Dias de visita', 'Key Account',
      'Pediu online hoje'], vis.map(([r, c]) => [c[1], c[0], r, SEGS[c[2]] || null, DIAS[c[3]] || null, kaDoCliente(r, c[0]) || null,
      onlineIds(r).includes(c[0]) ? 'Sim' : 'Não']), [['Lista', 'inteira (sem o limite da tela), com os filtros e a busca']]));
    return {html:html + rodXls(abas), abas, lista:l};
  }

  /* ================= VOLUME ================= */
  function telaTendencia(){
    const e = escopo(), us = unidades(e), fech = !!P.FECHAMENTO;
    const linhas = [{u:{cod:e.cod, rot:e.cod, nome:'total', rotas:e.rotas}, tot:true}, ...us.map(u => ({u}))];
    const cab = ['Unidade', ...GROUPS.VOLUME.map(rotuloInd)];
    const cel = b => { if(!comMeta(b)) return '<span class="bosNd">—</span>';
      const p = pctVol(b);
      return `<span class="bosPill ${b.onPace ? 'bosV' : 'bosR'}">${p==null ? '—' : p + '%'}</span>` +
        `<small class="bosMR">${fmt0(b.meta)} · ${fmt0(b.real)}</small>`; };
    const html = cabTela(tituloNivel('Tendência por categoria', e)) + bloco(fech ? 'Realizado x Meta' : 'Tendência x Meta',
      fech ? 'Real do mês fechado ÷ Meta · Meta · Real embaixo' : 'Tendência pelo critério do SAC ÷ Meta (≥ 100% verde) · Meta · Real embaixo',
      tabelaHtml(cab, linhas.map(x => ({cls:x.tot ? 'bosTot' : x.u.neutra ? 'bosNeuL' : '', attr:` data-u="${esc(x.u.cod)}"`,
        cel:[`<b>${esc(x.u.rot)}</b>${x.tot ? '' : ` <span class="bosApoio">${esc(x.u.nome)}</span>`}`,
          ...GROUPS.VOLUME.map(k => cel(A(x.u.rotas).ind[k]))]})), new Set(cab.map((_, i) => i).filter(i => i > 0)), 'bosTabMat'),
      ' id="bosTend"');
    const ab = aba('Tendência', ['Unidade', ...GROUPS.VOLUME.flatMap(k => [`${rotuloInd(k)} ${fech ? '% realizado' : '% tendência'}`,
      `${rotuloInd(k)} Meta`, `${rotuloInd(k)} Real`])], linhas.map(x => [x.u.rot, ...GROUPS.VOLUME.flatMap(k => {
        const b = A(x.u.rotas).ind[k]; return comMeta(b) ? [pctVol(b), Math.round(b.meta), Math.round(b.real)] : [null, null, null]; })]),
      [['% tendência', 'pctTendencia do agrega (fechamento: pctReal)']]);
    return {html:html + rodXls([ab]), abas:[ab]};
  }
  function telaDim(){
    const e = escopo(), k = GROUPS.VOLUME.includes(S.cat) ? S.cat : GROUPS.VOLUME[0], ab = S.dim==='marca' ? 'canal' : S.dim;
    const D = dimDados(ab, k);
    let ls = D.linhas;
    if(S.canal) ls = ls.filter(l => ab==='canal' ? l.cod===S.canal : ab==='cli' ? (SEGS[((CLIENT_ROSTER[l.rota] || [])
      .find(c => c[0]===l.pv) || [])[2]] || '')===S.canal : true);
    if(S.ka) ls = ls.filter(l => ab==='ka' ? l.cod===S.ka : ab==='cli' ? kaDoCliente(l.rota, l.pv)===S.ka : true);
    const modos = `<div class="bosSeg" role="group" aria-label="Abrir por">${DIM_MODOS.map(([v, rot]) =>
      `<button type="button" class="bosSegB" data-dim="${v}" aria-pressed="${S.dim===v}"${v==='marca' ? ` disabled title="${OBRA}"` : ''}>` +
      `${rot}${v==='marca' ? ` <span class="bosObra">${OBRA}</span>` : ''}</button>`).join('')}</div>` +
      `<label class="bosChip bosChipCat"><span>Categoria</span><select id="bosCat">${GROUPS.VOLUME.map(c =>
        `<option value="${esc(c)}"${c===k ? ' selected' : ''}>${esc(rotuloInd(c))}</option>`).join('')}</select></label>`;
    const linha = (l, tot) => { const p = l.meta > 0 ? l.real / l.meta : null;
      return {cls:tot ? 'bosTot' : '', cel:[`<b>${esc(l.nome)}</b>${l.sub ? ` <span class="bosApoio">${esc(l.sub)}</span>` : ''}`,
        fmt0(l.meta), fmt0(l.real), p==null ? '—' : pct1(p * 100),
        p==null ? '—' : `<span class="${p >= 1 ? 'bosOkT' : 'bosNoT'}">${p >= 1 ? '+' : '−'}${pctBR(Math.abs((p - 1) * 100), 1)}%</span>`,
        `<span class="bosNd">— <span class="bosObra">${OBRA}</span></span>`]}; };
    const tot = {nome:e.cod, sub:`${n0(D.tot.n)} clientes`, meta:D.tot.meta, real:D.tot.real};
    const html = cabTela(tituloNivel('Cliente · canal · marca · KA', e)) + `<div class="bosFerr">${modos}</div>` +
      bloco(`Realizado x Meta NEG por ${({canal:'canal', cli:'cliente', ka:'Key Account'})[ab]} · ${rotuloInd(k)}`,
        notaMetaNeg(D, rotuloInd(k)) + (notaTop(ab) ? ' · ' + notaTop(ab) : ''),
        tabelaHtml(['Nome', 'Meta NEG', 'Real', 'Real ÷ Meta NEG', 'Desvio', 'Tendência'], [linha(tot, true), ...ls.map(l => linha(l))],
          new Set([1, 2, 3, 4, 5])) + `<p class="bosNota">Tendência por cliente, canal ou Key Account depende de dado novo ` +
          `(Meta NEG restante por cliente): <span class="bosObra">${OBRA}</span>. Marca: <span class="bosObra">${OBRA}</span>.</p>`,
        ' id="bosDim"');
    const xa = aba('Cliente canal KA', ['Nome', 'Detalhe', 'Meta NEG', 'Real', 'Real ÷ Meta NEG %', 'Tendência'],
      [tot, ...ls].map(l => [l.nome, l.sub || null, Math.round(l.meta), Math.round(l.real),
        l.meta > 0 ? r1(l.real / l.meta * 100) : null, null]),
      [['Meta NEG', 'soma da Meta NEG dos clientes (dimDados do painel)'], ['Tendência', `${OBRA}: depende de dado novo`]]);
    return {html:html + rodXls([xa]), abas:[xa]};
  }
  function telaEvolucao(){
    const e = escopo(), us = unidades(e), fech = !!P.FECHAMENTO;
    let html = cabTela(tituloNivel('Evolução mês e ano', e));
    if(!evolucaoAtiva()){
      const vaz = '<p class="bosVazio">Sem o mês anterior neste payload.</p>';
      return {html:html + bloco('Evolução contra o mês anterior', '', vaz), abas:[aba('Evolução', ['Aviso'], [['Sem o mês anterior neste payload']])]};
    }
    const M = P.MES_ANTERIOR;
    const comoAnt = (fech || M.FECHADO) ? `${M.MES_LABEL} (fechado)` : M.DIA_UTIL < P.DIA_ONTEM
      ? `${M.MES_LABEL} inteiro` : `${M.MES_LABEL} no mesmo dia útil`;
    const tot = {cod:e.cod, rotas:e.rotas, a:A(e.rotas)}, uas = us.map(u => ({cod:u.rot, rotas:u.rotas, a:A(u.rotas)}));
    const antT = NUCLEO.mesAnterior(P, e.rotas) || {}, xls = [];
    const pt = v => v==null ? '—' : pct1(v);
    const barras = x => `<span class="bosEvB" aria-hidden="true"><i class="bosEvAtu" style="width:${x.temB ? Math.max(0, Math.min(100, x.pt)).toFixed(2) : 0}%"></i>` +
      `<i class="bosEvAnt" style="width:${x.temA ? Math.max(0, Math.min(100, x.pa)).toFixed(2) : 0}%"></i></span>`;
    const lin = (x, nome, cls) => ({cls, attr:` data-u="${esc(x.u.cod)}" data-k="${esc(x.k)}" data-dpp="${x.ok ? x.d : ''}"`,
      cel:[`<b>${esc(nome)}</b>`, barras(x), pt(x.temB ? x.pt : null), pt(x.temA ? x.pa : null),
        x.ok ? `<span class="${x.d > 0 ? 'bosOkT' : x.d < 0 ? 'bosNoT' : ''}">${x.d > 0 ? '▲ ' : x.d < 0 ? '▼ ' : ''}${fmtDpp(x.d)} p.p.</span>` : '—',
        `<span class="bosNd">— <span class="bosObra">${OBRA}</span></span>`]});
    const linhas = [];
    GROUPS.VOLUME.forEach(c => {
      const t0 = {...evoDe(tot, c, antT), k:c};
      linhas.push(lin(t0, `${rotuloInd(c)} · ${e.cod}`, 'bosTot'));
      xls.push([rotuloInd(c), e.cod, t0.temB ? r1(t0.pt) : null, t0.temA ? r1(t0.pa) : null, t0.ok ? r1(t0.d) : null, null]);
      const det = uas.map(u => ({...evoDe(u, c, NUCLEO.mesAnterior(P, u.rotas) || {}), k:c}));
      [...det.filter(x => x.ok).sort((p, q) => q.d - p.d), ...det.filter(x => !x.ok)].forEach(x => {
        linhas.push(lin(x, x.u.cod, ''));
        xls.push([rotuloInd(c), x.u.cod, x.temB ? r1(x.pt) : null, x.temA ? r1(x.pa) : null, x.ok ? r1(x.d) : null, null]);
      });
    });
    html += bloco('Evolução contra o mês anterior e o ano anterior',
      `% real: ${fech ? `${P.MES_LABEL} (fechado)` : `${P.MES_LABEL} até ${dataCurtaIso(P.DATA_ONTEM) || 'ontem'}`} contra ${comoAnt}` +
      ` · Δ em pontos percentuais · ano anterior: ${OBRA}`,
      tabelaHtml(['Categoria / unidade', 'Barras', `% ${P.MES_LABEL}`, `% ${M.MES_LABEL}`, 'Δ p.p.', '% ano anterior'], linhas,
        new Set([2, 3, 4, 5]), 'bosTabEvo') +
      `<p class="bosLeg"><span><i class="bosEvAtu"></i>${esc(P.MES_LABEL)}</span><span><i class="bosEvAnt"></i>${esc(comoAnt)}</span>` +
      `<span>Ano anterior: <span class="bosObra">${OBRA}</span> (o dado não existe no payload)</span></p>`, ' id="bosEvo"');
    const xa = aba('Evolução', ['Categoria', 'Unidade', `% ${P.MES_LABEL}`, `% ${M.MES_LABEL}`, 'Δ p.p.', '% ano anterior'], xls,
      [['%', 'Real ÷ Meta (evoDe da Executiva)'], ['% ano anterior', `${OBRA}: o dado não existe no payload`]]);
    return {html:html + rodXls([xa]), abas:[xa]};
  }

  /* ================= COBERTURAS ================= */
  function telaCob(k){
    const e = escopo(), us = unidades(e), inc = k==='tab';
    const nomes = {ics:'ICS GC', nn:'Novos Negócios', tab:'Todos a Bordo 3.0'};
    const itens = k==='ics' ? (GROUPS.ICS_GC || []).filter(x => x!=='VENDAZERO' && !(x==='IMPERDOAVEIS' && !comMeta(A(e.rotas).ind[x])))
      : k==='nn' ? (GROUPS.NOVOS_NEG || []) : itensInc();
    const cols = [{cod:e.cod, rot:e.cod, rotas:e.rotas, tot:true}, ...us];
    // Todos a Bordo: cada coluna soma só as rotas dela que estão no rotasInc do escopo (a regra da cascata)
    const bDe = (it, u) => { if(!inc) return A(u.rotas).ind[it];
      const set = new Set(rotasInc(it, e.rotas)), rs = u.rotas.filter(r => set.has(r));
      return rs.length ? A(rs).ind[it] : null; };
    const cel = (it, u) => { const b = bDe(it, u);
      if(!b || b.unavailable) return u.tot && inc ? `<span class="bosNd">${esc(msgSemMetaInc(it))}</span>` : '<span class="bosNd">—</span>';
      return `${celPct(b)}<small class="bosMR">${fmtN(b.real)} / ${fmtN(b.meta)}</small>`; };
    const cab = ['Item', ...cols.map(u => u.rot)];
    const html = cabTela(`${nomes[k]} · ${e.cod}`) + bloco(`${nomes[k]} por ${e.nivel==='rota' ? 'rota' : nomeNivel(e)}`,
      `Real ÷ Meta · cor pelo ritmo do dia (${P.PACE_ONTEM_PCT}%): verde no ritmo · âmbar até ${AMBAR_PP} p.p. abaixo · ` +
      `vermelho mais de ${AMBAR_PP} p.p. abaixo · "—" sem meta · Real / Meta embaixo` + (inc ? ' · só nas rotas com o item' : ''),
      tabelaHtml(cab, itens.map(it => ({attr:` data-k="${esc(it)}"`, cel:[`<b>${esc(rotuloInd(it))}</b>`, ...cols.map(u => cel(it, u))]})),
        new Set(cab.map((_, i) => i).filter(i => i > 0)), 'bosTabMat'), ' id="bosCob"');
    const nomeAba = {ics:'ICS GC por unidade', nn:'Novos Neg. por unidade', tab:'Todos a Bordo por unidade'}[k];
    const xa = aba(nomeAba, ['Item', ...cols.flatMap(u => [`${u.rot} %`, `${u.rot} Real`, `${u.rot} Meta`])],
      itens.map(it => [rotuloInd(it), ...cols.flatMap(u => { const b = bDe(it, u);
        return b && !b.unavailable ? [comMeta(b) ? b.pct : null, vOuNull(b.real), vOuNull(b.meta)] : [null, null, null]; })]),
      [['%', 'Real ÷ Meta (agrega do painel); Todos a Bordo pelas rotas com o item (rotasInc)']]);
    return {html:html + rodXls([xa]), abas:[xa]};
  }

  /* ================= VENDA ZERO ================= */
  function telaVz(){
    const e = escopo();
    let html = cabTela(`Venda Zero · ${e.cod}`);
    const vz = vzDe(e.rotas);
    if(P.FECHAMENTO || !vz){
      const msg = P.FECHAMENTO ? 'Venda Zero indisponível no fechamento' : 'Venda Zero indisponível neste escopo';
      return {html:html + `<p class="bosAvisoTela" id="bosVzAviso">${msg}</p>`, abas:[aba('Venda Zero', ['Aviso'], [[msg]])]};
    }
    const rs = e.rotas.filter(r => !ehVirtual(r) && !ehNeutraliza(r)).sort(ordemNatural)
      .map(r => ({r, b:A([r]).ind.VENDAZERO})).filter(x => x.b && !x.b.unavailable);
    const soma = rs.reduce((s, x) => s + x.b.gap, 0);
    const peso = x => soma ? x.b.gap / soma * 100 : null;
    html += `<div class="bosCards bosCards4">${[['A reverter', vz.gap, vz.gap > 0 ? 'bosNoT' : 'bosOkT'], ['Meta', vz.meta, ''],
      ['Real (equipamentos com venda zero)', vz.real, ''], ['Revertidos hoje', vz.revertidoHoje || 0, 'bosOkT']].map(([l, v, c]) =>
      `<div class="bosCard bosCardF"><span class="bosCardL">${esc(l)}</span><b class="bosCardN ${c}">${n0(v)}</b></div>`).join('')}</div>`;
    html += bloco('Por rota', 'Neutraliza fora · peso = reverter da rota ÷ soma do reverter das rotas',
      tabelaHtml(['Rota', 'Consultor', 'Meta', 'Real', 'Reverter', 'Peso'], rs.map(x => ({attr:` data-rota="${esc(x.r)}"`,
        cel:[`<b>${esc(x.r)}</b>`, esc(primeiro(consultor(x.r))), n0(x.b.meta), n0(x.b.real),
          `<span class="${x.b.gap > 0 ? 'bosNoT' : 'bosOkT'}">${n0(x.b.gap)}</span>`, peso(x)==null ? '—' : pct1(peso(x))]})),
        new Set([2, 3, 4, 5])), ' id="bosVzRotas"');
    const eq = [];
    rs.forEach(x => (VENDAZERO_CLIENTES[x.r] || []).forEach(q => eq.push([x.r, q])));
    eq.sort((p, q) => q[1].vdz - p[1].vdz || ordemNatural(p[0], q[0]));
    const LIM = CONFIG.LIMITE_LISTA;
    html += `<details class="bosDet bosBloco" id="bosVzEquip"><summary>Equipamentos a reverter (${n0(eq.length)})</summary>` +
      tabelaHtml(['Cliente', 'PV', 'Rota', 'Tipo', 'Dia', 'Geladeiras', 'Revertido hoje'], eq.slice(0, LIM).map(([r, q]) => ({
        cls:q.revertido ? 'bosRisc' : '', cel:[esc(q.nome), esc(q.pv), esc(r), esc(q.tipo || '—'), esc(q.dia || 'sem agenda'),
          n0(q.vdz), q.revertido ? 'Sim' : 'Não']})), new Set([5])) +
      (eq.length > LIM ? `<p class="bosVazio">+ ${n0(eq.length - LIM)} equipamentos — a lista inteira sai no Excel.</p>` : '') + '</details>';
    // nas Análises (Diretoria, Gerência, Supervisão) a tela é o PAINEL com gavetas; o Excel é o mesmo do Back Office
    if(HOST==='dir') html = cabTela(`Venda Zero · ${e.cod}`) + painelVz(e, vz, rs);
    const abas = [aba('Venda Zero', ['Rota', 'Consultor', 'Meta', 'Real', 'Reverter', 'Peso %'], rs.map(x => [x.r,
      primeiro(consultor(x.r)), x.b.meta, x.b.real, x.b.gap, peso(x)==null ? null : r1(peso(x))]),
      [['Reverter', 'gap da Venda Zero da rota (o "reverter N" do Painel de Ritmo)'], ['Peso %', 'reverter da rota ÷ soma das rotas']]),
      aba('VZ equipamentos', ['Cliente', 'PV', 'Rota', 'Tipo', 'Dia', 'Geladeiras', 'Revertido hoje'], eq.map(([r, q]) =>
        [q.nome, q.pv, r, q.tipo || null, q.dia || null, q.vdz, q.revertido ? 'Sim' : 'Não']))];
    return {html:html + rodXls(abas), abas};
  }

  /* ---------- Venda Zero em painel, com gavetas (Análises; KO, 15/12/2026) ----------
     Só nas Análises (HOST 'dir'): o Back Office segue com a tabela de sempre. Nenhuma conta nova: cada número é o
     NUCLEO.agrega das rotas da unidade (o mesmo da tabela, do card e do "reverter N" do Painel de Ritmo) e a lista de
     clientes é a listaVendaZero da cascata. Unidades = as supervisões da gerência (sem a Neutraliza, que não tem Venda
     Zero) ou as rotas da supervisão; numa rota, ela só. Do pior (mais a reverter) para o melhor; empate pelo código.
     Clique na unidade = gaveta com o resumo, as rotas dela (clique numa rota = a gaveta da rota) e os clientes. Os dados
     da gaveta são guardados aqui na montagem (dentro do comSel): o clique roda fora dele. */
  let _vzG = new Map();
  const vzNum = b => ({meta:b.meta, real:b.real, gap:b.gap, rev:b.revertidoHoje || 0, opo:b.oportunidadeHoje || 0});
  function painelVz(e, vz, rs){
    _vzG = new Map();
    const nRev = rs.reduce((s, x) => s + (VENDAZERO_CLIENTES[x.r] || []).length, 0);
    const rotasUn = rotas => rotas.filter(r => rs.some(x => x.r===r)).sort(ordemNatural);
    const un = e.nivel==='gc' ? unidades(e).filter(u => !u.neutra) : e.nivel==='sv' ? unidades(e).filter(u => !u.neutra)
      : [{cod:e.cod.replace(/^Rota /, ''), rot:e.cod, nome:primeiro(consultor(S.rota)), rotas:[S.rota]}];
    const tiles = un.map(u => { const rotas = rotasUn(u.rotas), b = rotas.length ? A(rotas).ind.VENDAZERO : null;
      return b && !b.unavailable ? {...u, rotas, ...vzNum(b)} : null; }).filter(Boolean)
      .sort((a, b) => b.gap - a.gap || ordemNatural(a.cod, b.cod));
    const guarda = (id, tit, x, rotas) => _vzG.set(id, {tit, x, rotas,
      filhos:rotas.length > 1 ? rotas.map(r => ({r, nome:primeiro(consultor(r)), ...vzNum(rs.find(y => y.r===r).b)})) : []});
    guarda('tot', `Venda Zero · ${e.cod}`, vzNum(vz), rotasUn(e.rotas));
    tiles.forEach((t, i) => guarda('u' + i, `Venda Zero · ${t.rot}`, t, t.rotas));
    rs.forEach(x => guarda('r' + x.r, `Venda Zero · Rota ${x.r}`, vzNum(x.b), [x.r]));
    const pctB = t => t.meta > 0 ? Math.min(100, t.real / t.meta * 100) : (t.real > 0 ? 100 : 0);
    const k = (l, v, c, x) => `<div class="vzdK${c ? ' ' + c : ''}"><span class="vzdKL">${esc(l)}</span><b class="vzdKN">${n0(v)}</b>` +
      (x ? `<span class="vzdKX">${esc(x)}</span>` : '') + '</div>';
    let h = `<div class="vzdKs" id="vzdKs">` + k('A reverter', vz.gap, vz.gap > 0 ? 'vzdNo' : 'vzdOk', 'equipamentos acima da meta') +
      k('Meta', vz.meta, '', 'máximo de equipamentos com venda zero') + k('Real', vz.real, '', 'equipamentos com venda zero') +
      k('Revertidos hoje', vz.revertidoHoje || 0, 'vzdOk', 'pelo online de hoje') +
      k('Na agenda hoje', vz.oportunidadeHoje || 0, '', 'clientes a reverter com visita hoje') + '</div>';
    const tile = (t, id) => `<button type="button" class="vzdT ${t.gap > 0 ? 'vzdTNo' : 'vzdTOk'}" data-vz-u="${id}" ` +
      `data-meta="${t.meta}" data-real="${t.real}" data-gap="${t.gap}" aria-label="${esc(`${t.rot}: reverter ${n0(t.gap)}; abrir os clientes`)}">` +
      `<span class="vzdTCab"><b>${esc(t.cod)}</b><span>${esc(t.nome || '')}</span></span>` +
      `<span class="vzdTN">${t.gap > 0 ? n0(t.gap) : '✓'}<small>${t.gap > 0 ? 'a reverter' : 'dentro da meta'}</small></span>` +
      `<span class="vzdBar" aria-hidden="true"><i style="width:${pctB(t).toFixed(1)}%"></i>` +
      (t.meta > 0 && t.real > t.meta ? `<em style="left:${(t.meta / t.real * 100).toFixed(1)}%"></em>` : '') + '</span>' +
      `<span class="vzdTX">Meta ${n0(t.meta)} · Real ${n0(t.real)}</span>` +
      `<span class="vzdTX">revertidos hoje ${n0(t.rev)} · na agenda ${n0(t.opo)}</span></button>`;
    h += bloco(e.nivel==='rota' ? 'A rota' : `Por ${nomeNivel(e)}`, e.nivel==='rota' ? 'Toque para abrir os clientes'
      : `Do maior para o menor a reverter · Neutraliza fora · toque para abrir os clientes`,
      tiles.length ? `<div class="vzdGrade" id="vzdGrade">${tiles.map((t, i) => tile(t, 'u' + i)).join('')}</div>`
        : '<p class="bosVazio">Nenhuma unidade com Venda Zero neste escopo.</p>', ' id="vzdUn"');
    h += `<div class="vzdAcoes"><button type="button" class="bosIr" data-vz-u="tot">Todos os clientes ${esc(e.rot)} (${n0(nRev)}) →</button></div>`;
    return h;
  }
  // a gaveta de uma unidade (ou de todas): resumo, as rotas (com mais de uma) e a lista de clientes da cascata
  function abreVz(id, pai){
    const g = _vzG.get(id); if(!g || typeof abre!=='function') return;
    const x = g.x, volta = pai && _vzG.get(pai);
    abre(g.tit, `reverter ${n0(x.gap)} · meta ${n0(x.meta)} · real ${n0(x.real)} · revertidos hoje ${n0(x.rev)}`,
      (volta ? `<div class="vzdGRotas"><button type="button" class="vzdGR vzdVolta" id="vzdVolta">← ${esc(volta.tit.replace(/^Venda Zero · /, ''))}</button></div>` : '') +
      (g.filhos.length ? `<div class="vzdGRotas" id="vzdGRotas" role="group" aria-label="Rotas">${g.filhos.slice()
        .sort((a, b) => b.gap - a.gap || ordemNatural(a.r, b.r)).map(f => `<button type="button" class="vzdGR ${f.gap > 0 ? 'vzdTNo' : 'vzdTOk'}" ` +
        `data-vz-r="${esc(f.r)}" data-gap="${f.gap}"><b>${esc(f.r)}</b><span>${esc(f.nome)}</span><em>${f.gap > 0 ? n0(f.gap) : '✓'}</em></button>`).join('')}</div>` : '') +
      '<div id="dLista"></div>');
    listaVendaZero(g.rotas);
    document.querySelectorAll('#vzdGRotas [data-vz-r]').forEach(b => { b.onclick = () => abreVz('r' + b.dataset.vzR, id); });
    const v = document.getElementById('vzdVolta'); if(v) v.onclick = () => abreVz(pai);
  }

  /* ================= ESTRUTURA ================= */
  function telaEstrutura(){
    const e = escopo(), f = faltasEstrutura(e), linhas = [], xls = [];
    const add = (nivel, cod, nome, rotas, base, falta, cls) => {
      linhas.push({cls:(falta ? 'bosFalta ' : '') + (cls || ''), attr:` data-cod="${esc(cod)}"`, cel:[esc(nivel), `<b>${esc(cod)}</b>`,
        falta ? `<span class="bosNoT">${esc(falta)}</span>` : esc(nome), rotas==null ? '' : n0(rotas), base==null ? '' : n0(base)]});
      xls.push([nivel, cod, falta || nome, rotas, base]);
    };
    const rotasDo = rs => rs.filter(r => !ehVirtual(r)).sort(ordemNatural);
    const linhaRotas = rs => rotasDo(rs).forEach(r => { const d = nodo(S.gc, r) || {};
      add('Rota', r, titulo(d.consultor || ''), null, d.baseTotal || 0, f.rotas.includes(r) ? 'sem vendedor' : '', 'bosNv3'); });
    if(e.nivel==='gc'){
      const g = String((P.GERENTE_NOMES || {})[S.gc] || '');
      add('Gerência', 'GC.' + S.gc, titulo(g), rotasDo(e.rotas).length, A(e.rotas).tot.baseTotal, f.gerente ? 'sem gerente' : '', 'bosNv1');
      svsVisiveis(S.gc).filter(sv => !ehOculta(sv)).sort(ordemNatural).forEach(sv => {
        const rs = rotasNormais(S.gc, sv);
        add('Supervisão', sv, titulo(nomeSup(sv) || ''), rs.length, A(rs).tot.baseTotal, f.svs.includes(sv) ? 'sem supervisor' : '', 'bosNv2');
        linhaRotas(rs);
      });
      const n = rotasNeutraliza(S.gc);
      if(n.length){ add('Supervisão', SV_NEUTRA, 'rotas sem vendedor fixo (dentro do total)', n.length, A(n).tot.baseTotal, '', 'bosNv2 bosNeuL'); linhaRotas(n); }
    } else if(e.nivel==='sv'){
      add('Supervisão', e.cod, e.neutra ? '' : titulo(nomeSup(S.sv) || ''), rotasDo(e.rotas).length, A(e.rotas).tot.baseTotal,
        f.svs.includes(S.sv) ? 'sem supervisor' : '', 'bosNv2');
      linhaRotas(e.rotas);
    } else linhaRotas(e.rotas);
    const html = cabTela(tituloNivel('Estrutura comercial', e)) + bloco('Gerência → supervisões → rotas',
      'Faltas destacadas: rota sem vendedor (fora Neutraliza, virtuais e EV*), supervisão sem supervisor e gerência sem gerente ' +
      '· ocultas e virtuais fora', tabelaHtml(['Nível', 'Código', 'Nome', 'Rotas', 'Base'], linhas, new Set([3, 4]), 'bosTabEst'),
      ' id="bosEst"');
    const xa = aba('Estrutura', ['Nível', 'Código', 'Nome ou falta', 'Rotas', 'Base'], xls,
      [['Nome ou falta', 'GERENTE_NOMES, NOME_SUPERVISOR e o consultor da rota; a falta no lugar do nome']]);
    return {html:html + rodXls([xa]), abas:[xa]};
  }

  /* ================= FECHAMENTOS (Etapa B) =================
     A conta e o desenho moram no fechamentos.js (FECH); aqui só o escopo da faixa (gerência do menu, supervisão, rota),
     o mês aberto (S.fm) e o estado da carga do arquivo (fetch no-store, à parte do payload). */
  function telaFechamentos(){
    const e = escopo(), est = FECH.estado();
    const tit = tituloNivel('Fechamentos', e) + ' · 3 meses anteriores';
    const esc3 = {gc:S.gc, sv:S.sv, rota:S.rota};
    if(!est.dados){
      const carregando = !!est.carregando || !est.quando;
      const msg = carregando ? FECH.TXT.carregando : FECH.TXT.indisponivel;
      return {html:cabTela(tit) + `<p class="bosAvisoTela${carregando ? ' fchCarga' : ''}" id="fchAviso" role="status">${esc(msg)}</p>` +
        (carregando ? '' : `<p class="bosVazio">${esc(FECH.TXT.indisponivelSub)}</p>`), abas:[FECH.abaIndisponivel()]};
    }
    const md = FECH.monta(est.dados, P, esc3, {ks:GROUPS.VOLUME, rotulo:rotuloInd, oficiais:CONFIG.FLASH_FECHAMENTO_OFICIAL || {}});
    if(!md) return {html:cabTela(tit) + `<p class="bosAvisoTela" id="fchAviso" role="status">${esc(FECH.TXT.indisponivel)}</p>`,
      abas:[FECH.abaIndisponivel()]};
    if(!md.meses.some(m => m.anomes===S.fm)) S.fm = md.meses[0].anomes;
    const abas = FECH.abasExcel(md, esc3);
    return {html:cabTela(tit) + FECH.html(md, S.fm) + rodXls(abas), abas};
  }

  /* ================= PAINEL DE RITMO (Matinais, 14/12/2026) =================
     As páginas do PDF desenhadas na tela, pela rotina de sempre (montaRitmo + RT.desenhaPagina), com o escopo da faixa
     ou, na visão agrupada do menu (MATRIZ e os pares), as páginas de cada gerência do grupo, na ordem, sem somar nada.
     A barra de blocos (22/12/2026, a do Resumo de vendas) escolhe os itens da tela e do PDF. Nenhuma conta nova; sem aba de Excel (o arquivo desta tela é o PDF). */
  function telaRitmo(){
    const e = escopoRitmo();
    const tit = 'Painel de ritmo · ' + (!e ? rotuloGc(S.gc) : e.tipo==='sv' ? e.sv : agrupada() ? e.nome : rotuloGc(e.nome));
    if(P.FECHAMENTO) return {html:cabTela(tit) + `<p class="bosAvisoTela" id="bosRtAviso" role="status">${esc(TXT.fechamento)}</p>`, abas:[]};
    const pgs = e ? montaRitmo(P, RT.comBlocos(e)).paginas : [], barra = RT.barraBlocos();
    if(!pgs.length) return {html:cabTela(tit) + barra + '<p class="bosAvisoTela" id="bosRtAviso" role="status">Nada para exportar neste filtro</p>', abas:[]};
    const sub = `${pgs.length} ${pgs.length===1 ? 'página' : 'páginas'} no PDF (1280 x 720) · só dados reais, até o último dia útil fechado · menos blocos ligados, letra maior` +
      (agrupada() ? ' · uma gerência depois da outra, cada uma com a página dela e as das supervisões, sem somar' : '');
    const folhas = pgs.map((pg, i) => `<div class="bosRtFolha" data-i="${i}" data-gc="${esc(pg.gc)}" data-nivel="${esc(pg.nivel)}"` +
      ` data-sv="${esc(pg.sv)}">${RT.desenhaPagina(pg)}</div>`).join('');
    return {html:cabTela(tit) + barra + bloco('Páginas do Painel de ritmo', sub, `<div class="bosRtPrev" id="bosRtPrev">${folhas}</div>`,
      ' id="bosRt"'), abas:[]};
  }
  // a página do PDF tem 1280 px: na tela ela encolhe para a largura do bloco (só a vista; o PDF sai do zero, no palco)
  let _roRt = null;     // remede quando o bloco muda de largura (janela, menu recolhido)
  function escalaRitmo(corpo){
    const prev = corpo.querySelector('#bosRtPrev'); if(!prev) return;
    if(typeof ResizeObserver!=='undefined'){
      if(!_roRt) _roRt = new ResizeObserver(es => es.forEach(en => { if(en.target.isConnected) escalaRitmo(en.target.parentNode); }));
      if(!prev.dataset.ro){ prev.dataset.ro = '1'; _roRt.observe(prev); }
    }
    const w = prev.clientWidth, k = w > 0 ? Math.min(1, w / 1280) : 1;
    prev.querySelectorAll('.bosRtFolha').forEach(f => { f.style.width = (1280 * k) + 'px'; f.style.height = (720 * k) + 'px';
      const pg = f.firstElementChild; if(pg) pg.style.transform = `scale(${k})`; });
  }

  /* ---------- montagem de uma tela (HTML e abas do Excel), sempre dentro do comSel ---------- */
  const MONTA = {fechamentos:telaFechamentos, resumo:telaResumo, base:() => telaClientes('base'), semcompra:() => telaClientes('semcompra'),
    tendencia:telaTendencia, dim:telaDim, evolucao:telaEvolucao, ics:() => telaCob('ics'), nn:() => telaCob('nn'),
    tab:() => telaCob('tab'), vz:telaVz, estrutura:telaEstrutura, ritmo:telaRitmo};
  const monta = k => comSel(() => MONTA[k]());

  /* ---------- menu lateral ---------- */
  function menuEl(){
    let el = $$('bosMenu');
    if(el) return el;
    const bo = $$('bo');
    if(!bo) return null;
    el = document.createElement('nav');
    el.className = 'bosMenu'; el.id = 'bosMenu';
    el.setAttribute('aria-label', 'Telas do Back Office');
    bo.insertBefore(el, bo.firstChild);
    bo.classList.add('bosPag');
    el.onclick = ev => {
      const b = ev.target.closest('[data-tela]');
      if(b){ vai(b.dataset.tela); return; }
      if(ev.target.closest('#bosRecolhe')){ S.recolhido = !S.recolhido; pintaMenu(); return; }
      if(ev.target.closest('#bosRecarga')) return atualizaPainel();
      if(ev.target.closest('#bosCasa')) return saiDoAcesso('');
      if(ev.target.closest('#bosTudo')) return exporta(true);
    };
    el.onchange = ev => { if(ev.target.id==='bosGcMenu' && CTX) CTX.muda(ev.target.value); };
    return el;
  }
  // a setinha e a casinha do painel lateral das outras telas: o desenho mora só no index.html
  function icoBtn(id){ const g = document.querySelector(`#${id} svg`); return g ? g.outerHTML : ''; }
  function pintaMenu(){
    const el = menuEl(); if(!el) return;
    const foco = document.activeElement && document.activeElement.id==='bosGcMenu';
    // seções e nomes do MENU; quais telas existem hoje, do telasDoMenu (o TELAS segue na ordem das abas do Excel)
    const nums = comSel(numerosMenu), ts0 = telasDoMenu();
    const secs = MENU.map(([sec, itens]) => [sec, itens.map(([k, nome]) => ({...ts0.find(t => t.k===k), nome})).filter(t => t.k)]);
    $$('bo').classList.toggle('bosRecolhido', !!S.recolhido);
    // a data de hoje sai do payload (cadDataHoje: DATA_ONTEM + DIA_SEMANA), nunca do relógio; sem ela, o mês, como antes
    const hoje = !P.FECHAMENTO && typeof cadDataHoje==='function' ? dataCurtaIso(cadDataHoje(P)) : '';
    const dia = P.FECHAMENTO ? `Fechamento ${P.MES_LABEL}` : (hoje ? `Hoje <b>${hoje}</b> · dia útil` : 'Dia útil') +
      ` <b>${P.DIA_HOJE}</b> de <b>${P.TOTAL_DIAS_UTEIS}</b>${hoje ? '' : ` · ${esc(mesCurto())}`}`;
    const ate = dataCurtaIso(P.DATA_ONTEM), hh = horaOnline();
    // online de outro dia de trabalho: o aviso da tag no lugar da hora (o ONLINE não vale, a hora sai vazia)
    const stO = statusAtualizado(), velho = stO && stO.velho ? stO.texto : '';
    el.innerHTML = `<div class="bosMTopo"><div class="bosMarca"><img src="assets/simbolo-fundo-escuro.png" alt="" width="16" height="34"></div>` +
      `<button type="button" class="bosRecolhe" id="bosRecolhe" aria-expanded="${!S.recolhido}" ` +
      `title="${S.recolhido ? 'Abrir o menu' : 'Recolher o menu'}">${S.recolhido ? '»' : '«'}</button></div>` +
      `<div class="bosMCorpo"><div class="bosMTit">Back Office</div><div class="bosMSub">Desempenho de Rotas</div>` +
      `<div class="bosMRit" id="bosMRit"><span>Ritmo esperado <b class="bosMRitP">${P.PACE_ONTEM_PCT}%</b></span>` +
      `<span id="bosMDia">${dia}</span><span id="bosMAte">${ate ? (P.FECHAMENTO ? `Dados até ${ate}` : `D-1: ${ate}`) : 'Dados do payload'}` +
      `${velho ? ` · <span class="bosMVelho">${esc(velho)}</span>` : hh ? ` · <span class="${corHora(stO)}">online ${hh}</span>` : ''}</span></div>` +
      (CTX ? `<label class="bosMFil"><span>Gerência</span><select id="bosGcMenu" title="Vale para todas as páginas; ` +
        `as visões agrupadas valem no Painel de ritmo; nas outras, vale a 1ª gerência do grupo">${CTX.opcoes}</select></label>` : '') +
      secs.map(([sec, ts]) => `<div class="bosMSec"><div class="bosMSecT">${esc(sec)}</div>` + ts.map(t => {
        const on = ABA===t.k, id = t.nativa ? `boAba-${t.k}` : `bosIt-${t.k}`;
        return `<button type="button" class="bosMIt${on ? ' on' : ''}" id="${id}" data-tela="${t.k}"${on ? ' aria-current="page"' : ''}>` +
          `<span class="bosMItT">${esc(t.nome)}${t.obra ? ` <span class="bosObra">${OBRA}</span>` : ''}</span>` +
          (nums[t.k] ? `<span class="bosMItN">${esc(nums[t.k])}</span>` : '') + '</button>'; }).join('') + '</div>').join('') +
      `<div class="bosMRod"><button type="button" class="bosMBtn bosMTudo" id="bosTudo">${esc(TXT.tudo)}</button>` +
      `<div class="bosMBtns"><button type="button" class="bosMBtn" id="bosRecarga" aria-label="Atualizar o painel" title="Atualizar o painel">${icoBtn('btnRecarga')}<span>Atualizar</span></button>` +
      `<button type="button" class="bosMBtn" id="bosCasa" aria-label="Voltar para a entrada" title="Voltar para a entrada">${icoBtn('btnCasa')}<span>Entrada</span></button></div>` +
      `<div class="bosMCred">${typeof creditosHtml==='function' ? creditosHtml('escuro') : esc(CONFIG.CREDITOS)}</div></div></div>`;
    // o que é das telas novas (faixa e corpo) só aparece nelas; o cabeçalho e o rodapé de sempre, só na Tabela e no Caderno
    const nova = ehTela(ABA);
    for(const id of ['bosFaixa', 'bosCorpo']){ const x = $$(id); if(x) x.hidden = !nova; }
    const bo = $$('bo');
    for(const x of [bo.querySelector('.boTopo'), $$('boRod')]) if(x) x.classList.toggle('bosOff', nova);
    const g = $$('bosGcMenu');
    if(g && CTX){ g.value = CTX.escopo; if(foco) g.focus({preventScroll:true}); }
  }
  function vai(k, extra){
    if(!S || !tela(k) || (HOST==='dir' && !TELAS_DIR.includes(k))) return;
    if(extra && extra.sc) S.sc = extra.sc;
    if(TROCA) TROCA(k);
    else { ABA = k; render(); }
    const c = $$('bosCorpo');
    if(c && ehTela(k)) c.scrollIntoView && window.scrollTo(0, 0);
  }

  /* ---------- faixa de filtros ---------- */
  function faixaEl(){
    let el = $$('bosFaixa');
    if(el) return el;
    const h = HOST, bo = raiz(), topo = h==='dir' ? DIR.topo : bo && bo.querySelector('.boTopo');
    if(!bo) return null;
    el = document.createElement('div');
    el.className = 'bosFaixa'; el.id = 'bosFaixa';
    el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Filtros');
    const corpo = document.createElement('div');
    corpo.className = 'bosCorpo'; corpo.id = 'bosCorpo';
    corpo.setAttribute('aria-live', 'off');
    bo.insertBefore(corpo, topo ? topo.nextSibling : null);
    bo.insertBefore(el, corpo);
    el.onchange = ev => naHost(h, () => {
      const id = ev.target.id, v = ev.target.value;
      if(id==='bosSv'){ if(trava()) return render(); S = {...S, sv:v, rota:''}; }
      else if(id==='bosRota') S = {...S, rota:v};
      else if(id==='bosDia') S = {...S, dia:v};
      else if(id==='bosCanal') S = {...S, canal:v};
      else if(id==='bosKa') S = {...S, ka:v};
      else return;
      render();
    });
    el.onclick = ev => naHost(h, () => {
      if(ev.target.closest('#bosRitmo')) return exportaRitmo();   // só na tela do Painel de ritmo
      if(ev.target.closest('#bosXlsx')) return exporta(false);
    });
    return el;
  }
  const opt = (v, rot, cur, dis) => `<option value="${esc(v)}"${v===cur ? ' selected' : ''}${dis ? ' disabled' : ''}>${esc(rot)}</option>`;
  const chipSel = (id, rot, opts, on, title) => `<label class="bosChip${on ? '' : ' bosChipOff'}"${!on && title ? ` title="${esc(title)}"` : ''}>` +
    `<span>${esc(rot)}</span><select id="${id}"${on ? '' : ` disabled title="${esc(title || '')}"`}>${opts}</select></label>`;
  function pintaFaixa(){
    const el = faixaEl(); if(!el || !ehTela(ABA)) return;
    const foco = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : '';
    const svs = trava() ? opt(trava(), rotuloSv(trava()), S.sv) : opt('', 'todas', S.sv) + svsVisiveis(S.gc).slice().sort(ordemNatural).map(s => opt(s, rotuloSv(s), S.sv)).join('') +
      (rotasNeutraliza(S.gc).length ? opt(SV_NEUTRA, SV_NEUTRA, S.sv) : '');
    const rs = (S.sv===SV_NEUTRA ? rotasNeutraliza(S.gc) : S.sv ? rotasNormais(S.gc, S.sv) : rotasDe(S.gc, '').filter(r => !ehVirtual(r)))
      .slice().sort(ordemNatural);
    const rotas = opt('', 'todas', S.rota) + rs.map(r => opt(r, `${r} · ${primeiro(consultor(r))}`, S.rota)).join('');
    const dias = DIAS_FILTRO.map(([v, rot]) => opt(v, v==='Todos' ? 'todos' : rot, S.dia)).join('');
    const {canais, kas} = comSel(() => {
      const rl = rotasListas(), seg = new Set();
      rl.forEach(r => (CLIENT_ROSTER[r] || []).forEach(c => seg.add(SEGS[c[2]] || '')));
      return {canais:[...seg].filter(Boolean).sort((a, b) => a.localeCompare(b)),
        kas:[...new Set([...gruposRede(rl).values()].map(g => g.nome))].sort((a, b) => a.localeCompare(b))};
    });
    if(S.canal && !canais.includes(S.canal)) S.canal = '';
    if(S.ka && !kas.includes(S.ka)) S.ka = '';
    const fech = !!P.FECHAMENTO, rit = ABA==='ritmo', grp = rit && agrupada(), rv = ABA==='resvendas';
    el.innerHTML = `<span class="bosFRot">Filtros</span>` +
      `<span class="bosFGc" title="${HOST!=='dir' ? 'A gerência se escolhe no menu' : ACESSO.perfil==='dir' ?
        'A gerência se escolhe no filtro da Diretoria ou na barra da página' : ACESSO.perfil==='sv' ? 'A gerência e a supervisão são as do acesso' :
        'A gerência é a do acesso'}">${esc(grp ? CTX.nome : rotuloGc(S.gc))}</span>` + chipSel('bosSv', 'Supervisão', svs, !grp, TXT.soGc) +
      chipSel('bosRota', 'Rota', rotas, !grp && !rv, rv ? TXT.soRv : TXT.soGc) +
      chipSel('bosDia', 'Dia', dias, COM_DIA.has(ABA), TXT.soClientes) +
      chipSel('bosCanal', 'Canal', opt('', 'todos', S.canal) + canais.map(c => opt(c, c, S.canal)).join(''), COM_CANAL.has(ABA), TXT.soCanal) +
      chipSel('bosKa', 'Key Account', opt('', 'todas', S.ka) + kas.map(c => opt(c, c, S.ka)).join(''), COM_CANAL.has(ABA), TXT.soCanal) +
      (rv ? '' : '<div class="bosFAcoes">' + (rit ? `<button type="button" class="bosBtn bosBtnPri" id="bosRitmo"${fech || !escopoRitmo() ? ' disabled' : ''} title="` +
      `${fech ? TXT.fechamento : 'Exportar o Painel de Ritmo em PDF (só dados reais)'}">${TXT.ritmo}</button>` :
      `<button type="button" class="bosBtn bosBtnPri" id="bosXlsx" title="Exportar esta tela em Excel">${TXT.xlsx}</button>`) + '</div>') +
      `<span id="bosAviso" class="sr-only" role="status" aria-live="polite"></span>`;
    if(foco && $$(foco)) $$(foco).focus({preventScroll:true});
  }

  /* ---------- Painel de Ritmo com o escopo da faixa (a rotina de sempre: RT.exporta) ----------
     Gerência = a página da gerência e as das supervisões; supervisão = só a dela; "Neutraliza" = a gerência (como o
     filtro do painel); rota = a supervisão da rota (o Painel de Ritmo não tem página de rota; Neutraliza = a gerência).
     Visão agrupada do menu (MATRIZ = G1 + G2 + G3 e os pares de CONFIG.GC_GRUPOS) = {tipo:'gc', gcs, nome}: as páginas de
     cada gerência do grupo, na ordem, como o backoffice.js já fazia na Tabela (supervisão e rota não valem). */
  const agrupada = () => HOST==='bo' && !!CTX && Array.isArray(CTX.gcs) && CTX.gcs.length > 1;
  function escopoRitmo(){
    if(!S) return null;
    if(agrupada()){ const gcs = CTX.gcs.filter(g => DATA[g]); return gcs.length ? {tipo:'gc', gcs, nome:CTX.nome} : null; }
    if(!DATA[S.gc]) return null;
    const sv = S.rota ? (ehNeutraliza(S.rota) ? '' : rotaSv(S.gc, S.rota)) : S.sv===SV_NEUTRA ? '' : S.sv;
    return sv ? {tipo:'sv', gcs:[S.gc], sv, nome:sv} : {tipo:'gc', gcs:[S.gc], nome:S.gc};
  }
  // Resumo de vendas: a gerência do menu (o grupo vale como a 1ª gerência dele, a regra das telas), a supervisão da faixa
  // ("Neutraliza" = a gerência); a rota da faixa não vale (a visão "Rota" do resumo escolhe a rota)
  const escopoRv = () => S.sv && S.sv!==SV_NEUTRA ? {nivel:'sv', gc:S.gc, sv:S.sv} : {nivel:'gc', gc:S.gc};
  function exportaRitmo(){
    const e = escopoRitmo(); if(!e || P.FECHAMENTO) return;
    RT.exporta(RT.comBlocos(e), {el:$$('bosRitmo'), rotulo:TXT.ritmo, aviso:'bosAviso'});
  }

  /* ---------- Excel ----------
     "Exportar Excel" (faixa) = a tela aberta; "Exportar tudo" (menu) = uma aba por tela + Metadados. Números como NÚMERO,
     já arredondados como a tela; "—" = célula vazia; nenhuma fórmula. Nome com a data do PAYLOAD (RT.diaArq()). */
  const nomeArquivo = tudo => `BackOffice_${tudo ? 'Completo' : (tela(ABA) || {}).arq || 'Tela'}_${String(S.gc).replace(/[^\w.+-]+/g, '_')}_${RT.diaArq()}.xlsx`;
  const telasExp = () => telasDoMenu().filter(t => !t.nativa && !t.pdf).map(t => t.k);
  function abasDe(tudo){
    const ks = tudo ? telasExp() : [ABA];
    const salva = {sc:S.sc};
    const out = [];
    ks.forEach(k => { monta(k).abas.forEach(a => out.push({...a, tela:k})); });
    Object.assign(S, salva);
    return out;
  }
  function metadados(abas, tudo){
    const fil = [['Gerência', rotuloGc(S.gc)], ['Supervisão', S.sv || 'todas'], ['Rota', S.rota || 'todas'],
      ['Dia de visita', S.dia], ['Canal', S.canal || 'todos'], ['Key Account', S.ka || 'todas']];
    return [['Campo', 'Valor', ''], ['Arquivo', tudo ? 'Completo (todas as telas)' : (tela(ABA) || {}).rot, ''],
      ['Escopo', comSel(() => escopo().cod), ''], ...fil.map(f => [...f, '']),
      ['Data do payload (dados até)', P.DATA_ONTEM || '', ''], ['Online atualizado em', onlineAtualizadoEm(), ''],
      ['Mês de referência', P.MES_LABEL || '', ''], ['Dia útil', `${P.DIA_HOJE}/${P.TOTAL_DIAS_UTEIS}`, ''],
      ['Fechamento', P.FECHAMENTO ? 'sim' : 'não', ''], ['Ritmo esperado %', P.PACE_ONTEM_PCT, ''], ['', '', ''],
      ['Aba', 'Coluna', 'Regra'], ...abas.flatMap(a => a.regras.map(r => [a.nome, r[0], r[1]])),
      ['Todas', 'todas', 'célula vazia = sem dado ("—" na tela); os números saem das mesmas funções do painel, arredondados como a tela']];
  }
  function montaPlanilha(wb, abas, tudo, meta = metadados(abas, tudo)){
    const usados = new Set();
    abas.forEach(a => {
      let nome = a.nome.replace(/[\[\]:*?/\\]/g, ' ').slice(0, 31), i = 2;
      while(usados.has(nome)) nome = `${a.nome.slice(0, 28)} ${i++}`;
      usados.add(nome);
      const ws = wb.addWorksheet(nome);
      ws.addRow(a.cab).font = {bold:true};
      a.linhas.forEach(l => ws.addRow(l.map(v => vOuNull(v===undefined ? null : v))));
      ws.columns.forEach((c, j) => { c.width = j===0 ? 30 : 16; });
      ws.views = [{state:'frozen', ySplit:1}];
    });
    const m = wb.addWorksheet('Metadados');
    meta.forEach((r, i) => { const row = m.addRow(r); if(i===0 || r[0]==='Aba') row.font = {bold:true}; });
    m.columns.forEach(c => { c.width = 30; });
    return wb;
  }
  function baixa(blob, nome){
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function exporta(tudo){
    // o anfitrião (Back Office ou Análises da Diretoria) é o da chamada: depois de cada await, as contas voltam a ele
    const h = HOST, pronto = () => naHost(h, () => ativo() && !!P);
    if(ocupado || !pronto()) return;
    const b = $$(tudo ? 'bosTudo' : 'bosXlsx'), rot = tudo ? TXT.tudo : TXT.xlsx;
    // o arquivo dos fechamentos vem à parte do payload: garante a carga antes de montar as abas (falha = a aba de aviso)
    if(temFech() && naHost(h, () => tudo || ABA==='fechamentos')) await FECH.garante();
    if(ocupado || !pronto()) return;
    const {abas, meta, nome} = naHost(h, () => { const abas = abasDe(tudo);
      return {abas, meta:metadados(abas, tudo), nome:nomeArquivo(tudo)}; });
    ocupado = true;
    if(b){ b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = TXT.exportando; }
    let msg = '';
    try{
      try{ await RS.carregaScript(CONFIG.CDN.exceljs, 'ExcelJS'); }
      catch(err){ msg = TXT.semConexao; return; }
      const wb = montaPlanilha(new window.ExcelJS.Workbook(), abas, tudo, meta);
      const buf = await wb.xlsx.writeBuffer();
      baixa(new Blob([buf], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), nome);
      msg = 'Excel salvo: ' + nome;
    }catch(err){ msg = TXT.erro; }
    finally{
      ocupado = false;
      const bb = $$(tudo ? 'bosTudo' : 'bosXlsx');
      if(bb){ bb.removeAttribute('aria-busy'); bb.disabled = false; bb.textContent = rot; }
      const av = $$('bosAviso'); if(av && msg) av.textContent = msg;
    }
  }

  /* ---------- desenho ---------- */
  function liga(corpo){
    // cada evento roda no anfitrião em que a tela foi desenhada (o Back Office ou as Análises da Diretoria)
    const h = HOST, em = fn => (...xs) => naHost(h, () => fn(...xs));
    corpo.querySelectorAll('[data-ir]').forEach(b => { b.onclick = em(() => vai(b.dataset.ir, {sc:b.dataset.sc})); });
    corpo.querySelectorAll('[data-sc]:not([data-ir])').forEach(b => { b.onclick = em(() => { S.sc = b.dataset.sc; render(); }); });
    corpo.querySelectorAll('[data-vz-u]').forEach(b => { b.onclick = () => abreVz(b.dataset.vzU); });
    corpo.querySelectorAll('[data-dim]').forEach(b => { b.onclick = em(() => { if(b.disabled) return; S.dim = b.dataset.dim; render(); }); });
    // blocos do Painel de ritmo (o foco volta para o botão; o último ligado não desliga)
    corpo.querySelectorAll('[data-rt-bl]').forEach(b => { b.onclick = em(() => { const k = b.dataset.rtBl;
      if(!RT.alterna(k)){ const av = $$('bosAviso'); if(av) av.textContent = 'Deixe pelo menos um bloco ligado.'; return; }
      render(); const n = corpo.querySelector(`[data-rt-bl="${k}"]`); if(n) n.focus({preventScroll:true}); }); });
    const cat = $$('bosCat'); if(cat) cat.onchange = em(() => { S.cat = cat.value; render(); });
    // abas dos meses dos Fechamentos (clique e ← → Home End); o foco vai para a aba escolhida
    const fm = em((v, foca) => { S.fm = v; render(); if(foca){ const t = $$('fchAba-' + v); if(t) t.focus({preventScroll:true}); } });
    corpo.querySelectorAll('[data-fm]').forEach(b => { b.onclick = () => fm(b.dataset.fm, true); });
    const ab = corpo.querySelector('.fchAbas'); if(ab && temFech()) ab.onkeydown = ev => FECH.teclaAbas(ev, fm);
    const q = $$('bosQ');
    if(q) q.oninput = em(() => { S.q = q.value;
      const l = comSel(() => listaClientesTela(ABA, ABA==='semcompra' && S.sc==='Hoje' ? 'Hoje' : S.dia));
      const alvo = $$('bosLista'); if(alvo) alvo.innerHTML = comSel(() => listaHtml(l)); });
    // os medidores levam ao detalhe por unidade (Tendência por categoria)
    corpo.querySelectorAll('#bosGauges .gCard[role="button"]').forEach(g => clicavel(g, em(() => vai('tendencia'))));
  }
  function render(){
    if(!ativo() || !P) return;
    if(HOST==='bo') pintaMenu();
    if(!ehTela(ABA)) return;
    // Fechamentos: o arquivo é carregado na 1ª vez (e de novo depois de PAYLOAD_POLL_MS); ao chegar, redesenha
    // (nas Análises da Diretoria, quem redesenha é o app.js, que confere se a tela ainda está aberta)
    if(ABA==='fechamentos' && temFech() && FECH.precisa()){
      const h = HOST;
      FECH.carrega().then(() => { if(h==='dir'){ if(DIR.redesenha) DIR.redesenha(); }
        else if(ativo() && ABA==='fechamentos') render(); });
    }
    pintaFaixa();
    const corpo = $$('bosCorpo'); if(!corpo) return;
    if(ABA==='resvendas'){
      corpo.dataset.tela = ABA;
      return RV.monta(corpo, escopoRv());
    }
    if(corpo.dataset.rv){ corpo.removeAttribute('data-rv'); corpo.onclick = corpo.onchange = null; }
    const foco = document.activeElement && document.activeElement.id==='bosQ';
    const m = monta(ABA);
    corpo.innerHTML = m.html;
    corpo.dataset.tela = ABA;
    liga(corpo);
    encaixa(corpo);
    if(ABA==='ritmo') escalaRitmo(corpo);
    if(foco && $$('bosQ')){ const q = $$('bosQ'); q.focus({preventScroll:true}); q.setSelectionRange(q.value.length, q.value.length); }
  }
  // a tela do menu marcada pelo backoffice.js (ST.aba); troca = a função de troca de lá
  // ctx = o escopo do backoffice.js; outra gerência zera os outros filtros
  function menu(k, troca, ctx){
    if(S && k!==ABA) S.q = '';           // a busca é da lista da tela aberta
    ABA = k; TROCA = troca || TROCA; CTX = ctx || CTX;
    if(!S) return;
    if(CTX && CTX.gc && CTX.gc!==S.gc) S = {...S, gc:CTX.gc, sv:'', rota:'', dia:'Todos', canal:'', ka:'', q:''};
    render();
  }

  /* ---------- entrar e sair ---------- */
  function entra(a){
    S = {gc:a.gc, sv:'', rota:'', dia:'Todos', canal:'', ka:'', sc:'Todos', q:'', dim:'canal', cat:GROUPS.VOLUME[0], recolhido:false,
      fm:''};
    ABA = TELA_INICIAL;
    if(temFech()) FECH.zera();         // cada entrada lê o arquivo de novo
  }
  function sai(){
    S = null; CTX = null;
    const bo = $$('bo');
    for(const id of ['bosMenu', 'bosFaixa', 'bosCorpo']){ const x = $$(id); if(x) x.remove(); }
    if(bo){ bo.classList.remove('bosPag', 'bosRecolhido');
      for(const x of [bo.querySelector('.boTopo'), $$('boRod')]) if(x) x.classList.remove('bosOff'); }
  }

  /* ---------- Análises da Diretoria (10/12/2026) ----------
     O app.js chama analise() com a raiz (a página #ana), o elemento depois do qual entram a faixa e o corpo (a barra da
     página), a tela (uma de TELAS_DIR), a gerência (uma das 16) e quem redesenha quando o fechamentos.json chega. A tela é
     a MESMA do Back Office: as mesmas funções de montagem (MONTA), a mesma faixa e o mesmo Excel ("Exportar Excel" da
     faixa). Estado próprio (DIR.S), guardado enquanto a página está aberta; outra gerência zera supervisão, rota e filtros,
     como o menu do Back Office. */
  function analise(o){
    DIR.raiz = o.raiz; DIR.topo = o.topo; DIR.redesenha = o.redesenha || null;
    const k = TELAS_DIR.includes(o.tela) ? o.tela : TELAS_DIR[0], tv = o.sv || '';
    if(DIR.S && DIR.trava!==tv) DIR.S = null;   // outra supervisão travada (outra entrada): começa do zero
    DIR.trava = tv;
    if(!DIR.S){
      DIR.S = {gc:o.gc, sv:tv, rota:'', dia:'Todos', canal:'', ka:'', sc:'Todos', q:'', dim:'canal', cat:GROUPS.VOLUME[0],
        recolhido:false, fm:''};
      if(temFech()) FECH.zera();        // como a entrada do Back Office: a 1ª abertura lê o arquivo de novo
    }
    else if(DIR.S.gc!==o.gc) DIR.S = {...DIR.S, gc:o.gc, sv:tv, rota:'', dia:'Todos', canal:'', ka:'', q:''};
    // a trava vale sempre: a supervisão é a do acesso e a rota, uma das dela
    if(tv && (DIR.S.sv!==tv || (DIR.S.rota && !rotasNormais(o.gc, tv).includes(DIR.S.rota)))) DIR.S = {...DIR.S, sv:tv, rota:''};
    if(k!==DIR.aba) DIR.S.q = '';       // a busca é da lista da tela aberta
    DIR.aba = k;
    emDir(render);
  }
  // a página saiu (outra aba): a faixa e o corpo saem com ela; o estado fica
  function analiseSai(){ DIR.raiz = DIR.topo = DIR.redesenha = null; }
  // a Diretoria saiu (casa, virada do dia, outra entrada): estado zerado
  function analiseZera(){ analiseSai(); DIR.S = null; DIR.aba = TELAS_DIR[0]; DIR.trava = ''; }

  // o que o backoffice.js chama (entra/sai/menu/ehTela) e o que os testes leem
  return {entra, sai, menu, render, ehTela, ativo, TELA_INICIAL, TELAS, FAIXAS_MAPA, AMBAR_PP, TOP_PRIORIDADE,
    TELAS_DIR, analise, analiseSai, analiseZera,
    estadoDir:() => DIR.S ? {...DIR.S, tela:DIR.aba, trava:DIR.trava} : null,
    montaDir:k => DIR.S ? emDir(() => monta(k)) : null, abasDir:() => DIR.S ? emDir(() => abasDe(false)) : null,
    estado:() => S ? {...S, tela:ABA} : null, escopo:() => S ? comSel(escopo) : null,
    prioridades:() => S ? comSel(prioridades) : [], monta, abasDe, nomeArquivo, escopoRitmo, vai};
})();
