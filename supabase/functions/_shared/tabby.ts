// تابي (tabby.ai): إنشاء جلسة، جلب العملية، capture بعد التفويض، وتسجيل النتيجة على الطلب
import { recordPayment, type PayStatus } from './db.ts';

const BASE = (Deno.env.get('TABBY_API_URL') ?? 'https://api.tabby.ai').replace(/\/$/, '');
const SECRET = Deno.env.get('TABBY_SECRET_KEY') ?? '';
export const MERCHANT = Deno.env.get('TABBY_MERCHANT_CODE') ?? '';

export async function api(path: string, method = 'GET', body?: unknown, extra: Record<string, string> = {}) {
  if (!SECRET || !MERCHANT) throw new Error('TABBY_SECRET_KEY / TABBY_MERCHANT_CODE غير مضبوطين في أسرار Supabase');
  const r = await fetch(BASE + path, {
    method, headers: { Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json', Accept: 'application/json', ...extra },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let data: Record<string, unknown>;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  return { ok: r.ok, status: r.status, data };
}

/* المبالغ عند تابي نصوص بخانتين عشريتين: "199.00" */
export const money = (n: number) => Number(n).toFixed(2);

export const createSession = (payload: Record<string, unknown>) => api('/api/v2/checkout', 'POST', payload);
export const getPayment = (id: string) => api(`/api/v2/payments/${encodeURIComponent(id)}`);
/* reference_id هو مفتاح التكرار: نفس القيمة ما تنشئ capture ثاني */
export const capture = (id: string, amount: number, referenceId: string) =>
  api(`/api/v2/payments/${encodeURIComponent(id)}/captures`, 'POST', { amount: money(amount), reference_id: referenceId });
export const refund = (id: string, amount: number, referenceId: string, reason?: string) =>
  api(`/api/v2/payments/${encodeURIComponent(id)}/refunds`, 'POST', { amount: money(amount), reference_id: referenceId, ...(reason ? { reason } : {}) });

/* رسائل الرفض كما توصي تابي بعرضها للعميل */
export const REJECT_MSG: Record<string, string> = {
  order_amount_too_high: 'المبلغ أعلى من حدّك الحالي مع تابي. جرّب طريقة دفع ثانية.',
  order_amount_too_low: 'المبلغ أقل من الحد الأدنى للتقسيط مع تابي. جرّب طريقة دفع ثانية.',
  not_available: 'تابي ما قدر يوافق على هذي العملية. جرّب طريقة دفع ثانية.',
};

type Row = { amount?: string | number };
const sum = (rows: unknown) => (Array.isArray(rows) ? rows : []).reduce((t: number, r: Row) => t + Number(r?.amount ?? 0), 0);

/* الحالة النهائية من بيانات تابي نفسها:
   CLOSED = تم الـcapture كاملًا (مدفوع) أو مسترجع أو مقفول بدون capture (فشل)؛ REJECTED/EXPIRED = فشل؛ غير ذلك = معلّق */
export function mapStatus(status: string, captured: number, refunded: number): PayStatus {
  const s = status.toUpperCase();
  if (s === 'CLOSED') return captured > 0 && refunded >= captured ? 'refunded' : captured > 0 ? 'paid' : 'failed';
  if (s === 'REJECTED' || s === 'EXPIRED') return 'failed';
  return 'pending';
}

/* AUTHORIZED → capture كامل المبلغ → CLOSED → مدفوع. آمنة للتكرار (الويبهوك وصفحة الدفع ممكن يستدعونها معًا) */
export async function settle(ref: string, paymentId: string) {
  let p = await getPayment(paymentId);
  if (!p.ok) throw new Error(`tabby get payment ${p.status}: ${JSON.stringify(p.data).slice(0, 200)}`);
  const order = p.data.order as { reference_id?: string } | undefined;
  if (String(order?.reference_id ?? '') !== ref) throw new Error(`tabby payment ${paymentId} لا يخص الطلب ${ref}`);

  let status = String(p.data.status ?? '').toUpperCase();
  const amount = Number(p.data.amount ?? 0), currency = String(p.data.currency ?? 'SAR');
  if (status === 'AUTHORIZED') {
    const c = await capture(paymentId, amount, `capture-${ref}`);
    if (c.ok) p = c;
    else if (c.status === 409 || c.status === 400) p = await getPayment(paymentId);   // مقفول من طلب متزامن، أو تم الـcapture قبل
    else throw new Error(`tabby capture ${c.status}: ${JSON.stringify(c.data).slice(0, 200)}`);
    status = String(p.data.status ?? status).toUpperCase();
  }
  const captured = sum(p.data.captures), refunded = sum(p.data.refunds);
  const payStatus = mapStatus(status, captured, refunded);
  const res = await recordPayment({
    ref, provider: 'tabby', providerRef: paymentId, status: payStatus,
    amount: payStatus === 'paid' || payStatus === 'refunded' ? captured : amount, currency,
    raw: { status, captured, refunded, is_test: p.data.is_test ?? null, expires_at: p.data.expires_at ?? null },
  });
  return { ok: res.ok, reason: res.reason, status, payment_status: res.payment_status };
}
