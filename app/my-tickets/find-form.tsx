"use client";
import { useState, type FormEvent } from "react";
import type { OrderRow } from "@/lib/orders";
import OrderList from "./order-list";

export default function FindForm() {
  const [cid, setCid] = useState("");
  const [phone, setPhone] = useState("");
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(""); setOrders(null);
    try {
      const res = await fetch("/api/find", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cid, phone }),
      });
      const data = await res.json();
      if (res.ok) setOrders(data.orders); else setErr(data.error ?? "Could not search. Try again.");
    } catch {
      setErr("Network problem. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="fg">
        <label className="lab" htmlFor="c">CID number</label>
        <input id="c" value={cid} onChange={(e) => setCid(e.target.value)} inputMode="numeric" autoComplete="off" />
      </div>
      <div className="fg">
        <label className="lab" htmlFor="p">Mobile number</label>
        <input id="p" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" />
      </div>
      <div role="status">
        {err && <p className="err">{err}</p>}
        {orders && <OrderList orders={orders} />}
      </div>
      <button className="cta" disabled={busy}>{busy ? "Searching…" : "Find my tickets"}</button>
    </form>
  );
}
