import { store, defaultGame, remaining, activeQty, sortedPrizes, uid, setRange } from './store.js';
import { ADMIN_PIN } from './config.js';
import { send, fetchLatest, backupEnabled } from './backup.js';

const $ = s => document.querySelector(s);
const gate = $('#gate'), app = $('#app');

/* ---------- รหัสเข้าหลังบ้าน ---------- */
function enter() { gate.hidden = true; app.hidden = false; start(); }
if (!ADMIN_PIN || sessionStorage.getItem('egg-admin') === '1') enter();
$('#pinGo').onclick = tryPin;
$('#pin').addEventListener('keydown', e => { if (e.key === 'Enter') tryPin(); });
function tryPin() {
  if ($('#pin').value === ADMIN_PIN) { sessionStorage.setItem('egg-admin', '1'); enter(); }
  else { $('#pinErr').hidden = false; $('#pin').select(); }
}

/* ---------- ช่วยเหลือ ---------- */
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1400);
}
async function change(fn, msg = 'บันทึกแล้ว') {
  try { await store.update(g => { fn(g); return g; }); toast(msg); }
  catch (e) { console.error(e); toast('บันทึกไม่สำเร็จ ลองอีกครั้ง'); }
}
const num = v => Math.max(0, Math.floor(+v || 0));

/* ---------- แสดงผล ---------- */
const rows = new Map();
let game = null;

function makeRow(id) {
  const li = document.createElement('li');
  li.className = 'row';
  li.innerHTML = `<label class="use"><input type="checkbox" class="act" aria-label="ใส่ลงไปจับแล้ว"><span>ใส่แล้ว</span></label>
    <input class="name" aria-label="ชื่อของรางวัล" maxlength="60">
    <div class="stepper"><button type="button" data-d="-1" aria-label="ลด">−</button><input class="qty" type="number" min="0" aria-label="จำนวน"><button type="button" data-d="1" aria-label="เพิ่ม">+</button></div>
    <span class="pct"></span><button type="button" class="del">ลบ</button>
    <div class="rangebox"><label class="use"><input type="checkbox" class="numchk"><span>มีหมายเลข (สุ่มเลขให้ผู้โชคดี)</span></label>
      <span class="rng" hidden>เลข <input class="from" type="number" aria-label="เลขเริ่มต้น"> ถึง <input class="to" type="number" aria-label="เลขสุดท้าย">
      ยกเว้น <input class="exc" placeholder="เช่น 99,100" aria-label="เลขที่ยกเว้น"> <small class="navail"></small></span></div>`;
  const name = li.querySelector('.name'), qty = li.querySelector('.qty'), act = li.querySelector('.act');
  act.addEventListener('change', () => change(g => { if (g.prizes[id]) g.prizes[id].active = act.checked; },
    act.checked ? 'ใส่ลงไปจับแล้ว' : 'เอาออกจากการจับแล้ว'));
  name.addEventListener('change', () => change(g => { if (g.prizes[id]) g.prizes[id].name = name.value.trim() || 'ของรางวัล'; }));
  qty.addEventListener('change', () => change(g => { if (g.prizes[id]) g.prizes[id].qty = num(qty.value); }));
  li.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', () =>
    change(g => { if (g.prizes[id]) g.prizes[id].qty = Math.max(0, g.prizes[id].qty + +b.dataset.d); })));
  li.querySelector('.del').addEventListener('click', () => {
    const p = game.prizes[id];
    if (p && confirm(`ลบ "${p.name}" ?`)) change(g => { delete g.prizes[id]; }, 'ลบแล้ว');
  });
  const numchk = li.querySelector('.numchk'), from = li.querySelector('.from'), to = li.querySelector('.to'), exc = li.querySelector('.exc');
  numchk.addEventListener('change', () => change(g => {
    const p = g.prizes[id]; if (!p) return;
    if (numchk.checked) setRange(p, 1, Math.max(1, p.qty));
    else { p.range = null; delete p.nums; delete p.givenNums; }
  }, numchk.checked ? 'เปิดระบบหมายเลขแล้ว' : 'ปิดระบบหมายเลขแล้ว'));
  const applyRange = () => {
    const f = Math.floor(+from.value), t = Math.floor(+to.value);
    if (!from.value || !to.value || t < f || t - f > 999) { toast('ช่วงเลขไม่ถูกต้อง'); return; }
    const ex = exc.value.split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isInteger);
    change(g => { if (g.prizes[id]) setRange(g.prizes[id], f, t, ex); }, 'อัปเดตหมายเลขแล้ว');
  };
  [from, to, exc].forEach(i => i.addEventListener('change', applyRange));
  return { li, name, qty, act, numchk, from, to, exc, rng: li.querySelector('.rng'), navail: li.querySelector('.navail'), pct: li.querySelector('.pct') };
}

