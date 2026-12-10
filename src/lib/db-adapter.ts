// Picks the Prisma driver adapter from the connection URL. Shared by the app and prisma/seed.ts,
// so it must not import "server-only".
//   mysql://…  → MySQL / MariaDB (normal mode; add ?ssl=true or ?sslaccept=strict for hosted MySQL)
//   file:…     → SQLite via libSQL (demo mode on Vercel, see scripts/demo-db.mjs)
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaLibSql } from "@prisma/adapter-libsql";

export function makeAdapter(databaseUrl: string) {
  if (databaseUrl.startsWith("file:")) return new PrismaLibSql({ url: databaseUrl });

  const url = new URL(databaseUrl);
  const ssl = (url.searchParams.get("ssl") ?? url.searchParams.get("sslaccept") ?? "").toLowerCase();
  return new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
    connectionLimit: Number(process.env.DB_POOL_SIZE || 5),
    ...(["true", "1", "strict", "required"].includes(ssl) ? { ssl: { rejectUnauthorized: true } } : {}),
  });
}
