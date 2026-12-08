# ระบบจัดการคลังข้อสอบและทดสอบออนไลน์กลางของคณะ (Exam System)

ระบบเว็บแอปพลิเคชันและ RESTful/Hybrid JSON API สำหรับจัดการหลักสูตร คลังข้อสอบ การจัดสอบออนไลน์ การยืนยันพิกัด (FR-04) การตรวจข้อสอบ และการออกรายงานสถิติ พัฒนาด้วย **PHP 8.x (Custom MVC Pattern)** และ **MySQL / MariaDB (Schema v3)** บนสภาพแวดล้อมพัฒนา **XAMPP (Apache + MySQL)**

---

## สภาพแวดล้อมและเทคโนโลยีที่ใช้ (Tech Stack)
- **Backend:** PHP 8.x (Custom MVC, PDO Prepared Statements, Hybrid HTML View & JSON API)
- **Database:** MySQL / MariaDB (XAMPP) ชื่อฐานข้อมูล `exam_system` (Schema v3)
- **Web Server:** Apache (XAMPP) พร้อมเปิดใช้งาน `mod_rewrite` ผ่าน `.htaccess`
- **Frontend:** PHP Views (HTML/CSS/JS) + Flatpickr (รูปแบบเวลา 24 ชั่วโมง)
- **Testing:** Postman Integration Test Suites (21 Collections ครอบคลุมทุกโมดูล)
- **Timezone:** `Asia/Bangkok` (+07:00)

---

## โครงสร้างโปรเจกต์และหน้าที่ของไฟล์

```text
code-exam-system/
├── app/
│   ├── Controllers/          # รับ Request ตรวจสอบสิทธิ์/ข้อมูล และประสาน Model กับ View/JSON
│   │   ├── AuthController.php             # Login, Logout, Session และ Rate Limit (5 นาที)
│   │   ├── PasswordResetController.php    # รีเซ็ตรหัสผ่าน
│   │   ├── ProgramController.php          # จัดการหลักสูตรและรุ่นหลักสูตร
│   │   ├── CourseController.php           # จัดการกลุ่มวิชาและรายวิชา
│   │   ├── CourseOfferingController.php   # การเปิดสอนรายวิชาและกลุ่มเรียน (Sections)
│   │   ├── SectionMemberController.php    # สมาชิกนิสิตและอาจารย์ประจำกลุ่มเรียน
│   │   ├── ChapterController.php          # บทเรียน
│   │   ├── ConceptController.php          # แนวคิดหลัก/ย่อย (Main & Sub Concepts)
│   │   ├── LearningContentController.php  # เนื้อหาการเรียน
│   │   ├── LearningOutcomeController.php  # ผลการเรียนรู้ (Learning Outcomes)
│   │   ├── QuestionController.php         # คลังข้อสอบและระบบเวอร์ชันข้อสอบ
│   │   ├── QuestionScenarioController.php # สถานการณ์ข้อสอบและการผูกแนวคิด
│   │   ├── ExamController.php             # จัดการชุดข้อสอบ ผูกกลุ่มเรียน และผูกคำถาม
│   │   ├── ExamBlueprintController.php    # Blueprint และการสุ่มข้อสอบตาม Bloom Levels
│   │   ├── ExamVersionReleaseController.php # เปลี่ยนเวอร์ชันข้อสอบระหว่างสอบ
│   │   ├── ExamScheduleController.php     # กำหนดเวลา Checklist และเผยแพร่/ปิดชุดสอบ
│   │   ├── ExamEligibilityController.php  # สิทธิ์ผู้เข้าสอบและโควตา Grant
│   │   ├── ExamAccessCodeController.php   # รหัสเข้าสอบ 5 หลัก
│   │   ├── ExamControlEventController.php # ควบคุมห้องสอบระหว่างดำเนินการ (FR-14)
│   │   ├── LocationConsentController.php  # ความยินยอมและบันทึกพิกัด GPS (FR-04)
│   │   ├── AttemptController.php          # เริ่มสอบ บันทึกคำตอบอัตโนมัติ กู้คืน และส่งข้อสอบ
│   │   ├── GradingController.php          # ตรวจปรนัย มอบหมายงาน และให้คะแนน Rubric
│   │   ├── MakeUpRequestController.php    # คำร้องขอสอบซ่อม
│   │   ├── ReportStatisticsController.php # รายงานคะแนน สถิติข้อสอบ Export (CSV/Excel/Word) และ Audit Logs
│   │   ├── MeController.php               # Student Self-Service API (/me/*)
│   │   ├── Admin*Controller.php           # จัดการผู้ใช้ บทบาท สิทธิ์ นิสิต ประกาศ และ Login Logs
│   │   ├── ImportController.php           # นำเข้ารายวิชาและนิสิตจาก CSV/Excel
│   │   └── HomeController.php / PageController.php # หน้าแดชบอร์ดและหน้าเว็บหลัก
│   ├── Models/               # ติดต่อฐานข้อมูลด้วย PDO (Prepared Statements & Transactions)
│   └── Views/                # หน้าจอแสดงผล (HTML + PHP) แยกตามโมดูล
├── config/                   # ไฟล์ตั้งค่าระบบและฐานข้อมูล (app.php, database.php, env.php)
├── core/                     # คลาสแกนกลาง (App, Controller, Database, Logger, Router, Security)
├── database/                 # สคริปต์ฐานข้อมูลและข้อมูลตั้งต้น
│   ├── exam_system_db2-v3.sql # โครงสร้างฐานข้อมูล v3 (Foreign Keys, Checks, Triggers)
│   └── seed_test_data.php    # สคริปต์สร้างข้อมูลจำลองครบทุกโมดูล (รันซ้ำได้ปลอดภัย)
├── logs/                     # ไฟล์ Log การทำงานและ Error (ไม่ commit ขึ้น Git)
├── public/                   # Document Root (index.php, .htaccess, assets/)
├── routes/
│   └── web.php               # กำหนดเส้นทาง URL (GET / POST) ทั้งหมดของระบบ
├── scripts/                  # สคริปต์งานเบื้องหลัง / CLI (เช่น ล้างข้อมูลตามนโยบาย PDPA)
│   └── cleanup_location_logs.php # ลบพิกัด GPS ใน exam_location_logs ที่ปิดสอบครบ 90 วัน
├── storage/                  # พื้นที่เก็บไฟล์ภายในระบบนอก Document Root
│   └── uploads/learning-contents/ # ไฟล์สื่อการสอนที่จ่ายผ่าน Controller หลังตรวจสิทธิ์
├── .env                      # ค่าตั้งค่าลับเฉพาะเครื่อง (ห้าม commit ขึ้น Git)
├── .gitignore                # รายชื่อไฟล์/โฟลเดอร์ที่ยกเว้นไม่ส่งขึ้น Git
└── README.md                 # เอกสารคู่มือโปรเจกต์
```

