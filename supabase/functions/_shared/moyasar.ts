// مُيسّر: جلب العملية بالمفتاح السري والتحقق منها ثم تسجيلها
import { recordPayment, type PayStatus } from './db.ts';

const SECRET = Deno.env.get('MOYASAR_SECRET_KEY') ?? '';
const REF_RE = /WJ-[A-Z2-9]{5}/;

export type MoyasarPayment = {
  id: string; status: string; amount: number; currency: string; description?: string; message?: string | null;
  metadata?: Record<string, string> | null; source?: { type?: string; company?: string; number?: string; message?: string | null } | null;
  created_at?: string; refunded?: number;
};

export async function fetchPayment(id: string): Promise<MoyasarPayment> {
  if (!SECRET) throw new Error('MOYASAR_SECRET_KEY غير مضبوط في أسرار Supabase');
  const r = await fetch(`https://api.moyasar.com/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: 'Basic ' + btoa(SECRET + ':'), Accept: 'application/json' },
  });
  if (!r.ok) throw new Error(`moyasar ${r.status}`);
  return (await r.json()) as MoyasarPayment;
}

export const refOf = (p: MoyasarPayment) =>
  (p.metadata?.ref && REF_RE.test(p.metadata.ref) ? p.metadata.ref : null) ?? (p.description ?? '').match(REF_RE)?.[0] ?? null;

export const mapStatus = (s: string): PayStatus =>
  s === 'paid' || s === 'captured' ? 'paid' : s === 'refunded' ? 'refunded' : s === 'initiated' || s === 'authorized' ? 'pending' : 'failed';

/* يسجّل العملية على الطلب (المبلغ بالهللة عند مُيسّر → ريال) */
export async function settle(p: MoyasarPayment) {
  const ref = refOf(p);
  if (!ref) return { ok: false, reason: 'no_ref', status: p.status };
  const status = mapStatus(p.status);
  const res = await recordPayment({
    ref, provider: 'moyasar', providerRef: p.id, status, amount: Math.round(p.amount) / 100, currency: p.currency,
    raw: { status: p.status, message: p.message ?? p.source?.message ?? null, type: p.source?.type ?? null, company: p.source?.company ?? null, number: p.source?.number ?? null, created_at: p.created_at ?? null },
  });
  return { ok: res.ok, reason: res.reason, ref, status: p.status, payment_status: res.payment_status, message: p.message ?? p.source?.message ?? null };
}
