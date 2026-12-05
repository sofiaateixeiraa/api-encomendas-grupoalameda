// Apoio comum aos testes de segurança (não é um ficheiro de teste).
//
// Cada teste arranca uma instância NOVA da API numa porta livre, para que o
// estado em memória (por exemplo, contadores de limitação de pedidos) não
// passe de um teste para o outro.
//
// A chave JWT usada nos testes é gerada aleatoriamente em cada execução e
// entregue à aplicação pela variável de ambiente JWT_SECRET. Nenhuma chave
// fica escrita nos testes.

const crypto = require("node:crypto");
const path = require("node:path");
const jwt = require("jsonwebtoken");

const PASTA_SRC = path.join(__dirname, "..", "src") + path.sep;

function chaveAleatoria() {
  return crypto.randomBytes(32).toString("hex");
}

// Esquece os módulos de src/ já carregados, para que a próxima require()
// leia outra vez a configuração do ambiente.
function esquecerModulos() {
  for (const ficheiro of Object.keys(require.cache)) {
    if (ficheiro.startsWith(PASTA_SRC)) delete require.cache[ficheiro];
  }
}

// Arranca a API e devolve { url, config, fechar }.
async function arrancarApi({ chave = chaveAleatoria() } = {}) {
  process.env.JWT_SECRET = chave;
  esquecerModulos();

  const app = require("../src/server");
  const config = require("../src/config");

  const servidor = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = servidor.address();

  return {
    url: `http://127.0.0.1:${port}`,
    config,
    fechar: () => new Promise((resolve) => servidor.close(resolve)),
  };
}

// Token assinado com a chave que a aplicação está realmente a usar.
function tokenPara(config, payload, opcoes = { expiresIn: "1h" }) {
  return jwt.sign(payload, config.jwtSecret, opcoes);
}

async function pedir(url, caminho, { metodo = "GET", token, corpo, cabecalhos = {} } = {}) {
  const headers = { ...cabecalhos };
  if (token) headers.authorization = `Bearer ${token}`;
  if (corpo !== undefined) headers["content-type"] = "application/json";

  const resposta = await fetch(url + caminho, {
    method: metodo,
    headers,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const texto = await resposta.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* corpo não é JSON */ }
  return { estado: resposta.status, cabecalhos: resposta.headers, texto, json };
}

module.exports = { arrancarApi, tokenPara, pedir, chaveAleatoria, esquecerModulos };
