// PS-03 · Prevenção de injeção SQL
// Ameaça: injetar SQL no identificador da encomenda (/encomendas/:id).
//
// Estes testes cobrem as regras 1, 3 e 4 (validação no servidor e erros
// genéricos). A regra 2 (consultas parametrizadas, sem concatenação) é
// verificada pelo job de análise estática com a regra em .semgrep/regras.yml.

const { test } = require("node:test");
const assert = require("node:assert");
const { arrancarApi, tokenPara, pedir } = require("./apoio");

const IDS_INVALIDOS = [
  "abc",
  "101 OR 1=1",
  "101; DROP TABLE encomendas",
  "101'--",
  "1.5",
  "-1",
];

for (const id of IDS_INVALIDOS) {
  test(`PS-03 regra 1: /encomendas/${id} responde 400`, async (t) => {
    const api = await arrancarApi();
    t.after(api.fechar);
    const token = tokenPara(api.config, { sub: 1, perfil: "cliente" });

    const r = await pedir(api.url, `/encomendas/${encodeURIComponent(id)}`, { token });

    assert.strictEqual(r.estado, 400, `id "${id}" devolveu ${r.estado}: ${r.texto}`);
  });
}

test("PS-03 regra 4: o erro não expõe a consulta nem detalhes da base de dados", async (t) => {
  const api = await arrancarApi();
  t.after(api.fechar);
  const token = tokenPara(api.config, { sub: 1, perfil: "cliente" });

  const r = await pedir(api.url, `/encomendas/${encodeURIComponent("abc' OR '1'='1")}`, { token });

  assert.ok(r.estado >= 400, `um id inválido devolveu ${r.estado}`);
  assert.doesNotMatch(r.texto, /SELECT|FROM|WHERE|encomendas\s|stack|at \w+ \(/i);
});
