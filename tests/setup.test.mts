import assert from "node:assert/strict";
import test from "node:test";
import { parseEnv } from "node:util";
import { setupEnvironment } from "../scripts/setup.mjs";

test("fills the starter .env with local defaults and generates matching database credentials", () => {
  const original = "POSTGRES_PASSWORD=\nDATABASE_URL=postgres://otpilot:REPLACE_WITH_POSTGRES_PASSWORD@postgres:5432/otpilot\n";
  const updated = parseEnv(setupEnvironment(original, "$2b$12$test"));
  const database = new URL(updated.DATABASE_URL!);
  assert.equal(database.password, updated.POSTGRES_PASSWORD);
  assert.match(updated.POSTGRES_PASSWORD!, /^[a-f\d]{48}$/);
  assert.equal(Buffer.from(updated.OTPILOT_KEY!, "base64").length, 32);
  assert.equal(updated.OTPILOT_ADMIN_HASH, "$2b$12$test");
  assert.equal(updated.OTPILOT_URL, "http://localhost:3000");
  assert.equal(updated.REDIS_URL, "redis://redis:6379");
});

test("updates the admin hash while preserving existing secrets, integrations and comments", () => {
  const original = [
    "# local configuration",
    "OTPILOT_ADMIN_HASH='previous-hash'",
    "OTPILOT_KEY='existing-key'",
    "OTPILOT_PORT=3100",
    "POSTGRES_PASSWORD='existing-password'",
    "DATABASE_URL=postgres://example.test/database",
    "GOOGLE_CLIENT_SECRET='keep # as is'",
  ].join("\n");
  const updated = setupEnvironment(original, "$2b$12$new");
  const values = parseEnv(updated);
  assert.equal(values.OTPILOT_ADMIN_HASH, "$2b$12$new");
  assert.equal(values.OTPILOT_KEY, "existing-key");
  assert.equal(values.OTPILOT_URL, "http://localhost:3100");
  assert.equal(values.POSTGRES_PASSWORD, "existing-password");
  assert.equal(values.DATABASE_URL, "postgres://example.test/database");
  assert.equal(values.GOOGLE_CLIENT_SECRET, "keep # as is");
  assert.match(updated, /^# local configuration/m);
  assert.equal(updated.match(/^OTPILOT_ADMIN_HASH=/gm)?.length, 1);
});
