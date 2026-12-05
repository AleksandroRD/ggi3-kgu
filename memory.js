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

/* ================= MEMORY MODEL (shared by the fit slides) ================= */
// 64 KiB, three blocks already in use: the lecture's picture (gaps of 8, 16, 16 and 4 KiB)
const TOTAL = 64;
const PRE = [{ s: 8, n: 4 }, { s: 28, n: 12 }, { s: 56, n: 4 }];
const S = {
  worst: { name: 'Worst Fit', col: 'var(--c-worst)' },
  best:  { name: 'Best Fit',  col: 'var(--c-best)' },
  first: { name: 'First Fit', col: 'var(--c-first)' },
  next:  { name: 'Next Fit',  col: 'var(--c-next)' },
};
const ORDER = ['worst', 'best', 'first', 'next'];   // the lecture's order
const pct = v => (v / TOTAL * 100) + '%';
const sn = k => `<span class="sn" style="--c:${S[k].col}">${S[k].name}</span>`;
const kib = h => `${h.n} KiB (at ${h.s})`;

// free gaps between the pre-used blocks and the blocks of one row, sorted by address
function holesOf(blocks){
  const b = [...PRE, ...blocks].sort((x, y) => x.s - y.s), h = [];
  let p = 0;
  b.forEach(x => { if (x.s > p) h.push({ s: p, n: x.s - p }); p = Math.max(p, x.s + x.n); });
  if (p < TOTAL) h.push({ s: p, n: TOTAL - p });
  return h;
}
// the gap each strategy picks among the gaps that fit (ties: the lower address)
function choose(key, fits, ptr){
  if (!fits.length) return null;
  if (key === 'first') return fits[0];
  if (key === 'best')  return fits.reduce((a, h) => h.n < a.n ? h : a);
  if (key === 'worst') return fits.reduce((a, h) => h.n > a.n ? h : a);
  return fits.find(h => h.s >= ptr) || fits[0];   // next: continue at the pointer, wrap around
}
const newRow = () => ({ blocks: [], ptr: 0, fails: [] });
function allocRow(key, row, size, id){
  const hs = holesOf(row.blocks), fits = hs.filter(h => h.n >= size), prevPtr = row.ptr;
  const h = choose(key, fits, row.ptr);
  if (!h) { row.fails.push({ id, size }); return { ok: false, hs, fits, size }; }
  const b = { s: h.s, n: size, id };
  row.blocks.push(b);
  row.ptr = h.s + size;
  return { ok: true, h, b, hs, fits, prevPtr, size };
}

// one row: name | memory bar | info
function laneHTML(o){
  let bar = PRE.map(b => `<div class="blk pre" style="left:${pct(b.s)};width:${pct(b.n)}"></div>`).join('');
  (o.blocks || []).forEach(b => {
    bar += `<div class="blk al${b.id === o.fresh ? ' new' : ''}" data-id="${b.id}" title="#${b.id}: ${b.n} KiB at ${b.s}" style="left:${pct(b.s)};width:${pct(b.n)}">${b.n}</div>`;
  });
  if (o.ghost) bar += `<div class="blk ghost" style="left:${pct(o.ghost.s)};width:${pct(o.ghost.n)}">${o.ghost.n}</div>`;
  if (o.holeLabels) holesOf(o.blocks || []).forEach(h => bar += `<span class="hole-l" style="left:${pct(h.s + h.n / 2)}">${h.n} KiB</span>`);
  if (o.ptr != null) bar += `<div class="ptr" style="left:${pct(o.ptr)}" title="Next Fit continues here"></div>`;
  return `<div class="lane" style="--c:${o.col || 'var(--text)'}"><div class="lane-n">${o.name}</div><div class="mb">${bar}</div><div class="lane-i">${o.info || ''}</div></div>`;
}
const scaleHTML = () => `<div class="lane scale"><div></div><div class="mb">${[0, 16, 32, 48, 64].map(v => `<span class="tick" style="left:${pct(v)}">${v}</span>`).join('')}</div><div class="lane-i">KiB</div></div>`;
const holeList = blocks => holesOf(blocks).map(h => `<b>${h.n}</b>`).join(', ');

/* ================= SLIDE: INTRO ================= */
const inLanes = document.getElementById('inLanes'), inCap = document.getElementById('inCap');
const IN_CAP = {
  3:  'Fits everywhere. First and Next Fit take the first gap (at 0). Best Fit takes the tightest one, the <b>4 KiB gap</b> at the end. Worst Fit takes a <b>16 KiB gap</b>.',
  6:  'The 4 KiB gap is now too small. First, Next and Best Fit all take the 8 KiB gap at 0. Worst Fit still goes for the biggest gap.',
  12: 'Only the two 16 KiB gaps fit, so all four strategies end up in the same place.',
  18: '<b>44 KiB are free in total</b>, but no single gap has 18 KiB, so the request fails for every strategy. That is <b>external fragmentation</b>.',
};
const IN_SIZES = [3, 6, 12, 18];
let inSize = 6;
function inRender(){
  let html = laneHTML({ name: 'Memory', blocks: [], holeLabels: true });
  ORDER.forEach(k => {
    const r = allocRow(k, newRow(), inSize, 1);
    html += laneHTML({ name: S[k].name, col: S[k].col, ghost: r.ok ? r.b : null,
      info: r.ok ? `at <b>${r.h.s}</b>` : '<span class="fail">✗ no gap</span>' });
  });
  inLanes.innerHTML = html;
  inCap.innerHTML = `<b>${inSize} KiB</b>: ` + IN_CAP[inSize];
  document.querySelectorAll('#inSeg button').forEach(b => b.classList.toggle('on', +b.dataset.n === inSize));
}
document.querySelectorAll('#inSeg button').forEach(b => b.onclick = () => { inSize = +b.dataset.n; inRender(); });
function inNext(){ inSize = IN_SIZES[(IN_SIZES.indexOf(inSize) + 1) % IN_SIZES.length]; inRender(); }
inRender();

