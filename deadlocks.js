(() => {
/* ================= NAVIGATION ================= */
const slides = [...document.querySelectorAll('.slide')];
const names = slides.map(s => s.dataset.name);
const dots = document.getElementById('dots');
let cur = -1;
slides.forEach((s, i) => {
  const b = document.createElement('button');
  b.title = s.querySelector('h1,h2').textContent.replace(/\s+/g,' ').trim();
  b.onclick = () => go(i);
  dots.appendChild(b);
});
function go(i){
  i = Math.max(0, Math.min(slides.length - 1, i));
  if (i === cur) return;
  cur = i;
  slides.forEach((s, k) => s.classList.toggle('active', k === i));
  [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
  document.getElementById('prev').disabled = i === 0;
  document.getElementById('next').disabled = i === slides.length - 1;
  document.getElementById('counter').textContent = (i + 1) + ' / ' + slides.length;
  if (location.hash.slice(1) !== names[i]) { try { location.hash = names[i]; } catch(e){} }
  if (window.parent !== window) window.parent.postMessage({ type: 'slide', name: names[i] }, '*');   // tell the library menu
}
// the library menu can ask the miniature on the book's page to show a given slide
window.addEventListener('message', e => {
  if (e.data && e.data.type === 'goto') { const k = names.indexOf(e.data.name); if (k >= 0) go(k); }
});
// show the bottom nav bar only while the mouse is near the bottom edge
const navBar = document.querySelector('.nav');
const NAV_ZONE = 90;
document.addEventListener('mousemove', e => {
  navBar.classList.toggle('show', e.clientY > window.innerHeight - NAV_ZONE || navBar.contains(e.target));
});
document.documentElement.addEventListener('mouseleave', () => navBar.classList.remove('show'));
document.getElementById('prev').onclick = () => go(cur - 1);
document.getElementById('next').onclick = () => go(cur + 1);
window.addEventListener('hashchange', () => { const k = names.indexOf(location.hash.slice(1)); if (k >= 0) go(k); });
function onKey(key, e){
  if (key === 'Escape' && window.parent !== window) { window.parent.postMessage('close-book', '*'); return; }
  if (key === 'ArrowRight' || key === 'PageDown') go(cur + 1);
  else if (key === 'ArrowLeft' || key === 'PageUp') go(cur - 1);
  else if (key === ' ' && SPACE[names[cur]]) { if (e) e.preventDefault(); SPACE[names[cur]](); }
}
window.addEventListener('keydown', e => { if (e.target.tagName !== 'INPUT') onKey(e.key, e); });
window.addEventListener('message', e => { if (e.data && e.data.type === 'key') onKey(e.data.key); });

const svgNS = 'http://www.w3.org/2000/svg';
const COL = { A: '#0f9d8f', B: '#6f58e0', red: '#c4524a' };

/* ================= SLIDE: INTRO (gridlocked intersection) ================= */
const inSvg = document.getElementById('inSvg'), inGo = document.getElementById('inGo'), inCap = document.getElementById('inCap');
(function buildIntersection(){
  // car drawn pointing right (+x), centred on 0,0
  const car = (x, y, rot, color, dx, dy, lead) => `
    <g class="car${lead ? ' lead-car' : ''}" style="transform:translate(${dx}px,${dy}px)" data-dx="${dx}" data-dy="${dy}">
      <g transform="translate(${x} ${y}) rotate(${rot})">
        <rect class="body" x="-21" y="-12" width="42" height="24" rx="6" fill="${color}"/>
        <rect x="5" y="-9" width="7" height="18" rx="2" fill="#1a2233" opacity=".55"/>
        <rect x="-15" y="-9" width="5" height="18" rx="2" fill="#1a2233" opacity=".3"/>
      </g>
    </g>`;
  const D = 210;   // how far each car starts outside before driving in
  // the four lanes, in cycle order: eastbound → northbound → westbound → southbound → back
  const lanes = [
    { color: '#0f9d8f', rot: 0,   q: [155, 205], step: [-52, 0],  off: [-D, 0] },
    { color: '#6f58e0', rot: -90, q: [205, 205], step: [0, 52],   off: [0, D] },
    { color: '#d98200', rot: 180, q: [205, 155], step: [52, 0],   off: [D, 0] },
    { color: '#e0486a', rot: 90,  q: [155, 155], step: [0, -52],  off: [0, -D] },
  ];
  let cars = '';
  lanes.forEach(l => {
    for (let k = 2; k >= 0; k--) {   // queue behind the lead car
      cars += car(l.q[0] + l.step[0] * k, l.q[1] + l.step[1] * k, l.rot, l.color, l.off[0], l.off[1], k === 0);
    }
  });
  // the "waits for" cycle: arcs between the four lead cars, counter-clockwise on screen
  const R = 24, c = 180, pt = a => [c + R * Math.cos(a * Math.PI / 180), c + R * Math.sin(a * Math.PI / 180)];
  let arcs = '';
  [135, 45, -45, -135].forEach(a => {
    const [x1, y1] = pt(a - 18), [x2, y2] = pt(a - 72);
    arcs += `<path d="M${x1} ${y1} A${R} ${R} 0 0 0 ${x2} ${y2}" fill="none" stroke="#fff" stroke-width="7"/>
             <path d="M${x1} ${y1} A${R} ${R} 0 0 0 ${x2} ${y2}" fill="none" stroke="${COL.red}" stroke-width="3.2" marker-end="url(#inArr)"/>`;
  });
  inSvg.innerHTML = `
    <defs><marker id="inArr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${COL.red}"/></marker></defs>
    <rect x="0" y="0" width="360" height="360" fill="#eef1e8" rx="10"/>
    <rect x="0" y="128" width="360" height="104" fill="#d9d6cf"/>
    <rect x="128" y="0" width="104" height="360" fill="#d9d6cf"/>
    <path d="M0 180H118M242 180H360M180 0V118M180 242V360" stroke="#fff" stroke-width="2.5" stroke-dasharray="12 10"/>
    <path d="M118 128V232M242 128V232M128 118H232M128 242H232" stroke="#fff" stroke-width="4"/>
    ${cars}
    <g class="cyc">${arcs}<circle cx="180" cy="180" r="4" fill="${COL.red}"/></g>`;
})();
let inOn = false;
function inToggle(){
  inOn = !inOn;
  inSvg.querySelectorAll('.car').forEach(g => {
    g.style.transform = inOn ? 'none' : `translate(${g.dataset.dx}px,${g.dataset.dy}px)`;
  });
  inSvg.classList.toggle('go', inOn);
  inGo.textContent = inOn ? '↺ Reset' : '▶ Drive';
  inCap.innerHTML = inOn
    ? 'Each car waits for the car in front of it, which waits for the next one… and the last one waits for the first. <b>Nobody can ever move.</b>'
    : 'Every car enters the crossing at the same time…';
}
inGo.onclick = inToggle;

/* ================= C LISTINGS ================= */
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const C_KW = new Set(['return', 'for', 'if', 'while', 'else', 'void', 'int', 'long', 'double', 'char', 'const', 'struct', 'typedef', 'NULL']);
const C_TY = new Set(['pthread_t', 'pthread_mutex_t', 'account_t']);
// tiny C highlighter: comments, preprocessor, strings, numbers, keywords, types, calls
function hlC(line){
  if (/^\s*#/.test(line)) return `<span class="tk-pp">${esc(line)}</span>`;
  let out = '', m;
  const re = /(\/\/.*$)|("(?:[^"\\]|\\.)*")|(\b\d+\b)|([A-Za-z_]\w*)(\s*\()?|([^A-Za-z_\d"\/]+|\/)/g;
  while ((m = re.exec(line))){
    if (m[1]) out += `<span class="tk-cm">${esc(m[1])}</span>`;
    else if (m[2]) out += `<span class="tk-str">${esc(m[2])}</span>`;
    else if (m[3]) out += `<span class="tk-num">${m[3]}</span>`;
    else if (m[4]){
      const w = m[4], cls = C_KW.has(w) ? 'tk-kw' : C_TY.has(w) ? 'tk-ty' : m[5] ? 'tk-fn' : '';
      out += (cls ? `<span class="${cls}">${w}</span>` : w) + (m[5] ? esc(m[5]) : '');
    }
    else out += esc(m[6]);
  }
  return out;
}
// renders a listing; a line ending in //+ is marked as added, //! as a lock line (markers are not shown)
function renderCode(el, src){
  el.innerHTML = src.map((raw, i) => {
    const cls = raw.endsWith('//+') ? ' add' : raw.endsWith('//!') ? ' lk' : '';
    const l = raw.replace(/\s*\/\/[+!]$/, '');
    return `<div class="ln${cls}"><span class="no">${i + 1}</span><span>${hlC(l) || ' '}</span></div>`;
  }).join('');
}

renderCode(document.getElementById('ttCode'), `typedef struct {
  pthread_mutex_t lock;
  int balance;
} account_t;

void transfer(account_t *from, account_t *to, int amount) {
  pthread_mutex_lock(&from->lock);//!
  pthread_mutex_lock(&to->lock);//!
  from->balance -= amount;
  to->balance   += amount;
  pthread_mutex_unlock(&to->lock);
  pthread_mutex_unlock(&from->lock);
}

// thread A:  transfer(&alice, &bob, 50);
// thread B:  transfer(&bob, &alice, 20);`.split('\n'));

renderCode(document.getElementById('pvCode'), `typedef struct {
  int id;                  // alice = 1, bob = 2//+
  pthread_mutex_t lock;
  int balance;
} account_t;

void transfer(account_t *from, account_t *to, int amount) {
  account_t *first  = from->id < to->id ? from : to;//+
  account_t *second = from->id < to->id ? to : from;//+
  pthread_mutex_lock(&first->lock);//+
  pthread_mutex_lock(&second->lock);//+
  from->balance -= amount;
  to->balance   += amount;
  pthread_mutex_unlock(&second->lock);//+
  pthread_mutex_unlock(&first->lock);//+
}`.split('\n'));

/* ================= LOCK DEMO (shared by two-threads and prevention) ================= */
const LOCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><rect x="4" y="11" width="16" height="11" rx="2.5" fill="currentColor"/></svg>';
const LOCK_OPEN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V7a5 5 0 0 1 9.6-2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><rect x="4" y="11" width="16" height="11" rx="2.5" fill="currentColor"/></svg>';

const transferOps = (from, to, amt, first, second) => [
  { t: 'lock', m: first }, { t: 'lock', m: second },
  { t: 'move', from, to, amt },
  { t: 'unlock', m: second }, { t: 'unlock', m: first },
];
const opText = o => o.t === 'move' ? `${o.from} −${o.amt}, ${o.to} +${o.amt}` : `${o.t}(${o.m})`;

function lockDemo(root, cfg){
  const ids = Object.keys(cfg.threads);
  const thrHtml = id => {
    const t = cfg.threads[id];
    return `<div class="ld-thr" data-t="${id}" style="--c:${COL[id]}">
      <h5>Thread ${id}<span class="ld-st"></span></h5>
      <div class="ld-call">${t.call}</div>
      ${t.ops.map(o => `<div class="ld-op">${opText(o)}</div>`).join('')}
      <button class="btn go">Step ${id}</button>
    </div>`;
  };
  root.innerHTML = `
    <div class="ld-head"><h4>${cfg.title}</h4><div class="rc-btns"><button class="btn ld-reset">Reset</button></div></div>
    <div class="ld-stage">
      ${thrHtml(ids[0])}
      <div class="ld-mxs">${Object.keys(cfg.accounts).map(m => `
        <div class="ld-mx" data-m="${m}"><div class="ld-mx-n">${m}</div><span class="ld-ic"></span><div class="ld-mx-o"></div><div class="ld-mx-b">balance <b></b></div></div>`).join('')}
      </div>
      ${thrHtml(ids[1])}
    </div>
    <div class="ld-banner"></div>
    <div class="msg"></div>`;
  const q = s => root.querySelector(s);
  const msgEl = q('.msg'), banner = q('.ld-banner');
  let T, M, dead, nextAuto, flash;

  function reset(){
    T = {}; M = {};
    ids.forEach(id => T[id] = { pc: 0, wait: null });
    Object.entries(cfg.accounts).forEach(([m, bal]) => M[m] = { owner: null, bal });
    dead = false; nextAuto = 0; flash = [];
    render(cfg.intro);
  }
  const other = id => ids.find(k => k !== id);
  const done = id => T[id].pc >= cfg.threads[id].ops.length;
  const holds = id => Object.keys(M).filter(m => M[m].owner === id);

  function step(id){
    if (dead || done(id) || T[id].wait) return;
    const t = T[id], op = cfg.threads[id].ops[t.pc], o = other(id);
    let msg;
    flash = [];
    if (op.t === 'lock') {
      const m = M[op.m];
      if (m.owner === null) {
        m.owner = id; t.pc++;
        msg = `<b>${id}</b> locks <b>${op.m}</b>. Nobody else had it.`;
      } else {
        t.wait = op.m;
        msg = `<b>${id}</b> tries to lock <b>${op.m}</b>, but <b>${m.owner}</b> holds it, so ${id} goes to sleep`;
        msg += holds(id).length ? ` <b>while still holding ${holds(id).join(', ')}</b>.` : `, <b>holding nothing</b>. ${m.owner} can still finish.`;
      }
    } else if (op.t === 'move') {
      M[op.from].bal -= op.amt; M[op.to].bal += op.amt; t.pc++;
      flash = [op.from, op.to];
      msg = `<b>${id}</b> moves ${op.amt} from ${op.from} to ${op.to}. It holds both locks, so this is safe.`;
    } else {
      M[op.m].owner = null; t.pc++;
      msg = `<b>${id}</b> unlocks <b>${op.m}</b>.`;
      if (T[o].wait === op.m) {   // the sleeping thread wakes up and gets the lock
        M[op.m].owner = o; T[o].wait = null; T[o].pc++;
        msg += ` <b>${o}</b> was waiting for it: ${o} wakes up and now holds ${op.m}.`;
      }
    }
    if (ids.every(k => T[k].wait)) {
      dead = true;
      const [a, b] = ids;
      msg = `Both threads are asleep, and each one waits for a lock that only the other can release. Nobody will ever call <code>unlock</code>.`;
      banner.innerHTML = `💀 DEADLOCK: ${a} holds ${holds(a).join(', ')} and waits for ${T[a].wait}; ${b} holds ${holds(b).join(', ')} and waits for ${T[b].wait}.`;
    } else if (ids.every(done)) {
      msg = cfg.finished;
      banner.innerHTML = cfg.finBanner;
    }
    render(msg);
  }

  function render(msg){
    ids.forEach(id => {
      const el = q(`.ld-thr[data-t="${id}"]`), t = T[id];
      [...el.querySelectorAll('.ld-op')].forEach((op, k) => {
        op.className = 'ld-op' + (k < t.pc ? ' done' : k === t.pc ? (t.wait ? (dead ? ' dead' : ' wait') : ' cur') : '');
      });
      const st = el.querySelector('.ld-st');
      st.className = 'ld-st' + (dead ? ' dead' : t.wait ? ' wait' : done(id) ? ' done' : '');
      st.textContent = dead ? 'stuck forever' : t.wait ? 'asleep' : done(id) ? 'finished' : 'ready';
      el.querySelector('.btn').disabled = dead || done(id) || !!t.wait;
    });
    Object.entries(M).forEach(([m, s]) => {
      const el = q(`.ld-mx[data-m="${m}"]`);
      el.classList.toggle('held', !!s.owner);
      el.classList.toggle('cyc', dead);
      el.style.setProperty('--oc', s.owner ? COL[s.owner] : 'var(--line2)');
      el.querySelector('.ld-ic').innerHTML = s.owner ? LOCK_SVG : LOCK_OPEN_SVG;
      const waiter = ids.find(k => T[k].wait === m);
      el.querySelector('.ld-mx-o').innerHTML = (s.owner ? `held by <b>${s.owner}</b>` : 'free') + (waiter ? ` · ${waiter} waits` : '');
      const b = el.querySelector('.ld-mx-b b');
      b.textContent = s.bal;
      b.classList.toggle('flash', flash.includes(m));
    });
    root.classList.toggle('dead', dead);
    root.classList.toggle('fin', ids.every(done));
    banner.classList.toggle('ok', !dead);
    msgEl.innerHTML = msg;
  }

  // space key: alternate A, B, A, B… skipping threads that can't run; at the end start over
  function auto(){
    const runnable = ids.filter(k => !done(k) && !T[k].wait);
    if (dead || !runnable.length) { reset(); return; }
    let id = ids[nextAuto % ids.length];
    if (!runnable.includes(id)) id = runnable[0];
    nextAuto = ids.indexOf(id) + 1;
    step(id);
  }

  ids.forEach(id => q(`.ld-thr[data-t="${id}"] .btn`).onclick = () => step(id));
  q('.ld-reset').onclick = reset;
  reset();
  return { auto, reset };
}

const ACCOUNTS = { alice: 100, bob: 100 };
const ttDemo = lockDemo(document.getElementById('ttDemo'), {
  title: 'You pick the timing',
  accounts: ACCOUNTS,
  threads: {
    A: { call: 'transfer(&alice, &bob, 50)', ops: transferOps('alice', 'bob', 50, 'alice', 'bob') },
    B: { call: 'transfer(&bob, &alice, 20)', ops: transferOps('bob', 'alice', 20, 'bob', 'alice') },
  },
  intro: 'Press <b>Step A</b> and <b>Step B</b> in any order to choose which thread runs next. Try <b>A, B, A, B</b>.',
  finished: 'Both transfers finished. Run it again with a different order: the bug is still there, it just didn\'t show up this time.',
  finBanner: '✓ Both transfers finished: this time the timing was lucky.',
});
const pvDemo = lockDemo(document.getElementById('pvDemo'), {
  title: 'Same calls, fixed lock order',
  accounts: ACCOUNTS,
  threads: {
    A: { call: 'transfer(&alice, &bob, 50)', ops: transferOps('alice', 'bob', 50, 'alice', 'bob') },
    B: { call: 'transfer(&bob, &alice, 20)', ops: transferOps('bob', 'alice', 20, 'alice', 'bob') },
  },
  intro: 'Both threads now lock <b>alice first</b>, because alice has the lower id. Try any order you like: can you still make it deadlock?',
  finished: 'Both transfers finished. Whoever gets alice first runs to the end, and the other one waits while <b>holding nothing</b>.',
  finBanner: '✓ Both transfers finished. With a fixed lock order, no timing can deadlock.',
});

/* ================= RESOURCE-ALLOCATION GRAPHS (shared drawing) ================= */
// nodes: { kind: 'p' | 'r', x, y, inst?, cap?, capUp? }  — id like 'P1' / 'R2'
// edges: { from, to, label? }; a resource → process edge is "assigned", process → resource is "requested"
const RG_PR = 34, RG_RH = 48;   // circle radius, diamond half-diagonal
const sub = id => `${id[0]}<sub>${id.slice(1)}</sub>`;
function rgClip(n, tx, ty){
  const dx = tx - n.x, dy = ty - n.y, len = Math.hypot(dx, dy);
  const t = n.kind === 'p' ? (RG_PR + 3) / len : (RG_RH + 3) / (Math.abs(dx) + Math.abs(dy));
  return [n.x + dx * t, n.y + dy * t];
}
function drawGraph(svg, N, E){
  const vb = svg.viewBox.baseVal, cx = vb.width / 2, cy = vb.height / 2;
  let out = '';
  E.forEach((e, k) => {
    const a = N[e.from], b = N[e.to];
    const [x1, y1] = rgClip(a, b.x, b.y), [x2, y2] = rgClip(b, a.x, a.y);
    const ang = Math.atan2(y2 - y1, x2 - x1), A = 0.45, L = 13;
    const h1 = [x2 - L * Math.cos(ang - A), y2 - L * Math.sin(ang - A)], h2 = [x2 - L * Math.cos(ang + A), y2 - L * Math.sin(ang + A)];
    let lbl = '';
    if (e.label) {   // label beside the middle of the edge, on the side away from the centre
      let nx = -Math.sin(ang), ny = Math.cos(ang);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny; }
      const off = 52 * Math.abs(Math.sin(ang)) + 12 * Math.abs(Math.cos(ang)) + 6;   // clear the line for horizontal text
      lbl = `<text class="ed-lbl" x="${mx + nx * off}" y="${my + ny * off + 7}" text-anchor="middle">${e.label}</text>`;
    }
    out += `<g class="ed ${N[e.from].kind === 'r' ? 'as' : 'rq'}" data-k="${k}">
      <path d="M${x1} ${y1}L${x2} ${y2}M${h1[0]} ${h1[1]}L${x2} ${y2}L${h2[0]} ${h2[1]}"/>${lbl}</g>`;
  });
  Object.entries(N).forEach(([id, n]) => {
    const label = `<text class="nd-lbl" x="${n.x - 3}" y="${n.y + (n.kind === 'r' && n.inst ? RG_RH + 34 : 10)}" text-anchor="middle">${id[0]}<tspan dy="7">${id.slice(1)}</tspan></text>`;
    let body;
    if (n.kind === 'p') {
      body = `<circle cx="${n.x}" cy="${n.y}" r="${RG_PR}"/>${label}<text class="ok" x="${n.x}" y="${n.y - RG_PR - 10}" text-anchor="middle">✓</text><text class="no" x="${n.x}" y="${n.y - RG_PR - 10}" text-anchor="middle">✗</text>`;
    } else {
      const h = RG_RH, d = 9;
      const dots = ({ 1: [[0, 0]], 2: [[-d, 0], [d, 0]], 3: [[-d, d], [d, d], [0, -d]], 4: [[-d, -d], [d, -d], [-d, d], [d, d]] })[n.inst] || [];
      body = `<path d="M${n.x} ${n.y - h}L${n.x + h} ${n.y}L${n.x} ${n.y + h}L${n.x - h} ${n.y}z"/>` +
        dots.map(([dx, dy]) => `<circle cx="${n.x + dx}" cy="${n.y + dy}" r="5.5" fill="#111"/>`).join('') + label +
        (n.inst ? `<text class="nd-free" x="${n.x}" y="${n.y + RG_RH + 56}" text-anchor="middle"></text>` : '');
    }
    const R = n.kind === 'p' ? RG_PR : RG_RH;
    if (n.cap) body += n.capSide   // beside the node (left / right) or above / below it
      ? `<text class="nd-cap" x="${n.x + (n.capSide === 'left' ? -R - 8 : R + 8)}" y="${n.y + 5}" text-anchor="${n.capSide === 'left' ? 'end' : 'start'}">${n.cap}</text>`
      : `<text class="nd-cap" x="${n.x}" y="${n.capUp ? n.y - R - 10 : n.y + R + 22}" text-anchor="middle">${n.cap}</text>`;
    out += `<g class="nd nd-${n.kind}" data-n="${id}">${body}</g>`;
  });
  svg.innerHTML = out;
  return { edges: [...svg.querySelectorAll('.ed')], node: id => svg.querySelector(`.nd[data-n="${id}"]`) };
}

