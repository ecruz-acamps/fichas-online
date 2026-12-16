-- envio das fichas aprovadas e sincronização dos números com o Quadrante (src/lib/envio.ts)
ALTER TABLE "Missao" ADD COLUMN "sincronizacaoErro" TEXT;
ALTER TABLE "Missao" ADD COLUMN "sincronizadaEm" DATETIME;
ALTER TABLE "Ficha" ADD COLUMN "usadaNoPapel" BOOLEAN NOT NULL DEFAULT false;