---

## การตั้งค่าเซิร์ฟเวอร์และแอปพลิเคชัน (Server & App Setup)

### 1. ตั้งค่า XAMPP (Apache & MySQL)
1. วางโฟลเดอร์โปรเจกต์ไว้ใน `htdocs` ของ XAMPP (เช่น `D:\XAMPP\htdocs\code-exam-system-starter\code-exam-system`)
2. เปิด **XAMPP Control Panel** แล้วกด **Start** ทั้ง **Apache** และ **MySQL**
3. ตรวจสอบพอร์ต MySQL ที่ใช้งาน (ในทีมใช้พอร์ต **`3307`** หรือค่าเริ่มต้น `3306` — ตั้งให้ตรงกับไฟล์ `.env`)
4. ตรวจสอบว่า Apache เปิดใช้งาน `mod_rewrite` และ `public/.htaccess` ทำงานปกติ

### 2. ตั้งค่าไฟล์ `.env`
สร้างไฟล์ `.env` ไว้ที่โฟลเดอร์ `code-exam-system/` และปรับค่าให้ตรงกับเครื่องหรือเซิร์ฟเวอร์ของตนเอง (ครอบคลุมการเชื่อมต่อฐานข้อมูลและการส่งอีเมลรีเซ็ตรหัสผ่าน):

```env
APP_NAME="ระบบสอบกลางคณะ"
APP_ENV=development
APP_DEBUG=true
APP_URL=http://localhost/code-exam-system-starter/code-exam-system/public
APP_TIMEZONE=Asia/Bangkok

DB_HOST=127.0.0.1
DB_PORT=3307
DB_NAME=exam_system
DB_USER=root
DB_PASS=

MAIL_HOST=sandbox.smtp.mailtrap.io
MAIL_PORT=2525
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS=no-reply@example.com
MAIL_FROM_NAME="ระบบสอบกลางคณะ"
```
> **ข้อควรระวัง:** ห้าม commit ไฟล์ `.env`, รหัสผ่านจริง, ข้อมูล SMTP จริง หรือข้อมูลผู้ใช้จริงขึ้น Git โดยเด็ดขาด และตรวจสอบว่า PHP CLI เปิดใช้งาน `pdo_mysql` ตรงกับชุด PHP ของเซิร์ฟเวอร์

