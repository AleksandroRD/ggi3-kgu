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
  ON_ENTER[names[i]]?.();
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

const $ = id => document.getElementById(id);
const isOn = name => names[cur] === name;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function flash(el, cls = 'flash'){ el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

/* ================= C LISTINGS ================= */
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const C_KW = new Set(['return', 'for', 'if', 'while', 'else', 'void', 'int', 'long', 'double', 'char', 'const', 'struct', 'typedef', 'NULL', 'volatile', 'sizeof']);
const C_TY = new Set(['pid_t', 'size_t', 'off_t', 'mode_t', 'sig_atomic_t']);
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
// renders a listing and returns its line elements, so slides can mark lines later
function renderCode(el, src){
  el.innerHTML = src.split('\n').map((l, i) =>
    `<div class="ln"><span class="no">${i + 1}</span><span>${hlC(l) || ' '}</span></div>`).join('');
  return [...el.children];
}
// mark lines: marks = { cls: [line indices] }
function markLines(lines, marks){
  lines.forEach((ln, i) => {
    ln.className = 'ln';
    Object.entries(marks).forEach(([cls, idx]) => { if (idx.includes(i)) ln.classList.add(cls); });
  });
}

/* ================= SLIDE: INTRO (Berlin: ways across the Wall) ================= */
const inFx = $('inFx');
let inOn = false, inT = [];
function inToggle(){
  inOn = !inOn;
  inT.forEach(clearTimeout); inT = [];
  inFx.querySelectorAll('.fx').forEach(g => {
    const anims = g.querySelectorAll('animateMotion, animate');
    if (inOn) inT.push(setTimeout(() => {
      g.classList.add('on');
      anims.forEach(a => a.beginElementAt(+(a.dataset.d || 0)));
    }, +g.dataset.i * 550));
    else { g.classList.remove('on'); anims.forEach(a => a.endElement()); }
  });
}
// play the Berlin animation from the start every time the first slide is shown
function inPlay(){
  if (inOn) inToggle();
  inFx.getBoundingClientRect();      // let the reset take effect so the CSS animations start over
  inToggle();
}

/* ================= SLIDE: FORK ================= */
const fkLines = renderCode($('fkCode'), `int x = 1, fd[2];
pipe(fd);
pid_t p = fork();
if (p == 0) {              // child: the writer
  close(fd[0]);
  ++x;
  write(fd[1], &x, sizeof x);
} else {                   // parent: the reader
  close(fd[1]);
  int got;
  read(fd[0], &got, sizeof got);
  printf("mine: %d, child's: %d\\n", x, got);
}`);
const BOTH = 'fd[0] fd[1]';
const FK = [
  { msg: 'One process, about to run the program. Press <b>Step</b>.' },
  { pa: 0, px: 1, msg: 'The parent starts alone and sets <code>x = 1</code>.' },
  { pa: 1, px: 1, pf: BOTH, pipe: true, tp: BOTH,
    msg: '<code>pipe(fd)</code> asks the kernel for a pipe. The pipe lives <b>in the kernel</b>, not in the process: the process only gets two numbers for its ends, <code>fd[0]</code> and <code>fd[1]</code>.' },
  { pa: 2, ch: 2, px: 1, pp: 4712, pf: BOTH, cx: 1, cp: 0, cf: BOTH, copy: true, pipe: true, tp: BOTH, tc: BOTH,
    msg: '<code>fork()</code> copies the process: its memory <b>and its open file descriptors</b>. The pipe itself is not copied, so both copies now hold the ends of the <b>same</b> pipe. The parent gets the child\'s PID (4712), the child gets <b>0</b>.' },
  { pa: 8, ch: 4, px: 1, pp: 4712, pf: 'fd[0]', cx: 1, cp: 0, cf: 'fd[1]', pipe: true, tp: 'fd[0] read ↑', tc: 'fd[1] write ↓',
    msg: 'Same code, different <code>p</code>: the child takes the <code>p == 0</code> branch, the parent the <code>else</code>. Each <b>closes the end it does not use</b>, so the data can only flow child → parent.' },
  { pa: 10, ch: 5, px: 1, pp: 4712, pf: 'fd[0]', cx: 2, cp: 0, cf: 'fd[1]', pipe: true, tp: 'fd[0] read ↑', tc: 'fd[1] write ↓', flash: 'fkCx', pwait: true,
    msg: 'The child runs <code>++x</code>, so <b>its</b> x is 2. The parent\'s x is still 1: a different variable in a different memory. The parent is already in <code>read()</code>, but the pipe is empty, so it <b>blocks</b>.' },
  { pa: 10, ch: 6, px: 1, pp: 4712, pf: 'fd[0]', cx: 2, cp: 0, cf: 'fd[1]', pipe: true, pv: '2', tp: 'fd[0] read ↑', tc: 'fd[1] write ↓',
    msg: 'The child <code>write()</code>s its x into the pipe. The kernel copies the bytes into the pipe and wakes up the waiting parent.' },
  { pa: 11, ch: 12, px: 1, pp: 4712, pf: 'fd[0]', cx: 2, cp: 0, cf: 'fd[1]', pipe: true, tp: 'fd[0] read ↑', tc: 'fd[1] write ↓', out: ['pa'], flash: 'fkPx',
    msg: 'The parent reads the 2 and prints both values. Its own x is still 1: after <code>fork()</code> the two never share memory. <b>Only what was set up before, the pipe, connects them.</b> <span class="muted">(Linux copies memory lazily, “copy-on-write”, but it behaves like a full copy.)</span>' },
];
const FK_OUT = { pa: '<span class="pa">mine: 1, child\'s: 2</span>' };
let fkAt = 0;
function fkRender(){
  const s = FK[fkAt], v = x => x === undefined ? '–' : x;
  markLines(fkLines, { pa: s.pa !== undefined ? [s.pa] : [], ch: s.ch !== undefined ? [s.ch] : [] });
  $('fkPx').textContent = v(s.px); $('fkPp').textContent = v(s.pp); $('fkPf').textContent = v(s.pf);
  $('fkCx').textContent = v(s.cx); $('fkCp').textContent = v(s.cp); $('fkCf').textContent = v(s.cf);
  $('fkCh').classList.toggle('off', s.cx === undefined);
  $('fkCopy').classList.toggle('on', !!s.copy);
  $('fkKern').classList.toggle('on', !!s.pipe);
  $('fkPv').textContent = s.pv || '';
  [['fkTp', s.tp], ['fkTc', s.tc]].forEach(([id, t]) => { $(id).classList.toggle('on', !!t); $(id).firstChild.textContent = t || ''; });
  const st = $('fkPs'); st.className = 'ld-st' + (s.pwait ? ' wait' : ''); st.textContent = s.pwait ? 'blocked' : '';
  ['fkPx', 'fkCx'].forEach(id => $(id).classList.remove('flash'));
  if (s.flash) flash($(s.flash));
  $('fkOut').innerHTML = '<span class="dim">$ ./pipe</span>' + (s.out || []).map(k => '\n' + FK_OUT[k]).join('');
  $('fkMsg').innerHTML = s.msg;
  $('fkStep').textContent = fkAt === FK.length - 1 ? '↺ Again' : 'Step ›';
}
function fkStep(){ fkAt = (fkAt + 1) % FK.length; fkRender(); }
$('fkStep').onclick = fkStep;
$('fkReset').onclick = () => { fkAt = 0; fkRender(); };
fkRender();

/* ================= SLIDE: SHARED MEMORY ================= */
const shSvg = $('shSvg');
shSvg.setAttribute('viewBox', '0 0 760 320');
(function buildShm(){
  const col = (x, cls, title, segs) => `<g class="${cls}">
    <text class="hd" x="${x + 85}" y="22" text-anchor="middle">${title}</text>
    ${segs.map(s => s.shm
      ? `<rect class="slot" x="${x}" y="${s.y}" width="170" height="${s.h}" rx="6"/>
         <text class="mono" x="${x + 85}" y="${s.y + 16}" text-anchor="middle">${s.addr}</text>
         <text class="val" x="${x + 85}" y="${s.y + 42}" text-anchor="middle">counter = 0</text>`
      : `<rect class="seg-r" x="${x}" y="${s.y}" width="170" height="${s.h}" rx="6"/>
         <text class="seg-t" x="${x + 85}" y="${s.y + s.h / 2 + 4}" text-anchor="middle">${s.t}</text>`).join('')}
    <text class="tmp" x="${x + 85}" y="312" text-anchor="middle"></text></g>`;
  shSvg.innerHTML = `
    ${col(20, 'p1', 'P₁ virtual memory', [{ y: 36, h: 40, t: 'stack' }, { y: 110, h: 54, shm: 1, addr: '0x7f3a0000' }, { y: 190, h: 40, t: 'heap' }, { y: 240, h: 40, t: 'code' }])}
    ${col(570, 'p2', 'P₂ virtual memory', [{ y: 36, h: 40, t: 'stack' }, { y: 86, h: 40, t: 'heap' }, { y: 170, h: 54, shm: 1, addr: '0x55c10000' }, { y: 240, h: 40, t: 'code' }])}
    <text class="hd" x="380" y="22" text-anchor="middle">physical RAM</text>
    ${[36, 78, 186, 228].map(y => `<rect class="seg-r" x="300" y="${y}" width="160" height="34" rx="5"/>`).join('')}
    <rect class="slot" x="300" y="120" width="160" height="56" rx="6"/>
    <text class="mono" x="380" y="137" text-anchor="middle">frame #1234</text>
    <text class="val" x="380" y="163" text-anchor="middle">counter = 0</text>
    <path class="map" d="M190 137C240 137 250 148 298 148"/>
    <path class="map" d="M570 197C520 197 510 148 462 148"/>
    <text class="mono" x="380" y="290" text-anchor="middle">same page, different addresses</text>`;
})();
const shVals = [...shSvg.querySelectorAll('.val')], shTmp = [...shSvg.querySelectorAll('.tmp')];
let shC = 0, shAt = 0, shBusy = false;
function shSet(v, bad){
  shC = v;
  shVals.forEach(t => { t.textContent = 'counter = ' + v; t.classList.toggle('bad', !!bad); flash(t); });
}
function shTemp(a, b){
  shTmp[0].textContent = a || ''; shTmp[1].textContent = b || '';
  shTmp[0].classList.toggle('on', !!a); shTmp[1].classList.toggle('on', !!b);
  shTmp[0].setAttribute('fill', '#0f9d8f'); shTmp[1].setAttribute('fill', '#e0486a');
}
function shInc(p){
  if (shBusy) return;
  shTemp();
  shSet(shC + 1);
  $('shMsg').innerHTML = `${p === 1 ? 'P₁' : 'P₂'} writes <b>${shC}</b> at <i>its</i> address, and it is already in ${p === 1 ? 'P₂' : 'P₁'}'s memory: all three boxes are <b>the same bytes</b>. Nothing was sent or copied.`;
}
async function shBoth(){
  if (shBusy) return;
  shBusy = true;
  const old = shC;
  shTemp(`reads ${old}`, `reads ${old}`);
  $('shMsg').innerHTML = `Both processes run <code>counter++</code> at the same moment. Each <b>reads</b> ${old} into a register…`;
  await sleep(1300);
  shTemp(`writes ${old + 1}`, `writes ${old + 1}`);
  shSet(old + 1, true);
  $('shMsg').innerHTML = `…and each <b>writes</b> ${old + 1}. Two increments, but the counter only went up by one: a <b>lost update</b>. Shared memory has no built-in protection, so you need a lock, just like with threads.`;
  shBusy = false;
}
function shReset(){ shBusy = false; shAt = 0; shTemp(); shSet(0); shVals.forEach(t => t.classList.remove('flash'));
  $('shMsg').innerHTML = 'Both processes have mapped the same segment. Try <b>P₁: counter++</b>, then <b>P₂: counter++</b>.'; }
function shCycle(){ const k = shAt % 4; shAt++; if (k === 0) shInc(1); else if (k === 1) shInc(2); else if (k === 2) shBoth(); else shReset(); }
$('shP1').onclick = () => shInc(1);
$('shP2').onclick = () => shInc(2);
$('shBoth').onclick = shBoth;
$('shReset').onclick = shReset;
shReset();

/* ================= SLIDE: PIPES ================= */
renderCode($('ppCode'), `int fd[2];
pipe(fd);             // fd[0] = read end, fd[1] = write end
if (fork() == 0) {    // child: the writer
  close(fd[0]);
  write(fd[1], "HELLO", 5);
  close(fd[1]);       // reader will see end-of-file
} else {              // parent: the reader
  close(fd[1]);
  char buf[5];
  read(fd[0], buf, 5);
}`);
const PP_CAP = 6, PP_TEXT = 'HELLOPIPEWORLD';
let pp, ppUid = 0;
const ppTrack = $('ppTrack'), ppEls = new Map();
// Bytes float in the water: the oldest sits at the right (reader) end, new ones enter on the left and drift right.
function ppClear(){ ppTrack.innerHTML = ''; ppEls.clear(); }
function ppDraw(){
  const live = new Set();
  pp.buf.forEach((it, i) => {
    live.add(it.id);
    let el = ppEls.get(it.id);
    if (!el) {
      el = document.createElement('i');
      el.textContent = it.c;
      el.style.setProperty('--p', -1.2);
      el.style.animationDelay = (-Math.random() * 2.4).toFixed(2) + 's';
      el.className = 'enter';
      ppTrack.append(el); ppEls.set(it.id, el);
      el.getBoundingClientRect();          // start from the inlet, then flow to the target slot
      el.className = '';
    }
    el.style.setProperty('--p', PP_CAP - 1 - i);
  });
  for (const [id, el] of ppEls) if (!live.has(id)) {
    ppEls.delete(id);
    el.style.setProperty('--p', PP_CAP + .4);
    el.classList.add('out');
    setTimeout(() => el.remove(), 900);
  }
}
function ppReset(){
  ppClear();
  pp = { buf: [], next: 0, wPend: null, rBlocked: false, closed: false, eof: false, got: '', fresh: -1 };
  ppRender('The pipe is empty. Press <b>write()</b> a few times, then <b>read()</b>. What happens when the pipe is full, or empty?');
}
const nextCh = () => PP_TEXT[pp.next++ % PP_TEXT.length];
function ppWrite(){
  if (pp.closed || pp.wPend) return;
  const c = nextCh();
  if (pp.buf.length >= PP_CAP) {
    pp.wPend = c;
    return ppRender(`The pipe is <b>full</b>. <code>write()</code> <b>blocks</b>: the writer sleeps until the reader makes room. Nothing is lost, the writer is just slowed down.`);
  }
  pp.buf.push({ id: ++ppUid, c });
  if (pp.rBlocked) {
    pp.got += pp.buf.shift().c; pp.rBlocked = false;
    return ppRender(`The writer pours <b>${c}</b> into the pipe, the water carries it straight through, and the sleeping reader <b>wakes up</b> and takes it.`);
  }
  ppRender(`The writer pours <b>${c}</b> into the pipe. The water carries it to the right until it queues up behind the older bytes.`);
}
function ppRead(){
  if (pp.rBlocked || pp.eof) return;
  if (!pp.buf.length) {
    if (pp.closed) { pp.eof = true; return ppRender(`<code>read()</code> returns <b>0: end of file</b>. The pipe is empty and the write end is closed, so no more data can ever come.`); }
    pp.rBlocked = true;
    return ppRender(`The pipe is <b>empty</b>. <code>read()</code> <b>blocks</b>: the reader sleeps until the writer sends something. No busy waiting needed.`);
  }
  const c = pp.buf.shift().c;
  pp.got += c;
  if (pp.wPend) {
    pp.buf.push({ id: ++ppUid, c: pp.wPend });
    const w = pp.wPend; pp.wPend = null;
    return ppRender(`The reader takes <b>${c}</b> and the rest flows one step right. Now there is room: the blocked writer <b>wakes up</b> and pours in <b>${w}</b>.`);
  }
  ppRender(`The reader takes <b>${c}</b>, the oldest byte, which had reached the end of the pipe first. Pipes are <b>first in, first out</b>.`);
}
function ppClose(){
  if (pp.closed || pp.wPend) return;
  pp.closed = true;
  if (pp.rBlocked && !pp.buf.length) { pp.rBlocked = false; pp.eof = true;
    return ppRender(`The writer closes its end. The waiting reader wakes up and <code>read()</code> returns <b>0: end of file</b>.`); }
  ppRender(`The writer <b>closes</b> its end. The reader can still read what is left in the pipe; after that it gets end-of-file.`);
}
function ppRender(msg){
  ppDraw();
  const ws = $('ppWs'), rs = $('ppRs');
  ws.className = 'ld-st' + (pp.closed ? ' done' : pp.wPend ? ' wait' : '');
  ws.textContent = pp.closed ? 'closed' : pp.wPend ? 'blocked' : 'ready';
  rs.className = 'ld-st' + (pp.eof ? ' done' : pp.rBlocked ? ' wait' : '');
  rs.textContent = pp.eof ? 'EOF' : pp.rBlocked ? 'blocked' : 'ready';
  $('ppW').classList.toggle('blocked', !!pp.wPend);
  $('ppR').classList.toggle('blocked', pp.rBlocked);
  $('ppWrite').disabled = $('ppClose').disabled = pp.closed || !!pp.wPend;
  $('ppWrite').textContent = pp.closed ? 'write()' : `write('${PP_TEXT[pp.next % PP_TEXT.length]}')`;
  $('ppRead').disabled = pp.rBlocked || pp.eof;
  $('ppGot').textContent = pp.got ? '“' + pp.got + '”' : '';
  $('ppMsg').innerHTML = msg;
}
$('ppWrite').onclick = ppWrite;
$('ppRead').onclick = ppRead;
$('ppClose').onclick = ppClose;
$('ppReset').onclick = ppReset;
ppReset();

/* ================= SLIDE: SOCKETS ================= */
const SK = [
  { s: ['socket()', 'create an endpoint'], msg: 'The server creates a socket: an endpoint for communication. It is not connected to anything yet.' },
  { s: ['bind(port 8080)', 'assign IP address + port'], msg: '<code>bind()</code> gives the socket an address: IP address + port. Now clients know where to connect.' },
  { s: ['listen()', 'mark as passive, queue requests'], msg: '<code>listen()</code> tells the kernel to accept incoming connection requests for this socket and queue them up.' },
  { s: ['accept()', 'block until a client connects'], blk: true, msg: '<code>accept()</code> <b>blocks</b> until a client connects. The server process sleeps.' },
  { c: ['socket()', 'create an endpoint'], msg: 'Somewhere else, the client (a browser) creates its own socket.' },
  { c: ['connect(server:8080)', 'connect to the server address'], m: ['TCP handshake', 'l'], s2: 'accept() returns', msg: 'The client calls <code>connect()</code>, and the kernels perform the TCP handshake. The server\'s <code>accept()</code> wakes up and returns a <b>new socket</b> for this connection, so the listening socket can keep accepting further clients.' },
  { c: ['send("GET /")', 'send request'], m: ['GET /index.html', 'l'], msg: 'The connection is established. The client sends a request…' },
  { s: ['send(page)', 'send response'], m: ['200 OK + HTML', 'r'], msg: '…and the server responds over the <b>same</b> connection. Both sides can send and receive at any time: the connection is <b>full-duplex</b>.' },
  { s: ['close()', 'close connection'], c: ['close()', 'close connection'], msg: 'Both sides release the connection with <code>close()</code>. Every web page you open goes through these steps.' },
];
const skSeq = $('skSeq');
const skOp = (x, side, k) => x ? `<div class="sk-op ${side}" data-k="${k}">${x[0]}</div>` : '';
SK.forEach((r, k) => {
  // the middle column carries the message arrow, or else what this call does
  const an = r.s && r.c ? `<div class="sk-an">both: ${r.s[1]}</div>` : `<div class="sk-an ${r.s ? 'srv' : 'cli'}">${(r.s || r.c)[1]}</div>`;
  skSeq.insertAdjacentHTML('beforeend',
    `<div class="c" data-r="${k}">${skOp(r.s, 'srv', k)}</div>
     <div class="c" data-r="${k}">${r.m ? `<div class="sk-arr ${r.m[1]}">${r.m[0]}</div>` : an}</div>
     <div class="c" data-r="${k}">${skOp(r.c, 'cli', k)}</div>`);
});
let skAt = 0;   // number of rows shown
function skRender(){
  skSeq.querySelectorAll('.c').forEach(c => c.classList.toggle('off', +c.dataset.r >= skAt));
  skSeq.querySelectorAll('.sk-op').forEach(o => {
    const k = +o.dataset.k;
    o.classList.toggle('cur', k === skAt - 1);
    if (SK[k].blk) {   // accept() keeps blocking until the client connects
      o.classList.toggle('blk', skAt - 1 >= k && skAt - 1 < 5);
      o.textContent = skAt >= 6 ? 'accept() → new socket' : 'accept()';
    }
  });
  $('skMsg').innerHTML = skAt ? SK[skAt - 1].msg : 'A web server and a browser want to exchange data. Press <b>Step</b>.';
  $('skStep').textContent = skAt === SK.length ? '↺ Again' : 'Step ›';
}
function skStep(){ skAt = skAt >= SK.length ? 0 : skAt + 1; skRender(); }
$('skStep').onclick = skStep;
$('skReset').onclick = () => { skAt = 0; skRender(); };
skRender();

/* ================= SLIDE: TWO GENERALS ================= */
const tgSvg = $('tgSvg');
const tgTree = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0V-6" stroke="#7a5a3a" stroke-width="2"/><path d="M-7-5L0-22L7-5Z" fill="#6f9a5c"/><path d="M-5-12L0-26L5-12Z" fill="#7fae69"/></g>`;
const tgBush = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 0V-5" stroke="#7a5a3a" stroke-width="2"/><circle cy="-11" r="7" fill="#8cb978"/><circle cx="-4" cy="-8" r="5" fill="#7fae69"/></g>`;
const tgTent = (x, y, s, fill, line) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-16 0L0-22L16 0Z" fill="${fill}" stroke="${line}" stroke-width="1.6" stroke-linejoin="round"/><path d="M-4 0L0-9L4 0Z" fill="${line}"/></g>`;
const tgSoldier = (x, y, c, flip = 1) => `<g transform="translate(${x} ${y}) scale(${flip} 1)"><path d="M-2 0V-6M2 0V-6" stroke="#3a4459" stroke-width="1.6"/><path d="M0-6V-14" stroke="${c}" stroke-width="4" stroke-linecap="round"/><circle cy="-17" r="2.6" fill="#f1d3b8"/><path d="M4-2V-24" stroke="#6e5b3c" stroke-width="1.2"/><path d="M4-24l-1.6 3h3.2Z" fill="#9aa1ad"/></g>`;
const tgFire = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-5 0L5-3M-5-3L5 0" stroke="#7a5a3a" stroke-width="1.8"/><path class="tg-fl" d="M0-12C3-8 4-5 0-2C-4-5-3-8 0-12Z" fill="#f0882a"/></g>`;
tgSvg.innerHTML = `
  <defs>
    <linearGradient id="tgSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfeafb"/><stop offset="1" stop-color="#fbf6ea"/></linearGradient>
    <linearGradient id="tgHill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe3bf"/><stop offset="1" stop-color="#b7d2a4"/></linearGradient>
  </defs>
  <rect width="600" height="210" rx="10" fill="url(#tgSky)"/>
  <circle cx="540" cy="34" r="15" fill="#ffe2a0"/><circle cx="540" cy="34" r="22" fill="#ffe2a0" opacity=".3"/>
  <g fill="#fff" opacity=".9"><ellipse cx="110" cy="30" rx="26" ry="8"/><ellipse cx="128" cy="25" rx="16" ry="8"/><ellipse cx="350" cy="22" rx="30" ry="8"/><ellipse cx="333" cy="18" rx="14" ry="7"/><ellipse cx="455" cy="52" rx="20" ry="6"/></g>
  <path d="M0 132L50 96L92 118L150 74L214 122L262 96L300 112L340 92L392 124L446 76L506 114L556 92L600 108V210H0Z" fill="#dde4ef"/>
  <path d="M150 74L168 88L158 86L150 92L142 84ZM446 76L462 90L452 88L446 94L438 86Z" fill="#f4f7fb"/>
  <path d="M0 210V196Q300 184 600 196V210Z" fill="#b9d3a6"/>
  <path d="M170 200C214 176 252 160 300 158C348 160 386 176 430 200Z" fill="#c6dab6"/>
  <path d="M0 210V90C34 78 82 72 122 84C172 100 204 152 254 198L254 210Z" fill="url(#tgHill)"/>
  <path d="M600 210V90C566 78 518 72 478 84C428 100 396 152 346 198L346 210Z" fill="url(#tgHill)"/>
  ${tgTree(26, 150, 1.1)}${tgTree(44, 158)}${tgBush(80, 150)}${tgTree(150, 160, .9)}${tgBush(196, 180)}${tgTree(18, 112, .8)}
  ${tgTree(574, 150, 1.1)}${tgTree(556, 158)}${tgBush(520, 150)}${tgTree(450, 160, .9)}${tgBush(404, 180)}${tgTree(582, 112, .8)}
  <path id="tgPath" d="M112 94C150 98 186 140 222 176Q244 196 300 197Q356 196 378 176C414 140 450 98 488 94" fill="none" stroke="#dcc79a" stroke-width="7" stroke-linecap="round"/>
  <path d="M112 94C150 98 186 140 222 176Q244 196 300 197Q356 196 378 176C414 140 450 98 488 94" fill="none" stroke="#c4ab78" stroke-width="1" stroke-dasharray="2 5"/>
  <path d="M300 163Q296 180 300 196" fill="none" stroke="#dcc79a" stroke-width="3" stroke-linecap="round"/>
  <g transform="translate(300 163) scale(.6) translate(-300 -196)">
    <rect x="276" y="122" width="16" height="20" fill="#a3a8b4"/><path d="M274 122L284 110L294 122Z" fill="#7d6b8f"/>
    <rect x="310" y="126" width="18" height="16" fill="#b0b4bf"/><path d="M308 126L319 116L330 126Z" fill="#8a5a4a"/>
    <rect x="292" y="104" width="16" height="40" fill="#8a909e"/><path d="M290 104h20v-5h-4v3h-4v-3h-4v3h-4v-3h-4Z" fill="#8a909e"/>
    <path d="M300 99V80" stroke="#3a3f4b" stroke-width="1.6"/><path d="M300 80h16l-4 4 4 4h-16Z" fill="#c4524a"/>
    <rect x="258" y="142" width="84" height="54" fill="#8f95a2"/>
    <path d="M258 142v-7h8v7h9v-7h8v7h9v-7h8v7h9v-7h8v7h9v-7h8v7" fill="#8f95a2"/>
    <path d="M258 158H342M258 174H342" stroke="#7f8593" stroke-width="1"/>
    <rect x="246" y="124" width="22" height="72" fill="#7a808e"/><rect x="332" y="124" width="22" height="72" fill="#7a808e"/>
    <path d="M243 124L257 106L271 124ZM329 124L343 106L357 124Z" fill="#5b6170"/>
    <rect x="254" y="138" width="5" height="9" rx="2.5" fill="#3a3f4b"/><rect x="341" y="138" width="5" height="9" rx="2.5" fill="#3a3f4b"/>
    <path d="M288 196v-20a12 12 0 0 1 24 0v20Z" fill="#3a3f4b"/>
    <path d="M292 196v-22M296 196v-25M300 196v-26M304 196v-25M308 196v-22M288 182h24M288 189h24" stroke="#5b6170" stroke-width="1"/>
  </g>
  <text x="300" y="86" text-anchor="middle" class="sub">ENEMY CITY</text>
  <g>
    ${tgSoldier(270, 199, '#8a2f2f')}${tgSoldier(330, 199, '#8a2f2f', -1)}
  </g>
  <g>
    ${tgTent(40, 92, .8, '#cfeae6', '#0f9d8f')}${tgTent(66, 86, .9, '#cfeae6', '#0f9d8f')}${tgTent(94, 84, 1.2, '#bfe6e1', '#0f9d8f')}
    <path d="M122 84V40" stroke="#3a4459" stroke-width="2"/><path d="M122 40h20l-5 6 5 6h-20Z" fill="#0f9d8f"/>
    ${tgFire(52, 104)}${tgSoldier(38, 108, '#0f9d8f')}${tgSoldier(66, 108, '#0f9d8f', -1)}
    <text x="80" y="128" text-anchor="middle" class="lbl" fill="#0b6d63">General A</text>
  </g>
  <g>
    ${tgTent(560, 92, .8, '#fbe0e6', '#e0486a')}${tgTent(534, 86, .9, '#fbe0e6', '#e0486a')}${tgTent(506, 84, 1.2, '#f8d3dc', '#e0486a')}
    <path d="M478 84V40" stroke="#3a4459" stroke-width="2"/><path d="M478 40h-20l5 6-5 6h20Z" fill="#e0486a"/>
    ${tgFire(548, 104)}${tgSoldier(534, 108, '#e0486a')}${tgSoldier(562, 108, '#e0486a', -1)}
    <text x="520" y="128" text-anchor="middle" class="lbl" fill="#b02f50">General B</text>
  </g>
  <g id="tgRunner" opacity="0">
    <g class="dir">
      <path class="leg l1" d="M0-10V0" stroke="#3a4459" stroke-width="2.4" stroke-linecap="round"/>
      <path class="leg l2" d="M0-10V0" stroke="#3a4459" stroke-width="2.4" stroke-linecap="round"/>
      <path class="torso" d="M0-10L2-20" stroke="#0f9d8f" stroke-width="5" stroke-linecap="round"/>
      <path class="arm" d="M1.5-18L-4-13" stroke="#3a4459" stroke-width="2" stroke-linecap="round"/>
      <path d="M2-18L7-14" stroke="#3a4459" stroke-width="2" stroke-linecap="round"/>
      <circle cx="3" cy="-24" r="3.6" fill="#f1d3b8" stroke="#3a4459" stroke-width="1"/>
      <rect x="6" y="-17" width="8" height="5.5" rx="1" fill="#fff" stroke="#3a4459" stroke-width="1"/>
    </g>
    <path class="x" d="M-10-26L10-2M10-26L-10-2" stroke="#c4524a" stroke-width="3.5" stroke-linecap="round" opacity="0"/>
  </g>`;
const tgPath = $('tgPath'), tgRun = $('tgRunner'), tgLen = tgPath.getTotalLength();
const TG_COL = { A: '#0f9d8f', B: '#e0486a' };
const tgText = n => n === 1 ? 'Attack at dawn!' : n === 2 ? 'Got it: dawn.' : `Got your #${n - 1}.`;
let tg, tgP = .3;
function tgReset(){
  tg = { d: 0, tries: 0, busy: false, n: 0 };
  tgRun.setAttribute('opacity', 0);
  $('tgLog').innerHTML = '<li class="empty">No messengers sent yet.</li>';
  tgKnow();
  $('tgMsg').innerHTML = 'Both armies must attack <b>together</b>, or they lose. General A picks a time and sends a messenger through the valley, past the enemy city, where messengers can be <b>captured</b>.';
  $('tgSend').disabled = false;
}
// "B knows the plan", "A knows that B knows the plan", ... in first person for general g
function tgFact(k, g){
  let f = 'the plan';
  for (let i = 1; i <= k; i++) f = `${i % 2 ? 'B' : 'A'} knows that ${f}`;
  f = f.replace(/ that the plan$/, ' the plan').replace(new RegExp(g + ' knows', 'g'), 'I know');
  return f.charAt(0).toUpperCase() + f.slice(1) + '.';
}
function tgKnow(){
  const d = tg.d, o = { A: 'B', B: 'A' };
  const line = g => {
    const k = g === 'B' ? (d % 2 ? d : d - 1) : (d % 2 ? d - 1 : d);   // last message this general received
    let known = k <= 0 ? (g === 'A' ? 'I know the plan: attack at dawn.' : '<i>Knows nothing yet.</i>')
              : k <= 4 ? tgFact(k, g) : `My knowledge is <b>${k} levels deep</b>.`;
    let doubt;
    if (d === 0) doubt = g === 'A' ? 'But does B know it? Nothing has arrived yet.' : '';
    else if ((d % 2 ? 'A' : 'B') === g) doubt = `But did my messenger #${d} arrive? <b>I can't know</b>, so maybe ${o[g]} holds back.`;
    else doubt = `But ${o[g]} doesn't know that #${d} arrived. <b>Without a reply, ${o[g]} may hold back.</b>`;
    return known + (doubt ? ' ' + doubt : '');
  };
  $('tgKa').innerHTML = line('A'); $('tgKb').innerHTML = line('B');
}
function tgLog(n, from, ok){
  const log = $('tgLog'); log.querySelector('.empty')?.remove();
  const li = document.createElement('li');
  if (!ok) li.className = 'lost';
  li.innerHTML = `<span class="n">#${n}</span><span class="d ${from.toLowerCase()}">${from}→${from === 'A' ? 'B' : 'A'}</span><span class="t">${tgText(n)}</span>${ok ? '<span class="ok">✓</span>' : '<span class="x">✗</span>'}`;
  log.append(li); log.scrollTop = log.scrollHeight;
}
function tgSend(){
  if (tg.busy) return;
  const n = tg.d + 1, from = n % 2 ? 'A' : 'B', to = from === 'A' ? 'B' : 'A';
  const lost = Math.random() < tgP;
  tg.busy = true; $('tgSend').disabled = true;
  tgRun.querySelector('.torso').setAttribute('stroke', TG_COL[from]);
  tgRun.querySelector('.dir').setAttribute('transform', from === 'A' ? 'scale(1.3)' : 'scale(-1.3 1.3)');
  tgRun.classList.add('run');
  const x = tgRun.querySelector('.x'); x.setAttribute('opacity', 0);
  tgRun.setAttribute('opacity', 1);
  const end = lost ? .5 : 1, dur = (matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : 2600) * end, t0 = performance.now();
  $('tgMsg').innerHTML = `Messenger <b>#${n}</b> runs from ${from} to ${to}: <i>“${tgText(n)}”</i>`;
  const frame = now => {
    const t = Math.min(1, (now - t0) / dur) * end, u = from === 'A' ? t : 1 - t;
    const pt = tgPath.getPointAtLength(u * tgLen);
    tgRun.setAttribute('transform', `translate(${pt.x} ${pt.y})`);
    if (t < end) return requestAnimationFrame(frame);
    tgRun.classList.remove('run');
    if (lost) {
      x.setAttribute('opacity', 1);
      tgLog(n, from, false);
      $('tgMsg').innerHTML = `Messenger <b>#${n}</b> was <b>captured</b> at the city. ${from} hears nothing back, but silence could mean a lost messenger <i>or</i> a lost reply. All ${from} can do is send again.`;
    } else {
      tg.d = n; tgRun.setAttribute('opacity', 0);
      tgLog(n, from, true); tgKnow();
      $('tgMsg').innerHTML = n >= 4
        ? `Messenger <b>#${n}</b> arrived. See the pattern? Every message only moves the doubt to the other side. <b>No number of messengers ends it.</b>`
        : n === 1
        ? `B got the plan! But A can't tell whether it arrived, so B must confirm, and that confirmation can be lost too.`
        : `Messenger <b>#${n}</b> arrived. Now ${from} is the one waiting for an answer.`;
    }
    setTimeout(() => { tg.busy = false; $('tgSend').disabled = false; }, lost ? 500 : 0);
  };
  requestAnimationFrame(frame);
}
$('tgSeg').querySelectorAll('button').forEach(b => b.onclick = () => {
  tgP = +b.dataset.p;
  $('tgSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
});
$('tgSend').onclick = tgSend;
$('tgReset').onclick = tgReset;
tgReset();

/* ================= SLIDE: SIGNALS ================= */
const sgLines = renderCode($('sgCode'), `volatile sig_atomic_t hits = 0;

void on_sigint(int sig) {     // the handler
  hits++;                     // keep it tiny!
}

int main(void) {
  signal(SIGINT, on_sigint);  // on Ctrl+C: call on_sigint
  for (long i = 0; ; i++)
    work(i);                  // the normal job
}`);
const sgProc = $('sgProc'), sgOut = $('sgOut');
let sg = { st: 'run', i: 0, hits: 0, log: [] };
const sgRestart = document.createElement('button');
sgRestart.className = 'btn primary'; sgRestart.textContent = '↺ Restart'; sgRestart.hidden = true;
$('sgTerm').after(sgRestart);
function sgRender(msg){
  sgProc.className = 'sg-proc ' + sg.st;
  $('sgSt').textContent = sg.st === 'run' ? 'running' : sg.st === 'hnd' ? 'in signal handler' : 'terminated';
  $('sgI').textContent = sg.i;
  $('sgHits').textContent = sg.hits;
  markLines(sgLines, sg.st === 'hnd' ? { lk: [2, 3, 4] } : sg.st === 'run' ? { pa: [9] } : {});
  sgOut.innerHTML = ['<span class="dim">$ ./worker &amp;   # PID 4711</span>', ...sg.log].slice(-4).join('\n');
  ['sgInt', 'sgTerm'].forEach(id => $(id).disabled = sg.st !== 'run');
  sgRestart.hidden = sg.st !== 'dead';
  if (msg) $('sgMsg').innerHTML = msg;
}
setInterval(() => { if (isOn('signals') && sg.st === 'run') { sg.i += 7; $('sgI').textContent = sg.i; } }, 90);
/* Greek fire beacons at the bottom of the slide: a distant hill on the left, a close one on the right */
(function buildBeacons(){
  const fire = (x, y, k) => `
    <g class="smoke"><circle cx="${x}" cy="${y - 34 * k}" r="${6 * k}"/><circle cx="${x + 5 * k}" cy="${y - 48 * k}" r="${8 * k}"/><circle cx="${x - 3 * k}" cy="${y - 64 * k}" r="${10 * k}"/></g>
    <path class="flame" d="M${x} ${y - 30 * k}C${x + 10 * k} ${y - 18 * k} ${x + 9 * k} ${y - 4 * k} ${x} ${y}C${x - 9 * k} ${y - 4 * k} ${x - 10 * k} ${y - 18 * k} ${x} ${y - 30 * k}Z" fill="#f0882a"/>
    <path class="flame" d="M${x} ${y - 18 * k}C${x + 5 * k} ${y - 11 * k} ${x + 5 * k} ${y - 3 * k} ${x} ${y}C${x - 5 * k} ${y - 3 * k} ${x - 5 * k} ${y - 11 * k} ${x} ${y - 18 * k}Z" fill="#ffd34d"/>`;
  const cypress = (x, y, h, c) => `<path d="M${x} ${y}V${y - 4}" stroke="#6e5b3c" stroke-width="1.6"/><path d="M${x} ${y - h}C${x + h * .2} ${y - h * .6} ${x + h * .17} ${y - 6} ${x} ${y - 3}C${x - h * .17} ${y - 6} ${x - h * .2} ${y - h * .6} ${x} ${y - h}Z" fill="${c}"/>`;
  // far away: small, pale, hazy
  $('sgFar').innerHTML = `
    <path d="M0 120V84C50 70 96 58 150 56C210 58 262 84 300 120Z" fill="#d3ddcc"/>
    ${cypress(92, 66, 18, '#aebda8')}${cypress(102, 64, 14, '#b6c4b0')}${cypress(214, 70, 16, '#aebda8')}
    <g class="tw">
      <path d="M142 56V40h16v16Z" fill="#d5d0c4"/><path d="M142 46h16M150 40v6M146 46v10M154 46v10" stroke="#c4bdae" stroke-width=".8"/>
      <path d="M138 40h24l-3 4h-18Z" fill="#a69c8a"/>
      ${fire(150, 39, .55)}
    </g>`;
  // close by: big, saturated, detailed
  $('sgNear').innerHTML = `
    <path d="M0 170C36 126 104 98 186 94C260 92 312 112 340 128V170Z" fill="#b2c993"/>
    <path d="M40 170C80 142 140 126 200 126C260 128 300 142 340 154V170Z" fill="#a4bd85"/>
    <path d="M232 120l10-6 12 4 4 7-26 1Z M96 140l8-5 10 3 3 5-21 1Z" fill="#c9c1ad"/>
    ${cypress(66, 140, 52, '#5f7d4f')}${cypress(84, 132, 40, '#6b8a59')}${cypress(300, 126, 46, '#5f7d4f')}
    <g class="tw">
      <path d="M158 100V40h52v60Z" fill="#ddd3bb"/>
      <path d="M158 55h52M158 70h52M158 85h52M175 40v15M193 55v15M175 70v15M193 85v15M166 40v15M201 70v15" stroke="#c4b89a" stroke-width="1.2"/>
      <path d="M154 40h60v-8h-60Z" fill="#c9bd9f"/>
      <path d="M160 32h48l-8 9h-32Z" fill="#6e5b3c"/>
      <path d="M170 32l8-6M178 32l6-7M186 32l6-6M194 32l-4-7" stroke="#8a6a44" stroke-width="2.2" stroke-linecap="round"/>
      <rect x="178" y="80" width="12" height="20" rx="6" fill="#7a6a50"/>
      ${fire(184, 30, 1.25)}
    </g>`;
})();
let sgBT = [];
function sgBeacon(){
  sgBT.forEach(clearTimeout); sgBT = [];
  const tw = [$('sgFar').querySelector('.tw'), $('sgNear').querySelector('.tw')];
  tw.forEach(t => t.classList.remove('lit'));
  tw.forEach((t, i) => sgBT.push(setTimeout(() => t.classList.add('lit'), 60 + i * 700)));
  sgBT.push(setTimeout(() => tw.forEach(t => t.classList.remove('lit')), 60 + 700 + 2600));
}
async function sgInt(){
  if (sg.st !== 'run') return;
  sgBeacon();
  sg.st = 'hnd'; sg.log.push('^C');
  sgRender('The kernel <b>interrupts</b> the loop in the middle of <code>work(i)</code> and jumps into <code>on_sigint</code>. The counter is frozen while the handler runs.');
  await sleep(900);
  sg.hits++; $('sgHits').textContent = sg.hits;
  await sleep(900);
  if (sg.st !== 'hnd') return;
  sg.st = 'run';
  sgRender('The handler returns and the loop <b>continues exactly where it was</b>. Because there is a handler, Ctrl+C no longer stops this program.');
}
function sgTerm(){
  if (sg.st !== 'run') return;
  sgBeacon();
  sg.st = 'dead'; sg.log.push('$ kill 4711', '<span class="er">[1]+ Terminated   ./worker</span>');
  sgRender('There is no handler for <code>SIGTERM</code>, so the <b>default action</b> runs: terminate. A careful program would catch it to save its work first; this is how the system asks programs to shut down.');
}
sgRestart.onclick = () => { sg = { st: 'run', i: 0, hits: 0, log: [] }; sgRender('Restarted. The process is busy counting. Send it a signal.'); };
$('sgInt').onclick = sgInt;
$('sgTerm').onclick = sgTerm;
sgRender();

/* ================= SLIDE: POLLING VS INTERRUPTS ================= */
const PL_N = 30, PL_EVERY = 4, PL_ISR = 2;
let plMode = 'poll', plKey = 9, plTimer = null;
const plLine = $('plLine'), plKeyRow = $('plKey');
plLine.innerHTML = '<i></i>'.repeat(PL_N);
function plSim(mode, K){
  const t = [];
  let since = 0, pending = false, isr = 0, handled = -1;
  for (let i = 0; i < PL_N; i++) {
    if (i === K) { if (mode === 'irq') isr = PL_ISR; else pending = true; }
    if (isr > 0) { t.push('isr'); isr--; if (handled < 0) handled = i; continue; }
    if (mode === 'poll' && since === PL_EVERY - 1) {
      t.push('chk'); since = 0;
      if (pending) { pending = false; isr = PL_ISR; }
      continue;
    }
    t.push('work'); since++;
  }
  return { t, handled };
}
function plRun(newKey = true){
  clearInterval(plTimer);
  if (newKey) plKey = 6 + Math.floor(Math.random() * 14);
  const { t, handled } = plSim(plMode, plKey);
  const cells = [...plLine.children];
  cells.forEach(c => c.className = '');
  plKeyRow.innerHTML = '';
  $('plStats').innerHTML = '';
  let i = 0;
  const tick = () => {
    if (i >= PL_N) {
      clearInterval(plTimer);
      const work = t.filter(x => x === 'work').length, chk = t.filter(x => x === 'chk').length;
      $('plStats').innerHTML = `
        <div><span>useful work</span><b class="${chk ? 'bad' : 'good'}">${work} / ${PL_N}</b></div>
        <div><span>wasted checks</span><b class="${chk ? 'bad' : 'good'}">${chk}</b></div>
        <div><span>delay until handled</span><b class="${handled - plKey ? 'bad' : 'good'}">${handled - plKey} slots</b></div>`;
      return;
    }
    cells[i].className = t[i];
    if (i === plKey) plKeyRow.insertAdjacentHTML('beforeend', `<div class="k" style="grid-column:${i + 1}">↑<br>key</div>`);
    if (i === handled && handled !== plKey) plKeyRow.insertAdjacentHTML('beforeend', `<div class="h" style="grid-column:${i + 1}">↑<br>noticed</div>`);
    i++;
  };
  plTimer = setInterval(tick, 70);
}
document.querySelectorAll('[data-name="interrupts-intro"] .seg button').forEach(b => b.onclick = () => {
  plMode = b.dataset.m;
  document.querySelectorAll('[data-name="interrupts-intro"] .seg button').forEach(x => x.classList.toggle('on', x === b));
  plRun(false);   // same key press, other strategy: a fair comparison
});
$('plRun').onclick = () => plRun(true);
plRun(true);

/* ================= SLIDE: INTERRUPT FLOW ================= */
const ifSvg = $('ifSvg');
(function buildFlow(){
  const prog = ['0x100  mov r1, 5', '0x104  add r1, r2', '0x108  cmp r1, 9', '0x10c  jne 0x100'];
  const vt = ['#0    divide error', '#14   page fault', '#33   keyboard → 0x9000', '#128  system call'];
  const isr = ['in  al, 0x60  ; read key', 'store key in buffer', 'send EOI to controller', 'iret          ; return'];
  ifSvg.innerHTML = `
    <defs><marker id="ifArr" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#6f58e0"/></marker></defs>
    <rect class="box" id="ifKb" x="10" y="20" width="160" height="90" rx="10"/>
    <text class="ttl" x="90" y="54" text-anchor="middle">⌨️ Keyboard</text>
    <text class="fade" id="ifPress" x="90" y="84" text-anchor="middle" style="fill:#c4524a;font-weight:700">key pressed!</text>
    <path class="wire" id="ifWire" d="M170 65H248"/>
    <text class="mono" x="209" y="54" text-anchor="middle">IRQ 1</text>

    <rect class="box" id="ifCpu" x="250" y="15" width="200" height="140" rx="10"/>
    <text class="ttl" x="350" y="40" text-anchor="middle">CPU</text>
    <text class="mono" x="268" y="72">PC   = <tspan id="ifPc" style="font-weight:700">0x104</tspan></text>
    <text class="mono" x="268" y="98">mode = <tspan id="ifMode">user</tspan></text>
    <text class="mono" x="268" y="124">runs   <tspan id="ifRuns">program</tspan></text>

    <rect class="box" id="ifVt" x="480" y="15" width="230" height="140" rx="10"/>
    <text class="ttl" x="595" y="40" text-anchor="middle">Interrupt vector table</text>
    ${vt.map((v, k) => `<rect class="row" id="ifVt${k}" x="488" y="${52 + k * 24}" width="214" height="22" rx="4"/><text class="mono" x="496" y="${68 + k * 24}">${v}</text>`).join('')}

    <rect class="box" x="10" y="185" width="220" height="155" rx="10"/>
    <text class="ttl" x="120" y="210" text-anchor="middle">Program</text>
    ${prog.map((p, k) => `<text class="mono" x="40" y="${240 + k * 26}">${p}</text>`).join('')}
    <path class="pc" id="ifArrow" d="M20 228l12 7-12 7z"/>

    <rect class="box" id="ifStack" x="250" y="185" width="200" height="155" rx="10"/>
    <text class="ttl" x="350" y="210" text-anchor="middle">Kernel stack</text>
    <g class="fade" id="ifSaved">
      ${['saved PC = 0x108', 'saved registers', 'saved flags'].map((s, k) => `<rect x="270" y="${226 + k * 34}" width="160" height="28" rx="5" fill="#fdf0dc" stroke="#e8c07a"/><text class="mono" x="350" y="${245 + k * 34}" text-anchor="middle">${s}</text>`).join('')}
    </g>

    <rect class="box" id="ifIsr" x="480" y="185" width="230" height="155" rx="10"/>
    <text class="ttl" x="595" y="210" text-anchor="middle">Keyboard ISR @ 0x9000</text>
    ${isr.map((s, k) => `<text class="mono" x="494" y="${240 + k * 26}" style="font-size:12.5px">${s}</text>`).join('')}

    <path class="lnk" id="ifL1" d="M350 155V182" marker-end="url(#ifArr)"/>
    <path class="lnk" id="ifL2" d="M595 155V182" marker-end="url(#ifArr)"/>`;
})();
const IF = [
  { pc: '0x104', at: 1, msg: 'The CPU is executing the program. The program counter (PC) points at <code>add</code>.' },
  { pc: '0x104', at: 1, irq: 1, msg: 'You press a key. The keyboard controller raises its <b>interrupt request</b> line (IRQ 1). The CPU checks this line between instructions.' },
  { pc: '0x108', at: 2, irq: 1, msg: 'The CPU doesn\'t stop halfway: it <b>finishes</b> <code>add</code> first. The next instruction would be the one at 0x108.' },
  { pc: '0x108', at: 2, irq: 1, save: 1, mode: 'kernel', msg: 'It saves where it was: PC, registers and flags go onto the <b>kernel stack</b>. It also switches to <b>kernel mode</b>.' },
  { pc: '0x108', at: 2, save: 1, mode: 'kernel', vt: 1, msg: 'It looks up entry 33 in the <b>interrupt vector table</b> (on x86: the IDT). It maps each interrupt number (vector) to the address of its handler.' },
  { pc: '0x9000', at: 2, save: 1, mode: 'kernel', vt: 1, isr: 1, runs: 'keyboard ISR', msg: 'It runs the <b>ISR</b>: read the key code from the keyboard, put it in a buffer for the program that will want it, tell the interrupt controller it\'s done (EOI), and return with <code>iret</code>.' },
  { pc: '0x108', at: 2, restore: 1, msg: '<code>iret</code> takes the saved state back off the stack: registers, flags and PC = 0x108. Back in <b>user mode</b>.' },
  { pc: '0x108', at: 2, done: 1, msg: 'The program continues with <code>cmp</code>, <b>as if nothing had happened</b>. It never noticed the interruption, only that a few microseconds passed.' },
];
let ifAt = 0;
function ifRender(){
  const s = IF[ifAt], on = (id, v) => $(id).classList.toggle('on', !!v);
  $('ifPc').textContent = s.pc;
  $('ifMode').textContent = s.mode || 'user';
  $('ifRuns').textContent = s.runs || 'program';
  $('ifArrow').style.transform = `translateY(${s.at * 26}px)`;
  on('ifWire', s.irq); on('ifPress', s.irq); on('ifKb', s.irq);
  on('ifSaved', s.save); on('ifStack', s.save); on('ifL1', s.save && !s.vt);
  $('ifVt2').classList.toggle('on', !!s.vt); on('ifVt', s.vt); on('ifL2', s.vt);
  on('ifIsr', s.isr);
  on('ifCpu', s.mode === 'kernel');
  [...$('ifList').children].forEach((li, k) => li.className = k + 1 < ifAt ? 'done' : k + 1 === ifAt ? 'cur' : '');
  $('ifMsg').innerHTML = s.msg;
  $('ifStep').textContent = ifAt === IF.length - 1 ? '↺ Again' : 'Step ›';
}
function ifStep(){ ifAt = (ifAt + 1) % IF.length; ifRender(); }
$('ifStep').onclick = ifStep;
$('ifReset').onclick = () => { ifAt = 0; ifRender(); };
ifRender();

/* ================= SLIDE: PRIORITIES (nested interrupts) ================= */
const PR_T = 48, PR_LEN = { l: 8, h: 4 }, PR_LV = { P: 0, l: 1, h: 2 };
const PR_NAME = { P: 'program', l: 'low ISR', h: 'high ISR' };
const PR_LANES = [['h', 'high ISR'], ['l', 'low ISR'], ['P', 'program']];
$('prLanes').innerHTML = PR_LANES.map(([k, n]) => `<div class="ln">${n}</div>` + `<i data-l="${k}"></i>`.repeat(PR_T)).join('');
const prCells = {};
PR_LANES.forEach(([k]) => prCells[k] = [...$('prLanes').querySelectorAll(`i[data-l="${k}"]`)]);
let pr, prTimer = null;
function prReset(){
  clearInterval(prTimer); prTimer = null;
  pr = { t: 0, stack: [{ k: 'P' }], pend: [], req: [], script: {} };
  Object.values(prCells).flat().forEach(c => c.className = '');
  prRender('Fire an interrupt, or press <b>▶ Demo</b>: low, then high during the low one, then another low.');
}
function prStart(k){
  pr.stack.push({ k, left: PR_LEN[k] });
}
function prTick(){
  if (pr.t >= PR_T) { clearInterval(prTimer); prTimer = null; prRender('The timeline is full. Press <b>Reset</b> to start over.'); return; }
  let msg = null;
  (pr.script[pr.t] || []).forEach(k => pr.req.push(k));
  pr.req.splice(0).forEach(k => {
    const top = pr.stack[pr.stack.length - 1];
    if (PR_LV[k] > PR_LV[top.k]) {
      msg = top.k === 'P' ? `${PR_NAME[k]} arrives: the program is paused and saved, the ISR runs.`
        : `${PR_NAME[k]} arrives while the ${PR_NAME[top.k]} runs. Higher priority: the low ISR is <b>interrupted</b> and saved, the high one runs first.`;
      prStart(k);
    } else {
      pr.pend.push(k);
      msg = `${PR_NAME[k]} arrives, but the CPU is busy with ${PR_NAME[top.k]} (same or higher priority). The request stays <b>pending</b>.`;
    }
  });
  const top = pr.stack[pr.stack.length - 1];
  const inStack = k => pr.stack.some(s => s.k === k);
  PR_LANES.forEach(([k]) => {
    const c = prCells[k][pr.t];
    c.className = top.k === k ? (k === 'P' ? 'p' : k) : inStack(k) ? 's' : pr.pend.includes(k) ? 'w' : '';
  });
  if (top.k !== 'P' && --top.left === 0) {
    pr.stack.pop();
    let nt = pr.stack[pr.stack.length - 1];
    const p = pr.pend.sort((a, b) => PR_LV[b] - PR_LV[a])[0];
    if (p && PR_LV[p] > PR_LV[nt.k]) { pr.pend.shift(); prStart(p); msg = `${PR_NAME[top.k]} done. The pending ${PR_NAME[p]} can run now.`; }
    else msg = nt.k === 'P' ? `${PR_NAME[top.k]} done. Nothing else is waiting: the <b>program continues</b> where it was interrupted.`
      : `${PR_NAME[top.k]} done. The saved ${PR_NAME[nt.k]} <b>continues</b> where it stopped.`;
  }
  pr.t++;
  prRender(msg);
}
function prRender(msg){
  const top = pr.stack[pr.stack.length - 1];
  $('prRun').textContent = PR_NAME[top.k];
  $('prStack').textContent = pr.stack.slice(0, -1).map(s => PR_NAME[s.k]).reverse().join(' ← ') || '–';
  $('prPend').textContent = pr.pend.map(k => PR_NAME[k]).join(', ') || '–';
  if (msg) $('prMsg').innerHTML = msg;
}
function prEnsure(){ if (!prTimer && pr.t < PR_T) prTimer = setInterval(() => { if (isOn('priorities')) prTick(); }, 230); }
function prFire(k){ if (pr.t >= PR_T) return; pr.req.push(k); prEnsure(); }
function prDemo(){ prReset(); pr.script = { 3: ['l'], 7: ['h'], 9: ['l'] }; prEnsure(); }
$('prLow').onclick = () => prFire('l');
$('prHigh').onclick = () => prFire('h');
$('prReset').onclick = prReset;
$('prDemo').onclick = prDemo;
prReset();

/* ================= SLIDE: EXCEPTION KINDS ================= */
function ekDraw(svg, kind, color){
  const box = (x, lbl, hot) => `<rect x="${x}" y="86" width="72" height="30" rx="5" fill="${hot ? '#fbefed' : '#f4f4f2'}" stroke="${hot ? '#c4524a' : '#d0d0cc'}" stroke-width="1.5"/><text x="${x + 36}" y="105" text-anchor="middle">${lbl}</text>`;
  const back = { fault: 'M150 40C154 58 150 68 144 84', trap: 'M162 40C204 46 218 62 222 84', abort: 'M182 23H214' }[kind];
  svg.innerHTML = `
    <defs><marker id="ek-${kind}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="${color}"/></marker></defs>
    ${box(6, 'instr i−1')}${box(94, 'instr i', true)}${box(182, 'instr i+1')}
    <rect x="80" y="8" width="100" height="30" rx="6" fill="#fff" stroke="${color}" stroke-width="2"/>
    <text x="130" y="28" text-anchor="middle" style="font-weight:700">handler</text>
    <path d="M118 84C112 64 110 54 112 40" fill="none" stroke="#8591a8" stroke-width="2" marker-end="url(#ek-${kind})" style="stroke:${color};opacity:.55"/>
    <path d="${back}" fill="none" stroke="${color}" stroke-width="2.6" marker-end="url(#ek-${kind})"/>
    ${kind === 'abort' ? `<text x="236" y="31" text-anchor="middle" style="font-size:22px;fill:${color};font-weight:700">✗</text>` : ''}`;
}
ekDraw($('ekFault'), 'fault', '#0f9d8f');
ekDraw($('ekTrap'), 'trap', '#6f58e0');
ekDraw($('ekAbort'), 'abort', '#c4524a');

/* ================= SLIDE: BIG PICTURE ================= */
const bpSvg = $('bpSvg');
const BP_N = {
  hw:  { x: 10,  y: 30,  w: 190, h: 80,  t: 'Hardware', s: 'keyboard · timer · disk' },
  cpu: { x: 10,  y: 230, w: 190, h: 80,  t: 'Instruction', s: 'of the running process' },
  irq: { x: 250, y: 30,  w: 170, h: 80,  t: 'Interrupt', s: 'asynchronous' },
  exc: { x: 250, y: 230, w: 170, h: 80,  t: 'Exception', s: 'fault · trap · abort' },
  krn: { x: 470, y: 110, w: 170, h: 120, t: 'Kernel', s: 'ISR / exception handler', krn: 1 },
  sig: { x: 700, y: 10,  w: 190, h: 80,  t: 'Signal', s: 'to a process' },
  res: { x: 700, y: 130, w: 190, h: 80,  t: 'Back to program', s: 'same or next instruction' },
  sch: { x: 700, y: 250, w: 190, h: 80,  t: 'Scheduler', s: 'runs another process' },
};
const BP_E = {
  'hw-irq': 'M200 70H246', 'cpu-exc': 'M200 270H246',
  'irq-krn': 'M420 70C452 70 440 145 466 145', 'exc-krn': 'M420 270C452 270 440 195 466 195',
  'krn-sig': 'M640 140C672 140 664 50 696 50', 'krn-res': 'M640 170H696', 'krn-sch': 'M640 200C672 200 664 290 696 290',
};
bpSvg.innerHTML = `
  <defs>
    <marker id="bpA" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#d0d0cc"/></marker>
    <marker id="bpAOn" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5L0 10z" fill="#6f58e0"/></marker>
  </defs>
  ${Object.entries(BP_E).map(([id, d]) => `<path class="ed" data-e="${id}" d="${d}" marker-end="url(#bpA)"/>`).join('')}
  ${Object.entries(BP_N).map(([id, n]) => `<g class="nd${n.krn ? ' krn' : ''}" data-n="${id}">
      <rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="12"/>
      <text class="t" x="${n.x + n.w / 2}" y="${n.y + n.h / 2 - 4}" text-anchor="middle">${n.t}</text>
      <text class="s" x="${n.x + n.w / 2}" y="${n.y + n.h / 2 + 18}" text-anchor="middle">${n.s}</text></g>`).join('')}
  <text class="zone" x="555" y="252" text-anchor="middle">KERNEL MODE</text>`;
const BP_S = {
  ctrlc: { path: ['hw', 'irq', 'krn', 'sig'], msg: '<b>Ctrl+C:</b> the keyboard raises an interrupt. The kernel\'s keyboard driver sees that Ctrl+C was typed into a terminal and sends <code>SIGINT</code> to the program running in it. Hardware interrupt → kernel → signal.' },
  timer: { path: ['hw', 'irq', 'krn', 'sch'], msg: '<b>Timer tick:</b> a hardware timer interrupts the CPU every few milliseconds. The kernel checks whether the time slice is used up and lets the <b>scheduler</b> switch processes. This is how Round Robin can preempt a process that never gives up the CPU.' },
  pf:    { path: ['cpu', 'exc', 'krn', 'res'], msg: '<b>Page fault (valid address):</b> the instruction touches a page that is not in RAM. It\'s a <b>fault</b>: the kernel loads the page from disk, then the <b>same instruction runs again</b> and succeeds. The program notices nothing.' },
  segv:  { path: ['cpu', 'exc', 'krn', 'sig'], msg: '<b>Bad pointer:</b> the instruction accesses an address that doesn\'t belong to the process. The kernel can\'t fix this fault, so it sends <code>SIGSEGV</code>. Without a handler, the process dies with “Segmentation fault”.' },
  sys:   { path: ['cpu', 'exc', 'krn', 'res'], msg: '<b>System call:</b> <code>read()</code> executes a special instruction that <b>traps</b> into the kernel on purpose. The kernel does the work and returns to the <b>next</b> instruction. (If the data isn\'t there yet, the scheduler runs someone else in the meantime.)' },
};
const bpKeys = Object.keys(BP_S);
let bpCur = null;
function bpShow(s){
  bpCur = s;
  const p = BP_S[s].path, edges = p.slice(1).map((n, i) => p[i] + '-' + n);
  bpSvg.querySelectorAll('.nd').forEach(g => g.classList.toggle('on', p.includes(g.dataset.n)));
  bpSvg.querySelectorAll('.ed').forEach(e => {
    const on = edges.includes(e.dataset.e);
    e.classList.toggle('on', on);
    e.setAttribute('marker-end', on ? 'url(#bpAOn)' : 'url(#bpA)');
  });
  document.querySelectorAll('#bpBtns .btn').forEach(b => b.classList.toggle('on', b.dataset.s === s));
  $('bpMsg').innerHTML = BP_S[s].msg;
}
document.querySelectorAll('#bpBtns .btn').forEach(b => b.onclick = () => bpShow(b.dataset.s));

/* ================= SPACE KEY PER SLIDE ================= */
const SPACE = {
  'intro': inPlay,
  'fork': fkStep,
  'shm': shCycle,
  'pipes': ppWrite,
  'sockets': skStep,
  'two-generals': tgSend,
  'signals': sgInt,
  'interrupts-intro': () => plRun(true),
  'interrupt-flow': ifStep,
  'priorities': prDemo,
  'big-picture': () => bpShow(bpKeys[(bpKeys.indexOf(bpCur) + 1) % bpKeys.length]),
};

/* ================= START ================= */
const ON_ENTER = { 'intro': inPlay };
const k0 = names.indexOf(location.hash.slice(1));
go(k0 >= 0 ? k0 : 0);
})();
