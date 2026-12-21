/* واجهة قطع الأثاث: قطع حقيقية من تصميم المدخل تطفو مبعثرة ثم تترتب.
   data-mode="scene": تتجمع كجلسة كاملة · data-mode="photo": تتجمع ثم تنفتح صورة المشروع بملء الشاشة */
(() => {
  const hero = $('#hero'), box = $('#pieces'), frame = $('#frame');
  const photo = hero.dataset.mode === 'photo';
  const P = [
    { id: 'chand', a: 1.148, x: 285, y: 0,   w: 430, d: [.27, .2, 1.2, -5],   m: [.5, .14, 1.15, -4] },
    { id: 'tree',  a: .457,  x: 772, y: 318, w: 240, d: [.06, .52, 1.25, -8], m: [.1, .36, 1.2, -8] },
    { id: 'lamp',  a: .448,  x: 182, y: 528, w: 92,  d: [.55, .17, 2.1, 12],  m: [.88, .3, 2, 10] },
    { id: 'sofa',  a: 2.593, x: 150, y: 590, w: 760, d: [.26, .8, .95, 4],    m: [.42, 1.04, 1.1, 4] },
    { id: 'chair', a: 1.04,  x: 690, y: 700, w: 290, d: [.6, .8, 1.4, -9],    m: [.78, .5, 1.4, -9] },
  ];
  P.forEach((p, i) => {
    box.insertAdjacentHTML('beforeend', `<div class="pc" style="z-index:${i + 1}"><img src="img/cut/${p.id}.webp" alt=""></div>`);
    p.el = box.lastChild; p.im = p.el.firstChild; p.ph = Math.random() * 6.28; p.sp = .35 + Math.random() * .3;
  });
  const st = { amp: 1 }, mouse = { x: 0, y: 0, cx: 0, cy: 0 };
  let tl;

  function build() {
    if (tl) { tl.scrollTrigger.kill(); tl.kill(); }
    const W = innerWidth, H = innerHeight, mob = W < 820;
    const S = mob ? Math.min(W * .9, H * .5) : Math.min(H * .76, W * .46);
    const fx = mob ? (W - S) / 2 : W * .07, fy = mob ? 84 : (H - S) / 2 + 20, k = S / 1000;
    hero.style.setProperty('--S', S + 'px'); hero.style.setProperty('--fy', fy + 'px');
    gsap.set(frame, { left: fx, top: fy, width: S, height: S });
    P.forEach((p) => {
      const w = p.w * k, h = w / p.a, l = fx + p.x * k, t = fy + p.y * k, c = mob ? p.m : p.d;
      gsap.set(p.el, { left: l, top: t, width: w, height: h, opacity: 1,
        x: c[0] * W - (l + w / 2), y: c[1] * H - (t + h / 2), scale: c[2], rotation: c[3] });
    });
    gsap.set(['#heroTitle', '#hint'], { clearProps: 'all' });
    gsap.set('#floor', { opacity: 0 }); gsap.set('#cap3', { autoAlpha: 0, y: 40 }); st.amp = 1;
    if (photo) gsap.set('#reveal', { clipPath: `circle(0% at ${mob ? 50 : 30}% ${mob ? 38 : 58}%)` });

    if (reduceM) {
      P.forEach((p) => gsap.set(p.el, { x: 0, y: 0, scale: 1, rotation: 0 }));
      gsap.set('#floor', { opacity: 1 }); gsap.set('#heroTitle', { autoAlpha: 0 }); gsap.set('#cap3', { autoAlpha: 1, y: 0 }); st.amp = 0;
      return;
    }
    tl = gsap.timeline({ defaults: { ease: 'none' },
      scrollTrigger: { trigger: hero, start: 'top top', end: photo ? '+=380%' : '+=300%', pin: true, scrub: .9, refreshPriority: 2 } });
    const A = photo ? .42 : .52;   /* نهاية الترتيب */
    tl.to('#heroTitle', { autoAlpha: 0, y: -50, duration: .14, ease: 'power2.in' }, .03)
      .to('#hint', { autoAlpha: 0, duration: .08 }, .02)
      .to(st, { amp: 0, duration: A }, 0);
    P.forEach((p, i) => tl.to(p.el, { x: 0, y: 0, scale: 1, rotation: 0, duration: A - .08, ease: 'power3.inOut' }, .05 + i * .012));
    tl.fromTo('#floor', { opacity: 0, scaleX: .6 }, { opacity: 1, scaleX: 1, duration: .14 }, A - .08);
    if (photo) {
      tl.to('#reveal', { clipPath: `circle(150% at ${mob ? 50 : 30}% ${mob ? 38 : 58}%)`, duration: .34, ease: 'power2.inOut' }, A + .08)
        .fromTo('#revealImg', { scale: 1.25 }, { scale: 1, duration: .5 }, A + .08)
        .fromTo('#cap3', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: .12, ease: 'power2.out' }, A + .34);
    } else {
      tl.fromTo('#cap3', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: .12, ease: 'power2.out' }, A + .04);
    }
    tl.set({}, {}, 1);
  }

  addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; });
  gsap.ticker.add((t) => {
    mouse.cx += (mouse.x - mouse.cx) * .05; mouse.cy += (mouse.y - mouse.cy) * .05;
    P.forEach((p, i) => {
      const d = (i % 3 + 1) * 10;
      p.im.style.transform = `translate3d(${(Math.sin(t * p.sp + p.ph) * 10 + mouse.cx * -d * 2) * st.amp}px,${(Math.cos(t * p.sp * .8 + p.ph) * 14 + mouse.cy * -d * 2) * st.amp}px,0) rotate(${Math.sin(t * p.sp * .6 + p.ph) * 2.2 * st.amp}deg)`;
    });
  });
  build();
  let rw = innerWidth, to;
  addEventListener('resize', () => { if (innerWidth === rw) return; rw = innerWidth; clearTimeout(to); to = setTimeout(() => { build(); ScrollTrigger.refresh(); }, 200); });
})();
