import type { Metadata } from "next";
import Link from "next/link";
import { currentEvent, currentTiers, eventTimes, seatsLeft } from "@/lib/event";
import { nu } from "@/lib/tickets";
import BuyForm from "../buy-form";
import { showFonts } from "../fonts";
import "../landing.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await currentEvent()).title} tickets` };
}

export default async function Tickets() {
  const [ev, tiers, left] = await Promise.all([currentEvent(), currentTiers(), seatsLeft()]);
  const soldOut = left <= 0;
  const t = eventTimes(ev);

  return (
    <main className={`show tickets ${showFonts}`}>
      <section className="tickets-lead">
        <Link className="back" href="/">Back to the event</Link>
        <h1>{soldOut ? "Sold out" : "Get your tickets"}</h1>
        <p className="tickets-ev">
          <b>{ev.title}</b>
          {t.weekday}, {t.day} {t.year}, {t.start}<br />
          {ev.venue}
        </p>
        <p>
          {soldOut
            ? `All ${ev.capacity} tickets are gone.`
            : "Pay with Bhutan QR from your bank app. Once the organiser confirms your payment, you get a QR ticket to show at the gate. Bring your CID."}
        </p>
        {!soldOut && left <= 25 && <p className="few">Only {left} {left === 1 ? "ticket" : "tickets"} left</p>}
      </section>

      {!soldOut && (
        <section className="tickets-form">
          <BuyForm tiers={tiers.map((x) => ({
            id: x.id, name: x.name, blurb: x.blurb, price: nu(x.price_minor),
          }))} />
        </section>
      )}
    </main>
  );
}
