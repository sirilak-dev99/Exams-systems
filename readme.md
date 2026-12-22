# ระบบจัดการคลังข้อสอบและทดสอบออนไลน์กลางของคณะ (Exam System)

ระบบเว็บแอปพลิเคชันและ Hybrid JSON API สำหรับจัดการหลักสูตร คลังข้อสอบ การจัดสอบออนไลน์ การยืนยันพิกัดระหว่างสอบ การควบคุมห้องสอบ การตรวจข้อสอบ การคำนวณชั้นปี/การลงเรียนซ้ำ และการออกรายงานสถิติ พัฒนาด้วย **PHP 8.x (Custom MVC Pattern)** และ **MySQL / MariaDB (Schema v6)** บนสภาพแวดล้อมพัฒนา **XAMPP (Apache + MySQL)**

---

## สภาพแวดล้อมและเทคโนโลยีที่ใช้ (Tech Stack)
- **Backend:** PHP 8.x (Custom MVC, PDO Prepared Statements, Hybrid HTML View & JSON API)
- **Database:** MySQL / MariaDB (XAMPP) ชื่อฐานข้อมูล `exam_system` (Schema v6)
- **Web Server:** Apache (XAMPP) พร้อมเปิดใช้งาน `mod_rewrite` ผ่าน `.htaccess`
- **Frontend:** PHP Views (HTML/CSS/JS) + Flatpickr (รูปแบบเวลา 24 ชั่วโมง)
- **Testing:** PHPUnit + Postman Integration Test Suites + Concurrency & Idempotency Load Test
- **Timezone:** `Asia/Bangkok` (+07:00)

---

## โครงสร้างโปรเจกต์และหน้าที่ของไฟล์

