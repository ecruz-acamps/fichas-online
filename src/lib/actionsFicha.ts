"use server";

// Ficha pública (/ficha/[slug]): o neocampista entra com o nº da ficha e a contra-senha do cartão e preenche.
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { linkApp } from "./link";
import { avisarCoordenadoresFichaPreenchida } from "./whatsapp";
import { agendarEnvio } from "./envio";
import { db } from "./db";
import { excedeuLimite, ipDoCliente, limparLimite } from "./rateLimit";
import { lerSelfie } from "./selfie";
import { buscarCepServicos, cepDeTexto, type ResultadoCep } from "./cep";
import { cpfEmOutraFicha, fichaPelaContraSenha, lerDados } from "./fichas";
import { caminhoFicha } from "./regras";
import { numeroFicha, podeEditar, validarFichaOnline, type DadosFichaOnline } from "./fichaOnlineRegras";

const texto = (formData: FormData, k: string) => String(formData.get(k) ?? "");
// Limite por endereço de internet: alto, porque muita gente divide o mesmo endereço (Wi-Fi da igreja num encontro do
// núcleo, 4G das operadoras) e cada pessoa gasta pelo menos 2 (entrar e enviar). Quem protege a contra-senha é o
// limite por nº de ficha, logo abaixo (10 tentativas a cada 30 min, de qualquer endereço).
const LIMITE_POR_IP = 300;

const ERRO_ACESSO = "Número da ficha ou contra-senha não confere. Confira com o seu núcleo.";

export type AcessoFicha =
  | { ok: true; numero: number; contraSenha: string; status: string; dados: DadosFichaOnline | null; motivoDevolucao: string | null; temSelfie: boolean }
  | { ok?: false; error: string };

async function acessar(formData: FormData) {
  const missaoId = Number(formData.get("missaoId"));
  const numero = Number(texto(formData, "numero").replace(/\D/g, ""));
  const ip = await ipDoCliente();
  if (excedeuLimite(`ficha:ip:${ip}`, LIMITE_POR_IP, 10 * 60_000)) return { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
  const missao = await db.missao.findUnique({ where: { id: missaoId || 0 }, select: { id: true, nome: true, fichaAberta: true } });
  if (!missao) return { error: "Missão não encontrada." };
  if (!missao.fichaAberta) return { error: "A ficha online está fechada no momento." };
  // por ficha: impede tentar contra-senhas de um mesmo número a partir de vários endereços
  const chaveFicha = `ficha:numero:${missaoId}:${numero}`;
  if (excedeuLimite(chaveFicha, 10, 30 * 60_000)) return { error: "Muitas tentativas para esta ficha. Aguarde meia hora ou fale com o seu núcleo." };
  const ficha = await fichaPelaContraSenha(missaoId, numero, texto(formData, "contraSenha"));
  if (!ficha) return { error: ERRO_ACESSO };
  limparLimite(chaveFicha);
  if ((ficha.usadaNoPapel || ficha.papelEm) && ficha.status === "DISPONIVEL") return { error: "Este número já foi usado numa ficha de papel. Fale com o seu núcleo." };
  return { ficha, missao };
}

export async function entrarFichaOnline(_prev: unknown, formData: FormData): Promise<AcessoFicha> {
  const r = await acessar(formData);
  if ("error" in r) return { error: r.error! };
  const { ficha } = r;
  if (ficha.status === "APROVADA") return { error: "Esta ficha já foi conferida e aprovada pelo seu núcleo. Qualquer mudança, fale com ele." };
  return {
    ok: true,
    numero: ficha.numero,
    contraSenha: ficha.contraSenha,
    status: ficha.status,
    dados: lerDados(ficha.dados),
    motivoDevolucao: ficha.status === "DEVOLVIDA" ? ficha.motivoDevolucao : null,
    temSelfie: Boolean(await db.fichaSelfie.findUnique({ where: { fichaId: ficha.id }, select: { fichaId: true } })),
  };
}

// busca de CEP para a ficha pública (sem login): só com a ficha online aberta e com limite por endereço
export async function buscarCepFichaOnline(missaoId: number, txt: string): Promise<ResultadoCep | { tipo: "invalido" }> {
  const cep = cepDeTexto(String(txt ?? ""));
  if (!cep) return { tipo: "invalido" };
  const ip = await ipDoCliente();
  if (excedeuLimite(`ficha:cep:${ip}`, LIMITE_POR_IP, 10 * 60_000)) return { tipo: "falhou" };
  const missao = await db.missao.findUnique({ where: { id: Number(missaoId) || 0 }, select: { fichaAberta: true } });
  if (!missao?.fichaAberta) return { tipo: "falhou" };
  return buscarCepServicos(cep);
}

export type EnvioFicha = { ok: true; nome: string } | { ok?: false; error: string; erros?: Record<string, string> };

export async function enviarFichaOnline(_prev: unknown, formData: FormData): Promise<EnvioFicha> {
  const r = await acessar(formData);
  if ("error" in r) return { error: r.error! };
  const { ficha, missao } = r;
  if (!podeEditar(ficha.status)) return { error: "Esta ficha já foi aprovada pelo seu núcleo e não pode mais ser alterada." };

  const v = validarFichaOnline((k) => texto(formData, k));
  // selfie obrigatória: na primeira vez precisa vir; ao reenviar, só se quiser trocar
  const selfie = await lerSelfie(formData.get("selfie"));
  const jaTemSelfie = selfie.ok === null && Boolean(await db.fichaSelfie.findUnique({ where: { fichaId: ficha.id }, select: { fichaId: true } }));
  const erroSelfie = selfie.ok === false ? selfie.erro : selfie.ok === null && !jaTemSelfie ? "Envie a sua selfie." : null;
  if (!v.ok || erroSelfie) {
    return { error: "Confira os campos destacados.", erros: { ...(v.ok ? {} : v.erros), ...(erroSelfie ? { selfie: erroSelfie } : {}) } };
  }
  const d = v.dados;
  const outra = await cpfEmOutraFicha(missao.id, ficha.numero, d.cpf);
  if (outra !== null) return { error: `Este CPF já está na ficha nº ${numeroFicha(outra)} deste acampamento. Fale com o seu núcleo.`, erros: { cpf: "CPF já usado em outra ficha." } };

  const agora = new Date();
  await db.$transaction(async (tx) => {
    if (selfie.ok) await tx.fichaSelfie.upsert({ where: { fichaId: ficha.id }, create: { fichaId: ficha.id, dados: selfie.jpeg }, update: { dados: selfie.jpeg } });
    await tx.ficha.update({
      where: { id: ficha.id },
      data: {
        status: "ENVIADA",
        nome: d.nome,
        cpf: d.cpf,
        celular: d.celular,
        dados: JSON.stringify(d),
        enviadaEm: agora,
        aceiteEm: agora,
        ipEnvio: (await ipDoCliente()).slice(0, 64),
        motivoDevolucao: null,
      },
    });
  });
  revalidatePath("/m", "layout");
  agendarEnvio();
  // avisa os coordenadores do núcleo quando a ficha passa a esperar a conferência (preenchida pela primeira vez ou
  // corrigida depois de devolvida); quem só ajusta a ficha que já está esperando não gera aviso novo
  if (ficha.status !== "ENVIADA") {
    const link = await linkApp(caminhoFicha(missao.id, ficha.nucleo, ficha.numero));
    const corrigida = ficha.status === "DEVOLVIDA";
    after(() => avisarCoordenadoresFichaPreenchida(ficha.id, link, corrigida));
  }
  return { ok: true, nome: d.nome };
}
