// Fila de envio ao Quadrante. Roda sozinha a cada 2 minutos (src/instrumentation.ts) e logo depois das ações que mudam
// uma ficha (agendarEnvio). Em cada rodada:
// 1. manda as fichas aprovadas que ainda não chegaram lá (envio PENDENTE). Recusa do Quadrante (nº de papel de outra
//    pessoa, CPF repetido, dados) vira ERRO, que o administrador manda de novo depois de resolver; falha de rede ou
//    Quadrante fora do ar fica PENDENTE e vai na próxima rodada;
// 2. sincroniza os números de cada missão: o Quadrante fica sabendo quantos números cada núcleo tem e quais já foram
//    preenchidos, e responde com os nºs aprovados que ele liberou (desistência ou ficha excluída em Fichas: aqui o nº
//    volta livre, com a mesma contra-senha) e os usados em ficha de papel (o cartão deixa de abrir a ficha).
import "server-only";
import { after } from "next/server";
import { db } from "./db";
import * as q from "./quadrante";
import { liberarNumero } from "./fichas";
import { registrar } from "./registro";
import { avisarCoordenadoresFichaNaSecretaria } from "./whatsapp";
import { desistenciaDaFicha, falhaDefinitiva, situacaoNoQuadrante } from "./regras";

const INTERVALO = 2 * 60_000;

// ---------- 1. fichas aprovadas ----------
export async function enviarFicha(fichaId: number): Promise<{ ok: true } | { ok: false; erro: string; definitiva: boolean }> {
  const f = await db.ficha.findUnique({ where: { id: fichaId }, include: { selfie: true } });
  if (!f || f.status !== "APROVADA") return { ok: false, erro: "Ficha não está aprovada.", definitiva: true };
  if (!f.dados || !f.selfie || !f.enviadaEm || !f.aceiteEm || !f.aprovadaEm) {
    const erro = "Ficha aprovada sem dados, selfie ou datas.";
    await db.ficha.update({ where: { id: f.id }, data: { envio: "ERRO", envioErro: erro } });
    return { ok: false, erro, definitiva: true };
  }
  const r = await q.enviarFicha(
    f.missaoId,
    f.numero,
    {
      nucleo: f.nucleo,
      dados: JSON.parse(f.dados),
      selfie: Buffer.from(f.selfie.dados).toString("base64"),
      enviadaEm: f.enviadaEm.toISOString(),
      aceiteEm: f.aceiteEm.toISOString(),
      aprovadaEm: f.aprovadaEm.toISOString(),
      ipEnvio: f.ipEnvio,
    },
    { nome: f.aprovadaPor ?? "Núcleo", email: null },
  );
  if (r.ok) {
    await db.ficha.update({
      where: { id: f.id },
      data: { envio: "ENVIADA", envioErro: null, enviadaQuadranteEm: new Date(), envioTentativas: { increment: 1 } },
    });
    // só na primeira vez que o Quadrante recebe a ficha (um reenvio não repete o aviso); sem esperar o WhatsApp
    if (!f.enviadaQuadranteEm) void avisarCoordenadoresFichaNaSecretaria(f.id);
    return { ok: true };
  }
  const definitiva = falhaDefinitiva(r.status);
  await db.ficha.update({
    where: { id: f.id },
    data: { envio: definitiva ? "ERRO" : "PENDENTE", envioErro: r.erro.slice(0, 500), envioTentativas: { increment: 1 } },
  });
  if (definitiva) await registrar(null, "quadrante_recusou", { missaoId: f.missaoId, nucleo: f.nucleo, numero: f.numero, detalhe: `O Quadrante recusou: ${r.erro}` });
  return { ok: false, erro: r.erro, definitiva };
}

