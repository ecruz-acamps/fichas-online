import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import crypto from "node:crypto";
import { buildLoginUrl, entraConfigurado } from "@/lib/microsoftAuth";
import { cookieSeguro } from "@/lib/auth";

const COOKIE_ESTADO = "nucleos_entra_estado";

export async function GET() {
  if (!entraConfigurado()) redirect("/login?erro=entra-config");
  const state = crypto.randomBytes(16).toString("hex");
  const nonce = crypto.randomBytes(16).toString("hex");
  (await cookies()).set(COOKIE_ESTADO, `${state}.${nonce}`, { httpOnly: true, sameSite: "lax", secure: await cookieSeguro(), maxAge: 60 * 10 });
  redirect(buildLoginUrl(state, nonce));
}
