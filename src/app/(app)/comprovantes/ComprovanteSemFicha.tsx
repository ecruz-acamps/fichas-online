"use client";

import { useState, useTransition } from "react";
import { apagarComprovanteAction, ligarComprovanteAction } from "@/lib/actionsComprovantes";

// comprovante que o app não soube de qual ficha é: o administrador informa a missão e o nº
export default function ComprovanteSemFicha(p: { id: number; resumo: string; pdf: boolean; missoes: { id: number; nome: string }[] }) {
  const [missao, setMissao] = useState(String(p.missoes[0]?.id ?? ""));
  const [numero, setNumero] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; erro?: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const rodar = (acao: () => Promise<{ ok?: string; erro?: string }>) => iniciar(async () => setMsg(await acao()));

  return (
    <li className="space-y-2 py-3 text-sm" data-sem-ficha={p.id}>
      <p>
        <a href={`/api/comprovantes/${p.id}`} target="_blank" rel="noopener" className="btn-link">
          {p.pdf ? "Ver comprovante (PDF)" : "Ver comprovante"}
        </a>{" "}
        <span className="text-[var(--ink-soft)]">{p.resumo}</span>
      </p>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          rodar(() => ligarComprovanteAction(p.id, Number(missao), Number(numero)));
        }}
      >
        <select value={missao} onChange={(e) => setMissao(e.target.value)} className="input w-auto" aria-label="Missão" required>
          {p.missoes.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nome}
            </option>
          ))}
        </select>
        <input value={numero} onChange={(e) => setNumero(e.target.value)} inputMode="numeric" placeholder="Nº da ficha" aria-label="Nº da ficha" className="input w-28" required />
        <button className="btn-primary px-3 py-1.5 text-sm" disabled={ocupado}>
          Colocar na ficha
        </button>
        <button
          type="button"
          className="btn-danger-link text-sm"
          disabled={ocupado}
          onClick={() => confirm("Apagar este comprovante? Não dá para desfazer.") && rodar(() => apagarComprovanteAction(p.id))}
        >
          Apagar
        </button>
      </form>
      {msg?.ok && <p className="text-[var(--success)]">{msg.ok}</p>}
      {msg?.erro && <p className="text-[var(--signal)]">{msg.erro}</p>}
    </li>
  );
}
