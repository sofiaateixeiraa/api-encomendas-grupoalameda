// PS-01 · Autenticação por email
// Ameaça: iniciar sessão só com o email de outra pessoa e obter acesso à conta.
//
// Estes testes devem FALHAR enquanto o login aceitar apenas o email.

const { test } = require("node:test");
const assert = require("node:assert");
const { arrancarApi, pedir } = require("./apoio");

test("PS-01 regra 5: só o email de outra pessoa não dá acesso à conta", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const r = await pedir(api.url, "/auth/login", {
    metodo: "POST",
    corpo: { email: "rui@exemplo.pt" },
  });

  assert.strictEqual(r.estado, 401, `login só com email devolveu ${r.estado}`);
  assert.ok(!r.json || !r.json.token, "login só com email devolveu um token");
});

test("PS-01 regra 1: email certo com palavra-passe errada não dá acesso", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const r = await pedir(api.url, "/auth/login", {
    metodo: "POST",
    corpo: { email: "rui@exemplo.pt", password: "nao-e-a-palavra-passe-do-rui" },
  });

  assert.strictEqual(r.estado, 401, `palavra-passe errada devolveu ${r.estado}`);
  assert.ok(!r.json || !r.json.token, "palavra-passe errada devolveu um token");
});

test("PS-01 regra 3: cada email pertence no máximo a uma conta", async () => {
  const db = require("../src/db");
  const utilizadores = await db.query("SELECT * FROM utilizadores");
  const emails = utilizadores.map((u) => String(u.email).trim().toLowerCase());

  assert.strictEqual(new Set(emails).size, emails.length, "há emails repetidos entre contas");
});
