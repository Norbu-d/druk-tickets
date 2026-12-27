"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LoginForm() {
  const router = useRouter();
  // Only ever our own two staff pages: a link must not be able to send staff to another site.
  const next = useSearchParams().get("next") === "/gate" ? "/gate" : "/admin";
  const [username, setU] = useState("");
  const [password, setP] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setErr(data.error ?? "Could not sign in."); return; }
    router.push(next);
    router.refresh();
  }

  return (
    <main className="wrap">
      <h1 style={{ fontSize: 21, marginBottom: 16 }}>Staff sign in</h1>
      <form onSubmit={submit}>
        <div className="fg">
          <label className="lab" htmlFor="u">Username</label>
          <input id="u" value={username} onChange={(e) => setU(e.target.value)} autoComplete="username" />
        </div>
        <div className="fg" style={{ marginBottom: 18 }}>
          <label className="lab" htmlFor="p">Password</label>
          <input id="p" type="password" value={password} onChange={(e) => setP(e.target.value)}
                 autoComplete="current-password" />
        </div>
        {err && <p className="err">{err}</p>}
        <button className="cta" disabled={busy}>{busy ? "Checking…" : "Sign in"}</button>
      </form>
    </main>
  );
}

export default function Login() {
  return <Suspense><LoginForm /></Suspense>;
}
