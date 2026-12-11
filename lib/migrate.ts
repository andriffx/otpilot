import { readdir, readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import { createDatabase } from "./database.ts";
import { databaseDialect } from "./storage-config.ts";

async function files(path: string) {
  const directory = new URL(path, import.meta.url);
  const names = (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort();
  return Promise.all(names.map(async (name) => ({ name, source: await readFile(new URL(name, directory), "utf8") })));
}

async function migrateMysql(url: string) {
  const database = createDatabase(url);
  try {
    const release = await database.lease("migration", 30);
    if (!release) throw new Error("Could not acquire the migration lock.");
    try {
      await database.query(sql`create table if not exists schema_migrations (name varchar(255) primary key)`);
      const applied = new Set((await database.query<{ name: string }>(sql`select name from schema_migrations`)).map((row) => row.name));
      for (const { name, source } of await files("../db/mysql/")) {
        if (applied.has(name)) continue;
        // MySQL DDL commits implicitly, so the migration statements are safe to retry.
        for (const statement of source.split(";").map((part) => part.trim()).filter(Boolean)) {
          await database.query(sql.raw(statement));
        }
        await database.query(sql`insert into schema_migrations (name) values (${name})`);
      }
    } finally {
      await release();
    }
  } finally {
    await database.close();
  }
}

async function migratePostgres(url: string) {
  const client = postgres(url, { max: 1, connect_timeout: 8 });
  try {
    await client.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(30302017)`;
      await tx`create table if not exists schema_migrations (name text primary key)`;
      const applied = new Set((await tx<{ name: string }[]>`select name from schema_migrations`).map((row) => row.name));
      for (const { name, source } of await files("../db/migrations/")) {
        if (applied.has(name)) continue;
        await tx.unsafe(source);
        await tx`insert into schema_migrations (name) values (${name})`;
      }
    });
  } finally {
    await client.end();
  }
}

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required.");
try {
  if (databaseDialect(url) === "mysql") await migrateMysql(url);
  else await migratePostgres(url);
} catch (error) {
  const cause = error instanceof Error ? error.cause ?? error : error;
  const code = typeof cause === "object" && cause && "code" in cause ? String(cause.code) : "unknown";
  console.error(`Database migration failed (${code}). Check database connectivity and permissions.`);
  process.exitCode = 1;
}