```text
code-exam-system/
├── app/
│   ├── Controllers/          # รับ Request ตรวจสอบสิทธิ์/ข้อมูล และประสาน Model กับ View/JSON
│   │   ├── AcademicTermController.php
│   │   ├── AdminAnnouncementController.php
│   │   ├── AdminDashboardController.php
│   │   ├── AdminLoginLogController.php
│   │   ├── AdminStudentController.php
│   │   ├── AdminUserRoleController.php
│   │   ├── AttemptController.php
│   │   ├── AuthController.php
│   │   ├── ChapterController.php
│   │   ├── ConceptController.php
│   │   ├── CourseController.php
│   │   ├── CourseOfferingController.php
│   │   ├── ExamAccessCodeController.php
│   │   ├── ExamBlueprintController.php
│   │   ├── ExamControlEventController.php
│   │   ├── ExamController.php
│   │   ├── ExamEligibilityController.php
│   │   ├── ExamScheduleController.php
│   │   ├── ExamVersionReleaseController.php
│   │   ├── GradingController.php
│   │   ├── HomeController.php
│   │   ├── ImportController.php
│   │   ├── LearningContentController.php
│   │   ├── LearningOutcomeController.php
│   │   ├── LocationConsentController.php
│   │   ├── MakeUpRequestController.php
│   │   ├── MeController.php
│   │   ├── PageController.php
│   │   ├── PasswordResetController.php
│   │   ├── ProgramController.php
│   │   ├── ProgramVersionCourseController.php
│   │   ├── QuestionController.php
│   │   ├── QuestionScenarioController.php
│   │   ├── ReportStatisticsController.php
│   │   └── SectionMemberController.php
│   ├── Models/               # ติดต่อฐานข้อมูลด้วย PDO (Prepared Statements, Transactions)
│   │   ├── AcademicTermModel.php
│   │   ├── AdminAnnouncementModel.php
│   │   ├── AdminDashboardModel.php
│   │   ├── AdminLoginLogModel.php
│   │   ├── AdminStudentModel.php
│   │   ├── AdminUserRoleModel.php
│   │   ├── AttemptModel.php
│   │   ├── AuditLogModel.php
│   │   ├── ChapterModel.php
│   │   ├── ConceptModel.php
│   │   ├── CourseModel.php
│   │   ├── CourseOfferingModel.php
│   │   ├── ExamAccessCodeModel.php
│   │   ├── ExamBlueprintModel.php
│   │   ├── ExamControlEventModel.php
│   │   ├── ExamEligibilityModel.php
│   │   ├── ExamModel.php
│   │   ├── ExamScheduleModel.php
│   │   ├── ExamVersionReleaseModel.php
│   │   ├── GradingModel.php
│   │   ├── IdempotencyModel.php
│   │   ├── ImportModel.php
│   │   ├── LearningContentModel.php
│   │   ├── LearningOutcomeModel.php
│   │   ├── LocationConsentModel.php
│   │   ├── MakeUpRequestModel.php
│   │   ├── MeModel.php
│   │   ├── NotificationModel.php
│   │   ├── PasswordResetModel.php
│   │   ├── ProgramModel.php
│   │   ├── ProgramVersionCourseModel.php
│   │   ├── QuestionModel.php
│   │   ├── QuestionScenarioModel.php
│   │   ├── ReportStatisticsModel.php
│   │   ├── SectionMemberModel.php
│   │   ├── SystemSettingModel.php
│   │   └── UserModel.php
│   ├── Services/             # Business Logic กลางที่ใช้ร่วมกันหลาย Controller
│   │   └── AcademicProgressionService.php
│   └── Views/                # หน้าจอแสดงผล (HTML + PHP) แยกตามโมดูล
│       ├── dashboard.php
│       ├── auth/login.php
│       ├── errors/404.php
│       ├── exams/create.php
│       └── includes/ (header.php, footer.php)
├── config/                   # ไฟล์ตั้งค่าระบบและฐานข้อมูล (app.php, database.php, env.php)
├── core/                     # คลาสแกนกลาง (App, Controller, CronLock, Database, Logger, Mailer, Router, Security)
├── database/                 # โครงสร้างฐานข้อมูล v6 (exam_system_db2-v6.sql) และ seed_test_data.php
├── logs/                     # ไฟล์ Log การทำงานและ Error (ไม่ commit ขึ้น Git)
├── public/                   # Document Root (index.php, .htaccess, assets/)
├── routes/web.php            # กำหนดเส้นทาง URL (GET / POST) ทั้งหมดของระบบ
├── scripts/                  # สคริปต์งานเบื้องหลัง CLI (ป้องกันการรันซ้อนด้วย CronLock)
│   ├── auto_submit_expired_attempts.php
│   ├── backup_database.php
│   ├── cleanup_idempotency_keys.php
│   ├── cleanup_location_logs.php
│   ├── preflight_check.php
│   └── rotate_logs.php
└── storage/                  # พื้นที่เก็บไฟล์ภายในระบบนอก Document Root (locks/, backups/, rate_limits/, uploads/)
```

---

## การตั้งค่าเซิร์ฟเวอร์และแอปพลิเคชัน (Server & App Setup)

### 1. ตั้งค่า XAMPP (Apache & MySQL)
1. วางโฟลเดอร์โปรเจกต์ไว้ใน `htdocs` ของ XAMPP (เช่น `D:\XAMPP\htdocs\code-exam-system-starter\code-exam-system`)
2. เปิด **XAMPP Control Panel** แล้วกด **Start** ทั้ง **Apache** และ **MySQL**
3. ตรวจสอบพอร์ต MySQL ที่ใช้งาน (ในเครื่องทีมใช้พอร์ต **`3307`** หรือค่าเริ่มต้น `3306` — ตั้งให้ตรงกับไฟล์ `.env`)
4. ตรวจสอบว่า Apache เปิดใช้งาน `mod_rewrite` และ `public/.htaccess` ทำงานปกติ

