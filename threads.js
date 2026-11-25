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
  else if (key === ' ' && PT_SLIDES.includes(names[cur])) { if (e) e.preventDefault(); ptToggle(); }
  else if (key === ' ' && names[cur] === 'process') { if (e) e.preventDefault(); prRun(); }
  else if (key === ' ' && names[cur] === 'pcb') { if (e) e.preventDefault(); pcbNext(); }
  else if (key === ' ' && names[cur] === 'pthreads') { if (e) e.preventDefault(); pcRun(); }
  else if (key === ' ' && names[cur] === 'race') { if (e) e.preventDefault(); rcStep(); }
  else if (key === ' ' && names[cur] === 'mutex') { if (e) e.preventDefault(); mxStep(); }
  else if (key === ' ' && names[cur] === 'atomics') { if (e) e.preventDefault(); atStep(); }
  else if (key === ' ' && names[cur] === 'local-sum') { if (e) e.preventDefault(); lsStep(); }
  else if (key === ' ' && names[cur] === 'sem-problem') { if (e) e.preventDefault(); simProblem.run(); }
  else if (key === ' ' && names[cur] === 'semaphore') { if (e) e.preventDefault(); simSem.run(); }
}
window.addEventListener('keydown', e => { if (e.target.tagName !== 'INPUT') onKey(e.key, e); });
window.addEventListener('message', e => { if (e.data && e.data.type === 'key') onKey(e.data.key); });

// escapes text for use inside HTML
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ================= SLIDE: WHAT IS A PROCESS ================= */
const prTiles = document.getElementById('prTiles'), prDetail = document.getElementById('prDetail');
const prRunBtn = document.getElementById('prRun'), prFile = document.getElementById('prFile');
const MAX_PROCS = 4;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let prList = [], prSel = null, prNextPid = 2301, prLast = -1;
const STATE_TXT = { new: 'New', ready: 'Ready', running: 'Running', waiting: 'Waiting', terminated: 'Terminated' };
const pad8 = n => '0x' + n.toString(16).padStart(8, '0');

function prRun(){
  if (prList.filter(p => p.state !== 'terminated').length >= MAX_PROCS) return;
  const p = { pid: prNextPid++, state: 'new', age: 0, pc: 0x401000, frames: 1, heap: 4,
              files: ['stdin', 'stdout', 'stderr'], arriving: !reduced };
  prList.push(p);
  prSel = p;
  prRender();
  if (p.arriving) flyIn(p);
}
prRunBtn.onclick = prRun;

