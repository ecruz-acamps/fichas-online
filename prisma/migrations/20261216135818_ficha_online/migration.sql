-- CreateTable
CREATE TABLE "Missao" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nome" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "dataInicio" TEXT,
    "dataFim" TEXT,
    "valor" REAL,
    "pixChave" TEXT,
    "contatoFinanceiro" TEXT,
    "fichaAberta" BOOLEAN NOT NULL DEFAULT false,
    "atualizadaEm" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Ficha" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "missaoId" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "nucleo" TEXT NOT NULL,
    "contraSenha" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DISPONIVEL',
    "criadaEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nome" TEXT,
    "cpf" TEXT,
    "celular" TEXT,
    "dados" TEXT,
    "enviadaEm" DATETIME,
    "ipEnvio" TEXT,
    "aceiteEm" DATETIME,
    "motivoDevolucao" TEXT,
    "aprovadaEm" DATETIME,
    "aprovadaPor" TEXT,
    "envio" TEXT,
    "envioErro" TEXT,
    "envioTentativas" INTEGER NOT NULL DEFAULT 0,
    "enviadaQuadranteEm" DATETIME,
    CONSTRAINT "Ficha_missaoId_fkey" FOREIGN KEY ("missaoId") REFERENCES "Missao" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FichaSelfie" (
    "fichaId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dados" BLOB NOT NULL,
    "atualizadaEm" DATETIME NOT NULL,
    CONSTRAINT "FichaSelfie_fichaId_fkey" FOREIGN KEY ("fichaId") REFERENCES "Ficha" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Desistencia" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "missaoId" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "nucleo" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cpf" TEXT,
    "celular" TEXT,
    "motivo" TEXT NOT NULL,
    "desistiuEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "desistiuPor" TEXT NOT NULL,
    CONSTRAINT "Desistencia_missaoId_fkey" FOREIGN KEY ("missaoId") REFERENCES "Missao" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Missao_slug_key" ON "Missao"("slug");

-- CreateIndex
CREATE INDEX "Ficha_missaoId_nucleo_idx" ON "Ficha"("missaoId", "nucleo");

-- CreateIndex
CREATE INDEX "Ficha_envio_idx" ON "Ficha"("envio");

-- CreateIndex
CREATE UNIQUE INDEX "Ficha_missaoId_numero_key" ON "Ficha"("missaoId", "numero");

-- CreateIndex
CREATE INDEX "Desistencia_missaoId_nucleo_idx" ON "Desistencia"("missaoId", "nucleo");
