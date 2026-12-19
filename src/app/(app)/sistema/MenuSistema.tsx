import Link from "next/link";

// menu de Sistema: Geral (atualização e WhatsApp) e Mensagens (textos do WhatsApp)
export default function MenuSistema({ atual }: { atual: "geral" | "mensagens" }) {
  const item = (href: string, chave: typeof atual, rotulo: string) => (
    <Link
      href={href}
      aria-current={atual === chave ? "page" : undefined}
      className={
        atual === chave
          ? "border-b-2 border-[var(--ink)] pb-1 font-medium text-[var(--ink)]"
          : "border-b-2 border-transparent pb-1 text-[var(--ink-soft)]/70 hover:text-[var(--ink)]"
      }
    >
      {rotulo}
    </Link>
  );
  return (
    <nav className="flex gap-5 border-b border-black/10 text-sm">
      {item("/sistema", "geral", "Geral")}
      {item("/sistema/mensagens", "mensagens", "Mensagens")}
    </nav>
  );
}
