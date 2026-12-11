import assert from "node:assert/strict";
import test from "node:test";
import { oauthProblem } from "../lib/oauth-result.ts";
import { authorizationUrl } from "../lib/providers.ts";

test("OAuth failure messages are specific and never echo arbitrary callback parameters", () => {
  assert.match(oauthProblem("wrong-mailbox"), /email address/i);
  assert.match(oauthProblem("profile"), /Gmail API/i);
  assert.match(oauthProblem("session"), /sign in/i);
  assert.equal(oauthProblem("ok"), "");
  assert.equal(oauthProblem("untrusted-input"), oauthProblem("error"));
});

test("Gmail authorization hints at the selected mailbox while preserving PKCE", () => {
  const previous = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET };
  process.env.GOOGLE_CLIENT_ID = "synthetic-client";
  process.env.GOOGLE_CLIENT_SECRET = "synthetic-secret";
  try {
    const url = new URL(authorizationUrl("Gmail", "http://localhost:3000/api/oauth", "state", "verifier", "mail@example.test"));
    assert.equal(url.searchParams.get("login_hint"), "mail@example.test");
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    assert.equal(url.searchParams.has("client_secret"), false);
  } finally {
    if (previous.id === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = previous.id;
    if (previous.secret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
    else process.env.GOOGLE_CLIENT_SECRET = previous.secret;
  }
});

test("Gmail profile reports an API that is disabled in the OAuth project", async () => {
  const { verifyIdentity } = await import("../lib/providers.ts");
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({
      error: { details: [{ reason: "SERVICE_DISABLED", metadata: { secret: "excluded" } }] },
    }, { status: 403 });
    await assert.rejects(
      verifyIdentity({ provider: "Gmail", email: "mail@example.test" } as Parameters<typeof verifyIdentity>[0], "example-token"),
      { status: 403, reason: "gmail-api-disabled" },
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});
