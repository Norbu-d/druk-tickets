import { NextResponse } from "next/server";
import { q, one } from "@/lib/db";
import { currentEvent } from "@/lib/event";
import { whatsapp } from "@/lib/orders";
import { requireStaff, HttpError } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Everything the box office screen needs in one round trip. */
export async function GET() {
  try {
    await requireStaff("admin");
    const ev = await currentEvent();

    const awaiting = await q(
      `select o.id, o.buyer_name, o.qty, o.amount_minor, o.journal_no, o.created_at,
              ti.name as tier
         from orders o join tiers ti on ti.id = o.tier_id
        where o.event_id = $1 and o.status = 'awaiting'
        order by o.created_at`,
      [ev.id],
    );

    // Buyers still to be told come first, longest wait at the top.
    const issued = await q<{ phone: string }>(
      `select o.id, o.buyer_name, o.qty, o.phone, o.told_at, ti.name as tier
         from orders o join tiers ti on ti.id = o.tier_id
        where o.event_id = $1 and o.status = 'issued' and o.channel = 'online'
        order by o.told_at is not null, o.told_at desc, o.created_at
        limit 500`,
      [ev.id],
    );

    const tickets = await q(
      `select t.code, t.buyer_name, t.cid_last4, t.redeemed_at, ti.name as tier
         from tickets t join tiers ti on ti.id = t.tier_id
        where t.event_id = $1
        order by t.created_at desc
        limit 500`,
      [ev.id],
    );

    const stats = await one<{ sold: string; admitted: string; taken: string }>(
      `select (select count(*) from tickets where event_id = $1)                         as sold,
              (select count(*) from tickets where event_id = $1 and redeemed_at is not null) as admitted,
              (select coalesce(sum(amount_minor),0) from orders
                 where event_id = $1 and status = 'issued')                              as taken`,
      [ev.id],
    );

    return NextResponse.json({
      event: { title: ev.title, venue: ev.venue, capacity: ev.capacity },
      awaiting,
      issued: issued.map((o) => ({ ...o, wa: whatsapp(o.phone) })),
      tickets,
      stats: {
        sold: Number(stats?.sold ?? 0),
        admitted: Number(stats?.admitted ?? 0),
        takenMinor: Number(stats?.taken ?? 0),
      },
    });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Could not load." }, { status: 500 });
  }
}
