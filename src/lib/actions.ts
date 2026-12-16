"use server";

import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "./db";
import { contaDaSessao, criarSessao, encerrarSessao, exigirAdmin, exigirNucleo } from "./auth";
import { excedeuLimite, ipDoCliente, limparLimite } from "./rateLimit";
import { registrar } from "./registro";
import * as q from "./quadrante";
import { caminhoFicha, caminhoNucleo, erroSenha, normalizarEmail, numeroFicha, senhaProvisoria, validarConta } from "./regras";

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "");
export type Estado = { erro?: string; ok?: string; senha?: string; contraSenha?: string } | null;

// ---------- entrar e sair ----------
const ERRO_LOGIN = "E-mail ou senha não conferem.";
// hash de uma senha qualquer: conta inexistente leva o mesmo tempo para responder
const HASH_FALSO = bcrypt.hashSync("senha-que-ninguem-usa", 10);

export async function entrarAction(_prev: Estado, fd: FormData): Promise<Estado> {
  const email = normalizarEmail(texto(fd, "email"));
  const senha = texto(fd, "senha");
  const ip = await ipDoCliente();
  if (excedeuLimite(`login:ip:${ip}`, 20, 15 * 60_000) || excedeuLimite(`login:email:${email}`, 8, 15 * 60_000)) {
    return { erro: "Muitas tentativas. Aguarde alguns minutos." };
  }
  const conta = await db.conta.findUnique({ where: { email } });
  const confere = await bcrypt.compare(senha, conta?.senha ?? HASH_FALSO);
  if (!conta || !conta.senha || !confere || !conta.ativa) return { erro: conta && !conta.ativa && confere ? "Esta conta foi desativada." : ERRO_LOGIN };
  limparLimite(`login:email:${email}`);
  await criarSessao(conta.id);
  await registrar(conta, "entrou", { detalhe: "e-mail e senha" });
  redirect("/");
}

export async function sairAction() {
  const conta = await contaDaSessao();
  if (conta) await registrar(conta, "saiu");
  await encerrarSessao();
  redirect("/login");
}

export async function trocarMinhaSenhaAction(_prev: Estado, fd: FormData): Promise<Estado> {
  const conta = await contaDaSessao();
  if (!conta) redirect("/login");
  const atual = texto(fd, "atual");
  const nova = texto(fd, "nova");
  const registro = await db.conta.findUnique({ where: { id: conta.id }, select: { senha: true } });
  if (registro?.senha && !(await bcrypt.compare(atual, registro.senha))) return { erro: "A senha atual não confere." };
  const erro = erroSenha(nova);
  if (erro) return { erro };
  if (nova !== texto(fd, "repetir")) return { erro: "A nova senha e a repetição estão diferentes." };
  await db.conta.update({ where: { id: conta.id }, data: { senha: await bcrypt.hash(nova, 12) } });
  await registrar(conta, "senha_trocada");
  await criarSessao(conta.id); // as outras sessões desta conta caem; esta continua
  return { ok: "Senha trocada." };
}

// ---------- contas (administrador) ----------
async function nucleosDoQuadrante(): Promise<string[] | { erro: string }> {
  const r = await q.status();
  return r.ok ? r.dados.nucleos : { erro: `Não consegui buscar a lista de núcleos no Quadrante: ${r.erro}` };
}

const lerConta = (fd: FormData) => ({
  nome: texto(fd, "nome"),
  email: texto(fd, "email"),
  admin: fd.get("admin") === "on",
  nucleos: fd.getAll("nucleos").map(String),
});

export async function criarContaAction(_prev: Estado, fd: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const lista = await nucleosDoQuadrante();
  if ("erro" in lista) return lista;
  const v = validarConta(lerConta(fd), lista);
  if (!v.ok) return { erro: v.erro };
  if (await db.conta.findUnique({ where: { email: v.dados.email }, select: { id: true } })) return { erro: "Já existe uma conta com este e-mail." };
  const comSenha = fd.get("semSenha") !== "on";
  const senha = comSenha ? senhaProvisoria((n) => crypto.randomInt(n)) : null;
  await db.conta.create({
    data: {
      nome: v.dados.nome,
      email: v.dados.email,
      admin: v.dados.admin,
      senha: senha ? await bcrypt.hash(senha, 12) : null,
      nucleos: { create: v.dados.nucleos.map((nucleo) => ({ nucleo })) },
    },
  });
  await registrar(admin, "conta_criada", {
    detalhe: `${v.dados.nome} <${v.dados.email}>${v.dados.admin ? ", administrador" : ""}; núcleos: ${v.dados.nucleos.join(", ") || "nenhum"}`,
  });
  revalidatePath("/contas");
  return senha
    ? { ok: `Conta criada. Passe à pessoa o e-mail e esta senha provisória (ela troca em Minha conta):`, senha }
    : { ok: "Conta criada para entrar só com Microsoft (mesmo e-mail da conta da organização)." };
}

