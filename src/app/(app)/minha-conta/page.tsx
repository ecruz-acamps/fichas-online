import { exigirConta } from "@/lib/auth";
import SenhaForm from "./SenhaForm";

export default async function MinhaConta() {
  const conta = await exigirConta();
  return (
    <div className="space-y-4">
      <h1 className="page-title">Minha conta</h1>
      <div className="card space-y-1 p-4 text-sm">
        <p>{conta.nome}</p>
        <p className="text-[var(--ink-soft)]/70">{conta.email}</p>
        <p className="text-[var(--ink-soft)]/70">Núcleos: {conta.nucleos.join(", ") || "nenhum"}</p>
      </div>
      <section className="card p-4">
        <h2 className="mb-3 font-medium text-[var(--ink)]">{conta.temSenha ? "Trocar a senha" : "Criar uma senha"}</h2>
        <SenhaForm temSenha={conta.temSenha} />
      </section>
    </div>
  );
}
