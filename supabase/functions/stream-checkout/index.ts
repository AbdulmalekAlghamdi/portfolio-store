// ينشئ رابط دفع Stream (بطاقة / مدى / Apple Pay) لطلب ويرجّع رابط صفحة الدفع عند Stream.
// المدخل: { ref }. المخرج: { url, link_id } أو { paid: true }.
// للسرعة: لو فيه رابط سابق لنفس الطلب ما زال صالحًا نرجّعه كما هو، وإلا ننشئ المنتجات والعميل بالتوازي ثم الرابط.
import { json, preflight, readJson, REF_RE } from '../_shared/http.ts';
import { admin, getOrder, lastPayment, packageName, recordPayment, type Order } from '../_shared/db.ts';
import { api, ensureProduct, findOrCreateConsumer, getLink, settleByLink } from '../_shared/stream.ts';

const SITE = (Deno.env.get('SITE_URL') ?? 'https://wajhah.site').replace(/\/$/, '');
const LINK_TTL = 3 * 24 * 3600 * 1000;          // صلاحية رابط الدفع
const REUSE_MIN = 6 * 3600 * 1000;              // ما نعيد رابطًا باقي على انتهائه أقل من 6 ساعات
const FRESH = 15 * 60 * 1000;                   // رابط أُنشئ قبل أقل من 15 دقيقة نرجّعه بدون سؤال Stream (الطلب غير مدفوع أصلًا)

/* رابط سابق لنفس الطلب ما زال فعّالًا عند Stream؟ (طلب واحد للقاعدة + طلب واحد لـ Stream بدل أربعة) */
async function reusable(o: Order): Promise<Record<string, unknown> | null> {
  const last = await lastPayment(o.id, 'stream');
  if (!last || last.status !== 'pending' || !last.provider_ref.startsWith('link:')) return null;
  const url = String(last.raw?.url ?? ''), until = Date.parse(String(last.raw?.valid_until ?? ''));
  if (!url || !(until > Date.now() + REUSE_MIN)) return null;
  const id = last.provider_ref.slice(5);
  if (Date.now() - Date.parse(last.created_at) < FRESH) return { url, link_id: id };
  const l = await getLink(id);
  if (!l.ok) return null;
  if (l.data.status === 'COMPLETED') {              // انقفل بدفعة ما وصلنا إشعارها بعد
    const s = await settleByLink(o.ref, id);
    return s.payment_status === 'paid' ? { paid: true } : null;
  }
  return l.data.status === 'ACTIVE' ? { url, link_id: id } : null;
}

/* منتجات Stream للباقة (+ السيرة الذاتية) — القراءات من القاعدة بالتوازي */
async function buildItems(o: Order) {
  const [pkg, { data: addon }] = await Promise.all([
    packageName(o.package),
    admin().from('addons').select('name, price').eq('id', 'cv').maybeSingle(),
  ]);
  const cvPrice = Number(addon?.price ?? 0), pkgPrice = o.amount - (o.cv_service ? cvPrice : 0);
  const jobs = [ensureProduct('packages', o.package, `باقة ${pkg} — موقع بورتفوليو`, pkgPrice)];
  if (o.cv_service && cvPrice > 0) jobs.push(ensureProduct('addons', 'cv', String(addon?.name ?? 'إنشاء سيرة ذاتية'), cvPrice));
  const ids = await Promise.all(jobs);
  return { pkg, items: ids.map((product_id) => ({ product_id, quantity: 1 })) };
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

    const again = await reusable(o).catch((e) => { console.warn('stream reuse', String(e)); return null; });
    if (again) return json(again);

    const [{ pkg, items }, consumer] = await Promise.all([buildItems(o), findOrCreateConsumer(o.name, o.phone, o.email)]);
    const validUntil = new Date(Date.now() + LINK_TTL).toISOString();
    const back = (s: string) => `${SITE}/pay/?ref=${o.ref}&stream=${s}`;
    const r = await api('/payment_links', 'POST', {
      name: `واجهة — طلب ${o.ref}`, description: `باقة ${pkg}${o.cv_service ? ' + إنشاء سيرة ذاتية' : ''}`,
      currency: o.currency, items, max_number_of_payments: 1, valid_until: validUntil,
      contact_information_type: 'PHONE', ...(consumer ? { organization_consumer_id: consumer } : {}),
      success_redirect_url: back('success'), failure_redirect_url: back('failure'),
      custom_metadata: { ref: o.ref },
    });
    if (!r.ok || !r.data.url) {
      console.error('stream-checkout', r.status, JSON.stringify(r.data).slice(0, 600));
      return json({ error: 'Stream ما قبل إنشاء رابط الدفع حاليًا' }, 502);
    }
    await recordPayment({
      ref: o.ref, provider: 'stream', providerRef: `link:${r.data.id}`, status: 'pending', amount: o.amount, currency: o.currency,
      raw: { link_status: r.data.status ?? null, url: r.data.url, valid_until: validUntil },
    });
    return json({ url: r.data.url, link_id: r.data.id });
  } catch (e) {
    console.error('stream-checkout', e);
    return json({ error: 'تعذّر إنشاء رابط الدفع' }, 502);
  }
});
