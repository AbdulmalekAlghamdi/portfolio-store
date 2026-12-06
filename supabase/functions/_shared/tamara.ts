// تمارا: إنشاء جلسة، جلب الطلب، authorise ثم capture، وتسجيل النتيجة
import { recordPayment, type PayStatus } from './db.ts';

const BASE = (Deno.env.get('TAMARA_API_URL') ?? 'https://api-sandbox.tamara.co').replace(/\/$/, '');
const TOKEN = Deno.env.get('TAMARA_API_TOKEN') ?? '';

export async function api(path: string, method = 'GET', body?: unknown) {
  if (!TOKEN) throw new Error('TAMARA_API_TOKEN غير مضبوط في أسرار Supabase');
  const r = await fetch(BASE + path, {
    method, headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let data: Record<string, unknown>;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  return { ok: r.ok, status: r.status, data };
}

export const createCheckout = (payload: Record<string, unknown>) => api('/checkout', 'POST', payload);
export const getTamaraOrder = (id: string) => api(`/orders/${encodeURIComponent(id)}`);
export const authorise = (id: string) => api(`/orders/${encodeURIComponent(id)}/authorise`, 'POST', {});
export const capture = (id: string, amount: number, currency: string) =>
  api('/payments/capture', 'POST', {
    order_id: id, total_amount: { amount, currency },
    shipping_info: { shipped_at: new Date().toISOString(), shipping_company: 'Digital delivery' },
  });

export const mapStatus = (s: string): PayStatus =>
  s === 'fully_captured' ? 'paid'
    : s === 'fully_refunded' ? 'refunded'
    : s === 'declined' || s === 'expired' || s === 'canceled' ? 'failed'
    : 'pending';

/* الحالة النهائية: approved → authorise → capture → paid. آمنة للتكرار (الويبهوك وصفحة الدفع ممكن يستدعونها معًا) */
export async function settle(ref: string, tamaraOrderId: string) {
  let o = await getTamaraOrder(tamaraOrderId);
  if (!o.ok) throw new Error(`tamara get order ${o.status}: ${JSON.stringify(o.data).slice(0, 200)}`);
  let status = String(o.data.status ?? '');
  const total = o.data.total_amount as { amount: number; currency: string } | undefined;
  const amount = Number(total?.amount ?? 0), currency = String(total?.currency ?? 'SAR');

  if (status === 'approved') {
    const a = await authorise(tamaraOrderId);
    if (a.ok) status = String(a.data.status ?? 'authorised');
    else if (a.status === 409) { o = await getTamaraOrder(tamaraOrderId); status = String(o.data.status ?? status); }
    else throw new Error(`tamara authorise ${a.status}: ${JSON.stringify(a.data).slice(0, 200)}`);
  }
  if (status === 'authorised') {
    const c = await capture(tamaraOrderId, amount, currency);
    if (c.ok) status = String(c.data.status ?? 'fully_captured');
    else if (c.status === 409) { o = await getTamaraOrder(tamaraOrderId); status = String(o.data.status ?? status); }
    else throw new Error(`tamara capture ${c.status}: ${JSON.stringify(c.data).slice(0, 200)}`);
  }
  const res = await recordPayment({
    ref, provider: 'tamara', providerRef: tamaraOrderId, status: mapStatus(status), amount, currency,
    raw: { status, payment_type: o.data.payment_type ?? null, instalments: o.data.instalments ?? null, captured_amount: o.data.captured_amount ?? null },
  });
  return { ok: res.ok, reason: res.reason, status, payment_status: res.payment_status };
}
