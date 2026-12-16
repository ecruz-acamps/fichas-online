"use client";

import { useActionState } from "react";
import { trocarMinhaSenhaAction } from "@/lib/actions";
import { SENHA_MIN } from "@/lib/regras";
import { semLimpar } from "../../semLimpar";

export default function SenhaForm({ temSenha }: { temSenha: boolean }) {
  const [estado, enviar, enviando] = useActionState(trocarMinhaSenhaAction, null);
  return (
    <form onSubmit={semLimpar(enviar)} className="max-w-sm space-y-3">
      {temSenha && <input name="atual" type="password" required autoComplete="current-password" placeholder="Senha atual" className="input" />}
      <input name="nova" type="password" required minLength={SENHA_MIN} autoComplete="new-password" placeholder={`Nova senha (${SENHA_MIN}+ caracteres)`} className="input" />
      <input name="repetir" type="password" required autoComplete="new-password" placeholder="Repita a nova senha" className="input" />
      <button className="btn-primary px-4 py-2 text-sm" disabled={enviando}>
        Salvar
      </button>
      {estado?.erro && <p className="text-sm text-[var(--signal)]">{estado.erro}</p>}
      {estado?.ok && <p className="text-sm text-[var(--success)]">{estado.ok}</p>}
    </form>
  );
}
