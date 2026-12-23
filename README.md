# واجهة — متجر البورتفوليو

موقع ثابت (HTML/CSS/JS) بدون بناء ولا حزم. يشتغل من أي استضافة ملفات (GitHub Pages، Vercel، Netlify).

## الملفات

| الملف | وش فيه |
|---|---|
| `index.html` | هيكل الصفحة والنصوص الثابتة (الهيرو، «وش يجيك»، كيف نشتغل، نموذج الطلب). |
| `js/config.js` | **كل اللي تحتاج تغيّره عادةً**: اسم المتجر، رقم الواتساب والإيميل، الباقات والأسعار (مع `support` شهور الدعم و`edits` عدد التعديلات)، العوالم (التصاميم)، الأعمال الأخرى، الأسئلة الشائعة. |
| `js/store.js` | الحركة والتفاعل: خلفية WebGL، التمرير الناعم (Lenis)، تثبيت العوالم (GSAP)، نموذج الطلب. |
| `css/store.css` | التنسيق كامل. الخطوط: Zain (عناوين) + IBM Plex Sans Arabic (نصوص) + JetBrains Mono (أرقام). |
| `assets/work/` | صور التصاميم والمواقع (JPG). |
| `assets/brand/` | الشعار للويب (`wordmark-dark.png` / `wordmark-light.png` / `mark-dark.png`)، الأيقونات (favicon + apple-touch-icon)، وصورة المشاركة `og.png`. |
| `brand/` | دليل الهوية كما هو: `README.md` (الرسالة، الصوت، العبارات المعتمدة، الجمهور)، `tokens.css` / `tokens.json` (الألوان والخطوط والمسافات)، `components.css` (الزر، الكبسولة، البطاقة، التوهج، الرقم الكبير)، و`logos/` الأصلية بدقة عالية. |
| `terms.html` + `css/legal.css` | صفحة الشروط والأحكام وسياسة الخصوصية والاسترجاع (مطلوبة لبوابات الدفع). الاسم والمدينة ورقم وثيقة العمل الحر وتاريخ التحديث من `config.js → legal`. |
| `account/` + `css/account.css` + `js/account.js` | صفحة «حسابي» (wajhah.site/account): دخول برقم الجوال وكود، «طلباتي» للعميل، ولوحة الأدمن لرقمك على نفس الرابط. |
| `js/db.js` | تحميل مكتبة Supabase عند الحاجة فقط + أدوات مشتركة (تنسيق الجوال، الرقم المرجعي WJ-XXXXX، أسماء الحالات). |
| `supabase/schema.sql` | قاعدة البيانات: الباقات، الأدمن، الطلبات، المدفوعات، دوال `create_order` / `order_for_payment` / `record_payment`، مخزن السير الذاتية، والصلاحيات (RLS). يُلصق مرة وحدة في SQL Editor. |
| `pay/` + `css/pay.css` + `js/pay.js` | صفحة الدفع (wajhah.site/pay/?ref=WJ-XXXXX): ملخّص الطلب وطرق الدفع (مُيسّر، تمارا، تابي لاحقًا، تحويل بنكي) والتحقق بعد الرجوع من البوابة. |
| `supabase/functions/` | دوال Supabase Edge Functions (الجزء السرّي من الدفع والرسائل): `moyasar-verify`، `moyasar-webhook`، `tamara-checkout`، `tamara-webhook`، `tamara-verify`، `send-sms`. تُنشر بـ Supabase CLI (`supabase/config.toml`). |

## الهوية

الموقع مبني على «دليل هوية واجهة» (الإصدار 1.1):

- **الألوان**: ليل `#07070f` للخلفية، ورق `#f3efe8` للنص، وضوء بنفسجي `#c4b5fd` للتأكيد فقط (زر أساسي واحد في كل شاشة). الخطوط الفاصلة `#2a2840`، البطاقات `#11101d`، التوهج `#34276b`. كلها معرّفة أول `css/store.css` بنفس أسماء `brand/tokens.css`.
- **ألوان العوالم** (برتقالي إيديتوريال، بنفسجي سينمائي، ليموني أورا) تظهر فقط داخل قسم العوالم؛ باقي الصفحة يرجع للبنفسجي.
- **الخطوط**: Zain للعناوين، IBM Plex Sans Arabic للنصوص، JetBrains Mono للأرقام والتسميات الإنجليزية.
- **الشعار**: الكلمة الكاملة لا تقل عن 120px عرض (في الموقع 40px ارتفاع)، وتحتها مساحة آمنة. لا تغيّر خطها ولا نقطتها ولا تضيف ظل.
- **الصوت والعبارات**: «اطلب موقعك» · «شوف العوالم» · «كلّمنا واتساب» · «ابدأ بـ 199 ر.س». بدون إيموجي ولا علامات تعجب.

