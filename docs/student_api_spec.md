# สเปก API ฝั่งนิสิต (Student Self-Service API)

> **สถานะ (1 ธ.ค. 2569):** backend ทำครบ 6 endpoint แล้วใน PR #18 (`MeController` / `MeModel`) รูปแบบ JSON จริงต่างจากร่างด้านล่างบางจุด หน้าจอแปลงให้แล้วที่ `public/assets/js/student.js` (ส่วน "แปลงข้อมูลจาก backend")
>
> | Endpoint | รูปแบบจริงที่ต่างจากร่าง |
> |---|---|
> | `/me/courses` | จัดกลุ่มเป็น `terms[].courses[]`, ใช้ `id_course_offerings`, `id_courses`, `id_sections`, สถานะภาคอยู่ที่ `terms[].status`, ไม่มี `exam_count` |
> | `/me/exams` | `exam_status` แทน `status`, ค่าเงื่อนไขเป็น boolean, มี `courses_id` แต่ไม่มี `course_offerings_id` และ `total_questions`, มี `student_status` (open/upcoming/completed/closed) |
> | `/me/results` | `exam_kind`, `score` (แทน `total_score`), `id_courses`, `visibility_reason`, ไม่มี `answers_visible` / `pass_percent` / `pending_manual` (หน้าจอใช้ `pass_percent` จาก `/me/courses`) |
> | `/me/results/{id}` | หัวอยู่ที่ `attempt`, รายข้อใช้ `question_type`, `question_text`, `question_max_score`, `earned_score`, `options_with_answer`, `is_correct` เป็น boolean |
> | `/announcements` | `author_name` แทน `created_by_name` |
> | `/me/profile` | `academic_summary` (+ `enrollments[]`) แทน `enrollment`, ใช้ `version_no`, `enrollment_status` |
>
> ที่ยังอยากได้เพิ่ม: `title` ของชุดสอบใน `GET /exams/{id}/attempts/active` (หน้าทำข้อสอบตอนนี้ดึงชื่อจาก `/me/exams` แทน), `pending_manual` ใน `/me/results`

เอกสารนี้ระบุ endpoint ที่หน้าจอฝั่งนิสิตเรียกใช้ หน้าจอทำเสร็จและเรียก endpoint ตามนี้แล้ว เมื่อ backend เปิดใช้ ข้อมูลจะแสดงทันทีโดยไม่ต้องแก้หน้าจอ

## ข้อกำหนดร่วม

- ทุก endpoint เป็น `GET` อ่านข้อมูลของ **ผู้ใช้ที่เข้าสู่ระบบอยู่เท่านั้น** (`$_SESSION['user']['id_users']`) ห้ามรับ `user_id` จาก request
- สิทธิ์: บทบาท `student` (เช่น permission `attempt.view_own`) ผู้ใช้ไม่ได้เข้าสู่ระบบ → `401 UNAUTHORIZED`, ไม่มีสิทธิ์ → `403 FORBIDDEN`
- รูปแบบตอบกลับ `{ data, error }` และวันเวลา `YYYY-MM-DD HH:MM:SS` (Asia/Bangkok) ตาม `api_contract.md`
- ทุก response ใส่ `server_time` เพื่อให้หน้าจอคำนวณสถานะเวลาตามนาฬิกาเซิร์ฟเวอร์
- ค่าที่ไม่มีให้ส่ง `null` ไม่ต้องตัด key ออก

| # | Endpoint | หน้าจอที่ใช้ |
|---|---|---|
| 1 | `GET /me/courses` | รายวิชาของฉัน, หน้าหลัก |
| 2 | `GET /me/exams` | การสอบของฉัน, หน้าหลัก (สอบได้ตอนนี้ / กำลังจะเปิด) |
| 3 | `GET /me/results` | ผลการสอบ, หน้าหลัก (ผลสอบล่าสุด) |
| 4 | `GET /me/results/{attemptId}` | ผลการสอบ (ดูรายข้อ) |
| 5 | `GET /announcements` | ข่าวประชาสัมพันธ์, หน้าหลัก (ประกาศจากคณะ) |
| 6 | `GET /me/profile` | โปรไฟล์ (ข้อมูลการศึกษา) |

---

## 1. `GET /me/courses`

รายวิชาที่นิสิตลงทะเบียน จาก `course_members` (ทุกสถานะ) join `course_offerings`, `courses`, `academic_terms`, `sections`, `section_staff` (อาจารย์ของกลุ่ม)

