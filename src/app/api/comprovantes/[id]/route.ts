import { contaDaSessao } from "@/lib/auth";
import { db } from "@/lib/db";
import { registrar } from "@/lib/registro";
import { extensao } from "@/lib/comprovanteRegras";

// Comprovante de pagamento: administrador, ou conta que acompanha o núcleo da ficha dele. Sem cache.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const conta = await contaDaSessao();
  if (!conta) return new Response("Entre de novo no app.", { status: 401 });
  const id = Number((await params).id);
  const c = Number.isInteger(id) && id > 0 ? await db.comprovante.findUnique({ where: { id }, include: { ficha: { select: { missaoId: true, nucleo: true, numero: true } } } }) : null;
  if (!c || (!conta.admin && (!c.ficha || !conta.nucleos.includes(c.ficha.nucleo)))) return new Response("Não encontrado.", { status: 404 });
  await registrar(conta, "viu_comprovante", c.ficha ? { missaoId: c.ficha.missaoId, nucleo: c.ficha.nucleo, numero: c.ficha.numero } : { detalhe: `de ${c.celular}` });
  const pdf = c.tipo === "application/pdf";
  return new Response(Buffer.from(c.dados), {
    headers: {
      "Content-Type": c.tipo,
      "Content-Disposition": `inline; filename="comprovante-${c.id}.${extensao(c.tipo)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      // o visualizador de PDF do navegador não abre com CSP; imagem não precisa de nada
      ...(pdf ? {} : { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'" }),
    },
  });
}
