# API Contract — ระบบจัดการคลังข้อสอบและทดสอบออนไลน์กลางของคณะ (Exam System)

เอกสารข้อตกลงรูปแบบการรับ-ส่งข้อมูลระหว่าง Backend และ Frontend สำหรับระบบ exam_system (อัปเดตล่าสุดให้สอดคล้องกับโค้ดจริงและรูปแบบ Hybrid View + JSON API)

---

## 1. ข้อกำหนดทั่วไป (General Conventions)

- **Base URL (Development):** `http://localhost/code-exam-system-starter/code-exam-system/public`
- **รูปแบบการตอบกลับแบบ Hybrid (Content Negotiation):**
  - **เรียกผ่าน JS Fetch / Postman (API):** ต้องส่ง Header `Accept: application/json` (หรือ `X-Requested-With: XMLHttpRequest`) ระบบจะตอบกลับเป็น JSON โครงสร้าง `{ data, error }` เสมอ (`Content-Type: application/json; charset=utf-8`)
  - **เปิดผ่านเบราว์เซอร์โดยตรง (Web View):** Endpoint ที่เป็นหน้าเว็บจะคืนค่าเป็น HTML View โดยอัตโนมัติ (ตรวจสอบผ่าน `Security::wantsJson()`)
- **การลบข้อมูล (Method Override):** เพื่อรองรับทั้ง HTML Form และ API การลบข้อมูลใช้ `POST` พร้อมส่ง `"_method": "DELETE"` ใน Request Body (หรือใช้ Endpoint `/delete` เฉพาะจุดที่ระบุ)
- **Timezone & Datetime Format:** ใช้เขตเวลา `Asia/Bangkok (+07:00)` รูปแบบ 24 ชั่วโมง `YYYY-MM-DD HH:MM:SS` (เช่น `2026-11-25 10:06:00`) และรูปแบบวันที่ `YYYY-MM-DD`
- **Authentication, RBAC & CSRF:**
  - ใช้ Session Cookie (HttpOnly, SameSite=Lax, Idle Timeout 30 นาที)
  - หากยังไม่ล็อกอิน ระบบจะคืน HTTP `401` (`UNAUTHORIZED`) และหากไม่มีสิทธิ์ (Permission) จะคืน HTTP `403` (`FORBIDDEN`)
  - กรณีส่งฟอร์มผ่านหน้าเว็บ (ไม่ส่ง `Accept: application/json`) ต้องแนบ `csrf_token` หรือ `_csrf`
- **Rate Limit (429):** การล็อกอินผิดพลาดซ้ำตามเกณฑ์ที่กำหนดจะคืน HTTP `429` (`TOO_MANY_ATTEMPTS`) ฝั่ง Frontend ควรแจ้งเตือนให้รอสักครู่ก่อนลองใหม่
- **ค่า Enum และคีย์ในฐานข้อมูล:** ส่งและรับเป็นภาษาอังกฤษตาม Schema ส่วนข้อความภาษาไทยให้ฝั่ง Frontend แปลงแสดงผล (UI Label)

---

## 2. รูปแบบ Response มาตรฐาน (`{ data, error }`)

ทุก Endpoint ที่เรียกด้วย `Accept: application/json` จะตอบกลับในโครงสร้าง JSON เดียวกันเสมอ

**กรณีสำเร็จ (200 OK, 201 Created)**

```json
{
  "data": {
    "id_exams": 1,
    "title": "ทดสอบชุดที่ 1",
    "status": "draft"
  },
  "error": null
}
```

**กรณีรายการข้อมูลพร้อมแบ่งหน้า (200 OK)**

```json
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
```

**กรณีเกิดข้อผิดพลาด (4xx, 5xx)**

```json
{
  "data": null,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "กรุณากรอกข้อมูลให้ครบถ้วนและถูกต้อง"
  }
}
```

---

## 3. ตัวอย่าง Request / Response ของ Endpoint หลัก

### 3.1 เข้าสู่ระบบ (`POST /login`)