/* ================= SLIDE: BUMP ALLOCATOR (64 KiB) ================= */
const bmBar = document.getElementById('bmBar'), bmIn = document.getElementById('bmIn'), bmMsg = document.getElementById('bmMsg');
let bmBlocks, bmTop, bmId, bmFresh;
function bmRender(msg){
  bmBar.innerHTML = bmBlocks.map(b => `<div class="blk ${b.dead ? 'bm-dead' : 'al'}${b.id === bmFresh ? ' new' : ''}" data-id="${b.id}" style="left:${pct(b.s)};width:${pct(b.n)}" title="${b.n} KiB at ${b.s}${b.dead ? ': freed, but lost until reset()' : ': click to free'}">${b.n}</div>`).join('')
    + `<div class="bm-top" style="left:${pct(bmTop)}"><span>top</span></div>`;
  const dead = bmBlocks.filter(b => b.dead).reduce((a, b) => a + b.n, 0);
  document.getElementById('bmStats').innerHTML = `
    <div><span>in use</span><b>${bmTop - dead} KiB</b></div>
    <div class="${dead ? 'warn' : ''}"><span>freed, but lost</span><b>${dead} KiB</b></div>
    <div><span>can still be allocated</span><b>${TOTAL - bmTop} KiB</b></div>`;
  bmMsg.innerHTML = msg;
}
function bmReset(){
  bmBlocks = []; bmTop = 0; bmId = 0; bmFresh = null;
  bmRender('<code>top</code> = 0, everything is free. Allocate a few blocks, then <b>click a block</b> to free it.');
}
function bmAlloc(n){
  bmFresh = null;
  if (bmTop + n > TOTAL) {
    const dead = bmBlocks.filter(b => b.dead).reduce((a, b) => a + b.n, 0);
    return `<code>alloc(${n})</code>: only <b>${TOTAL - bmTop} KiB</b> are left after <code>top</code>, so it <b style="color:var(--red)">fails</b>` +
      (dead ? `, although ${dead} KiB were freed. The bump allocator never looks back: only <code>reset()</code> gets them back.` : '.');
  }
  const b = { id: ++bmId, s: bmTop, n, dead: false };
  bmBlocks.push(b); bmTop += n; bmFresh = b.id;
  return `<code>alloc(${n})</code> returns address <b>${b.s}</b>, and <code>top</code> moves from ${b.s} to <b>${bmTop}</b>. No search at all.`;
}
document.getElementById('bmForm').onsubmit = e => {
  e.preventDefault();
  const n = Math.round(+bmIn.value);
  if (!(n >= 1)) { bmMsg.innerHTML = 'Please enter a size of at least 1 KiB.'; return; }
  bmRender(bmAlloc(n)); bmIn.select();
};
bmBar.addEventListener('click', e => {
  const el = e.target.closest('.blk.al'); if (!el) return;
  const b = bmBlocks.find(x => x.id === +el.dataset.id);
  b.dead = true; bmFresh = null;
  bmRender(`Freed the <b>${b.n} KiB</b> block at ${b.s}. The allocator only knows <code>top</code>, so this space <b>cannot be reused</b> until <code>reset()</code> frees everything at once.`);
});
document.getElementById('bmReset').onclick = () => { bmReset(); bmMsg.innerHTML = '<code>reset()</code>: <code>top</code> goes back to 0, and all 64 KiB are free again in one step.'; };
bmReset();

/* ================= SLIDE: FRAGMENTATION (32 KiB, 12 KiB free in three gaps, request 10 KiB) ================= */
const FG_TOTAL = 32, FG_REQ = 10;
const FG_BLOCKS = [{ n: 'A', s: 6, a: 0, c: 0 }, { n: 'B', s: 7, a: 10, c: 6 }, { n: 'C', s: 7, a: 21, c: 13 }];   // a: scattered, c: compacted
const fgBar = document.getElementById('fgBar'), fgReq = document.getElementById('fgReq'), fgBtn = document.getElementById('fgBtn');
const pc = v => v / FG_TOTAL * 100 + '%';
fgBar.innerHTML = FG_BLOCKS.map(b => `<div class="b" style="width:${pc(b.s)}">${b.n} · ${b.s}</div>`).join('')
  + [0, 1, 2].map(() => '<span class="g"></span>').join('');
fgReq.innerHTML = `<div class="q" style="width:${pc(FG_REQ)}">${FG_REQ} KiB</div>`;
let fgDone = false;
function fgRender(){
  const bs = fgBar.querySelectorAll('.b'), gs = fgBar.querySelectorAll('.g'), q = fgReq.firstChild;
  FG_BLOCKS.forEach((b, i) => bs[i].style.left = pc(fgDone ? b.c : b.a));
  // the gaps after each block
  const ends = FG_BLOCKS.map(b => (fgDone ? b.c : b.a) + b.s);
  const starts = [...FG_BLOCKS.slice(1).map(b => fgDone ? b.c : b.a), FG_TOTAL];
  gs.forEach((g, i) => {
    const len = starts[i] - ends[i];
    g.style.left = pc(ends[i] + len / 2);
    g.style.opacity = len ? 1 : 0;
    g.textContent = len ? len + ' KiB' : '';
  });
  q.className = 'q ' + (fgDone ? 'ok' : 'no');
  q.style.left = pc(fgDone ? 20 : 11);
  document.getElementById('fgCap').innerHTML = fgDone
    ? 'After compaction the 12 KiB form <b>one gap</b>, and the 10 KiB request fits.'
    : '<b>12 KiB</b> are free, but the largest gap is 4 KiB: the <b>10 KiB</b> request fails.';
  fgBtn.textContent = fgDone ? '↺ Undo' : 'Compact ›';
}
function fgStep(){ fgDone = !fgDone; fgRender(); }
fgBtn.onclick = fgStep;
fgRender();

