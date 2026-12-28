import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirNucleo } from "@/lib/auth";
import { db } from "@/lib/db";
import { linkFicha } from "@/lib/link";
import { lerModelos } from "@/lib/mensagensConfig";
import { formatarContraSenha, linkPessoal, mensagemCartao } from "@/lib/fichaOnlineRegras";
import { registrar } from "@/lib/registro";
import { caminhoNucleo, lerParametros, numeroFicha } from "@/lib/regras";
import BotaoImprimir from "./BotaoImprimir";
import CopiarCartao from "../CopiarCartao";

// cartões para recortar e entregar (mesmo modelo do Quadrante): nº, contra-senha e o endereço da ficha online.
// Cada cartão também pode ir pelo WhatsApp: "Copiar" põe a mensagem pronta na área de transferência.
// Só os não preenchidos; dá para incluir os já preenchidos e ainda não aprovados.
type Props = { params: Promise<{ missao: string; nucleo: string }>; searchParams: Promise<{ todos?: string }> };

export default async function Cartoes({ params, searchParams }: Props) {
  const p = lerParametros(await params);
  if (!p) notFound();
  const conta = await exigirNucleo(p.nucleo);
  const todos = (await searchParams).todos === "1";
  const missao = await db.missao.findUnique({ where: { id: p.missaoId } });
  if (!missao) notFound();
  const fichas = await db.ficha.findMany({
    where: { missaoId: p.missaoId, nucleo: p.nucleo, status: todos ? { in: ["DISPONIVEL", "ENVIADA", "DEVOLVIDA"] } : "DISPONIVEL", usadaNoPapel: false, papelEm: null },
    select: { numero: true, contraSenha: true },
    orderBy: { numero: "asc" },
  });
  await registrar(conta, "cartoes", { missaoId: p.missaoId, nucleo: p.nucleo });
  const [link, modelos] = await Promise.all([linkFicha(missao.slug), lerModelos()]);
  const lista = fichas.map((f) => ({ numero: f.numero, contraSenha: formatarContraSenha(f.contraSenha) }));
  const base = `${caminhoNucleo(p.missaoId, p.nucleo)}/cartoes`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <Link href={caminhoNucleo(p.missaoId, p.nucleo)} className="btn-link text-sm">
            ← {p.nucleo}
          </Link>
          <h1 className="page-title">Cartões</h1>
          <p className="text-sm text-[var(--ink-soft)]/80">Imprima e recorte, ou use “Copiar” em cada cartão para mandar pelo WhatsApp da pessoa.</p>
          <p className="text-sm">
            {todos ? (
              <Link href={base} className="btn-link">Mostrar só os não preenchidos</Link>
            ) : (
              <Link href={`${base}?todos=1`} className="btn-link">Incluir os já preenchidos (aguardando ou devolvidos)</Link>
            )}
          </p>
        </div>
        <BotaoImprimir />
      </div>
      {lista.length === 0 && <p className="text-[var(--ink-soft)]/70">Nenhum cartão.</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-2 print:gap-2">
        {lista.map((c) => (
          <div key={c.numero} className="break-inside-avoid rounded-lg border-2 border-dashed border-slate-400 bg-white p-4 text-slate-900">
            <p className="text-[0.6rem] uppercase tracking-[0.25em] text-slate-500">Acampamento São Padre Pio · {missao.nome}</p>
            <p className="mt-1 text-sm font-semibold">Ficha de inscrição online</p>
            <div className="mt-2 flex items-baseline justify-between gap-3">
              <span className="text-sm">
                Nº da ficha: <strong className="font-mono text-lg">{numeroFicha(c.numero)}</strong>
              </span>
              <span className="text-sm">
                Contra-senha: <strong className="font-mono text-lg tracking-widest">{c.contraSenha}</strong>
              </span>
            </div>
            <p className="mt-2 break-all text-xs">
              Preencha em: <strong>{link}</strong>
            </p>
            <p className="mt-1 text-[0.65rem] text-slate-500">Núcleo: {p.nucleo}</p>
            <CopiarCartao texto={mensagemCartao(missao.nome, numeroFicha(c.numero), c.contraSenha, linkPessoal(link, c.numero, c.contraSenha), modelos.cartao)} />
          </div>
        ))}
      </div>
    </div>
  );
}