// a copy of the file flies from the disk into its slot in RAM
function flyIn(p){
  const tile = prTiles.querySelector(`[data-pid="${p.pid}"]`);
  const from = prFile.getBoundingClientRect(), to = tile.getBoundingClientRect();
  const g = prFile.cloneNode(true);
  g.removeAttribute('id');
  g.classList.add('pr-ghost');
  Object.assign(g.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px' });
  document.body.appendChild(g);
  const dx = to.left - from.left, dy = to.top - from.top;
  g.animate([
    { transform: 'translate(0,0) scale(1)', opacity: 1 },
    { transform: `translate(${dx}px,${dy}px) scale(${Math.min(1, to.width / from.width)})`, opacity: .4 },
  ], { duration: 650, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' }).finished.then(() => {
    g.remove();
    p.arriving = false;
    prRender();
  });
}

function prKill(){
  if (!prSel || prSel.state === 'terminated') return;
  const p = prSel;
  p.state = 'terminated';
  prRender();
  setTimeout(() => {
    prList = prList.filter(x => x !== p);
    if (prSel === p) prSel = prList.find(x => x.state !== 'terminated') || null;
    prRender();
  }, 900);
}

function prRender(){
  const alive = prList.filter(p => p.state !== 'terminated').length;
  prRunBtn.disabled = alive >= MAX_PROCS;
  prRunBtn.textContent = prList.length ? '▶ Run it again' : '▶ Run program';
  document.getElementById('prHint').style.visibility = prList.length > 1 ? 'visible' : 'hidden';

  prTiles.innerHTML = prList.length ? prList.map(p => `
    <button class="pr-tile${p === prSel ? ' sel' : ''}${p.arriving ? ' arriving' : ''}${p.state === 'terminated' ? ' dead' : ''}" data-pid="${p.pid}">
      <b>player</b><span class="muted" style="font-size:11px;font-family:var(--mono)">PID ${p.pid}</span>
      <span class="state st-${p.state}">${STATE_TXT[p.state]}</span>
    </button>`).join('')
    : '<div class="pr-empty">Empty. Nothing is running yet.</div>';
  prTiles.querySelectorAll('.pr-tile').forEach(b => b.onclick = () => {
    prSel = prList.find(p => p.pid === +b.dataset.pid); prRender();
  });

  const p = prSel;
  if (!p){
    prDetail.className = 'pr-detail empty';
    prDetail.innerHTML = '<p>The program is only a file on disk.<br>Press <b>Run program</b> to turn it into a process.</p>';
    return;
  }
  prDetail.className = 'pr-detail';
  const stackPx = 14 + p.frames * 12, heapPx = 14 + Math.min(70, p.heap * 1.1);
  prDetail.innerHTML = `
    <div>
      <div class="pr-sub">Address space</div>
      <div class="as">
        <div class="a-stack" style="flex:0 0 ${stackPx}px"><b>Stack ↓</b><small>${p.frames} call${p.frames > 1 ? 's' : ''}</small></div>
        <div class="a-free">free</div>
        <div class="a-heap" style="flex:0 0 ${heapPx}px"><b>Heap ↑</b><small>${p.heap} KB</small></div>
        <div class="a-data"><b>Data</b><small>globals</small></div>
        <div class="a-code"><b>Code</b><small>from the file</small></div>
      </div>
    </div>
    <div>
      <div class="pr-sub">PCB <span>(process control block)</span></div>
      <div class="pcb">
        <div><span>PID</span><em>${p.pid}</em></div>
        <div><span>State</span><em><span class="state st-${p.state}">${STATE_TXT[p.state]}</span></em></div>
        <div data-k="pc"><span>Program counter</span><em>${pad8(p.pc)}</em></div>
        <div><span>Stack pointer</span><em>${pad8(0x7ffde000 - p.frames * 0x40)}</em></div>
        <div><span>Open files</span><em>${p.files.join(', ')}</em></div>
        <div><span>Parent</span><em>shell (PID 1987)</em></div>
      </div>
      <button class="btn pr-kill" id="prKill"${p.state === 'terminated' ? ' disabled' : ''}>End process</button>
    </div>`;
  document.getElementById('prKill').onclick = prKill;
  if (p.state === 'running') prDetail.querySelector('[data-k=pc]').classList.add('flash');
}

// one CPU: every tick the running process gives the CPU to the next ready one (round robin)
function prTick(){
  if (names[cur] !== 'process' || document.hidden || !prList.length) return;
  const live = prList.filter(p => p.state !== 'terminated' && !p.arriving);
  live.forEach(p => {
    if (p.state === 'new' && ++p.age >= 1) p.state = 'ready';
    else if (p.state === 'waiting' && Math.random() < .5) p.state = 'ready';
  });
  const run = live.find(p => p.state === 'running');
  if (run) run.state = (live.length > 1 && Math.random() < .25) ? 'waiting' : 'ready';
  const ready = live.filter(p => p.state === 'ready');
  if (ready.length){
    const next = ready.find(p => p.pid > prLast) || ready[0];
    next.state = 'running';
    prLast = next.pid;
    next.pc += 4 * (1 + Math.floor(Math.random() * 6));
    next.frames = Math.max(1, Math.min(6, next.frames + (Math.random() < .5 ? -1 : 1)));
    if (next.heap < 64 && Math.random() < .5) next.heap += 4;
    if (next.files.length < 4 && Math.random() < .15) next.files.push('song.mp3');
  }
  prRender();
}
setInterval(prTick, 1000);
prRender();

/* ================= SLIDE: PCB SHENANIGANS ================= */
// a few real fields of Linux's struct task_struct; `to` = the structure it points to (or embeds)
const TS_ROWS = [
  { f: 'unsigned int __state;', k: 'state' },
  { f: 'pid_t pid, tgid;', k: 'pid' },
  { f: 'int prio, static_prio;', to: 'sched' },
  { f: 'struct sched_entity se;', to: 'sched' },
  { f: 'struct mm_struct *mm;', to: 'mm' },
  { f: 'struct files_struct *files;', to: 'files' },
  { f: 'struct fs_struct *fs;', to: 'fs' },
  { f: 'const struct cred *cred;', to: 'cred' },
  { f: 'struct signal_struct *signal;', to: 'signal' },
  { f: 'struct task_struct *parent;', to: 'tasks' },
  { f: 'struct list_head children;', to: 'tasks' },
  { f: 'struct list_head thread_node;', to: 'tasks' },
  { f: 'unsigned long nvcsw, nivcsw;', k: 'csw' },
  { f: 'struct thread_struct thread;', to: 'regs' },
  { f: 'char comm[16];', k: 'comm' },
  { f: '/* … about 700 more lines */', more: true },
];
const TS_SATS = {
  mm:     { side: 0, slot: 0, t: 'mm_struct',     d: ['memory map: code, heap,', 'stack, libraries'] },
  files:  { side: 0, slot: 1, t: 'files_struct',  d: ['table of open files', 'fd 0, 1, 2, 3 …'] },
  fs:     { side: 0, slot: 2, t: 'fs_struct',     d: ['current directory,', 'root directory'] },
  cred:   { side: 0, slot: 3, t: 'cred',          d: ['user and group IDs,', 'permissions'] },
  sched:  { side: 1, slot: 0, t: 'sched_entity',  d: ['vruntime: hello again, CFS!', '(EEVDF since Linux 6.6)'] },
  signal: { side: 1, slot: 1, t: 'signal_struct', d: ['signals, limits, shared', 'by the whole process'] },
  tasks:  { side: 1, slot: 2, t: 'other task_structs', d: ['parent, children,', 'sibling threads'] },
  regs:   { side: 1, slot: 3, t: 'thread_struct', d: ['saved CPU registers', '(for context switches)'] },
};
const svgNS = 'http://www.w3.org/2000/svg';
(function drawPcb(){
  const svg = document.getElementById('pcbSvg');
  const CX = 230, CW = 240, TOP = 10, HEAD = 34, RH = 22;
  const SW = 170, SH = 64, SY = [14, 120, 226, 332], SX = [14, 700 - 14 - SW];
  let out = '';
  // links first, so boxes sit on top of them
  TS_ROWS.forEach((r, i) => {
    if (!r.to) return;
    const s = TS_SATS[r.to], y = TOP + HEAD + i * RH + RH / 2;
    const x0 = s.side ? CX + CW : CX, x1 = s.side ? SX[1] : SX[0] + SW, y1 = SY[s.slot] + SH / 2;
    const mx = (x0 + x1) / 2 + (s.side ? 1 : -1) * ((i * 7) % 18);
    out += `<path class="lnk" data-to="${r.to}" d="M${x0},${y} C${mx},${y} ${mx},${y1} ${x1},${y1}"/>`;
  });
  const H = HEAD + TS_ROWS.length * RH + 30;
  out += `<g class="ts"><rect class="box" x="${CX}" y="${TOP}" width="${CW}" height="${H}" rx="10"/>` +
         `<text class="hd" x="${CX + 12}" y="${TOP + 22}">struct task_struct {</text>`;
  TS_ROWS.forEach((r, i) => {
    const y = TOP + HEAD + i * RH;
    out += `<g class="row${r.more ? ' more' : ''}" data-k="${r.to || r.k || ''}"><rect x="${CX + 4}" y="${y}" width="${CW - 8}" height="${RH}" rx="4"/>` +
           `<text x="${CX + 20}" y="${y + 15}">${esc(r.f)}</text></g>`;
  });
  out += `<text class="hd" x="${CX + 12}" y="${TOP + H - 12}">};</text></g>`;
  for (const [k, s] of Object.entries(TS_SATS)){
    const x = SX[s.side], y = SY[s.slot];
    out += `<g class="sat" data-k="${k}"><rect x="${x}" y="${y}" width="${SW}" height="${SH}" rx="9"/>` +
           `<text class="t" x="${x + 12}" y="${y + 21}">${s.t}</text>` +
           s.d.map((d, n) => `<text class="d" x="${x + 12}" y="${y + 38 + n * 13}">${esc(d)}</text>`).join('') + '</g>';
  }
  svg.innerHTML = out;
})();

const PID = 2301;
const PCB_CMDS = [
  { cmd: `cat /proc/${PID}/status`, hl: ['state', 'pid', 'comm', 'csw', 'cred', 'tasks'], out:
`<span class="k">Name:</span>   player
<span class="k">State:</span>  S (sleeping)
<span class="k">Tgid:</span>   2301
<span class="k">Pid:</span>    2301
<span class="k">PPid:</span>   1987
<span class="k">Uid:</span>    1000  1000  1000  1000
<span class="k">VmRSS:</span>      12844 kB
<span class="k">Threads:</span>        3
<span class="k">voluntary_ctxt_switches:</span>     418
<span class="k">nonvoluntary_ctxt_switches:</span>  23
<span class="m">… 50 more lines</span>` },
  { cmd: `cat /proc/${PID}/maps`, hl: ['mm'], out:
`<span class="m">address range              perm  mapped from</span>
00400000-00401000          r-xp  /usr/bin/player   <span class="m">← code</span>
00600000-00601000          rw-p  /usr/bin/player   <span class="m">← data</span>
00a00000-00a21000          rw-p  [heap]
7f3c1a000000-7f3c1a1c2000  r-xp  /usr/lib/libc.so.6
7ffde0000000-7ffde0021000  rw-p  [stack]
<span class="say">The same address space as on the previous slide, read straight from the <b>mm_struct</b>.</span>` },
  { cmd: `ls -l /proc/${PID}/fd`, hl: ['files'], out:
`0 -> /dev/pts/1          <span class="m">stdin</span>
1 -> /dev/pts/1          <span class="m">stdout</span>
2 -> /dev/pts/1          <span class="m">stderr</span>
3 -> /home/anna/song.mp3
4 -> socket:[48213]
<span class="say">Every open file has a number, the <b>file descriptor</b>. The table lives in <b>files_struct</b>.</span>` },
  { cmd: `readlink /proc/${PID}/cwd`, hl: ['fs'], out:
`/home/anna/music
<span class="say">The current working directory, kept in <b>fs_struct</b>.</span>` },
  { cmd: `cat /proc/${PID}/sched`, hl: ['sched'], out:
`player (2301, #threads: 3)
-------------------------------------------
<span class="k">se.exec_start</span>         :   81723402.118823
<span class="k">se.vruntime</span>           :      40221.554096
<span class="k">se.sum_exec_runtime</span>   :       1532.084214
<span class="k">nr_switches</span>           :            441
<span class="k">prio</span>                  :            120
<span class="say">The scheduler's view of the process: <b>vruntime</b> is the value CFS sorts by. Since Linux 6.6 the scheduler is <b>EEVDF</b>: it still tracks vruntime, but picks the task with the earliest virtual deadline.</span>` },
  { cmd: `ls /proc/${PID}/task`, hl: ['tasks'], out:
`2301  2302  2303
<span class="say">One folder per thread. In Linux <b>every thread has its own task_struct</b>. The threads of a process simply point to the same <b>mm</b> and <b>files</b>.</span>` },
];
const pcbCmds = document.getElementById('pcbCmds'), pcbOut = document.getElementById('pcbOut');
const pcbDiag = document.querySelector('.pcb-diag');
pcbCmds.innerHTML = PCB_CMDS.map((c, i) => `<button data-i="${i}">${c.cmd.replace(`/proc/${PID}/`, '…/')}</button>`).join('');
let pcbAt = -1;
function pcbShow(i){
  pcbAt = i;
  const c = PCB_CMDS[i], hl = new Set(c.hl);
  [...pcbCmds.children].forEach((b, k) => b.classList.toggle('on', k === i));
  pcbOut.innerHTML = `<span class="p">${c.cmd}</span>\n${c.out}`;
  pcbTry.textContent = c.cmd.replace(`/proc/${PID}/`, '/proc/self/');
  pcbDiag.classList.add('focus');
  pcbDiag.querySelectorAll('.sat, .lnk').forEach(el => el.classList.toggle('on', hl.has(el.dataset.k || el.dataset.to)));
  pcbDiag.querySelectorAll('.row').forEach(el => el.classList.toggle('on', hl.has(el.dataset.k)));
}
pcbCmds.querySelectorAll('button').forEach(b => b.onclick = () => pcbShow(+b.dataset.i));

// one-click copy of the "try it yourself" command
const pcbTry = document.getElementById('pcbTry'), pcbCopy = document.getElementById('pcbCopy');
function copyText(text){
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  // fallback for pages where the Clipboard API is unavailable
  const ta = Object.assign(document.createElement('textarea'), { value: text });
  ta.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } finally { ta.remove(); }
  return Promise.resolve();
}
let copyTimer;
pcbCopy.onclick = () => copyText(pcbTry.textContent).then(() => {
  pcbCopy.classList.add('ok');
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => pcbCopy.classList.remove('ok'), 1400);
}).catch(() => {});
function pcbNext(){ pcbShow((pcbAt + 1) % PCB_CMDS.length); }
pcbShow(0);

