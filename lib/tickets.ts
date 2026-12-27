import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Letters and digits that survive being read aloud or squinted at: no O/0, no I/1.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function secret(): string {
  const s = process.env.TICKET_SECRET;
  if (!s || s.length < 16) {
    throw new Error("TICKET_SECRET is missing or too short. Generate one: openssl rand -hex 32");
  }
  return s;
}

function base32(buf: Buffer, len: number): string {
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[buf[i] % ALPHABET.length];
  return out;
}

/** The signature binds the random part to this event, so codes can't be moved between shows. */
function signature(prefix: string, body: string): string {
  const mac = createHmac("sha256", secret()).update(`${prefix}:${body}`).digest();
  return base32(mac, 5);
}

/**
 * Ticket codes look like DL27-7F2K9QX-A4E9M.
 * The code carries no name, no CID and no seat — only a pointer plus proof it came from us.
 */
export function newTicketCode(prefix: string): string {
  const body = base32(randomBytes(16), 7);
  return `${prefix}-${body}-${signature(prefix, body)}`;
}

/**
 * Cheap gate-side check before touching the database: a forged or mistyped code
 * is thrown out here, so a flood of junk scans never reaches Postgres.
 */
export function verifyTicketCode(prefix: string, code: string): boolean {
  const parts = code.trim().toUpperCase().split("-");
  if (parts.length !== 3) return false;
  const [p, body, sig] = parts;
  if (p !== prefix.toUpperCase()) return false;
  if (body.length !== 7 || sig.length !== 5) return false;
  const expected = Buffer.from(signature(prefix, body));
  const got = Buffer.from(sig);
  if (expected.length !== got.length) return false;
  return timingSafeEqual(expected, got);
}

/** Stored instead of the full CID, so a database dump leaks no identity numbers. */
export function hashCid(cid: string): string {
  return createHmac("sha256", secret()).update(`cid:${cid.replace(/\D/g, "")}`).digest("hex");
}

export function lastFour(cid: string): string {
  const digits = cid.replace(/\D/g, "");
  return digits.length >= 4 ? digits.slice(-4) : "0000";
}

export const nu = (minor: number) =>
  "Nu " + (minor / 100).toLocaleString("en-US", { minimumFractionDigits: 0 });
