"use client";

import { useState, useTransition } from "react";
import { desligarComprovantesAction, ligarComprovantesAction } from "@/lib/actionsComprovantes";

// Sistema › Geral › Comprovantes pelo WhatsApp: cria (ou apaga) o webhook na Orkesio
export default function ConfigComprovantes({ numero, whatsappPronto }: { numero: string | null; whatsappPronto: boolean }) {
  const [msg, setMsg] = useState<{ ok?: string; erro?: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const rodar = (acao: () => Promise<{ ok?: string; erro?: string }>) => iniciar(async () => setMsg(await acao()));

  return (
    <div className="card space-y-3 p-4">
      <p className="text-sm text-[var(--ink-soft)]/80">
        Ligado, a ficha pede que a pessoa mande o <strong>comprovante do Pix</strong> pelo WhatsApp do acampamento (o número conectado à inbox da
        Orkesio), com um botão que já escreve o nº da ficha. O app recebe a foto ou o PDF e coloca na ficha certa: pelo nº escrito na
        mensagem ou pelo celular da ficha. Se não souber de qual ficha é, pergunta o nº à pessoa e guarda em <strong>Comprovantes</strong>, sem
        ficha, até alguém colocar na ficha. O comprovante não prova que o dinheiro entrou: o administrador confere no extrato e marca o
        pagamento conferido.
      </p>
      <p className="text-sm">
        Situação:{" "}
        {numero ? (
          <strong className="text-[var(--success)]">ligado, recebendo pelo WhatsApp {numero}</strong>
        ) : (
          <strong className="text-[var(--ink-soft)]">desligado</strong>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {numero ? (
          <button type="button" className="rounded border border-[var(--line)] px-4 py-2 text-sm text-[var(--ink)]" disabled={ocupado} onClick={() => rodar(desligarComprovantesAction)}>
            Desligar
          </button>
        ) : (
          <button type="button" className="btn-primary px-4 py-2 text-sm" disabled={ocupado || !whatsappPronto} onClick={() => rodar(ligarComprovantesAction)}>
            {ocupado ? "Ligando…" : "Ligar o recebimento de comprovantes"}
          </button>
        )}
      </div>
      {!whatsappPronto && !numero && <p className="text-xs text-[var(--ink-soft)]">Configure o WhatsApp acima primeiro.</p>}
      {msg?.ok && <p className="text-sm text-[var(--success)]">{msg.ok}</p>}
      {msg?.erro && <p className="text-sm text-[var(--signal)]">{msg.erro}</p>}
    </div>
  );
}
