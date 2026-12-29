"use client";

import { useEffect, useState } from "react";
import { fetchUserProfile } from "@/lib/api";
import { adminApi, canManage as mayManage } from "@/lib/adminApi";
import {
  Badge, Card, DateRangeFilter, ErrorNote, FilterBar, PageHeader, Pagination, SearchBox, Select, StatCard, Table,
  defaultRange, fmtDate, useAdminData, useDebounced,
} from "@/components/admin/ui";

export default function AdminApiKeysPage() {
  const [range, setRange] = useState(defaultRange());
  const [search, setSearch] = useState("");
  const [active, setActive] = useState("");
  const [createdInRange, setCreatedInRange] = useState(false);
  const [page, setPage] = useState(1);
  const [canManage, setCanManage] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const q = useDebounced(search);
  const params = { ...range, search: q, is_active: active, created: createdInRange ? "range" : "", page };
  const { data, error, loading, reload } = useAdminData(() => adminApi.apiKeys(params), JSON.stringify(params));
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  useEffect(() => {
    fetchUserProfile().then((u) => setCanManage(mayManage(u))).catch(() => {});
  }, []);

  const toggle = async (id: number, next: boolean, name: string) => {
    if (!next && !window.confirm(`Revoke "${name}"? Apps using this key will stop working immediately.`)) return;
    setBusy(id);
    try { await adminApi.updateApiKey(id, next); reload(); }
    catch (e) { window.alert((e as Error).message); }
    finally { setBusy(null); }
  };

  const s = data?.summary;
  return (
    <div>
      <PageHeader title="API keys" subtitle="Developer keys. Request counts are the key owner's API requests in the period."
        onRefresh={reload} loading={loading}>
        <DateRangeFilter value={range} onChange={reset(setRange)} />
        <FilterBar>
          <SearchBox value={search} onChange={reset(setSearch)} placeholder="Key name, owner email or client ID" />
          <Select label="Status" value={active} onChange={reset(setActive)} options={[
            { value: "", label: "Active and revoked" }, { value: "true", label: "Active" }, { value: "false", label: "Revoked" }]} />
          <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
            <input type="checkbox" checked={createdInRange} className="accent-orange-500"
              onChange={(e) => { setCreatedInRange(e.target.checked); setPage(1); }} /> Created in period
          </label>
        </FilterBar>
      </PageHeader>
      <ErrorNote message={error} />

      {s && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Active keys" value={`${s.active} / ${s.total}`} />
          <StatCard label="New in period" value={s.new} />
          <StatCard label="Developers" value={s.developers} />
          <StatCard label="API requests" value={s.api_requests.toLocaleString()} />
        </div>
      )}

      <Card>
        <Table head={["Key", "Owner", "Status", "API requests", "Webhooks", "Created", ""]} empty={!data?.results.length} loading={loading}>
          {data?.results.map((k) => (
            <tr key={k.id}>
              <td className="px-3 py-3">
                <p className="font-medium text-gray-900 dark:text-white">{k.name}</p>
                <code className="text-xs text-gray-500">{k.client_id}</code>
              </td>
              <td className="px-3 py-3 text-gray-700 dark:text-gray-300">{k.owner_email}</td>
              <td className="px-3 py-3"><Badge value={k.is_active ? "active" : "revoked"} /></td>
              <td className="px-3 py-3 tabular-nums">{k.owner_api_requests.toLocaleString()}</td>
              <td className="px-3 py-3 tabular-nums">{k.webhooks}</td>
              <td className="px-3 py-3 whitespace-nowrap text-gray-500">{fmtDate(k.created_at)}</td>
              <td className="px-3 py-3 text-right">
                {canManage && (
                  <button type="button" disabled={busy === k.id} onClick={() => toggle(k.id, !k.is_active, k.name)}
                    className={`text-xs font-medium px-3 py-1.5 rounded-lg border ${k.is_active
                      ? "border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                      : "border-green-300 text-green-700 hover:bg-green-50 dark:hover:bg-green-900/20"}`}>
                    {k.is_active ? "Revoke" : "Restore"}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </Card>
    </div>
  );
}
