<?php

declare(strict_types=1);

final class AttemptModel
{
    private PDO $db;

    public const OBJECTIVE_TYPES = ['multiple_choice', 'true_false'];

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

    public function findAttemptForUser(int $attemptId, int $userId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT *
            FROM attempts
            WHERE id_attempts = :id
              AND users_id = :uid
            LIMIT 1
        ");
        $stmt->execute([':id' => $attemptId, ':uid' => $userId]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    public function findAttemptById(int $attemptId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT *
            FROM attempts
            WHERE id_attempts = :id
            LIMIT 1
        ");
        $stmt->execute([':id' => $attemptId]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    public function getExamQuestionsForPlayer(int $examId, ?int $attemptId = null, bool $shuffleQuestions = false): array
    {
        $stmt = $this->db->prepare("
            SELECT
                eq.id_exam_questions,
                eq.exams_id,
                eq.questions_id,
                eq.question_version_id,
                eq.sort_order,
                eq.score,
                q.type,
                q.text AS live_text,
                q.image AS live_image,
                qv.content_snapshot,
                q.shuffle_options,
                q.scenario_id,
                q.scenario_sort_order
            FROM exam_questions eq
            JOIN questions q ON q.id_questions = eq.questions_id
            LEFT JOIN question_versions qv ON qv.id_question_versions = eq.question_version_id
            WHERE eq.exams_id = :eid
            ORDER BY eq.sort_order ASC, eq.id_exam_questions ASC
        ");
        $stmt->execute([':eid' => $examId]);
        $questions = $stmt->fetchAll();

        // ใช้ข้อความและรูปจาก content_snapshot ของเวอร์ชันที่ล็อกไว้ก่อน
        foreach ($questions as &$qSnap) {
            $snap = [];
            if (!empty($qSnap['content_snapshot'])) {
                $decoded = json_decode((string)$qSnap['content_snapshot'], true);
                if (is_array($decoded)) {
                    $snap = $decoded;
                }
            }
            $qSnap['text']  = array_key_exists('text', $snap) ? (string)$snap['text'] : (string)$qSnap['live_text'];
            $qSnap['image'] = array_key_exists('image', $snap) ? $snap['image'] : $qSnap['live_image'];
            unset($qSnap['live_text'], $qSnap['live_image'], $qSnap['content_snapshot']);
        }
        unset($qSnap);

        // ดึง is_correct มาใช้นับ multi_select ฝั่ง Server เท่านั้น (ไม่ส่งกลับไปให้ Client)
        $optStmt = $this->db->prepare("
            SELECT id_question_options, label, text, sort_order, image, is_correct
            FROM question_options
            WHERE question_versions_id = :vid
            ORDER BY sort_order ASC, id_question_options ASC
        ");

        foreach ($questions as &$q) {
            $optStmt->execute([':vid' => (int)$q['question_version_id']]);
            $rawOptions = $optStmt->fetchAll();

            $correctCount = 0;
            $cleanOptions = [];
            $matchingChoices = [];

            foreach ($rawOptions as $opt) {
                if ((int)($opt['is_correct'] ?? 0) === 1) {
                    $correctCount++;
                }

                $optionText = (string)$opt['text'];

                // กันเฉลยรั่วสำหรับข้อสอบแบบจับคู่ (รองรับ JSON, =>, -> และซ้าย = ขวา)
                if (($q['type'] ?? '') === 'matching') {
                    $pair = $this->parseMatchingPair($optionText);
                    if ($pair !== null) {
                        $optionText = $pair['left'];
                        $matchingChoices[] = $pair['right'];
                    }
                }

                $cleanOptions[] = [
                    'id_question_options' => (int)$opt['id_question_options'],
                    'label'               => $opt['label'],
                    'text'                => $optionText,
                    'sort_order'          => (int)$opt['sort_order'],
                    'image'               => $opt['image'],
                ];
            }

            $q['multi_select'] = $correctCount > 1;
            $q['options'] = $cleanOptions;

            if (!empty($matchingChoices)) {
                if ($attemptId !== null) {
                    $seedBase = $attemptId . ':' . (int)$q['id_exam_questions'];
                    $indexed  = [];
                    foreach ($matchingChoices as $idx => $choice) {
                        $indexed[] = [
                            'key'   => hash('sha256', $seedBase . ':' . $idx . ':' . $choice),
                            'value' => $choice,
                        ];
                    }
                    usort($indexed, static fn(array $a, array $b): int => strcmp($a['key'], $b['key']));
                    $matchingChoices = array_column($indexed, 'value');
                } else {
                    shuffle($matchingChoices);
                }
                $q['matching_choices'] = $matchingChoices;
            }
        }
        unset($q);
        if ($shuffleQuestions && $attemptId !== null && count($questions) > 1) {
            $blocks = [];
            $scenarioIndex = [];

            foreach ($questions as $q) {
                $sid = $q['scenario_id'] ?? null;
                if ($sid !== null && (int)$sid > 0) {
                    $key = 's_' . (int)$sid;
                    if (!isset($scenarioIndex[$key])) {
                        $scenarioIndex[$key] = count($blocks);
                        $blocks[] = ['key' => $key, 'items' => []];
                    }
                    $blocks[$scenarioIndex[$key]]['items'][] = $q;
                } else {
                    $blocks[] = [
                        'key'   => 'q_' . (int)$q['id_exam_questions'],
                        'items' => [$q],
                    ];
                }
            }

            foreach ($blocks as &$block) {
                if (count($block['items']) > 1) {
                    usort($block['items'], static function (array $a, array $b): int {
                        $sa = (int)($a['scenario_sort_order'] ?? PHP_INT_MAX);
                        $sb = (int)($b['scenario_sort_order'] ?? PHP_INT_MAX);
                        if ($sa !== $sb) {
                            return $sa <=> $sb;
                        }
                        return (int)$a['sort_order'] <=> (int)$b['sort_order'];
                    });
                }
                $block['hash'] = hash('sha256', $attemptId . ':' . $block['key']);
            }
            unset($block);

            usort($blocks, static fn(array $a, array $b): int => strcmp($a['hash'], $b['hash']));

            $questions = [];
            foreach ($blocks as $block) {
                foreach ($block['items'] as $item) {
                    $questions[] = $item;
                }
            }
        }

        return $questions;
    }

   /**
     * @return array<int, array<string, mixed>>
     */
    public function getSavedAnswers(int $attemptId, bool $includeGrading = false): array
    {
        $gradingSelect = $includeGrading
            ? ",\n                is_correct,\n                score"
            : '';

        $stmt = $this->db->prepare("
            SELECT
                id_attempt_answers,
                exam_question_id,
                question_version_id,
                answer_text,
                answered_at,
                displayed_order{$gradingSelect}
            FROM attempt_answers
            WHERE attempts_id = :aid
            ORDER BY id_attempt_answers ASC
        ");
        $stmt->execute([':aid' => $attemptId]);
        $rows = $stmt->fetchAll();

        $optStmt = $this->db->prepare("
            SELECT question_options_id
            FROM attempt_answer_options
            WHERE attempt_answers_id = :aaid
            ORDER BY id_attempt_answer_options ASC
        ");

        foreach ($rows as &$r) {
            $optStmt->execute([':aaid' => (int)$r['id_attempt_answers']]);
            $r['selected_option_ids'] = array_map('intval', $optStmt->fetchAll(PDO::FETCH_COLUMN));
        }
        unset($r);

        return $rows;
    }
    /**
     * [Task 37] เริ่มสอบใน Transaction พร้อม SELECT ... FOR UPDATE ที่ Grant
     */
    public function startAttempt(
        int $examId,
        int $userId,
        ?string $accessCode,
        ?string $ipAddress,
        ?string $userAgent
    ): array {
        $this->db->beginTransaction();
        try {
            $stmtExam = $this->db->prepare("
                SELECT *
                FROM exams
                WHERE id_exams = :id
                    AND deleted_at IS NULL
                LIMIT 1
                FOR UPDATE
            ");
            $stmtExam->execute([':id' => $examId]);
            $exam = $stmtExam->fetch() ?: null;

            if (!$exam) {
                $this->db->rollBack();
                return ['error' => [404, 'EXAM_NOT_FOUND', 'ไม่พบข้อมูลชุดข้อสอบ']];
            }
            if (!in_array($exam['status'], ['published', 'closed'], true)) {
                $this->db->rollBack();
                return ['error' => [422, 'EXAM_NOT_PUBLISHED', 'ชุดข้อสอบยังไม่เปิดเผยแพร่']];
            }

            // ตรวจว่ามี attempt ที่กำลังทำค้างอยู่หรือไม่
            $stmtActive = $this->db->prepare("
                SELECT id_attempts
                FROM attempts
                WHERE exams_id = :eid
                    AND users_id = :uid
                    AND status = 'in_progress'
                LIMIT 1
                FOR UPDATE
            ");
            $stmtActive->execute([':eid' => $examId, ':uid' => $userId]);
            $activeId = $stmtActive->fetchColumn();
            if ($activeId) {
                $this->db->rollBack();
                return [
                    'error' => [
                        409,
                        'ATTEMPT_ALREADY_IN_PROGRESS',
                        'คุณมีรอบการสอบที่กำลังดำเนินการอยู่ กรุณาใช้ /attempts/' . $activeId . '/resume เพื่อกลับเข้าสอบ',
                    ],
                ];
            }

            // ตรวจสิทธิ์เข้าสอบ
            $stmtElig = $this->db->prepare("
                SELECT *
                FROM exam_eligibilities
                WHERE exams_id = :eid
                    AND users_id = :uid
                    AND status = 'eligible'
                LIMIT 1
            ");
            $stmtElig->execute([':eid' => $examId, ':uid' => $userId]);
            $elig = $stmtElig->fetch();
            if (!$elig) {
                $this->db->rollBack();
                return ['error' => [403, 'NOT_ELIGIBLE', 'คุณไม่มีสิทธิ์เข้าสอบชุดข้อสอบนี้']];
            }

            // ล็อก Grant ทั้งหมดของสิทธิ์นี้ด้วย SELECT ... FOR UPDATE เพื่อกัน Race Condition
            $stmtGrants = $this->db->prepare("
                SELECT *
                FROM exam_eligibility_grants
                WHERE exam_eligibilities_id = :elig_id
                    AND status = 'active'
                ORDER BY id_exam_eligibility_grants ASC
                FOR UPDATE
            ");
            $stmtGrants->execute([':elig_id' => (int)$elig['id_exam_eligibilities']]);
            $grants = $stmtGrants->fetchAll();

            if ($grants === []) {
                $this->db->rollBack();
                return ['error' => [403, 'NO_ACTIVE_GRANT', 'ไม่พบโควตาสิทธิ์สอบ (Grant) ที่ใช้งานได้']];
            }
            if ($exam['status'] === 'closed') {
                $hasActiveMakeup = false;
                foreach ($grants as $gCheck) {
                    if (($gCheck['grant_type'] ?? 'normal') === 'make_up') {
                        $hasActiveMakeup = true;
                        break;
                    }
                }
                if (!$hasActiveMakeup) {
                    $this->db->rollBack();
                    return ['error' => [422, 'EXAM_NOT_PUBLISHED', 'ชุดข้อสอบนี้ปิดรับคำตอบแล้ว']];
                }
            }

            $nowTs = time();
            $nowStr = date('Y-m-d H:i:s', $nowTs);
            $selectedGrant = null;
            $effectiveCloseTs = null;
            $windowMatched = false;

            $stmtUsed = $this->db->prepare("
                SELECT COUNT(*)
                FROM attempts
                WHERE exam_eligibility_grant_id = :gid
            ");

            foreach ($grants as $g) {
                if ($exam['status'] === 'closed' && ($g['grant_type'] ?? 'normal') !== 'make_up') {
                    continue;
                }

                $openStr  = $g['open_at'] ?? $elig['custom_open_at'] ?? $exam['open_at'];
                $closeStr = $g['close_at'] ?? $elig['custom_close_at'] ?? $exam['close_at'];
                $openTs   = strtotime((string)$openStr);
                $closeTs  = strtotime((string)$closeStr);

                if ($nowTs < $openTs || $nowTs > $closeTs) {
                    continue;
                }
                $windowMatched = true;

                $stmtUsed->execute([':gid' => (int)$g['id_exam_eligibility_grants']]);
                $usedCount = (int)$stmtUsed->fetchColumn();
                $allowedMax = $g['max_attempts'] !== null ? (int)$g['max_attempts'] : (int)$exam['max_attempts'];

                if ($usedCount < $allowedMax) {
                    $selectedGrant = $g;
                    $effectiveCloseTs = $closeTs;
                    break;
                }
            }

            if (!$windowMatched) {
                $this->db->rollBack();
                return ['error' => [422, 'OUTSIDE_EXAM_WINDOW', 'ไม่อยู่ในช่วงเวลาที่อนุญาตให้เข้าสอบ']];
            }

            if ($selectedGrant === null) {
                $this->db->rollBack();
                return ['error' => [409, 'QUOTA_EXCEEDED', 'ใช้สิทธิ์จำนวนครั้งที่สอบได้ครบตามโควตาแล้ว']];
            }

            // ตรวจรหัสเข้าสอบ (หากชุดสอบบังคับใช้รหัส)
            $verifiedCodeId = null;
            if ((int)$exam['require_exam_code'] === 1) {
                $codeRow = $this->findValidAccessCode($examId, (int)$elig['sections_id'], $accessCode, $nowStr);
                if (!$codeRow) {
                    $this->db->rollBack();
                    return ['error' => [422, 'INVALID_ACCESS_CODE', 'รหัสเข้าสอบไม่ถูกต้อง ถูกยกเลิก หรือหมดอายุแล้ว']];
                }
                $verifiedCodeId = (int)$codeRow['id_exam_access_codes'];
            }

            // คำนวณ attempt_no ถัดไป
            $stmtNo = $this->db->prepare("
                SELECT COALESCE(MAX(attempt_no), 0) + 1
                FROM attempts
                WHERE exams_id = :eid
                    AND users_id = :uid
            ");
            $stmtNo->execute([':eid' => $examId, ':uid' => $userId]);
            $nextAttemptNo = (int)$stmtNo->fetchColumn();

            $durationEndTs = $nowTs + ((int)$exam['duration_min'] * 60);
            $deadlineTs    = min($durationEndTs, (int)$effectiveCloseTs);
            if ($deadlineTs < $nowTs) {
                $deadlineTs = $nowTs;
            }
            $deadlineStr = date('Y-m-d H:i:s', $deadlineTs);

            $stmtMax = $this->db->prepare("SELECT COALESCE(SUM(score), 0) FROM exam_questions WHERE exams_id = :eid");
            $stmtMax->execute([':eid' => $examId]);
            $maxScore = round((float)$stmtMax->fetchColumn(), 2);

            $resumeToken     = bin2hex(random_bytes(24));
            $resumeTokenHash = hash('sha256', $resumeToken);

            $activeConsentId = null;
            if ((int)$exam['require_location_consent'] === 1) {
                $stmtConsent = $this->db->prepare("
                    SELECT id_exam_location_consents
                    FROM exam_location_consents
                    WHERE exams_id = :eid
                    AND users_id = :uid
                    AND consent_given = 1
                    AND revoked_at IS NULL
                    AND attempts_id IS NULL
                    ORDER BY id_exam_location_consents DESC
                    LIMIT 1
                    FOR UPDATE
                ");
                $stmtConsent->execute([':eid' => $examId, ':uid' => $userId]);
                $activeConsentId = $stmtConsent->fetchColumn();

                if (!$activeConsentId) {
                    $this->db->rollBack();
                    return ['error' => [422, 'LOCATION_CONSENT_REQUIRED', 'กรุณากดยินยอมการเข้าถึงตำแหน่ง (GPS) ก่อนเริ่มทำข้อสอบ']];
                }
            }

            $stmtIns = $this->db->prepare("
                INSERT INTO attempts (
                    exams_id, users_id, sections_id, course_offerings_id,
                    exam_eligibilities_id, exam_eligibility_grant_id,
                    attempt_no, started_at, delivered_at, deadline_at,
                    status, max_score, resume_token_hash, reentry_required,
                    ip_address, user_agent
                ) VALUES (
                    :eid, :uid, :sid, :oid,
                    :elig_id, :grant_id,
                    :attempt_no, :started_at, :delivered_at, :deadline_at,
                    'in_progress', :max_score, :token_hash, 0,
                    :ip, :ua
                )
            ");
            $stmtIns->execute([
                ':eid'          => $examId,
                ':uid'          => $userId,
                ':sid'          => (int)$elig['sections_id'],
                ':oid'          => (int)$elig['course_offerings_id'],
                ':elig_id'      => (int)$elig['id_exam_eligibilities'],
                ':grant_id'     => (int)$selectedGrant['id_exam_eligibility_grants'],
                ':attempt_no'   => $nextAttemptNo,
                ':started_at'   => $nowStr,
                ':delivered_at' => $nowStr,
                ':deadline_at'  => $deadlineStr,
                ':max_score'    => $maxScore,
                ':token_hash'   => $resumeTokenHash,
                ':ip'           => $ipAddress,
                ':ua'           => $userAgent,
            ]);

            $attemptId = (int)$this->db->lastInsertId();

            if ($activeConsentId !== false && $activeConsentId !== null) {
                $this->db->prepare("
                    UPDATE exam_location_consents
                    SET attempts_id = :aid
                    WHERE id_exam_location_consents = :cid
                    AND attempts_id IS NULL
                ")->execute([
                    ':aid' => $attemptId,
                    ':cid' => (int)$activeConsentId,
                ]);
            }

            if ($verifiedCodeId !== null) {
                $this->logAccessCode($attemptId, $examId, $verifiedCodeId, 'start', $ipAddress, $userAgent);
            }

            $this->db->commit();

            return [
                'data' => [
                    'attempt'      => $this->sanitizeAttemptForClient($this->findAttemptForUser($attemptId, $userId)),
                    'resume_token' => $resumeToken,
                    'consent_id'   => $activeConsentId ? (int)$activeConsentId : null,
                    'questions'    => $this->getExamQuestionsForPlayer(
                        $examId,
                        $attemptId,
                        (int)($exam['shuffle_questions'] ?? 0) === 1
                    ),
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
     * [Task 38] กลับเข้าสอบด้วยรหัสปัจจุบันหรือยืนยันกลับเข้าสอบเมื่อถูกบังคับออก และใช้ Attempt เดิม
     */
    public function resumeAttempt(
        int $attemptId,
        int $userId,
        ?string $accessCode,
        ?string $ipAddress,
        ?string $userAgent,
        bool $confirmReentry = false
    ): array {
        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("
                SELECT *
                FROM attempts
                WHERE id_attempts = :id
                    AND users_id = :uid
                LIMIT 1
                FOR UPDATE
            ");
            $stmt->execute([':id' => $attemptId, ':uid' => $userId]);
            $attempt = $stmt->fetch();

            if (!$attempt) {
                $this->db->rollBack();
                return ['error' => [404, 'ATTEMPT_NOT_FOUND', 'ไม่พบข้อมูลรอบการสอบ']];
            }

            if ($attempt['status'] !== 'in_progress') {
                $this->db->rollBack();
                return ['error' => [409, 'ATTEMPT_NOT_IN_PROGRESS', 'รอบการสอบนี้สิ้นสุดแล้ว ไม่สามารถกลับเข้าสอบได้']];
            }
            if ($this->isAttemptPaused($attempt)) {
                $this->db->rollBack();
                return [
                    'error' => [
                        423,
                        'ATTEMPT_PAUSED',
                        'รอบการสอบถูกพักชั่วคราวจนถึง ' . $attempt['locked_until'],
                    ],
                ];
            }

            $exam = $this->findExamById((int)$attempt['exams_id']);
            if (!$exam) {
                $this->db->rollBack();
                return ['error' => [404, 'EXAM_NOT_FOUND', 'ไม่พบข้อมูลชุดข้อสอบ']];
            }

            $nowTs = time();
            $nowStr = date('Y-m-d H:i:s', $nowTs);
            $graceSec = $this->resolveEffectiveGraceMinutes($attempt, $exam) * 60;
            if ($nowTs > (strtotime((string)$attempt['deadline_at']) + $graceSec)) {
                $this->db->rollBack();
                return ['error' => [422, 'ATTEMPT_EXPIRED', 'หมดเวลาทำข้อสอบแล้ว']];
            }

            $forceExitPending = ((int)$attempt['reentry_required'] === 1);
            $needCode = ((int)$exam['require_exam_code'] === 1)
                && ((int)$exam['require_code_on_resume'] === 1 || $forceExitPending);

            if ($needCode) {
                $codeRow = $this->findValidAccessCode(
                    (int)$attempt['exams_id'],
                    (int)$attempt['sections_id'],
                    $accessCode,
                    $nowStr
                );
                if (!$codeRow) {
                    $this->db->rollBack();
                    return ['error' => [422, 'INVALID_ACCESS_CODE', 'กรุณากรอกรหัสเข้าสอบปัจจุบันที่ยังใช้งานได้']];
                }
                $this->logAccessCode(
                    $attemptId,
                    (int)$attempt['exams_id'],
                    (int)$codeRow['id_exam_access_codes'],
                    'resume',
                    $ipAddress,
                    $userAgent
                );
            } elseif ($forceExitPending && !$confirmReentry) {
                $this->db->rollBack();
                return [
                    'error' => [
                        428,
                        'FORCE_EXIT_CONFIRM_REQUIRED',
                        'รอบการสอบนี้ถูกบังคับออกจากระบบ กรุณายืนยันการกลับเข้าสอบก่อนดำเนินการต่อ',
                    ],
                ];
            }

            $this->db->prepare("
                UPDATE attempts
                SET reentry_required = 0,
                    ip_address = :ip,
                    user_agent = :ua
                WHERE id_attempts = :id
            ")->execute([
                ':id' => $attemptId,
                ':ip' => $ipAddress,
                ':ua' => $userAgent,
            ]);

            $this->db->commit();

            $activeConsentId = $this->findActiveConsentIdForAttempt(
                $attemptId,
                (int)$attempt['exams_id'],
                $userId
            );

            return [
                'data' => [
                    'attempt'       => $this->sanitizeAttemptForClient($this->findAttemptForUser($attemptId, $userId)),
                    'consent_id'    => $activeConsentId,
                    'questions'     => $this->getExamQuestionsForPlayer(
                        (int)$attempt['exams_id'],
                        $attemptId,
                        (int)($exam['shuffle_questions'] ?? 0) === 1
                    ),
                    'saved_answers' => $this->getSavedAnswers($attemptId),
                ],
            ];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    private function isAttemptPaused(array $attempt): bool
    {
        $lockedUntil = $attempt['locked_until'] ?? null;
        if ($lockedUntil === null || trim((string)$lockedUntil) === '') {
            return false;
        }

        $lockedTs = strtotime((string)$lockedUntil);
        return $lockedTs !== false && $lockedTs > time();
    }

    private function findActiveConsentIdForAttempt(int $attemptId, int $examId, int $userId): ?int
    {
        $stmt = $this->db->prepare("
            SELECT id_exam_location_consents
            FROM exam_location_consents
            WHERE attempts_id = :aid
                AND exams_id = :eid
                AND users_id = :uid
                AND consent_given = 1
                AND revoked_at IS NULL
            ORDER BY id_exam_location_consents DESC
            LIMIT 1
        ");
        $stmt->execute([
            ':aid' => $attemptId,
            ':eid' => $examId,
            ':uid' => $userId,
        ]);
        $val = $stmt->fetchColumn();

        return ($val !== false && $val !== null) ? (int)$val : null;
    }

    /**
     * [Task 38] บันทึกคำตอบแบบ Upsert ต่อข้อ ผูก question_version + เก็บ draft และ event
     */
    public function upsertAnswer(
        int $attemptId,
        int $userId,
        int $examQuestionId,
        ?string $answerText,
        array $selectedOptionIds,
        string $saveMode,
        ?int $displayedOrder,
        ?string $ipAddress,
        ?string $userAgent,
        ?int $sequence = null
    ): array {
        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("
                SELECT *
                FROM attempts
                WHERE id_attempts = :id
                AND users_id = :uid
                LIMIT 1
                FOR UPDATE
            ");
            $stmt->execute([':id' => $attemptId, ':uid' => $userId]);
            $attempt = $stmt->fetch();

            if (!$attempt) {
                $this->db->rollBack();
                return ['error' => [404, 'ATTEMPT_NOT_FOUND', 'ไม่พบข้อมูลรอบการสอบ']];
            }

            if ($attempt['status'] !== 'in_progress') {
                $this->db->rollBack();
                return ['error' => [409, 'ATTEMPT_LOCKED', 'ส่งข้อสอบแล้วหรือหมดเวลา ไม่สามารถแก้ไขคำตอบได้']];
            }
            if ($this->isAttemptPaused($attempt)) {
                $this->db->rollBack();
                return [
                    'error' => [
                        423,
                        'ATTEMPT_PAUSED',
                        'รอบการสอบถูกพักชั่วคราวจนถึง ' . $attempt['locked_until'],
                    ],
                ];
            }

            if ((int)$attempt['reentry_required'] === 1) {
                $this->db->rollBack();
                return ['error' => [403, 'REENTRY_REQUIRED', 'กรุณายืนยันรหัสเข้าสอบเพื่อกลับเข้าทำข้อสอบก่อนบันทึกคำตอบ']];
            }

            $exam = $this->findExamById((int)$attempt['exams_id']);
            if (!$exam) {
                $this->db->rollBack();
                return ['error' => [404, 'EXAM_NOT_FOUND', 'ไม่พบข้อมูลชุดข้อสอบ']];
            }

            $graceSec = $this->resolveEffectiveGraceMinutes($attempt, $exam) * 60;
            if (time() > (strtotime((string)$attempt['deadline_at']) + $graceSec)) {
                $this->db->rollBack();
                return ['error' => [422, 'ATTEMPT_EXPIRED', 'หมดเวลาทำข้อสอบแล้ว ไม่สามารถบันทึกคำตอบได้']];
            }

            $examId = (int)$attempt['exams_id'];

            // ดึง question_version_id ปัจจุบันจาก exam_questions ของชุดสอบ
            $stmtEq = $this->db->prepare("
                SELECT id_exam_questions, question_version_id
                FROM exam_questions
                WHERE id_exam_questions = :eq_id
                    AND exams_id = :eid
                LIMIT 1
            ");
            $stmtEq->execute([':eq_id' => $examQuestionId, ':eid' => $examId]);
            $eq = $stmtEq->fetch();
            if (!$eq) {
                $this->db->rollBack();
                return ['error' => [404, 'EXAM_QUESTION_NOT_FOUND', 'ไม่พบข้อสอบนี้ในชุดข้อสอบ']];
            }

            $questionVersionId = (int)$eq['question_version_id'];
            $cleanOptionIds = array_values(array_unique(array_map('intval', $selectedOptionIds)));

            // ตรวจว่าตัวเลือกที่เลือกอยู่ใต้ question_version_id นี้จริง
            if ($cleanOptionIds !== []) {
                $placeholders = implode(',', array_fill(0, count($cleanOptionIds), '?'));
                $stmtOpt = $this->db->prepare("
                    SELECT id_question_options
                    FROM question_options
                    WHERE question_versions_id = ?
                        AND id_question_options IN ($placeholders)
                ");
                $stmtOpt->execute(array_merge([$questionVersionId], $cleanOptionIds));
                $validOpts = array_map('intval', $stmtOpt->fetchAll(PDO::FETCH_COLUMN));
                if (count($validOpts) !== count($cleanOptionIds)) {
                    $this->db->rollBack();
                    return ['error' => [422, 'INVALID_OPTION_FOR_VERSION', 'ตัวเลือกที่เลือกไม่ตรงกับเวอร์ชันของข้อสอบ']];
                }
            }

            // ตรวจว่ามีคำตอบเดิมอยู่แล้วหรือไม่ (Upsert)
            $stmtExist = $this->db->prepare("
                SELECT id_attempt_answers, answer_text
                FROM attempt_answers
                WHERE attempts_id = :aid
                    AND exam_question_id = :eq_id
                LIMIT 1
            ");
            $stmtExist->execute([':aid' => $attemptId, ':eq_id' => $examQuestionId]);
            $existingRow = $stmtExist->fetch();
            $isUpdate = (bool)$existingRow;
            $answerId = $isUpdate ? (int)$existingRow['id_attempt_answers'] : 0;

            $sortedSelected = $cleanOptionIds;
            sort($sortedSelected);
            $newOptsJson = json_encode($sortedSelected);

            // กันคำขอ autosave ลำดับเก่ามาทับคำตอบที่ใหม่กว่า (Out-of-order protection)
            $isStaleSequence = false;
            if ($isUpdate && $sequence !== null && $saveMode === 'autosave') {
                $stmtLastSeq = $this->db->prepare("
                    SELECT event_at
                    FROM attempt_answer_events
                    WHERE attempt_answers_id = :aaid
                    ORDER BY id_attempt_answer_events DESC
                    LIMIT 1
                ");
                $stmtLastSeq->execute([':aaid' => $answerId]);
                $lastEventAt = $stmtLastSeq->fetchColumn();
                // หากมีลำดับที่ใหม่กว่าและเวลาใกล้กันมาก ให้ตรวจว่าข้อความ/ตัวเลือกเปลี่ยนจริงหรือไม่
                if ($lastEventAt !== false && (string)$existingRow['answer_text'] === (string)$answerText) {
                    $stmtPrevOpts = $this->db->prepare("
                        SELECT question_options_id
                        FROM attempt_answer_options
                        WHERE attempt_answers_id = :aaid
                        ORDER BY question_options_id ASC
                    ");
                    $stmtPrevOpts->execute([':aaid' => $answerId]);
                    $prevOpts = array_map('intval', $stmtPrevOpts->fetchAll(PDO::FETCH_COLUMN));
                    if ($prevOpts === $sortedSelected) {
                        $isStaleSequence = true;
                    }
                }
            }

            if ($isUpdate) {
                if (!$isStaleSequence) {
                    // ลบตัวเลือกเก่าก่อนเพื่อไม่ให้ติด FK หาก question_version_id เปลี่ยน
                    $this->db->prepare("DELETE FROM attempt_answer_options WHERE attempt_answers_id = :aaid")
                        ->execute([':aaid' => $answerId]);

                    $this->db->prepare("
                        UPDATE attempt_answers
                        SET question_version_id = :vid,
                            answer_text = :answer_text,
                            answered_at = NOW(),
                            displayed_order = COALESCE(:disp_order, displayed_order)
                        WHERE id_attempt_answers = :aaid
                    ")->execute([
                        ':vid'         => $questionVersionId,
                        ':answer_text' => $answerText,
                        ':disp_order'  => $displayedOrder,
                        ':aaid'        => $answerId,
                    ]);

                    if ($cleanOptionIds !== []) {
                        $stmtInsOpt = $this->db->prepare("
                            INSERT INTO attempt_answer_options (
                                attempt_answers_id, question_options_id, question_version_id
                            ) VALUES (:aaid, :oid, :vid)
                        ");
                        foreach ($cleanOptionIds as $oid) {
                            $stmtInsOpt->execute([':aaid' => $answerId, ':oid' => $oid, ':vid' => $questionVersionId]);
                        }
                    }
                }
            } else {
                $stmtIns = $this->db->prepare("
                    INSERT INTO attempt_answers (
                        exam_question_id, attempts_id, exams_id, question_version_id,
                        answer_text, answered_at, displayed_order
                    ) VALUES (
                        :eq_id, :aid, :eid, :vid,
                        :answer_text, NOW(), :disp_order
                    )
                ");
                $stmtIns->execute([
                    ':eq_id'       => $examQuestionId,
                    ':aid'         => $attemptId,
                    ':eid'         => $examId,
                    ':vid'         => $questionVersionId,
                    ':answer_text' => $answerText,
                    ':disp_order'  => $displayedOrder,
                ]);
                $answerId = (int)$this->db->lastInsertId();

                if ($cleanOptionIds !== []) {
                    $stmtInsOpt = $this->db->prepare("
                        INSERT INTO attempt_answer_options (
                            attempt_answers_id, question_options_id, question_version_id
                        ) VALUES (:aaid, :oid, :vid)
                    ");
                    foreach ($cleanOptionIds as $oid) {
                        $stmtInsOpt->execute([':aaid' => $answerId, ':oid' => $oid, ':vid' => $questionVersionId]);
                    }
                }
            }

            // บันทึกฉบับร่างใน attempt_answer_drafts (สำหรับ autosave จะบันทึกเมื่อเนื้อหาเปลี่ยนหรือยังไม่เคยมีร่าง)
            $stmtLastDraft = $this->db->prepare("
                SELECT draft_no, answer_text
                FROM attempt_answer_drafts
                WHERE attempt_answers_id = :aaid
                ORDER BY draft_no DESC
                LIMIT 1
            ");
            $stmtLastDraft->execute([':aaid' => $answerId]);
            $lastDraft = $stmtLastDraft->fetch();
            $draftNo = $lastDraft ? (int)$lastDraft['draft_no'] : 0;

            $shouldWriteDraft = ($saveMode !== 'autosave')
                || !$lastDraft
                || (string)($lastDraft['answer_text'] ?? '') !== (string)$answerText;

            if ($shouldWriteDraft) {
                $draftNo++;
                $draftAction = $saveMode === 'autosave' ? 'autosave' : 'manual_save';
                $this->db->prepare("
                    INSERT INTO attempt_answer_drafts (
                        attempt_answers_id, attempts_id, draft_no, answer_text, saved_by_action, saved_at
                    ) VALUES (
                        :aaid, :aid, :draft_no, :answer_text, :action, NOW()
                    )
                ")->execute([
                    ':aaid'        => $answerId,
                    ':aid'         => $attemptId,
                    ':draft_no'    => $draftNo,
                    ':answer_text' => $answerText,
                    ':action'      => $draftAction,
                ]);
            }

            // บันทึกเหตุการณ์ใน attempt_answer_events (ลด autosave ซ้ำถี่เกิน 15 วินาทีเมื่อไม่เปลี่ยน)
            $eventId = null;
            $shouldWriteEvent = true;
            if ($saveMode === 'autosave') {
                $stmtPrevEv = $this->db->prepare("
                    SELECT answer_text_snapshot, selected_options_snapshot, UNIX_TIMESTAMP(event_at) AS ev_ts
                    FROM attempt_answer_events
                    WHERE attempt_answers_id = :aaid
                    ORDER BY id_attempt_answer_events DESC
                    LIMIT 1
                ");
                $stmtPrevEv->execute([':aaid' => $answerId]);
                $prevEv = $stmtPrevEv->fetch();

                if ($prevEv) {
                    $sameSnap = ((string)($prevEv['answer_text_snapshot'] ?? '') === (string)$answerText)
                        && ((string)($prevEv['selected_options_snapshot'] ?? '[]') === $newOptsJson);
                    $withinThrottle = (time() - (int)($prevEv['ev_ts'] ?? 0)) < 15;
                    if ($sameSnap && $withinThrottle) {
                        $shouldWriteEvent = false;
                    }
                }
            }

            if ($shouldWriteEvent) {
                $eventType = $saveMode === 'autosave' ? 'autosave' : ($isUpdate ? 'update' : 'save');
                $stmtEv = $this->db->prepare("
                    INSERT INTO attempt_answer_events (
                        attempt_answers_id, attempts_id, question_version_id,
                        event_type, answer_text_snapshot, selected_options_snapshot,
                        ip_address, user_agent, event_at
                    ) VALUES (
                        :aaid, :aid, :vid,
                        :event_type, :text_snap, :opts_snap,
                        :ip, :ua, NOW()
                    )
                ");
                $stmtEv->execute([
                    ':aaid'       => $answerId,
                    ':aid'        => $attemptId,
                    ':vid'        => $questionVersionId,
                    ':event_type' => $eventType,
                    ':text_snap'  => $answerText,
                    ':opts_snap'  => $newOptsJson,
                    ':ip'         => $ipAddress,
                    ':ua'         => $userAgent,
                ]);
                $eventId = (int)$this->db->lastInsertId();
            }

            $this->db->commit();

            $stmtGet = $this->db->prepare("
                SELECT id_attempt_answers, exam_question_id, question_version_id,
                answer_text, answered_at, displayed_order
                FROM attempt_answers
                WHERE id_attempt_answers = :id
                LIMIT 1
                ");
            $stmtGet->execute([':id' => $answerId]);

            return [
                'data' => [
                    'answer'              => $stmtGet->fetch(),
                    'selected_option_ids' => $cleanOptionIds,
                    'sequence'            => $sequence,
                    'draft_no'            => $draftNo,
                    'event_id'            => $eventId,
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
     * [Task 39] ส่งข้อสอบ ล็อกสถานะ คำนวณคะแนนปรนัยทันที และบันทึกคะแนนรวม
     */
    public function submitAttempt(
        int $attemptId,
        int $userId,
        ?string $ipAddress,
        ?string $userAgent,
        bool $isAutoSubmit = false
    ): array {
        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("
                SELECT *
                FROM attempts
                WHERE id_attempts = :id
                  AND users_id = :uid
                LIMIT 1
                FOR UPDATE
            ");
            $stmt->execute([':id' => $attemptId, ':uid' => $userId]);
            $attempt = $stmt->fetch();

            if (!$attempt) {
                $this->db->rollBack();
                return ['error' => [404, 'ATTEMPT_NOT_FOUND', 'ไม่พบข้อมูลรอบการสอบ']];
            }

            $res = $this->finalizeAttemptSubmission(
                $attempt,
                $isAutoSubmit,
                $ipAddress,
                $userAgent,
                $userId,
                false
            );

            if (isset($res['error'])) {
                $this->db->rollBack();
                return $res;
            }

            $this->db->commit();

            return [
                'data' => [
                    'attempt' => $this->sanitizeAttemptForClient($this->findAttemptForUser($attemptId, $userId)),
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
     * แกนกลางปิดรอบสอบ: ตรวจปรนัย + รวมคะแนน + สร้าง grading_assignments ข้ออัตนัย + แจ้งเตือน
     * หมายเหตุ: คาดหวังว่าผู้เรียกได้เริ่ม Transaction และล็อกแถว $attempt ด้วย FOR UPDATE แล้ว
     */
    public function finalizeAttemptSubmission(
        array $attempt,
        bool $isAutoSubmit,
        ?string $ipAddress,
        ?string $userAgent,
        ?int $actorUserId = null,
        bool $bypassTimeAndReentryCheck = false
    ): array {
        $attemptId = (int)$attempt['id_attempts'];
        $userId    = (int)$attempt['users_id'];
        $examId    = (int)$attempt['exams_id'];

        if ($attempt['status'] !== 'in_progress') {
            return ['error' => [409, 'ATTEMPT_ALREADY_SUBMITTED', 'รอบการสอบนี้ถูกส่งหรือสิ้นสุดไปแล้ว']];
        }

        if (!$bypassTimeAndReentryCheck && (int)$attempt['reentry_required'] === 1 && !$isAutoSubmit) {
            return ['error' => [403, 'REENTRY_REQUIRED', 'กรุณายืนยันรหัสเข้าสอบก่อนส่งข้อสอบ']];
        }
        if (!$bypassTimeAndReentryCheck && !$isAutoSubmit && $this->isAttemptPaused($attempt)) {
            return [
                'error' => [
                    423,
                    'ATTEMPT_PAUSED',
                    'รอบการสอบถูกพักชั่วคราวจนถึง ' . $attempt['locked_until'] . ' ไม่สามารถส่งข้อสอบได้ในขณะนี้',
                ],
            ];
        }

        $exam = $this->findExamById($examId);
        if (!$exam) {
            return ['error' => [404, 'EXAM_NOT_FOUND', 'ไม่พบข้อมูลชุดข้อสอบ']];
        }

        $nowTs = time();
        $nowStr = date('Y-m-d H:i:s', $nowTs);
        $graceSec = $this->resolveEffectiveGraceMinutes($attempt, $exam) * 60;
        $deadlineTs = strtotime((string)$attempt['deadline_at']);

        if (!$bypassTimeAndReentryCheck && $nowTs > ($deadlineTs + $graceSec) && !$isAutoSubmit) {
            return ['error' => [422, 'ATTEMPT_EXPIRED', 'เกินระยะเวลาผ่อนผันหลังหมดเวลาทำข้อสอบแล้ว']];
        }

        $stmtEq = $this->db->prepare("
            SELECT
                eq.id_exam_questions,
                eq.question_version_id,
                eq.score AS max_q_score,
                q.type,
                q.scoring_logic
            FROM exam_questions eq
            JOIN questions q ON q.id_questions = eq.questions_id
            WHERE eq.exams_id = :eid
        ");
        $stmtEq->execute([':eid' => $examId]);
        $examQuestions = $stmtEq->fetchAll();

        $stmtAns = $this->db->prepare("
            SELECT id_attempt_answers, exam_question_id, question_version_id, answer_text
            FROM attempt_answers
            WHERE attempts_id = :aid
        ");
        $stmtAns->execute([':aid' => $attemptId]);
        $answersByEq = [];
        foreach ($stmtAns->fetchAll() as $ansRow) {
            $answersByEq[(int)$ansRow['exam_question_id']] = $ansRow;
        }

        $stmtSelOpts = $this->db->prepare("
            SELECT question_options_id
            FROM attempt_answer_options
            WHERE attempt_answers_id = :aaid
        ");
        $stmtCorrectOpts = $this->db->prepare("
            SELECT id_question_options
            FROM question_options
            WHERE question_versions_id = :vid
              AND is_correct = 1
        ");
        $stmtGradeAns = $this->db->prepare("
            UPDATE attempt_answers
            SET is_correct = :is_correct,
                score = :score
            WHERE id_attempt_answers = :aaid
        ");

        $totalScore     = 0.0;
        $totalMaxScore  = 0.0;
        $essayAnswerIds = [];

        $auditUserId = $actorUserId ?? $userId;
        $auditReason = $isAutoSubmit ? 'Auto-graded on auto-submit' : 'Auto-graded on submit';
        $this->db->exec(
            "SET @current_user_id = " . (int)$auditUserId . ", @score_change_reason = " . $this->db->quote($auditReason)
        );

        foreach ($examQuestions as $eqRow) {
            $eqId         = (int)$eqRow['id_exam_questions'];
            $qvId         = (int)$eqRow['question_version_id'];
            $maxQScore    = (float)$eqRow['max_q_score'];
            $qType        = (string)($eqRow['type'] ?? '');
            $scoringLogic = (string)($eqRow['scoring_logic'] ?? 'all_or_nothing');

            $totalMaxScore += $maxQScore;

            $ansRow = $answersByEq[$eqId] ?? null;
            if ($ansRow === null) {
                continue;
            }

            $aaId = (int)$ansRow['id_attempt_answers'];

            if (in_array($qType, self::OBJECTIVE_TYPES, true)) {
                $stmtSelOpts->execute([':aaid' => $aaId]);
                $selectedIds = array_map('intval', $stmtSelOpts->fetchAll(PDO::FETCH_COLUMN));

                $stmtCorrectOpts->execute([':vid' => $qvId]);
                $correctIds = array_map('intval', $stmtCorrectOpts->fetchAll(PDO::FETCH_COLUMN));

                [$isCorrectFlag, $earnedRounded] = self::calculateObjectiveScore(
                    $correctIds,
                    $selectedIds,
                    round($maxQScore, 2),
                    $scoringLogic
                );

                $stmtGradeAns->execute([
                    ':is_correct' => $isCorrectFlag,
                    ':score'      => $earnedRounded,
                    ':aaid'       => $aaId,
                ]);
                $totalScore += $earnedRounded;
            } else {
                $essayAnswerIds[] = $aaId;
            }
        }

        $finalStatus   = $isAutoSubmit ? 'auto_submitted' : 'submitted';
        $rawScore      = round($totalScore, 2);
        $finalMaxScore = round($totalMaxScore, 2);

        $capMeta    = ScoreCapService::resolvePolicyForAttempt($this->db, $attempt);
        $finalScore = ScoreCapService::applyScoreCap(
            $rawScore,
            $finalMaxScore,
            $capMeta['score_cap_policy'],
            $capMeta['pass_percent']
        );

        $effectiveIp = $isAutoSubmit ? null : $ipAddress;
        $effectiveUa = $isAutoSubmit ? null : $userAgent;

        $this->db->prepare("
            UPDATE attempts
            SET status = :status,
                submitted_at = :submitted_at,
                raw_score = :raw_score,
                score = :score,
                max_score = :max_score,
                ip_address = COALESCE(:ip, ip_address),
                user_agent = COALESCE(:ua, user_agent)
            WHERE id_attempts = :id
        ")->execute([
            ':status'       => $finalStatus,
            ':submitted_at' => $nowStr,
            ':raw_score'    => $rawScore,
            ':score'        => $finalScore,
            ':max_score'    => $finalMaxScore,
            ':ip'           => $effectiveIp,
            ':ua'           => $effectiveUa,
            ':id'           => $attemptId,
        ]);

        $assignedByUserId = (int)($exam['created_by'] ?? 0);
        if ($essayAnswerIds !== []) {
            $this->createEssayGradingAssignmentsIfMissing(
                $examId,
                (int)$attempt['sections_id'],
                $essayAnswerIds,
                $assignedByUserId
            );
        }

        (new NotificationModel())->notifyExamSubmissionAggregated(
            $examId,
            (int)$attempt['sections_id'],
            $userId,
            (int)$attempt['attempt_no'],
            $isAutoSubmit
        );

        return [
            'attempt_id' => $attemptId,
            'status'     => $finalStatus,
            'score'      => $finalScore,
            'max_score'  => $finalMaxScore,
            'raw_score' => $rawScore,
        ];
    }

    private function createEssayGradingAssignmentsIfMissing(
        int $examId,
        int $sectionId,
        array $attemptAnswerIds,
        int $assignedBy
    ): void {
        $stmtGraders = $this->db->prepare("
            SELECT
                ss.user_id AS grader_id,
                COUNT(ga.id_grading_assignments) AS active_load
            FROM section_staff ss
            LEFT JOIN grading_assignments ga
                ON ga.grader_id = ss.user_id
                AND ga.exams_id = :eid
                AND ga.status IN ('assigned', 'in_progress')
            WHERE ss.section_id = :sid
            GROUP BY ss.user_id
            ORDER BY active_load ASC, ss.user_id ASC
        ");
        $stmtGraders->execute([':eid' => $examId, ':sid' => $sectionId]);
        $graders = $stmtGraders->fetchAll();

        if ($graders === []) {
            return;
        }

        // ถ้ามีอาจารย์/ผู้ตรวจมากกว่า 1 คน ไม่มอบหมายอัตโนมัติ แต่แจ้งเตือนผู้รับผิดชอบให้ไปมอบหมายเอง
        if (count($graders) > 1) {
            $recipientIds = [];
            if ($assignedBy > 0) {
                $recipientIds[] = $assignedBy;
            } else {
                foreach ($graders as $g) {
                    $recipientIds[] = (int)$g['grader_id'];
                }
            }

            $stmtFindNotif = $this->db->prepare("
                SELECT id_notifications
                FROM notifications
                WHERE users_id = :uid
                    AND type = 'grading_unassigned'
                    AND ref_table = 'exams'
                    AND ref_id = :eid
                    AND is_read = 0
                ORDER BY id_notifications DESC
                LIMIT 1
            ");
            $stmtUpdNotif = $this->db->prepare("
                UPDATE notifications
                SET title = :title,
                    message = :message,
                    created_at = NOW()
                WHERE id_notifications = :nid
            ");
            $meModel = new MeModel();

            foreach (array_values(array_unique($recipientIds)) as $rid) {
                $title = 'มีคำตอบอัตนัยรอมอบหมายผู้ตรวจ';
                $message = "ชุดข้อสอบ #{$examId} มีคำตอบอัตนัยที่ยังไม่ได้มอบหมายผู้ตรวจ กรุณาจัดการที่หน้ามอบหมายผู้ตรวจ";

                $stmtFindNotif->execute([':uid' => $rid, ':eid' => $examId]);
                $existingNotifId = $stmtFindNotif->fetchColumn();

                if ($existingNotifId !== false) {
                    $stmtUpdNotif->execute([
                        ':title'   => $title,
                        ':message' => $message,
                        ':nid'     => (int)$existingNotifId,
                    ]);
                } else {
                    $meModel->createNotification(
                        $rid,
                        'grading_unassigned',
                        $title,
                        $message,
                        '/exams/' . $examId . '/grading',
                        'exams',
                        $examId
                    );
                }
            }
            return;
        }

        // กรณีมีอาจารย์คนเดียว: มอบหมายอัตโนมัติเหมือนเดิม
        $soleGraderId = (int)$graders[0]['grader_id'];
        $effectiveAssignedBy = $assignedBy > 0 ? $assignedBy : $soleGraderId;

        $stmtExists = $this->db->prepare("
            SELECT 1
            FROM grading_assignments
            WHERE attempt_answer_id = :aaid
                AND status IN ('assigned', 'in_progress', 'completed')
            LIMIT 1
        ");

        $stmtIns = $this->db->prepare("
            INSERT INTO grading_assignments (
                attempt_answer_id, exams_id, grader_id, assigned_by,
                status, assigned_at, note
            ) VALUES (
                :aaid, :eid, :gid, :assigned_by,
                'assigned', NOW(), :note
            )
        ");

        $assigned = false;
        foreach ($attemptAnswerIds as $aaId) {
            $aaId = (int)$aaId;
            $stmtExists->execute([':aaid' => $aaId]);
            if ($stmtExists->fetchColumn()) {
                continue;
            }

            $assigned = true;
            $stmtIns->execute([
                ':aaid'        => $aaId,
                ':eid'         => $examId,
                ':gid'         => $soleGraderId,
                ':assigned_by' => $effectiveAssignedBy,
                ':note'        => 'มอบหมายอัตโนมัติเมื่อปิดรอบการสอบ',
            ]);
        }

        if ($assigned) {
            (new NotificationModel())->notifyGradingAssigned($soleGraderId, $examId);
        }
    }

    private function findValidAccessCode(int $examId, int $sectionId, ?string $accessCode, string $nowStr): ?array
    {
        $normalized = strtoupper(trim((string)($accessCode ?? '')));
        if ($normalized === '' || !preg_match('/^[A-Z0-9]{5}$/', $normalized)) {
            return null;
        }

        $stmt = $this->db->prepare("
            SELECT *
            FROM exam_access_codes
            WHERE exams_id = :eid
                AND access_code = :code
                AND status = 'active'
                AND valid_from <= :now1
                AND valid_until >= :now2
                AND (sections_id IS NULL OR sections_id = :sid1)
            ORDER BY CASE WHEN sections_id = :sid2 THEN 0 ELSE 1 END, id_exam_access_codes DESC
            LIMIT 1
        ");
        $stmt->execute([
            ':eid'  => $examId,
            ':code' => $normalized,
            ':now1' => $nowStr,
            ':now2' => $nowStr,
            ':sid1' => $sectionId,
            ':sid2' => $sectionId,
        ]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    private function logAccessCode(
        int $attemptId,
        int $examId,
        int $accessCodeId,
        string $actionType,
        ?string $ipAddress,
        ?string $userAgent
    ): void {
        $this->db->prepare("
            INSERT INTO attempt_access_logs (
                attempts_id, exams_id, exam_access_codes_id, action_type, verified_at, ip_address, user_agent
            ) VALUES (
                :aid, :eid, :cid, :action_type, NOW(), :ip, :ua
            )
        ")->execute([
            ':aid'         => $attemptId,
            ':eid'         => $examId,
            ':cid'         => $accessCodeId,
            ':action_type' => $actionType,
            ':ip'          => $ipAddress,
            ':ua'          => $userAgent,
        ]);
    }

    private function sanitizeAttemptForClient(array $attempt): array
    {
        unset(
            $attempt['resume_token_hash'],
            $attempt['score'],
            $attempt['raw_score'],
            $attempt['max_score']
        );

        return $attempt;
    }

    private function parseMatchingPair(string $optionText): ?array
    {
        $trimmed = trim($optionText);
        if ($trimmed === '') {
            return null;
        }

        if ($trimmed[0] === '{') {
            $decoded = json_decode($trimmed, true);
            if (is_array($decoded) && isset($decoded['left'], $decoded['right'])) {
                return [
                    'left'  => (string)$decoded['left'],
                    'right' => (string)$decoded['right'],
                ];
            }
        }

        foreach (['=>', '->', '='] as $sep) {
            if (str_contains($trimmed, $sep)) {
                [$left, $right] = explode($sep, $trimmed, 2);
                $left  = trim($left);
                $right = trim($right);
                if ($left !== '' && $right !== '') {
                    return ['left' => $left, 'right' => $right];
                }
            }
        }

        return null;
    }

    // [Task 41] ตรวจ attempt ที่กำลังทำค้างอยู่สำหรับชุดข้อสอบและผู้ใช้ที่ระบุ
    public function findActiveAttemptForExam(int $examId, int $userId): array
    {
        $exam = $this->findExamById($examId);
        if (!$exam) {
            return ['error' => [404, 'EXAM_NOT_FOUND', 'ไม่พบข้อมูลชุดข้อสอบ']];
        }

        $stmt = $this->db->prepare("
            SELECT *
            FROM attempts
            WHERE exams_id = :eid
                AND users_id = :uid
                AND status = 'in_progress'
            ORDER BY id_attempts DESC
            LIMIT 1
        ");
        $stmt->execute([':eid' => $examId, ':uid' => $userId]);
        $attempt = $stmt->fetch();

        if (!$attempt) {
            return [
                'data' => [
                    'has_active_attempt' => false,
                    'attempt'            => null,
                    'reentry_required'   => false,
                    'is_expired'         => false,
                    'remaining_seconds'  => 0,
                ],
            ];
        }

        $nowTs = time();
        $deadlineTs = strtotime((string)$attempt['deadline_at']);
        $graceSec = $this->resolveEffectiveGraceMinutes($attempt, $exam) * 60;
        $isExpired = $nowTs > ($deadlineTs + $graceSec);

        if ($isExpired) {
            $autoRes = $this->autoSubmitIfExpired($attempt, $exam);
            if (!empty($autoRes['submitted'])) {
                $updated = $this->findAttemptForUser((int)$attempt['id_attempts'], $userId) ?? $attempt;
                $sanitizedUpdated = $this->sanitizeAttemptForClient($updated);
                unset($sanitizedUpdated['ip_address'], $sanitizedUpdated['user_agent']);

                return [
                    'data' => [
                        'has_active_attempt' => false,
                        'attempt'            => $sanitizedUpdated,
                        'reentry_required'   => false,
                        'is_expired'         => true,
                        'remaining_seconds'  => 0,
                        'auto_submitted'     => true,
                    ],
                ];
            }
        }

        $remainingSeconds = max(0, $deadlineTs - $nowTs);

        $needCode = ((int)($exam['require_exam_code'] ?? 0) === 1)
            && ((int)($exam['require_code_on_resume'] ?? 0) === 1 || (int)($attempt['reentry_required'] ?? 0) === 1);

        $sanitizedAttempt = $this->sanitizeAttemptForClient($attempt);
        unset($sanitizedAttempt['ip_address'], $sanitizedAttempt['user_agent']);

        $activeConsentId = $this->findActiveConsentIdForAttempt(
            (int)$attempt['id_attempts'],
            $examId,
            $userId
        );

        return [
            'data' => [
                'has_active_attempt' => true,
                'attempt'            => $sanitizedAttempt,
                'consent_id'         => $activeConsentId,
                'reentry_required'   => $needCode,
                'is_expired'         => $isExpired,
                'remaining_seconds'  => $remainingSeconds,
            ],
        ];
    }

    public static function calculateObjectiveScore(array $correctIds, array $selectedIds, float $maxScore, string $logic): array
    {
        $correctUnique  = array_values(array_unique(array_map('intval', $correctIds)));
        $selectedUnique = array_values(array_unique(array_map('intval', $selectedIds)));

        if ($correctUnique === []) {
            return [0, 0.00];
        }

        sort($correctUnique);
        sort($selectedUnique);

        if ($selectedUnique === $correctUnique) {
            return [1, round($maxScore, 2)];
        }

        $normalizedLogic = strtolower(trim($logic));
        if ($normalizedLogic === 'partial_credit' || $normalizedLogic === 'partial') {
            $matchedCorrect = count(array_intersect($selectedUnique, $correctUnique));
            $wrongSelected  = count(array_diff($selectedUnique, $correctUnique));
            $netCorrect     = max(0, $matchedCorrect - $wrongSelected);
            $perOptionScore = $maxScore / count($correctUnique);
            $earned         = round(min($maxScore, $netCorrect * $perOptionScore), 2);

            return [0, $earned];
        }

        // ค่าเริ่มต้น: all_or_nothing
        return [0, 0.00];
    }

    private function resolveEffectiveGraceMinutes(array $attempt, array $exam): int
    {
        $grantId = isset($attempt['exam_eligibility_grant_id']) && $attempt['exam_eligibility_grant_id'] !== null
            ? (int)$attempt['exam_eligibility_grant_id']
            : 0;

        if ($grantId > 0) {
            $stmt = $this->db->prepare("
                SELECT grace_period_min
                FROM exam_eligibility_grants
                WHERE id_exam_eligibility_grants = :gid
                LIMIT 1
            ");
            $stmt->execute([':gid' => $grantId]);
            $grantGrace = $stmt->fetchColumn();

            if ($grantGrace !== false && $grantGrace !== null && is_numeric((string)$grantGrace)) {
                return max(0, (int)$grantGrace);
            }
        }

        $examGrace = $exam['grace_period_min'] ?? 0;
        return max(0, is_numeric((string)$examGrace) ? (int)$examGrace : 0);
    }

    public function countPendingManualAnswers(int $attemptId): int
    {
        $stmt = $this->db->prepare("
            SELECT COUNT(*)
            FROM attempt_answers aa
            JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
            JOIN questions q ON q.id_questions = eq.questions_id
            WHERE aa.attempts_id = :aid
            AND q.type IN ('short_answer', 'essay', 'matching')
            AND aa.score IS NULL
        ");
        $stmt->execute([':aid' => $attemptId]);

        return (int)$stmt->fetchColumn();
    }

    public function getLatestActiveGrantCloseAt(int $examId): ?string
    {
        $stmt = $this->db->prepare("
            SELECT MAX(COALESCE(g.close_at, ee.custom_close_at))
            FROM exam_eligibilities ee
            LEFT JOIN exam_eligibility_grants g
                ON g.exam_eligibilities_id = ee.id_exam_eligibilities
                AND g.status = 'active'
            WHERE ee.exams_id = :eid
                AND ee.status = 'eligible'
        ");
        $stmt->execute([':eid' => $examId]);
        $val = $stmt->fetchColumn();

        return ($val !== false && $val !== null && trim((string)$val) !== '')
            ? (string)$val
            : null;
    }

    public function autoSubmitIfExpired(array $attempt, array $exam): array
    {
        $attemptId = (int)($attempt['id_attempts'] ?? 0);
        if ($attemptId <= 0 || (string)($attempt['status'] ?? '') !== 'in_progress') {
            return ['submitted' => false];
        }

        $deadlineTs = strtotime((string)($attempt['deadline_at'] ?? ''));
        if ($deadlineTs === false) {
            return ['submitted' => false];
        }

        $graceSec = $this->resolveEffectiveGraceMinutes($attempt, $exam) * 60;
        if (time() <= ($deadlineTs + $graceSec)) {
            return ['submitted' => false];
        }

        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("
                SELECT *
                FROM attempts
                WHERE id_attempts = :id
                LIMIT 1
                FOR UPDATE
            ");
            $stmt->execute([':id' => $attemptId]);
            $lockedAttempt = $stmt->fetch();

            if (!$lockedAttempt || (string)($lockedAttempt['status'] ?? '') !== 'in_progress') {
                $this->db->rollBack();
                return ['submitted' => false];
            }

            $res = $this->finalizeAttemptSubmission(
                $lockedAttempt,
                true,
                null,
                null,
                null,
                true
            );

            if (isset($res['error'])) {
                $this->db->rollBack();
                return ['submitted' => false];
            }

            $this->db->commit();
            return ['submitted' => true, 'result' => $res];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            error_log('[CronFallback] autoSubmitIfExpired failed for attempt ' . $attemptId . ': ' . $e->getMessage());
            return ['submitted' => false];
        }
    }

    public function computeRemainingSeconds(array $attempt, ?string $nowStr = null): int
    {
        $status = (string)($attempt['status'] ?? '');
        if (!in_array($status, ['in_progress', 'paused'], true)) {
            return 0;
        }

        $deadlineRaw = $attempt['deadline_at'] ?? null;
        if (!$deadlineRaw) {
            return 0;
        }

        $nowTs = $nowStr !== null ? strtotime($nowStr) : time();
        $deadlineTs = strtotime((string)$deadlineRaw);
        if ($nowTs === false || $deadlineTs === false) {
            return 0;
        }

        return max(0, $deadlineTs - $nowTs);
    }

    public function recordProctorEvent(
        int $attemptId,
        int $userId,
        string $eventType,
        ?array $meta = null,
        ?string $ipAddress = null,
        ?string $userAgent = null
    ): array {
        $allowedEvents = [
            'tab_switch',
            'window_blur',
            'visibility_hidden',
            'fullscreen_exit',
            'copy_paste',
        ];
        $normalizedType = strtolower(trim($eventType));
        if (!in_array($normalizedType, $allowedEvents, true)) {
            return ['error' => [422, 'INVALID_EVENT_TYPE', 'ประเภทเหตุการณ์คุมสอบไม่ถูกต้อง']];
        }

        $attempt = $this->findAttemptForUser($attemptId, $userId);
        if (!$attempt) {
            return ['error' => [404, 'ATTEMPT_NOT_FOUND', 'ไม่พบข้อมูลรอบการสอบ']];
        }

        if ((string)($attempt['status'] ?? '') !== 'in_progress') {
            return ['error' => [409, 'ATTEMPT_NOT_IN_PROGRESS', 'รอบการสอบนี้ไม่ได้อยู่ในสถานะกำลังทำข้อสอบ']];
        }

        $stmt = $this->db->prepare("
            INSERT INTO attempt_proctor_events (
                attempts_id, exams_id, users_id, event_type,
                occurred_at, meta_json, ip_address, user_agent, created_at
            ) VALUES (
                :aid, :eid, :uid, :etype,
                NOW(), :meta_json, :ip, :ua, NOW()
            )
        ");
        $stmt->execute([
            ':aid'       => $attemptId,
            ':eid'       => (int)$attempt['exams_id'],
            ':uid'       => $userId,
            ':etype'     => $normalizedType,
            ':meta_json' => $meta !== null ? json_encode($meta, JSON_UNESCAPED_UNICODE) : null,
            ':ip'        => $ipAddress,
            ':ua'        => $userAgent,
        ]);

        $eventId = (int)$this->db->lastInsertId();
        $summary = $this->getProctorSummaryForAttempt($attemptId);
        $switchTypes = ['tab_switch', 'window_blur', 'visibility_hidden', 'fullscreen_exit'];
        if (in_array($normalizedType, $switchTypes, true) && (int)$summary['switch_count'] >= 3) {
            (new NotificationModel())->notifyProctorAlert(
                $attemptId,
                (int)$attempt['exams_id'],
                (int)$attempt['sections_id'],
                $userId,
                (int)$summary['switch_count']
            );
        }

        return [
            'data' => [
                'event_id'          => $eventId,
                'event_type'        => $normalizedType,
                'remaining_seconds' => $this->computeRemainingSeconds($attempt),
                'is_paused'         => $this->isAttemptPaused($attempt),
                'switch_count'      => $summary['switch_count'],
                'total_events'      => $summary['total_events'],
            ],
        ];
    }

    public function getProctorSummaryForAttempt(int $attemptId): array
    {
        // นับยอดรวมทั้งหมดแยกตาม event_type (ไม่ติดเพดาน LIMIT 50)
        $stmtAgg = $this->db->prepare("
            SELECT event_type, COUNT(*) AS cnt
            FROM attempt_proctor_events
            WHERE attempts_id = :aid
            GROUP BY event_type
        ");
        $stmtAgg->execute([':aid' => $attemptId]);

        $switchTypes = ['tab_switch', 'window_blur', 'visibility_hidden', 'fullscreen_exit'];
        $totalEvents = 0;
        $switchCount = 0;
        $byType      = [];

        foreach ($stmtAgg->fetchAll() as $agg) {
            $type = (string)$agg['event_type'];
            $cnt  = (int)$agg['cnt'];
            $byType[$type] = $cnt;
            $totalEvents += $cnt;
            if (in_array($type, $switchTypes, true)) {
                $switchCount += $cnt;
            }
        }

        // ดึงรายการเหตุการณ์ล่าสุด 50 รายการเพื่อแสดงประวัติ
        $stmt = $this->db->prepare("
            SELECT
                id_attempt_proctor_events,
                event_type,
                occurred_at,
                meta_json
            FROM attempt_proctor_events
            WHERE attempts_id = :aid
            ORDER BY id_attempt_proctor_events DESC
            LIMIT 50
        ");
        $stmt->execute([':aid' => $attemptId]);
        $rows = $stmt->fetchAll();

        $events = [];
        foreach ($rows as $r) {
            $events[] = [
                'id'          => (int)$r['id_attempt_proctor_events'],
                'event_type'  => (string)$r['event_type'],
                'occurred_at' => (string)$r['occurred_at'],
                'meta'        => $r['meta_json'] !== null ? json_decode((string)$r['meta_json'], true) : null,
            ];
        }

        return [
            'total_events' => $totalEvents,
            'switch_count' => $switchCount,
            'by_type'      => $byType,
            'events'       => $events,
        ];
    }
}