/* ================= SLIDES: PROCESS VS THREAD ================= */
const PT_SLIDES = ['pvt-process', 'pvt-thread'];   // both slides share one animation clock
const CODE = ['while (running) {', '  work();', '  counter++;', '}'];
const COUNTER_LINE = 2, WORK_LINE = 1;
const hex = n => '0x' + n.toString(16);

// builds one process box; returns its live state
function buildProc(el, { name, pid, base, threads }){
  el.innerHTML = `
    <div class="proc-h">${name}<span>PID ${pid}</span></div>
    <div class="shared">
      <div class="shared-t">${threads.length > 1 ? 'shared by all threads' : 'memory of this process'}</div>
      <div class="segs">
        <div class="seg code"><b>Code</b><ol class="lines" style="--n:${threads.length}">${CODE.map(l => `<li><span class="pcs"></span>${l.replace(/ /g, '&nbsp;')}</li>`).join('')}</ol></div>
        <div class="seg"><b>Data / heap</b><div class="var">counter = <span class="val">0</span></div></div>
      </div>
    </div>
    <div class="thrs" style="--n:${threads.length}">${threads.map(t => `
      <div class="thr" style="--c:${t.color}"><b>${t.name}<span>PC <em class="pc"></em></span></b>
        <div class="r">stack <em class="stk">main</em></div>
      </div>`).join('')}
    </div>`;
  const lines = [...el.querySelectorAll('.lines li')];
  const val = el.querySelector('.val');
  const thrEls = [...el.querySelectorAll('.thr')];
  return {
    lines, val, value: 0, base,
    threads: threads.map((t, i) => ({ ...t, el: thrEls[i], line: 0, next: 0 })),
  };
}

const procs = [
  buildProc(document.getElementById('procA'), { name: 'Process A', pid: 1204, base: 0x401000,
    threads: [{ name: 'Thread 1', color: '#0f9d8f', sp: 0x7ffd10, period: 900 }] }),
  buildProc(document.getElementById('procB'), { name: 'Process B', pid: 1205, base: 0x401000,
    threads: [{ name: 'Thread 1', color: '#6f58e0', sp: 0x7ffd10, period: 1250 }] }),
  buildProc(document.getElementById('procT'), { name: 'Process C', pid: 1310, base: 0x401000,
    threads: [
      { name: 'Thread 1', color: '#0f9d8f', sp: 0x7ffd10, period: 900 },
      { name: 'Thread 2', color: '#e0486a', sp: 0x7f8a20, period: 1150 },
      { name: 'Thread 3', color: '#d98200', sp: 0x7f4b30, period: 1400 },
    ] }),
];
// start the threads on different lines so they don't move in lockstep
procs[2].threads.forEach((t, i) => t.line = i);
procs[1].threads[0].line = 1;

function render(p){
  p.lines.forEach((li, k) => {
    const here = p.threads.filter(t => t.line === k);
    li.classList.toggle('on', here.length > 0);
    li.firstChild.innerHTML = here.map(t => `<i style="--c:${t.color}"></i>`).join('');
  });
  p.threads.forEach(t => {
    t.el.querySelector('.pc').textContent = hex(p.base + t.line * 4);
    t.el.querySelector('.stk').textContent = t.line === WORK_LINE ? 'main → work' : 'main';
  });
}
procs.forEach(render);

function step(p, t){
  t.line = (t.line + 1) % CODE.length;
  if (t.line === COUNTER_LINE){
    p.value++;
    p.val.textContent = p.value;
    p.val.style.setProperty('--c', t.color);
    p.val.classList.add('flash');
    requestAnimationFrame(() => requestAnimationFrame(() => p.val.classList.remove('flash')));
  }
}

let running = true, last = performance.now(), clock = 0;
const playBtns = document.querySelectorAll('.pt-play');
function ptToggle(){
  running = !running;
  playBtns.forEach(b => b.textContent = running ? 'Pause' : 'Play');
  last = performance.now();
}
playBtns.forEach(b => b.onclick = ptToggle);