รองรับทั้ง email และ student_code ในฟิลด์ `identifier` (หรือส่ง email โดยตรง)

**Request Body:**

```json
{
  "identifier": "admin@buu.ac.th",
  "password": "your-password"
}
```

**Response (200 OK):**

```json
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
```

**Response กรณีบัญชีถูกปิดใช้งาน (403 Forbidden):**

```json
{
  "data": null,
  "error": {
    "code": "ACCOUNT_INACTIVE",
    "message": "บัญชีผู้ใช้นี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ"
  }
}
```

### 3.2 สร้างชุดข้อสอบ (`POST /exams`)

**Request Body:**

```json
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
```

**Response (201 Created):**

```json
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
```

---

## 4. Password Reset API

### 4.1 `POST /forgot-password`

สร้างโทเค็นรีเซ็ตรหัสผ่าน (อายุ 30 นาที) สำหรับบัญชีที่ยังใช้งานอยู่ โดยเก็บเฉพาะ SHA-256 hash ในฐานข้อมูล

- **Request Body:** `{ "identifier": "student02@buu.ac.th" }` (รองรับทั้ง email และ student_code)
- **Response (200 OK):** คืน `{ "message": "...", "token": "<plain_token_or_null>", "expires_at": "YYYY-MM-DD HH:MM:SS" }`
- **Error Responses:** `422 VALIDATION_ERROR` (ไม่ระบุ identifier)

### 4.2 `POST /reset-password`

ตรวจสอบโทเค็น (ไม่หมดอายุและยังไม่ถูกใช้) อัปเดต `password_hash` (bcrypt) และทำเครื่องหมาย `used_at = NOW()`

- **Request Body:** `{ "token": "...", "new_password": "..." }` (รหัสผ่านใหม่ขั้นต่ำ 6 ตัวอักษร)
- **Response (200 OK):** คืน `{ "reset": true, "message": "..." }`
- **Error Responses:** `422 VALIDATION_ERROR`, `422 INVALID_TOKEN`, `422 TOKEN_ALREADY_USED`, `422 TOKEN_EXPIRED`, `403 ACCOUNT_INACTIVE`

---

## 5. Student Self-Service API (`/me/*` และ `/announcements`)

ทุก Endpoint ในหมวดนี้บังคับล็อกอินผ่าน Session (หากยังไม่ล็อกอินคืน `401 UNAUTHORIZED`) และดึงข้อมูลเฉพาะของผู้ใช้ที่ล็อกอินอยู่เท่านั้น

### 5.1 `GET /me/courses`

ดึงรายวิชาที่ผู้ใช้ลงทะเบียน จัดกลุ่มตามภาคเรียน พร้อมกลุ่มเรียนและรายชื่ออาจารย์/ผู้ช่วยสอนประจำกลุ่ม

- **Query Parameters (Optional):**
  - `academic_terms_id` (int, บวก) — กรองเฉพาะภาคเรียนที่ระบุ (ผิดรูปแบบคืน `400 INVALID_ID`)
  - `include_dropped` (`1` | `true` | `yes`) — ค่าเริ่มต้นไม่รวมวิชาที่สถานะ `dropped`

**Response (200 OK):**

```json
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
```

### 5.2 `GET /me/exams`

ดึงรายการชุดสอบที่ผู้ใช้มีสิทธิ์ (`exam_eligibilities.status = 'eligible'`) คำนวณช่วงเวลาที่มีผล (ลำดับความสำคัญ: Active Grant -> Custom Eligibility -> Exam) จำนวนครั้งที่ใช้ไป และเงื่อนไขการเข้าสอบ

- **Query Parameters (Optional):**
  - `status` — กรองตามสถานะฝั่งผู้เรียน: `open` | `upcoming` | `completed` | `closed` (ค่าอื่นคืน `422 INVALID_STATUS`)
  - `courses_id` (int, บวก) — กรองเฉพาะรายวิชา (ค่าผิดคืน `400 INVALID_ID`)

