// بعد رجوع العميل من تمارا (نجاح/فشل): نجلب حالة طلب تمارا ونكمل authorise/capture لو لزم ونرجّع حالة الدفع.
// المدخل: { ref }. المخرج: { payment_status, status }.
import { json, preflight, readJson, REF_RE } from '../_shared/http.ts';
import { getOrder, lastPayment } from '../_shared/db.ts';
import { settle } from '../_shared/tamara.ts';

Deno.serve(async (req) => {
  const pf = preflight(req); if (pf) return pf;
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const { ref } = await readJson<{ ref?: string }>(req);
  if (!ref || !REF_RE.test(ref)) return json({ error: 'رقم الطلب غير صحيح' }, 400);
  try {
    const o = await getOrder(ref);
    if (!o) return json({ error: 'الطلب غير موجود' }, 404);
    if (o.payment_status === 'paid') return json({ payment_status: 'paid', status: 'paid' });
    const p = await lastPayment(o.id, 'tamara');
    if (!p) return json({ payment_status: o.payment_status, status: 'none' });
    const r = await settle(ref, p.provider_ref);
    return json({ payment_status: r.payment_status, status: r.status });
  } catch (e) {
    console.error('tamara-verify', e);
    return json({ error: 'تعذّر التحقق من تمارا' }, 502);
  }
});
