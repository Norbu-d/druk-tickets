"use client";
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
  code: string; buyer_name: string; cid_last4: string; tier: string; redeemed_at: string | null;
};
type Data = {
  event: { title: string; venue: string; capacity: number };
  awaiting: Awaiting[];
  issued: Issued[];
  tickets: Ticket[];
  stats: { sold: number; admitted: number; takenMinor: number };
};

const nu = (m: number) => "Nu " + (m / 100).toLocaleString("en-US");

export default function Board({ staffName, when, tiers }:
  { staffName: string; when: string; tiers: { id: string; name: string; price: string }[] }) {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [cid, setCid] = useState("");
  const [err, setErr] = useState("");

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

  return (
    <main className="wrap wide">
      <header style={{ display: "flex", alignItems: "center", marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: 20 }}>Box office</h1>
          <p className="mut" style={{ fontSize: 13, margin: "3px 0 0" }}>
            {data.event.title} · {staffName}
          </p>
        </div>
        <form action="/api/auth/logout" method="post" style={{ marginLeft: "auto" }}>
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
                    {o.told_at && <><br />WhatsApp opened {new Date(o.told_at).toLocaleString("en-GB", {
                      timeZone: "Asia/Thimphu", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
                    })}</>}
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

      <h3 style={{ fontSize: 15.5, margin: "24px 0 11px" }}>All tickets</h3>
      {data.tickets.map((t) => (
        <div key={t.code} style={{ display: "flex", alignItems: "center", gap: 10, background: "#fff",
                                   borderRadius: 16, padding: "12px 14px", marginBottom: 8 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b style={{ fontSize: 14, display: "block" }}>{t.buyer_name}</b>
            <small className="mono mut" style={{ fontSize: 11.5 }}>{t.code} · {t.tier}</small>
          </div>
          {t.redeemed_at
            ? <span className="badge u">Used</span>
            : <span className="badge v">Valid</span>}
        </div>
      ))}
    </main>
  );
}

const Kpi = ({ label, value, color }: { label: string; value: string; color?: string }) => (
  <div className="card" style={{ flex: 1, padding: 13 }}>
    <b style={{ display: "block", fontSize: 21, fontWeight: 600, color }}>{value}</b>
    <small className="mut" style={{ fontSize: 11.5 }}>{label}</small>
  </div>
);
