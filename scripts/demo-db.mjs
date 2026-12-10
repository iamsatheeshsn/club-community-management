// Builds the self-contained demo database: prisma/demo/demo.db (SQLite) seeded with the demo data.
// Used by scripts/vercel-build.mjs when no DATABASE_URL is configured.
//   1. derive a SQLite schema from prisma/schema.prisma (provider swap, drop MySQL-only @db.* types)
//   2. generate the Prisma client for SQLite
//   3. create the tables and run prisma/seed.ts against the file
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const dir = path.join(root, "prisma", "demo");
const schemaPath = path.join(dir, "schema.prisma");
const dbPath = path.join(dir, "demo.db");

mkdirSync(dir, { recursive: true });
for (const f of [dbPath, `${dbPath}-journal`, `${dbPath}-wal`, `${dbPath}-shm`]) if (existsSync(f)) rmSync(f);

const schema = readFileSync(path.join(root, "prisma", "schema.prisma"), "utf8")
  .replace(/provider\s*=\s*"mysql"/, 'provider = "sqlite"')
  .replace(/output\s*=\s*"\.\.\/src\/generated\/prisma"/, 'output   = "../../src/generated/prisma"')
  .replace(/\s@db\.\w+(\([^)]*\))?/g, "");
writeFileSync(schemaPath, schema);

const env = { ...process.env, DATABASE_URL: `file:${dbPath.replace(/\\/g, "/")}` };
const run = (cmd) => execSync(cmd, { stdio: "inherit", env });

run(`npx prisma generate --schema "${schemaPath}"`);
run(`npx prisma db push --schema "${schemaPath}"`);
run("npx tsx prisma/seed.ts");
console.log(`Demo database ready: ${path.relative(root, dbPath)}`);