```json
{
  "data": {
    "server_time": "2026-12-01 10:30:00",
    "courses": [
      {
        "id_course_members": 3,
        "course_offerings_id": 2,
        "courses_id": 2,
        "course_code": "100113",
        "course_name": "การพยาบาลผู้ใหญ่ 1",
        "academic_terms_id": 1,
        "academic_year": 2569,
        "term_no": 1,
        "term_status": "active",
        "sections_id": 2,
        "section_no": "01",
        "enrollment_status": "enrolled",
        "enrolled_at": "2026-06-01 09:00:00",
        "instructors": [ { "display_name": "อ.ดร.สมใจ ใจดี", "staff_role": "instructor" } ],
        "exam_count": 3
      }
    ]
  },
  "error": null
}
```

- `enrollment_status`: `enrolled` | `dropped` | `completed` (ตาม enum ของ `course_members`)
- `term_status`: ค่าจาก `academic_terms.status` หน้าจอใช้ `active` เป็นภาคปัจจุบัน
- `exam_count`: จำนวนชุดสอบที่ `published`/`closed` ของ offering นี้ที่นิสิตมีสิทธิ์ (ไม่บังคับ ส่ง `null` ได้)
- เรียงภาคล่าสุดก่อน แล้วตามรหัสวิชา

## 2. `GET /me/exams`

ชุดสอบที่นิสิตมีสิทธิ์ (`exam_eligibilities.status = 'eligible'`) เฉพาะชุดที่ `published` หรือ `closed` ไม่รวม `draft` / ถูกลบ

```json
{
  "data": {
    "server_time": "2026-12-01 10:30:00",
    "exams": [
      {
        "id_exams": 11,
        "title": "สอบย่อย บทที่ 1–4",
        "kind": "quiz",
        "status": "published",
        "course_offerings_id": 2,
        "course_code": "100113",
        "course_name": "การพยาบาลผู้ใหญ่ 1",
        "section_no": "01",
        "open_at": "2026-12-01 09:00:00",
        "close_at": "2026-12-01 12:00:00",
        "duration_min": 60,
        "total_questions": 13,
        "max_attempts": 1,
        "attempts_used": 0,
        "require_exam_code": 1,
        "require_location_consent": 0,
        "active_attempt_id": null,
        "last_submitted_at": null,
        "grant": null
      }
    ]
  },
  "error": null
}
```

- ช่วงเวลา (`open_at`, `close_at`, `max_attempts`) ให้ใช้ค่าของ **grant ที่ active ของนิสิตคนนี้** ถ้ามี (สอบซ่อม/สอบช้า) แทนค่าของชุดสอบ และใส่ข้อมูล grant ใน `grant`: `{ "grant_type": "make_up", "reason": "..." }` (ไม่มี → `null`)
- `course_offerings_id`: ใช้จับคู่กับ `/me/courses` เพื่อกรองการสอบตามรายวิชาที่ลงทะเบียน (หน้าการสอบของฉันและลิงก์ "ดูการสอบ" จากหน้ารายวิชา)
- `attempts_used`: จำนวน attempts ที่ `submitted` แล้วของชุดนี้
- `active_attempt_id`: id ของ attempt สถานะ `in_progress` (ไม่มี → `null`)
- หน้าจอคำนวณสถานะเองจาก `server_time`:
  - `in_progress` = มี `active_attempt_id`
  - `open` = อยู่ในช่วงเวลา, `status = published` และ `attempts_used < max_attempts`
  - `upcoming` = ยังไม่ถึง `open_at`
  - `done` = ส่งแล้วอย่างน้อย 1 ครั้งและสอบต่อไม่ได้
  - `missed` = เลยเวลาแล้วแต่ไม่เคยส่ง

## 3. `GET /me/results`

ผลสอบของ attempts ที่ `submitted` แล้ว **ต้องเคารพ `exams.show_answer`** ไม่ส่งคะแนนก่อนถึงเวลาที่อาจารย์กำหนด

```json
{
  "data": {
    "server_time": "2026-12-01 10:30:00",
    "results": [
      {
        "id_attempts": 7,
        "exams_id": 11,
        "course_offerings_id": 2,
        "exam_title": "สอบย่อย บทที่ 1–4",
        "kind": "quiz",
        "course_code": "100113",
        "course_name": "การพยาบาลผู้ใหญ่ 1",
        "attempt_no": 1,
        "submitted_at": "2026-11-30 15:39:08",
        "show_answer": "after_close",
        "score_visible": true,
        "answers_visible": true,
        "total_score": 14,
        "max_score": 21,
        "percent": 66.67,
        "pass_percent": 60,
        "pending_manual": false,
        "release_note": null
      }
    ]
  },
  "error": null
}
```