**Response (200 OK):**

```json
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
```

**คำแนะนำฝั่ง Frontend:** ใช้ `require_location_consent` และ `require_exam_code` ในการแสดง Modal ขอความยินยอมพิกัด (FR-04) หรือกรอกรหัสเข้าสอบก่อนเรียก Start/Resume Attempt และหาก `active_attempt_id` ไม่เป็น `null` ให้พาเข้าสู่หน้าทำข้อสอบต่อได้ทันที

### 5.3 `GET /me/results`

ดึงรายการผลสอบที่ส่งแล้ว (`submitted` หรือ `auto_submitted`) ของผู้ใช้ โดยซ่อน/เปิดเผยคะแนนตามนโยบาย `show_answer` ของชุดข้อสอบ

- **Query Parameters (Optional):** `exams_id` (int, บวก) — กรองเฉพาะชุดข้อสอบ (ค่าผิดคืน `400 INVALID_ID`)

**กฎการเปิดเผยคะแนน (`show_answer`):**

- `after_submit`: เปิดเผยได้ทันทีเมื่อส่งข้อสอบแล้ว (`score_visible = true`)
- `after_close`: เปิดเผยได้เมื่อชุดสอบปิด (`exam_status === 'closed'` หรือเวลาปัจจุบัน >= `close_at`)
- `after_announce` / `never`: ซ่อนคะแนน (`score_visible = false`, ฟิลด์ `score`, `max_score`, `percent` เป็น `null`)

**Response (200 OK):**

```json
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
```

### 5.4 `GET /me/results/{attemptId}`

ดึงรายละเอียดผลสอบรายข้อของ `attemptId` ที่เป็นของผู้ใช้ที่ล็อกอินอยู่ (ใช้กฎ `show_answer` เดียวกัน)

- **Path Parameters:** `attemptId` (int, บวก) — ผิดรูปแบบคืน `400 INVALID_ID`
- **Error Responses:** `403 FORBIDDEN` (ของผู้อื่น), `404 ATTEMPT_NOT_FOUND`, `422 ATTEMPT_NOT_SUBMITTED`
- **Response (200 OK):** คืนค่า attempt และ `items[]` (เมื่อ `score_visible = false` ค่า `is_correct`, `earned_score`, `explanation`, `options_with_answer` จะถูกซ่อนเป็น `null`)

### 5.5 `GET /announcements`

ดึงข่าวประกาศที่มี `target_role` เป็น `student`, `all` หรือ `NULL` เรียงจากใหม่ไปเก่า พร้อมไฟล์แนบ

- **Query Parameters (Optional):** `limit` (int, 1-100, ค่าเริ่มต้น 20)

**Response (200 OK):**

```json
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
```

### 5.6 `GET /me/profile`

ดึงข้อมูลบัญชีผู้ใช้ บทบาท สรุปข้อมูลการศึกษาปัจจุบัน (`academic_summary`) และประวัติการลงทะเบียนหลักสูตรทั้งหมด (`enrollments[]`)

**Response (200 OK):**

```json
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
```

### 5.7 คำร้องขอสอบซ่อมฝั่งนิสิต (Exam Make-Up Requests — Student)

| Method & Endpoint | คำอธิบาย | Parameters / Body | สถานะและ Error สำคัญ |
| --- | --- | --- | --- |
| `GET /me/make-up-requests` | รายการคำร้องขอสอบซ่อมของนิสิตที่ล็อกอินอยู่ | Query: `exams_id` (int, บวก) | 200, 400 `INVALID_ID` |
| `POST /me/make-up-requests` | ยื่นคำร้องขอสอบซ่อม | Body: `exam_eligibilities_id` หรือ `exams_id`, `requested_format` (`same`\|`child`), `requested_child_exam_id` (จำเป็นเมื่อ `child`), `request_reason`, `evidence_file` | 201, 404 `ELIGIBILITY_NOT_FOUND`, 409 `PENDING_REQUEST_EXISTS`, 422 `CHILD_EXAM_REQUIRED` |
| `POST /me/make-up-requests/{id}/cancel` | ยกเลิกคำร้องของตนเองเฉพาะที่ยังเป็น `pending` | Path: `id` | 200, 403 `FORBIDDEN`, 404 `REQUEST_NOT_FOUND`, 422 `INVALID_STATUS_TRANSITION` |

