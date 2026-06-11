import type { Metadata } from "next";
import { Anton, Archivo, Spline_Sans_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const display = Anton({ weight: "400", subsets: ["latin"], variable: "--font-display" });
const body = Archivo({ subsets: ["latin"], variable: "--font-body" });
const mono = Spline_Sans_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "WC26 Kalshi Board",
  description: "World Cup 2026 — live matches, Kalshi markets, model edges",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <div className="shell">
          <header className="masthead">
            <div>
              <h1 className="display">
                WC26 <span className="accent">/</span> Kalshi Board
              </h1>
              <div className="sub">104 matches · live scores · market vs model</div>
            </div>
            <nav className="nav display">
              <Link href="/">Board</Link>
              <Link href="/matches">Matches</Link>
              <Link href="/standings">Standings</Link>
              <Link href="/bot">Bot &amp; Bank</Link>
              <Link href="/reports">Reports</Link>
              <Link href="/settings">Settings</Link>
            </nav>
          </header>
          {children}
        </div>
      </body>
    </html>
  );
}
