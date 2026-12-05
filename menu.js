/* ------------------------------------------------------------------
   Add a new presentation: drop its .html next to this file and add one
   entry here. Everything else (shelf, animation, routing) is automatic.
------------------------------------------------------------------- */
const topics = [
  { id: 'scheduling', title: 'Process Scheduling', subtitle: 'How the OS shares the CPU',
    file: 'scheduling.html', color: '#d98200', height: 236, thickness: 56 },
  { id: 'threads', title: 'Concurrency & Synchronization', subtitle: 'Many paths through one program',
    file: 'threads.html', color: '#0f9d8f', height: 224, thickness: 52 },
  { id: 'deadlocks', title: 'Deadlocks', subtitle: 'When everyone waits forever',
    file: 'deadlocks.html', color: '#3a6ea5', height: 212, thickness: 42 },
  { id: 'ipc', title: 'IPC & Interrupts', subtitle: 'How processes talk, and how the CPU gets interrupted',
    file: 'ipc.html', color: '#6f58e0', height: 230, thickness: 50 },
  { id: 'memory', title: 'Allocation Strategies', subtitle: 'Bump, First, Next, Best, Worst Fit, the buddy system and SLUB',
    file: 'memory.html', color: '#b8457a', height: 218, thickness: 46 },
  { id: 'assembler', title: 'Assembler', subtitle: 'x86-64: registers, loops, the stack and the C calling convention',
    file: 'assembler.html', color: '#2e7d32', height: 226, thickness: 48 },
];

const MIN_ROWS = 3;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);
const shelf = $('shelf'), stage = $('stage'), viewer = $('viewer'), frame = $('frame');

const DEFAULT_H = [236, 220, 244, 212, 230, 250];
topics.forEach((t, i) => {
  t.height = t.height || DEFAULT_H[i % DEFAULT_H.length];
  t.thickness = t.thickness || 54;
});

/* ---------- shelf ---------- */
function spineEl(t) {
  const s = document.createElement('div');
  s.className = 'spine';
  s.style.setProperty('--c', t.color);
  s.innerHTML = '<span></span>';
  s.firstChild.textContent = t.title;
  return s;
}

const buttons = topics.map(t => {
  const b = document.createElement('button');
  b.className = 'book';
  b.type = 'button';
  b.setAttribute('aria-label', 'Open: ' + t.title);
  b.style.setProperty('--h', t.height + 'px');
  b.style.setProperty('--t', t.thickness + 'px');
  b.appendChild(spineEl(t));
  b.addEventListener('click', () => openBook(t, b, true));
  return b;
});

let perRow = 0;
function layout() {
  const inner = shelf.clientWidth - 56;
  const avg = topics.reduce((a, t) => a + t.thickness, 0) / topics.length + 7;
  const n = Math.max(1, Math.floor(inner / avg));
  if (n !== perRow) {
    perRow = n;
    shelf.replaceChildren();
    const rows = Math.max(MIN_ROWS, Math.ceil(buttons.length / n));
    for (let r = 0; r < rows; r++) {
      const row = document.createElement('div');
      row.className = 'row';
      buttons.slice(r * n, r * n + n).forEach(b => row.appendChild(b));
      shelf.appendChild(row);
    }
    // the bottom shelf is a closed cupboard (unless presentation books need it), the shelf above it
    // holds plain books: decoration only, no title, not clickable
    const all = [...shelf.children], last = all[all.length - 1];
    if (!last.children.length) makeCupboard(last);
    else fillDecor(last, inner, 1);
    if (all.length > 1) fillDecor(all[all.length - 2], inner, 0);
  }
  fitShelf();
}

/* ---------- decoration books (muted colours and no title, so they never look like a presentation) ---------- */
const DECOR_COLORS = ['#a8432f', '#2e7a72', '#7b3f6e', '#c58a1c', '#35609e', '#5d8a35', '#9c2f45', '#4b4f9a', '#c4643a', '#1f8a6a',
  '#6d4c9c', '#8f7a22', '#2c4a6e', '#b0546f', '#3d7f9e', '#7a5232'];
