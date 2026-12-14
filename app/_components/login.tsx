"use client";

import { ArrowRight, KeyRound, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { oauthProblem } from "../../lib/oauth-result";
import { Brand } from "./brand";
import { request } from "./request";
import { SplashScreen } from "./splash-screen";
import { Button, Input } from "./ui";
import { ThemePicker, useWorkspaceTheme } from "./workspace-theme";

export function Login({ connection }: { connection?: string }) {
  const form = useForm<{ username: string; password: string }>();
  const [error, setError] = useState(oauthProblem(connection));
  const [opening, setOpening] = useState(false);
  const theme = useWorkspaceTheme();
  if (opening) return <SplashScreen message="Opening your workspace…" />;

  return <main className="login-page auth-page">
    <section className="panel auth-shell" aria-label="Sign in to OTPilot">
      <div className="auth-brand-panel">
        <Brand />
        <div className="auth-story">
          <p>Private verification workspace</p>
          <div>Verification codes,<br /> in one place.</div>
        </div>
        <div className="auth-illustration" aria-hidden="true">
          <span><Mail size={23} /></span><i /><span><ShieldCheck size={30} /></span><i /><span><KeyRound size={23} /></span>
        </div>
      </div>
      <div className="auth-login">
        <div className="auth-toolbar"><div className="auth-mobile-brand"><Brand /></div><ThemePicker theme={theme} /></div>
        <div className="auth-form">
          <h1>Sign in</h1>
          <p>Use your OTPilot username and password.</p>
          <form className="fields" onSubmit={form.handleSubmit(async (data) => {
            setError("");
            try {
              await request("/api/session", data);
              setOpening(true);
              window.location.reload();
            } catch (error) { setError((error as Error).message); }
          })}>
            <label>Username<Input autoComplete="username" required {...form.register("username")} /></label>
            <label>Password<Input autoComplete="current-password" type="password" required {...form.register("password")} /></label>
            {error && <p role="alert" className="form-error">{error}</p>}
            <Button variant="primary" type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Signing in…" : "Sign in"} <ArrowRight size={16} />
            </Button>
          </form>
        </div>
        <footer className="auth-footer">
          <nav aria-label="Informasi OTPilot" lang="id">
            <Link href="/about">Tentang</Link>
            <Link href="/privacy">Privasi</Link>
            <Link href="/terms">Ketentuan</Link>
          </nav>
          <span>© 2026 AndriTech</span>
        </footer>
      </div>
    </section>
  </main>;
}
