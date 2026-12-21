gsap.registerPlugin(ScrollTrigger);
const $ = (s, r = document) => r.querySelector(s);
const reduceM = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* صور ثابتة */
document.querySelectorAll('img[data-img]').forEach((i) => { i.referrerPolicy = 'no-referrer'; i.loading = 'lazy'; i.src = IMG(i.dataset.img, i.dataset.size || 'medium'); });

/* smooth scroll */
const lenis = reduceM ? null : new Lenis({ lerp: .09 });
if (lenis) { lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const t = $(a.getAttribute('href')); if (!t) return; e.preventDefault();
  lenis ? lenis.scrollTo(t, { duration: 1.6 }) : t.scrollIntoView();
}));

/* loader */
const ld = { n: 0 };
gsap.to(ld, { n: 100, duration: 1.4, ease: 'power2.inOut', onUpdate: () => ($('#loaderNum').textContent = Math.round(ld.n)), onComplete: () => {
  gsap.to('#loader', { yPercent: -100, duration: .9, ease: 'power4.inOut', onComplete: () => $('#loader').remove() });
  gsap.from('#hero h1 span', { yPercent: 50, opacity: 0, duration: 1.2, stagger: .12, ease: 'power3.out', delay: .25 });
  gsap.from('#heroTitle .eyebrow,#hero .sub', { opacity: 0, duration: 1, delay: .8, stagger: .1 });
  if ($('.sl0')) gsap.fromTo('.sl0 img', { scale: 1.35 }, { scale: 1.12, duration: 2.6, ease: 'power3.out' });
  if ($('.pc')) gsap.from('.pc img', { opacity: 0, duration: 1.4, stagger: .09, delay: .2, ease: 'power2.out' });
} });

/* نص يتلوّن مع السكرول */
function wordScrub(sel, start, end) {
  const el = $(sel); el.innerHTML = el.textContent.trim().split(/\s+/).map((w) => `<span>${w}</span>`).join(' ');
  const w = el.querySelectorAll('span');
  if (reduceM) return gsap.set(w, { opacity: 1 });
  gsap.to(w, { opacity: 1, stagger: .1, ease: 'none', scrollTrigger: { trigger: sel, start, end, scrub: .6 } });
}
wordScrub('#words', 'top 82%', 'bottom 45%');
wordScrub('#qtext', 'top 85%', 'bottom 50%');

/* الأعمال */
const track = $('#track');
WORKS.forEach((w, i) => track.insertAdjacentHTML('beforeend', `<a class="work" href="project.html?id=${w.id}">
  <div class="meta"><b>${ar(i + 1)}</b><h3>${w.t}</h3><span>عرض المشروع ←</span></div>
  <figure><img loading="lazy" referrerpolicy="no-referrer" alt="${w.t}" src="${IMG(w.imgs[0])}"></figure>
  <div class="thumbs">${w.imgs.slice(1, 3).map((id) => `<figure><img loading="lazy" referrerpolicy="no-referrer" alt="" src="${IMG(id, 'medium')}"></figure>`).join('')}</div>
</a>`));
track.insertAdjacentHTML('beforeend', `<div class="work end"><h3>كل مشروع<br><em>بتفاصيله</em></h3><a href="projects.html">صفحة المشاريع ←</a></div>`);
if (!reduceM) {
  const hT = gsap.to(track, { x: () => track.scrollWidth - innerWidth, ease: 'none', scrollTrigger: { trigger: '.works-pin', start: 'top top', end: () => '+=' + (track.scrollWidth - innerWidth), pin: true, scrub: .8, invalidateOnRefresh: true, refreshPriority: 1,
    onUpdate: (s) => ($('#wIdx').textContent = ar(Math.min(WORKS.length, 1 + Math.floor(s.progress * WORKS.length * .999)))) } });
  track.querySelectorAll('.work > figure img').forEach((img) => gsap.fromTo(img, { xPercent: -7 }, { xPercent: 7, ease: 'none', scrollTrigger: { containerAnimation: hT, trigger: img.parentNode, start: 'left right', end: 'right left', scrub: true } }));
  gsap.utils.toArray('.srv').forEach((el) => {
    gsap.from(el.querySelector('h3'), { yPercent: 60, opacity: 0, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 86%' } });
    gsap.from(el.querySelector('figure'), { clipPath: 'inset(100% 0 0 0)', duration: 1.3, ease: 'power3.inOut', scrollTrigger: { trigger: el, start: 'top 86%' } });
    gsap.from(el.querySelector('p'), { opacity: 0, y: 24, duration: 1, delay: .15, scrollTrigger: { trigger: el, start: 'top 86%' } });
  });
  gsap.from('.studio-img img', { scale: 1.25, ease: 'none', scrollTrigger: { trigger: '.studio', start: 'top bottom', end: 'bottom top', scrub: true } });
  gsap.from('.process li', { y: 50, opacity: 0, duration: 1, stagger: .12, ease: 'power3.out', scrollTrigger: { trigger: '.process ol', start: 'top 82%' } });
  gsap.from('.contact h2 span', { yPercent: 70, opacity: 0, duration: 1.2, stagger: .14, ease: 'power3.out', scrollTrigger: { trigger: '.contact h2', start: 'top 84%' } });
} else { $('.works-pin').style.cssText = 'height:auto;overflow-x:auto'; track.style.height = '80vh'; }

/* cursor */
const cur = $('#cursor');
if (matchMedia('(pointer:fine)').matches) {
  gsap.set(cur, { xPercent: -50, yPercent: -50 });
  const qx = gsap.quickTo(cur, 'x', { duration: .25, ease: 'power3' }), qy = gsap.quickTo(cur, 'y', { duration: .25, ease: 'power3' });
  addEventListener('pointermove', (e) => { cur.classList.add('on'); qx(e.clientX); qy(e.clientY); });
  document.addEventListener('pointerover', (e) => cur.classList.toggle('big', !!e.target.closest('a,button,figure,.srv')));
}
addEventListener('load', () => ScrollTrigger.refresh());
