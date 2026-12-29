"use client";

import Link from "next/link";
import { ShieldCheck, User } from "lucide-react";

/** User mode / Admin mode toggle, shown only to people with admin access. */
export default function ModeSwitch({ mode }: { mode: "user" | "admin" }) {
  const item = (target: "user" | "admin", href: string, label: string, Icon: typeof User) => {
    const active = mode === target;
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${active
          ? "bg-orange-500 text-white shadow-sm"
          : "text-gray-600 dark:text-gray-300 hover:text-orange-500"}`}
      >
        <Icon size={14} /> <span className="hidden sm:inline">{label}</span>
      </Link>
    );
  };
  return (
    <div className="flex items-center gap-1 p-1 rounded-full bg-gray-100 dark:bg-gray-800 shrink-0" role="group" aria-label="Switch mode">
      {item("user", "/dashboard", "User mode", User)}
      {item("admin", "/admin", "Admin mode", ShieldCheck)}
    </div>
  );
}
