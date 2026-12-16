-- o núcleo marca o nº entregue como ficha de papel
ALTER TABLE "Ficha" ADD COLUMN "papelEm" DATETIME;
ALTER TABLE "Ficha" ADD COLUMN "papelPor" TEXT;
