"use client";

import { useState } from "react";
import Link from "next/link";
import { Users, Activity, KeyRound, Webhook, Wallet, AlertTriangle, CheckCircle2 } from "lucide-react";
import { adminApi, MODES } from "@/lib/adminApi";
import {
  BarChart, Card, DateRangeFilter, ErrorNote, HBars, PageHeader, StatCard, defaultRange, fmtMoney, fmtUsage, useAdminData,
} from "@/components/admin/ui";

export default function AdminOverviewPage() {
  const [range, setRange] = useState(defaultRange());
  const { data, error, loading, reload } = useAdminData(() => adminApi.overview(range), `${range.from}|${range.to}`);
  const n = (v?: number | null) => (v ?? 0).toLocaleString();

  return (
    <div>
      <PageHeader title="Overview" subtitle="Key numbers across users, requests, API keys, webhooks and billing."
        onRefresh={reload} loading={loading}>
        <DateRangeFilter value={range} onChange={setRange} />
      </PageHeader>
      <ErrorNote message={error} />

      {data && (
        <div className={`space-y-6 ${loading ? "opacity-60" : ""}`}>
          {/* Headline numbers */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Requests" icon={<Activity size={18} />} value={n(data.requests.total)}
              change={data.change.requests} hint="vs previous period" />
            <StatCard label="Success rate" icon={<CheckCircle2 size={18} />}
              value={data.requests.success_rate === null ? "—" : `${data.requests.success_rate}%`}
              hint={`${n(data.requests.failed)} failed · ${n(data.requests.pending)} in progress`} />
            <StatCard label="Active users" icon={<Users size={18} />} value={n(data.users.active)}
              change={data.change.active_users} hint={`${n(data.users.new)} new sign-ups`} />
            <StatCard label="Paid top-ups" icon={<Wallet size={18} />} value={fmtMoney(data.billing.topups_total)}
              change={data.change.topups} hint={`${n(data.billing.topups_count)} payments · ${n(data.billing.paying_users)} payers`} />
          </div>

          <Card title="Daily activity">
            <BarChart data={data.series.map((d) => ({ ...d, requests_ui: d.requests - d.api_requests }))} series={[
              { key: "api_requests", label: "API requests", color: "#3b82f6" },
              { key: "requests_ui", label: "App requests", color: "#f97316" },
            ]} />
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card title="Requests by mode" className="lg:col-span-2"
              action={<Link href="/admin/requests" className="text-xs text-orange-500 hover:underline">View requests</Link>}>
              <HBars rows={MODES.map((m) => {
                const c = data.requests.by_mode[m.value];
                const avg = data.requests.avg_processing_seconds[m.value];
                return {
                  label: m.label, value: c.total,
                  sub: `${c.failed ? `${c.failed} failed` : "0 failed"}${avg ? ` · avg ${avg}s` : ""}`,
                };
              })} />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-4">
                App {n(data.requests.by_channel.UI)} · Developer API {n(data.requests.by_channel.API)}
              </p>
            </Card>

            <Card title="Top users" action={<Link href="/admin/users?ordering=most_requests" className="text-xs text-orange-500 hover:underline">All users</Link>}>
              {data.top_users.length === 0 ? <p className="text-sm text-gray-500">No activity in this period.</p> : (
                <ol className="space-y-3">
                  {data.top_users.map((u, i) => (
                    <li key={u.id} className="flex items-center gap-3 text-sm">
                      <span className="w-6 h-6 rounded-full bg-orange-50 dark:bg-orange-500/10 text-orange-500 text-xs font-bold flex items-center justify-center">{i + 1}</span>
                      <Link href={`/admin/users?user=${u.id}`} className="flex-1 min-w-0 truncate text-gray-800 dark:text-gray-200 hover:text-orange-500">{u.email}</Link>
                      <span className="tabular-nums font-medium text-gray-900 dark:text-white">{n(u.requests)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>

          {/* Module summaries */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <ModuleCard href="/admin/users" title="Users" icon={<Users size={18} />} rows={[
              ["Total", n(data.users.total)], ["New in period", n(data.users.new)],
              ["Verified", n(data.users.verified)], ["Deactivated", n(data.users.inactive)], ["Staff", n(data.users.admins)],
            ]} />
            <ModuleCard href="/admin/api-keys" title="API keys" icon={<KeyRound size={18} />} rows={[
              ["Keys", `${n(data.api_keys.active)} active / ${n(data.api_keys.total)}`],
              ["New in period", n(data.api_keys.new)], ["Developers", n(data.api_keys.developers)],
              ["API requests", n(data.api_keys.api_requests)],
            ]} />
            <ModuleCard href="/admin/webhooks" title="Webhooks" icon={<Webhook size={18} />} warn={data.webhooks.failed > 0} rows={[
              ["Endpoints", `${n(data.webhooks.active_endpoints)} active / ${n(data.webhooks.endpoints)}`],
              ["Deliveries", n(data.webhooks.jobs)], ["Failed", n(data.webhooks.failed)],
              ["Delivery rate", data.webhooks.delivery_rate === null ? "—" : `${data.webhooks.delivery_rate}%`],
            ]} />
            <ModuleCard href="/admin/billing" title="Billing" icon={<Wallet size={18} />} rows={[
              ["Paid top-ups", fmtMoney(data.billing.topups_total)],
              ["Usage charged", fmtUsage(data.billing.usage_charged)],
              ["Free sign-up credits", fmtMoney(data.billing.signup_credits)],
              ["Admin credits", fmtMoney(data.billing.admin_credits)],
              ["Balances held", fmtMoney(data.billing.wallet_balance_outstanding)],
            ]} />
          </div>
        </div>
      )}
    </div>
  );
}

function ModuleCard({ href, title, icon, rows, warn }: {
  href: string; title: string; icon: React.ReactNode; rows: [string, string][]; warn?: boolean;
}) {
  return (
    <Link href={href} className="block bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 hover:border-orange-400 transition-colors">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-orange-500">{icon}</span>
        <h3 className="font-semibold text-gray-900 dark:text-white">{title}</h3>
        {warn && <AlertTriangle size={16} className="ml-auto text-red-500" aria-label="Needs attention" />}
      </div>
      <dl className="space-y-1.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2">
            <dt className="text-gray-500 dark:text-gray-400">{k}</dt>
            <dd className="font-medium text-gray-900 dark:text-white tabular-nums text-right">{v}</dd>
          </div>
        ))}
      </dl>
    </Link>
  );
}
