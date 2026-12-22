# สเปก API ฝั่งนิสิต (Student Self-Service API)

> **สถานะเอกสาร:** อัปเดตล่าสุด ณ 22 ธันวาคม 2026 (Schema v6+ / Backend ข้อ 1–13)
> เอกสารนี้ระบุ endpoint ทั้งหมดที่หน้าจอฝั่งนิสิตเรียกใช้ รวมถึง endpoint ใหม่ที่เพิ่มเข้ามา (`progress`, `notifications`, `password`, `avatar`) และการรองรับ `raw_score` / `score_cap_policy` ในรอบสอบซ่อม

## ข้อกำหนดร่วม

- ทุก endpoint อ่านหรือแก้ไขข้อมูลของ **ผู้ใช้ที่เข้าสู่ระบบอยู่เท่านั้น** (`$_SESSION['user']['id_users']`) ห้ามรับ `user_id` จาก request
- สิทธิ์: บทบาท `student` (เช่น permission `attempt.view_own`) ผู้ใช้ไม่ได้เข้าสู่ระบบ → `401 UNAUTHORIZED`, ไม่มีสิทธิ์ → `403 FORBIDDEN`
- รูปแบบตอบกลับ `{ "data": ..., "error": null }` เมื่อสำเร็จ และ `{ "data": null, "error": { "code": "...", "message": "..." } }` เมื่อผิดพลาด
- วันเวลา `YYYY-MM-DD HH:MM:SS` (Asia/Bangkok) ตาม `api_contract_updated.md`
- ทุก response หลักควรใส่ `server_time` เพื่อให้หน้าจอคำนวณสถานะเวลาตามนาฬิกาเซิร์ฟเวอร์

| # | Method & Endpoint | หน้าที่ / หน้าจอที่ใช้ |
|---|---|---|
| 1 | `GET /me/courses` | รายวิชาของฉัน, หน้าหลัก |
| 2 | `GET /me/exams` | การสอบของฉัน, หน้าหลัก (สอบได้ตอนนี้ / กำลังจะเปิด) |
| 3 | `GET /me/results` | ผลการสอบ, หน้าหลัก (ผลสอบล่าสุด) |
| 4 | `GET /me/results/{attemptId}` | ผลการสอบ (ดูรายข้อ) |
| 5 | `GET /announcements` | ข่าวประชาสัมพันธ์, หน้าหลัก (ประกาศจากคณะ) |
| 6 | `GET /me/profile` | โปรไฟล์ (ข้อมูลการศึกษา) |
| 7 | `GET /me/progress` | แถบความก้าวหน้าการเรียนและชั้นปีอัตโนมัติ |
| 8 | `GET /me/notifications` | รายการแจ้งเตือนภายในระบบ |
| 9 | `POST /me/notifications/{id}/read` | ทำเครื่องหมายว่าอ่านแจ้งเตือนแล้ว (รายรายการ) |
| 10 | `POST /me/notifications/read-all` | ทำเครื่องหมายว่าอ่านแจ้งเตือนทั้งหมดแล้ว |
| 11 | `POST /me/password` | เปลี่ยนรหัสผ่านของตนเอง |
| 12 | `POST /me/avatar` | อัปโหลดรูปโปรไฟล์ |
| 13 | `POST /me/avatar/delete` | ลบรูปโปรไฟล์ |

---

## 1. `GET /me/courses`

รายวิชาที่นิสิตลงทะเบียน จัดกลุ่มตามภาคการศึกษา (`terms[].courses[]`)

```json
{
  "data": {
    "server_time": "2026-12-22 10:30:00",
    "terms": [
      {
        "id_academic_terms": 1,
        "academic_year": 2569,
        "term_no": 1,
        "status": "active",
        "courses": [
          {
            "id_course_members": 3,
            "id_course_offerings": 2,
            "id_courses": 2,
            "course_code": "100113",
            "course_name": "การพยาบาลผู้ใหญ่ 1",
            "id_sections": 2,
            "section_no": "01",
            "enrollment_status": "enrolled",
            "result": "pending",
            "pass_percent": 60,
            "instructors": [
              { "display_name": "อ.ดร.สมใจ ใจดี", "staff_role": "teacher" }
            ]
          }
        ]
      }
    ]
  },
  "error": null
}
```

