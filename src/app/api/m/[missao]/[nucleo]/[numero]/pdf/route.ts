import { contaDaSessao } from "@/lib/auth";
import { db } from "@/lib/db";
import { registrar } from "@/lib/registro";
import { lerParametros } from "@/lib/regras";
import { pdfDaFicha } from "@/lib/fichas";
// PDF da ficha: só para conta logada que acompanha o núcleo dela. Sem cache.
type Ctx = { params: Promise<{ missao: string; nucleo: string; numero: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const p = lerParametros(await params);
  const conta = await contaDaSessao();
  if (!conta) return new Response("Entre de novo no app.", { status: 401 });
  if (!p || p.numero === undefined || !conta.nucleos.includes(p.nucleo)) return new Response("Não encontrado.", { status: 404 });
  const ficha = await db.ficha.findUnique({ where: { missaoId_numero: { missaoId: p.missaoId, numero: p.numero } }, select: { id: true, nucleo: true } });
  if (!ficha || ficha.nucleo !== p.nucleo) return new Response("Não encontrado.", { status: 404 });
  const gerado = await pdfDaFicha(ficha.id);
  if (!gerado) return new Response("Ficha ainda não preenchida.", { status: 404 });
  await registrar(conta, "baixou_pdf", { missaoId: p.missaoId, nucleo: p.nucleo, numero: p.numero });
  const nomeAscii = gerado.nome.normalize("NFD").replace(/[^\x20-\x7E]/g, "").replace(/["\\]/g, "");
  return new Response(Buffer.from(gerado.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename="${nomeAscii}"; filename*=UTF-8''${encodeURIComponent(gerado.nome)}`,
    },
  });
}
