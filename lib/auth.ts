import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export type Session = { id: string; name: string; role: "gate" | "admin" };

const COOKIE = "dt_session";
const MAX_AGE = 60 * 60 * 14; // one long event day

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET is missing or too short.");
  return s;
}

function seal(payload: Session & { exp: number }): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

function unseal(token: string): (Session & { exp: number }) | null {
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = Buffer.from(createHmac("sha256", secret()).update(body).digest("base64url"));
  const got = Buffer.from(mac);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString());
    if (typeof parsed.exp !== "number" || parsed.exp < Date.now() / 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function startSession(s: Session) {
  const jar = await cookies();
  jar.set(COOKIE, seal({ ...s, exp: Math.floor(Date.now() / 1000) + MAX_AGE }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentStaff(): Promise<Session | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? unseal(token) : null;
}

/** Throws unless someone is logged in with at least the role asked for. */
export async function requireStaff(role: "gate" | "admin" = "gate"): Promise<Session> {
  const s = await currentStaff();
  if (!s) throw new HttpError(401, "Sign in first.");
  if (role === "admin" && s.role !== "admin") throw new HttpError(403, "Admins only.");
  return s;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
