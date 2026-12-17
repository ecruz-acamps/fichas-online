// WhatsApp pela uazapi (o mesmo serviço da padaria): o app avisa a pessoa sozinho quando o núcleo aprova ou devolve a
// ficha. O administrador liga em Sistema › WhatsApp (endereço do servidor da uazapi e token da instância, guardados na
// tabela Configuracao). Desligado, sem celular ou com falha, nada muda na aprovação: a tela mostra o botão de sempre
// para mandar pelo WhatsApp do próprio coordenador.
// API: POST <servidor>/send/text e GET <servidor>/instance/status, com o cabeçalho "token" (docs.uazapi.com).
import "server-only";
import { db } from "./db";
import { registrar } from "./registro";
import { linkFicha } from "./link";
import { lerDados } from "./fichas";
import { numeroFicha, mensagemConfirmacao, mensagemDevolucao } from "./fichaOnlineRegras";
import { erroDaUazapi, mascararToken, numeroWhatsapp } from "./whatsappRegras";

const CHAVES = { url: "whatsapp_url", token: "whatsapp_token", ativo: "whatsapp_ativo" } as const;
const TEMPO_MAXIMO = 15_000;

export type ConfigWhatsapp = { url: string | null; token: string | null; ativo: boolean };

export async function lerConfigWhatsapp(): Promise<ConfigWhatsapp> {
  const linhas = await db.configuracao.findMany({ where: { chave: { in: Object.values(CHAVES) } } });
  const valor = (k: string) => linhas.find((l) => l.chave === k)?.valor || null;
  return { url: valor(CHAVES.url), token: valor(CHAVES.token), ativo: valor(CHAVES.ativo) === "1" };
}

// o que a tela mostra (nunca o token inteiro)
export async function resumoConfigWhatsapp() {
  const c = await lerConfigWhatsapp();
  return { url: c.url, token: mascararToken(c.token), ativo: c.ativo, pronto: Boolean(c.url && c.token) };
}

export async function salvarConfigWhatsapp(dados: { url: string; token: string | null; ativo: boolean }) {
  const gravar = (chave: string, valor: string) => db.configuracao.upsert({ where: { chave }, create: { chave, valor }, update: { valor } });
  await gravar(CHAVES.url, dados.url);
  if (dados.token) await gravar(CHAVES.token, dados.token); // em branco: mantém o token guardado
  await gravar(CHAVES.ativo, dados.ativo ? "1" : "0");
}

type Resposta = { ok: true; corpo: unknown } | { ok: false; erro: string };

async function chamar(c: ConfigWhatsapp, metodo: "GET" | "POST", rota: string, corpo?: unknown): Promise<Resposta> {
  if (!c.url || !c.token) return { ok: false, erro: "WhatsApp não configurado (Sistema › WhatsApp)." };
  try {
    const r = await fetch(`${c.url}${rota}`, {
      method: metodo,
      headers: { token: c.token, Accept: "application/json", ...(corpo ? { "Content-Type": "application/json" } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(TEMPO_MAXIMO),
      cache: "no-store",
    });
    const json = await r.json().catch(() => null);
    if (!r.ok) return { ok: false, erro: erroDaUazapi(r.status, json) };
    return { ok: true, corpo: json };
  } catch (e) {
    const timeout = (e as Error)?.name === "TimeoutError";
    return { ok: false, erro: timeout ? "A uazapi não respondeu a tempo." : "Não foi possível falar com a uazapi (endereço do servidor certo?)." };
  }
}

export async function enviarTextoWhatsapp(numero: string, texto: string, config?: ConfigWhatsapp): Promise<{ ok: true } | { ok: false; erro: string }> {
  const r = await chamar(config ?? (await lerConfigWhatsapp()), "POST", "/send/text", { number: numero, text: texto });
  if (!r.ok) return r;
  // a uazapi pode responder 200 com a mensagem marcada como falha
  const c = (r.corpo ?? {}) as Record<string, unknown>;
  if (typeof c.status === "string" && c.status.toLowerCase() === "failed") {
    return { ok: false, erro: `A uazapi não conseguiu entregar${typeof c.error === "string" && c.error ? `: ${c.error}` : "."}` };
  }
  return { ok: true };
}

// "Testar conexão" da tela Sistema
export async function statusWhatsapp(config?: ConfigWhatsapp): Promise<{ conectado: boolean; detalhe: string }> {
  const r = await chamar(config ?? (await lerConfigWhatsapp()), "GET", "/instance/status");
  if (!r.ok) return { conectado: false, detalhe: r.erro };
  const c = (r.corpo ?? {}) as { instance?: { status?: string; profileName?: string; owner?: string }; status?: { connected?: boolean; loggedIn?: boolean } };
  const conectado = Boolean(c.status?.connected && c.status?.loggedIn) || c.instance?.status === "connected";
  const quem = c.instance?.profileName || c.instance?.owner;
  return conectado
    ? { conectado, detalhe: `Conectado${quem ? ` (${quem})` : ""}.` }
    : { conectado, detalhe: `A instância não está conectada ao WhatsApp (${c.instance?.status ?? "sem status"}). Leia o QR Code no painel da uazapi.` };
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
    if (!config.ativo || !config.url || !config.token) return null;
    const f = await db.ficha.findUnique({ where: { id: fichaId }, include: { missao: { select: { nome: true, slug: true } } } });
    if (!f) return null;
    const onde = { missaoId: f.missaoId, nucleo: f.nucleo, numero: f.numero };
    const d = lerDados(f.dados);
    const numero = numeroWhatsapp(f.celular);
    if (!d || !numero) {
      return { enviado: false, texto: "A ficha não tem um celular válido para o aviso automático. Avise a pessoa pelo botão abaixo." };
    }
    const texto =
      tipo === "aprovada"
        ? mensagemConfirmacao(d.nome, f.missao.nome)
        : mensagemDevolucao(d.nome, f.missao.nome, f.motivoDevolucao ?? "", await linkFicha(f.missao.slug));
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
