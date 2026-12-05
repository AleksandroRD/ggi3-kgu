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
  SIMS.forEach(s => s.stop());   // a running demo stops when you leave its slide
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

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const hex = (v, w = 4) => '0x' + v.toString(16).toUpperCase().padStart(w, '0');

/* ================= ASSEMBLER SYNTAX HIGHLIGHTING ================= */
const ALLREG = /^(r[a-d]x|r[sd]i|r[sb]p|r\d+[dwb]?|e[a-d]x|e[sd]i|e[sb]p|[a-d]x|[a-d][lh]|[sd]il?|[sb]pl?|rip)$/i;
const SIZES = /^(qword|dword|word|byte)$/i;
const DIRS = /^(section|global|extern|db|dw|dd|dq|resb|resw|resd|resq)$/i;
function hlCode(code){
  const toks = code.match(/[A-Za-z_.][\w.]*:?|0x[0-9a-fA-F]+|\d+|"[^"]*"|\s+|./g) || [];
  const hasDir = toks.some(t => DIRS.test(t));
  let op = hasDir ? '-' : null;
  return toks.map(t => {
    if (/^\s+$/.test(t)) return t;
    if (/^[A-Za-z_.][\w.]*:$/.test(t)) return `<span class="lb">${t.slice(0, -1)}</span>:`;
    if (/^[A-Za-z_.]/.test(t)) {
      if (DIRS.test(t) || t[0] === '.') return `<span class="dr">${t}</span>`;
      if (!op) { op = t.toLowerCase(); return `<span class="op">${t}</span>`; }
      if (ALLREG.test(t)) return `<span class="r">${t}</span>`;
      if (SIZES.test(t)) return `<span class="sz">${t}</span>`;
      if (op[0] === 'j' || op === 'call') return `<span class="lb">${t}</span>`;
      return esc(t);
    }
    if (/^\d|^0x/.test(t)) return `<span class="n">${t}</span>`;
    if (t[0] === '"') return `<span class="s">${esc(t)}</span>`;
    return esc(t);
  }).join('');
}
function hlLine(raw){
  const k = raw.indexOf(';');
  const code = k < 0 ? raw : raw.slice(0, k), com = k < 0 ? '' : raw.slice(k);
  return hlCode(code) + (com ? `<span class="c">${esc(com)}</span>` : '');
}

/* ================= A TINY x86-64 SIMULATOR (shared by the code slides) ================= */
const REGSET = new Set(['rax','rbx','rcx','rdx','rsi','rdi','rbp','rsp','r8','r9','r10','r11','r12','r13','r14','r15']);
const I64 = v => BigInt.asIntN(64, v), U64 = v => BigInt.asUintN(64, v);
const COND = {
  je:  { t: 'equal',            s: '=', f: F => F.ZF },
  jne: { t: 'not equal',        s: '≠', f: F => !F.ZF },
  jg:  { t: 'greater',          s: '>', f: F => !F.ZF && F.SF === F.OF },
  jge: { t: 'greater or equal', s: '≥', f: F => F.SF === F.OF },
  jl:  { t: 'less',             s: '<', f: F => F.SF !== F.OF },
  jle: { t: 'less or equal',    s: '≤', f: F => F.ZF || F.SF !== F.OF },
  ja:  { t: 'above',            s: '>', f: F => !F.CF && !F.ZF, u: 1 },
  jb:  { t: 'below',            s: '<', f: F => F.CF, u: 1 },
};
// flags of a − b (what cmp and sub set)
function subFlags(a, b){
  const r = I64(a - b);
  return { r, F: { ZF: r === 0n, SF: r < 0n, CF: U64(a) < U64(b), OF: (a < 0n) !== (b < 0n) && (r < 0n) !== (a < 0n) } };
}
function parseLine(raw){
  const k = raw.indexOf(';');
  let rest = (k < 0 ? raw : raw.slice(0, k)).trim();
  const L = { raw, label: null, op: null, args: [] };
  const m = rest.match(/^([A-Za-z_.][\w.]*):\s*(.*)$/);
  if (m) { L.label = m[1]; rest = m[2]; }
  if (!rest) return L;
  const w = rest.split(/\s+/);
  if (DIRS.test(w[0]) || (w[1] && DIRS.test(w[1]))) return L;   // directives and data definitions do not run
  const sp = rest.search(/\s/);
  L.op = (sp < 0 ? rest : rest.slice(0, sp)).toLowerCase();
  L.args = sp < 0 ? [] : rest.slice(sp + 1).split(',').map(s => s.trim());
  return L;
}
function opnd(a){
  const m = a.match(/^(?:(?:qword|dword|word|byte)\s*)?\[\s*([A-Za-z_]\w*)\s*\]$/i);
  if (m) return { k: 'mem', n: m[1], txt: `[${m[1]}]` };
  const r = a.toLowerCase();
  if (REGSET.has(r)) return { k: 'reg', n: r, txt: r };
  return { k: 'imm', v: BigInt(a), txt: a };
}

const SIMS = [];
/* o: { src(p) -> text, regs: [...], mem(p) -> {name: BigInt}, param: {name,min,max,val}, flags,
        c: [html lines of C code with data-k parts], cmap: {asm line index: data-k}, intro, done(st) } */