function setIfIdle(input, value) { if (document.activeElement !== input) input.value = value; }

function render(g) {
  const firstRender = !game;
  game = g;
  if (!firstRender) scheduleAuto();
  const total = remaining(g), div = total || 1;
  renderDash(g, total);
  $('#total').textContent = total;
  $('#open').checked = g.open;
  $('#openLabel').textContent = g.open ? 'เปิดให้เล่น' : 'ปิดอยู่ (ผู้เล่นตักไม่ได้)';

  const list = sortedPrizes(g), ids = new Set(list.map(p => p.id));
  for (const [id, r] of rows) if (!ids.has(id)) { r.li.remove(); rows.delete(id); }
  list.forEach((p, i) => {
    let r = rows.get(p.id);
    if (!r) { r = makeRow(p.id); rows.set(p.id, r); }
    const host = $('#rows');
    if (host.children[i] !== r.li) host.insertBefore(r.li, host.children[i] || null);
    setIfIdle(r.name, p.name); setIfIdle(r.qty, p.qty);
    r.act.checked = p.active;
    r.numchk.checked = !!p.range;
    r.rng.hidden = !p.range;
    r.qty.disabled = !!p.range;
    r.li.querySelectorAll('.stepper button').forEach(b => { b.disabled = !!p.range; });
    if (p.range) {
      setIfIdle(r.from, p.range.from); setIfIdle(r.to, p.range.to); setIfIdle(r.exc, p.range.exclude.join(','));
      const shown = p.nums.slice(0, 14).join(', ') + (p.nums.length > 14 ? ' …' : '');
      r.navail.textContent = p.nums.length ? `เหลือ ${p.nums.length} เลข: ${shown}` : 'เลขหมดแล้ว';
    }
    r.li.classList.toggle('off', !p.active);
    r.pct.textContent = p.active ? (p.qty / div * 100).toFixed(0) + '%' : 'ยังไม่ใส่';
  });

  setIfIdle($('#blankQty'), g.blank);
  $('#blankPct').textContent = (g.blank / div * 100).toFixed(0) + '%';
  setIfIdle($('#target'), g.target);

  $('#log').innerHTML = g.log.length
    ? g.log.map(l => `<li><span>${l.n ? esc(l.n) + (l.no != null ? ' หมายเลข ' + l.no : '') : '<span class="none">ไข่ว่าง</span>'}</span><span class="t">${new Date(l.t).toLocaleTimeString('th-TH')}</span></li>`).join('')
    : '<li><span class="none">ยังไม่มีคนตักไข่</span></li>';
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- เริ่มทำงาน ---------- */
let started = false;
function start() {
  if (started) return; started = true;

  const chip = $('#status');
  store.onStatus(ok => {
    chip.className = 'chip ' + (store.mode === 'demo' ? 'warn' : ok ? 'ok' : 'warn');
    chip.textContent = store.mode === 'demo' ? 'โหมดทดลอง (เฉพาะเบราว์เซอร์นี้)' : ok ? 'ออนไลน์ ซิงก์สด' : 'ออฟไลน์ กำลังเชื่อมต่อใหม่';
  });

  store.subscribe(render);

  $('#open').addEventListener('change', e => change(g => { g.open = e.target.checked; }, e.target.checked ? 'เปิดให้เล่นแล้ว' : 'ปิดการเล่นแล้ว'));

  const bq = $('#blankQty');
  bq.addEventListener('change', () => change(g => { g.blank = num(bq.value); }));
  document.querySelectorAll('.blankrow [data-d]').forEach(b => b.addEventListener('click', () =>
    change(g => { g.blank = Math.max(0, g.blank + +b.dataset.d); })));

  $('#fillBtn').addEventListener('click', () => {
    const t = Math.max(1, num($('#target').value) || 35);
    change(g => {
      g.target = t; g.blank = Math.max(0, t - activeQty(g));
    }, 'ปรับไข่ว่างแล้ว');
  });

  $('#addForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#addName').value.trim(), qty = num($('#addQty').value) || 1;
    if (!name) return;
    change(g => {
      const order = Math.max(-1, ...Object.values(g.prizes).map(p => p.order ?? 0)) + 1;
      g.prizes[uid()] = { name, qty, order, active: $('#addAct').checked, given: 0 };
    }, 'เพิ่มแล้ว');
    $('#addName').value = ''; $('#addQty').value = 1; $('#addAct').checked = false; $('#addName').focus();
  });

  $('#clearLog').addEventListener('click', () => change(g => { g.log = []; }, 'ล้างประวัติแล้ว'));
  $('#reset').addEventListener('click', () => {
    if (confirm('รีเซ็ตของรางวัล จำนวนไข่ และสถิติทั้งหมดเป็นค่าเริ่มต้น?')) change(g => {
      const d = defaultGame(); g.prizes = d.prizes; g.blank = d.blank; g.target = d.target; g.log = []; g.open = true; g.stats = d.stats;
    }, 'รีเซ็ตแล้ว');
  });
}


