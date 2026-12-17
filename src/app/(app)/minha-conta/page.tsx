import { exigirConta } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatarCelularConta } from "@/lib/regras";
import SenhaForm from "./SenhaForm";
import CelularForm from "./CelularForm";

export default async function MinhaConta() {
  const conta = await exigirConta();
  const dados = await db.conta.findUnique({ where: { id: conta.id }, select: { celular: true } });
  return (
    <div className="space-y-4">
      <h1 className="page-title">Minha conta</h1>
      <div className="card space-y-1 p-4 text-sm">
        <p>{conta.nome}</p>
        <p className="text-[var(--ink-soft)]/70">{conta.email}</p>
        <p className="text-[var(--ink-soft)]/70">Núcleos: {conta.nucleos.join(", ") || "nenhum"}</p>
      </div>
      <section className="card p-4">
        <h2 className="mb-1 font-medium text-[var(--ink)]">Celular (WhatsApp)</h2>
        <p className="mb-3 text-sm text-[var(--ink-soft)]/70">
          Quando uma ficha do seu núcleo chega à secretaria, você recebe um aviso neste número. Deixe em branco para não receber.
        </p>
        <CelularForm celular={formatarCelularConta(dados?.celular)} />
      </section>
      <section className="card p-4">
        <h2 className="mb-3 font-medium text-[var(--ink)]">{conta.temSenha ? "Trocar a senha" : "Criar uma senha"}</h2>
        <SenhaForm temSenha={conta.temSenha} />
      </section>
    </div>
  );
}