function makeCupboard(row) {
  row.classList.add('cupboard');
  row.innerHTML = '<div class="door l"><i class="knob"></i></div><div class="door r"><i class="knob"></i></div>';
}
function rng(seed) {   // small deterministic random generator, so the books stay the same on every resize
  return () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
function decorBook(r, opt = {}) {
  const d = document.createElement('div');
  const t = opt.t || Math.round(22 + r() * 22), h = opt.h || Math.round(170 + r() * 75);
  d.className = 'deco' + (r() < .5 ? ' b2' : '') + (opt.lean ? ' lean' : '');
  d.style.setProperty('--c', DECOR_COLORS[Math.floor(r() * DECOR_COLORS.length)]);
  d.style.setProperty('--t', t + 'px');
  d.style.setProperty('--h', h + 'px');
  d.w = t + 7 + (opt.lean ? Math.round(h * .12) : 0);   // room it takes on the shelf (with the gap)
  return d;
}
function decorStack(r) {   // a few books lying on top of each other
  const s = document.createElement('div');
  s.className = 'deco-stack';
  let w = 0;
  for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i++) {
    const b = document.createElement('div');
    const len = Math.round(110 + r() * 40), th = Math.round(20 + r() * 14);
    b.className = 'deco lie';
    b.style.setProperty('--c', DECOR_COLORS[Math.floor(r() * DECOR_COLORS.length)]);
    b.style.setProperty('--len', len + 'px');
    b.style.setProperty('--th', th + 'px');
    b.style.setProperty('--dx', Math.round((r() - .5) * 16) + 'px');
    s.prepend(b);
    w = Math.max(w, len + 16);
  }
  s.w = w + 7;
  return s;
}
function fillDecor(row, inner, which) {
  const r = rng(which * 7919 + 17);
  // unscaled widths of the presentation books already on this shelf
  const usedPx = [...row.children].reduce((a, b) => a + parseFloat(b.style.getPropertyValue('--t')) + 7, 0);
  let free = inner - usedPx - 24;
  // clusters of books with empty space between them, like a real shelf
  const plans = which === 0 ? [{ f: .45 }, { f: .21, stack: true }, { f: .3, lean: true }] : [{ f: .22, stack: true }, { f: .38 }];
  const startFree = free;
  plans.forEach(p => {
    let budget = Math.min(free, startFree * p.f);
    const group = [];
    const add = el => { if (el.w <= budget) { group.push(el); budget -= el.w; free -= el.w; return true; } return false; };
    if (p.stack) add(decorStack(r));
    else {
      // the leaning book closes the cluster, so keep its room free first
      const lean = p.lean ? decorBook(r, { lean: true, h: Math.round(190 + r() * 40) }) : null;
      if (lean) budget -= lean.w;
      let tries = 0;
      while (budget > 30 && tries++ < 40) if (!add(decorBook(r))) break;
      if (lean && group.length) { budget += lean.w; add(lean); }
    }
    if (!group.length) return;
    group[0].classList.add('gap');   // margin-left:auto spreads the clusters along the shelf
    group.forEach(el => row.appendChild(el));
  });
}

/* shrink the shelf (rows and books) so the whole library fits the screen without scrolling */
let shelfK = 1;
function fitShelf() {
  shelf.style.setProperty('--k', 1);
  const rows = [...shelf.children];
  const cs = getComputedStyle(shelf);
  const fixed = document.querySelector('.menu-head').offsetHeight
    + parseFloat(getComputedStyle(document.body).paddingBottom)
    + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
  const rowH = rows[0].offsetHeight;                         // unscaled; box-sizing includes the shelf board
  const k = Math.min(1, Math.max(0.5, (innerHeight - fixed - 2) / (rows.length * rowH)));
  shelfK = Math.round(k * 1000) / 1000;
  shelf.style.setProperty('--k', shelfK);
}
layout();
addEventListener('resize', () => { if (!current) layout(); });
if (document.fonts) document.fonts.ready.then(() => { if (!current) fitShelf(); });   // header height changes with the web font

