"use server";

import { avisarFichaPorWhatsapp, type AvisoWhatsapp } from "./whatsapp";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "./db";
import { contaDaSessao, criarSessao, encerrarSessao, exigirAdmin, exigirConta, exigirNucleo } from "./auth";
import { excedeuLimite, ipDoCliente, limparLimite } from "./rateLimit";
import { registrar } from "./registro";
import * as q from "./quadrante";
import { agendarEnvio, enviarFicha, sincronizarMissao } from "./envio";
import { migrarMissao } from "./migracao";
import { caminhoFicha, caminhoNucleo, erroFaixa, erroSenha, normalizarEmail, numeroFicha, senhaProvisoria, textoFaixas, validarConta, lerCelularConta } from "./regras";
import { cpfEmOutraFicha, gerarFaixa, liberarNumero, novaContraSenha } from "./fichas";
import { formatarContraSenha } from "./fichaOnlineRegras";

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "");
// whatsapp: resultado do aviso automático (aprovar e devolver), quando o WhatsApp está ligado em Sistema
export type Estado = { erro?: string; ok?: string; senha?: string; contraSenha?: string; whatsapp?: AvisoWhatsapp } | null;

// ---------- entrar e sair ----------
const ERRO_LOGIN = "E-mail ou senha não conferem.";
// hash de uma senha qualquer: conta inexistente leva o mesmo tempo para responder
const HASH_FALSO = bcrypt.hashSync("senha-que-ninguem-usa", 10);

export async function entrarAction(_prev: Estado, fd: FormData): Promise<Estado> {
  const email = normalizarEmail(texto(fd, "email"));
  const senha = texto(fd, "senha");
  const ip = await ipDoCliente();
  if (excedeuLimite(`login:ip:${ip}`, 60, 15 * 60_000) || excedeuLimite(`login:email:${email}`, 8, 15 * 60_000)) {
    return { erro: "Muitas tentativas. Aguarde alguns minutos." };
  }
  const conta = await db.conta.findUnique({ where: { email } });
  const confere = await bcrypt.compare(senha, conta?.senha ?? HASH_FALSO);
  if (!conta || !conta.senha || !confere || !conta.ativa) return { erro: conta && !conta.ativa && confere ? "Esta conta foi desativada." : ERRO_LOGIN };
  limparLimite(`login:email:${email}`);
  await criarSessao(conta.id);
  await registrar(conta, "entrou", { detalhe: "e-mail e senha" });
  redirect("/");
}

export async function sairAction() {
  const conta = await contaDaSessao();
  if (conta) await registrar(conta, "saiu");
  await encerrarSessao();
  redirect("/login");
}

export async function trocarMinhaSenhaAction(_prev: Estado, fd: FormData): Promise<Estado> {
  const conta = await contaDaSessao();
  if (!conta) redirect("/login");
  const atual = texto(fd, "atual");
  const nova = texto(fd, "nova");
  const registro = await db.conta.findUnique({ where: { id: conta.id }, select: { senha: true } });
  if (registro?.senha && !(await bcrypt.compare(atual, registro.senha))) return { erro: "A senha atual não confere." };
  const erro = erroSenha(nova);
  if (erro) return { erro };
  if (nova !== texto(fd, "repetir")) return { erro: "A nova senha e a repetição estão diferentes." };
  await db.conta.update({ where: { id: conta.id }, data: { senha: await bcrypt.hash(nova, 12) } });
  await registrar(conta, "senha_trocada");
  await criarSessao(conta.id); // as outras sessões desta conta caem; esta continua
  return { ok: "Senha trocada." };
}

// ---------- contas (administrador) ----------
async function nucleosDoQuadrante(): Promise<string[] | { erro: string }> {
  const r = await q.status();
  return r.ok ? r.dados.nucleos : { erro: `Não consegui buscar a lista de núcleos no Quadrante: ${r.erro}` };
}

const lerConta = (fd: FormData) => ({
  nome: texto(fd, "nome"),
  email: texto(fd, "email"),
  admin: fd.get("admin") === "on",
  nucleos: fd.getAll("nucleos").map(String),
  celular: texto(fd, "celular"),
});

