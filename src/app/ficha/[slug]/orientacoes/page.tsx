import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import Orientacoes from "../Orientacoes";
import BotaoImprimir from "./BotaoImprimir";
import { periodoMissao } from "@/lib/fichaOnlineRegras";
import Cabecalho from "../Cabecalho";

export const metadata = { title: "Prepare sua bagagem", robots: { index: false, follow: false } };

// Pública (sem login): o que levar, a saída e o encerramento. Vai no fim da ficha enviada e na mensagem de confirmação.
export default async function OrientacoesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const m = await db.missao.findUnique({ where: { slug }, select: { nome: true, dataInicio: true, dataFim: true, saida: true, encerramento: true, telefoneUrgente: true } });
  if (!m) notFound();
  return (
    <main className="min-h-screen bg-[var(--ink)] p-4 md:p-10 print:bg-white print:p-0">
      <div className="mx-auto max-w-2xl">
        <Cabecalho titulo={m.nome} periodo={periodoMissao(m.dataInicio, m.dataFim)} subtitulo="Prepare sua bagagem" />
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
