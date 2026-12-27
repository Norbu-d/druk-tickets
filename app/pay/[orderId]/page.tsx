import QRCode from "qrcode";
import Link from "next/link";
import { one, q } from "@/lib/db";
import { currentEvent } from "@/lib/event";
import { nu } from "@/lib/tickets";
import { showFonts } from "../../fonts";
import "../../landing.css";
import { isOrderId } from "@/lib/orders";
import CopyAccount from "./copy-button";
import JournalForm from "./journal-form";

export const dynamic = "force-dynamic";

/** Drawing the QR is the slowest part of this page and it is the same for everyone: do it once. */
let drawn: { text: string; image: Promise<string> } | undefined;
function paymentQr(text: string) {
  if (drawn?.text !== text) drawn = { text, image: QRCode.toDataURL(text, { width: 600, margin: 4 }) };
  return drawn.image;
}

export default async function Pay({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const ev = await currentEvent();

  const order = !isOrderId(orderId) ? null : await one<{
    id: string; amount_minor: number; qty: number; status: string;
    hold_expires_at: string; tier: string; refund_journal: string | null;
  }>(
    `select o.id, o.amount_minor, o.qty, o.status, o.hold_expires_at, o.refund_journal, ti.name as tier
       from orders o join tiers ti on ti.id = o.tier_id
      where o.id = $1 and o.event_id = $2`,
    [orderId, ev.id],
  );

  if (!order) return <Shell title="Order not found"><p>Check the link, or start a new order.</p><Again /></Shell>;

  if (order.status === "awaiting") {
    return (
      <Shell title="Waiting for confirmation">
        {/* The page checks again by itself, so the ticket appears here once it is issued. */}
        <meta httpEquiv="refresh" content="30" />
        <div className="waiting" aria-hidden="true"><i /><i /><i /></div>
        <p>
          We have your journal number, and your seats are held. The organiser now checks it against
          the bank statement, which can take a while.
        </p>
        <p>
          <b>You can close this page.</b> To get your ticket later, open the event site and
          choose My tickets. On another phone, enter your CID and mobile number there.
        </p>
        <Link className="cta" href="/my-tickets">Go to My tickets</Link>
      </Shell>
    );
  }

  if (order.status === "issued") {
    const tickets = await q<{ code: string }>(
      "select code from tickets where order_id = $1 order by created_at, code", [order.id]);
    return (
      <Shell title={tickets.length === 1 ? "Your ticket is ready" : "Your tickets are ready"}>
        <p>Each ticket lets one person in. Take a screenshot of each one now, in case the signal is weak at the gate, and bring your CID.</p>
        {tickets.map((t, i) => (
          <Link key={t.code} className="cta" href={`/t/${t.code}`}>
            {tickets.length === 1 ? "Open ticket" : `Open ticket ${i + 1}`}
          </Link>
        ))}
      </Shell>
    );
  }

  if (order.status === "cancelled") {
    return (
      <Shell title="Order cancelled">
        <p>These tickets were cancelled and will not be accepted at the gate.</p>
        <p>{order.refund_journal
          ? <>Your refund of <b>{nu(order.amount_minor)}</b> was sent. {order.refund_journal.toLowerCase() === "cash"
              ? "It was paid in cash." : <>Bank journal number: <b>{order.refund_journal}</b></>}</>
          : <>Your refund of <b>{nu(order.amount_minor)}</b> has not been sent yet. The organiser sends it by hand.</>}</p>
      </Shell>
    );
  }

  if (order.status === "rejected") {
    return (
      <Shell title="Payment not confirmed">
        <p>The organiser could not match your journal number to a payment. If you did pay, contact
          the organiser with order {order.id.slice(0, 8)}.</p>
        <Again />
      </Shell>
    );
  }

  const { PAYMENT_QR, PAYMENT_ACCOUNT, PAYMENT_NAME } = process.env;
  if (!PAYMENT_QR || !PAYMENT_ACCOUNT || !PAYMENT_NAME) {
    return <Shell title="Payment is not set up"><p>Please contact the organiser before paying.</p></Shell>;
  }
  // The bank's own code, unchanged. It carries no amount, so the buyer types that in.
  const qr = await paymentQr(PAYMENT_QR);

  return (
    <Shell title="Pay by Bhutan QR">
      <div className="sum">
        <span>{order.qty} × {order.tier}<small>Order {order.id.slice(0, 8)}</small></span>
        <b>{nu(order.amount_minor)}</b>
      </div>

      <div className="qr">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="Payment QR code" width={250} height={250} />
        <a href={qr} download="payment-qr.png">Save QR image</a>
      </div>

      <div className="acct">
        <p>Or transfer to this Bank of Bhutan account</p>
        <CopyAccount account={PAYMENT_ACCOUNT} />
        <p>Account name: <b>{PAYMENT_NAME}</b></p>
      </div>

      <ol>
        <li>Open mBoB, mPay or your bank app</li>
        <li>Scan the code or use the account number, and enter exactly <b>{nu(order.amount_minor)}</b></li>
        <li>Check that the name shown is {PAYMENT_NAME}, then pay</li>
        <li>Enter the journal number it gives you</li>
      </ol>

      <JournalForm orderId={order.id} holdExpiresAt={order.hold_expires_at} />
    </Shell>
  );
}

const Again = () => <Link className="cta" href="/tickets">Start again</Link>;

const Shell = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <main className={`show flow ${showFonts}`}>
    <div className="flow-in">
      <h1>{title}</h1>
      <div className="panel">{children}</div>
    </div>
  </main>
);
