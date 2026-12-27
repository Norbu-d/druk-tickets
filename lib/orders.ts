import { q } from "./db";

export type OrderStatus = "pending" | "awaiting" | "issued" | "rejected" | "cancelled";
export type OrderRow = { id: string; status: OrderStatus; qty: number; tier: string };

/** Remembers this browser's orders so the buyer can close the page and come back. */
export const ORDERS_COOKIE = "dt_orders";
export const ORDERS_COOKIE_AGE = 60 * 60 * 24 * 90;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const isOrderId = (id: string) => UUID.test(id);
export const orderIds = (cookie?: string) => (cookie ?? "").split(".").filter((s) => UUID.test(s)).slice(0, 10);

/** Bhutan mobile numbers compare by their 8 digits, with or without +975. */
export const mobile = (phone: string) => phone.replace(/\D/g, "").replace(/^(00)?975(?=\d{8}$)/, "");

/** The number in the form wa.me needs, with a country code, or null if it can't be one. */
export function whatsapp(phone: string): string | null {
  const d = mobile(phone);
  if (d.length === 8) return `975${d}`;                 // Bhutan
  if (/^[6-9]\d{9}$/.test(d)) return `91${d}`;           // India, from across the border
  return /^[1-9]\d{10,14}$/.test(d) ? d : null;         // already has its country code
}

const SELECT = `select o.id, o.status, o.qty, ti.name as tier
   from orders o join tiers ti on ti.id = o.tier_id
  where o.event_id = $1 and (o.status <> 'pending' or o.hold_expires_at > now())`;

export const ordersById = (eventId: string, ids: string[]) =>
  ids.length
    ? q<OrderRow>(`${SELECT} and o.id = any($2::uuid[]) order by o.created_at desc`, [eventId, ids])
    : Promise.resolve([] as OrderRow[]);

/** Both must match. An order with no phone number can never be found this way. */
export const ordersByBuyer = (eventId: string, cidHash: string, phone: string) =>
  q<OrderRow>(`${SELECT} and o.cid_hash = $2 and o.phone = $3 and o.phone <> '' order by o.created_at desc`,
    [eventId, cidHash, phone]);
