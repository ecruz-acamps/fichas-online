// Migração das fichas online criadas no Quadrante para o app: regras puras (testadas em migracaoRegras.test.ts).
// Cada ficha vem com a mesma contra-senha (o cartão impresso continua valendo), os dados e a situação:
// DISPONIVEL, ENVIADA e DEVOLVIDA seguem iguais aqui; CONFIRMADA vira APROVADA e já "no Quadrante" (ela já é
// neocampista lá, não vai de novo).
import { normalizarContraSenha, TAMANHO_CONTRA_SENHA } from "./fichaOnlineRegras";
import { numeroFicha } from "./regras";

export type FichaVinda = {
  numero: number; nucleo: string | null; status: string; contraSenha: string;
  nome: string | null; cpf: string | null; celular: string | null; dados: string | null;
  enviadaEm: string | null; ipEnvio: string | null; aceiteEm: string | null; motivoDevolucao: string | null;
  confirmadaEm: string | null; confirmadaPor: string | null;
};

export type FichaMigrada = {
  numero: number; nucleo: string; contraSenha: string; status: string;
  nome: string | null; cpf: string | null; celular: string | null; dados: string | null;
  enviadaEm: Date | null; ipEnvio: string | null; aceiteEm: Date | null; motivoDevolucao: string | null;
  aprovadaEm: Date | null; aprovadaPor: string | null; envio: string | null; enviadaQuadranteEm: Date | null;
};

const data = (v: string | null) => (v ? new Date(v) : null);

// nucleoSemNucleo: o núcleo escolhido pelo administrador para os números que no Quadrante não tinham núcleo
export function migrarFichas(fichas: FichaVinda[], nucleoSemNucleo: string | null, agora = new Date()): { fichas: FichaMigrada[] } | { erro: string } {
  const saida: FichaMigrada[] = [];
  for (const f of fichas) {
    const n = numeroFicha(f.numero);
    const nucleo = f.nucleo ?? nucleoSemNucleo;
    if (!nucleo) return { erro: `A ficha nº ${n} não tem núcleo no Quadrante. Escolha o núcleo dos números sem núcleo.` };
    const contraSenha = normalizarContraSenha(f.contraSenha);
    if (contraSenha.length !== TAMANHO_CONTRA_SENHA) return { erro: `A ficha nº ${n} veio sem contra-senha válida.` };
    if (!["DISPONIVEL", "ENVIADA", "DEVOLVIDA", "CONFIRMADA"].includes(f.status)) return { erro: `A ficha nº ${n} veio com situação desconhecida.` };
    const preenchida = f.status !== "DISPONIVEL";
    if (preenchida && !f.dados) return { erro: `A ficha nº ${n} está preenchida no Quadrante, mas veio sem os dados.` };
    const confirmada = f.status === "CONFIRMADA";
    saida.push({
      numero: f.numero,
      nucleo,
      contraSenha,
      status: confirmada ? "APROVADA" : f.status,
      nome: preenchida ? f.nome : null,
      cpf: preenchida ? f.cpf : null,
      celular: preenchida ? f.celular : null,
      dados: preenchida ? f.dados : null,
      enviadaEm: preenchida ? data(f.enviadaEm) : null,
      ipEnvio: preenchida ? f.ipEnvio : null,
      aceiteEm: preenchida ? data(f.aceiteEm) : null,
      motivoDevolucao: f.status === "DEVOLVIDA" ? f.motivoDevolucao : null,
      aprovadaEm: confirmada ? (data(f.confirmadaEm) ?? agora) : null,
      aprovadaPor: confirmada ? `${f.confirmadaPor ?? "Secretaria"} (no Quadrante)` : null,
      envio: confirmada ? "ENVIADA" : null,
      enviadaQuadranteEm: confirmada ? (data(f.confirmadaEm) ?? agora) : null,
    });
  }
  return { fichas: saida };
}
