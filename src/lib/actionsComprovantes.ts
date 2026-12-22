"use server";

// Comprovantes de pagamento pelo WhatsApp (src/lib/comprovantes.ts). O "pagamento conferido" marca o núcleo da ficha
// ou o administrador (a secretaria confere no Quadrante); ligar, tirar e apagar comprovantes é do administrador.
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { exigirAdmin, exigirConta } from "./auth";
import { registrar } from "./registro";
import { linkApp } from "./link";
import { desligarComprovantes, ligarComprovantes } from "./comprovantes";
import { numeroFicha } from "./fichaOnlineRegras";
import { telefone } from "./regras";
import { agendarEnvio } from "./envio";

type Estado = { ok?: string; erro?: string };

// telas de novo e, se a ficha já está no Quadrante, o pagamento vai para lá
const atualizar = () => {
  revalidatePath("/", "layout");
  agendarEnvio();
};

export async function ligarComprovantesAction(): Promise<Estado> {
  const conta = await exigirAdmin();
  const r = await ligarComprovantes(await linkApp("/api/whatsapp/webhook"));
  if (!r.ok) return { erro: r.erro };
  const numero = telefone(r.numero.slice(2));
  await registrar(conta, "comprovantes_config", { detalhe: `ligou: comprovantes pelo WhatsApp ${numero}` });
  atualizar();
  return { ok: `Ligado. A ficha pede o comprovante pelo WhatsApp ${numero}.` };
}

export async function desligarComprovantesAction(): Promise<Estado> {
  const conta = await exigirAdmin();
  const r = await desligarComprovantes();
  await registrar(conta, "comprovantes_config", { detalhe: `desligou${r.aviso ? `: ${r.aviso}` : ""}` });
  atualizar();
  return r.aviso ? { erro: `Desligado aqui. ${r.aviso}` } : { ok: "Desligado. A ficha volta a pedir o comprovante para o contato financeiro da missão." };
}

const ondeDa = (f: { missaoId: number; nucleo: string; numero: number }) => ({ missaoId: f.missaoId, nucleo: f.nucleo, numero: f.numero });

export async function conferirPagamentoAction(fichaId: number, conferido: boolean): Promise<Estado> {
  const conta = await exigirConta();
  const f = await db.ficha.findUnique({ where: { id: Number(fichaId) || 0 } });
  if (!f || (!conta.admin && !conta.nucleos.includes(f.nucleo))) return { erro: "Ficha não encontrada." };
  await db.ficha.update({
    where: { id: f.id },
    data: conferido ? { pagamentoConferidoEm: new Date(), pagamentoConferidoPor: conta.nome } : { pagamentoConferidoEm: null, pagamentoConferidoPor: null },
  });
  await registrar(conta, conferido ? "pagamento_conferido" : "pagamento_desfeito", { ...ondeDa(f), detalhe: f.nome ?? undefined });
  atualizar();
  return { ok: conferido ? "Pagamento marcado como conferido." : "Pagamento voltou a não conferido." };
}

export async function ligarComprovanteAction(comprovanteId: number, missaoId: number, numero: number): Promise<Estado> {
  const conta = await exigirAdmin();
  const c = await db.comprovante.findUnique({ where: { id: Number(comprovanteId) || 0 }, select: { id: true, celular: true } });
  if (!c) return { erro: "Comprovante não encontrado." };
  const f = await db.ficha.findUnique({ where: { missaoId_numero: { missaoId: Number(missaoId) || 0, numero: Number(numero) || 0 } } });
  if (!f) return { erro: "Não existe ficha com este nº nesta missão." };
  await db.comprovante.update({ where: { id: c.id }, data: { fichaId: f.id, ligadoPor: conta.nome } });
  await registrar(conta, "comprovante_ligado", { ...ondeDa(f), detalhe: `comprovante de ${c.celular}` });
  atualizar();
  return { ok: `Comprovante colocado na ficha nº ${numeroFicha(f.numero)}${f.nome ? ` (${f.nome})` : ""}.` };
}

export async function tirarComprovanteAction(comprovanteId: number): Promise<Estado> {
  const conta = await exigirAdmin();
  const c = await db.comprovante.findUnique({ where: { id: Number(comprovanteId) || 0 }, include: { ficha: true } });
  if (!c?.ficha) return { erro: "Comprovante não encontrado." };
  await db.comprovante.update({ where: { id: c.id }, data: { fichaId: null, ligadoPor: `tirado da ficha nº ${numeroFicha(c.ficha.numero)} por ${conta.nome}` } });
  await registrar(conta, "comprovante_tirado", { ...ondeDa(c.ficha), detalhe: `comprovante de ${c.celular}` });
  atualizar();
  return { ok: "Comprovante tirado da ficha: está em Comprovantes, sem ficha." };
}

export async function apagarComprovanteAction(comprovanteId: number): Promise<Estado> {
  const conta = await exigirAdmin();
  const c = await db.comprovante.findUnique({ where: { id: Number(comprovanteId) || 0 }, select: { id: true, celular: true, fichaId: true } });
  if (!c) return { erro: "Comprovante não encontrado." };
  if (c.fichaId) return { erro: "Tire o comprovante da ficha antes de apagar." };
  await db.comprovante.delete({ where: { id: c.id } });
  await registrar(conta, "comprovante_apagado", { detalhe: `comprovante de ${c.celular}` });
  atualizar();
  return { ok: "Comprovante apagado." };
}
