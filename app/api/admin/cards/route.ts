import { NextResponse } from "next/server";
import type { PoolClient } from "pg";
import { q, tx } from "@/lib/db";
import { currentEvent, lockSeats, reserveSeats, type EventRow } from "@/lib/event";
import { requireStaff, HttpError } from "@/lib/auth";
import { newTicketCode, hashCid } from "@/lib/tickets";

export const dynamic = "force-dynamic";

const MAX_CARDS = 2000;

/** Every printed card with where it stands. A card with no ticket is still switched off. */
export async function GET() {
  try {
    await requireStaff("admin");
    const ev = await currentEvent();
    const cards = await q(
      `select c.no, ti.name as tier, o.buyer_name as who,
              case when t.id is null then 'off' when t.cancelled_at is not null then 'cancelled'
                   when t.redeemed_at is not null then 'used' else 'on' end as state
         from cards c join tiers ti on ti.id = c.tier_id
         left join tickets t on t.code = c.code
         left join orders o on o.id = t.order_id
        where c.event_id = $1 order by c.no`, [ev.id]);
    const [seats] = await q<{ paper: string; digital: string }>(
      `select count(*) filter (where o.channel = 'paper')  as paper,
              count(*) filter (where o.channel <> 'paper') as digital
         from tickets t join orders o on o.id = t.order_id
        where t.event_id = $1 and t.cancelled_at is null`, [ev.id]);
    return NextResponse.json({
      cards, capacity: ev.capacity, paper: Number(seats.paper), digital: Number(seats.digital),
    });
  } catch (e) {
    return failed(e, "Could not load the cards.");
  }
}

/**
 * Paper tickets. make: new cards to print, switched off. on: cards handed over or sold become
 * ordinary tickets, so they share the seat count, the gate and refunds with the online ones.
 * off: unsold cards that came back. Each acts on the whole range or on nothing.
 */
export async function POST(req: Request) {
  try {
    const staff = await requireStaff("admin");
    const ev = await currentEvent();
    const b = (await req.json()) as {
      action?: string; tierId?: string; count?: number; from?: number; to?: number; who?: string;
    };
    if (b.action === "make") return NextResponse.json(await tx((c) => make(c, ev, b.tierId, Number(b.count))));

    const from = Number(b.from), to = Number(b.to || b.from);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > MAX_CARDS) {
      throw new HttpError(400, "Enter the first and last card number.");
    }
    if (b.action === "on") await tx((c) => switchOn(c, ev, from, to, String(b.who ?? "").trim().slice(0, 60), staff.name));
    else if (b.action === "off") await tx((c) => switchOff(c, ev, from, to));
    else throw new HttpError(400, "Unknown action.");
    return NextResponse.json({ ok: true });
  } catch (e) {
    return failed(e, "That did not work. Nothing was changed.");
  }
}

async function make(c: PoolClient, ev: EventRow, tierId: string | undefined, count: number) {
  if (!Number.isInteger(count) || count < 1 || count > 500) throw new HttpError(400, "Make between 1 and 500 cards.");
  await lockSeats(c, ev.id); // two people making cards must not share numbers
  const tier = await c.query("select id from tiers where id::text = $1 and event_id = $2", [tierId ?? "", ev.id]);
  if (tier.rowCount === 0) throw new HttpError(400, "Pick a ticket type.");
  const { rows } = await c.query<{ n: number }>("select coalesce(max(no), 0) as n from cards where event_id = $1", [ev.id]);
  const first = rows[0].n + 1, last = rows[0].n + count;
  if (last > MAX_CARDS) throw new HttpError(400, `There can be at most ${MAX_CARDS} cards.`);
  const codes = Array.from({ length: count }, () => newTicketCode(ev.code_prefix));
  await c.query(
    `insert into cards (event_id, tier_id, no, code)
     select $1, $2, $3 + x.i - 1, x.code from unnest($4::text[]) with ordinality as x(code, i)`,
    [ev.id, tierId, first, codes]);
  return { ok: true, first, last };
}

async function switchOn(c: PoolClient, ev: EventRow, from: number, to: number, who: string, staff: string) {
  const n = to - from + 1;
  // The same lock the online sales take, so the last seat goes to paper or to digital, never both.
  const refused = await reserveSeats(c, ev.id, n);
  if (refused) throw new HttpError(409, refused);
  const { rows } = await c.query<{ no: number; tier_id: string; code: string; price_minor: number; taken: boolean }>(
    `select c.no, c.tier_id, c.code, ti.price_minor, t.id is not null as taken
       from cards c join tiers ti on ti.id = c.tier_id left join tickets t on t.code = c.code
      where c.event_id = $1 and c.no between $2 and $3 order by c.no`, [ev.id, from, to]);
  if (rows.length !== n) throw new HttpError(409, "Some of those card numbers do not exist.");
  const taken = rows.find((r) => r.taken);
  if (taken) throw new HttpError(409, `Card ${taken.no} is already switched on or was cancelled. Nothing was changed.`);
  // One order per card, so a single card can be refunded.
  for (const r of rows) {
    const name = who ? `Card ${r.no}, ${who}` : `Card ${r.no}`;
    const o = await c.query<{ id: string }>(
      `insert into orders (event_id, tier_id, buyer_name, cid_last4, cid_hash, phone, qty, amount_minor,
                           channel, status, journal_no, confirmed_by)
       values ($1,$2,$3,'',$4,'',1,$5,'paper','issued','cash',$6) returning id`,
      [ev.id, r.tier_id, name, hashCid(""), r.price_minor, staff]);
    await c.query(
      `insert into tickets (event_id, order_id, tier_id, code, buyer_name, cid_last4) values ($1,$2,$3,$4,$5,'')`,
      [ev.id, o.rows[0].id, r.tier_id, r.code, name]);
  }
}

async function switchOff(c: PoolClient, ev: EventRow, from: number, to: number) {
  // Orders first, then tickets: the same order a refund locks them in.
  const orders = await c.query<{ id: string }>(
    `select o.id from orders o join tickets t on t.order_id = o.id join cards c on c.code = t.code
      where c.event_id = $1 and c.no between $2 and $3 order by c.no for update of o`, [ev.id, from, to]);
  const ids = orders.rows.map((o) => o.id);
  const gone = await c.query(
    "delete from tickets where order_id = any($1::uuid[]) and redeemed_at is null and cancelled_at is null", [ids]);
  if (gone.rowCount !== to - from + 1) {
    throw new HttpError(409, "Some of those cards are not switched on, were used at the gate, or were cancelled. Nothing was changed.");
  }
  await c.query("delete from orders where id = any($1::uuid[])", [ids]);
}

function failed(e: unknown, message: string) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error(e);
  return NextResponse.json({ error: message }, { status: 500 });
}
