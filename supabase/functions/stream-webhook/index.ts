// ويبهوك Stream (app.streampay.sa → Settings → Webhooks): PAYMENT_SUCCEEDED / FAILED / CANCELED / EXPIRED / REFUNDED.
// التحقق: X-Webhook-Signature = "t=<timestamp>,v1=<hex hmac-sha256(secret, `${t}.${rawBody}`)>" بسر STREAM_WEBHOOK_SECRET.
import { json } from '../_shared/http.ts';
import { settlePayment } from '../_shared/stream.ts';

const REF_RE = /^WJ-[A-Z2-9]{5}$/;
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
async function valid(secret: string, raw: string, header: string) {
  const parts = Object.fromEntries(header.split(',').map((kv) => { const i = kv.indexOf('='); return [kv.slice(0, i).trim(), kv.slice(i + 1).trim()]; }));
  if (!parts.t || !parts.v1) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${parts.t}.${raw}`)));
  if (sig.length !== parts.v1.length) return false;
  let diff = 0; for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ parts.v1.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const secret = Deno.env.get('STREAM_WEBHOOK_SECRET') ?? '';
  const raw = await req.text();
  if (!secret || !(await valid(secret, raw, req.headers.get('x-webhook-signature') ?? ''))) return json({ error: 'unauthorized' }, 401);
  let body: { event_type?: string; entity_type?: string; entity_id?: string; data?: { payment?: { id?: string }; metadata?: { ref?: string } } } = {};
  try { body = JSON.parse(raw); } catch { return json({ error: 'bad json' }, 400); }
  const type = body.event_type ?? '', ref = body.data?.metadata?.ref ?? '', paymentId = body.data?.payment?.id ?? (body.entity_type === 'PAYMENT' ? body.entity_id : '') ?? '';
  if (!type.startsWith('PAYMENT_') || !REF_RE.test(ref) || !paymentId) return json({ ok: true, ignored: type });
  try {
    const r = await settlePayment(ref, paymentId);
    return json({ ok: true, event: type, payment_status: r.payment_status });
  } catch (e) {
    console.error('stream-webhook', e);
    return json({ error: 'retry' }, 500);   // Stream يعيد المحاولة
  }
});
