import { BACKUP_URL, BACKUP_TOKEN } from './config.js';

export const backupEnabled = !!BACKUP_URL;

// ส่งข้อมูลไป Google Apps Script (no-cors: ส่งได้แต่อ่านผลตอบกลับไม่ได้)
export function send(payload) {
  if (!BACKUP_URL) return Promise.resolve(false);
  return fetch(BACKUP_URL, {
    method: 'POST', mode: 'no-cors', keepalive: true,
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token: BACKUP_TOKEN, ...payload }),
  }).then(() => true).catch(() => false);
}

// อ่านสำเนาล่าสุดจาก Sheet (GET อ่านผลได้)
export async function fetchLatest() {
  const r = await fetch(`${BACKUP_URL}?action=restore&token=${encodeURIComponent(BACKUP_TOKEN)}`);
  return r.json();
}
