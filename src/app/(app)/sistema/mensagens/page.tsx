import { exigirAdmin } from "@/lib/auth";
import { lerModelos, tiposPersonalizados } from "@/lib/mensagensConfig";
import { TIPOS_MENSAGEM } from "@/lib/mensagens";
import MenuSistema from "../MenuSistema";
import EditarMensagem from "./EditarMensagem";

// Administrador: muda o texto das mensagens do WhatsApp (automáticas e as dos botões Copiar/WhatsApp)
export default async function Mensagens() {
  await exigirAdmin();
  const [modelos, personalizados] = await Promise.all([lerModelos(), tiposPersonalizados()]);
  return (
    <div className="space-y-4">
      <h1 className="page-title">Sistema</h1>
      <MenuSistema atual="mensagens" />
      <p className="text-sm text-[var(--ink-soft)]/80">
        Os textos que o app manda pelo WhatsApp. As palavras entre chaves, como <code>{"{numero}"}</code>, são trocadas na hora de mandar:
        clique nelas para pôr no texto. <code>*assim*</code> fica em negrito no WhatsApp. A prévia usa dados de exemplo.
      </p>
      {TIPOS_MENSAGEM.map((t) => (
        <EditarMensagem key={t} tipo={t} inicial={modelos[t]} personalizado={personalizados.includes(t)} />
      ))}
    </div>
  );
}
