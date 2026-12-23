<?php

declare(strict_types=1);

$basePath = dirname(__DIR__);
$envFile  = $basePath . '/config/env.php';
if (is_file($envFile)) {
    require_once $envFile;
}

require_once $basePath . '/core/Database.php';

$pdo = Database::getConnection();

$pdo->beginTransaction();
try {
    // =====================================================
    // 1. Seed บทบาทหลักและบทบาทเสริม
    // =====================================================
    $pdo->exec("
        INSERT IGNORE INTO roles (name) VALUES
        ('admin'),
        ('teacher'),
        ('academic_staff'),
        ('student')
    ");

    // =====================================================
    // 2. Seed Permissions และผูกสิทธิ์ให้แต่ละ Role
    // =====================================================
    $pdo->exec("
        INSERT IGNORE INTO permissions (code, description) VALUES
        ('user.manage', 'จัดการบัญชีผู้ใช้และบทบาท'),
        ('user.view', 'ดูรายชื่อผู้ใช้และทะเบียนนิสิตแบบอ่านอย่างเดียว'),
        ('system.settings', 'ตั้งค่าระบบและดูบันทึกการทำงาน'),
        ('program.manage', 'จัดการหลักสูตรและรุ่นหลักสูตร'),
        ('course.manage', 'จัดการรายวิชาและรายวิชาที่เปิดสอน'),
        ('course.view', 'ดูรายการรายวิชาที่เปิดสอน'),
        ('question.manage', 'สร้าง แก้ไข และลบคำถามในคลังข้อสอบ'),
        ('exam.manage', 'สร้าง แก้ไข เปิด-ปิด และจัดการชุดข้อสอบ'),
        ('exam.grade', 'ตรวจให้คะแนนและประกาศผลสอบ'),
        ('attempt.take', 'เข้าทำข้อสอบและบันทึกคำตอบ'),
        ('attempt.view_own', 'ดูประวัติและผลสอบของตนเอง'),
        ('report.view', 'ดูรายงานสรุปผลสอบและสถิติ'),
        ('student.track', 'ติดตามรายชื่อนิสิตที่มีผลการเรียน/ผลสอบต่ำกว่าเกณฑ์')
    ");

    // ลบสิทธิ์ส่วนเกินของ admin ออก (กรณีเคยรัน seed เวอร์ชันเก่าที่แจกครบทุกสิทธิ์)
    $pdo->exec("
        DELETE rp
        FROM role_permissions rp
        JOIN roles r ON r.id_roles = rp.roles_id
        JOIN permissions p ON p.id_permissions = rp.permissions_id
        WHERE r.name = 'admin'
        AND p.code NOT IN ('user.manage', 'user.view', 'system.settings', 'program.manage', 'course.manage', 'course.view', 'report.view', 'student.track')
    ");

    $pdo->exec("
        INSERT IGNORE INTO role_permissions (roles_id, permissions_id)
        SELECT r.id_roles, p.id_permissions
        FROM roles r
        JOIN permissions p ON p.code IN ('user.manage', 'user.view', 'system.settings', 'program.manage', 'course.manage', 'course.view', 'report.view', 'student.track')
        WHERE r.name = 'admin'
    ");

    // กันกรณีเคยรัน seed เก่าที่ให้ user.manage กับ academic_staff
    $pdo->exec("
        DELETE rp
        FROM role_permissions rp
        JOIN roles r ON r.id_roles = rp.roles_id
        JOIN permissions p ON p.id_permissions = rp.permissions_id
        WHERE r.name = 'academic_staff'
        AND p.code = 'user.manage'
    ");

    $pdo->exec("
        INSERT IGNORE INTO role_permissions (roles_id, permissions_id)
        SELECT r.id_roles, p.id_permissions
        FROM roles r
        JOIN permissions p ON p.code IN ('user.view', 'program.manage', 'course.manage', 'course.view', 'report.view', 'student.track')
        WHERE r.name = 'academic_staff'
    ");

    $pdo->exec("
        INSERT IGNORE INTO role_permissions (roles_id, permissions_id)
        SELECT r.id_roles, p.id_permissions
        FROM roles r
        JOIN permissions p ON p.code IN ('course.view', 'question.manage', 'exam.manage', 'exam.grade', 'report.view')
        WHERE r.name = 'teacher'
    ");

    $pdo->exec("
        INSERT IGNORE INTO role_permissions (roles_id, permissions_id)
        SELECT r.id_roles, p.id_permissions
        FROM roles r
        JOIN permissions p ON p.code IN ('attempt.take', 'attempt.view_own')
        WHERE r.name = 'student'
    ");

    // =====================================================
    // 3. Seed Bloom Levels และ System Settings (สอดคล้องกับ v3)
    // =====================================================
    $pdo->exec("
        INSERT IGNORE INTO bloom_levels (code, name_th, name_en, sort_order) VALUES
        ('REM', 'ความจำ', 'Remember', 1),
        ('UND', 'ความเข้าใจ', 'Understand', 2),
        ('APP', 'การนำไปใช้', 'Apply', 3),
        ('ANA', 'การวิเคราะห์', 'Analyze', 4),
        ('EVA', 'การประเมินค่า', 'Evaluate', 5),
        ('CRE', 'การสร้างสรรค์', 'Create', 6)
    ");

    $pdo->exec("
        INSERT IGNORE INTO system_settings (setting_key, setting_value, description) VALUES
        ('login_rate_window_min', '15', 'ช่วงเวลา (นาที) ที่ใช้นับการล็อกอินผิดพลาด'),
        ('login_rate_threshold', '5', 'จำนวนครั้งที่ล็อกอินผิดพลาดสูงสุดก่อนระงับการเข้าสู่ระบบชั่วคราว')
    ");

    // =====================================================
    // 4. Seed บัญชีทดสอบ (รหัสผ่านทุกบัญชีคือ 123456)
    // =====================================================
    $usersToSeed = [
        [
            'email'        => 'admin@buu.ac.th',
            'student_code' => null,
            'display_name' => 'ผู้ดูแลระบบทดสอบ',
            'password'     => '123456',
            'role'         => 'admin',
        ],
        [
            'email'        => 'prof.test@buu.ac.th',
            'student_code' => null,
            'display_name' => 'อาจารย์ทดสอบ',
            'password'     => '123456',
            'role'         => 'teacher',
        ],
        [
            'email'        => 'staff.test@buu.ac.th',
            'student_code' => null,
            'display_name' => 'เจ้าหน้าที่งานวิชาการทดสอบ',
            'password'     => '123456',
            'role'         => 'academic_staff',
        ],
        [
            'email'        => 'student02@buu.ac.th',
            'student_code' => '66160002',
            'display_name' => 'นิสิตทดสอบ 02',
            'password'     => '123456',
            'role'         => 'student',
        ],
        [
            'email'        => 'stu.test@buu.ac.th',
            'student_code' => '66169999',
            'display_name' => 'นิสิตทดสอบ 99',
            'password'     => '123456',
            'role'         => 'student',
        ],
    ];

    $stmtUser = $pdo->prepare("
        INSERT IGNORE INTO users (email, student_code, display_name, active, password_hash, created_at, updated_at)
        VALUES (:email, :student_code, :display_name, 1, :password_hash, NOW(), NOW())
    ");

    $stmtRole = $pdo->prepare("
        INSERT IGNORE INTO user_roles (users_id, roles_id)
        SELECT u.id_users, r.id_roles
        FROM users u
        JOIN roles r ON r.name = :role_name
        WHERE u.email = :email
    ");

    foreach ($usersToSeed as $u) {
        $stmtUser->execute([
            ':email'         => $u['email'],
            ':student_code'  => $u['student_code'],
            ':display_name'  => $u['display_name'],
            ':password_hash' => password_hash($u['password'], PASSWORD_BCRYPT),
        ]);

        $stmtRole->execute([
            ':email'     => $u['email'],
            ':role_name' => $u['role'],
        ]);
    }

    // ดึง ID ผู้ใช้หลัก
    $adminId   = (int)$pdo->query("SELECT id_users FROM users WHERE email = 'admin@buu.ac.th' LIMIT 1")->fetchColumn();
    $teacherId = (int)$pdo->query("SELECT id_users FROM users WHERE email = 'prof.test@buu.ac.th' LIMIT 1")->fetchColumn();
    $staffId   = (int)$pdo->query("SELECT id_users FROM users WHERE email = 'staff.test@buu.ac.th' LIMIT 1")->fetchColumn();
    $stu02Id   = (int)$pdo->query("SELECT id_users FROM users WHERE email = 'student02@buu.ac.th' LIMIT 1")->fetchColumn();
    $stu99Id   = (int)$pdo->query("SELECT id_users FROM users WHERE email = 'stu.test@buu.ac.th' LIMIT 1")->fetchColumn();

    // =====================================================
    // 5. Seed หลักสูตรและรุ่นหลักสูตร (Programs & Versions)
    // =====================================================
    $pdo->exec("
        INSERT IGNORE INTO programs (code, name, status) VALUES
        ('ITDI', 'เทคโนโลยีสารสนเทศเพื่ออุตสาหกรรมดิจิทัล', 'active')
    ");
    $programId = (int)$pdo->query("SELECT id_programs FROM programs WHERE code = 'ITDI' LIMIT 1")->fetchColumn();

    $stmtPv = $pdo->prepare("
        INSERT IGNORE INTO program_versions (programs_id, version_no, effective_from, effective_to, status)
        VALUES (:pid, 2566, '2023-06-01', NULL, 'active')
    ");
    $stmtPv->execute([':pid' => $programId]);

    $stmtGetPv = $pdo->prepare("
        SELECT id_program_versions FROM program_versions WHERE programs_id = :pid AND version_no = 2566 LIMIT 1
    ");
    $stmtGetPv->execute([':pid' => $programId]);
    $pvId = (int)$stmtGetPv->fetchColumn();

    // =====================================================
    // 6. Seed ทะเบียนหลักสูตรของนิสิตทดสอบ (Student Enrollments)
    // =====================================================
    $stmtEnroll = $pdo->prepare("
        INSERT INTO student_program_enrollments (
            users_id, program_versions_id, admission_year, current_year_level, status, started_at, graduated_at
        )
        SELECT :uid, :pv_id, 2566, :year_lvl, 'studying', '2023-06-01', NULL
        WHERE NOT EXISTS (
            SELECT 1 FROM student_program_enrollments
            WHERE users_id = :uid2 AND program_versions_id = :pv_id2
        )
    ");

    foreach ([$stu02Id, $stu99Id] as $stuId) {
        $stmtEnroll->execute([
            ':uid'      => $stuId,
            ':pv_id'    => $pvId,
            ':year_lvl' => 4,
            ':uid2'     => $stuId,
            ':pv_id2'   => $pvId,
        ]);
    }

    $stmtGetEnroll = $pdo->prepare("
        SELECT id_enrollments FROM student_program_enrollments WHERE users_id = :uid AND program_versions_id = :pv_id LIMIT 1
    ");
    $stmtGetEnroll->execute([':uid' => $stu02Id, ':pv_id' => $pvId]);
    $enroll02Id = (int)$stmtGetEnroll->fetchColumn();

    $stmtGetEnroll->execute([':uid' => $stu99Id, ':pv_id' => $pvId]);
    $enroll99Id = (int)$stmtGetEnroll->fetchColumn();

    // =====================================================
    // 7. Seed กลุ่มวิชา รายวิชา ผูกหลักสูตร และภาคเรียน
    // =====================================================
    $pdo->exec("
        INSERT INTO course_groups (name, created_at)
        SELECT 'กลุ่มวิชาเทคโนโลยีเว็บและซอฟต์แวร์', NOW()
        WHERE NOT EXISTS (
            SELECT 1 FROM course_groups WHERE name = 'กลุ่มวิชาเทคโนโลยีเว็บและซอฟต์แวร์'
        )
    ");
    $groupId = (int)$pdo->query("
        SELECT id_course_groups FROM course_groups WHERE name = 'กลุ่มวิชาเทคโนโลยีเว็บและซอฟต์แวร์' LIMIT 1
    ")->fetchColumn();

    $stmtCourse = $pdo->prepare("
        INSERT IGNORE INTO courses (course_groups_id, created_by, code, name, created_at, updated_at, deleted_at)
        VALUES (:gid, :by_user, :code, :name, NOW(), NOW(), NULL)
    ");
    $stmtCourse->execute([
        ':gid'     => $groupId,
        ':by_user' => $adminId,
        ':code'    => 'IT401',
        ':name'    => 'Web Engineering',
    ]);

    $courseId = (int)$pdo->query("SELECT id_courses FROM courses WHERE code = 'IT401' LIMIT 1")->fetchColumn();

    $stmtPvc = $pdo->prepare("
        INSERT IGNORE INTO program_version_courses (program_versions_id, courses_id, semester_no, year_level)
        VALUES (:pv_id, :cid, 1, 4)
    ");
    $stmtPvc->execute([':pv_id' => $pvId, ':cid' => $courseId]);

    $stmtGetPvc = $pdo->prepare("
        SELECT id_program_version_courses FROM program_version_courses WHERE program_versions_id = :pv_id AND courses_id = :cid LIMIT 1
    ");
    $stmtGetPvc->execute([':pv_id' => $pvId, ':cid' => $courseId]);
    $pvcId = (int)$stmtGetPvc->fetchColumn();

    // start_date และ end_date เป็น NOT NULL และ end_date >= start_date ตาม v3
    $pdo->exec("
        INSERT IGNORE INTO academic_terms (academic_year, term_no, start_date, end_date, status)
        VALUES (2569, 1, '2026-06-01', '2026-12-31', 'active')
    ");
    $termId = (int)$pdo->query("
        SELECT id_academic_terms FROM academic_terms WHERE academic_year = 2569 AND term_no = 1 LIMIT 1
    ")->fetchColumn();

    // =====================================================
    // 8. Seed การเปิดสอน กลุ่มเรียน ผู้สอน และนิสิตในกลุ่ม
    // =====================================================
    $stmtOffering = $pdo->prepare("
        INSERT IGNORE INTO course_offerings (
            program_version_courses_id, program_versions_id, courses_id, academic_terms_id, pass_percent, status
        ) VALUES (:pvc_id, :pv_id, :cid, :tid, 60.00, 'open')
    ");
    $stmtOffering->execute([
        ':pvc_id' => $pvcId,
        ':pv_id'  => $pvId,
        ':cid'    => $courseId,
        ':tid'    => $termId,
    ]);

    $stmtGetOffering = $pdo->prepare("
        SELECT id_course_offerings FROM course_offerings
        WHERE program_version_courses_id = :pvc_id AND academic_terms_id = :tid LIMIT 1
    ");
    $stmtGetOffering->execute([':pvc_id' => $pvcId, ':tid' => $termId]);
    $offeringId = (int)$stmtGetOffering->fetchColumn();

    $stmtSec = $pdo->prepare("
        INSERT IGNORE INTO sections (course_offerings_id, section_no, created_at)
        VALUES (:oid, '01', NOW())
    ");
    $stmtSec->execute([':oid' => $offeringId]);

    $stmtGetSec = $pdo->prepare("
        SELECT id_sections FROM sections WHERE course_offerings_id = :oid AND section_no = '01' LIMIT 1
    ");
    $stmtGetSec->execute([':oid' => $offeringId]);
    $sectionId = (int)$stmtGetSec->fetchColumn();

    $stmtStaff = $pdo->prepare("
        INSERT IGNORE INTO section_staff (user_id, section_id, staff_role)
        VALUES (:uid, :sid, 'teacher')
    ");
    $stmtStaff->execute([':uid' => $teacherId, ':sid' => $sectionId]);

    $stmtMember = $pdo->prepare("
        INSERT IGNORE INTO course_members (
            user_id, enrollments_id, program_versions_id, section_id, course_offerings_id, enrollment_status, enrolled_at, dropped_at
        ) VALUES (:uid, :eid, :pv_id, :sid, :oid, 'enrolled', NOW(), NULL)
    ");

    $stmtMember->execute([
        ':uid'   => $stu02Id,
        ':eid'   => $enroll02Id,
        ':pv_id' => $pvId,
        ':sid'   => $sectionId,
        ':oid'   => $offeringId,
    ]);
    $stmtMember->execute([
        ':uid'   => $stu99Id,
        ':eid'   => $enroll99Id,
        ':pv_id' => $pvId,
        ':sid'   => $sectionId,
        ':oid'   => $offeringId,
    ]);

    // =====================================================
    // 9. Seed บทเรียน แนวคิดหลัก/รอง และผลการเรียนรู้ (LO)
    // =====================================================
    $stmtChap = $pdo->prepare("
        INSERT IGNORE INTO chapters (courses_id, chapters_no, name)
        VALUES (:cid, 1, 'บทที่ 1 สถาปัตยกรรมเว็บและ API')
    ");
    $stmtChap->execute([':cid' => $courseId]);

    $stmtGetChap = $pdo->prepare("
        SELECT id_chapters FROM chapters WHERE courses_id = :cid AND chapters_no = 1 LIMIT 1
    ");
    $stmtGetChap->execute([':cid' => $courseId]);
    $chapterId = (int)$stmtGetChap->fetchColumn();

    $stmtMc = $pdo->prepare("
        INSERT IGNORE INTO main_concepts (courses_id, code, name, description)
        VALUES (:cid, 'MC1', 'RESTful & Hybrid API Design', 'การออกแบบ Endpoint และรูปแบบการรับส่งข้อมูล')
    ");
    $stmtMc->execute([':cid' => $courseId]);

    $stmtGetMc = $pdo->prepare("
        SELECT id_main_concepts FROM main_concepts WHERE courses_id = :cid AND code = 'MC1' LIMIT 1
    ");
    $stmtGetMc->execute([':cid' => $courseId]);
    $mcId = (int)$stmtGetMc->fetchColumn();

    $stmtSc = $pdo->prepare("
        INSERT IGNORE INTO sub_concepts (main_concepts_id, courses_id, code, name, description)
        VALUES (:mc_id, :cid, 'SC1.1', 'Content Negotiation & JSON Contract', 'การแยกมุมมอง View และ JSON')
    ");
    $stmtSc->execute([':mc_id' => $mcId, ':cid' => $courseId]);

    $stmtLo = $pdo->prepare("
        INSERT IGNORE INTO learning_outcomes (courses_id, code, description)
        VALUES
        (:cid, 'LO1', 'สามารถออกแบบและพัฒนา API พร้อมตรวจสอบสิทธิ์และความปลอดภัยได้'),
        (:cid2, 'LO2', 'สามารถวิเคราะห์ความถูกต้องของข้อมูลและจัดการ Transaction ในฐานข้อมูลได้')
    ");
    $stmtLo->execute([':cid' => $courseId, ':cid2' => $courseId]);

    // =====================================================
    // 10. Seed ข่าวประกาศตัวอย่าง
    // =====================================================
    $stmtAnn = $pdo->prepare("
        INSERT INTO announcements (title, content, target_role, created_by, created_at)
        SELECT
            'ยินดีต้อนรับสู่ระบบทดสอบออนไลน์กลางของคณะ',
            'ประกาศข้อมูลตั้งต้นสำหรับทดสอบระบบและการใช้งานร่วมกันของทีม',
            'all',
            :by_user,
            NOW()
        WHERE NOT EXISTS (
            SELECT 1 FROM announcements WHERE title = 'ยินดีต้อนรับสู่ระบบทดสอบออนไลน์กลางของคณะ'
        )
    ");
    $stmtAnn->execute([':by_user' => $adminId]);

    // =====================================================
    // 11. Seed เนื้อหาการเรียนและผูกแนวคิดหลัก (Learning Contents)
    // =====================================================
    $pdo->prepare("
        INSERT INTO learning_contents (
            courses_id, title, content_type, content_body, source_url, description, status, created_at, updated_at
        )
        SELECT
            :cid,
            'เอกสารประกอบบทที่ 1: Hybrid View & JSON API',
            'text',
            'แนวทางการออกแบบระบบให้รองรับทั้ง HTML View และ JSON API บนสถาปัตยกรรมเดียวกัน',
            NULL,
            'เนื้อหาจำลองสำหรับทดสอบโมดูลการเรียนและแนวคิด',
            'published',
            NOW(),
            NOW()
        WHERE NOT EXISTS (
            SELECT 1 FROM learning_contents
            WHERE courses_id = :cid2 AND title = 'เอกสารประกอบบทที่ 1: Hybrid View & JSON API'
        )
    ")->execute([':cid' => $courseId, ':cid2' => $courseId]);

    $stmtGetContent = $pdo->prepare("
        SELECT id_learning_contents FROM learning_contents
        WHERE courses_id = :cid AND title = 'เอกสารประกอบบทที่ 1: Hybrid View & JSON API' LIMIT 1
    ");
    $stmtGetContent->execute([':cid' => $courseId]);
    $contentId = (int)$stmtGetContent->fetchColumn();

    if ($contentId > 0) {
        $pdo->prepare("
            INSERT IGNORE INTO learning_content_main_concepts (learning_content_id, main_concepts_id, courses_id)
            VALUES (:cnt_id, :mc_id, :cid)
        ")->execute([
            ':cnt_id' => $contentId,
            ':mc_id'  => $mcId,
            ':cid'    => $courseId,
        ]);
    }

    // =====================================================
    // 12. Seed คลังข้อสอบ เวอร์ชันข้อสอบ และตัวเลือก (Questions)
    // =====================================================
    $sampleQuestions = [
        [
            'text'        => '[SEED] ข้อใดคือข้อดีของการใช้ Prepared Statement ใน PDO?',
            'bloom'       => 'UND',
            'explanation' => 'ช่วยแยกข้อมูลออกจากคำสั่ง SQL เพื่อป้องกัน SQL Injection',
            'max_score'   => 5.00,
            'options'     => [
                ['label' => 'A', 'text' => 'ป้องกัน SQL Injection', 'is_correct' => 1, 'sort' => 1],
                ['label' => 'B', 'text' => 'ปิดการใช้งาน Foreign Key', 'is_correct' => 0, 'sort' => 2],
                ['label' => 'C', 'text' => 'ลบตารางอัตโนมัติ', 'is_correct' => 0, 'sort' => 3],
                ['label' => 'D', 'text' => 'ไม่ต้องใช้ Session', 'is_correct' => 0, 'sort' => 4],
            ],
        ],
        [
            'text'        => '[SEED] HTTP Status Code ใดสื่อถึงการไม่มีสิทธิ์เข้าถึงทรัพยากรตามสิทธิ์ผู้ใช้?',
            'bloom'       => 'REM',
            'explanation' => '403 Forbidden ใช้เมื่อผู้ใช้ล็อกอินแล้วแต่ไม่มี Permission ที่จำเป็น',
            'max_score'   => 5.00,
            'options'     => [
                ['label' => 'A', 'text' => '201 Created', 'is_correct' => 0, 'sort' => 1],
                ['label' => 'B', 'text' => '403 Forbidden', 'is_correct' => 1, 'sort' => 2],
                ['label' => 'C', 'text' => '404 Not Found', 'is_correct' => 0, 'sort' => 3],
                ['label' => 'D', 'text' => '502 Bad Gateway', 'is_correct' => 0, 'sort' => 4],
            ],
        ],
    ];

    $stmtFindQ = $pdo->prepare("
        SELECT id_questions FROM questions WHERE courses_id = :cid AND text = :txt LIMIT 1
    ");
    $stmtInsQ = $pdo->prepare("
        INSERT INTO questions (
            chapters_id, courses_id, scenario_id, scenario_sort_order,
            bloom_levels_code, type, text, image, explanation,
            manual_max_score, shuffle_options, student_visible, status,
            scoring_logic, created_at, updated_at, deleted_at
        ) VALUES (
            :chap_id, :cid, NULL, NULL,
            :bloom, 'multiple_choice', :txt, NULL, :exp,
            :max_score, 0, 1, 'published',
            'exact_match', NOW(), NOW(), NULL
        )
    ");
    $stmtFindQv = $pdo->prepare("
        SELECT id_question_versions FROM question_versions WHERE questions_id = :qid AND version_no = 1 LIMIT 1
    ");
    $stmtInsQv = $pdo->prepare("
        INSERT INTO question_versions (
            version_no, content_snapshot, bloom_levels_code, parent_version_id,
            created_at, created_by, questions_id, courses_id
        ) VALUES (
            1, :snap, :bloom, NULL,
            NOW(), :by_user, :qid, :cid
        )
    ");
    $stmtInsOpt = $pdo->prepare("
        INSERT IGNORE INTO question_options (
            question_versions_id, label, text, is_correct, sort_order, image
        ) VALUES (
            :qv_id, :lbl, :txt, :is_corr, :sort_ord, NULL
        )
    ");

    $questionVersionIds = [];
    foreach ($sampleQuestions as $sq) {
        $stmtFindQ->execute([':cid' => $courseId, ':txt' => $sq['text']]);
        $qid = $stmtFindQ->fetchColumn();
        if ($qid === false) {
            $stmtInsQ->execute([
                ':chap_id'   => $chapterId,
                ':cid'       => $courseId,
                ':bloom'     => $sq['bloom'],
                ':txt'       => $sq['text'],
                ':exp'       => $sq['explanation'],
                ':max_score' => $sq['max_score'],
            ]);
            $qid = (int)$pdo->lastInsertId();
        } else {
            $qid = (int)$qid;
        }

        $stmtFindQv->execute([':qid' => $qid]);
        $qvid = $stmtFindQv->fetchColumn();
        if ($qvid === false) {
            $snap = json_encode([
                'text'        => $sq['text'],
                'type'        => 'multiple_choice',
                'explanation' => $sq['explanation'],
                'options'     => $sq['options'],
            ], JSON_UNESCAPED_UNICODE);

            $stmtInsQv->execute([
                ':snap'    => $snap,
                ':bloom'   => $sq['bloom'],
                ':by_user' => $teacherId,
                ':qid'     => $qid,
                ':cid'     => $courseId,
            ]);
            $qvid = (int)$pdo->lastInsertId();
        } else {
            $qvid = (int)$qvid;
        }

        foreach ($sq['options'] as $opt) {
            $stmtInsOpt->execute([
                ':qv_id'    => $qvid,
                ':lbl'      => $opt['label'],
                ':txt'      => $opt['text'],
                ':is_corr'  => $opt['is_correct'],
                ':sort_ord' => $opt['sort'],
            ]);
        }

        $questionVersionIds[] = [
            'questions_id'        => $qid,
            'question_version_id' => $qvid,
            'score'               => $sq['max_score'],
        ];
    }

    // =====================================================
    // 13. Seed ชุดข้อสอบ สิทธิ์สอบ Grant และรหัสเข้าสอบ (Exams)
    // =====================================================
    $examTitle = '[SEED] แบบทดสอบย่อยบทที่ 1 (IT401)';
    $stmtFindExam = $pdo->prepare("
        SELECT id_exams FROM exams WHERE course_offerings_id = :oid AND title = :title LIMIT 1
    ");
    $stmtFindExam->execute([':oid' => $offeringId, ':title' => $examTitle]);
    $examId = $stmtFindExam->fetchColumn();

    if ($examId === false) {
        $stmtInsExam = $pdo->prepare("
            INSERT INTO exams (
                course_offerings_id, courses_id, parent_exam_id, created_by,
                kind, title, mode, duration_min, grace_period_min, max_attempts,
                open_at, close_at, show_answer, shuffle_questions,
                require_exam_code, access_code_ttl_min, require_code_on_resume, require_location_consent,
                created_at, updated_at, published_at, exam_snapshot, status, deleted_at
            ) VALUES (
                :oid, :cid, NULL, :by_user,
                'quiz', :title, 'fixed', 60, 5, 2,
                DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(NOW(), INTERVAL 30 DAY), 'after_submit', 0,
                0, 10, 0, 0,
                NOW(), NOW(), NOW(), '{}', 'published', NULL
            )
        ");
        $stmtInsExam->execute([
            ':oid'     => $offeringId,
            ':cid'     => $courseId,
            ':by_user' => $teacherId,
            ':title'   => $examTitle,
        ]);
        $examId = (int)$pdo->lastInsertId();
    } else {
        $examId = (int)$examId;
    }

    // ผูกข้อสอบเข้ากับชุดข้อสอบ
    $stmtFindEq = $pdo->prepare("
        SELECT id_exam_questions FROM exam_questions
        WHERE exams_id = :eid AND question_version_id = :qvid LIMIT 1
    ");
    $stmtNextSort = $pdo->prepare("
        SELECT COALESCE(MAX(sort_order), 0) + 1 FROM exam_questions WHERE exams_id = :eid
    ");
    $stmtInsEq = $pdo->prepare("
        INSERT INTO exam_questions (
            exams_id, questions_id, question_version_id, courses_id, sort_order, score
        ) VALUES (:eid, :qid, :qvid, :cid, :sort_ord, :score)
    ");

    foreach ($questionVersionIds as $qvItem) {
        $stmtFindEq->execute([
            ':eid'  => $examId,
            ':qvid' => $qvItem['question_version_id'],
        ]);
        if ($stmtFindEq->fetchColumn() === false) {
            $stmtNextSort->execute([':eid' => $examId]);
            $nextSort = (int)$stmtNextSort->fetchColumn();
            $stmtInsEq->execute([
                ':eid'      => $examId,
                ':qid'      => $qvItem['questions_id'],
                ':qvid'     => $qvItem['question_version_id'],
                ':cid'      => $courseId,
                ':sort_ord' => $nextSort,
                ':score'    => $qvItem['score'],
            ]);
        }
    }

    // สร้างสิทธิ์สอบและ Grant ให้นิสิตทดสอบเข้าสอบได้ทันที
    $stmtFindElig = $pdo->prepare("
        SELECT id_exam_eligibilities FROM exam_eligibilities WHERE exams_id = :eid AND users_id = :uid LIMIT 1
    ");
    $stmtInsElig = $pdo->prepare("
        INSERT INTO exam_eligibilities (
            exams_id, users_id, sections_id, course_offerings_id,
            status, custom_open_at, custom_close_at, note, created_at
        ) VALUES (
            :eid, :uid, :sid, :oid,
            'eligible', NULL, NULL, 'สิทธิ์สอบเริ่มต้นจาก Seed', NOW()
        )
    ");
    $stmtFindGrant = $pdo->prepare("
        SELECT id_exam_eligibility_grants FROM exam_eligibility_grants
        WHERE exam_eligibilities_id = :elig_id AND grant_type = 'normal' AND status = 'active' LIMIT 1
    ");
    $stmtInsGrant = $pdo->prepare("
        INSERT INTO exam_eligibility_grants (
            exam_eligibilities_id, grant_type, status,
            open_at, close_at, max_attempts, grace_period_min,
            grant_source, reason, approved_by, approved_at, created_at
        ) VALUES (
            :elig_id, 'normal', 'active',
            NULL, NULL, 2, NULL,
            'system', 'สิทธิ์เข้าสอบเริ่มต้นจาก Seed', :by_user, NOW(), NOW()
        )
    ");

    foreach ([$stu02Id, $stu99Id] as $stuId) {
        $stmtFindElig->execute([':eid' => $examId, ':uid' => $stuId]);
        $eligId = $stmtFindElig->fetchColumn();
        if ($eligId === false) {
            $stmtInsElig->execute([
                ':eid' => $examId,
                ':uid' => $stuId,
                ':sid' => $sectionId,
                ':oid' => $offeringId,
            ]);
            $eligId = (int)$pdo->lastInsertId();
        } else {
            $eligId = (int)$eligId;
        }

        $stmtFindGrant->execute([':elig_id' => $eligId]);
        if ($stmtFindGrant->fetchColumn() === false) {
            $stmtInsGrant->execute([
                ':elig_id' => $eligId,
                ':by_user' => $teacherId,
            ]);
        }
    }

    // สร้างรหัสเข้าสอบตัวอย่าง (ไม่ระบุ ttl_minutes เพราะเป็น GENERATED ALWAYS AS STORED ใน v3)
    $stmtFindCode = $pdo->prepare("
        SELECT id_exam_access_codes FROM exam_access_codes
        WHERE exams_id = :eid AND access_code = 'EX401' LIMIT 1
    ");
    $stmtFindCode->execute([':eid' => $examId]);
    if ($stmtFindCode->fetchColumn() === false) {
        $pdo->prepare("
            INSERT INTO exam_access_codes (
                exams_id, sections_id, section_scope_key, access_code, status,
                valid_from, valid_until, created_by, created_at
            ) VALUES (
                :eid, NULL, 0, 'EX401', 'revoked',
                NOW(), DATE_ADD(NOW(), INTERVAL 15 MINUTE), :by_user, NOW()
            )
        ")->execute([
            ':eid'     => $examId,
            ':by_user' => $teacherId,
        ]);
    }

    // =====================================================
    // 13.5 Seed ชุดข้อสอบแบบบังคับยืนยันพิกัด (สำหรับเทสต์ FR-04 & Attempt Flow)
    // =====================================================
    $gpsExamTitle = '[SEED] แบบทดสอบบังคับยืนยันพิกัด (IT401)';
    $stmtFindExam->execute([':oid' => $offeringId, ':title' => $gpsExamTitle]);
    $gpsExamId = $stmtFindExam->fetchColumn();

    if ($gpsExamId === false) {
        $stmtInsGpsExam = $pdo->prepare("
            INSERT INTO exams (
                course_offerings_id, courses_id, parent_exam_id, created_by,
                kind, title, mode, duration_min, grace_period_min, max_attempts,
                open_at, close_at, show_answer, shuffle_questions,
                require_exam_code, access_code_ttl_min, require_code_on_resume, require_location_consent,
                created_at, updated_at, published_at, exam_snapshot, status, deleted_at
            ) VALUES (
                :oid, :cid, NULL, :by_user,
                'quiz', :title, 'fixed', 60, 5, 5,
                DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(NOW(), INTERVAL 30 DAY), 'after_submit', 0,
                0, 10, 0, 1,
                NOW(), NOW(), NOW(), '{}', 'published', NULL
            )
        ");
        $stmtInsGpsExam->execute([
            ':oid'     => $offeringId,
            ':cid'     => $courseId,
            ':by_user' => $teacherId,
            ':title'   => $gpsExamTitle,
        ]);
        $gpsExamId = (int)$pdo->lastInsertId();
    } else {
        $gpsExamId = (int)$gpsExamId;
    }

    $pdo->prepare("
        INSERT IGNORE INTO exam_sections (exams_id, sections_id, course_offerings_id)
        VALUES (:eid, :sid, :oid)
    ")->execute([
        ':eid' => $gpsExamId,
        ':sid' => $sectionId,
        ':oid' => $offeringId,
    ]);

    foreach ($questionVersionIds as $qvItem) {
        $stmtFindEq->execute([
            ':eid'  => $gpsExamId,
            ':qvid' => $qvItem['question_version_id'],
        ]);
        if ($stmtFindEq->fetchColumn() === false) {
            $stmtNextSort->execute([':eid' => $gpsExamId]);
            $nextSort = (int)$stmtNextSort->fetchColumn();
            $stmtInsEq->execute([
                ':eid'      => $gpsExamId,
                ':qid'      => $qvItem['questions_id'],
                ':qvid'     => $qvItem['question_version_id'],
                ':cid'      => $courseId,
                ':sort_ord' => $nextSort,
                ':score'    => $qvItem['score'],
            ]);
        }
    }

    foreach ([$stu02Id, $stu99Id] as $stuId) {
        $stmtFindElig->execute([':eid' => $gpsExamId, ':uid' => $stuId]);
        $eligId = $stmtFindElig->fetchColumn();
        if ($eligId === false) {
            $stmtInsElig->execute([
                ':eid' => $gpsExamId,
                ':uid' => $stuId,
                ':sid' => $sectionId,
                ':oid' => $offeringId,
            ]);
            $eligId = (int)$pdo->lastInsertId();
        } else {
            $eligId = (int)$eligId;
        }

        $stmtFindGrant->execute([':elig_id' => $eligId]);
        if ($stmtFindGrant->fetchColumn() === false) {
            $stmtInsGrant->execute([
                ':elig_id' => $eligId,
                ':by_user' => $teacherId,
            ]);
        }
    }

    // =====================================================
    // 14. Seed ตัวอย่างประวัติการเข้าสู่ระบบ (Login Attempt Logs)
    // =====================================================
    $pdo->prepare("
        INSERT INTO login_attempt_logs (
            users_id, identifier, exams_id, attempts_id,
            login_method, is_success, failure_reason, ip_address, user_agent, attempted_at
        )
        SELECT :uid, 'admin@buu.ac.th', NULL, NULL, 'password', 1, NULL, '127.0.0.1', 'Seed-Script', NOW()
        WHERE NOT EXISTS (
            SELECT 1 FROM login_attempt_logs WHERE identifier = 'admin@buu.ac.th' AND user_agent = 'Seed-Script'
        )
    ")->execute([':uid' => $adminId]);

    $pdo->commit();
    echo "Seed ข้อมูลจำลองสำหรับฐานข้อมูล v3 สำเร็จเรียบร้อยแล้ว (รหัสผ่านทุกบัญชีคือ 123456)\n";
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "Seed ล้มเหลว: " . $e->getMessage() . "\n");
    exit(1);
}

// =====================================================
    // 15. Seed ตารางเรียนตัวอย่าง (Class Schedules - ข้อ 7)
    // =====================================================
    $sampleSchedules = [
        [
            'day_of_week'   => 1, // จันทร์
            'start_time'    => '09:00:00',
            'end_time'      => '11:00:00',
            'room'          => 'IF-301',
            'building'      => 'IF',
            'schedule_type' => 'lecture',
            'note'          => '[SEED] บรรยาย IT401 กลุ่ม 01',
        ],
        [
            'day_of_week'   => 3, // พุธ
            'start_time'    => '13:00:00',
            'end_time'      => '16:00:00',
            'room'          => 'IF-405',
            'building'      => 'IF',
            'schedule_type' => 'lab',
            'note'          => '[SEED] ปฏิบัติการ IT401 กลุ่ม 01',
        ],
    ];

    $stmtFindSched = $pdo->prepare("
        SELECT id_class_schedules FROM class_schedules
        WHERE course_offerings_id = :oid
          AND sections_id = :sid
          AND day_of_week = :dow
          AND start_time = :start_time
          AND deleted_at IS NULL
        LIMIT 1
    ");
    $stmtInsSched = $pdo->prepare("
        INSERT INTO class_schedules (
            course_offerings_id, sections_id, day_of_week,
            start_time, end_time, room, building,
            schedule_type, note, created_by, created_at
        ) VALUES (
            :oid, :sid, :dow,
            :start_time, :end_time, :room, :building,
            :type, :note, :created_by, NOW()
        )
    ");

    foreach ($sampleSchedules as $sc) {
        $stmtFindSched->execute([
            ':oid'        => $offeringId,
            ':sid'        => $sectionId,
            ':dow'        => $sc['day_of_week'],
            ':start_time' => $sc['start_time'],
        ]);
        if ($stmtFindSched->fetchColumn() === false) {
            $stmtInsSched->execute([
                ':oid'        => $offeringId,
                ':sid'        => $sectionId,
                ':dow'        => $sc['day_of_week'],
                ':start_time' => $sc['start_time'],
                ':end_time'   => $sc['end_time'],
                ':room'       => $sc['room'],
                ':building'   => $sc['building'],
                ':type'       => $sc['schedule_type'],
                ':note'       => $sc['note'],
                ':created_by' => $staffId,
            ]);
        }
    }

    // =====================================================
    // 16. Seed ชุดสอบแยกตาม show_answer (after_announce / never)
    // =====================================================
    $policyExams = [
        [
            'title'       => '[SEED] แบบทดสอบซ่อนคะแนน (after_announce)',
            'show_answer' => 'after_announce',
            'status'      => 'published',
        ],
        [
            'title'       => '[SEED] แบบทดสอบไม่แสดงคะแนน (never)',
            'show_answer' => 'never',
            'status'      => 'closed',
        ],
    ];

    $stmtInsPolicyExam = $pdo->prepare("
        INSERT INTO exams (
            course_offerings_id, courses_id, parent_exam_id, created_by,
            kind, title, mode, duration_min, grace_period_min, max_attempts,
            open_at, close_at, show_answer, shuffle_questions,
            require_exam_code, access_code_ttl_min, require_code_on_resume, require_location_consent,
            created_at, updated_at, published_at, exam_snapshot, status, deleted_at
        ) VALUES (
            :oid, :cid, NULL, :by_user,
            'quiz', :title, 'fixed', 60, 5, 2,
            DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_ADD(NOW(), INTERVAL 30 DAY), :show_answer, 0,
            0, 10, 0, 0,
            NOW(), NOW(), NOW(), '{}', :status, NULL
        )
    ");

    foreach ($policyExams as $pe) {
        $stmtFindExam->execute([':oid' => $offeringId, ':title' => $pe['title']]);
        $peId = $stmtFindExam->fetchColumn();
        if ($peId === false) {
            $stmtInsPolicyExam->execute([
                ':oid'         => $offeringId,
                ':cid'         => $courseId,
                ':by_user'     => $teacherId,
                ':title'       => $pe['title'],
                ':show_answer' => $pe['show_answer'],
                ':status'      => $pe['status'],
            ]);
            $peId = (int)$pdo->lastInsertId();
        } else {
            $peId = (int)$peId;
        }

        $pdo->prepare("
            INSERT IGNORE INTO exam_sections (exams_id, sections_id, course_offerings_id)
            VALUES (:eid, :sid, :oid)
        ")->execute([':eid' => $peId, ':sid' => $sectionId, ':oid' => $offeringId]);

        foreach ($questionVersionIds as $qvItem) {
            $stmtFindEq->execute([':eid' => $peId, ':qvid' => $qvItem['question_version_id']]);
            if ($stmtFindEq->fetchColumn() === false) {
                $stmtNextSort->execute([':eid' => $peId]);
                $stmtInsEq->execute([
                    ':eid'      => $peId,
                    ':qid'      => $qvItem['questions_id'],
                    ':qvid'     => $qvItem['question_version_id'],
                    ':cid'      => $courseId,
                    ':sort_ord' => (int)$stmtNextSort->fetchColumn(),
                    ':score'    => $qvItem['score'],
                ]);
            }
        }

        foreach ([$stu02Id, $stu99Id] as $stuId) {
            $stmtFindElig->execute([':eid' => $peId, ':uid' => $stuId]);
            $eligId = $stmtFindElig->fetchColumn();
            if ($eligId === false) {
                $stmtInsElig->execute([
                    ':eid' => $peId,
                    ':uid' => $stuId,
                    ':sid' => $sectionId,
                    ':oid' => $offeringId,
                ]);
                $eligId = (int)$pdo->lastInsertId();
            } else {
                $eligId = (int)$eligId;
            }

            $stmtFindGrant->execute([':elig_id' => $eligId]);
            if ($stmtFindGrant->fetchColumn() === false) {
                $stmtInsGrant->execute([
                    ':elig_id' => $eligId,
                    ':by_user' => $teacherId,
                ]);
            }
        }
    }

    // =====================================================
    // 17. Seed Grant สอบซ่อม (make_up) พร้อม score_cap_policy
    //     - student02: half
    //     - stu.test : pass_threshold
    // =====================================================
    $makeupConfigs = [
        ['uid' => $stu02Id, 'policy' => 'half'],
        ['uid' => $stu99Id, 'policy' => 'pass_threshold'],
    ];

    $stmtFindMakeup = $pdo->prepare("
        SELECT id_exam_eligibility_grants FROM exam_eligibility_grants
        WHERE exam_eligibilities_id = :elig_id
          AND grant_type = 'make_up'
          AND score_cap_policy = :policy
        LIMIT 1
    ");
    $stmtInsMakeup = $pdo->prepare("
        INSERT INTO exam_eligibility_grants (
            exam_eligibilities_id, grant_type, status,
            open_at, close_at, max_attempts, grace_period_min, score_cap_policy,
            grant_source, reason, approved_by, approved_at, created_at
        ) VALUES (
            :elig_id, 'make_up', 'active',
            DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(NOW(), INTERVAL 30 DAY), 1, NULL, :policy,
            'direct', :reason, :by_user, NOW(), NOW()
        )
    ");

    foreach ($makeupConfigs as $mc) {
        $stmtFindElig->execute([':eid' => $examId, ':uid' => $mc['uid']]);
        $eligId = $stmtFindElig->fetchColumn();
        if ($eligId === false) {
            continue;
        }
        $eligId = (int)$eligId;

        $stmtFindMakeup->execute([':elig_id' => $eligId, ':policy' => $mc['policy']]);
        if ($stmtFindMakeup->fetchColumn() === false) {
            $stmtInsMakeup->execute([
                ':elig_id' => $eligId,
                ':policy'  => $mc['policy'],
                ':reason'  => '[SEED] สิทธิ์สอบซ่อมทดสอบเพดานคะแนน (' . $mc['policy'] . ')',
                ':by_user' => $teacherId,
            ]);
        }
    }
