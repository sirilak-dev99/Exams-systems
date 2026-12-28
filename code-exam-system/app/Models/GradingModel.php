<?php

declare(strict_types=1);

final class GradingModel
{
    private PDO $db;

    public const OBJECTIVE_TYPES = ['multiple_choice', 'true_false'];
    public const ALLOWED_ASSIGNMENT_STATUSES = ['assigned', 'in_progress', 'completed', 'reassigned', 'cancelled'];

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findExamById(int $examId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT id_exams, title, status
            FROM exams
            WHERE id_exams = :id
              AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':id' => $examId]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    public function activeUserExists(int $userId): bool
    {
        $stmt = $this->db->prepare("
            SELECT 1
            FROM users
            WHERE id_users = :id
              AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':id' => $userId]);

        return (bool)$stmt->fetchColumn();
    }

    /**
     * [Task 42] ตรวจคำตอบปรนัยและหลายตัวเลือกตาม question_options.is_correct และ scoring_logic
     * พร้อมคำนวณคะแนนรวม attempts.score ให้เท่ากับผลรวมรายข้อ
     */
    /**
     * @return array<string, mixed>
     */
    public function gradeObjectiveAttempt(int $attemptId, int $graderUserId): array
    {
        $this->db->beginTransaction();
        try {
            $stmtAtt = $this->db->prepare("
                SELECT *
                FROM attempts
                WHERE id_attempts = :id
                LIMIT 1
                FOR UPDATE
            ");
            $stmtAtt->execute([':id' => $attemptId]);
            $attempt = $stmtAtt->fetch();

            if (!$attempt) {
                $this->db->rollBack();
                return ['error' => [404, 'ATTEMPT_NOT_FOUND', 'ไม่พบข้อมูลรอบการสอบ']];
            }
            if (!in_array((string)($attempt['status'] ?? ''), ['submitted', 'auto_submitted'], true)) {
                $this->db->rollBack();
                return [
                    'error' => [
                        422,
                        'ATTEMPT_NOT_SUBMITTED',
                        'สามารถตรวจคะแนนได้เฉพาะรอบการสอบที่ส่งแล้วเท่านั้น',
                    ],
                ];
            }

            $examId = (int)$attempt['exams_id'];
            $this->setAuditSessionVars($graderUserId, 'Auto-graded objective questions by scoring_logic');

            // ดึงข้อสอบในชุดสอบพร้อม scoring_logic
            $stmtEq = $this->db->prepare("
                SELECT
                    eq.id_exam_questions,
                    eq.question_version_id,
                    eq.score AS max_score,
                    q.type,
                    q.scoring_logic
                FROM exam_questions eq
                JOIN questions q ON q.id_questions = eq.questions_id
                WHERE eq.exams_id = :eid
            ");
            $stmtEq->execute([':eid' => $examId]);
            $eqMap = [];
            $examMaxScore = 0.0;
            foreach ($stmtEq->fetchAll() as $row) {
                $eqMap[(int)$row['id_exam_questions']] = $row;
                $examMaxScore += (float)$row['max_score'];
            }
            $examMaxScore = round($examMaxScore, 2);

            $stmtAns = $this->db->prepare("
                SELECT *
                FROM attempt_answers
                WHERE attempts_id = :aid
                ORDER BY id_attempt_answers ASC
            ");
            $stmtAns->execute([':aid' => $attemptId]);
            $answers = $stmtAns->fetchAll();

            $stmtHasManual = $this->db->prepare("
                SELECT 1
                FROM score_versions
                WHERE attempt_answer_id = :aaid
                    AND COALESCE(reason, '') NOT IN (
                        'Auto-graded on submit',
                        'Auto-graded on auto-submit',
                        'Auto-graded objective questions by scoring_logic'
                    )
                LIMIT 1
            ");
            $stmtCorrect = $this->db->prepare("
                SELECT id_question_options
                FROM question_options
                WHERE question_versions_id = :vid
                  AND is_correct = 1
                ORDER BY id_question_options ASC
            ");
            $stmtSelected = $this->db->prepare("
                SELECT question_options_id
                FROM attempt_answer_options
                WHERE attempt_answers_id = :aaid
                ORDER BY question_options_id ASC
            ");
            $stmtUpdateAns = $this->db->prepare("
                UPDATE attempt_answers
                SET is_correct = :is_correct,
                    score = :score
                WHERE id_attempt_answers = :aaid
            ");

            $items = [];
            foreach ($answers as $ans) {
                $aaId = (int)$ans['id_attempt_answers'];
                $eqId = (int)$ans['exam_question_id'];
                $vid  = (int)$ans['question_version_id'];
                $eq   = $eqMap[$eqId] ?? null;

                if (!$eq || !in_array($eq['type'], self::OBJECTIVE_TYPES, true)) {
                    $items[] = [
                        'id_attempt_answers' => $aaId,
                        'exam_question_id'   => $eqId,
                        'type'               => $eq['type'] ?? 'unknown',
                        'scoring_logic'      => $eq['scoring_logic'] ?? null,
                        'score'              => $ans['score'] !== null ? (float)$ans['score'] : null,
                        'auto_graded'        => false,
                    ];
                    continue;
                }

                $itemMax = round((float)$eq['max_score'], 2);
                $logic   = strtolower(trim((string)($eq['scoring_logic'] ?? 'all_or_nothing')));

                // กันการเขียนทับข้อที่เคยถูกปรับคะแนนด้วยมือ/Rubric มาแล้ว
                $stmtHasManual->execute([':aaid' => $aaId]);
                if ($stmtHasManual->fetchColumn()) {
                    $items[] = [
                        'id_attempt_answers'      => $aaId,
                        'exam_question_id'        => $eqId,
                        'type'                    => $eq['type'],
                        'scoring_logic'           => $logic,
                        'is_correct'              => $ans['is_correct'] !== null ? (int)$ans['is_correct'] : null,
                        'score'                   => $ans['score'] !== null ? round((float)$ans['score'], 2) : null,
                        'max_score'               => $itemMax,
                        'auto_graded'             => false,
                        'skipped_manual_override' => true,
                    ];
                    continue;
                }

                $stmtCorrect->execute([':vid' => $vid]);
                $correctIds = array_map('intval', $stmtCorrect->fetchAll(PDO::FETCH_COLUMN));

                $stmtSelected->execute([':aaid' => $aaId]);
                $selectedIds = array_map('intval', $stmtSelected->fetchAll(PDO::FETCH_COLUMN));

                [$isCorrect, $earned] = AttemptModel::calculateObjectiveScore($correctIds, $selectedIds, $itemMax, $logic);

                $stmtUpdateAns->execute([
                    ':is_correct' => $isCorrect,
                    ':score'      => $earned,
                    ':aaid'       => $aaId,
                ]);

                $items[] = [
                    'id_attempt_answers' => $aaId,
                    'exam_question_id'   => $eqId,
                    'type'               => $eq['type'],
                    'scoring_logic'      => $logic,
                    'is_correct'         => $isCorrect,
                    'score'              => $earned,
                    'max_score'          => $itemMax,
                    'auto_graded'        => true,
                ];
            }

            // คำนวณคะแนนรวมให้เท่ากับผลรวมรายข้อเสมอ
            $totalScore = $this->recalculateAttemptTotalScore($attemptId, $examMaxScore);

            $this->db->commit();

            // คำนวณสถิติชุดข้อสอบอัตโนมัติหลังตรวจปรนัยใหม่
            (new ReportStatisticsModel())->recalculateAutoStatistics($examId, $graderUserId);

            $stmtReload = $this->db->prepare("
                SELECT id_attempts, exams_id, users_id, sections_id, attempt_no,
                    started_at, submitted_at, status, raw_score, score, max_score
                FROM attempts
                WHERE id_attempts = :id
                LIMIT 1
            ");
            $stmtReload->execute([':id' => $attemptId]);

            return [
                'data' => [
                    'attempt'     => $stmtReload->fetch(),
                    'total_score' => $totalScore,
                    'max_score'   => $examMaxScore,
                    'items'       => $items,
                ],
            ];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listEssayAnswersByExam(int $examId, ?string $statusFilter = null): array
    {
        $sql = "
            SELECT
                aa.id_attempt_answers,
                aa.attempts_id,
                aa.exams_id,
                aa.exam_question_id,
                aa.question_version_id,
                aa.answer_text,
                aa.answered_at,
                aa.score,
                aa.is_correct,
                a.users_id AS student_id,
                u.display_name AS student_name,
                u.student_code,
                eq.score AS max_score,
                q.text AS question_text,
                q.type AS question_type,
                ga.id_grading_assignments,
                ga.grader_id,
                ga.status AS assignment_status
            FROM attempt_answers aa
            JOIN attempts a ON a.id_attempts = aa.attempts_id
            JOIN users u ON u.id_users = a.users_id
            JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
            JOIN questions q ON q.id_questions = eq.questions_id
            LEFT JOIN grading_assignments ga
                ON ga.attempt_answer_id = aa.id_attempt_answers
                AND ga.status IN ('assigned', 'in_progress', 'completed')
            WHERE aa.exams_id = :eid
                AND q.type NOT IN ('multiple_choice', 'true_false')
                AND a.status IN ('submitted', 'auto_submitted')
        ";
        $params = [':eid' => $examId];

        if ($statusFilter === 'pending') {
            $sql .= " AND aa.score IS NULL";
        } elseif ($statusFilter === 'graded') {
            $sql .= " AND aa.score IS NOT NULL";
        }

        $sql .= " ORDER BY aa.id_attempt_answers ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        return $stmt->fetchAll();
    }

    /**
     * ดึงรายการเปลี่ยนแปลงงานตรวจข้อเขียนหลังเวลา since (ไม่ส่งข้อมูลชื่อนิสิต)
     * หากไม่ส่ง since มา จะคืนเฉพาะ server_time สำหรับใช้เป็นจุดเริ่มต้นรอบถัดไป
     */
    /**
     * @return array<string, mixed>
     */
    public function getGradingChanges(int $examId, ?string $since): array
    {
        $serverTime = (string)$this->db
            ->query("SELECT DATE_FORMAT(NOW(), '%Y-%m-%dT%H:%i:%s')")
            ->fetchColumn();

        if ($since === null) {
            return [
                'exams_id'       => $examId,
                'server_time'    => $serverTime,
                'assignments'    => [],
                'graded_answers' => [],
                'new_answers'    => [],
            ];
        }

        // 1. งานมอบหมาย / โอนงาน / เริ่มตรวจ / เสร็จสิ้น / ยกเลิก
        $stmtAssign = $this->db->prepare("
            SELECT
                ga.id_grading_assignments,
                ga.attempt_answer_id,
                ga.grader_id,
                u.display_name AS grader_name,
                ga.status,
                ga.updated_at
            FROM grading_assignments ga
            JOIN users u ON u.id_users = ga.grader_id
            WHERE ga.exams_id = :eid
                AND ga.updated_at >= :since
            ORDER BY ga.updated_at ASC, ga.id_grading_assignments ASC
        ");
        $stmtAssign->execute([':eid' => $examId, ':since' => $since]);
        $assignments = $stmtAssign->fetchAll();

        // 2. คำตอบข้อเขียนที่ถูกให้คะแนนหรือแก้คะแนนแล้ว
        $stmtGraded = $this->db->prepare("
            SELECT
                aa.id_attempt_answers AS attempt_answer_id,
                aa.score,
                eq.score AS max_score,
                (
                    SELECT sv.graded_by
                    FROM score_versions sv
                    WHERE sv.attempt_answer_id = aa.id_attempt_answers
                    ORDER BY sv.id_score_versions DESC
                    LIMIT 1
                ) AS grader_id,
                aa.updated_at AS graded_at
            FROM attempt_answers aa
            JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
            JOIN questions q ON q.id_questions = eq.questions_id
            WHERE aa.exams_id = :eid
                AND q.type NOT IN ('multiple_choice', 'true_false')
                AND aa.score IS NOT NULL
                AND aa.updated_at >= :since
            ORDER BY aa.updated_at ASC, aa.id_attempt_answers ASC
        ");
        $stmtGraded->execute([':eid' => $examId, ':since' => $since]);
        $gradedAnswers = $stmtGraded->fetchAll();

        // 3. คำตอบข้อเขียนใหม่จากนิสิตที่เพิ่งส่งข้อสอบ (ยังไม่ได้ให้คะแนน)
        $stmtNew = $this->db->prepare("
            SELECT
                aa.id_attempt_answers AS attempt_answer_id,
                ga.grader_id,
                q.type AS question_type,
                COALESCE(a.submitted_at, aa.answered_at) AS submitted_at
            FROM attempt_answers aa
            JOIN attempts a ON a.id_attempts = aa.attempts_id
            JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
            JOIN questions q ON q.id_questions = eq.questions_id
            LEFT JOIN grading_assignments ga
                ON ga.attempt_answer_id = aa.id_attempt_answers
                AND ga.status IN ('assigned', 'in_progress')
            WHERE aa.exams_id = :eid
                AND q.type NOT IN ('multiple_choice', 'true_false')
                AND a.status IN ('submitted', 'auto_submitted')
                AND aa.score IS NULL
                AND (a.submitted_at >= :since1 OR aa.updated_at >= :since2)
            ORDER BY aa.id_attempt_answers ASC
        ");
        $stmtNew->execute([
            ':eid'    => $examId,
            ':since1' => $since,
            ':since2' => $since,
        ]);
        $newAnswers = $stmtNew->fetchAll();

        return [
            'exams_id'       => $examId,
            'server_time'    => $serverTime,
            'assignments'    => $assignments,
            'graded_answers' => $gradedAnswers,
            'new_answers'    => $newAnswers,
        ];
    }

    /**
     * [Task 43] มอบหมายผู้ตรวจอัตนัยรายข้อ พร้อมกันมอบหมายซ้ำในงานที่ยังไม่เสร็จ
     */
    /**
     * @return array<string, mixed>
     */
    public function createGradingAssignment(
        int $examId,
        int $attemptAnswerId,
        int $graderId,
        int $assignedBy,
        ?string $note
    ): array {
        $stmtAns = $this->db->prepare("
            SELECT id_attempt_answers, exams_id
            FROM attempt_answers
            WHERE id_attempt_answers = :aaid
              AND exams_id = :eid
            LIMIT 1
        ");
        $stmtAns->execute([':aaid' => $attemptAnswerId, ':eid' => $examId]);
        if (!$stmtAns->fetch()) {
            return ['error' => [404, 'ATTEMPT_ANSWER_NOT_FOUND', 'ไม่พบคำตอบของนิสิตในชุดข้อสอบนี้']];
        }

        if (!$this->activeUserExists($graderId)) {
            return ['error' => [404, 'GRADER_NOT_FOUND', 'ไม่พบข้อมูลผู้ตรวจที่ระบุ']];
        }

        if (!$this->isAuthorizedGraderForExam($graderId, $examId)) {
            return [
                'error' => [
                    403,
                    'GRADER_NOT_AUTHORIZED',
                    'ผู้ตรวจที่ระบุไม่มีสิทธิ์สอนหรือดูแลรายวิชาของชุดข้อสอบนี้',
                ],
            ];
        }

        // ตรวจว่าผู้ตรวจคนเดิมยังมีงานค้าง (assigned / in_progress) ในคำตอบข้อนี้หรือไม่
        $stmtDup = $this->db->prepare("
            SELECT id_grading_assignments
            FROM grading_assignments
            WHERE attempt_answer_id = :aaid
              AND grader_id = :gid
              AND status IN ('assigned', 'in_progress')
            LIMIT 1
        ");
        $stmtDup->execute([':aaid' => $attemptAnswerId, ':gid' => $graderId]);
        if ($stmtDup->fetchColumn()) {
            return [
                'error' => [
                    409,
                    'DUPLICATE_ACTIVE_ASSIGNMENT',
                    'ผู้ตรวจคนนี้ได้รับมอบหมายให้ตรวจคำตอบข้อนี้และยังดำเนินการไม่เสร็จ',
                ],
            ];
        }

        try {
            $stmtIns = $this->db->prepare("
                INSERT INTO grading_assignments (
                    attempt_answer_id, exams_id, grader_id, assigned_by,
                    status, assigned_at, note
                ) VALUES (
                    :aaid, :eid, :gid, :assigned_by,
                    'assigned', NOW(), :note
                )
            ");
            $stmtIns->execute([
                ':aaid'        => $attemptAnswerId,
                ':eid'         => $examId,
                ':gid'         => $graderId,
                ':assigned_by' => $assignedBy,
                ':note'        => $note,
            ]);
            $id = (int)$this->db->lastInsertId();

            return ['data' => ['assignment' => $this->findAssignmentById($id)]];
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                return ['error' => [409, 'DUPLICATE_ACTIVE_ASSIGNMENT', 'ไม่สามารถมอบหมายซ้ำให้ผู้ตรวจคนเดิมในงานที่ยังไม่เสร็จได้']];
            }
            throw $e;
        }
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listAssignmentsByExam(int $examId, ?int $graderId = null, ?string $status = null): array
    {
        $sql = "
            SELECT
                ga.*,
                u.display_name AS grader_name,
                aa.exam_question_id,
                eq.questions_id,
                aa.answer_text,
                aa.score AS current_score,
                eq.score AS max_score,
                q.text AS question_text,
                q.type AS question_type
            FROM grading_assignments ga
            JOIN users u ON u.id_users = ga.grader_id
            JOIN attempt_answers aa ON aa.id_attempt_answers = ga.attempt_answer_id
            JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
            JOIN questions q ON q.id_questions = eq.questions_id
            WHERE ga.exams_id = :eid
        ";
        $params = [':eid' => $examId];

        if ($graderId !== null) {
            $sql .= " AND ga.grader_id = :gid";
            $params[':gid'] = $graderId;
        }
        if ($status !== null && in_array($status, self::ALLOWED_ASSIGNMENT_STATUSES, true)) {
            $sql .= " AND ga.status = :status";
            $params[':status'] = $status;
        }

        $sql .= " ORDER BY ga.id_grading_assignments DESC";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        return $stmt->fetchAll();
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findAssignmentById(int $assignmentId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT *
            FROM grading_assignments
            WHERE id_grading_assignments = :id
            LIMIT 1
        ");
        $stmt->execute([':id' => $assignmentId]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    /**
     * @return array<string, mixed>
     */
    public function updateAssignmentStatus(int $assignmentId, string $status, ?string $note, int $actorUserId): array
    {
        $this->db->beginTransaction();
        try {
            $stmtLock = $this->db->prepare("
                SELECT *
                FROM grading_assignments
                WHERE id_grading_assignments = :id
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLock->execute([':id' => $assignmentId]);
            $existing = $stmtLock->fetch();

            if (!$existing) {
                $this->db->rollBack();
                return ['error' => [404, 'ASSIGNMENT_NOT_FOUND', 'ไม่พบรายการมอบหมายงานตรวจ']];
            }

            // อนุญาตผู้ตรวจเจ้าของงาน, ผู้มอบหมาย, ผู้สร้างชุดสอบ, อาจารย์ผู้รับผิดชอบรายวิชา หรือ admin
            $isOwner            = (int)$existing['grader_id'] === $actorUserId;
            $isAssigner         = (int)$existing['assigned_by'] === $actorUserId;
            $isAuthorizedForExam = $this->isAuthorizedGraderForExam($actorUserId, (int)$existing['exams_id']);
            if (!$isOwner && !$isAssigner && !$isAuthorizedForExam) {
                $this->db->rollBack();
                return [
                    'error' => [
                        403,
                        'FORBIDDEN_ASSIGNMENT_UPDATE',
                        'คุณไม่มีสิทธิ์แก้ไขสถานะงานตรวจของผู้ตรวจท่านอื่น',
                    ],
                ];
            }

            $startedSql   = "started_at";
            $completedSql = "completed_at";

            if ($status === 'in_progress') {
                $startedSql   = "COALESCE(started_at, NOW())";
                $completedSql = "NULL";
            } elseif ($status === 'completed') {
                $startedSql   = "COALESCE(started_at, NOW())";
                $completedSql = "NOW()";
            } elseif (in_array($status, ['assigned', 'reassigned', 'cancelled'], true)) {
                $completedSql = "NULL";
            }

            $stmt = $this->db->prepare("
                UPDATE grading_assignments
                    SET status = :status,
                    started_at = {$startedSql},
                    completed_at = {$completedSql},
                    note = COALESCE(:note, note),
                    updated_at = NOW()
                WHERE id_grading_assignments = :id
            ");
            $stmt->execute([
                ':status' => $status,
                ':note'   => $note,
                ':id'     => $assignmentId,
            ]);

            $this->db->commit();

            return ['data' => ['assignment' => $this->findAssignmentById($assignmentId)]];
        } catch (PDOException $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }


    /**
     * [Task 45] บันทึกคะแนนตามเกณฑ์ Rubric (grading_details), บังคับเหตุผลเมื่อแก้คะแนน
     * และบันทึกประวัติลง score_versions อัตโนมัติผ่าน Trigger
     */
    /**
     * @param array<int, array{criterion_name: string, max_score: float, score_given: float, comments: ?string}> $criteria
     * @return array<string, mixed>
     */
    public function saveRubricGrade(
        int $attemptAnswerId,
        int $graderId,
        ?int $gradingAssignmentId,
        array $criteria,
        ?string $reason,
        bool $markCompleted
    ): array {
        $this->db->beginTransaction();
        try {
            // 1. หา attempts_id ก่อน แล้วล็อกแถว attempts เป็นอันดับแรก (เรียงลำดับล็อกเหมือน gradeObjectiveAttempt)
            $stmtFindAtt = $this->db->prepare("
                SELECT attempts_id
                FROM attempt_answers
                WHERE id_attempt_answers = :aaid
                LIMIT 1
            ");
            $stmtFindAtt->execute([':aaid' => $attemptAnswerId]);
            $targetAttemptId = $stmtFindAtt->fetchColumn();

            if (!$targetAttemptId) {
                $this->db->rollBack();
                return ['error' => [404, 'ATTEMPT_ANSWER_NOT_FOUND', 'ไม่พบคำตอบของนิสิตที่ระบุ']];
            }

            $stmtLockAtt = $this->db->prepare("
                SELECT id_attempts
                FROM attempts
                WHERE id_attempts = :aid
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLockAtt->execute([':aid' => (int)$targetAttemptId]);

            // 2. ล็อกแถว attempt_answers พร้อมดึงสถานะของรอบการสอบ
            $stmtAns = $this->db->prepare("
                SELECT
                    aa.*,
                    a.status AS attempt_status,
                    eq.score AS question_max_score
                FROM attempt_answers aa
                JOIN attempts a ON a.id_attempts = aa.attempts_id
                JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
                WHERE aa.id_attempt_answers = :aaid
                LIMIT 1
                FOR UPDATE
            ");
            $stmtAns->execute([':aaid' => $attemptAnswerId]);
            $ans = $stmtAns->fetch();

            if (!$ans) {
                $this->db->rollBack();
                return ['error' => [404, 'ATTEMPT_ANSWER_NOT_FOUND', 'ไม่พบคำตอบของนิสิตที่ระบุ']];
            }

            $attemptStatus = (string)($ans['attempt_status'] ?? '');
            if (!in_array($attemptStatus, ['submitted', 'auto_submitted'], true)) {
                $this->db->rollBack();
                return [
                    'error' => [
                        422,
                        'ATTEMPT_NOT_SUBMITTED',
                        'ไม่สามารถให้คะแนนได้เนื่องจากรอบการสอบยังไม่ได้ส่ง',
                    ],
                ];
            }

            $oldScore        = $ans['score'] !== null ? round((float)$ans['score'], 2) : null;
            $questionMax     = round((float)$ans['question_max_score'], 2);
            $trimmedReason   = trim((string)$reason);

            // หากเคยมีคะแนนอยู่แล้ว (การแก้ไขคะแนน) บังคับต้องระบุเหตุผล
            if ($oldScore !== null && $trimmedReason === '') {
                $this->db->rollBack();
                return [
                    'error' => [
                        422,
                        'REASON_REQUIRED',
                        'กรุณาระบุเหตุผล (reason) ทุกครั้งที่มีการแก้ไขคะแนน',
                    ],
                ];
            }

            // ตรวจความถูกต้องของ grading_assignment_id (ถ้าส่งมา) ให้ตรงตาม Composite FK
            if ($gradingAssignmentId !== null) {
                $stmtGa = $this->db->prepare("
                    SELECT 1
                    FROM grading_assignments
                    WHERE id_grading_assignments = :gaid
                    AND attempt_answer_id = :aaid
                    AND grader_id = :gid
                    LIMIT 1
                ");
                $stmtGa->execute([
                    ':gaid' => $gradingAssignmentId,
                    ':aaid' => $attemptAnswerId,
                    ':gid'  => $graderId,
                ]);
                if (!$stmtGa->fetchColumn()) {
                    $this->db->rollBack();
                    return [
                        'error' => [
                            422,
                            'INVALID_GRADING_ASSIGNMENT',
                            'grading_assignment_id ไม่ตรงกับคำตอบข้อนี้หรือผู้ตรวจปัจจุบัน',
                        ],
                    ];
                }
            }

            // ตรวจยอดรวมคะแนน Rubric
            $rubricTotalScore = 0.0;
            $rubricMaxScore   = 0.0;
            foreach ($criteria as $c) {
                $rubricTotalScore += (float)$c['score_given'];
                $rubricMaxScore   += (float)$c['max_score'];
            }
            $rubricTotalScore = round($rubricTotalScore, 2);
            $rubricMaxScore   = round($rubricMaxScore, 2);

            if ($rubricTotalScore > $questionMax) {
                $this->db->rollBack();
                return [
                    'error' => [
                        422,
                        'SCORE_EXCEEDS_MAX',
                        "คะแนนรวมตาม Rubric ({$rubricTotalScore}) ต้องไม่เกินคะแนนเต็มของข้อ ({$questionMax})",
                    ],
                ];
            }

            // ใน saveRubricGrade() — ลบเกณฑ์ Rubric เดิมของคำตอบข้อนี้ทั้งหมดก่อนบันทึกชุดล่าสุด
            $this->db->prepare("
                DELETE FROM grading_details
                WHERE attempt_answer_id = :aaid
            ")->execute([':aaid' => $attemptAnswerId]);

            $stmtInsDet = $this->db->prepare("
                INSERT INTO grading_details (
                    attempt_answer_id, grader_id, grading_assignment_id,
                    criterion_name, max_score, score_given, comments, created_at
                ) VALUES (
                    :aaid, :gid, :gaid,
                    :name, :max_score, :score_given, :comments, NOW()
                )
            ");

            foreach ($criteria as $c) {
                $stmtInsDet->execute([
                    ':aaid'        => $attemptAnswerId,
                    ':gid'         => $graderId,
                    ':gaid'        => $gradingAssignmentId,
                    ':name'        => $c['criterion_name'],
                    ':max_score'   => $c['max_score'],
                    ':score_given' => $c['score_given'],
                    ':comments'    => $c['comments'],
                ]);
            }

            // ตั้งค่าตัวแปร Session เพื่อบันทึกประวัติลง score_versions อัตโนมัติผ่าน Trigger
            $auditReason = $trimmedReason !== '' ? $trimmedReason : 'ให้คะแนนตามเกณฑ์ Rubric';
            $this->setAuditSessionVars($graderId, $auditReason);

            $isCorrect = ($questionMax > 0 && $rubricTotalScore >= $questionMax) ? 1 : 0;
            $this->db->prepare("
                UPDATE attempt_answers
                SET score = :score,
                    is_correct = :is_correct,
                    updated_at = NOW()
                WHERE id_attempt_answers = :aaid
            ")->execute([
                ':score'      => $rubricTotalScore,
                ':is_correct' => $isCorrect,
                ':aaid'       => $attemptAnswerId,
            ]);

            // คำนวณคะแนนรวมของ Attempt ใหม่ให้ตรงกับผลรวมรายข้อ
            $attemptId = (int)$ans['attempts_id'];
            $stmtExamMax = $this->db->prepare("SELECT COALESCE(SUM(score), 0) FROM exam_questions WHERE exams_id = :eid");
            $stmtExamMax->execute([':eid' => (int)$ans['exams_id']]);
            $examMaxScore = round((float)$stmtExamMax->fetchColumn(), 2);

            $attemptTotalScore = $this->recalculateAttemptTotalScore($attemptId, $examMaxScore);

            if ($gradingAssignmentId !== null && $markCompleted) {
                $this->db->prepare("
                    UPDATE grading_assignments
                    SET status = 'completed',
                        started_at = COALESCE(started_at, NOW()),
                        completed_at = NOW()
                    WHERE id_grading_assignments = :gaid
                ")->execute([':gaid' => $gradingAssignmentId]);
            }

            $this->db->commit();

            // คำนวณสถิติชุดข้อสอบอัตโนมัติหลังให้คะแนนหรือแก้ไขคะแนนข้อเขียน
            (new ReportStatisticsModel())->recalculateAutoStatistics((int)$ans['exams_id'], $graderId);

            $detail = $this->getAnswerGradingDetail($attemptAnswerId);
            $detail['attempt_total_score'] = $attemptTotalScore;
            $detail['attempt_max_score']   = $examMaxScore;

            return ['data' => $detail];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }



    /**
     * [Task 45] ดึงรายละเอียดเกณฑ์ Rubric (grading_details) และประวัติการแก้คะแนน (score_versions)
     */
    /**
     * @return array<string, mixed>|null
     */
    public function getAnswerGradingDetail(int $attemptAnswerId): ?array
    {
        $stmtAns = $this->db->prepare("
            SELECT
                aa.*,
                eq.score AS question_max_score,
                q.text AS question_text,
                q.type AS question_type
            FROM attempt_answers aa
            JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
            JOIN questions q ON q.id_questions = eq.questions_id
            WHERE aa.id_attempt_answers = :aaid
            LIMIT 1
        ");
        $stmtAns->execute([':aaid' => $attemptAnswerId]);
        $ans = $stmtAns->fetch();
        if (!$ans) {
            return null;
        }

        $stmtRubric = $this->db->prepare("
            SELECT
                gd.*,
                u.display_name AS grader_name
            FROM grading_details gd
            JOIN users u ON u.id_users = gd.grader_id
            WHERE gd.attempt_answer_id = :aaid
            ORDER BY gd.id_grading_details ASC
        ");
        $stmtRubric->execute([':aaid' => $attemptAnswerId]);
        $rubricDetails = $stmtRubric->fetchAll();

        $rubricTotal = 0.0;
        $rubricMax   = 0.0;
        foreach ($rubricDetails as $r) {
            $rubricTotal += (float)$r['score_given'];
            $rubricMax   += (float)$r['max_score'];
        }

        $stmtVersions = $this->db->prepare("
            SELECT
                sv.*,
                u.display_name AS graded_by_name
            FROM score_versions sv
            JOIN users u ON u.id_users = sv.graded_by
            WHERE sv.attempt_answer_id = :aaid
            ORDER BY sv.id_score_versions DESC
        ");
        $stmtVersions->execute([':aaid' => $attemptAnswerId]);

        return [
            'answer'             => $ans,
            'question_max_score' => round((float)$ans['question_max_score'], 2),
            'rubric_details'     => $rubricDetails,
            'rubric_total_score' => round($rubricTotal, 2),
            'rubric_max_score'   => round($rubricMax, 2),
            'score_versions'     => $stmtVersions->fetchAll(),
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listAssignmentsByGrader(int $graderId, ?string $status = null): array
    {
        $sql = "
            SELECT
                ga.*,
                u.display_name AS grader_name,
                e.title AS exam_title,
                e.status AS exam_status,
                c.id_courses,
                c.code AS course_code,
                c.name AS course_name,
                aa.exam_question_id,
                eq.questions_id,
                aa.answer_text,
                aa.score AS current_score,
                eq.score AS max_score,
                q.text AS question_text,
                q.type AS question_type
            FROM grading_assignments ga
            JOIN users u ON u.id_users = ga.grader_id
            JOIN exams e ON e.id_exams = ga.exams_id
            JOIN courses c ON c.id_courses = e.courses_id
            JOIN attempt_answers aa ON aa.id_attempt_answers = ga.attempt_answer_id
            JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
            JOIN questions q ON q.id_questions = eq.questions_id
            WHERE ga.grader_id = :gid
              AND e.deleted_at IS NULL
        ";
        $params = [':gid' => $graderId];

        if ($status !== null && in_array($status, self::ALLOWED_ASSIGNMENT_STATUSES, true)) {
            $sql .= " AND ga.status = :status";
            $params[':status'] = $status;
        }

        $sql .= " ORDER BY ga.id_grading_assignments DESC";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        return $stmt->fetchAll();
    }

    private function recalculateAttemptTotalScore(int $attemptId, float $examMaxScore): float
    {
        $stmtSum = $this->db->prepare("
            SELECT COALESCE(SUM(score), 0)
            FROM attempt_answers
            WHERE attempts_id = :aid
        ");
        $stmtSum->execute([':aid' => $attemptId]);
        $rawScore = round((float)$stmtSum->fetchColumn(), 2);

        if ($rawScore > $examMaxScore) {
            $rawScore = $examMaxScore;
        }

        // ดึงนโยบายเพดานคะแนนของ Grant และเกณฑ์ผ่านของรายวิชา
        $stmtMeta = $this->db->prepare("
            SELECT
                COALESCE(g.score_cap_policy, 'full') AS score_cap_policy,
                co.pass_percent
            FROM attempts a
            LEFT JOIN exam_eligibility_grants g
                ON g.id_exam_eligibility_grants = a.exam_eligibility_grant_id
            LEFT JOIN course_offerings co
                ON co.id_course_offerings = a.course_offerings_id
            WHERE a.id_attempts = :aid
            LIMIT 1
        ");
        $stmtMeta->execute([':aid' => $attemptId]);
        $meta = $stmtMeta->fetch() ?: ['score_cap_policy' => 'full', 'pass_percent' => null];

        $finalScore = ScoreCapService::applyScoreCap(
            $rawScore,
            $examMaxScore,
            (string)$meta['score_cap_policy'],
            $meta['pass_percent'] !== null ? (float)$meta['pass_percent'] : null
        );

        $this->db->prepare("
            UPDATE attempts
            SET raw_score = :raw_score,
                score     = :score,
                max_score = :max_score
            WHERE id_attempts = :aid
        ")->execute([
            ':raw_score' => $rawScore,
            ':score'     => $finalScore,
            ':max_score' => $examMaxScore,
            ':aid'       => $attemptId,
        ]);

        return $finalScore;
    }

    private function setAuditSessionVars(int $userId, string $reason): void
    {
        $quotedReason = $this->db->quote(mb_substr($reason, 0, 255));
        $this->db->exec("SET @current_user_id = {$userId}, @score_change_reason = {$quotedReason}");
    }

    private function isAdminUser(int $userId): bool
    {
        $stmt = $this->db->prepare("
            SELECT 1
            FROM user_roles ur
            JOIN roles r ON r.id_roles = ur.roles_id
            WHERE ur.users_id = :uid
              AND r.name = 'admin'
            LIMIT 1
        ");
        $stmt->execute([':uid' => $userId]);
        return (bool)$stmt->fetchColumn();
    }

    private function isAuthorizedGraderForExam(int $graderId, int $examId): bool
    {
        if ($this->isAdminUser($graderId)) {
            return true;
        }

        $stmt = $this->db->prepare("
            SELECT 1
            FROM exams e
            WHERE e.id_exams = :eid
                AND e.deleted_at IS NULL
                AND (
                    e.created_by = :gid1
                    OR EXISTS (
                    SELECT 1
                    FROM section_staff ss
                    JOIN sections s ON s.id_sections = ss.section_id
                    JOIN course_offerings co ON co.id_course_offerings = s.course_offerings_id
                    WHERE ss.user_id = :gid2
                        AND co.courses_id = e.courses_id
                    )
                )
            LIMIT 1
        ");
        $stmt->execute([
            ':eid'  => $examId,
            ':gid1' => $graderId,
            ':gid2' => $graderId,
        ]);

        return (bool)$stmt->fetchColumn();
    }

    public function findAttemptIdByAnswer(int $attemptAnswerId): ?int
    {
        $stmt = $this->db->prepare("
            SELECT attempts_id
            FROM attempt_answers
            WHERE id_attempt_answers = :id
            LIMIT 1
        ");
        $stmt->execute([':id' => $attemptAnswerId]);
        $val = $stmt->fetchColumn();

        return $val !== false ? (int)$val : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listPendingGradingSummaryByUser(int $userId): array
    {
        $stmt = $this->db->prepare("
            SELECT
                e.id_exams,
                e.title AS exam_title,
                e.status AS exam_status,
                c.id_courses,
                c.code AS course_code,
                c.name AS course_name,
                COUNT(DISTINCT aa.id_attempt_answers) AS pending_answers_count,
                COUNT(DISTINCT CASE
                    WHEN ga.grader_id = :uid_assigned AND ga.status IN ('assigned', 'in_progress')
                    THEN aa.id_attempt_answers
                END) AS assigned_to_me_count,
                MAX(a.submitted_at) AS latest_submitted_at
            FROM exams e
            JOIN courses c ON c.id_courses = e.courses_id
            JOIN attempts a ON a.exams_id = e.id_exams AND a.status IN ('submitted', 'auto_submitted')
            JOIN attempt_answers aa ON aa.attempts_id = a.id_attempts
            JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
            JOIN questions q ON q.id_questions = eq.questions_id
            LEFT JOIN grading_assignments ga
                ON ga.attempt_answer_id = aa.id_attempt_answers
                AND ga.status IN ('assigned', 'in_progress')
                WHERE e.deleted_at IS NULL
                AND c.deleted_at IS NULL
                AND q.type IN ('short_answer', 'essay', 'matching')
                AND aa.score IS NULL
                AND TRIM(COALESCE(aa.answer_text, '')) <> ''
                AND (
                    e.created_by = :uid_creator
                    OR EXISTS (
                        SELECT 1
                        FROM section_staff ss
                        JOIN sections s ON s.id_sections = ss.section_id
                        WHERE ss.user_id = :uid_staff
                            AND s.course_offerings_id = e.course_offerings_id
                    )
                    OR ga.grader_id = :uid_grader
                )
            GROUP BY e.id_exams
            ORDER BY assigned_to_me_count DESC, pending_answers_count DESC, latest_submitted_at DESC
        ");
        $stmt->execute([
            ':uid_assigned' => $userId,
            ':uid_creator'  => $userId,
            ':uid_staff'    => $userId,
            ':uid_grader'   => $userId,
        ]);

        return $stmt->fetchAll();
    }
}