### 2. ตั้งค่าไฟล์ `.env`
สร้างไฟล์ `.env` ไว้ที่โฟลเดอร์ `code-exam-system/` และปรับค่าให้ตรงกับสภาพแวดล้อมของตนเอง:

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

> **ข้อควรระวัง:** ห้าม commit ไฟล์ `.env`, รหัสผ่านจริง, ข้อมูล SMTP จริง, ไฟล์เทสต์ชั่วคราว หรือข้อมูลผู้ใช้จริงขึ้น Git โดยเด็ดขาด และตรวจสอบว่า PHP CLI เปิดใช้งาน `pdo_mysql`

### 3. ติดตั้งฐานข้อมูล (`exam_system` v6) และข้อมูลจำลอง (Seed)
1. นำเข้า (Import) ไฟล์โครงสร้างฐานข้อมูล `database/exam_system_db2-v6.sql` ลงในฐานข้อมูล `exam_system` (และ `exam_system_test` สำหรับรัน PHPUnit)
2. รันสคริปต์สร้างข้อมูลจำลองผ่าน Terminal (รองรับการรันซ้ำโดยไม่สร้างข้อมูลซ้ำ):
   ```bash
   php database/seed_test_data.php
   ```
3. **ข้อกำหนดสำคัญของ Schema v6:**
   - สถานะของ `attempts` ใช้ตาม `chk_attempt_status` (`in_progress`, `submitted`, `expired`, `cancelled`, `auto_submitted`)
   - ตาราง `users` มีคอลัมน์ข้อมูลอาจารย์/บุคลากร (`staff_code`, `academic_title`, `department`)
   - ตาราง `program_versions` มีคอลัมน์เก็บไฟล์เล่มหลักสูตร (`document_file_name`, `document_file_path`, `document_uploaded_at`)
   - ตาราง `program_version_courses` มี `is_required` (`1` = วิชาบังคับใช้เช็กจบ, `0` = วิชาเลือก)
   - ตาราง `student_year_level_histories` มี `source` (`manual` / `auto`) และ `auto_term_key` (`GENERATED ALWAYS AS STORED`) พร้อม Unique Index `uq_sylh_auto_enroll_term` กัน Job เลื่อนชั้นอัตโนมัติรันซ้ำในเทอมเดียวกัน (แต่แอดมินยังแก้ `manual` ได้หลายครั้ง)
   - ตาราง `course_members` มี `result` (`pending`, `passed`, `failed`) และ `result_calculated_at` พร้อม `idx_cm_enrollment_result`
   - ตาราง `programs` มีคอลัมน์ `duration_years` (`1..8`, ค่าเริ่มต้น `4`) และมีตาราง `student_graduation_batches` รวมถึง `notifications`
   - รหัสระดับพุทธิพิสัย (`bloom_levels.code`) ใช้รหัส 3 ตัวอักษร (`REM`, `UND`, `APP`, `ANA`, `EVA`, `CRE`) และ `ttl_minutes` ใน `exam_access_codes` เป็น `GENERATED ALWAYS AS STORED`

### 4. บัญชีทดสอบเริ่มต้น (จาก `seed_test_data.php`)
รหัสผ่านของทุกบัญชีทดสอบคือ **`123456`**

| บทบาท (Role) | อีเมล (Email) | รหัสนิสิต |
| :--- | :--- | :--- |
| `admin` | `admin@buu.ac.th` | - |
| `teacher` | `prof.test@buu.ac.th` | - |
| `student` | `student02@buu.ac.th` | `66160002` |
| `student` | `stu.test@buu.ac.th` | `66169999` |

---

## การตั้งค่า Cron Jobs และการดูแลรักษา (CLI Scripts)

สคริปต์ในโฟลเดอร์ `scripts/` ออกแบบให้รันผ่าน CLI เท่านั้น และใช้ **`core/CronLock.php`** เพื่อป้องกันการรันซ้อนกัน:

