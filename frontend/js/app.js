/* Desempenho de Rotas · núcleo do painel.
   Dados: data/payload.json (base do mês) e data/online.json (vendas do dia),
   ambos gerados pelo back-end a partir do SAP Datasphere (OData). */
let P = null;
let DATA,LABELS,GROUPS,CLIENT_ROSTER,CLIENTES_HOJE,OPORTUNIDADES_DIA,VISITAS_DIA,SEGS,DIAS,COBERTOS,SEM_COMPRA_HOJE,VENDAZERO_CLIENTES,COMODATO_ATIVOS,REVERTIDO_HOJE,OPORTUNIDADE_HOJE;
const KSTT_SEG = new Set(['LANCHONETE','RESTAURANTE','BOTECO','PADARIAS']);

// aba ativa: 'EXEC' (visão executiva: aba Diretoria, Gerencial ou Supervisão, pelo perfil) | 'VOLUME' | 'ICS_GC' | 'NOVOS_NEG' | 'INCENTIVO' | 'PREMIA'; ao entrar, Executiva (Rota: Volume)
let ONLINE = null, ONLINE_BRUTO = null, aba='EXEC';   // ONLINE = o online que VALE (do dia de trabalho de hoje; senão null); ONLINE_BRUTO = o arquivo como veio, só para a tag
let filtroCards = 'todos';     // filtro rápido dos cards da aba: 'todos' | 'abaixo' | 'ritmo' (ver filtraCards)

/* ---------- utilitários ---------- */
const $ = id => document.getElementById(id);
const ESC_MAP = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc = v => String(v==null?'':v).replace(/[&<>"']/g, ch=>ESC_MAP[ch]);
const titulo = NUCLEO.titulo;
function nomeSv(sv){
  const n = ((P && P.NOME_SUPERVISOR)||{})[sv];
  if(!n) return '';
  if(/SEM VENDEDOR/i.test(n)) return 'sem vendedor';
  return titulo(n.split(/\s+/)[0]);
}
const rotuloSv = sv => { const n = nomeSv(sv); return n ? `${sv} · ${n}` : sv; };
/* Neutraliza e virtuais (por rota, em qualquer gerência) e ocultas (por supervisão): listas únicas no back-end
   (mapeamento.py), no payload em NEUTRALIZA_ROTAS, VIRTUAIS_ROTAS, OCULTAS e GC_SEM_OCULTAS.
   Neutraliza: Meta e Real de Volume, ICS GC e Novos Negócios no total da gerência; na cascata e no filtro de
   supervisão aparecem juntas como "Neutraliza" (rotas e clientes dentro); fora das supervisões, do Resumo, do
   "puxa a média" e da Venda Zero (que já vem indisponível do back-end). Virtuais: ocultas em tudo, só no total.
   Clientes em rotas EV* (EVENTUAIS_ROTAS, também em VIRTUAIS_ROTAS): uma rota oculta por gerência, só com o Real
   de volume e de cobertura (meta 0), tratada como virtual; na cascata, nota própria.
   Ocultas: fora do "puxa a média" e das listas de clientes; na gerência AT nenhuma supervisão é oculta.
   CONFIG.SV_EXCLUIDOS só vale para payload antigo, sem essas chaves. */
const SV_NEUTRA = 'Neutraliza';    // "supervisão" do filtro e da cascata que junta as rotas Neutraliza da gerência
const gcDoSv = sv => String(sv||'').split('.')[1] || '';
const semOcultas = sv => ((P && P.GC_SEM_OCULTAS) || ['AT']).includes(gcDoSv(sv));
const ehNeutraliza = r => ((P && P.NEUTRALIZA_ROTAS) || []).includes(r);
const ehEventual = r => ((P && P.EVENTUAIS_ROTAS) || []).includes(r);
// a rota oculta das eventuais ('-EV') já vem em VIRTUAIS_ROTAS; conferida aqui também, para nunca aparecer em lista
const ehVirtual = r => ((P && P.VIRTUAIS_ROTAS) || []).includes(r) || ehEventual(r);
const ehNormal = r => !ehNeutraliza(r) && !ehVirtual(r);
const ehOculta = sv => !semOcultas(sv) && ((P && P.OCULTAS) ? P.OCULTAS.includes(sv)
  : CONFIG.SV_EXCLUIDOS.includes(sv));
// supervisões sem SUP/VEND de verdade ("ROTA SEM VENDEDOR" / Neutraliza / ocultas)
// não entram na comparação "quem mais puxa a média para baixo"
const svExcluido = sv => sv===SV_NEUTRA || (!semOcultas(sv) && (ehOculta(sv)
  || /SEM VENDEDOR/i.test(((P && P.NOME_SUPERVISOR)||{})[sv]||'')));
// rótulo de indicador: LABELS do payload ou, para o volume extra (Del Valle Frut), VOLUME_EXTRA; rotuloFront (config.js)
// troca o do macro VOL DEST+ART+CND por CONFIG.ROTULO_VOLUME_NOVOS
const rotuloInd = k => rotuloFront(k, (LABELS||{})[k] || (((P && P.VOLUME_EXTRA)||{})[k]||{}).label);
const volExtras = () => Object.keys((P && P.VOLUME_EXTRA) || {});
const ehVolume = k => GROUPS.VOLUME.includes(k) || volExtras().includes(k);
// números: volume inteiro e coberturas com até 1 casa, sempre no formato pt-BR (490.003, nunca 490002.69999)
const fmt0 = n => Math.round(n||0).toLocaleString('pt-BR');
const fmtN = n => (n||0).toLocaleString('pt-BR', {maximumFractionDigits:1});
// ordem natural dos códigos (SV.G1.2 antes de SV.G1.10; 111, 112...; A11, A12...; I11...): nucleo.js
const ordemNatural = NUCLEO.ordemNatural;
// torna um elemento não-<button> clicável também pelo teclado (Enter/Espaço)
function clicavel(el, fn){
  el.onclick = fn;
  el.onkeydown = e => { if(e.key==='Enter' || e.key===' '){ e.preventDefault(); fn(e); } };
}
// reduz a fonte até o texto caber na largura real do elemento (mede no DOM, não em px fixos);
// data-fit vazio = parte do tamanho da escala tipográfica (o do CSS, que muda entre PC e celular)
function encaixa(raiz){
  (raiz||document).querySelectorAll('[data-fit]').forEach(el=>{
    if(!el.dataset.fit) el.style.fontSize = '';
    const max = parseFloat(el.dataset.fit || getComputedStyle(el).fontSize), min = parseFloat(el.dataset.fitMin||7);
    let s = max; el.style.fontSize = s+'px';
    el.style.whiteSpace = '';
    while(el.scrollWidth > el.clientWidth + 0.5 && s > min){ s -= 0.5; el.style.fontSize = s+'px'; }
    // se nem no tamanho mínimo coube e o elemento permite, quebra a linha em vez de cortar
    if(el.dataset.fitQuebra!=null && el.scrollWidth > el.clientWidth + 0.5){
      el.style.whiteSpace = 'normal'; el.style.fontSize = ((max+min)/2)+'px';
    }
  });
}
// a Inter chega depois do 1º desenho (font-display: swap): mede de novo com a fonte certa
if(document.fonts) document.fonts.addEventListener('loadingdone', () => encaixa());

/* ---------- status "Online" ----------
   Janela de vendas (CONFIG.JANELA_VENDAS, horário de Brasília). Fora dela, ou se o
   updatedAt for de um dia anterior, a tag vira vermelha. Tudo calculado em
   America/Sao_Paulo via Intl (nunca o relógio local do aparelho); o updatedAt
   já vem no horário de Brasília e é lido direto da string. */
function agoraSP(){
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hour12:false
  }).formatToParts(new Date());
  const m = {}; partes.forEach(p=>m[p.type]=p.value);
  let hora = Number(m.hour);
  if(hora===24) hora=0;
  return {ano:Number(m.year), mes:Number(m.month), dia:Number(m.day), hora, min:Number(m.minute)};
}
const minutos = hhmm => { const [h,m] = hhmm.split(':').map(Number); return h*60+m; };

/* ---------- online de outro dia (decisão da Karen, 03/12/2026; README, "Online de outro dia") ----------
   O online só VALE se o dia de trabalho do updatedAt for o dia de trabalho de hoje (diaTrabalho: Brasília, virada às
   CONFIG.SESSAO_VIRADA_HORA, a mesma da sessão). O updatedAt já vem em Brasília: lido da string, nunca new Date(updatedAt);
   o Date.UTC abaixo é só aritmética de calendário (tira as horas da virada da própria string). Sem updatedAt = não vale.
   Quando não vale, ONLINE = null: o painel inteiro segue o caminho de sempre sem online.json (um ponto só, aplicaOnline);
   o arquivo bruto fica em ONLINE_BRUTO só para a tag ("Online de dd/mm hh:mm · sem atualização hoje"). */
function diaTrabalhoDe(upd){
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(upd || ''));
  if(!m) return null;
  const t = Date.UTC(+m[1], +m[2]-1, +m[3], +m[4], +m[5]) - CONFIG.SESSAO_VIRADA_HORA*3600*1000;
  return new Date(t).toISOString().slice(0, 10);
}
const onlineValido = o => !!(o && o.updatedAt) && diaTrabalhoDe(o.updatedAt) === diaTrabalho();
// recalcula o ONLINE a partir do bruto; true se mudou (o painel precisa redesenhar)
function aplicaOnline(){
  const v = onlineValido(ONLINE_BRUTO) ? ONLINE_BRUTO : null;
  if(v === ONLINE) return false;
  ONLINE = v;
  return true;
}
// virou o dia de trabalho com o online de ontem (ou chegou o de hoje): redesenha sem esperar arquivo novo
function confereOnline(){
  if(aplicaOnline() && P) render();
}
// texto para os metadados dos Excel: o updatedAt do online que vale; o aviso se o arquivo é de outro dia; '' sem arquivo
function onlineAtualizadoEm(){
  if(ONLINE && ONLINE.updatedAt) return ONLINE.updatedAt;
  const st = statusAtualizado();
  return st && st.velho ? st.texto : '';
}

function statusAtualizado(){
  const O = ONLINE_BRUTO;
  if(!O || !O.updatedAt) return null;
  const [dataStr, horaStr] = String(O.updatedAt).split('T');
  const hhmm = (horaStr||'').slice(0,5);
  const [anoU, mesU, diaU] = dataStr.split('-').map(Number);
  // online de outro dia de trabalho: não entra nos números (ONLINE = null) e a tag avisa, também no fechamento
  if(!onlineValido(O)){
    const dd=String(diaU).padStart(2,'0'), mm=String(mesU).padStart(2,'0');
    return {cor:'vermelho', velho:true, texto:`Online de ${dd}/${mm} ${hhmm} · sem atualização hoje`, curto:`Online ${dd}/${mm} ${hhmm}`};
  }
  // Fechamento do mês: online.json traz 'fechamentoMes' e o dia não terá venda nova.
  if(O.fechamentoMes) return {cor:'fechamento', texto:`Fechamento ${O.fechamentoMes}`};

  const ag = agoraSP();
  const mesmoDia = (anoU===ag.ano && mesU===ag.mes && diaU===ag.dia);
  const minutosAgora = ag.hora*60 + ag.min;
  const J = CONFIG.JANELA_VENDAS;
  const dentroHorario = minutosAgora>=minutos(J.inicio) && minutosAgora<=minutos(J.fim);

  if(mesmoDia && dentroHorario) return {cor:'verde', texto:`Online ${hhmm}`};
  if(mesmoDia) return {cor:'vermelho', texto:`Última atualização em ${hhmm}`};
  const dd=String(diaU).padStart(2,'0'), mm=String(mesU).padStart(2,'0');
  return {cor:'vermelho', texto:`Última atualização em ${dd}/${mm} ${hhmm}`};
}

function claseTag(st){
  if(!st) return 'tagUpd';
  if(st.cor==='vermelho') return 'tagUpd encerrado';
  if(st.cor==='fechamento') return 'tagUpd fechamento';
  return 'tagUpd';
}
/* conteúdo da etiqueta: o texto inteiro (painel lateral do PC) e o curto do topo do celular ("20/10 18:58", só a data e
   a hora da última atualização; no fechamento, o mesmo texto); o inteiro também fica no title */
function textoTag(st){
  const upd = ONLINE_BRUTO && ONLINE_BRUTO.updatedAt ? ONLINE_BRUTO.updatedAt.split('T') : null;
  const curto = st.curto ? st.curto : st.cor==='fechamento' || !upd ? st.texto
    : `${upd[0].slice(8,10)}/${upd[0].slice(5,7)} ${(upd[1]||'').slice(0,5)}`;
  return `<span class="pt"></span><span class="tLongo">${esc(st.texto)}</span><span class="tCurto">${esc(curto)}</span>`;
}
function tagAtualizado(){
  const st = statusAtualizado();
  if(!st) return '';
  return ` <span class="${claseTag(st)}" id="tagUpdEl" title="${esc(st.texto)}">${textoTag(st)}</span>`;
}

// reavalia a tag e o rodapé a cada minuto, sem re-renderizar o painel inteiro
function atualizarStatusTag(){
  confereOnline();       // página aberta que passou da virada (05:00) com o online de ontem: deixa de contar
  const st = statusAtualizado();
  const tagEl = document.getElementById('tagUpdEl');
  if(tagEl){
    tagEl.className = claseTag(st);
    tagEl.innerHTML = st ? textoTag(st) : '';
    tagEl.title = st ? st.texto : '';
  }
  const rEl = document.getElementById('rodapeStatus');
  if(rEl) rEl.textContent = st ? st.texto : 'sem dados de venda online neste export';
  // a hora do online no menu do Back Office segue a mesma cor da tag (passou do fim da janela = vermelho)
  for(const h of document.querySelectorAll('.bosMHora')){
    h.classList.toggle('bosMHoraV', !!st && st.cor==='verde');
    h.classList.toggle('bosMHoraR', !!st && st.cor==='vermelho');
  }
}
setInterval(atualizarStatusTag, CONFIG.STATUS_TICK_MS);

/* Filtro: modo 'gc' (Gerência: gc > sv > rota) ou 'dir' (Diretoria: todas as gerências ou a do filtro, dgc).
   O filtro da Diretoria (dgc) não mexe no da Gerência (gc) e volta para "Todas" ao reabrir a Diretoria.
   Os perfis Gerência, Supervisão e Rota usam o modo 'gc' com parte do filtro travada (ACESSO, ver a entrada).
   Na Gerência de um grupo (ex.: IT+MO), sel.gc é a chave do grupo (o Total das duas) ou uma das duas. */
let sel = {modo:'gc', dgc:'', gc:'', sv:'', rota:''};
let ROTA_IDX = {};   // rota -> [gc, sv] (montado em aplicaPayload; a Diretoria junta rotas de várias gerências)

/* As 16 gerências, na ordem e com o nome da praça: payload GC_NOMES (lista única do back-end; GC_ATIVAS na mesma
   ordem, só as que têm dados). Payload antigo sem GC_NOMES: ordem de GC_ATIVAS e rótulo só com o código; a chave
   REGIOES de payload antigo é ignorada. */
const nomesGc = () => (P && P.GC_NOMES) || {};
const todasGcs = () => [...new Set([...Object.keys(nomesGc()), ...((P && P.GC_ATIVAS) || []), ...Object.keys(DATA || {})])];
const gcsComDados = () => todasGcs().filter(g=>DATA[g]);
const primeiraGc = () => gcsComDados()[0] || Object.keys(DATA)[0];

/* Gerências agrupadas (CONFIG.GC_GRUPOS, os pares que o Datasphere junta): um grupo é uma "gerência" com a chave
   'IT+MO' (só as gerências do grupo que existem no painel; com menos de duas, não há grupo). Onde o código recebe
   uma gerência (rotasDe, svsVisiveis, rotasNeutraliza, ctxGerencia, rótulo...), recebe também a chave de um grupo:
   as rotas e supervisões são as das duas, na ordem do grupo. */
function gruposGc(){
  const todas = todasGcs();
  return (CONFIG.GC_GRUPOS || []).map(g => g.filter(x => todas.includes(x))).filter(g => g.length > 1)
    .map(membros => ({chave: membros.join('+'), membros}));
}
const ehGrupo = u => typeof u==='string' && u.includes('+') && gruposGc().some(g => g.chave===u);
const membrosGc = u => typeof u==='string' && u.includes('+') ? ((gruposGc().find(g => g.chave===u) || {}).membros || []) : [u];
const temDados = u => membrosGc(u).some(g => DATA[g]);
// "GC.G1 · Goiânia 01"; grupo: "GC.IT + GC.MO · Itumbiara + Morrinhos" (sem GC_NOMES, só os códigos)
function rotuloGc(u){
  const ms = membrosGc(u), nomes = ms.map(g => nomesGc()[g]);
  return ms.map(g => 'GC.'+g).join(' + ') + (nomes.every(Boolean) && nomes.length ? ' · '+nomes.join(' + ') : '');
}

const svsDe = gc => membrosGc(gc).flatMap(g => Object.keys(DATA[g]||{}));
const rotasDe = (gc,sv) => membrosGc(gc).filter(g => DATA[g])
  .flatMap(g => sv ? Object.keys(DATA[g][sv]||{}) : Object.keys(DATA[g]).flatMap(s=>Object.keys(DATA[g][s])));
const rotaSv = (gc,r) => (ROTA_IDX[r]||[])[1];
const nodo = (gc,r) => { const i = ROTA_IDX[r]; return i ? DATA[i[0]][i[1]][r] : undefined; };
const ehKstt = c => KSTT_SEG.has((SEGS[c[2]]||'').toUpperCase());
// rotas de uma supervisão sem as Neutraliza e as virtuais; as Neutraliza da gerência (linha "Neutraliza")
const rotasNormais = (gc,sv) => rotasDe(gc, sv).filter(ehNormal);
const rotasNeutraliza = gc => rotasDe(gc, '').filter(ehNeutraliza);
// supervisões que aparecem (selects, colunas, linhas): as que têm alguma rota normal
const svsVisiveis = gc => svsDe(gc).filter(s=>rotasNormais(gc, s).length);
// em ordem crescente do código (SV.G1.2 antes de SV.G1.10); num grupo, gerência -> número
const svsEmOrdem = gc => membrosGc(gc).flatMap(g => svsVisiveis(g).sort(ordemNatural));
// supervisão do filtro para a rota: "Neutraliza" ou a da rota
const svDaRota = r => ehNeutraliza(r) ? SV_NEUTRA : rotaSv(sel.gc, r);
/* Escopo do nível acima, só na aba Executiva (Etapa 6 do pacote v3): o perfil Gerência alterna "GC.<dela> | BAND" (BAND =
   todas as gerências com dados, como a Diretoria "Todas") e o perfil Supervisão, "SV.<dela> | GC.<dela>" (o total da
   gerência). Com o nível de cima marcado, rotasAtuais e ctxInicial dão o escopo de cima e o filtro de supervisão/rota do
   painel lateral não altera a Executiva; as outras abas, o Resumo, o Painel de Ritmo, a sessão guardada e a validação do
   acesso continuam no acesso (sel). Cada entrada começa no escopo do acesso (aplicaAcesso). Diretoria e Rota: sem o botão. */
let escopoAcima = false;
const temEscopoAcima = () => !!ACESSO && (ACESSO.perfil==='gc' || ACESSO.perfil==='sv');
const acimaAtivo = () => escopoAcima && aba===EXEC && temEscopoAcima();
// rotas do filtro para os indicadores: o total da gerência (e da Diretoria) inclui Neutraliza e virtuais;
// uma supervisão soma só as rotas normais dela e "Neutraliza", só as Neutraliza da gerência
const rotasAtuais = () => acimaAtivo() ? (ACESSO.perfil==='gc' ? gcsComDados().flatMap(g=>rotasDe(g,'')) : rotasDe(ACESSO.gc,''))
  : sel.modo==='dir' ? (sel.dgc ? rotasDe(sel.dgc,'') : gcsComDados().flatMap(g=>rotasDe(g,'')))
  : sel.rota ? [sel.rota] : sel.sv===SV_NEUTRA ? rotasNeutraliza(sel.gc)
  : sel.sv ? rotasNormais(sel.gc, sel.sv) : rotasDe(sel.gc, '');
// o que aparece (clientes, visitas, rotas, busca): sem as virtuais
const rotasVisiveis = () => rotasAtuais().filter(r=>!ehVirtual(r));
// listas de clientes: também sem as ocultas (na AT, tudo aparece)
const rotasListas = () => rotasVisiveis().filter(r=>!ehOculta(rotaSv(sel.gc, r)));

/* ---------- agregação ----------
   A conta é a de NUCLEO.agrega (nucleo.js, pura: também a do Painel de Ritmo em PDF); aqui com os campos de hoje
   (revertidoHoje, oportunidadeHoje, semDadoHoje) do payload. */
function agrega(rotas){
  return NUCLEO.agrega(P, rotas, r=>nodo(sel.gc,r), {revertido:REVERTIDO_HOJE, oportunidade:OPORTUNIDADE_HOJE});
}
// card de ritmo de um grupo (COV_GRUPO: VOLUME, ICS_GC, NOVOS_NEG): x no ritmo de n disponíveis; ok = pelo menos a metade
function ritmoGrupo(ind, g){
  const disp = P.COV_GRUPO[g].filter(k=>ind[k] && !ind[k].unavailable), x = disp.filter(k=>ind[k].onPace).length;
  return {x, n:disp.length, ok:x*2>=disp.length};
}

/* ---------- filtros ---------- */
// grupo de gerências do filtro: o do acesso Gerência (ou o do link do Resumo, sem acesso); '' = gerência individual
const grupoDoFiltro = () => sel.modo==='dir' ? ''
  : ACESSO ? (ACESSO.perfil==='gc' && ehGrupo(ACESSO.gc) ? ACESSO.gc : '') : (ehGrupo(sel.gc) ? sel.gc : '');
let _chaveFiltros = '';
function montaFiltros(){
  // só reconstrói os <select> quando o filtro (ou o payload) muda -- o polling do online não mexe neles
  const perfil = ACESSO ? ACESSO.perfil : '', grupo = grupoDoFiltro();
  const chave = `${perfil}|${grupo}|${sel.modo}|${sel.dgc}|${sel.gc}|${sel.sv}|${sel.rota}|${P._versao||''}`;
  if(chave===_chaveFiltros) return;
  _chaveFiltros = chave;
  const dir = sel.modo==='dir';
  // perfis com contexto travado: Gerência sem o filtro de gerência (no grupo, só Total / uma das duas); Supervisão só
  // com o das rotas dela; Rota sem filtros
  $('fgc').hidden = !dir && !!perfil && !grupo;
  $('fsv').hidden = dir || perfil==='sv' || perfil==='rota';
  $('frota').hidden = dir || perfil==='rota';
  $('fgc').classList.toggle('largo', dir);
  $('qSugestoes').classList.remove('on');
  // as 16 na ordem de GC_NOMES, com o rótulo "GC.G1 · Goiânia 01"; sem dados aparece desabilitada
  const opc = g => `<option value="${esc(g)}"${DATA[g]?'':' disabled'}>${esc(rotuloGc(g))}${DATA[g]?'':' · sem dados'}</option>`;
  if(dir){        // Diretoria: todas as gerências (somadas) ou uma delas
    $('fgc').innerHTML = `<option value="">Todas as gerências</option>` + todasGcs().map(opc).join('');
    $('fgc').value = sel.dgc;
    return;
  }
  // grupo: "Total (GC.IT + GC.MO)" e cada uma das duas; a escolha filtra tudo (supervisão e rota dentro dela)
  $('fgc').innerHTML = grupo
    ? `<option value="${esc(grupo)}">Total (${esc(membrosGc(grupo).map(g=>'GC.'+g).join(' + '))})</option>` +
      membrosGc(grupo).map(opc).join('')
    : todasGcs().map(opc).join('');
  $('fgc').value = sel.gc;
  const neutra = rotasNeutraliza(sel.gc);
  $('fsv').innerHTML = `<option value="">Todos os SVs</option>`+
    svsEmOrdem(sel.gc).map(s=>`<option value="${esc(s)}">${esc(rotuloSv(s))}</option>`).join('')+
    (neutra.length ? `<option value="${SV_NEUTRA}">${SV_NEUTRA}</option>` : '');
  $('fsv').value = sel.sv;
  const rs = sel.sv===SV_NEUTRA ? neutra : sel.sv ? rotasNormais(sel.gc, sel.sv) : rotasDe(sel.gc,'').filter(r=>!ehVirtual(r));
  $('frota').innerHTML = `<option value="">Todas rotas</option>`+
    rs.map(r=>`<option value="${esc(r)}">Rota ${esc(r)}</option>`).join('');
  $('frota').value = sel.rota;
  $('qSugestoes').classList.remove('on');
}
$('fgc').onchange = e => {
  if(sel.modo==='dir') sel.dgc = e.target.value;
  else sel = {...sel, gc:e.target.value, sv:'', rota:''};
  render();
};
$('fsv').onchange = e => {sel.sv=e.target.value; sel.rota=''; render();};
$('frota').onchange = e => {
  sel.rota=e.target.value;
  if(sel.rota && !sel.sv) sel.sv = svDaRota(sel.rota);
  render();
};
function marcaAba(g){
  if(g!==aba) filtroCards = 'todos';      // o filtro rápido dos cards volta para "Todos" ao trocar de aba
  aba = g;
  document.querySelectorAll('.tab').forEach(x=>{
    x.classList.toggle('on', x.dataset.g===g); x.setAttribute('aria-selected', x.dataset.g===g);
  });
}
/* No celular as cinco abas não cabem numa linha: a faixa rola de lado (como os seletores) e a aba ativa fica à vista.
   Só mexe na rolagem lateral da própria faixa (nunca na da página). */
function mostraAbaAtiva(){
  const t = document.querySelector('.tab.on'), box = t && t.parentNode;
  if(!box || box.scrollWidth <= box.clientWidth + 1) return;
  const rb = box.getBoundingClientRect(), rt = t.getBoundingClientRect();
  if(rt.left < rb.left) box.scrollLeft -= rb.left - rt.left + 12;
  else if(rt.right > rb.right) box.scrollLeft += rt.right - rb.right + 12;
}
document.querySelectorAll('.tab').forEach(t=>t.onclick=()=>{
  marcaAba(t.dataset.g);
  render();
  mostraAbaAtiva();
  if($('q').value.trim()) buscaCliente();
});

/* ---------- render ---------- */
function render(){
  if(!P) return;
  // Back Office: página própria (backoffice.js), no lugar do painel; nenhuma tela do painel é desenhada aqui
  if(ACESSO && ACESSO.perfil==='bo') return BO.render();
  // aba Todos a Bordo (chave INCENTIVO): só com CONFIG.INCENTIVO_ATIVO e o grupo INCENTIVO no payload (payload antigo: oculta)
  const tabInc = document.querySelector('.tab[data-g="INCENTIVO"]');
  tabInc.hidden = !incentivoAtivo();
  if(aba==='INCENTIVO' && tabInc.hidden) marcaAba('ICS_GC');
  // aba Prêmia Band (chave PREMIA): só com CONFIG.PREMIA_ATIVO, a planilha e a chave CADERNO_ITENS (no fechamento, também
  // sem a chave, com "Indisponível no fechamento"); index.html antigo sem o botão: nada muda
  const tabPb = document.querySelector(`.tab[data-g="${PREMIA}"]`);
  if(tabPb) tabPb.hidden = !premiaAtivo();
  if(aba===PREMIA && (!tabPb || tabPb.hidden)) marcaAba('ICS_GC');
  // aba Executiva: Diretoria, Gerência e Supervisão; com uma rota no filtro (perfil Rota) não existe e o painel vai ao Volume
  const tabExec = document.querySelector('.tab[data-g="EXEC"]');
  tabExec.hidden = !temExecutiva();
  const nExec = nomeAbaExec();
  tabExec.title = nExec; tabExec.setAttribute('aria-label', nExec); tabExec.querySelector('span').textContent = nExec;
  if(aba===EXEC && tabExec.hidden) marcaAba('VOLUME');
  // item "Análises" (só Diretoria, 10/12/2026): index.html antigo sem o botão = nada muda
  const tabAna = document.querySelector(`.tab[data-g="${ANALISES}"]`);
  if(tabAna) tabAna.hidden = !temAnalises();
  if(aba===ANALISES && (!tabAna || tabAna.hidden)) marcaAba(EXEC);
  montaFiltros();
  const rotas = rotasAtuais();
  const {ind, tot} = agrega(rotas);

  // contexto: perfil (Diretoria, Gerência, Supervisão ou Rota) + gerência + supervisão + rota
  const perfil = ACESSO ? ACESSO.perfil : '';
  // Diretoria: o nome de quem entrou (CONFIG.DIRETORIA_NOMES pela senha; sem nome, só "Diretoria")
  const quem = sel.modo==='dir' && ACESSO && ACESSO.quem ? ACESSO.quem : '';
  const onde = sel.modo==='dir' ? `Diretoria${quem ? ' · '+esc(quem) : ''}`+
      `${sel.dgc ? `<span class="subDgc"> · ${esc(rotuloGc(sel.dgc))}</span>` : ''}`
    : `${PERFIS[perfil==='sv' || perfil==='rota' ? perfil : 'gc']} · ${esc(rotuloGc(sel.gc))}`;
  // escopo numa linha própria no painel lateral; no topo do celular some só na Diretoria (o seletor logo abaixo mostra),
  // exceto "Diretoria · nome" (sem a gerência do seletor)
  $('sub').innerHTML = `${esc(P.MES_LABEL)}${tagAtualizado()}<span class="subEsc"><span class="subSep"> · </span>${onde}` +
    (sel.sv?` · ${esc(rotuloSv(sel.sv))}`:'') +
    (sel.rota?` · Rota ${esc(sel.rota)} — ${esc(titulo(nodo(sel.gc,sel.rota).consultor))}`:'') + '</span>';
  $('sub').classList.toggle('dir', sel.modo==='dir');
  $('sub').classList.toggle('comQuem', !!quem);
  // cabeçalho da aba: o nome da aba na barra (na visão executiva, o do perfil) e a etiqueta do dia, sem subtítulo
  $('abTit').textContent = (document.querySelector(`.tab[data-g="${aba}"]`) || {}).title || '';
  pintaEtiquetaDia($('pilDia'));
  const paceHoje = Math.round(P.DIA_HOJE / P.TOTAL_DIAS_UTEIS * 100);
  // caixa de ritmo de hoje (painel lateral) e a linha curta do topo do celular
  $('ritmo').innerHTML =
    `<span class="ritLongo">Real até ontem: <b>dia útil ${P.DIA_ONTEM}/${P.TOTAL_DIAS_UTEIS}</b> (<span class="pct">${P.PACE_ONTEM_PCT}%</span>)`+
    ` · para entrar no ritmo hoje: <span class="pct">${paceHoje}%</span></span>`+
    `<span class="ritLongo">Hoje é o dia <b>${P.DIA_HOJE}</b> · ${esc(P.DIA_SEMANA)} · semana <b>N°${P.SEMANA_NUM}</b> (${esc(P.SEMANA_TIPO)})</span>`+
    `<span class="ritCurto">Dia útil <b>${P.DIA_ONTEM}/${P.TOTAL_DIAS_UTEIS}</b> (<span class="pct">${P.PACE_ONTEM_PCT}%</span>)`+
    ` · ritmo hoje <span class="pct">${paceHoje}%</span></span>`;

  const visiveis = rotasVisiveis();
  // Análises da Diretoria: a página própria no lugar do cabeçalho da aba, dos cards e da Executiva; o rodapé continua
  if(aba===ANALISES){ pintaAnalises(); pintaRodape(visiveis, tot); return; }
  saiAnalises();
  const visitas = visiveis.reduce((a,r)=>a+(VISITAS_DIA.geral[r]||0),0);
  $('nBase').textContent = tot.baseTotal.toLocaleString('pt-BR');
  $('xBase').innerHTML = `visitas hoje <b class="ok">${visitas}</b>`;

  const scHoje = visiveis.every(r=>VISITAS_DIA.semCompra[r]!=null)
    ? visiveis.reduce((a,r)=>a+VISITAS_DIA.semCompra[r],0) : null;
  const pctSem = (tot.semCompra!=null && tot.baseTotal)
    ? Math.round(tot.semCompra/tot.baseTotal*100) : null;
  $('nSem').textContent = tot.semCompra==null? '—' : tot.semCompra.toLocaleString('pt-BR');
  $('lSem').textContent = pctSem==null? 'Sem compra' : `Sem compra ${pctSem}%`;
  $('xSem').innerHTML = scHoje==null ? 'sem venda do dia' : `sem compra hoje <b class="no">${scHoje}</b>`;

  // card de ritmo: "x / n" com o n menor (o texto continua "x / n")
  const xDeN = (x, n) => `${x}<small> / ${n}</small>`;
  // Executiva: só o título e a etiqueta do cabeçalho da aba; no lugar dos cards, a seção #exec
  const exec = aba===EXEC;
  $('abaTopo').classList.toggle('exec', exec);
  cabExec(exec);                   // Executiva: cabeçalho fixo com "Abrir por" e a busca (fora dela, o cabeçalho de sempre)
  $('exec').hidden = !exec;
  $('lista').hidden = exec;
  if(exec){
    $('lista').innerHTML = '';
    $('puxa').innerHTML = '';
    pintaExecutiva(rotas, {ind, tot}, visitas);
    encaixa($('exec'));
  } else if(aba==='INCENTIVO'){
    // aba Todos a Bordo: no lugar do "ritmo de coberturas", os itens com meta no escopo que estão na meta; sem "puxa a média"
    // (com a planilha, os itens do segmento do escopo: itensAba; cada item só com as rotas do segmento dele)
    const its = itensAba();
    const st = its ? itensEm100(its.map(d=>parItem(d, rotas)), {topo:true})
      : itensEm100(itensInc().map(k=>[k, rotasInc(k, rotas)]), {topo:true});
    topoItensNaMeta(st, xDeN);
    $('puxa').innerHTML = '';
    $('lista').innerHTML = its
      ? its.map(d=>marcaCv(d.fonte==='ind' ? cardIncItem(d.key, rotas, d.rot) : cardPb(d, rotas), d)).join('')
      : itensInc().map(k=>marcaCv(cardIncItem(k, rotas), {key:k, fonte:'ind'})).join('');
    document.querySelectorAll('.ind[data-k]').forEach(el=>clicavel(el, ()=>
      /^PB /.test(el.dataset.k) ? abrePremia(el.dataset.k) : abreIncentivo(el.dataset.k)));
  } else if(aba===PREMIA){
    // aba Prêmia Band: o card do topo como no Todos a Bordo; sem "puxa a média". No fechamento sem a chave CADERNO_ITENS,
    // a aba fica com "Indisponível no fechamento"
    const sem = premiaSemChave();
    topoItensNaMeta(itensEm100(sem ? [] : itensPremia().map(d=>parItem(d, rotas, PREMIA)), {topo:true}), xDeN);
    $('puxa').innerHTML = '';
    $('lista').innerHTML = sem
      ? `<div class="ind off pbIndisp"><div class="tit">Prêmia Band</div><div class="semdado">Indisponível no fechamento</div></div>`
      : itensPremia().map(it=>marcaCv(cardPb(it, rotas), it)).join('');
    $('lista').querySelectorAll('.ind[data-k]').forEach(el=>clicavel(el, ()=>abrePremia(el.dataset.k)));
  } else {
    // ICS GC e Novos Negócios com a planilha: os itens do segmento do escopo (itensAba), cada item com as rotas dele
    const its = itensAba();
    const pares = its ? its.filter(d=>!d.fora).map(d=>({d, p:parItem(d, rotas)})) : null;
    // ritmo de coberturas: os itens de cobertura do painel (COV_GRUPO) que a aba mostra, com o bloco de cada um
    const {x:noRitmo, n:nDisp, ok:ritmoOk} = pares ? (() => {
      const disp = pares.filter(x=>P.COV_GRUPO[aba].includes(x.d.key) && x.p[2] && !x.p[2].unavailable), x = disp.filter(y=>y.p[2].onPace).length;
      return {x, n:disp.length, ok:x*2>=disp.length};
    })() : ritmoGrupo(ind, aba);
    // Volume: as categorias na tendência (mesma regra de antes, só o nome); coberturas: o ritmo de coberturas
    $('lRitmo').textContent = aba==='VOLUME' ? 'Categorias na tendência' : 'Ritmo de coberturas';
    $('nRitmo').innerHTML = xDeN(noRitmo, nDisp);
    $('nRitmo').className = 'n ' + (nDisp ? (ritmoOk?'ok':'no') : '');
    $('xRitmo').textContent = pares && !nDisp ? 'sem itens de cobertura' : ritmoOk? 'dentro do ritmo' : 'abaixo do ritmo';
    // linha "Status" só em Novos Negócios (ICS GC e Volume sem ela); com a planilha, os itens que a aba mostra
    linhaStatus(aba==='NOVOS_NEG' ? itensEm100(pares ? pares.map(x=>x.p) : P.COV_GRUPO[aba].map(k=>[k, rotas]), {topo:true}) : null);

    $('puxa').innerHTML = piorSv();

    // abas de incentivo (Novos Negócios): o selo "BATEU!" no card do item (Real + online de hoje >= Meta)
    const opInc = aba==='NOVOS_NEG' ? {bateu:true} : undefined;
    $('lista').innerHTML = its ? cardsSegAba(rotas, ind, its, opInc)
      : cardsDaAba(rotas, ind).map(k=>marcaCv(linha(k, ind[k], rotas, opInc), {key:k, fonte:'ind'})).join('');
    document.querySelectorAll('.ind[data-k]').forEach(el=>clicavel(el, ()=>{
      const k = el.dataset.k;
      if(/^PB /.test(k)) return abrePremia(k);
      abreIndicador(k);
    }));
  }
  // botão "Clientes" do cabeçalho da aba: fora da Executiva e só com algum agrupador que abre a lista
  $('btnClientes').hidden = exec || !agrupadoresCli(ind).length;
  if(!exec){
    linhaResumo();
    filtraCards();
    encaixa($('lista'));
  }
  encaixa($('abaTopo'));
  pintaRodape(visiveis, tot);
  // perfil Rota: sem Resumo de vendas nem Painel de Ritmo; nos outros, só com CONFIG.RESUMO_NA_EXECUTIVA (false desde
  // 16/12/2026: o Resumo de vendas novo está em Análises, resumo_vendas.js)
  document.querySelector('.rsBox').hidden = perfil==='rota' || CONFIG.RESUMO_NA_EXECUTIVA===false;
  RS.pinta();
  RT.estado();                     // botão "Painel de ritmo": desabilitado no fechamento do mês
}
/* A assinatura dos rodapés: a logo do IM (Inteligência de Mercado) ao lado de CONFIG.CREDITOS. `fundo` = 'escuro' (logo
   branca), 'claro' (azul-marinho) ou 'entrada' (as duas; o CSS mostra a do fundo atual, pelo data-tema, como nas logos). */
function creditosHtml(fundo){
  const img = (f, tema) => `<img class="credIm"${tema ? ` data-tema="${tema}"` : ''} src="assets/im-fundo-${f}.png" alt="" width="22" height="22">`;
  const imgs = fundo==='entrada' ? img('escuro', 'preta') + img('claro', 'branca') : img(fundo);
  return `<span class="credNome">${imgs}<span>${esc(CONFIG.CREDITOS)}</span></span>`;
}
function pintaRodape(visiveis, tot){
  const upd = (ONLINE && ONLINE.updatedAt) ? ONLINE.updatedAt.replace('T',' ').slice(0,16).split(' ') : null;
  $('rodape').innerHTML =
    `${visiveis.length} rota${visiveis.length>1?'s':''} · ${esc(P.MES_LABEL)} · ${P.TOTAL_DIAS_UTEIS} dias úteis<br>`+
    (tot.compraram!=null? `${tot.compraram.toLocaleString('pt-BR')} de ${tot.baseTotal.toLocaleString('pt-BR')} clientes já compraram no mês<br>`:'')+
    `<span id="rodapeStatus">${esc((statusAtualizado()||{}).texto || 'sem dados de venda online neste export')}</span>`+
    (upd? `<br><span class="fonte">Fonte: SAP Datasphere · ${upd[0].split('-').reverse().join('/')} ${upd[1]}</span>`:'')+
    `<div class="creditos">${creditosHtml('claro')}</div>`;
}

/* ---------- Análises da Diretoria, da Gerência e da Supervisão (KO, 10 e 11/12/2026) ----------
   Nos perfis Diretoria, Gerência e Supervisão (a Rota e o Back Office não têm): o item "Análises" do menu lateral (aba
   ANALISES, depois das de sempre) abre uma página com quatro botões — Análise sem compra · Fechamentos · Estrutura
   comercial · Venda Zero — e, abaixo, a MESMA tela do Back Office para staff (backoffice_staff.js, BOS.analise: as mesmas funções de
   montagem, a mesma faixa de filtros e o mesmo Excel da tela; a Venda Zero, desde 15/12/2026, em painel com gavetas,
   BOS.painelVz). Nenhuma conta aqui. As telas são por gerência no Back
   Office (nenhuma sabe mostrar a BAND). Escopo, com a trava do acesso (escoposAnalises):
   - Diretoria: a gerência do filtro da Diretoria; com "Todas as gerências", o seletor da barra (as 16 separadas, na ordem
     do painel, sem dados = desabilitada; padrão = a 1ª com dados);
   - Gerência: a do acesso, sem seletor; no grupo (ex.: IT+MO), a do filtro lateral quando é uma das duas e, no Total, o
     seletor só com as duas (padrão = a 1ª com dados; PREMISSA, 11/12/2026). Supervisão e rota da gerência na faixa;
   - Supervisão: a gerência dela, com a supervisão TRAVADA na do acesso (a faixa não oferece outra); rota entre as dela.
   O escopo do nível acima da Executiva (BAND/GC) não vale aqui. A página só existe enquanto aberta (#ana, montada aqui e
   removida ao sair); a tela e a gerência escolhidas ficam em ANA enquanto a página do navegador está aberta. */
const ANALISES = 'ANALISES';
const TELAS_ANA = [['semcompra', 'Análise sem compra'], ['fechamentos', 'Fechamentos'], ['estrutura', 'Estrutura comercial'], ['vz', 'Venda Zero'],
  ['resvendas', 'Resumo de vendas']];
/* Resumo de vendas (16/12/2026; resumo_vendas.js, RV): não é uma tela do Back Office para staff, então não passa pelo
   BOS.analise. O escopo é o do painel, como o Resumo de vendas de antes (o filtro lateral): Diretoria = "Todas" (as
   gerências) ou a do filtro; Gerência = a do acesso (grupo: o Total ou uma das duas) ou a supervisão do filtro;
   Supervisão = a dela (travada). A faixa e o seletor de gerência das outras telas não valem aqui. */
const temRv = () => typeof RV!=='undefined' && !!RV.monta;
function escopoRv(){
  const p = ACESSO.perfil;
  if(p==='sv'){ const gc = membrosGc(ACESSO.gc).find(g=>DATA[g] && rotasNormais(g, ACESSO.sv).length) || ACESSO.gc;
    return {nivel:'sv', gc, sv:ACESSO.sv}; }
  if(p==='gc') return sel.sv && sel.sv!==SV_NEUTRA ? {nivel:'sv', gc:sel.gc, sv:sel.sv} : {nivel:'gc', gc:sel.gc};
  return sel.dgc ? {nivel:'gc', gc:sel.dgc} : {nivel:'dir'};
}
const ANA = {tela:'semcompra', gc:''};
const temAnalises = () => typeof BOS!=='undefined' && !!BOS.analise && !!ACESSO &&
  (ACESSO.perfil==='dir' ? sel.modo==='dir' : (ACESSO.perfil==='gc' || ACESSO.perfil==='sv') && sel.modo==='gc');
/* o escopo da página pelo perfil: {gc, sv (travada; '' = livre), opcoes (gerências do seletor; null = sem seletor)} */
function escopoAnalises(){
  const p = ACESSO.perfil;
  const escolhe = gs => { const ok = gs.filter(g=>DATA[g]);
    if(!ok.includes(ANA.gc)) ANA.gc = ok[0] || gs[0];
    return ANA.gc; };
  if(p==='sv'){
    const gs = membrosGc(ACESSO.gc);
    return {gc:gs.find(g=>DATA[g] && rotasNormais(g, ACESSO.sv).length) || gs.find(g=>DATA[g]) || gs[0], sv:ACESSO.sv || '', opcoes:null};
  }
  if(p==='gc'){
    const gs = membrosGc(ACESSO.gc);
    if(gs.length<2) return {gc:gs[0], sv:'', opcoes:null};
    if(gs.includes(sel.gc) && DATA[sel.gc]) return {gc:sel.gc, sv:'', opcoes:null};
    return {gc:escolhe(gs), sv:'', opcoes:gs};
  }
  if(sel.dgc) return {gc:membrosGc(sel.dgc).find(g=>DATA[g]) || sel.dgc, sv:'', opcoes:null};
  if(!ANA.gc || !DATA[ANA.gc]) ANA.gc = primeiraGc();
  return {gc:ANA.gc, sv:'', opcoes:todasGcs()};
}
function pintaAnalises(){
  $('abaTopo').hidden = true; $('exec').hidden = true; $('lista').hidden = true;
  document.querySelector('.rsBox').hidden = true;
  let el = $('ana');
  if(!el){
    el = document.createElement('section');
    el.className = 'ana'; el.id = 'ana';
    el.setAttribute('aria-labelledby', 'anaTit');
    $('lista').after(el);
    el.innerHTML = `<div class="anaBarra" id="anaBarra"><h2 class="anaTit" id="anaTit">Análises</h2>`+
      `<div class="anaTelas" role="group" aria-label="Tela de análise">`+
      TELAS_ANA.filter(([k])=>k!=='resvendas' || temRv())
        .map(([k, t])=>`<button type="button" class="anaB" data-ana="${k}" aria-pressed="false">${esc(t)}</button>`).join('')+
      `</div><label class="anaGc" id="anaGcBox" hidden><span>Gerência</span><select id="anaGc"></select></label></div>`;
    el.querySelector('.anaTelas').onclick = ev => {
      const b = ev.target.closest('[data-ana]');
      if(!b || b.dataset.ana===ANA.tela) return;
      ANA.tela = b.dataset.ana; render();
      const nb = el.querySelector(`[data-ana="${ANA.tela}"]`); if(nb) nb.focus({preventScroll:true});
    };
    $('anaGc').onchange = ev => { ANA.gc = ev.target.value; render(); };
  }
  if(ANA.tela==='resvendas' && !temRv()) ANA.tela = TELAS_ANA[0][0];
  el.querySelectorAll('[data-ana]').forEach(b=>{
    const on = b.dataset.ana===ANA.tela; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  if(ANA.tela==='resvendas'){
    // a faixa e o corpo das telas do Back Office saem; o Resumo de vendas desenha no #rvAna
    if(typeof BOS!=='undefined' && BOS.analiseSai) BOS.analiseSai();
    for(const id of ['bosFaixa', 'bosCorpo']){ const x = $(id); if(x) x.remove(); }
    $('anaGcBox').hidden = true;
    let rv = $('rvAna');
    if(!rv){ rv = document.createElement('div'); rv.id = 'rvAna'; rv.className = 'rvAna'; el.appendChild(rv); }
    RV.monta(rv, escopoRv());
    return;
  }
  { const rv = $('rvAna'); if(rv) rv.remove(); }
  const {gc, sv, opcoes} = escopoAnalises(), todas = !!opcoes;
  $('anaGcBox').hidden = !todas;
  if(todas){
    const s = $('anaGc'), foco = document.activeElement===s;
    const opc = opcoes.map(g=>`<option value="${esc(g)}"${DATA[g]?'':' disabled'}>${esc(rotuloGc(g))}${DATA[g]?'':' · sem dados'}</option>`).join('');
    if(s.innerHTML!==opc) s.innerHTML = opc;
    s.value = gc;
    if(foco) s.focus({preventScroll:true});
  }
  BOS.analise({raiz:el, topo:$('anaBarra'), tela:ANA.tela, gc, sv,
    redesenha:()=>{ if(aba===ANALISES && $('ana') && ANA.tela==='fechamentos') render(); }});
}
// saiu das Análises (outra aba, entrada): a página sai do DOM e o cabeçalho da aba volta; o estado das telas fica
function saiAnalises(){
  const el = $('ana');
  if(!el) return;
  el.remove();
  $('abaTopo').hidden = false;
  if(typeof BOS!=='undefined' && BOS.analiseSai) BOS.analiseSai();
}

// cards da aba (fora da Executiva e do Todos a Bordo), na ordem da aba. Imperdoáveis ainda não tem fonte: o card
// "indisponível" fica oculto até o dado existir; a Venda Zero não vale para a Neutraliza: sem card quando o filtro só tem
// rotas Neutraliza. Volume extra (Del Valle Frut, só na G2): SEM card desde 21/12/2026 (pedido do Fernandes: "ficam
// somente os macros"); o indicador continua no payload e o item DEL VALLE FRUT da planilha segue no Caderno e na Prêmia
function cardsDaAba(rotas, ind){
  const soNeutra = rotas.length>0 && rotas.every(ehNeutraliza);
  const oculta = k => (k==='IMPERDOAVEIS' && (!ind[k] || ind[k].unavailable)) || (k==='VENDAZERO' && soNeutra);
  return GROUPS[aba].filter(k=>!oculta(k));
}
// cards do ICS GC e de Novos Negócios com a planilha (itensAba): os do painel pelo linha() de sempre (com as rotas do
// segmento do item; ICS GC = todas) e os da chave CADERNO_ITENS pelo cardPb; Imperdoáveis e Venda Zero pela regra acima
function cardsSegAba(rotas, ind, its, op){
  const vis = new Set(cardsDaAba(rotas, ind));
  return its.filter(d=>d.fonte!=='ind' || !d.fora || vis.has(d.key)).map(d=>{
    if(d.fonte!=='ind') return marcaCv(cardPb(d, rotas), d);
    const o = d.rot!==rotuloInd(d.key) ? {...(op || {}), rot:d.rot} : op;
    return marcaCv(linha(d.key, ind[d.key], rotas, o), d);
  }).join('');
}
/* Marca "C" / "V" / "R$" ao lado do título dos cards dos incentivos (KO, 10/12/2026): nas abas Novos Negócios, Todos a
   Bordo e Prêmia Band, em TODO escopo (Diretoria, gerências, grupos, supervisões e rotas; desde o ajuste do mesmo dia,
   antes só nos do seletor Mista | Segmentada), nos dois modos do seletor e também sem a planilha.
   C = cobertura (clientes), V = volume (cx), R$ = faturamento (B2B R$; PREMISSA). Pela fonte do item: 'itc' C, 'itv' V,
   'itf' R$; os do painel ('ind') pela chave (ehVolume). Nenhum número muda; fora dessas abas, o HTML de sempre. */
const ABAS_CV = ['NOVOS_NEG', 'INCENTIVO', 'PREMIA'];
const CV_NOME = {C:'Cobertura', V:'Volume', 'R$':'Faturamento'};
const tipoCv = d => d.fonte==='itf' ? 'R$' : d.fonte==='itv' ? 'V' : d.fonte==='itc' ? 'C' : ehVolume(d.key) ? 'V' : 'C';
function marcaCv(html, d){
  if(!ABAS_CV.includes(aba)) return html;
  const t = tipoCv(d), n = CV_NOME[t];
  return html.replace(/(<div class="tit">[^<]*)/, `$1<span class="cvM" data-cv="${t}" role="img" title="${n}" aria-label="${n}">${t}</span>`);
}

/* "Puxa a média" no formato de quadro de destaque (ícone "!", o nível que mais puxa a média para baixo, o nome em vermelho e
   quantos indicadores estão no ritmo). A escolha é a de sempre (piorSv): a menor fração de indicadores no ritmo. */
const quadroPuxa = (quem, p) => `<div class="foco puxa"><div class="fi" aria-hidden="true">!</div><div>`+
  `<h3 class="t">${quem} que mais puxa a média para baixo</h3>`+
  `<p class="s"><b class="no">${esc(p.rotulo)}</b> · ${p.ok} de ${p.tot} indicadores no ritmo</p></div></div>`;

function piorSv(){
  if(sel.rota) return '';
  const grupo = P.COV_GRUPO[aba];
  /* ICS GC e Novos Negócios com a planilha (itens por segmento, KO 09/12/2026): cada unidade é medida pelos itens de
     cobertura do painel que a aba mostraria PARA ELA (itensAba da unidade: o segmento decide a lista; o número de cada
     item é o de todas as rotas da unidade, ajuste 3 do #93). Regra geral (KO, 09/12/2026): unidade sem NENHUM item de cobertura com meta (> 0) fica fora do
     ranking — a AT (Atacados, segmentada) não tem item de cobertura no ICS GC e não pode ser apontada. A aba Volume
     não muda. */
  /* Com o seletor Mista | Segmentada no escopo (ajuste do #93), só as unidades com rotas do segmento escolhido entram no
     ranking, medidas pela lista daquele segmento. */
  const cob = aba==='ICS_GC' || aba==='NOVOS_NEG', esc = cob ? segEscolhido() : null;
  const doSeg = u => !esc || (segsUnidBruto(aba, u) || []).includes(esc);
  const blocos = (rotas, u) => {
    const its = cob ? itensAba(aba, u) : null;
    if(!its){ const a = agrega(rotas).ind; return grupo.filter(k=>a[k] && !a[k].unavailable).map(k=>a[k]); }
    const a = agrega(rotas).ind;
    return its.filter(d=>!d.fora && d.fonte==='ind' && grupo.includes(d.key)).map(d=>a[d.key]).filter(b=>b && !b.unavailable);
  };
  // a unidade no ranking: {rotulo, ok, tot, razao} ou null (sem indicador; nas coberturas, sem item com meta)
  const avalia = (rotas, u, rotulo) => {
    if(!doSeg(u)) return null;
    if(esc) u = {...u, esc};
    const disp = blocos(rotas, u);
    if(!disp.length || (cob && !disp.some(b=>b.meta > 0))) return null;
    const ok = disp.filter(b=>b.onPace).length;
    return {rotulo, ok, tot:disp.length, razao:ok/disp.length};
  };
  const pior = xs => xs.filter(Boolean).reduce((p, x)=>!p || x.razao < p.razao ? x : p, null);
  if(sel.modo==='dir' && !sel.dgc){
    // Diretoria com todas as gerências: compara as gerências
    const gcs = gcsComDados();
    if(gcs.length < 2) return '';
    const p = pior(gcs.map(g=>avalia(rotasDe(g,''), {gcs:[g], sv:'', rota:''}, rotuloGc(g))));
    return !p || p.ok===p.tot ? '' : quadroPuxa('Gerência', p);
  }
  // Gerência (ou a gerência escolhida no filtro da Diretoria, sem supervisão)
  const gc = sel.modo==='dir' ? sel.dgc : sel.gc, sv = sel.modo==='dir' ? '' : sel.sv;
  if(!sv){
    // sem SV selecionado: compara as supervisões da gerência (só as rotas normais de cada uma; a Neutraliza fica fora)
    const svs = svsVisiveis(gc);
    if(svs.length < 2) return '';
    const p = pior(svs.filter(s=>!svExcluido(s)).map(s=>avalia(rotasNormais(gc, s), {gcs:[gcDoSv(s)], sv:s, rota:''}, rotuloSv(s))));
    return !p || p.ok===p.tot ? '' : quadroPuxa('Supervisão', p);
  }
  // SV selecionado, sem rota: compara as rotas dentro do SV (a Neutraliza não entra na comparação)
  if(sv===SV_NEUTRA) return '';
  const rotas = rotasNormais(gc, sv);
  if(rotas.length < 2) return '';
  const p = pior(rotas.map(r=>avalia([r], {gcs:[gcDoSv(sv)], sv, rota:r}, 'Rota '+r)));
  return !p || p.ok===p.tot ? '' : quadroPuxa('Rota', p);
}

/* Linha de resumo do cabeçalho da aba. Base e Sem compra só com supervisão (ou "Neutraliza") ou rota no filtro: na
   Diretoria e na Gerência os números ficam na Executiva. Sem "puxa a média" (a Rota sempre; Todos a Bordo; todos no
   ritmo), o card de ritmo vai para a linha da Base e do Sem compra (três cards lado a lado) e a busca fica sozinha na
   linha de baixo; sem a Base, o card de ritmo e a busca dividem a linha. Só arruma os elementos: os números são os do
   render(). */
function linhaResumo(){
  const temBase = sel.modo!=='dir' && !!(sel.sv || sel.rota);
  const temPuxa = $('puxa').innerHTML!=='';
  const tres = temBase && !temPuxa, card = $('cRitmo'), destino = tres ? $('abBase') : $('abRes');
  $('abBase').hidden = !temBase;
  $('abBase').classList.toggle('tres', tres);
  if(card.parentNode!==destino){ if(tres) destino.appendChild(card); else destino.prepend(card); }
  $('abRes').classList.toggle('semPuxa', !temPuxa && !tres);
  $('abRes').classList.toggle('soBusca', tres);
}

/* ---------- filtro rápido dos cards (Todos · Abaixo · No ritmo) ----------
   Só mostra ou oculta (classe "filtrado" no .ind): a ordem e as cores dos cards não mudam. "Abaixo" = cards fora do
   ritmo (fundo rosa); "No ritmo" = cards verdes; o card indisponível (.off) só aparece em "Todos". Volta para "Todos" ao
   trocar de aba (marcaAba) e quando o filtro escolhido fica sem card; chip sem card fica desabilitado. */
const FILTROS_CARDS = [['todos', 'Todos'], ['abaixo', 'Abaixo'], ['ritmo', 'No ritmo']];
function filtraCards(){
  const cards = [...$('lista').querySelectorAll('.ind')], com = cards.filter(c=>!c.classList.contains('off'));
  const n = {todos:cards.length, ritmo:com.filter(c=>c.classList.contains('ok')).length};
  n.abaixo = com.length - n.ritmo;
  if(!n[filtroCards]) filtroCards = 'todos';
  $('abFil').innerHTML = segBHtml() + FILTROS_CARDS.map(([v, rot]) =>
    `<button type="button" class="fchip${v===filtroCards?' on':''}" data-f="${v}" aria-pressed="${v===filtroCards}"`+
    `${n[v] || v==='todos' ? '' : ' disabled'}>${rot} <span class="fN">${n[v]}</span></button>`).join('');
  cards.forEach(c=>c.classList.toggle('filtrado', filtroCards!=='todos' &&
    (c.classList.contains('off') || c.classList.contains('ok')!==(filtroCards==='ritmo'))));
}
/* Seletor Mista | Segmentada (ajuste do #93): dois botões colados no começo da faixa do filtro rápido, só quando a aba
   tem os dois segmentos no escopo (temSegB). Clique, Enter/Espaço ou as setas trocam; o foco fica no botão escolhido. */
function segBHtml(){
  if(!temSegB()) return '';
  const e = escSegB(aba);
  return `<span class="sgBox" role="group" aria-label="Segmento dos cards">`+
    SEGB_OPC.map(([v, rot])=>`<button type="button" class="sgB${v===e?' on':''}" data-seg="${v}" aria-pressed="${v===e}"`+
      ` title="Cards da ${rot.toLowerCase()}">${rot}</button>`).join('')+`</span><span class="sgTraco" aria-hidden="true"></span>`;
}
function trocaSegB(v){
  if(!temSegB() || escSegB(aba)===v) return;
  SEGB.esc[aba] = v;
  render();
  const b = $('abFil').querySelector(`.sgB[data-seg="${v}"]`);
  if(b) b.focus();
}
$('abFil').onkeydown = e => {
  const b = e.target.closest('.sgB');
  if(!b || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  trocaSegB(e.key==='ArrowLeft' || e.key==='Home' ? SEGB_OPC[0][0] : SEGB_OPC[1][0]);
};
$('abFil').onclick = e => {
  const sg = e.target.closest('.sgB');
  if(sg) return trocaSegB(sg.dataset.seg);
  const b = e.target.closest('.fchip');
  if(!b || b.disabled || b.dataset.f===filtroCards) return;
  filtroCards = b.dataset.f;
  filtraCards();
  encaixa($('lista'));           // os cards que voltaram a aparecer medem de novo o % e o Online
};

/* ---------- etiqueta do dia (cabeçalho das abas) ----------
   "Dia útil 14 de 21 · Semana 3" no PC e "Quarta-feira · Sem. 3" no celular, com o ícone "i"; a dica traz o dia útil de
   hoje, o do Real até ontem (com o % do ritmo), o ritmo para hoje, a semana e os dias úteis pela frente contando hoje
   (no fechamento do mês, o calendário já está fechado: sem essa linha). Os mesmos números da caixa de ritmo do painel. */
function pintaEtiquetaDia(el){
  const T = P.TOTAL_DIAS_UTEIS, paceHoje = Math.round(P.DIA_HOJE / T * 100);
  el.innerHTML = `<span class="pdL">Dia útil ${P.DIA_HOJE} de ${T} · Semana ${P.SEMANA_NUM}</span>`+
    `<span class="pdC">${esc(P.DIA_SEMANA)} · Sem. ${P.SEMANA_NUM}</span><span class="pdI" aria-hidden="true">i</span>`;
  el.dataset.dica = `<div class="t">${esc(P.DIA_SEMANA)} · dia útil ${P.DIA_HOJE} de ${T}</div>`+
    `Real até ontem: dia útil <b>${P.DIA_ONTEM}/${T}</b> (<b class="v">${P.PACE_ONTEM_PCT}%</b>)<br>`+
    `Para entrar no ritmo hoje: <b class="v">${paceHoje}%</b><br>`+
    `Semana N°${P.SEMANA_NUM} (${esc(P.SEMANA_TIPO)})`+
    (P.FECHAMENTO ? '' : `<br>Dias úteis pela frente, com hoje: <b>${T - P.DIA_HOJE + 1}</b>`);
  ativaDica(el);
  if(_dicaEl===el) caixaDica().innerHTML = el.dataset.dica;      // aberta durante uma atualização: o texto novo
}

/* ---------- caixa de comentário (dica) ----------
   Um div.dica único (role=tooltip, position:fixed) com o HTML de data-dica do elemento. PC: aparece com o mouse em cima,
   acompanhando o cursor, e some ao sair; teclado: no foco (some no blur e no ESC); toque: abre e fecha no toque, e tocar
   fora ou rolar a página fecha. O tipo de ponteiro vem do pointerdown (no celular o navegador simula um "mousemove"
   antes do clique). O elemento com a dica aberta ganha a classe emFoco ("foco" é a dos quadros de destaque). Reutilizada
   pelas linhas da Executiva: ativaDica(el) liga um elemento uma vez só. */
let _dica = null, _dicaEl = null, _ponteiro = 'mouse';
const _comDica = new WeakSet();
function caixaDica(){
  if(!_dica){
    _dica = document.createElement('div');
    _dica.className = 'dica'; _dica.id = 'dica'; _dica.setAttribute('role', 'tooltip');
    document.body.appendChild(_dica);
  }
  return _dica;
}
const soltaDica = el => { el.classList.remove('emFoco'); el.removeAttribute('aria-describedby'); };
// x, y = posição do cursor (mouse); sem eles (foco, toque), abaixo do elemento, alinhada à direita dele
function mostraDica(el, x, y){
  const d = caixaDica();
  d.innerHTML = el.dataset.dica || '';
  d.classList.add('on');
  if(_dicaEl && _dicaEl!==el) soltaDica(_dicaEl);
  _dicaEl = el;
  el.classList.add('emFoco');
  el.setAttribute('aria-describedby', 'dica');
  const r = el.getBoundingClientRect(), caixa = d.getBoundingClientRect();
  const w = Math.ceil(caixa.width), h = Math.ceil(caixa.height);
  let left = x!=null ? x + 14 : r.right - w, top = y!=null ? y + 16 : r.bottom + 6;
  left = Math.max(8, Math.min(left, innerWidth - w - 8));
  if(top + h > innerHeight - 8) top = Math.max(8, (y!=null ? y : r.top) - h - 10);
  d.style.left = left + 'px';
  d.style.top = top + 'px';
}
function escondeDica(){
  if(_dica) _dica.classList.remove('on');
  if(_dicaEl) soltaDica(_dicaEl);
  _dicaEl = null;
}
const toque = () => _ponteiro==='touch' || _ponteiro==='pen';
function ativaDica(el){
  if(_comDica.has(el)) return;
  _comDica.add(el);
  el.addEventListener('pointerdown', e => { _ponteiro = e.pointerType; });
  el.addEventListener('pointermove', e => { if(e.pointerType==='mouse') mostraDica(el, e.clientX, e.clientY); });
  el.addEventListener('pointerleave', e => { if(e.pointerType==='mouse' && _dicaEl===el) escondeDica(); });
  el.addEventListener('focus', () => { if(!toque()) mostraDica(el); });
  el.addEventListener('blur', () => { if(_dicaEl===el && !toque()) escondeDica(); });
  el.addEventListener('click', () => { if(toque()){ if(_dicaEl===el) escondeDica(); else mostraDica(el); } });
}
// toque (ou clique) fora fecha; a página rolando fecha; ESC fecha
document.addEventListener('pointerdown', e => { _ponteiro = e.pointerType; if(_dicaEl && !_dicaEl.contains(e.target)) escondeDica(); });
document.addEventListener('keydown', e => { if(e.key==='Escape') escondeDica(); });
addEventListener('scroll', () => { if(_dicaEl) escondeDica(); }, {passive:true});

/* ---------- aba Executiva (Diretoria, Gerência, Supervisão e, desde a PN-60, uma rota no filtro) ----------
   Resumo do filtro: 4 KPIs, os quadros "Foco do fechamento" e "Meta do dia (SAP)" da categoria em análise, os medidores
   das 5 categorias de volume, o Mapa por unidade (Sem compra, o desvio das 5 categorias e as coberturas no ritmo; desde
   07/12/2026 no lugar dos blocos "Tendência x Meta" e "Sem compra"), a Agenda de hoje e as Coberturas por unidade em abas.
   Unidades = os grupos da cascata no 1º nível do filtro (gruposDo(ctxInicial())): Diretoria -> gerências; gerência (ou
   grupo no Total) -> supervisões + a linha "Neutraliza"; supervisão -> rotas. Virtuais e EV* ficam fora das listas de
   unidades e dentro dos totais (o total é o agrega() das rotas do filtro, o mesmo dos cards). Nada é recalculado por
   fora: os números saem de agrega() (Meta, Real, Tendência, metaDia, pct, onPace, base e sem compra), do payload e do
   online (os mesmos campos dos cards e das gavetas). Desvio = Tendência / Meta - 1 com o valor exato (o sinal
   decide a cor, como no SAC). Fechamento do mês: medidores e Mapa pelo realizado (Real / Meta - 1, "Realizado x Meta");
   sem "Meta do dia" e sem "Agenda de hoje". O bloco "Evolução contra o mês anterior" (Etapa 8c, só Volume) lê a chave
   MES_ANTERIOR do payload (NUCLEO.mesAnterior); sem ela ou com CONFIG.EVOLUCAO_ATIVA = false, não aparece. */
const EXEC = 'EXEC';
// cor de cada categoria: só o preenchimento do medidor (com 55% de opacidade)
const COR_CAT = {'VOL REFRIGERANTES':'#e8231e', 'VOL CERVEJAS':'#1fc93a', 'VOL STILL':'#e2ec12', 'VOL AGUA MINERAL':'#4f86e8',
                 'VOL DEST+ART+CND':'#9b6bdb'};
// rótulos curtos das colunas da tabela de coberturas (o nome inteiro fica no title)
const CURTO_COB = {'CCTM 2L PET':'CCTM 2L Pet', 'KS TT':'KS TT', 'REFRI SABORES ZERO':'Refri Sab. Zero',
  'CERVEJAS 600ML RETORNAVEL':'Cerv. 600ml Ret.', 'CERVEJAS':'Cervejas', 'EISENBAHN':'Eisen\u00adbahn', 'KAPO':'Kapo',
  'POWERADE':'Powerade', 'ARTD KO':'Artd KO', 'CAMPARI':'Campari', 'DREHER':'Dreher', 'PERFETTI TT':'Perfetti TT',
  'APEROL':'Aperol', 'INC HEINEKEN':'Heineken', 'INC EISENBAHN 600ML':'Eisenb. 600ml', 'INC HEINEKEN 600ML':'Heinek. 600ml'};
let catExec = '';      // categoria em análise (chave de GROUPS.VOLUME); '' = a primeira (Refrigerantes)
/* A aba existe em todos os escopos desde a PN-60 (16/11/2026): com uma rota no filtro ela passou a ser a tela de quem
   roda a rota (abaixo, "Executiva no escopo de uma rota"). Não há mais nenhum caso em que a aba some, então a linha do
   render que troca para o Volume quando ela está escondida nunca dispara (fica como rede de segurança). Desde 08/12/2026
   ela é também a aba INICIAL do perfil Rota (aplicaAcesso; antes era o Volume, R-UI-16). */
const temExecutiva = () => true;
/* Escopo de uma rota: exatamente o caso em que ctxInicial() devolve nivel 'cli' (uma rota no filtro, fora da Diretoria e
   do escopo do nível acima). Decide o que a Executiva mostra; nunca mexe no acesso, no sel nem na entrada. */
const escopoRota = () => !acimaAtivo() && sel.modo!=='dir' && !!sel.rota;
// nome visível da aba EXEC pelo perfil (CONFIG.ABA_EXEC_NOME: Diretoria, Gerencial, Supervisão, Rota); sem acesso (link
// do Resumo), pelo modo do filtro e pela rota escolhida
const nomeAbaExec = () => { const n = CONFIG.ABA_EXEC_NOME;
  return n[ACESSO ? ACESSO.perfil : (sel.modo==='dir' ? 'dir' : sel.rota ? 'rota' : 'gc')] || n.gc; };
const catAtual = () => GROUPS.VOLUME.includes(catExec) ? catExec : GROUPS.VOLUME[0];
const comMeta = b => !!b && !b.unavailable && b.meta > 0;
// desvio da categoria: Tendência / Meta - 1 (no fechamento, Real / Meta - 1), sem arredondar
const desvioVol = b => (P.FECHAMENTO ? b.real : b.tendencia) / b.meta - 1;
const pctBR = (v, casas) => v.toLocaleString('pt-BR', {minimumFractionDigits:casas, maximumFractionDigits:casas});
const fmtDesvio = (d, casas) => `${d>=0 ? '+' : '−'}${pctBR(Math.abs(d*100), casas)}%`;
// volume online de hoje das rotas (o mesmo número da caixa Online dos cards de volume)
const onlineVol = (rotas, k) => rotas.reduce((a,r)=>a+((((ONLINE && ONLINE.volume) || {})[r] || {})[k] || 0), 0);
// nível das unidades: [singular, plural, sujeito da frase] (o código da rota já diz "Rota 111")
const NIVEL_EXEC = {gc:['gerência', 'gerências', 'A gerência'], sv:['supervisão', 'supervisões', 'A supervisão'],
                    rota:['rota', 'rotas', 'A'], cli:['cliente', 'clientes', 'A rota']};

// unidades do 1º nível do filtro, cada uma com o agrega() das próprias rotas (gerências sem dados ficam fora);
// cod = o código sem o nome (GC.AT, SV.AP.1, Neutraliza, Rota 111); filho = o contexto da cascata dentro dela
function unidadesExec(ctx){
  return gruposDo(ctx, null).filter(g=>!g.off)
    .map(g=>({cod:g.nome.split(' · ')[0], nome:g.nome, rotas:g.rotas, filho:g.filho, a:agrega(g.rotas)}));
}
// linha de total: BAND na Diretoria; com filtro, o código da própria unidade (GC.AT, GC.IT+MO, SV.AP.1, Neutraliza)
function totalExec(ctx, rotas, a){
  const cod = ctx.nivel==='gc' ? 'BAND' : ctx.nivel==='sv' ? 'GC.' + membrosGc(ctx.gc).join('+') : ctx.chave;
  return {cod, nome: ctx.nivel==='gc' ? 'BAND' : ctx.nome, rotas, a, tot:true};
}

function pintaExecutiva(rotas, a, visitas){
  if(_dicaEl && $('exec').contains(_dicaEl)) escondeDica();      // a linha com a dica aberta vai ser redesenhada
  const ctx = ctxInicial(), us = unidadesExec(ctx), tot = totalExec(ctx, rotas, a);
  const niv = NIVEL_EXEC[ctx.nivel] || NIVEL_EXEC.rota, k = catAtual(), fech = !!P.FECHAMENTO;
  // PN-60: no escopo de uma rota os quatro blocos por unidade mostrariam a própria rota repetida; saem e entram os da rota
  const soRota = ctx.nivel==='cli';
  pintaKpisExec(a, visitas);
  pintaPrioExec(ctx);
  /* tela da rota (08/12/2026): os 4 KPIs e os dois quadros saem (no lugar deles, o cabeçalho e a faixa da rota); fora
     dela o hidden = false não deixa atributo nenhum, então o HTML fica o de antes */
  $('exec').querySelector('.exKpis').hidden = soRota;
  $('exec').querySelector('.exFocos').hidden = soRota;
  $('exFocoTxt').innerHTML = soRota ? '' : textoFoco(k, a.ind[k], us, niv);
  $('exDia').hidden = fech;
  $('exDiaTxt').innerHTML = fech || soRota ? '' : textoMetaDia(k, a.ind[k], rotas, us, niv);
  $('exGauges').classList.toggle('rlGauges', soRota);
  pintaMedidores(rotas, a.ind, k, soRota);
  // "Abrir por" (cabeçalho fixo): o nível do filtro (padrão), canal, cliente, Key Account ou marca (só o aviso)
  const ab = modoAbrir();
  blocoExec('exDivs').hidden = soRota;
  $('exAg').hidden = fech || soRota;
  blocoExec('exCob').hidden = soRota;
  if(soRota){
    // nada por unidade: o HTML antigo sai para não ficar escondido e desatualizado
    $('exDivs').innerHTML = ''; $('exChips').innerHTML = ''; $('exMapaTab').innerHTML = ''; $('exMapaLeg').innerHTML = '';
    $('exAgenda').innerHTML = ''; $('exAgSelo').textContent = ''; $('exCob').innerHTML = ''; $('exCobAbas').innerHTML = '';
    pintaRotaExec(ctx, rotas, a, visitas);
  } else {
    tiraRotaExec();
    // modo nível = o Mapa por unidade; canal, cliente, Key Account ou marca = o bloco por dimensão de sempre, no lugar dele
    const nv = ab==='nivel';
    $('exMapa').hidden = !nv;
    $('exChips').hidden = nv;
    $('exDivs').hidden = nv;
    if(nv){
      $('exChips').innerHTML = ''; $('exDivs').innerHTML = ''; $('exDivs').className = 'divs';
      pintaMapa(us, tot, niv);
    } else {
      $('exMapaTab').innerHTML = ''; $('exMapaLeg').innerHTML = '';
      pintaDesviosDim(ab, tot, k);
    }
    if(fech){ $('exAgenda').innerHTML = ''; $('exAgSelo').textContent = ''; } else pintaAgenda(us, tot, niv, ctx);
    pintaCoberturasExec(us, tot, niv);
  }
  pintaEvolucao(us, tot, niv);
  $('exec').querySelectorAll('[data-dica]').forEach(ativaDica);
}
/* Prioridades de hoje em caixas (R-BO-13 na Executiva; 07/12/2026): logo depois dos KPIs. A regra é a do prioridades.js
   (PRIO.monta, pura), a MESMA do Resumo do Back Office: aqui só o escopo, pelo que a Executiva mostra (ctxInicial, que já
   segue o escopo do nível acima): Diretoria "Todas" = ranking entre as gerências; gerência (ou grupo) = supervisões e
   rotas, como o Back Office; supervisão (ou "Neutraliza") = rotas. No escopo de uma rota o bloco NÃO aparece (a tela da
   rota já tem os blocos próprios, PN-60). Os links levam ao que a Executiva já tem (Venda Zero e ICS GC = a cascata do
   item; sem compra = a gaveta Sem compra; atenção = a unidade na cascata do 1º indicador abaixo; estrutura = só o texto).
   O bloco é criado e removido aqui (como a caixa da rota): fora dele, o #exec continua byte a byte o de antes. */
let _prioBox = null, _prios = [];
function escopoPrioExec(ctx){
  if(ctx.nivel==='gc') return {nivel:'dir', gcs:gcsComDados()};
  if(ctx.nivel==='sv') return {nivel:'gc', gcs:membrosGc(ctx.gc)};
  if(ctx.nivel==='rota') return {nivel:'sv', gcs:membrosGc(ctx.gc), sv:ctx.chave};
  return null;     // 'cli' = uma rota: sem o bloco
}
function pintaPrioExec(ctx){
  const esc0 = typeof PRIO==='undefined' ? null : escopoPrioExec(ctx);
  if(!esc0){
    if(_prioBox && _prioBox.isConnected) _prioBox.remove();
    _prioBox = null; _prios = []; return;
  }
  if(!_prioBox || !_prioBox.isConnected){
    _prioBox = document.createElement('section');
    _prioBox.className = 'bloco exPrio';
    _prioBox.id = 'exPrio';
    _prioBox.setAttribute('aria-labelledby', 'exTPrio');
    $('exec').insertBefore(_prioBox, $('exec').querySelector('.exFocos'));
  }
  // a caixa ESTRUTURA (rota sem vendedor, supervisão sem supervisor, gerência sem gerente) fica só no Back Office
  // (KO, 10/12/2026): a regra (PRIO.monta) é a mesma; a Executiva só não a desenha, e a numeração segue contínua
  _prios = PRIO.monta(P, esc0).filter(p => p.id!=='estrutura').map((p, i) => ({...p, n:i + 1}));
  const ag = agendaDe(rotasAtuais());
  const link = p => p.id==='estrutura' ? ''
    : `<button type="button" class="prIr" data-prio-ir="${esc(p.id)}">${esc(LINK_PRIO[p.id] || p.botao)} →</button>`+
      // a caixa CLIENTES da agenda de hoje (chip "Hoje"; fora do fechamento): também o link para o bloco Agenda de hoje
      (p.id==='semcompra' && p.sc==='Hoje' && !P.FECHAMENTO ? '<button type="button" class="prIr prAg" data-prio-ag="1">Abrir a agenda de hoje →</button>' : '');
  _prioBox.innerHTML = `<div class="bCab"><h3 id="exTPrio">Prioridades de hoje</h3>`+
    `<span class="s">${esc(`${P.DIA_SEMANA || ''}${ag.ag ? ` · ${ag.ag.toLocaleString('pt-BR')} clientes na agenda` : ''}`)}</span></div>`+
    PRIO.caixas(_prios, link, 'Nada a priorizar neste escopo.', 'exVazio');
  _prioBox.querySelectorAll('[data-prio-ir]').forEach(b => { b.onclick = () => abrePrio(b.dataset.prioIr); });
  _prioBox.querySelectorAll('[data-prio-ag]').forEach(b => { b.onclick = irAgenda; });
}
// rótulo do link na Executiva (o destino é a gaveta, não a tela do Back Office)
const LINK_PRIO = {vz:'Abrir Venda Zero', semcompra:'Abrir sem compra', ics:'Abrir ICS GC', atencao:'Abrir na cascata'};
function abrePrio(id){
  const p = _prios.find(x => x.id===id);
  if(!p) return;
  const disp = k => { const b = agrega(rotasAtuais()).ind[k]; return !!b && !b.unavailable; };
  if(id==='vz'){ if(disp('VENDAZERO')) abreIndicador('VENDAZERO'); return; }
  if(id==='ics'){ if(disp(p.itens[0])) abreIndicador(p.itens[0]); return; }
  if(id==='semcompra'){
    abreSemCompra();
    // em dia não útil a prioridade é o sem compra do MÊS: a gaveta vai direto para "Todos"
    const t = p.sc==='Todos' && $('dCorpo').querySelector('.dchip[data-d="Todos"]');
    if(t) t.click();
    return;
  }
  if(id==='atencao'){
    const k = (p.ks || [])[0];
    if(!k || !disp(k)) return;
    abreIndicador(k);
    const u = unidadesExec(ctxInicial()).find(x => x.cod===p.unidadeRot);
    if(CASC && u && u.filho){ CASC.pilha.push(u.filho); pintaCascata(); }
  }
}
// a seção .bloco que embrulha um dos blocos da Executiva (o cabeçalho dele vem junto)
const blocoExec = id => $(id).closest('.bloco');

// KPIs: os mesmos números dos cards Base, Sem compra e "visitas hoje" e do card "Categorias na tendência" do Volume
function pintaKpisExec({ind, tot}, visitas){
  const pctSem = (tot.semCompra!=null && tot.baseTotal) ? Math.round(tot.semCompra/tot.baseTotal*100) : null;
  $('exNBase').textContent = tot.baseTotal.toLocaleString('pt-BR');
  $('exNSem').textContent = tot.semCompra==null ? '—' : tot.semCompra.toLocaleString('pt-BR');
  $('exXSem').textContent = pctSem==null ? 'sem dado de compra no mês' : `${pctSem}% da base · sem compra no mês`;
  $('exNVis').textContent = visitas.toLocaleString('pt-BR');
  const v = ritmoGrupo(ind, 'VOLUME'), ics = ritmoGrupo(ind, 'ICS_GC'), nn = ritmoGrupo(ind, 'NOVOS_NEG');
  $('exNCat').innerHTML = `${v.x}<small> / ${v.n}</small>`;
  $('exNCat').className = 'n ' + (v.n ? (v.ok ? 'ok' : 'no') : '');
  // coberturas no ritmo: os cards "Ritmo de coberturas" do ICS GC e de Novos Negócios somados
  $('exXCat').innerHTML = `Coberturas no ritmo: <b>${ics.x + nn.x} / ${ics.n + nn.n}</b>`;
}

/* Foco do fechamento (categoria em análise): falta = Meta - Tendência; a maior falta entre as unidades fora da tendência
   (pctTendencia < 100), em % da soma das faltas positivas delas. No fechamento do mês, pelo realizado (Meta - Real).
   No escopo de uma rota o quadro não aparece (tela da rota, 08/12/2026). */
function textoFoco(k, b, us, niv){
  const nome = esc(rotuloInd(k)), fech = !!P.FECHAMENTO;
  if(!comMeta(b)) return `${nome}: sem meta neste escopo.`;
  const pct = x => fech ? x.pctReal : x.pctTendencia, proj = x => fech ? x.real : x.tendencia;
  if(b.onPace){
    const t0 = fech ? `${nome} fechou o mês em <b class="ok">${pct(b)}%</b> da meta: meta batida.`
                    : `${nome} está em <b class="ok">${pct(b)}%</b> de tendência: no caminho da meta.`;
    return t0;
  }
  const fora = us.map(u=>({u, b:u.a.ind[k]})).filter(x=>comMeta(x.b) && pct(x.b) < 100)
    .map(x=>({...x, f:x.b.meta - proj(x.b)})).filter(x=>x.f > 0);
  const soma = fora.reduce((s,x)=>s+x.f, 0), top = fora.reduce((m,x)=>!m || x.f > m.f ? x : m, null);
  let t = fech ? `${nome} fechou o mês em <b class="no">${pct(b)}%</b> da meta; faltaram <b class="no">${fmt0(b.meta - proj(b))}</b>.`
    : `${nome} está em <b class="no">${pct(b)}%</b> de tendência; faltam <b class="no">${fmt0(b.meta - proj(b))}</b> para a meta.`;
  if(top){
    const quem = top.u.cod===SV_NEUTRA ? `A linha <b>${SV_NEUTRA}</b>` : `${niv[2]} <b>${esc(top.u.cod)}</b>`;
    t += ` ${quem} concentra <b class="no">${Math.round(top.f/soma*100)}%</b> dessa falta (${fmt0(top.f)}).`;
  }
  return t;
}
/* Meta do dia (SAP): online de hoje x meta do dia (META_RECUPERAVEL_ROTA somada, como no card); a unidade "alcançou" com a
   meta do dia batida (<= 0) ou com o online >= a meta do dia (a regra da caixa Online). */
function textoMetaDia(k, b, rotas, us, niv){
  const nome = esc(rotuloInd(k)), md = b && !b.unavailable ? b.metaDia : null;
  if(md==null) return `${nome}: sem meta do dia do SAP neste escopo.`;
  const onl = onlineVol(rotas, k);
  if(semDiaUtil()){   // dia não útil: sem a frase "N de M ... alcançaram"
    const q = diaNaoUtil();
    return `${nome}: hoje não é dia útil${q ? ` (${q})` : ''}; não há meta do dia. Online de hoje: <b>${fmt0(onl)}</b>.`;
  }
  /* Meta do dia <= 0 em dia útil: a mesma regra do painel (metaBatida, R-UI-11). No escopo de uma rota o quadro não
     aparece (tela da rota, 08/12/2026). */
  if(metaBatida(md)) return `${nome}: meta do dia já batida neste escopo.`+
    ` Online de hoje: <b class="ok">${fmt0(onl)}</b>.`;
  const frase = `${nome}: online de hoje <b class="${onl >= md ? 'ok' : 'no'}">${fmt0(onl)}</b> contra meta do dia de <b>${fmt0(md)}</b>`+
    ` (${Math.round(onl/md*100)}%).`;
  const com = us.map(u=>({md:(u.a.ind[k] || {}).metaDia, onl:onlineVol(u.rotas, k)})).filter(x=>x.md!=null);
  const alc = com.filter(x=>metaBatida(x.md) || x.onl >= x.md).length;
  return `${frase} ${alc} de ${com.length} ${com.length===1 ? niv[0] : niv[1]}`+
    ` ${alc===1 ? 'já alcançou' : 'já alcançaram'} a meta do dia.`;
}

// troca a categoria em análise (medidor ou chip) e devolve o foco ao elemento escolhido
function escolheCat(k, caixa){
  catExec = k;
  render();
  const el = $(caixa).querySelector(`[data-k="${k}"]`);
  if(el) el.focus({preventScroll:true});
}

/* Medidores: meia-lua com (Real + online de hoje) / Meta (até 100%) e, no centro, esse % com 1 casa ("Real + Online"; decisão
   da Karen, 10/11/2026, em qualquer dia; sem online, fechamento ou sem online.json, Real / Meta e "real"); "faltam X para a
   meta" (X = Meta - (Real + online de hoje), como a Diferença dos cards e o Faltam da gaveta; sem online, Meta - Real) ou, com
   Real + online >= Meta, o selo "META BATIDA!" com "+X acima da meta" (X = Real + online - Meta; KO, 07/12/2026); Meta | Real | Online (o Real faturado e o online de
   hoje separados, "—" sem online; três caixas lado a lado em qualquer largura, com data-fit-min 7 nos três números: no dado
   real a fonte nunca desce abaixo de 8 px — "5.949.999", o maior número de hoje, cabe em 8 px na caixa mais estreita, de
   42 px —, e o 7 é piso de segurança para um número de 10 caracteres); Tendência e o desvio com 2 casas (↓ rosa abaixo de 0, ↑ verde a partir de 0, pelo valor
   exato; em dia não útil com online, Real + online + Neg Restante: ver abaixo); a linha da meta do dia do card. O online da
   categoria é calculado uma vez (data-online no .gCard; vazio no fechamento e sem online.json); data-pct = o % mostrado, exato
   (base / Meta, sem formatar). */
/* compacto (tela da rota, 08/12/2026): o cartão menor — nome, arco, o mesmo % (Real + Online ÷ Meta, uma casa) com
   "real + online", a seta numa bolinha (▲ verde com o % da tendência >= 100, ▼ vermelha abaixo; em dia não útil com
   online, a Tendência do medidor de sempre, Real + online + Neg Restante) seguida do % da tendência, e o rodapé "dia N ·
   ±dif" (a dif da meta do dia, a mesma conta e a mesma cor do rodapé de sempre). Sem o quadro Meta | Real | Online e sem
   o "faltam" (estão na gaveta da categoria). Fechamento: sem seta nem rodapé; dia não útil: "sem meta do dia · sábado". */
function pintaMedidores(rotas, ind, k, compacto){
  const fech = !!P.FECHAMENTO;
  $('exSCat').textContent = compacto ? (fech ? 'Real do mês fechado ÷ meta do mês' : 'Real + online ÷ meta do mês · tendência e meta do dia')
    : fech ? 'Real do mês fechado contra a meta do mês'
    : 'Real até ontem contra a meta do mês · tendência pelo critério do SAC';
  $('exGauges').innerHTML = GROUPS.VOLUME.map(c=>{
    const b = ind[c], nome = esc(rotuloInd(c));
    if(!comMeta(b)) return `<div class="gCard off" data-k="${esc(c)}"><div class="gTit">${nome}</div>`+
      `<div class="gDia gSem">${compacto ? 'sem meta' : 'sem meta neste escopo'}</div></div>`;
    const onl = fech || !ONLINE ? null : onlineVol(rotas, c), ro = realOnline(c, rotas, b, onl), base = ro == null ? b.real : ro;
    /* dia não útil (decisão da Karen, 31/10/2026): a Neg de hoje é zero (o SAP não tem o dia), então a venda de hoje entra
       por cima do plano: Tendência = Real + online + Neg Restante e o desvio sobre ela. Sem online (sem online.json), tudo
       como no dia útil. Dia útil e fechamento: a Tendência e o desvio de sempre. O arco e o % contam o online em qualquer dia. */
    const sdu = semDiaUtil() && ro != null, tend = sdu ? base + (b.negRestante || 0) : b.tendencia;
    const v = Math.max(0, Math.min(100, base/b.meta*100)), d = sdu ? tend / b.meta - 1 : desvioVol(b), on = c===k;
    /* rodapé (KO, 07/12/2026): a diferença contra a meta do dia no lugar do "· online Y" (o online já está na caixa Online).
       dif = online − meta do dia, crus, arredondada só no fim (R-QLD-15); "+"/"−" e "0" sem sinal; cor pelo valor cru: verde
       com online >= meta do dia, vermelho abaixo. Meta do dia <= 0 = "meta do dia batida" (R-UI-11), verde; sem online.json,
       "· sem online" (nunca uma dif com online 0); dia não útil, só o rótulo, sem o online; metaDia nula, "—"; fechamento, sem
       a linha. O title (e o texto só para leitor de tela) dizem o online por extenso. */
    const mdTxt = b.metaDia==null ? '' : fmt0(b.metaDia), onTit = onl == null ? '' : ` title="meta do dia ${mdTxt} · online ${fmt0(onl)}"`;
    const dCru = onl == null || b.metaDia == null ? null : onl - b.metaDia, dR = dCru == null ? 0 : Math.round(dCru);
    const dia = fech ? '' : b.metaDia==null ? '<div class="gDia">meta do dia —</div>'
      : semDiaUtil() ? `<div class="gDia">${rotuloSemMetaDia()}</div>`
      : metaBatida(b.metaDia) ? `<div class="gDia ok"${onTit}>meta do dia batida</div>`
      : onl == null ? `<div class="gDia">meta do dia ${mdTxt} · sem online</div>`
      : `<div class="gDia ${dCru >= 0 ? 'ok' : 'no'}"${onTit}>meta do dia ${mdTxt} · dif <b>${dR > 0 ? '+' : dR < 0 ? '−' : ''}${fmt0(Math.abs(dR))}</b>`+
        `<span class="sr-only"> (online ${fmt0(onl)})</span></div>`;
    if(compacto){
      const pt = fech ? null : sdu ? Math.round(tend / b.meta * 100) : b.pctTendencia, okT = pt!=null && pt >= 100;
      const sx = dR > 0 ? '+' : dR < 0 ? '−' : '';
      const rod = fech ? '' : b.metaDia==null ? '<div class="gDia rlGDia">dia —</div>'
        : semDiaUtil() ? `<div class="gDia rlGDia">${rotuloSemMetaDia()}</div>`
        : metaBatida(b.metaDia) ? `<div class="gDia rlGDia ok"${onTit}>${META_BATIDA}</div>`
        : onl == null ? `<div class="gDia rlGDia">dia ${mdTxt} · sem online</div>`
        : `<div class="gDia rlGDia ${dCru >= 0 ? 'ok' : 'no'}"${onTit}>dia ${mdTxt} · <b>${sx}${fmt0(Math.abs(dR))}</b>`+
          `<span class="sr-only"> (online ${fmt0(onl)})</span></div>`;
      return `<div class="gCard rlG${on ? ' sel' : ''}" role="button" tabindex="0" aria-pressed="${on}" data-k="${esc(c)}" data-desvio="${d}"`+
        ` data-meta="${b.meta}" data-real="${b.real}" data-online="${onl == null ? '' : onl}" data-pct="${base / b.meta}"`+
        ` data-tend="${tend == null ? '' : tend}" data-pct-tend="${pt == null ? '' : pt}" data-md="${b.metaDia == null ? '' : b.metaDia}">`+
        `<div class="gTit">${nome}</div>`+
        `<svg class="gSvg" viewBox="0 0 120 66" aria-hidden="true"><path class="tr" d="M10 60 A50 50 0 0 1 110 60"/>`+
        `<path class="vl" d="M10 60 A50 50 0 0 1 110 60" style="stroke:${COR_CAT[c] || 'var(--cinza-escuro)'}" pathLength="100"`+
        ` stroke-dasharray="${v.toFixed(2)} 100"/></svg>`+
        `<div class="gPct">${pctBR(base / b.meta * 100, 1)}%<small>${ro != null ? 'real + online' : 'real'}</small></div>`+
        (pt == null ? '' : `<div class="rlGT ${okT ? 'ok' : 'no'}"><span class="rlBola" aria-hidden="true">${okT ? '▲' : '▼'}</span>`+
          `${pt}%<span class="sr-only"> de tendência</span></div>`) + rod + '</div>';
    }
    const dif = b.real - b.meta;
    return `<div class="gCard${on ? ' sel' : ''}" role="button" tabindex="0" aria-pressed="${on}" data-k="${esc(c)}" data-desvio="${d}"`+
      ` data-meta="${b.meta}" data-real="${b.real}" data-online="${onl == null ? '' : onl}" data-pct="${base / b.meta}" data-tend="${tend == null ? '' : tend}">`+
      `<div class="gTit">${nome}</div>`+
      `<svg class="gSvg" viewBox="0 0 120 66" aria-hidden="true"><path class="tr" d="M10 60 A50 50 0 0 1 110 60"/>`+
      `<path class="vl" d="M10 60 A50 50 0 0 1 110 60" style="stroke:${COR_CAT[c] || 'var(--cinza-escuro)'}" pathLength="100"`+
      ` stroke-dasharray="${v.toFixed(2)} 100"/></svg>`+
      `<div class="gPct">${pctBR(base / b.meta * 100, 1)}%<small>${ro != null ? 'Real + Online' : 'real'}</small></div>`+
      /* meta do mês batida (KO, 07/12/2026): selo "META BATIDA!" em destaque e, pequeno, "+X acima da meta" */
      (base >= b.meta ? `<div class="gFalta ok gBat"><span class="gSelo" data-fit="" data-fit-min="9">META BATIDA!</span>`+
                        `<small data-fit="" data-fit-min="7">+${fmt0(base - b.meta)} acima da meta</small></div>`
                      : `<div class="gFalta">faltam ${fmt0(b.meta - base)} para a meta</div>`)+
      `<div class="gMR"><div><small>Meta</small><b data-fit="" data-fit-min="7">${fmt0(b.meta)}</b></div>`+
      `<div><small>Real</small><b data-fit="" data-fit-min="7">${fmt0(b.real)}</b></div>`+
      `<div><small>Online</small><b data-fit="" data-fit-min="7">${onl == null ? '—' : fmt0(onl)}</b></div></div>`+
      `<div class="gTend"><small>${fech ? 'Realizado x Meta' : 'Tendência'}</small>`+
      `<b data-fit="" data-fit-min="10">${fech ? (dif>0 ? '+' : '') + fmt0(dif) : fmt0(tend)}</b>`+
      `<span class="pill ${d>=0 ? 'pos' : 'neg'}">${d>=0 ? '↑' : '↓'} ${pctBR(Math.abs(d*100), 2)}%</span></div>${dia}</div>`;
  }).join('');
  // escolhe a categoria em análise (como sempre) e abre a gaveta dela por unidade; o medidor sem meta não é clicável
  $('exGauges').querySelectorAll('.gCard[role="button"]').forEach(el=>clicavel(el, ()=>{
    const k = el.dataset.k;
    escolheCat(k, 'exGauges');
    abreCategoria(k);
  }));
}
/* A largura de cada caixa do quadro Meta | Real | Online muda sem resize da janela (recolher ou abrir o painel lateral no PC),
   e com ela a fonte que cabe em cada número: os números do quadro medem de novo (encaixa) quando a largura do bloco dos
   medidores muda. Só a largura conta e a medida espera o próximo quadro (sem laço do observador). */
{ const g = $('exGauges');
  if(g && window.ResizeObserver){ let w = 0, q = 0;
    new ResizeObserver(es => { const nw = Math.round(es[0].contentRect.width);
      if(nw === w) return; w = nw; cancelAnimationFrame(q); q = requestAnimationFrame(() => encaixa(g)); }).observe(g); } }

/* Gaveta "[Categoria] por gerência / supervisão / rota" (tocar num medidor): um cartão de total e um por unidade, as mesmas
   do Mapa por unidade (os grupos da cascata no 1º nível do filtro: gerências; supervisões + "Neutraliza"; rotas; virtuais e
   EV* fora das listas e dentro do total). Nada é recalculado: Meta, Real, Tendência, pctReal e pctTendencia saem de agrega().
   Unidade sem meta na categoria fica fora; ordem pelo Real / Meta exato, do maior para o menor, com a "Neutraliza" por
   último. Cor (status): verde = Real >= Meta (meta batida); âmbar = pctTendencia >= 100 (na tendência: a regra do card de
   Volume e do Mapa por unidade, não o ritmo linear); vermelho = o resto. Fechamento do mês: verde (Real >= Meta) ou
   vermelho, sem a barra de Tendência. Fechar a gaveta mantém a categoria em análise. */
const ST_CAT = {bat:'cuBat', tend:'cuTend', abx:'cuAbx'};
const statusCat = b => b.real >= b.meta ? 'bat' : !P.FECHAMENTO && b.pctTendencia!=null && b.pctTendencia >= 100 ? 'tend' : 'abx';
const qtd = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n===1 ? um : varios}`;
// subtítulo do cartão: o que há dentro (gerência: supervisões; supervisão e "Neutraliza": rotas; rota: clientes da base)
const infoCat = (nivel, rotas, gc) => nivel==='gc' ? qtd(svsVisiveis(gc).length, 'supervisão', 'supervisões')
  : nivel==='sv' ? qtd(rotas.filter(r=>!ehVirtual(r)).length, 'rota', 'rotas')
  : qtd((nodo(gc, rotas[0]) || {}).baseTotal || 0, 'cliente', 'clientes');
// nome do cartão de total: "BAND · Diretoria", a gerência ("GC.G2 · Goiânia 02"), o grupo ("GC.IT + GC.MO"), a supervisão
// ("SV.G2.1 · Nome") ou a "Neutraliza" do filtro
const nomeTotalCat = ctx => ctx.nivel==='gc' ? 'BAND · Diretoria'
  : ctx.nivel==='sv' && ehGrupo(ctx.gc) ? membrosGc(ctx.gc).map(g=>'GC.'+g).join(' + ') : ctx.nome;

// op.semTend (Abrir por canal/cliente/Key Account e ficha da busca): Meta = Meta NEG dos clientes e sem tendência (não existe
// a Meta NEG restante por cliente): o cartão do fechamento, sem a barra da Tendência, com "Meta NEG"
function cartaoCat(nome, x, info, tot, op){
  const {u, b, st} = x, fech = !!P.FECHAMENTO, semT = !!(op && op.semTend), sb = fech || semT, r = b.real / b.meta;
  const d = semT ? r - 1 : desvioVol(b), rotM = semT ? 'Meta NEG' : 'Meta';
  const larg = v => `${Math.max(0, Math.min(100, v * 100)).toFixed(2)}%`;
  const dica = `<div class="t">${esc(nome)} · ${esc(u.cod)}</div>${rotM} <b>${fmt0(b.meta)}</b><br>`+
    `${fech ? 'Realizado' : 'Real até ontem'} <b>${fmt0(b.real)}</b> (${b.pctReal}%)<br>`+
    (fech ? '' : semT ? 'Tendência — (depende de dado novo)<br>' : `Tendência <b>${fmt0(b.tendencia)}</b> (${b.pctTendencia}%)<br>`)+
    `Desvio <b class="${d >= 0 ? 'g' : 'v'}">${fmtDesvio(d, 2)}</b>`;
  return `<div class="cuCard ${ST_CAT[st]}${tot ? ' cuTot' : ''}${sb ? ' cuFech' : ''}" tabindex="0" data-u="${esc(u.cod)}"`+
    ` data-st="${st}" data-meta="${b.meta}" data-real="${b.real}" data-tend="${sb ? '' : b.tendencia}" data-pct="${b.pctReal}"`+
    ` data-pct-tend="${sb ? '' : b.pctTendencia}" data-dica="${esc(dica)}">`+
    `<div class="cuCab"><b class="cuNome">${esc(tot ? nomeTotalCat(x.ctx) : u.nome)}</b> <span class="cuSub">${esc(info)}</span></div> `+
    `<div class="cuPct"><b>${b.pctReal}%</b> <small>real</small></div> `+
    `<div class="cuVals"><span><small>${rotM}</small> <b>${fmt0(b.meta)}</b></span> <span><small>Real</small> <b>${fmt0(b.real)}</b></span></div> `+
    `<div class="cuBar cuB1"><span class="cuRot">Real</span> <span class="cuTr"><i style="width:${larg(r)}"></i></span> `+
    `<span class="cuVal">${st==='bat' ? `+${Math.round((r - 1) * 100)}% s/ meta` : `faltam ${fmt0(b.meta - b.real)}`}</span></div>`+
    (sb ? '' : ` <div class="cuBar cuB2"><span class="cuRot">Tendência</span> <span class="cuTr"><i style="width:${larg(b.tendencia / b.meta)}"></i></span> `+
      `<span class="cuVal">${b.pctTendencia}%</span></div>`) + '</div>';
}

/* Tabela da gaveta (Etapa 6 do pacote v3; classes .ct*, dentro do .cuGav): # | unidade | Meta | Real | Real + Online | % Real |
   Online | Faltam | Tendência (sem a Tendência no fechamento, com "Online hoje"). Real + Online (decisão da Karen, 10/11/2026) =
   o mesmo ro do data-ro, do selo e do Faltam (roCt); sem online (fechamento, sem ONLINE), o Real; não ordena. Os números são os de sempre (agrega(), statusCat); Online = o
   volume online de hoje (unidade: onlineVol, o do card; canal/cliente/Key Account: Σ ONLINE.volumeCliente dos clientes). Linha
   de total no topo, fixa ao reordenar; "Neutraliza" sempre no fim. Faixa de 4 px e % Real na cor do status (ST_CAT); selo
   "✓ Meta batida" com Real + Online >= Meta (fechamento: Real >= Meta, linhaBatida). Faltam = Meta − (Real + Online), como a
   Diferença dos cards (Etapa 3; pedido da Karen, 30/10/2026); sem online (fechamento, sem ONLINE), Meta − Real. Ordem: padrão
   % Real decrescente; os títulos % Real, Online, Faltam e Tendência reordenam (2º clique inverte). */
const CT_ORD = {pct:'% da meta', onl:'online', falt:'faltam', tend:'tendência'};
let CT = null;       // {k, tit, sub (sem a ordem), nivel:[singular, plural, cabeçalho], linhas, tot, fech, dim, col, dir}
// uma linha da tabela a partir do bloco do indicador (b: meta, real, pctReal, tendencia, pctTendencia, metaDia)
function linhaCt(cod, nome, info, b, onl, op){
  const semT = op.fech || op.dim;
  return {cod, nome, info, meta:b.meta, real:b.real, pct:b.pctReal, tend:semT ? null : b.tendencia, pctTend:semT ? null : b.pctTendencia,
    md:op.dim || op.fech ? null : b.metaDia, onl:ONLINE ? onl : null, st:statusCat(b), neutra:cod===SV_NEUTRA};
}
// Real + Online da linha (a conta do selo e do Faltam); null no fechamento e sem online: fica o Real
const roCt = x => CT.fech || x.onl==null ? null : x.real + x.onl;
const valCt = (x, col) => col==='pct' ? x.real / x.meta : col==='onl' ? x.onl : col==='falt' ? x.meta - (roCt(x) ?? x.real)
  : x.tend==null ? null : x.tend / x.meta;
// ordem: pelo valor da coluna (sem valor no fim), empate na ordem padrão; "Neutraliza" por último
function ordenaCt(ls, col, dir){
  const base = [...ls].sort((p, q)=>q.real / q.meta - p.real / p.meta);
  const ord = base.map((x, i)=>({x, i, v:valCt(x, col)})).sort((p, q)=>(p.v==null) - (q.v==null) ||
    (p.v==null ? 0 : (p.v - q.v) * (dir < 0 ? -1 : 1)) || p.i - q.i).map(o=>o.x);
  return [...ord.filter(x=>!x.neutra), ...ord.filter(x=>x.neutra)];
}
function linhaCtHtml(x, n, tot){
  const fech = CT.fech, ro = roCt(x), bat = linhaBatida(x, ro), base = ro ?? x.real, ok = base >= x.meta;
  const semDia = x.md!=null && semDiaUtil();   // dia não útil: sem cor e "sem meta do dia" no tooltip
  const corO = x.md==null || x.onl==null || semDia ? '' : metaBatida(x.md) || x.onl >= x.md ? ' ok' : ' no';
  const rotM = CT.dim ? 'Meta NEG' : 'Meta', t = x.nome + (x.info ? ` · ${x.info}` : '');
  const dica = `<div class="t">${esc(rotuloInd(CT.k))} · ${esc(x.cod)}</div>${rotM} <b>${fmt0(x.meta)}</b><br>`+
    `${fech ? 'Realizado' : 'Real até ontem'} <b>${fmt0(x.real)}</b> (${x.pct}%)<br>`+
    `Real + Online <b>${fmt0(base)}</b><br>`+
    `${fech ? 'Online hoje' : 'Online'} <b>${x.onl==null ? '—' : fmt0(x.onl)}</b>${x.md==null ? '' : semDia ? ` · ${rotuloSemMetaDia(true)}` : ` · meta do dia ${metaBatida(x.md) ? 'batida' : fmt0(x.md)}`}<br>`+
    (fech ? '' : x.tend==null ? 'Tendência —' : `Tendência <b>${fmt0(x.tend)}</b> (${x.pctTend}%)`);
  return `<tr class="ctLin ${ST_CAT[x.st]}${tot ? ' ctTot' : ''}${bat ? ' ctBat' : ''}" tabindex="0" data-u="${esc(x.cod)}" data-st="${x.st}"`+
    ` data-meta="${x.meta}" data-real="${x.real}" data-onl="${x.onl==null ? '' : x.onl}" data-tend="${x.tend==null ? '' : x.tend}"`+
    ` data-pct="${x.pct}" data-pct-tend="${x.pctTend==null ? '' : x.pctTend}" data-ro="${ro==null ? '' : ro}" data-bat="${bat}" title="${esc(t)}" data-dica="${esc(dica)}">`+
    `<td class="ctN">${tot ? '' : n}</td>`+
    `<th scope="row" class="ctU"><span class="ctCod">${esc(tot ? x.rot || x.cod : x.cod)}</span>`+
    `${bat ? ' <span class="cSelo ctSelo">✓<span class="ctSeloT"> Meta batida</span></span>' : ''}`+
    `${x.info ? ` <span class="ctInfo">${esc(x.info)}</span>` : ''}</th>`+
    `<td class="ctMeta">${fmt0(x.meta)}</td><td class="ctReal">${fmt0(x.real)}</td><td class="ctRo">${fmt0(base)}</td><td class="ctPct">${x.pct}%</td>`+
    `<td class="ctOnl${corO}">${x.onl==null ? '—' : fmt0(x.onl)}</td>`+
    `<td class="ctFalt ${ok ? 'ok' : 'no'}">${ok ? `+${fmt0(base - x.meta)}` : fmt0(x.meta - base)}</td>`+
    (fech ? '' : `<td class="ctTend">${x.pctTend==null ? '—' : `${x.pctTend}%`}</td>`) + '</tr>';
}
// cabeçalho, linhas e subtítulo na ordem escolhida (abrir e cada clique num título)
function pintaTabCat(){
  const c = CT, cols = [['ctN', '#'], ['ctU', c.nivel[2]], ['ctMeta', c.dim ? 'Meta NEG' : 'Meta'], ['ctReal', 'Real'],
    ['ctRo', 'Real + Online'], ['ctPct', '% Real', 'pct'], ['ctOnl', c.fech ? 'Online hoje' : 'Online', 'onl'], ['ctFalt', 'Faltam', 'falt'],
    ...(c.fech ? [] : [['ctTend', 'Tendência', 'tend']])];
  const head = cols.map(([cl, t, o])=>{
    if(!o) return `<th scope="col" class="${cl}">${esc(t)}</th>`;
    const on = c.col===o;
    return `<th scope="col" class="${cl}"${on ? ` aria-sort="${c.dir < 0 ? 'descending' : 'ascending'}"` : ''}>`+
      `<button type="button" class="ctOrd${on ? ' on' : ''}" data-col="${o}">${esc(t)}<span class="ctSeta" aria-hidden="true">${on ? (c.dir < 0 ? '↓' : '↑') : ''}</span></button></th>`;
  }).join('');
  const ls = ordenaCt(c.linhas, c.col, c.dir);
  const g = $('dCorpo').querySelector('.cuGav');
  g.querySelector('thead').innerHTML = `<tr>${head}</tr>`;
  g.querySelector('tbody').innerHTML = (c.tot ? linhaCtHtml(c.tot, '', true) : '') + ls.map((x, i)=>linhaCtHtml(x, i + 1, false)).join('');
  $('dSub').textContent = `${c.sub} · ordenado por ${CT_ORD[c.col]}`;
  g.querySelectorAll('.ctOrd').forEach(b=>b.onclick = ()=>{
    const o = b.dataset.col;
    c.dir = c.col===o ? -c.dir : -1;
    c.col = o;
    pintaTabCat();
    const nb = g.querySelector(`.ctOrd[data-col="${o}"]`);
    if(nb) nb.focus({preventScroll:true});
  });
  g.querySelectorAll('.ctLin').forEach(ativaDica);
}
// abre a gaveta com a tabela (CT montado): legenda das cores e a dica de reordenar no rodapé
function abreTabCat(vazio, nota){
  const leg = CT.dim ? [['bat', 'meta batida (Real ≥ Meta NEG)'], ['abx', 'abaixo da Meta NEG']]
    : CT.fech ? [['bat', 'meta batida (Real ≥ Meta)'], ['abx', 'abaixo da meta']]
    : [['bat', 'meta batida (Real ≥ Meta)'], ['tend', 'na tendência (tendência ≥ 100% da meta)'], ['abx', 'abaixo da tendência']];
  abre(CT.tit, '', `<div class="cuGav" data-k="${esc(CT.k)}"${CT.dim ? ` data-ab="${CT.dim}"` : ''}>`+
    `<table class="ctTab${CT.fech ? ' ctFech' : ''}"><thead></thead><tbody></tbody></table>`+
    (CT.linhas.length ? '' : `<div class="vazio">${esc(vazio)}</div>`)+
    `<div class="cuLeg">${leg.map(([s, t])=>`<span><i class="cuLg ${ST_CAT[s]}"></i>${t}</span>`).join('')}</div>`+
    `<p class="ctRod">Clique em % Real, Online${CT.fech ? ' ou Faltam' : ', Faltam ou Tendência'} para reordenar.</p>`+
    (nota ? `<p class="cuNota">${esc(nota)}</p>` : '') + '</div>');
  pintaTabCat();
}

function abreCategoria(k){
  const ctx = ctxInicial(), rotas = rotasAtuais(), b = agrega(rotas).ind[k];
  if(!comMeta(b)) return;                    // sem meta no escopo: o medidor mostra "sem meta neste escopo" e não abre
  if(modoAbrir()!=='nivel') return abreCategoriaDim(modoAbrir(), k);
  const fech = !!P.FECHAMENTO, niv = NIVEL_EXEC[ctx.nivel] || NIVEL_EXEC.rota, nome = rotuloInd(k), op = {fech};
  const linhas = unidadesExec(ctx).filter(u=>comMeta(u.a.ind[k]))
    .map(u=>linhaCt(u.cod, u.nome, infoCat(ctx.nivel, u.rotas, u.filho.gc), u.a.ind[k], onlineVol(u.rotas, k), op));
  // o total é a unidade do nível de cima: a gerência (ou o grupo) tem supervisões; a supervisão (ou a "Neutraliza"), rotas
  const totInfo = ctx.nivel==='gc' ? qtd(gcsComDados().length, 'gerência', 'gerências') : infoCat(ctx.nivel==='sv' ? 'gc' : 'sv', ctx.rotas, ctx.gc);
  const tc = totalExec(ctx, rotas, null).cod;
  const tot = {...linhaCt(tc, nomeTotalCat(ctx), totInfo, b, onlineVol(rotas, k), op), neutra:false,
    rot:ctx.nivel==='sv' && ehGrupo(ctx.gc) ? nomeTotalCat(ctx) : tc};
  CT = {k, tit:`${nome} por ${niv[0]}`, nivel:[niv[0], niv[1], niv[0][0].toUpperCase() + niv[0].slice(1)], linhas, tot, fech, dim:'',
    col:'pct', dir:-1, sub:`${fech ? 'Realizado ÷ Meta · cor pelo realizado' : 'Real até ontem ÷ Meta · cor pela tendência do SAC'} · `+
      qtd(linhas.length, niv[0], niv[1])};
  abreTabCat(`Nenhuma ${niv[0]} com meta nesta categoria.`, '');
}
// no toque, rolar a lista da gaveta fecha a caixa de comentário (como rolar a página); mouse e teclado ficam como estão
$('dCorpo').addEventListener('scroll', () => { if(_dicaEl && toque() && $('dCorpo').contains(_dicaEl)) escondeDica(); }, {passive:true});

/* Mapa por unidade (07/12/2026; decisão da Karen: substitui os blocos "Tendência x Meta", "Sem compra" e "Coberturas" por
   unidade): uma linha por unidade do 1º nível (unidadesExec), com o total do escopo na 1ª linha e a "Neutraliza" por último
   (a ordem da cascata). NENHUM NÚMERO NOVO, cada célula é um número que já estava na tela:
   - Sem compra = sem compra no mês ÷ base (agrega().tot, o do KPI e do antigo "Sem compra por unidade"), 1 casa, sem cor (não
     há régua do que é bom);
   - Refri · Cervejas · Still · Água · Novos Neg. = desvioVol (Tendência ÷ Meta − 1; no fechamento Real ÷ Meta − 1), o do antigo
     "Tendência x Meta", 1 casa com o sinal no texto, verde a partir de 0 e vermelho abaixo pelo valor exato; sem meta = "—";
   - Coberturas = itens do ICS GC + Novos Negócios no ritmo (ritmoGrupo: onPace; no fechamento o ritmo é 100%, então Real ≥
     Meta), a regra do KPI "Coberturas no ritmo"; verde com metade ou mais (a regra dos cards "Ritmo de coberturas").
   Clicar numa categoria escolhe a categoria em análise e abre a gaveta "Categoria por unidade" (a do medidor); clicar em Sem
   compra abre a gaveta Sem compra da unidade (no total, a do escopo). Só no modo nível do "Abrir por". */
const MAPA_CAT = {'VOL REFRIGERANTES':'Refri', 'VOL CERVEJAS':'Cervejas', 'VOL STILL':'Still', 'VOL AGUA MINERAL':'Água',
                  'VOL DEST+ART+CND':'Novos Neg.'};
// coberturas no ritmo da unidade: ICS GC + Novos Negócios (o mesmo x / n do KPI)
const cobRitmo = ind => { const i = ritmoGrupo(ind, 'ICS_GC'), n = ritmoGrupo(ind, 'NOVOS_NEG');
  return {x:i.x + n.x, n:i.n + n.n, i, nn:n}; };
function pintaMapa(us, tot, niv){
  const fech = !!P.FECHAMENTO, cats = GROUPS.VOLUME, nv = v => (v || 0).toLocaleString('pt-BR');
  $('exTDiv').textContent = `Mapa por ${niv[0]}`;
  $('exSDiv').textContent = `Sem compra = % da base sem compra no mês · categorias = ${fech ? 'Real ÷ Meta − 1 (realizado)' : 'Tendência ÷ Meta − 1'}`+
    ` · Coberturas = itens do ICS GC e de Novos Negócios ${fech ? 'com Real ≥ Meta' : 'no ritmo'}`;
  $('exMapaLeg').innerHTML = `<span><i class="lg mpPos"></i>+ ${fech ? 'realizado' : 'tendência'} acima da meta · coberturas: metade ou mais</span>`+
    `<span><i class="lg mpNeg"></i>− abaixo da meta · coberturas: menos da metade</span><span>“—” sem meta</span>`+
    `<span>Clique numa categoria para abrir por ${niv[0]}; em Sem compra, a lista da unidade</span>`;
  const btn = (dica, txt, cls) => `<button type="button" class="mpB${cls ? ' ' + cls : ''}" data-dica="${esc(dica)}">${txt}</button>`;
  const linha = u => {
    const t = u.a.tot, temSem = t.baseTotal > 0 && t.semCompra!=null, p = temSem ? t.semCompra / t.baseTotal * 100 : null;
    const abreSem = temSem && (u.tot || rotasListas().some(r=>u.rotas.includes(r)));
    const dSem = `<div class="t">${esc(u.cod)}</div><b class="v">${nv(t.semCompra)}</b> sem compra de <b>${nv(t.baseTotal)}</b> clientes na base`+
      `<br>Compraram no mês: <b>${nv(t.compraram)}</b>`;
    const sem = !temSem ? '<td class="mpSem nd" data-c="sem">—</td>'
      : `<td class="mpSem" data-c="sem" data-base="${t.baseTotal}" data-sem="${t.semCompra}">`+
        (abreSem ? btn(dSem, `${pctBR(p, 1)}%`, 'mpIr') : `<span class="mpV" tabindex="0" data-dica="${esc(dSem)}">${pctBR(p, 1)}%</span>`)+'</td>';
    const cat = c => {
      const b = u.a.ind[c];
      if(!comMeta(b)) return `<td class="mpCat nd" data-c="${esc(c)}">—</td>`;
      const d = desvioVol(b), pos = d >= 0, nome = rotuloInd(c);
      const dica = `<div class="t">${esc(nome)} · ${esc(u.cod)}</div>Meta <b>${fmt0(b.meta)}</b><br>`+
        `Real <b>${fmt0(b.real)}</b> (${b.pctReal}%)<br>${fech ? '' : `Tendência <b>${fmt0(b.tendencia)}</b><br>`}`+
        `Desvio <b class="${pos ? 'g' : 'v'}">${fmtDesvio(d, 2)}</b>`;
      return `<td class="mpCat ${pos ? 'pos' : 'neg'}" data-c="${esc(c)}" data-desvio="${d}" data-meta="${b.meta}" data-real="${b.real}"`+
        ` data-tend="${fech ? '' : b.tendencia}">${btn(dica, fmtDesvio(d, 1), 'mpIr')}</td>`;
    };
    const cr = cobRitmo(u.a.ind);
    const dCob = `<div class="t">Coberturas · ${esc(u.cod)}</div>ICS GC: <b>${cr.i.x} / ${cr.i.n}</b> ${fech ? 'com Real ≥ Meta' : 'no ritmo'}`+
      `<br>Novos Negócios: <b>${cr.nn.x} / ${cr.nn.n}</b>`;
    const cob = !cr.n ? '<td class="mpCob nd" data-c="cob">—</td>'
      : `<td class="mpCob ${cr.x * 2 >= cr.n ? 'pos' : 'neg'}" data-c="cob" data-x="${cr.x}" data-n="${cr.n}">`+
        `<span class="mpV" tabindex="0" data-dica="${esc(dCob)}">${cr.x} / ${cr.n}</span></td>`;
    return `<tr${u.tot ? ' class="tot"' : ''} data-u="${esc(u.cod)}"><th class="un" scope="row" title="${esc(u.nome)}">${esc(u.cod)}</th>`+
      sem + cats.map(cat).join('') + cob + '</tr>';
  };
  const th = (txt, tit) => `<th scope="col"${tit ? ` title="${esc(tit)}"` : ''}>${esc(txt)}</th>`;
  $('exMapaTab').innerHTML = `<thead><tr><th class="un" scope="col">${niv[0][0].toUpperCase() + niv[0].slice(1)}</th>`+
    th('Sem compra', '% da base sem compra no mês') + cats.map(c=>th(MAPA_CAT[c] || rotuloInd(c), rotuloInd(c))).join('')+
    th('Coberturas', `ICS GC + Novos Negócios ${fech ? 'com Real ≥ Meta' : 'no ritmo'}`) + `</tr></thead><tbody>${[tot, ...us].map(linha).join('')}</tbody>`;
  const todas = [tot, ...us];
  $('exMapaTab').querySelectorAll('tbody tr').forEach((tr, i)=>{
    const u = todas[i];
    tr.querySelectorAll('td.mpCat .mpIr').forEach(el=>{ el.onclick = ()=>{ const k = el.parentNode.dataset.c; escolheCat(k, 'exMapaTab'); abreCategoria(k); }; });
    const s = tr.querySelector('td.mpSem .mpIr');
    if(s) s.onclick = ()=>{
      abreSemCompra(u.tot ? null : u.rotas, u.cod);
      const t = $('dCorpo').querySelector('.dchip[data-d="Todos"]');
      if(t) t.click();
    };
  });
}

// chips da categoria em análise (celular): só no bloco por dimensão ("Abrir por" canal, cliente ou KA); o Mapa não os usa
function pintaChipsCat(k){
  $('exChips').innerHTML = GROUPS.VOLUME.map(c=>`<button type="button" class="fchip${c===k ? ' on' : ''}" data-k="${esc(c)}"`+
    ` aria-pressed="${c===k}">${esc(rotuloInd(c))}</button>`).join('');
  $('exChips').querySelectorAll('.fchip').forEach(el=>el.onclick = ()=>escolheCat(el.dataset.k, 'exChips'));
}

/* Agenda de hoje das rotas, como as listas de clientes (sem virtuais/EV* e sem ocultas) e só com as rotas com dado de
   compra no mês: agendados = VISITAS_DIA.geral; sem compra hoje = |SEM_COMPRA_HOJE| (agendados sem compra no mês);
   pediram online hoje = os do SEM_COMPRA_HOJE no QUALQUER do online; restam = sem compra hoje - pediram;
   já compraram = agendados - sem compra hoje. */
function agendaDe(rotas){
  const o = {ag:0, sem:0, ped:0};
  rotas.forEach(r=>{
    const sch = SEM_COMPRA_HOJE[r];
    if(sch==null || ehVirtual(r) || ehOculta(rotaSv(sel.gc, r))) return;
    const on = new Set(onlineIds(r));
    o.ag += VISITAS_DIA.geral[r] || 0;
    o.sem += sch.length;
    o.ped += sch.filter(pv=>on.has(pv)).length;
  });
  o.restam = o.sem - o.ped;
  o.ja = o.ag - o.sem;
  return o;
}
/* Agenda de hoje por unidade, no desenho do Mapa (KO, 07/12/2026; R-EXE): uma tabela com o total na 1ª linha e as unidades
   do Mapa (unidadesExec, pelo código; "Neutraliza" por último); unidade sem nenhuma rota com agenda (ag 0) fica fora.
   Colunas: Visitas (ag) | Já comprou (ag − sem) | Pediu hoje (ped) | Restam (sem − ped) | Atendidos | barra. As quatro
   contagens são as do agendaDe (nenhuma conta nova); a única conta nova é o % Atendidos = (Já comprou + Pediu hoje) ÷
   Visitas, inteiro (Math.round), "—" com Visitas 0; cor pelo inteiro mostrado: verde ≥ 70, âmbar 50–69, vermelho < 50
   (decisão da KO), sempre com o número. Barra 100% empilhada: já comprou | pediu hoje | restam, com role="img" e os três
   números no aria-label. Marca do expediente: traço em (hora do ONLINE.updatedAt − 07:30) ÷ 10 h, limitado a 0–100%; sem
   online e em dia não útil, sem a marca (nunca o relógio do navegador). Ordem: a do Mapa; o título "Restam" alterna
   Restam decrescente / ordem do Mapa (o total sempre em cima, a "Neutraliza" sempre por último). Cliques: o número de
   Restam abre a gaveta Sem compra (chip "Hoje") com as rotas da unidade; o nome da gerência (Diretoria) ou da supervisão
   (Gerência) também — o Mapa não abre o nível de baixo, então a gaveta é a Sem compra. */
const AG_INI = 7*60 + 30, AG_DUR = 10*60;             // expediente de vendas: 07h30–17h30
let agOrdExec = '';                                     // '' = a ordem do Mapa | 'restam' = Restam decrescente
const horaAgenda = () => ONLINE && ONLINE.updatedAt ? String(ONLINE.updatedAt).slice(11, 16) : '';
// posição da marca (0..1) pela hora do online; null sem online, sem hora ou em dia não útil
function marcaAgenda(){
  const h = horaAgenda();
  if(!/^\d\d:\d\d$/.test(h) || semDiaUtil()) return null;
  const m = Number(h.slice(0, 2))*60 + Number(h.slice(3, 5));
  return Math.min(1, Math.max(0, (m - AG_INI) / AG_DUR));
}
const corAtend = p => p==null ? 'nd' : p >= 70 ? 'ok' : p >= 50 ? 'amb' : 'no';
function pintaAgenda(us, tot, niv, ctx){
  $('exTAg').textContent = `Agenda de hoje por ${niv[0]}`;
  const h = horaAgenda();
  $('exAgSelo').textContent = h ? `online até ${h}` : 'sem online';
  $('exAgSelo').classList.toggle('nd', !h);
  const n = v => v.toLocaleString('pt-BR');
  const ls = [tot, ...us].map(u=>({u, ...agendaDe(u.rotas)})).filter(x=>x.ag > 0);
  const box = $('exAgenda');
  if(!ls.length || !ls[0].u.tot){ box.innerHTML = '<div class="exVazio">Nenhuma visita agendada hoje neste escopo.</div>'; return; }
  const [t0, ...un] = ls;
  const neu = un.filter(x=>x.u.cod===SV_NEUTRA), out = un.filter(x=>x.u.cod!==SV_NEUTRA);
  if(agOrdExec==='restam') out.sort((p, q)=>q.restam - p.restam);      // sort estável: empate fica na ordem do Mapa
  const linhas = [t0, ...out, ...neu], mk = marcaAgenda();
  // nome clicável: as gerências na Diretoria e as supervisões (e a Neutraliza) na Gerência
  const nomeIr = ctx.nivel==='gc' || ctx.nivel==='sv';
  const linha = x => {
    const at = x.ag ? Math.round((x.ja + x.ped) / x.ag * 100) : null, c = corAtend(at);
    const w = v => `${(v / x.ag * 100).toFixed(2)}%`;
    const rot = `${x.u.cod}: ${n(x.ja)} já comprou no mês, ${n(x.ped)} pediu online hoje, ${n(x.restam)} restam, de ${n(x.ag)} visitas`;
    const dica = `<div class="t">${esc(x.u.cod)}</div><b>${n(x.ag)}</b> visitas hoje<br>Já comprou no mês: <b>${n(x.ja)}</b>`+
      `<br>Pediu online hoje: <b class="g">${n(x.ped)}</b><br>Restam: <b class="v">${n(x.restam)}</b>`+
      `<br>Atendidos: <b>${at==null ? '—' : at + '%'}</b>`;
    const nome = nomeIr && !x.u.tot
      ? `<button type="button" class="agB agNome" title="${esc(`Sem compra hoje · ${x.u.nome}`)}">${esc(x.u.cod)}</button>` : esc(x.u.cod);
    return `<tr${x.u.tot ? ' class="tot"' : ''} data-u="${esc(x.u.cod)}" data-ag="${x.ag}" data-ja="${x.ja}" data-sem="${x.sem}"`+
      ` data-ped="${x.ped}" data-restam="${x.restam}" data-at="${at==null ? '' : at}">`+
      `<th class="un" scope="row" title="${esc(x.u.nome)}">${nome}</th>`+
      `<td class="agN" data-c="ag">${n(x.ag)}</td><td class="agN" data-c="ja">${n(x.ja)}</td>`+
      `<td class="agN" data-c="ped">${n(x.ped)}</td>`+
      `<td class="agN agR" data-c="restam"><button type="button" class="agB agIr" title="${esc(`Sem compra hoje · ${x.u.cod}`)}">${n(x.restam)}</button></td>`+
      `<td class="agAt" data-c="at"><span class="agEt ${c}">${at==null ? '—' : at + '%'}</span></td>`+
      `<td class="agBar" data-c="barra"><span class="agTr" role="img" tabindex="0" aria-label="${esc(rot)}" data-dica="${esc(dica)}">`+
      `<i class="ja" style="width:${w(x.ja)}"></i><i class="ped" style="width:${w(x.ped)}"></i><i class="rs" style="width:${w(x.restam)}"></i>`+
      (mk==null ? '' : `<b class="agMk" style="left:${(mk * 100).toFixed(2)}%" aria-hidden="true"></b>`)+`</span></td></tr>`;
  };
  const so = agOrdExec==='restam';
  const th = (txt, tit) => `<th scope="col"${tit ? ` title="${esc(tit)}"` : ''}>${esc(txt)}</th>`;
  box.innerHTML = `<div class="legenda agLeg"><span><i class="lg agJa"></i>já comprou no mês</span>`+
    `<span><i class="lg agPed"></i>pediu online hoje</span><span><i class="lg agRs"></i>restam (sem compra e sem pedido)</span>`+
    `<span><i class="lg agAtOk"></i>atendidos ≥ 70%</span><span><i class="lg agAtAmb"></i>50–69%</span><span><i class="lg agAtNo"></i>&lt; 50%</span>`+
    (mk==null ? '' : `<span><i class="lg agMkLg"></i>quanto do dia de vendas já passou (07h30–17h30)</span>`)+`</div>`+
    `<div class="rolaX"><table class="tAg" id="exAgTab"><thead><tr><th class="un" scope="col">${esc(niv[0][0].toUpperCase() + niv[0].slice(1))}</th>`+
    th('Visitas', 'Clientes com visita hoje') + th('Já comprou', 'Já comprou no mês') + th('Pediu hoje', 'Sem compra no mês e pediu online hoje')+
    `<th scope="col" aria-sort="${so ? 'descending' : 'none'}"><button type="button" class="agOrd${so ? ' on' : ''}"`+
    ` title="${so ? 'Voltar à ordem do Mapa' : 'Ordenar por Restam (maior primeiro)'}">Restam${so ? ' ↓' : ''}</button></th>`+
    th('Atendidos', '(Já comprou + Pediu hoje) ÷ Visitas') + `<th scope="col" class="agBar"><span class="sr-only">Distribuição</span></th>`+
    `</tr></thead><tbody>${linhas.map(linha).join('')}</tbody></table></div>`;
  box.querySelector('.agOrd').onclick = () => {
    if(_dicaEl && box.contains(_dicaEl)) escondeDica();
    agOrdExec = agOrdExec==='restam' ? '' : 'restam';
    pintaAgenda(us, tot, niv, ctx);
    $('exAgenda').querySelector('.agOrd').focus();
    $('exAgenda').querySelectorAll('[data-dica]').forEach(ativaDica);
  };
  box.querySelectorAll('tbody tr').forEach((tr, i)=>{
    const u = linhas[i].u, vai = () => abreSemCompra(u.tot ? null : u.rotas, u.cod);
    tr.querySelectorAll('.agB').forEach(b=>{ b.onclick = vai; });
  });
}
// "Abrir a agenda de hoje →" (caixa CLIENTES das Prioridades): rola até o bloco e põe o foco no título
function irAgenda(){
  const h = $('exTAg');
  $('exAg').scrollIntoView({block:'start'});
  h.focus({preventScroll:true});
}

/* Coberturas por unidade (07/12/2026; decisão da Karen: no lugar da tabela de antes): abas ICS GC · Novos Neg. · Todos a
   Bordo, linhas = itens, colunas = o total do escopo + cada unidade do 1º nível (a "Neutraliza" por último). Célula = o % real
   do mês que a tabela de antes mostrava: ICS GC e Novos Negócios pelo agrega().ind[k].pct (o % dos cards); Todos a Bordo pelo
   agrega() das rotas com o item (rotasInc, a regra da aba). "—" sem meta. Linhas do pior para o melhor pelo % do total ("—" no
   fim). Cor pelo ritmo do dia (a régua da R-BO-13): verde no ritmo (onPace), âmbar até AMBAR_COB p.p. abaixo do PACE_ONTEM_PCT,
   vermelho abaixo disso, com "▼" no texto; no fechamento (ritmo 100%) só verde (≥ 100%) e vermelho. x/n de cada aba = o número
   do card do topo da aba: "Ritmo de coberturas" no ICS GC e em Novos Negócios (ritmoGrupo) e "x / n itens na meta" no Todos a
   Bordo (itensEm100). As três abas vão no HTML (um tbody por grupo; as outras com hidden): trocar de aba não redesenha. */
const AMBAR_COB = 10;
let cobAbaExec = 'ICS_GC';
const corCob = b => !b || b.unavailable || b.pct==null ? 'nd' : b.onPace ? 'ok'
  : !P.FECHAMENTO && b.pct >= P.PACE_ONTEM_PCT - AMBAR_COB ? 'amb' : 'no';
function pintaCoberturasExec(us, tot, niv){
  const inc = incentivoAtivo() ? itensInc() : [], pace = P.PACE_ONTEM_PCT, fech = !!P.FECHAMENTO, cols = [tot, ...us];
  $('exTCob').textContent = `Coberturas por ${niv[0]}`;
  $('exSCob').textContent = (fech ? '% real do mês fechado: verde com 100% ou mais, vermelho (▼) abaixo'
    : `% real do mês · cor pelo ritmo do dia (${pace}%): verde no ritmo, âmbar até ${AMBAR_COB} p.p. abaixo, vermelho (▼) mais abaixo`)+
    ` · “—” sem meta · do pior para o melhor em ${tot.cod}` + (inc.length ? ' · Todos a Bordo só nas rotas com o item.' : '.');
  // o bloco de cada item numa unidade: ICS GC e Novos Negócios pelo agrega() da unidade; Todos a Bordo só nas rotas com o item
  const bDe = (g, k, u) => { if(g!=='INCENTIVO') return u.a.ind[k];
    const rs = rotasInc(k, u.rotas); return rs.length ? agrega(rs).ind[k] : null; };
  const grupos = [{g:'ICS_GC', rot:'ICS GC', ks:P.COV_GRUPO.ICS_GC}, {g:'NOVOS_NEG', rot:'Novos Neg.', ks:P.COV_GRUPO.NOVOS_NEG}];
  if(inc.length) grupos.push({g:'INCENTIVO', rot:'Todos a Bordo', ks:inc});
  grupos.forEach(G=>{
    if(G.g==='INCENTIVO'){ const s = itensEm100(inc.map(k=>[k, rotasInc(k, tot.rotas)])); G.x = s.nOk; G.n = s.n; }
    else { const r = ritmoGrupo(tot.a.ind, G.g); G.x = r.x; G.n = r.n; }
  });
  if(!grupos.some(G=>G.g===cobAbaExec)) cobAbaExec = 'ICS_GC';
  const cel = (g, k, u) => {
    const b = bDe(g, k, u), c = corCob(b) + (u.tot ? ' tot' : ''), at = `data-g="${g}" data-k="${esc(k)}" data-u="${esc(u.cod)}"`;
    if(c.startsWith('nd')) return `<td class="${c}" ${at}>—</td>`;
    return `<td class="${c}" ${at} data-pct="${b.pct}" title="${esc(`${rotuloInd(k)} · ${u.cod}: Meta ${fmtN(b.meta)} · Real ${fmtN(b.real)}`)}">`+
      `${c.startsWith('no') ? '▼ ' : ''}${b.pct}%</td>`;
  };
  const corpo = G => {
    const pt = k => { const b = bDe(G.g, k, tot); return b && !b.unavailable && b.pct!=null ? b.pct : Infinity; };
    const ks = G.ks.map((k, i)=>({k, i, p:pt(k)})).sort((p, q)=>p.p - q.p || p.i - q.i).map(x=>x.k);
    return `<tbody data-g="${G.g}"${G.g===cobAbaExec ? '' : ' hidden'}>`+ks.map(k=>
      `<tr data-k="${esc(k)}"><th class="it" scope="row" title="${esc(rotuloInd(k))}">${esc(CURTO_COB[k] || (P.LABELS_CURTO || {})[k] || rotuloInd(k))}</th>`+
      cols.map(u=>cel(G.g, k, u)).join('') + '</tr>').join('') + '</tbody>';
  };
  $('exCobAbas').innerHTML = grupos.map(G=>`<button type="button" class="fchip${G.g===cobAbaExec ? ' on' : ''}" data-g="${G.g}"`+
    ` aria-pressed="${G.g===cobAbaExec}" data-x="${G.x}" data-n="${G.n}">${esc(G.rot)} · <b>${G.n ? `${G.x}/${G.n}` : '—'}</b></button>`).join('');
  $('exCob').innerHTML = `<thead><tr><th class="it" scope="col">Item</th>`+
    cols.map(u=>`<th scope="col" data-u="${esc(u.cod)}"${u.tot ? ' class="tot"' : ''} title="${esc(u.nome)}">${esc(u.cod)}</th>`).join('')+
    `</tr></thead>${grupos.map(corpo).join('')}`;
  $('exCob').style.setProperty('--cb-n', cols.length);      // largura mínima da tabela pelo nº de colunas (CSS)
  $('exCobAbas').querySelectorAll('.fchip').forEach(el=>{ el.onclick = ()=>{
    cobAbaExec = el.dataset.g;
    $('exCobAbas').querySelectorAll('.fchip').forEach(x=>{ const on = x===el; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    $('exCob').querySelectorAll('tbody').forEach(tb=>{ tb.hidden = tb.dataset.g!==cobAbaExec; });
  }; });
}

/* ---------- Executiva no escopo de uma rota (PN-60, 16/11/2026; tela "Rota" mais leve desde 08/12/2026) ----------
   Com uma rota no filtro (ctxInicial().nivel === 'cli'; perfil Rota ou o filtro de outro perfil) a aba é a tela de quem
   roda a rota. Desde 08/12/2026 (KO, mockup "Tela da Rota"): o cabeçalho da rota (rota · consultor, "SV · GC · mês", a
   busca, o dia da semana e o ritmo esperado de hoje) e uma faixa estreita (visitas hoje, categorias na tendência e
   coberturas no ritmo) no lugar dos 4 KPIs e dos quadros "Foco do fechamento" e "Meta do dia (SAP)", que ficam
   escondidos; os medidores compactos (pintaMedidores com `compacto`); e, entre os medidores e a Evolução, a caixa .exr
   com Clientes de hoje, O que falta hoje, Sem compra no mês por dia de visita, Coberturas: Oportunidades e Venda Zero.
   Os blocos por unidade (Mapa, Agenda e Coberturas por unidade) continuam na página, escondidos.
   NENHUM NÚMERO NOVO: cada valor sai de agrega() (o mesmo dos cards), de onlineVol (a caixa Online do card), do
   payload (CLIENTES_HOJE, SEM_COMPRA_HOJE, SEM_COMPRA_MES, VENDAZERO_CLIENTES, CLIENT_ROSTER, COBERTOS, VOLUME_CLIENTE,
   COMODATO_CLIENTE, CADERNO_ITENS, CADERNO_CLIENTES) e do online (QUALQUER e o item, volumeCliente); não há conta nova
   de Meta, Real, tendência ou meta do dia aqui. Fora do escopo de rota as duas caixas (#rlTopo e #exRota) são removidas
   e o que foi escondido volta: o #exec continua byte a byte o de antes. */
let _exrBox = null, _rlTopo = null;
// estado da tela da rota: vale enquanto a rota for a mesma (trocar de rota, entrar de novo ou recarregar volta ao padrão)
const RL = {rota:'', hojeFechado:false, dia:'', cob:'', vz:''};
// a caixa dos blocos da rota, logo depois dos medidores (antes do bloco do Mapa, que fica escondido)
function caixaRotaExec(){
  if(_exrBox && _exrBox.isConnected) return _exrBox;
  _exrBox = document.createElement('div');
  _exrBox.className = 'exr';
  _exrBox.id = 'exRota';
  $('exec').insertBefore(_exrBox, blocoExec('exDivs'));
  return _exrBox;
}
// a caixa do cabeçalho e da faixa da rota, no alto do #exec (antes dos KPIs, que ficam escondidos)
function topoRotaExec(){
  if(_rlTopo && _rlTopo.isConnected) return _rlTopo;
  _rlTopo = document.createElement('div');
  _rlTopo.className = 'rlTopo';
  _rlTopo.id = 'rlTopo';
  $('exec').insertBefore(_rlTopo, $('exec').firstElementChild);
  return _rlTopo;
}
function tiraRotaExec(){
  if(_exrBox && _exrBox.isConnected) _exrBox.remove();
  if(_rlTopo && _rlTopo.isConnected) _rlTopo.remove();
  _exrBox = null; _rlTopo = null;
}
// dia da semana de hoje como nos DIAS ('Seg'...'Sab'); domingo (ou sem a chave) = ''
const DIAS_RL = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab'];
const diaHojeRl = () => { const d = semAcento(String(P.DIA_SEMANA || '')).trim().slice(0, 3);
  const i = DIAS_RL.findIndex(x => semAcento(x)===d); return i < 0 ? '' : DIAS_RL[i]; };
// 1º dia de visita do cliente (posição em DIAS_RL; sem agenda = no fim) e a linha "PV · segmento"
const diaIdxRl = c => { const i = DIAS_RL.indexOf(String(DIAS[c[3]] || '').split(' - ')[0].trim()); return i < 0 ? DIAS_RL.length : i; };
const idCliRl = c => `PV ${c[0]}${SEGS[c[2]] ? ' · ' + SEGS[c[2]] : ''}`;
// o cliente da rota pelo PV (roster; quem saiu da base e ainda está na agenda, pelo CLIENTES_HOJE)
const cliRl = (r, pv) => (CLIENT_ROSTER[r] || []).find(c => c[0]===pv) || (CLIENTES_HOJE[r] || []).find(c => c[0]===pv) || null;
// linha de cliente clicável (abre a ficha); extra = a etiqueta (texto, nunca só cor)
const linhaCliRl = (c, extra) => `<button type="button" class="rlCli" data-rl-pv="${esc(c[0])}">`+
  `<span class="rlCliT"><span class="rlNm">${esc(c[1])}</span><span class="rlId">${esc(idCliRl(c))}</span></span>${extra || ''}</button>`;

function pintaRotaExec(ctx, rotas, a, visitas){
  const r = ctx.rotas[0], fech = !!P.FECHAMENTO;
  if(RL.rota!==r) Object.assign(RL, {rota:r, hojeFechado:false, dia:'', cob:'', vz:''});
  _rlCob = cobRota(r, a.ind);
  pintaTopoRota(r, a, visitas);
  // no fechamento do mês não há "hoje": Clientes de hoje, O que falta hoje e Venda Zero (indisponível) não aparecem
  const box = caixaRotaExec();
  box.innerHTML = (fech ? '' : exrClientesHoje(r)) + (fech ? '' : exrFaltaHoje(rotas, a.ind))
    + exrSemCompraDia(r) + exrCobertura(r) + exrVendaZero(rotas, r, a.ind);
  ligaRotaExec(box, r, rotas, a.ind);
}

/* Cabeçalho da rota (uma linha): "Rota 211 · <primeiro nome do consultor>", embaixo "SV · GC · mês"; a lupa (a busca da
   Executiva, a mesma do cabeçalho fixo), o dia da semana e o ritmo esperado de hoje (o "ritmo hoje" do #ritmo:
   DIA_HOJE ÷ TOTAL_DIAS_UTEIS; no fechamento e em dia não útil, o mesmo número que o #ritmo mostra), com "dia útil X de Y"
   no title. Faixa: visitas hoje (o KPI Visitas hoje), categorias na tendência e coberturas no ritmo (os KPIs da Executiva:
   ritmoGrupo, verde com x × 2 >= n). Tocar em "visitas hoje" abre a gaveta Base (a do KPI de sempre). */
function pintaTopoRota(r, a, visitas){
  const no = nodo(sel.gc, r) || {}, ix = ROTA_IDX[r] || [sel.gc, sel.sv];
  const nome = String(no.consultor || '').trim(), pn = !nome || /SEM\s+VENDEDOR/i.test(nome) ? 'Sem vendedor' : titulo(nome.split(/\s+/)[0]);
  const sv = ehNeutraliza(r) ? SV_NEUTRA : ix[1];
  const pace = Math.round(P.DIA_HOJE / P.TOTAL_DIAS_UTEIS * 100);
  const v = ritmoGrupo(a.ind, 'VOLUME'), ics = ritmoGrupo(a.ind, 'ICS_GC'), nn = ritmoGrupo(a.ind, 'NOVOS_NEG');
  const cx = ics.x + nn.x, cn = ics.n + nn.n, okc = cx*2 >= cn;
  const cor = (n, ok) => n ? (ok ? 'ok' : 'no') : 'nd';
  const lupa = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="M13 13l4.5 4.5"/></svg>';
  topoRotaExec().innerHTML =
    `<div class="rlCab" data-rota="${esc(r)}"><div class="rlId0"><h3 class="rlTit" id="rlTit">Rota ${esc(r)} · ${esc(pn)}</h3>`+
    `<span class="rlSub">${esc([sv, 'GC.' + ix[0], P.MES_LABEL].filter(Boolean).join(' · '))}</span></div>`+
    `<button type="button" class="rlLupa" id="rlLupa" aria-label="Buscar cliente" title="Buscar cliente">${lupa}</button>`+
    `<span class="rlDia" title="${esc(P.DIA_SEMANA || '')}">${esc(diaHojeRl() || String(P.DIA_SEMANA || '').slice(0, 3))}</span>`+
    `<div class="rlRitmo" id="rlRitmo" data-pace="${pace}" title="Dia útil ${P.DIA_HOJE} de ${P.TOTAL_DIAS_UTEIS}">`+
    `<b>${pace}%</b><small>ritmo hoje</small></div></div>`+
    `<div class="rlFaixa" id="rlFaixa">`+
    `<button type="button" class="rlF" id="rlFVis" data-n="${visitas}"><b>${visitas.toLocaleString('pt-BR')}</b> visitas hoje</button>`+
    `<span class="rlF ${cor(v.n, v.ok)}" id="rlFCat" data-x="${v.x}" data-n="${v.n}"><b>${v.x}/${v.n}</b> categorias na tendência</span>`+
    `<span class="rlF ${cor(cn, okc)}" id="rlFCob" data-x="${cx}" data-n="${cn}"><b>${cx}/${cn}</b> coberturas no ritmo</span></div>`;
  _rlTopo.querySelector('#rlFVis').onclick = abreBase;
  /* a linha do título da aba (título, lupa, etiqueta do dia) e o "Abrir por" ficam escondidos na rota (.rlSemCab, em
     cabExec): a lupa daqui abre e fecha só o campo da busca da Executiva (#abaTopo.buscaAberta) */
  const rl = _rlTopo.querySelector('#rlLupa'), ab0 = $('abaTopo').classList.contains('buscaAberta');
  rl.setAttribute('aria-controls', 'exCampo'); rl.setAttribute('aria-expanded', String(ab0));
  rl.onclick = () => {
    const at = $('abaTopo'), q = $('exQ'), ab = !at.classList.contains('buscaAberta');
    at.classList.toggle('buscaAberta', ab);
    rl.setAttribute('aria-expanded', String(ab));
    medeBarra();
    if(ab && q){ q.focus({preventScroll:true}); at.scrollIntoView({block:'nearest'}); }
    else if(!ab){ const sg = $('exSug'); if(sg) sg.classList.remove('on'); }
  };
}

// cliques e teclado dos blocos da rota (uma vez por desenho: o HTML é trocado inteiro a cada render)
function ligaRotaExec(box, r, rotas, ind){
  box.querySelectorAll('[data-rl-pv]').forEach(b => { b.onclick = () => abreFichaRota(r, Number(b.dataset.rlPv)); });
  const rec = box.querySelector('#rlHojeRec');
  if(rec) rec.onclick = () => { RL.hojeFechado = !RL.hojeFechado;
    rec.setAttribute('aria-expanded', String(!RL.hojeFechado)); $('rlHojeCorpo').hidden = RL.hojeFechado; };
  box.querySelectorAll('.rlBar').forEach(b => { b.onclick = () => { RL.dia = b.dataset.d; trocaRl(box, 'exrSc', exrSemCompraDia(r)); }; });
  box.querySelectorAll('.rlCob').forEach(b => { b.onclick = () => { RL.cob = b.dataset.k; trocaRl(box, 'exrCob', exrCobertura(r)); }; });
  box.querySelectorAll('.rlVzD').forEach(b => { b.onclick = () => { RL.vz = b.dataset.d; trocaRl(box, 'exrVzB', exrVendaZero(rotas, r, ind)); }; });
}
// redesenha só um bloco (a escolha de um dia, item ou chip) e devolve o foco ao botão escolhido
function trocaRl(box, id, html){
  const sec = box.querySelector(`#${id}`).closest('.bloco'), ativo = document.activeElement;
  const sel0 = ativo && ativo.dataset ? (ativo.dataset.d || ativo.dataset.k || '') : '';
  const t = document.createElement('div'); t.innerHTML = html;
  sec.replaceWith(t.firstElementChild);
  ligaRotaExec(box, RL.rota, rotasAtuais(), agrega(rotasAtuais()).ind);
  const novo = box.querySelector(`#${id}`).closest('.bloco').querySelector(`[aria-pressed="true"]`);
  if(novo && sel0) novo.focus({preventScroll:true});
}

/* "Clientes de hoje": os clientes com visita agendada hoje (CLIENTES_HOJE), em quatro grupos, pelo critério da Agenda
   (agendaDe): sem compra no mês = estar no SEM_COMPRA_HOJE da rota; pedido online hoje = estar no QUALQUER do online.
   Ordem: Sem compra (sem compra no mês, sem pedido) → Pediu online (sem compra no mês, com pedido) → Comprou + online
   hoje (já comprou e pediu hoje) → Já comprou; dentro do grupo, nome. Sem compra + Pediu online = SEM_COMPRA_HOJE (só
   os da agenda). Rota sem dado de compra no mês (SEM_COMPRA_HOJE null): a lista sem grupos. Chega aberto; a seta recolhe. */
const GR_HOJE = [['sc', 'Sem compra'], ['ped', 'Pediu online'], ['jaon', 'Comprou + online hoje'], ['ja', 'Já comprou']];
function exrClientesHoje(r){
  const l = listaClientes([r]), sch = SEM_COMPRA_HOJE[r], sem = sch==null ? null : new Set(sch);
  const on = new Set(onlineIds(r));
  const gr = c => sem.has(c[0]) ? (on.has(c[0]) ? 'ped' : 'sc') : (on.has(c[0]) ? 'jaon' : 'ja');
  let corpo, leg = '';
  const n = {sc:0, ped:0, jaon:0, ja:0};
  if(sem==null){
    corpo = `<p class="rlNota">Sem dado de compra no mês nesta rota.</p>` + l.map(([, c]) => linhaCliRl(c)).join('');
  } else {
    l.forEach(([, c]) => n[gr(c)]++);
    leg = GR_HOJE.map(([g, t]) => `<span class="rlLg ${g}" data-g="${g}"><i aria-hidden="true"></i>${esc(t)} <b>${n[g]}</b></span>`).join('');
    corpo = GR_HOJE.filter(([g]) => n[g]).map(([g, t]) => `<div class="rlGr" data-g="${g}" data-n="${n[g]}">`+
      `<h4 class="rlGrT">${esc(t)} · ${n[g]}</h4>`+
      l.filter(([, c]) => gr(c)===g).map(([, c]) => linhaCliRl(c, `<span class="rlEt ${g}">${esc(t)}</span>`)).join('') + '</div>').join('');
  }
  const ab = !RL.hojeFechado;
  return `<section class="bloco rlHoje" aria-labelledby="exrTHoje"><div class="bCab rlCabB">`+
    `<h3 id="exrTHoje"><button type="button" class="rlRec" id="rlHojeRec" aria-expanded="${ab}" aria-controls="rlHojeCorpo">`+
    `<svg class="rlSeta" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>`+
    `<span class="rlRecT">Clientes de hoje</span><span class="rlTot" id="exrSHoje">${qtd(l.length, 'cliente', 'clientes')}</span>`+
    `</button></h3></div>`+
    `<div id="rlHojeCorpo"${ab ? '' : ' hidden'}>${leg ? `<div class="rlLeg legenda">${leg}</div>` : ''}`+
    `<div class="rlLista" id="exrHoje" data-n="${l.length}" data-resta="${sem==null ? '' : n.sc}">`+
    (l.length ? corpo : '<div class="vazio">Nenhuma visita agendada.</div>') + '</div></div></section>';
}

/* "O que falta hoje": Categoria | Meta do dia | Online | Falta, os 5 macros. Meta do dia = b.metaDia (o mesmo número do
   rodapé do medidor), online = onlineVol (a caixa Online do card), falta = meta do dia − online, nunca abaixo de 0. Mapa de
   calor na Falta: intensidade = falta ÷ meta do dia (0 a 1); meta do dia <= 0 = "Meta batida!" em verde (metaBatida,
   R-UI-11); em dia não útil, "sem meta do dia". Selo "online até hh:mm" (a hora do online.json). */
function exrFaltaHoje(rotas, ind){
  const sdu = semDiaUtil(), h = horaAgenda();
  const linhas = GROUPS.VOLUME.map(c => {
    const b = ind[c], nome = esc(rotuloInd(c));
    if(!b || b.unavailable)
      return `<tr data-k="${esc(c)}" data-md=""><th scope="row">${nome}</th><td class="exrNd">—</td><td class="exrNd">—</td><td class="exrNd">—</td></tr>`;
    const md = b.metaDia, onl = onlineVol(rotas, c), bat = md!=null && !sdu && metaBatida(md);
    const falta = md==null || sdu || bat ? null : Math.max(0, md - onl);
    const mdTxt = md==null ? '—' : sdu ? esc(rotuloSemMetaDia(true)) : fmt0(md);
    const fTxt = falta==null ? (bat ? META_BATIDA : sdu ? rotuloSemMetaDia(true) : '—') : falta > 0 ? fmt0(falta) : '0';
    const int = falta==null || !(md > 0) ? 0 : Math.min(1, falta / md);
    const fCls = bat || falta===0 ? 'rlQ ok' : falta==null ? 'exrNd' : 'rlQ';
    return `<tr data-k="${esc(c)}" data-md="${md==null ? '' : md}" data-onl="${onl}" data-falta="${falta==null ? '' : falta}"`+
      ` data-bat="${bat}" data-int="${int}"><th scope="row">${nome}</th><td${md==null || sdu ? ' class="exrNd"' : ''}>${mdTxt}</td>`+
      `<td>${fmt0(onl)}</td><td class="${fCls}"${fCls==='rlQ' ? ` style="--rl-i:${int.toFixed(3)}"` : ''}>${esc(fTxt)}</td></tr>`;
  }).join('');
  return `<section class="bloco" aria-labelledby="exrTFalta"><div class="bCab"><h3 id="exrTFalta">O que falta hoje</h3>`+
    `<span class="agSelo${h ? '' : ' nd'}" id="rlFaltaSelo">${h ? `online até ${h}` : 'sem online'}</span></div>`+
    `<div class="rolaX"><table class="exrTab rlFalta" id="exrFalta"><thead><tr><th scope="col">Categoria</th>`+
    `<th scope="col">Meta do dia</th><th scope="col">Online</th><th scope="col">Falta</th></tr></thead>`+
    `<tbody>${linhas}</tbody></table></div></section>`;
}

/* "Sem compra no mês por dia de visita": os clientes do roster da rota sem compra no mês (SEM_COMPRA_MES) por dia de
   visita (DIAS do cliente, a regra do noDia: quem tem mais de um dia conta em cada um), Seg a Sex (Sab só com cliente ou
   no sábado); o dia de hoje em vermelho. Tocar numa barra abre a lista logo abaixo (em nome); começa no dia de hoje. Sem
   SEM_COMPRA_MES (ou a rota sem o dado): o card não aparece. */
function exrSemCompraDia(r){
  const scm = (P.SEM_COMPRA_MES || {})[r];
  if(!P.SEM_COMPRA_MES || scm==null) return '';
  const ids = new Set(scm), hj = diaHojeRl();
  const ros = (CLIENT_ROSTER[r] || []).filter(c => ids.has(c[0]));
  const dias = DIAS_RL.filter(d => d!=='Sab' || hj==='Sab' || ros.some(c => noDia(c, 'Sab')));
  const cnt = Object.fromEntries(dias.map(d => [d, ros.filter(c => noDia(c, d)).length]));
  const mx = Math.max(1, ...dias.map(d => cnt[d]));
  if(!dias.includes(RL.dia)) RL.dia = dias.includes(hj) ? hj : (dias.find(d => cnt[d]) || dias[0]);
  const lista = porNome(ros.filter(c => noDia(c, RL.dia)).map(c => [r, c]));
  const barras = dias.map(d => `<button type="button" class="rlBar${d===hj ? ' hoje' : ''}${d===RL.dia ? ' on' : ''}" data-d="${d}"`+
    ` data-n="${cnt[d]}" aria-pressed="${d===RL.dia}" aria-label="${esc(`${d}${d===hj ? ' (hoje)' : ''}: ${qtd(cnt[d], 'cliente', 'clientes')} sem compra no mês`)}">`+
    `<span class="rlBn">${cnt[d]}</span><span class="rlBt"><i style="height:${(cnt[d] / mx * 100).toFixed(1)}%"></i></span>`+
    `<span class="rlBd">${d}</span></button>`).join('');
  return `<section class="bloco" aria-labelledby="exrTSc"><div class="bCab"><h3 id="exrTSc">Sem compra no mês por dia de visita</h3>`+
    `<span class="s">${esc(qtd(ros.length, 'cliente da base', 'clientes da base'))} sem compra no mês · toque num dia para ver a lista</span></div>`+
    `<div class="rlBarras" id="exrSc" role="group" aria-label="Dia de visita">${barras}</div>`+
    `<div class="rlLista rlSub0" id="rlScLista" data-d="${RL.dia}" data-n="${lista.length}"><h4 class="rlGrT">${esc(RL.dia)} · ${lista.length}</h4>`+
    (lista.length ? lista.map(([, c]) => linhaCliRl(c)).join('') : '<div class="vazio">Ninguém sem compra neste dia.</div>') + '</div></section>';
}

/* "Coberturas: Oportunidades" (KO, 08/12/2026): todos os itens de cobertura do ICS GC e dos incentivos (Novos Negócios,
   Todos a Bordo e Prêmia Band), cada item UMA vez com todos os selos (ARTD KO = ICS + NN; CERVEJAS e CERVEJAS 600ML
   RETORNAVEL = ICS + TaB; R-INC-01), na ordem dos GROUPS e depois os itens só da Prêmia Band.
   - ICS GC, Novos Negócios, Todos a Bordo: o bloco do indicador da rota (agrega(), o do card); indisponível = fora (no
     Todos a Bordo, temItemInc); meta 0 aparece com Meta 0 e o Real. Lista = CLIENT_ROSTER − COBERTOS[rota][item] (KS TT
     só nos 4 segmentos), como a listaCobertura.
   - Prêmia Band: os itens de COBERTURA do programa PREMIA BAND para o cargo CONSULTOR (planilha do caderno do vendedor,
     CAD_PLANILHA_CV, mais as linhas de cargo TODOS do CAD_PLANILHA) no segmento da rota (escoposRota; null = o da SV,
     senão o da GC: a regra do caderno do vendedor). Item do painel (fonte 'ind', ex.: KS TT) vira selo no cartão dele;
     item da CADERNO_ITENS (fonte 'itc') = Meta e Real do bloco `c` da rota, pelo NOME em IND_COB (null = fora). A compra
     por cliente desses itens só existe para a agenda de hoje (CADERNO_CLIENTES, os bits do POSITIVAR do caderno do
     vendedor): a lista é só dos clientes de hoje que ainda não compraram; sem a chave, "sem lista hoje".
   Lista em ordem do 1º dia de visita (Seg → Sab; sem agenda no fim) e depois do nome; "online" = pediu o item hoje
   (o online do item, onde ele existe). Resumo: Meta · Real · faltam para a meta (Meta − Real, nunca abaixo de 0). */
const ROT_PB = {'SPRITE INDIVIDUAL':'Sprite Individual', 'FINI':'Fini', 'ARTD 3 SKUS':'Artd 3 Skus', 'SKYY':'Skyy', 'B2B':'B2B'};
const SELO_COB = {ics:'ICS GC', nn:'Novos Neg.', tab:'Todos a Bordo', pb:'Prêmia Band'};
const NOTA_PB = 'Lista só dos clientes de hoje (a compra por cliente dos itens da Prêmia Band ainda não vem para a carteira inteira).';
let _rlCob = [];
// itens de cobertura da Prêmia Band para o consultor da rota: [{fonte, chave}] (sem a planilha: nenhum)
function itensPremiaRota(r){
  if(typeof CAD_PLANILHA_CV==='undefined' || !CAD_PLANILHA_CV || !Array.isArray(CAD_PLANILHA_CV.itens)) return [];
  const ix = ROTA_IDX[r] || [], e = (CAD_PLANILHA_CV.escoposRota || {})[r];
  const seg = (e && e.segmento) || (typeof cadSegmento==='function' ? cadSegmento(ix[0], ix[1]) : null);
  const todos = typeof CAD_PLANILHA!=='undefined' && CAD_PLANILHA && Array.isArray(CAD_PLANILHA.itens) ? CAD_PLANILHA.itens.filter(l => l.cargo==='TODOS') : [];
  const out = [];
  for(const l of [...CAD_PLANILHA_CV.itens.filter(l => l.cargo==='CONSULTOR'), ...todos]){
    if(l.programa!=='PREMIA BAND' || l.tipo!=='COBERTURA' || (l.segmento!==seg && l.segmento!=='TODOS')) continue;
    if(!out.some(x => x.fonte===l.fonte && x.chave===l.chave)) out.push({fonte:l.fonte, chave:l.chave});
  }
  return out;
}
function cobRota(r, ind){
  const ros = CLIENT_ROSTER[r] || [], its = [];
  const ordenaRl = l => l.sort((x, y) => diaIdxRl(x) - diaIdxRl(y) || x[1].localeCompare(y[1]));
  const doPainel = (k, s) => {
    const ja = its.find(x => x.fonte==='ind' && x.k===k);
    if(ja){ if(!ja.selos.includes(s)) ja.selos.push(s); return; }
    const b = ind[k];
    if(!b || b.unavailable || (s==='tab' && !temItemInc(k, r))) return;
    const cob = new Set((COBERTOS[r] || {})[k] || []);
    const falta = ordenaRl(ros.filter(c => !(k==='KS TT' && !ehKstt(c)) && !(P.FONTES.venda && cob.has(c[0]))));
    its.push({fonte:'ind', k, rot:rotuloInd(k), selos:[s], meta:b.meta, real:b.real, pct:b.meta > 0 ? b.pct : null, lista:falta,
              on:new Set(onlineIds(r, k)), nota:''});
  };
  for(const k of P.COV_GRUPO.ICS_GC || []) doPainel(k, 'ics');
  for(const k of P.COV_GRUPO.NOVOS_NEG || []) doPainel(k, 'nn');
  if(incentivoAtivo()) for(const k of itensInc()) doPainel(k, 'tab');
  const CI = P.CADERNO_ITENS, CC = P.CADERNO_CLIENTES;
  for(const {fonte, chave} of itensPremiaRota(r)){
    if(fonte==='ind'){ const ja = its.find(x => x.fonte==='ind' && x.k===chave);
      if(ja){ if(!ja.selos.includes('pb')) ja.selos.push('pb'); } else doPainel(chave, 'pb'); continue; }
    if(fonte!=='itc' || !CI || !Array.isArray(CI.IND_COB)) continue;
    const i = CI.IND_COB.indexOf(chave), par = i < 0 ? null : (((CI.ROTAS || {})[r] || {}).c || [])[i];
    if(!par) continue;                       // a rota não tem o item: fora (nunca "0")
    const doDia = CC && CC.ROTAS ? CC.ROTAS[r] : null, bit = CC && Array.isArray(CC.IND_COB) ? CC.IND_COB.indexOf(chave) : -1;
    let lista = null;
    if(doDia && bit >= 0){
      const comprou = bits => Math.floor((Number(bits) || 0) / Math.pow(2, bit)) % 2===1;
      lista = ordenaRl(Object.keys(doDia).filter(pv => !comprou((doDia[pv] || [])[1])).map(pv => cliRl(r, Number(pv))).filter(Boolean));
    }
    its.push({fonte:'itc', k:chave, rot:ROT_PB[chave] || chave, selos:['pb'], meta:par[0], real:par[1],
              pct:par[0] > 0 ? Math.round(par[1] / par[0] * 100) : null, lista, on:new Set(onlineIds(r, chave)),
              nota:lista ? NOTA_PB : 'Sem lista hoje (a compra por cliente dos itens da Prêmia Band só vem para a agenda do dia).'});
  }
  return its;
}
function exrCobertura(r){
  const its = _rlCob;
  if(!its.some(x => x.k===RL.cob)) RL.cob = its.length ? its[0].k : '';
  const x = its.find(y => y.k===RL.cob);
  const chips = its.map(y => `<button type="button" class="rlCob${y.k===RL.cob ? ' on' : ''}" data-k="${esc(y.k)}" data-fonte="${y.fonte}"`+
    ` data-n="${y.lista ? y.lista.length : ''}" data-meta="${y.meta}" data-real="${y.real}" aria-pressed="${y.k===RL.cob}">`+
    `<span class="rlCobN">${esc(y.rot)} <b>${y.pct==null ? '—' : y.pct + '%'}</b> · ${y.lista ? fmt0(y.lista.length) : '—'}</span>`+
    `<span class="rlSelos">${y.selos.map(s => `<span class="rlSelo ${s}">${SELO_COB[s]}</span>`).join('')}</span></button>`).join('');
  let det = '';
  if(x){
    const faltam = Math.max(0, x.meta - x.real);
    det = `<div class="rlCobDet" id="rlCobDet" data-k="${esc(x.k)}" data-n="${x.lista ? x.lista.length : ''}">`+
      `<p class="rlRes">Meta <b>${fmt0(x.meta)}</b> · Real <b>${fmt0(x.real)}</b> · `+
      (faltam > 0 ? `faltam <b class="no">${fmt0(faltam)}</b> para a meta` : `<b class="ok">${x.meta > 0 ? META_BATIDA : 'sem meta'}</b>`)+'</p>'+
      (x.nota ? `<p class="rlNota">${esc(x.nota)}</p>` : '')+
      (x.lista ? `<div class="rlLista">${x.lista.length ? x.lista.map(c => linhaCliRl(c,
          `<span class="rlDiaC">${esc(DIAS[c[3]] || 'sem agenda')}</span>${x.on.has(c[0]) ? '<span class="rlEt ped">online</span>' : ''}`)).join('')
        : '<div class="vazio">Todos os clientes já compraram este item.</div>'}</div>` : '')+'</div>';
  }
  return `<section class="bloco" aria-labelledby="exrTCob"><div class="bCab"><h3 id="exrTCob">Coberturas: Oportunidades</h3>`+
    `<span class="s">Quem ainda não comprou cada item no mês: ICS GC, Novos Negócios, Todos a Bordo e Prêmia Band.</span></div>`+
    `<div id="exrCob" class="rlCobs" role="group" aria-label="Item de cobertura">${chips || '<div class="exVazio">Nenhum item de cobertura nesta rota.</div>'}</div>`+
    det + '</section>';
}

/* "Venda Zero": o resumo — reverter N (o gap do indicador VENDAZERO, o mesmo "reverter" do Painel de Ritmo, R-VZ-11), na
   agenda de hoje (oportunidades do dia do card) e revertidos hoje (o do card) — e os equipamentos do VENDAZERO_CLIENTES
   por dia de visita (chips, começa no dia de hoje; o cliente com mais de um dia aparece em cada um): nome, nº e tipo de
   equipamento, meta do comodato, volume e a etiqueta "revertido". Sem medidor, sem percentual, sem tendência (R-VZ-01).
   Fora no fechamento do mês (indisponível, R-MES-08) e nas rotas Neutraliza (sem Venda Zero, como o card). */
function exrVendaZero(rotas, r, ind){
  const b = ind.VENDAZERO;
  if(P.FECHAMENTO || !b || b.unavailable || rotas.every(ehNeutraliza)) return '';
  const gap = b.gap, eqs = VENDAZERO_CLIENTES[r] || [], hj = diaHojeRl();
  const noDiaVz = (e, d) => String(e.dia || '').split(' - ').map(s => s.trim()).includes(d);
  const dias = DIAS_RL.filter(d => d!=='Sab' || hj==='Sab' || eqs.some(e => noDiaVz(e, 'Sab')));
  const cnt = Object.fromEntries(dias.map(d => [d, eqs.filter(e => noDiaVz(e, d)).length]));
  if(!dias.includes(RL.vz)) RL.vz = dias.includes(hj) ? hj : (dias.find(d => cnt[d]) || dias[0]);
  const l = eqs.filter(e => noDiaVz(e, RL.vz)).sort((x, y) => String(x.nome).localeCompare(String(y.nome)));
  const um = v => (Number(v) || 0).toLocaleString('pt-BR', {maximumFractionDigits:1});
  const linhas = l.map(e => `<div class="item rlVzI${e.revertido ? ' rev' : ''}"><div><div class="nm">${esc(e.nome)}</div>`+
    `<div class="sb">${e.vdz} ${e.vdz > 1 ? 'equipamentos' : 'equipamento'} · ${esc(e.tipo)} · meta ${um(e.metaComodato)} · volume ${um(e.volume)}</div></div>`+
    `<div class="bd">${e.revertido ? '<span class="rlEt jaon">revertido</span>' : '<span class="rlEt sc">a reverter</span>'}</div></div>`).join('');
  const chips = dias.map(d => `<button type="button" class="dchip rlVzD${d===RL.vz ? ' on' : ''}${d===hj ? ' hoje' : ''}" data-d="${d}"`+
    ` data-n="${cnt[d]}" aria-pressed="${d===RL.vz}">${d} · ${cnt[d]}</button>`).join('');
  return `<section class="bloco" aria-labelledby="exrTVz"><div class="bCab"><h3 id="exrTVz">Venda Zero</h3>`+
    `<span class="s">Geladeiras Total Ko em giro zero. O número é o mesmo “reverter” do Painel de Ritmo.</span></div>`+
    `<div class="rlVzRes"><div class="exrVz" id="exrVz" data-gap="${gap}"><span class="exrSeta ${gap > 0 ? 'no' : 'ok'}" aria-hidden="true">${gap > 0 ? '▼' : '▲'}</span>`+
    `<b class="exrN" data-fit="" data-fit-min="16">${fmt0(gap)}</b><span class="exrRot">reverter</span></div>`+
    `<span class="rlVzK" id="rlVzAg" data-n="${b.oportunidadeHoje || 0}"><b>${fmt0(b.oportunidadeHoje || 0)}</b> na agenda de hoje</span>`+
    `<span class="rlVzK" id="rlVzRev" data-n="${b.revertidoHoje || 0}"><b>${fmt0(b.revertidoHoje || 0)}</b> revertidos hoje</span></div>`+
    `<div class="chips rlVzChips" id="exrVzB" role="group" aria-label="Dia de visita">${chips}</div>`+
    `<div class="exrLista" id="exrVzLista" data-d="${RL.vz}" data-n="${l.length}">`+
    (linhas || '<div class="vazio">Nenhum equipamento neste dia.</div>') + '</div></section>';
}

/* Ficha do cliente da rota (tocar num cliente; a gaveta de sempre: de baixo para cima no celular, no meio no PC). Volume
   do mês por categoria = Meta NEG e Real do VOLUME_CLIENTE (o bloco do cliente) e o online de hoje dele (volumeCliente);
   coberturas = os MESMOS itens do bloco "Coberturas: Oportunidades" (✓ comprou no mês, "online" = pediu hoje, "falta";
   KS TT só nos 4 segmentos; Prêmia Band pelos bits da CADERNO_CLIENTES, só para quem está na agenda de hoje); Desempenho
   GDM quando houver (COMODATO_CLIENTE + o online, gdmCliente). */
function abreFichaRota(r, pv){
  const c = cliRl(r, pv);
  if(!c) return;
  const fech = !!P.FECHAMENTO, um = v => fmt0(v);
  const vol = GROUPS.VOLUME.map((k, i) => {
    const b = blocoNeg(r, pv, i), onl = fech ? null : volCliOnline(r, pv, k);
    return `<tr data-k="${esc(k)}" data-meta="${b ? b[0] : ''}" data-real="${b ? b[1] : ''}" data-onl="${onl==null ? '' : onl}">`+
      `<th scope="row">${esc(rotuloInd(k))}</th><td>${b && b[0] > 0 ? um(b[0]) : '—'}</td><td>${b ? um(b[1]) : '—'}</td>`+
      `<td>${onl==null ? '—' : um(onl)}</td></tr>`;
  }).join('');
  const CC = P.CADERNO_CLIENTES, doDia = CC && CC.ROTAS ? (CC.ROTAS[r] || {})[String(pv)] : null;
  const cob = (_rlCob || []).map(x => {
    let st, txt;
    if(x.fonte==='itc'){
      const bit = CC && Array.isArray(CC.IND_COB) ? CC.IND_COB.indexOf(x.k) : -1;
      if(!doDia || bit < 0){ st = 'nd'; txt = 'sem dado hoje'; }
      else if(Math.floor((Number(doDia[1]) || 0) / Math.pow(2, bit)) % 2===1){ st = 'ok'; txt = '✓ comprou'; }
      else { st = 'no'; txt = 'falta'; }
    } else if(x.k==='KS TT' && !ehKstt(c)){ st = 'nd'; txt = 'não elegível'; }
    else if(!P.FONTES.venda){ st = 'nd'; txt = 'sem venda'; }
    else if((((COBERTOS[r] || {})[x.k]) || []).includes(pv)){ st = 'ok'; txt = '✓ comprou'; }
    else if(x.on.has(pv)){ st = 'on'; txt = 'online'; }
    else { st = 'no'; txt = 'falta'; }
    return `<li class="rlFc ${st}" data-k="${esc(x.k)}" data-st="${st}"><span>${esc(x.rot)}</span><b>${txt}</b></li>`;
  }).join('');
  const g = gdmCliente(r, pv);
  const gdm = g ? `<h4 class="fxSec">Desempenho GDM</h4><p class="rlGdm ${corGdm(g)}" data-meta="${g.meta}" data-real="${g.real}">`+
    `<b>${g.meta ? Math.round(g.real / g.meta * 100) : 0}%</b> · ${g.real.toLocaleString('pt-BR', {maximumFractionDigits:1})} de `+
    `${g.meta.toLocaleString('pt-BR', {maximumFractionDigits:1})} · ${geladeiras(g.n)}</p>` : '';
  abre(c[1], [`PV ${c[0]}`, segDe(c), `rota ${r}`, `visita ${DIAS[c[3]] || '—'}`].join(' · '),
    `<div class="rlFicha" data-pv="${esc(pv)}"><h4 class="fxSec">Volume do mês</h4>`+
    `<div class="rolaX"><table class="exrTab"><thead><tr><th scope="col">Categoria</th><th scope="col">Meta NEG</th>`+
    `<th scope="col">Real</th><th scope="col">${fech ? 'Online' : 'Online hoje'}</th></tr></thead><tbody>${vol}</tbody></table></div>`+
    `<h4 class="fxSec">Coberturas</h4><ul class="rlFcs">${cob || '<li class="rlFc nd">Nenhum item de cobertura nesta rota.</li>'}</ul>${gdm}</div>`);
}

/* Evolução contra o mês anterior (só Volume; decisões da Karen de 21/10/2026): barras pareadas, uma linha por categoria
   (ordem fixa de GROUPS.VOLUME) no total do escopo (o mesmo total dos outros blocos: BAND, total do grupo, da supervisão).
   Mês de referência = Real / Meta de agrega() (o % real do medidor, sem arredondar); mês anterior = Real até o corte / Meta
   do mês anterior inteiro = soma dos pares de MES_ANTERIOR.ROTAS das rotas (NUCLEO.mesAnterior; item null = rota fora).
   Duas trilhas de 0 a 100% da meta, as duas hachuradas: em cima, em --ruim, o mês de referência; embaixo, cinza, o anterior; acima de 100% a
   barra enche e o número mostra o valor. Δ p.p. = % atual - % anterior (1 casa; seta e cor pelo sinal exato, 0 e sem dado
   em cinza); Δ Real = Real atual / Real anterior - 1 (só na caixa de comentário). Sem meta anterior (ou sem meta no mês de
   referência): "—". Clicar numa categoria (ou Enter/Espaço) abre logo abaixo, na página, as unidades do escopo (as da
   do Mapa por unidade) no mesmo desenho, menor, por Δ decrescente e as "—" no fim; várias abertas ao mesmo tempo; trocar de
   filtro ou de perfil recolhe tudo (o redesenho do online ou do payload não). No fechamento do mês, o mês fechado contra o
   anterior a ele inteiro (MES_ANTERIOR.FECHADO). */
const evolucaoAtiva = () => !!(CONFIG.EVOLUCAO_ATIVA && P.MES_ANTERIOR && P.MES_ANTERIOR.ROTAS && Array.isArray(P.MES_ANTERIOR.IND));
const diaMes = iso => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[2]}/${m[1]}` : ''; };
// Δ em p.p. com 1 casa e o sinal (0 exato sem sinal); na dica com "p.p."
const fmtDpp = d => d===0 ? '0,0' : `${d>0 ? '+' : '−'}${pctBR(Math.abs(d), 1)}`;
const fmtPP = d => `${fmtDpp(d)} p.p.`;
// categorias abertas (chaves de GROUPS.VOLUME), válidas só no escopo `chave` (perfil + filtro); a entrada também zera
const evoAberto = {chave:'', ks:new Set()};
const chaveEvo = () => [ACESSO ? ACESSO.perfil : '', acimaAtivo() ? 'acima' : '', sel.modo, sel.dgc, sel.gc, sel.sv, sel.rota].join('|');
// os dois meses de uma unidade numa categoria (ant = NUCLEO.mesAnterior das rotas dela)
function evoDe(u, c, ant){
  const b = u.a.ind[c], a = (ant || {})[c] || null;
  const x = {u, b, a, temB: comMeta(b), temA: !!a && a.meta > 0};
  if(x.temB) x.pt = b.real/b.meta*100;
  if(x.temA) x.pa = a.real/a.meta*100;
  x.ok = x.temB && x.temA;
  if(x.ok){ x.d = x.pt - x.pa; x.dr = a.real ? b.real/a.real - 1 : null; }
  return x;
}
function pintaEvolucao(us, tot, niv){
  const on = evolucaoAtiva();
  $('exEvo').hidden = !on;
  if(!on){ $('exEvLinhas').innerHTML = ''; $('exEvLeg').innerHTML = ''; return; }
  const ch = chaveEvo();
  if(ch!==evoAberto.chave){ evoAberto.chave = ch; evoAberto.ks.clear(); }
  const M = P.MES_ANTERIOR, fech = !!P.FECHAMENTO, corte = diaMes(M.DATA_CORTE), ontem = diaMes(P.DATA_ONTEM);
  const antFech = fech || !!M.FECHADO;
  // mês anterior com menos dias úteis que o DIA_ONTEM: vale ele inteiro (decisão 1)
  const limitado = !antFech && M.DIA_UTIL < P.DIA_ONTEM;
  const ate = corte ? ` (até ${corte})` : '';
  const comoAnt = antFech ? `${M.MES_LABEL} (fechado)`
    : limitado ? `${M.MES_LABEL} inteiro (${M.TOTAL_DIAS_UTEIS} dias úteis${corte ? `, até ${corte}` : ''})` : `${M.MES_LABEL} no mesmo dia útil${ate}`;
  $('exSEvo').textContent = fech ? `% real: ${P.MES_LABEL} (fechado) contra ${M.MES_LABEL} (fechado).`
    : `% real até ontem: ${P.MES_LABEL} (dia útil ${P.DIA_ONTEM} de ${P.TOTAL_DIAS_UTEIS}) contra ${comoAnt}.`;
  // rótulos dos dois meses na caixa de comentário
  const rotAnt = antFech ? `${M.MES_LABEL} (fechado)` : `${M.MES_LABEL}${corte ? ` até ${corte}` : ''}`;
  const rotAtu = fech ? `${P.MES_LABEL} (fechado)` : P.MES_LABEL;
  const pctTxt = v => `${pctBR(v, 1)}%`;
  const larg = p => `${p==null ? 0 : Math.max(0, Math.min(100, p)).toFixed(2)}%`;
  // uma linha: nome | trilhas (mês de referência em cima, anterior embaixo; marca de 100% no fim) | % atual sobre % anterior | Δ
  const linhaEvo = (x, nome, cat, i) => {
    const {u, b, a, temA, temB, pt, pa, ok, d, dr} = x;
    const lA = temA ? `Real <b>${fmt0(a.real)}</b> (${pctTxt(pa)} da meta ${fmt0(a.meta)})` : (x.semAnt || 'sem meta no mês anterior');
    const lB = temB ? `Real <b>${fmt0(b.real)}</b> (${pctTxt(pt)} da meta ${fmt0(b.meta)})` : 'sem meta';
    const cls = !ok ? 'nd' : d > 0 ? 'pos' : d < 0 ? 'neg' : 'zero';
    const dTxt = !ok ? '—' : `${d > 0 ? '▲ ' : d < 0 ? '▼ ' : ''}${fmtDpp(d)}`;
    const dica = `<div class="t">${esc(nome)} · ${esc(u.cod)}</div>${esc(rotAnt)}: ${lA}<br>${esc(rotAtu)}: ${lB}`+
      (ok ? `<br>Δ <b class="${d > 0 ? 'g' : d < 0 ? 'v' : ''}">${fmtPP(d)}</b>`+
            ` · Real <b class="${dr == null ? '' : dr >= 0 ? 'g' : 'v'}">${dr == null ? '—' : fmtDesvio(dr, 1)}</b>` : '');
    const at = `data-k="${esc(x.k)}" data-u="${esc(u.cod)}" data-dpp="${ok ? d : ''}" data-pct="${temB ? pt : ''}"`+
      ` data-pct-ant="${temA ? pa : ''}" data-real="${temB ? b.real : ''}" data-meta="${temB ? b.meta : ''}"`+
      ` data-real-ant="${a ? a.real : ''}" data-meta-ant="${a ? a.meta : ''}" data-dica="${esc(dica)}"`;
    const aberta = cat && evoAberto.ks.has(x.k);
    const papel = cat ? ` role="button" aria-expanded="${aberta}" aria-controls="exEvDet${i}"`+
      ` aria-label="${esc(`${nome}: ${rotAtu} ${temB ? pctTxt(pt) : '—'}, ${rotAnt} ${temA ? pctTxt(pa) : '—'}, Δ ${ok ? fmtPP(d) : '—'}. Detalhe por ${por}`)}"` : '';
    return `<div class="evLin ${cat ? 'cat' : 'un'}" tabindex="0"${papel} ${at}>`+
      `<span class="evNome">${cat ? '<svg class="evSeta" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5"/></svg>' : ''}`+
      `<span class="evTxt">${esc(cat ? nome : u.cod)}</span></span>`+
      `<div class="evBarras" aria-hidden="true"><div class="evTr"><i class="atu" style="width:${larg(temB ? pt : null)}"></i></div>`+
      `<div class="evTr"><i class="ant" style="width:${larg(temA ? pa : null)}"></i></div></div>`+
      `<span class="evVal"><b class="evPA">${temB ? pctTxt(pt) : '—'}</b><span class="evPB">${temA ? pctTxt(pa) : '—'}</span></span>`+
      `<span class="evD ${cls}"><span class="evDN">${dTxt}</span>${ok ? '<small>p.p.</small>' : ''}</span></div>`;
  };
  // detalhe por "Abrir por": o nível do filtro (padrão, com o mês anterior); canal, cliente ou Key Account só com o mês atual
  // (Real ÷ Meta NEG dos clientes; o mês anterior por cliente depende de dado novo); marca, só o aviso
  const ab = modoAbrir(), por = ab==='nivel' ? niv[0] : NIVEL_DIM[ab][0];
  const antTot = NUCLEO.mesAnterior(P, tot.rotas) || {};
  const antUs = us.map(u=>NUCLEO.mesAnterior(P, u.rotas) || {});
  $('exEvLinhas').innerHTML = GROUPS.VOLUME.map((c, i)=>{
    const nome = rotuloInd(c);
    const total = {...evoDe(tot, c, antTot), k:c};
    // unidades: Δ decrescente; sem meta anterior (ou atual) no fim, na ordem de sempre
    const ls = us.map((u, j)=>({...evoDe(u, c, antUs[j]), k:c}));
    const det = [...ls.filter(x=>x.ok).sort((p, q)=>q.d - p.d), ...ls.filter(x=>!x.ok)];
    const corpo = ab==='nivel' ? det.map(x=>linhaEvo(x, nome, false)).join('') || '<div class="exVazio">Nenhuma unidade neste escopo.</div>'
      : ab==='marca' ? AVISO_MARCA : evoDim(ab, c, nome, linhaEvo);
    return linhaEvo(total, nome, true, i) +
      `<div class="evDet" id="exEvDet${i}" data-k="${esc(c)}" role="group" aria-label="${esc(`${nome} por ${por}`)}"`+
      `${evoAberto.ks.has(c) ? '' : ' hidden'}>` + corpo + '</div>';
  }).join('');
  $('exEvLinhas').querySelectorAll('.evLin.cat').forEach(el=>clicavel(el, ()=>abreEvo(el)));
  const atu = fech ? `${P.MES_LABEL} (fechado)` : `${P.MES_LABEL} até ${ontem || 'ontem'}`;
  $('exEvLeg').innerHTML = `<span><i class="lg evAtu"></i>${esc(atu)}</span><span><i class="lg evAnt"></i>${esc(comoAnt)}</span>`+
    `<span><i class="lg evCem"></i>100% da meta</span>`+
    `<span>Δ = ${esc(P.MES_LABEL)} − ${esc(M.MES_LABEL)}, em pontos percentuais (p.p.): <b class="pos">▲</b> subiu, <b class="neg">▼</b> caiu</span>`+
    `<span>Clique ou toque numa categoria para abrir por ${esc(por)}</span>`+
    // tela da rota (08/12/2026): o desenho compacto e a linha do ano anterior (o gerador ainda não traz o mesmo mês do
    // ano passado: nada é calculado para ele)
    (escopoRota() ? '<span class="rlAno" id="rlAno">Ano anterior: em construção</span>' : '');
  $('exEvo').classList.toggle('rlEvo', escopoRota());
}
// abre ou recolhe as unidades de uma categoria logo abaixo da linha (sem redesenhar o bloco: a caixa de comentário fica)
function abreEvo(el){
  const k = el.dataset.k, det = $(el.getAttribute('aria-controls')), abrir = det.hidden;
  det.hidden = !abrir;
  el.setAttribute('aria-expanded', abrir);
  if(abrir) evoAberto.ks.add(k); else evoAberto.ks.delete(k);
}

/* ---------- Executiva: "Abrir por", cabeçalho fixo e busca (Etapa 5 do pacote v3) ----------
   "Abrir por" vale no bloco do Mapa (fora do nível, o bloco por dimensão no lugar do Mapa), na gaveta da categoria
   (medidor) e no detalhe da Evolução; Agenda e Coberturas continuam sempre por unidade. Padrão = o nível do filtro.
   Canal = segmento do cliente (SEGS[c[2]] do roster); Clientes = os 15 maiores em Real até ontem de cada categoria entre os
   com Meta NEG (nome do cadastro; "PV · segmento · rota"); Key Accounts = REDES_CLIENTE (soma das lojas no escopo), as 15
   maiores em Real por categoria ("N lojas"). Números: Meta = soma da Meta NEG dos clientes (VOLUME_CLIENTE[r][pv][i][0]),
   Real = soma do Real ([1]). SEM TENDÊNCIA nesses modos (não existe a Meta NEG restante por cliente; nada estimado):
   desvio = Real ÷ Meta NEG − 1 e "—" no lugar da tendência. Linha de total = a soma de TODOS os clientes do escopo (a mesma
   nos três modos, = Σ dos canais), com a nota "X% da meta oficial". Decisões da Karen (30/10/2026): as ocultas (SV.G3.3)
   entram nos totais e no Canal (rotasVisiveis), mas ficam fora das listas: Clientes, Key Accounts e a busca (rotasListas);
   total = todos os clientes. Marca: só na Diretoria, e só o aviso (depende da descoberta no Datasphere). */
const NIVEL_DIM = {canal:['canal', 'canais'], cli:['cliente', 'clientes'], ka:['Key Account', 'Key Accounts'], marca:['marca', 'marcas']};
const TOP_DIM = 15;
const AVISO_MARCA = '<div class="exAviso">Marca: depende da descoberta no Datasphere</div>';
let abrirPor = 'nivel';     // 'nivel' | 'canal' | 'marca' | 'cli' | 'ka'
const ehDim = ab => ab==='canal' || ab==='cli' || ab==='ka';
/* PN-60: no escopo de uma rota não existe o modo "por rota" (abrir a rota por rota é a própria rota), então o padrão
   'nivel' cai em Clientes; desde 09/12/2026 o "Abrir por" fica escondido na rota (.rlSemCab), então ela fica SEMPRE em
   Clientes (os chips, ainda montados, são Canal, Clientes e Key Accounts; pintaAbrir). Fora da rota, nada muda:
   o padrão continua 'nivel' e o chip do nível continua lá. */
const modoAbrir = () => escopoRota() ? 'cli'
  : ehDim(abrirPor) || (abrirPor==='marca' && sel.modo==='dir') ? abrirPor : 'nivel';
const blocoNeg = (r, pv, i) => ((((P.VOLUME_CLIENTE || {})[r] || {})[pv]) || [])[i] || null;
// clientes do roster das rotas com o bloco [Meta NEG, Real] da categoria i (sem bloco: fora)
// (o: volume online de hoje do cliente na categoria, ONLINE.volumeCliente; 0 sem ele)
function cliNeg(rotas, i){
  const out = [], k = GROUPS.VOLUME[i];
  rotas.forEach(r=>(CLIENT_ROSTER[r] || []).forEach(c=>{ const b = blocoNeg(r, c[0], i); if(b) out.push({r, c, b, o:volCliOnline(r, c[0], k)}); }));
  return out;
}
const somaNeg = bs => bs.reduce((s, b)=>({meta:s.meta + b[0], real:s.real + b[1]}), {meta:0, real:0});
const somaOnl = xs => xs.reduce((s, x)=>s + x.o, 0);
const segDe = c => SEGS[c[2]] || 'Sem segmento';
// linhas e total de um modo numa categoria: {linhas:[{cod, nome, sub, meta, real, onl, n}], tot:{meta, real, onl, n}, oficial}
// (onl = Σ do volume online de hoje dos clientes; só a tabela da gaveta usa)
function dimDados(ab, k){
  const i = GROUPS.VOLUME.indexOf(k);
  const todos = cliNeg(rotasVisiveis(), i);
  const tot = {...somaNeg(todos.map(x=>x.b)), onl:somaOnl(todos), n:todos.length};
  const oficial = ((agrega(rotasAtuais()).ind || {})[k] || {}).meta || 0;
  const maiores = ls => ls.filter(l=>l.meta > 0)
    .sort((p, q)=>q.real - p.real || q.meta - p.meta || String(p.cod).localeCompare(String(q.cod))).slice(0, TOP_DIM);
  let linhas;
  if(ab==='canal'){
    const m = new Map();
    todos.forEach(x=>{ const s = segDe(x.c); if(!m.has(s)) m.set(s, []); m.get(s).push(x); });
    linhas = [...m].map(([s, xs])=>({cod:s, nome:s, sub:qtd(xs.length, 'cliente', 'clientes'), ...somaNeg(xs.map(x=>x.b)), onl:somaOnl(xs), n:xs.length}))
      .filter(l=>l.meta > 0);
  } else if(ab==='cli'){
    linhas = maiores(cliNeg(rotasListas(), i).map(({r, c, b, o})=>({cod:c[1], nome:c[1], pv:c[0], rota:r,
      sub:`PV ${c[0]} · ${segDe(c)} · rota ${r}`, meta:b[0], real:b[1], onl:o, n:1})));
  } else {
    linhas = maiores([...gruposRede(rotasListas())].map(([key, g])=>{
      const xs = g.membros.map(([r, pv])=>({b:blocoNeg(r, pv, i), o:volCliOnline(r, pv, k)})).filter(x=>x.b);
      return {cod:g.nome, nome:g.nome, key, sub:qtd(g.membros.length, 'loja', 'lojas'), ...somaNeg(xs.map(x=>x.b)), onl:somaOnl(xs),
        n:g.membros.length};
    }));
  }
  return {linhas, tot, oficial};
}
const pctOficial = D => D.oficial > 0 ? `${pctBR(D.tot.meta / D.oficial * 100, 1)}%` : '—';
const notaMetaNeg = (D, nome) => `Meta = soma da Meta NEG dos clientes (${pctOficial(D)} da meta oficial em ${nome})`;
const notaTop = ab => ab==='cli' ? `Clientes: os ${TOP_DIM} maiores em volume (Real até ontem) de cada categoria, entre os que têm Meta NEG.`
  : ab==='ka' ? `Key Accounts: as ${TOP_DIM} maiores em volume (Real até ontem) de cada categoria, somando as lojas no filtro atual.` : '';

// Tendência x Meta por canal/cliente/Key Account: "Realizado x Meta NEG" (desvio = Real ÷ Meta NEG − 1), sem tendência;
// marca: o aviso no lugar das barras
function pintaDesviosDim(ab, tot, k){
  const um = NIVEL_DIM[ab][0];
  pintaChipsCat(k);
  const dv = $('exDivs');
  dv.classList.toggle('abDim', ab!=='marca');
  dv.classList.toggle('abCanal', ab==='canal');
  dv.classList.toggle('abLista', ab==='cli' || ab==='ka');
  if(ab==='marca'){
    $('exTDiv').textContent = 'Tendência x Meta por marca';
    $('exSDiv').textContent = 'Sem números por marca por enquanto.';
    dv.innerHTML = AVISO_MARCA;
    return;
  }
  $('exTDiv').textContent = `Realizado x Meta NEG por ${um}`;
  $('exSDiv').textContent = 'Desvio do realizado em relação à Meta NEG dos clientes (Real ÷ Meta NEG − 1); sem tendência.';
  dv.innerHTML = GROUPS.VOLUME.map(c=>{
    const nome = rotuloInd(c), D = dimDados(ab, c);
    const ls = [...D.linhas, {cod:tot.cod, nome:tot.cod, sub:qtd(D.tot.n, 'cliente', 'clientes'), meta:D.tot.meta, real:D.tot.real, tot:true}]
      .filter(l=>l.meta > 0);
    ls.forEach(l=>{ l.d = l.real / l.meta - 1; });
    ls.sort((p, q)=>q.d - p.d);
    const max = Math.max(0.1, ...ls.map(l=>Math.abs(l.d)));
    const linhas = ls.map(l=>{
      const w = `${(Math.abs(l.d)/max*100).toFixed(2)}%`, pos = l.d >= 0;
      const dica = `<div class="t">${esc(nome)} · ${esc(l.nome)}</div>${l.sub ? `${esc(l.sub)}<br>` : ''}Meta NEG <b>${fmt0(l.meta)}</b><br>`+
        `Real <b>${fmt0(l.real)}</b> (${Math.round(l.real / l.meta * 100)}%)<br>Tendência —<br>`+
        `Desvio <b class="${pos ? 'g' : 'v'}">${fmtDesvio(l.d, 2)}</b>`;
      return `<div class="dRow${l.tot ? ' tot' : ''}" tabindex="0" data-u="${esc(l.cod)}"${l.tot ? ' data-tot=""' : ''} data-desvio="${l.d}"`+
        ` data-meta="${l.meta}" data-real="${l.real}" data-tend="" data-dica="${esc(dica)}">`+
        `<span class="dNome" title="${esc(l.nome)}">${esc(l.nome)}</span><div class="dEixo"><div class="dN">${pos ? '' : `<i style="width:${w}"></i>`}</div>`+
        `<div class="dP">${pos ? `<i style="width:${w}"></i>` : ''}</div></div>`+
        `<span class="dVal ${pos ? 'pos' : 'neg'}">${fmtDesvio(l.d, 1)}</span></div>`;
    }).join('');
    return `<div class="dv${c===k ? ' sel' : ''}" data-k="${esc(c)}" data-oficial="${D.oficial}" data-meta-neg="${D.tot.meta}"><h4>${esc(nome)}</h4>`+
      `${linhas || '<div class="exVazio">Sem Meta NEG neste escopo.</div>'}<p class="dvNota">${esc(notaMetaNeg(D, nome))}</p></div>`;
  }).join('') + `<p class="exNota">${esc([notaTop(ab), `Tendência por ${um} depende de dado novo (Meta NEG restante por cliente).`].filter(Boolean).join(' '))}</p>`;
}

// gaveta da categoria (medidor) por canal/cliente/Key Account: a mesma tabela, com a Meta NEG e sem tendência ("—"); cor =
// meta batida (Real ≥ Meta NEG) ou abaixo; Online sem cor (não há meta do dia por cliente); marca: o aviso
function abreCategoriaDim(ab, k){
  const nome = rotuloInd(k), [um, varios] = NIVEL_DIM[ab];
  if(ab==='marca') return abre(`${nome} por marca`, 'Sem números por marca por enquanto', `<div class="cuGav">${AVISO_MARCA}</div>`);
  const D = dimDados(ab, k), ctx = ctxInicial(), fech = !!P.FECHAMENTO, op = {fech, dim:ab};
  const bl = l => ({meta:l.meta, real:l.real, pctReal:Math.round(l.real / l.meta * 100), tendencia:null, pctTendencia:null, metaDia:null});
  const linhas = D.linhas.map(l=>linhaCt(l.cod, l.nome, l.sub, bl(l), l.onl, op));
  const tc = totalExec(ctx, [], null).cod;
  const tot = D.tot.meta > 0 ? {...linhaCt(tc, tc, `Σ Meta NEG · ${qtd(D.tot.n, 'cliente', 'clientes')}`, bl(D.tot), D.tot.onl, op), neutra:false} : null;
  CT = {k, tit:`${nome} por ${um}`, nivel:[um, varios, um[0].toUpperCase() + um.slice(1)], linhas, tot, fech, dim:ab, col:'pct', dir:-1,
    sub:`Real até ontem ÷ Meta NEG · sem tendência · ${qtd(linhas.length, um, varios)}`};
  abreTabCat('Sem Meta NEG nesta categoria.', [notaMetaNeg(D, nome) + '.', notaTop(ab), `Tendência por ${um} depende de dado novo.`].filter(Boolean).join(' '));
}

// detalhe da Evolução por canal/cliente/Key Account: só o mês atual (Real ÷ Meta NEG), do maior % para o menor
function evoDim(ab, c, nome, linhaEvo){
  const um = NIVEL_DIM[ab][0], D = dimDados(ab, c);
  const xs = D.linhas.map(l=>({...evoDe({cod:l.cod, a:{ind:{[c]:{meta:l.meta, real:l.real}}}}, c, null), k:c,
    semAnt:`mês anterior por ${um}: depende de dado novo`})).sort((p, q)=>q.pt - p.pt);
  return (xs.map(x=>linhaEvo(x, nome, false)).join('') || '<div class="exVazio">Sem Meta NEG nesta categoria.</div>') +
    `<p class="evNota">${esc(`O mês anterior por ${um} depende de dado novo. % = Real ÷ Meta NEG dos clientes.`)}</p>`;
}

/* Cabeçalho fixo da Executiva: título · "Abrir por" · busca · etiqueta do dia. O bloco (.exFer) só entra no .abCab na
   Executiva; nas outras abas o cabeçalho é o de sempre, byte a byte. No celular fica logo abaixo da .barra (sticky): a altura
   real dela vai em --barra-h, medida no render, no resize e quando ela muda de tamanho (filtros). */
let _exFer = null;
function cabExec(on){
  if(!_exFer) _exFer = montaCabExec();
  const cab = document.querySelector('#abaTopo .abCab');
  if(on){
    if(_exFer.parentNode!==cab) cab.insertBefore(_exFer, $('pilDia'));
    pintaEscopo();
    pintaAbrir();
    /* escopo de uma rota: o cabeçalho da rota (#rlTopo) já tem a busca, o dia e o ritmo, então a linha do título da aba e
       o "Abrir por" somem (.rlSemCab); a busca aparece só aberta pela lupa da rota. Fora da rota, nada muda. */
    const at = $('abaTopo'), so = escopoRota();
    if(at.classList.contains('rlSemCab')!==so){
      at.classList.remove('buscaAberta');
      _exFer.querySelector('#exLupa').setAttribute('aria-expanded', 'false');
      _exFer.querySelector('#exSug').classList.remove('on');
    }
    at.classList.toggle('rlSemCab', so);
  } else if(_exFer.parentNode){
    _exFer.remove();
    _exFer.querySelector('#exSug').classList.remove('on');
    $('abaTopo').classList.remove('buscaAberta', 'comEsc', 'rlSemCab');
  }
  medeBarra();
}
function medeBarra(){
  const b = document.querySelector('.barra'), cs = b && getComputedStyle(b);
  const h = cs && cs.display!=='contents' && cs.position==='sticky' ? b.getBoundingClientRect().height : 0;
  document.documentElement.style.setProperty('--barra-h', `${Math.round(h * 100) / 100}px`);
}
{ const b = document.querySelector('.barra');
  if(b && window.ResizeObserver) new ResizeObserver(()=>medeBarra()).observe(b);
  addEventListener('resize', ()=>medeBarra()); }
// botão de escopo (antes do "Abrir por"): Gerência "GC.<dela> | BAND" (grupo: "GC.IT + GC.MO | BAND"); Supervisão
// "SV.<dela> | GC.<dela>"; Diretoria e Rota sem ele
function pintaEscopo(){
  const box = _exFer.querySelector('#exEsc'), on = temEscopoAcima();
  box.hidden = !on;
  _exFer.querySelector('.exTraco').hidden = !on;
  $('abaTopo').classList.toggle('comEsc', on);
  if(!on){ box.innerHTML = ''; return; }
  const gc = ACESSO.perfil==='gc';
  const bts = gc ? [[membrosGc(ACESSO.gc).map(g=>'GC.'+g).join(' + '), rotuloGc(ACESSO.gc)], ['BAND', 'BAND · todas as gerências']]
    : [[ACESSO.sv, rotuloSv(ACESSO.sv)], ['GC.' + ACESSO.gc, rotuloGc(ACESSO.gc)]];
  box.innerHTML = bts.map(([t, tt], i)=>{ const v = i===1, ok = v===escopoAcima;
    return `<button type="button" class="fchip${ok ? ' on' : ''}" data-esc="${i}" aria-pressed="${ok}" title="${esc(tt)}">${esc(t)}</button>`; }).join('');
  box.querySelectorAll('.fchip').forEach(el=>el.onclick = async ()=>{
    const v = el.dataset.esc==='1';
    if(v===escopoAcima) return;
    // BAND da Gerência com o arquivo por gerência: o completo (payload e online) antes de desenhar; falhou = fica na GC
    if(v && gc && FONTE.gc){
      if(box.getAttribute('aria-busy')==='true') return;
      box.setAttribute('aria-busy', 'true');
      try{
        await carregaPayload(ACESSO, true);
        ONLINE_BRUTO = await buscaOnline();
        aplicaOnline();
      }catch(e){ console.warn('BAND: arquivo completo indisponível', e); box.removeAttribute('aria-busy'); return; }
      box.removeAttribute('aria-busy');
      if(!ACESSO || ACESSO.perfil!=='gc' || FONTE.gc) return;     // saiu do perfil ou outra carga trouxe a opção
      FONTE.band = true;
    }
    escopoAcima = v;
    render();
    const b = _exFer.querySelector(`#exEsc .fchip[data-esc="${el.dataset.esc}"]`);
    if(b) b.focus({preventScroll:true});
    // de volta à GC: desenhou com o completo (a gerência está nele, a tela é a mesma) e volta ao arquivo da opção
    if(!v && FONTE.band){
      FONTE.band = false;
      carregaPayload(ACESSO).catch(e => console.warn('payload.json indisponível', e));
    }
  });
}
function pintaAbrir(){
  const niv = NIVEL_EXEC[ctxInicial().nivel] || NIVEL_EXEC.rota, ab = modoAbrir();
  const bts = [...(escopoRota() ? [] : [['nivel', niv[0][0].toUpperCase() + niv[0].slice(1)]]), ['canal', 'Canal'],
               ...(sel.modo==='dir' ? [['marca', 'Marca']] : []), ['cli', 'Clientes'], ['ka', 'Key Accounts']];
  const box = _exFer.querySelector('#exAbrir');
  box.innerHTML = '<span class="exAbRot" aria-hidden="true">Abrir por</span>' + bts.map(([v, t])=>
    `<button type="button" class="fchip${v===ab ? ' on' : ''}" data-ab="${v}" aria-pressed="${v===ab}">${t}</button>`).join('');
  box.querySelectorAll('.fchip').forEach(el=>el.onclick = ()=>{
    abrirPor = el.dataset.ab;
    render();
    const b = _exFer.querySelector(`.fchip[data-ab="${abrirPor}"]`);
    if(b){ b.focus({preventScroll:true}); b.scrollIntoView({block:'nearest', inline:'nearest'}); }
  });
}
function montaCabExec(){
  const el = document.createElement('div');
  el.className = 'exFer'; el.id = 'exFer';
  el.innerHTML = `<div class="exEsc" id="exEsc" role="group" aria-label="Escopo" hidden></div><span class="exTraco" aria-hidden="true" hidden></span>`+
    `<div class="exAbrir fchips" id="exAbrir" role="group" aria-label="Abrir por"></div>`+
    `<div class="exBusca"><button type="button" class="exLupa" id="exLupa" aria-label="Buscar cliente ou Key Account" aria-expanded="false"`+
    ` aria-controls="exCampo">${LUPA}</button>`+
    `<div class="exCampo" id="exCampo">${LUPA}<label class="sr-only" for="exQ">Buscar cliente ou Key Account</label>`+
    `<input id="exQ" type="search" placeholder="Cliente, PV ou Key Account" autocomplete="off" enterkeyhint="search">`+
    `<div id="exSug" class="sugestoes" role="listbox" aria-label="Sugestões"></div></div></div>`;
  const q = el.querySelector('#exQ'), sug = el.querySelector('#exSug'), lupa = el.querySelector('#exLupa');
  lupa.onclick = () => {
    const ab = !$('abaTopo').classList.contains('buscaAberta');
    $('abaTopo').classList.toggle('buscaAberta', ab);
    lupa.setAttribute('aria-expanded', ab);
    if(ab) q.focus(); else sug.classList.remove('on');
  };
  q.oninput = sugereEx;
  q.addEventListener('focus', ()=>{ if(SUG_EX.length) sug.classList.add('on'); });
  q.addEventListener('keydown', e=>{
    if(e.key==='ArrowDown'){ const p = sug.querySelector('.sugItem'); if(p){ e.preventDefault(); p.focus(); } }
    if(e.key==='Enter' && SUG_EX.length){ e.preventDefault(); escolheEx(0); }
    if(e.key==='Escape'){ sug.classList.remove('on'); }
  });
  sug.addEventListener('keydown', e=>{
    const it = e.target.closest('.sugItem'); if(!it) return;
    if(e.key==='ArrowDown' && it.nextElementSibling){ e.preventDefault(); it.nextElementSibling.focus(); }
    if(e.key==='ArrowUp'){ e.preventDefault(); (it.previousElementSibling || q).focus(); }
    if(e.key==='Escape'){ sug.classList.remove('on'); q.focus(); }
  });
  document.addEventListener('click', e=>{ if(!e.target.closest('.exBusca')) sug.classList.remove('on'); });
  return el;
}
function limpaBuscaEx(){
  SUG_EX = [];
  if(!_exFer) return;
  _exFer.querySelector('#exQ').value = '';
  const s = _exFer.querySelector('#exSug'); s.innerHTML = ''; s.classList.remove('on');
  $('abaTopo').classList.remove('buscaAberta');
}

/* Busca da Executiva: cliente (nome do cadastro ou PV) e Key Account dentro do filtro atual (rotasListas: sem virtuais/EV*
   nem ocultas), sem acento e sem diferença de maiúsculas; até 12 sugestões (no máximo 4 Key Accounts antes dos clientes; sobrando
   lugar, as outras). Escolher abre a ficha na gaveta. */
let SUG_EX = [];
const MAX_SUG_EX = 12;
function sugereEx(){
  const q = _exFer.querySelector('#exQ'), box = _exFer.querySelector('#exSug'), t = semAcento(q.value).trim();
  SUG_EX = [];
  if(!t){ box.classList.remove('on'); box.innerHTML = ''; return; }
  const rotas = rotasListas();
  const kas = [...gruposRede(rotas)].filter(([, g])=>semAcento(g.nome).includes(t)).map(([key, g])=>({tipo:'ka', key, nome:g.nome, membros:g.membros}));
  const clis = [];
  for(const r of rotas){
    for(const c of (CLIENT_ROSTER[r] || [])){
      if(semAcento(c[1]).includes(t) || String(c[0]).includes(t)) clis.push({tipo:'cli', r, c});
      if(clis.length >= MAX_SUG_EX) break;
    }
    if(clis.length >= MAX_SUG_EX) break;
  }
  const k1 = kas.slice(0, 4);
  SUG_EX = [...k1, ...clis, ...kas.slice(4)].slice(0, MAX_SUG_EX);
  if(!SUG_EX.length){ box.classList.remove('on'); box.innerHTML = '<div class="sugVazio">Nenhum cliente ou Key Account no filtro atual.</div>'; box.classList.add('on'); return; }
  box.innerHTML = SUG_EX.map((it, i)=>it.tipo==='ka'
    ? `<div class="sugItem" role="option" tabindex="0" data-i="${i}"><span class="nm">${esc(it.nome)}<span class="tagRedeSug">Key Account</span></span>`+
      `<span class="meta">${qtd(it.membros.length, 'loja', 'lojas')}</span></div>`
    : `<div class="sugItem" role="option" tabindex="0" data-i="${i}"><span class="nm">${esc(it.c[1])}</span>`+
      `<span class="meta">PV ${esc(it.c[0])} · rota ${esc(it.r)}</span></div>`).join('');
  box.classList.add('on');
  box.querySelectorAll('.sugItem').forEach(el=>clicavel(el, ()=>escolheEx(Number(el.dataset.i))));
}
function escolheEx(i){
  const it = SUG_EX[i]; if(!it) return;
  _exFer.querySelector('#exSug').classList.remove('on');
  abreFichaEx(it);
}
// Key Account do cliente (REDES_CLIENTE da rota dele), ou ''
function kaDoCliente(r, pv){
  const gs = (P.REDES_CLIENTE || {})[r] || {};
  for(const key in gs) if((gs[key].clientes || []).includes(pv)) return gs[key].nome;
  return '';
}
// quadrinhos de cobertura da ficha (os da busca das abas): cliente = real / sem compra / não elegível (KS TT fora dos 4
// segmentos); Key Account = "x/y lojas"
function tileCobCli(k, r, c){
  if(k==='KS TT' && !ehKstt(c)) return tileCob(k, 'na', 'não elegível');
  if(!P.FONTES.venda) return tileCob(k, 'nd', 'sem venda');
  const ok = (((COBERTOS[r] || {})[k]) || []).includes(c[0]);
  return tileCob(k, ok ? 'ok' : 'no', ok ? 'real' : 'sem compra');
}
function tileCobKa(k, membros){
  if(!P.FONTES.venda) return tileCob(k, 'nd', 'sem venda');
  let eleg = 0, cob = 0;
  membros.forEach(([r, pv])=>{
    const c = (CLIENT_ROSTER[r] || []).find(x=>x[0]===pv);
    if(k==='KS TT' && (!c || !ehKstt(c))) return;
    eleg++;
    if((((COBERTOS[r] || {})[k]) || []).includes(pv)) cob++;
  });
  if(!eleg) return tileCob(k, 'na', 'não elegível');
  return tileCob(k, cob===eleg ? 'ok' : cob===0 ? 'no' : 'parcial', `${cob}/${eleg} lojas`);
}
/* Ficha na gaveta: cliente (título = nome; "PV · segmento · rota · visita · Key Account") ou Key Account ("Key Account · N lojas
   no filtro atual"). "Volume do mês" = um cartão por categoria com Meta NEG e Real, sem a barra de tendência (não existe o
   dado); sem Meta NEG = faixa cinza e "sem Meta NEG". "ICS GC" e "Novos Negócios" = os quadrinhos da busca das abas. */
function abreFichaEx(it){
  // tela da rota (08/12/2026): o cliente da própria rota abre a ficha da rota (volume com o online, coberturas, GDM)
  if(it.tipo!=='ka' && escopoRota() && it.r===sel.rota) return abreFichaRota(it.r, it.c[0]);
  const ka = it.tipo==='ka', membros = ka ? it.membros : [[it.r, it.c[0]]];
  const nome = ka ? it.nome : it.c[1];
  const sub = ka ? `Key Account · ${qtd(membros.length, 'loja', 'lojas')} no filtro atual`
    : [`PV ${it.c[0]}`, segDe(it.c), `rota ${it.r}`, `visita ${DIAS[it.c[3]] || '—'}`, kaDoCliente(it.r, it.c[0])].filter(Boolean).join(' · ');
  const vol = GROUPS.VOLUME.map((k, i)=>{
    const bs = membros.map(([r, pv])=>blocoNeg(r, pv, i)).filter(Boolean), s = somaNeg(bs), rot = rotuloInd(k);
    if(s.meta > 0){
      const b = {meta:s.meta, real:s.real, pctReal:Math.round(s.real / s.meta * 100), tendencia:null, pctTendencia:null};
      return cartaoCat(nome, {u:{cod:rot, nome:rot}, b, st:statusCat(b)}, ka ? 'Σ Meta NEG das lojas' : 'Meta NEG', false, {semTend:true});
    }
    return `<div class="cuCard cuSemNeg cuFech" tabindex="0" data-u="${esc(rot)}" data-st="semneg" data-meta="" data-real="${bs.length ? s.real : ''}">`+
      `<div class="cuCab"><b class="cuNome">${esc(rot)}</b> <span class="cuSub">sem Meta NEG</span></div> `+
      `<div class="cuPct"><b>—</b></div> `+
      `<div class="cuVals"><span><small>Meta NEG</small> <b>—</b></span> <span><small>Real</small> <b>${bs.length ? fmt0(s.real) : '—'}</b></span></div></div>`;
  }).join('');
  const cob = g => P.COV_GRUPO[g].map(k=>ka ? tileCobKa(k, membros) : tileCobCli(k, it.r, it.c)).join('');
  abre(nome, sub, `<div class="fxFicha" data-tipo="${it.tipo}"><h4 class="fxSec">Volume do mês</h4>`+
    `<div class="cuGav"><div class="cuGrade">${vol}</div><p class="cuNota">Real até ontem ÷ Meta NEG${ka ? ' (soma das lojas)' : ''}; sem tendência por cliente (depende de dado novo).</p></div>`+
    `<h4 class="fxSec">ICS GC</h4><div class="grid13 fxCob" data-g="ICS_GC">${cob('ICS_GC')}</div>`+
    `<h4 class="fxSec">Novos Negócios</h4><div class="grid13 fxCob" data-g="NOVOS_NEG">${cob('NOVOS_NEG')}</div></div>`);
  $('dCorpo').querySelectorAll('.cuCard[data-dica]').forEach(ativaDica);
}

function linha(k, b, rotas, op){
  // card do macro VOL DEST+ART+CND: o nome (CONFIG.ROTULO_VOLUME_NOVOS) e, embaixo, CONFIG.ROTULO_VOLUME_SUB menor e mais
  // claro (.tsub); só aqui: Executiva, gaveta, Resumo e Painel de Ritmo mostram só o nome
  const tit = `<div class="tit">${esc(op && op.rot || rotuloInd(k))}${op && op.tit!=null ? `<span class="pbRotas">${esc(op.tit)}</span>` : ''}</div>` +
    (k===CHAVE_VOLUME_NOVOS ? `<div class="tsub">${esc(CONFIG.ROTULO_VOLUME_SUB)}</div>` : '');
  if(!b || b.unavailable)
    return `<div class="ind off">${tit}
      <div class="semdado">indisponível — falta a fonte deste indicador</div></div>`;
  const bom = b.onPace;
  // Prêmia Band (op.pb): o card do ICS com os valores exatos para as conferências; nas outras abas, o HTML de sempre
  const pbAttr = op && op.pb ? ` data-pb="ind" data-meta="${b.meta}" data-real="${b.real}"` : '';
  const ini = `<div class="ind ${ehVolume(k)?'vol ':''}${bom?'ok':''}" data-k="${esc(k)}"${pbAttr} role="button" tabindex="0">`;
  if(k==='VENDAZERO'){
    const dif = b.real - b.meta;                 // positivo = mais equip. zerado que a meta = ruim
    const oportHoje = rotas.reduce((a,r)=>a+((OPORTUNIDADE_HOJE||{})[r]||0),0);
    return `${ini}
      ${tit}
      <div class="row">
        <div class="cl">
          <div>Meta ${b.meta.toLocaleString('pt-BR',{maximumFractionDigits:1})}</div>
          <div>Real ${b.real.toLocaleString('pt-BR')}</div>
          <div class="dif ${dif<=0?'pos':'neg'}">Diferença ${dif>0?'+':''}${dif.toLocaleString('pt-BR',{maximumFractionDigits:1})}</div>
        </div>
        <div class="cm">
          <div class="big" data-fit="" data-fit-min="18"><span class="seta">${bom?'▲':'▼'}</span>${oportHoje}</div>
          <div class="acao">${bom? 'no ritmo' : 'para reverter'}</div>
          <div class="opo">oportunidades do dia</div>
        </div>
        <div class="cr"><div class="olab">Online</div>${caixaOnline(k, rotas, b)}</div>
      </div></div>`;
  }
  if(ehVolume(k)){
    if(rotas.length===1 && b.semDadoHoje){
      return `<div class="ind off">${tit}
        <div class="semdado">indisponível — sem venda hoje pra essa rota</div></div>`;
    }
    // fechamento do mês: % realizado no lugar da tendência (que não existe com o mês fechado)
    const fech = !!P.FECHAMENTO, big = fech ? b.pctReal : b.pctTendencia;
    return `${ini}
      ${tit}
      <div class="row">
        <div class="cl">
          <div>Meta ${Math.round(b.meta).toLocaleString('pt-BR')}</div>
          <div>Real ${Math.round(b.real).toLocaleString('pt-BR')}</div>
          ${linhaDif(k, b, rotas)}
        </div>
        <div class="cm">
          <div class="big" data-fit="" data-fit-min="18"><span class="seta">${bom?'▲':'▼'}</span>${big==null?'—':big+'%'}</div>
          <div class="acao">${fech ? (bom?'meta batida':'abaixo da meta') : (bom? 'no ritmo' : 'abaixo da tendência')}</div>
          <div class="opo">${fech ? 'realizado no mês' : `${b.pctReal==null?0:b.pctReal}% real`}</div>
        </div>
        <div class="cr"><div class="olab">Online</div>${caixaOnline(k, rotas, b)}</div>
      </div></div>`;
  }
  const opo = rotas.reduce((a,r)=>a+((OPORTUNIDADES_DIA[r]||{})[k]||0),0);
  return `${ini}
    ${tit}
    <div class="row">
      <div class="cl">
        <div>Meta ${b.meta.toLocaleString('pt-BR')}</div>
        <div>Real ${b.real.toLocaleString('pt-BR')}</div>
        ${linhaDif(k, b, rotas)}
      </div>
      <div class="cm">
        <div class="big" data-fit="" data-fit-min="18"><span class="seta">${bom?'▲':'▼'}</span>${b.pct==null?'—':b.pct+'%'}</div>
        ${op && op.bateu && bateuItem(b, realOnline(k, rotas, b)) ? seloBateu(b.gap)
          : `<div class="acao ${b.gap>0?'falta':''}">${b.gap>0? `faltam ${b.gap} hoje` : 'no ritmo'}</div>`}
        ${opo? `<div class="opo">oportunidades do dia ${opo}</div>`:''}
      </div>
      <div class="cr"><div class="olab">Online</div>${caixaOnline(k, rotas, b)}</div>
    </div></div>`;
}

// número grande da caixa Online: parte do --fs-online do card e encaixa() ajusta à largura real da caixa
const numObox = txt => `<b data-fit="" data-fit-min="10">${txt}</b>`;
/* Volume: meta do dia do nível (já somada) <= 0 = "Meta batida!" e caixa do Online verde. Só o rótulo e a cor: o
   número do online e todos os valores seguem iguais. Resíduo de soma de decimais (ex.: 1e-14) conta como zero. */
const META_BATIDA = 'Meta batida!';
const metaBatida = md => md!=null && md <= 1e-9;
/* Dia não útil (sábado, domingo, feriado; decisão da Karen, 31/10/2026): o calendário do SAP não tem o dia, a meta do dia
   vem 0 em todas as rotas e o metaBatida leria "Meta batida!". Sem dado novo: em dia útil o gerador entrega DIA_ONTEM =
   DIA_HOJE - 1; em dia não útil (e no fechamento, tratado à parte) os dois são iguais. Nesse caso a meta do dia do volume
   (caixa Online do card e da cascata, .gDia do medidor, tooltip da gaveta da categoria, texto da Executiva) mostra
   "sem meta do dia · sábado|domingo|feriado" com a cor neutra (nd). Só rótulo e cor: nenhum número muda; metaBatida e
   coberturaBatida ficam como estão. */
const semDiaUtil = () => !P.FECHAMENTO && P.DIA_HOJE === P.DIA_ONTEM;
const diaNaoUtil = () => {
  const d = semAcento(String(P.DIA_SEMANA || '')).trim();
  return !d ? '' : d.startsWith('sabado') ? 'sábado' : d.startsWith('domingo') ? 'domingo' : 'feriado';
};
const rotuloSemMetaDia = curto => curto || !diaNaoUtil() ? 'sem meta do dia' : `sem meta do dia · ${diaNaoUtil()}`;
/* Coberturas (ICS GC e Novos Negócios; a Venda Zero não): "Meta batida!" e caixa do Online verde quando a meta do mês
   do nível (já somada) foi alcançada, Real >= Meta com Meta > 0 (daí em diante não falta nada no dia). Só o rótulo e a
   cor; fora do fechamento (como no volume, o fechamento fica como antes). */
const coberturaBatida = b => !P.FECHAMENTO && b.meta > 0 && b.real >= b.meta;

/* Real + online de hoje (Etapa 3 do pacote v3), a conta única dos cards, da cascata e do selo "✓ META BATIDA":
   volume = Real (faturado até ontem) + volume online de hoje (onl = já somado; sem ele, a soma das rotas); coberturas (ICS
   GC, Novos Negócios, Todos a Bordo) = clientes distintos no Real ou no online de hoje (realMaisOnline: quem já está em
   COBERTOS e comprou hoje conta uma vez). null no fechamento (o online já é do mês novo), sem online.json, na Venda Zero
   e no indicador indisponível. */
function realOnline(k, rotas, b, onl){
  if(P.FECHAMENTO || !ONLINE || !b || b.unavailable || k==='VENDAZERO') return null;
  if(ehVolume(k)) return b.real + (onl==null ? onlineVol(rotas, k) : onl);
  return realMaisOnline(k, rotas);
}
// diferença mostrada (Real + online − Meta): volume em caixas inteiras, coberturas com até 1 casa (como fmt0/fmtN)
const difMostrada = (k, d) => (ehVolume(k) ? Math.round(d) : Math.round(d*10)/10) || 0;
const sinal = (k, v) => `${v>0?'+':''}${(ehVolume(k) ? fmt0 : fmtN)(v)}`;
/* "Diferença" do card (Volume, coberturas e Todos a Bordo; pedido da Karen, 29/10/2026) = (Real + online de hoje) − Meta,
   pela realOnline; sem ela (fechamento, sem online.json) = Real − Meta, como antes (o mesmo HTML de antes). Volume em caixas
   inteiras, coberturas como antes. Com online, o div leva os valores exatos (data-meta/data-real/data-ro; data-vol no volume). */
function linhaDif(k, b, rotas){
  const ro = realOnline(k, rotas, b), vol = ehVolume(k);
  const d = (ro==null ? b.real : ro) - b.meta, v = vol ? Math.round(d) : d;
  const exato = ro==null ? '' : ` data-meta="${b.meta}" data-real="${b.real}" data-ro="${ro}"${vol ? ' data-vol=""' : ''}`;
  return `<div class="dif ${d>=0?'pos':'neg'}"${exato}>Diferença ${d>0?'+':''}${v.toLocaleString('pt-BR')}</div>`;
}
// selo da linha da cascata (decisão B): Real + online >= Meta, com Meta > 0; no fechamento (e sem online), Real >= Meta
const linhaBatida = (b, ro) => b.meta > 0 && (ro==null ? b.real : ro) >= b.meta;

function caixaOnline(k, rotas, b){
  if(k==='VENDAZERO'){
    // sempre verde: é contagem positiva de reversões, não tem meta pra comparar
    const revHoje = rotas.reduce((a,r)=>a+((REVERTIDO_HOJE||{})[r]||0),0);
    return `<div class="obox ok">${numObox(revHoje)}<span>revertidos</span></div>`;
  }
  if(ehVolume(k)){
    const volHoje = rotas.reduce((a,r)=>a+(((ONLINE&&ONLINE.volume||{})[r]||{})[k]||0),0);
    if(b.metaDia==null)   // fechamento do mês (online de hoje, sem meta do dia) ou META_RECUPERAVEL_ROTA ausente
      return `<div class="obox nd">${numObox(Math.round(volHoje).toLocaleString('pt-BR'))}
        <span>${P.FECHAMENTO?'online hoje':'meta do dia —'}</span></div>`;
    if(semDiaUtil())   // dia não útil: meta do dia 0 do SAP não é "Meta batida!"; caixa neutra
      return `<div class="obox nd">${numObox(Math.round(volHoje).toLocaleString('pt-BR'))}
      <span>${rotuloSemMetaDia()}</span></div>`;
    const metaDia = b.metaDia, batida = metaBatida(metaDia);
    const ok = batida || volHoje >= metaDia;
    return `<div class="obox ${ok?'ok':'no'}">${numObox(Math.round(volHoje).toLocaleString('pt-BR'))}
      <span>${batida ? META_BATIDA : 'meta do dia '+Math.round(metaDia).toLocaleString('pt-BR')}</span></div>`;
  }
  /* Fechamento do mês (R-MES-08): o mês está fechado — não há meta do dia — e o online continua sendo o de HOJE (do
     mês novo). A caixa mostra SÓ o online do dia, neutra e sem comparação, como já fazem o volume (b.metaDia vem null
     do agrega) e a cascata (metricas: md = fech ? null : metaDiaCobertura). ICS GC, Novos Negócios e Todos a Bordo
     passam todos por aqui, então os três ficam iguais. Sem esta guarda, a "meta do dia" da caixa era o gap do mês
     FECHADO (no fechamento DIA_HOJE = TOTAL_DIAS_UTEIS, então metaDiaCobertura devolve Meta − Real): um número parado
     em todas as rodadas do fechamento, que ainda pintava a caixa de verde ("no ritmo"). */
  if(P.FECHAMENTO){
    if(!ONLINE) return `<div class="obox nd"><b>—</b><span>online hoje</span></div>`;
    const onl = rotas.reduce((a,r)=>a+(((ONLINE.rotas||{})[r]||{})[k]||0),0);
    return `<div class="obox nd">${numObox(onl)}
    <span>online hoje</span></div>`;
  }
  // Meta do dia: fora do ritmo é o próprio "faltam X"; no ritmo é teto(Meta / dias úteis) (NUCLEO.metaDiaCobertura).
  const metaDia = NUCLEO.metaDiaCobertura(b, P.TOTAL_DIAS_UTEIS);
  const batida = coberturaBatida(b);
  if(!ONLINE)
    return `<div class="obox ${batida?'ok':'nd'}"><b>—</b><span>${batida ? META_BATIDA : `meta do dia ${metaDia}`}</span></div>`;
  const soma = rotas.reduce((a,r)=>a+(((ONLINE.rotas||{})[r]||{})[k]||0),0);
  const ok = batida || soma>=metaDia;
  return `<div class="obox ${ok?'ok':''}">${numObox(soma)}
    <span>${batida ? META_BATIDA : ok?'no ritmo':`meta do dia ${metaDia}`}</span></div>`;
}

/* ---------- drawer ---------- */
let _focoAntes = null;
function abre(tit, sub, html){
  _focoAntes = document.activeElement;
  $('dTit').textContent=tit; $('dSub').textContent=sub; $('dCorpo').innerHTML=html;
  $('drw').removeAttribute('data-casc');      // a cascata põe de volta (gaveta mais larga no PC; ver pintaCascata)
  $('back').classList.add('on'); $('drw').classList.add('on');
  document.body.classList.add('drw-aberto');
  $('dX').focus({preventScroll:true});
}
function fecha(){
  if(!$('drw').classList.contains('on')) return;
  $('back').classList.remove('on'); $('drw').classList.remove('on');
  document.body.classList.remove('drw-aberto');
  if(_focoAntes && _focoAntes.focus) _focoAntes.focus({preventScroll:true});
}
$('back').onclick=fecha; $('dX').onclick=fecha;
document.addEventListener('keydown',e=>{if(e.key==='Escape')fecha()});

const DIAS_CHIP=['Hoje','Seg','Ter','Qua','Qui','Sex','Todos'];
const chipsHtml = chip => `<div class="chips" role="group" aria-label="Dia de visita">${DIAS_CHIP.map(d=>
  `<button class="dchip ${d===chip?'on':''}" data-d="${d}" aria-pressed="${d===chip}">${d}</button>`).join('')}</div>`;
/* barra de dias das listas de clientes (linha do roster: c[3] = índice em DIAS, c[4] = visita hoje): "Hoje" respeita a
   paridade da semana (c[4]); um dia = DIAS[c[3]] contém o dia, então o cliente com mais de um dia de visita ("Seg - Qui")
   aparece em cada um deles; "Todos" = todos */
const noDia = (c, chip) => chip==='Todos' || (chip==='Hoje' ? c[4]===1 : (DIAS[c[3]]||'').includes(chip));
function listaClientes(rotas, filtro){
  const out=[];
  rotas.forEach(r=>(CLIENTES_HOJE[r]||[]).forEach(c=>{ if(!filtro||filtro(c)) out.push([r,c]); }));
  return out.sort((a,b)=>a[1][1].localeCompare(b[1][1]));
}
function onlineIds(r, k){
  return ((ONLINE && ONLINE.clientes || {})[r] || {})[k || 'QUALQUER'] || [];
}
function itemHtml(r,c,extra,online){
  return `<div class="item ${online?'riscado':''}"><div><div class="nm">${esc(c[1])}${online?' <span class="tagOnline">Venda Online</span>':''}</div>
    <div class="sb">${esc(SEGS[c[2]]||'—')} · rota ${esc(r)} · ${esc(DIAS[c[3]]||'sem agenda')}</div></div>
    <div class="bd">${extra||('PV '+esc(c[0]))}</div></div>`;
}
/* cliente numa linha só (KO, 10/12/2026): nas listas que abrem das abas Novos Negócios, Todos a Bordo e Prêmia Band
   (cascata até o cliente e botão Clientes), nome · PV · segmento na MESMA linha, sem a rota (a lista já está dentro dela
   ou do filtro) e com os dias de visita na coluna da direita (PREMISSA). O nome cede primeiro (reticências); PV, segmento
   e "Venda Online" não somem. Classe nova (.item.l1); as outras listas seguem com o itemHtml de sempre. A rota fica só no
   data-r (fora do texto), para as conferências */
const listaL1 = () => ABAS_CV.includes(aba);
function itemL1(r,c,online){
  return `<div class="item l1 ${online?'riscado':''}" data-r="${esc(r)}"><div class="l1N"><span class="nm">${esc(c[1])}</span>`+
    `<span class="l1Id"> · PV ${esc(c[0])} · ${esc(SEGS[c[2]]||'—')}</span>${online?'<span class="tagOnline">Venda Online</span>':''}</div>`+
    `<div class="bd">${esc(DIAS[c[3]]||'sem agenda')}</div></div>`;
}

/* Gavetas dos cards Base e Sem compra (cabeçalho das abas) e dos KPIs da Executiva (Base e Visitas hoje -> Base; Sem compra
   -> Sem compra), com a barra de dias das listas da cascata (padrão "Hoje"; o dia pela regra de noDia):
   - Base: "Hoje" = a lista "Visitas de hoje" de sempre (CLIENTES_HOJE); um dia = os clientes da base com visita no dia;
     "Todos" = a base (CLIENT_ROSTER). Título "Visitas de hoje" no Hoje e "Clientes da base" nos demais.
   - Sem compra: "Hoje" = SEM_COMPRA_HOJE (a lista de sempre); um dia e "Todos" = SEM_COMPRA_MES (os clientes da base sem
     compra no mês) pelo dia de visita. Título "Sem compra hoje" / "Sem compra". Payload sem SEM_COMPRA_MES (antigo): só o
     "Hoje", sem a barra (a gaveta de antes).
   Riscado + "Venda Online" para quem comprou online hoje (QUALQUER); ordem pelo nome; sem virtuais nem ocultas
   (rotasListas). O "Hoje" vem inteiro, como antes; nos outros dias e no "Todos" (a base da Diretoria inteira), o limite
   das listas da cascata (o subtítulo traz o número inteiro). */
const porNome = l => l.sort((a,b)=>a[1][1].localeCompare(b[1][1]));
function itensGaveta(l, vazio, limita){
  const LIM = limita ? CONFIG.LIMITE_LISTA : Infinity;
  return l.length ? l.slice(0, LIM).map(([r,c])=>itemHtml(r,c,null,onlineIds(r).includes(c[0]))).join('') +
      (l.length>LIM ? `<div class="vazio">+ ${l.length-LIM} clientes — filtre por rota para ver todos.</div>` : '')
    : `<div class="vazio">${vazio}</div>`;
}
// abre a gaveta com a barra de dias: pinta(chip) = {tit, sub, html}; cada chip troca o título, o subtítulo e a lista
function gavetaDias(pinta){
  abre('', '', '');
  const vai = chip => {
    const g = pinta(chip);
    $('dTit').textContent = g.tit; $('dSub').textContent = g.sub;
    $('dCorpo').innerHTML = chipsHtml(chip) + g.html;
    $('dCorpo').querySelectorAll('.dchip').forEach(el=>el.onclick=()=>vai(el.dataset.d));
    $('dCorpo').scrollTop = 0;
  };
  vai('Hoje');
}
// clientes do roster das rotas com visita no dia (em nome); ids(r) = os PVs que entram (sem ids, todos)
function doRoster(rotas, chip, ids){
  const out = [];
  rotas.forEach(r=>{
    const s = ids ? new Set(ids(r)||[]) : null;
    (CLIENT_ROSTER[r]||[]).forEach(c=>{ if((!s || s.has(c[0])) && noDia(c, chip)) out.push([r,c]); });
  });
  return porNome(out);
}
function abreBase(){
  const rotas = rotasListas();
  gavetaDias(chip => {
    if(chip==='Hoje'){
      const l = listaClientes(rotas);
      return {tit:'Visitas de hoje', sub:`${l.length} clientes · ${P.DIA_SEMANA}, semana N°${P.SEMANA_NUM} (${P.SEMANA_TIPO})`,
              html:itensGaveta(l, 'Nenhuma visita agendada.')};
    }
    const l = doRoster(rotas, chip);
    return {tit:'Clientes da base', sub:`${l.length} clientes ${chip==='Todos' ? 'na base' : 'com visita na '+chip}`,
            html:itensGaveta(l, 'Ninguém neste filtro.', true)};
  });
}
/* rs/rot (Mapa por unidade da Executiva): a gaveta só com as rotas da unidade (as das listas de clientes) e o código dela no
   título (o Mapa abre a gaveta em "Todos": a célula dele é o sem compra do mês). Sem eles (cards, KPI, prioridades), como
   sempre. */
function abreSemCompra(rs, rot){
  const un = Array.isArray(rs) ? rs : null, rotas = un ? rotasListas().filter(r=>un.includes(r)) : rotasListas();
  const sx = un && typeof rot==='string' && rot ? ` · ${rot}` : '';
  if(!P.FONTES.venda){
    abre('Sem compra hoje','',
      `<div class="vazio">Depende da planilha de venda do dia.</div>`); return;
  }
  const hoje = () => {
    const out=[];
    rotas.forEach(r=>{
      const ids=new Set(SEM_COMPRA_HOJE[r]||[]);
      (CLIENTES_HOJE[r]||[]).forEach(c=>{if(ids.has(c[0])) out.push([r,c]);});
    });
    porNome(out);
    const vis = rotas.reduce((a,r)=>a+(VISITAS_DIA.geral[r]||0),0);
    return {tit:'Sem compra hoje' + sx, sub:`${out.length} de ${vis} clientes agendados · nenhum faturamento no mês`,
            html:itensGaveta(out, 'Todo mundo já comprou.')};
  };
  const MES = P.SEM_COMPRA_MES;
  if(!MES){ const g = hoje(); abre(g.tit, g.sub, g.html); return; }     // payload antigo: só o "Hoje"
  gavetaDias(chip => {
    if(chip==='Hoje') return hoje();
    const l = doRoster(rotas, chip, r => MES[r]);
    const de = rotas.reduce((a,r)=>a+(CLIENT_ROSTER[r]||[]).filter(c=>noDia(c, chip)).length, 0);
    return {tit:'Sem compra' + sx, sub:`${l.length} de ${de} clientes ${chip==='Todos' ? 'da base' : 'com visita na '+chip}`+
              ' · nenhum faturamento no mês',
            html:itensGaveta(l, chip==='Todos' ? 'Todo mundo já comprou.' : 'Ninguém neste filtro.', true)};
  });
}
clicavel($('cBase'), abreBase);
clicavel($('cSem'), abreSemCompra);
clicavel($('exBase'), abreBase);
clicavel($('exVis'), abreBase);
clicavel($('exSem'), abreSemCompra);

/* ---------- cascata (gaveta dos cards) ----------
   Uma função para todos os níveis: [gerências ->] supervisões -> rotas -> clientes. O primeiro nível depende do
   filtro: Diretoria = gerências; gerência = supervisões; supervisão = rotas; rota = clientes. Cada linha usa
   agrega() das rotas do grupo, o mesmo número dos cards (nada de tendência recalculada aqui). Nas supervisões
   de uma gerência, a última linha é "Neutraliza" (as rotas Neutraliza juntas; dentro, as rotas e os clientes;
   fora da Venda Zero). As virtuais não têm linha, mas estão no total da gerência: uma nota discreta no fim das
   supervisões mostra só a Meta e o Real delas (sem rotas nem clientes), e linhas + nota = card.
   Ordem fixa, pelo código (não pelos números, também no fechamento): gerências na ordem de GC_NOMES/GC_ATIVAS;
   supervisões e rotas em ordem natural (ordemNatural), com a "Neutraliza" sempre por último. Clientes: volume
   pela Dif. Abs (mais negativo primeiro); cobertura e Venda Zero como antes. */
const VOLTAR = {gc:'← Gerências', sv:'← Supervisões', rota:'← Rotas'};
let CASC = null;     // {k, inc?, pilha:[{nivel, chave, gc, rotas, nome}], ord:{col: '' (código) | 'pct' | 'dif' | 'onl', dir: -1 | 1}}

// primeiro nível da cascata pelo filtro: Diretoria = gerências; gerência = supervisões; supervisão = rotas; rota = clientes
function ctxInicial(){
  if(acimaAtivo()) return ACESSO.perfil==='gc' ? {nivel:'gc', chave:'', rotas:rotasAtuais(), nome:'Diretoria'} : ctxGerencia(ACESSO.gc);
  if(sel.modo==='dir' && !sel.dgc) return {nivel:'gc', chave:'', rotas:rotasAtuais(), nome:'Diretoria'};
  if(sel.modo==='dir') return ctxGerencia(sel.dgc);     // uma gerência no filtro: como na Gerência
  if(sel.rota) return {nivel:'cli', chave:sel.rota, gc:sel.gc, rotas:[sel.rota], nome:'Rota '+sel.rota};
  if(sel.sv===SV_NEUTRA) return ctxNeutraliza(sel.gc);
  if(sel.sv) return {nivel:'rota', chave:sel.sv, gc:sel.gc, rotas:rotasNormais(sel.gc, sel.sv), nome:rotuloSv(sel.sv)};
  return ctxGerencia(sel.gc);
}

function abreIndicador(k){
  const b = agrega(rotasAtuais()).ind[k];
  if(!b || b.unavailable) return;
  CASC = {k, pilha:[ctxInicial()], ord:{col:'', dir:-1}};
  abre('', '', '');
  if(k!=='VENDAZERO') $('drw').dataset.casc = '';     // a Venda Zero fica com a gaveta de sempre
  pintaCascata();
}

const nRotas = rs => `${rs.length} rota${rs.length>1?'s':''}`;
// nível das supervisões de uma gerência (cards da Gerência ou linha de gerência da Diretoria)
const ctxGerencia = gc => ({nivel:'sv', chave:gc, gc, rotas:rotasDe(gc,''), nome:rotuloGc(gc)});
// nível das rotas Neutraliza de uma gerência (linha "Neutraliza" da cascata ou filtro de supervisão "Neutraliza")
// (num grupo, uma linha só com as Neutraliza das duas gerências)
const ctxNeutraliza = gc => ({nivel:'rota', chave:SV_NEUTRA, gc, rotas:rotasNeutraliza(gc),
  nome:`${SV_NEUTRA} · ${membrosGc(gc).join(' + ')}`});

// grupos do nível (cada um com as rotas que somam e o contexto do nível de baixo). cascata = aberta pela cascata da
// Diretoria (pintaCascata): a gerência abre direto a lista de clientes dela (GC > Clientes), em todas as abas; a Executiva
// (unidadesExec) continua recebendo as supervisões como filho
function gruposDo(ctx, k, cascata){
  if(ctx.nivel==='gc') return todasGcs().map(g=>{
    const rs = rotasDe(g,'');
    return {nome:rotuloGc(g), rotas:rs, off:!DATA[g],
      info: DATA[g] ? `${svsVisiveis(g).length} supervisões · ${rs.filter(r=>!ehVirtual(r)).length} rotas` : 'sem dados',
      filho: cascata ? {nivel:'cli', chave:g, gc:g, rotas:rs, nome:rotuloGc(g)} : ctxGerencia(g)};
  });
  if(ctx.nivel==='sv'){
    const grupos = svsEmOrdem(ctx.gc).map(s=>{
      const rs = rotasNormais(ctx.gc, s);
      return {nome:rotuloSv(s), rotas:rs, info:nRotas(rs), filho:{nivel:'rota', chave:s, gc:ctx.gc, rotas:rs, nome:rotuloSv(s)}};
    });
    // "Neutraliza": as rotas Neutraliza da gerência numa linha só, sempre a última (fora da Venda Zero)
    const n = ctxNeutraliza(ctx.gc);
    if(n.rotas.length && k!=='VENDAZERO') grupos.push({nome:SV_NEUTRA, rotas:n.rotas, info:nRotas(n.rotas), fim:true, filho:n});
    return grupos;
  }
  return ctx.rotas.filter(r=>!ehVirtual(r)).sort(ordemNatural).map(r=>{
    const d = nodo(ctx.gc, r);
    return {nome:'Rota '+r, rotas:[r], info:`${titulo(d.consultor)} · ${d.baseTotal} clientes`,
      filho:{nivel:'cli', chave:r, gc:ctx.gc, rotas:[r], nome:'Rota '+r}};
  });
}

// rotas virtuais da gerência: sem linha, rota ou cliente; só a Meta e o Real, para a conta das linhas fechar com o card.
// Os clientes em rotas EV* (rota oculta, sem meta) têm nota própria, só com o Real (volume e cobertura, também no
// Todos a Bordo).
function notaVirtuais(k, gc, inc){
  const f = ehVolume(k) ? fmt0 : fmtN;
  const nota = (rs, texto) => {
    const b = rs.length ? agrega(rs).ind[k] : null;
    if(!b || b.unavailable) return '';
    return `<div class="cNota" data-meta="${b.meta}" data-real="${b.real}">${texto(b)}</div>`;
  };
  const todas = rotasDe(gc, '').filter(r=>ehVirtual(r) && (!inc || temItemInc(k, r) || ehEventual(r)));
  return nota(todas.filter(r=>!ehEventual(r)), b => `Inclui rotas virtuais: Meta ${f(b.meta)} · Real ${f(b.real)}`)
    + nota(todas.filter(ehEventual), b => `Inclui clientes de rotas eventuais (EV*): Real ${f(b.real)}`);
}

// números de uma linha: os mesmos de agrega()/caixaOnline() do card
function metricas(k, rotas){
  const b = agrega(rotas).ind[k];
  if(!b || b.unavailable) return null;
  const fech = !!P.FECHAMENTO, soma = (obj, r) => (((ONLINE && ONLINE[obj]) || {})[r] || {})[k] || 0;
  if(k==='VENDAZERO') return {b, onl:b.revertidoHoje, md:null, dir:b.pct};
  if(ehVolume(k)){
    const onl = rotas.reduce((a,r)=>a+soma('volume', r),0);
    return {b, onl, md:fech ? null : b.metaDia, dir:fech ? b.pctReal : b.pctTendencia, ro:realOnline(k, rotas, b, onl)};
  }
  return {b, onl:rotas.reduce((a,r)=>a+soma('rotas', r),0), md:fech ? null : NUCLEO.metaDiaCobertura(b, P.TOTAL_DIAS_UTEIS), dir:b.pct,
          ro:realOnline(k, rotas, b)};
}

// caixa do Online da linha (a mesma regra da caixa do card): número e "meta do dia" / "Meta batida!" / "revertidos hoje"
function meioLinha(m, k){
  const {b, onl, md} = m, f = ehVolume(k) ? fmt0 : fmtN;
  if(k==='VENDAZERO') return `<span class="cOn ok">${fmtN(onl)}</span><small>revertidos hoje</small>`;
  // volume: meta do dia da linha <= 0; cobertura: Real >= Meta do mês (fora do fechamento)
  if(ehVolume(k) && md!=null && semDiaUtil())   // dia não útil: sem meta do dia, caixa neutra
    return `<span class="cOn nd">${f(onl)}</span><small>${rotuloSemMetaDia()}</small>`;
  const batida = ehVolume(k) ? metaBatida(md) : md!=null && coberturaBatida(b);
  const cor = md==null ? 'nd' : (batida || onl>=md ? 'ok' : 'no');
  return `<span class="cOn ${cor}">${f(onl)}</span><small>${md==null ? (P.FECHAMENTO ? 'online hoje' : 'meta do dia —')
                                                        : batida ? META_BATIDA : 'meta do dia '+f(md)}</small>`;
}

function linhaGrupo(g, m, k, i){
  if(!m) return `<div class="cLin off"><div class="cNome"><b>${esc(g.nome)}</b><small>${esc(g.info)}</small></div>
    <div class="cInd">${g.off ? 'sem dados' : 'indisponível'}</div></div>`;
  if(k!=='VENDAZERO') return linhaCascata(g, m, k, i);
  // Venda Zero: a linha de sempre (Meta e Real | revertidos hoje | %)
  const {b, dir} = m;
  return `<div class="cLin ${b.onPace?'ok':'no'}" role="button" tabindex="0" data-i="${i}"
      data-meta="${b.meta}" data-real="${b.real}" data-dir="${dir==null?'':dir}">
    <div class="cNome"><b>${esc(g.nome)}</b><small>${esc(g.info)}</small></div>
    <div class="cEsq"><span>Meta ${fmtN(b.meta)}</span><span>Real ${fmtN(b.real)}</span></div>
    <div class="cMeio">${meioLinha(m, k)}</div>
    <div class="cDir"><b>${dir==null?'—':dir+'%'}</b><small>do mês</small></div></div>`;
}

/* Linha da cascata (Etapa 3 do pacote v3; todas as abas menos a Venda Zero): Nome (+ selo) | Meta · Real | Real + Online |
   % | Dif | Online · meta do dia. % = o de sempre (volume: tendência, no fechamento o realizado; coberturas: Real ÷ Meta),
   cor pelo onPace. Dif = Real + online − Meta (realOnline), embaixo "x% da meta com online". Selo "✓ META BATIDA" e
   fundo verde-claro com linhaBatida. Online · meta do dia: a caixa de sempre (meioLinha).
   Coluna "Real + Online" (10/11/2026; só mostra o número que a linha já calcula, nada muda de valor): é o MESMO ro da
   realOnline() que a Dif usa, publicado em data-ro, formatado com fmt0 (volume = Real + online de hoje; coberturas e Todos
   a Bordo = clientes distintos no Real ou no online). Sem online (fechamento, sem online.json) mostra o Real faturado com
   o texto de apoio da Dif ("sem online" / "sem online no fechamento"). No PC é a 3ª coluna; no celular, a linha logo abaixo
   da caixa "Meta · Real" (o rótulo vem do CSS, ::before: o número aparece uma vez só no HTML). */
function linhaCascata(g, m, k, i){
  const {b, onl, dir, ro} = m, vol = ehVolume(k), f = vol ? fmt0 : fmtN, fech = !!P.FECHAMENTO;
  const bat = linhaBatida(b, ro), v = ro==null ? null : difMostrada(k, ro - b.meta);
  const pctRo = ro!=null && b.meta > 0 ? Math.round(ro / b.meta * 100) : null;
  const semOnl = fech ? 'sem online no fechamento' : 'sem online';
  const sub = ro==null ? semOnl : pctRo==null ? 'sem meta' : `${pctRo}% da meta com online`;
  const rot = vol ? (fech ? 'realizado' : 'tendência') : 'real da meta';
  return `<div class="cLin v3 ${b.onPace?'ok':'no'}${bat?' bat':''}" role="button" tabindex="0" data-i="${i}"
      data-meta="${b.meta}" data-real="${b.real}" data-dir="${dir==null?'':dir}" data-onl="${onl}"
      data-ro="${ro==null?'':ro}" data-dif="${ro==null?'':ro-b.meta}" data-bat="${bat?1:0}">
    <div class="cNome"><div class="cNomeL"><b>${esc(g.nome)}</b>${bat?' <span class="cSelo">✓ Meta batida</span>':''}</div><small>${esc(g.info)}</small></div>
    <div class="cEsq"><span>Meta ${f(b.meta)}</span><span>Real ${f(b.real)}</span></div>
    <div class="cRo"><span>${ro==null ? f(b.real) : fmt0(ro)}</span>${ro==null ? `<small>${semOnl}</small>` : ''}</div>
    <div class="cPct"><b>${dir==null?'—':dir+'%'}</b><small>${rot}</small></div>
    <div class="cDif ${v==null?'nd':v>=0?'pos':'neg'}"><b>${v==null?'—':sinal(k, v)}</b><small>${sub}</small></div>
    <div class="cMeio">${meioLinha(m, k)}</div></div>`;
}

/* Ordenação da cascata (opção do usuário; o padrão é a ordem do código de gruposDo): % (data-dir), Dif (Real + online −
   Meta) ou Online, do maior para o menor; 2º clique inverte; o título da 1ª coluna (chip "Código") volta ao código.
   Em qualquer ordem, "Neutraliza" e os grupos sem dados ficam no fim (depois dos sem valor), na ordem do código. Vale
   enquanto a gaveta estiver aberta (CASC.ord). Venda Zero: sem ordenação. */
const VAL_ORDEM = {pct: m=>m.dir, dif: m=>m.ro==null ? null : m.ro - m.b.meta, onl: m=>m.onl};
function ordenaGrupos(xs, ord){
  if(!ord.col) return xs;
  const val = x => x.m ? VAL_ORDEM[ord.col](x.m) : null;
  const faixa = x => !x.m || x.g.fim ? 2 : val(x)==null ? 1 : 0;
  return xs.slice().sort((a, b)=> faixa(a) - faixa(b) || (faixa(a)===0 ? (val(a) - val(b)) * ord.dir : 0) || a.i - b.i);
}
const NIVEL_CASC = {gc:'Gerência', sv:'Supervisão', rota:'Rota'};
/* cabeçalho de colunas (PC, >= 1000 px) e chips "Ordenar:" (celular); o CSS mostra um ou outro. "Meta · Real" e
   "Real + Online" são rótulos (span), não botões: a ordenação continua com as quatro chaves ('', pct, dif, onl). */
function ordemCascata(k, nivel, volPb){
  const o = CASC.ord, seta = c => o.col===c && c ? ` <span class="cSeta" aria-hidden="true">${o.dir<0 ? '↓' : '↑'}</span>` : '';
  const pct = (volPb==null ? ehVolume(k) : volPb) ? (P.FECHAMENTO ? '% realizado' : '% tendência') : '% real da meta';
  // título ativo (com a seta) em --vermelho2; o da 1ª coluna (ordem do código, o padrão) não ganha destaque
  const bt = (c, txt) => `<button type="button" class="cOrdB${c && o.col===c?' on':''}" data-o="${c}" aria-pressed="${o.col===c}">${txt}${seta(c)}</button>`;
  const ch = (c, txt) => `<button type="button" class="fchip${o.col===c?' on':''}" data-o="${c}" aria-pressed="${o.col===c}">${txt}${seta(c)}</button>`;
  return `<div class="cOrd v3" role="group" aria-label="Ordenar">${bt('', NIVEL_CASC[nivel] || 'Nome')}<span>Meta · Real</span>`+
    `<span>Real + Online</span>${bt('pct', pct)}${bt('dif', 'Dif')}${bt('onl', 'Online · meta do dia')}</div>`+
    `<div class="cOrdCh v3" role="group" aria-label="Ordenar"><span class="cOrdL">Ordenar:</span>`+
    `${ch('', 'Código')}${ch('pct', '%')}${ch('dif', 'Dif')}${ch('onl', 'Online')}</div>`;
}

// subtítulo da gaveta (número do card do nível)
function resumoInd(k, b){
  if(!b || b.unavailable) return 'indisponível';
  if(k==='VENDAZERO') return `${fmtN(b.real)} equipamentos zerados · ${b.gap>0? `${b.gap} para reverter` : 'no ritmo'}`+
    ` · ${b.revertidoHoje} revertidos hoje`;
  if(ehVolume(k)) return `Meta ${fmt0(b.meta)} · Real ${fmt0(b.real)} · `+
    (P.FECHAMENTO ? `${b.pctReal==null?'—':b.pctReal+'%'} realizado` : `tendência ${b.pctTendencia==null?'—':b.pctTendencia+'%'}`);
  const nota = (k==='KS TT') ? ' · lista restrita a bares, lanchonetes, restaurantes e padarias' : '';
  return `Meta ${fmtN(b.meta)} · Real ${fmtN(b.real)} · ${b.gap>0?`faltam ${b.gap} para o ritmo de hoje`:'no ritmo'}${nota}`;
}

function pintaCascata(){
  const {k, pilha, inc} = CASC, ctx = pilha[pilha.length-1];
  // aba Todos a Bordo (inc): os números são os do ICS GC, só com as rotas que somam no item no escopo aberto
  // (rotasInc do contexto: cada linha soma a parte dela, inclusive a rota de meta 0 com o Real; PN-50)
  const somaInc = inc ? new Set(rotasInc(k, ctx.rotas)) : null;
  const doItem = rotas => inc ? rotas.filter(r=>somaInc.has(r)) : rotas;
  $('dTit').textContent = `${rotuloInd(k)} · ${ctx.nome}`;
  $('dSub').textContent = resumoInd(k, agrega(doItem(ctx.rotas)).ind[k]);
  const volta = pilha.length>1 ? `<button class="cVolta" id="cVolta">${VOLTAR[pilha[pilha.length-2].nivel]}</button>` : '';
  if(ctx.nivel==='cli'){
    $('dCorpo').innerHTML = volta + '<div id="dLista"></div>';
    // listas de clientes: sem virtuais e sem ocultas (na AT, tudo); no Todos a Bordo, só as rotas com o item disponível
    const rotas = ctx.rotas.filter(r=>!ehVirtual(r) && !ehOculta(rotaSv(ctx.gc, r)) && (!inc || temItemInc(k, r)));
    if(ehVolume(k)) listaVolume(k, rotas);
    else if(k==='VENDAZERO') listaVendaZero(rotas);
    else listaCobertura(k, rotas);
  } else {
    // na ordem de gruposDo (pelo código; a "Neutraliza" por último), sem reordenar pelos números. No Todos a Bordo,
    // só os grupos com rota com meta do item
    let gs = gruposDo(ctx, k, true);
    if(inc) gs = gs.filter(g=>!g.off && doItem(g.rotas).length).map(g=>{
      // escopo misto: quantas rotas do grupo têm meta > 0 (as de meta 0 somam só o Real)
      const vis = g.rotas.filter(r=>!ehVirtual(r)), n = vis.filter(r=>temMetaInc(k, r)).length;
      return {...g, info: vis.length>1 && n<vis.length ? `${g.info} · ${n} com meta` : g.info};
    });
    const grupos = gs.map((g, i)=>({g, i, m: g.off ? null : metricas(k, doItem(g.rotas))}));
    const nota = ctx.nivel!=='sv' ? '' : notaVirtuais(k, ctx.gc, inc);
    // fora da Venda Zero: cabeçalho de colunas / chips de ordenação e a ordem escolhida (padrão: a do código)
    const vz = k==='VENDAZERO', vis = vz ? grupos : ordenaGrupos(grupos, CASC.ord);
    $('dCorpo').innerHTML = volta + (vz || !grupos.length ? '' : ordemCascata(k, ctx.nivel)) +
      `<div class="cLista">${vis.map(x=>linhaGrupo(x.g, x.m, k, x.i)).join('')
      || '<div class="vazio">Nada neste filtro.</div>'}${nota}</div>`;
    $('dCorpo').querySelectorAll('.cLin[data-i]').forEach(el=>clicavel(el, ()=>{
      pilha.push(grupos[Number(el.dataset.i)].g.filho); pintaCascata();
    }));
    $('dCorpo').querySelectorAll('[data-o]').forEach(el=>el.onclick=()=>{
      const c = el.dataset.o, o = CASC.ord, chip = el.classList.contains('fchip');
      if(!c){ o.col = ''; o.dir = -1; } else if(o.col===c) o.dir = -o.dir; else { o.col = c; o.dir = -1; }
      pintaCascata();
      const de = $('dCorpo').querySelector(`${chip ? '.fchip' : '.cOrdB'}[data-o="${c}"]`);
      if(de) de.focus({preventScroll:true});
    });
  }
  if($('cVolta')) $('cVolta').onclick = () => { pilha.pop(); pintaCascata(); };
  $('dCorpo').scrollTop = 0;
}

/* Clientes de volume: Meta (META_NEG do cliente), Real (SÓ o faturado do mês, VOLUME_CLIENTE), Online (volume online de
   hoje do cliente; "—" no fechamento), Dif. Abs ((Real + Online) − Meta) e % ((Real + Online) ÷ Meta), estes dois de
   blocoVolCliente (como antes), do mais negativo para o mais positivo; sem tendência; sem quem não tem meta.
   Barra de dias das coberturas (noDia), padrão "Todos" (a lista inteira, como antes).
   op (só a gaveta "Clientes"; a cascata não passa): {chip, q, aoDia} = o dia de partida, a busca (buscaCasa, antes do
   limite) e quem guarda o dia escolhido. Vale também para listaVendaZero e listaCobertura. */
function listaVolume(k, rotas, op){
  const LIM = CONFIG.LIMITE_LISTA, lin = [], fech = !!P.FECHAMENTO;
  rotas.forEach(r=>{
    const i = volDaRota(r).indexOf(k);
    if(i<0) return;
    (CLIENT_ROSTER[r]||[]).forEach(c=>{
      const bl = blocoVolCliente(r, c[0], i, k);
      if(bl) lin.push({r, c, meta:bl[0], fat:P.VOLUME_CLIENTE[r][c[0]][i][1], onl:fech ? null : volCliOnline(r, c[0], k),
                       dif:bl[1]-bl[0], pct:bl[2]});
    });
  });
  lin.sort((a,b)=>a.dif-b.dif);
  const fmt1 = n => n.toLocaleString('pt-BR', {minimumFractionDigits:1, maximumFractionDigits:1});
  const cab = `<div class="cCab v3"><span class="cCabN">Cliente</span><span>Meta</span><span>Real</span><span>Online</span>
      <span title="(Real + Online) − Meta">Dif. Abs</span><span title="(Real + Online) ÷ Meta">%</span></div>`;
  const cli = x => `<div class="cCli v3" data-dif="${x.dif}" data-meta="${x.meta}" data-real="${x.fat}" data-onl="${x.onl==null?'':x.onl}">
      <div class="cCliN"><div class="nm">${esc(x.c[1])}</div>
      <div class="sb">${esc(SEGS[x.c[2]]||'—')} · rota ${esc(x.r)}</div></div>
      <span>${fmt1(x.meta)}</span><span>${fmt1(x.fat)}</span>
      <span class="${x.onl>0?'onl':'onl0'}">${x.onl==null ? '—' : fmt1(x.onl)}</span>
      <span class="${x.dif>=0?'pos':'neg'}">${x.dif>0?'+':''}${fmt1(x.dif)}</span><span>${x.pct}%</span></div>`;
  let chip = (op && op.chip) || 'Todos';
  const casa = buscaCasa(op && op.q);
  const pinta = () => {
    const vis = lin.filter(x=>noDia(x.c, chip) && casa(x.c[0], x.c[1]));
    $('dLista').innerHTML = chipsHtml(chip) + (vis.length ? cab + vis.slice(0, LIM).map(cli).join('') +
      (vis.length>LIM ? `<div class="vazio">+ ${vis.length-LIM} clientes — filtre por rota para ver todos.</div>` : '')
      : `<div class="vazio">${lin.length ? 'Ninguém neste filtro.' : 'Nenhum cliente com meta neste agrupador.'}</div>`);
    $('dLista').querySelectorAll('.dchip').forEach(el=>el.onclick=()=>{chip=el.dataset.d;aoDia(op, chip);pinta();});
  };
  pinta();
}

function listaVendaZero(rotas, op){
  const LIM = CONFIG.LIMITE_LISTA, equip = [];
  rotas.forEach(r=>(VENDAZERO_CLIENTES[r]||[]).forEach(e=>equip.push([r,e])));
  let chip=(op && op.chip) || 'Todos';
  const casa = buscaCasa(op && op.q);
  const pinta=()=>{
    const vis = equip.filter(([r,e])=> (chip==='Todos' ||
      (chip==='Hoje' ? e.hoje===1 : (e.dia||'').startsWith(chip))) && casa(e.pv, e.nome))
      .sort((a,b)=>b[1].vdz-a[1].vdz);
    $('dLista').innerHTML = chipsHtml(chip) +
      (vis.length? vis.slice(0,LIM).map(([r,e])=>`<div class="item ${e.revertido?'riscado':''}"><div>
          <div class="nm">${esc(e.nome)}${e.revertido?' <span class="tagOnline">Revertido</span>':''}</div>
          <div class="sb">${esc(e.tipo)} · rota ${esc(r)} · ${esc(e.dia||'sem agenda')}</div></div>
          <div class="bd">${e.vdz} geladeira${e.vdz>1?'s':''}</div></div>`).join('')
               : `<div class="vazio">Ninguém neste filtro.</div>`) +
      (vis.length>LIM? `<div class="vazio">+ ${vis.length-LIM} equipamentos — filtre por rota para ver todos.</div>`:'');
    $('dLista').querySelectorAll('.dchip').forEach(el=>el.onclick=()=>{chip=el.dataset.d;aoDia(op, chip);pinta();});
  };
  pinta();
}

// cobertura: quem ainda falta comprar o indicador (KS TT só nos segmentos elegíveis)
function listaCobertura(k, rotas, op){
  const LIM = CONFIG.LIMITE_LISTA, todos = [];
  // op.cob(r) / op.onl(r): de onde vêm os que já compraram e os pedidos de hoje (Prêmia Band: COBERTOS_CADERNO e
  // itensCaderno.clientes); sem eles, COBERTOS e o online.json do painel, como sempre
  const cobDe = op && op.cob ? op.cob : r => ((COBERTOS[r]||{})[k])||[], onlDe = op && op.onl ? op.onl : r => onlineIds(r,k);
  rotas.forEach(r => {
    const ja = new Set(cobDe(r));
    (CLIENT_ROSTER[r]||[]).forEach(c=>{
      if(k==='KS TT' && !ehKstt(c)) return;
      if(P.FONTES.venda && ja.has(c[0])) return;      // já comprou este indicador
      todos.push([r,c]);
    });
  });
  let chip = (op && op.chip) || 'Hoje';
  const casa = buscaCasa(op && op.q), l1 = listaL1();
  const pinta = () => {
    const vis = porNome(todos.filter(([r,c]) => noDia(c, chip) && casa(c[0], c[1])));    // "Hoje" respeita a paridade da semana
    $('dLista').innerHTML = chipsHtml(chip) +
      (vis.length? vis.slice(0,LIM).map(([r,c])=>l1 ? itemL1(r,c,onlDe(r).includes(c[0])) : itemHtml(r,c,null,onlDe(r).includes(c[0]))).join('')
                 : `<div class="vazio">Ninguém neste filtro.</div>`) +
      (vis.length>LIM? `<div class="vazio">+ ${vis.length-LIM} clientes — filtre por rota para ver todos.</div>`:'');
    $('dLista').querySelectorAll('.dchip').forEach(el=>el.onclick=()=>{chip=el.dataset.d;aoDia(op, chip);pinta();});
  };
  pinta();
}
// busca da gaveta "Clientes": sem acento e sem diferença de maiúsculas, o nome ou o PV contém o texto; sem texto (e na
// cascata, sem op), todos
const semAcento = v => String(v==null?'':v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function buscaCasa(q){
  const t = semAcento(q).trim();
  return t ? (pv, nome) => semAcento(nome).includes(t) || String(pv).includes(t) : () => true;
}
const aoDia = (op, chip) => { if(op && op.aoDia) op.aoDia(chip); };

/* ---------- aba Todos a Bordo (chave INCENTIVO): campanha "Todos a Bordo 3.0" (cobertura de cervejas) ----------
   Itens = GROUPS.INCENTIVO do payload, na ordem da aba (CERVEJAS e CERVEJAS 600ML RETORNAVEL são os do ICS; INC
   HEINEKEN, INC EISENBAHN 600ML e INC HEINEKEN 600ML só existem aqui). O escopo tem o item se alguma rota dele tem meta
   (indicador disponível e meta > 0; as BARRACUDA não têm meta de Heineken). Aí o item soma, como o ICS, todas as rotas
   do escopo com o item disponível: as de meta > 0, as de meta 0 com o Real (linha de meta com META_COBERTURA 0; PN-50,
   11/11/2026) e a rota oculta dos clientes em rotas EV* com cliente coberto no item (meta 0, só o Real; decisão de
   26/10/2026). Rota sem linha de meta do item fica fora de todas as somas e listas dele. Card, números e cascata são os do ICS GC (linha(), agrega(), metricas(),
   listaCobertura()): Meta, Real, Diferença, % = Real / Meta com a régua do ritmo, oportunidades do dia e a caixa do
   Online.
   Escopo sem meta do item: "Exclusivo portfólio Full" (Heineken e Heineken - 600ml) ou "Sem meta".
   CONFIG.INCENTIVO_ATIVO = false ou payload sem GROUPS.INCENTIVO: aba oculta. */
const INC_SO_FULL = ['INC HEINEKEN', 'INC HEINEKEN 600ML'];
const incentivoAtivo = () => CONFIG.INCENTIVO_ATIVO !== false && !!(GROUPS && GROUPS.INCENTIVO);
const itensInc = () => (GROUPS && GROUPS.INCENTIVO) || [];
const msgSemMetaInc = k => INC_SO_FULL.includes(k) ? 'Exclusivo portfólio Full' : 'Sem meta';
const indInc = (k, r) => ((nodo(sel.gc, r) || {}).indicators || {})[k];
// rota com meta do item: indicador disponível e meta > 0
function temMetaInc(k, r){
  const b = indInc(k, r);
  return !!b && !b.unavailable && b.meta > 0;
}
// item disponível na rota: meta > 0, meta 0 com o Real (linha de meta com META_COBERTURA 0, como no ICS; PN-50) ou a
// oculta das EV* com cliente coberto no item. Rota sem linha de meta do item: indisponível
const temItemInc = (k, r) => !(indInc(k, r) || {unavailable:true}).unavailable;
// rotas que somam no item: todas as rotas com o item disponível (meta > 0, meta 0 com o Real — PN-50 — e a oculta
// das EV* com cliente coberto). NÃO há mais o portão de "o escopo precisa de alguma rota com meta > 0": o Todos a
// Bordo segue o ICS GC (R-INC-01, decisão da Karen de 24/11/2026, PN-68). Quando o item está INDISPONÍVEL em todas
// as rotas do escopo, este filtro devolve [] sozinho e o "Exclusivo portfólio Full" / "Sem meta" continua aparecendo.
const rotasInc = (k, rotas) => rotas.filter(r=>temItemInc(k, r));

// card do item: o mesmo do ICS GC, só com as rotas com meta dele
function cardIncItem(k, rotas, rot){
  const rs = rotasInc(k, rotas), outro = rot && rot!==rotuloInd(k);
  if(!rs.length) return `<div class="ind off" data-inc-off="${esc(k)}"><div class="tit">${esc(rot || rotuloInd(k))}</div>
    <div class="semdado">${msgSemMetaInc(k)}</div></div>`;
  return linha(k, agrega(rs).ind[k], rs, outro ? {bateu:true, rot} : {bateu:true});
}
// cascata do item: a do ICS GC (primeiro nível pelo filtro), só com as rotas com meta dele
function abreIncentivo(k){
  if(!rotasInc(k, rotasAtuais()).length) return;
  CASC = {k, inc:true, pilha:[ctxInicial()], ord:{col:'', dir:-1}};
  abre('', '', '');
  $('drw').dataset.casc = '';
  pintaCascata();
}

/* ---------- aba Prêmia Band (chave PREMIA; KO, 09/12/2026) ----------
   Itens = os do programa PREMIA BAND da planilha de segmentação (caderno_planilha_cv.js, cargo CONSULTOR, e
   caderno_planilha.js, cargo SUPERVISOR: as duas listas são iguais; o GERENTE COMERCIAL não tem o programa), na ordem
   da planilha, um card por par (fonte, chave). NENHUMA conta nova:
   - fonte 'ind' (KS TT): o MESMO indicador do ICS GC (agrega().ind[k]), com o card do ICS (linha()): online,
     oportunidades, cascata até os clientes e o botão Clientes, como CERVEJAS no Todos a Bordo (R-INC-01);
   - fontes 'itv'/'itc'/'itf' (chave CADERNO_ITENS, IND_VOL/IND_COB/IND_FAT, posição sempre pelo NOME): a soma das rotas
     do escopo que têm o item (null não soma e não vira 0), pela MESMA conta do NUCLEO.agrega (agregaPb monta nós com
     esses números e chama o NUCLEO.agrega: % Real ÷ Meta e a régua do PACE_ONTEM_PCT, o gap da R-COB-06; volume com a
     tendência e a meta do dia, R-MES-08 no fechamento), como o blocoItem do Caderno. Online, oportunidades e lista de
     clientes (Etapa B, KO, 09/12/2026): ver "online de hoje dos itens da chave" logo abaixo.
   Rota com o item = o item existe na rota (KS TT: o indicador disponível; os outros: o par não nulo da chave). A chave
   NÃO separa mista e segmentada (os itens de volume vêm em quase todas as rotas): o escopo soma TODAS as rotas com o item,
   como o Caderno soma a folha — premissa declarada no PR. "· n rotas" quando nem todas as rotas do escopo têm o item.
   Sem CADERNO_ITENS: a aba não aparece (no fechamento, aparece com "Indisponível no fechamento"). */
const PREMIA = 'PREMIA';
const PB_FONTES = {itv:{tab:'IND_VOL', campo:'v'}, itc:{tab:'IND_COB', campo:'c'}, itf:{tab:'IND_FAT', campo:'f'}};
const ROT_ABA_PB = {'REFRI SS':'Refri SS', 'REFRI SABORES ZERO':'Refri Sabores Zero', 'SUCOS':'Sucos', 'POWERADE':'Powerade',
  'ARTD KO':'Artd KO', 'SPRITE INDIVIDUAL':'Sprite Individual',
  // itens das outras abas que seguem a planilha (itens por segmento, KO 09/12/2026): o nome da chave, nunca a grafia
  // da linha da planilha ('DV FRUT', 'EISENBANH ESTILOS')
  'SABORES TT':'Sabores TT', 'REFRI ZERO':'Refri Zero', 'SOL':'Sol', 'EISENBAHN':'Eisenbahn', 'MONSTER':'Monster',
  'DEL VALLE FRUT':'Del Valle Frut', 'SPRITE':'Sprite', 'KAPO':'Kapo', 'EISENBAHN ESTILOS':'Eisenbahn Estilos',
  'ARTD 3 SKUS':'Artd 3 SKUs', 'REFRI RETORNAVEIS':'Refri Retornáveis', 'APERITIVO':'Aperitivo'};
let _pbP = null, _pbNos = null;

/* ---------- itens por SEGMENTO nas abas ICS GC, Novos Negócios, Todos a Bordo e Prêmia Band (KO, 09/12/2026) ----------
   Os cards de volume e de cobertura dessas quatro abas seguem a planilha de segmentação (a MESMA fonte do Caderno,
   R-BO-08: caderno_planilha.js, cargos GERENTE COMERCIAL / SUPERVISOR / TODOS, e caderno_planilha_cv.js, cargo CONSULTOR;
   as listas de um programa x segmento são iguais nos três cargos), com os itens que ela dá para o programa da aba
   (PROG_ABA) e o segmento do escopo:
   - ICS GC: vale o segmento da GERÊNCIA, em todos os níveis abaixo dela (a supervisão segmentada de uma gerência mista
     mostra os itens da mista);
   - incentivos (Novos Negócios, Todos a Bordo, Prêmia Band): vale o segmento das ROTAS da unidade (ajuste 2 do #93).
     Segmento da rota = segDaRota (escoposRota; sem ele, o da supervisão; sem ele, o da gerência: a premissa do Caderno
     do vendedor); supervisão, gerência, grupo e Diretoria = os segmentos das rotas dela.
   - O SEGMENTO DECIDE SÓ A LISTA; o número do item é SEMPRE o de TODAS as rotas do escopo que têm o item (ajuste 3 do
     #93, decisão da Karen de 09/12/2026: "todos os cards do mesmo item devem bater", em qualquer aba, modo e nível): o
     card soma pela conta de sempre (agrega / rotasInc / rotasPb), a cascata, os Clientes e a lista de clientes são as da
     main, e o mesmo item tem o MESMO número no ICS GC, no Novos Negócios, no Todos a Bordo, na Prêmia Band, na Volume,
     na Executiva, no Resumo, no Back Office e no Caderno.
   - item que não é do segmento do escopo não aparece; Venda Zero e Imperdoáveis (fora da planilha) ficam como hoje.
   Ordem: os itens que já estavam na aba (GROUPS) na posição de sempre e, depois, os outros na ordem da planilha. Item de
   volume com o mesmo nome de outro card da lista ganha " · volume" (ex.: Eisenbahn · volume).
   Sem a planilha (ou escopo fora dela): itensAba() = null e a aba fica como antes. */
const PROG_ABA = {ICS_GC:'ICS GC', NOVOS_NEG:'NOVOS NEGÓCIOS', INCENTIVO:'TODOS A BORDO', PREMIA:'PREMIA BAND'};
const TIPOS_SEG = ['COBERTURA', 'VOLUME', 'FATURAMENTO'];
/* equivalências da planilha por programa (só fonte 'ind'): a linha EISENBAHN do bloco Todos a Bordo é o Eisenbahn 600ml
   (decisão da Karen, 09/12/2026), o card INC EISENBAHN 600ML que a aba já tem: nada de 6º card */
const EQUIV_PROG = {'TODOS A BORDO': {'EISENBAHN':'INC EISENBAHN 600ML'}};
const plSeg = () => typeof CAD_PLANILHA!=='undefined' && CAD_PLANILHA && CAD_PLANILHA.escopos && Array.isArray(CAD_PLANILHA.itens)
  ? CAD_PLANILHA : null;
const plSegCv = () => typeof CAD_PLANILHA_CV!=='undefined' && CAD_PLANILHA_CV && Array.isArray(CAD_PLANILHA_CV.itens) ? CAD_PLANILHA_CV : null;
const segEsc = u => ((plSeg() || {}).escopos || {})[u] || null;
// a planilha tem segmentos de gerência/supervisão (escopos vazio = sem segmento: as abas de antes)
const temEscopos = () => !!plSeg() && Object.keys(plSeg().escopos).length > 0;
// segmento da supervisão (sem ele, o da gerência: a regra do cadSegmento do Caderno)
const segSvPl = (g, s) => segEsc(s) || segEsc(g);
// segmento com que a rota SOMA nos totais dos incentivos: o da supervisão dela (sem ele, o da gerência)
const segSomaRota = r => { const i = ROTA_IDX[r] || []; return segSvPl(i[0], i[1]); };
// segmento da própria rota (escoposRota; sem ele, o da supervisão; sem ele, o da gerência)
const segDaRota = r => ((((plSegCv() || {}).escoposRota) || {})[r] || {}).segmento || segSomaRota(r);
const temSegItem = (d, s) => !!d.segs && (d.segs.has(s) || d.segs.has('TODOS'));
/* Itens PRÓPRIOS de uma gerência num incentivo (pedido do Fernandes, 17/12/2026: "no painel da GC Atacados"): no
   escopo da GERÊNCIA (a Gerência sem supervisão nem rota no filtro, e a Diretoria com ela no filtro) a lista da aba é
   ESTA, no lugar da que o segmento daria pela planilha. Supervisão e rota (também pelo filtro lateral do gerente)
   seguem os itens da planilha, os do supervisor e do consultor; as outras unidades segmentadas também. Mesma forma de item da planilha (fonte 'ind' = indicador do painel, 'itv'/'itc' = CADERNO_ITENS pelo
   NOME); a ordem dos cards segue a regra de sempre (os da aba na posição do GROUPS, depois estes na ordem daqui) e o
   número de cada item é o de todas as rotas do escopo (ajuste 3 do #93). Só o painel: Caderno, tela da rota e
   planilha não mudam. */
const ITENS_GC_ABA = Object.freeze({
  AT: {
    NOVOS_NEG: [
      {item:'PERFETTI TT', tipo:'COBERTURA', fonte:'ind', chave:'PERFETTI TT'},
      {item:'CAMPARI', tipo:'COBERTURA', fonte:'ind', chave:'CAMPARI'},
      {item:'DREHER', tipo:'COBERTURA', fonte:'ind', chave:'DREHER'},
      {item:'APEROL', tipo:'COBERTURA', fonte:'ind', chave:'APEROL'},
      {item:'ARTD KO', tipo:'COBERTURA', fonte:'ind', chave:'ARTD KO'}
    ],
    PREMIA: [
      {item:'MONSTER', tipo:'VOLUME', fonte:'itv', chave:'MONSTER'},
      {item:'REFRI SABORES ZERO', tipo:'VOLUME', fonte:'itv', chave:'REFRI SABORES ZERO'},
      {item:'ARTD KO', tipo:'VOLUME', fonte:'itv', chave:'ARTD KO'},
      {item:'SUCOS', tipo:'VOLUME', fonte:'itv', chave:'SUCOS'}
    ]
  }
});
// os itens próprios da gerência na aba, no formato do itensProg (null = a unidade segue a planilha)
function itensGcAba(a, u){
  const gs = (u && !u.sv && !u.rota && u.gcs) || [];
  const its = gs.length===1 ? ((ITENS_GC_ABA[gs[0]] || {})[a] || null) : null;
  return its ? its.map(l => ({key: l.fonte==='ind' ? l.chave : `PB ${l.fonte} ${l.chave}`, fonte:l.fonte, chave:l.chave,
    tipo:l.tipo, item:l.item, segs:null})) : null;
}
let _segP = null, _segIt = {};
// itens de um programa da planilha: [{key, fonte, chave, tipo, item, segs}] (um por par fonte+chave, com os segmentos em
// que ele aparece); a ordem é a da planilha (a do consultor e depois a de GC/SV, a mesma da Prêmia Band de antes)
function itensProg(prog){
  if(_segP!==P){ _segP = P; _segIt = {}; }
  if(_segIt[prog]) return _segIt[prog];
  const m = new Map();
  for(const l of [...((plSegCv() || {}).itens || []), ...((plSeg() || {}).itens || [])]){
    if(l.programa!==prog || !TIPOS_SEG.includes(l.tipo) || !(l.fonte==='ind' || PB_FONTES[l.fonte])) continue;
    const chave = l.fonte==='ind' ? ((EQUIV_PROG[prog] || {})[l.chave] || l.chave) : l.chave;
    const key = l.fonte==='ind' ? chave : `PB ${l.fonte} ${chave}`;
    if(!m.has(key)) m.set(key, {key, fonte:l.fonte, chave, tipo:l.tipo, item:l.item, segs:new Set()});
    m.get(key).segs.add(l.segmento);
  }
  return (_segIt[prog] = [...m.values()]);
}
function rotItemSeg(d){
  if(d.fonte==='ind') return rotuloInd(d.chave);
  if(d.chave==='B2B') return d.fonte==='itf' ? 'B2B · faturamento (R$)' : 'B2B · clientes';
  return ROT_ABA_PB[d.chave] || titulo(d.item || d.chave);
}
// unidade do escopo atual do painel: {gcs, sv, rota} (a mesma escolha do rotasAtuais, fora o nível acima da Executiva)
function unidAtual(){
  if(sel.modo==='dir') return {gcs:(sel.dgc ? membrosGc(sel.dgc) : gcsComDados()).filter(g=>DATA[g]), sv:'', rota:'', atual:true};
  return {gcs:membrosGc(sel.gc).filter(g=>DATA[g]), sv:sel.sv || '', rota:sel.rota || '', atual:true};
}
// segmentos que decidem os itens da aba na unidade (null = sem planilha ou unidade fora dela), sem o seletor
function segsUnidBruto(a, u){
  if(!plSeg() || !PROG_ABA[a]) return null;
  const lista = xs => { const s = [...new Set(xs.filter(Boolean))]; return s.length ? s : null; };
  const deGc = lista(u.gcs.map(segEsc));
  if(a==='ICS_GC') return deGc;
  if(u.rota) return lista([segDaRota(u.rota)]);
  // planilha sem segmentos de gerência/supervisão (escopos vazio): sem segmento, como antes
  if(u.sv===SV_NEUTRA || !temEscopos()) return deGc;
  // ajuste 2 do #93 (KO, 09/12/2026): os segmentos da unidade são os das ROTAS dela (segDaRota)
  const rs = u.sv ? rotasDe(gcDoSv(u.sv), u.sv) : u.gcs.flatMap(g => rotasDe(g, ''));
  return lista(rs.map(segDaRota)) || deGc;
}
// segmento da PRÓPRIA unidade (padrão do seletor): supervisão = o dela (sem ele, o da gerência); gerência = o dela;
// grupo = o da 1ª gerência; Diretoria "Todas" = Mista
function segProprio(u){
  if(u.sv && u.sv!==SV_NEUTRA) return segSvPl(gcDoSv(u.sv), u.sv);
  if(sel.modo==='dir' && !sel.dgc) return 'MISTA';
  return segEsc(u.gcs[0]);
}
/* Seletor Mista | Segmentada (ajuste do PR #93, KO 09/12/2026): no escopo ATUAL com os dois segmentos (Diretoria "Todas",
   as gerências, grupos e supervisões com rotas dos dois), as quatro abas mostram os itens de UM segmento por vez, o escolhido no
   seletor. Padrão = o segmento da PRÓPRIA unidade (ajuste 2: a SV.AN.1, segmentada, abre em Segmentada; gerência mista,
   grupo e Diretoria em Mista; o ICS GC sempre em Mista). A escolha vale por aba enquanto o escopo (perfil + filtro) não
   muda; outro escopo ou outra entrada voltam ao padrão. No "puxa a média" entram só as unidades com rotas do segmento
   escolhido, medidas só nos itens e nas rotas dele. */
const SEGB_OPC = [['MISTA', 'Mista'], ['SEGMENTADA', 'Segmentada']];
let SEGB = {chave:null, esc:{}};
const chaveSegB = () => [ACESSO ? ACESSO.perfil : '', sel.modo, sel.dgc || '', sel.gc || '', sel.sv || '', sel.rota || ''].join('|');
function escSegB(a){
  const c = chaveSegB();
  if(SEGB.chave!==c) SEGB = {chave:c, esc:{}};
  if(SEGB.esc[a]) return SEGB.esc[a];
  const p = a==='ICS_GC' ? null : segProprio(unidAtual());
  return p==='SEGMENTADA' ? 'SEGMENTADA' : 'MISTA';
}
// a aba tem o seletor no escopo atual: os dois segmentos decidem os itens dela
function temSegB(a = aba){
  if(!PROG_ABA[a] || !P || aba===EXEC) return false;
  const s = segsUnidBruto(a, unidAtual()) || [];
  return s.includes('MISTA') && s.includes('SEGMENTADA');
}
// segmento escolhido no seletor da aba (null = a aba não tem o seletor no escopo atual)
const segEscolhido = (a = aba) => temSegB(a) ? escSegB(a) : null;
function segsUnid(a, u){
  const s = segsUnidBruto(a, u);
  if(u && u.atual && s && s.includes('MISTA') && s.includes('SEGMENTADA')) return [escSegB(a)];
  // unidade de baixo no "puxa a média" com o seletor ligado no escopo: só o segmento escolhido
  if(u && u.esc && s && s.includes(u.esc)) return [u.esc];
  return s;
}
// os itens da aba na unidade (padrão: a aba e o escopo atuais), na ordem dos cards; null = a lista de antes
let _itA = {p:null, m:new Map()};
function itensAba(a = aba, u = unidAtual()){
  if(_itA.p!==P) _itA = {p:P, m:new Map()};
  const ck = u.atual ? [a, chaveSegB(), escSegB(a)].join('#') : null;
  if(ck && _itA.m.has(ck)) return _itA.m.get(ck);
  const r = itensAbaCalc(a, u);
  if(ck) _itA.m.set(ck, r);
  return r;
}
function itensAbaCalc(a, u){
  const prog = PROG_ABA[a], segs = prog ? segsUnid(a, u) : null;
  if(!segs) return null;
  // ICS GC da mista = os cards de HOJE (GROUPS.ICS_GC, todas as rotas, byte a byte a main): a lista de antes
  if(a==='ICS_GC' && segs.length===1 && segs[0]==='MISTA') return null;
  const todos = itensProg(prog);
  if(!todos.length) return null;
  const G = a==='PREMIA' ? [] : ((GROUPS || {})[a] || []), doProg = new Set(todos.map(d=>d.key));
  // fora da planilha (Venda Zero e Imperdoáveis do ICS GC): ficam como hoje, na posição deles
  const fora = G.filter(k=>!doProg.has(k)).map(k=>({key:k, fonte:'ind', chave:k, tipo:'COBERTURA', segs:null, fora:true}));
  const pos = d => { const i = G.indexOf(d.key); return i < 0 ? G.length : i; };
  const daGc = itensGcAba(a, u);
  let lista = [...(daGc || todos.filter(d=>segs.some(s=>temSegItem(d, s)))), ...fora].map((d, i)=>({d, i}))
    .sort((x, y)=>pos(x.d) - pos(y.d) || x.i - y.i).map(x=>x.d);
  // item que o escopo não tem (nenhuma rota com ele disponível) não aparece; os da aba de antes (GROUPS) ficam como
  // na main ("Exclusivo portfólio Full" / "Sem meta" do Todos a Bordo, Venda Zero e Imperdoáveis pela regra de sempre)
  if(u.atual){ const R = rotasAtuais(); lista = lista.filter(d=>G.includes(d.key) || temRotaItem(d, R, a)); }
  const rots = lista.map(rotItemSeg), igual = (x, y) => semAcento(x).trim()===semAcento(y).trim();
  return lista.map((d, i)=>({...d, rot: d.tipo==='VOLUME' && rots.some((r, j)=>j!==i && igual(r, rots[i])) ? rots[i] + ' · volume' : rots[i]}));
}
// o item tem alguma rota disponível no escopo (o card dele não seria "Sem meta" / "Sem dado")
function temRotaItem(d, R, a){
  if(d.fonte!=='ind' || a===PREMIA){ const rs = rotasPb(d, R), b = rs.length ? bPb(d, rs) : null; return !!b && !b.unavailable; }
  if(a==='INCENTIVO') return rotasInc(d.key, R).length > 0;
  const b = R.length ? agrega(R).ind[d.key] : null;
  return !!b && !b.unavailable;
}
// itens de cobertura do painel que a aba mostra (os quadrinhos da busca; o "puxa a média" usa a mesma regra por unidade)
function itensCobAba(a = aba, u){
  const its = itensAba(a, u);
  if(!its) return null;
  return its.filter(d=>d.fonte==='ind' && !d.fora && !ehVolume(d.key)).map(d=>d.key);
}
// par [chave, rotas, bloco, () => Real + online] do item (card do topo "x / n itens na meta" e linha Status)
function parItem(d, rotas, a = aba){
  if(d.fonte!=='ind'){ const rs = rotasPb(d, rotas), b = bPb(d, rs); return [d.key, rs, b, () => roPb(d, rs, b)]; }
  const rs = a==='INCENTIVO' ? rotasInc(d.key, rotas) : a==='PREMIA' ? rotas.filter(r=>temItemPb(d, r)) : rotas;
  const b = rs.length ? agrega(rs).ind[d.key] : null;
  return [d.key, rs, b, ehVolume(d.key) ? () => realOnline(d.key, rs, b) : () => realMaisOnline(d.key, rs)];
}

// itens da Prêmia Band no escopo atual: [{key, fonte, chave, tipo, rot, segs}]; sem a planilha, nenhum
function itensPremia(){
  return itensAba('PREMIA') || itensProg('PREMIA BAND').map(d=>({...d, rot:rotItemSeg(d)}));
}
// todos os itens da chave CADERNO_ITENS que as quatro abas podem mostrar (os nós por rota e a conta do bloco)
function itensChaveTodos(){
  const m = new Map();
  for(const prog of Object.values(PROG_ABA)) for(const d of itensProg(prog))
    if(d.fonte!=='ind' && !m.has(d.key)) m.set(d.key, {...d, rot:rotItemSeg(d)});
  // os itens próprios de uma gerência (ITENS_GC_ABA) que a planilha não tem (ex.: MONSTER na Prêmia Band da AT)
  for(const g of Object.keys(ITENS_GC_ABA)) for(const a of Object.keys(ITENS_GC_ABA[g])) for(const d of itensGcAba(a, {gcs:[g]}))
    if(d.fonte!=='ind' && !m.has(d.key)) m.set(d.key, {...d, rot:rotItemSeg(d)});
  return [...m.values()];
}
const premiaAtivo = () => CONFIG.PREMIA_ATIVO !== false && !!P && itensProg('PREMIA BAND').length > 0 && (!!P.CADERNO_ITENS || !!P.FECHAMENTO);
const premiaSemChave = () => !P.CADERNO_ITENS;            // só no fechamento a aba aparece assim
const itemPb = key => (itensAba() || itensPremia()).find(it => it.key===key) || itensChaveTodos().find(it => it.key===key);
// nó da rota com os itens da CADERNO_ITENS no formato dos indicadores (memo por payload): só os pares não nulos
function nosPb(){
  if(_pbNos && _pbP===P) return _pbNos;
  _pbP = P;
  const C = P.CADERNO_ITENS || {}, R = C.ROTAS || {}, nos = {};
  for(const r of Object.keys(R)){
    const ind = {};
    for(const it of itensChaveTodos()){
      const f = PB_FONTES[it.fonte]; if(!f || !Array.isArray(C[f.tab])) continue;
      const i = C[f.tab].indexOf(it.chave), par = i < 0 ? null : ((R[r] || {})[f.campo] || [])[i];
      if(par==null) continue;
      ind[it.key] = it.fonte==='itv'
        ? {meta:par[0], real:par[1], negRestante:par[2], metaDia:par[3], tendencia:par[4]}
        : {meta:par[0], real:par[1]};
    }
    nos[r] = {indicators: ind};
  }
  return (_pbNos = nos);
}
function temItemPb(it, r){
  if(it.fonte!=='ind') return !!((nosPb()[r] || {}).indicators || {})[it.key];
  const b = ((nodo(sel.gc, r) || {}).indicators || {})[it.chave];
  return !!b && !b.unavailable;
}
const rotasPb = (it, rotas) => rotas.filter(r => temItemPb(it, r));
/* bloco do item nas rotas (que têm o item): KS TT = agrega() do painel; os outros = NUCLEO.agrega sobre os nós da chave,
   com os itens de volume no grupo de volume e os de cobertura e faturamento no de cobertura (a mesma conta do card) */
function bPb(it, rotas){
  if(!rotas.length) return null;
  if(it.fonte==='ind') return agrega(rotas).ind[it.chave];
  const its = itensChaveTodos(), nos = nosPb();
  const G = {VOLUME: its.filter(x => x.fonte==='itv').map(x => x.key), ICS_GC: its.filter(x => x.fonte!=='itv').map(x => x.key),
             NOVOS_NEG: []};
  const Pf = Object.assign({}, P, {GROUPS: G, VOLUME_EXTRA: {}});
  return NUCLEO.agrega(Pf, rotas, r => nos[r] || {indicators:{}}).ind[it.key];
}
const fmtRs = v => `R$ ${Math.round(v || 0).toLocaleString('pt-BR')}`;
/* online de hoje dos itens da chave (Etapa B, KO, 09/12/2026): online.json -> itensCaderno (gerador, PR #91), ESPARSO
   (rota sem pedido do item não aparece = 0) e com os itens pelo NOME (as mesmas IND_* da CADERNO_ITENS). Nenhuma conta
   nova, as do painel:
   - cobertura (Sprite Individual, B2B clientes): caixa Online = clientes distintos com pedido hoje (itensCaderno.clientes),
     com a régua do ICS (meta do dia = NUCLEO.metaDiaCobertura, R-COB-06); Real + online = clientes distintos no Real ou no
     online (COBERTOS_CADERNO ∪ itensCaderno.clientes, como a realMaisOnline; R-COB-07); oportunidades do dia = clientes
     da agenda de hoje (CLIENTES_HOJE) fora do COBERTOS_CADERNO (o critério do OPORTUNIDADES_DIA do gerador); lista de
     clientes = CLIENT_ROSTER − COBERTOS_CADERNO pela listaCobertura de sempre (riscado com o pedido de hoje);
   - faturamento (B2B R$): caixa Online = Σ itensCaderno.faturamento (pode ser negativo); Real + online = soma;
   - volume: caixa Online = Σ itensCaderno.volume, cor e "Meta batida!" pela meta do dia do item (R-UI-11, a caixa dos
     macros); Real + online = soma (R-VOL-16).
   Sem a chave (online de outro dia, R-VOL-17: ONLINE = null; online.json antigo; item fora das IND_*) = null: a caixa
   mostra "—" e o resto fica só com o Real, como antes. No fechamento o online é o de hoje (só a caixa, "online hoje"). */
const icOnline = () => (ONLINE && ONLINE.itensCaderno) || null;
const PB_ONL = {itv:'volume', itc:'clientes', itf:'faturamento'};
function onlPb(it, rotas){
  const I = icOnline(), f = PB_FONTES[it.fonte];
  if(!I || !f || !Array.isArray(I[f.tab]) || !I[f.tab].includes(it.chave) || !I[PB_ONL[it.fonte]]) return null;
  if(it.fonte==='itf') return rotas.reduce((a, r) => a + (I.faturamento[r] || 0), 0);
  if(it.fonte==='itv') return rotas.reduce((a, r) => a + ((I.volume[r] || {})[it.chave] || 0), 0);
  return rotas.reduce((a, r) => a + ((I.clientes[r] || {})[it.chave] || []).length, 0);
}
// PVs com pedido hoje do item de cobertura na rota / PVs que já compraram no mês (COBERTOS_CADERNO)
const pvsOnlPb = (it, r) => (((icOnline() || {}).clientes || {})[r] || {})[it.chave] || [];
const cobPb = (it, r) => ((P.COBERTOS_CADERNO || {})[r] || {})[it.chave] || [];
// item com dado por cliente (lista de clientes, oportunidades e a união do Real com o online): cobertura com COBERTOS_CADERNO
const temCliPb = it => !!it && it.fonte==='itc' && !!P.COBERTOS_CADERNO;
// Real + online de hoje (a realOnline dos itens da chave): null no fechamento, sem o online do item e, na cobertura, sem
// o COBERTOS_CADERNO (sem ele não há como não contar duas vezes quem já comprou)
function roPb(it, rotas, b, onl){
  if(P.FECHAMENTO || !b || b.unavailable) return null;
  const o = onl===undefined ? onlPb(it, rotas) : onl;
  if(o==null) return null;
  if(it.fonte!=='itc') return b.real + o;
  if(!temCliPb(it)) return null;
  const nos = nosPb();
  return rotas.reduce((a, r) => {
    const x = ((nos[r] || {}).indicators || {})[it.key];
    if(!x) return a;
    const cob = new Set(cobPb(it, r));
    return a + (x.real || 0) + pvsOnlPb(it, r).filter(pv => !cob.has(pv)).length;
  }, 0);
}
// oportunidades do dia do item de cobertura: clientes da agenda de hoje que ainda não compraram o item no mês
function opoPb(it, rotas){
  if(!temCliPb(it)) return 0;
  return rotas.reduce((a, r) => { const ja = new Set(cobPb(it, r));
    return a + (CLIENTES_HOJE[r] || []).filter(c => !ja.has(c[0])).length; }, 0);
}
// fontes da listaCobertura para o item (op.cob / op.onl); demais campos do op (chip, busca) vêm de quem chama
const listaPb = (it, op) => Object.assign({}, op || {}, {cob: r => cobPb(it, r), onl: r => pvsOnlPb(it, r)});
/* meta do dia do faturamento (R$), decisão da Karen (09/12/2026): (Meta do mês − Real) ÷ dias úteis restantes contando
   hoje (TOTAL_DIAS_UTEIS − DIA_ONTEM), com os valores crus (o arredondamento fica no fmtRs, R-QLD-15); <= 0 = meta batida.
   null no fechamento, sem meta ou sem dia restante. */
function mdFatPb(b){
  if(P.FECHAMENTO || !b || b.unavailable || !(b.meta > 0)) return null;
  const rest = (P.TOTAL_DIAS_UTEIS || 0) - (P.DIA_ONTEM || 0);
  return rest > 0 ? (b.meta - b.real) / rest : null;
}
// caixa Online do card e meio da linha da cascata: {cor, num, rot} (a regra da caixaOnline / meioLinha de cada medida)
function caixaPbDe(it, b, onl, f){
  const fech = !!P.FECHAMENTO, nd = onl==null ? '—' : f(onl);
  if(it.fonte==='itv'){
    const md = b.metaDia;
    if(fech || md==null) return {cor:'nd', num:nd, rot:fech ? 'online hoje' : 'meta do dia —'};
    if(semDiaUtil()) return {cor:'nd', num:nd, rot:rotuloSemMetaDia()};
    const bat = metaBatida(md);
    return {cor: onl==null ? (bat ? 'ok' : 'nd') : bat || onl >= md ? 'ok' : 'no', num:nd,
            rot: bat ? META_BATIDA : 'meta do dia '+fmt0(md)};
  }
  if(fech) return {cor:'nd', num:nd, rot:'online hoje'};
  const bat = coberturaBatida(b);
  // faturamento (R$), decisão da Karen (09/12/2026): meta do dia = mdFatPb; Real >= Meta = "Meta batida!"; verde com o
  // online de hoje >= meta do dia, vermelha abaixo; dia não útil: "sem meta do dia · <dia>"
  if(it.fonte==='itf'){
    if(semDiaUtil()) return {cor:'nd', num:nd, rot:rotuloSemMetaDia()};
    if(bat) return {cor:'ok', num:nd, rot:META_BATIDA};
    const md = mdFatPb(b);
    if(md==null) return {cor:'nd', num:nd, rot:'meta do dia —'};
    return {cor: onl==null ? 'nd' : onl >= md ? 'ok' : 'no', num:nd, rot:'meta do dia '+fmtRs(md)};
  }
  const md = NUCLEO.metaDiaCobertura(b, P.TOTAL_DIAS_UTEIS);
  if(onl==null) return {cor:bat ? 'ok' : 'nd', num:'—', rot:bat ? META_BATIDA : `meta do dia ${md}`};
  const ok = bat || onl >= md;
  return {cor:ok ? 'ok' : '', num:nd, rot:bat ? META_BATIDA : ok ? 'no ritmo' : `meta do dia ${md}`};
}
// itens da Prêmia Band com dado por cliente (o KS TT do ICS GC): os quadrinhos da ficha da busca
const itensPremiaCli = () => itensPremia().filter(it=>it.fonte==='ind').map(it=>it.chave);
// itens com quadrinho na ficha da busca: os de cobertura do painel da aba ativa (com a planilha, os do segmento do escopo)
const grupoBusca = () => aba!=='VOLUME' && itensCobAba() ? itensCobAba()
  : aba==='INCENTIVO' ? itensInc() : aba===PREMIA ? itensPremiaCli() : P.COV_GRUPO[aba];
// "· n rotas": só quando nem todas as rotas (fora as virtuais) do escopo têm o item
function nRotasPb(rs, rotas){
  const n = rs.filter(r => !ehVirtual(r)).length, tot = rotas.filter(r => !ehVirtual(r)).length;
  return n < tot ? ` · ${nRotas(rs.filter(r => !ehVirtual(r)))}` : '';
}
// selo do card nas abas de incentivo: Meta > 0 e Real + online de hoje >= Meta (sem online, fechamento ou item sem online:
// só o Real). O número do item não muda.
const SELO_BATEU = '<div class="acao bateu" data-bateu="1"><span class="bateuSelo">✓ BATEU!</span></div>';
// no card de NN e Todos a Bordo o selo guarda o gap do item (data-gap): é o que os antes x depois usam para refazer a
// linha de antes ("faltam N hoje" / "no ritmo"); nenhuma tela o lê
const seloBateu = gap => SELO_BATEU.replace(' data-bateu="1"', ` data-bateu="1" data-gap="${gap}"`);
const bateuItem = (b, ro) => !!b && !b.unavailable && b.meta > 0 && (ro==null ? b.real : ro) >= b.meta;

function cardPb(it, rotas){
  const rs = rotasPb(it, rotas), tit = `<div class="tit">${esc(it.rot)}${rs.length ? `<span class="pbRotas">${esc(nRotasPb(rs, rotas))}</span>` : ''}</div>`;
  if(!rs.length) return `<div class="ind off" data-pb-off="${esc(it.key)}">${tit}<div class="semdado">${P.CADERNO_ITENS ? 'Sem meta' : 'Sem dado'}</div></div>`;
  if(it.fonte==='ind') return linha(it.chave, bPb(it, rs), rs, {bateu:true, tit:nRotasPb(rs, rotas), pb:it.key});
  const b = bPb(it, rs);
  if(!b || b.unavailable) return `<div class="ind off" data-pb-off="${esc(it.key)}">${tit}<div class="semdado">Sem meta</div></div>`;
  const vol = it.fonte==='itv', fat = it.fonte==='itf', fech = !!P.FECHAMENTO, bom = b.onPace;
  const f = fat ? fmtRs : vol ? fmt0 : fmtN, onl = onlPb(it, rs), ro = roPb(it, rs, b, onl), bat = bateuItem(b, ro);
  // Diferença = (Real + online de hoje) − Meta (a linhaDif); sem online, Real − Meta como antes
  const d = (ro==null ? b.real : ro) - b.meta, dv = vol || fat ? Math.round(d) : d;
  const ini = `<div class="ind pb ${vol?'vol ':''}${bom?'ok':''}" data-k="${esc(it.key)}" data-pb="${it.fonte}" data-meta="${b.meta}"`+
    ` data-real="${b.real}"${vol ? ` data-tend="${b.tendencia==null?'':b.tendencia}" data-md="${b.metaDia==null?'':b.metaDia}"` : ''}`+
    ` data-onl="${onl==null?'':onl}" data-ro="${ro==null?'':ro}" data-bateu="${bat?1:0}" role="button" tabindex="0">`;
  const exato = ro==null ? '' : ` data-meta="${b.meta}" data-real="${b.real}" data-ro="${ro}"${vol ? ' data-vol=""' : ''}`;
  const dif = `<div class="dif ${d>=0?'pos':'neg'}"${exato}>Diferença ${d>0?'+':''}${fat ? fmtRs(dv) : dv.toLocaleString('pt-BR')}</div>`;
  const cl = `<div class="cl"><div>Meta ${f(b.meta)}</div><div>Real ${f(b.real)}</div>${dif}</div>`;
  const cx = caixaPbDe(it, b, onl, f);
  const cr = `<div class="cr"><div class="olab">Online</div><div class="obox ${cx.cor}">${cx.num==='—' ? '<b>—</b>' : numObox(cx.num)}`+
    `<span>${cx.rot}</span></div></div>`;
  if(vol){
    const big = fech ? b.pctReal : b.pctTendencia;
    const acao = bat ? SELO_BATEU
      : `<div class="acao">${fech ? (bom?'meta batida':'abaixo da meta') : (bom? 'no ritmo' : 'abaixo da tendência')}</div>`;
    return `${ini}${tit}<div class="row">${cl}
      <div class="cm"><div class="big" data-fit="" data-fit-min="18"><span class="seta">${bom?'▲':'▼'}</span>${big==null?'—':big+'%'}</div>
        ${acao}<div class="opo">${fech ? 'realizado no mês' : `${b.pctReal==null?0:b.pctReal}% real · tendência ${fmt0(b.tendencia)}`}</div></div>
      ${cr}</div></div>`;
  }
  const opo = it.fonte==='itc' ? opoPb(it, rs) : 0;
  const acao = bat ? SELO_BATEU : fat ? `<div class="acao">${bom ? 'no ritmo' : 'abaixo do ritmo'}</div>`
    : `<div class="acao ${b.gap>0?'falta':''}">${b.gap>0? `faltam ${b.gap} hoje` : 'no ritmo'}</div>`;
  return `${ini}${tit}<div class="row">${cl}
    <div class="cm"><div class="big" data-fit="" data-fit-min="18"><span class="seta">${bom?'▲':'▼'}</span>${b.pct==null?'—':b.pct+'%'}</div>
      ${acao}${opo ? `<div class="opo">oportunidades do dia ${opo}</div>` : ''}</div>
    ${cr}</div></div>`;
}
// cascata do item: KS TT = a do ICS GC (até os clientes); os outros = gerências -> supervisões -> rotas; as coberturas
// com COBERTOS_CADERNO descem até os clientes (a listaCobertura de sempre); volume e R$ param na rota
function abrePremia(key){
  const it = itemPb(key);
  if(!it || !rotasPb(it, rotasAtuais()).length) return;
  if(it.fonte==='ind') return abreIndicador(it.chave);
  CASC = {k:key, pb:it, pilha:[ctxInicial()], ord:{col:'', dir:-1}};
  abre('', '', '');
  $('drw').dataset.casc = '';
  pintaCascataPb();
}
function metricasPb(it, rotas){
  const b = bPb(it, rotas);
  if(!b || b.unavailable) return null;
  const vol = it.fonte==='itv', fech = !!P.FECHAMENTO, onl = onlPb(it, rotas);
  return {b, vol, fat:it.fonte==='itf', onl, ro:roPb(it, rotas, b, onl),
          md:fech ? null : vol ? b.metaDia : it.fonte==='itc' ? NUCLEO.metaDiaCobertura(b, P.TOTAL_DIAS_UTEIS) : mdFatPb(b),
          dir:vol ? (fech ? b.pctReal : b.pctTendencia) : b.pct};
}
function resumoPb(it, b){
  if(!b || b.unavailable) return 'indisponível';
  const f = it.fonte==='itf' ? fmtRs : it.fonte==='itv' ? fmt0 : fmtN;
  if(it.fonte==='itv') return `Meta ${f(b.meta)} · Real ${f(b.real)} · ` +
    (P.FECHAMENTO ? `${b.pctReal==null?'—':b.pctReal+'%'} realizado` : `tendência ${b.pctTendencia==null?'—':b.pctTendencia+'%'}`);
  if(it.fonte==='itc') return `Meta ${f(b.meta)} · Real ${f(b.real)} · ${b.gap>0?`faltam ${b.gap} para o ritmo de hoje`:'no ritmo'}`;
  return `Meta ${f(b.meta)} · Real ${f(b.real)} · ${b.pct==null?'—':b.pct+'%'} da meta`;
}
/* linha da cascata do item: a linhaCascata do ICS (Meta · Real | Real + Online | % | Dif | Online · meta do dia) com o
   formato da medida (R$ no faturamento). Sem o online do item (fechamento, online de outro dia, sem itensCaderno): Real +
   Online = o Real e Dif = Real − Meta, como antes da Etapa B. */
function linhaCascataPb(g, m, i, clic, it){
  const {b, dir, vol, fat, onl, ro} = m, f = fat ? fmtRs : vol ? fmt0 : fmtN, fech = !!P.FECHAMENTO;
  const bat = linhaBatida(b, ro), d = (ro==null ? b.real : ro) - b.meta, v = vol || fat ? Math.round(d) : Math.round(d*10)/10 || 0;
  const rot = vol ? (fech ? 'realizado' : 'tendência') : 'real da meta';
  const pctRo = ro!=null && b.meta > 0 ? Math.round(ro / b.meta * 100) : null;
  const sub = ro==null ? 'Real − Meta' : pctRo==null ? 'sem meta' : `${pctRo}% da meta com online`;
  const cx = caixaPbDe(it, b, onl, f);
  return `<div class="cLin v3 ${b.onPace?'ok':'no'}${bat?' bat':''}"${clic ? ` role="button" tabindex="0" data-i="${i}"` : ` data-j="${i}"`}
      data-meta="${b.meta}" data-real="${b.real}" data-dir="${dir==null?'':dir}" data-onl="${onl==null?'':onl}"
      data-ro="${ro==null?'':ro}" data-dif="${d}" data-bat="${bat?1:0}">
    <div class="cNome"><div class="cNomeL"><b>${esc(g.nome)}</b>${bat?' <span class="cSelo">✓ Meta batida</span>':''}</div><small>${esc(g.info)}</small></div>
    <div class="cEsq"><span>Meta ${f(b.meta)}</span><span>Real ${f(b.real)}</span></div>
    <div class="cRo"><span>${f(ro==null ? b.real : ro)}</span>${ro==null ? `<small>${fech ? 'sem online no fechamento' : 'sem online do item'}</small>` : ''}</div>
    <div class="cPct"><b>${dir==null?'—':dir+'%'}</b><small>${rot}</small></div>
    <div class="cDif ${v>=0?'pos':'neg'}"><b>${v>0?'+':''}${fat ? fmtRs(v) : f(v)}</b><small>${sub}</small></div>
    <div class="cMeio"><span class="cOn ${cx.cor||'nd'}">${cx.num}</span><small>${cx.rot}</small></div></div>`;
}
function notaVirtuaisPb(it, gc){
  const f = it.fonte==='itf' ? fmtRs : it.fonte==='itv' ? fmt0 : fmtN;
  const nota = (rs, texto) => { const b = bPb(it, rs);
    return !b || b.unavailable ? '' : `<div class="cNota" data-meta="${b.meta}" data-real="${b.real}">${texto(b)}</div>`; };
  const todas = rotasPb(it, rotasDe(gc, '').filter(ehVirtual));
  return nota(todas.filter(r => !ehEventual(r)), b => `Inclui rotas virtuais: Meta ${f(b.meta)} · Real ${f(b.real)}`)
    + nota(todas.filter(ehEventual), b => `Inclui clientes de rotas eventuais (EV*): Real ${f(b.real)}`);
}
/* ---------- clientes dos itens de VOLUME nas rotas segmentadas (Etapa B, KO, 10/12/2026) ----------
   Payload VOLUME_CLIENTE_ITENS {IND_VOL, ROTAS: {rota: {pv: [[metaNeg, real] | null]}}} (só as rotas segmentadas, Etapa A)
   e online.json itensCaderno.volumeCliente {rota: {pv: {item: cx}}}; o item pelo NOME em IND_VOL. A lista tem o molde da
   listaVolume dos macros (Cliente | Meta | Real | Online | Dif. Abs | %, barra de dias, do mais negativo para o mais
   positivo), com o cliente numa linha só (nome · PV · segmento, sem a rota, como o itemL1). Online "—" no fechamento e sem
   o online do item (online de outro dia, online.json sem a sub-chave). O card e a linha da rota NÃO mudam (CADERNO_ITENS);
   o rodapé traz a soma dos clientes e, se a Meta NEG somada ficar abaixo da meta da rota, a meta não distribuída. */
const VCI_NOTA = 'Lista por cliente só nas rotas segmentadas.';
// meta não distribuída: só a partir de 0,1 cx (a meta da rota vem com 1 casa e a dos clientes com 2)
const VCI_ND_MIN = 0.1 - 1e-9;
function vciIdx(it){
  const V = P.VOLUME_CLIENTE_ITENS;
  if(!it || it.fonte!=='itv' || !V || !Array.isArray(V.IND_VOL) || !V.ROTAS) return -1;
  return V.IND_VOL.indexOf(it.chave);
}
// a rota tem a lista por cliente do item (está na chave = é segmentada)
const temVciPb = (it, rotas) => vciIdx(it) >= 0 && rotas.some(r => !!P.VOLUME_CLIENTE_ITENS.ROTAS[r]);
// online de hoje do cliente no item: null no fechamento e sem o online do item
function vciOnl(it, r, pv){
  const I = icOnline();
  if(P.FECHAMENTO || !I || !I.volumeCliente || !Array.isArray(I.IND_VOL) || !I.IND_VOL.includes(it.chave)) return null;
  return ((I.volumeCliente[r] || {})[pv] || {})[it.chave] || 0;
}
function listaVolumePb(it, rotas){
  const i = vciIdx(it), V = P.VOLUME_CLIENTE_ITENS;
  const seg = i < 0 ? [] : rotas.filter(r => !!V.ROTAS[r]);
  if(!seg.length){ $('dLista').innerHTML = `<div class="vciNota">${VCI_NOTA}</div>`; return; }
  const LIM = CONFIG.LIMITE_LISTA, lin = [];
  seg.forEach(r => {
    // o PV do roster vem NÚMERO e a chave da VOLUME_CLIENTE_ITENS vem TEXTO (chave de objeto JSON): casar pelo texto
    const ros = new Map((CLIENT_ROSTER[r] || []).map(c => [String(c[0]), c]));
    Object.entries(V.ROTAS[r]).forEach(([pv, arr]) => {
      const par = (arr || [])[i];
      if(!par) return;
      const c = ros.get(pv) || null, onl = vciOnl(it, r, pv), ro = par[1] + (onl || 0);
      lin.push({r, pv, c, meta:par[0], fat:par[1], onl, dif:ro - par[0], pct:par[0] > 0 ? Math.round(ro / par[0] * 100) : null});
    });
  });
  lin.sort((a,b) => a.dif-b.dif || a.pv.localeCompare(b.pv));
  const fmt1 = n => n.toLocaleString('pt-BR', {minimumFractionDigits:1, maximumFractionDigits:1});
  const dif1 = d => { const v = Math.round(d*10)/10 || 0; return `${v>0?'+':''}${fmt1(v)}`; };
  const cab = `<div class="cCab v3 vci"><span class="cCabN">Cliente</span><span>Meta</span><span>Real</span><span>Online</span>
      <span title="(Real + Online) − Meta">Dif. Abs</span><span title="(Real + Online) ÷ Meta">%</span></div>`;
  const nome = x => x.c ? x.c[1] : `PV ${x.pv}`;
  const id = x => x.c ? ` · PV ${x.pv} · ${SEGS[x.c[2]]||'—'}` : ' · fora da base da rota';
  const cli = x => `<div class="cCli v3 vci" data-r="${esc(x.r)}" data-dif="${x.dif}" data-meta="${x.meta}" data-real="${x.fat}" data-onl="${x.onl==null?'':x.onl}">
      <div class="cCliN vciN"><span class="nm">${esc(nome(x))}</span><span class="vciId">${esc(id(x))}</span></div>
      <span>${fmt1(x.meta)}</span><span>${fmt1(x.fat)}</span>
      <span class="${x.onl>0?'onl':'onl0'}">${x.onl==null ? '—' : fmt1(x.onl)}</span>
      <span class="${x.dif>=0?'pos':'neg'}">${dif1(x.dif)}</span><span>${x.pct==null ? '—' : x.pct+'%'}</span></div>`;
  // rodapé: a soma de TODOS os clientes da lista (sem o filtro do dia) e a meta não distribuída da rota
  const sm = lin.reduce((a, x) => a + x.meta, 0), sr = lin.reduce((a, x) => a + x.fat, 0);
  const so = lin.some(x => x.onl != null) ? lin.reduce((a, x) => a + (x.onl || 0), 0) : null;
  const b = bPb(it, seg), nd = b && !b.unavailable ? b.meta - sm : 0;
  const rod = `<div class="vciRod" data-meta="${sm}" data-real="${sr}" data-onl="${so==null?'':so}" data-nd="${nd >= VCI_ND_MIN ? nd : 0}">`+
    `<div>Soma dos ${lin.length} cliente${lin.length===1?'':'s'}: Meta ${fmt1(sm)} · Real ${fmt1(sr)} · Online ${so==null ? '—' : fmt1(so)}</div>`+
    (nd >= VCI_ND_MIN ? `<div class="vciNd">Meta não distribuída por cliente: ${fmt1(nd)} (meta ${seg.length===1 ? 'da rota' : 'das rotas'} ${fmt1(b.meta)})</div>` : '')+
    `</div>`;
  const parcial = seg.length < rotas.length ? `<div class="vciNota">${VCI_NOTA}</div>` : '';
  let chip = 'Todos';
  const pinta = () => {
    const vis = lin.filter(x => chip==='Todos' || (x.c && noDia(x.c, chip)));
    $('dLista').innerHTML = chipsHtml(chip) + (vis.length ? cab + vis.slice(0, LIM).map(cli).join('') +
      (vis.length>LIM ? `<div class="vazio">+ ${vis.length-LIM} clientes — filtre por rota para ver todos.</div>` : '')
      : `<div class="vazio">${lin.length ? 'Ninguém neste filtro.' : 'Nenhum cliente com meta ou venda neste item.'}</div>`) + rod + parcial;
    $('dLista').querySelectorAll('.dchip').forEach(el => el.onclick = () => { chip = el.dataset.d; pinta(); });
  };
  pinta();
}
function pintaCascataPb(){
  const {pb:it, pilha} = CASC, ctx = pilha[pilha.length-1], k = it.key;
  $('dTit').textContent = `${it.rot} · ${ctx.nome}`;
  $('dSub').textContent = resumoPb(it, bPb(it, rotasPb(it, ctx.rotas)));
  const volta = pilha.length>1 ? `<button class="cVolta" id="cVolta">${VOLTAR[pilha[pilha.length-2].nivel]}</button>` : '';
  if(ctx.nivel==='cli'){
    // a lista da cascata do ICS (listaCobertura): sem virtuais nem ocultas, só as rotas com o item; o "já comprou" é o
    // COBERTOS_CADERNO e o riscado "Venda Online" é o pedido de hoje do item (itensCaderno.clientes)
    $('dCorpo').innerHTML = volta + '<div id="dLista"></div>';
    const rotas = ctx.rotas.filter(r => !ehVirtual(r) && !ehOculta(rotaSv(ctx.gc, r)) && temItemPb(it, r));
    // volume (Etapa B de 10/12/2026): os clientes das rotas segmentadas pela VOLUME_CLIENTE_ITENS; rota mista = a nota
    if(it.fonte==='itv') listaVolumePb(it, rotas);
    else listaCobertura(k, rotas, listaPb(it));
  } else {
    const gs = gruposDo(ctx, k).filter(g => !g.off && rotasPb(it, g.rotas).length).map(g => {
      const rs = rotasPb(it, g.rotas);
      return {...g, info: g.info + nRotasPb(rs, g.rotas)};
    });
    const grupos = gs.map((g, i) => ({g, i, m: metricasPb(it, rotasPb(it, g.rotas))})).filter(x => x.m);
    // a linha da rota abre os clientes: cobertura com COBERTOS_CADERNO; volume só na rota segmentada (temVciPb)
    const abreCli = g => !!g.filho && (g.filho.nivel!=='cli' || temCliPb(it) || temVciPb(it, rotasPb(it, g.rotas)));
    // volume com a chave no payload: as linhas de rota que não abrem (mistas) ganham uma nota curta no fim da lista
    const notaVci = it.fonte==='itv' && !!P.VOLUME_CLIENTE_ITENS && grupos.some(x => x.g.filho && x.g.filho.nivel==='cli' && !abreCli(x.g))
      ? `<div class="vciNota">${VCI_NOTA}</div>` : '';
    const nota = (ctx.nivel!=='sv' ? '' : notaVirtuaisPb(it, ctx.gc)) + notaVci;
    const vis = ordenaGrupos(grupos, CASC.ord);
    $('dCorpo').innerHTML = volta + (grupos.length ? ordemCascata(k, ctx.nivel, it.fonte==='itv') : '') +
      `<div class="cLista">${vis.map(x => linhaCascataPb(x.g, x.m, x.i, abreCli(x.g), it)).join('')
      || '<div class="vazio">Nada neste filtro.</div>'}${nota}</div>`;
    $('dCorpo').querySelectorAll('.cLin[data-i]').forEach(el => clicavel(el, () => {
      pilha.push(grupos.find(x => x.i===Number(el.dataset.i)).g.filho); pintaCascataPb();
    }));
    $('dCorpo').querySelectorAll('[data-o]').forEach(el => el.onclick = () => {
      const c = el.dataset.o, o = CASC.ord, chip = el.classList.contains('fchip');
      if(!c){ o.col = ''; o.dir = -1; } else if(o.col===c) o.dir = -o.dir; else { o.col = c; o.dir = -1; }
      pintaCascataPb();
      const de = $('dCorpo').querySelector(`${chip ? '.fchip' : '.cOrdB'}[data-o="${c}"]`);
      if(de) de.focus({preventScroll:true});
    });
  }
  if($('cVolta')) $('cVolta').onclick = () => { pilha.pop(); pintaCascataPb(); };
  $('dCorpo').scrollTop = 0;
}
// card do topo da aba: "x / n itens na meta" com os itens da Prêmia Band (KS TT com o online pela realMaisOnline; os da
// chave pela roPb: Real + online do itensCaderno, a cobertura pela união; sem o online do item, só o Real)
function paresPb(rotas){
  return itensPremia().map(it => parItem(it, rotas, PREMIA));
}

/* ---------- botão "Clientes" (abas Volume, ICS GC, Novos Negócios, Todos a Bordo e Prêmia Band) ----------
   Gaveta com a lista de clientes por agrupador para o filtro atual: a MESMA do último nível da cascata (listaVolume,
   listaCobertura, listaVendaZero; mesmas rotas, ordem e textos), com uma linha de botões (um por agrupador, no estilo
   .dchip) e a busca por cliente (nome ou PV, sem acento; aplicada antes do limite da lista). Agrupadores = os cards da
   aba que abrem a cascata (cardsDaAba sem os indisponíveis; Todos a Bordo: os itens com rota com meta no escopo).
   Rotas = rotasListas() (sem virtuais/EV* e sem ocultas) e só as com o agrupador disponível nelas (temItemCli; decisão da
   Karen de 30/10/2026: como a cascata da Gerência e da Supervisão, que não entra na rota "indisponível"; na Diretoria a
   cascata abre a gerência direto nos clientes e mostra também os dessas rotas); no Todos a Bordo, as com o item
   disponível (temItemInc: meta > 0 ou meta 0 com o Real, o mesmo critério do rotasInc; PN-50).
   A busca e o dia escolhido continuam ao trocar de agrupador; reabrir a gaveta começa do zero. */
let CLI = null;      // {k, q, chip}: agrupador, busca e dia escolhido (null = o padrão da lista)
function agrupadoresCli(indAtual){       // indAtual = agrega(rotasAtuais()).ind, se já calculado
  if(aba===EXEC || !P) return [];
  const rotas = rotasAtuais();
  // com a planilha (itens por segmento): os itens que a aba mostra e que têm a lista de clientes (os do painel e as
  // coberturas da chave com COBERTOS_CADERNO), cada um nas rotas do segmento dele
  const its = itensAba();
  if(its && aba!==PREMIA){
    if(aba==='INCENTIVO' && !incentivoAtivo()) return [];
    const vis = aba==='INCENTIVO' ? null : new Set(cardsDaAba(rotas, indAtual || agrega(rotas).ind));
    return its.filter(d=>{
      if(d.fonte!=='ind') return temCliPb(d) && rotasPb(d, rotas).length;
      if(vis && !vis.has(d.key)) return false;
      if(aba==='INCENTIVO') return rotasInc(d.key, rotas).length > 0;
      const b = agrega(rotas).ind[d.key];
      return !!b && !b.unavailable;
    }).map(d=>d.key);
  }
  if(aba==='INCENTIVO') return incentivoAtivo() ? itensInc().filter(k=>rotasInc(k, rotas).length) : [];
  // Prêmia Band: o KS TT (o do ICS GC) e as coberturas da chave com COBERTOS_CADERNO (Sprite Individual e B2B clientes);
  // volume e R$ não têm o dado por cliente
  if(aba===PREMIA) return premiaAtivo() && !premiaSemChave()
    ? itensPremia().filter(it=>(it.fonte==='ind' || temCliPb(it)) && rotasPb(it, rotas).length).map(it=>it.fonte==='ind' ? it.chave : it.key) : [];
  const ind = indAtual || agrega(rotas).ind;
  return cardsDaAba(rotas, ind).filter(k=>ind[k] && !ind[k].unavailable);
}
// rota com o agrupador disponível (o indicador da rota existe e não é "indisponível"); no Todos a Bordo, o do rotasInc
// item da chave CADERNO_ITENS na aba Prêmia Band (key "PB <fonte> <chave>"); null nas outras abas e no KS TT
const itemPbCli = k => /^PB /.test(k) && (aba===PREMIA || itensAba()) ? itemPb(k) : null;
function temItemCli(k, r){
  if(aba==='INCENTIVO') return temItemInc(k, r);
  if(itemPbCli(k)) return temItemPb(itemPbCli(k), r);
  const b = ((nodo(sel.gc, r) || {}).indicators || {})[k];
  return !!b && !b.unavailable;
}
const LUPA = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="M13 13l4.5 4.5"/></svg>`;
function abreClientes(){
  const ks = agrupadoresCli();
  if(!ks.length) return;
  CLI = {k: ks[0], q: '', chip: null};
  abre('', '', `<div class="cliBusca">${LUPA}<input type="search" id="cliQ" placeholder="Buscar cliente (nome ou PV)"`+
    ` aria-label="Buscar cliente por nome ou PV" autocomplete="off" spellcheck="false"></div>`+
    `<div class="chips" id="cliKs" role="group" aria-label="Agrupador"></div><div id="dLista"></div>`);
  $('cliQ').oninput = () => { CLI.q = $('cliQ').value; pintaClientes(); };
  pintaClientes();
}
function pintaClientes(){
  const ks = agrupadoresCli(), {k} = CLI, inc = aba==='INCENTIVO';
  $('cliKs').innerHTML = ks.map(x=>`<button class="dchip ${x===k?'on':''}" data-k="${esc(x)}" aria-pressed="${x===k}">`+
    `${esc(itemPbCli(x) ? itemPbCli(x).rot : rotuloInd(x))}</button>`).join('');
  $('cliKs').querySelectorAll('.dchip').forEach(el=>el.onclick=()=>{
    CLI.k = el.dataset.k; pintaClientes();
    const de = $('cliKs').querySelector(`.dchip[data-k="${CSS.escape(CLI.k)}"]`);
    if(de) de.focus({preventScroll:true});
  });
  const rs = inc ? rotasInc(k, rotasAtuais()) : rotasAtuais(), ip = itemPbCli(k);
  $('dTit').textContent = `Clientes · ${ip ? ip.rot : rotuloInd(k)}`;
  $('dSub').textContent = `${(document.querySelector(`.tab[data-g="${aba}"]`) || {}).title || ''} · `+
    (ip ? resumoPb(ip, bPb(ip, rotasPb(ip, rs))) : resumoInd(k, agrega(rs).ind[k]));
  const rotas = rotasListas().filter(r=>temItemCli(k, r));
  const op = {chip: CLI.chip, q: CLI.q, aoDia: chip => { CLI.chip = chip; }};
  if(ip) listaCobertura(k, rotas, listaPb(ip, op));
  else if(ehVolume(k)) listaVolume(k, rotas, op);
  else if(k==='VENDAZERO') listaVendaZero(rotas, op);
  else listaCobertura(k, rotas, op);
}
$('btnClientes').onclick = abreClientes;

/* Linha "Status" do card do topo (abas Todos a Bordo, Novos Negócios e Prêmia Band): "-" até todos os itens com meta no
   escopo estarem na meta, então "BATEU!" verde em destaque e o card com a faixa verde (até 09/12/2026, "✓"). Item na
   meta: Real >= Meta (clientes distintos do mês, como o % do ICS); com CONFIG.STATUS_INCLUI_ONLINE (true desde
   09/12/2026, decisão da KO) e só no card do topo das abas (op.topo), clientes distintos no Real ou no online de hoje >=
   Meta (fora do fechamento, em que o online já é do mês novo) — o mesmo critério do selo "BATEU!" do card do item. A
   Executiva e o Back Office chamam sem op.topo e continuam só com o Real. Sem item com meta no escopo: sem a linha. */
// clientes distintos no Real (COBERTOS) ou no online de hoje: quem já está no Real e comprou hoje conta uma vez
function realMaisOnline(k, rotas){
  return rotas.reduce((a, r)=>{
    const b = (nodo(sel.gc, r) || {indicators:{}}).indicators[k];
    if(!b || b.unavailable) return a;
    const cob = new Set(((COBERTOS[r] || {})[k]) || []);
    const hoje = (((ONLINE && ONLINE.clientes) || {})[r] || {})[k] || [];
    return a + (b.real || 0) + hoje.filter(pv=>!cob.has(pv)).length;
  }, 0);
}
/* pares [item, rotas do item] (ou [item, rotas, bloco, () => Real + online | null], na Prêmia Band, cujos itens da chave
   CADERNO_ITENS não estão no agrega) -> {n: itens com meta, nOk: itens na meta}; op.topo = card do topo das abas */
function itensEm100(pares, op){
  const online = !!(op && op.topo) && CONFIG.STATUS_INCLUI_ONLINE === true && !P.FECHAMENTO;
  let n = 0, nOk = 0;
  pares.forEach(([k, rs, bx, roFn])=>{
    const b = bx!==undefined ? bx : rs.length ? agrega(rs).ind[k] : null;
    if(!b || b.unavailable || !(b.meta > 0)) return;
    n++;
    if(b.real >= b.meta) { nOk++; return; }
    if(!online) return;
    const ro = roFn ? roFn() : realMaisOnline(k, rs);
    if(ro!=null && ro >= b.meta) nOk++;
  });
  return {n, nOk};
}
// card do topo das abas Todos a Bordo e Prêmia Band: "x / n itens na meta" + a linha Status
function topoItensNaMeta(st, xDeN){
  $('lRitmo').textContent = 'Itens na meta';
  $('nRitmo').innerHTML = xDeN(st.nOk, st.n);
  $('nRitmo').className = 'n ' + (st.n ? (st.nOk===st.n?'ok':'no') : '');
  $('xRitmo').textContent = !st.n ? 'sem meta' : st.nOk===st.n ? 'todos na meta' : 'abaixo da meta';
  linhaStatus(st);
}
// st = itensEm100() ou null (aba sem a linha). Todos na meta: "BATEU!" e o card do topo com a faixa verde (.stBateu)
function linhaStatus(st){
  const el = $('stRitmo'), ok = !!st && st.nOk===st.n;
  el.hidden = !st || !st.n;
  el.dataset.status = el.hidden ? '' : ok ? 'ok' : 'parcial';
  el.innerHTML = el.hidden ? '' : `Status <span class="stMarca ${ok?'ok':''}">${ok ? 'BATEU!' : '-'}</span>`;
  $('cRitmo').classList.toggle('stBateu', !el.hidden && ok);
}

/* ---------- entrada com perfis (Diretoria / Gerência / Supervisão / Rota / Back Office), por seleção ----------
   Controle de acesso INTERNO: a entrada só organiza o que cada perfil vê, sem usuário; NÃO é segurança (os dados
   estão em data/*.json). Diretoria ("Todas as gerências") pede senha na mesma caixa (campo "Senha", conferido pelo
   hash contra CONFIG.DIRETORIA_SENHAS_HASH; duas senhas valem). BACK OFFICE (Frente 1) usa a MESMA caixa de senha,
   com o hash próprio (CONFIG.BACKOFFICE_SENHA_HASH; PERFIL_SENHA abaixo) e, depois dela, uma 2ª etapa com as 16
   gerências SEPARADAS (sem grupos, todas habilitadas: CONFIG.GC_LIBERADAS não vale aqui); entra na página própria
   do Back Office (js/backoffice.js), no lugar do painel. Gerência, Supervisão e Rota abrem a
   caixa de seleção com as gerências (cada grupo de CONFIG.GC_GRUPOS numa opção só, "GC.IT + GC.MO"; só abrem as de
   CONFIG.GC_LIBERADAS); na Supervisão e
   na Rota, a 2ª etapa lista as supervisões ou as rotas da gerência escolhida (no grupo, das duas). Todos abrem a visão
   de hoje: Gerência com a gerência travada (supervisão e rota livres; no grupo, o total das duas e o seletor Total /
   uma delas); Supervisão com gerência e supervisão travadas (só o filtro das rotas dela); Rota com tudo travado (sem
   filtros nem Resumo). O acesso {perfil, gc, sv, rota, dia, v} fica em localStorage 'drotas_sessao' (nunca a senha nem
   o hash; v = SESSAO_VERSAO; Diretoria guardada sem v, de antes da senha, é descartada) até a virada do dia
   de trabalho (CONFIG.SESSAO_VIRADA_HORA, horário de Brasília) ou até a casa: recarregar reabre o mesmo perfil e
   contexto (no grupo, no Total); sem armazenamento, a entrada aparece a cada visita. O sol/lua troca só o fundo da
   entrada (preto, padrão, ou branco), guardado à parte em 'drotas_entrada'. */
const TEMA_ENTRADA = 'drotas_entrada', SESSAO = 'drotas_sessao';
const PERFIS = {dir:'Diretoria', gc:'Gerência', sv:'Supervisão', rota:'Rota', bo:'Back Office'};
const SESSAO_VERSAO = 2;  // 2 = desde a senha da Diretoria
/* Perfis que pedem senha na entrada: a chave do config.js com os hashes (nunca a senha). A Diretoria entra direto
   depois da senha; o Back Office vai para a 2ª etapa (a gerência) e abre a página própria (backoffice.js). */
const PERFIL_SENHA = {dir:'DIRETORIA_SENHAS_HASH', bo:'BACKOFFICE_SENHA_HASH'};
const hashesDoPerfil = p => CONFIG[PERFIL_SENHA[p]] || [];
const MSG_ENTRADA = {
  reiniciado: 'Acesso reiniciado, entre novamente',
  indisponivel: 'O acesso anterior não está mais disponível',
  senha: 'Digite a senha para entrar na Diretoria',
  senhaBo: 'Digite a senha para entrar no Back Office',
};
const MSG_SENHA = {incorreta: 'Senha incorreta', seguro: 'Abra o painel pelo endereço seguro (https)'};
let ACESSO = null;        // acesso em uso; null = na entrada (ou no Resumo aberto por link, sem acesso)

function temaEntrada(){
  try { return localStorage.getItem(TEMA_ENTRADA)==='branca' ? 'branca' : 'preta'; } catch(e) { return 'preta'; }
}
function aplicaTemaEntrada(t){
  $('entrada').classList.toggle('branca', t==='branca');
  $('carga').classList.toggle('branca', t==='branca');
  $('aviso').classList.toggle('branca', t==='branca');
  $('btnTema').textContent = t==='branca' ? '☾' : '☀';
  $('btnTema').setAttribute('aria-label', t==='branca' ? 'Entrada com fundo preto' : 'Entrada com fundo branco');
}
$('btnTema').onclick = () => {
  const t = temaEntrada()==='branca' ? 'preta' : 'branca';
  try { localStorage.setItem(TEMA_ENTRADA, t); } catch(e) { /* sem armazenamento: vale só nesta visita */ }
  aplicaTemaEntrada(t);
};

// "dia de trabalho" (AAAA-MM-DD): agora em Brasília menos CONFIG.SESSAO_VIRADA_HORA, sem depender do fuso do aparelho
function diaTrabalho(){
  const m = {};
  new Intl.DateTimeFormat('en-US', {timeZone:'America/Sao_Paulo', year:'numeric', month:'2-digit', day:'2-digit'})
    .formatToParts(new Date(Date.now() - CONFIG.SESSAO_VIRADA_HORA*3600*1000)).forEach(p=>m[p.type]=p.value);
  return `${m.year}-${m.month}-${m.day}`;
}
// acesso guardado: null = nenhum (ou sem armazenamento); ilegível = {} (sem 'dia': tratado como vencido)
function leSessao(){
  let s;
  try { s = localStorage.getItem(SESSAO); } catch(e) { return null; }
  if(s==null) return null;
  try { const v = JSON.parse(s); return (v && typeof v==='object') ? v : {}; } catch(e) { return {}; }
}
function gravaSessao(a){
  // quem (Diretoria) = só o nome de CONFIG.DIRETORIA_NOMES; nunca a senha nem o hash
  try { localStorage.setItem(SESSAO, JSON.stringify({perfil:a.perfil, gc:a.gc, sv:a.sv, rota:a.rota, dia:a.dia,
                                                      ...(a.quem ? {quem:a.quem} : {}), v:SESSAO_VERSAO})); }
  catch(e) { /* sem armazenamento: o acesso vale só nesta visita */ }
}
function apagaSessao(){ try { localStorage.removeItem(SESSAO); } catch(e) { /* sem armazenamento */ } }

/* Gerência liberada na entrada (CONFIG.GC_LIBERADAS; null = todas): a gerência na lista; num grupo (pela chave ou por
   uma gerência dele), as duas. */
function gcLiberada(u){
  const lista = CONFIG.GC_LIBERADAS;
  if(!Array.isArray(lista)) return true;
  const gr = gruposGc().find(g => g.chave===u || g.membros.includes(u));
  return (gr ? gr.membros : [u]).every(g => lista.includes(g));
}
/* Opções de gerência da entrada: as 16 na ordem de GC_NOMES/GC_ATIVAS, cada grupo na posição do seu primeiro membro
   (AN, AP, AT, G1, G2, G3, PA+DI, RV, SL, GU+PO, IT+MO, UR+RI). Fora de CONFIG.GC_LIBERADAS ou sem dados:
   desabilitada (o grupo, se nenhuma das duas tiver). */
function opcoesGc(){
  const grupos = gruposGc(), vistas = new Set(), out = [];
  todasGcs().forEach(g=>{
    if(vistas.has(g)) return;
    const gr = grupos.find(x => x.membros.includes(g)), chave = gr ? gr.chave : g, livre = gcLiberada(chave);
    membrosGc(chave).forEach(m => vistas.add(m));
    out.push({chave, rotulo:rotuloGc(chave), livre, ok:livre && temDados(chave)});
  });
  return out;
}
/* Supervisão que aparece no painel (não vale a oculta SV.G3.3 nem a linha "Neutraliza"); rota que aparece no painel
   da gerência (Neutraliza vale; virtual e a das eventuais, '-EV', que são ocultas, não). */
const svNoPainel = (gc, sv) => sv!==SV_NEUTRA && !ehOculta(sv) && svsVisiveis(gc).includes(sv);
const rotaNoPainel = (gc, r) => !ehVirtual(r) && rotasDe(gc, '').includes(r);
// 2ª etapa da caixa, por gerência: supervisões pelo número e rotas em ordem natural (no grupo, uma gerência e depois a outra)
const svsDaEntrada = gc => svsEmOrdem(gc).filter(s => svNoPainel(gc, s));
const rotasDaEntrada = gc => rotasDe(gc, '').filter(r => rotaNoPainel(gc, r)).sort(ordemNatural);
// Gerência: uma opção da 1ª etapa liberada e com dados (gerência ou grupo); Supervisão e Rota: também uma gerência do grupo
const opcaoValida = u => opcoesGc().some(o => o.chave===u && o.ok);
const gcValida = u => typeof u==='string' && (ehGrupo(u) || todasGcs().includes(u)) && gcLiberada(u) && temDados(u);

/* Confere um acesso com as regras da entrada: o escolhido na caixa ou o guardado (ao reabrir e a cada payload novo).
   Gerência ou grupo liberado e com dados; supervisão ou rota que aparece no painel da gerência (no grupo, de uma das duas).
   Devolve o acesso com os códigos do painel (na Supervisão e na Rota, a gerência delas) ou null. */
// nome de quem entrou na Diretoria: um dos nomes de CONFIG.DIRETORIA_NOMES (outro valor guardado não vale); '' = sem nome
const nomeDiretoria = q => typeof q==='string' && Object.values(CONFIG.DIRETORIA_NOMES || {}).includes(q) ? q : '';
/* Back Office: as 16 gerências, sempre sozinhas (sem grupos) e todas habilitadas — CONFIG.GC_LIBERADAS não vale aqui e
   gerência sem dados abre a página mesmo assim (as tabelas mostram "indisponível"). Desde 02/12/2026 (pedido da Karen)
   a entrada pede SÓ a senha: a página abre na gerência da sessão guardada (se houver) ou na 1ª com dados, e a gerência
   (e a visão agrupada: MATRIZ e os grupos de duas) é escolhida DENTRO da página, no filtro do menu lateral. */
const gcBackOffice = g => typeof g==='string' && todasGcs().includes(g);
let _gcBoGuardada = '';        // gerência do último acesso Back Office guardado (mesmo descartado), para abrir nela
const gcInicialBo = () => gcBackOffice(_gcBoGuardada) ? _gcBoGuardada : primeiraGc();
function validaAcesso(a){
  const perfil = a && a.perfil;
  if(perfil==='dir') return {perfil, gc:'', sv:'', rota:'', quem:nomeDiretoria(a.quem)};
  if(perfil==='bo') return gcBackOffice(a.gc) ? {perfil, gc:a.gc, sv:'', rota:''} : null;
  if(perfil==='gc') return opcaoValida(a.gc) ? {perfil, gc:a.gc, sv:'', rota:''} : null;
  if(!['sv', 'rota'].includes(perfil) || !gcValida(a.gc)) return null;
  const gcs = membrosGc(a.gc).filter(g => DATA[g]);
  if(perfil==='sv'){
    const gc = gcs.find(g => svNoPainel(g, a.sv));
    return gc ? {perfil, gc, sv:a.sv, rota:''} : null;
  }
  const gc = gcs.find(g => rotaNoPainel(g, a.rota));
  return gc ? {perfil, gc, sv:svDaRota(a.rota), rota:a.rota} : null;
}

// abre o painel no perfil e contexto do acesso (demais filtros e a cascata no padrão; no grupo, o Total), na aba inicial
// do perfil: a Executiva em todos (no perfil Rota ela se chama "Rota"; até 08/12/2026 a Rota abria no Volume, R-UI-16)
function aplicaAcesso(a){
  // Diretoria e Back Office desenham com o completo (o arquivo por gerência só vem com Gerência, Supervisão e Rota)
  if(FONTE.gc && !['gc', 'sv', 'rota'].includes(a.perfil)) return voltaAoCompleto(()=>aplicaAcesso(a));
  ACESSO = a;
  evoAberto.ks.clear();      // Evolução contra o mês anterior: cada entrada começa com as categorias recolhidas
  abrirPor = 'nivel';        // "Abrir por" da Executiva: cada entrada começa no nível do filtro
  escopoAcima = false;       // escopo da Executiva: cada entrada começa no do acesso
  FONTE.band = false;
  SEGB = {chave:null, esc:{}}; // seletor Mista | Segmentada das abas: cada entrada começa na Mista
  limpaBuscaEx();
  RL.rota = '';             // tela da rota: cada entrada começa com Clientes de hoje aberto e os dias/itens no padrão
  if(typeof BOS!=='undefined' && BOS.analiseZera) BOS.analiseZera();  // Análises: filtros das telas no padrão (a tela escolhida fica)
  sel = a.perfil==='dir' ? {...sel, modo:'dir', dgc:'', sv:'', rota:''} : {...sel, modo:'gc', gc:a.gc, sv:a.sv, rota:a.rota};
  marcaAba(EXEC);           // todos os perfis abrem na Executiva; no perfil Rota, a aba "Rota" (tela da rota, 08/12/2026)
  fecha();
  $('entrada').hidden = true;
  document.body.classList.remove('na-entrada');
  // Back Office: página própria (backoffice.js), no lugar do painel; nenhuma tela do painel é desenhada
  if(a.perfil==='bo') return BO.entra(a);
  render();
  mostraAbaAtiva();
  if($('q').value.trim()) buscaCliente();
}
function mostraEntrada(msg){
  fecha(); RS.fecha();
  if(typeof BO!=='undefined') BO.sai();     // Back Office: fecha a página própria e devolve o painel
  saiAnalises();                            // Análises da Diretoria: a página sai (os ids da faixa são os do Back Office)
  fechaCaixa(false);
  $('entMsg').textContent = msg || '';
  $('entrada').hidden = false;
  document.body.classList.add('na-entrada');
  if(FONTE.gc) voltaAoCompleto(()=>{});    // a entrada lista as 16 gerências: o completo (a tela de carga cobre)
}
// casa, virada do dia ou acesso que não vale mais: apaga o acesso guardado e volta para a entrada
function saiDoAcesso(msg){
  // Back Office: a virada do dia (e o acesso que não vale mais) lembra a gerência para a próxima entrada; a casa, não
  _gcBoGuardada = msg && ACESSO && ACESSO.perfil==='bo' ? ACESSO.gc : '';
  ACESSO = null;
  apagaSessao();
  mostraEntrada(msg);
}
/* Ao carregar (depois do payload) e ao fechar o Resumo aberto por link: reabre o acesso guardado ou mostra a entrada.
   Diretoria guardada antes da senha (sem v): apaga e pede a senha; guardado de outro dia de trabalho (ou sem 'dia'):
   apaga e avisa; que não vale mais no payload: apaga e avisa. */
function entradaOuAcesso(){
  const s = leSessao();
  if(!s) return mostraEntrada('');
  if(s.perfil==='bo' && gcBackOffice(s.gc)) _gcBoGuardada = s.gc;
  // perfil com senha (Diretoria, Back Office) guardado antes dela (sem v): pede a senha de novo
  if(PERFIL_SENHA[s.perfil] && s.v!==SESSAO_VERSAO){
    apagaSessao(); return mostraEntrada(s.perfil==='bo' ? MSG_ENTRADA.senhaBo : MSG_ENTRADA.senha);
  }
  if(!s.dia || s.dia!==diaTrabalho()){ apagaSessao(); return mostraEntrada(MSG_ENTRADA.reiniciado); }
  const v = validaAcesso(s);
  if(!v){ apagaSessao(); return mostraEntrada(MSG_ENTRADA.indisponivel); }
  aplicaAcesso({...v, dia:s.dia});
}
// virada do dia de trabalho com o painel aberto (ao voltar para a aba e a cada online): volta para a entrada
function confereDia(){
  if(!ACESSO || ACESSO.dia===diaTrabalho()) return false;
  saiDoAcesso(MSG_ENTRADA.reiniciado);
  return true;
}
/* Payload novo com o painel aberto: o acesso ainda vale? Se vale, a parte travada continua a dele (no grupo, a escolha
   do seletor fica enquanto tiver dados; senão volta para o Total). */
function confereAcesso(){
  if(!ACESSO) return true;
  const v = validaAcesso(ACESSO);
  if(!v){ saiDoAcesso(MSG_ENTRADA.indisponivel); return false; }
  const a = ACESSO = {...v, dia:ACESSO.dia};
  if(a.perfil==='gc' && sel.gc!==a.gc && !(ehGrupo(a.gc) && membrosGc(a.gc).includes(sel.gc) && DATA[sel.gc]))
    sel = {...sel, gc:a.gc, sv:'', rota:''};
  if(a.perfil==='sv') sel = {...sel, gc:a.gc, sv:a.sv};
  if(a.perfil==='rota') sel = {...sel, gc:a.gc, sv:a.sv, rota:a.rota};
  if(a.perfil==='bo') sel = {...sel, gc:a.gc, sv:'', rota:''};
  return true;
}
document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible'){ confereDia(); confereOnline(); } });

// escolha feita (senha da Diretoria ou a última etapa da caixa): grava o acesso do dia e abre o painel
function entraCom(escolha){
  const v = validaAcesso(escolha);
  fechaCaixa(false);
  if(!v){ $('entMsg').textContent = MSG_ENTRADA.indisponivel; return; }     // a caixa só lista o que vale
  const a = {...v, dia:diaTrabalho()};
  gravaSessao(a);
  aplicaAcesso(a);
}

/* Caixa de seleção (diálogo): 1ª etapa = gerências; na Supervisão e na Rota, 2ª etapa = a lista da gerência escolhida,
   com "← Gerências". Na Diretoria, a mesma caixa com o campo "Senha" e "Entrar" (o único campo de texto da entrada) e
   "← Voltar" (fecha). Foco na primeira opção (no campo, na Diretoria), Tab preso na caixa, setas entre as opções, ESC,
   × e clique fora fecham (o foco volta ao botão do perfil); a lista rola dentro da caixa. */
let CAIXA = null, _focoCaixa = null;     // {perfil, gc, senhaOk}: gc '' = 1ª etapa; senão a gerência (ou grupo) escolhida
function abreCaixa(perfil){
  _focoCaixa = document.activeElement;
  $('entMsg').textContent = '';
  CAIXA = {perfil, gc:'', senhaOk:false};
  $('entCaixa').hidden = false;
  pintaCaixa();
}
// a caixa está no campo de senha (perfil com senha que ainda não acertou)
const naSenha = () => !!CAIXA && !!PERFIL_SENHA[CAIXA.perfil] && !CAIXA.senhaOk;
function fechaCaixa(devolveFoco = true){
  if($('entCaixa').hidden) return;
  $('entCaixa').hidden = true;
  if(CAIXA && PERFIL_SENHA[CAIXA.perfil]) $('entOpcoes').innerHTML = '';    // descarta o campo (e o que foi digitado)
  CAIXA = null;
  if(devolveFoco && _focoCaixa && _focoCaixa.focus) _focoCaixa.focus({preventScroll:true});
}
const opcaoCaixa = (attr, valor, rotulo, off) =>
  `<button type="button" data-${attr}="${esc(valor)}"${off ? ' disabled' : ''}>${esc(rotulo)}</button>`;
function pintaCaixa(){
  const {perfil, gc} = CAIXA, nome = perfil==='sv' ? 'supervisão' : 'rota';
  $('entCaixaTit').textContent = PERFIS[perfil].toUpperCase();
  // perfis com senha: "← Voltar" (fecha a caixa) nas duas etapas; nos outros, "← Gerências" só na 2ª
  $('entVoltar').textContent = PERFIL_SENHA[perfil] ? '← Voltar' : '← Gerências';
  $('entVoltar').hidden = !gc && !PERFIL_SENHA[perfil];
  if(naSenha()) return pintaSenha();
  let html;
  if(!gc){
    $('entCaixaSub').textContent = 'Escolha a gerência';
    html = opcoesGc().map(o => opcaoCaixa('gc', o.chave, o.rotulo + (!o.livre ? ' · em breve' : o.ok ? '' : ' · sem dados'),
                                          !o.ok)).join('');
  } else {
    $('entCaixaSub').textContent = `${rotuloGc(gc)} · escolha a ${nome}`;
    const gcs = membrosGc(gc).filter(g => DATA[g]);
    html = gcs.map(g => {
      const itens = perfil==='sv' ? svsDaEntrada(g).map(s => opcaoCaixa('sv', s, rotuloSv(s)))
        : rotasDaEntrada(g).map(r => { const c = titulo(nodo(g, r).consultor);
            return opcaoCaixa('rota', r, c ? `Rota ${r} · ${c}` : `Rota ${r}`); });
      // no grupo, o nome de cada gerência antes da lista dela
      return itens.length ? (gcs.length > 1 ? `<div class="entSecao">${esc(rotuloGc(g))}</div>` : '') + itens.join('') : '';
    }).join('') || `<div class="entVazio">Nenhuma ${nome} disponível nesta gerência.</div>`;
  }
  $('entOpcoes').innerHTML = html;
  $('entOpcoes').scrollTop = 0;
  ($('entOpcoes').querySelector('button:not([disabled])') || $('entFechar')).focus({preventScroll:true});
}
// Diretoria e Back Office: campo de senha (o Enter e o "Entrar" enviam o formulário)
function pintaSenha(){
  $('entCaixaSub').textContent = 'Digite a senha';
  $('entOpcoes').innerHTML = `<form class="entSenha" id="entSenhaForm" novalidate>
    <input id="entSenha" class="entCampo" type="password" placeholder="Senha" aria-label="Senha" autocomplete="off"
      autocapitalize="off" autocorrect="off" spellcheck="false">
    <div class="entSenhaMsg" id="entSenhaMsg" role="alert"></div>
    <button type="submit" class="entEntrar" id="entEntrar">Entrar</button></form>`;
  $('entOpcoes').scrollTop = 0;
  $('entSenha').focus({preventScroll:true});
  $('entSenhaForm').onsubmit = e => { e.preventDefault(); confereSenha(); };
}
/* hash da senha (hex minúsculo): SHA-256 de "drotas:" + senha normalizada (sem espaços nas pontas, MAIÚSCULAS), UTF-8 */
const normalizaSenha = s => String(s == null ? '' : s).trim().toUpperCase();
async function hashSenha(s){
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('drotas:' + normalizaSenha(s)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const temCripto = () => !!(window.isSecureContext !== false && window.crypto && crypto.subtle && window.TextEncoder);
let _conferindo = false;
async function confereSenha(){
  if(_conferindo || !naSenha()) return;
  const perfil = CAIXA.perfil, campo = $('entSenha'), msg = $('entSenhaMsg'), valor = campo.value;
  msg.textContent = '';
  const falha = texto => { campo.value = ''; msg.textContent = texto; campo.focus({preventScroll:true}); };
  if(!temCripto()) return falha(MSG_SENHA.seguro);
  let ok = false, quem = '';
  _conferindo = true;
  try {
    const h = normalizaSenha(valor) ? await hashSenha(valor) : '';
    ok = !!h && hashesDoPerfil(perfil).includes(h);
    // Diretoria: o nome ligado a esta senha (pelo mesmo hash); sem nome no mapa, só "Diretoria"
    if(ok && perfil==='dir') quem = (CONFIG.DIRETORIA_NOMES || {})[h] || '';
  }
  catch(e) { ok = false; }
  finally { _conferindo = false; }
  if(!CAIXA || CAIXA.perfil!==perfil || $('entSenha')!==campo) return;     // a caixa fechou enquanto conferia
  // Diretoria entra direto; o Back Office também (só a senha): na gerência guardada ou na 1ª com dados
  if(ok && perfil==='bo') return entraCom({perfil, gc:gcInicialBo()});
  if(ok) return entraCom({perfil, quem});
  falha(MSG_SENHA.incorreta);
}
$('entOpcoes').onclick = e => {
  const b = e.target.closest('button');
  if(!b || b.disabled || !CAIXA || naSenha()) return;
  const {perfil} = CAIXA;
  if(b.dataset.gc!=null){
    // Gerência entra na gerência escolhida; Supervisão e Rota vão para a 2ª etapa
    if(perfil==='gc') return entraCom({perfil, gc:b.dataset.gc});
    CAIXA = {...CAIXA, gc:b.dataset.gc};
    return pintaCaixa();
  }
  entraCom({perfil, gc:CAIXA.gc, sv:b.dataset.sv || '', rota:b.dataset.rota || ''});
};
$('entVoltar').onclick = () => { if(CAIXA && PERFIL_SENHA[CAIXA.perfil]) return fechaCaixa(); CAIXA = {...CAIXA, gc:''}; pintaCaixa(); };
$('entFechar').onclick = () => fechaCaixa();
$('entCaixa').onclick = e => { if(e.target===$('entCaixa')) fechaCaixa(); };     // clique fora do painel
$('entCaixa').addEventListener('keydown', e=>{
  if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); fechaCaixa(); return; }
  if(e.key==='Tab'){
    const f = [...$('entCaixa').querySelectorAll('button, input')].filter(b => !b.disabled && !b.hidden);
    const i = f.indexOf(document.activeElement);
    if(e.shiftKey && i<=0){ e.preventDefault(); f[f.length-1].focus(); }
    else if(!e.shiftKey && i===f.length-1){ e.preventDefault(); f[0].focus(); }
    return;
  }
  if((e.key==='ArrowDown' || e.key==='ArrowUp') && e.target.closest('#entOpcoes') && !e.target.closest('.entSenha')){
    const ops = [...$('entOpcoes').querySelectorAll('button:not([disabled])')];
    const prox = ops[ops.indexOf(document.activeElement) + (e.key==='ArrowDown' ? 1 : -1)];
    if(prox){ e.preventDefault(); prox.focus(); }
  }
});
document.querySelectorAll('#entrada [data-perfil]').forEach(b => b.onclick = () => abreCaixa(b.dataset.perfil));
$('btnCasa').onclick = () => saiDoAcesso('');
aplicaTemaEntrada(temaEntrada());
$('entRod').innerHTML = creditosHtml('entrada');
/* ---------- painel lateral (PC): recolher / expandir ----------
   Recolhido = só os ícones (menu, abas, ↻ e casa, com o nome no title). O estado fica no aparelho ('drotas_lado') só
   como conveniência; sem armazenamento, vale só nesta visita. No celular a classe não muda nada. Sem os elementos
   (index.html antigo no cache com o app.js novo) não faz nada, para o resto do painel (e o ↻) seguir funcionando. */
const LADO = 'drotas_lado', ladoMenu = $('ladoMenu');
if($('ladoCred')) $('ladoCred').innerHTML = creditosHtml('escuro');
function recolheLado(r){
  document.body.classList.toggle('recolhido', r);
  const t = r ? 'Abrir o painel' : 'Recolher o painel';
  ladoMenu.setAttribute('aria-expanded', String(!r));
  ladoMenu.setAttribute('aria-label', t);
  ladoMenu.title = t;
}
if(ladoMenu){
  ladoMenu.onclick = () => {
    const r = !document.body.classList.contains('recolhido');
    recolheLado(r);
    try { localStorage.setItem(LADO, r ? 'recolhido' : 'aberto'); } catch(e) { /* sem armazenamento */ }
  };
  recolheLado((() => { try { return localStorage.getItem(LADO)==='recolhido'; } catch(e) { return false; } })());
}

/* ---------- busca de cliente ---------- */
let ULTIMA_BUSCA = [];   // [ {tipo:'cliente',rota,c} | {tipo:'rede',nome,membros} ], sugestão mostrada agora

/* Redes/KA: "Key Account" da Base de Clientes agrupa lojas da mesma rede.
   A busca pela rede mostra o consolidado das lojas no escopo do filtro (GC/SV/rota). */
function gruposRede(rotas){
  const map = new Map();
  for(const r of rotas){
    const grupos = (P.REDES_CLIENTE||{})[r]||{};
    for(const key in grupos){
      const g = grupos[key];
      if(!map.has(key)) map.set(key, {nome:g.nome, membros:[]});
      g.clientes.forEach(cid=> map.get(key).membros.push([r,cid]));
    }
  }
  return map;
}
function buscaRede(v, rotas){
  const vNorm = v.trim().toLowerCase();
  if(!vNorm) return null;
  const grupos = gruposRede(rotas);
  for(const g of grupos.values())
    if(g.nome.toLowerCase()===vNorm) return g;         // match exato tem prioridade
  const cands = [...grupos.values()].filter(g=>g.nome.toLowerCase().includes(vNorm));
  return cands.length===1 ? cands[0] : null;            // substring só serve se for único (senão ambíguo)
}

function escolheSugestao(i){
  const it = ULTIMA_BUSCA[i]; if(!it) return;
  $('q').value = it.tipo==='rede' ? it.nome : `${it.c[0]} — ${it.c[1]}`;
  $('qSugestoes').classList.remove('on');
  buscaCliente();
}
function buscaSugestoes(){
  const v = $('q').value.trim().toLowerCase();
  const box = $('qSugestoes');
  if(!v){ box.classList.remove('on'); box.innerHTML=''; ULTIMA_BUSCA=[]; return; }
  const rotas = rotasVisiveis();
  const out = [];
  for(const g of gruposRede(rotas).values()){
    if(g.nome.toLowerCase().includes(v)){
      out.push({tipo:'rede', nome:g.nome, membros:g.membros});
      if(out.length>=8) break;
    }
  }
  if(out.length<8){
    outer:
    for(const r of rotas){
      for(const c of (CLIENT_ROSTER[r]||[])){
        if(c[1].toLowerCase().includes(v) || String(c[0]).includes(v)){
          out.push({tipo:'cliente', rota:r, c});
          if(out.length>=8) break outer;
        }
      }
    }
  }
  ULTIMA_BUSCA = out;
  if(!out.length){ box.classList.remove('on'); box.innerHTML=''; return; }
  box.innerHTML = out.map((it,i)=>{
    if(it.tipo==='rede'){
      const rotasUnicas = [...new Set(it.membros.map(m=>m[0]))];
      return `<div class="sugItem" role="option" tabindex="0" data-i="${i}"><span class="nm">${esc(it.nome)}<span class="tagRedeSug">Rede</span></span>
        <span class="meta">${it.membros.length} lojas · rota${rotasUnicas.length>1?'s':''} ${esc(rotasUnicas.join(', '))}</span></div>`;
    }
    return `<div class="sugItem" role="option" tabindex="0" data-i="${i}"><span class="nm">${esc(it.c[1])}</span>
      <span class="meta">PV ${esc(it.c[0])} · rota ${esc(it.rota)}</span></div>`;
  }).join('');
  box.classList.add('on');
  box.querySelectorAll('.sugItem').forEach(el=>clicavel(el, ()=>escolheSugestao(Number(el.dataset.i))));
}
document.addEventListener('click', e=>{
  if(!e.target.closest('.buscaWrap')) $('qSugestoes').classList.remove('on');
});
document.addEventListener('focusin', e=>{
  if(e.target.id==='q' && ULTIMA_BUSCA.length) $('qSugestoes').classList.add('on');
});
$('q').addEventListener('keydown', e=>{
  if(e.key==='ArrowDown'){ const p = $('qSugestoes').querySelector('.sugItem'); if(p){ e.preventDefault(); p.focus(); } }
  if(e.key==='Enter' && ULTIMA_BUSCA.length===1){ e.preventDefault(); escolheSugestao(0); }
});
$('qSugestoes').addEventListener('keydown', e=>{
  const it = e.target.closest('.sugItem'); if(!it) return;
  if(e.key==='ArrowDown' && it.nextElementSibling){ e.preventDefault(); it.nextElementSibling.focus(); }
  if(e.key==='ArrowUp'){ e.preventDefault(); (it.previousElementSibling || $('q')).focus(); }
  if(e.key==='Escape'){ $('qSugestoes').classList.remove('on'); $('q').focus(); }
});

/* Barra de status de meta por cliente (aba Volume): 3 faixas de cor.
   `bloco` = [meta,real,pct,status] (0 fora do ritmo, 1 dentro do ritmo, 2 meta batida) ou null.
   As linhas de texto usam data-fit: encaixa() reduz a fonte até caber na largura real do tile. */
function tileVolume(k, bloco){
  const label = esc(P.LABELS_CURTO[k]||rotuloInd(k));
  if(!P.FONTES.venda)
    return `<div class="tileVol nd"><div class="t" data-fit="13" data-fit-min="9.5">${label}</div>
      <div class="barraWrap"><div class="barra"></div></div>
      <div class="e">sem venda</div></div>`;
  if(!bloco)
    return `<div class="tileVol nd"><div class="t" data-fit="13" data-fit-min="9.5">${label}</div>
      <div class="barraWrap"><div class="barra"></div></div>
      <div class="e">sem meta</div></div>`;
  const [meta,real,pct,status] = bloco;
  const cls = status===2?'ok':(status===1?'pace':'no');
  const rotulo = status===2?'meta batida':(status===1?'dentro do ritmo':'fora do ritmo');
  const larg = Math.max(0, Math.min(100, pct));
  const fmtNum = n => n.toLocaleString('pt-BR', {minimumFractionDigits:1, maximumFractionDigits:1});
  return `<div class="tileVol ${cls}"><div class="t" data-fit="13" data-fit-min="9.5">${label}</div>
    <div class="barraWrap"><div class="barra" style="width:${larg}%"></div></div>
    <div class="e" data-fit="10.5" data-fit-min="8.5" data-fit-quebra>${pct}% · ${rotulo}</div>
    <div class="nums" data-fit="12" data-fit-min="8">${fmtNum(real)} / ${fmtNum(meta)}</div></div>`;
}
// blocos de volume da rota, na ordem do VOLUME_CLIENTE: os 5 macros + os extras que a rota tem (Del Valle Frut na G2)
const volDaRota = r => [...GROUPS.VOLUME, ...volExtras().filter(k=>((nodo(sel.gc,r)||{}).indicators||{})[k])];
/* Real da barra por cliente = Vol Real do payload + volume online de hoje do cliente (online.json volumeCliente),
   fora do fechamento do mês. % e status recalculados com a mesma regra (modelo.bloco_cliente_com_online). */
// volume online de hoje do cliente (online.json volumeCliente; 0 sem ele)
const volCliOnline = (r, pv, k) => (((((ONLINE && ONLINE.volumeCliente)||{})[r]||{})[pv])||{})[k]||0;
function blocoVolCliente(r, pv, i, k){
  const porCliente = ((P.VOLUME_CLIENTE||{})[r]||{})[pv];
  const bloco = porCliente ? porCliente[i] : null;
  const onl = volCliOnline(r, pv, k);
  if(!bloco || P.FECHAMENTO || !onl) return bloco;
  const meta = bloco[0], real = bloco[1] + onl;
  const pct = meta ? Math.round(real/meta*100) : 0;
  return [meta, Math.round(real*10)/10, pct, pct>=100?2:(pct>=P.PACE_ONTEM_PCT?1:0)];
}
const tileCob = (k, cls, txt) =>
  `<div class="tile ${cls}"><div class="t" data-fit="13" data-fit-min="9.5">${esc(P.LABELS_CURTO[k]||rotuloInd(k))}</div><div class="e">${txt}</div></div>`;
/* Desempenho GDM e tag de geladeira (payload COMODATO_CLIENTE: [meta, faturado GDM, situação, nº de geladeiras]).
   Real = faturado do mês (mesmo filtro de NF_STATUS do Vol Real) + online de hoje (online.json gdmCliente), só em
   Refrigerantes (22/12/2026; quem filtra é o gerador, M.AGRUPADORES_GDM); Meta = META_EQPTO das geladeiras Total Ko.
   Sem geladeira: sem tag nem quadrinho. No fechamento do mês: nenhum dos dois. */
const SITUACAO_TAG = {zero:['tagVZ','Venda Zero · '], baixo:['tagBaixo','Baixo Giro · '], ok:['tagAtivo',''],
  '30d':['tagNovo','< 30 dias · ']};
const geladeiras = n => `${n} geladeira${n>1?'s':''}`;
const temGdm = () => !!(P && P.COMODATO_CLIENTE) && !P.FECHAMENTO;
function gdmCliente(r, pv){
  if(!temGdm()) return null;
  const b = (P.COMODATO_CLIENTE[r]||{})[pv]; if(!b) return null;
  const onl = ((((ONLINE && ONLINE.gdmCliente)||{})[r])||{})[pv]||0;
  return {meta:b[0], real:b[1]+onl, situacao:b[2], n:b[3]};
}
function tagGeladeira(g){
  if(!g || !SITUACAO_TAG[g.situacao]) return '';          // situação desconhecida: sem tag
  const [cls, pre] = SITUACAO_TAG[g.situacao];
  return `<span class="${cls}">${pre}${geladeiras(g.n)}</span>`;
}
// cor: Giro Zero vermelho; Baixo Giro sempre amarelo; Giro Ok verde; < 30 dias (e rede) pela venda do mês;
// situação desconhecida: sem cor
function corGdm(g){
  if(g.situacao==='zero') return 'no';
  if(g.situacao==='baixo') return 'pace';
  if(g.situacao==='ok') return 'ok';
  if(g.situacao==='30d' || g.situacao==='rede') return g.real<=0 ? 'no' : (g.real<g.meta ? 'pace' : 'ok');
  return 'nc';
}
function tileGdm(g){
  if(!g) return '';
  const pct = g.meta ? Math.round(g.real/g.meta*100) : 0;
  const fmt = n => n.toLocaleString('pt-BR', {minimumFractionDigits:1, maximumFractionDigits:1});
  return `<div class="tileVol gdm ${corGdm(g)}"><div class="t" data-fit="13" data-fit-min="9.5" data-fit-quebra>Desempenho GDM</div>
    <div class="barraWrap"><div class="barra" style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>
    <div class="e" data-fit="10.5" data-fit-min="8.5" data-fit-quebra>${pct}%</div>
    <div class="nums" data-fit="12" data-fit-min="8">${fmt(g.real)} / ${fmt(g.meta)}</div></div>`;
}
const blocoImperdoaveis = `<h4>Imperdoáveis</h4><div class="semim">Sem dado de Imperdoáveis pra essa rota.</div>`;

function buscaCliente(){
  if(aba===EXEC || aba===ANALISES) return;            // a Executiva não tem busca: a ficha volta ao trocar para uma aba de indicadores
  const v=$('q').value.trim(); if(!v){$('cli').innerHTML='';return;}
  const id=parseInt(v,10);
  const rotas = rotasVisiveis();
  let achado=null, rota=null;
  for(const r of rotas){
    const c=(CLIENT_ROSTER[r]||[]).find(x=> x[0]===id || x[1].toLowerCase()===v.toLowerCase()
      || `${x[0]} — ${x[1]}`===v);
    if(c){achado=c;rota=r;break;}
  }
  if(!achado){
    const rede = buscaRede(v, rotas);
    if(rede){ renderRede(rede); return; }
    $('cli').innerHTML='';return;
  }
  const kstt = ehKstt(achado);
  const grupo = grupoBusca();   // só os itens da aba ativa
  let chips;
  if(aba==='VOLUME'){
    // Volume não tem cobertura binária: usa a barra de status de meta por cliente (VOLUME_CLIENTE + online de hoje)
    // só os 5 macros (o Del Valle Frut da G2 saiu com o card, 21/12/2026); o índice i continua o do VOLUME_CLIENTE
    chips = volDaRota(rota).map((k,i)=> GROUPS.VOLUME.includes(k) ? tileVolume(k, blocoVolCliente(rota, achado[0], i, k)) : '').join('')
      + tileGdm(gdmCliente(rota, achado[0]));
  } else {
    chips = grupo.map(k=>{
      // Todos a Bordo: item sem meta na rota do cliente (BARRACUDA sem Heineken) não tem quadrinho de compra
      if(aba==='INCENTIVO' && !temMetaInc(k, rota)) return tileCob(k, 'na', INC_SO_FULL.includes(k) ? 'só Full' : 'sem meta');
      if(k==='KS TT' && !kstt) return tileCob(k, 'na', 'não elegível');
      if(!P.FONTES.venda) return tileCob(k, 'nd', 'sem venda');
      const ok=(((COBERTOS[rota]||{})[k])||[]).includes(achado[0]);
      return tileCob(k, ok?'ok':'no', ok?'real':'sem compra');
    }).join('');
  }
  const vzEntries = (VENDAZERO_CLIENTES[rota]||[]).filter(e=>e.pv===achado[0]);
  // Venda Zero pendente = equipamentos ainda não revertidos hoje; os revertidos contam como "Cliente ativo"
  const vzTotal = vzEntries.filter(e=>!e.revertido).reduce((s,e)=>s+e.vdz,0);
  const vzRevert = vzEntries.filter(e=>e.revertido).reduce((s,e)=>s+e.vdz,0);
  const tagVZ = vzTotal>0
    ? `<span class="tagVZ">Venda Zero · ${vzTotal} geladeira${vzTotal>1?'s':''}</span>` : '';
  const nAtivo = (((COMODATO_ATIVOS[rota]||{})[String(achado[0])])||0) + vzRevert;
  const tagAtivo = nAtivo>0
    ? `<span class="tagAtivo">${nAtivo} geladeira${nAtivo>1?'s':''}</span>` : '';
  // payload com COMODATO_CLIENTE: tag pela situação da geladeira; payload antigo: tags de antes
  const tags = (P && P.COMODATO_CLIENTE) ? tagGeladeira(gdmCliente(rota, achado[0])) : tagVZ + tagAtivo;
  $('cli').innerHTML = `<div class="cli"><h3>${esc(achado[1])}${tags}</h3>
    <div class="meta">PV ${esc(achado[0])} · ${esc(SEGS[achado[2]]||'—')} · rota ${esc(rota)} · visita ${esc(DIAS[achado[3]]||'—')}</div>
    <div class="painel">
      <div class="grid13">${chips}</div>
      ${blocoImperdoaveis}
    </div></div>`;
  encaixa($('cli'));
}
// rede: soma Meta, Real (faturado + online) e geladeiras das lojas com geladeira Total Ko; cor pela venda do mês
function gdmRede(membros){
  const gs = membros.map(([r,cid])=>gdmCliente(r, cid)).filter(Boolean);
  if(!gs.length) return null;
  return {meta: gs.reduce((a,g)=>a+g.meta,0), real: gs.reduce((a,g)=>a+g.real,0), n: gs.reduce((a,g)=>a+g.n,0),
          situacao: 'rede'};
}
/* Consolidado de rede: soma meta/real (Volume) ou cobertos/elegíveis (ICS GC, Novos Negócios)
   de todas as lojas da rede dentro do escopo de filtro atual. */
function renderRede(rede){
  const membros = rede.membros;                  // [[rota,cid], ...]
  const rotasUnicas = [...new Set(membros.map(m=>m[0]))];
  const grupo = grupoBusca();
  let chips;
  if(aba==='VOLUME'){
    const ks = grupo;   // só os 5 macros (sem o Del Valle Frut, 21/12/2026)
    chips = ks.map(k=>{
      let metaSum=0, realSum=0, temMeta=false;
      membros.forEach(([r,cid])=>{
        const i = volDaRota(r).indexOf(k);
        const bloco = i<0 ? null : blocoVolCliente(r, cid, i, k);
        if(bloco){ metaSum+=bloco[0]; realSum+=bloco[1]; temMeta=true; }
      });
      if(!temMeta || metaSum<=0) return tileVolume(k, null);
      const pct = Math.round(realSum/metaSum*100);
      const status = pct>=100?2:(pct>=P.PACE_ONTEM_PCT?1:0);
      return tileVolume(k, [Math.round(metaSum*10)/10, Math.round(realSum*10)/10, pct, status]);
    }).join('') + tileGdm(gdmRede(membros));
  } else {
    chips = grupo.map(k=>{
      if(!P.FONTES.venda) return tileCob(k, 'nd', 'sem venda');
      let elegiveis=0, cobertos=0;
      membros.forEach(([r,cid])=>{
        const c = (CLIENT_ROSTER[r]||[]).find(x=>x[0]===cid);
        if(k==='KS TT' && (!c || !ehKstt(c))) return;   // fora do denominador, igual ao cliente avulso
        if(aba==='INCENTIVO' && !temMetaInc(k, r)) return;   // Todos a Bordo: só as lojas de rotas com meta do item
        elegiveis++;
        if((((COBERTOS[r]||{})[k])||[]).includes(cid)) cobertos++;
      });
      if(elegiveis===0) return tileCob(k, 'na', aba==='INCENTIVO' ? 'sem meta' : 'não elegível');
      const cls = cobertos===elegiveis ? 'ok' : (cobertos===0 ? 'no' : 'parcial');
      return tileCob(k, cls, `${cobertos}/${elegiveis} lojas`);
    }).join('');
  }
  let vzTotal = 0, vzRevertR = 0;
  membros.forEach(([r,cid])=>{
    (VENDAZERO_CLIENTES[r]||[]).filter(e=>e.pv===cid).forEach(e=>{ if(e.revertido) vzRevertR += e.vdz; else vzTotal += e.vdz; });
  });
  const tagVZ = vzTotal>0
    ? `<span class="tagVZ">Venda Zero · ${vzTotal} geladeira${vzTotal>1?'s':''}</span>` : '';
  let nAtivoR = vzRevertR;
  membros.forEach(([r,cid])=>{ nAtivoR += ((COMODATO_ATIVOS[r]||{})[String(cid)])||0; });
  const tagAtivoR = nAtivoR>0
    ? `<span class="tagAtivo">${nAtivoR} geladeira${nAtivoR>1?'s':''}</span>` : '';
  const rotaTxt = rotasUnicas.length>1 ? `rotas ${rotasUnicas.join(', ')}` : `rota ${rotasUnicas[0]}`;
  const gR = gdmRede(membros);
  const tags = (P && P.COMODATO_CLIENTE) ? (gR ? `<span class="tagAtivo">${geladeiras(gR.n)}</span>` : '')
    : tagVZ + tagAtivoR;
  $('cli').innerHTML = `<div class="cli"><h3>${esc(rede.nome)}<span class="tagRede">Rede</span>${tags}</h3>
    <div class="meta">${membros.length} loja${membros.length>1?'s':''} · ${esc(rotaTxt)}</div>
    <div class="painel">
      <div class="grid13">${chips}</div>
      ${blocoImperdoaveis}
    </div></div>`;
  encaixa($('cli'));
}
$('q').oninput = () => { buscaSugestoes(); buscaCliente(); };

// reencaixa os textos quando a largura muda (rotação do celular, janela redimensionada)
{ let t; addEventListener('resize', ()=>{ clearTimeout(t); t = setTimeout(()=>encaixa(), 150); }); }

/* ---------- versão nova do código ----------
   A versão do painel aberto é a <meta name="versao"> (o deploy troca "dev" pelo hash de frontend/ sem data/); a do
   servidor vem de versao.json, sem cache. Diferente: faixa "Nova versão disponível" acima do cabeçalho (só com o
   painel aberto; o CSS a esconde na entrada). "Atualizar" (e o ↻ do cabeçalho) baixa de novo, sem o cache do
   navegador, a página, CSS, JS, manifest, versao.json e os dois JSONs, e só então recarrega; sem conexão, avisa e
   não recarrega. Nenhuma chave do localStorage é apagada: o painel reabre no mesmo acesso. */
const VERSAO = ((document.querySelector('meta[name="versao"]') || {}).content || '').trim() || 'dev';
const versaoLigada = () => VERSAO !== 'dev';
let versaoServidor = null, versaoAdiada = null, modoAviso = '';
const MSG_AVISO = {nova:'Nova versão disponível', atualizando:'Atualizando o painel', erro:'Sem conexão. Tente de novo.'};

// modo: '' (sem faixa) | 'nova' | 'atualizando' | 'erro'
function mostraAviso(modo){
  modoAviso = modo;
  $('aviso').hidden = !modo;
  const ocupado = modo==='atualizando';
  $('avisoTxt').textContent = ocupado && versaoServidor && versaoServidor!==VERSAO ? MSG_AVISO.nova : (MSG_AVISO[modo] || '');
  $('avisoAtualizar').textContent = ocupado ? 'Atualizando…' : 'Atualizar';
  $('avisoAtualizar').disabled = $('avisoDepois').disabled = $('btnRecarga').disabled = ocupado;
  $('btnRecarga').setAttribute('aria-busy', String(ocupado));
}
// falha de rede, 404 ou resposta estranha: silêncio (sem faixa, sem erro)
async function confereVersao(){
  if(!versaoLigada()) return;
  let v;
  try{
    const r = await fetch(`${CONFIG.VERSAO_URL}?t=${Date.now()}`, {cache:'no-store'});
    if(!r.ok) return;
    v = (await r.json()).versao;
  }catch(e){ return; }
  if(typeof v!=='string' || !v) return;
  versaoServidor = v;
  if(modoAviso==='atualizando' || modoAviso==='erro') return;
  if(v===VERSAO) return mostraAviso('');
  if(versaoAdiada && versaoAdiada.versao===v && Date.now() < versaoAdiada.ate) return;
  versaoAdiada = null;
  mostraAviso('nova');
}
async function atualizaPainel(){
  if(modoAviso==='atualizando') return;
  mostraAviso('atualizando');
  const urls = [location.origin + location.pathname,
    ...[...document.querySelectorAll('link[rel=stylesheet], link[rel=manifest], script[src]')].map(e => e.href || e.src)];
  if(versaoLigada()) urls.push(CONFIG.VERSAO_URL);      // em desenvolvimento não existe
  // os dados EM USO: os da opção (índice, payload e online em data/gc/) ou os completos; se os da opção falharem, os
  // completos (é para eles que o painel volta ao recarregar)
  const completos = [CONFIG.PAYLOAD_URL, CONFIG.ONLINE_URL].map(u => CONFIG.DATA_BASE + u);
  const g = FONTE.gc, daOpcao = g && [CONFIG.GC_INDICE, g.payload, g.online].map(u => CONFIG.DATA_BASE + CONFIG.GC_DIR + u);
  const baixa = urls => Promise.all(urls.map(async u => {
    const r = await fetch(u, {cache:'reload'});
    if(!r.ok) throw new Error(`${u}: HTTP ${r.status}`);
    await r.arrayBuffer();                              // até o fim: o cache do navegador fica com o arquivo novo
  }));
  try{
    await Promise.all([baixa(urls), daOpcao ? baixa(daOpcao).catch(e => (avisaGc(e.message), baixa(completos)))
                                            : baixa(completos)]);
  }catch(e){ return mostraAviso('erro'); }
  location.reload();
}
$('btnRecarga').onclick = atualizaPainel;
$('avisoAtualizar').onclick = atualizaPainel;
$('avisoDepois').onclick = () => {
  if(versaoServidor && versaoServidor!==VERSAO) versaoAdiada = {versao:versaoServidor, ate:Date.now() + CONFIG.VERSAO_ADIA_MS};
  mostraAviso('');
};

/* ---------- carga dos JSONs ---------- */
// cache:'no-cache' revalida com ETag: só baixa de novo quando o arquivo mudou no servidor.
async function buscaJson(nome){
  const r = await fetch(CONFIG.DATA_BASE + nome, {cache:'no-cache'});
  if(!r.ok) throw new Error(`${nome}: HTTP ${r.status}`);
  return r.json();
}
async function puxaOnline(){
  confereDia();      // virou o dia de trabalho com o painel aberto: volta para a entrada
  confereVersao();   // em paralelo; não atrasa o online
  try{
    ONLINE_BRUTO = await buscaOnline();
    aplicaOnline();    // só o online do dia de trabalho de hoje entra nos números
    render();
  }catch(e){ console.warn('online.json indisponível', e); confereOnline(); }
}
// o online da fonte em uso: o da opção (data/gc/) ou o completo; o da opção que falhar volta para o completo
async function buscaOnline(){
  const g = FONTE.gc;
  if(g) try{ return await buscaJson(CONFIG.GC_DIR + g.online); }
        catch(e){ avisaGc(`${g.online} indisponível (${e.message})`); }
  return buscaJson(CONFIG.ONLINE_URL);
}

/* ---------- arquivo por gerência (Etapa B, 14/12/2026; README, "Arquivos por gerência") ----------
   Os perfis Gerência, Supervisão e Rota leem o payload e o online da OPÇÃO da entrada em data/gc/ (a gerência sozinha,
   ou o grupo 'IT+MO' no perfil Gerência; na Supervisão e na Rota, a opção cujo ARQUIVOS[*].gerencias tem a gerência
   delas), com os nomes do indice.json — o selo da rodada (sem ele, a pasta não vale). O arquivo é uma cópia filtrada do
   completo, com as mesmas chaves: nenhum número muda. Ficam no completo: a entrada, a Diretoria, o Back Office (e o
   Caderno), o link ?resumo= e o BAND da Gerência na Executiva (soma as 16 gerências). Qualquer problema (sem índice,
   opção fora dele, arquivo com HTTP ≠ 200, JSON inválido, sem a gerência do acesso em DATA, acesso que não vale no
   arquivo) = console.warn e o completo, até a próxima carga do payload (que tenta de novo). O índice é revalidado a cada
   carga do payload, não a cada online. */
// gc = {chave, payload, online} da opção em uso (null = os completos); band = o completo veio do BAND da Gerência
const FONTE = {gc:null, carga:0, band:false};
const avisaGc = m => console.warn(`Arquivo por gerência: ${m}; usando o arquivo completo.`);
// o acesso pede o arquivo da opção? (Gerência com o BAND ligado: o completo)
const querGc = a => !!a && ['gc', 'sv', 'rota'].includes(a.perfil) && !(a.perfil==='gc' && a===ACESSO && escopoAcima);
// a opção do acesso no índice: no perfil Gerência a própria chave (gerência ou grupo); na Supervisão e na Rota, a que
// tem a gerência delas
function opcaoDoIndice(ind, a){
  const arqs = ind && typeof ind==='object' ? ind.ARQUIVOS : null;
  if(!arqs || typeof arqs!=='object') return null;
  const tem = k => Array.isArray((arqs[k] || {}).gerencias) && arqs[k].gerencias.includes(a.gc);
  const chave = a.perfil==='gc' ? (Object.prototype.hasOwnProperty.call(arqs, a.gc) ? a.gc : '') : Object.keys(arqs).find(tem);
  const e = chave ? arqs[chave] : null;
  const nome = x => x && typeof x.arquivo==='string' && x.arquivo ? x.arquivo : '';
  if(!e || !nome(e.payload) || !nome(e.online)) return null;
  return {chave, payload:nome(e.payload), online:nome(e.online), gerencias:Array.isArray(e.gerencias) ? e.gerencias : []};
}
// índice + payload da opção; null (com o aviso) se algo falhar
async function buscaGc(a){
  let ind;
  try{ ind = await buscaJson(CONFIG.GC_DIR + CONFIG.GC_INDICE); }
  catch(e){ return avisaGc(`sem ${CONFIG.GC_INDICE} (${e.message})`), null; }
  const op = opcaoDoIndice(ind, a);
  if(!op) return avisaGc(`o índice não traz a opção de ${a.gc}`), null;
  let p;
  try{ p = await buscaJson(CONFIG.GC_DIR + op.payload); }
  catch(e){ return avisaGc(`${op.payload} indisponível (${e.message})`), null; }
  // a gerência do acesso tem de estar no arquivo (no grupo, pelo menos uma das duas, como o temDados)
  const gcs = a.perfil==='gc' && op.gerencias.length ? op.gerencias : [a.gc];
  const D = p && typeof p==='object' ? p.DATA : null;
  if(!D || typeof D!=='object' || !gcs.some(g => D[g] && typeof D[g]==='object'))
    return avisaGc(`${op.payload} sem a gerência ${a.gc}`), null;
  return {p, op};
}
/* Carga do payload que o acesso `a` pede (ACESSO; o guardado, ao abrir; null = o completo): aplica e devolve true se a
   FONTE mudou (o online da nova fonte chega no próximo puxaOnline: o da outra cobre a mesma gerência, a tela é a mesma);
   só a falha do completo lança. completo = força o completo
   (BAND). Uma carga começada depois descarta a anterior. */
async function carregaPayload(a, completo){
  const n = ++FONTE.carga, antes = FONTE.gc ? FONTE.gc.online : '';
  const r = !completo && querGc(a) ? await buscaGc(a) : null;
  if(n!==FONTE.carga) return false;
  if(r){
    const sel0 = sel;
    aplicaPayload(r.p);
    if(validaAcesso(a)){ FONTE.gc = r.op; return antes!==r.op.online; }
    avisaGc(`o acesso não vale em ${r.op.payload}`);
    sel = sel0;
  }
  const p = await buscaJson(CONFIG.PAYLOAD_URL);
  if(n!==FONTE.carga) return false;
  aplicaPayload(p);
  FONTE.gc = null;
  return antes!=='';
}
/* A entrada, a Diretoria e o Back Office desenham com o completo: com o arquivo por gerência em memória, a tela de carga
   cobre a espera pelo completo (payload e online) e só então segue (fn). */
async function voltaAoCompleto(fn){
  $('carga').hidden = false;
  try{
    await carregaPayload(null, true);
    ONLINE_BRUTO = await buscaOnline().catch(e => (console.warn('online.json indisponível', e), ONLINE_BRUTO));
    aplicaOnline();
  }catch(e){ $('cargaTxt').textContent = 'Não foi possível carregar os dados. Atualize a página.'; return; }
  fn();
  $('carga').hidden = true;
}