function makeSim(root, o){
  root.classList.add('sim');
  if (o.c) root.classList.add('with-c');
  root.innerHTML = `<div class="sim-main">
      ${o.c ? '<pre class="code c-src sim-c"></pre>' : ''}
      <pre class="code sim-code"></pre>
      <div class="sim-state">
        <div class="sim-ctl">${o.param ? `<label class="sim-inp">${o.param.name} =<input type="number" min="${o.param.min}" max="${o.param.max}" value="${o.param.val}" inputmode="numeric"></label>` : '<span></span>'}
          <div class="rc-btns"><button class="btn" data-a="reset">Reset</button><button class="btn" data-a="run">Run</button><button class="btn primary" data-a="step">Step ›</button></div></div>
        <div class="sim-box"><b>Registers</b><div class="sim-cells sim-regs"></div></div>
        ${o.mem ? '<div class="sim-box"><b>Memory</b><div class="sim-cells sim-mem"></div></div>' : ''}
        ${o.flags !== false ? '<div class="sim-box"><b>Flags</b><div class="flags sim-flags"></div></div>' : ''}
        <div class="sim-steps"></div>
      </div></div>
    <div class="msg sim-msg"></div>`;
  const q = s => root.querySelector(s);
  if (root.classList.contains('big')) q('.sim-state').appendChild(q('.sim-msg'));   // explanation next to the controls
  const codeEl = q('.sim-code'), cEl = q('.sim-c'), msgEl = q('.sim-msg'), inp = q('.sim-inp input');
  const runBtn = q('[data-a=run]'), stepBtn = q('[data-a=step]');
  if (cEl) cEl.innerHTML = o.c.map(l => `<span class="ln">${l}</span>`).join('');
  let st, lines, labels, timer = null;

  const nextExec = i => { while (i < lines.length && !lines[i].op) i++; return i; };
  const get = a => a.k === 'reg' ? (st.regs[a.n] ?? 0n) : a.k === 'mem' ? st.mem[a.n] : a.v;
  const set = (a, v) => {
    v = I64(v);
    if (a.k === 'reg') { st.regs[a.n] = v; st.chg.add('r:' + a.n); }
    else { st.mem[a.n] = v; st.chg.add('m:' + a.n); }
  };
  const nm = a => `<span class="rd">${a.txt}</span>`;

  function exec(L){
    const op = L.op, [d, s] = (op[0] === 'j' || op === 'call') ? [] : L.args.map(opnd);   // jump targets are labels, not operands
    if (op === 'mov') { const v = get(s); set(d, v); return `${nm(d)} = ${s.k === 'imm' ? v : nm(s) + ' = ' + v}`; }
    if (op === 'xor') {
      if (d.k === 'reg' && s.k === 'reg' && d.n === s.n) {
        set(d, 0n); st.flags = { ZF: true, SF: false, CF: false, OF: false };
        return `a value XOR itself is always 0, so ${nm(d)} = 0 <span class="muted">(shorter than <code>mov ${d.txt}, 0</code>)</span>.`;
      }
      const r = get(d) ^ get(s); set(d, r); st.flags = { ZF: r === 0n, SF: I64(r) < 0n, CF: false, OF: false };
      return `${nm(d)} = ${r}`;
    }
    if (op === 'add' || op === 'sub') {
      const a = get(d), b = get(s);
      if (op === 'sub') { const { r, F } = subFlags(a, b); set(d, r); st.flags = F; return `${nm(d)} = ${a} − ${b} = ${r}`; }
      const r = I64(a + b); set(d, r);
      st.flags = { ZF: r === 0n, SF: r < 0n, CF: U64(a) + U64(b) >= (1n << 64n), OF: (a < 0n) === (b < 0n) && (r < 0n) !== (a < 0n) };
      return `${nm(d)} = ${a} + ${b} = ${r}`;
    }
    if (op === 'imul') { const a = get(d), b = get(s), r = I64(a * b); set(d, r); return `${nm(d)} = ${a} · ${b} = ${r}`; }
    if (op === 'mul') {
      const a = U64(st.regs.rax ?? 0n), b = U64(get(d)), p = a * b;
      set({ k: 'reg', n: 'rax' }, U64(p)); set({ k: 'reg', n: 'rdx' }, p >> 64n);
      return `rdx:rax = <span class="rd">rax</span> · ${nm(d)} = ${a} · ${b} = ${p}. <span class="muted">The upper 64 bits go to rdx (here ${p >> 64n}).</span>`;
    }
    if (op === 'inc' || op === 'dec') {
      const a = get(d), r = I64(op === 'inc' ? a + 1n : a - 1n); set(d, r);
      st.flags = { ZF: r === 0n, SF: r < 0n, CF: st.flags ? st.flags.CF : false, OF: false };
      return `${nm(d)} = ${a} ${op === 'inc' ? '+' : '−'} 1 = ${r}`;
    }
    if (op === 'cmp') {
      const a = get(d), b = get(s), { r, F } = subFlags(a, b);
      st.flags = F; st.cmp = { a, b };
      return `compare ${nm(d)} (${a}) with ${s.k === 'imm' ? s.txt : nm(s) + ' (' + b + ')'}: computes ${a} − ${b} = ${r}, keeps only the flags.`;
    }
    if (op === 'jmp') return { msg: `jump to <b>${L.args[0]}</b>.`, next: labels[L.args[0]] };
    if (op === 'ret') return { msg: o.done ? o.done(st) : 'return to the caller.', halt: true };
    const c = COND[op];
    if (c) {
      const take = c.f(st.flags || {}), q = st.cmp ? `${st.cmp.a} ${c.s} ${st.cmp.b}` : 'the flags say so';
      return { msg: `jump if ${c.t}. Is ${q}? ` + (take ? `<span class="jmp">Yes</span>, jump to <b>${L.args[0]}</b>.` : `<b>No</b>, so no jump: go on with the next line.`),
               next: take ? labels[L.args[0]] : undefined };
    }
    return '(not simulated)';
  }

  function step(){
    if (st.halted) return false;
    st.chg.clear();
    st.prev = st.pc;
    const L = lines[st.pc];
    let r = exec(L);
    if (typeof r === 'string') r = { msg: r };
    st.steps++;
    let m = `<code>${esc(L.raw.split(';')[0].trim())}</code>: ${r.msg}`;
    if (r.halt) st.halted = true;
    else {
      st.pc = nextExec(r.next ?? st.pc + 1);
      if (st.pc >= lines.length) { st.halted = true; if (o.done) m += ' ' + o.done(st); }
    }
    msgEl.innerHTML = m;
    render();
    return !st.halted;
  }
  function stop(){ clearInterval(timer); timer = null; runBtn.textContent = 'Run'; }
  function run(){
    if (timer) return stop();
    if (st.halted) reset();
    runBtn.textContent = 'Pause';
    step();
    timer = setInterval(() => { if (!step()) stop(); }, 480);
  }
  function reset(){
    stop();
    let p = null;
    if (o.param) {
      p = Math.max(o.param.min, Math.min(o.param.max, Math.round(+inp.value || 0)));
      inp.value = p;
    }
    lines = o.src(p).split('\n').map(parseLine);
    labels = {};
    lines.forEach((L, i) => { if (L.label) labels[L.label] = i; });
    st = { regs: {}, mem: o.mem ? o.mem(p) : {}, flags: null, cmp: null, pc: 0, prev: -1, steps: 0, halted: false, chg: new Set(), p };
    st.pc = nextExec(0);
    codeEl.innerHTML = lines.map((L, i) => `<div class="ln"><i>${i + 1}</i><span>${hlLine(L.raw) || ' '}</span></div>`).join('');
    msgEl.innerHTML = o.intro || 'Press <b>Step</b> to run the highlighted line.';
    render();
  }
  const cell = (n, v, chg) => `<div class="cell${chg ? ' chg' : ''}"><span>${n}</span><b>${v === undefined ? '?' : v}</b></div>`;
  function render(){
    [...codeEl.children].forEach((d, i) => {
      d.classList.toggle('cur', !st.halted && i === st.pc);
      d.classList.toggle('was', i === st.prev);
    });
    if (cEl) {
      const key = st.halted ? null : o.cmap[st.pc];
      cEl.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('hot', x.dataset.k === key));
    }
    q('.sim-regs').innerHTML = o.regs.map(r => cell(r, st.regs[r], st.chg.has('r:' + r))).join('');
    if (o.mem) q('.sim-mem').innerHTML = Object.keys(st.mem).map(k => cell(`[${k}]`, st.mem[k], st.chg.has('m:' + k))).join('');
    if (o.flags !== false) q('.sim-flags').innerHTML = [['ZF', 'zero'], ['SF', 'sign (negative)'], ['CF', 'carry (unsigned overflow)'], ['OF', 'overflow (signed)']]
      .map(([f, t]) => `<span class="flag${st.flags ? (st.flags[f] ? ' on' : '') : ' dim'}" title="${t}">${f} ${st.flags ? +st.flags[f] : '·'}</span>`).join('');
    q('.sim-steps').textContent = `${st.steps} instruction${st.steps === 1 ? '' : 's'} executed` + (st.halted ? ' · finished' : '');
    stepBtn.disabled = st.halted;
  }
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'step') { stop(); step(); }
    else if (a.dataset.a === 'run') run();
    else reset();
  });
  if (inp) inp.addEventListener('change', reset);
  reset();
  const api = { step: () => { stop(); step(); }, stop, reset };
  SIMS.push(api);
  return api;
}

