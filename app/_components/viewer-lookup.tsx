"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Brand } from "./dashboard";
import { request } from "./request";
import { Button, Input } from "./ui";

type Result = { code: string; expiresAt: number };

export default function ViewerLookup() {
  const form = useForm<{ email: string }>();
  const [result, setResult] = useState<Result | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!result) return;
    const expiry = window.setTimeout(() => {
      setResult(null);
      setNotice("This code has expired.");
    }, Math.max(0, result.expiresAt - Date.now()));
    return () => window.clearTimeout(expiry);
  }, [result]);

  async function lookup(data: { email: string }) {
    setResult(null);
    setNotice("");
    setError("");
    try {
      const found = await request<Result | null>("/api/lookup", data);
      if (found) setResult(found);
      else setNotice("No active verification code found.");
    } catch (error) { setError((error as Error).message); }
  }

  return <main className="login-page"><section className="panel login-panel">
    <div className="flex items-center justify-between gap-2">
      <Brand />
      <Button variant="ghost" disabled={signingOut || form.formState.isSubmitting} onClick={async () => {
        setSigningOut(true);
        setResult(null);
        setNotice("");
        setError("");
        try { await request("/api/session", { logout: true }); window.location.replace("/"); }
        catch (error) { setError((error as Error).message); setSigningOut(false); }
      }}>Sign out</Button>
    </div>
    <h1>OTP Lookup</h1>
    <p>Enter an email address to see its latest verification code.</p>
    <form className="fields" onSubmit={form.handleSubmit(lookup)}>
      <label>Email address<Input type="email" autoComplete="off" maxLength={254} required
        readOnly={form.formState.isSubmitting || signingOut} {...form.register("email", {
          onChange: () => { setResult(null); setNotice(""); setError(""); },
        })} /></label>
      <Button variant="primary" type="submit" disabled={form.formState.isSubmitting || signingOut}>
        {form.formState.isSubmitting ? "Looking up…" : "Look up code"}
      </Button>
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div aria-live="polite">
      {notice && <p>{notice}</p>}
      {result && !signingOut && <div className="otp-card">
        <span className="muted">Verification code</span>
        <div className="code-line"><strong>{result.code}</strong></div>
      </div>}
    </div>
  </section></main>;
}
