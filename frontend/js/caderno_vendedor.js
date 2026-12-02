/* =====================================================================
   CADERNO DO VENDEDOR (tela e PDF) — Frente 2, PN-78 (R-BO-09, R-BO-10, R-BO-11, R-BO-12).
   Nível "Vendedor" da aba Caderno do Back Office: UMA folha A4 PAISAGEM por rota, impressa de manhã em preto e
   branco, frente e verso, para o consultor levar na rota. À esquerda o placar da rota no mês; à direita a carteira
   de clientes do dia (o que VENDER e o que POSITIVAR em cada um).

   Arquivo próprio (e não mais um bloco do caderno.js) porque a folha do vendedor é outra folha — outra orientação,
   outra quebra (por cliente, não por cartão), outro rodapé e uma chave nova do payload (CADERNO_CLIENTES) —, e assim o
   caderno.js das folhas de GC e SV fica como estava: dele este arquivo só USA o montaCaderno (as células do placar),
   o cadCartoesDe (a regra dos cartões), o cadSegmento, o cadSvsComFolha e as constantes de rótulo.
   Carrega ANTES do caderno.js (index.html): por isso nada do caderno.js é lido no topo deste arquivo, só dentro de
   funções, que rodam depois de todos os scripts carregados.

   Relatório MATINAL (R-BO-06, R-RIT-01): só o payload.json. Nada de ONLINE, puxaOnline, REVERTIDO_HOJE,
   OPORTUNIDADE_HOJE, SEM_COMPRA_HOJE, revertidoHoje, oportunidadeHoje, semDadoHoje nem Date: a data vem do payload.

   NENHUM NÚMERO NOVO:
   - placar: cada célula é a célula da linha DESTA ROTA no cartão do mesmo item na folha da SUPERVISÃO — sai do próprio
     montaCaderno, chamado com os cartões do consultor (escopo.cartoes), e a linha da rota é lida de lá;
   - VENDER: os pares [índice em IND_VOL, meta do dia] da CADERNO_CLIENTES, só com o valor formatado (1 casa);
   - POSITIVAR: o bitmask `cobertos` da CADERNO_CLIENTES lido pelo NOME do item em IND_COB, filtrado pelo que a rota
     tem com meta (o bloco do indicador no payload ou o da CADERNO_ITENS) e pelo segmento do cliente no KS TT;
   - positivado / total: contagem desses mesmos itens.

   - montaCadernoVendedor(P, escopo): PURA (sem DOM, sem ONLINE, sem relógio) -> as folhas de cada rota do escopo.
   - CV: o desenho das folhas e o PDF (A4 paisagem). Os seletores ficam no CAD (caderno.js), que chama o CV.
   ===================================================================== */

/* ---------- parte pura ---------- */

/* Geometria da folha (A4 paisagem a 96 dpi) e da carteira. UM lugar só: o caderno_vendedor lê daqui a quebra em
   folhas, os testes leem daqui o limite, e a documentação aponta para cá.
   `maxClientes` é o teto de clientes por folha (decisão da Karen, R-BO-09): para passar a 25, troque SÓ este número —
   a quebra por altura continua valendo, então folha com clientes de duas linhas leva menos (ver o PR: 25 clientes de
   duas linhas não cabem na altura medida; com uma linha cabem).
   As alturas são as do CSS (o bloco "Caderno do vendedor" do app.css usa os mesmos números): `corpo` é a altura FIXA da
   faixa do meio da folha, e a carteira cabe em `corpo` menos o título dela. As larguras dos textos são ESTIMADAS por
   cima (cadCvLargura): a conta nunca promete uma linha que o navegador quebraria em duas (a Parte AS mede). */
const CAD_CV = Object.freeze({
  maxClientes: 20,
  larg: 1123, alt: 794,
  corpo: 660,                 // altura da faixa do meio (placar | carteira) = --cv-corpo do app.css
  // carteira: largura da coluna (o CSS dá 567 px; a conta usa um pouco menos), título, borda+padding de cada
  // cliente, altura de UMA linha (nome ou formas), coluna do nome, coluna positivado/total e o vão entre colunas
  carteira: Object.freeze({larg: 560, titulo: 16, pad: 8, linha: 12, nome: 150, posTot: 40, gapCol: 6}),
  forma: Object.freeze({px: 6.5, pad: 7, gap: 3}),   // pad = as duas bordas internas da forma, somadas
  nome: Object.freeze({px: 7.5, icone: 11}),
  // placar: título, cabeçalho de cada bloco, linha do nome do item e cada linha de selos embaixo dele; `item` é a
  // largura da coluna do item (os selos quebram nela) menos o padding
  placar: Object.freeze({titulo: 16, bloco: 13, nome: 9.5, selo: 7.5, item: 160}),
});
// os 4 segmentos do KS TT (M.SEGMENTOS_KS_TT do back-end; o mesmo KSTT_SEG do app.js)
const CAD_CV_KSTT = new Set(['LANCHONETE', 'RESTAURANTE', 'BOTECO', 'PADARIAS']);
// o extra do painel: nunca no VENDER (o item DEL VALLE FRUT da planilha é quem aparece, para não sair duas vezes)
const CAD_CV_FORA_VENDER = ['VOL DEL VALLE FRUT'];
const CAD_CV_SEM_CARTEIRA = 'Carteira do dia indisponível (fechamento, dia não útil ou dado não carregado)';
const CAD_CV_SEM_META_DIA = 'meta do dia não carregada';

