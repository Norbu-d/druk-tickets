import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { currentEvent } from "@/lib/event";
import { ORDERS_COOKIE, orderIds, ordersById } from "@/lib/orders";
import { showFonts } from "../fonts";
import "../landing.css";
import FindForm from "./find-form";
import OrderList from "./order-list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My tickets" };

export default async function MyTickets() {
  const ev = await currentEvent();
  const orders = await ordersById(ev.id, orderIds((await cookies()).get(ORDERS_COOKIE)?.value));

  return (
    <main className={`show flow ${showFonts}`}>
      <div className="flow-in">
        <Link className="back" href="/">Back to the event</Link>
        <h1>My tickets</h1>
        {orders.length > 0 && (
          <section className="panel">
            <h2>Bought on this phone or computer</h2>
            <OrderList orders={orders} />
          </section>
        )}
        <section className="panel">
          <h2>{orders.length > 0 ? "Bought somewhere else?" : "Find your tickets"}</h2>
          <p>Enter the CID and mobile number you bought with.</p>
          <FindForm />
        </section>
      </div>
    </main>
  );
}
