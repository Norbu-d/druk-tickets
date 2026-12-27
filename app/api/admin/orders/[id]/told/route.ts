import { NextResponse } from "next/server";
import { q } from "@/lib/db";
import { currentEvent } from "@/lib/event";
import { isOrderId } from "@/lib/orders";
import { requireStaff, HttpError } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** The organiser opened the WhatsApp message for this buyer. WhatsApp never says if it was sent. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireStaff("admin");
    const ev = await currentEvent();
    const { id } = await ctx.params;
    if (!isOrderId(id)) throw new HttpError(404, "Order not found.");
    await q("update orders set told_at = now() where id = $1 and event_id = $2 and status = 'issued'", [id, ev.id]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Could not save that." }, { status: 500 });
  }
}
