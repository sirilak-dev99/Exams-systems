<?php

declare(strict_types=1);

final class StudentRegistryService
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * ค้นหาข้อมูลนิสิตและรายวิชาจากรหัสนิสิต (8 หลัก)
     * ตรวจสอบว่ามีบัญชีในระบบหรือยัง และคืนรายวิชาที่จับคู่กับ course_offerings/sections
     */
    /** @return array<string, mixed> */
    public function lookupByStudentCode(string $studentCode, ?int $academicTermId = null): array
    {
        $code = trim($studentCode);
        if (!preg_match('/^[0-9]{8}$/', $code)) {
            return ['error' => [422, 'INVALID_STUDENT_CODE', 'student_code ต้องเป็นตัวเลข 8 หลัก']];
        }

        // 1) เช็กว่ามีบัญชีใน users แล้วหรือยัง
        $stmtUser = $this->db->prepare("
            SELECT id_users, email, student_code, display_name, active
            FROM users
            WHERE student_code = :code
              AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmtUser->execute([':code' => $code]);
        $existingUser = $stmtUser->fetch() ?: null;

        // 2) ดึงข้อมูลจากแหล่งต้นทาง (ตอนนี้ใช้ข้อมูลภายใน / mock hook สำหรับต่อ API ระบบทะเบียนภายนอก)
        $sourceData = $this->fetchFromSource($code, $existingUser, $academicTermId);

        // 3) จับคู่รายวิชากับ course_offerings / sections ในระบบ
        $matchedCourses = [];
        $unmatchedCount = 0;

        foreach ($sourceData['courses'] as $c) {
            $match = $this->matchCourseOffering(
                (string)$c['course_code'],
                $c['section_no'] ?? null,
                $academicTermId ?? ($c['academic_terms_id'] ?? null)
            );

            if ($match === null) {
                $unmatchedCount++;
            }

            $matchedCourses[] = [
                'course_code'         => $c['course_code'],
                'course_name'         => $c['course_name'] ?? ($match['course_name'] ?? null),
                'section_no'          => $c['section_no'] ?? ($match['section_no'] ?? null),
                'matched'             => $match !== null,
                'course_offerings_id' => $match['id_course_offerings'] ?? null,
                'section_id'          => $match['id_sections'] ?? null,
                'academic_terms_id'   => $match['academic_terms_id'] ?? $academicTermId,
                'term_label'          => $match['term_label'] ?? null,
            ];
        }

        return [
            'data' => [
                'student_code'   => $code,
                'account_exists' => $existingUser !== null,
                'existing_user'  => $existingUser ? [
                    'id_users'     => (int)$existingUser['id_users'],
                    'email'        => $existingUser['email'],
                    'display_name' => $existingUser['display_name'],
                    'active'       => (int)$existingUser['active'] === 1,
                ] : null,
                'profile'        => $sourceData['profile'],
                'courses'        => $matchedCourses,
                'summary'        => [
                    'total_courses'     => count($matchedCourses),
                    'matched_courses'   => count($matchedCourses) - $unmatchedCount,
                    'unmatched_courses' => $unmatchedCount,
                ],
                'source'         => 'internal_db', // เปลี่ยนเป็น 'registrar_api' เมื่อต่อ API จริง
            ],
        ];
    }

    /**
     * เปรียบเทียบและ sync รายวิชาของนิสิตในเทอมที่ระบุ
     * ถ้าระบุ $dryRun = true จะคืนเฉพาะ diff (added, dropped, unchanged) โดยไม่แก้ DB
     */
    /**
     * @param array<int, array<string, mixed>> $incomingCoursePairs
     * @return array<string, mixed>
     */
    public function syncCourses(
        int $userId,
        int $enrollmentId,
        int $academicTermId,
        array $incomingCoursePairs,
        bool $dryRun = true,
        bool $useTransaction = true
    ): array {
        // ดึงรายวิชาที่ลงทะเบียนอยู่ปัจจุบันในเทอมนี้
        $stmtCurr = $this->db->prepare("
            SELECT
                cm.id_course_members,
                cm.course_offerings_id,
                cm.section_id,
                cm.enrollment_status,
                c.code AS course_code,
                c.name AS course_name,
                s.section_no
            FROM course_members cm
            JOIN sections s ON s.id_sections = cm.section_id
            JOIN course_offerings co ON co.id_course_offerings = cm.course_offerings_id
            JOIN courses c ON c.id_courses = co.courses_id
            WHERE cm.user_id = :uid
              AND co.academic_terms_id = :term_id
        ");
        $stmtCurr->execute([
            ':uid'     => $userId,
            ':term_id' => $academicTermId,
        ]);

        $currentByOffering = [];
        foreach ($stmtCurr->fetchAll() as $row) {
            $currentByOffering[(int)$row['course_offerings_id']] = $row;
        }

        // จับคู่รายการที่ส่งเข้ามา
        $incomingByOffering = [];
        $unmatched = [];
        foreach ($incomingCoursePairs as $item) {
            $code = strtoupper(trim((string)($item['course_code'] ?? '')));
            $sec  = isset($item['section_no']) ? trim((string)$item['section_no']) : null;
            if ($code === '') {
                continue;
            }
            $match = $this->matchCourseOffering($code, $sec, $academicTermId);
            if ($match === null) {
                $unmatched[] = ['course_code' => $code, 'section_no' => $sec];
                continue;
            }
            $incomingByOffering[(int)$match['id_course_offerings']] = $match;
        }

        $added     = [];
        $dropped   = [];
        $unchanged = [];

        foreach ($incomingByOffering as $coId => $inc) {
            if (!isset($currentByOffering[$coId])) {
                $added[] = $inc;
            } elseif ($currentByOffering[$coId]['enrollment_status'] === 'dropped') {
                $added[] = $inc; // ลงกลับเข้ามาใหม่
            } else {
                $unchanged[] = $currentByOffering[$coId];
            }
        }

        foreach ($currentByOffering as $coId => $curr) {
            if ($curr['enrollment_status'] === 'enrolled' && !isset($incomingByOffering[$coId])) {
                $dropped[] = $curr;
            }
        }

        if ($dryRun) {
            return [
                'data' => [
                    'dry_run'   => true,
                    'added'     => $added,
                    'dropped'   => $dropped,
                    'unchanged' => $unchanged,
                    'unmatched' => $unmatched,
                ],
            ];
        }

        // บันทึกจริงใน Transaction เดียว
        $stmtPv = $this->db->prepare("
            SELECT program_versions_id FROM student_program_enrollments WHERE id_enrollments = :eid LIMIT 1
        ");
        $stmtPv->execute([':eid' => $enrollmentId]);
        $pvId = $stmtPv->fetchColumn();
        if ($pvId === false) {
            return ['error' => [404, 'ENROLLMENT_NOT_FOUND', 'ไม่พบข้อมูลการลงทะเบียนหลักสูตร']];
        }

        if ($useTransaction) {
            $this->db->beginTransaction();
        }
        try {
            $stmtAdd = $this->db->prepare("
                INSERT INTO course_members (
                    user_id, enrollments_id, program_versions_id, section_id,
                    course_offerings_id, enrollment_status, enrolled_at
                ) VALUES (
                    :uid, :eid, :pv_id, :sec_id, :co_id, 'enrolled', NOW()
                )
                ON DUPLICATE KEY UPDATE
                    section_id = VALUES(section_id),
                    enrollment_status = 'enrolled',
                    dropped_at = NULL
            ");
            foreach ($added as $a) {
                $stmtAdd->execute([
                    ':uid'    => $userId,
                    ':eid'    => $enrollmentId,
                    ':pv_id'  => (int)$pvId,
                    ':sec_id' => (int)$a['id_sections'],
                    ':co_id'  => (int)$a['id_course_offerings'],
                ]);
            }

            $stmtDrop = $this->db->prepare("
                UPDATE course_members
                SET enrollment_status = 'dropped',
                    dropped_at = NOW()
                WHERE id_course_members = :cm_id
            ");
            foreach ($dropped as $d) {
                $stmtDrop->execute([':cm_id' => (int)$d['id_course_members']]);
            }

            if ($useTransaction) {
                $this->db->commit();
            }

            return [
                'data' => [
                    'dry_run'       => false,
                    'added_count'   => count($added),
                    'dropped_count' => count($dropped),
                    'added'         => $added,
                    'dropped'       => $dropped,
                    'unmatched'     => $unmatched,
                ],
            ];
        } catch (Throwable $e) {
            if ($useTransaction && $this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * จุดเชื่อมแหล่งข้อมูลต้นทาง:
     * ตอนนี้อ่านจากฐานข้อมูลภายใน — หากมี API ระบบทะเบียนจริงในอนาคต ให้แก้เฉพาะเมธอดนี้
     */
    /**
     * @param array<string, mixed> $existingUser
     * @return array<string, mixed>
     */
    private function fetchFromSource(string $studentCode, ?array $existingUser, ?int $academicTermId): array
    {
        $profile = [
            'student_code' => $studentCode,
            'email'        => $existingUser['email'] ?? ($studentCode . '@go.buu.ac.th'),
            'display_name' => $existingUser['display_name'] ?? null,
        ];

        $courses = [];
        if ($existingUser !== null) {
            $sql = "
                SELECT
                    c.code AS course_code,
                    c.name AS course_name,
                    s.section_no,
                    co.academic_terms_id
                FROM course_members cm
                JOIN sections s ON s.id_sections = cm.section_id
                JOIN course_offerings co ON co.id_course_offerings = cm.course_offerings_id
                JOIN courses c ON c.id_courses = co.courses_id
                WHERE cm.user_id = :uid
                    AND cm.enrollment_status = 'enrolled'
            ";
            $params = [':uid' => (int)$existingUser['id_users']];
            if ($academicTermId !== null) {
                $sql .= " AND co.academic_terms_id = :term_id";
                $params[':term_id'] = $academicTermId;
            }
            $stmt = $this->db->prepare($sql);
            $stmt->execute($params);
            $courses = $stmt->fetchAll();
        }

        return [
            'profile' => $profile,
            'courses' => $courses,
        ];
    }


    /** @return array<string, mixed>|null */
    private function matchCourseOffering(string $courseCode, ?string $sectionNo, ?int $academicTermId): ?array
    {
        $sql = "
            SELECT
                co.id_course_offerings,
                co.academic_terms_id,
                s.id_sections,
                s.section_no,
                c.code AS course_code,
                c.name AS course_name,
                CONCAT(at.term_no, '/', at.academic_year) AS term_label
            FROM course_offerings co
            JOIN courses c ON c.id_courses = co.courses_id
            JOIN sections s ON s.course_offerings_id = co.id_course_offerings
            JOIN academic_terms at ON at.id_academic_terms = co.academic_terms_id
            WHERE UPPER(c.code) = :code
              AND c.deleted_at IS NULL
        ";
        $params = [':code' => strtoupper(trim($courseCode))];

        if ($academicTermId !== null) {
            $sql .= " AND co.academic_terms_id = :term_id";
            $params[':term_id'] = $academicTermId;
        }
        if ($sectionNo !== null && $sectionNo !== '') {
            $sql .= " AND s.section_no = :sec_no";
            $params[':sec_no'] = $sectionNo;
        }

        $sql .= " ORDER BY co.id_course_offerings DESC, s.id_sections ASC LIMIT 1";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch();

        return $row ?: null;
    }
}
