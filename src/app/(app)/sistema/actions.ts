"use server";

import { exigirAdmin } from "@/lib/auth";
import { registrar } from "@/lib/registro";
import { enviarTextoWhatsapp, lerConfigWhatsapp, resumoConfigWhatsapp, salvarConfigWhatsapp, statusWhatsapp } from "@/lib/whatsapp";
import { lerUrlServidor, numeroWhatsapp } from "@/lib/whatsappRegras";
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

// ---------- WhatsApp (uazapi) ----------
export type EstadoWhatsapp = { ok?: string; erro?: string; resumo?: Awaited<ReturnType<typeof resumoConfigWhatsapp>> };

export async function salvarWhatsappAction(dados: { url: string; token: string; ativo: boolean }): Promise<EstadoWhatsapp> {
  const conta = await exigirAdmin();
  const url = lerUrlServidor(dados.url);
  if ("erro" in url) return { erro: url.erro };
  const token = String(dados.token ?? "").trim();
  if (token && (token.length < 8 || token.length > 300 || /\s/.test(token))) return { erro: "Token inválido: copie o token da instância no painel da uazapi." };
  const atual = await lerConfigWhatsapp();
  if (dados.ativo && !token && !atual.token) return { erro: "Informe o token da instância para ligar os avisos." };
  await salvarConfigWhatsapp({ url: url.url, token: token || null, ativo: Boolean(dados.ativo) });
  await registrar(conta, "whatsapp_config", {
    detalhe: `${dados.ativo ? "avisos ligados" : "avisos desligados"} · ${url.url}${token ? " · token novo" : ""}`,
  });
  return { ok: "Configuração do WhatsApp salva.", resumo: await resumoConfigWhatsapp() };
}

export async function testarWhatsappAction(): Promise<EstadoWhatsapp> {
  await exigirAdmin();
  const s = await statusWhatsapp();
  return s.conectado ? { ok: s.detalhe } : { erro: s.detalhe };
}

export async function mensagemTesteWhatsappAction(celular: string): Promise<EstadoWhatsapp> {
  const conta = await exigirAdmin();
  const numero = numeroWhatsapp(celular);
  if (!numero) return { erro: "Informe um celular com DDD, ex.: (48) 99999-0000." };
  const r = await enviarTextoWhatsapp(numero, `Paz e bem! 🙏 Mensagem de teste do app dos núcleos, enviada por ${conta.nome}. O WhatsApp está funcionando.`);
  if (!r.ok) return { erro: r.erro };
  await registrar(conta, "whatsapp", { detalhe: `mensagem de teste para ${numero}` });
  return { ok: "Mensagem de teste enviada. Confira no celular." };
}
