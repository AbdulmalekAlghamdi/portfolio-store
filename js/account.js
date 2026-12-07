/* ============================================================
   واجهة — account.js : صفحة الحساب
   دخول بالجوال + كود (Supabase Phone OTP) → نفس الرابط:
   رقم عميل → «طلباتي»، رقم في جدول admins → لوحة الأدمن.
   ============================================================ */
(function () {
  'use strict';
  var C = window.STORE || {}, DB = window.WAJHA_DB;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); };
  var db = null, session = null, isAdmin = false, orders = [], filter = 'all', query = '', current = null;

  /* ---------- نصوص عامة من config ---------- */
  $$('[data-tagline]').forEach(function (e) { e.textContent = (C.brand && C.brand.tagline) || e.textContent; });
  $$('[data-wa]').forEach(function (a) { if (C.contact) a.href = 'https://wa.me/' + C.contact.whatsapp; });
  var y = $('#year'); if (y) y.textContent = new Date().getFullYear();

  var views = $$('.view');
  function show(name) { views.forEach(function (v) { v.classList.toggle('is-on', v.dataset.view === name); }); document.body.dataset.view = name; window.scrollTo(0, 0); }
  function fail(msg) { $('#failMsg').textContent = msg; show('fail'); }
  var toastT = null;
  function toast(msg, err) { var t = $('#toast'); t.textContent = msg; t.classList.toggle('is-err', !!err); t.classList.add('is-on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('is-on'); }, 2600); }
  function busy(btn, on) { btn.classList.toggle('is-busy', on); btn.disabled = on; }
  function err(el, msg) { el.textContent = msg || ''; el.classList.toggle('is-on', !!msg); }

  var packName = function (id) { var p = (C.packages || []).filter(function (p) { return p.id === id; })[0]; return p ? p.name : id; };
  var pill = function (kind, v, map) { return '<span class="pill pill--' + esc(v) + '">' + esc(map[v] || v) + '</span>'; };
  var waTo = function (o, text) { return 'https://wa.me/' + o.phone + (text ? '?text=' + encodeURIComponent(text) : ''); };

  /* ======================= BOOT ======================= */
  function boot() {
    show('loading');
    if (!DB || !DB.ready()) return fail('الحساب غير مربوط بعد.');
    DB.load().then(function (c) {
      db = c;
      db.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT') { session = null; isAdmin = false; orders = []; $('#signOut').hidden = true; resetLogin(); show('login'); } });
      return db.auth.getSession();
    }).then(function (r) { route(r.data.session); }).catch(function (e) { fail(DB.friendly(e)); });
  }
  function route(s) {
    session = s;
    if (!s) { $('#signOut').hidden = true; show('login'); return; }
    show('loading');
    db.rpc('is_admin').then(function (r) {
      if (r.error) throw r.error;
      isAdmin = !!r.data;
      return loadOrders();
    }).then(function () {
      $('#signOut').hidden = false;
      try { localStorage.setItem('wajha-admin', isAdmin ? '1' : '0'); } catch (e) {}   /* زيارات الأدمن ما تُحسب */
      if (isAdmin) { renderAdmin(); show('admin'); loadVisits(); } else { renderCustomer(); show('customer'); }
    }).catch(function (e) { fail(DB.friendly(e)); });
  }
  function loadOrders() {
    return db.from('orders').select('*').order('created_at', { ascending: false }).then(function (r) { if (r.error) throw r.error; orders = r.data || []; });
  }
  $('#retry').addEventListener('click', boot);
  $('#signOut').addEventListener('click', function () { db && db.auth.signOut(); });

  /* ======================= LOGIN ======================= */
  var phoneForm = $('#phoneForm'), codeForm = $('#codeForm'), phoneIn = $('#a-phone'), codeIn = $('#a-code');
  var intl = '', cooldownT = null;
  function resetLogin() { intl = ''; codeForm.hidden = true; phoneForm.hidden = false; codeIn.value = ''; err($('#phoneErr')); err($('#codeErr')); }
  function cooldown(sec) {
    var b = $('#resend'), n = sec; clearInterval(cooldownT); b.disabled = true;
    var tick = function () { b.textContent = n > 0 ? 'أعد إرسال الكود بعد ' + n + ' ث' : 'أعد إرسال الكود'; if (n <= 0) { b.disabled = false; clearInterval(cooldownT); } n--; };
    tick(); cooldownT = setInterval(tick, 1000);
  }
  function sendCode(btn) {
    busy(btn, true); err($('#phoneErr')); err($('#codeErr'));
    return db.auth.signInWithOtp({ phone: '+' + intl }).then(function (r) {
      if (r.error) throw r.error;
      $('#codeTo').textContent = DB.prettyPhone(intl);
      phoneForm.hidden = true; codeForm.hidden = false; codeIn.value = ''; codeIn.focus();
      cooldown(30);
    }).catch(function (e) { err(codeForm.hidden ? $('#phoneErr') : $('#codeErr'), DB.friendly(e)); }).then(function () { busy(btn, false); });
  }
  phoneForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = DB.phone(phoneIn.value), f = phoneIn.closest('.field');
    f.classList.toggle('is-err', !v); if (!v) { phoneIn.focus(); return; }
    intl = v; sendCode($('#phoneBtn'));
  });
  phoneIn.addEventListener('input', function () { phoneIn.closest('.field').classList.remove('is-err'); err($('#phoneErr')); });
  codeForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var token = codeIn.value.replace(/\D/g, '');
    if (token.length !== 6) { err($('#codeErr'), 'الكود 6 أرقام.'); codeIn.focus(); return; }
    var btn = $('#codeBtn'); busy(btn, true); err($('#codeErr'));
    db.auth.verifyOtp({ phone: '+' + intl, token: token, type: 'sms' }).then(function (r) {
      if (r.error) throw r.error;
      route(r.data.session);
    }).catch(function (e) { err($('#codeErr'), DB.friendly(e)); codeIn.select(); }).then(function () { busy(btn, false); });
  });
  codeIn.addEventListener('input', function () {
    codeIn.value = codeIn.value.replace(/\D/g, '').slice(0, 6); err($('#codeErr'));
    if (codeIn.value.length === 6) codeForm.requestSubmit ? codeForm.requestSubmit() : codeForm.dispatchEvent(new Event('submit', { cancelable: true }));
  });
  $('#resend').addEventListener('click', function () { if (intl) sendCode($('#codeBtn')); });
  $('#changePhone').addEventListener('click', function () { resetLogin(); phoneIn.focus(); });

  /* ======================= CUSTOMER ======================= */
  var canPay = function (o) { return DB.payEnabled && DB.payEnabled() && o.status !== 'cancelled' && o.payment_status !== 'paid' && o.payment_status !== 'refunded'; };
  function renderCustomer() {
    var phone = (session.user && session.user.phone) || '';
    var name = orders.length ? orders[0].name : '';
    $('#custName').textContent = (name && !/^عميل\b/.test(name)) ? (name.split(/\s+/)[0] + '.') : 'بك.';
    $('#custPhone').textContent = DB.prettyPhone(phone);
    var list = $('#myOrders'), empty = $('#myEmpty');
    empty.hidden = orders.length > 0;
    list.innerHTML = orders.map(function (o) {
      var d = o.details || {};
      return '<article class="ord">' +
        '<div class="ord__top"><span class="ord__ref">' + esc(o.ref) + '</span>' + pill('status', o.status, DB.STATUS) + '</div>' +
        '<h3>باقة ' + esc(packName(o.package)) + (o.world ? '<small>التصميم: ' + esc(o.world) + (d.lang ? ' · ' + esc(d.lang) : '') + '</small>' : '') + '</h3>' +
        '<div class="ord__meta"><span>المبلغ <b>' + Number(o.amount).toLocaleString('en-US') + '</b> ' + esc(C.currency || 'ر.س') + '</span><span>تاريخ الطلب <b class="ord__date">' + esc(DB.date(o.created_at)) + '</b></span></div>' +
        '<div class="ord__row">' + pill('pay', o.payment_status, DB.PAY) + (o.payment_method ? '<span class="pill">' + esc(DB.METHOD[o.payment_method] || o.payment_method) + '</span>' : '') +
        (o.cv_service ? '<span class="pill">+ إنشاء سيرة ذاتية</span>' : o.cv_path ? '<span class="pill">السيرة الذاتية مرفوعة</span>' : '') +
        (canPay(o) ? '<a class="btn btn--accent btn--sm" href="../pay/?ref=' + esc(o.ref) + '"><span>ادفع الآن</span><i>←</i></a>' : '') +
        '<a class="lnk" href="https://wa.me/' + esc(C.contact.whatsapp) + '?text=' + encodeURIComponent('مرحبا، بخصوص طلبي ' + o.ref) + '" target="_blank" rel="noopener">استفسر عن الطلب ↗</a></div>' +
        '</article>';
    }).join('');
  }

  /* ======================= ADMIN ======================= */
  function monthKey(iso) { var d = new Date(iso); return d.getFullYear() + '-' + d.getMonth(); }
  function stats() {
    var now = monthKey(new Date().toISOString());
    var month = orders.filter(function (o) { return monthKey(o.created_at) === now && o.status !== 'cancelled'; });
    var revenue = orders.filter(function (o) { return o.payment_status === 'paid' && o.paid_at && monthKey(o.paid_at) === now; }).reduce(function (s, o) { return s + Number(o.amount || 0); }, 0);
    var working = orders.filter(function (o) { return o.status === 'in_progress' || o.status === 'paid'; }).length;
    var awaiting = orders.filter(function (o) { return o.status === 'new' && (o.payment_status === 'unpaid' || o.payment_status === 'pending'); }).length;
    $('#stats').innerHTML =
      '<div class="stat"><small>طلبات هذا الشهر</small><b>' + month.length + '</b></div>' +
      '<div class="stat stat--accent"><small>المدفوع هذا الشهر</small><b>' + revenue.toLocaleString('en-US') + '<i>' + esc(C.currency || 'ر.س') + '</i></b></div>' +
      '<div class="stat"><small>قيد التنفيذ</small><b>' + working + '</b></div>' +
      '<div class="stat"><small>جديد بانتظار الدفع</small><b>' + awaiting + '</b></div>';
  }
  function visible() {
    var q = query.trim().toLowerCase().replace(/\s+/g, '');
    return orders.filter(function (o) {
      if (filter !== 'all' && o.status !== filter) return false;
      if (!q) return true;
      return (o.ref + o.name + o.phone + (o.email || '') + (o.world || '') + packName(o.package)).toLowerCase().replace(/\s+/g, '').indexOf(q) > -1;
    });
  }
  function statusSel(o, cls) {
    return '<select class="sel ' + (cls || '') + '" data-status="' + esc(o.id) + '" aria-label="حالة الطلب">' + Object.keys(DB.STATUS).map(function (k) { return '<option value="' + k + '"' + (o.status === k ? ' selected' : '') + '>' + esc(DB.STATUS[k]) + '</option>'; }).join('') + '</select>';
  }
  function renderAdmin() {
    stats();
    var rows = visible(), list = $('#adminOrders');
    $('#adminEmpty').hidden = rows.length > 0;
    list.innerHTML = !rows.length ? '' :
      '<div class="row row--head"><span>الطلب</span><span>العميل</span><span>الباقة</span><span>المبلغ</span><span>الدفع</span><span>الحالة</span><span>التاريخ</span></div>' +
      rows.map(function (o) {
        return '<div class="row" data-open="' + esc(o.id) + '" role="button" tabindex="0">' +
          '<span class="row__ref">' + esc(o.ref) + '</span>' +
          '<div class="row__who"><b>' + esc(o.name) + '</b><span>' + esc(DB.prettyPhone(o.phone)) + '</span></div>' +
          '<div class="row__what">' + esc(packName(o.package)) + (o.cv_service ? ' <small style="color:var(--accent)">+ سيرة</small>' : '') + '<span>' + esc(o.world || '—') + '</span></div>' +
          '<span class="row__amt">' + Number(o.amount).toLocaleString('en-US') + '</span>' +
          '<span class="row__pay">' + pill('pay', o.payment_status, DB.PAY) + '</span>' +
          '<span class="row__status">' + statusSel(o) + '</span>' +
          '<span class="row__date">' + esc(DB.date(o.created_at)) + '</span>' +
          '</div>';
      }).join('');
  }
  $('#filters').addEventListener('change', function (e) { filter = e.target.value; renderAdmin(); });
  $('#search').addEventListener('input', function (e) { query = e.target.value; renderAdmin(); });
  $('#refresh').addEventListener('click', function () { var b = $('#refresh'); b.disabled = true; loadVisits(); loadOrders().then(function () { renderAdmin(); toast('تم التحديث'); }).catch(function (e) { toast(DB.friendly(e), true); }).then(function () { b.disabled = false; }); });

  function update(id, patch) {
    return db.from('orders').update(patch).eq('id', id).select().single().then(function (r) {
      if (r.error) throw r.error;
      orders = orders.map(function (o) { return o.id === id ? r.data : o; });
      if (current && current.id === id) current = r.data;
      return r.data;
    });
  }
  $('#adminOrders').addEventListener('change', function (e) {
    var sel = e.target.closest('[data-status]'); if (!sel) return;
    sel.classList.add('is-saving');
    update(sel.dataset.status, { status: sel.value }).then(function () { renderAdmin(); toast('تم تغيير الحالة'); }).catch(function (er) { toast(DB.friendly(er), true); renderAdmin(); });
  });
  $('#adminOrders').addEventListener('click', function (e) {
    if (e.target.closest('select')) return;
    var r = e.target.closest('[data-open]'); if (r) openDrawer(r.dataset.open);
  });
  $('#adminOrders').addEventListener('keydown', function (e) { var r = e.target.closest('[data-open]'); if (r && (e.key === 'Enter' || e.key === ' ') && !e.target.closest('select')) { e.preventDefault(); openDrawer(r.dataset.open); } });

  /* ---------- الزيارات والمصادر ---------- */
  var SRC_NAMES = { direct: 'مباشر / غير معروف', linkedin: 'لينكدإن', tiktok: 'تيك توك', instagram: 'إنستقرام', snapchat: 'سناب شات', x: 'إكس', google: 'قوقل', whatsapp: 'واتساب', facebook: 'فيسبوك', youtube: 'يوتيوب', search: 'بحث', ads: 'إعلانات' };
  var SHARE = ['linkedin', 'tiktok', 'instagram', 'snapchat', 'x', 'whatsapp', 'google'];
  var pct = function (a, b) { return b ? Math.round(a / b * 100) : 0; };
  var num = function (n) { return Number(n || 0).toLocaleString('en-US'); };
  function loadVisits() {
    var sec = $('#visits'); sec.hidden = false;
    db.rpc('visit_stats').then(function (r) {
      if (r.error) throw r.error;
      renderVisits(r.data || {}); $('#vnote').hidden = true;
    }).catch(function (e) {
      var m = String(e && e.message || '');
      $('#vnote').textContent = /visit_stats|schema cache|function/i.test(m) ? 'قسم الزيارات يحتاج تشغيل ملف supabase/visits.sql في SQL Editor مرة وحدة.' : DB.friendly(e);
      $('#vnote').hidden = false; $('#vstats').innerHTML = ''; $('#vbars').innerHTML = ''; $('#vsources').innerHTML = '';
    });
  }
  function renderVisits(d) {
    var P = d.periods || {}, t = P.today || {}, w = P['7d'] || {}, m = P['30d'] || {};
    var conv = pct(m.orders, m.visitors), paidPct = pct(m.paid, m.orders);
    $('#vstats').innerHTML =
      '<div class="stat"><small>زوار اليوم</small><b>' + num(t.visitors) + '</b></div>' +
      '<div class="stat"><small>زوار 7 أيام</small><b>' + num(w.visitors) + '</b></div>' +
      '<div class="stat"><small>زوار 30 يوم</small><b>' + num(m.visitors) + '</b></div>' +
      '<div class="stat"><small>فتحوا نموذج الطلب</small><b>' + num(m.openers) + '<i class="pct">' + pct(m.openers, m.visitors) + '%</i></b></div>' +
      '<div class="stat stat--accent"><small>نسبة التحويل لطلب</small><b>' + conv + '<i class="pct">%</i></b></div>' +
      '<div class="stat"><small>الطلبات المدفوعة</small><b>' + num(m.paid) + '<i class="pct">' + paidPct + '%</i></b></div>';
    var days = d.days || [], max = Math.max.apply(null, [1].concat(days.map(function (x) { return Number(x.visitors || 0); })));
    $('#vbars').innerHTML = days.map(function (x) {
      var dt = new Date(x.day + 'T00:00:00'), lbl = dt.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric' });
      var h = Math.max(3, Math.round(Number(x.visitors || 0) / max * 100));
      return '<div data-tip="' + esc(DB.date(x.day)) + ' · ' + num(x.visitors) + ' زائر · ' + num(x.orders) + ' طلب"><b style="height:' + h + '%"></b>' + (Number(x.orders) > 0 ? '<i></i>' : '') + '<small>' + esc(lbl) + '</small></div>';
    }).join('');
    var srcs = d.sources || [], top = Math.max.apply(null, [1].concat(srcs.map(function (x) { return Number(x.visitors || 0); })));
    $('#vsources').innerHTML = !srcs.length ? '<div class="src"><div class="name"><span style="color:var(--muted);font-weight:300">لسا ما فيه زيارات مسجّلة.</span></div></div>' :
      '<div class="src src--head"><span>المصدر</span><span>زوار</span><span>طلبات</span><span>تحويل</span></div>' +
      srcs.map(function (x) {
        return '<div class="src"><div class="name"><span>' + esc(SRC_NAMES[x.source] || x.source) + '</span><i style="--w:' + pct(x.visitors, top) + '%"></i></div><b>' + num(x.visitors) + '</b><b>' + num(x.orders) + (Number(x.paid) ? '<small style="color:#8fe3b4;font:400 11px/1 var(--mono)"> ·' + num(x.paid) + '</small>' : '') + '</b><b class="conv">' + pct(x.orders, x.visitors) + '%</b></div>';
      }).join('');
    $('#vlinksList').innerHTML = SHARE.map(function (k) {
      var u = 'https://wajhah.site/?s=' + k;
      return '<div class="vlink"><span>' + esc(SRC_NAMES[k]) + '</span><code>' + esc(u) + '</code><button type="button" data-copy="' + esc(u) + '">نسخ</button></div>';
    }).join('');
  }
  $('#shareLinks').addEventListener('click', function () { var l = $('#vlinks'); l.hidden = !l.hidden; });
  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-copy]'); if (!c) return;
    try { navigator.clipboard.writeText(c.dataset.copy).then(function () { toast('تم النسخ'); }); } catch (er) {}
  });

  /* ---------- درج التفاصيل ---------- */
  var drawer = $('#drawer');
  var LABELS = { field: 'المجال', lang: 'اللغة', domain: 'الدومين', timing: 'التسليم', links: 'روابط', notes: 'ملاحظات' };   /* cv و cv_name لهم قسم خاص */
  function opt(map, v, none) { return (none ? '<option value=""' + (!v ? ' selected' : '') + '>' + esc(none) + '</option>' : '') + Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (v === k ? ' selected' : '') + '>' + esc(map[k]) + '</option>'; }).join(''); }
  function openDrawer(id) {
    var o = orders.filter(function (x) { return x.id === id; })[0]; if (!o) return;
    current = o;
    var d = o.details || {};
    $('#dRef').textContent = o.ref;
    var kv = Object.keys(LABELS).filter(function (k) { return d[k]; }).map(function (k) {
      var v = String(d[k]);
      var html = k === 'links' ? v.split(/[\s,،]+/).filter(Boolean).map(function (u) { var h = /^https?:\/\//.test(u) ? u : 'https://' + u; return '<a href="' + esc(h) + '" target="_blank" rel="noopener">' + esc(u) + '</a>'; }).join('<br>') : esc(v);
      return '<div><span>' + LABELS[k] + '</span><b' + (k === 'links' ? ' class="num"' : '') + '>' + html + '</b></div>';
    }).join('');
    $('#dBody').innerHTML =
      '<div class="dsec"><h3>' + esc(o.name) + '<small>باقة ' + esc(packName(o.package)) + (o.world ? ' · ' + esc(o.world) : '') + ' · ' + Number(o.amount).toLocaleString('en-US') + ' ' + esc(C.currency || 'ر.س') + '</small></h3>' +
      '<div class="drow"><a class="btn btn--accent btn--sm" href="' + esc(waTo(o, 'مرحبا ' + o.name.split(/\s+/)[0] + '، معك عبدالملك من واجهة بخصوص طلبك ' + o.ref)) + '" target="_blank" rel="noopener"><span>واتساب العميل</span><i>↗</i></a>' +
      (o.email ? '<a class="lnk" href="mailto:' + esc(o.email) + '">' + esc(o.email) + '</a>' : '') + '</div></div>' +
      '<div class="dsec"><small>بيانات العميل</small><div class="kv">' +
      '<div><span>الجوال</span><b class="num">' + esc(DB.prettyPhone(o.phone)) + '</b></div>' +
      (o.email ? '<div><span>البريد</span><b class="num">' + esc(o.email) + '</b></div>' : '') +
      '<div><span>تاريخ الطلب</span><b>' + esc(DB.date(o.created_at, true)) + '</b></div>' +
      (o.paid_at ? '<div><span>تاريخ الدفع</span><b>' + esc(DB.date(o.paid_at, true)) + '</b></div>' : '') +
      '</div></div>' +
      '<div class="dsec"><small>السيرة الذاتية</small><div class="drow">' +
      (o.cv_path ? '<a class="btn btn--ghost btn--sm" id="dCv" href="#" target="_blank" rel="noopener" aria-disabled="true"><span>جاري تجهيز الرابط…</span><i>↓</i></a>' : '') +
      (o.cv_service ? '<span class="pill pill--new">طلب إنشاء سيرة ذاتية (+' + Number((C.addons && C.addons.cv && C.addons.cv.price) || 49) + ' ' + esc(C.currency || 'ر.س') + ')</span>' : '') +
      (!o.cv_path && !o.cv_service ? '<span class="pill">' + esc(d.cv || 'يرسلها لاحقًا') + (d.cv_name ? ' · ' + esc(d.cv_name) + ' (ما انرفع)' : '') + '</span>' : '') +
      '</div></div>' +
      (kv ? '<div class="dsec"><small>تفاصيل الطلب</small><div class="kv">' + kv + '</div></div>' : '') +
      '<form class="dsec" id="dForm"><small>الإدارة</small>' +
      '<div class="dgrid">' +
      '<div class="field"><label for="d-status">حالة الطلب</label><select id="d-status" name="status">' + opt(DB.STATUS, o.status) + '</select></div>' +
      '<div class="field"><label for="d-pay">حالة الدفع</label><select id="d-pay" name="payment_status">' + opt(DB.PAY, o.payment_status) + '</select></div>' +
      '<div class="field"><label for="d-method">طريقة الدفع</label><select id="d-method" name="payment_method">' + opt(DB.METHOD, o.payment_method || '', 'غير محددة') + '</select></div>' +
      '<div class="field"><label for="d-pref">رقم العملية</label><input id="d-pref" name="payment_ref" type="text" dir="ltr" value="' + esc(o.payment_ref || '') + '" placeholder="من البوابة أو رقم الحوالة"></div>' +
      '</div>' +
      '<div class="field"><label for="d-notes">ملاحظاتك (ما يشوفها العميل)</label><textarea id="d-notes" name="admin_notes" placeholder="وين وصلنا، وش ناقص، أي اتفاق…">' + esc(o.admin_notes || '') + '</textarea></div>' +
      '<button class="btn btn--sm" type="submit"><span>احفظ</span><i>←</i></button>' +
      '</form>';
    if (o.cv_path) {
      db.storage.from('cvs').createSignedUrl(o.cv_path, 600, { download: true }).then(function (r) {
        var a = $('#dCv'); if (!a) return;
        if (r.error) throw r.error;
        a.href = r.data.signedUrl; a.removeAttribute('aria-disabled'); a.querySelector('span').textContent = 'تحميل السيرة الذاتية' + (d.cv_name ? ' · ' + d.cv_name : '');
      }).catch(function (er) { var a = $('#dCv'); if (a) a.querySelector('span').textContent = 'تعذّر فتح الملف: ' + DB.friendly(er); });
    }
    $('#dForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = $('button[type=submit]', e.target); busy(btn, true);
      var fd = new FormData(e.target), patch = {};
      fd.forEach(function (v, k) { patch[k] = String(v).trim() || null; });
      patch.status = patch.status || o.status; patch.payment_status = patch.payment_status || o.payment_status;
      update(o.id, patch).then(function () { renderAdmin(); toast('تم الحفظ'); closeDrawer(); }).catch(function (er) { toast(DB.friendly(er), true); }).then(function () { busy(btn, false); });
    });
    drawer.classList.add('is-open'); drawer.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden';
  }
  function closeDrawer() { drawer.classList.remove('is-open'); drawer.setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; current = null; }
  $('#drawerX').addEventListener('click', closeDrawer);
  $('#drawerBg').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && drawer.classList.contains('is-open')) closeDrawer(); });

  /* معاينة الشكل ببيانات تجريبية من الكونسول (ما تلمس القاعدة): __acct.preview(list, true|false) */
  window.__acct = { preview: function (list, admin, stats) { orders = list || []; session = session || { user: { phone: '966512345678' } }; if (admin) { renderAdmin(); show('admin'); if (stats) { $('#visits').hidden = false; renderVisits(stats); } } else { renderCustomer(); show('customer'); } } };

  boot();
})();
