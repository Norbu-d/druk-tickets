import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/auth";
import { currentEvent, currentTiers, eventTimes } from "@/lib/event";
import { nu } from "@/lib/tickets";
import Board from "./board";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const staff = await currentStaff();
  if (!staff) redirect("/login?next=/admin");
  if (staff.role !== "admin") redirect("/gate");

  const ev = await currentEvent();
  const tiers = await currentTiers();
  const t = eventTimes(ev);

  return (
    <Board
      staffName={staff.name}
      when={`${t.weekday} ${t.day}, ${t.doors ? `doors open ${t.doors}` : t.start}, ${ev.venue}`}
      tiers={tiers.map((t) => ({ id: t.id, name: t.name, price: nu(t.price_minor) }))}
    />
  );
}
