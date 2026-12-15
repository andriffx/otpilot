import assert from "node:assert/strict";
import test from "node:test";
import { detectOtp, latestOtp } from "../lib/otp.ts";

const rule = { id: "r", name: "Example login", service: "Example", sender: "", domain: "example.com", keywords: "verification", format: "numeric" as const, length: 6, retention: 300, enabled: true };
const email = { id: "1", from: "login@example.com", sender: "Example", subject: "Your verification code", body: "Your verification code is 012345. Ref: 281985", receivedAt: 10000 };

test("requires a configured sender and verification context", () => {
  assert.equal(detectOtp(email, [rule])?.code, "012345");
  assert.equal(detectOtp({ ...email, from: "login@fake-example.com" }, [rule]), null);
  assert.equal(detectOtp({ ...email, subject: "Invoice" }, [rule]), null);
  assert.equal(detectOtp({ ...email, body: "Your verification code is 173625 or 281985" }, [rule])?.code, null);
});

test("uses receive time and never falls back after a newer ambiguous or expired message", () => {
  const old = { id: "a", receivedAt: 100, expiresAt: 1000 };
  const newer = { id: "b", receivedAt: 200, expiresAt: 300 };
  assert.equal(latestOtp([newer, old], 0, 250)?.id, "b");
  assert.equal(latestOtp([old, newer], 0, 310), null);
  assert.equal(latestOtp([old], 100, 250), null);
});

test("prefers sender-specific rules and withholds codes for equally specific matches", () => {
  const exact = { ...rule, id: "exact", sender: email.from };
  assert.equal(detectOtp(email, [rule, exact])?.rule.id, exact.id);
  assert.equal(detectOtp(email, [exact, { ...exact, id: "other" }])?.code, null);
});

test("reads a standalone code above its verification instructions", () => {
  const body = [
    "Example",
    "Do not share this code with anyone",
    "",
    "012345",
    "",
    "Use the 6-digit code above to verify your identity. For security reasons, it will expire in 15 minutes.",
    "If you did not request this passcode, please reset your password.",
  ].join("\r\n");
  assert.equal(detectOtp({ ...email, body }, [rule])?.code, "012345");
  assert.equal(detectOtp({ ...email, body }, [rule])?.providerTtlSeconds, 900);
  assert.equal(detectOtp({ ...email, body, from: "login@fake-example.com" }, [rule]), null);
  assert.equal(detectOtp({ ...email, body: "Use the 6-digit code above to verify your identity.\n012345" }, [rule])?.code, null);
});

test("uses an explicit and consistent expiration from the email", () => {
  const body = `${email.body}. This code expires in 30 seconds.`;
  assert.equal(detectOtp({ ...email, body }, [rule])?.providerTtlSeconds, 30);
  assert.equal(detectOtp({ ...email, body: `${body} It will expire in 15 minutes.` }, [rule])?.providerTtlSeconds, undefined);
  assert.equal(detectOtp(email, [rule])?.providerTtlSeconds, undefined);
});
