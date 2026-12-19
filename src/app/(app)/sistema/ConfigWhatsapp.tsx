"use client";

import { useState, useTransition } from "react";
import { mensagemTesteWhatsappAction, salvarWhatsappAction, testarWhatsappAction, type EstadoWhatsapp } from "./actions";

type Resumo = { url: string | null; token: string | null; inbox: string | null; ativo: boolean; pronto: boolean };

// Sistema › WhatsApp: liga os avisos automáticos (ficha aprovada ou devolvida, e ficha na secretaria aos coordenadores) pela Orkesio (orkesio.com/docs).
export default function ConfigWhatsapp({ inicial }: { inicial: Resumo }) {
  const [resumo, setResumo] = useState(inicial);
  const [url, setUrl] = useState(inicial.url ?? "");
  const [token, setToken] = useState("");
  const [inbox, setInbox] = useState(inicial.inbox ?? "");
  const [ativo, setAtivo] = useState(inicial.ativo);
  const [celular, setCelular] = useState("");
  const [estado, setEstado] = useState<EstadoWhatsapp | null>(null);
  const [ocupado, iniciar] = useTransition();

  const rodar = (acao: () => Promise<EstadoWhatsapp>) =>
    iniciar(async () => {
      const r = await acao();
      setEstado(r);
      if (r.resumo) {
        setResumo(r.resumo);
        setToken("");
      }
    });

  return (
    <div className="card space-y-3 p-4">
      <p className="text-sm text-[var(--ink-soft)]/80">
        Com os avisos ligados, o app manda sozinho uma mensagem pelo WhatsApp quando o núcleo <strong>aprova</strong> a ficha (a confirmação da
        inscrição) ou a <strong>devolve</strong> para correção (com o que corrigir e o link). Usa a <strong>Orkesio</strong>: quem envia é o
        número conectado à inbox (pelo WhatsApp Web, no painel da Orkesio). Se o envio falhar, o coordenador continua com o botão de mandar
        pelo WhatsApp dele. Quando a ficha aprovada chega ao Quadrante, os coordenadores do núcleo que têm celular na
        conta (Contas ou Minha conta) recebem o aviso de que ela está OK e que, dali em diante, é com a secretaria. Eles também
        recebem um aviso quando a pessoa preenche a ficha, para conferir e aprovar. Os textos mudam em Sistema › Mensagens.
      </p>
      <p className="text-sm">
        Situação:{" "}
        {resumo.ativo && resumo.pronto ? (
          <strong className="text-[var(--success)]">avisos ligados</strong>
        ) : (
          <strong className="text-[var(--ink-soft)]">avisos desligados</strong>
        )}
        {resumo.token && <span className="text-[var(--ink-soft)]/70"> · token guardado {resumo.token}</span>}
      </p>

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          rodar(() => salvarWhatsappAction({ url, token, inbox, ativo }));
        }}
      >
        <label className="block text-sm">
          Endereço da conta na Orkesio
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="equipe (de equipe.orkesio.dev)" className="input mt-1" required />
        </label>
        <label className="block text-sm">
          Token da inbox
          <input
            value={token}
            onChange={(e) => setToken(e.target.value)}
            type="password"
            autoComplete="off"
            placeholder={resumo.token ? "Em branco: mantém o token guardado" : "Cole o token da inbox (painel da Orkesio)"}
            className="input mt-1"
          />
        </label>
        <label className="block text-sm">
          ID da inbox
          <input value={inbox} onChange={(e) => setInbox(e.target.value)} placeholder="ID da inbox (painel da Orkesio)" className="input mt-1" required />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
          Mandar os avisos automáticos (ficha aprovada e devolvida)
        </label>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary px-4 py-2 text-sm" disabled={ocupado}>
            Salvar
          </button>
          <button
            type="button"
            disabled={ocupado || !resumo.pronto}
            onClick={() => rodar(testarWhatsappAction)}
            className="rounded border border-[var(--line)] px-4 py-2 text-sm text-[var(--ink)]"
          >
            Testar conexão
          </button>
        </div>
      </form>

      <form
        className="flex flex-wrap items-end gap-2 border-t border-[var(--line)] pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          rodar(() => mensagemTesteWhatsappAction(celular));
        }}
      >
        <label className="block text-sm">
          Mandar uma mensagem de teste para
          <input value={celular} onChange={(e) => setCelular(e.target.value)} placeholder="(48) 99999-0000" inputMode="tel" className="input mt-1 max-w-xs" />
        </label>
        <button
          disabled={ocupado || !resumo.pronto || !celular.trim()}
          className="rounded border border-[var(--line)] px-4 py-2 text-sm text-[var(--ink)]"
        >
          Enviar teste
        </button>
      </form>

      {estado && (estado.ok || estado.erro) && (
        <p role="status" className={`text-sm ${estado.erro ? "text-[var(--signal)]" : "text-[var(--success)]"}`}>
          {estado.erro ?? estado.ok}
        </p>
      )}
    </div>
  );
}
