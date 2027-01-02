// Ficha de inscrição online (no lugar da ficha de papel). Veio do Quadrante: agora o app dos núcleos é o dono da ficha
// online, e o Quadrante só recebe as fichas aprovadas pelo núcleo. Puro (sem banco nem Next), testado em fichaOnlineRegras.test.ts.
import { MENSAGENS, aplicarModelo, primeiroNome } from "./mensagens";
import { cpfValido, soDigitos } from "./cpf";
import { normalizarNome } from "./nomes";
import { CAMISETAS } from "./regras";

// DISPONIVEL: ninguém preencheu. ENVIADA: preenchida, aguardando o núcleo. DEVOLVIDA: o núcleo pediu correção.
// APROVADA: o núcleo aprovou e a ficha vai (ou já foi) para o Quadrante.
export const STATUS_FICHA_ONLINE = ["DISPONIVEL", "ENVIADA", "DEVOLVIDA", "APROVADA"] as const;
export type StatusFichaOnline = (typeof STATUS_FICHA_ONLINE)[number];
export const ROTULO_STATUS_FICHA: Record<StatusFichaOnline, string> = {
  DISPONIVEL: "Não preenchida",
  ENVIADA: "Aguardando o núcleo",
  DEVOLVIDA: "Devolvida para correção",
  APROVADA: "Aprovada",
};
// o neocampista só edita enquanto o núcleo não aprovou
export const podeEditar = (status: string) => status === "DISPONIVEL" || status === "ENVIADA" || status === "DEVOLVIDA";

// ---------- contra-senha ----------
// 8 caracteres sem os que confundem (0/O, 1/I/L), mostrados como "ABCD-EF23"
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const TAMANHO_CONTRA_SENHA = 8;

// `aleatorio(n)` devolve um inteiro em [0, n): use crypto.randomInt no servidor
export function gerarContraSenha(aleatorio: (n: number) => number): string {
  let s = "";
  for (let i = 0; i < TAMANHO_CONTRA_SENHA; i++) s += ALFABETO[aleatorio(ALFABETO.length)];
  return s;
}
export const normalizarContraSenha = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const formatarContraSenha = (v: string) => `${v.slice(0, 4)}-${v.slice(4)}`;

// Link que já abre a ficha da pessoa (mandado pelo WhatsApp no lugar de digitar): o nº e a contra-senha vão depois do
// "#", parte do endereço que o navegador não manda ao servidor (nem aparece em registros ou na prévia do WhatsApp).
// Vale o mesmo que o cartão: trocar a contra-senha invalida o link.
export const linkPessoal = (linkDaFicha: string, numero: number, contraSenha: string) =>
  `${linkDaFicha}#${numeroFicha(numero)}-${normalizarContraSenha(contraSenha)}`;

