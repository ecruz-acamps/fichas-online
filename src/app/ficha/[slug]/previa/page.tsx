import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { exigirConta } from "@/lib/auth";
import { pixDaFicha } from "@/lib/pagamento";
import FichaOnlineForm from "../FichaOnlineForm";
import { periodoMissao } from "@/lib/fichaOnlineRegras";
import Cabecalho from "../Cabecalho";

export const metadata = { title: "Pré-visualização da ficha", robots: { index: false, follow: false } };

// Pré-visualização para quem tem conta (administrador e núcleos): a ficha em branco, como a pessoa vê, sem nº nem
// contra-senha, mesmo com a ficha online fechada. Nada é salvo nem enviado.
export default async function PreviaFichaPage({ params }: { params: Promise<{ slug: string }> }) {
  await exigirConta();
  const { slug } = await params;
  const missao = await db.missao.findUnique({ where: { slug } });
  if (!missao) notFound();
  const pix = await pixDaFicha();
  return (
    <main className="min-h-screen bg-[var(--ink)] p-4 md:p-10">
      <div className="mx-auto max-w-2xl">
        <p role="status" className="mb-4 rounded border border-[var(--amber)]/50 bg-[var(--amber-soft)] p-3 text-center text-sm text-[var(--ink)]">
          <strong>Pré-visualização.</strong> É assim que a pessoa vê a ficha. Nada do que for preenchido aqui é salvo.
        </p>
        <Cabecalho titulo={missao.nome} periodo={periodoMissao(missao.dataInicio, missao.dataFim)} subtitulo="Ficha de inscrição" />
        <FichaOnlineForm
          previa
          missao={{ id: missao.id, nome: missao.nome, tipo: missao.tipo, valor: missao.valor, pixChave: missao.pixChave, contato: missao.contatoFinanceiro }}
          orientacoes={{ missao: missao.nome, saida: missao.saida, encerramento: missao.encerramento, telefone: missao.telefoneUrgente }}
          linkOrientacoes={`/ficha/${missao.slug}/orientacoes`}
          pix={pix}
        />
      </div>
    </main>
  );
}
