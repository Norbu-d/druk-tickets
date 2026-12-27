import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { currentStaff } from "@/lib/auth";
import { q } from "@/lib/db";
import { currentEvent, eventTimes } from "@/lib/event";
import { nu } from "@/lib/tickets";
import { showFonts } from "../../../fonts";
import PrintButton from "./print-button";
import "./print.css";

export const dynamic = "force-dynamic";

/** Five cards to an A4 page, real size. Print at 100%, then cut along the edges. */
export default async function PrintCards({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const staff = await currentStaff();
  if (!staff) redirect("/login?next=/admin/cards");
  if (staff.role !== "admin") redirect("/gate");

  const { from, to } = await searchParams;
  const ev = await currentEvent();
  const t = eventTimes(ev);
  const cards = await q<{ no: number; code: string; tier: string; price_minor: number }>(
    `select c.no, c.code, ti.name as tier, ti.price_minor
       from cards c join tiers ti on ti.id = c.tier_id
      where c.event_id = $1 and c.no between $2 and $3 order by c.no limit 500`,
    [ev.id, Math.trunc(Number(from)) || 1, Math.trunc(Number(to)) || 2000]);
  const qrs = await Promise.all(cards.map((c) => QRCode.toString(c.code, { type: "svg", margin: 0, errorCorrectionLevel: "M" })));

  return (
    <main className={`sheet ${showFonts}`}>
      <p className="no-print">{cards.length} cards, 5 to a page. Print on thick A4 paper at 100% size. <PrintButton /></p>
      {cards.map((c, i) => (
        <article key={c.no} className="tk">
          <div className="art" />
          <div className="mid">
            <h2>{ev.title}</h2>
            <p>{t.weekday} {t.day} {t.year}<br />{t.doors && <>Doors {t.doors}, </>}show {t.start}<br />{ev.venue}</p>
            <b>{c.tier} <span>{nu(c.price_minor)}</span></b>
          </div>
          <div className="stub">
            <div dangerouslySetInnerHTML={{ __html: qrs[i] }} />
            <b>Card {c.no}</b>
            <small>{c.code}</small>
          </div>
        </article>
      ))}
    </main>
  );
}
