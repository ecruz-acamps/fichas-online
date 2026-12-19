import { test } from "node:test";
import assert from "node:assert/strict";
import { MENSAGENS, TIPOS_MENSAGEM, aplicarModelo, modeloDe, validarModelo } from "./mensagens";
import { mensagemCartao, mensagemConfirmacao } from "./fichaOnlineRegras";
import { mensagemFichaNaSecretaria, mensagemFichaPreenchida } from "./whatsappRegras";

test("mensagens: troca os campos e deixa o desconhecido como está", () => {
  assert.equal(aplicarModelo("Ficha {numero} de {nome} {outro}", { numero: "012", nome: "Ana" }), "Ficha 012 de Ana {outro}");
});

test("mensagens: modelo salvo vale no lugar do padrão; vazio volta ao padrão", () => {
  assert.equal(modeloDe({ cartao: "  " }, "cartao"), MENSAGENS.cartao.padrao);
  assert.equal(mensagemCartao("25º Sênior", "012", "ABCD-1234", "https://x/f", "Nº {numero} senha {contra_senha} em {link}"), "Nº 012 senha ABCD-1234 em https://x/f");
  assert.equal(mensagemConfirmacao("maria josé", "Sênior", "Oi {primeiro_nome}, {missao}!"), "Oi maria, Sênior!");
  const f = { numero: "007", nome: "Carlos", nucleo: "PONTE", missao: "Sênior" };
  assert.equal(mensagemFichaNaSecretaria(f, "{nucleo}: {numero} OK"), "PONTE: 007 OK");
  assert.equal(mensagemFichaPreenchida({ ...f, link: "L", corrigida: true }, "corrigida {numero} {link}"), "corrigida 007 L");
});

test("mensagens: validação do texto editado", () => {
  for (const t of TIPOS_MENSAGEM) assert.ok(validarModelo(t, MENSAGENS[t].padrao).ok, `padrão de ${t} é válido`);
  const r = validarModelo("secretaria", "Ficha {numero} {contra_senha}");
  assert.ok(!r.ok && /\{contra_senha\}/.test(r.erro));
  assert.ok(!validarModelo("cartao", "Nº {numero} em {link}").ok); // sem contra-senha a pessoa não entra
  assert.ok(!validarModelo("devolucao", "Corrija a ficha em {link}").ok); // sem o motivo
  assert.ok(!validarModelo("preenchida", "   ").ok);
  const ok = validarModelo("preenchida", "Ficha {numero}\r\nok  ");
  assert.ok(ok.ok && ok.texto === "Ficha {numero}\nok");
});
