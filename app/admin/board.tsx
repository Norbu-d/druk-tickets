"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Awaiting = {
  id: string; buyer_name: string; qty: number; amount_minor: number;
  journal_no: string; tier: string;
};
type Issued = {
  id: string; buyer_name: string; qty: number; tier: string;
  phone: string; wa: string | null; told_at: string | null;
};
type Ticket = {
  code: string; order_id: string; buyer_name: string; tier: string; redeemed_at: string | null;
  qty: number; amount_minor: number; phone: string;
};
type Refund = {
  id: string; buyer_name: string; qty: number; phone: string; amount_minor: number;
  journal_no: string | null; refund_journal: string | null; refunded_at: string | null;
};
type Data = {
  event: { title: string; venue: string; capacity: number };
  awaiting: Awaiting[];
  issued: Issued[];
  tickets: Ticket[];
  refunds: Refund[];
  stats: { sold: number; admitted: number; takenMinor: number };
};

const day = (d: string) => new Date(d).toLocaleString("en-GB", {
  timeZone: "Asia/Thimphu", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});
const nu = (m: number) => "Nu " + (m / 100).toLocaleString("en-US");

export default function Board({ staffName, when, tiers }:
  { staffName: string; when: string; tiers: { id: string; name: string; price: string }[] }) {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [cid, setCid] = useState("");
  const [err, setErr] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [sent, setSent] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/orders", { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }, []);

  // The organiser leaves this open all day; keep it current without them refreshing.
  useEffect(() => {
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [load]);

  async function decide(id: string, action: "confirm" | "reject") {
    setBusy(id);
    await send(`/api/admin/orders/${id}/confirm`, { action });
    setBusy(null);
    load();
  }

  async function cancel(id: string) {
    setBusy(id);
    await send(`/api/admin/orders/${id}/cancel`, {});
    setBusy(null); setAsking(null);
    load();
  }

  async function refunded(id: string) {
    setBusy(id);
    await send(`/api/admin/orders/${id}/refunded`, { journal: sent[id] ?? "" });
    setBusy(null);
    load();
  }

  /** Shows why it failed, so nobody takes cash for a ticket that was never issued. */
  async function send(url: string, body: object): Promise<boolean> {
    setErr("");
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        keepalive: true,
      });
      if (res.ok) return true;
      setErr((await res.json().catch(() => null))?.error ?? "That did not work. Try again.");
    } catch {
      setErr("Network problem. Check your connection and try again.");
    }
    return false;
  }

  /** WhatsApp opens with this typed in; the organiser reads it and presses send. */
  function message(o: Issued) {
    const [n, are] = o.qty === 1 ? ["ticket", "is"] : [`${o.qty} tickets`, "are"];
    return `Hello ${o.buyer_name}, your payment is confirmed and your ${n} for ${data!.event.title} ${are} ready:\n`
      + `${location.origin}/pay/${o.id}\n\n`
      + `Please take a screenshot and bring your CID.\n${when}`;
  }

  async function sellCash(tierId: string) {
    setBusy("cash");
    if (await send("/api/admin/cash", { tierId, name, cid, qty: 1 })) { setName(""); setCid(""); }
    setBusy(null);
    load();
  }

  if (!data) return <main className="wrap"><p className="mut">Loading…</p></main>;

  const orders = new Map<string, Ticket[]>();
  for (const t of data.tickets) orders.set(t.order_id, [...(orders.get(t.order_id) ?? []), t]);
  const owed = data.refunds.filter((r) => !r.refunded_at);

  return (
    <main className="wrap wide">
      <header style={{ display: "flex", alignItems: "center", marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: 20 }}>Box office</h1>
          <p className="mut" style={{ fontSize: 13, margin: "3px 0 0" }}>
            {data.event.title} · {staffName}
          </p>
        </div>
        <Link href="/admin/cards" style={{ marginLeft: "auto", marginRight: 18, fontSize: 13.5 }}>Paper cards</Link>
        <form action="/api/auth/logout" method="post">
          <button className="mut" style={{ fontSize: 13 }}>Sign out</button>
        </form>
      </header>

      <div style={{ display: "flex", gap: 10, marginBottom: 20 }}>
        <Kpi label="sold" value={`${data.stats.sold} / ${data.event.capacity}`} />
        <Kpi label="admitted" value={String(data.stats.admitted)} color="var(--grn)" />
        <Kpi label="taken" value={nu(data.stats.takenMinor)} />
      </div>

      {err && <p className="err" role="alert" style={{ position: "sticky", top: 10, zIndex: 1 }}>{err}</p>}

      <h3 style={{ fontSize: 15.5, marginBottom: 11 }}>Awaiting confirmation</h3>
      {data.awaiting.length === 0 ? (
        <div className="card" style={{ textAlign: "center", color: "var(--mut)", fontSize: 13.5 }}>
          Nothing waiting right now.
        </div>
      ) : data.awaiting.map((o) => (
        <div key={o.id} className="card" style={{ marginBottom: 11 }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 12 }}>
            <div>
              <b style={{ fontSize: 15 }}>{o.buyer_name}</b>
              <small style={{ display: "block", fontSize: 12, color: "var(--mut)", marginTop: 2 }}>
                {o.qty} × {o.tier} · journal{" "}
                <span className="mono" style={{ background: "var(--cream)", padding: "2px 7px", borderRadius: 7 }}>
                  {o.journal_no}
                </span>
              </small>
            </div>
            <b style={{ marginLeft: "auto", color: "var(--or)", whiteSpace: "nowrap" }}>
              {nu(o.amount_minor)}
            </b>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="cta" style={{ flex: 1, padding: 11, fontSize: 13.5 }}
                    disabled={busy === o.id} onClick={() => decide(o.id, "confirm")}>
              Confirm &amp; issue
            </button>
            <button className="cta sec" style={{ flex: 1, padding: 11, fontSize: 13.5 }}
                    disabled={busy === o.id} onClick={() => decide(o.id, "reject")}>
              Reject
            </button>
          </div>
        </div>
      ))}

      {data.issued.length > 0 && (
        <>
          <h3 style={{ fontSize: 15.5, margin: "24px 0 11px" }}>
            Tell buyers their ticket is ready ({data.issued.filter((o) => o.wa && !o.told_at).length} to go)
          </h3>
          <div className="card" style={{ padding: "6px 18px", maxHeight: 420, overflowY: "auto" }}>
            {data.issued.map((o) => (
              <div key={o.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 0" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ fontSize: 14.5, display: "block" }}>{o.buyer_name}</b>
                  <small className="mut" style={{ fontSize: 12.5 }}>
                    {o.qty} × {o.tier}, {o.phone || "no mobile number"}
                    {o.told_at && <><br />WhatsApp opened {day(o.told_at)}</>}
                  </small>
                </div>
                {o.wa ? (
                  <a className={o.told_at ? "cta sec" : "cta"} target="_blank" rel="noreferrer"
                     href={`https://wa.me/${o.wa}?text=${encodeURIComponent(message(o))}`}
                     onClick={() => { send(`/api/admin/orders/${o.id}/told`, {}).then(load); }}
                     style={{ width: "auto", padding: "11px 16px", fontSize: 13.5, textDecoration: "none",
                              ...(o.told_at ? {} : { background: "var(--grn)" }) }}>
                    {o.told_at ? "Send again" : "Send on WhatsApp"}
                  </a>
                ) : <small className="mut">Number not usable</small>}
              </div>
            ))}
          </div>
        </>
      )}

      <h3 style={{ fontSize: 15.5, margin: "24px 0 11px" }}>Sell at the counter</h3>
      <div className="card">
        <input value={name} onChange={(e) => setName(e.target.value)}
               placeholder="Buyer name" style={{ marginBottom: 8 }} />
        <input value={cid} onChange={(e) => setCid(e.target.value)}
               placeholder="CID number" inputMode="numeric" />
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          {tiers.map((t) => (
            <button key={t.id} className="cta sec" style={{ flex: 1, padding: 11, fontSize: 13.5 }}
                    disabled={busy === "cash"} onClick={() => sellCash(t.id)}>
              + {t.name} · {t.price}
            </button>
          ))}
        </div>
      </div>

      {data.refunds.length > 0 && (
        <>
          <h3 style={{ fontSize: 15.5, margin: "24px 0 11px" }}>
            Refunds ({owed.length} to pay, {nu(owed.reduce((n, r) => n + r.amount_minor, 0))})
          </h3>
          {data.refunds.map((r) => (
            <div key={r.id} className="card" style={{ marginBottom: 11 }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <div>
                  <b style={{ fontSize: 15 }}>{r.buyer_name}</b>
                  <small className="mut" style={{ display: "block", fontSize: 12.5, marginTop: 2 }}>
                    {r.qty} cancelled, {r.phone || "no mobile number"}, paid with {r.journal_no}
                  </small>
                </div>
                <b style={{ marginLeft: "auto", whiteSpace: "nowrap" }}>{nu(r.amount_minor)}</b>
              </div>
              {r.refunded_at ? (
                <p className="ok" style={{ margin: "12px 0 0" }}>
                  Refunded {day(r.refunded_at)}, {r.refund_journal}
                </p>
              ) : (
                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                  <input value={sent[r.id] ?? ""} onChange={(e) => setSent({ ...sent, [r.id]: e.target.value })}
                         placeholder="Refund journal number, or cash" aria-label={`Refund journal for ${r.buyer_name}`} />
                  <button className="cta" style={{ width: "auto", padding: "0 18px", fontSize: 13.5, whiteSpace: "nowrap" }}
                          disabled={busy === r.id} onClick={() => refunded(r.id)}>
                    I sent it back
                  </button>
                </div>
              )}
            </div>
          ))}
        </>
      )}

      <h3 style={{ fontSize: 15.5, margin: "24px 0 11px" }}>All tickets</h3>
      {[...orders].map(([id, list]) => {
        const o = list[0], used = list.some((t) => t.redeemed_at);
        return (
          <div key={id} className="card" style={{ padding: "12px 16px", marginBottom: 9 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b style={{ fontSize: 14.5, display: "block" }}>{o.buyer_name}</b>
                <small className="mut" style={{ fontSize: 12.5 }}>{o.qty} × {o.tier}, {nu(o.amount_minor)}</small>
              </div>
              {!used && asking !== id && (
                <button className="mut" style={{ fontSize: 13, textDecoration: "underline", padding: 8 }}
                        onClick={() => setAsking(id)}>Cancel &amp; refund</button>
              )}
            </div>
            {asking === id && !used && (
              <div className="err" role="alert" style={{ margin: "10px 0 4px" }}>
                <b>Cancel {o.qty === 1 ? "this ticket" : `all ${o.qty} tickets`} for {o.buyer_name}?</b> The
                QR stops working now, and this cannot be undone. You then send {nu(o.amount_minor)} back
                yourself from your bank app.
                <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  <button className="cta" style={{ flex: 1, padding: 11, fontSize: 13.5, background: "var(--red)" }}
                          disabled={busy === id} onClick={() => cancel(id)}>Yes, cancel</button>
                  <button className="cta sec" style={{ flex: 1, padding: 11, fontSize: 13.5 }}
                          onClick={() => setAsking(null)}>Keep</button>
                </div>
              </div>
            )}
            {list.map((t) => (
              <div key={t.code} style={{ display: "flex", alignItems: "center", gap: 10, paddingTop: 9 }}>
                <span className="mono mut" style={{ flex: 1, minWidth: 0, fontSize: 12 }}>{t.code}</span>
                {!t.redeemed_at && <a href={`/t/${t.code}`} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>Open QR</a>}
                {t.redeemed_at
                  ? <span className="badge u">Used</span>
                  : <span className="badge v">Valid</span>}
              </div>
            ))}
          </div>
        );
      })}
    </main>
  );
}

const Kpi = ({ label, value, color }: { label: string; value: string; color?: string }) => (
  <div className="card" style={{ flex: 1, padding: 13 }}>
    <b style={{ display: "block", fontSize: 21, fontWeight: 600, color }}>{value}</b>
    <small className="mut" style={{ fontSize: 11.5 }}>{label}</small>
  </div>
);