/* ================= SLIDE: INTRO ================= */
const inSim = makeSim($('inSim'), {
  src: () => `mov rax, qword[x]   ; load x
imul rax, rax       ; x * x
add rax, 1          ; + 1
mov qword[y], rax   ; store into y`,
  regs: ['rax'], flags: false,
  mem: () => ({ x: 6n, y: 0n }),
  intro: 'The CPU cannot compute directly in memory here: the value is <b>loaded</b> into a register first. Press <b>Step</b>.',
  done: st => `<br><span class="ok">Done: y = ${st.mem.y}.</span> Memory → register → compute → memory: that is the rhythm of almost every program.`,
});

/* ================= SLIDE: REGISTERS ================= */
const RG = [
  ['rax', 'return value', 'var(--amber)'], ['rbx', 'callee-saved', 'var(--violet)'],
  ['rcx', '4th argument · counter', 'var(--accent)'], ['rdx', '3rd argument · mul high', 'var(--accent)'],
  ['rsi', '2nd argument', 'var(--accent)'], ['rdi', '1st argument', 'var(--accent)'],
  ['rbp', 'frame pointer', 'var(--blue)'], ['rsp', 'stack pointer', 'var(--blue)'],
  ['r8', '5th argument', 'var(--accent)'], ['r9', '6th argument', 'var(--accent)'],
  ['r10', 'scratch', 'var(--line2)'], ['r11', 'scratch', 'var(--line2)'],
  ['r12', 'callee-saved', 'var(--violet)'], ['r13', 'callee-saved', 'var(--violet)'],
  ['r14', 'callee-saved', 'var(--violet)'], ['r15', 'callee-saved', 'var(--violet)'],
];
const RG_ROLE = {
  rax: 'the <b>accumulator</b>. A function returns its result in rax. <code>mul</code> and <code>div</code> always use it.',
  rbx: 'a general register. It is <b>callee-saved</b>: a function that uses it must restore the old value before <code>ret</code>.',
  rcx: 'the <b>4th argument</b> of a function, and the classic <b>counter</b> (the lecture keeps loop variables in rcx).',
  rdx: 'the <b>3rd argument</b>. <code>mul</code> puts the upper 64 bits of the product here.',
  rsi: 'the <b>2nd argument</b> (originally "source index" for string copies).',
  rdi: 'the <b>1st argument</b> of every function call (originally "destination index").',
  rbp: 'the <b>frame pointer</b>: a fixed reference point inside the current stack frame. Callee-saved.',
  rsp: 'the <b>stack pointer</b>: always points at the top of the stack. <code>push</code>, <code>pop</code>, <code>call</code> and <code>ret</code> change it.',
  r8: 'the <b>5th argument</b>. r8–r15 were added with 64-bit mode.', r9: 'the <b>6th argument</b>.',
  r10: 'a <b>scratch</b> register: free to use, any call may overwrite it.', r11: 'a <b>scratch</b> register: free to use, any call may overwrite it.',
};
['r12', 'r13', 'r14', 'r15'].forEach(r => RG_ROLE[r] = 'a general register. <b>Callee-saved</b>: if a function uses it, it must restore it before <code>ret</code>.');
// names of the parts: [64, 32, 16, high 8, low 8]
function rgParts(r){
  const L = r.match(/^r([a-d])x$/);
  if (L) return [r, 'e' + L[1] + 'x', L[1] + 'x', L[1] + 'h', L[1] + 'l'];
  if (/^r\d+$/.test(r)) return [r, r + 'd', r + 'w', null, r + 'b'];
  const b = r.slice(1);   // rsi -> si
  return [r, 'e' + b, b, null, b + 'l'];
}
const rgVal = {};
RG.forEach(([r]) => rgVal[r] = 0x1122334455667788n);
let rgSel = 'rax', rgChg = 0n;
$('rgTiles').innerHTML = RG.map(([r, t, c]) => `<button class="rg-t" data-r="${r}" style="--c:${c}"><b>${r}</b><span>${t}</span></button>`).join('');
function rgRender(){
  const v = rgVal[rgSel], p = rgParts(rgSel);
  document.querySelectorAll('.rg-t').forEach(b => b.classList.toggle('on', b.dataset.r === rgSel));
  $('rgRole').innerHTML = `<b>${rgSel}</b> is ${RG_ROLE[rgSel]}`;
  let by = '';
  for (let i = 7; i >= 0; i--) {
    const x = Number((v >> BigInt(i * 8)) & 0xFFn);
    by += `<div><span class="by${(rgChg >> BigInt(i * 8)) & 0xFFn ? ' chg' : ''}${x ? '' : ' z'}">${x.toString(16).toUpperCase().padStart(2, '0')}</span><small>byte ${i}</small></div>`;
  }
  $('rgBytes').innerHTML = by;
  const part = (n, bits, col, from, to) => {
    const pv = (v >> BigInt(from * 8)) & ((1n << BigInt(bits)) - 1n);
    return `<div class="rg-n" style="--c:${col};grid-column:${8 - to} / ${9 - from}" title="${n} = ${hex(pv, bits / 4)}"><b>${n}</b><span>${bits >= 16 ? hex(pv, bits / 4) : ''}</span></div>`;
  };
  $('rgNames').innerHTML = part(p[0], 64, 'var(--accent)', 0, 7) + part(p[1], 32, 'var(--blue)', 0, 3) + part(p[2], 16, 'var(--violet)', 0, 1)
    + (p[3] ? part(p[3], 8, 'var(--amber)', 1, 1) : '') + part(p[4], 8, 'var(--amber)', 0, 0);
  $('rgBtns').innerHTML = p.filter(Boolean).map((n, i) => `<button class="btn" data-w="${i}">mov ${n}, value</button>`).join('');
}
function rgWrite(w){
  const p = rgParts(rgSel), name = p[w], old = rgVal[rgSel];
  let raw;
  try { raw = BigInt(($('rgIn').value || '0').trim()); } catch (e) { $('rgMsg').innerHTML = 'Type a number, e.g. <code>255</code> or <code>0xFF</code>.'; return; }
  const bits = [64, 32, 16, 8, 8][w], mask = (1n << BigInt(bits)) - 1n, v = U64(raw) & mask;
  let nv, msg;
  if (w === 0) { nv = v; msg = `the whole 64-bit register is replaced.`; }
  else if (w === 1) { nv = v; msg = `<b>Careful:</b> writing a 32-bit register <b>sets the upper 32 bits to zero</b>. An x86-64 rule, so the CPU never has to wait for the old value.`; }
  else if (w === 2) { nv = (old & ~0xFFFFn) | v; msg = `only the low 16 bits change. The upper 48 bits keep their old value.`; }
  else if (w === 3) { nv = (old & ~0xFF00n) | (v << 8n); msg = `<b>${name}</b> is the <b>second</b> byte (bits 8–15). Everything else stays.`; }
  else { nv = (old & ~0xFFn) | v; msg = `only the lowest byte changes.`; }
  rgVal[rgSel] = nv; rgChg = old ^ nv;
  const cut = U64(raw) !== v ? ` <span class="muted">(${esc($('rgIn').value)} does not fit in ${bits} bits: only the low ${bits} bits are kept.)</span>` : '';
  $('rgMsg').innerHTML = `<code>mov ${name}, ${hex(v, 2)}</code>: ${msg}${cut}`;
  rgRender();
}
$('rgTiles').addEventListener('click', e => {
  const b = e.target.closest('.rg-t'); if (!b) return;
  rgSel = b.dataset.r; rgChg = 0n;
  $('rgMsg').innerHTML = `The same 64 bits have several names: smaller names reach only the <b>lower part</b>. Try writing <code>0xFF</code> through the different names.`;
  rgRender();
});
$('rgBtns').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b) rgWrite(+b.dataset.w); });
$('rgForm').addEventListener('submit', e => { e.preventDefault(); rgWrite(0); });
$('rgMsg').innerHTML = 'One register, several names: <b>rax</b> is all 64 bits, <b>eax</b> the lower 32, <b>ax</b> the lower 16, <b>al</b> the lowest byte. Try the buttons.';
rgRender();

