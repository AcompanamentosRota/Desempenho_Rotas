# CLAUDE.md — Desempenho de Rotas (Comercial Bandeirantes)

Painel estático (GitHub Pages) + gerador Python que lê o SAP Datasphere via OData.
Visão geral, variáveis de ambiente e passo a passo para humanos: `README.md`.

## Estrutura e comandos

- `frontend/`: site publicado. JS clássico (sem build, sem módulos ES): `config.js` → `nucleo.js` → `prioridades.js` → `app.js` → `resumo.js` → `ritmo.js` → `resumo_vendas.js` → `fechamentos.js` → `backoffice_staff.js` → `backoffice.js` → `caderno_planilha.js` (dados da planilha de segmentação, gerado) → `caderno_planilha_cv.js` (a do caderno do vendedor, cargo CONSULTOR, gerado) → `caderno_vendedor.js` → `caderno.js` → `main.js`,
  todos com `defer` e compartilhando globais (`P`, `DATA`, `sel`, `RS`, `RT`, `FECH`, `BOS`, `BO`, `CAD`, `NUCLEO`, `PRIO`...). Dados em `frontend/data/` (gerados, não editar à mão).
- `backend/`: `odata/` (cópia do kit `C:\Users\luan.arantes\Documents\Teste_ODATA`, sem pandas), `gerador/`, `scripts/`, `tests/`.
- Testes (sem rede, stdlib `unittest`): `cd backend && python -m unittest discover -s tests -t .`
- Gerar dados: `cd backend && python scripts/gerar.py --forcar` (fora de 07:00-18:59 BRT só roda com `--forcar`).
  `--rota 111` grava em `backend/saida/rota_111/`; `--saida DIR` muda o destino.
- Conferir mapeamento contra a fonte: `python scripts/descobrir.py` → `backend/saida/descoberta/relatorio.md`.
- Conferir tendência/fechamento com dados reais: workflow manual "Conferir tendência" (`conferir-tendencia.yml`,
  input `hoje` opcional) → artifact com `relatorio_tendencia.md` + `payload.json`/`online.json` (sem commit).
  `gerar.py --hoje AAAA-MM-DD --saida DIR` simula a data (o cron não usa).
  Local: `python scripts/conferir_tendencia.py --saida DIR` (DIR fora do repo; nunca `frontend/data`).
- Tela do SAC por dia: `backend/conferencia/sac/refri_AAAA-MM-DD.csv` (`;`, `GC;Real;Meta;Tendencia;MetaDia`, 1ª linha
  `#` = fonte e horário; formato no README). Lida pela seção 4 (aceite, OK/DIVERGE por célula; sem o arquivo: "sem
  tela do SAC para esta data") e pela E7 (diferenças por rota contra o SAC, só com o CSV do dia). Nada fixo no script.
  A E7 imita o gerador (rota oculta das EV*, meta do dia pela rota da meta) e só relata; as colunas que só ela lê
  (supervisão e gerência da meta) ficam como `COL_*` no próprio script.
  Achado de 20/10/2026 (E7 com dado real): o SAC soma Real e meta do dia de Refrigerantes pela gerência comercial do
  cliente no modelo de vendas (`M.ColMeta.GC_COMERCIAL`; resíduo ≤ 1 cx nas 16), sem excluir rotas. A diferença era
  toda de clientes hoje em rotas EV* (Real −407 cx; meta do dia −1.071 cx, com a meta numa rota do painel). Decisão da
  Karen no mesmo dia: o Real das EV* entra na rota oculta da gerência e a meta do dia vai pela rota da meta (abaixo).
  O par G2/G3 (−71/−71) não era transferência entre elas (EV1 → G2; EVF/EV5/EV1 → G3).
- E8 do conferir (sempre, mês de hoje): descoberta do incentivo "Todos a Bordo 3.0" (cobertura de cervejas; itens em
  `ITENS_INCENTIVO` do script, com a chave interna sugerida `INC ...`). Só relata, antes da aba "Todos a Bordo": agrupadores
  com HEINEKEN/EISENBAHN/CERVEJ/600 (venda e meta), item → agrupador por `chave_texto` (sem acento, caixa, espaço ou
  pontuação), meta por gerência/rota com FULL x BARRACUDA pela meta de Heineken (`portfolio`/`divisao_portfolio`, só
  nas rotas normais: sem Neutraliza e virtuais; e o que mudaria sem as rotas T<nn>, `ROTA_T`), online de hoje e
  realizado. Definição da Karen (20/10/2026): BARRACUDA = filial com CD da Heineken; rota com meta de Heineken = FULL,
  sem = BARRACUDA; supervisão e gerência mistas ficam com a da maioria das rotas (SV.G2.1: 4 de 7 = FULL); empate
  fica sem informação (`portfolio` → None; "—" na tabela, fora das listas e das comparações). Supervisão = a do painel
  (`sv_rota_painel`, regra do payload). `META_COBERTURA` não é somada pelo servidor (vem uma linha por valor): a E8 usa
  o maior por rota, como `fontes.carregar_metas`. Como ler: README, "Descoberta do incentivo".
  Achado de 20/10/2026 (E8 com dado real): os 5 itens existem como agrupador na venda e na meta ('Cervejas', 'Heineken',
  'Eisenbahn - 600ml', 'Heineken - 600ml', 'Cervejas 600ml Retornavel'; há também variantes '... - 600ml Vr' só na
  venda). Desde a aba Todos a Bordo, Heineken, Eisenbahn - 600ml e Heineken - 600ml estão no gerador (chaves INC; abaixo). Sem meta de
  Heineken em nenhuma rota normal: AP, AT, G3, PA, DI, GU; com meta só em A37 (AN), 111 (G1) e 211-214 (G2); nas
  demais, todas as rotas normais têm meta, exceto R11, I19, C28 e as rotas T<nn>. Pela maioria (Heineken e Heineken
  600ml iguais): BARRACUDA AN AP AT G1 G2 G3 PA DI GU; FULL RV SL PO IT MO UR RI; única supervisão diferente da
  gerência: SV.G2.1 (FULL); sem empates; sem as T<nn>, nada muda.
- E9 do conferir (`SEM_COMPRA_MES`): roda DEPOIS do gerar.py, sobre o payload.json que ele gravou
  (`conferir_tendencia.py --saida DIR --e9 DIR/payload.json [--e9-duracao S]`, sem rede, acrescentada ao relatório; o
  workflow "Conferir tendência" já chama). Por gerência: Σ tamanho das listas x Σ `semCompra`, rotas com divergência,
  `SEM_COMPRA_HOJE` contido, KB que a chave acrescenta (limite de atenção 8 MB) e tempo. Só contagens e códigos de rota.
- E10 do conferir (sempre, antes da seção 9; descoberta da Etapa 8, "Evolução contra o mês anterior"; `mes_anterior`):
  o mesmo dia útil no mês anterior ao de referência (`corte_mes_anterior`, desde a Etapa 8b em
  `backend/gerador/mes_anterior.py` com `consulta_volume`/`real_por_rota`/`meta_volume_por_rota`/`filtro_ate`; o
  conferir importa de lá: N = DIA_ONTEM limitado ao total do anterior; no fechamento, o anterior INTEIRO; data pelo
  calendário do Datasphere, sem as linhas do mês anterior pelo cálculo local; corte inclusive = véspera do dia útil N+1,
  com os dias não úteis logo depois do N). Até o corte (`DATA_MOVIMENTO le`,
  só no `$filter`): Vol Real (5 macros, status do Vol Real; por rota do cliente e da meta), META_NEG e cobertura (rota x
  cliente e só rota x agrupador; sem NF cancelada, `M.FILTRO_SEM_NF_CANCELADA`, como o gerador e a E8e desde
  26/10/2026), cada filtro conferido contra o mês inteiro e a curva diária BAND, com linhas e tempo.
  Amostra `E10_AMOSTRA` (G1 AP IT) + BAND e Refrigerantes por gerência, como o card (rota oculta das EV* com meta 0 nos
  macros com Real; cobertura só nas rotas com meta; KS TT). Custo no gerador (~64 s hoje) e peso da chave
  `MES_ANTERIOR` (com e sem coberturas), riscos (`DS_GERENCIA_COM_Chave_Meta_SAP` por mês;
  `CD_ROTA_Clien` = rota ATUAL do cliente) e as 7 decisões da Karen. Só relata; grava `e10_mes_anterior.json` (`ARQ_E10`,
  `resumo_e10`: corte, Vol Real da consulta direta por rota, EV* por gerência, curva até o corte, E10d) ao lado do
  relatório, para a E11. Como ler: README, "Mês anterior no mesmo dia útil"; testes: `test_mes_anterior.py` (Datasphere
  simulado `ConsultaE10`).
- E11 do conferir (`MES_ANTERIOR` do payload gerado; como a E9, depois do gerar.py, sem rede:
  `conferir_tendencia.py --saida DIR --e11 DIR/payload.json [--e9-duracao S] [--e11-tempo S] [--e11-espera S]`; o
  workflow chama no passo "E9 e E11" com `mes_anterior_s`/`mes_anterior_espera_s` do `GITHUB_OUTPUT` do gerar.py): Real de
  cada macro na chave x consulta direta da E10 (o que fica fora: sem indicador, EV* sem rota oculta, fora do painel;
  resíduo) x curva diária; Refrigerantes por gerência x E10d (chave e Real de hoje do payload); tamanho; tempo; rotas
  (null, EV*, total); caso (normal, limitado, fechamento). Só contagens e códigos de rota. Testes:
  `test_mes_anterior_payload.py` (o sintético do front + setembro/26 pelo `ConsultaE10`).
- E12 do conferir (`negHoje`, Neg de hoje; README "Neg de hoje"): com rede, depois da E10 (`neg_hoje_conferencia`: a
  consulta nova pela rota da curva, o caso exato de cada rota x macro e o tempo; grava `e12_neg_hoje.json`, `ARQ_E12`) e do
  payload gravado (`--e12 DIR/payload.json [--e12-tempo S]`, sem rede; também junto da `--e11`, então o workflow já a
  traz): por gerência e BAND nos 5 macros, Σ negHoje x Σ negRestante, %, casos (DIRETO/CURVA/SEM_CURVA/SEM_META_ROTA/
  SEM_META/EV*/null), violações (fora de 0..negRestante, `TOL_E12` 0,1 cx), diferença contra o ARQ_E12 e tamanho com x sem
  o campo. Só totais, contagens e códigos de rota. Testes: `test_neg_hoje.py`.
- E13 do conferir (PN-50, Todos a Bordo com o Real como o ICS GC; do payload gravado, sem rede: `--e13 DIR/payload.json`
  ou junto da `--e11`, então o workflow já a traz; inserida no relatório ANTES da seção 9; lê o online.json ao lado): por
  gerência e BAND, nos 5 itens, meta, Real antes (só rotas com meta > 0 e a oculta das EV*, a regra de antes no mesmo
  payload) x depois (regra do `rotasInc`), %, rotas com o item, rotas com meta 0 e Real > 0 (códigos), o Real e o online
  de hoje que entram por elas, gerências sem o item (atenção se uma delas tiver rota de meta 0 com Real: a BAND soma, a
  gerência mostra "Exclusivo portfólio Full"), BAND x Σ das gerências e a invariante Cervejas / Cervejas 600ml Retornável =
  ICS GC. Aceite: por gerência, Real da branch − Real da main (mesmo payload) = o Real que entra pelas rotas de meta 0;
  metas iguais. Testes: `test_incentivo_meta_zero.py`.
- E14 do conferir (Caderno de Vendas, Frente 2; com rede, depois da E10): as duas chaves novas do payload
  (`PRE_VENDA` e `MES_ANT_CHEIO`, `backend/gerador/caderno.py`) com dado real. **E14z** (07/12/2026) a data da
  pré-venda e como foi achada: hoje, a data com o dia da semana, quantos dias corridos voltou, o `ANOMES_REF` dela, se
  é o mês de referência, o `DATA_ONTEM` (a regra antiga) e se a data mudou em relação a ele, quantas consultas a busca
  levou, o tempo e a janela; data fora do mês de referência = bloco de atenção e as comparações "o dia não pode passar
  o mês" da E14a/E14b marcadas como não aplicáveis. E14a pré-venda de volume por gerência e
  BAND ao lado do Vol Real do mês, com a razão (sanidade: um dia sozinho perto de 1/DIA_ONTEM do acumulado, nunca 0 e
  nunca mais que o mês; por rota não dá para comparar, o volume da pré-venda vai pela rota da META e o Vol Real do mês
  pela rota do CLIENTE); E14b pré-venda de cobertura por item (BAND) e por gerência ao lado da cobertura do mês, com as
  rotas x item em que o dia passou o mês (impossível: as duas contam na rota da venda); E14c mês anterior INTEIRO x o
  truncado da `MES_ANTERIOR` (volume por gerência e cobertura por item), com as violações por rota x item — o inteiro
  tem de ser >= o truncado; E14d tempo de cada consulta nova e peso de cada chave no payload; E14e rotas com `null` em
  cada chave e por quê. O truncado sai das consultas da E10 (a `ConsultaCronometrada` guarda a resposta: custo zero se a
  E10 já rodou), então a comparação de cobertura fica nos 13 itens do ICS GC e dos Novos Negócios. Só contagens, totais
  e códigos de rota. Testes: `test_caderno.py`.
- E15 do conferir (itens da planilha de segmentação, chave `CADERNO_ITENS`; sempre, mês de hoje; com rede, depois da
  E14; a parte do payload por `--e15 DIR/payload.json`, sem rede, que também roda junto da `--e11`): **E15a** a LISTA
  FECHADA (`M.ITENS_CADERNO`) CONFERIDA contra a fonte — o agrupador de cada item existe na venda e na meta, casa
  exato, e os outros agrupadores que contêm o nome do item entram só como CONTEXTO (`variantes_do_item`; desde
  30/11/2026 a E15 não descobre mais nada, e agrupador da lista ausente na fonte sai em destaque);
  **E15b** meta de cada item que entrou, por gerência, e onde NÃO há meta (o item entra com meta `null`, nunca com a
  meta de outra medida); **E15c** recorte (os `CD_PRODUTO_Produto` do item x os do macro, e o macro declarado);
  **E15d** B2B (`ORIGEM_Pedido` por valor com faturamento/cobertura/volume, `FL_DIGITALIZADO_B2B` da base e as metas
  `META_B2B`/`META_B2B_FAT` por rota); **E15e** o que a chave vai trazer, pelas funções do gerador: por gerência e
  BAND Meta, Real, %, tendência e meta do dia ao lado do Real do macro (item <= macro), tamanho e tempo; **E15f**
  aceite opcional contra `backend/conferencia/sac/itens_AAAA-MM-DD.csv` (`;`, `GC;Item;Meta;Real`, 1ª linha `#` =
  fonte e horário; tolerância 1 cx no volume e 0 cliente na cobertura; sem o arquivo: "sem tela do SAC para os itens
  nesta data") **e, desde 30/11/2026, o aceite das METAS contra os EXPORTS do SAC** como eles saem do SAC
  (`metas_itens_AAAA-MM-DD.csv` = Gerência Comercial (Meta SAP) x Agrupador Produto com Meta Cobertura e Meta Volume;
  `metas_b2b_AAAA-MM-DD.csv` = Meta B2B e Meta B2B Faturamento por gerência): CSV com aspas, vírgula e apêndice,
  lidos pelo MESMO `ler_export_sac_metas` (as medidas vêm depois da célula "Measures"; só linhas 'Gc. *' são dado) —
  **nunca mexer no `itens_*.csv`, que é o formato digitado à mão**. Por gerência x item: Σ da meta das rotas do
  payload daquela gerência x a meta do SAC do agrupador, tolerância 0,5 cx no volume, 0 cliente na cobertura e R$ 1
  no faturamento; grade OK/DIVERGE por gerência x item, total e detalhe das divergências; gerência fora do export =
  "sem SAC", nunca erro; **E15 (payload)** a chave gravada x a consulta direta da E15e (resíduo), rotas com `null`, tamanho e o
  fim das duas chaves do Caderno. Grava `e15_caderno_itens.json` (`ARQ_E15`) ao lado do relatório, para a parte sem
  rede. Só contagens, totais e códigos de rota. Testes: `test_caderno_itens.py`.
- E16 do conferir (caderno do vendedor, chaves `GERENTE_NOMES` e `CADERNO_CLIENTES`; com rede, depois da E12; a parte
  do payload por `--e16 DIR/payload.json`, sem rede, que também roda junto da `--e11`; `--e16-tempo` = o
  `caderno_clientes_s` do gerar.py): **E16a** as candidatas de "meta do dia no grão do CLIENTE" do `$metadata`
  (`E16_CANDIDATAS`), cada uma medida no MESMO filtro na amostra `E10_AMOSTRA`, com a soma por rota contra o
  `META_RECUPERAVEL_ROTA` da rota (a meta do dia do painel) e o `negHoje` bruto, e as rotas com diferença > 1 cx;
  **E16b** cobertura por cliente x `COBERTOS` do painel nos itens do painel (violações por rota x item, esperado 0, e
  quantos aparecem cobertos aqui e não no painel = compra em outra rota, por gerência) — com rede, contra o payload
  PUBLICADO; a conferência EXATA é a da parte do payload, onde as duas vivem no mesmo arquivo; **E16c** B2B (valores
  distintos de `FL_DIGITALIZADO_B2B` e, por gerência, clientes da agenda com Sim/Não/sem informação e quantos
  compraram pelo B2B no mês); **E16d** o nome do gerente (candidatas e quantos nomes por gerência; nome de pessoa
  nunca vai para o relatório); **E16e** o que as chaves vão trazer, pelas funções do gerador: rotas, clientes, média
  de itens no VENDER e no POSITIVAR, tamanho, tempo e a soma do VENDER por gerência ao lado da meta do dia da rota e
  do `negHoje` bruto; **E16f** aceite OPCIONAL contra `backend/conferencia/sac/cliente_dia_AAAA-MM-DD.csv` (`;`,
  `Rota;PV;Item;MetaDia`, 1ª linha `#` = fonte e horário, formato digitado à mão como o `itens_*.csv`), por rota x
  item com tolerância 0,1 cx — qualquer DIVERGE é para parar e relatar; sem o arquivo: "sem tela do SAC para os
  clientes nesta data". Grava `e16_caderno_clientes.json` (`ARQ_E16`). Só contagens, totais e códigos de rota e de
  gerência: **nunca nome nem código de cliente** (a Parte `TestConferirE16` do teste prova isso varrendo os PVs do
  payload no texto). Testes: `test_caderno_clientes.py`.
- E17 do conferir (o online por `DATA_MOVIMENTO` e o corte do último dia útil fechado; com rede, antes da seção 9;
  README, "O online só com os pedidos depois do último dia útil fechado"): **E17a** o online por data dentro x fora do
  corte, por gerência e macro, com a curva por dia da BAND e a sanidade contra o online que o `carregar_vendas`
  publica (só a E17 põe a data no `$select`, e SEM o termo novo: ela precisa do online cru para dizer quanto sai);
  **E17b** o Vol Real do mês com nota de HOJE e de cada data que o online ainda traz; **E17c** a sobreposição (mesmo
  cliente x macro no online e em nota da MESMA data: é aí que o painel somaria o pedido duas vezes; dentro do corte =
  dupla contagem que o filtro não resolve, fora = a que ele tira); **E17d** as colunas da linha 'WF Online', só nome e
  contagens (`FLG_PEDIDO_EXPORTADO` e `DT_FATURAMENTO_Pedido` NÃO existem no `$metadata` desta view); **E17e** antes x
  agora, com o `e17_online_dia.json` (`ARQ_E17`, só agregados) de uma rodada anterior do MESMO dia na pasta de saída
  (`conferir(..., pasta_saida=)`; o `main` passa o `--saida`). Só relata. Achado de 04/12/2026 (11:12 e 11:18): o
  online trazia 872,9 cx de 02/12 e 6.179,8 de 03/12 contra 114.420,6 de hoje; o Vol Real com nota de hoje era 0,0 em
  todos os macros e a sobreposição era de 1 par na BAND inteira (G3, 1,0 cx no online x 8,1 na nota) — o pedido
  faturado SAI da linha 'WF Online' e não há dupla contagem. Testes: `test_online_dia.py` e a Parte E17 do
  `test_conferir.py`.
- E18 do conferir (fechamentos dos meses anteriores, `frontend/data/fechamentos.json`; com rede, antes da seção 9; a
  parte do arquivo por `--e18 DIR/fechamentos.json`, sem rede, que também roda junto da `--e11`): por M-1..M-3, Meta e
  Real por gerência e BAND nos 5 macros pela regra do Flash, linhas e tempo das 3 consultas, o que fica fora, EV*,
  rotas em mais de uma gerência da meta, gerência da meta x painel de hoje, extintas; no M-1, Refrigerantes pela rota do
  cliente (`MES_ANT_CHEIO`) x pela da meta. Aceite contra `backend/conferencia/sac/flash_mes_AAAAMM_AAAA-MM-DD.csv`
  (`;`, `GC;Categoria;Real`, 1ª linha `#`; tolerância 0,5 cx; sem o arquivo: "sem Flash para este mês nesta data").
  Grava `e18_fechamentos.json` (`ARQ_E18`). O CSV de 08/12/2026 (Refrigerantes de Novembro/26, digitado pela Karen)
  tem a BAND 2 cx acima da soma das 16: fica como ela digitou. Testes: `test_fechamentos.py`.
- E19 do conferir (online de hoje dos itens da planilha, `itensCaderno`, e `COBERTOS_CADERNO`; com rede, depois da
  E18; a parte dos arquivos gerados por `--e19 DIR/payload.json [--e19-tempo S]`, sem rede, que também roda junto da
  `--e11`): E19a as duas consultas da chave (filtros, linhas, tempo) + a dos MACROS de volume (só a E19 a faz) e as
  rotas EV*/fora do painel que ficam de fora; E19b por item, o online de hoje na BAND (volume, clientes, R$) com o
  online do macro ao lado (item <= macro) e uma tabela por gerência em cada medida (`*` marca os 8 itens da Prêmia
  Band fora do painel); E19c a chave gravada x essa consulta direta (resíduo) e item <= macro por ROTA contra o
  próprio `volume` do online.json; E19d `COBERTOS_CADERNO` x o Real da `CADERNO_ITENS` por rota (resíduo, rotas com
  diferença); E19e peso em KB de cada chave nova e tempo. Grava `e19_itens_online.json` (`ARQ_E19`). Só itens,
  totais, contagens e códigos de rota: nunca nome nem código de cliente (a Parte `TestSecaoE19` prova varrendo os
  PVs e nomes do payload). Testes: `test_itens_online.py`.
- E20 do conferir (volume por CLIENTE dos itens nas rotas SEGMENTADAS, `VOLUME_CLIENTE_ITENS` e
  `itensCaderno.volumeCliente`; com rede, depois da E19; a parte dos arquivos gerados por
  `--e20 DIR/payload.json [--e20-tempo S]`, sem rede, que também roda junto da `--e11`): E20a as rotas por valor do
  campo `Segmentação Atual` da base x a planilha de segmentação do front (`frontend/js/caderno_planilha_cv.js`,
  `escoposRota.tipo`, lido só pela conferência — o gerador NUNCA lê a planilha), com as rotas só de um lado e as de
  valor diferente; E20b a consulta nova (linhas, tempo) e, por rota e por item, Σ do Vol Real dos clientes x o Real do
  item na FONTE (a mesma consulta da `CADERNO_ITENS`, resíduo, tolerância `TOL_E20` 0,5 cx) e Σ da Meta NEG x a
  `META_VOLUME` da rota (em %, parte distribuída); E20c Σ do online por cliente x o `volume` daquela rota no
  `itensCaderno` (a MESMA consulta da E19, nenhuma nova); E20d o que a chave vai trazer (rotas, clientes, pares, KB) e
  o peso da sub-chave do online. A parte sem rede confere as duas chaves gravadas contra a consulta direta, as rotas
  segmentadas que ficaram fora, cliente fora do `CLIENT_ROSTER` e o peso. Grava `e20_volume_cliente_itens.json`
  (`ARQ_E20`). Só itens, totais, contagens e códigos de rota: nunca nome nem código de cliente (a Parte
  `TestConferirE20` prova varrendo os PVs da chave). Testes: `test_volume_cliente_itens.py`.
- Arquivos por gerência (`frontend/data/gc/`, Etapa A): saem do próprio `gerar.py` (nenhum comando novo). Conferir
  sem rede: `python scripts/conferir_tendencia.py --e21 DIR --saida DIR_REL` (DIR = a pasta do `--saida` do gerar.py,
  com `payload.json`, `online.json` e `gc/`); a E21 também roda junto da `--e11`. Ver "Arquivos por gerência".
- E22 do conferir (Real dos itens pelo agrupador da META, `M.REAL_ITEM_CADERNO`; com rede, depois da E20; a parte
  dos arquivos gerados por `--e22 DIR/payload.json`, sem rede, que também roda junto da `--e11`): **genérica sobre a
  tabela** (nenhum nome de item no código da seção, então um item novo nela entra sozinho). E22a as medidas "1 e 0" do
  `$metadata` (colunas `FX_COBERTURA*`) TODAS medidas no MESMO filtro da META, com os clientes distintos > 0 na BAND e
  por gerência e quais o gerador usa; E22b os valores da dimensão da regra com o radical do agrupador e os
  `CD_PRODUTO_Produto` de cada lado (meta x produto da planilha x produto do card), com o que há em comum; E22c por
  gerência e BAND Meta x Real pela regra x Real sem o limiar x Real pelo agrupador de PRODUTO (a conta de antes) x o
  Real do card, com o online de hoje, as EV* e as rotas em que as duas contas divergem. A parte sem rede: a chave
  gravada e o `itensCaderno` do online.json x a consulta direta (resíduo esperado 0) e o **aceite opcional** contra o
  export do SAC em `backend/conferencia/sac/artd3_AAAA_MM_DD.csv` (como o SAC exporta: vírgula, BOM, célula vazia = 0,
  apêndice; **nunca mexer no arquivo**; cabeçalho `Nivel,Nome,Superior,Meta C Artd Ko 4 Skus,Real ...,Hoje ...,Dif
  ...`; linhas `Rota` e `Supervisão`): por ROTA Meta e Real com tolerância 0 cliente (OK/DIVERGE), por SUPERVISÃO a Σ
  das rotas do payload x a linha do SAC (o export soma a supervisão inteira; as linhas `Rota` dele podem ser amostra),
  a coluna `Hoje` só conferida se tiver valor ("export sem online" quando vazia em todas) e as rotas da chave com o
  item e fora do export. Sem o arquivo: "sem tela do SAC para o <item> nesta data". Grava `e22_real_itens.json`
  (`ARQ_E22`). Só contagens, totais e códigos de rota, supervisão e gerência: nunca nome nem código de cliente (a Parte
  `TestConferirE22` prova varrendo os PVs e os nomes do payload). Como ler: README, "ARTD 3 SKUS pelo agrupador da
  META". Testes: `test_real_itens.py`.
- Front local: `cd frontend && python -m http.server 8765`.
- **Versão do código e aviso de versão nova** (README, "Versão do código e aviso de versão nova"): versão = hash de 12
  caracteres de `frontend/` sem `frontend/data/**` e sem `frontend/tests/**` (`.github/scripts/versao-front.sh`; nunca o
  SHA do commit: com só os
  dados mudando, a versão não muda e o aviso não aparece; os testes não vão para o Pages, então PR que mexe só em teste
  também não dispara o aviso — R-QLD-19, consertada em 12/11/2026). O `deploy-pages.yml` (push e `workflow_call`, mesmo passo)
  roda `versao-front.sh --gravar frontend` antes do upload: grava `versao.json` e troca `<meta name="versao"
  content="dev">` do index.html (nada commitado; local e testes = "dev" = aviso desligado, sem pedir o versao.json).
  Front (`app.js`, seção "versão nova do código"; `aoVoltar` em main.js): `confereVersao` (no-store + `?t=`; falha/404
  = silêncio) em todo `puxaOnline`, no `visibilitychange` visível e no `pageshow`; ao voltar também o online já e o
  payload se `P._versao` tiver mais de `PAYLOAD_POLL_MS` (uma vez só se os dois eventos vierem juntos). Faixa `#aviso`
  acima do `.topo` (no fluxo; no PC, no alto do conteúdo, à direita do painel lateral; escondida com `body.na-entrada`;
  `.branca` pelo fundo da entrada): "Depois" adia aquela
  versão até a 1ª verificação após `CONFIG.VERSAO_ADIA_MS` (30 min). `#btnRecarga` (↻, "Atualizar o painel", em
  `.topoBtns` com a casa, sempre visível; no PC no rodapé do painel lateral) e "Atualizar" = `atualizaPainel`: fetch `cache:'reload'` da própria URL, CSS,
  JS, manifest, versao.json e os dois JSONs; falha = "Sem conexão. Tente de novo." sem reload; sucesso = `location.reload()`;
  nunca apaga `localStorage`. Testes: Partes P (script) e Q (`abreVersao`) do front.test.js.
- Testes de front (Chromium headless + dado sintético gerado pelo próprio back-end): `node --test frontend/tests/front.test.js`
  (precisa de Python com as dependências do back-end e do pacote `playwright`; sem ele os testes são pulados).
  **O CI roda** (`testes-front.yml`, "Testes do front"): em todo PR que toca `frontend/**`, o próprio
  `testes-front.yml`, o `package.json` ou o `package-lock.json` (no `pull_request` o GitHub usa o workflow da BRANCH do
  PR, então um PR que só troque uma versão de teste — o erro do jspdf 4.x do PR #60 — também roda a suíte); no push da
  `main` com os mesmos paths; e à mão pelo `workflow_dispatch` (que só existe com o arquivo na branch padrão).
  Roda em `ubuntu-24.04` **fixo**, nunca `ubuntu-latest`: desde 17/11/2026 o `latest` é a Ubuntu 26.04 e o
  playwright 1.56.1 não instala o Chromium nela. Quem for subir o playwright troca o Chromium junto, e a suíte
  compara renderização (PDF real e os "antes x depois"): é outro trabalho, com validação própria. Sem Secret, sem rede de dados, sem commit e sem publicação. O
  `conferencia_real.test.js` continua FORA do CI, sob demanda: precisa do payload real por `PAYLOAD_REAL`/`ONLINE_REAL` e
  hoje tem 19 falhas antigas herdadas da main, que deixariam todo PR vermelho sem motivo (consertá-las é outro trabalho).
  **Clone completo e 3 testes fora do CI** (PR #62, 17-18/11/2026): o checkout usa `fetch-depth: 0` (com o clone raso os
  "antes x depois" servidos por `git show <commit>` PULAM, `# SKIP sem o commit ...`, em vez de falhar). No CI a suíte roda
  422 e pula 3 (425 na máquina, 27/11/2026; eram 419 em 24/11), declarados por `MEDE_TEXTO_FORA_DO_CI` (topo do front.test.js; só com a variável `CI`, que o Actions
  define sozinho): Parte W "360 px: KPIs, quadros, medidores..." e Parte AN "(i) grande 360 px" (painel aberto e
  recolhido). Eles medem largura de texto renderizado: com a Inter carregada (`document.fonts.status` 'loaded',
  `check('700 12px Inter')` true), "58.620.000" em Inter 700 a 7 px (o `data-fit-min` do quadro) mede 39,97 px numa caixa
  de 42 px nas máquinas de trabalho e 44 px no runner (larguras inteiras por glifo). Na máquina (sem `CI`) os três rodam
  SEMPRE. Flags de renderização do Chromium (`--font-render-hinting=none` etc.) DESCARTADAS pela Karen (18/11/2026): o
  teste mediria uma tela que nenhum usuário vê. Não pular mais nada por essa constante. O antes x depois da Parte AP
  (`8620727`) compara o `#exec` com `semTam` nos dois lados, como a Parte AN (o `font-size` que o `encaixa()` grava
  depende da largura medida: 13 x 13,5 px no runner); `#abaTopo`, `#lista`, `#drw` e o Ritmo seguem crus.
  **Risco do PAINEL, em aberto**: a folga do quadro é de 2,03 px a 360 px com `data-fit-min` 7 e a variação entre
  ambientes medida é de ~4 px; falta medir num notebook de gerência (1280x720, 1366x768) e num celular, zoom 100% e 110%.
  O teste chama `python3` (no Windows, ponha um `python3.exe` do venv no PATH) e acha o `playwright` pelo `node_modules`
  da raiz (ou por `NODE_PATH`/instalação global, como antes).
- **`package.json` na raiz** (só dependências de TESTE; `"private": true`, sem `dependencies` e sem build): o site continua
  sendo a pasta `frontend/` servida como está e nada disso entra no `deploy-pages.yml`. `npm ci` instala o que os testes
  pedem e dispensa o `NODE_PATH`. **Versões EXATAS, sem `^` nem `~`**, e `html2canvas`, `jspdf` e `exceljs` têm de
  acompanhar o `CONFIG.CDN` do `config.js` (hoje 1.4.1, 2.5.1 e 4.4.0): o teste serve o arquivo do `node_modules` no lugar
  do cdnjs e confere o SRI do `config.js`; trocar a versão lá e esquecer aqui faz o `script.onerror` disparar e quebra as
  Partes O e R (PDF real) e a AP (Excel do Back Office) com um erro que PARECE defeito do PR e não é (foi o que aconteceu
  na validação do PR #60, com jspdf 4.x instalado à mão). `package-lock.json` versionado: é o que o `npm ci` usa.
  `abre(nome, {entrar})` entra pela tela de entrada clicando na caixa de seleção (`entra()`: 'gc' = primeira gerência
  com dados, 'dir' = Diretoria, ou {perfil, gc, sv, rota}, com gc = sigla ou grupo 'IT+MO'; a sigla de uma gerência
  agrupada escolhe o grupo); `vaiPara()` = casa + `entra()`; relógio simulado por `antes: p => p.clock...`.
  Desde a Etapa 5 o painel abre na Executiva (Rota: Volume) a cada entrada: `abre(nome, {aba})`, `entra(page, e, aba)` e
  `vaiPara(page, e, aba)` vão para `aba` depois de entrar (padrão 'ICS_GC', a aba inicial de antes, de onde os testes
  antigos partem; `null` = fica na aba inicial do perfil); a Parte L passa 'INCENTIVO'. `esperaCarga` aceita os cards
  ou a Executiva desenhada (`#exGauges`).
  Variantes do payload montadas no próprio teste: 'grupo' (IT+MO com a virtual I32 e a eventual MO-EV), 'evcob'
  (o 'inc' com cobertura na SL-EV e uma AP-EV só com Heineken; Parte B), 'semdados'
  (G3 e PA sem dados), 'semsv', 'antigo', 'inc'/'incfech' (cenários da aba Todos a Bordo, `montaIncentivo`), 'seminc'
  (payload sem o grupo INCENTIVO), 'incz' (o 'inc' com Heineken de meta 0 e Real na G212 e na 1ª rota da AP; PN-50,
  Parte L), 'semscm' (payload sem SEM_COMPRA_MES; Parte S), 'grande' (16 gerências, a DI
  copiada da PA, e números de 6-7 dígitos; PDF do Resumo, `montaGrande`), 'exec' (o 'inc' com clientes sem compra no
  mês, `montaSemCompra`: o sintético compra tudo; Parte W) e 'dias'/'diasscm' (o 'exec' com dias de visita "Seg - Qui",
  "Ter" e "Qua - Sex" por rota, `montaDias`; o 2º sem SEM_COMPRA_MES; Parte X e o cenário "barra de dias" da Parte N) e
  'vol5'/'vol5fech' (o 'exec'/'incfech' com os 5 macros de volume com dado, `montaVolume5`, + `montaMesAnterior`; Parte AA), 'sab'/'dom'/'fer'/'semdsem'/'util0' (o 'vol5' com a meta do dia 0 em todas as rotas e
  DIA_ONTEM = DIA_HOJE, DIA_SEMANA Sábado/Domingo/Quarta-feira/sem a chave; 'util0' = dia útil; Parte AL) e
  'exrota'/'exrotafech' (o 'normal'/'fech' com a rota G111 preparada para a Executiva de rota, `montaRotaExec`:
  as três situações de "Clientes de hoje", Água Mineral com a meta do dia 0, Kapo sem meta e Venda Zero com gap 3;
  Parte AQ). PDF real (Parte O) só com os pacotes npm `html2canvas@1.4.1` e `jspdf@2.5.1` achados por
  `require.resolve` (local, `NODE_PATH` ou global); sem eles, pulado. `abre(nome, {troca})` troca o conteúdo de um arquivo servido (ex.: config.js;
  a Parte N serve o CSS e o app.js do 0a59eb4 assim).
  **Antes x depois que percorrem gavetas** (Partes AN (g) e (j); PN-45, 12/11/2026, R-QLD-22): `fecha()` não limpa o
  `#dCorpo` (o HTML da gaveta anterior fica lá, e a `.drw` segue visível pelos 220 ms da transição de saída), então um
  clique perdido deixava um lado na gaveta ANTERIOR e a comparação punha lado a lado duas gavetas diferentes. Cada passo
  espera o ESTADO (`drwOn`/`abreDrw`/`fechaDrw` pela classe `.on`; `desceCasc` pelo `#dTit`, que é "indicador · nível"),
  nunca tempo nem contagem de eventos, e `mesmaGaveta` falha antes da comparação dizendo os dois títulos. Mesma regra na
  Parte Q: nenhum avanço do relógio simulado cai na borda do adiamento (30 min) e a espera é pelo `hidden` do `#aviso`.
- Conferência da Executiva com DADO REAL (sob demanda, fora do CI): `PAYLOAD_REAL=/tmp/real/payload.json
  ONLINE_REAL=/tmp/real/online.json node --test frontend/tests/conferencia_real.test.js` (os JSONs = `git show
  origin/main:frontend/data/...` copiados FORA do repo; sem as variáveis, pula). Diretoria, cada gerência, cada grupo no
  Total e uma supervisão; invariantes em `frontend/tests/executiva_invariantes.js` (as mesmas da Parte W); imprime uma
  tabela-resumo só de totais e códigos. Gavetas com barra de dias (Etapa 6): Diretoria, G1, G2, AP, IT+MO e uma
  supervisão (cada chip x recontagem e x cards, `frontend/tests/gavetas_invariantes.js`, as mesmas da Parte X) e cada
  unidade dessas gerências (Hoje e Todos x cards); sem rolagem lateral nem erro em 360/390/1000/1440 px nos dois fundos.
  Evolução contra o mês anterior (Etapa 8c; barras pareadas): Diretoria, cada gerência, cada grupo no Total e uma supervisão, em
  1440 e 390 px, com as categorias abertas (`frontend/tests/evolucao_invariantes.js`, as mesmas da Parte Z; pula sem
  `MES_ANTERIOR`); e o antes x depois contra o front do `7674ca2` (main antes do redesenho) com o mesmo payload: Executiva
  sem o `#exEvo`, cabeçalho e cards das 4 abas, cascata e Resumo iguais (HTML).
  Ajuste de rótulos: Diretoria, G1, IT+MO, a 1ª supervisão e a 1ª rota da G2, em 1440 e 390 px nos dois fundos, e o antes x
  depois contra o front do `20728ac` com o mesmo payload (`frontend/tests/rotulos_invariantes.js`, as mesmas da Parte AA).
  Gaveta "Categoria por unidade": Diretoria, cada gerência, cada grupo no Total e uma supervisão, nas 5 categorias
  (`frontend/tests/categoria_invariantes.js`, as mesmas da Parte AC; tabela por escopo e categoria); 360/390/1000/1440 px nos
  dois fundos sem corte nem rolagem lateral; e o antes x depois contra o front do `ec60a88` com o mesmo payload (Executiva,
  abas, cascata, Base, Sem compra e Resumo iguais).
  Tabela da categoria e escopo do nível acima (Etapa 6 do pacote v3): Gerência em BAND = Diretoria "Todas" (cada opção da
  entrada) e Supervisão em GC = Gerência (a 1ª supervisão de cada gerência), `#exec` com o mesmo HTML; a tabela (invariantes
  da Parte AC, `categoria_invariantes.js`) no escopo de cima; Volume no acesso; 360/390/1000/1440 px nos dois fundos; antes x
  depois contra `7e88b8a` (`REF_PRE_ESC`: Executiva no escopo do acesso, cabeçalho fixo sem o `#exEsc`, cards, cascata e Resumo).
  Cascata com Dif (Real + Online) (Etapa 3 do pacote v3): Diretoria, uma gerência (filtro), IT+MO e uma supervisão em 1440 e
  390 px, invariantes (a)-(e) e (g) em `frontend/tests/cascata_invariantes.js` (as mesmas da Parte AG), ordenação, (f) card da
  Gerência G1 = Dif da linha GC.G1 da Diretoria; 360/390/1000/1440 px nos dois fundos; antes x depois contra `515b1e9`.
  Botão "Clientes" (Etapa 4 do pacote v3): Diretoria, a 1ª gerência, uma supervisão e uma rota, nas 4 abas e cada agrupador
  (`frontend/tests/clientes_invariantes.js`, as mesmas da Parte AH; config.js servido com `semLimite`, pois `CONFIG` é
  congelado); 360/390/1000/1440 px; antes x depois contra `9364d62` (`REF_PRE_CLI`).
  "Abrir por" e busca da Executiva (Etapa 5 do pacote v3): Diretoria, cada gerência, cada grupo no Total e uma supervisão em
  1440 e 390 px (`frontend/tests/dimensoes_invariantes.js`, as mesmas da Parte AI; tabela do % da meta oficial por escopo e
  categoria); (a) modo padrão contra `0f6fbfe` (`REF_PRE_ABRIR`) com o mesmo payload; 360/390/1000/1440 px em cada modo.
  Resumo, bloco Todos a Bordo: Diretoria, cada gerência, cada grupo no Total e uma supervisão, em 1440 e 390 px
  (`frontend/tests/resumo_tab_invariantes.js`, as mesmas da Parte AF; tabela por escopo com bloco / card / online de cada item);
  e o antes x depois contra o front do `9f82f15` com o mesmo payload (Resumo sem o bloco, Executiva, cards e cascata iguais).
  "Faltam" do medidor com o online (30/10/2026): a conta, o online (= `.gDia` = caixa Online do card) e o Faltam do total da
  gaveta em `confereExecutiva` (Diretoria, cada gerência, cada grupo, uma supervisão; tabela Meta | Real | Online | faltam
  antigo | novo); antes x depois contra `1af3c6d` (`REF_PRE_FALTA`: só a `.gFalta` muda; gavetas da categoria, abas, cascata e
  Resumo iguais); 360/390/1000/1440 px nos dois fundos sem rolagem lateral nem `.gFalta` cortada.
  Medidor com Real + Online e coluna "Real + Online" da gaveta (10/11/2026): recontagem INDEPENDENTE no Node, direto dos dois
  JSONs (sem agrega/realOnline/onlineVol; rotas pelo DATA), em BAND, cada gerência, cada grupo e uma supervisão: `data-pct` e o %
  do medidor, rótulo, arco, quadro Meta | Real | Online e a `.ctRo` de cada linha (= fmt0 do `data-ro`; total e gerências = Real +
  online recontado); tabela só com totais e códigos; antes x depois contra `ac94f8b` (`REF_PRE_MEDRO`: só o medidor e a coluna,
  `desfazMed`; Executiva com a Evolução aberta, gavetas, cards, 1º nível da cascata, Clientes, Ritmo e Resumo iguais);
  360/390/1000/1200/1280/1440 px, painel aberto e recolhido, nos dois fundos. Três caixas lado a lado (12/11/2026): as
  checagens (a) três faixas no grid, caixas em `block`, e (b) nenhum número cortado, na Diretoria e em cada gerência, nas 15
  larguras da medição (1920 a 360) com o painel aberto e recolhido, mais o veredito do piso (`PISO_REAL` = 8: a fonte
  aplicada nunca desce abaixo de 8 px com dado real), com a tabela de menor fonte e menor folga por largura e escopo.
- Nesta máquina o Python do sistema não tem `python-dotenv`/`pytest`; use
  `C:\Users\luan.arantes\Documents\Teste_ODATA\.venv\Scripts\python.exe` para rodar o back-end.
  Chamadas de rede exigem desabilitar o sandbox.

## Regras que não são óbvias

- **Contrato com o front**: `payload.json`/`online.json` têm o formato exato que `frontend/js/main.js` e `app.js` leem.
  `SEGS` e `DIAS` são tabelas de índice (cada cliente guarda a posição): só acrescentar no fim.
  `EVENTUAIS_ROTAS` (rotas ocultas dos clientes em EV*) é chave obrigatória desde 20/10/2026.
  Fórmulas em `backend/gerador/modelo.py` espelham `NUCLEO.agrega` em `nucleo.js` (o `agrega()` do app.js só o chama com os
  campos de hoje); mudou um, mude o outro. `nucleo.js` é puro (payload por parâmetro, sem DOM nem ONLINE) e só expõe
  `NUCLEO` (o app.js do 0a59eb4, servido na Parte N, declara `INVERTED`, `titulo`, `ordemNatural`: não redeclarar).
  `DATA_ONTEM` (AAAA-MM-DD do último dia útil fechado, o dia útil DIA_ONTEM do mês de referência: calendário do
  Datasphere, 1º dia de semana com NO_DIA_UTIL = DIA_ONTEM; sem a linha, o último dia útil local antes de hoje) e
  `DIA_ONTEM_NOME` ("sexta-feira") são chaves novas opcionais no fim do payload (null se não houver; fora da validação).
  `SEM_COMPRA_MES` (Etapa 1 do pacote da Executiva, 21/10/2026): `{rota: [PVs]}` = clientes do roster sem compra no mês
  (`sorted(pvs_roster - comprou)`, o mesmo `comprou` do `semCompra` e do `SEM_COMPRA_HOJE`; no fechamento, do mês
  fechado), `None` na rota sem dado; mesmas rotas e ordem do `SEM_COMPRA_HOJE` (`por_ordem`; Neutraliza, virtuais e as
  ocultas das EV* como ele; o front esconde). Chave opcional, a última antes da `MES_ANTERIOR`, fora de `CHAVES_PAYLOAD`;
  `validacao._sem_compra_mes` só AVISA (tamanho ≠ `semCompra` ou `SEM_COMPRA_HOJE` fora). O front lê `P.SEM_COMPRA_MES`
  só na gaveta Sem compra fora do "Hoje" (Etapa 6, `abreSemCompra`); payload sem ela (antigo) = gaveta só no "Hoje", sem a
  barra (Partes S e X dos testes).
  **Ordem do fim do payload** (a Parte S (2) confere): `SEM_COMPRA_HOJE` antes da `SEM_COMPRA_MES` e, depois desta, só
  as opcionais, nesta ordem: `MES_ANTERIOR`, `PRE_VENDA`, `MES_ANT_CHEIO`, `CADERNO_ITENS`, `GERENTE_NOMES`,
  `CADERNO_CLIENTES`, `COBERTOS_CADERNO` e `VOLUME_CLIENTE_ITENS` (a ÚLTIMA desde 10/12/2026). Chave nova no fim =
  acrescentar ali e no teste.
  Peso no payload real de 21/10 (4.631 clientes em 231 rotas): +39 KB (6,60 → 6,63 MB); pior caso (base inteira, ~29 mil)
  ~+0,24 MB.
  `MES_ANTERIOR` (Etapa 8b, 21/10/2026; `gerador/mes_anterior.py`, README "Chave MES_ANTERIOR"): o mês anterior no mesmo
  dia útil, SÓ Volume (decisões da Karen de 21/10: dia útil = DIA_ONTEM limitado ao total do anterior; fechamento x
  fechamento = o anterior INTEIRO, `FECHADO: true`; Real pela rota ATUAL do cliente na gerência de hoje, EV* na rota
  oculta "{GC}-EV" com meta 0; meta = a do mês anterior inteiro, META_VOLUME da rota da meta, sem ela META_NEG; só os 5
  macros: sem coberturas, INC, Del Valle Frut, Imperdoáveis e Venda Zero). `{MES_LABEL, DIA_UTIL, TOTAL_DIAS_UTEIS,
  DATA_CORTE, FECHADO, IND, ROTAS: {rota: [[real, meta] | null x 5]}}`, todas as rotas do payload na ordem dele; null =
  sem o indicador no mês anterior (o Real não entra). Chave opcional, fora de `CHAVES_PAYLOAD` (era a última até as duas
  do Caderno de Vendas, abaixo);
  DIA_ONTEM = 0 = sem a chave. Consultas em threads DAEMON (`mes_anterior.Carga`, nunca ThreadPoolExecutor: ele segura o
  fim do processo) junto com as do mês; falha, > `M.MES_ANTERIOR_LIMITE_S` (60 s), Real negativo ou não finito = chave
  fora + aviso, nunca reprova. `validacao._mes_anterior`: aviso (ausente com DIA_ONTEM > 0, Real BAND 0, meta negativa),
  erro só NaN/inf ou Real negativo. O front lê desde a Etapa 8c (bloco "Evolução contra o mês anterior" da Executiva).
  `PRE_VENDA` e `MES_ANT_CHEIO` (Caderno de Vendas, Frente 2, 19/11/2026; `gerador/caderno.py`, README "Pré-venda e mês
  anterior fechado"): duas chaves opcionais do payload (eram as duas últimas até a `CADERNO_ITENS`), DEPOIS da `MES_ANTERIOR` e fora de `CHAVES_PAYLOAD`.
  Quem lê: a coluna **Pré-v.** do Caderno (`PRE_VENDA`). A **`MES_ANT_CHEIO` não tem mais leitor no front** desde
  09/12/2026 (a coluna "R. M.A" saiu do Caderno, decisão da Karen); a chave continua no payload e o gerador não muda. Forma: `PRE_VENDA` = `{DATA, IND_VOL, IND_COB, ROTAS}` e
  `MES_ANT_CHEIO` = `{MES_LABEL, TOTAL_DIAS_UTEIS, IND_VOL, IND_COB, ROTAS}`, com
  `ROTAS: {rota: {"v": [6 valores], "c": [16 valores]}}`. `IND_VOL` (`M.INDICADORES_CADERNO_VOL`: os 5 macros + Del
  Valle Frut) e `IND_COB` (`M.INDICADORES_CADERNO_COB`: os 13 do ICS GC / Novos Negócios + as 3 chaves INC) são tabelas
  de índice como `SEGS` e `DIAS`: **só acrescentar no fim**. Todas as rotas do payload, na ordem dele (Neutraliza,
  virtuais e as ocultas das EV* inclusive), como a `MES_ANTERIOR`.
  **Armadilha 1 — a data sai da FONTE: o ÚLTIMO DIA COM FATURAMENTO antes de hoje** (decisão da Karen de 07/12/2026,
  opção A: igual ao caderno antigo do SAC; era o `DATA_ONTEM` até então). `caderno.DiaPreVenda` acha a maior
  `DATA_MOVIMENTO` < hoje com Vol Real > 0 na BAND (`FX_VOL_PADRAO_FAT`, `NF_STATUS` em `M.STATUS_NF_REAL`): a MESMA
  data para toda a BAND, com **sábado, domingo e feriado valendo** se houve nota; gerência sem nota nesse dia fica com
  **0**, como no antigo. Nunca o relógio e nunca o calendário: "hoje − 1" devolveria domingo numa segunda e o feriado
  no dia seguinte a um feriado. **Por que mudou**: o `DATA_ONTEM` (último dia útil) deixava de fora o que a Matriz
  (G1/G2/G3) fatura no **sábado** para entregar na segunda — em 07/12/2026, na G2, entraram 22.900 cx de Refrigerantes
  depois de 04/12 e a pré-venda do painel mostrava 5.673, enquanto o caderno antigo trazia "Pré-Venda: 05/12/26" (um
  sábado) e batia rota por rota (211: Refri 320,4 x 320,45; Água 1.315,6 x 1.315,62; Still 19,3 x 19,33; 212: Refri
  252,2 x 252,17).
  A busca é **uma consulta agregada só por `DATA_MOVIMENTO` x `NF_STATUS`** (sem rota, sem agrupador e sem cliente:
  poucas dezenas de linhas), com a janela de `M.PRE_VENDA_DIAS_ATRAS` (10) dias fechada no `$filter` — a regra
  "`DATA_MOVIMENTO` nunca no groupby" fala de rota x agrupador x dia (~25 mil linhas, ~150 s por medida) e não vale
  aqui; `caderno.eh_busca_do_dia` é o reconhecedor que os testes dessa regra usam. Na **virada do mês** a busca desce
  para o mês anterior (duas consultas, do mais recente para trás) e as consultas da pré-venda usam o `ANOMES_REF`
  **daquela** data, nunca o do mês de referência. Sem nenhuma nota na janela a chave fica FORA, com aviso, **nunca
  outra conta**. A `PRE_VENDA` não depende mais do `DATA_ONTEM`: ela existe inclusive no **1º dia útil do mês**, com a
  data do mês anterior.
  **No FECHAMENTO a regra é a mesma, de propósito** (decisão da Karen): a busca parte do mês de HOJE, então num
  payload de M−1 a data da pré-venda costuma cair em **M** — é o último faturamento, como no caderno antigo. Nesse
  caso, e no 1º dia útil, a comparação "o dia não pode passar o mês" não se aplica (meses diferentes):
  `validacao._pre_venda_no_mes_ref` a desliga e a E14z do conferir diz isso num bloco de atenção.
  O objeto da data é **compartilhado** por `caderno.py` e `caderno_itens.py` (`caderno.dia_pre_venda`, memoizado sob
  lock) e resolvido DENTRO da thread daemon da 1ª consulta de pré-venda que o pedir: **uma busca por rodada** e nada
  serializado antes das consultas do mês. `DiaPreVenda.fixo(cal, dia)` nasce resolvido, sem consultar (testes com
  cenário próprio). **O front não precisou mudar**: o cabeçalho do Caderno é `cadDataBR(P.PRE_VENDA.DATA)`, que só
  formata o que vier.
  **Armadilha 2 — a pré-venda de cobertura é "quem COMPROU o item naquele dia"**, não "quem entrou na cobertura naquele
  dia": quem já tinha comprado antes no mês conta de novo. É a conta da cobertura do mês (`FX_COBERTURA_REALIZADO` > 0,
  `M.FILTRO_SEM_NF_CANCELADA`, KS TT só nos 4 segmentos de `M.SEGMENTOS_KS_TT` pelo mesmo `payload._filtra_ks_tt`), só
  que com `DATA_MOVIMENTO = <dia>` no `$filter` (NUNCA no groupby).
  **Rota, diferente de propósito entre volume e cobertura**: o volume da pré-venda vai pela **rota da META**
  (`CD_ROTA_Chave_Meta_SAP`), como a Neg Restante e a meta do dia — venda sem chave de meta fica fora (R-ESC-11,
  `fontes.sem_rota_da_meta`) e venda cuja rota da meta é uma EV* entra na rota oculta `<GC>-EV` da gerência comercial;
  a cobertura vai pela **rota em que a venda foi faturada** (`CD_ROTA_Clien`), como a cobertura do mês, com as EV*
  também na rota oculta. O volume da `MES_ANT_CHEIO` segue a regra da `MES_ANTERIOR` (rota ATUAL do cliente), para as
  duas colunas do Caderno serem comparáveis entre si. Medida e filtro de status = os do Vol Real (`FX_VOL_PADRAO_FAT`
  com `NF_STATUS` em `M.STATUS_NF_REAL`, R-VOL-09), com os 6 agrupadores de volume.
  **`MES_ANT_CHEIO` NÃO é a `MES_ANTERIOR`**: aquela vai só até o mesmo dia útil (`mes_anterior.filtro_ate`) e a
  Evolução da Executiva depende dela (R-EXE-02); esta é o mês anterior inteiro (dia 1 ao último), um valor novo a mais.
  A `MES_ANTERIOR` **não muda em nada** (provado byte a byte no PR 1).
  **`null`** = a rota não tem o indicador no payload (`unavailable`: sem meta e sem dado) — é a disponibilidade que o
  próprio payload acabou de montar; onde o indicador existe e não houve venda, o valor é **0**, não `null`.
  **Falha**: as quatro consultas rodam em threads DAEMON (nunca ThreadPoolExecutor) junto com as do mês, com limite
  próprio `M.CADERNO_LIMITE_S` (90 s). Falha, estouro de tempo, valor negativo ou não finito = a chave fica FORA com
  aviso no log e a rodada segue; os dois blocos são independentes (a pré-venda entra sem o mês anterior inteiro e
  vice-versa), mas dentro de um bloco volume e cobertura andam juntos — nunca um número pela metade.
  `validacao._caderno`: só AVISA (chave ausente, volume da BAND = 0, pré-venda de volume maior que o Vol Real do mês
  por gerência/BAND, cobertura do dia maior que a do mês por rota x item); erro só NaN/inf ou valor negativo.
  Medido no payload real de 19/11/2026 (246 rotas): `PRE_VENDA` +22,7 KB e `MES_ANT_CHEIO` +27,2 KB (6,64 -> 6,69 MB);
  as consultas levaram 29-46 s em paralelo com as do mês e o `gerar.py` foi de 73 s (main) para 98 s (limite de
  atenção: 120 s). O `gerar.py` grava `caderno_s` e `caderno_espera_s` no log e no `GITHUB_OUTPUT`.
  `CADERNO_ITENS` (itens da planilha de segmentação, 27/11/2026; `gerador/caderno_itens.py`, README "Itens da
  planilha de segmentação"): chave opcional do payload (era a última até as do caderno do vendedor), DEPOIS da `MES_ANT_CHEIO` e fora de
  `CHAVES_PAYLOAD`. **Nenhuma tela lê ainda** — o front a ignora, como já ignora `negHoje`; a tela do Caderno a lê
  num PR seguinte. **Dados por cliente (caderno do vendedor) ficam para um PR próprio.** Forma: `{IND_VOL, IND_COB,
  IND_FAT, AGRUPADOR: {item: "<agrupador exato>"}, ROTAS: {rota: {"v": [[meta, real, negRestante, metaDia,
  tendencia] | null], "c": [[meta, real] | null], "f": [[meta, real] | null]}}}`; as três `IND_*` são tabelas de
  índice como `SEGS` e `DIAS` (**só acrescentar no fim**) e `ROTAS` traz todas as rotas do payload, na ordem dele
  (Neutraliza, virtuais e as ocultas das EV* inclusive), como a `MES_ANTERIOR`. `null` = a rota não tem o item (sem
  meta e sem dado); com o item e sem venda, 0.
  **Os itens: LISTA FECHADA desde 30/11/2026** (decisões da Karen; tabela ÚNICA `M.ITENS_CADERNO` = item, medida,
  agrupador EXATO, macro). A regra de DESCOBERTA de 27/11/2026 (o item só entrava com UM candidato cuja `chave_texto`
  contivesse a do item E casamento exato) **SAIU**: ela deixava fora itens cujo nome exato EXISTE na fonte, só com
  variantes ao lado (Powerade, Kapo, Monster, Sucos, Sprite...). A Karen mandou do SAC o nome exato de cada
  agrupador. Casamento = igualdade EXATA depois de `normalizar`, **nunca "contém"**; agrupador da lista que não
  exista na fonte deixa o item `null` em todas as rotas, com aviso no log, e aparece na E15 — **nunca outro
  agrupador no lugar**. A E15 não descobre mais nada: ela CONFERE a tabela contra a fonte.
  `IND_VOL` (16): SABORES TT (`Sabores Tt`), REFRI ZERO (`Refri Zero`), APERITIVO (`Aperitivo`) — os de 27/11, nas
  posições de sempre — e, no FIM, REFRI SS (`Refrigerantes Individual`), REFRI SABORES ZERO (`Refri Sabores Zero`),
  REFRI RETORNAVEIS (`Refrigerantes Retornavel`), SPRITE (`Sprite`), SUCOS (`Sucos`), POWERADE (`Powerade`), KAPO
  (`Kapo`), ARTD KO (`Artd Ko`), MONSTER (`Monster`), SOL (`Sol Premiun`, a grafia da fonte), EISENBAHN
  (`Eisenbahn`, volume total), EISENBAHN ESTILOS (`Eisenbahn Est`) e DEL VALLE FRUT (`Del Valle Frut`).
  `IND_COB` (5): SPRITE INDIVIDUAL, FINI, **B2B (índice 2: não mover)** e, atrás dele, ARTD 3 SKUS (`Artd 5 Skus`; a
  planilha diz 3 SKUs, o agrupador é este) e SKYY (`Skyy`, pilar do Campari Club). `IND_FAT`: B2B.
  **POWERADE, KAPO e ARTD KO repetem o agrupador de um item de COBERTURA do painel** (ICS GC / Novos Negócios) e
  REFRI SABORES ZERO e EISENBAHN também: aqui é a medida de VOLUME, na `IND_VOL`, e a cobertura deles no painel não
  é tocada. Os nomes vivem em tabelas diferentes, então não há colisão DENTRO de uma tabela de índice — mas, na
  `PRE_VENDA`/`MES_ANT_CHEIO`, o MESMO nome existe em `IND_VOL` e em `IND_COB`: quem buscar por nome tem de usar a
  tabela da medida certa, e os itens estão sempre no FIM (`validacao` usa a ÚLTIMA ocorrência).
  **DEL VALLE FRUT vale em TODAS as gerências** (decisão da Karen: o SAC tem meta nas 16), ao contrário do extra
  `VOL DEL VALLE FRUT` do painel, que no painel segue só na G2 (`M.VOLUME_EXTRA`; a Karen ajusta o painel em PR
  próprio). Na G2 os dois dão o MESMO número rota a rota — conferido em 30/11/2026 com dado real: 18 de 18 rotas
  iguais em meta, Real, Neg Restante, meta do dia e tendência (o item sai em 223 rotas das 16 gerências).
  "Dv Frut" tem os mesmos números mas NÃO é o agrupador oficial: não usar.
  **Nomes da planilha que são o MESMO item já listado** (`M.EQUIVALENCIAS_CADERNO_ITENS`; não criam entrada nova):
  REFRI SABORES = **SABORES TT** (decisão da Karen, 30/11/2026), CERVEJA TOTAL = `Cervejas` (o CERVEJAS do
  ICS/Todos a Bordo e o macro VOL CERVEJAS) e EISENBAHN 600ML = a chave INC EISENBAHN 600ML do Todos a Bordo. Com
  isso nenhum item da planilha fica sem agrupador; Venda Zero fora.
  **Cada item de volume é RECORTE contido em UM macro** (`M.MACRO_DO_ITEM_CADERNO`; conferido produto a produto na
  E15c em 30/11/2026, `CD_PRODUTO_Produto` do item ⊆ do macro): em **Refrigerantes** Sabores Tt, Refri Zero,
  Refrigerantes Individual, Refri Sabores Zero, Refrigerantes Retornavel e Sprite; em **Still** Sucos, Powerade,
  Kapo, Monster e **Del Valle Frut** (achado da E15c: os 8 produtos de 'Del Valle Frut' são subconjunto dos 82 de
  'Still', então o macro do item é VOL STILL, não o extra VOL DEL VALLE FRUT, que só existe na G2); em
  **Dest+Art+Cnd** Aperitivo e Artd Ko; em **Cervejas** Sol Premiun, Eisenbahn e Eisenbahn Est. **Nunca somar um
  item a um macro nem a outro item** (R-VOL-01/02); a validação avisa se o Real do item passar o do macro.
  **Contas, sem fórmula nova**: volume = as regras dos macros, com o Real pela rota do CLIENTE (`CD_ROTA_Clien`,
  decisão de 27/11/2026, para o item ficar comparável ao macro rota por rota), EV* na oculta `"{GC}-EV"` só com rota
  da meta, Meta = `META_VOLUME` da rota da meta (sem ela Σ `META_NEG`; sem nenhuma e com Real, meta 0 e tendência =
  Real, R-VOL-13), Neg Restante/caso por `modelo.meta_e_restante` com a curva pela rota da meta, meta do dia por
  `META_RECUPERAVEL_ROTA` pela rota da meta; no fechamento sem Neg Restante, meta do dia e tendência (R-MES-08).
  Cobertura = as regras do ICS GC (clientes distintos com `FX_COBERTURA_REALIZADO` > 0 pela rota da venda, sem NF
  cancelada, EV* na oculta; Meta = `META_COBERTURA` pelo maior valor por rota; sem LINHA de meta = `null`, linha com
  meta 0 = meta 0 com o Real, R-INC-04). Faturamento = `FX_VL_FATURAMENTO_REALIZADO` com meta `META_B2B_FAT`, mesma
  regra; **pode ser negativo** (devolução).
  **B2B não é agrupador**: sai de `ColMeta.ORIGEM_PEDIDO` eq `'B2B'` (valores em 27/11: B2B, Coke ToGo, Infocom,
  Cokenet, EDI, Pedido Basis) e as metas vêm por ROTA em `META_B2B` (clientes) e `META_B2B_FAT` (R$) — um valor por
  rota nas 243 conferidas. As duas consultas do B2B **não levam agrupador no groupby** (com agrupador a venda se
  repete nos ~750 agrupadores sobrepostos e o faturamento sairia somado muitas vezes). Sem `ORIGEM_Pedido` no
  `$metadata`, os dois itens de B2B ficam `null` em todas as rotas, com aviso — nunca outra conta.
  **ARTD 3 SKUS: o Real e o online pelo agrupador da META** (decisão da Karen de 15/12/2026, copiada do cálculo do
  SAC "Real C Artd Ko 4 Skus"; `M.REAL_ITEM_CADERNO`, `gerador/real_itens.py`, README "ARTD 3 SKUS pelo agrupador da
  META"): **tabela única** `REAL_ITEM_CADERNO = {"ARTD 3 SKUS": RealItemCaderno(ColMeta.META_AGRUPADOR, "Artd Ko",
  3)}` (coluna do `$filter`, valor exato, nº mínimo de SKUs) — nada de `if` com o nome do item espalhado. A **Meta
  continua** a `META_COBERTURA` do agrupador de produto da planilha ('Artd 5 Skus'); o **Real e o online** contam o
  cliente com **3 ou mais `CD_PRODUTO_Produto` distintos** (era 4, do SAC "4 Skus"; corrigido para 3 em
  16/12/2026, pedido do Fernandes: o nome do item é "3 SKUs") cujo `AGRUPADOR_PRODU_Chave_Meta_SAP` é 'Artd Ko'.
  Medido em 15/12/2026 antes do código: sem limiar o Real da BAND é 1.779 e o SAC mostra 13 nas 19 rotas do export;
  com >= 4 SKUs bate célula a célula nas 19 (os `CD_PRODUTO_Produto` dos três lados são os MESMOS 12, então só o
  limiar separa as contas). Vale em TODO lugar que conta o Real/online do item, com a mesma medida e os filtros de
  hoje (sem NF cancelada, rota da venda, EV* na oculta `<GC>-EV`): `CADERNO_ITENS`, `itensCaderno.clientes` do
  online.json, o bit do `cobertos` da `CADERNO_CLIENTES` e `PRE_VENDA`/`MES_ANT_CHEIO`. **Consultas próprias** (o SKU
  no groupby multiplica as linhas): nenhum `$select`/`$filter` existente muda; 'Artd 5 Skus' saiu das consultas de
  VENDA dos itens (`M.AGRUPADORES_VENDA_CADERNO_ITENS_COB`) e **continua inteiro nas de META**. Falha = o item fica
  `null` (CADERNO_ITENS, PRE_VENDA, MES_ANT_CHEIO) ou a chave inteira fica fora (online e caderno do vendedor, onde
  não existe `null` por item), com aviso — **nunca a conta antiga no lugar**; `validacao._caderno_itens` avisa se o
  Real do item passar o nº de clientes com compra no mês na BAND. **Nada mais muda**: o card ARTD KO do ICS GC e dos
  Novos Negócios, o macro Dest+Art+Cnd, o item de VOLUME ARTD KO e as metas ficam como estão — no antes x depois do
  mesmo cache (15/12/2026), 46 das 50 chaves do payload saíram byte a byte iguais e nas 4 que mudaram só a posição do
  ARTD 3 SKUS (CADERNO_ITENS 1.779 -> 21 em 100 rotas, PRE_VENDA 162 -> 2, MES_ANT_CHEIO 2.993 -> 89,
  CADERNO_CLIENTES 593 clientes com só o bit do item trocado, 605 -> 12 cobertos).
  **A meta do dia é assinada de propósito**: `metaDia` <= 0 é "Meta batida!" (R-UI-11) e no payload real de 27/11 é
  negativa em 239 blocos dos macros; só Meta, Real, Neg Restante e tendência têm de ser >= 0
  (`caderno_itens.NEGATIVO_OK`, espelhado em `validacao.NEGATIVO_OK_ITENS`). Rejeitá-la tirava a chave inteira
  (achado da rodada com dado real).
  **`PRE_VENDA` e `MES_ANT_CHEIO`**: os 5 itens COM agrupador entram no FIM de `IND_VOL` (+3) e `IND_COB` (+2) das
  duas (`caderno_itens.acrescentar`; `M.INDICADORES_CADERNO_VOL/COB` = `_PAINEL` + itens, e o `caderno.py` usa as
  `_PAINEL`), com as regras de hoje; **as posições antigas não mudam** (provado byte a byte) e o **B2B não entra**
  nelas (decisão de 27/11: as duas são indexadas por agrupador).
  **Consultas PRÓPRIAS, não as de hoje ampliadas**: o índice dos itens (`M.item_caderno_volume`/
  `item_caderno_cobertura`) fica FORA de `M.INDICE_VOLUME`/`INDICE_COBERTURA` (se entrasse,
  `indicador_volume('Sabores Tt')` responderia dentro de `carregar_volume_real` e o item viraria nó de indicador no
  payload, inclusive na oculta das EV* por `volume_eventuais`) e nenhum `$select`/`$filter` existente muda — então o
  cache do `--gravar-cache` desta versão é SUPERCONJUNTO do da anterior e o `--replay` da main fecha o antes x depois
  exato. **A consulta de metas dos itens tem 3 colunas e uma medida só** (molde da `carregar_metas_incentivo`),
  NUNCA a forma de 5 colunas da consulta de metas de sempre (`META_COBERTURA` + `META_VOLUME` + `META_NEG`), que é
  frágil: em 27/11/2026 ela deu **HTTP 500 depois de ~150 s** e derrubou a rodada em três tentativas, DUAS DELAS NA
  `main` sem nenhuma mudança (17:55 e 18:01; a branch passou às 17:38 e falhou às 18:05, sempre nela) — a
  instabilidade **não vem desta etapa** e consertar aquela consulta é PR próprio. A dos itens é estreita por
  precaução, para não somar carga; por isso também no máximo
  `caderno_itens.SIMULTANEAS` (3) consultas dos itens em voo. Threads DAEMON com limite próprio
  (`M.CADERNO_ITENS_LIMITE_S`, 90 s); falha, estouro, valor não finito ou negativo onde não pode = a chave fica FORA
  com aviso e a rodada segue, sem mexer em nenhuma chave existente. Os TRÊS blocos são independentes (mês, pré-venda,
  mês anterior inteiro). **O limite vale para o NÚCLEO (o mês)** (15/12/2026, `caderno._tolerante(..., prazo)` e
  `caderno_itens.FOLGA_S`): consulta acessória (pré-venda, mês anterior inteiro ou o Real de um item de
  `REAL_ITEM_CADERNO`) que não terminou até 5 s antes do limite vira falha DAQUELA tarefa (item `null` / fim da tabela
  fora, com aviso) e a chave sai com o resto. Achado: depois das 3 consultas do ARTD 3 SKUS a carga foi de 52 s para
  mais de 90 s, a chave inteira saiu do payload e os cards dos incentivos das segmentadas sumiram. **A fila tem PRIORIDADE** (16/12/2026, `caderno_itens.prioridade`/`_limitado`): das `SIMULTANEAS` (3) vagas, primeiro o núcleo, depois o Real do mês dos itens de `REAL_ITEM_CADERNO`, a pré-venda e, por último, o mês anterior inteiro; quem só ganha a vaga depois do prazo nem consulta. Achado: na rodada completa de 16/12 10:33 BRT a vaga ia na ordem do dicionário, o mês anterior inteiro passou na frente do B2B, as 16 consultas levaram 85 s em fila, uma do núcleo não terminou e a chave saiu inteira (ARTD KO de volume, ARTD 3 SKUS e os itens dos incentivos sumiram). O aviso agora diz quais consultas atrasaram. **Sem a chave, fica a publicada do MESMO dia** (16/12/2026, `caderno_itens.manter_publicado`, chamada no `gerar.py` logo depois do `montar_payload`, fora da `--rota`; molde do `online.manter_publicado`): medido com dado real em 16/12, a fila sozinha não basta — uma consulta do núcleo presa no SAP (`neg_mes`, ~60 s, que leva 7-18 s) ainda tirava a chave (1 de 3 rodadas da branch passou). Mesmo dia = `MESMO_DIA` iguais (MES_LABEL, FECHAMENTO, DIA_HOJE, DIA_ONTEM, DATA_ONTEM, DIA_SEMANA) e as mesmas `IND_*`/`AGRUPADOR`; então volta a chave publicada (rota nova = `null`, rota que saiu fora), o fim das tabelas da PRE_VENDA/MES_ANT_CHEIO (mesma `DATA`/`MES_LABEL` e mesmas posições antigas) e a COBERTOS_CADERNO, cada uma na posição da `ORDEM_FIM`, com aviso no log; senão nada muda. `validacao._caderno_itens` só AVISA (chave ausente, item sem nenhuma rota com dado, Real do
  item maior que o do macro, pré-venda maior que o mês); erro só NaN/inf.
  Medido no payload real de 27/11/2026 (247 rotas): a chave +38,9 KB e o fim das duas do Caderno +11,3 KB
  (6,71 -> 6,76 MB); as consultas dos itens levaram 61 s em paralelo com as do mês e o `gerar.py` foi de 126 s
  (limite de atenção: 120 s — ver a pendência no PR). O `gerar.py` grava `caderno_itens_s` e
  `caderno_itens_espera_s` no log e no `GITHUB_OUTPUT`.
  `GERENTE_NOMES` e `CADERNO_CLIENTES` (caderno do vendedor, 01/12/2026; `gerador/caderno_clientes.py`, README
  "Caderno do vendedor"; R-BO-09, R-BO-11, PN-78): duas chaves opcionais do payload (eram as duas últimas até a `COBERTOS_CADERNO`), DEPOIS da
  `CADERNO_ITENS` e fora de `CHAVES_PAYLOAD`. **Quem lê, desde 02/12/2026: o nível Vendedor da aba Caderno**
  (`frontend/js/caderno_vendedor.js`; bloco "Caderno do vendedor (tela e PDF)" abaixo) — a folha A4 por rota, com
  VENDER e POSITIVAR por cliente; quem decide os itens de cada rota é o front, pela planilha de segmentação (cargo
  CONSULTOR + segmento da rota, `caderno_planilha_cv.js`): o gerador entrega TODOS os itens das tabelas de índice e
  não lê a planilha. Publicar dado por cliente no site
  público foi **autorizado** pela Carol e pelo Helder em 27/11/2026 (PN-79).
  Forma: `GERENTE_NOMES` = `{gc: nome}` na ordem do painel; `CADERNO_CLIENTES` = `{DATA, IND_VOL, IND_COB,
  ROTAS: {rota: {pv: [vender, cobertos, b2b]}}}`, com `vender` = pares `[índice em IND_VOL, meta do dia]` (1 casa,
  só item com meta > 0; `[]` = nada a vender hoje; `null` = sem o dado), `cobertos` = **bitmask** dos índices de
  `IND_COB` que o cliente JÁ comprou no mês (0 = nenhum) e `b2b` = 1 Sim / 0 Não / `null` sem informação.
  `IND_VOL` (22) = `M.INDICADORES_CADERNO_VOL` (5 macros + Del Valle Frut + os 16 itens de volume da planilha) e
  `IND_COB` (21) = `M.INDICADORES_CADERNO_COB` + o B2B **no fim**: tabelas de índice como `SEGS` e `DIAS`, **só
  acrescentar no fim**; montadas das tabelas que já existem, sem lista nova escrita à mão.
  **Clientes = a agenda de hoje** (o `CLIENTES_HOJE` do próprio payload, pelo `VISITA_HOJE`), nas rotas do payload
  com agenda; rota sem agenda e as que o painel esconde (`VIRTUAIS_ROTAS`, que já traz as ocultas das EV*) ficam
  fora — Neutraliza fica, que tem vendedor.
  **VENDER = a meta do dia do CLIENTE. DECISÃO DA KAREN (01/12/2026)**: é a **`META_RECUPERAVEL_ROTA` com
  `DATA_MOVIMENTO` = hoje, por `CD_CLIENTE` x agrupador** — a MESMA medida da meta do dia da rota no painel
  (`fontes.carregar_meta_dia`), para a folha do vendedor e o card da rota falarem do mesmo número. Fica numa
  constante única, `M.MEDIDA_META_DIA_CLIENTE`: trocá-la é uma linha. A `META_RECUP_ROTA_CONGELADA` fica **só como
  prova do mês fechado** (é assinada e não bate com a meta do dia) e a `META_NEG` de hoje segue só como base do
  `negHoje`, por rota. A rota é a da AGENDA, nunca a da linha de meta (a consulta não leva `CD_ROTA_Clien` no
  groupby). Itens de faturamento (B2B em R$) não entram no VENDER.
  **ACEITE da medida (decisão da Karen)**: Σ da medida por cliente, agrupada pela **rota da META**, = a meta do dia
  da rota do painel, com até **1 cx** de diferença, em pelo menos **95% das rotas** (`conferir_tendencia.
  aceite_meta_dia`, função pura, veredito OK/DIVERGE na E16a; `TOL_E16` e `ACEITE_E16_PCT`). A E16a passou a somar
  as candidatas **pelas duas rotas** (a do cliente e a da meta) e é a da meta que o aceite usa.
  **O aceite julga SÓ as rotas que a E16a MEDIU** (PN-88, 04/12/2026): as consultas das candidatas filtram `CM.GC`
  nas gerências de `E10_AMOSTRA` (G1, AP, IT — e a MO vem junto, porque a agrupada 'Gc. It_Mo' entra inteira no
  filtro), então o `escopo` do `aceite_meta_dia` são as rotas dessas gerências (`siglas_medidas`/`rotas_medidas`).
  Sem ele as outras ~180 rotas entravam como "0 x meta" e o veredito saía **DIVERGE 28,1%** sem nenhuma
  divergência (rodada de 04/12, com 0 rotas fora na amostra). Rota DENTRO da amostra sem nenhuma linha por cliente
  continua contando como fora: essa é divergência de verdade. `escopo=None` julga tudo (o padrão da função pura).
  O `e16_caderno_clientes.json` ganhou `E16A.aceite.escopo` {gcs, rotas}; nenhuma outra seção, consulta ou campo
  mudou.
  **PENDENTE, e não dá para medir hoje**: a `META_RECUPERAVEL_ROTA` veio **ZERADA em 202610, 202611 e 202612** — por
  rota E por cliente (a E16a de 01/12/2026 mediu: 13.760 linhas, 0 clientes com valor > 0) —, que é o mesmo motivo
  de o painel estar em fechamento. Enquanto ela estiver assim, o VENDER sai `null` em todos os clientes, com aviso
  (medido em 01/12: os 6.487 clientes com `null`, a chave em 165,9 KB em vez de 334,9 KB; o POSITIVAR e o B2B
  continuam inteiros). **Rodar o `gerar.py` e a E16 de novo num DIA ÚTIL de dezembro**, depois que o painel sair do
  fechamento, e conferir o veredito do aceite antes do merge.
  Medido em **08/12/2026** (dia útil 6, fora do fechamento; rodada local com `--saida` fora do repositório): a
  `META_RECUPERAVEL_ROTA` **já tem valor** neste mês e o aceite deu **OK — 65 de 65 rotas (100,0%)**, sobre as **68**
  rotas da amostra (AP, G1, IT, MO; as 3 que ficam fora da conta são as ocultas das EV*, com meta do dia 0).
  **Nenhuma** rota ficou fora da tolerância pela rota da META, então o veredito é OK também sem a MO (52 rotas). O
  VENDER saiu inteiro: 223 rotas, 6.485 clientes, 2,41 pares por cliente e 261,1 KB. Com isso a pendência de "rodar
  num dia útil de dezembro e conferir o veredito antes do merge" está cumprida. (Pela rota do CLIENTE, 4 rotas da
  amostra ficam fora — 122, 124, 532, 533 —, o que é esperado: cliente transferido no mês leva a meta para a rota da
  meta, e é por ela que o aceite soma.)
  Medido antes da troca, com a `META_NEG` (fica no registro porque é o número que sustenta a escolha da medida):
  Σ da meta do dia de TODOS os clientes = **683.027,5 cx = o `negHoje` bruto da rota, 100,0%** na BAND (95,1-100%
  por gerência), ou seja a consulta por cliente não perde nem inventa nada. **E a meta do dia NÃO é só dos clientes
  da agenda**: 23.081 clientes tinham meta para hoje contra 6.493 de agenda, então a soma do VENDER era **52,0%**
  do total (AT 96%, RV 51%, G1 35%, MO 12%) — a `META_NEG` de um dia é uma fatia diária da meta mensal do cliente
  (razão mês/dia 15,2 na soma, 29,1 na mediana, com 19 dias úteis), não a meta do dia de visita dele. É justamente
  isso que a `META_RECUPERAVEL_ROTA` deve corrigir, e o aceite dos 95% é o que vai provar.
  **POSITIVAR é derivado no front** (itens do consultor − cobertos): o gerador entrega o que o cliente já comprou,
  `FX_COBERTURA_REALIZADO` > 0 no mês, sem NF cancelada, por `CD_CLIENTE` x agrupador, **em QUALQUER rota** (o
  vendedor quer saber se o cliente comprou o item no mês, não em que rota a venda caiu). O KS TT **não** é filtrado
  aqui: quem decide a elegibilidade (os 4 segmentos) é o front, pelo segmento do `CLIENT_ROSTER`.
  **Os dois B2B, diferentes de propósito**: o ITEM 'B2B' de `IND_COB` é "comprou pelo B2B no mês"
  (`ORIGEM_Pedido` eq 'B2B', **sem agrupador no groupby**) e o CAMPO `b2b` é o atributo "Digitalizado B2B" da base
  (`M.COL_DIGITALIZADO_B2B`, `FL_DIGITALIZADO_B2B`; valores na base em 01/12/2026: só 'Sim' 19.298 e 'Não' 74.380 —
  outro valor vira `null`, nunca 0). Sem `ORIGEM_Pedido` no `$metadata` o item B2B **sai do fim de `IND_COB`** (o
  front acha o item pelo NOME, então nenhuma posição se move), nunca um bit 0 fingindo "não comprou".
  **Gerente**: `M.COL_NOME_GERENTE` = `DS_NOME_GC_ATUAL` da base, a ÚNICA candidata (`DS_NOME_GC_ANTERIOR` é o
  gerente anterior e `DS_NOME_GC_ATUAL_Clien` é a mesma coluna do lado do cliente na view de vendas). Conferido em
  01/12/2026: UM nome por gerência nas 16 (PA/DI, GU/PO, IT/MO e UR/RI compartilham o gerente, como as gerências
  agrupadas). Gerência com mais de um nome = a chave NÃO é criada, com aviso.
  **Fechamento e dia não útil**: sem `Calendario.hoje_util` ou com `FECHAMENTO: true` a `CADERNO_CLIENTES` **não é
  gerada** (não há meta do dia, R-MES-08). No fechamento nenhuma consulta de dado roda; em dia não útil rodam a cobertura
  e o B2B por cliente (caderno por dia de visita, abaixo), nunca a meta de hoje. O nome do gerente sai sempre, porque a folha
  da gerência também é impressa no fechamento. **PREMISSA: a Karen confirma no PR.** Sem nenhuma linha de meta de
  hoje com valor, o VENDER fica `null` em todos os clientes (a regra do `negHoje`), nunca `[]`.
  Consultas PRÓPRIAS (molde do `caderno_itens.py`), nenhum `$select`/`$filter` existente muda: (1) meta do dia por
  cliente x agrupador, (2) cobertura do mês por cliente x agrupador, (3) B2B do mês por cliente sem agrupador e
  (4) `FL_DIGITALIZADO_B2B` da base (+ a do gerente). Threads DAEMON com limite próprio
  (`M.CADERNO_CLIENTES_LIMITE_S`, 90 s) e no máximo `caderno_clientes.SIMULTANEAS` (3) em voo; falha, estouro ou
  valor inválido = as chaves ficam FORA com aviso e a rodada segue. `validacao._caderno_clientes` só AVISA (chave
  ausente em dia útil, rota com agenda e sem cliente na chave, cliente fora do `CLIENTES_HOJE` e soma do VENDER
  **fora de escala** contra a meta do dia da rota, `FORA_DE_ESCALA_CLIENTES` = fator de 10 — são medidas diferentes
  de propósito, então só um erro de medida ou de unidade dispara); erro só NaN/inf e meta do dia negativa no VENDER.
  Medido em 01/12/2026 com dado real (`--hoje 2026-11-25`, 223 rotas e 6.487 clientes da agenda): `CADERNO_CLIENTES`
  **+334,9 KB** e `GERENTE_NOMES` +0,5 KB; 3,40 pares no VENDER por cliente (máx. 15), 5,93 itens já cobertos de 21;
  nas duas rodadas pareadas, `gerar.py` **108 s (main) -> 111 s (branch)**, com as consultas por cliente em 58 s em
  paralelo com as do mês. O `gerar.py` grava `caderno_clientes_s` e `caderno_clientes_espera_s` no log e no
  `GITHUB_OUTPUT`.
  `itensCaderno` (online de hoje dos itens da planilha, 09/12/2026; `gerador/itens_online.py`, README "Online de hoje
  dos itens da planilha"; Etapa A da aba Prêmia Band, R-INC-05): a ÚLTIMA chave do `online.json`, opcional, depois do
  `gdmCliente`. **Quem lê, desde a Etapa B (09/12/2026): a aba Prêmia Band** (bloco "Aba Prêmia Band" abaixo), que dá
  caixa Online, oportunidades do dia e lista de clientes aos 8 itens da Prêmia que NÃO são do painel (cobertura SPRITE INDIVIDUAL e B2B; faturamento B2B;
  volume POWERADE, SUCOS, ARTD KO, REFRI SS, REFRI SABORES ZERO — o KS TT já tem tudo, é item do ICS GC). Forma
  ESPARSA, como o `volume`/`clientes` de hoje: `{IND_VOL, IND_COB, IND_FAT, volume: {rota: {item: cx}},
  clientes: {rota: {item: [PVs]}}, faturamento: {rota: R$}}`. **O volume vai só por ROTA** (decisão da Karen,
  09/12/2026): a consulta tem `CD_CLIENTE` no groupby porque a cobertura precisa de clientes DISTINTOS, mas o volume
  por cliente NÃO entra na chave (pesava 189,2 KB de 258,6 KB; se a Etapa B precisar dele, é uma linha no
  `itens_online.agregar`, sem consulta nova). As três `IND_*` são as MESMAS
  tabelas de índice da `CADERNO_ITENS` (`M.INDICADORES_CADERNO_ITENS_VOL/COB/FAT`; só acrescentar no fim) e a chave
  traz TODOS os itens dela, não só os 8 (mesma consulta, e a tela do Caderno precisa do resto). Quem diz se a rota
  TEM o item é a `CADERNO_ITENS` do payload (`null`), então rota sem pedido hoje simplesmente não aparece: gravar 0 ou
  `null` por rota x item num arquivo recarregado a cada ciclo custaria peso sem informação.
  **A regra do online é a de hoje, sem nada novo** (R-VOL-16/17, R-COB-03): `FONTE eq 'WF Online' and
  SITUACAO_Pedido eq 'Inc. e Exp.'` + o MESMO `fontes.filtro_online_depois` do painel (com `FONTE eq 'WF Online'` ao
  lado ele se reduz a `DATA_MOVIMENTO gt <DATA_ONTEM>`; data só no `$filter`, nunca no groupby; `DATA_ONTEM` nulo =
  sem corte). Volume = Σ `FX_VOL_PADRAO_WF_ONLINE` por ROTA, **sem exigir `Cob Online`** (R-VOL-06),
  com o agrupador EXATO do item; cobertura = clientes distintos com `FX_COBERTURA_WF_ONLINE` > 0 pela rota da venda
  (KS TT não é item desta chave, nada a filtrar); B2B = a mesma cobertura por `ORIGEM_Pedido eq 'B2B'` e **sem
  agrupador no groupby**; faturamento = Σ **`FX_VL_FATURAMENTO_WF_ONLINE`** (`M.ColMeta.FATURAMENTO_ONLINE`, a medida
  'WF Online' que espelha a `FATURAMENTO`, conferida no `$metadata` em 09/12/2026, `Edm.Decimal`; **pode ser
  negativo**). Sem `ORIGEM_Pedido` = os dois B2B fora; sem `FATURAMENTO_ONLINE` = só o faturamento fora; sempre com
  aviso, nunca outra conta. **Rotas EV* ficam FORA**, como no online do painel (`fontes._itens_online_so_painel`,
  junto do `so_painel`). Entra também na rodada só-online (`DATA_ONTEM` do cálculo local, como o resto do online
  dela) e no fechamento o online continua o de hoje (R-MES-08). Consultas PRÓPRIAS (molde do `caderno_itens.py`),
  nenhum `$select`/`$filter` existente muda; threads DAEMON com limite próprio (`M.ITENS_ONLINE_LIMITE_S`, 45 s) e no
  máximo `itens_online.SIMULTANEAS` (2) em voo; falha, estouro ou valor não finito = a chave fica FORA com aviso e a
  rodada segue.
  `COBERTOS_CADERNO` (compra do mês por cliente dos itens de cobertura, 09/12/2026; `caderno_itens.cobertos_caderno`):
  a ÚLTIMA chave do `payload.json`, opcional, depois da `CADERNO_CLIENTES` e fora de `CHAVES_PAYLOAD`.
  `{rota: {item: [PVs]}}` no molde do `COBERTOS`, só para SPRITE INDIVIDUAL e B2B (`M.ITENS_CADERNO_COBERTOS`; lida
  pela aba Prêmia Band desde a Etapa B) — a carteira inteira, para "quem já comprou / quem falta" e as oportunidades do dia. **Nenhuma consulta nova**: sai da
  mesma consulta de cobertura por cliente da `CADERNO_ITENS` (mesma regra: `FX_COBERTURA_REALIZADO` > 0, sem NF
  cancelada, pela rota da venda, EV* na oculta `{GC}-EV`), então `len(PVs)` **é** o Real do item na `CADERNO_ITENS`
  rota por rota (a E19d confere). Os **volumes por cliente dos itens não existem** no payload (o `VOLUME_CLIENTE` só
  tem os 6 macros): trazer o Real do mês por cliente dos 5 itens de volume custaria ~1,5-2,5 MB no payload (hoje
  7,46 MB, atenção em 8 MB) e **fica para um PR próprio**, se a Etapa B precisar.
  `validacao._itens_online` (no `validar_online`) e `_cobertos_caderno` (no `validar_payload`) **só AVISAM** (volume
  online do item maior que o do macro por rota x item e na BAND, cliente da cobertura online fora do `QUALQUER`, rota
  fora do payload, `len(PVs)` diferente do Real); erro só valor não finito. Medido no payload/online real de
  09/12/2026 (247 rotas): `itensCaderno` **+69,4 KB** no online.json (0,30 -> 0,37 MB; 46,5 KB o volume por rota,
  20,2 KB a cobertura e 2,4 KB o faturamento; o volume por cliente, que ficou fora, pesava 189,2 KB em 1.760
  clientes) e
  `COBERTOS_CADERNO` **+109,4 KB** no payload (7,35 -> 7,46 MB; 221 rotas, 12.646 PVs). As consultas levaram 27 s em
  paralelo com as do mês (espera 0,0 s) e a rodada só-online não mudou de tempo (44 s nos dois lados).
  Achado da E19 de 09/12/2026 (dado real, dia útil 7 de 22, corte 08/12): **item <= macro em todos os 16 itens**
  de volume na BAND e **0 caso por gerência e por rota**; `COBERTOS_CADERNO` com **resíduo 0** nas 16 gerências
  (BAND 6.191 clientes em Sprite Individual e 6.455 no B2B, 221 rotas, 6 ocultas das EV*); as 3 consultas da E19
  levaram 3,5 + 2,4 + 2,4 s (9.960 + 774 + 1.080 linhas). O faturamento online do B2B existe e é grande
  (R$ 1.051.952,82 na BAND às 12:44). **O resíduo da E19c só é 0 com o `online.json` e a E19b da MESMA rodada**:
  o online de hoje muda a cada minuto (pedido novo entra, pedido faturado sai da linha 'WF Online' e vai para o
  Real), então a seção imprime os dois horários e o resíduo é o que se moveu entre eles (de 12:01 a 12:44, -0,3 a
  -5% por item). A chave acompanha a `CADERNO_ITENS`: na rodada em que as consultas dos itens passaram dos 90 s,
  as duas saíram do payload juntas, com aviso, e a rodada seguiu.
  `VOLUME_CLIENTE_ITENS` e `itensCaderno.volumeCliente` (volume por CLIENTE dos itens nas rotas SEGMENTADAS,
  Etapa A de 10/12/2026; `gerador/volume_cliente_itens.py`, README "Volume por cliente dos itens nas rotas
  segmentadas"): a `VOLUME_CLIENTE_ITENS` é a **ÚLTIMA** chave do `payload.json`, opcional, depois da
  `COBERTOS_CADERNO` e fora de `CHAVES_PAYLOAD`; o `volumeCliente` é a **última** sub-chave do `itensCaderno` do
  `online.json`. **Quem lê, desde a Etapa B (10/12/2026): a lista de clientes das gavetas dos itens de volume** nas
  abas Novos Negócios, Todos a Bordo e Prêmia Band (`listaVolumePb`; bloco "Gavetas dos itens de volume abrindo nos
  clientes" abaixo). Forma, no molde do `VOLUME_CLIENTE`: `{IND_VOL, ROTAS: {rota: {pv: [[metaNeg, real] | null]}}}` e
  `volumeCliente: {rota: {pv: {item: cx}}}`; `IND_VOL` = a MESMA tabela de índice da `CADERNO_ITENS`
  (`M.INDICADORES_CADERNO_ITENS_VOL`, **só acrescentar no fim**). O par é CRU (`[Meta NEG, Vol Real]`, 1 casa),
  sem o `pct`/`status` do `VOLUME_CLIENTE`: quem recalcula com o online é o front, como já faz na barra do Volume.
  `null` = o cliente não tem Meta NEG nem venda naquele item; cliente com `null` em TODOS os itens não entra
  (forma esparsa), e cliente com venda e sem meta FICA, com meta 0 (ao contrário do `VOLUME_CLIENTE`, que é montado
  do roster). **2 casas** (`volume_cliente_itens.CASAS`), não a 1 casa do `VOLUME_CLIENTE` dos macros: medido com
  dado real em 10/12/2026, 1 casa zerava o Real de 122 clientes (e a Meta de 362) nos itens que vêm em frações de
  caixa (Artd Ko, Sol, Eisenbahn Estilos) e deixava a Σ dos clientes **0,58 cx** abaixo do Real do item na rota, ou
  seja acima da tolerância do próprio aviso da validação (0,5 cx); com 2 casas o resíduo máximo é **0,11 cx** e a
  chave cresce 11,3 KB. O online por cliente fica com 4 casas, como o `volume` por rota da mesma chave.
  **SÓ AS ROTAS SEGMENTADAS** (decisão da Karen, 10/12/2026; PN-72): a classificação sai do campo
  **`Segmentação Atual`** da base de clientes (`M.ColBase.SEGMENTACAO` = `DS_SEGMENTACAO_ATUAL`; a
  `DS_SEGMENTACAO_ANTERIOR` é a de antes), **um valor por rota** (o de mais clientes, `por_rota`), e entram só
  `Segmentada Mini` e `Segmentada Mod` (`M.SEGMENTACOES_SEGMENTADAS`, comparação por `normalizar`;
  `M.rota_segmentada`). Mista, Cokenet, Neutraliza, Virtual, Eventual e sem valor ficam FORA, e as rotas EV* nunca
  entram (o online já as descarta em `fontes._itens_online_so_painel`). Valores na base em 10/12/2026, nas 256
  rotas: Mista 182, Eventual 23, Cokenet 12, Neutraliza 11, Segmentada Mod 10, Segmentada Mini 9, Virtual 9 — as
  **19 segmentadas** (131 132 133 231 232 233 234 411 421 511 512 513 514 515 A11 A12 G11 P11 R11) são EXATAMENTE
  as 19 da planilha de segmentação do front (`caderno_planilha_cv.js`), sem nenhuma diferença de valor. O gerador
  **não lê a planilha** (R-BO-08): quem compara as duas é a E20a.
  **A `Segmentacao` é compartilhada** (molde do `caderno.DiaPreVenda`): um objeto resolvido UMA vez por rodada sob
  lock, usado pela carga do payload e pela do `itens_online` — a consulta da base roda uma vez só, inclusive na
  rodada **só-online**. Se ela falhar, a `VOLUME_CLIENTE_ITENS` fica fora com aviso e o `volumeCliente` também,
  sem tocar no resto do `itensCaderno`.
  **Contas, sem fórmula nova**: Meta = `META_NEG` do cliente x agrupador do item (a mesma do `VOLUME_CLIENTE`,
  somada em qualquer `NF_STATUS`, que é onde a linha 'Meta NEG' vive) e Real = `FX_VOL_PADRAO_FAT` com os status de
  `M.STATUS_NF_REAL` (R-VOL-09, `M.status_nf_real`), pela **rota do CLIENTE** (`CD_ROTA_Clien`, como a
  `CADERNO_ITENS`), sem NF cancelada e sem online (`M.FILTRO_PEDIDOS_ONLINE`). Então **Σ do Real dos clientes de uma
  rota = o Real daquele item na `CADERNO_ITENS`** (a invariante que a E20 confere) e Σ da Meta NEG <= `META_VOLUME`
  da rota (a parte distribuída). O online por cliente é o MESMO número do `volume` por rota, só desagregado.
  **Consultas**: UMA própria para o payload (rota x cliente x agrupador x `NF_STATUS` com `FX_VOL_PADRAO_FAT` e
  `META_NEG`, filtrada pelas rotas segmentadas no `$filter`) — não dá para ampliar a `caderno_itens.consulta_vol_real`,
  que não tem `CD_CLIENTE` e cobre as 247 rotas; e **ZERO para o online**: a consulta dos itens já traz o
  `CD_CLIENTE` no groupby e o `agregar` só deixou de descartá-lo nas rotas segmentadas. Nenhum `$select`/`$filter`
  existente muda, então o cache do `--gravar-cache` desta versão é SUPERCONJUNTO do da anterior e o `--replay` da
  main fecha o antes x depois exato. Thread DAEMON com limite próprio (`M.VOLUME_CLIENTE_ITENS_LIMITE_S`, 90 s);
  falha, estouro, valor não finito ou negativo = a chave fica FORA com aviso e a rodada segue.
  `validacao._volume_cliente_itens` (payload) e a checagem (3) do `_itens_online` **só AVISAM** (Σ do Real dos
  clientes diferente do Real do item na `CADERNO_ITENS` acima de `TOL_VCI` 0,5 cx, rota fora do payload, cliente com
  dado em item que a rota não tem, cliente fora do `CLIENT_ROSTER` — transferido ou desativado com venda no mês, o
  dado é real e entra —, e Σ do online por cliente diferente do volume da rota); erro só NaN/inf ou valor negativo.
  Medido com dado real em 10/12/2026 (dia útil 7 de 22, 247 rotas): a chave **+119,7 KB** no payload
  (7,44 -> 7,56 MB; 19 rotas, 592 clientes, 8.511 pares, 14,4 por cliente) e o `volumeCliente` **+2,4 KB** no
  online.json (8 rotas, 15 clientes às 10:22). A consulta por cliente levou 33,7 s (segmentação 21,4 s) em paralelo
  com as do mês, espera 0,0 s, e o `gerar.py` foi de **166 s (main) para 143 s (branch)** na rodada completa — a
  diferença entre rodadas é maior que o custo da etapa. **O peso é pequeno porque são só as 19 rotas**: o cálculo
  do PR da `COBERTOS_CADERNO` (~1,5-2,5 MB) era para as 247. O `gerar.py` grava `volume_cliente_itens_s`,
  `volume_cliente_itens_espera_s` e `segmentacao_s` no log e no `GITHUB_OUTPUT`.
- **Todo nome de coluna, filtro e agrupador fica em `backend/gerador/mapeamento.py`.** Valores conferidos em 13/10/2026:
  - Base de clientes guarda histórico: filtrar `FL_CORRENTE eq 'S' and STATUS_CLIENTE eq 'Ativo'`.
  - Gerências do painel na fonte (`M.GC_ORIGEM`): `Gc. G1/G2/G3/Ap/It_Mo` conferidas; `Gc. At/An/Sl/Rv/Pa_Di/Ur_Ri/Gu_Po`
    A CONFIRMAR (vistas no comodato). As agrupadas (It_Mo, Pa_Di, Ur_Ri, Gu_Po) são separadas pelo prefixo do supervisor
    (`Sv. Pa. 3` → `SV.PA.3` → `PA`; `M.GC_SIGLAS_ORIGEM`); prefixo fora da gerência entra e vai para o log.
    16 siglas com o nome da praça em `M.GC_NOMES` (fonte única, no payload em `GC_NOMES`), na ordem do painel:
    AN AP AT G1 G2 G3 PA DI RV SL GU PO IT MO UR RI. `GC_ATIVAS` (payload) = as com dados, nessa ordem (é também a de
    `DATA`); o front lista as 16 por `GC_NOMES` (sem dados = desabilitada) e rotula "GC.G1 · Goiânia 01" (`rotuloGc`).
    Não há mais regiões: payload antigo com `REGIOES` é ignorado (sem `GC_NOMES`: ordem do `GC_ATIVAS`, só o código).
    Supervisores vêm com espaço (`Sv. G3. 1`). Ignorar `Sv. Bl.*` (balcão), rotas `EV*` e supervisor fora de
    `SV.<sigla>.<n>` (também na At); as ignoradas são contadas por gerência e motivo no log.
  - Agrupadores têm grafia própria (`Cctm 2l Pet`, `Ks Tt`...). `Cervejas` é cobertura E volume.
    `Destilados` é outro agrupador já contido em `Dest+Art+Cnd`: nunca somar.
  - A consulta de vendas SEMPRE filtra os agrupadores (sem filtro vira cliente × 748 agrupadores): os 17 do painel +
    Del Valle Frut e os 3 do incentivo (`M.AGRUPADORES_CONSULTA_VENDAS`). Compras do mês, cobertura e "qualquer compra hoje"
    (Revertido da VZ) continuam só com os 17 (`M.agrupador_do_painel`).
  - Pedidos de hoje (`FONTE = 'WF Online'`) só contam com `SITUACAO_Pedido = 'Inc. e Exp.'` (fora Cancelado/Reprovado)
    **e com `DATA_MOVIMENTO` depois do último dia útil fechado** (`fontes.filtro_online_depois`, abaixo).
    Basis e Meta NEG vêm na mesma consulta: o filtro é `(FONTE ne 'WF Online' or SITUACAO_Pedido eq 'Inc. e Exp.')`,
    nunca `SITUACAO_Pedido eq 'Inc. e Exp.'` puro (sumiria a meta por cliente, que tem situação 'Meta NEG').
  - **NF cancelada não é venda** (decisão de 26/10/2026): a consulta de vendas tem `M.FILTRO_SEM_NF_CANCELADA`
    (`NF_STATUS_Nota_Fiscal ne 'Cancelada' or ... eq null`) no `$filter`: fora da cobertura do mês (todos os
    indicadores) e das compras do mês (Base/Sem compra, `SEM_COMPRA_MES`). Toda linha tem status ('Acertado', 'Em
    Aberto', 'Cancelada', 'Meta NEG', 'WF Online'): online e meta por cliente continuam. Nunca o status no `$select`
    dessa consulta (+66% de linhas, 29 → 53 s em 26/10). O Vol Real já ficava só com `M.STATUS_NF_REAL`. Medição de
    26/10/2026 (dia útil 17): as 19.473 linhas canceladas tinham cobertura > 0; sem elas, de −2 a −6 pontos por item na
    BAND (4.113 clientes a menos no ICS GC + NN) e Sem compra 3.691 → 4.065.
  - `META_DIA` (meta do dia antiga) não é mais usada pelo gerador; só o `conferir_tendencia.py` a lê para comparar.
  - Meta de volume por cliente = `META_NEG` por `CD_CLIENTE` × `DS_AGRUPADOR_Agrupador_Prod`.
  - Venda Zero: `Concluído(Contrato)` + `AGRUPADOR_EQPTO = 'Total Ko'` + Fountain + `Giro Zero`, deduplicando por
    `CD_EQUIPAMENTO_Equipame`. A meta só existe por gerência; o gerador rateia pelas rotas pela quantidade de geladeiras.
- **KS TT: Real e Online filtrados pelos 4 segmentos; meta sem filtro** (`M.SEGMENTOS_KS_TT`).
  A cobertura de todos os indicadores conta para a rota da venda, mesmo de cliente transferido ou desativado
  (sem filtro de roster). Segmento: o da base (roster da rota); para quem saiu dela, `DS_SEGMENTO_Clien` da venda.
  O filtro fica em `payload.py` (`_filtra_ks_tt`, `online_ks_tt`), então o front recebe tudo pronto. O `QUALQUER`
  do online não é filtrado. `validacao.py` reprova KS TT com cliente da base de segmento não elegível; real > `baseKsTt`
  só gera aviso (clientes que saíram da rota; nunca nas rotas ocultas das EV*, que não têm base).
- **Tendência de volume = critério do SAC** (`modelo.meta_e_restante` + `indicador_volume`, espelhada em
  `agrega()` do app.js e `soma()` do resumo.js), por rota × macro de volume:
  Meta = `META_VOLUME_Chave_Meta_SAP` da rota (é o que o SAC mostra como "Meta NEG"; a soma de `META_NEG` dos
  clientes é menor porque parte da meta não está distribuída — vai no payload só como `metaNegClientes`);
  Vol Real = `FX_VOL_PADRAO_FAT` do mês com `NF_STATUS_Nota_Fiscal` em `M.STATUS_NF_REAL` (via `normalizar`);
  Neg Restante = `META_NEG` de hoje ao fim do mês agrupada pela **rota da meta** (`CD_ROTA_Chave_Meta_SAP`, como o
  SAC; pela rota atual do cliente, `CD_ROTA_Clien`, cliente transferido leva a curva para a rota errada — AP e MO
  divergiam em 18/10), direto quando a `META_NEG` do mês dessa rota fica a até 1% da Meta; acima disso, escalonado
  (Meta × restante / mês) e a rota vai para o aviso. Se a consulta pela rota da meta falhar ou vier sem rota, volta
  à curva pela rota do cliente, sempre escalonada (`fontes.carregar_curva_neg`); Tendência = Vol Real + Neg Restante; % = Tendência / Meta, verde com % >= 100; Dif = Vol Real − Meta.
  Casos-limite (aviso por rota × macro): META_VOLUME sem META_NEG → Neg Restante = Meta × dias úteis restantes
  (com hoje) / dias úteis do mês; sem META_VOLUME → Meta e restante = somas de META_NEG; nenhuma → indisponível,
  exceto com Real ≠ 0 (1 casa) nos 5 macros (decisão de 27/10/2026, como o SAC soma): meta 0, Neg Restante 0, tendência = Real
  (`modelo.SEM_META`, aviso "Real sem META_VOLUME nem META_NEG"; também no `MES_ANTERIOR`: [Real, 0]). Em 27/10: R31
  (Neutraliza RV) Cervejas 605 cx, T07 (G3) DAC 3,2 e Cerv 0,3. No front, o card da rota sozinha mostra Meta 0 e "—".
  Meta do dia = `META_RECUPERAVEL_ROTA` por **rota da meta** (`CD_ROTA_Chave_Meta_SAP`, como o SAC; decisão de
  20/10/2026: pela rota do cliente, a meta de cliente em rota EV* sumia, AP −783 e PO −137) × agrupador com
  `DATA_MOVIMENTO` = hoje (se der HTTP 500, repete por gerência; se falhar ou vier sem rota, pela rota do cliente,
  com aviso no log; se falhar também, `metaDia = null`, nunca outra conta). Supervisão e gerência somam as rotas e recalculam
  o %. `validacao.py` informa por gerência a meta não distribuída (META_VOLUME − soma META_NEG), sem reprovar.
  **Neg de hoje (`negHoje`, 30/10/2026; README "Neg de hoje")**: chave opcional no fim do bloco de volume de cada rota
  (5 macros e Del Valle Frut). A "tendência com online" que ela serviria (Etapa 9) foi **CANCELADA** pela Karen em
  10/11/2026: a chave continua no payload (medida e validada), **sem consumidor** — nenhuma tela do front a lê, nenhum
  número depende dela e não existe "tendência c/ online" no painel. Não reintroduzir sem uma decisão nova. `fontes.carregar_neg_hoje` = `META_NEG` com
  `DATA_MOVIMENTO eq hoje` (`filtro_hoje`) por rota x agrupador, no pool das consultas do mês, pela rota da meta; se a curva
  ficar na rota do cliente (`ROTA_CLIENTE`), de novo por `CD_ROTA_Clien` (mesma base da Neg Restante); HTTP 500 = por
  gerência (`_por_rota`); falha ou sem linha de hoje com valor = null em TODAS as rotas + aviso (nunca outra conta); só com
  `Calendario.hoje_util` (dia útil, fora do fechamento); rota sem linha = 0. `modelo.neg_hoje(caso, ...)`: DIRETO e
  SEM_META_ROTA = bruto; CURVA = Meta x bruto / META_NEG do mês (o fator do restante); SEM_CURVA = Meta / dias úteis do mês;
  SEM_META e EV* = 0. 0 <= negHoje <= negRestante (`validacao._neg_hoje`, `TOL_NEG_HOJE` 0,1: só aviso). Espelho:
  `modelo.agrega_volume` e `NUCLEO.agrega` (`volAgg.nh`) somam as rotas com o campo (null se nenhuma; null no fechamento);
  `TestEspelhoNucleo` roda o nucleo.js no node. Tempo em `Fontes.tempos['neg_hoje_s']`. Medido no payload real de
  10/11/2026 (1.124 rotas x macro: 1.106 nos 5 macros + 18 de Del Valle Frut): +17,1 KB (6,89 -> 6,91 MB);
  `neg_hoje_s` 10-19 s, em paralelo com as do mês (gerar.py 71-97 s, igual à main nas mesmas condições).
  **`DATA_MOVIMENTO` só no `$filter`, nunca no groupby**: por rota × agrupador × dia são ~25 mil linhas e ~150 s
  por medida (17/10); `META_NEG` do mês e restante são duas consultas por rota × agrupador. Literal de data pelo
  tipo do `$metadata` (`fontes.literal_data`). Todas as consultas do mês rodam em paralelo (meta: gerar.py < 60 s).
- **Barra por cliente (aba Volume)**: payload traz [Meta NEG, Vol Real] do cliente; o front soma o volume online de
  hoje do cliente (`online.json` → `volumeCliente`, também na rodada só-online) e recalcula % e status (mesma regra
  de cor; `modelo.bloco_cliente_com_online`). Só na barra: Real de rota/SV/GC e tendência ficam só com o faturado;
  no Resumo de Vendas o online fica na coluna própria. No fechamento o online não é somado.
- **Fechamento do mês (automático)**: do dia 1 até o fim do 1º dia útil de M e, depois, enquanto alguma gerência
  (de `M.GC_ORIGEM`, presentes na base) não tiver `META_VOLUME` > 0 e `META_COBERTURA` > 0 para M (meta por rota →
  gerência pela base de clientes). Dia útil pelo calendário do Datasphere (`NO_DIA_UTIL`), senão cálculo local.
  Nesse período TODO o payload é de M−1 (`cal.anomes`), com `FECHAMENTO: true`, calendário fechado
  (DIA_ONTEM = DIA_HOJE = TOTAL, PACE 100), volume sem tendência/meta do dia (% realizado = Vol Real / META_VOLUME), Venda Zero indisponível
  (comodato nem é consultado). O online continua sendo o de hoje (consulta extra só `FONTE = 'WF Online'` em M) e
  ganha `fechamentoMes` = rótulo de M−1; na rodada só-online o rótulo sai do payload publicado. O input manual
  `fechamento` do workflow só sobrepõe o rótulo da tag. `validacao.py` compara quedas (rotas, clientes, volume real)
  só com o payload publicado do mesmo `MES_LABEL`; na virada, só avisa.
  **A caixa Online dos cards no fechamento (R-MES-08; relato da Karen de 02/12/2026; só front, 10 linhas do `app.js`)**:
  o ramo de COBERTURA do `caixaOnline` não tinha guarda de fechamento e comparava o online de HOJE com
  `NUCLEO.metaDiaCobertura(b, TOTAL_DIAS_UTEIS)`; no fechamento `DIA_HOJE = TOTAL`, então o `gap` do `agrega` é
  `Meta − Real` do mês FECHADO: um número parado em todas as rodadas do fechamento ("meta do dia N"), que ainda
  pintava a caixa de verde ("no ritmo"). Valia igual para ICS GC, **Novos Negócios** e **Todos a Bordo** (um caminho
  só); a Karen reportou as duas últimas porque ali quase todo item fica >= 100% e a "meta do dia" minúscula salta aos
  olhos — medido no payload de 01/12: em GC.SL e GC.RI os 9 cards do ICS GC tinham Real >= Meta e mostravam "meta do
  dia N". Agora, com `P.FECHAMENTO`, a caixa das coberturas mostra SÓ o online do dia (`obox nd`, "online hoje",
  `—` sem `online.json`), como o **volume** (`b.metaDia` já vem null do `agrega`) e como a **cascata**
  (`metricas`: `md = fech ? null : …`). Nenhum número muda, dentro ou fora do fechamento (antes x depois: fora do
  fechamento tudo byte a byte; no fechamento só a `.cr` dos cards de cobertura). FICA EM ABERTO (achado do mesmo
  diagnóstico; decisão da Karen de deixar para etapa própria): o `celInd` do `resumo.js` usa
  `% = |Real ∪ online| / Meta` sem guarda de fechamento (o `celVol` tem), o que infla o % das coberturas do Resumo em
  0 a 1 p.p. durante o fechamento. Testes: Parte AU do front.test.js ((a) e (d) falham sem a correção; (b) e (c) são
  as guardas de "nada mais muda").
- **Neutraliza e virtuais são POR ROTA** (`M.NEUTRALIZA_ROTAS`, `M.VIRTUAIS_ROTAS`; listas únicas, no payload
  `NEUTRALIZA_ROTAS`/`VIRTUAIS_ROTAS`, o front lê de lá; `CONFIG.SV_EXCLUIDOS` só para payload antigo). Valem em qualquer
  gerência, inclusive na AT. A supervisão no front soma só as rotas normais dela (`rotasNormais`) e só aparece se tiver
  alguma (`svsVisiveis`); o total da gerência e da Diretoria soma tudo (`rotasDe(gc,'')`).
  Neutraliza: no total; linha "Neutraliza" no fim das supervisões da cascata (`ctxNeutraliza`, rotas e clientes dentro)
  e opção "Neutraliza" no filtro de supervisão (`SV_NEUTRA`; o Resumo e o link dele viram a gerência); clientes na busca,
  na base e nas listas; fora do Resumo, do "puxa a média" e da Venda Zero (card escondido se o filtro só tem Neutraliza;
  sem linha na cascata da VZ). Virtuais: só no total (Volume/ICS/NN), ocultas em tudo o mais (sem cliente na base);
  na cascata, só uma nota no fim das supervisões com Meta e Real delas (`notaVirtuais`; linhas + nota = card).
  As duas fora da Venda Zero no back-end (lista, geladeiras ativas e rateio da meta); `COMODATO_CLIENTE` (tag/GDM) só
  sem as virtuais. A 551 não tem versão corrente na base (FL_CORRENTE = 'S'; só histórico Ap/At até 03/2026), nem venda
  ou meta em out/26: fica na lista e entra sozinha se voltar. Ocultas (`M.OCULTAS`: SV.G3.3): fora do "puxa a média" e
  das listas de clientes; na AT (`M.GC_SEM_OCULTAS`) nenhuma supervisão é oculta (nem "sem vendedor").
- **Clientes em rotas EV*** (decisão de 20/10/2026, como o SAC): a rota EV continua fora do painel, mas o Vol Real de
  volume (5 macros; Del Valle Frut só na G2) dos clientes que estão nela entra no total da **gerência comercial do
  cliente** (`M.ColMeta.GC_COMERCIAL`, coluna opcional da consulta do Vol Real; `VolumeMes.eventuais`), numa rota oculta
  por gerência (`M.rota_eventuais`: `AP-EV`) e supervisão própria (`M.sv_eventuais`: `SV.AP.EV`, nunca aparece).
  Só nas gerências com rotas no painel (`fontes.volume_eventuais`; o resto e cliente sem gerência comercial vão para o
  log). Meta 0, sem Neg Restante (tendência = Real), meta do dia 0, sem clientes; fora da Venda Zero e do online.
  **Só as vendas com rota da meta** (decisão de 27/10/2026, Flash de Vendas do SAC): venda em rota EV* com
  `CD_ROTA_Chave_Meta_SAP` '--'/vazia (sem chave de meta; quase só `DS_COD_OPER_Nota_Fiscal` = 'Venda A Consumidor
  Final', ex.: EVF = venda a funcionário da G3) fica fora do Real, como o SAC (`fontes.sem_rota_da_meta`; `META_ROTA`
  opcional na consulta do Vol Real e no `mes_anterior.consulta_volume`; sem a coluna, entra tudo com aviso; log "Vol Real
  de rotas EV* sem rota da meta" por gerência e rota). Rotas normais não mudam: todas as vendas delas têm chave (27/10).
  Medição de 27/10: o SAC bate somando por `DS_GERENCIA_COM_Chave_Meta_SAP` (= esta regra; |dif| ≤ 0,5 cx nas 16 x 5
  macros); saíram Refri 442, Cerv 27, Água 1.478, Still 117, DAC 49 cx (G3 124/15/627/66/45; AN 176/4/420; SL Água
  264; DI 63/0/24); ficam só AP EV5 e G2 EV1 (com chave de meta). A cobertura das EV* (abaixo) não mudou.
  **Cobertura** (decisão de 26/10/2026): os clientes cobertos deles também entram, na mesma rota oculta, no ICS GC, em
  Novos Negócios e no Todos a Bordo (`carregar_vendas` lê `GC_COMERCIAL`, coluna opcional, e junta em
  `cobertos[M.rota_eventuais(gc)]`; `carregar` cria a rota oculta também sem Vol Real; `modelo.cobertura_eventuais`:
  meta 0 e o Real nos itens com cliente coberto, os demais indisponíveis; KS TT pelo segmento da venda). Todos a Bordo:
  o gerador só preenche o item na oculta da gerência que tem rota com meta dele (`payload.inc_da_gc`: nas BARRACUDA a
  Heineken dos clientes EV* fica fora, e a Diretoria fecha com as linhas das gerências) e o front a soma só junto das
  rotas com meta do item (`rotasInc`; escopo sem meta continua "Sem meta"/"Exclusivo portfólio Full"). Medição de
  26/10: +168 clientes no ICS GC + NN da BAND (G3 +84, IT +23); Heineken +21, Heineken 600ml +11. Payload: em
  `VIRTUAIS_ROTAS` (o front esconde como virtual, também o front antigo em cache) e em `EVENTUAIS_ROTAS` (chave nova,
  obrigatória na validação); na cascata, nota "Inclui clientes de rotas eventuais (EV*): Real X" (`notaVirtuais`, também
  nas coberturas). A validação não conta essas rotas na disponibilidade de cobertura nem nas quedas de rotas.
  Outras rotas fora do painel (SV.BL.*, APE...) continuam fora (em 20/10 não tinham diferença contra o SAC).
  Neutraliza já entrava inteira no total da gerência e da Diretoria (volume e cobertura; conferido em 26/10).
- **Del Valle Frut** (`M.VOLUME_EXTRA`: `VOL DEL VALLE FRUT`, agrupador oficial "Del Valle Frut", conferido em 19/10/2026
  nas 18 rotas da G2; "Dv Frut" tem os mesmos números mas não é o oficial; só G2; **sem card no painel desde
  21/12/2026**, pedido do Fernandes, "ficam somente os macros": `cardsDaAba` não acrescenta mais os extras e a busca
  de cliente mostra só os 5 quadrinhos; o nó continua no payload): todas as regras de volume; fora de
  `GROUPS`/`COV_GRUPO`/`INDICADORES_VOLUME` (nunca somado aos 5 macros; fora do Resumo, da Diretoria, do ritmo de
  coberturas e do "puxa a média"); nó do indicador e 6º bloco do `VOLUME_CLIENTE` só nas rotas com o dado. Sem
  META_VOLUME nem META_NEG na G2: indicador indisponível (sem card) e aviso no log. Rótulo do extra: `VOLUME_EXTRA[k]
  ['label']` (não está em `M.LABELS`).
- **O online só com os pedidos depois do último dia útil fechado** (decisão da Karen, 04/12/2026; README, "O online
  só com os pedidos depois do último dia útil fechado"; só `fontes.py`): a consulta de vendas leva um termo a mais no
  `$filter`, `fontes.filtro_online_depois(cons, data_ontem)` = `(FONTE ne 'WF Online' or DATA_MOVIMENTO gt
  <DATA_ONTEM>)`, literal pelo `fontes.literal_data` e a data **só no `$filter`, nunca no groupby**. `data_ontem` =
  `cal.data_ontem` (o DATA_ONTEM do payload) e, na rodada `--so-online`, o do `calmod.calcular_local` (é o calendário
  que ela devolve). Só as linhas 'WF Online' são afetadas: Basis (cobertura e compras do mês, `SEM_COMPRA_MES`) e Meta
  NEG (meta por cliente) continuam inteiras — por isso o `ne 'WF Online' or`. **Por que**: a BAND trabalha com pedido
  imediato (digitado e faturado no mesmo dia), a linha 'WF Online' só sai da fonte quando o pedido é faturado e em
  03/12/2026 (pedidos de 02/12 não exportados) o online trouxe 5.741,7 cx de Refrigerantes de um dia anterior (3,6% da
  BAND, 30% na DI). Dia útil comum = só hoje; segunda = sábado + domingo + segunda; dia seguinte a feriado = feriado +
  hoje; sábado de rota antecipada = a sexta ainda não faturada + o sábado (em dia NÃO útil o corte recua um dia útil,
  `calendario.corte_online`, pedido do Fernandes de 18/12/2026; no fechamento e em dia útil, o `DATA_ONTEM`). **Fechamento**: o corte é o último dia útil do mês de REFERÊNCIA
  (M-1), e o online é do mês M, então nada sai (a consulta extra do fechamento leva o mesmo termo). Sem `DATA_ONTEM` =
  o filtro de situação de sempre, com aviso no log (`_avisa_sem_data_ontem`), nunca outra conta.
  `online.manter_publicado` não muda. **No payload mudam SÓ as chaves que derivam do online de hoje** (medido em
  04/12/2026 com o mesmo cache nos dois lados): `REVERTIDO_HOJE`, `OPORTUNIDADE_HOJE` (e os mesmos números em
  `indicators/VENDAZERO/revertidoHoje|oportunidadeHoje`) e o `revertido` de `VENDAZERO_CLIENTES` — o cliente de Venda
  Zero cujo único pedido era de um dia fechado deixa de ser "revertido hoje" e volta a ser oportunidade do dia; e 34
  blocos de `VOLUME_CLIENTE` que existiam só por uma linha 'WF Online' de dia anterior (Meta NEG 0 e Real 0) viram
  `null`, sem mudar número nenhum (a soma da Meta NEG fica 0,000 nos dois lados). Meta, Real, tendência, meta do dia,
  cobertura, `metaNegClientes`, `SEM_COMPRA_MES`, `MES_ANTERIOR`, `PRE_VENDA`, `MES_ANT_CHEIO`, `CADERNO_*` e
  `COMODATO_CLIENTE` ficam iguais; na união dos caches das duas versões, 76 das 88 respostas são compartilhadas e as
  12 que diferem são exatamente as consultas de vendas (uma por gerência de origem). Medido em 04/12/2026 (dia útil 4
  de 22, DATA_ONTEM = 03/12): saem 2.584,2 cx de Refrigerantes da BAND (4%), Água Mineral 3.797,6 (7%), Still 412,3
  (10%), Dest+Art+Cnd 251,9 (23%), Cervejas 6,8 (1%); DI 42% do Refri, GU 27%, PA 15%. Testes:
  `backend/tests/test_online_dia.py` (19). Conferência: seção E17 do `conferir_tendencia.py` (abaixo).
- **Fechamentos dos meses anteriores (Etapa A, 08/12/2026; `gerador/fechamentos.py`; README, "Fechamentos dos meses
  anteriores")**: ARQUIVO À PARTE `frontend/data/fechamentos.json` (fora do payload; quem lê é a página "Fechamentos"
  do Back Office, Etapa B, abaixo; payload e online byte a byte). M-1, M-2 e M-3, só os 5 macros. **Regra do Flash (R-FNT-14), diferente de propósito da
  `MES_ANTERIOR`/`MES_ANT_CHEIO`** (que vão pela rota ATUAL do cliente): Real (`FX_VOL_PADRAO_FAT`, `M.STATUS_NF_REAL`)
  pela gerência da META (`M.COL_GC_META` = `DS_GERENCIA_COM_Chave_Meta_SAP`) e rota da META, sem chave de meta fora,
  EV* na oculta `<GC>-EV`, gerência fora das 16 fora; todas as rotas da meta do mês (extintas também); SV/GC da chave
  de meta daquele mês (`M.COL_SV_META`). Meta = META_VOLUME, senão ΣMETA_NEG, senão 0 com Real; `null` sem nada.
  Forma `{GERADO_EM, MESES: [{ANOMES, MES_LABEL, TOTAL_DIAS_UTEIS, CONSULTADO_EM, IND, GC, ROTAS, SV_DA_ROTA,
  GC_DA_ROTA}]}`; coberturas depois com chaves próprias (`IND_COB`...), sem mexer nas de volume. M-1 a cada rodada,
  M-2/M-3 uma vez por dia (reaproveita o publicado com `CONSULTADO_EM` de hoje). Threads DAEMON, limite
  `M.FECHAMENTOS_LIMITE_S` (90 s); falha/estouro/negativo/não finito = o mês publicado fica (ou sai) + aviso, nunca
  derruba a rodada. Sem consulta na `--so-online` e na `--rota`. `validacao.validar_fechamentos` só avisa (mês ausente,
  BAND 0, queda > 1% do M-1); NaN/inf = o arquivo não é gravado. No fechamento, o log compara o M-1 com o Real do
  payload (gerência x macro, > 0,5 cx). O `atualizar-dados.yml` faz `git add` do arquivo quando ele existe.
- **Fechamentos na tela (Etapa B, KO, 08/12/2026; `frontend/js/fechamentos.js`, global `FECH`; README, "A tela dos
  fechamentos no Back Office")**: só front. Item "Fechamentos" (seção própria depois de Volume) no menu do Back Office
  para staff (`TELAS`/`MONTA.fechamentos` = `telaFechamentos` no `backoffice_staff.js`; `S.fm` = ANOMES da aba aberta).
  `fetch` no-store do `data/fechamentos.json` na 1ª abertura (`FECH.precisa`/`carrega`; de novo após `PAYLOAD_POLL_MS`;
  `BOS.entra` zera); falha/forma inválida = "Fechamentos indisponíveis" (`#fchAviso`), resto intacto; o `exporta` espera
  o `FECH.garante()` antes de montar as abas. `FECH.monta(F, P, {gc, sv, rota}, {ks, rotulo, oficiais})` é PURA. Linhas:
  gerência = total = `GC` do arquivo (nunca soma) + supervisões DO MÊS (`SV_DA_ROTA`) só com as rotas normais +
  "Neutraliza" por último; virtuais e EV* (`EVENTUAIS_ROTAS` ou sufixo `-EV`) sem linha, com `.fchNota` "Inclui ...";
  supervisão = as rotas dela no mês (total = soma); rota = só ela. Neutraliza/virtuais pelas listas do payload de HOJE
  (premissa). Total − (Σ linhas + notas) = só o arredondamento do arquivo (≤ 0,4 cx em 09/12/2026). Selo:
  `CONFIG.FLASH_FECHAMENTO_OFICIAL` {"AAAAMM": "AAAA-MM-DD"} (a Karen preenche; começa VAZIO) = `.fchFechado` "Fechado
  oficialmente em dd/mm", senão `.fchPrevia` "Prévia · ..."; o mês nunca é congelado. Abas `role=tab` (`#fchAba-<AAAAMM>`,
  ← → Home End), `#fchPainel` (`data-anomes`, `data-nivel`), linhas `tr[data-u][data-meta][data-real]` (`.fchTot`,
  `.fchNeu`), evolução `#fchEvo .fchEvoC .fchEvoM[data-pct]` (M-3, M-2, M-1). Excel: uma aba por mês "Fechamento
  <Mês>-<aa>" (Mês · Gerência · Supervisão · Rota · Categoria · Meta · Real · Dif · %), selo/consultado/notas nas regras
  da aba Metadados; `BackOffice_Fechamentos_<GC>_AAAAMMDD.xlsx`. CSS: bloco no fim do `app.css` entre `/* Fechamentos dos
  meses anteriores` e `/* fim dos Fechamentos dos meses anteriores */`, só `.fch*`. Testes: Parte BF do front.test.js
  (o `before()` grava um `fechamentos.json` SINTÉTICO, `FECH_INV.sintetico`, ao lado de todo payload de teste: sem ele o
  Back Office pediria um arquivo inexistente; antes x depois contra `a7a4569`, `REF_PRE_FECH`), a Parte AT com a seção
  nova no menu e o bloco "Fechamentos dos meses anteriores com dado real" do `conferencia_real.test.js`
  (`FECHAMENTOS_REAL`).
- **Online na janela de recarga** (`online.manter_publicado`): dia útil, 07:00-18:45, consulta sem nenhum cliente online
  e `online.json` publicado do mesmo dia com dados -> o publicado fica (não grava o vazio), aviso no log, e o payload da
  rodada calcula os revertidos com o online publicado (`online.do_publicado`). Fora disso, grava como sempre.
- **Online de outro dia = sem online** (decisão da Karen, 03/12/2026; README, "Online de outro dia"; só front): o
  `online.json` baixado fica em `ONLINE_BRUTO` (só a tag o lê) e `aplicaOnline()` põe em `ONLINE` o arquivo se
  `onlineValido` (dia de trabalho do `updatedAt`, lido da STRING com a virada de `SESSAO_VIRADA_HORA` por
  `diaTrabalhoDe`, = `diaTrabalho()` de hoje; sem `updatedAt` não vale) e `null` senão: o painel segue o caminho de
  sempre sem `online.json`, sem caminho novo. Recalculado em `puxaOnline`, no `visibilitychange` e no tique de 1 min da
  tag (`confereOnline`, `render()` só se mudou): expira na virada das 05:00 e volta com o arquivo de hoje sem recarregar.
  Tag (`statusAtualizado().velho`): "Online de dd/mm hh:mm · sem atualização hoje" (curta "Online dd/mm hh:mm"), também
  no rodapé, no Resumo, no menu do Back Office para staff (`.bosMVelho`) e nos metadados dos Excel (`onlineAtualizadoEm`).
  Fechamento com online de outro dia: quadro Online "—" e o aviso. **Nos testes** o `abre()` serve o `online.json` com a
  DATA do `updatedAt` trocada pelo dia de trabalho do relógio da página (`hojeNoOnline`, a hora fica), para os testes
  antigos (online sintético de 13/10) continuarem com o online valendo; `{onlineCru: true}` serve o arquivo como está.
  Testes: Parte BA.
- **Desempenho GDM e tag de geladeira** (busca de cliente): payload `COMODATO_CLIENTE {rota:{pv:[meta, faturado GDM,
  situação, nº geladeiras]}}` + online `gdmCliente`. Meta = `META_EQPTO` das geladeiras Total Ko; faturado = Vol Real
  (mesmo NF_STATUS) SÓ em Refrigerantes (`M.AGRUPADORES_GDM`; pedido do Fernandes, 22/12/2026, antes somava também Água
  Mineral, Sucos, Ades e Powerade) = o Real de `VOL REFRIGERANTES` do cliente no `VOLUME_CLIENTE`; situação = pior `GIRO_STATUS_MES_ATUAL` (`M.SITUACAO_GIRO`, 'Baixo Giro'/'< 30 Dias' A CONFIRMAR).
  Cores: Zero vermelho, Baixo sempre amarelo, Ok verde, < 30 dias e rede pela venda. Fechamento: sem tag nem quadrinho.
- **Validação por gerência**: gerência sem rotas, metas ou Real = aviso; quedas (rotas, clientes, volume real) só contra
  a mesma gerência publicada (gerência nova não é comparada).
- **Entrada com perfis, por seleção** (controle de acesso INTERNO, não é segurança: os dados estão em
  `frontend/data/*.json`; aviso no README e em `config.js`; nada de usuário; senha na Diretoria e no Back Office, que
  tem perfil e página próprios — ver "Back Office" abaixo): DIRETORIA abre a
  mesma caixa (`pintaSenha`: campo `#entSenha` type=password, "Entrar", "← Voltar" fecha, `#entSenhaMsg` role=alert;
  `confereSenha`) e entra em "Todas as gerências" com uma das DUAS senhas; GERÊNCIA, SUPERVISÃO e ROTA abrem a caixa de seleção (`#entCaixa`: `abreCaixa` /
  `pintaCaixa`, diálogo com foco, Tab preso, setas, ESC, × e clique fora). 1ª etapa (`opcoesGc`): as 16 na ordem de
  `GC_NOMES`/`GC_ATIVAS` com os grupos de `CONFIG.GC_GRUPOS` (PA+DI, GU+PO, IT+MO, UR+RI, os pares que o Datasphere
  junta) numa opção só, na posição do 1º membro; sem dados = desabilitada (grupo: se nenhuma das duas tiver).
  **Gerências liberadas**: desde **15/12/2026 TODAS** (pedido da Karen; `CONFIG.GC_LIBERADAS: null`); de 27/10 a
  15/12/2026 era G1 G2 G3 AP IT MO. A lista continua funcionando se for preciso travar alguma (`gcLiberada`: grupo só
  com as duas na lista; null = todas); fora dela, desabilitada com "· em breve" (antes do "· sem dados") e
  `validaAcesso` recusa (acesso guardado volta para a entrada). Sem dados continua "· sem dados". A Diretoria (`fgc`)
  vê todas. Os testes servem o config.js com todas liberadas (`trocaLiberadas` em senha_teste.js; `abre(nome,
  {liberadas})`: 'config' = o config.js como está, null). Parte AD: o 1º teste prova o config.js (null, as 16
  habilitadas, nenhuma "em breve"); os outros provam a regra da lista com a lista antiga EXPLÍCITA (`LIBERADAS`). 2ª etapa
  (Supervisão e Rota): `svsDaEntrada`/`rotasDaEntrada` da gerência (no grupo, das duas, por gerência), só o que
  aparece no painel (`svNoPainel`: sem SV.G3.3 nem "Neutraliza"; `rotaNoPainel`: Neutraliza sim, virtual e '-EV' não).
  Grupo = "gerência" com a chave 'IT+MO': `membrosGc`/`ehGrupo`/`temDados`, e `rotasDe`, `svsDe`, `svsVisiveis`,
  `rotasNeutraliza`, `ctxGerencia`, `ctxNeutraliza`, `notaVirtuais`, `rotuloGc` aceitam a chave (rotas das duas; uma
  linha "Neutraliza"). Na Gerência de um grupo, `sel.gc` = chave (Total) ou uma das duas; `fgc` só com "Total (GC.IT +
  GC.MO)" e as duas (`grupoDoFiltro`); Resumo do Total = total + as duas lado a lado (`colunas()` em resumo.js).
  `validaAcesso` (caixa, reabertura e payload novo): Gerência = uma opção da caixa liberada e com dados (`opcaoValida`; a
  MO sozinha não vale); Supervisão/Rota = gerência (ou grupo) liberada, com dados e sv/rota no painel de uma delas, devolvendo a
  gerência da sv/rota. Os perfis Gerência, Supervisão e Rota usam o modo 'gc' com parte do filtro travada (`ACESSO`;
  `montaFiltros` esconde os selects; Rota sem Resumo). Acesso em `localStorage 'drotas_sessao'` {perfil, gc, sv, rota,
  dia} (no grupo, gc = 'IT+MO'; Supervisão/Rota guardam a gerência delas): `entradaOuAcesso()` ao carregar (atrás da
  tela `#carga`, para não piscar a entrada; grupo reabre no Total) e ao fechar um Resumo aberto por link; `dia` = dia
  de trabalho em America/Sao_Paulo com virada às `CONFIG.SESSAO_VIRADA_HORA` (5h), conferido também em `puxaOnline` e
  no `visibilitychange` (`confereDia`); payload novo revalida (`confereAcesso`; no grupo, a escolha do seletor fica
  enquanto tiver dados). A casa apaga o acesso. Link `?resumo=` (também `gc=IT%2BMO`) não lê nem grava o acesso.
  Sol/lua só no fundo da entrada (`'drotas_entrada'`, à parte).
  Dentro da aba Executiva, Gerência e Supervisão têm o botão de escopo do nível acima (BAND / GC; Etapa 6 do pacote v3, ver
  "Escopo do nível acima" abaixo): nunca muda a entrada, o `sel`, a sessão guardada nem a validação.
  **Senha da Diretoria (22/10/2026; README, "Senha da Diretoria")**: AS SENHAS NUNCA FICAM EM TEXTO NO REPOSITÓRIO
  (código, testes, documentos, commits, PR). `CONFIG.DIRETORIA_SENHAS_HASH` = só os 2 hashes: SHA-256 hex minúsculo de
  "drotas:" + senha com trim e `toUpperCase()`, UTF-8 (`normalizaSenha`/`hashSenha`, `crypto.subtle` + `TextEncoder`).
  Errada/vazia/só espaços: "Senha incorreta", campo limpo, foco nele. Sem `crypto.subtle` (`temCripto`): "Abra o painel
  pelo endereço seguro (https)", não entra. Sessão com `v: SESSAO_VERSAO` (2; `gravaSessao`); `entradaOuAcesso`
  descarta Diretoria sem `v: 2` com "Digite a senha para entrar na Diretoria" (`MSG_ENTRADA.senha`); Gerência,
  Supervisão e Rota antigas valem. Recarregar no mesmo dia não pede a senha; casa e virada das 05:00 pedem. Testes:
  senhas FICTÍCIAS em `frontend/tests/senha_teste.js` (`trocaHash` troca os hashes no config.js servido, em `abre()` dos
  dois arquivos de teste; `digitaSenha` no `entra()`; front antigo sem senha passa direto); Parte AB.
  **Nenhum literal de senha em teste** (PN-45, 12/11/2026; R-QLD-21): todo teste que precisa de senha usa `SENHAS_TESTE`,
  `TEXTOS_HASH` (amostras da normalização do hash) e `SENHAS_ERRADAS` (as inválidas de propósito, DERIVADAS das de teste,
  nunca palavras inventadas) do `senha_teste.js`. Quem prova isso é o **teste-guarda** da **Parte AO**
  (`frontend/tests/guarda_senha.js`, sem navegador, ~2 s): varre `frontend/js/` e `frontend/tests/`, aplica a conta do
  painel a cada literal de string e a cada sequência de até 4 palavras (`N_GRAMAS`) e falha dizendo só ARQUIVO:LINHA —
  **nunca o texto encontrado** (os hashes já são públicos no config.js; a palavra não pode ser escrita em lugar nenhum,
  nem em log, comentário, commit ou PR). Em 12/11/2026 ele achou uma palavra numa expressão regular de um teste antigo da
  entrada; ela saiu e a Parte I passou a conferir a tela por `senhasNoTexto` (nenhuma palavra da entrada é uma senha).
  **Nome na Diretoria (29/10/2026)**: `CONFIG.DIRETORIA_NOMES` = mapa hash → nome (os mesmos hashes; nunca a senha).
  `confereSenha` acha o nome pelo hash já calculado → `entraCom({perfil:'dir', quem})`; `validaAcesso` devolve `quem` só se
  for um nome do mapa (`nomeDiretoria`); `gravaSessao` guarda `quem` (só o nome). `#sub`: "Diretoria · nome" (a gerência do
  seletor em `.subDgc`); `#sub.comQuem`: no celular o escopo aparece ("Diretoria · nome", sem `.subDgc`); sem nome, como
  antes. Testes: `trocaNomes`/`NOMES_TESTE` (nomes fictícios; `abre(nome, {nomes})`, padrão {} = nenhum nome); Parte AE.
  **Logos da entrada (Etapa 7, 21/10/2026; no lugar da linha `.entMarca`)**: `.entLogos` acima do `#entTit` = logo
  Coca-Cola Bandeirantes (`.entCoca`, 46 px; 40 px em <= 380 px; `alt="Coca-Cola Bandeirantes"`) | `.entSep` (1,5 x 46 px,
  `--vermelho`, `aria-hidden`) | `img.entLogo` = a logo do painel, meio a meio: elmo do Comercial + garrafa do IM (23/12/2026,
  decisão do Fernandes; 58/50 px, `alt=""`, `logo-fundo-*.png` 336x437). O símbolo sem as letras (`simbolo-fundo-*.png`, 184x400)
  fica na `.marcaLogo` do painel lateral, na `.bosMarca` do Back Office, na `.rs-marca` do Resumo e nos ícones (branco no azul do
  IM); `icon-maskable-512.png` é o do Android; `elmo-*.png` e `helm.png` ficam SÓ para os
  "antes x depois", que servem o index.html antigo). Cada imagem tem as duas versões no HTML com `data-tema="preta"|"branca"`
  (o valor de `temaEntrada()`) e o CSS esconde a do outro fundo: o sol/lua troca as imagens sem JavaScript novo (nunca
  trocar `src` nem usar `filter` nas logos). PNG em `frontend/assets/` (`entIm` e o 2º `.entSep` saíram em 23/12/2026: o IM já está na logo).
  O painel lateral tem só o símbolo (sem "Comercial Bandeirantes"), dentro do `#ladoMenu` (a logo É o botão que recolhe, 34 px com
  margem -4 px: a altura do painel não muda), e a logo do IM (`im-fundo-*.png`) fica ao lado de
  `CONFIG.CREDITOS` em todos os rodapés (`creditosHtml('escuro'|'claro'|'entrada')`, app.js). Aba inicial (Etapa 5): Executiva para Diretoria, Gerência e Supervisão;
  desde 08/12/2026 também para a Rota (a aba "Rota"; até então o Volume, R-UI-16) (`aplicaAcesso` → `marcaAba(EXEC)`, a
  cada entrada e ao reabrir o acesso guardado; payload novo não muda a aba). Testes: Parte Y e Parte AQ (a).
- **Back Office (Frente 1, 12/11/2026; `frontend/js/backoffice.js`, global `BO`; README, "Back Office")**: perfil NOVO na
  entrada (5º botão), com senha e página próprias, no lugar do painel. **Nenhum número novo**: cada célula sai de
  `metricas(k, rotas)` + `realOnline` (as mesmas da cascata) e tem o MESMO texto da linha da cascata; não há conta de
  Meta, Real, Online, %, Dif ou meta do dia escrita no arquivo.
  **Senha**: `CONFIG.BACKOFFICE_SENHA_HASH` (lista de um hash, a mesma conta do `hashSenha`; a senha NUNCA no
  repositório). `PERFIL_SENHA` em app.js = {dir: 'DIRETORIA_SENHAS_HASH', bo: 'BACKOFFICE_SENHA_HASH'} generaliza
  `confereSenha`/`pintaCaixa`/`fechaCaixa` sem mudar nada da Diretoria (que continua entrando direto depois da senha,
  com os mesmos hashes e nomes). **Desde 02/12/2026 (pedido da Karen) o Back Office pede SÓ a senha**: sem 2ª etapa
  (o `CAIXA.senhaOk` nunca fica true), `confereSenha` entra direto com `gcInicialBo()` = a gerência do acesso guardado
  que acabou de ser descartado (`_gcBoGuardada`: versão antiga ou virada do dia; a casa a esquece em `saiDoAcesso('')`)
  ou `primeiraGc()`; a gerência é escolhida SÓ no filtro do menu lateral (bloco "Back Office para staff"). As 16
  gerências continuam **todas habilitadas** (`gcBackOffice`; `GC_LIBERADAS` não vale). Acesso guardado com `v: SESSAO_VERSAO` como a
  Diretoria (`MSG_ENTRADA.senhaBo` quando o guardado é antigo); a casa volta para a entrada.
  **Gancho no painel**: `aplicaAcesso` desvia para `BO.entra(a)` e `render()` começa com `if(ACESSO.perfil==='bo')
  return BO.render()`; `mostraEntrada` chama `BO.sai()`. `body.boAtivo` esconde `.lado` e `.wrap` (as duas únicas regras
  do CSS novo que citam classes de fora; tudo o mais tem prefixo `.bo`). O `#bo` fica FORA da `<main>` e DEPOIS dela: o
  seletor `.aviso:not([hidden])+.lado` exige que o `#aviso` continue grudado no `<aside>`.
  **Regra da Karen (12/11/2026)**: MATRIZ = G1 + G2 + G3 (`CONFIG.BACKOFFICE_MATRIZ`); qualquer visão agrupada (a
  MATRIZ e os pares de `GC_GRUPOS`) mostra as gerências **LADO A LADO, uma linha por gerência, SEM linha de total e SEM
  soma** em lugar nenhum — tela e Excel (R-ESC-10). No Back Office esses pares NÃO têm "Total" (no painel continuam com
  o de sempre). Não há linha BAND: a soma das 16 só existe nos testes, para reconciliar com o card da Diretoria.
  **Tabelas**: uma por categoria (os 5 macros de Volume; ICS GC sem a Venda Zero e sem Imperdoáveis sem fonte, a regra
  do `cardsDaAba`; Novos Negócios; Todos a Bordo com `incentivoAtivo()`), na ordem e com os rótulos do painel
  (`rotuloInd`). A seção leva `data-g` (o grupo) + `data-k`: CERVEJAS está no ICS GC e no Todos a Bordo e ARTD KO no ICS
  GC e em Novos Negócios, com contas diferentes. Linhas = `gruposDo` do nível (Gerência = a linha da gerência;
  Supervisão = `gruposDo(ctxGerencia(gc))`, com a "Neutraliza" no fim; Rota = `gruposDo({nivel:'rota', rotas:rotasDe(gc,'')})`),
  então Neutraliza, virtuais, EV* e SV.G3.3 entram exatamente como no painel. Todos a Bordo: `rotasInc` do escopo da
  GERÊNCIA e cada linha filtrada por ele (a regra do `pintaCascata`), com "· n com meta"; escopo em que o item está
  indisponível em todas as rotas = uma linha com `msgSemMetaInc(k)` (desde a PN-68 o escopo só de meta 0 mostra as
  linhas com os números). Cada linha publica `data-gc/meta/real/ro/dir/dif` exatos, como a cascata.
  **Excel**: ExcelJS 4.4.0 por `RS.carregaScript(CONFIG.CDN.exceljs, 'ExcelJS')` (entrada nova no `CDN`, `integrity`
  SHA-512 conferido contra o SRI do cdnjs). `BackOffice_<ESCOPO>_AAAAMMDD.xlsx` com o escopo sanitizado como no Painel
  de Ritmo e a data do PAYLOAD (`RT.diaArq()`, exposto). Abas "Back Office" (uma linha por categoria x unidade, colunas
  Painel · Categoria · [Gerência] · unidade · Meta · Real · Real + Online · % · Dif) e "Metadados". Números como NÚMERO,
  já arredondados como a tela mostra (% inteiro); "—" = célula VAZIA; linha sem dado = o texto dela na coluna Meta;
  nenhuma fórmula e nenhuma célula consolidada. Download direto (`baixa`), nada sai do navegador.
  **Painel de ritmo**: `RT.exporta(escopo, alvo)` ganhou os dois parâmetros (escopo pronto e o botão que chamou,
  `{el, rotulo, aviso}`); sem eles tudo segue no `#btnRitmo` como antes (`liga()` passou a usar `() => exporta()`: antes
  o MouseEvent ia como 1º argumento). MATRIZ = `{tipo:'gc', gcs:['G1','G2','G3'], nome:'MATRIZ'}`, que o `montaRitmo`
  já resolve como as páginas de G1, depois G2, depois G3 — **`montaRitmo` e o layout das páginas não mudaram**.
  Testes: Parte AP do front.test.js (incluindo o antes x depois contra `8620727`), `backoffice_invariantes.js`
  (recontagem INDEPENDENTE, sem nenhuma função do front) e o bloco "Back Office com dado real" do
  `conferencia_real.test.js`. `senha_teste.js` ganhou `SENHA_BO`/`HASH_BO`/`trocaHashBo` (senha fictícia) e o
  teste-guarda da Parte AO passou a ler os DOIS campos de hash do config.js (`CHAVES_HASH`).
  Fora desta etapa: Venda Zero, Del Valle Frut, fechamento de M-1 a M-3 e Caderno em PDF (Frentes 2 e 3).
- **Back Office para staff (02/12/2026; `frontend/js/backoffice_staff.js`, global `BOS`; README, "Back Office para
  staff")**: menu lateral escuro no lugar da barra de abas, faixa de filtros, Resumo com prioridades e telas por item.
  **Só front, nenhum número novo**: tudo sai de `agrega`, `ritmoGrupo`, `itensEm100`, `rotasInc`, `agendaDe`,
  `dimDados`, `evoDe`, `NUCLEO.mesAnterior`, `noDia`, `doRoster`, `listaClientes`, `onlineIds`, `gruposRede`,
  `kaDoCliente`, `pintaMedidores` (app.js) — o arquivo só escolhe unidades, ordem, cor e texto. Como essas funções leem
  o `sel`, cada desenho roda em `comSel()` (o `sel` vira o escopo da faixa e VOLTA no `finally`); os medidores são o
  `pintaMedidores` da Executiva desenhado no `#exGauges` (os nós de lá saem num fragmento e voltam intactos) e copiado.
  Nada do `app.js` mudou para as telas; o `app.js` mudou só na entrada (abaixo).
  **Integração mínima no `backoffice.js`** (`temStaff()`): `pintaAbas` chama `BOS.menu(ST.aba, trocaAba, ctx)` no
  lugar da barra; `trocaAba` aceita as telas do BOS (`BOS.ehTela`); `render` sai cedo nelas; `entra` abre em
  `BOS.TELA_INICIAL` ('resumo') e chama `BOS.entra`; `sai` chama `BOS.sai`. O item "Caderno de Vendas" do menu tem o
  id da barra de antes (`#boAba-caderno`; o `#cad` continua `aria-labelledby="boAba-caderno"`), com `aria-current="page"`
  no aberto. **Menu (22/12/2026, pedido do Fernandes)**: seções, ordem e nomes curtos na constante `MENU` (Geral, Matinais,
  Volume, Coberturas, Consultas), sem nome repetido (a Parte AT (1) confere); o `TELAS` segue com o título (`rot`) e a ordem das abas do
  "Exportar tudo", sem `sec`. Caixa do dia: "Hoje dd/mm · dia útil D de T" (`cadDataHoje(P)`, nunca o relógio; fora do
  fechamento). A **Tabela por categoria saiu do menu** (`fora:true` no `TELAS`, fora do `telasDoMenu`); o código dela no
  `backoffice.js` não mudou e os testes da R-BO-03 a abrem por `BOS.vai('tabela')` (`abreTabelaBo`/`vaiTabelaBo`); os
  antes x depois do menu comparam telas, números, ritmo, gerências e botões (`menuBoHtml`), não os nomes. Nas telas novas o `.boTopo` e o `#boRod`
  ganham `.bosOff`; a Tabela e o Caderno ficam com o cabeçalho de sempre.
  **Painel de ritmo nas Matinais (14/12/2026)**: tela `ritmo` (`pdf:true` no `TELAS`, fora do `telasExp`/"Exportar
  tudo"; seção Matinais do `MENU`). `telaRitmo` desenha as páginas do `montaRitmo(P, escopoRitmo())`
  com o `RT.desenhaPagina` em `#bosRtPrev .bosRtFolha[data-gc][data-nivel][data-sv]`, encolhidas por `escalaRitmo`
  (`transform: scale` só na vista, `ResizeObserver`); fechamento = `#bosRtAviso`. O `#bosRitmo` ("Exportar PDF") só
  existe na faixa dessa tela, no lugar do `#bosXlsx`; nas outras (e nas Análises) a faixa só tem o Excel. O CTX do
  `backoffice.js` passou a levar `gcs` (`gcsDoEscopo()`) e `nome` (`nomeEscopo()`): com grupo (`agrupada()`), o
  `escopoRitmo` = `{tipo:'gc', gcs, nome}` (MATRIZ = G1, G2, G3; pares) e Supervisão/Rota da faixa ficam desabilitadas.
  O `#boRitmo` da Tabela não mudou. Testes: Parte AT (7), (7b) e (7c); os antes x depois tiram o botão da faixa antiga
  (`tiraRitmoFaixa`; `LE_TELA_ANA`) e o `menuBoHtml` tira o item `ritmo` e o `title` do `#bosGcMenu`.
  **Gerência = UM filtro, o do menu (`#bosGcMenu`; pedido da Karen de 02/12/2026)**, que vale para todas as páginas e
  fica no acesso guardado (`trocaEscopo` em backoffice.js: `ST.escopo`, `ACESSO.gc`, `gravaSessao`). Opções =
  `opcoesEscopo()` (as do `#boGc` de sempre: as 16 + MATRIZ e os pares). **As agrupadas valem só na Tabela** (R-BO-03)
  **e no Painel de ritmo** (14/12/2026);
  nas outras páginas um grupo vale como a 1ª gerência dele (`gcPrincipal`; decisão da Karen). O `#boGc` e o `#cadGc`
  ficam no HTML, escondidos por `.bosPag .boCampo:has(> #boGc|#cadGc)`; o Caderno segue o filtro pelo próprio `#cadGc`
  (o `BO.render` põe o valor e dispara o `change`), sem tocar no `caderno.js`.
  **Telas** (`TELAS`, na ordem do menu): resumo · base · semcompra · tendencia · dim · evolucao · ics · nn · tab · vz ·
  estrutura · tabela · caderno. **Resumo**: prioridades (1 Venda Zero, 2 sem compra, 3 ICS GC, 4 atenção, 5 estrutura;
  ordem fixa, a que não tem nada some e a numeração segue), cartões CLIENTES/RESULTADO (Coberturas = KPI ICS GC + KPI
  NN, ARTD KO nos dois, como o painel), os 5 medidores, ICS faltam (cor pelo ritmo: verde `onPace`, âmbar até
  `AMBAR_PP` = 10 p.p. abaixo do `PACE_ONTEM_PCT`, vermelho com ▼), NN e Todos a Bordo (`rotasInc`), mapa de calor
  (`FAIXAS_MAPA`; Neutraliza em cinza e por último) e Por supervisão. Unidades: na gerência, `svsVisiveis` em ordem
  natural (a SV.G3.3 entra nas tabelas) + a linha Neutraliza por último; rankings sem Neutraliza nem ocultas. "Em
  construção" só na tendência por cliente/canal/KA, na marca e no ano anterior. Fechamento: "Realizado x Meta", VZ
  indisponível, "Fechamento <mês>". Constantes no topo do arquivo (nunca no config.js).
  **Excel**: a tela (`#bosXlsx`) ou o completo (`#bosTudo`, uma aba por tela + Metadados, nomes únicos), ExcelJS pelo
  `CONFIG.CDN`, números arredondados como a tela, "—" = vazio, sem fórmula; `BackOffice_<Tela|Completo>_<GC>_AAAAMMDD.xlsx`
  com `RT.diaArq()`. **Painel de ritmo** (só na tela dele desde 14/12/2026): `RT.exporta(escopo)` (gerência; supervisão;
  Neutraliza = gerência; rota = a supervisão dela; grupo do menu = as gerências dele).
  **Menu sem rolagem, hora com cor e "D-1" (17/12/2026)**: no PC o menu cabe sem rolar de 1080 até ~600 px de altura
  (quatro faixas `@media (min-width:1000px) and (max-height:...)`, só `.bosM*`); a hora do online no `#bosMAte` vai em
  `span.bosMHora` com `.bosMHoraV`/`.bosMHoraR` pela cor do `statusAtualizado` (o `atualizarStatusTag` do app.js a troca a
  cada minuto); "Dados até dd/mm" virou "D-1: dd/mm" no menu e na `etiqueta()` (fora do fechamento). Antes x depois
  contra fronts antigos: `desfazD1` (front.test.js; no `menuBoHtml` e nos `#bosCorpo` das Partes AW, BF, DA e DB).
  **Rodapé travado (23/12/2026)**: no PC o `.bosMRod` fica no fim da tela (menu em coluna flex; a sobra vai para o
  `margin-bottom:auto` da última `.bosMSec`; `sticky` se o menu rolar). "Atualizar" e "Entrada" com a setinha e a casinha do
  painel lateral (`icoBtn` copia o SVG do index.html); recolhido, só os dois ícones. Parte AT (12).
  CSS: bloco no fim do `app.css` entre `/* Back Office para staff */` e `/* fim do Back Office para staff */`, só `.bos*`
  (o `.bosGauges` redefine as variáveis dos medidores, que vivem no escopo `.lado, .wrap`). `index.html`: só a linha do
  `<script src="js/backoffice_staff.js" defer>`, antes do `backoffice.js`.
  **Testes**: Parte AT (`backoffice_staff_invariantes.js`: recontagem INDEPENDENTE, `esperado`/`compara`/`LE_RESUMO`;
  antes x depois contra `0e09f32`, `REF_PRE_BOS`). Os testes do Back Office entram pela senha e vão para a Tabela pelo
  menu (`vaiTabelaBo`; `entrar.tela: null` fica no Resumo); a gerência por `gcDoBo`/`escopoBo` (o menu; front antigo,
  a caixa ou o `#boGc`) e o `escolhe(page, 'cadGc', g)` usa o menu quando existe. Com dado real: bloco "Back Office para
  staff com dado real" do `conferencia_real.test.js` ((a) G2 AT GU RI PO; (b) antes x depois; (c) larguras).
- **Prioridades de hoje em CAIXAS, no Back Office e na aba Executiva (07/12/2026; `frontend/js/prioridades.js`, global
  `PRIO`; README, "Prioridades de hoje em caixas"; R-BO-13, R-EXE)**: só front, nenhum número novo. A regra das 5
  prioridades saiu do `backoffice_staff.js` para `PRIO.monta(P, {nivel:'dir'|'gc'|'sv'|'rota', gcs, sv, rota})`, PURA
  (payload + escopo; sem DOM, ONLINE, campos de hoje nem `Date`; soma pelo `NUCLEO.agrega`), e é a MESMA nos dois
  lugares. Nos níveis gc/sv/rota o texto é byte a byte o de antes (`BOS.prioridades()` igual à main nas 16 gerências e
  numa sv de cada, com dado real). `nivel:'dir'` (novo, só na Executiva da Diretoria) = ranking entre gerências ("GC.X
  (n)"), sem a Neutraliza à parte. `PRIO.caixas(ps, botao, vazio, clsVazio)` desenha `.prCont > ol.prCaixas >
  li.prCx[data-prio][data-n][data-cat]` com `.prEtq` (`.prN` + etiqueta `PRIO.CAT`: VENDA ZERO, CLIENTES, COBERTURAS,
  ATENÇÃO, ESTRUTURA), `b.prTit`, `.prSub` e o link. CSS: bloco próprio no fim do `app.css` entre
  `/* Prioridades de hoje em caixas` e `/* fim das Prioridades de hoje em caixas */` (container query no `.prCont`:
  1 / 2 a partir de 440 px / 4 a partir de 760 px; as regras `.bosPrio*` saíram). BO: `prioridades()` chama o PRIO; a
  barra da agenda e a aba "Prioridades" do Excel não mudaram; `TOP_PRIORIDADE` = `PRIO.TOP`. Executiva (`app.js`):
  `pintaPrioExec(ctx)` logo depois do `pintaKpisExec`, `section.bloco.exPrio#exPrio` inserida antes do `.exFocos` e
  REMOVIDA no escopo de rota (PREMISSA: rota sem bloco) — fora dele o resto do `#exec` fica byte a byte; escopo pelo
  `ctxInicial()` (segue o escopo do nível acima); links `button.prIr[data-prio-ir]` → `abrePrio(id)` (VZ e ICS =
  `abreIndicador`; sem compra = `abreSemCompra`, "Todos" em dia não útil; atenção = cascata do indicador empilhada na
  unidade; estrutura sem link). Guardas `typeof PRIO` (index.html antigo dos antes x depois). Testes: Parte AW do
  front.test.js (variantes `prio`/`priosab`/`priofech`, `montaPrio`), `frontend/tests/prioridades_invariantes.js`
  (recontagem independente, `esperado`/`compara`/`LE_CAIXAS`) e o bloco "Prioridades de hoje com dado real" do
  `conferencia_real.test.js`. **Todo antes x depois que compara o `#exec` usa `execHtml(page)`** (o `#exec` sem o
  `#exPrio`), em front.test.js e conferencia_real.test.js; `rotulos_invariantes.js` e o `semEvo` também o tiram.
  Na Parte AK (estilos computados contra o CSS do `b83a341`), o CSS de antes recebe, além do `QUADRO_MED_CSS`, o trecho do
  app.css entre `/* Prioridades de hoje em caixas` e `/* fim das Prioridades de hoje em caixas */` (`PRIO_CSS`; não tirar
  esses dois comentários): sem ele a caixa sai sem estilo e muda a altura do `#exec` e da `.wrap`.
  **A caixa ESTRUTURA só no Back Office (KO, 10/12/2026)**: o `pintaPrioExec` filtra `id !== 'estrutura'` e renumera
  (1..n) — a regra (`PRIO.monta`) é a mesma e a ESTRUTURA é sempre a última, então as outras não mudam de número. Em
  TODOS os perfis e escopos da Executiva; o Resumo do Back Office continua com ela. Nos testes,
  `PRIO_INV.compara(P, e, cx, {semEstrutura: true})` para o `#exPrio` (Parte AW, conferência real e Parte DA).
- **Análises da Diretoria (KO, 10/12/2026; README, "Análises da Diretoria"; só front)**: aba `.tab[data-g="ANALISES"]`
  (`index.html`, `hidden`, 2ª da barra, logo depois da EXEC, desde 23/12/2026; antes, depois da Prêmia Band; `temAnalises()` = perfil `dir` + `sel.modo==='dir'` + `BOS.analise`;
  fora disso `hidden`, e `aba===ANALISES` volta para a Executiva). `render()`: com `aba===ANALISES`, depois do `#sub` e do
  `#ritmo`, `pintaAnalises()` + `pintaRodape()` e sai (`#abaTopo`, `#exec`, `#lista` e `.rsBox` escondidos); fora dela
  `saiAnalises()` remove o `#ana` e devolve o `#abaTopo` (o `mostraEntrada` também chama, porque a faixa e o corpo usam os
  ids do Back Office: `#bosFaixa`, `#bosCorpo`, `#bosXlsx`...). `#ana.ana` (montada depois do `#lista`): `.anaBarra#anaBarra`
  com `h2#anaTit`, `.anaTelas` (`button.anaB[data-ana][aria-pressed]`: semcompra · fechamentos · estrutura) e
  `label#anaGcBox > select#anaGc` (só com "Todas as gerências": `todasGcs()`, sem dados = desabilitada, padrão
  `primeiraGc()`); com `sel.dgc`, a gerência dele. Estado `ANA` {tela, gc} (fica enquanto a página está aberta). Quem
  desenha é o `BOS.analise({raiz, topo, tela, gc, redesenha})` do `backoffice_staff.js`: anfitrião `HOST` 'bo' | 'dir',
  estado próprio `DIR` {S, aba} trocado pelo do Back Office só durante a chamada (`emDir`; `naHost` nos eventos da faixa e
  do corpo e depois de cada `await` do `exporta`); `ativo()` pede o perfil do anfitrião; o `render` só pinta o menu no
  'bo'; o fechamentos.json chega e quem redesenha é o `redesenha` do app.js. `TELAS_DIR` = as três; `vai()` no 'dir' só
  entre elas. `BOS.analiseSai()` (página saiu) e `BOS.analiseZera()` (no `aplicaAcesso`: filtros das telas no padrão).
  Para os testes: `BOS.estadoDir()`, `BOS.montaDir(k)`, `BOS.abasDir()`. Nenhuma das três telas sabe a BAND. A faixa no
  'dir' só muda o `title` do chip da gerência. CSS: bloco no fim do `app.css` entre `/* Análises da Diretoria` e `/* fim
  das Análises da Diretoria */`, só `.ana*`. Testes: Parte DA do front.test.js (antes x depois contra `b10bc9e`,
  `REF_PRE_ANA`) e o bloco "Análises da Diretoria e a ESTRUTURA só no Back Office, com dado real" do
  `conferencia_real.test.js` (G2, AT, IT; Excel baixado; painel lateral nas 4 resoluções).
  **Venda Zero em painel (KO, 15/12/2026; README, "Análises..."):** `TELAS_DIR` ganhou 'vz' (`TELAS_ANA`: 4º botão).
  O `telaVz` com `HOST==='dir'` devolve o `painelVz(e, vz, rs)` (cartões `#vzdKs .vzdK`; caixas `#vzdGrade
  button.vzdT[data-vz-u][data-meta][data-real][data-gap]` = supervisões da gerência ou rotas da supervisão, sem
  Neutraliza, do maior gap para o menor; `[data-vz-u="tot"]` = o escopo todo) com as MESMAS abas do Excel; no
  Back Office (`HOST==='bo'`) a tabela de sempre, byte a byte. Clique = `abreVz(id, pai)`: a gaveta de sempre
  (`abre()`), `#vzdGRotas [data-vz-r]` (rotas, com mais de uma), `#vzdVolta` e a `listaVendaZero(rotas)` da
  cascata. Os dados da gaveta são guardados na montagem (`_vzG`, dentro do `comSel`): o clique roda fora dele.
  CSS entre `/* Venda Zero em painel nas Análises` e `/* fim da Venda Zero em painel */` (só `.vzd*`). Testes:
  Parte VZA do front.test.js (recontagem direta do payload em Diretoria, G2, AT e SV.G2.1; gaveta; Excel = BO). A Parte L lista também o
  botão ANALISES entre as `.tab`.
  **Também na Gerência e na Supervisão (KO, 11/12/2026; README, "Análises da Diretoria, da Gerência e da Supervisão")**:
  `temAnalises()` = Diretoria com `sel.modo==='dir'` ou perfil `gc`/`sv` com `sel.modo==='gc'` (Rota e Back Office sem o
  item). `escopoAnalises()` = {gc, sv, opcoes}: Diretoria como acima; Gerência = a do acesso sem seletor (grupo: a do
  filtro lateral se for uma das duas; no Total, `#anaGc` só com `membrosGc`, padrão a 1ª com dados — PREMISSA); Supervisão
  = a gerência dela e `sv` TRAVADA. `BOS.analise({..., sv})` guarda `DIR.trava`: o `#bosSv` da faixa só com ela, o
  `change` dele é ignorado, rota só entre as dela (`rotasNormais`); `PERFIS_DIR` = dir/gc/sv no `ativo()`; o `title` do
  `.bosFGc` diz de onde vem o escopo (texto da Diretoria igual); `estadoDir()` traz `trava`. O filtro lateral de
  supervisão da Gerência e o escopo do nível acima NÃO valem; sel, sessão e `validaAcesso` intactos. Painel lateral: em
  tela baixa (`max-height:820px`), `.lado:has(.tab[data-g="ANALISES"]:not([hidden])):not(:has(#sub.dir))` põe
  `--lado-tab-pad:6px 10px` (a IT+MO passava 10 px em 1280x720), no bloco das Análises do `app.css`. Testes: Parte DB do
  front.test.js (`REF_PRE_ANAGS` = `69c4e8a`; a Parte DA (1) espera o item em gc/sv) e o bloco "Análises na Gerência e na
  Supervisão, com dado real" do `conferencia_real.test.js`.
- **Resumo de vendas nas Análises (KO, 16/12/2026; mockup aprovado pelo Fernandes; README, "Resumo de vendas nas
  Análises"; só front; `frontend/js/resumo_vendas.js`, global `RV`)**: botão "Resumo de vendas" no item "Análises" da
  Diretoria, Gerência e Supervisão (`TELAS_ANA` 'resvendas'; `escopoRv()` no app.js = o filtro do painel; `pintaAnalises`
  tira a faixa/corpo do BOS e desenha no `#rvAna`) e a seção "Geral" do menu do Back Office (`TELAS` 'resvendas',
  `pdf:true` = fora do Excel; `render` desvia para `RV.monta(corpo, escopoRv())`; a faixa sem o Excel e com a Rota
  desligada). A `.rsBox` ("Gerar resumo de vendas" / "Painel de ritmo") sai das abas com `CONFIG.RESUMO_NA_EXECUTIVA:
  false`; os testes servem `true` (`trocaRsBox` em senha_teste.js, `abre(..., {rsbox})`; 'config' = o valor real).
  `RV.monta(raiz, {nivel:'dir'|'gc'|'sv', gc, sv})`: barra `.rvBarra` (`[data-rv-modo]` pessoa | rota | cons, `#rvRota`,
  `[data-rv-bl]` vol ics nn tab pb, `#rvPdf`, `#rvAviso`) e `.rvPalco > #rvFolha` (encolhida por transform, `data-escala`).
  Células = `metricas`/`metricasPb` (nenhuma conta nova); `td.rvMd[data-u][data-meta][data-real][data-md][data-onl]`, Online
  `.rvOnl.ok|no|nd` (a regra da caixa Online), "batida" com a meta do dia batida, "—" em dia não útil (volume) e no
  fechamento; tag `.rvTagOn` "Online até hh:mm" / `.rvTagOff` "Fechamento <mês>". Cartões da Rota/Consolidado (16/12/2026): Agenda de hoje (`CLIENTES_HOJE` com
  pedido no `QUALQUER` / agendados), Coberturas no ritmo (`ritmoGrupo` ICS + NN), Venda Zero hoje (clientes do
  `VENDAZERO_CLIENTES` com `hoje` revertidos / todos), Sem compra hoje (17/12/2026: `SEM_COMPRA_HOJE` com pedido no
  `QUALQUER` / todos; não é a Venda Zero) e Itens com a meta do dia; `#rvRota` com "Todas as rotas" (`*`): uma
  folha por rota (`.rvSlot`) e o PDF com uma página por rota (`rvCartoes`/`LE_CARTOES` nos testes). Testes: Parte RV do front.test.js
  (`resumo_vendas_invariantes.js`: `LE_RV`, recontagem direta dos JSONs) e o bloco "Resumo de vendas nas Análises com dado
  real" do `conferencia_real.test.js` (`abre(largura, tema, troca, {rsbox, altura})`). O item "Resumo de vendas" do menu sai
  da conta nos antes x depois do `menuBoHtml`.
- **Caderno de Vendas (tela), layout em CARTÕES (Frente 2; R-BO-07, decisões da Karen de 26 e 27/11/2026;
  `frontend/js/caderno.js`, global `CAD`; README, "Caderno de Vendas")**: aba dentro da página do Back Office, ao
  lado da tabela da R-BO-03, que **não é tocada**. Folhas A4 retrato (794x1123 px, `padding:20px 24px 12px`, dentro
  de `.cadRola{overflow-x:auto}`: a página nunca ganha rolagem lateral), nas visões Gerência aberta por supervisão e
  Supervisão aberta por rota. **Nenhum número do painel muda, e nenhum número do Caderno mudou com o layout novo**:
  a Parte AR compara célula a célula contra a main `a153450` (14.640 células no sintético, 15.044 na conferência com
  dado real) — a única diferença é a coluna **Plan. Dia, que SAIU**.
  **`montaCaderno(P, escopo)` é PURA** (R-RIT-01, como o `montaRitmo`): só payload e escopo, sem DOM, sem `ONLINE`/
  `puxaOnline`/`REVERTIDO_HOJE`/`OPORTUNIDADE_HOJE`/`SEM_COMPRA_HOJE`/`revertidoHoje`/`oportunidadeHoje`/`semDadoHoje`
  e **sem `Date`** (o exercício e a data da pré-venda vêm do payload). `escopo` = `{nivel:'gc', gc}` ou
  `{nivel:'sv', gc, sv}`. `CAD` expõe `{entra, sai, render, ativo, estado, escopoCaderno, monta, exporta, htmlPagina,
  paginas}`. `index.html`: `<script src="js/caderno.js" defer>` entre o `backoffice.js` e o `main.js`.
  **Seletores próprios** (decisão da Karen, 23/11/2026): o Caderno é sempre de UMA gerência, então o filtro
  "Agrupada" da R-BO-03 não vale e ele não lê o `ST.escopo` da tabela. `#cadGc` = as 16 SEPARADAS (`todasGcs`,
  `rotuloGc`, sem grupos e sem MATRIZ; `CONFIG.GC_LIBERADAS` não vale no Back Office, como `gcBackOffice`; sem dados
  = desabilitada; padrão = a 1ª com dados), `#cadNivel` (Gerência | Supervisão) e `#cadSv` (só no nível Supervisão;
  trocar de gerência mantém o nível e pega a 1ª supervisão da nova).
  **A supervisão só de Neutraliza NÃO tem folha própria** (R-BO-12, decisão da Karen de 27/11/2026): `svsCad` e o
  `cadernoCompleto` a tiram pela MESMA função pura do topo do arquivo, `cadSoNeutraliza(P, gc, sv)` (as rotas da
  supervisão, sem as virtuais, todas em `NEUTRALIZA_ROTAS`), que é também o `svNeutraliza` do `montaCaderno` — a
  regra mora num lugar só e não é duplicada. Ela continua sendo a linha `Neutraliza · <rotas>` da folha da gerência,
  a última, dentro do TOTAL (R-NEU-10), com os MESMOS números. No payload de 27/11/2026 são 11 (uma por gerência,
  menos AP, G3, PA, DI e GU): SV.AN.4 SV.AT.3 SV.G1.5 SV.G2.5 SV.RV.3 SV.SL.3 SV.PO.2 SV.IT.3 SV.MO.3 SV.UR.3
  SV.RI.3. A SV.G3.3 (oculta, R-ESC-14) CONTINUA com folha: ela não é Neutraliza. Gerência cuja única supervisão
  fosse dessas (hoje não existe): `#cadSv` vazio sem erro e o PDF só com as duas folhas da GC (variante `cadneu`).
  **Cabeçalho** (`.cadCab`, `cabecalho()`): logos `.cadLogos` (Coca-Cola Bandeirantes em PRETO,
  `assets/coca-bandeirantes-preto.png`, e a do IM, `assets/logo-im.png` — desde 27/11/2026 o arquivo que a Karen
  entregou, 241x240 px, RGBA com FUNDO TRANSPARENTE, 28 KB, posto byte a byte, sem conversão —, as duas com 32 px de
  altura e 7 px entre elas; `useCORS` já cobre, são do mesmo domínio);
  `.cadTit` = `CADERNO DE VENDAS · GC/GV · EXERCÍCIO AAAAMM` (7 px,
  600, .08em, #444 — **sem** o tipo, que virou caixa); `.cadEsc` = o nome da unidade em 20 px/800 (`GC. G2`, ou
  `SV.G2.1 · <primeiro nome>` no nível Supervisão) + `.cadTipo` = caixa preta **VOLUME**/**COBERTURA** (11 px/800,
  .06em, `padding:3px 8px`, raio 4); `.cadPace` = o ritmo esperado do dia (`PACE_ONTEM_PCT`, 15 px/800, borda 1 px,
  raio 6), UMA vez só; `.cadApoio` = Dias úteis · Corridos · Restantes · Pré-venda (no fechamento,
  `Fechamento <MES_LABEL>` no lugar de Corridos/Restantes). O **segmento MISTA/SEGMENTADA NÃO entra** nesta etapa
  (PN-72, depende do gerador): nada de marcador vazio.
  **Um cartão por item** (`cartao()`, `.cadCart`), **dois por linha**, até **16 por folha**. Título: `.cadTag`
  (segmento, abaixo), `.cadNome` (8 px/800) e `.cadSelo` (os selos de `CAD_ROTULOS`); à direita `.cadSit`
  (**ATRÁS** = `.cadAtras`, fundo preto; **NO RITMO** = `.cadNoRitmo`, borda) e `.cadCartPct` (o % do TOTAL).
  ATRÁS = `Tend. % < 100` no volume e `Ritmo < 100` na cobertura, pelos valores **CRUS** (`atrasDe`); sem meta,
  indicador indisponível ou fechamento = sem caixa e `—`. **As classes dos modificadores levam o prefixo cad**:
  `ritmo` e `ok` soltos são classes do painel (a `.ritmo` é a caixa preta do dia).
  **Tag de segmento = `CAD_TAG_SEGMENTO`** (tabela no topo do arquivo, ao lado de `CAD_ROTULOS`; a legenda do rodapé
  sai dela): **`FOCO`** no **KS TT** (Boteco, Padarias, Restaurante e Lanchonete, R-COB-04/R-COB-11) e **`FOCO 600`**
  na **CERVEJAS 600ML RETORNAVEL** (Bar/Boteco, Lanchonete, Restaurante, Adegas e Outros canais). Nenhum outro item
  tem tag.
  **Tabela do cartão**, 8 colunas (`CAD_COLS`): **Unid. · Meta · Real · Dif · % · Tend. % (volume) ou Ritmo
  (cobertura) · Pré-v. · Meta dia**. A **Plan. Dia SAIU** e a **R. M.A** (real do mês anterior inteiro, `MES_ANT_CHEIO`)
  **saiu em 09/12/2026** (KO; tela, PDF e impressão, folhas de GC e SV e o placar do vendedor; a largura dela foi para as
  outras colunas pela mesma `colunas()`; altura do cartão, cartões por folha e nº de páginas iguais; rodapé sem a
  definição dela e com "Pré-v. = último dia com faturamento antes de hoje", a do PR #78). Antes x depois de fronts com
  a R. M.A: `CAD_INV.tiraRma` (resultado do `montaCaderno`/`cadernoCompleto`) e `CAD_INV.semRmaHtml` (HTML do
  `#cadFolhas`, nos dois lados); com dado real, o bloco "Caderno sem a coluna R. M.A" do `conferencia_real.test.js`
  (contra `b5ada6c`). A última chama-se **Meta dia** desde 27/11/2026 (era
  "Dia"; `META DIA` com o `text-transform`, numa linha só — o peso da coluna sai do rótulo, então ela alarga e nada é
  cortado), e por isso o `DEFINICOES` do rodapé perdeu o `Dia = meta do dia ·`. **A tabela não tem GRADE** (mesma
  decisão): `.cadTab th`, `.cadTab td` e `th.cadUn` com `border:0` — o padding (`2px`, inalterado) e os fundos é que
  separam as células; FICAM a borda preta do `.cadCart`, o `#ececec` do cabeçalho, o `#d9d9d9` do TOTAL, o zebrado e
  o % em preto. **O padding não pode subir**: medido em 27/11/2026 (68.086 células em 53 escopos com dado real,
  nenhuma cortada), a menor folga entre dois números vizinhos é 4,00 px (GC.AT, Volume, Dif|%) = o próprio padding,
  o mesmo espaço de antes (a linha da grade ficava no meio dele); com 3 px aquele número seria cortado.
  Cabeçalhos centralizados (Unid. à esquerda), números à direita.
  A **1ª linha é o TOTAL** (`tr.tot`, fundo `#d9d9d9`), depois as unidades em zebra `#f1f1f1`/branco. O **% da
  unidade atrás** vai em `td.pct.atras` (fundo preto, letra branca) — em todas as linhas, TOTAL incluído. Unidade sem
  o indicador = `td.cadSemMeta` com `colspan=5` ("sem meta") no lugar de Meta…Tend.; a Pré-v. continua com o
  valor que tinha e a Dia fica vazia. Larguras por `table-layout:fixed` + `<col>` em %, calculadas em `colunas()`
  pelo **maior texto da folha** em cada coluna (a Unid. alarga com o rótulo; nada é cortado, nada vira reticências).
  **De onde vem cada coluna**: tudo de `NUCLEO.agrega(P, rotas, nodo).ind[k]` (o `b`), de `NUCLEO.metaDiaCobertura` e
  da `PRE_VENDA` — **nunca** de `metricas()`, `realOnline()`, `onlineVol()`, `volCliOnline()` nem de `ONLINE`
  (R-BO-06: o Caderno é MATINAL). Volume: Meta `b.meta`, Real `b.real`,
  Dif `b.real − b.meta`, % `b.real/b.meta`, Tend. % `b.pctTendencia`, Pré-v. `PRE_VENDA.ROTAS[r].v[i]`,
  Dia `b.metaDia`. Cobertura: o mesmo com `.c[i]`, `Ritmo = (b.real/b.meta)/(PACE_ONTEM_PCT/100)×100` (dos valores
  CRUS, nunca `b.pct` nem `b.onPace`) e Dia por `metaDiaCobertura(b, TOTAL_DIAS_UTEIS)`. `i` = posição do indicador
  **pelo NOME** em `IND_VOL`/`IND_COB` (tabelas de índice que só crescem no fim): indicador fora da tabela, chave
  ausente ou todas as rotas com `null` = célula VAZIA, sem erro e sem esconder a coluna; `null` na rota não soma e
  não vira 0.
  **Formato** (decisão da Karen, 23/11/2026): volume com UMA casa decimal (sempre, `1.234,5`), cobertura INTEIRA,
  `%` com uma casa e `Tend. %`/`Ritmo` inteiros; `Math.round` (.5 sobe). **R-QLD-15**: toda conta com os valores crus
  e o arredondamento só no fim (`arredonda(real − meta)`, nunca `arredonda(real) − arredonda(meta)`). Meta 0 ou
  ausente = `—` em `%`, `Tend. %` e `Ritmo`. Fechamento (R-MES-08): `Tend. %`, `Ritmo` e `Dia` = `—`, sem caixa de
  situação, e o cabeçalho troca Corridos/Restantes por `Fechamento <MES_LABEL>`.
  **Linhas** (DIVERGE do painel de propósito): nível Gerência = TODAS as supervisões de `P.DATA[gc]` em
  `ordemNatural`, com `<código> · <primeiro nome do supervisor>` (`NOME_SUPERVISOR`, `cadPrimeiroNome` = a regra do
  `primeiroNome` do ritmo.js, reimplementada porque ele não a exporta; "ROTA SEM VENDEDOR" ou vazio = "Sem vendedor",
  R-ESC-14) — inclusive a oculta SV.G3.3. **A supervisão cujas rotas são TODAS Neutraliza** (SV.G2.5, SV.AN.4,
  SV.G1.5...) vira a linha **`Neutraliza · <rotas>`** (ex.: `Neutraliza · 251`) e vai **SEMPRE por ÚLTIMO**, dentro do
  TOTAL (R-NEU-10; decisão da Karen de 27/11/2026, que atualiza a de 23/11: o número é o mesmo, muda o rótulo e a
  posição) e **não tem folha própria** (R-BO-12, acima: fora do `#cadSv` e do PDF).
  **Nunca `rotasNormais` nem `svsVisiveis`.** Fora das linhas fica só a supervisão das rotas ocultas das
  EV* (a que só tem rotas de `EVENTUAIS_ROTAS`), que continua DENTRO do TOTAL. Nível Supervisão = as rotas dela em
  `ordemNatural`, sem as virtuais (também no TOTAL), com `<rota> · <primeiro nome do consultor>`.
  **TOTAL** = `agrega` de TODAS as rotas do escopo (R-ESC-11/12), o número do card do painel. Como a oculta das EV* e
  as virtuais não viram linha, a soma das linhas pode ficar abaixo do TOTAL; o resíduo vai no rodapé, **por
  indicador**, com o rótulo curto na frente e o texto da `notaVirtuais`: `REFRI · Inclui clientes de rotas eventuais
  (EV*): Real 14,8` e `REFRI · Inclui rotas virtuais: Meta X · Real Y` (cada um num `span.cadNota`, que é o que os
  testes leem). Sem resíduo, sem nota. (Resíduo da G2 em Refrigerantes, 27/11: 14,8 cx.)
  **Itens: quem decide os cartões é a PLANILHA DE SEGMENTAÇÃO** (R-BO-08, R-BO-12; decisões da Karen de 30/11/2026;
  `frontend/js/caderno_planilha.js`, global `CAD_PLANILHA` congelado, GERADO da planilha — **não editar à mão**,
  regenerar; entra no `index.html` com um `<script defer>` logo ANTES do `caderno.js`). Até 30/11 a lista era fixa no
  código (os 5 macros + Del Valle Frut no Volume; os 13 do ICS GC / Novos Negócios + as 3 INC na Cobertura).
  O arquivo traz `escopos` (o SEGMENTO da unidade dona da folha: `MISTA` / `SEGMENTADA` / `null`), `itens` (uma linha
  por item x programa x cargo x segmento, com `fonte` = `'ind'` (indicador do painel, pelo `NUCLEO.agrega`) ou
  `'itv'`/`'itc'`/`'itf'` (a chave `CADERNO_ITENS`, posição de `chave` em `IND_VOL`/`IND_COB`/`IND_FAT` **sempre pelo
  NOME**)) e `ordemProgramas` (FOCO, ICS GC, PERFORMANCE, TODOS A BORDO, NOVOS NEGÓCIOS, PREMIA BAND, PLUS,
  DESAFIO Q4, CAMPARI CLUB).
  **Quais cartões cada folha tem**: cargo `GERENTE COMERCIAL` na folha da GC, `SUPERVISOR` na da SV, `TODOS` nas duas;
  segmento = o da unidade DONA da folha (níveis independentes), `TODOS` nos dois. **Premissa declarada**: supervisão
  que TEM folha e está com segmento `null` na planilha usa o segmento da GERÊNCIA (hoje só SV.G3.3 e SV.PA.4, que têm
  rotas sem página mas não são só-Neutraliza; a só-Neutraliza segue sem folha, R-BO-12).
  **O ICS GC segue o segmento da GERÊNCIA em toda folha** (KO, 11/12/2026; R-ESC-15 no Caderno: "no ICS, os
  supervisores e as rotas são sempre iguais ao gerente"): `CAD_PROG_SEG_GC` (`['ICS GC']`, caderno.js) + o 6º
  parâmetro `segGc` do `cadCartoesDe` (= `cadSegmento(gc)`, passado pelo `cadCartoesPlanilha` e pelo `cadCvItens`):
  as linhas desses programas são filtradas pelo segmento da gerência (sem ele, o da folha); os outros programas, pelo
  da unidade, como antes. O `segmento` devolvido (a caixa do cabeçalho) continua o da unidade. Muda só a SV
  segmentada em GC mista (SV.AN.1, SV.AP.1, SV.G1.3, SV.G2.3) e as rotas de segmento diferente do da gerência no
  vendedor (18 em 11/12/2026: as dessas SVs, a T29 Cokenet e P11/R11/G11): o ICS GC delas = o da folha da GC (9
  coberturas + o Sucos de volume); os 5 itv só do ICS GC da segmentada saem; células dos cartões que continuam
  iguais. Folhas GC+SV 159 -> 156 (AP, G1 e G2: a folha de Volume da SV segmentada cabe numa só); páginas do
  vendedor iguais. Recontagem dos testes: `CAD_INV.segDaLinha`. Testes: Parte AS (10) (fora as SV de segmento
  diferente do da GC) e (11) (antes x depois contra `db0a360`, `REF_PRE_ICS`).
  **Um cartão por par (fonte, chave)**, com TODOS os programas daquele escopo como selos (R-BO-07): "REFRI SABORES" e
  "SABORES TT" viram UM cartão (`itv` SABORES TT); "CERVEJA TOTAL" é o cartão CERVEJAS do painel na cobertura e o
  macro VOL CERVEJAS no volume. Folha de **Volume** = tipos VOLUME e FATURAMENTO (o faturamento no fim, R-BO-12 g);
  folha de **Cobertura** = COBERTURA; tipo REVERSÃO (Venda Zero) não entra (R-ESC-08). **Ordem**: pelo 1º programa do
  cartão em `ordemProgramas`, empate pela ordem do arquivo, e os 5 macros sempre na frente (R-VOL-04).
  **Selos** = os programas, com os rótulos de `CAD_PROGRAMAS` ('Foco', 'ICS GC', 'Performance', 'Todos a Bordo',
  'Novos Neg.', 'Prêmia Band', 'Plus', 'Desafio Q4', 'Campari Club'); `CAD_ROTULOS` virou `chave -> rótulo curto`
  (o selo NÃO sai mais dela) e ganhou os itens. Tag de segmento (FOCO / FOCO 600) igual.
  **Números dos itens** (`blocoItem`): soma as rotas da linha ignorando `null` (rota sem o item: não soma e NÃO vira
  0), com a forma do `NUCLEO.agrega` para as células saírem pelo MESMO caminho — Tend. % = Σtendência ÷ Σmeta, e o
  `gap` da cobertura pela conta do `agrega` (teto(Meta x DIA_HOJE / T) − Real) para a `metaDiaCobertura` responder
  igual. Faturamento (B2B em R$): **R$ inteiro**, Ritmo como a cobertura (premissa declarada), Meta dia vazia, e sem
  Pré-v. (o B2B não está na `PRE_VENDA`). Fechamento: Tend., Ritmo e Meta dia em "—".
  **Sem dado** (payload sem `CADERNO_ITENS`, item fora do `IND_*`, ou todas as rotas `null`): o cartão aparece com as
  células vazias e `CAD_SEM_DADO` ("sem dado") no lugar do %, sem erro e sem quebrar a folha — nunca valor simulado.
  É DIFERENTE de "sem meta", que é o indicador do painel indisponível.
  **DEL VALLE FRUT**: o cartão fixo de hoje (só G2, pelo extra do painel) SAIU; quem o traz é a planilha, pela chave
  `itv` DEL VALLE FRUT, nas unidades SEGMENTADAS — e o cartão é o MESMO (provado célula a célula; na G2 as 18 rotas
  dão os mesmos números, PR #70). Sem a planilha (`CAD_PLANILHA` ausente), o Caderno volta à lista fixa de antes.
  **Eisenbahn 600ml (decisão da Karen, 30/11/2026: "o item eisenbahn 600ml deve aparecer")**: o arquivo gerado NÃO
  trazia o item — no bloco Todos a Bordo havia só uma linha `EISENBAHN` apontando para a chave `EISENBAHN`, que é a
  cobertura do ICS GC, e o `INC EISENBAHN 600ML` não aparecia em folha nenhuma. Foram ACRESCENTADAS À MÃO duas
  linhas (`EISENBAHN 600ML` -> `INC EISENBAHN 600ML`, COBERTURA, TODOS A BORDO, MISTA, nos cargos GERENTE COMERCIAL
  e SUPERVISOR, espelhando o `HEINEKEN 600ML`), com o aviso no cabeçalho do arquivo: **a mesma linha precisa entrar
  na planilha de origem**, senão a próxima regeneração derruba o cartão. Fica em aberto para a Karen se a linha
  `EISENBAHN` do bloco Todos a Bordo deveria apontar para a chave do 600ml em vez da do ICS GC (hoje ela faz o
  cartão EISENBAHN do ICS carregar os dois selos; medido: nos dois caminhos dá 17 cartões e 159 páginas, muda só o
  selo daquele cartão).
  Medido no payload de 30/11/2026: GC mista Volume 8 / Cobertura **17**; GC.AT (segmentada) 19 / 5; SV mista 11 /
  **20**; SV segmentada 20 / 5. As folhas do PDF das 16 gerências foram de 123 para **159**: a cobertura da mista
  tinha EXATAMENTE 16 cartões (uma folha cheia) e com o 17º quebra em duas, deixando a 2ª folha com um cartão só —
  consequência conhecida e aceita do item novo, não da forma de declará-lo. A quebra em folhas é a de hoje
  (`cadLinhasGrade`): só o nº de cartões muda.
  **Linha de Reversão (Venda Zero; KO, 15/12/2026; README, "Linha de Reversão")**: `cartaoRev()` no
  `montaCaderno` = o ÚLTIMO cartão da última folha de Cobertura (`rev: true`, `k` 'VENDAZERO', selo "Reversão",
  `colunas` próprias = `CAD_REV_COLS` Unid. · Meta · Real · Reverter · %; `.cadCartRev{grid-column-start:1}` =
  linha nova da grade), números do `indDe(rotas).VENDAZERO` (Reverter = `gap`); fora no fechamento, sem Venda Zero
  no escopo e com `escopo.cartoes` sem `escopo.reversao` (o vendedor pede com ele, abaixo). Paginação: cabe se itens + casa vazia + 1 <= `porFolha`, senão
  folha própria. Nos testes dos ITENS: `CAD_INV.semRev` (montaCaderno), `semRevCompleto` (cadernoCompleto),
  `semRevHtml` (HTML) e o `confereCaderno` separa o cartão (`confereReversao`); o `monta` da Parte AR já o tira
  (`montaCru` = com ele, teste (35)).
  Testes: Parte AR ((4), (4b), (4c), (4d), (11), (14), (31)) e `caderno_invariantes.js` (que lê o MESMO
  `caderno_planilha.js`, por fora do front); com dado real, os blocos (a)-(l) do `conferencia_real.test.js`.
  **Grade e quebra em folhas (a parte nova do layout)**: a `.cadFolha` é um grid de três faixas —
  `grid-template-rows: auto var(--cad-grade) 1fr` — com a grade de **altura FIXA** (`--cad-grade` 920 px = o
  `CAD_PAG.altGrade` do caderno.js; a Parte AR trava os dois juntos) e o rodapé colado no pé (`align-self:end`):
  assim o nº de cartões por folha NUNCA depende de quantas linhas o rodapé ocupou. A `.cadGrade` tem
  `grid-template-rows: repeat(var(--cad-linhas), 1fr)`, e o caderno.js só decide **quantas linhas** a folha tem:
  `cadLinhasGrade(n)` = o maior L <= 8 em que `cadAlturaCartao(n)` (= `CAD_CARTAO.base 34 + n × 9.8`, constantes
  medidas no navegador com dado real) cabe em `(920 − (L−1)×7)/L`. Com o payload de 27/11: até 7 linhas de tabela =
  8 linhas de cartões (16 por folha), 8-9 = 7 (14), 10-11 = 6 (12); a maior supervisão real tem 9 rotas (SV.RI.2 e
  SV.PO.1 = 10 linhas). **O cartão nunca encolhe, nunca corta linha, nunca esconde unidade e nenhuma letra desce
  abaixo de 5,5 px**: quem cede é o nº de linhas de cartões. Folha com menos cartões deixa o pé em branco (o cartão
  não estica). Caso-limite: se nem com L=1 o cartão couber (precisaria de ~90 unidades), a folha inteira cresce
  (`folha.altura` > 1123, `style="height"`), nunca o cartão é cortado — variante sintética `cadgrande`.
  **`backoffice.js`: só a troca de abas** (igual ao PR 2; a etapa dos cartões NÃO o toca). Barra `.boAbas`,
  `ST.aba` ('tabela' | 'caderno'), `.cadOff` nos elementos da aba Tabela, `#boEsc` com o escopo do Caderno,
  `BO.sai()` chama `CAD.sai()`. **Os três `onchange` do Caderno pedem o redesenho ao `BO.render()`** (`repinta()`),
  nunca ao `render()` local: só o `BO.render()` escreve o `#boEsc`, e ele o monta a partir do `CAD.escopoCaderno()`
  ANTES de chamar o `CAD.render()` (defeito de 23/11/2026; teste (23) da Parte AR). Não há laço: o `caderno.js` não
  cita `BO` em nenhum outro ponto.
  **O Caderno NÃO toca** `app.js`, `nucleo.js`, `resumo.js`, `ritmo.js`, `backoffice.js`, `main.js`,
  `config.js`, `backend/**`, `.github/**`, `frontend/data/**` nem `docs/**`. Do `index.html` só a LINHA do
  `<script src="js/caderno_planilha.js" defer>`, logo antes da do `caderno.js` (a etapa de 30/11/2026). CSS: bloco próprio no fim
  do `app.css`, entre `/* Caderno de Vendas */` e `/* fim do Caderno de Vendas */` (não tirar esses comentários: os
  testes os usam), só com seletores `.boAbas*`, `.cad*` e `.cadOff`; as classes de dentro da tabela do cartão
  (`un`, `ma`, `meta`, `real`, `dif`, `pct`, `tend`, `pv`, `dia`, `tot`, `neu`, `neg`) ficam SEMPRE no escopo
  `.cadTab`, e tudo o que é modificador do cartão leva o prefixo `cad` (`cadAtras`, `cadNoRitmo`, `cadSemMeta`,
  `cadUn`, `cadNota`...) — `.ritmo` solto é a caixa preta do dia no painel.
  Testes: Parte AR do `front.test.js` (vm com getters que lançam, incluindo `Date`; variantes `semcad`, `cadtrap`,
  `cadgrande`, `cadrotas` = SV.G2.1 com 9 rotas e SV.G2.2 com 12, `cad17` = 17 itens de cobertura e `cadneu` = a G1
  só com a SV.G1.5, a gerência cuja única supervisão é Neutraliza; testes (30)-(34) = a R-BO-12, o antes x depois das
  células contra `cd15079`, a tabela sem borda, o rótulo "Meta dia" e a folga entre números vizinhos),
  `frontend/tests/caderno_invariantes.js` (recontagem INDEPENDENTE, sem `montaCaderno` e sem `agrega`, mais a
  geometria: nada cortado, nada transbordando, rodapé sem sobrepor cartão, cartão com a mesma altura em todas as
  folhas; `confereComposicaoPdf` = os 2 + 2N conjuntos de folhas, com `svsComFolha`/`svsSoNeutraliza` recontados do
  payload) e o bloco "Caderno de Vendas com dado real" do `conferencia_real.test.js` (G2, AT, GU, RI e PO, cada
  supervisão, as duas visões, com e sem o online.json, 360/390/1000/1440 px nos dois fundos, o antes x depois contra
  `a153450`, servindo da main o `caderno.js` e o `app.css`, e o (k) da R-BO-12: contra `cd15079`, nas 16 gerências,
  toda célula da folha da GC e das folhas de SV que continuam — 51.308 células em 53 escopos em 27/11/2026 —,
  mudando só o rótulo da coluna e a frase do rodapé).
- **Caderno de Vendas em PDF (Frente 2; `frontend/js/caderno.js`, botão `#cadPdf` na barra de filtros da aba
  Caderno)**: o caderno **inteiro da gerência** em A4 retrato, da MESMA fonte da tela (R-BO-06). **Nenhum número
  muda** e `montaCaderno` continua pura.
  **Composição** (decisão da Karen, 24/11/2026): o PDF é sempre o da gerência do `#cadGc` e **ignora** o `#cadNivel`
  e o `#cadSv` (eles governam só a tela). `cadernoCompleto(P, gc)` (pura, no topo do arquivo) devolve as folhas na
  ordem: Gerência (Volume, Cobertura) e, depois, CADA supervisão COM FOLHA na ordem da tela (Volume, Cobertura),
  cada folha saindo de um `montaCaderno(P, {nivel, gc, sv})` — uma chamada por escopo, nada reimplementado. São
  **2 + 2 x (supervisões com folha)** conjuntos de folhas (`cadSoNeutraliza` e a oculta das EV* ficam fora, R-BO-12);
  a quebra em partes pode somar mais páginas que isso (a cobertura de uma supervisão com muitas rotas vira 2 folhas).
  **Com o layout em cartões, cada folha JÁ é uma página A4**: a quebra é a cada `porFolha` cartões (acima), então
  **não há mais passada de medição nem paginação por bloco** — `cadernoPaginas` e o uso do `RS.paginas` SAÍRAM do
  caderno.js (o `RS.paginas` em si não mudou: o Resumo continua com ele). Com os cartões pela planilha (30/11/2026)
  a G2 tem **12** páginas e as 16 gerências somam **159** (eram 10 e 123 com a lista fixa; 12 e 145 antes da
  R-BO-12). A folha segmentada é a que mais cresce: a GC.AT foi de 6 para 9 páginas.
  **Geração** (molde do `exporta()` do `ritmo.js`): guarda `ocupado`; o `confirm("Exportar N páginas?")` só acima de
  12 páginas, ANTES de carregar as bibliotecas; `document.fonts.ready` antes de fotografar; palco `div.cad-palco`
  fora da tela (`aria-hidden`, FORA do `#cadFolhas`: as invariantes leem `#cadFolhas .cadFolha`) com a MESMA marcação
  `.cadFolha` da tela, sem o `.cadRola`; bibliotecas do `CONFIG.CDN` por `RS.carregaScript` (falha = "Sem conexão
  para gerar o PDF"); depois, uma página por vez — `html2canvas` escala 1.5, JPEG 0.85, `addImage`,
  `canvas.width = canvas.height = 0` e um `await` que cede ao navegador; entrega por `RS.salvaPdf`. `folhaHtml(f, op)`
  tem o 2º parâmetro só para o palco (`op.pdf` tira o `.cadRola`); `paginaHtml` acrescenta o `.cadFolio`
  ("Folha X de Y" do caderno inteiro, 6,5 px, `#6b6a66`). Nada de `encaixa()` na folha (ela não entra na escala
  `--fs-*`).
  **Nome e propriedades**: `Caderno_Vendas_<GC>_AAAAMMDD.pdf` com a data do **PAYLOAD** por `RT.diaArq()` (R-RIT-02:
  nunca o relógio; sem `DATA_ONTEM`, o `hojeArq()`), escopo sanitizado como no Ritmo; `title` = `Caderno de Vendas ·
  <GC> · dia útil D/T` + ` · dados até dd/mm` quando há `DATA_ONTEM`, `author` = Comercial Bandeirantes.
  **No fechamento o botão CONTINUA LIGADO** (decisão da Karen, 24/11/2026; ao contrário do Painel de Ritmo): a folha
  já trata o fechamento e é justamente o caderno do mês fechado que interessa imprimir.
  **Nada de online e nada de relógio** (R-BO-06, R-RIT-01): o código do PDF não lê `ONLINE`, `puxaOnline`,
  `REVERTIDO_HOJE`, `OPORTUNIDADE_HOJE`, `SEM_COMPRA_HOJE`, `revertidoHoje`, `oportunidadeHoje`, `semDadoHoje`,
  `Date.now()` nem `new Date()`; a única data vem do payload e do `RT.diaArq()`.
  Medido com o payload real de 27/11 (dia útil 17/19): G2 12 páginas, RI 9, AT 8, GU e PO 7; PDF da G2 2,8 MB
  (241 KB/página). Testes: Partes AR (13) e (24)-(28) do `front.test.js`, a Parte AR do **PDF real** (só com os
  pacotes npm nas versões do `CONFIG.CDN`) e o bloco (j) do `conferencia_real.test.js` (composição, uma página por
  folha e **cada célula das páginas = a da tela**, folha por folha, em cinco gerências, com a tabela de medição).
- **Caderno do VENDEDOR (tela e PDF; PN-78, R-BO-09, R-BO-10, R-BO-11, R-BO-12; 02/12/2026; `frontend/js/caderno_vendedor.js`,
  globais `CV`, `CAD_CV`, `montaCadernoVendedor`; README, "Caderno do vendedor (tela e PDF)")**: nível **Vendedor** no
  `#cadNivel` da aba Caderno (só com `CAD_PLANILHA_CV` e o arquivo carregados: index.html antigo = os dois níveis de
  sempre). `#cadSv` = as supervisões com folha (`cadSvsComFolha`, a regra única que o `svsCad` passou a usar) e o novo
  `#cadRota` = as rotas da supervisão com `CAD_PLANILHA_CV.escoposRota[r].pagina === true` (`cadCvRotas`; rota fora da
  planilha, Neutraliza, virtuais e EV* = sem página), em `ordemNatural`, `<rota> · <primeiro nome>`. Trocar gc/sv mantém o
  nível e pega a 1ª rota. `#boEsc` = "Rota <código>" (a ÚNICA mudança no `backoffice.js`: a linha do `#boEsc`, que sem ela
  mostraria a gerência numa folha de rota). Arquivo próprio porque é outra folha (paisagem, quebra por cliente, outra
  chave); do `caderno.js` ele só USA `montaCaderno`, `cadCartoesDe`, `cadSegmento`, `cadSvsComFolha`, `CAD_ROTULOS`,
  `CAD_PROGRAMAS`, `CAD_TAG_SEGMENTO`, `CAD_SEM_DADO`, `CAD_DEFINICOES` e `CAD_LOGOS` (as duas últimas saíram de dentro do
  `CAD` para o topo; mesmo texto). Carrega ANTES do `caderno.js`: nada do `caderno.js` é lido no topo do arquivo.
  **O Caderno de GC e SV não muda** (Parte AS (10) e (17): `montaCaderno`/`cadernoCompleto` em JSON e as telas contra a
  main `a070d16`; com dado real, 56 telas idênticas): o `caderno.js` ganhou (1) `cadCartoesDe` (o miolo do
  `cadCartoesPlanilha`, que agora o chama), (2) `escopo.cartoes` opcional no `montaCaderno` (sem ele, nada muda) e (3) o
  nível no CAD (`renderVendedor`, `#cadRota`, `#cadCvAcoes`; `#cadPdf` escondido só no nível Vendedor).
  **Segmento** = `escoposRota[r].segmento`; `null` (as 12 Cokenet) = `cadSegmento(gc, sv)` (o da SV, senão o da GC).
  **Itens** = cargo CONSULTOR do `CAD_PLANILHA_CV.itens` + cargo TODOS do `CAD_PLANILHA.itens`, pelo segmento, pela MESMA
  `cadCartoesDe` (ordem dos programas do `CAD_PLANILHA.ordemProgramas`; o arquivo do vendedor não traz a sua); só VOLUME,
  FATURAMENTO e COBERTURA (Venda Zero fora).
  **Placar (esquerda, repetido em toda folha)**: blocos Volume, Faturamento, Cobertura; colunas (sem a R. M.A desde 09/12/2026) Meta · Real · Dif ·
  % · Tend. (cobertura: Ritmo) · Pré-v. · Meta dia; ▼ atrás / △ no ritmo ao lado do % pelo `atras` da linha. **Cada
  célula = a da linha da rota no cartão da folha da SUPERVISÃO**: `montaCaderno(P, {nivel:'sv', gc, sv, cartoes})` com os
  itens do consultor, e o placar lê a linha `cod === rota` de cada cartão — nenhuma conta nova (memo por sv+segmento).
  **Carteira (direita)**: clientes de `CADERNO_CLIENTES.ROTAS[rota]` em ORDEM ALFABÉTICA pelo nome (16/12/2026, era a
  do `CLIENTES_HOJE`; `cadCvOrdemNome`: pt-BR sem acento nem caixa, empate pelo PV, sem nome no fim); nome do `CLIENTES_HOJE`/`CLIENT_ROSTER` e, embaixo dele na coluna do nome (`.cadCvId`, 6,5 px, #444,
  linha de 8 px = `CAD_CV.id`; 04/12/2026), `PV <pv> · <Segmento>` (`cadCvIdCliente`: o `SEGS[c[2]]` do KS TT com a 1ª
  maiúscula, NFC; sem segmento, só o PV; PV e nome na folha estão autorizados, R-BO-11, mas NUNCA em PR, commit, log de
  teste ou captura). ícone de celular (SVG em traço) com `b2b === 1`. VENDER (formas
  cinza, rótulo `CAD_ROTULOS` + qtd em negrito, 1 casa) = itens de VOLUME da folha no `vender` com meta > 0, pelo NOME em
  `IND_VOL`, ordem da folha; nunca faturamento nem `VOL DEL VALLE FRUT` (`CAD_CV_FORA_VENDER`); `null` = "meta do dia não
  carregada", `[]` = nada. POSITIVAR (formas pretas) = itens de COBERTURA da folha com bit 0 em `cobertos` (índice do NOME
  em `IND_COB`; item fora do `IND_COB` sai da conta, nunca "não comprou" inventado), só os que a rota tem com meta > 0 (o
  indicador da rota ou o bloco `c` da `CADERNO_ITENS`), KS TT só nos 4 segmentos (`CAD_CV_KSTT`, pelo `CLIENT_ROSTER`).
  positivado / total = dos itens válidos para o cliente. Mista: nome + VENDER em cima, POSITIVAR embaixo; segmentada:
  nome + POSITIVAR em cima, VENDER embaixo, na largura toda. Sem a chave ou rota sem clientes nela: `CAD_CV_SEM_CARTEIRA`
  e a folha só com o placar. **O payload da main de 02/12/2026 está em fechamento e sem a chave** (só o caminho
  indisponível foi conferido com dado real; a carteira, com o sintético 'cadvend' e com uma carteira SIMULADA sobre as
  agendas reais, só para a geometria).
  **Frente e verso (KO de 04/12/2026)**: as folhas alternam FRENTE (ímpares: cabeçalho + placar + carteira, até
  `CAD_CV.maxClientes` = 20) e VERSO (pares: cabeçalho + carteira em DUAS colunas `.cadCvCorpoVerso` + rodapé, SEM o
  placar, até `CAD_CV.maxClientesVerso` = 40 = 2 × maxClientes; coluna da esquerda e depois a da direita, que só existe com
  cliente); as duas são constantes ÚNICAS (os testes leem os números do próprio arquivo). PREMISSA: duas colunas (a Karen
  pode preferir uma larga). Cada coluna do verso tem 532,5 px no CSS (a da frente 545) e a conta usa `CAD_CV.verso.larg`
  525 (a da frente, `carteira.larg` 540): cada cliente tem `altura` (frente) e `alturaVerso`, e o `data-alt` é o do lado
  em que ele está. A quebra também é pela ALTURA, por constantes (`CAD_CV.corpo` 660 = `--cv-corpo` do CSS, título da
  carteira 16, cliente = 8 + max(12 × linhas do nome + 8 × linhas do PV, 12 × linhas da 1ª faixa) + 12 × linhas da 2ª),
  com as larguras estimadas POR CIMA (`CAD_CV_EM`, a Inter no peso 800, medida no Chromium, +2%); as Partes AS/AV e a
  conferência real medem que nenhum cliente fica mais alto que o previsto (`data-alt`). Cliente nunca partido; placar
  repetido em toda FRENTE; folha = `{verso, vazio, colunas, clientes, placar}` (`data-verso="1"` em todo verso,
  `data-vazio="1"` + `.cadCvVazio` no verso em BRANCO, só o cabeçalho): rota com número ÍMPAR de folhas ganha no fim o
  verso em branco (R-BO-10), então toda rota começa numa frente também no PDF da SV e da GC. Cliente leve (nome + PV) =
  28 px: 20 cabem na frente (560 de 644); o típico de 40 px, 16. Medido com carteira SIMULADA sobre o payload real de
  04/12/2026 (a chave ainda não existe): 1ª frente das rotas com > 20 clientes 15,4 → 12,8 (típica), 14,0 → 12,9 (pior
  caso); verso cheio 24-28; folhas 606 → 492 (típica) e 670 → 484 (pior). Placar maior que o corpo (não acontece hoje)
  = a folha cresce, nunca corta.
  **PDF**: `#cadCvPdf` + `#cadCvEsc` (rota | supervisão | gerência; `cadCvEscopoPdf`, pura), A4 PAISAGEM 1123x794,
  molde do `exporta` do Caderno; `Caderno_Vendedor_<ROTA|SV|GC>_AAAAMMDD.pdf` com a data de `CADERNO_CLIENTES.DATA` (sem
  ela, `RT.diaArq()`), `title` = `Caderno do Vendedor · <escopo> · dia útil D/T`, `.cadFolio` "Folha X de Y" do PDF.
  **Matinal e puro**: `montaCadernoVendedor(P, {gc, sv, rota} | {rotas:[...]})` sem DOM, ONLINE, campos de hoje nem Date.
  CSS: no bloco do Caderno, seletores `.cadCv*` (e `.cadCv .cadTag` a 6,5 px; nenhuma letra abaixo de 6,5 px na folha).
  Testes: Parte AV do front.test.js (frente e verso e a linha do PV; variante `cvverso` = rotas de 1, 20, 21, 60 e 61
  clientes leves, `CV_INV.montaCvVerso`; PV e segmento recontados por `CV_INV.idEsperado`); com dado real, os (9) e (10)
  do bloco do vendedor do `conferencia_real.test.js` (antes x depois contra `ddb5710` com carteira simulada pior caso e
  típica, `carteiraSimulada`/`carteiraTipica`: clientes e números iguais e só redistribuídos, placar da frente igual,
  folhas de GC/SV iguais; PDF real da G2 antes x depois). Parte AS do front.test.js (variantes `cadvend`/`semcc`; planilha do vendedor servida com as rotas do sintético
  por `CV_INV.planilhaCvTeste` — a 411 do sintético coincide com uma rota real e tem página), `frontend/tests/
  caderno_vendedor_invariantes.js` (recontagem independente: itens, carteira, folhas; `LE_SV_ROTA`/`LE_CV`/`GEO_CV`;
  `carteiraSimulada`) e o bloco "Caderno do vendedor com dado real" do `conferencia_real.test.js` ((1)-(8): células = a folha
  da SV em G2, AT, GU, RI e PO, as 213 rotas com página, 360-1440 px, composição do PDF, pior caso simulado e o antes x
  depois).
  **Venda Zero e geladeiras no vendedor (KO, 15/12/2026; README, "Venda Zero e geladeiras no caderno do vendedor")**:
  (1) bloco `REVERSAO` ("Reversão") no fim do placar: `montaCaderno(P, {nivel:'sv', gc, sv, cartoes, reversao: true})` e
  a linha `cod === rota` do cartão `VENDAZERO` (`linhaRev`: Meta · Real · Reverter · % nas 4 primeiras colunas, 3
  vazias; `tr.cadCvRev`; selo vazio); (2) `CAD_CV_VDZ`: cliente no `VENDAZERO_CLIENTES[rota]` (PV como texto) = `c.vdz`,
  `span.cadCvVdz` "• <u>VDZ</u>" antes do nome e `span.cadCvF.cadCvPositivar.cadCvVdzF` no fim do POSITIVAR (fora do
  positivado / total; matinal, sem o `revertido`); a altura do cliente conta a marca no `x0` do nome; (3)
  `cadCvIdCliente(pv, seg, gel)` + " · N geladeira(s)" do `COMODATO_CLIENTE[rota][pv][3]` (>= 1). Testes: Parte AS (2)
  e `caderno_vendedor_invariantes.js` (`temReversao`, `revEsperado`, `vdzEsperado`, `gelEsperado`; `LE_CV` lê o `vdz`).
- **Caderno por dia de visita (18/12/2026; README, "Caderno por dia de visita")**: `#cadDia` na barra do Caderno (só com o
  nível Vendedor disponível), `ST.dia` = 'Hoje' a CADA `entra()`. Dados em `data/gc/dias_<GC>.json` (16; fora do payload, que
  está em ~7,4 MB; a pasta `gc/` já entra inteira no `git add` do workflow), de `gerador/caderno_dias.py`, chamado pelo
  `gerar.py` DEPOIS de tudo gravado (try/except; nunca reprova): `{MES_LABEL, DATA_ONTEM, DIA_SEMANA, IND_VOL, IND_COB,
  DIAS: {Seg: iso|null..}, METAS: {rota: {Seg: [por IND_VOL] | null}}, ROTAS: {rota: {pv: [cobertos, b2b, {Seg: vender |
  null}]}}}`. Clientes = `CLIENT_ROSTER` pelo dia de visita (conferido em 18/12: "Sex" = o VISITA_HOJE, 0 diferenças); meta =
  `M.MEDIDA_META_DIA_CLIENTE` com `DATA_MOVIMENTO` = a data, por cliente (com `contains(DIA_VIS_Clien, 'Seg')` no $filter) e
  pela rota da meta (= `metaDia`, 1.148 de 1.148 rota x macro). A medida tem valor para os dias úteis futuros; em dia
  passado vem zerada. `datas(cal)`: próximo dia útil do mês (hoje conta). Cobertura e B2B são os da carga do
  `caderno_clientes` (`com_dias`: rodam também em dia não útil; a `CADERNO_CLIENTES` continua fora nele). Consulta falhou =
  null na data; com o arquivo publicado do MESMO carimbo, fica o publicado. Fechamento = nada gravado.
  Front (`caderno.js`): `cadPayloadDoDia(P, D, gc, dia)` (pura) devolve uma CÓPIA do payload que troca só a
  `CADERNO_CLIENTES`, o `DIA_SEMANA` e a meta do dia (`metaDia` dos macros e `CADERNO_ITENS.v[i][3]`) e leva `CAD_DIA`/
  `CAD_DATA`; todas as funções puras de antes rodam sobre ela. 'Hoje' = o próprio `P` (byte a byte). **Tela e exportação usam
  `PD()` (GC/SV) ou `VP()` (vendedor), nunca `P`, para montar folha.** **Dia não útil
  no 'Hoje' (correção de 19/12/2026, pedida pelo Fernandes): `VP()` = os clientes com visita HOJE, nunca os da próxima
  visita.** O arquivo traz a chave fixa 'Hj' (`HOJE_NAO_UTIL`/`CAD_HJ`; não 'Sab', porque num feriado de sexta 'Sex' já é a
  da outra semana): `DIAS.Hj` = hoje, clientes = `CLIENTES_HOJE`. **Dia não útil NÃO tem meta do dia e
  nunca se usa a de outro dia de vendas (decisão do Fernandes, 19/12/2026)**: VENDER null, sem 'Hj' em `METAS`, nenhuma
  consulta a mais; a folha diz "sem meta do dia" (`CAD_CV_DIA_SEM_META`, `cab.semMeta`) e "—" na Meta dia do volume. Sem 'Hj' no arquivo (404, outra rodada, versão antiga): `cadPayloadDaAgenda(P, gc)` (pura) =
  `CLIENTES_HOJE` com os cobertos de `COBERTOS`/`COBERTOS_CADERNO` (pela rota da venda; item fora deles sai da conta) e
  VENDER null. A opção "Sábado" do `#cadDia` só existe com 'Hj'. `cadDataHoje` = a data pelo `DATA_ONTEM` + `DIA_SEMANA`,
  nunca o relógio. O "fica o publicado" do gerador compara também o `DIAS`. `#cadImpRotas` ligado (18/12).
  Carimbo diferente ou 404 = aviso e nada a exportar, nunca a meta de hoje no lugar.
  `CADERNO_ITENS` fora na 1ª rodada do dia (consulta presa; aconteceu em 2 de 3 sábados simulados): `gerar._repete_itens`
  tenta mais uma vez, sem as consultas do mês em volta. Medido em 18/12 com `--hoje 2026-12-19`: 18 s a mais, arquivos de 20
  a 170 KB. Testes: `test_caderno_dias.py` e Parte DV (variantes 'dv', 'dvsab', 'dvsab0' = arquivo sem 'Hj', 'dvvelho', `montaArqDias`, `montaSabado`).
- **Impressão por gerência: "Caderno GC e SV" e "Caderno das rotas" (KO, 07/12/2026; R-BO-07, R-BO-09, R-BO-10, R-BO-12;
  README, "Impressão por gerência")**: só front, `caderno.js` (barra de ações e exportação) + CSS no bloco do Caderno.
  `#cadImpGcSv` e `#cadImpRotas` (este só com o nível Vendedor disponível) na `.cadAcoes`, visíveis com gerência em
  QUALQUER nível. Funções PURAS no topo: `cadImpGcSv(P, gc)` (= `cadernoCompleto`, um item por FOLHA, grupos "GC.xx" e
  cada SV com folha) e `cadImpRotas(P, gc)` (= `montaCadernoVendedor` com `cadCvEscopoPdf(P,'gc',gc)`, um item por ROTA
  com todas as folhas dela — PREMISSA: rota inteira, então toda rota segue começando em página ímpar), as duas
  `{tipo, gc, pags, grupos:[{id, rotulo, itens:[{id, rotulo, paginas, branco?}]}]}`; `cadImpPaginas(imp, marcados)` = as
  páginas marcadas na ordem original; `cadImpRotasMotivo(P)` = '' ou o motivo (só o fechamento; em
  dia não útil fica ligado desde 18/12/2026) — com motivo o `#cadImpRotas` fica `disabled` com o motivo no `title`.
  Seletor `#cadSel` (no `body`, `role=dialog` `aria-modal`, foco preso, ESC/clique fora/×/Cancelar fecham e o foco volta
  ao botão; `#cadSelLista` rola por dentro; `#cadSelTotal[data-paginas]`; `#cadSelPdf`/`#cadSelImprime` desligados com 0
  marcada), abre com tudo marcado; SEM o `confirm`. `geraImp` = o molde do `exporta()` só com as marcadas ("Folha X de Y"
  do arquivo que sai; o botão fica com `aria-disabled`, não `disabled`, para o foco voltar a ele), `viewerPreferences`
  `{Duplex: 'DuplexFlipLongEdge'}` nas rotas e `'Simplex'` no GC/SV; nomes `Caderno_Vendas_<GC>_<RT.diaArq()>_GC_SV.pdf` e
  `Caderno_Vendedor_<GC>_<CV.diaArq(P)>_rotas.pdf`. "Imprimir" = `imprimeIframe` (`#cadImprime`, `blob:`, `visibility:
  hidden`, nunca `display:none`; `contentWindow.print()`; fica até a próxima impressão ou o `sai`); `semIframe()` (iOS ou
  `navigator.pdfViewerEnabled === false`) abre a aba nova NO CLIQUE; `print()` que lança ou `semIframe` = aba nova com
  `autoPrint`; aba bloqueada = `RS.salvaPdf`. **Os botões de antes (`#cadPdf`, `#cadCvPdf` + `#cadCvEsc`) NÃO mudaram**
  (com o `confirm` de sempre). `CAD.impressao` = {abre, fecha, estado, IMP} só para os testes. Testes: Parte BA do
  front.test.js (bibliotecas de mentira que guardam o HTML de cada página; espião do `print` pelo getter do
  `contentWindow`) e o bloco "Impressão por gerência com dado real" do conferencia_real.test.js (antes x depois contra
  `25aa7d6`, `REF_PRE_IMP`).
- **Aba Todos a Bordo ("Todos a Bordo 3.0", cobertura de cervejas; chave interna INCENTIVO, era "Incentivo" até
  21/10/2026)**: `M.GROUPS['INCENTIVO']` = CERVEJAS, INC HEINEKEN,
  INC EISENBAHN 600ML, INC HEINEKEN 600ML, CERVEJAS 600ML RETORNAVEL (CERVEJAS e CERVEJAS 600ML RETORNAVEL são os do ICS,
  como ARTD KO está no ICS e nos NN). As 3 chaves INC (`M.AGRUPADORES_INCENTIVO`: 'Heineken', 'Eisenbahn - 600ml',
  'Heineken - 600ml', igualdade exata após `normalizar`; '... Vr', '330ml', 'Zero', 'C/ Sol Ow' não entram) estão em
  `AGRUPADORES_COBERTURA` e em `AGRUPADORES_CONSULTA_VENDAS`, mas FORA de `AGRUPADORES_ORIGEM` (os 17: compras do mês,
  "qualquer compra hoje"/revertido da VZ, virada do mês), de ICS_GC/NOVOS_NEG/COV_GRUPO/`INDICADORES_COBERTURA` e do
  "rota tem meta" do ICS (`payload`: `tem_meta_cob`). Meta delas numa consulta À PARTE (`fontes.carregar_metas_incentivo`,
  só rota, agrupador e META_COBERTURA; `M.AGRUPADORES_METAS_INCENTIVO`): na consulta de metas de sempre (com META_VOLUME e
  META_NEG) o Datasphere dá HTTP 500 depois de ~150 s (20/10/2026); se só ela falhar, os itens ficam sem meta e o resto
  segue. **Meta AUSENTE x meta 0 (PN-50, 11/11/2026; R-INC-01, o Real segue o ICS em todos os itens de cobertura)**: rota
  SEM LINHA de meta do item na fonte = `cobertura_indisponivel()` (meta e real null); linha com META_COBERTURA 0 =
  `modelo.indicador_cobertura(0, n, cal)` (meta 0 e o Real, `unavailable` false), como os itens do ICS (antes o `if meta`
  jogava esse Real fora: em 11/11, Heineken −63 e Heineken 600ml −19 contra o SAC, A32/A35/112/121/234/R11/C28). Sem
  `rota_tem_meta` no incentivo. COBERTOS, OPORTUNIDADES_DIA e online.json (`online_ks_tt` pelo payload) nas rotas com o
  item disponível (meta > 0 ou 0); QUALQUER sem o incentivo (`payload.sem_incentivo`); `inc_da_gc` (a oculta das EV*)
  continua pedindo meta > 0.
  **O ESCOPO NÃO PRECISA DE ROTA COM META (PN-68, 24/11/2026, decisão da Karen; só front, uma linha do app.js)**:
  `rotasInc = (k, rotas) => rotas.filter(r=>temItemInc(k, r))` — caiu o portão `!rotas.some(r=>temMetaInc(k, r)) ? []`.
  Com o item DISPONÍVEL e meta 0 em todas as rotas do escopo, o card aparece com Meta 0 e o Real, como o ICS GC
  (R-INC-01) e como o total da gerência já contava (R-COB-10); a mensagem `msgSemMetaInc` ("Exclusivo portfólio Full" /
  "Sem meta") fica só para o item INDISPONÍVEL em todas elas (sem linha de meta na fonte: as BARRACUDA sem CD da
  Heineken), caso para o qual o filtro devolve `[]` sozinho. `temMetaInc` CONTINUA e segue usado em três lugares, que
  perguntam se AQUELA ROTA tem meta: a contagem "· n com meta" (cascata e Back Office), o quadrinho da ficha da busca
  ("só Full" / "sem meta") e o filtro das lojas da rede. `itensEm100` não mudou (a guarda `!(b.meta > 0)` mantém o item
  de meta 0 fora do "x / n", no numerador e no denominador), nem `INC_SO_FULL`, nem o back-end (`payload.inc_da_gc`
  continua pedindo meta > 0, então num escopo sem meta nenhuma os clientes cobertos das EV* seguem fora: consequência
  conhecida e aceita). Quem muda de tela: o card, a cascata, `cardsDaAba`, o botão Clientes e o Back Office (que troca a
  linha única com a mensagem pelas linhas com os números). Quem NÃO muda: o Resumo e a tabela de coberturas da Executiva
  (a célula dos dois precisa de Meta > 0 — `celInd` em resumo.js e `b.pct == null` em `pintaCoberturasExec` —, como em
  qualquer item do ICS GC com meta 0), a Diretoria (nenhuma célula nova no payload real), o Painel de Ritmo e o Caderno
  de Vendas (que já mostrava o Real assim). Medido no payload de 24/11 (dia útil 13 de 19): células que passam a
  aparecer 0 na Diretoria, 2 na gerência (AT: Eisenbahn 600 e Cerv. 600), 51 na supervisão (7 com Real, 47 clientes) e
  126 na rota (16 com Real, 157 clientes); as 12 células indisponíveis do nível gerência (Heineken e Heineken 600 na AP,
  AT, G3, PA, DI e GU) continuam escondidas. Testes: Parte L (a)-(f) do front.test.js (antes x depois contra `4c49a68`,
  `REF_PN68`/`FRONT_PRE_PN68`, só o app.js servido do commit antigo) e o bloco "Todos a Bordo sem meta no escopo" do
  conferencia_real.test.js (recontagem do payload, as supervisões na tela e o fecho da R-INC-01: CERVEJAS e CERVEJAS
  600ML RETORNAVEL com Meta e Real iguais no card do Todos a Bordo e no do ICS GC).
  No nó, as 3 chaves INC vêm depois dos 5 macros (`M.ORDEM_INDICADORES`) e o volume extra continua no fim.
  `validacao._incentivo`: aviso só para item sem meta em nenhuma rota da BAND (gerência BARRACUDA não avisa).
  Front (`app.js`, seção "aba Todos a Bordo"; só o texto exibido mudou, chaves INCENTIVO/INC*/INCENTIVO_ATIVO iguais):
  os 5 cards SÃO os do ICS GC (`cardIncItem` = `linha(k, agrega(rs).ind[k], rs)` com `rs = rotasInc(k, rotas)` = TODAS
  as rotas do escopo com o item disponível (`temItemInc`: meta > 0, meta 0 com o Real e a oculta das EV* com cliente
  coberto; PN-50), sem nenhum portão de meta no escopo desde a PN-68 (24/11/2026); `agrega()` soma
  também as chaves de `GROUPS.INCENTIVO`, mesma conta das coberturas):
  % = Real/Meta com a régua do ritmo, "faltam X hoje", oportunidades, caixa Online e "Meta batida!" do ICS; sem EF nem
  "real + hoje". Item INDISPONÍVEL em todas as rotas do escopo: "Exclusivo portfólio Full" (INC HEINEKEN/INC HEINEKEN
  600ML) ou "Sem meta" (`msgSemMetaInc`); com o item e meta 0 em todas elas, o card aparece com Meta 0 e o Real, `%`
  "—" e sem "Meta batida!" (PN-68, acima).
  Cascata = a do ICS com `CASC.inc` (`abreIncentivo` → `pintaCascata`: cada linha soma as rotas dela que estão no
  `rotasInc` do escopo aberto, então a rota de meta 0 aparece com Meta 0 e o Real e linhas + nota = card; `notaVirtuais(k,
  gc, inc)` e a lista de clientes por `temItemInc`; grupos sem rota que some fora; "· n com meta" conta só meta > 0).
  Botão Clientes: `temItemCli` = `temItemInc` no Todos a Bordo. A ficha da busca (quadrinho "sem meta"/"só Full") e as
  lojas da rede continuam por `temMetaInc`. Não há card "Status" (removido em 21/10/2026). Card do topo
  "x / n itens na meta" + linha "Status" (`itensEm100`/`topoItensNaMeta`/`linhaStatus`, `#stRitmo`; era "itens em
  100%" e "✓" até 09/12/2026): "-" com x < n, **"BATEU!"** (selo verde) e o `#cRitmo.stBateu` (faixa verde) com
  x = n > 0, sem a linha com n = 0; item na meta = Real >= Meta; `CONFIG.STATUS_INCLUI_ONLINE` (**true** desde
  09/12/2026) = também pela união Real ou online de hoje (`realMaisOnline`; nunca no fechamento), **só com
  `itensEm100(..., {topo:true})`** — o card do topo das abas; a Executiva (`pintaCoberturasExec`, "Todos a Bordo · x/n")
  e o `backoffice_staff.js` chamam sem `topo` e continuam só com o Real (byte a byte). A mesma linha em Novos Negócios
  (contagem e texto do "ritmo de coberturas" iguais); ICS GC e Volume sem ela. `CONFIG.INCENTIVO_ATIVO` e
  `GROUPS.INCENTIVO` no payload decidem se a aba aparece. Nos testes: `COM_ONLINE` = o config.js como está e
  `SEM_ONLINE` = com `false` (a regra de antes).
  **Selo "✓ BATEU!" por item (09/12/2026; proposta R-UI-17; só front)**: nos cards de Novos Negócios, Todos a Bordo e
  Prêmia Band (`linha(k, b, rotas, {bateu:true})`, `cardIncItem`, `cardPb`), o `SELO_BATEU` (`.acao.bateu` >
  `.bateuSelo`, `data-bateu="1"`) substitui o "faltam X hoje" / "no ritmo" com Meta > 0 e `bateuItem(b, realOnline(...))`
  (Real + online >= Meta; null = só o Real: sem online, fechamento e os itens da `CADERNO_ITENS`). ICS GC e Volume sem
  ele; nenhum número muda. CSS no fim do `app.css`, entre `/* Prêmia Band e o selo BATEU! das abas` e `/* fim da Prêmia
  Band e do selo BATEU! */` (só `.bateu*`, `.pb*`, `.stBateu`).
  Conferido em 20/10/2026 (`gerar.py --saida` fora do repo): meta e nº de rotas com meta iguais à E8c nos 5 itens
  (15.992/213, 6.273/81, 460/182, 2.871/81, 4.732/182); payload 6,54 MB; gerar.py 84 s.
- **Aba Prêmia Band (09/12/2026; chave `PREMIA`, `CONFIG.PREMIA_ATIVO`; proposta R-INC-05; README, "Aba Prêmia Band";
  só front, `app.js` seção "aba Prêmia Band")**: depois do Todos a Bordo (`index.html`: só o botão da aba). Itens =
  programa PREMIA BAND da planilha (`itensPremia()`: `CAD_PLANILHA_CV` cargo CONSULTOR + `CAD_PLANILHA` cargo SUPERVISOR,
  listas iguais; o GERENTE COMERCIAL não tem; SUCOS de volume na MISTA acrescentado à mão em 21/12/2026, pedido do
  Fernandes, e a gerência mista o mostra pelo segmento das rotas), na ordem da planilha, um card por (fonte, chave): key = a chave no 'ind'
  (KS TT) e `PB <fonte> <chave>` nos outros. KS TT = o card do ICS (`linha()`, cascata `abreIndicador`, Clientes e busca
  só com ele: `itensPremiaCli`). Itens da `CADERNO_ITENS` (`nosPb` monta nós por rota com os pares não nulos, sempre pelo
  NOME; `bPb` = `NUCLEO.agrega` com um `GROUPS` próprio, volume em VOLUME e cobertura/faturamento em ICS_GC, e
  `VOLUME_EXTRA {}`): `cardPb` com % / régua / Diferença / gap ("faltam X hoje"), faturamento em R$ (pode ser negativo,
  `fmtRs`), volume com tendência; cascata própria `abrePremia`/`pintaCascataPb` (volume e R$ até as rotas, linha de
  rota sem `data-i`; coberturas até o cliente).
  **Etapa B (KO, 09/12/2026; README, "Aba Prêmia Band"; só front)**: online, oportunidades, listas e "BATEU!" com o
  online nos itens da chave, pelo `online.json` `itensCaderno` (`icOnline`, ESPARSA) e o `COBERTOS_CADERNO` do payload:
  `onlPb(it, rotas)` (cobertura = Σ dos PVs de hoje; volume = Σ cx; faturamento = Σ R$, pode ser negativo; null sem
  `ONLINE`, sem a chave ou item fora das `IND_*`), `roPb` (a realOnline dos itens: volume/R$ = Real + online; cobertura
  = Σ por rota de Real + |pedidos de hoje fora do `COBERTOS_CADERNO`|, como a `realMaisOnline`; null no fechamento,
  sem online e, na cobertura, sem `COBERTOS_CADERNO`), `opoPb` (agenda de hoje fora do `COBERTOS_CADERNO`, o critério
  do `OPORTUNIDADES_DIA`), `caixaPbDe` (a régua da `caixaOnline`/`meioLinha` de cada medida; no R$ a meta do dia
  `mdFatPb` = (Meta − Real) ÷ (`TOTAL_DIAS_UTEIS` − `DIA_ONTEM`), crua, decisão da Karen de 09/12/2026: "meta do dia R$ X",
  verde com online >= ela, vermelha abaixo, `nd` sem online; Real >= Meta "Meta batida!"; fechamento "online hoje";
  dia não útil `rotuloSemMetaDia()`; também na cascata pelo `metricasPb.md`), `temCliPb`/`listaPb` (a `listaCobertura` com `op.cob`/`op.onl`,
  dois campos opcionais novos: sem eles, COBERTOS e `onlineIds` de sempre). Card: Diferença = (Real + online) − Meta e
  `data-onl`/`data-ro`; o % da cobertura segue Real ÷ Meta, como o ICS. Clientes: B2B clientes e Sprite Individual ao
  lado do KS TT (`itemPbCli`, `temItemCli`). Saíram `PB_CONSTR`, `.pbObs` e `.pbSemCr`. Testes: Parte PC do
  front.test.js (variantes novas `pbsemon` e `pbsab`, o sábado da meta do dia do R$, teste (7); `montaPremia(p, op, o)` monta `COBERTOS_CADERNO` e a `itensCaderno`) e a
  recontagem em `premia_invariantes.js` (`esperado` com `onl`/`ro`/`opo`, `listaPb`). `rotasPb` = TODAS as rotas do escopo
  com o item (PREMISSA: a chave não separa mista/segmentada; KS TT = ICS e somas = cartões do Caderno). "· n rotas"
  (`nRotasPb`). Topo: `itensEm100(paresPb(rotas), {topo:true})`. Aba visível com `premiaAtivo()` (itens na planilha e
  `CADERNO_ITENS`, ou fechamento: sem a chave = card "Indisponível no fechamento"). Executiva, Resumo, Ritmo e BO sem a
  Prêmia. Testes: Parte PB do front.test.js (variantes `pb`, `pbbat`, `pbsem`, `pbfech`, `pbfechsem`, `pbsemon`, `pbsab`, `montaPremia`;
  recontagem INDEPENDENTE em `frontend/tests/premia_invariantes.js`: `itensPb`, `rotasEscopo`, `esperado`, `LE_PB`,
  `compara`, `bateuCob`, `LE_BATEU`) e o bloco "Prêmia Band e o selo BATEU! com dado real" do `conferencia_real.test.js`
  (recontagem, KS TT = ICS, = Caderno de GC/SV, selo; antes x depois contra `2317f03`; larguras).
- **Cards por segmento: mista x segmentada e o "puxa a média" (KO, 09/12/2026; README, "Cards por segmento"; proposta de
  regra nova R-ESC-xx; só front, `app.js` seção "itens por segmento" e uma regra no `ritmo.js`)**: ICS GC, Novos Negócios,
  Todos a Bordo e Prêmia Band mostram os itens do programa da aba na planilha (`itensProg`, `PROG_ABA`; as duas planilhas,
  só LIDAS) no segmento da unidade (`segsUnid`): ICS GC = o da GERÊNCIA em todos os níveis; incentivos = o das ROTAS da
  unidade (ajuste 2 do #93; `segDaRota` = `escoposRota[r].segmento` → o da sv → o da gc; `segsUnidBruto`). As 7 rotas
  com segmento ≠ o da supervisão (dado de 09/12/2026): A13-A16 (MISTA na SV.AN.1), P11, R11, G11 (SEGMENTADA na
  SV.PA.1/RV.1/GU.1).
  **O SEGMENTO DECIDE SÓ A LISTA; o número do item é SEMPRE o de TODAS as rotas do escopo que têm o item** (ajuste 3 do
  #93, decisão da Karen de 09/12/2026, ACIMA dos ajustes 1 e 2: "Todos os cards do mesmo item devem bater. Mesmo as
  coberturas não sendo cobradas das segmentadas, elas são contabilizadas no total da gerência e da diretoria. Nenhum número
  deve divergir dentro do painel, em nenhuma aba."). Card pela conta de sempre (`agrega`/`rotasInc`/`rotasPb`, sem filtro
  de segmento, em qualquer aba, modo e nível); cascata, Clientes e listas de clientes = as da main (o `rotasSegItem`, o
  `segfDe` e o `CASC.segf` dos ajustes 1 e 2 SAÍRAM). Então o mesmo item (mesma chave) tem o MESMO número no ICS GC, NN,
  TaB, Prêmia (CERVEJAS/CERVEJAS 600ML do TaB = ICS, ARTD KO do NN = ICS, KS TT da Prêmia = ICS, `PB itv ...` em toda aba,
  VOL CERVEJAS do TaB segmentado = card Cervejas da Volume), nos dois modos do seletor, e = Executiva, Resumo, Back Office
  e Caderno. Invariante: `segmento_invariantes.LE_NUM` + `mesmoItem` (Parte SG (2)). `escopos` vazio = sem segmento (`temEscopos`), mesmo com o
  `escoposRota`. **ICS GC da MISTA = a lista de hoje**
  (`itensAba` devolve null: `GROUPS.ICS_GC`, byte a byte a main; o Sucos de volume da planilha não entra).
  **Seletor Mista | Segmentada** (ajuste do PR #93, decisão da Karen de 09/12/2026): no escopo ATUAL com os dois
  segmentos (`temSegB`: Diretoria "Todas" nas quatro abas; AN, AP, G1, G2, PA, RV, GU, PA+DI, GU+PO, SV.AN.1, SV.PA.1,
  SV.RV.1 e SV.GU.1 em NN, TaB e Prêmia) a aba mostra os itens de UM segmento, o escolhido (`segsUnid` com `u.atual`;
  `escSegB`, estado `SEGB` {chave, esc} por aba, padrão = `segProprio` (o da unidade: SV.AN.1 Segmentada; Diretoria,
  grupo e ICS GC Mista), zera ao mudar a `chaveSegB` = perfil + filtro e no `aplicaAcesso`); botões `#abFil .sgBox > button.sgB[data-seg]
  [aria-pressed]` no começo da faixa do filtro rápido (`segBHtml`, `trocaSegB`; setas/Home/End; CSS entre `/* Seletor
  Mista | Segmentada` e `/* fim do seletor Mista | Segmentada */`, só `.sg*`). ICS GC "Segmentada" = itens da segmentada
  com TODAS as rotas (ajuste 3). `piorSv` com o seletor: só as unidades com rotas do segmento escolhido (`segsUnidBruto`),
  medidas pela lista dele (`u.esc`), com os números de todas as rotas da unidade. Item da planilha sem rota disponível no escopo não aparece (`temRotaItem`; os de `GROUPS`
  ficam como na main). `itensAba` memoizado por escopo (`_itA`). Eisenbahn: a linha `EISENBAHN` do TaB da planilha =
  INC EISENBAHN 600ML (`EQUIV_PROG`; o TaB da mista fica com os 5).
  `itensAba(aba, u)` = a lista (null = a de antes: sem planilha, aba fora das quatro ou sem segmento); fonte `ind` = card do
  painel, `itv/itc/itf` = card da `CADERNO_ITENS` (`cardPb`); Venda Zero/Imperdoáveis ficam (`fora`). Clientes
  (`agrupadoresCli`: quais itens), selo, "x / n" (`parItem`) e quadrinhos da busca (`grupoBusca`) seguem a LISTA. Item fora do segmento não aparece. "Puxa a média" (`piorSv`): por unidade, os itens de cobertura do painel que
  a aba mostra para ela; sem nenhum com meta > 0 = fora do ranking (a AT, segmentada, no ICS GC). Ritmo (`montaRitmo`):
  coluna sem cobertura com meta > 0 (fora a VZ) fora do ranking e `icsDoGc` (página de gerência sem cobertura do ICS GC
  no segmento dela na planilha = sem "Puxando"; lê `CAD_PLANILHA` com `typeof`, a função continua pura). NÃO mudam:
  Volume, Executiva, Resumo, Prioridades, Back Office, Caderno (e, desde o ajuste 3, os números deles = os dos cards). **Testes**: Parte SG do front.test.js (`segmento_invariantes.js`, recontagem
  INDEPENDENTE, com `esc.seg` = o botão e `padrao`/`escolhido`; variante 'seg' = o 'pb' + `montaSegmento`, servida com a
  planilha do vendedor `cvSeg` (AN12 MISTA na SV.AN.1, AN22 SEGMENTADA na SV.AN.2, as rotas do ajuste 2); antes x depois contra `b5ada6c`,
  `REF_PRE_SEG`; o seletor, o teclado e a volta para Mista num teste próprio; (2) = o ajuste 3: o mesmo item com Meta,
  Real, Online e Diferença iguais na Volume e nas quatro abas, nos dois modos, e = a main `b5ada6c`; cascata = todas as
  rotas). As Partes de
  antes do segmento que testam a mecânica das abas ou comparam os cards com a Executiva/Resumo/fronts antigos (B e D foram
  ajustadas, e o (j) da AQ; L, PB, PC, V, W, X, Z, AA, AC, AF, AG, AH, AI, AK, AL, AN, AP, AT, AU, AX, AY, AZ, BA rodam com
  `comTrocaPadrao(SEM_SEG)`: o `caderno_planilha.js` servido com `"escopos": {}`, o caminho "sem segmento", byte a byte o
  de antes). A Parte R (páginas do Ritmo = `342fef3`) compara o HTML SEM a linha `rt-puxa` e lista as mudanças dela no
  log (no sintético, só as 4 páginas da AT perdem a linha). **Os antes x depois só rodam com o clone completo**
  (`git fetch --unshallow`): sem os commits de referência eles PULAM — foi assim que 16 falhas chegaram ao CI do #93.
  `premia_invariantes.esperado` ganhou `op.rotasItem`.
- **Itens próprios da GC.AT nos incentivos (17/12/2026, pedido do Fernandes; só front, `app.js` `ITENS_GC_ABA` /
  `itensGcAba`)**: no escopo da GERÊNCIA AT (Gerência sem supervisão nem rota no filtro; Diretoria com a AT no filtro) o
  Novos Negócios mostra PERFETTI TT, CAMPARI, DREHER, APEROL e ARTD KO de COBERTURA (o card do painel, fonte `ind`; saem o ARTD KO de volume e o ARTD 3 SKUS; ajuste do Fernandes no mesmo dia) e a Prêmia Band
  MONSTER, REFRI SABORES ZERO, ARTD KO e SUCOS (saem Powerade e Refri SS), no lugar da lista do segmento. Supervisão e
  rota (também pelo filtro lateral do gerente) e as outras unidades segmentadas seguem a planilha; planilha, Caderno e
  tela da rota não mudam. Os números de cada item são os de sempre (ajuste 3 do #93). Ordem: a regra do `itensAbaCalc`
  (os do `GROUPS` na posição dele). PERFETTI TT não tem meta em nenhuma rota da AT (17/12/2026): card "indisponível".
  Recontagem: `DA_GC` em `segmento_invariantes.js` (Parte SG).
- **Incentivos: marca C / V nos cards e o cliente numa linha só (KO, 10/12/2026; README, "Marca C / V e o cliente numa
  linha só"; só front, `app.js` + bloco do `app.css` entre `/* Incentivos: marca C / V` e `/* fim da marca C / V`)**:
  (1) `marcaCv(html, d)`: nas abas `ABAS_CV` (Novos Negócios, Todos a Bordo, Prêmia Band), em TODO escopo (Diretoria,
  gerências, grupos, supervisões e rotas; ajuste do mesmo dia, pedido da Karen: até então só com `temSegB()`), nos dois
  modos do seletor e também sem a planilha (os ramos `itensInc()`/`cardsDaAba` passam `{key, fonte:'ind'}`), o card ganha `span.cvM[data-cv][role=img][title][aria-label]` logo
  depois do nome no `.tit` (antes do `.pbRotas`): **C** cobertura, **V** volume, **R$** faturamento (B2B R$; PREMISSA),
  por `tipoCv` (fonte `itc`/`itv`/`itf`; `ind` por `ehVolume`) — bate com o TIPO da planilha (conferido). Aplicada em
  `cardsSegAba` (só faz algo nas `ABAS_CV`: o ICS GC passa por ali e fica igual), no Todos a Bordo e na Prêmia Band; card
  "off" também. Nenhum número muda; fora disso, HTML de sempre. (2) `itemL1(r, c, online)` (`listaL1()` = aba em
  `ABAS_CV`, lido no `listaCobertura`): as listas de cobertura que abrem dessas abas (cascata até o cliente — inclusive o
  KS TT da Prêmia e CERVEJAS do Todos a Bordo, que passam pela cascata do ICS — e o botão Clientes, inclusive `listaPb`)
  viram `div.item.l1 > div.l1N (span.nm + span.l1Id " · PV x · Segmento" + .tagOnline) + div.bd` (dias de visita,
  PREMISSA), sem a 2ª linha e sem a rota. O nome cede primeiro (`flex-shrink` 1000, mínimo 2em, reticências); PV e
  segmento só cortariam com reticências se nem assim coubessem (0 casos com dado real a 360 px); os dias quebram na
  coluna da direita (até 25%). A rota sai do PV (não se repete entre rotas): `clientes_invariantes.js` e a Parte AH a
  acham assim; a linha leva a rota só no `data-r` (fora do texto) e `cascata_invariantes.desfazL1` (dentro do `desfazCasc` e
  no `desfazL1` do topo do front.test.js, aplicado ao `innerHTML('#drw')` do lado novo) a volta à de sempre nos antes x
  depois contra fronts antigos. NÃO mudam: Base, Sem compra, listas do ICS GC, do Volume e da Venda Zero, e a lista de VOLUME (`listaVolume`,
  outro molde) mesmo quando aberta de um card de volume das abas de incentivo. **Parte N**: com `.item.l1` na gaveta, o
  novo ignora `.item.l1` e o antigo os `.item` (a mesma lista); o teste exige que isso só aconteça em NOVOS_NEG/INCENTIVO.
  Testes: Parte CV do front.test.js (variante 'seg'; marca pelo tipo da planilha, listas recontadas do roster, antes x
  depois contra `60b2966`, `REF_PRE_MARCA`, e 360/390/1000/1440 px).
- **Gavetas dos itens de VOLUME dos incentivos abrindo nos clientes (Etapa B, KO, 10/12/2026; README, "Gavetas dos itens
  de VOLUME abrindo nos clientes"; só front, `app.js` seção "clientes dos itens de VOLUME nas rotas segmentadas" + bloco do
  `app.css` entre `/* Clientes dos itens de volume nas rotas segmentadas` e `/* fim dos clientes dos itens de volume */`,
  só `.vci*`)**: na `pintaCascataPb` (cards `PB itv ...` de Novos Negócios, Todos a Bordo e Prêmia Band) a linha da rota
  abre os clientes com `temVciPb(it, rotas)` (o item pelo NOME em `VOLUME_CLIENTE_ITENS.IND_VOL` e a rota na chave = é
  segmentada; a regra de abrir é `abreCli`: cobertura com `temCliPb`, volume com `temVciPb`). `listaVolumePb(it, rotas)`
  = o molde da `listaVolume` (`.cCab.v3.vci` / `.cCli.v3.vci`, Cliente | Meta | Real | Online | Dif. Abs | %, ordem pela
  Dif, barra de dias `noDia`, `LIMITE_LISTA`) com o cliente numa linha só (`.vciN` > `.nm` + `.vciId` " · PV x ·
  Segmento"; fora do roster: "PV x" + " · fora da base da rota", só no "Todos"); `data-r/meta/real/onl/dif` exatos.
  Meta e Real = o par CRU da chave (2 casas; mostrados com 1 casa, Dif com os crus, R-QLD-15); % = (Real + online) ÷ Meta
  inteiro, "—" com meta 0; Online = `vciOnl` (`itensCaderno.volumeCliente`; null = "—" no fechamento, com `ONLINE` nulo
  — online de outro dia — e sem a sub-chave/IND_VOL). Rodapé `.vciRod[data-meta][data-real][data-onl][data-nd]` = Σ de
  TODOS os clientes (sem o filtro do dia) e `.vciNd` "Meta não distribuída por cliente: X (meta da rota M)" com
  `bPb(it, rotas).meta − ΣMeta NEG >= VCI_ND_MIN` (0,1 cx: a meta da rota tem 1 casa e a dos clientes 2; com 0,05 o R11
  Del Valle Frut real dava uma nota de arredondamento) — PREMISSA: a `listaVolume` dos macros NÃO tem rodapé nem essa
  nota (o pedido citava "a nota que a lista dos macros já usa"); ela foi criada só aqui. Rota mista/EV*: `.vciNota`
  `VCI_NOTA` ("Lista por cliente só nas rotas segmentadas.") no fim da `.cLista` do nível das rotas quando alguma linha
  de rota não abre, e no lugar da lista quando a gaveta já abre no nível do cliente (perfil Rota); **só com a chave no
  payload** (sem ela, byte a byte a main). Card, linha da rota, `metricasPb`, `resumoPb` e o botão Clientes NÃO mudam;
  os macros (VOL CERVEJAS no TaB) seguem pela `listaVolume`/`VOLUME_CLIENTE`. Testes: Parte VCI do front.test.js
  (variante 'vci' = o 'seg' + `montaVolumeClienteItens`: segmentadas = AT, SV.AN.1 sem a AN12 e a AN22; AN12 mista com
  os itens na `CADERNO_ITENS`; recontagem direto dos JSONs; antes x depois contra `cf9c334`, `REF_PRE_VCI`, com 'vci' e
  'seg'; 360/390/1000/1440 px). Com dado real (10/12/2026 14:39): 19 rotas, 266 pares rota x item das abas, Σ Real dos
  clientes = linha da rota (resíduo máx. 0,11 cx), Σ online = online da rota (15 rotas com online por cliente), 54 pares
  com meta não distribuída >= 0,1 cx (dos 266).
  **Correção do nome do cliente (KO, 10/12/2026; só a `listaVolumePb`)**: o PV do `CLIENT_ROSTER` é NÚMERO e a chave da
  `VOLUME_CLIENTE_ITENS.ROTAS[r]` é TEXTO (chave de objeto JSON); o `Map` da base era montado com `c[0]` e consultado
  com o texto, então NINGUÉM era achado e todo cliente saía "PV x · fora da base da rota" — e os chips de dia ficavam
  vazios (só o "Todos" tinha gente). Agora o `Map` usa `String(c[0])`. Era o único ponto: `vciOnl` lê o
  `volumeCliente` (chave texto) com o PV texto, a ordem desempata por `pv.localeCompare` (texto x texto) e a barra de
  dias usa o próprio `c` do roster. O teste não pegava porque o `esperado` da Parte VCI repetia o mesmo `Map` (o
  sintético já tem os tipos do real: roster número, chave texto depois do JSON). Parte VCI: (1) confere os tipos e que
  todo cliente no roster (recontado por `String(c[0])`) mostra nome e segmento, (5) chips = recontagem pelo
  `CLIENT_ROSTER`/`DIAS`, (6) antes x depois contra `db27c40` (`REF_PRE_NOME`): sem a coluna do nome, a lista é igual.
  Dado real de 10/12/2026: 589 clientes com nome x 3 fora da base (todos na A11), 303 pares rota x item com a lista
  (sem o nome) idêntica à main.
- **Front**: Diretoria: filtro "Todas as gerências" ou uma delas (`sel.dgc`, separado do `sel.gc` da Gerência; volta
  para "Todas" ao reabrir a Diretoria). Cards abrem a cascata única (`abreIndicador` → `pintaCascata`): gerências →
  supervisões → rotas → clientes; com uma gerência no filtro da Diretoria, começa nas supervisões dela
  (`ctxGerencia`), como na Gerência. Linhas com os números de `agrega()` (nada recalculado), em **ordem fixa pelo
  código** (`gruposDo`; também no fechamento): gerências na ordem de `GC_NOMES`/`GC_ATIVAS`, supervisões e rotas em
  ordem natural (`ordemNatural`: SV.G1.2 antes de SV.G1.10; `svsEmOrdem`: num grupo, gerência -> número),
  "Neutraliza" por último; virtuais e '-EV' nunca em lista (`ehVirtual` inclui `EVENTUAIS_ROTAS`); clientes de
  volume pela Dif. Abs. **"Meta batida!"** (em `caixaOnline` e `linhaGrupo`) troca o rótulo da caixa do Online e a
  deixa verde: volume (`metaBatida`) com a meta do dia do nível, já somada, <= 0 (resíduo de decimais conta como 0);
  coberturas ICS GC/Novos Negócios (`coberturaBatida`, pedido da Karen em 20/10/2026) com Real >= Meta do mês do nível
  (Meta > 0; a "meta do dia" da cobertura, gap ou fatia, nunca chega a 0 com meta). O número do online e todos os
  valores seguem iguais; metaDia > 0/null, meta 0, Venda Zero, fechamento e o Resumo de vendas como antes.
  **"Sem meta do dia" em dia não útil (31/10/2026, decisão da Karen; README, "Sem meta do dia em dia não útil"; só front)**:
  meta do dia <= 0 em dia ÚTIL = "Meta batida!"; em dia NÃO útil (`semDiaUtil()` = `!P.FECHAMENTO && P.DIA_HOJE ===
  P.DIA_ONTEM`: o calendário só iguala os dois com `eh_dia_util=False`, `calendario.montar`; o SAP não tem o dia e a meta do
  dia vem 0) o volume mostra `rotuloSemMetaDia()` ("sem meta do dia · sábado|domingo|feriado" por `diaNaoUtil()` sobre o
  `DIA_SEMANA` sem acento; sem ele, "sem meta do dia"; `rotuloSemMetaDia(true)` = forma curta) com a cor NEUTRA (`nd`) em cinco
  lugares, só com metaDia não nula: caixa Online do card (`caixaOnline`) e da cascata (`meioLinha`), `.gDia` do medidor
  (só o rótulo, sem o online desde 07/12/2026), `linhaCtHtml` (Online sem cor, tooltip "· sem meta do dia") e `textoMetaDia` ("hoje não é dia útil
  (sábado); não há meta do dia. Online de hoje: X."). `metaBatida`/`coberturaBatida` não mudam; nenhum número muda.
  **Medidor com o online em dia não útil (31/10/2026, decisão da Karen; README, "Categorias" da Executiva; só `pintaMedidores`)**:
  com `semDiaUtil()` e online (`ro != null`), `.gTend` = Real + online + `negRestante` (a Neg de hoje é zero em dia não útil;
  com a Neg Restante 0, Real + online) e o `.pill`/`data-desvio` sobre ela; `data-tend` = a Tendência mostrada (dia útil
  `b.tendencia`, vazio no fechamento). Sem online, dia útil e fechamento: a Tendência e o desvio de sempre. (Até 10/11/2026 o
  arco e o % também só contavam o online aqui; ver o bloco abaixo.)
  **Dif da meta do dia no rodapé e selo "META BATIDA!" (KO, 07/12/2026; README, "Categorias"; R-UI-11, R-EXE; só front, só o
  `pintaMedidores` e o CSS do medidor)**: o rodapé `.gDia` não repete mais o online (está na 3ª caixa do quadro). Dia útil,
  `metaDia` > 0 e online: "meta do dia X · dif <b>±Y</b>", Y = `onl − b.metaDia` crus, `fmt0` só no fim (R-QLD-15), "+"/"−"
  (U+2212, o do desvio da Executiva) e "0" sem sinal; `.gDia.ok` (`--verdeE`) com online >= meta do dia e `.gDia.no`
  (`--vermelho2`) abaixo, pelo valor CRU (−0,3 = "dif 0" vermelho); `title` "meta do dia X · online Y" e um `.sr-only`
  " (online Y)" (os leitores tiram o `.sr-only` do texto visível). `metaBatida` = "meta do dia batida" `.ok` (title com o online
  quando há); sem ONLINE = "meta do dia X · sem online" neutro (nunca dif com online 0); `semDiaUtil()` = só
  `rotuloSemMetaDia()`, neutro, sem title; `metaDia` nula = "meta do dia —"; fechamento sem a linha. `.gFalta` com base >=
  Meta: `<div class="gFalta ok gBat"><span class="gSelo" data-fit="" data-fit-min="9">META BATIDA!</span><small data-fit=""
  data-fit-min="7">+X acima da meta</small></div>` (pílula `--menta`/`--verdeE`, 800, `--fs-ex-bloco`; o "+X" numa linha só);
  abaixo da meta, o "faltam" de sempre. `.gauges:has(.gBat) .gFalta` reserva a altura do selo, para o quadro ficar na mesma
  linha nos cinco (sem selo no bloco, o layout é o de antes). CSS entre "Dif da meta do dia e selo META BATIDA! do medidor" e
  "fim da dif da meta do dia" (não tirar esses comentários). Antes x depois: `desfazDif` (executiva_invariantes.js; `DIA_MED`/
  `FALTA_MED`) põe as duas linhas como marcador neutro nos DOIS lados e é chamada no fim da `desfazMed` (então todo antes x
  depois que já passava por ela a aplica); `TEXTOS_TELA_PAGINA` e o `NORMALIZA_SEMDIA` da conferência fazem o mesmo; a conta é
  conferida em `confereExecutiva` (dif e cor contra o agrega; online pela caixa Online do quadro, `mr[2]`, no lugar do "online Y"
  que era lido no rodapé) e no `categoria_invariantes.js` (online do total x caixa Online). Testes: Parte AZ (variantes 'vol5',
  'util0', 'sab', 'vol5fech', 'grupo', 'grande'; antes x depois contra `a385ce6`, `REF_PRE_DIF`) e o bloco "Medidor: Dif da
  meta do dia e selo META BATIDA!" do `conferencia_real.test.js` (recontagem independente só dos JSONs em BAND, cada gerência,
  cada grupo e a 1ª supervisão de cada gerência; antes x depois; larguras). Achado com dado real: a 390 px o "faltam X para a
  meta" de 7 dígitos quebra em duas linhas num medidor e não no vizinho e desalinha o quadro em 13 px (BAND, PA+DI) — JÁ
  acontecia na main; a conferência exige só que nenhuma fileira piore e lista esses casos. **O Resumo do Back Office para staff
  muda junto, de propósito**: os medidores dele SÃO os da Executiva (`pintaMedidores` copiado; a Parte AT (10) exige o mesmo
  HTML), então o rodapé e o selo aparecem lá também; o antes x depois da Parte AW (6) passa o Resumo do BO por `desfazDif`.
  **Medidor com Real + Online em qualquer dia e quadro Meta | Real | Online (10/11/2026, decisões da Karen; README, "Categorias";
  só front, Parte AN)**: em `pintaMedidores`, `v` (arco) = `base / b.meta` e o `.gPct` = `pctBR(base / b.meta * 100, 1)` (UMA casa,
  pt-BR; nunca `toFixed`) com o `small` "Real + Online" (`ro != null`) ou "real" (sem online: fechamento ou sem online.json, base =
  Real); `b.pctReal` não é mais usado ali e o `sdu` só decide `tend`/`d`. `data-pct` no `.gCard` (entre `data-online` e
  `data-tend`) = `base / b.meta` exato. `.gMR` com três caixas Meta | Real (faturado) | Online (`onl`; "—" sem online), cada `b`
  com `data-fit`.
  **TRÊS CAIXAS LADO A LADO EM QUALQUER LARGURA** (12/11/2026; a decisão da Karen de 10/11 era "quadro com três caixas", e o
  `@container (max-width:179.98px)` que entre 10 e 12/11 virava as três em linhas no medidor estreito não tinha sido pedido:
  saiu inteiro, com o `.gCard{container-type:inline-size}`; o único `@container` que fica no app.css é o do `.rsBox` do Resumo).
  Para o maior número caber: `.gMR>div{padding:7px 0}` (sem padding lateral) e `data-fit-min="7"` nos TRÊS `<b>` do quadro
  (era 9; o `.gTend` segue em 10, e os `div.nums` com mínimo 8 não são `<b data-fit="">`: a forma
  `<b data-fit="" data-fit-min="7|8|9">` é exclusiva do quadro). Medido em 12/11/2026 com o payload real, 15 larguras
  (1920 a 360) x painel aberto e recolhido x Diretoria e G1 x 5 categorias: "5.949.999" (Meta de Refrigerantes da BAND) mede
  45,6 px na fonte 9 e 40,5 px na 8; a caixa mais estreita tem 42,0 px (janela de 360 px) e a seguinte 47,3 px (1200 px com o
  painel aberto). Com padding 4 ou mínimo 9 o número corta; só padding 0 + mínimo <= 8 passa.
  **O mínimo 7 é PISO DE SEGURANÇA, não a fonte de trabalho** (decisão da Karen, 12/11/2026): serve para um número de 10
  caracteres, que só aparece na variante sintética 'grande' (volumes x600: "58.620.000" = 46 px na fonte 8 contra uma caixa
  de 41-42 px a 360 px; precisa de 7 px). O maior número REAL de hoje tem 9 caracteres ("5.949.999") e, no payload real, o
  menor valor que o `encaixa()` chega a aplicar nas 60 combinações (15 larguras x painel aberto/recolhido x Diretoria e G1)
  é **8 px, a 360 px na Diretoria** — nunca 7. O `conferencia_real.test.js` trava isso (`PISO_REAL` = 8) e imprime a tabela
  de menor fonte por largura, painel e escopo; se um dia aparecer 7 px com dado real, a decisão tem de ser revista.
  A largura das caixas também muda ao
  recolher/abrir o painel (sem resize da janela), então um `ResizeObserver` no `#exGauges` (só a largura, `encaixa` no próximo
  quadro) mede de novo os números. O trecho do quadro no
  app.css fica entre "Quadro Meta | Real | Online do medidor" e "fim do quadro Meta | Real | Online" (não tirar esses comentários):
  a Parte AK o acrescenta ao CSS do `b83a341` (`QUADRO_MED_CSS`). A casa decimal é só do medidor (cards, cascata, gaveta, Resumo, Ritmo inteiros). Os
  antes x depois contra a main anterior desfazem só isso com `desfazMed` (executiva_invariantes.js: arco, `.gPct`, `data-pct`, 3ª
  caixa e a coluna `.ctRo` da gaveta, pelos `data-*` do próprio `.gCard`; e, nos `<b data-fit="" data-fit-min="8|9">` do quadro
  — só o quadro usa essa forma —, o `font-size` que o `encaixa()` grava e o próprio mínimo, normalizado para o "9" de antes
  (`B_QUADRO`/`MIN_QUADRO`): a largura dos números mudou, então o lado de antes
  comparado cru passa por ela também), chamada no início do `desfazFalta` e do `desfazAE` (rotulos_invariantes.js); em texto, o
  `TEXTOS_TELA_PAGINA` faz o mesmo no DOM; `confereEvolucao` lê só as duas primeiras caixas (Meta, Real); `REF_PRE_MEDRO` =
  `ac94f8b`. Os antes x depois que comparam o `#exec` com fronts antigos tiram o `data-tend` (`desfazFalta`,
  `desfazAE`). As três caixas lado a lado: Parte AN (i) (360, 390, 1200 e 1280 px, painel aberto e recolhido, sobre 'vol5' e
  'grande', com os números da variante e com tudo escalado para "5.949.999": três faixas no grid, caixas em `block`, ordem
  Meta · Real · Online, nenhum `<b>` cortado, sem rolagem lateral) e (j) (antes x depois contra `388d6e8`, `REF_PRE_3CX`: no
  `#exec` só o `data-fit-min` dos três `<b>` muda — trocado caixa por caixa dentro do `<div class="gMR">`, nunca com um
  `replace` genérico — e o resto da página byte a byte); as mesmas checagens nas invariantes de `executiva_invariantes.js`
  (`mrCols`/`mrFlex`/`mrCorte`/`mrMin`), que rodam na Parte W e, com dado real, na Diretoria e em cada gerência.
  Testes: Parte AM (sobre 'sab'/'util0'/'vol5fech'; antes x depois contra `3647363`, `REF_PRE_MED`), invariantes do
  medidor em `executiva_invariantes.js` e o "% do medidor" em `categoria_invariantes.js`; com dado real, o bloco "Medidor da
  Executiva com o online em dia não útil" do `conferencia_real.test.js` (sábado: (a) recontagem; dia útil: (b) `#exec` igual).
  Testes: Parte AL (variantes 'sab', 'dom', 'fer', 'semdsem', 'util0'; `semdia_teste.js`), as invariantes de executiva/
  cascata/categoria e, com dado real, o bloco "Sem meta do dia" do `conferencia_real.test.js` (payload de sábado `1f72a2b`:
  (a) e (b) contra `97a19db`, `REF_PRE_SEMDIA`; payload de dia útil `efb4f3a`: (c) idêntico).
  **Cascata com Dif (Real + Online) e cards com Real + online (Etapa 3 do pacote v3, 29/10/2026; README, "Cascata" e
  "Cards"; só front)**: `realOnline(k, rotas, b, onl)` é a conta ÚNICA (cards, cascata, selo): volume = `b.real` + online de
  hoje (`onl` já somado ou `onlineVol`); coberturas = `realMaisOnline` (clientes distintos no Real ou no online); null no
  fechamento, sem ONLINE, na Venda Zero e indisponível. Card (`linha()` → `linhaDif`): a
  "Diferença" é (Real + online de hoje) − Meta (pedido da Karen, 29/10/2026; antes havia uma 4ª linha "Real + online ±X", que
  saiu); com online o div leva `data-meta/real/ro` exatos (+ `data-vol` no volume); sem online (fechamento, sem ONLINE) = Real −
  Meta com o HTML de antes; a Venda Zero tem a linha própria de sempre. `difMostrada`/`sinal` só na Dif da cascata. Cascata (`linhaGrupo` → `linhaCascata` fora da VZ; a VZ fica com a linha de antes; `meioLinha` = a caixa do
  Online de sempre): Nome (+ `.cSelo` "✓ Meta batida", maiúsculas pelo CSS) | Meta · Real | % (`.cPct`: o `dir` de sempre,
  cor pelo `onPace`; "tendência"/"realizado"/"real da meta" só no celular) | Dif (`.cDif`: Real + online − Meta, "x% da meta
  com online"; "—" "sem online" / "sem online no fechamento") | Online · meta do dia; `data-onl/ro/dif/bat` exatos. Selo
  (`linhaBatida`, decisão B): Meta > 0 e (realOnline, ou Real sem ele) >= Meta.
  **Coluna "Real + Online" e rótulo "Dif" (10/11/2026; só front, nenhum número muda de valor)**: a linha ganhou a célula
  `.cRo` (6ª coluna no PC, entre a `.cEsq` e a `.cPct`) com o MESMO `ro` da `realOnline` que a Dif usa, formatado com
  `fmt0` (= o `data-ro` da linha; essa igualdade é a invariante (h) de `cascata_invariantes.js`); `ro` null (fechamento,
  sem ONLINE) = o Real faturado com o texto de apoio da Dif ("sem online" / "sem online no fechamento"), nunca "—". No
  celular NÃO há célula nova: a linha de números continua com quatro (areas `"e p d o"`) e a `.cRo` cai na faixa `"r r r r"`
  logo abaixo, com o rótulo "Real + Online" num `::before` (nunca no HTML: o número aparece uma vez só e o `textContent`
  da célula é só ele). O `.cOrd` ganhou o rótulo `<span>Real + Online</span>` entre "Meta · Real" e o `%` e o botão de
  `dif` passou de 'Dif (Real + Online)' para 'Dif'; o `.cOrdCh` do celular NÃO muda e a coluna nova NÃO é ordenável (as
  chaves seguem '', pct, dif, onl). `--casc-cols` com 6 faixas (mínimas somando 656 px com os vãos, `--casc-gap` 12 px:
  cabem nos ~687 px de conteúdo da gaveta a 1000 px com o painel lateral aberto; a do % guarda o min-content de
  "% TENDÊNCIA") e `.drw[data-casc]` com `max-width` 960 px (era 860). Venda Zero, lista de clientes de volume, cards,
  Executiva, Resumo e Painel de Ritmo não mudam. Testes: Parte AG (invariante (h), celular, larguras e antes x depois
  contra `f5f9fcc`, `REF_PRE_RO`/`CASC_INV.desfazRo`; os antes x depois contra fronts mais antigos desfazem esta etapa
  primeiro, dentro do próprio `desfazCasc`).
  Ordem: padrão = `gruposDo` (código);
  `CASC.ord` {col: ''|'pct'|'dif'|'onl', dir}, `ordenaGrupos` (valores, depois sem valor, depois "Neutraliza"/sem dados, na
  ordem do código), `ordemCascata` (cabeçalho `.cOrd` >= 1000 px; chips `.cOrdCh` < 1000), vale enquanto a gaveta estiver
  aberta (novo `CASC` ao abrir). Diretoria: `gruposDo(ctx, k, true)` (só `pintaCascata`) dá à gerência o filho `{nivel:'cli',
  chave:g, gc:g, rotas, nome}` (GC > Clientes, em todas as abas); `unidadesExec` chama sem o 3º parâmetro (Executiva com as
  supervisões). Lista de clientes de volume: Cliente | Meta | Real (`VOLUME_CLIENTE[r][pv][i][1]`, só o faturado) | Online
  (`volCliOnline`, "—" no fechamento) | Dif. Abs | % (de `blocoVolCliente`, como antes). Testes: Parte AG
  (`cascata_invariantes.js`, também na conferência com dado real; antes x depois contra `515b1e9`, `REF_PRE_CASC`); os
  antes x depois antigos desfazem o que a etapa trocou com `desfazCasc` (Diferença do card de volta a Real − Meta pelos `data-*`, cascata/lista de
  antes; nos textos, `CABECALHO` e `TEXTOS_TELA_PAGINA` fazem o mesmo) e, na
  Diretoria, conferem só o 1º nível da cascata; testes que abriam as supervisões pela linha da gerência na Diretoria usam
  o filtro de gerência (`supervisoesNaDiretoria`).
  Resumo segue o filtro (Diretoria "Todas": as 16 em faixas de 8; uma gerência: gerência + supervisões; grupo no
  Total: total + as duas; sem seletor próprio); placa ATENÇÃO só com `CONFIG.LIMIAR_ATENCAO` (null = desligada). Del Valle Frut continua fora
  da Diretoria, mesmo com uma gerência. Rodapé do painel: "Karen Oliveira - Inteligência de Mercado" (`CONFIG.CREDITOS`);
  a folha do Resumo NÃO tem assinatura (sem `.rs-rod`, na tela e no PDF; desde 21/10/2026).
  **Bloco "Todos a Bordo 3.0" do Resumo (29/10/2026; README, "Bloco Todos a Bordo 3.0 do Resumo")**: `blocos.tab` (padrão
  false), botão `[data-rsb="tab"]` nos dois `.rsChips` depois de "Novos Neg." (`hidden` no HTML; `botoes()` no início de
  `RS.pinta` mostra só com `incentivoAtivo()` e desliga o bloco sem a aba; `ligado(k)` = marcado e, no `tab`, com a aba: conta
  no "pelo menos um bloco" e no link). `soma()` ganhou `s.t[k]` = a conta do ICS (`somaCob`: Meta, Real, Online, |COBERTOS ∪
  online|) só em `rotasInc(k, rotas)` da coluna; `tabela(linhas, todas, comVz, foco0, {dado:'t', rot:rotuloInd, cols})` com as
  colunas do bloco ICS (`ics[fi].cols`); célula = `celInd` (sem rota com meta: "—"). DECISÃO DA KAREN (29/10/2026): o % é o do
  ICS no Resumo, (Real ∪ Online) / Meta, NÃO o do card da aba (Real / Meta): a invariante é Meta/Real/Online do total = card e
  % = card só quando o online não traz cliente novo. `.rs-bloco[data-bloco="tab"]` (último bloco; nome com quebra de linha:
  `td.rs-nome{white-space:normal}`, senão "Cervejas 600ml Retornável" estoura os 150 px e o `encaixaPdf` alarga o PDF);
  `RS.colunas` exposto (só leitura, testes). `.rsChips` = uma coluna por botão (`grid-auto-flow:column`; `button[hidden]`
  some); no PC (>= 1000 px) os botões têm pelo menos a largura do texto (antes, a 1000 px, ficavam com ~12 px) e, com a
  `.rsBox` (container) até 1060 px de conteúdo (ex.: 1000 e 1280 px), rótulo + botões na 1ª linha e "Gerar resumo" + "Painel de
  ritmo" juntos na 2ª (a Parte R exige os dois lado a lado); a 1440 px, uma linha como antes.
  Link `?resumo=...,tab`. Testes: Parte AF (`resumo_tab_invariantes.js`, também em `conferencia_real.test.js`, com o antes x
  depois contra o `9f82f15`, `FRONT_PRE_TAB`).
  **Painel de Ritmo em PDF** (`ritmo.js`; botão `#btnRitmo` na barra do Resumo, ao lado do "Gerar resumo de vendas"):
  SÓ DADOS REAIS (payload; nunca ONLINE nem REVERTIDO_HOJE/OPORTUNIDADE_HOJE/SEM_COMPRA_HOJE/revertidoHoje/
  oportunidadeHoje/semDadoHoje). `montaRitmo(P, escopo)` é pura (Parte R a roda em vm com getters que lançam);
  `RT.escopoRitmo()` lê o filtro: Diretoria "Todas" = {tipo:'band'} (GC + SVs de cada gerência, ordem de GC_ATIVAS,
  `confirm("Exportar N páginas?")`); gerência/grupo (Total = as duas; uma delas = só ela) = {tipo:'gc'}; supervisão no
  filtro ou perfil Supervisão = {tipo:'sv'} (filtro "Neutraliza" = a gerência); perfil Rota = null (barra oculta).
  Colunas: o nível (NUCLEO.agrega das rotas, como os cards: no GC todas as rotas, com Neutraliza/virtuais/-EV/ocultas)
  + SVs visíveis sem as ocultas (página do GC) ou rotas normais (página da SV). **Página para PROJETAR (22/12/2026, pedido do
  Fernandes)**: célula = SÓ o % (`{ok, seta, valor}`; volume pela tendência, >= 100; coberturas pelo `onPace` ou Real >=
  Meta; sem meta do dia nem "Meta batida!"); Venda Zero = o `gap` N, sem % (linha "Venda Zero a reverter"). Cabeçalho
  `pg.cab` {ate, corridos, total, ritmo} à direita ("Real até ontem: dd/mm", barra dos dias, ritmo esperado) e
  `pg.titulo` ("GC.G2 · SV.G2.1 | Gerência · mês") + `pg.puxa` ("Puxando a média para baixo: ...") à esquerda.
  `escopo.blocos` (vol ics nn tab pb; sem ele vol + ics) e `escopo.premia` (itens da Prêmia, `P_PB`/`nodoPb` pela
  `CADERNO_ITENS`) vêm do `RT.comBlocos(e)`; `RT.barraBlocos()`/`RT.alterna(k)` = a barra `#rtBarra` (`[data-rt-bl]`) da
  tela das Matinais (`telaRitmo`); os botões `#btnRitmo` e `#boRitmo` seguem no padrão. `pg.blocos` = [{k, rot, linhas,
  conta}], até `MAX_LINHAS` (17) por página, bloco sempre inteiro; o que passa vai para outra página da unidade
  (`parte/partes`). Letra pelas variáveis `--rt-h/fs/fn/fc` (nº de linhas e de colunas; o % da página da SV menor que o da GC). Nome de coluna/título:
  primeiro nome capitalizado; "ROTA SEM VENDEDOR" (qualquer caixa) ou vazio = "Sem vendedor" (supervisor e consultor). "Puxando a média": coluna com a menor
  PROPORÇÃO de coberturas no ritmo (x ÷ n; pedido do Fernandes, 22/12/2026, era a menor quantidade x: 8/10 aponta antes de 7/8; empate: mais itens fora do ritmo,
  n - x, depois o menor código; sem linha se nenhuma coluna tem cobertura ou se todas têm x = n; travado na Parte R;
  caso real: SV.PA.1 com P11 8/8, P12 8/10, P15 8/10 aponta a P12). Página 1280x720,
  html2canvas escala 1.5, JPEG 0.85, uma por vez fora da tela (`.rt-palco`), progresso no botão ("Gerando i/n");
  bibliotecas e entrega por `RS.carregaScript`/`RS.salvaPdf`; arquivo `Painel_Ritmo_<BAND|G1|IT+MO|SV.G1.1>_AAAAMMDD.pdf`,
  com a data do **PAYLOAD**, nunca a do relógio (11/11/2026; README, "Painel de Ritmo em PDF"): `diaArq()` = `P.DATA_ONTEM`
  (o último dia útil fechado, até onde vão os dados reais da página) em AAAAMMDD; sem a chave, nula ou fora do formato
  'AAAA-MM-DD', volta ao `hojeArq()` (`agoraSP`), o comportamento de antes, e nunca devolve vazio. Motivo (achado de
  10/11/2026, dado real): o painel aberto antes da 1ª rodada do dia ainda está com o payload da véspera e o PDF saía
  datado de hoje com os números de ontem. `pdf.setProperties({title})` = 'Painel de Ritmo · <nome> · dia útil
  DIA_ONTEM/TOTAL_DIAS_UTEIS' + ' · dados até dd/mm' quando há `DATA_ONTEM` (`dataCurta`, agora no escopo do arquivo,
  a MESMA do subtítulo; `montaRitmo` continua pura). `RT.diaArq` é exposto só para os testes. Números = os da main
  `342fef3` (Parte R: %, cor e contagens).
  Fechamento: botão desabilitado ("Indisponível durante o fechamento"). ~165 KB por página.
  **PDF do Resumo**: páginas = `RS.paginas(atomos, H0, altTotal)` (função pura; átomos = [cabeçalho, blocos...]
  medidos no clone do html2canvas). O cabeçalho (`.rs-cab` + `.rs-atencao`) nunca fica sozinho: é um átomo só com o
  1º `.rs-bloco` (do topo do cabeçalho à base do bloco); átomo mais alto que a página = página mais alta. Diretoria
  com Volume + ICS GC = 2 páginas (3 com Novos Negócios). Números no PDF: regras `#rsFolha.rs-pdf` no fim do
  `app.css` fixam os tamanhos (os da tela de 1000-1599 px, em qualquer aparelho) com menos folga; `encaixaPdf`
  (resumo.js) encaixa a fonte do número (`encaixa()`, mínimo 10 px) e, se ainda faltar, alarga W; `limpaPdf` desfaz.
  Nada disso muda a tela do Resumo (Parte O dos testes compara com o CSS do 2d5419a).
- **Rótulos (ajuste de 22/10/2026; README, "Rótulo Novos Negócios" e "Aba Executiva")**: só front; chaves internas, payload
  e back-end iguais. (1) O macro `VOL DEST+ART+CND` aparece como `CONFIG.ROTULO_VOLUME_NOVOS` ("Novos Negócios") em tudo:
  `rotuloFront(k, rotulo)` em config.js (único ponto; `rotuloInd` do app.js, `nome`/tabela de volume do resumo.js e `NOMES`
  do ritmo.js chamam). `CONFIG.ROTULO_VOLUME_SUB` ("Dest+Art+Cnd") só como 2ª linha `.tsub` do card da aba Volume (`linha()`,
  `CHAVE_VOLUME_NOVOS`; também no card indisponível), `--fs-card-sub` 11 px / `--fw-card-sub` 400 no escopo `.ind`,
  `--txt-apoio`; `.lista:has(.ind .tsub) .ind.vol` soma a linha à `--h-card-vol` (cards de volume iguais entre si). Fora do
  card, só o nome (Executiva, gaveta só o texto do `#dTit`, ficha da busca, Resumo/PDF, Painel de Ritmo). A aba/grupo de
  coberturas "Novos Negócios" (`NOVOS_NEG`) não muda. (2) Aba `EXEC` com o nome do perfil: `CONFIG.ABA_EXEC_NOME`
  {dir: 'Diretoria', gc: 'Gerencial' (grupo também), sv: 'Supervisão'}, `nomeAbaExec()` (sem `ACESSO`, pelo `sel.modo`);
  `render()` põe no `<span>`, `title` e `aria-label` do botão; `#abTit` = `title` da aba ativa (no EXEC também). (3) Notas
  menores: `--fs-nota` (11,5 px PC / 11 px celular; `.rodape` e `.creditos`) e `--fs-nota-mini` (9,5 px; `.legenda` da
  Executiva e `.ladoCred`), mesmas cores; nunca na gaveta, no Resumo, nos PDFs nem no Painel de Ritmo. Testes: Parte AA
  (`rotulos_invariantes.js`); os "antes x depois" antigos (Partes V, R, W, X) comparam com `igualRotulo` (nome antigo →
  novo, sem a 2ª linha); o `FRONT_ETAPA4` (config.js antigo com resumo.js/ritmo.js atuais) ganha um `rotuloFront` com o rótulo
  de antes.
- **Visual** (README, "Visual"): fonte Inter variável LOCAL em `frontend/assets/fonts/` (latin + latin-ext do
  `@fontsource-variable/inter` 5.3.0, licença `OFL.txt`; nunca CDN nem Google Fonts), `font-display: swap`, fallback
  `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`; `encaixa()` remede no `loadingdone` das fontes e o PDF
  espera `document.fonts.ready`. Números grandes em Source Serif 4 LOCAL (Etapa 2, 21/10/2026;
  `source-serif-4-latin-wght-normal.woff2`, 50 KB, `OFL-source-serif-4.txt`, mesmo unicode-range da Inter, sem preload):
  `--serif` SÓ em `.ind .big` (a `.seta` fica em `--sans`), `.obox b`, `.card .n` (também os KPIs da Executiva), `.gPct`
  (% dos medidores da Executiva; o `small` "real" em `--sans`) e `.evPA` (% do mês de referência na Evolução); nunca na
  gaveta, no Resumo, nos PDFs, no Painel de Ritmo nem na entrada. `lining-nums tabular-nums` em `.abaTopo, .card, .ind, .topo,
  .puxa, .cli, .rodape` (fora da gaveta: a Parte N compara `font-variant-numeric`). `.card .n` com `data-fit` (mín. 16,
  `data-fit-quebra`; `encaixa()` também em `.cards`); `numObox` com `data-fit=""` (parte do `--fs-online`).
  Cards `.ind`: fundo rosa/verde de sempre + faixa `border-left` 5 px `--ruim`/`--verde` (`.off` sem faixa; padding
  esquerdo = `--pad-esq` − `--faixa`); escala própria no escopo `.ind` (~12% menor, igual no PC e no celular):
  `--fs-card` 15, `--fs-valor` 11,5, `--fs-ind` 25, `--fs-legenda` 11, `--fs-acao` 12,5, `--fs-online` 19,
  `--fs-online-rot` 9,5; `--h-card-*` 136 (PC) / 134 (celular). Grade da `.lista` no PC: `repeat(auto-fill,
  minmax(340px, 1fr))` (3 colunas em 1440 px). Testes: Parte T. Escala só por variáveis de `:root` (`--fs-titulo/card/ind/valor/legenda`, celular até
  640 px; a Executiva tem `--fs-ex-*` em `:root`; a gaveta Categoria por unidade, `--cu-fs-*` no escopo `.cuGav`): não pôr tamanho de letra solto fora dela (exceções: caixas `.rs-k` do Resumo/PDF e a página `.rt-*` do Painel de Ritmo). `%` de cards e linhas
  de grupo com `data-fit=""` (parte da escala, só reduz se não couber). Vermelho só no % abaixo, na Diferença
  negativa, no "faltam" (`.acao.falta`) e em alertas; Meta/Real/apoio em `--txt`/`--txt-apoio` (AA 4,5:1); rosa e verde
  claro dos cards e o verde do ritmo não mudam. Alturas mínimas por tipo (`--h-*`, card de volume com classe `vol`).
  Cabeçalho em 390 px <= 221 px até o fim das abas (Parte M dos testes; era 295).
  **Layout (Etapa 3, 21/10/2026; README, "Layout")**: `header.topo` + `nav.barra` dentro de `<aside class="lado">`
  (sem duplicar HTML). PC (>= 1000 px): o aside é o painel lateral fixo (`--lado`: 245 px, `body.recolhido` 68 px desde a
  Etapa 7 do pacote v3, 231/64 em tela baixa; eram 272/76; só
  ícones com `title`; `#ladoMenu` recolhe; estado em `localStorage 'drotas_lado'` 'recolhido'/'aberto', try/catch, só
  conveniência); `.topo`, `.barra` e os `.hd` com `display:contents` e a ordem por `order` (logo, que é o botão, título,
  `#sub` com o escopo numa linha `.subEsc`, Filtro, selects empilhados, Painéis = abas verticais com SVG `.ico`, ativa
  em `--vermelho`, `#ritmo` = caixa de hoje, `.topoBtns` (↻ "Atualizar" e casa "Entrada", `.rotBtn`), `#ladoCred` =
  `CONFIG.CREDITOS`); `body{padding-left:var(--lado)}`, `.wrap` sem max-width; gaveta só com `left:var(--lado)` (a
  Parte N dá o mesmo `left` ao front do 0a59eb4 e compara o resto). Celular (< 1000 px): aside `display:contents` (a
  barra continua sticky), topo compacto: título + ↻ e casa; `#sub` = mês + etiqueta curta (`.tCurto` "dd/mm hh:mm"; o
  texto inteiro `.tLongo` no PC e no `title`); escopo `.subEsc` oculto só na Diretoria (`#sub.dir`: o seletor
  mostra); nos perfis travados ele fica; `#ritmo .ritCurto` "Dia útil x/n (p%) · ritmo hoje h%" (`.ritLongo` = as duas
  linhas do PC); sem a linha da marca. Escala do painel: `--fs-lado-tit/aba/sec` em `:root`. Testes: Parte U.
  **PC mais compacto e cabeçalho das abas travado (Etapa 7 do pacote v3, 30/10/2026; README, "Visual" e "Layout"; só CSS)**:
  dois blocos no fim das regras de tela do `app.css`: `@media (min-width:1000px)` = ~90% e `(min-width:1000px) and
  (max-height:820px)` = ~85% (1366x768, 1280x720); SÓ variáveis (nunca `zoom`/`transform`). Letras e espaçamentos no escopo
  `.lado, .wrap` (e `.wrap .ind`), NUNCA em `:root` (a gaveta, o Resumo/PDF, o Ritmo, a entrada, `#aviso` e `.dica` ficam fora
  dessas caixas e não mudam: Parte N intacta); em `:root` só `--h-*`, `--ritmo-*` e `--lado-aberto/recolhido` (a gaveta usa
  `--lado` só no `left`). Um 3º bloco `@media (min-width:1000px)` aplica as variáveis novas de espaçamento (`--lado-pad/gap/menu/
  tab-pad/ico/ico-w/btn-h/sel-py/ritmo-pad/sec-mt/cred-pt`, `--aba-mt/mb`, `--abcab-mb/pt/pb`, `--cards-gap`, `--card-pad`, `--ki`,
  `--ki-pos`, `--abres-col`, `--foco-pad/fi`, `--busca-pad`, `--fs-busca-in`, `--chip-pad`, `--lista-min/gap`, `--ind-pt/pb/gap/
  row-mt`, `--obox-pad`, `--exfoco-pad`, `--bloco-pad`, `--gauges-gap`, `--gcard-pad`, `--gsvg`, `--gpct-mt`, `--divs-gap`,
  `--exab-pt/pb`); abaixo de 1000 px as regras de antes ficam byte a byte (Parte AK compara os estilos computados em 360/390/999
  px com o CSS do `b83a341`, `REF_PRE_PC`). Antes → PC → PC baixo (px):

  | Variável | Antes | PC | PC baixo |
  |---|---|---|---|
  | `--fs-titulo` / `--fs-card` / `--fs-ind` | 30 / 19 / 30 | 27 / 17 / 27 | 25,5 / 16 / 25,5 |
  | `--fs-valor` / `--fs-legenda` / `--fs-nota` / `--fs-nota-mini` | 15 / 12,5 / 11,5 / 9,5 | 13,5 / 11,5 / 10,5 / 8,5 | 13 / 10,5 / 10 / 8 |
  | `--fs-lado-tit` / `-aba` / `-sec`; `--fs-busca-rot` | 22 / 14 / 10,5; 10,5 | 20 / 12,5 / 9,5; 9,5 | 18,5 / 12 / 9; 9 |
  | `--fs-ex-bloco/gtit/gpct/valor/tend` | 16/13/20/13,5/15 | 14,5/11,5/18/12/13,5 | 13,5/11/17/11,5/13 |
  | `--fs-ex-pill/rot/cel/mini/th/busca` | 12/11,5/12/10,5/10/13 | 11/10,5/11/9,5/9/12 | 10/10/10/9/8,5/11 |
  | `.ind`: `--fs-card/valor/ind/legenda/acao/online/online-rot/card-sub`, `--pad-esq` | 15/11,5/25/11/12,5/19/9,5/11, 15 | 13,5/10,5/22,5/10/11,5/17/8,5/10, 13,5 | 13/10/21/9,5/10,5/16/8/9,5, 13 |
  | `--h-card-vol` = `--h-card-cob` / `--h-kpi` | 136 / 124 | 122 / 112 | 116 / 105 |
  | `.card .st` (`--fs-st`, linha "Status") | 10 | 9 | 8,5 |
  | `--ritmo-h/w/raio` | 62/84/10 | 56/76/9 | 53/71/8,5 |
  | `--lado-aberto` / `--lado-recolhido` | 272 / 76 | 245 / 68 | 231 / 64 |
  | `--abres-col` / `--lista-min` | 260 / 340 | 234 / 340 | 221 / 310 |

  `--lista-min` fica 340 no PC comum (306-330 cortava o % de 7 dígitos em 1680-1920 px, com uma coluna a mais). Painel lateral
  sem rolagem em 1920x1080/1440x900/1366x768/1280x720, aberto e recolhido, em todos os perfis (folga mínima: grupo IT+MO em
  1280x720, ~47 px). Cabeçalho travado: no PC, fora da Executiva, `.abaTopo:not(.exec){display:contents}` e a `.abCab` sticky
  `top:0` (z 30, `--papel`, a sombra da Executiva, margem negativa `--ex-gut` = padding da `.wrap`; o espaço de antes vira
  padding + margem: `--aba-mt`/`--abcab-pt`/`--abcab-pb`/`--abcab-mb`; o `#abFil` leva o `--aba-mb`). A section continua o
  landmark "região" com o nome da aba (Chromium mantém o nó com `display:contents`; a Parte AK confere na árvore de
  acessibilidade) e a ordem não muda; sem caixa no PC, `geometria()` da Parte V usa a largura do `#abRes`. Executiva: a
  section inteira sticky, como antes. Testes atualizados só nos tamanhos (Parte T `ESCALA_IND`: 15/11,5/25/12,5/11/19/9,5 e
  padding 15 → 13,5/10,5/22,5/11,5/10/17/8,5 e 13,5 a 1440x900; Parte U `LADO_ABERTO/RECOLHIDO` 272/76 → 245/68; Parte V
  card de ritmo 260 → 234; Parte AA 2ª linha do card 11 → 10 no PC; Parte AE `.gFalta` 10,5 → 9,5 no PC; Parte AH `--fs-legenda`
  lido no escopo do botão); nos antes x depois contra fronts antigos no PC (Partes AG e AI) `semTam` tira só o `style="font-size"`
  que o `encaixa()` grava; na conferência com dado real, o `abre()` acrescenta ao CSS de todo front antigo (`troca`) o trecho do
  app.css entre "PC mais compacto" e "fim do PC mais compacto" (`ESCALA_PC_CSS`; não tirar esses dois comentários), para os
  dois fronts terem os mesmos tamanhos e o HTML continuar comparado inteiro. No front.test.js, o mesmo trecho
  (`ESCALA_PC_CSS`, `comEscalaPc`) vai no CSS dos fronts antigos dos antes x depois de HTML das Partes X (`FRONT_ETAPA5`), Z
  (`FRONT_PRE_EVO`) e AC (`FRONT_PRE_CAT`), e o teste das notas menores da Parte AA serve o app.css atual sem ele
  (`semEscalaPc`: mede só a redução da AA); antes disso esses 4 falhavam desde a Etapa 7. Novos na Parte AK.
  **Cabeçalho das abas (Etapa 4, 21/10/2026; README, "Cabeçalho das abas")**: `section#abaTopo` no lugar do `.topoGrid`:
  `.abCab` (h2 `#abTit` = `title` da aba ativa; `button#pilDia` = etiqueta do dia, `pintaEtiquetaDia`: `.pdL` "Dia útil
  DIA_HOJE de T · Semana N" no PC, `.pdC` "DIA_SEMANA · Sem. N" abaixo de 1000 px, `.pdI` "i"; `data-dica` com o dia,
  DIA_ONTEM/T (PACE_ONTEM_PCT), ritmo hoje, semana e "dias úteis pela frente, com hoje" = T − DIA_HOJE + 1, esta fora no
  fechamento), `.cards#abBase` (cBase, cSem) e `.abRes#abRes` (cRitmo | `#puxa` | `.busca`), `#cli` (ficha, fora da busca,
  logo abaixo) e `.fchips#abFil`. Os ids e números de sempre (`nBase`, `xBase`, `lSem`, `nSem`, `xSem` "sem compra hoje N",
  `nRitmo` = `x<small> / n</small>` com o className 'n ok|no', `lRitmo`, `xRitmo`, `stRitmo`); cards brancos `.card.kpi`
  (`.l` rótulo, `.ki` ícone, `.n` número, `.x` legenda; `--borda-card`, `--sombra-card`). Volume: rótulo "Categorias na
  tendência" (mesma regra). `linhaResumo()`: Base e Sem compra só com `sel.sv` (também "Neutraliza") ou `sel.rota` no modo
  'gc' (a Diretoria e a Gerência sem eles; a gaveta continua, os KPIs da Executiva a abrem); sem "puxa a média"
  (`#puxa` vazio: Rota, Todos a Bordo, todos no ritmo) o cRitmo vai para o `#abBase` (`.tres`, três cards; `.abRes.soBusca`),
  sem a Base e sem o puxa `.abRes.semPuxa`. PC: 260px | 1fr | 1.1fr; celular: `clamp(120px,38%,200px) 1fr` e a busca
  na linha de baixo. "Puxa a média" = mesmo `piorSv()`, saída `quadroPuxa(quem, p)`: `.foco.puxa` (quadro de destaque,
  `.fi` "!", `h3.t` "<Nível> que mais puxa a média para baixo", `p.s` `<b class="no">nome</b> · x de n indicadores no
  ritmo`; antes "na meta"). Filtro rápido `filtraCards()` (estado `filtroCards`, zerado em `marcaAba` ao trocar de aba;
  `.ind.filtrado` = `display:none`; chip sem card desabilitado e o escolhido sem card volta para 'todos'; `encaixa` de
  novo ao trocar). **Caixa de comentário** (reutilizar na Executiva): `ativaDica(el)` (uma vez por elemento, `WeakSet`),
  `mostraDica`/`escondeDica`, um `div.dica#dica` (role=tooltip, criado na 1ª vez, `--fs-dica` 12 px, `--carvao`, raio 9,
  `.v`/`.g` claros); mouse = `pointermove`/`pointerleave` com pointerType 'mouse' (acompanha o cursor), teclado = focus/blur
  e ESC, toque/caneta = click alterna, `pointerdown` fora e `scroll` fecham; o tipo vem do `pointerdown` (`_ponteiro`).
  Elemento aberto ganha `emFoco` (nunca `foco`: é a classe do quadro de destaque) e `aria-describedby="dica"`. Testes:
  Parte V (compara com o front do `a70a2c3` via `git show`); helpers `abreCardTopo` (gaveta Base/Sem pelo `click()` do
  elemento, também oculto), `puxaTxt` ("título: nome") e `abre(..., {toque: true})` (hasTouch, `page.tap`).
  **Aba Executiva (Etapa 5, 21/10/2026; README, "Aba Executiva")**: `.tab[data-g="EXEC"]` (primeira da barra; `aba` começa
  em 'EXEC'), `section#exec` (KPIs `.card.kpi` `#exBase/#exSem/#exVis/#exCat`, quadros `.foco` `#exFoco`/`#exDia`, blocos
  `.bloco`: `#exGauges`, o do Mapa (`#exMapa` com `table#exMapaTab`; `#exChips` + `#exDivs` só no "Abrir por" ≠ nível),
  `#exAg`/`#exAgenda`, as Coberturas (`#exCobAbas` + `table#exCob` em `.rolaX`); a `.dupla` e o `#exSemc` saíram em 07/12/2026);
  no EXEC o `#abaTopo` fica só com `.abCab` (`.abaTopo.exec`, título = nome da aba pelo perfil; era "Resumo executivo") e, desde a Etapa 5 do pacote v3, sticky com o `#exFer` ("Abrir por" e busca; abaixo) e `#lista` vazio e `hidden`
  (`linhaResumo`/`filtraCards` não rodam; `buscaCliente` sai cedo). `temExecutiva()` = `true` desde a PN-60 (16/11/2026):
  a aba existe em todo escopo, inclusive com uma rota no filtro (bloco próprio abaixo). `pintaExecutiva(rotas, {ind, tot}, visitas)`: unidades =
  `gruposDo(ctxInicial(), null)` sem `off` (`unidadesExec`, cada uma com `agrega()` próprio; `cod` = nome sem " · ...");
  total = o `agrega()` do render (`totalExec`: 'BAND' / 'GC.AT' / 'GC.IT+MO' / 'SV.AP.1' / 'Neutraliza'). Categoria em
  análise `catExec` (GROUPS.VOLUME; padrão a 1ª; `escolheCat` re-renderiza e devolve o foco). Desvio `desvioVol` =
  tendência/meta − 1 exato (fechamento: real/meta − 1), cor pelo sinal (≠ card, que arredonda); Foco = falta Meta −
  Tendência nas unidades com `pctTendencia` < 100; Meta do dia: online `onlineVol` x `metaDia`, alcançou = `metaBatida` ou
  online >= metaDia. KPIs = os números dos cards (Categorias = `ritmoGrupo(ind,'VOLUME')`, a regra do card: ok com
  x*2 >= n; Coberturas = ICS GC + Novos Negócios). Agenda (`agendaDe`): como as listas de clientes (sem virtuais/EV*,
  sem ocultas `ehOculta`) e só rotas com `SEM_COMPRA_HOJE` não nulo; pediram = SEM_COMPRA_HOJE ∩ `onlineIds(r)`
  (QUALQUER); total = gaveta Sem compra (riscados = pediram). Coberturas: `agrega().ind[k].pct` (ICS/NN), Todos a Bordo por
  `rotasInc` + `itensEm100`; células com `data-g` (o mesmo item está em dois grupos: ARTD KO; CERVEJAS e CERVEJAS 600ML
  RETORNAVEL no INCENTIVO só com as rotas com meta). Fechamento: "Realizado x Meta", `#exDia` e `#exAg` hidden. Evolução:
  ver abaixo (Etapa 8c).
  **Mapa por unidade e Coberturas por unidade (07/12/2026; README, "Aba Executiva"; só front)**: no lugar de três blocos
  ("Tendência x Meta por <nível>" = `pintaDesvios`, "Sem compra por <nível>" = `pintaSemCompraExec`/`#exSemc` e a tabela de
  coberturas com as unidades nas linhas), que SAÍRAM com o CSS deles (`.dupla`, `.exrOff`, `.tCob*`, `.hTr.so`). **Nenhum
  número novo**: cada célula é a do bloco de antes. `pintaMapa(us, tot, niv)` (modo 'nivel' do "Abrir por"): `#exTDiv` =
  "Mapa por <nível>"; `table.tMapa#exMapaTab`, `tr[data-u]` (`.tot` = total, 1ª linha; as unidades de `unidadesExec`,
  Neutraliza por último); `td[data-c="sem"]` (`data-base`/`data-sem` = `baseTotal`/`semCompra` do `agrega`, % 1 casa, sem
  cor), `td.mpCat[data-c=<k>]` dos `GROUPS.VOLUME` (`data-desvio/meta/real/tend`, `fmtDesvio(d, 1)`, `pos`/`neg`/`nd`,
  "—" e sem botão sem meta) e `td.mpCob[data-c="cob"]` (`data-x/n` = `ritmoGrupo` ICS + NN, `cobRitmo`; `pos` com x×2 ≥ n,
  a regra do card — PREMISSA). Botões `button.mpB.mpIr` (categoria: `escolheCat` + `abreCategoria`; Sem compra:
  `abreSemCompra(rotas, cod)` + o chip "Todos" — `abreSemCompra(rs, rot)` filtra o `rotasListas()` pelas rotas da unidade
  e põe " · <cod>" no título; sem parâmetro, a de sempre) e `span.mpV` (dica, `tabindex=0`). "Abrir por" ≠ nível: `#exMapa`
  hidden e o `pintaDesviosDim` de sempre no `#exDivs` (+ `#exChips`). `pintaCoberturasExec`: abas `#exCobAbas.cbAbas`
  (`.fchip[data-g][data-x][data-n][aria-pressed]`, "ICS GC · x/n", "Novos Neg. · x/n", "Todos a Bordo · x/n" com
  `incentivoAtivo()`; x/n = `ritmoGrupo`, no TaB `itensEm100` — a coluna "Status" de antes virou isso) e `table.tCobU#exCob`
  (`thead th[data-u]` = total + unidades; um `tbody[data-g]` por grupo, os outros `hidden`; `tr[data-k]` do pior para o
  melhor pelo % do total, "—" no fim; `td.ok|amb|no|nd[data-g][data-k][data-u][data-pct]` com "▼ " no vermelho; cor
  `corCob`: `onPace` verde, âmbar até `AMBAR_COB` (10) p.p. abaixo do `PACE_ONTEM_PCT`, vermelho abaixo; fechamento só
  verde/vermelho). Estado `cobAbaExec` (fica ao redesenhar). `#exAg` virou bloco solto (era a metade da `.dupla`).
  Testes: Parte AX do front.test.js (`mapa_invariantes.js`: recontagem INDEPENDENTE `esperado`/`compara`/`LE_MAPA`, e
  `LE_ANTIGO`/`comparaAntigo` = célula a célula contra o bloco antigo da main `8555620`, `REF_PRE_MAPA`) e o bloco "Mapa e
  Coberturas por unidade com dado real" do `conferencia_real.test.js` (Diretoria, as 16 gerências, IT+MO e a 1ª supervisão
  de cada: 5.050 células iguais às do bloco antigo em 07/12/2026). **Todo antes x depois do `#exec` usa `execHtml`**, que
  agora também tira dos DOIS lados os blocos trocados (`MAPA_INV.TIRA_UN`: a section do `#exTDiv`, a do `#exSemc`, a do
  `#exCob` a `.dupla` e, desde a Agenda no desenho do Mapa, a section do `#exAgenda`) e junta os espaços entre as marcas; o `semEvo`/`SEM_EVO` e o
  `TEXTOS_TELA_PAGINA` fazem o mesmo. Front antigo servido SÓ pelo `app.js` (com ou sem `app.css`) ganha no `abre()` o
  `index.html` (e o `app.css`, se não vier) da `8555620` (`comMoldePreMapa`): o app.js de antes escreve no `#exSemc`.
  **Agenda de hoje no desenho do Mapa (KO, 07/12/2026; README, "Aba Executiva"; R-EXE; só front)**: `pintaAgenda(us, tot,
  niv, ctx)` no lugar do `agendaHtml` (a lista `.hRow` ordenada por restam e o CSS `.hRow`/`.hTr`/`.hVal`/`.lg.sc|ph|jc`
  SAÍRAM). `agendaDe` NÃO mudou (também o leem o `pintaPrioExec` e o `backoffice_staff.js`). `table.tAg#exAgTab` em
  `.rolaX` (1ª coluna presa; `min-width` 560 px): `tr[data-u][data-ag][data-ja][data-sem][data-ped][data-restam][data-at]`,
  `.tot` = total na 1ª linha, depois `unidadesExec` (ordem do Mapa) com `ag > 0`, "Neutraliza" sempre por último;
  `td[data-c=ag|ja|ped|restam|at|barra]`. Atendidos = `Math.round((ja + ped) / ag * 100)`, "—" com ag 0, `.agEt.ok|amb|no|nd`
  pelo inteiro (≥ 70 / 50–69 / < 50; decisão da KO). Barra `span.agTr[role=img][tabindex=0][aria-label][data-dica]` com
  `i.ja`/`i.ped`/`i.rs` (larguras em %, ordem já comprou → pediu → restam) e `b.agMk` = marca do expediente
  (`marcaAgenda()`: (hh:mm do `ONLINE.updatedAt` − 07:30) ÷ 600 min, limitado a 0–1; null sem online e com `semDiaUtil()`;
  NUNCA o relógio). Selo `#exAgSelo` "online até hh:mm" / "sem online" (`horaAgenda()`), vazio no fechamento e na rota.
  Ordenação `agOrdExec` ('' | 'restam', fica ao redesenhar): `button.agOrd` no `th[aria-sort]` do Restam (sort estável:
  empate na ordem do Mapa). Cliques: `button.agB.agIr` no Restam e `button.agB.agNome` no nome (só com `ctx.nivel` 'gc'
  ou 'sv', isto é, gerências na Diretoria e supervisões/Neutraliza na Gerência) = `abreSemCompra(u.rotas, u.cod)` (chip
  "Hoje"; total sem filtro). O Mapa não abre o nível de baixo, então a linha usa a gaveta Sem compra (premissa do pedido).
  `index.html`: só o cabeçalho do `#exAg` (`.agCab` com `#exTAg[tabindex=-1]`, o subtítulo e `#exAgSelo`; a legenda
  estática saiu, agora `.agLeg` no `#exAgenda`). Prioridades: na caixa `semcompra` com `sc === 'Hoje'` e fora do
  fechamento, `button.prIr.prAg[data-prio-ag]` "Abrir a agenda de hoje →" (`irAgenda`: `scrollIntoView` do `#exAg` +
  foco no `#exTAg`); `prioridades.js` não mudou. CSS: bloco no fim do `app.css` entre `/* Agenda de hoje por unidade` e
  `/* fim da Agenda de hoje por unidade */` (`.tAg`, `.ag*`, `.lg.ag*` e `.prIr+.prIr`). Fechamento e escopo de rota:
  `#exAg` hidden e vazio, como antes. Testes: Parte AY do front.test.js (`agenda_invariantes.js`: recontagem INDEPENDENTE
  `esperado`/`compara`/`LE_AGENDA`; `LE_ANTIGO`/`comparaAntigo` = unidade a unidade contra a Agenda antiga da main
  `eebfd5d`, `REF_PRE_AG`; marca às 07:30/12:30/18:40 por `horaOnlineAY`; sem online `SEM_ONLINE_AY`) e o bloco "Agenda de
  hoje no desenho do Mapa com dado real" do `conferencia_real.test.js`. Os testes antigos que liam `#exAgenda .hRow`
  leem o `#exAgTab tbody tr` (mesmos `data-*`) e a caixa de comentário fica na barra (`.agTr`).
  **Aba Executiva no escopo de uma rota (PN-60, 16/11/2026; tela "Rota" mais leve desde 08/12/2026, KO; README, "Aba
  Executiva"; R-EXE-10, R-UI-16; só front)**: `temExecutiva()` = `true`. **O perfil Rota ENTRA nela** (`aplicaAcesso` →
  `marcaAba(EXEC)` para todos os perfis; até 08/12 a Rota abria no Volume); nome `CONFIG.ABA_EXEC_NOME.rota` ("Rota") com
  `ACESSO.perfil === 'rota'` ou, sem acesso, com `sel.rota`. Quem decide a tela é o ESCOPO: `escopoRota()` =
  `!acimaAtivo() && sel.modo!=='dir' && !!sel.rota` (= `ctxInicial().nivel === 'cli'`; vale pelo filtro de qualquer perfil).
  No escopo de rota `pintaExecutiva` esconde os blocos por unidade (`blocoExec`: Mapa `#exMapaTab`/`#exDivs`, `#exAg`,
  `#exCob`, HTML limpo), os 4 KPIs (`.exKpis` hidden) e os dois quadros (`.exFocos` hidden; `#exFocoTxt`/`#exDiaTxt` vazios;
  `.exFocos[hidden]{display:none!important}` porque o `.exFocos{display:grid}` venceria o hidden); `textoFoco`/`textoMetaDia`
  não têm mais ramo de rota (`fraseRota` saiu). Os medidores vêm COMPACTOS: `pintaMedidores(rotas, ind, k, compacto)` com o
  4º parâmetro só na rota (`#exGauges.rlGauges`): `.gCard.rlG` com os MESMOS `data-*` (+ `data-pct-tend`, `data-md`), % =
  (Real + Online) ÷ Meta 1 casa com "real + online", `.rlGT ok|no` com a `.rlBola` ▲/▼ (pctTendencia >= 100; dia não útil
  com online, a tendência com o online) e o % da tendência, rodapé `.gDia.rlGDia` "dia N · ±dif" (a conta e a cor do PR
  #82; `META_BATIDA` com meta do dia <= 0; `rotuloSemMetaDia()`; "dia —"; "dia N · sem online"), card sem meta "sem meta";
  sem `.gMR` nem `.gFalta`; fechamento sem seta nem rodapé. Fora da rota (`compacto` falsy) o HTML é o de sempre.
  Duas caixas montadas em JavaScript e REMOVIDAS fora da rota (`tiraRotaExec`), então em Diretoria, gerência, grupo e
  supervisão o `#exec` fica byte a byte o da main (Parte AQ (j) contra `f1565fe` e `f27ab58`): `#rlTopo.rlTopo` (1º filho
  do `#exec`, `topoRotaExec`) = `#rlTit` "Rota r · primeiro nome", `.rlSub` "sv · GC.gc · MES_LABEL", `#rlLupa` (abre e fecha
  só o campo `#exQ`: `#abaTopo.buscaAberta`, `aria-expanded`), `.rlDia` e `#rlRitmo[data-pace]` (DIA_HOJE ÷ TOTAL, title "Dia útil X de Y") + `#rlFaixa` (`#rlFVis[data-n]` =
  VISITAS_DIA.geral, abre `abreBase`; `#rlFCat[data-x][data-n]` = `ritmoGrupo` VOLUME; `#rlFCob` = ICS + NN, ok com
  x×2 >= n); e `div.exr#exRota` (`caixaRotaExec`, antes do bloco do `#exDivs`) com, nesta ordem: `exrClientesHoje`
  (`h3#exrTHoje > button#rlHojeRec[aria-expanded]` recolhe o `#rlHojeCorpo`, aberto a cada chegada, `RL.hojeFechado` não é
  guardado; `#exrHoje[data-n][data-resta]` com `.rlGr[data-g=sc|ped|jaon|ja][data-n]` (sem compra hoje sem pedido / pediu
  online / comprou + online hoje / já comprou), `button.rlCli[data-rl-pv]` com `.rlNm`, `.rlId` "PV · segmento" e a
  etiqueta `.rlEt`; o clique abre `abreFichaRota(r, pv)` = gaveta `.rlFicha` com o volume do `VOLUME_CLIENTE` + online do
  cliente, as coberturas `li.rlFc[data-k][data-st=ok|on|no|nd]` (os itens do `cobRota`) e o GDM), `exrFaltaHoje`
  (`table#exrFalta.rlFalta`, `tr[data-k][data-md][data-onl][data-falta][data-bat][data-int]`, calor `td.rlQ` com `--rl-i`,
  selo `#rlFaltaSelo`; fora no fechamento), `exrSemCompraDia` (`#exrSc .rlBar[data-d][data-n][aria-pressed]`, `.hoje`;
  `#rlScLista[data-d][data-n]`; dias do `CLIENT_ROSTER` dos PVs do `SEM_COMPRA_MES` pela regra `noDia`; Sab só com cliente ou
  hoje sábado; sem `SEM_COMPRA_MES` o bloco some), `exrCobertura` (`cobRota(r, ind)`: ICS GC, NN e Todos a Bordo
  (`temItemInc`) uma vez cada com os selos `SELO_COB`, mais a Prêmia Band de `itensPremiaRota(r)` = cargo CONSULTOR do
  `CAD_PLANILHA_CV` + TODOS do `CAD_PLANILHA`, segmento `escoposRota[r].segmento` ou `cadSegmento(gc, sv)`; item `ind` =
  `agrega` e lista = roster − cobertos (KS TT só nos 4 segmentos); item `itc` = `CADERNO_ITENS.ROTAS[r].c` e lista SÓ dos
  clientes da `CADERNO_CLIENTES` com o bit 0, com `NOTA_PB`; sem a chave, "sem lista hoje" — nunca compra inventada;
  `button.rlCob[data-k][data-fonte][data-n][data-meta][data-real][aria-pressed]`, `#rlCobDet`) e `exrVendaZero`
  (`#exrVz[data-gap]`, `#rlVzAg` = OPORTUNIDADE_HOJE, `#rlVzRev` = REVERTIDO_HOJE, chips `.rlVzD[data-d][data-n]` por dia do
  `VENDAZERO_CLIENTES` com os revertidos, `#exrVzLista`; fora no fechamento e nas Neutraliza). Estado `RL` {rota,
  hojeFechado, dia, cob, vz} zerado ao trocar de rota e no `aplicaAcesso`; `trocaRl` redesenha só o bloco e devolve o
  foco. A Evolução ganha `.rlEvo` e a linha `#rlAno` "Ano anterior: em construção" (nenhuma conta). Busca: na rota,
  `abreFichaEx` de um cliente da rota abre a `abreFichaRota`. Cabeçalho da aba na rota (09/12/2026): `cabExec` põe `.rlSemCab` no `#abaTopo`
  só com `escopoRota()` — some a linha do título (`#abTit`, `#exLupa`, `#pilDia`) e o "Abrir por"; o `#abaTopo` inteiro
  fica `display:none` e volta só com a busca aberta pelo `#rlLupa`; `modoAbrir()` = 'cli' fixo na rota. Fora da rota nada
  muda. CSS: bloco
  entre `/* ---------- Executiva no escopo de uma rota: a tela da rota` e `/* fim da tela da rota */`, só `.rl*`/`.exr*`.
  Testes: Parte AQ do front.test.js (variantes 'exrota', 'exrotafech', `montaRotaExec`; 'sab'; 'cadvend'/'semcc' com a
  planilha do vendedor de teste para a Prêmia) com a recontagem INDEPENDENTE de `frontend/tests/rota_invariantes.js`
  (`esperado(P, ON, rota, {incentivo, cv, pl})`, `le(page)`, `compara`), larguras 360-1440 nos dois fundos e o "cabe em
  390 x 700"; com dado real, o bloco "Tela da rota com dado real" do `conferencia_real.test.js` (uma rota de cada gerência
  liberada + uma Neutraliza). Medido em 08/12/2026 18:46, rota 211: ritmo 27%, 50 visitas, 4/5, 7/14; grupos 11/14/18/7;
  sem compra por dia Seg 12, Ter 25, Qua 22, Qui 18, Sex 17; Venda Zero por dia 9/19/11/11/12.
  Ajustes visuais (29/10/2026; Parte AE): `#exCob` zebrado (`tbody tr:nth-child(even)` = `--zebra` #f6f6f8, também o `th.un`
  sticky; `tr.tot` = `--zebra-tot` #e4e4e8 e negrito; hover #ececef / total #d9d9de; o painel não tem tema escuro: os dois
  fundos são só da entrada); medidor com `.gFalta` entre `.gPct` e `.gMR` ("faltam X para a meta", X = `fmt0(meta − base)`,
  `--vermelho2`; base >= Meta: `.gFalta.ok` "meta batida · +X", `--verdeE`, que virou o selo
  "META BATIDA!" em 07/12/2026 (abaixo); `--fs-ex-mini`, 700; sem a linha no `.off`) e
  `data-meta`/`data-real` exatos no `.gCard`. **Correção de 30/10/2026 (decisão da Karen)**: base = Real + online de hoje (X =
  Meta − (Real + online)), como a Diferença dos cards e o Faltam da gaveta da categoria (`pintaMedidores`: `onl` = `onlineVol(rotas, c)` uma vez
  por cartão, null no fechamento e sem ONLINE, reaproveitado na `.gDia`; `realOnline(c, rotas, b, onl)`; null = Meta − Real);
  `data-online` no `.gCard` (vazio sem online); o `.gPct` e o arco ficaram em Real ÷ Meta até 10/11/2026, quando passaram a
  usar a mesma base (bloco "Medidor com Real + Online" acima). Testes: Parte AE
  ("medidor: ... Meta - (Real + online)"), `executiva_invariantes.js` (recontagem pelo online.json, = `.gDia`, = caixa Online do
  card de Volume, = Faltam da linha de total da gaveta) e, com dado real, o antes x depois contra `1af3c6d` (`REF_PRE_FALTA`); os
  antes x depois que comparam o `#exec` inteiro com fronts antigos normalizam só a `.gFalta` e o `data-online` (`desfazFalta`,
  executiva_invariantes.js; o `desfazAE` também tira o `data-online`); rótulo `label.buscaRot` "Busca por cliente" (`--fs-busca-rot`, caixa alta,
  `--txt-apoio`) acima do `#q`, placeholder "Digite nome, código ou rede". Os "antes x depois" contra fronts antigos
  desfazem isso no atual com `desfazAE` (rotulos_invariantes.js; `igualRotulo`, `igualSemFalta`; em texto, só o "faltam X para
  a meta" do medidor: o "; faltam X para a meta." do quadro Foco já existia e fica). Na conferência com dado real, os antes x
  depois contra fronts de antes de 26/10 (`20728ac`, `7674ca2`, `ec60a88`) servem aos dois fronts o payload sem os itens do
  Todos a Bordo nas rotas ocultas das EV* (`SEM_INC_EV`; esses fronts não somam a oculta no `rotasInc`). Desvio por unidade
  (`.dRow`): coluna do valor `minmax(50px, max-content)` (46 px no PC): um valor longo (ex.: rota 151, Neutraliza G1, com
  META_VOLUME de 0,1 cx na fonte e "+28.715.800,0%" em 29/10/2026) alarga só a linha dele e a barra cede, sem rolagem lateral
  (antes, 404 px de largura na Executiva da G1 a 390 px). Dica = `ativaDica` em todo `[data-dica]` do `#exec` (linhas
  `.dRow`/`.hRow` com `tabindex=0`; fecha a aberta ao redesenhar). Celular: as 5 abas rolam de lado (`.tabs`
  overflow-x, `mostraAbaAtiva`); só a coluna `.dv.sel` com os chips. Medidores 5 colunas >= 1200 px, 3 >= 700, 2;
  tabela `min-width` 1140 px (rola dentro do bloco, 1ª coluna sticky). Escala `--fs-ex-*`. Testes: Parte W.
  **Evolução contra o mês anterior (Etapa 8c, 22/10/2026; barras pareadas desde o ajuste do mesmo dia; README, "Aba
  Executiva"; só Volume)**: `section#exEvo` (último `.bloco` do `#exec`, `hidden` sem `evolucaoAtiva()` =
  `CONFIG.EVOLUCAO_ATIVA` (true) e `P.MES_ANTERIOR`; payload sem a chave = oculto, sem erro). `pintaEvolucao(us, tot, niv)`:
  as mesmas unidades e total do Mapa por unidade; anterior = `NUCLEO.mesAnterior(P, rotas)` (soma simples dos pares de
  `MES_ANTERIOR.ROTAS` por item de `IND`; null = rota fora; o `modelo.py` não agrega essa chave, nada a espelhar); `evoDe`:
  % atual = Real/Meta do `agrega()` (exato), % anterior = Real/Meta anterior, Δ p.p. = % atual − % anterior, Δ Real = Real
  atual / Real anterior − 1 (só na dica). `#exEvLinhas`: uma `.evLin.cat` por categoria (`GROUPS.VOLUME`, `rotuloInd`;
  `role=button`, `aria-expanded`/`aria-controls`, `clicavel` → `abreEvo`, que só troca `hidden`) e logo depois a
  `.evDet#exEvDet<i>` (`hidden` fechada) com uma `.evLin.un` por unidade (Δ decrescente, "—" no fim). Linha = `.evNome`
  (`svg.evSeta` só na categoria, gira aberta) | `.evBarras` (duas `.evTr`: `i.atu` hachurada `--ruim` (sólida até
  29/10/2026; a legenda `.lg.evAtu` também), `i.ant` hachurada `--cinza-claro`; nas `.evLin.un` passo de 3 px em vez de 4; largura = mín(100, %); `::after` = marca preta de 100%) | `.evVal` (`b.evPA` % atual em `--serif`,
  `.evPB` % anterior em `--txt-apoio`; 1 casa; "—") | `.evD` (`.evDN` "▲ +x,x" / "▼ −x,x" / "0,0" / "—" e `small` "p.p.";
  `pos` `--verdeE`, `neg` `--vermelho2`, `zero`/`nd` `--txt-apoio`; sinal exato, `fmtDpp`; na dica `fmtPP`). Atributos
  `data-k/u/dpp/pct/pct-ant/real/meta/real-ant/meta-ant` e `data-dica` (`ativaDica`). Estado `evoAberto` {chave, ks}:
  `chaveEvo()` = perfil + filtro; outra chave ou `aplicaAcesso` recolhe; o render do online/payload e `escolheCat`
  mantêm. Grade: abaixo de 700 px o nome numa linha e o Δ embaixo dos valores (área "d d"); a partir de 700 px
  `150px | 1fr | 72px | 84px`, com "p.p." embaixo do Δ. Subtítulo `#exSEvo`: "% real até ontem: Outubro/26 (dia útil 14 de
  21) contra Setembro/26 no mesmo dia útil (até 21/09)." (`DIA_ONTEM`/`TOTAL_DIAS_UTEIS`, `MES_ANTERIOR.MES_LABEL`,
  `DATA_CORTE` dd/mm); limitado (`DIA_UTIL` < `DIA_ONTEM`, decisão 1): "… contra Setembro/26 inteiro (21 dias úteis, até
  30/09)."; fechamento x fechamento (decisão 2; as 7 decisões no README): "% real: Setembro/26 (fechado) contra Agosto/26
  (fechado)." Legenda `#exEvLeg` (`.lg.evAtu`/`.evAnt`/`.evCem`, a regra do Δ e "Clique ou toque numa categoria para abrir
  por <nível>"). Os chips `#exEvChips` e as colunas divergentes `.divs.ev` saíram (com o CSS deles). Testes: Parte Z
  (variantes 'evo', 'evogrupo', 'evogrande', 'evofech' e 'vol5' com `montaMesAnterior`; 'semevo' = 'exec' sem a chave; o
  sintético do back-end já traz uma MES_ANTERIOR, que `montaMesAnterior` substitui; antes x depois contra o front do
  `7674ca2`, `FRONT_PRE_EVO`) e `conferencia_real.test.js` (invariantes (a)-(f) em `frontend/tests/evolucao_invariantes.js`,
  com as categorias abertas, e o mesmo antes x depois com o payload real). `TEXTOS_TELA_PAGINA` (antes x depois da Parte AA)
  deixa o `#exEvo` fora.
  **Gaveta "Categoria por unidade" (22/10/2026; README, "Aba Executiva"; só front; em TABELA desde a Etapa 6 do pacote v3,
  30/10/2026)**: clique/Enter/Espaço no medidor (`pintaMedidores`) = `escolheCat(k)` + `abreCategoria(k)`; os chips do celular só
  escolhem; sem `comMeta` no escopo o medidor é `.off` (sem role/tabindex/clique) e a função também sai cedo; fechar não mexe em
  `catExec`. Unidades = `unidadesExec(ctxInicial())` (com `filho`), total = `agrega(rotasAtuais())`; unidade sem meta fora.
  Tabela `.ctTab` (classes novas `.ct*` dentro do `.cuGav`; `CT` = estado {k, tit, sub, nivel, linhas, tot, fech, dim, col, dir};
  `linhaCt`, `ordenaCt`, `linhaCtHtml`, `pintaTabCat`, `abreTabCat`): # | unidade | Meta | Real | Real + Online | % Real | Online |
  Faltam | Tendência (fechamento: sem a Tendência, "Online hoje", 8 colunas); sem barras nem Desvio. **Real + Online** (`.ctRo`,
  10/11/2026, decisão da Karen) = `fmt0` do MESMO `ro` do `data-ro` (`roCt`; null = o Real), `th` simples (não ordena: as chaves
  seguem pct/onl/falt/tend), linha "Real + Online" na dica logo abaixo do Real; oculta < 700 px (com ela a tabela passava da
  gaveta a 360 px); a "% Real" não muda (Real ÷ Meta). Unidade = só o código (`u.cod`;
  canal/cliente/KA com o nome) + `.ctInfo` ("N supervisões" de `infoCat`), `title` com o nome inteiro. Online = `onlineVol(rotas,
  k)` (unidade) ou Σ `volCliOnline` dos clientes (`dimDados` ganhou `onl` nas linhas e no total; `cliNeg` guarda `o`); cor
  `.ctOnl.ok/.no` só com meta do dia (`metaBatida` ou online >= metaDia), nunca em canal/cliente/KA. Faltam = Meta − (Real +
  Online) (`roCt`, `data-ro`; a Diferença dos cards, pedido da Karen de 30/10/2026; fechamento/sem ONLINE: Meta − Real) `fmt0`
  (`.ctFalt.no`) ou "+X" (`.ok`); a ordem por Faltam usa o mesmo valor. Tendência = `pctTendencia` em `--cu-esc` ("—" sem). Status `statusCat` (decisões de
  22/10: 'bat' Real >= Meta; 'tend' `pctTendencia` ARREDONDADO >= 100, fora do fechamento; 'abx') → classe `ST_CAT` na `tr`
  (faixa `inset` de `--ct-faixa` 4 px na 1ª célula visível, `.ctN` no PC, `.ctU` < 700 px; % Real em `--cu-cor`). Selo
  `.cSelo.ctSelo` ("✓" + `.ctSeloT` " Meta batida", só o "✓" < 700 px) e `tr.ctBat` (`--bat-bg`) com `linhaBatida(x, Real +
  Online)` (fechamento ou sem ONLINE: Real >= Meta); o status continua pelo Real. Total = 1ª linha do `tbody` (`.ctTot`,
  `--ct-tot` #e3e3e8, `--ct-fs-tot` 11 px, 700; código `totalExec(...).cod`, grupo "GC.IT + GC.MO"), fixa ao reordenar. Ordem
  padrão % Real (Real/Meta exato) decrescente; `.ctOrd[data-col]` pct/onl/falt/tend (1º clique −1, 2º inverte; seta ↓/↑;
  `.on` em `--vermelho2`; `aria-sort`); sem valor no fim; "Neutraliza" sempre por último; numeração `.ctN` segue a ordem.
  Subtítulo "… · N <nível> · ordenado por <% da meta|online|faltam|tendência>" (`CT_ORD`). Rodapé `.cuLeg` + `.ctRod`
  ("Clique em % Real, Online, Faltam ou Tendência para reordenar."). Zebra `--ct-zebra` #f7f7f9 (nth-child(even) do tbody),
  hover/`emFoco` `--ct-hover` #ececef. Dica (`ativaDica` em cada `tr`): Meta / Real até ontem (X%) / Real + Online / Online (· meta do dia) /
  Tendência (Y%). < 700 px: sem `.ctN`, `.ctMeta`, `.ctReal`, `.ctRo`, `.ctInfo`, `.ctSeloT`; células do corpo com
  `overflow-wrap:anywhere` (o % da meta de 0,1 cx da rota 151 quebra em vez de rolar). Canal/cliente/KA (`abreCategoriaDim`): a
  mesma tabela com "Meta NEG", tendência "—", Online sem cor, a `.cuNota`. `cartaoCat` (cartões `.cu*`) continua SÓ na ficha
  da busca (Etapa 5). Testes: Parte AC (`categoria_invariantes.js`: (a)-(g), também na conferência com dado real; antes x
  depois contra o `ec60a88`, `FRONT_PRE_CAT`) e Parte AJ.
  **Escopo do nível acima na Executiva (Etapa 6 do pacote v3, 30/10/2026; README, "Entrada com perfis" e "Aba Executiva"; só
  front)**: a entrada NÃO muda. `escopoAcima` (false; `aplicaAcesso` zera: cada entrada e reabrir começam no acesso),
  `temEscopoAcima()` (perfil Gerência ou Supervisão), `acimaAtivo()` (+ `aba===EXEC`). Lido SÓ por `rotasAtuais` (Gerência →
  `gcsComDados()` inteiras; Supervisão → `rotasDe(ACESSO.gc,'')`) e `ctxInicial` (Gerência → {nivel:'gc', nome:'Diretoria'};
  Supervisão → `ctxGerencia(ACESSO.gc)`, a gerência dela, não o grupo); `chaveEvo` ganha 'acima'. Resumo e Painel de Ritmo
  leem `sel` (não mudam); sessão guardada e `validaAcesso` também não. `pintaEscopo` (em `cabExec(true)`): `#exEsc.exEsc`
  (role=group, dois `.fchip[data-esc="0|1"]` colados, `aria-pressed`, `title` com o nome inteiro) + `span.exTraco` antes do
  `#exAbrir`; Gerência "GC.G1 | BAND" (grupo "GC.IT + GC.MO | BAND"), Supervisão "SV.G2.1 | GC.G2"; Diretoria/Rota: `hidden`.
  Celular: `#abaTopo.comEsc` põe o `#exEsc` numa linha própria (grid "tit lupa dia" / "esc" / "abr"; sem o traço); `cabExec(false)`
  tira o `comEsc` (o cabeçalho das outras abas fica byte a byte). Com o nível de cima, o "Abrir por" segue o nível ("Gerência"),
  sem a Marca (só `sel.modo==='dir'`); o filtro lateral não altera a Executiva. O nome da aba continua o do perfil. Testes:
  Parte AJ (BAND = Diretoria "Todas" e GC = Gerência pelo HTML do `#exec` e da gaveta; abas, Resumo, Ritmo e sessão no acesso).
  **Botão "Clientes" por agrupador, com busca (Etapa 4 do pacote v3, 30/10/2026; README, "Botão Clientes"; só front)**:
  `button#btnClientes.abCli` no `.abCab`, antes do `#pilDia` (ícone de pessoas, `--fs-legenda`, borda `--linha`, hover
  `--preto`; `.abCli[hidden]` = none); `render()` esconde na Executiva e sem agrupador (`agrupadoresCli()`). `abreClientes` →
  `abre()` com `.cliBusca` (`#cliQ` type=search, lupa; classe NOVA na gaveta, `--cb-fs` 13 px / 16 px <= 640 px), `#cliKs`
  (`.chips`/`.dchip` com `data-k`, um por agrupador) e `#dLista`; `pintaClientes` troca título "Clientes · rótulo", subtítulo
  "<title da aba> · resumoInd(k, agrega(rs).ind[k])" (rs = `rotasInc` no Todos a Bordo) e a lista. Agrupadores = `cardsDaAba`
  (helper tirado do `render`, mesma regra dos cards: Imperdoáveis/Venda Zero da Neutraliza/Del Valle Frut fora da Diretoria)
  sem os indisponíveis; Todos a Bordo = itens com `rotasInc`. Rotas = `rotasListas()` com `temItemCli(k, r)` (indicador da rota
  disponível; Todos a Bordo `temMetaInc`): DECISÃO DA KAREN (30/10/2026) = "só rotas com o item"; a cascata da Diretoria
  (GC > Clientes) mostra também as rotas sem o item, a da Gerência/Supervisão não. As listas são as da cascata:
  `listaVolume(k, rotas, op)`, `listaVendaZero(rotas, op)`, `listaCobertura(k, rotas, op)` com `op` opcional {chip, q, aoDia}
  (sem `op`, a cascata, byte a byte como antes): dia de partida, busca (`buscaCasa(q)`: `semAcento` do nome ou PV contém, ANTES
  do `LIMITE_LISTA`; "+ N" conta só os que casam) e quem guarda o dia (`aoDia`). Estado `CLI` {k, q, chip}: busca e dia seguem
  ao trocar de agrupador/dia; `abreClientes` zera. Venda Zero busca por `e.nome`/`e.pv`. Testes: Parte AH (+ conferencia_real).
  No payload real de 29/10: 0 PVs em mais de uma rota; 343 clientes com nome repetido na mesma rota (a conferência desempata o
  PV do volume pelo Real).
  **Cabeçalho fixo, "Abrir por" e busca da Executiva (Etapa 5 do pacote v3, 30/10/2026; README, "Aba Executiva"; só front)**:
  `cabExec(on)` (no `render`) põe o `div#exFer.exFer` (`#exAbrir.exAbrir` com os `.fchip[data-ab]` + `.exBusca`: `#exLupa`,
  `.exCampo` com `#exQ` e `#exSug.sugestoes`) no `.abCab` antes do `#pilDia` SÓ na Executiva e o tira nas outras abas (o
  cabeçalho delas fica byte a byte o de antes). `.abaTopo.exec` sticky (`top: var(--barra-h)`; PC 0), fundo `--papel`, sombra,
  margem negativa `--ex-gut`; `medeBarra()` grava `--barra-h` (altura da `.barra` sticky; 0 no PC, `display:contents`) no
  render, no resize e por `ResizeObserver`. Celular: `.abCab` em grade "tit lupa dia" / "abr abr abr" (`.exFer`/`.exBusca`
  `display:contents`); a lupa põe `.buscaAberta` no `#abaTopo` (campo na linha 2). A Parte M (até o fim da `.barra`) não muda.
  "Abrir por": `abrirPor` ('nivel' | 'canal' | 'marca' | 'cli' | 'ka'; `aplicaAcesso` volta a 'nivel'), `modoAbrir()` (marca só
  com `sel.modo==='dir'`), `pintaAbrir()` (1º botão = `NIVEL_EXEC[ctxInicial().nivel]`; `aria-pressed`). Modo 'nivel' = o desenho
  de sempre (`pintaDesvios`, `abreCategoria`, detalhe da Evolução; HTML idêntico ao da main, Parte AI (a)). Outros modos:
  `pintaDesviosDim` (título "Realizado x Meta NEG por canal", desvio = Real ÷ Meta NEG − 1, `.divs.abDim` + `.abCanal` (nome 96
  px) / `.abLista` (118 px), `.dvNota` "Meta = soma da Meta NEG dos clientes (X% da meta oficial em <categoria>)" com
  `data-oficial`/`data-meta-neg` no `.dv`, `.exNota` com a regra dos 15 e "Tendência por <canal> depende de dado novo"; linhas
  com `data-tend=""`), `abreCategoriaDim` (os cartões `cartaoCat(..., {semTend:true})`: como no fechamento, sem `.cuB2`, "Meta
  NEG", status bat/abx; `.cuNota`) e `evoDim` (só o mês atual, `x.semAnt`, `.evNota`). Marca: `AVISO_MARCA` (`.exAviso`) nos três.
  Dados: `dimDados(ab, k)` = {linhas, tot, oficial}: total = todos os clientes de `rotasVisiveis()` com bloco (`cliNeg`,
  `VOLUME_CLIENTE[r][pv][i]` = [Meta NEG, Real]); Canal = por `SEGS[c[2]]` no mesmo universo (canais com Meta NEG > 0; Σ = total);
  Clientes e Key Accounts (`gruposRede`) de `rotasListas()` (sem as ocultas), os `TOP_DIM` (15) maiores em Real com Meta NEG > 0
  (desempate: Meta, nome). DECISÕES DA KAREN (30/10/2026): ocultas (SV.G3.3) no total e no Canal, fora das listas (Clientes, KA e
  busca); total = todos os clientes. NADA de tendência estimada (D1 Meta NEG restante por cliente, D2 mês anterior por cliente e
  D4 marca dependem de dado novo). Busca: `sugereEx` (`semAcento`; KAs e clientes de `rotasListas()`, 4 KAs antes dos clientes,
  até `MAX_SUG_EX` 12; `.sugItem` + `.tagRedeSug` "Key Account") → `abreFichaEx` (`abre()`: `.fxFicha` com `.fxSec`, `cartaoCat`
  por categoria com `semTend` ou o cartão `.cuSemNeg` (faixa `--linha-forte`, "sem Meta NEG"), `tileCobCli`/`tileCobKa` nos
  `.grid13.fxCob`); `kaDoCliente`. Classes novas: `.exFer .exAbrir .exAbRot .exBusca .exLupa .exCampo .sugVazio .abDim .abCanal
  .abLista .dvNota .exNota .evNota .exAviso .cuNota .cuSemNeg .fxFicha .fxSec .fxCob`; escala `--fs-ex-busca` (13/16 px),
  `--fx-fs-sec`, `--ex-gut`. Testes: Parte AI (`dimensoes_invariantes.js`, também na conferência com dado real). Payload real de
  29/10: Meta NEG somada = 98,2/95,8/97,0/95,1/98,5% da meta oficial na Diretoria; 290 KAs (107 em mais de uma rota), nenhuma loja
  em duas.
  **Gavetas com barra de dias (Etapa 6, 21/10/2026; README, "Gavetas com barra de dias")**: o `chipsHtml`/`DIAS_CHIP` das
  coberturas e a regra única `noDia(c, chip)` (Todos; Hoje = `c[4]===1`; dia = `DIAS[c[3]].includes(chip)`: "Seg - Qui"
  aparece na Seg e na Qui; `listaCobertura` usa a mesma). `listaVolume`: barra em `#dLista` acima do `.cCab`, padrão
  'Todos' (a lista de antes; o template das linhas é o mesmo, byte a byte), "Ninguém neste filtro." com o dia vazio.
  `gavetaDias(pinta)` (barra direto no `#dCorpo`, padrão 'Hoje'; cada chip troca `dTit`, `dSub` e a lista; ao reabrir,
  o padrão) com `abreBase` (card `#cBase`, KPIs `#exBase`/`#exVis`; Hoje = `listaClientes` = CLIENTES_HOJE, "Visitas de
  hoje"; dia/Todos = `doRoster` do CLIENT_ROSTER, "Clientes da base") e `abreSemCompra` (card `#cSem`, KPI `#exSem`; Hoje
  = SEM_COMPRA_HOJE, "Sem compra hoje"; dia/Todos = `P.SEM_COMPRA_MES` pelo dia, "Sem compra"; sem a chave: só o Hoje com
  `abre()`, sem barra; sem `FONTES.venda`: o aviso de sempre). Riscado + "Venda Online" = `onlineIds(r)` (QUALQUER) via
  `itemHtml`; em nome (`porNome`); `rotasListas` (sem virtuais/EV* nem ocultas: na G3/Diretoria a lista fica abaixo do card
  exatamente pela SV.G3.3). `itensGaveta`: Hoje inteiro (como antes); dia/Todos com `CONFIG.LIMITE_LISTA` + "+ N clientes —
  filtre por rota para ver todos."; subtítulo com o total. Nenhum CSS novo. Testes: Parte X (+ conferencia_real).
  **Cascata (gaveta, `.drw` e tudo dentro) = aparência do commit 0a59eb4, só com a Inter** (o ajuste visual foi
  reprovado ali): bloco "drawer" do `app.css` copiado do 0a59eb4 (sem a serifa do `.cLin .cDir b`), cinzas antigos
  redefinidos em `.drw` (`--cinza`, `--cinza-escuro`), sem `var(--fs-*)`, alturas mínimas, `data-fit` nem `encaixa()`
  na gaveta. Não aplicar a escala/cores novas ali; se a Inter apertar uma célula, só `letter-spacing` (até -0.02em).
  Conteúdo NOVO dentro da gaveta (a "Categoria por unidade" da Executiva) só com classes novas (`.cu*`, escala e cores
  próprias); o cromo (moldura, cabeçalho, ×) é o de sempre (a Parte AC compara com o da cascata).
  EXCEÇÃO AUTORIZADA pela Karen (Etapa 3 do pacote v3, 29/10/2026; só isto): linha da cascata de todas as abas menos a
  Venda Zero (`.cLin.v3`), cabeçalho de colunas `.cOrd` (PC) / chips `.cOrdCh` (celular), selo `.cSelo` + fundo `.bat`
  (`--bat-bg`/`--bat-borda` no escopo `.drw`), lista de clientes de volume `.cCab.v3`/`.cCli.v3` e, no PC (>= 1000 px), com
  `#drw[data-casc]` (posto por `abreIndicador`/`abreIncentivo`, nunca na Venda Zero; `abre()` tira), `max-width: 860px` e
  menos padding no `.drwCab`/`.corpo`. A Parte N tira da comparação o que está dentro de `.v3` (no front de lá, as `.cLin`
  não-off, `.cCab` e `.cCli`), compara a caixa `.cMeio > *` da linha nova com a de antes, ignora no PC só esses paddings, a
  margem automática da `.drw` e o `grid-template-columns` (em px) da `.cLin.off`, e confere na Diretoria só o 1º nível.
  A Parte N dos testes compara a gaveta com o front do 0a59eb4 (`git show`) elemento a elemento. Onde o atual tem a barra
  de dias e o 0a59eb4 não (lista de volume, Base, Sem compra; Etapa 6): a marcação fora da barra = a de lá (no estado que
  ele tem) e o `#dCorpo` do atual é posto na gaveta do 0a59eb4 (nós dele devolvidos depois) para comparar o estilo de cada
  elemento, barra inclusive, com o CSS de lá; o teste exige que isso rode nas 3 listas (`espelhos`).
- **Decisões aceitas** (diferem do arquivo antigo, montado à mão): visitas de hoje pelo campo `VISITA_HOJE` do SAP.
- **Semana**: `SEMANA_NUM` conta a partir da 1ª segunda-feira do mês; dias antes dela são da última semana do mês anterior.
- **Arquivos por gerência** (Etapa A, 14/12/2026; `backend/gerador/por_gerencia.py`, README "Arquivos por gerência";
  quem lê, desde a Etapa B: o bloco "O front lê o arquivo da sua gerência", abaixo): `frontend/data/gc/` com UM `payload_<GC>.json` e UM
  `online_<GC>.json` por opção da ENTRADA (as 8 gerências sozinhas AN AP AT G1 G2 G3 RV SL e os 4 pares de
  `M.GC_GRUPOS` num arquivo só: `payload_IT-MO.json`, o `+` vira `-`), mais o `indice.json`. Motivo: hoje todo mundo
  baixa o payload inteiro (1,8 MB compactado) a cada rodada, inclusive quem só vê uma rota; o maior arquivo por
  gerência tem 222 KB compactados (AT 16 KB). **Nenhum número é recalculado**: cada arquivo é CÓPIA FILTRADA do
  payload (e do online) já montado e validado, com as MESMAS chaves, na mesma ordem e na mesma forma (o front não
  precisa de ramo novo). `payload.json`, `online.json` e `fechamentos.json` ficam byte a byte (provado com
  `--gravar-cache`/`--replay` contra a main).
  **O filtro é GENÉRICO, pela FORMA de cada chave, nunca por uma lista de nomes** (`classe()`): `rota` (chaves todas
  rotas do payload) e `gerencia`/`supervisao` (todas siglas / todas supervisões) ficam só com as do arquivo;
  `aninhada` (não é nenhuma das três e tem valor dicionário: `MES_ANTERIOR`, `PRE_VENDA`, `CADERNO_ITENS`,
  `VISITAS_DIA`, `itensCaderno`...) filtra cada valor pela mesma regra, com as chaves iguais; `global` (listas,
  números, textos, dicionário vazio ou de valores simples) é copiada como está. As rotas de cada arquivo saem de
  `DATA[gc]`, que já traz as Neutraliza, as virtuais e a oculta `<GC>-EV` — nenhuma lista nova. `GC_NOMES` é a
  ÚNICA entrada de `EXCECOES` (chave -> classe forçada + motivo): o front lista as 16 na entrada.
  **Teste-guarda** (`test_por_gerencia.TestGuarda`, a regra que vale para quem acrescentar chave no futuro): toda
  chave de topo do payload e do online tem de cair numa classe, e (G1) chave que mistura DOIS universos (uma rota e
  uma sigla) levanta `FormaDesconhecida` na hora, dizendo o nome e o que fazer; (G2) chave `global` acima de
  `LIMITE_GLOBAL_BYTES` (50 KB) — que seria copiada inteira em cada arquivo — FAZ O TESTE FALHAR. Resíduo de uma
  classe só (chave por rota com uma chave que não é rota) NÃO derruba: vale a classe, o resíduo fica fora de todos
  os arquivos e `residuos()` avisa. `M.GC_GRUPOS` **espelha `CONFIG.GC_GRUPOS`** do config.js (`TestEspelhoGrupos`
  lê o config.js e falha se divergir).
  **Gravação** (`gravar()`, chamada no fim do `gerar.py`): depois da validação e da gravação do completo; se a
  validação reprovar, nada é gravado, como hoje; só regrava o que mudou; gerência sem dados não ganha arquivo e o
  antigo dela é apagado. `--so-online`: os `payload_*` são remontados do payload PUBLICADO (saem iguais, nenhum é
  regravado) e só os 12 `online_*` e o índice mudam. Janela de recarga (`online.manter_publicado`): os `online_*`
  publicados FICAM e o índice segue com o hash deles. `--rota`: nada. **Falha ao montar ou gravar = aviso no log e a
  rodada segue com o completo; NUNCA derruba a rodada.**
  **O `indice.json` é o SELO do conjunto** (ajuste de 14/12/2026, a proteção que falta não ter em janeiro, quando
  ninguém vai olhar o log): ele é gravado POR ÚLTIMO, só depois de todos os `payload_*`/`online_*` da rodada
  estarem no disco e de `validacao.validar_por_gerencia` não achar DIVERGÊNCIA — união das rotas diferente, rota em
  dois arquivos, sha256/bytes fora do arquivo gravado, ou opção com dados sem arquivo (aviso de "arquivo maior que
  o completo" NÃO conta). **Qualquer falha APAGA o `indice.json`** (`por_gerencia.remover_indice`, chamada no
  `gravar()` e no `except` do `gerar.py`), com aviso no log ("o painel usa o arquivo completo até a próxima rodada
  boa"). Os `payload_*`/`online_*` podem ficar velhos ou pela metade: sem o selo o front da Etapa B não usa a pasta
  — é o que impede o pior caso, o painel servir calado dado da rodada anterior. O `git add frontend/data/gc` do
  workflow registra a remoção (conferido: o arquivo apagado entra como `D`). A rodada segue e o completo grava
  normalmente. `validacao.validar_por_gerencia` devolve (DIVERGÊNCIAS, avisos) e **nunca reprova a rodada**.
  `indice.json` (16,4 KB; 6,4 KB gzip): o que a ENTRADA precisa antes de escolher a gerência (`GC_NOMES`,
  `GC_ATIVAS`, a árvore `DATA` gerência > supervisão > rotas sem clientes, `NOME_SUPERVISOR`, `CONSULTOR`,
  `MES_LABEL`, `FECHAMENTO`, calendário, `updatedAt` e as listas de rotas especiais) + `ARQUIVOS` com
  `{gerencias, payload:{arquivo,bytes,sha256}, online:{...}}` por opção e `COMPLETO` com o hash dos dois arquivos
  completos (é por ele que a Etapa B sabe se o arquivo da gerência é da mesma rodada). Formato no README.
  No `atualizar-dados.yml` o `git add` inclui `frontend/data/gc` quando a pasta existe (a única linha que mudou).
  Conferência: **E21** do conferir (`--e21 PASTA`, sem rede, roda junto da `--e11`, então o workflow "Conferir
  tendência" já a traz; chamada de "E20" no pedido, mas a E20 já existia, do `VOLUME_CLIENTE_ITENS`).
  Medido em 14/12/2026 (246 rotas): a etapa custou **0,7 s** num `gerar.py` de 112 s; pasta `gc/` 7,86 MB. Os 25
  arquivos de uma rodada boa não mudaram com o selo (remontados byte a byte do mesmo payload).
- **O front lê o arquivo da sua gerência** (Etapa B, KO, 14/12/2026; só front; README "O front lê o arquivo da sua
  gerência (Etapa B)"; `app.js` seção "arquivo por gerência", `main.js`, `config.js` `GC_DIR`/`GC_INDICE`): os perfis
  Gerência, Supervisão e Rota, DEPOIS de entrar, leem `gc/indice.json` + `gc/payload_<opção>.json` +
  `gc/online_<opção>.json` (nomes pelo `ARQUIVOS[opção]` do índice; Supervisão e Rota = a opção cujo `gerencias` tem a
  gerência delas). Com acesso guardado, `iniciar` (`guardadoGc`) já abre neles, sem o completo; entrando pela caixa (o
  completo já carregado), a troca é na PRÓXIMA carga do payload. `carregaPayload(a, completo)` (a única carga do payload;
  `FONTE` = {gc: {chave, payload, online} | null, carga, band}; uma carga mais nova descarta a anterior),
  `buscaOnline` (online da fonte; o da opção que falhar = o completo), `opcaoDoIndice`, `buscaGc`, `voltaAoCompleto(fn)`.
  **Volta para o completo** (`avisaGc` = um `console.warn` "Arquivo por gerência: ...", nada na tela) sem índice (é o
  SELO: a rodada que falha o apaga), índice sem a opção, payload da opção com HTTP ≠ 200 / JSON inválido / sem a gerência
  em `DATA`, ou acesso que não vale nele (`validaAcesso`); vale até a próxima carga do payload. Ficam no COMPLETO: a
  entrada (`mostraEntrada` chama `voltaAoCompleto`, a `#carga` cobre), Diretoria e Back Office (guarda no `aplicaAcesso`),
  `?resumo=` e o **BAND** da Gerência (`pintaEscopo`: carrega payload e online completos ANTES de desenhar, `aria-busy` no
  `#exEsc`; falhou = fica na GC; `querGc` = falso com o BAND; ao voltar para a GC desenha na hora e `FONTE.band` traz o
  arquivo da opção de volta). Nenhum outro ponto lê outra gerência nesses perfis (Passo 0 do PR; o `#fgc` escondido da
  Gerência sozinha lista as outras como "sem dados", sem efeito). `atualizaPainel` recarrega os arquivos EM USO (os da
  opção e o índice; se falharem, os completos, sem "Sem conexão"). `main.js` usa `cargaPayload` (com um `app.js` antigo
  dos "antes x depois", sem `carregaPayload`, carrega o completo como antes). A fonte que muda não puxa o online na hora
  (o da outra fonte tem a gerência inteira; o próximo `puxaOnline` traz o da fonte nova). Testes: Parte GC do
  front.test.js; o `before()` grava `gc/` em todo conjunto de dados (`frontend/tests/por_gerencia_teste.py` = o
  `por_gerencia.gravar` do back-end) e `GC_TESTE=0` roda a suíte SEM a pasta (as duas têm de passar); no `abre()`,
  `nega` (404), `avisos` (console.warn), `trocaDe` (a troca de `/data/online.json`/`payload.json` vale para o arquivo por
  gerência que o substitui; o `hojeNoOnline` também) e `gc404` (o 404 de `data/gc/` não é erro do painel). Medido com
  dado real de 14/12/2026 (gzip): G2 200 KB por rodada contra 1.972 KB; AT 23; IT+MO 202; PA-DI 252.
- O gerador só grava quando o conteúdo muda (JSON compacto e determinístico) e não grava nada se `validacao.py` reprovar.
- `backend/tests/dados/*_ref.json` é uma amostra congelada do payload manual (16 rotas): não regenerar a partir de `frontend/data`.

## GitHub e segurança

- Repo `AcompanamentosRota/Desempenho_Rotas` (conta pessoal, público; remote `rotas`). Quem opera o repositório
  é a conta **AcompanamentosRota**, a **dona** do repositório, com todos os direitos — inclusive Secrets, Variables
  e a fonte do Pages. A credencial dela já está guardada na máquina. A **LuanAlves2** (tinha push, sem admin)
  não está mais em uso.
- Repo anterior: `karenoliveiragyn2-stack/desempenho` (remote `upstream`; `origin` é o fork LuanAlves2/desempenho).
  Lá o Pages já está em "GitHub Actions" e os dados se atualizam sozinhos (PRs #1-#3 aceitos até 15/10/2026).
- Commits feitos com `GITHUB_TOKEN` não disparam workflows: `atualizar-dados.yml` chama `deploy-pages.yml` via `workflow_call`.
- **"Publicar site" (`deploy-pages.yml`) tem DOIS jobs de propósito — `build` (checkout, versão do código e
  `upload-pages-artifact`) e `deploy` (só o `deploy-pages`, com o `environment: github-pages` e a saída `page_url`,
  sem checkout): não juntar de volta.** No mesmo job, o `deploy-pages@v4` roda menos de 1 s depois do upload, acha
  o artefato e o rejeita (`No artifacts named "github-pages" were found`) e falha de primeira, sem repetir; em
  24/11/2026 foram 4 de 4 rodadas falhando e o site parou de receber os dados. Com dois jobs, o intervalo passa a
  ser o do agendamento do job (dezenas de segundos).
- O defeito é o `actions/deploy-pages#451` (corrida contra a API de artefatos), sem correção oficial: nas rodadas
  em que o upload levou 2 s a publicação passou; com 1 s, falhou.
- Nunca versionar `backend/.env`. Antes de commitar, verificar que nenhum arquivo contém o client ID/secret.
- Push que mexe em `.github/workflows/` exige o escopo `workflow` no token. Sem esse escopo o push é recusado
  (`refusing to allow an OAuth App to create or update workflow ... without 'workflow' scope`); o caminho então é
  editar o arquivo pela **interface do GitHub**, que não exige escopo nenhum.
- Pendências em 16/10/2026: PR `importa-desempenho` → `main` em `AcompanamentosRota/Desempenho_Rotas` aberto
  (o `main` de lá só tinha o envio manual de 09/10, sem histórico em comum; o branch une os dois com `merge -s ours`).
  Antes do merge o dono precisa cadastrar Secrets/Variables e trocar Pages para "GitHub Actions". Depois do merge:
  rodar "Atualizar dados" manualmente uma vez, conferir o site e parar uploads manuais na raiz. Com o novo no ar,
  desligar o "Atualizar dados" do repo anterior para não consultar o Datasphere em dobro.
