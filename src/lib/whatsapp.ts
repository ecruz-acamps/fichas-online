// WhatsApp pela Orkesio (orkesio.com/docs): o app avisa a pessoa sozinho quando o núcleo aprova ou devolve a ficha.
// O administrador liga em Sistema › WhatsApp (endereço da conta, token e ID da inbox, guardados na tabela
// Configuracao). Desligado, sem celular ou com falha, nada muda na aprovação: a tela mostra o botão de sempre para
// mandar pelo WhatsApp do próprio coordenador.
// API: POST <conta>/messages e GET <conta>/inbox/status, com os cabeçalhos "token" e "inboxid".
import "server-only";
import { db } from "./db";
import { registrar } from "./registro";
import { linkFicha } from "./link";
import { lerDados } from "./fichas";
import { lerModelos } from "./mensagensConfig";
import type { Modelos } from "./mensagens";
import { numeroFicha, mensagemConfirmacao, mensagemDevolucao, linkPessoal } from "./fichaOnlineRegras";
import { erroDaOrkesio, erroDeRedeOrkesio, falhouAntesDeEnviar, mascararToken, mensagemFichaNaSecretaria, mensagemFichaPreenchida, numeroWhatsapp } from "./whatsappRegras";

const CHAVES = { url: "whatsapp_url", token: "whatsapp_token", inbox: "whatsapp_inbox", ativo: "whatsapp_ativo" } as const;
const TEMPO_MAXIMO = 20_000;

export type ConfigWhatsapp = { url: string | null; token: string | null; inbox: string | null; ativo: boolean };

export async function lerConfigWhatsapp(): Promise<ConfigWhatsapp> {
  const linhas = await db.configuracao.findMany({ where: { chave: { in: Object.values(CHAVES) } } });
  const valor = (k: string) => linhas.find((l) => l.chave === k)?.valor || null;
  return { url: valor(CHAVES.url), token: valor(CHAVES.token), inbox: valor(CHAVES.inbox), ativo: valor(CHAVES.ativo) === "1" };
}

export const pronta = (c: ConfigWhatsapp) => Boolean(c.url && c.token && c.inbox);

// o que a tela mostra (nunca o token inteiro)
export async function resumoConfigWhatsapp() {
  const c = await lerConfigWhatsapp();
  return { url: c.url, token: mascararToken(c.token), inbox: c.inbox, ativo: c.ativo, pronto: pronta(c) };
}

export async function salvarConfigWhatsapp(dados: { url: string; token: string | null; inbox: string; ativo: boolean }) {
  const gravar = (chave: string, valor: string) => db.configuracao.upsert({ where: { chave }, create: { chave, valor }, update: { valor } });
  await gravar(CHAVES.url, dados.url);
  if (dados.token) await gravar(CHAVES.token, dados.token); // em branco: mantém o token guardado
  await gravar(CHAVES.inbox, dados.inbox);
  await gravar(CHAVES.ativo, dados.ativo ? "1" : "0");
}

type Resposta = { ok: true; corpo: unknown } | { ok: false; erro: string };

const TENTATIVAS = 3;