export async function editarContaAction(_prev: Estado, fd: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const id = Number(fd.get("id"));
  const atual = await db.conta.findUnique({ where: { id }, include: { nucleos: true } });
  if (!atual) return { erro: "Conta não encontrada." };
  const lista = await nucleosDoQuadrante();
  if ("erro" in lista) return lista;
  // núcleos antigos (que saíram da lista do Quadrante) podem continuar marcados
  const v = validarConta(lerConta(fd), [...new Set([...lista, ...atual.nucleos.map((n) => n.nucleo)])]);
  if (!v.ok) return { erro: v.erro };
  const ativa = fd.get("ativa") === "on";
  if (id === admin.id && (!v.dados.admin || !ativa)) return { erro: "Você não pode tirar o seu próprio acesso de administrador nem desativar a sua conta." };
  const outro = await db.conta.findUnique({ where: { email: v.dados.email }, select: { id: true } });
  if (outro && outro.id !== id) return { erro: "Já existe outra conta com este e-mail." };
  await db.$transaction([
    db.contaNucleo.deleteMany({ where: { contaId: id } }),
    db.conta.update({
      where: { id },
      data: {
        nome: v.dados.nome, email: v.dados.email, admin: v.dados.admin, ativa,
        nucleos: { create: v.dados.nucleos.map((nucleo) => ({ nucleo })) },
        // desativar derruba as sessões abertas na hora
        ...(atual.ativa && !ativa ? { sessaoVersao: { increment: 1 } } : {}),
      },
    }),
  ]);
  await registrar(admin, "conta_alterada", {
    detalhe: `${v.dados.nome} <${v.dados.email}>${v.dados.admin ? ", administrador" : ""}${ativa ? "" : ", DESATIVADA"}; núcleos: ${v.dados.nucleos.join(", ") || "nenhum"}`,
  });
  revalidatePath("/contas");
  return { ok: "Conta salva." };
}

export async function redefinirSenhaAction(id: number): Promise<Estado> {
  const admin = await exigirAdmin();
  const conta = await db.conta.findUnique({ where: { id }, select: { id: true, nome: true, email: true } });
  if (!conta) return { erro: "Conta não encontrada." };
  const senha = senhaProvisoria((n) => crypto.randomInt(n));
  await db.conta.update({ where: { id }, data: { senha: await bcrypt.hash(senha, 12), sessaoVersao: { increment: 1 } } });
  await registrar(admin, "senha_redefinida", { detalhe: `${conta.nome} <${conta.email}>` });
  return { ok: `Nova senha provisória de ${conta.nome}:`, senha };
}

// ---------- ações nas fichas (pelo Quadrante) ----------
export async function trocarContraSenhaAction(missaoId: number, nucleo: string, numero: number): Promise<Estado> {
  const conta = await exigirNucleo(nucleo);
  const r = await q.trocarContraSenha(conta, missaoId, nucleo, numero);
  if (!r.ok) return { erro: r.erro };
  await registrar(conta, "contra_senha", { missaoId, nucleo, numero });
  revalidatePath(caminhoFicha(missaoId, nucleo, numero));
  return { ok: `Nova contra-senha da ficha nº ${numeroFicha(numero)}. A anterior deixou de valer.`, contraSenha: r.dados.contraSenha };
}

export async function desistenciaAction(missaoId: number, nucleo: string, numero: number, motivo: string): Promise<Estado> {
  const conta = await exigirNucleo(nucleo);
  const m = String(motivo ?? "").trim();
  if (m.length < 3) return { erro: "Escreva o motivo da desistência." };
  const r = await q.desistencia(conta, missaoId, nucleo, numero, m.slice(0, 500));
  if (!r.ok) return { erro: r.erro };
  await registrar(conta, "desistencia", { missaoId, nucleo, numero, detalhe: m.slice(0, 500) });
  revalidatePath(caminhoNucleo(missaoId, nucleo));
  return { ok: `Desistência registrada. O nº ${numeroFicha(numero)} ficou livre com a mesma contra-senha: o cartão vale para quem for no lugar.` };
}