## إضافة تصميم (عالم) جديد

1. حط صورتين في `assets/work/`: واحدة سطح مكتب 1600px عرض، وواحدة جوال 640px عرض (واختياريًا صورة جوال طويلة للتمرير داخل الشاشة).
2. انسخ أي عنصر داخل `worlds` في `js/config.js` وعدّل: `id`، `name`، `en`، الوصف، الوسوم، السعر، الألوان (`palette` أربعة ألوان للخلفية، `accent` لون الأزرار، `ink` لون النص فوق الأزرار)، ومسارات الصور.
3. خلاص. العالم يطلع في القسم المثبّت وفي شريط التنقل وفي خيارات نموذج الطلب تلقائيًا.

## وين توصل الطلبات؟

كل طلب ياخذ رقم مرجعي مثل `WJ-7K3P9` يظهر للعميل وفي الرسالة والإيميل ولوحة الأدمن.

- **واتساب**: عند الإرسال يفتح `wa.me/<رقمك>` برسالة جاهزة فيها رقم الطلب وكل تفاصيله. الرقم في `config.js → contact.whatsapp`.
- **إيميل** (نسخة احتياطية): يُرسل عبر FormSubmit إلى `contact.email`. أول مرة يجيك إيميل تفعيل من FormSubmit، اضغط رابط التفعيل مرة وحدة وبعدها كل الطلبات توصل تلقائيًا.
- **قاعدة البيانات** (Supabase): يُحفظ الطلب عبر دالة `create_order` في الخلفية، ويظهر في لوحة الأدمن وفي «طلباتي» عند العميل. لو فشل الحفظ (لا إنترنت مثلًا) واتساب والإيميل يشتغلون عادي.
- **السيرة الذاتية**: في الخطوة الأخيرة من الطلب ثلاث خيارات: يرفعها الآن (PDF أو Word حتى 10 ميجا، تُرفع فورًا إلى مخزن `cvs` الخاص في Supabase ويُحمّلها الأدمن من درج الطلب برابط موقّع)، يرسلها لاحقًا على واتساب، أو «ما عندي، سوّوا لي وحدة» وتُضاف 49 ر.س على الطلب (السعر في `config.js → addons.cv` للعرض، وفي جدول `addons` بالقاعدة للحساب الفعلي). الإجمالي يظهر في ملخّص الطلب والرسالة.

## حسابي ولوحة الأدمن (Supabase)

صفحة وحدة `account/` بنفس الرابط للكل: يكتب الزائر جواله، يوصله كود من 6 أرقام، ويدخل. لو رقمه في جدول `admins` تفتح له لوحة الأدمن (إحصائيات الشهر، كل الطلبات، تغيير الحالة والدفع والملاحظات)، وإلا يشوف طلباته فقط.

**التفعيل (مرة وحدة):**

1. **القاعدة**: Supabase → SQL Editor → الصق محتوى `supabase/schema.sql` كامل → Run. إعادة تشغيله آمنة. (لو شغّلته قبل إضافة Stream، شغّل `supabase/stream.sql` فوقه.)
2. **الإعدادات في الموقع**: `config.js → supabase` فيه رابط المشروع والمفتاح العام `sb_publishable_…`. هذا المفتاح مصمّم ليكون عامًا، والحماية من الصلاحيات (RLS) داخل القاعدة: الزائر يرسل طلب فقط، العميل يقرأ طلباته فقط، والأدمن يقرأ ويعدّل الكل. **لا تحط أبدًا** `sb_secret_…` ولا `service_role` في أي ملف هنا.
3. **إرسال الأكواد**: Authentication → Sign In / Providers → Phone → فعّله، ثم اربط خطّاف Send SMS بدالة `send-sms` (قسم «رسائل الكود» تحت). بدون هذي الخطوة صفحة الدخول تعرض «إرسال الأكواد غير مفعّل بعد».
4. **أرقام الأدمن**: في `schema.sql` رقمك مسجّل في جدول `admins` (بصيغة `9665XXXXXXXX` بدون +). لإضافة رقم ثاني: `insert into public.admins (phone, name) values ('9665…', 'الاسم');` من SQL Editor.
5. **الأسعار**: مبلغ الطلب يُحسب من جدول `packages` في القاعدة (مو من المتصفح). لو غيّرت سعر في `config.js` غيّره كذلك: `update public.packages set price = 399 where id = 'hudoor';` ونفس الشي لخدمة السيرة الذاتية: `update public.addons set price = 49 where id = 'cv';`

