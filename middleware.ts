import { NextResponse, type NextRequest } from "next/server";

/** Every form here is tiny, so refuse huge uploads before they are read into memory. */
export function middleware(req: NextRequest) {
  if (Number(req.headers.get("content-length") ?? 0) > 10_000) {
    return NextResponse.json({ error: "Too much data." }, { status: 413 });
  }
  return NextResponse.next();
}
export const config = { matcher: "/api/:path*" };
