import "server-only";
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

function makeClient() {
  const url = new URL(process.env.DATABASE_URL ?? "mysql://root:@localhost:3306/club_community");
  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
    connectionLimit: Number(process.env.DB_POOL_SIZE || 5),
    // Hosted MySQL (TiDB Cloud, Aiven, PlanetScale…) requires TLS: add ?ssl=true (or sslaccept=strict) to DATABASE_URL.
    ...(ssl(url) ? { ssl: { rejectUnauthorized: true } } : {}),
  });
  return new PrismaClient({ adapter });
}

function ssl(url: URL) {
  const v = (url.searchParams.get("ssl") ?? url.searchParams.get("sslaccept") ?? "").toLowerCase();
  return v === "true" || v === "1" || v === "strict" || v === "required";
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? makeClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
