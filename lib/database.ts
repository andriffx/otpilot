import { sql, type SQL } from "drizzle-orm";
import { drizzle as mysqlDrizzle, type MySql2Database } from "drizzle-orm/mysql2";
import { drizzle as postgresDrizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { createPool } from "mysql2/promise";
import postgres from "postgres";
import { databaseDialect } from "./storage-config.ts";

export type Query = <T = never>(statement: SQL) => Promise<T[]>;
type Driver = {
  dialect: ReturnType<typeof databaseDialect>;
  query: Query;
  transaction: <T>(operation: (query: Query) => Promise<T>) => Promise<T>;
  lease: (purpose: "worker" | "migration", wait?: number) => Promise<(() => Promise<void>) | null>;
  close: () => Promise<void>;
};

function mysqlQuery(client: Pick<MySql2Database, "execute">): Query {
  return async <T>(statement: SQL) => (await client.execute(statement))[0] as unknown as T[];
}

function postgresQuery(client: Pick<PostgresJsDatabase, "execute">): Query {
  return async <T>(statement: SQL) => await client.execute(statement) as unknown as T[];
}

export function createDatabase(url: string): Driver {
  const dialect = databaseDialect(url);
  if (dialect === "mysql") {
    const pool = createPool({ uri: url, connectionLimit: 5, maxIdle: 2, idleTimeout: 25_000, connectTimeout: 8000 });
    const driver = mysqlDrizzle({ client: pool });
    return {
      dialect,
      query: mysqlQuery(driver),
      transaction: (operation) => driver.transaction((tx) => operation(mysqlQuery(tx))),
      async lease(purpose, wait = 0) {
        const reserved = await pool.getConnection();
        try {
          const query = mysqlQuery(mysqlDrizzle({ client: reserved }));
          const [lock] = await query<{ acquired: number | null; name: string }>(sql`
            select name, get_lock(name, ${wait}) as acquired
            from (select concat('otpilot:', ${purpose}, ':', left(sha2(database(), 256), 40)) as name) lock_name
          `);
          if (lock?.acquired === 1) return async () => {
            try { await query(sql`select release_lock(${lock.name})`); }
            finally { reserved.release(); }
          };
        } catch (error) {
          reserved.release();
          throw error;
        }
        reserved.release();
        return null;
      },
      close: () => pool.end(),
    };
  }

  const client = postgres(url, { max: 5, connect_timeout: 8, idle_timeout: 25 });
  const driver = postgresDrizzle(client);
  return {
    dialect,
    query: postgresQuery(driver),
    transaction: (operation) => driver.transaction((tx) => operation(postgresQuery(tx))),
    async lease(purpose) {
      const key = purpose === "worker" ? 30302018 : 30302017;
      const reserved = await client.reserve();
      try {
        const [result] = await reserved<{ locked: boolean }[]>`select pg_try_advisory_lock(${key}) as locked`;
        if (result.locked) return async () => {
          try { await reserved`select pg_advisory_unlock(${key})`; }
          finally { reserved.release(); }
        };
      } catch (error) {
        reserved.release();
        throw error;
      }
      reserved.release();
      return null;
    },
    close: () => client.end({ timeout: 2 }),
  };
}

let database: Driver | undefined;

export function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
  return database ??= createDatabase(process.env.DATABASE_URL);
}

export function closeDatabase() {
  return database?.close();
}

export function isDuplicateKey(error: unknown) {
  const cause = error instanceof Error ? error.cause ?? error : error;
  return typeof cause === "object" && cause !== null && "code" in cause &&
    (cause.code === "23505" || cause.code === "ER_DUP_ENTRY");
}