/* Largura ESTIMADA de um texto, em px, POR CIMA: a quebra das formas e do nome em linhas sai daqui, e o navegador
   nunca precisa de mais linhas do que a conta prometeu (a Parte AS confere a altura de cada cliente no navegador).
   A tabela é a largura de cada caractere da Inter no peso 800 — o mais grosso da folha, então vale para qualquer
   peso —, em em, medida no Chromium e arredondada para CIMA; algarismos com a largura do maior (a folha usa
   tabular-nums); caractere fora da tabela conta como o mais largo (W). Mais 2% de folga. */
const CAD_CV_EM = (() => {
  const g = {.22: ' ', .29: 'IÍijlí', .36: ".,:;'!·", .37: 'ft', .39: '|()', .4: '/', .43: 'r', .48: '-', .57: 'L',
    .58: 's', .59: 'FJazáâãà', .6: 'ckxç', .61: 'EÉÊeéê', .62: 'ovyóôõ', .64: 'bdghnpquúü', .66: 'P', .67: 'BRS',
    .68: 'TZ', .69: '&+', .7: '0123456789', .73: 'DUÚÜ', .74: 'K', .75: 'CHÇ', .76: 'GY', .77: 'NX', .78: 'OÓÔÕ',
    .79: 'AQVÁÂÃÀ', .87: 'w', .93: 'm', .95: 'M', 1.03: '%', 1.08: 'W'};
  const m = {};
  for(const w in g) for(const c of g[w]) m[c] = Number(w);
  return m;
})();
function cadCvLargura(txt, px){
  let em = 0;
  for(const ch of String(txt == null ? '' : txt)) em += CAD_CV_EM[ch] || 1.08;
  return em * px * 1.02;
}
/* quantas linhas um conjunto de caixas de larguras `ws` ocupa numa faixa de largura `W` (quebra gulosa, como o
   flex-wrap do navegador) */
function cadCvLinhas(ws, W, gap){
  if(!ws.length) return 0;
  let n = 1, x = 0;
  for(const w of ws){
    if(x > 0 && x + gap + w > W){ n++; x = w; } else x = x > 0 ? x + gap + w : w;
  }
  return n;
}
// primeiro + último nome capitalizados; "ROTA SEM VENDEDOR" (qualquer caixa) ou vazio = "Sem vendedor" (R-ESC-14)
function cadNomeCurto(s){
  const n = String(s == null ? '' : s).trim();
  if(!n || /SEM\s+VENDEDOR/i.test(n)) return 'Sem vendedor';
  const p = n.split(/\s+/);
  return NUCLEO.titulo(p.length > 1 ? p[0] + ' ' + p[p.length - 1] : p[0]);
}
const cadCvPlanilha = () => typeof CAD_PLANILHA_CV !== 'undefined' && CAD_PLANILHA_CV ? CAD_PLANILHA_CV : null;
/* A rota tem página? Só pela planilha do vendedor: `escoposRota[rota].pagina === true` (mistas, segmentadas e as 12
   Cokenet; Neutraliza e virtuais não têm, decisão da Karen de 26/11). Rota fora da planilha = sem página. */
function cadCvTemPagina(rota){
  const PL = cadCvPlanilha(), e = PL && PL.escoposRota ? PL.escoposRota[rota] : null;
  return !!(e && e.pagina === true);
}
// as rotas COM PÁGINA de uma supervisão, em ordem natural (as ocultas das EV* e as virtuais nunca)
const cadCvRotas = (P, gc, sv) => cadRotasSv(P, gc, sv)
  .filter(r => cadCvTemPagina(r) && !NUCLEO.ehVirtual(P, r)).sort(NUCLEO.ordemNatural);
/* Segmento da folha: o da rota na planilha do vendedor; `null` (as Cokenet) = o da supervisão no CAD_PLANILHA.escopos
   e, se também for null, o da gerência — a MESMA premissa do Caderno da SV (cadSegmento). */
