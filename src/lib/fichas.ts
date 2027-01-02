// Fichas online no banco do app: acesso pelo nº + contra-senha, faixas, CPF repetido, liberar nº, PDF.
// Fora dos arquivos "use server" (não vira action chamável pelo navegador). Regras puras em fichaOnlineRegras.ts.
import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { db } from "./db";
import { FICHA_ONLINE_LIBERADA, gerarContraSenha, normalizarContraSenha, numeroFicha, periodoMissao, TAMANHO_CONTRA_SENHA, type DadosFichaOnline } from "./fichaOnlineRegras";
import { gerarPdfFichaOnline } from "./pdfFichaOnline";

type Db = Pick<PrismaClient, "ficha" | "fichaSelfie" | "comprovante" | "comprovanteContexto">;

export const novaContraSenha = () => gerarContraSenha((max) => crypto.randomInt(max));

// número + contra-senha → a ficha (comparação em tempo constante); null se não bate
export async function fichaPelaContraSenha(missaoId: number, numero: number, contraSenha: string) {
  if (!Number.isInteger(numero) || numero < 1) return null;
  const digitada = normalizarContraSenha(contraSenha);
  if (digitada.length !== TAMANHO_CONTRA_SENHA) return null;
  const ficha = await db.ficha.findUnique({ where: { missaoId_numero: { missaoId, numero } } });
  if (!ficha) return null;
  const a = Buffer.from(ficha.contraSenha);
  const b = Buffer.from(digitada);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? ficha : null;
}

// cria as fichas de `de` até `ate` que ainda não existem, cada uma com a sua contra-senha. Número que já existe
// (de qualquer núcleo) fica como está.
export async function gerarFaixa(missaoId: number, de: number, ate: number, nucleo: string) {
  const existentes = await db.ficha.findMany({ where: { missaoId, numero: { gte: de, lte: ate } }, select: { numero: true, nucleo: true } });
  const ja = new Set(existentes.map((f) => f.numero));
  const novas = [];
  for (let n = de; n <= ate; n++) if (!ja.has(n)) novas.push({ missaoId, numero: n, nucleo, contraSenha: novaContraSenha() });
  if (novas.length) await db.ficha.createMany({ data: novas });
  const deOutro = existentes.filter((f) => f.nucleo !== nucleo).map((f) => f.numero);
  return { criadas: novas.length, jaExistiam: existentes.length, deOutroNucleo: deOutro };
}

// outra ficha desta missão já usa o CPF? (o Quadrante confere também as fichas de papel quando recebe a aprovada)
export async function cpfEmOutraFicha(missaoId: number, numero: number, cpf: string) {
  const outra = await db.ficha.findFirst({
    where: { missaoId, cpf, numero: { not: numero }, status: { in: ["ENVIADA", "DEVOLVIDA", "APROVADA"] } },
    select: { numero: true },
  });
  return outra?.numero ?? null;
}

export function lerDados(json: string | null): DadosFichaOnline | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as DadosFichaOnline;
  } catch {
    return null;
  }
}

// libera o nº: mesma contra-senha, dados e selfie apagados. true se havia algo preenchido.
export async function liberarNumero(tx: Db, missaoId: number, numero: number) {
  const ficha = await tx.ficha.findUnique({ where: { missaoId_numero: { missaoId, numero } }, select: { id: true, status: true } });
  if (!ficha || ficha.status === "DISPONIVEL") return false;
  await tx.fichaSelfie.deleteMany({ where: { fichaId: ficha.id } });
  // comprovantes da pessoa anterior saem da ficha e vão para "Comprovantes sem ficha" (o administrador decide)
  await tx.comprovante.updateMany({ where: { fichaId: ficha.id }, data: { fichaId: null, ligadoPor: "tirado da ficha: nº liberado" } });
  await tx.comprovanteContexto.deleteMany({ where: { fichaId: ficha.id } });
  await tx.ficha.update({ where: { id: ficha.id }, data: FICHA_ONLINE_LIBERADA });
  return true;
}

export async function pdfDaFicha(id: number): Promise<{ pdf: Uint8Array; nome: string } | null> {
  const f = await db.ficha.findUnique({ where: { id }, include: { missao: { select: { nome: true, dataInicio: true, dataFim: true } }, selfie: { select: { dados: true } } } });
  const dados = f ? lerDados(f.dados) : null;
  if (!f || !dados) return null;
  const pdf = await gerarPdfFichaOnline({
    numero: f.numero,
    missaoNome: f.missao.nome,
    periodo: periodoMissao(f.missao.dataInicio, f.missao.dataFim),
    nucleo: f.nucleo,
    dados,
    selfie: f.selfie?.dados ?? null,
    enviadaEm: f.enviadaEm,
    aceiteEm: f.aceiteEm,
    ipEnvio: f.ipEnvio,
    confirmadaEm: f.aprovadaEm,
    confirmadaPor: f.aprovadaPor,
  });
  return { pdf, nome: `${numeroFicha(f.numero)} - ${dados.nome}.pdf` };
}
