# ระบบจัดการคลังข้อสอบและทดสอบออนไลน์กลางของคณะ (Exam System)

ระบบเว็บแอปพลิเคชันและ RESTful/Hybrid JSON API สำหรับจัดการหลักสูตร คลังข้อสอบ การจัดสอบออนไลน์ การยืนยันพิกัด (FR-04) การตรวจข้อสอบ และการออกรายงานสถิติ พัฒนาด้วย **PHP 8.x (Custom MVC Pattern)** และ **MySQL / MariaDB (Schema v4)** บนสภาพแวดล้อมพัฒนา **XAMPP (Apache + MySQL)**

---

## สภาพแวดล้อมและเทคโนโลยีที่ใช้ (Tech Stack)
- **Backend:** PHP 8.x (Custom MVC, PDO Prepared Statements, Hybrid HTML View & JSON API)
- **Database:** MySQL / MariaDB (XAMPP) ชื่อฐานข้อมูล `exam_system` (Schema v4)
- **Web Server:** Apache (XAMPP) พร้อมเปิดใช้งาน `mod_rewrite` ผ่าน `.htaccess`
- **Frontend:** PHP Views (HTML/CSS/JS) + Flatpickr (รูปแบบเวลา 24 ชั่วโมง)
- **Testing:** Postman Integration Test Suites (21 Collections ครอบคลุมทุกโมดูล) + Node.js Concurrency & Idempotency Load Test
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
│   │   ├── AttemptController.php          # เริ่มสอบ บันทึกคำตอบ กู้คืน ส่งข้อสอบ (รองรับ Idempotency-Key)
│   │   ├── GradingController.php          # ตรวจปรนัย มอบหมายงาน และให้คะแนน Rubric
│   │   ├── MakeUpRequestController.php    # คำร้องขอสอบซ่อม
│   │   ├── ReportStatisticsController.php # รายงานคะแนน สถิติข้อสอบ Export (CSV/Excel/Word) และ Audit Logs
│   │   ├── MeController.php               # Student Self-Service API (/me/*)
│   │   ├── Admin*Controller.php           # จัดการผู้ใช้ บทบาท สิทธิ์ นิสิต ประกาศ และ Login Logs
│   │   ├── ImportController.php           # นำเข้ารายวิชาและนิสิตจาก CSV/Excel
│   │   └── HomeController.php / PageController.php # หน้าแดชบอร์ดและหน้าเว็บหลัก
│   ├── Models/               # ติดต่อฐานข้อมูลด้วย PDO (Prepared Statements, Transactions, IdempotencyModel)
│   └── Views/                # หน้าจอแสดงผล (HTML + PHP) แยกตามโมดูล
├── config/                   # ไฟล์ตั้งค่าระบบและฐานข้อมูล (app.php, database.php, env.php)
├── core/                     # คลาสแกนกลาง (App, Controller, CronLock, Database, Logger, Router, Security)
├── database/                 # สคริปต์ฐานข้อมูลและข้อมูลตั้งต้น
│   ├── exam_system_db2-v4.sql # โครงสร้างฐานข้อมูล v4 (Foreign Keys, Checks, Triggers)
│   └── seed_test_data.php    # สคริปต์สร้างข้อมูลจำลองครบทุกโมดูล (รันซ้ำได้ปลอดภัย)
├── logs/                     # ไฟล์ Log การทำงานและ Error (ไม่ commit ขึ้น Git)
├── public/                   # Document Root (index.php, .htaccess, assets/)
├── routes/
│   └── web.php               # กำหนดเส้นทาง URL (GET / POST) ทั้งหมดของระบบ
├── scripts/                  # สคริปต์งานเบื้องหลัง / CLI (ป้องกันการรันซ้อนด้วย CronLock)
│   ├── auto_submit_expired_attempts.php # ปิดและส่งข้อสอบอัตโนมัติสำหรับรอบสอบที่หมดเวลา
│   ├── cleanup_location_logs.php        # ลบพิกัด GPS ใน exam_location_logs ที่ปิดสอบครบ 90 วัน (PDPA)
│   ├── cleanup_idempotency_keys.php     # ลบรายการ idempotency_keys ที่หมดอายุแล้วแบบ Batch
│   ├── rotate_logs.php                  # หมุนเวียน/ตัดไฟล์ Log และลบไฟล์เก่าเกินกำหนด
│   ├── backup_database.php              # สำรองฐานข้อมูลเป็น .sql.gz และล้างไฟล์ที่เกิน 14 วัน
│   └── preflight_check.php              # ตรวจความพร้อมของ PHP, .env, โฟลเดอร์เขียนได้ และ Schema v4
├── storage/                  # พื้นที่เก็บไฟล์ภายในระบบนอก Document Root
│   ├── locks/                # ไฟล์ .lock ของ CronLock (ไม่ commit ขึ้น Git)
│   ├── backups/              # ไฟล์สำรองฐานข้อมูล (ไม่ commit ขึ้น Git)
│   ├── rate_limits/          # ข้อมูลตัวนับ Rate Limit ชั่วคราว (ไม่ commit ขึ้น Git)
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

