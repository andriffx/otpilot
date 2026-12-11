import { connection } from "next/server";
import { cookies } from "next/headers";
import { audit, cache, changed, connectMailbox, isDemo, mailbox } from "../../../lib/store";
import { redisKey } from "../../../lib/storage-config";
import { authorized, hash, json, noStore, origin, seal, sessionCookie } from "../../../lib/security";
import type { OAuthFailure } from "../../../lib/oauth-result";
import { exchange, ProviderError, verifyIdentity } from "../../../lib/providers";

export async function GET(request: Request) {
  await connection();
  if (isDemo()) return json({ error: "Live workspace is disabled." }, 404);
  function redirect(status: OAuthFailure | "ok") {
    return new Response(null, { status: 303, headers: { ...noStore, Location: `${origin()}/?connection=${status}`, "Referrer-Policy": "no-referrer" } });
  }
  function fail(reason: OAuthFailure, status?: number) {
    console.warn("[oauth] connection failed", { reason, ...(status && { status }) });
    return redirect(reason);
  }
  let stage: OAuthFailure = "error";
  try {
    const session = (await cookies()).get(sessionCookie)?.value;
    if (!session || !await authorized(session)) return fail("session");
    const params = new URL(request.url).searchParams;
    const state = params.get("state"), code = params.get("code");
    if (!state || !/^[A-Za-z0-9_-]{43}$/.test(state)) return fail("expired");
    const saved = await (await cache()).getDel(redisKey(`oauth:${hash(state)}`));
    if (!saved) return fail("expired");
    const grant = JSON.parse(saved) as { id: string; session: string; verifier: string };
    if (grant.session !== hash(session)) return fail("session");
    if (params.get("error") === "access_denied") return fail("denied");
    if (!code || params.has("error")) return fail("error");
    const account = await mailbox(grant.id);
    if (!account || !["Gmail", "Outlook"].includes(account.provider)) return fail("error");
    stage = "token";
    const credential = await exchange(account.provider, { code, verifier: grant.verifier, callback: `${origin()}/api/oauth` });
    stage = "profile";
    if (!await verifyIdentity(account, credential.access)) return fail("wrong-mailbox");
    stage = "storage";
    await connectMailbox(account.id, seal(credential, account.id));
    await audit("Account connected", account.email);
    await changed();
    return redirect("ok");
  } catch (error) {
    if (error instanceof ProviderError) return fail(error.reason ?? stage, error.status);
    return fail(stage);
  }
}
