-- واجهة — قاعدة الطلبات وحساب العميل ولوحة الأدمن (wajhah.site/account)
-- شغّل هذا الملف مرة وحدة في Supabase > SQL Editor على مشروع «wajhah».
-- إعادة تشغيله آمنة (كل شي if not exists / or replace).
--
-- وش يسوي:
--   packages  : الباقات وأسعارها (المصدر الموثوق لمبلغ الطلب؛ لو غيّرت سعر في config.js غيّره هنا كذلك)
--   addons    : خدمات إضافية (cv = إنشاء سيرة ذاتية 49 ر.س)
--   bucket cvs: ملفات السير الذاتية المرفوعة من نموذج الطلب (خاص؛ ما يفتحه إلا الأدمن)
--   payments  : سجل عمليات الدفع من البوابات (Stream / تمارا / تابي / مُيسّر) مربوط بالطلب
--   order_for_payment(): بيانات مختصرة للطلب تعرضها صفحة الدفع (بدون بيانات شخصية)
--   record_payment()   : تسجّلها دوال Supabase Edge Functions فقط (مفتاح الخدمة) بعد التحقق من البوابة
--   admins    : أرقام الجوال اللي تفتح لوحة الأدمن (نفس صفحة الدخول)
--   orders    : الطلبات، كل طلب برقم مرجعي WJ-XXXXX وحالة تنفيذ وحالة دفع
--   create_order(): دالة يستدعيها الموقع عند إرسال الطلب (بدون تسجيل دخول) وتتحقق من البيانات وتحسب المبلغ
--   is_admin()    : هل الرقم المسجّل دخوله أدمن؟
--
-- الصلاحيات (RLS):
--   زائر (anon)            : يرسل طلب عبر create_order فقط، ويقرأ الباقات. ما يقرأ أي طلب.
--   عميل مسجّل بجواله      : يقرأ طلباته فقط (نفس رقم الجوال)، ما يعدّل.
--   أدمن (رقمه في admins)  : يقرأ كل الطلبات ويعدّل الحالة والدفع والملاحظات.

create extension if not exists pgcrypto;

-- ===== الباقات =====
create table if not exists public.packages (
  id text primary key,                 -- lamha / hudoor / alama (نفس config.js)
  name text not null,
  price int not null check (price >= 0),
  active boolean not null default true,
  stream_product_id text,              -- منتج Stream المقابل (تنشئه دالة stream-checkout تلقائيًا)
  stream_price int
);
insert into public.packages (id, name, price) values
  ('lamha',  'لمحة',  199),
  ('hudoor', 'حضور', 399),
  ('alama',  'علامة', 599)
on conflict (id) do update set name = excluded.name, price = excluded.price;

-- ===== الخدمات الإضافية =====
create table if not exists public.addons (
  id text primary key,                 -- cv
  name text not null,
  price int not null check (price >= 0),
  active boolean not null default true,
  stream_product_id text,
  stream_price int
);
insert into public.addons (id, name, price) values ('cv', 'إنشاء سيرة ذاتية', 49)
on conflict (id) do update set name = excluded.name, price = excluded.price;

-- ===== الأدمن =====
create table if not exists public.admins (
  phone text primary key check (phone ~ '^9665[0-9]{8}$'),   -- بدون + (مثل Supabase Auth)
  name text,
  created_at timestamptz not null default now()
);
insert into public.admins (phone, name) values ('966568728387', 'عبدالملك') on conflict (phone) do nothing;