/* ---------- Dashboard ---------- */
function renderDash(g, total) {
  const wins = Object.values(g.prizes).reduce((a, p) => a + p.given, 0);
  const scoops = g.stats.scoops;
  $('#dScoops').textContent = scoops;
  $('#dWins').textContent = wins;
  $('#dBlank').textContent = g.stats.blanks;
  $('#dRate').textContent = scoops ? Math.round(wins / scoops * 100) + '%' : '0%';
  $('#dLeft').textContent = total;

  let given = 0, left = 0;
  const list = sortedPrizes(g);
  $('#dRows').innerHTML = list.length ? list.map(p => {
    given += p.given; left += p.qty;
    const all = p.given + p.qty, pct = all ? Math.round(p.given / all * 100) : 0;
    const tag = !p.active ? '<span class="tag off">ยังไม่ใส่</span>'
      : p.qty === 0 ? '<span class="tag out">หมดแล้ว</span>' : '<span class="tag">อยู่ในกอง</span>';
    const nums = p.givenNums && p.givenNums.length ? `<small class="nums">ออกแล้ว: ${p.givenNums.join(', ')}</small>` : '';
    return `<tr><td>${esc(p.name)}${nums}</td><td>${tag}</td><td class="n">${p.given}</td><td class="n">${p.qty}</td>
      <td class="barcol"><div class="bar2" title="${pct}%"><i style="width:${pct}%"></i></div></td></tr>`;
  }).join('') : '<tr><td colspan="5" class="none">ยังไม่มีของรางวัล</td></tr>';
  $('#dFoot').innerHTML = `<tr><td colspan="2">รวม</td><td class="n">${given}</td><td class="n">${left}</td><td></td></tr>`;

  const won = g.log.filter(l => l.n);
  $('#dLog').innerHTML = won.length
    ? won.slice(0, 20).map(l => `<li><span>${esc(l.n)}${l.no != null ? ' หมายเลข ' + l.no : ''}</span><span class="t">${new Date(l.t).toLocaleTimeString('th-TH')}</span></li>`).join('')
    : '<li><span class="none">ยังไม่มีของรางวัลออก</span></li>';
}

