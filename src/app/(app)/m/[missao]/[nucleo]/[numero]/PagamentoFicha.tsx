"use client";

import { useState, useTransition } from "react";
import {
  conferirPagamentoAction,
  tirarComprovanteAction,
} from "@/lib/actionsComprovantes";

export type ComprovanteTela = {
  id: number;
  recebidoEm: string;
  de: string;
  texto: string | null;
  pdf: boolean;
  ligadoPor: string | null;
};

// Pagamento da ficha: comprovantes recebidos pelo WhatsApp e o "pagamento conferido" (o núcleo ou o administrador marca,
// depois de ver no extrato; "não é desta ficha" é do administrador)
export default function PagamentoFicha(p: {
  fichaId: number;
  admin: boolean;
  conferido: { em: string; por: string | null } | null;
  comprovantes: ComprovanteTela[];
  comprovantesLigados: boolean;
  pagoNoQuadrante: boolean; // "OK - PAGO" no Quadrante: a secretaria conferiu (ou o conferido daqui chegou lá)
  erroQuadrante: string | null;
}) {
  const [msg, setMsg] = useState<{ ok?: string; erro?: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const rodar = (acao: () => Promise<{ ok?: string; erro?: string }>) =>
    iniciar(async () => setMsg(await acao()));

  return (
    <section className="card space-y-3 p-4" data-pagamento>
      <h2 className="font-medium text-[var(--ink)]">Pagamento</h2>
      <p className="text-sm">
        {p.conferido ? (
          <span className="text-[var(--success)]">
            <strong>Pagamento conferido</strong> em {p.conferido.em}
            {p.conferido.por && <> por {p.conferido.por}</>}.
          </span>
        ) : p.pagoNoQuadrante ? (
          <span className="text-[var(--success)]">
            <strong>Pago</strong>: a secretaria conferiu o pagamento no
            Quadrante.
          </span>
        ) : p.comprovantes.length ? (
          <span className="text-[var(--amber)]">
            Comprovante recebido; o pagamento ainda não foi conferido no
            extrato.
          </span>
        ) : (
          <span className="text-[var(--ink-soft)]">
            Nenhum comprovante recebido
            {p.comprovantesLigados ? " pelo WhatsApp" : ""}.
          </span>
        )}
      </p>
      {p.comprovantes.length > 0 && (
        <ul className="divide-y divide-[var(--line)] text-sm">
          {p.comprovantes.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
            >
              <a
                href={`/api/comprovantes/${c.id}`}
                target="_blank"
                rel="noopener"
                className="btn-link"
              >
                {c.pdf ? "Ver comprovante (PDF)" : "Ver comprovante"}
              </a>
              <span className="text-[var(--ink-soft)]">
                {c.recebidoEm} · de {c.de}
                {c.texto && <> · “{c.texto}”</>}
              </span>
              {p.admin && (
                <button
                  type="button"
                  className="btn-danger-link text-xs"
                  disabled={ocupado}
                  onClick={() =>
                    confirm(
                      "Tirar este comprovante da ficha? Ele vai para Comprovantes, sem ficha.",
                    ) && rodar(() => tirarComprovanteAction(c.id))
                  }
                >
                  Não é desta ficha
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {
        <button
          type="button"
          className={
            p.conferido
              ? "rounded border border-[var(--line)] px-3 py-1.5 text-sm text-[var(--ink)]"
              : "btn-primary px-3 py-1.5 text-sm"
          }
          disabled={ocupado}
          onClick={() =>
            rodar(() => conferirPagamentoAction(p.fichaId, !p.conferido))
          }
        >
          {p.conferido
            ? "Desfazer pagamento conferido"
            : "Marcar pagamento conferido"}
        </button>
      }
      {p.conferido && p.pagoNoQuadrante && (
        <p className="text-xs text-[var(--ink-soft)]">
          No Quadrante a ficha está OK - PAGO.
        </p>
      )}
      {p.erroQuadrante && (
        <p className="text-xs text-[var(--signal)]">
          O pagamento ainda não chegou ao Quadrante: {p.erroQuadrante}
        </p>
      )}
      {msg?.ok && <p className="text-sm text-[var(--success)]">{msg.ok}</p>}
      {msg?.erro && <p className="text-sm text-[var(--signal)]">{msg.erro}</p>}
    </section>
  );
}
