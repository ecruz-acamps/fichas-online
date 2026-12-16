"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { COR_SITUACAO, filtrarFichas, numeroFicha, ROTULO_ENVIO, ROTULO_SITUACAO, SITUACOES, telefone, type FichaLista } from "@/lib/regras";

export default function ListaFichas({ fichas, base }: { fichas: FichaLista[]; base: string }) {
  const [situacao, setSituacao] = useState("");
  const [busca, setBusca] = useState("");
  const lista = useMemo(() => filtrarFichas(fichas, situacao, busca), [fichas, situacao, busca]);
  const conta = (s: string) => fichas.filter((f) => f.situacao === s).length;

  return (
    <section className="card p-4">
      <div className="flex flex-wrap gap-3">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nº, nome ou celular" className="input max-w-xs" />
        <select value={situacao} onChange={(e) => setSituacao(e.target.value)} className="input max-w-xs">
          <option value="">Todas as situações ({fichas.length})</option>
          {SITUACOES.map((s) => (
            <option key={s} value={s}>
              {ROTULO_SITUACAO[s]} ({conta(s)})
            </option>
          ))}
        </select>
      </div>
      {fichas.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--ink-soft)]/70">Ainda não há fichas criadas para este núcleo nesta missão. O administrador do app cria as faixas em Missões.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-[var(--ink-soft)]/70">
              <tr>
                <th className="py-2 pr-3">Nº</th>
                <th className="py-2 pr-3">Nome</th>
                <th className="py-2 pr-3">Celular</th>
                <th className="py-2 pr-3">Situação</th>
                <th className="py-2 pr-3">Quadrante</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {lista.map((f) => (
                <tr key={f.numero} className="hover:bg-[var(--sky-soft)]/40">
                  <td className="py-2 pr-3 font-mono">
                    <Link href={`${base}/${f.numero}`} className="btn-link">
                      {numeroFicha(f.numero)}
                    </Link>
                  </td>
                  <td className="py-2 pr-3">{f.nome ?? <span className="text-[var(--ink-soft)]/50">—</span>}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">{telefone(f.celular) || "—"}</td>
                  <td className="py-2 pr-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${COR_SITUACAO[f.situacao]}`}>{ROTULO_SITUACAO[f.situacao]}</span>
                    {f.motivoDevolucao && <span className="block text-xs text-[var(--signal)]">{f.motivoDevolucao}</span>}
                  </td>
                  <td className={`py-2 pr-3 text-xs ${f.envio === "ERRO" ? "text-[var(--signal)]" : ""}`}>{f.envio ? ROTULO_ENVIO[f.envio] : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {lista.length === 0 && <p className="mt-3 text-sm text-[var(--ink-soft)]/70">Nenhuma ficha com esse filtro.</p>}
        </div>
      )}
    </section>
  );
}
