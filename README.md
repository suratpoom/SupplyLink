# 📦 GR Management System

ระบบจัดการรับสินค้า สำหรับบริษัทกระจายสินค้า FMCG  
**Backend:** Google Sheets · **Frontend:** Google Apps Script Web App

---

## 🗂️ โครงสร้างไฟล์

```
gr-management/
├── src/
│   ├── Code.gs          ← backend ทั้งหมด (Auth, PO, Appointment, GR)
│   └── Index.html       ← UI (Login, Supplier, GR Team, Admin)
├── appsscript.json      ← Apps Script config
├── .clasp.json          ← clasp config (ใส่ Script ID ของคุณ)
├── package.json         ← npm scripts
└── README.md
```

---

## 👥 Roles & ความสามารถ

| Role | หน้าที่ |
|------|---------|
| **Admin** | สร้าง PO · จัดการ Supplier · จัดการ User · ตั้งค่าระบบ |
| **GR Team** | ปฏิทินนัดหมาย · บันทึก GR (คนขับ, พาเลท, ค่าใช้จ่าย) |
| **Supplier** | ดู PO (หลัง 17:00) · จองเวลาส่งสินค้า · ดูประวัตินัดหมาย |

---

## 🚀 วิธีติดตั้ง (ทำครั้งเดียว)

### วิธีที่ 1 — Copy-Paste (ไม่ต้องติดตั้งอะไร) ✅ แนะนำสำหรับมือใหม่

1. สร้าง Google Sheet ใหม่ที่ [sheets.google.com](https://sheets.google.com)
2. เมนู **Extensions → Apps Script**
3. ลบโค้ดเดิมใน `Code.gs` แล้ว **copy ทั้งหมดจาก `src/Code.gs`** วางลงไป
4. กด **"+"** เพิ่มไฟล์ใหม่ → เลือก HTML → ตั้งชื่อ `Index`
5. **Copy ทั้งหมดจาก `src/Index.html`** วางลงไป
6. บันทึก (Ctrl+S)
7. เลือก function **`setupSheets`** → กด **▶ Run** → อนุญาต Permission
8. **Deploy → New deployment → Web app**
   - Execute as: `Me`
   - Who has access: `Anyone`
9. Copy **Web App URL** → เปิดใช้งานได้เลย!

---

### วิธีที่ 2 — clasp (push จาก GitHub อัตโนมัติ) ✅ แนะนำสำหรับนักพัฒนา

**ต้องมี:** Node.js ([nodejs.org](https://nodejs.org)) · Git

```bash
# 1. Clone repo นี้
git clone https://github.com/YOUR_USERNAME/gr-management.git
cd gr-management

# 2. ติดตั้ง clasp
npm install

# 3. Login Google Account
npx clasp login

# 4. หา Script ID จาก Apps Script Editor
#    (URL ของ Apps Script: .../projects/SCRIPT_ID/edit)
#    แล้วแก้ .clasp.json ใส่ Script ID

# 5. Push โค้ดขึ้น Apps Script
npm run push

# 6. เปิด Apps Script Editor เพื่อ Deploy
npm run open
```

**ทุกครั้งที่แก้โค้ด:**
```bash
git add .
git commit -m "แก้ไข ..."
git push
npm run push   ← push ขึ้น Apps Script ด้วย
```

---

## 🔑 Default Login

| Role | Username | Password |
|------|----------|----------|
| Admin | `admin` | `admin1234` |
| GR Team | `gr01` | `gr1234` |

> ⚠️ เปลี่ยน password ทันทีหลัง deploy — แก้ได้ที่ Google Sheet แผ่น **Users**

---

## 📊 Google Sheet Structure

ระบบ setup Sheet อัตโนมัติเมื่อรัน `setupSheets()` ครั้งแรก:

| Sheet | ข้อมูล |
|-------|--------|
| `PO` | ใบสั่งซื้อ |
| `Suppliers` | ข้อมูล Supplier + รหัสผ่าน |
| `Appointments` | การนัดหมาย (date + warehouse + timeslot) |
| `GR_Records` | บันทึกการรับสินค้า |
| `Holidays` | วันหยุด |
| `PalettePrice` | ราคาพาเลท |
| `CustomColumns` | คอลัมน์เพิ่มเติมใน GR Form |
| `Users` | Admin / GR Team accounts |
| `Sessions` | Login sessions |

---

## 🏭 Warehouses

| Code | จังหวัด |
|------|---------|
| W1 | สมุทรสงคราม |
| W2 | สุพรรณบุรี |
| W3 | ราชบุรี |
| W4 | นครปฐม |

**Slot logic:** แต่ละ Warehouse มี slot อิสระ — W1 และ W2 สามารถจอง 09:00 พร้อมกันได้

---

## ⚙️ Business Rules

- PO จะแสดงให้ Supplier เห็นหลัง **17:00 น.** ของวันที่สร้าง
- นัดหมายต้องล่วงหน้าอย่างน้อย **1 วัน**
- ไม่รับสินค้า **วันอาทิตย์** และ **วันหยุดนักขัตฤกษ์**
- Time slots: **08:30 – 15:00 น.** ทุก 15 นาที (27 slots ต่อ warehouse ต่อวัน)

---

## 🔄 วิธีอัปเดตโค้ด

**วิธี Copy-Paste:**
1. แก้ไขไฟล์ใน `src/`
2. Copy วางใน Apps Script Editor
3. Deploy → Manage deployments → New version

**วิธี clasp:**
```bash
# แก้ไขโค้ดแล้ว
npm run push
# Deploy เวอร์ชันใหม่ผ่าน Apps Script Editor
```

---

## 📝 License

Internal use only — บริษัทกระจายสินค้า FMCG
