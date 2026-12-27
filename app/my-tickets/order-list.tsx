import Link from "next/link";
import type { OrderRow, OrderStatus } from "@/lib/orders";

const SAYS: Record<OrderStatus, string> = {
  pending: "Not paid yet",
  awaiting: "Waiting for the organiser to confirm",
  issued: "Ready",
  rejected: "Payment not confirmed",
  cancelled: "Cancelled",
};

export default function OrderList({ orders }: { orders: OrderRow[] }) {
  return (
    <ul className="orders">
      {orders.map((o) => (
        <li key={o.id}>
          <span><b>{o.qty} × {o.tier}</b><small>{SAYS[o.status]}</small></span>
          <Link className={o.status === "issued" ? "go ready" : "go"} href={`/pay/${o.id}`}>
            {o.status === "issued" ? (o.qty === 1 ? "Open ticket" : "Open tickets") : o.status === "pending" ? "Pay" : "View"}
          </Link>
        </li>
      ))}
    </ul>
  );
}
