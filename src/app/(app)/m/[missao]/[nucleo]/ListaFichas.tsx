"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { fichaDePapelAction } from "@/lib/actions";
import { linkPessoal, mensagemCartao } from "@/lib/fichaOnlineRegras";
import { COR_SITUACAO, estaNaSecretaria, filtrarFichas, numeroFicha, ROTULO_ENVIO, ROTULO_SITUACAO, SITUACOES, telefone, type FichaLista } from "@/lib/regras";
import CopiarCartao from "./CopiarCartao";

type Props = { fichas: FichaLista[]; base: string; missaoId: number; nucleo: string; missaoNome: string; link: string; modeloCartao: string };

// Lista do núcleo: cada linha já traz a contra-senha e o "Copiar" (mensagem pronta para o WhatsApp da pessoa), e o
// nº ainda não preenchido pode ser marcado como "Ficha de papel" (controle do núcleo; o cartão deixa de abrir a ficha).
// A ficha que espera o núcleo tem o botão "Conferir", que abre a ficha para aprovar ou devolver.
// As fichas aprovadas que o Quadrante já recebeu estão com a secretaria e ficam fora da lista (dá para mostrar de novo).
export default function ListaFichas({ fichas, base, missaoId, nucleo, missaoNome, link, modeloCartao }: Props) {
  const [situacao, setSituacao] = useState("");
  const [busca, setBusca] = useState("");
  const [aviso, setAviso] = useState<{ ok?: string; erro?: string } | null>(null);
  const [pendente, start] = useTransition();
  const [mostrarSecretaria, setMostrarSecretaria] = useState(false);
  const naSecretaria = useMemo(() => fichas.filter(estaNaSecretaria).length, [fichas]);
  const visiveis = useMemo(() => (mostrarSecretaria ? fichas : fichas.filter((f) => !estaNaSecretaria(f))), [fichas, mostrarSecretaria]);
  const lista = useMemo(() => filtrarFichas(visiveis, situacao, busca), [visiveis, situacao, busca]);
  const conta = (s: string) => visiveis.filter((f) => f.situacao === s).length;

  function papel(numero: number, marcar: boolean) {
    const n = numeroFicha(numero);
    const pergunta = marcar
      ? `Marcar o nº ${n} como ficha de PAPEL?\n\nUse quando a pessoa vai preencher a ficha de papel. O cartão deste nº deixa de abrir a ficha online.`
      : `Desfazer a ficha de papel do nº ${n}?\n\nO cartão volta a abrir a ficha online.`;
    if (!window.confirm(pergunta)) return;
    start(async () => {
      const r = await fichaDePapelAction(missaoId, nucleo, numero, marcar);
      setAviso(r?.erro ? { erro: r.erro } : { ok: r?.ok });
    });
  }

  return (
    <section className="card p-4">
      <div className="flex flex-wrap gap-3">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nº, nome ou celular" className="input max-w-xs" />
        <select value={situacao} onChange={(e) => setSituacao(e.target.value)} className="input max-w-xs">
          <option value="">Todas as situações ({visiveis.length})</option>
          {SITUACOES.map((s) => (
            <option key={s} value={s}>
              {ROTULO_SITUACAO[s]} ({conta(s)})
            </option>
          ))}
        </select>
      </div>
      {naSecretaria > 0 && (
        <p className="mt-3 text-sm text-[var(--ink-soft)]/80">
          {mostrarSecretaria
            ? `Mostrando também ${naSecretaria === 1 ? "a ficha aprovada que já está" : `as ${naSecretaria} fichas aprovadas que já estão`} com a secretaria (no Quadrante).`
            : `${naSecretaria === 1 ? "1 ficha aprovada já está" : `${naSecretaria} fichas aprovadas já estão`} com a secretaria (no Quadrante) e ${naSecretaria === 1 ? "saiu" : "saíram"} desta lista.`}{" "}
          <button type="button" onClick={() => setMostrarSecretaria((m) => !m)} className="btn-link text-sm">
            {mostrarSecretaria ? "Esconder" : "Mostrar"}
          </button>
        </p>
      )}
      {aviso && (
        <p role="status" className={`mt-3 text-sm ${aviso.erro ? "text-[var(--signal)]" : "text-[var(--success)]"}`}>
          {aviso.erro ?? aviso.ok}
        </p>
      )}
      {fichas.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--ink-soft)]/70">Ainda não há fichas criadas para este núcleo nesta missão. O administrador do app cria as faixas em Missões.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-[var(--ink-soft)]/70">
              <tr>
                <th className="py-2 pr-3">Nº</th>
                <th className="py-2 pr-3">Contra-senha</th>
                <th className="py-2 pr-3">Nome</th>
                <th className="hidden py-2 pr-3 sm:table-cell">Celular</th>
                <th className="py-2 pr-3">Situação</th>
                <th className="hidden py-2 pr-3 md:table-cell">Quadrante</th>
                <th className="hidden py-2 pr-3 sm:table-cell"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {lista.map((f) => {
                const livre = f.situacao === "NAO_PREENCHIDA" || f.situacao === "DESISTIU";
                const papelAqui = f.situacao === "USADA_NO_PAPEL";
                const acoes = (
                  <>
                    {f.situacao === "AGUARDANDO" && (
                      <Link href={`${base}/${f.numero}`} className="btn-primary whitespace-nowrap px-3 py-1 text-xs">
                        Conferir
                      </Link>
                    )}
                    {/* quem espera a conferência já preencheu: aqui o botão é o Conferir (a contra-senha segue na coluna) */}
                    {f.contraSenha && f.situacao !== "AGUARDANDO" && (
                      <CopiarCartao compacto texto={mensagemCartao(missaoNome, numeroFicha(f.numero), f.contraSenha, linkPessoal(link, f.numero, f.contraSenha), modeloCartao)} />
                    )}
                    {livre && (
                      <button type="button" disabled={pendente} onClick={() => papel(f.numero, true)} className="btn-link whitespace-nowrap text-xs">
                        Ficha de papel
                      </button>
                    )}
                    {papelAqui && !f.papelNoQuadrante && (
                      <button type="button" disabled={pendente} onClick={() => papel(f.numero, false)} className="btn-link whitespace-nowrap text-xs">
                        Desfazer papel
                      </button>
                    )}
                  </>
                );
                return (
                  <tr key={f.numero} className="hover:bg-[var(--sky-soft)]/40">
                    <td className="py-2 pr-3 font-mono">
                      <Link href={`${base}/${f.numero}`} className="btn-link">
                        {numeroFicha(f.numero)}
                      </Link>
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap font-mono tracking-wider">{f.contraSenha ?? <span className="text-[var(--ink-soft)]/50">—</span>}</td>
                    <td className="py-2 pr-3">
                      {f.nome ?? <span className="text-[var(--ink-soft)]/50">—</span>}
                      {f.pagamento && (
                        <span
                          className={`ml-2 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[0.65rem] ${f.pagamento === "CONFERIDO" ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--amber-soft)] text-[var(--amber)]"}`}
                          title={f.pagamento === "CONFERIDO" ? "Pagamento conferido" : "Comprovante recebido pelo WhatsApp; pagamento ainda não conferido"}
                        >
                          {f.pagamento === "CONFERIDO" ? "Pago" : "Comprovante"}
                        </span>
                      )}
                    </td>
                    <td className="hidden py-2 pr-3 whitespace-nowrap sm:table-cell">{telefone(f.celular) || "—"}</td>
                    <td className="py-2 pr-3">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${COR_SITUACAO[f.situacao]}`}>{ROTULO_SITUACAO[f.situacao]}</span>
                      {f.motivoDevolucao && <span className="block text-xs text-[var(--signal)]">{f.motivoDevolucao}</span>}
                      {/* no celular os botões ficam aqui, embaixo da situação */}
                      <div className="mt-2 flex flex-wrap items-center gap-3 empty:hidden sm:hidden">{acoes}</div>
                    </td>
                    <td className={`hidden py-2 pr-3 text-xs md:table-cell ${f.envio === "ERRO" ? "text-[var(--signal)]" : ""}`}>
                      {papelAqui ? (f.papelNoQuadrante ? "Papel cadastrado" : "Papel: falta cadastrar") : f.envio ? ROTULO_ENVIO[f.envio] : "—"}
                    </td>
                    <td className="hidden py-2 pr-3 sm:table-cell">
                      <div className="flex flex-wrap items-center justify-end gap-3">{acoes}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {lista.length === 0 && (
            <p className="mt-3 text-sm text-[var(--ink-soft)]/70">
              {visiveis.length === 0 ? "Todas as fichas deste núcleo já estão com a secretaria." : "Nenhuma ficha com esse filtro."}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
