import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Druk Tickets",
  description: "Buy tickets and get a QR ticket on your phone.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
