// ينشئ رابط دفع Stream (بطاقة / مدى / Apple Pay) لطلب ويرجّع رابط صفحة الدفع عند Stream.
// المدخل: { ref }. المخرج: { url } أو { paid: true }.
import { json, preflight, readJson, REF_RE } from '../_shared/http.ts';
import { admin, getOrder, packageName, recordPayment } from '../_shared/db.ts';
import { api, ensureProduct, findOrCreateConsumer } from '../_shared/stream.ts';

const SITE = (Deno.env.get('SITE_URL') ?? 'https://wajhah.site').replace(/\/$/, '');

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
    const { data: addon } = await admin().from('addons').select('name, price').eq('id', 'cv').maybeSingle();
    const cvPrice = Number(addon?.price ?? 0), pkgPrice = o.amount - (o.cv_service ? cvPrice : 0);
    const items: { product_id: string; quantity: number }[] = [{ product_id: await ensureProduct('packages', o.package, `باقة ${pkg} — موقع بورتفوليو`, pkgPrice), quantity: 1 }];
    if (o.cv_service && cvPrice > 0) items.push({ product_id: await ensureProduct('addons', 'cv', String(addon?.name ?? 'إنشاء سيرة ذاتية'), cvPrice), quantity: 1 });
    const consumer = await findOrCreateConsumer(o.name, o.phone, o.email);

    const back = (s: string) => `${SITE}/pay/?ref=${o.ref}&stream=${s}`;
    const r = await api('/payment_links', 'POST', {
      name: `واجهة — طلب ${o.ref}`, description: `باقة ${pkg}${o.cv_service ? ' + إنشاء سيرة ذاتية' : ''}`,
      currency: o.currency, items, max_number_of_payments: 1,
      valid_until: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString(),
      contact_information_type: 'PHONE', ...(consumer ? { organization_consumer_id: consumer } : {}),
      success_redirect_url: back('success'), failure_redirect_url: back('failure'),
      custom_metadata: { ref: o.ref },
    });
    if (!r.ok || !r.data.url) {
      console.error('stream-checkout', r.status, JSON.stringify(r.data).slice(0, 600));
      return json({ error: 'Stream ما قبل إنشاء رابط الدفع حاليًا' }, 502);
    }
    await recordPayment({ ref: o.ref, provider: 'stream', providerRef: `link:${r.data.id}`, status: 'pending', amount: o.amount, currency: o.currency, raw: { link_status: r.data.status ?? null, url: r.data.url } });
    return json({ url: r.data.url, link_id: r.data.id });
  } catch (e) {
    console.error('stream-checkout', e);
    return json({ error: 'تعذّر إنشاء رابط الدفع' }, 502);
  }
});