/* ================= SLIDE: RESOURCE-ALLOCATION GRAPH ================= */
const rgMsg = document.getElementById('rgMsg');
const RG_N = {
  P1: { kind: 'p', x: 360, y: 64,  cap: 'thread A', capUp: true },
  P2: { kind: 'p', x: 360, y: 274, cap: 'thread B' },
  R2: { kind: 'r', x: 150, y: 169, cap: 'alice.lock', capSide: 'left' },
  R1: { kind: 'r', x: 570, y: 169, cap: 'bob.lock', capSide: 'right' },
};
const RG_E = [   // in the order they appear
  { from: 'R2', to: 'P1', label: 'assigned',  msg: `${sub('P1')} (thread A) locks ${sub('R2')} (alice): a green <b>assigned</b> arrow from the resource to the process.` },
  { from: 'R1', to: 'P2', label: 'assigned',  msg: `${sub('P2')} (thread B) locks ${sub('R1')} (bob). Still no problem.` },
  { from: 'P1', to: 'R1', label: 'requested', msg: `${sub('P1')} wants ${sub('R1')}, but ${sub('P2')} holds it: a red <b>requested</b> arrow. No cycle yet, ${sub('P2')} could still finish and release ${sub('R1')}.` },
  { from: 'P2', to: 'R2', label: 'requested', msg: `${sub('P2')} wants ${sub('R2')}, held by ${sub('P1')}. Follow the arrows: P<sub>1</sub> → R<sub>1</sub> → P<sub>2</sub> → R<sub>2</sub> → P<sub>1</sub>. <b>A cycle, so this is a deadlock.</b>` },
];
const rg = drawGraph(document.getElementById('rgSvg'), RG_N, RG_E);
let rgAt = 0;
function rgRender(){
  const cyc = rgAt === RG_E.length;
  rg.edges.forEach((g, k) => { g.classList.toggle('off', k >= rgAt); g.classList.toggle('cyc', cyc); });
  Object.keys(RG_N).forEach(id => rg.node(id).classList.toggle('cyc', cyc));
  rgMsg.innerHTML = rgAt ? RG_E[rgAt - 1].msg : 'Two processes, two resources, nothing locked yet. Press <b>Step</b> to replay the unlucky timing from <code>transfer()</code>.';
  document.getElementById('rgStep').textContent = cyc ? '↺ Again' : 'Step ›';
}
function rgStep(){ rgAt = rgAt >= RG_E.length ? 0 : rgAt + 1; rgRender(); }
document.getElementById('rgStep').onclick = rgStep;
document.getElementById('rgReset').onclick = () => { rgAt = 0; rgRender(); };
rgRender();

