import { randomBytes } from "node:crypto";
import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { parseEnv } from "node:util";
import { hashSync } from "bcryptjs";

export function setupEnvironment(source, adminHash) {
  const current = parseEnv(source);
  const existingDatabase = current.DATABASE_URL?.includes("REPLACE_WITH_POSTGRES_PASSWORD") ? "" : current.DATABASE_URL;
  const database = existingDatabase ? new URL(existingDatabase) : null;
  const existingPassword = database?.hostname === "postgres" ? decodeURIComponent(database.password) : "";
  const databasePassword = current.POSTGRES_PASSWORD || existingPassword || randomBytes(24).toString("hex");
  const encodedPassword = encodeURIComponent(databasePassword).replaceAll("'", "%27");
  const port = Number(current.OTPILOT_PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("OTPILOT_PORT harus berupa port yang valid.");

  const defaults = {
    OTPILOT_MODE: "live",
    OTPILOT_URL: `http://localhost:${port}`,
    OTPILOT_PORT: String(port),
    OTPILOT_ADMIN_USER: "admin",
    OTPILOT_KEY: randomBytes(32).toString("base64"),
    POSTGRES_PASSWORD: databasePassword,
    REDIS_URL: "redis://redis:6379",
  };
  const updates = Object.entries(defaults).filter(([key]) => !current[key]);
  updates.push(["OTPILOT_ADMIN_HASH", adminHash]);
  if (!existingDatabase) updates.push(["DATABASE_URL", `postgres://otpilot:${encodedPassword}@postgres:5432/otpilot`]);

  let content = source.trimEnd();
  for (const [key, value] of updates) {
    const line = `${key}='${value}'`;
    const existing = new RegExp(`^[\\t ]*(?:export[\\t ]+)?${key}[\\t ]*=.*$`, "gm");
    content = existing.test(content) ? content.replaceAll(existing, () => line) : `${content}\n${line}`;
  }
  return content + "\n";
}

async function readPassword() {
  if (!process.stdin.isTTY) throw new Error("Jalankan npm run setup dari terminal interaktif.");
  const output = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const reader = createInterface({ input: process.stdin, output, terminal: true });
  const controller = new AbortController();
  reader.once("SIGINT", () => reader.close());
  reader.once("close", () => controller.abort());
  async function ask(label) {
    process.stderr.write(label);
    try { return await reader.question("", { signal: controller.signal }); } finally { process.stderr.write("\n"); }
  }
  try {
    const password = await ask("Kata sandi admin OTPilot: ");
    if (password.length < 8 || Buffer.byteLength(password) > 72) {
      throw new Error("Gunakan minimal 8 karakter dan maksimal 72 byte.");
    }
    if (password !== await ask("Ulangi kata sandi: ")) throw new Error("Kedua kata sandi berbeda.");
    return password;
  } finally {
    reader.close();
  }
}

async function main() {
  const hash = hashSync(await readPassword(), 12);
  const source = await readFile(".env", "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return readFile(new URL("../.env.example", import.meta.url), "utf8");
  });
  const config = setupEnvironment(source, hash);
  const temporary = `.env.setup-${randomBytes(8).toString("hex")}`;
  await writeFile(temporary, config, { mode: 0o600, flag: "wx" });
  try {
    await rename(temporary, ".env");
  } finally {
    await unlink(temporary).catch((error) => { if (error.code !== "ENOENT") throw error; });
  }
  console.log("Konfigurasi .env sudah tersimpan. Jalankan docker compose up -d --build.");
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error.name === "AbortError" ? "Setup dibatalkan." : error.message);
    process.exitCode = error.name === "AbortError" ? 130 : 1;
  });
}
