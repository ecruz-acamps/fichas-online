import { exigirAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACOES, dataHora, numeroFicha, type Acao } from "@/lib/regras";

// quem fez o quê no app (os últimos 500)
export default async function Registro({ searchParams }: { searchParams: Promise<{ conta?: string }> }) {
  await exigirAdmin();
  const contaId = Number((await searchParams).conta) || undefined;
  const linhas = await db.registro.findMany({ where: contaId ? { contaId } : {}, orderBy: { em: "desc" }, take: 500 });
  return (
    <div className="space-y-4">
      <h1 className="page-title">Registro</h1>
      <div className="card overflow-x-auto p-4">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-[var(--ink-soft)]/70">
            <tr>
              <th className="py-2 pr-3">Quando</th>
              <th className="py-2 pr-3">Quem</th>
              <th className="py-2 pr-3">O quê</th>
              <th className="py-2 pr-3">Onde</th>
              <th className="py-2 pr-3">Detalhe</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {linhas.map((l) => (
              <tr key={l.id}>
                <td className="py-1.5 pr-3 whitespace-nowrap">{dataHora(l.em.toISOString())}</td>
                <td className="py-1.5 pr-3">
                  {l.contaId ? <a href={`/registro?conta=${l.contaId}`} className="btn-link">{l.contaNome}</a> : l.contaNome}
                </td>
                <td className="py-1.5 pr-3">{ACOES[l.acao as Acao] ?? l.acao}</td>
                <td className="py-1.5 pr-3">{[l.nucleo, l.numero ? `nº ${numeroFicha(l.numero)}` : null].filter(Boolean).join(" · ") || "—"}</td>
                <td className="py-1.5 pr-3 text-[var(--ink-soft)]/80">{l.detalhe ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {linhas.length === 0 && <p className="text-sm text-[var(--ink-soft)]/70">Nada registrado ainda.</p>}
      </div>
    </div>
  );
}