/* ================= SLIDE: EXAMPLE (lecture: 3, 5, 11, 2, 9 KiB) ================= */
const EX_REQ = [3, 5, 11, 2, 9];
const exLanes = document.getElementById('exLanes'), exMsg = document.getElementById('exMsg'), exStepBtn = document.getElementById('exStep');
document.getElementById('exChips').innerHTML = EX_REQ.map(n => `<span class="rq">${n}</span>`).join('');
const exChips = [...document.querySelectorAll('#exChips .rq')];

function whyText(k, r){
  const list = hs => hs.map(kib).join(', ');
  if (k === 'first') return `the first gap from the left that fits is ${kib(r.h)}`;
  if (k === 'best')  return `gaps that fit: ${list(r.fits)}. The smallest is ${kib(r.h)}`;
  if (k === 'worst') {
    const tie = r.hs.filter(h => h.n === r.h.n).length > 1;
    return `gaps: ${list(r.hs)}. The largest is ${kib(r.h)}${tie ? ', the first of the equally big ones' : ''}`;
  }
  const wrapped = r.h.s < r.prevPtr;
  return `the search starts where the last block ended, at <b>${r.prevPtr}</b>. ${wrapped ? 'Nothing fits up to the end, so it wraps around: ' : 'The next gap that fits is '}${kib(r.h)}`;
}

// all 20 steps, row by row like the lecture
const EX_STEPS = [];
ORDER.forEach(k => {
  const row = newRow();
  EX_REQ.forEach((size, i) => {
    const r = allocRow(k, row, size, i + 1);
    EX_STEPS.push({ k, i, b: r.b, ptr: row.ptr,
      msg: `${sn(k)}, <b>${size} KiB</b>: ${whyText(k, r)}. ${r.h.n - size ? `<b>${r.h.n - size} KiB</b> of that gap stay free.` : 'The gap is filled exactly.'}` });
  });
});
let exAt = 0;
function exRender(){
  let html = scaleHTML();
  ORDER.forEach(k => {
    const done = EX_STEPS.slice(0, exAt).filter(s => s.k === k);
    const blocks = done.map(s => s.b);
    const last = EX_STEPS[exAt - 1];
    html += laneHTML({ name: S[k].name, col: S[k].col, blocks,
      fresh: last && last.k === k ? last.b.id : null,
      ptr: k === 'next' && done.length ? done[done.length - 1].ptr : null,
      info: done.length === EX_REQ.length ? `gaps left: ${holeList(blocks)} KiB` : '' });
  });
  exLanes.innerHTML = html;
  const st = EX_STEPS[exAt - 1];
  exChips.forEach((c, i) => {
    c.classList.toggle('cur', !!st && st.i === i && exAt < EX_STEPS.length);
    c.classList.toggle('done', !!st && i < st.i);
  });
  if (!exAt) exMsg.innerHTML = 'Press <b>Step</b>. We go row by row, as in the lecture: first all requests with Worst Fit, then Best Fit, First Fit and Next Fit. The ▼ marks where Next Fit will continue its search.';
  else if (exAt === EX_STEPS.length) exMsg.innerHTML = `${st.msg}<br>Done. ${sn('best')} left gaps of <b>1, 5, 7, 1</b> KiB: many tiny ones. ${sn('worst')} left <b>8, 2, 4</b>: the leftovers stayed bigger. ${sn('next')} ended up exactly like First Fit, because its search never had to wrap around.`;
  else exMsg.innerHTML = st.msg;
  exStepBtn.textContent = exAt === EX_STEPS.length ? '↺ Again' : 'Step ›';
}
function exStep(){ exAt = exAt >= EX_STEPS.length ? 0 : exAt + 1; exRender(); }
exStepBtn.onclick = exStep;
document.getElementById('exReset').onclick = () => { exAt = 0; exRender(); };
exRender();