export async function criarContaAction(_prev: Estado, fd: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const lista = await nucleosDoQuadrante();
  if ("erro" in lista) return lista;
  const v = validarConta(lerConta(fd), lista);
  if (!v.ok) return { erro: v.erro };
  if (await db.conta.findUnique({ where: { email: v.dados.email }, select: { id: true } })) return { erro: "Já existe uma conta com este e-mail." };
  const comSenha = fd.get("semSenha") !== "on";
  const senha = comSenha ? senhaProvisoria((n) => crypto.randomInt(n)) : null;
  await db.conta.create({
    data: {
      nome: v.dados.nome,
      email: v.dados.email,
      admin: v.dados.admin,
      celular: v.dados.celular,
      senha: senha ? await bcrypt.hash(senha, 12) : null,
      nucleos: { create: v.dados.nucleos.map((nucleo) => ({ nucleo })) },
    },
  });
  await registrar(admin, "conta_criada", {
    detalhe: `${v.dados.nome} <${v.dados.email}>${v.dados.admin ? ", administrador" : ""}; núcleos: ${v.dados.nucleos.join(", ") || "nenhum"}${v.dados.celular ? `; celular ${v.dados.celular}` : ""}`,
  });
  revalidatePath("/contas");
  return senha
    ? { ok: `Conta criada. Passe à pessoa o e-mail e esta senha provisória (ela troca em Minha conta):`, senha }
    : { ok: "Conta criada para entrar só com Microsoft (mesmo e-mail da conta da organização)." };
}

export async function editarContaAction(_prev: Estado, fd: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const id = Number(fd.get("id"));
  const atual = await db.conta.findUnique({ where: { id }, include: { nucleos: true } });
  if (!atual) return { erro: "Conta não encontrada." };
  const lista = await nucleosDoQuadrante();
  if ("erro" in lista) return lista;
  // núcleos antigos (que saíram da lista do Quadrante) podem continuar marcados
  const v = validarConta(lerConta(fd), [...new Set([...lista, ...atual.nucleos.map((n) => n.nucleo)])]);
  if (!v.ok) return { erro: v.erro };
  const ativa = fd.get("ativa") === "on";
  if (id === admin.id && (!v.dados.admin || !ativa)) return { erro: "Você não pode tirar o seu próprio acesso de administrador nem desativar a sua conta." };
  const outro = await db.conta.findUnique({ where: { email: v.dados.email }, select: { id: true } });
  if (outro && outro.id !== id) return { erro: "Já existe outra conta com este e-mail." };
  await db.$transaction([
    db.contaNucleo.deleteMany({ where: { contaId: id } }),
    db.conta.update({
      where: { id },
      data: {
        nome: v.dados.nome, email: v.dados.email, admin: v.dados.admin, ativa, celular: v.dados.celular,
        nucleos: { create: v.dados.nucleos.map((nucleo) => ({ nucleo })) },
        // desativar derruba as sessões abertas na hora
        ...(atual.ativa && !ativa ? { sessaoVersao: { increment: 1 } } : {}),
      },
    }),
  ]);
  await registrar(admin, "conta_alterada", {
    detalhe: `${v.dados.nome} <${v.dados.email}>${v.dados.admin ? ", administrador" : ""}${ativa ? "" : ", DESATIVADA"}; núcleos: ${v.dados.nucleos.join(", ") || "nenhum"}${v.dados.celular ? `; celular ${v.dados.celular}` : "; sem celular"}`,
  });
  revalidatePath("/contas");
  return { ok: "Conta salva." };
}

// Minha conta: o próprio celular, para receber pelo WhatsApp o aviso de ficha que foi para a secretaria
export async function meuCelularAction(_prev: Estado, fd: FormData): Promise<Estado> {
  const conta = await exigirConta();
  const celular = lerCelularConta(texto(fd, "celular"));
  if (celular === undefined) return { erro: "Celular inválido: use DDD + número de celular, ex.: (48) 99999-0000." };
  await db.conta.update({ where: { id: conta.id }, data: { celular } });
  await registrar(conta, "conta_alterada", { detalhe: `${conta.nome}: ${celular ? `celular ${celular}` : "tirou o celular"}` });
  revalidatePath("/minha-conta");
  return { ok: celular ? "Celular salvo." : "Celular removido: você não recebe mais os avisos pelo WhatsApp." };
}

