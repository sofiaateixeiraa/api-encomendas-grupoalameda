// PS-02 · Proteção da chave JWT
// Ameaça: usar a chave JWT exposta para criar tokens e agir como outro
// utilizador, incluindo manipular o `sub`.
//
// A aplicação deve ler a chave de JWT_SECRET. Os testes geram uma chave
// aleatória em cada execução; nenhuma chave fica escrita aqui.
// A regra 2 (chave fora do repositório e do histórico) é verificada pelo
// job de segredos (gitleaks), não por estes testes.

const { test } = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const jwt = require("jsonwebtoken");
const { arrancarApi, tokenPara, pedir, chaveAleatoria } = require("./apoio");

const RAIZ = path.join(__dirname, "..");

// Tenta carregar a configuração num processo à parte, com o ambiente dado.
function carregarConfig(ambiente) {
  const env = { ...process.env, ...ambiente };
  if (ambiente.JWT_SECRET === undefined) delete env.JWT_SECRET;
  return spawnSync(process.execPath, ["-e", "require('./src/config')"], {
    cwd: RAIZ,
    env,
    encoding: "utf8",
  });
}

test("PS-02 regra 1: a aplicação não arranca sem JWT_SECRET", () => {
  const r = carregarConfig({ JWT_SECRET: undefined });
  assert.notStrictEqual(r.status, 0, "a configuração carregou sem chave (está a usar uma chave por omissão)");
});

test("PS-02 regra 1: a aplicação não arranca com JWT_SECRET vazia", () => {
  const r = carregarConfig({ JWT_SECRET: "" });
  assert.notStrictEqual(r.status, 0, "a configuração carregou com a chave vazia");
});

test("PS-02 regra 2: a chave usada é a que vem do ambiente", async (t) => {
  const chave = chaveAleatoria();
  const api = await arrancarApi({ chave });
  t.after(api.fechar);

  // Um token assinado com a chave do ambiente tem de ser aceite...
  const token = jwt.sign({ sub: 1, perfil: "cliente" }, chave, { expiresIn: "1h" });
  const r = await pedir(api.url, "/utilizadores/me", { token });
  assert.strictEqual(r.estado, 200, "token assinado com JWT_SECRET foi recusado: a app usa outra chave");
});

test("PS-02 regra 4: token assinado com outra chave é recusado", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const token = jwt.sign({ sub: 1, perfil: "cliente" }, chaveAleatoria(), { expiresIn: "1h" });
  const r = await pedir(api.url, "/utilizadores/me", { token });
  assert.strictEqual(r.estado, 401);
});

test("PS-02 regra 4: token com o `sub` alterado depois de assinado é recusado", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const [cab, , assinatura] = tokenPara(api.config, { sub: 1, perfil: "cliente" }).split(".");
  const payloadAlterado = Buffer.from(JSON.stringify({ sub: 2, perfil: "cliente" })).toString("base64url");

  const r = await pedir(api.url, "/utilizadores/me", { token: `${cab}.${payloadAlterado}.${assinatura}` });
  assert.strictEqual(r.estado, 401);
});

test("PS-02 regra 5: token expirado é recusado", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const agora = Math.floor(Date.now() / 1000);
  const token = tokenPara(api.config, { sub: 1, perfil: "cliente", iat: agora - 7200, exp: agora - 3600 }, {});
  const r = await pedir(api.url, "/utilizadores/me", { token });
  assert.strictEqual(r.estado, 401);
});

test("PS-02 regra 5: token sem `sub` é recusado", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const token = tokenPara(api.config, { perfil: "cliente" });
  const r = await pedir(api.url, "/utilizadores/me", { token });
  assert.strictEqual(r.estado, 401, `token sem sub devolveu ${r.estado}: ${r.texto}`);
});

test("PS-02 regra 6: depois de trocar a chave, tokens da chave antiga deixam de valer", async () => {
  const antiga = await arrancarApi({ chave: chaveAleatoria() });
  const tokenAntigo = tokenPara(antiga.config, { sub: 1, perfil: "cliente" });
  await antiga.fechar();

  const nova = await arrancarApi({ chave: chaveAleatoria() });
  try {
    const tokenNovo = tokenPara(nova.config, { sub: 1, perfil: "cliente" });

    const rAntigo = await pedir(nova.url, "/utilizadores/me", { token: tokenAntigo });
    assert.strictEqual(rAntigo.estado, 401, "token da chave antiga continua a ser aceite");

    const rNovo = await pedir(nova.url, "/utilizadores/me", { token: tokenNovo });
    assert.strictEqual(rNovo.estado, 200, "token da chave nova foi recusado");
  } finally {
    await nova.fechar();
  }
});

test("PS-02 regra 7: respostas de erro não contêm a chave nem o token", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);

  const token = jwt.sign({ sub: 1 }, chaveAleatoria());
  const r = await pedir(api.url, "/utilizadores/me", { token });

  assert.ok(!r.texto.includes(token), "a resposta repete o token");
  assert.ok(!r.texto.includes(api.config.jwtSecret), "a resposta contém a chave");
});
