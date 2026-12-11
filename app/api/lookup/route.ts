import { connection } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { audit, cache, isDemo, mailbox, newestMessage, settings } from "../../../lib/store";
import { redisKey } from "../../../lib/storage-config";
import { authorized, json, rateLimit, sessionCookie } from "../../../lib/security";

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
    if (!account.enabled || ["Proton Mail"].includes(account.provider) || account.status === "Disconnected") return json(null);
    const now = Date.now();
    const row = await newestMessage(id.data, service, after, now);
    if (!row) return json(null);
    const expiresAt = Math.min(row.value.expiresAt, row.received_at + (await settings()).retention * 1000);
    if (expiresAt <= Date.now()) return json(null);
    const code = row.value.ambiguous ? null : await (await cache()).get(redisKey(`otp:${row.id}`));
    if (code && await (await cache()).set(redisKey(`audit:lookup:${row.id}`), "1", { NX: true, EX: 15 })) {
      await audit("Authorized OTP access", account.email);
    }
    return expiresAt > Date.now() ? json({ ...row.value, expiresAt, code }) : json(null);
  } catch { return json({ error: "Verification codes are temporarily unavailable." }, 503); }
}