export async function redefinirSenhaAction(id: number): Promise<Estado> {
  const admin = await exigirAdmin();
  const conta = await db.conta.findUnique({ where: { id }, select: { id: true, nome: true, email: true } });
  if (!conta) return { erro: "Conta não encontrada." };
  const senha = senhaProvisoria((n) => crypto.randomInt(n));
  await db.conta.update({ where: { id }, data: { senha: await bcrypt.hash(senha, 12), sessaoVersao: { increment: 1 } } });
  await registrar(admin, "senha_redefinida", { detalhe: `${conta.nome} <${conta.email}>` });
  return { ok: `Nova senha provisória de ${conta.nome}:`, senha };
}

// ---------- ações do núcleo nas fichas ----------
// a conta precisa acompanhar o núcleo da ficha (exigirNucleo); ficha de outro núcleo responde como inexistente
async function fichaDoNucleo(missaoId: number, nucleo: string, numero: number) {
  const conta = await exigirNucleo(nucleo);
  const ficha = await db.ficha.findUnique({ where: { missaoId_numero: { missaoId: Number(missaoId) || 0, numero: Number(numero) || 0 } } });
  if (!ficha || ficha.nucleo !== nucleo) return { erro: "Ficha não encontrada neste núcleo." } as const;
  return { conta, ficha } as const;
}

function revalidarNucleo(missaoId: number, nucleo: string, numero?: number) {
  revalidatePath(caminhoNucleo(missaoId, nucleo));
  if (numero) revalidatePath(caminhoFicha(missaoId, nucleo, numero));
}

export async function trocarContraSenhaAction(missaoId: number, nucleo: string, numero: number): Promise<Estado> {
  const r = await fichaDoNucleo(missaoId, nucleo, numero);
  if ("erro" in r) return { erro: r.erro };
  if (r.ficha.status === "APROVADA") return { erro: "Ficha já aprovada: a contra-senha não abre mais a ficha." };
  const contraSenha = novaContraSenha();
  await db.ficha.update({ where: { id: r.ficha.id }, data: { contraSenha } });
  await registrar(r.conta, "contra_senha", { missaoId, nucleo, numero });
  revalidarNucleo(missaoId, nucleo, numero);
  return { ok: `Nova contra-senha da ficha nº ${numeroFicha(numero)}. A anterior deixou de valer.`, contraSenha: formatarContraSenha(contraSenha) };
}

// ficha de PAPEL: o núcleo entregou ficha de papel com este nº (controle). O cartão deixa de abrir a ficha online e o
// nº sai de "faltam preencher". Só nº que ninguém preencheu; desfaz enquanto o Quadrante não cadastrou a ficha de papel.
export async function fichaDePapelAction(missaoId: number, nucleo: string, numero: number, papel: boolean): Promise<Estado> {
  const r = await fichaDoNucleo(missaoId, nucleo, numero);
  if ("erro" in r) return { erro: r.erro };
  if (papel) {
    if (r.ficha.status !== "DISPONIVEL") return { erro: "Esta ficha já foi preenchida online: não dá para marcar como papel." };
    if (r.ficha.papelEm || r.ficha.usadaNoPapel) return { ok: "Já estava marcada como ficha de papel." };
    await db.ficha.update({ where: { id: r.ficha.id }, data: { papelEm: new Date(), papelPor: r.conta.nome } });
  } else {
    if (r.ficha.usadaNoPapel) return { erro: "A ficha de papel deste nº já está cadastrada no Quadrante: só a secretaria desfaz, lá." };
    await db.ficha.update({ where: { id: r.ficha.id }, data: { papelEm: null, papelPor: null } });
  }
  await registrar(r.conta, papel ? "papel" : "papel_desfeito", { missaoId, nucleo, numero });
  revalidarNucleo(missaoId, nucleo, numero);
  return { ok: papel ? `Nº ${numeroFicha(numero)} marcado como ficha de papel.` : `Nº ${numeroFicha(numero)} voltou para a ficha online.` };
}

