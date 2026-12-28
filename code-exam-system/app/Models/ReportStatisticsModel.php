<?php

declare(strict_types=1);

final class ReportStatisticsModel
{
    private PDO $db;

    public const ALLOWED_SELECTION_MODES = ['first', 'latest', 'highest_score', 'all'];
    public const ALLOWED_R_METHODS = ['upper_lower', 'point_biserial', 'both'];

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function findExamById(int $examId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT *
            FROM exams
            WHERE id_exams = :id
            AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':id' => $examId]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    public function findCourseById(int $courseId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT id_courses, code, name
            FROM courses
            WHERE id_courses = :id
                AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':id' => $courseId]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    /**
     * [Task 46 & 49] รายงานคะแนนรายบุคคลต่อชุดสอบ พร้อมสรุปจำนวนผู้เข้าสอบ/ยังไม่เข้าสอบ และเฉลี่ย/สูงสุด/ต่ำสุด
     */
    public function getExamScoreReport(int $examId, ?int $sectionId = null, ?string $statusFilter = null): array
    {
        $exam = $this->findExamById($examId);
        if (!$exam) {
            return ['error' => [404, 'EXAM_NOT_FOUND', 'ไม่พบข้อมูลชุดข้อสอบ']];
        }

        $sql = "
            SELECT
                ee.id_exam_eligibilities,
                ee.users_id,
                ee.sections_id,
                s.section_no,
                u.student_code,
                u.display_name,
                u.email,
                ee.status AS eligibility_status,
                att.id_attempts,
                att.attempt_no,
                att.status AS attempt_status,
                att.raw_score,
                att.score,
                COALESCE(g.grant_type, 'normal') AS grant_type,
                COALESCE(g.score_cap_policy, 'full') AS score_cap_policy,
                COALESCE(att.max_score, eq_max.max_score, 0) AS max_score,
                att.submitted_at,
                att.started_at,
                att.deadline_at,
                (
                    SELECT COUNT(*)
                    FROM attempt_answers aa
                    JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
                    JOIN questions q ON q.id_questions = eq.questions_id
                    WHERE aa.attempts_id = att.id_attempts
                    AND q.type IN ('short_answer', 'essay', 'matching')
                    AND aa.score IS NULL
                    AND TRIM(COALESCE(aa.answer_text, '')) <> ''
                ) AS pending_manual,
                COALESCE((
                    SELECT COUNT(*)
                    FROM attempt_answers aa
                    WHERE aa.attempts_id = att.id_attempts
                ), 0) AS answered_count,
                COALESCE((
                    SELECT COUNT(*)
                    FROM attempt_proctor_events ape
                    WHERE ape.attempts_id = att.id_attempts
                        AND ape.event_type IN ('tab_switch', 'window_blur', 'visibility_hidden', 'fullscreen_exit')
                ), 0) AS switch_count
            FROM exam_eligibilities ee
            JOIN users u ON u.id_users = ee.users_id
            JOIN sections s ON s.id_sections = ee.sections_id
            LEFT JOIN (
                SELECT eq.exams_id, COALESCE(SUM(eq.score), 0) AS max_score
                FROM exam_questions eq
                WHERE eq.exams_id = :eq_eid
                GROUP BY eq.exams_id
            ) eq_max ON eq_max.exams_id = ee.exams_id
            LEFT JOIN attempts att ON att.id_attempts = (
                SELECT a2.id_attempts
                FROM attempts a2
                WHERE a2.exams_id = ee.exams_id
                    AND a2.users_id = ee.users_id
                ORDER BY (a2.status IN ('submitted', 'auto_submitted')) DESC,
                            COALESCE(a2.score, -1) DESC,
                            a2.attempt_no DESC
                LIMIT 1
            )
            LEFT JOIN exam_eligibility_grants g
                ON g.id_exam_eligibility_grants = att.exam_eligibility_grant_id
            WHERE ee.exams_id = :eid
        ";
        $params = [
            ':eid'    => $examId,
            ':eq_eid' => $examId,
        ];

        if ($sectionId !== null) {
            $sql .= " AND ee.sections_id = :sid";
            $params[':sid'] = $sectionId;
        }

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $allRows = $stmt->fetchAll();

        $eligibleCount   = 0;
        $submittedCount  = 0;
        $submittedScores = [];
        $notTakenCount   = 0;
        $inProgressCount = 0;

        foreach ($allRows as &$r) {
            $isEligible = (($r['eligibility_status'] ?? 'eligible') === 'eligible');
            if ($isEligible) {
                $eligibleCount++;
            }

            $r['switch_count']   = (int)($r['switch_count'] ?? 0);
            $r['answered_count'] = (int)($r['answered_count'] ?? 0);
            $r['is_makeup']      = in_array((string)($r['grant_type'] ?? 'normal'), ['make_up', 'late'], true);
            $r['raw_score']      = $r['raw_score'] !== null
                ? round((float)$r['raw_score'], 2)
                : ($r['score'] !== null ? round((float)$r['score'], 2) : null);

            $attStatus = $r['attempt_status'] ?? null;
            if ($attStatus === 'submitted' || $attStatus === 'auto_submitted') {
                $r['participation_status'] = 'submitted';
                if ($isEligible) {
                    $submittedCount++;
                }

                $isPendingManual = ((int)($r['pending_manual'] ?? 0)) > 0;
                $r['pending_manual'] = $isPendingManual;
                $maxVal = round((float)$r['max_score'], 2);
                $r['max_score'] = $maxVal;

                if ($isPendingManual || $r['score'] === null) {
                    $r['score']   = $r['score'] !== null ? round((float)$r['score'], 2) : null;
                    $r['percent'] = null;
                } else {
                    $scoreVal = round((float)$r['score'], 2);
                    $r['score']   = $scoreVal;
                    $r['percent'] = $maxVal > 0 ? round(($scoreVal / $maxVal) * 100, 2) : 0.0;
                    if ($isEligible) {
                        $submittedScores[] = $scoreVal;
                    }
                }
            } elseif ($attStatus === 'in_progress') {
                $r['participation_status'] = 'in_progress';
                $r['percent'] = null;
                if ($isEligible) {
                    $inProgressCount++;
                }
            } else {
                $r['participation_status'] = 'not_taken';
                $r['percent'] = null;
                if ($isEligible) {
                    $notTakenCount++;
                }
            }
        }
        unset($r);

        $rows = $allRows;
        if ($statusFilter !== null && $statusFilter !== '') {
            $rows = array_values(array_filter(
                $allRows,
                fn($row) => $row['participation_status'] === $statusFilter
            ));
        }

        $gradedCount = count($submittedScores);
        $meanScore   = $gradedCount > 0 ? round(array_sum($submittedScores) / $gradedCount, 2) : null;
        $maxScore    = $gradedCount > 0 ? round(max($submittedScores), 2) : null;
        $minScore    = $gradedCount > 0 ? round(min($submittedScores), 2) : null;

        return [
            'data' => [
                'exam' => [
                    'id_exams'            => (int)$exam['id_exams'],
                    'courses_id'          => (int)$exam['courses_id'],
                    'course_offerings_id' => (int)$exam['course_offerings_id'],
                    'title'               => $exam['title'],
                    'kind'                => $exam['kind'],
                    'status'              => $exam['status'],
                ],
                'summary' => [
                    'eligible_count'    => $eligibleCount,
                    'submitted_count'   => $submittedCount,
                    'in_progress_count' => $inProgressCount,
                    'not_taken_count'   => $notTakenCount,
                    'mean_score'        => $meanScore,
                    'max_score_val'     => $maxScore,
                    'min_score_val'     => $minScore,
                ],
                'students' => $rows,
            ],
        ];
    }

