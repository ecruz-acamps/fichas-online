import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatarContraSenha, gerarContraSenha, idadeEm, intervaloValido, mensagemCartao, mensagemConfirmacao,
  normalizarContraSenha, validarFichaOnline, FICHA_ONLINE_LIBERADA, linkPessoal, lerLinkPessoal, periodoMissao,
} from "./fichaOnlineRegras";

const HOJE = new Date(Date.UTC(2026, 11, 11));
const BASE: Record<string, string> = {
  nome: "maria da silva souza", temRedeSocial: "Não", endereco: "Rua das Flores", numeroEndereco: "12",
  bairro: "Centro", cidade: "Palhoça", celular: "(48) 99999-1111", nascimento: "1980-05-20", altura: "1,65",
  peso: "70", sexo: "FEMININO", batizado: "on", tomaRemedio: "Não", camiseta: "M", motivo: "Quero conhecer a Deus",
  cpf: "529.982.247-25", resp1Nome: "joão souza", resp1Parentesco: "Esposo", resp1Telefone: "48 98888-2222",
  aceiteSaude: "on", aceiteLgpd: "on", aceiteImagem: "on", assinatura: "Maria da Silva Souza",
};
const validar = (extra: Record<string, string> = {}) => validarFichaOnline((k) => ({ ...BASE, ...extra })[k] ?? "", HOJE);

test("ficha completa é aceita e normaliza nome, telefones, altura e responsáveis", () => {
  const r = validar();
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.dados.nome, "Maria da Silva Souza");
  assert.equal(r.dados.cpf, "52998224725");
  assert.equal(r.dados.celular, "48999991111");
  assert.equal(r.dados.altura, 1.65);
  assert.equal(r.dados.batizado, true);
  assert.equal(r.dados.crismado, false);
  assert.deepEqual(r.dados.responsaveis.map((x) => [x.nome, x.telefone]), [["João Souza", "48988882222"]]);
  assert.equal(validar({ altura: "172" }).ok && (validar({ altura: "172" }) as { dados: { altura: number } }).dados.altura, 1.72);
});

test("campos obrigatórios, termos e assinatura", () => {
  const r = validar({ nome: "Maria", cpf: "111.111.111-11", aceiteLgpd: "", assinatura: "Outra Pessoa", resp1Nome: "", resp1Parentesco: "", resp1Telefone: "", camiseta: "" });
  assert.equal(r.ok, false);
  if (r.ok) return;
  for (const c of ["nome", "cpf", "aceiteLgpd", "assinatura", "resp1Nome", "camiseta"]) assert.ok(r.erros[c], `faltou erro em ${c}`);
  // assinatura sem acento e com maiúsculas diferentes vale
  assert.ok(validar({ assinatura: "MARIA DA SILVA SOUZA" }).ok);
  // toma remédio: precisa dizer quais
  const rem = validar({ tomaRemedio: "Sim" });
  assert.ok(!rem.ok && rem.erros.medicacao);
  assert.ok(validar({ tomaRemedio: "Sim", medNoite: "Losartana 50mg - 1" }).ok);
  // rede social marcada sem perfil
  const rede = validar({ temRedeSocial: "Sim" });
  assert.ok(!rede.ok && rede.erros.redeSocial);
});

test("idade e versão dos termos", () => {
  assert.equal(idadeEm("1980-12-12", HOJE), 45);
  assert.equal(idadeEm("1980-12-11", HOJE), 46);
  assert.equal(idadeEm("1980-02-31", HOJE), null);
  const r = validar();
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.dados.termosVersao, 2);
});

test("contra-senha: 8 caracteres sem ambíguos; digitação com hífen, espaço e minúsculas", () => {
  let i = 0;
  const s = gerarContraSenha(() => i++ % 31);
  assert.equal(s.length, 8);
  assert.doesNotMatch(s, /[01OIL]/);
  assert.equal(formatarContraSenha("ABCD2345"), "ABCD-2345");
  assert.equal(normalizarContraSenha(" abcd-2345 "), "ABCD2345");
  assert.equal(intervaloValido(1, 40), null);
  assert.ok(intervaloValido(10, 5));
  assert.ok(intervaloValido(1, 1000));
});

