"use server";

import { exigirAdmin } from "@/lib/auth";
import { registrar } from "@/lib/registro";
import { revalidatePath } from "next/cache";
import { MENSAGENS, TIPOS_MENSAGEM, validarModelo, type TipoMensagem } from "@/lib/mensagens";
import { salvarModelo } from "@/lib/mensagensConfig";
import { salvarCodigoPix } from "@/lib/pagamento";
import { chaveLegivel, favorecidoLegivel, lerPix } from "@/lib/pix";
import { enviarTextoWhatsapp, lerConfigWhatsapp, resumoConfigWhatsapp, salvarConfigWhatsapp, statusWhatsapp } from "@/lib/whatsapp";
import { lerEnderecoOrkesio, lerInboxId, numeroWhatsapp } from "@/lib/whatsappRegras";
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

// ---------- WhatsApp (Orkesio) ----------
export type EstadoWhatsapp = { ok?: string; erro?: string; resumo?: Awaited<ReturnType<typeof resumoConfigWhatsapp>> };

export async function salvarWhatsappAction(dados: { url: string; token: string; inbox: string; ativo: boolean }): Promise<EstadoWhatsapp> {
  const conta = await exigirAdmin();
  const url = lerEnderecoOrkesio(dados.url);
  if ("erro" in url) return { erro: url.erro };
  const inbox = lerInboxId(dados.inbox);
  if ("erro" in inbox) return { erro: inbox.erro };
  const token = String(dados.token ?? "").trim();
  if (token && (token.length < 8 || token.length > 500 || /\s/.test(token))) return { erro: "Token inválido: copie o token da inbox no painel da Orkesio." };
  const atual = await lerConfigWhatsapp();
  if (dados.ativo && !token && !atual.token) return { erro: "Informe o token da inbox para ligar os avisos." };
  await salvarConfigWhatsapp({ url: url.url, token: token || null, inbox: inbox.inbox, ativo: Boolean(dados.ativo) });
  await registrar(conta, "whatsapp_config", {
    detalhe: `${dados.ativo ? "avisos ligados" : "avisos desligados"} · Orkesio ${url.url} · inbox ${inbox.inbox}${token ? " · token novo" : ""}`,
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
  const r = await enviarTextoWhatsapp(numero, `Paz e bem! 🙏 Mensagem de teste do app dos núcleos. O WhatsApp está funcionando.`);
  if (!r.ok) return { erro: r.erro };
  await registrar(conta, "whatsapp", { detalhe: `mensagem de teste para ${numero}` });
  return { ok: "Mensagem de teste enviada. Confira no celular." };
}

// ---------- Sistema › Mensagens ----------
export async function salvarMensagemAction(tipo: TipoMensagem, texto: string | null): Promise<{ ok?: string; erro?: string }> {
  const conta = await exigirAdmin();
  if (!TIPOS_MENSAGEM.includes(tipo)) return { erro: "Mensagem desconhecida." };
  if (texto === null) {
    await salvarModelo(tipo, null);
    await registrar(conta, "mensagem_alterada", { detalhe: `${MENSAGENS[tipo].titulo}: voltou ao texto padrão` });
  } else {
    const v = validarModelo(tipo, texto);
    if (!v.ok) return { erro: v.erro };
    await salvarModelo(tipo, v.texto === MENSAGENS[tipo].padrao ? null : v.texto);
    await registrar(conta, "mensagem_alterada", { detalhe: `${MENSAGENS[tipo].titulo}: texto novo` });
  }
  revalidatePath("/", "layout");
  return { ok: texto === null ? "Voltou ao texto padrão." : "Texto salvo." };
}

// ---------- Sistema › Geral: Pix do pagamento ----------
export async function salvarPixAction(bruto: string): Promise<{ ok?: string; erro?: string; codigo?: string }> {
  const conta = await exigirAdmin();
  if (!String(bruto ?? "").trim()) {
    await salvarCodigoPix(null);
    await registrar(conta, "pix_config", { detalhe: "tirou o Pix da ficha" });
    revalidatePath("/", "layout");
    return { ok: "Pix removido: a ficha não mostra mais o pagamento por Pix.", codigo: "" };
  }
  const r = lerPix(bruto);
  if (!r.ok) return { erro: r.erro };
  await salvarCodigoPix(r.pix.codigo);
  await registrar(conta, "pix_config", { detalhe: `${favorecidoLegivel(r.pix.favorecido)} · chave ${chaveLegivel(r.pix.chave)}` });
  revalidatePath("/", "layout");
  return { ok: `Pix salvo: ${favorecidoLegivel(r.pix.favorecido)}, chave ${chaveLegivel(r.pix.chave)}.`, codigo: r.pix.codigo };
}