### 3. ติดตั้งฐานข้อมูล (`exam_system` v3) และข้อมูลจำลอง (Seed)
1. นำเข้า (Import) ไฟล์โครงสร้างฐานข้อมูล `database/exam_system_db2-v3.sql` ลงในฐานข้อมูล `exam_system`
2. รันสคริปต์สร้างข้อมูลจำลองผ่าน Terminal (สคริปต์รองรับการรันซ้ำโดยไม่สร้างข้อมูลซ้ำ):
   ```bash
   php database/seed_test_data.php
   ```
3. **ข้อกำหนดสำคัญของ Schema v3:**
   - รหัสระดับพุทธิพิสัย (`bloom_levels.code`) ใช้รหัส 3 ตัวอักษรเท่านั้น ได้แก่ `REM`, `UND`, `APP`, `ANA`, `EVA`, `CRE`
   - คอลัมน์ `ttl_minutes` ใน `exam_access_codes` เป็น `GENERATED ALWAYS AS STORED`

### 4. บัญชีทดสอบเริ่มต้น (จาก `seed_test_data.php`)
รหัสผ่านของทุกบัญชีทดสอบคือ **`123456`**

| บทบาท (Role) | อีเมล (Email) | รหัสนิสิต |
| :--- | :--- | :--- |
| `admin` | `admin@buu.ac.th` | - |
| `teacher` | `prof.test@buu.ac.th` | - |
| `student` | `student02@buu.ac.th` | `66160002` |
| `student` | `stu.test@buu.ac.th` | `66169999` |

---

## นโยบายการเก็บรักษาข้อมูล PDPA และการนำไปรันบนเซิร์ฟเวอร์จริง

### การคำนวณวันตัดรอบย้อนหลัง 90 วัน (`exam_location_logs`)
- สคริปต์คำนวณวันตัดรอบย้อนหลัง **90 วัน** จากเวลาปัจจุบัน (`now` -> `-90 days` ในรูปแบบ `Y-m-d H:i:s`) เพื่อคัดกรองข้อมูลพิกัด GPS ในตาราง `exam_location_logs` เฉพาะของชุดข้อสอบที่ปิด/เก็บถาวรแล้ว (`exams.status IN ('closed', 'archived')`) และมีวันปิดสอบ (`exams.close_at`) น้อยกว่าหรือเท่ากับวันตัดรอบที่คำนวณได้ ตามหลักการจำกัดระยะเวลาเก็บรักษาข้อมูลตาม PDPA

### โน้ตสำหรับตอนนำระบบไปรันบนเซิร์ฟเวอร์จริง
- **สคริปต์และคำสั่งรัน:** ไฟล์ `scripts/cleanup_location_logs.php` รองรับทั้งโหมด `--dry-run` (เช็กจำนวนแถวที่จะลบโดยไม่ลบจริง) และโหมดรันจริง พร้อมบันทึกลงไฟล์ log
  ```bash
  # ทดสอบนับจำนวนแถวโดยไม่ลบจริง
  php scripts/cleanup_location_logs.php --dry-run

  # รันลบข้อมูลจริงตามรอบ 90 วัน
  php scripts/cleanup_location_logs.php
  ```
- **รอบเวลาและสิทธิ์:** ตั้งให้รันวันละ 1 ครั้ง (เช่น ช่วงเช้ามืด) โดยใช้ผู้ใช้/สิทธิ์ที่เข้าถึงโฟลเดอร์โปรเจกต์และฐานข้อมูลได้ และตรวจให้แน่ใจว่าฐานข้อมูลเปิดใช้งานอยู่ตอนถึงเวลารัน
- **การตรวจสอบหลังตั้งค่า:** ทดสอบรันคำสั่ง 1 ครั้งหลังตั้งเวลา และเปิดดูไฟล์ log ว่ามีบรรทัดสรุปผลการทำงานขึ้นตามรอบเวลาจริง

---