/* ================= SLIDE: SECTIONS ================= */
const SE_ANS = {
  text: '<b>.text</b> holds the instructions. It is loaded <b>read-only</b> and executable, so a program cannot overwrite its own code by accident.',
  data: '<b>.data</b> holds <b>initialised</b> data. <code>N dq 5</code> stores the 8 bytes of the 5 in the executable file, and the loader copies them into memory.',
  bss: '<b>.bss</b> holds <b>uninitialised</b> data. Only its <b>size</b> is in the file (here 64 + 8 bytes), never the bytes themselves: the loader fills it with zeros. A 1 MB buffer costs nothing in the file.',
  heap: 'The <b>heap</b> is not a section of the file: it is memory requested while the program runs (<code>malloc</code>). It grows upwards, after .bss.',
  stack: 'The <b>stack</b>: return addresses, saved registers, local variables. It starts at a high address and <b>grows down</b>, towards the heap.',
};
const SE_ORDER = ['data', 'bss', 'text', 'heap', 'stack'];
let seCur = 'data';
function seShow(s){
  seCur = s;
  document.querySelectorAll('#seSrc .se-blk, #seMem .se-r').forEach(x => x.classList.toggle('on', x.dataset.s === s));
  $('seAns').innerHTML = SE_ANS[s];
}
document.querySelectorAll('#seSrc .se-blk, #seMem .se-r[data-s]').forEach(x => {
  x.addEventListener('pointerenter', () => seShow(x.dataset.s));
  x.addEventListener('click', () => seShow(x.dataset.s));
});
seShow('data');