/* ================= SLIDE: PLAYGROUND ================= */
const pgLanes = document.getElementById('pgLanes'), pgMsg = document.getElementById('pgMsg'), pgIn = document.getElementById('pgIn');
let pg, pgId, pgFresh;
function pgReset(msg){
  pg = {}; ORDER.forEach(k => pg[k] = newRow());
  pgId = 0; pgFresh = null;
  pgRender(msg || 'Empty start: the same 64 KiB as before. Allocate something, or pick a preset.');
}
function pgAlloc(size){
  const id = ++pgId;
  pgFresh = id;
  const parts = ORDER.map(k => {
    const r = allocRow(k, pg[k], size, id);
    if (r.ok) return `${sn(k)} at <b>${r.b.s}</b>`;
    const free = r.hs.reduce((a, h) => a + h.n, 0);
    return `${sn(k)} <b style="color:var(--red)">fails</b>${free >= size ? ` (although ${free} KiB are free)` : ''}`;
  });
  return `Request #${id}, <b>${size} KiB</b>: ` + parts.join(' · ');
}
function pgRender(msg){
  let html = scaleHTML();
  ORDER.forEach(k => {
    const row = pg[k], hs = holesOf(row.blocks);
    const free = hs.reduce((a, h) => a + h.n, 0), big = hs.reduce((a, h) => Math.max(a, h.n), 0);
    let info = `free <b>${free}</b> · largest gap <b>${big}</b><br>${hs.length} gap${hs.length === 1 ? '' : 's'}`;
    if (row.fails.length) info += ` · <span class="fail">✗ ${row.fails.map(f => `<b>${f.size}</b>`).join(', ')}</span>`;
    html += laneHTML({ name: S[k].name, col: S[k].col, blocks: row.blocks, fresh: pgFresh, info,
      ptr: k === 'next' ? row.ptr : null });
  });
  pgLanes.innerHTML = html;
  pgLanes.classList.add('clickable');
  pgMsg.innerHTML = msg;
}
document.getElementById('pgForm').onsubmit = e => {
  e.preventDefault();
  const n = Math.round(+pgIn.value);
  if (!(n >= 1 && n <= TOTAL)) { pgMsg.innerHTML = `Please enter a size between 1 and ${TOTAL} KiB.`; return; }
  pgRender(pgAlloc(n));
  pgIn.select();
};
pgLanes.addEventListener('click', e => {
  const el = e.target.closest('.blk.al');
  if (!el) return;
  const id = +el.dataset.id;
  let size = 0;
  ORDER.forEach(k => { const b = pg[k].blocks.find(b => b.id === id); if (b) size = b.n; pg[k].blocks = pg[k].blocks.filter(b => b.id !== id); });
  pgFresh = null;
  pgRender(`Freed request #${id} (<b>${size} KiB</b>) in every row. Its space joins the free neighbours on both sides into one bigger gap.`);
});
const PG_NOTE = {
  '3 5 11 2 9': 'The same sequence as on the previous slide.',
  '3 3 16': `${sn('worst')} cut <b>both</b> 16 KiB gaps down to 13, so the 16 KiB request has nowhere to go. The other strategies kept one 16 KiB gap untouched.`,
  '3 5 11 2 9 8': `After the lecture sequence, only ${sn('worst')} still has an 8 KiB gap (the one at the start it never touched). The tiny leftovers of the others are useless now.`,
};
document.querySelectorAll('[data-pre]').forEach(b => b.onclick = () => {
  pgReset();
  let last = '';
  b.dataset.pre.split(' ').forEach(n => last = pgAlloc(+n));
  pgRender(`${last}<br>${PG_NOTE[b.dataset.pre]}`);
});
document.getElementById('pgReset').onclick = () => pgReset();
pgReset();

/* ================= SLIDE: REAL SYSTEMS (bitmap size) ================= */
const RS_BITS = '11100011111001100001111110001110';
document.getElementById('rsMem').innerHTML = [...RS_BITS].map(b => `<i class="${b === '1' ? 'u' : ''}"></i>`).join('');
document.getElementById('rsBmp').innerHTML = [...RS_BITS].map(b => `<i>${b}</i>`).join('');
const RS_UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'];
const pow2 = e => `${2 ** (e % 10)} ${RS_UNITS[Math.floor(e / 10)]}`;
function rsTime(sec){
  if (sec < 1e-3) return (sec * 1e6).toFixed(0) + ' µs';
  if (sec < 1) return (sec * 1e3).toFixed(0) + ' ms';
  if (sec < 120) return sec.toFixed(1) + ' s';
  if (sec < 7200) return (sec / 60).toFixed(0) + ' min';
  if (sec < 172800) return (sec / 3600).toFixed(0) + ' hours';
  if (sec < 3.2e7 * 2) return (sec / 86400).toFixed(0) + ' days';
  return (sec / 3.156e7).toFixed(0) + ' years';
}
const big = n => n >= 1e15 ? (() => { const e = Math.floor(Math.log10(n)); return `${(n / 10 ** e).toFixed(1)} × 10<sup>${e}</sup>`; })() : n >= 1e12 ? (n / 1e12).toFixed(1) + ' trillion' : n >= 1e9 ? (n / 1e9).toFixed(1) + ' billion' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' million' : n.toLocaleString('en');
let rsAs = 48, rsU = 12;
function rsRender(){
  const unitsE = rsAs - rsU, bytesE = unitsE - 3, bytes = 2 ** bytesE;
  document.getElementById('rsOut').innerHTML = `
    <div><span>memory</span><b>2<sup>${rsAs}</sup> B = ${pow2(rsAs)}</b></div>
    <div><span>units (bits)</span><b>2<sup>${unitsE}</sup> ≈ ${big(2 ** unitsE)}</b></div>
    <div class="rs-big"><span>bitmap</span><b>${pow2(bytesE)}</b></div>
    <div><span>share of memory</span><b>1 / ${(8 * 2 ** rsU).toLocaleString('en')}</b></div>
    <div><span>one full scan at 10 GB/s</span><b>≈ ${rsTime(bytes / 1e10)}</b></div>`;
  const ram = 2 ** 34;   // 16 GiB laptop
  let cmp = bytes > ram ? `That is <b>${Math.round(bytes / ram).toLocaleString('en')}×</b> the whole RAM of a 16 GiB laptop, just for the bitmap.`
    : bytes >= ram / 64 ? `That is <b>${(bytes / ram * 100).toFixed(bytes >= ram / 4 ? 0 : 1)} %</b> of the RAM of a 16 GiB laptop, just for the bitmap.`
    : `Small enough. But the share stays the same, so the bitmap grows with every bit of address space.`;
  if (rsAs === 64) cmp += ' A 64-bit address space is mostly empty, so a flat bitmap for all of it is out of the question.';
  else if (rsAs === 48) cmp += ' 48 bits is what x86-64 CPUs use for virtual addresses today.';
  document.getElementById('rsCmp').innerHTML = cmp;
}
[['rsAs', v => rsAs = v], ['rsUnit', v => rsU = v]].forEach(([id, set]) => {
  const seg = document.getElementById(id);
  seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    set(+b.dataset.v); rsRender();
  });
});
rsRender();