/* ---------- open / close ---------- */
let current = null;   // { t, btn, anims }
let busy = false;

const nextFrame = () => new Promise(r => requestAnimationFrame(r));
const play = (el, keyframes, opts) => {
  const a = el.animate(keyframes, { fill: 'both', ...opts });   // 'both': also holds the start value after playing in reverse
  a.persist();   // otherwise the browser drops it once a later animation overrides it, and it can't be reversed
  return a;
};
const done = a => a.finished.catch(() => {});

// the URL is index.html#<book>/<slide>, so a reload reopens the same book on the same slide
function setHash(id, slide) {
  const h = id ? '#' + id + (slide ? '/' + slide : '') : location.pathname + location.search;
  try { history.replaceState(null, '', h); } catch (e) {}
}

/* ---------- preloading (so the animation never competes with page loading) ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
let viewerFor = null, viewerReady = Promise.resolve();
function preloadViewer(t, slide) {
  if (viewerFor === t.id) return viewerReady;
  viewerFor = t.id;
  viewer.classList.add('loading');
  viewerReady = new Promise(res => {
    const on = () => {
      let ok = true;
      try { ok = frame.contentWindow.location.href.includes(t.file); } catch (e) {}
      if (ok) { frame.removeEventListener('load', on); viewer.classList.remove('loading'); res(); }
    };
    frame.addEventListener('load', on);
  });
  frame.src = t.file + (slide ? '#' + slide : '');
  frame.title = t.title;
  return viewerReady;
}
function resetViewer() { viewerFor = null; frame.src = 'about:blank'; viewer.classList.remove('loading'); }

function showViewer(t, slide) {
  preloadViewer(t, slide);
  document.title = t.title;
  document.body.classList.add('open');
  viewer.classList.add('show');
  viewerReady.then(() => { try { frame.focus(); } catch (e) {} });   // so the arrow keys reach the slides
}

/* ---------- the 3D book (built once per hover, destroyed after use) ---------- */
const backdrop = Object.assign(document.createElement('div'), { className: 'backdrop' });
stage.append(backdrop);
let prepared = null;   // single slot: { id, box, cover, page, live, W, H, T, vw, vh }

function destroyPrepared() { if (prepared) { prepared.box.remove(); prepared = null; } }

function prepare(t, slide) {
  if (prepared && prepared.id === t.id && prepared.k === shelfK) return prepared;
  destroyPrepared();
  const k = shelfK;                                                 // same size as the (scaled) shelf book
  const T = t.thickness * k, H = t.height * k, W = Math.round(H * 0.72);   // a real, portrait book
  const box = document.createElement('div');
  box.className = 'box';
  box.style.setProperty('--c', t.color);
  const spine = spineEl(t);
  const backcover = Object.assign(document.createElement('div'), { className: 'backcover' });
  const page = Object.assign(document.createElement('div'), { className: 'page' });
  const thumb = Object.assign(document.createElement('div'), { className: 'thumb' });  // the small slide
  const live = document.createElement('iframe');                    // live presentation inside it
  const loaded = new Promise(r => live.addEventListener('load', r, { once: true }));
  live.src = t.file + (slide ? '#' + slide : '');
  live.tabIndex = -1;
  live.setAttribute('aria-hidden', 'true');
  const tint = Object.assign(document.createElement('div'), { className: 'tint' });   // makes the slide look printed
  const edge = Object.assign(document.createElement('div'), { className: 'edge' });
  thumb.append(live, tint, edge);
  page.appendChild(thumb);
  const cover = Object.assign(document.createElement('div'), { className: 'cover' });
  cover.innerHTML = '<div class="cover-front"><div class="chip"></div><div><h2></h2><p></p></div></div><div class="cover-back"><h3></h3><p></p></div>';
  cover.querySelector('h2').textContent = cover.querySelector('h3').textContent = t.title;
  cover.querySelectorAll('p').forEach(el => el.textContent = t.subtitle || '');
  box.append(backcover, spine, page, cover);
  stage.append(box);
  prepared = { id: t.id, k, box, spine, cover, page, thumb, live, tint, edge, loaded, W, H, T, z: 1, vw: 0, vh: 0 };
  return prepared;
}