/* ================= SLIDE: ARRAY ================= */
const AR = [1, 3, 3, 0, 0, 4, 1, 2, 1, 3, 0, 4, 2, 2, 1, 1];
const AR_RC = ['var(--amber)', 'var(--violet)', 'var(--blue)', 'var(--pink)'];
let arI = 2, arJ = 1, arSz = 8;
function arRender(){
  const k = arI * 4 + arJ, off = k * arSz, d = arSz === 8 ? 'dq' : 'dd';
  let m = '<span></span>' + [0, 1, 2, 3].map(j => `<span class="hd">j=${j}</span>`).join('');
  for (let i = 0; i < 4; i++) {
    m += `<span class="hd">i=${i}</span>`;
    for (let j = 0; j < 4; j++) m += `<button class="row${i === arI && j === arJ ? ' on' : ''}" style="--rc:${AR_RC[i]}" data-i="${i}" data-j="${j}">${AR[i * 4 + j]}</button>`;
  }
  $('arMat').innerHTML = m;
  $('arDecl').innerHTML = `<span class="dr">SECTION .data</span>\n<span class="lb">graph</span> <span class="dr">${d}</span> `
    + AR.map((v, x) => `<span class="n${x === k ? ' hot' : ''}">${v}</span>`).join(', ');
  $('arStrip').innerHTML = AR.map((v, x) => `<div><span class="v${x === k ? ' on' : ''}" style="--rc:${AR_RC[x >> 2]}">${v}</span><small>+${x * arSz}</small></div>`).join('');
  $('arCalc').innerHTML = `<b>graph[${arI}][${arJ}]</b>: index = i · 4 + j = ${arI} · 4 + ${arJ} = <b>${k}</b> &nbsp;→&nbsp; offset = ${k} · ${arSz} B = <b>${off}</b> &nbsp;→&nbsp; address <span class="big">graph + ${off}</span>, value <span class="big">${AR[k]}</span>`;
  const dst = arSz === 8 ? 'rbx' : 'ebx';
  $('arAsm').innerHTML = [
    `mov rax, ${arI}             ; i`,
    `imul rax, 4            ; i * 4 (4 elements per row)`,
    `add rax, ${arJ}             ; + j  -> index ${k}`,
    `mov ${dst}, [graph + rax*${arSz}]   ; ${dst} = ${AR[k]}`,
  ].map(hlLine).join('\n');
}
$('arMat').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; arI = +b.dataset.i; arJ = +b.dataset.j; arRender(); });
$('arSize').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  arSz = +b.dataset.v;
  $('arSize').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  arRender();
});
function arNext(){ const k = (arI * 4 + arJ + 1) % 16; arI = k >> 2; arJ = k & 3; arRender(); }
arRender();