document.querySelectorAll('.tabs [data-tab]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs [data-tab]').forEach(x => x.classList.toggle('on', x === b));
  $('#tab-manage').hidden = b.dataset.tab !== 'manage';
  $('#tab-dash').hidden = b.dataset.tab !== 'dash';
}));


/* ---------- สำรองข้อมูล ---------- */
const bkStat = $('#bkStat'), autoBk = $('#autoBk');
let autoTimer = null;
function bk(msg, cls = '') { bkStat.textContent = msg; bkStat.className = 'bkstat ' + cls; }
const fmt = t => new Date(t).toLocaleString('th-TH');

if (!backupEnabled) {
  bk('ยังไม่ได้ตั้งค่า Google Apps Script (ดู README ข้อ 4) ใช้ปุ่มดาวน์โหลดไฟล์ JSON แทนได้', 'bad');
  ['#bkNow', '#bkRestore', '#autoBk'].forEach(s => { $(s).disabled = true; });
} else {
  autoBk.checked = localStorage.getItem('egg-autobk') !== '0';
  bk('พร้อมสำรองข้อมูล');
  checkRemote();
}
autoBk.addEventListener('change', () => localStorage.setItem('egg-autobk', autoBk.checked ? '1' : '0'));

async function checkRemote() {
  try {
    const r = await fetchLatest();
    if (r.ok) bk('สำรองล่าสุดบน Sheet: ' + fmt(r.savedAt), 'ok');
    else bk('เชื่อมต่อ Sheet แล้ว แต่ยังไม่มีข้อมูลสำรอง (' + (r.error || '') + ')');
  } catch { bk('เชื่อมต่อ Google Sheet ไม่ได้ ตรวจ URL และสิทธิ์ "Anyone" ของ Web app', 'bad'); }
}

async function backupNow(reason) {
  if (!backupEnabled || !game) return;
  bk('กำลังส่งข้อมูล…');
  await send({ type: 'snapshot', reason, t: Date.now(), game });
  setTimeout(checkRemote, 2500); // ยืนยันว่า Sheet รับแล้วจริง
}
function scheduleAuto() {
  if (!backupEnabled || !autoBk.checked) return;
  clearTimeout(autoTimer);
  autoTimer = setTimeout(() => backupNow('auto'), 6000);
}
$('#bkNow').addEventListener('click', async () => { await backupNow('manual'); toast('ส่งสำรองแล้ว'); });

function replaceGame(next) {
  return change(g => { Object.keys(g).forEach(k => delete g[k]); Object.assign(g, next); }, 'กู้คืนแล้ว');
}
$('#bkRestore').addEventListener('click', async () => {
  try {
    const r = await fetchLatest();
    if (!r.ok) return toast(r.error || 'ไม่พบข้อมูลสำรอง');
    if (confirm('กู้คืนข้อมูลที่สำรองไว้เมื่อ ' + fmt(r.savedAt) + ' ? ข้อมูลปัจจุบันจะถูกแทนที่')) await replaceGame(r.game);
  } catch { toast('เชื่อมต่อ Sheet ไม่ได้'); }
});

$('#bkDown').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(game, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'egg-scoop-backup-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('#bkFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data || typeof data !== 'object' || !('prizes' in data || 'blank' in data)) throw new Error('bad');
    if (confirm('นำเข้าข้อมูลจากไฟล์ "' + f.name + '" ? ข้อมูลปัจจุบันจะถูกแทนที่')) await replaceGame(data);
  } catch { toast('ไฟล์ไม่ถูกต้อง'); }
});
