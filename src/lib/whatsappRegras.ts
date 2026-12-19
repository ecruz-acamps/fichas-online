// Regras puras do envio pelo WhatsApp (Orkesio, orkesio.com/docs), sem banco nem rede: testadas em whatsappRegras.test.ts.

// Celular da ficha (só dígitos, com DDD) no formato que a Orkesio espera em "to": só dígitos, com DDI (55 + DDD + número).
// null se não der para mandar (fixo, sem DDD, número estranho).
export function numeroWhatsapp(celular: string | null | undefined): string | null {
  const d = String(celular ?? "").replace(/\D/g, "");
  const local = d.length >= 12 && d.startsWith("55") ? d.slice(2) : d;
  // DDD (11–99) + celular de 9 dígitos começando com 9; aceita também o formato antigo de 8 dígitos
  if (!/^[1-9][1-9](9\d{8}|[6-9]\d{7})$/.test(local)) return null;
  return `55${local}`;
}

// Endereço da conta na Orkesio: aceita só o subdomínio ("equipe", de equipe.orkesio.dev), o endereço sem https ou a
// URL completa (com ou sem rota no fim). Fica sempre https://<host>, sem caminho.
export function lerEnderecoOrkesio(bruto: string): { url: string } | { erro: string } {
  let texto = String(bruto ?? "").trim().toLowerCase();
  if (!texto) return { erro: "Informe o subdomínio da sua conta na Orkesio (ex.: equipe, de equipe.orkesio.dev)." };
  if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(texto)) texto = `${texto}.orkesio.dev`;
  if (!/^[a-z][a-z0-9+.-]*:\/\//.test(texto)) texto = `https://${texto}`;
  let u: URL;
  try {
    u = new URL(texto);
  } catch {
    return { erro: "Endereço inválido. Exemplo: equipe ou https://equipe.orkesio.dev" };
  }
  if (u.protocol !== "https:") return { erro: "O endereço precisa ser https://" };
  if (u.username || u.password || u.search || u.hash || u.port) return { erro: "Use só o endereço da conta, sem usuário, senha, porta ou parâmetros." };
  if (!u.hostname.includes(".")) return { erro: "Endereço inválido. Exemplo: equipe ou https://equipe.orkesio.dev" };
  return { url: u.origin };
}

