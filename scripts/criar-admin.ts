// Cria (ou reativa) uma conta de administrador do app e mostra uma senha provisória.
// Uso no servidor, na pasta do app:  npm run criar-admin -- email@exemplo.com "Nome Sobrenome"
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { emailValido, normalizarEmail, senhaProvisoria } from "../src/lib/regras";

async function main() {
  const [emailBruto, ...resto] = process.argv.slice(2);
  const email = normalizarEmail(emailBruto ?? "");
  const nome = resto.join(" ").replace(/\s+/g, " ").trim();
  if (!emailValido(email) || nome.split(" ").length < 2) {
    console.error('Uso: npm run criar-admin -- email@exemplo.com "Nome Sobrenome"');
    process.exit(1);
  }
  const db = new PrismaClient();
  const senha = senhaProvisoria((n) => crypto.randomInt(n));
  const hash = await bcrypt.hash(senha, 12);
  await db.conta.upsert({
    where: { email },
    create: { email, nome, admin: true, senha: hash },
    update: { admin: true, ativa: true, senha: hash, sessaoVersao: { increment: 1 } },
  });
  await db.registro.create({ data: { contaNome: "terminal", acao: "conta_criada", detalhe: `${nome} <${email}>, administrador (npm run criar-admin)` } });
  await db.$disconnect();
  console.log(`Administrador ${nome} <${email}> pronto. Senha provisória: ${senha}`);
  console.log("Troque em Minha conta depois de entrar. Escolha os seus núcleos em Contas.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
