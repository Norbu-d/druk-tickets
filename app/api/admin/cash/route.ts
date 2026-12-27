import { NextResponse } from "next/server";
import { tx } from "@/lib/db";
import { currentEvent, reserveSeats } from "@/lib/event";
import { requireStaff, HttpError } from "@/lib/auth";
import { newTicketCode, hashCid, lastFour } from "@/lib/tickets";

export const dynamic = "force-dynamic";

/** A sale over the counter. Same tickets, same gate list — only the channel differs. */
export async function POST(req: Request) {
  try {
    const staff = await requireStaff("admin");
    const ev = await currentEvent();
    const { tierId, name, cid, qty = 1 } = (await req.json()) as {
      tierId?: string; name?: string; cid?: string; qty?: number;
    };

    const buyer = (name ?? "").trim() || "Counter sale";
    const n = Math.min(10, Math.max(1, Math.floor(Number(qty))));

    const codes = await tx(async (c) => {
      const refused = await reserveSeats(c, ev.id, n);
      if (refused) throw new HttpError(409, refused);

      const tier = await c.query("select id, price_minor from tiers where id=$1 and event_id=$2",
        [tierId, ev.id]);
      if (tier.rowCount === 0) throw new HttpError(400, "Pick a ticket type.");
      const t = tier.rows[0];

      const order = await c.query(
        `insert into orders
           (event_id, tier_id, buyer_name, cid_last4, cid_hash, phone, qty, amount_minor,
            channel, status, journal_no, confirmed_by)
         values ($1,$2,$3,$4,$5,'',$6,$7,'counter','issued','cash',$8)
         returning id`,
        [ev.id, t.id, buyer, lastFour(cid ?? ""), hashCid(cid ?? ""), n, t.price_minor * n, staff.name],
      );

      const made: string[] = [];
      for (let i = 0; i < n; i++) {
        const code = newTicketCode(ev.code_prefix);
        await c.query(
          `insert into tickets (event_id, order_id, tier_id, code, buyer_name, cid_last4)
           values ($1,$2,$3,$4,$5,$6)`,
          [ev.id, order.rows[0].id, t.id, code, buyer, lastFour(cid ?? "")],
        );
        made.push(code);
      }
      return made;
    });

    return NextResponse.json({ ok: true, codes });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Could not sell that ticket." }, { status: 500 });
  }
}