// aprovada: sai do alcance do neocampista e entra na fila de envio ao Quadrante
export async function aprovarAction(missaoId: number, nucleo: string, numero: number): Promise<Estado> {
  const r = await fichaDoNucleo(missaoId, nucleo, numero);
  if ("erro" in r) return { erro: r.erro };
  if (r.ficha.status !== "ENVIADA") return { erro: "Só dá para aprovar uma ficha enviada e ainda não conferida." };
  const outra = r.ficha.cpf ? await cpfEmOutraFicha(missaoId, numero, r.ficha.cpf) : null;
  if (outra !== null) return { erro: `Este CPF também está na ficha nº ${numeroFicha(outra)}. Confira antes de aprovar.` };
  await db.ficha.update({
    where: { id: r.ficha.id },
    data: { status: "APROVADA", aprovadaEm: new Date(), aprovadaPor: r.conta.nome, envio: "PENDENTE", envioErro: null, envioTentativas: 0 },
  });
  await registrar(r.conta, "aprovou", { missaoId, nucleo, numero, detalhe: r.ficha.nome ?? undefined });
  revalidarNucleo(missaoId, nucleo, numero);
  agendarEnvio();
  const whatsapp = await avisarFichaPorWhatsapp(r.conta, r.ficha.id, "aprovada");
  return { ok: `Ficha nº ${numeroFicha(numero)} aprovada. Ela vai para o Quadrante.`, whatsapp };
}

export async function devolverAction(missaoId: number, nucleo: string, numero: number, motivoBruto: string): Promise<Estado> {
  const r = await fichaDoNucleo(missaoId, nucleo, numero);
  if ("erro" in r) return { erro: r.erro };
  if (r.ficha.status !== "ENVIADA") return { erro: "Só dá para devolver uma ficha enviada e ainda não conferida." };
  const motivo = String(motivoBruto ?? "").trim().slice(0, 500);
  if (!motivo) return { erro: "Escreva o que precisa ser corrigido." };
  await db.ficha.update({ where: { id: r.ficha.id }, data: { status: "DEVOLVIDA", motivoDevolucao: motivo } });
  await registrar(r.conta, "devolveu", { missaoId, nucleo, numero, detalhe: motivo });
  revalidarNucleo(missaoId, nucleo, numero);
  const whatsapp = await avisarFichaPorWhatsapp(r.conta, r.ficha.id, "devolvida");
  return { ok: "Ficha devolvida. Ao entrar de novo, a pessoa vê o que corrigir.", whatsapp };
}

// desistência antes da aprovação: registra e libera o nº com a mesma contra-senha. Depois de aprovada, é no Quadrante.
export async function desistenciaAction(missaoId: number, nucleo: string, numero: number, motivoBruto: string): Promise<Estado> {
  const r = await fichaDoNucleo(missaoId, nucleo, numero);
  if ("erro" in r) return { erro: r.erro };
  const { ficha, conta } = r;
  if (ficha.status === "DISPONIVEL") return { erro: "Esta ficha ainda não foi preenchida." };
  // aprovada e recusada pelo Quadrante (não está lá): a desistência ainda é aqui
  if (ficha.status === "APROVADA" && ficha.envio !== "ERRO") {
    return { erro: "Esta ficha já foi aprovada e vai (ou já foi) para o Quadrante: a desistência agora é marcada lá, em Fichas." };
  }
  const motivo = String(motivoBruto ?? "").trim().replace(/\s+/g, " ");
  if (motivo.length < 3) return { erro: "Escreva o motivo da desistência." };
  if (motivo.length > 500) return { erro: "O motivo pode ter no máximo 500 caracteres." };
  await db.$transaction(async (tx) => {
    await tx.desistencia.create({
      data: { missaoId, numero, nucleo, nome: ficha.nome ?? "(sem nome)", cpf: ficha.cpf, celular: ficha.celular, motivo, desistiuPor: conta.nome },
    });
    await liberarNumero(tx, missaoId, numero);
  });
  await registrar(conta, "desistencia", { missaoId, nucleo, numero, detalhe: motivo });
  revalidarNucleo(missaoId, nucleo, numero);
  agendarEnvio();
  return { ok: `Desistência registrada. O nº ${numeroFicha(numero)} ficou livre com a mesma contra-senha: o cartão vale para quem for no lugar.` };
}

