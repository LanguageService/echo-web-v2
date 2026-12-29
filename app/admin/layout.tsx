"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  LayoutDashboard, Users, Activity, KeyRound, Webhook, Wallet, ArrowLeftRight, Menu, X, Moon, Sun, ShieldCheck, Tags, Cpu,
} from "lucide-react";
import { fetchUserProfile, type UserProfile } from "@/lib/api";
import { isPanelUser } from "@/lib/adminApi";
import ModeSwitch from "@/components/ModeSwitch";

const NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/requests", label: "Requests", icon: Activity },
  { href: "/admin/api-keys", label: "API Keys", icon: KeyRound },
  { href: "/admin/webhooks", label: "Webhooks", icon: Webhook },
  { href: "/admin/billing", label: "Billing", icon: Wallet },
  { href: "/admin/pricing", label: "Pricing", icon: Tags },
  { href: "/admin/usage", label: "Token usage", icon: Cpu },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetchUserProfile()
      .then((u) => {
        setUser(u);
        const ok = isPanelUser(u);
        setAllowed(ok);
        if (!ok) router.replace("/dashboard");
      })
      .catch(() => { setAllowed(false); router.replace("/login"); });
  }, [router]);

  if (!allowed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950 text-sm text-gray-500">
        {allowed === false ? "Redirecting…" : "Checking access…"}
      </div>
    );
  }

  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" || pathname === "/admin/" : pathname.startsWith(href));

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex">
      <aside className={`fixed z-40 inset-y-0 left-0 w-64 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex flex-col transition-transform md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="px-5 py-5 border-b border-gray-200 dark:border-gray-800 flex items-center gap-2">
          <ShieldCheck className="text-orange-500" size={22} />
          <div>
            <p className="font-bold text-gray-900 dark:text-white leading-tight">Echo Admin</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 capitalize">{(user?.user_type || "").replace("_", " ")}{user?.is_admin && user?.user_type?.toLowerCase() !== "admin" ? " · admin" : ""}</p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} onClick={() => setOpen(false)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${isActive(href)
                ? "bg-orange-50 dark:bg-orange-500/10 text-orange-500"
                : "text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"}`}>
              <Icon size={18} />{label}
            </Link>
          ))}
        </nav>
        <div className="p-3 border-t border-gray-200 dark:border-gray-800">
          <Link href="/dashboard"
            className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium">
            <ArrowLeftRight size={16} /> Back to user mode
          </Link>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} />}

      <div className="flex-1 md:ml-64 min-w-0">
        <header className="sticky top-0 z-20 bg-white/90 dark:bg-gray-900/90 backdrop-blur border-b border-gray-200 dark:border-gray-800 px-4 sm:px-6 py-3 flex items-center gap-3">
          <button type="button" className="md:hidden p-2 rounded-lg bg-orange-50 dark:bg-gray-800 text-orange-500"
            onClick={() => setOpen(!open)} aria-label="Toggle menu">
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
          <p className="text-sm text-gray-500 dark:text-gray-400 truncate">Signed in as <span className="font-medium text-gray-800 dark:text-gray-200">{user?.email}</span></p>
          <div className="ml-auto"><ModeSwitch mode="admin" /></div>
          <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} title="Toggle theme"
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500">
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </header>
        <main className="p-4 sm:p-6 lg:p-8 max-w-7xl">{children}</main>
      </div>
    </div>
  );
}