---

## 6. Course & Question Learning Outcomes API

| Method & Endpoint | สิทธิ์ที่ต้องใช้ | คำอธิบาย | Parameters / Body | สถานะและ Error สำคัญ |
| --- | --- | --- | --- | --- |
| `GET /courses/{id}/learning-outcomes` | `course.view` | รายการผลการเรียนรู้ของรายวิชา พร้อมจำนวนข้อสอบที่ผูกไว้ | Path: `id` (courses_id), Query: `q` | 200, 400 `INVALID_ID`, 404 `COURSE_NOT_FOUND` |
| `POST /courses/{id}/learning-outcomes` | `course.manage` | สร้างผลการเรียนรู้ใหม่ในรายวิชา | Path: `id`, Body: `code`* (1–20), `description`* | 201, 404 `COURSE_NOT_FOUND`, 409 `DUPLICATE_LO_CODE`, 422 `VALIDATION_ERROR` |
| `POST /learning-outcomes/{id}` | `course.manage` | แก้ไขผลการเรียนรู้ | Path: `id`, Body: `code`, `description` | 200, 404 `LEARNING_OUTCOME_NOT_FOUND`, 409 `DUPLICATE_LO_CODE` |
| `POST /learning-outcomes/{id}/delete` | `course.manage` | ลบผลการเรียนรู้ | Path: `id` | 200 (`{ deleted_id }`), 404 `LEARNING_OUTCOME_NOT_FOUND` |
| `GET /questions/{id}/versions/{versionId}/learning-outcomes` | `course.view` | รายการผลการเรียนรู้ที่ผูกกับเวอร์ชันข้อสอบ | Path: `id`, `versionId` | 200, 400 `INVALID_ID`, 404 `QUESTION_VERSION_NOT_FOUND` |
| `POST /questions/{id}/versions/{versionId}/learning-outcomes` | `question.manage` | ซิงก์ผลการเรียนรู้กับเวอร์ชันข้อสอบ (ต้องเป็น LO ของรายวิชาเดียวกัน) | Path: `id`, `versionId`, Body: `learning_outcome_ids`* (int[]) | 200, 404 `QUESTION_VERSION_NOT_FOUND`, 422 `INVALID_LEARNING_OUTCOME`, 422 `COURSE_REQUIRED_FOR_LO` |

---

## 7. Exam Control & Make-Up Review API (Staff / Admin)

### 7.1 ควบคุมห้องสอบระหว่างดำเนินการ (Exam Control Events — FR-14, ต้องมีสิทธิ์ `exam.manage`)

| Method & Endpoint | คำอธิบาย | Parameters / Body | สถานะและ Error สำคัญ |
| --- | --- | --- | --- |
| `GET /exams/{id}/control-events` | ประวัติเหตุการณ์ควบคุมห้องสอบของชุดข้อสอบ | Path: `id` (exams_id), Query: `sections_id`, `event_type`, `limit` (1–200) | 200, 400 `INVALID_ID`, 422 `INVALID_EVENT_TYPE` |
| `POST /exams/{id}/control-events` | สั่งควบคุม Attempt ที่กำลังสอบ (`in_progress`) และบันทึกเหตุการณ์ | Path: `id`, Body: `event_type`* (`force_exit`\|`pause`\|`resume`\|`extend_time`\|`close_early`), `reason`* (1–255), `minutes` (จำเป็นสำหรับ `extend_time`, 1–600), `sections_id`, `attempt_ids` (int[]) | 201 (`{ control_event, affected_attempt_ids }`), 404 `EXAM_NOT_FOUND`, 422 `INVALID_EVENT_TYPE`, 422 `VALIDATION_ERROR` |

