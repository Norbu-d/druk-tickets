-- Druk Tickets schema. Run once:  psql "$DATABASE_URL" -f db/schema.sql
-- Money is stored in chhertum (1 Nu = 100), never as a float.

create extension if not exists pgcrypto;

create table if not exists events (
  id           uuid primary key default gen_random_uuid(),
  slug         text unique not null,
  title        text not null,
  venue        text not null,
  starts_at    timestamptz not null,
  doors_at     timestamptz,
  capacity     int  not null check (capacity > 0),
  code_prefix  text not null,              -- appears at the front of every ticket code, e.g. DL27
  created_at   timestamptz not null default now()
);

create table if not exists tiers (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references events(id) on delete cascade,
  name        text not null,
  blurb       text not null default '',
  price_minor int  not null check (price_minor >= 0),
  sort        int  not null default 0
);

create table if not exists orders (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references events(id),
  tier_id         uuid not null references tiers(id),
  buyer_name      text not null,
  cid_last4       text not null,
  cid_hash        text not null,           -- HMAC of the full CID; the full number is never stored
  phone           text not null default '',
  qty             int  not null check (qty between 1 and 10),
  amount_minor    int  not null,
  channel         text not null default 'online',   -- online | counter | paper
  status          text not null default 'pending',  -- pending | awaiting | issued | rejected | cancelled
  journal_no      text,
  hold_expires_at timestamptz,
  confirmed_by    text,
  created_at      timestamptz not null default now()
);
-- When the organiser opened the "your ticket is ready" WhatsApp message for this buyer.
alter table orders add column if not exists told_at timestamptz;
-- A cancelled order's money is owed back until refunded_at is set. The transfer is made by hand.
alter table orders add column if not exists cancelled_at timestamptz;
alter table orders add column if not exists cancelled_by text;
alter table orders add column if not exists refunded_at timestamptz;
alter table orders add column if not exists refund_journal text;
create index if not exists orders_status_idx on orders (event_id, status, created_at desc);

create table if not exists tickets (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references events(id),
  order_id    uuid not null references orders(id),
  tier_id     uuid not null references tiers(id),
  code        text not null,
  buyer_name  text not null,
  cid_last4   text not null,
  redeemed_at timestamptz,                 -- null means not yet through the gate
  redeemed_by text,
  created_at  timestamptz not null default now()
);
-- A cancelled ticket is refused at the gate and does not count as sold.
alter table tickets add column if not exists cancelled_at timestamptz;
-- The code must be globally unique: the gate looks a ticket up by code alone.
create unique index if not exists tickets_code_key on tickets (code);
create index if not exists tickets_event_idx on tickets (event_id, redeemed_at);

-- Printed cards. Switching one on creates an ordinary ticket with the same code; until then the
-- gate refuses it, so an unsold, lost or stolen card is worthless.
create table if not exists cards (
  event_id    uuid not null references events(id),
  tier_id     uuid not null references tiers(id),
  no          int  not null,
  code        text not null unique,
  created_at  timestamptz not null default now(),
  primary key (event_id, no)
);

create table if not exists staff (
  id            uuid primary key default gen_random_uuid(),
  username      text unique not null,
  password_hash text not null,
  display_name  text not null,
  role          text not null default 'gate',   -- gate | admin
  created_at    timestamptz not null default now()
);

-- Every scan, including the rejected ones. This is what settles an argument at the door.
create table if not exists scan_log (
  id       bigserial primary key,
  event_id uuid not null references events(id),
  code     text not null,
  outcome  text not null,                  -- admitted | duplicate | cancelled | not_sold | unknown | bad_signature
  staff    text,
  at       timestamptz not null default now()
);
create index if not exists scan_log_recent_idx on scan_log (event_id, at desc);
