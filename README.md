# Somsak Student PA Portal

Portal สำหรับ Back Office (พี่หวาน, พี่กาน, พี่ฝน) ดูและแก้ไขข้อมูลประกันอุบัติเหตุนักเรียน
หน้าเว็บอยู่บน GitHub Pages ส่วนข้อมูลอยู่ใน Google Sheets ผ่าน Google Apps Script

- **Phase Dev:** ใช้ Gmail ของพี่หวาน (เจ้าของโฟลเดอร์ Student PA)
- **Production:** ย้ายไปบัญชี Gmail ของธุรกิจ (ดูหัวข้อ "ย้ายไป Production")

## ตอนนี้ทำอะไรได้

| เมนู | สถานะ |
| --- | --- |
| Dashboard | ใช้ได้ ภาพรวมทุกบริษัทของปีที่เลือก |
| รายชื่อหลัก | ใช้ได้ ดู ค้นหา เพิ่ม แก้ไข มุมมองคอลัมน์ ประวัติการแก้ไข แท็บบริษัท |
| สลักหลัง | ใช้ได้ (ใช้หน้าจอเดียวกับรายชื่อหลัก) |
| นำส่งเบี้ย, Claim, เงินสำรองจ่าย | ยังไม่ได้ทำ |
| ผู้ใช้และสิทธิ์ | ใช้ได้ เห็นเฉพาะเจ้าของระบบ |

ถ้ายังไม่ได้ใส่ `API_URL` ใน `config.js` หน้าเว็บจะเปิดใน **โหมดตัวอย่าง** ใช้ข้อมูลตัวอย่าง 40 โรงเรียน แก้ไขได้แต่ไม่บันทึกจริง

## โครงไฟล์ใน Google Drive

```
📁 Student PA
 ├─ 📄 ระบบ Student PA     แท็บ ผู้ใช้ / อุปกรณ์ / ประวัติการแก้ไข / บริษัท
 ├─ 📄 แม่แบบหน้าหลัก       ระบบคัดลอกไปเป็นหน้าหลักของปีใหม่
 └─ 📁 2027
     ├─ 📄 หน้าหลัก         แท็บละบริษัท: "VIRIYAH", "VIRIYAH สลักหลัง", ...
     └─ 📁 VIRIYAH › 📁 ชื่อโรงเรียน   (ใช้ตอนทำเมนูเก็บเอกสาร)
```

- ขึ้นปีใหม่: สร้างโฟลเดอร์ชื่อปี เช่น `2028` ใน Student PA แค่นั้น ระบบสร้างไฟล์หน้าหลักให้เองตอนเปิดปีนั้นครั้งแรก
- หน้าหลักมีหัวตารางแถวเดียว ตัวอักษรคอลัมน์เหมือนไฟล์เดิม (A–BH) และมี 3 คอลัมน์ของระบบต่อท้าย (BI–BK) ห้ามลบหรือย้าย
- ช่องสูตร (พื้นสีฟ้า) เป็นสูตรในชีต ระบบเขียนสูตรให้ทุกครั้งที่บันทึก
- หน้าหลักปี 2027 ตอนนี้มี **ข้อมูลทดสอบ** ที่นำเข้าจากไฟล์ Mockup Data (133 โรงเรียน + สลักหลัง 162 แถว) ลบได้เมื่อเริ่มใช้งานจริง

## ติดตั้งครั้งแรก (ทำครั้งเดียว ~20 นาที)

### 1. สร้าง OAuth Client ID (สำหรับปุ่ม Sign in with Google)
1. เปิด https://console.cloud.google.com ด้วย Gmail ของพี่หวาน แล้วสร้างโปรเจกต์ใหม่ ชื่อ `Student PA Portal`
2. เมนู **APIs & Services › OAuth consent screen**: เลือก External, ใส่ชื่อแอปและอีเมล, เพิ่ม Test users เป็น Gmail ของทุกคนที่จะใช้ Portal
3. เมนู **Credentials › Create credentials › OAuth client ID**: Application type = **Web application**
4. **Authorized JavaScript origins** ใส่ `https://zumozumo007-dev.github.io` (และ `http://localhost:8765` ถ้าจะทดสอบในเครื่อง)
5. คัดลอก **Client ID** (ลงท้ายด้วย `.apps.googleusercontent.com`)

