import { test } from "node:test";
import assert from "node:assert/strict";
import { erroDaOrkesio, erroDeRedeOrkesio, falhouAntesDeEnviar, lerEnderecoOrkesio, lerInboxId, mascararToken, mensagemFichaNaSecretaria, mensagemFichaPreenchida, numeroWhatsapp } from "./whatsappRegras";

test("WhatsApp: celular da ficha vira 55 + DDD + número; fixo e sem DDD ficam de fora", () => {
  assert.equal(numeroWhatsapp("48999990000"), "5548999990000");
  assert.equal(numeroWhatsapp("(48) 99999-0000"), "5548999990000");
  assert.equal(numeroWhatsapp("5548999990000"), "5548999990000");
  assert.equal(numeroWhatsapp("+55 48 9999-0000"), "554899990000");
  assert.equal(numeroWhatsapp("4833330000"), null); // fixo
  assert.equal(numeroWhatsapp("999990000"), null); // sem DDD
  assert.equal(numeroWhatsapp("0848999990000"), null);
  assert.equal(numeroWhatsapp(null), null);
});

test("WhatsApp: endereço da conta na Orkesio", () => {
  assert.deepEqual(lerEnderecoOrkesio("equipe"), { url: "https://equipe.orkesio.dev" });
  assert.deepEqual(lerEnderecoOrkesio(" Equipe.orkesio.dev "), { url: "https://equipe.orkesio.dev" });
  assert.deepEqual(lerEnderecoOrkesio("https://equipe.orkesio.dev/messages"), { url: "https://equipe.orkesio.dev" });
  assert.ok("erro" in lerEnderecoOrkesio("http://equipe.orkesio.dev"));
  assert.ok("erro" in lerEnderecoOrkesio("https://equipe.orkesio.dev?token=x"));
  assert.ok("erro" in lerEnderecoOrkesio("https://equipe.orkesio.dev:8443"));
  assert.ok("erro" in lerEnderecoOrkesio(""));
  assert.ok("erro" in lerEnderecoOrkesio("eq uipe"));
});

test("WhatsApp: ID da inbox e token mascarado", () => {
  assert.deepEqual(lerInboxId(" inb_123 "), { inbox: "inb_123" });
  assert.ok("erro" in lerInboxId(""));
  assert.ok("erro" in lerInboxId("com espaço"));
  assert.equal(mascararToken("abcdef123456"), "••••3456");
  assert.equal(mascararToken(""), null);
});

test("WhatsApp: erros da Orkesio pelo código", () => {
  assert.match(erroDaOrkesio(401, { error: "unauthorized" }), /Token recusado/);
  assert.match(erroDaOrkesio(400, { error: "invalid_request", field: "inboxid" }), /ID da inbox/);
  assert.match(erroDaOrkesio(403, { error: "forbidden", field: "inboxid" }), /ID da inbox/);
  assert.match(erroDaOrkesio(503, { error: "disconnected" }), /não está conectada/);
  assert.match(erroDaOrkesio(409, { error: "inbox_not_paired" }), /não está conectada/);
  assert.match(erroDaOrkesio(429, { error: "rate_limited" }), /esperar/);
  assert.match(erroDaOrkesio(400, { error: "recipient_unavailable", message: "bloqueou" }), /não pode receber.*bloqueou/);
  assert.match(erroDaOrkesio(500, { error: "send_failed", message: "falhou" }), /500 \(send_failed\): falhou/);
  assert.match(erroDaOrkesio(502, "x"), /502\./);
});

test("WhatsApp: aviso ao coordenador de ficha que foi para a secretaria", () => {
  const t = mensagemFichaNaSecretaria({ numero: "0042", nome: "Ana Souza", nucleo: "ANGELINA", missao: "Senior 25" });
  assert.match(t, /ficha nº \*0042\* \(Ana Souza\) do núcleo \*ANGELINA\*, no \*Senior 25\*, está OK\./);
  assert.match(t, /De agora em diante é com a secretaria/);
  assert.doesNotMatch(mensagemFichaNaSecretaria({ numero: "7", nome: null, nucleo: "X", missao: "M" }), /\(/);
});

test("WhatsApp: falha de rede mostra o motivo", () => {
  const u = "https://equipe.orkesio.dev";
  const falha = (code: string) => Object.assign(new TypeError("fetch failed"), { cause: { code } });
  assert.match(erroDeRedeOrkesio(falha("ENOTFOUND"), u), /equipe\.orkesio\.dev não foi encontrado/);
  assert.match(erroDeRedeOrkesio(falha("EAI_AGAIN"), u), /DNS/);
  assert.match(erroDeRedeOrkesio(falha("ECONNREFUSED"), u), /firewall/);
  assert.match(erroDeRedeOrkesio(falha("UNABLE_TO_VERIFY_LEAF_SIGNATURE"), u), /certificado/i);
  assert.match(erroDeRedeOrkesio(falha("EPROTO"), u), /\(EPROTO\)/);
  assert.match(erroDeRedeOrkesio(Object.assign(new Error("x"), { name: "TimeoutError" }), u), /a tempo/);
});

test("WhatsApp: só tenta de novo quando o pedido nem saiu do servidor", () => {
  const falha = (code: string) => Object.assign(new TypeError("fetch failed"), { cause: { code } });
  assert.equal(falhouAntesDeEnviar(falha("UND_ERR_CONNECT_TIMEOUT")), true);
  assert.equal(falhouAntesDeEnviar(falha("ECONNREFUSED")), true);
  assert.equal(falhouAntesDeEnviar(falha("ECONNRESET")), false); // pode ter saído: não repete
  assert.equal(falhouAntesDeEnviar(Object.assign(new Error("x"), { name: "TimeoutError" })), false);
});

test("WhatsApp: aviso ao coordenador de ficha preenchida ou corrigida", () => {
  const base = { numero: "012", nome: "Ana", nucleo: "PONTE", missao: "Senior 25", link: "https://app/m/1/PONTE/12" };
  const t = mensagemFichaPreenchida({ ...base, corrigida: false });
  assert.match(t, /ficha nº \*012\* \(Ana\) do núcleo \*PONTE\*, no \*Senior 25\*, está preenchida\./);
  assert.match(t, /Veja se está tudo OK e encaminhe para a secretaria/);
  assert.ok(t.endsWith("https://app/m/1/PONTE/12"));
  assert.match(mensagemFichaPreenchida({ ...base, corrigida: true }), /foi corrigida e enviada de novo/);
});
