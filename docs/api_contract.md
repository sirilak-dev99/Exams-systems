# API Contract — ระบบจัดการคลังข้อสอบและทดสอบออนไลน์กลางของคณะ (Exam System)

เอกสารข้อตกลงรูปแบบการรับ-ส่งข้อมูลระหว่าง **Backend** และ **Frontend** สำหรับระบบ `exam_system` (อัปเดตล่าสุดให้สอดคล้องกับโค้ดจริงและรูปแบบ Hybrid View + JSON API)

---

## 1. ข้อกำหนดทั่วไป (General Conventions)

* **Base URL (Development):** `http://localhost/code-exam-system-starter/code-exam-system/public`
* **รูปแบบการตอบกลับแบบ Hybrid (Content Negotiation):**
  * **เรียกผ่าน JS Fetch / Postman (API):** ต้องส่ง Header `Accept: application/json` (หรือ `X-Requested-With: XMLHttpRequest`) ระบบจะตอบกลับเป็น JSON โครงสร้าง `{ data, error }` เสมอ (`Content-Type: application/json; charset=utf-8`)
  * **เปิดผ่านเบราว์เซอร์โดยตรง (Web View):** Endpoint ที่เป็นหน้าเว็บจะคืนค่าเป็น HTML View โดยอัตโนมัติ (ตรวจสอบผ่าน `Security::wantsJson()`)
* **การลบข้อมูล (Method Override):** เพื่อรองรับทั้ง HTML Form และ API การลบข้อมูลใช้ `POST` พร้อมส่ง `"_method": "DELETE"` ใน Request Body (หรือใช้ Endpoint `/delete` เฉพาะจุดที่ระบุ)
* **Timezone & Datetime Format:** ใช้เขตเวลา `Asia/Bangkok` (+07:00) รูปแบบ 24 ชั่วโมง `YYYY-MM-DD HH:MM:SS` (เช่น `2026-11-25 10:06:00`)
* **Authentication & CSRF:**
  * ใช้ Session Cookie (`HttpOnly`, `SameSite=Lax`, Idle Timeout 30 นาที)
  * กรณีส่งฟอร์มผ่านหน้าเว็บ (ไม่ส่ง `Accept: application/json`) ต้องแนบ `csrf_token` หรือ `_csrf`
* **ค่า Enum และคีย์ในฐานข้อมูล:** ส่งและรับเป็น**ภาษาอังกฤษ**ตาม Schema ส่วนข้อความภาษาไทยให้ฝั่ง Frontend แปลงแสดงผล (UI Label)

---

## 2. รูปแบบ Response มาตรฐาน (`{ data, error }`)

ทุก Endpoint ที่เรียกด้วย `Accept: application/json` จะตอบกลับในโครงสร้าง JSON เดียวกันเสมอ:

### กรณีสำเร็จ (`200 OK`, `201 Created`)
```json
{
  "data": {
    "id_exams": 1,
    "title": "ทดสอบชุดที่ 1",
    "status": "draft"
  },
  "error": null
}

กรณีรายการข้อมูลพร้อมแบ่งหน้า (200 OK)
{
  "data": {
    "items": [
      { "id_exams": 1, "title": "สอบกลางภาค 88734465", "kind": "midterm" }
    ],
    "pagination": {
      "page": 1,
      "per_page": 20,
      "total": 1
    }
  },
  "error": null
}

กรณีเกิดข้อผิดพลาด (4xx, 5xx)
{
  "data": null,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "กรุณากรอกข้อมูลให้ครบถ้วนและถูกต้อง"
  }
}

ตัวอย่าง Request / Response ของ Endpoint สำคัญ
6.1 เข้าสู่ระบบ (POST /login)
Request Body:
{
  "identifier": "admin@buu.ac.th",
  "password": "your-password"
}

(รองรับทั้ง email และ student_code ในฟิลด์ identifier)
Response (200 OK):
{
  "data": {
    "user": {
      "id_users": 2,
      "email": "admin@buu.ac.th",
      "student_code": null,
      "display_name": "ผู้ดูแลระบบทดสอบ",
      "roles": ["admin"],
      "permissions": [
        "user.manage",
        "system.settings",
        "program.manage",
        "course.manage",
        "course.view",
        "question.manage",
        "exam.manage",
        "exam.grade",
        "attempt.take",
        "attempt.view_own",
        "report.view"
      ]
    }
  },
  "error": null
}


Response กรณีบัญชีถูกปิดใช้งาน (403 Forbidden):
{
  "data": null,
  "error": {
    "code": "ACCOUNT_INACTIVE",
    "message": "บัญชีผู้ใช้นี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ"
  }
}


6.2 สร้างชุดข้อสอบ (POST /exams)
Request Body:
{
  "course_offerings_id": 1,
  "courses_id": 1,
  "title": "ทดสอบชุดที่ 1",
  "kind": "midterm",
  "mode": "fixed",
  "duration_min": 60,
  "grace_period_min": 5,
  "max_attempts": 2,
  "open_at": "2026-11-25 10:06:00",
  "close_at": "2026-12-02 11:06:00",
  "show_answer": "never",
  "shuffle_questions": 0,
  "require_exam_code": 0,
  "require_location_consent": 0
}

Response (201 Created):
{
  "data": {
    "exam": {
      "id_exams": 1,
      "course_offerings_id": 1,
      "courses_id": 1,
      "created_by": 3,
      "title": "ทดสอบชุดที่ 1",
      "kind": "midterm",
      "mode": "fixed",
      "duration_min": 60,
      "max_attempts": 2,
      "open_at": "2026-11-25 10:06:00",
      "close_at": "2026-12-02 11:06:00",
      "status": "draft"
    }
  },
  "error": null
}


# API Contract — Student Self-Service & System Standards

## 1. Response Format & Authentication Rules
- ทุก Endpoint คืนค่า JSON รูปแบบมาตรฐาน:
  {
    "data": {},
    "error": null
  }
  กรณีผิดพลาด `data` จะเป็น `null` และ `error` มีโครงสร้าง `{ "code": "...", "message": "..." }`
- **Session & Auth:** ทุก Endpoint ในกลุ่ม `/me /` และ `/announcements` บังคับให้ล็อกอินผ่าน Session ก่อน หากยังไม่ล็อกอินจะคืน HTTP `401` (`UNAUTHORIZED`)
- **Rate Limit (`429`):** การล็อกอินผิดพลาดซ้ำตามเกณฑ์ที่กำหนดจะคืน HTTP `429` (`TOO_MANY_ATTEMPTS`) ฝั่ง Frontend ควรแจ้งเตือนให้รอสักครู่ก่อนลองใหม่

---

## 2. Student Self-Service Endpoints

### 2.1 `GET /me/courses`
ดึงรายวิชาที่ผู้ใช้ลงทะเบียน จัดกลุ่มตามภาคเรียน พร้อมกลุ่มเรียนและรายชื่ออาจารย์/ผู้ช่วยสอนประจำกลุ่ม

- **Query Parameters (Optional):**
  - `academic_terms_id` (`int`, บวก) — กรองเฉพาะภาคเรียนที่ระบุ (หากไม่ใช่จำนวนเต็มบวก คืน `400 INVALID_ID`)
  - `include_dropped` (`1` | `true` | `yes`) — ค่าเริ่มต้นไม่รวมวิชาที่สถานะ `dropped`
- **Response (`200 OK`):**
  {
    "data": {
      "terms": [
        {
          "id_academic_terms": 1,
          "academic_year": 2569,
          "term_no": 1,
          "term_label": "1/2569",
          "start_date": "2026-06-01",
          "end_date": "2026-10-31",
          "status": "active",
          "courses": [
            {
              "id_course_members": 10,
              "enrollment_status": "enrolled",
              "enrolled_at": "2026-06-05 09:00:00",
              "dropped_at": null,
              "id_courses": 5,
              "course_code": "IT401",
              "course_name": "Web Engineering",
              "id_course_offerings": 8,
              "offering_status": "open",
              "pass_percent": 60.0,
              "id_sections": 12,
              "section_no": "01",
              "instructors": [
                {
                  "id_users": 2,
                  "display_name": "อาจารย์ทดสอบ",
                  "email": "prof.test@buu.ac.th",
                  "staff_role": "teacher"
                }
              ]
            }
          ]
        }
      ]
    },
    "error": null
  }

---

### 2.2 `GET /me/exams`
ดึงรายการชุดสอบที่ผู้ใช้มีสิทธิ์ (`exam_eligibilities.status = 'eligible'`) คำนวณช่วงเวลาที่มีผล (ลำดับความสำคัญ: Active Grant -> Custom Eligibility -> Exam) จำนวนครั้งที่ใช้ไป และเงื่อนไขการเข้าสอบ

- **Query Parameters (Optional):**
  - `status` — กรองตามสถานะฝั่งผู้เรียน: `open` | `upcoming` | `completed` | `closed` (ค่าอื่นคืน `422 INVALID_STATUS`)
  - `courses_id` (`int`, บวก) — กรองเฉพาะรายวิชา (ค่าผิดคืน `400 INVALID_ID`)
- **Response (`200 OK`):**
  {
    "data": {
      "exams": [
        {
          "id_exams": 12,
          "courses_id": 5,
          "course_code": "IT401",
          "course_name": "Web Engineering",
          "id_sections": 12,
          "section_no": "01",
          "kind": "midterm",
          "title": "Midterm Examination",
          "mode": "fixed",
          "duration_min": 60,
          "grace_period_min": 5,
          "open_at": "2026-12-01 09:00:00",
          "close_at": "2026-12-01 12:00:00",
          "exam_status": "published",
          "student_status": "open",
          "attempts_used": 0,
          "submitted_count": 0,
          "max_attempts": 1,
          "remaining_attempts": 1,
          "active_attempt_id": null,
          "require_exam_code": true,
          "require_code_on_resume": true,
          "require_location_consent": true,
          "show_answer": "after_close"
        }
      ]
    },
    "error": null
  }
- **คำแนะนำฝั่ง Frontend:** ใช้ `require_location_consent` และ `require_exam_code` ในการแสดง Modal ขอความยินยอมพิกัด (FR-04) หรือกรอกรหัสเข้าสอบก่อนเรียก Start/Resume Attempt และหาก `active_attempt_id` ไม่เป็น `null` ให้พาเข้าสู่หน้าทำข้อสอบต่อได้ทันที

---

### 2.3 `GET /me/results`
ดึงรายการผลสอบที่ส่งแล้ว (`submitted` หรือ `auto_submitted`) ของผู้ใช้ โดยซ่อน/เปิดเผยคะแนนตามนโยบาย `show_answer` ของชุดข้อสอบ

- **Query Parameters (Optional):**
  - `exams_id` (`int`, บวก) — กรองเฉพาะชุดข้อสอบ (ค่าผิดคืน `400 INVALID_ID`)
- **กฎการเปิดเผยคะแนน (`show_answer`):**
  - `after_submit`: เปิดเผยได้ทันทีเมื่อส่งข้อสอบแล้ว (`score_visible = true`)
  - `after_close`: เปิดเผยได้เมื่อชุดสอบปิด (`exam_status === 'closed'` หรือเวลาปัจจุบัน `>= close_at`)
  - `after_announce` / `never`: ซ่อนคะแนน (`score_visible = false`, ฟิลด์ `score`, `max_score`, `percent` เป็น `null`)
- **Response (`200 OK`):**
  {
    "data": {
      "results": [
        {
          "id_attempts": 45,
          "exams_id": 12,
          "exam_title": "Midterm Examination",
          "exam_kind": "midterm",
          "id_courses": 5,
          "course_code": "IT401",
          "course_name": "Web Engineering",
          "section_no": "01",
          "attempt_no": 1,
          "attempt_status": "submitted",
          "submitted_at": "2026-12-01 10:15:00",
          "show_answer": "after_submit",
          "score_visible": true,
          "visibility_reason": "after_submit",
          "score": 8.0,
          "max_score": 10.0,
          "percent": 80.0
        }
      ]
    },
    "error": null
  }

---

### 2.4 `GET /me/results/{attemptId}`
ดึงรายละเอียดผลสอบรายข้อของ `attemptId` ที่เป็นของผู้ใช้ที่ล็อกอินอยู่ (ใช้กฎ `show_answer` เดียวกัน)

- **Path Parameters:**
  - `attemptId` (`int`, บวก) — หากผิดรูปแบบคืน `400 INVALID_ID`
- **Error Responses:**
  - `403 FORBIDDEN` — `attemptId` เป็นของผู้อื่น
  - `404 ATTEMPT_NOT_FOUND` — ไม่พบข้อมูลรอบการสอบ
  - `422 ATTEMPT_NOT_SUBMITTED` — รอบสอบนี้ยังไม่ได้ส่งข้อสอบ
- **Response (`200 OK`):** คืนค่า `attempt` และ `items[]` (เมื่อ `score_visible = false` ค่า `is_correct`, `earned_score`, `explanation`, `options_with_answer` จะถูกซ่อนเป็น `null`)

---

### 2.5 `GET /announcements`
ดึงข่าวประกาศที่มี `target_role` เป็น `student`, `all` หรือ `NULL` เรียงจากใหม่ไปเก่า พร้อมไฟล์แนบ

- **Query Parameters (Optional):**
  - `limit` (`int`, `1-100`, ค่าเริ่มต้น `20`)
- **Response (`200 OK`):**
  {
    "data": {
      "announcements": [
        {
          "id_announcements": 3,
          "title": "แจ้งกำหนดการสอบ",
          "content": "รายละเอียดประกาศ...",
          "target_role": "student",
          "author_name": "ผู้ดูแลระบบทดสอบ",
          "created_at": "2026-12-01 08:00:00",
          "attachments": [
            {
              "id_announcement_attachments": 1,
              "file_name": "exam-guide.pdf",
              "file_url": "/uploads/announcements/exam-guide.pdf"
            }
          ]
        }
      ]
    },
    "error": null
  }

---

### 2.6 `GET /me/profile`
ดึงข้อมูลบัญชีผู้ใช้ บทบาท สรุปข้อมูลการศึกษาปัจจุบัน (`academic_summary`) และประวัติการลงทะเบียนหลักสูตรทั้งหมด (`enrollments[]`)

- **Response (`200 OK`):**
  {
    "data": {
      "user": {
        "id_users": 4,
        "email": "student02@buu.ac.th",
        "student_code": "66160002",
        "display_name": "นิสิตทดสอบ 02",
        "active": true,
        "roles": ["student"]
      },
      "academic_summary": {
        "program_code": "ITDI",
        "program_name": "เทคโนโลยีสารสนเทศเพื่ออุตสาหกรรมดิจิทัล",
        "version_no": 2566,
        "admission_year": 2566,
        "current_year_level": 4,
        "enrollment_status": "studying"
      },
      "enrollments": []
    },
    "error": null
  }


## 3. Export & Security Notes for Frontend
- **CSV Export (`GET /reports/exams/{id}/export?format=csv`):** ค่าที่ขึ้นต้นด้วย `=`, `+`, `-`, `@`, `\t`, `\r` จะถูกเติม `'` นำหน้าเพื่อป้องกัน CSV Formula Injection
- **Exam Session Persistence:** ระหว่างทำข้อสอบ แนะนำให้ฝั่ง Frontend ทำ Autosave คำตอบเป็นระยะและรองรับการ Resume เมื่อ `active_attempt_id` ยังเปิดอยู่และเวลาสอบยังไม่หมด 