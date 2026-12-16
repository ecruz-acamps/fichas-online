import Link from "next/link";
import { exigirConta } from "@/lib/auth";
import * as q from "@/lib/quadrante";
import { caminhoNucleo } from "@/lib/regras";

const data = (d: string | null) => (d ? d.split("-").reverse().join("/") : null);

// missões que o Quadrante libera para os núcleos × núcleos desta conta
export default async function Inicio() {
  const conta = await exigirConta();
  if (!conta.nucleos.length) {
    return (
      <div className="card p-5">
        <h1 className="page-title">Olá, {conta.nome.split(" ")[0]}</h1>
        <p className="mt-2 text-sm">
          Sua conta ainda não acompanha nenhum núcleo.{" "}
          {conta.admin ? (
            <>
              Escolha os seus em <Link href="/contas" className="btn-link">Contas</Link>.
            </>
          ) : (
            "Peça ao administrador do app para liberar o seu núcleo."
          )}
        </p>
      </div>
    );
  }
  const r = await q.missoes();
  return (
    <div className="space-y-6">
      <h1 className="page-title">Fichas online</h1>
      {!r.ok && <p className="card p-4 text-sm text-[var(--signal)]">{r.erro}</p>}
      {r.ok && r.dados.missoes.length === 0 && (
        <p className="card p-4 text-sm text-[var(--ink-soft)]/80">Nenhuma missão com ficha online no momento.</p>
      )}
      {r.ok &&
        r.dados.missoes.map((m) => (
          <section key={m.id} className="card p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-medium text-[var(--ink)]">{m.nome}</h2>
              <span className="text-xs text-[var(--ink-soft)]/70">
                {[data(m.dataInicio), data(m.dataFim)].filter(Boolean).join(" a ")}
                {" · "}
                {m.fichaOnlineAberta ? "ficha online aberta" : "ficha online fechada"}
              </span>
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {conta.nucleos.map((n) => (
                <li key={n}>
                  <Link href={caminhoNucleo(m.id, n)} className="block rounded-lg border border-[var(--line)] px-3 py-2 hover:border-[var(--sky)] hover:bg-[var(--sky-soft)]">
                    {n}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
