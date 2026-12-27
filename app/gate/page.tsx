import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/auth";
import Scanner from "./scanner";

export const dynamic = "force-dynamic";

export default async function GatePage() {
  const staff = await currentStaff();
  if (!staff) redirect("/login?next=/gate");
  return <Scanner staffName={staff.name} />;
}