/* The miniature slide has the screen's shape and sits centred on the right-hand page.
   The book is BUILT z times larger than it looks and shown scaled down by 1/z. Chrome rasterizes a
   3D-animated layer once at its built size, so a book built at shelf size and zoomed ~10x looks pixelated.
   Building it at full screen size is sharp but heavy (several screen-sized layers, and the live slide
   repainting at full resolution), so it is built at BUILD_Q of that: the miniature slide is half the
   screen wide. The slight softness at the very end of the zoom is hidden by fading the real viewer in early.
   All geometry (W, H, T, sw, translate values) stays in on-screen units; only the DOM sizes use z. */
const BUILD_Q = 0.5;
function configure(p) {
  const vw = innerWidth, vh = innerHeight;
  if (p.vw === vw && p.vh === vh) return;
  p.vw = vw; p.vh = vh;
  p.sw = p.W * 0.84;                       // slide width on the page
  p.sh = p.sw * vh / vw;
  const z = p.z = Math.max(1, vw / p.sw * BUILD_Q);   // the built slide is BUILD_Q * vw wide
  const bw = p.sw * z, bh = p.sh * z;                  // built size of the miniature slide
  const { W, H, T } = p;
  p.box.style.cssText = `--c:${p.box.style.getPropertyValue('--c')};width:${W * z}px;height:${H * z}px;--W:${W * z}px;--k:${p.k * z};--z:${z};`;
  p.spine.style.width = T * z + 'px'; p.spine.style.height = H * z + 'px';
  p.page.style.transform = `translateZ(${(T - 3) * z}px)`;
  p.cover.style.transform = `translateZ(${T * z}px)`;
  Object.assign(p.thumb.style, { width: bw + 'px', height: bh + 'px',
                                 left: (W - p.sw) / 2 * z + 'px', top: (H - p.sh) / 2 * z + 'px' });
  p.thumb.style.setProperty('--fb', bw * 0.07 + 'px');     // soft edge that dissolves into the page
  p.thumb.style.setProperty('--fs', bw * 0.015 + 'px');
  p.live.style.cssText = `width:${vw}px;height:${vh}px;transform:scale(${bw / vw});`;
}

let coolTimer;
function warm(t) { clearTimeout(coolTimer); if (current || busy) return; prepare(t); preloadViewer(t); }
function cool() {
  clearTimeout(coolTimer);
  coolTimer = setTimeout(() => { if (!current && !busy) { destroyPrepared(); resetViewer(); } }, 4000);
}
buttons.forEach((b, i) => {
  const t = topics[i];
  b.addEventListener('pointerenter', () => warm(t));
  b.addEventListener('focus', () => warm(t));
  b.addEventListener('pointerleave', cool);
  b.addEventListener('blur', cool);
});

/* geometry of the trip shelf -> screen, and the box placed at its start */
function flightPlan(t, btn, slide) {
  const p = prepare(t, slide);
  configure(p);
  const { box, W, H, T, sw, vw, vh, z } = p;

  const r = btn.getBoundingClientRect();
  const lift = -new DOMMatrixReadOnly(getComputedStyle(btn).transform).m42 || 0;   // hover raise currently applied
  const cx = r.left + r.width / 2, cy = r.top + lift + r.height / 2;               // resting centre on the shelf
  const dx = vw / 2 - cx, dy = vh / 2 - cy;
  const fit = Math.min(vw * 0.44 / W, vh * 0.78 / H);           // the open book (two pages) fits the screen
  const fill = vw / sw;                                         // the miniature slide fills the screen

  // Position/size and rotation are animated separately (CSS translate / scale / rotate),
  // so the book can be spine-on for the part of the trip that is near the shelf.
  const tr = (x, y, z) => `${x}px ${y}px ${z}px`;
  const g = {
    p, box, cover: p.cover, T, vw, vh, cx, cy, lift, fit, fill, z,
    P0: tr(-T / 2, 0, -W / 2),                                  // spine exactly over the shelf book (resting)
    Pr: tr(-T / 2, -lift, -W / 2),                              // ...as it is while hovered
    Po: tr(-T / 2, -lift, -W / 2 + W * 0.9),                    // slid straight out of the shelf
    // the book is scaled in depth too, so push it back until the page sits exactly in the screen plane
    P2: tr(dx, dy, -(T - 3) * fit),                             // centred in front of the screen
    Pb: tr(dx + fit * W / 2, dy, -(T - 3) * fit),              // open: the two-page spread is centred
    P3: tr(dx, dy, -(T - 3) * fill),                            // zoomed into the slide (it sits at the page centre)
  };

  box.style.left = (cx - W * z / 2) + 'px';                     // scaled about its centre, so the centre is what counts
  box.style.top = (cy - H * z / 2) + 'px';
  Object.assign(box.style, { transform: 'none', translate: g.Pr, rotate: 'y 90deg', scale: S(1 / z) });
  stage.style.perspectiveOrigin = `${cx}px ${cy}px`;            // look straight at the spine, like the flat book
  return g;
}

