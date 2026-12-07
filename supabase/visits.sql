-- واجهة — الزيارات والمصادر ونسبة التحويل (قسم في لوحة الأدمن)
-- شغّله مرة وحدة في SQL Editor. إعادة تشغيله آمنة.
-- ما يُحفظ أي بيانات شخصية: الحدث، الصفحة، مصدر الزيارة (?s= أو الموقع المُحيل)، ومعرّف جلسة عشوائي من المتصفح.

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

-- create_order تستقبل المصدر كذلك
drop function if exists public.create_order(text, text, text, text, text, text, jsonb, boolean, text);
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