/* ================= SLIDE: JUMPS ================= */
function jpRender(){
  const a = BigInt(Math.round(+$('jpA').value || 0)), b = BigInt(Math.round(+$('jpB').value || 0));
  const { r, F } = subFlags(a, b);
  $('jpFlags').innerHTML = `<span>${a} − ${b} = <span class="res">${r}</span></span>` +
    ['ZF', 'SF', 'CF', 'OF'].map(f => `<span class="flag${F[f] ? ' on' : ''}">${f} ${+F[f]}</span>`).join('');
  const FL = { je: 'ZF=1', jne: 'ZF=0', jg: 'ZF=0 and SF=OF', jge: 'SF=OF', jl: 'SF≠OF', jle: 'ZF=1 or SF≠OF', ja: 'CF=0 and ZF=0', jb: 'CF=1' };
  $('jpTab').innerHTML = Object.entries(COND).map(([j, c]) => {
    const t = c.f(F);
    return `<div class="${c.u ? 'us' : ''}"><code>${j}</code></div><div class="${c.u ? 'us' : ''}">jump if ${c.t} <span class="tg">${FL[j]}</span>${c.u ? '<span class="tg">unsigned</span>' : ''}</div><div class="tk ${t ? 'y' : 'n'}">${t ? 'jumps' : 'no jump'}</div>`;
  }).join('');
  const diff = COND.jl.f(F) !== COND.jb.f(F);
  $('jpMsg').innerHTML = diff
    ? `<b>Same bits, two readings.</b> As a <b>signed</b> number ${a < b ? a : b} is smaller, so <code>jl</code>/<code>jg</code> decide one way. As an <b>unsigned</b> number a negative value is huge (−1 = 0xFFFF…FFFF), so <code>jb</code>/<code>ja</code> decide the other way. <code>cmp</code> does not know which you mean: the jump decides.`
    : `<code>cmp</code> only sets the flags. <code>jg</code>/<code>jl</code> read them as <b>signed</b> numbers (SF, OF), <code>ja</code>/<code>jb</code> as <b>unsigned</b> numbers (CF). For these two values both readings agree. Try <b>−1, 1</b>.`;
}
$('jpForm').addEventListener('input', jpRender);
$('jpForm').addEventListener('submit', e => e.preventDefault());
document.querySelectorAll('[data-jp]').forEach(b => b.addEventListener('click', () => {
  const [a, c] = b.dataset.jp.split(' '); $('jpA').value = a; $('jpB').value = c; jpRender();
}));
jpRender();

/* ================= SLIDE: SUM OF SQUARES ================= */
const sqSim = makeSim($('sqSim'), {
  src: N => `SECTION .data
    N        dq ${N}
    Ergebnis dq 0

SECTION .text
global main
main:
    mov rcx, 1

schleife:
    cmp rcx, qword[N]
    jg ende
    ; Berechnung
    mov rdx, rcx
    imul rdx, rdx
    add qword[Ergebnis], rdx
    ; Rest der Schleife
    inc rcx
    jmp schleife

    ; Rueckgabe
ende:
    xor rax, rax
    ret`,
  param: { name: 'N', min: 1, max: 10, val: 3 },
  regs: ['rcx', 'rdx', 'rax'],
  mem: N => ({ N: BigInt(N), Ergebnis: 0n }),
  intro: '<b>rcx</b> is the counter <i>i</i>, <b>rdx</b> holds i², the running sum lives in memory at <b>Ergebnis</b>. Change N and press <b>Step</b> or <b>Run</b>.',
  done: st => { const N = st.p; return `main returns. <span class="ok">Ergebnis = 1² + … + ${N}² = ${st.mem.Ergebnis}</span> <span class="muted">(check: N(N+1)(2N+1)/6 = ${N * (N + 1) * (2 * N + 1) / 6})</span>. rax = 0 is main's return code: "no error".`; },
});

/* ================= SLIDE: C TO ASSEMBLER ================= */
const caSim = makeSim($('caSim'), {
  src: () => `_start:
    ; i (rcx) = 0
    xor rcx, rcx
    ; sum (rax) = 0
    xor rax, rax

schleife:
    ; i < 10
    cmp rcx, 10
    jge ende
    ; sum -= i
    sub rax, rcx
    inc rcx
    jmp schleife

ende:
    ; ...`,
  c: [
    '<span data-k="r0"><span class="v">res</span> = <span class="n">0</span>;</span>',
    '<span class="k">for</span>(<span data-k="init"><span class="v">i</span> = <span class="n">0</span></span>; <span data-k="cond"><span class="v">i</span> &lt; <span class="n">10</span></span>; <span data-k="inc"><span class="v">i</span>++</span>){',
    '    <span data-k="body"><span class="v">res</span> -= <span class="v">i</span>;</span>',
    '<span data-k="end">}</span>',
  ],
  cmap: { 2: 'init', 4: 'r0', 8: 'cond', 9: 'cond', 11: 'body', 12: 'inc', 13: 'end' },
  regs: ['rcx', 'rax'],
  intro: 'Two registers instead of two variables: <b>rcx</b> is <i>i</i>, <b>rax</b> is <i>res</i>. The condition <code>i &lt; 10</code> becomes <code>jge ende</code>: leave when <b>i ≥ 10</b>.',
  done: st => `<br><span class="ok">Loop finished: res (rax) = 0 − 0 − 1 − … − 9 = ${st.regs.rax}.</span>`,
});

/* ================= SLIDE: FACTORIAL ================= */
const faSim = makeSim($('faSim'), {
  src: n => `_start:
        mov rcx, [n]
        mov rax, 1
loop_start:
        cmp rcx, 0
        je end_loop
        mul rcx
        dec rcx
        jmp loop_start
end_loop:
        ret`,
  param: { name: 'n', min: 0, max: 12, val: 4 },
  regs: ['rcx', 'rax', 'rdx'],
  mem: n => ({ n: BigInt(n) }),
  intro: 'Guess first, then <b>Step</b> through it with a small n.',
  done: st => `return. <span class="ok">rax = ${st.p}! = ${st.regs.rax}</span>`,
});
const faItems = [...document.querySelectorAll('#faList li')];
function faNext(){
  const nx = faItems.find(li => !li.classList.contains('on'));
  if (nx) nx.classList.add('on'); else faSim.step();
}