- `scripts/auto_submit_expired_attempts.php` — ปิดและส่งข้อสอบอัตโนมัติ (`auto_submitted`) สำหรับรอบสอบที่ยังค้าง `in_progress` หลังเลย `deadline_at` บวกกับ grace period ที่คำนวณจาก `COALESCE(grant.grace_period_min, exam.grace_period_min, 0)` โดยไม่ทับ `ip_address` และ `user_agent` เดิมของผู้เข้าสอบ
- `scripts/cleanup_location_logs.php` — ลบข้อมูลพิกัด GPS (`exam_location_logs`) ของชุดสอบที่ปิด/เก็บถาวรแล้ว (`status IN ('closed', 'archived')`) และมี `close_at` เกิน **90 วัน**
- `scripts/cleanup_idempotency_keys.php` — ลบรายการใน `idempotency_keys` ที่หมดอายุ (`expires_at < NOW()`) แบบแบ่งชุด (Batch ละ 1,000 แถว)
- `scripts/rotate_logs.php` — ตัดไฟล์ `logs/app.log` เมื่อมีขนาดถึงกำหนด (5 MB) และลบไฟล์ Log เก่าที่เกิน 30 วัน
- `scripts/backup_database.php` — สำรองฐานข้อมูลเป็น `.sql.gz` (หรือ `.sql`) ที่ `storage/backups/` และลบไฟล์ที่เก่าเกิน 14 วัน
- `scripts/preflight_check.php` — ตรวจเวอร์ชัน PHP, Extensions, `.env`, สิทธิ์เขียนโฟลเดอร์ และโครงสร้าง Schema

ทดสอบก่อนรันจริงด้วย `--dry-run`:
```bash
php scripts/preflight_check.php
php scripts/auto_submit_expired_attempts.php --dry-run
php scripts/cleanup_location_logs.php --dry-run
php scripts/cleanup_idempotency_keys.php --dry-run
php scripts/rotate_logs.php --dry-run
php scripts/backup_database.php --dry-run
```

---

## การให้คะแนน การควบคุมห้องสอบ และการปิดรอบสอบ

- **ข้อสอบแบบเลือกหลายคำตอบ (`multi_select`):** รองรับ `scoring_logic` 2 รูปแบบ:
  - `all_or_nothing` (ค่าเริ่มต้น): ต้องเลือกตัวเลือกที่ถูกต้องครบและตรงทั้งหมดจึงได้คะแนนเต็ม มิฉะนั้นได้ `0`
  - `partial_credit`: คำนวณคะแนนสุทธิแบบหักตัวเลือกผิด (`max(0, matched_correct - wrong_selected)`) เทียบสัดส่วนกับจำนวนตัวเลือกที่ถูกต้องและคะแนนเต็มของข้อ แล้วปัดทศนิยม 2 ตำแหน่งไม่เกินคะแนนเต็มของข้อ
- **การตรวจคะแนนและประวัติคะแนน:** ตรวจคะแนนได้เฉพาะรอบการสอบที่ส่งแล้ว (`submitted` / `auto_submitted`) และกันการเขียนทับคะแนนของข้อที่เคยถูกปรับแก้ด้วยมือ/Rubric ใน `score_versions` พร้อมคำนวณสถิติชุดข้อสอบใหม่เมื่อมีการอัปเดตคะแนนหรือปิดชุดข้อสอบ
- **การควบคุมห้องสอบ (`control-events`) และการปิดชุดสอบ (`close` / `close_early`):**
  - รองรับเหตุการณ์ `force_exit`, `pause`, `resume`, `extend_time` และ `close_early`
  - เมื่อถูกบังคับออก (`force_exit`) และชุดสอบไม่ได้บังคับใช้รหัสเข้าสอบ ระบบจะไม่ล้าง `reentry_required` เองอัตโนมัติจนกว่าจะยืนยันการกลับเข้าสอบ
  - เมื่อ `close_early` ปิดทั้งชุดสอบ จะอัปเดตสถานะชุดข้อสอบเป็น `closed` และคำนวณสถิติชุดข้อสอบใหม่ ส่วน `ExamScheduleModel::closeExam()` ปิดราย `attempt` แยก Transaction เพื่อลดการล็อกค้างและไม่ให้ล้มทั้งชุด
  - ชุดข้อสอบที่อยู่ในสถานะ `closed` สามารถปรับตารางเวลา (`POST /exams/{id}/schedule`) และเผยแพร่ซ้ำ (`POST /exams/{id}/publish`) ได้หลังผ่าน Publish Checklist โดยยังคงบล็อกการแก้ตารางเวลาขณะที่ชุดข้อสอบกำลัง `published`

