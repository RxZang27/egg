import { FIREBASE_CONFIG, DB_PATH } from './config.js';

export const uid = () => Math.random().toString(36).slice(2, 8);

export function defaultGame() {
  const prizes = {};
  [['รางวัลที่ 1', 1], ['รางวัลที่ 2', 3], ['รางวัลที่ 3', 6], ['ของที่ระลึก', 10]]
    .forEach(([name, qty], order) => { prizes[uid()] = { name, qty, order, active: true, given: 0 }; });
  return { open: true, blank: 15, target: 35, prizes, log: [], stats: { scoops: 0, blanks: 0 } };
}

const arr = v => (Array.isArray(v) ? v : Object.values(v || {}));

// ตั้งช่วงหมายเลขของรางวัล เช่น ตะกร้า 95-102 (ตัดเลขที่ยกเว้นและเลขที่ออกไปแล้ว)
export function setRange(p, from, to, exclude = []) {
  const ex = new Set(exclude), used = new Set(p.givenNums || []), nums = [];
  for (let n = from; n <= to; n++) if (!ex.has(n) && !used.has(n)) nums.push(n);
  p.range = { from, to, exclude: [...ex] };
  p.nums = nums;
  p.givenNums = p.givenNums || [];
  p.qty = nums.length;
}

// ทำให้ข้อมูลจาก DB อยู่ในรูปแบบที่ใช้ได้เสมอ (Firebase ตัด array/object ว่างทิ้ง)
export function norm(g) {
  if (!g || typeof g !== 'object') g = defaultGame();
  g.prizes = g.prizes || {};
  g.log = Array.isArray(g.log) ? g.log : Object.values(g.log || {});
  g.blank = Math.max(0, Math.floor(+g.blank || 0));
  g.open = g.open !== false;
  g.target = Math.floor(+g.target || 35);
  for (const p of Object.values(g.prizes)) {
    p.qty = Math.max(0, Math.floor(+p.qty || 0));
    p.name = p.name || 'ของรางวัล';
    p.active = p.active !== false;            // ติ๊กแล้ว = ใส่ลงไปจับแล้ว
    p.given = Math.max(0, Math.floor(+p.given || 0)); // จำนวนที่ออกไปแล้ว
    if (p.range && typeof p.range === 'object') {      // ของรางวัลที่มีหมายเลข
      p.range.from = +p.range.from; p.range.to = +p.range.to;
      p.range.exclude = arr(p.range.exclude).map(Number);
      p.nums = arr(p.nums).map(Number);
      p.givenNums = arr(p.givenNums).map(Number);
      p.qty = p.nums.length;
    } else { p.range = null; delete p.nums; delete p.givenNums; }
  }
  g.stats = g.stats || {};
  g.stats.scoops = Math.max(0, Math.floor(+g.stats.scoops || 0));
  g.stats.blanks = Math.max(0, Math.floor(+g.stats.blanks || 0));
  return g;
}

// ไข่ในกอง = ไข่ว่าง + ของรางวัลที่ติ๊ก "ใส่ลงไปจับแล้ว" เท่านั้น
export const activeQty = g => Object.values(g.prizes).reduce((s, p) => s + (p.active ? p.qty : 0), 0);
export const remaining = g => g.blank + activeQty(g);
export const sortedPrizes = g =>
  Object.entries(g.prizes).sort((a, b) => (a[1].order ?? 0) - (b[1].order ?? 0)).map(([id, p]) => ({ id, ...p }));

// สุ่มไข่ 1 ใบจากกองที่เหลืออยู่ (ทุกใบมีโอกาสเท่ากัน) แล้วหักจำนวนทันที
function pick(g) {
  if (!g.open) return { status: 'closed' };
  const total = remaining(g);
  if (total <= 0) return { status: 'empty' };
  let r = Math.floor(Math.random() * total);
  for (const p of sortedPrizes(g).filter(x => x.active)) {
    if (r < p.qty) {
      const pz = g.prizes[p.id];
      let no = null;
      if (pz.range) {                                   // สุ่มหมายเลขจากเลขที่ยังเหลือ
        no = pz.nums.splice(Math.floor(Math.random() * pz.nums.length), 1)[0];
        pz.givenNums.push(no);
        pz.qty = pz.nums.length;
      } else pz.qty--;
      pz.given++;
      g.stats.scoops++;
      g.log.unshift(no === null ? { t: Date.now(), n: p.name } : { t: Date.now(), n: p.name, no });
      g.log = g.log.slice(0, 50);
      return { status: 'prize', name: p.name, no };
    }
    r -= p.qty;
  }
  g.blank--;
  g.stats.scoops++; g.stats.blanks++;
  g.log.unshift({ t: Date.now(), n: null });
  g.log = g.log.slice(0, 50);
  return { status: 'blank' };
}

async function createFirebase() {
  const V = '10.14.1';
  const [{ initializeApp }, db] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-database.js`),
  ]);
  const app = initializeApp(FIREBASE_CONFIG);
  const database = db.getDatabase(app);
  const gameRef = db.ref(database, DB_PATH);
  return {
    mode: 'firebase',
    subscribe(cb) {
      return db.onValue(gameRef, snap => {
        if (snap.val() === null) { this.update(g => g); } // ครั้งแรก: สร้างค่าเริ่มต้น
        cb(norm(snap.val()));
      });
    },
    async update(fn) {
      await db.runTransaction(gameRef, cur => fn(norm(cur)));
    },
    onStatus(cb) {
      return db.onValue(db.ref(database, '.info/connected'), s => cb(!!s.val()));
    },
  };
}

function createLocal() {
  const KEY = 'egg-scoop:' + DB_PATH;
  const subs = new Set();
  const read = () => { try { return norm(JSON.parse(localStorage.getItem(KEY))); } catch { return norm(null); } };
  const emit = () => { const g = read(); subs.forEach(cb => cb(g)); };
  window.addEventListener('storage', e => { if (e.key === KEY) emit(); });
  return {
    mode: 'demo',
    subscribe(cb) { subs.add(cb); cb(read()); return () => subs.delete(cb); },
    async update(fn) {
      const next = fn(read());
      localStorage.setItem(KEY, JSON.stringify(next));
      emit();
    },
    onStatus(cb) { cb(true); return () => {}; },
  };
}

async function create() {
  if (FIREBASE_CONFIG) {
    try { return await createFirebase(); }
    catch (err) { console.error('Firebase เชื่อมต่อไม่สำเร็จ ใช้โหมดทดลองแทน', err); }
  }
  return createLocal();
}

export const store = await create();

export async function draw() {
  let res = { status: 'error' };
  await store.update(g => { res = pick(g); return g; });
  return res;
}
