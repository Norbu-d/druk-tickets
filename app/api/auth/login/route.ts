import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { one } from "@/lib/db";
import { startSession } from "@/lib/auth";
import { missLimiter } from "@/lib/limit";

export const dynamic = "force-dynamic";

// Per username and address together, so a stranger guessing cannot lock the gate staff out.
const guesses = missLimiter(10, 15 * 60_000);
// Compared against when the username is unknown, so both cases take the same time.
const NOBODY = bcrypt.hashSync("nobody", 11);

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { username?: unknown; password?: unknown };
  const username = String(body.username ?? "").trim().toLowerCase().slice(0, 60);
  const password = String(body.password ?? "").slice(0, 200);

  const key = `${username}|${(req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim()}`;
  if (guesses.blocked(key)) {
    return NextResponse.json({ error: "Too many tries. Wait 15 minutes, then try again." }, { status: 429 });
  }

  const row = await one<{ id: string; password_hash: string; display_name: string; role: "gate" | "admin" }>(
    "select id, password_hash, display_name, role from staff where username = $1", [username]);

  // Same message and similar timing either way, so the form can't be used to enumerate staff.
  const ok = await bcrypt.compare(password, row?.password_hash ?? NOBODY);
  if (!row || !ok) {
    guesses.miss(key);
    await new Promise((r) => setTimeout(r, 300));
    return NextResponse.json({ error: "Wrong username or password." }, { status: 401 });
  }

  await startSession({ id: row.id, name: row.display_name, role: row.role });
  return NextResponse.json({ ok: true, role: row.role });
}
