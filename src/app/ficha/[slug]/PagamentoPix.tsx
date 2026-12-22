"use client";

import { useState } from "react";
import { copiar } from "../../(app)/m/[missao]/[nucleo]/CopiarCartao";
import type { PixDaFicha } from "@/lib/pagamento";
import { textoDoBotao } from "@/lib/comprovanteRegras";
import { numeroFicha } from "@/lib/fichaOnlineRegras";

// Pagamento da inscrição pela ficha online: QR Code para ler com o app do banco, ou o código para copiar e colar
export default function PagamentoPix({ pix, valor, contato, numero, missao }: { pix: PixDaFicha; valor: number | null; contato: string | null; numero?: number; missao: string }) {
  // comprovante pelo WhatsApp do acampamento: o botão já escreve o nº da ficha, e o app coloca o comprovante nela
  const whatsapp = pix.whatsapp && `https://wa.me/${pix.whatsapp}?text=${encodeURIComponent(numero ? textoDoBotao(numeroFicha(numero), missao) : "Comprovante da ficha nº ")}`;
  const numeroLegivel = pix.whatsapp?.replace(/^55(\d\d)(\d{4,5})(\d{4})$/, "($1) $2-$3");
  const [estado, setEstado] = useState<"" | "ok" | "erro">("");
  return (
    <div className="rounded-lg border border-[var(--brass)]/40 bg-[var(--paper)] p-4 text-left text-sm" data-pix>
      <p className="font-medium text-[var(--ink)]">
        Pagamento por Pix{valor !== null && <> · <strong>R$ {valor.toFixed(2).replace(".", ",")}</strong></>}
      </p>
      <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        {/* eslint-disable-next-line @next/next/no-img-element -- QR Code gerado no servidor, em SVG */}
        <img src={pix.qr} alt="QR Code do Pix" width={168} height={168} className="shrink-0 rounded bg-white p-1" />
        <div className="w-full space-y-2">
          <p className="text-[var(--ink-soft)]">
            Abra o app do seu banco, escolha <strong>Pix</strong> e leia o QR Code, ou use <strong>Pix copia e cola</strong> com o código abaixo
            {valor !== null && <> e digite o valor de R$ {valor.toFixed(2).replace(".", ",")}</>}.
          </p>
          <button
            type="button"
            className="btn-primary px-4 py-2 text-sm"
            onClick={async () => setEstado((await copiar(pix.codigo)) ? "ok" : "erro")}
          >
            {estado === "ok" ? "Código copiado!" : "Copiar código Pix"}
          </button>
          {estado === "erro" && <p className="text-xs text-[var(--signal)]">Não deu para copiar: selecione o código abaixo e copie.</p>}
          <p className="break-all rounded bg-black/5 p-2 font-mono text-[0.65rem] leading-snug text-[var(--ink-soft)] select-all">{pix.codigo}</p>
          <p className="text-xs text-[var(--ink-soft)]">
            Favorecido: <strong>{pix.favorecido}</strong> · chave {pix.chave}
          </p>
          {whatsapp ? (
            <div className="space-y-2 rounded border border-[var(--line)] bg-white/60 p-3" data-comprovante>
              <p className="text-xs text-[var(--ink)]">
                <strong>Depois de pagar</strong>, mande o comprovante pelo WhatsApp {numeroLegivel}: toque no botão, envie a mensagem que já vem
                escrita e, logo depois, a <strong>foto ou o PDF do comprovante</strong>. Ele vai direto para a sua ficha.
              </p>
              <a href={whatsapp} target="_blank" rel="noopener" className="btn-primary inline-block px-4 py-2 text-sm">
                Enviar comprovante pelo WhatsApp
              </a>
            </div>
          ) : (
            contato && <p className="text-xs text-[var(--ink-soft)]">Depois de pagar, envie o comprovante identificado (com o seu nome) para {contato}.</p>
          )}
        </div>
      </div>
    </div>
  );
}
