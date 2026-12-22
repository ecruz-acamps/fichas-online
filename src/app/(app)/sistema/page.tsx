import { exigirAdmin } from "@/lib/auth";
import { lerStatusAtualizacao, verificarDisponivel } from "@/lib/atualizacaoSistema";
import { resumoConfigWhatsapp } from "@/lib/whatsapp";
import AtualizarSistema from "./AtualizarSistema";
import ConfigWhatsapp from "./ConfigWhatsapp";
import ConfigPix from "./ConfigPix";
import { lerCodigoPix } from "@/lib/pagamento";
import MenuSistema from "./MenuSistema";
import ConfigComprovantes from "./ConfigComprovantes";
import { whatsappDosComprovantes } from "@/lib/comprovantes";
import { telefone } from "@/lib/regras";

// Administrador: atualizar o app pela interface (o mesmo "Atualizar o sistema" do Quadrante) e ligar o WhatsApp
export default async function Sistema() {
  await exigirAdmin();
  const [atualizacao, disponivel, whatsapp, pix, comprovantes] = await Promise.all([
    lerStatusAtualizacao(),
    verificarDisponivel(),
    resumoConfigWhatsapp(),
    lerCodigoPix(),
    whatsappDosComprovantes(),
  ]);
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
      <h2 className="pt-4 font-medium text-[var(--ink)]">Comprovantes pelo WhatsApp</h2>
      <ConfigComprovantes numero={comprovantes ? telefone(comprovantes.slice(2)) : null} whatsappPronto={whatsapp.pronto} />
    </div>
  );
}