// the three legs of the trip. On close they are played in reverse.
const S = s => `${s} ${s} ${s}`;
function legFly(g) {
  const one = S(1 / g.z);                                       // "actual size" of the book
  // 1) slide straight out, 2) fly toward the centre spine-first, 3) turn the cover to us.
  // Played in reverse on close: the book turns away first, travels spine-on, and slides straight in.
  const DA = 1400, s1 = 0.3, r1 = s1 + 0.5 * (1 - s1), seg = 'cubic-bezier(.45,0,.25,1)';
  const A = play(g.box, [
    { translate: g.Pr, scale: one, easing: 'ease-in-out' },
    { translate: g.Po, scale: one, easing: seg, offset: s1 },
    { translate: g.P2, scale: S(g.fit / g.z) },
  ], { duration: DA });
  const Ar = play(g.box, [
    { rotate: 'y 90deg' },
    { rotate: 'y 90deg', easing: 'cubic-bezier(.4,0,.2,1)', offset: r1 },
    { rotate: 'y 0deg' },
  ], { duration: DA });
  // the viewpoint rides along with the spine, so its sides stay edge-on (invisible) while it travels
  const Apo = play(stage, [
    { perspectiveOrigin: `${g.cx}px ${g.cy}px` },
    { perspectiveOrigin: `${g.cx}px ${g.cy}px`, easing: seg, offset: s1 },
    { perspectiveOrigin: `${g.vw / 2 + g.fit * g.T / 2}px ${g.vh / 2}px` },
  ], { duration: DA });
  const Abd = play(backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: DA });
  return { A, Ar, Apo, Abd };
}
function legOpen(g) {   // open the book fully
  const cz = `translateZ(${g.T * g.z}px)`;
  const Bo = play(g.box, [{ translate: g.P2, scale: S(g.fit / g.z) }, { translate: g.Pb, scale: S(g.fit / g.z) }], { duration: 900, easing: 'ease-in-out' });
  const Bc = play(g.cover, [{ transform: `${cz} rotateY(0deg)` }, { transform: `${cz} rotateY(-180deg)` }],
                  { duration: 900, easing: 'ease-in-out' });
  return { Bo, Bc };
}
const ZOOM_MS = 1100;
function legZoom(g) {   // zoom into the small slide; the "printed on paper" look fades away meanwhile
  const o = { duration: ZOOM_MS, easing: 'cubic-bezier(.45,0,.2,1)' };
  const Bz = play(g.box, [{ translate: g.Pb, scale: S(g.fit / g.z) }, { translate: g.P3, scale: S(g.fill / g.z) }], o);
  const Bt = play(g.p.tint, [{ opacity: 1 }, { opacity: 0 }], { ...o, easing: 'ease-in' });
  const Be = play(g.p.edge, [{ opacity: 1 }, { opacity: 0 }], { ...o, easing: 'ease-in' });
  return { Bz, Bt, Be };
}

