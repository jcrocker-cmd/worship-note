import type { Metadata } from "next";
import { IBM_Plex_Mono } from "next/font/google";
import AppHeader from "@/components/AppHeader";
import "./globals.css";

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Worship Note · Mark II",
  description: "Chord charts and lineups for worship teams.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${plexMono.variable} antialiased`}>
        <AppHeader />
        <main className="mx-auto w-full max-w-6xl px-5 pb-24">{children}</main>
      </body>
    </html>
  );
}
