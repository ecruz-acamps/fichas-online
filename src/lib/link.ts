import "server-only";
import { headers } from "next/headers";

// endereço do app: APP_URL, se configurado; senão o desta requisição
export async function linkApp(caminho: string) {
  const base = process.env.APP_URL?.replace(/\/+$/, "");
  if (base) return `${base}${caminho}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.|192\.168\.|10\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}${caminho}`;
}

// endereço público da ficha (cartões, mensagem de devolução)
export const linkFicha = (slug: string) => linkApp(`/ficha/${slug}`);
