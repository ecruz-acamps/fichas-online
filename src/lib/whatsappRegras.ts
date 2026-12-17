// Regras puras do envio pelo WhatsApp (uazapi), sem banco nem rede: testadas em whatsappRegras.test.ts.

// Celular da ficha (só dígitos, com DDD) no formato que a uazapi espera: 55 + DDD + número.
// null se não der para mandar (fixo, sem DDD, número estranho).
export function numeroWhatsapp(celular: string | null | undefined): string | null {
  const d = String(celular ?? "").replace(/\D/g, "");
  const local = d.length >= 12 && d.startsWith("55") ? d.slice(2) : d;
  // DDD (11–99) + celular de 9 dígitos começando com 9; aceita também o formato antigo de 8 dígitos
  if (!/^[1-9][1-9](9\d{8}|[6-9]\d{7})$/.test(local)) return null;
  return `55${local}`;
}

// Endereço do servidor da uazapi digitado pelo administrador: só https, sem rota no fim.
export function lerUrlServidor(bruto: string): { url: string } | { erro: string } {
  const texto = String(bruto ?? "").trim();
  if (!texto) return { erro: "Informe o endereço do servidor da uazapi." };
  let u: URL;
  try {
    u = new URL(texto);
  } catch {
    return { erro: "Endereço inválido. Exemplo: https://suaempresa.uazapi.com" };
  }
  if (u.protocol !== "https:") return { erro: "O endereço precisa começar com https://" };
  if (u.username || u.password || u.search || u.hash) return { erro: "Use só o endereço do servidor, sem usuário, senha ou parâmetros." };
  // quem cola o endereço de uma rota (…/send/text, …/instance/status) fica com o servidor
  const caminho = u.pathname.replace(/\/+(send\/text|instance\/status)\/*$/i, "").replace(/\/+$/, "");
  return { url: `${u.origin}${caminho}` };
}

// Token guardado aparece só com o fim, na tela
export function mascararToken(token: string | null | undefined): string | null {
  if (!token) return null;
  return token.length <= 4 ? "••••" : `••••${token.slice(-4)}`;
}

// Mensagem de erro da uazapi (corpo JSON com "error" ou "message"), curta para a tela e o registro
export function erroDaUazapi(status: number, corpo: unknown): string {
  const c = (corpo && typeof corpo === "object" ? corpo : {}) as Record<string, unknown>;
  const msg = [c.error, c.message, (c.response as Record<string, unknown> | undefined)?.message].find((v) => typeof v === "string" && v.trim()) as
    | string
    | undefined;
  if (status === 401) return "Token recusado pela uazapi. Confira o token da instância em Sistema › WhatsApp.";
  if (status === 429) return "A uazapi pediu para esperar (muitas mensagens). Tente de novo em instantes.";
  return `A uazapi respondeu ${status}${msg ? `: ${msg.slice(0, 200)}` : "."}`;
}
