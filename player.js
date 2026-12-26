import { store, draw, remaining } from './store.js';
import { send } from './backup.js';

const $ = s => document.querySelector(s);
const tub = $('#tub'), pool = $('#pool'), scoop = $('#scoop'), host = $('#host'),
  bubble = $('#bubble'), countEl = $('#count'), tubmsg = $('#tubmsg'),
  rnd = $('#rnd'), reveal = $('#reveal'), cKick = $('#cKick'), cTitle = $('#cTitle'), cNum = $('#cNum'), cNote = $('#cNote'), cBtn = $('#cBtn');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const SAY = {
  idle: 'ลองตักไข่ดูสิ! ลุ้นรางวัลรับปีใหม่ 2570',
  scoop: 'ลุ้นๆๆ… ใจเย็นๆ นะ',
  prize: 'เย้! ยินดีด้วยนะ!',
  blank: 'ไข่ใบนี้ว่างเปล่า ตักใหม่ได้เลย!',
  empty: 'ไข่หมดแล้ว ขอบคุณที่มาร่วมสนุกนะ',
  closed: 'ร้านพักสักครู่ รอทีมงานเปิดนะ',
  dance: 'สุ่มๆๆ… เต้นไปด้วยกัน!',
};

let game = null, busy = false, moodTimer = null;
const eggs = [];

/* ---------- ตกแต่ง ---------- */
function bunting() {
  const el = $('#bunting'), cols = ['#e5383b', '#ffc83d', '#1d8b50', '#ff6fb5', '#3aa7ff'];
  el.innerHTML = '';
  for (let i = 0; i < Math.ceil(innerWidth / 52) + 1; i++) {
    const f = document.createElement('i');
    f.className = 'flag';
    f.style.setProperty('--c', cols[i % cols.length]);
    f.style.setProperty('--d', (-(i % 7) * 0.45) + 's');
    el.append(f);
  }
}

function setMood(m) {
  host.dataset.mood = m;
  bubble.textContent = SAY[m];
  clearTimeout(moodTimer);
  if (m === 'prize' || m === 'blank') moodTimer = setTimeout(() => setMood(baseMood()), 4500);
}
const baseMood = () => !game ? 'idle' : !game.open ? 'closed' : remaining(game) <= 0 ? 'empty' : 'idle';

/* ---------- ไข่ ---------- */
function sizeEggs() {
  const W = tub.clientWidth, H = tub.clientHeight;
  if (!W) return;
  const area = Math.PI / 4 * W * H * 0.78;
  const ew = Math.min(W * 0.15, Math.sqrt(area * 0.82 / (35 * 1.27)));
  tub.style.setProperty('--ew', ew.toFixed(1) + 'px');
}

function freeSpot() {
  const W = tub.clientWidth, H = tub.clientHeight;
  const ew = parseFloat(tub.style.getPropertyValue('--ew')) || 36;
  let best = { u: .5, v: .5 }, bestD = -1;
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random());
    const u = .5 + Math.cos(a) * r * .41, v = .5 + Math.sin(a) * r * .39;
    let d = 1e9;
    for (const e of eggs) if (!e.gone) d = Math.min(d, Math.hypot(e.u * W - u * W, e.v * H - v * H));
    if (d > ew * 1.05) return { u, v };
    if (d > bestD) { bestD = d; best = { u, v }; }
  }
  return best;
}

function addEgg(delay = 0) {
  const s = freeSpot();
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'egg c' + (Math.random() * 3 | 0);
  el.setAttribute('aria-label', 'ไข่');
  el.style.cssText = `--u:${s.u};--v:${s.v};--d:${(-Math.random() * 3).toFixed(2)}s;--t:${(2.6 + Math.random() * 2).toFixed(2)}s;--in:${delay}ms`;
  el.innerHTML = '<b><i></i></b>';
  const e = { el, u: s.u, v: s.v, gone: false };
  el.addEventListener('click', () => onEgg(e));
  pool.append(el);
  eggs.push(e);
}

function removeEgg(e) {
  e.gone = true;
  e.el.classList.add('pop');
  setTimeout(() => e.el.remove(), 350);
}

