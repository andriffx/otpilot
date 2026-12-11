export function databaseDialect(connection: string) {
  const protocol = new URL(connection).protocol;
  if (protocol === "mysql:") return "mysql";
  if (protocol === "postgres:" || protocol === "postgresql:") return "postgres";
  throw new Error("DATABASE_URL must use mysql://, postgres://, or postgresql://.");
}

export function redisKey(key: string, prefix = process.env.OTPILOT_REDIS_PREFIX ?? "") {
  if (!/^[A-Za-z0-9._-]*$/.test(prefix)) throw new Error("Invalid OTPILOT_REDIS_PREFIX.");
  return prefix ? `${prefix}:${key}` : key;
}
