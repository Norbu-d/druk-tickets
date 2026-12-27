import { NextResponse } from "next/server";
import { tx } from "@/lib/db";
import { currentEvent } from "@/lib/event";
import { isOrderId } from "@/lib/orders";
import { requireStaff, HttpError } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Cancels a whole order: its tickets stop working and its seats go back on sale. The money is
 * sent back by hand from the bank app, then recorded with ../refunded.
 *
 * All or nothing. The gate and this both change the ticket row only while it is neither used nor
 * cancelled, so whichever comes second sees the first. If any ticket was used, nothing changes.
 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const staff = await requireStaff("admin");
    const ev = await currentEvent();
    const { id } = await ctx.params;
    if (!isOrderId(id)) throw new HttpError(404, "Order not found.");

    await tx(async (c) => {
      const order = await c.query<{ qty: number }>(
        `update orders set status = 'cancelled', cancelled_at = now(), cancelled_by = $3
          where id = $1 and event_id = $2 and status = 'issued'
        returning qty`,
        [id, ev.id, staff.name]);
      if (order.rowCount === 0) throw new HttpError(409, "This order is not active any more.");
      const stopped = await c.query(
        "update tickets set cancelled_at = now() where order_id = $1 and redeemed_at is null and cancelled_at is null",
        [id]);
      if (stopped.rowCount !== order.rows[0].qty) {
        throw new HttpError(409, "A ticket in this order was already used at the gate, so it cannot be cancelled.");
      }
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Could not cancel the order." }, { status: 500 });
  }
}
