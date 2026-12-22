-- comprovante e pagamento conferido mandados ao Quadrante, e a ficha paga lá (secretaria)
ALTER TABLE "Ficha" ADD COLUMN "pagamentoEnviado" TEXT;
ALTER TABLE "Ficha" ADD COLUMN "pagamentoErro" TEXT;
ALTER TABLE "Ficha" ADD COLUMN "pagoNoQuadrante" BOOLEAN NOT NULL DEFAULT false;
