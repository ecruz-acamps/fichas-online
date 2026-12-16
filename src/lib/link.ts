import "server-only";
import { headers } from "next/headers";

// endereço público da ficha (cartões, mensagem de devolução): APP_URL, se configurado; senão o desta requisição
export async function linkFicha(slug: string) {
  const base = process.env.APP_URL?.replace(/\/+$/, "");
  if (base) return `${base}/ficha/${slug}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.|192\.168\.|10\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}/ficha/${slug}`;
}
