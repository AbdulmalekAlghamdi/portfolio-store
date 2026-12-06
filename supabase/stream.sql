-- واجهة — إضافة بوابة Stream (streampay.sa) للدفع بالبطاقة/مدى/Apple Pay
-- شغّله مرة وحدة في SQL Editor (لو شغّلت schema.sql قبل). إعادة تشغيله آمنة.

-- Stream يحتاج «منتج» لكل سعر؛ نحفظ رقم المنتج مع السعر اللي أُنشئ به، ولو تغيّر السعر تُنشئ الدالة منتجًا جديدًا تلقائيًا
alter table public.packages add column if not exists stream_product_id text;
alter table public.packages add column if not exists stream_price int;
alter table public.addons   add column if not exists stream_product_id text;
alter table public.addons   add column if not exists stream_price int;

-- السماح بـ stream كبوابة
alter table public.orders   drop constraint if exists orders_payment_method_check;
alter table public.orders   add  constraint orders_payment_method_check check (payment_method in ('stream','moyasar','tamara','tabby','bank'));
alter table public.payments drop constraint if exists payments_provider_check;
alter table public.payments add  constraint payments_provider_check check (provider in ('stream','moyasar','tamara','tabby'));
