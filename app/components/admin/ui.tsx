"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Search, TrendingDown, TrendingUp, Calendar, RefreshCw } from "lucide-react";

// ── Dates ────────────────────────────────────────────────────────────────────

export type DateRange = { from: string; to: string };

const iso = (d: Date) => {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };

export const PRESETS: { key: string; label: string; range: () => DateRange }[] = [
  { key: "today", label: "Today", range: () => ({ from: iso(new Date()), to: iso(new Date()) }) },
  { key: "7d", label: "7 days", range: () => ({ from: iso(daysAgo(6)), to: iso(new Date()) }) },
  { key: "30d", label: "30 days", range: () => ({ from: iso(daysAgo(29)), to: iso(new Date()) }) },
  { key: "90d", label: "90 days", range: () => ({ from: iso(daysAgo(89)), to: iso(new Date()) }) },
  {
    key: "month", label: "This month", range: () => {
      const now = new Date();
      return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now) };
    },
  },
  { key: "year", label: "12 months", range: () => ({ from: iso(daysAgo(364)), to: iso(new Date()) }) },
];

export function defaultRange(): DateRange { return PRESETS[2].range(); }

export function DateRangeFilter({ value, onChange }: { value: DateRange; onChange: (r: DateRange) => void }) {
  const active = PRESETS.find((p) => { const r = p.range(); return r.from === value.from && r.to === value.to; })?.key;
  const [custom, setCustom] = useState(!active);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Calendar size={16} className="text-gray-400" />
      {PRESETS.map((p) => (
        <button key={p.key} type="button" onClick={() => { setCustom(false); onChange(p.range()); }}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${active === p.key && !custom
            ? "bg-orange-500 border-orange-500 text-white"
            : "border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-orange-400"}`}>
          {p.label}
        </button>
      ))}
      <button type="button" onClick={() => setCustom(true)}
        className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${custom || !active
          ? "bg-orange-500 border-orange-500 text-white"
          : "border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-orange-400"}`}>
        Custom
      </button>
      {(custom || !active) && (
        <div className="flex items-center gap-1 text-xs">
          <input type="date" value={value.from} max={value.to} aria-label="From date"
            onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value })}
            className="px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200" />
          <span className="text-gray-400">→</span>
          <input type="date" value={value.to} min={value.from} max={iso(new Date())} aria-label="To date"
            onChange={(e) => e.target.value && onChange({ ...value, to: e.target.value })}
            className="px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200" />
        </div>
      )}
    </div>
  );
}

// ── Data loading ─────────────────────────────────────────────────────────────