export async function chamar(c: ConfigWhatsapp, metodo: "GET" | "POST" | "PATCH" | "DELETE", rota: string, corpo?: unknown): Promise<Resposta> {
  if (!c.url || !c.token || !c.inbox) return { ok: false, erro: "WhatsApp não configurado (Sistema › WhatsApp)." };
  for (let tentativa = 1; ; tentativa++) {
    try {
      const r = await fetch(`${c.url}${rota}`, {
        method: metodo,
        headers: { token: c.token, inboxid: c.inbox, Accept: "application/json", ...(corpo ? { "Content-Type": "application/json" } : {}) },
        body: corpo ? JSON.stringify(corpo) : undefined,
        signal: AbortSignal.timeout(TEMPO_MAXIMO),
        cache: "no-store",
      });
      const json = await r.json().catch(() => null);
      if (!r.ok) return { ok: false, erro: erroDaOrkesio(r.status, json) };
      if (tentativa > 1) console.warn(`[whatsapp] ${metodo} ${rota}: deu certo na tentativa ${tentativa}`);
      return { ok: true, corpo: json };
    } catch (e) {
      const erro = erroDeRedeOrkesio(e, c.url);
      console.warn(`[whatsapp] ${metodo} ${rota} (tentativa ${tentativa} de ${TENTATIVAS}): ${erro}`);
      if (tentativa >= TENTATIVAS || !falhouAntesDeEnviar(e)) return { ok: false, erro };
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

// async: false para a resposta já dizer se o WhatsApp aceitou (número sem WhatsApp, falha no envio); com a fila
// (padrão da Orkesio) a recusa só chegaria depois, por evento
export async function enviarTextoWhatsapp(numero: string, texto: string, config?: ConfigWhatsapp): Promise<{ ok: true } | { ok: false; erro: string }> {
  const r = await chamar(config ?? (await lerConfigWhatsapp()), "POST", "/messages", {
    to: numero,
    type: "text",
    text: texto,
    track_source: "app-nucleos",
    options: { async: false },
  });
  if (!r.ok) return r;
  const c = (r.corpo ?? {}) as Record<string, unknown>;
  if (typeof c.status === "string" && c.status.toLowerCase() === "failed") {
    return { ok: false, erro: `A Orkesio não conseguiu entregar${typeof c.error === "string" && c.error ? `: ${c.error}` : "."}` };
  }
  return { ok: true };
}

const MOTIVO: Record<string, string> = {
  qr: "aguardando a leitura do QR Code",
  pair_code: "aguardando o código de pareamento",
  logged_out: "o WhatsApp saiu desta conexão",
  banned: "número bloqueado pelo WhatsApp",
  plan_limit: "limite do plano da Orkesio",
  token_expired: "token expirado",
};

// "Testar conexão" da tela Sistema
export async function statusWhatsapp(config?: ConfigWhatsapp): Promise<{ conectado: boolean; detalhe: string }> {
  const r = await chamar(config ?? (await lerConfigWhatsapp()), "GET", "/inbox/status");
  if (!r.ok) return { conectado: false, detalhe: r.erro };
  const c = (r.corpo ?? {}) as { status?: string; reason?: string; name?: string; phone?: string };
  if (c.status === "connected") {
    const quem = [c.name, c.phone].filter(Boolean).join(", ");
    return { conectado: true, detalhe: `Conectado${quem ? ` (${quem})` : ""}.` };
  }
  const motivo = c.reason ? MOTIVO[c.reason] ?? c.reason : null;
  return {
    conectado: false,
    detalhe: `A inbox não está conectada ao WhatsApp (${c.status ?? "sem status"}${motivo ? `: ${motivo}` : ""}). Conecte pelo painel da Orkesio.`,
  };
}

export type AvisoWhatsapp = { enviado: boolean; texto: string } | null;

// Aviso automático à pessoa da ficha. null = WhatsApp desligado (a tela fica como sempre).
export async function avisarFichaPorWhatsapp(
  conta: { id: number; nome: string },
  fichaId: number,
  tipo: "aprovada" | "devolvida",
): Promise<AvisoWhatsapp> {
  try {
    const config = await lerConfigWhatsapp();
    if (!config.ativo || !pronta(config)) return null;
    const f = await db.ficha.findUnique({ where: { id: fichaId }, include: { missao: { select: { nome: true, slug: true } } } });
    if (!f) return null;
    const onde = { missaoId: f.missaoId, nucleo: f.nucleo, numero: f.numero };
    const d = lerDados(f.dados);
    const numero = numeroWhatsapp(f.celular);
    if (!d || !numero) {
      return { enviado: false, texto: "A ficha não tem um celular válido para o aviso automático. Avise a pessoa pelo botão abaixo." };
    }
    const modelos = await lerModelos();
    const texto =
      tipo === "aprovada"
        ? mensagemConfirmacao(d.nome, f.missao.nome, modelos.confirmacao, `${await linkFicha(f.missao.slug)}/orientacoes`)
        : mensagemDevolucao(d.nome, f.missao.nome, f.motivoDevolucao ?? "", linkPessoal(await linkFicha(f.missao.slug), f.numero, f.contraSenha), modelos.devolucao);
    const r = await enviarTextoWhatsapp(numero, texto, config);
    if (r.ok) {
      await registrar(conta, "whatsapp", { ...onde, detalhe: `ficha ${tipo} · nº ${numeroFicha(f.numero)} · ${f.nome ?? ""}` });
      return { enviado: true, texto: "A pessoa foi avisada pelo WhatsApp." };
    }
    await registrar(conta, "whatsapp_falhou", { ...onde, detalhe: `ficha ${tipo}: ${r.erro}` });
    return { enviado: false, texto: `O aviso automático pelo WhatsApp falhou: ${r.erro.replace(/\.?$/, ".")} Avise a pessoa pelo botão abaixo.` };
  } catch (e) {
    console.warn(`[whatsapp] aviso não enviado: ${(e as Error).message}`);
    return { enviado: false, texto: "O aviso automático pelo WhatsApp falhou. Avise a pessoa pelo botão abaixo." };
  }
}

// Avisos aos coordenadores do núcleo: cada conta ativa ligada ao núcleo e com celular (Contas ou Minha conta).
// Nunca lança erro: o que disparou o aviso já deu certo e não depende dele. Falhas ficam em Registros.
async function avisarCoordenadores(
  fichaId: number,
  oQue: string,
  montar: (f: { numero: string; nome: string | null; nucleo: string; missao: string }, modelos: Modelos) => string,
): Promise<void> {
  try {
    const config = await lerConfigWhatsapp();
    if (!config.ativo || !pronta(config)) return;
    const f = await db.ficha.findUnique({ where: { id: fichaId }, include: { missao: { select: { nome: true } } } });
    if (!f) return;
    const contas = await db.conta.findMany({
      where: { ativa: true, celular: { not: null }, nucleos: { some: { nucleo: f.nucleo } } },
      select: { id: true, nome: true, celular: true },
    });
    if (!contas.length) return;
    const onde = { missaoId: f.missaoId, nucleo: f.nucleo, numero: f.numero };
    const texto = montar({ numero: numeroFicha(f.numero), nome: f.nome, nucleo: f.nucleo, missao: f.missao.nome }, await lerModelos());
    for (const c of contas) {
      const numero = numeroWhatsapp(c.celular);
      if (!numero) continue;
      const r = await enviarTextoWhatsapp(numero, texto, config);
      if (r.ok) await registrar(null, "whatsapp", { ...onde, detalhe: `coordenador ${c.nome}: ficha nº ${numeroFicha(f.numero)} ${oQue}` });
      else await registrar(null, "whatsapp_falhou", { ...onde, detalhe: `coordenador ${c.nome} (ficha ${oQue}): ${r.erro}` });
    }
  } catch (e) {
    console.warn(`[whatsapp] aviso ao coordenador não enviado: ${(e as Error).message}`);
  }
}

// O Quadrante recebeu a ficha aprovada: dali em diante é com a secretaria
export function avisarCoordenadoresFichaNaSecretaria(fichaId: number): Promise<void> {
  return avisarCoordenadores(fichaId, "na secretaria", (f, m) => mensagemFichaNaSecretaria(f, m.secretaria));
}

// A pessoa preencheu a ficha online (ou corrigiu a devolvida): o núcleo confere e aprova
export function avisarCoordenadoresFichaPreenchida(fichaId: number, link: string, corrigida: boolean): Promise<void> {
  return avisarCoordenadores(fichaId, corrigida ? "corrigida pela pessoa" : "preenchida", (f, m) =>
    mensagemFichaPreenchida({ ...f, link, corrigida }, corrigida ? m.corrigida : m.preenchida),
  );
}
