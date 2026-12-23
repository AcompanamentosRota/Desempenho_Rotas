# Desempenho de Rotas · Comercial Bandeirantes

Painel de desempenho por rota (resumo Executivo, Volume, ICS GC, Novos Negócios, Todos a Bordo e Venda Zero) das 16
gerências, publicado no GitHub Pages e alimentado automaticamente pelo **SAP Datasphere** via OData.

```
desempenho/
├── frontend/                 site estático (GitHub Pages)
│   ├── index.html
│   ├── css/app.css
│   ├── js/config.js          URLs dos dados, intervalos, aviso de versão, placa ATENÇÃO, aba Todos a Bordo, linha Status, entrada (grupos, virada, hashes das senhas), MATRIZ do Back Office, CDN
│   ├── js/nucleo.js          agregação pura dos cards (sem DOM nem online; usada pelo painel e pelo Painel de Ritmo)
│   ├── js/app.js             painel (entrada por seleção, filtros, aba Executiva, cards, cascata, busca, Desempenho GDM)
│   ├── js/resumo.js          "Resumo de vendas" + PDF
│   ├── js/ritmo.js           "Painel de ritmo": PDF matinal só com dados reais
│   ├── js/resumo_vendas.js   "Resumo de vendas" novo, nas Análises e no Back Office (por pessoa, rota, consolidado) + PDF
│   ├── js/backoffice.js      Back Office: visões consolidadas por gerência e exportação para Excel
│   ├── js/main.js            carga e atualização periódica dos JSONs
│   ├── assets/ (ícones, logos da entrada; fonts/ = Inter local + OFL), manifest.webmanifest
│   ├── tests/                testes de front (Chromium headless, dado sintético; conferência da Executiva e das gavetas com dado real sob demanda)
│   └── data/payload.json, data/online.json   ← gerados pelo back-end
├── backend/                  gerador Python (roda no GitHub Actions)
│   ├── odata/                cliente OData (copiado do kit Teste_ODATA)
│   ├── gerador/              consulta, normalização, fórmulas, montagem, validação
│   ├── scripts/gerar.py      gera os JSONs
│   ├── scripts/descobrir.py  confere o mapeamento contra os dados reais
│   ├── scripts/conferir_tendencia.py  confere tendência do SAC e fechamento com os dados reais
│   ├── conferencia/sac/      tela do SAC de cada dia (refri_AAAA-MM-DD.csv) para o aceite e a seção E7
│   └── tests/                testes sem rede (unittest)
├── .github/workflows/
│   ├── atualizar-dados.yml   cron 15 min, seg-sex, 07h-18h45 (Brasília)
│   ├── deploy-pages.yml      publica frontend/ no Pages (com a versão do código: scripts/versao-front.sh)
│   ├── conferir-tendencia.yml  manual: relatório da tendência/fechamento, E9 e E10 (artifact, sem commit)
│   └── testes.yml            testes do back-end
└── index.html                redireciona links antigos para frontend/
```

## Como funciona

1. O workflow **Atualizar dados** roda a cada 15 minutos em dias úteis.
2. `backend/scripts/gerar.py` pede um token OAuth (client credentials), consulta o
   Datasphere (`DW_BND_COM_SAP`), monta `payload.json` e `online.json` e **valida**
   o resultado.
3. Se os dados mudaram, o workflow faz commit em `frontend/data/` e publica o site.
   Se a validação reprovar, nada é gravado, o site continua com a última versão boa e
   a execução aparece como falha no GitHub (com o log anexado).
3b. Depois do completo, o gerador grava **um payload e um online por gerência** em `frontend/data/gc/`, cópia
   filtrada do mesmo dado, para quem entra por Gerência, Supervisão ou Rota baixar só a sua parte (ver
   "Arquivos por gerência"). Desde a Etapa B o painel os lê nos perfis Gerência, Supervisão e Rota, com volta
   automática para o completo.
4. O navegador revalida o `online.json` a cada 5 min e o `payload.json` a cada 15 min
   (com ETag, só baixa quando mudou). Ao voltar para a aba ou reabrir o app da tela inicial, o online é
   buscado na hora e o payload também, se o último tiver mais de 15 min (no iPhone os temporizadores param
   com o app fechado).

### Versão do código e aviso de versão nova

Quem deixa o painel aberto (ou instalado na tela inicial do celular, onde não dá para puxar a tela para
atualizar) vê quando há versão nova do **código** e atualiza com um toque.

- **Versão** = hash curto (12 caracteres) do conteúdo de `frontend/` **sem `frontend/data/**` e sem
  `frontend/tests/**`** (`.github/scripts/versao-front.sh`: arquivos em ordem `LC_ALL=C`, `sha256sum` de cada um com o
  caminho relativo, `sha256sum` da lista). Não é o SHA do commit: a atualização automática de dados faz commit a cada
  15 min, mas **mudança só de dados não muda a versão e não dispara o aviso**. Os testes também ficam de fora (desde
  12/11/2026): eles não vão para o Pages, então um PR que mexe só em teste não faz a faixa "Nova versão disponível"
  aparecer para quem está com o painel aberto.
- O `deploy-pages.yml` (push em `frontend/**` e `workflow_call` do "Atualizar dados", o mesmo passo) roda
  `versao-front.sh --gravar frontend` antes de enviar o artefato do Pages: grava `frontend/versao.json`
  (`{"versao": "<hash>", "gerado": "<UTC ISO>"}`) e troca o marcador do `index.html`
  (`<meta name="versao" content="dev">`) pelo hash. Nada disso é commitado; em desenvolvimento e nos testes fica
  `"dev"`, e com `"dev"` o aviso fica desligado (nem pede o `versao.json`).
- O painel confere o `versao.json` (sem cache: `cache: 'no-store'` e `?t=` para furar o CDN) a cada atualização do
  online (5 min), ao voltar para a aba/app e no `pageshow`. Falha de rede ou 404: silêncio.
- Versão do servidor diferente da do painel: faixa discreta **acima do cabeçalho** (no PC, no alto do conteúdo, à
  direita do painel lateral), "Nova versão disponível" +
  **Atualizar** + **Depois**. "Depois" esconde a faixa daquela versão até a 1ª verificação 30 min depois
  (`CONFIG.VERSAO_ADIA_MS`); volta se a versão continuar diferente (outra versão nova aparece já). A faixa não
  aparece na tela de entrada (a checagem roda em segundo plano e ela aparece ao abrir o painel) e segue o fundo da
  entrada (preto ou branco).
- **Ícone ↻** no canto do cabeçalho (no PC, no rodapé do painel lateral), ao lado da casa, sempre visível ("Atualizar o painel"): mesma ação do
  "Atualizar" da faixa. A ação mostra "Atualizando…", baixa de novo sem o cache do navegador (`cache: 'reload'`) a
  página, CSS, JS, manifest, `versao.json` e os dois JSONs de dados e só então recarrega; se algum falhar, mostra
  "Sem conexão. Tente de novo." e não recarrega. Nenhuma chave do `localStorage` é apagada: o acesso guardado
  (`drotas_sessao`) e o fundo da entrada (`drotas_entrada`) ficam, e o painel reabre no mesmo perfil e contexto.

Fontes no Datasphere (nomes de colunas em `backend/gerador/mapeamento.py`):

| Modelo | Uso |
|---|---|
| `AM_FAT_BND_ANALISE_META` | cobertura do mês, vendas de hoje (online), volume, metas |
| `AM_BND_BASE_CLIENTE` | clientes por rota, visita de hoje, GC/supervisor/vendedor, rede |
| `AM_FAT_BND_COMODATO` | Venda Zero (equipamentos com giro zero) e equipamentos ativos |
| `AM_BND_MTR_CALENDARIO_DATA_ATUAL` | dias úteis do mês |

## Variáveis de ambiente

Os mesmos nomes valem para os dois ambientes.

| Variável | Local (`backend/.env`) | GitHub Actions |
|---|---|---|
| `DATASPHERE_TENANT_URL` | sim | Variable |
| `DATASPHERE_TOKEN_URL` | sim | Variable |
| `DATASPHERE_CLIENT_ID` | sim | **Secret** |
| `DATASPHERE_CLIENT_SECRET` | sim | **Secret** |
| `DATASPHERE_SPACE` | `DW_BND_COM_SAP` | Variable |
| `DATASPHERE_ASSET` | `AM_FAT_BND_ANALISE_META` | Variable |
| `SAIDA_DIR`, `JANELA_EXECUCAO`, `ODATA_TIMEOUT`, `ODATA_MAX_WORKERS` | opcionais | definidos no workflow |

Local: `copy backend\.env.example backend\.env` e preencha. O `.env` está no `.gitignore`.

Nuvem (uma vez). Em repositório de conta pessoal só a **dona do repositório** acessa
Settings, Secrets e Pages; colaboradores com escrita não conseguem:

```bash
gh secret set DATASPHERE_CLIENT_ID
gh secret set DATASPHERE_CLIENT_SECRET
gh variable set DATASPHERE_TENANT_URL --body "https://refrescosbandeirantes.us10.hcs.cloud.sap"
gh variable set DATASPHERE_TOKEN_URL  --body "https://refrescosbandeirantes.authentication.us10.hana.ondemand.com/oauth/token"
gh variable set DATASPHERE_SPACE      --body "DW_BND_COM_SAP"
gh variable set DATASPHERE_ASSET      --body "AM_FAT_BND_ANALISE_META"
```

Depois: **Settings → Pages → Source: GitHub Actions**.

## Rodar localmente

```bash
cd backend
python -m venv .venv && .venv\Scripts\activate      # Windows
pip install -r requirements.txt
python scripts/descobrir.py                 # confere mapeamento (relatório em saida/descoberta/)
python scripts/gerar.py --rota 111 --forcar # gera só a rota 111 em saida/rota_111/
python scripts/gerar.py --forcar            # gera tudo em ../frontend/data
python -m unittest discover -s tests -t .   # testes (sem rede)

cd ../frontend && python -m http.server 8000   # abre http://localhost:8000
```

Opções úteis do `gerar.py`: `--so-online`, `--saida DIR`, `--hoje AAAA-MM-DD` (simula a data, ex.: o
fechamento do mês; o cron não usa), `--fechamento "Setembro/26"` (só sobrepõe o rótulo da tag),
`--gravar-cache DIR` e `--replay DIR` (reprocessa respostas salvas, sem rede).

## Regras conferidas com os dados reais (13/10/2026)

- **Base de clientes**: versão corrente (`FL_CORRENTE = 'S'`) de clientes `Ativo` das gerências
  G1, G2, G3, AP e IT_MO (conferidas) e At, An, Sl, Rv, Pa_Di, Ur_Ri e Gu_Po (a confirmar). Supervisões de
  balcão (`Sv. Bl.`) e rotas eventuais (`EV*`) ficam fora, também na At. As gerências que vêm juntas na fonte
  (It_Mo, Pa_Di, Ur_Ri, Gu_Po) são separadas pelo código do supervisor. O Real de volume dos clientes que estão
  numa rota EV* entra no total da gerência deles (ver "Clientes em rotas eventuais" abaixo).
- **Cobertura**: cliente com `FX_COBERTURA_REALIZADO > 0` no agrupador (13 agrupadores do painel).
- **Online**: medidas `*_WF_ONLINE` (pedidos de hoje), só as linhas `FONTE = 'WF Online'` com
  `SITUACAO_Pedido = 'Inc. e Exp.'` **e `DATA_MOVIMENTO` depois do último dia útil fechado** (`DATA_ONTEM`;
  decisão da Karen de 04/12/2026, ver "O online só com os pedidos depois do último dia útil fechado"). Em dia
  útil, das 07:00 às 18:45, se a consulta vier sem
  nenhum cliente online (o Datasphere em recarga: 0 às 09:28 de 19/10/2026, 199 rotas às 10:13) e o
  `online.json` publicado for do mesmo dia e tiver dados, ele fica (o vazio não é gravado) e o log avisa.
- **Metas**: `META_COBERTURA_Chave_Meta_SAP` (ICS e Novos Negócios), `META_VOLUME_Chave_Meta_SAP` (meta
  de volume da rota), `META_NEG` (curva diária e meta por cliente da barra de volume) e
  `META_RECUPERAVEL_ROTA` (meta do dia do volume).
- **Venda Zero**: geladeiras `Total Ko` / Fountain em `Concluído(Contrato)` com `Giro Zero`
  (rota 111: os mesmos 67 equipamentos do painel antigo).

## Gerências e telas

16 gerências, nesta ordem em todo o painel: GC.AN · Anápolis, GC.AP · Aparecida, GC.AT · Atacados, GC.G1 · Goiânia 01,
GC.G2 · Goiânia 02, GC.G3 · Goiânia 03, GC.PA · Palmas, GC.DI · Dianópolis, GC.RV · Rio Verde, GC.SL · São Luís,
GC.GU · Gurupi, GC.PO · Porangatu, GC.IT · Itumbiara, GC.MO · Morrinhos, GC.UR · Uruaçu e GC.RI · Rialma (lista e
nomes em `backend/gerador/mapeamento.py`, `GC_NOMES`, enviados no payload). Não há visão por região.

### Entrada com perfis

> **Controle de acesso interno: a entrada só organiza o que cada perfil vê, sem usuário; pedem senha a Diretoria e o
> Back Office. NÃO é segurança — os dados estão em frontend/data/*.json e qualquer um com o endereço lê tudo. O acesso
> fica guardado no aparelho até a virada do dia (05:00, horário de Brasília) ou até clicar na casa.**

O painel abre na **entrada**, com cinco botões (o sol/lua troca só o fundo da entrada, preto ou branco, e o
aparelho guarda a escolha em `drotas_entrada`). Gerência, Supervisão e Rota abrem uma **caixa de seleção** (nada é
digitado; fecha no ×, no ESC ou clicando fora; a lista rola dentro da caixa; funciona no celular). O 5º,
**BACK OFFICE**, pede senha e depois a gerência: ver "Back Office" abaixo.

**Senha da Diretoria** (desde 22/10/2026): o botão DIRETORIA abre a mesma caixa com um campo **Senha** e o botão
**Entrar** (foco no campo; Enter confirma; ESC, ×, clique fora e "← Voltar" fecham). Valem **duas senhas**, sem
diferenciar maiúsculas de minúsculas e ignorando espaços nas pontas. Senha errada, vazia ou só com espaços: "Senha
incorreta", o campo é limpo e o foco volta nele (continua na entrada). As senhas **não ficam no repositório**: em
`frontend/js/config.js` há só os hashes (`CONFIG.DIRETORIA_SENHAS_HASH`), SHA-256 em hex minúsculo de `drotas:` + a
senha sem espaços nas pontas e em MAIÚSCULAS (UTF-8; `hashSenha` em `app.js`, com `crypto.subtle`). Para trocar uma
senha, calcule o hash dela da mesma forma e troque a linha (ex.: no console do navegador, com o painel aberto,
`await hashSenha('nova senha')`). Sem `crypto.subtle` (página aberta por um endereço não seguro, sem https) aparece
"Abra o painel pelo endereço seguro (https)" e a Diretoria não abre. **Não é segurança**: só organiza quem abre a
visão Diretoria; os dados continuam públicos em `frontend/data/*.json`. Os testes usam senhas fictícias
(`frontend/tests/senha_teste.js`), servindo o `config.js` com os hashes delas.

**As senhas não podem estar em texto em NENHUM arquivo** (desde 12/11/2026). O repositório é público, e um teste antigo
da entrada tinha, dentro de uma expressão regular, uma palavra que era uma das senhas. Como conferir isso lendo o código
não serve (ler já seria ver a senha), a conferência é feita pelo hash: o **teste-guarda** da Parte AO
(`frontend/tests/guarda_senha.js`, sem navegador, ~2 s) varre `frontend/js/` e `frontend/tests/`, calcula o hash de cada
literal de string e de cada sequência de até 4 palavras e **falha dizendo só o arquivo e a linha**, nunca o texto
encontrado. Isso não expõe nada: os hashes já estão no `config.js`, que vai para o Pages. Se o teste acusar algo, abra a
linha indicada e tire a palavra — sem escrevê-la em nenhum outro lugar (log, comentário, mensagem de commit ou PR). Nos
testes, toda senha vem de `SENHAS_TESTE` (as válidas), `TEXTOS_HASH` (amostras da normalização) ou `SENHAS_ERRADAS` (as
inválidas de propósito, derivadas das de teste); nenhum teste escreve uma senha por extenso.

**Nome de quem entra na Diretoria** (desde 29/10/2026): `CONFIG.DIRETORIA_NOMES` liga cada hash de
`DIRETORIA_SENHAS_HASH` a um nome (mapa hash → nome; a senha nunca aparece em texto). `confereSenha` usa o hash que já
calculou para achar o nome e o cabeçalho mostra **"Diretoria · Nome"** no `#sub` (painel lateral do PC e topo do celular;
no celular, sem a gerência escolhida no seletor, que continua logo abaixo). Hash sem nome no mapa: só "Diretoria", como
antes (no celular o escopo some, como antes). O acesso guardado (`drotas_sessao`) leva só o nome (`quem`), nunca a senha
nem o hash; um nome guardado que não está no mapa não aparece. Recarregar no mesmo dia mantém o nome; a casa e a virada
das 05:00 apagam. Para trocar a senha de alguém, troque o hash nas duas chaves. Os testes servem um `DIRETORIA_NOMES` com
nomes fictícios para os hashes das senhas de teste (`trocaNomes`/`NOMES_TESTE` em `senha_teste.js`; padrão: nenhum nome).

**Logos** (desde 21/10/2026, Etapa 7; a logo do painel desde 23/12/2026): acima de "Desempenho de Rotas", a logo Coca-Cola
Bandeirantes e a logo do painel, separadas por uma linha vermelha fina. A do painel é **meio a meio** (escolha do Fernandes em
23/12/2026): metade o elmo do Comercial, metade a garrafa do IM (Inteligência de Mercado), com um corte reto no meio e
as letras IM. Por isso a logo do IM não aparece separada na entrada. Cada uma tem a versão do fundo preto (padrão) e a do
branco; o sol/lua troca as duas junto com o fundo. Alturas: 46 e 58 px (40 e 50 px em telas de até 380 px). Arquivos em
`frontend/assets/`: `coca-bandeirantes-fundo-escuro.png`, `coca-bandeirantes-fundo-claro.png` (560x253), `logo-fundo-escuro.png`
e `logo-fundo-claro.png` (336x437, a completa) e `simbolo-fundo-escuro.png` e `simbolo-fundo-claro.png` (184x400, sem as letras
nem os circuitos de fora). O **símbolo** fica no painel lateral do PC (`.marcaLogo`, dentro do `#ladoMenu`: é o próprio botão que
recolhe e abre o painel, 34 px), no menu do Back Office, no cabeçalho do Resumo de vendas (tela e PDF) e nos ícones
(`favicon-32.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` e `icon-maskable-512.png`, o do Android, que recorta o
ícone), em branco no azul do IM. No `index.html` e no manifest cada ícone leva `?v=` com os 8 primeiros caracteres do sha256 do
arquivo, porque o navegador e o celular guardam o ícone pelo endereço: ao trocar o PNG, troque o `?v=` (um teste confere). O ícone não leva texto: o nome embaixo dele na tela inicial é "Ritmo", no `short_name` do `manifest.webmanifest` (Android) e no `apple-mobile-web-app-title` do `index.html` (iPhone); os dois mudam juntos. A logo do
IM (`im-fundo-*.png`) fica ao lado de "Karen Oliveira - Inteligência de Mercado" em todos os rodapés (`creditosHtml`, `app.js`).
Leitores de tela: "Coca-Cola Bandeirantes"; a do painel é decorativa (o título vem logo abaixo). Os arquivos do elmo
(`elmo-*.png`, `helm.png`) ficam só para os testes "antes x depois", que servem o index.html antigo.

**Escopo do nível acima na Executiva** (Etapa 6 do pacote v3, 30/10/2026): a entrada não muda (a Gerência escolhe a
gerência e entra nela; a Supervisão escolhe a gerência e a supervisão e entra travada nela). Só dentro da aba Executiva há
um botão de escopo no cabeçalho fixo: a Gerência alterna **"GC.<dela> | BAND"** (grupo: "GC.IT + GC.MO | BAND"; BAND = todas
as gerências com dados, a mesma visão da Diretoria "Todas") e a Supervisão, **"SV.<dela> | GC.<dela>"** (o total da gerência
dela, a mesma visão do perfil Gerência). As outras abas, o Resumo, o Painel de Ritmo, o acesso guardado e a validação do
acesso continuam no acesso; com o nível de cima marcado, o filtro de supervisão/rota do painel lateral não altera a
Executiva. Cada entrada (e reabrir a página) começa no escopo do acesso. Diretoria e Rota não têm o botão.

**Aba inicial** (desde a Etapa 5): ao entrar (e ao reabrir pelo acesso guardado), Diretoria, Gerência e Supervisão abrem na
aba **Executiva** (visão executiva; o botão leva o nome do perfil: **Diretoria**, **Gerencial** ou **Supervisão**); a
Rota abre no **Volume** — desde a PN-60 ela TEM a aba Executiva (botão **Rota**), mas não é a aba de abertura.

| Perfil | Escolhe | Abre |
|---|---|---|
| DIRETORIA | nada; digita a senha | a visão Diretoria de hoje, em "Todas as gerências" |
| GERÊNCIA | a gerência (ou o grupo) | a visão Gerência com a gerência travada (sem seletor de gerência); supervisão e rota livres. No grupo: o total das duas e o seletor Total / uma delas |
| SUPERVISÃO | a gerência (ou o grupo) e depois a supervisão | gerência e supervisão travadas; só o filtro das rotas dela; cascata card → rotas → clientes |
| ROTA | a gerência (ou o grupo) e depois a rota | gerência, supervisão e rota travadas, sem filtros e sem Resumo; cascata card → clientes |

- **Gerências na caixa** (12 opções, na ordem do painel): GC.AN, GC.AP, GC.AT, GC.G1, GC.G2, GC.G3,
  **GC.PA + GC.DI**, GC.RV, GC.SL, **GC.GU + GC.PO**, **GC.IT + GC.MO** e **GC.UR + GC.RI**, com o nome da praça
  ("GC.G1 · Goiânia 01", "GC.IT + GC.MO · Itumbiara + Morrinhos"). Os grupos são os pares que o Datasphere junta
  numa gerência só (Pa_Di, Gu_Po, It_Mo, Ur_Ri; `CONFIG.GC_GRUPOS` em `frontend/js/config.js`) e ficam na posição
  da primeira gerência do par. Gerência sem dados aparece desabilitada; o grupo fica habilitado se uma das duas
  tiver dados.
- **Gerências liberadas**: desde **15/12/2026 todas** abrem por Gerência, Supervisão e Rota (`CONFIG.GC_LIBERADAS:
  null` em `frontend/js/config.js`); de 27/10 a 15/12/2026 só abriam GC.G1, GC.G2, GC.G3, GC.AP e GC.IT + GC.MO.
  Gerência sem dados continua desabilitada ("· sem dados"). A lista continua funcionando se for preciso travar alguma:
  com uma lista de siglas (num grupo, as duas: `'PA', 'DI'`), as de fora ficam na caixa desabilitadas com "· em breve"
  (no lugar de "· sem dados") e um acesso guardado delas volta para a entrada com "O acesso anterior não está mais
  disponível". A Diretoria vê todas em qualquer caso.
- **Grupo na Gerência**: abre com o **Total** das duas gerências (cards, cascata e listas somam as rotas das duas,
  com as Neutraliza, virtuais e eventuais de cada uma; uma linha "Neutraliza" só, com as das duas; o "puxa a média"
  compara as supervisões das duas). O seletor do cabeçalho tem três opções, "Total (GC.IT + GC.MO)", "GC.IT ·
  Itumbiara" e "GC.MO · Morrinhos": escolher uma gerência filtra todas as telas para ela (os filtros de supervisão e
  rota ficam dentro da escolha). Cabeçalho: "Gerência · GC.IT + GC.MO · Itumbiara + Morrinhos" (ou a gerência
  escolhida). Resumo de vendas: no Total, as duas gerências lado a lado (como o da Diretoria); com uma, o dela.
- **Supervisão e Rota** em duas etapas: escolhida a gerência (ou o grupo), a caixa lista as supervisões ("SV.G2.1 ·
  Nome") ou as rotas ("Rota 211 · Consultor") que aparecem no painel dela (no grupo, as das duas, primeiro as de uma
  gerência e depois as da outra; supervisões pelo número, rotas em ordem natural), com "← Gerências" para voltar.
  Não aparecem a SV.G3.3, a linha "Neutraliza", supervisões só de rotas Neutraliza/virtuais, rotas virtuais (A42,
  A43, A44, R32) nem as rotas ocultas das eventuais ('-EV'); as rotas Neutraliza aparecem (como no painel).
- O cabeçalho mostra o contexto (ex.: "Supervisão · GC.G2 · Goiânia 02 · SV.G2.1 · Nome"). O "puxa a média" e o
  Resumo seguem a lógica da visão Gerência (na Supervisão, a rota que mais puxa a média e o Resumo da supervisão;
  na Rota, sem os dois).
- **Acesso guardado** (`localStorage` `drotas_sessao`: perfil, gerência, supervisão, rota, o dia e a versão `v: 2`;
  nada de nomes, senha, hash ou token; no grupo, a gerência é a chave do grupo, ex.: `IT+MO`): recarregar a página
  reabre o mesmo perfil e contexto (Diretoria em "Todas as gerências", sem pedir a senha de novo no mesmo dia de
  trabalho; grupo no Total; os outros filtros e a cascata voltam ao padrão), sem piscar a entrada. Acesso de
  Diretoria guardado antes da senha (sem `v`) é descartado: a entrada aparece com "Digite a senha para entrar na
  Diretoria". Os de Gerência, Supervisão e Rota guardados antes continuam valendo. A **casa** vermelha apaga o acesso e volta para a entrada (é a única forma manual
  de voltar). Sem armazenamento no aparelho, a entrada aparece a cada visita.
- **Virada diária**: o acesso vale para o "dia de trabalho", que vira às **05:00 de Brasília** (independente do
  fuso do aparelho; `CONFIG.SESSAO_VIRADA_HORA`). Acesso de outro dia (ou sem o dia) volta para a entrada com
  "Acesso reiniciado, entre novamente"; com o painel aberto, isso é conferido ao voltar para a aba e a cada
  atualização do online (não reinicia por inatividade). Acesso que não vale mais pelas regras da caixa (gerência
  ou grupo sem dados, supervisão ou rota que saiu do painel, rota virtual ou '-EV') volta para a entrada com
  "O acesso anterior não está mais disponível".
- **Links do Resumo** (`?resumo=...`, também do grupo: `gc=IT%2BMO`) abrem o Resumo direto, sem passar pela
  entrada e sem mexer no acesso guardado; ao fechar o Resumo, o painel segue como numa visita nova (o acesso
  guardado ou a entrada).

### Back Office (visões consolidadas e exportação para Excel)

> Frente 1, 12/11/2026. Pedido da Carol e do Helder (as duas pessoas estão cientes), para o back office acompanhar as
> vendas em visões consolidadas e levar os números para o Excel. **Nenhum número do painel muda**: a tela só mostra e
> exporta o que a cascata já calcula.

**Como entra.** Na tela de entrada há um 5º botão, **BACK OFFICE**. Ele abre a mesma caixa da Diretoria, com o campo
**Senha** (uma senha, própria; "Senha incorreta" com a mesma mensagem da Diretoria). Desde 02/12/2026 (pedido da Karen)
**não há 2ª etapa**: a senha abre direto a **página do Back Office**, no lugar do painel, na gerência do acesso guardado
ou na 1ª com dados, e a gerência se escolhe pelo filtro do menu lateral (ver "Back Office para staff"; todas as 16
habilitadas: a lista `CONFIG.GC_LIBERADAS`, que limita Gerência, Supervisão e Rota, não vale aqui). O acesso fica guardado no aparelho até a virada das 05:00 ou até a **casa**, como nos
outros perfis (recarregar no mesmo dia não pede a senha de novo); o cabeçalho mostra **"Back Office"** e o escopo.
A senha **não fica no repositório**: em `frontend/js/config.js` há só o hash (`CONFIG.BACKOFFICE_SENHA_HASH`), pela mesma
conta das senhas da Diretoria (SHA-256 de `drotas:` + a senha sem espaços nas pontas e em MAIÚSCULAS). O **teste-guarda**
da Parte AO confere os **dois** campos de hash do `config.js`, então a regra "nenhuma senha em texto em arquivo nenhum"
passou a valer também para esta. Continua **não sendo segurança**: os dados estão em `frontend/data/*.json`.

**A página.** No alto, "Back Office", o escopo ("GC.G2 · Goiânia 02 · Novembro/26 · dia útil 8/19"), **Atualizar** (↻) e
**Entrada** (casa). Abaixo, dois filtros e dois botões:

- **Gerência**: as 16 sozinhas e, num grupo "Agrupada", a **MATRIZ** (GC.G1 + GC.G2 + GC.G3) e os pares que já existem
  no painel (PA+DI, GU+PO, IT+MO, UR+RI). A troca é feita **dentro da página**: dá para ir de uma gerência sozinha para
  uma agrupada e voltar sem passar pela entrada. Desde 02/12/2026 o seletor que aparece é o **Gerência do menu
  lateral** (as mesmas opções; vale para todas as páginas); o desta barra fica escondido, com o mesmo valor.
- **Nível**: Gerência, Supervisão ou Rota.
- **Exportar Excel** e **Painel de ritmo**.

**As tabelas.** Uma por categoria, agrupadas pelos painéis do site e na ordem e com os rótulos de sempre: **Volume** (os
5 macros; Del Valle Frut fica fora, como nos demais lugares em que ele não é somado aos 5), **ICS GC** (os itens, sem a
Venda Zero, que fica para outra frente), **Novos Negócios** e **Todos a Bordo**. As colunas são as da cascata: **Meta ·
Real · Real + Online · % · Dif**, com os mesmos nomes ("% tendência", "% real da meta", "Dif") e o **mesmo texto** de
cada célula — a conta é a da cascata (`NUCLEO.agrega` + `realOnline`), nada é recalculado aqui.

- **Linhas**: uma por gerência, supervisão ou rota, na ordem do painel (supervisões e rotas em ordem natural, a linha
  **"Neutraliza"** por último). Rotas virtuais e as ocultas das eventuais (EV*) nunca viram linha e continuam dentro do
  total, como na cascata; a supervisão oculta (SV.G3.3) aparece, como aparece na cascata.
- **Todos a Bordo**: a regra do painel. Somam todas as rotas com
  o item disponível (meta 0 com o Real e a oculta das EV*). Gerência sem nenhuma rota com meta: a linha mostra
  **"Exclusivo portfólio Full"** (Heineken e Heineken - 600ml) ou **"Sem meta"**, como o card da aba. Indicador sem fonte
  na gerência: **"indisponível"**; gerência sem dados: **"sem dados"**.
- **Visão agrupada**: as gerências ficam **lado a lado**, uma linha por gerência, **sem linha de total e sem soma** em
  lugar nenhum — na tela e no Excel (decisão da Karen, 12/11/2026). No nível Supervisão e no nível Rota entra a coluna
  **Gerência**; no nível Gerência a unidade já é a gerência. Isso vale para a MATRIZ e também para PA+DI, GU+PO, IT+MO e
  UR+RI, que no Back Office **não têm "Total"** (no painel o grupo continua com o Total de sempre).
- Não há linha "BAND" nem total geral. A soma das 16 gerências existe só nos testes, para reconciliar com o card da
  Diretoria.
- A tela é de uso no PC; no celular **a tabela rola de lado dentro do próprio quadro** e a página nunca rola na
  horizontal.

**Excel.** O botão **Exportar Excel** baixa o que está na tela, em `BackOffice_<ESCOPO>_AAAAMMDD.xlsx`
(`BackOffice_G2_20261112.xlsx`, `BackOffice_MATRIZ_20261112.xlsx`): o escopo é o mesmo nome curto do Painel de Ritmo
(G2, MATRIZ, IT+MO) e a data é a do **PAYLOAD** (`DATA_ONTEM`, a mesma regra do Painel de Ritmo: quem abre o painel de
manhã, antes da 1ª rodada do dia, leva no nome o dia dos números que está vendo), nunca a do relógio. Duas abas:

- **"Back Office"**: uma linha por categoria × unidade, na ordem da tela, com as colunas **Painel · Categoria ·
  [Gerência] · Gerência/Supervisão/Rota · Meta · Real · Real + Online · % · Dif**. "Painel" é o cabeçalho de grupo da
  tela (Volume, ICS GC, Novos Negócios, Todos a Bordo): sem ele, *Cervejas* (ICS GC e Todos a Bordo) e *Artd KO* (ICS GC
  e Novos Negócios) apareceriam duas vezes com contas diferentes e a mesma categoria.
- **"Metadados"**: o filtro, o nível, o dia útil (`DIA_ONTEM`/`TOTAL_DIAS_UTEIS`), a data do payload, o `updatedAt` do
  online e o mês de referência.
- Os números vão como **número**, já arredondados como a tela os mostra (o % como inteiro: 93 = 93%). Onde a tela mostra
  **"—"**, a célula fica **vazia** (nunca zero); numa linha sem dado, o texto da tela ("indisponível", "sem dados",
  "Exclusivo portfólio Full", "Sem meta") vai na coluna Meta e as outras ficam vazias. **Nenhuma fórmula e nenhuma
  célula consolidada**: o arquivo não soma nada.
- A biblioteca é o **ExcelJS 4.4.0**, carregada sob demanda do cdnjs (`CONFIG.CDN.exceljs`, com `integrity` SHA-512),
  do mesmo jeito que o html2canvas e o jsPDF do Resumo. Sem conexão, o botão avisa "Sem conexão para gerar o Excel". O
  arquivo é montado no próprio navegador: nada é enviado para fora.

**Painel de ritmo.** Com a **MATRIZ** escolhida, o botão vira **"Painel de ritmo (Matriz)"** e gera **um** PDF com as
páginas do Painel de Ritmo de **G1, depois G2, depois G3** — cada gerência com a página dela e as das supervisões dela,
calculada pelo `montaRitmo` do escopo dela, **sem consolidar nada**: o arquivo é `Painel_Ritmo_MATRIZ_AAAAMMDD.pdf`, com
a data do payload, e cada página é byte a byte a do Painel de Ritmo daquela gerência sozinha. Para uma gerência sozinha
e para os grupos de duas, o botão gera o mesmo PDF que o painel já gera para aquele escopo. O PDF continua só com dados
reais do `payload.json` (nada do online). No fechamento do mês o botão fica desabilitado, como no painel.

**Testes.** Parte AP do `front.test.js`: a entrada (senha errada e certa, acesso guardado, casa); **cada célula da tela
igual à da cascata do painel** para o mesmo escopo, nas 4 categorias e nos 3 níveis, numa gerência e na MATRIZ; a visão
agrupada (3 linhas na MATRIZ, 2 em IT+MO, sem total — o teste calcula a soma só para provar que ela não aparece); o
`.xlsx` gerado e **lido de volta pela própria biblioteca**, célula a célula; o PDF da MATRIZ (ordem das páginas, HTML
igual ao da gerência isolada e o nome com a data do payload); 360, 390, 1000 e 1440 px sem rolagem lateral nem erro; e o
antes × depois contra a main, em que **nada fora do Back Office muda**. Com dado real, o
`conferencia_real.test.js` recalcula Real, Real + Online e % de cada gerência e categoria **direto dos dois JSONs**
(`backoffice_invariantes.js`, sem nenhuma função do front) e compara com a tela e com o Excel, reconcilia a soma das 16
gerências com o card da Diretoria (no Todos a Bordo a diferença é exatamente o Real das rotas que entram no escopo da
BAND e em nenhuma gerência) e confere as larguras e o PDF da MATRIZ.

### Caderno de Vendas (aba do Back Office)

> Frente 2. O Caderno de Vendas em folhas A4, nas visões **Gerência aberta por supervisão** e **Supervisão aberta
> por rota**, e o botão que imprime o caderno inteiro da gerência em PDF. Desde **27/11/2026** a folha é o layout
> em **cartões** aprovado pela Karen (R-BO-07): um cartão por item, dois por linha. **Nenhum número mudou** — a
> conta e o formato de cada célula são os mesmos de antes; o que mudou foi a apresentação. A tabela do Back Office
> (a aba "Tabela") continua exatamente como estava.

**Como abrir.** Entre como **BACK OFFICE** (o 5º botão da entrada, com a senha própria) e, na página, clique na aba
**Caderno de Vendas**, ao lado da aba **Tabela**. A aba Tabela é a página de sempre; trocar de aba não recalcula nada
e volta tudo como estava.

**Os seletores são do Caderno, não da Tabela.** O Caderno é sempre de **uma gerência** — o filtro "Agrupada" da
tabela (MATRIZ, PA+DI, GU+PO, IT+MO, UR+RI) não vale aqui. Por isso ele tem seletores próprios, que não mexem nos
da Tabela:

- **Gerência**: as **16 separadas**, na ordem do painel e todas habilitadas (gerência sem dados fica desabilitada).
  Começa na primeira com dados, mesmo que você tenha entrado por outra: é só escolher.
- **Nível**: `Gerência (aberta por supervisão)` ou `Supervisão (aberta por rota)`.
- **Supervisão**: só aparece no nível Supervisão. Trocar de gerência mantém o nível e escolhe a primeira supervisão
  da nova gerência. A lista traz as supervisões **com folha própria**: fica fora a supervisão cujas rotas são
  **todas Neutraliza** (ela vive só na folha da gerência, como a linha "Neutraliza"; ver abaixo) e a supervisão
  interna das rotas ocultas dos clientes em rotas eventuais (EV*). A SV.G3.3, oculta no painel, **continua** com
  folha: ela não é Neutraliza.

**A folha.** Primeiro as folhas de **Volume**, depois as de **Cobertura**, uma embaixo da outra, cada uma do tamanho
de uma folha **A4 em pé** (794 × 1123 px), em **preto e branco** — nada depende de cor, para a folha impressa ou
fotocopiada dizer a mesma coisa. Em tela estreita (celular) a folha **rola de lado dentro da própria caixa**: a
página nunca ganha rolagem lateral.

O **cabeçalho** traz, da esquerda para a direita: as duas **logos** (Coca-Cola Bandeirantes em preto e a do IM, esta
com **fundo transparente** desde 27/11/2026 — `frontend/assets/logo-im.png`, 241 × 240 px, RGBA); a
linha pequena `CADERNO DE VENDAS · GC/GV · EXERCÍCIO AAAAMM` e, embaixo, o **nome da unidade** em destaque
(`GC. G2`, ou `SV.G2.1 · Valdecir` no nível Supervisão) seguido da caixa preta **VOLUME** ou **COBERTURA**; e, à
direita, o **ritmo esperado da meta hoje** (o mesmo `PACE_ONTEM_PCT` do painel), **uma vez só**, nunca repetido por
linha. Embaixo vem a faixa **Dias úteis · Corridos · Restantes · Pré-venda** (a data do último dia útil fechado, de
onde vem a coluna Pré-v.). No fechamento do mês, "Corridos" e "Restantes" saem e entra `Fechamento <mês>`.

#### De onde vêm os cartões: a planilha de segmentação (30/11/2026)

Até 30/11/2026 a lista de cartões era **fixa no código**: os 5 macros de Volume (mais o Del Valle Frut na gerência
que o tinha) e os 16 itens de Cobertura. Agora ela vem da **planilha de segmentação da Karen** (R-BO-08, R-BO-12),
exportada para `frontend/js/caderno_planilha.js` — uma constante congelada, **gerada: não editar à mão** (para
mudar a lista, regenerar o arquivo da planilha). O arquivo traz três coisas:

- **`escopos`**: o **segmento** da unidade dona de cada folha — `MISTA` ou `SEGMENTADA` (e `null` quando a planilha
  diz "sem página"). Hoje 15 gerências são MISTA e a **AT** é SEGMENTADA; entre as supervisões há 6 segmentadas.
- **`itens`**: uma linha por item × programa × **cargo** × **segmento**. O campo `fonte` diz de onde sai o número:
  `ind` = indicador do painel (o mesmo `NUCLEO.agrega` dos cards) e `itv`/`itc`/`itf` = a chave `CADERNO_ITENS` do
  payload (volume, cobertura e faturamento), sempre pela **posição do NOME** na tabela de índice.
- **`ordemProgramas`**: FOCO, ICS GC, PERFORMANCE, TODOS A BORDO, NOVOS NEGÓCIOS, PREMIA BAND, PLUS, DESAFIO Q4,
  CAMPARI CLUB.

**Quais cartões cada folha tem.** A folha da **Gerência** leva as linhas de cargo `GERENTE COMERCIAL`, a da
**Supervisão** as de `SUPERVISOR`, e as de cargo `TODOS` valem nas duas. O **segmento** é o da unidade **dona** da
folha (os dois níveis são independentes: a folha da GC usa o segmento da GC, a da SV o da SV), e as linhas de
segmento `TODOS` valem nos dois. Supervisão que **tem** folha mas está com segmento `null` na planilha usa o
segmento da **gerência** dela — hoje só a **SV.G3.3** e a **SV.PA.4**, que têm rotas sem página mas não são só de
Neutraliza (a só-Neutraliza continua sem folha própria, R-BO-12).

**O ICS GC segue o segmento da GERÊNCIA, em toda folha** (KO, 11/12/2026; a regra do painel, R-ESC-15: "no ICS,
os supervisores e as rotas são sempre iguais ao gerente"). As linhas do programa **ICS GC** são filtradas pelo
segmento da **gerência**, também na folha da supervisão e na do vendedor; os outros programas (Foco, Performance,
Todos a Bordo, Novos Negócios, Prêmia Band, Plus, Desafio Q4, Campari Club) continuam com o segmento da própria
unidade. A regra mora numa constante só do `caderno.js` (`CAD_PROG_SEG_GC`), aplicada dentro do `cadCartoesDe`, que
os dois cadernos usam. Item que entra pelo ICS GC e por outro programa continua **um cartão só**, com os dois selos.
Quem muda: as supervisões **segmentadas em gerência mista** (SV.AN.1, SV.AP.1, SV.G1.3 e SV.G2.3) e as rotas delas no
caderno do vendedor, mais as rotas segmentadas em supervisão mista (P11, R11, G11) — 18 rotas no payload de
11/12/2026. Antes, nelas, o ICS GC trazia os 12 itens de **volume** da segmentada. Agora traz os 9 de **cobertura**
da mista (CCTM 2L PET, KS TT, Refri Sabores Zero, Cervejas 600ml Retornável, Cervejas, Eisenbahn, Kapo, Powerade e
ARTD KO) mais o Sucos de volume, a mesma lista da folha da gerência. Os 5 cartões que eram só do ICS GC (Refri Zero,
Monster, Del Valle Frut, Sprite e Kapo de volume) saem; os outros continuam, sem o selo ICS GC. A AT (gerência
segmentada) e as supervisões mistas não mudam.

Por isso a folha de uma unidade **segmentada** é bem diferente da de uma **mista**. No payload de 30/11/2026:

| folha | Volume | Cobertura |
|---|---|---|
| Gerência **mista** (15 das 16) | 8 cartões | 17 cartões (2 folhas) |
| Gerência **segmentada** (AT) | 19 cartões (2 folhas) | 5 cartões |
| Supervisão **mista** | 11 cartões | 20 cartões (2 folhas) |
| Supervisão **segmentada** | 20 cartões (2 folhas) | 5 cartões |

A quebra em folhas é a de sempre (até 16 cartões, pela grade do `cadLinhasGrade`): só o **número** de cartões
mudou. O PDF das 16 gerências passou de **123** para **159** páginas — a cobertura da gerência mista tinha
exatamente 16 cartões (uma folha cheia) e, com o 17º, quebra em duas, deixando a segunda com um cartão só.

**Um cartão por par (fonte, chave).** Item que aparece em mais de um programa é **um cartão só**, com todos os
programas como selos: "REFRI SABORES" e "SABORES TT" são o mesmo cartão (o item `SABORES TT`), e "CERVEJA TOTAL" é
o cartão **CERVEJAS** na folha de Cobertura e o macro **VOL CERVEJAS** na de Volume. A folha de **Volume** leva os
tipos VOLUME e, no fim, o FATURAMENTO (o B2B em R$); a de **Cobertura**, o tipo COBERTURA. A **Venda Zero** não
entra como item da planilha (R-ESC-08): ela tem a **linha de Reversão** própria, no fim da Cobertura (abaixo). A **ordem** é: os 5 macros na frente (R-VOL-04) e, depois, pelo primeiro programa do cartão na
`ordemProgramas`, com empate pela ordem da planilha.

**Números dos itens da chave.** Meta, Real, Dif, % e Meta dia saem da chave `CADERNO_ITENS` somando as rotas da
linha e **ignorando a rota que não tem o item** (`null` não soma e não vira 0). A Tend. % é Σtendência ÷ Σmeta e o
Ritmo da cobertura usa a mesma conta da caixa dos cards — nenhuma fórmula nova. O **faturamento (B2B)** sai em
**R$ inteiro**, com Ritmo como a cobertura, e sem Pré-v. nem Meta dia (o B2B não está na chave da pré-venda). No fechamento, Tend., Ritmo e Meta dia ficam em `—`.

**Sem dado.** Payload sem a chave `CADERNO_ITENS` (o publicado antes de 30/11/2026, ou uma consulta que falhou),
item fora da tabela de índice, ou todas as rotas com `null`: o cartão **aparece** com as células vazias e
**"sem dado"** no lugar do %, sem erro e sem quebrar a folha. Nunca um valor simulado. É diferente de **"sem
meta"**, que é o indicador do **painel** indisponível naquele escopo.

**Del Valle Frut.** O cartão fixo de antes (só na G2, pelo extra do painel) **saiu**: quem o traz agora é a
planilha, pela chave `DEL VALLE FRUT`, nas unidades **segmentadas**. O número é o mesmo — provado célula a célula,
e na G2 as 18 rotas dão exatamente os valores do `VOL DEL VALLE FRUT` do painel.

**Eisenbahn 600ml.** O arquivo gerado em 30/11/2026 não trazia o item: no bloco Todos a Bordo havia só uma linha
`EISENBAHN` apontando para a cobertura do **ICS GC**, e o Eisenbahn 600ml do Todos a Bordo não aparecia em folha
nenhuma. Por decisão da Karen ("o item eisenbahn 600ml deve aparecer"), **duas linhas foram acrescentadas à mão** ao
`caderno_planilha.js` (uma para cada cargo, segmento MISTA, espelhando o `HEINEKEN 600ML`), com o aviso no
cabeçalho do arquivo. **A mesma linha tem de entrar na planilha de origem**, senão a próxima regeneração derruba o
cartão de novo.

**Um cartão por item.** Cada item da planilha ganha um cartão próprio, **dois por linha** e até **16 por folha**.
O cartão tem:

- **à esquerda**, o nome do item e, abaixo, menor, o(s) **selo(s)** — agora o(s) **programa(s)** de onde ele vem
  (`Foco`, `ICS GC`, `Performance`, `Todos a Bordo`, `Novos Neg.`, `Prêmia Band`, `Plus`, `Desafio Q4`,
  `Campari Club`). Item em mais de um programa aparece **uma vez só**, com todos os selos;
- **a tag cinza do segmento de cliente**, quando o item atende um segmento específico: **`FOCO`** no **KS TT**
  (Boteco, Padarias, Restaurante e Lanchonete) e **`FOCO 600`** na **Cervejas 600ml Retornável** (Bar/Boteco,
  Lanchonete, Restaurante, Adegas e Outros canais). Os demais itens valem para todos os segmentos e ficam sem tag —
  a legenda está no rodapé;
- **à direita**, a situação do TOTAL — **ATRÁS** (caixa preta) ou **NO RITMO** (caixa com borda) — e o **%** do
  TOTAL em destaque. ATRÁS é `Tend. % < 100` no Volume e `Ritmo < 100` na Cobertura, pelos valores crus. Item sem
  meta no escopo não tem caixa de situação e mostra `—`.

**A tabela do cartão.** A **primeira linha é o TOTAL** (fundo cinza, negrito); depois vêm as unidades, em linhas
zebradas. O **%** de uma unidade **atrás** vai em **fundo preto com letra branca** — é a marca que faz a unidade
saltar aos olhos. Unidade que não tem o indicador mostra **"sem meta"** no lugar das colunas de número (a coluna
Pré-v., que vem do último dia com faturamento, continua com o valor que tinha).

| coluna | o que é |
|---|---|
| **Unid.** | a supervisão (`SV.G2.1 · Valdecir`) ou a rota (`211 · Thiago`) — código e **primeiro nome** de quem responde |
| **Meta** | a meta do mês, a mesma do card do painel |
| **Real** | o Real faturado até ontem, o mesmo do card |
| **Dif** | Real − Meta |
| **%** | Real ÷ Meta, com uma casa |
| **Tend. %** (Volume) | a tendência do SAC: Real até ontem + Neg Restante, sobre a Meta |
| **Ritmo** (Cobertura) | o quanto o % realizado está acima ou abaixo do ritmo esperado do mês; **100% ou mais é estar no ritmo** |
| **Pré-v.** | o que foi vendido **no último dia com faturamento antes de hoje** (um dia só, não o acumulado; sábado e feriado valem se houve nota) |
| **Meta dia** | a meta do dia, a mesma que o card do painel mostra na caixa do Online |

A coluna **Unid. alarga com o rótulo** (a largura sai do maior rótulo daquela folha): nome nenhum é cortado nem vira
reticências. Volume vai com **uma casa decimal** e cobertura com **número inteiro** (é contagem de clientes
cobertos). Meta zero ou ausente deixa `%`, `Tend. %` e `Ritmo` como `—`. No fechamento do mês, `Tend. %`, `Ritmo` e
`Meta dia` ficam `—` e o cartão fica sem caixa de situação. A antiga coluna **Plan. Dia** (sempre vazia) **saiu**.
A coluna **R. M.A** (o Real do mês anterior inteiro, chave `MES_ANT_CHEIO`) **saiu em 09/12/2026** (decisão da Karen):
das folhas de Gerência e de Supervisão e do placar do caderno do vendedor, na tela, no PDF e na impressão. A largura
dela foi para as outras colunas (a mesma conta, pelo maior texto); a altura do cartão, o nº de cartões por folha e o nº
de páginas não mudam, e nenhum outro número muda. O rodapé perdeu a definição dela e a da pré-venda passou a ser
"último dia com faturamento antes de hoje" (a regra do PR #78). A chave `MES_ANT_CHEIO` **continua no payload** (o
gerador não muda); no front, ninguém mais a lê.

A tabela do cartão **não tem grade** (decisão da Karen, 27/11/2026): nenhuma célula tem borda. Quem separa as
linhas é o **fundo** — o cinza do título das colunas, o cinza mais forte da linha TOTAL e o zebrado das unidades —
e quem separa as colunas é o espaçamento das células. Continuam como estavam a **moldura preta do cartão**, os
fundos e o **%** da unidade atrás em preto. A coluna da meta do dia passou a se chamar **Meta dia** (antes só
"Dia"), e por isso a definição "Dia = meta do dia" **saiu** do rodapé: o nome da coluna já diz o que ela é.

**Quantos cartões por folha.** A folha tem oito linhas de cartões, e **o cartão tem sempre o mesmo tamanho**: uma
folha com poucos itens deixa o espaço em branco no pé, sem esticar nada. Quando o escopo tem muitas unidades a
tabela do cartão fica mais alta, e aí **quem cede é o número de linhas de cartões da folha** — o cartão nunca é
cortado, nenhuma unidade some e nenhuma letra encolhe. Medido no payload de 27/11/2026:

| unidades na tabela (com o TOTAL) | linhas de cartões | cartões por folha | exemplo |
|---|---|---|---|
| até 7 | 8 | 16 | qualquer gerência (a maior tem 4 supervisões) e a maioria das supervisões |
| 8 e 9 | 7 | 14 | SV.G2.1 e SV.GU.1 (7 e 8 rotas) |
| 10 e 11 | 6 | 12 | SV.RI.2 e SV.PO.1 (9 rotas, o maior de hoje) |

Quando os cartões não cabem numa folha, a **primeira é preenchida até o limite** e só o que passa vai para a
seguinte, que **repete o cabeçalho**; o cartão tem a **mesma altura** nas duas.

**O rodapé** da folha tem três linhas: a legenda das tags (`FOCO`, `FOCO 600` e "sem tag = todos os segmentos"); a
legenda de `ATRÁS` e `NO RITMO`; e as definições das colunas, com a nota do resíduo (abaixo) quando houver e, à
direita, a folha (`GC 1/1` ou `SV 2/2`) e a data do payload.

**Por que os números não batem com a cascata no meio do dia.** O Caderno é um relatório **matinal**, como o Painel de
Ritmo: ele usa **só o payload** — o Real faturado até o último dia útil fechado — e **não soma os pedidos de hoje**
(o `online.json`). A cascata e os cards do painel mostram "Real + Online", que cresce ao longo do dia. Os dois estão
certos: são recortes diferentes. (Os testes provam isso: as folhas saem com o **mesmo HTML** servindo a página com e
sem o `online.json`.)

**A linha TOTAL pode ser maior que a soma das linhas.** O TOTAL é o número do card do painel para aquele escopo, e
ele inclui tudo: Neutraliza, rotas virtuais e a rota oculta dos clientes em rotas eventuais (EV*). Essa rota oculta
não é uma supervisão de verdade, então **não vira linha** — por isso, quando ela tem venda, a soma das linhas fica
abaixo do TOTAL. Quando isso acontece, o rodapé da folha diz quanto é, por item:
`REFRI · Inclui clientes de rotas eventuais (EV*): Real 14,8`. No nível Supervisão vale o mesmo para as rotas
virtuais: `REFRI · Inclui rotas virtuais: Meta ... · Real ...`. Sem diferença, não há nota.

**A supervisão só de Neutraliza vira a linha "Neutraliza" — e não tem folha própria.** Quando todas as rotas de uma
supervisão são Neutraliza, a linha do cartão mostra **`Neutraliza · <rotas>`** — por exemplo `Neutraliza · 251` — e
fica **sempre por último**, dentro do TOTAL (decisão da Karen, 27/11/2026; atualiza a de 23/11, que mostrava o
código da supervisão). **Nenhum número muda** com isso: muda só o rótulo e a posição.

Essa supervisão **aparece somente aí**: ela não entra no seletor **Supervisão** e o PDF não gera folha de Volume
nem de Cobertura para ela (decisão da Karen, 27/11/2026). No payload de 27/11/2026 são **onze**: SV.AN.4 (A41),
SV.AT.3 (431), SV.G1.5 (151), SV.G2.5 (251), SV.RV.3 (R31), SV.SL.3 (S31), SV.PO.2 (O21), SV.IT.3 (I31),
SV.MO.3 (M31), SV.UR.3 (U31) e SV.RI.3 (C31) — uma por gerência, nas que têm rotas Neutraliza em supervisão
separada. Se algum dia a **única** supervisão de uma gerência for dessas, o seletor Supervisão fica vazio (sem
erro) e o PDF sai só com as duas folhas da gerência. A SV.G3.3, oculta no painel, **continua** com folha própria:
ela não é Neutraliza.

**Linha de Reversão (Venda Zero; 15/12/2026).** No fim da folha de **Cobertura** (GC e SV, tela e PDF), um cartão
**VENDA ZERO** com o selo "Reversão", sempre começando numa **linha nova** da grade (abaixo das coberturas; com nº
ímpar de cartões, a casa ao lado do último fica vazia). Colunas próprias: **Unid. · Meta · Real · Reverter · %** —
Meta = o máximo de equipamentos com venda zero, Real = os equipamentos com venda zero, **Reverter** = o gap do
`NUCLEO.agrega` (teto(Real − Meta), nunca negativo; o mesmo "reverter N" do Painel de Ritmo e do card) e % = Real ÷
Meta (1 casa). ATRÁS / % em fundo preto = algo a reverter. Mesmas linhas do resto da folha (TOTAL, unidades, a
Neutraliza com "sem meta", porque a Venda Zero não vale nela). **Sem online** (caderno matinal, R-BO-06: os revertidos
de hoje ficam fora). Não aparece no **fechamento** (a Venda Zero é indisponível). No **caderno do vendedor** ela vira
o último bloco do placar (abaixo). Se a
última folha de Cobertura estiver cheia, ele vai para uma folha só dele (o PDF ganha uma página). Testes: Parte AR (35)
e `confereReversao` em `caderno_invariantes.js`.

**O que não entra.** Imperdoáveis ficam fora das folhas (a Venda Zero só como a linha de Reversão). O Del Valle Frut (DV FRUT) só aparece na
gerência que tem o indicador (hoje só a G2). Se o payload ainda não trouxer as chaves `PRE_VENDA` e `MES_ANT_CHEIO`
(um payload antigo, ou uma rodada em que a consulta falhou), a coluna **Pré-v.** fica vazia e o
resto da folha desenha normalmente. Os itens do pacote de segmentação (Sabores TT, Sucos, Refri SS, Monster, Prêmia
Band, Desafio Q4) e o **segmento MISTA/SEGMENTADA** no cabeçalho **ainda não entram**: dependem de dado novo do
gerador e terão PR próprio.

#### O caderno em PDF

**Como gerar.** Entre como **BACK OFFICE**, abra a aba **Caderno de Vendas**, escolha a **gerência** e clique em
**Caderno em PDF**, o botão à direita dos seletores. O arquivo é baixado (no celular, abre a folha de compartilhar).

**O que sai: o caderno INTEIRO da gerência, não só o que está na tela.** O PDF leva, nesta ordem:

1. a **gerência** — folha de Volume e folha de Cobertura;
2. **cada supervisão com folha**, na mesma ordem em que o seletor as mostra — Volume e Cobertura. São
   **2 + 2 × (supervisões com folha)** conjuntos de folhas: a supervisão só de rotas Neutraliza e a interna das
   rotas eventuais (EV*) ficam de fora.

Os seletores **Nível** e **Supervisão** valem só para a tela: o PDF é sempre o caderno completo da gerência
escolhida. Acima de 12 páginas o navegador pergunta antes ("Exportar N páginas?"), como no Painel de Ritmo da
Diretoria.

**Quantas páginas esperar.** Com o layout em cartões **cada folha já é uma página A4**: a quebra acontece a cada
16 cartões (ou menos, quando o escopo tem muitas unidades — ver a tabela acima), sempre **entre** cartões, nunca no
meio de um. A folha de Volume (5 ou 6 itens) sempre cabe numa página; a de Cobertura (16 itens) cabe numa página na
gerência e nas supervisões até 7 rotas, e vira **duas** nas supervisões maiores. Toda página repete o cabeçalho da
folha e o título das colunas, e traz `Folha X de Y` no pé, à direita — o X conta o caderno inteiro, não a folha. A
nota de rodapé do resíduo (as rotas eventuais EV* e as virtuais) aparece só na **última página daquela folha**.
(Se um único cartão não coubesse numa A4 — precisaria de umas 90 unidades, o que hoje não acontece —, a folha
inteira ganharia alguns pixels a mais, em vez de o cartão ser cortado.) Com o payload de 27/11/2026, depois de a
supervisão só de Neutraliza perder a folha própria: **G2 com 10 páginas** (eram 12), **AN e PA com 11**, **AP e G1
com 10**, **G3 com 9**, **RI, IT, MO, RV e GU com 7**, **AT, SL e UR com 6**, **PO com 5** e **DI com 4** — 123
páginas nas 16 gerências, contra 145 antes. O arquivo da G2 ficou em 2,2 MB (~230 KB por página) e levou 11 s.

**Os números são os da manhã.** O PDF sai da mesma fonte da tela: só o `payload.json`, sem os pedidos de hoje
(`online.json`). A data do arquivo (`Caderno_Vendas_G2_AAAAMMDD.pdf`) é a do **payload** — o último dia útil fechado,
até onde vão os dados —, nunca a do relógio: um painel aberto antes da primeira rodada do dia gera um arquivo
datado de ontem, que é o que ele de fato mostra.

**No fechamento do mês o botão continua funcionando** (diferente do Painel de Ritmo, que fica desabilitado): o
caderno do mês fechado é justamente o que interessa imprimir, e a folha já troca `Tend. %`, `Ritmo` e `Dia` por
`—` e põe `Fechamento <mês>` no cabeçalho.

#### Impressão por gerência: "Caderno GC e SV" e "Caderno das rotas" (KO, 07/12/2026)

Na barra da aba **Caderno de Vendas**, sempre que há uma gerência escolhida (em qualquer nível da tela), dois botões
novos, cada um com o seu arquivo:

- **Caderno GC e SV** — as folhas da gerência e de cada supervisão com folha, na ordem do PDF de antes
  (`cadernoCompleto`: GC Volume, GC Cobertura, depois cada supervisão, Volume e Cobertura; a supervisão só de
  Neutraliza fica fora, R-BO-12). Folhas A4 retrato (R-BO-07). **Só frente.**
- **Caderno das rotas** — o caderno do vendedor de **todas** as rotas com página da gerência, na ordem da tela
  (supervisão → rota), cada rota com as frentes, os versos e, quando o nº de folhas é ímpar, o verso só com o
  cabeçalho (R-BO-09, R-BO-10). A4 paisagem. **Frente e verso**: toda rota começa numa página ímpar e o total é par.

Cada botão abre o **seletor de páginas** (uma caixa do próprio painel, com teclado e leitor de tela: foco preso dentro,
ESC ou clique fora fecham, o foco volta ao botão), com **tudo marcado**:

- no Caderno GC e SV, uma caixa por **folha** ("Volume 1/1", "Cobertura 1/2"...) agrupadas em "GC.xx" e numa linha por
  supervisão ("SV.G2.1 · <primeiro nome>"), com a caixa do grupo (que fica "meio marcada" com parte das folhas);
- no Caderno das rotas, uma caixa por **rota** ("211 · <primeiro nome do consultor>", com "N folhas" e "com verso em
  branco"), agrupadas por supervisão. A unidade de seleção é a ROTA inteira (PREMISSA da KO): como toda rota tem nº par
  de páginas, qualquer seleção mantém cada rota começando numa frente;
- "Marcar todas" / "Desmarcar todas" e o total ("N de M páginas marcadas", e no das rotas "· R de S rotas"). Nenhuma
  marcada = "Exportar PDF" e "Imprimir" desligados. A contagem sai da quebra em folhas que já existe, sem desenhar nada;
  por isso estes dois botões **não** perguntam "Exportar N páginas?".

As duas saídas geram o MESMO PDF, só com as páginas marcadas, na ordem original, pelo molde de sempre (palco fora da
tela, html2canvas escala 1,5, JPEG 0,85, uma página por vez, progresso no botão). "Folha X de Y" conta o arquivo que sai.

- **Exportar PDF**: baixa (no celular, a folha de compartilhar). Nomes = os de antes com sufixo:
  `Caderno_Vendas_<GC>_AAAAMMDD_GC_SV.pdf` (data do payload, `RT.diaArq()`) e `Caderno_Vendedor_<GC>_AAAAMMDD_rotas.pdf`
  (data da `CADERNO_CLIENTES`, sem ela a do payload); nunca o relógio (R-RIT-02).
- **Imprimir**: abre a **janela de impressão do navegador** sem baixar nada — o PDF vai num `iframe` oculto (`blob:`) e o
  painel chama o `print()` dele. **Não existe impressão "silenciosa"**: o navegador sempre mostra a própria janela de
  impressão (é onde se escolhe a impressora). Onde o iframe não imprime — iPhone/iPad (o Safari imprimiria a página, não
  o PDF) e navegador sem leitor de PDF embutido (`navigator.pdfViewerEnabled === false`, ex.: Firefox com o leitor
  desligado) — o PDF abre numa **aba nova** (aberta já no clique, para o bloqueador de janelas não a barrar), com o
  pedido de impressão ao abrir (`autoPrint` do jsPDF), e a linha "o PDF abriu numa aba nova; imprima por lá". Se o
  `print()` falhar, o mesmo; se a aba nova também for bloqueada, o PDF é baixado.
- **Frente e verso**: o PDF das rotas leva `/Duplex /DuplexFlipLongEdge` (frente e verso, borda longa) e o de GC e SV
  `/Simplex` nas preferências do documento (`viewerPreferences` do jsPDF). O leitor de PDF do **Chrome e do Edge**
  (Windows; os dois usam o mesmo leitor) lê essa preferência como padrão da janela de impressão **quando a impressora
  tem frente e verso** — isso não foi testado numa impressora real nesta etapa. Como nenhum navegador deixa a página
  FORÇAR a opção, o seletor do Caderno das rotas sempre diz: "Marque **frente e verso (borda longa)** na impressora".

**Fechamento** (R-BO-09): o caderno do vendedor não existe, então **Caderno das rotas** fica desligado, com o motivo no
`title`; **Caderno GC e SV** continua (como o `#cadPdf`, que já funcionava no fechamento). Em dia não útil os dois ficam
ligados desde 18/12/2026 (ver "Caderno por dia de visita").

**Os botões de antes continuam** (`#cadPdf` e o do vendedor com "a rota / todas as rotas da supervisão / todas as rotas
da gerência"), gerando os mesmos arquivos de antes (conferido com dado real contra a main). Dois deles ficam
redundantes — o `#cadPdf` (= Caderno GC e SV com tudo marcado) e a opção "todas as rotas da gerência" do vendedor (=
Caderno das rotas com tudo marcado) — e **ficam** até a KO decidir; a rota e a supervisão do vendedor continuam úteis.

**Nenhuma folha muda**: `montaCaderno`, `montaCadernoVendedor`, `cadernoCompleto` e o HTML de cada folha ficam byte a
byte (as páginas são as do `CAD.htmlPagina` / `CV.paginaHtml`). Testes: Parte BA do `front.test.js` e o bloco "Impressão
por gerência com dado real" do `conferencia_real.test.js`. Com o payload real de 07/12/2026 (dia útil 4/22):

| GC | páginas GC/SV | rotas | páginas das rotas | versos em branco |
|---|---|---|---|---|
| G2 | 12 | 18 | 50 | 11 |
| AT | 9 | 2 | 4 | 0 |
| GU | 9 | 14 | 30 | 2 |
| RI | 9 | 14 | 30 | 2 |
| PO | 6 | 9 | 18 | 1 |

#### Caderno por dia de visita (18/12/2026)

Campo **"Dia de visita"** ao lado do "Nível": abre **sempre em "Hoje"** (a folha de sempre, sem nenhuma mudança) e oferece
de segunda a sexta-feira. O dia escolhido vale para a tela e para todas as exportações ("Caderno GC e SV", "Caderno das
rotas", "Caderno em PDF", o do vendedor e o "Imprimir").

- **O que muda com o dia**: no caderno das rotas, os clientes são os que têm visita naquele dia (o "Dia de visita" da
  base: "Seg - Qui" sai na segunda e na quinta) e o VENDER é a meta do dia deles na data; em todas as folhas, a coluna
  **Meta dia** é a da data. Meta, Real, %, tendência e pré-venda não mudam. O cabeçalho mostra a data da visita.
- **A data** é o próximo dia útil daquele dia da semana dentro do mês (hoje conta). Sem nenhum (feriado ou fim do mês), a
  opção fica desligada: "sem dia útil até o fim do mês".
- **Sábado (e outro dia não útil)**: o "Hoje" do "Caderno das rotas" traz os clientes com visita **hoje** (os mesmos da
  agenda do painel), nunca os da próxima visita: no sábado com antecipação, quem era da segunda e passou para o sábado sai
  no sábado (correção de 19/12/2026; na véspera a tela mostrava a segunda). A folha traz o mês até o último dia útil. A
  **Não há meta do dia** em dia não útil, e a de outro dia nunca entra no lugar (decisão do Fernandes, 19/12/2026): o VENDER
  diz "sem meta do dia", a coluna Meta dia dos itens de volume sai "—" e o título da carteira avisa "sem meta do dia ·
  sábado". O POSITIVAR é o de sempre. O campo ganha a opção "Sábado" quando o arquivo traz o dia; se o arquivo faltar ou
  ainda não tiver o dia, os clientes saem da agenda do próprio painel. O
  "Caderno GC e SV" no "Hoje" é o de sempre.
- **Fechamento do mês**: o campo fica no "Hoje", desligado (não há meta do dia).

Os dados vêm de um arquivo por gerência, `frontend/data/gc/dias_<GC>.json`, fora do `payload.json` (que já está perto do
limite de tamanho) e baixado só quando alguém escolhe um dia. Ele leva o carimbo `MES_LABEL`/`DATA_ONTEM`/`DIA_SEMANA` da
rodada; se não for o do payload aberto, ou se o arquivo faltar, a tela avisa que a carteira do dia não está disponível e
não exporta nada. Quem grava é o `gerar.py` (`gerador/caderno_dias.py`), depois do resto: uma falha não derruba a rodada, e
o arquivo do mesmo dia já publicado fica. Testes: `test_caderno_dias.py` e a Parte DV do `front.test.js`.

### Caderno do vendedor (tela e PDF)

> Frente 2, PN-78 (R-BO-09, R-BO-10, R-BO-11, R-BO-12), 02/12/2026. Uma folha **A4 paisagem por rota**, impressa de
> manhã em **preto e branco**, frente e verso, para o consultor levar na rota. Ainda **não** é usada pelas equipes:
> está pronta para a Karen validar o formato. A medida do VENDER (meta do dia por cliente) ainda vai ser conferida
> contra o painel num dia útil de dezembro — a tela só mostra o que a chave `CADERNO_CLIENTES` trouxer.

**Onde fica.** Back Office → aba **Caderno de Vendas** → **Nível: Vendedor (folha da rota)**. Aparecem o seletor
**Supervisão** (as supervisões com folha, como no nível Supervisão) e o seletor **Rota**, com as rotas da
supervisão que têm página, em ordem natural, rotuladas `<rota> · <primeiro nome do consultor>`. Trocar de gerência
ou de supervisão mantém o nível e escolhe a 1ª rota. Os níveis Gerência e Supervisão ficam exatamente como antes.
Código em `frontend/js/caderno_vendedor.js` (arquivo próprio: a folha do vendedor tem outra orientação, outra
quebra e outra chave do payload, e assim o `caderno.js` das folhas de GC e SV ficou como estava — ele só ganhou o
nível no seletor e três ganchos sem efeito nas folhas de GC e SV).

**Quais rotas têm página.** As que a planilha do vendedor (`frontend/js/caderno_planilha_cv.js`, gerada da
planilha, só leitura) marca com `pagina: true`: mistas, segmentadas e as 12 Cokenet (decisão da Karen de 26/11).
Neutraliza, virtuais e as rotas ocultas das EV* não têm; rota que não está na planilha (hoje a U31, Neutraliza da
UR) também não.

**Segmento da folha** (a caixa preta MISTA / SEGMENTADA): o da rota na planilha do vendedor; nas Cokenet (segmento
vazio na planilha), o da supervisão e, se também vazio, o da gerência — a mesma premissa do Caderno da supervisão.

**Quais itens.** As linhas de cargo **CONSULTOR** da planilha do vendedor com o segmento da rota, mais as linhas de
cargo **TODOS** do `caderno_planilha.js` (valem para todos os níveis). O **ICS GC** usa o segmento da **gerência** (11/12/2026, a mesma regra
das folhas de GC e SV, acima): a rota segmentada numa gerência mista leva a cobertura do ICS GC da mista no placar e
no POSITIVAR (nos itens que a rota tem com meta). Um item por par (fonte, chave), com todos os
programas como selos, na **mesma ordem dos cartões do Caderno** (os 5 macros na frente, depois a ordem dos
programas, empate pela ordem da planilha) — a regra é a mesma função do Caderno (`cadCartoesDe`), não uma cópia.
Venda Zero não entra. Tags FOCO (KS TT) e FOCO 600 (Cervejas 600ml Retornável) como no Caderno.

**Cabeçalho** (uma faixa): as duas logos do Caderno; `ROTA <código>`; a caixa MISTA/SEGMENTADA; o dia da carteira
(`CADERNO_CLIENTES.DATA` em dd/mm/aaaa + `DIA_SEMANA`; sem a chave, `Dia útil <DIA_HOJE> de <T>`); **Consultor**,
**Supervisor** e **Gerente** (`GERENTE_NOMES`; sem a chave, o rótulo sai) com primeiro + último nome ("ROTA SEM
VENDEDOR" ou vazio = "Sem vendedor"); e a caixa "Dia útil `DIA_ONTEM` de `T` · ritmo esperado `PACE_ONTEM_PCT`%"
(no fechamento, "Fechamento `<mês>`").

**À esquerda: "Desempenho da rota no mês"** — repetido em todas as **frentes** da rota (o verso não tem o placar;
"Frente e verso", abaixo). Blocos **Volume**,
**Faturamento** (B2B em R$) e **Cobertura**; uma linha por item, o nome e, embaixo e menores, os selos. Colunas
**Meta · Real · Dif · % · Tend. (cobertura: Ritmo) · Pré-v. · Meta dia** (a R. M.A saiu em 09/12/2026). Ao lado do %: **▼ cheio = atrás**
e **△ contorno = no ritmo** (a regra do ATRÁS/NO RITMO do cartão, com os valores crus; no fechamento e sem meta,
nada). **Nenhuma conta nova: cada célula é a célula da linha desta rota no cartão do mesmo item na folha da
supervisão.** O placar chama o próprio `montaCaderno` da folha da supervisão, só que com os itens do consultor
(`escopo.cartoes`), e lê de lá a linha da rota — mesmo valor e mesmo formato (volume com 1 casa, cobertura inteira,
R$ inteiro, Tend./Ritmo inteiros, "—" sem meta, "sem dado" sem o item; no fechamento Tend., Ritmo e Meta dia em
"—"). Item que a rota não tem: a linha com "sem meta" / "sem dado", como no cartão.

**À direita: "Carteira de clientes · o que falta hoje"** — os clientes de `CADERNO_CLIENTES.ROTAS[rota]`, em
**ordem alfabética pelo nome** (desde 16/12/2026, pedido do Fernandes; era a ordem do `CLIENTES_HOJE`): pt-BR, sem
diferença de acento nem de caixa, empate pelo PV, e cliente sem nome no fim (`cadCvOrdemNome`), com o nome do
`CLIENTES_HOJE` ou do `CLIENT_ROSTER`. Um cliente por linha, separados por um traço cinza:

- **PV e segmento** (04/12/2026): embaixo do nome, na coluna do nome, menor (6,5 px) e em cinza escuro,
  `PV 1234567 · Boteco` — o código do cliente e o segmento dele (o mesmo `SEGS[c[2]]` que o KS TT usa, do
  `CLIENTES_HOJE` ou do `CLIENT_ROSTER`), com a 1ª letra maiúscula; sem segmento, só o PV. Nada depende de cor;
- **ícone de celular** antes do nome com `b2b = 1` (Digitalizado B2B = Sim); com 0 ou sem informação, o nome direto;
- **VENDER** (formas **cinza**, rótulo curto + quantidade em **negrito**, 1 casa): os itens de **volume** da folha
  que estão no `vender` do cliente com meta > 0, na ordem da folha, achados pelo **nome** em `IND_VOL` (nunca pela
  posição). O faturamento nunca entra; o `VOL DEL VALLE FRUT` (extra do painel) nunca aparece — quem aparece é o
  `DEL VALLE FRUT` que a planilha pede, para o item não sair duas vezes. `vender = null` (meta do dia não carregada)
  = o texto cinza "meta do dia não carregada"; `[]` = nada;
- **POSITIVAR** (formas **pretas**, texto branco): os itens de **cobertura** da folha que o cliente ainda não comprou
  no mês (bit 0 no `cobertos`, pelo índice do **nome** em `IND_COB`), só os que a **rota** tem com meta > 0 (o
  indicador da rota no payload, ou o bloco do item na `CADERNO_ITENS`), e o **KS TT só para cliente de Lanchonete,
  Boteco, Restaurante e Padarias** (segmento do `CLIENT_ROSTER`). O B2B de cobertura aparece quando o cliente não
  comprou pelo B2B no mês. Item que não está no `IND_COB` fica fora (não dá para saber se comprou: nunca "não comprou"
  inventado);
- à direita, **positivado / total**: dos itens de cobertura válidos para o cliente (os mesmos do POSITIVAR), quantos
  ele já comprou / quantos são.

Na **mista** o nome divide a 1ª linha com o VENDER e o POSITIVAR vem embaixo; na **segmentada** o nome divide a 1ª
linha com o POSITIVAR e o VENDER vem embaixo, na largura toda.

**Sem a carteira** (fechamento, dia não útil, payload antigo ou rota sem clientes na chave): a coluna da direita traz
só "Carteira do dia indisponível (fechamento, dia não útil ou dado não carregado)" e a folha sai com o placar. Nunca
valor simulado. **Hoje (02/12/2026) o payload da main está em fechamento e sem a `CADERNO_CLIENTES`**: a carteira com
dado real só aparece depois do primeiro "Atualizar dados" num dia útil com o gerador do PR #72.

**Rodapé**: legenda (VENDER cinza, POSITIVAR preto, ▼/△, o ícone do B2B, positivado / total e as tags), as
definições das colunas (o mesmo texto do Caderno), **"Visitas realizadas ______ / N"** (N = clientes da carteira) e
`ROTA · SV · GC · folha i/n`.

**Frente e verso (R-BO-09, R-BO-10; KO de 04/12/2026).** As folhas de cada rota alternam:

- **Frente** (folhas 1, 3, 5…): cabeçalho + placar + carteira, **no máximo 20 clientes** — a constante única
  `CAD_CV.maxClientes` no topo do `caderno_vendedor.js` (a quebra, os testes e esta documentação leem dela);
- **Verso** (folhas 2, 4, 6…): cabeçalho + carteira + rodapé, **sem o placar**; a carteira ocupa a folha toda em
  **duas colunas** de clientes, cada uma com o desenho da carteira da frente (a mesma grade nome | formas |
  positivado / total), a da esquerda e depois a da direita, na ordem alfabética da carteira; **no máximo 40 clientes** —
  `CAD_CV.maxClientesVerso` (= 2 × `maxClientes`). PREMISSA: duas colunas; se a Karen preferir uma coluna larga, é a
  única coisa a trocar. As duas colunas têm 532,5 px cada (a carteira da frente tem 545: duas de 545 não cabem nos
  1.081 px da folha) e a conta da altura usa a largura de cada uma. Verso com poucos clientes = só a coluna da esquerda;
- a quebra é frente até 20, verso até 40, frente até 20…; **rota com número ímpar de folhas ganha no fim o verso em
  branco, só com o cabeçalho** — toda rota começa numa frente, também no PDF da supervisão e da gerência.
  "Visitas realizadas ______ / N" (N = a carteira inteira) e "folha i/n" saem em toda frente e todo verso com clientes.

**Nada é cortado**: além do teto, a quebra é pela **altura**, calculada com constantes (como o `cadLinhasGrade` dos
cartões): cada linha de nome ou de formas tem 12 px, a linha do PV 8 px (`CAD_CV.id`), o cliente tem 8 px de borda e
padding, e cada carteira (a da frente e cada coluna do verso) tem 644 px úteis (o corpo da folha tem altura fixa de
660 px, `CAD_CV.corpo` = `--cv-corpo` do CSS). Cliente cuja linha não cabe ganha uma 2ª (ou 3ª) linha de formas e a
folha leva **menos** clientes. As larguras dos textos são estimadas **por cima** (tabela da Inter no peso 800,
`CAD_CV_EM`), então o navegador nunca precisa de mais linhas do que a conta previu (os testes medem). O cliente nunca é
partido entre folhas.

- **O que a linha do PV custa**: o cliente mais leve (nome e PV, nada embaixo) passou de 20 para 28 px e o "típico"
  (nome + VENDER em cima e POSITIVAR embaixo) de 32 para 40 px. Medido com carteira SIMULADA sobre as agendas e os
  nomes reais do payload de 04/12/2026 (213 rotas com página; a chave real ainda não existe), na 1ª frente das 176
  rotas com mais de 20 clientes: carteira típica 15,4 → **12,8** clientes (mín. 14 → 12, máx. 20 → 16); pior caso
  14,0 → **12,9**. Um verso cheio leva 24 a 28 clientes (média 25). Com o verso, as folhas caem: típica 606 → **492**,
  pior caso 670 → **484** (sem a linha do PV seriam 438 e 458).
- **20 na frente só com clientes leves**: 20 × 28 = 560 px cabem; 20 clientes de 40 px (800 px) não — a frente leva
  16. Com `maxClientes: 25`, a frente levaria 23 clientes leves.

**Tudo preto e branco**: nada depende de cor (▼/△, forma cinza x forma preta e o negrito levam o sentido). Nenhuma
letra abaixo de 6,5 px.

**PDF.** No nível Vendedor, o botão **Caderno do vendedor em PDF** com um seletor ao lado: **a rota**, **todas as
rotas da supervisão** ou **todas as rotas da gerência** (na ordem da tela, cada rota com as suas frentes e versos e o
verso em branco quando ímpar: toda rota começa numa página ímpar). Mesmo molde do PDF do Caderno (palco fora da tela, fontes carregadas, html2canvas escala 1,5, JPEG
0,85, uma página por vez, pergunta acima de 12 páginas antes de carregar as bibliotecas, "Sem conexão para gerar o
PDF" na falha), em **A4 paisagem** (1123 × 794 px). Nome `Caderno_Vendedor_<ROTA|SV|GC>_AAAAMMDD.pdf` com a data do
**payload** (`CADERNO_CLIENTES.DATA`; sem ela, a do último dia útil fechado), título `Caderno do Vendedor · <escopo> ·
dia útil D/T`, autor Comercial Bandeirantes e `Folha X de Y` do PDF inteiro no pé. Com o payload real de 02/12/2026
(sem a carteira: uma folha + o verso por rota): G2 com 18 rotas = 36 páginas, GU 28, RI 28, PO 18.
Desde 07/12/2026 há também o botão **Caderno das rotas**, em qualquer nível, com o seletor de páginas e o
"Imprimir" (ver "Impressão por gerência", acima); este botão continua como era.

**Matinal**, como o Caderno: só o `payload.json` (nada do `online.json` nem dos campos de hoje) e nenhum relógio — a
data vem do payload. `montaCadernoVendedor(P, escopo)` é pura (sem DOM, sem `ONLINE`, sem `Date`).

**Venda Zero e geladeiras no caderno do vendedor (15/12/2026).** Três acréscimos, nenhum dado novo do back-end:
- **Reversão no placar**: o último bloco do "Desempenho da rota no mês" é **Reversão**, com a linha **VENDA ZERO** e as
  colunas **Meta · Real · Reverter · %** (as três últimas colunas do placar ficam vazias). Cada célula é a da linha da
  rota no cartão de Reversão da folha da SUPERVISÃO (o `montaCaderno` da SV com `escopo.reversao`), como o resto do
  placar; ▼ com algo a reverter, △ sem. Fora no fechamento e quando a supervisão não tem a Venda Zero.
- **Cliente na Venda Zero**: quem está no `VENDAZERO_CLIENTES` da rota ganha **"• VDZ"** (VDZ sublinhado) antes do nome
  e a forma **VDZ** no fim do POSITIVAR. A marca e a forma saem quando o cliente compra e deixa a lista do payload, na
  atualização seguinte (o caderno é matinal: o `revertido` do online de hoje não é lido). O VDZ não entra no
  positivado / total, que é dos itens de cobertura.
- **Geladeiras**: a linha embaixo do nome ficou "PV 123 · Boteco · 2 geladeiras" — o 4º valor do `COMODATO_CLIENTE`
  do cliente (as geladeiras Total Ko em comodato, o mesmo número da tag da busca), só com 1 ou mais.

**Como validar o formato** (sugestão para a Karen, quando houver carteira no payload): uma **mista** (ex.: 211, na
SV.G2.1), uma **segmentada** (ex.: 411, na AT) e uma **Cokenet** (ex.: T07 na SV.G3.3, que herda o segmento da G3,
ou T24 na SV.PA.4). Hoje, sem a carteira, dá para ver o placar, o cabeçalho, o rodapé, a frase de indisponível e o
verso.

### Back Office para staff (menu lateral, Resumo com prioridades e telas por item)

> 02/12/2026. Só front (`frontend/js/backoffice_staff.js`, global `BOS`). **Nenhum número novo e nenhum número do
> painel muda**: cada valor sai das funções que o painel já usa (`agrega`, `ritmoGrupo`, `itensEm100`, `rotasInc`,
> `agendaDe`, `dimDados`, `evoDe`, `NUCLEO.mesAnterior`, `noDia`, `doRoster`...). A Tabela por categoria (R-BO-03), o
> Excel dela e o Caderno (GC, SV e vendedor) ficam como estavam; o menu só os abre.

**Menu sem rolagem, hora do online com cor e "D-1" (17/12/2026, pedido do Fernandes).** No PC (>= 1000 px) o menu fica
mais compacto em quatro faixas de altura de tela (bloco "Menu do Back Office sem rolagem no PC" no fim do CSS do Back
Office) e cabe sem rolar de 1080 até ~600 px de altura (antes rolava em 1440x900, 1366x768 e 1280x720). A hora do online
no menu (`.bosMHora`) tem a cor da etiqueta do painel (`statusAtualizado`: `.bosMHoraV` verde dentro da janela de vendas,
`.bosMHoraR` vermelho fora; o tique de 1 min do `atualizarStatusTag` troca a cor). "Dados até dd/mm" virou "D-1: dd/mm"
no menu e na etiqueta das telas (`DATA_ONTEM`; no fechamento continua "dados até"). Nos antes x depois contra fronts
antigos, `desfazD1` (front.test.js) volta o texto e tira o span da hora.

**Rodapé do menu travado no fim da tela (23/12/2026, pedido do Fernandes).** No PC, "Exportar tudo", "Atualizar",
"Entrada" e a assinatura (`.bosMRod`) ficam no fim da tela, como no painel lateral das outras telas. Se o menu precisar
rolar (tela muito baixa), o rodapé continua à vista. "Atualizar" e "Entrada" têm a setinha e a casinha do painel lateral
(`icoBtn` copia o SVG do `index.html`); a setinha gira enquanto o painel atualiza. Com o menu recolhido, ficam só os dois
ícones no fim da tela. No celular, só os ícones são novos. Teste: Parte AT (12).

**Entrada (pedido da Karen, 02/12/2026).** O BACK OFFICE pede **só a senha** (o mesmo hash, a mesma mensagem, a
sessão com `v: SESSAO_VERSAO` e a virada das 05:00 de sempre). Não há mais a 2ª etapa da caixa: a página abre direto
**na gerência do acesso guardado** (quando o guardado foi descartado na virada do dia ou por ser de uma versão antiga)
ou, sem ele, **na 1ª gerência com dados**. A casa apaga o acesso e esquece a gerência. A Diretoria não muda.

**Gerência: um filtro só, no menu.** O seletor **Gerência** do menu lateral vale para **todas as páginas** (Resumo, as
telas novas, a Tabela e o Caderno) e fica no acesso guardado (recarregar reabre nela). Ele tem as 16 gerências
separadas e, no grupo "Agrupada", a **MATRIZ** e os pares (PA+DI, GU+PO, IT+MO, UR+RI). **As visões agrupadas valem só
na Tabela** (lado a lado, sem soma, R-BO-03); nas outras páginas, que são sempre de uma gerência, um grupo vale como a
**1ª gerência dele** (decisão da Karen, 02/12/2026). Os seletores de gerência da Tabela (`#boGc`) e do Caderno
(`#cadGc`) continuam no HTML, com o mesmo valor, mas não aparecem.

**Menu lateral (escuro).** A logo do painel, "Back Office", "Desempenho de Rotas", a caixa com o **ritmo esperado**
(`PACE_ONTEM_PCT`), "Hoje dd/mm · dia útil D de T" (a data sai do payload, `cadDataHoje`; no fechamento, "Fechamento <mês>") e "Dados até dd/mm ·
online hh:mm". Seções, com o número à direita:

| Seção | Telas (número) |
|---|---|
| Geral | Início (o Resumo com as prioridades) · Resumo de vendas |
| Matinais | Caderno · Painel de ritmo (as páginas do PDF) · Sem compra (sem compra no mês) · Venda Zero (a reverter) |
| Volume | Tendência (x/5) · Canal, marca e KA (em construção) · Evolução (em construção) |
| Coberturas | ICS GC (x/n) · Novos Negócios (x/n) · Todos a Bordo (itens na meta) |
| Consultas | Base de clientes (base) · Estrutura comercial (n rotas) · Fechamentos (os 3 meses anteriores) |

As seções e os nomes curtos ficam no `MENU` do `backoffice_staff.js` (22/12/2026, pedido do Fernandes: nenhum nome se
repete, nem entre item e seção). O título de cada tela, as abas do Excel e a ordem delas continuam com o `TELAS`.

**Matinais (14/12/2026).** A seção "Matinais", logo depois da Geral desde 22/12/2026, reúne o Caderno de Vendas, a Análise sem compra e a Venda
Zero, no lugar da antiga "Já existentes". A **Tabela por categoria saiu do menu**: nenhum item a abre (o código dela no
`backoffice.js` não mudou e os testes da R-BO-03 a abrem pelo `BOS.vai('tabela')`). As telas, os números, os filtros e o
Excel não mudam; o "Exportar tudo" mantém a ordem das abas de antes.

**Painel de ritmo nas Matinais (14/12/2026).** O Painel de ritmo é uma tela das Matinais, aberta pelo menu como as
outras: ela mostra as páginas do PDF (as mesmas do `montaRitmo` + `RT.desenhaPagina`, encolhidas para a largura do
bloco) e o botão **Exportar PDF** da faixa gera o arquivo pela rotina de sempre (`RT.exporta`). O botão "Painel de
ritmo" saiu da faixa das outras telas (também das Análises da Diretoria, da Gerência e da Supervisão, que usam a mesma
faixa); lá fica só o "Exportar Excel". Nesta tela a **visão agrupada do filtro de Gerência do menu vale**: MATRIZ =
as páginas de G1, depois G2, depois G3, e cada par (PA+DI, GU+PO, IT+MO, UR+RI) = as páginas das duas, cada gerência
com a página dela e as das supervisões, sem somar nada; com o grupo, Supervisão e Rota da faixa ficam desabilitadas.
Com uma gerência, a faixa vale como antes (supervisão = a página dela; rota = a supervisão dela). No fechamento: o
aviso "Indisponível durante o fechamento" e o botão desligado. A tela não entra no "Exportar tudo" (o arquivo dela é o
PDF).

**Itens do relatório no Painel de ritmo (22/12/2026).** Acima das páginas, a tela tem a barra "Blocos" do Resumo de
vendas (`RT.barraBlocos`, `#rtBarra`, `button[data-rt-bl]`): Volume, ICS GC, Novos Neg., Todos a Bordo e Prêmia Band.
Começa com Volume + ICS GC; pelo menos um fica ligado. A escolha vale para as páginas da tela e para o PDF da faixa, e
fica enquanto o painel estiver aberto. O botão da Tabela e o antigo da barra do Resumo exportam sempre o padrão.

Rodapé: **Exportar tudo (Excel)**, **Atualizar**, **Entrada** e o crédito. No PC o menu é fixo e recolhe («/»); abaixo
de 1000 px vira uma faixa que rola de lado no topo (a página nunca rola de lado).

**Faixa de filtros** (só nas telas novas): Supervisão (as visíveis + "Neutraliza"), Rota (as da supervisão, ou as da
gerência), Dia de visita (Todos, Hoje, Seg…Sáb), Canal e Key Account. Dia vale só nas telas de clientes; Canal e KA
nas de clientes e na Cliente · canal · marca · KA; fora delas ficam desabilitados com o `title` "Vale só para as
telas de clientes". À direita: **Exportar Excel**; na tela Painel de ritmo, no lugar dele, **Exportar PDF** (o mesmo
`RT.exporta`, com o escopo da faixa: gerência = as páginas da GC e das SVs; supervisão = a dela; Neutraliza = a
gerência; rota = a supervisão dela; MATRIZ e pares do menu = as páginas de cada gerência do grupo).

**Resumo.** Título "Resumo da gerência / da supervisão / da rota" com a etiqueta do dia.

1. **Prioridades de hoje**: a barra da agenda (já compraram x sem compra, `agendaDe`) e até cinco itens numerados, em
   ordem fixa; o que não tem nada a mostrar some e a numeração segue. (1) **Venda Zero**: o `gap` do escopo, em
   equipamentos, e as 3 rotas de maior gap (empate: menor código); some com 0 e no fechamento. (2) **Sem compra**:
   "Visitar os N clientes sem compra da agenda de hoje" + "Mais na X (n), Y (n) e Z (n)" e a Neutraliza à parte; em
   dia não útil, o sem compra do mês. (3) **ICS GC**: os itens fora do ritmo (sem Imperdoáveis e sem a VZ) pelos
   clientes que faltam, com a supervisão (ou rota) mais distante. (4) **Atenção**: a unidade com MAIS indicadores
   abaixo (volume fora da tendência — no fechamento, Real ÷ Meta — e ICS/NN fora do ritmo, cada item uma vez);
   desempate pela menor tendência de Refrigerantes, depois o menor código; fora Neutraliza e ocultas; não existe no
   nível rota. (5) **Estrutura**: rota sem vendedor (fora Neutraliza, virtuais e EV*), supervisão sem supervisor e
   gerência sem `GERENTE_NOMES`. Cada item tem "Abrir … →". **Desde 07/12/2026 em CAIXAS** (bloco "Prioridades de
   hoje em caixas", abaixo): a regra saiu para o `frontend/js/prioridades.js` e é a mesma da aba Executiva; ordem,
   números, textos e links não mudaram.
2. **Cartões**: CLIENTES (Base, Compraram + % da base, Sem compra + "% · n hoje") e RESULTADO (Volume x/5 com as
   categorias abaixo, Coberturas x/n = ICS GC + Novos Negócios, Venda Zero a reverter + meta). Os mesmos números dos
   cards e KPIs do painel; cada cartão abre a tela dele. **Coberturas** soma os dois KPIs do painel (ARTD KO conta
   nos dois, como lá): o protótipo mostrava 9/13 com ARTD uma vez só.
3. **Os 5 medidores da Executiva** (o mesmo HTML: o `pintaMedidores` do painel, desenhado e copiado; o `#exGauges` do
   painel volta intacto). Clicar abre a Tendência por categoria.
4. **ICS GC · quantos clientes faltam**: item · faltam · real/meta · GC · cada supervisão, por faltam decrescente e
   "meta ok" no fim, com o selo "x de n no ritmo (ICS GC + Novos Neg.)". **Cor pelo ritmo do dia**: verde no ritmo
   (`onPace`); âmbar até 10 p.p. abaixo do ritmo esperado; vermelho mais que isso, com ▼; "—" sem meta.
5. **Novos Negócios e Todos a Bordo** lado a lado (Todos a Bordo só nas rotas com o item, `rotasInc`).
6. **Mapa de calor por rota**, um bloco por supervisão: % comprou (verde ≥ 90 · âmbar 80–89 · vermelho < 80), sem
   compra hoje (âmbar 5–9 · vermelho ≥ 10) e VZ a reverter (âmbar 10–19 · vermelho ≥ 20). A Neutraliza vem por último,
   em cinza, com a etiqueta e a VZ "—".
7. **Por supervisão** (na supervisão, por rota): rotas, base, compraram, sem compra, Vol. x/5, Cob. x/n e VZ; o total
   em cima e a Neutraliza por último, em itálico.

As faixas e os 10 p.p. são constantes no topo do `backoffice_staff.js` (`FAIXAS_MAPA`, `AMBAR_PP`), não no
`config.js`; o "3 rotas" das prioridades é o `PRIO.TOP` do `prioridades.js` (o `TOP_PRIORIDADE` do
`backoffice_staff.js` o lê).

**Telas por item.** **Base de clientes** e **Análise sem compra** (Todos = `SEM_COMPRA_MES`; Hoje = `SEM_COMPRA_HOJE`
da agenda, com quem pediu online riscado): cartões, "Por dia de visita" (`noDia`), "Por rota" e a lista com busca por
nome, PV ou rede (até `CONFIG.LIMITE_LISTA` na tela, "+ N clientes"; a lista inteira no Excel); sem virtuais, EV* e
ocultas. **Tendência por categoria**: a matriz unidade x 5 macros (% em destaque, "Meta · Real" embaixo; verde ≥ 100).
**Cliente · canal · marca · KA**: os modos do "Abrir por" da Executiva (`dimDados`), com a nota da Meta NEG e o
seletor de categoria. **Evolução**: o mês atual x `MES_ANTERIOR`. **ICS GC / Novos Negócios / Todos a Bordo**: a
matriz item x (total + supervisões + Neutraliza) com a régua de cor do Resumo. **Venda Zero**: por rota (Meta · Real ·
Reverter · peso), Neutraliza fora, equipamentos num bloco recolhido; no fechamento, "Venda Zero indisponível no
fechamento". **Estrutura**: gerência → supervisões → rotas, com as faltas destacadas (ocultas e virtuais fora).

### Prioridades de hoje em caixas (Back Office e aba Executiva; 07/12/2026)

As prioridades (R-BO-13) viraram **caixas lado a lado** e passaram a aparecer **também na aba Executiva**, com a
MESMA regra. Só front: nenhum número novo.

- **Regra única e pura**: `frontend/js/prioridades.js` (global `PRIO`, carregado logo depois do `nucleo.js`).
  `PRIO.monta(P, {nivel, gcs, sv, rota})` só lê o payload e o escopo (sem DOM, sem online, sem relógio) e soma pelo
  `NUCLEO.agrega` — os números dos cards. Devolve os itens na ordem fixa (1 Venda Zero, 2 sem compra, 3 ICS GC,
  4 atenção, 5 estrutura), com a numeração que segue quando um some. O que era o `prioridades()` do
  `backoffice_staff.js` foi MOVIDO para lá sem mudar nada no nível gerência, supervisão e rota (conferido: mesmo
  texto, item a item, nas 16 gerências e numa supervisão de cada uma, com dado real). `PRIO.caixas(...)` desenha.
- **A caixa**: etiqueta em texto com o número (`VENDA ZERO`, `CLIENTES`, `COBERTURAS`, `ATENÇÃO` para a "atenção" —
  a unidade com mais indicadores abaixo —, `ESTRUTURA`), título em negrito com o número, uma ou duas linhas de
  detalhe e o link "Abrir … →". Quatro por linha a partir de ~760 px de largura do bloco, duas entre ~440 e 760
  e uma abaixo (o celular empilha); a cor fica só na faixa de cima e na etiqueta escrita, nunca como única
  informação. Na impressão, os links somem.
- **Back Office (Resumo)**: a lista numerada virou as caixas; a barra da agenda continua acima delas, os links
  abrem as mesmas telas e a aba "Prioridades" do Excel não mudou.
- **Aba Executiva**: bloco "Prioridades de hoje" logo depois dos KPIs, com o dia e quantos clientes há na agenda.
  Escopo = o que a Executiva mostra (inclusive o escopo do nível acima): Diretoria = **ranking entre as gerências**
  (Venda Zero e sem compra pelas 3 gerências com mais; ICS pela gerência mais distante; atenção = a gerência com
  mais indicadores abaixo; estrutura com as gerências com mais faltas; a Neutraliza não vem à parte); gerência ou
  grupo = supervisões; supervisão = rotas. **PREMISSA: no escopo de uma rota o bloco NÃO aparece** (a Executiva da
  rota já tem "O que falta hoje", "Venda Zero da rota" e "Clientes de hoje", PN-60). Links: Venda Zero → cascata
  da Venda Zero; sem compra → gaveta Sem compra (no "Todos" em dia não útil); ICS → cascata do item mais
  distante; atenção → a cascata do indicador já aberta na unidade; estrutura só texto. A caixa **CLIENTES** da agenda
  de hoje (dia útil, fora do fechamento) tem também **"Abrir a agenda de hoje →"**, que rola até o bloco "Agenda de
  hoje" e põe o foco no título dele (KO, 07/12/2026; o texto e os números da caixa não mudam).
  **Desde 10/12/2026 (KO) a caixa ESTRUTURA não aparece na Executiva**, em nenhum perfil nem escopo: as outras quatro
  continuam, numeradas 1, 2, 3, 4 conforme as que existirem. No Resumo do Back Office ela continua como antes. A regra
  (`PRIO.monta`) não mudou: quem tira a caixa é o `pintaPrioExec` do `app.js`. Com o dado real de 10/12/2026 ela
  aparecia em 13 dos 34 escopos conferidos (Diretoria, 8 gerências, IT+MO e 3 supervisões).
- **Fechamento e dia não útil**: as regras de antes — no fechamento somem a Venda Zero e o sem compra de hoje (fica
  ICS, atenção pelo Real ÷ Meta e estrutura); em dia não útil o sem compra vira o do mês.
- **Testes**: Parte AW do `front.test.js` (variantes `prio`, `priosab` e `priofech`; recontagem INDEPENDENTE em
  `frontend/tests/prioridades_invariantes.js`; rota sem bloco; BO = Executiva; larguras e teclado) e o bloco
  "Prioridades de hoje com dado real" do `conferencia_real.test.js`. Os antes x depois da Executiva comparam o
  `#exec` sem o `#exPrio` (`execHtml`).

**"Em construção"** só em três pontos, porque o dado não existe no payload: a tendência por cliente/canal/KA, a marca
e o ano anterior.

**Fechamento**: "Realizado x Meta" no lugar da tendência, Venda Zero indisponível e "Fechamento <mês>" na etiqueta e no
menu; o Painel de ritmo fica desabilitado, como no painel.

**Excel.** "Exportar Excel" (faixa) = o que a tela mostra; "Exportar tudo (Excel)" (menu) = uma aba por tela + a de
**Metadados** (filtros, data do payload, hora do online e a regra de cada coluna). ExcelJS pelo `CONFIG.CDN`, números
como número já arredondados, "—" = célula vazia, nenhuma fórmula. Nome `BackOffice_<Tela|Completo>_<GC>_AAAAMMDD.xlsx`
com a data do **payload** (`RT.diaArq()`).

**Testes.** Parte AT do `front.test.js` e `frontend/tests/backoffice_staff_invariantes.js` (recontagem INDEPENDENTE
do payload, sem nenhuma função do front); com dado real, o bloco "Back Office para staff com dado real" do
`conferencia_real.test.js` (G2, AT, GU, RI e PO na GC, na 1ª supervisão e numa rota; antes x depois contra a main
`0e09f32`: Tabela em HTML e Excel, Caderno GC/SV e do vendedor, Executiva e cards; 360 a 1440 px com o menu aberto e
recolhido).

### Análises da Diretoria, da Gerência e da Supervisão (item do menu lateral; KO, 10 e 11/12/2026; só front)

Nos perfis **Diretoria, Gerência e Supervisão** (desde 11/12/2026; até então só na Diretoria), um item a mais no menu
lateral, **"Análises"**, em 2º lugar, logo abaixo da aba executiva (desde 23/12/2026; antes era a última) (no PC, uma linha a mais no painel lateral, com ícone no mesmo desenho; no
celular, mais uma aba na barra que rola de lado). A Rota e o Back Office não ganham o item. Ao clicar, a área principal mostra uma barra com quatro botões — **Análise sem compra · Fechamentos · Estrutura
comercial · Venda Zero** — e, abaixo, **a MESMA tela do Back Office para staff**: mesmos números, mesmas colunas, a mesma faixa de filtros
(supervisão, rota, dia, canal, Key Account, Painel de ritmo) e o mesmo "Exportar Excel" da tela. Nenhuma conta nova.

- **Como**: o `backoffice_staff.js` ganhou um segundo anfitrião para as telas (`BOS.analise`): as funções de montagem
  (`MONTA`), a faixa e o Excel são os de sempre; a Diretoria tem estado próprio (gerência, supervisão, rota, filtros e o mês
  aberto nos Fechamentos), trocado pelo do Back Office só durante cada chamada (`emDir`), e os eventos da tela rodam de
  novo dentro dele. O Back Office não mudou (antes x depois byte a byte). A página (`#ana`) é montada pelo `app.js`
  (`pintaAnalises`) só enquanto aberta e sai do DOM ao trocar de aba.
- **Gerência**: com uma gerência no filtro da Diretoria, as telas usam ela. Com **"Todas as gerências"**, a barra da página
  ganha um seletor (as 16 separadas, na ordem do painel, sem dados = desabilitada; padrão = a 1ª com dados). As três telas
  são por gerência no Back Office e **nenhuma delas sabe mostrar a BAND** (o `FECH.monta` também é por gerência).
- **Gerência e Supervisão (11/12/2026): o escopo segue a trava do acesso** (`escopoAnalises` no app.js):
  - **Gerência**: as telas abrem na gerência do acesso, sem seletor; supervisão e rota da gerência se escolhem na faixa,
    como no Back Office. **Grupo** (IT+MO, PA+DI, GU+PO, UR+RI): com uma das duas no filtro lateral, ela; no Total, a barra
    ganha o seletor **só com as duas** (padrão = a 1ª com dados; premissa). Nenhum caminho leva a outra gerência.
  - **Supervisão**: a gerência dela, com a **supervisão travada** na do acesso (o seletor da faixa só tem ela e nenhum
    evento a troca); a rota se escolhe entre as dela. Fechamentos = a visão da supervisão (as rotas dela no mês, como o
    `FECH.monta` faz com `sv`); Estrutura comercial = a supervisão e as rotas dela (o corte que a tela já tem).
  - O filtro lateral de supervisão do perfil Gerência e o escopo do nível acima da Executiva (BAND / GC) **não** valem
    aqui; a escolha na faixa não muda a entrada, o `sel` das outras abas, a sessão guardada nem a validação do acesso.
  - Painel lateral: com o item a mais, o menu da IT+MO passava 10 px da tela em 1280x720; em tela baixa (até 820 px de
    altura), só na Gerência e na Supervisão, as abas ficam 1 px mais baixas em cima e embaixo (a Diretoria não muda).
- **Venda Zero em painel (15/12/2026)**: 4º botão, **Venda Zero**, nos três perfis. Em vez da tabela do Back Office,
  um painel: cartões (A reverter, Meta, Real, Revertidos hoje, Na agenda hoje) e uma **caixa por unidade** (supervisões
  da gerência ou rotas da supervisão; numa rota, ela só; Neutraliza fora), do maior para o menor a reverter, com a
  barra Real x Meta. Toque na caixa = **gaveta** com as rotas da unidade (toque numa rota = a gaveta da rota, com
  "← voltar") e os **clientes** a reverter (a lista da cascata da Venda Zero: barra de dias, revertidos riscados). O
  botão "Todos os clientes" abre o escopo inteiro. Nenhuma conta nova (o `agrega` das rotas, os números da tabela do
  Back Office), e o **Excel é o mesmo** da tela do Back Office, que **não muda**. No fechamento, o aviso de sempre.
  Gerência, Supervisão e Rota leem o arquivo da própria gerência (`gc/payload_<opção>.json`): `VENDAZERO_CLIENTES`,
  `REVERTIDO_HOJE` e `OPORTUNIDADE_HOJE` são por rota e estão nele. Testes: Parte VZA do `front.test.js`.
- **Só carrega quando alguém clica**: o `fechamentos.json` é buscado na 1ª abertura da tela Fechamentos, como no Back
  Office; a Executiva e as outras abas não mudam.
- Sair de "Análises" volta ao painel como estava; a tela e a gerência escolhidas ficam guardadas enquanto a página está
  aberta (cada entrada zera os filtros das telas). O acesso guardado, a sessão, a casa e a virada das 05:00 não mudam.
- **Testes**: Parte DA do `front.test.js` (item só na Diretoria nos 5 perfis; cada tela = a do Back Office em G2, AT e IT,
  pelo filtro e pelo seletor, com e sem supervisão: corpo, faixa e abas do Excel; o Excel baixado célula a célula; carga
  só ao clicar; antes x depois contra `b10bc9e`; 360/390/1000/1440 px) e o bloco "Análises da Diretoria e a ESTRUTURA só
  no Back Office, com dado real" do `conferencia_real.test.js`. Gerência e Supervisão: Parte DB do `front.test.js` (cada
  tela = a do Back Office em G2, AT, IT+MO e SV.G2.1/SV.AT.1/SV.IT.1; a trava; o Excel baixado; carga só ao clicar; painel
  lateral nas 4 resoluções; antes x depois contra `69c4e8a`; 360/390/1000/1440 px) e o bloco "Análises na Gerência e na
  Supervisão, com dado real" do `conferencia_real.test.js`.

### Resumo de vendas nas Análises (KO, 16/12/2026; mockup aprovado pelo Fernandes; só front)

Para o supervisor mandar ao vendedor no meio e no fim do dia o andamento de hoje. `frontend/js/resumo_vendas.js` (global
`RV`), CSS entre `/* Resumo de vendas nas Análises` e `/* fim do Resumo de vendas nas Análises */` no `app.css` (só `.rv*`).

- **Onde**: botão "Resumo de vendas" no item "Análises" da Diretoria, da Gerência e da Supervisão (`TELAS_ANA`, `escopoRv`
  no `app.js`: o escopo é o do filtro do painel — Diretoria "Todas" ou a gerência do filtro; Gerência = a do acesso, o grupo
  no Total, ou a supervisão do filtro; Supervisão = a dela) e a seção "Geral" do menu do Back Office, depois do
  Início (`backoffice_staff.js`, tela `resvendas`: a gerência do menu, a supervisão da faixa; fora do Excel).
- **A barra de antes sai das abas**: `CONFIG.RESUMO_NA_EXECUTIVA` = `false` esconde a `.rsBox` ("Gerar resumo de vendas" /
  "Painel de ritmo") em todos os perfis. O link `?resumo=` continua; o Painel de ritmo segue no Back Office (Matinais).
  `true` traz a barra de volta. Os testes antigos servem o config.js com `true` (`trocaRsBox`, `senha_teste.js`).
- **Três visões**: "Por <nível>" (uma pessoa por coluna, com o total do macro na 1ª: M.dia · Online · Dif; Diretoria em
  faixas de 8 gerências; "Bateram a meta do dia" x/n por bloco), "Rota" (seletor de rota do macro; Meta | Real | Meta dia |
  Online | Dif e quatro cartões) e "Consolidado <macro>" (o mesmo para todas as rotas do escopo). Colunas como o Resumo de
  antes: gerência = total + supervisões visíveis (o total soma tudo, Neutraliza e virtuais inclusive); supervisão = total +
  as rotas normais; grupo = total + as duas.
- **Blocos** como o Resumo de antes: Volume, ICS GC (sem Venda Zero e Imperdoáveis), Novos Neg., Todos a Bordo (com a aba;
  cada item nas rotas do `rotasInc`) e Prêmia Band (com a aba; itens da planilha). O último não desliga.
- **Nenhum número novo**: cada célula é `metricas(k, rotas)` (painel) ou `metricasPb(it, rotas)` (itens da `CADERNO_ITENS`),
  as mesmas da cascata e da caixa Online: Meta, Real, meta do dia (volume `metaDia`; cobertura `NUCLEO.metaDiaCobertura`;
  R$ `mdFatPb`), Online de hoje e Dif = Online − Meta dia (crus, arredondado só no fim). Meta do dia batida (volume <= 0;
  cobertura Real >= Meta) = "batida" e Dif "—"; volume em dia não útil e fechamento = "—". Cor do Online = a da caixa Online.
  Faturamento B2B sem "R$" nas colunas (a marca R$ fica ao lado do nome do item, como V e C).
- **Cartões da Rota e do Consolidado** (pedido do Fernandes, 16/12/2026; nenhum número novo): **Agenda de hoje** =
  clientes da agenda (`CLIENTES_HOJE`) com pedido online hoje (o `QUALQUER` do `online.json`) / visitas agendadas ("—"
  sem online); **Coberturas no ritmo** = `ritmoGrupo` do ICS GC + Novos Negócios (o KPI da Executiva; verde com x × 2 >= n);
  **Venda Zero hoje** = clientes do `VENDAZERO_CLIENTES` com visita hoje (`hoje` = 1, contados por cliente) revertidos
  (`revertido`, pedido online hoje) / todos eles ("—" no fechamento, sem Venda Zero e só com Neutraliza); **Sem compra
  hoje** (17/12/2026) = clientes da agenda de hoje sem compra no mês (`SEM_COMPRA_HOJE`, a gaveta "Sem compra hoje")
  revertidos (pedido online hoje, `QUALQUER`) / todos eles ("—" no fechamento; rota sem a chave fora) — não é a Venda
  Zero, que é cliente com geladeira sem giro, com ou sem compra no mês (no dado de 16/12/2026: 1.600 sem compra e 842 VDZ
  na agenda, 776 nos dois); **Itens com a meta do dia** como antes. Saíram "Meta do dia · volume", "Online até agora" e "Dif do volume" (os números seguem nas
  tabelas). `#rvKAg[data-ag][data-ped]`, `#rvKCob[data-x][data-n]`, `#rvKVz[data-ag][data-rev]`, `#rvKSc[data-sem][data-rev]`.
- **"Todas as rotas"** (16/12/2026): 1ª opção do seletor da visão Rota (valor `*`, com mais de uma rota no macro): uma folha
  por rota, uma embaixo da outra (`.rvPalcoN > .rvSlot > .rvFolha[data-rota]`, todas na mesma escala, só pela largura; o
  `#rvFolha` é a 1ª) e o PDF com uma página por rota (`Resumo_Vendas_<escopo>_rotas_<AAAAMMDD_hhmm>.pdf`; acima de 12
  páginas pergunta antes, como o Caderno).
- **Tag**: verde "Online até hh:mm" (hora do `online.json`), vermelha "Fechamento <mês>" no fechamento, cinza sem online de hoje.
- **Cabe na tela**: a folha encolhe por `transform` para caber na largura e, no PC, na altura que sobra na janela (nunca
  rola nem corta). Com todos os blocos ligados na Diretoria a folha fica pequena na tela (escala ~0,25 em 1280x720 com dado
  real); o PDF sai no tamanho natural.
- **PDF**: "Exportar PDF" = a folha como está, numa página do tamanho dela (html2canvas + jsPDF do `CONFIG.CDN`);
  `Resumo_Vendas_<escopo ou rota>_<AAAAMMDD_hhmm do online>.pdf` (sem online, a data do payload).
- **Testes**: Parte RV do `front.test.js` (barra escondida com o config.js de verdade; colunas e cada célula do Volume
  recontadas direto dos JSONs, cobertura = a cascata; Rota e Consolidado; blocos; cabe na tela em 1440x900, 1366x768 e
  1280x720 e sem rolagem lateral a 360/390 px; tag, fechamento e nome do PDF; Back Office; cartões recontados por
  `rvCartoes`; "Todas as rotas" com cada folha = a da rota sozinha e o PDF de mentira com uma página por rota) com
  `frontend/tests/resumo_vendas_invariantes.js`, e o bloco "Resumo de vendas nas Análises com dado real" do
  `conferencia_real.test.js` (Diretoria, as 12 opções da entrada, três supervisões, o Back Office e os cartões de cada rota
  da 1ª supervisão de cada gerência, com o "Todas as rotas").

### Online de outro dia (03/12/2026; só front)

Em 03/12/2026 as rodadas de dados falharam desde cedo e o `online.json` publicado ficou com `updatedAt` = 02/12 16:00: o
painel pintava a tag de vermelho, mas continuava SOMANDO o online de ontem em cards, cascata e medidores. Decisão da
Karen: **online cujo dia de trabalho não é o de hoje é tratado como "sem online"**.

- **Regra única** (`app.js`, `onlineValido`): o online vale se o **dia de trabalho** do `updatedAt` for o dia de
  trabalho de hoje (`diaTrabalho()`: America/Sao_Paulo com a virada de `CONFIG.SESSAO_VIRADA_HORA`, 05:00, a mesma do
  acesso guardado). O `updatedAt` já vem em Brasília e é lido da string (nunca `new Date(updatedAt)`); a virada vale
  para os dois lados (`diaTrabalhoDe`: um arquivo das 03:00 de hoje é do dia de trabalho de ontem). Sem `updatedAt` =
  não vale. Ex.: 04:59 com o online de ontem 18:00 = ainda vale; 05:01 = não vale; sábado com o de sexta = não vale.
- **Um ponto só**: o arquivo baixado fica em `ONLINE_BRUTO` e `aplicaOnline()` põe em `ONLINE` o arquivo que vale ou
  `null`. Com `null`, o painel inteiro segue o caminho que já seguia sem `online.json` (Real sem online, Dif sem
  online, "—"/"sem online", medidores com "real", riscados, revertidos e a Agenda sem o online). Nenhum caminho novo.
- **Aviso**: a tag do horário (mesmo lugar e estilo, vermelha) diz "Online de dd/mm hh:mm · sem atualização hoje"
  (celular: "Online dd/mm hh:mm"); o mesmo texto no rodapé, na tag do Resumo de vendas, no menu do Back Office para
  staff (no lugar de "· online hh:mm") e no "Online atualizado em" dos metadados dos dois Excel do Back Office.
- **Volta e expira sozinho**: `puxaOnline` (a cada 5 min, ao voltar para a aba e no ↻), o `visibilitychange` e o tique
  de 1 min da tag (`atualizarStatusTag` → `confereOnline`) recalculam a validade; mudou = `render()`. Um `online.json`
  de hoje volta a contar sem recarregar; a página aberta que passa das 05:00 com o online de ontem deixa de contar em
  até 1 minuto, sem arquivo novo (de madrugada os pedidos de ontem viram nota e entram no Real: somar o online de
  ontem contaria o mesmo pedido duas vezes).
- **Fechamento**: nada muda com o online do dia (só o quadro Online, R-MES-08); se for de outro dia, o quadro mostra
  "—" e a tag o aviso no lugar de "Fechamento <mês>".
- Painel de Ritmo e Caderno continuam sem online; o `online.json` e o gerador não mudam. Testes: Parte BA do
  `front.test.js`.

### Telas

- **Gerência**: filtros de supervisão e rota (a gerência é a da entrada; num grupo, também o seletor Total / uma
  das duas).
- **Diretoria**: filtro "Todas as gerências" (cards com o total das 16) ou uma gerência (cards só dela; a cascata
  começa nas supervisões, com a linha "Neutraliza" e a nota das virtuais). Volta para "Todas" ao reabrir a Diretoria.
- **Cascata**: clicar num card abre gerências → supervisões → rotas → clientes, a partir do nível do filtro,
  com botões para subir um nível. **Na Diretoria** ("Todas as gerências"), tocar numa gerência abre direto a lista de
  clientes dela (GC > Clientes), em todas as abas, com a barra de dias e o limite das listas (`CONFIG.LIMITE_LISTA`); no
  Todos a Bordo, só as rotas com meta do item; virtuais e ocultas fora, como sempre. As supervisões de uma gerência continuam
  na Diretoria com a gerência no filtro; Gerência, Supervisão e Rota têm a cascata completa.
  Linha da cascata (desde a Etapa 3 do pacote v3; todas as abas menos a Venda Zero, que continua como antes): no PC
  (>= 1000 px), seis colunas — **Nome | Meta · Real | Real + Online | % | Dif | Online · meta do dia**. % = o de sempre
  (volume: tendência; no fechamento, o
  realizado; coberturas: Real ÷ Meta), verde/vermelho pelo ritmo, como a faixa lateral; no celular, com "tendência" /
  "realizado" / "real da meta" embaixo. **Real + Online** (coluna nova, 10/11/2026) mostra o número que a linha já
  calculava para a Dif (`realOnline` em app.js, o mesmo do selo e do `data-ro` da linha): volume = o faturado até ontem +
  o volume online de hoje; coberturas e Todos a Bordo = clientes DISTINTOS no Real ou no online (quem já está coberto e
  comprou hoje conta uma vez). Sem online (fechamento, sem `online.json`) a coluna mostra o Real faturado com o mesmo
  texto de apoio da Dif ("sem online" / "sem online no fechamento"). Nenhum número mudou de valor: a coluna só mostra o
  que a linha já tinha. No celular (< 1000 px) ela NÃO é uma 5ª célula: a linha de números continua com quatro (Meta ·
  Real | % | Dif | Online) e o "Real + Online" vai na faixa logo abaixo, alinhado à esquerda com a caixa "Meta · Real"
  (o rótulo vem do CSS, então o número aparece uma vez só). Dif = Real + online de hoje − Meta (o mesmo valor de antes;
  só o título da coluna encurtou de "Dif (Real + Online)" para "Dif"), verde se >= 0,
  vermelho se < 0, e embaixo "x% da meta com online"; sem online: "—" e "sem online" (no fechamento, "sem online no
  fechamento"). Online · meta do dia: a caixa de sempre. **Selo "✓ META BATIDA"** (fundo verde-claro, faixa verde) quando
  Real + online >= Meta (Meta > 0); no fechamento (e sem online), Real >= Meta. A caixa do Online continua com o "Meta
  batida!" de sempre (abaixo). **Ordem padrão fixa, pelo código** (também no fechamento): gerências na ordem acima;
  supervisões e rotas em ordem crescente natural (SV.G1.2 antes de SV.G1.10; 111, 112...; A11, A12...; I11...), com a
  linha "Neutraliza" sempre por último; num grupo, as supervisões de uma gerência e depois as da outra (SV.UR.1, SV.UR.2,
  SV.RI.1...). Rotas virtuais e '-EV' nunca aparecem em lista. Reordenar é opção do usuário: no PC (>= 1000 px) o
  cabeçalho de colunas (caixa alta pequena: nível | Meta · Real | Real + Online | % tendência ou % real da meta | Dif |
  Online · meta do dia) tem %, Dif e Online clicáveis (maior para o menor; 2º clique inverte; seta ↓/↑ em vermelho no
  ativo; o título da 1ª coluna volta ao código); "Meta · Real" e "Real + Online" são só rótulos (a coluna nova não é
  ordenável: a ordenação segue com as quatro chaves de sempre); no celular, chips "Ordenar: Código · % · Dif · Online". "Neutraliza" e
  grupos sem dados ficam no fim em qualquer ordem; a ordem vale enquanto a gaveta estiver aberta (descer e voltar mantém) e
  volta ao código ao abrir de novo. Venda Zero: sem cabeçalho e sem ordenação.
  Na lista de clientes de volume: **Cliente | Meta | Real | Online | Dif. Abs | %** (Real = só o faturado do mês; Online
  = volume online de hoje do cliente, verde com valor, "—" no fechamento; Dif. Abs = (Real + Online) − Meta e % = (Real +
  Online) ÷ Meta, como antes), do mais negativo para o mais positivo, com a barra de dias de visita (abre em "Todos"; ver
  "Gavetas com barra de dias"); no celular, nome e "segmento · rota" em cima e os 5 números embaixo, alinhados ao
  cabeçalho. Listas de cobertura e de Venda Zero como antes.
- **Cards** (Volume e coberturas, também os do Todos a Bordo, só com as rotas com meta do item): Meta, Real e
  **"Diferença" = (Real + online de hoje) − Meta** (pedido da Karen, 29/10/2026; a mesma conta da Dif da cascata, `realOnline`
  em app.js: volume = faturado até ontem + volume online; coberturas = clientes distintos no Real ou no online), verde se >= 0
  e vermelho se < 0, com o estilo de sempre. No fechamento e sem online, a Diferença é Real − Meta, como antes; a Venda Zero
  não muda. O % do card, o "faltam", as oportunidades e a caixa do Online não mudam (o % continua só com o Real).
- **"Meta batida!"**: no card e nas linhas da cascata (gerência, supervisão, rota e "Neutraliza"), o rótulo da caixa
  do Online vira "Meta batida!" e a caixa fica verde quando, no nível (números já somados):
  - **volume** (os 5 agrupadores e Del Valle Frut): a meta do dia é zero ou negativa;
  - **coberturas** (ICS GC e Novos Negócios): o Real do mês já alcançou a Meta do mês (Real >= Meta, com meta).
    A "meta do dia" da cobertura (o que falta hoje ou a fatia do mês) nunca fica abaixo de 1 quando há meta, por
    isso a regra é pela meta do mês.

  O número do online continua aparecendo e somando; nenhum valor muda (meta do dia, metas e totais iguais aos do
  SAC). Fora disso, como antes (volume: verde se o online alcança a meta do dia; cobertura: "no ritmo" ou "meta do
  dia X"); sem meta do dia, meta 0, Venda Zero e fechamento do mês: como antes. O Resumo de vendas não muda.
- **"Sem meta do dia" em dia não útil** (sábado, domingo, feriado; decisão da Karen, 31/10/2026, depois do sábado 31/10 com
  operação de antecipação): o calendário do SAP não tem o dia, então a meta do dia (`META_RECUPERAVEL_ROTA` com
  `DATA_MOVIMENTO` = hoje) vem 0 em todas as rotas e o painel mostrava "Meta batida!" em todos os cards de volume. Dia não
  útil = `DIA_HOJE == DIA_ONTEM` fora do fechamento (em dia útil o gerador entrega `DIA_ONTEM = DIA_HOJE − 1`; em dia não
  útil vale a R-DIA-06, o dia útil de hoje é o último dia útil; no 1º dia útil do mês são 1 e 0). Nesse caso, só no volume:
  - caixa Online do card e da linha da cascata: **"sem meta do dia · sábado"** (ou "· domingo"; "· feriado" em qualquer
    outro dia da semana, pelo `DIA_SEMANA`, sem acento e sem caixa; sem `DIA_SEMANA`, só "sem meta do dia"), caixa
    **neutra** (`nd`), nunca verde nem vermelha;
  - medidor da Executiva: "sem meta do dia · sábado" (até 07/12/2026 com "· online X"; o online fica na 3ª caixa do quadro); texto da meta do dia da Executiva: "Refrigerantes: hoje
    não é dia útil (sábado); não há meta do dia. Online de hoje: X." (sem o "N de M ... alcançaram");
  - gaveta "Categoria por unidade": Online sem cor e "· sem meta do dia" no comentário da linha.

  Nenhum número muda (Real, Meta, Diferença, %, tendência, meta do dia somada, online, o "faltam X" / o selo
  "META BATIDA!" do medidor, que é sobre a meta do mês); o selo "✓ Meta batida" (meta do mês), o "Meta batida!" das coberturas e do Todos
  a Bordo (`coberturaBatida`), a Venda Zero, o fechamento, o Painel de Ritmo e o Resumo ficam como estão. Em dia útil, meta
  do dia ≤ 0 continua "Meta batida!". Limite: num feriado de semana em que o calendário do Datasphere traga a linha do
  próprio dia, o gerador o trata como dia útil (`DIA_ONTEM = DIA_HOJE − 1`) e o painel fica como antes.
- **Rotas Neutraliza** (por rota, em qualquer gerência: A41, 431, 251, I31, M31, C31, R31, S31, U31, 151, O21 e
  551): Meta e Real de Volume, ICS GC e Novos Negócios entram no total da gerência (e da Diretoria). Na cascata,
  ao abrir as supervisões de uma gerência, a última linha é **"Neutraliza"** (todas as rotas Neutraliza da
  gerência juntas: Meta, Real, Online, meta do dia e tendência, com o nº de rotas); dentro dela, as rotas e,
  dentro de cada rota, os clientes. O filtro de supervisão tem a opção "Neutraliza" (cards só dessas rotas).
  Os clientes delas aparecem na busca (tag de geladeira e Desempenho GDM). Ficam fora das supervisões, do
  Resumo de vendas (nenhuma coluna; os números seguem no total da gerência), do "puxa a média" e da Venda Zero
  (card, listas, contagens e revertidos). A 551 não tem cliente corrente na base (só histórico na Ap/At) e
  por isso não aparece; se voltar, entra como Neutraliza.
- **Rotas virtuais** (A42, A43, A44, R32): ocultas em todo o painel (cascata, listas, filtros, busca e Resumo);
  Volume, ICS GC e Novos Negócios só no total da gerência; fora da Venda Zero. Para a conta fechar, a cascata
  traz no fim das supervisões uma nota discreta só com os números delas (ex.: "Inclui rotas virtuais: Meta 56.453 ·
  Real 11.733"), sem rotas nem clientes: linhas + nota = card.
- **Clientes em rotas eventuais (EV*)** (desde 20/10/2026, como o SAC): a rota EV continua fora do painel, mas o
  Real de volume (os 5 grupos; Del Valle Frut só na G2) dos clientes que estão nela entra no total da gerência
  comercial do cliente (`DS_GERENCIA_COMERCIAL_AT_Clien`), numa rota oculta por gerência (ex.: `AP-EV`), sem meta,
  sem clientes e fora da Venda Zero e do online. A tendência da gerência sobe o mesmo valor (sem Neg Restante). Desde
  27/10/2026, só as vendas com chave de meta (rota da meta preenchida), como o Flash de Vendas do SAC: as vendas sem
  meta nessas rotas (quase todas "Venda A Consumidor Final", como a venda a funcionário da EVF na G3) ficam fora do
  volume; o log do gerador lista o que saiu por gerência e rota ("Vol Real de rotas EV* sem rota da meta"). Desde
  26/10/2026 os **clientes cobertos** deles também entram no Real da gerência e da Diretoria no ICS GC, em Novos
  Negócios e no Todos a Bordo (meta igual, então o % sobe; no Todos a Bordo, só onde a gerência tem rota com meta do
  item). Na cascata, ao abrir as supervisões, uma nota mostra o valor: "Inclui clientes de rotas eventuais (EV*):
  Real 149" (linhas + notas = card), no volume e nas coberturas. Supervisões e rotas não mudam.
- **Notas fiscais canceladas não contam** (desde 26/10/2026): a cobertura do mês (todos os indicadores) e as compras do
  mês (Base, Sem compra e as listas de sem compra) ignoram as notas com status "Cancelada". O Real de volume já não as
  contava. Cliente que só tem nota cancelada no mês passa a aparecer como "sem compra". Na medição de 26/10, a cobertura
  da BAND caiu de 2 a 6 pontos por item e o Sem compra subiu de 3.691 para 4.065 clientes.
- Supervisão que só tem rotas Neutraliza ou virtuais (SV.G1.5, SV.AN.4...) não aparece; a que mistura soma só
  as rotas normais. SV.G3.3 continua oculta. Na gerência **AT** nenhuma supervisão é oculta (a 431 vai para a
  linha "Neutraliza"; a 411 é rota normal).
- **Aba Todos a Bordo** (campanha "Todos a Bordo 3.0", cobertura de cervejas; chave interna `INCENTIVO`;
  `CONFIG.INCENTIVO_ATIVO = false` esconde a aba, e payload sem o grupo `INCENTIVO` também): ao lado de Novos Negócios,
  em todas as visões e perfis. Itens, na ordem: Cervejas, Heineken, Eisenbahn - 600ml, Heineken - 600ml e Cervejas
  600ml Retornável (Cervejas e Cervejas 600ml Retornável são os mesmos do ICS; os outros três só existem aqui, com as
  chaves `INC HEINEKEN`, `INC EISENBAHN 600ML` e `INC HEINEKEN 600ML`, e não entram no ICS, nos Novos Negócios, no
  Resumo nem no "ritmo de coberturas").
  - Regras de dado do ICS: meta de cobertura por rota; Real = clientes distintos com cobertura no mês; online =
    clientes com compra hoje. **O Real segue o ICS** (PN-50, 11/11/2026; R-INC-01): rota com linha de meta do item com
    META_COBERTURA **0** entra com Meta 0 e o Real dela (como nos itens do ICS), nas somas, na cascata, no botão Clientes,
    no "x / n itens na meta", no bloco do Resumo e no online do item; rota **sem linha** de meta do item fica fora de todas
    as somas e listas dele. **O escopo não precisa de rota com meta** (PN-68, 24/11/2026; decisão da Karen): o item com
    meta 0 em todas as rotas do escopo aparece com Meta 0 e o Real, como no ICS GC — "Exclusivo portfólio Full" /
    "Sem meta" fica só para o item **sem linha de meta** em todas elas (as BARRACUDA sem CD da Heineken).
    Neutraliza e virtuais entram no total da gerência,
    como nas coberturas; os clientes de rotas eventuais (EV*) também, junto das rotas com meta do item. Medição de
    11/11/2026 contra o modelo META_SAP do SAC: meta igual em 227 de 227 rotas; o Real só batia em 10 dos 12 agrupadores
    porque a Heineken (−63) e a Heineken 600ml (−19) jogavam fora o Real das rotas de meta 0 (A32, A35, 112, 121, 234,
    R11, C28): com a PN-50, os % de Heineken sobem na AN, G1, G2, RV e RI.
  - **Os cinco cards são os do ICS GC** (mesma função, mesmas métricas): Meta, Real e Diferença; % = Real / Meta, verde
    pela régua do ritmo (% >= o % do dia útil de ontem); "faltam X hoje" / "no ritmo"; oportunidades do dia; caixa do
    Online com a meta do dia do ICS ("meta do dia X" / "no ritmo" / "Meta batida!"). Escopo em que o item está
    **indisponível** em todas as rotas (sem linha de meta na fonte): **"Exclusivo portfólio Full"** (Heineken e
    Heineken - 600ml) ou **"Sem meta"** (os outros). Escopo com o item e **meta 0 em todas as rotas** (PN-68): o card
    aparece com Meta 0 e o Real, `%` = "—", sem "Meta batida!" (precisa de Meta > 0) e fora do "x / n itens na meta";
    o Resumo e a tabela de coberturas da Executiva continuam "—" nessa célula, porque a célula dos dois precisa de
    Meta > 0 — a mesma regra dos itens do ICS GC com meta 0. Escopo misto
    (ex.: G2, SV.G2.1): as rotas com meta e as de meta 0 com o Real ("· n com meta" conta só as de meta > 0). A aba começa direto nos cinco cards (não há mais card de Status).
  - Card do topo: **"x / n itens na meta"** (n = itens com meta no escopo; x = os com Real >= Meta, ou Real + online,
    abaixo) e, embaixo, a linha menor **"Status"**: "-" enquanto algum desses itens não está na meta; **"BATEU!"** (selo
    verde) e o card com a **faixa verde** à esquerda quando todos estão (09/12/2026; era "✓" e "itens em 100%"). Sem
    item com meta no escopo: "0 / 0", sem a linha. Sem "puxa a média" nesta aba.
  - **Selo "✓ BATEU!" por item** (09/12/2026): no lugar do "faltam X hoje" / "no ritmo" do card, quando Meta > 0 e
    Real + online de hoje (clientes distintos, a mesma conta da Diferença do card) >= Meta; sem online e no
    fechamento, só o Real. Só nas abas de incentivo (Novos Negócios, Todos a Bordo e Prêmia Band): o ICS GC e o Volume
    não mudam. Nenhum número muda: só o texto da ação.
  - Cascatas: as do ICS (gerências → supervisões → rotas → clientes que faltam comprar, com os chips de dia de
    visita), só com os grupos e rotas com meta do item ("· n com meta" no grupo misto); a linha "Neutraliza" e a nota
    das virtuais como no ICS. Linhas + nota = card.
  - Fechamento do mês: igual ao ICS (Meta e Real do mês anterior); o Status usa só o Real.
- **Linha "Status" em Novos Negócios**: o card do topo "Ritmo de coberturas x / y" (contagem e texto iguais) ganha a
  mesma linha "Status": "-" até todos os itens de Novos Negócios com meta no escopo terem Real >= Meta, então "✓" verde.
  O ICS GC e o Volume não têm a linha. `CONFIG.STATUS_INCLUI_ONLINE` (padrão **`true`** desde 09/12/2026): um item
  conta como "na meta" também quando os clientes distintos no Real ou no online de hoje alcançam a Meta (quem já está no
  Real e comprou de novo hoje conta uma vez); no fechamento, só o Real. Vale SÓ para o card do topo das abas Todos a
  Bordo, Novos Negócios e Prêmia Band: o "Todos a Bordo · x/n" das Coberturas da Executiva e o Back Office para staff
  continuam contando só o Real (decisão de escopo da etapa: as duas telas ficam byte a byte).
- **Aba Prêmia Band** (09/12/2026; chave `PREMIA`, `CONFIG.PREMIA_ATIVO`; só front; proposta de regra **R-INC-05**):
  depois do Todos a Bordo, com o mesmo desenho. Itens = os do programa **PREMIA BAND** da planilha de segmentação
  (`caderno_planilha_cv.js`, cargo CONSULTOR, e `caderno_planilha.js`, cargo SUPERVISOR: listas iguais; o GERENTE
  COMERCIAL não tem o programa), na ordem da planilha, um card por par (fonte, chave): B2B · clientes, B2B · faturamento
  (R$), Sprite Individual, KS TT, Powerade, Sucos, Artd KO, Refri SS e Refri Sabores Zero. **Sucos (volume) vale também
  na MISTA** desde 21/12/2026 (pedido do Fernandes: é pilar da mista na gerência, na supervisão e na rota; linha
  acrescentada à mão nas duas planilhas, no fim do bloco da Prêmia Band, e que precisa entrar na planilha de origem):
  a mista fica com B2B · clientes, B2B · faturamento, Sprite Individual, KS TT e Sucos. **Nenhuma conta nova**:
  - **KS TT** é o MESMO card do ICS GC (`linha()`, com online, oportunidades, cascata até os clientes e o botão
    Clientes).
  - Os outros vêm da chave `CADERNO_ITENS` (posição sempre pelo NOME em `IND_VOL`/`IND_COB`/`IND_FAT`): a soma das
    rotas do escopo que têm o item (`null` não soma e não vira 0), pela MESMA conta do `NUCLEO.agrega` — cobertura com
    o % e a régua do ritmo, a Diferença e o "faltam X hoje" (gap da R-COB-06); faturamento em **R$**, que pode ser
    **negativo** (devolução); volume com a tendência, a meta do dia ("Meta batida!" com a meta do dia <= 0, R-UI-11) e
    nunca somado a outro item ou macro.
  - **Online, oportunidades e listas dos itens da chave (Etapa B, KO, 09/12/2026; só front)**, com o online de hoje do
    `online.json` (`itensCaderno`, ESPARSA: rota sem pedido do item = 0) e a compra do mês por cliente do payload
    (`COBERTOS_CADERNO`), pelas contas que o painel já usa:
    - **Sprite Individual e B2B (clientes)**: caixa **Online** = clientes distintos com pedido hoje, com a régua do ICS
      (verde com o online >= a meta do dia, R-COB-06; "Meta batida!" com Real >= Meta); **Diferença = (Real ∪ online) −
      Meta**, clientes distintos (`COBERTOS_CADERNO` ∪ pedidos de hoje, nunca soma simples; R-COB-07); o **%** continua
      Real ÷ Meta, como no card do ICS; **oportunidades do dia** = clientes da agenda de hoje (`CLIENTES_HOJE`) fora do
      `COBERTOS_CADERNO` (o mesmo critério do `OPORTUNIDADES_DIA` do gerador para o ICS); **lista de clientes** (botão
      Clientes e cascata até o cliente) = `CLIENT_ROSTER` − `COBERTOS_CADERNO`, a `listaCobertura` de sempre (barra de
      dias, busca, riscado "Venda Online" com o pedido de hoje do item).
    - **B2B faturamento (R$)**: caixa Online = Σ do R$ de hoje no escopo (pode ser negativo) com a **meta do dia**
      (decisão da Karen, 09/12/2026) = (Meta do mês − Real) ÷ dias úteis restantes contando hoje (`TOTAL_DIAS_UTEIS −
      DIA_ONTEM`), com os valores crus e o arredondamento só na tela (R-QLD-15): "meta do dia R$ X", verde com o online
      de hoje ≥ a meta do dia, vermelha abaixo, neutra sem o online do item; Real ≥ Meta = "Meta batida!" (verde);
      fechamento = só "online hoje", sem meta do dia; dia não útil = "sem meta do dia · <dia>". A mesma caixa nas linhas
      da cascata (cada linha com a sua meta do dia). Diferença com o online; sem lista.
    - **Volume** (Powerade, Sucos, Artd KO, Refri SS, Refri Sabores Zero): caixa Online = Σ do volume de hoje, cor e
      "Meta batida!" pela meta do dia do item (R-UI-11, a caixa dos macros); Diferença = Real + online − Meta; sem
      lista por cliente (o volume por cliente do item não existe).
    - O selo **"✓ BATEU!"** e o "x / n itens na meta" do topo passam a contar o online desses itens (Real + online >=
      Meta; cobertura pela união).
    - **Sem o online do item** (online de outro dia, R-VOL-17; `online.json` sem `itensCaderno`; item fora das `IND_*`):
      caixa "—", Diferença e selo só com o Real. **Fechamento** (R-MES-08): a caixa mostra só o online de hoje ("online
      hoje"), sem somar ao Real. Sem `COBERTOS_CADERNO` (payload antigo): sem união, oportunidades nem lista.
    - Cascata: as coberturas descem até o cliente; volume e R$ param na rota. Linha = a do ICS (Meta · Real | Real +
      Online | % | Dif | Online · meta do dia).
  - "· n rotas" no título quando nem todas as rotas do escopo têm o item. Desde 09/12/2026 os itens e as rotas seguem o
    **segmento** (bloco "Cards por segmento" logo abaixo): o segmento decide QUAIS itens; `rotasPb` = todas as rotas do
    escopo com o item (ajuste 3: o número do item é o de todas as rotas).
  - Card do topo "x / n itens na meta" + Status, como no Todos a Bordo; o selo "✓ BATEU!" por item.
  - Fechamento (R-MES-08): sem tendência e meta do dia; sem a chave no fechamento, um card "Indisponível no
    fechamento"; payload sem `CADERNO_ITENS` fora do fechamento = sem a aba.
  - Executiva, Resumo, Painel de Ritmo e Back Office **não** trazem a Prêmia Band (precisariam: na Executiva, uma aba nas
    Coberturas por unidade com os itens da chave; no Resumo, um bloco com a soma por coluna; no Ritmo, as linhas na
    página; no BO, uma tabela por categoria — cada uma é etapa própria).
- **Cards por segmento: mista x segmentada (KO, 09/12/2026; só front; proposta de regra nova R-ESC-xx, número a definir)**: as abas
  **ICS GC, Novos Negócios, Todos a Bordo e Prêmia Band** mostram os itens que a **planilha de segmentação** dá ao
  programa da aba (`caderno_planilha.js` + `caderno_planilha_cv.js`, os mesmos arquivos do Caderno; `itensProg`), no
  segmento da unidade (`escopos` / `escoposRota`, `MISTA` | `SEGMENTADA`); fonte `ind` = o card do painel, fontes
  `itv`/`itc`/`itf` = o card da chave `CADERNO_ITENS` (a mesma máquina da Prêmia Band, pelo NOME).
  - **O segmento decide a lista; o número do item é sempre o de todas as rotas** (ajuste 3 do PR #93, decisão da Karen
    de 09/12/2026, que vale ACIMA dos ajustes 1 e 2): "Todos os cards do mesmo item devem bater. Mesmo as coberturas não
    sendo cobradas das segmentadas, elas são contabilizadas no total da gerência e da diretoria. Nenhum número deve
    divergir dentro do painel, em nenhuma aba." Todo card soma TODAS as rotas do escopo que têm o item, pela conta de
    sempre (`agrega` / `rotasInc` / `rotasPb`), em qualquer aba, modo e nível; a cascata, os Clientes e as listas de
    clientes são as da main. Então o mesmo item tem o **mesmo número em todo lugar** no mesmo escopo: CERVEJAS e
    CERVEJAS 600ML RETORNAVEL do Todos a Bordo = os do ICS GC (R-INC-01); ARTD KO do Novos Negócios = o do ICS GC; KS TT
    da Prêmia = o do ICS GC; os itens de volume da planilha (POWERADE, SUCOS...) = o mesmo cartão em qualquer aba; VOL
    CERVEJAS do Todos a Bordo segmentado = o card Cervejas da aba Volume; e todos = Executiva, Resumo, Back Office e
    Caderno. Na cascata aparecem todas as supervisões e rotas com o item (as do outro segmento também); card = Σ linhas
    + notas, como na main.
  - **ICS GC = o segmento da GERÊNCIA**, em todos os níveis abaixo dela (a SV.AN.1, segmentada numa gerência mista, mostra
    os itens da mista). **O ICS GC da MISTA é a lista de hoje**
    (`GROUPS.ICS_GC`, byte a byte a main; ajuste de 09/12/2026: o "Sucos" de volume que a planilha dá ao ICS GC da mista
    não entra); só a segmentada (AT) troca a lista pelos itens dela.
  - **Incentivos (Novos Negócios, Todos a Bordo, Prêmia Band): a lista sai dos segmentos das ROTAS da unidade** (ajuste
    2 do PR #93). Segmento da rota (`segDaRota`) = `escoposRota[r].segmento` da planilha do vendedor; sem ele (Cokenet,
    Neutraliza, virtuais, EV*), o da supervisão (`escopos`); sem este, o da gerência. Os segmentos de uma supervisão,
    gerência, grupo ou da Diretoria são os das ROTAS dela; no escopo de uma rota, o dela. As 7 rotas com segmento
    diferente do da supervisão (A13, A14, A15, A16 = MISTA na SV.AN.1 segmentada; P11 na SV.PA.1, R11 na SV.RV.1 e G11 na
    SV.GU.1 = SEGMENTADA em supervisões mistas) dão o seletor a essas supervisões e às gerências delas.
  - **Seletor Mista | Segmentada (ajuste do PR #93, decisão da Karen de 09/12/2026)**: no escopo com os DOIS segmentos
    (Diretoria "Todas" e as gerências, grupos e supervisões com rotas dos dois), cada uma das quatro abas
    em que o escopo tem os dois segmentos ganha dois botões colados, **"Mista"** e **"Segmentada"**, no
    começo da faixa do filtro rápido (`#abFil`, `span.sgBox[role=group]` > `button.sgB[data-seg][aria-pressed]`; clique,
    Enter/Espaço e as setas; o foco fica no escolhido; a faixa rola dentro dela no celular, sem quebrar o cabeçalho).
    Hoje (dado real de 09/12/2026): Diretoria nas quatro abas (o ICS GC por causa da AT); AN, AP, G1, G2, PA, RV e GU e
    os grupos PA+DI e GU+PO, e as supervisões SV.AN.1, SV.PA.1, SV.RV.1 e SV.GU.1, em Novos Negócios, Todos a Bordo e
    Prêmia Band (o ICS GC delas segue a gerência, mista: sem botão). **Padrão = o segmento da PRÓPRIA unidade**
    (`segProprio`: a SV.AN.1, segmentada, abre em "Segmentada"; supervisão/gerência mista, grupo e Diretoria em "Mista";
    o ICS GC sempre em "Mista"). O seletor **só troca a LISTA**: "Mista" = os itens da mista; "Segmentada" = os da
    segmentada; item que está nos dois (Campari, Dreher, Aperol) mostra o MESMO número nos dois modos. No ICS GC,
    "Mista" = os cards de hoje (a main). A escolha vale **por aba**
    enquanto o escopo (perfil + filtro) não muda (`SEGB`, `chaveSegB`); outro escopo, ou outra entrada, volta ao
    padrão. O "x / n itens na meta", o selo BATEU!, o botão Clientes e o "puxa a média" (só as unidades com rotas do
    segmento escolhido, medidas nos itens dele, com os números de todas as rotas da unidade) seguem a lista. Rota sozinha e escopos de um segmento
    só: sem botão.
  - Item fora do segmento **não aparece**, e **item da planilha que o escopo não tem** (nenhuma rota com ele disponível)
    também não; os itens que já eram da aba (`GROUPS`) ficam como na main ("Exclusivo portfólio Full" do Todos a Bordo
    nas BARRACUDA, por exemplo). **Eisenbahn**: a linha `EISENBAHN` do bloco Todos a Bordo da planilha é o Eisenbahn
    600ml (`EQUIV_PROG`, decisão da Karen de 09/12/2026): o Todos a Bordo da mista continua com os 5 itens de hoje.
    Venda Zero e Imperdoáveis (fora da planilha) ficam no ICS GC
    como antes. Ordem: a do `GROUPS` da aba e depois a da planilha. Card de volume com o mesmo rótulo de um de cobertura
    ganha " · volume" (Eisenbahn, Cervejas). O botão Clientes, o selo "BATEU!", o "x / n itens na meta" e os
    quadrinhos da busca seguem os mesmos itens.
  - **Sem a planilha ou sem os segmentos** (`escopos` vazio): as listas e as somas de antes, byte a byte (Parte SG).
  - **O que NÃO muda**: aba Volume, Executiva (inclusive as Coberturas por unidade), Resumo, Painel de Ritmo (fora o
    "Puxando a média", abaixo), Prioridades, Back Office e Caderno — e, com o ajuste 3, os números deles e os dos cards
    são os mesmos (todas as rotas).
- **Marca C / V e o cliente numa linha só (KO, 10/12/2026; só front)**: nas abas **Novos Negócios, Todos a Bordo e Prêmia
  Band**, em todo escopo (Diretoria, gerências, grupos, supervisões e rotas — ajuste do mesmo dia; antes, só nos escopos com
  o botão Mista | Segmentada), cada card ganha uma marca pequena ao lado do nome: **C** nos itens de
  cobertura (clientes), **V** nos de volume (cx) e **R$** no faturamento (B2B R$ — premissa: a Karen pediu C e V, e o R$ não é
  nenhum dos dois). Vale nos dois modos do botão; passar o mouse mostra "Cobertura" / "Volume" / "Faturamento". Nas outras
  abas, na Executiva e no Back Office nada muda.
  Nas listas de clientes que abrem dessas três abas (cascata até o cliente e botão Clientes), o cliente fica numa linha só:
  `Nome do cliente · PV 12345 · Boteco`, sem o nome da rota (a lista já está dentro da rota ou do filtro), e os dias de
  visita na coluna da direita, onde ficava o PV (premissa). Nome longo corta com reticências; PV e segmento ficam inteiros.
  Riscado + "Venda Online" como antes. As gavetas Base e Sem compra e as listas do ICS GC, do Volume e da Venda Zero não
  mudam. Nenhum número muda.
- **Gavetas dos itens de VOLUME abrindo nos clientes, nas rotas segmentadas (Etapa B, KO, 10/12/2026; só front)**: nas
  abas **Novos Negócios, Todos a Bordo e Prêmia Band**, a gaveta de um card de volume de item da planilha (Powerade, Sucos,
  Artd Ko, Refri SS, Refri Sabores Zero, Sol, Eisenbahn, Eisenbahn Estilos...) desce até a rota como antes e, numa rota
  **segmentada**, a linha da rota abre a lista de **clientes** no mesmo molde da lista de volume dos macros: **Cliente |
  Meta | Real | Online | Dif. Abs | %**, do mais negativo para o mais positivo, com a barra de dias. O cliente fica numa
  linha só (`Nome · PV 12345 · Boteco`, sem a rota); cliente transferido ou desativado com venda no mês aparece como
  `PV 12345 · fora da base da rota` (só no "Todos"). Meta e Real vêm da `VOLUME_CLIENTE_ITENS` (Etapa A), o Online do
  `itensCaderno.volumeCliente`; no fechamento e sem o online de hoje do item, a coluna Online fica em "—". No rodapé, a
  **soma de todos os clientes** (Meta, Real, Online) e, se a Meta NEG somada ficar pelo menos 0,1 cx abaixo da meta da
  rota, a **meta não distribuída por cliente** (premissa: a lista dos macros não tinha esse rodapé; ele existe só aqui).
  **Rota mista** (e as EV*): a linha da rota segue sem abrir, e a lista ganha a nota "Lista por cliente só nas rotas
  segmentadas." (no fim da lista das rotas e, se a gaveta já abrir no nível da rota, no lugar da lista). Payload sem a
  chave: nada muda (nenhuma rota abre e não há nota). O card e a linha da rota **não mudam de número** (continuam pela
  `CADERNO_ITENS`): conferido com dado real de 10/12/2026, nas 19 rotas segmentadas x os itens de volume que as abas
  mostram (266 pares), Σ Real dos clientes = Real da linha da rota (resíduo máximo 0,11 cx) e Σ online dos clientes =
  online da rota. Os macros de volume (VOL CERVEJAS no Todos a Bordo segmentado) seguem com a lista de sempre
  (`VOLUME_CLIENTE`). O botão "Clientes" do cabeçalho da aba não muda (continua só com as coberturas).
  **Correção de 10/12/2026**: na primeira versão, TODO cliente aparecia como "PV x · fora da base da rota" (sem nome nem
  segmento) e os chips de dia ficavam vazios: o código procurava o cliente na base com o PV como número e a lista o trazia
  como texto. Agora cada cliente da base mostra o nome e o segmento, e "Hoje"/os dias filtram pelo dia de visita dele;
  "fora da base da rota" ficou só para quem não está na base (no dado real de 10/12/2026, 3 clientes da A11 de 592).
  Nenhum número da lista mudou.
- **"Puxa a média" só com cobertura que valha para a unidade (KO, 09/12/2026; regra geral)**: unidade **sem nenhum item
  de cobertura com meta** no escopo fica **fora do ranking** — no painel (`piorSv`, por aba: os itens de cobertura do
  painel que a aba mostra PARA a unidade, pela regra acima) e no **"Puxando a média" do Painel de Ritmo** (coluna sem
  cobertura com meta > 0 fora do ranking, a Venda Zero não conta; e a página de uma gerência cujo segmento não tem
  cobertura do ICS GC na planilha não aponta ninguém, `icsDoGc` em ritmo.js). Com o seletor Mista | Segmentada no
  escopo, só as unidades do segmento escolhido entram no ranking do painel. A **AT** (segmentada) nunca é apontada
  no ICS GC nem no Ritmo; em Novos Negócios ela tem itens de cobertura da segmentada com meta (Campari, Aperol, Dreher)
  e continua no ranking como as outras (hoje, no ritmo). As Prioridades de hoje não mudam.
- **Del Valle Frut** (agrupador "Del Valle Frut"): **sem card no painel desde 21/12/2026** (pedido do Fernandes: na
  aba Volume da G2 "ficam somente os macros"). O gerador continua calculando o indicador só na G2 (mesmas regras de
  volume, nunca somado aos 5 agrupadores) e ele segue no payload, mas o front não mostra card, cascata, botão
  Clientes nem o 6º quadrinho da busca de cliente. O item DEL VALLE FRUT da planilha (chave `CADERNO_ITENS`) continua
  no Caderno de Vendas e nas abas de incentivo, como antes.
- **Desempenho GDM** (busca de cliente, aba Volume): Real = faturado do mês + online de hoje **só em
  Refrigerantes** (pedido do Fernandes, 22/12/2026; antes somava também Água Mineral, Sucos, Ades e Powerade), o mesmo
  Real do quadrinho de Refrigerantes do cliente; vale no cliente, na rede e na ficha da rota; Meta = META_EQPTO das geladeiras Total Ko. Tag e cor pela situação da
  geladeira (GIRO_STATUS_MES_ATUAL): Giro Zero = vermelho "Venda Zero · x geladeira(s)"; Baixo Giro = amarelo;
  Giro Ok = preto/verde; < 30 dias = cinza, quadrinho pela venda do mês. Rede soma as lojas com geladeira.
- **Resumo de vendas** (o de antes, `resumo.js`; a barra no fim das abas só com `CONFIG.RESUMO_NA_EXECUTIVA`, desligada
  desde 16/12/2026 — o novo está em "Resumo de vendas nas Análises"; o link `?resumo=` continua): segue o filtro; na Diretoria com "Todas as gerências", as 16 lado a lado em faixas de 8;
  com uma gerência no filtro, o resumo dela (gerência + supervisões); num grupo no Total, o total e as duas
  gerências lado a lado; no perfil Supervisão, o da supervisão (e
  das rotas dela); no perfil Rota, sem o botão. A placa ATENÇÃO existe, mas está desligada
  (`CONFIG.LIMIAR_ATENCAO = null`). A folha do Resumo (tela e PDF) **não tem assinatura**: acaba no último bloco.
  Blocos escolhidos nos botões "Volume", "ICS GC", "Novos Neg." e "Todos a Bordo" (os mesmos na barra do painel e no
  Resumo aberto; pelo menos um ligado).
- **Bloco "Todos a Bordo 3.0" do Resumo** (29/10/2026; opcional, **desmarcado por padrão**): botão "Todos a Bordo"
  (`data-rsb="tab"`) depois de "Novos Neg.", só quando a aba Todos a Bordo existe (payload com `GROUPS.INCENTIVO` e
  `CONFIG.INCENTIVO_ATIVO`; sem ela, o botão some e o bloco nunca é desenhado, nem por link). Uma linha por item de
  `GROUPS.INCENTIVO`, na ordem e com o rótulo da aba (Cervejas, Heineken, Eisenbahn - 600ml, Heineken - 600ml, Cervejas
  600ml Retornável), as **mesmas colunas do bloco ICS GC** e a mesma célula (Faltam ou Meta dia, Online e "% do mês"), com a
  linha "No ritmo" no fim. **Decisão da Karen (29/10/2026): a conta é a do ICS GC no Resumo**: % do mês = clientes
  distintos no Real ou no online de hoje (`COBERTOS` ∪ online, sem contar em dobro) / Meta, cada item **só nas rotas da
  coluna com meta dele** (as do card da aba, `rotasInc`: com meta > 0 e, junto delas, a rota oculta das EV* com cliente
  coberto). Por isso o % do bloco pode passar o do card da aba (o card é Real / Meta, sem o online), como já acontece no
  ICS GC; Meta, Real e o Online do total são os do card. Coluna sem nenhuma rota com meta do item: "—" (nunca 0%); com o
  dado real de 29/10, Heineken e Heineken - 600ml ficam "—" em AP, AT, G3, PA, DI e GU, e AN, G1 e G2 mostram só as rotas
  com meta (A37, 111, 211-214), como o card. Fechamento: a mesma regra das coberturas do ICS no fechamento. No PDF o
  bloco é um átomo (Diretoria com Volume + ICS GC + Todos a Bordo = 3 páginas) e no link `?resumo=` entra como `tab`
  (`?resumo=vol,ics,tab&gc=G2`); link antigo sem `tab` abre como antes. Sem o bloco marcado, o Resumo é o mesmo de antes.
- **Painel de Ritmo em PDF** (botão "Painel de ritmo", ao lado de "Gerar resumo de vendas"; relatório MATINAL): exporta
  direto um PDF com páginas 16:9 (1280x720) **só com dados reais** do `payload.json` (Real fechado até o último dia
  útil + metas); nada do online de hoje nem dos revertidos/oportunidades de hoje. **Escopo pelo filtro**: Diretoria em
  "Todas as gerências" = as 16 (cada gerência: a página do GC e as das supervisões, em ordem; pede confirmação
  "Exportar N páginas?"); uma gerência (filtro da Diretoria ou perfil Gerência) = GC + supervisões; grupo no Total = as
  duas gerências (com uma escolhida, só ela); supervisão no filtro ou perfil Supervisão = só a página dela; perfil
  Rota: sem o botão; fechamento do mês: botão desabilitado ("Indisponível durante o fechamento"). Cada página
  (desenho de 22/12/2026, pedido do Fernandes: o painel é PROJETADO nas matinais, numa sala grande e cheia) tem:
  - **Cabeçalho** no desenho do Resumo de vendas (marca, título e apoio; etiquetas do outro lado). **À direita**: "Real até ontem: dd/mm" (`DATA_ONTEM`; sem ela, "Real até o dia útil N"), a barra dos dias
    úteis corridos (um traço por dia do mês, cheio até o `DIA_ONTEM`), "Ritmo esperado h%" (`PACE_ONTEM_PCT`) e "Dias
    corridos: x de y". **À esquerda**: "COMERCIAL BANDEIRANTES · PAINEL DE RITMO", "GC.G2 · Gerência · Dezembro/26" (ou
    "GC.G2 · SV.G2.1 · Dezembro/26") e, em vermelho, "Puxando a média para baixo: ..." (a rota, ou no GC a supervisão, com
    a menor PROPORÇÃO de coberturas do ICS GC no ritmo: 8/10 vem antes de 7/8, e uma rota com 2/2 não é apontada (até
    22/12/2026 era a de menor quantidade); com a mesma proporção, a que tem mais itens fora do ritmo; persistindo o empate, o menor código; sem a linha quando todas as
    colunas estão com todos os itens no ritmo).
  - **Corpo**: colunas = o nível + as rotas (ou supervisões); uma linha de contagem por bloco ("Volume · na tendência
    x/5", "ICS GC · no ritmo x/10") e uma linha por item. **Cada célula é só o %**, com ▲ verde ou ▼ rosa: volume = % da
    tendência (verde a partir de 100), cobertura = % do mês (verde no ritmo de ontem ou com Real >= Meta). Sem meta do dia,
    "faltam" nem "Meta batida!". A Venda Zero não tem % e segue com o N pendente do mês (linha "Venda Zero a reverter",
    verde com 0). Item sem dado em nenhuma coluna da página não aparece.
  - **Itens do relatório** (`escopo.blocos`, barra da tela das Matinais): Volume, ICS GC, Novos Neg., Todos a Bordo e
    Prêmia Band (`escopo.premia`: os itens da planilha, somados da `CADERNO_ITENS` pelo `NUCLEO.agrega`; o mesmo número dos
    cards). Sem escolha = Volume + ICS GC, as páginas de antes, com os mesmos números. Cabem até 17 linhas por página
    (`MAX_LINHAS`): o bloco que passaria disso vai inteiro para outra página da mesma unidade. Menos linhas = letra maior.
    Na página da supervisão o % sai um pouco menor que na da gerência, do tamanho do nome do item.
  Supervisor ou consultor "ROTA SEM VENDEDOR" (ou sem nome) aparece como "Sem vendedor". Neutraliza, virtuais, '-EV' e
  SV.G3.3 não viram coluna (os números delas ficam no total do GC). Sem assinatura. O
  PDF é gerado no navegador página a página (progresso no botão "Gerando 12/64"); sem conexão para as bibliotecas,
  o botão avisa "Sem conexão para gerar o PDF". Arquivo `Painel_Ritmo_<BAND|G1|IT+MO|SV.G1.1>_AAAAMMDD.pdf`, baixado
  ou compartilhado como o do Resumo. Tamanho típico: ~165 KB por página (uma gerência com 2 supervisões ≈ 0,5 MB).
  **A data do arquivo é a do PAYLOAD, não a do relógio** (11/11/2026): `AAAAMMDD` é o `DATA_ONTEM` do payload aberto —
  o último dia útil fechado, até onde vão os dados reais da página. Quem gera o painel de manhã, antes da primeira
  rodada de dados do dia, ainda está com o payload da véspera: o PDF sai com os números dela e agora o nome diz isso
  (`Painel_Ritmo_G2_20261109.pdf`, não `..._20261110.pdf`). Payload sem `DATA_ONTEM` (antigo) ou com a chave nula: a
  data de hoje em Brasília, como era antes. O **título do PDF** (o que o leitor mostra na aba) carrega a mesma
  informação: "Painel de Ritmo · G2 · dia útil 5/19 · dados até 09/11" (sem `DATA_ONTEM`, só o dia útil).
- **PDF do Resumo**: sempre a tabela do PC, em páginas deitadas (16:9) na largura da folha. A quebra é só entre
  blocos (Volume, ICS GC, Novos Negócios) e o cabeçalho (com a placa ATENÇÃO, quando houver) **nunca fica sozinho**:
  vai sempre junto do 1º bloco; se os dois não couberem numa página, a 1ª página fica mais alta (o mesmo vale para
  qualquer bloco mais alto que a página). Diretoria com Volume + ICS GC = 2 páginas (3 com Novos Negócios). A divisão
  é a função pura `RS.paginas(atomos, H0, altTotal)` (`resumo.js`). Números grandes (até 7 dígitos, ex.: 2.665.000):
  no PDF as caixas têm tamanhos fixos (os da tela de PC de 1000-1599 px, iguais em qualquer aparelho) e menos folga;
  o número que ainda não couber tem a fonte reduzida só no PDF (`encaixa()`, mínimo 10 px) e, se nem assim couber, o
  PDF fica mais largo. A tela do Resumo (celular e PC) não muda.
- Rodapé (do painel, fora do Resumo): "Karen Oliveira - Inteligência de Mercado".

Testes do front: `node --test frontend/tests/front.test.js` (Chromium headless com `playwright`; usa dado
sintético gerado pelo próprio back-end em `frontend/tests/sintetico.py`; a virada diária é testada com o relógio
simulado do Playwright, com o navegador em UTC e em America/Sao_Paulo). A Parte M confere o visual em 1280 e
390 px: Inter carregada, sem rolagem lateral, nenhum texto cortado, alturas por tipo, cabeçalho do celular,
regra do vermelho, contraste AA e Resumo/PDF sem estouro. A Parte N abre cada nível da cascata no front atual e no
do commit `0a59eb4` (CSS e app.js de antes do ajuste visual, via `git show`; sem o histórico, é pulada) e compara o
estilo computado elemento a elemento: só a família pode mudar (fora o que a Etapa 3 do pacote v3 trocou com autorização:
a linha nova da cascata, o cabeçalho/chips de ordenação e a lista de clientes de volume, tudo em classes `.v3`, ficam fora;
a caixa do Online da linha nova é comparada com a de antes; no PC, com a cascata aberta, o padding do cabeçalho e do corpo
da gaveta e a margem automática; e, na Diretoria, só o 1º nível). A Parte O confere o Resumo e o PDF: sem assinatura,
paginação (`RS.paginas`, também sem navegador), cenário `grande` (16 gerências e números de 6-7 dígitos, e o pior
caso com 2.665.000 em todas as caixas) sem célula cortada nem caixas sobrepostas no PDF, e a tela do Resumo igual à
do CSS do commit `2d5419a` em 390, 800, 1280 e 1700 px. Com os pacotes npm `html2canvas@1.4.1` e `jspdf@2.5.1`
instalados (o `npm ci` da raiz já os põe no `node_modules`; também valem `NODE_PATH` ou a instalação global; o hash
é o mesmo do SRI do `config.js`), gera também o PDF de verdade e
confere o nº de páginas e que nenhuma fica em branco; sem eles, esse teste é pulado (os outros simulam as bibliotecas).
A Parte P confere o script da versão (sem navegador, precisa de `bash` e `sha256sum`): numa cópia de `frontend/`, o
mesmo hash duas vezes, igual com só `data/` mudado, diferente com um `.js` mudado, e o `--gravar`. A Parte Q confere o
aviso de versão nova com o `versao.json` interceptado: versão igual, diferente, "Depois" (30 min no relógio simulado),
"Atualizar" (cache reload, reload e `localStorage` intacto), sem conexão, meta `"dev"`, 404, checagens (online,
`visibilitychange`, `pageshow`), "tela inicial" simulada, 390/1000/1280 px e os dois fundos. A Parte R confere o Painel
de Ritmo: `montaRitmo` sem navegador (vm com ONLINE e os campos de hoje lançando erro), escopo pelo filtro, colunas
(sem Neutraliza/virtuais/-EV/SV.G3.3, que ficam no total), células e "Puxando a média", subtítulo com e sem
`DIA_ONTEM_NOME`, botão (1280/390 px, Rota, fechamento), PDF simulado (páginas, progresso, confirmação, nome, sem
conexão), desenho de 9 colunas sem texto cortado e, com as bibliotecas npm, o PDF real (páginas, 1280x720, tamanho).
A Parte S abre o painel com e sem `SEM_COMPRA_MES` (Diretoria, Gerência, Supervisão e Rota) e confere que as telas
(cards, listas, cascata, gavetas Base e Sem compra, Resumo) são as mesmas e que não há erro; desde a Etapa 6, a gaveta Sem
compra tem a barra de dias só com a chave (sem ela, só o "Hoje"), e fora da barra continua igual. A Parte T confere a fonte
dos números e os cards: Source Serif 4 local carregada (`document.fonts.check`, pedido só a `assets/fonts`, licença,
`@font-face` com `swap`, pesos 200-900 e o unicode-range da Inter) e usada só em `.ind .big`, `.obox b` e `.card .n` (nas
abas de indicadores; o `.gPct` dos medidores da Executiva é conferido na Parte W)
(estilo computado; o resto da tela, a entrada, a gaveta, o Resumo, o PDF do Resumo e o Painel de Ritmo em Inter),
algarismos `lining-nums tabular-nums`, fundo dos cards igual ao do CSS da main antes da Etapa 2 (commit `2744537`),
faixa lateral na cor do status (sem faixa no card indisponível), escala dos cards, 3 colunas em 1440 px e nenhum texto
cortado em 360 e 390 px.
A Parte U confere o layout (Etapa 3): painel lateral em 1000 e 1440 px (fixo, 272 px, itens na ordem, abas verticais
com ícone e `title`, ativa em vermelho, créditos, conteúdo à direita e sem rolagem lateral nas quatro abas), recolher e
expandir (76 px, só ícones, gaveta acompanhando, `drotas_lado` guardado e sem armazenamento sem erro), foco por teclado,
escopo igual ao filtro em todos os perfis (também o grupo no Total) em 390 e 1440 px, topo compacto em 360 e 390 px
(<= 221 px), ↻ (recarrega no mesmo acesso e painel) e casa nos dois layouts e a faixa de versão nova livre nos dois
fundos.
A Parte V confere o cabeçalho das abas (Etapa 4): em 7 cenários (Diretoria, Gerência, grupo, filtro "Neutraliza", uma
supervisão no filtro, Supervisão e Rota) e nas quatro abas, os números do cabeçalho (card de ritmo "x / n", rótulo,
legenda e Status, "puxa a média" com nome e "x de n", Base, Sem compra, visitas e sem compra hoje), os cards e a ficha
da busca iguais aos do front de antes da Etapa 4 (index.html, CSS e app.js do commit `a70a2c3` via `git show`; sem o
histórico, esse teste é pulado; só o rótulo do Volume muda); a linha de resumo em 1440 e 390 px (260 px | 1fr | 1,1fr,
busca embaixo no celular, Base e Sem compra só com supervisão ou rota, três cards na Rota, Status no Todos a Bordo, ficha
abaixo da linha); a etiqueta do dia e a caixa de comentário (mouse acompanhando o cursor, teclado com Shift+Tab e ESC,
toque com abrir/fechar, toque fora e rolagem; um único `div.dica`, `emFoco`, cores; fechamento sem "dias pela frente");
o filtro rápido (contagens, só mostra/oculta sem mudar ordem nem cores, `.off` só em "Todos", chip vazio desabilitado,
volta para "Todos" ao trocar de aba); e o cabeçalho sem texto cortado nem rolagem lateral em 360 e 1000 px. Na Etapa 4,
as Partes M, N, S, T e U passaram a abrir as gavetas Base e Sem compra pelo clique do próprio card (`abreCardTopo`; na
Diretoria e na Gerência os cards ficam ocultos, mas a gaveta é a mesma) e a medir os cards do topo dentro de `#abaTopo`
(mesma altura na mesma linha); o "puxa a média" é lido por `puxaTxt` ("título: nome").
A Parte Y confere a entrada com logos (Etapa 7): em cada fundo, as duas imagens certas (arquivo, carregadas, as do
outro fundo ocultas), `alt`/`aria-label`, o sol/lua trocando as duas imagens, o fundo guardado já
abrindo com as imagens dele e os PNG no tamanho original; em 360, 390 e 1440 px, nos dois fundos: alturas (62/54 px;
52/46 px em <= 380 px), proporção sem distorção, Coca-Cola | linha | logo do painel alinhadas e centralizados acima do título, a linha
(1,5 x 64 px, `--vermelho`), nada fora da tela nem cortado e sem rolagem lateral; e a entrada funcionando como antes nos dois
fundos (Diretoria, Gerência, grupo, Supervisão e Rota; acesso guardado, recarregar, casa; aba inicial Executiva, Volume na
Rota).
A Parte W confere a aba Executiva (Etapa 5), com o cenário `exec` (o do Todos a Bordo com clientes sem compra no mês,
`montaSemCompra`; o sintético compra tudo): aba inicial de Diretoria, Gerência, grupo e Supervisão (também ao recarregar e
ao entrar de novo), sem a aba na Rota e com uma rota no filtro; unidades = grupos da cascata (Diretoria, uma gerência,
grupo no Total, supervisão, "Neutraliza"), total BAND ou o código, virtuais/EV* fora das listas e dentro dos totais; as
invariantes da seção 7 (KPIs = cards das abas, desvio do total = Tendência / Meta - 1 do card de Volume, % da linha de total
da tabela = cards do ICS GC, Novos Negócios e Todos a Bordo, Status, somas e "restam" de Sem compra e Agenda, gaveta Sem
compra), também no fechamento; ordem, lado e escala das barras e o sinal exato (−0,03% vermelho com o card verde em 100%);
caixa de comentário (mouse, teclado e toque); categoria em análise (medidor, chip, teclado, textos dos quadros com números
conhecidos); fechamento ("Realizado x Meta", sem Meta do dia e Agenda); Evolução oculta; layout em 1440, 1000, 390 e 360 px
(sem texto cortado nem rolagem lateral, colunas, tabela rolando dentro do bloco com a 1ª coluna presa, fontes, contraste,
cabeçalho do celular <= 221 px); e, contra o front da main antes da etapa (commit `321b0ea` via `git show`), cabeçalho,
cards, cascata, gavetas, Resumo e Painel de Ritmo iguais. Desde a Etapa 5, `abre()`/`entra()`/`vaiPara()` levam o painel
para a aba `aba` depois de entrar (padrão ICS GC, a aba inicial de antes, de onde os testes anteriores partem; `null` = fica
na aba inicial do perfil); a Parte L passa `'INCENTIVO'` ao entrar de novo (antes a aba ficava a mesma).
A Parte X confere as gavetas com barra de dias (Etapa 6), com o cenário `dias` (o `exec` com dias de visita variados,
`montaDias`: "Seg - Qui", "Ter" e "Qua - Sex"; e `diasscm`, o mesmo sem `SEM_COMPRA_MES`): padrões ("Todos" no Volume,
"Hoje" na Base e no Sem compra, pelos cards e pelos KPIs da Executiva), títulos por chip e a volta ao padrão ao reabrir; a
lista de volume filtrada por dia na mesma ordem; em 8 escopos (Diretoria, Gerência, "Neutraliza", G3 com a oculta, grupo no
Total e uma gerência dele, Supervisão e Rota), cada chip contra a recontagem do payload e do online, riscado e "Venda
Online", o cliente de dois dias em cada dia dele e uma vez no "Todos", e as contagens contra os cards (a diferença só pela
SV.G3.3); o "Todos" do Sem compra contra o `semCompra` de cada rota, supervisão e gerência (G2 e IT+MO); payload sem
`SEM_COMPRA_MES`; fechamento; o limite das listas (com `LIMITE_LISTA` trocado para 5); 360, 390, 1000 e 1440 px nos dois
fundos (sem rolagem lateral nem texto cortado); e, contra a main antes da etapa (commit `aceacc4` via `git show`),
cabeçalho, cards, cascata, Executiva, Resumo, Painel de Ritmo e as gavetas (sem a barra) iguais. Na Etapa 6, a Parte N
passou a conferir também a barra nova (lista de volume, Base e Sem compra; o front do `0a59eb4` não tinha barra ali): fora
dela a marcação é a de lá, e a marcação inteira do atual é posta na gaveta do `0a59eb4` para comparar o estilo de cada
elemento, barra inclusive, com o CSS de lá; e os "antes x depois" das Partes S e W comparam as gavetas sem a barra.
As invariantes ficam em `frontend/tests/executiva_invariantes.js` e `frontend/tests/gavetas_invariantes.js`, usadas também
pela **conferência com dado real** (`frontend/tests/conferencia_real.test.js`, só roda com `PAYLOAD_REAL` e `ONLINE_REAL`
apontando para os JSONs, uma cópia fora do repositório; sem elas, é pulada): Executiva na Diretoria, em cada gerência com
dados, em cada grupo no Total e numa supervisão; gavetas na Diretoria, G1, G2, AP, IT+MO e numa supervisão (cada chip) e,
em cada unidade dessas gerências (gerência, supervisões, "Neutraliza" e rotas), o "Hoje" e o "Todos" contra os cards; sem
rolagem lateral nem erro no console em 360, 390, 1000 e 1440 px nos dois fundos. Imprime tabelas-resumo só de totais e
códigos.

A **Parte AA** confere o ajuste de rótulos (cenários `vol5`/`vol5fech`: os 5 macros de volume com dado, `montaVolume5`):
o card "Novos Negócios" com a 2ª linha "Dest+Art+Cnd" (menor, mais clara, contraste >= 4,5:1, no rosa e no verde) em
Diretoria, Gerência, grupo, Supervisão e Rota, em 1440 e 390 px, e os outros cards sem ela, com a mesma altura; nenhum
"Dest+Art+Cnd" visível (texto, `title`, `aria-label`, dicas) fora dessa linha em nenhuma aba, na visão executiva, na gaveta,
no Resumo e no Painel de Ritmo (modelo e páginas desenhadas); o nome da aba por perfil (Diretoria, Gerencial, Supervisão;
Rota sem a aba), no painel lateral, no recolhido e no celular; contra a main antes do ajuste (`20728ac` via `git show`),
cards, cabeçalho, visão executiva, gavetas e Resumo iguais fora o nome novo, a 2ª linha e o nome da aba, e o rodapé, o
crédito e as legendas menores (até 1 px, ~10%) com contraste AA, com a letra da gaveta igual. As invariantes ficam em
`frontend/tests/rotulos_invariantes.js`, usadas também pela conferência com dado real (bloco "Ajuste de rótulos": 1440 e
390 px, nos dois fundos, e o antes x depois com o mesmo payload real). Os "antes x depois" de etapas anteriores (Partes V,
R, W e X) comparam com o nome antigo trocado pelo novo e sem a 2ª linha (`igualRotulo`).
Na conferência com dado real, os antes x depois contra fronts anteriores a 26/10/2026 (`20728ac`, `7674ca2`, `ec60a88`)
servem aos dois fronts o mesmo payload sem os itens do Todos a Bordo nas rotas ocultas das EV* (esses fronts ainda não somavam
a oculta das EV* no Todos a Bordo, decisão de 26/10); o `desfazAE` tira só a linha "faltam X para a meta" do medidor (o
"faltam" do quadro Foco já existia). No desvio por unidade da Executiva, a coluna do valor cresce quando o texto não cabe (ex.:
a rota 151, Neutraliza da G1, tem META_VOLUME de 0,1 cx na fonte e desvio de "+28.715.800,0%" em 29/10/2026): só aquela linha
fica com a barra mais curta, sem rolagem lateral no celular.

A **Parte AC** confere a gaveta "Categoria por unidade" da visão executiva, em tabela desde a Etapa 6 do pacote v3 (cenários
`vol5`/`vol5fech`, `exec` e `grupo`): tocar em "Refrigerantes" abre "Refrigerantes por gerência" com o total no topo e uma
linha por gerência com meta, do maior para o menor % real (uma gerência sem meta fica fora); totais = card de Volume; cores
pela regra (verde, âmbar, vermelho); gerência → supervisões com a "Neutraliza" por último (mesmo com o maior %), virtuais e
EV* fora da lista e dentro do total; grupo no Total, uma gerência do grupo, supervisão → rotas e "Neutraliza" no filtro;
Faltam "N" e "+X", Real = Meta ("+0") e a tendência de 99,6% (= 100%, âmbar); categoria sem meta (ou meta 0) não abre; fechar
(ESC, ×, fora) mantém a categoria e devolve o foco ao medidor; Enter e Espaço abrem; os chips do celular só escolhem;
fechamento (7 colunas, sem âmbar nem Tendência, "Online hoje", "Realizado ÷ Meta", legenda de 2 cores, selo pelo Real);
rótulo "Novos Negócios"; perfil Rota sem a Executiva; caixa de comentário (mouse, teclado pelos títulos e linhas, toque,
rolar fecha); em 360, 390, 800, 1000 e 1440 px nos dois fundos: as colunas à vista (8; 5 abaixo de 700 px), a faixa de 4 px,
o total (fundo, 11 px, negrito), zebra e hover, fontes, o selo só "✓" no celular, nada cortado nem rolagem lateral e o
cabeçalho da gaveta igual ao da cascata; e, contra a main antes da gaveta (`ec60a88` via `git show`), Executiva, cabeçalho e
cards das abas, cascata, gavetas Base e Sem compra e Resumo iguais (HTML). As invariantes ficam em
`frontend/tests/categoria_invariantes.js` ((a) total = medidor (Meta, Real, %, online) = card de Volume = soma das rotas;
(b) Σ Meta, Real, Online e Tendência das linhas + unidades sem meta + rotas fora = total; (c) ordem e só as unidades com meta;
(d) status, faixa e cores recontados das rotas, selo ⇔ Real + Online ≥ Meta; (e) Faltam, Online e Tendência; (f)
"Neutraliza" por último; (g) a ordem pelos 4 títulos, com o total fixo), usadas também pela conferência com dado real (bloco "Gaveta Categoria por unidade":
Diretoria, cada gerência, cada grupo no Total e uma supervisão, nas 5 categorias; 360, 390, 1000 e 1440 px nos dois fundos; e
o antes x depois com o mesmo payload real).
A **Parte AF** confere o bloco "Todos a Bordo 3.0" do Resumo (cenários `inc`, `incfech` e `seminc`): botão nos dois grupos
depois de "Novos Neg.", desmarcado, ausente sem a aba (`seminc` e `INCENTIVO_ATIVO = false`, também com `tab` no link); o
bloco com os 5 itens, as colunas do ICS GC e "No ritmo"; cada célula pela regra (rotas com meta do item, Real ∪ Online
distintos) e o total contra os cards da aba (Diretoria, G2, G3, IT+MO no Total e SV.IT.1); "—" nas gerências sem meta de
Heineken; as células de Cervejas e Cervejas 600ml Retornável iguais às do ICS GC num escopo com meta em todas as rotas
(também no fechamento); link `?resumo=` com e sem `tab`; PDF simulado (o bloco é um átomo) e, com as bibliotecas npm, o PDF
real (2 → 3 páginas na Diretoria); os 4 botões sem corte em 360, 390, 1000 e 1440 px. As invariantes ficam em
`frontend/tests/resumo_tab_invariantes.js`, usadas também pela conferência com dado real (bloco "Resumo de vendas: bloco
Todos a Bordo 3.0": Diretoria, cada gerência, cada grupo no Total e uma supervisão, em 1440 e 390 px; e o antes x depois
contra a main antes do bloco, `9f82f15`: Resumo sem o bloco, Executiva, cards e cascata iguais).
A **Parte AG** confere também a coluna "Real + Online" (10/11/2026): em toda linha da cascata o texto dela = `fmt0` do
`data-ro` da própria linha (invariante (h) de `cascata_invariantes.js`) e a Dif mostrada = (coluna) − Meta, nas quatro
abas, na Diretoria, numa gerência, num grupo ('IT+MO') e numa supervisão; no celular, a linha de números continua com
quatro células e o número aparece uma vez só no HTML da linha; o botão de ordenar por diferença diz só "Dif"; 360, 390,
1000, 1280 e 1440 px, com o painel lateral aberto e recolhido, sem rolagem lateral nem texto cortado; e o antes x depois
contra a main de antes dela (`f5f9fcc`), em que só a cascata muda (`CASC_INV.desfazRo`) — Executiva, cabeçalho das abas,
cards, Venda Zero, gavetas Base, Sem compra e Clientes e Resumo idênticos byte a byte.
A **Parte AG** confere a cascata com Dif (Real + Online), o selo e a Diferença dos cards (Etapa 3 do pacote v3): a Diferença
dos cards de Volume e coberturas (= `realOnline` − Meta, recontado do payload e do online; cor; 3 linhas; alturas iguais), Real
− Meta na Venda Zero, no fechamento (`incfech`) e sem online, e a do Todos a Bordo só com as rotas com meta; a cascata com as 5 colunas, o cabeçalho só >= 1000 px e os chips só < 1000 px (1440, 1000, 390 e 360 px, colunas do
cabeçalho alinhadas às linhas, sem texto cortado nem rolagem lateral); ordem padrão = código, % / Dif / Online decrescente
e invertido com "Neutraliza" no fim, o foco de volta no título, a ordem mantida ao descer e voltar e o código ao reabrir;
o selo num caso forçado (cobertura com Real 1 + 2 clientes novos online = Meta) e sem selo com o cliente coberto comprando
de novo (Real + caixa do Online >= Meta, mas clientes distintos < Meta), também no volume; o fechamento (% realizado, "sem
online no fechamento", lista com Online "—"); a Diretoria abrindo a lista de clientes da gerência em todas as abas, a
Executiva (`unidadesExec`) com as supervisões e a cascata completa na Gerência e na Supervisão; a lista de clientes
(colunas, Real = faturado, Dif = Real + Online − Meta, duas linhas no celular alinhadas ao cabeçalho); e o antes x depois
contra a main antes da etapa (`515b1e9`): Executiva, Resumo e Venda Zero idênticos, cards e cada nível da cascata iguais
depois de desfeito só o que a etapa trocou (`desfazCasc`, também usado pelos antes x depois antigos das Partes V, W, X, Z,
AA e AC e da conferência com dado real). As invariantes (a)-(g) ficam em `frontend/tests/cascata_invariantes.js`, usadas
também pela conferência com dado real (bloco "Cascata com Dif (Real + Online)": Diretoria, uma gerência, o grupo IT+MO e
uma supervisão em 1440 e 390 px, com a ordenação e a (f) card x linha da Diretoria; 360/390/1000/1440 px nos dois fundos;
antes x depois contra `515b1e9`).

A **Parte AH** confere o botão "Clientes" por agrupador (Etapa 4 do pacote v3): o botão nas 4 abas, antes da etiqueta do
dia, fora da Executiva e no perfil Rota, com o estilo pedido; um botão por agrupador (os cards que abrem a cascata; Del Valle
Frut na G2, Venda Zero no ICS GC), título e subtítulo; a lista do botão = a cascata percorrida inteira (mesmos clientes, ordem
e números, na Diretoria, numa gerência, numa supervisão, numa rota, no grupo IT+MO, no fechamento e com uma gerência no
filtro da Diretoria), só rotas com o agrupador (Todos a Bordo: a Heineken da G2 só na G211); busca por PV (1 linha), por
parte do nome, sem acento e sem caixa, "Ninguém neste filtro."; busca além do limite (`LIMITE_LISTA` trocado para 4: o
último cliente da lista inteira pelo PV e o "+ N" só com os que casam); busca e dia mantidos ao trocar de agrupador e de dia;
360, 390, 1000 e 1440 px sem rolagem lateral nem corte. A conferência compara as listas inteiras, então o config.js é servido
com `LIMITE_LISTA` alto (`semLimite`; `CONFIG` é congelado). As invariantes ficam em `frontend/tests/clientes_invariantes.js`,
usadas também pela conferência com dado real (bloco "Botão Clientes": Diretoria, a 1ª gerência com dados, uma supervisão e
uma rota dela, nas 4 abas e em cada agrupador, com a tabela de contagens; 360/390/1000/1440 px; antes x depois contra a main
`9364d62` com o mesmo payload: Executiva, cabeçalho sem o botão, cards, cascata até a lista de clientes, Base, Sem compra e
Resumo idênticos). Os antes x depois contra fronts antigos tiram o botão do cabeçalho antes de comparar (`TELA_ABA`,
`TEXTOS_TELA_PAGINA` e a Parte AC).

A **Parte AI** confere a Executiva com o cabeçalho fixo, o "Abrir por" e a busca (Etapa 5 do pacote v3), na variante 'dim'
(Meta NEG e Real por cliente nos 5 macros e 18 Key Accounts fictícias, `montaDim`): o cabeçalho visível depois de rolar (no
alto no PC; logo abaixo da barra no celular, também depois de redimensionar e trocar o filtro), sem conteúdo por trás, numa
linha no PC e em duas no celular, com a lupa abrindo o campo numa linha própria; a Parte M continua (≤ 221 px); cada botão
troca os três lugares com as invariantes (b)-(f) (Diretoria, uma gerência no filtro, G3, IT+MO e uma supervisão), ≤ 15 por
categoria e as notas; a Marca só na Diretoria, com o aviso; (a) o modo padrão idêntico à main antes da etapa (`0f6fbfe`), com o
mesmo payload, também depois de passar pelos modos; a busca por nome, PV e Key Account (até 12, etiqueta, sem as ocultas, só o
filtro) e a ficha do cliente e da KA (cartões sem tendência, "sem Meta NEG" cinza, quadrinhos, classes só de conteúdo); 360,
390, 1000 e 1440 px sem rolagem lateral nem corte, com os nomes de 96/118 px. As invariantes ficam em
`frontend/tests/dimensoes_invariantes.js`, usadas também pela conferência com dado real (bloco "Abrir por": Diretoria, cada
gerência, cada grupo no Total e uma supervisão em 1440 e 390 px, com a tabela do % da meta oficial; o antes x depois contra
`0f6fbfe`; 360/390/1000/1440 px em cada modo, na gaveta e na ficha).
A **Parte AJ** confere a tabela e o escopo do nível acima na Executiva (Etapa 6 do pacote v3): Gerência G1 com "GC.G1 | BAND"
(e o grupo com "GC.IT + GC.MO | BAND"): BAND = a Diretoria "Todas" (`#exec` e gaveta da categoria com o mesmo HTML), "Abrir
por" pela gerência, nome da aba "Gerencial", as invariantes da tabela no escopo de cima; as 4 abas de indicadores, o Resumo, o
Painel de Ritmo e o acesso guardado iguais aos do acesso; o filtro lateral não altera a Executiva em BAND; nova entrada e
reabrir a página voltam ao escopo do acesso. Supervisão SV.G2.1 com "SV.G2.1 | GC.G2": GC = o perfil Gerência G2 (o mesmo para
SV.MO.1 → GC.MO, a gerência dela, não o grupo); Diretoria e Rota sem o botão. Selo num caso forçado (Real 90% + Online 15%:
selo e fundo verde-claro, status âmbar), Online verde/vermelho pela meta do dia, ordem por Online e Faltam com o total fixo;
360, 390, 1000 e 1440 px nos dois fundos: o botão na linha do título com o traço (PC) ou numa linha própria (celular), sem
rolagem lateral, também na gaveta em BAND.

```bash
git show origin/main:frontend/data/payload.json > /tmp/real/payload.json
git show origin/main:frontend/data/online.json > /tmp/real/online.json
PAYLOAD_REAL=/tmp/real/payload.json ONLINE_REAL=/tmp/real/online.json node --test frontend/tests/conferencia_real.test.js
```

#### Como rodar os testes do front (máquina e CI)

Na máquina, uma vez só, instale as dependências de teste fixadas no `package.json` da raiz e o Chromium:

```bash
npm ci
npx playwright install chromium
node --test frontend/tests/front.test.js      # ou: npm run test:front
```

O `npm ci` põe tudo no `node_modules/` da raiz, que é onde o teste procura: **não é mais preciso `NODE_PATH`** nem
instalação global (as duas continuam funcionando, para quem já as tem). No Windows, o teste chama `python3`: ponha um
`python3.exe` no PATH (uma cópia do python do venv resolve) e garanta nele as dependências do back-end
(`pip install -r backend/requirements.txt`).

O `package.json` é **só de teste**: `"private": true`, sem `dependencies`, sem build e sem bundler — o site continua
sendo a pasta `frontend/` servida como está, e nada disso vai para o Pages. As versões são **exatas** (sem `^` nem `~`)
para a máquina e o CI rodarem o mesmo, e **`html2canvas`, `jspdf` e `exceljs` têm de acompanhar o `CONFIG.CDN` do
`frontend/js/config.js`** (hoje 1.4.1, 2.5.1 e 4.4.0). O motivo: nos testes de PDF real (Partes O e R) e no Excel do
Back Office (Parte AP) o arquivo do `node_modules` é servido no lugar do cdnjs e o painel confere o `integrity` do
`config.js`. Com a versão trocada num lugar e não no outro, o hash não bate, o `script.onerror` dispara e o teste
quebra com um erro que **parece** defeito do PR e não é — foi exatamente o que aconteceu na validação do PR #60, com
jspdf 4.x instalado à mão. Ao mexer no `CONFIG.CDN`, mexa no `package.json` no mesmo commit (e rode `npm install` para
atualizar o `package-lock.json`, que é o que o `npm ci` usa).

**No CI** (`.github/workflows/testes-front.yml`, "Testes do front"): roda sozinho em todo **PR que toca
`frontend/**`, o próprio `testes-front.yml`, o `package.json` ou o `package-lock.json`** e no push da `main` com os
mesmos paths. No `pull_request` o GitHub usa o workflow da **branch do PR**, então um PR que só troque uma versão de
teste já se testa (sem isso, o erro do jspdf 4.x que motivou este CI não rodaria teste nenhum). Dá para disparar à mão
pelo **Actions → Testes do front → Run workflow** (`workflow_dispatch`), que só aparece com o arquivo já na branch
padrão. O resultado aparece como um check no PR: clique em
**Details** no check "Testes do front" para ver os passos e o log de `node --test` (é lá que saem `# pass`, `# fail` e
`# skipped`). PR que não mexe em nenhum desses caminhos não dispara o workflow. Ele não usa Secret, não consulta o
Datasphere, não faz commit e não publica nada. O limite é de **60 min** (a suíte inteira levou 43 min 29 s numa máquina
de 8 threads em 17/11/2026); se o runner passar disso, o limite precisa subir.
No CI a suíte roda **386 e pula 3** (389 no total): os três testes que medem largura de texto renderizado (Parte W
"360 px: KPIs, quadros, medidores..." e Parte AN "(i) grande 360 px", painel aberto e recolhido) aparecem no log como
`# SKIP mede largura de texto renderizado; ...` porque o runner mede o texto ~4 px mais largo que as máquinas de
trabalho, e a folga do quadro do medidor é de 2 px. Na máquina eles rodam sempre (motivo e números no `CLAUDE.md` e no PR #62).

A **conferência com dado real** (`conferencia_real.test.js`) fica **fora do CI**, sob demanda: ela depende do payload
real passado por variável de ambiente e hoje tem 19 falhas antigas herdadas da `main`, que deixariam todo PR vermelho
sem relação com o que ele mudou.

### Layout (painel lateral no PC, topo compacto no celular)

- **PC (a partir de 1000 px)**: o cabeçalho e a barra de filtros/abas viram um **painel lateral fixo à esquerda**
  (245 px; 231 px em telas até 820 px de altura; era 272 px até a Etapa 7 do pacote v3), preto: botão ☰ (recolher), marca, "Desempenho de Rotas", mês + etiqueta de atualização + escopo (o perfil e
  o filtro, numa linha própria), **Filtro** (seletores empilhados), **Painéis** (abas na vertical com ícone; a ativa em
  vermelho), a caixa do ritmo de hoje, no rodapé **↻ Atualizar** e **Entrada** (casa) e os créditos. O conteúdo ocupa
  o resto da largura da tela; a cascata (gaveta) abre à direita do painel, com a mesma aparência de sempre.
- **Sem rolagem no painel** (Etapa 7 do pacote v3): em 1920x1080, 1440x900, 1366x768 e 1280x720 todos os itens cabem
  (menu, título, mês/atualização/escopo, Filtro, abas, caixa de ritmo, Atualizar, Entrada e créditos), aberto ou recolhido,
  em qualquer perfil (o grupo IT+MO, com três seletores, é o mais alto: sobram ~47 px em 1280x720). Ver "Visual", "PC mais
  compacto".
- **Recolher**: o ☰ deixa só os ícones (☰, abas, ↻ e casa; o nome aparece ao passar o mouse; 68 px, 64 px em tela baixa). O aparelho guarda a
  escolha (`drotas_lado`); sem armazenamento, vale só na visita. A faixa de versão nova fica no alto do conteúdo, à
  direita do painel, aberto ou recolhido.
- **Celular (abaixo de 1000 px)**: topo compacto, com a barra de filtros e abas presa no alto como antes: título com ↻
  e casa; mês e a etiqueta curta ("● 21/10 08:01"; o texto inteiro, como "Última atualização em …", fica no `title`);
  "Dia útil 13/21 (62%) · ritmo hoje 67%" (dia útil do Real até ontem e o % do ritmo; o ritmo de hoje = dia de hoje ÷
  dias úteis). O escopo sai do topo só na Diretoria (o seletor logo abaixo mostra); nos perfis com o filtro travado
  (Gerência, Supervisão, Rota) ele continua, para o contexto não sumir. Com a Executiva, as cinco abas não cabem numa
  linha em 360-640 px: a faixa das abas rola de lado (como a dos seletores) e a aba ativa fica sempre à vista.

### Aba Executiva: visão executiva (aba Diretoria, Gerencial, Supervisão ou Rota)

A chave interna continua `EXEC`; o nome visível segue o perfil (`CONFIG.ABA_EXEC_NOME`, `nomeAbaExec()` em app.js):
**Diretoria** no perfil Diretoria, **Gerencial** no perfil Gerência (inclusive nos grupos de gerências) e **Supervisão** no
perfil Supervisão e, desde a PN-60 (16/11/2026), **Rota** no perfil Rota (e sem acesso guardado, com uma rota no
filtro). O nome vale no botão da aba (barra do celular e painel lateral do PC), no
`title`/`aria-label` (o painel recolhido mostra só o ícone) e no título da aba (`#abTit`). Sem acesso guardado (link do
Resumo), pelo modo do filtro.

Desde a Etapa 5 (21/10/2026), a primeira aba da barra e a aba inicial de Diretoria, Gerência e Supervisão; desde
08/12/2026 também da Rota (até então ela abria no Volume). Desde a PN-60 (16/11/2026) a aba **existe em todos os escopos**, inclusive com uma rota escolhida: ali ela vira a
tela de quem roda a rota (bloco "A Executiva no escopo de uma rota", abaixo). Tudo segue o filtro, com os mesmos grupos da cascata: Diretoria → gerências (as com dados); uma gerência →
supervisões + a linha "Neutraliza"; grupo no Total (ex.: GC.IT + GC.MO) → as supervisões das duas, com o total do grupo;
uma supervisão → rotas; "Neutraliza" no filtro → as rotas Neutraliza. Rotas virtuais e clientes em rotas eventuais (EV*)
ficam fora das listas de unidades e dentro dos totais. Linha de total: **BAND** na Diretoria; com filtro, o código (GC.AT,
GC.IT+MO, SV.AP.1, Neutraliza). Nenhum número é recalculado por fora: tudo sai da mesma agregação dos cards.

- **A Executiva no escopo de uma rota** (PN-60, 16/11/2026; tela "Rota" mais leve desde 08/12/2026, KO; só front): com
  **uma rota escolhida** — no perfil Rota ou pelo filtro da Diretoria, da gerência ou da supervisão — a aba passa a ser a
  tela de **quem roda a rota**. Quem decide é o **escopo**, não o perfil. **Desde 08/12/2026 o perfil Rota ENTRA nesta
  aba** (o nome dela é "Rota"; até então a Rota abria no Volume, R-UI-16); as outras abas continuam na barra.
  Nenhum número novo: tudo sai da mesma agregação dos cards (`agrega()`), do online de hoje (o mesmo da caixa Online do
  card) e do payload. Ordem da tela, de cima para baixo:
  1. **Cabeçalho** (`#rlTopo`, uma linha): "Rota 211 · <primeiro nome do consultor>", embaixo "SV · GC · mês"; a lupa (abre
     a busca da Executiva), o dia da semana e o **ritmo esperado hoje** = DIA_HOJE ÷ TOTAL_DIAS_UTEIS, numa caixa preta
     (title "Dia útil X de Y"). Desde 09/12/2026 a **linha do título da aba** (título "Rota", lupa e etiqueta do dia) e o
     **"Abrir por"** ficam escondidos na rota (`#abaTopo.rlSemCab`): este cabeçalho já tem a busca, o dia e o ritmo. A lupa
     da rota (`#rlLupa`, `aria-expanded`) abre e fecha só o campo da busca, na largura toda. Fora da rota nada muda.
  2. **Faixa** (`#rlFaixa`) no lugar dos 4 KPIs: **visitas hoje** (abre a gaveta Base, como o KPI), **categorias na
     tendência x/5** (a regra do card) e **coberturas no ritmo x/n** (ICS GC + Novos Negócios; verde com x×2 >= n). Os
     quadros "Foco do fechamento" e "Meta do dia (SAP)" saem na rota.
  3. **Categorias** — os cinco medidores **compactos** (3 por linha no celular, 5 a partir de 700 px): nome, arco, % =
     (Real + Online) ÷ Meta com uma casa e "real + online", a seta numa bolinha (▲ verde com a tendência >= 100%, ▼
     vermelha abaixo) com o % da tendência, e o rodapé "dia N · ±dif" (meta do dia e online − meta do dia, a cor do PR
     #82). Sem o quadro Meta | Real | Online e sem o "faltam". Meta do dia <= 0 = "Meta batida!"; dia não útil = "sem
     meta do dia · sábado" (e a tendência com o online, como no medidor de sempre); fechamento = sem seta e sem rodapé.
     Os `data-*` do medidor são os de sempre (a conta é a mesma). Cabeçalho + faixa + Categorias cabem em 390 x 700
     (medido: terminam em 663 px com o dado real de 08/12/2026).
  4. **Clientes de hoje** — o total e a seta de recolher (aberto a cada chegada, não fica guardado), a legenda com as
     contagens e os clientes da agenda em quatro grupos, nesta ordem: **Sem compra** (no `SEM_COMPRA_HOJE` e sem pedido
     hoje), **Pediu online** (no `SEM_COMPRA_HOJE` e no "qualquer compra hoje" do online), **Comprou + online hoje** (já
     comprou no mês e pediu de novo) e **Já comprou**; em ordem de nome. Cada linha: nome, "PV · segmento" e a etiqueta em
     texto. Tocar no cliente abre a **ficha** (gaveta): volume por categoria (Meta NEG, Real e online do cliente), as
     coberturas (✓ comprou · online hoje · falta; os mesmos itens do bloco Oportunidades, KS TT só nos 4 segmentos) e o
     desempenho GDM. Rota sem dado de compra no mês: a lista sem grupos.
  5. **O que falta hoje** — Categoria | Meta do dia | Online | Falta (meta do dia − online, nunca abaixo de zero), com
     mapa de calor na Falta (falta ÷ meta do dia), "Meta batida!" com meta do dia <= 0, "sem meta do dia" em dia não útil
     e o selo "online até hh:mm".
  6. **Sem compra no mês por dia de visita** (novo) — uma barra por dia (Seg…Sex; Sab só se houver cliente com visita no
     sábado ou se hoje for sábado), hoje em vermelho, com os clientes do `SEM_COMPRA_MES` pelo dia de visita do
     `CLIENT_ROSTER` (a regra `noDia` das gavetas: "Seg - Qui" conta na Seg e na Qui). Tocar numa barra mostra a lista;
     começa em hoje. Sem `SEM_COMPRA_MES` (payload antigo) o bloco não aparece.
  7. **Coberturas: Oportunidades** — todos os itens do ICS GC, de Novos Negócios e do Todos a Bordo, **uma vez cada**, com
     os selos dos programas (ARTD KO, Cervejas e Cervejas 600ml com dois), mais os itens da **Prêmia Band** do cargo
     CONSULTOR e do segmento da rota (`caderno_planilha_cv.js`; sem segmento, o da supervisão ou o da gerência). Item do
     painel: meta e real do `agrega()` e a lista = a base da rota menos os cobertos (KS TT só nos 4 segmentos). Item da
     Prêmia que não é do painel: meta e real da `CADERNO_ITENS` (bloco `c`) e a lista **só dos clientes de hoje**, pelos
     bits da `CADERNO_CLIENTES`, com a nota "lista só dos clientes de hoje (a compra por cliente dos itens da Prêmia Band
     ainda não vem para a carteira inteira)"; sem a `CADERNO_CLIENTES`, "sem lista hoje" (nenhuma compra inventada). Chip
     "Item % · N", com os selos; a lista do item em ordem do 1º dia de visita e depois do nome, com a etiqueta "online"
     de quem pediu hoje, e o resumo Meta · Real · faltam. Item do Todos a Bordo só se a rota tem o item.
  8. **Venda Zero** — o resumo **reverter N** (o gap do indicador, o mesmo do Painel de Ritmo; sem medidor, sem
     percentual e sem tendência), **na agenda de hoje** (`OPORTUNIDADE_HOJE`) e **revertidos hoje** (`REVERTIDO_HOJE`);
     chips por dia da semana (abre em hoje) com os equipamentos do dia (nome, número e tipo de equipamento, meta de
     comodato, volume e "revertido"/"a reverter"). Fora no fechamento e nas rotas Neutraliza.
  9. **Evolução** contra o mês anterior, compacta, com a linha "Ano anterior: em construção" (nenhuma conta).
  - **Saem os blocos por unidade** ("Mapa por rota", "Agenda de hoje por rota", "Coberturas por rota"), os 4 KPIs e os
    dois quadros. Eles continuam na página, apenas escondidos; nos outros escopos a tela é **exatamente** a de antes
    (antes x depois byte a byte contra a main `f27ab58` na Parte AQ (j)).
  - **Fechamento do mês**: sem Clientes de hoje, O que falta hoje e Venda Zero; ficam cabeçalho, faixa, Categorias
    ("Real do mês fechado ÷ meta"), Sem compra por dia, Oportunidades e Evolução.
  - **"Abrir por" na rota**: escondido desde 09/12/2026; a rota fica SEMPRE em **Clientes** (o detalhe da Evolução e o
    bloco por dimensão seguem esse modo).
  - Testes: Parte AQ do `front.test.js` (variantes 'exrota', 'exrotafech', 'sab', 'cadvend'/'semcc' para a Prêmia Band)
    com a recontagem independente de `frontend/tests/rota_invariantes.js` (`esperado`/`le`/`compara`) e, com dado real,
    o bloco "Tela da rota com dado real" do `conferencia_real.test.js`.
  - O botão de **escopo do nível acima** continua só em Gerência e Supervisão.
- **Cabeçalho fixo** (Etapa 5 do pacote v3, 30/10/2026): o nome da aba (Diretoria, Gerencial ou Supervisão; até o ajuste de
  rótulos, "Resumo executivo"), o botão de **escopo** (Gerência e Supervisão; abaixo), os botões **"Abrir por"**, a **busca**
  e a etiqueta do dia (a das abas, com a caixa de comentário). Fica preso no alto durante a rolagem (sticky), com o fundo da página e uma sombra discreta embaixo, cobrindo a
  largura do conteúdo (nada aparece por trás). **PC**: no alto da área de conteúdo, numa linha (título · botões · busca ·
  etiqueta; se faltar espaço, os botões rolam de lado). **Celular**: logo abaixo da barra preta (seletores e abas), pela altura
  real dela (medida pelo app.js em `--barra-h`, de novo no resize e quando a barra muda de tamanho); linha 1 = título · lupa ·
  etiqueta; linha 2 = os botões, com rolagem lateral; tocar na lupa abre o campo numa linha própria (tocar de novo fecha). A
  medida do cabeçalho do celular (até o fim das abas, ≤ 221 px) não muda: o cabeçalho da Executiva fica abaixo dela. Nas
  outras abas o cabeçalho é o de sempre (o bloco novo só entra na Executiva). Sem filtro rápido.
- **Escopo do nível acima** (Etapa 6 do pacote v3, 30/10/2026; só Gerência e Supervisão): dois botões colados antes do "Abrir
  por", separados dele por um traço vertical no PC; no celular, numa linha própria entre o título e o "Abrir por". Gerência:
  **GC.G1 | BAND** (o marcado com `aria-pressed="true"`; o `title` traz o nome inteiro); Supervisão: **SV.G2.1 | GC.G2**. Com o
  nível de cima marcado, a Executiva inteira (KPIs, quadros, medidores, Mapa por unidade, Agenda, Coberturas,
  Evolução, gaveta da categoria, "Abrir por" e busca) é a da Diretoria "Todas" (BAND; sem o botão Marca, que é só da
  Diretoria) ou a do perfil Gerência da mesma gerência (GC): o mesmo HTML. Nas outras abas o painel continua só na gerência
  ou supervisão do acesso; o filtro lateral de supervisão/rota não altera a Executiva enquanto o nível de cima estiver
  marcado (vale de novo ao voltar). O escopo marcado fica ao trocar de aba e voltar; cada nova entrada (e reabrir a página)
  começa no escopo do acesso. O nome da aba continua "Gerencial"/"Supervisão". Implementação: `escopoAcima`
  (`aplicaAcesso` zera), `acimaAtivo()` (aba Executiva e perfil Gerência/Supervisão), lido só por `rotasAtuais` e
  `ctxInicial`; `pintaEscopo` desenha o botão (`#exEsc`, `.exTraco`, `#abaTopo.comEsc` no celular).
- **"Abrir por"** (botões no cabeçalho; o marcado tem `aria-pressed="true"`): **[nível do filtro]** (Gerência na Diretoria,
  Supervisão numa gerência ou grupo, Rota numa supervisão) · **Canal** · **Marca** (só na Diretoria) · **Clientes** · **Key
  Accounts**. Padrão = o nível do filtro, exatamente a tela de antes. Cada entrada pela tela inicial volta ao padrão. Vale em
  três lugares: o bloco do **Mapa por unidade** (com canal, cliente ou KA, no lugar do Mapa entra o bloco por dimensão de
  sempre, "Realizado x Meta NEG por …", com os chips de categoria no celular), a **gaveta da categoria** (tocar num medidor)
  e o **detalhe da Evolução** (clicar numa categoria). Agenda e Coberturas (e os KPIs, quadros e medidores) continuam
  sempre por unidade.
  - **Canal** = segmento do cliente (o da base de clientes). **Clientes** = os 15 maiores em volume (Real até ontem) de cada
    categoria, entre os que têm Meta NEG; nome do cadastro, com "PV · segmento · rota". **Key Accounts** = as redes da base
    (`REDES_CLIENTE`), somando as lojas dela no filtro atual; as 15 maiores em volume por categoria, com "N lojas". A regra dos
    15 maiores fica numa nota abaixo do quadro (não no botão).
  - **Números**: Meta = soma da **Meta NEG** dos clientes (a meta distribuída por cliente), Real = soma do Real deles. Linha de
    total = a soma de **todos** os clientes do filtro (a mesma nos três modos; = Σ dos canais), com a nota "Meta = soma da Meta
    NEG dos clientes (X% da meta oficial em Refrigerantes)": a meta oficial é a do medidor (META_VOLUME), maior porque parte
    dela não está distribuída por cliente (em 29/10/2026, na Diretoria: Refrigerantes 98,2%, Cervejas 95,8%, Still 97,0%, Água
    Mineral 95,1%, Novos Negócios 98,5%).
  - **Sem tendência** por canal, cliente ou Key Account (não existe a Meta NEG restante por cliente; nada é estimado): o bloco
    vira **"Realizado x Meta NEG por canal"** (desvio = Real ÷ Meta NEG − 1, barras divergentes como as de sempre, nome com 96
    px no canal e 118 px no cliente/KA, com reticências), a tendência aparece como "—" na caixa de comentário e a nota diz
    "Tendência por canal depende de dado novo". A gaveta da categoria mostra a mesma tabela do nível (abaixo), com "Meta NEG",
    a Tendência "—" (verde com Real ≥ Meta NEG, vermelho abaixo), o Online = Σ do online de hoje dos clientes da linha (sem
    cor: não há meta do dia por cliente) e a mesma nota. No detalhe da Evolução, só o mês atual
    (Real ÷ Meta NEG), com "O mês anterior por canal depende de dado novo" (sem estimar o anterior).
  - **Quem entra** (decisões da Karen, 30/10/2026): as rotas do filtro sem as virtuais e as EV* (que não têm clientes). A
    supervisão oculta (SV.G3.3) entra no total e no Canal, como no total da gerência, mas fica fora das listas: Clientes, Key
    Accounts e a busca (como as listas de clientes). Neutraliza entra em tudo.
  - **Marca**: o botão aparece só na Diretoria e, ao tocar, mostra o aviso "Marca: depende da descoberta no Datasphere" (sem
    números) no lugar das barras, da gaveta e do detalhe da Evolução.
  - Depende de dado novo: **D1** tendência por cliente (Meta NEG restante por cliente), **D2** mês anterior por cliente e
    **D4** marca.
- **Busca** (no cabeçalho fixo; campo arredondado com a lupa no PC, só a lupa no celular): cliente (nome do cadastro ou PV) e
  Key Account dentro do filtro atual (sem as virtuais, as EV* e a SV.G3.3), sem acento e sem diferença de maiúsculas; até 12
  sugestões (no máximo 4 Key Accounts antes dos clientes), a Key Account com a etiqueta **KEY ACCOUNT**. Escolher abre a
  **ficha na gaveta**: título = o nome; subtítulo "PV · segmento · rota · visita · Key Account" (cliente; sem a Key Account
  quando ele não tem) ou "Key Account · N lojas no filtro atual". **Volume do mês**: um cartão por categoria com Meta NEG e Real
  (soma das lojas na Key Account), sem a barra de tendência; categoria sem Meta NEG = cartão com faixa cinza e "sem Meta NEG".
  **ICS GC** e **Novos Negócios**: os quadrinhos da busca das abas (real / sem compra / não elegível = KS TT fora dos 4
  segmentos; na Key Account, "x/y lojas").
- **4 KPIs** (cards brancos, número em Source Serif 4): **Base total de clientes**, **Sem compra** ("X% da base · sem compra
  no mês"), **Visitas hoje** e **Categorias na tendência** ("x / 5", verde ou vermelho pela mesma regra do card do Volume, e
  "Coberturas no ritmo: a / b" = os cards de ritmo do ICS GC e de Novos Negócios somados). Os números são os dos cards Base,
  Sem compra e "visitas hoje" com o mesmo filtro. Base e Visitas abrem a gaveta Base; Sem compra, a gaveta Sem compra (as
  mesmas dos cards, com a barra de dias, abrindo no "Hoje": "Visitas de hoje" e "Sem compra hoje"; ver "Gavetas com barra
  de dias").
- **Foco do fechamento** (categoria em análise): "Refrigerantes está em 92% de tendência; faltam 553.417 para a meta. A
  gerência GC.AT concentra 63% dessa falta (403.372)." Falta = Meta − Tendência; a maior falta entre as unidades fora da
  tendência (% de tendência abaixo de 100), em % da soma das faltas delas. Na tendência: "… no caminho da meta".
- **Meta do dia (SAP)**: online de hoje contra a meta do dia (a mesma do card) e quantas unidades já alcançaram (meta do
  dia batida ou online >= meta do dia, a regra da caixa Online). Sem meta do dia: "sem meta do dia do SAP neste escopo".
- **Categorias**: um medidor (meia-lua) por categoria de volume (Refrigerantes, Cervejas, Still, Água Mineral,
  Novos Negócios; Del Valle Frut fica fora), preenchido com **(Real + online de hoje) ÷ Meta** (até 100%) na cor da categoria;
  no centro esse % com **uma casa decimal** (26,3%) e, embaixo, o rótulo **"Real + Online"** (decisões da Karen de 10/11/2026,
  em QUALQUER dia; até então o arco e o % eram Real ÷ Meta, inteiros, e só contavam o online em dia não útil). Sem online
  (fechamento, com o Real do mês fechado, ou sem online.json): Real ÷ Meta, ainda com uma casa, e o rótulo "real". A casa
  decimal é só do medidor: cards, cascata, gaveta, Resumo e Painel de Ritmo continuam com o % inteiro. O `.gCard` traz
  `data-pct` = o % mostrado, exato (base ÷ Meta, sem formatar);
  "faltam X para a meta" (X = Meta − (Real + online de hoje) do próprio medidor, como a Diferença dos cards e o Faltam da
  gaveta da categoria, em vermelho e negrito; com Real + online ≥ Meta, o selo **"META BATIDA!"** em destaque — pílula verde
  (`--verdeE` sobre `--menta`), peso 800, no tamanho `--fs-ex-bloco` (um passo abaixo do % do medidor) — com, pequeno embaixo,
  **"+X acima da meta"**, X = Real + online − Meta (KO, 07/12/2026; era "meta batida · +X"); no fechamento o selo vale do mesmo
  jeito, com o Real; sem online, Meta − Real; sem a linha no medidor sem meta). Com um selo no bloco, todo `.gFalta` reserva a
  altura dele, então o quadro Meta | Real | Online fica na mesma linha nos cinco medidores; quadro com **três caixas: Meta | Real | Online** (o Real
  faturado e o online de hoje, separados, não somados; "—" sem online). As três caixas ficam **lado a lado em qualquer
  largura**, inclusive 360 px no celular e 1200 px com o painel lateral aberto (decisão da Karen de 10/11/2026; entre 10 e
  12/11/2026 um medidor estreito empilhava as três em linhas, o que não tinha sido pedido e saiu). Para o maior número
  caber, as caixas **não têm padding lateral**: "5.949.999" (a Meta de Refrigerantes da BAND, o maior número de hoje, com 9
  caracteres) mede 40,5 px na fonte 8 e a caixa mais estreita, a 360 px de janela, tem 42,0 px — com 1 px de padding de cada
  lado o número já cortava. Os três números têm `data-fit-min` **7** (era 9), que é um **piso de segurança** para um número
  de 10 caracteres: no painel real a fonte nunca chega lá — o menor valor efetivamente aplicado é **8 px, a 360 px na
  Diretoria**. Ao recolher ou abrir o painel lateral a largura das caixas muda sem resize da
  janela, e os números do quadro medem de novo (`ResizeObserver` no bloco dos medidores);
  Tendência e o desvio **↓/↑ X,XX%** = |Tendência ÷ Meta − 1| (rosa abaixo de 0, verde a partir de 0, pelo
  valor exato, como o SAC: −0,03% é vermelho mesmo com o card do Volume verde em 100%); no rodapé, a **diferença contra a
  meta do dia** (KO, 07/12/2026; antes "meta do dia N · online N", que repetia o online da 3ª caixa): **"meta do dia X · dif
  ±Y"**, Y = online − meta do dia (valores crus, arredondada só no fim; "+"/"−" e "0" sem sinal), **verde** com online ≥ meta do
  dia e **vermelho** abaixo (a cor é pelo valor cru: −0,3 aparece "dif 0" em vermelho); o online por extenso fica no `title` da
  linha e num texto só para leitor de tela. Meta do dia ≤ 0 (dia útil): "meta do dia batida" (R-UI-11), em verde; sem
  online.json: "meta do dia X · sem online", neutro (nunca uma dif com online 0); dia não útil: só "sem meta do dia · sábado",
  neutro, sem o online; meta do dia nula: "meta do dia —"; fechamento: sem a linha. Nenhum número novo: a meta do dia e o
  online são os da caixa Online do card. Os medidores do Resumo do Back Office para staff são os mesmos e mudam junto. Tocar num medidor escolhe a **categoria em análise** (borda preta), que muda os
  dois quadros acima, e abre a gaveta da categoria por unidade (abaixo). Sem meta no escopo: "sem meta neste escopo" (o
  medidor não é clicável e não abre a gaveta).
  **Em dia não útil** (sábado, domingo, feriado: `DIA_HOJE == DIA_ONTEM` fora do fechamento; decisão da Karen, 31/10/2026),
  com online, o medidor anda com a venda do dia: **Tendência = Real + online + Neg Restante** e o desvio sobre ela (o arco e o
  % já contam o online em qualquer dia, acima). Em dia não útil o SAP não tem a linha de
  hoje, então a "Neg de hoje" é zero e tudo o que se vende entra por cima do plano; no fim do mês, com a Neg Restante zerada,
  a Tendência vira Real + online (é a mesma conta da Etapa 9, Real + Online + (Neg Restante − Neg de hoje), com a Neg de
  hoje zero). A caixa Real continua o Real faturado. De propósito, o card da aba Volume e a coluna "% Real" da gaveta
  continuam no % real faturado (números diferentes com rótulos diferentes). Sem online.json, em dia útil e no fechamento,
  nada muda. O `.gCard` traz `data-tend` (a Tendência mostrada) e `data-desvio` (o desvio mostrado).
- **Categoria por unidade** (gaveta; desde 22/10/2026; em **tabela** desde a Etapa 6 do pacote v3, 30/10/2026): tocar num
  medidor (ou Enter/Espaço com o foco nele) abre a gaveta **"Refrigerantes por gerência"** (ou "por supervisão", "por rota":
  o nível abaixo do escopo, como na cascata: Diretoria (ou Gerência em BAND) → gerências; gerência (ou Supervisão em GC) →
  supervisões e a linha "Neutraliza"; grupo no Total → as supervisões das duas gerências; supervisão → rotas; "Neutraliza"
  no filtro → as rotas dela; com "Abrir por" canal, cliente ou Key Account, as linhas do modo). O nome da categoria é o
  central ("Novos Negócios", sem a 2ª linha do card). Fechar (ESC, ×, tocar fora) mantém a categoria em análise; os chips do
  celular só escolhem a categoria, sem abrir a gaveta. No escopo de uma rota (PN-60) o "Abrir por" começa em Clientes, então
  o medidor abre a gaveta por cliente.
  - Colunas: **#** | **Gerência/Supervisão/Rota** (ou Canal, Cliente, Key Account) | **Meta** | **Real** | **Real + Online** |
    **% Real** | **Online** | **Faltam** | **Tendência**. Sem barras e sem Desvio: só os números, os mesmos de antes (`agrega()`,
    `statusCat`), mais o Online e o Real + Online. No fechamento do mês, sem a coluna Tendência e com o título **"Online hoje"**
    (8 colunas).
  - **Real + Online** (decisão da Karen, 10/11/2026): o MESMO valor que a linha já usava no selo e no Faltam (`data-ro`, `roCt`),
    em caixas inteiras; sem online (fechamento, sem online.json), o Real faturado. Não ordena (as quatro chaves continuam % Real,
    Online, Faltam e Tendência). A caixa de comentário ganha a linha "Real + Online" logo abaixo do Real. A coluna **% Real** não
    muda: continua Real ÷ Meta, sem o online.
  - Unidade: só o código (GC.UR, SV.G2.1, Rota 111; canal, cliente e Key Account com o nome) e, ao lado, "N supervisões /
    rotas / clientes"; o `title` da linha traz o nome inteiro. % Real = o `pctReal` do card, na cor do status. **Online** =
    volume online de hoje (unidade: o mesmo da caixa Online do card, `onlineVol`; canal/cliente/KA: Σ de
    `ONLINE.volumeCliente` dos clientes): verde com a meta do dia batida ou online ≥ meta do dia, vermelho abaixo, sem cor
    sem meta do dia (e em canal/cliente/KA) e em dia não útil (o comentário diz "sem meta do dia"). **Faltam** = Meta − (Real + Online) em vermelho, a mesma conta da Diferença dos cards
    (pedido da Karen, 30/10/2026); com Real + Online ≥ Meta, "+X" (Real + Online − Meta) em verde; no fechamento e sem online,
    pelo Real (Meta − Real). **Tendência** = o % de tendência do card (`pctTendencia`), no tom escuro do status; "—" sem tendência
    (canal/cliente/KA).
  - **Linha de total no topo**, logo abaixo do cabeçalho e fixa ao reordenar: o código (BAND, GC.G2, GC.IT + GC.MO, SV.G2.1,
    Neutraliza), fundo cinza mais escuro (`--ct-tot` #e3e3e8), negrito e fonte um pouco menor (11 px, `--ct-fs-tot`).
  - **Status** (regra de sempre, `statusCat`), numa faixa de 4 px na lateral esquerda da linha: **verde** "meta batida" = Real
    ≥ Meta; **âmbar** "na tendência" = % de tendência ≥ 100 (o número e a regra do card de Volume, não o ritmo linear: pelo
    ritmo linear a GC.PA em Refrigerantes, 51% real e 104% de tendência em 20/10, ficaria vermelha, contra o card);
    **vermelho** = o resto. No limite vale o número do card: 99,6% de tendência aparece como 100% e fica âmbar.
    **Fechamento**: só verde ou vermelho. Linhas zebradas leves, o hover um tom acima.
  - **Selo "✓ META BATIDA"** (o da cascata, Etapa 3) logo depois do código quando **Real + Online ≥ Meta** (no fechamento,
    Real ≥ Meta), com o fundo verde-claro na linha; no celular só o "✓". O status (faixa) continua pelo Real.
  - **Ordem**: padrão % Real decrescente (Real ÷ Meta exato); os títulos **% Real**, **Online**, **Faltam** e **Tendência**
    reordenam (1º clique decrescente, 2º inverte; seta ↓/↑; o título ativo em `--vermelho2`); a "Neutraliza" sempre por
    último. Unidade sem meta na categoria fica fora; o Real (e o Online) dela continua no total, como o das rotas virtuais e das
    eventuais (EV*), que nunca têm linha.
  - Subtítulo: "Real até ontem ÷ Meta · cor pela tendência do SAC · 16 gerências · ordenado por % da meta" (ou "online",
    "faltam", "tendência"); no fechamento, "Realizado ÷ Meta · cor pelo realizado · …"; por canal/cliente/KA, "Real até ontem
    ÷ Meta NEG · sem tendência · …". Rodapé: a legenda das três cores e "Clique em % Real, Online, Faltam ou Tendência para
    reordenar".
  - Passar o mouse, focar pelo teclado (Tab passa pelos títulos que ordenam e depois de linha em linha) ou tocar numa linha
    abre a caixa de comentário: Meta / Real até ontem (X%) / Real + Online / Online (· meta do dia) / Tendência (Y%); no toque, rolar a lista
    fecha a caixa.
  - **Celular** (< 700 px): sem as colunas #, Meta, Real e Real + Online (com ela a tabela passava da gaveta a 360 px; o Faltam
    já é Meta − (Real + Online) e a caixa de comentário mostra o valor); o nome sem o "N supervisões"; um valor fora do comum (ex.: o % de
    uma meta de 0,1 cx) quebra dentro da célula; sem rolagem lateral em 360 px. A gaveta mantém a aparência de sempre
    (moldura, cabeçalho, ×); a tabela é conteúdo novo (classes `.ct*` dentro do `.cuGav`), em Inter, com a escala própria
    (12 px; cabeçalho 10 px; variáveis `--ct-*`) e algarismos alinhados. O cartão `cartaoCat` continua só na ficha da busca.
- **Mapa por gerência / supervisão / rota** (07/12/2026; no lugar dos blocos "Tendência x Meta por unidade" e "Sem compra
  por unidade"): uma tabela com **uma linha por unidade** — as da cascata (`unidadesExec(ctxInicial())`), o **total na 1ª
  linha** e a "Neutraliza" por último — e as colunas **Sem compra** (% da base sem compra no mês, 1 casa: o número do bloco
  "Sem compra" de antes), **Refri · Cervejas · Still · Água · Novos Neg.** (o desvio Tendência ÷ Meta − 1 de cada
  categoria, com o sinal e 1 casa — o mesmo número das barras de antes; no fechamento Real ÷ Meta − 1; "—" sem meta) e
  **Coberturas** ("x / n" itens do ICS GC + Novos Negócios no ritmo do dia útil — no fechamento, Real ≥ Meta —, a conta dos
  cards "Ritmo de coberturas" somada). Cor **com o sinal no texto** (nunca só a cor): verde ≥ 0, vermelho abaixo;
  Coberturas verde com x × 2 ≥ n (a regra do card do ritmo; **premissa**), vermelha abaixo; Sem compra sem cor (é um
  número de base, não uma meta; **premissa**). Legenda acima da tabela. Clicar (ou Enter/Espaço) numa célula de
  categoria escolhe a categoria em análise e abre a gaveta **"Categoria por unidade"** dela (a mesma do medidor); clicar no
  Sem compra abre a **gaveta Sem compra da unidade** (as rotas dela, título "Sem compra · SV.G1.1"; no total, a do escopo)
  já no chip **"Todos"** (o mês, o mesmo número da célula). Passar o mouse, focar ou tocar numa célula abre a caixa de
  comentário (Meta / Real / Tendência / Desvio; "N sem compra de M clientes na base / Compraram no mês"; ICS GC x / n e
  Novos Negócios x / n). A 1ª coluna fica presa; com menos de 600 px de largura útil a tabela rola de lado **dentro do
  bloco** (a página nunca). Com o "Abrir por" diferente do nível, o Mapa sai e entra o bloco por dimensão de sempre (byte a
  byte o de antes). Implementação: `pintaMapa`, `#exMapa`/`#exMapaTab` (classes `.tMapa`, `.mpB`, `.mpV`, `.mpLeg`).
- **Agenda de hoje por gerência / supervisão / rota** (KO, 07/12/2026; no desenho do Mapa, no lugar da lista de barras
  ordenada por "restam"): uma tabela com o **total na 1ª linha** (BAND, GC.xx, o grupo ou a SV) e as unidades na **mesma
  ordem do Mapa** (pelo código, "Neutraliza" por último); unidade sem nenhuma rota com agenda fica fora. Subtítulo
  "Clientes com visita hoje. Atendidos = já comprou no mês + pediu online hoje." e, à direita, o selo **"online até
  hh:mm"** (a hora do `online.json`; "sem online" sem ele). Colunas: **Visitas** | **Já comprou** (no mês) | **Pediu
  hoje** (sem compra no mês e pediu online hoje) | **Restam** (sem compra e sem pedido) | **Atendidos** | barra.
  - **Nenhum número novo de venda**: as quatro contagens são as de antes (`agendaDe`): Visitas = `VISITAS_DIA.geral`,
    Já comprou = Visitas − |`SEM_COMPRA_HOJE`|, Pediu hoje = os do `SEM_COMPRA_HOJE` no `QUALQUER` do online, Restam =
    |`SEM_COMPRA_HOJE`| − Pediu hoje. Como nas listas de clientes, ficam fora as virtuais, as EV*, a SV.G3.3 (oculta) e
    as rotas sem dado de compra no mês: Pediu hoje + Restam do total = a gaveta "Sem compra hoje" (os que pediram são os
    riscados), e as Visitas podem ficar um pouco abaixo do KPI Visitas hoje (com dado real de 07/12: G3, SL e PO).
  - **Atendidos** (a única conta nova) = (Já comprou + Pediu hoje) ÷ Visitas, inteiro (arredondado), "—" sem visita;
    numa etiqueta com o número sempre visível: **verde ≥ 70%**, **âmbar 50–69%** (#8a5f00, como no Mapa), **vermelho
    < 50%** (decisão da KO; a cor sai do inteiro mostrado).
  - **Barra** 100% empilhada: já comprou (cinza escuro) → pediu hoje (verde) → restam (vermelho claro), com
    `role="img"` e os três números no `aria-label`; passar o mouse, focar ou tocar abre a caixa de comentário (visitas,
    já comprou, pediu, restam, atendidos). **Marca do expediente** (decisão da KO): traço preto em (hora do online −
    07:30) ÷ 10 h, limitado a 0–100% — "quanto do dia de vendas já passou (07h30–17h30)", na legenda. Sem online e em
    dia não útil, sem a marca. Nunca o relógio do navegador.
  - **Ordem**: a do Mapa; clicar (ou Enter/Espaço) em **Restam** ordena por Restam decrescente e o 2º clique volta à
    ordem do Mapa (`aria-sort`); o total fica sempre em cima e a "Neutraliza" sempre por último. A ordem escolhida fica
    ao redesenhar (online novo).
  - **Cliques**: o número de **Restam** abre a gaveta Sem compra no chip **"Hoje"** só com as rotas da unidade (título
    "Sem compra hoje · SV.G1.1"; no total, a do escopo). O **nome** da gerência (Diretoria) ou da supervisão (Gerência,
    e a linha "Neutraliza") abre a mesma gaveta: o Mapa não abre o nível de baixo, então a gaveta é a Sem compra. Na
    supervisão (linhas = rotas) só o Restam é clicável.
  - Some no **fechamento** (como antes) e no **escopo de uma rota** (R-EXE-10: a rota tem "Clientes de hoje"); segue o
    escopo do nível acima (R-EXE-07). Celular: a tabela rola de lado **dentro do bloco**, 1ª coluna presa; a página
    nunca rola de lado. Implementação: `pintaAgenda`, `#exAg`/`#exAgTab` (classes `.tAg`, `.ag*`); recontagem
    independente em `frontend/tests/agenda_invariantes.js` (Parte AY do `front.test.js` e o bloco "Agenda de hoje no
    desenho do Mapa com dado real" do `conferencia_real.test.js`).
- **Coberturas por unidade** (07/12/2026; no lugar da tabela de antes, que tinha as unidades nas linhas): **abas** "ICS GC ·
  x/n", "Novos Neg. · x/n" e "Todos a Bordo · x/n" (a última só com a aba Todos a Bordo ligada; x/n = os itens no ritmo, a
  conta do card "Ritmo de coberturas"; no Todos a Bordo, os itens na meta, a do card "x / n itens na meta" da aba (contada só com o Real) — a coluna
  "Status" de antes virou esse x/n). Linhas = os **itens** do grupo, do **pior para o melhor** pelo % do total ("—" no fim);
  colunas = o **total** e as unidades (as mesmas do Mapa; na Diretoria, as 16 gerências, com rolagem lateral dentro do
  bloco e a 1ª coluna presa). Célula = o % real do mês (o mesmo número da tabela de antes: `agrega().ind[k].pct`; Todos a
  Bordo só nas rotas com o item, `rotasInc`). Cor pelo ritmo do dia (`PACE_ONTEM_PCT`): **verde** no ritmo; **âmbar** até
  10 p.p. abaixo dele (`AMBAR_COB`); **vermelho com "▼"** abaixo disso; no fechamento só verde (≥ 100%) e vermelho. A aba
  escolhida fica ao redesenhar (online novo, troca de categoria) e volta para o ICS GC ao reabrir a página. Linhas zebradas
  (`--zebra`, também na 1ª coluna presa). Implementação: `pintaCoberturasExec`, `#exCobAbas` (`.cbAbas`), `#exCob` (`.tCobU`).
- **Fechamento do mês**: medidores e o Mapa pelo **realizado** (Real ÷ Meta − 1, "Realizado x Meta"); sem os quadros/blocos
  "Meta do dia" e "Agenda de hoje" (não há online nem agenda do mês fechado). O Foco do fechamento usa o realizado
  ("Refrigerantes fechou o mês em 95% da meta; faltaram …").
- **Evolução contra o mês anterior** (Etapa 8c, 22/10/2026; **barras pareadas** desde o ajuste do mesmo dia; **só Volume**):
  o último bloco, depois de "Coberturas por …".
  Compara onde estamos com onde estávamos **no mesmo dia útil do mês anterior**, pela chave `MES_ANTERIOR` do payload
  (ver "Chave `MES_ANTERIOR`"). Aparece com `CONFIG.EVOLUCAO_ATIVA = true` **e** a chave no payload; sem ela (payload
  antigo, ou a consulta do mês anterior falhou ou passou de 60 s na rodada) o bloco fica oculto, sem erro. No escopo de uma
  rota (PN-60) o bloco continua, com o total da rota; o detalhe por clique segue o "Abrir por", que ali começa em Clientes.
  - Subtítulo: "% real até ontem: Outubro/26 (dia útil 14 de 21) contra Setembro/26 no mesmo dia útil (até 21/09)."
    (`MES_LABEL`, `DIA_ONTEM` e `TOTAL_DIAS_UTEIS` do payload; `MES_ANTERIOR.MES_LABEL` e `DATA_CORTE` em dd/mm; nada fixo).
    Mês anterior com menos dias úteis que o `DIA_ONTEM` (vale ele inteiro, decisão 1): "… contra Setembro/26 inteiro (21
    dias úteis, até 30/09)." No fechamento: "% real: Setembro/26 (fechado) contra Agosto/26 (fechado)."
  - **Uma linha por categoria** (os 5 macros, na ordem de sempre, com o nome central: "Novos Negócios", sem a 2ª linha do
    card), no **total do escopo**: BAND na Diretoria; com filtro, o total da gerência, do grupo no Total ou da supervisão (o
    mesmo total dos outros blocos, com as rotas ocultas, virtuais, "{GC}-EV" e Neutraliza dentro). Mês anterior = soma dos
    pares `[Real até o corte, Meta]` das rotas (`NUCLEO.mesAnterior`; item null = a rota fica fora); % anterior = Real ÷ Meta;
    % atual = o % real do medidor (Real até ontem ÷ Meta do mês, sem arredondar); **Δ p.p.** = % atual − % anterior;
    **Δ Real** = Real atual ÷ Real anterior − 1 (só na caixa de comentário).
  - Cada linha tem **duas barras hachuradas** empilhadas sobre trilhas de 0 a 100% da meta: **em cima, em vermelho escuro**
    (`--ruim`; até 29/10/2026 era sólida), o mês de referência; **embaixo, em cinza**, o mês anterior no mesmo dia útil. Nas
    linhas por unidade (barra fina) a hachura é um pouco mais densa (passo de 3 px em vez de 4). Uma marca preta no fim da trilha
    indica 100% da meta; acima de 100% a barra enche até o fim e o número mostra o valor (ex.: 112,0%).
  - À direita, alinhados com as barras: o % do mês de referência (1 casa, negrito, Source Serif 4) e, embaixo, o do mês
    anterior (cinza; "—" sem meta anterior); ao lado, numa coluna estreita, o **Δ** em p.p. com 1 casa: **▲ verde** quando
    subiu, **▼ vermelho** quando caiu, **cinza sem seta** com 0,0 exato e "—" cinza sem dado (o sinal vem do valor exato, não
    do texto arredondado). Abaixo de 700 px o nome da categoria fica numa linha própria e o Δ desce para baixo dos valores.
  - Legenda: quadrado hachurado em vermelho escuro = o mês de referência ("Outubro/26 até 21/10"), hachurado = o mês anterior no mesmo dia útil
    ("Setembro/26 no mesmo dia útil (até 21/09)"), a marca de 100% e a regra do Δ.
  - **Detalhe por clique**: clicar numa categoria (ou Enter/Espaço com o foco nela; a seta gira e `aria-expanded` muda) abre
    logo abaixo, na própria página (não na gaveta), as unidades do escopo no mesmo desenho, menor: Diretoria → as
    gerências; gerência ou grupo no Total → as supervisões (com a linha "Neutraliza") das gerências; supervisão → as rotas.
    Ordem: Δ decrescente; unidade sem meta anterior (ou sem meta no mês) na categoria: "—", no fim. Clicar de novo recolhe;
    várias categorias podem ficar abertas. Trocar o filtro ou o perfil (e cada entrada pela tela inicial) recolhe tudo; a
    atualização do online e do payload não.
  - Caixa de comentário (mouse, teclado e toque; na categoria e em cada unidade): "Refrigerantes · BAND / Setembro/26 até
    21/09: Real 2.795.812 (47,1% da meta 5.933.000) / Outubro/26: Real 2.910.283 (41,2% da meta 7.065.000) / Δ −5,9 p.p. ·
    Real +4,1%". No toque, tocar na categoria abre as unidades e mostra a caixa; o 2º toque recolhe e fecha.
  - Decisões da Karen (21/10/2026), as mesmas da chave: (1) mês anterior com menos dias úteis que o N de hoje = ele
    inteiro; (2) **fechamento x fechamento**: com o painel em fechamento, o mês fechado contra o anterior a ele INTEIRO
    (corte = o último dia dele), com as metas dele; (3) Real do mês anterior pela rota ATUAL do cliente, na gerência de
    hoje, e o das EV* na rota oculta "{GC}-EV"; (4) % = Real até o corte ÷ meta do mês anterior inteiro (META_VOLUME da
    rota da meta; sem ela, META_NEG), Δ p.p. e Δ Real como acima; (5) só Volume, coberturas fora; (6) fora também Todos a
    Bordo, Del Valle Frut, Imperdoáveis e Venda Zero; (7) KS TT pelo segmento de hoje só quando as coberturas entrarem.
  - Conferência com dado real: `conferencia_real.test.js` (invariantes em `frontend/tests/evolucao_invariantes.js`, com as
    categorias abertas: Real e Meta de cada linha = medidor; % e Δ; Σ unidades + rotas fora = total; "—"; largura das
    barras) e o antes x depois contra a main de antes do redesenho, com o mesmo payload (as outras telas iguais).
- **Layout**: KPIs em 4 colunas no PC e 2 no celular; os dois quadros lado a lado no PC; medidores 5 por linha a partir de
  1200 px, 3 entre 700 e 1199 px e 2 no celular; o Mapa, a Agenda e as Coberturas na largura toda.

### Cabeçalho das abas (Volume, ICS GC, Novos Negócios, Todos a Bordo)

Desde a Etapa 4 (21/10/2026), o alto de cada aba é organizado assim (os números são os mesmos de antes):

- **Cabeçalho travado no PC** (Etapa 7 do pacote v3): a partir de 1000 px a linha do título (nome da aba, botão "Clientes" e
  etiqueta do dia) fica presa no alto ao rolar, com o fundo da página e uma sombra discreta, como a da Executiva; o resto
  (Base, Sem compra, linha de resumo, ficha da busca, filtro rápido) rola normalmente. Para isso a `section#abaTopo` fica sem
  caixa no PC fora da Executiva (`display: contents`): ela continua o landmark "região" com o nome da aba (`aria-labelledby=
  "abTit"`; conferido na árvore de acessibilidade do Chromium) e a ordem visual e de leitura não muda. No celular nada muda
  (o cabeçalho rola com a página).
- **Título e etiqueta do dia**: o nome da aba e, à direita, a etiqueta "Dia útil 14 de 21 · Semana 3" (no celular,
  "Quarta-feira · Sem. 3") com um "i". Passando o mouse (ou com o foco do teclado, ou tocando no celular), abre uma caixa
  de comentário com o dia da semana e o dia útil, "Real até ontem: dia útil 13/21 (62%)", "Para entrar no ritmo hoje:
  67%", "Semana N°3 (ímpar)" e "Dias úteis pela frente, com hoje: 8" (no fechamento do mês, sem esta última linha). A
  caixa some ao tirar o mouse, no ESC, tocando de novo, tocando fora ou rolando a página. Sem subtítulo.
- **Linha de resumo**: o **card de ritmo** (card branco: rótulo, ícone, "x / n", legenda), com a mesma regra e as mesmas
  cores de antes: no Volume, "Categorias na tendência" (era "Ritmo de coberturas"; só o nome mudou); no ICS GC e em Novos
  Negócios, "Ritmo de coberturas"; no Todos a Bordo e na Prêmia Band, "Itens na meta" com a linha "Status". Ao lado, o **"puxa a média"**
  (a mesma escolha de antes) num quadro de destaque: ícone "!", "Gerência / Supervisão / Rota que mais puxa a média para
  baixo", o nome em vermelho e "x de n indicadores no ritmo" (antes, "na meta"); sem ele no Todos a Bordo e na Rota. Por
  último, a **busca de clientes** (a mesma), com o rótulo "Busca por cliente" (pequeno, caixa alta, cinza de apoio) acima
  do campo e o placeholder "Digite nome, código ou rede". No PC a linha é 260 px | 1fr | 1,1fr; no celular, a busca fica na linha de
  baixo. A ficha do cliente abre logo abaixo da linha. (No PC, desde a Etapa 7 do pacote v3: 234 px | 1fr | 1,1fr; 221 px
  em telas até 820 px de altura.)
- **Base total de clientes** ("visitas hoje N") e **Sem compra X%** ("sem compra hoje N"), no mesmo formato, só com uma
  supervisão (ou "Neutraliza") ou uma rota no filtro (perfis Supervisão e Rota, ou a Gerência com uma supervisão/rota
  escolhida): ficam acima da linha de resumo. Na Diretoria e na Gerência eles saem das abas (a aba Executiva traz esses
  números). Sem o "puxa a média" (a Rota sempre), o card de ritmo vai para a linha deles: **três cards
  lado a lado**, e a busca fica sozinha na linha de baixo. Os dois cards abrem as gavetas com barra de dias (abaixo).
- **Filtro rápido dos cards**: acima da grade, "Todos N · Abaixo N · No ritmo N". Só mostra ou oculta os cards (a ordem e
  as cores não mudam); o card indisponível só aparece em "Todos"; um filtro sem card fica desabilitado; volta para
  "Todos" ao trocar de aba (e quando o filtro escolhido fica sem card numa atualização).

### Gavetas com barra de dias (Volume, Base e Sem compra)

Desde a Etapa 6 (21/10/2026), três listas de clientes ganharam a mesma barra de dias de visita das listas de cobertura
("Hoje · Seg · Ter · Qua · Qui · Sex · Todos"), com a mesma regra e a mesma aparência (nenhum estilo novo na gaveta):

- **"Hoje"** = quem tem visita hoje (o campo de visita de hoje do SAP, que respeita a semana par/ímpar); **um dia** = quem
  tem esse dia no dia de visita: o cliente com mais de um dia ("Seg - Qui", "Ter - Sex"...) aparece em **cada um** dos dias
  dele (na Seg e na Qui) e uma vez só no "Todos"; **"Todos"** = todos.
- **Volume** (lista de clientes da cascata, o último nível): abre em **"Todos"** (a lista de antes: Meta, Real, Dif. Abs e
  %, do mais negativo para o mais positivo); os chips só filtram, a ordem fica.
- **Base** (card Base total de clientes; na Executiva, os KPIs Base e Visitas hoje): abre em **"Hoje"** = a lista "Visitas de
  hoje" de sempre (riscado + "Venda Online" para quem já pediu online hoje). Um dia = os clientes da base com visita no dia;
  "Todos" = a base. Título "Visitas de hoje" no Hoje e "Clientes da base" nos outros.
- **Sem compra** (card Sem compra; na Executiva, o KPI Sem compra): abre em **"Hoje"** = a lista "Sem compra hoje" de
  sempre (agendados de hoje sem compra no mês). Um dia e "Todos" = os clientes da base **sem compra no mês**
  (`SEM_COMPRA_MES`) com visita no dia / todos. Título "Sem compra hoje" no Hoje e "Sem compra" nos outros; riscado +
  "Venda Online" para quem pediu online hoje. Payload sem `SEM_COMPRA_MES` (o de antes da Etapa 1): só o "Hoje", sem a
  barra.
- **Números**: o "Hoje" da Base é o "visitas hoje" do card Base; o "Hoje" do Sem compra, o "sem compra hoje" do card; o
  "Todos" do Sem compra, o Sem compra do card (o `semCompra` das rotas); o "Todos" da Base, a Base total. Como nas listas
  de clientes de sempre, as rotas virtuais, as das eventuais (EV*) e a supervisão oculta (SV.G3.3) ficam fora das listas,
  mas a SV.G3.3 está nos cards: na G3 e na Diretoria a lista fica abaixo do card exatamente pelos clientes dela (21/10:
  295 na base, 63 visitas hoje e 23 sem compra). Quando alguma rota do filtro não tem venda no mês, o card mostra "sem
  venda do dia" no lugar do "sem compra hoje" e a lista traz as rotas com dado.
- O "Hoje" vem inteiro, como antes. Nos outros dias e no "Todos" (a base da Diretoria tem ~29 mil clientes) a lista mostra
  os primeiros 400 (`CONFIG.LIMITE_LISTA`, o das listas da cascata) e "+ N clientes — filtre por rota para ver todos."; o
  subtítulo traz sempre o total ("1.327 clientes na base", "182 de 1.327 clientes da base · nenhum faturamento no mês").
- Cada vez que a gaveta abre, a barra volta ao padrão.

### Botão "Clientes" por agrupador, com busca (Volume, ICS GC, Novos Negócios, Todos a Bordo)

Desde a Etapa 4 do pacote v3 (30/10/2026; só front), o cabeçalho das 4 abas tem, antes da etiqueta do dia, o botão
**Clientes** (arredondado, ícone de pessoas, borda cinza, fundo branco; borda preta no hover). Não aparece na aba Executiva
(Diretoria, Gerencial, Supervisão); no perfil Rota aparece (a lista da rota). Ele abre a gaveta **"Clientes · <agrupador>"**
com a lista de clientes do filtro atual:

- **A lista é a mesma do último nível da cascata** (as mesmas funções e regras; os cards e a cascata não mudam): Volume =
  Cliente | Meta | Real | Online | Dif. Abs | %, pela Dif. Abs (barra de dias em "Todos"); ICS GC, Novos Negócios e Todos a
  Bordo = só quem ainda não comprou o item, pelo nome, com a barra de dias em "Hoje" e o riscado "Venda Online"; Venda Zero
  = os equipamentos, pelas geladeiras.
- **Um botão por agrupador** no alto (o mesmo estilo dos chips de dia), na ordem dos cards: os que abrem a cascata (o
  indicador disponível no filtro). Volume = os 5 macros (e o Del Valle Frut onde o card dele aparece: na G2, fora da
  Diretoria); ICS GC = os itens e a Venda Zero; Novos Negócios = os itens; Todos a Bordo = os itens com rota com meta no
  filtro. Subtítulo: "<aba> · " + o resumo do card (ex.: "Volume · Meta 7.065.000 · Real 5.319.114 · tendência 93%").
- **Rotas**: as do filtro sem as virtuais, as das eventuais (EV*) e a supervisão oculta (SV.G3.3), como nas listas de
  sempre, e **só as que têm o agrupador disponível** (decisão da Karen de 30/10/2026); no Todos a Bordo, só as com meta do
  item. Na Gerência, na Supervisão e na Rota, é exatamente o que a cascata mostra (ela não entra em rota "indisponível"); na
  Diretoria a cascata abre a gerência direto nos clientes e mostra também os das rotas sem o agrupador (em 29/10/2026, por
  exemplo, 95 clientes de KS TT, 194 de Artd KO e 440 de Perfetti TT), que ficam fora do botão.
- **Busca** ("Buscar cliente (nome ou PV)", acima dos botões): filtra enquanto digita, sem acento e sem diferença de
  maiúsculas, pelo nome ou pelo PV (contém). Procura na lista inteira, antes do limite de 400 linhas: o aviso "+ N clientes
  — filtre por rota para ver todos." conta só os que casam; sem resultado, "Ninguém neste filtro.". A busca e o dia
  escolhido continuam ao trocar de agrupador ou de dia; ao reabrir a gaveta, tudo volta ao padrão. Nenhum PV está em mais
  de uma rota do roster (29/10/2026: 0 de 29.289), então a busca por um PV inteiro dá 1 linha (um PV mais curto pode estar
  contido em outro).
- O card "Busca por cliente" da aba e a ficha do cliente não mudam. Na gaveta, só o campo de busca é estilo novo
  (`.cliBusca`, com a escala no próprio escopo); os botões e as listas são os de sempre.
- Testes: Parte AH do `front.test.js` e a conferência com dado real (invariantes em `frontend/tests/clientes_invariantes.js`:
  lista do botão = a cascata percorrida inteira, só rotas com o agrupador, busca = a lista filtrada; e o antes x depois contra
  a main `9364d62` com o mesmo payload).

### Rótulo "Novos Negócios" do macro de volume Dest+Art+Cnd

O macro de volume `VOL DEST+ART+CND` (no payload e no back-end, rótulo "Dest+Art+Cnd"; nada muda lá) aparece no painel como
**Novos Negócios**. O rótulo fica num lugar só, `config.js`: `CONFIG.ROTULO_VOLUME_NOVOS` ("Novos Negócios"),
`CONFIG.ROTULO_VOLUME_SUB` ("Dest+Art+Cnd") e `rotuloFront(k, rotulo)`, que troca o nome desse macro e devolve o rótulo de
quem chama nos demais (usada pelo `rotuloInd` do app.js, pelo resumo.js e pelo ritmo.js). Onde aparece:

- **Card da aba Volume** (Diretoria, Gerência, grupos, Supervisão e Rota): "Novos Negócios" e, embaixo, "Dest+Art+Cnd" numa
  2ª linha menor e mais clara (`.ind .tsub`: `--fs-card-sub` 11 px, `--fw-card-sub` 400, `--txt-apoio`, ~5,7:1 no rosa e
  no verde claro). Só esse card tem a linha; para a grade não deformar, a lista que tem esse card dá a todos os cards de
  volume a altura mínima `--h-card-vol` + a linha (os cards de volume continuam iguais entre si).
- **Só o nome** ("Novos Negócios", sem a 2ª linha): visão executiva (medidores, Mapa por unidade, Foco do fechamento,
  Meta do dia, Evolução, dicas), título da gaveta (só o texto; nenhum estilo novo), ficha da busca, Resumo de vendas e PDF,
  Painel de Ritmo.
- Não confundir com a **aba/grupo de coberturas Novos Negócios** (`NOVOS_NEG`: Campari, Dreher, Perfetti TT, Artd KO,
  Aperol), que não muda.

### Visual (fonte, escala e cores)

- **Fonte**: Inter variável servida pelo próprio site, sem CDN nem Google Fonts:
  `frontend/assets/fonts/inter-latin-wght-normal.woff2` (48 KB, carregado com `preload`) e
  `inter-latin-ext-wght-normal.woff2` (85 KB, só baixado se a página usar um caractere fora do latin), do pacote
  `@fontsource-variable/inter` 5.3.0, com a licença em `frontend/assets/fonts/OFL.txt` (SIL Open Font License 1.1).
  `@font-face` com `font-display: swap`; fallback `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`.
  Como a fonte chega depois do 1º desenho, `encaixa()` mede de novo quando ela carrega, e o PDF do Resumo espera
  `document.fonts.ready` antes da captura. Para trocar a versão: copiar os dois `*-wght-normal.woff2` e o LICENSE do
  pacote para `assets/fonts/` (os nomes ficam iguais).
- **Números grandes em Source Serif 4** (desde a Etapa 2): `frontend/assets/fonts/source-serif-4-latin-wght-normal.woff2`
  (50 KB, só o subset latin, mesmo `unicode-range` da Inter; `@fontsource-variable/source-serif-4` 5.3.0, licença em
  `OFL-source-serif-4.txt`), `@font-face` local com `font-display: swap` e pesos 200-900, sem `preload` (só é baixada
  quando a tela principal desenha um número). Variável `--serif` (`'Source Serif 4', Georgia, 'Times New Roman', serif`)
  aplicada SÓ ao % dos cards (`.ind .big`; a seta ▲▼ fica na Inter), ao número da caixa Online (`.obox b`), aos
  números dos cards do topo e dos KPIs da Executiva (`.card .n`) e ao % no centro dos medidores da Executiva (`.gPct`; o
  "real" embaixo fica na Inter). A gaveta, o Resumo, o PDF do Resumo, o Painel de Ritmo, a entrada e os textos
  continuam em Inter. Os números da tela principal (cards, cards do topo, cabeçalho, busca, rodapé) usam
  `font-variant-numeric: lining-nums tabular-nums` (algarismos alinhados e de largura fixa); a gaveta, o Resumo e o
  Painel de Ritmo ficam como estavam. Os números dos cards do topo também encaixam (`data-fit`, mínimo 16 px; se nem
  assim couber, quebram como antes).
- **Escala tipográfica** (variáveis em `:root` do `app.css`; o celular, até 640 px, redefine; a partir de 1000 px o painel
  lateral e o conteúdo usam ~90%/~85% destes valores desde a Etapa 7 do pacote v3: ver "PC mais compacto" abaixo; a coluna
  "PC" é a de antes, que continua valendo na gaveta, no Resumo, na entrada e em 641-999 px):

  | Nível | PC | Celular | Peso | Onde |
  |---|---|---|---|---|
  | `--fs-titulo` | 30 px | 24 px | 700 | cabeçalho, entrada, título do Resumo |
  | `--fs-card` | 19 px | 18 px | 600 | título do card e da caixa de seleção |
  | `--fs-ind` | 30 px | 28 px | 700 | o % dos cards; números dos cards do topo |
  | `--fs-valor` | 15 px | 14 px | 500 | Meta e Real dos cards, opções |
  | `--fs-legenda` | 12,5 px | 12 px | 400 | legendas, hora de atualização, seletores e abas |
  | `--fs-nota` | 11,5 px | 11 px | 400 | rodapé da página (rotas · mês · dias úteis, clientes que compraram, Online, Fonte) e crédito |
  | `--fs-nota-mini` | 9,5 px | 9,5 px | 400 | legendas abaixo dos blocos da visão executiva e crédito do painel lateral |

  As duas `--fs-nota*` (ajuste de rótulos) deixam as notas ~1 px menores (eram `--fs-legenda`, `--fs-ex-mini` e
  `--fs-lado-sec`), com as mesmas cores (AA: rodapé 5,9:1, crédito 4,8:1, painel lateral 7,3:1). A gaveta (`.drw`, inclusive
  as notas de rotas virtuais e eventuais), o Resumo, os PDFs e o Painel de Ritmo não usam.

  Os cards de indicador (`.ind`) redefinem a escala no próprio escopo, ~12% menor e igual no PC e no celular:
  título 15 px (`--fs-card`; a 2ª linha do card Novos Negócios 11 px, `--fs-card-sub`), Meta/Real/Diferença 11,5 px (`--fs-valor`), % até 25 px (`--fs-ind`), oportunidades
  11 px (`--fs-legenda`), "no ritmo"/"faltam" 12,5 px (`--fs-acao`), número do Online até 19 px (`--fs-online`) e
  rótulos do Online 9,5 px (`--fs-online-rot`).
  O % dos cards e o número do Online partem da escala e só diminuem se não couberem (`data-fit=""` + `encaixa()`). As tabelas do
  Resumo mantêm os tamanhos próprios das caixas (`.rs-k`), que se ajustam ao número de colunas (16 gerências na
  Diretoria, PDF). Alturas mínimas por tipo: `--h-card-vol`, `--h-card-cob` (cobertura e Todos a Bordo; 136 px no PC
  e 134 px no celular, a altura natural dos cards com a escala menor), `--h-kpi`,
  cards da mesma linha da grade ficam com a mesma altura. O indicador de ritmo (caixa Online) dos cards tem tamanho,
  raio e peso fixos (`--ritmo-*`).
  A aba Executiva tem a própria escala, também em `:root` e igual no PC e no celular (`--fs-ex-*`): título dos blocos 16
  px, título dos medidores 13 px, % do medidor 20 px, Meta/Real 13,5 px (encaixa até 9 px), tendência 15 px, desvio 12 px,
  linhas das barras 11,5 px, células da tabela 12 px, rótulos pequenos 10,5 px (as legendas abaixo dos blocos, 9,5 px:
  `--fs-nota-mini`) e cabeçalho da tabela 10 px.
- **PC mais compacto** (Etapa 7 do pacote v3, 30/10/2026): a partir de 1000 px a tela fica ~90% do tamanho de antes e, em
  telas baixas (até 820 px de altura, ex.: 1366x768 e 1280x720), ~85%, para o painel lateral não rolar e caber mais
  informação. Só por variáveis de tamanho (nunca `zoom` nem `transform: scale`), em dois blocos `@media` no fim das regras de
  tela do `app.css` (`(min-width:1000px)` e `(min-width:1000px) and (max-height:820px)`). As letras e os espaçamentos ficam no
  escopo `.lado` (painel lateral) e `.wrap` (conteúdo: cabeçalho das abas, cards do topo, linha de resumo, busca, cards de
  indicador, filtro rápido, KPIs e blocos da Executiva, barra do Resumo de vendas e rodapé); alturas mínimas, caixa Online e
  largura do painel em `:root`. A gaveta (`.drw`), a tela do Resumo e o PDF, o Painel de Ritmo, a entrada, a faixa de versão
  nova e a caixa de comentário ficam fora dessas caixas e não mudam; abaixo de 1000 px nada muda. Os números, textos, cores e
  a ordem são os mesmos; os `data-fit` continuam encaixando o % e o Online. Valores (antes → 90% → 85%):

  | Variável | Antes | PC | PC baixo |
  |---|---|---|---|
  | `--fs-titulo` / `--fs-card` / `--fs-ind` | 30 / 19 / 30 | 27 / 17 / 27 | 25,5 / 16 / 25,5 |
  | `--fs-valor` / `--fs-legenda` | 15 / 12,5 | 13,5 / 11,5 | 13 / 10,5 |
  | `--fs-nota` / `--fs-nota-mini` | 11,5 / 9,5 | 10,5 / 8,5 | 10 / 8 |
  | `--fs-lado-tit` / `--fs-lado-aba` / `--fs-lado-sec` | 22 / 14 / 10,5 | 20 / 12,5 / 9,5 | 18,5 / 12 / 9 |
  | `--fs-busca-rot` / campo da busca | 10,5 / 16 | 9,5 / 14,5 | 9 / 13,5 |
  | `--fs-ex-bloco` / `-gtit` / `-gpct` / `-valor` / `-tend` | 16 / 13 / 20 / 13,5 / 15 | 14,5 / 11,5 / 18 / 12 / 13,5 | 13,5 / 11 / 17 / 11,5 / 13 |
  | `--fs-ex-pill` / `-rot` / `-cel` / `-mini` / `-th` / `-busca` | 12 / 11,5 / 12 / 10,5 / 10 / 13 | 11 / 10,5 / 11 / 9,5 / 9 / 12 | 10 / 10 / 10 / 9 / 8,5 / 11 |
  | cards `.ind`: `--fs-card` / `--fs-valor` / `--fs-ind` / `--fs-legenda` | 15 / 11,5 / 25 / 11 | 13,5 / 10,5 / 22,5 / 10 | 13 / 10 / 21 / 9,5 |
  | cards `.ind`: `--fs-acao` / `--fs-online` / `--fs-online-rot` / `--fs-card-sub` / `--pad-esq` | 12,5 / 19 / 9,5 / 11 / 15 | 11,5 / 17 / 8,5 / 10 / 13,5 | 10,5 / 16 / 8 / 9,5 / 13 |
  | `--h-card-vol` = `--h-card-cob` / `--h-kpi` | 136 / 124 | 122 / 112 | 116 / 105 |
  | linha "Status" do card do topo (`.card .st`, `--fs-st`) | 10 | 9 | 8,5 |
  | `--ritmo-h` / `--ritmo-w` / `--ritmo-raio` | 62 / 84 / 10 | 56 / 76 / 9 | 53 / 71 / 8,5 |
  | `--lado-aberto` / `--lado-recolhido` | 272 / 76 | 245 / 68 | 231 / 64 |
  | coluna do card de ritmo (`--abres-col`) / mínimo da grade (`--lista-min`) | 260 / 340 | 234 / 340 | 221 / 310 |

  Espaçamentos novos (só no PC, mesma proporção): `--lado-pad`, `--lado-gap`, `--lado-menu`, `--lado-tab-pad`, `--lado-ico`,
  `--lado-btn-h` e afins no painel; `--aba-mt`, `--abcab-*`, `--cards-gap`, `--card-pad`, `--ki`, `--foco-pad`, `--busca-pad`,
  `--chip-pad`, `--lista-gap`, `--ind-*`, `--obox-pad` no conteúdo; `--exfoco-pad`, `--bloco-pad`, `--gauges-gap`, `--gcard-pad`,
  `--gsvg`, `--gpct-mt`, `--divs-gap`, `--exab-*` na Executiva. O mínimo da grade dos cards fica em 340 px no PC comum: com
  menos (306-330 px), em 1680-1920 px a grade ganhava uma coluna e o % de números de 7 dígitos cortava (conferido com o payload
  real e o sintético "grande"); em tela baixa (letra ~85%), 310 px cabem e 1280x720 passa a ter 3 colunas (eram 2).
  Testes: Parte AK do `front.test.js`.
- **Cascata (gaveta que abre no card)**: mantém a aparência de antes do ajuste visual (commit `0a59eb4`), fora o que a Karen
  autorizou na Etapa 3 do pacote v3 (só classes novas, abaixo), em todos os
  níveis (gerências, supervisões, rotas, clientes, Visitas de hoje, Sem compra, Venda Zero): tamanhos, pesos,
  espaçamentos, colunas, alturas, bordas e cores de antes, e os cinzas antigos (`--cinza`, `--cinza-escuro`
  redefinidos em `.drw`). A única diferença é a fonte: Inter, herdada do body (o % da linha de grupo era serifado). A
  barra de dias que entrou na lista de volume e nas gavetas Base e Sem compra (Etapa 6) é a mesma das listas de cobertura,
  com o mesmo estilo.
  A escala tipográfica, as alturas mínimas e a regra do vermelho NÃO valem dentro dela. Em 390 px o nome do cliente
  na lista de volume (`.cCli .nm`, coluna estreita) corta com reticências, como antes. A gaveta "Categoria por unidade" da
  visão executiva é conteúdo novo dentro dela, só com classes novas (`.cu…`, escala e cores próprias); nada do que está
  acima muda. **Etapa 3 do pacote v3 (autorizada)**: a linha da cascata de todas as abas menos a Venda Zero (`.cLin.v3`, com
  `.cNomeL`, `.cSelo`, `.cPct`, `.cDif`; fundo `--bat-bg` #eef8f2 e borda `--bat-borda` #cfe9db com o selo), o cabeçalho de
  colunas (`.cOrd`, PC) e os chips "Ordenar:" (`.cOrdCh`, celular) e a lista de clientes de volume com Online
  (`.cCab.v3`/`.cCli.v3`); no PC (>= 1000 px), com a cascata aberta (`#drw[data-casc]`; não na Venda Zero), a gaveta tem
  `max-width: 860px` (centralizada à direita do painel lateral), menos padding no cabeçalho e no corpo e as linhas em
  colunas fixas (`--casc-cols`: as do mockup, `minmax(190px,260px) 140px 92px 170px 140px`, com mínimos menores para caber a
  1000 px, quando a gaveta tem 728 px). A caixa do Online (`.cOn`), as linhas sem dados (`.cLin.off`), a nota das
  virtuais, o botão de voltar, a barra de dias, as listas de cobertura e de Venda Zero e as gavetas Base, Sem compra e
  "Categoria por unidade" não mudam.
- **Cards de indicador**: grade `repeat(auto-fill, minmax(var(--lista-min), 1fr))` a partir de 1000 px (340 px; 310 px em
  tela baixa: 3 colunas em 1366-1536 px e em 1280x720, 4 em 1920 px, 2 em 1000-1280 px com mais de 820 px de altura); no
  celular, uma coluna. Faixa lateral de 5 px (`border-left`) na cor do status: `--ruim` abaixo,
  `--verde` no ritmo; o padding esquerdo desconta a faixa (o conteúdo começa onde começava) e o card indisponível
  (`.off`) não tem faixa.
- **Cores**: o fundo rosa (abaixo do ritmo/tendência) e o verde claro (no ritmo) dos cards são premissa (não mudaram
  com a faixa). O **vermelho**
  fica só para o % abaixo, o déficit ("Diferença" negativa e "faltam", classe `acao falta`) e os alertas ("puxa a
  média", avisos e erros). Meta, Real, rótulos e textos de apoio ("abaixo da tendência", "oportunidades do dia",
  "meta do dia", legendas) usam `--txt`/`--txt-apoio` (fora da cascata), com contraste AA (4,5:1) nos fundos claros e escuros. O verde
  do ritmo não muda. Divisórias: espaço (gap) e, onde separa, linha de 1 px de baixa opacidade (`--linha-suave`).
- **Cabeçalho no celular** (até 640 px): mesma informação, mais baixo (em 390 px, 213 px até o fim das abas, eram
  295 px): bloco de datas sem caixa em até 2 linhas, seletores e abas numa linha; a barra continua sticky.

## Volume: tendência pelo critério do SAC

Por rota × macro de volume (Refrigerantes, Cervejas, Still, Água Mineral, Novos Negócios = Dest+Art+Cnd):

| Campo | Conta |
|---|---|
| Meta | `META_VOLUME_Chave_Meta_SAP`: a meta da rota (o SAC mostra ela no campo "Meta NEG") |
| Vol Real | `FX_VOL_PADRAO_FAT` do mês com `NF_STATUS_Nota_Fiscal` em Acertado, Meta Neg ou Em Aberto |
| Neg Restante | `META_NEG` de hoje até o fim do mês pela rota da meta (`CD_ROTA_Chave_Meta_SAP`), direto quando a `META_NEG` do mês fica a até 1% da Meta; senão Meta × (restante ÷ mês) |
| Tendência | Vol Real + Neg Restante |
| % Tendência | Tendência ÷ Meta; verde a partir de 100% |
| Dif | Vol Real − Meta |
| Meta do dia | `META_RECUPERAVEL_ROTA` pela rota da meta (`CD_ROTA_Chave_Meta_SAP`, como o SAC) com `DATA_MOVIMENTO` = hoje (sem a medida, fica "—") |
| Neg de hoje (`negHoje`, só informada) | a parte da Neg Restante planejada para hoje, na mesma escala (ver "Neg de hoje") |

A rota da meta é a mesma que o SAC usa: pela rota atual do cliente, quem foi transferido levaria a curva
para outra rota. Se a consulta pela rota da meta não funcionar, o gerador volta à curva pela rota do cliente
(sempre escalonada) e avisa. Casos-limite: rota com META_VOLUME mas sem META_NEG usa os dias úteis restantes (contando hoje) no lugar da
curva; rota sem META_VOLUME usa a soma de META_NEG como meta; sem nenhuma das duas, o indicador fica
indisponível, a não ser que a rota tenha Real na categoria (diferente de zero com 1 casa): aí, desde 27/10/2026, entra com meta 0 e tendência = Real,
para o Real somar no total da gerência como no SAC (ex.: R31 Cervejas, T07; só os 5 grupos, Del Valle Frut não). Cada caso aparece nos avisos da execução, assim como a meta da rota não distribuída nos
clientes, por gerência (META_VOLUME − soma de META_NEG).

Supervisão e gerência somam as rotas e recalculam o % (rotas Neutraliza e virtuais entram no total da
gerência, nunca na supervisão; as Neutraliza têm a linha "Neutraliza"). O volume online de hoje não entra na tendência: fica no quadro Online
e na coluna própria do Resumo de vendas. A **barra por cliente** (busca, aba Volume) é a exceção:
Real do cliente = Vol Real do cliente + volume online de hoje do cliente (`online.json` → `volumeCliente`),
sobre a META_NEG do cliente, com a mesma regra de cor (vermelho abaixo do ritmo do mês, amarelo até 100%,
verde a partir de 100%).

## Fechamento do mês (automático)

Do dia 1 do mês até o fim do 1º dia útil — e, a partir do 2º dia útil, enquanto alguma gerência ainda não
tiver `META_VOLUME` e `META_COBERTURA` do mês novo — o painel mostra o **mês anterior fechado**:
coberturas, volume (Meta da rota, Real, Dif e % realizado, sem tendência nem meta do dia) e listas do mês anterior,
calendário completo (dia útil = total, ritmo 100%), Venda Zero indisponível e a tag âmbar
"Fechamento Mês/AA". O quadro Online e os acompanhamentos que seguem o online (revertidos, sem compra hoje) usam os pedidos de
hoje. O 1º/2º dia útil vem do calendário do Datasphere (ou do cálculo local, se ele falhar). O input
`fechamento` do workflow só troca o rótulo da tag e não é necessário no dia a dia.

**O quadro Online no fechamento** (relato da Karen, 02/12/2026): em TODAS as abas (Volume, ICS GC, Novos Negócios e
Todos a Bordo) o quadro mostra **só o número do online de hoje**, com o rótulo "online hoje" e sem cor de
avaliação — não há "meta do dia", "no ritmo" nem "Meta batida!" com o mês fechado. É o mesmo que a cascata já
mostrava. Até 02/12/2026 os cards das três abas de **cobertura** comparavam o online de hoje com a "meta do dia"
calculada do mês FECHADO (no fechamento o dia útil é o total, então aquela conta dá Meta − Real): um número que
não mudava em nenhuma rodada do fechamento e que ainda pintava o quadro de verde. O Volume já estava certo.
Nenhum número mudou: Meta, Real, Diferença, %, "faltam N hoje" e o próprio número do online continuam iguais.

Para conferir com os dados reais (sem publicar nada): **Actions → Conferir tendência → Run workflow**
(opcional: `hoje` = 2026-11-01, 2026-11-03...). O artifact traz `relatorio_tendencia.md` (só totais e códigos de
rota/supervisão) e o `payload.json`/`online.json` que o gerador publicaria naquela data.

### Conferência contra a tela do SAC (seção 4 e E7)

**Como adicionar a tela do dia.** Copie os números da tela do SAC "Acompanhamento de Vendas - Refrigerantes" para
`backend/conferencia/sac/refri_AAAA-MM-DD.csv` (a data do relatório: a de hoje ou o input `hoje` do workflow) e
faça commit no branch que vai rodar o workflow. Formato (separador `;`):

```
# Tela do SAC "Acompanhamento de Vendas - Refrigerantes", 20/10/2026 ~09h (sigla da gerência)
GC;Real;Meta;Tendencia;MetaDia
AN;141599;400000;366114;13647
AP;157107;398000;367864;18505
```

- A primeira linha que começa com `#` diz a fonte e o horário (aparece no relatório); linhas vazias e outras com `#`
  são ignoradas. O cabeçalho é exatamente `GC;Real;Meta;Tendencia;MetaDia` (acento e maiúsculas tanto faz).
- `GC` = sigla do painel (AN, AP, ..., RI; "GC.AN" também vale). Números inteiros, com ou sem ponto de milhar
  (`141.599`), vírgula decimal se houver. Coluna sem o dado na tela: deixe vazia (ex.: `G1;125590;490003;406863;`)
  e essa célula não é comparada.
- Arquivo fora do formato (cabeçalho, nº de colunas, sigla desconhecida ou repetida, texto no lugar de número) dá
  um erro claro na seção 4 e a E7 não aparece. Sem o arquivo do dia, a seção 4 diz "sem tela do SAC para esta data".

**Seção 4 (aceite).** Por gerência do CSV, na ordem do painel, e o total (**TOTAL BAND** com as 16): Real, Meta,
Tendência, % e Meta do dia da API (as funções do gerador) contra o SAC, com OK/DIVERGE em cada comparação. Tolerâncias:
Real ±0,1%; Meta exata (inteiros arredondados); Tendência ±0,2%; % ±0,1 p.p.; Meta do dia ±1%.

**Seção E7 (diferenças contra o SAC, Refrigerantes; só com o CSV do dia).** Só relata, não muda o gerador:
- Diferença = **painel − SAC** (negativa: o SAC soma mais). O modelo de vendas é lido **sem filtros de escopo** (sem
  gerência, rota ou base de clientes): Real = `FX_VOL_PADRAO_FAT` do mês com os status do Vol Real; Meta do dia =
  `META_RECUPERAVEL_ROTA` de hoje.
- A primeira tabela testa qual coluna de gerência do modelo reproduz a tela (soma de |modelo − SAC| nas gerências do
  CSV); a menor é usada no resto da seção. Depois vem um resumo das hipóteses: (a) rotas que o SAC soma e o painel
  exclui, (b) rota atribuída a outra gerência, (c) Neutraliza, virtuais e supervisões ocultas (entram no total do
  painel; se o SAC também as soma, o resíduo fica perto de zero), (d) rota da meta ≠ rota do cliente.
- **E7a**: por gerência com diferença, painel, SAC, diferença, soma das contribuições e **resíduo** (diferença −
  contribuições). Resíduo perto de 0 = explicado; resíduo grande = há outra causa (ou a tela foi copiada em outro
  horário).
- **E7b**: as 12 maiores contribuições por gerência (e o total das demais), por rota do cliente no Real e por rota
  da meta na meta do dia, com a causa: `fora do painel: EV*`, `fora do painel: SV.BL.*`, `fora do painel: INVALIDO /
  G*E / G*F / APE`, `sem cliente corrente e ativo`, `oculta: SV.G3.3`, `Neutraliza (entra no total)`, `virtual
  (entra no total)`, `clientes em rotas EV* (rota oculta, entra no total)`, `gerência do modelo ≠ gerência do painel
  (rota atribuída a outra gerência)`, `rota da meta ≠ rota do cliente` ou `outra: ...`. Sinal: − = só o SAC conta
  naquela gerência; + = só o painel. A E7 imita o painel: clientes em EV* na rota oculta da gerência comercial (só a
  venda com rota da meta; a sem rota da meta aparece como `fora do painel: EV*`, "venda sem rota da meta") e meta do
  dia pela rota da meta.
- **E7c**: rotas do painel que o modelo põe em outra gerência e rotas fora do painel com clientes de outra gerência
  (ex.: a EV1 é da G1 na base, mas o cliente é da G2 no modelo), com uma linha sobre o par G2/G3.
- **E7d**: uma linha por gerência: "explicado por: <causa> (<valor> cx)" e o resíduo.
- Só códigos de rota, supervisão e gerência: nunca nomes nem códigos de clientes.
- Em 20/10/2026 a E7 explicou tudo (resíduo ≤ 1 cx): o SAC soma pela gerência comercial do cliente
  (`DS_GERENCIA_COMERCIAL_AT_Clien`) e inclui os clientes que estão em rotas EV*; o painel não incluía (Real −407 cx
  nas 16; meta do dia −1.071 cx, que é de rotas do painel mas estava em clientes das EV*). No mesmo dia o painel passou
  a somar o Real desses clientes na rota oculta da gerência e a meta do dia pela rota da meta; a E7 imita essas regras.
- Em 27/10/2026, contra o Flash de Vendas, o SAC bateu (≤ 0,5 cx nas 16 gerências x 5 macros) somando pela gerência
  da meta (`DS_GERENCIA_COM_Chave_Meta_SAP`): a venda em rota EV* sem rota da meta não entra. O painel passou a deixá-la
  fora no mesmo dia (Refri −442, Água −1.478, Still −117, DAC −49, Cerv −27 cx na BAND).

### Descoberta do incentivo Todos a Bordo 3.0 (seção E8)

(**E13**, desde a PN-50 de 11/11/2026: o Todos a Bordo com o Real como o ICS GC, do payload que o gerar.py gravou, sem
rede; `conferir_tendencia.py --saida DIR --e13 DIR/payload.json`, ou junto da `--e11`, como o workflow "Conferir
tendência" já chama; a seção entra no relatório antes da seção 9. Uma tabela por item com cada gerência e a BAND: meta,
Real antes (só as rotas com meta > 0 e a oculta das EV*, a regra de antes no mesmo payload) e depois (todas as rotas com
o item disponível), % antes e depois, rotas com o item, rotas com meta > 0, rotas com meta 0 e Real > 0 (códigos), o Real
e o online de hoje que entram por elas. Depois de cada tabela: gerências sem o item, **atenção** se uma delas tiver rota
de meta 0 com Real (a BAND soma esse Real e a gerência mostra "Exclusivo portfólio Full"), BAND x Σ das gerências e, em
Cervejas e Cervejas 600ml Retornável, a invariante Real do Todos a Bordo = Real do ICS GC. Só totais e códigos de rota e
gerência. Aceite: por gerência, Real da branch − Real da main com o mesmo payload = o Real que entra pelas rotas de meta
0; metas iguais.)

(Desde a aba Todos a Bordo (chamada "Incentivo" até 21/10/2026), os 5 itens estão no gerador: a E8 passa a mostrar "sim" na consulta e a chave INC de cada um.
Na conferência de 20/10/2026 a meta do payload bateu com a E8c nos 5 itens: Cervejas 15.992 em 213 rotas, Heineken
6.273 em 81, Eisenbahn - 600ml 460 em 182, Heineken - 600ml 2.871 em 81, Cervejas 600ml Retornável 4.732 em 182.)

Campanha de cobertura de cervejas (itens: Cervejas, Heineken, Eisenbahn 600ml, Heineken 600ml e Cervejas 600ml
Retornável). A E8 sai sempre no relatório, para o mês de hoje, e **só relata** o que existe no Datasphere antes da aba
Todos a Bordo; nada muda no painel. Gerência = a da rota no painel; `fora` = rota fora do painel (EV*, balcão...).

- **E8a**: todos os agrupadores (da venda, `DS_AGRUPADOR_Agrupador_Prod`, e da meta, `AGRUPADOR_PRODU_Chave_Meta_SAP`)
  com HEINEKEN, EISENBAHN, CERVEJ ou 600 (sem acento e sem diferenciar caixa; o "600" traz também os refrigerantes
  600ml): linhas (rota x cliente), clientes com cobertura realizada > 0, soma da meta de cobertura (o maior valor por
  rota, como o gerador) e rotas com meta > 0, no total e por gerência.
- **E8b**: qual agrupador corresponde a cada item (venda e meta) ou "não encontrado", e os "parecidos" (outros
  agrupadores que começam igual, ex.: "Heineken - 600ml Vr"). Se Eisenbahn 600ml ou Heineken 600ml não existirem na
  venda, lista as colunas de produto do `$metadata` (AGRUPADOR, MARCA, FAMILIA, EMBALAGEM, PRODUTO, SKU; só texto, sem
  as de cliente) com os valores que têm HEINEKEN ou EISENBAHN (até 20) e se aceitam agregação no servidor.
- **E8c**: por item, a meta na BAND e por gerência, rotas do painel com e sem meta; para os itens Heineken, o
  portfólio (definição da Karen, 20/10/2026): **BARRACUDA** = filial com CD da Heineken, sem meta de Heineken. Rota com
  meta = **FULL**, sem meta = BARRACUDA; supervisão e gerência com as duas ficam com a classificação da **maioria das
  rotas** (ex.: SV.G2.1, 4 de 7 rotas com meta = FULL); empate fica sem informação ("—"). Só contam as rotas
  normais (Neutraliza e virtuais ficam fora; nas listas, marcadas (N) e (V)). Por gerência: portfólio, rotas normais
  com · sem meta, supervisões por portfólio, as rotas com meta (gerência mista) e as sem meta (até 40); depois, a tabela
  das supervisões mistas, a divisão das gerências e as supervisões com portfólio diferente do da gerência. As rotas
  T<nn> (T07, T29...) sem meta contam como BARRACUDA; uma linha diz o que mudaria sem elas (observação do dado).
- **E8d**: clientes com compra no WF Online de hoje ('Inc. e Exp.') por item e gerência, se a consulta de vendas do
  gerador já traz o agrupador e se ele já vira indicador; para o que não vira, o que faltaria.
- **E8e**: clientes distintos com cobertura realizada > 0, sem as notas fiscais canceladas (como o painel), por item e
  gerência.
- **E8f**: proposta de mapeamento: item → agrupador → chave interna sugerida (INC ...) → tem meta? → tem online? →
  observações.

### Sem compra no mês (`SEM_COMPRA_MES`, seção E9)

Chave do `payload.json` (desde 21/10/2026; Etapa 1 da visão executiva): por rota, os PVs dos clientes da base da rota
que **não compraram no mês** (nenhuma compra ou cobertura nos 17 agrupadores do painel), em ordem crescente; `null` na
rota sem venda no mês (sem dado), como o `semCompra`. É o mesmo cálculo do card "Sem compra" (base − compraram): o
tamanho da lista é sempre o `semCompra` da rota, e a lista "Sem compra hoje" (`SEM_COMPRA_HOJE`, os agendados de hoje
sem compra no mês) está sempre contida nela. Mesmas rotas e ordem do `SEM_COMPRA_HOJE` (Neutraliza, virtuais e as rotas
ocultas das EV* seguem a mesma regra; o painel as esconde como hoje). No fechamento do mês, é do mês fechado.

- Opcional e a última chave do payload antes da `MES_ANTERIOR` (opcional, Etapa 8b): payload sem ela (o publicado antes
  desta versão) continua abrindo igual. A
  validação não reprova por ela; só **avisa** se o tamanho de alguma lista for diferente do `semCompra` ou se o "Sem
  compra hoje" de alguma rota não estiver dentro dela.
- Peso: no payload real de 21/10/2026 (4.631 clientes sem compra em 231 rotas), +39 KB (6,60 → 6,63 MB); no pior caso
  (começo do mês, a base inteira sem compra, ~29 mil clientes) cerca de +0,24 MB, abaixo do limite de atenção de 8 MB.
- Desde a Etapa 6 a lista alimenta a gaveta "Sem compra" fora do "Hoje" (os dias da barra e o "Todos"; ver "Gavetas com
  barra de dias"). Sem a chave, a gaveta fica só no "Hoje".

**Seção E9** do relatório "Conferir tendência": roda **depois** do `gerar.py`, sobre o `payload.json` que ele gravou
(no workflow, o passo "E9"; local: `python scripts/conferir_tendencia.py --saida DIR --e9 DIR/payload.json`, sem rede,
acrescenta a seção ao `relatorio_tendencia.md` da pasta). Por gerência e no TOTAL BAND: rotas, rotas com lista, soma
dos tamanhos das listas × soma de `semCompra`, rotas com divergência (com os códigos), soma do "Sem compra hoje" e rotas
em que ele não está contido; quanto a chave acrescenta ao payload (KB e %) e o tempo (serializar, a seção e o
`gerar.py` completo). Só contagens e códigos de rota: nunca nomes nem códigos de clientes. Sem o payload (o `gerar.py`
reprovou) ou com um payload sem a chave, a seção diz isso.

### Mês anterior no mesmo dia útil (seção E10)

Descoberta da Etapa 8 da visão executiva (o bloco "Evolução contra o mês anterior" da aba Executiva, ainda oculto). A
pergunta: dá para comparar onde estamos com onde estávamos no **mesmo dia útil do mês anterior** (calendário de vendas)?
Quanto custa? A E10 sai sempre no relatório do "Conferir tendência" (antes da seção 9) e **só relata**. Só nomes de
colunas, contagens, totais por gerência e códigos de rota. Desde a Etapa 8b o corte, a consulta do Vol Real com corte e
a meta por rota estão em `backend/gerador/mes_anterior.py` (a E10 importa de lá) e o gerador grava a chave
`MES_ANTERIOR` (seção seguinte); a E10 grava também `e10_mes_anterior.json` ao lado do relatório, que a E11 usa.

Para rodar com o dado real: **Actions → Conferir tendência → Run workflow**, com a branch em "Use workflow from" (o
input `hoje` simula outra data, ex.: um dia de fechamento). Local (precisa do `backend/.env`):
`python scripts/conferir_tendencia.py --saida DIR`. A E10 está no `relatorio_tendencia.md` do artifact.

- **E10a. Calendário.** "Mesmo dia útil" = o nº de dias úteis já fechados no mês de referência (`DIA_ONTEM`; no
  fechamento, o total do mês fechado), limitado ao total de dias úteis do mês anterior. A data vem do calendário do
  Datasphere (o 1º dia de semana com aquele `NO_DIA_UTIL`, que considera os feriados regionais); sem as linhas do mês
  anterior, do cálculo local (só feriados nacionais), e a linha diz qual valeu. O **corte** (inclusive) vai até a véspera
  do dia útil seguinte: entram o sábado, o domingo e o feriado logo depois do dia útil N, como o Real do mês de
  referência traz as NF desses dias. Exemplo: em 21/10/2026 o 13º dia útil fechado é 20/10; em setembro o 13º é sexta
  18/09 e o corte vai até domingo 20/09. Bordas: mês anterior com menos dias úteis = ele inteiro; sem dia útil fechado =
  nada a comparar (na prática o painel já está em fechamento); fechamento = o mês fechado contra o anterior no mesmo dia
  útil (desde a decisão de 21/10/2026: contra o anterior **inteiro**). A tabela de variantes mostra o dia proporcional
  (N ÷ dias do mês × dias do anterior) e o mês anterior inteiro.
- **E10b. Consultas.** Cada consulta como o gerador faria (agregada no servidor), com as linhas devolvidas, os segundos
  e o resultado. A pergunta principal é se o filtro `DATA_MOVIMENTO <= corte` funciona em cada medida:
  - Vol Real (`FX_VOL_PADRAO_FAT`, os 5 macros e os status do Vol Real), com e sem o corte, conferido com a curva diária
    do mês anterior (BAND por dia);
  - o mesmo pela rota da meta;
  - META_NEG do mês e até o corte;
  - cobertura (`FX_COBERTURA_REALIZADO`, sem as notas fiscais canceladas, como o painel) por rota x cliente até o
    corte (todas as gerências) e no mês inteiro (amostra), e também só por rota x agrupador (se a medida já contar
    clientes no servidor, a consulta fica pequena);
  - a gerência da chave de meta por rota nos dois meses.

  Resultados possíveis: "sim (bate com a curva diária)", "sim (menor que o mês inteiro)", "**não**: igual ao mês inteiro
  (filtro ignorado?)", "**não**: veio vazio", "**a conferir**" e "**erro**". A seção diz também quanto do Real do mês de
  referência tem `DATA_MOVIMENTO` >= hoje: se houver, o Real do painel não é só "até ontem".
- **E10c. Amostra** (G1, AP e IT, `E10_AMOSTRA`; faltando dado, as próximas do painel; e a BAND). Por macro de volume:
  - mês anterior: Real até o corte, Meta (META_VOLUME; sem ela, a META_NEG), % = Real ÷ Meta, e META_NEG até o corte
    com Real ÷ META_NEG (o ritmo);
  - mês de referência: Real (o Vol Real do painel), Meta e %;
  - Δ p.p. e Δ Real.

  Nas coberturas (os 13 itens do ICS GC e dos Novos Negócios): Real até o corte, Meta, %, o Real do mês anterior inteiro
  e o mês de referência. As contas são as do card: só as rotas com o indicador; a rota oculta dos clientes em EV* entra
  com meta 0; KS TT só nos segmentos elegíveis.
- **E10d.** Refrigerantes em todas as gerências e na BAND.
- **E10e. Custo.**
  - Tempo: o que o gerador precisaria (Real até o corte, metas e META_NEG do mês anterior; cobertura até o corte), com o
    nº de consultas, as linhas, a soma e o maior tempo. O `gerar.py` leva hoje ~64 s; com as consultas novas em
    paralelo, o acréscimo fica perto da maior delas; em série, a soma.
  - Peso: a chave proposta `MES_ANTERIOR` (opcional e a última do payload, fora da validação obrigatória) traz o
    calendário do corte e, por rota, [Real até o corte, Meta] de cada item (null sem o indicador). A E10 mede o peso com
    e sem as coberturas, somado ao payload publicado do checkout, e avisa acima de 8 MB. Desde a Etapa 8b a chave existe
    (só Volume; seção seguinte).
- **E10f. Riscos e dúvidas.**
  - Rotas que mudaram de gerência (gerência da meta, `DS_GERENCIA_COM_Chave_Meta_SAP`, no mês anterior x hoje).
  - Rotas com meta no mês anterior que saíram do painel, e rotas do painel sem meta no mês anterior (o card não soma o
    Real delas).
  - Real fora do painel (EV* e outras).
  - Real pela rota do cliente x pela rota da meta, por gerência. `CD_ROTA_Clien` é a rota ATUAL do cliente: pela rota
    do cliente, o mês anterior sai com a estrutura de hoje.
  - As sete decisões da Karen (21/10/2026), que a chave `MES_ANTERIOR` segue (seção seguinte).

### Chave `MES_ANTERIOR` (mês anterior no mesmo dia útil, só Volume; seção E11)

Etapa 8b (21/10/2026): o gerador grava no fim do `payload.json` onde estávamos **no mesmo dia útil do mês anterior**, para
o bloco "Evolução contra o mês anterior" da aba Executiva (lido pelo front desde a Etapa 8c; ver "Aba Executiva").
Código em `backend/gerador/mes_anterior.py`; nomes e constantes em `mapeamento.py` (`CHAVE_MES_ANTERIOR`,
`INDICADORES_MES_ANTERIOR`, `MES_ANTERIOR_LIMITE_S`).

```json
"MES_ANTERIOR": {"MES_LABEL": "Setembro/26", "DIA_UTIL": 13, "TOTAL_DIAS_UTEIS": 21, "DATA_CORTE": "2026-09-20",
  "FECHADO": false, "IND": ["VOL REFRIGERANTES", "VOL CERVEJAS", "VOL STILL", "VOL AGUA MINERAL", "VOL DEST+ART+CND"],
  "ROTAS": {"111": [[real_ate_o_corte, meta_do_mes_anterior], null, ...]}}
```

Decisões da Karen (21/10/2026):

1. **Dia útil**: N = `DIA_ONTEM` (dias úteis fechados), limitado ao total do mês anterior (com menos dias úteis, vale ele
   inteiro). O corte (inclusive) vai até a véspera do dia útil N+1 (entram o sábado, o domingo e o feriado logo depois
   do dia útil N), pelo calendário do Datasphere; sem as linhas do mês anterior, pelo cálculo local. Ex.: em 21/10/2026
   (DIA_ONTEM 13) o corte é 20/09 (13º dia útil = sexta 18/09).
2. **Fechamento x fechamento**: com o painel em fechamento (o mês de referência é o fechado), o mês anterior a ele entra
   **inteiro**: `DATA_CORTE` = o último dia dele, `DIA_UTIL` = `TOTAL_DIAS_UTEIS` dele, `FECHADO: true`, com as metas dele.
3. **Estrutura**: Real pela rota ATUAL do cliente (`CD_ROTA_Clien`), na gerência de hoje; o Real das rotas EV* vai para a
   rota oculta "{GC}-EV" da gerência comercial, como o Real do mês de referência.
4. **Base do %**: Real até o corte ÷ meta do mês anterior **inteiro** (META_VOLUME da rota da meta; sem ela, META_NEG do
   mês), o mesmo "% real" dos medidores da Executiva. Δ p.p. = % do mês de referência − % do anterior; Δ Real = Real de
   hoje ÷ Real do anterior até o corte − 1 (contas do front, no bloco da Executiva).
5. **Só Volume**: os 5 macros (`IND`). Coberturas fora nesta rodada.
6. Ficam fora: Todos a Bordo (chaves INC), Del Valle Frut, Imperdoáveis e Venda Zero.
7. KS TT do mês anterior pelo segmento de hoje: só quando as coberturas entrarem.

Regras da chave:
- `ROTAS` tem todas as rotas do payload de hoje, na ordem dele (Neutraliza, virtuais e as ocultas "{GC}-EV" inclusive).
  Por rota, um par `[Real até o corte, Meta]` por item de `IND` (1 casa), ou `null` onde a rota não tem o indicador no
  mês anterior (sem META_VOLUME, META_NEG nem Real). Sem as metas mas com Real, `[Real, 0]` (desde 27/10/2026, como no
  card). A rota oculta "{GC}-EV" tem meta 0 nos macros com Real. Rota do mês anterior que não existe hoje fica fora (a E10 mediu 0 casos); Real de EV* de uma
  gerência sem a rota oculta hoje também (vai para o log).
- Consultas (agregadas no servidor, `DATA_MOVIMENTO` só no `$filter`): Vol Real até o corte por rota do cliente x
  agrupador x NF_STATUS (os status do Vol Real; com a gerência comercial para as EV*), META_VOLUME por rota da meta e
  META_NEG do mês inteiro por rota da meta. Rodam em threads daemon junto com as consultas do mês
  (`fontes.carregar`); se alguma falhar ou o conjunto passar de **60 s**, a chave fica fora, vai um aviso para o log e a
  rodada segue (nada disto reprova nem segura a publicação). Real negativo ou valor não finito: a chave também fica fora
  (aviso).
- **Sem dia útil fechado** (`DIA_ONTEM = 0`, fora do fechamento): sem corte e sem a chave.
- **Validação** (`validacao._mes_anterior`, nenhuma chave obrigatória nova): aviso se a chave faltar com `DIA_ONTEM > 0`
  (também no fechamento), se o Real BAND do mês anterior for 0 ou se alguma meta vier negativa; erro só para NaN/inf ou
  Real negativo na chave (o gerador já a tira nesses casos).
- Peso: a E10 estimou +19 KB (~250 rotas); tempo do `gerar.py` meta < 120 s (a E10 estimou +14 s em série; em paralelo,
  perto da maior consulta nova). O `gerar.py` grava `mes_anterior_s` e `mes_anterior_espera_s` no `GITHUB_OUTPUT`.

**Seção E11** do "Conferir tendência" (como a E9: depois do `gerar.py`, sobre o payload que ele gravou; no workflow, o
passo "E9 e E11"; local: `python scripts/conferir_tendencia.py --saida DIR --e11 DIR/payload.json [--e9-duracao S]
[--e11-tempo S] [--e11-espera S]`, sem rede, com o `e10_mes_anterior.json` que a E10 gravou na mesma pasta):
- **E11a** Real de cada macro na chave (todas as rotas) x a consulta direta com o filtro de data (todas as linhas por
  rota do cliente), com o que fica fora da chave (rotas sem o indicador, EV* fora da rota oculta, rotas fora do painel)
  e o resíduo; e a consulta direta dos 5 macros x a curva diária até o corte;
- **E11b/c** Refrigerantes por gerência: chave x E10d (Real e Meta do mês anterior) e Real de hoje do payload x E10d,
  com %, Δ p.p. e Δ Real;
- **E11d** tamanho da chave e do payload (limite de atenção 8 MB); **E11e** tempo das consultas do mês anterior, a espera
  depois das do mês e o `gerar.py` completo (meta < 120 s);
- **E11f** rotas: no payload x na chave, todas null, com algum null, as ocultas das EV*; **E11g** o caso (normal, mês
  limitado ou fechamento).
Só totais, contagens e códigos de rota e gerência: nunca nomes nem códigos de clientes.

Depois do merge: rodar **"Atualizar dados"** uma vez para o payload publicado trazer a chave.

### Neg de hoje (`negHoje`; seção E12)

> **A "tendência com online" (Etapa 9) foi CANCELADA** (decisão da Karen, 10/11/2026). A chave `negHoje` continua no
> payload, medida e validada como abaixo, mas **sem consumidor**: nenhuma tela do front a lê e nenhum número depende
> dela. Não há "tendência c/ online" em lugar nenhum do painel.

Campo novo (30/10/2026), **opcional**, no indicador de volume de cada rota (5 macros e Del Valle Frut onde existir), no
fim do bloco: a parte da Neg Restante planejada para **hoje**. É a base da futura "tendência com online" da cascata
(decisão C da Karen: Real até ontem + Online de hoje + (Neg Restante − Neg de hoje)); **nenhuma tela usa ainda** e
nenhum outro número do payload muda (Neg Restante, tendência, %, meta, meta do dia, Real, EV*, fechamento, coberturas,
`MES_ANTERIOR`, Venda Zero).

Consulta: `META_NEG` com `DATA_MOVIMENTO eq <hoje>` (só no `$filter`, literal pelo `$metadata`, `fontes.filtro_hoje`) por
rota × agrupador, junto das consultas do mês (`fontes.carregar_neg_hoje`). Mesma base da curva da Neg Restante: pela rota
da meta (`CD_ROTA_Chave_Meta_SAP`); se a curva cair na rota do cliente (`CD_ROTA_Clien`, aviso de sempre), a Neg de hoje é
consultada de novo por ela. HTTP 500 da consulta inteira: repete por gerência. Falhou ou veio sem nenhuma linha de hoje
com valor: `negHoje = null` em todas as rotas + aviso no log; nunca outra conta. Só em dia útil (`Calendario.hoje_util`)
fora do fechamento; rota sem linha de hoje = 0.

Na mesma escala da `negRestante` de cada caso (`modelo.neg_hoje`):

| Caso (`modelo.meta_e_restante`) | negRestante | negHoje |
|---|---|---|
| DIRETO | restante bruto da rota da meta | Neg de hoje bruta |
| CURVA (escalonado) | Meta × restante ÷ META_NEG do mês | Meta × Neg hoje bruta ÷ META_NEG do mês |
| SEM_CURVA (Meta sem META_NEG) | Meta × dias úteis restantes (com hoje) ÷ dias do mês | Meta ÷ dias úteis do mês |
| SEM_META_ROTA (sem META_VOLUME) | restante bruto | Neg de hoje bruta |
| SEM_META (Real sem meta) e rotas EV* | 0 | 0 |
| dia não útil, sem linha de hoje, falha, fechamento | (a de sempre; null no fechamento) | null |

Regra de consistência: 0 ≤ negHoje ≤ negRestante (tolerância de 0,1 cx, o arredondamento de 1 casa); fora disso,
`validacao.py` avisa por rota × macro, sem reprovar. Payload sem o campo (antigo) continua válido.
Agregação: `modelo.agrega_volume` soma `negHoje` das rotas que têm o campo (null se nenhuma tiver; null no
fechamento) e o espelho `NUCLEO.agrega` (`frontend/js/nucleo.js`, `volAgg.nh`) soma igual e expõe `negHoje` no indicador
agregado (teste `backend/tests/test_neg_hoje.py`, `TestEspelhoNucleo`, roda o nucleo.js no node). Peso medido no
payload real de 10/11/2026 (1.124 rotas × macro: 1.106 nos 5 macros + 18 de Del Valle Frut): +17,1 KB
(6,89 → 6,91 MB); a consulta nova levou 10-19 s em paralelo com as do mês e o `gerar.py` ficou em 71-97 s,
a mesma faixa da main nas mesmas condições (limite de atenção: 120 s).

**E12** do `conferir_tendencia.py`, em duas partes (só totais, contagens e códigos de rota e gerência):
- com rede (no relatório, depois da E10): a consulta nova pela rota da curva, com o tempo, e por gerência e BAND nos 5
  macros: Σ negHoje, Σ negRestante, %, rotas × macro por caso (DIRETO, CURVA, SEM_CURVA, SEM_META_ROTA, SEM_META, EV*,
  null) e violações; grava `e12_neg_hoje.json` ao lado do relatório;
- do payload gravado (`conferir_tendencia.py --saida DIR --e12 DIR/payload.json [--e12-tempo S] [--e9-duracao S]`, sem
  rede; roda também sozinha junto da `--e11`, então o workflow "Conferir tendência" já a traz): as mesmas somas do
  payload (com negHoje / null), violações, diferença contra o `e12_neg_hoje.json` e o tamanho com × sem o campo. O
  `gerar.py` grava o tempo da consulta em `neg_hoje_s` (log e `GITHUB_OUTPUT`; o workflow ainda não o repassa).

Depois do merge: rodar **"Atualizar dados"** (opção tudo) para o payload publicado trazer o campo.

### Pré-venda e mês anterior fechado (`PRE_VENDA` e `MES_ANT_CHEIO`; seção E14)

Caderno de Vendas, Frente 2, PR 1 de 4 (19/11/2026). O Caderno vai ganhar uma visão por **gerência** e por
**supervisão**, no Back Office, com as colunas Meta · Real · Dif · % · Tendência (volume) / Ritmo (cobertura) ·
Meta dia · **Pré-venda** · **Real do mês anterior**. As duas últimas não existiam no payload: são estas duas chaves.
O Caderno é matinal, como o Painel de Ritmo — não usa o online.

> **Desde 09/12/2026 o Caderno não mostra mais a coluna "Real do mês anterior" (R. M.A)** — decisão da Karen. A chave
> `MES_ANT_CHEIO` continua sendo gerada e validada como antes, mas nenhuma tela do front a lê; a `PRE_VENDA` segue
> alimentando a coluna **Pré-v.**

> **Nenhuma tela lê estas chaves.** O front as ignora, como já ignora `negHoje`. Depois do merge é preciso rodar
> **"Atualizar dados" (opção `tudo`)**: a etapa mexe no gerador e no payload, então o site não se atualiza sozinho.
> Nada muda para o usuário.

Código em `backend/gerador/caderno.py`; nomes e constantes em `mapeamento.py` (`CHAVE_PRE_VENDA`,
`CHAVE_MES_ANT_CHEIO`, `INDICADORES_CADERNO_VOL`, `INDICADORES_CADERNO_COB`, `AGRUPADORES_CADERNO_VOL`,
`AGRUPADORES_CADERNO_COB`, `CADERNO_LIMITE_S`, `PRE_VENDA_DIAS_ATRAS`).

```json
"PRE_VENDA": {"DATA": "2026-11-18",
  "IND_VOL": ["VOL REFRIGERANTES", "...", "VOL DEL VALLE FRUT"],
  "IND_COB": ["CCTM 2L PET", "...", "INC HEINEKEN 600ML"],
  "ROTAS": {"111": {"v": [1234.5, 0.0, null, ...], "c": [12, 0, null, ...]}}},
"MES_ANT_CHEIO": {"MES_LABEL": "Outubro/26", "TOTAL_DIAS_UTEIS": 21,
  "IND_VOL": [...], "IND_COB": [...], "ROTAS": {"111": {"v": [...], "c": [...]}}}
```

As duas são **opcionais** e são as **últimas** do payload, depois da `MES_ANTERIOR` e fora de `CHAVES_PAYLOAD`.
`IND_VOL` (os 5 macros + Del Valle Frut) e `IND_COB` (os 13 itens do ICS GC e dos Novos Negócios + as 3 chaves INC
do Todos a Bordo) são tabelas de índice como `SEGS` e `DIAS`: **só acrescentar no fim**. `ROTAS` traz todas as rotas
do payload, na ordem dele (Neutraliza, virtuais e as ocultas `"{GC}-EV"` inclusive), como a `MES_ANTERIOR`.

As duas armadilhas desta etapa:

1. **A data sai da FONTE: é o último dia com FATURAMENTO antes de hoje** (decisão da Karen de 07/12/2026, opção A —
   igual ao caderno antigo do SAC). Até 07/12/2026 era o `DATA_ONTEM`, o último dia útil **fechado**; ver
   "A data da pré-venda" logo abaixo. Nunca o relógio da máquina e nunca "hoje − 1" pelo calendário, que devolveria
   domingo numa segunda-feira e o feriado no dia seguinte a um feriado.
2. **A pré-venda de cobertura é "quem COMPROU o item naquele dia"**, e não "quem entrou na cobertura naquele dia":
   um cliente que já tinha comprado o item antes no mês conta de novo. É a conta da cobertura do mês
   (`FX_COBERTURA_REALIZADO` > 0, sem NF cancelada, KS TT só nos 4 segmentos foco), só que com
   `DATA_MOVIMENTO = <dia>` no `$filter`.

#### A data da pré-venda (`caderno.DiaPreVenda`, 07/12/2026)

`PRE_VENDA.DATA` é a **maior `DATA_MOVIMENTO` antes de hoje com Vol Real > 0 na BAND** (`FX_VOL_PADRAO_FAT` com
`NF_STATUS_Nota_Fiscal` em `M.STATUS_NF_REAL`): a **mesma data para toda a BAND**, com **sábado, domingo e feriado
valendo** se houve nota. Gerência sem nota nesse dia fica com **0**, como no caderno antigo.

**Por que mudou.** O `DATA_ONTEM` deixava de fora justamente o que a Matriz (G1/G2/G3) fatura no **sábado** para
entregar na segunda. Conferido em 07/12/2026 contra o caderno de vendas antigo da G2, gerado pelo SAC: Meta, Real,
"R. M.A" e as coberturas batiam, **a pré-venda não**. O antigo trazia no cabeçalho "Pré-Venda: 05/12/26" (um sábado);
o painel usava 04/12 (o último dia útil) e, na G2, mostrava 5.673 cx de Refrigerantes quando 22.900 cx entraram no
Real depois de 04/12. Com a regra nova a pré-venda bate rota por rota com o antigo: rota 211 Refrigerantes 320,4
(antigo 320,45), Água Mineral 1.315,6 (1.315,62) e Still 19,3 (19,33); rota 212 Refrigerantes 252,2 (252,17).

**Como a data é achada, sem pesar a rodada.** Uma consulta agregada **só por `DATA_MOVIMENTO` × `NF_STATUS`** — sem
rota, sem agrupador e sem cliente —, com a janela de `M.PRE_VENDA_DIAS_ATRAS` (**10 dias**) fechada no `$filter`:
devolve poucas dezenas de linhas (dias × status). A regra "`DATA_MOVIMENTO` só no `$filter`, nunca no groupby" fala de
rota × agrupador × dia, que são ~25 mil linhas e ~150 s por medida, e **não vale aqui**: o groupby é só o dia.
`caderno.eh_busca_do_dia` é o reconhecedor que os testes daquela regra usam para deixar esta consulta de fora.

- Na **virada do mês** a busca desce para o mês anterior (duas consultas, do mais recente para trás, uma por
  `ANOMES_REF`) e as consultas de volume e de cobertura da pré-venda usam o `ANOMES_REF` **daquela** data, nunca o do
  mês de referência do payload. Por isso a `PRE_VENDA` existe inclusive no **1º dia útil do mês**, com a data do mês
  anterior — ela **não depende mais do `DATA_ONTEM`**.
- Sem nenhuma nota na janela de 10 dias, a chave fica **fora** do payload, com aviso — nunca outra conta no lugar.
  Uma "pré-venda" de duas semanas atrás não é pré-venda.
- A busca é **uma por rodada**: o `caderno.py` e o `caderno_itens.py` recebem o mesmo objeto
  (`caderno.dia_pre_venda`, memoizado sob lock) e ela roda **dentro** da thread daemon da primeira consulta de
  pré-venda que a pedir, então nada é serializado antes das consultas do mês. Os itens da planilha seguem a mesma data,
  por construção.
- **No fechamento a regra é a mesma, de propósito**: a busca parte do mês de **hoje**, então num payload de M−1 a data
  costuma cair em **M** (é o último faturamento, como no caderno antigo). Nesse caso — e no 1º dia útil — a comparação
  "o dia não pode passar o mês" não se aplica, porque são meses diferentes: `validacao._pre_venda_no_mes_ref` a
  desliga e a seção **E14z** do conferir avisa.
- **O front não mudou**: o cabeçalho de cada folha do Caderno é `Pré-venda: ${cadDataBR(P.PRE_VENDA.DATA)}`, que só
  formata `AAAA-MM-DD` em `dd/mm/aa` — ele nunca pergunta se a data é dia útil.

Regras:

- **Volume** (os 5 macros + Del Valle Frut): `FX_VOL_PADRAO_FAT` com `NF_STATUS_Nota_Fiscal` em `M.STATUS_NF_REAL` —
  o mesmo filtro do Vol Real, senão a coluna não reconcilia com a coluna Real da mesma linha do Caderno.
  A pré-venda vai pela **rota da meta** (`CD_ROTA_Chave_Meta_SAP`), como a Neg Restante e a meta do dia: venda sem
  chave de meta fica fora (como o SAC) e venda cuja rota da meta é uma EV* entra na rota oculta `"{GC}-EV"` da
  gerência comercial do cliente.
- **Cobertura** (16 itens): conta para a **rota em que a venda foi faturada** (`CD_ROTA_Clien`), como a cobertura do
  mês — e não para a rota da meta. **Esta diferença entre volume e cobertura é de propósito.** As EV* também na rota
  oculta, pela gerência comercial.
- **`MES_ANT_CHEIO`** é o mês anterior **inteiro** (do dia 1 ao último dia), sem corte de data, no mesmo mês de
  referência do `corte_mes_anterior` (no fechamento, o mês anterior ao fechado). O volume dela vai pela **rota ATUAL
  do cliente** (`CD_ROTA_Clien`), a mesma regra da `MES_ANTERIOR`, para as duas colunas do Caderno serem comparáveis
  entre si — e não pela rota da meta da pré-venda.
- **A chave `MES_ANTERIOR` não muda em nada.** Ela vai só até o **mesmo dia útil** do mês anterior e a Evolução da
  Executiva depende dela. O mês anterior inteiro é um valor novo, a mais. (No PR 1 isso foi provado byte a byte:
  gerando dois payloads com a mesma resposta do Datasphere, fora das duas chaves novas os arquivos são idênticos.)
- **`null`** = a rota não tem o indicador no payload (`unavailable`: sem meta e sem dado). Onde o indicador existe e
  não houve venda, o valor é **0**, não `null`.
- `DATA_MOVIMENTO` entra **só no `$filter`**, nunca no groupby.
- **Consultas e falha**: quatro, em threads **daemon** junto com as do mês, com limite próprio
  (`M.CADERNO_LIMITE_S`, 90 s). HTTP 500 na consulta inteira: repete por gerência. Falha, estouro de tempo, valor
  negativo ou não finito = a chave fica **fora** do payload, com aviso no log, e a rodada segue — nunca um número
  pela metade e nunca outra conta no lugar. Os dois blocos são independentes (a pré-venda pode entrar sem o mês
  anterior inteiro e vice-versa); dentro de um bloco, volume e cobertura andam juntos.
- **Validação** (`validacao._caderno`): só **avisa** — chave ausente; volume da BAND = 0; pré-venda de volume maior
  que o Vol Real do mês (por gerência e BAND: por rota não dá, o volume da pré-venda vai pela rota da meta e o Vol
  Real do mês pela rota do cliente); cobertura do dia maior que a do mês (por rota × item, que aí se comparam).
  **Erro** só para `NaN`/`inf` ou valor negativo.
- Peso medido no payload real de 19/11/2026 (246 rotas): `PRE_VENDA` +22,7 KB e `MES_ANT_CHEIO` +27,2 KB
  (6,64 → 6,69 MB). O `gerar.py` foi de 73 s (main) para 98 s nas mesmas condições (limite de atenção: 120 s) e grava
  `caderno_s` e `caderno_espera_s` no log e no `GITHUB_OUTPUT`.

**Como conferir** (seção **E14** do "Conferir tendência", com rede, depois da E10 — o workflow já a traz; local:
`python scripts/conferir_tendencia.py --saida DIR`, com `DIR` **fora** do repositório):

- **E14z** a **data** da pré-venda e como foi achada: hoje, a data com o dia da semana, quantos dias corridos a busca
  voltou, o `ANOMES_REF` dela, o mês de referência do payload e se é o mesmo, o `DATA_ONTEM` (a regra de até
  07/12/2026) e se a data mudou em relação a ele, quantas consultas a busca levou, o tempo e a janela. Quando a data
  **não** está no mês de referência (1º dia útil, fechamento), um bloco de atenção diz isso e as comparações "o dia não
  pode passar o mês" da E14a e da E14b ficam marcadas como não aplicáveis.
- **E14a** pré-venda de volume por gerência e BAND, em cada macro, ao lado do Vol Real do mês, com a razão. Sanidade
  (só quando a data está no mês de referência): no dia útil *N*, um dia sozinho deve ficar perto de 1/*N* do acumulado
  e nunca mais que o mês. **Zero numa gerência não é defeito**: a data é a do último faturamento da BAND, e gerência
  que não faturou nesse dia fica com 0, como no caderno antigo (num sábado, só a Matriz e algumas outras aparecem).
  Zero na BAND inteira, sim, é para investigar.
- **E14b** pré-venda de cobertura por item (BAND) e por gerência, ao lado da cobertura do mês, e as rotas × item em
  que o dia passou o mês (impossível).
- **E14c** mês anterior **inteiro** × o truncado da `MES_ANTERIOR` (volume por gerência, cobertura por item) e as
  violações por rota × item: **o inteiro tem de ser ≥ o truncado em toda rota × item**. O truncado sai das consultas
  da E10 (a mesma resposta, sem custo extra), então a comparação de cobertura fica nos 13 itens do ICS GC e dos
  Novos Negócios.
- **E14d** tempo de cada consulta nova e o peso de cada chave no payload (com × sem ela).
- **E14e** quantas rotas ficaram com `null` em cada chave e por quê.

Só contagens, totais e códigos de rota e gerência: nunca nomes nem códigos de clientes.

### Fechamentos dos meses anteriores (`fechamentos.json`; seção E18)

Etapa A (08/12/2026; `backend/gerador/fechamentos.py`): o fechamento dos **3 meses anteriores** ao de hoje (M-1, M-2,
M-3), **só volume** (os 5 macros), num **arquivo à parte**, `frontend/data/fechamentos.json`, gravado pelo
`gerar.py` ao lado do `payload.json`. Quem lê, desde a Etapa B (abaixo): a página **"Fechamentos"** do Back Office
para staff. **O `payload.json` e o `online.json` não mudam em nada** (provado byte a byte nos testes, com o Datasphere simulado).

**Por que um arquivo novo e outra regra.** A `MES_ANTERIOR` (mês anterior até o mesmo dia útil) e a `MES_ANT_CHEIO`
(mês anterior inteiro) somam o Real pela rota **ATUAL do cliente** (`CD_ROTA_Clien`) e pela gerência do painel de
hoje, só nas rotas do payload de hoje. É o certo para comparar com o mês corrente, mas não é o que o Flash de Vendas
mostra: o Flash soma pela **gerência da META** (`DS_GERENCIA_COM_Chave_Meta_SAP`) e pela **rota da META**
(`CD_ROTA_Chave_Meta_SAP`) daquele mês (R-FNT-14). Em 08/12/2026 a `MES_ANT_CHEIO` de Novembro/26 ficava até 14 cx
longe do Flash em Refrigerantes (G2 −14,4, AP −9,1, PA +6,1, SL +2,8, UR +2,1): cliente que mudou de rota em dezembro
leva o Real de novembro para a rota nova.

**Regra do Real (a do Flash)**: `FX_VOL_PADRAO_FAT` com `NF_STATUS_Nota_Fiscal` em `M.STATUS_NF_REAL` (R-VOL-09), por
gerência da meta x rota da meta x agrupador; venda sem chave de meta fora (`fontes.sem_rota_da_meta`, R-ESC-11);
rota da meta EV* na rota oculta `<GC>-EV` da gerência da meta; gerência da meta fora das 16 = fora (vai para o log e
para a E18). Entram **todas as rotas da meta do mês, inclusive as extintas**.
**Meta** = `META_VOLUME` da rota da meta do mês (maior valor por rota); sem ela, Σ `META_NEG`; sem nenhuma e com
Real, 0 (R-VOL-13); a oculta das EV* com meta 0; sem nada = `null`.
**Supervisão e gerência da rota** = as da chave de meta DAQUELE mês (`DS_SUPERVISAO_Chave_Meta_SAP`,
`DS_GERENCIA_COM_Chave_Meta_SAP`); rota com venda em mais de uma gerência da meta fica na da maior parte do Real (a
E18 lista essas rotas; o `GC` soma cada linha pela gerência dela, então continua igual ao Flash).

Forma:

    {"GERADO_EM": "AAAA-MM-DDTHH:MM",
     "MESES": [{"ANOMES": "202611", "MES_LABEL": "Novembro/26", "TOTAL_DIAS_UTEIS": 19,
                "CONSULTADO_EM": "AAAA-MM-DDTHH:MM", "IND": [os 5 macros],
                "GC": {"AN": [[meta, real] | null x 5], ..., "BAND": [...]},
                "ROTAS": {rota: [[meta, real] | null x 5]},
                "SV_DA_ROTA": {rota: sv}, "GC_DA_ROTA": {rota: gc}}, M-2, M-3]}

`IND` é tabela de índice (só acrescentar no fim). As coberturas entram depois, em PR próprio, com chaves próprias no
mesmo mês (`IND_COB`, `GC_COB`, `ROTAS_COB`), sem mexer nas de volume.

**Frequência e falha**: M-1 é consultado a cada rodada (o Flash muda com acertos e retornos até o fechamento oficial,
dias 09-12); M-2 e M-3 uma vez por dia (o mês publicado com `CONSULTADO_EM` de hoje é reaproveitado como está). Três
consultas por mês (Real, `META_VOLUME`, `META_NEG`) em threads DAEMON, em paralelo com as do mês, com limite próprio
`M.FECHAMENTOS_LIMITE_S` (90 s). Falha, estouro, valor negativo ou não finito = o mês fica com o conteúdo publicado
(ou fora, se não houver) + aviso; nunca derruba a rodada e nunca mexe no payload. Rodada `--so-online` e `--rota`
não consultam nada. `gerar.py` grava `fechamentos_s` e `fechamentos_espera_s` no log e no `GITHUB_OUTPUT`.

**Fechamento do mês (R-MES-08)**: o M-1 é o mês que está fechando; o `gerar.py` compara o Real de cada gerência x
macro do arquivo com o do payload e põe no log as diferenças acima de 0,5 cx (esperadas: o payload soma pela rota do
cliente e pela gerência do painel, o arquivo pela da meta).

**Validação** (`validacao.validar_fechamentos`): só AVISA (mês ausente, Real da BAND 0, Real de M-1 da BAND caiu mais
de 1% contra o publicado do mesmo mês); erro só com NaN/inf, e aí só o arquivo deixa de ser gravado.

**Conferência (E18 do `conferir_tendencia.py`)**: com rede, antes da seção 9, por mês: Meta e Real por gerência e
BAND nos 5 macros, linhas e tempo de cada consulta, o que fica fora (sem rota da meta, gerência fora do painel), as
rotas EV*, rotas com venda em mais de uma gerência da meta, gerência da meta x gerência do painel de hoje, rotas
extintas e, no M-1, Refrigerantes pela rota do cliente (a regra da `MES_ANT_CHEIO`) x pela rota da meta. **Aceite
contra o Flash**: `backend/conferencia/sac/flash_mes_AAAAMM_AAAA-MM-DD.csv` (`;`, `GC;Categoria;Real`, 1ª linha `#` =
fonte e horário; categoria = Refrigerantes, Cervejas, Still, Água Mineral ou Dest+Art+Cnd, pelo rótulo ou pelo agrupador; `BAND`
aceito), tolerância 0,5 cx por gerência x categoria; sem o arquivo: "sem Flash para este mês nesta data". Grava
`e18_fechamentos.json` ao lado do relatório. Sem rede, sobre o arquivo gravado: `--e18 DIR/fechamentos.json` (e junto
da `--e11`, então o workflow "Conferir tendência" já a traz): forma, Σ rotas = GC, o arquivo x a consulta direta, o
aceite contra o Flash, tamanho e tempo do log. Só totais, contagens e códigos de rota.

**Aceite de Outubro/26 com dado real** (08/12/2026, mês já fechado; `flash_mes_202610_2026-12-08.csv`, tela das 15:52):
a regra bate em **14 das 16 gerências** dentro de 0,5 cx em Refrigerantes (maior resíduo 0,4 cx); BAND 7.097.628,7
contra 7.107.580 da tela (a tela tem 9 cx a mais que a soma das 16 dela). A exclusão da venda **sem rota da meta** está
confirmada: os 188.423,6 cx que ficam fora são 99,7% `Venda Franquia Sem Icms St`, todos com
`DS_GERENCIA_COM_Chave_Meta_SAP` `'--'` e gerência comercial `Gc. Me` (fora do painel); somados, a BAND iria a
7.286.052,3 e as 16 quebrariam. Ficam em aberto **G1 (+564,7 cx)** e **G2 (+9.397,4 cx)**, onde a tela mostra mais que a
fonte: medidos e descartados `NF_STATUS` (só 'Acertado' nas duas; 'Em Aberto' aparece só na AT, 40.385,6 cx, e a AT
bate, o que confirma `M.STATUS_NF_REAL`), `DS_COD_OPER_Nota_Fiscal` (100% `Venda`), o filtro de pedidos online (não tira
nenhuma caixa de Refri em 202610), `ANOMES` x `DATA_MOVIMENTO` (idênticos), devolução/valor negativo (nenhuma linha
negativa) e NF cancelada (225.386,1 cx no mês, todas sem rota da meta e em todas as gerências; em Novembro/26 a G2 tem
21.705,6 cx cancelados e bate). Decisão da Karen pendente: a regra não muda sem ela.

#### A tela dos fechamentos no Back Office (Etapa B, KO, 08/12/2026)

Só front (`frontend/js/fechamentos.js`, global `FECH`; o menu e o Excel no `backoffice_staff.js`). Item **"Fechamentos"**
no menu lateral do Back Office para staff, numa seção própria logo depois de Volume. **Nenhum número novo**: Meta e Real
são os do arquivo; Dif = Real − Meta e % = Real ÷ Meta saem dos valores crus e só são arredondados na tela (volume e %
com uma casa, R-QLD-15).

- **Carga**: `fetch` do `data/fechamentos.json` com `cache: 'no-store'`, na 1ª vez que a página abre (e de novo depois
  de `CONFIG.PAYLOAD_POLL_MS`; cada entrada no Back Office lê de novo). Sem o arquivo, com erro ou com outra forma:
  **"Fechamentos indisponíveis"**, e o resto do Back Office segue igual; o "Exportar tudo" leva uma aba com o aviso.
- **Selo do Flash**: `CONFIG.FLASH_FECHAMENTO_OFICIAL = {"AAAAMM": "AAAA-MM-DD"}` — **a Karen preenche a data quando o
  Flash fechar**. Mês com data = **"Fechado oficialmente em dd/mm"** (verde) e a linha "O painel continua recebendo os
  ajustes de NF depois do fechamento…"; sem data (ou data fora do formato) = **"Prévia · atualiza até o fechamento
  oficial do Flash (entre os dias 09 e 12)"** (âmbar) e a linha "O painel atualiza a cada rodada e o Flash uma vez por
  dia (06:40)…". Sempre com o "consultado em dd/mm hh:mm" do mês (`CONSULTADO_EM`). O texto muda, não só a cor. **O
  mês nunca é congelado** (decisão da Karen, 08/12/2026): o número é sempre o da fonte de hoje.
- **Abas** M-1 · M-2 · M-3 (rótulo = `MES_LABEL`; ← → Home End no teclado). Em cada aba, **uma tabela por categoria**
  (os 5 macros, na ordem e com os rótulos do painel) com **Meta · Real · Dif · %**.
- **Linhas pelo filtro do Back Office**: **gerência** → o total da gerência (o `GC` do arquivo, nunca uma soma feita no
  front) e as **supervisões do MÊS** (`SV_DA_ROTA`, a da chave de meta daquele mês — não a de hoje), cada uma só com as
  rotas normais dela; **"Neutraliza"** (as rotas de `NEUTRALIZA_ROTAS`) por último; rotas **virtuais** e as ocultas das
  **EV\*** (`<GC>-EV`) sem linha própria, dentro do total, com a nota "Inclui rotas virtuais (…): Meta X · Real Y" /
  "Inclui clientes de rotas eventuais (EV\*): Real X". **Supervisão** → as rotas dela naquele mês (a rota extinta
  também), total = a soma delas; "Neutraliza" = as Neutraliza da gerência. **Rota** → só ela. Premissa: Neutraliza,
  virtuais e EV\* pelas listas do payload de HOJE (as EV\* também pelo sufixo `-EV`, porque a oculta de uma gerência
  pode não existir hoje, como a AP-EV de Novembro/26). Uma supervisão que existiu só no mês aparece na gerência; o filtro
  de supervisão lista só as de hoje.
- **Total da gerência x soma das linhas**: o total é o `GC` do arquivo; ele difere de Σ linhas + notas só pelo
  **arredondamento** do arquivo (cada rota é gravada com uma casa e o `GC` é somado antes de arredondar): no arquivo de
  09/12/2026, no máximo **0,4 cx** por gerência x categoria x mês.
- **Evolução dos 3 meses**: um quadro por categoria com o % de M-3, M-2 e M-1 lado a lado, sempre com o número.
- **Uma gerência por vez** (R-ESC-10): um grupo do menu vale como a 1ª gerência dele, como nas outras páginas.
- **Excel** (o botão da página e o "Exportar tudo"): **uma aba por mês** ("Fechamento Novembro-26"…) com **Mês ·
  Gerência · Supervisão · Rota · Categoria · Meta · Real · Dif · %** (números como número, arredondados como a tela; "—" =
  vazio; a linha da Neutraliza leva as rotas na coluna Rota) e, na aba **Metadados**, o selo, a data do fechamento oficial
  (ou "em aberto"), o "consultado em", a regra do total e as notas. Nome com a data do payload (R-BO-04):
  `BackOffice_Fechamentos_<GC>_AAAAMMDD.xlsx`.
- **Testes**: Parte BF do `front.test.js` (sintético `fechamentos_invariantes.js`, gravado ao lado de cada payload de
  teste) e o bloco "Fechamentos dos meses anteriores com dado real" do `conferencia_real.test.js`
  (`FECHAMENTOS_REAL=/tmp/real/fechamentos.json`).

### Itens da planilha de segmentação (`CADERNO_ITENS`; seção E15)

Caderno de Vendas, Frente 2 (27/11/2026; R-BO-08, R-BO-11, R-BO-12; PN-77). A planilha de segmentação pede itens
que o painel não tem. Esta chave traz esses itens **por rota**, com as mesmas regras de conta dos itens de hoje.

> **Nenhuma tela lê esta chave.** O front a ignora, como já ignora `negHoje`, a `PRE_VENDA` e a `MES_ANT_CHEIO`; a
> tela do Caderno vai lê-la num PR seguinte. Depois do merge é preciso rodar **"Atualizar dados" (opção `tudo`)**:
> a etapa mexe no gerador e no payload, então o site não se atualiza sozinho. Nada muda para o usuário.

Código em `backend/gerador/caderno_itens.py`; nomes e constantes em `mapeamento.py` (`CHAVE_CADERNO_ITENS`,
**`ITENS_CADERNO`** (a tabela única), `ITENS_CADERNO_VOL`, `ITENS_CADERNO_COB`, `ITEM_CADERNO_B2B`,
`MACRO_DO_ITEM_CADERNO`, `EQUIVALENCIAS_CADERNO_ITENS`, `AGRUPADORES_CADERNO_ITENS`, `CADERNO_ITENS_LIMITE_S`).
**Dados por cliente (o caderno do vendedor) ficam para um PR próprio.**

#### Quando a consulta trava: fila com prioridade e a chave publicada do mesmo dia (16/12/2026)

As consultas dos itens disputam 3 vagas, nesta ordem: primeiro as do mês (o núcleo), depois o Real dos itens de regra própria, a pré-venda e, por último, o mês anterior inteiro. Se uma consulta do núcleo não terminar em 85 s, a chave desta rodada fica fora e o aviso diz qual consulta atrasou. Nesse caso, o `gerar.py` mantém a `CADERNO_ITENS` do payload publicado **no mesmo dia** (mesmo calendário e mesmas tabelas de índice), junto com o fim da `PRE_VENDA`/`MES_ANT_CHEIO` e a `COBERTOS_CADERNO`, com o aviso "mantida a do payload publicado hoje" no log. Os números dos itens são então os da última rodada boa. Se o publicado for de outro dia, nada é mantido. Medido com dado real em 16/12/2026: uma consulta do núcleo que costuma levar de 7 a 18 s ficou cerca de 60 s presa no SAP.

#### A lista de itens é FECHADA (30/11/2026)

A grafia do item na planilha é de uso interno (e tem erros, como "EISENBANH ESTILOS"): vale o **nome exato do
agrupador no Datasphere** (R-BO-12 e).

Até 27/11/2026 a lista era **descoberta**: o item só entrava quando **um único** agrupador da fonte continha o nome
dele **e** o casamento era exato. Essa regra deixava de fora itens cujo nome exato **existe** na fonte, só com
variantes ao lado (Powerade, Kapo, Monster, Sucos, Sprite...). Em 30/11/2026 a Karen mandou do SAC o nome exato de
cada agrupador e **a regra de descoberta saiu**: a lista passou a ser **FECHADA**, declarada numa tabela única,
`M.ITENS_CADERNO` (item, medida, agrupador exato, macro que o contém).

Agora o casamento é **igualdade exata** depois de `normalizar` (sem acento, caixa ou espaço) — **nunca "contém"**.
Agrupador da lista que **não exista na fonte** deixa aquele item `null` em todas as rotas, com aviso no log, e
aparece em destaque na seção E15: **nunca outro agrupador no lugar**. A E15 não escolhe mais nada; ela **confere** a
tabela contra a fonte, e os outros agrupadores que contêm o nome do item entram só como **contexto**.

| # | Item | Medida | Agrupador na fonte | Macro que o contém |
|---|---|---|---|---|
| 1 | SABORES TT | volume (Cx Un.) | `Sabores Tt` | Refrigerantes |
| 2 | REFRI ZERO | volume (Cx Un.) | `Refri Zero` | Refrigerantes |
| 3 | APERITIVO | volume (Cx Un.) | `Aperitivo` | Dest+Art+Cnd |
| 4 | REFRI SS | volume (Cx Un.) | `Refrigerantes Individual` | Refrigerantes |
| 5 | REFRI SABORES ZERO | volume (Cx Un.) | `Refri Sabores Zero` | Refrigerantes |
| 6 | REFRI RETORNAVEIS | volume (Cx Un.) | `Refrigerantes Retornavel` | Refrigerantes |
| 7 | SPRITE | volume (Cx Un.) | `Sprite` | Refrigerantes |
| 8 | SUCOS | volume (Cx Un.) | `Sucos` | Still |
| 9 | POWERADE | volume (Cx Un.) | `Powerade` | Still |
| 10 | KAPO | volume (Cx Un.) | `Kapo` | Still |
| 11 | ARTD KO | volume (Cx Un.) | `Artd Ko` | Dest+Art+Cnd |
| 12 | MONSTER | volume (Cx Un.) | `Monster` | Still |
| 13 | SOL | volume (Cx Un.) | `Sol Premiun` (a grafia é da fonte) | Cervejas |
| 14 | EISENBAHN | volume (Cx Un.) | `Eisenbahn` (volume total da marca) | Cervejas |
| 15 | EISENBAHN ESTILOS | volume (Cx Un.) | `Eisenbahn Est` | Cervejas |
| 16 | DEL VALLE FRUT | volume (Cx Un.) | `Del Valle Frut` | Still |
| 1 | SPRITE INDIVIDUAL | cobertura | `Sprite Individual` | — |
| 2 | FINI | cobertura | `Fini` | — |
| 3 | B2B | cobertura | não é agrupador: `ORIGEM_Pedido` eq `'B2B'` | — |
| 4 | ARTD 3 SKUS | cobertura | `Artd 5 Skus` (a planilha diz 3 SKUs) | — |
| 5 | SKYY | cobertura | `Skyy` (pilar do Campari Club) | — |
| 1 | B2B | faturamento (R$) | não é agrupador: `ORIGEM_Pedido` eq `'B2B'` | — |

Os números são as posições em `IND_VOL`, `IND_COB` e `IND_FAT`. As **6 entradas de 27/11/2026 ficam onde estavam** —
é por isso que o **B2B continua no índice 2** de `IND_COB` e os dois itens novos de cobertura vêm **atrás** dele.

**Nomes da planilha que são o mesmo item já listado** (`M.EQUIVALENCIAS_CADERNO_ITENS`; não criam entrada nova):

| Nome na planilha | É o item / a chave |
|---|---|
| REFRI SABORES | **SABORES TT** (`Sabores Tt`) — decisão da Karen, 30/11/2026 |
| CERVEJA TOTAL | `Cervejas`, que já é o macro VOL CERVEJAS e o item CERVEJAS do ICS (R-BO-12 b) |
| EISENBAHN 600ML | a chave INC EISENBAHN 600ML do Todos a Bordo (`Eisenbahn - 600ml`) |

Com isso **nenhum item da planilha fica sem agrupador**. A Venda Zero continua fora (R-ESC-08).

#### Dois cuidados da lista fechada

**1. Agrupador repetido entre o item e o painel, de propósito.** POWERADE, KAPO, ARTD KO, REFRI SABORES ZERO e
EISENBAHN são itens de **cobertura** do painel (ICS GC / Novos Negócios / Todos a Bordo) com o mesmo agrupador;
aqui eles entram como **volume** (`FX_VOL_PADRAO_FAT` / `META_VOLUME`), na `IND_VOL`, e a cobertura deles no painel
**não é tocada**. O índice dos itens é separado do do painel (`item_caderno_volume` × `indicador_cobertura`), então
nenhum nó de indicador novo aparece no payload. O que **não pode** é nome repetido **dentro de uma mesma** tabela de
índice — e não há. Na `PRE_VENDA`/`MES_ANT_CHEIO`, porém, o mesmo nome passa a existir em `IND_VOL` **e** em
`IND_COB`: quem buscar por nome tem de usar a tabela da medida certa, e os itens estão sempre no **fim** (a
validação usa a **última** ocorrência do nome).

**2. DEL VALLE FRUT vale nas 16 gerências.** Decisão da Karen: o SAC tem meta nas 16. No **painel** o extra
`VOL DEL VALLE FRUT` continua só na G2 (`M.VOLUME_EXTRA`; a Karen ajusta o painel em PR próprio). Na G2 o item e o
extra dão o **mesmo número rota a rota**, porque a conta é a mesma — conferido em 30/11/2026 com dado real: **18 de
18 rotas iguais** em meta, Real, Neg Restante, meta do dia e tendência (o item sai em 223 rotas das 16 gerências).
O agrupador "Dv Frut" tem os mesmos números mas **não** é o oficial: não usar. A seção E15c mostrou ainda que os 8
produtos de `Del Valle Frut` são subconjunto dos 82 de `Still`, então o **macro do item é Still** — e não o extra,
que nem existe fora da G2.

**Já existem no painel e não entram como item novo da planilha**: os 5 macros de volume, CERVEJA TOTAL
(= `Cervejas`: na cobertura é o CERVEJAS do ICS GC / Todos a Bordo e no volume é o macro VOL CERVEJAS, R-BO-12 b),
EISENBAHN 600ML (= o `Eisenbahn - 600ml` do Todos a Bordo, R-BO-12 c) e os itens de cobertura do ICS GC, dos Novos
Negócios e do Todos a Bordo. A Venda Zero fica fora (R-BO-12 f). **Del Valle Frut é a exceção**: ele existe no
painel como o extra `VOL DEL VALLE FRUT` (só na G2) **e** entra na lista como item de volume (nas 16 gerências),
pelo motivo da nota 2 acima.

**Cada item de volume é um RECORTE contido em UM macro** — conferido produto a produto na E15c (o conjunto de
`CD_PRODUTO_Produto` do item é subconjunto do do macro). **Nunca somar um item a um macro nem a outro item**
(R-VOL-01, R-VOL-02): a chave é informação à parte, e a validação avisa se o Real de um item passar o do macro.

#### Forma da chave

```json
"CADERNO_ITENS": {
  "IND_VOL": ["SABORES TT", "REFRI ZERO", "APERITIVO", "REFRI SS", "...", "DEL VALLE FRUT"],
  "IND_COB": ["SPRITE INDIVIDUAL", "FINI", "B2B", "ARTD 3 SKUS", "SKYY"],
  "IND_FAT": ["B2B"],
  "AGRUPADOR": {"SABORES TT": "Sabores Tt", "...": "..."},
  "ROTAS": {"111": {"v": [[meta, real, negRestante, metaDia, tendencia], ...],
                    "c": [[meta, real], ...],
                    "f": [[meta, real]]}}}
```

É **opcional** e a **última** do payload, depois da `MES_ANT_CHEIO` e fora de `CHAVES_PAYLOAD`. `IND_VOL`,
`IND_COB` e `IND_FAT` são tabelas de índice como `SEGS` e `DIAS`: **só acrescentar no fim**. `AGRUPADOR` diz de
qual agrupador da fonte cada item saiu (o B2B não tem). `ROTAS` traz **todas** as rotas do payload, na ordem dele
(Neutraliza, virtuais e as ocultas `"{GC}-EV"` inclusive), como a `MES_ANTERIOR`.

`null` = a rota **não tem** o item (sem meta e sem dado); onde o item existe e não houve venda, o valor é **0**.

#### De onde vem cada número (nenhuma fórmula nova)

- **Volume** — as regras dos macros: Real = `FX_VOL_PADRAO_FAT` com `NF_STATUS` em `M.STATUS_NF_REAL` pela **rota
  do CLIENTE** (`CD_ROTA_Clien`; decisão da Karen de 27/11/2026, para o item ficar comparável ao macro rota por
  rota), com as EV* na rota oculta `"{GC}-EV"` da gerência comercial e só as vendas com rota da meta (R-ESC-11);
  Meta = `META_VOLUME` da rota da meta e, sem ela, a soma de `META_NEG`; sem nenhuma das duas e com Real, **meta 0
  e tendência = Real** (R-VOL-13); Neg Restante e caso por `modelo.meta_e_restante`
  (DIRETO/CURVA/SEM_CURVA/SEM_META_ROTA), com a curva pela rota da meta; tendência = `modelo.tendencia`; meta do
  dia = `META_RECUPERAVEL_ROTA` pela rota da meta com `DATA_MOVIMENTO` = hoje. No **fechamento**, sem Neg
  Restante, meta do dia e tendência (R-MES-08).
- **Cobertura** — as regras do ICS GC: clientes distintos com `FX_COBERTURA_REALIZADO` > 0 na rota da venda, sem NF
  cancelada (R-FNT-13), EV* na rota oculta; Meta = `META_COBERTURA` pelo **maior valor por rota** (R-COB-12); rota
  **sem linha** de meta = indisponível (`null`), linha com meta **0** = meta 0 com o Real (R-INC-04).
- **Faturamento** — `FX_VL_FATURAMENTO_REALIZADO` e meta `META_B2B_FAT`, com a mesma regra da cobertura. Pode vir
  **negativo** (devolução): a validação só avisa.
- **B2B não é agrupador de produto.** O pedido feito pelo B2B vem em `ORIGEM_Pedido` eq `'B2B'` (os valores da
  coluna em 27/11/2026: B2B, Coke ToGo, Infocom, Cokenet, EDI, Pedido Basis) e as metas vêm **por ROTA**, em
  `META_B2B` (clientes) e `META_B2B_FAT` (R$) — um único valor por rota nas 243 rotas conferidas. As duas
  consultas do B2B **não levam agrupador no groupby**: com agrupador a mesma venda se repete nos ~750 agrupadores
  sobrepostos e o faturamento sairia somado muitas vezes. Sem a coluna `ORIGEM_Pedido` no `$metadata`, os dois
  itens de B2B ficam `null` em todas as rotas, com aviso no log — nunca outra conta no lugar.
- **A meta do dia é assinada de propósito**: `metaDia` <= 0 é "Meta batida!" no front (R-UI-11) e, no payload real
  de 27/11/2026, é negativa em 239 blocos dos macros. Só Meta, Real, Neg Restante e tendência têm de ser >= 0
  (`caderno_itens.NEGATIVO_OK`).
- **Uma exceção, declarada numa tabela**: o Real e o online do item **ARTD 3 SKUS** não saem do agrupador de
  produto da planilha, e sim do agrupador da chave de meta com um limiar de SKUs distintos — ver logo abaixo. A
  **meta dele não muda**.

#### ARTD 3 SKUS: o Real e o online pelo agrupador da META (15/12/2026)

A única regra do gerador que conta o Real de um item de cobertura por **outra dimensão** que não o agrupador de
produto da planilha. Ela mora numa **tabela única**, `M.REAL_ITEM_CADERNO` — nada de `if` com o nome do item
espalhado pelo código.

Decisão da Karen de 15/12/2026, copiada do cálculo do SAC **"Real C Artd Ko 4 Skus"**. No item **ARTD 3 SKUS**
(programa Novos Negócios, só nas unidades segmentadas):

- a **Meta continua** a `META_COBERTURA` do agrupador de produto da planilha, **'Artd 5 Skus'** — não muda nada;
- o **Real** e o **online de hoje** contam o cliente que comprou **4 ou mais `CD_PRODUTO_Produto` distintos** cujo
  **agrupador da CHAVE DE META** (`AGRUPADOR_PRODU_Chave_Meta_SAP`) é **'Artd Ko'**.

```python
REAL_ITEM_CADERNO = {"ARTD 3 SKUS": RealItemCaderno(ColMeta.META_AGRUPADOR, "Artd Ko", 3)}
```

`coluna` = a dimensão que vai para o `$filter`, `agrupador` = o valor exato nela e `skus` = o número mínimo de
SKUs distintos para o cliente contar (`skus` = 1 seria "qualquer compra").

**Limiar = 3 SKUs** (correção de 16/12/2026, pedida pelo Fernandes: "a regra é de 3 SKUs diferentes do ARTD, o
cliente já conta como coberto", como diz o nome do item). Até então era 4, copiado da medida do SAC "Real C Artd Ko
4 Skus"; a medição abaixo é a que sustentava o 4 e fica no registro: nas 19 rotas do export de 15/12/2026, >= 3 SKUs
dá 91 clientes contra 13 com >= 4.

**Por que o limiar.** Medido em 15/12/2026 **antes de escrever o código**: com "comprou o agrupador da meta" (sem
limiar) o Real da BAND dá 1.779 clientes e o SAC mostra 13 nas 19 rotas do export do dia; com **>= 4 SKUs** o
número bate **célula a célula nas 19 rotas**. O nome da medida do SAC já dizia: "4 Skus". Os
`CD_PRODUTO_Produto` dos três lados (agrupador da meta 'Artd Ko', agrupador de produto 'Artd 5 Skus' e agrupador
de produto 'Artd Ko') são **os mesmos 12**, então o que separa as duas contas é só o limiar.

**Onde vale** — em todo lugar que conta o Real ou o online de cobertura do item, com a MESMA medida e os mesmos
filtros de hoje (sem NF cancelada, pela rota da venda, EV* na rota oculta `<GC>-EV`): `CADERNO_ITENS`,
`itensCaderno.clientes` do `online.json`, o bit do `cobertos` da `CADERNO_CLIENTES` e `PRE_VENDA`/`MES_ANT_CHEIO`
(o item está no `IND_COB` das duas). **A meta é a de 'Artd 5 Skus' em todos.**

**Consultas próprias** (`backend/gerador/real_itens.py`): contar SKU distinto exige `CD_PRODUTO_Produto` no
groupby, e ele multiplica as linhas — então o item sai numa consulta só dele, no molde das consultas dos itens
(threads daemon, no máximo `SIMULTANEAS` em voo), e **nenhum `$select`/`$filter` existente muda**. O agrupador
'Artd 5 Skus' saiu das consultas de **venda** dos itens (`M.AGRUPADORES_VENDA_CADERNO_ITENS_COB`) e **continua
inteiro nas de meta**.

**Falha** = o item fica `null` (`CADERNO_ITENS`, `PRE_VENDA`, `MES_ANT_CHEIO`) ou a chave inteira fica fora
(`itensCaderno` e `CADERNO_CLIENTES`, onde não existe `null` por item), sempre com aviso no log — **nunca a conta
antiga no lugar**. `validacao._caderno_itens` ganhou um aviso: Real do item acima do número de clientes com compra
no mês na BAND.

**O que NÃO muda**: o card ARTD KO do ICS GC e de Novos Negócios, o macro de volume Dest+Art+Cnd, o item de
**volume** ARTD KO, as metas e todos os outros itens e chaves. No antes × depois do mesmo cache (15/12/2026,
`--gravar-cache` nos dois lados e `--replay` da união), **46 das 50 chaves do payload saíram byte a byte iguais**;
as 4 que mudaram são as que carregam o item, e em cada uma só a posição do ARTD 3 SKUS (meta igual em **todas** as
rotas, nenhuma virou `null`, nenhum outro item tocado): `CADERNO_ITENS` 1.779 → 21 nas 100 rotas com o item,
`PRE_VENDA` 162 → 2, `MES_ANT_CHEIO` 2.993 → 89 e, na `CADERNO_CLIENTES`, 593 clientes com **só o bit do item**
trocado (605 → 12 clientes com o item já coberto). No `online.json`, só `itensCaderno.clientes` do item.

#### `PRE_VENDA` e `MES_ANT_CHEIO` ganham os itens no fim

Os 5 itens **com agrupador** entram no **fim** de `IND_VOL` (+3) e de `IND_COB` (+2) das duas chaves, com as mesmas
regras de hoje (pré-venda pela `DATA_ONTEM`, nunca pelo relógio; volume pela rota da **meta**, cobertura pela rota
da venda; mês anterior inteiro). **As posições que já existiam não mudam** — provado byte a byte no antes × depois.
O **B2B não entra** nelas (decisão da Karen de 27/11/2026: as duas chaves são indexadas por agrupador).

#### Por que as consultas são próprias, e não as de hoje ampliadas

O índice dos itens (`M.item_caderno_volume` / `M.item_caderno_cobertura`) fica **fora** de `M.INDICE_VOLUME` e
`M.INDICE_COBERTURA`, e nenhuma consulta existente mudou de `$select` ou `$filter`. São as duas coisas que garantem
que **nenhuma chave existente muda**:

- se os agrupadores dos itens entrassem nos índices do painel, `M.indicador_volume('Sabores Tt')` passaria a
  responder dentro de `fontes.carregar_volume_real` e o item viraria um **nó de indicador** no payload — inclusive
  na rota oculta das EV*, por `fontes.volume_eventuais`;
- com as consultas de hoje intactas, o cache de respostas (`gerar.py --gravar-cache`) desta versão é um
  **superconjunto** do da versão anterior: o `--replay` da main acha todas as respostas dela e o antes × depois do
  payload é exato.

**A consulta de metas dos itens tem 3 colunas e uma medida só** (`fontes.carregar_metas_incentivo` é o molde), e
**nunca** a forma de 5 colunas da consulta de metas de sempre (`META_COBERTURA` + `META_VOLUME` + `META_NEG`), que é
frágil: foi ela que fez a meta do incentivo virar consulta à parte em 20/10/2026 e, em 27/11/2026, ela devolveu
**HTTP 500 depois de ~150 s** derrubando a rodada inteira em três tentativas — **duas delas na `main`, sem nenhuma
mudança deste código** (17:55 e 18:01; a branch passou às 17:38 e falhou às 18:05, sempre na mesma consulta). Ou
seja: a instabilidade **não vem desta etapa**, e consertar aquela consulta é assunto de um PR próprio (dividir em
consultas estreitas, com nova tentativa). A consulta dos itens é estreita por **precaução**, para não somar carga a
uma consulta que já é frágil; pelo mesmo motivo, no máximo `caderno_itens.SIMULTANEAS` (3) consultas dos itens ficam
em voo ao mesmo tempo.

As consultas rodam em threads **daemon** (nunca `ThreadPoolExecutor`, que segura o fim do processo) junto com as do
mês, com limite próprio (`M.CADERNO_ITENS_LIMITE_S`, 90 s). Falha, estouro de tempo, valor não finito ou negativo
onde não pode = a chave fica **fora**, com aviso no log, e a rodada segue. Os **três blocos são independentes**: o
mês, a pré-venda e o mês anterior inteiro — uma falha só da pré-venda deixa a chave do mês inteira e só o fim da
`PRE_VENDA` de fora. `validacao._caderno_itens` **só avisa** (chave ausente, item sem nenhuma rota com dado, Real
do item maior que o do macro que o contém, pré-venda maior que o mês); **erro** só para `NaN`/`inf`.

**Como conferir** (seção **E15** do "Conferir tendência", com rede, depois da E14 — o workflow já a traz; local:
`python scripts/conferir_tendencia.py --saida DIR`, com `DIR` **fora** do repositório; e, depois do `gerar.py`,
`--e15 DIR/payload.json` sem rede, que também roda junto da `--e11`):

- **E15a** a lista FECHADA (`M.ITENS_CADERNO`) **conferida** contra a fonte: o agrupador de cada item existe na
  venda e na meta, casa exato, e os outros agrupadores que contêm o nome do item aparecem só como **contexto**
  (eram os "candidatos" da regra antiga). Agrupador da lista ausente na fonte sai em destaque: aquele item vai
  `null` em todas as rotas. Mostra também as equivalências (REFRI SABORES = SABORES TT etc.).
- **E15b** meta de cada item que entrou, por gerência: `META_VOLUME`/`META_NEG` no volume e `META_COBERTURA` na
  cobertura, com as rotas que têm meta. Diz onde **não** há meta: o item entra com meta `null` (o Caderno mostra
  "sem meta" e o Real), nunca com a meta de outra medida.
- **E15c** recorte: o conjunto de produtos do item × o do macro, e o macro declarado no mapeamento.
- **E15d** B2B: `ORIGEM_Pedido` com faturamento, cobertura e volume por valor, a `FL_DIGITALIZADO_B2B` da base (que
  é atributo do cliente, **não** "comprou pelo B2B") e as metas `META_B2B`/`META_B2B_FAT` por rota.
- **E15e** o que a chave vai trazer, pelas funções do próprio gerador: por gerência e BAND, Meta, Real, %,
  tendência e meta do dia, **ao lado do Real do macro** que contém o item (o do item tem de ser ≤ o do macro), o
  tamanho da chave e o tempo das consultas.
- **E15f** aceite opcional contra a tela do SAC: com `backend/conferencia/sac/itens_AAAA-MM-DD.csv` (`;`, colunas
  `GC;Item;Meta;Real`, 1ª linha `#` com a fonte e o horário) compara por gerência e item, com tolerância de 1 cx no
  volume e 0 cliente na cobertura. Sem o arquivo: "sem tela do SAC para os itens nesta data".
- **E15f (metas do SAC)**, desde 30/11/2026 e **obrigatório**: o aceite das metas contra os **exports do SAC como
  eles saem do SAC**, sem edição nenhuma — `backend/conferencia/sac/metas_itens_AAAA-MM-DD.csv` (Gerência Comercial
  (Meta SAP) × Agrupador Produto, medidas Meta Cobertura e Meta Volume) e `metas_b2b_AAAA-MM-DD.csv` (Meta B2B e
  Meta B2B Faturamento por gerência). São CSV com aspas, vírgula, ponto decimal e um apêndice no fim; os dois são
  lidos pela mesma função (`ler_export_sac_metas`: as medidas vêm depois da célula `"Measures"`, as dimensões são o
  que sobra à esquerda e só as linhas que começam com uma gerência `Gc. *` são dado). O `itens_*.csv` acima, que é
  digitado à mão, **não mudou**.
  Para cada item, por gerência: **Σ da meta das rotas do payload** daquela gerência × a meta do SAC do agrupador
  (Meta Volume no volume, Meta Cobertura na cobertura, Meta B2B e Meta B2B Faturamento nos dois itens de B2B).
  Tolerância: **0,5 cx** no volume, **0 cliente** na cobertura e **R$ 1** no faturamento. Sai uma grade OK/DIVERGE
  por gerência × item, o total das gerências com SAC e o detalhe de cada divergência. Gerência que não aparece no
  export = "sem SAC", nunca erro.
- **E15 (payload)** a chave do payload gravado × a consulta direta da E15e (resíduo), as rotas com `null`, o
  tamanho e o fim das duas chaves do Caderno.

Só contagens, totais e códigos de rota e gerência: nunca nomes nem códigos de clientes.

### Caderno do vendedor (`GERENTE_NOMES` e `CADERNO_CLIENTES`; seção E16)

Caderno de Vendas, Frente 2 (01/12/2026; R-BO-09, R-BO-11; PN-78). O caderno do vendedor é uma folha A4 paisagem
por **rota**, impressa de manhã: à esquerda o desempenho da rota no mês (que já está no payload) e à direita a
**carteira de clientes de hoje**, uma linha por cliente, com o que **VENDER** (itens de volume com a meta do dia
daquele cliente) e o que **POSITIVAR** (itens de cobertura que o cliente ainda não comprou no mês), o ícone de
celular quando o cliente tem *Digitalizado B2B = Sim*, e consultor, supervisor e **gerente** no cabeçalho.

> **Quem lê estas chaves** (desde 02/12/2026): o nível **Vendedor** da aba Caderno do Back Office — ver "Caderno
> do vendedor (tela e PDF)". Quando a etapa do gerador foi mesclada (01/12), nenhuma tela as lia; foi preciso rodar
> **"Atualizar dados" (opção `tudo`)**, porque a etapa mexeu no gerador e no payload.

Quem decide **quais itens** aparecem em cada rota é o **front**, pela planilha de segmentação (cargo CONSULTOR +
segmento da rota): o gerador **não lê a planilha** — entrega todos os itens das duas tabelas de índice. Publicar
dado por cliente no site público foi **autorizado** pela Carol e pelo Helder em 27/11/2026 (PN-79).

Código em `backend/gerador/caderno_clientes.py`; nomes e constantes em `mapeamento.py`
(`CHAVE_CADERNO_CLIENTES`, `CHAVE_GERENTE_NOMES`, `INDICADORES_CADERNO_CLIENTES_VOL/COB`,
`AGRUPADORES_CADERNO_CLIENTES_VOL/COB`, `MEDIDA_META_DIA_CLIENTE`, `COL_DIGITALIZADO_B2B`, `COL_NOME_GERENTE`,
`CADERNO_CLIENTES_LIMITE_S`).

```json
"GERENTE_NOMES": {"AN": "...", "AP": "...", "...": "..."},
"CADERNO_CLIENTES": {
  "DATA": "2026-11-25",
  "IND_VOL": ["VOL REFRIGERANTES", "...", "DEL VALLE FRUT"],
  "IND_COB": ["CCTM 2L PET", "...", "SKYY", "B2B"],
  "ROTAS": {"111": {"1234567": [[[0, 9.3], [6, 4.0]], 5, 1]}}}
```

Por cliente, `[vender, cobertos, b2b]`:

- **`vender`** = pares `[índice em IND_VOL, meta do dia]`, 1 casa, **só os itens com meta do dia > 0**, na ordem de
  `IND_VOL`. `[]` = nada a vender hoje; `null` = sem o dado (a medida não veio).
- **`cobertos`** = **bitmask** (inteiro) dos índices de `IND_COB` que o cliente **já comprou no mês**; 0 = nenhum.
  O POSITIVAR é o front que deriva (itens do consultor − cobertos). O bitmask foi medido contra uma lista de
  índices: com 21 itens ele cabe em 7 caracteres e a chave inteira ficou em 335 KB.
- **`b2b`** = 1 (Sim), 0 (Não) ou `null` (sem a informação) — o atributo *Digitalizado B2B* da base.

As duas são **opcionais** e as **últimas** do payload, depois da `CADERNO_ITENS` e fora de `CHAVES_PAYLOAD`.
`IND_VOL` (22 itens: os 5 macros + Del Valle Frut + os 16 itens de volume da planilha) e `IND_COB` (21: os 13 do
ICS GC e dos Novos Negócios + as 3 chaves INC + os 4 itens de cobertura da planilha + o **B2B no fim**) são
tabelas de índice como `SEGS` e `DIAS`: **só acrescentar no fim**. As duas saem das tabelas que já existem
(`M.INDICADORES_CADERNO_VOL`/`_COB`), sem nenhuma lista nova escrita à mão.

#### Os clientes são os da agenda de hoje

São os do `CLIENTES_HOJE` do próprio payload (campo `VISITA_HOJE` da base), nas rotas do payload que têm agenda.
Rota sem agenda hoje fica fora, e também as rotas que o painel esconde (`VIRTUAIS_ROTAS`, que já traz as ocultas
`"{GC}-EV"`), que não têm vendedor; **Neutraliza continua**, porque tem.

#### O VENDER é a meta do dia do CLIENTE

**Decisão da Karen (01/12/2026):** a meta do dia do cliente é a **`META_RECUPERAVEL_ROTA` com `DATA_MOVIMENTO` =
hoje**, por `CD_CLIENTE` × agrupador — a **mesma medida** da meta do dia da rota no painel
(`fontes.carregar_meta_dia`), para a folha do vendedor e o card da rota falarem do mesmo número. Fica numa
constante única (`M.MEDIDA_META_DIA_CLIENTE`): trocá-la é trocar uma linha. A `META_RECUP_ROTA_CONGELADA` fica
**só como prova do mês fechado** e a `META_NEG` de hoje segue sendo só a base do `negHoje`, por rota.

A rota é a da **agenda**, nunca a da linha de meta (a consulta não leva `CD_ROTA_Clien` no groupby), então cliente
transferido no meio do mês tem a meta somada nele. Item com valor ≤ 0 não entra; o B2B em R$ não entra no VENDER
(R-BO-09).

**O aceite da medida** (decisão da Karen): Σ da medida por cliente, agrupada pela **rota da META**, = a meta do
dia da rota do painel, com até **1 cx** de diferença, em pelo menos **95% das rotas**. Está em
`conferir_tendencia.aceite_meta_dia` (função pura, com teste próprio) e sai com veredito **OK / DIVERGE** na seção
E16a, que passou a somar as candidatas **pelas duas rotas** — a do cliente e a da meta — porque é a da meta que o
painel usa.

**O aceite julga só as rotas que a E16a mediu** (PN-88, 04/12/2026). A E16a consulta as candidatas por cliente
apenas nas gerências da amostra `E10_AMOSTRA` — G1, AP e IT, e a **MO** vem junto porque a gerência agrupada
`Gc. It_Mo` entra inteira no filtro —, então só as rotas dessas gerências podem ser julgadas: as demais não têm
soma por cliente e entravam na conta como "0 × meta". Era o que fazia o veredito sair **DIVERGE 28,1%** na rodada
de 04/12/2026 **sem nenhuma divergência** (0 rotas fora na amostra, onde a soma por cliente bateu exatamente a
meta do dia da rota). O `aceite_meta_dia` passou a receber o `escopo` (as rotas medidas) e o relatório diz sobre
quantas rotas, e de quais gerências, o veredito foi dado. Uma rota **da amostra** sem nenhuma linha por cliente
continua contando como fora — essa é divergência de verdade.

> **Pendente, e hoje não dá para medir:** a `META_RECUPERAVEL_ROTA` veio **zerada em 202610, 202611 e 202612**, por
> rota **e** por cliente (a E16a de 01/12/2026 mediu 13.760 linhas e **0 clientes com valor > 0**) — é o mesmo
> motivo de o painel estar em fechamento: o planejamento do mês novo não entrou. Enquanto ela estiver assim, o
> VENDER sai **`null`** em todos os clientes, com aviso no log (medido em 01/12: 6.487 clientes com `null` e a
> chave em 165,9 KB em vez de 334,9 KB; o POSITIVAR e o B2B continuam inteiros, porque não dependem dela).
> **É preciso rodar o `gerar.py` e a E16 de novo num dia útil de dezembro**, depois que o painel sair do
> fechamento, e conferir o veredito do aceite antes do merge.

Medido em **08/12/2026** (dia útil 6, fora do fechamento; rodada local com `--saida` fora do repositório): a
`META_RECUPERAVEL_ROTA` **já tem valor** neste mês e o aceite deu **OK — 65 de 65 rotas (100,0%)**, sobre as **68**
rotas da amostra (AP, G1, IT, MO; as 3 que ficam fora da conta são as ocultas das EV*, com meta do dia 0). **Nenhuma**
rota ficou fora da tolerância pela rota da META, então o veredito é OK também sem a MO (52 rotas). O VENDER saiu
inteiro: 223 rotas, 6.485 clientes, 2,41 pares por cliente e 261,1 KB. Com isso a pendência de "rodar num dia útil de
dezembro e conferir o veredito antes do merge" está cumprida. (Pela rota do CLIENTE, 4 rotas da amostra ficam fora —
122, 124, 532, 533 —, o que é esperado: cliente transferido no mês leva a meta para a rota da meta, e é por ela que o
aceite soma.)

O que a E16a mediu em 01/12/2026, na amostra G1/AP/IT (13.760 linhas por candidata, mesmo filtro):

| Candidata | No grão do cliente? | O que mediu |
|---|---|---|
| **`META_RECUPERAVEL_ROTA`** (a escolhida) | aceita o groupby, mas **zerada** | 0 clientes com valor > 0 em 202610, 202611 e 202612 |
| `META_DIA` (a meta do dia antiga) | **zerada** | idem |
| `META_RECUP_ROTA_CONGELADA` | sim, e por dia | **assinada**: 1.361 linhas negativas; dá 218,3 na rota 111 contra 5.252,6 da meta do dia — é "quanto falta recuperar", não "quanto vender hoje" |
| `META_NEG` | sim, e por dia | 137.831,1 cx; por cliente reconcilia com o `negHoje` da rota (112 = 1.624,4 × 1.624,4; 151 = 5.958,6 × 5.958,6) |
| `FX_META_NEG_CXU` | sim | a mesma `META_NEG` em **Cx Unitária** (105.510,7 contra 137.831,1 em caixa padrão) |

A `META_NEG` foi a premissa até 01/12/2026 e o que ela mostrou continua valendo como registro, porque é o motivo
de a medida ter mudado: somada por **cliente** ela fecha com o `negHoje` da **rota** (683.027,5 cx = 100,0% na
BAND, 95,1-100% por gerência — a consulta por cliente não perde nem inventa nada), **mas não é a meta do dia de
visita do cliente**: 23.081 clientes tinham meta para hoje contra 6.493 na agenda, então somando só a agenda dava
**52,0%** do total (AT 96%, RV 51%, G1 35%, MO 12%), e a razão meta do mês ÷ meta de um dia era 15,2 na soma e
29,1 na mediana por cliente, com 19 dias úteis — ou seja, uma fatia diária da meta mensal. É isso que a
`META_RECUPERAVEL_ROTA` deve corrigir, e o aceite dos 95% é o que vai provar.

#### O POSITIVAR vem do que o cliente já comprou

Cobertura do mês do cliente: `FX_COBERTURA_REALIZADO` > 0, sem NF cancelada (R-FNT-13), por `CD_CLIENTE` ×
agrupador, **em qualquer rota** — o vendedor quer saber se o cliente comprou o item no mês, não em que rota a
venda caiu. O **KS TT não é filtrado aqui**: quem decide se o cliente é elegível (os 4 segmentos foco) é o front,
pelo segmento do `CLIENT_ROSTER`.

#### Os dois B2B, diferentes de propósito

- o **item `B2B`** de `IND_COB` é "comprou pelo B2B no mês": `ORIGEM_Pedido` eq `'B2B'`, numa consulta **sem
  agrupador no groupby** (com agrupador a mesma venda se repete nos ~750 agrupadores sobrepostos);
- o **campo `b2b`** do cliente é o atributo *Digitalizado B2B* da base (`FL_DIGITALIZADO_B2B`, a mesma coluna que a
  E15d só tinha conferido existir). Valores na base em 01/12/2026: **só `'Sim'` (19.298 linhas) e `'Não'`
  (74.380)**; qualquer outro valor, ou cliente sem linha, vira `null` — nunca 0 ("Não").

Sem `ORIGEM_Pedido` no `$metadata`, o item B2B **sai do fim de `IND_COB`** (o front acha o item pelo nome, então
nenhuma posição se move), com aviso no log — nunca um bit 0 fingindo "não comprou".

#### Gerente

`GERENTE_NOMES` sai de **`DS_NOME_GC_ATUAL`** da base de clientes, a única candidata: `DS_NOME_GC_ANTERIOR` é o
gerente *anterior* e `DS_NOME_GC_ATUAL_Clien` é a mesma coluna vista do lado do cliente no modelo de vendas. A
gerência de cada linha sai do prefixo do supervisor, a regra do payload. Conferido em 01/12/2026: **um nome por
gerência nas 16** (PA/DI, GU/PO, IT/MO e UR/RI compartilham o gerente, como as gerências agrupadas do
Datasphere). Gerência com mais de um nome = **a chave não é criada**, com aviso no log.

#### Dia não útil, fechamento e falha

- Sem `Calendario.hoje_util` (sábado, domingo, feriado) ou no **fechamento do mês**, a `CADERNO_CLIENTES` **não é
  gerada**: não há meta do dia (R-MES-08). Nesse caso **nenhuma consulta de dado roda** — só a do nome do gerente,
  porque a folha da gerência também é impressa no fechamento. *Premissa confirmada pela Karen no PR.*
- Sem **nenhuma** linha de meta de hoje com valor (o planejamento do dia não entrou), o `vender` fica `null` em
  todos os clientes, com aviso — a mesma regra do `negHoje`, para a folha não dizer "nada a vender hoje".
- As quatro consultas (mais a do gerente) rodam em threads **daemon** junto com as do mês, com limite próprio
  (`M.CADERNO_CLIENTES_LIMITE_S`, 90 s) e no máximo `caderno_clientes.SIMULTANEAS` (3) em voo. Falha, estouro de
  tempo ou valor inválido = as chaves ficam **fora**, com aviso, e a rodada segue. A do gerente é independente: se
  só ela falhar, a `CADERNO_CLIENTES` continua.
- **Validação** (`validacao._caderno_clientes`): só **avisa** — chave ausente em dia útil, rota com agenda e sem
  cliente na chave, cliente fora do `CLIENTES_HOJE` e soma do VENDER **fora de escala** contra a meta do dia da
  rota (fator de `FORA_DE_ESCALA_CLIENTES` = 10; são medidas diferentes de propósito, então só um erro de medida ou
  de unidade dispara). **Erro** só para `NaN`/`inf` e meta do dia negativa dentro do VENDER.

#### Custo medido (01/12/2026, dado real)

Simulando um dia útil normal (`--hoje 2026-11-25`, porque 01/12 está em fechamento), 223 rotas e 6.487 clientes
de agenda:

| | com a medida escolhida (hoje zerada) | medido antes, com a `META_NEG` |
|---|---|---|
| `CADERNO_CLIENTES` | **+165,9 KB** (VENDER `null`) | +334,9 KB |
| `GERENTE_NOMES` | +0,5 KB | +0,5 KB |
| pares no VENDER por cliente | — (sem o dado) | 3,40 (máximo 15) |
| itens já cobertos, de 21 | 5,93 | 5,93 |

Nas duas rodadas **pareadas** (uma atrás da outra), o `gerar.py` foi de **108 s (main) para 111 s (branch)** e as
consultas por cliente levaram 58-70 s em paralelo com as do mês. O `gerar.py` grava `caderno_clientes_s` e
`caderno_clientes_espera_s` no log e no `GITHUB_OUTPUT`. Quando a medida tiver valor, o peso volta para a ordem dos
335 KB — é um dos números a reconferir na rodada de dezembro.

**Como conferir** (seção **E16** do "Conferir tendência", com rede, depois da E12; local:
`python scripts/conferir_tendencia.py --saida DIR`, com `DIR` **fora** do repositório; e, depois do `gerar.py`,
`--e16 DIR/payload.json` sem rede, que também roda junto da `--e11`):

- **E16a** as candidatas de meta do dia por cliente (tabela acima), somadas **pelas duas rotas** (a do cliente e a
  da **meta**), ao lado do `META_RECUPERAVEL_ROTA` da rota e do `negHoje` bruto — e o **veredito do aceite** da
  medida escolhida: % das rotas com até 1 cx de diferença, mínimo 95%. Com a medida zerada na fonte o veredito sai
  como **NÃO MEDIDO**, pedindo a rodada num dia útil de dezembro.
  O veredito é dado **só sobre as rotas da amostra** (as que esta subseção mediu por cliente; PN-88), e o
  relatório diz quantas são e de quais gerências.
- **E16b** cobertura por cliente × `COBERTOS` do painel: todo cliente da agenda que está em `COBERTOS[rota][item]`
  tem de aparecer coberto aqui (violações esperadas: 0), e quantos aparecem cobertos aqui e **não** no painel
  (compra em outra rota), por gerência. Com rede isso é comparado com o payload **publicado**; a conferência
  **exata** é a da parte do payload, onde as duas chaves vivem no mesmo arquivo.
- **E16c** B2B: os valores distintos de `FL_DIGITALIZADO_B2B` e, por gerência, quantos clientes da agenda com
  Sim / Não / sem informação e quantos compraram pelo B2B no mês.
- **E16d** o nome do gerente: as candidatas e quantos nomes por gerência (nome de pessoa **nunca** vai para o
  relatório).
- **E16e** o que as chaves vão trazer, pelas funções do próprio gerador: rotas, clientes, média de itens no VENDER
  e no POSITIVAR, tamanho, tempo, e a soma do VENDER por gerência ao lado da meta do dia da rota e do `negHoje`.
- **E16f** aceite **opcional** contra a tela do SAC: com `backend/conferencia/sac/cliente_dia_AAAA-MM-DD.csv`
  (`;`, colunas `Rota;PV;Item;MetaDia`, 1ª linha `#` com a fonte e o horário — formato digitado à mão, como o
  `itens_*.csv`), compara por rota × item com tolerância de 0,1 cx. **Qualquer DIVERGE é para parar e relatar.**
  Sem o arquivo: "sem tela do SAC para os clientes nesta data".
- **E16 (payload)** a chave gravada × o que a E16 mediu, os clientes fora do `CLIENTES_HOJE`, a conferência exata
  da cobertura contra o `COBERTOS`, a soma do VENDER × a meta do dia da rota e o que a validação diz.

Só contagens, totais e códigos de rota e de gerência: **nunca nome nem código de cliente** no relatório (há teste
que varre os PVs do payload no texto da seção).

Diferenças em relação ao arquivo que era montado à mão:
- **Visitas de hoje**: vêm do campo `VISITA_HOJE` do SAP e incluem clientes com mais de um dia de
  visita (ex.: "Ter - Sex"); o arquivo antigo só contava quem tinha exatamente o dia de hoje.
- **Meta de Venda Zero**: o Datasphere só tem a meta por gerência; o gerador reparte entre as
  rotas na proporção das geladeiras (diferença de até ±1 por rota em relação ao arquivo antigo).
- **Metas da G3** e a rota nova **151** (SV.G1.5) refletem o que está hoje no Datasphere.

### O online só com os pedidos depois do último dia útil fechado (seção E17)

**Decisão da Karen, 04/12/2026.** A BAND trabalha com **pedido imediato**: o vendedor digita e o pedido é
faturado no mesmo dia. O volume dele tem de aparecer no **online** do dia, não no Real. A consulta do online
(`FONTE = 'WF Online'` com `SITUACAO_Pedido = 'Inc. e Exp.'`) só filtrava a situação, nunca o dia, e a linha
'WF Online' só sai da fonte quando o pedido é faturado — então um pedido digitado e não faturado continua
aparecendo como "online de hoje" nos dias seguintes. Em 03/12/2026, com os pedidos de 02/12 não exportados por
causa do incidente da T.I., o online trouxe 5.741,7 cx de Refrigerantes de um dia anterior (3,6% da BAND; 30% na
DI, 10% na UR).

**A correção** é um termo a mais no `$filter` que já existia (`fontes.filtro_online_depois`):

    (FONTE ne 'WF Online' or DATA_MOVIMENTO gt <DATA_ONTEM>)

com o literal pelo tipo do `$metadata` (`fontes.literal_data`) e a data **só no `$filter`, nunca no groupby**.
`DATA_ONTEM` é o último dia útil fechado que a própria rodada monta (o mesmo do payload). Só as linhas
'WF Online' são afetadas: as **Basis** (cobertura e compras do mês, `SEM_COMPRA_MES`) e as **Meta NEG** (meta por
cliente) continuam inteiras — por isso o `ne 'WF Online' or`.

O que o corte deixa passar:

| situação | DATA_ONTEM | entra no online |
|---|---|---|
| dia útil comum (sexta 04/12) | quinta 03/12 | só sexta |
| segunda (07/12) | sexta 04/12 | sábado, domingo e segunda |
| dia seguinte a feriado (terça 13/10, 12/10 feriado) | sexta 09/10 | feriado e terça |
| sábado de rota antecipada (rodada manual) | sexta 04/12 (corte na quinta 03/12) | sexta ainda não faturada e sábado |
| fechamento do mês | último dia útil do mês de referência (M−1) | **todo o mês novo** (o online não muda) |

- **Dia não útil** (sábado, domingo, feriado; pedido do Fernandes de 18/12/2026, antecipação das rotas de segunda
  no sábado 19/12): o corte recua **um dia útil** (`calendario.corte_online`), então o online traz também os
  pedidos do último dia útil que ainda não foram faturados (os que serão faturados no sábado). O pedido já faturado
  sai da linha 'WF Online' e não volta. Em dia útil e no fechamento o corte é o `DATA_ONTEM`, como antes. Vale
  também na rodada só-online e no `itensCaderno`. Lembrete: o agendamento roda só de segunda a sexta; no sábado as
  rodadas são disparadas à mão.
- **Fechamento**: o corte é o último dia útil de M−1 (ex.: 30/11 enquanto o painel mostra Novembro/26) e o online
  é do mês M, então nenhuma linha sai. É de propósito: no fechamento o "hoje" do online é um dia do mês novo, que
  por definição vem depois do último dia fechado de M−1. As **duas** consultas de vendas do fechamento levam o mesmo
  termo: a extra (só `FONTE = 'WF Online'` no mês novo) e a do mês de referência — nesta última o termo só pode
  tirar linhas `WF Online` de M−1, que não produzem online (o `Online` dela é descartado) e cuja única influência
  seria criar bloco de `VOLUME_CLIENTE` com Meta NEG 0.
- **Sem `DATA_ONTEM`** (nulo, desconhecido): fica o filtro de situação de sempre, com aviso no log
  (`_avisa_sem_data_ontem`) — nunca outra conta.
- **Rodada só-online** (`--so-online`): não há calendário do Datasphere, então o corte é o `DATA_ONTEM` do
  cálculo local (seg-sex menos feriados nacionais), que é o calendário que essa rodada já devolve. Num feriado
  regional que o Datasphere conheça e o cálculo local não, o corte pode ficar um dia à frente e o online perde os
  pedidos daquele dia até a próxima rodada completa.
- `online.manter_publicado` (janela de recarga) **não muda**: consulta sem nenhum cliente online entre 07:00 e
  18:45 de dia útil continua mantendo o `online.json` publicado.

**O que muda no payload.** Nada de Meta, Real, tendência, meta do dia, cobertura, `metaNegClientes`,
`SEM_COMPRA_MES`, `MES_ANTERIOR`, `PRE_VENDA`, `MES_ANT_CHEIO`, `CADERNO_*` ou `COMODATO_CLIENTE`. Mudam só as
chaves que **derivam do online de hoje** (medido em 04/12/2026 com o mesmo cache nos dois lados):
`REVERTIDO_HOJE` e `OPORTUNIDADE_HOJE` (e os mesmos números em `indicators/VENDAZERO/revertidoHoje` e
`oportunidadeHoje`) e o campo `revertido` de `VENDAZERO_CLIENTES` — o cliente de Venda Zero cujo único pedido era
de um dia já fechado deixa de contar como revertido **hoje** e volta a ser oportunidade do dia, que é o
comportamento correto. No `VOLUME_CLIENTE`, 34 blocos de macro que existiam só por causa de uma linha
'WF Online' de dia anterior (Meta NEG 0 e Real 0) passam a `null`: a soma da Meta NEG não muda (0,000 nos dois
lados) e nenhum número do indicador muda.

**Seção E17 do `conferir_tendencia.py`** (com rede, antes da seção 9; só relata):

- **E17a** o online por `DATA_MOVIMENTO` dentro × fora do corte, por gerência e macro, com a curva por dia da
  BAND e a sanidade contra o online que o `carregar_vendas` publica. Só aqui a data entra no `$select`, e sem o
  termo novo: a E17 precisa do online CRU para dizer quanto o corte tira.
- **E17b** o Vol Real do mês com nota de **hoje** (quanto do Real do painel é de hoje) e o Vol Real de cada data
  que o online ainda traz.
- **E17c** a sobreposição: mesmo cliente × macro no online e em nota da **mesma data** — é aí que o painel
  somaria o mesmo pedido duas vezes (Real + online). Sobreposição em data dentro do corte é dupla contagem que o
  filtro novo **não** resolve; fora do corte, é a que ele tira.
- **E17d** as colunas da linha 'WF Online' que poderiam separar pedido digitado de faturado, só com o nome e
  contagens (`FLG_PEDIDO_EXPORTADO` e `DT_FATURAMENTO_Pedido` **não existem** no `$metadata` desta view).
- **E17e** antes × agora: com o `e17_online_dia.json` de uma rodada anterior do MESMO dia na pasta de saída, a
  seção compara os dois horários (é o que mostra se o pedido faturado sai do online e vai para o Real durante o
  dia). O anexo leva só o corte, gerência × macro, data e contagens — nunca cliente.

**Medido em 04/12/2026** (sexta, dia útil 4 de 22, DATA_ONTEM = 03/12), às 11:12 e 11:18: o online trazia
872,9 cx de 02/12 e 6.179,8 cx de 03/12 contra 114.420,6 cx de hoje; o corte tira 2.584,2 cx de Refrigerantes da
BAND (4%), 412,3 de Still (10%), 3.797,6 de Água Mineral (7%), 251,9 de Dest+Art+Cnd (23%) e 6,8 de Cervejas
(1%), concentrados na DI (42% do Refri), GU (27%) e PA (15%). O **Vol Real com nota de hoje era 0,0 em todos os
macros** nos dois horários (às 11:18 nenhuma nota de 04/12 havia sido faturada) e a sobreposição era de **1 par**
em toda a BAND (03/12, G3, 1,0 cx no online contra 8,1 cx na nota) — ou seja, o pedido faturado **sai** da linha
'WF Online' e não há dupla contagem.

### Online de hoje dos itens da planilha (`itensCaderno`) e a compra do mês por cliente (`COBERTOS_CADERNO`; seção E19)

**Etapa A da aba Prêmia Band, 09/12/2026.** A aba Prêmia Band (PR #89) nasceu sem **caixa Online**, sem
**oportunidades do dia** e sem **lista de clientes** nos itens que não são do painel — a linha "online e lista de
clientes: em construção (depende do gerador)" é esta etapa. Esses itens só tinham **Meta e Real por rota**, na
chave `CADERNO_ITENS`. São oito (o KS TT já tem tudo: é item do ICS GC):

| medida | itens |
|---|---|
| cobertura (clientes) | SPRITE INDIVIDUAL, B2B |
| faturamento (R$) | B2B |
| volume | POWERADE, SUCOS, ARTD KO, REFRI SS, REFRI SABORES ZERO |

**Nenhuma tela lia as duas chaves nesta etapa**; desde a Etapa B (09/12/2026) a aba Prêmia Band as lê (README,
"Aba Prêmia Band": caixa Online, Real ∪ online, oportunidades e listas dos itens da chave). **Nenhuma chave existente muda de forma ou
de valor** (provado byte a byte com o mesmo cache nos dois lados).

#### `itensCaderno` (online.json; `gerador/itens_online.py`)

A **última** chave do `online.json`, opcional, depois do `gdmCliente`. Forma **esparsa** (só rota que tem
pedido hoje), como o `volume` e o `clientes` de hoje:

    {"IND_VOL": [...], "IND_COB": [...], "IND_FAT": ["B2B"],
     "volume":      {rota: {item: cx}},
     "clientes":    {rota: {item: [PVs]}},
     "faturamento": {rota: R$}}

**O volume vai só por rota** (decisão da Karen, 09/12/2026). A consulta tem `CD_CLIENTE` no groupby porque a
cobertura precisa de clientes **distintos**, mas o volume por cliente **não entra na chave**: pesava 189,2 KB dos
258,6 KB da chave (1.760 clientes de um dia), e o front soma o online por cliente só na barra da aba Volume, pelos
macros do `volumeCliente` de hoje. Se a Etapa B precisar dele, é uma linha no `itens_online.agregar` — a consulta
já traz o dado, nenhuma consulta nova.

As três `IND_*` são as **mesmas tabelas de índice** da `CADERNO_ITENS` (`M.INDICADORES_CADERNO_ITENS_VOL/COB/FAT`:
só crescem no fim), e a chave traz **todos** os itens da `CADERNO_ITENS`, não só os oito: é a mesma consulta (a
lista de agrupadores entra num `or` do `$filter`) e a tela do Caderno de Vendas já precisa do resto.

**A regra do online é a de hoje, sem nada novo** (R-VOL-16/R-VOL-17, R-COB-03):

    FONTE eq 'WF Online' and SITUACAO_Pedido eq 'Inc. e Exp.' and DATA_MOVIMENTO gt <DATA_ONTEM>

O corte de data sai do **mesmo** `fontes.filtro_online_depois` do painel (com `FONTE eq 'WF Online'` ao lado, o
termo `(FONTE ne 'WF Online' or DATA gt X)` se reduz a `DATA gt X`): a regra mora num lugar só. `DATA_ONTEM` nulo
= sem corte, como no painel; a data **só no `$filter`, nunca no groupby**.

- **volume**: Σ `FX_VOL_PADRAO_WF_ONLINE` por **rota**, como o `volume` de hoje — **sem exigir `Cob Online`**
  (R-VOL-06), com o agrupador **exato** de cada item (o `AGRUPADOR` da `CADERNO_ITENS`).
- **cobertura**: clientes **distintos** com `FX_COBERTURA_WF_ONLINE` > 0 na rota da venda (R-COB-03). O **KS TT
  não é filtrado aqui** (não é item desta chave; quem filtra os 4 segmentos é o painel).
- **B2B**: a mesma cobertura, mas por `ORIGEM_Pedido eq 'B2B'` e **sem agrupador no groupby** (com agrupador a
  mesma venda se repete nos ~750 agrupadores sobrepostos e o faturamento sairia somado muitas vezes), como as duas
  consultas de B2B do `caderno_itens.py`. Sem `ORIGEM_Pedido` no `$metadata`, os dois itens de B2B ficam fora da
  chave, com aviso — nunca outra conta.
- **faturamento (R$)**: Σ **`FX_VL_FATURAMENTO_WF_ONLINE`** dos pedidos de origem B2B — a medida 'WF Online' que
  espelha a `FX_VL_FATURAMENTO_REALIZADO` do mês, como a `FX_COBERTURA_WF_ONLINE` espelha a cobertura e a
  `FX_VOL_PADRAO_WF_ONLINE` o volume. **Conferida no `$metadata` em 09/12/2026** (`Edm.Decimal`). Sem ela, o
  faturamento fica fora da chave, com aviso. **Pode ser negativo** (devolução), como o faturamento do mês.
- **Rotas EV\* ficam fora**, como no online de hoje do painel: as rotas ocultas `{GC}-EV` existem no Real e na
  cobertura do mês, nunca no online (`fontes._itens_online_so_painel` descarta tudo o que não é rota do painel,
  junto do `so_painel` de sempre).
- **Rota sem pedido do item hoje** simplesmente não aparece (forma esparsa). Quem diz se a rota **tem** o item é a
  `CADERNO_ITENS` do payload (`null` = sem o item), que é a chave em que a disponibilidade já vive; gravar `null`
  ou 0 por rota × item num arquivo que o front recarrega a cada ciclo custaria peso sem informação nova.
- **Rodada só-online** (`--so-online`): a chave entra também lá (as consultas são as mesmas, com o `DATA_ONTEM`
  do cálculo local, como o resto do online dessa rodada).
- **Fechamento**: nada de especial — o online continua sendo o de hoje (R-MES-08), e é o mês de hoje que as duas
  consultas usam.
- **Falha**: as duas consultas rodam em threads **daemon** com limite próprio (`M.ITENS_ONLINE_LIMITE_S`, 45 s) e
  no máximo `itens_online.SIMULTANEAS` (2) em voo. Falha, estouro de tempo ou valor não finito = a chave fica
  **fora** com aviso e a rodada segue, sem mexer em nenhuma chave existente (nem no `volume`/`clientes` de hoje).

#### `COBERTOS_CADERNO` (payload.json; `caderno_itens.cobertos_caderno`)

A **última** chave do `payload.json`, opcional, depois da `CADERNO_CLIENTES` e fora de `CHAVES_PAYLOAD`:
`{rota: {item: [PVs]}}`, no molde do `COBERTOS`, só para as duas coberturas **SPRITE INDIVIDUAL** e **B2B**
(`M.ITENS_CADERNO_COBERTOS`) — é a carteira inteira da rota, para a lista "quem já comprou / quem falta" e as
oportunidades do dia. **Nenhuma consulta nova**: sai da mesma consulta de cobertura por cliente que a
`CADERNO_ITENS` já faz (mesma regra: `FX_COBERTURA_REALIZADO` > 0, sem NF cancelada, pela **rota da venda**, EV\*
na rota oculta `{GC}-EV`), então `len(PVs)` **é** o Real daquele item na `CADERNO_ITENS` rota por rota.

**Os volumes por cliente dos itens não existem no payload**: o `VOLUME_CLIENTE` só tem os 6 macros (5 + Del Valle
Frut). Trazer o Real do mês por cliente dos cinco itens de volume seria uma consulta a mais (rota × cliente ×
agrupador no mês) e, pelo que o volume por cliente dos itens pesou no online quando foi medido (189 KB para os
1.760 clientes de um dia),
a carteira inteira ficaria na casa de **1,5 a 2,5 MB** no payload — num arquivo que hoje tem 7,46 MB, com limite
de atenção em 8 MB. **Não entra nesta etapa**: se a Etapa B precisar do Real por cliente desses itens, é decisão
e PR próprios.

#### Validação (só avisos)

`validacao._itens_online` (no `validar_online`) e `_cobertos_caderno` (no `validar_payload`) **só avisam**: volume
online do item maior que o do macro dele (`M.MACRO_DO_ITEM_CADERNO`, por rota × item e na BAND), cliente da
cobertura online fora do `QUALQUER` da rota, rota fora do payload e `len(PVs)` diferente do Real da
`CADERNO_ITENS`. Erro só com valor não finito.

#### Seção E19 do `conferir_tendencia.py`

Com rede, dentro do `conferir()` (depois da E18), rodando as **próprias funções do gerador**:

- **E19a** as duas consultas da chave (filtros, linhas, segundos) + a consulta dos **macros** de volume (só a E19
  faz essa, para o item × macro na fonte), e as rotas EV\* e fora do painel que ficam de fora.
- **E19b** por item: o online de hoje na BAND (volume, clientes, R$) com o online do **macro** ao lado (item ≤
  macro) e, por gerência, uma tabela de cada medida. Grava `e19_itens_online.json`.
- **E19c**, **E19d** e **E19e** sem rede (`--e19 PAYLOAD`, também disparada pela `--e11`, como a E13/E15/E16):
  a chave gravada × a consulta direta da E19b (resíduo), item ≤ macro por **rota** contra o próprio `volume` do
  `online.json`, a `COBERTOS_CADERNO` × o Real da `CADERNO_ITENS` por rota (resíduo) e o **peso em KB** de cada
  chave nova. Só itens, totais, contagens e códigos de rota — **nunca nome nem código de cliente**.

O tempo das consultas entra no log e no `GITHUB_OUTPUT` do `gerar.py` (`itens_online_s` e
`itens_online_espera_s`) e pode ser passado à seção por `--e19-tempo`.

**Medido em 09/12/2026** (quarta, dia útil 7 de 22, corte 08/12, 247 rotas):

- **item ≤ macro** em todos os 16 itens de volume da BAND, **0 caso** por gerência e **0** por rota (o item é
  recorte do macro, R-VOL-01/02). Na BAND, às 12:44: Refri SS 14.021,0 cx e Refri Sabores Zero 2.620,0 contra
  62.856,4 de Refrigerantes; Sucos 3.700,4 e Powerade 557,6 contra 6.815,1 de Still; Artd Ko 406,7 contra 1.247,8
  de Dest+Art+Cnd. Cobertura: Sprite Individual 484 clientes e B2B 692; faturamento do B2B **R$ 1.051.952,82**.
- **`COBERTOS_CADERNO` com resíduo 0** nas 16 gerências e nas duas BAND (Sprite Individual 6.191 clientes, B2B
  6.455; 221 rotas, 6 ocultas das EV\*) — `len(PVs)` é o Real da `CADERNO_ITENS` rota por rota.
- As três consultas da E19: 3,5 s (9.960 linhas), 2,4 s (774) e 2,4 s (1.080). No `gerar.py`, 27 s em paralelo com
  as do mês, espera 0,0 s.
- **Peso das chaves novas**: `itensCaderno` **+69,4 KB** no `online.json` (0,30 → 0,37 MB; 46,5 KB o volume por
  rota, 20,2 KB a cobertura e 2,4 KB o faturamento) e `COBERTOS_CADERNO` **+109,4 KB** no `payload.json`
  (7,35 → 7,46 MB; 221 rotas, 12.646 PVs). Limite de atenção: 8 MB.
- **O resíduo da E19c só é 0 com o `online.json` e a E19b da MESMA rodada**: o online de hoje muda a cada minuto
  (pedido novo entra, pedido faturado sai da linha 'WF Online' e vai para o Real), então a seção imprime os dois
  horários; de 12:01 para 12:44 o resíduo foi de −0,3% a −5% por item, com sinal nos dois sentidos.
- A chave **acompanha a `CADERNO_ITENS`**: numa das rodadas as consultas dos itens passaram dos 90 s
  (`M.CADERNO_ITENS_LIMITE_S`, comportamento de antes) e as duas chaves saíram do payload juntas, com aviso, sem
  afetar mais nada.

### Volume por cliente dos itens nas rotas segmentadas (`VOLUME_CLIENTE_ITENS` e `itensCaderno.volumeCliente`; seção E20)

**Etapa A de 10/12/2026.** Nas gavetas dos cartões de incentivo das rotas **segmentadas**, os itens de VOLUME da
planilha (Powerade, Sucos, Artd Ko, Refri SS, Refri Sabores Zero, Sol, Eisenbahn, Eisenbahn Estilos...) só tinham
número **por rota**, na chave `CADERNO_ITENS`: não havia por onde abrir "quem comprou, quanto e quanto falta".
Esta etapa traz o **dado por cliente** — Meta, Real e o online de hoje —, no mesmo molde do `VOLUME_CLIENTE` dos
macros. **Quem lê, desde a Etapa B (10/12/2026): a lista de clientes das gavetas dos itens de volume nas abas de
incentivo** (ver "Gavetas dos itens de VOLUME abrindo nos clientes") e **nenhuma chave existente muda de forma ou de valor**
(provado byte a byte com o mesmo cache nos dois lados).

#### As duas chaves novas

`VOLUME_CLIENTE_ITENS` é a **última** chave do `payload.json`, opcional, depois da `COBERTOS_CADERNO`:

    {"IND_VOL": [...],
     "ROTAS": {rota: {pv: [[metaNeg, real] | null, ...]}}}

`volumeCliente` é a **última** sub-chave do `itensCaderno` do `online.json` (o `volume` por rota continua igual):

    {"volumeCliente": {rota: {pv: {item: cx}}}}

- `IND_VOL` é a **mesma tabela de índice** da `CADERNO_ITENS` (`M.INDICADORES_CADERNO_ITENS_VOL`, 16 itens): só
  cresce no fim, e a posição de cada item é a mesma nas duas chaves.
- O par é **cru**: `[Meta NEG, Vol Real]`, sem o `pct`/`status` do `VOLUME_CLIENTE` — quem recalcula com o online
  é o front, como já faz na barra da aba Volume.
- **Duas casas decimais**, não a uma casa do `VOLUME_CLIENTE` dos macros: estes itens vêm em **frações de caixa**
  (Artd Ko, Sol, Eisenbahn Estilos). Medido em 10/12/2026: com uma casa, 122 clientes ficavam com Real 0,0 (e 362
  com Meta 0,0) e a soma dos clientes ficava **0,58 cx** abaixo do Real do item na rota — acima da tolerância do
  próprio aviso da validação (0,5 cx). Com duas casas o maior resíduo é **0,11 cx** e a chave cresce 11,3 KB. O
  online por cliente fica com quatro casas, como o `volume` por rota da mesma chave.
- `null` = o cliente não tem Meta NEG nem venda naquele item. Cliente com `null` em **todos** os itens não entra
  (forma esparsa), e cliente com venda e **sem** meta fica, com meta 0 (o `VOLUME_CLIENTE`, montado do roster, não
  tem esse caso).

#### Só as rotas segmentadas, pelo campo `Segmentação Atual`

A classificação da rota sai da **base de clientes**, do campo **`Segmentação Atual`**
(`DS_SEGMENTACAO_ATUAL`; a `DS_SEGMENTACAO_ANTERIOR` é a de antes), com **um valor por rota** — o valor que tem
mais clientes na rota. Entram só `Segmentada Mini` e `Segmentada Mod`; mista, Cokenet, Neutraliza, virtual,
eventual e sem valor ficam de fora, e as rotas EV\* nunca entram.

Valores na base em 10/12/2026, nas 256 rotas:

| valor na base | rotas | entra na chave |
|---|---|---|
| Mista | 182 | não |
| Eventual | 23 | não |
| Cokenet | 12 | não |
| Neutraliza | 11 | não |
| Segmentada Mod | 10 | **sim** |
| Segmentada Mini | 9 | **sim** |
| Virtual | 9 | não |

As **19 segmentadas** (131 132 133 231 232 233 234 411 421 511 512 513 514 515 A11 A12 G11 P11 R11) são
exatamente as 19 da **planilha de segmentação do front** (`frontend/js/caderno_planilha_cv.js`, `escoposRota`),
sem nenhuma rota só de um lado e sem nenhuma com valor diferente. O **gerador não lê a planilha** (quem decide os
cartões é o front); quem compara as duas listas é a seção E20a.

A segmentação é resolvida **uma vez por rodada**, sob lock, e o mesmo objeto serve à carga do payload e à do
online — inclusive na rodada **só-online**. Se essa consulta falhar, a `VOLUME_CLIENTE_ITENS` fica fora com aviso
e o `volumeCliente` também, sem mexer no resto do `itensCaderno`.

#### Contas: as mesmas de hoje

- **Meta** = `META_NEG` do cliente x agrupador do item, a mesma medida do `VOLUME_CLIENTE` dos macros (somada em
  qualquer `NF_STATUS`, que é onde a linha 'Meta NEG' vive).
- **Real** = `FX_VOL_PADRAO_FAT` com os status do Vol Real, sem NF cancelada e sem os pedidos online, pela **rota
  do cliente** (`CD_ROTA_Clien`) — a mesma regra e a mesma rota da `CADERNO_ITENS`.
- Daí a invariante que a E20 confere: **Σ do Vol Real dos clientes de uma rota = o Real daquele item na
  `CADERNO_ITENS`**, e Σ da Meta NEG <= `META_VOLUME` da rota (a parte distribuída da meta).
- **Online**: o número por cliente é o mesmo `volume` por rota, só desagregado.

#### Consultas e falha

Uma consulta **própria** para o payload (rota x cliente x agrupador x `NF_STATUS`, com as duas medidas, filtrada
pelas rotas segmentadas no `$filter`) — a `caderno_itens.consulta_vol_real` não serve: ela não tem `CD_CLIENTE` e
cobre as 247 rotas. E **nenhuma consulta nova para o online**: a consulta dos itens já traz o `CD_CLIENTE` no
groupby (a cobertura precisa de clientes distintos) e agora o volume por cliente é guardado **nas rotas
segmentadas**. Nenhum `$select`/`$filter` existente muda.

Thread daemon com limite próprio (`M.VOLUME_CLIENTE_ITENS_LIMITE_S`, 90 s). Falha, estouro de tempo, valor não
finito ou negativo = a chave fica **fora** com aviso no log e a rodada segue. A validação **só avisa** (Σ do Real
dos clientes diferente do Real do item na `CADERNO_ITENS` acima de 0,5 cx, rota fora do payload, cliente com dado
em item que a rota não tem, cliente fora do `CLIENT_ROSTER`, Σ do online diferente do volume da rota).

#### Como ler a seção E20

Com rede, depois da E19: **E20a** as rotas por valor do campo, com a comparação contra a planilha do front;
**E20b** a consulta nova (linhas e tempo) e, por rota e por item, Σ do Real dos clientes x o Real do item na fonte
(resíduo) e Σ da Meta NEG x a `META_VOLUME` da rota (em %); **E20c** Σ do online por cliente x o `volume` da rota;
**E20d** o que a chave vai trazer e o peso. Sem rede, dos arquivos gerados (`--e20 DIR/payload.json`, que também
roda junto da `--e11`): a chave gravada x a consulta direta, as rotas segmentadas que ficaram fora, cliente fora do
roster e o peso das duas chaves. Só itens, totais, contagens e códigos de rota — **nunca** nome ou código de
cliente.

#### Medido com dado real (10/12/2026, dia útil 7 de 22)

- A chave pesa **+119,7 KB** no payload (7,44 -> 7,56 MB; limite de atenção 8 MB): **19 rotas, 592 clientes e
  8.511 pares** (14,4 por cliente, de 16 itens). O `volumeCliente` pesa **+2,4 KB** no `online.json` (8 rotas e 15
  clientes às 10:22 — de manhã quase ninguém pediu ainda).
- **A invariante fecha**: a Σ do Vol Real dos clientes é o Real do item na `CADERNO_ITENS` nas 19 rotas x 16 itens,
  com resíduo máximo de 0,11 cx (só arredondamento: conferido contra a resposta crua do Datasphere, 203,0760 cx em
  512/Artd Ko nos dois lados). O único aviso da validação na rodada real é legítimo: 3 clientes da A11 estão fora
  do `CLIENT_ROSTER` da rota (transferidos ou desativados com venda no mês — o dado é real e entra).
- Caso para conferir no SAC (gerência AT, as duas rotas segmentadas dela), com os totais da rota:

  | rota | item | clientes | Σ Meta NEG | Σ Real dos clientes | Real na `CADERNO_ITENS` | `META_VOLUME` da rota |
  |---|---|---|---|---|---|---|
  | A11 | Sucos | 18 | 1.366,2 | 230,7 | 230,6 | 1.559,5 |
  | A11 | Powerade | 17 | 265,6 | 64,7 | 64,7 | 279,2 |
  | A12 | Sucos | 19 | 2.973,5 | 496,4 | 496,5 | 2.780,5 |
  | A12 | Powerade | 19 | 572,1 | 88,0 | 88,0 | 558,5 |
- O peso é pequeno justamente porque são **só as 19 rotas**: a estimativa de ~1,5-2,5 MB registrada no PR da
  `COBERTOS_CADERNO` era para as 247.
- A consulta por cliente levou **33,7 s** e a da segmentação **21,4 s**, em paralelo com as do mês (espera 0,0 s);
  o `gerar.py` completo foi de **166 s (main)** para **143 s (branch)**.
- Em três rodadas seguidas o Datasphere mostrou a instabilidade já conhecida: numa delas as consultas da
  `CADERNO_ITENS` passaram dos 90 s (90,0 s contra 88,8 s na main, que já roda no limite) e a chave dela saiu do
  payload com aviso; em outra o próprio modelo devolveu **HTTP 500** na consulta de vendas do painel e a rodada
  parou sem gravar. Nenhuma das duas depende desta etapa (a 3ª rodada, a completa, fechou os itens em 67,1 s), mas
  a `CADERNO_ITENS` roda perto do limite dela e vale a pena olhar isso num PR próprio.

### Arquivos por gerência (`frontend/data/gc/`; seção E21)

**Etapa A de 14/12/2026 (KO)** grava os arquivos; **Etapa B (mesmo dia)** faz o front lê-los nos perfis Gerência,
Supervisão e Rota, com volta automática para o completo (ver "O front lê o arquivo da sua gerência", abaixo).
Diretoria, Back Office (e o Caderno) e a tela de entrada seguem no completo.

**Por quê.** Toda pessoa baixa hoje o payload inteiro a cada rodada — 7,3 MB, **1,8 MB compactados na rede** —,
inclusive quem só vê uma rota. Com as outras gerências liberadas e janeiro sem ninguém de manutenção, o tráfego
pode passar do limite flexível do GitHub Pages (100 GB/mês) e o site ser limitado. Medido em 14/12/2026: quem entra
por uma gerência baixa **no máximo 222 KB** compactados (a AT, 16 KB) em vez de 1,8 MB.

**Os arquivos.** Um por opção da tela de entrada, na subpasta `gc/` do destino do `gerar.py`:

| | |
|---|---|
| gerências sozinhas (8) | `payload_AN.json` `payload_AP.json` `payload_AT.json` `payload_G1.json` `payload_G2.json` `payload_G3.json` `payload_RV.json` `payload_SL.json` |
| pares que o Datasphere junta (4) | `payload_PA-DI.json` `payload_GU-PO.json` `payload_IT-MO.json` `payload_UR-RI.json` |
| o online de cada uma | `online_AN.json` … `online_UR-RI.json` |
| índice da entrada | `indice.json` |

O `+` da chave do grupo vira `-` no nome. A lista sai das tabelas que já existem — `M.GC_NOMES` (as 16 na ordem do
painel) e `M.GC_GRUPOS`, que **espelha `CONFIG.GC_GRUPOS`** do `frontend/js/config.js` (um teste lê o config.js e
falha se divergirem). Gerência sem dados não ganha arquivo, e o arquivo antigo dela é apagado na gravação.

**Mesma forma do completo, só filtrada.** Cada arquivo tem as MESMAS chaves, na MESMA ordem, com a mesma forma:
é uma cópia filtrada do payload que o gerador acabou de montar e validar. **Nenhum número é recalculado** — a
conferência roda o `NUCLEO.agrega` do próprio front nos dois lados e exige resíduo 0,000.

**O filtro decide pela FORMA, nunca por uma lista de nomes** (`backend/gerador/por_gerencia.py`, `classe()`):

| classe | o que é | no arquivo |
|---|---|---|
| `rota` | dicionário cujas chaves são TODAS rotas do payload (`CLIENT_ROSTER`, `COBERTOS`, `VOLUME_CLIENTE`, `SEM_COMPRA_MES`, `COBERTOS_CADERNO`, `rotas`/`clientes`/`volume` do online…) | só as rotas das gerências do arquivo |
| `gerencia` | chaves todas siglas de gerência (`DATA`, `GERENTE_NOMES`) | só as siglas do arquivo |
| `supervisao` | chaves todas supervisões do payload (`NOME_SUPERVISOR`) | só as supervisões das gerências do arquivo |
| `aninhada` | não é nenhuma das três e tem valor dicionário (`MES_ANTERIOR`, `PRE_VENDA`, `MES_ANT_CHEIO`, `CADERNO_ITENS`, `CADERNO_CLIENTES`, `VOLUME_CLIENTE_ITENS`, `VISITAS_DIA`, `itensCaderno`) | cada valor filtrado pela mesma regra, chaves iguais: o `ROTAS` filtra e o `IND_*`, `DATA` e rótulos ficam iguais |
| `global` | o resto: listas, números, textos, dicionário vazio ou de valores simples (`MES_LABEL`, `LABELS`, `GROUPS`, `SEGS`, `DIAS`, `GC_ATIVAS`, `NEUTRALIZA_ROTAS`, `VIRTUAIS_ROTAS`, `EVENTUAIS_ROTAS`, `FECHAMENTO`…) | copiado como está |

As rotas de cada arquivo saem de `DATA[gc]`, que **já traz** as Neutraliza, as virtuais e a oculta `<GC>-EV` de cada
gerência: nenhuma lista nova. `GC_ATIVAS`, `GC_NOMES` e as listas de rotas especiais ficam inteiras (são pequenas e
o front as usa para rótulos). `GC_NOMES` é a **única** entrada da tabela `EXCECOES` (chave → classe forçada +
motivo): pela forma ela seria filtrada, mas o front lista as 16 gerências na entrada.

**Teste-guarda** (`backend/tests/test_por_gerencia.py`, `TestGuarda`) — é a regra para quem acrescentar uma chave
nova ao payload no futuro. Toda chave de topo do payload e do online tem de cair numa das classes acima, e:

- **(G1)** chave que mistura DOIS universos (uma chave que é rota e outra que é sigla) levanta `FormaDesconhecida`
  na hora, dizendo o nome da chave e o que fazer;
- **(G2)** chave `global` acima de 50 KB — que seria copiada inteira em cada um dos 12 arquivos — **faz o teste
  falhar**, pedindo que se acerte a forma ou se declare a exceção com o motivo.

Resíduo de uma classe só (uma chave por rota com uma chave que não é rota nenhuma) **não derruba nada**: vale a
classe, o resíduo fica fora de todos os arquivos e sai um aviso (`residuos()`). Em 14/12/2026 não há nenhum: as 246
rotas de todas as chaves por rota estão na árvore `DATA` (a 551, que só existe na lista `NEUTRALIZA_ROTAS`, não tem
dado em chave nenhuma).

**O `indice.json`** (16,4 KB; 6,4 KB compactados) é o que a tela de entrada precisa **antes** de saber a gerência —
ela não pode baixar os 12 arquivos:

| chave | o que é |
|---|---|
| `VERSAO` | 1 (formato deste arquivo) |
| `updatedAt` | o carimbo do `online.json` da rodada (o payload não tem hora) |
| `MES_LABEL`, `FECHAMENTO`, `DIA_HOJE`, `DIA_ONTEM`, `TOTAL_DIAS_UTEIS`, `PACE_ONTEM_PCT`, `DIA_SEMANA`, `DATA_ONTEM`, `DIA_ONTEM_NOME` | iguais aos do payload |
| `GC_NOMES`, `GC_ATIVAS` | as 16 na ordem do painel e as que têm dados (`opcoesGc`, `temDados`) |
| `DATA` | a árvore gerência → supervisão → **lista de rotas**, sem clientes (`svsDaEntrada`, `rotasDaEntrada`, `svsVisiveis`, `rotasNormais`) |
| `NOME_SUPERVISOR` | inteira: o rótulo "SV.G1.1 · Ana" e a regra de supervisão oculta (`svNoPainel`, `svExcluido`) |
| `CONSULTOR` | `{rota: nome}`, para "Rota 111 · Thiago" na 2ª etapa do perfil Rota |
| `NEUTRALIZA_ROTAS`, `VIRTUAIS_ROTAS`, `EVENTUAIS_ROTAS`, `OCULTAS`, `GC_SEM_OCULTAS` | o que a entrada esconde (`rotaNoPainel`, `ehVirtual`, `ehOculta`) |
| `ARQUIVOS` | por opção: `{gerencias, payload: {arquivo, bytes, sha256}, online: {arquivo, bytes, sha256}}` |
| `COMPLETO` | o mesmo `{arquivo, bytes, sha256}` do `payload.json` e do `online.json` completos |

Os hashes são o que a Etapa B usa para saber se o arquivo da gerência é **da mesma rodada** do completo.

**Gravação** (`por_gerencia.gravar`, chamada no fim do `gerar.py`): sai do MESMO payload e online da rodada, depois
da validação e da gravação do completo. Se a validação reprovar, **nada** é gravado (nem o completo nem os por
gerência), como hoje. Só regrava o que mudou (a regra de sempre, JSON compacto e determinístico — remontando os
arquivos duas vezes saem os mesmos bytes).

- `--so-online`: os `payload_*` são remontados do payload **publicado** (saem iguais, e nenhum é regravado) e só os
  12 `online_*` e o `indice.json` mudam. Medido: 13 de 25 arquivos.
- Janela de recarga (`online.manter_publicado`): os `online_*.json` publicados **ficam** e o índice continua com o
  hash deles.
- `--rota`: não gera nada por gerência.
- **Falha ao montar ou gravar = aviso no log e a rodada segue com o completo** (o front da Etapa B volta para ele).
  Nunca derruba a rodada.

#### O `indice.json` é o selo do conjunto

Ajuste de 14/12/2026, pensado para janeiro, quando ninguém vai olhar o log. Sem ele, uma falha na etapa por
gerência deixaria os `gc/*.json` da rodada ANTERIOR no ar, com o índice antigo, e quem entrasse por gerência veria
dado velho sem nenhum aviso.

O `indice.json` é gravado **por último**: só depois de todos os `payload_*`/`online_*` desta rodada estarem no
disco e de a conferência não achar **divergência**. São divergências (`validacao.validar_por_gerencia`, que devolve
`(divergências, avisos)` e nunca reprova a rodada):

| conta como divergência (tira o selo) | é só aviso (o selo fica) |
|---|---|
| a união das rotas dos arquivos não é a do payload | arquivo por gerência maior que o completo |
| a mesma rota em dois arquivos | chave `global` grande (guarda G2) |
| sha256 ou bytes do índice diferentes do arquivo gravado | dado de rota fora da árvore `DATA` (`residuos`) |
| opção com dados sem o arquivo gravado | |

**Qualquer falha apaga o `indice.json`** — divergência, exceção ao montar (guarda G1, chave nova de forma ambígua)
ou erro de gravação. Quem apaga é `por_gerencia.remover_indice`, chamada no próprio `gravar()` e também no
`except` do `gerar.py`, e o log diz: `gc/indice.json removido: o painel usa o arquivo completo até a próxima
rodada boa`. Os `payload_*`/`online_*` podem ficar onde estão (velhos ou pela metade): **sem o selo o front da
Etapa B não usa a pasta**. A rodada segue e os arquivos completos são gravados normalmente.

A regra vale igual no `--so-online`: o índice só é regravado se os `online_*` desta rodada e os `payload_*`
publicados batem com os hashes que ele carimba; senão, é apagado. Na janela de recarga nada muda (os `online_*`
publicados ficam e o índice segue com o hash deles). O `git add frontend/data/gc` do `atualizar-dados.yml`
registra a remoção — um arquivo apagado entra no commit como `D` (conferido numa pasta de teste).

A rodada boa seguinte põe o selo de volta sozinha, sem nenhuma intervenção.

No `.github/workflows/atualizar-dados.yml` o `git add` do passo "Commit dos dados" inclui `frontend/data/gc` quando
a pasta existe — a única linha do workflow que mudou.

**Como conferir (seção E21, sem rede)**: `python scripts/conferir_tendencia.py --e21 DIR --saida DIR_REL`, com
`DIR` = a pasta do `--saida` do `gerar.py` (com `payload.json`, `online.json` e `gc/`). Ela também roda junto da
`--e11`, então o workflow **Conferir tendência** já a traz no artifact. A seção mostra a classe de cada chave e as
guardas (E21a), cada arquivo contra o completo — chaves e ordem, o JSON de **cada rota**, as chaves globais, tamanho
bruto e compactado (E21b) —, a união das rotas (E21c), os cards da Etapa B pelo `NUCLEO.agrega` do front (E21d), o
índice, os hashes e o tempo (E21e) e o veredito (E21f). Foi pedida como "E20"; a E20 já existia aqui, do
`VOLUME_CLIENTE_ITENS`.

**Medido em 14/12/2026** (payload de 7,33 MB, 246 rotas em 16 gerências):

| arquivo | gerências | rotas | payload KB | online KB | KB compactados (os dois) |
|---|---|---|---|---|---|
| `AN` | AN | 26 | 644 | 54 | 177 |
| `AP` | AP | 20 | 804 | 66 | 223 |
| `AT` | AT | 3 | 54 | 2 | 16 |
| `G1` | G1 | 19 | 729 | 57 | 198 |
| `G2` | G2 | 19 | 714 | 48 | 189 |
| `G3` | G3 | 16 | 527 | 43 | 150 |
| `PA+DI` | PA, DI | 28 | 861 | 82 | 241 |
| `RV` | RV | 16 | 463 | 42 | 129 |
| `SL` | SL | 14 | 435 | 38 | 119 |
| `GU+PO` | GU, PO | 26 | 697 | 71 | 193 |
| `IT+MO` | IT, MO | 29 | 694 | 61 | 191 |
| `UR+RI` | UR, RI | 30 | 786 | 78 | 218 |

- Completo: 7.330 KB (**1.785 KB** compactados) + online 636 KB; pasta `gc/` inteira 7,86 MB.
- A etapa custou **0,7 s** num `gerar.py` de **112 s** (montagem + serialização dos 24 arquivos: 0,25 s).
- `payload.json`, `online.json` e `fechamentos.json` saem **byte a byte** iguais aos da main (`--gravar-cache` na
  branch e `--replay` da mesma pasta nos dois lados; o `online.json` só difere no `updatedAt`, que é o relógio).
- Conferência com dado real: **sem divergências** — 384 células (gerência × indicador) do `NUCLEO.agrega` iguais,
  246 rotas na união sem rota repetida, e todos os sha256 do índice conferindo.

#### O front lê o arquivo da sua gerência (Etapa B)

Só front (`frontend/js/app.js`, seção "arquivo por gerência"; `main.js`; `config.js` com `GC_DIR: 'gc/'` e
`GC_INDICE: 'indice.json'`). **Nenhum número, texto ou layout muda**: para o mesmo dado, a tela de cada perfil com o
arquivo por gerência é a mesma do completo.

**Quem lê o quê.**

| quem | arquivos |
|---|---|
| Gerência (gerência sozinha ou grupo, como `IT+MO`), Supervisão e Rota, **depois de entrar** | `gc/indice.json` + `gc/payload_<opção>.json` + `gc/online_<opção>.json` |
| Supervisão e Rota | a opção cujo `ARQUIVOS[*].gerencias` tem a gerência delas (pelo índice; nenhuma tabela no front): a Supervisão da PA lê `payload_PA-DI.json` |
| tela de entrada, Diretoria, Back Office (e o Caderno), link `?resumo=` | `payload.json` + `online.json` (os completos, como antes) |
| BAND da Gerência na Executiva (soma as 16) | os completos, carregados ao ligar o BAND (abaixo) |

- **Com acesso guardado** (recarregar a página no mesmo dia de trabalho), o painel já abre com os arquivos da opção,
  **sem baixar o completo**.
- **Entrando pela caixa**, o completo já está carregado (a entrada o usa) e a troca para o arquivo da opção acontece
  na **próxima carga do payload** (rodada nova, a cada 15 min, ou ao voltar para a aba depois disso), sem baixar de
  novo na hora. Até lá o online também vem do completo.
- `recarregaPayload` e `puxaOnline` seguem no mesmo ritmo e com o mesmo ETag de antes, com os arquivos da opção; o
  **índice é revalidado a cada carga do payload**, não a cada online.
- **↻ / "Atualizar"** recarrega os arquivos EM USO: os da opção e o índice, ou os completos. Se os da opção falharem,
  baixa os completos (é para eles que o painel volta ao recarregar), sem a mensagem "Sem conexão".

**Volta para o completo (a regra de ouro: nunca quebrar, nunca dado velho).** O painel usa os completos, com um
`console.warn` ("Arquivo por gerência: ...; usando o arquivo completo.") e nada na tela, quando: não há
`gc/indice.json` (404 ou erro — é o selo: a rodada que falhou na etapa por gerência o apaga), o índice não traz a
opção, o `payload_<opção>.json` falha (HTTP ≠ 200 ou JSON inválido) ou não tem a gerência do acesso em `DATA`, ou o
acesso não vale no arquivo da opção (o `validaAcesso`) — aí o completo decide, como sempre. Se só o
`online_<opção>.json` falhar, o online vem do completo. A volta vale **até a próxima carga do payload**, que tenta o
arquivo da opção de novo (o selo que volta põe tudo de volta sozinho).

**Trocar de perfil.** A casa (a entrada lista as 16 gerências) e a entrada como Diretoria ou Back Office desenham com
o COMPLETO: se o payload em memória é o de uma gerência, a tela de carga (`#carga`) cobre a espera pelo completo
(`voltaAoCompleto`). Entrar como Gerência, Supervisão ou Rota de outra gerência = o arquivo da opção nova, na próxima
carga do payload.

**BAND da Gerência.** O botão BAND do escopo do nível acima (Executiva) soma as 16 gerências: ao ligá-lo, o painel
carrega o payload e o online completos e só então desenha (enquanto carrega, o botão fica com `aria-busy`; se o completo
falhar, fica na GC). As cargas do payload com o BAND ligado continuam no completo. Ao voltar para a GC, a tela é
desenhada na hora (o completo tem a gerência inteira: é a mesma tela) e o arquivo da opção volta em seguida. A
Supervisão com "GC" fica no arquivo da opção (a gerência está nele).

**O que mais leria outra gerência** (o Passo 0 do PR da Etapa B): só o BAND. Os outros pontos que listam gerências
(`todasGcs`, `gcsComDados`, a Diretoria das Análises, o "puxa a média" entre gerências, as Prioridades e o Resumo da
Diretoria, o Painel de Ritmo da BAND) só existem na Diretoria ou no BAND; a busca de cliente, as Análises da Gerência e
da Supervisão, o Resumo, o Painel de Ritmo, as Prioridades, a Prêmia Band e a Evolução da Gerência, da Supervisão e da
Rota leem só as rotas do escopo do acesso, que estão no arquivo da opção. O único detalhe fora da tela é o `<select
id="fgc">` ESCONDIDO da Gerência sozinha, que lista as 16 e marca as outras como "sem dados" (nenhum perfil o vê nem o
usa).

**Rede (dado real de 14/12/2026, KB compactados com gzip; abertura com acesso guardado = uma rodada nova)**:

| perfil | antes (completo) | depois |
|---|---|---|
| Gerência G2 / Supervisão e Rota da G2 | 1.972 KB | 200 KB (índice 6 + payload 187 + online 15) |
| Gerência AT / Rota da AT | 1.972 KB | 23 KB |
| Gerência IT+MO | 1.972 KB | 202 KB |
| Supervisão da PA (arquivo PA-DI) | 1.972 KB | 252 KB |
| Diretoria, Back Office | 1.972 KB | 1.972 KB (igual) |

O online a cada 5 min: 169 KB (completo) contra 15 KB (G2). **Custo da entrada no completo** (decisão desta etapa):
quem entra pela caixa baixa o completo uma vez por dia de trabalho (o acesso guardado vale até as 05:00), cerca de
2,0 MB + até 3 onlines completos (~0,5 MB) até a próxima carga do payload, ou seja ~2,5 MB por pessoa por dia, contra
~95 MB por dia de quem fica com o painel aberto o dia inteiro no completo (48 rodadas). Usar o `indice.json` na entrada
fica para depois, se o tráfego pedir.

**Testes.** Parte GC do `front.test.js` (Gerência, grupo, Supervisão e Rota guardados com só os arquivos da opção e
a mesma tela do completo; Diretoria e `?resumo=` no completo; os 6 casos de volta; o índice que some e volta; o BAND;
a troca de perfil; o ↻). O `before()` grava a pasta `gc/` ao lado de cada conjunto de dados com o próprio
`gerador.por_gerencia.gravar` (`frontend/tests/por_gerencia_teste.py`); `GC_TESTE=0` roda a suíte inteira **sem** a
pasta (todos os testes antigos passam nas duas). No `abre()`: `nega` (caminhos servidos com 404), `avisos` (os
`console.warn`), a troca de `/data/online.json`/`/data/payload.json` vale também para o arquivo por gerência que o
substitui, e o 404 de `data/gc/` não conta como erro do painel (é o caminho de volta).

### ARTD 3 SKUS pelo agrupador da META e o aceite contra o SAC (seção E22)

A seção é **genérica sobre a `M.REAL_ITEM_CADERNO`**: nenhum nome de item no código dela, então um item novo na
tabela entra aqui sozinho. A regra e as medições estão em "Itens da planilha de segmentação", acima.

**Com rede** (`real_itens_conferencia`, depois da E20), para cada item da tabela:

- **E22a** — as medidas "1 e 0" do `$metadata` (as colunas `FX_COBERTURA*`), **todas medidas no mesmo filtro da
  META**, com o número de clientes distintos > 0 na BAND e por gerência e quais delas o gerador usa; aponta as
  candidatas cujo resultado difere da do mês (as outras são de outra janela: ontem, geral, auxiliar).
- **E22b** — os valores da dimensão da regra que contêm o radical do agrupador e os `CD_PRODUTO_Produto` de cada
  lado (agrupador da meta, agrupador de produto da planilha e agrupador de produto do card do painel), com o que
  há em comum: o que separa as duas contas tem de ser só o limiar.
- **E22c** — por gerência e BAND: Meta x Real pela regra x Real sem o limiar x Real pelo agrupador de PRODUTO (a
  conta de antes) x o Real do card do painel, com o online de hoje, as rotas ocultas das EV* e as rotas em que as
  duas contas divergem.

Grava `e22_real_itens.json` (por rota: meta, Real e online) ao lado do relatório, para a parte sem rede.

**Sem rede** (`python scripts/conferir_tendencia.py --e22 DIR/payload.json --saida DIR_REL`, que também roda junto
da `--e11`; lê o `online.json` ao lado):

- a chave `CADERNO_ITENS` gravada e o `itensCaderno` do `online.json` x a consulta direta da E22c, com o resíduo
  por gerência (**esperado 0**: os dois saem da mesma agregação), as rotas com diferença e as rotas ocultas das
  EV* dos dois lados;
- o **aceite opcional** contra o export do SAC do item.

#### A tela do SAC do ARTD 3 SKUS (`artd3_AAAA_MM_DD.csv`)

O arquivo fica em `backend/conferencia/sac/` e é o **export do SAC como ele sai** — vírgula, aspas, BOM, célula
vazia = 0 e apêndice no fim. **Não mexer nele** (ao contrário do `itens_*.csv`, que é digitado à mão). Cabeçalho e
duas linhas de exemplo:

```
Nivel,Nome,Superior,Meta C Artd Ko 4 Skus,Real C Artd Ko 4 Skus,Hoje C Artd Ko 4 Skus,Dif C Artd Ko 4 Skus
Rota,131,Gc. G1,10,0,,-10
Supervisão,Sv. An. 1,Gc. An,28,3,,-25
```

O aceite lê só as linhas `Rota` (Nome = o código da rota) e `Supervisão` (Nome 'Sv. An. 1' -> `SV.AN.1`); o
`Superior` é a gerência ('Gc. G1', 'Gc. Gu_Po') e serve só de contexto — a gerência de cada rota vem do payload.

- **por rota**: Meta e Real da chave x o SAC, **tolerância 0 cliente**, OK/DIVERGE célula a célula;
- **por supervisão**: a soma das rotas do payload daquela supervisão x a linha do SAC (o export soma a supervisão
  **inteira** e as linhas `Rota` dele podem ser só uma amostra: a tabela diz quantas das rotas da chave aparecem
  lá);
- a coluna **`Hoje`** (o online) só é conferida se tiver algum valor; vazia em todas as linhas = "export sem
  online, online não conferido";
- as rotas da chave **com o item e fora do export** saem com a quantidade e a soma de Meta e Real.

Sem o arquivo do dia: "sem tela do SAC para o Artd 3 SKUs nesta data" — a seção não quebra e nada mais muda.

Só itens, contagens, totais e códigos de rota, supervisão e gerência: **nunca nome nem código de cliente** (a
Parte `TestConferirE22` prova varrendo os PVs e os nomes do payload no texto do relatório).

## Quando o modelo do Datasphere mudar

1. Rode `python scripts/descobrir.py` e abra `backend/saida/descoberta/relatorio.md`.
2. Ajuste nomes de coluna, apelidos de agrupador ou filtros em `backend/gerador/mapeamento.py`.
3. Rode os testes e `gerar.py --rota 111 --forcar` para comparar com o painel.

## Segurança

- Nunca versione `backend/.env`. As credenciais ficam só em Secrets no GitHub.
- O secret do OAuth Client circulou em texto: peça a rotação no Datasphere e
  atualize o Secret `DATASPHERE_CLIENT_SECRET`.
- O repositório é público: `payload.json` contém nomes e códigos de clientes.
- A entrada com perfis (Diretoria, Gerência, Supervisão, Rota e Back Office, por seleção, sem usuário; as senhas da
  Diretoria e a do Back Office só com os hashes em `config.js`) é só organização interna, não protege os dados:
  quem tiver o endereço de `frontend/data/*.json` lê tudo.
- As senhas do painel (as duas da Diretoria e a do Back Office) não podem aparecer em texto em nenhum arquivo (nem em
  teste, comentário ou expressão regular).
  Quem confere é o teste-guarda da Parte AO (`node --test frontend/tests/front.test.js`, roda sem navegador): ele varre
  `frontend/js/` e `frontend/tests/` pelo hash e aponta só o arquivo e a linha. Ver "Senha da Diretoria".
