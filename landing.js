/* 모스 랜딩 — the app's own scenes played in a phone, the live moss mark, and small motions in the designbookmark manner. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const sleep = ms => new Promise(r => setTimeout(r, reduced ? 0 : ms));

  /* ── dates, said the app's way ───────────────────────────────────────── */
  const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  const after = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
  const say = d => `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})`;
  const dow = new Date().getDay();
  const saturday = after(((6 - dow) + 7) % 7 || 7);
  const monday = after(((8 - dow) % 7) || 7);
  const tuesday = after((((8 - dow) % 7) || 7) + 1);
  const leave = dow === 5 ? after(3) : dow === 6 ? after(2) : after(1);

  /* ── reveal on scroll ───────────────────────────────────────────────── */
  const seen = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in', 'play');
    seen.unobserve(e.target);
  }), { threshold: .18 });
  $$('.reveal').forEach(el => seen.observe(el));

  /* ── word roll in the lead ──────────────────────────────────────────── */
  const roll = $('.roll-in');
  if (roll && !reduced) {
    const n = roll.children.length; let i = 0;
    setInterval(() => { i = (i + 1) % n; roll.style.transform = `translateY(${-i * 1.6}em)`; }, 2600);
  }

  /* ── magnetic buttons ───────────────────────────────────────────────── */
  if (!reduced && matchMedia('(pointer: fine)').matches) {
    $$('.magnetic').forEach(b => {
      b.addEventListener('pointermove', e => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .18}px, ${(e.clientY - r.top - r.height / 2) * .28}px)`;
      });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
    /* the hero phone leans toward the pointer, like it's in a hand */
    const hero = $('.hero'), ph = $('.hero .phone');
    hero?.addEventListener('pointermove', e => {
      const r = hero.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      ph.style.transform = `rotateY(${x * 16}deg) rotateX(${-y * 12}deg)`;
    });
    hero?.addEventListener('pointerleave', () => { ph.style.transform = ''; });
  }

  /* ── the live moss mark (the app's MossMark shader) ─────────────────── */
  (function mark() {
    const wrap = $('.mark-wrap'), cv = $('#mark');
    if (!cv || reduced) return;
    const gl = cv.getContext('webgl', { premultipliedAlpha: true, antialias: true, alpha: true });
    if (!gl) return;
    const VS = 'attribute vec2 p;varying vec2 vUv;void main(){vUv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
    const FS = `precision highp float;varying vec2 vUv;uniform sampler2D uTex;uniform float uT;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 c=vUv-.5;float t=uT,br=.5+.5*sin(t*1.14),r=length(c);
float body=smoothstep(.50,.30,r);float whole=smoothstep(.64,.54,r);float a=(t*.84+.17*sin(t*.37))*whole;
mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a));
vec2 q=vec2(noise(c*2.3+vec2(t*.32,0.)),noise(c*2.3+vec2(5.2,-t*.28)));
vec2 w=vec2(noise(c*3.4+q*1.8+vec2(0.,t*.21)),noise(c*3.4+q*1.8+vec2(8.3,t*.25)))-.5;
vec2 pp=R*(c*(1.-.035*br*body))+w*.08*body;vec4 tex=texture2D(uTex,clamp(pp+.5,0.,1.));vec3 col=tex.rgb;
float ang=atan(c.y,c.x);float rim=smoothstep(.23,.35,r)*smoothstep(.48,.37,r);
col+=rim*.12*pow(.5+.5*sin(ang*2.-t*1.6),3.)*vec3(.7,1.,1.)*tex.a;gl_FragColor=vec4(col,tex.a);}`;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uT = gl.getUniformLocation(pr, 'uT');
    const img = new Image();
    img.onload = () => {
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const dpr = Math.min(2, devicePixelRatio || 1); let t = 0, last = performance.now(), shown = false;
      const frame = ms => {
        requestAnimationFrame(frame);
        const W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
        if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
        t += Math.min(.08, (ms - last) / 1000) * .62; last = ms;
        gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(uT, t); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (!shown) { shown = true; wrap.classList.add('live'); }
      };
      requestAnimationFrame(frame);
    };
    img.src = 'blob.png';
  })();

  /* ── the in-phone scenes ────────────────────────────────────────────── */
  const ICONS = '<span class="st-icons"></span>';
  function field(placeholder, lead = '') {
    const el = h('div', 'field', `${lead}<div class="txt"><span class="ph">${placeholder}</span></div><div class="send">↑</div>`);
    const txt = $('.txt', el), send = $('.send', el);
    let caret = null;
    return {
      el,
      clear() { txt.innerHTML = `<span class="ph">${placeholder}</span>`; send.classList.remove('on'); },
      start(prefix = '') { txt.innerHTML = prefix; caret = h('i', 'caret'); txt.append(caret); },
      async type(text, every, dead) {
        const span = h('span'); txt.insertBefore(span, caret);
        for (const ch of [...text]) { if (dead()) return; span.textContent += ch; send.classList.add('on'); await sleep(every); }
      },
      prefixTag(html) { txt.insertBefore(h('span', 'tag', html), txt.firstChild); },
      plain() { return txt.textContent; },
    };
  }
  const dots = () => '<span class="dots"><i></i><i></i><i></i></span>';
  const card = (bar, title, meta, hold, top = '') => {
    const c = h('div', 's-card', `${top}<div class="hd"><i class="bar" style="background:${bar}"></i><div><b>${title}</b><small>${meta}</small></div></div><div class="s-hold"><i></i><span>${hold}</span></div>`);
    return c;
  };
  async function doHold(c, done, dead) {
    const hold = $('.s-hold', c); await sleep(900); if (dead()) return;
    hold.classList.add('go'); await sleep(1050); if (dead()) return;
    hold.className = 's-hold ok'; hold.innerHTML = `<span>✓ ${done}</span>`;
  }
  const head = (title, small) => h('div', 's-head', `${title}<small>${small}</small>`);
  const tabs = (words, on) => h('div', 's-tabs', words.map(w => `<i class="${w === on ? 'on' : ''}">${w}</i>`).join(''));

  const SCENES = {
    async chat(stage, dead) {
      stage.append(head('민지', '대화'));
      const talk = h('div', 's-talk'); stage.append(talk);
      const f = field('메시지 입력'); stage.append(f.el);
      await sleep(400); if (dead()) return;
      const row = h('div', 'row', `<div class="face">민</div><div class="bub">${dots()}</div>`); talk.append(row);
      await sleep(1200); if (dead()) return;
      $('.bub', row).innerHTML = '<mark>토요일 2시</mark>에 성수에서 볼까?';
      await sleep(450); $('mark', row)?.classList.add('lit');
      await sleep(500); if (dead()) return;
      const chip = h('div', 'chip', '📅 일정 확인'); talk.append(chip);
      await sleep(600); f.start(); await f.type('좋아! 가자', 95, dead); if (dead()) return;
      await sleep(300); f.clear(); talk.append(h('div', 'bub me', '좋아! 가자'));
      await sleep(600); if (dead()) return;
      chip.remove();
      const c = card('#4F7CF0', '민지님과 <span style="color:#4F7CF0">성수</span> 일정', `${say(saturday)} 오후 2:00`, '꾹 눌러 캘린더에 담기'); talk.append(c);
      await doHold(c, '캘린더에 담았어요', dead);
    },
    async calendar(stage, dead) {
      stage.append(head('캘린더', `${monday.getMonth() + 1}월`));
      const orb = h('i', 'orb siri');
      const f = field('일정을 적어 보세요'); f.el.prepend(orb); $('.send', f.el).remove(); stage.append(f.el);
      const talk = h('div', 's-talk'); stage.append(talk);
      const week = h('div', 'week', Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); return `<span>${DAYS[d.getDay()]}<b>${d.getDate()}</b></span>`; }).join(''));
      stage.append(week);
      await sleep(400); f.start(); orb.classList.add('think');
      await f.type('다음 주 화요일 3시 치과', 85, dead); if (dead()) return;
      orb.classList.remove('think'); await sleep(300);
      const bub = h('div', 'bub', dots()); talk.append(bub);
      await sleep(900); if (dead()) return;
      const words = `${say(tuesday)} 오후 3시, '치과'로 적어 둘게요.`.split(' ');
      bub.textContent = '';
      for (const w of words) { if (dead()) return; bub.textContent += (bub.textContent ? ' ' : '') + w; await sleep(110); }
      await sleep(300); if (dead()) return;
      const c = card('#F0A24F', '치과', `${say(tuesday)} 오후 3:00`, '꾹 눌러 저장'); talk.append(c);
      await doHold(c, '저장했어요', dead); if (dead()) return;
      $$('b', week)[1].classList.add('hit');
    },
    async space(stage, dead) {
      stage.append(head('2학년 3반', '스페이스'));
      stage.append(tabs(['알림장', '과제', '할 일', '시간표'], '할 일'));
      const talk = h('div', 's-talk'); stage.append(talk);
      const orb = h('i', 'orb'); const f = field('모스AI에게 말하기'); f.el.prepend(orb); stage.append(f.el);
      await sleep(400); f.start(); await f.type('@박', 120, dead); if (dead()) return;
      const menu = h('div', 'menu', '<div><span class="face">도</span>박도윤</div><div><span class="face">서</span>박서연</div>'); stage.append(menu);
      await sleep(700); menu.firstChild.classList.add('hi'); await sleep(500); if (dead()) return;
      menu.remove(); f.start(); f.prefixTag('박도윤님');
      await f.type('월요일까지 발표 자료 부탁해', 75, dead); if (dead()) return;
      await sleep(300); f.clear(); talk.append(h('div', 'bub me', '박도윤님 월요일까지 발표 자료 부탁해'));
      orb.classList.add('think'); const think = h('div', 'bub', dots()); talk.append(think);
      await sleep(1000); if (dead()) return;
      think.remove(); orb.classList.remove('think');
      const c = card('#69DB9A', '발표 자료 준비', `박도윤 · ${say(monday)}까지`, '꾹 눌러 요청하기', '<small style="font-size:11px;font-weight:700;opacity:.6">모스AI가 만든 할 일</small>');
      talk.append(c); await doHold(c, '박도윤님에게 요청했어요', dead);
    },
    async approval(stage, dead) {
      stage.append(head('디자인팀', '스페이스'));
      stage.append(tabs(['공지', '결재', '할 일', '일정'], '결재'));
      const talk = h('div', 's-talk'); stage.append(talk);
      const orb = h('i', 'orb'); const f = field('모스AI에게 말하기'); f.el.prepend(orb); stage.append(f.el);
      const first = [5, 6].includes(dow) ? '월요일 연차 쓸게요' : '내일 연차 쓸게요';
      await sleep(400); f.start(); await f.type(first, 85, dead); if (dead()) return;
      await sleep(250); f.clear(); talk.append(h('div', 'bub me', first));
      orb.classList.add('think'); const t1 = h('div', 'bub', dots()); talk.append(t1);
      await sleep(900); if (dead()) return; orb.classList.remove('think'); t1.textContent = '사유가 뭐예요?';
      await sleep(700); f.start(); await f.type('가족 여행이요', 85, dead); if (dead()) return;
      await sleep(250); f.clear(); talk.append(h('div', 'bub me', '가족 여행이요'));
      orb.classList.add('think'); const t2 = h('div', 'bub', dots()); talk.append(t2);
      await sleep(1000); if (dead()) return; orb.classList.remove('think'); t2.remove();
      const c = card('#B58CFF', '연차 신청', `${say(leave)} 하루 · 사유 가족 여행 · 결재 김민준 팀장`, '꾹 눌러 결재 올리기'); talk.append(c);
      await doHold(c, '결재를 올렸어요', dead);
    },
    async ai(stage, dead) {
      stage.append(head('모스AI', '✈︎ 비행기 모드'));
      const talk = h('div', 's-talk'); stage.append(talk);
      const orb = h('i', 'orb'); const f = field('모스AI에게 말하기'); f.el.prepend(orb); stage.append(f.el);
      await sleep(400); f.start(); await f.type('이번 주 할 일 정리해 줘', 85, dead); if (dead()) return;
      await sleep(250); f.clear(); talk.append(h('div', 'bub me', '이번 주 할 일 정리해 줘'));
      orb.classList.add('think'); const t = h('div', 'bub', dots()); talk.append(t);
      await sleep(1100); if (dead()) return; orb.classList.remove('think');
      t.textContent = '이번 주에 세 가지가 있어요.';
      const list = h('div', 'list'); talk.append(list);
      for (const [x, d] of [['발표 자료 준비', `${say(monday)}까지`], ['치과', `${say(tuesday)} 오후 3:00`], ['성수에서 민지 만나기', `${say(saturday)} 오후 2:00`]]) {
        await sleep(380); if (dead()) return;
        list.append(h('div', '', `<i></i><span><b style="display:block;font-size:12.5px">${x}</b><small style="font-size:10.5px;opacity:.6">${d}</small></span>`));
      }
      await sleep(600); if (dead()) return;
      talk.append(h('div', 'bub', '✓ 인터넷 없이, 폰 안에서 정리했어요'));
    },
  };

  function player(phone) {
    const stage = $('.stage', phone), status = $('.status', phone);
    let token = 0;
    return async function play(name) {
      const my = ++token, dead = () => my !== token;
      stage.innerHTML = '';
      status.innerHTML = `<b>9:41</b>${name === 'ai' ? '<span><span class="plane">✈︎</span>' + ICONS + '</span>' : ICONS}`;
      stage.animate?.([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: reduced ? 1 : 380, easing: 'cubic-bezier(.22,1,.36,1)' });
      await SCENES[name](stage, dead);
      return !dead();
    };
  }

  /* hero phone: every scene, one after another */
  const heroPhone = $('.hero .phone');
  if (heroPhone) {
    const play = player(heroPhone), list = heroPhone.dataset.sceneLoop.split(',');
    let i = 0;
    (async function loop() { for (;;) { await play(list[i]); await sleep(reduced ? 5000 : 2200); i = (i + 1) % list.length; } })();
  }

  /* story phone: the scene of the step in the middle of the screen */
  const storyPhone = $('#storyPhone');
  if (storyPhone) {
    const play = player(storyPhone), steps = $$('.step'), bars = $$('.bars i');
    let current = -1;
    const show = async idx => {
      if (idx === current) return; current = idx;
      steps.forEach((s, i) => s.classList.toggle('on', i === idx));
      bars.forEach((b, i) => b.style.setProperty('--p', i < idx ? '100%' : i === idx ? '55%' : '0%'));
      for (;;) {
        const finished = await play(steps[idx].dataset.scene);
        if (!finished || current !== idx) return;
        bars[idx].style.setProperty('--p', '100%');
        await sleep(2600); if (current !== idx) return;
        bars[idx].style.setProperty('--p', '55%');
      }
    };
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) show(steps.indexOf(e.target)); }), { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach(s => io.observe(s));
    show(0);
  }

  /* ── bento motions ──────────────────────────────────────────────────── */
  const seats = $('.seats');
  if (seats) {
    seats.innerHTML = '<i></i>'.repeat(24);
    const all = $$('i', seats); let n = 0;
    setInterval(() => { if (!$('.c-period.play')) return; n = n >= 24 ? 0 : n + 3; all.forEach((s, i) => s.classList.toggle('here', i < n)); }, 700);
  }
  const qr = $('.qr-code');
  if (qr) {
    const N = 15, cells = [];
    const finder = (x, y) => [[0, 0], [N - 5, 0], [0, N - 5]].some(([fx, fy]) => { const dx = x - fx, dy = y - fy; if (dx < 0 || dy < 0 || dx > 4 || dy > 4) return false; return dx === 0 || dy === 0 || dx === 4 || dy === 4 || (dx === 2 && dy === 2); });
    const near = (x, y) => [[0, 0], [N - 5, 0], [0, N - 5]].some(([fx, fy]) => x >= fx - 1 && y >= fy - 1 && x <= fx + 5 && y <= fy + 5);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) cells.push(`<i class="${finder(x, y) || (!near(x, y) && (x * 7 + y * 13 + x * y * 3) % 5 < 2) ? '' : 'o'}"></i>`);
    qr.innerHTML = cells.join('');
    const c = $('.c-qr');
    setInterval(() => { if (!c.classList.contains('play')) return; c.classList.add('done'); setTimeout(() => c.classList.remove('done'), 1800); }, 4200);
  }
  $$('.count').forEach((el, k) => {
    const seq = el.dataset.seq.split('|'); let i = 0;
    setInterval(() => {
      i = (i + 1) % seq.length; el.textContent = seq[i];
      el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick');
      el.classList.toggle('now', seq[i] === '곧 도착');
    }, 2400 + k * 300);
  });

  /* the hold button — press and hold for a second */
  $$('.hold').forEach(btn => {
    const fill = $('.fill', btn); let raf = 0, t0 = 0, done = false;
    const stop = ok => {
      cancelAnimationFrame(raf); btn.classList.remove('pressing');
      if (ok) {
        done = true; btn.classList.add('ok');
        const r = btn.getBoundingClientRect();
        for (let i = 0; i < 14; i++) {
          const s = h('i', 'burst'); const a = Math.PI * 2 * i / 14, d = 50 + Math.random() * 40;
          s.style.left = r.width / 2 + 'px'; s.style.top = r.height / 2 + 'px';
          s.style.background = ['#4FF0A0', '#38D6DC', '#466EF5', '#9664FA'][i % 4];
          s.style.setProperty('--x', Math.cos(a) * d + 'px'); s.style.setProperty('--y', Math.sin(a) * d * .6 + 'px');
          btn.append(s); setTimeout(() => s.remove(), 800);
        }
        setTimeout(() => { btn.classList.remove('ok'); fill.style.transition = 'none'; fill.style.width = '0'; done = false; }, 2400);
      } else {
        fill.style.transition = 'width .35s cubic-bezier(.34,1.56,.64,1)'; fill.style.width = '0';
        btn.classList.add('no'); setTimeout(() => btn.classList.remove('no'), 450);
      }
    };
    btn.addEventListener('pointerdown', e => {
      if (done) return; e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch { /* keyboard */ }
      btn.classList.add('pressing'); fill.style.transition = 'none'; t0 = performance.now();
      const step = now => { const p = Math.min(1, (now - t0) / 1000); fill.style.width = p * 100 + '%'; if (p >= 1) stop(true); else raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    });
    const up = () => { if (!done && btn.classList.contains('pressing')) stop(false); };
    btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('pointerleave', up);
    btn.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !done && !btn.classList.contains('pressing')) { e.preventDefault(); btn.dispatchEvent(new PointerEvent('pointerdown')); setTimeout(() => stop(true), 1000); } });
  });
  $$('.c-more .chips span').forEach((s, i) => { s.style.animationDelay = i * 60 + 'ms'; });

  /* ── devices: phone → fold → duo → tablet ───────────────────────────── */
  const stageEl = $('#deviceStage');
  if (stageEl) {
    const modes = ['phone', 'fold', 'duo', 'tablet']; let i = 0, auto = true;
    const set = m => { stageEl.dataset.mode = m; $$('.dev-tabs button', stageEl).forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === m))); };
    $$('.dev-tabs button', stageEl).forEach(b => b.addEventListener('click', () => { auto = false; set(b.dataset.mode); }));
    setInterval(() => { if (!auto || !stageEl.classList.contains('in')) return; i = (i + 1) % modes.length; set(modes[i]); }, 3200);
  }

  /* ── odometers ──────────────────────────────────────────────────────── */
  const odo = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; odo.unobserve(e.target);
    const el = e.target, to = +el.dataset.to, suf = el.dataset.suffix || '', t0 = performance.now();
    const step = now => { const p = Math.min(1, (now - t0) / 1400), v = Math.round(to * (1 - Math.pow(1 - p, 3))); el.textContent = v + suf; if (p < 1) requestAnimationFrame(step); };
    if (reduced) el.textContent = to + suf; else requestAnimationFrame(step);
  }), { threshold: .5 });
  $$('.odo').forEach(el => odo.observe(el));
})();
