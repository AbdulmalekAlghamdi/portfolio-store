// تتحقق من عملية مُيسّر بعد رجوع العميل لصفحة الدفع (callback ?id=…) وتسجّلها على الطلب.
// المدخل: { id } (رقم العملية). المخرج: { ref, status, payment_status, paid }.
import { json, preflight, readJson } from '../_shared/http.ts';
import { fetchPayment, settle } from '../_shared/moyasar.ts';

Deno.serve(async (req) => {
  const pf = preflight(req); if (pf) return pf;
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const { id } = await readJson<{ id?: string }>(req);
  if (!id || !/^[A-Za-z0-9-]{10,64}$/.test(id)) return json({ error: 'رقم العملية غير صحيح' }, 400);
  try {
    const p = await fetchPayment(id);
    const r = await settle(p);
    return json({ ref: r.ref ?? null, status: r.status, payment_status: r.payment_status ?? null, paid: r.payment_status === 'paid', message: r.message ?? null, reason: r.reason ?? null });
  } catch (e) {
    console.error('moyasar-verify', e);
    return json({ error: 'تعذّر التحقق من العملية' }, 502);
  }
});
