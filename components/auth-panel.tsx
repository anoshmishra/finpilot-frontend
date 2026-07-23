"use client";

import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, setCsrf } from "@/lib/api";

type User = { id: string; email: string };

export function AuthPanel({ onAuthenticated }: { onAuthenticated: (user: User) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "register") {
        const response = await api<{ message: string }>("/api/v1/auth/register", { method: "POST", body: JSON.stringify({ email, password }) });
        setMode("login"); setPassword(""); setNotice(response.message);
      } else {
        const response = await api<{ user: User; csrf_token: string }>("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
        setCsrf(response.csrf_token); onAuthenticated(response.user);
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to authenticate"); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto flex min-h-screen max-w-md items-center px-5"><Card className="w-full"><CardHeader><p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">FinPilot</p><h1 className="mt-2 text-2xl font-semibold">Private finance, clearly operated.</h1></CardHeader><CardContent>
    <form className="space-y-4" onSubmit={submit}><label className="block text-sm">Work email<Input className="mt-1" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label className="block text-sm">Password<Input className="mt-1" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} minLength={mode === "register" ? 12 : 1} required /></label>
      {mode === "register" && <p className="text-xs text-muted">Use 12+ characters with upper, lower, numeric, and symbol characters.</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}{notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}<Button className="w-full" type="submit" disabled={busy}>{busy ? "Securing session…" : mode === "login" ? "Sign in" : "Create secure account"}</Button>
    </form><button className="mt-4 text-sm text-muted underline underline-offset-4" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>{mode === "login" ? "Create an account" : "Use an existing account"}</button>
  </CardContent></Card></main>;
}
