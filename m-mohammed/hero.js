/* الواجهة السينمائية: صور المشاريع بملء الشاشة، كل نزلة تفتح مشروع */
(() => {
  const stage = $('#cineStage'), caps = $('#cineCaps');
  const N = WORKS.length;
  WORKS.forEach((w, i) => {
    stage.insertAdjacentHTML('beforeend',
      `<div class="sl sl${i}" style="z-index:${i + 1}"><img src="${IMG(w.imgs[0])}" alt="${w.t}"${i ? ' loading="eager"' : ''}></div>`);
    caps.insertAdjacentHTML('beforeend',
      `<a class="cap" href="project.html?id=${w.id}"><small>${ar(i + 1)} · ${w.k}</small><h2>${w.t}</h2><span class="go">شوف المشروع <b>←</b></span></a>`);
  });
  const sl = [...stage.children], cp = [...caps.children], im = sl.map((s) => s.firstChild);
  $('#cineT').textContent = ar(N);

  if (reduceM) { caps.classList.add('static'); gsap.set(cp[0], { autoAlpha: 1 }); return; }

  gsap.set(sl.slice(1), { clipPath: 'inset(100% 0% 0% 0%)' });
  gsap.set(im, { scale: 1.12 });
  gsap.set(im.slice(1), { scale: 1.45, yPercent: 12 });
  gsap.set(cp, { autoAlpha: 0, y: 50 });

  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: '#hero', start: 'top top', end: '+=' + (N * 110) + '%', pin: true, scrub: .9, refreshPriority: 2,
      onUpdate: (s) => {
        const i = Math.max(0, Math.min(N - 1, Math.floor(s.progress * N - .3)));
        $('#cineN').textContent = ar(i + 1);
        $('#cineBar').style.transform = `scaleX(${s.progress})`;
      },
    },
  });

  /* المشهد الأول: العنوان يطلع ويجي اسم المشروع */
  tl.to('#heroTitle', { autoAlpha: 0, y: -70, duration: .32, ease: 'power2.in' }, .1)
    .to('#hint', { autoAlpha: 0, duration: .15 }, .05)
    .to(im[0], { scale: 1, duration: 1 }, 0)
    .to(cp[0], { autoAlpha: 1, y: 0, duration: .3, ease: 'power2.out' }, .42);

  for (let i = 1; i < N; i++) {
    const t = i;
    tl.to(cp[i - 1], { autoAlpha: 0, y: -40, duration: .22, ease: 'power2.in' }, t - .08)
      .to(sl[i], { clipPath: 'inset(0% 0% 0% 0%)', duration: .62, ease: 'power3.inOut' }, t)
      .to(im[i], { scale: 1.12, yPercent: 0, duration: .62, ease: 'power3.inOut' }, t)
      .to(im[i - 1], { yPercent: -10, scale: 1.08, duration: .62, ease: 'power3.inOut' }, t)
      .to(im[i], { scale: 1, duration: .5 }, t + .5)
      .to(cp[i], { autoAlpha: 1, y: 0, duration: .3, ease: 'power2.out' }, t + .42);
  }
  tl.set({}, {}, N);

  /* حركة خفيفة مع الماوس */
  const m = { x: 0, y: 0, cx: 0, cy: 0 };
  addEventListener('pointermove', (e) => { m.x = e.clientX / innerWidth - .5; m.y = e.clientY / innerHeight - .5; });
  gsap.ticker.add(() => {
    m.cx += (m.x - m.cx) * .05; m.cy += (m.y - m.cy) * .05;
    stage.style.transform = `translate3d(${m.cx * -18}px,${m.cy * -12}px,0)`;
  });
})();
