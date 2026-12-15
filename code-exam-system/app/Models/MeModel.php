<?php

declare(strict_types=1);

final class MeModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * 1. GET /me/courses
     * รายวิชาที่นิสิตลงทะเบียน แยกตามภาคเรียน พร้อมกลุ่มเรียนและอาจารย์ผู้สอน
     */
    public function getMyCoursesGroupedByTerm(int $userId, ?int $termId = null, bool $includeDropped = false): array
    {
        $sql = "
            SELECT
                at.id_academic_terms,
                at.academic_year,
                at.term_no,
                at.start_date,
                at.end_date,
                at.status AS term_status,
                cm.id_course_members,
                cm.enrollment_status,
                cm.enrolled_at,
                cm.dropped_at,
                co.id_course_offerings,
                co.status AS offering_status,
                co.pass_percent,
                s.id_sections,
                s.section_no,
                c.id_courses,
                c.code AS course_code,
                c.name AS course_name
            FROM course_members cm
            JOIN sections s ON s.id_sections = cm.section_id
            JOIN course_offerings co ON co.id_course_offerings = cm.course_offerings_id
            JOIN courses c ON c.id_courses = co.courses_id
            JOIN academic_terms at ON at.id_academic_terms = co.academic_terms_id
            WHERE cm.user_id = :uid
              AND c.deleted_at IS NULL
        ";

        $params = [':uid' => $userId];

        if (!$includeDropped) {
            $sql .= " AND cm.enrollment_status <> 'dropped'";
        }

        if ($termId !== null) {
            $sql .= " AND at.id_academic_terms = :term_id";
            $params[':term_id'] = $termId;
        }

        $sql .= " ORDER BY at.academic_year DESC, at.term_no DESC, c.code ASC, s.section_no ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        if ($rows === []) {
            return [];
        }

        $sectionIds = array_values(array_unique(array_map(
            static fn(array $r): int => (int)$r['id_sections'],
            $rows
        )));
        $staffBySection = $this->getInstructorsBySectionIds($sectionIds);

        $grouped = [];
        foreach ($rows as $r) {
            $tid = (int)$r['id_academic_terms'];
            if (!isset($grouped[$tid])) {
                $grouped[$tid] = [
                    'id_academic_terms' => $tid,
                    'academic_year'     => (int)$r['academic_year'],
                    'term_no'           => (int)$r['term_no'],
                    'term_label'        => $r['term_no'] . '/' . $r['academic_year'],
                    'start_date'        => $r['start_date'],
                    'end_date'          => $r['end_date'],
                    'status'            => $r['term_status'],
                    'courses'           => [],
                ];
            }

            $sid = (int)$r['id_sections'];
            $grouped[$tid]['courses'][] = [
                'id_course_members'   => (int)$r['id_course_members'],
                'enrollment_status'   => $r['enrollment_status'],
                'enrolled_at'         => $r['enrolled_at'],
                'dropped_at'          => $r['dropped_at'],
                'id_courses'          => (int)$r['id_courses'],
                'course_code'         => $r['course_code'],
                'course_name'         => $r['course_name'],
                'id_course_offerings' => (int)$r['id_course_offerings'],
                'offering_status'     => $r['offering_status'],
                'pass_percent'        => $r['pass_percent'] !== null ? (float)$r['pass_percent'] : null,
                'id_sections'         => $sid,
                'section_no'          => $r['section_no'],
                'instructors'         => $staffBySection[$sid] ?? [],
            ];
        }

        return array_values($grouped);
    }
    /**
     * 1.1 GET /me/courses/{id}/learning-contents
     * เนื้อหาการเรียนที่เผยแพร่แล้ว (published) เฉพาะรายวิชาที่นิสิตลงทะเบียน
     */
    public function getMyCourseLearningContents(int $userId, int $courseId): array
    {
        $stmtCourse = $this->db->prepare("
            SELECT id_courses, code, name
            FROM courses
            WHERE id_courses = :cid
              AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmtCourse->execute([':cid' => $courseId]);
        $course = $stmtCourse->fetch();

        if (!$course) {
            return ['error' => [404, 'COURSE_NOT_FOUND', 'ไม่พบข้อมูลรายวิชา']];
        }

        $stmtEnrolled = $this->db->prepare("
            SELECT 1
            FROM course_members cm
            JOIN course_offerings co ON co.id_course_offerings = cm.course_offerings_id
            WHERE cm.user_id = :uid
              AND co.courses_id = :cid
              AND cm.enrollment_status <> 'dropped'
            LIMIT 1
        ");
        $stmtEnrolled->execute([
            ':uid' => $userId,
            ':cid' => $courseId,
        ]);

        if (!$stmtEnrolled->fetchColumn()) {
            return ['error' => [403, 'FORBIDDEN', 'คุณไม่ได้ลงทะเบียนในรายวิชานี้']];
        }

        $stmt = $this->db->prepare("
            SELECT
                id_learning_contents,
                courses_id,
                title,
                content_type,
                content_body,
                source_url,
                description,
                status,
                created_at,
                updated_at
            FROM learning_contents
            WHERE courses_id = :cid
              AND status = 'published'
            ORDER BY id_learning_contents DESC
        ");
        $stmt->execute([':cid' => $courseId]);
        $rows = $stmt->fetchAll();

        if ($rows === []) {
            return [
                'data' => [
                    'course' => [
                        'id_courses' => (int)$course['id_courses'],
                        'code'       => $course['code'],
                        'name'       => $course['name'],
                    ],
                    'learning_contents' => [],
                ],
            ];
        }

        $contentIds = array_map(static fn(array $r): int => (int)$r['id_learning_contents'], $rows);
        $ph = implode(',', array_fill(0, count($contentIds), '?'));

        // ดึงไฟล์แนบทั้งหมดของเนื้อหาชุดนี้
        $stmtAtt = $this->db->prepare("
            SELECT
                id_learning_content_attachments,
                learning_content_id,
                file_name,
                file_url,
                file_type,
                sort_order
            FROM learning_content_attachments
            WHERE learning_content_id IN ({$ph})
            ORDER BY sort_order ASC, id_learning_content_attachments ASC
        ");
        $stmtAtt->execute($contentIds);
        $attMap = [];
        foreach ($stmtAtt->fetchAll() as $a) {
            $cid = (int)$a['learning_content_id'];
            $attMap[$cid][] = [
                'id_learning_content_attachments' => (int)$a['id_learning_content_attachments'],
                'file_name'                       => $a['file_name'],
                'file_url'                        => $a['file_url'],
                'file_type'                       => $a['file_type'],
                'sort_order'                      => (int)$a['sort_order'],
            ];
        }

        // ดึงแนวคิดหลักและแนวคิดรองที่ผูกไว้
        $stmtMain = $this->db->prepare("
            SELECT learning_content_id, main_concepts_id
            FROM learning_content_main_concepts
            WHERE learning_content_id IN ({$ph})
            ORDER BY main_concepts_id ASC
        ");
        $stmtMain->execute($contentIds);
        $mainMap = [];
        foreach ($stmtMain->fetchAll() as $m) {
            $mainMap[(int)$m['learning_content_id']][] = (int)$m['main_concepts_id'];
        }

        $stmtSub = $this->db->prepare("
            SELECT learning_content_id, sub_concepts_id
            FROM learning_content_sub_concepts
            WHERE learning_content_id IN ({$ph})
            ORDER BY sub_concepts_id ASC
        ");
        $stmtSub->execute($contentIds);
        $subMap = [];
        foreach ($stmtSub->fetchAll() as $s) {
            $subMap[(int)$s['learning_content_id']][] = (int)$s['sub_concepts_id'];
        }

        $items = [];
        foreach ($rows as $r) {
            $cid = (int)$r['id_learning_contents'];
            $items[] = [
                'id_learning_contents' => $cid,
                'courses_id'           => (int)$r['courses_id'],
                'title'                => $r['title'],
                'content_type'         => $r['content_type'],
                'content_body'         => $r['content_body'],
                'source_url'           => $r['source_url'],
                'description'          => $r['description'],
                'status'               => $r['status'],
                'created_at'           => $r['created_at'],
                'updated_at'           => $r['updated_at'],
                'attachments'          => $attMap[$cid] ?? [],
                'main_concept_ids'     => $mainMap[$cid] ?? [],
                'sub_concept_ids'      => $subMap[$cid] ?? [],
            ];
        }

        return [
            'data' => [
                'course' => [
                    'id_courses' => (int)$course['id_courses'],
                    'code'       => $course['code'],
                    'name'       => $course['name'],
                ],
                'learning_contents' => $items,
            ],
        ];
    }

    /**
     * 2. GET /me/exams
     * ชุดสอบที่มีสิทธิ์ พร้อมสถานะ (open / upcoming / completed / closed)
     * ช่วงเวลา จำนวนครั้งที่ใช้ไป และเงื่อนไขการเข้าสอบ (รหัสเข้าสอบ / GPS)
     */
    public function getMyExams(int $userId, ?string $statusFilter = null, ?int $courseId = null): array
    {
        $sql = "
            SELECT
                e.id_exams,
                e.courses_id,
                e.course_offerings_id,
                e.kind,
                e.title,
                e.mode,
                e.duration_min,
                e.grace_period_min,
                e.max_attempts AS exam_max_attempts,
                e.open_at AS exam_open_at,
                e.close_at AS exam_close_at,
                e.show_answer,
                e.require_exam_code,
                e.require_code_on_resume,
                e.require_location_consent,
                e.status AS exam_status,
                c.code AS course_code,
                c.name AS course_name,
                s.id_sections,
                s.section_no,
                ee.id_exam_eligibilities,
                ee.custom_open_at,
                ee.custom_close_at,
                g.id_exam_eligibility_grants AS active_grant_id,
                g.grant_type,
                g.open_at AS grant_open_at,
                g.close_at AS grant_close_at,
                g.max_attempts AS grant_max_attempts,
                (
                    SELECT COUNT(*)
                    FROM attempts a
                    WHERE a.exams_id = e.id_exams
                      AND a.users_id = ee.users_id
                      AND a.status <> 'cancelled'
                ) AS attempts_used,
                (
                    SELECT COUNT(*)
                    FROM attempts a
                    WHERE a.exams_id = e.id_exams
                      AND a.users_id = ee.users_id
                      AND a.status IN ('submitted', 'auto_submitted')
                ) AS submitted_count,
                (
                    SELECT a.id_attempts
                    FROM attempts a
                    WHERE a.exams_id = e.id_exams
                      AND a.users_id = ee.users_id
                      AND a.status = 'in_progress'
                    ORDER BY a.attempt_no DESC
                    LIMIT 1
                ) AS active_attempt_id
            FROM exam_eligibilities ee
            JOIN exams e ON e.id_exams = ee.exams_id
            JOIN courses c ON c.id_courses = e.courses_id
            JOIN sections s ON s.id_sections = ee.sections_id
            LEFT JOIN exam_eligibility_grants g ON g.id_exam_eligibility_grants = (
                SELECT g2.id_exam_eligibility_grants
                FROM exam_eligibility_grants g2
                WHERE g2.exam_eligibilities_id = ee.id_exam_eligibilities
                  AND g2.status = 'active'
                ORDER BY g2.id_exam_eligibility_grants DESC
                LIMIT 1
            )
            WHERE ee.users_id = :uid
              AND ee.status = 'eligible'
              AND e.deleted_at IS NULL
              AND c.deleted_at IS NULL
              AND e.status IN ('published', 'closed')
        ";

        $params = [':uid' => $userId];

        if ($courseId !== null) {
            $sql .= " AND e.courses_id = :cid";
            $params[':cid'] = $courseId;
        }

        $sql .= " ORDER BY COALESCE(g.open_at, ee.custom_open_at, e.open_at) DESC, e.id_exams DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $nowTs = time();
        $result = [];

        foreach ($rows as $r) {
            $effectiveOpen  = $r['grant_open_at'] ?? $r['custom_open_at'] ?? $r['exam_open_at'];
            $effectiveClose = $r['grant_close_at'] ?? $r['custom_close_at'] ?? $r['exam_close_at'];
            $maxAttempts    = $r['grant_max_attempts'] !== null
                ? (int)$r['grant_max_attempts']
                : (int)$r['exam_max_attempts'];

            $attemptsUsed    = (int)$r['attempts_used'];
            $submittedCount  = (int)$r['submitted_count'];
            $activeAttemptId = $r['active_attempt_id'] !== null ? (int)$r['active_attempt_id'] : null;
            $attemptsUsed    = (int)$r['attempts_used'];
            $submittedCount  = (int)$r['submitted_count'];
            $activeAttemptId = $r['active_attempt_id'] !== null ? (int)$r['active_attempt_id'] : null;

            if ($activeAttemptId !== null) {
                $attemptModel = new AttemptModel();
                $activeAttemptRow = $attemptModel->findAttemptForUser($activeAttemptId, $userId);
                $examRowForCheck  = $attemptModel->findExamById((int)$r['id_exams']);
                if ($activeAttemptRow !== null && $examRowForCheck !== null) {
                    $fallback = $attemptModel->autoSubmitIfExpired($activeAttemptRow, $examRowForCheck);
                    if (!empty($fallback['submitted'])) {
                        $activeAttemptId = null;
                        $submittedCount++;
                    }
                }
            }

            $remaining       = max(0, $maxAttempts - $attemptsUsed);

            $openTs  = strtotime((string)$effectiveOpen);
            $closeTs = strtotime((string)$effectiveClose);

            if ($activeAttemptId !== null && $r['exam_status'] === 'published' && $nowTs <= $closeTs) {
                $studentStatus = 'open';
            } elseif ($r['exam_status'] === 'published' && $nowTs < $openTs) {
                $studentStatus = 'upcoming';
            } elseif ($r['exam_status'] === 'published' && $nowTs >= $openTs && $nowTs <= $closeTs && $remaining > 0) {
                $studentStatus = 'open';
            } elseif ($submittedCount > 0) {
                $studentStatus = 'completed';
            } else {
                $studentStatus = 'closed';
            }

            if ($statusFilter !== null && $studentStatus !== $statusFilter) {
                continue;
            }

            $result[] = [
                'id_exams'                 => (int)$r['id_exams'],
                'courses_id'               => (int)$r['courses_id'],
                'course_code'              => $r['course_code'],
                'course_name'              => $r['course_name'],
                'id_sections'              => (int)$r['id_sections'],
                'section_no'               => $r['section_no'],
                'kind'                     => $r['kind'],
                'title'                    => $r['title'],
                'mode'                     => $r['mode'],
                'duration_min'             => (int)$r['duration_min'],
                'grace_period_min'         => (int)$r['grace_period_min'],
                'open_at'                  => $effectiveOpen,
                'close_at'                 => $effectiveClose,
                'exam_status'              => $r['exam_status'],
                'student_status'           => $studentStatus,
                'attempts_used'            => $attemptsUsed,
                'submitted_count'          => $submittedCount,
                'max_attempts'             => $maxAttempts,
                'remaining_attempts'       => $remaining,
                'active_attempt_id'        => $activeAttemptId,
                'require_exam_code'        => (bool)((int)$r['require_exam_code'] === 1),
                'require_code_on_resume'   => (bool)((int)$r['require_code_on_resume'] === 1),
                'require_location_consent' => (bool)((int)$r['require_location_consent'] === 1),
                'show_answer'              => $r['show_answer'],
            ];
        }

        return $result;
    }

    /**
     * 3. GET /me/results
     * ผลสอบที่ส่งแล้ว ซ่อนคะแนนหรือเฉลยตาม show_answer ของชุดสอบ
     */
    public function getMyResults(int $userId, ?int $examId = null): array
    {
        $sql = "
            SELECT
                a.id_attempts,
                a.exams_id,
                a.attempt_no,
                a.started_at,
                a.submitted_at,
                a.status AS attempt_status,
                a.score,
                a.max_score,
                e.title AS exam_title,
                e.kind AS exam_kind,
                e.show_answer,
                e.close_at AS exam_close_at,
                e.status AS exam_status,
                (
                    SELECT MAX(COALESCE(g.close_at, ee.custom_close_at))
                    FROM exam_eligibilities ee
                    LEFT JOIN exam_eligibility_grants g
                        ON g.exam_eligibilities_id = ee.id_exam_eligibilities
                        AND g.status = 'active'
                    WHERE ee.exams_id = e.id_exams
                        AND ee.status = 'eligible'
                ) AS max_grant_close_at,
                c.id_courses,
                c.code AS course_code,
                c.name AS course_name,
                s.section_no,
                (
                    SELECT COUNT(*)
                    FROM attempt_answers aa
                    JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
                    JOIN questions q ON q.id_questions = eq.questions_id
                    WHERE aa.attempts_id = a.id_attempts
                        AND q.type IN ('short_answer', 'essay', 'matching')
                        AND aa.score IS NULL
                        AND TRIM(COALESCE(aa.answer_text, '')) <> ''
                ) AS pending_manual
            FROM attempts a
            JOIN exams e ON e.id_exams = a.exams_id
            JOIN courses c ON c.id_courses = e.courses_id
            LEFT JOIN sections s ON s.id_sections = a.sections_id
            WHERE a.users_id = :uid
                AND a.status IN ('submitted', 'auto_submitted')
                AND e.deleted_at IS NULL
        ";

        $params = [':uid' => $userId];

        if ($examId !== null) {
            $sql .= " AND a.exams_id = :eid";
            $params[':eid'] = $examId;
        }

        $sql .= " ORDER BY a.submitted_at DESC, a.id_attempts DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $results = [];
        foreach ($rows as $r) {
            $policy  = $this->evaluateAnswerVisibility($r);
            $canView = $policy['can_view'];
            $pendingManual = (int)($r['pending_manual'] ?? 0);
            $isFinalized   = ($pendingManual === 0);

            $scoreVal = ($canView && $isFinalized && $r['score'] !== null) ? round((float)$r['score'], 2) : null;
            $maxVal   = ($canView && $isFinalized && $r['max_score'] !== null) ? round((float)$r['max_score'], 2) : null;
            $percent  = ($canView && $isFinalized && $scoreVal !== null && $maxVal !== null && $maxVal > 0)
                ? round(($scoreVal / $maxVal) * 100, 2)
                : null;

            $results[] = [
                'id_attempts'        => (int)$r['id_attempts'],
                'exams_id'           => (int)$r['exams_id'],
                'exam_title'         => $r['exam_title'],
                'exam_kind'          => $r['exam_kind'],
                'id_courses'         => (int)$r['id_courses'],
                'course_code'        => $r['course_code'],
                'course_name'        => $r['course_name'],
                'section_no'         => $r['section_no'],
                'attempt_no'         => (int)$r['attempt_no'],
                'attempt_status'     => $r['attempt_status'],
                'submitted_at'       => $r['submitted_at'],
                'show_answer'        => $r['show_answer'],
                'score_visible'      => $canView,
                'visibility_reason'  => $policy['reason'],
                'score'              => $scoreVal,
                'max_score'          => $maxVal,
                'percent'            => $percent,
                'pending_manual'     => (int)($r['pending_manual'] ?? 0),
                'is_score_final' => $canView && $isFinalized,
            ];
        }

        return $results;
    }

    /**
     * 4. GET /me/results/{attemptId}
     * ผลสอบรายข้อของ Attempt ที่เป็นของนิสิตคนนั้น (ใช้กฎ show_answer เดียวกัน)
     */
    public function getMyResultDetail(int $userId, int $attemptId): array
    {
        $stmt = $this->db->prepare("
            SELECT
                a.id_attempts,
                a.users_id,
                a.exams_id,
                a.attempt_no,
                a.started_at,
                a.submitted_at,
                a.status AS attempt_status,
                a.score,
                a.max_score,
                e.title AS exam_title,
                e.kind AS exam_kind,
                e.show_answer,
                e.close_at AS exam_close_at,
                e.status AS exam_status,
                (
                    SELECT MAX(COALESCE(g.close_at, ee.custom_close_at))
                    FROM exam_eligibilities ee
                    LEFT JOIN exam_eligibility_grants g
                        ON g.exam_eligibilities_id = ee.id_exam_eligibilities
                        AND g.status = 'active'
                    WHERE ee.exams_id = e.id_exams
                        AND ee.status = 'eligible'
                ) AS max_grant_close_at,
                c.id_courses,
                c.code AS course_code,
                c.name AS course_name,
                s.section_no
            FROM attempts a
            JOIN exams e ON e.id_exams = a.exams_id
            JOIN courses c ON c.id_courses = e.courses_id
            LEFT JOIN sections s ON s.id_sections = a.sections_id
            WHERE a.id_attempts = :aid
                AND e.deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':aid' => $attemptId]);
        $att = $stmt->fetch();

        if (!$att) {
            return ['error' => [404, 'ATTEMPT_NOT_FOUND', 'ไม่พบข้อมูลรอบการสอบ']];
        }

        if ((int)$att['users_id'] !== $userId) {
            return ['error' => [403, 'FORBIDDEN', 'ไม่มีสิทธิ์เข้าถึงผลสอบของผู้อื่น']];
        }

        if (!in_array((string)$att['attempt_status'], ['submitted', 'auto_submitted'], true)) {
            return ['error' => [422, 'ATTEMPT_NOT_SUBMITTED', 'รอบการสอบนี้ยังไม่ได้ส่งข้อสอบ']];
        }

        $policy  = $this->evaluateAnswerVisibility($att);
        $canView = $policy['can_view'];

        $stmtItems = $this->db->prepare("
            SELECT
                eq.id_exam_questions,
                eq.sort_order,
                eq.score AS question_max_score,
                q.id_questions,
                q.type AS question_type,
                q.text AS question_text,
                q.explanation,
                aa.id_attempt_answers,
                aa.question_version_id,
                aa.answer_text,
                aa.answered_at,
                aa.is_correct,
                aa.score AS earned_score
            FROM exam_questions eq
            JOIN questions q ON q.id_questions = eq.questions_id
            LEFT JOIN attempt_answers aa
                ON aa.attempts_id = :aid
                AND aa.exam_question_id = eq.id_exam_questions
            WHERE eq.exams_id = :eid
            ORDER BY eq.sort_order ASC, eq.id_exam_questions ASC
        ");
        $stmtItems->execute([
            ':aid' => $attemptId,
            ':eid' => (int)$att['exams_id'],
        ]);
        $rawItems = $stmtItems->fetchAll();

        // ดึงตัวเลือกทั้งหมดของเวอร์ชันข้อสอบที่เกี่ยวข้อง (กรณีเปิดเผยเฉลย)
        $versionIds = array_values(array_unique(array_filter(array_map(
            static fn(array $r): int => (int)($r['question_version_id'] ?? 0),
            $rawItems
        ))));

        $optionsByVersion = [];
        if ($canView && $versionIds !== []) {
            $ph = implode(',', array_fill(0, count($versionIds), '?'));
            $stmtOpt = $this->db->prepare("
                SELECT
                    id_question_options,
                    question_versions_id,
                    label,
                    text,
                    is_correct,
                    sort_order
                FROM question_options
                WHERE question_versions_id IN ({$ph})
                ORDER BY sort_order ASC, id_question_options ASC
            ");
            $stmtOpt->execute($versionIds);
            foreach ($stmtOpt->fetchAll() as $opt) {
                $vid = (int)$opt['question_versions_id'];
                $optionsByVersion[$vid][] = [
                    'id_question_options' => (int)$opt['id_question_options'],
                    'label'               => $opt['label'],
                    'text'                => $opt['text'],
                    'is_correct'          => (bool)((int)$opt['is_correct'] === 1),
                    'sort_order'          => (int)$opt['sort_order'],
                ];
            }
        }

        // ดึงตัวเลือกที่นิสิตเลือกไว้ในแต่ละข้อ
        $answerIds = array_values(array_unique(array_filter(array_map(
            static fn(array $r): int => (int)($r['id_attempt_answers'] ?? 0),
            $rawItems
        ))));
        $selectedByAnswer = [];
        if ($answerIds !== []) {
            $phAns = implode(',', array_fill(0, count($answerIds), '?'));
            $stmtSel = $this->db->prepare("
                SELECT attempt_answers_id, question_options_id
                FROM attempt_answer_options
                WHERE attempt_answers_id IN ({$phAns})
            ");
            $stmtSel->execute($answerIds);
            foreach ($stmtSel->fetchAll() as $sRow) {
                $selectedByAnswer[(int)$sRow['attempt_answers_id']][] = (int)$sRow['question_options_id'];
            }
        }

        $pendingManual = 0;
        $manualTypes   = ['short_answer', 'essay', 'matching'];

        $items = [];
        foreach ($rawItems as $row) {
            $aaId = $row['id_attempt_answers'] !== null ? (int)$row['id_attempt_answers'] : null;
            $vid  = $row['question_version_id'] !== null ? (int)$row['question_version_id'] : null;
            $hasAnswerText = trim((string)($row['answer_text'] ?? '')) !== '';

            if (
                $aaId !== null
                && $hasAnswerText
                && in_array((string)$row['question_type'], $manualTypes, true)
                && $row['earned_score'] === null
            ) {
                $pendingManual++;
            }

            $items[] = [
                'sort_order'           => (int)$row['sort_order'],
                'exam_question_id'     => (int)$row['id_exam_questions'],
                'question_id'          => (int)$row['id_questions'],
                'question_type'        => $row['question_type'],
                'question_text'        => $row['question_text'],
                'question_max_score'   => round((float)$row['question_max_score'], 2),
                'answer_text'          => $row['answer_text'],
                'selected_option_ids'  => $aaId !== null ? ($selectedByAnswer[$aaId] ?? []) : [],
                'answered_at'          => $row['answered_at'],
                'score_visible'        => $canView,
                'is_correct'           => ($canView && $row['is_correct'] !== null) ? (bool)((int)$row['is_correct'] === 1) : null,
                'earned_score'         => ($canView && $row['earned_score'] !== null) ? round((float)$row['earned_score'], 2) : null,
                'explanation'          => $canView ? $row['explanation'] : null,
                'options_with_answer'  => ($canView && $vid !== null) ? ($optionsByVersion[$vid] ?? []) : null,
            ];
        }

        $isFinalized = ($pendingManual === 0);
        $scoreVal    = ($canView && $isFinalized && $att['score'] !== null) ? round((float)$att['score'], 2) : null;
        $maxVal      = ($canView && $isFinalized && $att['max_score'] !== null) ? round((float)$att['max_score'], 2) : null;

        return [
            'data' => [
                'attempt' => [
                    'id_attempts'       => (int)$att['id_attempts'],
                    'exams_id'          => (int)$att['exams_id'],
                    'exam_title'        => $att['exam_title'],
                    'exam_kind'         => $att['exam_kind'],
                    'course_code'       => $att['course_code'],
                    'course_name'       => $att['course_name'],
                    'section_no'        => $att['section_no'],
                    'attempt_no'        => (int)$att['attempt_no'],
                    'attempt_status'    => $att['attempt_status'],
                    'started_at'        => $att['started_at'],
                    'submitted_at'      => $att['submitted_at'],
                    'show_answer'       => $att['show_answer'],
                    'score_visible'     => $canView,
                    'visibility_reason' => $policy['reason'],
                    'score'             => $scoreVal,
                    'max_score'         => $maxVal,
                    'pending_manual'    => $pendingManual,
                    'is_score_final'    => $canView && $isFinalized,
                ],
                'items' => $items,
            ],
        ];
    }

    /**
     * 7. GET /me/teaching-sections
     * รายวิชา กลุ่มเรียน และภาคเรียนที่อาจารย์ผู้สอนรับผิดชอบในครั้งเดียว
     */
    public function getMyTeachingSections(int $userId, ?int $termId = null, ?int $courseId = null): array
    {
        $sql = "
            SELECT
                at.id_academic_terms,
                at.academic_year,
                at.term_no,
                at.start_date,
                at.end_date,
                at.status AS term_status,
                c.id_courses,
                c.code AS course_code,
                c.name AS course_name,
                co.id_course_offerings,
                co.status AS offering_status,
                co.pass_percent,
                s.id_sections,
                s.section_no,
                ss.staff_role,
                (
                    SELECT COUNT(*)
                    FROM course_members cm
                    WHERE cm.section_id = s.id_sections
                      AND cm.enrollment_status = 'enrolled'
                ) AS enrolled_students_count
            FROM section_staff ss
            JOIN sections s ON s.id_sections = ss.section_id
            JOIN course_offerings co ON co.id_course_offerings = s.course_offerings_id
            JOIN courses c ON c.id_courses = co.courses_id
            JOIN academic_terms at ON at.id_academic_terms = co.academic_terms_id
            WHERE ss.user_id = :uid
              AND c.deleted_at IS NULL
        ";

        $params = [':uid' => $userId];

        if ($termId !== null) {
            $sql .= " AND at.id_academic_terms = :term_id";
            $params[':term_id'] = $termId;
        }

        if ($courseId !== null) {
            $sql .= " AND c.id_courses = :course_id";
            $params[':course_id'] = $courseId;
        }

        $sql .= " ORDER BY at.academic_year DESC, at.term_no DESC, c.code ASC, s.section_no ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $items = [];
        foreach ($rows as $r) {
            $items[] = [
                'id_academic_terms'       => (int)$r['id_academic_terms'],
                'academic_year'           => (int)$r['academic_year'],
                'term_no'                 => (int)$r['term_no'],
                'term_label'              => $r['term_no'] . '/' . $r['academic_year'],
                'term_status'             => $r['term_status'],
                'id_courses'              => (int)$r['id_courses'],
                'course_code'             => $r['course_code'],
                'course_name'             => $r['course_name'],
                'id_course_offerings'     => (int)$r['id_course_offerings'],
                'offering_status'         => $r['offering_status'],
                'pass_percent'            => $r['pass_percent'] !== null ? (float)$r['pass_percent'] : null,
                'id_sections'             => (int)$r['id_sections'],
                'section_no'              => $r['section_no'],
                'staff_role'              => $r['staff_role'],
                'enrolled_students_count' => (int)$r['enrolled_students_count'],
            ];
        }

        return $items;
    }

    /**
     * 5. GET /announcements
     * ข่าวประกาศที่ target_role เป็น student หรือ all (สำหรับนิสิต) และ teacher หรือ all (สำหรับอาจารย์) 
     */
    public function getAnnouncementsForTeacher(int $limit = 20): array
    {
        return $this->getAnnouncementsByTargetRoles(['teacher', 'all'], $limit);
    }

    public function getAnnouncementsForAcademicStaff(int $limit = 20): array
    {
        return $this->getAnnouncementsByTargetRoles(['academic_staff', 'all'], $limit);
    }

    public function getAnnouncementsForAdmin(int $limit = 20): array
    {
        return $this->getAnnouncementsByTargetRoles(['student', 'teacher', 'academic_staff', 'admin', 'all'], $limit);
    }

    private function getAnnouncementsByTargetRoles(array $roles, int $limit = 20): array
    {
        $safeLimit = max(1, min(100, $limit));
        $roles = array_values(array_unique(array_filter(array_map(
            static fn(mixed $r): string => strtolower(trim((string)$r)),
            $roles
        ))));

        if ($roles === []) {
            $roles = ['all'];
        }

        $ph = implode(',', array_fill(0, count($roles), '?'));
        $stmt = $this->db->prepare("
            SELECT
                an.id_announcements,
                an.title,
                an.content,
                an.target_role,
                an.created_at,
                u.display_name AS author_name
            FROM announcements an
            LEFT JOIN users u ON u.id_users = an.created_by
            WHERE LOWER(TRIM(COALESCE(an.target_role, 'all'))) IN ({$ph})
            ORDER BY an.created_at DESC, an.id_announcements DESC
            LIMIT {$safeLimit}
        ");
        $stmt->execute($roles);
        $rows = $stmt->fetchAll();

        if ($rows === []) {
            return [];
        }

        $ids = array_map(static fn(array $r): int => (int)$r['id_announcements'], $rows);
        $attPh = implode(',', array_fill(0, count($ids), '?'));

        $stmtAtt = $this->db->prepare("
            SELECT
                id_announcement_attachments,
                announcements_id,
                file_name,
                file_url
            FROM announcement_attachments
            WHERE announcements_id IN ({$attPh})
            ORDER BY id_announcement_attachments ASC
        ");
        $stmtAtt->execute($ids);

        $attMap = [];
        foreach ($stmtAtt->fetchAll() as $att) {
            $aid = (int)$att['announcements_id'];
            $attMap[$aid][] = [
                'id_announcement_attachments' => (int)$att['id_announcement_attachments'],
                'file_name'                   => $att['file_name'],
                'file_url'                    => $att['file_url'],
            ];
        }

        $result = [];
        foreach ($rows as $r) {
            $aid = (int)$r['id_announcements'];
            $result[] = [
                'id_announcements' => $aid,
                'title'            => $r['title'],
                'content'          => $r['content'],
                'target_role'      => $r['target_role'] ?? 'all',
                'author_name'      => $r['author_name'],
                'created_at'       => $r['created_at'],
                'attachments'      => $attMap[$aid] ?? [],
            ];
        }

        return $result;
    }

    public function getAnnouncementsForStudent(int $limit = 20): array
    {
        $safeLimit = max(1, min(100, $limit));

        $stmt = $this->db->prepare("
            SELECT
                an.id_announcements,
                an.title,
                an.content,
                an.target_role,
                an.created_at,
                u.display_name AS author_name
            FROM announcements an
            LEFT JOIN users u ON u.id_users = an.created_by
            WHERE an.target_role IN ('student', 'all')
               OR an.target_role IS NULL
            ORDER BY an.created_at DESC, an.id_announcements DESC
            LIMIT {$safeLimit}
        ");
        $stmt->execute();
        $rows = $stmt->fetchAll();

        if ($rows === []) {
            return [];
        }

        $ids = array_map(static fn(array $r): int => (int)$r['id_announcements'], $rows);
        $ph  = implode(',', array_fill(0, count($ids), '?'));

        $stmtAtt = $this->db->prepare("
            SELECT
                id_announcement_attachments,
                announcements_id,
                file_name,
                file_url
            FROM announcement_attachments
            WHERE announcements_id IN ({$ph})
            ORDER BY id_announcement_attachments ASC
        ");
        $stmtAtt->execute($ids);

        $attMap = [];
        foreach ($stmtAtt->fetchAll() as $att) {
            $aid = (int)$att['announcements_id'];
            $attMap[$aid][] = [
                'id_announcement_attachments' => (int)$att['id_announcement_attachments'],
                'file_name'                   => $att['file_name'],
                'file_url'                    => $att['file_url'],
            ];
        }

        $result = [];
        foreach ($rows as $r) {
            $aid = (int)$r['id_announcements'];
            $result[] = [
                'id_announcements' => $aid,
                'title'            => $r['title'],
                'content'          => $r['content'],
                'target_role'      => $r['target_role'] ?? 'all',
                'author_name'      => $r['author_name'],
                'created_at'       => $r['created_at'],
                'attachments'      => $attMap[$aid] ?? [],
            ];
        }

        return $result;
    }

    /**
     * 6. GET /me/profile
     * ข้อมูลผู้ใช้ หลักสูตร ชั้นปี สถานะการศึกษา และบทบาท
     */
    public function getMyProfile(int $userId): ?array
    {
        $stmtUser = $this->db->prepare("
            SELECT
                id_users,
                email,
                student_code,
                display_name,
                avatar_url,
                active,
                created_at
            FROM users
            WHERE id_users = :uid
                AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmtUser->execute([':uid' => $userId]);
        $user = $stmtUser->fetch();
        if (!$user) {
            return null;
        }

        $stmtEnroll = $this->db->prepare("
            SELECT
                spe.id_enrollments,
                spe.admission_year,
                spe.current_year_level,
                spe.status AS enrollment_status,
                spe.started_at,
                spe.graduated_at,
                pv.id_program_versions,
                pv.version_no,
                pv.status AS program_version_status,
                p.id_programs,
                p.code AS program_code,
                p.name AS program_name
            FROM student_program_enrollments spe
            JOIN program_versions pv ON pv.id_program_versions = spe.program_versions_id
            JOIN programs p ON p.id_programs = pv.programs_id
            WHERE spe.users_id = :uid
            ORDER BY FIELD(spe.status, 'studying', 'suspended', 'graduated', 'resigned', 'dismissed'),
                    spe.id_enrollments DESC
        ");
        $stmtEnroll->execute([':uid' => $userId]);
        $enrollments = [];
        foreach ($stmtEnroll->fetchAll() as $e) {
            $enrollments[] = [
                'id_enrollments'       => (int)$e['id_enrollments'],
                'id_programs'          => (int)$e['id_programs'],
                'program_code'         => $e['program_code'],
                'program_name'         => $e['program_name'],
                'id_program_versions'  => (int)$e['id_program_versions'],
                'version_no'           => (int)$e['version_no'],
                'admission_year'       => (int)$e['admission_year'],
                'current_year_level'   => (int)$e['current_year_level'],
                'enrollment_status'    => $e['enrollment_status'],
                'started_at'           => $e['started_at'],
                'graduated_at'         => $e['graduated_at'],
            ];
        }

        $stmtRoles = $this->db->prepare("
            SELECT r.name
            FROM user_roles ur
            JOIN roles r ON r.id_roles = ur.roles_id
            WHERE ur.users_id = :uid
        ");
        $stmtRoles->execute([':uid' => $userId]);
        $roles = array_column($stmtRoles->fetchAll(), 'name');

        $current = $enrollments[0] ?? null;

        return [
            'user' => [
                'id_users'     => (int)$user['id_users'],
                'email'        => $user['email'],
                'student_code' => $user['student_code'],
                'display_name' => $user['display_name'],
                'avatar_url'   => $user['avatar_url'] ?? null,
                'active'       => (int)$user['active'] === 1,
                'roles'        => $roles,
            ],
            'academic_summary' => [
                'program_code'       => $current['program_code'] ?? null,
                'program_name'       => $current['program_name'] ?? null,
                'version_no'         => $current['version_no'] ?? null,
                'admission_year'     => $current['admission_year'] ?? null,
                'current_year_level' => $current['current_year_level'] ?? null,
                'enrollment_status'  => $current['enrollment_status'] ?? null,
            ],
            'enrollments' => $enrollments,
        ];
    }

    /**
     * ประเมินการเปิดเผยคะแนนและเฉลยตาม show_answer ของชุดข้อสอบ
     * @return array{can_view: bool, reason: string}
     */
    private function evaluateAnswerVisibility(array $row): array
    {
        $policy = strtolower(trim((string)($row['show_answer'] ?? 'never')));
        $nowTs  = time();
        $status = (string)($row['attempt_status'] ?? '');
        $isFinished = in_array($status, ['submitted', 'auto_submitted'], true);

        if (!$isFinished) {
            return [
                'can_view' => false,
                'reason'   => 'attempt_not_submitted',
            ];
        }

        return match ($policy) {
            'after_submit' => [
                'can_view' => true,
                'reason'   => 'after_submit',
            ],
            'after_close' => (function () use ($row, $nowTs): array {
                $maxGrantClose   = $row['max_grant_close_at'] ?? null;
                $maxGrantCloseTs = !empty($maxGrantClose) ? strtotime((string)$maxGrantClose) : false;

                if ($maxGrantCloseTs !== false && $nowTs < $maxGrantCloseTs) {
                    return [
                        'can_view' => false,
                        'reason'   => 'waiting_grant_close',
                    ];
                }

                $examStatus  = (string)($row['exam_status'] ?? '');
                $examCloseAt = $row['exam_close_at'] ?? null;
                $examCloseTs = !empty($examCloseAt) ? strtotime((string)$examCloseAt) : false;

                $closed = ($examStatus === 'closed')
                    || ($examCloseTs !== false && $nowTs >= $examCloseTs);

                return [
                    'can_view' => $closed,
                    'reason'   => $closed ? 'after_close' : 'waiting_exam_close',
                ];
            })(),
            'after_announce' => (function () use ($row): array {
                $announced = in_array((string)($row['exam_status'] ?? ''), ['closed', 'archived'], true);
                return [
                    'can_view' => $announced,
                    'reason'   => $announced ? 'after_announce' : 'waiting_announcement',
                ];
            })(),
            default => [
                'can_view' => false,
                'reason'   => 'hidden_by_policy',
            ],
        };
    }

    private function getInstructorsBySectionIds(array $sectionIds): array
    {
        if ($sectionIds === []) {
            return [];
        }

        $placeholders = implode(',', array_fill(0, count($sectionIds), '?'));
        $stmt = $this->db->prepare("
            SELECT
                ss.section_id,
                ss.staff_role,
                u.id_users,
                u.display_name,
                u.email
            FROM section_staff ss
            JOIN users u ON u.id_users = ss.user_id
            WHERE ss.section_id IN ({$placeholders})
              AND u.deleted_at IS NULL
            ORDER BY FIELD(ss.staff_role, 'coordinator', 'teacher', 'assistant'), u.display_name ASC
        ");
        $stmt->execute($sectionIds);

        $map = [];
        foreach ($stmt->fetchAll() as $row) {
            $sid = (int)$row['section_id'];
            $map[$sid][] = [
                'id_users'     => (int)$row['id_users'],
                'display_name' => $row['display_name'],
                'email'        => $row['email'],
                'staff_role'   => $row['staff_role'],
            ];
        }

        return $map;
    }

    /**
     * 8. POST /me/password
     * ตรวจสอบรหัสผ่านเดิมก่อนอัปเดต password_hash ใหม่
     */
    public function changePassword(int $userId, string $currentPassword, string $newPassword): array
    {
        $stmt = $this->db->prepare("
            SELECT id_users, password_hash, active
            FROM users
            WHERE id_users = :uid
              AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':uid' => $userId]);
        $user = $stmt->fetch();

        if (!$user) {
            return ['error' => [404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน']];
        }

        if ((int)($user['active'] ?? 0) !== 1) {
            return ['error' => [403, 'ACCOUNT_INACTIVE', 'บัญชีผู้ใช้งานถูกระงับการใช้งาน']];
        }

        $hash = (string)($user['password_hash'] ?? '');
        if ($hash === '' || !password_verify($currentPassword, $hash)) {
            return ['error' => [422, 'INVALID_CURRENT_PASSWORD', 'รหัสผ่านเดิมไม่ถูกต้อง']];
        }

        $newHash = password_hash($newPassword, PASSWORD_DEFAULT);
        if ($newHash === false) {
            return ['error' => [500, 'PASSWORD_HASH_FAILED', 'ไม่สามารถเข้ารหัสรหัสผ่านใหม่ได้']];
        }

        $upd = $this->db->prepare("
            UPDATE users
            SET password_hash = :hash,
                updated_at = NOW()
            WHERE id_users = :uid
              AND deleted_at IS NULL
        ");
        $upd->execute([
            ':hash' => $newHash,
            ':uid'  => $userId,
        ]);

        return [
            'data' => [
                'id_users'   => $userId,
                'updated_at' => date('Y-m-d\TH:i:sP'),
                'message'    => 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว',
            ],
        ];
    }

    /**
     * 9. GET /me/notifications
     * ดึงรายการแจ้งเตือนของผู้ใช้ที่ล็อกอินอยู่ พร้อมจำนวนที่ยังไม่อ่าน
     */
    public function getMyNotifications(int $userId, bool $unreadOnly = false, int $limit = 30): array
    {
        (new NotificationModel())->syncTimeBasedNotificationsForUser($userId);
        $safeLimit = max(1, min(100, $limit));

        $sql = "
            SELECT
                id_notifications,
                users_id,
                type,
                title,
                message,
                target_url,
                ref_table,
                ref_id,
                is_read,
                read_at,
                created_at
            FROM notifications
            WHERE users_id = :uid
        ";

        if ($unreadOnly) {
            $sql .= " AND is_read = 0";
        }

        $sql .= " ORDER BY is_read ASC, created_at DESC, id_notifications DESC LIMIT {$safeLimit}";

        $stmt = $this->db->prepare($sql);
        $stmt->execute([':uid' => $userId]);

        $items = [];
        foreach ($stmt->fetchAll() as $r) {
            $items[] = [
                'id_notifications' => (int)$r['id_notifications'],
                'type'             => (string)$r['type'],
                'title'            => (string)$r['title'],
                'message'          => (string)$r['message'],
                'target_url'       => $r['target_url'],
                'ref_table'        => $r['ref_table'],
                'ref_id'           => $r['ref_id'] !== null ? (int)$r['ref_id'] : null,
                'is_read'          => (int)$r['is_read'] === 1,
                'read_at'          => $r['read_at'],
                'created_at'       => $r['created_at'],
            ];
        }

        $stmtUnread = $this->db->prepare("
            SELECT COUNT(*)
            FROM notifications
            WHERE users_id = :uid
              AND is_read = 0
        ");
        $stmtUnread->execute([':uid' => $userId]);

        return [
            'unread_count'  => (int)$stmtUnread->fetchColumn(),
            'notifications' => $items,
        ];
    }

    /**
     * 10. POST /me/notifications/{id}/read
     * ทำเครื่องหมายว่าอ่านแล้วเฉพาะแจ้งเตือนที่เป็นของผู้ใช้คนนั้น
     */
    public function markNotificationRead(int $userId, int $notificationId): array
    {
        $stmt = $this->db->prepare("
            SELECT id_notifications, users_id, is_read, read_at
            FROM notifications
            WHERE id_notifications = :nid
            LIMIT 1
        ");
        $stmt->execute([':nid' => $notificationId]);
        $row = $stmt->fetch();

        if (!$row) {
            return ['error' => [404, 'NOTIFICATION_NOT_FOUND', 'ไม่พบรายการแจ้งเตือนที่ระบุ']];
        }

        if ((int)$row['users_id'] !== $userId) {
            return ['error' => [403, 'FORBIDDEN', 'ไม่มีสิทธิ์แก้ไขสถานะการแจ้งเตือนของผู้อื่น']];
        }

        if ((int)$row['is_read'] === 0) {
            $this->db->prepare("
                UPDATE notifications
                SET is_read = 1,
                    read_at = NOW()
                WHERE id_notifications = :nid
                  AND users_id = :uid
            ")->execute([
                ':nid' => $notificationId,
                ':uid' => $userId,
            ]);
        }

        $stmtAfter = $this->db->prepare("
            SELECT id_notifications, is_read, read_at
            FROM notifications
            WHERE id_notifications = :nid
            LIMIT 1
        ");
        $stmtAfter->execute([':nid' => $notificationId]);
        $after = $stmtAfter->fetch() ?: [];

        $stmtUnread = $this->db->prepare("
            SELECT COUNT(*)
            FROM notifications
            WHERE users_id = :uid
                AND is_read = 0
        ");
        $stmtUnread->execute([':uid' => $userId]);

        return [
            'data' => [
                'id_notifications' => (int)($after['id_notifications'] ?? $notificationId),
                'is_read'          => (int)($after['is_read'] ?? 1) === 1,
                'read_at'          => $after['read_at'] ?? null,
                'unread_count'     => (int)$stmtUnread->fetchColumn(),
            ],
        ];
    }

    /**
     * 10.1 POST /me/notifications/read-all
     * ทำเครื่องหมายว่าอ่านแล้วทั้งหมดสำหรับผู้ใช้ที่ล็อกอินอยู่
     */
    public function markAllNotificationsRead(int $userId): array
    {
        $stmt = $this->db->prepare("
            UPDATE notifications
            SET is_read = 1,
                read_at = NOW()
            WHERE users_id = :uid
                AND is_read = 0
        ");
        $stmt->execute([':uid' => $userId]);

        return [
            'updated_count' => $stmt->rowCount(),
            'unread_count'  => 0,
        ];
    }

    /**
     * ตัวช่วยสร้างแจ้งเตือนให้ผู้รับ (เรียกใช้จาก Model อื่นได้โดยไม่ขัดจังหวะ flow หลัก)
     */
    public function createNotification(
        int $recipientUserId,
        string $type,
        string $title,
        string $message,
        ?string $targetUrl = null,
        ?string $refTable = null,
        ?int $refId = null
    ): void {
        if ($recipientUserId <= 0) {
            return;
        }

        try {
            $stmt = $this->db->prepare("
                INSERT INTO notifications (
                    users_id, type, title, message, target_url, ref_table, ref_id, is_read, created_at
                ) VALUES (
                    :uid, :type, :title, :message, :url, :ref_table, :ref_id, 0, NOW()
                )
            ");
            $stmt->execute([
                ':uid'       => $recipientUserId,
                ':type'      => $type,
                ':title'     => mb_substr($title, 0, 200),
                ':message'   => mb_substr($message, 0, 500),
                ':url'       => $targetUrl,
                ':ref_table' => $refTable,
                ':ref_id'    => $refId,
            ]);
        } catch (Throwable $e) {
            error_log('[Notification] create failed: ' . $e->getMessage());
        }
    }

    public function updateAvatarUrl(int $userId, string $avatarUrl): bool
    {
        $stmt = $this->db->prepare("
            UPDATE users
            SET avatar_url = :avatar_url,
                updated_at = NOW()
            WHERE id_users = :uid
            LIMIT 1
        ");
        return $stmt->execute([
            ':avatar_url' => $avatarUrl,
            ':uid'        => $userId,
        ]);
    }


}