test("mensagem de confirmação se identifica e usa o primeiro nome", () => {
  const m = mensagemConfirmacao("Maria da Silva", "25º Acampamento Sênior");
  assert.match(m, /^Paz e bem, Maria!/);
  assert.match(m, /Acampamento São Padre Pio/);
  assert.match(m, /confirmamos a sua inscrição no \*25º Acampamento Sênior\*/);
  const comLink = mensagemConfirmacao("Maria da Silva", "25º Sênior", undefined, "https://x/ficha/sen-25/orientacoes");
  assert.match(comLink, /O que levar, a saída e o encerramento estão aqui: https:\/\/x\/ficha\/sen-25\/orientacoes/);
});

test("CEP é opcional; quando vem, precisa ter 8 números", () => {
  const sem = validar();
  assert.ok(sem.ok && sem.dados.cep === null);
  const com = validar({ cep: "88130-625" });
  assert.ok(com.ok && com.dados.cep === "88130625");
  const ruim = validar({ cep: "8813-06" });
  assert.ok(!ruim.ok && ruim.erros.cep);
});

test("número liberado volta a não preenchido, sem dados da pessoa e sem mexer na contra-senha", () => {
  assert.equal(FICHA_ONLINE_LIBERADA.status, "DISPONIVEL");
  assert.ok(!("contraSenha" in FICHA_ONLINE_LIBERADA));
  for (const k of ["nome", "cpf", "celular", "dados", "aprovadaEm", "envio"] as const) assert.equal(FICHA_ONLINE_LIBERADA[k], null);
});

test("mensagem do cartão para o WhatsApp tem nº, contra-senha e endereço", () => {
  const m = mensagemCartao("25º Acampamento Sênior", "007", "ABCD-EF23", "https://nucleos.exemplo.org/ficha/sen-25");
  assert.match(m, /^Paz e bem!/);
  assert.match(m, /\*25º Acampamento Sênior\*/);
  assert.match(m, /Nº da ficha: \*007\*/);
  assert.match(m, /Contra-senha: \*ABCD-EF23\*/);
  assert.match(m, /Toque no link para abrir a sua ficha: https:\/\/nucleos\.exemplo\.org\/ficha\/sen-25/);
});

test("link pessoal: nº e contra-senha depois do #, e lido de volta", () => {
  const l = linkPessoal("https://x/ficha/sen-25", 7, "abcd-ef23");
  assert.equal(l, "https://x/ficha/sen-25#007-ABCDEF23");
  assert.deepEqual(lerLinkPessoal(new URL(l).hash), { numero: 7, contraSenha: "ABCDEF23" });
  assert.deepEqual(lerLinkPessoal("#12-abcd-ef23"), { numero: 12, contraSenha: "ABCDEF23" });
  for (const ruim of ["", "#", "#007", "#007-ABC", "#0-ABCDEF23", "#x-ABCDEF23", "#%E0%A4%A", "#007-ABCDEF234"]) assert.equal(lerLinkPessoal(ruim), null, ruim);
});

test("período da missão como na ficha de papel", () => {
  assert.equal(periodoMissao("2026-04-29", "2026-05-03"), "29 de abril a 03 de maio de 2026");
  assert.equal(periodoMissao("2027-02-10", "2027-02-14"), "10 a 14 de fevereiro de 2027");
  assert.equal(periodoMissao("2026-12-30", "2027-01-03"), "30 de dezembro de 2026 a 03 de janeiro de 2027");
  assert.equal(periodoMissao("2026-04-29", null), "29 de abril de 2026");
  assert.equal(periodoMissao("2026-04-29", "2026-04-29"), "29 de abril de 2026");
  assert.equal(periodoMissao(null, undefined), null);
  assert.equal(periodoMissao("29/04/2026", "2026-13-01"), null);
});
