// ويبهوك مُيسّر (Settings → Webhooks في لوحة مُيسّر): يستقبل payment_paid / payment_failed / payment_refunded.
// التحقق: secret_token في الجسم = MOYASAR_WEBHOOK_SECRET. ونعيد جلب العملية من API مُيسّر قبل التسجيل.
import { json, readJson } from '../_shared/http.ts';
import { fetchPayment, settle } from '../_shared/moyasar.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const body = await readJson<{ type?: string; secret_token?: string; data?: { id?: string }; live?: boolean }>(req);
  const secret = Deno.env.get('MOYASAR_WEBHOOK_SECRET') ?? '';
  if (!secret || body.secret_token !== secret) return json({ error: 'unauthorized' }, 401);
  const type = body.type ?? '';
  if (!type.startsWith('payment_') || !body.data?.id) return json({ ok: true, ignored: type });
  try {
    const p = await fetchPayment(body.data.id);
    const r = await settle(p);
    return json({ ok: true, ref: r.ref ?? null, payment_status: r.payment_status ?? null });
  } catch (e) {
    console.error('moyasar-webhook', e);
    return json({ error: 'retry' }, 500);   // مُيسّر يعيد المحاولة تلقائيًا
  }
});
