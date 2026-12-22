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
  // fichas online ainda criadas no Quadrante (a migrar para cá); null se não há
  fichasOnlineNoQuadrante: { total: number; preenchidas: number; semNucleo: number } | null;
};
export const status = () => chamar<{ ok: true; nucleos: string[] }>("GET", "/status", null);
export const missoes = () => chamar<{ missoes: MissaoQuadrante[] }>("GET", "/missoes", null);

// números da missão (todos, de todos os núcleos); na resposta, o que o Quadrante liberou e os nºs usados no papel
export type NumeroParaQuadrante = { numero: number; nucleo: string; situacao: "DISPONIVEL" | "PREENCHIDA" | "APROVADA" };
export type RespostaNumeros = {
  ok: true;
  liberadas: { numero: number; desistencia: { motivo: string; desistiuEm: string; desistiuPor: string } | null }[];
  usadasNoPapel: number[];
  pagas?: number[]; // fichas daqui que estão "OK - PAGO" no Quadrante (Quadrante antigo não manda)
};
// migrada: as fichas online criadas no Quadrante já foram trazidas para cá; lá as contra-senhas e os dados são apagados
export const enviarNumeros = (missaoId: number, numeros: NumeroParaQuadrante[], migrada = false) =>
  chamar<RespostaNumeros>("POST", `/missoes/${missaoId}/numeros`, null, migrada ? { numeros, migrada } : { numeros });

// ficha aprovada pelo núcleo: vira neocampista no Quadrante
export type FichaParaQuadrante = {
  nucleo: string; dados: unknown; selfie: string; enviadaEm: string; aceiteEm: string; aprovadaEm: string; ipEnvio: string | null;
};
export const enviarFicha = (missaoId: number, numero: number, ficha: FichaParaQuadrante, quem: Quem) =>
  chamar<{ ok: true; numero: number; neocampistaId: number; jaRecebida: boolean }>("POST", `/missoes/${missaoId}/fichas/${numero}`, quem, ficha);

// pagamento da ficha já recebida: o comprovante mais recente (ou nenhum) e o "pagamento conferido" do núcleo
export type PagamentoParaQuadrante = {
  comprovante: { id: number; tipo: string; arquivo: string } | null;
  conferido: { em: string; por: string } | null;
};
export const enviarPagamento = (missaoId: number, numero: number, p: PagamentoParaQuadrante) =>
  chamar<{ ok: true; pago: boolean }>("POST", `/missoes/${missaoId}/fichas/${numero}/pagamento`, null, p);

// ---------- migração das fichas online criadas no Quadrante ----------
export type FichaDoQuadrante = {
  numero: number; nucleo: string | null; status: "DISPONIVEL" | "ENVIADA" | "DEVOLVIDA" | "CONFIRMADA"; contraSenha: string;
  nome: string | null; cpf: string | null; celular: string | null; dados: string | null;
  enviadaEm: string | null; ipEnvio: string | null; aceiteEm: string | null; motivoDevolucao: string | null;
  confirmadaEm: string | null; confirmadaPor: string | null; temSelfie: boolean;
};
export type DesistenciaDoQuadrante = {
  numero: number; nucleo: string; nome: string; cpf: string | null; celular: string | null; motivo: string; desistiuEm: string; desistiuPor: string;
};
// fecha a ficha online do Quadrante e traz tudo (sem as selfies)
export const exportarMigracao = (missaoId: number) =>
  chamar<{ fichas: FichaDoQuadrante[]; desistencias: DesistenciaDoQuadrante[]; fichaOnlineAberta: boolean }>("POST", `/missoes/${missaoId}/migracao`, null);

export async function selfieDaMigracao(missaoId: number, numero: number): Promise<Uint8Array<ArrayBuffer> | { erro: string }> {
  const r = await pedir("GET", `/missoes/${missaoId}/migracao/selfies/${numero}`, null);
  if (!(r instanceof Response)) return { erro: r.erro };
  if (!r.ok || r.headers.get("content-type") !== "image/jpeg") return { erro: `Selfie da ficha nº ${numero}: o Quadrante respondeu ${r.status}.` };
  return new Uint8Array(await r.arrayBuffer());
}