function tick(now){
  const dt = Math.min(100, now - last); last = now;
  if (running && PT_SLIDES.includes(names[cur]) && !document.hidden){
    clock += dt;
    procs.forEach(p => {
      let changed = false;
      p.threads.forEach(t => {
        if (!t.next) t.next = clock + t.period * (0.5 + Math.random() * 0.5);
        if (clock >= t.next){ step(p, t); t.next = clock + t.period * (0.75 + Math.random() * 0.5); changed = true; }
      });
      if (changed) render(p);
    });
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

/* ================= SLIDE: CREATING PTHREADS ================= */
const C_KW = new Set(['return', 'for', 'if', 'while', 'else', 'void', 'int', 'long', 'double', 'char', 'const', 'struct', 'NULL']);
const C_TY = new Set(['pthread_t', 'pthread_mutex_t', 'sem_t', 'connection_t', 'size_t']);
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
// renders a C listing with line numbers into el; returns the line elements
function renderCode(el, src){
  el.innerHTML = src.map((l, i) => `<div class="ln"><span class="no">${i + 1}</span><span>${hlC(l) || ' '}</span></div>`).join('');
  return [...el.children];
}

const PC_SRC = `#include <pthread.h>
#include <stdio.h>
#define N       100000000
#define THREADS 4

double pi = 0.0;              // shared by all threads

void *worker(void *arg) {
    long id = (long)arg;
    for (long k = id; k < N; k += THREADS) {
        double term = (k % 2 ? -4.0 : 4.0) / (2 * k + 1);
        pi += term;
    }
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    for (long i = 0; i < THREADS; i++)
        pthread_create(&t[i], NULL, worker, (void *)i);
    for (int i = 0; i < THREADS; i++)
        pthread_join(t[i], NULL);
    printf("pi = %.8f\\n", pi);
}`.split('\n');
const pcLines = renderCode(document.getElementById('pcCode'), PC_SRC);

// Parameter blocks: an element with data-line="fn" holds a .pc-call with one <span data-a> per argument
// and .pc-args rows with the same data-a. wrapCall wraps the matching arguments in the code listing,
// wireParams links them so hovering a row (or a token in the call) lights up that argument everywhere.
function wrapCall(lineEl, srcLine, fn, ids){
  const s = srcLine.indexOf(fn + '(');
  if (s < 0) return;
  let depth = 0, e = s + fn.length;
  for (; e < srcLine.length; e++){
    if (srcLine[e] === '(') depth++;
    else if (srcLine[e] === ')' && --depth === 0) break;
  }
  const inner = srcLine.slice(s + fn.length + 1, e), args = [];
  for (let i = 0, d = 0, st = 0; i <= inner.length; i++){
    const ch = inner[i];
    if (ch === '(') d++; else if (ch === ')') d--;
    else if ((ch === ',' && d === 0) || i === inner.length){ args.push(inner.slice(st, i)); st = i + 1; }
  }
  lineEl.lastElementChild.innerHTML = hlC(srcLine.slice(0, s)) + `<span class="tk-fn">${fn}</span>(` +
    args.map((a, i) => a.match(/^\s*/)[0] + (ids[i] ? `<span class="pc-arg" data-a="${ids[i]}">${hlC(a.trim())}</span>` : hlC(a.trim()))).join(',') +
    ')' + hlC(srcLine.slice(e + 1));
}
function wireParams(scope, src, lines){
  scope.querySelectorAll('[data-line]').forEach(block => {
    const fn = block.dataset.line, li = src.findIndex(l => l.includes(fn + '('));
    const line = lines[li], ids = [...block.querySelectorAll('.pc-call [data-a]')].map(t => t.dataset.a);
    wrapCall(line, src[li], fn, ids);
    block.rewrap = newSrc => wrapCall(line, newSrc, fn, ids);
    const set = (a, on) => {
      block.querySelectorAll(`[data-a="${a}"]`).forEach(el => el.classList.toggle('on', on));
      line.querySelectorAll(`.pc-arg[data-a="${a}"]`).forEach(el => el.classList.toggle('on', on));
      line.classList.toggle('hov', on);
    };
    block.querySelectorAll('.pc-args > div, .pc-call [data-a]').forEach(el => {
      el.onmouseenter = () => set(el.dataset.a, true);
      el.onmouseleave = () => set(el.dataset.a, false);
    });
  });
}
wireParams(document.querySelector('[data-name=pthreads] .pc-side'), PC_SRC, pcLines);

// Simulation of running pi.c. Threads interleave at random; each pi += term is load+add, then store.
// Usually a thread does both back to back, but with probability PAUSE it is interrupted in between,
// other threads store meanwhile, and its late store overwrites their work: a lost update.
const PAUSE = 0.02;
function simulatePi(threads, n){
  let pi = 0, ver = 0, lost = 0, live = threads;
  const T = Array.from({ length: threads }, (_, id) => ({ k: id, loaded: false, reg: 0, seen: 0 }));
  while (live){
    const t = T[Math.floor(Math.random() * threads)];
    if (t.k >= n) continue;
    if (!t.loaded){
      t.reg = pi + (t.k % 2 ? -4 : 4) / (2 * t.k + 1);   // load + add
      t.seen = ver; t.loaded = true;
      if (Math.random() < PAUSE) continue;                // interrupted before the store
    }
    if (ver !== t.seen) lost++;                           // someone stored since our load
    pi = t.reg; ver++; t.loaded = false;                  // store
    t.k += threads;
    if (t.k >= n) live--;
  }
  return pi;
}

const pcOut = document.getElementById('pcOut');
const PC_HEAD = '<div class="p">gcc pi.c -o pi -pthread</div><div class="exp">expected   <b>pi = 3.14159264</b></div>';
pcOut.innerHTML = PC_HEAD + '<div class="n">press Run</div>';
let pcRuns = [];
function pcRun(){
  pcRuns.push(simulatePi(4, 200000));
  if (pcRuns.length > 3) pcRuns.shift();   // keep the terminal short enough for small screens
  pcOut.innerHTML = PC_HEAD + pcRuns.map(v => `<div class="p">./pi</div><div class="bad">pi = ${v.toFixed(8)}</div>`).join('');
}
document.getElementById('pcRun').onclick = pcRun;

/* ================= SLIDE: RACE CONDITION ================= */
// the worker loop from pi.c, with the critical section marked
const RC_SRC = PC_SRC.slice(PC_SRC.findIndex(l => l.startsWith('void *worker')),
                            PC_SRC.findIndex(l => l.startsWith('int main')) - 1);
const rcLines = renderCode(document.getElementById('rcCode'), RC_SRC);
const rcCrit = rcLines[RC_SRC.findIndex(l => l.includes('pi += term'))];
rcCrit.classList.add('crit');
rcCrit.insertAdjacentHTML('beforeend', '<span class="crit-tag">critical section</span>');

// Step-through: two threads interleave one pi += term each, and one update is lost
const RC_STEPS = [
  { msg: 'Shared <b>pi = 1.0</b>. Thread 1 wants to add <b>0.5</b>, thread 2 wants to add <b>0.3</b>. The right answer is <b>1.8</b>.' },
  { t: 0, i: 0, msg: '<b style="color:#0f9d8f">Thread 1</b> loads pi into its register: 1.0' },
  { t: 1, i: 0, msg: 'Before thread 1 writes back, <b style="color:#e0486a">thread 2</b> also loads pi: still 1.0' },
  { t: 0, i: 1, msg: '<b style="color:#0f9d8f">Thread 1</b> adds 0.5 in its own register: 1.5' },
  { t: 1, i: 1, msg: '<b style="color:#e0486a">Thread 2</b> adds 0.3 in its own register: 1.3' },
  { t: 0, i: 2, msg: '<b style="color:#0f9d8f">Thread 1</b> stores 1.5 into pi.' },
  { t: 1, i: 2, msg: '<b style="color:#e0486a">Thread 2</b> stores 1.3, overwriting thread 1’s result. Its <b>+0.5 is lost</b>: pi = 1.3 instead of 1.8.' },
  { msg: 'In <code class="pcb-c">pi.c</code> this happens thousands of times, at random moments. We need a way to let only one thread at a time into the critical section: a <em class="hl"><b>mutex</b></em>.' },
];
const RC_T = [
  { name: 'Thread 1', add: 0.5, el: document.getElementById('rcT1'), color: '#0f9d8f' },
  { name: 'Thread 2', add: 0.3, el: document.getElementById('rcT2'), color: '#e0486a' },
];
const rcPi = document.getElementById('rcPi'), rcPiBox = rcPi.parentElement;
const rcLost = document.getElementById('rcLost'), rcMsg = document.getElementById('rcMsg'), rcStepBtn = document.getElementById('rcStep');
let rcAt = 0;
function rcRender(){
  // replay the script up to step rcAt
  let pi = 1.0, last = null, lostNow = false;
  const st = RC_T.map(() => ({ reg: null, done: -1 }));
  for (let s = 1; s <= rcAt; s++){
    const x = RC_STEPS[s];
    if (x.t === undefined) continue;
    const t = st[x.t];
    if (x.i === 0) t.reg = pi;
    else if (x.i === 1) t.reg = +(t.reg + RC_T[x.t].add).toFixed(1);
    else { pi = t.reg; lostNow = x.t === 1; }
    t.done = x.i;
    last = x;
  }
  const end = rcAt === RC_STEPS.length - 1;
  RC_T.forEach((T, k) => {
    const t = st[k], cur = last && !end && last.t === k ? last.i : -1;
    const ins = ['load  r ← pi', `add   r ← r + ${T.add}`, 'store pi ← r'];
    T.el.innerHTML = `<h5>${T.name}<span>r = <b>${t.reg === null ? '–' : t.reg.toFixed(1)}</b></span></h5>` +
      ins.map((s, i) => `<div class="rc-ins${i <= t.done ? ' done' : ''}${i === cur ? ' cur' : ''}">${s}</div>`).join('');
  });
  rcPi.textContent = pi.toFixed(1);
  rcPiBox.className = 'rc-pi' + (lostNow ? ' lost' : last && last.i === 2 ? ' w' : '');
  if (last && last.i === 2) rcPiBox.style.setProperty('--wc', RC_T[last.t].color);
  rcLost.textContent = lostNow ? '+0.5 lost!' : '';
  rcMsg.innerHTML = RC_STEPS[rcAt].msg;
  rcStepBtn.textContent = end ? '↻ Again' : 'Step ›';
}
function rcStep(){ rcAt = rcAt >= RC_STEPS.length - 1 ? 0 : rcAt + 1; rcRender(); }
rcStepBtn.onclick = rcStep;
document.getElementById('rcReset').onclick = () => { rcAt = 0; rcRender(); };
rcRender();

/* ================= SLIDE: MUTEX ================= */
// pi.c with a mutex around the critical section; lines marked "//+" are new
const MX_SRC_RAW = `double pi = 0.0;
pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;//+

void *worker(void *arg) {
    long id = (long)arg;
    for (long k = id; k < N; k += THREADS) {
        double term = (k % 2 ? -4.0 : 4.0) / (2 * k + 1);
        pthread_mutex_lock(&lock);//+
        pi += term;
        pthread_mutex_unlock(&lock);//+
    }
    return NULL;
}`.split('\n');
const MX_SRC = MX_SRC_RAW.map(l => l.replace('//+', ''));
const mxLines = renderCode(document.getElementById('mxCode'), MX_SRC);
MX_SRC_RAW.forEach((l, i) => { if (l.endsWith('//+')) mxLines[i].classList.add('add'); });
const mxCrit = mxLines[MX_SRC.findIndex(l => l.includes('pi += term'))];
mxCrit.classList.add('crit');
mxCrit.insertAdjacentHTML('beforeend', '<span class="crit-tag">only one thread at a time</span>');
wireParams(document.getElementById('mxApi'), MX_SRC, mxLines);

// step-through: t = thread, op = which instruction (0 lock, 1 load, 2 add, 3 store, 4 unlock)
const MX_STEPS = [
  { msg: 'Again <b>pi = 1.0</b>, thread 1 adds <b>0.5</b>, thread 2 adds <b>0.3</b>. This time both use the mutex.' },
  { t: 0, op: 0, msg: '<b style="color:#0f9d8f">Thread 1</b> locks the mutex. It is free, so thread 1 gets it.' },
  { t: 0, op: 1, msg: '<b style="color:#0f9d8f">Thread 1</b> loads pi: 1.0' },
  { t: 1, op: 0, msg: '<b style="color:#e0486a">Thread 2</b> tries to lock, but the mutex is taken. Thread 2 <b>sleeps</b> instead of loading pi.' },
  { t: 0, op: 2, msg: '<b style="color:#0f9d8f">Thread 1</b> adds 0.5: 1.5. Nobody can interfere.' },
  { t: 0, op: 3, msg: '<b style="color:#0f9d8f">Thread 1</b> stores 1.5 into pi.' },
  { t: 0, op: 4, msg: '<b style="color:#0f9d8f">Thread 1</b> unlocks. <b style="color:#e0486a">Thread 2</b> is woken up and tries again: this time the mutex is free, so it gets it.' },
  { t: 1, op: 1, msg: '<b style="color:#e0486a">Thread 2</b> loads pi: now it sees <b>1.5</b>, the updated value.' },
  { t: 1, op: 2, msg: '<b style="color:#e0486a">Thread 2</b> adds 0.3: 1.8' },
  { t: 1, op: 3, msg: '<b style="color:#e0486a">Thread 2</b> stores 1.8 into pi.' },
  { t: 1, op: 4, msg: '<b style="color:#e0486a">Thread 2</b> unlocks. The mutex is free again.' },
  { msg: '<b>pi = 1.8</b>, correct. The mutex turned the three instructions into one step that <b>no other thread can get into the middle of</b>. (Thread 1 can still be paused by the OS while it holds the lock, but nobody else gets in.)' },
];
const MX_T = [
  { name: 'Thread 1', add: 0.5, el: document.getElementById('mxT1'), color: '#0f9d8f' },
  { name: 'Thread 2', add: 0.3, el: document.getElementById('mxT2'), color: '#e0486a' },
];
const LOCK_SVG = (closed) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="11" width="16" height="10" rx="2" fill="currentColor" fill-opacity=".15"/><path d="${closed ? 'M8 11V7a4 4 0 0 1 8 0v4' : 'M8 11V7a4 4 0 0 1 7.5-2'}"/></svg>`;
const mxPi = document.getElementById('mxPi'), mxPiBox = document.getElementById('mxPiBox');
const mxLock = document.getElementById('mxLock'), mxMsg = document.getElementById('mxMsg'), mxStepBtn = document.getElementById('mxStep');
let mxAt = 0;
function mxRender(){
  let pi = 1.0, owner = null, waiting = null, last = null;
  const st = MX_T.map(() => ({ reg: null, done: -1, waiting: false }));
  for (let s = 1; s <= mxAt; s++){
    const x = MX_STEPS[s];
    if (x.t === undefined) continue;
    const t = st[x.t];
    if (x.op === 0){
      if (owner === null){ owner = x.t; t.done = 0; }
      else { waiting = x.t; t.waiting = true; }
    } else if (x.op === 1){
      if (t.waiting){ t.waiting = false; t.done = 0; }
      t.reg = pi; t.done = 1;
    } else if (x.op === 2){ t.reg = +(t.reg + MX_T[x.t].add).toFixed(1); t.done = 2; }
    else if (x.op === 3){ pi = t.reg; t.done = 3; }
    else {
      t.done = 4;
      owner = waiting;                       // hand the mutex to the waiting thread
      if (waiting !== null){ st[waiting].waiting = false; st[waiting].done = 0; waiting = null; }
    }
    last = x;
  }
  const end = mxAt === MX_STEPS.length - 1;
  MX_T.forEach((T, k) => {
    const t = st[k], cur = last && !end && last.t === k ? (last.op === 4 && k !== last.t ? -1 : last.op) : -1;
    const ins = ['lock(&lock)', 'load  r ← pi', `add   r ← r + ${T.add}`, 'store pi ← r', 'unlock(&lock)'];
    T.el.innerHTML = `<h5>${T.name}<span>r = <b>${t.reg === null ? '–' : t.reg.toFixed(1)}</b></span></h5>` +
      ins.map((s, i) => {
        let cls = 'rc-ins' + (i === 0 || i === 4 ? ' lk' : '');
        if (i === 0 && t.waiting) return `<div class="${cls} wait">lock(&amp;lock)  waiting…</div>`;
        if (i <= t.done) cls += ' done';
        if (i === cur) cls += ' cur';
        return `<div class="${cls}">${esc(s)}</div>`;
      }).join('');
  });
  mxPi.textContent = pi.toFixed(1);
  mxPiBox.className = 'rc-pi' + (end ? ' ok' : last && last.op === 3 ? ' w' : '');
  if (last && last.op === 3) mxPiBox.style.setProperty('--wc', MX_T[last.t].color);
  const oc = owner === null ? 'var(--dim)' : MX_T[owner].color;
  mxLock.innerHTML = `<span style="color:${oc}">${LOCK_SVG(owner !== null)}</span>` +
    `<b style="color:${oc}">${owner === null ? 'mutex: free' : 'held by ' + MX_T[owner].name}</b>` +
    `<span class="q">${waiting !== null ? MX_T[waiting].name + ' waiting' : ''}</span>`;
  mxMsg.innerHTML = MX_STEPS[mxAt].msg;
  mxStepBtn.textContent = end ? '↻ Again' : 'Step ›';
}
function mxStep(){ mxAt = mxAt >= MX_STEPS.length - 1 ? 0 : mxAt + 1; mxRender(); }
mxStepBtn.onclick = mxStep;
document.getElementById('mxReset').onclick = () => { mxAt = 0; mxRender(); };
mxRender();

/* ================= SLIDE: ATOMICS ================= */
const AT_SRC_RAW = `_Atomic double pi = 0.0;//+

void *worker(void *arg) {
    long id = (long)arg;
    for (long k = id; k < N; k += THREADS) {
        double term = (k % 2 ? -4.0 : 4.0) / (2 * k + 1);
        double old = atomic_load(&pi);//+
        while (!atomic_compare_exchange_weak(&pi, &old, old + term))//+
            ;   // lost the race: old was refreshed, try again//+
    }
    return NULL;
}`.split('\n');
const AT_SRC = AT_SRC_RAW.map(l => l.replace('//+', ''));
const atLines = renderCode(document.getElementById('atCode'), AT_SRC);
AT_SRC_RAW.forEach((l, i) => { if (l.endsWith('//+')) atLines[i].classList.add('add'); });
// wire the arguments first: wrapCall rewrites the line's last child, which must not be the tag
wireParams(document.getElementById('atApi'), AT_SRC, atLines);
const atCrit = atLines[AT_SRC.findIndex(l => l.includes('atomic_compare_exchange_weak'))];
atCrit.classList.add('crit');
atCrit.insertAdjacentHTML('beforeend', '<span class="crit-tag">atomic</span>');

// step-through: t = thread, op = 0 load old, 1 compute new, 2 compare-and-swap
const AT_STEPS = [
  { msg: 'Again <b>pi = 1.0</b>, thread 1 adds <b>0.5</b>, thread 2 adds <b>0.3</b>. This time <code class="pcb-c">pi</code> is atomic.' },
  { t: 0, op: 0, msg: '<b style="color:#0f9d8f">Thread 1</b> reads pi into <b>old</b>: 1.0' },
  { t: 1, op: 0, msg: '<b style="color:#e0486a">Thread 2</b> also reads pi: <b>old = 1.0</b>. Same starting point as in the race.' },
  { t: 0, op: 1, msg: '<b style="color:#0f9d8f">Thread 1</b> computes new = 1.0 + 0.5 = 1.5' },
  { t: 1, op: 1, msg: '<b style="color:#e0486a">Thread 2</b> computes new = 1.0 + 0.3 = 1.3' },
  { t: 0, op: 2, msg: '<b style="color:#0f9d8f">Thread 1</b> does compare-and-swap: pi is still 1.0 = old, so pi becomes <b>1.5</b>. Success.' },
  { t: 1, op: 2, msg: '<b style="color:#e0486a">Thread 2</b> does compare-and-swap: it expects 1.0 but pi is now 1.5. The swap is <b>refused</b>, nothing is overwritten, and old is refreshed to 1.5.' },
  { t: 1, op: 1, msg: '<b style="color:#e0486a">Thread 2</b> retries: new = 1.5 + 0.3 = 1.8' },
  { t: 1, op: 2, msg: '<b style="color:#e0486a">Thread 2</b> compare-and-swap: pi is 1.5 = old, so pi becomes <b>1.8</b>. Success.' },
  { msg: '<b>pi = 1.8</b>, correct. The lost update of the race is now caught by the failed compare, and the loser simply <b>tries again</b>.' },
];
const AT_T = [
  { name: 'Thread 1', add: 0.5, el: document.getElementById('atT1'), color: '#0f9d8f' },
  { name: 'Thread 2', add: 0.3, el: document.getElementById('atT2'), color: '#e0486a' },
];
const atPi = document.getElementById('atPi'), atPiBox = document.getElementById('atPiBox');
const atFail = document.getElementById('atFail'), atMsg = document.getElementById('atMsg'), atStepBtn = document.getElementById('atStep');
let atAt = 0;
function atRender(){
  let pi = 1.0, last = null, failNow = false;
  const st = AT_T.map(() => ({ old: null, nw: null, done: -1, failed: false }));
  for (let s = 1; s <= atAt; s++){
    const x = AT_STEPS[s];
    if (x.t === undefined) continue;
    const t = st[x.t];
    failNow = false;
    if (x.op === 0){ t.old = pi; t.done = 0; }
    else if (x.op === 1){ t.nw = +(t.old + AT_T[x.t].add).toFixed(1); t.done = 1; t.failed = false; }
    else if (t.old === pi){ pi = t.nw; t.done = 2; }
    else { t.old = pi; t.failed = true; t.done = 0; failNow = true; }
    last = x;
  }
  const end = atAt === AT_STEPS.length - 1;
  const f = v => v === null ? '–' : v.toFixed(1);
  AT_T.forEach((T, k) => {
    const t = st[k], cur = last && !end && last.t === k ? last.op : -1;
    const ins = ['old ← load pi', `new ← old + ${T.add}`, 'CAS(pi, old, new)'];
    T.el.innerHTML = `<h5>${T.name}<span>old = <b>${f(t.old)}</b> new = <b>${f(t.nw)}</b></span></h5>` +
      ins.map((s, i) => {
        if (i === 2 && t.failed && t.done === 0) return `<div class="rc-ins fail">CAS(pi, old, new)  refused ✗</div>`;
        let cls = 'rc-ins';
        if (i <= t.done) cls += ' done';
        if (i === cur) cls += ' cur';
        return `<div class="${cls}">${esc(s)}</div>`;
      }).join('');
  });
  atPi.textContent = pi.toFixed(1);
  atPiBox.className = 'rc-pi' + (end ? ' ok' : last && last.op === 2 && !failNow ? ' w' : '');
  if (last && last.op === 2) atPiBox.style.setProperty('--wc', AT_T[last.t].color);
  atFail.textContent = failNow ? 'swap refused: pi changed' : '';
  atMsg.innerHTML = AT_STEPS[atAt].msg;
  atStepBtn.textContent = end ? '↻ Again' : 'Step ›';
}
function atStep(){ atAt = atAt >= AT_STEPS.length - 1 ? 0 : atAt + 1; atRender(); }
atStepBtn.onclick = atStep;
document.getElementById('atReset').onclick = () => { atAt = 0; atRender(); };
atRender();

/* ================= SLIDE: THE SOLUTION (LOCAL SUMS) ================= */
const LS_SRC_RAW = `double pi = 0.0;
pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;

void *worker(void *arg) {
    long id = (long)arg;
    double local = 0.0;//+
    for (long k = id; k < N; k += THREADS) {
        double term = (k % 2 ? -4.0 : 4.0) / (2 * k + 1);
        local += term;//+
    }
    pthread_mutex_lock(&lock);//+
    pi += local;//+
    pthread_mutex_unlock(&lock);//+
    return NULL;
}`.split('\n');
const LS_SRC = LS_SRC_RAW.map(l => l.replace('//+', ''));
const lsLines = renderCode(document.getElementById('lsCode'), LS_SRC);
LS_SRC_RAW.forEach((l, i) => { if (l.endsWith('//+')) lsLines[i].classList.add('add'); });
[['local += term', 'private: no lock'], ['pi += local', 'once per thread']].forEach(([code, tag]) => {
  const ln = lsLines[LS_SRC.findIndex(l => l.includes(code))];
  ln.classList.add('crit');
  ln.insertAdjacentHTML('beforeend', `<span class="crit-tag">${tag}</span>`);
});

// step-through: t = thread (or 'both'), op = 0/1 add a term to local, 2 lock, 3 pi += local, 4 unlock
const LS_STEPS = [
  { msg: '<b>pi = 0.0</b>. Thread 1 has terms <b>0.5</b> and <b>0.3</b>, thread 2 has <b>0.6</b> and <b>0.4</b>. The right answer is <b>1.8</b>.' },
  { t: 'both', op: 0, msg: '<b>Both threads at the same time</b> add their first term to their own <b>local</b>. No lock: nobody else can touch it.' },
  { t: 'both', op: 1, msg: 'Again both in parallel: the second term. This is the loop that runs millions of times, at full speed.' },
  { t: 0, op: 2, msg: '<b style="color:#0f9d8f">Thread 1</b> is done with its loop and locks the mutex.' },
  { t: 1, op: 2, msg: '<b style="color:#e0486a">Thread 2</b> finishes too and has to wait, but only <b>once</b>, for a single addition.' },
  { t: 0, op: 3, msg: '<b style="color:#0f9d8f">Thread 1</b> adds its whole sum: pi = 0.0 + 0.8 = <b>0.8</b>' },
  { t: 0, op: 4, msg: '<b style="color:#0f9d8f">Thread 1</b> unlocks. <b style="color:#e0486a">Thread 2</b> is woken up and tries again: this time the mutex is free, so it gets it.' },
  { t: 1, op: 3, msg: '<b style="color:#e0486a">Thread 2</b> adds its sum: pi = 0.8 + 1.0 = <b>1.8</b>' },
  { t: 1, op: 4, msg: '<b style="color:#e0486a">Thread 2</b> unlocks. Both threads are done.' },
  { msg: '<b>pi = 1.8</b>, correct. The mutex was taken only <b>2 times</b>, once per thread, instead of once per term.' },
];
const LS_T = [
  { name: 'Thread 1', terms: [0.5, 0.3], el: document.getElementById('lsT1'), color: '#0f9d8f' },
  { name: 'Thread 2', terms: [0.6, 0.4], el: document.getElementById('lsT2'), color: '#e0486a' },
];
const lsPi = document.getElementById('lsPi'), lsPiBox = document.getElementById('lsPiBox');
const lsLock = document.getElementById('lsLock'), lsMsg = document.getElementById('lsMsg'), lsStepBtn = document.getElementById('lsStep');
let lsAt = 0;
function lsRender(){
  let pi = 0, owner = null, waiting = null, last = null, locks = 0;
  const st = LS_T.map(() => ({ local: 0, done: -1, waiting: false }));
  for (let s = 1; s <= lsAt; s++){
    const x = LS_STEPS[s];
    if (x.t === undefined) continue;
    (x.t === 'both' ? [0, 1] : [x.t]).forEach(k => {
      const t = st[k];
      if (x.op <= 1){ t.local = +(t.local + LS_T[k].terms[x.op]).toFixed(1); t.done = x.op; }
      else if (x.op === 2){
        if (owner === null){ owner = k; t.done = 2; locks++; }
        else { waiting = k; t.waiting = true; }
      } else if (x.op === 3){ pi = +(pi + t.local).toFixed(1); t.done = 3; }
      else {
        t.done = 4;
        owner = waiting;                       // hand the mutex to the waiting thread
        if (waiting !== null){ st[waiting].waiting = false; st[waiting].done = 2; waiting = null; locks++; }
      }
    });
    last = x;
  }
  const end = lsAt === LS_STEPS.length - 1;
  LS_T.forEach((T, k) => {
    const t = st[k], cur = last && !end && (last.t === k || last.t === 'both') ? last.op : -1;
    const ins = [`local ← local + ${T.terms[0]}`, `local ← local + ${T.terms[1]}`, 'lock(&lock)', 'pi ← pi + local', 'unlock(&lock)'];
    T.el.innerHTML = `<h5>${T.name}<span>local = <b>${t.local.toFixed(1)}</b></span></h5>` +
      ins.map((s, i) => {
        let cls = 'rc-ins' + (i === 2 || i === 4 ? ' lk' : '');
        if (i === 2 && t.waiting) return `<div class="${cls} wait">lock(&amp;lock)  waiting…</div>`;
        if (i <= t.done) cls += ' done';
        if (i === cur) cls += ' cur';
        return `<div class="${cls}">${esc(s)}</div>`;
      }).join('');
  });
  lsPi.textContent = pi.toFixed(1);
  lsPiBox.className = 'rc-pi' + (end ? ' ok' : last && last.op === 3 ? ' w' : '');
  if (last && last.op === 3) lsPiBox.style.setProperty('--wc', LS_T[last.t].color);
  const oc = owner === null ? 'var(--dim)' : LS_T[owner].color;
  lsLock.innerHTML = `<span style="color:${oc}">${LOCK_SVG(owner !== null)}</span>` +
    `<b style="color:${oc}">${owner === null ? 'mutex: free' : 'held by ' + LS_T[owner].name}</b>` +
    `<span class="q">${waiting !== null ? LS_T[waiting].name + ' waiting' : ''}</span>` +
    `<span>locked ${locks}×</span>`;
  lsMsg.innerHTML = LS_STEPS[lsAt].msg;
  lsStepBtn.textContent = end ? '↻ Again' : 'Step ›';
}
function lsStep(){ lsAt = lsAt >= LS_STEPS.length - 1 ? 0 : lsAt + 1; lsRender(); }
lsStepBtn.onclick = lsStep;
document.getElementById('lsReset').onclick = () => { lsAt = 0; lsRender(); };
lsRender();

/* ================= SLIDES: SEMAPHORES ================= */
const SP_SRC = `void *download(void *arg) {
    connection_t *c = connect_to_server();   // max 3 at once!
    fetch_file(c, (char *)arg);
    disconnect(c);
    return NULL;
}

int main(void) {
    pthread_t t[8];
    for (int i = 0; i < 8; i++)
        pthread_create(&t[i], NULL, download, files[i]);
    for (int i = 0; i < 8; i++)
        pthread_join(t[i], NULL);
}`.split('\n');
renderCode(document.getElementById('spCode'), SP_SRC);

const SS_RAW = `#include <semaphore.h>//+
sem_t slots;//+

void *download(void *arg) {
    sem_wait(&slots);                 // take a slot or wait//+
    connection_t *c = connect_to_server();
    fetch_file(c, (char *)arg);
    disconnect(c);
    sem_post(&slots);                 // give the slot back//+
    return NULL;
}

int main(void) {
    sem_init(&slots, 0, 3);           // 3 free slots//+
    /* create and join the 8 threads as before */
}`.split('\n');
const SS_SRC = SS_RAW.map(l => l.replace('//+', ''));
const ssLines = renderCode(document.getElementById('ssCode'), SS_SRC);
SS_RAW.forEach((l, i) => { if (l.endsWith('//+')) ssLines[i].classList.add('add'); });
wireParams(document.getElementById('ssApi'), SS_SRC, ssLines);

// Simulation: 8 downloads against a server with 3 connection slots.
// mode: 'none' (everyone connects at once), 'mutex' (one at a time), 'sem' (counter starting at init)
const SM_COLORS = ['#0f9d8f', '#e0486a', '#6f58e0', '#d98200', '#2e9e5b', '#3b7dd8', '#c2410c', '#8e44ad'];
const SM_DURS = [1.6, 2.2, 1.3, 2.0, 1.8, 1.4, 2.4, 1.7];   // seconds per download (fixed, so runs are comparable)
const SERVER_CAP = 3;
function makeSim(root, opts){
  const stage = root.querySelector('.sm-stage'), verdict = root.querySelector('.sm-verdict');
  const runBtn = root.querySelector('.sm-run');
  const S = { mode: opts.mode, init: opts.init || 3, tasks: [], t: 0, running: false, count: 0, peak: 0, over: false, idleTime: 0 };
  function reset(){
    S.tasks = SM_DURS.map((d, i) => ({ id: i + 1, dur: d, st: 'wait', prog: 0, failT: 0 }));
    S.t = 0; S.count = S.init; S.peak = 0; S.over = false; S.idleTime = 0; S.running = false;
    runBtn.textContent = '▶ Run';
    render(); verdict.innerHTML = opts.hint();
  }
  const tok = (k, extra = '') => `<div class="sm-tok ${extra}" style="--c:${SM_COLORS[k.id - 1]}">T${k.id}</div>`;
  function render(){
    const wait = S.tasks.filter(k => k.st === 'wait'), run = S.tasks.filter(k => k.st === 'run' || k.st === 'rej');
    const fin = S.tasks.filter(k => k.st === 'done' || k.st === 'fail');
    const sleeping = S.running && S.mode !== 'none';
    let gate = '';
    if (S.mode === 'sem') gate = `<div class="sm-gate"><div class="n${S.count === 0 ? ' zero' : ''}">${S.count}</div><small>semaphore<br>free places</small></div>`;
    else if (S.mode === 'mutex') gate = `<div class="sm-gate lock"><div class="n${run.length ? ' zero' : ''}">${run.length ? '🔒' : '🔓'}</div><small>mutex<br>${run.length ? 'locked' : 'free'}</small></div>`;
    else gate = '<div class="sm-gate none"></div>';
    const ok = run.filter(k => k.st === 'run').slice(0, SERVER_CAP), rej = run.filter(k => k.st === 'rej');
    let slots = '';
    for (let i = 0; i < SERVER_CAP; i++){
      const k = ok[i];
      slots += k ? `<div class="sm-slot">${tok(k)}<div class="bar" style="--c:${SM_COLORS[k.id - 1]}"><i style="width:${(k.prog * 100).toFixed(0)}%"></i></div></div>`
                 : `<div class="sm-slot idle${S.running && S.mode === 'mutex' ? ' long' : ''}">${S.running ? 'idle' : 'free'}</div>`;
    }
    stage.innerHTML = `
      <div class="sm-zone"><h5>threads</h5><div class="sm-toks">${wait.map(k => tok(k, sleeping ? 'zz' : '')).join('')}</div></div>
      ${gate}
      <div class="sm-srv${rej.length ? ' over' : ''}"><h5>server <span>· max ${SERVER_CAP}</span></h5>${slots}
        <div class="sm-toks">${rej.map(k => tok(k, 'fail')).join('')}</div>
        <div class="sm-over">${rej.length ? rej.length + ' rejected: too many connections' : ''}</div></div>
      <div class="sm-zone"><h5>finished</h5><div class="sm-toks">${fin.map(k => tok(k, k.st === 'fail' ? 'fail' : '')).join('')}</div></div>`;
  }
  function admit(){
    const wait = S.tasks.filter(k => k.st === 'wait');
    const active = () => S.tasks.filter(k => k.st === 'run').length;
    for (const k of wait){
      if (S.mode === 'mutex' && active() > 0) break;
      if (S.mode === 'sem'){ if (S.count === 0) break; S.count--; }
      if (active() >= SERVER_CAP){ k.st = 'rej'; k.failT = S.t + 0.9; S.over = true; }   // server refuses it
      else k.st = 'run';
    }
    S.peak = Math.max(S.peak, active());
  }
  let last = 0;
  function tick(now){
    if (!S.running) return;
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;   // first frame can be stamped before run()
    if (names[cur] === opts.slide && !document.hidden){
      S.t += dt;
      admit();
      S.idleTime += dt * (SERVER_CAP - S.tasks.filter(k => k.st === 'run').length);
      S.tasks.forEach(k => {
        if (k.st === 'run'){ k.prog = Math.min(1, k.prog + dt / k.dur); if (k.prog >= 1){ k.st = 'done'; if (S.mode === 'sem') S.count++; } }
        if (k.st === 'rej' && S.t >= k.failT){ k.st = 'fail'; if (S.mode === 'sem') S.count++; }
      });
      render();
      if (S.tasks.every(k => k.st === 'done' || k.st === 'fail')){
        S.running = false; runBtn.textContent = '↻ Run again';
        verdict.innerHTML = opts.result(S);
        render();
        return;
      }
      verdict.innerHTML = `Running… <b>${S.t.toFixed(1)} s</b>`;
    }
    requestAnimationFrame(tick);
  }
  function run(){
    reset();
    S.running = true; runBtn.textContent = '■ Running';
    last = performance.now();
    requestAnimationFrame(tick);
  }
  runBtn.onclick = run;
  return { run, reset, S, set(k, v){ S[k] = v; reset(); } };
}

const fails = S => S.tasks.filter(k => k.st === 'fail').length;
const simProblem = makeSim(document.getElementById('simProblem'), {
  mode: 'none', slide: 'sem-problem',
  hint: () => 'Pick a strategy and press <b>Run</b>.',
  result: S => S.mode === 'none'
    ? `<span class="bad">${fails(S)} of 8 downloads failed.</span> All threads connected at once and the server rejected everyone above 3.`
    : `<span class="good">All 8 worked</span>, but it took <b>${S.t.toFixed(1)} s</b>. Only one thread was ever inside, so <b>2 of 3 connections sat idle</b>.`,
});
document.querySelectorAll('#simProblem .sm-modes button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#simProblem .sm-modes button').forEach(x => x.classList.toggle('on', x === b));
  simProblem.set('mode', b.dataset.mode);
});

const simSem = makeSim(document.getElementById('simSem'), {
  mode: 'sem', init: 3, slide: 'semaphore',
  hint: () => 'Press <b>Run</b>. Try initial value 1 and 5 as well.',
  result: S => fails(S)
    ? `<span class="bad">${fails(S)} downloads failed.</span> The semaphore let ${S.init} threads in, but the server only takes 3. The initial value must match the resource.`
    : S.init === 1
      ? `All 8 worked in <b>${S.t.toFixed(1)} s</b>: with initial value 1 the semaphore behaves <b>exactly like a mutex</b>.`
      : `<span class="good">All 8 worked</span> in <b>${S.t.toFixed(1)} s</b>, never more than ${S.peak} connections at once.`,
});
const semInit = document.querySelector('#simSem .sm-init input'), semInitV = document.querySelector('#simSem .sm-init-v');
semInit.oninput = () => {
  semInitV.textContent = semInit.value;
  simSem.set('init', +semInit.value);
  // keep the code listing and the parameter block in sync with the slider
  const v = semInit.value, i = SS_SRC.findIndex(l => l.includes('sem_init'));
  document.querySelector('#ssApi [data-line=sem_init]').rewrap(SS_SRC[i].replace(/, 3\)/, `, ${v})`).replace('3 free', `${v} free`));
  document.getElementById('ssInitTok').textContent = document.getElementById('ssInitArg').textContent = v;
};
simProblem.reset(); simSem.reset();

/* ================= START ================= */
const k0 = names.indexOf(location.hash.slice(1));
go(k0 >= 0 ? k0 : 0);
})();