/** Re-runs `load` whenever `key` changes (key = everything the request depends on); ignores stale responses. */
export function useAdminData<T>(load: () => Promise<T>, key: string) {
  const [tick, setTick] = useState(0);
  const requestKey = `${key}#${tick}`;
  const [state, setState] = useState<{ key: string | null; data: T | null; error: string | null }>(
    { key: null, data: null, error: null });

  useEffect(() => {
    let current = true;
    load()
      .then((data) => { if (current) setState({ key: requestKey, data, error: null }); })
      .catch((e: Error) => { if (current) setState((prev) => ({ key: requestKey, data: prev.data, error: e.message })); });
    return () => { current = false; };
  }, [requestKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data: state.data, error: state.error, loading: state.key !== requestKey, reload };
}

/** Debounced text input value (for search boxes). */
export function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

// ── Layout pieces ────────────────────────────────────────────────────────────

export function PageHeader({ title, subtitle, children, onRefresh, loading }: {
  title: string; subtitle?: string; children?: React.ReactNode; onRefresh?: () => void; loading?: boolean;
}) {
  return (
    <div className="space-y-4 mb-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">{title}</h1>
          {subtitle && <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{subtitle}</p>}
        </div>
        {onRefresh && (
          <button type="button" onClick={onRefresh} title="Refresh"
            className="p-2 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-orange-500">
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </button>
        )}
      </div>
      {children && <div className="flex flex-col gap-3">{children}</div>}
    </div>
  );
}

export function Card({ title, children, className = "", action }: {
  title?: string; children: React.ReactNode; className?: string; action?: React.ReactNode;
}) {
  return (
    <section className={`bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 sm:p-5 ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between mb-4">
          {title && <h2 className="font-semibold text-gray-900 dark:text-white">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatCard({ label, value, hint, change, icon }: {
  label: string; value: React.ReactNode; hint?: React.ReactNode; change?: number | null; icon?: React.ReactNode;
}) {
  return (
    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{label}</p>
        {icon && <span className="text-orange-500">{icon}</span>}
      </div>
      <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-white tabular-nums">{value}</p>
      <div className="mt-1 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 min-h-4">
        {change !== undefined && change !== null && (
          <span className={`inline-flex items-center gap-0.5 font-medium ${change >= 0 ? "text-green-600" : "text-red-500"}`}>
            {change >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{Math.abs(change)}%
          </span>
        )}
        {hint}
      </div>
    </div>
  );
}

/** Simple bar chart for a daily series; no chart library needed. */
export function BarChart({ data, series, height = 160 }: {
  data: { date: string; [k: string]: string | number }[];
  series: { key: string; label: string; color: string }[];
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => series.reduce((s, x) => s + Number(d[x.key] || 0), 0)));
  const point = hover !== null ? data[hover] : null;
  return (
    <div>
      <div className="flex items-center gap-4 mb-2 text-xs text-gray-500 dark:text-gray-400 flex-wrap">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: s.color }} />{s.label}
          </span>
        ))}
        <span className="ml-auto tabular-nums">
          {point ? `${point.date}: ${series.map((s) => `${s.label} ${point[s.key]}`).join(" · ")}` : `max ${max}/day`}
        </span>
      </div>
      <div className="flex items-end gap-[2px]" style={{ height }} onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <div key={d.date} className="flex-1 flex flex-col-reverse h-full cursor-default" onMouseEnter={() => setHover(i)}
            title={`${d.date}\n${series.map((s) => `${s.label}: ${d[s.key]}`).join("\n")}`}>
            {series.map((s) => (
              <div key={s.key} style={{ height: `${(Number(d[s.key] || 0) / max) * 100}%`, background: s.color,
                opacity: hover === null || hover === i ? 1 : 0.45 }} className="w-full rounded-[1px]" />
            ))}
          </div>
        ))}
      </div>
      {data.length > 0 && (
        <div className="flex justify-between mt-1 text-[10px] text-gray-400">
          <span>{data[0].date}</span><span>{data[data.length - 1].date}</span>
        </div>
      )}
    </div>
  );
}

/** Horizontal bars, e.g. requests per mode. */
export function HBars({ rows }: { rows: { label: string; value: number; sub?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-gray-700 dark:text-gray-200">{r.label}</span>
            <span className="tabular-nums text-gray-900 dark:text-white font-medium">
              {r.value.toLocaleString()}{r.sub && <span className="text-xs text-gray-400 font-normal ml-1">{r.sub}</span>}
            </span>
          </div>
          <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
            <div className="h-full bg-orange-500 rounded-full" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Filters & tables ─────────────────────────────────────────────────────────

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="relative flex-1 min-w-[200px] max-w-sm">
      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-800 dark:text-gray-100" />
    </label>
  );
}

export function Select({ value, onChange, options, label }: {
  value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; label: string;
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
      className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-700 dark:text-gray-200">
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function FilterBar({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

const BADGE: Record<string, string> = {
  COMPLETED: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
  delivered: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
  active: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
  paid: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
  FAILED: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
  failed: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
  inactive: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
  revoked: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
  super_admin: "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300",
  admin: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300",
  operator: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  API: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
};

export function Badge({ value, label }: { value: string; label?: string }) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${BADGE[value]
      ?? "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"}`}>
      {label ?? value.replace(/_/g, " ")}
    </span>
  );
}

export function Table({ head, children, empty, loading }: {
  head: string[]; children: React.ReactNode; empty: boolean; loading?: boolean;
}) {
  return (
    <div className="overflow-x-auto -mx-4 sm:mx-0">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-800">
            {head.map((h) => <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">{h}</th>)}
          </tr>
        </thead>
        <tbody className={`divide-y divide-gray-100 dark:divide-gray-800 ${loading ? "opacity-50" : ""}`}>{children}</tbody>
      </table>
      {empty && !loading && <p className="text-center text-sm text-gray-500 py-10">Nothing matches these filters.</p>}
    </div>
  );
}

export function Pagination({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  return (
    <div className="flex items-center justify-between pt-4 text-sm text-gray-500 dark:text-gray-400">
      <span>{total.toLocaleString()} result{total === 1 ? "" : "s"}</span>
      <div className="flex items-center gap-2">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"
          className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 disabled:opacity-40"><ChevronLeft size={16} /></button>
        <span className="tabular-nums">{page} / {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"
          className="p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 disabled:opacity-40"><ChevronRight size={16} /></button>
      </div>
    </div>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return <div role="alert" className="mb-4 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-4 py-3 text-sm text-red-600 dark:text-red-400">{message}</div>;
}

export const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleString(undefined, {
  year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
}) : "—");

export const fmtMoney = (amount?: string | number | null, currency = "CREDITS") => {
  const n = Number(amount || 0);
  const v = n.toLocaleString(undefined, { maximumFractionDigits: n < 1 ? 4 : 2 });
  return currency === "USD" ? `$${v}` : `${v} ${currency === "CREDITS" ? "credits" : currency}`;
};

export const fmtUsage = (byCurrency: Record<string, string>) => {
  const parts = Object.entries(byCurrency).map(([cur, v]) => fmtMoney(v, cur));
  return parts.length ? parts.join(" + ") : "0";
};
