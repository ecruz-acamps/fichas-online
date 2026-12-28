// Textos das mensagens do WhatsApp (automáticas e as dos botões Copiar/WhatsApp), editáveis em Sistema › Mensagens.
// Cada texto é um modelo com campos entre chaves, ex.: {numero}, trocados na hora de mandar. Modelo não salvo (ou
// apagado) usa o texto padrão abaixo. Puro: roda no servidor e no navegador.

export const TIPOS_MENSAGEM = ["cartao", "confirmacao", "devolucao", "preenchida", "corrigida", "secretaria"] as const;
export type TipoMensagem = (typeof TIPOS_MENSAGEM)[number];
export type Modelos = Record<TipoMensagem, string>;

export const CAMPOS: Record<string, string> = {
  nome: "nome completo da pessoa",
  primeiro_nome: "primeiro nome da pessoa",
  missao: "nome do acampamento (missão)",
  numero: "nº da ficha",
  contra_senha: "contra-senha do cartão",
  nucleo: "núcleo da ficha",
  motivo: "o que corrigir (escrito na devolução)",
  link: "endereço (no cartão e na devolução, o link que já abre a ficha da pessoa; nas mensagens aos coordenadores, a conferência)",
  orientacoes: "endereço das orientações: o que levar, a saída e o encerramento",
};

export const MENSAGENS: Record<TipoMensagem, { titulo: string; quando: string; para: string; campos: string[]; padrao: string }> = {
  cartao: {
    titulo: "Cartão da ficha",
    quando: "Botões Copiar e WhatsApp da lista do núcleo e dos cartões: nº, contra-senha e o endereço da ficha online.",
    para: "a pessoa",
    campos: ["missao", "numero", "contra_senha", "link"],
    padrao: [
      "Paz e bem! 🙏",
      "",
      "Aqui é do *Acampamento São Padre Pio*. Esta é a sua ficha de inscrição online do *{missao}*:",
      "",
      "Nº da ficha: *{numero}*",
      "Contra-senha: *{contra_senha}*",
      "",
      "Toque no link para abrir a sua ficha: {link}",
      "",
      "Se pedir, digite o número e a contra-senha acima. Tenha à mão o seu CPF e o telefone de um responsável; a ficha também pede uma selfie.",
    ].join("\n"),
  },
  confirmacao: {
    titulo: "Ficha aprovada",
    quando: "Quando o núcleo aprova a ficha (automática, ou pelo botão do WhatsApp).",
    para: "a pessoa",
    campos: ["primeiro_nome", "nome", "missao", "orientacoes"],
    padrao: [
      "Paz e bem, {primeiro_nome}! 🙏",
      "",
      "Aqui é do *Acampamento São Padre Pio*.",
      "Com muita alegria, confirmamos a sua inscrição no *{missao}*! Sua ficha foi recebida e conferida pelo seu núcleo.",
      "",
      "“Aquele que começou em você a boa obra há de levá-la à perfeição” (Fl 1,6). Desde já estamos rezando por você e preparando tudo com muito carinho para este encontro com Deus.",
      "",
      "O que levar, a saída e o encerramento estão aqui: {orientacoes}",
      "",
      "Como dizia São Padre Pio: *“Reze, espere e não se preocupe.”*",
      "",
      "Que Deus o abençoe. Até breve!",
    ].join("\n"),
  },
  devolucao: {
    titulo: "Ficha devolvida para correção",
    quando: "Quando o núcleo devolve a ficha (automática, ou pelo botão do WhatsApp).",
    para: "a pessoa",
    campos: ["primeiro_nome", "nome", "missao", "motivo", "link"],
    padrao: [
      "Paz e bem, {primeiro_nome}! 🙏",
      "",
      "Aqui é do *Acampamento São Padre Pio*. Recebemos a sua ficha do *{missao}*, mas precisamos de um ajuste:",
      "",
      "{motivo}",
      "",
      "Por favor, toque no link para abrir a sua ficha, corrija e envie: {link} (se pedir, use o número e a contra-senha do cartão). Obrigado!",
    ].join("\n"),
  },
  preenchida: {
    titulo: "Ficha preenchida",
    quando: "Quando a pessoa envia a ficha online.",
    para: "os coordenadores do núcleo",
    campos: ["numero", "nome", "nucleo", "missao", "link"],
    padrao: [
      "Paz e bem! 📝",
      "",
      "A ficha nº *{numero}* ({nome}) do núcleo *{nucleo}*, no *{missao}*, está preenchida.",
      "",
      "Veja se está tudo OK e encaminhe para a secretaria (botão Aprovar):",
      "{link}",
    ].join("\n"),
  },
  corrigida: {
    titulo: "Ficha corrigida",
    quando: "Quando a pessoa envia de novo a ficha que tinha sido devolvida.",
    para: "os coordenadores do núcleo",
    campos: ["numero", "nome", "nucleo", "missao", "link"],
    padrao: [
      "Paz e bem! 📝",
      "",
      "A ficha nº *{numero}* ({nome}) do núcleo *{nucleo}*, no *{missao}*, foi corrigida e enviada de novo.",
      "",
      "Veja se está tudo OK e encaminhe para a secretaria (botão Aprovar):",
      "{link}",
    ].join("\n"),
  },
  secretaria: {
    titulo: "Ficha na secretaria",
    quando: "Quando o Quadrante recebe a ficha aprovada.",
    para: "os coordenadores do núcleo",
    campos: ["numero", "nome", "nucleo", "missao"],
    padrao: [
      "Paz e bem! ✅",
      "",
      "A ficha nº *{numero}* ({nome}) do núcleo *{nucleo}*, no *{missao}*, está OK.",
      "",
      "De agora em diante é com a secretaria: desistência ou correção desta ficha, fale com ela.",
    ].join("\n"),
  },
};

