/* 모스 — calm motion: lines rise from a mask, a word rolls, the phone shows the real app and swaps as you scroll. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const restart = img => { const src = img.getAttribute('src').split('#')[0]; img.src = src + '#' + Date.now(); };

  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('ready')));

  /* things lift in as they come into view */
  const lift = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); lift.unobserve(e.target); } }), { threshold: .15, rootMargin: '0px 0px -6% 0px' });
  $$('.up').forEach(el => lift.observe(el));

  /* the headline's word rolls: 일정이 → 할 일이 → 기안이 → 알림장이 → (일정이) */
  const track = $('.roll-track'), roll = $('.roll');
  if (track) {
    const n = track.children.length; let i = 0;
    const fit = () => { roll.style.width = track.children[i].offsetWidth + 'px'; };
    document.fonts?.ready.then(fit); fit(); addEventListener('resize', fit);
    if (!reduced) setInterval(() => {
      i += 1; track.style.transition = ''; track.style.transform = `translateY(${-i * 1.04}em)`; fit();
      roll.setAttribute('aria-label', track.children[i].textContent);
      if (i === n - 1) setTimeout(() => { track.style.transition = 'none'; track.style.transform = 'translateY(0)'; i = 0; fit(); }, 800);
    }, 2400);
  }

  /* nav: a line once you scroll, and which part you're in */
  const nav = $('.nav');
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const navLinks = $$('.links a');
  const where = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    navLinks.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
  }), { rootMargin: '-50% 0px -50% 0px' });
  ['chat', 'school', 'devices', 'safe'].forEach(id => { const el = document.getElementById(id); if (el) where.observe(el); });

  /* hero phone: leans a little toward the pointer, drifts with the scroll */
  const heroPhone = $('#heroPhone');
  if (heroPhone && !reduced) {
    let tx = 0, ty = 0, sy = 0;
    const apply = () => { heroPhone.style.transform = `translateY(${sy}px) rotateY(${tx}deg) rotateX(${ty}deg)`; };
    if (matchMedia('(pointer: fine)').matches) {
      $('.hero').addEventListener('pointermove', e => { const r = e.currentTarget.getBoundingClientRect(); tx = ((e.clientX - r.left) / r.width - .5) * 10; ty = -((e.clientY - r.top) / r.height - .5) * 8; apply(); });
      $('.hero').addEventListener('pointerleave', () => { tx = ty = 0; apply(); });
    }
    addEventListener('scroll', () => { if (scrollY < innerHeight * 1.2) { sy = scrollY * -.06; apply(); } }, { passive: true });
    setTimeout(() => { heroPhone.style.transition = 'transform .6s cubic-bezier(.22,1,.36,1)'; }, 1800);
  }

  /* tour: the step in the middle of the screen sets what the phone shows */
  const tourPhone = $('#tourPhone'), tourImg = tourPhone && $('img', tourPhone), dots = $$('.tour-dots i'), steps = $$('.step');
  let current = -1;
  const show = i => {
    if (i === current) return; current = i;
    steps.forEach((s, k) => s.classList.toggle('on', k === i));
    dots.forEach((d, k) => d.classList.toggle('on', k === i));
    if (!tourImg || getComputedStyle($('.tour-device')).display === 'none') return;
    tourImg.classList.add('fade'); tourPhone.classList.add('swap');
    setTimeout(() => {
      tourImg.src = steps[i].dataset.shot + '#' + Date.now();
      tourImg.onload = () => { tourImg.classList.remove('fade'); tourPhone.classList.remove('swap'); };
    }, reduced ? 0 : 260);
  };
  const stepIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) show(steps.indexOf(e.target)); }), { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach(s => stepIO.observe(s));
  steps[0]?.classList.add('on');

  /* on a phone each step has its own phone: start its recording from the top when it comes into view */
  const replay = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) restart(e.target); }), { threshold: .4 });
  $$('.step .phone.inline img').forEach(img => replay.observe(img));
  if (heroPhone) { const hi = $('img', heroPhone); new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) restart(hi); }), { threshold: .3 }).observe(hi); }

  /* devices: a segmented control with a sliding pill; it moves by itself until you pick one */
  const seg = $('.seg'), pill = $('.seg-pill'), slate = $('#slate');
  if (seg && slate) {
    const btns = $$('button', seg); let auto = true, idx = 0;
    const place = b => { pill.style.width = b.offsetWidth + 'px'; pill.style.transform = `translateX(${b.offsetLeft}px)`; };
    const pick = (b, byHand) => {
      if (byHand) auto = false;
      btns.forEach(x => x.setAttribute('aria-selected', String(x === b))); place(b);
      slate.dataset.k = b.dataset.k; $$('img', slate).forEach(img => img.classList.toggle('on', img.dataset.k === b.dataset.k));
      idx = btns.indexOf(b);
    };
    btns.forEach(b => b.addEventListener('click', () => pick(b, true)));
    addEventListener('resize', () => place(btns[idx]));
    requestAnimationFrame(() => place(btns[0]));
    let visible = false;
    new IntersectionObserver(es => es.forEach(e => { visible = e.isIntersecting; }), { threshold: .4 }).observe(slate);
    if (!reduced) setInterval(() => { if (auto && visible) pick(btns[(idx + 1) % btns.length], false); }, 3600);
  }
})();
