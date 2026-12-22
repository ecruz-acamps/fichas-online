import Link from "next/link";
import FaixaTribos from "../FaixaTribos";
import { exigirConta } from "@/lib/auth";
import { sairAction } from "@/lib/actions";
import { quantidadeDisponivel } from "@/lib/atualizacaoSistema";
import { db } from "@/lib/db";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const conta = await exigirConta();
  // versão nova no GitHub (consulta em segundo plano a cada 30 min): selo em Sistema
  const novas = conta.admin ? quantidadeDisponivel() : 0;
  // comprovantes de pagamento que chegaram pelo WhatsApp sem saber de qual ficha: selo em Comprovantes
  const semFicha = conta.admin ? await db.comprovante.count({ where: { fichaId: null } }) : 0;
  return (
    <div className="min-h-screen">
      <header className="bg-[var(--ink)] text-white print:hidden">
        <FaixaTribos className="h-1" />
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm">
          <Link href="/" className="font-[var(--font-spectral)] text-lg">
            Quadrante Núcleos
          </Link>
          <nav className="flex flex-wrap gap-4 text-white/80">
            <Link href="/" className="hover:text-white">Início</Link>
            {conta.admin && <Link href="/missoes" className="hover:text-white">Missões</Link>}
            {conta.admin && <Link href="/contas" className="hover:text-white">Contas</Link>}
            {conta.admin && (
              <Link href="/comprovantes" className="hover:text-white" title={semFicha ? "Comprovantes sem ficha" : undefined}>
                Comprovantes
                {semFicha > 0 && <span className="ml-1 rounded-full bg-[var(--amber)] px-1.5 text-xs font-semibold text-white">{semFicha}</span>}
              </Link>
            )}
            {conta.admin && <Link href="/registro" className="hover:text-white">Registro</Link>}
            {conta.admin && (
              <Link href="/sistema" className="hover:text-white" title={novas ? "Há versão nova do app" : undefined}>
                Sistema
                {novas > 0 && <span className="ml-1 rounded-full bg-[var(--amber)] px-1.5 text-xs font-semibold text-white">{novas}</span>}
              </Link>
            )}
            <Link href="/minha-conta" className="hover:text-white">Minha conta</Link>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-white/70">
            <span className="hidden sm:inline">{conta.nome}</span>
            <form action={sairAction}>
              <button className="hover:text-white underline-offset-2 hover:underline">Sair</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 print:max-w-none print:p-0">{children}</main>
    </div>
  );
}
