/**
 * สำรองข้อมูล "ตักไข่ลุ้นโชค" ลง Google Sheet
 * วิธีใช้: ดู README.md ข้อ 4
 */
const TOKEN = 'เปลี่ยนเป็นรหัสลับของคุณ'; // ต้องตรงกับ BACKUP_TOKEN ใน js/config.js
const MAX_BACKUPS = 200;                   // เก็บประวัติสำเนาย้อนหลังกี่ครั้ง

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_(name, header) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(name);
  if (!s) {
    s = ss.insertSheet(name);
    if (header) {
      s.appendRow(header);
      s.setFrozenRows(1);
      s.getRange(1, 1, 1, header.length).setFontWeight('bold');
    }
  }
  return s;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.token !== TOKEN) return out_({ ok: false, error: 'bad token' });

    if (d.type === 'draw') {            // บันทึกทุกครั้งที่มีคนตักไข่
      sheet_('Draws', ['เวลา', 'ผลลัพธ์', 'ของรางวัล', 'หมายเลข'])
        .appendRow([new Date(d.t), d.result === 'prize' ? 'ได้รางวัล' : 'ไข่ว่าง', d.name || '', d.no === undefined ? '' : d.no]);
      return out_({ ok: true });
    }
    if (d.type === 'snapshot') {        // สำเนาสถานะทั้งหมดจากหน้าหลังบ้าน
      saveSnapshot_(d);
      return out_({ ok: true });
    }
    return out_({ ok: false, error: 'unknown type' });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function saveSnapshot_(d) {
  const now = new Date();
  const json = JSON.stringify(d.game);

  const s = sheet_('Snapshot');
  s.getRange('A1:B2').setValues([['สำรองล่าสุด', now], ['JSON (ห้ามแก้)', json]]);
  const list = v => Array.isArray(v) ? v.join(', ') : Object.values(v || {}).join(', ');
  const rows = [['ของรางวัล', 'สถานะ', 'คงเหลือ', 'ออกไปแล้ว', 'ช่วงหมายเลข', 'หมายเลขที่เหลือ', 'หมายเลขที่ออกแล้ว']];
  Object.values(d.game.prizes || {}).forEach(p =>
    rows.push([p.name, p.active === false ? 'ยังไม่ใส่' : 'ใส่แล้ว', p.qty, p.given || 0,
      p.range ? p.range.from + '-' + p.range.to : '', list(p.nums), list(p.givenNums)]));
  rows.push(['ไข่ว่าง', '', d.game.blank, d.game.stats ? d.game.stats.blanks : '', '', '', '']);
  s.getRange('A4:G300').clearContent();
  s.getRange(4, 1, rows.length, 7).setValues(rows);

  const h = sheet_('Backups', ['เวลา', 'เหตุผล', 'JSON']);
  h.appendRow([now, d.reason || '', json]);
  const extra = h.getLastRow() - 1 - MAX_BACKUPS;
  if (extra > 0) h.deleteRows(2, extra);
}

function doGet(e) {
  const p = e.parameter || {};
  if (p.token !== TOKEN) return out_({ ok: false, error: 'bad token' });
  if (p.action === 'restore') {
    const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Snapshot');
    if (!s) return out_({ ok: false, error: 'ยังไม่มีข้อมูลสำรอง' });
    return out_({ ok: true, savedAt: s.getRange('B1').getValue(), game: JSON.parse(s.getRange('B2').getValue()) });
  }
  return out_({ ok: true, pong: true });
}