/* ================= BUDDY SYSTEM (shared) ================= */
const bNode = (s, a, p) => ({ s, a, p, st: 'free', req: 0, kids: null });
function bSplit(n){ n.st = 'split'; n.kids = [bNode(n.s / 2, n.a, n), bNode(n.s / 2, n.a + n.s / 2, n)]; return n.kids; }
function bAll(n, out = []){ out.push(n); if (n.kids) n.kids.forEach(k => bAll(k, out)); return out; }
const bKey = n => `${n.s}@${n.a}`;

// draws the tree: every node sits under its parent, as wide as its share of the memory
function bDraw(svg, root, o){
  const W = 760, ROW = 62, H = 38, nodes = bAll(root);
  const depth = n => Math.log2(root.s / n.s);
  const rows = Math.log2(root.s / o.min) + 1;
  svg.setAttribute('viewBox', `0 0 ${W} ${rows * ROW - (ROW - H) + 4}`);
  const X = n => n.a / root.s * W + 3, Wd = n => n.s / root.s * W - 6, Y = n => depth(n) * ROW + 2;
  const seen = svg._seen || new Set();
  let lines = '', boxes = '';
  nodes.forEach(n => {
    if (n.kids) n.kids.forEach(k => {
      lines += `<path class="ln" d="M${X(n) + Wd(n) / 2} ${Y(n) + H}L${X(k) + Wd(k) / 2} ${Y(k)}"/>`;
    });
    const w = Wd(n), cx = X(n) + w / 2, hot = (o.hot || []).includes(bKey(n));
    const lbl = w > 60 ? `${n.s} ${o.unit}` : `${n.s}`;
    let inner = '';
    if (n.st === 'used') {
      inner = `<rect class="fill" x="${X(n) + 1}" y="${Y(n) + 1}" width="${Math.max(0, (w - 2) * n.req / n.s)}" height="${H - 2}"/>`;
      inner += `<text x="${cx}" y="${Y(n) + 16}" text-anchor="middle">${lbl}</text><text class="sub" x="${cx}" y="${Y(n) + 30}" text-anchor="middle">${w > 60 ? `${n.req} used` : n.req}</text>`;
    } else inner = `<text x="${cx}" y="${Y(n) + H / 2 + 5}" text-anchor="middle">${lbl}</text>`;
    boxes += `<g class="bn ${n.st}${hot ? ' hot' : ''}${seen.has(bKey(n)) ? '' : ' enter'}" data-k="${bKey(n)}"><title>${n.s} ${o.unit} at ${n.a}: ${n.st === 'split' ? 'split' : n.st === 'used' ? `in use (${n.req} ${o.unit} requested)` : 'free'}</title><rect x="${X(n)}" y="${Y(n)}" width="${w}" height="${H}"/>${inner}</g>`;
  });
  svg.innerHTML = lines + boxes;
  svg._seen = new Set(nodes.map(bKey));
}

/* ================= SLIDE: BUDDY IDEA (64 MB, request 6 MB) ================= */
const bdSvg = document.getElementById('bdSvg'), bdMsg = document.getElementById('bdMsg'), bdStepBtn = document.getElementById('bdStep');
const BD = [
  { hot: [], msg: 'The whole 64 MB is one free block. A process asks for <b>6 MB</b>.' },
  { hot: ['64@0'], msg: '<b>1.</b> Round up to a power of two: 6 → <b>8 MB</b>. The process will get 8 MB, and 2 MB of it are wasted (internal fragmentation).' },
  { hot: ['32@0', '32@32'], msg: '<b>2.</b> Is there a free 8 MB block? No. <b>3.</b> 16 MB? No. 32 MB? No. Only 64 MB is free, so <b>split</b> it into two 32 MB buddies.' },
  { hot: ['16@0', '16@16'], msg: 'Still no 8 MB block. Split the left 32 MB into two 16 MB buddies.' },
  { hot: ['8@0', '8@8'], msg: 'Split the left 16 MB into two 8 MB buddies. Now there is a free block of the right size.' },
  { hot: ['8@0'], msg: 'Hand out the left 8 MB block (6 MB used). This is the picture from the lecture: the green blocks (8, 16 and 32 MB) sit in the free lists.' },
  { hot: ['8@0', '8@8'], msg: 'Later the process frees its block. Its buddy, 8 MB at address 8, is free too, so <b>merge</b> them.' },
  { hot: ['16@0', '16@16'], msg: 'Now 16 MB at 0 is free, and its buddy, 16 MB at 16, is free as well: merge again.' },
  { hot: ['32@0', '32@32'], msg: '32 MB at 0 is free, and so is its buddy at 32: merge once more.' },
  { hot: ['64@0'], msg: 'Back to one free 64 MB block. Merging step by step is what keeps the memory from crumbling into small pieces.' },
];
let bdAt = 0;
function bdTree(k){
  const r = bNode(64, 0, null);
  if (k >= 2 && k <= 8) {
    const [l32] = bSplit(r);
    if (k >= 3 && k <= 7) {
      const [l16] = bSplit(l32);
      if (k >= 4 && k <= 6) {
        const [l8] = bSplit(l16);
        if (k === 5) { l8.st = 'used'; l8.req = 6; }
      }
    }
  }
  return r;
}
function bdRender(){
  bDraw(bdSvg, bdTree(bdAt), { min: 8, unit: 'MB', hot: BD[bdAt].hot });
  bdMsg.innerHTML = BD[bdAt].msg;
  bdStepBtn.textContent = bdAt === BD.length - 1 ? '↺ Again' : 'Step ›';
}
function bdStep(){ bdAt = (bdAt + 1) % BD.length; bdRender(); }
bdStepBtn.onclick = bdStep;
document.getElementById('bdReset').onclick = () => { bdAt = 0; bdRender(); };
bdRender();

