// Fica fora de comprovanteRegras.ts (que a ficha também usa no navegador) por causa do node:crypto.
import { createHmac, timingSafeEqual } from "node:crypto";

// Assinatura da Orkesio (Standard Webhooks, orkesio.com/docs/guias/verificar-assinatura-webhook): HMAC-SHA256 de
// "<webhook-id>.<webhook-timestamp>.<corpo cru>" com a parte depois de "whsec_" decodificada de base64.
export function assinaturaValida(segredo: string, h: { id: string | null; timestamp: string | null; assinatura: string | null }, corpo: string, agora = Date.now()): boolean {
  if (!segredo.startsWith("whsec_") || !h.id || !h.timestamp || !/^\d{1,12}$/.test(h.timestamp)) return false;
  if (Math.abs(agora / 1000 - Number(h.timestamp)) > 300) return false;
  const chave = Buffer.from(segredo.slice(6), "base64");
  const esperada = createHmac("sha256", chave).update(`${h.id}.${h.timestamp}.${corpo}`).digest();
  return (h.assinatura ?? "").split(" ").some((s) => {
    if (!s.startsWith("v1,")) return false;
    const recebida = Buffer.from(s.slice(3), "base64");
    return recebida.length === esperada.length && timingSafeEqual(recebida, esperada);
  });
}
