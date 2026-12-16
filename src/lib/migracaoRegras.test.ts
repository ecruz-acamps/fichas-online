import { test } from "node:test";
import assert from "node:assert/strict";
import { migrarFichas, type FichaVinda } from "./migracaoRegras";

const base: FichaVinda = {
  numero: 1, nucleo: "ANGELINA", status: "DISPONIVEL", contraSenha: "ABCDEFGH", nome: null, cpf: null, celular: null, dados: null,
  enviadaEm: null, ipEnvio: null, aceiteEm: null, motivoDevolucao: null, confirmadaEm: null, confirmadaPor: null,
};

test("migração: mesma contra-senha e situação; confirmada vira aprovada e já no Quadrante", () => {
  const r = migrarFichas(
    [
      base,
      { ...base, numero: 2, status: "ENVIADA", nome: "Ana", cpf: "52998224725", dados: "{}", enviadaEm: "2026-12-10T10:00:00Z" },
      { ...base, numero: 3, status: "DEVOLVIDA", nome: "Bia", dados: "{}", motivoDevolucao: "Falta o RG" },
      { ...base, numero: 4, nucleo: null, status: "CONFIRMADA", nome: "Caio", dados: "{}", confirmadaEm: "2026-12-11T10:00:00Z", confirmadaPor: "Rita" },
      { ...base, numero: 5, nucleo: null, nome: "sobrou", dados: "{}" },
    ],
    "FLORIANOPOLIS",
  );
  assert.ok("fichas" in r);
  if (!("fichas" in r)) return;
  const [d, e, dv, c, sem] = r.fichas;
  assert.equal(d.contraSenha, "ABCDEFGH");
  assert.equal(d.status, "DISPONIVEL");
  assert.equal(e.status, "ENVIADA");
  assert.equal(e.enviadaEm?.toISOString(), "2026-12-10T10:00:00.000Z");
  assert.equal(e.envio, null);
  assert.equal(dv.motivoDevolucao, "Falta o RG");
  assert.equal(c.status, "APROVADA");
  assert.equal(c.nucleo, "FLORIANOPOLIS");
  assert.equal(c.envio, "ENVIADA");
  assert.equal(c.aprovadaPor, "Rita (no Quadrante)");
  assert.equal(c.enviadaQuadranteEm?.toISOString(), "2026-12-11T10:00:00.000Z");
  assert.equal(sem.nome, null); // não preenchida não leva dados
  assert.equal(sem.nucleo, "FLORIANOPOLIS");
});

test("migração: recusa o que não dá para trazer", () => {
  assert.match((migrarFichas([{ ...base, nucleo: null }], null) as { erro: string }).erro, /não tem núcleo/);
  assert.match((migrarFichas([{ ...base, contraSenha: "" }], null) as { erro: string }).erro, /contra-senha/);
  assert.match((migrarFichas([{ ...base, status: "ENVIADA" }], null) as { erro: string }).erro, /sem os dados/);
  assert.match((migrarFichas([{ ...base, status: "OUTRA" }], null) as { erro: string }).erro, /desconhecida/);
});
