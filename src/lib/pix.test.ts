import { test } from "node:test";
import assert from "node:assert/strict";
import { chaveLegivel, crc16, favorecidoLegivel, lerPix } from "./pix";

const CODIGO = "00020101021126360014br.gov.bcb.pix0114+55489967764625204000053039865802BR5925ASSOCIACAO DOS CAMPISTAS 6009SAO PAULO62290525GnLfcdN0tUEvTRmGiPawKD7Te6304D8C0";

test("Pix: lê o código copia e cola e confere o CRC", () => {
  const r = lerPix(CODIGO);
  assert.ok(r.ok);
  assert.deepEqual(r.pix, { codigo: CODIGO, chave: "+5548996776462", favorecido: "ASSOCIACAO DOS CAMPISTAS", cidade: "SAO PAULO", valor: null });
  assert.equal(crc16(CODIGO.slice(0, -4)), "D8C0");
});

test("Pix: código quebrado em linhas (copiado do PDF) é remontado", () => {
  const doPdf = "00020101021126360014br.gov.bcb.pix0114+55489967764625204000053039865802BR5925ASS\nOCIACAO DOS CAMPISTAS 6009SAO\nPAULO62290525GnLfcdN0tUEvTRmGiPawKD7Te6304D8C0";
  const r = lerPix(doPdf);
  assert.ok(r.ok && r.pix.codigo === CODIGO);
});

test("Pix: recusa código errado ou incompleto", () => {
  assert.ok(!lerPix("").ok);
  assert.ok(!lerPix(CODIGO.slice(0, -1) + "1").ok); // CRC não fecha
  assert.ok(!lerPix(CODIGO.replace("CAMPISTAS", "CAMPISTAZ")).ok);
  assert.ok(!lerPix("48996776462").ok); // só a chave, não o código
});

test("Pix: chave e favorecido legíveis", () => {
  assert.equal(chaveLegivel("+5548996776462"), "(48) 99677-6462");
  assert.equal(chaveLegivel("52998224725"), "529.982.247-25");
  assert.equal(chaveLegivel("pix@exemplo.org"), "pix@exemplo.org");
  assert.equal(favorecidoLegivel("ASSOCIACAO DOS CAMPISTAS"), "Associacao dos Campistas");
});
