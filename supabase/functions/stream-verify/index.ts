// بعد رجوع العميل من Stream: نتحقق من العملية (payment_id من رابط النجاح) أو من حالة رابط الدفع، ونسجّل النتيجة.
// المدخل: { ref, payment_id? }. المخرج: { payment_status, status }.
import { json, preflight, readJson, REF_RE } from '../_shared/http.ts';
import { getOrder, lastPayment } from '../_shared/db.ts';
import { settleByLink, settlePayment } from '../_shared/stream.ts';

Deno.serve(async (req) => {
  const pf = preflight(req); if (pf) return pf;
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const { ref, payment_id } = await readJson<{ ref?: string; payment_id?: string }>(req);
  if (!ref || !REF_RE.test(ref)) return json({ error: 'رقم الطلب غير صحيح' }, 400);
  try {
    const o = await getOrder(ref);
    if (!o) return json({ error: 'الطلب غير موجود' }, 404);
    if (o.payment_status === 'paid') return json({ payment_status: 'paid', status: 'paid' });
    if (payment_id && /^[0-9a-fA-F-]{36}$/.test(payment_id)) {
      const r = await settlePayment(ref, payment_id);
      return json({ payment_status: r.payment_status, status: r.status, reason: r.reason ?? null });
    }
    const p = await lastPayment(o.id, 'stream');
    if (!p) return json({ payment_status: o.payment_status, status: 'none' });
    const linkId = p.provider_ref.startsWith('link:') ? p.provider_ref.slice(5) : null;
    if (!linkId) { const r = await settlePayment(ref, p.provider_ref); return json({ payment_status: r.payment_status, status: r.status }); }
    const r = await settleByLink(ref, linkId);
    return json({ payment_status: r.payment_status ?? o.payment_status, status: r.status });
  } catch (e) {
    console.error('stream-verify', e);
    return json({ error: 'تعذّر التحقق من الدفع' }, 502);
  }
});