export function lerLinkPessoal(hash: string): { numero: number; contraSenha: string } | null {
  let texto = hash.replace(/^#/, "");
  try {
    texto = decodeURIComponent(texto);
  } catch {
    return null;
  }
  const m = texto.trim().match(/^(\d{1,5})-([A-Za-z0-9-]{4,20})$/);
  if (!m || Number(m[1]) < 1) return null;
  const contraSenha = normalizarContraSenha(m[2]);
  return contraSenha.length === TAMANHO_CONTRA_SENHA ? { numero: Number(m[1]), contraSenha } : null;
}

// ---------- números de ficha ----------
export const MAX_FICHAS_POR_VEZ = 300;
export function intervaloValido(de: number, ate: number): string | null {
  if (!Number.isInteger(de) || !Number.isInteger(ate) || de < 1 || ate < de) return "Informe o intervalo de números (ex.: de 1 até 40).";
  if (ate - de + 1 > MAX_FICHAS_POR_VEZ) return `No máximo ${MAX_FICHAS_POR_VEZ} fichas por vez.`;
  if (ate > 9999) return "Número de ficha muito alto.";
  return null;
}
export const numeroFicha = (n: number) => String(n).padStart(3, "0");

// ---------- dados da ficha ----------
export type Responsavel = { nome: string; parentesco: string; endereco: string; bairro: string; referencia: string; telefone: string };
export type Medicacao = { jejum: string; manha: string; meioDia: string; noite: string };

export type DadosFichaOnline = {
  nome: string;
  redeSocial: string | null;
  cep?: string | null; // 8 dígitos (fichas enviadas antes do campo não têm)
  endereco: string;
  numeroEndereco: string;
  bairro: string;
  cidade: string;
  telefoneFixo: string | null;
  celular: string;
  email: string | null;
  nascimento: string; // AAAA-MM-DD
  altura: number | null; // metros
  peso: number | null; // kg
  sexo: "MASCULINO" | "FEMININO";
  batizado: boolean;
  primeiraComunhao: boolean;
  crismado: boolean;
  casouNaIgreja: boolean;
  segundaUniao: boolean;
  pastoral: string | null;
  tomaRemedio: boolean;
  medicacao: Medicacao | null;
  alergiaMedicacao: string | null;
  restricaoMedica: string | null;
  vicio: string | null;
  parenteAmigo: string | null;
  quemConvidou: string | null;
  motivo: string;
  camiseta: string;
  rg: string | null;
  cpf: string; // só dígitos
  responsaveis: Responsavel[];
  aceiteSaude: true;
  aceiteLgpd: true;
  aceiteImagem: true;
  assinatura: string; // nome completo digitado como assinatura
  termosVersao?: number; // versão dos termos aceitos (ver TERMOS_VERSAO); fichas antigas não têm = versão 1
};

// 1: termos originais. 2: o termo de LGPD diz que o núcleo que entregou a ficha vê os dados e a selfie (app dos núcleos).
// Mudou o texto de um termo no formulário? Suba a versão e guarde o texto antigo em pdfFichaOnline.ts.
export const TERMOS_VERSAO = 2;

export const MAX_RESPONSAVEIS = 4;
const LIMITE_TEXTO = 300;
const LIMITE_LONGO = 2000;

type Ler = (campo: string) => string;
const limpo = (v: string, max = LIMITE_TEXTO) => v.replace(/\s+/g, " ").trim().slice(0, max);
const opcional = (v: string, max = LIMITE_TEXTO) => limpo(v, max) || null;
const marcado = (v: string) => v === "on" || v === "true" || v === "Sim";
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const telefoneValido = (d: string) => d.length >= 10 && d.length <= 11;

export function idadeEm(nascimento: string, hoje: Date): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nascimento);
  if (!m) return null;
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const data = new Date(Date.UTC(a, mes - 1, d));
  if (data.getUTCFullYear() !== a || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== d) return null;
  let idade = hoje.getUTCFullYear() - a;
  if (hoje.getUTCMonth() + 1 < mes || (hoje.getUTCMonth() + 1 === mes && hoje.getUTCDate() < d)) idade--;
  return idade;
}

