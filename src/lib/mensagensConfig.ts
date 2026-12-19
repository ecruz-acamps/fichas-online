// Modelos das mensagens editados em Sistema › Mensagens, guardados na tabela Configuracao ("msg_<tipo>").
// Sem linha (ou apagada por "Voltar ao padrão"): vale o texto padrão de mensagens.ts.
import "server-only";
import { db } from "./db";
import { TIPOS_MENSAGEM, modeloDe, type Modelos, type TipoMensagem } from "./mensagens";

const chave = (tipo: TipoMensagem) => `msg_${tipo}`;

// modelos já resolvidos: o salvo ou o padrão, para cada tipo
export async function lerModelos(): Promise<Modelos> {
  const linhas = await db.configuracao.findMany({ where: { chave: { in: TIPOS_MENSAGEM.map(chave) } } });
  const salvos = Object.fromEntries(linhas.map((l) => [l.chave.slice(4), l.valor])) as Partial<Modelos>;
  return Object.fromEntries(TIPOS_MENSAGEM.map((t) => [t, modeloDe(salvos, t)])) as Modelos;
}

// só os que foram mudados (a tela marca "personalizado")
export async function tiposPersonalizados(): Promise<TipoMensagem[]> {
  const linhas = await db.configuracao.findMany({ where: { chave: { in: TIPOS_MENSAGEM.map(chave) } }, select: { chave: true, valor: true } });
  return linhas.filter((l) => l.valor.trim()).map((l) => l.chave.slice(4) as TipoMensagem);
}

export async function salvarModelo(tipo: TipoMensagem, texto: string | null) {
  if (texto === null) await db.configuracao.deleteMany({ where: { chave: chave(tipo) } });
  else await db.configuracao.upsert({ where: { chave: chave(tipo) }, create: { chave: chave(tipo), valor: texto }, update: { valor: texto } });
}
