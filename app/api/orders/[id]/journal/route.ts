import { NextResponse } from "next/server";
import { tx } from "@/lib/db";
import { currentEvent, lockSeats } from "@/lib/event";
import { isOrderId } from "@/lib/orders";

export const dynamic = "force-dynamic";

/** The buyer says they've paid and gives the journal number their bank app showed them. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { journal } = (await req.json().catch(() => ({}))) as { journal?: unknown };
  const clean = String(journal ?? "").replace(/\s/g, "").slice(0, 40);
  if (!isOrderId(id)) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  if (clean.length < 5) {
    return NextResponse.json({ error: "Enter the journal number from your bank app." }, { status: 400 });
  }

  // Only a held, unpaid order can move forward: this refuses expired holds and replays.
  // It takes the seat lock so a hold cannot be revived just after its seats were resold, and
  // reads the clock after any wait for that lock (now() would be the transaction's start).
  const ev = await currentEvent();
  const updated = await tx(async (c) => {
    await lockSeats(c, ev.id);
    const res = await c.query(
      `update orders
          set status = 'awaiting', journal_no = $2
        where id = $1 and event_id = $3 and status = 'pending' and hold_expires_at > clock_timestamp()`,
      [id, clean, ev.id],
    );
    return res.rowCount === 1;
  });

  if (!updated) {
    return NextResponse.json(
      { error: "This order has expired or was already submitted. Please start again." },
      { status: 409 },
    );
  }
  return NextResponse.json({ ok: true });
}
