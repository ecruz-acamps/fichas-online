import { test } from "node:test";
import assert from "node:assert/strict";
import { caminhoFicha, erroSenha, filtrarFichas, lerParametros, senhaProvisoria, telefone, validarConta, type FichaLista } from "./regras";

const LISTA = ["ANGELINA", "PALHOÇA - CENTRO", "FLORIANOPOLIS"];

test("conta: nome completo, e-mail, núcleos da lista do Quadrante", () => {
  const ok = validarConta({ nome: "  maria   José ", email: " Maria@X.com ", admin: false, nucleos: ["PALHOÇA - CENTRO", "ANGELINA", "ANGELINA"] }, LISTA);
  assert.deepEqual(ok, { ok: true, dados: { nome: "maria José", email: "maria@x.com", admin: false, nucleos: ["ANGELINA", "PALHOÇA - CENTRO"] } });
  assert.equal(validarConta({ nome: "Maria", email: "m@x.com", admin: false, nucleos: ["ANGELINA"] }, LISTA).ok, false);
  assert.equal(validarConta({ nome: "Maria José", email: "m@x", admin: false, nucleos: ["ANGELINA"] }, LISTA).ok, false);
  assert.equal(validarConta({ nome: "Maria José", email: "m@x.com", admin: false, nucleos: ["OUTRO"] }, LISTA).ok, false);
  assert.equal(validarConta({ nome: "Maria José", email: "m@x.com", admin: false, nucleos: [] }, LISTA).ok, false);
  assert.equal(validarConta({ nome: "Maria José", email: "m@x.com", admin: true, nucleos: [] }, LISTA).ok, true);
});

test("senha", () => {
  assert.ok(erroSenha("curta"));
  assert.ok(erroSenha("aaaaaaaaaaaa"));
  assert.equal(erroSenha("uma senha boa"), null);
  const s = senhaProvisoria(() => 0);
  assert.equal(s.length, 12);
  assert.ok(!/[0O1lI]/.test(senhaProvisoria((n) => n - 1) + senhaProvisoria(() => 10)));
});

test("endereços com núcleo acentuado ida e volta", () => {
  const c = caminhoFicha(3, "PALHOÇA - CENTRO", 12);
  assert.equal(c, "/m/3/PALHO%C3%87A%20-%20CENTRO/12");
  const [, , m, n, num] = c.split("/");
  assert.deepEqual(lerParametros({ missao: m, nucleo: n, numero: num }), { missaoId: 3, nucleo: "PALHOÇA - CENTRO", numero: 12 });
  assert.equal(lerParametros({ missao: "x", nucleo: "A" }), null);
  assert.equal(lerParametros({ missao: "3", nucleo: "%E0%A4%A" }), null);
  assert.equal(lerParametros({ missao: "3", nucleo: "A", numero: "0" }), null);
  assert.deepEqual(lerParametros({ missao: "3", nucleo: "A" }), { missaoId: 3, nucleo: "A", numero: undefined });
});

test("filtro da lista", () => {
  const f = (numero: number, situacao: FichaLista["situacao"], nome: string | null, celular: string | null = null) =>
    ({ numero, situacao, nome, celular, rotulo: "", enviadaEm: null, confirmadaEm: null, motivoDevolucao: null, temSelfie: false, pagamento: null, situacaoFicha: null }) as FichaLista;
  const fichas = [f(1, "NAO_PREENCHIDA", null), f(2, "AGUARDANDO", "João Araújo", "48999990000"), f(13, "CONFIRMADA", "Ana")];
  assert.deepEqual(filtrarFichas(fichas, "", "").map((x) => x.numero), [1, 2, 13]);
  assert.deepEqual(filtrarFichas(fichas, "CONFIRMADA", "").map((x) => x.numero), [13]);
  assert.deepEqual(filtrarFichas(fichas, "", "araujo").map((x) => x.numero), [2]);
  assert.deepEqual(filtrarFichas(fichas, "", "013").map((x) => x.numero), [13]);
  assert.deepEqual(filtrarFichas(fichas, "", "99999").map((x) => x.numero), [2]);
});

test("telefone", () => {
  assert.equal(telefone("48999990000"), "(48) 99999-0000");
  assert.equal(telefone("4833330000"), "(48) 3333-0000");
  assert.equal(telefone(null), "");
});
