// Dados das telas do núcleo (lista e resumo), lidos do banco do app.
import "server-only";
import { db } from "./db";
import { resumoDoNucleo, situacaoDaFicha, type FichaLista } from "./regras";

export async function fichasDoNucleo(missaoId: number, nucleo: string) {
  const missao = await db.missao.findUnique({ where: { id: missaoId } });
  if (!missao) return null;
  const [fichas, desistencias] = await Promise.all([
    db.ficha.findMany({
      where: { missaoId, nucleo },
      select: { numero: true, status: true, nome: true, celular: true, enviadaEm: true, aprovadaEm: true, motivoDevolucao: true, envio: true, usadaNoPapel: true },
      orderBy: { numero: "asc" },
    }),
    db.desistencia.findMany({ where: { missaoId, nucleo }, orderBy: { desistiuEm: "desc" } }),
  ]);
  const desistiu = new Set(desistencias.map((d) => d.numero));
  const lista: FichaLista[] = fichas.map((f) => ({
    numero: f.numero,
    situacao: situacaoDaFicha(f.status, desistiu.has(f.numero), f.usadaNoPapel),
    nome: f.nome,
    celular: f.celular,
    enviadaEm: f.enviadaEm?.toISOString() ?? null,
    aprovadaEm: f.aprovadaEm?.toISOString() ?? null,
    motivoDevolucao: f.status === "DEVOLVIDA" ? f.motivoDevolucao : null,
    envio: f.envio,
  }));
  return { missao, fichas: lista, desistencias, resumo: resumoDoNucleo(lista.map((l) => l.situacao), desistencias.length) };
}