async function openBook(t, btn, animate, slide) {
  if (busy || current) return;
  busy = true;
  clearTimeout(coolTimer);
  current = { t, btn, slide, anims: {} };
  setHash(t.id, slide);

  if (!animate || reduced) {
    showViewer(t, slide);
    btn.style.visibility = 'hidden';
    busy = false;
    return;
  }

  const g = flightPlan(t, btn);
  preloadViewer(t);
  stage.classList.add('on');
  btn.style.visibility = 'hidden';
  await nextFrame();

  Object.assign(current, { g, anims: legFly(g) });
  await done(current.anims.A);
  Object.assign(current.anims, legOpen(g));
  await done(current.anims.Bo);
  await sleep(350);                                             // pause on the spread
  Object.assign(current.anims, legZoom(g));
  await sleep(ZOOM_MS * 0.75);                                  // the zoom's ease-out is nearly at rest here
  await Promise.race([viewerReady, sleep(1500)]);               // never show an unloaded viewer
  showViewer(t);                                                // fades in over the last part of the zoom
  await done(current.anims.Bz);
  await sleep(380);
  stage.classList.remove('on');
  busy = false;
}

async function closeBook() {
  if (busy || !current) return;
  busy = true;
  const { t, btn } = current;
  setHash('');
  document.title = 'Library';

  if (reduced) {
    viewer.classList.remove('show');
    finishClose(btn);
    return;
  }

  if (!current.g) {
    // opened straight into the viewer (page reload / deep link): build the book in its fully
    // opened, zoomed-in state behind the viewer, showing the current slide, then fly it back
    layout();                                   // the shelf may have changed (web font loaded, resize)
    const g = flightPlan(t, btn, current.slide);
    current.g = g;
    current.anims = { ...legFly(g), ...legOpen(g), ...legZoom(g) };
    Object.values(current.anims).forEach(a => a.finish());
    await Promise.race([g.p.loaded, sleep(2000)]);
    await sleep(120);                           // let the miniature paint its slide
  } else if (current.slide) {
    // the miniature on the book's page shows the slide you were on (messages also work on file://)
    current.g.p.live.contentWindow.postMessage({ type: 'goto', name: current.slide }, '*');
  }

  const { g, anims: { A, Ar, Apo, Abd, Bo, Bc, Bz, Bt, Be } } = current;
  viewer.classList.remove('show');
  stage.classList.add('on');
  await sleep(380);                           // let the viewer fade out
  Bz.reverse(); Bt.reverse(); Be.reverse();
  await done(Bz);
  Bz.cancel();
  await sleep(300);
  Bo.reverse(); Bc.reverse();
  await done(Bo);
  Bo.cancel(); Bc.cancel();
  A.reverse(); Abd.reverse(); Ar.reverse(); Apo.reverse();
  await done(A);
  if (g.lift > 0.5) await done(play(g.box, [{ translate: g.Pr }, { translate: g.P0 }], { duration: 160, easing: 'ease-out' }));
  finishClose(btn);
}

function finishClose(btn) {
  Object.values(current?.anims || {}).forEach(a => { try { a.cancel(); } catch (e) {} });
  stage.style.perspectiveOrigin = '';
  stage.classList.remove('on');
  destroyPrepared();
  btn.style.visibility = '';
  resetViewer();
  document.body.classList.remove('open');
  current = null;
  busy = false;
  layout();
}

/* ---------- controls ---------- */
$('back').addEventListener('click', closeBook);
const NAV_KEYS = ['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', ' '];
addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeBook(); return; }
  // after a reload the focus is here, not in the presentation frame, so pass navigation keys on
  if (current && !busy && NAV_KEYS.includes(e.key)) {
    e.preventDefault();
    frame.contentWindow.postMessage({ type: 'key', key: e.key }, '*');
    try { frame.focus(); } catch (err) {}   // later keys then go straight to the frame
  }
});
addEventListener('message', e => {
  if (e.source !== frame.contentWindow) return;
  if (e.data === 'close-book') closeBook();
  else if (e.data && e.data.type === 'slide' && current && !busy) {               // remember the open slide
    current.slide = e.data.name;
    setHash(current.t.id, current.slide);
  }
});

