import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/auth";
import { currentEvent, currentTiers } from "@/lib/event";
import { nu } from "@/lib/tickets";
import Cards from "./cards";

export const dynamic = "force-dynamic";

export default async function CardsPage() {
  const staff = await currentStaff();
  if (!staff) redirect("/login?next=/admin/cards");
  if (staff.role !== "admin") redirect("/gate");
  await currentEvent();
  const tiers = await currentTiers();
  return <Cards tiers={tiers.map((t) => ({ id: t.id, name: t.name, price: nu(t.price_minor) }))} />;
}
