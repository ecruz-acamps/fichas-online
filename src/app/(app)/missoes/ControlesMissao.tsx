"use client";

import { useActionState, useState, useTransition } from "react";
import { abrirFichaAction, criarFaixaAction, excluirNumeroAction, liberarMissaoAction, migrarMissaoAction, salvarOrientacoesAction, sincronizarAction, type Estado } from "@/lib/actions";
import { semLimpar } from "../../semLimpar";

function Mensagem({ e }: { e: Estado }) {
  if (e?.erro) return <span className="text-sm text-[var(--signal)]">{e.erro}</span>;
  if (e?.ok) return <span className="text-sm text-[var(--success)]">{e.ok}</span>;
  return null;
}

export function LiberarMissao({ missaoId, rotulo }: { missaoId: number; rotulo: string }) {
  const [e, setE] = useState<Estado>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <>
      <button type="button" className="btn-link" disabled={ocupado} onClick={() => iniciar(async () => setE(await liberarMissaoAction(missaoId)))}>
        {rotulo}
      </button>
      <Mensagem e={e} />
    </>
  );
}

// missão com fichas online criadas no Quadrante (antes do app): traz tudo para cá, com as mesmas contra-senhas
export function MigrarMissao({
  missaoId, nome, resumo, nucleos,
}: {
  missaoId: number;
  nome: string;
  resumo: { total: number; preenchidas: number; semNucleo: number };
  nucleos: string[];
}) {
  const [e, setE] = useState<Estado>(null);
  const [nucleo, setNucleo] = useState("");
  const [ocupado, iniciar] = useTransition();
  return (
    <div className="space-y-2 rounded border border-[var(--line)] p-3 text-sm">
      <p>
        O Quadrante tem <strong>{resumo.total}</strong> {resumo.total === 1 ? "ficha online" : "fichas online"} desta missão
        ({resumo.preenchidas} já preenchida{resumo.preenchidas === 1 ? "" : "s"}). Traga para cá antes de usar o app nela: os cartões já
        entregues continuam valendo (mesmas contra-senhas), as preenchidas vêm com os dados e a selfie, e as já confirmadas no Quadrante
        ficam aprovadas. A ficha online do Quadrante fecha, e lá as contra-senhas são apagadas.
      </p>
      {resumo.semNucleo > 0 && (
        <label className="block">
          {resumo.semNucleo} {resumo.semNucleo === 1 ? "número não tem" : "números não têm"} núcleo no Quadrante. Núcleo deles:
          <select value={nucleo} onChange={(ev) => setNucleo(ev.target.value)} className="input mt-1 block">
            <option value="">Escolha</option>
            {nucleos.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      )}
      <button
        type="button"
        className="btn-primary px-4 py-2 text-sm"
        disabled={ocupado || (resumo.semNucleo > 0 && !nucleo)}
        onClick={() => {
          if (!confirm(`Trazer as fichas online do ${nome} do Quadrante para o app? A ficha online de lá fecha.`)) return;
          iniciar(async () => setE(await migrarMissaoAction(missaoId, nucleo)));
        }}
      >
        {ocupado ? "Trazendo…" : "Trazer as fichas do Quadrante"}
      </button>
      <Mensagem e={e} />
    </div>
  );
}

export function SincronizarMissao({ missaoId }: { missaoId: number }) {
  const [e, setE] = useState<Estado>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <>
      <button type="button" className="btn-link" disabled={ocupado} onClick={() => iniciar(async () => setE(await sincronizarAction(missaoId)))}>
        {ocupado ? "Sincronizando…" : "Sincronizar agora"}
      </button>
      <Mensagem e={e} />
    </>
  );
}

export function AbrirFecharFicha({ missaoId, aberta }: { missaoId: number; aberta: boolean }) {
  const [e, setE] = useState<Estado>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <>
      <span className={aberta ? "font-medium text-[var(--success)]" : "text-[var(--ink-soft)]/70"}>Ficha online {aberta ? "aberta" : "fechada"}</span>
      <button
        type="button"
        className="btn-link"
        disabled={ocupado}
        onClick={() => {
          if (aberta && !confirm("Fechar a ficha online? Ninguém consegue preencher até abrir de novo.")) return;
          iniciar(async () => setE(await abrirFichaAction(missaoId, !aberta)));
        }}
      >
        {aberta ? "Fechar" : "Abrir"}
      </button>
      <Mensagem e={e} />
    </>
  );
}

