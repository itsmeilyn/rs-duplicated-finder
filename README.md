# Duplicated Finder (`rs-duplicated-finder`)

แอปพลิเคชันเดสก์ท็อปสำหรับค้นหาและจัดการไฟล์ซ้ำบน Windows ที่รวดเร็ว แม่นยำ และปลอดภัย พัฒนาด้วย **Tauri v2**, **Rust** และ **React + TypeScript**

## ความสามารถหลัก

- **ค้นหาไฟล์ซ้ำอย่างรวดเร็วและแม่นยำ**: จัดกลุ่มตามขนาดไฟล์, ตรวจสอบลายนิ้วมือเบื้องต้น (partial fingerprinting) และยืนยันด้วย Cryptographic Hash แบบเต็มไฟล์ รองรับอัลกอริทึม **BLAKE3**, **SHA-256** และ **MD5**
- **กำหนดขอบเขตการสแกนได้ยืดหยุ่น**: เลือกสแกนจากไดรฟ์ในเครื่อง, โฟลเดอร์หลักของระบบ (Libraries & Known Folders) หรือเลือกโฟลเดอร์เองได้หลายรายการ พร้อมตัวกรองประเภทไฟล์ (รูปภาพ, วิดีโอ, เอกสาร, ไฟล์เสียง) และขนาดไฟล์ขั้นต่ำ
- **ป้องกันโฟลเดอร์ระบบอัตโนมัติ**: ข้ามโฟลเดอร์สำคัญของ Windows โดยอัตโนมัติเพื่อความปลอดภัย และสามารถเพิ่มโฟลเดอร์ยกเว้นเพิ่มเติมได้เอง
- **จัดการและเลือกไฟล์ได้สะดวก**:
  - เลือกอัตโนมัติใน 1 คลิก (เก็บไฟล์เก่าสุด, ใหม่สุด หรือ path สั้นสุด)
  - แสดงภาพตัวอย่าง (Preview / Thumbnail), รายละเอียด Hash และเปิดดูตำแหน่งไฟล์ใน Windows Explorer
- **ลบไฟล์อย่างปลอดภัย**: ค่าเริ่มต้นจะย้ายไฟล์ไปที่ **Windows Recycle Bin** (สามารถกู้คืนได้) หรือเลือกแบบลบถาวรได้ พร้อมระบบแจ้งเตือนหากเลือกไฟล์ซ้ำครบทุกไฟล์ในกลุ่ม
- **รองรับ 2 ภาษา**: ภาษาไทย และ ภาษาอังกฤษ

## เทคโนโลยีที่ใช้

- **Backend**: Rust, Tauri v2, Tokio, Rayon, `blake3`, `sha2`, `md-5`, `trash`
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React

## โครงสร้างโปรเจกต์

- `src/` — ส่วนติดต่อผู้ใช้ (React + TypeScript + Tailwind CSS)
- `src-tauri/` — ส่วนประมวลผลหลักฝั่ง Rust (การสแกนไฟล์, คำนวณ Hash, สร้าง Thumbnail, ระบบยกเว้นโฟลเดอร์ และการลบไฟล์)

## การดาวน์โหลดและติดตั้ง (Download)

สามารถดาวน์โหลดตัวติดตั้งสำหรับ Windows (`.exe` หรือ `.msi`) ได้จากหน้า [GitHub Releases](https://github.com/itsmeilyn/rs-duplicated-finder/releases)

> **หมายเหตุ**: หาก Windows SmartScreen แจ้งเตือนในการติดตั้งครั้งแรก ให้กด **More info** > **Run anyway**

## การติดตั้งและใช้งาน (Development)

### ความต้องการเบื้องต้น
- [Node.js](https://nodejs.org/)
- [Rust](https://www.rust-lang.org/) และเครื่องมือสำหรับสร้างแอป Tauri บน Windows (เช่น Visual Studio C++ Build Tools และ WebView2)

### คำสั่งพื้นฐาน

```bash
# 1. ติดตั้ง dependencies
npm install

# 2. รันแอปในโหมดพัฒนา (Development)
npm run tauri dev

# 3. สร้างไฟล์ Build สำหรับใช้งานจริง (Production)
npm run tauri build
```