// ---------- administrador: missões e faixas ----------
// libera (ou atualiza) a missão do Quadrante aqui, com os dados que a ficha pública mostra
export async function liberarMissaoAction(missaoId: number): Promise<Estado> {
  const admin = await exigirAdmin();
  const r = await q.missoes();
  if (!r.ok) return { erro: r.erro };
  const m = r.dados.missoes.find((x) => x.id === Number(missaoId));
  if (!m) return { erro: "Missão não encontrada no Quadrante." };
  if (!m.slug) return { erro: "A missão não tem apelido de endereço no Quadrante." };
  const dados = {
    nome: m.nome, tipo: m.tipo, slug: m.slug, dataInicio: m.dataInicio, dataFim: m.dataFim,
    valor: m.valor, pixChave: m.pixChave, contatoFinanceiro: m.contatoFinanceiro,
  };
  const existia = await db.missao.findUnique({ where: { id: m.id }, select: { id: true } });
  await db.missao.upsert({ where: { id: m.id }, create: { id: m.id, ...dados }, update: dados });
  await registrar(admin, "missao", { missaoId: m.id, detalhe: `${existia ? "atualizou do Quadrante" : "liberou"}: ${m.nome}` });
  revalidatePath("/missoes");
  return { ok: existia ? `"${m.nome}" atualizada com os dados do Quadrante.` : `"${m.nome}" liberada. Crie as faixas e abra a ficha online.` };
}

export async function abrirFichaAction(missaoId: number, abrir: boolean): Promise<Estado> {
  const admin = await exigirAdmin();
  const m = await db.missao.update({ where: { id: Number(missaoId) || 0 }, data: { fichaAberta: abrir } }).catch(() => null);
  if (!m) return { erro: "Missão não encontrada." };
  await registrar(admin, "missao", { missaoId: m.id, detalhe: `${abrir ? "abriu" : "fechou"} a ficha online: ${m.nome}` });
  revalidatePath("/missoes");
  return { ok: abrir ? "Ficha online aberta." : "Ficha online fechada." };
}

export async function criarFaixaAction(_prev: Estado, fd: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const missaoId = Number(fd.get("missaoId"));
  const nucleo = texto(fd, "nucleo").trim();
  const de = Number(fd.get("de"));
  const ate = Number(fd.get("ate"));
  const erro = erroFaixa(de, ate);
  if (erro) return { erro };
  const missao = await db.missao.findUnique({ where: { id: missaoId || 0 }, select: { id: true } });
  if (!missao) return { erro: "Escolha a missão." };
  const lista = await nucleosDoQuadrante();
  if ("erro" in lista) return lista;
  if (!lista.includes(nucleo)) return { erro: "Escolha o núcleo na lista." };
  const r = await gerarFaixa(missaoId, de, ate, nucleo);
  await registrar(admin, "faixa", { missaoId, nucleo, detalhe: `${numeroFicha(de)} a ${numeroFicha(ate)}: ${r.criadas} criada(s)` });
  revalidatePath("/missoes");
  agendarEnvio();
  const partes = [`${r.criadas} ${r.criadas === 1 ? "ficha criada" : "fichas criadas"} para ${nucleo}.`];
  if (r.jaExistiam) partes.push(`${r.jaExistiam} ${r.jaExistiam === 1 ? "número já existia e ficou" : "números já existiam e ficaram"} como estava.`);
  if (r.deOutroNucleo.length) partes.push(`De outro núcleo: ${textoFaixas(r.deOutroNucleo)}.`);
  return { ok: partes.join(" ") };
}

// número que ninguém preencheu (ex.: faixa criada a mais)
export async function excluirNumeroAction(missaoId: number, numero: number): Promise<Estado> {
  const admin = await exigirAdmin();
  const f = await db.ficha.findUnique({ where: { missaoId_numero: { missaoId: Number(missaoId) || 0, numero: Number(numero) || 0 } } });
  if (!f) return { erro: "Número não encontrado." };
  if (f.status !== "DISPONIVEL") return { erro: "Só dá para excluir número que ninguém preencheu." };
  await db.ficha.delete({ where: { id: f.id } });
  await registrar(admin, "excluiu_numero", { missaoId, nucleo: f.nucleo, numero });
  revalidatePath("/missoes");
  agendarEnvio();
  revalidarNucleo(missaoId, f.nucleo);
  return { ok: `Nº ${numeroFicha(numero)} excluído.` };
}