/* ================= SLIDE: BIGGER GRAPH (several instances, graph reduction) ================= */
const RM_N = {
  P1: { kind: 'p', x: 80,  y: 190 },
  R1: { kind: 'r', x: 260, y: 78,  inst: 1 },
  R2: { kind: 'r', x: 260, y: 268, inst: 2 },
  P2: { kind: 'p', x: 440, y: 190 },
  R3: { kind: 'r', x: 620, y: 78,  inst: 1 },
  R4: { kind: 'r', x: 620, y: 268, inst: 4 },
  P3: { kind: 'p', x: 790, y: 190 },
};
const RM_E = [
  { from: 'P1', to: 'R1', label: 'requested' },
  { from: 'R2', to: 'P1', label: 'assigned' },
  { from: 'R1', to: 'P2' },
  { from: 'R2', to: 'P2' },
  { from: 'P2', to: 'R3' },
  { from: 'R3', to: 'P3' },
  { from: 'P3', to: 'R2', sc: 1 },   // only in scenario 2
];
const RM_P = ['P1', 'P2', 'P3'];
const rm = drawGraph(document.getElementById('rmSvg'), RM_N, RM_E);
const rmMsg = document.getElementById('rmMsg'), rmTbl = document.getElementById('rmTbl'), rmStepBtn = document.getElementById('rmStep');
let rmSc = 0, rmDone, rmDead, rmOrder, rmChecked;   // rmChecked: processes found blocked, one per step
const rmEdges = () => RM_E.filter(e => !e.sc || e.sc === rmSc);
const rmHolds = p => rmEdges().filter(e => e.to === p).map(e => e.from);
const rmWants = p => rmEdges().filter(e => e.from === p).map(e => e.to);
function rmFree(){   // free instances = total − assigned to processes that haven't finished yet
  const f = {};
  Object.entries(RM_N).forEach(([id, n]) => { if (n.kind === 'r') f[id] = n.inst; });
  rmEdges().forEach(e => { if (RM_N[e.from].kind === 'r' && !rmDone.has(e.to)) f[e.from]--; });
  return f;
}
const list = ids => ids.length ? ids.map(sub).join(', ') : '—';
function rmReset(){
  rmDone = new Set(); rmDead = false; rmOrder = []; rmChecked = [];
  rmRender(rmSc
    ? `Now there are <b>two cycles</b>: P<sub>1</sub> → R<sub>1</sub> → P<sub>2</sub> → R<sub>3</sub> → P<sub>3</sub> → R<sub>2</sub> → P<sub>1</sub>, and P<sub>2</sub> → R<sub>3</sub> → P<sub>3</sub> → R<sub>2</sub> → P<sub>2</sub>. But ${sub('R2')} has 2 instances, so a cycle alone proves nothing. Press <b>Reduce</b>.`
    : `There is no cycle here. Let's still check it the general way: press <b>Reduce</b>.`);
}
function rmStep(){
  if (rmDead || rmDone.size === RM_P.length) { rmReset(); return; }
  const free = rmFree();
  const p = RM_P.find(p => !rmDone.has(p) && rmWants(p).every(r => free[r] > 0));
  if (!p) {   // nobody can finish: go through the processes one by one, then declare the deadlock
    const left = RM_P.filter(p => !rmDone.has(p));
    const q = left[rmChecked.length];
    if (q) {
      rmChecked.push(q);
      const r = rmWants(q).find(r => free[r] === 0);
      const holders = rmEdges().filter(e => e.from === r && !rmDone.has(e.to)).map(e => e.to);
      let msg = `Check ${sub(q)}: it waits for ${sub(r)}, but ${RM_N[r].inst === 1 ? 'its only instance is' : `all ${RM_N[r].inst} instances are`} taken (held by ${list(holders)}). ${sub(q)} <b>can't finish</b> for now.`;
      msg += rmChecked.length === left.length ? ' That was the last process.' : ' Next one.';
      rmRender(msg);
      return;
    }
    rmDead = true;
    rmRender(`None of ${list(left)} can finish, so none of them will ever release anything, and nobody else is left to help. They wait for each other forever: <b>deadlock.</b>`);
    return;
  }
  const wants = rmWants(p), held = rmHolds(p);
  rmDone.add(p); rmOrder.push(p);
  let msg = `${sub(p)} ${wants.length ? `can get ${list(wants)} (a free instance is there)` : 'requests nothing'}, so it can run to the end. Then it releases ${list([...new Set([...held, ...wants])])}.`;
  if (rmDone.size === RM_P.length) msg = `Every process could finish, in the order ${rmOrder.map(sub).join(' → ')}. <b>No deadlock.</b>`;
  rmRender(msg);
}
function rmRender(msg){
  const free = rmFree(), on = rmEdges();
  rm.edges.forEach((g, k) => {
    const e = RM_E[k], p = RM_N[e.from].kind === 'p' ? e.from : e.to;
    g.classList.toggle('off', !on.includes(e));
    g.classList.toggle('gone', on.includes(e) && rmDone.has(p));
    g.classList.toggle('cyc', on.includes(e) && rmDead && !rmDone.has(p));
    g.classList.toggle('chk', on.includes(e) && !rmDead && rmChecked.includes(e.from));   // the request it is stuck on
  });
  Object.keys(RM_N).forEach(id => {
    const g = rm.node(id);
    g.classList.toggle('gone', rmDone.has(id));
    g.classList.toggle('cyc', rmDead && RM_P.includes(id) && !rmDone.has(id));
    g.classList.toggle('chk', !rmDead && rmChecked.includes(id));
    g.classList.toggle('now', !rmDead && rmChecked[rmChecked.length - 1] === id);
    const f = g.querySelector('.nd-free');
    if (f) { f.textContent = `free ${free[id]} / ${RM_N[id].inst}`; f.classList.toggle('zero', free[id] === 0); }
  });
  rmTbl.innerHTML = RM_P.map(p => {
    const cls = rmDone.has(p) ? ' gone' : rmDead || rmChecked.includes(p) ? ' stuck' : '';
    return `<div class="p${cls}">${sub(p)}</div><div class="${cls}">${list(rmHolds(p))}</div><div class="${cls}">${list(rmWants(p))}</div>`;
  }).join('');
  rmMsg.innerHTML = msg;
  rmStepBtn.textContent = rmDead || rmDone.size === RM_P.length ? '↺ Again' : 'Reduce ›';
}
document.querySelectorAll('[data-name="rag-multi"] .seg button').forEach(b => b.onclick = () => {
  rmSc = +b.dataset.sc;
  document.querySelectorAll('[data-name="rag-multi"] .seg button').forEach(x => x.classList.toggle('on', x === b));
  rmReset();
});
rmStepBtn.onclick = rmStep;
document.getElementById('rmReset').onclick = rmReset;
rmReset();

