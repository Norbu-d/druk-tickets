import { NextResponse } from "next/server";
import { q, one } from "@/lib/db";
import { currentEvent } from "@/lib/event";
import { requireStaff, HttpError } from "@/lib/auth";
import { verifyTicketCode } from "@/lib/tickets";

export const dynamic = "force-dynamic";

/**
 * The gate. Everything else in this app is bookkeeping; this is the part that must be right.
 *
 * Admission is ONE conditional UPDATE. If it changes a row, this scan admitted the ticket.
 * If it changes nothing, someone else already did. Two scanners hitting the same code in the
 * same millisecond cannot both win, because Postgres serialises the row.
 *
 * The naive version — SELECT to check, then UPDATE to mark — lets both through. Don't write it.
 */
export async function POST(req: Request) {
  try {
    const staff = await requireStaff("gate");
    const ev = await currentEvent();
    const { code } = (await req.json()) as { code?: string };
    const clean = (code ?? "").trim().toUpperCase();

    if (!clean) return NextResponse.json({ outcome: "unknown" }, { status: 400 });

    // Forged or mistyped codes never reach the database.
    if (!verifyTicketCode(ev.code_prefix, clean)) {
      await q("insert into scan_log (event_id, code, outcome, staff) values ($1,$2,'bad_signature',$3)",
        [ev.id, clean.slice(0, 40), staff.name]);
      return NextResponse.json({ outcome: "unknown", reason: "not a ticket for this show" });
    }

    const admitted = await one<{ buyer_name: string; cid_last4: string; tier: string }>(
      `update tickets t
          set redeemed_at = now(), redeemed_by = $3
         from tiers ti
        where t.code = $1
          and t.event_id = $2
          and t.redeemed_at is null
          and t.cancelled_at is null
          and ti.id = t.tier_id
      returning t.buyer_name, t.cid_last4, ti.name as tier`,
      [clean, ev.id, staff.name],
    );

    if (admitted) {
      await q("insert into scan_log (event_id, code, outcome, staff) values ($1,$2,'admitted',$3)",
        [ev.id, clean, staff.name]);
      return NextResponse.json({ outcome: "admitted", ...admitted });
    }

    // Changed nothing: already used, cancelled, or no such ticket. Say which — the person
    // at the door needs to know who it belongs to and when it first came through.
    const prior = await one<{
      buyer_name: string; cid_last4: string; tier: string; redeemed_at: string | null; redeemed_by: string | null; cancelled_at: string | null;
    }>(
      `select t.buyer_name, t.cid_last4, ti.name as tier, t.redeemed_at, t.redeemed_by, t.cancelled_at
         from tickets t join tiers ti on ti.id = t.tier_id
        where t.code = $1 and t.event_id = $2`,
      [clean, ev.id],
    );

    const card = prior ? null : await one<{ no: number }>(
      "select no from cards where code = $1 and event_id = $2", [clean, ev.id]);
    const outcome = card ? "not_sold" : !prior ? "unknown" : prior.cancelled_at ? "cancelled" : "duplicate";
    await q("insert into scan_log (event_id, code, outcome, staff) values ($1,$2,$3,$4)",
      [ev.id, clean, outcome, staff.name]);

    return NextResponse.json({ outcome, ...prior, ...card });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Scan failed." }, { status: 500 });
  }
}
