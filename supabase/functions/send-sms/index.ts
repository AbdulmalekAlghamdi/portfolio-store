// خطّاف Supabase «Send SMS» (Authentication → Hooks → Send SMS → HTTPS): يستلم رقم الجوال والكود من Supabase
// ويرسله عبر Authentica (authentica.sa) بدل Twilio. التحقق بتوقيع Standard Webhooks (SEND_SMS_HOOK_SECRET).
//
// الأسرار المطلوبة (Edge Functions → Secrets):
//   SEND_SMS_HOOK_SECRET    = v1,whsec_…  (من صفحة الخطّاف بعد Generate secret)
//   AUTHENTICA_API_KEY      = مفتاح API من portal.authentica.sa (يبدأ بـ $2y$…)
//   AUTHENTICA_TEMPLATE_ID  = اختياري، رقم القالب من لوحة Authentica (الافتراضي 1)
//   AUTHENTICA_METHOD       = اختياري، sms (افتراضي) أو whatsapp
//
// Authentica يرسل الكود اللي نعطيه إياه (حقل otp) بقالبه واسم المرسل المسجّل عندك، وSupabase هو اللي يتحقق من الكود بعدين.
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0';

const env = (k: string, d = '') => Deno.env.get(k) ?? d;
const AUTHENTICA = 'https://api.authentica.sa/api/v2/send-otp';

Deno.serve(async (req) => {
  const ok = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
  const fail = (msg: string, code = 500) => ok({ error: { http_code: code, message: msg } }, code);
  if (req.method !== 'POST') return fail('method', 405);

  const raw = await req.text();
  let data: { user?: { phone?: string }; sms?: { otp?: string } };
  try {
    const secret = env('SEND_SMS_HOOK_SECRET').replace('v1,whsec_', '');
    if (!secret) return fail('SEND_SMS_HOOK_SECRET غير مضبوط');
    data = new Webhook(secret).verify(raw, Object.fromEntries(req.headers)) as typeof data;
  } catch (e) { console.warn('send-sms bad signature', String(e)); return fail('invalid signature', 401); }

  const digits = (data.user?.phone ?? '').replace(/\D/g, ''), otp = data.sms?.otp ?? '';
  if (!digits || !otp) return fail('missing phone/otp', 400);
  const key = env('AUTHENTICA_API_KEY');
  if (!key) return fail('AUTHENTICA_API_KEY غير مضبوط');

  const body: Record<string, unknown> = { method: env('AUTHENTICA_METHOD', 'sms'), phone: '+' + digits, otp };
  const tpl = Number(env('AUTHENTICA_TEMPLATE_ID'));
  if (tpl > 0) body.template_id = tpl;

  try {
    const r = await fetch(AUTHENTICA, {
      method: 'POST',
      headers: { 'X-Authorization': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await r.text();
    let res: { success?: boolean; message?: string } = {};
    try { res = JSON.parse(text); } catch { /* نص غير JSON */ }
    if (!r.ok || res.success === false) {
      console.error('authentica', r.status, text.slice(0, 300));
      return fail('مزوّد الرسائل رفض الإرسال: ' + (res.message ?? r.status), 502);
    }
    console.log('sms sent to ***' + digits.slice(-4), r.status);
    return ok({});
  } catch (e) { console.error('authentica', e); return fail('تعذّر الاتصال بمزوّد الرسائل', 502); }
});