// número com vírgula ou ponto; altura aceita "1,75" ou "175" (cm)
function numero(v: string): number | null {
  const t = v.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

export function validarFichaOnline(
  ler: Ler,
  hoje = new Date(),
): { ok: true; dados: DadosFichaOnline } | { ok: false; erros: Record<string, string> } {
  const erros: Record<string, string> = {};
  const obrig = (campo: string, msg: string, max = LIMITE_TEXTO) => {
    const v = limpo(ler(campo), max);
    if (!v) erros[campo] = msg;
    return v;
  };

  const nome = normalizarNome(limpo(ler("nome"), 150));
  if (nome.split(" ").filter(Boolean).length < 2) erros.nome = "Escreva o nome completo.";
  const temRede = ler("temRedeSocial") === "Sim";
  const redeSocial = temRede ? opcional(ler("redeSocial"), 150) : null;
  if (temRede && !redeSocial) erros.redeSocial = "Informe o nome do perfil.";
  const cepDigitos = soDigitos(ler("cep"));
  if (cepDigitos && cepDigitos.length !== 8) erros.cep = "O CEP tem 8 números.";
  const cep = cepDigitos.length === 8 ? cepDigitos : null;
  const endereco = obrig("endereco", "Informe a rua.");
  const numeroEndereco = obrig("numeroEndereco", "Informe o número (ou S/N).", 20);
  const bairro = obrig("bairro", "Informe o bairro.");
  const cidade = obrig("cidade", "Informe a cidade.");
  const fixo = soDigitos(ler("telefoneFixo"));
  if (fixo && !telefoneValido(fixo)) erros.telefoneFixo = "Telefone com DDD.";
  const celular = soDigitos(ler("celular"));
  if (!telefoneValido(celular)) erros.celular = "Informe o celular com DDD.";
  const email = opcional(ler("email"), 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) erros.email = "E-mail inválido.";

  const nascimento = ler("nascimento").trim();
  const idade = idadeEm(nascimento, hoje);
  if (idade === null || idade < 5 || idade > 110) erros.nascimento = "Informe a data de nascimento.";
  let altura = numero(ler("altura"));
  if (altura !== null && altura > 3) altura = altura / 100; // digitou em centímetros
  if (altura !== null && !(altura >= 0.5 && altura <= 2.5)) erros.altura = "Altura em metros (ex.: 1,70).";
  const peso = numero(ler("peso"));
  if (peso !== null && !(peso >= 15 && peso <= 300)) erros.peso = "Peso em kg (ex.: 72).";
  const sexo = ler("sexo");
  if (sexo !== "MASCULINO" && sexo !== "FEMININO") erros.sexo = "Escolha o sexo.";

  const tomaRemedio = ler("tomaRemedio") === "Sim";
  if (!["Sim", "Não"].includes(ler("tomaRemedio"))) erros.tomaRemedio = "Responda se toma remédio.";
  const medicacao: Medicacao | null = tomaRemedio
    ? {
        jejum: limpo(ler("medJejum"), 500),
        manha: limpo(ler("medManha"), 500),
        meioDia: limpo(ler("medMeioDia"), 500),
        noite: limpo(ler("medNoite"), 500),
      }
    : null;
  if (medicacao && !Object.values(medicacao).some(Boolean)) erros.medicacao = "Escreva os remédios e a quantidade em cada horário.";
  const temAlergia = ler("temAlergia") === "Sim";
  const alergiaMedicacao = temAlergia ? opcional(ler("alergiaMedicacao")) : null;
  if (temAlergia && !alergiaMedicacao) erros.alergiaMedicacao = "Qual medicação causa alergia?";

  const camiseta = ler("camiseta");
  if (!CAMISETAS.includes(camiseta)) erros.camiseta = "Escolha o tamanho da camiseta.";
  const motivo = obrig("motivo", "Conte o que o levou a querer participar.", LIMITE_LONGO);

  const cpf = soDigitos(ler("cpf"));
  if (!cpfValido(cpf)) erros.cpf = "CPF inválido.";

  const responsaveis: Responsavel[] = [];
  for (let i = 1; i <= MAX_RESPONSAVEIS; i++) {
    const r: Responsavel = {
      nome: normalizarNome(limpo(ler(`resp${i}Nome`), 150)),
      parentesco: limpo(ler(`resp${i}Parentesco`), 60),
      endereco: limpo(ler(`resp${i}Endereco`)),
      bairro: limpo(ler(`resp${i}Bairro`), 100),
      referencia: limpo(ler(`resp${i}Referencia`)),
      telefone: soDigitos(ler(`resp${i}Telefone`)),
    };
    const algum = r.nome || r.parentesco || r.endereco || r.bairro || r.referencia || r.telefone;
    if (!algum) continue;
    if (!r.nome) erros[`resp${i}Nome`] = "Nome do responsável.";
    if (!r.parentesco) erros[`resp${i}Parentesco`] = "Parentesco.";
    if (!telefoneValido(r.telefone)) erros[`resp${i}Telefone`] = "Telefone com DDD.";
    responsaveis.push(r);
  }
  if (!responsaveis.length) erros.resp1Nome = "Informe pelo menos uma pessoa responsável para contato.";

  for (const t of ["aceiteSaude", "aceiteLgpd", "aceiteImagem"]) if (!marcado(ler(t))) erros[t] = "É preciso concordar para enviar a ficha.";
  const assinatura = limpo(ler("assinatura"), 150);
  if (!assinatura) erros.assinatura = "Digite seu nome completo para assinar.";
  else if (semAcento(assinatura) !== semAcento(nome)) erros.assinatura = "A assinatura precisa ser o mesmo nome completo da ficha.";

  if (Object.keys(erros).length) return { ok: false, erros };
  return {
    ok: true,
    dados: {
      nome, redeSocial, cep, endereco, numeroEndereco, bairro, cidade,
      telefoneFixo: fixo || null, celular, email, nascimento,
      altura: altura === null ? null : Math.round(altura * 100) / 100, peso,
      sexo: sexo as DadosFichaOnline["sexo"],
      batizado: marcado(ler("batizado")), primeiraComunhao: marcado(ler("primeiraComunhao")), crismado: marcado(ler("crismado")),
      casouNaIgreja: marcado(ler("casouNaIgreja")), segundaUniao: marcado(ler("segundaUniao")),
      pastoral: opcional(ler("pastoral"), 500),
      tomaRemedio, medicacao, alergiaMedicacao,
      restricaoMedica: opcional(ler("restricaoMedica"), 500),
      vicio: opcional(ler("vicio")),
      parenteAmigo: opcional(ler("parenteAmigo"), 500),
      quemConvidou: opcional(ler("quemConvidou")),
      motivo, camiseta, rg: opcional(ler("rg"), 30), cpf, responsaveis,
      aceiteSaude: true, aceiteLgpd: true, aceiteImagem: true, assinatura, termosVersao: TERMOS_VERSAO,
    },
  };
}

// ---------- mensagens do WhatsApp para a pessoa (texto editável em Sistema › Mensagens) ----------
// orientacoes: endereço de "Prepare sua bagagem" (/ficha/<slug>/orientacoes)
export function mensagemConfirmacao(nome: string, missaoNome: string, modelo?: string, orientacoes = ""): string {
  return aplicarModelo(modelo || MENSAGENS.confirmacao.padrao, { nome, primeiro_nome: primeiroNome(nome), missao: missaoNome, orientacoes });
}

// cartão mandado pelo WhatsApp, no lugar do impresso: nº, contra-senha e o endereço da ficha
export function mensagemCartao(missaoNome: string, numero: string, contraSenha: string, link: string, modelo?: string): string {
  return aplicarModelo(modelo || MENSAGENS.cartao.padrao, { missao: missaoNome, numero, contra_senha: contraSenha, link });
}

export function mensagemDevolucao(nome: string, missaoNome: string, motivo: string, link: string, modelo?: string): string {
  return aplicarModelo(modelo || MENSAGENS.devolucao.padrao, { nome, primeiro_nome: primeiroNome(nome), missao: missaoNome, motivo, link });
}

// Número liberado (desistência, ficha apagada aqui ou no Quadrante): a ficha volta a "não preenchida" com a MESMA
// contra-senha (o cartão impresso continua valendo para quem o núcleo mandar no lugar) e sem nada da pessoa anterior.
export const FICHA_ONLINE_LIBERADA = {
  status: "DISPONIVEL",
  nome: null, cpf: null, celular: null, dados: null, enviadaEm: null, ipEnvio: null, aceiteEm: null,
  motivoDevolucao: null, aprovadaEm: null, aprovadaPor: null, envio: null, envioErro: null, envioTentativas: 0, enviadaQuadranteEm: null,
  pagamentoConferidoEm: null, pagamentoConferidoPor: null, pagamentoEnviado: null, pagamentoErro: null, pagoNoQuadrante: false,
} as const;

// período da missão como na ficha de papel ("29 de abril a 03 de maio de 2026"), a partir das datas do Quadrante
// (AAAA-MM-DD). Sem datas válidas: null.
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function periodoMissao(inicio: string | null | undefined, fim: string | null | undefined): string | null {
  const ler = (s: string | null | undefined) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? "");
    if (!m || Number(m[2]) < 1 || Number(m[2]) > 12 || Number(m[3]) < 1 || Number(m[3]) > 31) return null;
    return { ano: m[1], mes: MESES[Number(m[2]) - 1], dia: m[3] };
  };
  const a = ler(inicio);
  const b = ler(fim);
  if (!a && !b) return null;
  if (!a || !b) {
    const d = (a ?? b)!;
    return `${d.dia} de ${d.mes} de ${d.ano}`;
  }
  if (a.ano !== b.ano) return `${a.dia} de ${a.mes} de ${a.ano} a ${b.dia} de ${b.mes} de ${b.ano}`;
  if (a.mes !== b.mes) return `${a.dia} de ${a.mes} a ${b.dia} de ${b.mes} de ${b.ano}`;
  if (a.dia !== b.dia) return `${a.dia} a ${b.dia} de ${b.mes} de ${b.ano}`;
  return `${a.dia} de ${a.mes} de ${a.ano}`;
}
