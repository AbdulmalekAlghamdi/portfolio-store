/* ============================================================
   واجهة — pay.js : صفحة الدفع
   /pay/?ref=WJ-XXXXX            → ملخّص الطلب + طرق الدفع
   /pay/?id=<moyasar payment id> → رجوع من مُيسّر: تحقق عبر دالة moyasar-verify
   /pay/?ref=…&tamara=success    → رجوع من تمارا: تحقق عبر دالة tamara-verify
   ============================================================ */
(function () {
  'use strict';
  var C = window.STORE || {}, DB = window.WAJHA_DB, P = C.payments || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); };
  var fmt = function (n) { return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); };
  var q = new URLSearchParams(location.search);
  var ref = (q.get('ref') || '').toUpperCase().trim(), order = null, db = null, mysrReady = false;

  $$('[data-tagline]').forEach(function (e) { e.textContent = (C.brand && C.brand.tagline) || e.textContent; });
  $$('[data-wa]').forEach(function (a) { if (C.contact) a.href = 'https://wa.me/' + C.contact.whatsapp + (ref ? '?text=' + encodeURIComponent('مرحبا، بخصوص دفع طلبي ' + ref) : ''); });
  var y = $('#year'); if (y) y.textContent = new Date().getFullYear();

  var views = $$('.view');
  function show(name) { views.forEach(function (v) { v.classList.toggle('is-on', v.dataset.view === name); }); document.body.dataset.view = name; window.scrollTo(0, 0); }
  function fail(msg, title) { if (msg) $('#failMsg').textContent = msg; if (title) $('h1', $('[data-view="fail"]')).innerHTML = title; show('fail'); }
  function loading(msg) { $('#loadMsg').textContent = msg || 'لحظة…'; show('loading'); }
  var toastT = null;
  function toast(msg, err) { var t = $('#toast'); t.textContent = msg; t.classList.toggle('is-err', !!err); t.classList.add('is-on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('is-on'); }, 2600); }
  function setErr(msg) { var e = $('#payErr'); e.textContent = msg || ''; e.hidden = !msg; }
  function setWait(on, msg) { var w = $('#payWait'); w.hidden = !on; if (msg) $('span', w).textContent = msg; }
  /* أثناء الانتظار يتغيّر نص الزر عشان يعرف العميل إن الصفحة تشتغل (التحويل للبوابة ياخذ ثواني) */
  function busy(btn, on) {
    btn.classList.toggle('is-busy', on); btn.disabled = on;
    var t = btn.querySelector('span'); if (!t) return;
    if (on) { t.dataset.txt = t.textContent; t.textContent = 'لحظة، نحوّلك لصفحة الدفع…'; } else if (t.dataset.txt) { t.textContent = t.dataset.txt; }
  }

  /* ---------- جلب الطلب ---------- */
  function loadOrder(r) {
    return db.rpc('order_for_payment', { p_ref: r }).then(function (res) { if (res.error) throw res.error; return res.data || null; });
  }

  /* ---------- شاشة «تم الدفع» ---------- */
  function paid(o) {
    $('#paidAmount').textContent = fmt(o.amount) + ' ' + (C.currency || 'ر.س');
    $('#paidRef').textContent = o.ref;
    show('paid');
  }

  /* ---------- عرض الطلب وطرق الدفع ---------- */
  function render(o) {
    order = o;
    if (DB.track) DB.track('pay_view', o.ref);
    $('#payHello').textContent = (o.first_name && o.first_name !== 'عميل' ? 'أهلًا ' + o.first_name + '، ' : 'أهلًا بك، ') + 'اختر طريقة الدفع اللي تناسبك.';
    $('#billRef').textContent = o.ref;
    var pkgPrice = Number(o.package_price || o.amount), lines = [];
    lines.push('<div><span>باقة ' + esc(o.package_name || o.package) + (o.world ? '<small>التصميم: ' + esc(o.world) + '</small>' : '') + '</span><b>' + fmt(pkgPrice) + '</b></div>');
    if (o.cv_service) lines.push('<div><span>إنشاء سيرة ذاتية</span><b>' + fmt(o.cv_price || 49) + '</b></div>');
    $('#billLines').innerHTML = lines.join('');
    $('#billTotal').textContent = fmt(o.amount);

    var has = false;
    var stream = P.stream && P.stream.enabled, card = stream || (P.moyasar && P.moyasar.key);
    if (card) {
      $('.method[data-m="card"]').hidden = false; has = true;
      if ((stream && P.stream.applePay) || (!stream && P.moyasar.applePay)) $('.lg--ap').hidden = false;
      $('#streamBox').hidden = !stream; $('#mysrWrap').hidden = !!stream;
    }
    if (P.tamara && P.tamara.enabled) {
      $('.method[data-m="tamara"]').hidden = false; has = true;
      var n = Number(P.tamara.instalments || 4);
      $('#tamaraSplit').textContent = n + ' دفعات × ' + fmt(o.amount / n) + ' ر.س بدون فوائد ولا رسوم';
    }
    if (tabbyOn()) {
      $('.method[data-m="tabby"]').hidden = false; has = true;
      var tn = Number(P.tabby.instalments || 4);
      $('#tabbySplit').textContent = tn + ' دفعات × ' + fmt(o.amount / tn) + ' ر.س بدون فوائد';
    }
    if (P.bank && P.bank.iban) {
      $('.method[data-m="bank"]').hidden = false; has = true;
      $('#bankKv').innerHTML = '<div><span>البنك</span><b>' + esc(P.bank.name || '—') + '</b></div><div><span>المستفيد</span><b>' + esc(P.bank.holder || C.legal && C.legal.owner || '') + '</b></div><div><span>الآيبان</span><b class="num">' + esc(P.bank.iban) + '<span class="copy" data-copy="' + esc(P.bank.iban) + '">نسخ</span></b></div><div><span>المبلغ</span><b class="num">' + fmt(o.amount) + ' SAR</b></div>';
      $('#bankWa').href = 'https://wa.me/' + C.contact.whatsapp + '?text=' + encodeURIComponent('حوّلت مبلغ ' + fmt(o.amount) + ' ر.س لطلب ' + o.ref + '، مرفق الإيصال.');
    }
    if (!has) { setErr('الدفع الإلكتروني غير مفعّل بعد. كلّمنا واتساب ونرتّب الدفع معك.'); }
    show('pay');
    /* اختر أول طريقة ظاهرة تلقائيًا */
    var first = $$('.method').filter(function (m) { return !m.hidden; })[0];
    if (first) { $('input', first).checked = true; pick(first.dataset.m); }
    /* نجهّز رابط Stream من الحين (في الخلفية) عشان ما ينتظر العميل عند الضغط */
    if (stream) { streamReq = null; setTimeout(function () { streamLink().catch(function () {}); }, 0); }
    /* تابي يوصي بتقييم مسبق من لحظة فتح الصفحة: لو رفض نعطّل خياره مع السبب قبل ما يضغط العميل */
    if (tabbyOn()) { tabbyReq = null; setTimeout(function () { tabbyLink().catch(function () {}); }, 0); }
  }
  /* تابي يظهر لو مفعّل في الإعدادات، أو لمراجعة تابي قبل الإطلاق عبر ?tabbytest=1 (يُحفظ في المتصفح) */
  function tabbyOn() {
    if (!(P.tabby && (P.tabby.enabled || P.tabby.test))) return false;
    if (P.tabby.enabled) return true;
    try { if (q.get('tabbytest') === '1') localStorage.setItem('wajha-tabby', '1'); return localStorage.getItem('wajha-tabby') === '1'; } catch (e) { return false; }
  }

  function pick(m) {
    $$('.panel').forEach(function (p) { p.hidden = p.dataset.p !== m; });
    if (m === 'card' && !(P.stream && P.stream.enabled)) mountMoyasar();
  }
  $('#methods').addEventListener('change', function (e) { if (e.target.name === 'm') pick(e.target.value); });
  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-copy]'); if (!c) return;
    try { navigator.clipboard.writeText(c.dataset.copy).then(function () { toast('تم نسخ الآيبان'); }); } catch (er) {}
  });

  /* ---------- مُيسّر (نموذج مُيسّر بالمفتاح العام) ---------- */
  function mountMoyasar() {
    if (mysrReady || !order) return;
    if (!window.Moyasar) { setTimeout(mountMoyasar, 300); return; }
    var M = P.moyasar, methods = (M.methods || ['creditcard']).slice();
    if (M.applePay && methods.indexOf('applepay') < 0) methods.push('applepay');
    try {
      var opts = {
        element: document.getElementById('mysr') || '#mysr',   /* عنصر فعلي: مُيسّر يبدّل الـid بعد التهيئة */
        amount: Math.round(Number(order.amount) * 100),
        currency: order.currency || 'SAR',
        description: C.brand.ar + ' — طلب ' + order.ref,
        publishable_api_key: M.key,
        callback_url: location.origin + location.pathname,          /* يرجّع ?id=… ونتحقق منه */
        methods: methods,
        supported_networks: M.networks || ['mada', 'visa', 'mastercard'],
        language: 'ar',
        fixed_width: false,
        metadata: { ref: order.ref },
        on_completed: function (payment) { try { localStorage.setItem('wajha-pay', JSON.stringify({ ref: order.ref, id: payment && payment.id, t: Date.now() })); } catch (e) {} return Promise.resolve(); },
        on_failure: function (err) { setErr('ما تمّت العملية: ' + (err || 'حاول مرة ثانية')); }
      };
      if (M.applePay) opts.apple_pay = { country: 'SA', label: C.brand.ar, validate_merchant_url: 'https://api.moyasar.com/v1/applepay/initiate' };
      window.Moyasar.init(opts);
      mysrReady = true;
    } catch (e) { console.error(e); setErr('تعذّر تحميل نموذج البطاقة. جرّب تحديث الصفحة أو اختر طريقة ثانية.'); }
  }

  /* ---------- Stream: رابط الدفع يُجهَّز من لحظة فتح الصفحة (في الخلفية)، فالضغط على الزر يحوّل فورًا ---------- */
  var streamReq = null;
  function streamLink() {
    if (streamReq) return streamReq;
    var p = DB.fn('stream-checkout', { ref: order.ref }).then(function (r) {
      if (r.data && r.data.paid) return r.data;
      if (r.status >= 300 || !r.data.url) throw new Error((r.data && r.data.error) || 'بوابة الدفع غير متاحة حاليًا');
      return r.data;
    });
    streamReq = p;
    p.catch(function () { if (streamReq === p) streamReq = null; });   /* فشل التجهيز المسبق ما يمنع محاولة جديدة عند الضغط */
    return p;
  }
  $('#streamBtn').addEventListener('click', function () {
    var b = this; busy(b, true); setErr('');
    streamLink().then(function (d) {
      if (d.paid) { return loadOrder(order.ref).then(paid); }
      try { localStorage.setItem('wajha-pay', JSON.stringify({ ref: order.ref, stream: d.link_id, t: Date.now() })); } catch (e) {}
      location.href = d.url;
    }).catch(function (e) { setErr(e.message || DB.friendly(e)); busy(b, false); });
  });

  /* ---------- تابي: جلسة تُجهَّز من لحظة فتح الصفحة؛ لو رفض تابي نعطّل الخيار ونعرض السبب ---------- */
  var tabbyReq = null;
  function tabbyLink() {
    if (tabbyReq) return tabbyReq;
    var p = DB.fn('tabby-checkout', { ref: order.ref }).then(function (r) {
      if (r.data && r.data.paid) return r.data;
      if (r.data && r.data.rejected) { tabbyOff(r.data.error); var e = new Error(r.data.error); e.rejected = true; throw e; }
      if (r.status >= 300 || !r.data.checkout_url) throw new Error((r.data && r.data.error) || 'تابي غير متاح حاليًا');
      return r.data;
    });
    tabbyReq = p;
    p.catch(function (e) { if (!e.rejected && tabbyReq === p) tabbyReq = null; });   /* خطأ شبكة ما يمنع محاولة جديدة؛ الرفض يبقى */
    return p;
  }
  function tabbyOff(msg) {
    var m = $('.method[data-m="tabby"]'); m.classList.add('is-off');
    $('#tabbySplit').textContent = msg; $('#tabbyBtn').disabled = true;
    if ($('input', m).checked) { var alt = $$('.method').filter(function (x) { return !x.hidden && !x.classList.contains('is-off'); })[0]; if (alt) { $('input', alt).checked = true; pick(alt.dataset.m); } }
  }
  $('#tabbyBtn').addEventListener('click', function () {
    var b = this; busy(b, true); setErr('');
    tabbyLink().then(function (d) {
      if (d.paid) { return loadOrder(order.ref).then(paid); }
      try { localStorage.setItem('wajha-pay', JSON.stringify({ ref: order.ref, tabby: d.payment_id, t: Date.now() })); } catch (e) {}
      location.href = d.checkout_url;
    }).catch(function (e) { setErr(e.message || DB.friendly(e)); busy(b, false); });
  });

  /* ---------- تمارا ---------- */
  $('#tamaraBtn').addEventListener('click', function () {
    var b = this; busy(b, true); setErr('');
    DB.fn('tamara-checkout', { ref: order.ref }).then(function (r) {
      if (r.data && r.data.paid) { return loadOrder(order.ref).then(paid); }
      if (r.status >= 300 || !r.data.checkout_url) throw new Error((r.data && r.data.error) || 'تمارا غير متاحة حاليًا');
      try { localStorage.setItem('wajha-pay', JSON.stringify({ ref: order.ref, tamara: r.data.order_id, t: Date.now() })); } catch (e) {}
      location.href = r.data.checkout_url;
    }).catch(function (e) { setErr(DB.friendly(e) === 'صار خطأ، جرّب مرة ثانية.' ? (e.message || 'تمارا غير متاحة حاليًا') : DB.friendly(e)); busy(b, false); });
  });

  /* ---------- الرجوع من البوابات ---------- */
  function afterMoyasar(id) {
    loading('نتأكد من الدفع…');
    return DB.fn('moyasar-verify', { id: id }).then(function (r) {
      var d = r.data || {};
      if (d.ref) ref = d.ref;
      if (!ref) { try { ref = (JSON.parse(localStorage.getItem('wajha-pay') || '{}').ref) || ''; } catch (e) {} }
      if (d.paid) return loadOrder(ref).then(function (o) { paid(o || { ref: ref, amount: 0 }); });
      if (!ref) return fail('ما قدرنا نربط العملية بطلب. كلّمنا واتساب ومعك رقم العملية: ' + id, 'ما تم <em>التحقق.</em>');
      return loadOrder(ref).then(function (o) {
        if (!o) return fail();
        if (o.payment_status === 'paid') return paid(o);
        render(o);
        setErr(d.status === 'initiated' ? 'ما اكتملت العملية. جرّب مرة ثانية.' : 'ما تمّت العملية' + (d.message ? ': ' + d.message : '.') + ' تقدر تجرّب بطاقة ثانية أو طريقة ثانية.');
      });
    });
  }
  function afterStream(state) {
    loading('نتأكد من الدفع…');
    var pid = q.get('payment_id') || '', tries = 0;
    var check = function () {
      return DB.fn('stream-verify', { ref: ref, payment_id: pid || undefined }).then(function (r) {
        var ps = r.data && r.data.payment_status;
        if (ps === 'paid') return loadOrder(ref).then(paid);
        if (state === 'success' && (ps === 'pending' || !ps) && tries++ < 5) return new Promise(function (res) { setTimeout(res, 3000); }).then(check);
        return loadOrder(ref).then(function (o) {
          if (!o) return fail();
          if (o.payment_status === 'paid') return paid(o);
          render(o);
          var msg = q.get('message') || '';
          setErr(state === 'failure' || ps === 'failed' ? 'ما تمّت عملية البطاقة' + (msg ? ' (' + msg + ')' : '') + '. جرّب بطاقة ثانية أو طريقة ثانية.' : 'البوابة لسا تأكد العملية. لو انخصم المبلغ، طلبك بيتحدّث تلقائيًا خلال دقائق.');
        });
      });
    };
    return check();
  }
  function afterTamara(state) {
    loading('نتأكد من الدفع مع تمارا…');
    var tries = 0;
    var check = function () {
      return DB.fn('tamara-verify', { ref: ref }).then(function (r) {
        var ps = r.data && r.data.payment_status;
        if (ps === 'paid') return loadOrder(ref).then(paid);
        if (state === 'success' && ps === 'pending' && tries++ < 6) return new Promise(function (res) { setTimeout(res, 3000); }).then(check);
        return loadOrder(ref).then(function (o) {
          if (!o) return fail();
          if (o.payment_status === 'paid') return paid(o);
          render(o);
          setErr(state === 'cancel' ? 'ألغيت الدفع مع تمارا. تقدر تكمل بطريقة ثانية.' : state === 'failure' || ps === 'failed' ? 'تمارا ما وافقت على الطلب هالمرة. جرّب البطاقة أو كلّمنا.' : 'تمارا لسا تأكد العملية. لو خصمت منك أول دفعة، طلبك بيتحدّث تلقائيًا خلال دقائق.');
        });
      });
    };
    return check();
  }

  function afterTabby(state) {
    loading('نتأكد من الدفع مع تابي…');
    var pid = q.get('payment_id') || '', tries = 0;
    var check = function () {
      return DB.fn('tabby-verify', { ref: ref, payment_id: pid || undefined }).then(function (r) {
        var ps = r.data && r.data.payment_status;
        if (ps === 'paid') return loadOrder(ref).then(paid);
        if (state === 'success' && (ps === 'pending' || !ps) && tries++ < 5) return new Promise(function (res) { setTimeout(res, 3000); }).then(check);
        return loadOrder(ref).then(function (o) {
          if (!o) return fail();
          if (o.payment_status === 'paid') return paid(o);
          render(o);
          setErr(state === 'cancel' ? 'ألغيت الدفع مع تابي. تقدر تكمل بطريقة ثانية.' : state === 'failure' || ps === 'failed' ? 'تابي ما وافق على الطلب هالمرة. جرّب البطاقة أو تمارا.' : 'تابي لسا يأكد العملية. لو خصمت منك أول دفعة، طلبك بيتحدّث تلقائيًا خلال دقائق.');
        });
      });
    };
    return check();
  }

  /* ---------- BOOT ---------- */
  function boot() {
    if (!DB || !DB.ready()) return fail('الدفع غير مربوط بعد.');
    DB.load().then(function (c) {
      db = c;
      var id = q.get('id'), tamara = q.get('tamara'), stream = q.get('stream'), tabby = q.get('tabby');
      if (id && !stream && !ref) return afterMoyasar(id);
      if (!ref) return fail();
      if (stream) return afterStream(stream);
      if (tamara) return afterTamara(tamara);
      if (tabby) return afterTabby(tabby);
      return loadOrder(ref).then(function (o) {
        if (!o) return fail();
        if (o.payment_status === 'paid') return paid(o);
        if (o.status === 'cancelled') return fail('هذا الطلب ملغي. لو تبي تعيد الطلب كلّمنا واتساب.', 'الطلب <em>ملغي.</em>');
        render(o);
      });
    }).catch(function (e) { console.error(e); fail(DB.friendly(e)); });
  }
  window.__pay = { preview: function (o) { order = null; mysrReady = false; render(o); } };
  boot();
})();