### 3. ติดตั้งฐานข้อมูล (`exam_system` v4) และข้อมูลจำลอง (Seed)
1. นำเข้า (Import) ไฟล์โครงสร้างฐานข้อมูล `database/exam_system_db2-v4.sql` ลงในฐานข้อมูล `exam_system`
2. รันสคริปต์สร้างข้อมูลจำลองผ่าน Terminal (สคริปต์รองรับการรันซ้ำโดยไม่สร้างข้อมูลซ้ำ):
   ```bash
   php database/seed_test_data.php
   ```
3. **ข้อกำหนดสำคัญของ Schema v4:**
   - รหัสระดับพุทธิพิสัย (`bloom_levels.code`) ใช้รหัส 3 ตัวอักษรเท่านั้น ได้แก่ `REM`, `UND`, `APP`, `ANA`, `EVA`, `CRE`
   - คอลัมน์ `ttl_minutes` ใน `exam_access_codes` เป็น `GENERATED ALWAYS AS STORED`

### 4. บัญชีทดสอบเริ่มต้น (จาก `seed_test_data.php`)
รหัสผ่านของทุกบัญชีทดสอบคือ **`123456`**

| บทบาท (Role) | อีเมล (Email)         |    รหัสนิสิต  |
| :---          | :---                 |     :---   |   
| `admin`       | `admin@buu.ac.th`    |      -     |
| `teacher`     | `prof.test@buu.ac.th`|      -     |
| `student`     | `student02@buu.ac.th`| `66160002` |
| `student`     | `stu.test@buu.ac.th` | `66169999` |

---

## การตั้งค่า Cron Jobs (Production)

ระบบมี CLI Scripts สำหรับจัดการงานเบื้องหลังอยู่ในโฟลเดอร์ `scripts/` ซึ่งออกแบบให้รันผ่าน Command Line (CLI) เท่านั้น และมีกลไกป้องกันการรันซ้อนกันด้วย **`core/CronLock.php`** (ใช้ non-blocking `flock()` เก็บไฟล์ล็อกที่ `storage/locks/*.lock` และปลดล็อกอัตโนมัติใน `finally` / เมื่อโปรเซสจบ)

### 1. สคริปต์ที่มีในระบบ
- `scripts/auto_submit_expired_attempts.php` — ปิดและส่งข้อสอบอัตโนมัติ (`auto_submitted`) พร้อมคำนวณคะแนนปรนัยให้ `attempts` ที่ยังค้างสถานะ `in_progress` หลังเลย `deadline_at + grace_period_min`
- `scripts/cleanup_location_logs.php` — ลบข้อมูลพิกัด GPS (`exam_location_logs`) ของชุดสอบที่ปิด/เก็บถาวรแล้ว (`status IN ('closed', 'archived')`) และมี `close_at` เกิน **90 วัน** ตามนโยบาย PDPA
- `scripts/cleanup_idempotency_keys.php` — ลบรายการในตาราง `idempotency_keys` ที่หมดอายุ (`expires_at < NOW()`) แบบแบ่งชุด (Batch ละ 1,000 แถว) เพื่อลดการล็อกตารางและควบคุมขนาดฐานข้อมูล

### 2. ทดสอบก่อนตั้งเวลาจริง (Dry-Run)
สามารถรันด้วยแฟล็ก `--dry-run` เพื่อตรวจสอบจำนวนรายการที่จะถูกดำเนินการโดยยังไม่แก้ไขฐานข้อมูล:
```bash
php scripts/auto_submit_expired_attempts.php --dry-run
php scripts/cleanup_location_logs.php --dry-run
php scripts/cleanup_idempotency_keys.php --dry-run
```

