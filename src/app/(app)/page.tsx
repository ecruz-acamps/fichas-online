import Link from "next/link";
import { exigirConta } from "@/lib/auth";
import { db } from "@/lib/db";
import { caminhoNucleo } from "@/lib/regras";

const data = (d: string | null) => (d ? d.split("-").reverse().join("/") : null);

// missões liberadas aqui (Missões) × núcleos desta conta, com quantas fichas cada núcleo tem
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
  const missoes = await db.missao.findMany({ orderBy: { id: "desc" } });
  const contagem = await db.ficha.groupBy({
    by: ["missaoId", "nucleo", "status"],
    where: { nucleo: { in: conta.nucleos } },
    _count: { _all: true },
  });
  const conta_ = (missaoId: number, nucleo: string, status?: string) =>
    contagem.filter((c) => c.missaoId === missaoId && c.nucleo === nucleo && (!status || c.status === status)).reduce((n, c) => n + c._count._all, 0);
  return (
    <div className="space-y-6">
      <h1 className="page-title">Fichas online</h1>
      {missoes.length === 0 && <p className="card p-4 text-sm text-[var(--ink-soft)]/80">Nenhuma missão com ficha online no momento.</p>}
      {missoes.map((m) => (
          <section key={m.id} className="card p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-medium text-[var(--ink)]">{m.nome}</h2>
              <span className="text-xs text-[var(--ink-soft)]/70">
                {[data(m.dataInicio), data(m.dataFim)].filter(Boolean).join(" a ")}
                {" · "}
                {m.fichaAberta ? "ficha online aberta" : "ficha online fechada"}
              </span>
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {conta.nucleos.map((n) => (
                <li key={n}>
                  <Link href={caminhoNucleo(m.id, n)} className="block rounded-lg border border-[var(--line)] px-3 py-2 hover:border-[var(--sky)] hover:bg-[var(--sky-soft)]">
                    <span className="block">{n}</span>
                    <span className="text-xs text-[var(--ink-soft)]/70">
                      {conta_(m.id, n)} fichas · {conta_(m.id, n, "ENVIADA")} aguardando · {conta_(m.id, n, "APROVADA")} aprovadas
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