**الزيارات والمصادر** (قسم في لوحة الأدمن): الموقع يسجّل أحداثًا مجهولة (`view`، `order_open`، `order_submit`، `pay_view`) عبر دالة `track` في جدول `visits` مع مصدر الزيارة: من `?s=` في الرابط (مثل `wajhah.site/?s=tiktok`، وزر «روابط النشر» في اللوحة يعطيك الروابط جاهزة) أو من الموقع المُحيل تلقائيًا. المصدر يُحفظ مع الطلب كذلك، فاللوحة تعرض زوار اليوم/7 أيام/30 يوم، من فتح نموذج الطلب، نسبة التحويل، آخر 14 يوم، وجدول المصادر. زيارات الأدمن نفسه لا تُحسب بعد تسجيل دخوله. ملف التفعيل: `supabase/visits.sql` (مدمج أيضًا في `schema.sql`).

**حالات الطلب**: `new` جديد → `paid` مدفوع → `in_progress` قيد التنفيذ → `delivered` تم التسليم، أو `cancelled` ملغي. **حالات الدفع**: `unpaid` / `pending` / `paid` / `refunded` / `failed`، وطريقة الدفع `moyasar` / `tamara` / `tabby` / `bank`. تغيير حالة الدفع إلى «مدفوع» يسجّل تاريخ الدفع تلقائيًا ويحوّل الطلب من «جديد» إلى «مدفوع».

## الدفع (Stream + تمارا + تابي)

بعد إرسال الطلب يظهر زر «ادفع الآن» (لو فيه طريقة دفع مفعّلة في `config.js → payments`) يفتح `pay/?ref=WJ-XXXXX`. الصفحة تجيب مبلغ الطلب من القاعدة (`order_for_payment`)، والعميل يختار:

- **بطاقة / مدى / Apple Pay** عبر **Stream** (streampay.sa): زر «ادفع بالبطاقة» يستدعي `stream-checkout` اللي تنشئ (مرة وحدة) منتجًا في Stream لكل باقة وللسيرة الذاتية بنفس أسعار القاعدة، ثم رابط دفع للطلب (`max_number_of_payments: 1`، الرقم المرجعي في `custom_metadata.ref`) وتحوّل العميل لصفحة Stream. بعد الدفع يرجع لـ `pay/?ref=…&stream=success&payment_id=…` وتستدعي `stream-verify` (تجلب العملية من Stream وتقارن المبلغ وتسجّلها). وويبهوك `stream-webhook` (توقيع HMAC بسر `STREAM_WEBHOOK_SECRET`) يغطّي لو العميل ما رجع.
- **مُيسّر** (اختياري، معطّل): الكود باقٍ لو تحوّلت له يومًا؛ يكفي وضع المفتاح العام في `payments.moyasar.key` وإطفاء `payments.stream.enabled`.
- **تمارا**: زر يستدعي `tamara-checkout` (تنشئ جلسة عند تمارا وترجّع رابطها) → العميل يوافق عند تمارا → يرجع لـ `pay/?ref=…&tamara=success` وتستدعي `tamara-verify` (تجلب الطلب من تمارا وتسوّي authorise ثم capture وتسجّل الدفع). وويبهوك `tamara-webhook` يسوّي نفس الشي لو العميل ما رجع.
- **تحويل بنكي**: يظهر لو عبّيت `payments.bank` (الآيبان)، مع زر واتساب لإرسال الإيصال، والأدمن يغيّر حالة الدفع يدويًا.
- **تابي**: صفحة الدفع تستدعي `tabby-checkout` من لحظة فتحها (تقييم مسبق كما توصي تابي): تنشئ جلسة عند تابي (`POST /api/v2/checkout` بالمفتاح السري) وترجّع رابط صفحة تابي، ولو رفض تابي العميل أو المبلغ يتعطّل خياره مع السبب قبل ما يضغط. العميل يأكد رقمه بكود عند تابي ويرجع لـ `pay/?ref=…&tabby=success&payment_id=…` وتستدعي `tabby-verify` (تجلب العملية من تابي، تتأكد إنها لنفس الطلب، تسوّي capture كامل المبلغ بمفتاح تكرار `capture-<ref>`، وتسجّل الدفع). وويبهوك `tabby-webhook` (التحقق بـ header `X-Auth-Key` = `TABBY_WEBHOOK_SECRET`) يسوّي نفس الشي لو العميل ما رجع، ويسجّل الاسترجاع لو استرجعت من لوحة تابي. حالات تابي: `AUTHORIZED` → capture → `CLOSED` مدفوع؛ `REJECTED`/`EXPIRED` فشل. في `config.js → payments.tabby`: `enabled` يظهره للكل (بعد مفاتيح الإنتاج)، و`test: true` يظهره فقط لمن يفتح `pay/?ref=…&tabbytest=1` (لمراجعة فريق تابي قبل الإطلاق).

