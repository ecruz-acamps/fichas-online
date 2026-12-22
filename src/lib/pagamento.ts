// Pix do pagamento da inscrição: o código copia e cola fica em Configuracao ("pix_codigo"), trocado em Sistema › Geral.
// A ficha online mostra o QR Code, o botão de copiar, o favorecido e a chave.
import "server-only";
import QRCode from "qrcode";
import { db } from "./db";
import { chaveLegivel, favorecidoLegivel, lerPix } from "./pix";
import { whatsappDosComprovantes } from "./comprovantes";

const CHAVE = "pix_codigo";

// whatsapp: número (55...) para onde mandar o comprovante, se o recebimento pelo WhatsApp está ligado
export type PixDaFicha = { codigo: string; chave: string; favorecido: string; qr: string; whatsapp: string | null };

export async function lerCodigoPix(): Promise<string | null> {
  const l = await db.configuracao.findUnique({ where: { chave: CHAVE } });
  return l?.valor.trim() || null;
}

export async function salvarCodigoPix(codigo: string | null) {
  await db.configuracao.upsert({ where: { chave: CHAVE }, create: { chave: CHAVE, valor: codigo ?? "" }, update: { valor: codigo ?? "" } });
}

// o que a ficha mostra; null se não há Pix configurado (ou o guardado não vale)
export async function pixDaFicha(): Promise<PixDaFicha | null> {
  const r = lerPix(await lerCodigoPix());
  if (!r.ok) return null;
  const [svg, whatsapp] = await Promise.all([
    QRCode.toString(r.pix.codigo, { type: "svg", margin: 1, errorCorrectionLevel: "M" }),
    whatsappDosComprovantes(),
  ]);
  return {
    codigo: r.pix.codigo,
    chave: chaveLegivel(r.pix.chave),
    favorecido: favorecidoLegivel(r.pix.favorecido),
    qr: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    whatsapp,
  };
}