### 3. ตัวอย่างการตั้งค่า Crontab (Linux Production)
เปิดแก้ไขด้วย `crontab -e` และปรับ `/usr/bin/php` กับ `/path/to/code-exam-system` ให้ตรงกับเซิร์ฟเวอร์จริง:
```cron
# ส่งข้อสอบที่หมดเวลาอัตโนมัติ ทุกๆ 5 นาที
*/5 * * * * /usr/bin/php /path/to/code-exam-system/scripts/auto_submit_expired_attempts.php >> /path/to/code-exam-system/logs/app.log 2>&1

# ลบข้อมูลพิกัด GPS เก่าเกิน 90 วัน ทุกวันเวลา 03:00 น.
0 3 * * * /usr/bin/php /path/to/code-exam-system/scripts/cleanup_location_logs.php >> /path/to/code-exam-system/logs/app.log 2>&1

# ล้าง idempotency_keys ที่หมดอายุ ทุกวันเวลา 03:30 น.
30 3 * * * /usr/bin/php /path/to/code-exam-system/scripts/cleanup_idempotency_keys.php >> /path/to/code-exam-system/logs/app.log 2>&1
```
> **หมายเหตุสำหรับการนำขึ้นเซิร์ฟเวอร์จริง:** ตรวจสอบสิทธิ์การเขียนของโฟลเดอร์ `logs/` และ `storage/locks/` ให้ผู้ใช้ที่รัน Cron เข้าถึงได้ และตรวจดูไฟล์ `logs/app.log` หลังตั้งเวลาเพื่อยืนยันว่ามีบรรทัดสรุปผลการทำงานขึ้นตามรอบเวลาจริง

---

## การตรวจสุขภาพระบบและการดูแลรักษา (Health Check & Operations)

### 1. Health Check Endpoint (`GET /health`)
- ใช้ตรวจสอบความพร้อมของระบบแบบรวดเร็วโดยไม่พึ่งพา Session ของผู้ใช้ (`200` เมื่อพร้อมใช้งาน, `503` หากบางส่วนไม่พร้อม)
- ตรวจสอบการเชื่อมต่อฐานข้อมูล (`SELECT 1`), สิทธิ์การเขียนของ `logs/` และ `storage/locks/` รวมถึงเวอร์ชัน PHP

### 2. สคริปต์ดูแลรักษาและตรวจความพร้อมก่อนใช้งาน
- `scripts/rotate_logs.php` — ตัดไฟล์ `logs/app.log` เมื่อมีขนาดถึงกำหนด (5 MB) และลบไฟล์ Log เก่าที่เกิน 30 วัน
- `scripts/backup_database.php` — สำรองฐานข้อมูลเป็นไฟล์ `.sql.gz` (หรือ `.sql`) เก็บไว้ที่ `storage/backups/` และลบไฟล์ที่เก่าเกิน 14 วัน
- `scripts/preflight_check.php` — ตรวจเวอร์ชัน PHP, Extensions (`pdo_mysql`, `mbstring`, `json`, `openssl`), ไฟล์ `.env`, สิทธิ์เขียนของโฟลเดอร์สำคัญ และโครงสร้างตาราง/คอลัมน์หลักของ Schema v4