/* ================= SLIDE: AVOIDANCE (banker's example) ================= */
const bkBtn = document.getElementById('bkBtn');
let bkAsked = false;
function bkRender(){
  const has1 = bkAsked ? 4 : 3, free = 10 - has1 - 2 - 2;
  document.getElementById('bkHas1').textContent = has1;
  document.getElementById('bkNeed1').textContent = 9 - has1;
  document.getElementById('bkFree').textContent = free;
  ['bkHas1', 'bkNeed1', 'bkFree'].forEach(id => document.getElementById(id).classList.toggle('chg', bkAsked));
  const P = n => `P<sub>${n}</sub>`;
  document.getElementById('bkRun').innerHTML = bkAsked
    ? `<div class="y"><i>✓</i><span>${P(2)} needs 2, 2 are free → finishes, gives back 4 → <b>4 free</b></span></div>
       <div class="n"><i>✗</i><span>${P(1)} needs 5, ${P(3)} needs 5, only 4 are free → <b>stuck</b></span></div>`
    : `<div class="y"><i>✓</i><span>${P(2)} needs 2, 3 are free → finishes, gives back 4 → <b>5 free</b></span></div>
       <div class="y"><i>✓</i><span>${P(3)} needs 5, 5 are free → finishes, gives back 7 → <b>7 free</b></span></div>
       <div class="y"><i>✓</i><span>${P(1)} needs 6, 7 are free → finishes</span></div>`;
  const v = document.getElementById('bkVerdict');
  v.classList.toggle('bad', bkAsked);
  v.innerHTML = bkAsked
    ? `✗ Unsafe: no order lets everyone finish. The request is refused and ${P(1)} has to wait.`
    : `✓ Safe: the order ${P(2)} → ${P(3)} → ${P(1)} lets everyone finish.`;
  bkBtn.textContent = bkAsked ? '↺ Back' : 'P₁ asks for 1 more ›';
}
function bkToggle(){ bkAsked = !bkAsked; bkRender(); }
bkBtn.onclick = bkToggle;
bkRender();

/* ================= SPACE KEY PER SLIDE ================= */
const SPACE = {
  'intro': inToggle,
  'two-threads': () => ttDemo.auto(),
  'rag': rgStep,
  'rag-multi': rmStep,
  'prevention': () => pvDemo.auto(),
  'avoidance': bkToggle,
};

/* ================= START ================= */
const k0 = names.indexOf(location.hash.slice(1));
go(k0 >= 0 ? k0 : 0);
})();
