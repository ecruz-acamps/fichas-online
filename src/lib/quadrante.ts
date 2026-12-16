// Cliente da API do Quadrante para o app dos núcleos (/api/nucleos/v1, ver src/lib/nucleosApi.ts no Quadrante).
// Só roda no servidor: a chave (QUADRANTE_CHAVE) nunca vai para o navegador. Cada pedido leva o nome e o e-mail da
// conta, que o Quadrante grava (desistência) e mostra nos avisos do Discord.
import "server-only";
import type { Desistencia, FichaLista, ResumoNucleo, Situacao } from "./regras";

type Quem = { nome: string; email: string };
export type Resposta<T> = { ok: true; dados: T } | { ok: false; erro: string; status: number };

export const quadranteConfigurado = () => Boolean(process.env.QUADRANTE_URL && process.env.QUADRANTE_CHAVE);

function cabecalhos(quem: Quem | null, json: boolean): Record<string, string> {
  const h: Record<string, string> = { authorization: `Bearer ${process.env.QUADRANTE_CHAVE ?? ""}` };
  if (quem) {
    h["x-nucleos-usuario"] = encodeURIComponent(quem.nome);
    h["x-nucleos-conta"] = encodeURIComponent(quem.email);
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

// selfie e PDF: repassa a resposta do Quadrante como veio (corpo binário)
export async function binario(caminho: string, quem: Quem): Promise<Response | { erro: string; status: number }> {
  const r = await pedir("GET", caminho, quem);
  if (!(r instanceof Response)) return r;
  if (!r.ok) {
    const msg = ((await r.json().catch(() => null)) as { mensagem?: string } | null)?.mensagem;
    return { erro: msg ?? `O Quadrante respondeu com erro ${r.status}.`, status: r.status };
  }
  return r;
}

const base = (missaoId: number, nucleo: string) => `/missoes/${missaoId}/nucleos/${encodeURIComponent(nucleo)}`;
export const caminhoFichaApi = (missaoId: number, nucleo: string, numero: number) => `${base(missaoId, nucleo)}/fichas/${numero}`;

// ---------- tipos das respostas ----------
export type Missao = { id: number; nome: string; tipo: string; ano: number; dataInicio: string | null; dataFim: string | null; fichaOnlineAberta: boolean };
export type FichasDoNucleo = {
  missao: { id: number; nome: string; fichaOnlineAberta: boolean };
  nucleo: string;
  resumo: ResumoNucleo;
  fichas: FichaLista[];
  desistencias: Desistencia[];
};
export type Responsavel = { nome: string; parentesco: string; endereco: string; bairro: string; referencia: string; telefone: string };
export type DadosFicha = {
  nome: string; redeSocial: string | null; cep?: string | null; endereco: string; numeroEndereco: string; bairro: string; cidade: string;
  telefoneFixo: string | null; celular: string; email: string | null; nascimento: string; altura: number | null; peso: number | null;
  sexo: "MASCULINO" | "FEMININO"; batizado: boolean; primeiraComunhao: boolean; crismado: boolean; casouNaIgreja: boolean; segundaUniao: boolean;
  pastoral: string | null; tomaRemedio: boolean; medicacao: { jejum: string; manha: string; meioDia: string; noite: string } | null;
  alergiaMedicacao: string | null; restricaoMedica: string | null; vicio: string | null; parenteAmigo: string | null; quemConvidou: string | null;
  motivo: string; camiseta: string; rg: string | null; cpf: string; responsaveis: Responsavel[];
  aceiteSaude: boolean; aceiteLgpd: boolean; aceiteImagem: boolean; assinatura: string; termosVersao?: number;
};
export type FichaCompleta = {
  numero: number;
  situacao: Situacao;
  rotulo: string;
  contraSenha: string | null;
  dados: DadosFicha | null;
  enviadaEm: string | null;
  aceiteEm: string | null;
  motivoDevolucao: string | null;
  confirmadaEm: string | null;
  confirmadaPor: string | null;
  temSelfie: boolean;
  pagamento: string | null;
  situacaoFicha: string | null;
};
export type Cartoes = { missao: { id: number; nome: string }; nucleo: string; link: string; cartoes: { numero: number; contraSenha: string; preenchida: boolean }[] };

// ---------- chamadas ----------
export const status = () => chamar<{ ok: true; nucleos: string[] }>("GET", "/status", null);
export const missoes = () => chamar<{ missoes: Missao[] }>("GET", "/missoes", null);
export const fichasDoNucleo = (quem: Quem, missaoId: number, nucleo: string) => chamar<FichasDoNucleo>("GET", `${base(missaoId, nucleo)}/fichas`, quem);
export const fichaCompleta = (quem: Quem, missaoId: number, nucleo: string, numero: number) =>
  chamar<FichaCompleta>("GET", caminhoFichaApi(missaoId, nucleo, numero), quem);
export const cartoes = (quem: Quem, missaoId: number, nucleo: string) => chamar<Cartoes>("GET", `${base(missaoId, nucleo)}/cartoes`, quem);
export const trocarContraSenha = (quem: Quem, missaoId: number, nucleo: string, numero: number) =>
  chamar<{ ok: true; numero: number; contraSenha: string }>("POST", `${caminhoFichaApi(missaoId, nucleo, numero)}/contra-senha`, quem, {});
export const desistencia = (quem: Quem, missaoId: number, nucleo: string, numero: number, motivo: string) =>
  chamar<{ ok: true; numero: number }>("POST", `${caminhoFichaApi(missaoId, nucleo, numero)}/desistencia`, quem, { motivo });
