import { contaDaSessao } from "@/lib/auth";
import { binario, caminhoFichaApi } from "@/lib/quadrante";
import { registrar } from "@/lib/registro";
import { lerParametros } from "@/lib/regras";

// Selfie da ficha, pedido ao Quadrante: só para conta logada que acompanha o núcleo. Sem cache.
type Ctx = { params: Promise<{ missao: string; nucleo: string; numero: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const p = lerParametros(await params);
  const conta = await contaDaSessao();
  if (!conta) return new Response("Entre de novo no app.", { status: 401 });
  if (!p || p.numero === undefined || !conta.nucleos.includes(p.nucleo)) return new Response("Não encontrado.", { status: 404 });
  const r = await binario(`${caminhoFichaApi(p.missaoId, p.nucleo, p.numero)}/selfie`, conta);
  if (!(r instanceof Response)) return new Response(r.erro, { status: r.status });
  await registrar(conta, "viu_selfie", { missaoId: p.missaoId, nucleo: p.nucleo, numero: p.numero });
  const h = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  for (const k of ["content-type", "content-disposition", "content-security-policy"]) {
    const v = r.headers.get(k);
    if (v) h.set(k, v);
  }
  return new Response(r.body, { headers: h });
}
