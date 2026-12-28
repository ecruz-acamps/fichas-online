import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import Orientacoes from "../Orientacoes";
import BotaoImprimir from "./BotaoImprimir";

export const metadata = { title: "Prepare sua bagagem", robots: { index: false, follow: false } };

// Pública (sem login): o que levar, a saída e o encerramento. Vai no fim da ficha enviada e na mensagem de confirmação.
export default async function OrientacoesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const m = await db.missao.findUnique({ where: { slug }, select: { nome: true, saida: true, encerramento: true, telefoneUrgente: true } });
  if (!m) notFound();
  return (
    <main className="min-h-screen bg-[var(--ink)] p-4 md:p-10 print:bg-white print:p-0">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 text-center print:mb-3">
          <p className="mb-2 text-[0.65rem] uppercase tracking-[0.3em] text-[var(--brass-bright)] print:text-[var(--ink)]">Acampamento São Padre Pio</p>
          <h1 className="font-[var(--font-spectral)] text-3xl text-[var(--paper)] md:text-4xl print:text-[var(--ink)]">{m.nome}</h1>
        </div>
        <div className="card space-y-4 p-6 print:border-0 print:p-0 print:shadow-none">
          <Orientacoes d={{ missao: m.nome, saida: m.saida, encerramento: m.encerramento, telefone: m.telefoneUrgente }} />
          <div className="print:hidden">
            <BotaoImprimir />
          </div>
        </div>
      </div>
    </main>
  );
}