### 7.2 พิจารณาคำร้องขอสอบซ่อม (Make-Up Requests Review, ต้องมีสิทธิ์ `exam.manage`)

| Method & Endpoint | คำอธิบาย | Parameters / Body | สถานะและ Error สำคัญ |
| --- | --- | --- | --- |
| `GET /exams/{id}/make-up-requests` | รายการคำร้องขอสอบซ่อมของชุดข้อสอบ | Path: `id` (exams_id), Query: `status` (`pending`\|`approved`\|`rejected`\|`cancelled`) | 200, 400 `INVALID_ID`, 422 `INVALID_STATUS` |
| `POST /make-up-requests/{id}/review` | อนุมัติหรือปฏิเสธคำร้อง (เมื่อ `approved` จะสร้าง Grant ใน `exam_eligibility_grants` อัตโนมัติ) | Path: `id`, Body: `decision`* (`approved`\|`rejected`), `review_note`, `grant_type` (`make_up`\|`normal`\|`late`\|`legacy`), `open_at`, `close_at`, `max_attempts`, `grace_period_min`, `reason` | 200, 404 `REQUEST_NOT_FOUND`, 422 `REQUEST_ALREADY_REVIEWED`, 422 `INVALID_DECISION` |

---

## 8. Import API (`/api/import/*`)

รองรับไฟล์ `.csv` และ `.xlsx` (ขนาดสูงสุด 5 MB ต่อไฟล์) และรองรับพารามิเตอร์ `dry_run=1` เพื่อตรวจสอบข้อมูล (`valid_count`, `skipped_count`, `error_count`) ก่อนนำเข้าจริง

| Method & Endpoint | สิทธิ์ที่ต้องใช้ | คำอธิบาย | Parameters / Form Data | สถานะและ Error สำคัญ |
| --- | --- | --- | --- | --- |
| `GET /api/import/courses/template` | `course.manage` | ดาวน์โหลดไฟล์ตัวอย่าง .csv สำหรับนำเข้ารายวิชา | — | 200 (`text/csv`) |
| `POST /api/import/courses` | `course.manage` | นำเข้ารายวิชา (สร้างกลุ่มวิชาใหม่จาก `course_group_name` ได้ถ้ายังไม่มี) | Form-Data: `file`* (.csv/.xlsx), `dry_run` (1\|0), `course_groups_id` | 200 (dry_run) / 201 (imported), 404 `COURSE_GROUP_NOT_FOUND`, 422 `FILE_REQUIRED`, 422 `UNSUPPORTED_FILE_TYPE` |
| `GET /api/import/students/template` | `user.manage` | ดาวน์โหลดไฟล์ตัวอย่าง .csv สำหรับนำเข้านิสิต | — | 200 (`text/csv`) |
| `POST /api/import/students` | `user.manage` | นำเข้านิสิต ผูกบทบาท `student` และลงทะเบียนรุ่นหลักสูตร (ถ้ามี) | Form-Data: `file`* (.csv/.xlsx), `dry_run` (1\|0), `program_versions_id`, `admission_year` | 200 (dry_run) / 201 (imported), 404 `PROGRAM_VERSION_NOT_FOUND`, 422 `FILE_REQUIRED`, 422 `FILE_TOO_LARGE` |

---

## 9. Admin API (`/api/admin/*`)

API ฝั่งแอดมินทั้งหมดใช้ Prefix `/api/admin/` เพื่อไม่ให้ชนกับเส้นทางหน้าเว็บ (`/admin/*`) ใน PageController และบังคับตรวจสิทธิ์ (RBAC) ทุกเส้นทาง หากไม่มีสิทธิ์จะคืน `403 FORBIDDEN`

### 9.1 ชุดจัดการผู้ใช้ บทบาท และสิทธิ์ (ต้องมีสิทธิ์ `user.manage`)

