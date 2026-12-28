-- "Prepare sua bagagem" da ficha online: saída, encerramento e telefone de contato de cada missão
ALTER TABLE "Missao" ADD COLUMN "saida" TEXT;
ALTER TABLE "Missao" ADD COLUMN "encerramento" TEXT;
ALTER TABLE "Missao" ADD COLUMN "telefoneUrgente" TEXT;
