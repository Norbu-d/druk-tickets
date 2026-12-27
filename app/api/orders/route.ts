import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { one, tx } from "@/lib/db";
import { currentEvent, reserveSeats } from "@/lib/event";
import { isOrderId, mobile, ORDERS_COOKIE, ORDERS_COOKIE_AGE, orderIds } from "@/lib/orders";
import { hashCid, lastFour } from "@/lib/tickets";

export const dynamic = "force-dynamic";

const HOLD_MINUTES = 15;
const MAX_UNPAID = 10; // tickets per CID, matching the most one order can hold

export async function POST(req: Request) {
  try {
    const ev = await currentEvent();
    const body = (await req.json().catch(() => ({}))) as Record<"tierId" | "name" | "cid" | "phone" | "qty", unknown>;

    const name = String(body.name ?? "").trim().slice(0, 80);
    const cid = String(body.cid ?? "").replace(/\D/g, "").slice(0, 20);
    const phone = mobile(String(body.phone ?? ""));
    const qty = Math.floor(Number(body.qty ?? 1));

    if (name.length < 3) return bad("Enter the buyer's full name.");
    if (cid.length < 8) return bad("Enter a valid CID number.");
    if (!/^\d{8,15}$/.test(phone)) return bad("Enter your mobile number. You need it to find your ticket again.");
    if (!(qty >= 1 && qty <= 10)) return bad("Quantity must be between 1 and 10.");

    if (!isOrderId(String(body.tierId))) return bad("Pick a ticket type.");
    const cidHash = hashCid(cid);

    const tier = await one<{ id: string; price_minor: number }>(
      "select id, price_minor from tiers where id = $1 and event_id = $2",
      [body.tierId, ev.id],
    );
    if (!tier) return bad("Pick a ticket type.");

    const sale = await tx(async (c) => {
      const refused = await reserveSeats(c, ev.id, qty);
      if (refused) return { refused };
      // One person cannot tie up the show by starting order after order without paying.
      const unpaid = await c.query<{ n: string }>(
        `select coalesce(sum(qty), 0) as n from orders
          where event_id = $1 and cid_hash = $2 and status = 'pending' and hold_expires_at > now()`,
        [ev.id, cidHash]);
      if (Number(unpaid.rows[0].n) + qty > MAX_UNPAID) {
        return { refused: "You already have unpaid tickets. Open My tickets to pay for those first." };
      }
      const { rows } = await c.query<{ id: string; amount_minor: number }>(
        `insert into orders
           (event_id, tier_id, buyer_name, cid_last4, cid_hash, phone, qty, amount_minor,
            channel, status, hold_expires_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,'online','pending', now() + ($9 || ' minutes')::interval)
         returning id, amount_minor`,
        [ev.id, tier.id, name, lastFour(cid), cidHash, phone,
         qty, tier.price_minor * qty, String(HOLD_MINUTES)],
      );
      return { order: rows[0] };
    });
    if (!sale.order) return bad(sale.refused, 409);

    const jar = await cookies();
    jar.set(ORDERS_COOKIE, [sale.order.id, ...orderIds(jar.get(ORDERS_COOKIE)?.value)].slice(0, 10).join("."), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: "/", maxAge: ORDERS_COOKIE_AGE,
    });
    return NextResponse.json({ orderId: sale.order.id, amountMinor: sale.order.amount_minor, holdMinutes: HOLD_MINUTES });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not start the order." }, { status: 500 });
  }
}

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