## ระบบความปลอดภัยและสิทธิ์การเข้าถึง (Auth, Security & RBAC)
- **การเข้าสู่ระบบ:** รองรับทั้ง `email` หรือ `student_code` คู่กับรหัสผ่าน (อนุญาตเฉพาะบัญชีที่ `active = 1` และ `deleted_at IS NULL`)
- **Login Rate Limiting:** ป้องกันการเดารหัสผ่าน หากเข้าสู่ระบบผิดเกิน **5 ครั้ง ภายใน 5 นาที** ระบบจะคืนสถานะ `429 Too Many Requests` (`TOO_MANY_ATTEMPTS`) และบันทึกประวัติลง `login_attempt_logs`
- **Session & Identity Integrity:** ระบุตัวตนผู้สร้าง/ผู้ดำเนินการ (`currentUserId`, `created_by`) จาก `$_SESSION` ที่ยืนยันตัวตนแล้วเท่านั้น ไม่รับค่าปลอมแปลงจาก Request Body และไม่มี Hardcoded Fallback
- **Session & CSRF:** มีการ `session_regenerate_id(true)` หลังล็อกอินสำเร็จ และตรวจ `csrf_token` ในทุกฟอร์มเว็บแบบ `POST`
- **Permission-based RBAC:** ตรวจสอบสิทธิ์ระดับ Action ด้วย `Security::requirePermission(...)` ครอบคลุม 4 บทบาท (`admin`, `academic_staff`, `teacher`, `student`)

---

## การทดสอบระบบ (Automated API Testing)
- ทดสอบผ่าน **Postman** โดยตั้ง Header `Accept: application/json` สำหรับการเรียกใช้งานแบบ JSON API
- ผ่านชุดทดสอบครบทั้ง **21 Collections** บนฐานข้อมูล `v3` ครอบคลุม M3–M10, Admin APIs, Import, Learning Outcomes, Make-Up Requests, Exam Control Events, Password Reset และ `Exam-Systems-Full-Audit-v3` (21/21 Passed)

---

## แนวทางการใช้ Git ในทีม (Git Workflow)

### โครงสร้าง Branch
- `main` — โค้ดเวอร์ชันเสถียรสำหรับส่งงาน/ใช้งานจริง **(ห้ามแก้โค้ดตรงบน `main`)**
- `dev` — สาขากลางสำหรับรวมงานของสมาชิกทุกคนและทดสอบร่วมกัน
- `feature/<ชื่องาน>` — แตกออกจาก `dev` ทุกครั้งที่ทำฟีเจอร์ใหม่

### ขั้นตอนการทำงาน
```bash
# 1. โคลนโปรเจกต์
git clone https://github.com/sirilak-dev99/Exams-systems.git
cd Exams-systems

# 2. อัปเดต branch dev ให้ล่าสุด
git checkout dev
git pull origin dev

# 3. แตก branch ใหม่สำหรับงานของตัวเอง
git checkout -b feature/your-feature-name

# 4. Commit และ Push ขึ้น GitHub แล้วเปิด Pull Request เข้า dev
git add .
git commit -m "feat: อธิบายสิ่งที่ทำ"
git push -u origin feature/your-feature-name
```

---

## สถานะการพัฒนาปัจจุบัน
- [x] ตั้งโครงสร้างโปรเจกต์ MVC, Hybrid View/JSON API และ Git Repo (`main` / `dev`)
- [x] ออกแบบและอัปเกรดฐานข้อมูล `exam_system` เป็น **v3** พร้อม Foreign Keys, Constraints, Triggers และ `seed_test_data.php`
- [x] ระบบ Login / Logout, Session, CSRF, Permission-based RBAC, Login Attempt Logs และ Rate Limit (5 นาที)
- [x] ระบบจัดการหลักสูตร รายวิชา การเปิดสอน กลุ่มเรียน บทเรียน แนวคิด และผลการเรียนรู้ (LO)
- [x] ระบบคลังข้อสอบ การจัดการเวอร์ชันข้อสอบ (`question_versions`) และสถานการณ์ข้อสอบ
- [x] ระบบจัดการชุดข้อสอบ Blueprint สุ่มข้อสอบ กำหนดเวลา เผยแพร่ สิทธิ์สอบ (Eligibilities/Grants) และรหัสเข้าสอบ
- [x] ระบบยืนยันพิกัดและบันทึก GPS ระหว่างสอบ (FR-04) และการควบคุมห้องสอบ (FR-14)
- [x] ระบบเข้าสอบของนิสิต (`attempts`), Autosave, กู้คืนการเชื่อมต่อ, ส่งข้อสอบ และตรวจให้คะแนน (Auto-Grading & Rubric)
- [x] ระบบรายงานคะแนน สถิติข้อสอบ ส่งออกไฟล์ (CSV / Excel / Word), Audit Logs และ Admin APIs
- [x] ตรวจสอบความปลอดภัย (Security Audit) และผ่านการทดสอบ Postman ครบทุกโมดูลบนฐานข้อมูล v3