// preenchimento por engano ou teste, ainda não aprovado: volta em branco com a mesma contra-senha, sem desistência
export async function apagarPreenchimentoAction(missaoId: number, numero: number): Promise<Estado> {
  const admin = await exigirAdmin();
  const f = await db.ficha.findUnique({ where: { missaoId_numero: { missaoId: Number(missaoId) || 0, numero: Number(numero) || 0 } } });
  if (!f) return { erro: "Número não encontrado." };
  if (f.status === "APROVADA" && f.envio !== "ERRO") return { erro: "Ficha já aprovada: vai (ou já foi) para o Quadrante, e é lá que ela é excluída." };
  if (f.status === "DISPONIVEL") return { erro: "Esta ficha ainda não foi preenchida." };
  await db.$transaction((tx) => liberarNumero(tx, f.missaoId, f.numero));
  await registrar(admin, "apagou", { missaoId, nucleo: f.nucleo, numero, detalhe: f.nome ?? undefined });
  revalidarNucleo(missaoId, f.nucleo, numero);
  agendarEnvio();
  return { ok: "Preenchimento apagado. O nº voltou em branco com a mesma contra-senha." };
}

// ---------- administrador: envio ao Quadrante ----------
// manda de novo a ficha que o Quadrante recusou (depois de resolver lá, ex.: o nº de papel)
export async function reenviarAction(missaoId: number, numero: number): Promise<Estado> {
  const admin = await exigirAdmin();
  const f = await db.ficha.findUnique({ where: { missaoId_numero: { missaoId: Number(missaoId) || 0, numero: Number(numero) || 0 } } });
  if (!f || f.status !== "APROVADA") return { erro: "Ficha aprovada não encontrada." };
  if (f.envio === "ENVIADA") return { erro: "Esta ficha já está no Quadrante." };
  await registrar(admin, "reenviou", { missaoId: f.missaoId, nucleo: f.nucleo, numero: f.numero });
  const r = await enviarFicha(f.id);
  revalidarNucleo(f.missaoId, f.nucleo, f.numero);
  if (r.ok) {
    agendarEnvio();
    return { ok: "Ficha recebida pelo Quadrante." };
  }
  return { erro: r.definitiva ? `O Quadrante recusou de novo: ${r.erro}` : `${r.erro} Ela continua na fila e vai sozinha quando o Quadrante responder.` };
}

export async function sincronizarAction(missaoId: number): Promise<Estado> {
  const admin = await exigirAdmin();
  const m = await db.missao.findUnique({ where: { id: Number(missaoId) || 0 }, select: { id: true, nome: true } });
  if (!m) return { erro: "Missão não encontrada." };
  const r = await sincronizarMissao(m.id);
  await registrar(admin, "sincronizou", { missaoId: m.id, detalhe: r.ok ? `${r.liberadas} nº(s) liberado(s) pelo Quadrante` : r.erro });
  revalidatePath("/missoes");
  revalidatePath("/m", "layout");
  if (!r.ok) return { erro: r.erro };
  return { ok: r.liberadas ? `Sincronizado. ${r.liberadas} nº(s) liberado(s) pelo Quadrante.` : "Sincronizado com o Quadrante." };
}

// traz as fichas online criadas no Quadrante para cá (uma vez por missão; ver migracao.ts)
export async function migrarMissaoAction(missaoId: number, nucleoSemNucleo: string): Promise<Estado> {
  const admin = await exigirAdmin();
  const r = await migrarMissao(Number(missaoId) || 0, nucleoSemNucleo.trim() || null, admin);
  revalidatePath("/missoes");
  revalidatePath("/", "layout");
  return "erro" in r ? { erro: r.erro } : { ok: r.ok };
}

// ---------- administrador: "Prepare sua bagagem" da missão (saída, encerramento, telefone) ----------
export async function salvarOrientacoesAction(missaoId: number, dados: { saida: string; encerramento: string; telefone: string }): Promise<Estado> {
  const admin = await exigirAdmin();
  const m = await db.missao.findUnique({ where: { id: Number(missaoId) || 0 }, select: { id: true, slug: true } });
  if (!m) return { erro: "Missão não encontrada." };
  const limpo = (s: string, max: number) => String(s ?? "").trim().replace(/\r/g, "").slice(0, max) || null;
  await db.missao.update({
    where: { id: m.id },
    data: { saida: limpo(dados.saida, 400), encerramento: limpo(dados.encerramento, 400), telefoneUrgente: limpo(dados.telefone, 80) },
  });
  await registrar(admin, "orientacoes", { missaoId: m.id });
  revalidatePath("/missoes");
  revalidatePath(`/ficha/${m.slug}`, "layout");
  return { ok: "Orientações salvas." };
}