/* ================= SLIDE: STACK ================= */
const SK_BASE = 0x7FF0, SK_N = 7;   // shortened addresses; the stack below 0x7FF0 belongs to this demo
let skRsp, skMem, skRax;
function skReset(){
  skRsp = SK_BASE; skMem = {}; skRax = undefined;
  $('skMsg').innerHTML = 'rsp points at the caller\'s data. <b>Push</b> a few values (or press <b>Space</b>), then pop them again.';
  skRender();
}
function skRender(){
  let h = '<div class="sk-hd">address · higher at the top</div>';
  for (let i = 0; i < SK_N; i++) {
    const a = SK_BASE - i * 8, v = i === 0 ? 'caller' : skMem[a];
    const cls = i === 0 ? 'base' : a === skRsp ? 'used top' : a > skRsp ? 'used' : v !== undefined ? 'stale' : '';
    h += `<div class="sk-c ${cls}"><small>${hex(a)}</small><div>${v ?? ''}</div><b>${a === skRsp ? '← rsp' : ''}</b></div>`;
  }
  $('skStack').innerHTML = h;
  $('skRegs').innerHTML = `<div class="cell chg"><span>rsp</span><b>${hex(skRsp)}</b></div><div class="cell"><span>rax</span><b>${skRax ?? '?'}</b></div>`
    + `<div class="cell"><span>on stack</span><b>${(SK_BASE - skRsp) / 8}</b></div>`;
}
function skPush(){
  const v = Math.round(+$('skIn').value || 0);
  if (skRsp <= SK_BASE - (SK_N - 1) * 8) { $('skMsg').innerHTML = 'The demo stack is full. (A real one is 8 MB by default; overflow it and you get a <b>stack overflow</b>.)'; return; }
  const old = skRsp; skRsp -= 8; skMem[skRsp] = v;
  $('skMsg').innerHTML = `<code>push ${v}</code>: rsp = ${hex(old)} − 8 = <b>${hex(skRsp)}</b>, then ${v} is written to [rsp]. The stack grew, <b>rsp got smaller</b>.`;
  $('skIn').value = v + 1;
  skRender();
}
function skPop(){
  if (skRsp >= SK_BASE) { $('skMsg').innerHTML = 'Nothing of ours is on the stack: a <code>pop</code> now would take the caller\'s data. Every <code>push</code> needs exactly one <code>pop</code>.'; return; }
  const old = skRsp; skRax = skMem[skRsp]; skRsp += 8;
  $('skMsg').innerHTML = `<code>pop rax</code>: rax = [rsp] = <b>${skRax}</b>, then rsp = ${hex(old)} + 8 = <b>${hex(skRsp)}</b>. The ${skRax} is still in memory (grey), but no longer on the stack.`;
  skRender();
}
$('skForm').addEventListener('submit', e => { e.preventDefault(); skPush(); });
$('skPop').onclick = skPop;
$('skReset').onclick = skReset;
skReset();

/* ================= SLIDE: CALLING CONVENTION ================= */
const CC_REG = ['rdi', 'rsi', 'rdx', 'rcx', 'r8', 'r9'], CC_ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
function ccRender(n){
  const vals = Array.from({ length: n }, (_, i) => (i + 1) * 10);
  $('ccC').innerHTML = `<span class="k">long</span> r = f(${vals.map(v => `<span class="n">${v}</span>`).join(', ')});`;
  $('ccMap').innerHTML = vals.map((v, i) => i < 6
    ? `<div class="cc-a rg"><span>${CC_ORD[i]} · ${v}</span><b>${CC_REG[i]}</b></div>`
    : `<div class="cc-a st"><span>${CC_ORD[i]} · ${v}</span><b>[rsp+${(i - 5) * 8}]</b></div>`).join('');
  const L = [];
  vals.slice(0, 6).forEach((v, i) => L.push(`mov ${CC_REG[i]}, ${v}`.padEnd(18) + `; ${CC_ORD[i]} argument`));
  const extra = vals.slice(6);
  if (extra.length % 2) L.push('sub rsp, 8'.padEnd(18) + '; keep rsp 16-byte aligned');
  extra.slice().reverse().forEach((v, i) => L.push(`push ${v}`.padEnd(18) + `; ${CC_ORD[5 + extra.length - i]}${i === 0 ? ': pushed right to left' : ''}`));
  L.push('call f'.padEnd(18) + '; pushes the return address');
  if (extra.length) L.push(`add rsp, ${(extra.length + extra.length % 2) * 8}`.padEnd(18) + '; caller removes stack args');
  L.push('mov qword[r], rax'.padEnd(18) + '; result comes back in rax');
  $('ccAsm').innerHTML = L.map(hlLine).join('\n');
}
$('ccN').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  $('ccN').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  ccRender(+b.textContent);
});
ccRender(3);

