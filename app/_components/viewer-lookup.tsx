"use client";

import { Check, Clock3, Copy, KeyRound, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { pollLookup, refreshSeconds } from "../../lib/lookup-window";
import { Brand } from "./dashboard";
import { LookupProgress } from "./lookup-progress";
import { request } from "./request";
import { Button, Input } from "./ui";

type Result = { code: string; expiresAt: number };

export default function ViewerLookup() {
  const [result, setResult] = useState<Result | null>(null);
  const [notice, setNotice] = useState("");
  const [copiedUntil, setCopiedUntil] = useState(0);
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [progress, setProgress] = useState<{ startedAt: number; duration: number; waiting: boolean } | null>(null);
  const [now, setNow] = useState(0);
  const lookup = useRef<AbortController | null>(null);

  useEffect(() => () => lookup.current?.abort(), []);

  useEffect(() => {
    if (!progress) return;
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [progress]);

  useEffect(() => {
    if (!result) return;
    const expiry = window.setTimeout(() => {
      setResult(null);
      setNotice("This code has expired.");
    }, Math.max(0, result.expiresAt - Date.now()));
    return () => window.clearTimeout(expiry);
  }, [result]);

  function cancel() {
    lookup.current?.abort();
    lookup.current = null;
    setProgress(null);
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lookup.current || signingOut) return;
    const email = new FormData(event.currentTarget).get("email");
    const waiting = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "wait";
    const controller = new AbortController();
    lookup.current = controller;
    const send = <T,>(data: object) => request<T>("/api/lookup", { email, ...data },
      AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]));
    const startedAt = Date.now();
    setNow(startedAt);
    setProgress({ startedAt, duration: refreshSeconds, waiting });
    setResult(null);
    setCopiedUntil(0);
    setNotice("");
    setError("");
    try {
      let after = 0;
      let duration = refreshSeconds;
      if (waiting) {
        const session = await send<{ after: number; timeout: number }>({ start: "wait" });
        if (controller.signal.aborted) return;
        after = session.after;
        duration = session.timeout;
        setProgress({ startedAt, duration, waiting });
      }
      let first = true;
      const found = await pollLookup(async () => {
        const data = !waiting && first ? { start: "refresh" } : { after };
        first = false;
        const code = await send<Result | null>(data);
        return code && code.expiresAt > Date.now() ? code : null;
      }, startedAt + duration * 1000, controller.signal);
      if (controller.signal.aborted) return;
      if (found) setResult(found);
      else setNotice(waiting ? "No new verification code found." : "No active verification code found.");
    } catch (error) {
      if (!controller.signal.aborted) setError((error as Error).message);
    } finally {
      if (lookup.current === controller) cancel();
    }
  }

  return <main className="login-page viewer-page"><section className="panel viewer-panel">
    <div className="flex items-center justify-between gap-3 border-b border-border p-5 sm:px-8">
      <Brand />
      <Button variant="ghost" disabled={signingOut} onClick={async () => {
        cancel();
        setSigningOut(true);
        setResult(null);
        setNotice("");
        setError("");
        try { await request("/api/session", { logout: true }); window.location.replace("/"); }
        catch (error) { setError((error as Error).message); setSigningOut(false); }
      }}>Sign out</Button>
    </div>
    <div className="grid gap-5 p-5 sm:p-8">
      <div className="flex items-center gap-3">
        <span className="empty-icon shrink-0"><KeyRound size={22} aria-hidden /></span>
        <div className="min-w-0"><h1>OTP Lookup</h1><p>Check an authorized inbox for a verification code.</p></div>
      </div>
      <form className="fields" onSubmit={search}>
        <label>Email address<Input name="email" type="email" placeholder="name@example.com" autoComplete="email" maxLength={254} required
          readOnly={Boolean(progress) || signingOut}
          onChange={() => { setResult(null); setNotice(""); setError(""); }} /></label>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" type="submit" disabled={Boolean(progress) || signingOut}><RefreshCw size={16} />Check inbox</Button>
          <Button type="submit" value="wait" disabled={Boolean(progress) || signingOut}><Clock3 size={16} />Wait for new OTP</Button>
          {progress && <Button onClick={cancel}>Cancel</Button>}
        </div>
      </form>
      {progress && <LookupProgress duration={progress.duration} waiting={progress.waiting}
        elapsed={Math.min(progress.duration, Math.max(0, Math.floor((now - progress.startedAt) / 1000)))} />}
      {error && <p className="form-error" role="alert">{error}</p>}
      {(notice || result) && <div aria-live="polite">
        {notice && <p className="rounded-xl border border-border px-4 py-3">{notice}</p>}
        {result && <div className="otp-card my-0">
          <span className="muted">Verification code</span>
          <div className="code-line">
            <strong>{result.code}</strong>
            <Button onClick={async () => {
              if (result.expiresAt <= Date.now()) return;
              try {
                await navigator.clipboard.writeText(result.code);
                setCopiedUntil(result.expiresAt);
                setNotice("");
              } catch { setNotice("Clipboard unavailable. Select the code to copy it."); }
            }}>{copiedUntil === result.expiresAt ? <Check size={16} /> : <Copy size={16} />}{copiedUntil === result.expiresAt ? "Copied" : "Copy code"}</Button>
          </div>
        </div>}
      </div>}
    </div>
  </section></main>;
}
