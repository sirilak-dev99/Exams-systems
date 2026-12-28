<?php

declare(strict_types=1);

final class AcademicProgressionService
{
    private PDO $db;

    public function __construct(?PDO $db = null)
    {
        $this->db = $db ?? Database::getConnection();
    }

    /**
     * 1. คำนวณผลรายวิชา (course_members.result) ของ course_offering ที่ระบุ
     * - ใช้ได้ทั้งตอนอาจารย์กดปิดรายวิชา และตอน Job ปิดเทอมเก็บตก
     * - ข้ามนิสิตที่ยังมีข้อสอบอัตนัยรอตรวจ (score IS NULL)
     * - เทียบคะแนนรวมกับ pass_percent ด้วย >= เท่านั้น
     */
    /** @return array<string, mixed> */
    public function calculateOfferingResults(int $courseOfferingId, float $defaultPassPercent = 50.0): array
    {
        $stmtOffering = $this->db->prepare("
            SELECT id_course_offerings, pass_percent, status
            FROM course_offerings
            WHERE id_course_offerings = :id
            LIMIT 1
        ");
        $stmtOffering->execute([':id' => $courseOfferingId]);
        $offering = $stmtOffering->fetch();

        if (!$offering) {
            return ['updated' => 0, 'skipped_pending_grading' => 0, 'error' => 'OFFERING_NOT_FOUND'];
        }

        $passPercent = $offering['pass_percent'] !== null
            ? (float)$offering['pass_percent']
            : $defaultPassPercent;

        // ดึงนิสิตที่ยังลงทะเบียนอยู่ใน offering นี้
        $stmtMembers = $this->db->prepare("
            SELECT id_course_members, user_id, result
            FROM course_members
            WHERE course_offerings_id = :offering_id
              AND enrollment_status IN ('enrolled', 'completed')
        ");
        $stmtMembers->execute([':offering_id' => $courseOfferingId]);
        $members = $stmtMembers->fetchAll();

        $updated = 0;
        $skipped = 0;

        $stmtUpdate = $this->db->prepare("
            UPDATE course_members
            SET result = :result,
                enrollment_status = 'completed',
                result_calculated_at = NOW()
            WHERE id_course_members = :id
        ");

        foreach ($members as $m) {
            $userId   = (int)$m['user_id'];
            $memberId = (int)$m['id_course_members'];

            // ตรวจว่ายังมีข้อสอบอัตนัยที่รอตรวจค้างอยู่หรือไม่ (ใช้เงื่อนไขเดียวกันทุกที่)
            if ($this->hasPendingManualGrading($courseOfferingId, $userId)) {
                $skipped++;
                continue;
            }

            // รวมคะแนนที่ได้ vs คะแนนเต็มจากทุกชุดสอบใน offering นี้ (เอาคะแนนสูงสุดต่อชุดสอบ)
            $scoreSummary = $this->getStudentOfferingScoreSummary($courseOfferingId, $userId);
            if ($scoreSummary['max_score'] <= 0.0) {
                $skipped++;
                continue;
            }

            $percent = ($scoreSummary['score'] / $scoreSummary['max_score']) * 100.0;
            $result  = ($percent >= $passPercent) ? 'passed' : 'failed';

            $stmtUpdate->execute([
                ':result' => $result,
                ':id'     => $memberId,
            ]);
            $updated++;
        }

        return [
            'course_offerings_id'     => $courseOfferingId,
            'pass_percent'            => $passPercent,
            'updated'                 => $updated,
            'skipped_pending_grading' => $skipped,
        ];
    }

    /**
     * ฟังก์ชันกลางเช็กว่านิสิตยังมีข้อสอบอัตนัย/เขียนตอบที่ยังไม่ตรวจ (score IS NULL) หรือไม่
     */
    public function hasPendingManualGrading(int $courseOfferingId, int $userId): bool
    {
        $stmt = $this->db->prepare("
            SELECT 1
            FROM attempts a
            JOIN exams e ON e.id_exams = a.exams_id
            JOIN attempt_answers aa ON aa.attempts_id = a.id_attempts
            JOIN question_versions qv ON qv.id_question_versions = aa.question_version_id
            JOIN questions q ON q.id_questions = qv.questions_id
            WHERE e.course_offerings_id = :offering_id
                AND a.users_id = :user_id
                AND a.status IN ('submitted', 'auto_submitted')
                AND q.type IN ('essay', 'short_answer', 'matching')
                AND aa.score IS NULL
            LIMIT 1
        ");
        $stmt->execute([
            ':offering_id' => $courseOfferingId,
            ':user_id'     => $userId,
        ]);

        return $stmt->fetchColumn() !== false;
    }

    /**
     * 2. Job ปิดเทอม: เลื่อนชั้นปีอัตโนมัติ (นับเฉพาะ term_no = 2 ที่พ้น end_date และ status = 'studying')
     * - ป้องกันรันซ้ำด้วย unique key (enrollments_id, academic_terms_id, source = 'auto')
     */
    /** @return array<string, mixed> */
    public function promoteStudyingStudentsForTerm(int $academicTermId, int $actorUserId): array
    {
        $stmtTerm = $this->db->prepare("
            SELECT id_academic_terms, term_no, end_date
            FROM academic_terms
            WHERE id_academic_terms = :id
            LIMIT 1
        ");
        $stmtTerm->execute([':id' => $academicTermId]);
        $term = $stmtTerm->fetch();

        if (!$term) {
            return ['promoted' => 0, 'skipped' => 0, 'error' => 'TERM_NOT_FOUND'];
        }

        // เลื่อนชั้นปีเฉพาะสิ้นสุดภาคเรียนที่ 2 (ปลายปีการศึกษา) เท่านั้น
        if ((int)$term['term_no'] !== 2) {
            return ['promoted' => 0, 'skipped' => 0, 'note' => 'NOT_END_OF_ACADEMIC_YEAR'];
        }

        $stmtEnrollments = $this->db->prepare("
            SELECT
                spe.id_enrollments,
                spe.current_year_level,
                p.duration_years
            FROM student_program_enrollments spe
            JOIN program_versions pv ON pv.id_program_versions = spe.program_versions_id
            JOIN programs p ON p.id_programs = pv.programs_id
            WHERE spe.status = 'studying'
              AND spe.current_year_level < p.duration_years
        ");
        $stmtEnrollments->execute();
        $enrollments = $stmtEnrollments->fetchAll();

        $promoted = 0;
        $skipped  = 0;

        $stmtCheck = $this->db->prepare("
            SELECT 1
            FROM student_year_level_histories
            WHERE enrollments_id = :eid
              AND academic_terms_id = :tid
              AND source IN ('auto', 'manual')
            LIMIT 1
        ");
        $stmtInsertHistory = $this->db->prepare("
            INSERT INTO student_year_level_histories (
                enrollments_id, promotion_batch_id, academic_terms_id,
                from_year_level, to_year_level, changed_by, reason, source, changed_at
            ) VALUES (
                :eid, NULL, :tid,
                :from_y, :to_y, :by, :reason, 'auto', NOW()
            )
        ");
        $stmtUpdateYear = $this->db->prepare("
            UPDATE student_program_enrollments
            SET current_year_level = :to_y
            WHERE id_enrollments = :eid
        ");

        $this->db->beginTransaction();
        try {
            foreach ($enrollments as $e) {
                $eid      = (int)$e['id_enrollments'];
                $fromYear = (int)$e['current_year_level'];
                $toYear   = min($fromYear + 1, (int)$e['duration_years']);

                if ($toYear <= $fromYear) {
                    $skipped++;
                    continue;
                }

                // ถ้ามีประวัติ auto หรือ manual ในเทอมนี้แล้ว ให้ข้าม (กันทับค่าแอดมินและกันรันซ้ำ)
                $stmtCheck->execute([':eid' => $eid, ':tid' => $academicTermId]);
                if ($stmtCheck->fetchColumn() !== false) {
                    $skipped++;
                    continue;
                }

                $stmtUpdateYear->execute([':to_y' => $toYear, ':eid' => $eid]);
                $stmtInsertHistory->execute([
                    ':eid'    => $eid,
                    ':tid'    => $academicTermId,
                    ':from_y' => $fromYear,
                    ':to_y'   => $toYear,
                    ':by'     => $actorUserId,
                    ':reason' => 'เลื่อนชั้นปีอัตโนมัติเมื่อสิ้นสุดภาคเรียนปกติ',
                ]);
                $promoted++;
            }
            $this->db->commit();
        } catch (Throwable $ex) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $ex;
        }

        return ['promoted' => $promoted, 'skipped' => $skipped];
    }

    /**
     * 3. ตรวจสอบจบการศึกษาอัตโนมัติ:
     * - ผ่านครบทุกวิชา is_required = 1 ใน program_versions ที่นิสิตผูกอยู่
     * - นับ DISTINCT courses_id ที่มี result = 'passed' อย่างน้อย 1 ครั้ง (รวมภาคฤดูร้อน)
     */
    public function hasPassedAllRequiredCourses(int $enrollmentId): bool
    {
        $stmt = $this->db->prepare("
            SELECT COUNT(*) AS missing_count
            FROM student_program_enrollments spe
            JOIN program_version_courses pvc
                ON pvc.program_versions_id = spe.program_versions_id
                AND pvc.is_required = 1
                WHERE spe.id_enrollments = :eid
                AND NOT EXISTS (
                    SELECT 1
                    FROM course_members cm
                    JOIN course_offerings co ON co.id_course_offerings = cm.course_offerings_id
                    WHERE cm.enrollments_id = spe.id_enrollments
                    AND co.courses_id = pvc.courses_id
                    AND cm.result = 'passed'
                )
        ");
        $stmt->execute([':eid' => $enrollmentId]);

        return (int)$stmt->fetchColumn() === 0;
    }

    /**
     * รวมคะแนนที่ได้ vs คะแนนเต็มของนิสิตใน offering
     * หากเป็นชุดสอบซ่อม (มี parent_exam_id และมี grant แบบ make_up) จะนับรวมกลุ่มกับชุดแม่และใช้คะแนนที่ดีที่สุดแทนการบวกซ้ำ
     */
    /** @return array<string, mixed> */
    private function getStudentOfferingScoreSummary(int $courseOfferingId, int $userId): array
    {
        $stmt = $this->db->prepare("
            SELECT
                e.id_exams,
                e.parent_exam_id,
                EXISTS(
                    SELECT 1
                    FROM exam_eligibility_grants g
                    WHERE g.exam_eligibilities_id = ee.id_exam_eligibilities
                        AND g.grant_type = 'make_up'
                ) AS is_makeup_exam,
                MAX(COALESCE(a.score, 0)) AS best_score,
                COALESCE(
                    NULLIF(MAX(a.max_score), 0),
                    (SELECT COALESCE(SUM(eq.score), 0) FROM exam_questions eq WHERE eq.exams_id = e.id_exams)
                ) AS max_score
            FROM exams e
            INNER JOIN exam_eligibilities ee
                    ON ee.exams_id = e.id_exams
                AND ee.users_id = :elig_user_id
                AND ee.status = 'eligible'
            LEFT JOIN attempts a
                    ON a.exams_id = e.id_exams
                AND a.users_id = :user_id
                AND a.status IN ('submitted', 'auto_submitted')
            WHERE e.course_offerings_id = :offering_id
                AND e.deleted_at IS NULL
                AND e.status IN ('published', 'closed')
            GROUP BY e.id_exams, e.parent_exam_id, ee.id_exam_eligibilities
        ");
        $stmt->execute([
            ':offering_id'  => $courseOfferingId,
            ':elig_user_id' => $userId,
            ':user_id'      => $userId,
        ]);

        $groups = [];
        foreach ($stmt->fetchAll() as $row) {
            $examId   = (int)$row['id_exams'];
            $parentId = $row['parent_exam_id'] !== null ? (int)$row['parent_exam_id'] : null;
            $isMakeup = (int)$row['is_makeup_exam'] === 1;

            // นับรวมกับชุดแม่เฉพาะเมื่อมี grant แบบ make_up เท่านั้น
            $groupKey = ($isMakeup && $parentId !== null && $parentId > 0) ? $parentId : $examId;

            $bestScore = (float)$row['best_score'];
            $maxScore  = (float)$row['max_score'];

            if (!isset($groups[$groupKey])) {
                $groups[$groupKey] = [
                    'score'     => $bestScore,
                    'max_score' => $maxScore,
                ];
            } else {
                $groups[$groupKey]['score']     = max($groups[$groupKey]['score'], $bestScore);
                $groups[$groupKey]['max_score'] = max($groups[$groupKey]['max_score'], $maxScore);
            }
        }

        $totalScore = 0.0;
        $totalMax   = 0.0;
        foreach ($groups as $g) {
            $totalScore += $g['score'];
            $totalMax   += $g['max_score'];
        }

        return [
            'score'     => round($totalScore, 2),
            'max_score' => round($totalMax, 2),
        ];
    }

    /**
     * 4. ดึงความก้าวหน้าการเรียนของนิสิต แยกตามปี/ภาคเรียนของหลักสูตร
     * พร้อมรายการวิชาที่ผ่าน, ตก, ค้าง และประวัติการลงเรียนซ้ำ
     */
    /** @return array<string, mixed> */
    public function getStudentProgress(int $userId): ?array
    {
        $stmtEnroll = $this->db->prepare("
            SELECT
                spe.id_enrollments,
                spe.program_versions_id,
                spe.current_year_level,
                spe.status,
                spe.admission_year,
                p.code AS program_code,
                p.name AS program_name,
                pv.version_no
            FROM student_program_enrollments spe
            JOIN program_versions pv ON pv.id_program_versions = spe.program_versions_id
            JOIN programs p ON p.id_programs = pv.programs_id
            WHERE spe.users_id = :uid
            ORDER BY FIELD(spe.status, 'studying', 'suspended', 'graduated', 'resigned', 'dismissed'),
                     spe.id_enrollments DESC
            LIMIT 1
        ");
        $stmtEnroll->execute([':uid' => $userId]);
        $enrollment = $stmtEnroll->fetch();

        if (!$enrollment) {
            return null;
        }

        $enrollmentId = (int)$enrollment['id_enrollments'];
        $pvId         = (int)$enrollment['program_versions_id'];

        // ดึงรายวิชาทั้งหมดในหลักสูตรรุ่นที่นิสิตผูกอยู่
        $stmtCourses = $this->db->prepare("
            SELECT
                pvc.courses_id,
                c.code,
                c.name,
                pvc.year_level,
                pvc.semester_no,
                pvc.is_required
            FROM program_version_courses pvc
            JOIN courses c ON c.id_courses = pvc.courses_id
            WHERE pvc.program_versions_id = :pv_id
              AND c.deleted_at IS NULL
            ORDER BY COALESCE(pvc.year_level, 99) ASC,
                     COALESCE(pvc.semester_no, 99) ASC,
                     c.code ASC
        ");
        $stmtCourses->execute([':pv_id' => $pvId]);
        $curriculumCourses = $stmtCourses->fetchAll();

        // ดึงประวัติการลงทะเบียนทุกครั้งของนิสิตคนนี้ (เรียงเก่า -> ใหม่ เพื่อนับ attempt_no)
        $stmtHistory = $this->db->prepare("
            SELECT
                cm.id_course_members,
                co.courses_id,
                cm.course_offerings_id,
                at.academic_year,
                at.term_no,
                cm.enrollment_status,
                cm.result,
                cm.result_calculated_at
            FROM course_members cm
            JOIN course_offerings co ON co.id_course_offerings = cm.course_offerings_id
            JOIN academic_terms at ON at.id_academic_terms = co.academic_terms_id
            WHERE cm.enrollments_id = :eid
            ORDER BY at.academic_year ASC, at.term_no ASC, cm.id_course_members ASC
        ");
        $stmtHistory->execute([':eid' => $enrollmentId]);

        $attemptsByCourse = [];
        foreach ($stmtHistory->fetchAll() as $h) {
            $cid = (int)$h['courses_id'];
            $attemptsByCourse[$cid][] = $h;
        }

        $coursesOut = [];
        $summary = [
            'required_total'  => 0,
            'required_passed' => 0,
            'failed_pending'  => 0,
            'not_taken'       => 0,
        ];

        foreach ($curriculumCourses as $cc) {
            $cid        = (int)$cc['courses_id'];
            $isRequired = (int)$cc['is_required'] === 1;
            $attempts   = $attemptsByCourse[$cid] ?? [];

            $formattedAttempts = [];
            $hasPassed = false;
            $hasFailed = false;
            $attemptNo = 0;

            foreach ($attempts as $att) {
                $attemptNo++;
                $res = (string)($att['result'] ?? 'pending');
                if ($res === 'passed') {
                    $hasPassed = true;
                } elseif ($res === 'failed') {
                    $hasFailed = true;
                }

                $formattedAttempts[] = [
                    'id_course_members'   => (int)$att['id_course_members'],
                    'course_offerings_id' => (int)$att['course_offerings_id'],
                    'term_label'          => $att['term_no'] . '/' . $att['academic_year'],
                    'enrollment_status'   => $att['enrollment_status'],
                    'result'              => $res,
                    'result_calculated_at'=> $att['result_calculated_at'],
                    'attempt_no'          => $attemptNo,
                    'is_retake'           => ($attemptNo > 1),
                ];
            }

            $overallStatus = 'not_taken';
            if ($hasPassed) {
                $overallStatus = 'passed';
            } elseif ($hasFailed) {
                $overallStatus = 'failed';
            } elseif ($attempts !== []) {
                $overallStatus = 'in_progress';
            }

            if ($isRequired) {
                $summary['required_total']++;
                if ($overallStatus === 'passed') {
                    $summary['required_passed']++;
                } elseif ($overallStatus === 'failed') {
                    $summary['failed_pending']++;
                } elseif ($overallStatus === 'not_taken') {
                    $summary['not_taken']++;
                }
            }

            $coursesOut[] = [
                'courses_id'     => $cid,
                'code'           => $cc['code'],
                'name'           => $cc['name'],
                'year_level'     => $cc['year_level'] !== null ? (int)$cc['year_level'] : null,
                'semester_no'    => $cc['semester_no'] !== null ? (int)$cc['semester_no'] : null,
                'is_required'    => $isRequired,
                'overall_status' => $overallStatus,
                'is_retaken'     => count($formattedAttempts) > 1,
                'attempts'       => $formattedAttempts,
            ];
        }

        return [
            'enrollment' => [
                'id_enrollments'      => $enrollmentId,
                'program_versions_id' => $pvId,
                'program_code'        => $enrollment['program_code'],
                'program_name'        => $enrollment['program_name'],
                'version_no'          => (int)$enrollment['version_no'],
                'admission_year'      => (int)$enrollment['admission_year'],
                'current_year_level'  => (int)$enrollment['current_year_level'],
                'status'              => $enrollment['status'],
            ],
            'summary' => $summary,
            'courses' => $coursesOut,
        ];
    }
}