function cadCvSegmento(gc, sv, rota){
  const PL = cadCvPlanilha(), e = PL && PL.escoposRota ? PL.escoposRota[rota] : null;
  return (e && e.segmento) || cadSegmento(gc, sv);
}
/* Os itens da folha do vendedor: as linhas de cargo CONSULTOR da planilha do vendedor MAIS as de cargo TODOS do
   CAD_PLANILHA (valem para todos os níveis), filtradas pelo segmento da rota, pela MESMA regra dos cartões do Caderno
   (cadCartoesDe: um item por par fonte+chave, todos os programas como selos, macros na frente, depois a ordem dos
   programas). Venda Zero (tipo REVERSÃO) não entra (R-BO-12 f): só VOLUME, FATURAMENTO e COBERTURA viram item. */
function cadCvItens(gc, sv, rota, macros){
  const CV = cadCvPlanilha(), PL = typeof CAD_PLANILHA !== 'undefined' ? CAD_PLANILHA : null;
  if(!CV || !PL || !Array.isArray(CV.itens) || !Array.isArray(PL.itens) || !Array.isArray(PL.ordemProgramas)) return null;
  const linhas = [...CV.itens.filter(l => l.cargo === 'CONSULTOR'), ...PL.itens.filter(l => l.cargo === 'TODOS')];
  return cadCartoesDe(linhas, () => true, cadCvSegmento(gc, sv, rota), macros, PL.ordemProgramas);
}
// 'AAAA-MM-DD' -> 'dd/mm/aaaa' (vazio fora do formato)
const cadCvDataBR = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };

/* As folhas de cada rota do escopo. escopo = {gc, sv, rota} (uma rota) ou {rotas: [{gc, sv, rota}, ...]} (o PDF de
   uma supervisão ou de uma gerência, na ordem da tela). Rota sem página na planilha não entra. */
function montaCadernoVendedor(P, escopo){
  const e = escopo || {};
  const lista = Array.isArray(e.rotas) ? e.rotas : [{gc: e.gc, sv: e.sv, rota: e.rota}];
  const memo = new Map();       // uma folha da supervisão por (sv, segmento): as rotas da mesma SV reaproveitam
  const rotas = lista.filter(x => x && x.rota && cadCvTemPagina(x.rota)).map(x => cadCvRota(P, x, memo));
  return {escopo: e, rotas, folhas: rotas.flatMap(r => r.folhas)};
}

