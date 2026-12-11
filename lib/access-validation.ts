import { z } from "zod";

const newPassword = z.string().min(8, "Use at least 8 characters.")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Use at most 72 bytes.");
const currentPassword = z.string().min(1).max(100);
const username = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,40}$/, "Use 3–40 letters, digits, dots, underscores or hyphens.");

export const passwordChange = z.object({ currentPassword, newPassword }).refine(
  (value) => value.currentPassword !== value.newPassword,
  "Choose a different password.",
);

export const viewerMutation = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), username, password: newPassword, adminPassword: currentPassword,
    accountIds: z.array(z.uuid()).min(1, "Choose at least one email account.").max(100) }),
  z.object({ op: z.literal("remove"), username, adminPassword: currentPassword }),
]);
