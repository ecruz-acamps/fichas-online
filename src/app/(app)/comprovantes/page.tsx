import Link from "next/link";
import { exigirAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { caminhoFicha, dataHora, numeroFicha, telefone } from "@/lib/regras";
import { whatsappDosComprovantes } from "@/lib/comprovantes";
import ComprovanteSemFicha from "./ComprovanteSemFicha";
import BotaoConferido from "./BotaoConferido";

// Administrador: comprovantes recebidos pelo WhatsApp. Os sem ficha (celular desconhecido, nº não informado) esperam
// alguém colocar na ficha certa; os recebidos servem para conferir no extrato e marcar o pagamento conferido.
export default async function Comprovantes() {
  const conta = await exigirAdmin();
  const [semFicha, recebidos, missoes, numero] = await Promise.all([
    db.comprovante.findMany({ where: { fichaId: null }, orderBy: { recebidoEm: "desc" }, take: 200, omit: { dados: true } }),
    db.comprovante.findMany({
      where: { fichaId: { not: null } },
      orderBy: { recebidoEm: "desc" },
      take: 100,
      omit: { dados: true },
      include: { ficha: { select: { id: true, missaoId: true, nucleo: true, numero: true, nome: true, pagamentoConferidoEm: true, missao: { select: { nome: true } } } } },
    }),
    db.missao.findMany({ where: { fichaAberta: true }, select: { id: true, nome: true }, orderBy: { id: "desc" } }),
    whatsappDosComprovantes(),
  ]);
  const de = (c: { celular: string; nomeContato: string | null }) => [telefone(c.celular.replace(/^55/, "")), c.nomeContato].filter(Boolean).join(" · ");

  return (
    <div className="space-y-4">
      <h1 className="page-title">Comprovantes</h1>
      <p className="text-sm text-[var(--ink-soft)]/80">
        {numero ? (
          <>
            Comprovantes de pagamento mandados para o WhatsApp <strong>{telefone(numero.slice(2))}</strong>. O app coloca cada um na ficha pelo nº
            que a pessoa escreveu ou pelo celular da ficha. Confira no extrato da conta e marque o pagamento conferido.
          </>
        ) : (
          <>
            O recebimento de comprovantes pelo WhatsApp está desligado (liga em <Link href="/sistema" className="btn-link">Sistema</Link>).
          </>
        )}
      </p>

      <section className="card space-y-2 p-4">
        <h2 className="font-medium text-[var(--ink)]">Sem ficha ({semFicha.length})</h2>
        {semFicha.length === 0 ? (
          <p className="text-sm text-[var(--ink-soft)]">Nenhum: todos os comprovantes estão em uma ficha.</p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {semFicha.map((c) => (
              <ComprovanteSemFicha
                key={c.id}
                id={c.id}
                resumo={`${dataHora(c.recebidoEm.toISOString())} · de ${de(c)}${c.texto ? ` · “${c.texto}”` : ""}${c.ligadoPor ? ` · ${c.ligadoPor}` : ""}`}
                pdf={c.tipo === "application/pdf"}
                missoes={missoes}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-2 p-4">
        <h2 className="font-medium text-[var(--ink)]">Recebidos</h2>
        {recebidos.length === 0 ? (
          <p className="text-sm text-[var(--ink-soft)]">Nenhum comprovante recebido ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-[var(--ink-soft)]/70">
                <tr>
                  <th className="py-2 pr-3">Recebido</th>
                  <th className="py-2 pr-3">Ficha</th>
                  <th className="hidden py-2 pr-3 sm:table-cell">De</th>
                  <th className="py-2 pr-3"></th>
                  <th className="py-2 pr-3">Pagamento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {recebidos.map((c) => {
                  const f = c.ficha!;
                  return (
                    <tr key={c.id}>
                      <td className="py-2 pr-3 whitespace-nowrap">{dataHora(c.recebidoEm.toISOString())}</td>
                      <td className="py-2 pr-3">
                        {conta.nucleos.includes(f.nucleo) ? (
                          <Link href={caminhoFicha(f.missaoId, f.nucleo, f.numero)} className="btn-link">
                            nº {numeroFicha(f.numero)}
                          </Link>
                        ) : (
                          <>nº {numeroFicha(f.numero)}</>
                        )}{" "}
                        {f.nome ?? "—"}
                        <span className="block text-xs text-[var(--ink-soft)]/70">
                          {f.nucleo} · {f.missao.nome}
                        </span>
                      </td>
                      <td className="hidden py-2 pr-3 text-xs sm:table-cell">{de(c)}</td>
                      <td className="py-2 pr-3">
                        <a href={`/api/comprovantes/${c.id}`} target="_blank" rel="noopener" className="btn-link whitespace-nowrap">
                          Ver
                        </a>
                      </td>
                      <td className="py-2 pr-3">
                        <BotaoConferido fichaId={f.id} conferido={Boolean(f.pagamentoConferidoEm)} comprovanteId={c.id} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
