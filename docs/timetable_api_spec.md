# สเปก API ตารางเรียนนิสิต

> **สถานะ:** ร่างจากฝั่ง frontend (23 ธ.ค. 2569) รอทีม backend ตรวจและยืนยัน
> **ที่มา:** Requirement ข้อ 7 แอดมินและเจ้าหน้าที่วิชาการเพิ่ม แก้ไข และลบตารางเรียนของนิสิตได้

## 1. แนวทาง

ผูกตารางเรียนกับ **กลุ่มเรียน (`sections`)** ไม่ผูกกับนิสิตรายคน นิสิตเห็นตารางจากกลุ่มที่ตนลงทะเบียนใน `course_members`

- เจ้าหน้าที่กรอกครั้งเดียว นิสิตทั้งกลุ่มเห็นเหมือนกัน
- นิสิตย้ายกลุ่มหรือถอนวิชา ตารางเปลี่ยนตามทันที
- แก้ห้องหรือเวลาที่เดียว ไม่มีข้อมูลซ้ำที่ไม่ตรงกัน

หนึ่งกลุ่มมีได้หลายคาบ เช่น บรรยายวันจันทร์และแล็บวันพุธ แต่ละคาบเกิดซ้ำทุกสัปดาห์ตลอดภาคเรียน หรือเฉพาะช่วงวันที่ที่กำหนด เช่น ฝึกปฏิบัติ 4 สัปดาห์

**ไม่อยู่ในขอบเขตรอบนี้:** งดคลาสหรือชดเชยรายวัน, การจองห้อง, การนำเข้าจาก Excel

## 2. ฐานข้อมูล

