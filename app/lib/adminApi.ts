// Admin panel API (backend: /api/v1/admin-panel/). Only admin, super_admin and operator accounts.

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export const PANEL_ROLES = ["admin", "super_admin", "operator"];
export const ROLE_MANAGERS = ["admin", "super_admin"];
export const isPanelRole = (role?: string | null) => PANEL_ROLES.includes((role || "").toLowerCase());
/** Admin panel access: the is_admin flag, or a staff role (older accounts). */
export const isPanelUser = (u?: { is_admin?: boolean; user_type?: string | null } | null) =>
  !!u && (!!u.is_admin || isPanelRole(u.user_type));
/** May change other users' access and roles (operators without is_admin are read-only). */
export const canManage = (u?: { is_admin?: boolean; user_type?: string | null } | null) =>
  !!u && (!!u.is_admin || ROLE_MANAGERS.includes((u.user_type || "").toLowerCase()));

export type Params = Record<string, string | number | boolean | undefined | null>;

export interface DateRangeInfo { from: string; to: string; days: number }
export interface Paged<T> { range: DateRangeInfo; page: number; page_size: number; total: number; pages: number; results: T[] }

export type Mode = "text" | "document" | "speech" | "speech_to_text" | "text_to_speech" | "image";
export const MODES: { value: Mode; label: string }[] = [
  { value: "text", label: "Text" },
  { value: "document", label: "Document" },
  { value: "speech", label: "Voice" },
  { value: "speech_to_text", label: "Speech to text" },
  { value: "text_to_speech", label: "Text to speech" },
  { value: "image", label: "Image" },
];
export const modeLabel = (m: string) => MODES.find((x) => x.value === m)?.label ?? m;

export interface ModeCount { total: number; completed: number; failed: number; pending: number }

export interface Overview {
  range: DateRangeInfo;
  users: { total: number; new: number; active: number; verified: number; inactive: number; admins: number; by_role: Record<string, number> };
  requests: {
    total: number; completed: number; failed: number; pending: number; success_rate: number | null;
    by_mode: Record<Mode, ModeCount>; by_channel: { UI: number; API: number };
    avg_processing_seconds: Record<Mode, number | null>;
  };
  api_keys: { total: number; active: number; new: number; developers: number; api_requests: number };
  webhooks: { endpoints: number; active_endpoints: number; jobs: number; delivered: number; failed: number; pending: number; delivery_rate: number | null };
  billing: BillingSummary;
  change: { requests: number | null; new_users: number | null; active_users: number | null; topups: number | null };
  series: { date: string; requests: number; api_requests: number; failed: number; signups: number; topups: string }[];
  top_users: { id: number; email: string; name: string; requests: number }[];
}

export interface BillingSummary {
  topups_total: string; topups_count: number; paying_users: number; signup_credits: string;
  admin_credits: string; usage_charged: Record<string, string>; wallet_balance_outstanding: string;
}

export interface AdminUser {
  id: number; email: string; name: string; user_type: string; is_admin: boolean; is_active: boolean; is_verified: boolean;
  has_password: boolean; date_created: string; last_login: string | null; balance: string;
  requests: number; api_keys: number;
}

export interface RequestRow {
  id: string; mode: Mode; mode_label: string; user_id: number | null; user_email: string | null;
  status: string; channel: string; original_language: string; target_language: string; preview: string;
  cost: string; currency: string; processing_seconds: number; error_message: string | null; date_created: string;
}

export interface UserDetail {
  range: DateRangeInfo;
  user: AdminUser & { phone: string | null; last_activity: string | null };
  requests_by_mode: Record<Mode, { label: string; range: ModeCount; all_time: number }>;
  requests_total: { range: number; all_time: number };
  billing: {
    balance: string; usage_charged_range: Record<string, string>; usage_charged_all_time: Record<string, string>;
    topups_range: string; topups_all_time: string;
  };
  api_keys: { id: number; name: string; client_id: string; is_active: boolean; created_at: string; webhooks: number }[];
  recent_requests: RequestRow[];
}

export interface ApiKeyRow {
  id: number; name: string; client_id: string; is_active: boolean; created_at: string;
  owner_id: number; owner_email: string; webhooks: number; owner_api_requests: number;
}

export interface WebhookRow {
  id: number; status: "delivered" | "failed" | "pending"; kind: string; event: string; translation_id: string;
  attempts: number; results: Record<string, number | string>; key_name: string; owner_email: string; created_at: string;
}

export interface TransactionRow {
  id: number; user_id: number; user_email: string; type: string; flow: string;
  source: "paid" | "signup_bonus" | "admin" | string; amount: string; notes: string;
  initiated_by_admin: boolean; created_by: string | null; created: string;
}