-- ===== الطلبات =====
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique check (ref ~ '^WJ-[A-Z2-9]{5}$'),  -- الرقم المرجعي اللي يشوفه العميل وفي رسالة واتساب
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- العميل
  name text not null check (char_length(name) between 2 and 120),
  phone text not null check (phone ~ '^9665[0-9]{8}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  user_id uuid references auth.users(id) on delete set null,
  -- الطلب
  package text not null references public.packages(id),
  world text,                                                 -- اسم التصميم كما اختاره
  amount int not null check (amount >= 0),                    -- بالريال، من جدول packages
  currency text not null default 'SAR',
  details jsonb not null default '{}'::jsonb,                 -- المجال، اللغة، الدومين، التسليم، الروابط، الملاحظات
  cv_service boolean not null default false,                  -- طلب إنشاء سيرة ذاتية (+49)
  cv_path text,                                               -- مسار الملف المرفوع في bucket cvs
  -- الحالات
  status text not null default 'new'
    check (status in ('new','paid','in_progress','delivered','cancelled')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','pending','paid','refunded','failed')),
  payment_method text check (payment_method in ('stream','moyasar','tamara','tabby','bank')),
  payment_ref text,                                           -- رقم العملية عند البوابة
  paid_at timestamptz,
  admin_notes text,
  source text                                                 -- مصدر الزيارة اللي جاء منها الطلب (linkedin / tiktok / …)
);
alter table public.orders add column if not exists cv_service boolean not null default false;
alter table public.orders add column if not exists cv_path text;
alter table public.orders add column if not exists source text;
create index if not exists orders_phone_idx on public.orders (phone);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);

-- updated_at تلقائي + paid_at عند أول دفع + الحالة تصير «مدفوع» لو كانت «جديد»
create or replace function public.orders_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if new.payment_status = 'paid' and (old.payment_status is distinct from 'paid') then
    new.paid_at := coalesce(new.paid_at, now());
    if new.status = 'new' then new.status := 'paid'; end if;
  end if;
  return new;
end $$;
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.orders_touch();

-- ===== الدوال =====
-- رقم الجوال المسجّل دخوله (من التوكن)، بدون +
create or replace function public.jwt_phone() returns text
language sql stable as $$
  select regexp_replace(coalesce(auth.jwt() ->> 'phone', ''), '\D', '', 'g')
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where a.phone = public.jwt_phone())
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- تنسيق الجوال السعودي إلى 9665XXXXXXXX (يقبل 05x، 5x، +9665x، 009665x)
create or replace function public.normalize_phone(p text) returns text
language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if d ~ '^00' then d := substr(d, 3); end if;
  if d ~ '^05[0-9]{8}$' then d := '966' || substr(d, 2); end if;
  if d ~ '^5[0-9]{8}$' then d := '966' || d; end if;
  if d ~ '^9665[0-9]{8}$' then return d; end if;
  return null;
end $$;

