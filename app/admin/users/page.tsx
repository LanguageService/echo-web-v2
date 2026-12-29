"use client";

import { useEffect, useState } from "react";
import { X, ShieldCheck, UserX, UserCheck, KeyRound } from "lucide-react";
import { fetchUserProfile } from "@/lib/api";
import { adminApi, MODES, canManage } from "@/lib/adminApi";
import {
  Badge, Card, DateRangeFilter, ErrorNote, FilterBar, HBars, PageHeader, Pagination, SearchBox, Select, Table,
  defaultRange, fmtDate, fmtMoney, fmtUsage, useAdminData, useDebounced, type DateRange,
} from "@/components/admin/ui";

const urlParam = (name: string) =>
  typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(name);

const ROLE_OPTIONS = [
  { value: "", label: "All roles" }, { value: "customer", label: "Customers" }, { value: "staff", label: "All staff" },
  { value: "admin", label: "Admins" }, { value: "operator", label: "Operators" }, { value: "super_admin", label: "Super admins" },
];
const ORDERING = [
  { value: "newest", label: "Newest first" }, { value: "most_requests", label: "Most requests" },
  { value: "last_login", label: "Last login" }, { value: "oldest", label: "Oldest first" }, { value: "email", label: "Email A–Z" },
];

export default function AdminUsersPage() {
  const [range, setRange] = useState(defaultRange());
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [active, setActive] = useState("");
  const [verified, setVerified] = useState("");
  const [adminOnly, setAdminOnly] = useState("");
  const [joinedInRange, setJoinedInRange] = useState(false);
  // Deep links from the overview: /admin/users?ordering=most_requests or ?user=<id>
  // (this page only renders in the browser, after the admin access check)
  const [ordering, setOrdering] = useState(() => urlParam("ordering") || "newest");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<number | null>(() => (urlParam("user") ? Number(urlParam("user")) : null));
  const [me, setMe] = useState<{ id: number; role: string; manager: boolean } | null>(null);
  const q = useDebounced(search);

  useEffect(() => {
    fetchUserProfile().then((u) => setMe({ id: u.id, role: (u.user_type || "").toLowerCase(), manager: canManage(u) })).catch(() => {});
  }, []);

  const params = {
    ...range, search: q, role, is_active: active, is_verified: verified, is_admin: adminOnly,
    joined: joinedInRange ? "range" : "", ordering, page,
  };
  const { data, error, loading, reload } = useAdminData(() => adminApi.users(params), JSON.stringify(params));
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  return (
    <div>
      <PageHeader title="Users" subtitle="Everyone with an account. Request counts cover the selected period."
        onRefresh={reload} loading={loading}>
        <DateRangeFilter value={range} onChange={reset(setRange)} />
        <FilterBar>
          <SearchBox value={search} onChange={reset(setSearch)} placeholder="Search email or name" />
          <Select label="Role" value={role} onChange={reset(setRole)} options={ROLE_OPTIONS} />
          <Select label="Status" value={active} onChange={reset(setActive)} options={[
            { value: "", label: "Any status" }, { value: "true", label: "Active" }, { value: "false", label: "Deactivated" }]} />
          <Select label="Admin access" value={adminOnly} onChange={reset(setAdminOnly)} options={[
            { value: "", label: "Any access" }, { value: "true", label: "Admin panel access" }, { value: "false", label: "No admin access" }]} />
          <Select label="Verified" value={verified} onChange={reset(setVerified)} options={[
            { value: "", label: "Verified or not" }, { value: "true", label: "Verified" }, { value: "false", label: "Not verified" }]} />
          <Select label="Sort" value={ordering} onChange={reset(setOrdering)} options={ORDERING} />
          <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
            <input type="checkbox" checked={joinedInRange} onChange={(e) => { setJoinedInRange(e.target.checked); setPage(1); }}
              className="accent-orange-500" /> Joined in period
          </label>
        </FilterBar>
      </PageHeader>
      <ErrorNote message={error} />

      <Card>
        <Table head={["User", "Role", "Status", "Requests", "Balance", "API keys", "Joined", "Last login"]}
          empty={!data?.results.length} loading={loading}>
          {data?.results.map((u) => (
            <tr key={u.id} onClick={() => setOpenId(u.id)} className="cursor-pointer hover:bg-orange-50/50 dark:hover:bg-gray-800/60">
              <td className="px-3 py-3">
                <p className="font-medium text-gray-900 dark:text-white">{u.name || "—"}</p>
                <p className="text-xs text-gray-500">{u.email}</p>
              </td>
              <td className="px-3 py-3 space-x-1 whitespace-nowrap">
                <Badge value={u.user_type} />{u.is_admin && <Badge value="admin" label="admin access" />}
              </td>
              <td className="px-3 py-3 space-x-1">
                <Badge value={u.is_active ? "active" : "inactive"} />
                {!u.is_verified && <Badge value="unverified" />}
              </td>
              <td className="px-3 py-3 tabular-nums font-medium">{u.requests.toLocaleString()}</td>
              <td className="px-3 py-3 tabular-nums">{fmtMoney(u.balance)}</td>
              <td className="px-3 py-3 tabular-nums">{u.api_keys}</td>
              <td className="px-3 py-3 whitespace-nowrap text-gray-500">{fmtDate(u.date_created)}</td>
              <td className="px-3 py-3 whitespace-nowrap text-gray-500">{fmtDate(u.last_login)}</td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </Card>

      {openId !== null && (
        <UserDrawer id={openId} range={range} me={me} onClose={() => setOpenId(null)} onChanged={reload} />
      )}
    </div>
  );
}

function UserDrawer({ id, range: initialRange, me, onClose, onChanged }: {
  id: number; range: DateRange; me: { id: number; role: string; manager: boolean } | null; onClose: () => void; onChanged: () => void;
}) {
  const [range, setRange] = useState(initialRange);
  const { data, error, loading, reload } = useAdminData(() => adminApi.user(id, range), `${id}|${range.from}|${range.to}`);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [role, setRole] = useState("");

  useEffect(() => { if (data) setRole(data.user.user_type); }, [data]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const allowed = !!me && me.manager && me.id !== id
    && (data?.user.user_type !== "super_admin" || me.role === "super_admin");
  const roleChoices = [
    { value: "customer", label: "Customer" }, { value: "admin", label: "Admin" },
    ...(me?.role === "super_admin" ? [{ value: "operator", label: "Operator" }, { value: "super_admin", label: "Super admin" }] : []),
  ];

  const save = async (body: { user_type?: string; is_admin?: boolean; is_active?: boolean }, done: string) => {
    setSaving(true);
    setNotice(null);
    try {
      await adminApi.updateUser(id, body);
      setNotice(done);
      reload();
      onChanged();
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const u = data?.user;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-2xl h-full overflow-y-auto bg-gray-50 dark:bg-gray-950 shadow-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white truncate">{u?.name || u?.email || "Loading…"}</h2>
            {u && <p className="text-sm text-gray-500 truncate">{u.email}</p>}
            {u && (
              <div className="flex flex-wrap gap-1 mt-2">
                <Badge value={u.user_type} />
                {u.is_admin && <Badge value="admin" label="admin access" />}
                <Badge value={u.is_active ? "active" : "inactive"} />
                {u.is_verified ? <Badge value="verified" /> : <Badge value="unverified" />}
                {!u.has_password && <Badge value="google_only" label="Google sign-in" />}
              </div>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-800"><X size={18} /></button>
        </div>

        <DateRangeFilter value={range} onChange={setRange} />
        <ErrorNote message={error} />

        {data && u && (
          <div className={`space-y-5 ${loading ? "opacity-60" : ""}`}>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Mini label="Requests (period)" value={data.requests_total.range.toLocaleString()} />
              <Mini label="All time" value={data.requests_total.all_time.toLocaleString()} />
              <Mini label="Balance" value={fmtMoney(data.billing.balance)} />
              <Mini label="Last activity" value={u.last_activity ? fmtDate(u.last_activity) : "—"} small />
            </div>

            <Card title="Requests by mode">
              <HBars rows={MODES.map((m) => {
                const r = data.requests_by_mode[m.value];
                return { label: m.label, value: r.range.total,
                  sub: `${r.range.failed ? `${r.range.failed} failed · ` : ""}${r.all_time} all time` };
              })} />
            </Card>

            <Card title="Billing">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                <Row k="Charged (period)" v={fmtUsage(data.billing.usage_charged_range)} />
                <Row k="Charged (all time)" v={fmtUsage(data.billing.usage_charged_all_time)} />
                <Row k="Paid top-ups (period)" v={fmtMoney(data.billing.topups_range)} />
                <Row k="Paid top-ups (all time)" v={fmtMoney(data.billing.topups_all_time)} />
              </dl>
            </Card>

            <Card title={`API keys (${data.api_keys.length})`}>
              {data.api_keys.length === 0 ? <p className="text-sm text-gray-500">No API keys.</p> : (
                <ul className="space-y-2 text-sm">
                  {data.api_keys.map((k) => (
                    <li key={k.id} className="flex items-center gap-2">
                      <KeyRound size={14} className="text-gray-400" />
                      <span className="font-medium text-gray-800 dark:text-gray-200">{k.name}</span>
                      <code className="text-xs text-gray-500 truncate">{k.client_id}</code>
                      <span className="ml-auto"><Badge value={k.is_active ? "active" : "revoked"} /></span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Recent requests">
              {data.recent_requests.length === 0 ? <p className="text-sm text-gray-500">No requests yet.</p> : (
                <ul className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
                  {data.recent_requests.map((r) => (
                    <li key={r.id} className="py-2 flex items-center gap-2">
                      <Badge value={r.mode} label={r.mode_label} />
                      <span className="text-gray-500 text-xs">{r.original_language}→{r.target_language}</span>
                      {r.channel === "API" && <Badge value="API" />}
                      <span className="truncate text-gray-700 dark:text-gray-300 flex-1 min-w-0">{r.error_message || r.preview}</span>
                      <Badge value={r.status} />
                      <span className="text-xs text-gray-400 whitespace-nowrap">{fmtDate(r.date_created)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Access">
              {notice && <p className="text-sm mb-3 text-orange-600 dark:text-orange-400">{notice}</p>}
              {!allowed ? (
                <p className="text-sm text-gray-500">
                  {me?.id === id ? "You can't change your own role or status." : "Only admins can change roles and access."}
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <ShieldCheck size={16} className="text-orange-500" />
                    <span className="text-sm text-gray-700 dark:text-gray-300 flex-1">
                      Admin panel access {u.is_admin ? "— on" : "— off"}
                      <span className="block text-xs text-gray-500">They&apos;ll see &ldquo;Admin Panel&rdquo; at the bottom of their menu.</span>
                    </span>
                    <button type="button" disabled={saving}
                      onClick={() => save({ is_admin: !u.is_admin }, u.is_admin ? "Admin access removed." : "Admin access granted.")}
                      className={`px-4 py-2 rounded-lg text-sm font-medium ${u.is_admin
                        ? "border border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                        : "bg-orange-500 hover:bg-orange-600 text-white"}`}>
                      {u.is_admin ? "Remove admin" : "Make admin"}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-gray-700 dark:text-gray-300 ml-7">Role</span>
                    <Select label="Role" value={role} onChange={setRole} options={
                      roleChoices.some((c) => c.value === role) ? roleChoices : [...roleChoices, { value: role, label: role }]} />
                    <button type="button" disabled={saving || role === u.user_type}
                      onClick={() => save({ user_type: role }, "Role updated.")}
                      className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 disabled:bg-gray-300 dark:disabled:bg-gray-700 text-white text-sm font-medium">
                      Save role
                    </button>
                  </div>
                  <button type="button" disabled={saving}
                    onClick={() => save({ is_active: !u.is_active }, u.is_active ? "Account deactivated." : "Account reactivated.")}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border ${u.is_active
                      ? "border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                      : "border-green-300 text-green-700 hover:bg-green-50 dark:hover:bg-green-900/20"}`}>
                    {u.is_active ? <><UserX size={16} /> Deactivate account</> : <><UserCheck size={16} /> Reactivate account</>}
                  </button>
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

function Mini({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-3">
      <p className="text-[11px] uppercase tracking-wide text-gray-500">{label}</p>
      <p className={`mt-1 font-bold text-gray-900 dark:text-white tabular-nums ${small ? "text-sm" : "text-lg"}`}>{value}</p>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-gray-500 dark:text-gray-400">{k}</dt>
      <dd className="font-medium text-gray-900 dark:text-white tabular-nums text-right">{v}</dd>
    </div>
  );
}

