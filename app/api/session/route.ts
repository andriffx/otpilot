import { cookies } from "next/headers";
import { z } from "zod";
import { authorized, checkTotp, cookieOptions, json, passwordMatches, rateLimit, sameOrigin, sessionCookie, sessionKey, token } from "../../../lib/security";
import { audit, cache, isDemo, settings } from "../../../lib/store";

const login = z.object({ username: z.string().max(100), password: z.string().max(100), totp: z.string().max(6).default("") });

export async function POST(request: Request) {
  if (isDemo()) return json({ error: "Live workspace is disabled." }, 404);
  try {
    if (!sameOrigin(request)) return json({ error: "Request origin is not allowed." }, 403);
    const data = await request.json().catch(() => null);
    const jar = await cookies();
    const previous = jar.get(sessionCookie)?.value;
    if (data?.logout === true) {
      if (previous && await authorized(previous)) {
        await (await cache()).del(sessionKey(previous));
        await audit("Signed out", "Administrator");
      }
      jar.delete(sessionCookie);
      return json({ ok: true });
    }
    const credentials = login.safeParse(data);
    if (!credentials.success) return json({ error: "Enter valid sign-in details." }, 400);
    if (!await rateLimit("signin", 8, 60)) return json({ error: "Too many attempts. Try again in one minute." }, 429);
    const { username, password, totp } = credentials.data;
    if (!(await passwordMatches(password)) || username !== (process.env.OTPILOT_ADMIN_USER ?? "admin") || !(await checkTotp(totp))) {
      await audit("Sign-in rejected", "Administrator");
      return json({ error: "Invalid sign-in details." }, 401);
    }
    const session = token();
    const ttl = (await settings()).session * 60;
    const redis = await cache();
    if (previous) await redis.del(sessionKey(previous));
    await redis.set(sessionKey(session), "admin", { EX: ttl });
    jar.set(sessionCookie, session, { ...cookieOptions(), maxAge: ttl });
    await audit("Signed in", "Administrator");
    return json({ ok: true });
  } catch {
    return json({ error: "Sign-in service unavailable." }, 503);
  }
}