| Method & Endpoint | คำอธิบาย | Parameters / Body | สถานะและ Error สำคัญ |
| --- | --- | --- | --- |
| `GET /api/admin/users` | รายชื่อผู้ใช้ทั้งหมด (ไม่คืน `password_hash`) | Query: `q`, `role`, `active` (0\|1), `limit` (1–200), `offset` | 200, 422 `VALIDATION_ERROR` |
| `POST /api/admin/users` | สร้างผู้ใช้ใหม่พร้อมผูกบทบาท | Body: `email`, `display_name`, `password`* (>=6), `student_code` (ตัวเลข 8 หลัก), `active` (bool), `role_ids` (int[]) | 201, 409 `DUPLICATE_USER`, 422 `INVALID_ROLE_ID` |
| `POST /api/admin/users/{id}` | แก้ไขข้อมูลผู้ใช้ (และเปลี่ยนรหัสผ่านถ้าส่ง `password`) | Body: `email`, `display_name`, `student_code`, `active`, `password` | 200, 404 `USER_NOT_FOUND`, 409 `DUPLICATE_USER`, 422 `CANNOT_DEACTIVATE_SELF` |
| `POST /api/admin/users/{id}/toggle-active` | สลับสถานะเปิด/ปิดการใช้งานบัญชี | — | 200, 404 `USER_NOT_FOUND`, 422 `CANNOT_DEACTIVATE_SELF` |
| `POST /api/admin/users/{id}/delete` | ลบผู้ใช้แบบ Soft Delete (`deleted_at = NOW()`, `active = 0`) | — | 200 (`{ deleted_id }`), 404 `USER_NOT_FOUND`, 422 `CANNOT_DELETE_SELF` |
| `POST /api/admin/users/{id}/roles` | ซิงก์บทบาททั้งหมดของผู้ใช้ | Body: `role_ids`* (int[]) | 200, 404 `USER_NOT_FOUND`, 422 `CANNOT_REMOVE_OWN_ADMIN_ROLE` |
| `GET /api/admin/roles` | รายการบทบาททั้งหมด พร้อม `permissions[]` และ `user_count` | — | 200 |
| `GET /api/admin/permissions` | รายการสิทธิ์ (Permissions) ทั้งหมดในระบบ | — | 200 |
| `POST /api/admin/roles/{id}/permissions` | ซิงก์สิทธิ์ของบทบาท | Body: `permission_ids`* (int[]) | 200, 404 `ROLE_NOT_FOUND`, 422 `INVALID_PERMISSION_ID`, 422 `CANNOT_REMOVE_ADMIN_USER_MANAGE` |

**ตัวอย่าง Response `GET /api/admin/users` (200 OK):**

```json
{
  "data": {
    "users": [
      {
        "id_users": 4,
        "email": "student02@buu.ac.th",
        "student_code": "66160002",
        "display_name": "นิสิตทดสอบ 02",
        "active": true,
        "roles": [
          { "id_roles": 4, "name": "student" }
        ],
        "created_at": "2026-11-01 09:00:00",
        "updated_at": "2026-11-01 09:00:00"
      }
    ]
  },
  "error": null
}
```

### 9.2 ชุดจัดการข่าวประกาศ (ต้องมีสิทธิ์ `system.settings`)

