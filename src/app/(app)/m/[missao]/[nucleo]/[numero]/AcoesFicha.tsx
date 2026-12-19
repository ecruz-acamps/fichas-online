"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  apagarPreenchimentoAction, aprovarAction, desistenciaAction, devolverAction, reenviarAction, trocarContraSenhaAction, type Estado,
} from "@/lib/actions";
import { mensagemDevolucao } from "@/lib/fichaOnlineRegras";
import { numeroFicha } from "@/lib/regras";

type Props = {
  missaoId: number;
  nucleo: string;
  numero: number;
  status: string;
  contraSenha: string | null;
  nome: string | null;
  admin: boolean;
  whatsappAprovada: string | null; // link do WhatsApp com a mensagem de confirmação
  textoDevolucao: { nome: string; missao: string; link: string; modelo: string } | null;
  celular: string | null;
  envio: string | null; // envio ao Quadrante da ficha aprovada
};

const wa = (celular: string | null, texto: string) => (celular ? `https://wa.me/55${celular}?text=${encodeURIComponent(texto)}` : null);

export default function AcoesFicha(p: Props) {
  const [estado, setEstado] = useState<Estado>(null);
  const [ocupado, iniciar] = useTransition();
  const [aberto, setAberto] = useState<"devolver" | "desistir" | null>(null);
  const [motivo, setMotivo] = useState("");
  const [whats, setWhats] = useState<string | null>(null);
  // aviso automático pelo WhatsApp (Sistema › WhatsApp ligado): enviado, o botão manual some; falhou, ele fica
  const [aviso, setAviso] = useState<{ enviado: boolean; texto: string } | null>(null);
  const router = useRouter();
  const senha = estado?.contraSenha ?? p.contraSenha;
  // recusada pelo Quadrante: não está lá, então desistência (e apagar) ainda são aqui
  const recusada = p.status === "APROVADA" && p.envio === "ERRO";
  const preenchida = p.status === "ENVIADA" || p.status === "DEVOLVIDA" || recusada;

  const rodar = (acao: () => Promise<Estado>, depois?: (r: Estado) => void) =>
    iniciar(async () => {
      const r = await acao();
      setEstado(r);
      if (r?.ok) {
        setAberto(null);
        setMotivo("");
        depois?.(r);
        router.refresh();
      }
    });

  return (
    <section className="card space-y-3 p-4">
      {p.status === "ENVIADA" && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-primary px-4 py-2 text-sm"
            disabled={ocupado}
            onClick={() => {
              if (!confirm(`Aprovar a ficha nº ${numeroFicha(p.numero)}${p.nome ? ` de ${p.nome}` : ""}? Ela vai para o Quadrante e a pessoa não consegue mais alterar.`)) return;
              rodar(() => aprovarAction(p.missaoId, p.nucleo, p.numero), (r) => {
                setAviso(r?.whatsapp ?? null);
                setWhats(r?.whatsapp?.enviado ? null : p.whatsappAprovada);
              });
            }}
          >
            Aprovar
          </button>
          <button type="button" className="btn-link text-sm" onClick={() => setAberto(aberto === "devolver" ? null : "devolver")}>
            Devolver para correção
          </button>
        </div>
      )}

      {aberto === "devolver" && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const m = motivo.trim();
            rodar(() => devolverAction(p.missaoId, p.nucleo, p.numero, m), (r) => {
              setAviso(r?.whatsapp ?? null);
              setWhats(
                r?.whatsapp?.enviado || !p.textoDevolucao
                  ? null
                  : wa(p.celular, mensagemDevolucao(p.textoDevolucao.nome, p.textoDevolucao.missao, m, p.textoDevolucao.link, p.textoDevolucao.modelo)),
              );
            });
          }}
        >
          <label className="block text-sm">
            O que precisa ser corrigido (a pessoa vê ao entrar de novo)
            <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} rows={2} className="input mt-1" required />
          </label>
          <button className="btn-primary px-4 py-2 text-sm" disabled={ocupado || !motivo.trim()}>
            Devolver
          </button>
        </form>
      )}

      {aviso && (
        <p role="status" className={`text-sm ${aviso.enviado ? "text-[var(--success)]" : "text-[var(--amber)]"}`}>
          {aviso.enviado ? "✓ " : ""}
          {aviso.texto}
        </p>
      )}

      {whats && (
        <p className="text-sm">
          <a href={whats} target="_blank" rel="noopener" className="btn-link">
            Avisar pelo WhatsApp
          </a>
        </p>
      )}

      {senha && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span>
            Contra-senha: <strong className="font-mono text-lg tracking-widest">{senha}</strong>
          </span>
          <button
            type="button"
            className="btn-link"
            disabled={ocupado}
            onClick={() => {
              if (!confirm(`Trocar a contra-senha da ficha nº ${numeroFicha(p.numero)}? A atual deixa de valer, e o cartão impresso também.`)) return;
              rodar(() => trocarContraSenhaAction(p.missaoId, p.nucleo, p.numero));
            }}
          >
            Trocar contra-senha (perdeu o cartão)
          </button>
        </div>
      )}

      {preenchida && (
        <div className="flex flex-wrap gap-4">
          <button type="button" className="btn-danger-link text-sm" onClick={() => setAberto(aberto === "desistir" ? null : "desistir")}>
            Desistiu (liberar o nº)
          </button>
          {p.admin && (
            <button
              type="button"
              className="btn-danger-link text-sm"
              disabled={ocupado}
              onClick={() => {
                if (!confirm("Apagar o preenchimento (teste ou envio por engano)? Os dados e a selfie somem, sem registrar desistência.")) return;
                rodar(() => apagarPreenchimentoAction(p.missaoId, p.numero));
              }}
            >
              Apagar o preenchimento
            </button>
          )}
        </div>
      )}

      {aberto === "desistir" && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!confirm(`Registrar a desistência${p.nome ? ` de ${p.nome}` : ""}? Os dados e a selfie são apagados e o nº ${numeroFicha(p.numero)} volta a ficar livre, com a mesma contra-senha.`)) return;
            rodar(() => desistenciaAction(p.missaoId, p.nucleo, p.numero, motivo));
          }}
        >
          <label className="block text-sm">
            Motivo da desistência
            <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} rows={2} className="input mt-1" required />
          </label>
          <button className="btn-primary px-4 py-2 text-sm" disabled={ocupado || motivo.trim().length < 3}>
            Registrar desistência
          </button>
        </form>
      )}

      {p.status === "APROVADA" && (
        <p className="text-sm text-[var(--ink-soft)]/80">
          {recusada
            ? "O Quadrante recusou esta ficha (veja o motivo acima). Resolva lá e mande de novo, ou registre a desistência aqui."
            : "Ficha aprovada. Desistência ou correção agora é no Quadrante (Fichas)."}
          {p.whatsappAprovada && (
            <>
              {" "}
              <a href={p.whatsappAprovada} target="_blank" rel="noopener" className="btn-link">
                Mensagem de confirmação no WhatsApp
              </a>
            </>
          )}
        </p>
      )}

      {p.admin && p.status === "APROVADA" && (p.envio === "ERRO" || p.envio === "PENDENTE") && (
        <button
          type="button"
          className="btn-link text-sm"
          disabled={ocupado}
          onClick={() => rodar(() => reenviarAction(p.missaoId, p.numero))}
        >
          Mandar de novo ao Quadrante
        </button>
      )}

      {estado?.erro && <p className="text-sm text-[var(--signal)]">{estado.erro}</p>}
      {estado?.ok && <p className="text-sm text-[var(--success)]">{estado.ok}</p>}
    </section>
  );
}
