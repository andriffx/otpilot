const failures = {
  error: "Mailbox authorization failed. Start a new connection from Email Accounts.",
  session: "Your administrator session ended during authorization. Sign in again and reconnect the mailbox.",
  expired: "This connection request expired or was already used. Open Email Accounts and click Connect again.",
  denied: "The provider denied mailbox access. Choose the intended account and grant the requested permission.",
  token: "The provider did not complete the token exchange. Check the OAuth Client ID and Client Secret, then reconnect.",
  "missing-refresh-token": "The provider did not grant offline access. Reconnect and confirm the requested permission.",
  profile: "The provider granted access, but OTPilot could not read the mailbox profile. For Gmail, check that the Gmail API is enabled in the OAuth project.",
  "gmail-api-disabled": "The Gmail API is disabled in the Google Cloud project associated with this OAuth client. Enable Gmail API in that project, wait a few minutes, then reconnect.",
  "gmail-scope": "Google did not grant permission to read Gmail. Reconnect and allow the Gmail read permission on the consent screen.",
  "gmail-domain-policy": "This Google Workspace organization blocks Gmail access for this OAuth app. Ask the Workspace administrator to review the app under API Controls.",
  "wrong-mailbox": "The authorized mailbox does not match the email address saved in OTPilot. Reconnect and choose the matching account.",
  storage: "Mailbox authorization succeeded, but OTPilot could not save the connection. Check database health and the server encryption key.",
};

export type OAuthFailure = keyof typeof failures;

export function oauthProblem(result?: string) {
  if (!result || result === "ok") return "";
  return Object.hasOwn(failures, result) ? failures[result as OAuthFailure] : failures.error;
}