مبلغ الدفع يُقارن دائمًا بمبلغ الطلب في القاعدة؛ لو اختلف ما يُعتبر الطلب مدفوعًا وتنكتب ملاحظة للأدمن.

### نشر الدوال (مرة وحدة، ثم عند أي تعديل)

```bash
brew install supabase/tap/supabase
```

```bash
supabase login
```

```bash
supabase functions deploy --project-ref dkkizlymvfogstopvjyp
```

### الأسرار (Supabase → Edge Functions → Secrets)

أسهل طريقة: عبّي الملف المحلي `supabase/.env.secrets` (مستثنى من Git) ثم:

```bash
supabase secrets set --env-file supabase/.env.secrets --project-ref dkkizlymvfogstopvjyp
```

أو أضفها يدويًا من اللوحة:

| الاسم | من وين |
|---|---|
| `STREAM_API_KEY` / `STREAM_API_SECRET` | app.streampay.sa → Settings → API Keys → Create Key Pair (المفتاح والسر؛ الدالة تبني منهما x-api-key) |
| `STREAM_WEBHOOK_SECRET` | app.streampay.sa → Settings → Webhooks → أضف `https://dkkizlymvfogstopvjyp.supabase.co/functions/v1/stream-webhook` بأحداث PAYMENT_SUCCEEDED / FAILED / CANCELED / EXPIRED / REFUNDED، وانسخ secret_key اللي يعطيك |
| `MOYASAR_SECRET_KEY` / `MOYASAR_WEBHOOK_SECRET` | فقط لو فعّلت مُيسّر بدل Stream |
| `TAMARA_API_TOKEN` | إيميل تمارا / بوابة الشركاء → API Token |
| `TAMARA_NOTIFICATION_TOKEN` | نفس المكان → Notification Token |
| `TAMARA_API_URL` | `https://api.tamara.co` (الحساب الحالي مباشر)، أو `https://api-sandbox.tamara.co` لحساب تجريبي |
| `TAMARA_PAYMENT_TYPE` | اختياري: `PAY_BY_INSTALMENTS` لو «الدفع الموحّد» غير مفعّل في حسابك (وإلا اتركه) |
| `TABBY_SECRET_KEY` | من إيميل تابي: `sk_test_…` للتجربة ثم `sk_…` للإنتاج بعد اعتماد فريق تابي للربط (المفتاح العام `pk_…` يروح في `config.js → payments.tabby.publicKey`) |
| `TABBY_MERCHANT_CODE` | من نفس الإيميل (حاليًا `ZXA`) |
| `TABBY_WEBHOOK_SECRET` | قيمة عشوائية تختارها؛ تُرسل لتابي عند تسجيل الويبهوك (تحت) وتتحقق منها الدالة |
| `TABBY_API_URL` | `https://api.tabby.sa` (خادم السعودية) |
| `SITE_URL` | `https://wajhah.site` |
| `SEND_SMS_HOOK_SECRET` | من Authentication → Hooks → Send SMS بعد Generate secret |
| `AUTHENTICA_API_KEY` | مفتاح API من portal.authentica.sa (مزوّد الرسائل). اختياري: `AUTHENTICA_TEMPLATE_ID` رقم القالب و`AUTHENTICA_METHOD` (sms أو whatsapp) |

