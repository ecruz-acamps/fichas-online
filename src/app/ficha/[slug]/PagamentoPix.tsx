"use client";

import { useState } from "react";
import { copiar } from "../../(app)/m/[missao]/[nucleo]/CopiarCartao";
import type { PixDaFicha } from "@/lib/pagamento";

// Pagamento da inscrição pela ficha online: QR Code para ler com o app do banco, ou o código para copiar e colar
export default function PagamentoPix({ pix, valor, contato }: { pix: PixDaFicha; valor: number | null; contato: string | null }) {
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
          {contato && <p className="text-xs text-[var(--ink-soft)]">Depois de pagar, envie o comprovante identificado (com o seu nome) para {contato}.</p>}
        </div>
      </div>
    </div>
  );
}
