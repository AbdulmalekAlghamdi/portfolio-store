// ويبهوك تابي (يُسجَّل عبر POST /api/v1/webhooks مع header مخصّص). التحقق بمقارنة X-Auth-Key مع TABBY_WEBHOOK_SECRET.
// الحمولة: عملية تابي نفسها { id, status (أحرف صغيرة), order: { reference_id }, captures, refunds }.
// ما نثق بالحمولة: بعد التحقق نجلب العملية من تابي ونكمل الـcapture لو لزم (settle). أي فشل → 500 عشان تابي يعيد المحاولة.
import { json, readJson, REF_RE } from '../_shared/http.ts';
import { settle } from '../_shared/tabby.ts';

function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const secret = Deno.env.get('TABBY_WEBHOOK_SECRET') ?? '';
  const key = req.headers.get('x-auth-key') ?? '';
  if (!secret || !key || !safeEqual(key, secret)) return json({ error: 'unauthorized' }, 401);

  const body = await readJson<{ id?: string; status?: string; order?: { reference_id?: string } }>(req);
  const ref = body.order?.reference_id ?? '', id = body.id ?? '';
  if (!REF_RE.test(ref) || !id) return json({ ok: true, ignored: body.status ?? null });
  try {
    const r = await settle(ref, id);
    return json({ ok: true, event: body.status ?? null, status: r.status, payment_status: r.payment_status });
  } catch (e) {
    console.error('tabby-webhook', e);
    return json({ error: 'retry' }, 500);
  }
});
