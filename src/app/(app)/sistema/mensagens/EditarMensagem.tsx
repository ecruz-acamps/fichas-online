"use client";

import { useRef, useState, useTransition } from "react";
import { CAMPOS, MENSAGENS, aplicarModelo, exemploPara, type TipoMensagem } from "@/lib/mensagens";
import { salvarMensagemAction } from "../actions";

export default function EditarMensagem({ tipo, inicial, personalizado }: { tipo: TipoMensagem; inicial: string; personalizado: boolean }) {
  const info = MENSAGENS[tipo];
  const [texto, setTexto] = useState(inicial);
  const [salvo, setSalvo] = useState(inicial);
  const [proprio, setProprio] = useState(personalizado);
  const [msg, setMsg] = useState<{ ok?: string; erro?: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const area = useRef<HTMLTextAreaElement>(null);

  const inserir = (campo: string) => {
    const el = area.current;
    const marca = `{${campo}}`;
    if (!el) return setTexto((t) => t + marca);
    const [a, b] = [el.selectionStart, el.selectionEnd];
    const novo = texto.slice(0, a) + marca + texto.slice(b);
    setTexto(novo);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + marca.length, a + marca.length);
    });
  };

  const salvar = (valor: string | null) =>
    iniciar(async () => {
      const r = await salvarMensagemAction(tipo, valor);
      setMsg(r);
      if (r.erro) return;
      const final = valor === null ? info.padrao : valor.replace(/\r\n?/g, "\n").trim();
      setTexto(final);
      setSalvo(final);
      setProprio(valor !== null && final !== info.padrao);
    });

  const mudou = texto !== salvo;
  return (
    <section className="card space-y-3 p-4" id={tipo}>
      <div>
        <h2 className="font-medium text-[var(--ink)]">
          {info.titulo}{" "}
          {proprio && <span className="ml-1 rounded bg-[var(--ink)]/10 px-1.5 py-0.5 text-xs font-normal">personalizado</span>}
        </h2>
        <p className="text-sm text-[var(--ink-soft)]/70">
          Para {info.para}. {info.quando}
        </p>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-2">
          <textarea
            ref={area}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setMsg(null);
            }}
            rows={12}
            className="input font-mono text-xs"
            aria-label={`Texto: ${info.titulo}`}
          />
          <div className="flex flex-wrap gap-1.5">
            {info.campos.map((c) => (
              <button key={c} type="button" title={CAMPOS[c]} onClick={() => inserir(c)} className="rounded border border-black/15 px-1.5 py-0.5 font-mono text-xs hover:bg-black/5">
                {`{${c}}`}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1 text-xs text-[var(--ink-soft)]/70">Prévia</p>
          <div className="whitespace-pre-wrap rounded-lg bg-[#dcf8c6] p-3 text-sm text-black/80" data-previa={tipo}>
            {aplicarModelo(texto, exemploPara(tipo))}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className="btn-primary px-4 py-2 text-sm" disabled={ocupado || !mudou} onClick={() => salvar(texto)}>
          Salvar
        </button>
        {mudou && (
          <button type="button" className="btn-link text-sm" disabled={ocupado} onClick={() => (setTexto(salvo), setMsg(null))}>
            Desfazer
          </button>
        )}
        {(proprio || texto !== info.padrao) && (
          <button
            type="button"
            className="btn-link text-sm"
            disabled={ocupado}
            onClick={() => confirm(`Voltar "${info.titulo}" ao texto padrão?`) && salvar(null)}
          >
            Voltar ao padrão
          </button>
        )}
        {msg?.erro && <p className="text-sm text-[var(--signal)]">{msg.erro}</p>}
        {msg?.ok && <p className="text-sm text-[var(--success)]">{msg.ok}</p>}
      </div>
    </section>
  );
}