let firstRender = true;
function reconcile() {
  if (busy || !game) return;
  const target = Math.min(remaining(game), 80);
  let live = eggs.filter(e => !e.gone);
  while (live.length < target) { addEgg(firstRender ? live.length * 35 : 0); live = eggs.filter(e => !e.gone); }
  while (live.length > target) { removeEgg(live[Math.random() * live.length | 0]); live = eggs.filter(e => !e.gone); }
  firstRender = false;
}

function render() {
  const n = remaining(game);
  countEl.textContent = n > 0 ? `ไข่เหลือ ${n} ใบ` : 'ไข่หมดแล้ว';
  const blocked = !game.open || n <= 0;
  tubmsg.hidden = !blocked;
  rnd.disabled = busy || blocked;
  if (blocked) tubmsg.textContent = game.open ? 'ไข่หมดแล้ว ขอบคุณที่ร่วมสนุก' : 'ร้านพักสักครู่ รอทีมงานเปิดนะ';
  if (!busy && !['prize', 'blank'].includes(host.dataset.mood)) setMood(baseMood());
  reconcile();
}

/* ---------- ที่ตักไข่ ---------- */
function moveScoop(x, y, anim) {
  scoop.classList.toggle('anim', !!anim);
  scoop.style.transform = `translate(${x}px,${y}px)`;
  scoop.classList.add('on');
}
const hideScoop = () => scoop.classList.remove('on');

pool.addEventListener('pointermove', ev => {
  if (ev.pointerType !== 'mouse' || busy) return;
  const r = tub.getBoundingClientRect();
  tub.classList.add('follow');
  moveScoop(ev.clientX - r.left, ev.clientY - r.top, false);
});
pool.addEventListener('pointerleave', () => { if (!busy) { hideScoop(); tub.classList.remove('follow'); } });

function ripple(x, y) {
  const r = document.createElement('i');
  r.className = 'ripple';
  r.style.left = x + 'px'; r.style.top = y + 'px';
  tub.append(r);
  setTimeout(() => r.remove(), 950);
}

/* ---------- ตักไข่ ---------- */
async function onEgg(e) {
  if (busy || !game || e.gone) return;
  busy = true; rnd.disabled = true;
  await doScoop(e);
  busy = false;
  render();
}

// ปุ่มสุ่ม: เขย่าไข่ ที่ตักวิ่งไปทั่วกะละมัง มาสคอตเต้น แล้วตักใบที่สุ่มได้
rnd.addEventListener('click', async () => {
  const live = eggs.filter(e => !e.gone);
  if (busy || !game || !game.open || !live.length) return;
  busy = true; rnd.disabled = true;
  const W = tub.clientWidth, H = tub.clientHeight;
  tub.classList.add('shuffle');
  document.body.classList.add('dancing');
  setMood('dance');
  if (!scoop.classList.contains('on')) {
    scoop.classList.remove('anim');
    scoop.style.transform = `translate(${W * 1.05}px,${H * .1}px)`;
    void scoop.offsetWidth;
  }
  for (let i = 0; i < 6; i++) {
    const e = live[Math.random() * live.length | 0];
    moveScoop(e.u * W, e.v * H, true);
    await sleep(300);
  }
  const chosen = live[Math.random() * live.length | 0];
  tub.classList.remove('shuffle');
  document.body.classList.remove('dancing');
  await doScoop(chosen);
  busy = false;
  render();
});

async function doScoop(e) {
  setMood('scoop');
  const W = tub.clientWidth, H = tub.clientHeight;
  const ew = parseFloat(tub.style.getPropertyValue('--ew')) || 36;
  const x = e.u * W, y = e.v * H;

  if (!scoop.classList.contains('on')) {
    scoop.classList.remove('anim');
    scoop.style.transform = `translate(${W * 1.05}px,${H * .1}px)`;
    void scoop.offsetWidth;
  }
  moveScoop(x, y, true);
  ripple(x, y);
  setTimeout(() => { e.el.classList.add('lifted'); moveScoop(x, y - ew * .45, true); }, 380);

  let res;
  try { [res] = await Promise.all([draw(), sleep(1000)]); }
  catch (err) { console.error(err); res = { status: 'error' }; }

  hideScoop();
  tub.classList.remove('follow');
  if (res.status === 'prize' || res.status === 'blank') send({ type: 'draw', t: Date.now(), result: res.status, name: res.name || '', no: res.no ?? '' });
  if (res.status === 'prize' || res.status === 'blank') {
    e.gone = true; e.el.remove();
    setMood(res.status);
    await showReveal(res);
  } else {
    e.el.classList.remove('lifted');
    await showReveal(res);
  }
}