وفي بوابة شركاء تمارا: Settings → Webhooks → أضف `https://dkkizlymvfogstopvjyp.supabase.co/functions/v1/tamara-webhook` (نوع Order، الأحداث Approved وAuthorised وCaptured وDeclined وExpired وCanceled).

ويبهوك تابي ما له لوحة؛ يُسجَّل مرة وحدة لكل مفتاح (التجريبي مسجَّل؛ أعد الأمر بمفتاح الإنتاج لما يوصل):

```bash
curl -X POST https://api.tabby.sa/api/v1/webhooks -H "Authorization: Bearer sk_…" -H "X-Merchant-Code: ZXA" -H "Content-Type: application/json" -d '{"url":"https://dkkizlymvfogstopvjyp.supabase.co/functions/v1/tabby-webhook","header":{"title":"X-Auth-Key","value":"<TABBY_WEBHOOK_SECRET>"}}'
```

**تجربة تابي** (مفاتيح `sk_test_`): جوال `+966500000001` مع إيميل `otp.success@tabby.ai` ينجح، و`+966500000002` يُرفض في التقييم المسبق، و`otp.rejected@tabby.ai` يُرفض في صفحة تابي؛ كود التحقق دائمًا `8888`. الطلبات التجريبية تظهر في لوحتك بطريقة دفع «تابي» فألغِها بعد التجربة.

### رسائل الكود (SMS) عبر Authentica بدون Twilio

Supabase يرسل الكود عبر خطّاف «Send SMS»: Authentication → Hooks → Send SMS → نوع HTTPS → الرابط `https://dkkizlymvfogstopvjyp.supabase.co/functions/v1/send-sms` → Generate secret → انسخه إلى السر `SEND_SMS_HOOK_SECRET`. الدالة تتحقق من توقيع Supabase ثم تستدعي Authentica (`POST /api/v2/send-otp` مع حقل `otp`) فيرسل الكود بقالبك واسم المرسل المسجّل عندك، وSupabase هو اللي يتحقق من الكود. لازم يكون مزوّد Phone مفعّلًا في Authentication → Providers (لو طلب بيانات Twilio اكتب أي قيم، الخطّاف هو اللي يرسل).

## المعاينة محليًا

```bash
python3 -m http.server 4350
```

ثم افتح `http://localhost:4350`.

## النشر على GitHub Pages

المستودع: `AbdulmalekAlghamdi/portfolio-store`، والنشر من فرع `main` (المجلد الجذر). أي تعديل:

```bash
git add -A && git commit -m "وصف التعديل" && git push origin main
```

ويظهر خلال دقيقة على الدومين **wajhah.site** (ملف `CNAME` في الجذر يربط الدومين بـ GitHub Pages؛ لا تحذفه). الرابط القديم abdulmalekalghamdi.github.io/portfolio-store يحوّل تلقائيًا للدومين.

## ختم «متجر موثّق»

المتجر موثّق لدى المركز السعودي للأعمال. الختم الظاهر أسفل يسار الصفحة (في الرئيسية والشروط) مبني بخط الموقع وهويته: زر «متجر موثّق» يفتح بطاقة فيها شعار المركز، اسم المتجر، رمز QR الرسمي، رقم الشهادة، ورابط التحقق. العناصر: الوسم `<div class="seal">` آخر الصفحتين، التنسيق آخر `css/store.css` تحت `.seal`، السلوك في `js/seal.js`، ورقم الشهادة ورابط التحقق في `config.js → legal.sbc`. الصور في `assets/brand/sbc-*` (شعار المركز، النسخة الفاتحة، الشعار الصغير، ورمز QR المأخوذ من ختم المركز).

الختم الرسمي من المركز (`<div class="sbc-verify-seal" data-token=…>` + `seal.js`) ما زال في الصفحة لكن مخفيًا بصريًا، لأن ملفات الخط داخله ما تتحمّل من سيرفر المركز فيظهر بخط النظام. لو احتجت تُظهره كما هو احذف سطر `.sbc-seal-frame{…}` من `store.css`. الـtoken عام ومخصّص للعرض فقط (ليس سرًا).

> لا يحتوي المشروع على أي مفاتيح سرية: الموقع ثابت بالكامل، ومفتاح Supabase الموجود في `config.js` هو المفتاح العام (publishable) المصمّم للعرض في المتصفح، والصلاحيات محكومة من القاعدة (RLS). المفاتيح السرية (Supabase secret، مُيسّر، تمارا، Twilio) تبقى في إعدادات Supabase فقط.
