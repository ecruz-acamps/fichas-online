import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirNucleo } from "@/lib/auth";
import * as q from "@/lib/quadrante";
import { registrar } from "@/lib/registro";
import { caminhoNucleo, lerParametros, numeroFicha } from "@/lib/regras";
import BotaoImprimir from "./BotaoImprimir";

// cartões para recortar e entregar (mesmo modelo do Quadrante): nº, contra-senha e o endereço da ficha online.
// Só os números ainda não confirmados; "só os não preenchidos" deixa de fora quem já enviou.
type Props = { params: Promise<{ missao: string; nucleo: string }>; searchParams: Promise<{ todos?: string }> };

export default async function Cartoes({ params, searchParams }: Props) {
  const p = lerParametros(await params);
  if (!p) notFound();
  const conta = await exigirNucleo(p.nucleo);
  const todos = (await searchParams).todos === "1";
  const r = await q.cartoes(conta, p.missaoId, p.nucleo);
  if (!r.ok) {
    if (r.status === 404) notFound();
    return <p className="card p-4 text-sm text-[var(--signal)]">{r.erro}</p>;
  }
  await registrar(conta, "cartoes", { missaoId: p.missaoId, nucleo: p.nucleo });
  const { missao, link } = r.dados;
  const lista = r.dados.cartoes.filter((c) => todos || !c.preenchida);
  const base = `${caminhoNucleo(p.missaoId, p.nucleo)}/cartoes`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <Link href={caminhoNucleo(p.missaoId, p.nucleo)} className="btn-link text-sm">
            ← {p.nucleo}
          </Link>
          <h1 className="page-title">Cartões para imprimir</h1>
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
      {lista.length === 0 && <p className="text-[var(--ink-soft)]/70">Nenhum cartão para imprimir.</p>}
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
          </div>
        ))}
      </div>
    </div>
  );
}
