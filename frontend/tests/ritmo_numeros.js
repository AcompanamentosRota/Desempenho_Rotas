/* Painel de Ritmo nos "antes x depois" contra fronts de antes de 22/12/2026: o desenho da página mudou (só o % em cada
   item, cabeçalho novo), os números não. LE_RITMO roda na página e devolve, do modelo (montaRitmo), só o que tem de
   continuar igual: as páginas, as colunas com as rotas delas, o % (ou o N da Venda Zero) com a cor e as contagens. */
const LE_RITMO = () => {
  const e = RT.escopoRitmo();
  if(!e) return null;
  const m = montaRitmo(P, e), cel = c => c && [c.ok, c.seta + c.valor];
  return JSON.stringify([m.nome, m.paginas.map(pg => [pg.nivel, pg.gc, pg.sv, pg.colunas.map(c =>
    [c.codigo, c.nome, c.rotas, !!c.foco, c.vol.map(cel), c.cob.map(cel), c.contaVol, c.contaCob])])]);
};

module.exports = {LE_RITMO};
