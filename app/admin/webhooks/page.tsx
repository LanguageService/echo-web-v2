"use client";

import { useState } from "react";
import { adminApi } from "@/lib/adminApi";
import {
  Badge, Card, DateRangeFilter, ErrorNote, FilterBar, PageHeader, Pagination, SearchBox, Select, StatCard, Table,
  defaultRange, fmtDate, useAdminData, useDebounced,
} from "@/components/admin/ui";

const KIND: Record<string, string> = { t2t: "Text/document", s2s: "Voice", s2t: "Speech to text", t2s: "Text to speech" };

export default function AdminWebhooksPage() {
  const [range, setRange] = useState(defaultRange());
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const params = { ...range, status, search: q, page };
  const { data, error, loading, reload } = useAdminData(() => adminApi.webhooks(params), JSON.stringify(params));
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const s = data?.summary;

  return (
    <div>
      <PageHeader title="Webhooks" subtitle="Signed callbacks sent to developers when an API job finishes. Failed deliveries are retried 5 times."
        onRefresh={reload} loading={loading}>
        <DateRangeFilter value={range} onChange={reset(setRange)} />
        <FilterBar>
          <SearchBox value={search} onChange={reset(setSearch)} placeholder="Key, owner email, URL or translation ID" />
          <Select label="Status" value={status} onChange={reset(setStatus)} options={[
            { value: "", label: "Any result" }, { value: "delivered", label: "Delivered" },
            { value: "failed", label: "Failed" }, { value: "pending", label: "Pending" }]} />
        </FilterBar>
      </PageHeader>
      <ErrorNote message={error} />

      {s && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Deliveries" value={s.jobs.toLocaleString()} hint={`${s.pending} pending`} />
          <StatCard label="Delivery rate" value={s.delivery_rate === null ? "—" : `${s.delivery_rate}%`} />
          <StatCard label="Failed" value={s.failed.toLocaleString()} />
          <StatCard label="Endpoints" value={`${s.active_endpoints} / ${s.endpoints}`} hint="active / registered" />
        </div>
      )}

      <Card>
        <Table head={["When", "Key", "Job", "Result", "Attempts", "Responses"]} empty={!data?.results.length} loading={loading}>
          {data?.results.map((w) => (
            <tr key={w.id}>
              <td className="px-3 py-3 whitespace-nowrap text-gray-500">{fmtDate(w.created_at)}</td>
              <td className="px-3 py-3">
                <p className="font-medium text-gray-900 dark:text-white">{w.key_name}</p>
                <p className="text-xs text-gray-500">{w.owner_email}</p>
              </td>
              <td className="px-3 py-3">
                <p className="text-gray-700 dark:text-gray-300">{KIND[w.kind] ?? w.kind}{w.event ? ` · ${w.event}` : ""}</p>
                <p className="text-[10px] text-gray-400 font-mono">{w.translation_id}</p>
              </td>
              <td className="px-3 py-3"><Badge value={w.status} /></td>
              <td className="px-3 py-3 tabular-nums">{w.attempts}</td>
              <td className="px-3 py-3 text-xs max-w-sm">
                {Object.entries(w.results).length === 0 ? <span className="text-gray-400">—</span> :
                  Object.entries(w.results).map(([url, res]) => (
                    <p key={url} className="truncate" title={`${url}: ${res}`}>
                      <span className={typeof res === "number" && res < 300 ? "text-green-600" : "text-red-500"}>{String(res)}</span>
                      <span className="text-gray-500"> {url}</span>
                    </p>
                  ))}
              </td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </Card>
    </div>
  );
}
