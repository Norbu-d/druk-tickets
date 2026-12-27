import { NextResponse } from "next/server";
import { one } from "@/lib/db";
import { currentEvent } from "@/lib/event";
import { isOrderId } from "@/lib/orders";
import { requireStaff, HttpError } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** The organiser has sent the money back and gives the bank's journal number, or "cash". */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireStaff("admin");
    const ev = await currentEvent();
    const { id } = await ctx.params;
    if (!isOrderId(id)) throw new HttpError(404, "Order not found.");
    const { journal } = (await req.json().catch(() => ({}))) as { journal?: unknown };
    const clean = String(journal ?? "").replace(/\s/g, "").slice(0, 40);
    if (clean.toLowerCase() !== "cash" && clean.length < 5) {
      throw new HttpError(400, "Enter the journal number of the refund, or the word cash.");
    }
    const done = await one(
      `update orders set refund_journal = $3, refunded_at = now()
        where id = $1 and event_id = $2 and status = 'cancelled' and refunded_at is null
      returning id`,
      [id, ev.id, clean]);
    if (!done) throw new HttpError(409, "This refund is already recorded.");
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Could not save that." }, { status: 500 });
  }
}
