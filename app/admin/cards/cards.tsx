"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type State = "off" | "on" | "used" | "cancelled";
type Card = { no: number; tier: string; who: string | null; state: State };
type Data = { cards: Card[]; capacity: number; paper: number; digital: number };

const SAYS: Record<State, [string, string]> = {
  off: ["Switched off", "badge"], on: ["Valid", "badge v"], used: ["Used", "badge u"], cancelled: ["Cancelled", "badge u"],
};
const h3 = { fontSize: 15.5, margin: "24px 0 11px" };
const seller = (c: Card) => (c.who ?? "").replace(/^Card \d+(, )?/, "");

export default function Cards({ tiers }: { tiers: { id: string; name: string; price: string }[] }) {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");
  const [count, setCount] = useState("50");
  const [tier, setTier] = useState(tiers[0]?.id ?? "");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [who, setWho] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/cards", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setData(await res.json());
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [load]);

  async function send(body: object, says: (r: { first: number; last: number }) => string) {
    setBusy(true); setErr(""); setDone("");
    try {
      const res = await fetch("/api/admin/cards", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
      });
      const r = await res.json().catch(() => ({}));
      if (res.ok) { setDone(says(r)); setFrom(""); setTo(""); setWho(""); }
      else setErr(r.error ?? "That did not work. Try again.");
    } catch {
      setErr("Network problem. Check your connection and try again.");
    }
    setBusy(false);
    load();
  }

  if (!data) return <main className="wrap"><p className="mut">Loading…</p></main>;

  // Neighbouring cards in the same state read as one line: "1 to 50, Norzin shop".
  const runs: { a: Card; z: Card }[] = [];
  for (const c of data.cards) {
    const r = runs[runs.length - 1];
    if (r && r.z.no === c.no - 1 && r.a.state === c.state && r.a.tier === c.tier && seller(r.a) === seller(c)) r.z = c;
    else runs.push({ a: c, z: c });
  }
  const range = to && to !== from ? `Cards ${from} to ${to}` : `Card ${from}`;

  return (
    <main className="wrap wide">
      <header style={{ marginBottom: 16 }}>
        <Link href="/admin" className="mut" style={{ fontSize: 13 }}>Back to box office</Link>
        <h1 style={{ fontSize: 20, marginTop: 8 }}>Paper cards</h1>
      </header>

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden", background: "var(--line)" }}
             role="img" aria-label={`${data.paper} paper and ${data.digital} digital of ${data.capacity} seats`}>
          <i style={{ width: `${(data.paper / data.capacity) * 100}%`, background: "var(--or)" }} />
          <i style={{ width: `${(data.digital / data.capacity) * 100}%`, background: "var(--grn)" }} />
        </div>
        <p style={{ margin: "11px 0 0", fontSize: 14 }}>
          <b style={{ color: "var(--or)" }}>{data.paper} paper</b> + <b style={{ color: "var(--grn)" }}>{data.digital} digital</b>
          {" "}= {data.paper + data.digital} of {data.capacity} seats
        </p>
      </div>

      {err && <p className="err" role="alert">{err}</p>}
      {done && <p className="ok" role="status">{done}</p>}

      <h3 style={h3}>Switch cards on</h3>
      <div className="card">
        <p className="mut" style={{ margin: "0 0 11px", fontSize: 13.5 }}>
          A card works at the gate only after you switch it on. Do this when it is sold, or when you
          hand a bundle to a shop.
        </p>
        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <input value={from} onChange={(e) => setFrom(e.target.value)} inputMode="numeric"
                 placeholder="First card number" aria-label="First card number" />
          <input value={to} onChange={(e) => setTo(e.target.value)} inputMode="numeric"
                 placeholder="Last card number" aria-label="Last card number" />
        </div>
        <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="Shop or buyer name" aria-label="Shop or buyer name" />
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button className="cta" style={{ flex: 1, padding: 11, fontSize: 13.5 }} disabled={busy || !from}
                  onClick={() => send({ action: "on", from, to, who }, () => `${range} switched on.`)}>
            Switch on
          </button>
          <button className="cta sec" style={{ flex: 1, padding: 11, fontSize: 13.5 }} disabled={busy || !from}
                  onClick={() => send({ action: "off", from, to }, () => `${range} switched off. The seats are back on sale.`)}>
            Came back unsold
          </button>
        </div>
      </div>

      <h3 style={h3}>Make new cards</h3>
      <div className="card">
        <div style={{ display: "flex", gap: 8 }}>
          <input value={count} onChange={(e) => setCount(e.target.value)} inputMode="numeric" aria-label="How many cards"
                 style={{ flex: 1, minWidth: 0 }} />
          <select value={tier} onChange={(e) => setTier(e.target.value)} aria-label="Ticket type" style={{ flex: 2, minWidth: 0 }}>
            {tiers.map((t) => <option key={t.id} value={t.id}>{t.name}, {t.price}</option>)}
          </select>
          <button className="cta" style={{ flex: 2, padding: 11, fontSize: 13.5 }} disabled={busy}
                  onClick={() => send({ action: "make", count, tierId: tier },
                    (r) => `Cards ${r.first} to ${r.last} are ready to print. They are switched off.`)}>
            Make cards
          </button>
        </div>
      </div>

      {runs.length > 0 && (
        <>
          <h3 style={h3}>All cards ({data.cards.length})</h3>
          <div className="card" style={{ padding: "6px 18px" }}>
            {runs.map(({ a, z }) => (
              <div key={a.no} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 0" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ fontSize: 14.5, display: "block" }}>{a.no === z.no ? `Card ${a.no}` : `Cards ${a.no} to ${z.no}`}</b>
                  <small className="mut" style={{ fontSize: 12.5 }}>{a.tier}{seller(a) && `, ${seller(a)}`}</small>
                </div>
                {a.state === "off" && (
                  <a href={`/admin/cards/print?from=${a.no}&to=${z.no}`} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>Print</a>
                )}
                <span className={SAYS[a.state][1]} style={a.state === "off" ? { background: "var(--line)" } : undefined}>
                  {SAYS[a.state][0]}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
