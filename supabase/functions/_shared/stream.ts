// Stream (streampay.sa): منتجات، عملاء، روابط دفع، جلب عملية، وتسجيلها على الطلب
import { admin, recordPayment, type PayStatus } from './db.ts';

const BASE = 'https://stream-app-service.streampay.sa/api/v2';
const KEY = Deno.env.get('STREAM_API_KEY') ?? '', SECRET = Deno.env.get('STREAM_API_SECRET') ?? '';

export async function api(path: string, method = 'GET', body?: unknown) {
  if (!KEY || !SECRET) throw new Error('STREAM_API_KEY / STREAM_API_SECRET غير مضبوطين في أسرار Supabase');
  const r = await fetch(BASE + path, {
    method, headers: { 'x-api-key': btoa(`${KEY}:${SECRET}`), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let data: Record<string, unknown>;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  return { ok: r.ok, status: r.status, data };
}

/* منتج Stream لكل سعر: نحفظ رقمه في القاعدة، ولو تغيّر السعر ننشئ منتجًا جديدًا */
export async function ensureProduct(table: 'packages' | 'addons', id: string, name: string, price: number): Promise<string> {
  const db = admin();
  const { data: row } = await db.from(table).select('stream_product_id, stream_price').eq('id', id).maybeSingle();
  if (row?.stream_product_id && Number(row.stream_price) === price) return row.stream_product_id as string;
  const r = await api('/products', 'POST', {
    name, description: `واجهة — ${name}`, type: 'ONE_OFF', is_one_time: true,
    prices: [{ currency: 'SAR', amount: price }],   /* السعر شامل حسب إعداد الضريبة في حساب Stream؛ لا نرسل إعفاء */
    external_metadata: { wajha: id },
  });
  if (!r.ok || !r.data.id) throw new Error(`stream product ${r.status}: ${JSON.stringify(r.data).slice(0, 300)}`);
  await db.from(table).update({ stream_product_id: r.data.id, stream_price: price }).eq('id', id);
  return String(r.data.id);
}

/* عميل Stream بنفس الجوال (اختياري: يخلّي صفحة الدفع تتخطى إدخال البيانات). أي فشل → بدون عميل */
export async function findOrCreateConsumer(name: string, phone: string, email: string | null): Promise<string | null> {
  try {
    const c = await api('/consumers', 'POST', { name, phone_number: '+' + phone, ...(email ? { email } : {}), external_id: phone, preferred_language: 'AR', communication_methods: ['SMS'] });
    if (c.ok && c.data.id) return String(c.data.id);
    const list = await api(`/consumers?search_term=${encodeURIComponent('+' + phone)}&limit=5`);
    const rows = (list.data.data as Array<{ id: string; name?: string; phone_number?: string }> | undefined) ?? [];
    const hit = rows.find((x) => (x.phone_number ?? '').replace(/\D/g, '') === phone) ?? rows[0];
    if (!hit) return null;
    /* اسم العميل عند Stream هو اللي يظهر في خانة «إلى» على صفحة الدفع؛ نوحّده مع اسم الطلب لو اختلف */
    if (name && hit.name !== name) await api(`/consumers/${encodeURIComponent(hit.id)}`, 'PUT', { name }).catch((e) => console.warn('stream consumer rename', String(e)));
    return String(hit.id);
  } catch (e) { console.warn('stream consumer', String(e)); return null; }
}

export const getPayment = (id: string) => api(`/payments/${encodeURIComponent(id)}`);
export const getLink = (id: string) => api(`/payment_links/${encodeURIComponent(id)}`);

export const mapStatus = (s: string): PayStatus =>
  s === 'SUCCEEDED' || s === 'SETTLED' ? 'paid'
    : s === 'REFUNDED' || s === 'PARTIALLY_REFUNDED' ? 'refunded'
    : s === 'PENDING' || s === 'PROCESSING' || s === 'UNDER_REVIEW' ? 'pending'
    : 'failed';

/* يسجّل عملية Stream على الطلب بعد جلبها من Stream نفسه */
export async function settlePayment(ref: string, paymentId: string) {
  const p = await getPayment(paymentId);
  if (!p.ok) throw new Error(`stream get payment ${p.status}: ${JSON.stringify(p.data).slice(0, 200)}`);
  const status = String(p.data.current_status ?? '');
  const res = await recordPayment({
    ref, provider: 'stream', providerRef: paymentId, status: mapStatus(status),
    amount: Number(p.data.amount ?? 0), currency: String(p.data.currency ?? 'SAR'),
    raw: { status, method: p.data.payment_method ?? null, payed_at: p.data.payed_at ?? null, message: p.data.latest_pgw_message ?? null },
  });
  return { ok: res.ok, reason: res.reason, status, payment_status: res.payment_status };
}

/* بديل لو ما وصلنا رقم العملية: رابط الدفع نفسه يصير COMPLETED بعد الدفع الوحيد المسموح */
export async function settleByLink(ref: string, linkId: string) {
  const l = await getLink(linkId);
  if (!l.ok) throw new Error(`stream get link ${l.status}`);
  const status = String(l.data.status ?? ''), collected = Number(l.data.amount_collected ?? 0);
  if (status !== 'COMPLETED' || collected <= 0) return { ok: true, status, payment_status: null };
  const res = await recordPayment({ ref, provider: 'stream', providerRef: `link:${linkId}`, status: 'paid', amount: collected, currency: String(l.data.currency ?? 'SAR'), raw: { link_status: status } });
  return { ok: res.ok, reason: res.reason, status, payment_status: res.payment_status };
}
