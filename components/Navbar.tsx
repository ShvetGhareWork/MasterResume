"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", label: "Tailor Studio" },
  { href: "/resume", label: "Master Resume" },
  { href: "/preview", label: "PDF Preview" },
];

export default function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold tracking-tight text-white shadow-sm transition group-hover:bg-indigo-600">
            RA
          </div>
          <div>
            <span className="block text-sm font-semibold tracking-tight text-slate-900">
              ResAgent
            </span>
            <span className="hidden text-[11px] text-slate-500 sm:block">
              Verified ATS Resume Studio
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100/70 p-1">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
