import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { criarSessao } from "@/lib/auth";
import { registrar } from "@/lib/registro";
import { lerClaimsIdToken, trocarCodigoLogin, validarClaims } from "@/lib/microsoftAuth";

const COOKIE_ESTADO = "nucleos_entra_estado";

// A Microsoft só confirma quem é a pessoa: entra apenas quem já tem conta ativa com o mesmo e-mail (o administrador
// cria as contas). Ninguém ganha conta sozinho por ter um e-mail da organização.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const store = await cookies();
  const [esperado, nonce] = (store.get(COOKIE_ESTADO)?.value ?? "").split(".");
  store.delete(COOKIE_ESTADO);
  if (!code || !state || !esperado || !nonce || state !== esperado) redirect("/login?erro=oauth");

  let email = "";
  try {
    const { id_token } = await trocarCodigoLogin(code);
    if (!id_token) throw new Error("sem id_token");
    const r = validarClaims(lerClaimsIdToken(id_token), {
      tenantId: process.env.ENTRA_TENANT_ID!,
      clientId: process.env.ENTRA_CLIENT_ID!,
      nonce,
      agoraSeg: Math.floor(Date.now() / 1000),
    });
    if (!r.ok) redirect(r.motivo === "tenant" ? "/login?erro=dominio" : "/login?erro=oauth");
    email = r.email;
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e; // redirect() do Next
    redirect("/login?erro=oauth");
  }
  const conta = await db.conta.findUnique({ where: { email } });
  if (!conta || !conta.ativa) redirect("/login?erro=sem-conta");
  await criarSessao(conta.id);
  await registrar(conta, "entrou", { detalhe: "Microsoft" });
  redirect("/");
}