function cadCvRota(P, alvo, memo){
  const N = NUCLEO, {gc, sv, rota} = alvo;
  const D = (P && P.DATA) || {}, nodo = ((D[gc] || {})[sv] || {})[rota] || {};
  const T = P.TOTAL_DIAS_UTEIS, fech = !!P.FECHAMENTO, G = P.GROUPS || {};
  const its = cadCvItens(gc, sv, rota, G.VOLUME || []);
  const seg = its ? its.segmento : cadCvSegmento(gc, sv, rota);
  const tipoDe = new Map();                       // fonte|chave -> VOLUME / FATURAMENTO / COBERTURA
  if(its) for(const c of [...its.vol, ...its.cob]) tipoDe.set(c.fonte + '|' + c.chave, c.tipo);

  /* ---- placar: a linha desta rota em cada cartão da folha da supervisão, com os itens do consultor ----
     O montaCaderno é chamado no nível Supervisão com `cartoes` = os itens desta folha; cada célula da linha da rota
     é, por construção, a célula da rota no cartão daquele item (R-BO-09). */
  let placar = [];
  if(its){
    const chave = sv + '|' + seg;
    let m = memo && memo.get(chave);
    if(!m){ m = montaCaderno(P, {nivel: 'sv', gc, sv, cartoes: its}); if(memo) memo.set(chave, m); }
    const cartoes = m.folhas.flatMap(f => f.cartoes);
    const linha = c => {
      const l = c.linhas.find(x => x.cod === rota);
      const tipo = tipoDe.get(c.fonte + '|' + c.k);
      return {k: c.k, fonte: c.fonte, tipo, rotulo: c.rotulo, selo: c.selo, tag: c.tag,
        semMeta: !l || !!l.semMeta, semDado: !!(l && l.semDado),
        atras: l ? l.atras : null, cels: l ? l.cels.map(x => ({txt: x.txt, cls: x.cls})) : []};
    };
    const linhas = cartoes.map(linha);
    placar = [['VOLUME', 'Volume'], ['FATURAMENTO', 'Faturamento'], ['COBERTURA', 'Cobertura']]
      .map(([t, titulo]) => ({tipo: t, titulo, cob: t !== 'VOLUME', linhas: linhas.filter(l => l.tipo === t)}))
      .filter(b => b.linhas.length);
  }
  const itensFolha = placar.flatMap(b => b.linhas);

  /* ---- a carteira do dia (CADERNO_CLIENTES) ---- */
  const CC = P.CADERNO_CLIENTES;
  const doDia = CC && CC.ROTAS ? CC.ROTAS[rota] : null;
  const disponivel = !!(doDia && Object.keys(doDia).length);
  const clientes = [];
  if(disponivel){
    const ivol = Array.isArray(CC.IND_VOL) ? CC.IND_VOL : [], icob = Array.isArray(CC.IND_COB) ? CC.IND_COB : [];
    const nomeDe = new Map(), segDe = new Map();
    for(const c of [...(P.CLIENT_ROSTER || {})[rota] || [], ...(P.CLIENTES_HOJE || {})[rota] || []]){
      nomeDe.set(String(c[0]), c[1]); segDe.set(String(c[0]), (P.SEGS || [])[c[2]]);
    }
    // ordem de CLIENTES_HOJE; quem está na chave e não na agenda vai para o fim, na ordem da chave
    const agenda = ((P.CLIENTES_HOJE || {})[rota] || []).map(c => String(c[0])).filter(pv => pv in doDia);
    const vistos = new Set(agenda);
    const ordem = [...agenda, ...Object.keys(doDia).filter(pv => !vistos.has(pv))];
    // o que a ROTA tem com meta > 0, por item de cobertura da folha (o bloco do indicador ou o do item da planilha)
    const CI = P.CADERNO_ITENS;
    const metaRota = it => {
      if(it.fonte === 'ind'){ const b = (nodo.indicators || {})[it.k]; return !!(b && !b.unavailable && b.meta > 0); }
      const tab = CI && Array.isArray(CI.IND_COB) ? CI.IND_COB : null;
      const i = tab ? tab.indexOf(it.k) : -1;
      const par = i < 0 ? null : (((CI.ROTAS || {})[rota] || {}).c || [])[i];
      return !!(par && par[0] > 0);
    };
    const cob = itensFolha.filter(it => it.tipo === 'COBERTURA' && metaRota(it))
      .map(it => ({k: it.k, rotulo: it.rotulo, bit: icob.indexOf(it.k)}))
      .filter(it => it.bit >= 0);              // item fora do IND_COB: não dá para saber se comprou -> fora da conta
    const vol = itensFolha.filter(it => it.tipo === 'VOLUME' && !CAD_CV_FORA_VENDER.includes(it.k))
      .map(it => ({k: it.k, rotulo: it.rotulo, i: ivol.indexOf(it.k)})).filter(it => it.i >= 0);
    const um = (n, casas) => n.toLocaleString('pt-BR', {minimumFractionDigits: casas, maximumFractionDigits: casas});
    const bitDe = (bits, i) => Math.floor((Number(bits) || 0) / Math.pow(2, i)) % 2 === 1;
    for(const pv of ordem){
      const [vender, bits, b2b] = doDia[pv] || [];
      let vend = null;
      if(Array.isArray(vender)){
        const v = new Map(vender.map(([i, x]) => [i, x]));
        vend = vol.filter(it => v.get(it.i) > 0)
          .map(it => ({k: it.k, rotulo: it.rotulo, qtd: um(Math.round(v.get(it.i) * 10) / 10, 1)}));
      }
      const segCli = cadSemAcento(segDe.get(pv) || '').toUpperCase();
      const validos = cob.filter(it => it.k !== 'KS TT' || CAD_CV_KSTT.has(segCli));
      const feitos = validos.filter(it => bitDe(bits, it.bit));
      clientes.push({pv, nome: nomeDe.get(pv) || 'PV ' + pv, b2b: b2b === 1 ? 1 : b2b === 0 ? 0 : null,
        vender: vend, positivar: validos.filter(it => !bitDe(bits, it.bit)).map(it => ({k: it.k, rotulo: it.rotulo})),
        positivado: feitos.length, total: validos.length});
    }
  }

  /* ---- altura de cada cliente (aritmética de constantes, como o cadLinhasGrade dos cartões) ----
     Mista: o nome divide a 1ª linha com o VENDER e o POSITIVAR vem embaixo, na largura toda. Segmentada: o nome divide
     a 1ª linha com o POSITIVAR e o VENDER vem embaixo. Nada é cortado: o que não cabe numa linha vai para a seguinte e
     o cliente fica mais alto — e a folha leva menos clientes. */
  const K = CAD_CV.carteira, F = CAD_CV.forma, NM = CAD_CV.nome;
  const mista = seg !== 'SEGMENTADA';
  // VENDER: rótulo normal + quantidade em negrito; POSITIVAR: rótulo em negrito; o aviso sem meta do dia: texto solto
  const largForma = f => f.txt != null ? cadCvLargura(f.txt, F.px)
    : f.qtd != null ? F.pad + cadCvLargura(f.rotulo + ' ' + f.qtd, F.px)
    : F.pad + cadCvLargura(f.rotulo, F.px);
  const formasVender = c => c.vender == null ? [{txt: CAD_CV_SEM_META_DIA}] : c.vender;
  const larguraA = K.larg - K.nome - K.posTot - 2 * K.gapCol, larguraB = K.larg - K.posTot - K.gapCol;
  function linhasNome(c){
    const W = K.nome, pal = String(c.nome).split(/\s+/).filter(Boolean);
    let n = 1, x = c.b2b === 1 ? NM.icone : 0;
    const esp = cadCvLargura(' ', NM.px);
    for(const p of pal){
      const w = cadCvLargura(p, NM.px);
      if(x > 0 && x + esp + w > W){ n++; x = 0; }
      if(x === 0){ x = w; while(x > W){ n++; x -= W; } }    // palavra maior que a faixa: quebra dentro dela
      else x += esp + w;
    }
    return n;
  }
  for(const c of clientes){
    const A = mista ? formasVender(c) : c.positivar, B = mista ? c.positivar : formasVender(c);
    const la = cadCvLinhas(A.map(largForma), larguraA, F.gap), lb = cadCvLinhas(B.map(largForma), larguraB, F.gap);
    c.linhas = {nome: linhasNome(c), a: la, b: lb};
    c.altura = K.pad + (Math.max(linhasNome(c), la, 1) + lb) * K.linha;
  }

  /* ---- folhas: até CAD_CV.maxClientes clientes e até a altura da carteira; o cliente nunca é partido ---- */
  const cabe = CAD_CV.corpo - K.titulo;
  const grupos = [];
  let atual = [], usado = 0;
  for(const c of clientes){
    if(atual.length && (atual.length >= CAD_CV.maxClientes || usado + c.altura > cabe)){
      grupos.push(atual); atual = []; usado = 0;
    }
    atual.push(c); usado += c.altura;
  }
  if(atual.length || !grupos.length) grupos.push(atual);
  // placar: se nem ele couber no corpo (muitos itens), a folha cresce — nunca corta linha (caso-limite)
  const PZ = CAD_CV.placar;
  const linhasSelo = l => l.selo ? cadCvLinhas(l.selo.split(' · ').map((x, i, a) =>
    cadCvLargura(x + (i < a.length - 1 ? ' ·' : ''), F.px)), PZ.item, cadCvLargura(' ', F.px)) : 1;
  for(const b of placar) for(const l of b.linhas) l.altura = PZ.nome + linhasSelo(l) * PZ.selo;
  const altPlacar = PZ.titulo + placar.reduce((a, b) => a + PZ.bloco + b.linhas.reduce((x, l) => x + l.altura, 0), 0);
  const altCarteira = Math.max(0, ...grupos.map(g => K.titulo + g.reduce((a, c) => a + c.altura, 0)));
  const altura = Math.max(CAD_CV.alt, Math.ceil(CAD_CV.alt + Math.max(altPlacar, altCarteira) - CAD_CV.corpo));

  /* ---- cabeçalho e rodapé ---- */
  const tipoPlan = ((cadCvPlanilha() || {}).escoposRota || {})[rota] || {};
  const dataCart = CC && CC.DATA ? cadCvDataBR(CC.DATA) : '';
  const cab = {rota, segmento: seg || '', tipoRota: tipoPlan.tipo || '',
    dia: dataCart ? `${dataCart}${P.DIA_SEMANA ? ' · ' + P.DIA_SEMANA : ''}` : `Dia útil ${P.DIA_HOJE} de ${T}`,
    pessoas: [['Consultor', cadNomeCurto(nodo.consultor)], ['Supervisor', cadNomeCurto((P.NOME_SUPERVISOR || {})[sv])],
      ...(P.GERENTE_NOMES && P.GERENTE_NOMES[gc] ? [['Gerente', cadNomeCurto(P.GERENTE_NOMES[gc])]] : [])],
    barra: fech ? `Fechamento ${P.MES_LABEL || ''}`
      : `Dia útil ${P.DIA_ONTEM} de ${T} · ritmo esperado ${P.PACE_ONTEM_PCT == null ? '—' : P.PACE_ONTEM_PCT + '%'}`};
  const tags = [];
  for(const l of itensFolha) if(l.tag && !tags.some(x => x.tag === l.tag))
    tags.push({tag: l.tag, texto: CAD_TAG_SEGMENTO[l.k].segmentos});
  const rod = {visitas: clientes.length, rotulo: `ROTA ${rota} · ${sv} · GC.${gc}`, tags};

  const n = grupos.length, verso = n % 2 === 1;      // R-BO-10: número ímpar de folhas ganha um verso em branco
  const folhas = grupos.map((g, i) => ({rota, gc, sv, verso: false, parte: i + 1, partes: n + (verso ? 1 : 0),
    cab, placar, clientes: g, disponivel, mista, rod, altura}));
  if(verso) folhas.push({rota, gc, sv, verso: true, parte: n + 1, partes: n + 1, cab, placar: [], clientes: [],
    disponivel, mista, rod, altura: CAD_CV.alt});
  return {rota, gc, sv, segmento: seg, cab, placar, clientes, disponivel, folhas};
}

