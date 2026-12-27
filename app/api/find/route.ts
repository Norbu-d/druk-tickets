import { NextResponse } from "next/server";
import { currentEvent } from "@/lib/event";
import { missLimiter } from "@/lib/limit";
import { mobile, ordersByBuyer } from "@/lib/orders";
import { hashCid } from "@/lib/tickets";

export const dynamic = "force-dynamic";

// Someone who knows a buyer's CID must not be able to guess their number, or the reverse.
// Misses are counted per CID and per number, not per address: many phones here share one.
const guesses = missLimiter(8, 15 * 60_000);

/** A buyer who lost their page gets back to their orders with the details they bought with. */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { cid?: string; phone?: string };
    const cid = String(body.cid ?? "").replace(/\D/g, "");
    const phone = mobile(String(body.phone ?? ""));
    if (cid.length < 8 || phone.length < 8) return bad("Enter your full CID and mobile number.", 400);

    const cidHash = hashCid(cid);
    const keys = [`c:${cidHash}`, `p:${phone}`];
    if (guesses.blocked(...keys)) return bad("Too many tries. Wait 15 minutes, then try again.", 429);

    const ev = await currentEvent();
    const orders = await ordersByBuyer(ev.id, cidHash, phone);
    if (orders.length === 0) {
      guesses.miss(...keys);
      return bad("No order matches that CID and mobile number. Use the same ones you bought with.", 404);
    }
    return NextResponse.json({ orders });
  } catch (e) {
    console.error(e);
    return bad("Could not search. Try again.", 500);
  }
}

const bad = (error: string, status: number) => NextResponse.json({ error }, { status });
