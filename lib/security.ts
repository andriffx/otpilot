import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { compare } from "bcryptjs";
import { storedAdminPassword, viewerCredential } from "./access-store.ts";
import { cache } from "./store.ts";
import { redisKey } from "./storage-config.ts";

export const sessionCookie = "otpilot_session";
export const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
export const token = () => randomBytes(32).toString("base64url");
export const hash = (value: string) => createHash("sha256").update(value).digest("hex");

function key() {
  const value = Buffer.from(process.env.OTPILOT_KEY ?? "", "base64");
  if (value.length !== 32) throw new Error("OTPILOT_KEY must decode to 32 bytes");
  return value;
}

export function seal(value: object, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(context));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

export function unseal<T>(sealed: string, context: string): T {
  const value = Buffer.from(sealed, "base64");
  const decoder = createDecipheriv("aes-256-gcm", key(), value.subarray(0, 12));
  decoder.setAAD(Buffer.from(context));
  decoder.setAuthTag(value.subarray(12, 28));
  return JSON.parse(Buffer.concat([decoder.update(value.subarray(28)), decoder.final()]).toString()) as T;
}

export async function rateLimit(key: string, limit: number, period: number) {
  const result = await (await cache()).eval(
    "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return n",
    { keys: [redisKey(`limit:${key}`)], arguments: [String(period)] },
  );
  return Number(result) <= limit;
}

export const adminUsername = () => process.env.OTPILOT_ADMIN_USER ?? "admin";

export async function adminPasswordHash() {
  return await storedAdminPassword() ?? process.env.OTPILOT_ADMIN_HASH;
}

export async function passwordMatches(password: string, suppliedHash?: string) {
  const digest = suppliedHash ?? await adminPasswordHash();
  return Boolean(digest && Buffer.byteLength(password) <= 72 && await compare(password, digest));
}

export async function checkTotp(code: string) {
  const secret = process.env.OTPILOT_TOTP_SECRET;
  if (!secret) return true;
  if (!/^\d{6}$/.test(code)) return false;
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.toUpperCase().replace(/[\s=]/g, "")) {
    const index = alphabet.indexOf(char);
    if (index < 0) return false;
    bits += index.toString(2).padStart(5, "0");
  }
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  if (key.length < 16) return false;
  const current = Math.floor(Date.now() / 30_000);
  for (const index of [0, -1, 1]) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(current + index));
    const digest = createHmac("sha1", key).update(counter).digest();
    const offset = digest[digest.length - 1] & 15;
    const number = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
    if (timingSafeEqual(Buffer.from(code), Buffer.from(String(number).padStart(6, "0")))) {
      return (await (await cache()).set(redisKey(`totp:used:${current + index}`), "1", { EX: 95, NX: true })) === "OK";
    }
  }
  return false;
}

export function origin() {
  const value = new URL(process.env.OTPILOT_URL ?? "http://localhost:3000");
  if (value.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(value.hostname)) {
    throw new Error("OTPILOT_URL must use HTTPS outside localhost");
  }
  return value.origin;
}

export function sameOrigin(request: Request) {
  return request.headers.get("origin") === origin();
}

export const cookieOptions = () => ({ httpOnly: true, secure: origin().startsWith("https:"), sameSite: "lax" as const, path: "/" });

export function sessionKey(value: string) { return redisKey(`session:${hash(value)}`); }

export type SessionUser =
  | { role: "admin"; username: string }
  | { role: "viewer"; username: string; accountIds: string[] };

export function sessionValue(role: SessionUser["role"], username: string, digest: string) {
  return JSON.stringify({ role, username, version: hash(digest) });
}

export function matchesSessionPassword(version?: string, digest?: string) {
  return Boolean(digest && version === hash(digest));
}

export async function sessionUser(value?: string): Promise<SessionUser | null> {
  if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
  try {
    const saved = await (await cache()).get(sessionKey(value));
    if (!saved) return null;
    if (saved === "admin") {
      const rotated = await storedAdminPassword();
      return process.env.OTPILOT_ADMIN_HASH && !rotated ? { role: "admin", username: adminUsername() } : null;
    }
    const { role, username, version } = JSON.parse(saved) as { role: string; username: string; version: string };
    if (role === "admin" && username === adminUsername() && matchesSessionPassword(version, await adminPasswordHash())) {
      return { role, username };
    }
    if (role === "viewer" && /^[a-z0-9._-]{3,40}$/.test(username)) {
      const viewer = await viewerCredential(username);
      if (viewer && matchesSessionPassword(version, viewer.passwordHash)) return { role, username, accountIds: viewer.accountIds };
    }
    return null;
  } catch { return null; }
}

export async function authorized(value?: string) {
  return (await sessionUser(value))?.role === "admin";
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: noStore });
}
