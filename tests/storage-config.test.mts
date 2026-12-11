import assert from "node:assert/strict";
import test from "node:test";
import { databaseDialect, redisKey } from "../lib/storage-config.ts";

test("selects the database dialect by the connection URI", () => {
  assert.equal(databaseDialect("mysql://db.internal/otpilot"), "mysql");
  assert.equal(databaseDialect("postgres://db.internal/otpilot"), "postgres");
  assert.equal(databaseDialect("postgresql://db.internal/otpilot"), "postgres");
  assert.throws(() => databaseDialect("redis://db.internal/otpilot"), /DATABASE_URL/);
});

test("isolates shared Redis keys and retains legacy keys when no prefix is configured", () => {
  assert.equal(redisKey("session:123", "otpilot-prod"), "otpilot-prod:session:123");
  assert.equal(redisKey("session:123", ""), "session:123");
  assert.throws(() => redisKey("session:123", "unsafe*"), /OTPILOT_REDIS_PREFIX/);
});