export const TAMANHO_MAXIMO_MENSAGEM = 3000;

export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;

// troca {campo} pelo valor; campo desconhecido fica como está
export function aplicarModelo(modelo: string, valores: Record<string, string | null | undefined>): string {
  return modelo.replace(/\{([a-z_]+)\}/g, (todo, campo: string) => (campo in valores ? (valores[campo] ?? "") : todo));
}

// modelo salvo, ou o padrão
export function modeloDe(modelos: Partial<Modelos> | null | undefined, tipo: TipoMensagem): string {
  const m = modelos?.[tipo];
  return m && m.trim() ? m : MENSAGENS[tipo].padrao;
}

export function validarModelo(tipo: TipoMensagem, bruto: string): { ok: true; texto: string } | { ok: false; erro: string } {
  const texto = String(bruto ?? "").replace(/\r\n?/g, "\n").trim();
  if (!texto) return { ok: false, erro: "Escreva o texto da mensagem (ou use Voltar ao padrão)." };
  if (texto.length > TAMANHO_MAXIMO_MENSAGEM) return { ok: false, erro: `Texto muito longo: no máximo ${TAMANHO_MAXIMO_MENSAGEM} caracteres.` };
  const usados = [...texto.matchAll(/\{([^{}\s]*)\}/g)].map((m) => m[1]);
  const errados = [...new Set(usados.filter((c) => !MENSAGENS[tipo].campos.includes(c)))];
  if (errados.length) {
    return { ok: false, erro: `Campo que esta mensagem não tem: ${errados.map((c) => `{${c}}`).join(", ")}. Use: ${MENSAGENS[tipo].campos.map((c) => `{${c}}`).join(", ")}.` };
  }
  if (tipo === "cartao" && (!usados.includes("numero") || !usados.includes("contra_senha") || !usados.includes("link"))) {
    return { ok: false, erro: "O cartão precisa ter {numero}, {contra_senha} e {link}: sem eles a pessoa não consegue abrir a ficha." };
  }
  if (tipo === "devolucao" && !usados.includes("motivo")) return { ok: false, erro: "A devolução precisa ter {motivo}: é o que a pessoa tem de corrigir." };
  return { ok: true, texto };
}

// exemplo usado na prévia da tela
export const EXEMPLO: Record<string, string> = {
  nome: "Maria José da Silva",
  primeiro_nome: "Maria",
  missao: "25º Sênior",
  numero: "012",
  contra_senha: "ABCD-1234",
  nucleo: "PONTE",
  motivo: "Falta o telefone de um responsável.",
  link: "https://nucleos.movimentocampista.com.br/ficha/sen-25#012-ABCD1234",
  orientacoes: "https://nucleos.movimentocampista.com.br/ficha/sen-25/orientacoes",
};

export function exemploPara(tipo: TipoMensagem): Record<string, string> {
  return tipo === "preenchida" || tipo === "corrigida" ? { ...EXEMPLO, link: "https://nucleos.movimentocampista.com.br/m/1/PONTE/12" } : EXEMPLO;
}
