"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { desistenciaAction, trocarContraSenhaAction, type Estado } from "@/lib/actions";
import { numeroFicha } from "@/lib/regras";

type Props = { missaoId: number; nucleo: string; numero: number; contraSenha: string | null; podeDesistir: boolean; nome: string | null };

export default function AcoesFicha({ missaoId, nucleo, numero, contraSenha, podeDesistir, nome }: Props) {
  const [estado, setEstado] = useState<Estado>(null);
  const [ocupado, iniciar] = useTransition();
  const [desistindo, setDesistindo] = useState(false);
  const [motivo, setMotivo] = useState("");
  const router = useRouter();
  const senha = estado?.contraSenha ?? contraSenha;
  if (!senha && !podeDesistir) return null;

  return (
    <section className="card space-y-3 p-4">
      {senha && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span>
            Contra-senha: <strong className="font-mono text-lg tracking-widest">{senha}</strong>
          </span>
          <button
            type="button"
            className="btn-link"
            disabled={ocupado}
            onClick={() => {
              if (!confirm(`Trocar a contra-senha da ficha nº ${numeroFicha(numero)}? A atual deixa de valer, e o cartão impresso também.`)) return;
              iniciar(async () => setEstado(await trocarContraSenhaAction(missaoId, nucleo, numero)));
            }}
          >
            Trocar contra-senha (perdeu o cartão)
          </button>
        </div>
      )}
      {podeDesistir && !desistindo && (
        <button type="button" className="btn-danger-link text-sm" onClick={() => setDesistindo(true)}>
          Desistiu (liberar o nº)
        </button>
      )}
      {podeDesistir && desistindo && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!confirm(`Registrar a desistência${nome ? ` de ${nome}` : ""}? Os dados e a selfie são apagados e o nº ${numeroFicha(numero)} volta a ficar livre, com a mesma contra-senha.`)) return;
            iniciar(async () => {
              const r = await desistenciaAction(missaoId, nucleo, numero, motivo);
              setEstado(r);
              if (r?.ok) {
                setDesistindo(false);
                router.refresh();
              }
            });
          }}
        >
          <label className="block text-sm">
            Motivo da desistência
            <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} rows={2} className="input mt-1" required />
          </label>
          <div className="flex gap-3">
            <button className="btn-primary px-4 py-2 text-sm" disabled={ocupado || motivo.trim().length < 3}>
              Registrar desistência
            </button>
            <button type="button" className="btn-link text-sm" onClick={() => setDesistindo(false)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      {estado?.erro && <p className="text-sm text-[var(--signal)]">{estado.erro}</p>}
      {estado?.ok && <p className="text-sm text-[var(--success)]">{estado.ok}</p>}
    </section>
  );
}