    /**
     * [Task 46] รายงานคะแนนรายวิชา รวมชุดข้อสอบและสรุปคะแนนของนิสิตในวิชา
     */
    public function getCourseScoreReport(int $courseId): array
    {
        $course = $this->findCourseById($courseId);
        if (!$course) {
            return ['error' => [404, 'COURSE_NOT_FOUND', 'ไม่พบข้อมูลรายวิชา']];
        }

        $stmtExams = $this->db->prepare("
            SELECT
                e.id_exams,
                e.title,
                e.status,
                COUNT(DISTINCT CASE WHEN a.status IN ('submitted', 'auto_submitted') THEN a.id_attempts END) AS submitted_attempts,
                AVG(CASE WHEN a.status IN ('submitted', 'auto_submitted') THEN a.score END) AS mean_score,
                MAX(CASE WHEN a.status IN ('submitted', 'auto_submitted') THEN a.score END) AS max_score_val,
                MIN(CASE WHEN a.status IN ('submitted', 'auto_submitted') THEN a.score END) AS min_score_val
            FROM exams e
            LEFT JOIN attempts a ON a.exams_id = e.id_exams
            WHERE e.courses_id = :cid
                AND e.deleted_at IS NULL
            GROUP BY e.id_exams, e.title, e.status
            ORDER BY e.id_exams DESC
        ");
        $stmtExams->execute([':cid' => $courseId]);
        $exams = $stmtExams->fetchAll();

        foreach ($exams as &$ex) {
            $ex['submitted_attempts'] = (int)$ex['submitted_attempts'];
            $ex['mean_score']         = $ex['mean_score'] !== null ? round((float)$ex['mean_score'], 2) : null;
            $ex['max_score_val']      = $ex['max_score_val'] !== null ? round((float)$ex['max_score_val'], 2) : null;
            $ex['min_score_val']      = $ex['min_score_val'] !== null ? round((float)$ex['min_score_val'], 2) : null;
        }
        unset($ex);

        $stmtStudents = $this->db->prepare("
            SELECT
                u.id_users AS users_id,
                u.student_code,
                u.display_name,
                u.email,
                COUNT(DISTINCT best.exams_id) AS completed_exams,
                COALESCE(SUM(best.best_score), 0) AS total_earned_score,
                COALESCE(SUM(best.best_max_score), 0) AS total_max_score
            FROM users u
            JOIN course_members cm ON cm.user_id = u.id_users
            JOIN course_offerings co ON co.id_course_offerings = cm.course_offerings_id
            LEFT JOIN (
                SELECT
                    a.course_offerings_id,
                    a.users_id,
                    a.exams_id,
                    MAX(COALESCE(a.score, 0)) AS best_score,
                    MAX(COALESCE(a.max_score, 0)) AS best_max_score
                FROM attempts a
                WHERE a.status IN ('submitted', 'auto_submitted')
                GROUP BY a.course_offerings_id, a.users_id, a.exams_id
            ) best
                ON best.users_id = u.id_users
                AND best.course_offerings_id = co.id_course_offerings
            WHERE co.courses_id = :cid
                AND cm.enrollment_status = 'enrolled'
                AND u.deleted_at IS NULL
            GROUP BY u.id_users
            ORDER BY u.student_code ASC, u.id_users ASC
        ");
        $stmtStudents->execute([':cid' => $courseId]);
        $students = $stmtStudents->fetchAll();

        foreach ($students as &$st) {
            $st['completed_exams']    = (int)$st['completed_exams'];
            $st['total_earned_score'] = round((float)$st['total_earned_score'], 2);
            $st['total_max_score']    = round((float)$st['total_max_score'], 2);
        }
        unset($st);

        return [
            'data' => [
                'course'   => $course,
                'exams'    => $exams,
                'students' => $students,
            ],
        ];
    }

    /**
     * [Task 47] คำนวณสถิติภาพรวมและรายข้อ เก็บเป็น run และตั้ง is_current = 1
     */
    public function calculateAndStoreStatistics(
        int $examId,
        ?int $sectionId,
        string $selectionMode,
        string $rMethod,
        ?float $passPercent,
        int $calculatedBy,
        bool $includeMakeupAttempts = true
    ): array {
        $exam = $this->findExamById($examId);
        if (!$exam) {
            return ['error' => [404, 'EXAM_NOT_FOUND', 'ไม่พบข้อมูลชุดข้อสอบ']];
        }

        $courseId = (int)$exam['courses_id'];
        $scopeKey = $sectionId ?? 0;

        $selectedAttempts = $this->selectAttemptsForRun($examId, $sectionId, $selectionMode, $includeMakeupAttempts);
        $sampleSize = count($selectedAttempts);

        $stmtEq = $this->db->prepare("
            SELECT
                eq.id_exam_questions,
                eq.question_version_id,
                eq.score AS item_max_score,
                qv.bloom_levels_code
            FROM exam_questions eq
            JOIN question_versions qv ON qv.id_question_versions = eq.question_version_id
            WHERE eq.exams_id = :eid
            ORDER BY eq.sort_order ASC, eq.id_exam_questions ASC
        ");
        $stmtEq->execute([':eid' => $examId]);
        $examQuestions = $stmtEq->fetchAll();

        $scores = array_map(fn($a) => (float)($a['score'] ?? 0), $selectedAttempts);
        $maxScoreVal = $sampleSize > 0 ? round(max($scores), 2) : null;
        $minScoreVal = $sampleSize > 0 ? round(min($scores), 2) : null;
        $meanScore   = $sampleSize > 0 ? round(array_sum($scores) / $sampleSize, 4) : null;
        $sdScore     = $sampleSize > 1 ? $this->calculateSampleSd($scores, (float)$meanScore) : ($sampleSize === 1 ? 0.0 : null);

        // คำนวณสถิติรายข้อ (p_value, discrimination, delta)
        $itemStatsPayload = [];
        $itemBinaryMatrix = []; // สำหรับ KR-20
        $itemScoreMatrix  = []; // สำหรับ Cronbach Alpha

        // จัดกลุ่มผู้สอบสูง/ต่ำ (27% บน-ล่าง)
        $sortedAttempts = $selectedAttempts;
        usort($sortedAttempts, fn($a, $b) => ((float)$b['score']) <=> ((float)$a['score']));
        $groupN = $sampleSize >= 2 ? max(1, (int)floor($sampleSize * 0.27)) : 0;
        $highAttemptIds = $groupN > 0 ? array_map(fn($a) => (int)$a['id_attempts'], array_slice($sortedAttempts, 0, $groupN)) : [];
        $lowAttemptIds  = $groupN > 0 ? array_map(fn($a) => (int)$a['id_attempts'], array_slice($sortedAttempts, -$groupN)) : [];

        $selectedAttemptIds = array_map(static fn(array $a): int => (int)$a['id_attempts'], $selectedAttempts);
        $ansPh = $selectedAttemptIds !== []
            ? implode(',', array_fill(0, count($selectedAttemptIds), '?'))
            : '';

        $stmtAnsByVer = $ansPh !== ''
            ? $this->db->prepare("
                SELECT attempts_id, is_correct, score
                FROM attempt_answers
                WHERE question_version_id = ?
                    AND attempts_id IN ({$ansPh})
            ")
            : null;

        foreach ($examQuestions as $eq) {
            $eqId   = (int)$eq['id_exam_questions'];
            $vid    = (int)$eq['question_version_id'];
            $eqMax  = (float)$eq['item_max_score'];
            $bloom  = (string)$eq['bloom_levels_code'];

            $ansMap = [];
            if ($stmtAnsByVer !== null) {
                $stmtAnsByVer->execute(array_merge([$vid], $selectedAttemptIds));
                foreach ($stmtAnsByVer->fetchAll() as $aRow) {
                    $ansMap[(int)$aRow['attempts_id']] = $aRow;
                }
            }

            $correctCount  = 0;
            $wrongCount    = 0;
            $answeredCount = 0;
            $omittedCount  = 0;
            $highCorrect   = 0;
            $lowCorrect    = 0;
            $binaryVec     = [];
            $scoreVec      = [];
            $pbCorrectScores = [];
            $pbWrongScores   = [];

            foreach ($selectedAttempts as $att) {
                $attId = (int)$att['id_attempts'];
                $attTotal = (float)($att['score'] ?? 0);
                $ans = $ansMap[$attId] ?? null;

                $isRight = false;
                $itemEarned = 0.0;

                if ($ans !== null) {
                    $answeredCount++;
                    $itemEarned = (float)($ans['score'] ?? 0);
                    if ($ans['is_correct'] !== null) {
                        $isRight = ((int)$ans['is_correct'] === 1);
                    } elseif ($eqMax > 0 && $itemEarned >= $eqMax) {
                        $isRight = true;
                    }
                } else {
                    $omittedCount++;
                }

                if ($isRight) {
                    $correctCount++;
                    $pbCorrectScores[] = $attTotal;
                } else {
                    $wrongCount++;
                    $pbWrongScores[] = $attTotal;
                }

                if (in_array($attId, $highAttemptIds, true) && $isRight) {
                    $highCorrect++;
                }
                if (in_array($attId, $lowAttemptIds, true) && $isRight) {
                    $lowCorrect++;
                }

                $binaryVec[] = $isRight ? 1 : 0;
                $scoreVec[]  = $itemEarned;
            }

            $pValue = $sampleSize > 0 ? round($correctCount / $sampleSize, 4) : null;
            $qValue = $pValue !== null ? round(1.0 - $pValue, 4) : null;

            $rUpperLower = ($groupN > 0)
                ? round(($highCorrect - $lowCorrect) / $groupN, 4)
                : null;

            $rPointBiserial = $this->calculatePointBiserial($pbCorrectScores, $pbWrongScores, $scores, $sdScore);

            $rPrimary = match ($rMethod) {
                'upper_lower'    => $rUpperLower,
                'point_biserial' => $rPointBiserial,
                default          => $rUpperLower ?? $rPointBiserial,
            };

            $deltaValue = ($pValue !== null && $pValue > 0 && $pValue < 1)
                ? round(13.0 + 4.0 * $this->probitApprox(1.0 - $pValue), 2)
                : null;

            $itemStatsPayload[] = [
                'exam_question_id'   => $eqId,
                'question_version_id' => $vid,
                'bloom_levels_code'  => $bloom,
                'correct_count'      => $correctCount,
                'wrong_count'        => $wrongCount,
                'answered_count'     => $answeredCount,
                'omitted_count'      => $omittedCount,
                'high_group_n'       => $groupN,
                'low_group_n'        => $groupN,
                'p_value'            => $pValue,
                'q_value'            => $qValue,
                'r_value'            => $rPrimary,
                'r_upper_lower'      => $rUpperLower,
                'r_point_biserial'   => $rPointBiserial,
                'delta_value'        => $deltaValue,
            ];

            $itemBinaryMatrix[] = $binaryVec;
            $itemScoreMatrix[]  = $scoreVec;
        }

        $kr20 = $this->calculateKr20($itemBinaryMatrix, $sampleSize);
        $cronbachAlpha = $this->calculateCronbachAlpha($itemScoreMatrix, $sampleSize);

        $this->db->beginTransaction();
        try {
            // ล็อกแถวชุดข้อสอบเพื่อเรียงคิวการคำนวณ run_no และสลับ is_current ไม่ให้ชนกัน
            $stmtLockExam = $this->db->prepare("
                SELECT id_exams
                FROM exams
                WHERE id_exams = :eid
                AND deleted_at IS NULL
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLockExam->execute([':eid' => $examId]);
            if (!$stmtLockExam->fetchColumn()) {
                $this->db->rollBack();
                return ['error' => [404, 'EXAM_NOT_FOUND', 'ไม่พบข้อมูลชุดข้อสอบ']];
            }

            $stmtNextRun = $this->db->prepare("
                SELECT COALESCE(MAX(run_no), 0) + 1
                FROM exam_statistics
                WHERE exams_id = :eid
                AND section_scope_key = :scope_key
            ");
            $stmtNextRun->execute([
                ':eid'       => $examId,
                ':scope_key' => $scopeKey,
            ]);
            $nextRunNo = (int)$stmtNextRun->fetchColumn();

            $this->softDeleteStaleStatisticsRuns(35);

            // ปลด is_current เดิมในขอบเขตเดียวกันก่อน (เพื่อให้ผ่าน Unique Index uq_stats_current_run)
            $this->db->prepare("
                UPDATE exam_statistics
                SET is_current = 0
                WHERE exams_id = :eid
                AND section_scope_key = :scope_key
                AND is_current = 1
            ")->execute([
                ':eid'       => $examId,
                ':scope_key' => $scopeKey,
            ]);

            $nowStr = date('Y-m-d H:i:s');
            $stmtIns = $this->db->prepare("
                INSERT INTO exam_statistics (
                    exams_id, courses_id, sections_id, section_scope_key,
                    run_no, calculation_status, calculation_type,
                    attempt_selection_mode, include_makeup_attempts, r_method, formula_version,
                    sample_size, max_score_val, min_score_val, mean_score, sd_score,
                    reliability_kr20, reliability_cronbach_alpha, pass_percent,
                    is_current, calculated_by, calculation_started_at,
                    completed_at, calculated_at, created_at
                ) VALUES (
                    :eid, :cid, :sid, :scope_key,
                    :run_no, 'completed', :calc_type,
                    :sel_mode, :include_makeup, :r_method, 'v1',
                    :sample_size, :max_val, :min_val, :mean_val, :sd_val,
                    :kr20, :alpha, :pass_pct,
                    1, :calc_by, :started_at,
                    :completed_at, :calculated_at, :created_at
                )
            ");
            $stmtIns->execute([
                ':eid'            => $examId,
                ':cid'            => $courseId,
                ':sid'            => $sectionId,
                ':scope_key'      => $scopeKey,
                ':run_no'         => $nextRunNo,
                ':calc_type'      => $nextRunNo === 1 ? 'initial' : 'recalculation',
                ':sel_mode'       => $selectionMode,
                ':include_makeup' => $includeMakeupAttempts ? 1 : 0,
                ':r_method'       => $rMethod,
                ':sample_size'    => $sampleSize,
                ':max_val'        => $maxScoreVal,
                ':min_val'        => $minScoreVal,
                ':mean_val'       => $meanScore,
                ':sd_val'         => $sdScore,
                ':kr20'           => $kr20,
                ':alpha'          => $cronbachAlpha,
                ':pass_pct'       => $passPercent,
                ':calc_by'        => $calculatedBy,
                ':started_at'     => $nowStr,
                ':completed_at'   => $nowStr,
                ':calculated_at'  => $nowStr,
                ':created_at'     => $nowStr,
            ]);

            $statId = (int)$this->db->lastInsertId();

            $stmtInsAtt = $this->db->prepare("
                INSERT IGNORE INTO exam_statistics_attempts (
                    exam_statistics_id, exams_id, courses_id, attempts_id, users_id, selected_at
                ) VALUES (:stat_id, :eid, :cid, :att_id, :uid, NOW())
            ");
            foreach ($selectedAttempts as $att) {
                $stmtInsAtt->execute([
                    ':stat_id' => $statId,
                    ':eid'     => $examId,
                    ':cid'     => $courseId,
                    ':att_id'  => (int)$att['id_attempts'],
                    ':uid'     => (int)$att['users_id'],
                ]);
            }

            $stmtInsItem = $this->db->prepare("
                INSERT INTO exam_item_statistics (
                    exam_statistics_id, exams_id, exam_question_id, question_version_id,
                    bloom_levels_code, correct_count, wrong_count, answered_count, omitted_count,
                    high_group_n, low_group_n, p_value, q_value, r_value,
                    r_upper_lower, r_point_biserial, delta_value
                ) VALUES (
                    :stat_id, :eid, :eq_id, :vid,
                    :bloom, :correct_c, :wrong_c, :ans_c, :omit_c,
                    :high_n, :low_n, :p_val, :q_val, :r_val,
                    :r_ul, :r_pb, :delta_val
                )
            ");

            foreach ($itemStatsPayload as $item) {
                $stmtInsItem->execute([
                    ':stat_id'   => $statId,
                    ':eid'       => $examId,
                    ':eq_id'     => $item['exam_question_id'],
                    ':vid'       => $item['question_version_id'],
                    ':bloom'     => $item['bloom_levels_code'],
                    ':correct_c' => $item['correct_count'],
                    ':wrong_c'   => $item['wrong_count'],
                    ':ans_c'     => $item['answered_count'],
                    ':omit_c'    => $item['omitted_count'],
                    ':high_n'    => $item['high_group_n'],
                    ':low_n'     => $item['low_group_n'],
                    ':p_val'     => $item['p_value'],
                    ':q_val'     => $item['q_value'],
                    ':r_val'     => $item['r_value'],
                    ':r_ul'      => $item['r_upper_lower'],
                    ':r_pb'      => $item['r_point_biserial'],
                    ':delta_val' => $item['delta_value'],
                ]);
            }

            $this->db->commit();

            return [
                'data' => $this->getStatisticsBundle($examId, $statId),
            ];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * คำนวณสถิติภาพรวมของชุดสอบอัตโนมัติ (เรียกหลัง commit Transaction หลักเสมอ)
     */
    public function recalculateAutoStatistics(int $examId, int $actorUserId): ?array
    {
        try {
            $result = $this->calculateAndStoreStatistics(
                $examId,
                null,            // รวมทุกกลุ่มเรียน
                'highest_score', // ใช้คะแนนสูงสุดต่อคน (ตรงกับรายงานคะแนน)
                'both',          // คำนวณทั้ง Upper-Lower และ Point-Biserial
                null,
                $actorUserId
            );

            return $result['data'] ?? null;
        } catch (Throwable $e) {
            // ไม่ให้ขัดจังหวะการปิดสอบหรือส่งข้อสอบ หากคำนวณสถิติไม่สำเร็จ
            error_log('[AutoStatistics] exam_id=' . $examId . ' error: ' . $e->getMessage());
            return null;
        }
    }

    /**
     * [Task 47] ดึงรายการรอบ run และรายละเอียดสถิติ (default คือ run ที่มี is_current = 1)
     */
    public function getStatisticsBundle(int $examId, ?int $specificStatId = null): array
    {
        $stmtRuns = $this->db->prepare("
            SELECT
                id_exam_statistics,
                exams_id,
                courses_id,
                sections_id,
                run_no,
                attempt_selection_mode,
                include_makeup_attempts,
                r_method,
                sample_size,
                max_score_val,
                min_score_val,
                mean_score,
                sd_score,
                reliability_kr20,
                reliability_cronbach_alpha,
                is_current,
                calculated_at
            FROM exam_statistics
            WHERE exams_id = :eid
            ORDER BY run_no DESC, id_exam_statistics DESC
        ");
        $stmtRuns->execute([':eid' => $examId]);
        $runs = $stmtRuns->fetchAll();

        $targetStat = null;
        if ($specificStatId !== null) {
            foreach ($runs as $r) {
                if ((int)$r['id_exam_statistics'] === $specificStatId) {
                    $targetStat = $r;
                    break;
                }
            }
        }
        if ($targetStat === null && $runs !== []) {
            foreach ($runs as $r) {
                if ((int)$r['is_current'] === 1) {
                    $targetStat = $r;
                    break;
                }
            }
            if ($targetStat === null) {
                $targetStat = $runs[0];
            }
        }

        $itemStats = [];
        if ($targetStat !== null) {
            $stmtItems = $this->db->prepare("
                SELECT
                    eis.*,
                    eq.sort_order,
                    eq.score AS item_max_score,
                    q.text AS question_text,
                    q.type AS question_type
                FROM exam_item_statistics eis
                JOIN exam_questions eq ON eq.id_exam_questions = eis.exam_question_id
                JOIN questions q ON q.id_questions = eq.questions_id
                WHERE eis.exam_statistics_id = :stat_id
                ORDER BY eq.sort_order ASC, eis.id_exam_item_statistics ASC
            ");
            $stmtItems->execute([':stat_id' => (int)$targetStat['id_exam_statistics']]);
            $itemStats = $stmtItems->fetchAll();
        }

        return [
            'exams_id'        => $examId,
            'runs'            => $runs,
            'current'         => $targetStat,
            'statistics'      => $targetStat,
            'item_statistics' => $itemStats,
        ];
    }

    /**
     * [Task 47] ตั้งรอบการคำนวณที่เลือกให้เป็น is_current = 1 ในขอบเขตเดียวกัน
     */
    public function setCurrentRun(int $statId): array
    {
        $this->db->beginTransaction();
        try {
            $this->softDeleteStaleStatisticsRuns(35);

            $stmt = $this->db->prepare("
                SELECT id_exam_statistics, exams_id, section_scope_key
                FROM exam_statistics
                WHERE id_exam_statistics = :id
                LIMIT 1
            ");
            $stmt->execute([':id' => $statId]);
            $stat = $stmt->fetch();
            if (!$stat) {
                $this->db->rollBack();
                return ['error' => [404, 'STATISTICS_NOT_FOUND', 'ไม่พบรอบการคำนวณสถิติที่ระบุ']];
            }

            $examId   = (int)$stat['exams_id'];
            $scopeKey = (int)$stat['section_scope_key'];

            // ล็อกแถวแม่ exams เพื่อกันการสลับ is_current ชนกัน
            $this->db->prepare("
                SELECT id_exams
                FROM exams
                WHERE id_exams = :eid
                LIMIT 1
                FOR UPDATE
            ")->execute([':eid' => $examId]);

            // ปลด is_current เดิมของรอบอื่นในขอบเขตเดียวกัน
            $this->db->prepare("
                UPDATE exam_statistics
                SET is_current = 0
                WHERE exams_id = :eid
                    AND section_scope_key = :scope_key
                    AND is_current = 1
            ")->execute([
                ':eid'       => $examId,
                ':scope_key' => $scopeKey,
            ]);

            // ตั้งรอบที่เลือกเป็น is_current = 1 และอัปเดตเวลาเคลื่อนไหว
            $this->db->prepare("
                UPDATE exam_statistics
                SET is_current = 1,
                    calculated_at = NOW()
                WHERE id_exam_statistics = :id
            ")->execute([':id' => $statId]);

            $this->db->commit();

            return ['data' => $this->getStatisticsBundle($examId, $statId)];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * [FR-19] ดึงคำตอบข้อสอบอัตนัยของนิสิตที่ส่งข้อสอบแล้ว เพื่อส่งออกเป็นไฟล์ Word
     */
    public function getSubjectiveAnswersForExport(
        int $examId,
        ?int $sectionId = null,
        ?int $examQuestionId = null
    ): array {
        $exam = $this->findExamById($examId);
        if (!$exam) {
            return ['error' => [404, 'EXAM_NOT_FOUND', 'ไม่พบข้อมูลชุดข้อสอบ']];
        }

        $course = $this->findCourseById((int)$exam['courses_id']);

        $sql = "
            SELECT
                eq.id_exam_questions,
                eq.sort_order,
                eq.score AS item_max_score,
                q.id_questions,
                q.type AS question_type,
                q.text AS question_text,
                att.id_attempts,
                att.attempt_no,
                att.submitted_at,
                s.section_no,
                u.id_users,
                u.student_code,
                u.display_name,
                aa.answer_text,
                aa.score AS current_score
            FROM attempts att
            JOIN users u ON u.id_users = att.users_id
            LEFT JOIN sections s ON s.id_sections = att.sections_id
            JOIN exam_questions eq ON eq.exams_id = att.exams_id
            JOIN questions q ON q.id_questions = eq.questions_id
            LEFT JOIN attempt_answers aa
              ON aa.attempts_id = att.id_attempts
             AND aa.exam_question_id = eq.id_exam_questions
             AND aa.question_version_id = eq.question_version_id
            WHERE att.exams_id = :eid
              AND att.status IN ('submitted', 'auto_submitted')
              AND q.type IN ('short_answer', 'essay', 'subjective')
        ";

        $params = [':eid' => $examId];

        if ($sectionId !== null) {
            $sql .= " AND att.sections_id = :sid";
            $params[':sid'] = $sectionId;
        }

        if ($examQuestionId !== null) {
            $sql .= " AND eq.id_exam_questions = :eq_id";
            $params[':eq_id'] = $examQuestionId;
        }

        $sql .= " ORDER BY eq.sort_order ASC, s.section_no ASC, u.student_code ASC, att.attempt_no DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        return [
            'data' => [
                'exam'   => $exam,
                'course' => $course,
                'items'  => $rows,
            ],
        ];
    }


    // ลบสถิติที่เก่ากว่า X วัน (default 35 วัน) โดยไม่ลบจริง แต่ตั้ง deleted_at และ is_current = 0
    public function softDeleteStaleStatisticsRuns(int $inactiveDays = 35): int
    {
        $days = max(1, $inactiveDays);
        $stmt = $this->db->prepare("
        UPDATE exam_statistics
        SET is_current = 0
        WHERE is_current = 1
        AND TIMESTAMPDIFF(DAY, COALESCE(completed_at, calculated_at, created_at), NOW()) >= :days
    ");
        $stmt->execute([':days' => $days]);

        return $stmt->rowCount();
    }

    public function userTeachesCourse(int $userId, int $courseId): bool
    {
        if ($userId <= 0 || $courseId <= 0) {
            return false;
        }

        $stmt = $this->db->prepare("
            SELECT 1
            FROM section_staff ss
            JOIN sections s ON s.id_sections = ss.section_id
            JOIN course_offerings co ON co.id_course_offerings = s.course_offerings_id
            WHERE ss.user_id = :user_id
              AND co.courses_id = :course_id
            LIMIT 1
        ");
        $stmt->execute([
            ':user_id'   => $userId,
            ':course_id' => $courseId,
        ]);

        return (bool)$stmt->fetchColumn();
    }

    public function findExamAccessMeta(int $examId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT id_exams, courses_id, created_by
            FROM exams
            WHERE id_exams = :id
              AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':id' => $examId]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    public function findExamIdByStatisticsId(int $statId): ?int
    {
        $stmt = $this->db->prepare("
            SELECT exams_id
            FROM exam_statistics
            WHERE id_exam_statistics = :id
            LIMIT 1
        ");
        $stmt->execute([':id' => $statId]);
        $val = $stmt->fetchColumn();

        return $val !== false ? (int)$val : null;
    }

    private function selectAttemptsForRun(
        int $examId,
        ?int $sectionId,
        string $mode,
        bool $includeMakeupAttempts = true
    ): array {
        $params = [':eid' => $examId];

        if ($includeMakeupAttempts) {
            // รวมชุดแม่ + ชุดลูก (parent_exam_id = :eid) ที่ได้รับ grant แบบ make_up เท่านั้น
            $examScopeSql = "
                (
                    a.exams_id = :eid
                    OR (
                        e.parent_exam_id = :parent_eid
                        AND e.deleted_at IS NULL
                        AND e.status IN ('published', 'closed')
                        AND g.grant_type = 'make_up'
                    )
                )
            ";
            $params[':parent_eid'] = $examId;
        } else {
            // ไม่รวมสอบซ่อม (เอาเฉพาะชุดแม่และไม่ใช่ grant make_up/late)
            $examScopeSql = "
                a.exams_id = :eid
                AND COALESCE(g.grant_type, 'normal') NOT IN ('make_up', 'late')
            ";
        }

        $sql = "
            SELECT a.*
            FROM attempts a
            JOIN exams e ON e.id_exams = a.exams_id
            LEFT JOIN exam_eligibility_grants g
                ON g.id_exam_eligibility_grants = a.exam_eligibility_grant_id
            WHERE {$examScopeSql}
                AND a.status IN ('submitted', 'auto_submitted')
                AND NOT EXISTS (
                    SELECT 1
                    FROM attempt_answers aa
                    JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
                    JOIN questions q ON q.id_questions = eq.questions_id
                    WHERE aa.attempts_id = a.id_attempts
                    AND q.type NOT IN ('multiple_choice', 'true_false')
                    AND aa.score IS NULL
                )
        ";

        if ($sectionId !== null) {
            $sql .= " AND a.sections_id = :sid";
            $params[':sid'] = $sectionId;
        }

        $sql .= " ORDER BY a.users_id ASC, COALESCE(a.score, 0) DESC, a.submitted_at ASC, a.id_attempts ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        if ($mode === 'all') {
            return $rows;
        }

        $byUser = [];
        foreach ($rows as $row) {
            $uid = (int)$row['users_id'];
            $byUser[$uid][] = $row;
        }

        $picked = [];
        foreach ($byUser as $userAttempts) {
            if ($mode === 'first') {
                usort($userAttempts, static function (array $a, array $b): int {
                    $cmp = strcmp((string)($a['submitted_at'] ?? ''), (string)($b['submitted_at'] ?? ''));
                    return $cmp !== 0 ? $cmp : ((int)$a['id_attempts'] <=> (int)$b['id_attempts']);
                });
                $picked[] = $userAttempts[0];
            } elseif ($mode === 'latest') {
                usort($userAttempts, static function (array $a, array $b): int {
                    $cmp = strcmp((string)($b['submitted_at'] ?? ''), (string)($a['submitted_at'] ?? ''));
                    return $cmp !== 0 ? $cmp : ((int)$b['id_attempts'] <=> (int)$a['id_attempts']);
                });
                $picked[] = $userAttempts[0];
            } else {
                // highest_score + Tie-breaker คงที่ด้วย id_attempts น้อยกว่า
                usort($userAttempts, static function (array $a, array $b): int {
                    $cmp = ((float)($b['score'] ?? 0)) <=> ((float)($a['score'] ?? 0));
                    return $cmp !== 0 ? $cmp : ((int)$a['id_attempts'] <=> (int)$b['id_attempts']);
                });
                $picked[] = $userAttempts[0];
            }
        }

        return $picked;
    }

    private function calculateSampleSd(array $values, float $mean): float
    {
        $n = count($values);
        if ($n <= 1) {
            return 0.0;
        }
        $sumSq = 0.0;
        foreach ($values as $v) {
            $diff = (float)$v - $mean;
            $sumSq += ($diff * $diff);
        }
        return round(sqrt($sumSq / ($n - 1)), 4);
    }

    private function calculatePointBiserial(array $correctScores, array $wrongScores, array $allScores, ?float $sdTotal): ?float
    {
        $n1 = count($correctScores);
        $n0 = count($wrongScores);
        $n  = count($allScores);
        if ($n1 === 0 || $n0 === 0 || $n <= 1 || $sdTotal === null || $sdTotal <= 0.0) {
            return null;
        }
        $mean1 = array_sum($correctScores) / $n1;
        $mean0 = array_sum($wrongScores) / $n0;
        $rpb = (($mean1 - $mean0) / $sdTotal) * sqrt(($n1 * $n0) / ($n * $n));
        return round(max(-1.0, min(1.0, $rpb)), 4);
    }

    private function calculateKr20(array $binaryMatrix, int $n): ?float
    {
        $k = count($binaryMatrix);
        if ($k < 2 || $n < 2) {
            return null;
        }
        $sumPq = 0.0;
        $studentTotals = array_fill(0, $n, 0.0);
        foreach ($binaryMatrix as $vec) {
            $p = array_sum($vec) / $n;
            $q = 1.0 - $p;
            $sumPq += ($p * $q);
            for ($i = 0; $i < $n; $i++) {
                $studentTotals[$i] += (float)$vec[$i];
            }
        }
        $meanTot = array_sum($studentTotals) / $n;
        $varTot = 0.0;
        foreach ($studentTotals as $t) {
            $varTot += (($t - $meanTot) ** 2);
        }
        $varTot /= ($n - 1);
        if ($varTot <= 0.0) {
            return 0.0;
        }
        $kr20 = ($k / ($k - 1)) * (1.0 - ($sumPq / $varTot));
        return round(max(-1.0, min(1.0, $kr20)), 4);
    }

    private function calculateCronbachAlpha(array $scoreMatrix, int $n): ?float
    {
        $k = count($scoreMatrix);
        if ($k < 2 || $n < 2) {
            return null;
        }
        $sumItemVars = 0.0;
        $studentTotals = array_fill(0, $n, 0.0);
        foreach ($scoreMatrix as $vec) {
            $meanI = array_sum($vec) / $n;
            $varI = 0.0;
            for ($i = 0; $i < $n; $i++) {
                $v = (float)$vec[$i];
                $varI += (($v - $meanI) ** 2);
                $studentTotals[$i] += $v;
            }
            $sumItemVars += ($varI / ($n - 1));
        }
        $meanTot = array_sum($studentTotals) / $n;
        $varTot = 0.0;
        foreach ($studentTotals as $t) {
            $varTot += (($t - $meanTot) ** 2);
        }
        $varTot /= ($n - 1);
        if ($varTot <= 0.0) {
            return 0.0;
        }
        $alpha = ($k / ($k - 1)) * (1.0 - ($sumItemVars / $varTot));
        return round(max(-1.0, min(1.0, $alpha)), 4);
    }

    private function probitApprox(float $p): float
    {
        if ($p <= 0.0) {
            return -3.0;
        }
        if ($p >= 1.0) {
            return 3.0;
        }
        $t = sqrt(-2.0 * log($p < 0.5 ? $p : (1.0 - $p)));
        $c0 = 2.515517;
        $c1 = 0.802853;
        $c2 = 0.010328;
        $d1 = 1.432788;
        $d2 = 0.189269;
        $d3 = 0.001308;
        $z = $t - (($c0 + $c1 * $t + $c2 * $t * $t) / (1.0 + $d1 * $t + $d2 * $t * $t + $d3 * $t * $t * $t));
        return $p >= 0.5 ? $z : -$z;
    }

    /**
     * สรุปผลสอบต่อชุดสอบ (ไม่ส่งชื่อหรือคะแนนดิบรายคน)
     */
    public function getExamSummaryReport(
        ?int $academicTermId = null,
        ?int $courseId = null,
        ?int $courseOfferingId = null,
        string $attemptType = 'all'
    ): array {
        $sql = "
            SELECT
                e.id_exams,
                e.courses_id,
                e.title,
                e.status,
                e.close_at,
                e.course_offerings_id,
                c.code AS course_code,
                c.name AS course_name,
                p.name AS program_name,
                COALESCE(co.pass_percent, 50.00) AS pass_percent
            FROM exams e
            JOIN courses c ON c.id_courses = e.courses_id
            JOIN course_offerings co ON co.id_course_offerings = e.course_offerings_id
            JOIN program_versions pv ON pv.id_program_versions = co.program_versions_id
            JOIN programs p ON p.id_programs = pv.programs_id
            WHERE e.deleted_at IS NULL
                AND c.deleted_at IS NULL
        ";

        $params = [];
        if ($academicTermId !== null) {
            $sql .= " AND co.academic_terms_id = :term_id";
            $params[':term_id'] = $academicTermId;
        }
        if ($courseId !== null) {
            $sql .= " AND e.courses_id = :course_id";
            $params[':course_id'] = $courseId;
        }
        if ($courseOfferingId !== null) {
            $sql .= " AND e.course_offerings_id = :offering_id";
            $params[':offering_id'] = $courseOfferingId;
        }
        $sql .= " ORDER BY e.id_exams DESC";

        $stmtExams = $this->db->prepare($sql);
        $stmtExams->execute($params);
        $exams = $stmtExams->fetchAll();

        $stmtMaxQ = $this->db->prepare("
            SELECT COALESCE(SUM(score), 0)
            FROM exam_questions
            WHERE exams_id = :eid
        ");

        $attemptTypeSql = '';
        if ($attemptType === 'first') {
            $attemptTypeSql = "
                AND (
                    SELECT COUNT(*)
                    FROM course_members cm_r
                    JOIN course_offerings co_r ON co_r.id_course_offerings = cm_r.course_offerings_id
                    WHERE cm_r.user_id = ee.users_id
                        AND co_r.courses_id = co.courses_id
                        AND cm_r.course_offerings_id <= co.id_course_offerings
                ) = 1
            ";
        } elseif ($attemptType === 'retake') {
            $attemptTypeSql = "
                AND (
                    SELECT COUNT(*)
                    FROM course_members cm_r
                    JOIN course_offerings co_r ON co_r.id_course_offerings = cm_r.course_offerings_id
                    WHERE cm_r.user_id = ee.users_id
                        AND co_r.courses_id = co.courses_id
                        AND cm_r.course_offerings_id <= co.id_course_offerings
                ) > 1
            ";
        }

        $stmtStudents = $this->db->prepare("
            SELECT
                ee.users_id,
                COALESCE(spe.current_year_level, 0) AS year_level,
                best_att.id_attempts,
                best_att.status AS attempt_status,
                best_att.score,
                best_att.max_score,
                (
                    SELECT COUNT(*)
                    FROM attempt_answers aa
                    JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
                    JOIN questions q ON q.id_questions = eq.questions_id
                    WHERE aa.attempts_id = best_att.id_attempts
                        AND q.type IN ('short_answer', 'essay', 'matching')
                        AND aa.score IS NULL
                        AND TRIM(COALESCE(aa.answer_text, '')) <> ''
                ) AS pending_manual
            FROM exam_eligibilities ee
            JOIN course_offerings co ON co.id_course_offerings = ee.course_offerings_id
            LEFT JOIN student_program_enrollments spe
                ON spe.users_id = ee.users_id
                AND spe.program_versions_id = co.program_versions_id
            LEFT JOIN attempts best_att ON best_att.id_attempts = (
                SELECT a2.id_attempts
                FROM attempts a2
                WHERE a2.exams_id = ee.exams_id
                    AND a2.users_id = ee.users_id
                    AND a2.status <> 'cancelled'
                ORDER BY (a2.status IN ('submitted', 'auto_submitted')) DESC,
                            COALESCE(a2.score, -1) DESC,
                            a2.attempt_no DESC
                LIMIT 1
            )
            WHERE ee.exams_id = :eid
                AND ee.status = 'eligible'
                {$attemptTypeSql}
        ");

        $result = [];
        foreach ($exams as $ex) {
            $examId = (int)$ex['id_exams'];
            $passPct = (float)$ex['pass_percent'];

            $stmtMaxQ->execute([':eid' => $examId]);
            $fallbackMaxScore = (float)$stmtMaxQ->fetchColumn();

            $stmtStudents->execute([':eid' => $examId]);
            $rows = $stmtStudents->fetchAll();

            $nowTs       = time();
            $closeTs     = !empty($ex['close_at']) ? strtotime((string)$ex['close_at']) : false;
            $examStatus  = (string)$ex['status'];
            $isExamEnded = in_array($examStatus, ['closed', 'archived'], true)
                || ($examStatus === 'published' && $closeTs !== false && $nowTs > $closeTs);

            $eligibleCount   = count($rows);
            $submittedCount  = 0;
            $inProgressCount = 0;
            $notStartedCount = 0;
            $absentCount     = 0;
            $scores         = [];
            $passedCount    = 0;
            $failedCount    = 0;
            $failedByYear   = [];
            $passedByYear   = [];

            foreach ($rows as $r) {
                $attStatus = (string)($r['attempt_status'] ?? '');
                $isSubmitted = in_array($attStatus, ['submitted', 'auto_submitted'], true);

                if (!$isSubmitted) {
                    if ($attStatus === 'in_progress') {
                        $inProgressCount++;
                    } elseif ($isExamEnded) {
                        $absentCount++;
                    } else {
                        $notStartedCount++;
                    }
                    continue;
                }

                $submittedCount++;
                if ((int)($r['pending_manual'] ?? 0) > 0) {
                    continue;
                }
                $earned = (float)($r['score'] ?? 0);
                $maxSc  = ($r['max_score'] !== null && (float)$r['max_score'] > 0)
                    ? (float)$r['max_score']
                    : $fallbackMaxScore;

                $scores[] = round($earned, 2);
                $pct = $maxSc > 0 ? (($earned / $maxSc) * 100.0) : 0.0;

                $yrKey = (string)(int)($r['year_level'] ?? 0);
                if ($pct >= $passPct) {
                    $passedCount++;
                    $passedByYear[$yrKey] = ($passedByYear[$yrKey] ?? 0) + 1;
                } else {
                    $failedCount++;
                    $failedByYear[$yrKey] = ($failedByYear[$yrKey] ?? 0) + 1;
                }
            }

            ksort($failedByYear);
            ksort($passedByYear);

            $result[] = [
                'id_exams'             => $examId,
                'courses_id'           => (int)$ex['courses_id'],
                'course_offerings_id'  => (int)$ex['course_offerings_id'],
                'title'                => (string)$ex['title'],
                'course_code'          => (string)$ex['course_code'],
                'course_name'          => (string)$ex['course_name'],
                'program_name'         => (string)$ex['program_name'],
                'status'               => (string)$ex['status'],
                'close_at'             => $ex['close_at'],
                'pass_percent'         => round($passPct, 2),
                'eligible_count'       => $eligibleCount,
                'submitted_count'      => $submittedCount,
                'in_progress_count'    => $inProgressCount,
                'not_started_count'    => $notStartedCount,
                'absent_count'         => $absentCount,
                'mean_score'           => $scores !== [] ? round(array_sum($scores) / count($scores), 2) : null,
                'full_score'           => round($fallbackMaxScore, 2),
                'max_score'            => $scores !== [] ? round(max($scores), 2) : null,
                'min_score'            => $scores !== [] ? round(min($scores), 2) : null,
                'passed_count'         => $passedCount,
                'failed_count'         => $failedCount,
                'passed_by_year_level' => $passedByYear,
                'failed_by_year_level' => $failedByYear,
            ];
        }

        return $result;
    }

    /**
     * รายชื่อนิสิตที่ผลสอบต่ำกว่าเกณฑ์ (ไม่ส่งคะแนนดิบรายบุคคล)
     */
    public function getAtRiskStudentsReport(
        ?int $academicTermId = null,
        ?int $courseId = null,
        ?int $courseOfferingId = null,
        string $attemptType = 'all'
    ): array {
        $sql = "
            SELECT
                u.id_users,
                u.student_code,
                u.display_name,
                p.name AS program_name,
                spe.current_year_level,
                c.id_courses,
                c.code AS course_code,
                c.name AS course_name,
                co.pass_percent,
                e.id_exams,
                e.title AS exam_title,
                best_att.score,
                best_att.max_score,
                (
                    SELECT COALESCE(SUM(eq.score), 0)
                    FROM exam_questions eq
                    WHERE eq.exams_id = e.id_exams
                ) AS fallback_max_score
            FROM exam_eligibilities ee
            JOIN users u ON u.id_users = ee.users_id
            JOIN exams e ON e.id_exams = ee.exams_id
            JOIN courses c ON c.id_courses = e.courses_id
            JOIN course_offerings co ON co.id_course_offerings = ee.course_offerings_id
            LEFT JOIN student_program_enrollments spe
                ON spe.users_id = ee.users_id
                AND spe.program_versions_id = co.program_versions_id
            LEFT JOIN program_versions pv ON pv.id_program_versions = co.program_versions_id
            LEFT JOIN programs p ON p.id_programs = pv.programs_id
            LEFT JOIN attempts best_att ON best_att.id_attempts = (
                SELECT a2.id_attempts
                FROM attempts a2
                WHERE a2.exams_id = ee.exams_id
                    AND a2.users_id = ee.users_id
                    AND a2.status IN ('submitted', 'auto_submitted')
                ORDER BY COALESCE(a2.score, -1) DESC, a2.attempt_no DESC
                LIMIT 1
            )
            WHERE ee.status = 'eligible'
                AND best_att.id_attempts IS NOT NULL
                AND e.deleted_at IS NULL
                AND c.deleted_at IS NULL
                AND u.deleted_at IS NULL
                AND NOT EXISTS (
                    SELECT 1
                    FROM attempt_answers aa
                    JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
                    JOIN questions q ON q.id_questions = eq.questions_id
                    WHERE aa.attempts_id = best_att.id_attempts
                        AND q.type IN ('short_answer', 'essay', 'matching')
                        AND aa.score IS NULL
                        AND TRIM(COALESCE(aa.answer_text, '')) <> ''
                )
        ";

        $params = [];
        if ($academicTermId !== null) {
            $sql .= " AND co.academic_terms_id = :term_id";
            $params[':term_id'] = $academicTermId;
        }
        if ($courseId !== null) {
            $sql .= " AND c.id_courses = :course_id";
            $params[':course_id'] = $courseId;
        }
        if ($courseOfferingId !== null) {
            $sql .= " AND co.id_course_offerings = :offering_id";
            $params[':offering_id'] = $courseOfferingId;
        }
        if ($attemptType === 'first') {
            $sql .= "
                AND (
                    SELECT COUNT(*)
                    FROM course_members cm_r
                    JOIN course_offerings co_r ON co_r.id_course_offerings = cm_r.course_offerings_id
                    WHERE cm_r.user_id = ee.users_id
                        AND co_r.courses_id = co.courses_id
                        AND cm_r.course_offerings_id <= co.id_course_offerings
                ) = 1
            ";
        } elseif ($attemptType === 'retake') {
            $sql .= "
                AND (
                    SELECT COUNT(*)
                    FROM course_members cm_r
                    JOIN course_offerings co_r ON co_r.id_course_offerings = cm_r.course_offerings_id
                    WHERE cm_r.user_id = ee.users_id
                        AND co_r.courses_id = co.courses_id
                        AND cm_r.course_offerings_id <= co.id_course_offerings
                ) > 1
            ";
        }
        $sql .= " ORDER BY u.student_code ASC, u.id_users ASC, c.code ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $grouped = [];
        foreach ($rows as $r) {
            $passPct = ($r['pass_percent'] !== null && (float)$r['pass_percent'] > 0)
                ? (float)$r['pass_percent']
                : 50.0;

            $earned = (float)($r['score'] ?? 0);
            $maxSc  = ($r['max_score'] !== null && (float)$r['max_score'] > 0)
                ? (float)$r['max_score']
                : (float)($r['fallback_max_score'] ?? 0);

            $pct = $maxSc > 0 ? (($earned / $maxSc) * 100.0) : 0.0;
            if ($pct >= $passPct) {
                continue;
            }

            $uid = (int)$r['id_users'];
            if (!isset($grouped[$uid])) {
                $grouped[$uid] = [
                    'id_users'           => $uid,
                    'student_code'       => $r['student_code'],
                    'display_name'       => (string)$r['display_name'],
                    'program_name'       => $r['program_name'] !== null ? (string)$r['program_name'] : null,
                    'current_year_level' => $r['current_year_level'] !== null ? (int)$r['current_year_level'] : null,
                    '_courses'           => [],
                ];
            }

            $cid = (int)$r['id_courses'];
            if (!isset($grouped[$uid]['_courses'][$cid])) {
                $grouped[$uid]['_courses'][$cid] = [
                    'id_courses'  => $cid,
                    'course_code' => (string)$r['course_code'],
                    'course_name' => (string)$r['course_name'],
                ];
            }
        }

        $result = [];
        foreach ($grouped as $item) {
            $courses = array_values($item['_courses']);
            unset($item['_courses']);
            $item['at_risk_courses']      = $courses;
            $item['at_risk_course_count'] = count($courses);
            $result[] = $item;
        }

        return $result;
    }

    /**
     * ผลสอบรายชุดของนิสิต (สำหรับหน้าต่างดูรายละเอียดจากรายงานนิสิตที่ต่ำกว่าเกณฑ์)
     */
    public function getStudentExamResultsReport(int $studentId, ?int $academicTermId = null): ?array
    {
        $stmtStudent = $this->db->prepare("
            SELECT
                u.id_users,
                u.student_code,
                u.display_name,
                spe.current_year_level,
                p.name AS program_name
            FROM users u
            LEFT JOIN student_program_enrollments spe ON spe.users_id = u.id_users
            LEFT JOIN program_versions pv ON pv.id_program_versions = spe.program_versions_id
            LEFT JOIN programs p ON p.id_programs = pv.programs_id
            WHERE u.id_users = :uid
                AND u.deleted_at IS NULL
            ORDER BY spe.id_enrollments DESC
            LIMIT 1
        ");
        $stmtStudent->execute([':uid' => $studentId]);
        $studentRow = $stmtStudent->fetch();

        if (!$studentRow) {
            return null;
        }

        $sql = "
            SELECT
                e.id_exams,
                e.title AS exam_title,
                e.kind,
                e.status AS exam_status,
                e.close_at,
                c.code AS course_code,
                c.name AS course_name,
                co.academic_terms_id,
                COALESCE(co.pass_percent, 50.00) AS pass_percent,
                (
                    SELECT COALESCE(SUM(eq.score), 0)
                    FROM exam_questions eq
                    WHERE eq.exams_id = e.id_exams
                ) AS fallback_max_score,
                (
                    SELECT COUNT(*)
                    FROM attempts a_cnt
                    WHERE a_cnt.exams_id = e.id_exams
                        AND a_cnt.users_id = ee.users_id
                        AND a_cnt.status IN ('submitted', 'auto_submitted')
                ) AS attempt_count,
                (
                    SELECT COUNT(*)
                    FROM attempts a_ip
                    WHERE a_ip.exams_id = e.id_exams
                        AND a_ip.users_id = ee.users_id
                        AND a_ip.status = 'in_progress'
                ) AS in_progress_count,
                best_att.id_attempts AS best_attempt_id,
                best_att.score AS best_score,
                best_att.max_score AS best_max_score,
                (
                    SELECT COUNT(*)
                    FROM attempt_answers aa
                    JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
                    JOIN questions q ON q.id_questions = eq.questions_id
                    WHERE aa.attempts_id = best_att.id_attempts
                        AND q.type IN ('short_answer', 'essay', 'matching')
                        AND aa.score IS NULL
                        AND TRIM(COALESCE(aa.answer_text, '')) <> ''
                ) AS pending_manual_count
            FROM exam_eligibilities ee
            JOIN exams e ON e.id_exams = ee.exams_id
            JOIN courses c ON c.id_courses = e.courses_id
            JOIN course_offerings co ON co.id_course_offerings = ee.course_offerings_id
            LEFT JOIN attempts best_att ON best_att.id_attempts = (
                SELECT a2.id_attempts
                FROM attempts a2
                WHERE a2.exams_id = ee.exams_id
                    AND a2.users_id = ee.users_id
                    AND a2.status IN ('submitted', 'auto_submitted')
                ORDER BY COALESCE(a2.score, -1) DESC, a2.attempt_no DESC
                LIMIT 1
            )
            WHERE ee.users_id = :uid
                AND ee.status = 'eligible'
                AND e.deleted_at IS NULL
                AND c.deleted_at IS NULL
        ";

        $params = [':uid' => $studentId];
        if ($academicTermId !== null) {
            $sql .= " AND co.academic_terms_id = :term_id";
            $params[':term_id'] = $academicTermId;
        }
        $sql .= " ORDER BY e.close_at DESC, e.id_exams DESC";

        $stmtExams = $this->db->prepare($sql);
        $stmtExams->execute($params);
        $rows = $stmtExams->fetchAll();

        // Map ชื่อภาคการศึกษาจาก AcademicTermModel ถ้ามี
        $termLabels = $this->loadAcademicTermLabels();

        $results = [];
        foreach ($rows as $r) {
            $attemptCount = (int)($r['attempt_count'] ?? 0);
            $pendingManual = ((int)($r['pending_manual_count'] ?? 0)) > 0;
            $passPercent = round((float)($r['pass_percent'] ?? 50.0), 2);
            $maxScore = ($r['best_max_score'] !== null && (float)$r['best_max_score'] > 0)
                ? round((float)$r['best_max_score'], 2)
                : round((float)($r['fallback_max_score'] ?? 0), 2);

            $termIdVal = isset($r['academic_terms_id']) ? (int)$r['academic_terms_id'] : null;
            $termLabel = ($termIdVal !== null && isset($termLabels[$termIdVal]))
                ? $termLabels[$termIdVal]
                : null;
            $examStatus     = (string)($r['exam_status'] ?? '');
            $closeTs        = !empty($r['close_at']) ? strtotime((string)$r['close_at']) : false;
            $isExamEnded    = in_array($examStatus, ['closed', 'archived'], true)
                || ($examStatus === 'published' && $closeTs !== false && time() > $closeTs);
            $hasInProgress  = ((int)($r['in_progress_count'] ?? 0)) > 0;

            if ($attemptCount === 0) {
                if ($hasInProgress) {
                    $status = 'in_progress';
                } elseif ($isExamEnded) {
                    $status = 'absent';
                } else {
                    $status = 'not_started';
                }
                $percent = null;
                $score   = null;
            } elseif ($pendingManual) {
                $earned = round((float)($r['best_score'] ?? 0), 2);
                $status = 'pending';
                $score = $earned;
                $percent = $maxScore > 0 ? round(($earned / $maxScore) * 100, 1) : 0.0;
            } else {
                $earned = round((float)($r['best_score'] ?? 0), 2);
                $pct = $maxScore > 0 ? round(($earned / $maxScore) * 100, 1) : 0.0;
                $status = ($pct >= $passPercent) ? 'passed' : 'failed';
                $score = $earned;
                $percent = $pct;
            }

            $results[] = [
                'id_exams'       => (int)$r['id_exams'],
                'exam_title'     => (string)$r['exam_title'],
                'kind'           => (string)($r['kind'] ?? ''),
                'course_code'    => (string)$r['course_code'],
                'course_name'    => (string)$r['course_name'],
                'term_label'     => $termLabel,
                'close_at'       => $r['close_at'],
                'status'         => $status,
                'percent'        => $percent,
                'pass_percent'   => $passPercent,
                'score'          => $score,
                'max_score'      => $maxScore,
                'attempt_count'  => $attemptCount,
                'pending_manual' => $pendingManual,
                'make_up_status' => $this->findMakeUpStatus((int)$r['id_exams'], $studentId),
            ];
        }

        return [
            'student' => [
                'id_users'           => (int)$studentRow['id_users'],
                'student_code'       => (string)$studentRow['student_code'],
                'display_name'       => (string)$studentRow['display_name'],
                'program_name'       => $studentRow['program_name'] !== null ? (string)$studentRow['program_name'] : null,
                'current_year_level' => $studentRow['current_year_level'] !== null ? (int)$studentRow['current_year_level'] : null,
            ],
            'results' => $results,
        ];
    }

    private function loadAcademicTermLabels(): array
    {
        $stmt = $this->db->query("SELECT id_academic_terms, term_no, academic_year FROM academic_terms");
        if (!$stmt) {
            return [];
        }
        $map = [];
        foreach ($stmt->fetchAll() as $t) {
            $id = (int)($t['id_academic_terms'] ?? 0);
            if ($id <= 0) {
                continue;
            }
            $termNo = $t['term_no'] ?? null;
            $year   = $t['academic_year'] ?? null;
            if ($termNo !== null && $year !== null) {
                $map[$id] = "{$termNo}/{$year}";
            }
        }
        return $map;
    }

    private function findMakeUpStatus(int $examId, int $studentId): ?string
    {
        $stmt = $this->db->prepare("
            SELECT emr.status
            FROM exam_make_up_requests emr
            JOIN exam_eligibilities ee
                ON ee.id_exam_eligibilities = emr.exam_eligibilities_id
            WHERE ee.exams_id = :eid
                AND ee.users_id = :uid
            ORDER BY emr.id_exam_make_up_requests DESC
            LIMIT 1
        ");
        $stmt->execute([':eid' => $examId, ':uid' => $studentId]);
        $val = $stmt->fetchColumn();
        if ($val === false || $val === null) {
            return null;
        }
        $status = (string)$val;
        return in_array($status, ['pending', 'approved', 'rejected'], true) ? $status : null;
    }

    /**
     * รายวิชาสำหรับ dropdown ในหน้าติดตามผลการสอบ (แยกตามสิทธิ์)
     */
    public function getTrackingCourses(?int $teacherUserId = null, ?int $academicTermId = null): array
    {
        $sql = "
            SELECT DISTINCT
                c.id_courses,
                c.code,
                c.name
            FROM courses c
            JOIN course_offerings co ON co.courses_id = c.id_courses
        ";

        $params = [];
        $where  = ["c.deleted_at IS NULL"];

        if ($teacherUserId !== null) {
            $sql .= "
                JOIN sections s ON s.course_offerings_id = co.id_course_offerings
                JOIN section_staff ss ON ss.section_id = s.id_sections
            ";
            $where[] = "ss.user_id = :teacher_id";
            $params[':teacher_id'] = $teacherUserId;
        }

        if ($academicTermId !== null) {
            $where[] = "co.academic_terms_id = :term_id";
            $params[':term_id'] = $academicTermId;
        }

        $sql .= " WHERE " . implode(" AND ", $where) . " ORDER BY c.code ASC, c.id_courses ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        return $stmt->fetchAll();
    }

    /**
     * ดึงรายวิชาที่อาจารย์สอนทั้งหมด (สำหรับกรอง exam-summary / at-risk-students)
     */
    public function getTeacherCourseIds(int $teacherUserId): array
    {
        $stmt = $this->db->prepare("
            SELECT DISTINCT co.courses_id
            FROM section_staff ss
            JOIN sections s ON s.id_sections = ss.section_id
            JOIN course_offerings co ON co.id_course_offerings = s.course_offerings_id
            WHERE ss.user_id = :uid
        ");
        $stmt->execute([':uid' => $teacherUserId]);

        return array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
    }
}