| Method & Endpoint | คำอธิบาย | Parameters / Body | สถานะและ Error สำคัญ |
| --- | --- | --- | --- |
| `GET /api/admin/announcements` | ดูข่าวประกาศทุก `target_role` พร้อมไฟล์แนบ | Query: `target_role` (`student`\|`teacher`\|`all`\|`admin`), `q`, `limit` (1–200), `offset` | 200, 422 `INVALID_TARGET_ROLE` |
| `GET /api/admin/announcements/{id}` | ดูรายละเอียดข่าวประกาศรายรายการ | Path: `id` | 200, 400 `INVALID_ID`, 404 `ANNOUNCEMENT_NOT_FOUND` |
| `POST /api/admin/announcements` | สร้างข่าวประกาศใหม่พร้อมไฟล์แนบ | Body: `title`* (1–255), `content`*, `target_role` (ค่าเริ่มต้น `all`), `attachments` (`[{ file_name, file_url }]`) | 201, 422 `INVALID_TARGET_ROLE`, 422 `INVALID_FILE_URL` |
| `POST /api/admin/announcements/{id}` | แก้ไขข่าวประกาศและซิงก์ไฟล์แนบ (รองรับ `_method=DELETE`) | Body: `title`, `content`, `target_role`, `attachments` (ส่งมาเมื่อต้องการแทนที่รายการเดิม) | 200, 404 `ANNOUNCEMENT_NOT_FOUND`, 422 `INVALID_FILE_URL` |
| `POST /api/admin/announcements/{id}/delete` | ลบข่าวประกาศและไฟล์แนบทั้งหมด | Path: `id` | 200 (`{ deleted_id }`), 404 `ANNOUNCEMENT_NOT_FOUND` |

**เงื่อนไขความปลอดภัย `file_url`:** อนุญาตเฉพาะ `http://`, `https://` หรือ relative path ภายในที่ขึ้นต้นด้วย `/` เท่านั้น ห้ามมี `..`, `//` หรือ `javascript:` (ความยาวไม่เกิน 255 ตัวอักษร) หากผิดเงื่อนไขจะคืน `422 INVALID_FILE_URL`

### 9.3 ชุดทะเบียนนิสิตและการเลื่อนชั้นปี (ต้องมีสิทธิ์ `user.manage`)

| Method & Endpoint | คำอธิบาย | Parameters / Body | สถานะและ Error สำคัญ |
| --- | --- | --- | --- |
| `GET /api/admin/students` | รายชื่อนิสิตพร้อมข้อมูลหลักสูตรและชั้นปีล่าสุด | Query: `q`, `program_versions_id`, `year_level` (1–8), `status` (`studying`\|`suspended`\|`resigned`\|`graduated`\|`dismissed`), `limit`, `offset` | 200, 400 `INVALID_ID`, 422 `INVALID_STATUS` |
| `GET /api/admin/students/{id}` | ข้อมูลนิสิต + `enrollments[]` + `year_level_histories[]` | Path: `id` (users_id) | 200, 400 `INVALID_ID`, 404 `USER_NOT_FOUND` |
| `POST /api/admin/students/{id}/enrollments` | ลงทะเบียนนิสิตเข้าสู่รุ่นหลักสูตร | Body: `program_versions_id`, `admission_year` (>=2500), `current_year_level` (1–8), `status`, `started_at` (YYYY-MM-DD), `graduated_at` | 201, 404 `PROGRAM_VERSION_NOT_FOUND`, 409 `DUPLICATE_ACTIVE_ENROLLMENT`, 422 `INVALID_DATES` |
| `POST /api/admin/enrollments/{id}` | แก้ไขการลงทะเบียน / ปรับชั้นปีรายบุคคล (บันทึกประวัติอัตโนมัติ) | Body: `admission_year`, `current_year_level`, `status`, `started_at`, `graduated_at`, `academic_terms_id` (จำเป็นเมื่อเปลี่ยนชั้นปี), `reason` | 200, 404 `ENROLLMENT_NOT_FOUND`, 422 `ACADEMIC_TERM_REQUIRED` |
| `POST /api/admin/students/promote` | เลื่อนชั้นปีแบบกลุ่ม (สร้าง Batch + บันทึก History ทุกราย) | Body: `program_versions_id`, `academic_terms_id`, `from_year_level`* (1–7), `to_year_level`* (2–8 และ > from), `note`, `enrollment_ids` (เลือกเฉพาะบางคนได้) | 201, 404, 422 `NO_ELIGIBLE_STUDENTS` |
| `GET /api/admin/students/promotion-batches` | ประวัติรอบการเลื่อนชั้นปีแบบกลุ่ม | Query: `limit` (1–100, ค่าเริ่มต้น 30) | 200 |

**ตัวอย่าง Response `POST /api/admin/students/promote` (201 Created):**

