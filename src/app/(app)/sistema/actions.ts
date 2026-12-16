"use server";

import { exigirAdmin } from "@/lib/auth";
import { registrar } from "@/lib/registro";
import {
  aplicarAtualizacao,
  iniciarAtualizacao,
  lerStatusAtualizacao,
  verificarDisponivel,
  type Disponivel,
  type StatusAtualizacao,
} from "@/lib/atualizacaoSistema";

export async function iniciarAtualizacaoAction(): Promise<{ erro?: string }> {
  const conta = await exigirAdmin();
  if (!iniciarAtualizacao()) return { erro: "Já existe uma atualização em andamento." };
  await registrar(conta, "atualizou");
  return {};
}

export async function statusAtualizacaoAction(): Promise<StatusAtualizacao> {
  await exigirAdmin();
  return lerStatusAtualizacao();
}

export async function verificarDisponivelAction(): Promise<Disponivel> {
  await exigirAdmin();
  return verificarDisponivel(true);
}

// Normalmente o app aplica sozinho ao fim do build; isto cobre o caso de ele ter reiniciado no meio.
export async function aplicarAtualizacaoAction(): Promise<{ erro?: string }> {
  await exigirAdmin();
  try {
    if (!aplicarAtualizacao()) return { erro: "Não há versão nova pronta para aplicar." };
  } catch {
    return { erro: "Não foi possível trocar a versão. O app continua na versão anterior." };
  }
  return {};
}
