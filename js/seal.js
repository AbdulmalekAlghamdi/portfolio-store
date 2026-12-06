/* ختم «متجر موثّق»: فتح/إغلاق البطاقة، وتعبئة اسم المتجر ورقم الشهادة ورابط التحقق من config.js */
(function () {
  var root = document.getElementById('seal'); if (!root) return;
  var C = window.STORE || {}, sbc = (C.legal && C.legal.sbc) || {};
  var btn = root.querySelector('.seal__btn'), card = root.querySelector('.seal__card'), x = root.querySelector('.seal__x');
  var all = function (sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); };
  if (C.brand && C.brand.ar) all('[data-sbc="store"]').forEach(function (e) { e.textContent = C.brand.ar; });
  if (sbc.cert) all('[data-sbc="cert"]').forEach(function (e) { e.textContent = sbc.cert; });
  if (sbc.verify) all('a[data-sbc="verify"]').forEach(function (a) { a.href = sbc.verify; });
  function set(on) {
    root.classList.toggle('is-open', on);
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    card.setAttribute('aria-hidden', on ? 'false' : 'true');
  }
  var isOpen = function () { return root.classList.contains('is-open'); };
  btn.addEventListener('click', function () { set(!isOpen()); });
  x.addEventListener('click', function () { set(false); });
  document.addEventListener('click', function (e) { if (isOpen() && !root.contains(e.target)) set(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen()) { set(false); btn.focus(); } });
})();
