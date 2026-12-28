import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirNucleo } from "@/lib/auth";
import { fichasDoNucleo } from "@/lib/nucleo";
import { linkFicha } from "@/lib/link";
import { lerModelos } from "@/lib/mensagensConfig";
import { caminhoNucleo, dataHora, lerParametros, numeroFicha } from "@/lib/regras";
import ListaFichas from "./ListaFichas";

type Props = { params: Promise<{ missao: string; nucleo: string }> };

export default async function FichasDoNucleo({ params }: Props) {
  const p = lerParametros(await params);
  if (!p) notFound();
  await exigirNucleo(p.nucleo);
  const r = await fichasDoNucleo(p.missaoId, p.nucleo);
  if (!r) notFound();
  const { missao, resumo, fichas, desistencias } = r;
  const [link, modelos] = await Promise.all([linkFicha(missao.slug), lerModelos()]);
  const cards: [string, number, string?][] = [
    ["Recebidas", resumo.recebidas],
    ["Preenchidas", resumo.preenchidas],
    ["Aguardando o núcleo", resumo.aguardando, "text-[var(--amber)]"],
    ["Devolvidas", resumo.devolvidas, "text-[var(--signal)]"],
    ["Aprovadas", resumo.aprovadas, "text-[var(--success)]"],
    ["Faltam preencher", resumo.faltam],
    ["Fichas de papel", resumo.usadasNoPapel],
    ["Desistências", resumo.desistencias, "text-[var(--purple)]"],
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[var(--sky)]">
            {missao.nome} · ficha online {missao.fichaAberta ? "aberta" : "fechada"}
          </p>
          <h1 className="page-title">{p.nucleo}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a href={`/ficha/${missao.slug}/previa`} target="_blank" rel="noopener" className="btn-link text-sm">
            Pré-visualizar a ficha
          </a>
          <Link href={`${caminhoNucleo(p.missaoId, p.nucleo)}/cartoes`} className="btn-primary px-4 py-2 text-sm">
            Cartões (imprimir ou WhatsApp)
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {cards.map(([rotulo, valor, cor]) => (
          <div key={rotulo} className="stat-card">
            <p className="text-xs text-[var(--ink-soft)]/70">{rotulo}</p>
            <p className={`stat-value text-2xl ${cor ?? "text-[var(--ink)]"}`}>{valor}</p>
          </div>
        ))}
      </div>
      <ListaFichas fichas={fichas} base={caminhoNucleo(p.missaoId, p.nucleo)} missaoId={p.missaoId} nucleo={p.nucleo} missaoNome={missao.nome} link={link} modeloCartao={modelos.cartao} />
      {desistencias.length > 0 && (
        <section className="card p-4">
          <h2 className="font-medium text-[var(--ink)]">Desistências</h2>
          <ul className="mt-2 divide-y divide-[var(--line)] text-sm">
            {desistencias.map((d) => (
              <li key={d.id} className="py-2">
                <strong>nº {numeroFicha(d.numero)}</strong> · {d.nome} · {dataHora(d.desistiuEm.toISOString())}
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
