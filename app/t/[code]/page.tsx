import QRCode from "qrcode";
import { one } from "@/lib/db";
import { currentEvent, eventTimes } from "@/lib/event";
import { verifyTicketCode } from "@/lib/tickets";
import { showFonts } from "../../fonts";
import "../../landing.css";

export const dynamic = "force-dynamic";

/** The buyer's ticket. The page is reachable by code alone — the code IS the credential. */
export default async function Ticket({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const ev = await currentEvent();

  // A made-up code fails its signature here and never reaches the database.
  const t = !verifyTicketCode(ev.code_prefix, code) ? null : await one<{
    code: string; buyer_name: string; cid_last4: string; tier: string; redeemed_at: string | null; cancelled_at: string | null;
  }>(
    `select t.code, t.buyer_name, t.cid_last4, ti.name as tier, t.redeemed_at, t.cancelled_at
       from tickets t join tiers ti on ti.id = t.tier_id
      where t.code = $1 and t.event_id = $2`,
    [code.toUpperCase(), ev.id],
  );

  if (!t) {
    return (
      <main className={`show flow ${showFonts}`}>
        <div className="flow-in">
          <h1>Ticket not found</h1>
          <div className="panel"><p>No ticket has that code. Check the link you were given.</p></div>
        </div>
      </main>
    );
  }

  if (t.cancelled_at) {
    return (
      <main className={`show flow ${showFonts}`}>
        <div className="flow-in">
          <h1>Ticket cancelled</h1>
          <div className="panel"><p>Ticket {t.code} was cancelled and will not be accepted at the gate. Contact the
            organiser if you did not expect this.</p></div>
        </div>
      </main>
    );
  }

  const qr = await QRCode.toDataURL(t.code, { width: 420, margin: 1 });
  const when = eventTimes(ev);

  return (
    <main className={`show flow ${showFonts}`}>
      <div className="flow-in">
        <article className="pass">
          <header>
            <h1>{ev.title}</h1>
            <p>{when.weekday}, {when.day} {when.year}, {when.start}<br />{ev.venue}</p>
          </header>
          <div className="qr">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="Ticket QR code" width={230} height={230} />
            <span>{t.code}</span>
          </div>
          <dl>
            <div><dt>Name</dt><dd>{t.buyer_name}</dd></div>
            {t.cid_last4 && <div><dt>CID</dt><dd>••••{t.cid_last4}</dd></div>}
            <div><dt>Type</dt><dd>{t.tier}</dd></div>
            <div>
              <dt>Status</dt>
              <dd>{t.redeemed_at
                ? <span className="badge u">Used {bhutanTime(t.redeemed_at)}</span>
                : <span className="badge v">Valid</span>}</dd>
            </div>
          </dl>
        </article>
        <p className="note">Bring your CID. This QR is scanned once at the gate.</p>
      </div>
    </main>
  );
}

const bhutanTime = (d: string) =>
  new Date(d).toLocaleTimeString("en-GB", { timeZone: "Asia/Thimphu", hour: "2-digit", minute: "2-digit" });
