// ويبهوك تمارا (Partners Portal → Settings → Webhooks، نوع Order). التحقق بتوكن JWT (HS256) موقّع بـ TAMARA_NOTIFICATION_TOKEN،
// يجي في Authorization: Bearer أو ?tamaraToken=. بعد التحقق: approved → authorise → capture → مدفوع.
import * as jose from 'npm:jose@5';
import { json, readJson } from '../_shared/http.ts';
import { settle } from '../_shared/tamara.ts';

const REF_RE = /^WJ-[A-Z2-9]{5}$/;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const secret = Deno.env.get('TAMARA_NOTIFICATION_TOKEN') ?? '';
  const url = new URL(req.url);
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '') || url.searchParams.get('tamaraToken') || '';
  if (!secret || !token) return json({ error: 'unauthorized' }, 401);
  try { await jose.jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ['HS256'] }); }
  catch (e) { console.warn('tamara-webhook bad token', String(e)); return json({ error: 'unauthorized' }, 401); }

  const body = await readJson<{ order_id?: string; order_reference_id?: string; event_type?: string }>(req);
  const ref = body.order_reference_id ?? '', id = body.order_id ?? '';
  if (!REF_RE.test(ref) || !id) return json({ ok: true, ignored: body.event_type ?? null });
  try {
    const r = await settle(ref, id);
    return json({ ok: true, event: body.event_type ?? null, status: r.status, payment_status: r.payment_status });
  } catch (e) {
    console.error('tamara-webhook', e);
    return json({ error: 'retry' }, 500);
  }
});