### 2. ติดตั้ง Apps Script
1. เปิด https://script.google.com › New project ตั้งชื่อ `Student PA API`
2. Project Settings (รูปเฟือง) › ติ๊ก **Show "appsscript.json"** แล้ววางเนื้อหาจาก `apps-script/appsscript.json`
3. วางโค้ด `apps-script/Code.gs` ลงใน `Code.gs` และสร้างไฟล์ใหม่ชื่อ `Schema` วางโค้ดจาก `apps-script/Schema.gs`
4. ใน `Code.gs` ใส่ Client ID ที่ `CONFIG.GOOGLE_CLIENT_ID` (ID ของโฟลเดอร์และไฟล์ใส่ไว้ให้แล้ว)
5. เลือกฟังก์ชัน `checkSetup` แล้วกด **Run** อนุญาตสิทธิ์ ดูผลใน Execution log ว่าเจอปี 2027 และบริษัท VIRIYAH
6. **Deploy › New deployment › Web app**: Execute as = **Me**, Who has access = **Anyone** แล้วกด Deploy
7. คัดลอก **Web app URL** (ลงท้ายด้วย `/exec`)

> ตั้ง "Anyone" เพราะหน้าเว็บอยู่คนละโดเมนกับ Google แต่ทุกคำขอต้องแนบ Google ID token และระบบตรวจว่าอีเมลอยู่ในแท็บ "ผู้ใช้" ก่อนทุกครั้ง คนนอกรายชื่อจะเปิดข้อมูลไม่ได้

### 3. ตั้งค่าหน้าเว็บ
แก้ `config.js` ใส่ `API_URL` (Web app URL) และ `GOOGLE_CLIENT_ID` แล้ว commit ขึ้น GitHub

### 4. เพิ่มทีมงาน
เข้า Portal ด้วย Gmail ของพี่หวาน › เมนู **ผู้ใช้และสิทธิ์** › เพิ่ม Gmail ของพี่กานและพี่ฝน
(อย่าลืมเพิ่มอีเมลเดียวกันเป็น Test user ในข้อ 1.2 ด้วย จนกว่าจะกด Publish แอปใน OAuth consent screen)

### แก้โค้ด Apps Script ภายหลัง
แก้แล้วต้อง **Deploy › Manage deployments › แก้ไข (ดินสอ) › Version: New version › Deploy** ลิงก์ `/exec` เดิมจะใช้ต่อได้

## ไฟล์ในโปรเจกต์

| ไฟล์ | หน้าที่ |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | หน้าเว็บ Portal |
| `config.js` | ลิงก์ Apps Script และ Client ID (ค่าที่ผูกกับบัญชีอยู่ที่นี่ที่เดียวฝั่งเว็บ) |
| `schema.js` | รายชื่อคอลัมน์ สูตร และมุมมอง ใช้ร่วมกันทั้งเว็บและ Apps Script |
| `apps-script/Code.gs` | Backend: อ่าน/เขียน Sheets, ตรวจสิทธิ์, บันทึกประวัติ (ค่าที่ผูกกับบัญชีอยู่ใน `CONFIG`) |
| `apps-script/Schema.gs` | สำเนาของ `schema.js` (รัน `tools/sync_schema.sh` หลังแก้ schema.js) |
| `demo-data.js` | ข้อมูลตัวอย่างสำหรับโหมดตัวอย่าง |
| `manifest.webmanifest`, `sw.js`, `icons/` | ให้ติดตั้งเป็นแอป (PWA) ได้ |
| `tools/` | สคริปต์สร้างไฟล์ Sheets เริ่มต้นและข้อมูลตัวอย่าง |

## ย้ายไป Production
1. ย้ายหรือคัดลอกโฟลเดอร์ Student PA ไปไว้ในบัญชีใหม่ แล้วเอา ID โฟลเดอร์/ไฟล์ใหม่มาใส่ `CONFIG` ใน Code.gs
2. ติดตั้ง Apps Script ใหม่ด้วยบัญชีใหม่ (หัวข้อ 2) และสร้าง OAuth Client ID ในบัญชีใหม่ (หัวข้อ 1)
3. แก้ `config.js` ให้ชี้ลิงก์ใหม่
4. เพิ่มรายชื่อผู้ใช้ในไฟล์ระบบของบัญชีใหม่ (เจ้าของบัญชีใหม่จะเป็นคนเดียวที่เพิ่มหรือลบผู้ใช้ได้)
5. ให้ทุกคนลงชื่อเข้าใช้ใหม่
