"use client";

import { useState, useTransition } from "react";
import { chaveLegivel, favorecidoLegivel, lerPix } from "@/lib/pix";
import { salvarPixAction } from "./actions";

// Sistema › Geral › Pagamento (Pix): o código copia e cola que a ficha online mostra, com o QR Code
export default function ConfigPix({ inicial }: { inicial: string }) {
  const [codigo, setCodigo] = useState(inicial);
  const [salvo, setSalvo] = useState(inicial);
  const [msg, setMsg] = useState<{ ok?: string; erro?: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const lido = codigo.trim() ? lerPix(codigo) : null;

  return (
    <div className="card space-y-3 p-4">
      <p className="text-sm text-[var(--ink-soft)]/80">
        A ficha online mostra este Pix para a pessoa pagar a inscrição: o QR Code, o botão de copiar o código, o favorecido e a chave. Ele
        aparece nos termos e na tela de ficha enviada. Cole aqui o <strong>Pix copia e cola</strong> gerado no banco (sem valor fixo, para
        servir a qualquer acampamento). Deixe em branco para não mostrar.
      </p>
      <textarea
        value={codigo}
        onChange={(e) => {
          setCodigo(e.target.value);
          setMsg(null);
        }}
        rows={3}
        placeholder="00020101021126…"
        className="input font-mono text-xs"
        aria-label="Pix copia e cola"
      />
      {lido && (
        <p className={`text-sm ${lido.ok ? "text-[var(--ink-soft)]" : "text-[var(--signal)]"}`}>
          {lido.ok ? `Favorecido: ${favorecidoLegivel(lido.pix.favorecido)} · chave ${chaveLegivel(lido.pix.chave)}${lido.pix.valor ? ` · valor fixo R$ ${lido.pix.valor.toFixed(2).replace(".", ",")}` : ""}` : lido.erro}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          className="btn-primary px-4 py-2 text-sm"
          disabled={ocupado || codigo === salvo || (lido !== null && !lido.ok)}
          onClick={() =>
            iniciar(async () => {
              const r = await salvarPixAction(codigo);
              setMsg(r);
              if (r.codigo !== undefined) {
                setCodigo(r.codigo);
                setSalvo(r.codigo);
              }
            })
          }
        >
          Salvar
        </button>
        {msg?.erro && <p className="text-sm text-[var(--signal)]">{msg.erro}</p>}
        {msg?.ok && <p className="text-sm text-[var(--success)]">{msg.ok}</p>}
      </div>
    </div>
  );
}