```json
{
  "data": {
    "batch": {
      "id_student_promotion_batches": 1,
      "program_versions_id": 1,
      "program_code": "ITDI",
      "version_no": 2566,
      "academic_terms_id": 1,
      "term_label": "1/2569",
      "from_year_level": 2,
      "to_year_level": 3,
      "affected_count": 1,
      "note": "เลื่อนชั้นปีประจำปีการศึกษา 2569",
      "promoted_by": 2,
      "promoted_by_name": "ผู้ดูแลระบบทดสอบ",
      "promoted_at": "2026-12-01 13:50:00"
    },
    "promoted_enrollment_ids": [6]
  },
  "error": null
}
```

### 9.4 ชุดประวัติการเข้าสู่ระบบและเฝ้าระวัง Rate Limit (ต้องมีสิทธิ์ `system.settings`)

| Method & Endpoint | คำอธิบาย | Parameters | สถานะและ Error สำคัญ |
| --- | --- | --- | --- |
| `GET /api/admin/login-logs` | รายการประวัติการล็อกอินทั้งหมดพร้อมจำนวนรวม (`total`) | Query: `q` (ค้นหา identifier/IP/เหตุผล/ชื่อ), `is_success` (0\|1), `login_method` (`password`\|`google`), `users_id`, `date_from` (YYYY-MM-DD), `date_to` (YYYY-MM-DD), `limit` (1–200), `offset` | 200, 400 `INVALID_ID`, 422 `INVALID_LOGIN_METHOD`, 422 `INVALID_DATE`, 422 `INVALID_DATE_RANGE` |
| `GET /api/admin/login-logs/summary` | สรุปภาพรวมการล็อกอินและบัญชี/IP ที่ผิดพลาดถึงเกณฑ์ Rate Limit | Query: `window_min` (1–10080, ค่าเริ่มต้น 15), `threshold` (1–100, ค่าเริ่มต้น 5) | 200, 422 `VALIDATION_ERROR` |

**ตัวอย่าง Response `GET /api/admin/login-logs/summary` (200 OK):**

```json
{
  "data": {
    "window_minutes": 15,
    "failed_threshold": 5,
    "overview": {
      "total_attempts": 18,
      "success_count": 11,
      "failed_count": 7,
      "unique_failed_identifiers": 2,
      "unique_failed_ips": 1
    },
    "flagged_identifiers": [
      {
        "identifier": "someone@buu.ac.th",
        "failed_attempts": 5,
        "distinct_ips": 1,
        "last_attempt_at": "2026-12-01 14:00:12"
      }
    ],
    "flagged_ips": [
      {
        "ip_address": "127.0.0.1",
        "failed_attempts": 7,
        "distinct_identifiers": 2,
        "last_attempt_at": "2026-12-01 14:00:12"
      }
    ],
    "failure_reasons": [
      { "failure_reason": "invalid_credentials", "count": 7 }
    ]
  },
  "error": null
}
```

---

## 10. หมายเหตุด้านความปลอดภัยและการส่งออกข้อมูล (Export & Security Notes)

- **CSV Export (`GET /reports/exams/{id}/export?format=csv`):** ค่าที่ขึ้นต้นด้วย `=`, `+`, `-`, `@`, `\t`, `\r` จะถูกเติม `'` นำหน้าเพื่อป้องกัน CSV Formula Injection
- **Exam Session Persistence:** ระหว่างทำข้อสอบ แนะนำให้ฝั่ง Frontend ทำ Autosave คำตอบเป็นระยะและรองรับการ Resume เมื่อ `active_attempt_id` ยังเปิดอยู่และเวลาสอบยังไม่หมด
- **URL Validation (Learning Content & Announcements):** ฟิลด์ `source_url` และ `file_url` ยอมรับเฉพาะ `http://`, `https://` หรือ relative path ที่ปลอดภัย (ขึ้นต้นด้วย `/` และไม่มี `..` หรือ `//`) เพื่อป้องกัน Stored XSS และ Path Traversal
