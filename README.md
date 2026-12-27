# ผลไม้ By เจ๊เนาว์ - ระบบจัดการหน้าร้าน (POS)

เว็บแอปพลิเคชันระบบจัดการหน้าร้านสำหรับร้านผลไม้ **ผลไม้ By เจ๊เนาว์** (ตลาดเมืองใหม่ จ.เชียงใหม่) รองรับการทำงานทั้งแบบออนไลน์ผ่าน Google Apps Script และคิวออฟไลน์บนเครื่อง พร้อมฟังก์ชันพิมพ์ใบเสร็จความร้อน/A5 แชร์รูปใบเสร็จผ่าน LINE จัดการสต็อก รับชำระหนี้ และ Dashboard วิเคราะห์ธุรกิจ

## โครงสร้างโปรเจค

```text
jaenow-pos/
├── index.html        # หน้าเว็บหลักและโครงสร้าง Modal ทั้งหมด
├── css/
│   └── style.css     # สไตล์เพิ่มเติม, Layout ใบเสร็จ A5/Thermal และ Dashboard
├── js/
│   └── app.js        # Logic ทั้งหมดของระบบ (POS, คิวออฟไลน์, PromptPay QR, รายงาน, PWA)
├── icons/
│   ├── icon-192.png  # ไอคอนแอป PWA ขนาด 192x192 (PNG)
│   ├── icon-512.png  # ไอคอนแอป PWA ขนาด 512x512 (PNG)
│   └── icon.svg      # ไอคอนเวกเตอร์ต้นฉบับ
├── manifest.json     # ไฟล์ตั้งค่า PWA
├── sw.js             # Service Worker สำหรับแคชไฟล์หน้าแอปเมื่อรันผ่าน HTTP/HTTPS
└── README.md
```

## วิธีเปิดใช้งาน

1. **เปิดดูทันที**: ดับเบิลคลิกเปิดไฟล์ `index.html` บนเบราว์เซอร์ได้ทันที (ระบบมี fallback สำหรับ `file://` ในตัว)
2. **รันผ่าน Local Server (แนะนำสำหรับการทดสอบ PWA และ Service Worker)**:
   - ใช้ VS Code Live Server หรือ
   - ใช้ Python:
     ```bash
     python -m http.server 8080
     ```
     แล้วเปิด `http://localhost:8080`
   - หรือใช้ Node.js:
     ```bash
     npx serve .
     ```
3. **นำขึ้นใช้งานจริง (Production / HTTPS)**:
   อัปโหลดทั้งโฟลเดอร์ขึ้นบริการโฮสติ้งที่เป็น HTTPS เช่น GitHub Pages, Netlify, Vercel หรือ Firebase Hosting เพื่อให้เบราว์เซอร์แสดงปุ่มติดตั้งแอป (PWA) และทำงานร่วมกับ Service Worker ได้เต็มรูปแบบ

## การตั้งค่าที่อยู่ใน `js/app.js`

- `API_URL` — URL ของ Google Apps Script Web App สำหรับบันทึกข้อมูล/ดึงรายงาน/อัปโหลด PDF
- `MY_SECRET` — รหัสลับสำหรับส่งไปตรวจสอบกับ Backend
- `SHOP_PROMPTPAY_ID` — หมายเลขพร้อมเพย์หลักของร้าน (`0811147477`)

> **ข้อแนะนำด้านความปลอดภัย**: ค่า `MY_SECRET` และ `API_URL` ถูกเก็บไว้ฝั่ง client ตามโค้ดต้นฉบับ หากนำไปใช้งานจริงควรตรวจสอบสิทธิ์หรือจำกัดการเข้าถึงเพิ่มเติมที่ฝั่ง Google Apps Script
