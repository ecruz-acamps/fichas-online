// Traz para o app as fichas online de uma missão que foram criadas no Quadrante (antes do app), uma vez por missão:
// 1. o Quadrante fecha a ficha online dele e manda as fichas (contra-senhas, dados, situação) e as desistências;
// 2. o app busca as selfies uma a uma e grava tudo de uma vez (se algo falhar, nada fica gravado e dá para repetir);
// 3. a sincronização dos números avisa o Quadrante ("migrada"), e lá as contra-senhas e os dados das fichas ainda não
//    confirmadas são apagados. As confirmadas continuam lá como neocampistas; aqui ficam aprovadas e "no Quadrante".
import "server-only";
import { db } from "./db";
import * as q from "./quadrante";
import { sincronizarMissao } from "./envio";
import { migrarFichas } from "./migracaoRegras";
import { registrar } from "./registro";

export async function migrarMissao(missaoId: number, nucleoSemNucleo: string | null, conta: { id: number; nome: string }): Promise<{ ok: string } | { erro: string }> {
  if ((await db.ficha.count({ where: { missaoId } })) > 0) return { erro: "Esta missão já tem fichas no app: a migração é só para missão sem fichas aqui." };
  const lista = await q.missoes();
  if (!lista.ok) return { erro: lista.erro };
  const m = lista.dados.missoes.find((x) => x.id === missaoId);
  if (!m) return { erro: "Missão não encontrada no Quadrante." };
  if (!m.fichasOnlineNoQuadrante) return { erro: "Esta missão não tem fichas online criadas no Quadrante." };
  if (m.fichasOnlineNoQuadrante.semNucleo > 0) {
    const st = await q.status();
    if (!st.ok) return { erro: st.erro };
    if (!nucleoSemNucleo || !st.dados.nucleos.includes(nucleoSemNucleo)) {
      return { erro: `${m.fichasOnlineNoQuadrante.semNucleo} número(s) não têm núcleo no Quadrante: escolha o núcleo deles.` };
    }
  }

  const exp = await q.exportarMigracao(missaoId);
  if (!exp.ok) return { erro: exp.erro };
  const mig = migrarFichas(exp.dados.fichas, nucleoSemNucleo);
  if ("erro" in mig) return mig;
  const selfies = new Map<number, Uint8Array<ArrayBuffer>>();
  for (const f of exp.dados.fichas) {
    if (!f.temSelfie || f.status === "DISPONIVEL") continue;
    const s = await q.selfieDaMigracao(missaoId, f.numero);
    if ("erro" in s) return { erro: `${s.erro} Nada foi gravado; tente de novo.` };
    selfies.set(f.numero, s);
  }

  const dadosMissao = {
    nome: m.nome, tipo: m.tipo, slug: m.slug, dataInicio: m.dataInicio, dataFim: m.dataFim,
    valor: m.valor, pixChave: m.pixChave, contatoFinanceiro: m.contatoFinanceiro,
  };
  await db.$transaction(async (tx) => {
    const agora = new Date();
    const aberta = { fichaAberta: exp.dados.fichaOnlineAberta, migradaEm: agora };
    await tx.missao.upsert({ where: { id: missaoId }, create: { id: missaoId, ...dadosMissao, ...aberta }, update: { ...dadosMissao, ...aberta } });
    await tx.ficha.createMany({ data: mig.fichas.map((f) => ({ missaoId, ...f })) });
    const ids = await tx.ficha.findMany({ where: { missaoId, numero: { in: [...selfies.keys()] } }, select: { id: true, numero: true } });
    for (const { id, numero } of ids) await tx.fichaSelfie.create({ data: { fichaId: id, dados: selfies.get(numero)! } });
    if (exp.dados.desistencias.length) {
      await tx.desistencia.createMany({
        data: exp.dados.desistencias.map((d) => ({
          missaoId, numero: d.numero, nucleo: d.nucleo, nome: d.nome, cpf: d.cpf, celular: d.celular, motivo: d.motivo,
          desistiuEm: new Date(d.desistiuEm), desistiuPor: d.desistiuPor,
        })),
      });
    }
  });
  const n = mig.fichas.length;
  await registrar(conta, "migrou", {
    missaoId, detalhe: `${m.nome}: ${n} ficha(s), ${selfies.size} selfie(s), ${exp.dados.desistencias.length} desistência(s)`,
  });
  const s = await sincronizarMissao(missaoId);
  const partes = [`${n} ${n === 1 ? "ficha trazida" : "fichas trazidas"} do Quadrante, com as mesmas contra-senhas.`];
  partes.push(exp.dados.fichaOnlineAberta ? "A ficha online continua aberta, agora aqui." : "A ficha online está fechada: abra aqui quando quiser.");
  if (!s.ok) partes.push(`A sincronização com o Quadrante falhou (${s.erro}): use "Sincronizar agora".`);
  return { ok: partes.join(" ") };
}
