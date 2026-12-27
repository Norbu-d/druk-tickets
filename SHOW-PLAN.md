# Plan for a one-night show

Druk Live 2027, Sunday 14 February 2027, Kaja Throm, Phuentsholing. Sales open for 5 to 10 days.

## Hosting

One Render account runs both parts. `render.yaml` in this folder sets them up.

| Item | Price a month | About 3 weeks |
|---|---|---|
| Website, 1 processor and 2 GB memory | $25 | $18 |
| Database, 1 GB memory, plus 5 GB of storage | $20.50 | $15 |

Render bills by the second, so switching off early saves money. Check the prices when signing up.
Do not pick the $7 website size: under a 200-buyer rush the site used about 520 MB of memory,
and that size stops at 512 MB.

## Dates

| When | 10 days of sales | 5 days of sales |
|---|---|---|
| Site online, one small real payment tested | 1 February | 6 February |
| Rehearse the scanner at Kaja Throm | by 3 February | by 8 February |
| Open sales | 4 February | 9 February |
| Close sales, export and print the ticket list | 13 February, evening | 13 February, evening |
| Show, doors 6:00 pm | 14 February | 14 February |
| Settle refunds, export the final records | by 20 February | by 20 February |
| Switch off the site and database | 21 February | 21 February |

## Going online

1. Put the project in a **private** GitHub repository. `.env`, `.staff-logins.local` and
   `.pgdata` are already ignored, so secrets and local data stay out.
2. In Render: New, Blueprint, choose the repository. Copy the three `PAYMENT_` values from `.env`
   on this computer when it asks.
3. Copy `TICKET_SECRET` from Render to a safe place. Never change it once tickets are sold: every
   ticket already issued would stop working.
4. Allow this computer's address in the database's access settings. Then run `db/schema.sql` and
   `scripts/seed.mjs` against its external address. This prints new staff passwords. Remove the
   access again afterwards.
5. The online database starts empty, so no test orders count towards the 450.

## During sales

- Confirm or reject waiting orders several times a day. Seats stay held until you decide.
- Do not deploy changes while people are buying.

## At the gate

- Sign in at `/gate` as `gate1`. That login cannot see payments or orders.
- Green ADMIT: check the last 4 CID digits against the card, then let one person in.
- Red ALREADY USED: someone has already entered with that ticket. Do not let them in.
- Amber NOT CHECKED: the signal or server failed. Scan again. If it then says ALREADY USED with a
  time from seconds ago, the first scan did count: let that same person in.
- Every ticket in one order carries the buyer's name and CID. Groups should arrive together, or
  the friend should show the buyer's name and a photo of their CID.

## Afterwards

Export a copy with `pg_dump` before deleting anything. The records hold names, phone numbers and
the last 4 CID digits, so keep the copy private and delete it once accounts are settled.
