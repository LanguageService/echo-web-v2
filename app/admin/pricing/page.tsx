"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Coins, Plus, Save, Trash2 } from "lucide-react";
import {
  adminApi, type BillingMethod, type Channel, type ModeUsage, type ModelRate, type PriceConfig,
} from "@/lib/adminApi";
import {
  Card, DateRangeFilter, ErrorNote, PageHeader, StatCard, defaultRange, fmtMoney, useAdminData,
} from "@/components/admin/ui";

const CHANNEL_LABEL: Record<Channel, string> = { UI: "App users (credits)", API: "Developer API (USD)" };
const RATE_FIELDS = [
  { key: "input_per_million", label: "Input" },
  { key: "input_audio_per_million", label: "Audio in" },
  { key: "output_per_million", label: "Output" },
  { key: "output_audio_per_million", label: "Audio out" },
] as const;

const num = (v?: string | number | null) => Number(v || 0);
const fmtTokens = (n: number) => n.toLocaleString(undefined, { notation: n >= 100_000 ? "compact" : "standard" });
const usd = (v?: string | number | null) => fmtMoney(v, "USD");
const inputCls = "w-full px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-800 dark:text-gray-100 disabled:opacity-60";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-gray-400 mt-1">{hint}</span>}
    </label>
  );
}

