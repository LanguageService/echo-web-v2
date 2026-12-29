"use client";

import { useState } from "react";
import { adminApi, MODES } from "@/lib/adminApi";
import {
  Badge, Card, DateRangeFilter, ErrorNote, FilterBar, PageHeader, Pagination, SearchBox, Select, Table,
  defaultRange, fmtDate, fmtMoney, useAdminData, useDebounced,
} from "@/components/admin/ui";

export default function AdminRequestsPage() {
  const [range, setRange] = useState(defaultRange());
  const [mode, setMode] = useState("");
  const [status, setStatus] = useState("");
  const [channel, setChannel] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const params = { ...range, mode, status, channel, search: q, page };
  const { data, error, loading, reload } = useAdminData(() => adminApi.requests(params), JSON.stringify(params));
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  return (
    <div>
      <PageHeader title="Requests" subtitle="Every translation across text, documents, voice, speech, image and the developer API."
        onRefresh={reload} loading={loading}>
        <DateRangeFilter value={range} onChange={reset(setRange)} />
        <FilterBar>
          <SearchBox value={search} onChange={reset(setSearch)} placeholder="User email or request ID" />
          <Select label="Mode" value={mode} onChange={reset(setMode)}
            options={[{ value: "", label: "All modes" }, ...MODES.map((m) => ({ value: m.value, label: m.label }))]} />
          <Select label="Status" value={status} onChange={reset(setStatus)} options={[
            { value: "", label: "Any status" }, { value: "COMPLETED", label: "Completed" }, { value: "FAILED", label: "Failed" },
            { value: "PROCESSING", label: "Processing" }, { value: "PENDING", label: "Pending" }]} />
          <Select label="Channel" value={channel} onChange={reset(setChannel)} options={[
            { value: "", label: "App + API" }, { value: "UI", label: "App" }, { value: "API", label: "Developer API" }]} />
        </FilterBar>
      </PageHeader>
      <ErrorNote message={error} />

      {data && (
        <div className="flex flex-wrap gap-2 mb-4">
          {MODES.filter((m) => m.value in data.counts_by_mode).map((m) => (
            <button key={m.value} type="button" onClick={() => reset(setMode)(mode === m.value ? "" : m.value)}
              className={`px-3 py-1.5 rounded-full text-xs border ${mode === m.value
                ? "bg-orange-500 border-orange-500 text-white"
                : "border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300"}`}>
              {m.label} <span className="tabular-nums font-semibold">{data.counts_by_mode[m.value].toLocaleString()}</span>
            </button>
          ))}
        </div>
      )}

      <Card>
        <Table head={["When", "User", "Mode", "Languages", "Status", "Details", "Cost", "Time"]}
          empty={!data?.results.length} loading={loading}>
          {data?.results.map((r) => (
            <tr key={`${r.mode}-${r.id}`}>
              <td className="px-3 py-3 whitespace-nowrap text-gray-500">{fmtDate(r.date_created)}</td>
              <td className="px-3 py-3 text-gray-800 dark:text-gray-200">{r.user_email || "anonymous"}</td>
              <td className="px-3 py-3 space-x-1 whitespace-nowrap">
                <Badge value={r.mode} label={r.mode_label} />{r.channel === "API" && <Badge value="API" />}
              </td>
              <td className="px-3 py-3 whitespace-nowrap text-gray-500">{r.original_language} → {r.target_language}</td>
              <td className="px-3 py-3"><Badge value={r.status} /></td>
              <td className="px-3 py-3 max-w-xs">
                <p className={`truncate ${r.error_message ? "text-red-500" : "text-gray-600 dark:text-gray-300"}`}
                  title={r.error_message || r.preview}>{r.error_message || r.preview || "—"}</p>
                <p className="text-[10px] text-gray-400 font-mono truncate">{r.id}</p>
              </td>
              <td className="px-3 py-3 whitespace-nowrap tabular-nums">{Number(r.cost) ? fmtMoney(r.cost, r.currency) : "—"}</td>
              <td className="px-3 py-3 whitespace-nowrap tabular-nums text-gray-500">{r.processing_seconds ? `${r.processing_seconds}s` : "—"}</td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </Card>
    </div>
  );
}