/* ================= SLIDE: BUDDY PLAYGROUND (64 KiB, smallest block 4 KiB) ================= */
const BP_MIN = 4, BP_TOTAL = 64;
const bpSvg = document.getElementById('bpSvg'), bpMsg = document.getElementById('bpMsg'), bpIn = document.getElementById('bpIn');
let bpRoot, bpHot;
function bpReset(){
  bpRoot = bNode(BP_TOTAL, 0, null); bpHot = [];
  bpRender('Everything is free. Try <b>5</b>, then <b>12</b>, then <b>3</b> KiB. Then free the 12 KiB request and see what merges.');
}
function bpAlloc(req){
  let size = BP_MIN;
  while (size < req) size *= 2;
  let msg = `Request <b>${req} KiB</b>` + (size !== req ? ` → rounded up to <b>${size} KiB</b>.` : ', already a power of two.');
  if (size > BP_TOTAL) return msg + ` That is more than the whole memory.`;
  // look for a free block of the size, then of bigger sizes
  let n = null;
  for (let k = size; k <= BP_TOTAL && !n; k *= 2) {
    n = bAll(bpRoot).filter(x => x.st === 'free' && x.s === k).sort((x, y) => x.a - y.a)[0] || null;
  }
  if (!n) {
    const free = bAll(bpRoot).filter(x => x.st === 'free').reduce((a, x) => a + x.s, 0);
    bpHot = [];
    return msg + ` <b style="color:var(--red)">No free block of ${size} KiB or bigger.</b>` + (free >= size ? ` ${free} KiB are free, but not in one buddy block.` : '');
  }
  const splits = [];
  while (n.s > size) { splits.push(n.s); n = bSplit(n)[0]; }
  n.st = 'used'; n.req = req;
  bpHot = [bKey(n)];
  if (splits.length) msg += ` No free ${size} KiB block, so split ${splits.map(s => `${s}`).join(' → ')} KiB in halves.`;
  else msg += ` A free ${size} KiB block was in the free list.`;
  return msg + ` It goes at address <b>${n.a}</b>${size > req ? `, ${size - req} KiB of it are wasted` : ''}.`;
}
function bpFree(n){
  let msg = `Freed <b>${n.s} KiB at ${n.a}</b>.`;
  n.st = 'free'; n.req = 0;
  let c = n;
  while (c.p) {
    const bud = c.p.kids.find(k => k !== c);
    if (bud.st !== 'free') { msg += ` Its buddy (${bud.s} KiB at ${bud.a}) is ${bud.st === 'used' ? 'in use' : 'split up, and part of it is in use'}, so stop.`; break; }
    msg += ` Buddy ${bud.s} at ${bud.a} is free → merge into <b>${c.p.s} at ${c.p.a}</b>.`;
    c = c.p; c.kids = null; c.st = 'free';
  }
  if (!c.p) msg += ' The whole memory is one free block again.';
  bpHot = [bKey(c)];
  return msg;
}
function bpRender(msg){
  bDraw(bpSvg, bpRoot, { min: BP_MIN, unit: 'KiB', hot: bpHot });
  bpSvg.classList.add('clickable');
  const all = bAll(bpRoot);
  let fl = '';
  for (let s = BP_TOTAL; s >= BP_MIN; s /= 2) {
    const f = all.filter(x => x.st === 'free' && x.s === s).sort((x, y) => x.a - y.a);
    fl += `<div class="fl-row"><span>${s}</span><span>${f.length ? f.map(x => `<i>@${x.a}</i>`).join('') : '<span class="none">empty</span>'}</span></div>`;
  }
  document.getElementById('bpFree').innerHTML = fl;
  const used = all.filter(x => x.st === 'used');
  const req = used.reduce((a, x) => a + x.req, 0), got = used.reduce((a, x) => a + x.s, 0);
  document.getElementById('bpStats').innerHTML = `
    <div class="st-row"><span>requested</span><b>${req} KiB</b></div>
    <div class="st-row"><span>handed out</span><b>${got} KiB</b></div>
    <div class="st-row${got - req ? ' warn' : ''}"><span>wasted inside blocks</span><b>${got - req} KiB</b></div>
    <div class="st-row"><span>free</span><b>${BP_TOTAL - got} KiB</b></div>`;
  bpMsg.innerHTML = msg;
}
document.getElementById('bpForm').onsubmit = e => {
  e.preventDefault();
  const n = Math.round(+bpIn.value);
  if (!(n >= 1)) { bpMsg.innerHTML = 'Please enter a size of at least 1 KiB.'; return; }
  bpRender(bpAlloc(n));
  bpIn.select();
};
bpSvg.addEventListener('click', e => {
  const g = e.target.closest('.bn.used');
  if (!g) return;
  const n = bAll(bpRoot).find(x => bKey(x) === g.dataset.k);
  if (n) bpRender(bpFree(n));
});
document.getElementById('bpReset').onclick = bpReset;
bpReset();

