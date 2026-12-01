(function () {
    'use strict';

    // ---------- ข้อมูลตัวอย่าง (สำเนาจากฐานข้อมูลของนิสิต 66169999 · 1 ธ.ค. 2569) ----------
    var c2 = { course_offerings_id: 2, course_code: '100113', course_name: 'การพยาบาลผู้ใหญ่ 1', section_no: '01' };
    var c4 = { course_offerings_id: 4, course_code: '100121', course_name: 'การพยาบาลสุขภาพจิตและจิตเวช', section_no: '02' };

    function exam(base, x) {
        return Object.assign({ status: 'published', require_location_consent: 0, active_attempt_id: null, last_submitted_at: null, grant: null }, base, x);
    }

    function result(base, x) {
        var pct = x.max_score ? Math.round(x.total_score / x.max_score * 10000) / 100 : null;
        return Object.assign({ score_visible: true, answers_visible: true, percent: pct, pending_manual: false, release_note: null }, base, x);
    }

    window.StuPreview = {
        label: 'นิสิต 66169999 · สำเนาข้อมูลวันที่ 1 ธ.ค. 2569',
        data: {
            '/me/courses': {
                courses: [
                    Object.assign({ id_course_members: 1, courses_id: 2, academic_terms_id: 1, academic_year: 2569, term_no: 1, term_status: 'active', sections_id: 2, enrollment_status: 'enrolled', enrolled_at: '2026-06-15 09:00:00', instructors: [{ display_name: 'อาจารย์ทดสอบ', staff_role: 'instructor' }], exam_count: 5 }, c2),
                    Object.assign({ id_course_members: 2, courses_id: 4, academic_terms_id: 1, academic_year: 2569, term_no: 1, term_status: 'active', sections_id: 5, enrollment_status: 'enrolled', enrolled_at: '2026-06-15 09:00:00', instructors: [{ display_name: 'อาจารย์ทดสอบ', staff_role: 'instructor' }], exam_count: 1 }, c4)
                ]
            },
            '/me/exams': {
                exams: [
                    exam(c2, { id_exams: 13, title: 'ตัวอย่าง · ทดลองหน้าจอทำข้อสอบของนิสิต', kind: 'quiz', open_at: '2026-12-01 11:20:00', close_at: '2026-12-08 11:19:00', duration_min: 60, total_questions: 8, max_attempts: 3, attempts_used: 0, require_exam_code: 0 }),
                    exam(c2, { id_exams: 5, title: 'สอบกลางภาค', kind: 'midterm', open_at: '2026-12-08 09:00:00', close_at: '2026-12-08 12:00:00', duration_min: 60, total_questions: 5, max_attempts: 1, attempts_used: 0, require_exam_code: 1, require_location_consent: 1 }),
                    exam(c2, { id_exams: 11, title: 'สอบย่อย บทที่ 1–4 (ข้อมูลทดลอง)', kind: 'quiz', open_at: '2026-11-30 09:09:00', close_at: '2026-11-30 10:39:00', duration_min: 60, total_questions: 13, max_attempts: 1, attempts_used: 3, require_exam_code: 1, last_submitted_at: '2026-12-01 09:07:47' }),
                    exam(c2, { id_exams: 10, title: 'สอบเก็บคะแนน ครั้งที่ 2 (ข้อมูลทดลอง)', kind: 'quiz', status: 'closed', open_at: '2026-12-01 09:00:00', close_at: '2026-12-01 10:30:00', duration_min: 60, total_questions: 10, max_attempts: 1, attempts_used: 1, require_exam_code: 0, last_submitted_at: '2026-11-30 15:39:04' }),
                    exam(c2, { id_exams: 6, title: 'สอบเก็บคะแนน บทที่ 1–2', kind: 'quiz', status: 'closed', open_at: '2026-11-26 08:00:00', close_at: '2026-11-26 23:00:00', duration_min: 40, total_questions: 4, max_attempts: 1, attempts_used: 0, require_exam_code: 1, require_location_consent: 1 }),
                    exam(c4, { id_exams: 3, title: 'แบบทดสอบท้ายบท 3', kind: 'quiz', status: 'closed', open_at: '2026-11-14 13:00:00', close_at: '2026-11-14 13:30:00', duration_min: 30, total_questions: 1, max_attempts: 1, attempts_used: 0, require_exam_code: 0 })
                ]
            },
            '/me/results': {
                results: [
                    result({ exams_id: 11, course_offerings_id: 2, exam_title: 'สอบย่อย บทที่ 1–4 (ข้อมูลทดลอง)', kind: 'quiz', course_code: '100113', course_name: 'การพยาบาลผู้ใหญ่ 1', show_answer: 'after_submit', pass_percent: 60 }, { id_attempts: 13, attempt_no: 3, submitted_at: '2026-12-01 09:07:47', total_score: 0, max_score: 21 }),
                    result({ exams_id: 11, course_offerings_id: 2, exam_title: 'สอบย่อย บทที่ 1–4 (ข้อมูลทดลอง)', kind: 'quiz', course_code: '100113', course_name: 'การพยาบาลผู้ใหญ่ 1', show_answer: 'after_submit', pass_percent: 60 }, { id_attempts: 12, attempt_no: 2, submitted_at: '2026-12-01 09:06:51', total_score: 0, max_score: 21 }),
                    result({ exams_id: 10, course_offerings_id: 2, exam_title: 'สอบเก็บคะแนน ครั้งที่ 2 (ข้อมูลทดลอง)', kind: 'quiz', course_code: '100113', course_name: 'การพยาบาลผู้ใหญ่ 1', show_answer: 'after_close', pass_percent: 60 }, { id_attempts: 1, attempt_no: 1, submitted_at: '2026-11-30 15:39:04', total_score: 9, max_score: 10 }),
                    result({ exams_id: 11, course_offerings_id: 2, exam_title: 'สอบย่อย บทที่ 1–4 (ข้อมูลทดลอง)', kind: 'quiz', course_code: '100113', course_name: 'การพยาบาลผู้ใหญ่ 1', show_answer: 'after_submit', pass_percent: 60, pending_manual: true }, { id_attempts: 7, attempt_no: 1, submitted_at: '2026-11-30 15:39:08', total_score: 14, max_score: 21 })
                ]
            },
            '/announcements': {
                announcements: [
                    { id_announcements: 2, title: 'แนวทางการจัดสอบออนไลน์', content: 'สำหรับรายวิชาที่มีการสอบด้วยระบบออนไลน์ อ่านแนวทางได้ที่สำนักงานวิชาการ', target_role: 'all', created_at: '2026-11-15 09:00:00', created_by_name: 'งานวิชาการ คณะพยาบาลศาสตร์', attachments: [] },
                    { id_announcements: 3, title: 'ปิดปรับปรุงระบบ 5 ธ.ค. 20:00–22:00', content: 'ระบบจะใช้งานไม่ได้ชั่วคราว กรุณาไม่ตั้งเวลาสอบช่วงนี้', target_role: 'all', created_at: '2026-11-12 09:00:00', created_by_name: 'ผู้ดูแลระบบ', attachments: [] },
                    { id_announcements: 4, title: 'ตารางสอบกลางภาค 1/2569', content: 'นิสิตตรวจสอบตารางสอบกลางภาคได้ที่หน้าการสอบของฉัน', target_role: 'student', created_at: '2026-11-10 09:00:00', created_by_name: 'งานวิชาการ คณะพยาบาลศาสตร์', attachments: [] }
                ]
            },
            '/me/profile': {
                enrollment: { program_code: 'BNS', program_name: 'พยาบาลศาสตรบัณฑิต', program_version_no: 2, admission_year: 2568, current_year_level: 2, status: 'studying', started_at: '2025-06-01' }
            }
        }
    };
})();
