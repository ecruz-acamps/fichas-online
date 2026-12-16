"use client";

import Image from "next/image";
import { useActionState } from "react";
import FaixaTribos from "../FaixaTribos";
import { entrarAction } from "@/lib/actions";
import { semLimpar } from "../semLimpar";

export default function LoginForm({ erroExterno, microsoft }: { erroExterno: string | null; microsoft: boolean }) {
  const [estado, entrar, entrando] = useActionState(entrarAction, null);
  const erro = estado?.erro ?? erroExterno;
  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--ink)]">
      <form onSubmit={semLimpar(entrar)} className="relative bg-[var(--card)] rounded-lg shadow-2xl p-8 pt-9 w-full max-w-sm space-y-5 border border-[var(--line)] overflow-hidden">
        <FaixaTribos className="absolute inset-x-0 top-0 h-1.5" />
        <div className="text-center">
          <Image src="/logo.png" alt="Acampamento São Padre Pio" width={96} height={96} priority className="mx-auto mb-3 h-24 w-24" />
          <h1 className="font-[var(--font-spectral)] text-3xl text-[var(--ink)]">Quadrante Núcleos</h1>
          <p className="text-xs uppercase tracking-[0.25em] text-[var(--sky)] mt-1">Fichas online do seu núcleo</p>
        </div>
        <div className="space-y-3">
          <input name="email" type="email" required autoComplete="username" placeholder="E-mail" className="input" />
          <input name="senha" type="password" required autoComplete="current-password" placeholder="Senha" className="input" />
        </div>
        {erro && <p className="text-[var(--signal)] text-sm">{erro}</p>}
        <button disabled={entrando} className="btn-primary w-full py-2.5">
          {entrando ? "Entrando..." : "Entrar"}
        </button>
        {microsoft && (
          <>
            <div className="flex items-center gap-3 text-xs text-[var(--sky)]">
              <div className="h-px flex-1 bg-[var(--line)]" />
              ou
              <div className="h-px flex-1 bg-[var(--line)]" />
            </div>
            <a
              href="/api/auth/microsoft"
              className="flex items-center justify-center gap-2 w-full py-2.5 rounded border border-[var(--line)] text-sm text-[var(--ink)] hover:bg-black/5 transition"
            >
              <svg width="16" height="16" viewBox="0 0 21 21" aria-hidden>
                <rect x="1" y="1" width="9" height="9" fill="#F25022" />
                <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
                <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
                <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
              </svg>
              Entrar com Microsoft
            </a>
          </>
        )}
        <p className="text-center text-xs text-[var(--ink-soft)]/60">Sem conta? Peça ao administrador do app.</p>
      </form>
    </main>
  );
}