// falha antes de a conexão abrir: o pedido não saiu do servidor, então tentar de novo não manda a mensagem em dobro
// (a conta da Orkesio responde em mais de um IP; uma tentativa nova pode cair em outro)
const ANTES_DE_ENVIAR = ["UND_ERR_CONNECT_TIMEOUT", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH", "EAI_AGAIN"];
export function falhouAntesDeEnviar(e: unknown): boolean {
  return ANTES_DE_ENVIAR.includes(String((e as { cause?: { code?: string } } | null)?.cause?.code ?? ""));
}

// fetch que nem chegou a ter resposta: o Node põe o motivo em e.cause.code (DNS, conexão, certificado)
export function erroDeRedeOrkesio(e: unknown, url: string): string {
  const err = e as { name?: string; message?: string; cause?: { code?: string; message?: string } } | null;
  if (err?.name === "TimeoutError" || err?.name === "AbortError") return "A Orkesio não respondeu a tempo.";
  const code = String(err?.cause?.code ?? "");
  let host = url;
  try {
    host = new URL(url).hostname;
  } catch {}
  if (code === "ENOTFOUND") return `O endereço ${host} não foi encontrado: confira o endereço da conta em Sistema › WhatsApp (ex.: equipe, de equipe.orkesio.dev).`;
  if (code === "EAI_AGAIN") return `O servidor não conseguiu consultar o DNS de ${host} agora (internet ou DNS do servidor). Tente de novo em instantes.`;
  if (["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EHOSTUNREACH", "ENETUNREACH", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET"].includes(code))
    return `O servidor não conseguiu se conectar a ${host} (${code}): confira a internet ou o firewall do servidor.`;
  if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY|TLS|SSL/i.test(code))
    return `O certificado HTTPS de ${host} foi recusado (${code}): confira a data e hora do servidor e os certificados do sistema.`;
  const motivo = code || err?.cause?.message || err?.message || "erro desconhecido";
  return `Não foi possível falar com a Orkesio em ${host} (${motivo}).`;
}

// ID da inbox (cabeçalho "inboxid"): o painel da Orkesio mostra; o GET /access/me também lista
export function lerInboxId(bruto: string): { inbox: string } | { erro: string } {
  const inbox = String(bruto ?? "").trim();
  if (!inbox) return { erro: "Informe o ID da inbox (painel da Orkesio)." };
  if (inbox.length > 120 || !/^[A-Za-z0-9_.:@-]+$/.test(inbox)) return { erro: "ID da inbox inválido: copie o ID que aparece no painel da Orkesio." };
  return { inbox };
}

// Token guardado aparece só com o fim, na tela
export function mascararToken(token: string | null | undefined): string | null {
  if (!token) return null;
  return token.length <= 4 ? "••••" : `••••${token.slice(-4)}`;
}

// Erro da Orkesio ({"error": "<código>", "field": "...", "message": "..."}) em texto curto para a tela e o registro.
// O código é o estável; a mensagem só complementa.
export function erroDaOrkesio(status: number, corpo: unknown): string {
  const c = (corpo && typeof corpo === "object" ? corpo : {}) as Record<string, unknown>;
  const codigo = typeof c.error === "string" ? c.error : "";
  const msg = typeof c.message === "string" && c.message.trim() ? c.message.trim().slice(0, 200) : "";
  const campo = typeof c.field === "string" ? c.field : "";
  if (status === 401 || codigo === "unauthorized") return "Token recusado pela Orkesio. Confira o subdomínio e o token em Sistema › WhatsApp.";
  if (codigo === "forbidden" || (codigo === "invalid_request" && campo === "inboxid")) return "O token não abre essa inbox. Confira o ID da inbox em Sistema › WhatsApp.";
  if (codigo === "disconnected" || codigo === "inbox_not_paired") return "A inbox não está conectada ao WhatsApp. Conecte pelo QR Code no painel da Orkesio.";
  if (status === 429 || codigo === "rate_limited") return "A Orkesio pediu para esperar (muitas mensagens). Tente de novo em instantes.";
  if (codigo === "new_chat_limit") return "O WhatsApp limitou as conversas novas deste número por enquanto.";
  if (codigo === "account_restricted") return "O WhatsApp restringiu este número por enquanto.";
  if (codigo === "recipient_unavailable") return `Este celular não pode receber a mensagem${msg ? ` (${msg})` : ""}.`;
  if (codigo === "invalid_request" && campo === "to") return "Celular inválido para o WhatsApp.";
  return `A Orkesio respondeu ${status}${codigo ? ` (${codigo})` : ""}${msg ? `: ${msg}` : "."}`;
}

// Aviso ao coordenador do núcleo quando a ficha aprovada chega ao Quadrante: dali em diante, é com a secretaria
export function mensagemFichaNaSecretaria(f: { numero: string; nome: string | null; nucleo: string; missao: string }): string {
  return [
    "Paz e bem! ✅",
    "",
    `A ficha nº *${f.numero}*${f.nome ? ` (${f.nome})` : ""} do núcleo *${f.nucleo}*, no *${f.missao}*, está OK.`,
    "",
    "De agora em diante é com a secretaria: desistência ou correção desta ficha, fale com ela.",
  ].join("\n");
}

// Aviso ao coordenador do núcleo quando a pessoa preenche a ficha online (ou corrige a que foi devolvida)
export function mensagemFichaPreenchida(f: { numero: string; nome: string | null; nucleo: string; missao: string; link: string; corrigida: boolean }): string {
  return [
    "Paz e bem! 📝",
    "",
    `A ficha nº *${f.numero}*${f.nome ? ` (${f.nome})` : ""} do núcleo *${f.nucleo}*, no *${f.missao}*, ${f.corrigida ? "foi corrigida e enviada de novo" : "está preenchida"}.`,
    "",
    "Veja se está tudo OK e encaminhe para a secretaria (botão Aprovar):",
    f.link,
  ].join("\n");
}
