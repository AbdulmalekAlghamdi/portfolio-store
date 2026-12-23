// ينشئ جلسة تابي (قسّمها على 4) لطلب ويرجّع رابط صفحة تابي. المدخل: { ref }.
// المخرج: { checkout_url, payment_id } أو { paid: true } أو { rejected: true, error } لو تابي ما وافق على العميل/المبلغ.
// صفحة الدفع تستدعيها من لحظة فتحها (تقييم مسبق كما توصي تابي)، فنعيد الجلسة نفسها لو كانت حديثة.
import { json, preflight, readJson, REF_RE } from '../_shared/http.ts';
import { admin, getOrder, lastPayment, packageName, recordPayment, type Order } from '../_shared/db.ts';
import { createSession, MERCHANT, money, REJECT_MSG } from '../_shared/tabby.ts';

const SITE = (Deno.env.get('SITE_URL') ?? 'https://wajhah.site').replace(/\/$/, '');
const FRESH = 15 * 60 * 1000;   // جلسة تابي تنتهي بعد 20 دقيقة؛ نعيد استخدامها لو عمرها أقل من 15
const CV_NAME = 'إنشاء سيرة ذاتية';

async function reusable(o: Order) {
  const last = await lastPayment(o.id, 'tabby');
  if (!last || last.status !== 'pending') return null;
  const url = String(last.raw?.web_url ?? '');
  if (!url || Date.now() - Date.parse(last.created_at) > FRESH) return null;
  return { checkout_url: url, payment_id: last.provider_ref };
}

Deno.serve(async (req) => {
  const pf = preflight(req); if (pf) return pf;
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const { ref } = await readJson<{ ref?: string }>(req);
  if (!ref || !REF_RE.test(ref)) return json({ error: 'رقم الطلب غير صحيح' }, 400);
  try {
    const o = await getOrder(ref);
    if (!o) return json({ error: 'الطلب غير موجود' }, 404);
    if (o.payment_status === 'paid') return json({ paid: true });
    if (o.status === 'cancelled') return json({ error: 'الطلب ملغي' }, 409);

    const again = await reusable(o).catch(() => null);
    if (again) return json(again);

    const [pkg, { data: addon }] = await Promise.all([packageName(o.package), admin().from('addons').select('price').eq('id', 'cv').maybeSingle()]);
    const cvPrice = Number(addon?.price ?? 0), pkgPrice = o.amount - (o.cv_service ? cvPrice : 0);
    const items: Record<string, unknown>[] = [{
      reference_id: `${o.ref}-pkg`, title: `موقع بورتفوليو — باقة ${pkg}`, description: 'تصميم وبرمجة ورفع موقع شخصي (خدمة رقمية)',
      quantity: 1, unit_price: money(pkgPrice), category: 'Digital services', product_url: `${SITE}/#packages`, is_refundable: true,
    }];
    if (o.cv_service && cvPrice > 0) items.push({ reference_id: `${o.ref}-cv`, title: CV_NAME, quantity: 1, unit_price: money(cvPrice), category: 'Digital services', is_refundable: true });

    const back = (s: string) => `${SITE}/pay/?ref=${o.ref}&tabby=${s}`;
    const payload = {
      lang: 'ar', merchant_code: MERCHANT,
      merchant_urls: { success: back('success'), cancel: back('cancel'), failure: back('failure') },
      payment: {
        amount: money(o.amount), currency: o.currency, description: `واجهة — طلب ${o.ref} (باقة ${pkg})`,
        buyer: { name: o.name, phone: '+' + o.phone, email: o.email || `${o.phone}@wajhah.site` },   // ما نجمع إيميل في الطلب؛ تابي يطلبه إلزاميًا
        buyer_history: { registered_since: o.created_at, loyalty_level: 0 },
        /* خدمة رقمية بدون شحن: تابي يطلب عنوانًا إلزاميًا في المخطط */
        shipping_address: { city: 'Saudi Arabia', address: 'Digital service — no shipping', zip: '00000' },
        order: { reference_id: o.ref, items, tax_amount: money(0), shipping_amount: money(0), discount_amount: money(0) },
        meta: { order_id: o.ref, customer: o.phone },
      },
    };
    const r = await createSession(payload);
    if (!r.ok) {
      console.error('tabby-checkout', r.status, JSON.stringify(r.data).slice(0, 600));
      return json({ error: 'تابي غير متاح حاليًا' }, 502);
    }
    const cfg = r.data.configuration as { available_products?: { installments?: { web_url?: string }[] }; products?: { installments?: { rejection_reason?: string | null } } } | undefined;
    const url = cfg?.available_products?.installments?.[0]?.web_url;
    const payment = r.data.payment as { id?: string } | undefined;
    if (r.data.status === 'rejected' || !url || !payment?.id) {
      const reason = String(cfg?.products?.installments?.rejection_reason ?? 'not_available');
      return json({ rejected: true, reason, error: REJECT_MSG[reason] ?? REJECT_MSG.not_available });
    }
    await recordPayment({ ref: o.ref, provider: 'tabby', providerRef: payment.id, status: 'pending', amount: o.amount, currency: o.currency, raw: { session_id: r.data.id ?? null, web_url: url, status: 'CREATED' } });
    return json({ checkout_url: url, payment_id: payment.id });
  } catch (e) {
    console.error('tabby-checkout', e);
    return json({ error: 'تعذّر إنشاء جلسة تابي' }, 502);
  }
});
