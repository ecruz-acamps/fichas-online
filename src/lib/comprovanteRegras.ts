// Comprovante de pagamento pelo WhatsApp: regras puras (sem banco nem rede), testadas em comprovanteRegras.test.ts.

export const TAMANHO_MAXIMO_COMPROVANTE = 8 * 1024 * 1024;
// o nº que a pessoa escreveu vale para o comprovante que chegar do mesmo celular até 48 h depois (e vice-versa)
export const VALIDADE_CONTEXTO_MS = 48 * 3600_000;
// só fichas preenchidas nos últimos 180 dias: o mesmo celular numa missão antiga não confunde
export const JANELA_FICHAS_DIAS = 180;

// Quem mandou, pelo evento da Orkesio: author.phone (só dígitos) ou o chat_id "5548...@s.whatsapp.net".
export function telefoneDoRemetente(m: { author?: { phone?: string; id?: string } | null; chat_id?: string } | null | undefined): string | null {
  const bruto = m?.author?.phone || (m?.chat_id?.endsWith("@s.whatsapp.net") ? m.chat_id.split("@")[0] : "") || "";
  const d = bruto.replace(/\D/g, "");
  return /^55\d{10,11}$/.test(d) ? d : null;
}

// O celular da ficha fica como DDD + número (10 ou 11 dígitos). O WhatsApp às vezes identifica números antigos sem o
// 9º dígito (55 48 9999-0000): devolve as duas formas, para achar a ficha de qualquer jeito.
export function celularesPossiveis(telefone55: string): string[] {
  const local = telefone55.replace(/^55/, "");
  const ddd = local.slice(0, 2), resto = local.slice(2);
  if (resto.length === 9 && resto.startsWith("9")) return [local, ddd + resto.slice(1)];
  if (resto.length === 8 && /^[6-9]/.test(resto)) return [local, `${ddd}9${resto}`];
  return [local];
}

// "ficha 12", "nº 012", "n° 7", "número 15", "#12" ou a mensagem só com o número: o nº da ficha. Outros números
// soltos no texto (valor pago, telefone) não contam.
export function numeroInformado(texto: string | null | undefined): number | null {
  const t = String(texto ?? "").trim();
  const so = t.match(/^(?:n[º°o.]?\s*)?(\d{1,4})$/i);
  const com = t.match(/(?:ficha|n[º°]|n\.|n[uú]mero|#)\s*(?:n[º°o.]?\s*)?(\d{1,4})\b/i);
  const n = Number((so ?? com)?.[1]);
  return n > 0 ? n : null;
}

// foto ou PDF; áudio, figurinha, vídeo e texto não são comprovante
export function ehComprovante(tipo: string | undefined, mime: string | undefined): boolean {
  const m = String(mime ?? "").toLowerCase();
  if (tipo === "image") return m === "" || m.startsWith("image/");
  if (tipo === "document") return m === "application/pdf" || m.startsWith("image/");
  return false;
}

export function extensao(mime: string): string {
  if (mime === "application/pdf") return "pdf";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

// respostas automáticas para quem mandou
export const resposta = {
  recebido: (numero: string, missao: string) =>
    `Recebemos o seu comprovante da ficha nº *${numero}* (${missao}). Obrigado! 🙏\n\nA equipe do acampamento ainda confere o pagamento no extrato.`,
  qualFicha: () =>
    "Recebemos o seu comprovante! 🙏 Não achamos uma ficha com este celular: responda com o *número da ficha* (ex.: ficha 12) para colocarmos o comprovante nela.",
  variasFichas: (numeros: string[]) =>
    `Recebemos o seu comprovante! 🙏 Este celular está em mais de uma ficha (${numeros.map((n) => `nº ${n}`).join(", ")}): responda com o *número da ficha* deste comprovante.`,
  ligado: (numero: string, missao: string) => `Pronto: o comprovante foi colocado na ficha nº *${numero}* (${missao}). Obrigado! 🙏`,
  fichaNaoAchada: (n: number) =>
    `Não achamos a ficha nº ${n} entre as fichas preenchidas. Confira o número no cartão da ficha ou fale com o seu núcleo.`,
  grande: () => "Recebemos o arquivo, mas ele é grande demais. Mande uma foto ou o PDF do comprovante do banco.",
};

// Entre as fichas com o nº que a pessoa escreveu (uma por missão aberta), qual é: a da missão citada no texto
// (o botão da ficha manda "Comprovante da ficha nº 012 (25º Sênior)"), senão a do celular de quem mandou, senão a única.
export type Candidata = { id: number; missao: string; celular: string | null };
export function escolherFicha(candidatas: Candidata[], texto: string, celulares: string[]): Candidata | null {
  if (candidatas.length <= 1) return candidatas[0] ?? null;
  const t = normalizar(texto);
  const pelaMissao = candidatas.filter((c) => t.includes(normalizar(c.missao)));
  if (pelaMissao.length === 1) return pelaMissao[0];
  const peloCelular = candidatas.filter((c) => c.celular && celulares.includes(c.celular));
  return peloCelular.length === 1 ? peloCelular[0] : null;
}

const normalizar = (s: string) => s.replace(/[º°]/g, "o").replace(/ª/g, "a").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

// texto do botão "Enviar comprovante pelo WhatsApp" da ficha (a pessoa manda e, em seguida, a foto)
export const textoDoBotao = (numero: string, missao: string) => `Comprovante da ficha nº ${numero} (${missao})`;

// o arquivo é mesmo o que diz ser (JPEG, PNG, WebP ou PDF)? Devolve o tipo certo, ou null.
export function tipoDoArquivo(b: Uint8Array): string | null {
  const ini = (bytes: number[], de = 0) => bytes.every((x, i) => b[de + i] === x);
  if (ini([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (ini([0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (ini([0x52, 0x49, 0x46, 0x46]) && ini([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  if (ini([0x25, 0x50, 0x44, 0x46])) return "application/pdf";
  return null;
}
