import { connection } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { audit, cache, isDemo, mailbox, mailboxByEmail, newestMessage, queueMailboxRefresh, settings } from "../../../lib/store";
import { redisKey } from "../../../lib/storage-config";
import { authorized, hash, json, rateLimit, sameOrigin, sessionCookie, sessionUser } from "../../../lib/security";
import type { Account } from "../../../lib/model";

async function latestCode(account: Account, service: string, after: number, viewer?: string) {
  if (!account.enabled || account.provider === "Proton Mail" || account.status === "Disconnected") return null;
  const row = await newestMessage(account.id, service, after, Date.now());
  if (!row) return null;
  const expiresAt = Math.min(row.value.expiresAt, row.received_at + (await settings()).retention * 1000);
  if (expiresAt <= Date.now()) return null;
  const redis = await cache();
  const code = row.value.ambiguous ? null : await redis.get(redisKey(`otp:${row.id}`));
  const auditKey = viewer ? `audit:lookup:${row.id}:${hash(viewer)}` : `audit:lookup:${row.id}`;
  if (code && await redis.set(redisKey(auditKey), "1", { NX: true, EX: 15 })) {
    await audit("Authorized OTP access", viewer ? `${viewer} · ${account.email}` : account.email);
  }
  return expiresAt > Date.now() ? { ...row.value, expiresAt, code } : null;
}

export async function GET(request: Request) {
  await connection();
  try {
    if (isDemo() || !await authorized((await cookies()).get(sessionCookie)?.value)) return json({ error: "Sign in to continue." }, 401);
    if (!await rateLimit("lookup", 180, 60)) return json({ error: "Too many requests." }, 429);
    const args = new URL(request.url).searchParams;
    const id = z.uuid().safeParse(args.get("id"));
    const service = args.get("service") ?? "";
    const after = Number(args.get("after") ?? 0);
    if (!id.success || !Number.isSafeInteger(after) || after < 0 || service.length > 80) return json({ error: "Invalid lookup." }, 400);
    const account = await mailbox(id.data);
    if (!account) return json({ error: "Account not found." }, 404);
    return json(await latestCode(account, service, after));
  } catch { return json({ error: "Verification codes are temporarily unavailable." }, 503); }
}

export async function POST(request: Request) {
  try {
    if (isDemo()) return json({ error: "Live workspace is disabled." }, 404);
    if (!sameOrigin(request)) return json({ error: "Request origin is not allowed." }, 403);
    const user = await sessionUser((await cookies()).get(sessionCookie)?.value);
    if (user?.role !== "viewer") return json({ error: "Sign in as a view-only user to continue." }, 401);
    if (!await rateLimit(`lookup:viewer:${hash(user.username)}`, 30, 60)) return json({ error: "Too many requests." }, 429);
    const input = z.object({
      email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
      start: z.enum(["refresh", "wait"]).optional(),
      after: z.int().nonnegative().default(0),
    }).safeParse(await request.json().catch(() => null));
    if (!input.success) return json({ error: "Invalid email or lookup options." }, 400);
    const { email, start, after } = input.data;
    const startedAt = Date.now();
    const account = await mailboxByEmail(email);
    if (!account || !user.accountIds.includes(account.id)) return json({ error: "This email is unavailable to your account." }, 404);
    if ((start || after > 0) && account.enabled && account.status === "Connected" &&
      await (await cache()).set(redisKey(`viewer:refresh:${account.id}`), "1", { NX: true, EX: 15 })) {
      await queueMailboxRefresh(account.id);
    }
    if (start === "wait") return json({ after: startedAt, timeout: (await settings()).timeout });
    const result = await latestCode(account, "", after, user.username);
    return json(result?.code ? { code: result.code, expiresAt: result.expiresAt } : null);
  } catch { return json({ error: "Verification codes are temporarily unavailable." }, 503); }
}
