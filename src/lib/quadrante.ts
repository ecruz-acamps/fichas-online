// Cliente da API do Quadrante (/api/nucleos/v1). Só roda no servidor: a chave (QUADRANTE_CHAVE) nunca vai para o
// navegador. Daqui o app busca a lista de núcleos e as missões, e manda os números de cada núcleo e as fichas aprovadas
// (src/lib/envio.ts). O lado do Quadrante: src/lib/nucleosApi.ts do repositório dele.
import "server-only";

type Quem = { nome: string; email: string | null };
export type Resposta<T> = { ok: true; dados: T } | { ok: false; erro: string; status: number };

export const quadranteConfigurado = () => Boolean(process.env.QUADRANTE_URL && process.env.QUADRANTE_CHAVE);

function cabecalhos(quem: Quem | null, json: boolean): Record<string, string> {
  const h: Record<string, string> = { authorization: `Bearer ${process.env.QUADRANTE_CHAVE ?? ""}` };
  if (quem) {
    h["x-nucleos-usuario"] = encodeURIComponent(quem.nome);
    if (quem.email) h["x-nucleos-conta"] = encodeURIComponent(quem.email);
  }
  if (json) h["content-type"] = "application/json";
  return h;
}

const url = (caminho: string) => `${(process.env.QUADRANTE_URL ?? "").replace(/\/+$/, "")}/api/nucleos/v1${caminho}`;

async function pedir(metodo: "GET" | "POST", caminho: string, quem: Quem | null, corpo?: unknown): Promise<Response | { erro: string; status: number }> {
  if (!quadranteConfigurado()) return { erro: "O app ainda não foi ligado ao Quadrante (QUADRANTE_URL e QUADRANTE_CHAVE no .env).", status: 503 };
  try {
    return await fetch(url(caminho), {
      method: metodo,
      headers: cabecalhos(quem, corpo !== undefined),
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch (e) {
    const timeout = (e as Error)?.name === "TimeoutError";
    return { erro: timeout ? "O Quadrante não respondeu a tempo. Tente de novo." : "Não foi possível falar com o Quadrante.", status: 502 };
  }
}

export async function chamar<T>(metodo: "GET" | "POST", caminho: string, quem: Quem | null, corpo?: unknown): Promise<Resposta<T>> {
  const r = await pedir(metodo, caminho, quem, corpo);
  if (!(r instanceof Response)) return { ok: false, ...r };
  let dados: unknown = null;
  try {
    dados = await r.json();
  } catch {
    dados = null;
  }
  if (r.ok) return { ok: true, dados: dados as T };
  const msg = (dados as { mensagem?: string } | null)?.mensagem;
  if (r.status === 401) return { ok: false, erro: "O Quadrante recusou a chave do app. Avise o administrador.", status: 401 };
  return { ok: false, erro: msg ?? `O Quadrante respondeu com erro ${r.status}.`, status: r.status };
}

// ---------- chamadas ----------
// missão como o Quadrante manda (para liberar a ficha online dela aqui)
export type MissaoQuadrante = {
  id: number; nome: string; tipo: string; ano: number; slug: string; dataInicio: string | null; dataFim: string | null;
  valor: number | null; pixChave: string | null; contatoFinanceiro: string | null;
};
export const status = () => chamar<{ ok: true; nucleos: string[] }>("GET", "/status", null);
export const missoes = () => chamar<{ missoes: MissaoQuadrante[] }>("GET", "/missoes", null);

// números da missão (todos, de todos os núcleos); na resposta, o que o Quadrante liberou e os nºs usados no papel
export type NumeroParaQuadrante = { numero: number; nucleo: string; situacao: "DISPONIVEL" | "PREENCHIDA" | "APROVADA" };
export type RespostaNumeros = {
  ok: true;
  liberadas: { numero: number; desistencia: { motivo: string; desistiuEm: string; desistiuPor: string } | null }[];
  usadasNoPapel: number[];
};
export const enviarNumeros = (missaoId: number, numeros: NumeroParaQuadrante[]) =>
  chamar<RespostaNumeros>("POST", `/missoes/${missaoId}/numeros`, null, { numeros });

// ficha aprovada pelo núcleo: vira neocampista no Quadrante
export type FichaParaQuadrante = {
  nucleo: string; dados: unknown; selfie: string; enviadaEm: string; aceiteEm: string; aprovadaEm: string; ipEnvio: string | null;
};
export const enviarFicha = (missaoId: number, numero: number, ficha: FichaParaQuadrante, quem: Quem) =>
  chamar<{ ok: true; numero: number; neocampistaId: number; jaRecebida: boolean }>("POST", `/missoes/${missaoId}/fichas/${numero}`, quem, ficha);