export function FaixaForm({ missaoId, nucleos, proximo }: { missaoId: number; nucleos: string[]; proximo: number }) {
  const [e, enviar, enviando] = useActionState(criarFaixaAction, null);
  return (
    <form onSubmit={semLimpar(enviar)} className="flex flex-wrap items-end gap-3 border-t border-[var(--line)] pt-3">
      <input type="hidden" name="missaoId" value={missaoId} />
      <label className="text-sm">
        Núcleo
        <select name="nucleo" required className="input mt-1" defaultValue="">
          <option value="" disabled>
            Escolha
          </option>
          {nucleos.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        De
        <input name="de" type="number" min={1} defaultValue={proximo} required className="input mt-1 w-24" />
      </label>
      <label className="text-sm">
        Até
        <input name="ate" type="number" min={1} required className="input mt-1 w-24" />
      </label>
      <button className="btn-primary px-4 py-2 text-sm" disabled={enviando || !nucleos.length}>
        Criar fichas
      </button>
      <Mensagem e={e} />
    </form>
  );
}

export function ExcluirNumero({ missaoId }: { missaoId: number }) {
  const [numero, setNumero] = useState("");
  const [e, setE] = useState<Estado>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label>
        Excluir nº não preenchido
        <input value={numero} onChange={(x) => setNumero(x.target.value)} type="number" min={1} className="input mt-1 w-24" />
      </label>
      <button
        type="button"
        className="btn-danger-link"
        disabled={ocupado || !numero}
        onClick={() => {
          if (!confirm(`Excluir o nº ${numero}? O cartão dele deixa de valer.`)) return;
          iniciar(async () => setE(await excluirNumeroAction(missaoId, Number(numero))));
        }}
      >
        Excluir
      </button>
      <Mensagem e={e} />
    </div>
  );
}

// "Prepare sua bagagem" (a última folha da ficha de papel): o que muda de um acampamento para outro
export function OrientacoesMissao(p: { missaoId: number; saida: string | null; encerramento: string | null; telefone: string | null; link: string }) {
  const [saida, setSaida] = useState(p.saida ?? "");
  const [encerramento, setEncerramento] = useState(p.encerramento ?? "");
  const [telefone, setTelefone] = useState(p.telefone ?? "");
  const [e, setE] = useState<Estado>(null);
  const [ocupado, iniciar] = useTransition();
  // aberto de início só se ainda falta preencher; salvar não fecha (a tela é atualizada com os dados novos)
  const [aberto] = useState(!p.saida);
  return (
    <details className="rounded border border-[var(--line)] p-3 text-sm" open={aberto}>
      <summary className="cursor-pointer font-medium text-[var(--ink)]">Prepare sua bagagem: saída, encerramento e telefone</summary>
      <form
        className="mt-3 space-y-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          iniciar(async () => setE(await salvarOrientacoesAction(p.missaoId, { saida, encerramento, telefone })));
        }}
      >
        <p className="text-[var(--ink-soft)]/80">
          A pessoa vê estas orientações (o que levar, as regras, a saída e o encerramento) ao enviar a ficha e no link da mensagem de
          confirmação:{" "}
          <a href={p.link} target="_blank" rel="noopener" className="btn-link break-all">
            {p.link}
          </a>
        </p>
        <label className="block">
          Saída
          <textarea
            value={saida}
            onChange={(ev) => setSaida(ev.target.value)}
            rows={2}
            className="input mt-1"
            placeholder="Dia 29/04/2026 (quarta-feira), às 07:30 da manhã, no Salão Paroquial da Igreja Matriz – Paróquia São Sebastião – Rua Manoel Moraes Teodoro, Centro de Anitápolis/SC"
          />
        </label>
        <label className="block">
          Encerramento
          <textarea
            value={encerramento}
            onChange={(ev) => setEncerramento(ev.target.value)}
            rows={2}
            className="input mt-1"
            placeholder="Dia 03/05/2026 (domingo), às 17:30, no Salão Paroquial da Igreja Matriz – Paróquia São Sebastião – Rua Manoel Moraes Teodoro, Centro de Anitápolis/SC"
          />
        </label>
        <label className="block">
          Telefone para dúvidas e urgências
          <input value={telefone} onChange={(ev) => setTelefone(ev.target.value)} className="input mt-1" placeholder="(48) 99649-9175" />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary px-4 py-2 text-sm" disabled={ocupado}>
            Salvar
          </button>
          <Mensagem e={e} />
        </div>
      </form>
    </details>
  );
}
