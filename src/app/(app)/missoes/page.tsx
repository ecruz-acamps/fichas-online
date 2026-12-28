import { exigirAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { linkFicha } from "@/lib/link";
import * as q from "@/lib/quadrante";
import { dataHora, textoFaixas } from "@/lib/regras";
import { AbrirFecharFicha, ExcluirNumero, FaixaForm, LiberarMissao, MigrarMissao, OrientacoesMissao, SincronizarMissao } from "./ControlesMissao";

// Administrador: libera a missão do Quadrante aqui, abre e fecha a ficha online e cria as faixas de fichas por núcleo.
export default async function Missoes() {
  await exigirAdmin();
  const [locais, doQuadrante, st] = await Promise.all([db.missao.findMany({ orderBy: { id: "desc" } }), q.missoes(), q.status()]);
  const nucleos = st.ok ? st.dados.nucleos : [];
  const ids = new Set(locais.map((m) => m.id));
  const fichas = await db.ficha.findMany({ select: { missaoId: true, nucleo: true, numero: true, status: true, envio: true }, orderBy: { numero: "asc" } });

  return (
    <div className="space-y-6">
      <h1 className="page-title">Missões e faixas de fichas</h1>
      {!doQuadrante.ok && <p className="card p-4 text-sm text-[var(--signal)]">Missões do Quadrante indisponíveis: {doQuadrante.erro}</p>}
      {doQuadrante.ok && doQuadrante.dados.missoes.some((m) => !ids.has(m.id)) && (
        <section className="card p-4">
          <h2 className="mb-2 font-medium text-[var(--ink)]">Missões do Quadrante ainda não liberadas aqui</h2>
          <ul className="space-y-2 text-sm">
            {doQuadrante.dados.missoes
              .filter((m) => !ids.has(m.id))
              .map((m) => (
                <li key={m.id} className="space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>{m.nome}</span>
                    {!m.fichasOnlineNoQuadrante && <LiberarMissao missaoId={m.id} rotulo="Liberar a ficha online desta missão" />}
                  </div>
                  {m.fichasOnlineNoQuadrante && <MigrarMissao missaoId={m.id} nome={m.nome} resumo={m.fichasOnlineNoQuadrante} nucleos={nucleos} />}
                </li>
              ))}
          </ul>
        </section>
      )}

      {await Promise.all(
        locais.map(async (m) => {
          const daMissao = fichas.filter((f) => f.missaoId === m.id);
          const porNucleo = [...new Set(daMissao.map((f) => f.nucleo))].sort((a, b) => a.localeCompare(b, "pt-BR"));
          const link = await linkFicha(m.slug);
          const noQuadrante = doQuadrante.ok ? doQuadrante.dados.missoes.find((x) => x.id === m.id)?.fichasOnlineNoQuadrante : null;
          return (
            <section key={m.id} className="card space-y-4 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="text-lg font-medium text-[var(--ink)]">{m.nome}</h2>
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <AbrirFecharFicha missaoId={m.id} aberta={m.fichaAberta} />
                  <LiberarMissao missaoId={m.id} rotulo="Atualizar do Quadrante" />
                </div>
              </div>
              <p className="text-sm">
                Ficha pública: <span className="break-all font-mono text-xs">{link}</span>{" "}
                <a href={`/ficha/${m.slug}/previa`} target="_blank" rel="noopener" className="btn-link whitespace-nowrap">
                  Pré-visualizar a ficha
                </a>
              </p>
              <OrientacoesMissao missaoId={m.id} saida={m.saida} encerramento={m.encerramento} telefone={m.telefoneUrgente} link={`${link}/orientacoes`} />
              <div className="flex flex-wrap items-center gap-3 text-sm">
                {m.sincronizacaoErro ? (
                  <span className="text-[var(--signal)]">Quadrante: a última sincronização falhou ({m.sincronizacaoErro})</span>
                ) : m.sincronizadaEm ? (
                  <span className="text-[var(--ink-soft)]/80">Quadrante: números sincronizados em {dataHora(m.sincronizadaEm.toISOString())}</span>
                ) : (
                  <span className="text-[var(--ink-soft)]/80">Quadrante: ainda não sincronizado</span>
                )}
                <SincronizarMissao missaoId={m.id} />
              </div>
              {m.migradaEm && (
                <p className="text-sm text-[var(--ink-soft)]/80">
                  Fichas online trazidas do Quadrante em {dataHora(m.migradaEm.toISOString())}, com as mesmas contra-senhas.
                </p>
              )}
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-[var(--ink-soft)]/70">
                  <tr>
                    <th className="py-1 pr-3">Núcleo</th>
                    <th className="py-1 pr-3">Números</th>
                    <th className="py-1 pr-3">Fichas</th>
                    <th className="py-1 pr-3">Preenchidas</th>
                    <th className="py-1 pr-3">Aprovadas</th>
                    <th className="py-1 pr-3">No Quadrante</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {porNucleo.map((n) => {
                    const f = daMissao.filter((x) => x.nucleo === n);
                    return (
                      <tr key={n}>
                        <td className="py-1.5 pr-3">{n}</td>
                        <td className="py-1.5 pr-3 font-mono text-xs">{textoFaixas(f.map((x) => x.numero))}</td>
                        <td className="py-1.5 pr-3">{f.length}</td>
                        <td className="py-1.5 pr-3">{f.filter((x) => x.status !== "DISPONIVEL").length}</td>
                        <td className="py-1.5 pr-3">{f.filter((x) => x.status === "APROVADA").length}</td>
                        <td className="py-1.5 pr-3">
                          {f.filter((x) => x.envio === "ENVIADA").length}
                          {f.some((x) => x.envio === "ERRO") && (
                            <span className="ml-1 text-[var(--signal)]">({f.filter((x) => x.envio === "ERRO").length} recusada)</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {porNucleo.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-2 text-[var(--ink-soft)]/70">Nenhuma faixa criada ainda.</td>
                    </tr>
                  )}
                </tbody>
              </table>
              {noQuadrante && daMissao.length === 0 ? (
                <MigrarMissao missaoId={m.id} nome={m.nome} resumo={noQuadrante} nucleos={nucleos} />
              ) : (
                <FaixaForm missaoId={m.id} nucleos={nucleos} proximo={(daMissao.at(-1)?.numero ?? 0) + 1} />
              )}
              <ExcluirNumero missaoId={m.id} />
            </section>
          );
        }),
      )}
    </div>
  );
}
