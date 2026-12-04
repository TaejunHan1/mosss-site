/* 모스 — mosss.im motion (2026-12-04, third version).
   Nothing here is a recording: the app's flows are drawn as HTML and played on one clock, the 모스AI orb and the moss mark
   are the app's own WebGL shaders, and the device frame springs between phone, fold and tablet. Each part only runs while it
   is on screen. */
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ── one clock for everything ───────────────────────────────────────────────────────────────────────────────── */
  const tickers = new Set();
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    tickers.forEach(f => f(dt, now));
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  /* on-screen flags, so off-screen parts rest */
  const seen = new WeakMap();
  const watch = new IntersectionObserver(es => es.forEach(e => seen.set(e.target, e.isIntersecting)), { rootMargin: '80px 0px' });
  const onScreen = el => !!seen.get(el);
  const track = el => { if (el) { seen.set(el, false); watch.observe(el); } return el; };

  /* simple springs (stiffness, damping), stepped in small pieces */
  const spring = (x, k = 300, c = 30) => ({ x, v: 0, t: x, k, c });
  const stepSpring = (s, dt) => { const h = dt / 4; for (let i = 0; i < 4; i++) { s.v += (-s.k * (s.x - s.t) - s.c * s.v) * h; s.x += s.v * h; } };

  /* ── dates, said the way the app says them ──────────────────────────────────────────────────────────────────── */
  const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  const dayAfter = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
  const say = d => `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})`;
  const dow = () => new Date().getDay();
  const comingSaturday = () => dayAfter(((6 - dow()) + 7) % 7 || 7);
  const comingFriday = () => dayAfter(((5 - dow()) + 7) % 7 || 7);
  const nextMonday = () => dayAfter(((8 - dow()) % 7) || 7);
  const nextTuesday = () => dayAfter((((8 - dow()) % 7) || 7) + 1);
  const leaveDay = () => { const d = dow(); return d === 5 ? dayAfter(3) : d === 6 ? dayAfter(2) : dayAfter(1); };
  const len = s => [...s].length;
  const typeEnd = (text, at, every = 90) => at + len(text) * every;
  const HOLD = 1000, REST = 2300;

  /* ── the 모스AI orb: the app's shader (its free look), one WebGL context drawing every orb on the page ─────────── */
  const Orb = (() => {
    const G = window.MOSS_GL;
    const cv = document.createElement('canvas');
    let gl = null, U = {}, ok = false;
    function init() {
      gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true, preserveDrawingBuffer: true });
      if (!gl || !G) return false;
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, G.ORB_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, G.ORB_FS)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
      gl.useProgram(pr);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ['uRes', 'uT', 'uAmp', 'uMode', 'uGlow', 'uScale', 'uGlowCol', 'uThink', 'uSpeak', 'uSweep', 'uB', 'uBA'].forEach(k => U[k] = gl.getUniformLocation(pr, k));
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      ok = true; return true;
    }
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ok = false; });
    cv.addEventListener('webglcontextrestored', () => init());
    init();
    const SPEED = { idle: .5, listening: .9, thinking: 2.6, speaking: 1.3, done: .8 };
    const GLOW = [.75, .45, 1];
    const targets = new Set();
    function beat(o) {
      const S = o.S; S.peak = .55 + Math.random() * .45;
      if (o.mood === 'speaking') { S.bursts.push({ r: .05, a: .6 + .6 * S.peak }); if (S.bursts.length > 3) S.bursts.shift(); }
    }
    function step(o, dt, ms) {
      const S = o.S, mood = o.mood;
      S.speed += (SPEED[mood] - S.speed) * (1 - Math.exp(-dt * 3)); S.t += dt * S.speed;
      if (o.voice && ms > S.nextPeak) {
        if (mood === 'speaking') { if (S.left <= 0) S.left = 1 + Math.floor(Math.random() * 4); S.left--; beat(o); S.nextPeak = ms + (S.left > 0 ? 130 + Math.random() * 40 : 230 + Math.random() * 160); }
        else S.nextPeak = ms + 200;
      }
      S.amp += (S.peak - S.amp) * (1 - Math.exp(-dt * (S.peak > S.amp ? 28 : 9))); S.peak *= Math.exp(-dt * 7);
      S.bursts.forEach(q => { q.r += dt * 1.5; q.a *= Math.exp(-dt * 2.6); }); S.bursts = S.bursts.filter(q => q.r < 1.1 && q.a > .02);
      S.think += ((mood === 'thinking' ? 1 : 0) - S.think) * (1 - Math.exp(-dt * 5));
      S.speak += ((mood === 'speaking' ? 1 : 0) - S.speak) * (1 - Math.exp(-dt * 6));
      S.sweep += dt * (1.2 + 3 * S.think);
      const br = .5 + .5 * Math.sin(ms / 1000 * (mood === 'thinking' ? 4.8 : 1.15));
      const gTo = mood === 'idle' ? .25 + .15 * br : mood === 'thinking' ? .45 + .35 * br : mood === 'done' ? .95 : mood === 'listening' ? .55 + .3 * S.amp : .55 + .45 * S.amp;
      S.glow += (gTo - S.glow) * (1 - Math.exp(-dt * 8));
      S.scale = (mood === 'idle' ? .96 + .02 * br : mood === 'listening' ? 1 : mood === 'thinking' ? .93 + .03 * br : mood === 'done' ? 1.04 : .99) + (mood === 'speaking' ? .12 : .07) * S.amp;
    }
    function draw(o) {
      const r = o.canvas.getBoundingClientRect();
      const dpr = Math.min(o.dprCap, devicePixelRatio || 1);
      const W = Math.max(2, Math.round(r.width * dpr)), H = Math.max(2, Math.round(r.height * dpr));
      if (o.canvas.width !== W || o.canvas.height !== H) { o.canvas.width = W; o.canvas.height = H; }
      if (cv.width < W || cv.height < H) { cv.width = Math.max(cv.width, W); cv.height = Math.max(cv.height, H); }
      const S = o.S;
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uT, S.t); gl.uniform1f(U.uAmp, S.amp); gl.uniform1f(U.uMode, 0); gl.uniform1f(U.uGlow, S.glow);
      gl.uniform1f(U.uScale, S.scale); gl.uniform3f(U.uGlowCol, GLOW[0], GLOW[1], GLOW[2]);
      gl.uniform1f(U.uThink, S.think); gl.uniform1f(U.uSpeak, S.speak); gl.uniform1f(U.uSweep, S.sweep);
      const B = [0, 1, 2].map(i => S.bursts[i] || { r: 2, a: 0 });
      gl.uniform3f(U.uB, B[0].r, B[1].r, B[2].r); gl.uniform3f(U.uBA, B[0].a, B[1].a, B[2].a);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      o.ctx.clearRect(0, 0, W, H);
      o.ctx.drawImage(cv, 0, cv.height - H, W, H, 0, 0, W, H);
    }
    tickers.add((dt, ms) => {
      if (!ok) return;
      targets.forEach(o => {
        if (!o.canvas.isConnected) { targets.delete(o); return; }
        if (!o.live()) return;
        step(o, dt, ms); draw(o);
        if (reduced) o.still = true;
      });
    });
    return {
      make(canvas, { voice = false, dprCap = 2, live } = {}) {
        const o = { canvas, ctx: canvas.getContext('2d'), mood: 'idle', voice, dprCap,
          S: { t: Math.random() * 9, amp: 0, glow: .3, scale: .97, speed: .5, peak: 0, nextPeak: 0, think: 0, speak: 0, sweep: 0, left: 0, bursts: [] },
          live: live || (() => true) };
        o.beat = () => beat(o);
        if (reduced) { const l = o.live; let drawn = 0; o.live = () => l() && drawn++ < 2; }
        targets.add(o);
        return o;
      },
    };
  })();

  /* ── a scene: pieces that show at their time, words typed, holds filling, the orb's mood — all from one clock ──── */
  class Timeline {
    constructor(root, length, { loop = true, onEnd, orb } = {}) {
      this.root = root; this.length = length; this.loop = loop; this.onEnd = onEnd; this.t = 0;
      this.shows = $$('[data-at]', root).map(el => ({ el, at: +el.dataset.at, until: el.dataset.until ? +el.dataset.until : Infinity }));
      this.classes = $$('[data-cls],[data-uncls]', root).map(el => {
        const ev = [];
        (el.dataset.cls || '').split(' ').filter(Boolean).forEach(x => { const [t, c] = x.split(':'); ev.push({ t: +t, c, add: true }); });
        (el.dataset.uncls || '').split(' ').filter(Boolean).forEach(x => { const [t, c] = x.split(':'); ev.push({ t: +t, c, add: false }); });
        ev.sort((a, b) => a.t - b.t);
        // only the classes this piece's own times name are touched — its 'on' (showing) and a field's 'has' stay as they are
        const names = [...new Set(ev.map(e => e.c))].map(c => ({ c, start: el.classList.contains(c) }));
        return { el, ev, names };
      });
      this.typed = $$('[data-type]', root).map(el => ({ el, chars: [...el.dataset.type], at: +el.dataset.typeAt, every: +el.dataset.every || 90,
        until: el.dataset.untilType ? +el.dataset.untilType : Infinity, n: -1, field: el.closest('.field') }));
      this.streams = $$('[data-stream]', root).map(el => ({ el, words: el.dataset.stream.split(' '), at: +el.dataset.streamAt, every: +el.dataset.every || 110, n: -1 }));
      this.holds = $$('[data-hold]', root).map(el => ({ el, at: +el.dataset.hold, label: $('span', el).textContent, done: el.dataset.done, state: '' }));
      this.orbs = $$('canvas[data-mood]', root).map(c => ({ o: orb && orb.canvas === c ? orb : Orb.make(c, { live: () => this.live() }),
        moods: c.dataset.mood.split(' ').map(x => { const [t, m] = x.split(':'); return [+t, m]; }) }));
      if (orb && !this.orbs.length) this.orbs.push({ o: orb, moods: (root.dataset.mood || '0:idle').split(' ').map(x => { const [t, m] = x.split(':'); return [+t, m]; }) });
      this.onMood = null;
      this.live = () => true;
      this.reset();
    }
    reset() {
      this.t = 0;
      this.shows.forEach(s => s.el.classList.remove('on'));
      this.classes.forEach(c => c.names.forEach(n => c.el.classList.toggle(n.c, n.start)));
      this.typed.forEach(x => { x.n = -1; x.el.textContent = ''; });
      this.streams.forEach(x => { x.n = -1; x.el.textContent = ''; });
      this.holds.forEach(h => { h.state = ''; h.el.classList.remove('going', 'done'); $('span', h.el).textContent = h.label; });
      this.seek(0);
    }
    seek(t) {
      this.t = t;
      for (const s of this.shows) { const on = t >= s.at && t < s.until; if (on !== s.el.classList.contains('on')) s.el.classList.toggle('on', on); }
      for (const c of this.classes) {
        for (const n of c.names) {
          let on = n.start;
          for (const e of c.ev) { if (e.t > t) break; if (e.c === n.c) on = e.add; }
          if (on !== c.el.classList.contains(n.c)) c.el.classList.toggle(n.c, on);
        }
      }
      const fields = new Set();
      for (const x of this.typed) {
        const n = t >= x.until || t < x.at ? 0 : clamp(Math.floor((t - x.at) / x.every), 0, x.chars.length);
        if (n !== x.n) {
          if (n > x.n && x.n >= 0) this.orbs.forEach(q => q.o.beat());
          x.n = n; x.el.textContent = x.chars.slice(0, n).join('');
        }
        if (x.field) fields.add(x.field);
      }
      fields.forEach(f => f.classList.toggle('has', this.typed.some(x => x.field === f && x.n > 0)));
      for (const x of this.streams) {
        const n = t < x.at ? 0 : clamp(1 + Math.floor((t - x.at) / x.every), 0, x.words.length);
        if (n !== x.n) { if (n > x.n && x.n >= 0) this.orbs.forEach(q => q.o.beat()); x.n = n; x.el.textContent = x.words.slice(0, n).join(' '); }
      }
      for (const h of this.holds) {
        const st = t < h.at ? '' : t < h.at + HOLD ? 'going' : 'done';
        if (st !== h.state) {
          h.el.classList.toggle('going', st === 'going'); h.el.classList.toggle('done', st === 'done');
          $('span', h.el).textContent = st === 'done' ? h.done : h.label; h.state = st;
        }
      }
      for (const q of this.orbs) {
        let m = 'idle'; for (const [at, mood] of q.moods) { if (at <= t) m = mood; }
        if (q.o.mood !== m) { q.o.mood = m; if (this.onMood) this.onMood(m); }
      }
    }
    tick(dt) {
      let t = this.t + dt * 1000;
      if (t >= this.length) {
        if (this.onEnd) { this.onEnd(); return; }
        if (this.loop) { this.reset(); return; }
        t = this.length;
      }
      this.seek(t);
    }
  }

  /* ── scene pieces ───────────────────────────────────────────────────────────────────────────────────────────── */
  const dots = '<span class="dots"><i></i><i></i><i></i></span>';
  const SEND = '<span class="send"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg></span>';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const orbCanvas = moods => `<canvas class="orbx" data-mood="${moods}"></canvas>`;
  function field({ ph, typed = [], typing = [], lead = '', send = true, chip = '' }) {
    const cls = typing.length ? ` data-cls="${typing.map(([a]) => `${a}:typing`).join(' ')}" data-uncls="${typing.map(([, b]) => `${b}:typing`).join(' ')}"` : '';
    return `<div class="field"${cls}>${lead}<div class="line">${chip}<span class="ph">${ph}</span>${typed.map(([text, at, every, until]) =>
      `<span data-type="${esc(text)}" data-type-at="${at}" data-every="${every}" data-until-type="${until}"></span>`).join('')}<i class="caret"></i></div>${send ? SEND : ''}</div>`;
  }
  const tabs = (words, on) => `<div class="tabs">${words.map(w => `<span class="${w === on ? 'on' : ''}">${w}</span>`).join('')}</div>`;
  const card = (bar, title, meta, extra = '', at = null) => `<div class="scard"${at != null ? ` data-at="${at}"` : ''}>${extra}
    <div class="chead"><i class="bar" style="background:${bar}"></i><div class="w"><b>${title}</b><span>${meta}</span></div></div>`;
  const hold = (at, label, done) => `<div class="hold" data-hold="${at}" data-done="${esc(done)}"><i></i><span>${label}</span></div>`;

  // 1. 대화
  function chatScene(head = false) {
    const C = { dots: 300, msg: 1500, mark: 1900, chip: 2400, type: 2900 }, R = '좋아! 가자';
    const send = typeEnd(R, C.type) + 350, cardAt = send + 600, holdAt = cardAt + 1100;
    return { length: holdAt + HOLD + REST, html: `<div class="scene">
      ${head ? '<div class="shead"><i class="face mesh m1">민</i><div><b>민지</b><span>대화 중</span></div></div>' : ''}
      <div class="talk">
        <span class="day">어제</span>
        <div class="theirs"><i class="face mesh m1">민</i><div class="col"><span class="name">민지</span><div class="bubble">사진전 예매 열렸대!</div></div></div>
        <div class="bubble mine">오 진짜? 같이 가자 📷</div>
        <span class="day">오늘</span>
        <div class="theirs"><i class="face mesh m1">민</i><div class="col"><span class="name">민지</span><div class="bubble">이번 주말에 시간 돼?</div></div></div>
        <div class="bubble mine">토요일은 괜찮아!</div>
        <div class="theirs"><i class="face mesh m1">민</i><div class="col"><span class="name">민지</span><div class="bubble">성수에 전시 새로 생겼대 🖼️</div></div></div>
        <div class="theirs" data-at="${C.dots}"><i class="face mesh m1">민</i><div class="col"><span class="name">민지</span>
          <div class="bubble pop" data-at="${C.dots}" data-until="${C.msg}">${dots}</div>
          <div class="bubble pop" data-at="${C.msg}"><span class="found" data-cls="${C.mark}:lit">토요일 2시</span>에 성수에서 볼까?</div>
          <div class="schip pop" data-at="${C.chip}" data-until="${cardAt}">📅 일정 확인</div></div></div>
        <div class="bubble mine pop" data-at="${send}">${R}</div>
        ${card('var(--blue)', '민지님과 <span class="slot">성수</span> 일정', `${say(comingSaturday())} 오후 2:00`, '', cardAt)}
          ${hold(holdAt, '꾹 눌러 캘린더에 담기', '✓ 캘린더에 담았어요')}</div>
      </div>
      ${field({ ph: '메시지 입력', typed: [[R, C.type, 90, send]], typing: [[C.type, send]] })}
    </div>` };
  }
  // 2. 캘린더
  function calendarScene() {
    const T = '다음 주 화요일 3시 치과';
    const think = typeEnd(T, 300, 85) + 300, sayAt = think + 900;
    const words = `${say(nextTuesday())} 오후 3시, '치과'로 적어 둘게요.`;
    const cardAt = sayAt + words.split(' ').length * 110 + 300, holdAt = cardAt + 1000, saved = holdAt + HOLD;
    const mon = nextMonday();
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mon); d.setDate(mon.getDate() + i); const hit = i === 1 ? ` data-cls="${saved}:hit"` : '';
      return `<div><small>${DAYS[d.getDay()]}</small><b${hit}>${d.getDate()}</b><i${hit}></i></div>`;
    }).join('');
    const now = new Date();
    return { length: holdAt + HOLD + REST, html: `<div class="scene">
      <div class="shead big"><div><b>${now.getMonth() + 1}월</b><span>캘린더</span></div></div>
      ${field({ ph: '일정을 적어 보세요', typed: [[T, 300, 85, Infinity]], typing: [[300, think]], send: false,
        lead: orbCanvas(`0:idle 300:listening ${think}:thinking ${sayAt}:speaking ${cardAt}:idle ${saved}:done`) })}
      <div class="talk">
        <span class="muted-title">오늘 · ${say(dayAfter(0))}</span>
        <div class="mrow"><span class="t">10:00</span><div class="w"><b>팀 회의</b><span>3층 회의실</span></div></div>
        <div class="mrow"><span class="t">12:30</span><div class="w"><b>점심 약속</b><span>민지 · 성수</span></div></div>
        <div class="bubble bot pop" data-at="${think}" data-until="${sayAt}">${dots}</div>
        <div class="bubble bot pop" data-at="${sayAt}"><span data-stream="${esc(words)}" data-stream-at="${sayAt}" data-every="110"></span></div>
        ${card('var(--orange)', '치과', `${say(nextTuesday())} 오후 3:00`, '', cardAt)}${hold(holdAt, '꾹 눌러 저장', '✓ 저장했어요')}</div>
      </div>
      <div class="week">${week}</div>
    </div>` };
  }
  // 3. 스페이스 — 모스AI에게 말해 할 일
  function spaceScene() {
    const AT = '@박', ASK = '월요일까지 발표 자료 부탁해';
    const menu = typeEnd(AT, 400) + 100, pick = menu + 1100, askAt = pick + 375;
    const sent = typeEnd(ASK, askAt, 75) + 350, cardAt = sent + 1200, holdAt = cardAt + 1100;
    return { length: holdAt + HOLD + REST, html: `<div class="scene">
      <div class="shead"><i class="mesh m2"></i><div><b>2학년 3반</b><span>스페이스 · 24명</span></div></div>
      ${tabs(['알림장', '과제', '할 일', '시간표'], '할 일')}
      <div class="talk">
        <div class="mrow"><i class="face mesh m4">서</i><div class="w"><b>체육대회 반티 주문</b><span>이서윤 · 금요일까지</span></div></div>
        <div class="mrow"><i class="face mesh m3">모</i><div class="w"><b>교실 화분 물 주기</b><span>모두 · 매주 월요일</span></div><span class="ok">끝</span></div>
        <div class="bubble mine pop" data-at="${sent}">박도윤님 ${ASK}</div>
        <div class="bubble bot pop" data-at="${sent}" data-until="${cardAt}">${dots}</div>
        ${card('var(--mint)', '발표 자료 준비', `박도윤 · ${say(nextMonday())}까지`, '<span class="name">모스AI가 만든 할 일</span>', cardAt)}
          ${hold(holdAt, '꾹 눌러 요청하기', '✓ 박도윤님에게 요청했어요')}</div>
      </div>
      <div class="menu" data-at="${menu}" data-until="${pick}">
        <div data-cls="${pick - 450}:hl"><i class="face mesh m10">도</i>박도윤</div><div><i class="face mesh m4">서</i>박서연</div>
      </div>
      ${field({ ph: '모스AI에게 말하기', typed: [[AT, 400, 90, pick], [ASK, askAt, 75, sent]], typing: [[400, sent]],
        chip: `<span class="tag" data-at="${pick}" data-until="${sent}">박도윤님</span>`,
        lead: orbCanvas(`0:idle 400:listening ${sent}:thinking ${cardAt}:speaking ${holdAt + HOLD}:done`) })}
    </div>` };
  }
  // 4. 결재 — 모스AI가 물어보며 기안
  function approvalScene() {
    const A1 = [5, 6].includes(dow()) ? '월요일 연차 쓸게요' : '내일 연차 쓸게요', A2 = '가족 여행이요';
    const s1 = typeEnd(A1, 300, 85) + 300, ask = s1 + 900, t2 = ask + 900, s2 = typeEnd(A2, t2, 85) + 300, cardAt = s2 + 1100, holdAt = cardAt + 1100;
    return { length: holdAt + HOLD + REST, html: `<div class="scene">
      <div class="shead"><i class="mesh m7"></i><div><b>디자인팀</b><span>스페이스 · 8명</span></div></div>
      ${tabs(['공지', '결재', '할 일', '일정'], '결재')}
      <div class="talk">
        <div class="mrow"><i class="face mesh m10">출</i><div class="w"><b>출장 신청 · 부산</b><span>지난주 · 김민준 팀장</span></div><span class="ok">승인</span></div>
        <div class="bubble mine pop" data-at="${s1}">${A1}</div>
        <div class="bubble bot pop" data-at="${s1}" data-until="${ask}">${dots}</div>
        <div class="bubble bot pop" data-at="${ask}">사유가 뭐예요?</div>
        <div class="bubble mine pop" data-at="${s2}">${A2}</div>
        <div class="bubble bot pop" data-at="${s2}" data-until="${cardAt}">${dots}</div>
        ${card('var(--violet)', '연차 신청', `${say(leaveDay())} 하루 · 사유 가족 여행 · 결재 김민준 팀장`, '', cardAt)}
          ${hold(holdAt, '꾹 눌러 결재 올리기', '✓ 결재를 올렸어요')}</div>
      </div>
      ${field({ ph: '모스AI에게 말하기', typed: [[A1, 300, 85, s1], [A2, t2, 85, s2]], typing: [[300, s1], [t2, s2]],
        lead: orbCanvas(`0:idle 300:listening ${s1}:thinking ${ask}:speaking ${t2}:listening ${s2}:thinking ${cardAt}:speaking ${holdAt + HOLD}:done`) })}
    </div>` };
  }
  // 5. 급식
  const DISHES = [['🍚', '잡곡밥'], ['🍲', '된장찌개'], ['🥩', '제육볶음'], ['🥬', '시금치나물'], ['🌶️', '배추김치']];
  const tray = (i, big, at) => `<div class="tray${big ? ' big' : ''}"><div class="pop" data-at="${at}"><em>${DISHES[i][0]}</em><small>${DISHES[i][1]}</small></div></div>`;
  function mealScene() {
    const at = i => 500 + i * 380, all = 500 + 5 * 380 + 300;
    return { length: all + REST + 600, html: `<div class="scene">
      <div class="shead"><i class="mesh m5"></i><div><b>2학년 3반</b><span>한빛중학교</span></div></div>
      ${tabs(['알림장', '급식', '시간표', '출석부'], '급식')}
      ${card('var(--orange)', '오늘 점심', `${say(dayAfter(0))} · 한빛중학교`)}
        <div class="trays">${[2, 3, 4].map(i => tray(i, false, at(i))).join('')}${[0, 1].map(i => tray(i, true, at(i))).join('')}</div>
        <span class="allergy" data-at="${all}">알레르기 · 대두 · 밀 · 돼지고기</span>
      </div>
      <div class="mrow"><span class="t">내일</span><div class="w"><b>카레라이스 · 미역국 · 깍두기</b><span>${say(dayAfter(1))}</span></div></div>
    </div>` };
  }
  // 6. 교시 알림
  function periodScene() {
    const tap = 2000, cardAt = 2400, holdAt = 3600, done = holdAt + HOLD;
    return { length: holdAt + HOLD + REST, html: `<div class="scene">
      <div class="lock"><b>10:50</b><span>${say(dayAfter(0))}</span></div>
      <div class="push" data-at="300" data-cls="${tap}:press" data-uncls="${tap + 250}:press"><img src="icon.png" alt="">
        <div class="w"><div class="top"><span>교시 출석 · 2학년 3반</span><small>지금</small></div><p>3교시 · 2-3 영어Ⅱ 시작해요 — 출석 체크</p></div></div>
      <div class="talk">
        <div class="scard" data-at="${cardAt}">
          <div class="chead"><i class="bar" style="background:var(--blue)"></i><div class="w"><b>3교시 출석 · 영어Ⅱ</b>
            <span data-at="0" data-until="${done}">출석 21 · 아직 3</span><span data-at="${done}">출석 24 · 모두 왔어요</span></div></div>
          <div class="seats">${Array.from({ length: 24 }, (_, i) => i < 21 ? '<i></i>' : `<i class="no" data-uncls="${done}:no"></i>`).join('')}</div>
          ${hold(holdAt, '꾹 눌러서 남은 3명 모두 출석', '✓ 모두 출석했어요')}
        </div>
      </div>
    </div>` };
  }
  // 7. QR 출석
  function qrScene() {
    const read = 2600, okAt = 3300;
    return { length: okAt + REST + 400, qr: true, html: `<div class="scene">
      <div class="shead"><i class="mesh m8"></i><div><b>2학년 3반</b><span>조회 · 08:40</span></div></div>
      ${tabs(['알림장', '시간표', '출석부'], '출석부')}
      <div class="qrstage">
        <div class="qrframe" data-cls="${read}:ok"><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i>
          <canvas class="qr" width="210" height="210"></canvas><i class="scan" data-at="300" data-until="${read}"></i><span class="qrok pop" data-at="${read}">✓</span></div>
        <span class="qrnote"><span data-at="0" data-until="${read}">조회 QR을 비추는 중…</span><span data-at="${read}">찍었어요</span></span>
      </div>
      <div class="talk">${card('var(--mint)', '출석했어요 · 08:42', '선생님이 확인하면 출석부에 들어가요', '', okAt)}</div></div>
    </div>` };
  }
  // 8. 버스 · 지하철
  const RIDES = [
    { chip: '2호선', color: '#00A84D', where: '강남 · 잠실 방면', when: ['2분 뒤', '7분 뒤'] },
    { chip: '신분당', color: '#D4003B', where: '강남 · 신사 방면', when: ['4분 뒤'] },
    { chip: '146', color: '#3D5BF5', where: '강남역 · 강남대로', when: ['3분 뒤'] },
  ];
  function transitScene() {
    const tap = 900, open = 1200, tick = 4600;
    return { length: tick + REST, html: `<div class="scene">
      <div class="head2"><b>대화</b><span data-cls="${tap}:press" data-uncls="${tap + 260}:press">🚌🚆</span></div>
      <div class="rides pop" data-at="${open}"><span class="name">📍 강남역 근처</span>
        ${RIDES.map((r, i) => `<div class="ride" data-at="${open + 300 + i * 200}"><span class="ln" style="background:${r.color}">${r.chip}</span><span class="wh">${r.where}</span>${
          i === 0 ? `<b data-at="0" data-until="${tick}">${r.when[0]}</b><b class="soon" data-at="${tick}">곧 도착</b>` : `<b>${r.when[0]}</b>`}${r.when[1] ? `<small>${r.when[1]}</small>` : ''}</div>`).join('')}
      </div>
      ${[['민지', '토요일 2시에 성수에서 볼까?', 'm1'], ['2학년 3반', '📢 과학 보고서 제출', 'm2'], ['디자인팀', '연차 결재 올렸어요', 'm7'], ['가족', '이번 주말에 올 거지?', 'm5']]
        .map(([n, m, c]) => `<div class="mrow" style="background:none;padding:6px 4px"><i class="face mesh ${c}">${n[0]}</i><div class="w"><b>${n}</b><span>${m}</span></div></div>`).join('')}
    </div>` };
  }

  const SCENES = [
    { key: 'chat', icon: '💬', label: '대화', caption: '말한 약속을 찾아 일정으로 담아요', make: () => chatScene(true), glow: 'm2' },
    { key: 'calendar', icon: '📅', label: '캘린더', caption: '적기만 하면 날짜와 시간을 읽어요', make: calendarScene, glow: 'm5' },
    { key: 'space', icon: '🪐', label: '스페이스', caption: '모스AI에게 말하면 할 일이 만들어져요', make: spaceScene, glow: 'm3' },
    { key: 'approval', icon: '📝', label: '결재', caption: '모스AI가 물어보며 기안을 써요', make: approvalScene, glow: 'm7' },
    { key: 'meal', icon: '🍱', label: '급식', caption: '오늘 급식을 식판에 담아 보여줘요', make: mealScene, glow: 'm5' },
    { key: 'period', icon: '🔔', label: '교시 알림', caption: '수업이 시작되면 출석을 챙겨 줘요', make: periodScene, glow: 'm2' },
    { key: 'qr', icon: '📷', label: 'QR 출석', caption: '조회 때 선생님 화면의 QR을 찍어요', make: qrScene, glow: 'm8' },
    { key: 'transit', icon: '🚇', label: '버스 · 지하철', caption: '가까운 역과 정류장, 지금 오는 차', make: transitScene, glow: 'm10' },
  ];

  function drawQr(canvas) {
    const ctx = canvas.getContext('2d'), n = 21, cell = canvas.width / n;
    const finder = (x, y) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([fx, fy]) => {
      const dx = x - fx, dy = y - fy;
      if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return false;
      return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
    });
    const near = (x, y) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([fx, fy]) => x >= fx - 1 && y >= fy - 1 && x <= fx + 7 && y <= fy + 7);
    ctx.fillStyle = '#17181a';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (finder(x, y) || (!near(x, y) && ((x * 7 + y * 13 + x * y * 3) % 5 < 2))) ctx.fillRect(Math.floor(x * cell), Math.floor(y * cell), Math.ceil(cell), Math.ceil(cell));
    }
  }

  /* reduced motion: a scene shows its finished picture instead of playing */
  const finish = tl => { if (reduced) tl.seek(tl.length - REST + 200); };

  /* ── 1. hero: the chat flow, looping while on screen ────────────────────────────────────────────────────────── */
  {
    const body = $('#heroBody'), stage = track($('.hero .stage'));
    const sc = chatScene(); body.innerHTML = sc.html;
    const tl = new Timeline(body, sc.length);
    tl.live = () => onScreen(stage);
    finish(tl);
    if (!reduced) tickers.add(dt => { if (onScreen(stage)) tl.tick(dt); });
  }

  /* weight-wave on the headline: letters swell from light to bold once as they land */
  {
    const h = $('#heroTitle');
    let i = 0;
    const split = node => [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        [...n.textContent].forEach(ch => {
          if (ch === ' ') { frag.appendChild(document.createTextNode(' ')); return; }
          const s = document.createElement('span'); s.className = 'ch'; s.style.setProperty('--i', i++); s.textContent = ch; frag.appendChild(s);
        });
        n.replaceWith(frag);
      }
    });
    h.setAttribute('aria-label', h.textContent);
    split(h);
    const go = () => requestAnimationFrame(() => h.classList.add('go'));
    if (reduced) h.classList.add('done'); else (document.fonts ? document.fonts.ready.then(go) : go());
  }

  /* ── 2. the scene player ─────────────────────────────────────────────────────────────────────────────────────── */
  {
    const body = $('#playerBody'), box = track($('.screenbox')), glow = $('#playerGlow');
    const picks = $('#picks'), mpicks = $('#mobilePicks'), bars = $('#storyBars'), caption = $('#caption');
    picks.innerHTML = SCENES.map((s, i) => `<button class="pick" role="tab" aria-selected="false" data-i="${i}"><span class="ic">${s.icon}</span><span><b>${s.label}</b><span>${s.caption}</span></span><span class="bar"><i></i></span></button>`).join('');
    mpicks.innerHTML = SCENES.map((s, i) => `<button role="tab" aria-selected="false" data-i="${i}">${s.icon} ${s.label}</button>`).join('');
    bars.innerHTML = SCENES.map(() => '<i><b></b></i>').join('');
    let index = -1, tl = null;
    const fills = $$('.pick .bar i', picks), storyFills = $$('b', bars);
    function play(i) {
      index = (i + SCENES.length) % SCENES.length;
      const s = SCENES[index], sc = s.make();
      body.innerHTML = sc.html;
      if (sc.qr) drawQr($('canvas.qr', body));
      tl = new Timeline(body, sc.length, { onEnd: () => play(index + 1) });
      tl.live = () => onScreen(box);
      finish(tl);
      $$('.pick', picks).forEach((b, k) => { b.classList.toggle('on', k === index); b.setAttribute('aria-selected', String(k === index)); });
      $$('button', mpicks).forEach((b, k) => { b.classList.toggle('on', k === index); b.setAttribute('aria-selected', String(k === index)); });
      const chip = $$('button', mpicks)[index];
      if (chip && onScreen(box)) mpicks.scrollTo({ left: chip.offsetLeft - 16, behavior: reduced ? 'auto' : 'smooth' });
      glow.className = `glow mesh ${s.glow}`;
      caption.textContent = s.caption;
      $('#playerPhone').setAttribute('aria-label', `${s.label}: ${s.caption}`);
    }
    picks.addEventListener('click', e => { const b = e.target.closest('.pick'); if (b) play(+b.dataset.i); });
    mpicks.addEventListener('click', e => { const b = e.target.closest('button'); if (b) play(+b.dataset.i); });
    play(0);
    let still = 0;
    tickers.add(dt => {
      if (!onScreen(box)) return;
      if (reduced) { still += dt; if (still > 5.2) { still = 0; play(index + 1); } }
      else tl.tick(dt);
      const p = reduced ? 1 : clamp(tl.t / tl.length, 0, 1);
      fills.forEach((f, k) => { f.style.width = k === index ? `${p * 100}%` : '0%'; });
      storyFills.forEach((f, k) => { f.style.width = k < index ? '100%' : k === index ? `${p * 100}%` : '0%'; });
    });
  }

  /* ── 3. 모스AI: the big orb listens, thinks and speaks with the demo ───────────────────────────────────────────── */
  {
    const stage = track($('#aiOrbStage')), demo = $('#aiDemo'), moodTag = $('#aiMood b');
    const big = Orb.make($('#aiOrb'), { voice: true, dprCap: 1.5, live: () => onScreen(stage) });
    const P = '금요일까지 과학 보고서 내라고 공지해 줘';
    const tAt = 700, sent = typeEnd(P, tAt, 75) + 400, speak = sent + 1300;
    const words = `${say(comingFriday())}까지 '과학 보고서 제출' 공지를 만들었어요.`;
    const cardAt = speak + words.split(' ').length * 130 + 400, holdAt = cardAt + 1200, done = holdAt + HOLD;
    demo.dataset.mood = `0:idle ${tAt}:listening ${sent}:thinking ${speak}:speaking ${cardAt + 300}:idle ${done}:done`;
    demo.innerHTML = `<div class="talk">
        <div class="bubble mine">내일 준비물 뭐야?</div>
        <div class="bubble bot">체육복이랑 리코더예요. 알림장 12월 공지에서 찾았어요.</div>
        <div class="bubble mine pop" data-at="${sent}">${P}</div>
        <div class="bubble bot pop" data-at="${sent}" data-until="${speak}">${dots}</div>
        <div class="bubble bot pop" data-at="${speak}"><span data-stream="${esc(words)}" data-stream-at="${speak}" data-every="130"></span></div>
        ${card('var(--orange)', '📢 과학 보고서 제출', `${say(comingFriday())}까지 · 2학년 3반 알림장`, '', cardAt)}${hold(holdAt, '꾹 눌러 공지 올리기', '✓ 알림장에 올렸어요')}</div>
      </div>
      ${field({ ph: '모스AI에게 말하기', typed: [[P, tAt, 75, sent]], typing: [[tAt, sent]] })}`;
    const SAY = { idle: '기다리는 중', listening: '듣는 중', thinking: '생각하는 중', speaking: '말하는 중', done: '다 했어요' };
    const tl = new Timeline(demo, done + 2600, { orb: big });
    tl.onMood = m => { moodTag.textContent = SAY[m] || ''; };
    finish(tl);
    if (!reduced) tickers.add(dt => { if (onScreen(stage)) tl.tick(dt); });
  }

  /* ── 4. spaces: each tool plays a little loop while it's on screen ──────────────────────────────────────────── */
  {
    const tools = $$('[data-tool]').map(el => ({ el: track(el), key: el.dataset.tool, t: 0 }));
    const get = k => tools.find(x => x.key === k);

    // 알림장: rows land one by one, the green count rolls up
    const notice = get('notice'), rows = $$('.row', notice.el), roll = $('.roll i', notice.el);
    roll.innerHTML = '0<br>1<br>2<br>3'; roll.style.lineHeight = '1.25em';
    const setNotice = t => {
      const n = t < .4 ? 0 : t < 1.1 ? 1 : t < 1.8 ? 2 : 3;
      rows.forEach((r, i) => { const on = n > i; r.style.opacity = on ? 1 : 0; r.style.transform = on ? 'none' : 'translateY(10px)'; });
      roll.style.transform = `translateY(${-n * 1.25}em)`;
    };
    rows.forEach(r => { r.style.transition = 'opacity .55s var(--ease), transform .55s var(--ease)'; });
    rows.reverse();   // the newest (top) lands last

    // 시간표: today's column, the period now moves down with the bell
    const SUBJ = [['국어', '수학', '영어', '과학', '체육'], ['영어', '국어', '수학', '사회', '음악'], ['수학', '과학', '국어', '영어', '미술'], ['사회', '체육', '과학', '국어', '영어']];
    const BELLS = ['09:00', '09:50', '10:50', '11:40'];
    const today = clamp(dow() - 1, 0, 4);
    const tt = $('#tt');
    tt.innerHTML = '<span class="h"></span>' + ['월', '화', '수', '목', '금'].map((d, i) => `<span class="h"${i === today ? ' style="color:var(--text);font-weight:700"' : ''}>${d}</span>`).join('') +
      SUBJ.map((r, p) => `<span class="p">${p + 1}</span>` + r.map((s, d) => `<span class="c" data-p="${p}" data-d="${d}">${s}</span>`).join('')).join('');
    const cells = $$('.c', tt), bell = $('#bell');
    let lastP = -1;
    const setTT = t => {
      const p = Math.floor(t / 1.6) % 4;
      if (p === lastP) return; lastP = p;
      cells.forEach(c => c.classList.toggle('now', +c.dataset.p === p && +c.dataset.d === today));
      bell.textContent = `🔔 ${p + 1}교시 · ${BELLS[p]}`;
    };

    // 급식: the tray fills
    const trays = $('#mealTrays'), allergy = $('#mealAllergy');
    trays.innerHTML = [2, 3, 4].map(i => `<div class="tray"><div style="display:flex"><em>${DISHES[i][0]}</em><small>${DISHES[i][1]}</small></div></div>`).join('') +
      [0, 1].map(i => `<div class="tray big"><div style="display:flex"><em>${DISHES[i][0]}</em><small>${DISHES[i][1]}</small></div></div>`).join('');
    const dishes = $$('.tray > div', trays), order = [3, 4, 0, 1, 2];
    dishes.forEach(d => { d.style.transition = 'opacity .4s var(--ease), transform .5s var(--ease-morph)'; });
    const setMeal = t => {
      dishes.forEach((d, k) => { const on = t > .3 + order[k] * .38; d.style.opacity = on ? 1 : 0; d.style.transform = on ? 'none' : 'scale(.8)'; });
      allergy.style.opacity = t > 2.4 ? 1 : 0;
    };

    // 출석부: seats fill to 21, then the last 3
    const seats = $('#attSeats'), attN = $('#attN');
    seats.innerHTML = Array.from({ length: 24 }, () => '<i class="no"></i>').join('');
    const seatEls = $$('i', seats);
    const setAtt = t => {
      const n = t < 2.2 ? Math.floor(clamp(t / 2.2, 0, 1) * 21) : t < 3.4 ? 21 : 24;
      seatEls.forEach((s, i) => s.classList.toggle('no', i >= n));
      attN.textContent = n;
    };

    // 결재: 기안 → 팀장 → 완료
    const stepEls = $$('#steps .step'), links = $$('#steps .link b');
    const setApprove = t => {
      stepEls.forEach((s, i) => s.classList.toggle('ok', t > .4 + i * 1.2));
      links.forEach((l, i) => { l.style.width = t > .7 + i * 1.2 ? '100%' : '0%'; });
    };

    // 할 일: ticked one by one
    const todos = $$('#todo .row');
    const setTodo = t => todos.forEach((r, i) => r.classList.toggle('done', t > .6 + i * 1.1));

    // 캘린더: the request is accepted, and only then lands on the calendar
    const mini = $('#mini'), calState = $('#calState'), calWhen = $('#calWhen');
    const start = new Date(); start.setHours(12, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const eventIdx = 14 + 4;  // the Friday of the third week
    const ev = new Date(start); ev.setDate(start.getDate() + eventIdx);
    calWhen.textContent = `${say(ev)} · 2학년 3반`;
    mini.innerHTML = ['월', '화', '수', '목', '금', '토', '일'].map(d => `<span class="h">${d}</span>`).join('') +
      Array.from({ length: 28 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return `<span class="c" data-i="${i}" style="position:relative">${d.getDate()}</span>`; }).join('');
    const evCell = $(`[data-i="${eventIdx}"]`, mini);
    const setCal = t => {
      const ok = t > 1.4;
      calState.textContent = ok ? '✓ 수락했어요' : '수락 대기';
      calState.style.background = ok ? 'var(--green-soft)' : 'var(--fill-2)'; calState.style.color = ok ? 'var(--green-text)' : 'var(--muted)';
      evCell.classList.toggle('now', t > 1.9);
    };

    const LOOP = { notice: [setNotice, 6], timetable: [setTT, 6.4], meal: [setMeal, 6], attend: [setAtt, 6], approve: [setApprove, 6], todo: [setTodo, 6], cal: [setCal, 6] };
    tools.forEach(x => { const [set, loopS] = LOOP[x.key]; x.set = set; x.loop = loopS; set(reduced ? 99 : 0); });
    if (!reduced) tickers.add(dt => tools.forEach(x => {
      if (!onScreen(x.el)) return;
      x.t += dt; if (x.t > x.loop) x.t = 0;
      x.set(x.t);
    }));
  }

  /* ── 5. devices: the frame springs to the picked width, and its panes follow the width ─────────────────────────── */
  {
    const seg = $('#seg'), knob = $('.knob', seg), btns = $$('button', seg), stageEl = track($('#devStage')), dev = $('#device'), scr = $('#devScr'), note = $('#devNote');
    const PEOPLE = [['민지', '토요일 2시에 성수에서 볼까?', 'm1'], ['2학년 3반', '📢 과학 보고서 제출', 'm2'], ['디자인팀', '연차 결재 올렸어요', 'm7'], ['박도윤', '발표 자료 보냈어!', 'm10'], ['가족', '이번 주말에 올 거지?', 'm5'], ['이서윤', '반티 사이즈 알려 줘', 'm4']];
    scr.innerHTML = `
      <div class="pane side" id="pSide" style="width:0"><div class="in">
        <div class="pt" style="font-size:17px">모스</div>
        <div class="nav2 on">💬 대화</div><div class="nav2">📅 캘린더</div><div class="nav2">🪐 스페이스</div><div class="nav2">⚙️ 설정</div>
      </div></div>
      <div class="pane" id="pList" style="width:230px">
        <div class="pt">대화</div>
        ${PEOPLE.map((p, i) => `<div class="it${i === 0 ? ' sel' : ''}"><i class="face mesh ${p[2]}">${p[0][0]}</i><div class="w"><b>${p[0]}</b><span>${p[1]}</span></div></div>`).join('')}
      </div>
      <div class="pane" id="pChat" style="flex:1;min-width:0;opacity:0">
        <div class="it" style="padding:0 4px 6px"><i class="face mesh m1">민</i><div class="w"><b>민지</b><span>대화 중</span></div></div>
        <div class="msgs">
          <div class="bubble" style="align-self:flex-start;border-top-left-radius:6px">이번 주 언제 볼까?</div>
          <div class="bubble mine">토요일 괜찮아!</div>
          <div class="bubble" style="align-self:flex-start;border-top-left-radius:6px"><span class="found lit">토요일 2시</span>에 성수에서 볼까?</div>
          <div class="scard" style="max-width:260px;align-self:flex-start"><div class="chead"><i class="bar" style="background:var(--blue)"></i><div class="w"><b>민지님과 성수 일정</b><span>${say(comingSaturday())} 오후 2:00</span></div></div>
            <div class="hold done"><span>✓ 캘린더에 담았어요</span></div></div>
        </div>
        <div class="field" style="height:42px"><div class="line"><span class="ph">메시지 입력</span></div>${SEND}</div>
      </div>`;
    const side = $('#pSide'), chat = $('#pChat');
    const W = { phone: 250, fold: 560, tablet: 820 };
    const NOTE = { phone: '폰에서는 한 칸으로', fold: '펼치면 목록과 대화가 나란히', tablet: '태블릿에서는 메뉴까지 세 칸으로' };
    const w = spring(W.phone, 260, 26), kx = spring(0, 420, 36), kw = spring(0, 420, 36);
    let key = 'phone', auto = true, idle = 0, placed = false;
    const placeKnob = (snap) => {
      const b = btns.find(x => x.dataset.k === key);
      kx.t = b.offsetLeft; kw.t = b.offsetWidth;
      if (snap || reduced) { kx.x = kx.t; kw.x = kw.t; kx.v = kw.v = 0; }
    };
    function pick(k, byHand) {
      key = k; if (byHand) auto = false; idle = 0;
      btns.forEach(b => b.setAttribute('aria-selected', String(b.dataset.k === k)));
      w.t = W[k]; if (reduced) { w.x = w.t; w.v = 0; }
      placeKnob(false);
      note.textContent = NOTE[k];
    }
    btns.forEach(b => b.addEventListener('click', () => pick(b.dataset.k, true)));
    const render = () => {
      knob.style.transform = `translateX(${kx.x}px)`; knob.style.width = `${kw.x}px`;
      dev.style.width = `${w.x}px`;
      const avail = stageEl.clientWidth - 32;
      dev.style.transform = `translate(-50%, -50%) scale(${Math.min(1, avail / w.x)})`;
      side.style.width = `${clamp((w.x - 560) / 260, 0, 1) * 150}px`;
      side.style.opacity = clamp((w.x - 600) / 200, 0, 1);
      chat.style.opacity = clamp((w.x - 300) / 180, 0, 1);
    };
    const settle = () => { placeKnob(true); render(); };
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(settle);
    addEventListener('resize', settle);
    tickers.add(dt => {
      if (!placed) { placed = true; settle(); }
      [w, kx, kw].forEach(s => stepSpring(s, dt));
      render();
      if (auto && !reduced && onScreen(stageEl)) {
        idle += dt;
        if (idle > 3.4) { const order = ['phone', 'fold', 'tablet']; pick(order[(order.indexOf(key) + 1) % 3], false); }
      }
    });
  }

  /* ── 7. the moss mark, alive (the app's mark shader over its blob, the word on top) ─────────────────────────────── */
  {
    const box = track($('.markbox')), live = $('#markLive'), still = $('#markStill'), G = window.MOSS_GL;
    const word = new Image(); word.src = 'brand/word.png'; word.alt = '';
    word.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity .6s';
    box.appendChild(word);
    const img = new Image();
    img.onload = () => {
      const gl = live.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
      if (!gl || !G || reduced) return;
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, G.MARK_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, G.MARK_FS)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
      gl.useProgram(pr);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const uT = gl.getUniformLocation(pr, 'uT'), uPad = gl.getUniformLocation(pr, 'uPad'), uTex = gl.getUniformLocation(pr, 'uTex');
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      let t = 0, first = true;
      tickers.add(dt => {
        if (!onScreen(box)) return;
        const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(live.clientWidth * dpr), H = Math.round(live.clientHeight * dpr);
        if (live.width !== W || live.height !== H) { live.width = W; live.height = H; }
        t += dt * .62;
        gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(uT, t); gl.uniform1f(uPad, 0); gl.uniform1i(uTex, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (first) { first = false; requestAnimationFrame(() => { still.style.transition = 'opacity .6s'; still.style.opacity = 0; word.style.opacity = 1; }); }
      });
    };
    img.src = 'brand/blob.png';
  }

  /* ── things lift in as they come into view; the nav turns solid and shows where you are ─────────────────────────── */
  {
    const lift = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); lift.unobserve(e.target); } }), { threshold: .12, rootMargin: '0px 0px -5% 0px' });
    $$('.rv').forEach(el => lift.observe(el));
    const nav = $('#nav');
    const onScroll = () => nav.classList.toggle('solid', scrollY > 8);
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
    const links = $$('.links a');
    const where = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === `#${e.target.id}`));
    }), { rootMargin: '-45% 0px -50% 0px' });
    ['how', 'ai', 'space', 'devices', 'safe'].forEach(id => { const el = document.getElementById(id); if (el) where.observe(el); });
  }
})();
