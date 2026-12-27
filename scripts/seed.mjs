// Creates the show, its ticket tiers and two staff logins.
//   node scripts/seed.mjs
// Re-running is safe: it updates the event rather than making a second one.
import pg from "pg";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

const DB = process.env.DATABASE_URL;
if (!DB) { console.error("Set DATABASE_URL first."); process.exit(1); }

const pool = new pg.Pool({ connectionString: DB });

const EVENT = {
  slug: process.env.EVENT_SLUG ?? "druk-live-2027",
  title: "Druk Live 2027",
  venue: "Kaja Throm, Phuentsholing",
  starts_at: "2027-02-14T19:30:00+06:00",
  doors_at: "2027-02-14T18:00:00+06:00",
  capacity: 450,
  code_prefix: "DL27",
};

const TIERS = [
  { name: "General", blurb: "Standing · open floor", price_minor: 50000, sort: 1 },
  { name: "VIP", blurb: "Front rows · separate entry", price_minor: 120000, sort: 2 },
];

const pw = () => randomBytes(6).toString("base64url");

const c = await pool.connect();
try {
  await c.query("begin");

  const ev = await c.query(
    `insert into events (slug,title,venue,starts_at,doors_at,capacity,code_prefix)
     values ($1,$2,$3,$4,$5,$6,$7)
     on conflict (slug) do update set
       title=excluded.title, venue=excluded.venue, starts_at=excluded.starts_at,
       doors_at=excluded.doors_at, capacity=excluded.capacity
     returning id`,
    [EVENT.slug, EVENT.title, EVENT.venue, EVENT.starts_at, EVENT.doors_at,
     EVENT.capacity, EVENT.code_prefix],
  );
  const eventId = ev.rows[0].id;

  const existing = await c.query("select count(*)::int n from tiers where event_id=$1", [eventId]);
  if (existing.rows[0].n === 0) {
    for (const t of TIERS) {
      await c.query(
        "insert into tiers (event_id,name,blurb,price_minor,sort) values ($1,$2,$3,$4,$5)",
        [eventId, t.name, t.blurb, t.price_minor, t.sort],
      );
    }
  }

  const made = [];
  for (const s of [
    { username: "organiser", display_name: "Organiser", role: "admin" },
    { username: "gate1", display_name: "Gate 1", role: "gate" },
  ]) {
    const already = await c.query("select 1 from staff where username=$1", [s.username]);
    if (already.rowCount) continue;
    const password = pw();
    await c.query(
      "insert into staff (username,password_hash,display_name,role) values ($1,$2,$3,$4)",
      [s.username, await bcrypt.hash(password, 11), s.display_name, s.role],
    );
    made.push({ ...s, password });
  }

  await c.query("commit");

  console.log(`\nEvent ready: ${EVENT.title} (${EVENT.capacity} capacity)\n`);
  if (made.length) {
    console.log("Staff logins — write these down, they are not shown again:\n");
    for (const m of made) console.log(`  ${m.role.padEnd(6)} ${m.username.padEnd(12)} ${m.password}`);
    console.log("\nChange them before the show.\n");
  } else {
    console.log("Staff already existed; no new passwords made.\n");
  }
} catch (e) {
  await c.query("rollback");
  throw e;
} finally {
  c.release();
  await pool.end();
}
