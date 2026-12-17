import { test } from "node:test";
import assert from "node:assert/strict";
import { caminhoFicha, erroSenha, formatarCelularConta, lerCelularConta, estaNaSecretaria, filtrarFichas, lerParametros, senhaProvisoria, telefone, validarConta, type FichaLista } from "./regras";

const LISTA = ["ANGELINA", "PALHOÇA - CENTRO", "FLORIANOPOLIS"];

test("conta: nome completo, e-mail, núcleos da lista do Quadrante", () => {
  const ok = validarConta({ nome: "  maria   José ", email: " Maria@X.com ", admin: false, nucleos: ["PALHOÇA - CENTRO", "ANGELINA", "ANGELINA"] }, LISTA);
  assert.deepEqual(ok, { ok: true, dados: { nome: "maria José", email: "maria@x.com", admin: false, nucleos: ["ANGELINA", "PALHOÇA - CENTRO"], celular: null } });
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
    ({ numero, situacao, nome, celular, enviadaEm: null, aprovadaEm: null, motivoDevolucao: null, envio: null }) as FichaLista;
  const fichas = [f(1, "NAO_PREENCHIDA", null), f(2, "AGUARDANDO", "João Araújo", "48999990000"), f(13, "APROVADA", "Ana")];
  assert.deepEqual(filtrarFichas(fichas, "", "").map((x) => x.numero), [1, 2, 13]);
  assert.deepEqual(filtrarFichas(fichas, "APROVADA", "").map((x) => x.numero), [13]);
  assert.deepEqual(filtrarFichas(fichas, "", "araujo").map((x) => x.numero), [2]);
  assert.deepEqual(filtrarFichas(fichas, "", "013").map((x) => x.numero), [13]);
  assert.deepEqual(filtrarFichas(fichas, "", "99999").map((x) => x.numero), [2]);
});

test("telefone", () => {
  assert.equal(telefone("48999990000"), "(48) 99999-0000");
  assert.equal(telefone("4833330000"), "(48) 3333-0000");
  assert.equal(telefone(null), "");
});

test("situação, resumo e faixas", async () => {
  const { situacaoDaFicha, resumoDoNucleo, textoFaixas, erroFaixa } = await import("./regras");
  assert.equal(situacaoDaFicha("DISPONIVEL", false), "NAO_PREENCHIDA");
  assert.equal(situacaoDaFicha("DISPONIVEL", true), "DESISTIU");
  assert.equal(situacaoDaFicha("ENVIADA", true), "AGUARDANDO");
  assert.equal(situacaoDaFicha("APROVADA", false), "APROVADA");
  assert.equal(situacaoDaFicha("DISPONIVEL", true, true), "USADA_NO_PAPEL");
  assert.equal(situacaoDaFicha("ENVIADA", false, true), "AGUARDANDO");
  // marcada pelo núcleo como ficha de papel (ainda não cadastrada no Quadrante)
  assert.equal(situacaoDaFicha("DISPONIVEL", false, false, true), "USADA_NO_PAPEL");
  assert.equal(situacaoDaFicha("DISPONIVEL", true, false, true), "USADA_NO_PAPEL");
  assert.equal(resumoDoNucleo(["NAO_PREENCHIDA", "USADA_NO_PAPEL"], 0).faltam, 1);
  assert.deepEqual(resumoDoNucleo(["NAO_PREENCHIDA", "DESISTIU", "AGUARDANDO", "DEVOLVIDA", "APROVADA", "APROVADA"], 3), {
    recebidas: 6, preenchidas: 4, aguardando: 1, devolvidas: 1, aprovadas: 2, desistencias: 3, usadasNoPapel: 0, faltam: 2,
  });
  assert.equal(textoFaixas([3, 1, 2, 10, 11, 20]), "001–003, 010–011, 020");
  assert.equal(textoFaixas([]), "—");
  assert.equal(erroFaixa(1, 40), null);
  assert.ok(erroFaixa(0, 4));
  assert.ok(erroFaixa(5, 4));
  assert.ok(erroFaixa(1, 400));
});

test("envio ao Quadrante: situação de cada nº, falhas e desistência", async () => {
  const { situacaoNoQuadrante, falhaDefinitiva, desistenciaDaFicha } = await import("./regras");
  assert.equal(situacaoNoQuadrante({ status: "DISPONIVEL", enviadaQuadranteEm: null }), "DISPONIVEL");
  assert.equal(situacaoNoQuadrante({ status: "DEVOLVIDA", enviadaQuadranteEm: null }), "PREENCHIDA");
  assert.equal(situacaoNoQuadrante({ status: "APROVADA", enviadaQuadranteEm: null }), "PREENCHIDA"); // ainda na fila
  assert.equal(situacaoNoQuadrante({ status: "APROVADA", enviadaQuadranteEm: new Date() }), "APROVADA");
  assert.equal(falhaDefinitiva(409), true);
  assert.equal(falhaDefinitiva(400), true);
  for (const s of [401, 429, 500, 502, 503]) assert.equal(falhaDefinitiva(s), false);
  const aprovada = new Date("2026-12-16T11:00:00Z");
  const d = { desistiuEm: "2026-12-20T10:00:00Z", motivo: "x" };
  assert.equal(desistenciaDaFicha(d, aprovada), d);
  assert.equal(desistenciaDaFicha({ ...d, desistiuEm: "2026-12-01T10:00:00Z" }, aprovada), null); // de outra pessoa, antes
  assert.equal(desistenciaDaFicha(null, aprovada), null);
});

test("aprovada que o Quadrante já recebeu sai da lista do núcleo", () => {
  assert.equal(estaNaSecretaria({ situacao: "APROVADA", envio: "ENVIADA" }), true);
  assert.equal(estaNaSecretaria({ situacao: "APROVADA", envio: "PENDENTE" }), false);
  assert.equal(estaNaSecretaria({ situacao: "APROVADA", envio: "ERRO" }), false);
  assert.equal(estaNaSecretaria({ situacao: "AGUARDANDO", envio: null }), false);
});

test("conta: celular opcional para o aviso de ficha na secretaria", () => {
  assert.equal(lerCelularConta(""), null);
  assert.equal(lerCelularConta("(48) 99999-0000"), "48999990000");
  assert.equal(lerCelularConta("+55 48 99999-0000"), "48999990000");
  assert.equal(lerCelularConta("123"), undefined);
  assert.equal(formatarCelularConta("48999990000"), "(48) 99999-0000");
  assert.equal(formatarCelularConta(null), "");
  const ok = validarConta({ nome: "Maria José", email: "m@x.com", admin: false, nucleos: ["ANGELINA"], celular: "48 99999 0000" }, LISTA);
  assert.ok(ok.ok && ok.dados.celular === "48999990000");
  const sem = validarConta({ nome: "Maria José", email: "m@x.com", admin: false, nucleos: ["ANGELINA"] }, LISTA);
  assert.ok(sem.ok && sem.dados.celular === null);
  const ruim = validarConta({ nome: "Maria José", email: "m@x.com", admin: false, nucleos: ["ANGELINA"], celular: "9999" }, LISTA);
  assert.ok(!ruim.ok && /Celular inválido/.test(ruim.erro));
});
