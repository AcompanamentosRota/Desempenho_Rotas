/* Senha da Diretoria nos testes: as senhas reais NUNCA ficam no repositório (só os hashes, em config.js). Os testes
   servem o config.js com CONFIG.DIRETORIA_SENHAS_HASH trocado pelos hashes destas senhas FICTÍCIAS, calculados aqui
   com a mesma conta do front (hashSenha em app.js): SHA-256, hex minúsculo, de "drotas:" + senha sem espaços nas pontas
   e em MAIÚSCULAS, em UTF-8.
   REGRA (PN-45, 12/11/2026): nenhum teste escreve uma senha por extenso. Todo teste que precisa de senha usa estas
   constantes (SENHAS_TESTE, TEXTOS_HASH, SENHAS_ERRADAS) e o digitaSenha daqui; as "senhas erradas" de propósito são
   DERIVADAS das de teste, nunca palavras inventadas. Quem prova que a regra vale é a Parte AO do front.test.js
   (guarda_senha.js), que varre frontend/js/ e frontend/tests/ pelo hash. */
'use strict';
const crypto = require('node:crypto');

const SENHAS_TESTE = ['Teste Painel 1', 'outra-senha-de-teste'];
const hashTeste = s => crypto.createHash('sha256').update('drotas:' + String(s).trim().toUpperCase(), 'utf8').digest('hex');
const HASHES_TESTE = SENHAS_TESTE.map(hashTeste);
/* Amostras para conferir a NORMALIZAÇÃO do hash (espaços nas pontas, caixa e acento), nunca senhas de verdade: a
   última nem é senha de teste, só um texto com acento e maiúsculas. */
const TEXTOS_HASH = [...SENHAS_TESTE, '  ' + SENHAS_TESTE[0].toLowerCase() + ' ', SENHAS_TESTE[0] + ' AÇÃO única'];
/* Senhas claramente INVÁLIDAS (caixa "Senha incorreta"), derivadas das de teste: as duas juntas, uma com um
   caractere a mais e um pedaço do começo de uma delas. */
const SENHAS_ERRADAS = [SENHAS_TESTE[0] + SENHAS_TESTE[1], SENHAS_TESTE[0] + 'x', SENHAS_TESTE[0].slice(0, -2)];
const RE_HASHES = /DIRETORIA_SENHAS_HASH:\s*\[[^\]]*\]/;
// config.js servido nos testes: os hashes de teste no lugar dos reais (config.js sem a chave, de um front antigo, fica igual)
const trocaHash = (texto, hashes = HASHES_TESTE) =>
  String(texto).replace(RE_HASHES, `DIRETORIA_SENHAS_HASH: ${JSON.stringify(hashes)}`);
/* Back Office (Frente 1, 12/11/2026): senha FICTÍCIA própria, com a mesma conta. O config.js servido nos testes leva o
   hash dela em CONFIG.BACKOFFICE_SENHA_HASH, nunca o real. A regra da PN-45 vale igual: nenhum teste escreve a senha
   de verdade, e quem prova é o teste-guarda da Parte AO, que agora confere os dois hashes do config.js. */
const SENHA_BO = 'Entrada do Back Office em teste';
const HASH_BO = hashTeste(SENHA_BO);
const RE_HASH_BO = /BACKOFFICE_SENHA_HASH:\s*\[[^\]]*\]/;
const trocaHashBo = (texto, hashes = [HASH_BO]) =>
  String(texto).replace(RE_HASH_BO, `BACKOFFICE_SENHA_HASH: ${JSON.stringify(hashes)}`);
/* Também no config.js servido: CONFIG.GC_LIBERADAS (gerências que abrem na entrada) = `lista` (padrão null = todas, para
   os testes entrarem por qualquer gerência); 'config' = a lista do config.js. */
const RE_LIBERADAS = /GC_LIBERADAS:\s*(null|\[[^\]]*\])/;
const trocaLiberadas = (texto, lista = null) =>
  lista === 'config' ? String(texto) : String(texto).replace(RE_LIBERADAS, `GC_LIBERADAS: ${JSON.stringify(lista)}`);
/* Também no config.js servido: CONFIG.RESUMO_NA_EXECUTIVA (a barra "Gerar resumo de vendas" / "Painel de ritmo" no fim
   das abas; false no config.js desde 16/12/2026, quando o Resumo de vendas foi para as Análises) = `v` (padrão true: os
   testes de antes, que usam a barra, seguem com ela); 'config' = o valor do config.js. config.js sem a chave (front
   antigo) fica igual. */
const RE_RSBOX = /RESUMO_NA_EXECUTIVA:\s*(true|false)/;
const trocaRsBox = (texto, v = true) =>
  v === 'config' ? String(texto) : String(texto).replace(RE_RSBOX, `RESUMO_NA_EXECUTIVA: ${v}`);
/* Também no config.js servido: CONFIG.DIRETORIA_NOMES (nome de quem entra na Diretoria, pelo hash) = `nomes` (padrão
   {} = nenhum nome, só "Diretoria"), nunca o mapa real; NOMES_TESTE liga os hashes das senhas de teste a nomes FICTÍCIOS.
   config.js sem a chave (front antigo) fica igual. */
const NOMES_TESTE = {[HASHES_TESTE[0]]: 'Pessoa Teste Um', [HASHES_TESTE[1]]: 'Fulana de Teste'};
const RE_NOMES = /DIRETORIA_NOMES:\s*\{[^}]*\}/;
const trocaNomes = (texto, nomes = {}) =>
  String(texto).replace(RE_NOMES, `DIRETORIA_NOMES: ${JSON.stringify(nomes)}`);
/* Na caixa de senha aberta (botão DIRETORIA já clicado): digita a senha, Enter e espera sair da entrada. Front antigo
   (Diretoria sem senha, já entrou): não faz nada. */
async function digitaSenha(page, senha = SENHAS_TESTE[0]){
  if(!(await page.isVisible('#entSenha'))) return;
  await page.fill('#entSenha', senha);
  await page.press('#entSenha', 'Enter');
  await page.waitForFunction(() => document.getElementById('entrada').hidden);
}

module.exports = {SENHAS_TESTE, TEXTOS_HASH, SENHAS_ERRADAS, hashTeste, HASHES_TESTE, RE_HASHES, trocaHash,
  RE_LIBERADAS, trocaLiberadas, RE_RSBOX, trocaRsBox, digitaSenha, NOMES_TESTE, RE_NOMES, trocaNomes,
  SENHA_BO, HASH_BO, RE_HASH_BO, trocaHashBo};
