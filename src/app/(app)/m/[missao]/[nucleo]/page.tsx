import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirNucleo } from "@/lib/auth";
import * as q from "@/lib/quadrante";
import { caminhoNucleo, dataHora, lerParametros, numeroFicha } from "@/lib/regras";
import ListaFichas from "./ListaFichas";

type Props = { params: Promise<{ missao: string; nucleo: string }> };

export default async function FichasDoNucleo({ params }: Props) {
  const p = lerParametros(await params);
  if (!p) notFound();
  const conta = await exigirNucleo(p.nucleo);
  const r = await q.fichasDoNucleo(conta, p.missaoId, p.nucleo);
  if (!r.ok) {
    if (r.status === 404) notFound();
    return <p className="card p-4 text-sm text-[var(--signal)]">{r.erro}</p>;
  }
  const { missao, resumo, fichas, desistencias } = r.dados;
  const cards: [string, number, string?][] = [
    ["Recebidas", resumo.recebidas],
    ["Preenchidas", resumo.preenchidas],
    ["Aguardando conferência", resumo.aguardando, "text-[var(--amber)]"],
    ["Devolvidas", resumo.devolvidas, "text-[var(--signal)]"],
    ["Confirmadas", resumo.confirmadas, "text-[var(--success)]"],
    ["Faltam preencher", resumo.faltam],
    ["Usadas no papel", resumo.usadasNoPapel],
    ["Desistências", resumo.desistencias, "text-[var(--purple)]"],
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[var(--sky)]">{missao.nome}</p>
          <h1 className="page-title">{p.nucleo}</h1>
        </div>
        <Link href={`${caminhoNucleo(p.missaoId, p.nucleo)}/cartoes`} className="btn-primary px-4 py-2 text-sm">
          Imprimir cartões
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map(([rotulo, valor, cor]) => (
          <div key={rotulo} className="stat-card">
            <p className="text-xs text-[var(--ink-soft)]/70">{rotulo}</p>
            <p className={`stat-value text-2xl ${cor ?? "text-[var(--ink)]"}`}>{valor}</p>
          </div>
        ))}
      </div>
      <ListaFichas fichas={fichas} base={caminhoNucleo(p.missaoId, p.nucleo)} />
      {desistencias.length > 0 && (
        <section className="card p-4">
          <h2 className="font-medium text-[var(--ink)]">Desistências</h2>
          <ul className="mt-2 divide-y divide-[var(--line)] text-sm">
            {desistencias.map((d, i) => (
              <li key={i} className="py-2">
                <strong>nº {numeroFicha(d.numero)}</strong> · {d.nome} · {dataHora(d.desistiuEm)}
                <span className="block text-[var(--ink-soft)]/70">
                  {d.motivo} — por {d.desistiuPor}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
