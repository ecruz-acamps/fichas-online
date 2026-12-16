// Sessão das contas do app dos núcleos (mesmo modelo do Quadrante): cookie assinado com AUTH_SECRET, com a versão da
// sessão da conta. Entrar de novo, sair, trocar a senha ou desativar a conta invalida as sessões anteriores.
import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import crypto from "node:crypto";
import { db } from "./db";

const COOKIE = "nucleos_sessao";
const SESSAO_MAX_SEGUNDOS = 60 * 60 * 24 * 7;

function segredo() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET não configurado (mínimo 32 caracteres)");
  return s;
}
const assinar = (payload: string) => crypto.createHmac("sha256", segredo()).update(payload).digest("hex");
function assinaturaValida(payload: string, assinatura: string) {
  const a = Buffer.from(assinar(payload), "hex");
  const b = Buffer.from(assinatura, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
// Cookie só por HTTPS quando o acesso veio por HTTPS: pelo túnel da Cloudflare (que manda X-Forwarded-Proto: https)
// ele é seguro; pelo IP do servidor na rede local (http://IP:4009) não, senão o navegador descarta o cookie e o
// primeiro clique depois de entrar volta para o login. COOKIE_SECURE="true" ou "false" no .env força um dos dois.
export async function cookieSeguro() {
  const forcado = process.env.COOKIE_SECURE;
  if (forcado) return forcado !== "false";
  if (process.env.NODE_ENV !== "production") return false;
  const proto = (await headers()).get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase();
  return proto !== "http";
}

export async function criarSessao(contaId: number) {
  const conta = await db.conta.update({
    where: { id: contaId },
    data: { sessaoVersao: { increment: 1 }, ultimoAcessoEm: new Date() },
    select: { sessaoVersao: true },
  });
  const expira = Math.floor(Date.now() / 1000) + SESSAO_MAX_SEGUNDOS;
  const payload = `${contaId}.${conta.sessaoVersao}.${expira}`;
  (await cookies()).set(COOKIE, `${payload}.${assinar(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: await cookieSeguro(),
    path: "/",
    maxAge: SESSAO_MAX_SEGUNDOS,
  });
}

export async function encerrarSessao() {
  const id = await idDaSessao();
  if (id) await db.conta.update({ where: { id }, data: { sessaoVersao: { increment: 1 } } }).catch(() => {});
  (await cookies()).delete(COOKIE);
}

const idDaSessao = cache(async (): Promise<number | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  const partes = token?.split(".") ?? [];
  if (partes.length !== 4) return null;
  const [id, versao, expira, assinatura] = partes;
  if (!/^[0-9a-f]{64}$/.test(assinatura) || !assinaturaValida(`${id}.${versao}.${expira}`, assinatura)) return null;
  if (Number(expira) < Math.floor(Date.now() / 1000)) return null;
  const conta = await db.conta.findUnique({ where: { id: Number(id) || 0 }, select: { sessaoVersao: true, ativa: true } });
  if (!conta || !conta.ativa || conta.sessaoVersao !== Number(versao)) return null;
  return Number(id);
});

export type ContaLogada = { id: number; nome: string; email: string; admin: boolean; temSenha: boolean; nucleos: string[] };

export const contaDaSessao = cache(async (): Promise<ContaLogada | null> => {
  const id = await idDaSessao();
  if (!id) return null;
  const c = await db.conta.findUnique({ where: { id }, include: { nucleos: { select: { nucleo: true } } } });
  if (!c) return null;
  return {
    id: c.id, nome: c.nome, email: c.email, admin: c.admin, temSenha: Boolean(c.senha),
    nucleos: c.nucleos.map((n) => n.nucleo).sort((a, b) => a.localeCompare(b, "pt-BR")),
  };
});

export async function exigirConta(): Promise<ContaLogada> {
  const c = await contaDaSessao();
  if (!c) redirect("/login");
  return c;
}

export async function exigirAdmin(): Promise<ContaLogada> {
  const c = await exigirConta();
  if (!c.admin) redirect("/");
  return c;
}

// a conta só abre os núcleos escolhidos pelo administrador; outro núcleo responde como página inexistente
export async function exigirNucleo(nucleo: string): Promise<ContaLogada> {
  const c = await exigirConta();
  if (!c.nucleos.includes(nucleo)) notFound();
  return c;
}
