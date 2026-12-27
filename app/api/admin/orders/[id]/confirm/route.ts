import { NextResponse } from "next/server";
import { tx } from "@/lib/db";
import { currentEvent } from "@/lib/event";
import { isOrderId } from "@/lib/orders";
import { requireStaff, HttpError } from "@/lib/auth";
import { newTicketCode } from "@/lib/tickets";

export const dynamic = "force-dynamic";

/**
 * The organiser has matched the journal number against the bank statement and says yes.
 *
 * Issuing happens in one transaction, and the order row is claimed with a conditional
 * update first. If two people tap Confirm at once, only one claims it, so a buyer can
 * never end up with two sets of tickets for one payment.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const staff = await requireStaff("admin");
    const ev = await currentEvent();
    const { id } = await ctx.params;
    if (!isOrderId(id)) throw new HttpError(404, "Order not found.");
    const { action } = (await req.json()) as { action?: "confirm" | "reject" };

    if (action === "reject") {
      await tx(async (c) => {
        await c.query("update orders set status='rejected', confirmed_by=$2 where id=$1 and status='awaiting'",
          [id, staff.name]);
      });
      return NextResponse.json({ ok: true, status: "rejected" });
    }

    const codes = await tx(async (c) => {
      const claimed = await c.query(
        `update orders set status='issued', confirmed_by=$2
          where id=$1 and event_id=$3 and status='awaiting'
        returning qty, tier_id, buyer_name, cid_last4`,
        [id, staff.name, ev.id],
      );
      if (claimed.rowCount === 0) return null; // someone else got there first

      const o = claimed.rows[0];
      const made: string[] = [];
      for (let i = 0; i < o.qty; i++) {
        // Retry on the astronomically unlikely code collision rather than failing the sale.
        for (let attempt = 0; ; attempt++) {
          const code = newTicketCode(ev.code_prefix);
          try {
            await c.query(
              `insert into tickets (event_id, order_id, tier_id, code, buyer_name, cid_last4)
               values ($1,$2,$3,$4,$5,$6)`,
              [ev.id, id, o.tier_id, code, o.buyer_name, o.cid_last4],
            );
            made.push(code);
            break;
          } catch (err: any) {
            if (err?.code !== "23505" || attempt > 4) throw err;
          }
        }
      }
      return made;
    });

    if (!codes) return NextResponse.json({ error: "Already handled." }, { status: 409 });
    return NextResponse.json({ ok: true, codes });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Could not issue the tickets." }, { status: 500 });
  }
}
