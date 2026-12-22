// Comprovante de pagamento pelo WhatsApp: a pessoa manda a foto ou o PDF para o número do acampamento (a inbox da
// Orkesio) e o app guarda na ficha dela. A Orkesio avisa o app pelo webhook (message.received, assinado com HMAC);
// o app baixa o arquivo (POST /messages/media) e procura a ficha:
//   1. pelo nº escrito na legenda ("ficha 12");
//   2. pelo nº que o mesmo celular escreveu nas últimas 48 h (o botão da ficha manda "Comprovante da ficha nº 012");
//   3. pelo celular da ficha (com e sem o 9º dígito).
// Sem ficha (ou com mais de uma), responde pedindo o nº e guarda o comprovante em "Comprovantes sem ficha", para o
// administrador ligar. Ligado em Sistema › Geral › Comprovantes pelo WhatsApp (cria o webhook na Orkesio).
import "server-only";
import { db } from "./db";
import { registrar } from "./registro";
import { numeroFicha } from "./fichaOnlineRegras";
import { rodarFila } from "./envio";
import { chamar, enviarTextoWhatsapp, lerConfigWhatsapp, pronta, type ConfigWhatsapp } from "./whatsapp";
import {
  celularesPossiveis,
  ehComprovante,
  escolherFicha,
  JANELA_FICHAS_DIAS,
  numeroInformado,
  resposta,
  TAMANHO_MAXIMO_COMPROVANTE,
  telefoneDoRemetente,
  tipoDoArquivo,
  VALIDADE_CONTEXTO_MS,
} from "./comprovanteRegras";

const CHAVES = { ativo: "comprovante_ativo", webhook: "comprovante_webhook_id", segredo: "comprovante_webhook_segredo", numero: "whatsapp_numero" } as const;

export type ConfigComprovantes = { ativo: boolean; webhook: string | null; segredo: string | null; numero: string | null };

export async function lerConfigComprovantes(): Promise<ConfigComprovantes> {
  const linhas = await db.configuracao.findMany({ where: { chave: { in: Object.values(CHAVES) } } });
  const valor = (k: string) => linhas.find((l) => l.chave === k)?.valor || null;
  return { ativo: valor(CHAVES.ativo) === "1", webhook: valor(CHAVES.webhook), segredo: valor(CHAVES.segredo), numero: valor(CHAVES.numero) };
}

const gravar = (chave: string, valor: string) => db.configuracao.upsert({ where: { chave }, create: { chave, valor }, update: { valor } });

// número (55 + DDD + celular) para onde a ficha pede o comprovante; null se os comprovantes estão desligados
export async function whatsappDosComprovantes(): Promise<string | null> {
  const [c, w] = await Promise.all([lerConfigComprovantes(), lerConfigWhatsapp()]);
  return c.ativo && c.segredo && c.numero && pronta(w) ? c.numero : null;
}