/* ================= SLIDE: LINUX (SLUB on top of a buddy system of 64 pages) ================= */
const PAGE = 4096, LX_PAGES = 64;
const LX_CLASSES = [8, 16, 32, 64, 96, 128, 192, 256, 512, 1024, 2048, 4096, 8192];
const lxIn = document.getElementById('lxIn'), lxMsg = document.getElementById('lxMsg');
let lxRoot, lxCaches, lxSel, lxSlabId, lxHot;
const hex = n => '0x' + n.toString(16).toUpperCase();
const lxName = s => 'kmalloc-' + (s >= 1024 ? s / 1024 + 'k' : s);
// simplified: a slab is the smallest number of pages (a power of two) that holds at least 4 objects
const lxOrder = s => { let o = 0; while ((PAGE << o) / s < 4) o++; return o; };

function lxBuddyAlloc(order, owner){
  const want = 1 << order;
  let n = null;
  for (let k = want; k <= LX_PAGES && !n; k *= 2)
    n = bAll(lxRoot).filter(x => x.st === 'free' && x.s === k).sort((x, y) => x.a - y.a)[0] || null;
  if (!n) return null;
  let splits = 0;
  while (n.s > want) { n = bSplit(n)[0]; splits++; }
  n.st = 'used'; n.owner = owner; n.splits = splits;
  return n;
}
function lxBuddyFree(n){
  n.st = 'free'; n.owner = null;
  let c = n, merges = 0;
  while (c.p && c.p.kids.every(k => k.st === 'free')) { c = c.p; c.kids = null; c.st = 'free'; merges++; }
  return merges;
}
function lxReset(){
  lxRoot = bNode(LX_PAGES, 0, null); lxCaches = {}; lxSel = null; lxSlabId = 0; lxHot = null;
  lxRender('64 pages (256 KiB) of free memory, all in the buddy system. Allocate <b>40</b> bytes a few times, then try <b>200</b>, <b>700</b> and <b>20000</b>. Click an object to <code>kfree</code> it.');
}
function lxAlloc(req){
  if (req > LX_CLASSES[LX_CLASSES.length - 1]) {
    const pages = Math.ceil(req / PAGE);
    let order = 0; while ((1 << order) < pages) order++;
    const n = lxBuddyAlloc(order, { large: req });
    lxHot = null;
    if (!n) return `<code>kmalloc(${req})</code> is bigger than 8 KiB, so it goes <b>straight to the buddy allocator</b>: ${pages} pages → order ${order}. <b style="color:var(--red)">No free block of ${1 << order} pages left.</b>`;
    return `<code>kmalloc(${req})</code> is bigger than 8 KiB: no slab cache, it goes <b>straight to the buddy allocator</b>. ${pages} pages, rounded up to order ${order} = <b>${1 << order} pages</b> at page ${n.a}` + (n.splits ? `, after ${n.splits} split${n.splits > 1 ? 's' : ''}` : '') + `.`;
  }
  const size = LX_CLASSES.find(s => s >= req);
  const c = lxCaches[size] || (lxCaches[size] = { size, slabs: [] });
  lxSel = size;
  let msg = `<code>kmalloc(${req})</code> → cache <b>${lxName(size)}</b>` + (size > req ? ` (${size - req} B of the object stay unused)` : '') + '. ';
  let slab = c.slabs.find(s => s.free.length);
  if (!slab) {
    const order = lxOrder(size), cnt = Math.floor((PAGE << order) / size);
    const n = lxBuddyAlloc(order, { cache: size });
    if (!n) { lxHot = null; return msg + `No free object, and the buddy allocator has no block of ${1 << order} page${order ? 's' : ''} left: <b style="color:var(--red)">out of memory</b>.`; }
    slab = { id: ++lxSlabId, node: n, order, objs: Array(cnt).fill(0), free: [...Array(cnt).keys()] };
    n.owner.slab = slab;
    c.slabs.push(slab);
    msg += `No free object in this cache, so SLUB asks the buddy allocator for a new slab: order ${order} = <b>${1 << order} page${order ? 's' : ''}</b>` + (n.splits ? ` (${n.splits} split${n.splits > 1 ? 's' : ''})` : '') + `, cut into <b>${cnt} objects</b> of ${size} B. `;
  }
  const i = slab.free.shift();
  slab.objs[i] = req;
  lxHot = { slab: slab.id, i };
  return msg + `Takes the first object of the free list: #${i} at address <b>${hex(slab.node.a * PAGE + i * size)}</b>.`;
}
function lxFreeObj(slab, i){
  const c = lxCaches[slab.node.owner.cache], size = c.size;
  slab.objs[i] = 0;
  slab.free.unshift(i);
  lxSel = size; lxHot = { slab: slab.id, i };
  let msg = `<code>kfree</code> of object #${i} in ${lxName(size)}: it goes to the <b>front</b> of the free list, so the next <code>kmalloc</code> of this size gets it back (its cache lines are probably still warm).`;
  if (slab.objs.every(x => !x)) {
    c.slabs.splice(c.slabs.indexOf(slab), 1);
    const m = lxBuddyFree(slab.node);
    msg += ` The slab is now completely empty, so its ${1 << slab.order} page${slab.order ? 's go' : ' goes'} back to the buddy allocator` + (m ? ` and <b>merge${m > 1 ? ` ${m} times` : 's'}</b> with free buddies.` : '.');
    lxHot = null;
    if (!c.slabs.length) delete lxCaches[size];
  }
  return msg;
}
function lxRender(msg){
  // caches
  const sizes = Object.keys(lxCaches).map(Number).sort((a, b) => a - b);
  if (lxSel && !lxCaches[lxSel]) lxSel = sizes[0] || null;
  document.getElementById('lxCaches').innerHTML = sizes.length
    ? sizes.map(s => { const c = lxCaches[s], tot = c.slabs.reduce((a, x) => a + x.objs.length, 0), used = c.slabs.reduce((a, x) => a + x.objs.filter(Boolean).length, 0);
        return `<button class="lx-c${s === lxSel ? ' on' : ''}" data-c="${s}">${lxName(s)} <span>${used}/${tot}</span></button>`; }).join('')
    : '<span class="muted">No slab caches in use yet.</span>';
  // slabs of the selected cache
  let sh = '';
  if (lxSel) {
    lxCaches[lxSel].slabs.forEach(sl => {
      const n = sl.objs.length, cols = Math.min(n, 32), rows = Math.ceil(n / cols), head = sl.free[0];
      const rh = rows <= 2 ? 26 : Math.max(5, Math.floor(60 / rows));
      sh += `<div class="lx-slab"><div class="lx-sh">slab at page ${sl.node.a} · ${1 << sl.order} page${sl.order ? 's' : ''} · ${n - sl.free.length}/${n} used</div>
        <div class="lx-objs" style="grid-template-columns:repeat(${cols},1fr);grid-auto-rows:${rh}px">${sl.objs.map((r, i) =>
          `<i class="${r ? 'u' : 'f'}${i === head ? ' nx' : ''}${lxHot && lxHot.slab === sl.id && lxHot.i === i ? ' hot' : ''}" data-s="${sl.id}" data-i="${i}" title="#${i} at ${hex(sl.node.a * PAGE + i * lxSel)}: ${r ? `in use (${r} B requested)` : 'free'}${i === head ? ', next on the free list' : ''}">${rows <= 2 && r ? r : ''}</i>`).join('')}</div></div>`;
    });
    sh += `<div class="lx-key"><span><i class="u"></i>in use</span><span><i class="f"></i>free</span><span><i class="f nx"></i>head of the free list</span></div>`;
  }
  document.getElementById('lxSlabs').innerHTML = sh;
  // buddy view: one cell per block that is not split
  const leaves = bAll(lxRoot).filter(x => !x.kids).sort((a, b) => a.a - b.a);
  const used = leaves.filter(x => x.st === 'used').reduce((a, x) => a + x.s, 0);
  document.getElementById('lxBud').innerHTML = `<div class="lx-bh"><span>Buddy allocator: 64 pages</span><span>${used} used · ${LX_PAGES - used} free</span></div>
    <div class="lx-bar">${leaves.map(x => {
      const o = x.owner, lbl = !o ? (x.s >= 4 ? x.s : '') : o.large ? (x.s >= 4 ? `${o.large} B` : 'L') : (x.s >= 4 ? lxName(o.cache) : '');
      return `<i class="${!o ? 'f' : o.large ? 'big' : 's'}" style="flex:${x.s}" data-a="${x.a}" title="${x.s} page${x.s > 1 ? 's' : ''} at page ${x.a}: ${!o ? 'free' : o.large ? `kmalloc(${o.large}), click to kfree` : 'slab of ' + lxName(o.cache)}">${lbl}</i>`;
    }).join('')}</div>`;
  lxMsg.innerHTML = msg;
}
function lxDo(n){
  if (!(n >= 1)) { lxMsg.innerHTML = 'Please enter a size of at least 1 byte.'; return; }
  lxRender(lxAlloc(n));
}
document.getElementById('lxForm').onsubmit = e => { e.preventDefault(); lxDo(Math.round(+lxIn.value)); lxIn.select(); };
document.querySelectorAll('[data-lx]').forEach(b => b.onclick = () => { lxIn.value = b.dataset.lx; lxDo(+b.dataset.lx); });
document.getElementById('lxCaches').addEventListener('click', e => {
  const b = e.target.closest('.lx-c'); if (!b) return;
  lxSel = +b.dataset.c; lxHot = null; lxRender(`Showing the slabs of <b>${lxName(lxSel)}</b>.`);
});
document.getElementById('lxSlabs').addEventListener('click', e => {
  const o = e.target.closest('.lx-objs i.u'); if (!o) return;
  const sl = lxCaches[lxSel].slabs.find(s => s.id === +o.dataset.s);
  lxRender(lxFreeObj(sl, +o.dataset.i));
});
document.getElementById('lxBud').addEventListener('click', e => {
  const b = e.target.closest('.lx-bar i.big'); if (!b) return;
  const n = bAll(lxRoot).find(x => !x.kids && x.a === +b.dataset.a);
  const req = n.owner.large, m = lxBuddyFree(n);
  lxRender(`<code>kfree</code> of the large block (${req} B): ${n.s} pages go back to the buddy allocator` + (m ? ` and merge ${m} time${m > 1 ? 's' : ''} with free buddies.` : '.'));
});
document.getElementById('lxReset').onclick = lxReset;
lxReset();

/* ================= SPACE KEY PER SLIDE ================= */
const SPACE = {
  'intro': inNext,
  'fragmentation': fgStep,
  'example': exStep,
  'buddy': bdStep,
};

/* ================= START ================= */
const k0 = names.indexOf(location.hash.slice(1));
go(k0 >= 0 ? k0 : 0);
})();
