"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function JournalForm({ orderId, holdExpiresAt }:
  { orderId: string; holdExpiresAt: string }) {
  const router = useRouter();
  const [journal, setJournal] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(() => secondsLeft(holdExpiresAt));

  useEffect(() => {
    const t = setInterval(() => setLeft(secondsLeft(holdExpiresAt)), 1000);
    return () => clearInterval(t);
  }, [holdExpiresAt]);

  async function submit() {
    setBusy(true); setErr("");
    try {
      const res = await fetch(`/api/orders/${orderId}/journal`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ journal }),
      });
      const data = await res.json();
      if (!res.ok) { setErr(data.error ?? "Could not submit."); return; }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p style={{ fontSize: 13, color: left > 0 ? "var(--or)" : "var(--red)", fontWeight: 600 }}>
        {left > 0
          ? `Tickets held for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`
          : "This hold has expired — please start again."}
      </p>
      <div className="fg">
        <label className="lab" htmlFor="j">Journal / transaction number</label>
        <input id="j" value={journal} onChange={(e) => setJournal(e.target.value)}
               placeholder="884210773" inputMode="numeric" />
      </div>
      {err && <p className="err">{err}</p>}
      <button className="cta" onClick={submit} disabled={busy || left <= 0}>
        {busy ? "Sending…" : "I have paid"}
      </button>
    </>
  );
}

function secondsLeft(iso: string) {
  return Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000));
}
