"use client";

import { useState } from "react";
import { adminApi, modeLabel } from "@/lib/adminApi";
import {
  Badge, Card, DateRangeFilter, ErrorNote, FilterBar, PageHeader, Pagination, SearchBox, Select, StatCard, Table,
  defaultRange, fmtDate, fmtMoney, fmtUsage, useAdminData, useDebounced,
} from "@/components/admin/ui";

const SOURCE_LABEL: Record<string, string> = { paid: "Paid", signup_bonus: "Sign-up bonus", admin: "Admin credit" };

export default function AdminBillingPage() {
  const [range, setRange] = useState(defaultRange());
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const params = { ...range, source, search: q, page };
  const { data, error, loading, reload } = useAdminData(() => adminApi.billing(params), JSON.stringify(params));
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const s = data?.summary;

  return (
    <div>
      <PageHeader title="Billing" subtitle="Wallet top-ups and what translations charged. App usage is in credits; developer API usage in USD."
        onRefresh={reload} loading={loading}>
        <DateRangeFilter value={range} onChange={reset(setRange)} />
        <FilterBar>
          <SearchBox value={search} onChange={reset(setSearch)} placeholder="User email" />
          <Select label="Source" value={source} onChange={reset(setSource)} options={[
            { value: "", label: "All credits" }, { value: "paid", label: "Paid top-ups" },
            { value: "signup_bonus", label: "Sign-up bonuses" }, { value: "admin", label: "Admin credits" }]} />
        </FilterBar>
      </PageHeader>
      <ErrorNote message={error} />

      {s && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Paid top-ups" value={fmtMoney(s.topups_total)} hint={`${s.topups_count} payments · ${s.paying_users} payers`} />
          <StatCard label="Usage charged" value={fmtUsage(s.usage_charged)} />
          <StatCard label="Free credits given" value={fmtMoney(Number(s.signup_credits) + Number(s.admin_credits))}
            hint={`${fmtMoney(s.signup_credits)} sign-up · ${fmtMoney(s.admin_credits)} admin`} />
          <StatCard label="Balances held" value={fmtMoney(s.wallet_balance_outstanding)} hint="all wallets, now" />
        </div>
      )}

      {data && Object.keys(data.usage_by_mode).length > 0 && (
        <Card title="Charged by mode" className="mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            {Object.entries(data.usage_by_mode).map(([mode, byCur]) => (
              <div key={mode} className="flex justify-between gap-2 border border-gray-100 dark:border-gray-800 rounded-xl px-3 py-2">
                <span className="text-gray-600 dark:text-gray-300">{modeLabel(mode)}</span>
                <span className="font-medium text-gray-900 dark:text-white tabular-nums text-right">
                  {Object.entries(byCur).map(([cur, v]) => `${fmtMoney(v.amount, cur)} (${v.requests})`).join(" + ")}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card title="Wallet transactions">
        <Table head={["When", "User", "Source", "Amount", "Notes"]} empty={!data?.results.length} loading={loading}>
          {data?.results.map((t) => (
            <tr key={t.id}>
              <td className="px-3 py-3 whitespace-nowrap text-gray-500">{fmtDate(t.created)}</td>
              <td className="px-3 py-3 text-gray-800 dark:text-gray-200">{t.user_email}</td>
              <td className="px-3 py-3"><Badge value={t.source} label={SOURCE_LABEL[t.source] ?? t.source} /></td>
              <td className={`px-3 py-3 tabular-nums font-medium ${t.flow === "DEBIT" ? "text-red-500" : "text-gray-900 dark:text-white"}`}>
                {t.flow === "DEBIT" ? "−" : "+"}{fmtMoney(t.amount)}
              </td>
              <td className="px-3 py-3 text-gray-500 max-w-xs truncate" title={t.notes}>{t.notes || "—"}{t.created_by ? ` (${t.created_by})` : ""}</td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </Card>
    </div>
  );
}
