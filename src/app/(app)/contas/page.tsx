import { exigirAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import * as q from "@/lib/quadrante";
import { dataHora } from "@/lib/regras";
import ContaForm from "./ContaForm";
import { formatarCelularConta } from "@/lib/regras";

// Administrador do app: cria as contas (uma por pessoa) e escolhe os núcleos de cada uma.
export default async function Contas() {
  await exigirAdmin();
  const [contas, st] = await Promise.all([
    db.conta.findMany({ include: { nucleos: { select: { nucleo: true } } }, orderBy: [{ ativa: "desc" }, { nome: "asc" }] }),
    q.status(),
  ]);
  const nucleos = st.ok ? st.dados.nucleos : [];
  return (
    <div className="space-y-6">
      <h1 className="page-title">Contas</h1>
      {!st.ok && <p className="card p-4 text-sm text-[var(--signal)]">Lista de núcleos indisponível: {st.erro}</p>}
      <section className="card p-4">
        <h2 className="mb-3 font-medium text-[var(--ink)]">Nova conta</h2>
        <ContaForm nucleos={nucleos} />
      </section>
      <section className="space-y-3">
        {contas.map((c) => (
          <details key={c.id} className="card p-4">
            <summary className="cursor-pointer">
              <span className={c.ativa ? "font-medium" : "text-[var(--ink-soft)]/50 line-through"}>{c.nome}</span>{" "}
              <span className="text-sm text-[var(--ink-soft)]/70">
                {c.email}
                {c.admin ? " · administrador" : ""}
                {c.senha ? "" : " · só Microsoft"}
                {c.celular ? ` · WhatsApp ${formatarCelularConta(c.celular)}` : ""}
                {" · "}
                {c.nucleos.map((n) => n.nucleo).join(", ") || "sem núcleo"}
                {" · último acesso "}
                {dataHora(c.ultimoAcessoEm?.toISOString())}
              </span>
            </summary>
            <div className="mt-3">
              <ContaForm
                nucleos={nucleos}
                conta={{ id: c.id, nome: c.nome, email: c.email, admin: c.admin, ativa: c.ativa, nucleos: c.nucleos.map((n) => n.nucleo), celular: c.celular }}
              />
            </div>
          </details>
        ))}
      </section>
    </div>
  );
}