---

## ระบบความปลอดภัย ความเสถียร และสิทธิ์การเข้าถึง

- **Authentication & Rate Limiting:** รองรับการเข้าสู่ระบบด้วย `email` หรือ `student_code` คู่กับรหัสผ่าน (เฉพาะบัญชีที่ `active = 1` และ `deleted_at IS NULL`) จำกัดการเข้าสู่ระบบผิดตามค่า `system_settings` พร้อมบันทึก `login_attempt_logs`
- **Session, CSRF & RBAC:** ใช้ `session_regenerate_id(true)` หลังล็อกอิน ตรวจ `csrf_token` ในคำขอเว็บแบบ `POST` และตรวจสิทธิ์ราย Action ด้วย `Security::requirePermission(...)` ร่วมกับ `assertCanAccessExamId(...)`
- **Idempotency & Concurrency:** รองรับ Header `Idempotency-Key` ในการบันทึกคำตอบและส่งข้อสอบ เพื่อกันคำขอซ้ำจากเครือข่ายหรือการกดซ้ำ พร้อม Transaction และ Row-level Lock (`FOR UPDATE`)

---

## แนวทางการใช้ Git ในทีม (Git Workflow)

- `main` — โค้ดเวอร์ชันเสถียรสำหรับส่งงาน/ใช้งานจริง **(ไม่แก้โค้ดตรงบน `main`)**
- `dev` — สาขากลางสำหรับรวมงานและทดสอบร่วมกัน
- `feature/<ชื่องาน>` — แตกออกจาก `dev` แล้วเปิด Pull Request กลับเข้า `dev`

```bash
git checkout dev
git pull origin dev
git checkout -b feature/your-feature-name
git add .
git commit -m "feat: อธิบายสิ่งที่ทำ"
git push -u origin feature/your-feature-name
```

## สถานะการพัฒนา
- [x] โครงสร้างโปรเจกต์ MVC, Hybrid View/JSON API และฐานข้อมูล `exam_system` **v6** พร้อม `seed_test_data.php`
- [x] ระบบ Login / Logout, Session, CSRF, Permission-based RBAC และ Rate Limiting
- [x] ระบบหลักสูตร รายวิชา กลุ่มเรียน บทเรียน แนวคิด ผลการเรียนรู้ (LO) และเนื้อหาการเรียน
- [x] ระบบไฟล์เล่มหลักสูตร (`program_versions`), นำเข้าแผนการเรียน Excel/CSV และ `POST /programs/full`
- [x] ระบบคลังข้อสอบ เวอร์ชันข้อสอบ Blueprint สุ่มข้อสอบ กำหนดเวลา เผยแพร่ สิทธิ์สอบ/Grant และรหัสเข้าสอบ
- [x] ระบบยืนยันพิกัด GPS ระหว่างสอบ การควบคุมห้องสอบ และปิดชุดสอบ
- [x] ระบบเข้าสอบ Autosave กู้คืนการเชื่อมต่อ ส่งข้อสอบ (`submitted` / `auto_submitted`) `Idempotency-Key` และการตรวจคะแนน (Objective & Rubric)
- [x] ระบบหัวหน้ารายวิชาจัดการผู้สอนร่วม, จัดการอาจารย์สำหรับนักวิชาการ และติดตามผลสอบแยกรายวิชา
- [x] ระบบชั้นปีอัตโนมัติ การลงเรียนซ้ำ (`is_retake` / `attempt_no`) และ API ความก้าวหน้านิสิต
- [x] ระบบแจ้งเตือน เปลี่ยนรหัสผ่าน รายงานสถิติ ส่งออกไฟล์ Audit Logs Admin APIs และสคริปต์ CLI พร้อม `CronLock`

