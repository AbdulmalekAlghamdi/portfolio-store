/* ============================================================
   واجهة — store.js
   WebGL gradient worlds + Lenis + GSAP + order flow
   ============================================================ */
(function () {
  'use strict';
  const C = window.STORE, DBH = window.WAJHA_DB;   /* db.js: Supabase عند الحاجة + الرقم المرجعي */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);
  gsap.registerPlugin(ScrollTrigger, SplitText);

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const fmt = n => Number(n).toLocaleString('en-US');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const host = u => { try { return new URL(u).host; } catch (e) { return ''; } };

  /* الهوية: ليل + توهج بنفسجي واحد (glow) + لمسة violet-deep. ألوان العوالم تطغى فقط داخل قسم العوالم */
  const BRAND = { palette: ['#07070f', '#0d0b1c', '#34276b', '#5b3fe0'], accent: '#c4b5fd', ink: '#0b0920' };

  /* ======================= RENDER FROM CONFIG ======================= */
  function worldHTML(w, i) {
    const tall = w.shots.mobileTall || w.shots.mobile;
    const total = String(C.worlds.length).padStart(2, '0');
    return `
<section class="world" id="w-${w.id}" data-i="${i}" data-id="${w.id}">
  <div class="world__ghost" aria-hidden="true">${esc(w.en)}</div>
  <div class="world__grid">
    <div class="world__text">
      <div class="world__kicker"><b>${w.num} / ${total}</b><span>${esc(w.kicker)}</span></div>
      <h2 class="world__title">${esc(w.name)}<small>${esc(w.en)}</small></h2>
      <p class="world__desc">${esc(w.desc)}</p>
      <ul class="world__tags">${w.tags.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <div class="world__foot">
        <div class="world__price"><span>ابتداءً من</span><b>${fmt(w.from)}<small>${C.currency}</small></b></div>
        <div class="world__links">
          <button class="btn btn--accent btn--sm" type="button" data-order data-world="${esc(w.name)}"><span>اطلب هذا التصميم</span><i>←</i></button>
          ${w.live ? `<a class="link" href="${esc(w.live)}" target="_blank" rel="noopener" data-cursor="شوف">شوفه مباشر ↗</a>` : ''}
        </div>
      </div>
    </div>
    <div class="world__media">
      <div class="tilt" data-tilt>
        <div class="mock__glow" aria-hidden="true"></div>
        <figure class="mock mock--browser" data-cursor="${w.live ? 'شوف' : ''}">
          <div class="mock__bar"><i></i><i></i><i></i><span>${w.live ? esc(host(w.live)) : 'your-name.site'}</span></div>
          <div class="mock__screen"><img src="${w.shots.desktop}" alt="${esc(w.name)} — نسخة سطح المكتب" loading="${i === 0 ? 'eager' : 'lazy'}"></div>
        </figure>
        <figure class="mock mock--phone">
          <div class="mock__screen"><img src="${tall}" alt="${esc(w.name)} — نسخة الجوال" class="${w.shots.mobileTall ? 'is-tall' : ''}" loading="${i === 0 ? 'eager' : 'lazy'}"></div>
        </figure>
      </div>
    </div>
  </div>
  <div class="world__meta" aria-hidden="true"><span>WORLD ${w.num}</span><span>${esc(w.en)} · PORTFOLIO</span></div>
</section>`;
  }

  function packHTML(p) {
    return `
<article class="pack${p.featured ? ' pack--featured' : ''}" data-reveal>
  ${p.featured ? '<span class="pack__badge">الأكثر طلبًا</span>' : ''}
  <div class="pack__head"><h3 class="pack__name">${esc(p.name)}</h3><p class="pack__tag">${esc(p.tagline)}</p></div>
  <div class="pack__price"><b>${fmt(p.price)}</b><small>${C.currency}</small><span class="pack__days">${esc(p.days)}</span></div>
  ${p.support ? `<div class="pack__support"><b>دعم مجاني ${p.support === 12 ? 'لمدة سنة' : p.support + ' شهر'}</b><span>${p.edits} تعديلات خلال السنة بعد الـ30 يوم المفتوحة</span></div>` : ''}
  ${C.payments && C.payments.tamara && C.payments.tamara.enabled ? `<div class="pack__split">أو ${C.payments.tamara.instalments || 4} دفعات × ${Number(p.price / (C.payments.tamara.instalments || 4)).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${C.currency} بدون فوائد مع تمارا</div>` : ''}
  <ul>${p.features.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
  <button class="btn" type="button" data-order data-pack="${esc(p.name)}"><span>اطلب باقة ${esc(p.name)}</span><i>←</i></button>
</article>`;
  }

  const CHK = '<span class="pick__chk"><svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg></span>';

  function render() {
    $$('[data-brand-ar]').forEach(e => e.textContent = C.brand.ar);
    $$('[data-brand-en]').forEach(e => e.textContent = C.brand.en);
    $$('[data-tagline]').forEach(e => e.textContent = C.brand.tagline);

    $('#stage').innerHTML = C.worlds.map(worldHTML).join('');
    $('#pnav').innerHTML = C.worlds.map((w, i) => `<button type="button" data-go="${i}"><small>${w.num}</small>${esc(w.name)}</button>`).join('');

    const othersTrack = $('#othersTrack');
    const cards = !othersTrack ? '' : (C.others || []).map(o => `
<a class="ocard${o.portrait ? ' ocard--portrait' : ''}" href="${esc(o.url)}" target="_blank" rel="noopener" data-cursor="زيارة">
  <img src="${o.img}" alt="${esc(o.name)}" loading="lazy">
  <figcaption>${esc(o.name)}<span>${esc(host(o.url))}</span></figcaption>
</a>`).join('');
    if (othersTrack) othersTrack.innerHTML = cards + cards;

    $('#packs').innerHTML = C.packages.map(packHTML).join('');
    $('#faq').innerHTML = C.faq.map(f => `<details data-reveal><summary>${esc(f.q)}<i></i></summary><div class="faq__a">${esc(f.a)}</div></details>`).join('');

    $('#pickWorld').innerHTML = C.worlds.map((w, i) => `
<label><input type="radio" name="world" value="${esc(w.name)}" ${i === 0 ? 'checked' : ''}>
  <div class="pick__img"><img src="${w.shots.desktop}" alt="" loading="lazy"></div>
  <div class="pick__t">${esc(w.name)}<small>${esc(w.en)}</small></div>${CHK}</label>`).join('') + `
<label><input type="radio" name="world" value="تصميم مخصّص">
  <div class="pick__img" style="display:grid;place-items:center;font:800 28px/1 var(--display);color:var(--muted)">؟</div>
  <div class="pick__t">تصميم مخصّص<small>CUSTOM</small></div>${CHK}</label>`;

    $('#pickPack').innerHTML = C.packages.map(p => `
<label><input type="radio" name="pack" value="${esc(p.name)}" ${p.featured ? 'checked' : ''}>
  <div class="pick__t">${esc(p.name)}<span class="pick__p">${fmt(p.price)} <small>${C.currency}</small></span></div>
  <small style="color:var(--muted);font-size:12px;line-height:1.5">${esc(p.tagline)}</small>${CHK}</label>`).join('');

    $$('[data-wa]').forEach(a => a.href = `https://wa.me/${C.contact.whatsapp}`);
    const cvAddon = C.addons && C.addons.cv; if (cvAddon) { $$('[data-addon-cv]').forEach(e => e.textContent = `${fmt(cvAddon.price)} ${C.currency}`); $$('[data-addon-cv-num]').forEach(e => e.textContent = '+' + fmt(cvAddon.price)); }
    $$('[data-mail]').forEach(a => { a.href = `mailto:${C.contact.email}`; if (a.dataset.mail === 'text') a.textContent = C.contact.email; });
    $$('[data-cal]').forEach(a => a.href = C.contact.calendar);
    /* روابط اختيارية: لو فاضية في config تختفي من الصفحة */
    $$('[data-li]').forEach(a => C.contact.linkedin ? a.href = C.contact.linkedin : a.remove());
    $$('[data-ig]').forEach(a => C.contact.instagram ? a.href = C.contact.instagram : a.remove());
    const y = $('#year'); if (y) y.textContent = new Date().getFullYear();
  }

  /* ======================= WEBGL GRADIENT ======================= */
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const GL = (() => {
    const canvas = $('#gl');
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    const state = BRAND.palette.map(hex);
    if (!gl) { canvas.style.background = 'radial-gradient(60% 60% at 50% 40%,#161236,#07070f)'; return { set() {}, on() { canvas.classList.add('is-on'); } }; }
    const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    const fs = `
precision highp float;
uniform vec2 u_res;uniform float u_time;
uniform vec3 u_c1,u_c2,u_c3,u_c4;
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec2 mod289(vec2 x){return x-floor(x*(1./289.))*289.;}
vec3 permute(vec3 x){return mod289(((x*34.)+1.)*x);}
float snoise(vec2 v){
  const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
  vec2 i=floor(v+dot(v,C.yy));vec2 x0=v-i+dot(i,C.xx);
  vec2 i1=(x0.x>x0.y)?vec2(1.,0.):vec2(0.,1.);
  vec4 x12=x0.xyxy+C.xxzz;x12.xy-=i1;i=mod289(i);
  vec3 p=permute(permute(i.y+vec3(0.,i1.y,1.))+i.x+vec3(0.,i1.x,1.));
  vec3 m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.);m=m*m;m=m*m;
  vec3 x=2.*fract(p*C.www)-1.;vec3 h=abs(x)-.5;vec3 ox=floor(x+.5);vec3 a0=x-ox;
  m*=1.79284291400159-.85373472095314*(a0*a0+h*h);
  vec3 g;g.x=a0.x*x0.x+h.x*x0.y;g.yz=a0.yz*x12.xz+h.yz*x12.yw;return 130.*dot(m,g);}
void main(){
  vec2 uv=gl_FragCoord.xy/u_res;
  vec2 p=uv;p.x*=u_res.x/u_res.y;
  float t=u_time*.06;
  vec2 q=vec2(snoise(p*.5+vec2(t*.5,-t*.3)),snoise(p*.5+vec2(-t*.4,t*.45)+vec2(5.2,1.3)));
  vec2 pp=p+q*.55;
  float n1=snoise(pp*.65+vec2(t*.35,-t*.2));
  float n2=snoise(pp*.85-vec2(t*.3,t*.4)+vec2(3.1,1.7));
  float n3=snoise(pp*.5+vec2(-t*.25,t*.5)+vec2(7.3,2.9));
  vec3 col=u_c1;
  col=mix(col,u_c2,smoothstep(-.7,.9,n1));
  col=mix(col,u_c3,smoothstep(.0,1.15,n2)*.7);
  col=mix(col,u_c4,smoothstep(.15,1.3,n3)*.5);
  float v=smoothstep(1.35,.15,length((uv-vec2(.5,.45))*vec2(1.15,1.)));
  col*=mix(.4,1.,v);
  col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*(1.5/255.);
  gl_FragColor=vec4(col,1.);}`;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog); gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = n => gl.getUniformLocation(prog, n);
    const uRes = U('u_res'), uTime = U('u_time'), uC = [U('u_c1'), U('u_c2'), U('u_c3'), U('u_c4')];
    let w = 0, h = 0, running = true, start = performance.now();
    function resize() {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      w = Math.floor(innerWidth * dpr * .6); h = Math.floor(innerHeight * dpr * .6);
      canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h);
    }
    function frame(now) {
      if (!running) return;
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uTime, (now - start) / 1000);
      state.forEach((c, i) => gl.uniform3f(uC[i], c[0], c[1], c[2]));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      requestAnimationFrame(frame);
    }
    addEventListener('resize', resize); resize();
    document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) requestAnimationFrame(frame); });
    requestAnimationFrame(frame);
    return {
      on() { canvas.classList.add('is-on'); },
      set(palette, dur = 1.2) {
        palette.forEach((hx, i) => { const t = hex(hx); gsap.to(state[i], { 0: t[0], 1: t[1], 2: t[2], duration: dur, ease: 'power2.inOut', overwrite: true }); });
      }
    };
  })();

  /* world palette → background + accent */
  let currentWorld = null;
  function setWorld(w) {
    const key = w ? w.id : 'brand';
    if (currentWorld === key) return;
    currentWorld = key;
    const p = w || BRAND;
    document.body.dataset.world = key;
    document.body.style.setProperty('--accent', p.accent);
    document.body.style.setProperty('--accent-ink', p.ink);
    GL.set(p.palette);
    $$('#pnav button').forEach(b => b.classList.toggle('is-on', !!w && +b.dataset.go === C.worlds.indexOf(w)));
  }

  /* ======================= LENIS ======================= */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({ lerp: .09, smoothWheel: true, syncTouch: false });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  function scrollTo(target, offset = 0) {
    if (lenis) lenis.scrollTo(target, { offset, duration: 1.5, easing: t => 1 - Math.pow(1 - t, 4) });
    else {
      const y = (typeof target === 'number' ? target : target.getBoundingClientRect().top + scrollY) + offset;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  }
  const lockScroll = on => { document.documentElement.classList.toggle('lenis-stopped', on); if (lenis) on ? lenis.stop() : lenis.start(); };

  /* ======================= SPLASH + INTRO ======================= */
  function splash(done) {
    const sp = $('#splash'), num = $('#countNum'), o = { v: 0 };
    const quick = sessionStorage.getItem('wajha-seen') === '1';
    sessionStorage.setItem('wajha-seen', '1');
    if (reduce) { sp.classList.add('is-done'); return done(); }
    const tl = gsap.timeline({ onComplete: () => { sp.classList.add('is-done'); done(); } });
    const D = quick ? .45 : 1;
    tl.to('.splash__word b span', { y: 0, duration: 1.1 * D, ease: 'power4.out' }, 0)
      .to('.splash__word i', { opacity: 1, duration: .6 * D }, .4 * D)
      .to(o, { v: 100, duration: 1.9 * D, ease: 'power2.inOut', onUpdate: () => num.textContent = String(Math.round(o.v)).padStart(3, '0') }, 0)
      .to('.splash__bar b', { scaleX: 1, duration: 1.9 * D, ease: 'power2.inOut' }, 0)
      .to('.splash__word b span', { y: '-110%', duration: .6, ease: 'power3.in' }, '+=.1')
      .to(['.splash__ft', '.splash__word i'], { opacity: 0, duration: .4 }, '<');
  }

  function heroIntro() {
    document.body.classList.remove('is-loading');
    document.body.classList.add('is-ready');
    GL.on();
    if (reduce) return;
    const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
    tl.to('.hero__title .l__in', { y: 0, duration: 1.4, stagger: .14 }, .1)
      .fromTo('.hero__lead', { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 1.1 }, .6)
      .fromTo('.hero__cta', { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 1 }, .8)
      .fromTo('.hero__stats', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 1 }, 1)
      .to('.cue', { opacity: 1, duration: 1 }, 1.2)
      .from('.hud > *', { opacity: 0, duration: 1.4, stagger: .04 }, .4);
    ScrollTrigger.refresh();
  }

  /* HUD ticking numbers */
  function hud() {
    const cells = $$('[data-hud]'); if (!cells.length) return;
    setInterval(() => {
      const c = cells[Math.floor(Math.random() * cells.length)];
      let n = 0; const id = setInterval(() => {
        c.textContent = String(Math.floor(Math.random() * 90) + 10);
        if (++n > 5) clearInterval(id);
      }, 55);
    }, 1400);
  }

  /* ======================= WORLDS STAGE ======================= */
  let activeIdx = 0;
  function buildWorlds() {
    const worlds = $$('.world'), N = worlds.length, stage = $('#stage'), section = $('#worlds');
    if (!N) return;
    /* لون العالم ما يتطبّق إلا والقسم فعلاً في الشاشة (القفزات السريعة تطلق onEnter للعوالم بعد onLeave للقسم) */
    let secST = null;
    const setActive = i => { activeIdx = i; if (secST && !secST.isActive) return; setWorld(C.worlds[i]); };

    /* palette leaves/enters the worlds section */
    secST = ScrollTrigger.create({
      trigger: section, start: 'top 55%', end: 'bottom 45%',
      onEnter: () => setActive(activeIdx), onEnterBack: () => setActive(activeIdx),
      onLeave: () => setWorld(null), onLeaveBack: () => setWorld(null)
    });
    /* بعد أي refresh (تحميل صور، تغيير مقاس) نرجّع اللوحة للحالة الصحيحة: لون العالم داخل القسم، وبنفسجي الهوية خارجه */
    ScrollTrigger.addEventListener('refresh', () => { if (secST.isActive) setActive(activeIdx); else if (currentWorld) setWorld(null); });

    const mm = gsap.matchMedia();

    /* ---- desktop: pinned stage, worlds crossfade ---- */
    mm.add('(min-width: 900px)', () => {
      worlds.forEach((w, i) => gsap.set(w, { autoAlpha: i === 0 ? 1 : 0 }));
      const tl = gsap.timeline({ paused: true });
      worlds.forEach((w, i) => {
        const text = $$('.world__text > *', w), media = $('.tilt', w), ghost = $('.world__ghost', w);
        const t0 = i;
        if (i > 0) {
          tl.set(w, { autoAlpha: 1 }, t0 + .04)
            .fromTo(media, { yPercent: 24, scale: .86, autoAlpha: 0, rotationX: 10 }, { yPercent: 0, scale: 1, autoAlpha: 1, rotationX: 0, duration: .44, ease: 'power2.out' }, t0 + .05)
            .fromTo(text, { y: 56, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .4, stagger: .035, ease: 'power2.out' }, t0 + .08)
            .fromTo(ghost, { xPercent: -10, autoAlpha: 0 }, { xPercent: 0, autoAlpha: .045, duration: .45, ease: 'power2.out' }, t0 + .05);
        }
        tl.addLabel('w' + i, i === 0 ? 0 : t0 + .5);
        if (i < N - 1) {
          tl.to(media, { yPercent: -18, scale: .93, autoAlpha: 0, rotationX: -8, duration: .38, ease: 'power2.in' }, t0 + .6)
            .to(text, { y: -44, autoAlpha: 0, duration: .32, stagger: .025, ease: 'power2.in' }, t0 + .6)
            .to(ghost, { xPercent: 10, autoAlpha: 0, duration: .4, ease: 'power2.in' }, t0 + .6)
            .set(w, { autoAlpha: 0 }, t0 + 1);
        }
      });
      tl.add(() => {}, N);

      const st = ScrollTrigger.create({
        trigger: stage, start: 'top top', end: () => '+=' + Math.round(N * innerHeight * .95),
        pin: true, scrub: .9, animation: tl, anticipatePin: 1,
        snap: { snapTo: 'labels', duration: { min: .25, max: .75 }, delay: .04, ease: 'power2.inOut' },
        onUpdate: self => {
          if (!self.isActive) return;
          const idx = Math.max(0, Math.min(N - 1, Math.floor(self.progress * N)));
          if (idx !== activeIdx) setActive(idx);
        },
        onToggle: self => document.body.classList.toggle('in-worlds', self.isActive)
      });

      const goTo = i => {
        const t = tl.labels['w' + i] / N;
        scrollTo(st.start + t * (st.end - st.start));
      };
      const onNav = e => { const b = e.target.closest('[data-go]'); if (b) goTo(+b.dataset.go); };
      $('#pnav').addEventListener('click', onNav);

      /* mouse parallax on the active world */
      let rx = [], ry = [];
      if (fine) {
        worlds.forEach((w, i) => {
          const t = $('.tilt', w);
          rx[i] = gsap.quickTo(t, 'rotationX', { duration: 1, ease: 'power3' });
          ry[i] = gsap.quickTo(t, 'rotationY', { duration: 1, ease: 'power3' });
        });
      }
      const onMove = e => {
        if (!fine || !document.body.classList.contains('in-worlds')) return;
        const nx = (e.clientX / innerWidth - .5) * 2, ny = (e.clientY / innerHeight - .5) * 2;
        rx[activeIdx] && rx[activeIdx](-ny * 5); ry[activeIdx] && ry[activeIdx](nx * 7);
      };
      addEventListener('mousemove', onMove);

      return () => { $('#pnav').removeEventListener('click', onNav); removeEventListener('mousemove', onMove); st.kill(); tl.kill(); document.body.classList.remove('in-worlds'); };
    });

    /* ---- mobile: stacked sections, simple reveals ---- */
    mm.add('(max-width: 899px)', () => {
      worlds.forEach((w, i) => {
        gsap.set(w, { clearProps: 'all' });
        ScrollTrigger.create({ trigger: w, start: 'top 55%', end: 'bottom 45%', onEnter: () => setActive(i), onEnterBack: () => setActive(i) });
        gsap.from($$('.tilt, .world__text > *', w), { y: 44, autoAlpha: 0, duration: 1, stagger: .06, ease: 'power3.out', scrollTrigger: { trigger: w, start: 'top 78%' } });
      });
    });

    /* phone crawl distance */
    const setScreenH = () => $$('.mock--phone .mock__screen').forEach(s => s.style.setProperty('--screen-h', s.clientHeight + 'px'));
    setScreenH(); addEventListener('resize', setScreenH);
    $$('.mock img').forEach(img => { if (!img.complete) img.addEventListener('load', () => { setScreenH(); ScrollTrigger.refresh(); }, { once: true }); });
  }

  /* ======================= SECTION ANIMATIONS ======================= */
  function sections() {
    /* split titles into words (Arabic-safe: words stay whole) */
    const splitWords = el => {
      const walk = node => {
        Array.from(node.childNodes).forEach(n => {
          if (n.nodeType === 3) {
            const frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach(p => {
              if (!p) return;
              if (/^\s+$/.test(p)) frag.appendChild(document.createTextNode(p));
              else { const s = document.createElement('span'); s.className = 'w'; s.textContent = p; frag.appendChild(s); }
            });
            n.replaceWith(frag);
          } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
        });
      };
      walk(el); return $$('.w', el);
    };
    $$('[data-split]').forEach(el => {
      const words = splitWords(el);
      if (reduce) return;
      gsap.from(words, { yPercent: 80, opacity: 0, duration: 1.1, stagger: .07, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
    });

    /* generic reveals */
    ScrollTrigger.batch('[data-reveal]', {
      start: 'top 90%',
      onEnter: batch => batch.forEach((el, i) => setTimeout(() => el.classList.add('is-in'), i * 90))
    });

    /* process line + lit steps */
    const steps = $$('.step'), line = $('.steps__line b');
    if (steps.length && line) {
      ScrollTrigger.create({
        trigger: '.steps', start: 'top 70%', end: 'bottom 55%', scrub: .6,
        onUpdate: self => {
          gsap.set(line, { scaleX: self.progress });
          steps.forEach((s, i) => s.classList.toggle('is-lit', self.progress >= i / (steps.length - 1) - .02));
        }
      });
    }

    /* ghost parallax in CTA */
    const cta = $('.cta__title');
    if (cta && !reduce) gsap.fromTo(cta, { yPercent: 18 }, { yPercent: -8, ease: 'none', scrollTrigger: { trigger: '.cta', start: 'top bottom', end: 'bottom top', scrub: true } });
  }

  /* ======================= CURSOR + MAGNETIC ======================= */
  function cursor() {
    if (!fine || reduce) return;
    const cur = $('#cursor'), dot = $('.cursor__dot', cur), ring = $('.cursor__ring', cur), label = $('span', ring);
    const dx = gsap.quickTo(dot, 'x', { duration: .12, ease: 'power3' }), dy = gsap.quickTo(dot, 'y', { duration: .12, ease: 'power3' });
    const rx = gsap.quickTo(ring, 'x', { duration: .45, ease: 'power3' }), ry = gsap.quickTo(ring, 'y', { duration: .45, ease: 'power3' });
    addEventListener('mousemove', e => { dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY); }, { passive: true });
    const SEL = 'a,button,summary,label,input,select,textarea,[data-cursor]';
    document.addEventListener('mouseover', e => {
      const t = e.target.closest(SEL);
      cur.classList.toggle('is-hover', !!t);
      const lb = t && t.closest('[data-cursor]');
      const txt = lb ? lb.dataset.cursor : '';
      cur.classList.toggle('is-label', !!txt); label.textContent = txt || '';
    });
    document.addEventListener('mouseleave', () => cur.style.opacity = '0');
    document.addEventListener('mouseenter', () => cur.style.opacity = '1');
    addEventListener('mousedown', () => cur.classList.add('is-down'));
    addEventListener('mouseup', () => cur.classList.remove('is-down'));
  }

  function magnetic() {
    if (!fine || reduce) return;
    document.addEventListener('mousemove', e => {
      const b = e.target.closest('.btn'); if (!b) return;
      const r = b.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) * .22, y = (e.clientY - (r.top + r.height / 2)) * .3;
      gsap.to(b, { x, y, duration: .6, ease: 'power3' });
    });
    document.addEventListener('mouseout', e => {
      const b = e.target.closest('.btn'); if (!b || b.contains(e.relatedTarget)) return;
      gsap.to(b, { x: 0, y: 0, duration: .9, ease: 'elastic.out(1,.45)' });
    });
  }

  /* ======================= MENU + ANCHORS ======================= */
  function nav() {
    const toggle = () => { const on = !document.body.classList.contains('menu-open'); document.body.classList.toggle('menu-open', on); lockScroll(on); };
    $('#menuBtn').addEventListener('click', toggle);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menu-open')) toggle(); });
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]'); if (!a) return;
      const id = a.getAttribute('href'); if (id.length < 2) return;
      const t = document.querySelector(id); if (!t) return;
      e.preventDefault();
      if (document.body.classList.contains('menu-open')) { toggle(); setTimeout(() => scrollTo(t, -60), 350); }
      else scrollTo(t, -60);
    });
  }

  /* ======================= ORDER ======================= */
  const Order = (() => {
    const el = $('#order'), form = $('#orderForm'), body = $('.order__body', el);
    const steps = $$('.ostep', form), prog = $$('.order__prog span', el), done = $('#orderDone');
    const KEY = 'wajha-order-draft';
    let cur = 0, lastFocus = null;

    const check = (name, val) => { if (!val) return; const r = $$(`input[name="${name}"]`, form).find(i => i.value === val); if (r) r.checked = true; };
    const go = i => {
      cur = i;
      steps.forEach((s, k) => s.classList.toggle('is-on', k === i));
      prog.forEach((p, k) => { p.classList.toggle('is-on', k === i); p.classList.toggle('is-done', k < i); });
      body.scrollTop = 0;
      if (i === 2) summary();
    };
    const touch = matchMedia('(hover: none)').matches;
    let savedY = 0;
    const freeze = on => {
      if (!touch) return;
      const b = document.body;
      if (on) { savedY = scrollY; b.style.position = 'fixed'; b.style.top = -savedY + 'px'; b.style.left = '0'; b.style.right = '0'; b.style.width = '100%'; }
      else { b.style.position = ''; b.style.top = ''; b.style.left = ''; b.style.right = ''; b.style.width = ''; window.scrollTo(0, savedY); if (lenis) lenis.scrollTo(savedY, { immediate: true, force: true }); }
    };
    const open = (pre = {}) => {
      lastFocus = document.activeElement;
      restore(); check('world', pre.world); check('pack', pre.pack);
      form.style.display = ''; done.classList.remove('is-on'); syncCv();
      el.classList.add('is-open'); el.setAttribute('aria-hidden', 'false'); document.body.classList.add('order-open'); lockScroll(true); freeze(true);
      go(0);
      if (!touch) setTimeout(() => { const f = $('input', steps[0]); f && f.focus({ preventScroll: true }); }, 650);
    };
    const close = () => {
      el.classList.remove('is-open'); el.setAttribute('aria-hidden', 'true'); document.body.classList.remove('order-open');
      lockScroll(false); freeze(false);
      lastFocus && lastFocus.focus && lastFocus.focus({ preventScroll: true });
    };

    const normalizePhone = p => { let d = (p || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('0')) d = '966' + d.slice(1); if (d.startsWith('5') && d.length === 9) d = '966' + d; return d; };

    /* ---- السيرة الذاتية: رفع الملف إلى Supabase Storage (bucket cvs) أو طلب إنشاء وحدة برسوم ---- */
    const CV_UPLOAD = 'أرفعها الآن', CV_LATER = 'أرسلها لاحقًا', CV_MAKE = 'ما عندي، سوّوا لي وحدة';
    const CV_PRICE = (C.addons && C.addons.cv && C.addons.cv.price) || 49;
    const MIME = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
    const cvFile = $('#f-cvfile'), cvUpl = $('#cvUpl'), cvStatus = $('#cvStatus'), cvNote = $('#cvNote');
    let cv = null;   /* { name, path, done, promise } */
    const cvMode = () => { const r = $('input[name="cv"]:checked', form); return r ? r.value : CV_LATER; };
    const syncCv = () => { const m = cvMode(); cvUpl.hidden = m !== CV_UPLOAD; cvNote.hidden = m !== CV_MAKE; };
    const setCvStatus = (txt, state) => { cvStatus.textContent = txt || ''; ['is-done', 'is-err', 'is-busy'].forEach(c => cvUpl.classList.toggle(c, state === c.slice(3))); };
    const resetCv = () => { cv = null; cvFile.value = ''; setCvStatus(''); };
    cvFile.addEventListener('change', () => {
      const f = cvFile.files && cvFile.files[0]; if (!f) return;
      const m = f.name.match(/\.(pdf|docx?)$/i);
      if (!m) { cv = null; setCvStatus('PDF أو Word فقط', 'err'); cvFile.value = ''; return; }
      if (f.size > 10 * 1024 * 1024) { cv = null; setCvStatus('الملف أكبر من 10 ميجا', 'err'); cvFile.value = ''; return; }
      const ext = m[1].toLowerCase();
      const base = f.name.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'cv';
      const path = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}/${base}.${ext}`;
      const me = cv = { name: f.name, path, done: false };
      if (!DBH || !DBH.ready()) { setCvStatus('أرسله واتساب بعد الطلب', 'err'); return; }
      setCvStatus('جاري الرفع…', 'busy');
      me.promise = DBH.load().then(db => db.storage.from('cvs').upload(path, f, { contentType: f.type || MIME[ext], upsert: false }))
        .then(r => { if (r.error) throw r.error; if (cv === me) { me.done = true; setCvStatus(f.name, 'done'); if (cur === 2) summary(); } })
        .catch(e => { console.warn('[wajha] cv upload failed:', e && e.message || e); me.failed = true; if (cv === me) { setCvStatus('ما انرفع، أرسله واتساب بعد الطلب', 'err'); if (cur === 2) summary(); } });
    });
    const cvLabel = d => d.cv === CV_MAKE ? `إنشاء سيرة ذاتية (+${fmt(CV_PRICE)} ${C.currency})`
      : d.cv === CV_UPLOAD ? (cv && cv.done ? `مرفوعة: ${cv.name}` : cv && cv.failed ? `${cv.name} (ما انرفع، يرسلها واتساب)` : cv && cv.promise ? `${cv.name} (جاري الرفع)` : 'ما رفع ملف، يرسلها لاحقًا')
      : 'يرسلها لاحقًا على واتساب';
    const total = d => { const p = C.packages.find(p => p.name === d.pack); return (p ? p.price : 0) + (d.cv === CV_MAKE ? CV_PRICE : 0); };
    const validate = i => {
      let ok = true;
      $$('[data-req]', steps[i]).forEach(f => {
        const inp = $('input,select,textarea', f); const v = inp.value.trim(); let good = !!v;
        if (inp.type === 'checkbox') good = inp.checked;
        if (good && inp.type === 'tel') good = /^(?:\+?966|0)?5\d{8}$/.test(v.replace(/[\s-]/g, ''));
        if (good && inp.type === 'email') good = /^\S+@\S+\.\S+$/.test(v);
        f.classList.toggle('is-err', !good); if (!good) ok = false;
      });
      if (!ok) { const bad = $('.is-err input,.is-err select,.is-err textarea', steps[i]); bad && bad.focus({ preventScroll: true }); }
      return ok;
    };
    const data = () => { const o = {}; new FormData(form).forEach((v, k) => o[k] = String(v).trim()); o.phoneIntl = normalizePhone(o.phone); return o; };
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data())); } catch (e) {} };
    const restore = () => {
      try {
        const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!d) return;
        Object.entries(d).forEach(([k, v]) => {
          const inputs = $$(`[name="${k}"]`, form); if (!inputs.length) return;
          if (inputs[0].type === 'radio') check(k, v); else if (inputs[0].type === 'checkbox') inputs[0].checked = !!v; else inputs[0].value = v;
        });
      } catch (e) {}
    };
    const rows = d => [['الاسم', d.name], ['الجوال', d.phone], ['البريد', d.email || '—'], ['المجال', d.field], ['التصميم', d.world], ['الباقة', d.pack], ['السيرة الذاتية', cvLabel(d)], ['اللغة', d.lang], ['الدومين', d.domain], ['التسليم', d.timing], ['روابط', d.links || '—'], ['ملاحظات', d.notes || '—'], ['الإجمالي', `${fmt(total(d))} ${C.currency}`]];
    const summary = () => { $('#orderSum').innerHTML = rows(data()).map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join(''); };
    const message = (d, ref) => [`طلب جديد — ${C.brand.ar}`, `رقم الطلب: ${ref}`, ''].concat(rows(d).filter(r => r[1] !== '—').map(([k, v]) => `${k}: ${v}`)).concat(['', `تابع طلبك: ${location.origin}/account/`]).join('\n');
    const makeRef = () => (DBH && DBH.makeRef) ? DBH.makeRef() : 'WJ-' + Math.random().toString(36).slice(2, 7).toUpperCase().replace(/[01OI]/g, 'X');
    /* حفظ الطلب في القاعدة (Supabase) في الخلفية: ما يوقف واتساب ولا الإيميل لو فشل */
    const persist = (d, ref) => {
      if (!DBH || !DBH.ready()) return;
      const pack = C.packages.find(p => p.name === d.pack), snap = cv;
      /* لو الملف لسا يترفع ننتظره (في الخلفية) عشان يدخل مساره مع الطلب */
      Promise.resolve(snap && snap.promise).catch(() => {}).then(() => DBH.load()).then(db => db.rpc('create_order', {
        p_ref: ref, p_name: d.name, p_phone: d.phoneIntl, p_email: d.email || null,
        p_package: pack ? pack.id : d.pack, p_world: d.world,
        p_cv_service: d.cv === CV_MAKE, p_cv_path: (snap && snap.done) ? snap.path : null,
        p_details: { field: d.field, lang: d.lang, domain: d.domain, timing: d.timing, links: d.links, notes: d.notes, cv: d.cv, cv_name: snap ? snap.name : null }
      })).then(r => { if (r.error) throw r.error; }).catch(e => console.warn('[wajha] order not saved:', e && e.message || e));
    };

    const submit = () => {
      if (!validate(2)) return;
      const d = data(), ref = makeRef(), msg = message(d, ref);
      const wa = `https://wa.me/${C.contact.whatsapp}?text=${encodeURIComponent(msg)}`;
      const payNow = !!(DBH && DBH.payEnabled && DBH.payEnabled());
      $('#doneWa').href = wa; $('#doneRef').textContent = ref;
      /* لو الدفع الإلكتروني مفعّل: الزر الأساسي «ادفع الآن» وما نفتح واتساب تلقائيًا؛ وإلا نفس السلوك القديم */
      const payBtn = $('#donePay'); payBtn.hidden = !payNow; payBtn.href = `pay/?ref=${ref}`;
      $('#doneWa').classList.toggle('btn--ghost', payNow); $('#doneWa').classList.toggle('btn--accent', !payNow);
      $('#doneWa span').textContent = payNow ? 'أرسل التفاصيل واتساب' : 'افتح واتساب';
      $('#doneTxt').textContent = payNow ? 'ادفع الآن وتبدأ مدة التنفيذ من اليوم. ولو تفضّل تكلّمنا أول، أرسل التفاصيل واتساب ونرد عليك خلال 24 ساعة.' : 'إذا ما فتح واتساب تلقائيًا، اضغط الزر تحت وأرسل الرسالة الجاهزة. أرد عليك خلال 24 ساعة بعرض واضح وخطوة البداية.';
      persist(d, ref); resetCv();
      /* success screen first, so nothing ever looks stuck */
      form.style.display = 'none'; done.classList.add('is-on'); body.scrollTop = 0;
      try { localStorage.removeItem(KEY); } catch (e) {}
      /* WhatsApp through a real link click (more reliable than window.open on phones) */
      if (!payNow) try {
        const a = document.createElement('a'); a.href = wa; a.target = '_blank'; a.rel = 'noopener';
        document.body.appendChild(a); a.click(); a.remove();
      } catch (e) {}
      /* email copy in the background, never blocks the UI */
      try {
        const ctrl = new AbortController(); setTimeout(() => ctrl.abort(), 8000);
        fetch(`https://formsubmit.co/ajax/${C.contact.email}`, {
          method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ _subject: `طلب ${ref} — ${d.name} — ${d.pack}`, _template: 'table', _captcha: 'false', 'رقم الطلب': ref, ...Object.fromEntries(rows(d).map(([k, v]) => [k, v])), 'واتساب': `https://wa.me/${d.phoneIntl}` })
        }).catch(() => {});
      } catch (e) {}
    };

    document.addEventListener('click', e => {
      const b = e.target.closest('[data-order]'); if (b) { e.preventDefault(); open({ world: b.dataset.world, pack: b.dataset.pack }); }
    });
    $('#orderClose').addEventListener('click', close);
    $('.order__bg', el).addEventListener('click', close);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && el.classList.contains('is-open')) close(); });
    $$('[data-next]', form).forEach(b => b.addEventListener('click', () => { if (validate(cur)) go(cur + 1); }));
    $$('[data-back]', form).forEach(b => b.addEventListener('click', () => go(cur - 1)));
    form.addEventListener('submit', e => { e.preventDefault(); submit(); });
    form.addEventListener('input', e => { const f = e.target.closest('.field'); f && f.classList.remove('is-err'); save(); });
    form.addEventListener('change', e => { save(); if (e.target.name === 'cv') { syncCv(); if (cur === 2) summary(); } });
    return { open, close };
  })();

  /* ======================= INIT ======================= */
  render();
  cursor(); magnetic(); nav(); hud();
  document.fonts.ready.then(() => {
    buildWorlds();
    sections();
    splash(heroIntro);
  });
  addEventListener('load', () => ScrollTrigger.refresh());
  window.__store = { lenis, scrollTo, Order, setWorld };
})();
