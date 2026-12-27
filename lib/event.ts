import type { PoolClient } from "pg";
import { cached } from "./cache";
import { pool, one, q } from "./db";

export type EventRow = {
  id: string; slug: string; title: string; venue: string;
  starts_at: string; doors_at: string | null; capacity: number; code_prefix: string;
};
export type TierRow = { id: string; name: string; blurb: string; price_minor: number; sort: number };

/**
 * The single event this deployment sells. One show per deployment keeps everything simple.
 * An edit to the event or its prices shows up within 30 seconds. The capacity that limits
 * sales is not taken from here: reserveSeats() reads it fresh.
 */
export const currentEvent = cached(30_000, async (): Promise<EventRow> => {
  const slug = process.env.EVENT_SLUG;
  const ev = await one<EventRow>("select * from events where slug = $1", [slug]);
  if (!ev) throw new Error(`No event with slug "${slug}". Run: npm run db:seed`);
  return ev;
});

export const currentTiers = cached(30_000, async () =>
  q<TierRow>("select * from tiers where event_id = $1 order by sort, price_minor", [(await currentEvent()).id]));

/** Seats left to show on the public pages, up to 3 seconds old. */
export const seatsLeft = cached(3_000, async () => {
  const ev = await currentEvent();
  return ev.capacity - (await soldAndHeld(ev.id));
});

/**
 * Tickets issued and not cancelled, plus orders holding seats right now. An unpaid order holds its
 * seats until the hold runs out. Once the buyer says they have paid ('awaiting') the seats
 * stay theirs until the organiser confirms or rejects, however long that takes.
 *
 * To show what is left, use seatsLeft(). To SELL, go through reserveSeats().
 */
export async function soldAndHeld(eventId: string, db: Pick<PoolClient, "query"> = pool): Promise<number> {
  const { rows } = await db.query<{ n: string }>(
    `select coalesce(
       (select count(*) from tickets where event_id = $1 and cancelled_at is null), 0) +
       coalesce((select sum(qty) from orders
                  where event_id = $1
                    and (status = 'awaiting'
                         or (status = 'pending' and hold_expires_at > now()))), 0) as n`,
    [eventId],
  );
  return Number(rows[0]?.n ?? 0);
}

/**
 * Makes every change to seat numbers for this event take turns, until the transaction ends.
 * NO KEY UPDATE, so it does not block the foreign-key checks of ticket inserts elsewhere.
 */
export async function lockSeats(c: PoolClient, eventId: string): Promise<number> {
  const { rows } = await c.query<{ capacity: number }>(
    "select capacity from events where id = $1 for no key update", [eventId]);
  return rows[0].capacity;
}

/**
 * Call inside the same transaction that inserts the order. Returns null when qty seats are
 * free, otherwise a message for the buyer. Counting and inserting must share the lock:
 * check first and insert later, and two buyers can both take the last seat.
 */
export async function reserveSeats(c: PoolClient, eventId: string, qty: number): Promise<string | null> {
  const capacity = await lockSeats(c, eventId);
  const left = capacity - (await soldAndHeld(eventId, c));
  if (qty <= left) return null;
  return left <= 0 ? "Sold out." : `Only ${left} ${left === 1 ? "ticket" : "tickets"} left.`;
}

// The show is in Bhutan, so its times are too, wherever the server or the buyer is.
const fmt = (d: string, o: Intl.DateTimeFormatOptions) =>
  new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Thimphu", ...o });
const clock = (d: string) => fmt(d, { hour: "numeric", minute: "2-digit", hour12: true });

/** The event's date and times, worded for the public pages. */
export const eventTimes = (ev: EventRow) => ({
  weekday: fmt(ev.starts_at, { weekday: "long" }),
  day: fmt(ev.starts_at, { day: "numeric", month: "long" }),
  year: fmt(ev.starts_at, { year: "numeric" }),
  start: clock(ev.starts_at),
  doors: ev.doors_at ? clock(ev.doors_at) : null,
});
