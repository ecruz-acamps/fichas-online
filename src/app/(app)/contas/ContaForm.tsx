"use client";

import { useActionState, useState, useTransition } from "react";
import { semLimpar } from "../../semLimpar";
import { formatarCelularConta } from "@/lib/regras";
import { criarContaAction, editarContaAction, redefinirSenhaAction, type Estado } from "@/lib/actions";

type Conta = { id: number; nome: string; email: string; admin: boolean; ativa: boolean; nucleos: string[]; celular: string | null };

export default function ContaForm({ nucleos, conta }: { nucleos: string[]; conta?: Conta }) {
  const [estado, enviar, enviando] = useActionState(conta ? editarContaAction : criarContaAction, null);
  const [outro, setOutro] = useState<Estado>(null);
  const [ocupado, iniciar] = useTransition();
  const msg = outro ?? estado;
  // núcleo antigo, fora da lista atual do Quadrante, continua aparecendo para poder ser desmarcado
  const opcoes = [...new Set([...nucleos, ...(conta?.nucleos ?? [])])];

  return (
    <form
      onSubmit={semLimpar((fd) => {
        setOutro(null);
        enviar(fd);
      })}
      className="space-y-3"
    >
      {conta && <input type="hidden" name="id" value={conta.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          Nome
          <input name="nome" defaultValue={conta?.nome} required className="input mt-1" />
        </label>
        <label className="block text-sm">
          E-mail
          <input name="email" type="email" defaultValue={conta?.email} required className="input mt-1" />
        </label>
        <label className="block text-sm sm:col-span-2">
          Celular (WhatsApp) <span className="text-[var(--ink-soft)]/70">— recebe o aviso quando uma ficha do núcleo vai para a secretaria</span>
          <input
            name="celular"
            type="tel"
            inputMode="tel"
            defaultValue={formatarCelularConta(conta?.celular)}
            placeholder="(48) 99999-0000 (opcional)"
            className="input mt-1 block sm:max-w-xs"
          />
        </label>
      </div>
      <fieldset>
        <legend className="text-sm">Núcleos que a pessoa acompanha</legend>
        <div className="mt-1 grid gap-1 sm:grid-cols-2">
          {opcoes.map((n) => (
            <label key={n} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="nucleos" value={n} defaultChecked={conta?.nucleos.includes(n)} />
              {n}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="admin" defaultChecked={conta?.admin} /> Administrador do app (cria contas)
        </label>
        {conta ? (
          <label className="flex items-center gap-2">
            <input type="checkbox" name="ativa" defaultChecked={conta.ativa} /> Ativa
          </label>
        ) : (
          <label className="flex items-center gap-2">
            <input type="checkbox" name="semSenha" /> Só entra com Microsoft (sem senha)
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn-primary px-4 py-2 text-sm" disabled={enviando || !nucleos.length}>
          {conta ? "Salvar" : "Criar conta"}
        </button>
        {conta && (
          <button
            type="button"
            className="btn-link text-sm"
            disabled={ocupado}
            onClick={() => {
              if (!confirm(`Gerar uma nova senha provisória para ${conta.nome}? A senha atual deixa de valer.`)) return;
              iniciar(async () => setOutro(await redefinirSenhaAction(conta.id)));
            }}
          >
            Nova senha provisória
          </button>
        )}
      </div>
      {msg?.erro && <p className="text-sm text-[var(--signal)]">{msg.erro}</p>}
      {msg?.ok && (
        <p className="text-sm text-[var(--success)]">
          {msg.ok} {msg.senha && <code className="ml-1 rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-900">{msg.senha}</code>}
        </p>
      )}
    </form>
  );
}