ตัวอย่างการรันตรวจสอบและทดสอบ:
```bash
php scripts/preflight_check.php
php scripts/rotate_logs.php --dry-run
php scripts/backup_database.php --dry-run


# สำรองฐานข้อมูลทุกวันเวลา 02:00 น.
0 2 * * * /usr/bin/php /path/to/code-exam-system/scripts/backup_database.php >> /path/to/code-exam-system/logs/app.log 2>&1

# หมุนเวียนไฟล์ Log ทุกวันเวลา 03:45 น.
45 3 * * * /usr/bin/php /path/to/code-exam-system/scripts/rotate_logs.php >> /path/to/code-exam-system/logs/app.log 2>&1

---

## ระบบความปลอดภัย ความเสถียร และสิทธิ์การเข้าถึง (Auth, Security & Concurrency)
- **การเข้าสู่ระบบ:** รองรับทั้ง `email` หรือ `student_code` คู่กับรหัสผ่าน (อนุญาตเฉพาะบัญชีที่ `active = 1` และ `deleted_at IS NULL`)
- **Login Rate Limiting:** ป้องกันการเดารหัสผ่าน หากเข้าสู่ระบบผิดเกิน **5 ครั้ง ภายใน 5 นาที** ระบบจะคืนสถานะ `429 Too Many Requests` (`TOO_MANY_ATTEMPTS`) และบันทึกประวัติลง `login_attempt_logs`
- **Session & Identity Integrity:** ระบุตัวตนผู้สร้าง/ผู้ดำเนินการ (`currentUserId`, `created_by`) จาก `$_SESSION` ที่ยืนยันตัวตนแล้วเท่านั้น ไม่รับค่าปลอมแปลงจาก Request Body และไม่มี Hardcoded Fallback
- **Session & CSRF:** มีการ `session_regenerate_id(true)` หลังล็อกอินสำเร็จ และตรวจ `csrf_token` ในทุกฟอร์มเว็บแบบ `POST`
- **Permission-based RBAC:** ตรวจสอบสิทธิ์ระดับ Action ด้วย `Security::requirePermission(...)` ครอบคลุม 4 บทบาท (`admin`, `academic_staff`, `teacher`, `student`)
- **Idempotency & Concurrency Control:** รองรับ Header `Idempotency-Key` ในการบันทึกคำตอบ (`POST /attempts/{id}/answers`) และส่งข้อสอบ (`POST /attempts/{id}/submit`) ผ่าน `IdempotencyModel` เพื่อป้องกันการบันทึกซ้ำจากเครือข่ายหรือการกดซ้ำ (คืน `409 IDEMPOTENCY_KEY_CONFLICT` หากใช้คีย์เดิมกับ Payload ใหม่) พร้อมควบคุม Transaction และ Row-level Lock ป้องกัน Race Condition และ Deadlock
- **Endpoint Rate Limiting:** นอกจากการจำกัดการล็อกอินผิดพลาดแล้ว ยังเพิ่ม `Security::checkRateLimit()` ที่ `POST /forgot-password` (จำกัด 5 ครั้ง / 15 นาที) รวมถึง `POST /exams/{id}/attempts/start` และ `POST /attempts/{id}/resume` (จำกัด 10 ครั้ง / 1 นาที) พร้อมตั้งค่า Security Headers และ Session Cookie Flags (`HttpOnly`, `SameSite=Lax`, `Secure` บน HTTPS)

---

## การทดสอบระบบ (Automated API & Concurrency Testing)
- **Postman Integration Suites:** ตั้ง Header `Accept: application/json` ผ่านชุดทดสอบครบทั้ง **21 Collections** บนฐานข้อมูล `v4` ครอบคลุม M3–M10, Admin APIs, Import, Learning Outcomes, Make-Up Requests, Exam Control Events, Password Reset และ `Exam-Systems-Full-Audit-v4` (21/21 Passed)
- **Idempotency & Concurrency Load Test:** ผ่านการทดสอบยิงซ้ำพร้อมกัน (15–20 concurrent requests) ทั้งแบบ Same Key และ Unique Keys บน `/answers` และ `/submit` ไม่พบ `HTTP 500` หรือ `Deadlock` และยืนยันความถูกต้องของการล็อกส่งข้อสอบ (`200` เพียง 1 คำขอ และ `409 ATTEMPT_ALREADY_SUBMITTED` สำหรับคำขอที่ชนกัน)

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
- [x] ออกแบบและอัปเกรดฐานข้อมูล `exam_system` เป็น **v4** พร้อม Foreign Keys, Constraints, Triggers และ `seed_test_data.php`
- [x] ระบบ Login / Logout, Session, CSRF, Permission-based RBAC, Login Attempt Logs และ Rate Limit (5 นาที)
- [x] ระบบจัดการหลักสูตร รายวิชา การเปิดสอน กลุ่มเรียน บทเรียน แนวคิด และผลการเรียนรู้ (LO)
- [x] ระบบคลังข้อสอบ การจัดการเวอร์ชันข้อสอบ (`question_versions`) และสถานการณ์ข้อสอบ
- [x] ระบบจัดการชุดข้อสอบ Blueprint สุ่มข้อสอบ กำหนดเวลา เผยแพร่ สิทธิ์สอบ (Eligibilities/Grants) และรหัสเข้าสอบ
- [x] ระบบยืนยันพิกัดและบันทึก GPS ระหว่างสอบ (FR-04) และการควบคุมห้องสอบ (FR-14)
- [x] ระบบเข้าสอบของนิสิต (`attempts`), Autosave, กู้คืนการเชื่อมต่อ, ส่งข้อสอบ, รองรับ `Idempotency-Key` และตรวจให้คะแนน (Auto-Grading & Rubric)
- [x] ระบบรายงานคะแนน สถิติข้อสอบ ส่งออกไฟล์ (CSV / Excel / Word), Audit Logs และ Admin APIs
- [x] สคริปต์งานเบื้องหลัง CLI (`auto_submit_expired_attempts`, `cleanup_location_logs`, `cleanup_idempotency_keys`) พร้อม `CronLock` ป้องกันการรันซ้อน
- [x] ตรวจสอบความปลอดภัย (Security Audit), ผ่านการทดสอบ Postman ครบทุกโมดูล และผ่านการทดสอบ Concurrency / Idempotency Load Test บนฐานข้อมูล v4