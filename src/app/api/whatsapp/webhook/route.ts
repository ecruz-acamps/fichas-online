import { after } from "next/server";
import { lerConfigComprovantes, processarEvento, type Evento } from "@/lib/comprovantes";
import { assinaturaValida } from "@/lib/assinaturaWebhook";

// Webhook da Orkesio (message.received): comprovantes de pagamento mandados pelo WhatsApp (src/lib/comprovantes.ts).
// Só aceita entrega assinada com o segredo do webhook criado em Sistema › Geral; responde logo e processa depois.
const MAX_CORPO = 256 * 1024;

export async function POST(req: Request) {
  const c = await lerConfigComprovantes();
  if (!c.ativo || !c.segredo) return new Response("Comprovantes desligados.", { status: 404 });
  const corpo = await req.text();
  if (corpo.length > MAX_CORPO) return new Response("Grande demais.", { status: 413 });
  const ok = assinaturaValida(
    c.segredo,
    { id: req.headers.get("webhook-id"), timestamp: req.headers.get("webhook-timestamp"), assinatura: req.headers.get("webhook-signature") },
    corpo,
  );
  if (!ok) return new Response("Assinatura inválida.", { status: 401 });
  let ev: Evento;
  try {
    ev = JSON.parse(corpo) as Evento;
  } catch {
    return new Response("JSON inválido.", { status: 400 });
  }
  after(() => processarEvento(ev));
  return Response.json({ ok: true });
}
