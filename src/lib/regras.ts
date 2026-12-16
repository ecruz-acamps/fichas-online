// Regras puras do app dos núcleos (sem banco nem Next). Testado em regras.test.ts.

// ---------- contas ----------
export const normalizarEmail = (v: string) => v.trim().toLowerCase();
export const emailValido = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) && v.length <= 120;
export const SENHA_MIN = 10;

export function erroSenha(senha: string): string | null {
  if (senha.length < SENHA_MIN) return `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`;
  if (senha.length > 200) return "Senha longa demais.";
  if (/^(.)\1+$/.test(senha)) return "Escolha uma senha menos óbvia.";
  return null;
}

export type DadosConta = { nome: string; email: string; admin: boolean; nucleos: string[] };

// núcleos escolhidos só valem se estão na lista que o Quadrante mandou
export function validarConta(
  bruto: { nome: string; email: string; admin: boolean; nucleos: string[] },
  nucleosQuadrante: readonly string[],
): { ok: true; dados: DadosConta } | { ok: false; erro: string } {
  const nome = bruto.nome.replace(/\s+/g, " ").trim().slice(0, 80);
  if (nome.split(" ").filter(Boolean).length < 2) return { ok: false, erro: "Escreva o nome e o sobrenome da pessoa." };
  const email = normalizarEmail(bruto.email);
  if (!emailValido(email)) return { ok: false, erro: "E-mail inválido." };
  const nucleos = [...new Set(bruto.nucleos.map((n) => n.trim()).filter(Boolean))];
  const fora = nucleos.filter((n) => !nucleosQuadrante.includes(n));
  if (fora.length) return { ok: false, erro: `Núcleo fora da lista do Quadrante: ${fora.join(", ")}.` };
  if (!bruto.admin && !nucleos.length) return { ok: false, erro: "Escolha pelo menos um núcleo (ou marque como administrador)." };
  return { ok: true, dados: { nome, email, admin: bruto.admin, nucleos: nucleos.sort((a, b) => a.localeCompare(b, "pt-BR")) } };
}

// senha provisória que o administrador passa à pessoa (ela troca no primeiro acesso, em Minha conta)
const ALFABETO = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function senhaProvisoria(aleatorio: (n: number) => number, tamanho = 12): string {
  let s = "";
  for (let i = 0; i < tamanho; i++) s += ALFABETO[aleatorio(ALFABETO.length)];
  return s;
}

// ---------- endereços ----------
export const caminhoNucleo = (missaoId: number, nucleo: string) => `/m/${missaoId}/${encodeURIComponent(nucleo)}`;
export const caminhoFicha = (missaoId: number, nucleo: string, numero: number) => `${caminhoNucleo(missaoId, nucleo)}/${numero}`;

// parâmetros da URL → missão e núcleo (o Next entrega o segmento ainda codificado)
export function lerParametros(p: { missao: string; nucleo: string; numero?: string }) {
  const missaoId = /^\d{1,9}$/.test(p.missao) ? Number(p.missao) : NaN;
  let nucleo = "";
  try {
    nucleo = decodeURIComponent(p.nucleo).trim();
  } catch {
    nucleo = "";
  }
  const numero = p.numero === undefined ? undefined : /^\d{1,9}$/.test(p.numero) ? Number(p.numero) : NaN;
  if (!(missaoId > 0) || !nucleo || (numero !== undefined && !(numero > 0))) return null;
  return { missaoId, nucleo, numero };
}

// ---------- fichas (como o Quadrante manda) ----------
export const SITUACOES = ["NAO_PREENCHIDA", "AGUARDANDO", "DEVOLVIDA", "CONFIRMADA", "USADA_NO_PAPEL", "DESISTIU"] as const;
export type Situacao = (typeof SITUACOES)[number];
export const ROTULO_SITUACAO: Record<Situacao, string> = {
  NAO_PREENCHIDA: "Não preenchida",
  AGUARDANDO: "Aguardando conferência",
  DEVOLVIDA: "Devolvida para correção",
  CONFIRMADA: "Confirmada",
  USADA_NO_PAPEL: "Usada no papel",
  DESISTIU: "Desistiu (nº liberado)",
};
export const COR_SITUACAO: Record<Situacao, string> = {
  NAO_PREENCHIDA: "bg-slate-100 text-slate-700",
  AGUARDANDO: "bg-[var(--amber-soft)] text-[var(--amber)]",
  DEVOLVIDA: "bg-[var(--signal-soft)] text-[var(--signal)]",
  CONFIRMADA: "bg-[var(--success-soft)] text-[var(--success)]",
  USADA_NO_PAPEL: "bg-[var(--sky-soft)] text-[var(--sky)]",
  DESISTIU: "bg-[var(--purple-soft)] text-[var(--purple)]",
};

export type FichaLista = {
  numero: number;
  situacao: Situacao;
  rotulo: string;
  nome: string | null;
  celular: string | null;
  enviadaEm: string | null;
  confirmadaEm: string | null;
  motivoDevolucao: string | null;
  temSelfie: boolean;
  pagamento: string | null;
  situacaoFicha: string | null;
};

export type ResumoNucleo = {
  recebidas: number;
  preenchidas: number;
  aguardando: number;
  devolvidas: number;
  confirmadas: number;
  usadasNoPapel: number;
  desistencias: number;
  faltam: number;
};

export type Desistencia = { numero: number; nome: string; motivo: string; desistiuEm: string; desistiuPor: string };

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// filtro da lista: situação ("" = todas) e busca por nº, nome ou celular
export function filtrarFichas(fichas: FichaLista[], situacao: string, busca: string): FichaLista[] {
  const b = semAcento(busca.trim());
  const digitos = busca.replace(/\D/g, "");
  return fichas.filter((f) => {
    if (situacao && f.situacao !== situacao) return false;
    if (!b) return true;
    if (digitos && (String(f.numero).padStart(3, "0").includes(digitos) || (f.celular ?? "").includes(digitos))) return true;
    return semAcento(f.nome ?? "").includes(b);
  });
}

export const numeroFicha = (n: number) => String(n).padStart(3, "0");

export function telefone(d: string | null | undefined): string {
  const t = (d ?? "").replace(/\D/g, "");
  if (t.length === 11) return `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}`;
  if (t.length === 10) return `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}`;
  return d ?? "";
}

export function dataHora(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
}

// ---------- registro (auditoria) ----------
export const ACOES = {
  entrou: "Entrou",
  saiu: "Saiu",
  viu_ficha: "Viu a ficha completa",
  viu_selfie: "Viu a selfie",
  baixou_pdf: "Baixou o PDF",
  cartoes: "Abriu os cartões para imprimir",
  contra_senha: "Trocou a contra-senha",
  desistencia: "Marcou desistência",
  conta_criada: "Criou conta",
  conta_alterada: "Alterou conta",
  senha_redefinida: "Redefiniu a senha de uma conta",
  senha_trocada: "Trocou a própria senha",
} as const;
export type Acao = keyof typeof ACOES;
