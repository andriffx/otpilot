import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { passwordChange, viewerMutation } from "../lib/access-validation.ts";
import { hash, matchesSessionPassword } from "../lib/security.ts";

test("password change enforces the bcrypt byte limit and requires a new password", () => {
  assert.equal(passwordChange.safeParse({ currentPassword: "Oldpass1", newPassword: "Newpass1" }).success, true);
  assert.equal(passwordChange.safeParse({ currentPassword: "Oldpass1", newPassword: "short" }).success, false);
  assert.equal(passwordChange.safeParse({ currentPassword: "Oldpass1", newPassword: "🔑".repeat(19) }).success, false);
  assert.equal(passwordChange.safeParse({ currentPassword: "Oldpass1", newPassword: "Oldpass1" }).success, false);
});

test("new viewer permissions must identify real mailbox records", () => {
  const input = { op: "add", username: " Viewer.Name ", password: "Viewpass1", adminPassword: "Adminpass1", accountIds: [] };
  assert.equal(viewerMutation.safeParse(input).success, false);
  const valid = viewerMutation.parse({ ...input, accountIds: ["6979afc6-aa15-4d5c-9d55-dd7e5abb6c61"] });
  assert.equal(valid.username, "viewer.name");
});

test("viewer grants accept selections larger than 100 accounts", () => {
  const accountIds = Array.from({ length: 101 }, () => randomUUID());
  const input = { op: "add", username: "viewer", password: "Viewpass1", adminPassword: "Adminpass1", accountIds };
  assert.deepEqual(viewerMutation.parse(input), input);
});

test("sessions must match the current credential version after rotation", () => {
  assert.equal(matchesSessionPassword(hash("old-hash"), "old-hash"), true);
  assert.equal(matchesSessionPassword(hash("old-hash"), "new-hash"), false);
  assert.equal(matchesSessionPassword(undefined, "new-hash"), false);
});