/* ================= SLIDE: STACK FRAME ================= */
const FR_CODE = [
  'main:',
  '    mov rdi, 7        ; 1st argument',
  '    call square',
  '    ; rax = 49 here',
  '',
  'square:',
  '    push rbp          ; prologue',
  '    mov rbp, rsp',
  '    sub rsp, 16',
  '    mov [rbp-8], rdi  ; x = argument',
  '    mov rax, [rbp-8]',
  '    imul rax, rax',
  '    mov rsp, rbp      ; epilogue',
  '    pop rbp',
  '    ret',
];
// every step: next line, register changes, stack cells written (address: text) and cells that become stale
const FR_STEPS = [
  { pc: 1, msg: '<code>main</code> is running. rsp points at the last of main\'s data, rbp at the start of main\'s frame (above the picture). Press <b>Step</b>.' },
  { pc: 2, rdi: 7, msg: '<code>mov rdi, 7</code>: the first argument goes into <b>rdi</b>, as the calling convention says.' },
  { pc: 6, rsp: 0x7FE8, put: { 0x7FE8: 'return → main' }, msg: '<code>call square</code>: <b>pushes the return address</b> (the line after the call) and jumps to square. rsp = 0x7FF0 − 8 = 0x7FE8.' },
  { pc: 7, rsp: 0x7FE0, put: { 0x7FE0: 'old rbp 0x8010' }, msg: '<code>push rbp</code>: save the caller\'s frame pointer. rbp is callee-saved, so square must give it back.' },
  { pc: 8, rbp: 0x7FE0, msg: '<code>mov rbp, rsp</code>: square\'s frame starts here. From now on <b>rbp stays fixed</b>, while rsp may move.' },
  { pc: 9, rsp: 0x7FD0, put: { 0x7FD8: '', 0x7FD0: '' }, msg: '<code>sub rsp, 16</code>: make room for local variables. 16 bytes keep rsp 16-byte aligned.' },
  { pc: 10, put: { 0x7FD8: 'x = 7' }, msg: '<code>mov [rbp-8], rdi</code>: the local variable x lives at rbp − 8 = 0x7FD8.' },
  { pc: 11, rax: 7, msg: '<code>mov rax, [rbp-8]</code>: load x. Locals are always found <b>relative to rbp</b>.' },
  { pc: 12, rax: 49, msg: '<code>imul rax, rax</code>: rax = 7 · 7 = 49. The result is already where the caller expects it: in <b>rax</b>.' },
  { pc: 13, rsp: 0x7FE0, stale: [0x7FD8, 0x7FD0], msg: '<code>mov rsp, rbp</code>: drop all locals in one go, however much was pushed.' },
  { pc: 14, rsp: 0x7FE8, rbp: 0x8010, stale: [0x7FE0], msg: '<code>pop rbp</code>: rbp = 0x8010 again: the caller\'s frame pointer is back.' },
  { pc: 3, rsp: 0x7FF0, stale: [0x7FE8], msg: '<code>ret</code>: pop the return address and jump back into main. <span class="ok">rsp = 0x7FF0 and rbp = 0x8010, exactly as before the call, and rax = 49.</span>' },
];
let frK = 0;
function frState(k){
  const s = { rsp: 0x7FF0, rbp: 0x8010, rdi: undefined, rax: undefined, cells: { 0x7FF8: ['main data', 'main'], 0x7FF0: ['main data', 'main'] }, chg: new Set(), fresh: new Set() };
  for (let i = 0; i <= k; i++) {
    const t = FR_STEPS[i];
    ['rsp', 'rbp', 'rdi', 'rax'].forEach(r => { if (t[r] !== undefined) { s[r] = t[r]; if (i === k) s.chg.add(r); } });
    Object.entries(t.put || {}).forEach(([a, v]) => { s.cells[a] = [v, 'fn']; if (i === k) s.fresh.add(+a); });
    (t.stale || []).forEach(a => s.cells[a][1] = 'stale');
  }
  return s;
}
function frRender(){
  const t = FR_STEPS[frK], s = frState(frK);
  $('frCode').innerHTML = FR_CODE.map((l, i) => `<div class="ln${i === t.pc ? ' cur' : ''}">${hlLine(l) || ' '}</div>`).join('');
  let h = `<div class="fr-top">${s.rbp === 0x8010 ? '↑ main\'s frame · <b style="color:var(--blue)">rbp = 0x8010</b>' : '↑ main\'s frame'}</div>`;
  for (let a = 0x7FF8; a >= 0x7FD0; a -= 8) {
    const c = s.cells[a] || ['', ''];
    const mk = (a === s.rsp ? '<span class="sp">← rsp</span>' : '') + (a === s.rbp ? '<span class="bp">← rbp</span>' : '');
    h += `<div class="fr-c ${c[1]}${s.fresh.has(a) ? ' new' : ''}"><small>${hex(a)}</small><div>${c[0]}</div><b>${mk}</b></div>`;
  }
  $('frStack').innerHTML = h;
  $('frRegs').innerHTML = ['rsp', 'rbp', 'rdi', 'rax'].map(r => `<div class="cell${s.chg.has(r) ? ' chg' : ''}"><span>${r}</span><b>${s[r] === undefined ? '?' : r[1] === 's' || r === 'rbp' ? hex(s[r]) : s[r]}</b></div>`).join('');
  $('frMsg').innerHTML = t.msg;
  $('frStep').disabled = frK === FR_STEPS.length - 1;
}
function frStep(){ if (frK < FR_STEPS.length - 1) { frK++; frRender(); } }
$('frStep').onclick = frStep;
$('frReset').onclick = () => { frK = 0; frRender(); };
frRender();

/* ================= SPACE KEY PER SLIDE ================= */
const SPACE = {
  'intro': inSim.step,
  'sections': () => seShow(SE_ORDER[(SE_ORDER.indexOf(seCur) + 1) % SE_ORDER.length]),
  'array': arNext,
  'squares': sqSim.step,
  'c-to-asm': caSim.step,
  'factorial': faNext,
  'stack': skPush,
  'frame': frStep,
};

/* ================= START ================= */
const k0 = names.indexOf(location.hash.slice(1));
go(k0 >= 0 ? k0 : 0);
})();
