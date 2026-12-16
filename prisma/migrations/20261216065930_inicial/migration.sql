-- CreateTable
CREATE TABLE "Conta" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "senha" TEXT,
    "admin" BOOLEAN NOT NULL DEFAULT false,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "sessaoVersao" INTEGER NOT NULL DEFAULT 0,
    "criadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimoAcessoEm" DATETIME
);

-- CreateTable
CREATE TABLE "ContaNucleo" (
    "contaId" INTEGER NOT NULL,
    "nucleo" TEXT NOT NULL,

    PRIMARY KEY ("contaId", "nucleo"),
    CONSTRAINT "ContaNucleo_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "Conta" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Registro" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contaId" INTEGER,
    "contaNome" TEXT NOT NULL,
    "acao" TEXT NOT NULL,
    "missaoId" INTEGER,
    "nucleo" TEXT,
    "numero" INTEGER,
    "detalhe" TEXT,
    CONSTRAINT "Registro_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "Conta" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Conta_email_key" ON "Conta"("email");

-- CreateIndex
CREATE INDEX "Registro_em_idx" ON "Registro"("em");

-- CreateIndex
CREATE INDEX "Registro_contaId_idx" ON "Registro"("contaId");
