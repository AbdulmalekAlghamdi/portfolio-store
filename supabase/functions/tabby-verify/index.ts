// بعد رجوع العميل من تابي (نجاح/إلغاء/فشل): نجلب حالة العملية من تابي، نكمل الـcapture لو كانت مفوّضة، ونرجّع حالة الدفع.
// المدخل: { ref, payment_id? } (تابي يضيف payment_id على رابط الرجوع). المخرج: { payment_status, status }.
import { json, preflight, readJson, REF_RE } from '../_shared/http.ts';
import { getOrder, lastPayment } from '../_shared/db.ts';
import { settle } from '../_shared/tabby.ts';

const ID_RE = /^[0-9a-f-]{20,64}$/i;

Deno.serve(async (req) => {
  const pf = preflight(req); if (pf) return pf;
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const { ref, payment_id } = await readJson<{ ref?: string; payment_id?: string }>(req);
  if (!ref || !REF_RE.test(ref)) return json({ error: 'رقم الطلب غير صحيح' }, 400);
  try {
    const o = await getOrder(ref);
    if (!o) return json({ error: 'الطلب غير موجود' }, 404);
    if (o.payment_status === 'paid') return json({ payment_status: 'paid', status: 'paid' });
    /* settle يتأكد إن العملية عند تابي تخص هذا الطلب قبل أي تسجيل */
    const id = payment_id && ID_RE.test(payment_id) ? payment_id : (await lastPayment(o.id, 'tabby'))?.provider_ref;
    if (!id) return json({ payment_status: o.payment_status, status: 'none' });
    const r = await settle(ref, id);
    return json({ payment_status: r.payment_status, status: r.status });
  } catch (e) {
    console.error('tabby-verify', e);
    return json({ error: 'تعذّر التحقق من تابي' }, 502);
  }
});
