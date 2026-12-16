import { exigirAdmin } from "@/lib/auth";
import { lerStatusAtualizacao, verificarDisponivel } from "@/lib/atualizacaoSistema";
import AtualizarSistema from "./AtualizarSistema";

// Administrador: atualizar o app pela interface (o mesmo "Atualizar o sistema" do Quadrante)
export default async function Sistema() {
  await exigirAdmin();
  const [atualizacao, disponivel] = await Promise.all([lerStatusAtualizacao(), verificarDisponivel()]);
  return (
    <div className="space-y-4">
      <h1 className="page-title">Sistema</h1>
      <h2 className="font-medium text-[var(--ink)]">Atualização do app</h2>
      <AtualizarSistema inicial={atualizacao} disponivel={disponivel} />
    </div>
  );
}
