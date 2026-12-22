-- Comprovantes de pagamento recebidos pelo WhatsApp e o "pagamento conferido" da ficha
-- AlterTable
ALTER TABLE "Ficha" ADD COLUMN "pagamentoConferidoEm" DATETIME;
ALTER TABLE "Ficha" ADD COLUMN "pagamentoConferidoPor" TEXT;

-- CreateTable
CREATE TABLE "Comprovante" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fichaId" INTEGER,
    "celular" TEXT NOT NULL,
    "nomeContato" TEXT,
    "mensagemId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "nomeArquivo" TEXT,
    "texto" TEXT,
    "dados" BLOB NOT NULL,
    "ligadoPor" TEXT,
    "recebidoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Comprovante_fichaId_fkey" FOREIGN KEY ("fichaId") REFERENCES "Ficha" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ComprovanteContexto" (
    "celular" TEXT NOT NULL PRIMARY KEY,
    "fichaId" INTEGER NOT NULL,
    "informado" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "Comprovante_mensagemId_key" ON "Comprovante"("mensagemId");

-- CreateIndex
CREATE INDEX "Comprovante_fichaId_idx" ON "Comprovante"("fichaId");

-- CreateIndex
CREATE INDEX "Comprovante_celular_recebidoEm_idx" ON "Comprovante"("celular", "recebidoEm");