- `enrollment_status`: `enrolled` | `dropped` | `completed`
- `result`: `pending` | `passed` | `failed` (ใช้แสดงสถานะผ่าน/ไม่ผ่านหรือลงเรียนซ้ำ)

---

## 2. `GET /me/exams`

ชุดข้อสอบที่นิสิตมีสิทธิ์ (`exam_eligibilities.status = 'eligible'`) เฉพาะชุดที่ `published` หรือ `closed`

- ฟิลด์สำคัญที่ส่งกลับ: `id_exams`, `title`, `kind`, `exam_status`, `courses_id`, `course_code`, `course_name`, `section_no`, `open_at`, `close_at`, `duration_min`, `max_attempts`, `attempts_used`, `require_exam_code`, `require_location_consent`, `active_attempt_id`, `student_status` (`open` | `upcoming` | `completed` | `closed`), และ `grant` (หากเป็นสิทธิ์สอบซ่อม/สอบพิเศษ จะระบุ `grant_type` และ `score_cap_policy`)

---

## 3. `GET /me/results` และ `GET /me/results/{attemptId}`

ผลสอบของ attempts ที่ `submitted` แล้ว โดยเคารพ `exams.show_answer`

- **การรองรับคะแนนสอบซ่อม (Schema v6+):**
  - `score`: คะแนนที่บันทึกจริงหลังหักเพดานสอบซ่อมตาม `score_cap_policy`
  - `raw_score`: คะแนนดิบที่ทำได้จริงก่อนหักเพดาน (`null` เมื่อไม่มีการหักเพดานหรือยังไม่ตรวจ)
  - `score_cap_policy`: `full` | `half` | `pass_threshold` (จาก `exam_eligibility_grants`)
- **ใน `GET /me/results/{attemptId}`:**
  - หัวข้อสอบอยู่ใน `attempt`, รายข้ออยู่ใน `items[]`
  - ใช้ `question_type`, `question_text`, `question_max_score`, `earned_score`, `options_with_answer`, `is_correct` (boolean)
  - หากยังไม่ถึงเวลาเปิดเฉลยจะคืน `403 ANSWERS_NOT_RELEASED`

---

## 4. `GET /announcements`

ประกาศที่ `target_role` ตรงกับ `student` หรือ `all` เรียงใหม่ก่อน ใช้ `author_name` และ `attachments[]`

---

## 5. `GET /me/profile`

คืนข้อมูลส่วนตัวและ `academic_summary` (พร้อม `enrollments[]` ที่มี `program_code` ซึ่งอาจเป็น `null` ได้, `program_name`, `version_no`, `admission_year`, `current_year_level`, `enrollment_status`)

---

## 6. `GET /me/progress` (ใหม่)

ดึงข้อมูลความก้าวหน้าการเรียนตามรุ่นหลักสูตรของนิสิตที่กำลังศึกษาอยู่ เพื่อใช้แสดงแถบความก้าวหน้า วิชาบังคับที่ผ่านแล้ว/ไม่ผ่าน/กำลังเรียน และชั้นปีปัจจุบัน

- การเลื่อนชั้นปีอัตโนมัติในฝั่ง Backend จะทำงานเฉพาะสิ้นภาคเรียนที่ 2 (`term_no = 2`) เท่านั้น

---

## 7. ระบบแจ้งเตือน (`/me/notifications`) (ใหม่)

- `GET /me/notifications` — ดึงรายการแจ้งเตือนของตนเอง (เช่น `new_submission`, `makeup_reviewed`) พร้อมสถานะ `is_read`
- `POST /me/notifications/{id}/read` — ทำเครื่องหมายว่าอ่านแล้ว 1 รายการ
- `POST /me/notifications/read-all` — ทำเครื่องหมายว่าอ่านทั้งหมดแล้ว

---

## 8. จัดการรหัสผ่านและรูปโปรไฟล์ (ใหม่)

- `POST /me/password` — เปลี่ยนรหัสผ่านของตนเอง (ส่ง `current_password` และ `new_password`)
- `POST /me/avatar` — อัปโหลดรูปโปรไฟล์ (`multipart/form-data`)
- `POST /me/avatar/delete` — ลบรูปโปรไฟล์ปัจจุบัน