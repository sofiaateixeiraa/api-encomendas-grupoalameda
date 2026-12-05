// PS-04 · Controlo de acesso às encomendas
// Ameaça: consultar a encomenda de outro utilizador sabendo o seu ID.
//
// Cenário (src/db.js): a Ana tem id 1 e é dona da encomenda 101.
// A encomenda 103 é do Rui (id 2). A encomenda 999 não existe.

const { test } = require("node:test");
const assert = require("node:assert");
const { arrancarApi, tokenPara, pedir } = require("./apoio");

const ANA = { sub: 1, perfil: "cliente" };

test("PS-04 regra 1: a Ana não consegue ver a encomenda 103 do Rui", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const r = await pedir(api.url, "/encomendas/103", { token: tokenPara(api.config, ANA) });

  assert.ok([403, 404].includes(r.estado), `devolveu ${r.estado}: ${r.texto}`);
  assert.ok(!/310|paga|utilizadorId/.test(r.texto), "a resposta de acesso negado traz dados da encomenda");
});

test("PS-04 regra 1: a Ana continua a ver a sua encomenda 101", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const r = await pedir(api.url, "/encomendas/101", { token: tokenPara(api.config, ANA) });

  assert.strictEqual(r.estado, 200);
  assert.strictEqual(r.json.id, 101);
  assert.strictEqual(r.json.utilizadorId, 1);
});

test("PS-04 regra 2: encomenda de outro e encomenda inexistente têm a mesma resposta", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);
  const token = tokenPara(api.config, ANA);

  const deOutro = await pedir(api.url, "/encomendas/103", { token });
  const inexistente = await pedir(api.url, "/encomendas/999", { token });

  assert.strictEqual(deOutro.estado, inexistente.estado, "o código de estado revela que a encomenda existe");
  assert.strictEqual(deOutro.texto, inexistente.texto, "o corpo da resposta revela que a encomenda existe");
});

test("PS-04: a listagem /encomendas só traz encomendas da própria pessoa", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const r = await pedir(api.url, "/encomendas", { token: tokenPara(api.config, ANA) });

  assert.strictEqual(r.estado, 200);
  assert.ok(r.json.every((e) => e.utilizadorId === 1), "a listagem traz encomendas de outros utilizadores");
});
