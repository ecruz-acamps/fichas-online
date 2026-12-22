import { exigirAdmin } from "@/lib/auth";
import { lerStatusAtualizacao, verificarDisponivel } from "@/lib/atualizacaoSistema";
import { resumoConfigWhatsapp } from "@/lib/whatsapp";
import AtualizarSistema from "./AtualizarSistema";
import ConfigWhatsapp from "./ConfigWhatsapp";
import ConfigPix from "./ConfigPix";
import { lerCodigoPix } from "@/lib/pagamento";
import MenuSistema from "./MenuSistema";

// Administrador: atualizar o app pela interface (o mesmo "Atualizar o sistema" do Quadrante) e ligar o WhatsApp
export default async function Sistema() {
  await exigirAdmin();
  const [atualizacao, disponivel, whatsapp, pix] = await Promise.all([lerStatusAtualizacao(), verificarDisponivel(), resumoConfigWhatsapp(), lerCodigoPix()]);
  return (
    <div className="space-y-4">
      <h1 className="page-title">Sistema</h1>
      <MenuSistema atual="geral" />
      <h2 className="font-medium text-[var(--ink)]">Atualização do app</h2>
      <AtualizarSistema inicial={atualizacao} disponivel={disponivel} />
      <h2 className="pt-4 font-medium text-[var(--ink)]">WhatsApp</h2>
      <ConfigWhatsapp inicial={whatsapp} />
      <h2 className="pt-4 font-medium text-[var(--ink)]">Pagamento (Pix)</h2>
      <ConfigPix inicial={pix ?? ""} />
    </div>
  );
}
