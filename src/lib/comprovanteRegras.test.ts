import { test } from "node:test";
import assert from "node:assert/strict";
import { celularesPossiveis, ehComprovante, escolherFicha, numeroInformado, telefoneDoRemetente, textoDoBotao } from "./comprovanteRegras";

test("quem mandou: author.phone ou chat_id; fora do Brasil ou grupo, nada", () => {
  assert.equal(telefoneDoRemetente({ author: { phone: "5548999990000" }, chat_id: "x" }), "5548999990000");
  assert.equal(telefoneDoRemetente({ author: { id: "5548999990000@s.whatsapp.net" }, chat_id: "5548999990000@s.whatsapp.net" }), "5548999990000");
  assert.equal(telefoneDoRemetente({ author: { id: "1@lid" }, chat_id: "120363028782550019@g.us" }), null);
  assert.equal(telefoneDoRemetente({ author: { phone: "14155550000" } }), null);
  assert.equal(telefoneDoRemetente(null), null);
});

test("celular com e sem o 9º dígito", () => {
  assert.deepEqual(celularesPossiveis("5548999990000"), ["48999990000", "4899990000"]);
  assert.deepEqual(celularesPossiveis("554899990000"), ["4899990000", "48999990000"]);
  assert.deepEqual(celularesPossiveis("554833330000"), ["4833330000"]); // fixo
});

test("nº da ficha escrito na mensagem", () => {
  assert.equal(numeroInformado(textoDoBotao("012", "25º Sênior")), 12);
  assert.equal(numeroInformado("12"), 12);
  assert.equal(numeroInformado("nº 7"), 7);
  assert.equal(numeroInformado("é a ficha 15 do meu filho"), 15);
  assert.equal(numeroInformado("numero 3"), 3);
  assert.equal(numeroInformado("#40"), 40);
  assert.equal(numeroInformado("paguei 300 reais"), null);
  assert.equal(numeroInformado("bom dia"), null);
  assert.equal(numeroInformado("0"), null);
  assert.equal(numeroInformado(undefined), null);
});

test("só foto ou PDF é comprovante", () => {
  assert.equal(ehComprovante("image", "image/jpeg"), true);
  assert.equal(ehComprovante("document", "application/pdf"), true);
  assert.equal(ehComprovante("document", "application/zip"), false);
  assert.equal(ehComprovante("audio", "audio/ogg"), false);
  assert.equal(ehComprovante("sticker", "image/webp"), false);
  assert.equal(ehComprovante("text", undefined), false);
});

test("qual ficha, quando o nº existe em mais de uma missão", () => {
  const a = { id: 1, missao: "25º Sênior", celular: "48999990000" };
  const b = { id: 2, missao: "Jovens 2027", celular: "48911112222" };
  assert.equal(escolherFicha([a], "12", []), a);
  assert.equal(escolherFicha([], "12", []), null);
  assert.equal(escolherFicha([a, b], textoDoBotao("012", "Jovens 2027"), []), b);
  assert.equal(escolherFicha([a, b], "25o senior ficha 12", []), a);
  assert.equal(escolherFicha([a, b], "12", ["48999990000"]), a);
  assert.equal(escolherFicha([a, b], "12", ["48000000000"]), null);
});

test("assinatura da Orkesio", async () => {
  const { createHmac } = await import("node:crypto");
  const { assinaturaValida } = await import("./assinaturaWebhook");
  const { tipoDoArquivo } = await import("./comprovanteRegras");
  const segredo = "whsec_" + Buffer.from("123456789012345678901234").toString("base64");
  const corpo = '{"id":"evt_1"}', ts = "1766400000", id = "evt_1";
  const sig = createHmac("sha256", Buffer.from("123456789012345678901234")).update(`${id}.${ts}.${corpo}`).digest("base64");
  const agora = 1766400000_000 + 60_000;
  assert.equal(assinaturaValida(segredo, { id, timestamp: ts, assinatura: `v1,xxx v1,${sig}` }, corpo, agora), true);
  assert.equal(assinaturaValida(segredo, { id, timestamp: ts, assinatura: `v1,${sig}` }, corpo + " ", agora), false);
  assert.equal(assinaturaValida(segredo, { id, timestamp: ts, assinatura: `v1,${sig}` }, corpo, agora + 600_000), false); // velha
  assert.equal(assinaturaValida(segredo, { id: "evt_2", timestamp: ts, assinatura: `v1,${sig}` }, corpo, agora), false);
  assert.equal(assinaturaValida(segredo, { id, timestamp: ts, assinatura: null }, corpo, agora), false);
  assert.equal(tipoDoArquivo(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(tipoDoArquivo(new TextEncoder().encode("%PDF-1.7")), "application/pdf");
  assert.equal(tipoDoArquivo(new TextEncoder().encode("<html>")), null);
});
