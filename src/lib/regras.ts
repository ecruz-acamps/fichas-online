// Regras puras do app dos núcleos (sem banco nem Next). Testado em regras.test.ts.
import { numeroWhatsapp } from "./whatsappRegras";

export const CAMISETAS = ["PP", "P", "M", "G", "GG", "X1", "X2", "X3", "XG", "X4"];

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

export type DadosConta = { nome: string; email: string; admin: boolean; nucleos: string[]; celular: string | null };

// celular da conta (opcional): DDD + número, só dígitos. Com ele, a pessoa recebe pelo WhatsApp o aviso de cada ficha
// do núcleo que chegou à secretaria. null = sem celular; undefined = inválido.
export function lerCelularConta(bruto: string | null | undefined): string | null | undefined {
  const d = String(bruto ?? "").replace(/\D/g, "");
  if (!d) return null;
  const numero = numeroWhatsapp(d);
  return numero ? numero.slice(2) : undefined;
}

// celular guardado (DDD + número) mostrado como (48) 99999-0000
export function formatarCelularConta(celular: string | null | undefined): string {
  const d = String(celular ?? "").replace(/\D/g, "");
  if (d.length < 10) return d;
  return `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}`;
}

// núcleos escolhidos só valem se estão na lista que o Quadrante mandou
export function validarConta(
  bruto: { nome: string; email: string; admin: boolean; nucleos: string[]; celular?: string },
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
  const celular = lerCelularConta(bruto.celular);
  if (celular === undefined) return { ok: false, erro: "Celular inválido: use DDD + número de celular, ex.: (48) 99999-0000." };
  return { ok: true, dados: { nome, email, admin: bruto.admin, nucleos: nucleos.sort((a, b) => a.localeCompare(b, "pt-BR")), celular } };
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

// ---------- fichas, como o núcleo vê ----------
// DESISTIU: o nº foi liberado por desistência e ninguém preencheu de novo (o cartão continua valendo)
// USADA_NO_PAPEL: ficha de papel com este nº, marcada pelo núcleo ("Ficha de papel") ou já cadastrada no Quadrante;
// o cartão não abre a ficha online
export const SITUACOES = ["NAO_PREENCHIDA", "AGUARDANDO", "DEVOLVIDA", "APROVADA", "DESISTIU", "USADA_NO_PAPEL"] as const;
export type Situacao = (typeof SITUACOES)[number];
export const ROTULO_SITUACAO: Record<Situacao, string> = {
  NAO_PREENCHIDA: "Não preenchida",
  AGUARDANDO: "Aguardando o núcleo",
  DEVOLVIDA: "Devolvida para correção",
  APROVADA: "Aprovada",
  DESISTIU: "Desistiu (nº liberado)",
  USADA_NO_PAPEL: "Ficha de papel",
};
export const COR_SITUACAO: Record<Situacao, string> = {
  NAO_PREENCHIDA: "bg-slate-100 text-slate-700",
  AGUARDANDO: "bg-[var(--amber-soft)] text-[var(--amber)]",
  DEVOLVIDA: "bg-[var(--signal-soft)] text-[var(--signal)]",
  APROVADA: "bg-[var(--success-soft)] text-[var(--success)]",
  DESISTIU: "bg-[var(--purple-soft)] text-[var(--purple)]",
  USADA_NO_PAPEL: "bg-slate-200 text-slate-800",
};

export function situacaoDaFicha(status: string, desistiu: boolean, usadaNoPapel = false, papel = false): Situacao {
  if (status === "ENVIADA") return "AGUARDANDO";
  if (status === "DEVOLVIDA") return "DEVOLVIDA";
  if (status === "APROVADA") return "APROVADA";
  if (usadaNoPapel || papel) return "USADA_NO_PAPEL";
  return desistiu ? "DESISTIU" : "NAO_PREENCHIDA";
}

// envio da ficha aprovada ao Quadrante
export const ROTULO_ENVIO: Record<string, string> = {
  PENDENTE: "Na fila para o Quadrante",
  ENVIADA: "No Quadrante",
  ERRO: "O Quadrante recusou",
};

// aprovada e já recebida pelo Quadrante: a ficha está com a secretaria e sai da lista do núcleo
// (as que ainda estão na fila ou foram recusadas continuam aparecendo, porque ainda pedem atenção)
export function estaNaSecretaria(f: Pick<FichaLista, "situacao" | "envio">) {
  return f.situacao === "APROVADA" && f.envio === "ENVIADA";
}

// como cada número vai para o Quadrante (POST missoes/<id>/numeros): APROVADA só depois que ele recebeu a ficha
export type SituacaoNoQuadrante = "DISPONIVEL" | "PREENCHIDA" | "APROVADA";
export function situacaoNoQuadrante(f: { status: string; enviadaQuadranteEm: Date | null }): SituacaoNoQuadrante {
  if (f.status === "DISPONIVEL") return "DISPONIVEL";
  return f.status === "APROVADA" && f.enviadaQuadranteEm ? "APROVADA" : "PREENCHIDA";
}

// falha ao mandar a ficha: recusa do Quadrante (dados, nº de papel de outra pessoa, CPF repetido) fica em ERRO até o
// administrador mandar de novo; falha de rede, Quadrante fora do ar, chave errada ou excesso de pedidos tenta de novo
export function falhaDefinitiva(status: number): boolean {
  return status === 400 || status === 404 || status === 409 || status === 422;
}

// o Quadrante liberou o nº de uma ficha aprovada: foi desistência desta pessoa se aconteceu depois da aprovação
export function desistenciaDaFicha<T extends { desistiuEm: string | Date }>(d: T | null, aprovadaEm: Date | null): T | null {
  if (!d || !aprovadaEm) return null;
  return new Date(d.desistiuEm).getTime() >= aprovadaEm.getTime() ? d : null;
}

export type FichaLista = {
  numero: number;
  situacao: Situacao;
  nome: string | null;
  celular: string | null;
  enviadaEm: string | null;
  aprovadaEm: string | null;
  motivoDevolucao: string | null;
  envio: string | null;
  contraSenha: string | null; // formatada (ABCD-EF23); só enquanto a ficha não foi aprovada nem virou papel
  papelNoQuadrante: boolean; // a ficha de papel deste nº já foi cadastrada no Quadrante
  pagamento?: "CONFERIDO" | "COMPROVANTE" | null; // pagamento conferido pelo administrador, ou só o comprovante recebido
};

export type ResumoNucleo = {
  recebidas: number; // números (cartões) criados para o núcleo
  preenchidas: number; // aguardando + devolvidas + aprovadas
  aguardando: number;
  devolvidas: number;
  aprovadas: number;
  desistencias: number;
  usadasNoPapel: number; // fichas de papel (marcadas pelo núcleo ou já cadastradas no Quadrante)
  faltam: number; // cartões que ninguém preencheu
};

export function resumoDoNucleo(situacoes: Situacao[], desistencias: number): ResumoNucleo {
  const n = (s: Situacao) => situacoes.filter((x) => x === s).length;
  const aguardando = n("AGUARDANDO");
  const devolvidas = n("DEVOLVIDA");
  const aprovadas = n("APROVADA");
  return {
    recebidas: situacoes.length,
    preenchidas: aguardando + devolvidas + aprovadas,
    aguardando,
    devolvidas,
    aprovadas,
    desistencias,
    usadasNoPapel: n("USADA_NO_PAPEL"),
    faltam: n("NAO_PREENCHIDA") + n("DESISTIU"),
  };
}


// ---------- faixas ----------
export const MAX_FAIXA = 300;
export function erroFaixa(de: number, ate: number): string | null {
  if (!Number.isInteger(de) || !Number.isInteger(ate) || de < 1 || ate < de) return "Informe a faixa de números (ex.: de 1 até 40).";
  if (ate - de + 1 > MAX_FAIXA) return `No máximo ${MAX_FAIXA} fichas por vez.`;
  if (ate > 9999) return "Número de ficha muito alto.";
  return null;
}

// faixas contínuas de números (para mostrar "1–40, 61–70")
export function faixasDe(numeros: number[]): [number, number][] {
  const ord = [...new Set(numeros)].sort((a, b) => a - b);
  const r: [number, number][] = [];
  for (const n of ord) {
    const ult = r[r.length - 1];
    if (ult && n === ult[1] + 1) ult[1] = n;
    else r.push([n, n]);
  }
  return r;
}
export const textoFaixas = (numeros: number[]) =>
  faixasDe(numeros).map(([a, b]) => (a === b ? numeroFicha(a) : `${numeroFicha(a)}–${numeroFicha(b)}`)).join(", ") || "—";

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
  aprovou: "Aprovou a ficha",
  devolveu: "Devolveu para correção",
  apagou: "Apagou o preenchimento",
  missao: "Missão",
  faixa: "Criou faixa de fichas",
  excluiu_numero: "Excluiu número",
  reenviou: "Mandou de novo ao Quadrante",
  quadrante_liberou: "Quadrante liberou o nº",
  quadrante_recusou: "Quadrante recusou a ficha",
  sincronizou: "Sincronizou com o Quadrante",
  migrou: "Trouxe as fichas online do Quadrante",
  atualizou: "Atualizou o app",
  papel: "Marcou ficha de papel",
  papel_desfeito: "Desfez a ficha de papel",
  whatsapp: "Avisou pelo WhatsApp (automático)",
  whatsapp_falhou: "Aviso pelo WhatsApp falhou",
  whatsapp_config: "Configurou o WhatsApp",
  mensagem_alterada: "Mudou o texto de uma mensagem",
  pix_config: "Mudou o Pix do pagamento",
  orientacoes: "Mudou as orientações (saída, encerramento, telefone)",
  comprovantes_config: "Ligou ou desligou os comprovantes pelo WhatsApp",
  comprovante: "Comprovante recebido pelo WhatsApp",
  comprovante_ligado: "Colocou um comprovante na ficha",
  comprovante_tirado: "Tirou um comprovante da ficha",
  comprovante_apagado: "Apagou um comprovante",
  viu_comprovante: "Viu um comprovante",
  pagamento_conferido: "Marcou o pagamento como conferido",
  pagamento_desfeito: "Desfez o pagamento conferido",
  conta_criada: "Criou conta",
  conta_alterada: "Alterou conta",
  senha_redefinida: "Redefiniu a senha de uma conta",
  senha_trocada: "Trocou a própria senha",
} as const;
export type Acao = keyof typeof ACOES;
