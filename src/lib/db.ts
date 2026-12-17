import { PrismaClient } from "@prisma/client";
import { TRANSACOES, urlDoBanco } from "./urlBanco";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; walPedido?: boolean };

// uma conexão só (fila de gravação) e esperas maiores: ver urlBanco.ts
export const db =
  globalForPrisma.prisma ?? new PrismaClient({ datasourceUrl: urlDoBanco(process.env.DATABASE_URL), transactionOptions: TRANSACOES });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

// Modo WAL, como no Quadrante: a réplica contínua da alta disponibilidade (Litestream) exige.
if (!globalForPrisma.walPedido) {
  globalForPrisma.walPedido = true;
  db.$queryRawUnsafe("PRAGMA journal_mode=WAL").catch(() => {
    // sem banco ainda (build, instalação nova)
  });
}
