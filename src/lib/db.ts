import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; walPedido?: boolean };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

// Modo WAL, como no Quadrante: a réplica contínua da alta disponibilidade (Litestream) exige.
if (!globalForPrisma.walPedido) {
  globalForPrisma.walPedido = true;
  db.$queryRawUnsafe("PRAGMA journal_mode=WAL").catch(() => {
    // sem banco ainda (build, instalação nova)
  });
}