function query(params: Params = {}) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  });
  const s = q.toString();
  return s ? `?${s}` : "";
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("token");
  const response = await fetch(`${API_BASE_URL}/admin-panel/${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(init.headers || {}) },
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      const fieldErrors = Object.entries(body || {})
        .filter(([, v]) => typeof v === "string" || Array.isArray(v))
        .map(([k, v]) => `${k.replace(/_/g, " ")}: ${Array.isArray(v) ? v.join(" ") : v}`);
      message = body.detail || body.message || (fieldErrors.length ? fieldErrors.join(" · ") : message);
    } catch { /* keep default */ }
    const error = new Error(message) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  if (response.status === 204) return null as T;
  return response.json();
}

// ── Pricing (per mode, fixed or token-based) and token usage ──

export type Channel = "UI" | "API";
export type BillingMethod = "UNIT" | "TOKEN";
export const TRANSLATION_TYPES: { value: string; label: string }[] = [
  { value: "TTT", label: "Text" }, { value: "DOC", label: "Document" }, { value: "STS", label: "Voice (speech to speech)" },
  { value: "STT", label: "Speech to text" }, { value: "TTS", label: "Text to speech" }, { value: "IMG", label: "Image" },
  { value: "IMGT", label: "Translated image" },
];
export const typeLabel = (t: string) => TRANSLATION_TYPES.find((x) => x.value === t)?.label ?? t;

export interface PriceConfig {
  id: number; channel: Channel; currency: "USD" | "CREDITS"; billing_method: BillingMethod; unit_name: string;
  cost_per_unit: string; markup: string; minimum_charge: string; updated_at: string | null;
}
export interface ModeUsage {
  requests: number; charged_requests: number; tokens: number; input_tokens: number; input_audio_tokens: number;
  output_tokens: number; output_audio_tokens: number; provider_cost_usd: string; charged: string; revenue_usd: string;
  margin_usd: string; avg_cost_per_request_usd: string; unpriced_requests: number;
}
export interface ModelRate {
  id: number; model_name: string; label: string; is_active: boolean; input_per_million: string;
  input_audio_per_million: string; output_per_million: string; output_audio_per_million: string; updated_at: string;
}
export interface PricingOverview {
  range: DateRangeInfo; can_edit: boolean; settings: { credits_per_usd: string };
  modes: { type: string; label: string; channels: Record<Channel, { config: PriceConfig | null; usage: ModeUsage | null }> }[];
  model_rates: ModelRate[]; unpriced_models: string[];
}
export interface UsageRow {
  id: number; date: string; type: string; channel: Channel; user: { id: number; email: string } | null;
  reference: string; models: string; billing_method: "" | BillingMethod; input_tokens: number; input_audio_tokens: number;
  output_tokens: number; output_audio_tokens: number; total_tokens: number; provider_cost_usd: string; priced: boolean;
  units: string; charged: string; currency: string;
}
export type RateFields = Partial<Pick<ModelRate, "label" | "is_active" | "input_per_million" | "input_audio_per_million"
  | "output_per_million" | "output_audio_per_million">>;

export const adminApi = {
  pricing: (p: Params) => request<PricingOverview>(`pricing/${query(p)}`),
  savePrice: (body: { channel: Channel; translation_type: string } & Partial<Pick<PriceConfig,
    "billing_method" | "unit_name" | "cost_per_unit" | "markup" | "minimum_charge">>) =>
    request<PriceConfig>("pricing/modes/", { method: "PUT", body: JSON.stringify(body) }),
  saveBillingSettings: (credits_per_usd: string) =>
    request<{ credits_per_usd: string }>("pricing/settings/", { method: "PATCH", body: JSON.stringify({ credits_per_usd }) }),
  addModelRate: (body: { model_name: string } & RateFields) =>
    request<ModelRate>("pricing/models/", { method: "POST", body: JSON.stringify(body) }),
  updateModelRate: (id: number, body: RateFields) =>
    request<ModelRate>(`pricing/models/${id}/`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteModelRate: (id: number) => request<null>(`pricing/models/${id}/`, { method: "DELETE" }),
  usage: (p: Params) => request<Paged<UsageRow> & { totals: { requests: number; tokens: number; provider_cost_usd: string } }>(
    `usage/${query(p)}`),

  overview: (p: Params) => request<Overview>(`overview/${query(p)}`),
  users: (p: Params) => request<Paged<AdminUser>>(`users/${query(p)}`),
  user: (id: number, p: Params) => request<UserDetail>(`users/${id}/${query(p)}`),
  updateUser: (id: number, body: { user_type?: string; is_admin?: boolean; is_active?: boolean }) =>
    request<{ id: number; user_type: string; is_admin: boolean; is_active: boolean; changed: string[] }>(`users/${id}/`, {
      method: "PATCH", body: JSON.stringify(body),
    }),
  requests: (p: Params) => request<Paged<RequestRow> & { counts_by_mode: Record<string, number> }>(`requests/${query(p)}`),
  apiKeys: (p: Params) => request<Paged<ApiKeyRow> & { summary: Overview["api_keys"] }>(`api-keys/${query(p)}`),
  updateApiKey: (id: number, is_active: boolean) =>
    request<{ id: number; is_active: boolean }>(`api-keys/${id}/`, { method: "PATCH", body: JSON.stringify({ is_active }) }),
  webhooks: (p: Params) => request<Paged<WebhookRow> & { summary: Overview["webhooks"] }>(`webhooks/${query(p)}`),
  billing: (p: Params) => request<Paged<TransactionRow> & {
    summary: BillingSummary; usage_by_mode: Record<string, Record<string, { amount: string; requests: number }>>;
  }>(`billing/${query(p)}`),
};
