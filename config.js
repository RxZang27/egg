// ===== ตั้งค่าตรงนี้ (ดูขั้นตอนใน README.md) =====

// 1) วาง config จาก Firebase (Project settings > Your apps > Web app)
//    ถ้าเป็น null = โหมดทดลอง (ข้อมูลอยู่ในเบราว์เซอร์เครื่องเดียวกันเท่านั้น)
export const FIREBASE_CONFIG = null;
/* ตัวอย่าง:
export const FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "your-project.firebaseapp.com",
  databaseURL: "https://your-project-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "your-project",
  appId: "1:123:web:abc"
};
*/

// 2) ชื่อโหนดข้อมูลในฐานข้อมูล (เปลี่ยนได้ถ้าจะจัดหลายงาน)
export const DB_PATH = "egg-scoop-2570";

// 3) รหัสเข้าหน้าหลังบ้าน (admin.html) — ควรเปลี่ยน
export const ADMIN_PIN = "2570";

// 4) สำรองข้อมูลผ่าน Google Apps Script (ดูขั้นตอนใน README.md ข้อ 4)
//    วาง URL ของ Web app (ลงท้าย /exec) และรหัสลับให้ตรงกับ TOKEN ใน apps-script/Code.gs
//    ถ้าเว้นว่าง = ปิดระบบสำรอง
export const BACKUP_URL = "";
export const BACKUP_TOKEN = "เปลี่ยนเป็นรหัสลับของคุณ";
