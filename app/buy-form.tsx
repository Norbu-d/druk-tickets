"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Tier = { id: string; name: string; blurb: string; price: string };

export default function BuyForm({ tiers }: { tiers: Tier[] }) {
  const router = useRouter();
  const [tierId, setTierId] = useState(tiers[0]?.id ?? "");
  const [qty, setQty] = useState(1);
  const [name, setName] = useState("");
  const [cid, setCid] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tierId, qty, name, cid, phone }),
      });
      const data = await res.json();
      if (!res.ok) { setErr(data.error ?? "Something went wrong."); return; }
      router.push(`/pay/${data.orderId}`);
    } catch {
      setErr("Network problem — check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h3 style={{ fontSize: 16, marginBottom: 11 }}>Choose your ticket</h3>
      {tiers.map((t) => (
        <button key={t.id} className="tier" aria-pressed={t.id === tierId}
                onClick={() => setTierId(t.id)} type="button">
          <span className="tx"><b>{t.name}</b><small>{t.blurb}</small></span>
          <span className="pr">{t.price}</span>
        </button>
      ))}

      <div className="fg" style={{ marginTop: 16 }}>
        <label className="lab" htmlFor="q">Quantity</label>
        <select id="q" value={qty} onChange={(e) => setQty(Number(e.target.value))}>
          {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
      <div className="fg">
        <label className="lab" htmlFor="n">Full name</label>
        <input id="n" value={name} onChange={(e) => setName(e.target.value)}
               placeholder="Karma Wangchuk" autoComplete="name" />
      </div>
      <div className="fg">
        <label className="lab" htmlFor="c">CID number</label>
        <input id="c" value={cid} onChange={(e) => setCid(e.target.value)}
               placeholder="11234567890" inputMode="numeric" />
        <p className="mut" style={{ fontSize: 11.5, margin: "5px 0 0" }}>
          Only the last 4 digits are kept and shown at the gate.
        </p>
      </div>
      <div className="fg" style={{ marginBottom: 20 }}>
        <label className="lab" htmlFor="p">Mobile</label>
        <input id="p" value={phone} onChange={(e) => setPhone(e.target.value)}
               placeholder="17 123 456" inputMode="tel" autoComplete="tel" />
        <p className="mut" style={{ fontSize: 11.5, margin: "5px 0 0" }}>
          Use your own number. With your CID, it gets your ticket back if you close the page.
        </p>
      </div>

      {err && <p className="err">{err}</p>}
      <button className="cta" onClick={submit} disabled={busy}>
        {busy ? "Starting…" : "Continue to payment"}
      </button>
    </>
  );
}
