"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "DASHBOARD" },
  { href: "/songs", label: "SONGS" },
  { href: "/lineups", label: "LINEUPS" },
  { href: "/team", label: "TEAM" },
];

export default function AppHeader() {
  const pathname = usePathname();

  return (
    <header className="mx-auto w-full max-w-6xl px-5 pt-6 pb-7">
      <div className="bp-frame flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <Link
          href="/"
          className="text-bp-accent text-[12px] font-semibold tracking-[0.24em]"
        >
          WORSHIP_NOTE
        </Link>

        <nav className="flex items-center gap-1">
          {NAV.map((item) => {
            // "/" would prefix-match everything, so it has to be exact.
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-1.5 text-[11px] font-semibold tracking-[0.18em] transition-colors ${
                  active
                    ? "text-bp-accent border-bp-accent border-b"
                    : "text-bp-muted hover:text-bp-text border-b border-transparent"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <span className="text-bp-accent-dim text-[9px] tracking-[0.18em]">
          REV. MK-I
        </span>
      </div>
    </header>
  );
}
