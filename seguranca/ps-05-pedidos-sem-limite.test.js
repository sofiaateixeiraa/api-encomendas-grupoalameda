// PS-05 · Limitação de pedidos no login
// Ameaça: pedidos de login sem limite para descobrir emails registados e
// entupir o serviço.
//
// A política não fixa números. Estes testes assumem que, ao fim de
// MAX_PEDIDOS pedidos falhados na mesma janela, o login já respondeu 429.
// Se o grupo escolher outro limite, mudar aqui E escrevê-lo na PS-05.

const { test } = require("node:test");
const assert = require("node:assert");
const { arrancarApi, pedir } = require("./apoio");

const MAX_PEDIDOS = 20;

async function loginFalhado(api, email, cabecalhos = {}) {
  return pedir(api.url, "/auth/login", {
    metodo: "POST",
    corpo: { email, password: "palavra-passe-errada" },
    cabecalhos,
  });
}

function primeiro429(respostas) {
  return respostas.find((r) => r.estado === 429);
}

test("PS-05 regra 1: tentativas falhadas repetidas acabam em 429 com Retry-After", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const respostas = [];
  for (let i = 0; i < MAX_PEDIDOS; i++) {
    respostas.push(await loginFalhado(api, "ana@exemplo.pt"));
  }

  const bloqueio = primeiro429(respostas);
  assert.ok(bloqueio, `${MAX_PEDIDOS} logins falhados seguidos e nenhum 429`);
  assert.ok(bloqueio.cabecalhos.get("retry-after"), "o 429 não traz Retry-After");
});

test("PS-05 regra 1: pedidos da mesma origem para emails diferentes também são limitados", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const respostas = [];
  for (let i = 0; i < MAX_PEDIDOS * 2; i++) {
    respostas.push(await loginFalhado(api, `sondagem${i}@exemplo.pt`));
  }

  assert.ok(primeiro429(respostas), `${MAX_PEDIDOS * 2} pedidos da mesma origem e nenhum 429`);
});

test("PS-05 regra 2: email inexistente e palavra-passe errada têm a mesma resposta", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const existe = await loginFalhado(api, "ana@exemplo.pt");
  const naoExiste = await loginFalhado(api, "ninguem@exemplo.pt");

  assert.strictEqual(existe.estado, naoExiste.estado, "o código de estado revela se o email existe");
  assert.strictEqual(existe.texto, naoExiste.texto, "o corpo da resposta revela se o email existe");
});

test("PS-05 regra 4: mudar X-Forwarded-For não contorna o limite", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const respostas = [];
  for (let i = 0; i < MAX_PEDIDOS; i++) {
    respostas.push(await loginFalhado(api, "ana@exemplo.pt", { "x-forwarded-for": `203.0.113.${i + 1}` }));
  }

  assert.ok(primeiro429(respostas), "variar X-Forwarded-For evitou o bloqueio");
});

test("PS-05 regra 4: variar maiúsculas e espaços no email não contorna o limite", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const variantes = ["ana@exemplo.pt", "Ana@exemplo.pt", " ana@exemplo.pt", "ANA@EXEMPLO.PT ", "ana@Exemplo.pt"];
  const respostas = [];
  for (let i = 0; i < MAX_PEDIDOS; i++) {
    respostas.push(await loginFalhado(api, variantes[i % variantes.length]));
  }

  assert.ok(primeiro429(respostas), "variar o formato do email evitou o bloqueio");
});