/* ---------- เผยผล ---------- */
async function showReveal(res) {
  const k = res.status;
  reveal.hidden = false;
  reveal.className = 'reveal ' + (k === 'prize' || k === 'blank' ? k : 'plain');
  void reveal.offsetWidth;

  cNum.hidden = !(k === 'prize' && res.no != null);
  if (!cNum.hidden) cNum.querySelector('b').textContent = res.no;
  if (k === 'prize') {
    cKick.textContent = 'ยินดีด้วย! คุณได้รับ';
    cTitle.textContent = res.name;
    cNote.textContent = 'แสดงหน้าจอนี้กับทีมงานเพื่อรับของรางวัล';
  } else if (k === 'blank') {
    cKick.textContent = 'ไข่ใบนี้ว่างเปล่า';
    cTitle.textContent = 'ขอบคุณที่ร่วมสนุก';
    cNote.textContent = 'สุขสันต์ปีใหม่ 2570 ตักต่อได้เลย';
  } else {
    cKick.textContent = k === 'closed' ? 'ร้านพักสักครู่' : k === 'empty' ? 'ไข่หมดแล้ว' : 'เชื่อมต่อไม่ได้';
    cTitle.textContent = k === 'closed' ? 'รอทีมงานเปิดนะ' : k === 'empty' ? 'ขอบคุณที่ร่วมสนุก' : 'ลองใหม่อีกครั้ง';
    cNote.textContent = k === 'error' ? 'ตรวจสอบอินเทอร์เน็ตแล้วลองตักอีกครั้ง' : 'สุขสันต์ปีใหม่ 2570';
  }

  if (k === 'prize' || k === 'blank') {
    await sleep(1200);
    reveal.classList.add('cracked');
    if (k === 'prize') confetti();
  } else {
    reveal.classList.add('cracked');
  }
  cBtn.textContent = k === 'prize' || k === 'blank' ? 'ตักต่อเลย' : 'ปิด';
  cBtn.focus({ preventScroll: true });
  await new Promise(r => { cBtn.onclick = r; });
  stopConfetti();
  reveal.hidden = true;
}

/* ---------- confetti ---------- */
const cv = $('#confetti'), cx = cv.getContext('2d');
let parts = [], raf = 0, t0 = 0;
function confetti() {
  cv.width = innerWidth; cv.height = innerHeight;
  const cols = ['#e5383b', '#ffc83d', '#1d8b50', '#ff6fb5', '#3aa7ff', '#fff3d1'];
  parts = Array.from({ length: 150 }, () => ({
    x: cv.width / 2, y: cv.height * .42,
    vx: (Math.random() - .5) * 16, vy: -Math.random() * 15 - 4,
    s: 6 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .4,
    c: cols[Math.random() * cols.length | 0],
  }));
  t0 = performance.now();
  cancelAnimationFrame(raf);
  const tick = now => {
    cx.clearRect(0, 0, cv.width, cv.height);
    for (const p of parts) {
      p.vy += .36; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r);
      cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .66); cx.restore();
    }
    if (now - t0 < 3800) raf = requestAnimationFrame(tick); else cx.clearRect(0, 0, cv.width, cv.height);
  };
  raf = requestAnimationFrame(tick);
}
function stopConfetti() { cancelAnimationFrame(raf); cx.clearRect(0, 0, cv.width, cv.height); }

/* ---------- มาสคอต ---------- */
const santa = $('#santa'), poster = $('#poster');
santa.addEventListener('click', () => {
  santa.classList.remove('poke'); void santa.offsetWidth; santa.classList.add('poke');
  setTimeout(() => santa.classList.remove('poke'), 700);
});
poster.addEventListener('click', () => {
  poster.classList.remove('hop'); void poster.offsetWidth; poster.classList.add('hop');
  setTimeout(() => poster.classList.remove('hop'), 1500);
});

/* ---------- เริ่มทำงาน ---------- */
bunting();
addEventListener('resize', bunting);
new ResizeObserver(sizeEggs).observe(tub);
sizeEggs();
if (store.mode === 'demo') $('#demo').hidden = false;
store.subscribe(g => { game = g; sizeEggs(); render(); });
