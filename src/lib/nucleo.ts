// Dados das telas do núcleo (lista e resumo), lidos do banco do app.
import "server-only";
import { db } from "./db";
import { resumoDoNucleo, situacaoDaFicha, type FichaLista } from "./regras";
import { formatarContraSenha } from "./fichaOnlineRegras";

export async function fichasDoNucleo(missaoId: number, nucleo: string) {
  const missao = await db.missao.findUnique({ where: { id: missaoId } });
  if (!missao) return null;
  const [fichas, desistencias] = await Promise.all([
    db.ficha.findMany({
      where: { missaoId, nucleo },
      select: { numero: true, status: true, nome: true, celular: true, enviadaEm: true, aprovadaEm: true, motivoDevolucao: true, envio: true, usadaNoPapel: true, papelEm: true, contraSenha: true, pagamentoConferidoEm: true, pagoNoQuadrante: true, _count: { select: { comprovantes: true } } },
      orderBy: { numero: "asc" },
    }),
    db.desistencia.findMany({ where: { missaoId, nucleo }, orderBy: { desistiuEm: "desc" } }),
  ]);
  const desistiu = new Set(desistencias.map((d) => d.numero));
  const lista: FichaLista[] = fichas.map((f) => {
    const situacao = situacaoDaFicha(f.status, desistiu.has(f.numero), f.usadaNoPapel, Boolean(f.papelEm));
    return {
    numero: f.numero,
    situacao,
    nome: f.nome,
    celular: f.celular,
    enviadaEm: f.enviadaEm?.toISOString() ?? null,
    aprovadaEm: f.aprovadaEm?.toISOString() ?? null,
    motivoDevolucao: f.status === "DEVOLVIDA" ? f.motivoDevolucao : null,
    envio: f.envio,
    contraSenha: situacao === "APROVADA" || situacao === "USADA_NO_PAPEL" ? null : formatarContraSenha(f.contraSenha),
    papelNoQuadrante: f.usadaNoPapel,
    pagamento: f.pagamentoConferidoEm || f.pagoNoQuadrante ? "CONFERIDO" : f._count.comprovantes ? "COMPROVANTE" : null,
    };
  });
  return { missao, fichas: lista, desistencias, resumo: resumoDoNucleo(lista.map((l) => l.situacao), desistencias.length) };
}