// ---------- 1b. pagamento ----------
// Comprovante (o mais recente) e "pagamento conferido" das fichas que já estão no Quadrante: vai quando muda. Lá o
// comprovante entra na ficha (OneDrive) e o conferido do núcleo deixa a ficha "OK - PAGO".
const assinaturaPagamento = (comprovanteId: number | undefined, conferido: boolean) => `${comprovanteId ?? 0}|${conferido ? 1 : 0}`;

export async function enviarPagamentos(): Promise<void> {
  const fichas = await db.ficha.findMany({
    where: { status: "APROVADA", envio: "ENVIADA" },
    select: {
      id: true, missaoId: true, numero: true, nucleo: true, pagamentoEnviado: true, pagamentoErro: true, pagamentoConferidoEm: true, pagamentoConferidoPor: true,
      comprovantes: { select: { id: true }, orderBy: { recebidoEm: "desc" }, take: 1 },
    },
  });
  for (const f of fichas) {
    const ultimo = f.comprovantes[0]?.id;
    const assinatura = assinaturaPagamento(ultimo, Boolean(f.pagamentoConferidoEm));
    if (assinatura === (f.pagamentoEnviado ?? "0|0")) {
      // voltou ao que o Quadrante já tem (ex.: desfez o que não tinha chegado lá): a falha não vale mais
      if (f.pagamentoErro) await db.ficha.update({ where: { id: f.id }, data: { pagamentoErro: null } });
      continue;
    }
    const c = ultimo ? await db.comprovante.findUnique({ where: { id: ultimo }, select: { id: true, tipo: true, dados: true } }) : null;
    const r = await q.enviarPagamento(f.missaoId, f.numero, {
      comprovante: c ? { id: c.id, tipo: c.tipo, arquivo: Buffer.from(c.dados).toString("base64") } : null,
      conferido: f.pagamentoConferidoEm ? { em: f.pagamentoConferidoEm.toISOString(), por: `${f.pagamentoConferidoPor ?? "Núcleo"} (${f.nucleo})` } : null,
    });
    if (r.ok) {
      await db.ficha.update({ where: { id: f.id }, data: { pagamentoEnviado: assinatura, pagamentoErro: null, pagoNoQuadrante: r.dados.pago } });
      continue;
    }
    // recusa dos dados (400): não insiste até mudar de novo. Rede, OneDrive desligado lá ou Quadrante ainda sem esta
    // rota (404, antes de atualizar): tenta de novo na próxima rodada
    const definitiva = r.status === 400;
    await db.ficha.update({ where: { id: f.id }, data: { pagamentoErro: r.erro.slice(0, 300), ...(definitiva ? { pagamentoEnviado: assinatura } : {}) } });
    if (!definitiva) break;
  }
}