---

## ประวัติการอัปเดตระบบ

### อัปเดต 21 ธันวาคม 2569 (Schema v6 & ฟีเจอร์ชุดใหม่)

#### 1. หัวหน้ารายวิชาเพิ่มผู้สอนร่วม (`SectionMemberController` & `SectionMemberModel`)
- เปิดสิทธิ์ให้ `coordinator` เพิ่ม/เปลี่ยนบทบาท/ลบผู้สอนในกลุ่มเรียนของตัวเองได้ (รองรับ `apply_to_all_sections: true`)
- เพิ่มกฎกันลบหรือลดบทบาท `coordinator` คนสุดท้ายของกลุ่มเรียน (ตอบ `409 LAST_COORDINATOR`)
- บันทึก Audit Log ทุกการเพิ่ม เปลี่ยน และลบผู้สอน (`ADD_SECTION_STAFF`, `UPDATE_SECTION_STAFF_ROLE`, `DELETE_SECTION_STAFF`)
- เพิ่ม `GET /teachers/search?q=` ให้หัวหน้ารายวิชาค้นหาอาจารย์ได้โดยไม่ต้องมีสิทธิ์ `user.manage`

#### 2. ชั้นปีอัตโนมัติ การลงเรียนซ้ำ และความก้าวหน้านิสิต (`AcademicProgressionService`)
- อัปเกรดฐานข้อมูลเป็น **v6** (`exam_system_db2-v6.sql`) เพิ่ม:
  - `program_version_courses.is_required`
  - `student_year_level_histories.source` (`manual` / `auto`) + `auto_term_key` + `UNIQUE uq_sylh_auto_enroll_term`
  - `course_members.result` (`pending`, `passed`, `failed`) + `result_calculated_at`
- เชื่อม `CourseOfferingController::update()` ให้คำนวณผลรายวิชาทันทีเมื่อเปลี่ยนสถานะเป็น `completed` (ข้ามนิสิตที่ยังมีข้อสอบอัตนัยรอตรวจ)
- เชื่อม `AcademicTermController::update()` ให้เก็บตกคำนวณผลรายวิชาและเลื่อนชั้นปีอัตโนมัติเมื่อปิดภาคเรียน (`archived`, นับเฉพาะ `term_no IN (1, 2)` และสถานะ `studying`)
- ปรับ `POST /api/admin/students/promote` และ `/graduate` ให้เป็น **Manual Override เฉพาะ `admin` / `super_admin`** และบังคับกรอกเหตุผล (`note`)
- เพิ่มการส่ง `result`, `attempt_no`, `is_retake` ใน `GET /sections/{id}/members`
- เพิ่ม Endpoint ความก้าวหน้า: `GET /api/admin/students/{id}/progress` และ `GET /me/progress`
- เพิ่มตัวกรอง `attempt_type` (`all` / `first` / `retake`) ใน `exam-summary` และ `at-risk-students`

#### 3. จัดการอาจารย์และติดตามผลสอบแยกรายวิชา
- เพิ่มคอลัมน์ `academic_title`, `staff_code`, `department` ในตาราง `users` และเปิดให้ `academic_staff` สร้าง/แก้/ปิดใช้งานบัญชีได้เฉพาะ role `teacher`
- เพิ่มตัวกรอง `courses_id` และ `course_offerings_id` ใน `exam-summary` และ `at-risk-students` พร้อมเปิดสิทธิ์ `exam-summary` ให้ `teacher` (เห็นเฉพาะวิชาที่สอน)
- เพิ่ม `GET /api/reports/tracking-courses` สำหรับ dropdown รายวิชาตามสิทธิ์