```sql
CREATE TABLE `section_schedules` (
    `id_section_schedules` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `sections_id` INT UNSIGNED NOT NULL,
    `day_of_week` TINYINT UNSIGNED NOT NULL COMMENT '1 = จันทร์ ถึง 7 = อาทิตย์',
    `start_time` TIME NOT NULL,
    `end_time` TIME NOT NULL,
    `class_type` ENUM('lecture', 'lab', 'practicum', 'other') NOT NULL DEFAULT 'lecture',
    `room` VARCHAR(100) NULL DEFAULT NULL,
    `effective_from` DATE NULL DEFAULT NULL COMMENT 'NULL = วันเริ่มภาคเรียน',
    `effective_to` DATE NULL DEFAULT NULL COMMENT 'NULL = วันสิ้นสุดภาคเรียน',
    `note` VARCHAR(255) NULL DEFAULT NULL,
    `created_by` INT UNSIGNED NULL DEFAULT NULL,
    `updated_by` INT UNSIGNED NULL DEFAULT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id_section_schedules`),
    INDEX `idx_ss_section_day` (`sections_id`, `day_of_week`, `start_time`),
    CONSTRAINT `fk_ss_sections` FOREIGN KEY (`sections_id`) REFERENCES `sections` (`id_sections`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_ss_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id_users`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `fk_ss_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id_users`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `chk_ss_day` CHECK (`day_of_week` BETWEEN 1 AND 7),
    CONSTRAINT `chk_ss_time` CHECK (`end_time` > `start_time`),
    CONSTRAINT `chk_ss_dates` CHECK (`effective_from` IS NULL OR `effective_to` IS NULL OR `effective_to` >= `effective_from`)
) ENGINE = InnoDB DEFAULT CHARACTER SET = utf8mb4 COLLATE = utf8mb4_general_ci;
```

ไม่ต้องเก็บรายวิชา ภาคเรียน หรืออาจารย์ซ้ำ เพราะหาได้จาก `sections` → `course_offerings` และ `section_staff`

## 3. สิทธิ์

ใช้ permission เดิม ไม่ต้องเพิ่มใหม่

| บทบาท | ดู | เพิ่ม / แก้ไข / ลบ | Permission |
|---|---|---|---|
| admin | ทุกกลุ่ม | ได้ | `course.view`, `course.manage` |
| academic_staff | ทุกกลุ่ม | ได้ | `course.view`, `course.manage` |
| teacher | ตามกฎเดิมของ `assertCanViewSection()` | ไม่ได้ | `course.view` |
| student | เฉพาะของตนเอง | ไม่ได้ | `attempt.view_own` ผ่าน `/me/timetable` |

## 4. ข้อกำหนดร่วม

- รูปแบบตอบกลับ `{ data, error }` และตรวจ CSRF เหมือน endpoint อื่น
- เวลาคาบเรียนเป็น `HH:MM` แบบ 24 ชั่วโมง ทั้งรับและส่ง, วันที่เป็น `YYYY-MM-DD`
- ค่าที่ไม่มีให้ส่ง `null` ไม่ตัด key ออก
- ทุกการเพิ่ม แก้ไข และลบ บันทึกลง `audit_logs` ผ่าน `AuditLogModel::record()`

| # | Method | Path | ใช้ที่หน้าจอ |
|---|---|---|---|
| 1 | GET | `/sections/{id}/schedules` | รายละเอียดรายวิชา |
| 2 | POST | `/sections/{id}/schedules` | ฟอร์มเพิ่มคาบเรียน |
| 3 | POST | `/section-schedules/{id}` | ฟอร์มแก้ไขคาบเรียน |
| 4 | POST | `/section-schedules/{id}/delete` | ปุ่มลบคาบเรียน |
| 5 | GET | `/me/timetable` | ตารางเรียนของฉัน (นิสิต) |
| 6 | GET | `/api/admin/students/{id}/timetable` | ข้อมูลนิสิต (แอดมินและเจ้าหน้าที่) |

## 5. รายละเอียด endpoint

### 5.1 `GET /sections/{id}/schedules`

สิทธิ์ `course.view` และผ่าน `assertCanViewSection()` เรียงตาม `day_of_week`, `start_time` กลุ่มที่ยังไม่มีคาบให้ตอบ `200` พร้อม `schedules: []`

```json
{
  "data": {
    "sections_id": 1,
    "schedules": [
      {
        "id_section_schedules": 12,
        "sections_id": 1,
        "day_of_week": 1,
        "start_time": "09:00",
        "end_time": "12:00",
        "class_type": "lecture",
        "room": "N-301",
        "effective_from": null,
        "effective_to": null,
        "note": null,
        "updated_at": "2026-12-23 10:30:00"
      }
    ]
  },
  "error": null
}
```

### 5.2 `POST /sections/{id}/schedules`

สิทธิ์ `course.manage` สำเร็จตอบ `201`

```json
{
  "day_of_week": 1,
  "start_time": "09:00",
  "end_time": "12:00",
  "class_type": "lecture",
  "room": "N-301",
  "effective_from": null,
  "effective_to": null,
  "note": null
}
```

| ฟิลด์ | บังคับ | เงื่อนไข |
|---|---|---|
| `day_of_week` | ใช่ | จำนวนเต็ม 1 ถึง 7 |
| `start_time`, `end_time` | ใช่ | `HH:MM` และเวลาสิ้นสุดต้องหลังเวลาเริ่ม |
| `class_type` | ไม่ | `lecture`, `lab`, `practicum`, `other` ค่าเริ่มต้น `lecture` |
| `room` | ไม่ | ไม่เกิน 100 ตัวอักษร |
| `effective_from`, `effective_to` | ไม่ | อยู่ในช่วงภาคเรียน และวันสิ้นสุดไม่ก่อนวันเริ่ม |
| `note` | ไม่ | ไม่เกิน 255 ตัวอักษร |

```json
{
  "data": {
    "schedule": { "id_section_schedules": 12, "sections_id": 1, "day_of_week": 1, "start_time": "09:00", "end_time": "12:00", "class_type": "lecture", "room": "N-301", "effective_from": null, "effective_to": null, "note": null, "updated_at": "2026-12-23 10:30:00" },
    "warnings": [
      { "code": "ROOM_CONFLICT", "message": "ห้อง N-301 มีวิชา 100113 กลุ่ม 02 เวลา 10:00-12:00" }
    ]
  },
  "error": null
}
```

### 5.3 `POST /section-schedules/{id}`

สิทธิ์ `course.manage` รับ body และตรวจเงื่อนไขเหมือน 5.2 โดยส่งครบทุกฟิลด์ สำเร็จตอบ `200` รูปแบบเดียวกับ 5.2 ตอนตรวจเวลาชนกันต้องไม่นับคาบที่กำลังแก้ และไม่ให้ย้ายคาบไปกลุ่มอื่น

### 5.4 `POST /section-schedules/{id}/delete`

สิทธิ์ `course.manage` ลบจริงได้ เพราะไม่มีข้อมูลอื่นอ้างถึงและมีประวัติใน `audit_logs` แล้ว

```json
{ "data": { "deleted_id": 12 }, "error": null }
```

### 5.5 `GET /me/timetable`

สิทธิ์ `attempt.view_own` ใช้รหัสผู้ใช้จาก session เท่านั้น **ห้ามรับ `user_id` จาก request**

Query: `academic_terms_id` (ไม่บังคับ) ถ้าไม่ส่ง ให้ใช้ภาคเรียนที่ครอบคลุมวันนี้ ถ้าไม่มี ให้ใช้ภาคเรียนล่าสุดที่นิสิตลงทะเบียน

```json
{
  "data": {
    "server_time": "2026-12-23 10:30:00",
    "term": { "id_academic_terms": 1, "academic_year": 2569, "term_no": 1, "start_date": "2026-06-01", "end_date": "2026-12-31" },
    "items": [
      {
        "id_section_schedules": 12,
        "day_of_week": 1,
        "start_time": "09:00",
        "end_time": "12:00",
        "class_type": "lecture",
        "room": "N-301",
        "effective_from": null,
        "effective_to": null,
        "note": null,
        "course_offerings_id": 1,
        "courses_id": 1,
        "course_code": "IT401",
        "course_name": "Web Application Development",
        "sections_id": 1,
        "section_no": "01",
        "instructors": [ { "display_name": "อาจารย์ทดสอบ", "staff_role": "teacher" } ]
      }
    ],
    "unscheduled": [
      { "course_offerings_id": 2, "course_code": "100113", "course_name": "การพยาบาลผู้ใหญ่ 1", "section_no": "02" }
    ]
  },
  "error": null
}
```

- ไม่รวมวิชาที่ `enrollment_status = 'dropped'`
- `unscheduled` คือวิชาที่ลงทะเบียนแล้วแต่ยังไม่มีคาบเรียน เพื่อให้นิสิตรู้ว่าไม่ได้ตกหล่น
- ไม่มีภาคเรียนที่ลงทะเบียน ให้ตอบ `term: null`, `items: []`, `unscheduled: []`

ตัวอย่าง query

```sql
SELECT ss.id_section_schedules, ss.day_of_week,
       TIME_FORMAT(ss.start_time, '%H:%i') AS start_time,
       TIME_FORMAT(ss.end_time, '%H:%i') AS end_time,
       ss.class_type, ss.room, ss.effective_from, ss.effective_to, ss.note,
       co.id_course_offerings AS course_offerings_id, c.id_courses AS courses_id,
       c.code AS course_code, c.name AS course_name,
       s.id_sections AS sections_id, s.section_no
FROM course_members cm
JOIN sections s ON s.id_sections = cm.section_id
JOIN course_offerings co ON co.id_course_offerings = cm.course_offerings_id
JOIN courses c ON c.id_courses = co.courses_id
JOIN section_schedules ss ON ss.sections_id = s.id_sections
WHERE cm.user_id = :user_id
  AND cm.enrollment_status <> 'dropped'
  AND co.academic_terms_id = :term_id
  AND c.deleted_at IS NULL
ORDER BY ss.day_of_week, ss.start_time;
```

### 5.6 `GET /api/admin/students/{id}/timetable`

ตอบเหมือน 5.5 ทุกอย่าง แต่เป็นของนิสิตที่ระบุ ให้เจ้าหน้าที่ตรวจตารางของนิสิตรายคนได้ สิทธิ์ `student.track` ซึ่งทั้ง admin และ academic_staff มีอยู่แล้ว ควรใช้ method เดียวกันใน Model กับ 5.5

## 6. การตรวจเวลาชนกัน

สองคาบชนกันเมื่ออยู่ภาคเรียนและวันเดียวกัน ช่วงวันที่มีผลซ้อนกัน และ `start_time < end_time ของอีกคาบ AND end_time > start_time ของอีกคาบ` คาบที่ต่อกันพอดี เช่น 09:00-10:00 กับ 10:00-11:00 ไม่ถือว่าชน

| กรณี | ผล | เหตุผล |
|---|---|---|
| กลุ่มเรียนเดียวกัน | บล็อก `409 SCHEDULE_OVERLAP` | กลุ่มเดียวเรียนสองคาบพร้อมกันไม่ได้ |
| ห้องเดียวกัน | บันทึกได้ พร้อม `ROOM_CONFLICT` | อาจตั้งใจเรียนรวมกลุ่ม |
| อาจารย์คนเดียวกัน | บันทึกได้ พร้อม `INSTRUCTOR_CONFLICT` | อาจสอนรวมกลุ่มหรือสอนร่วมกัน |
| นิสิตมีวิชาอื่นเวลาเดียวกัน | บันทึกได้ พร้อม `STUDENT_CONFLICT` และจำนวนคน | เจ้าหน้าที่ต้องเป็นผู้ตัดสิน |

ถ้าต้องแบ่งงาน ทำ `SCHEDULE_OVERLAP` ก่อน ส่วนคำเตือนอีก 3 แบบตามมาทีหลังได้ โดยระหว่างนั้นส่ง `warnings: []`

## 7. รหัสข้อผิดพลาด

| HTTP | code | เมื่อใด |
|---|---|---|
| 400 | `INVALID_ID` | id หรือ `academic_terms_id` ไม่ใช่จำนวนเต็มบวก |
| 401 | `UNAUTHORIZED` | ยังไม่เข้าสู่ระบบ |
| 403 | `FORBIDDEN` | ไม่มีสิทธิ์ |
| 404 | `SECTION_NOT_FOUND` | ไม่พบกลุ่มเรียน |
| 404 | `SCHEDULE_NOT_FOUND` | ไม่พบคาบเรียน |
| 404 | `STUDENT_NOT_FOUND` | ไม่พบนิสิต (5.6) |
| 404 | `TERM_NOT_FOUND` | ไม่พบภาคเรียนที่ระบุ |
| 409 | `SCHEDULE_OVERLAP` | เวลาชนกับคาบอื่นของกลุ่มเดียวกัน ข้อความควรบอกคาบที่ชน |
| 422 | `VALIDATION_ERROR` | ข้อมูลไม่ครบหรือรูปแบบผิด |
| 422 | `INVALID_TIME_RANGE` | เวลาสิ้นสุดไม่หลังเวลาเริ่ม |
| 422 | `INVALID_DATE_RANGE` | ช่วงวันที่ผิดหรืออยู่นอกภาคเรียน |

## 8. Route ที่เสนอ

```php
$router->get('/sections/{id}/schedules', [SectionScheduleController::class, 'index']);
$router->post('/sections/{id}/schedules', [SectionScheduleController::class, 'store']);
$router->post('/section-schedules/{id}', [SectionScheduleController::class, 'update']);
$router->post('/section-schedules/{id}/delete', [SectionScheduleController::class, 'destroy']);
$router->get('/me/timetable', [MeController::class, 'timetable']);
$router->get('/api/admin/students/{id}/timetable', [AdminStudentController::class, 'timetable']);
```

## 9. เกณฑ์ตรวจรับ

- [ ] admin และ academic_staff เพิ่ม แก้ไข และลบคาบเรียนได้
- [ ] teacher และ student เรียก endpoint เพิ่ม แก้ไข หรือลบ แล้วได้ `403`
- [ ] นิสิตเห็นเฉพาะตารางของตนเอง แม้ส่ง `user_id` ของคนอื่นมา
- [ ] วิชาที่ถอนแล้วไม่แสดงในตาราง
- [ ] ย้ายนิสิตไปกลุ่มอื่นแล้ว ตารางเปลี่ยนตามกลุ่มใหม่
- [ ] คาบซ้อนในกลุ่มเดียวกันได้ `409` แต่คาบที่ต่อกันพอดีบันทึกได้
- [ ] แก้ไขคาบเดิมโดยไม่เปลี่ยนเวลา ต้องไม่ได้ `409`
- [ ] สองคาบวันเวลาเดียวกันแต่ช่วงวันที่ไม่ซ้อนกัน บันทึกได้
- [ ] วิชาที่ยังไม่มีคาบเรียนแสดงใน `unscheduled`
- [ ] การเพิ่ม แก้ไข และลบ มีประวัติใน `audit_logs`

## 10. เรื่องที่ต้องยืนยัน

1. ตารางเรียนเหมือนกันทั้งกลุ่ม ไม่มีนิสิตที่มีตารางเฉพาะตัวใช่หรือไม่ ถ้าการฝึกปฏิบัติแบ่งกลุ่มย่อย ให้แยกเป็นคนละ section หรือต้องมีกลุ่มย่อยเพิ่ม
2. อาจารย์ดูได้อย่างเดียว แก้ไขเองไม่ได้ใช่หรือไม่ (ตาม requirement คือแอดมินและเจ้าหน้าที่วิชาการ)