export default function AdminPricingPage() {
  const [range, setRange] = useState(defaultRange());
  const { data, error, loading, reload } = useAdminData(() => adminApi.pricing(range), JSON.stringify(range));
  const [notice, setNotice] = useState<string | null>(null);

  const totals = (data?.modes ?? []).flatMap((m) => Object.values(m.channels)).reduce(
    (acc, c) => {
      const u = c.usage;
      if (!u) return acc;
      return { cost: acc.cost + num(u.provider_cost_usd), revenue: acc.revenue + num(u.revenue_usd),
        tokens: acc.tokens + u.tokens, requests: acc.requests + u.requests };
    }, { cost: 0, revenue: 0, tokens: 0, requests: 0 });
  const done = (msg: string) => { setNotice(msg); reload(); setTimeout(() => setNotice(null), 3000); };
  const editable = !!data?.can_edit;
  const creditsPerUsd = num(data?.settings.credits_per_usd) || 1;

  return (
    <div>
      <PageHeader title="Pricing"
        subtitle="Choose per mode how requests are charged: a fixed price per unit, or the AI tokens used × your markup. Every request's tokens are recorded either way."
        onRefresh={reload} loading={loading}>
        <DateRangeFilter value={range} onChange={setRange} />
      </PageHeader>
      <ErrorNote message={error} />
      {notice && <div role="status" className="mb-4 rounded-xl border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 px-4 py-3 text-sm text-green-700 dark:text-green-400">{notice}</div>}
      {data && !editable && (
        <p className="mb-4 text-sm text-gray-500">You can view pricing. Only admins can change it.</p>
      )}

      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="AI cost" value={usd(totals.cost)} hint={`${totals.requests.toLocaleString()} requests`} />
          <StatCard label="Charged (in USD)" value={usd(totals.revenue)} hint="credits ÷ credit value" />
          <StatCard label="Margin" value={usd(totals.revenue - totals.cost)}
            hint={totals.revenue > 0 ? `${Math.round(((totals.revenue - totals.cost) / totals.revenue) * 100)}% of charged` : undefined} />
          <StatCard label="Tokens used" value={fmtTokens(totals.tokens)} hint={<Link href="/admin/usage" className="text-orange-500 hover:underline">See every request</Link>} />
        </div>
      )}

      {data && data.unpriced_models.length > 0 && (
        <div className="mb-6 flex gap-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <div>
            These models were used but have no token price, so their requests use the fixed unit price even in token mode:{" "}
            <strong>{data.unpriced_models.join(", ")}</strong>. Add them under AI model rates below.
          </div>
        </div>
      )}

      {data && (
        <CreditValue key={data.settings.credits_per_usd} value={data.settings.credits_per_usd} editable={editable} onSaved={done} />
      )}

      {data && (
        <Card title="Price per mode" className="mb-6">
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
            Token price = AI cost (USD) × markup, then × {creditsPerUsd} credits per USD for app users.
            The minimum charge applies to both methods. With token pricing the unit price is the estimate used to check a
            user&apos;s balance before the work, and the fallback when a model has no rate.
          </p>
          <div className="space-y-4">
            {data.modes.map((mode) => (
              <div key={mode.type} className="border border-gray-100 dark:border-gray-800 rounded-xl p-3 sm:p-4">
                <h3 className="font-semibold text-gray-900 dark:text-white mb-3">{mode.label}</h3>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {(["UI", "API"] as Channel[]).map((ch) => (
                    <PriceEditor key={`${ch}-${mode.channels[ch].config?.updated_at ?? "new"}`}
                      type={mode.type} channel={ch} config={mode.channels[ch].config} usage={mode.channels[ch].usage}
                      creditsPerUsd={creditsPerUsd} editable={editable} onSaved={done} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {data && <ModelRates rates={data.model_rates} editable={editable} onSaved={done} suggestions={data.unpriced_models} />}
    </div>
  );
}

function CreditValue({ value, editable, onSaved }: { value: string; editable: boolean; onSaved: (m: string) => void }) {
  const [v, setV] = useState(String(num(value)));
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true); setErr(null);
    try { await adminApi.saveBillingSettings(v); onSaved("Credit value saved."); }
    catch (e) { setErr((e as Error).message); }
    finally { setSaving(false); }
  };
  return (
    <Card title="Credit value" className="mb-6">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Credits per 1 USD" hint="Wallet top-ups give 1 credit per $1, so keep this at 1 unless top-ups change too.">
          <input type="number" min="0.0001" step="any" value={v} disabled={!editable} onChange={(e) => setV(e.target.value)}
            className={`${inputCls} w-40`} />
        </Field>
        {editable && (
          <button type="button" onClick={save} disabled={saving || num(v) === num(value) || num(v) <= 0}
            className="mb-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white text-sm font-medium">
            <Save size={14} /> Save
          </button>
        )}
      </div>
      {err && <p className="text-sm text-red-500 mt-2">{err}</p>}
    </Card>
  );
}

function PriceEditor({ type, channel, config, usage, creditsPerUsd, editable, onSaved }: {
  type: string; channel: Channel; config: PriceConfig | null; usage: ModeUsage | null; creditsPerUsd: number;
  editable: boolean; onSaved: (m: string) => void;
}) {
  const initial = {
    billing_method: (config?.billing_method ?? "UNIT") as BillingMethod,
    unit_name: config?.unit_name ?? "request",
    cost_per_unit: config ? String(num(config.cost_per_unit)) : "",
    markup: String(num(config?.markup ?? "2")),
    minimum_charge: String(num(config?.minimum_charge)),
  };
  const [form, setForm] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const currency = channel === "API" ? "USD" : "CREDITS";
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const token = form.billing_method === "TOKEN";

  // What an average request would cost at this markup, from real usage in the range.
  const avgCost = num(usage?.avg_cost_per_request_usd);
  const perRequest = avgCost * num(form.markup) * (channel === "API" ? 1 : creditsPerUsd);
  const save = async () => {
    setSaving(true); setErr(null);
    try {
      await adminApi.savePrice({ channel, translation_type: type, ...form });
      onSaved(`${channel === "API" ? "API" : "App"} price saved.`);
    } catch (e) { setErr((e as Error).message); }
    finally { setSaving(false); }
  };

  return (
    <div className="rounded-xl bg-gray-50 dark:bg-gray-800/40 p-3">
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="text-sm font-medium text-gray-700 dark:text-gray-200">{CHANNEL_LABEL[channel]}</p>
        {!config && <span className="text-[11px] text-amber-600">No price yet: not charged</span>}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Field label="Charge by">
          <select value={form.billing_method} onChange={set("billing_method")} disabled={!editable} className={inputCls}>
            <option value="UNIT">Fixed price per unit</option>
            <option value="TOKEN">Tokens × markup</option>
          </select>
        </Field>
        <Field label={token ? `Estimate per ${form.unit_name || "unit"}` : `Price per ${form.unit_name || "unit"}`}>
          <input type="number" min="0" step="any" value={form.cost_per_unit} onChange={set("cost_per_unit")} disabled={!editable}
            className={inputCls} placeholder={currency === "USD" ? "USD" : "credits"} />
        </Field>
        <Field label="Unit">
          <input value={form.unit_name} onChange={set("unit_name")} disabled={!editable} className={inputCls} />
        </Field>
        <Field label="Markup ×" hint={token ? undefined : "used in token mode"}>
          <input type="number" min="0" step="any" value={form.markup} onChange={set("markup")} disabled={!editable || !token}
            className={inputCls} />
        </Field>
        <Field label={`Minimum (${currency === "USD" ? "USD" : "credits"})`}>
          <input type="number" min="0" step="any" value={form.minimum_charge} onChange={set("minimum_charge")} disabled={!editable}
            className={inputCls} />
        </Field>
        {editable && (
          <div className="flex items-end">
            <button type="button" onClick={save} disabled={!dirty || saving || form.cost_per_unit === ""}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white text-sm font-medium">
              <Save size={14} /> {saving ? "Saving…" : "Save"}
            </button>
          </div>
        )}
      </div>
      {err && <p className="text-sm text-red-500 mt-2">{err}</p>}
      <div className="mt-3 text-xs text-gray-500 dark:text-gray-400 space-y-1">
        {usage ? (
          <>
            <p>
              {usage.requests.toLocaleString()} requests · {fmtTokens(usage.tokens)} tokens · AI cost {usd(usage.provider_cost_usd)} ·
              charged {fmtMoney(usage.charged, currency)} · margin{" "}
              <span className={num(usage.margin_usd) < 0 ? "text-red-500 font-medium" : "text-green-600 font-medium"}>{usd(usage.margin_usd)}</span>
            </p>
            {avgCost > 0 && (
              <p>
                Average AI cost {usd(avgCost)} per request → at ×{num(form.markup)} that is about{" "}
                <strong className="text-gray-700 dark:text-gray-200">{fmtMoney(perRequest, currency)}</strong> per request.
              </p>
            )}
          </>
        ) : <p>No requests in this range.</p>}
      </div>
    </div>
  );
}

function ModelRates({ rates, editable, onSaved, suggestions }: {
  rates: ModelRate[]; editable: boolean; onSaved: (m: string) => void; suggestions: string[];
}) {
  const [adding, setAdding] = useState(false);
  return (
    <Card title="AI model rates (USD per 1M tokens)" action={editable && !adding ? (
      <button type="button" onClick={() => setAdding(true)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-orange-300 text-orange-600 text-sm font-medium hover:bg-orange-50 dark:hover:bg-orange-900/20">
        <Plus size={14} /> Add model
      </button>
    ) : undefined}>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
        What each model costs us. A rate also covers longer model ids that start with its name
        (gemini-2.5-flash covers gemini-2.5-flash-preview-09-2025). Check these against your provider&apos;s current price list.
      </p>
      <div className="space-y-3">
        {adding && <RateRow rate={null} editable suggestions={suggestions} onDone={(m) => { setAdding(false); if (m) onSaved(m); }} />}
        {rates.map((r) => (
          <RateRow key={`${r.id}-${r.updated_at}`} rate={r} editable={editable} suggestions={[]} onDone={(m) => m && onSaved(m)} />
        ))}
        {!rates.length && !adding && <p className="text-sm text-gray-500">No model rates yet.</p>}
      </div>
    </Card>
  );
}

function RateRow({ rate, editable, suggestions, onDone }: {
  rate: ModelRate | null; editable: boolean; suggestions: string[]; onDone: (message: string | null) => void;
}) {
  const initial = {
    model_name: rate?.model_name ?? suggestions[0] ?? "",
    label: rate?.label ?? "",
    is_active: rate?.is_active ?? true,
    input_per_million: String(num(rate?.input_per_million)),
    input_audio_per_million: String(num(rate?.input_audio_per_million)),
    output_per_million: String(num(rate?.output_per_million)),
    output_audio_per_million: String(num(rate?.output_audio_per_million)),
  };
  const [form, setForm] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const { model_name, ...fields } = form;

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true); setErr(null);
    try { await action(); onDone(message); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };
  const save = () => rate
    ? run(() => adminApi.updateModelRate(rate.id, fields), `${rate.model_name} saved.`)
    : run(() => adminApi.addModelRate({ model_name: model_name.trim(), ...fields }), `${model_name.trim()} added.`);
  const remove = () => {
    if (rate && window.confirm(`Remove the rate for ${rate.model_name}? Token billing for it will fall back to unit prices.`)) {
      run(() => adminApi.deleteModelRate(rate.id), `${rate.model_name} removed.`);
    }
  };
  // 1,000 input + 1,000 output tokens: a quick sense of scale.
  const sample = (num(form.input_per_million) + num(form.output_per_million) + num(form.output_audio_per_million)) / 1000;

  return (
    <div className={`rounded-xl border p-3 ${rate ? "border-gray-100 dark:border-gray-800" : "border-orange-300 dark:border-orange-700"} ${!form.is_active ? "opacity-60" : ""}`}>
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 items-end">
        <div className="col-span-2">
          <Field label="Model">
            {rate ? <p className="py-1.5 text-sm font-medium text-gray-900 dark:text-white break-all">{rate.model_name}</p> : (
              <input value={form.model_name} list="unpriced-models" onChange={(e) => setForm({ ...form, model_name: e.target.value })}
                placeholder="e.g. gemini-2.5-flash" className={inputCls} />
            )}
            <datalist id="unpriced-models">{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
        </div>
        {RATE_FIELDS.map(({ key, label }) => (
          <Field key={key} label={`${label} $`}>
            <input type="number" min="0" step="any" value={form[key]} disabled={!editable}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })} className={inputCls} />
          </Field>
        ))}
        <Field label="Active">
          <input type="checkbox" checked={form.is_active} disabled={!editable}
            onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="h-4 w-4 accent-orange-500 my-2" />
        </Field>
        {editable && (
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={busy || (!dirty && !!rate) || !form.model_name.trim()}
              title="Save" className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white text-sm">
              <Save size={14} />
            </button>
            {rate ? (
              <button type="button" onClick={remove} disabled={busy} title="Remove"
                className="px-3 py-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"><Trash2 size={14} /></button>
            ) : (
              <button type="button" onClick={() => onDone(null)} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-500">Cancel</button>
            )}
          </div>
        )}
      </div>
      <p className="mt-2 text-[11px] text-gray-400 flex items-center gap-1">
        <Coins size={12} /> 1,000 input + 1,000 output tokens ≈ {usd(sample)}
      </p>
      {err && <p className="text-sm text-red-500 mt-1">{err}</p>}
    </div>
  );
}