#### 4. ไฟล์เล่มหลักสูตร นำเข้าแผนการเรียน และสร้างหลักสูตรแบบ Transaction เดียว
- เพิ่มคอลัมน์ `document_file_name`, `document_file_path`, `document_uploaded_at` ใน `program_versions`
- เพิ่ม Endpoint ไฟล์เล่มหลักสูตร: `POST /program-versions/{id}/document`, `GET /program-versions/{id}/document`, `POST /program-versions/{id}/document/delete`
- อัปเกรด `POST /api/import/courses` ให้รับ `program_versions_id`, `year_level`, `semester_no`, `is_required` เพื่อผูกรายวิชาเข้าแผนการเรียนได้ทันที
- เพิ่ม `POST /programs/full` สำหรับสร้างหลักสูตร + รุ่นหลักสูตร + ผูกรายวิชาทั้งหมดใน Transaction เดียว

---

### อัปเดต 15 ธันวาคม 2569

#### 1. ระบบตั้งค่าส่วนกลาง (`SystemSettingModel` & `AdminSettingController`)
- เพิ่ม API `GET /api/admin/settings` และ `POST /api/admin/settings` สำหรับผู้มีสิทธิ์ `system.settings`
- ตรวจสอบความถูกต้องและช่วงค่า (`min`–`max`) แบบ All-or-Nothing หากค่าใดผิดจะไม่บันทึกค่าอื่นเลย และคืนสถานะ `422` พร้อมระบุคีย์ที่มีปัญหา
- บันทึกประวัติการเปลี่ยนแปลงลง `audit_logs` พร้อมค่าเดิม ค่าใหม่ เหตุผล และผู้แก้ไขล่าสุด (`updated_by`, `updated_at`)
- เชื่อมค่าตั้งค่าระบบจริงเข้ากับ Rate Limit, `idle_timeout_min`, `password_reset_ttl_min`, ค่าเริ่มต้นชุดข้อสอบ และ `max_import_file_mb`

#### 2. ระบบแจ้งเตือนและสรุปงานรอตรวจ (`NotificationModel`, `MeController` & `GradingController`)
- รวมแจ้งเตือนการส่งคำตอบให้เหลือ 1 รายการต่อชุดสอบ (ขณะยังไม่ถูกอ่าน) และแสดงรหัสนิสิต/ชื่อพร้อมชื่อชุดข้อสอบแทน `#id`
- เพิ่มการแจ้งเตือนฝั่งผู้สอนและนิสิตให้ครอบคลุม พร้อมเคลียร์แจ้งเตือนที่จัดการแล้วเป็นสถานะอ่านแล้วอัตโนมัติ
- เพิ่ม Endpoint `POST /me/notifications/read-all` และ `GET /me/grading-summary`

#### 3. การควบคุมสิทธิ์ รายงาน และความปลอดภัย
- จำกัดการสร้าง/แก้ไข/เปลี่ยนบทบาทผู้ใช้และแก้ไขสิทธิ์บทบาทให้เฉพาะผู้ดูแลระบบ (`admin`)
- เพิ่มสิทธิ์ `student.track` ให้ `admin` เรียกดูรายงานนิสิตที่ต้องติดตาม (`at-risk-students`) ได้
- ปรับรายงานสรุปผลสอบและกลุ่มเสี่ยงให้ไม่นับรอบสอบที่ยังมีข้อสอบอัตนัยรอตรวจ (`pending_manual > 0`)
- จำกัดการล็อกอินผิดพลาดเฉพาะคู่บัญชีและ IP และเพิ่มเส้นทาง `GET /reset-password`