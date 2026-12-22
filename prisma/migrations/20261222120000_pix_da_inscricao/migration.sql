-- Pix do pagamento da inscrição (Associação dos Campistas, Cresol): valor inicial, trocado depois em Sistema › Geral
INSERT OR IGNORE INTO "Configuracao" ("chave", "valor", "atualizadaEm")
VALUES ('pix_codigo', '00020101021126360014br.gov.bcb.pix0114+55489967764625204000053039865802BR5925ASSOCIACAO DOS CAMPISTAS 6009SAO PAULO62290525GnLfcdN0tUEvTRmGiPawKD7Te6304D8C0', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
