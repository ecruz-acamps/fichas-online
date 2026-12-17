import { test } from "node:test";
import assert from "node:assert/strict";
import { erroDaUazapi, lerUrlServidor, mascararToken, numeroWhatsapp } from "./whatsappRegras";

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

test("WhatsApp: endereço do servidor da uazapi", () => {
  assert.deepEqual(lerUrlServidor(" https://minha.uazapi.com/ "), { url: "https://minha.uazapi.com" });
  assert.deepEqual(lerUrlServidor("https://minha.uazapi.com/send/text"), { url: "https://minha.uazapi.com" });
  assert.deepEqual(lerUrlServidor("https://api.exemplo.com/uaz/instance/status"), { url: "https://api.exemplo.com/uaz" });
  assert.ok("erro" in lerUrlServidor("http://minha.uazapi.com"));
  assert.ok("erro" in lerUrlServidor("minha.uazapi.com"));
  assert.ok("erro" in lerUrlServidor("https://minha.uazapi.com?token=x"));
  assert.ok("erro" in lerUrlServidor(""));
});

test("WhatsApp: token mascarado e erros da uazapi", () => {
  assert.equal(mascararToken("abcdef123456"), "••••3456");
  assert.equal(mascararToken(""), null);
  assert.match(erroDaUazapi(401, { error: "Invalid token" }), /Token recusado/);
  assert.match(erroDaUazapi(500, { error: "Failed to send message" }), /500: Failed to send message/);
  assert.match(erroDaUazapi(400, "x"), /400\./);
});
