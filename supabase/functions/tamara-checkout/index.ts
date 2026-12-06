// ينشئ جلسة دفع تمارا لطلب (بالرقم المرجعي) ويرجّع رابط الانتقال.
// المدخل: { ref }. المخرج: { checkout_url } أو { paid: true } لو الطلب مدفوع أصلًا.
import { json, preflight, readJson, REF_RE } from '../_shared/http.ts';
import { admin, getOrder, packageName, recordPayment } from '../_shared/db.ts';
import { createCheckout } from '../_shared/tamara.ts';

const SITE = (Deno.env.get('SITE_URL') ?? 'https://wajhah.site').replace(/\/$/, '');
const CV_NAME = 'إنشاء سيرة ذاتية';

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

    const pkg = await packageName(o.package);
    const { data: addon } = await admin().from('addons').select('price').eq('id', 'cv').maybeSingle();
    const cvPrice = Number(addon?.price ?? 0);
    const pkgPrice = o.amount - (o.cv_service ? cvPrice : 0);
    const money = (n: number) => ({ amount: Number(n.toFixed(2)), currency: o.currency });
    const [first, ...rest] = o.name.trim().split(/\s+/);
    const items: Record<string, unknown>[] = [{
      reference_id: `${o.ref}-pkg`, type: 'Digital', name: `موقع بورتفوليو — باقة ${pkg}`, sku: o.package, quantity: 1,
      unit_price: money(pkgPrice), total_amount: money(pkgPrice), item_url: `${SITE}/#packages`,
    }];
    if (o.cv_service && cvPrice > 0) items.push({ reference_id: `${o.ref}-cv`, type: 'Digital', name: CV_NAME, sku: 'cv', quantity: 1, unit_price: money(cvPrice), total_amount: money(cvPrice) });

    const back = (s: string) => `${SITE}/pay/?ref=${o.ref}&tamara=${s}`;
    const payload: Record<string, unknown> = {
      order_reference_id: o.ref, order_number: o.ref, description: `واجهة — طلب ${o.ref} (باقة ${pkg})`,
      country_code: 'SA', locale: 'ar_SA', platform: 'web', is_mobile: false,
      total_amount: money(o.amount), shipping_amount: money(0), tax_amount: money(0),
      consumer: { first_name: first, last_name: rest.join(' ') || first, phone_number: o.phone.replace(/^966/, ''), ...(o.email ? { email: o.email } : {}) },
      items, risk_assessment: {},
      merchant_url: { success: back('success'), failure: back('failure'), cancel: back('cancel') },
    };
    const pt = Deno.env.get('TAMARA_PAYMENT_TYPE');           // اتركه فاضي لو «الدفع الموحّد» مفعّل في حسابك
    if (pt) { payload.payment_type = pt; if (pt === 'PAY_BY_INSTALMENTS') payload.instalments = Number(Deno.env.get('TAMARA_INSTALMENTS') ?? 4); }

    const r = await createCheckout(payload);
    if (!r.ok || !r.data.checkout_url) {
      console.error('tamara-checkout', r.status, JSON.stringify(r.data).slice(0, 500));
      return json({ error: 'تمارا ما قبلت الطلب حاليًا', detail: r.data.message ?? null }, 502);
    }
    await recordPayment({ ref: o.ref, provider: 'tamara', providerRef: String(r.data.order_id), status: 'pending', amount: o.amount, currency: o.currency, raw: { checkout_id: r.data.checkout_id ?? null, status: r.data.status ?? 'new' } });
    return json({ checkout_url: r.data.checkout_url, order_id: r.data.order_id });
  } catch (e) {
    console.error('tamara-checkout', e);
    return json({ error: 'تعذّر إنشاء جلسة تمارا' }, 502);
  }
});
