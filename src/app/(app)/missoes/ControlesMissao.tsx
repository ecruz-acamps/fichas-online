"use client";

import { useActionState, useState, useTransition } from "react";
import { abrirFichaAction, criarFaixaAction, excluirNumeroAction, liberarMissaoAction, sincronizarAction, type Estado } from "@/lib/actions";
import { semLimpar } from "../../semLimpar";

function Mensagem({ e }: { e: Estado }) {
  if (e?.erro) return <span className="text-sm text-[var(--signal)]">{e.erro}</span>;
  if (e?.ok) return <span className="text-sm text-[var(--success)]">{e.ok}</span>;
  return null;
}

export function LiberarMissao({ missaoId, rotulo }: { missaoId: number; rotulo: string }) {
  const [e, setE] = useState<Estado>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <>
      <button type="button" className="btn-link" disabled={ocupado} onClick={() => iniciar(async () => setE(await liberarMissaoAction(missaoId)))}>
        {rotulo}
      </button>
      <Mensagem e={e} />
    </>
  );
}

export function SincronizarMissao({ missaoId }: { missaoId: number }) {
  const [e, setE] = useState<Estado>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <>
      <button type="button" className="btn-link" disabled={ocupado} onClick={() => iniciar(async () => setE(await sincronizarAction(missaoId)))}>
        {ocupado ? "Sincronizando…" : "Sincronizar agora"}
      </button>
      <Mensagem e={e} />
    </>
  );
}

export function AbrirFecharFicha({ missaoId, aberta }: { missaoId: number; aberta: boolean }) {
  const [e, setE] = useState<Estado>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <>
      <span className={aberta ? "font-medium text-[var(--success)]" : "text-[var(--ink-soft)]/70"}>Ficha online {aberta ? "aberta" : "fechada"}</span>
      <button
        type="button"
        className="btn-link"
        disabled={ocupado}
        onClick={() => {
          if (aberta && !confirm("Fechar a ficha online? Ninguém consegue preencher até abrir de novo.")) return;
          iniciar(async () => setE(await abrirFichaAction(missaoId, !aberta)));
        }}
      >
        {aberta ? "Fechar" : "Abrir"}
      </button>
      <Mensagem e={e} />
    </>
  );
}

export function FaixaForm({ missaoId, nucleos, proximo }: { missaoId: number; nucleos: string[]; proximo: number }) {
  const [e, enviar, enviando] = useActionState(criarFaixaAction, null);
  return (
    <form onSubmit={semLimpar(enviar)} className="flex flex-wrap items-end gap-3 border-t border-[var(--line)] pt-3">
      <input type="hidden" name="missaoId" value={missaoId} />
      <label className="text-sm">
        Núcleo
        <select name="nucleo" required className="input mt-1" defaultValue="">
          <option value="" disabled>
            Escolha
          </option>
          {nucleos.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        De
        <input name="de" type="number" min={1} defaultValue={proximo} required className="input mt-1 w-24" />
      </label>
      <label className="text-sm">
        Até
        <input name="ate" type="number" min={1} required className="input mt-1 w-24" />
      </label>
      <button className="btn-primary px-4 py-2 text-sm" disabled={enviando || !nucleos.length}>
        Criar fichas
      </button>
      <Mensagem e={e} />
    </form>
  );
}

export function ExcluirNumero({ missaoId }: { missaoId: number }) {
  const [numero, setNumero] = useState("");
  const [e, setE] = useState<Estado>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label>
        Excluir nº não preenchido
        <input value={numero} onChange={(x) => setNumero(x.target.value)} type="number" min={1} className="input mt-1 w-24" />
      </label>
      <button
        type="button"
        className="btn-danger-link"
        disabled={ocupado || !numero}
        onClick={() => {
          if (!confirm(`Excluir o nº ${numero}? O cartão dele deixa de valer.`)) return;
          iniciar(async () => setE(await excluirNumeroAction(missaoId, Number(numero))));
        }}
      >
        Excluir
      </button>
      <Mensagem e={e} />
    </div>
  );
}
