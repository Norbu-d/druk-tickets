# Plan for a one-night show

Druk Live 2027, Monday 4 January 2027, Kaja Throm, Phuentsholing. Doors 6:00 pm, start 7:30 pm.

## Hosting

One Render account runs both parts. `render.yaml` in this folder sets them up.

| Item | Price a month | About 2 weeks |
|---|---|---|
| Website, half a processor and 512 MB memory | $7 | $3.30 |
| Database, 256 MB memory and 1 GB of storage | $6.30 | $2.90 |

Render bills by the second, so switching off early saves money. Check the prices when signing up.
In a 200-buyer rush the site stayed at about 325 MB of memory. Pages will be slower than on a
bigger server at the very busiest moment. If sales opening is slow, move the website up to the
$25 size for that day in Render's settings (about $0.60 extra a day), then back down.

## Dates

There are 8 days from 27 December to the show, so there is no spare week.

| When | What |
|---|---|
| 27 to 28 December | Show the client the demo on the laptop (`start-demo.cmd`). Agree date, prices and venue |
| 29 December | Put the site online. One small real payment, start to finish |
| 30 December | Open sales |
| By 2 January | Test the scanner at Kaja Throm with a real phone |
| 3 January, evening | Export and print the ticket list, in case the network fails at the gate |
| 4 January | Show. Doors 6:00 pm |
| By 10 January | Pay every refund still listed on the owner page, save the final records |
| 11 January | Switch off the site and database |

## Paper cards

1. Owner page, **Paper cards**, **Make cards**, then **Print**: five to an A4 page, thick paper, 100% size.
2. New cards are switched off and the gate refuses them. Switch on the numbers you sell or hand to a
   shop. That takes the seats, so paper and online together can never pass the limit.
3. The money total counts a card as sold from the moment it is switched on.
4. When a shop returns cards, enter their numbers and press **Came back unsold** before the doors open.
5. The gate scans paper and phone tickets the same way.

Do not print the real cards until the date, venue, prices and website address are final. Cards only
work with the database and `TICKET_SECRET` they were made with, so make them on the live site.

## Refunds

1. Owner page, All tickets, **Cancel & refund**. The QR stops working at once and the seat goes back
   on sale. This cancels the whole order and cannot be undone.
2. Send the money back from your bank app. The site never moves money.
3. Under Refunds, type the bank's journal number (or cash) and press **I sent it back**. The buyer
   sees it on their order page.

An order with a ticket already used at the gate cannot be cancelled.

## Going online

1. Put the project in a **private** GitHub repository. `.env`, `.staff-logins.local` and
   `.pgdata` are already ignored, so secrets and local data stay out.
2. In Render: New, Blueprint, choose the repository. Copy the three `PAYMENT_` values from `.env`
   on this computer when it asks.
3. Copy `TICKET_SECRET` from Render to a safe place. Never change it once tickets are sold: every
   ticket already issued would stop working.
4. In Render, open the website, then Shell, and run `npm run setup` once. It creates the tables and
   the show, and prints the staff passwords one time only. Write them down.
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