// ---------- 2. números ----------
export async function sincronizarMissao(missaoId: number): Promise<{ ok: true; liberadas: number } | { ok: false; erro: string }> {
  const fichas = await db.ficha.findMany({ where: { missaoId }, select: { numero: true, nucleo: true, status: true, enviadaQuadranteEm: true } });
  const missao = await db.missao.findUnique({ where: { id: missaoId }, select: { migradaEm: true } });
  const r = await q.enviarNumeros(
    missaoId,
    fichas.map((f) => ({ numero: f.numero, nucleo: f.nucleo, situacao: situacaoNoQuadrante(f) })),
    Boolean(missao?.migradaEm),
  );
  if (!r.ok) {
    await db.missao.update({ where: { id: missaoId }, data: { sincronizacaoErro: r.erro.slice(0, 500) } });
    return { ok: false, erro: r.erro };
  }

  let liberadas = 0;
  for (const l of r.dados.liberadas) {
    const f = await db.ficha.findUnique({ where: { missaoId_numero: { missaoId, numero: l.numero } } });
    if (!f || f.status !== "APROVADA" || !f.enviadaQuadranteEm) continue;
    const d = desistenciaDaFicha(l.desistencia, f.aprovadaEm);
    await db.$transaction(async (tx) => {
      if (d) {
        await tx.desistencia.create({
          data: {
            missaoId, numero: f.numero, nucleo: f.nucleo, nome: f.nome ?? "(sem nome)", cpf: f.cpf, celular: f.celular,
            motivo: d.motivo.slice(0, 500), desistiuEm: new Date(d.desistiuEm), desistiuPor: `${d.desistiuPor} (no Quadrante)`.slice(0, 120),
          },
        });
      }
      await liberarNumero(tx, missaoId, f.numero);
    });
    liberadas++;
    await registrar(null, "quadrante_liberou", {
      missaoId, nucleo: f.nucleo, numero: f.numero,
      detalhe: `${f.nome ?? ""}: ${d ? `desistência (${d.motivo})` : "ficha excluída no Quadrante"}`,
    });
  }

  const papel = r.dados.usadasNoPapel;
  await db.$transaction([
    // a ficha de papel saiu do Quadrante (desistência ou excluída lá): o nº volta a ser livre aqui, também para o núcleo
    db.ficha.updateMany({ where: { missaoId, usadaNoPapel: true, numero: { notIn: papel } }, data: { usadaNoPapel: false, papelEm: null, papelPor: null } }),
    db.ficha.updateMany({ where: { missaoId, usadaNoPapel: false, numero: { in: papel } }, data: { usadaNoPapel: true } }),
    db.missao.update({ where: { id: missaoId }, data: { sincronizadaEm: new Date(), sincronizacaoErro: null } }),
  ]);
  // pagas no Quadrante (a secretaria conferiu): a ficha aparece como paga aqui também
  if (Array.isArray(r.dados.pagas)) {
    await db.$transaction([
      db.ficha.updateMany({ where: { missaoId, pagoNoQuadrante: true, numero: { notIn: r.dados.pagas } }, data: { pagoNoQuadrante: false } }),
      db.ficha.updateMany({ where: { missaoId, status: "APROVADA", pagoNoQuadrante: false, numero: { in: r.dados.pagas } }, data: { pagoNoQuadrante: true } }),
    ]);
  }
  // o que foi liberado aqui volta ao Quadrante já como livre
  if (liberadas) await sincronizarMissao(missaoId);
  return { ok: true, liberadas };
}

// ---------- rodada ----------
// uma rodada por vez; pedido durante uma rodada faz rodar de novo no fim (as mudanças do meio não se perdem)
const estado = globalThis as unknown as { __filaQuadrante?: { rodando: boolean; denovo: boolean; timer?: NodeJS.Timeout } };
const fila = (estado.__filaQuadrante ??= { rodando: false, denovo: false });

export async function rodarFila(): Promise<void> {
  if (!q.quadranteConfigurado()) return;
  if (fila.rodando) {
    fila.denovo = true;
    return;
  }
  fila.rodando = true;
  try {
    do {
      fila.denovo = false;
      const pendentes = await db.ficha.findMany({ where: { status: "APROVADA", envio: "PENDENTE" }, select: { id: true }, orderBy: { aprovadaEm: "asc" } });
      for (const p of pendentes) {
        const r = await enviarFicha(p.id);
        // Quadrante fora do ar: não adianta insistir com as outras nesta rodada
        if (!r.ok && !r.definitiva) break;
      }
      await enviarPagamentos();
      const missoes = await db.missao.findMany({ where: { fichas: { some: {} } }, select: { id: true } });
      for (const m of missoes) await sincronizarMissao(m.id);
    } while (fila.denovo);
  } catch (e) {
    console.warn(`[fila do Quadrante] ${(e as Error).message}`);
  } finally {
    fila.rodando = false;
  }
}

// depois da resposta ao navegador (ação que mudou ficha ou número)
export function agendarEnvio() {
  after(() => rodarFila());
}

export function iniciarFilaPeriodica() {
  if (fila.timer) return;
  fila.timer = setInterval(() => void rodarFila(), INTERVALO);
  fila.timer.unref();
  setTimeout(() => void rodarFila(), 10_000).unref();
}
