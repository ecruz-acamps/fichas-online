"use client";

import { useState } from "react";

// copia a mensagem do cartão (nº, contra-senha e endereço) para colar no WhatsApp da pessoa
export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // sem HTTPS (acesso pelo IP da rede local) o navegador não libera a área de transferência: cópia pelo jeito antigo
    const area = document.createElement("textarea");
    area.value = texto;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

// usado nos cartões e na lista de fichas do núcleo (compacto)
export default function CopiarCartao({ texto, compacto = false }: { texto: string; compacto?: boolean }) {
  const [estado, setEstado] = useState<"" | "ok" | "erro">("");
  return (
    <div className={`${compacto ? "" : "mt-3 "}flex flex-wrap items-center gap-2 print:hidden`}>
      <button
        type="button"
        className="btn-primary px-3 py-1 text-xs"
        onClick={async () => {
          setEstado((await copiar(texto)) ? "ok" : "erro");
          setTimeout(() => setEstado(""), 2500);
        }}
      >
        {estado === "ok" ? "✓ Copiado" : "Copiar"}
      </button>
      <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer" className="btn-link text-xs">
        {compacto ? "WhatsApp" : "Abrir no WhatsApp"}
      </a>
      {estado === "erro" && <span className="text-xs text-[var(--signal)]">Não deu para copiar. Use “Abrir no WhatsApp”.</span>}
    </div>
  );
}