-- إنشاء طلب من الموقع (زائر أو مسجّل). يرجّع {ref, id, amount}
create or replace function public.create_order(
  p_ref text, p_name text, p_phone text, p_email text,
  p_package text, p_world text, p_details jsonb default '{}'::jsonb,
  p_cv_service boolean default false, p_cv_path text default null, p_source text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_phone text := public.normalize_phone(p_phone);
  v_price int; v_id uuid; v_recent int; v_cv int := 0;
begin
  if p_cv_path is not null and p_cv_path !~ '^[A-Za-z0-9_-]+/[A-Za-z0-9._-]+$' then raise exception 'مسار الملف غير صحيح' using errcode = '22023'; end if;
  if v_phone is null then raise exception 'رقم الجوال غير صحيح' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'الاسم مطلوب' using errcode = '22023'; end if;
  if p_ref !~ '^WJ-[A-Z2-9]{5}$' then raise exception 'رقم مرجعي غير صحيح' using errcode = '22023'; end if;
  select price into v_price from public.packages where id = p_package and active;
  if v_price is null then raise exception 'الباقة غير معروفة' using errcode = '22023'; end if;
  if coalesce(p_cv_service, false) then
    select price into v_cv from public.addons where id = 'cv' and active;
    if v_cv is null then raise exception 'خدمة السيرة الذاتية غير متاحة' using errcode = '22023'; end if;
    v_price := v_price + v_cv;
  end if;
  select count(*) into v_recent from public.orders o where o.phone = v_phone and o.created_at > now() - interval '1 hour';
  if v_recent >= 5 then raise exception 'عدد الطلبات كثير، جرّب بعد شوي' using errcode = '22023'; end if;

  insert into public.orders (ref, name, phone, email, user_id, package, world, amount, details, cv_service, cv_path, source)
  values (
    p_ref, trim(p_name), v_phone, nullif(trim(coalesce(p_email, '')), ''), auth.uid(),
    p_package, nullif(trim(coalesce(p_world, '')), ''), v_price,
    coalesce(p_details, '{}'::jsonb) - 'name' - 'phone' - 'email' - 'pack' - 'world' - 'consent' - 'phoneIntl',
    coalesce(p_cv_service, false), p_cv_path,
    left(lower(regexp_replace(coalesce(nullif(trim(p_source), ''), 'direct'), '[^a-z0-9._-]', '', 'g')), 40)
  )
  returning id into v_id;
  return jsonb_build_object('ref', p_ref, 'id', v_id, 'amount', v_price);
end $$;
grant execute on function public.create_order(text, text, text, text, text, text, jsonb, boolean, text, text) to anon, authenticated;


-- ===== الصلاحيات (RLS) =====
alter table public.packages enable row level security;
alter table public.addons   enable row level security;
alter table public.admins   enable row level security;
alter table public.orders   enable row level security;

drop policy if exists "packages: public read" on public.packages;
create policy "packages: public read" on public.packages for select to anon, authenticated using (active);

drop policy if exists "addons: public read" on public.addons;
create policy "addons: public read" on public.addons for select to anon, authenticated using (active);

drop policy if exists "admins: admins read" on public.admins;
create policy "admins: admins read" on public.admins for select to authenticated using (public.is_admin());

drop policy if exists "orders: own or admin read" on public.orders;
create policy "orders: own or admin read" on public.orders for select to authenticated
  using (phone = public.jwt_phone() or public.is_admin());

drop policy if exists "orders: admin update" on public.orders;
create policy "orders: admin update" on public.orders for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- ما فيه سياسة insert/delete: الإدخال عبر create_order فقط، والإلغاء بتغيير الحالة إلى cancelled.

-- ===== المدفوعات =====
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null check (provider in ('stream','moyasar','tamara','tabby')),
  provider_ref text not null,                                 -- رقم العملية عند البوابة (payment id / tamara order_id)
  status text not null check (status in ('pending','paid','failed','refunded')),
  amount int not null default 0,
  currency text not null default 'SAR',
  raw jsonb not null default '{}'::jsonb,                     -- ملخّص رد البوابة (بدون بيانات بطاقات)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index if not exists payments_order_idx on public.payments (order_id);
alter table public.payments enable row level security;
drop policy if exists "payments: admin read" on public.payments;
create policy "payments: admin read" on public.payments for select to authenticated using (public.is_admin());
-- لا سياسات كتابة: الكتابة من record_payment بمفتاح الخدمة فقط.

-- بيانات الطلب لصفحة الدفع (أي زائر معه الرقم المرجعي). بدون جوال أو بريد.
create or replace function public.order_for_payment(p_ref text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'ref', o.ref, 'amount', o.amount, 'currency', o.currency,
    'package', o.package, 'package_name', p.name, 'package_price', p.price,
    'cv_service', o.cv_service, 'cv_price', (select a.price from public.addons a where a.id = 'cv'),
    'world', o.world, 'status', o.status, 'payment_status', o.payment_status, 'payment_method', o.payment_method,
    'first_name', split_part(o.name, ' ', 1), 'created_at', o.created_at
  )
  from public.orders o join public.packages p on p.id = o.package
  where o.ref = upper(trim(p_ref))
$$;
grant execute on function public.order_for_payment(text) to anon, authenticated;

-- تسجيل نتيجة دفع من البوابة (تستدعيها Edge Functions بمفتاح الخدمة بعد التحقق من البوابة نفسها)
create or replace function public.record_payment(
  p_ref text, p_provider text, p_provider_ref text, p_status text,
  p_amount numeric default 0, p_currency text default 'SAR', p_raw jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype; v_amount int := round(coalesce(p_amount, 0)); v_cur text := coalesce(nullif(p_currency, ''), 'SAR');
begin
  select * into o from public.orders where ref = p_ref;
  if o.id is null then raise exception 'الطلب غير موجود' using errcode = 'P0002'; end if;

  insert into public.payments (order_id, provider, provider_ref, status, amount, currency, raw)
  values (o.id, p_provider, p_provider_ref, p_status, v_amount, v_cur, coalesce(p_raw, '{}'::jsonb))
  on conflict (provider, provider_ref) do update
    set status = excluded.status, amount = excluded.amount, currency = excluded.currency, raw = excluded.raw, updated_at = now();

  if p_status = 'paid' then
    if v_amount <> o.amount or v_cur <> o.currency then
      update public.orders set admin_notes = concat_ws(E'\n', admin_notes,
        format('تنبيه: مبلغ الدفع %s %s لا يطابق مبلغ الطلب %s %s (%s %s)', v_amount, v_cur, o.amount, o.currency, p_provider, p_provider_ref))
        where id = o.id;
      return jsonb_build_object('ok', false, 'reason', 'amount_mismatch', 'payment_status', o.payment_status);
    end if;
    if o.payment_status <> 'paid' then
      update public.orders set payment_status = 'paid', payment_method = p_provider, payment_ref = p_provider_ref where id = o.id;
    end if;
  elsif p_status = 'refunded' then
    update public.orders set payment_status = 'refunded' where id = o.id and payment_ref = p_provider_ref;
  elsif p_status = 'pending' and o.payment_status in ('unpaid', 'failed') then
    update public.orders set payment_status = 'pending', payment_method = p_provider, payment_ref = p_provider_ref where id = o.id;
  elsif p_status = 'failed' and o.payment_status <> 'paid' then
    update public.orders set payment_status = 'failed', payment_method = p_provider, payment_ref = p_provider_ref where id = o.id;
  end if;

  return jsonb_build_object('ok', true, 'payment_status', (select payment_status from public.orders where id = o.id));
end $$;
revoke all on function public.record_payment(text, text, text, text, numeric, text, jsonb) from public, anon, authenticated;

-- ===== مخزن السير الذاتية (Storage) =====
-- bucket خاص، 10 ميجا كحد أقصى، PDF/Word فقط. الزائر يرفع فقط (ما يقرأ ولا يستبدل)، والأدمن يحمّل عبر رابط موقّع.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cvs', 'cvs', false, 10485760,
  array['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "cvs: anyone uploads" on storage.objects;
create policy "cvs: anyone uploads" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'cvs');

drop policy if exists "cvs: admin reads" on storage.objects;
create policy "cvs: admin reads" on storage.objects for select to authenticated
  using (bucket_id = 'cvs' and public.is_admin());

-- ===== الزيارات والمصادر (لوحة الأدمن) =====
create table if not exists public.visits (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  event text not null check (event in ('view','order_open','order_submit','pay_view')),
  path text not null default '/',
  source text not null default 'direct',     -- linkedin / tiktok / instagram / snapchat / x / google / whatsapp / direct / اسم موقع
  referrer text,
  sid text not null,                          -- معرّف جلسة عشوائي (sessionStorage)، بدون هوية
  order_ref text,
  mobile boolean
);
create index if not exists visits_at_idx on public.visits (at desc);
create index if not exists visits_sid_idx on public.visits (sid, at desc);
alter table public.visits enable row level security;
drop policy if exists "visits: admin read" on public.visits;
create policy "visits: admin read" on public.visits for select to authenticated using (public.is_admin());
-- الإدخال عبر دالة track فقط

-- مصدر الزيارة يُحفظ مع الطلب عشان نحسب التحويل لكل مصدر
alter table public.orders add column if not exists source text;

-- تسجيل حدث (من المتصفح، بدون تسجيل دخول). المشاهدة لا تتكرر لنفس الصفحة من نفس الجلسة خلال 30 دقيقة
create or replace function public.track(
  p_event text, p_path text default '/', p_source text default 'direct', p_referrer text default null,
  p_sid text default '', p_order text default null, p_mobile boolean default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_path text := left(coalesce(nullif(trim(p_path), ''), '/'), 200);
        v_src  text := left(lower(regexp_replace(coalesce(nullif(trim(p_source), ''), 'direct'), '[^a-z0-9._-]', '', 'g')), 40);
begin
  if p_event not in ('view','order_open','order_submit','pay_view') then return; end if;
  if p_sid is null or length(p_sid) < 6 or length(p_sid) > 64 then return; end if;
  if v_src = '' then v_src := 'direct'; end if;
  if p_event = 'view' and exists (
    select 1 from public.visits v where v.sid = p_sid and v.event = 'view' and v.path = v_path and v.at > now() - interval '30 minutes'
  ) then return; end if;
  insert into public.visits (event, path, source, referrer, sid, order_ref, mobile)
  values (p_event, v_path, v_src, left(p_referrer, 200), p_sid, left(p_order, 16), p_mobile);
end $$;
grant execute on function public.track(text, text, text, text, text, text, boolean) to anon, authenticated;

-- إحصاءات اللوحة (للأدمن فقط): الفترات، المصادر، وآخر 14 يوم. التوقيت بتوقيت الرياض
create or replace function public.visit_stats() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if not public.is_admin() then raise exception 'غير مصرّح' using errcode = '42501'; end if;
  with
  v as (select sid, event, source, (at at time zone 'Asia/Riyadh')::date as day from public.visits where at > now() - interval '31 days'),
  o as (select coalesce(source, 'direct') as source, status, payment_status, (created_at at time zone 'Asia/Riyadh')::date as day from public.orders where created_at > now() - interval '31 days'),
  periods as (select 'today' as k, today as since union all select '7d', today - 6 union all select '30d', today - 29),
  per as (
    select p.k,
      (select count(distinct sid) from v where v.event = 'view' and v.day >= p.since)          as visitors,
      (select count(*)            from v where v.event = 'view' and v.day >= p.since)          as views,
      (select count(distinct sid) from v where v.event = 'order_open' and v.day >= p.since)    as openers,
      (select count(*)            from o where o.day >= p.since and o.status <> 'cancelled')    as orders,
      (select count(*)            from o where o.day >= p.since and o.payment_status = 'paid') as paid
    from periods p
  ),
  src as (
    select source,
      count(distinct sid) filter (where event = 'view') as visitors,
      count(distinct sid) filter (where event = 'order_open') as openers
    from v where day >= today - 29 group by source
  ),
  osrc as (
    select source, count(*) filter (where status <> 'cancelled') as orders, count(*) filter (where payment_status = 'paid') as paid
    from o where day >= today - 29 group by source
  ),
  allsrc as (select source from src union select source from osrc),
  days as (
    select d::date as day,
      (select count(distinct sid) from v where v.event = 'view' and v.day = d::date) as visitors,
      (select count(*) from o where o.day = d::date and o.status <> 'cancelled') as orders
    from generate_series(today - 13, today, interval '1 day') d
  )
  select jsonb_build_object(
    'periods', (select jsonb_object_agg(k, jsonb_build_object('visitors', visitors, 'views', views, 'openers', openers, 'orders', orders, 'paid', paid)) from per),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('source', a.source, 'visitors', coalesce(s.visitors, 0), 'openers', coalesce(s.openers, 0), 'orders', coalesce(x.orders, 0), 'paid', coalesce(x.paid, 0)) order by coalesce(s.visitors, 0) desc, coalesce(x.orders, 0) desc), '[]'::jsonb)
                from allsrc a left join src s on s.source = a.source left join osrc x on x.source = a.source),
    'days', (select jsonb_agg(jsonb_build_object('day', day, 'visitors', visitors, 'orders', orders) order by day) from days)
  ) into r;
  return r;
end $$;
grant execute on function public.visit_stats() to authenticated;

-- تم. الخطوات التالية في لوحة Supabase: (1) Authentication > Providers > Phone: فعّله، (2) Authentication > Hooks > Send SMS: اربطه بدالة send-sms،
-- (3) Edge Functions > Secrets: مفاتيح مُيسّر وتمارا ومزوّد الرسائل. التفاصيل في README.
