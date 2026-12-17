"use client";

import { useActionState } from "react";
import { meuCelularAction } from "@/lib/actions";
import { semLimpar } from "../../semLimpar";

export default function CelularForm({ celular }: { celular: string }) {
  const [estado, enviar, enviando] = useActionState(meuCelularAction, null);
  return (
    <form onSubmit={semLimpar(enviar)} className="flex max-w-sm flex-wrap items-center gap-2">
      <input name="celular" type="tel" inputMode="tel" defaultValue={celular} placeholder="(48) 99999-0000" className="input flex-1" />
      <button className="btn-primary px-4 py-2 text-sm" disabled={enviando}>
        Salvar
      </button>
      {estado?.erro && <p className="w-full text-sm text-[var(--signal)]">{estado.erro}</p>}
      {estado?.ok && <p className="w-full text-sm text-[var(--success)]">{estado.ok}</p>}
    </form>
  );
}