/* ---------- framed QR code: grows from the wall to fill the screen, and back ---------- */
const qrBtn = $('qrBtn'), qrPop = $('qrPop'), qrCard = $('qrCard');
// transform that puts the card exactly over the small frame on the wall
function qrFromFrame() {
  const a = qrBtn.getBoundingClientRect(), b = qrCard.getBoundingClientRect();
  const k = a.width / b.width;
  return `translate(${a.left + a.width / 2 - (b.left + b.width / 2)}px, ${a.top + a.height * .58 - (b.top + b.height / 2)}px) scale(${k})`;
}
function qrOpen() {
  if (!qrPop.hidden) return;
  qrPop.hidden = false;
  if (!reduced) {
    qrCard.animate([{ transform: qrFromFrame() }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
    qrPop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
  }
  $('qrClose').focus();
}
let qrClosing = false;
async function qrCloseIt() {
  if (qrPop.hidden || qrClosing) return;
  qrClosing = true;
  if (!reduced) {
    const a = qrCard.animate([{ transform: 'none' }, { transform: qrFromFrame() }], { duration: 320, easing: 'cubic-bezier(.5,0,.8,.4)' });
    qrPop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: 'forwards' });
    await a.finished;
  }
  qrPop.getAnimations().forEach(x => x.cancel());
  qrPop.hidden = true;
  qrClosing = false;
  qrBtn.focus();
}
qrBtn.addEventListener('click', qrOpen);
// a click anywhere (the Close button too) puts it back on the wall, except on the link row or while selecting text
qrPop.addEventListener('click', e => {
  if (e.target.closest('#qrRow')) return;
  if (String(getSelection()).trim()) return;
  qrCloseIt();
});
// copy the link: the clipboard API needs https (or localhost), so fall back to a selection + execCommand
const qrUrl = $('qrUrl'), qrCopy = $('qrCopy');
let qrCopyT = 0;
qrCopy.addEventListener('click', async () => {
  const text = qrUrl.textContent.trim();
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {}
  if (!ok) {
    const sel = getSelection(), r = document.createRange();
    r.selectNodeContents(qrUrl); sel.removeAllRanges(); sel.addRange(r);
    try { ok = document.execCommand('copy'); } catch (e) {}
  }
  qrCopy.textContent = ok ? 'Copied ✓' : 'Press Ctrl+C';
  qrCopy.classList.toggle('ok', ok);
  clearTimeout(qrCopyT);
  qrCopyT = setTimeout(() => { qrCopy.textContent = 'Copy link'; qrCopy.classList.remove('ok'); }, 1800);
});
// Escape closes the QR code first (capture phase, before the book's own Escape handling)
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !qrPop.hidden) { e.stopImmediatePropagation(); qrCloseIt(); }
}, true);

/* ---------- deep link: index.html#scheduling[/slide] opens straight away ---------- */
function fromHash() {
  let h = location.hash.slice(1);
  try { h = decodeURIComponent(h); } catch (e) {}
  const [id, slide] = h.split('/');
  const t = topics.find(x => x.id === id);
  if (t && !current) openBook(t, buttons[topics.indexOf(t)], false, slide);
  else if (!t && current && !busy) closeBook();
}
addEventListener('hashchange', fromHash);
fromHash();
// the viewer is shown now; if the hash was not a book, drop the cover at once (no fade)
viewer.style.transition = 'none';
document.documentElement.classList.remove('boot');
viewer.offsetWidth;
viewer.style.transition = '';

/* ---------- wall clock in the room ---------- */
(function clock() {
  const h = $('rmHour'), m = $('rmMin'), s = $('rmSec');
  if (!h) return;
  const tick = () => {
    const d = new Date(), sec = d.getSeconds(), min = d.getMinutes() + sec / 60;
    h.setAttribute('transform', `rotate(${(d.getHours() % 12 + min / 60) * 30} 50 50)`);
    m.setAttribute('transform', `rotate(${min * 6} 50 50)`);
    s.setAttribute('transform', `rotate(${sec * 6} 50 50)`);
  };
  tick();
  setInterval(tick, 1000);
})();