- `score_visible`: เห็นคะแนนรวมได้หรือยัง ถ้า `false` ให้ `total_score`, `percent` เป็น `null` และใส่ `release_note` เช่น `"ประกาศผลหลังปิดการสอบ 1 ธ.ค. 12:00"`
- `answers_visible`: ดูรายข้อและเฉลยได้หรือยัง กฎตาม `show_answer`:
  - `never` → `false` ตลอด
  - `after_submit` → `true` หลังส่ง
  - `after_close` → `true` เมื่อ `server_time > close_at`
  - `after_announce` → `true` เมื่ออาจารย์ประกาศผล
- `pending_manual`: มีข้ออัตนัยที่ยังไม่ได้ตรวจ คะแนนรวมยังไม่สุดท้าย
- `pass_percent`: จาก `course_offerings.pass_percent` (ไม่มี → `null`)
- เรียงส่งล่าสุดก่อน

## 4. `GET /me/results/{attemptId}`

ผลรายข้อของ attempt ของตัวเอง ใช้กฎ `answers_visible` เดียวกับข้อ 3 ถ้ายังไม่ถึงเวลา → `403 ANSWERS_NOT_RELEASED`, ไม่ใช่ attempt ของตัวเอง → `404 ATTEMPT_NOT_FOUND`

```json
{
  "data": {
    "result": { "...": "เหมือน 1 แถวใน /me/results" },
    "items": [
      {
        "sort_order": 1,
        "type": "multiple_choice",
        "text": "ข้อใดเป็นอาการแสดงระยะแรกของภาวะพร่องออกซิเจน",
        "score": 1,
        "earned": 1,
        "is_correct": 1,
        "answer_text": null,
        "selected_option_ids": [12],
        "options": [
          { "id_question_options": 11, "label": "ก", "text": "ซึม สับสน", "is_correct": 0 },
          { "id_question_options": 12, "label": "ข", "text": "กระสับกระส่าย หายใจเร็ว ชีพจรเร็ว", "is_correct": 1 }
        ],
        "explanation": "ระยะแรกร่างกายชดเชย...",
        "feedback": null
      }
    ]
  },
  "error": null
}
```

- ใช้ข้อความและตัวเลือกของ **ฉบับที่นิสิตทำจริง** (`attempt_answers.question_version_id`)
- ข้อที่ไม่ได้ตอบ: `earned = 0`, `answer_text = null`, `selected_option_ids = []`
- อัตนัยที่ยังไม่ตรวจ: `earned = null`, `is_correct = null`
- `feedback`: ความเห็นผู้ตรวจ (ไม่มี → `null`)

> ปัญหาที่พบใน API ปัจจุบัน: `GET /attempts/{id}` ของ attempt ที่ส่งแล้วคืน `is_correct` และ `score` รายข้อเสมอ โดยไม่สน `show_answer` ควรปิดไว้เมื่อใช้ endpoint นี้แทน

## 5. `GET /announcements`

ประกาศที่ `target_role` ตรงกับบทบาทผู้ใช้ หรือ `all` เรียงใหม่ก่อน

```json
{
  "data": {
    "announcements": [
      {
        "id_announcements": 4,
        "title": "ตารางสอบกลางภาค 1/2569",
        "content": "ข้อความเต็มของประกาศ",
        "target_role": "student",
        "created_at": "2026-11-10 09:00:00",
        "created_by_name": "งานวิชาการ คณะพยาบาลศาสตร์",
        "attachments": [ { "file_name": "ตารางสอบ.pdf", "file_url": "/uploads/announcements/xxx.pdf" } ]
      }
    ]
  },
  "error": null
}
```

- `content` เป็นข้อความธรรมดา หน้าจอแสดงแบบ `textContent` (ไม่ render HTML)
- อาจารย์และเจ้าหน้าที่เรียก endpoint เดียวกันได้ ได้รายการตามบทบาทของตัวเอง

## 6. `GET /me/profile`

```json
{
  "data": {
    "enrollment": {
      "program_code": "BNS",
      "program_name": "พยาบาลศาสตรบัณฑิต",
      "program_version_no": 2,
      "admission_year": 2566,
      "current_year_level": 3,
      "status": "studying",
      "started_at": "2023-06-01"
    }
  },
  "error": null
}
```

- จาก `student_program_enrollments` ที่ล่าสุด join `program_versions`, `programs` ไม่มี → `"enrollment": null`
- `status`: `studying` | `suspended` | `resigned` | `graduated` | `dismissed`