// Liga: cria (ou reaproveita) o webhook na Orkesio e guarda o segredo das assinaturas e o número conectado
export async function ligarComprovantes(urlWebhook: string): Promise<{ ok: true; numero: string } | { ok: false; erro: string }> {
  const w = await lerConfigWhatsapp();
  if (!pronta(w)) return { ok: false, erro: "Configure o WhatsApp primeiro (endereço, token e ID da inbox)." };
  if (!/^https:\/\//.test(urlWebhook)) return { ok: false, erro: "O app precisa estar num endereço https público para a Orkesio avisar (configure APP_URL)." };
  const s = await chamar(w, "GET", "/inbox/status");
  if (!s.ok) return { ok: false, erro: s.erro };
  const numero = String((s.corpo as { phone?: string } | null)?.phone ?? "").replace(/\D/g, "");
  if (!/^55\d{10,11}$/.test(numero)) return { ok: false, erro: "A inbox ainda não tem um número do WhatsApp conectado. Conecte pelo painel da Orkesio." };
  const pedido = { name: "App dos núcleos: comprovantes", url: urlWebhook, events: ["message.received"], exclude: ["out", "groups"], retries: 3, enabled: true };
  const criado = await chamar(w, "POST", "/webhooks", pedido);
  if (!criado.ok) return { ok: false, erro: criado.erro };
  let hook = criado.corpo as { id?: string; secret?: string } | null;
  // a URL já estava cadastrada: a resposta vem com o segredo mascarado, então pede um segredo novo
  if (hook?.id && !/^whsec_[A-Za-z0-9+/=]{20,}$/.test(hook.secret ?? "")) {
    const trocado = await chamar(w, "PATCH", "/webhooks", { webhook_id: hook.id, ...pedido, rotate_secret: true });
    if (!trocado.ok) return { ok: false, erro: trocado.erro };
    hook = trocado.corpo as typeof hook;
  }
  if (!hook?.id || !/^whsec_[A-Za-z0-9+/=]{20,}$/.test(hook.secret ?? "")) return { ok: false, erro: "A Orkesio não devolveu o webhook criado. Tente de novo." };
  await gravar(CHAVES.webhook, hook.id);
  await gravar(CHAVES.segredo, hook.secret!);
  await gravar(CHAVES.numero, numero);
  await gravar(CHAVES.ativo, "1");
  return { ok: true, numero };
}

// Desliga: apaga o webhook na Orkesio (se ela não responder, desliga aqui mesmo: as entregas passam a ser recusadas)
export async function desligarComprovantes(): Promise<{ aviso?: string }> {
  const [c, w] = await Promise.all([lerConfigComprovantes(), lerConfigWhatsapp()]);
  let aviso: string | undefined;
  if (c.webhook && pronta(w)) {
    const r = await chamar(w, "DELETE", `/webhooks/${encodeURIComponent(c.webhook)}`);
    if (!r.ok && !/não encontr|not.found|404/i.test(r.erro)) aviso = `O webhook não foi apagado na Orkesio (${r.erro}). Apague pelo painel de lá.`;
  }
  await gravar(CHAVES.ativo, "0");
  await gravar(CHAVES.segredo, "");
  await gravar(CHAVES.webhook, "");
  return { aviso };
}

// ---------- evento recebido ----------
type Mensagem = {
  id?: string;
  chat_id?: string;
  author?: { id?: string; phone?: string; name?: string };
  direction?: string;
  type?: string;
  text?: string;
  mime_type?: string;
  file_name?: string;
  size?: number;
};
export type Evento = { id?: string; type?: string; inbox?: { id?: string }; data?: { message?: Mensagem; chat?: { type?: string; name?: string } } };

type FichaAchada = { id: number; numero: number; missaoId: number; nucleo: string; missao: string };

const incluir = { missao: { select: { nome: true } } } as const;
const achada = (f: { id: number; numero: number; missaoId: number; nucleo: string; missao: { nome: string } }): FichaAchada => ({
  id: f.id,
  numero: f.numero,
  missaoId: f.missaoId,
  nucleo: f.nucleo,
  missao: f.missao.nome,
});

// a ficha com o nº escrito, entre as missões com a ficha online aberta
async function fichaPeloNumero(n: number, texto: string, celulares: string[]): Promise<FichaAchada | null> {
  const fichas = await db.ficha.findMany({ where: { numero: n, missao: { fichaAberta: true } }, include: incluir });
  const c = escolherFicha(
    fichas.map((f) => ({ id: f.id, missao: f.missao.nome, celular: f.celular })),
    texto,
    celulares,
  );
  const f = c && fichas.find((x) => x.id === c.id);
  return f ? achada(f) : null;
}

async function fichasPeloCelular(celulares: string[]): Promise<FichaAchada[]> {
  const desde = new Date(Date.now() - JANELA_FICHAS_DIAS * 86_400_000);
  const fichas = await db.ficha.findMany({
    where: { celular: { in: celulares }, status: { not: "DISPONIVEL" }, enviadaEm: { gte: desde } },
    include: incluir,
    orderBy: { enviadaEm: "desc" },
  });
  return fichas.map(achada);
}

async function fichaDoContexto(telefone: string): Promise<FichaAchada | null> {
  const ctx = await db.comprovanteContexto.findUnique({ where: { celular: telefone } });
  if (!ctx || Date.now() - ctx.informado.getTime() > VALIDADE_CONTEXTO_MS) return null;
  const f = await db.ficha.findUnique({ where: { id: ctx.fichaId }, include: incluir });
  return f ? achada(f) : null;
}

const onde = (f: FichaAchada) => ({ missaoId: f.missaoId, nucleo: f.nucleo, numero: f.numero });

async function responder(w: ConfigWhatsapp, telefone: string, texto: string) {
  const r = await enviarTextoWhatsapp(telefone, texto, w);
  if (!r.ok) await registrar(null, "whatsapp_falhou", { detalhe: `resposta do comprovante para ${telefone}: ${r.erro}` });
}

async function baixar(w: ConfigWhatsapp, mensagemId: string): Promise<{ ok: true; dados: Uint8Array; tipo: string } | { ok: false; erro: string; grande?: boolean }> {
  const r = await chamar(w, "POST", "/messages/media", { message_id: mensagemId });
  if (!r.ok) return r;
  const url = (r.corpo as { url?: string } | null)?.url;
  if (!url || !/^https?:\/\//.test(url)) return { ok: false, erro: "a Orkesio não devolveu o link do arquivo" };
  const arq = await fetch(url, { signal: AbortSignal.timeout(30_000), cache: "no-store" });
  if (!arq.ok) return { ok: false, erro: `o link do arquivo respondeu ${arq.status}` };
  if (Number(arq.headers.get("content-length") ?? 0) > TAMANHO_MAXIMO_COMPROVANTE) return { ok: false, erro: "arquivo grande demais", grande: true };
  const dados = new Uint8Array(await arq.arrayBuffer());
  if (dados.length > TAMANHO_MAXIMO_COMPROVANTE) return { ok: false, erro: "arquivo grande demais", grande: true };
  const tipo = tipoDoArquivo(dados);
  if (!tipo) return { ok: false, erro: "o arquivo não é foto nem PDF" };
  return { ok: true, dados, tipo };
}

// Chamado depois de responder 200 à Orkesio (a assinatura já foi conferida). Nunca lança erro.
export async function processarEvento(ev: Evento): Promise<void> {
  try {
    if (ev.type !== "message.received") return;
    const w = await lerConfigWhatsapp();
    if (!pronta(w) || ev.inbox?.id !== w.inbox) return;
    const m = ev.data?.message;
    if (!m?.id || m.direction !== "in" || (ev.data?.chat?.type && ev.data.chat.type !== "direct")) return;
    const telefone = telefoneDoRemetente(m);
    if (!telefone) return;
    const celulares = celularesPossiveis(telefone);
    if (ehComprovante(m.type, m.mime_type)) await receberArquivo(w, m, telefone, celulares);
    else if (m.type === "text") await receberTexto(w, m, telefone, celulares);
    else return;
    void rodarFila(); // ficha já no Quadrante: o comprovante vai para lá

  } catch (e) {
    console.warn(`[comprovantes] evento ${ev.id ?? "?"} não processado: ${(e as Error).message}`);
  }
}

async function receberArquivo(w: ConfigWhatsapp, m: Mensagem, telefone: string, celulares: string[]) {
  const mensagemId = m.id!;
  if (await db.comprovante.findUnique({ where: { mensagemId }, select: { id: true } })) return; // entrega repetida
  if ((m.size ?? 0) > TAMANHO_MAXIMO_COMPROVANTE) return responder(w, telefone, resposta.grande());
  const arq = await baixar(w, mensagemId);
  if (!arq.ok) {
    await registrar(null, "whatsapp_falhou", { detalhe: `comprovante de ${telefone} não baixado: ${arq.erro}` });
    if (arq.grande) await responder(w, telefone, resposta.grande());
    return;
  }

  let ficha: FichaAchada | null = null;
  let como = "";
  let varias: FichaAchada[] = [];
  const n = numeroInformado(m.text);
  if (n) {
    ficha = await fichaPeloNumero(n, m.text ?? "", celulares);
    como = "nº na legenda";
  }
  if (!ficha) {
    ficha = await fichaDoContexto(telefone);
    como = "nº informado na conversa";
  }
  if (!ficha) {
    const doCelular = await fichasPeloCelular(celulares);
    if (doCelular.length === 1) [ficha, como] = [doCelular[0], "celular da ficha"];
    else varias = doCelular;
  }

  try {
    await db.comprovante.create({
      data: {
        fichaId: ficha?.id ?? null,
        celular: telefone,
        nomeContato: m.author?.name?.slice(0, 100) || null,
        mensagemId,
        tipo: arq.tipo,
        nomeArquivo: m.file_name?.slice(0, 200) || null,
        texto: m.text?.slice(0, 500) || null,
        dados: Buffer.from(arq.dados),
        ligadoPor: ficha ? como : null,
      },
    });
  } catch {
    return; // a mesma mensagem chegou duas vezes ao mesmo tempo
  }

  if (ficha) {
    await registrar(null, "comprovante", { ...onde(ficha), detalhe: `de ${telefone} (${como})` });
    return responder(w, telefone, resposta.recebido(numeroFicha(ficha.numero), ficha.missao));
  }
  await registrar(null, "comprovante", { detalhe: `de ${telefone}: sem ficha${varias.length ? ` (celular em ${varias.length} fichas)` : ""}` });
  return responder(w, telefone, varias.length ? resposta.variasFichas(varias.map((f) => numeroFicha(f.numero))) : resposta.qualFicha());
}

// "ficha 12": guarda para os comprovantes que vierem depois e liga os que chegaram sem ficha nas últimas 48 h
async function receberTexto(w: ConfigWhatsapp, m: Mensagem, telefone: string, celulares: string[]) {
  const n = numeroInformado(m.text);
  if (!n) return;
  const ficha = await fichaPeloNumero(n, m.text ?? "", celulares);
  if (ficha) {
    await db.comprovanteContexto.upsert({
      where: { celular: telefone },
      create: { celular: telefone, fichaId: ficha.id },
      update: { fichaId: ficha.id, informado: new Date() },
    });
  }
  const pendentes = await db.comprovante.findMany({
    where: { celular: telefone, fichaId: null, recebidoEm: { gte: new Date(Date.now() - VALIDADE_CONTEXTO_MS) } },
    select: { id: true },
  });
  if (!pendentes.length) return; // ainda não mandou o comprovante: fica guardado para quando mandar
  if (!ficha) return responder(w, telefone, resposta.fichaNaoAchada(n));
  await db.comprovante.updateMany({ where: { id: { in: pendentes.map((p) => p.id) } }, data: { fichaId: ficha.id, ligadoPor: "nº informado na conversa" } });
  await registrar(null, "comprovante_ligado", { ...onde(ficha), detalhe: `${pendentes.length} comprovante(s) de ${telefone}: nº informado na conversa` });
  return responder(w, telefone, resposta.ligado(numeroFicha(ficha.numero), ficha.missao));
}
