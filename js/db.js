/* ============================================================
   واجهة — db.js
   تحميل Supabase عند الحاجة فقط (ما يثقّل الصفحة الرئيسية) + أدوات مشتركة:
   تنسيق الجوال، الرقم المرجعي للطلب، أسماء الحالات بالعربي.
   الإعدادات في config.js → supabase (مفتاح عام، والصلاحيات من القاعدة).
   ============================================================ */
window.WAJHA_DB = (function () {
  'use strict';
  var C = window.STORE || {}, cfg = C.supabase || {};
  var CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
  var client = null, loading = null;

  function ready() { return !!(cfg.url && cfg.key); }

  /* يحمّل مكتبة Supabase من الـCDN مرة وحدة ويرجّع العميل */
  function load() {
    if (client) return Promise.resolve(client);
    if (!ready()) return Promise.reject(new Error('supabase: no config'));
    if (!loading) {
      loading = new Promise(function (res, rej) {
        if (window.supabase && window.supabase.createClient) return res();
        var s = document.createElement('script'); s.src = CDN; s.async = true;
        s.onload = function () { res(); }; s.onerror = function () { loading = null; rej(new Error('supabase: cdn failed')); };
        document.head.appendChild(s);
      }).then(function () {
        client = window.supabase.createClient(cfg.url, cfg.key, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'wajha-auth' }
        });
        return client;
      });
    }
    return loading;
  }

  /* استدعاء دالة Supabase Edge Function (بالمفتاح العام). يرجّع {status, data} دائمًا بدون رمي أخطاء HTTP */
  function fn(name, body) {
    if (!ready()) return Promise.reject(new Error('supabase: no config'));
    var ctrl = new AbortController(), t = setTimeout(function () { ctrl.abort(); }, 25000);
    return fetch(cfg.url.replace(/\/$/, '') + '/functions/v1/' + name, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', apikey: cfg.key, Authorization: 'Bearer ' + cfg.key },
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.text().then(function (txt) { var d; try { d = JSON.parse(txt); } catch (e) { d = { error: txt }; } return { status: r.status, data: d }; }); })
      .then(function (x) { clearTimeout(t); return x; }, function (e) { clearTimeout(t); throw e; });
  }
  /* ---- الزيارات: مصدر الزيارة (مرة وحدة لكل متصفح) + معرّف جلسة عشوائي، بدون أي بيانات شخصية ---- */
  var SRC_KEY = 'wajha-src', SID_KEY = 'wajha-sid', ADMIN_KEY = 'wajha-admin';
  function source() {
    try {
      var saved = localStorage.getItem(SRC_KEY); if (saved) return saved;
      var q = new URLSearchParams(location.search);
      var s = String(q.get('s') || q.get('utm_source') || q.get('src') || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40);
      if (!s) {
        var h = ''; try { h = new URL(document.referrer).hostname.replace(/^www\./, ''); } catch (e) {}
        if (!h || h === location.hostname) s = 'direct';
        else if (/linkedin|lnkd\.in/.test(h)) s = 'linkedin'; else if (/tiktok/.test(h)) s = 'tiktok'; else if (/instagram/.test(h)) s = 'instagram';
        else if (/snapchat/.test(h)) s = 'snapchat'; else if (/^t\.co$|twitter|x\.com/.test(h)) s = 'x'; else if (/google/.test(h)) s = 'google';
        else if (/whatsapp/.test(h)) s = 'whatsapp'; else if (/facebook|fb\./.test(h)) s = 'facebook'; else if (/youtube|youtu\.be/.test(h)) s = 'youtube';
        else if (/bing|yahoo|duckduckgo/.test(h)) s = 'search'; else s = h.slice(0, 40);
      }
      localStorage.setItem(SRC_KEY, s); return s;
    } catch (e) { return 'direct'; }
  }
  function sid() {
    try { var v = sessionStorage.getItem(SID_KEY); if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem(SID_KEY, v); } return v; }
    catch (e) { return 'na' + Date.now().toString(36); }
  }
  /* تسجيل حدث زيارة (fetch خفيف بدون مكتبة). زيارات الأدمن نفسه ما تُحسب */
  function track(event, orderRef) {
    if (!ready()) return;
    try { if (localStorage.getItem(ADMIN_KEY) === '1') return; } catch (e) {}
    var path = location.pathname.replace(/index\.html$/, '') || '/';
    var ref = ''; try { ref = new URL(document.referrer).hostname; } catch (e) {}
    try {
      fetch(cfg.url.replace(/\/$/, '') + '/rest/v1/rpc/track', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json', apikey: cfg.key, Authorization: 'Bearer ' + cfg.key },
        body: JSON.stringify({ p_event: event, p_path: path, p_source: source(), p_referrer: ref || null, p_sid: sid(), p_order: orderRef || null, p_mobile: matchMedia('(hover: none)').matches })
      }).catch(function () {});
    } catch (e) {}
  }
  source();   /* نثبّت المصدر من أول صفحة يفتحها الزائر */

  /* هل فيه طريقة دفع إلكتروني مفعّلة؟ (تحدد سلوك شاشة «وصلني طلبك») */
  function payEnabled() { var P = C.payments || {}; return !!((P.stream && P.stream.enabled) || (P.moyasar && P.moyasar.key) || (P.tamara && P.tamara.enabled) || (P.tabby && P.tabby.enabled)); }

  /* رقم سعودي بأي شكل → 9665XXXXXXXX (بدون +) أو '' لو غير صحيح */
  function phone(p) {
    var d = String(p || '').replace(/\D/g, '');
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (/^05\d{8}$/.test(d)) d = '966' + d.slice(1);
    if (/^5\d{8}$/.test(d)) d = '966' + d;
    return /^9665\d{8}$/.test(d) ? d : '';
  }
  /* +966 56 872 8387 للعرض */
  function prettyPhone(p) { var d = phone(p); return d ? '+' + d.replace(/^(\d{3})(\d{2})(\d{3})(\d{4})$/, '$1 $2 $3 $4') : String(p || ''); }

  /* رقم مرجعي قصير وواضح: WJ-7K3P9 (بدون 0/1/O/I عشان ما تلتبس) */
  function makeRef() {
    var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '', i, bytes = new Uint8Array(5);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes); else for (i = 0; i < 5; i++) bytes[i] = Math.floor(Math.random() * 256);
    for (i = 0; i < 5; i++) out += A[bytes[i] % A.length];
    return 'WJ-' + out;
  }

  var STATUS = { new: 'جديد', paid: 'مدفوع', in_progress: 'قيد التنفيذ', delivered: 'تم التسليم', cancelled: 'ملغي' };
  var PAY = { unpaid: 'لم يُدفع', pending: 'بانتظار الدفع', paid: 'مدفوع', refunded: 'مسترجع', failed: 'فشل الدفع' };
  var METHOD = { stream: 'بطاقة / مدى / Apple Pay', moyasar: 'بطاقة / مدى / Apple Pay', tamara: 'تمارا', tabby: 'تابي', bank: 'تحويل بنكي' };

  function date(iso, withTime) {
    try {
      var d = new Date(iso), o = { day: 'numeric', month: 'long', year: 'numeric' };
      if (withTime) { o.hour = 'numeric'; o.minute = '2-digit'; }
      return d.toLocaleString('ar-SA-u-ca-gregory-nu-latn', o);
    } catch (e) { return String(iso || ''); }
  }
  function money(n) { return Number(n || 0).toLocaleString('en-US') + ' ' + (C.currency || 'ر.س'); }

  /* رسائل Supabase → عربي مفهوم */
  function friendly(err) {
    var m = String((err && (err.message || err.error_description)) || err || '').toLowerCase();
    if (!m) return 'صار خطأ، جرّب مرة ثانية.';
    if (m.indexOf('rate limit') > -1 || m.indexOf('too many') > -1 || m.indexOf('security purposes') > -1) return 'طلبت أكواد كثير، انتظر دقيقة وجرّب.';
    if (m.indexOf('expired') > -1 || m.indexOf('invalid') > -1 && m.indexOf('token') > -1 || m.indexOf('otp') > -1 && m.indexOf('invalid') > -1) return 'الكود غير صحيح أو انتهت صلاحيته.';
    if (m.indexOf('unsupported phone provider') > -1 || m.indexOf('sms provider') > -1 || m.indexOf('phone provider') > -1 || m.indexOf('phone_provider_disabled') > -1 || m.indexOf('signups not allowed') > -1 || m.indexOf('phone logins are disabled') > -1) return 'إرسال الأكواد غير مفعّل بعد. كلّمنا واتساب وبنساعدك.';
    if (m.indexOf('failed to fetch') > -1 || m.indexOf('network') > -1 || m.indexOf('cdn') > -1) return 'ما قدرنا نوصل للخادم. تأكد من الإنترنت وجرّب.';
    if (m.indexOf('no config') > -1) return 'الحساب غير مربوط بعد.';
    if (m.indexOf('function') > -1 && m.indexOf('not') > -1) return 'القاعدة غير مجهّزة بعد.';
    if (/[؀-ۿ]/.test(String(err && err.message || ''))) return err.message;   /* رسائل القاعدة العربية (من create_order) */
    return 'صار خطأ، جرّب مرة ثانية.';
  }

  return { load: load, ready: ready, fn: fn, track: track, source: source, payEnabled: payEnabled, phone: phone, prettyPhone: prettyPhone, makeRef: makeRef, date: date, money: money, friendly: friendly, STATUS: STATUS, PAY: PAY, METHOD: METHOD };
})();
