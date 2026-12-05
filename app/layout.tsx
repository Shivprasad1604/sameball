import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  weight: ["600", "800"],
  display: "swap",
});
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  weight: ["500", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "SAME BALL · Every fan. Every ball. Their own moment.",
  description:
    "A concept second-screen for live cricket: spoiler-safe chat synced to your own screen, ad-gap recaps, audio description and a stadium mode. Simulated match, demo data.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B0B12",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${bricolage.variable} ${inter.variable} ${jetbrains.variable}`}>
      <body>
        <div className="bg-live" aria-hidden="true">
          <div className="blob" style={{ background: "var(--lime)", top: "-20%", left: "-25%" }} />
          <div
            className="blob"
            style={{
              background: "var(--pink)",
              bottom: "-25%",
              right: "-20%",
              animationDelay: "-9s",
            }}
          />
          <div
            className="blob"
            style={{ background: "var(--blue)", top: "30%", left: "40%", animationDelay: "-17s" }}
          />
          <div className="grain" />
        </div>
        {children}
      </body>
    </html>
  );
}
