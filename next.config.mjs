/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // The gate scanner needs the camera. Browsers only grant it on https or localhost,
  // so deploy behind TLS — a plain http:// address will silently fail at the gate.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Order and ticket links open the ticket, so never pass them on to other sites.
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
        ],
      },
      ...["/pay/:path*", "/t/:path*", "/my-tickets", "/admin", "/login"].map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      })),
      {
        // Phones keep the poster for an hour instead of asking again on every visit.
        source: "/poster.webp",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" }],
      },
      {
        source: "/gate",
        headers: [{ key: "Permissions-Policy", value: "camera=(self)" }],
      },
    ];
  },
};
export default nextConfig;
