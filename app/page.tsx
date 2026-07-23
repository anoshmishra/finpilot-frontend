"use client";

import { useEffect, useState } from "react";
import { AuthPanel } from "@/components/auth-panel";
import { Dashboard } from "@/components/dashboard";
import { api, csrf } from "@/lib/api";

type User = { id: string; email: string };

export default function Page() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  useEffect(() => {
    async function hydrate() {
      try { await csrf(); setUser(await api<User>("/api/v1/auth/me")); } catch { /* unauthenticated sessions render sign-in */ }
      finally { setLoading(false); }
    }
    void hydrate();
  }, []);
  if (loading) return <main className="grid min-h-screen place-items-center text-sm text-muted">Loading secure workspace…</main>;
  return <><button className="fixed right-5 top-4 z-10 text-xs text-muted underline underline-offset-4" onClick={() => setDark(value => !value)}>{dark ? "Light mode" : "Dark mode"}</button>{user ? <Dashboard user={user} onLogout={() => setUser(null)} /> : <AuthPanel onAuthenticated={setUser} />}</>;
}
