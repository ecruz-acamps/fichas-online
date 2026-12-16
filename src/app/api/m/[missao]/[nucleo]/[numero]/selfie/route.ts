import { contaDaSessao } from "@/lib/auth";
import { db } from "@/lib/db";
import { registrar } from "@/lib/registro";
import { lerParametros } from "@/lib/regras";
// Selfie da ficha: só para conta logada que acompanha o núcleo dela. Sem cache.
type Ctx = { params: Promise<{ missao: string; nucleo: string; numero: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const p = lerParametros(await params);
  const conta = await contaDaSessao();
  if (!conta) return new Response("Entre de novo no app.", { status: 401 });
  if (!p || p.numero === undefined || !conta.nucleos.includes(p.nucleo)) return new Response("Não encontrado.", { status: 404 });
  const ficha = await db.ficha.findUnique({ where: { missaoId_numero: { missaoId: p.missaoId, numero: p.numero } }, select: { id: true, nucleo: true } });
  if (!ficha || ficha.nucleo !== p.nucleo) return new Response("Não encontrado.", { status: 404 });
  const s = await db.fichaSelfie.findUnique({ where: { fichaId: ficha.id } });
  if (!s) return new Response("Sem selfie.", { status: 404 });
  await registrar(conta, "viu_selfie", { missaoId: p.missaoId, nucleo: p.nucleo, numero: p.numero });
  return new Response(Buffer.from(s.dados), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
