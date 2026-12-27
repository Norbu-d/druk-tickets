import type { Metadata } from "next";
import Link from "next/link";
import { currentEvent, currentTiers, eventTimes, seatsLeft } from "@/lib/event";
import { nu } from "@/lib/tickets";
import { showFonts } from "./fonts";
import Countdown from "./countdown";
import Poster from "./poster";
import Tilt from "./tilt";
import "./landing.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const ev = await currentEvent();
  const t = eventTimes(ev);
  return {
    title: ev.title,
    description: `${t.weekday}, ${t.day} ${t.year}, ${t.start} at ${ev.venue}.`,
  };
}

export default async function Home() {
  const [ev, tiers, left] = await Promise.all([currentEvent(), currentTiers(), seatsLeft()]);
  const soldOut = left <= 0;
  const t = eventTimes(ev);
  const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.venue)}`;

  return (
    <main className={`show hero ${showFonts}`}>
      <div className="record" aria-hidden="true"><i /></div>

      <div className="hero-poster">
        <Tilt><Poster title={ev.title} day={t.day} time={t.start} venue={ev.venue} /></Tilt>
      </div>

      <div className="hero-info">
        <h1>{ev.title}</h1>
        <p className="when">{t.day.split(" ").map((w) => <span key={w}><span>{w}</span> </span>)}</p>
        <Countdown to={new Date(ev.starts_at).toISOString()} now={Date.now()} />
        <dl className="facts">
          <div><dt>Date</dt><dd>{t.weekday}, {t.day} {t.year}</dd></div>
          <div><dt>Time</dt><dd>{t.start}{t.doors && <span>Doors open {t.doors}</span>}</dd></div>
          <div>
            <dt>Venue</dt>
            <dd>{ev.venue}<a href={map} target="_blank" rel="noreferrer">Open in Maps</a></dd>
          </div>
          <div>
            <dt>Tickets</dt>
            <dd className="prices">
              {tiers.map((x) => <span key={x.id}>{x.name} <b>{nu(x.price_minor)}</b></span>)}
            </dd>
          </div>
        </dl>
        {soldOut
          ? <p className="gone">Sold out</p>
          : <div className="buy-bar"><Link className="buy" href="/tickets">Buy tickets</Link></div>}
        <p className="mine">Already bought? <Link href="/my-tickets">My tickets</Link></p>
      </div>
    </main>
  );
}