/* Rotas de um escopo do PDF, na ordem da tela: a rota; as rotas com página da supervisão; ou as de cada supervisão
   com folha da gerência (cadSvsComFolha), cada uma com as rotas dela em ordem natural. PURA. */
function cadCvEscopoPdf(P, tipo, gc, sv, rota){
  if(tipo === 'rota') return rota && cadCvTemPagina(rota) ? [{gc, sv, rota}] : [];
  const svs = tipo === 'sv' ? [sv] : cadSvsComFolha(P, gc);
  return svs.flatMap(s => cadCvRotas(P, gc, s).map(r => ({gc, sv: s, rota: r})));
}

/* ---------- a tela e o PDF (navegador) ---------- */
const CV = (()=>{
  /* PDF: A4 paisagem a 96 dpi (1123 x 794 px), o mesmo molde do Caderno (palco fora da tela, uma página por vez).
     As constantes que vêm do caderno.js são lidas DENTRO das funções (este arquivo carrega antes dele). */
  const ESCALA = 1.5, QUALIDADE = 0.85, CONFIRMA = 12;
  const TXT = {botao: 'Caderno do vendedor em PDF', semConexao: 'Sem conexão para gerar o PDF',
    erro: 'Não foi possível gerar o PDF', vazio: 'Nenhuma rota com página neste escopo'};
  const ESCOPOS = [['rota', 'a rota'], ['sv', 'todas as rotas da supervisão'], ['gc', 'todas as rotas da gerência']];
  const COLS = [['ma', 'R. M.A'], ['meta', 'Meta'], ['real', 'Real'], ['dif', 'Dif'], ['pct', '%'],
                ['tend', 'Tend.', 'Ritmo'], ['pv', 'Pré-v.'], ['dia', 'Meta dia']];
  // ícone do B2B (celular), SVG em traço preto: o sentido não depende de cor
  const CELULAR = '<svg class="cadCvCel" viewBox="0 0 10 14" width="7" height="10" aria-label="B2B" role="img">' +
    '<rect x="1" y=".75" width="8" height="12.5" rx="1.5" fill="none" stroke="#111" stroke-width="1.2"/>' +
    '<line x1="4" y1="11" x2="6" y2="11" stroke="#111" stroke-width="1.2" stroke-linecap="round"/></svg>';
  let ocupado = false;
  const $$ = id => document.getElementById(id);
  const tagHtml = t => t ? `<span class="cadTag">${esc(t)}</span>` : '';
  const seta = a => a == null ? '' : a ? '<span class="cadCvSeta" title="atrás">▼</span>'
    : '<span class="cadCvSeta" title="no ritmo">△</span>';

  function cabHtml(f){
    const c = f.cab;
    return `<header class="cadCvCab">
      <div class="cadLogos">${CAD_LOGOS.map(([cls, src, alt, w, h]) =>
        `<img class="${cls}" src="${src}" alt="${esc(alt)}" width="${w}" height="${h}">`).join('')}</div>
      <div class="cadCvRota"><span>ROTA</span><b>${esc(c.rota)}</b></div>
      ${c.segmento ? `<span class="cadTipo">${esc(c.segmento)}</span>` : ''}
      <div class="cadCvDia">${esc(c.dia)}</div>
      <div class="cadCvPessoas">${c.pessoas.map(([r, n]) =>
        `<span><small>${esc(r)}</small> <b>${esc(n)}</b></span>`).join('')}</div>
      <div class="cadCvBarra">${esc(c.barra)}</div>
    </header>`;
  }
  function placarHtml(f){
    const linha = l => {
      const nome = `<th scope="row" class="cadCvItem">${tagHtml(l.tag)}<b>${esc(l.rotulo)}</b>${
        l.selo ? `<small class="cadCvSelos">${esc(l.selo)}</small>` : ''}</th>`;
      if(l.semMeta){
        const c = l.cels;
        return `<tr data-k="${esc(l.k)}">${nome}<td class="ma">${esc((c[0] || {}).txt || '')}</td>` +
          `<td class="cadCvSemMeta" colspan="5">${l.semDado ? esc(CAD_SEM_DADO) : 'sem meta'}</td>` +
          `<td class="pv">${esc((c[6] || {}).txt || '')}</td><td class="dia"></td></tr>`;
      }
      return `<tr data-k="${esc(l.k)}">${nome}${l.cels.map((x, i) => `<td class="${COLS[i][0]}">${esc(x.txt)}${
        COLS[i][0] === 'pct' ? seta(l.atras) : ''}</td>`).join('')}</tr>`;
    };
    const blocos = f.placar.map(b => `<tbody class="cadCvBloco" data-tipo="${esc(b.tipo)}">
      <tr class="cadCvBlocoCab"><th scope="col" class="cadCvItem">${esc(b.titulo)}</th>${
        COLS.map(([k, r, rc]) => `<th scope="col" class="${k}">${esc(b.cob && rc ? rc : r)}</th>`).join('')}</tr>
      ${b.linhas.map(linha).join('')}</tbody>`).join('');
    return `<div class="cadCvPlacar"><h4 class="cadCvTit">Desempenho da rota no mês</h4>
      <table class="cadCvTab"><colgroup><col class="cadCvCItem">${COLS.map(([k]) =>
        `<col class="cadCvC-${k}">`).join('')}</colgroup>${blocos}</table></div>`;
  }
  const formaV = x => `<span class="cadCvF cadCvVender">${esc(x.rotulo)} <b>${esc(x.qtd)}</b></span>`;
  const formaP = x => `<span class="cadCvF cadCvPositivar">${esc(x.rotulo)}</span>`;
  function clienteHtml(c, mista){
    const vend = c.vender == null ? `<span class="cadCvNada">${esc(CAD_CV_SEM_META_DIA)}</span>`
      : c.vender.map(formaV).join('');
    const posi = c.positivar.map(formaP).join('');
    const [a, b] = mista ? [vend, posi] : [posi, vend];
    return `<div class="cadCvCli" data-pv="${esc(c.pv)}" data-alt="${c.altura}">
      <div class="cadCvNome">${c.b2b === 1 ? CELULAR : ''}${esc(c.nome)}</div>
      <div class="cadCvA">${a}</div>
      <div class="cadCvPos"><b>${c.positivado}</b> / ${c.total}</div>
      ${b ? `<div class="cadCvB">${b}</div>` : ''}
    </div>`;
  }
  function carteiraHtml(f){
    const corpo = !f.disponivel ? `<p class="cadCvIndisp">${esc(CAD_CV_SEM_CARTEIRA)}</p>`
      : f.clientes.map(c => clienteHtml(c, f.mista)).join('');
    return `<div class="cadCvCart"><h4 class="cadCvTit">Carteira de clientes · o que falta hoje</h4>${corpo}</div>`;
  }
  function rodapeHtml(f){
    const r = f.rod;
    const tags = r.tags.map(x => `${tagHtml(x.tag)} ${esc(x.texto)}`).join(' · ');
    return `<footer class="cadCvRod">
      <p class="cadCvLeg"><span class="cadCvF cadCvVender">VENDER <b>0,0</b></span> meta do dia do cliente, em caixas ·
        <span class="cadCvF cadCvPositivar">POSITIVAR</span> item de cobertura que falta no mês ·
        ▼ atrás · △ no ritmo (tendência/ritmo do mês) · ${CELULAR} compra pelo B2B (digitalizado) ·
        positivado / total = itens de cobertura da folha já comprados no mês${tags ? ' · ' + tags : ''}</p>
      <p class="cadCvDef">${esc(CAD_DEFINICOES)}</p>
      <p class="cadCvPe"><span>Visitas realizadas ______ / ${r.visitas}</span>` +
        `<span class="cadCvPg">${esc(r.rotulo)} · folha ${f.parte}/${f.partes}</span></p>
    </footer>`;
  }
  /* A MESMA marcação da tela e do PDF. Sem `op`, dentro do .cadRola (a rolagem lateral fica na caixa, nunca na
     página); com `op.pdf`, crua, para o palco. O verso (R-BO-10) é a folha só com o cabeçalho. */
  function folhaHtml(f, op){
    const o = op || {};
    const estilo = f.altura !== CAD_CV.alt ? ` style="height:${f.altura}px"` : '';
    const miolo = `<section class="cadCv${f.verso ? ' cadCvVerso' : ''}" data-rota="${esc(f.rota)}" ` +
      `data-parte="${f.parte}"${f.verso ? ' data-verso="1"' : ''}${estilo}>${cabHtml(f)}${f.verso ? '' :
      `<div class="cadCvCorpo">${placarHtml(f)}${carteiraHtml(f)}</div>${rodapeHtml(f)}`}</section>`;
    return o.pdf ? miolo : `<div class="cadRola">${miolo}</div>`;
  }
  const paginaHtml = (f, i, n) => `<div class="cadCvPag"${f.altura === CAD_CV.alt ? '' :
    ` style="height:${f.altura}px"`}>${folhaHtml(f, {pdf: true})}<div class="cadFolio">Folha ${i} de ${n}</div></div>`;

  /* ---------- PDF ---------- */
  const espera = () => new Promise(r => setTimeout(r, 0));
  const btn = () => $$('cadCvPdf');
  function repoe(){ const b = btn(); if(!b) return; b.disabled = false; b.removeAttribute('aria-busy'); b.textContent = TXT.botao; }
  function avisa(curta, longa){
    const el = $$('cadMsg'); if(el) el.textContent = longa || curta;
    const b = btn(); if(!b) return;
    b.textContent = curta; clearTimeout(avisa.t);
    avisa.t = setTimeout(() => { if(!ocupado) repoe(); }, 5000);
  }
  // nome do escopo no arquivo e no título: a rota, a supervisão ou a gerência
  const nomeEscopo = (tipo, e) => tipo === 'rota' ? e.rota : tipo === 'sv' ? e.sv : e.gc;
  // 'AAAA-MM-DD' -> 'AAAAMMDD'; sem a data da carteira, a do payload pelo RT.diaArq() (R-RIT-02: nunca o relógio)
  const diaArq = P => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(((P && P.CADERNO_CLIENTES) || {}).DATA || '');
    return m ? m[1] + m[2] + m[3] : RT.diaArq(); };
  const paginas = (P, tipo, e) => montaCadernoVendedor(P, {rotas: cadCvEscopoPdf(P, tipo, e.gc, e.sv, e.rota)}).folhas;

  async function exporta(P, tipo, e){
    if(ocupado || !P || !e) return;
    const b = btn(); if(!b) return;
    const pags = paginas(P, tipo, e), n = pags.length;
    if(!n){ avisa(TXT.vazio); return; }
    if(n > CONFIRMA && !confirm(`Exportar ${n} páginas?`)) return;
    ocupado = true;
    b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = 'Preparando…';
    let palco = null, msg = '', longa = '';
    try{
      if(document.fonts) await document.fonts.ready;
      try{
        await Promise.all([RS.carregaScript(CONFIG.CDN.html2canvas, 'html2canvas'),
                           RS.carregaScript(CONFIG.CDN.jspdf, 'jspdf')]);
      }catch(err){ msg = TXT.semConexao; return; }
      palco = document.createElement('div'); palco.className = 'cad-palco cadCvPalco';
      palco.setAttribute('aria-hidden', 'true');
      document.body.appendChild(palco);
      const L = CAD_CV.larg;
      const pdf = new window.jspdf.jsPDF({orientation: 'landscape', unit: 'px', format: [L, pags[0].altura],
        hotfixes: ['px_scaling'], compress: true});
      for(let i = 0; i < n; i++){
        const alt = pags[i].altura;
        b.textContent = `Gerando ${i + 1}/${n}`;
        palco.innerHTML = paginaHtml(pags[i], i + 1, n);
        let canvas = await html2canvas(palco.firstElementChild, {scale: ESCALA, backgroundColor: '#ffffff',
          useCORS: true, width: L, height: alt, windowWidth: L, windowHeight: alt, logging: false});
        if(i > 0) pdf.addPage([L, alt], 'landscape');
        pdf.addImage(canvas.toDataURL('image/jpeg', QUALIDADE), 'JPEG', 0, 0, L, alt);
        canvas.width = canvas.height = 0; canvas = null;
        await espera();
      }
      palco.remove(); palco = null;
      const nome = nomeEscopo(tipo, e);
      pdf.setProperties({title: `Caderno do Vendedor · ${nome} · dia útil ${P.DIA_ONTEM}/${P.TOTAL_DIAS_UTEIS}`,
        author: 'Comercial Bandeirantes'});
      const nomeArq = `Caderno_Vendedor_${String(nome).replace(/[^\w.+-]+/g, '_')}_${diaArq(P)}.pdf`;
      if(await RS.salvaPdf(pdf.output('blob'), nomeArq) === 'salvo'){ msg = 'PDF salvo'; longa = 'PDF salvo: ' + nomeArq; }
    }catch(err){ msg = TXT.erro; }
    finally{
      if(palco) palco.remove();
      ocupado = false;
      repoe();
      if(msg) avisa(msg, longa);
    }
  }

  return {TXT, ESCOPOS, folhaHtml, paginaHtml, exporta, paginas, diaArq, nomeEscopo,
    ocupado: () => ocupado};
})();
