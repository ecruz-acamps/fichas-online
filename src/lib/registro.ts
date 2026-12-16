// Registro de quem fez o quê no app dos núcleos (tela Registro, só administrador). Melhor-esforço: nunca quebra a ação.
import "server-only";
import { db } from "./db";
import type { Acao } from "./regras";

export async function registrar(
  conta: { id: number; nome: string } | null,
  acao: Acao,
  onde: { missaoId?: number; nucleo?: string; numero?: number; detalhe?: string } = {},
) {
  try {
    await db.registro.create({
      data: {
        contaId: conta?.id ?? null,
        contaNome: conta?.nome ?? "—",
        acao,
        missaoId: onde.missaoId ?? null,
        nucleo: onde.nucleo ?? null,
        numero: onde.numero ?? null,
        detalhe: onde.detalhe?.slice(0, 500) ?? null,
      },
    });
  } catch (e) {
    console.warn(`[registro] não gravado: ${(e as Error).message}`);
  }
}
