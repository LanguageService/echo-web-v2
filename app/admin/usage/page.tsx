"use client";

import { useState } from "react";
import { adminApi, TRANSLATION_TYPES, typeLabel } from "@/lib/adminApi";
import {
  Badge, Card, DateRangeFilter, ErrorNote, FilterBar, PageHeader, Pagination, SearchBox, Select, StatCard, Table,
  defaultRange, fmtDate, fmtMoney, useAdminData, useDebounced,
} from "@/components/admin/ui";

const METHOD_LABEL: Record<string, string> = { UNIT: "unit price", TOKEN: "tokens", "": "not charged" };

export default function AdminUsagePage() {
  const [range, setRange] = useState(defaultRange());
  const [type, setType] = useState("");
  const [channel, setChannel] = useState("");
  const [method, setMethod] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const params = { ...range, type, channel, method, search: q, page };
  const { data, error, loading, reload } = useAdminData(() => adminApi.usage(params), JSON.stringify(params));
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  return (
    <div>
      <PageHeader title="Token usage" subtitle="Every request's AI tokens, what it cost us and what the user was charged."
        onRefresh={reload} loading={loading}>
        <DateRangeFilter value={range} onChange={reset(setRange)} />
        <FilterBar>
          <SearchBox value={search} onChange={reset(setSearch)} placeholder="Email, translation id or model" />
          <Select label="Mode" value={type} onChange={reset(setType)}
            options={[{ value: "", label: "All modes" }, ...TRANSLATION_TYPES]} />
          <Select label="Channel" value={channel} onChange={reset(setChannel)} options={[
            { value: "", label: "App + API" }, { value: "UI", label: "App" }, { value: "API", label: "API" }]} />
          <Select label="Charged by" value={method} onChange={reset(setMethod)} options={[
            { value: "", label: "Any charge" }, { value: "TOKEN", label: "Tokens" }, { value: "UNIT", label: "Unit price" },
            { value: "none", label: "Not charged" }]} />
        </FilterBar>
      </PageHeader>
      <ErrorNote message={error} />

      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
          <StatCard label="Requests" value={data.totals.requests.toLocaleString()} />
          <StatCard label="Tokens" value={data.totals.tokens.toLocaleString()} />
          <StatCard label="AI cost" value={fmtMoney(data.totals.provider_cost_usd, "USD")} />
        </div>
      )}

      <Card>
        <Table loading={loading} empty={!!data && data.results.length === 0}
          head={["Date", "Mode", "User", "Model", "Input", "Output", "AI cost", "Charged"]}>
          {data?.results.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="px-3 py-3 whitespace-nowrap text-gray-500">{fmtDate(r.date)}</td>
              <td className="px-3 py-3 whitespace-nowrap">
                <span className="text-gray-800 dark:text-gray-200">{typeLabel(r.type)}</span>{" "}
                {r.channel === "API" && <Badge value="API" />}
                {r.reference && <span className="block text-[11px] text-gray-400 font-mono">{r.reference.slice(0, 8)}</span>}
              </td>
              <td className="px-3 py-3 text-gray-700 dark:text-gray-300">{r.user?.email ?? <span className="text-gray-400">anonymous</span>}</td>
              <td className="px-3 py-3 text-xs text-gray-600 dark:text-gray-400 max-w-[14rem] break-words">
                {r.models || "—"}{!r.priced && <span className="block text-amber-600">no rate</span>}
              </td>
              <td className="px-3 py-3 tabular-nums whitespace-nowrap">
                {r.input_tokens.toLocaleString()}
                {r.input_audio_tokens > 0 && <span className="block text-[11px] text-gray-400">+{r.input_audio_tokens.toLocaleString()} audio</span>}
              </td>
              <td className="px-3 py-3 tabular-nums whitespace-nowrap">
                {r.output_tokens.toLocaleString()}
                {r.output_audio_tokens > 0 && <span className="block text-[11px] text-gray-400">+{r.output_audio_tokens.toLocaleString()} audio</span>}
              </td>
              <td className="px-3 py-3 tabular-nums whitespace-nowrap">{fmtMoney(r.provider_cost_usd, "USD")}</td>
              <td className="px-3 py-3 tabular-nums whitespace-nowrap">
                {r.currency === "FREE" ? "free (staff)" : fmtMoney(r.charged, r.currency || "CREDITS")}
                <span className="block text-[11px] text-gray-400">{METHOD_LABEL[r.billing_method] ?? r.billing_method}</span>
              </td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </Card>
    </div>
  );
}
