<?php

declare(strict_types=1);

final class AttemptController extends Controller
{
    private AttemptModel $model;
    private IdempotencyModel $idempotency;
    private const CODE_RATE_LIMIT_MAX        = 5;   // กรอกผิดได้สูงสุด 5 ครั้ง
    private const CODE_RATE_LIMIT_WINDOW_SEC = 300; // ภายใน 5 นาที (300 วินาที)

    public function __construct()
    {
        $this->model       = new AttemptModel();
        $this->idempotency = new IdempotencyModel();
    }

    // POST /exams/{id}/attempts/start (Task 37)
    public function start(int|string $id): void
    {
        Security::requirePermission('attempt.take');

        $userId = $this->requireLoggedInUserId();
        if ($userId === null) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input = $this->readInput();
        $accessCode = isset($input['access_code']) ? (string)$input['access_code'] : null;

        $rateKey = 'start:' . $examId;
        if (!$this->checkAccessCodeRateLimit($rateKey, $userId)) {
            return;
        }

        $bucket = "attempt_start:u{$userId}:e{$examId}";
        if (!Security::checkRateLimit($bucket, 10, 60)) {
            $this->json(429, null, [
                'code'    => 'TOO_MANY_ATTEMPTS',
                'message' => 'พยายามเข้าสอบถี่เกินกำหนด กรุณารอ 1 นาทีแล้วลองใหม่อีกครั้ง',
            ]);
            return;
        }

        $result = $this->model->startAttempt(
            $examId,
            $userId,
            $accessCode,
            $this->clientIp(),
            $this->clientUserAgent()
        );

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            if ($accessCode !== null && trim($accessCode) !== '' && str_contains(strtoupper((string)$code), 'CODE')) {
                $this->recordAccessCodeFailure($rateKey, $userId);
            }
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->clearAccessCodeFailures($rateKey, $userId);
        $this->json(201, $result['data'], null);
    }

    // POST /attempts/{id}/resume (Task 37)
    public function resume(int|string $id): void
    {
        Security::requirePermission('attempt.take');

        $userId = $this->requireLoggedInUserId();
        if ($userId === null) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $attemptId = $this->parsePositiveId($id);
        if ($attemptId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรอบการสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input = $this->readInput();
        $accessCode = isset($input['access_code']) ? (string)$input['access_code'] : null;
        $confirmReentry = filter_var($input['confirm_reentry'] ?? false, FILTER_VALIDATE_BOOLEAN);

        $rateKey = 'resume:' . $attemptId;
        if (!$this->checkAccessCodeRateLimit($rateKey, $userId)) {
            return;
        }

        $bucket = "attempt_resume:u{$userId}:a{$attemptId}";
        if (!Security::checkRateLimit($bucket, 10, 60)) {
            $this->json(429, null, [
                'code'    => 'TOO_MANY_ATTEMPTS',
                'message' => 'พยายามกลับเข้าสอบถี่เกินกำหนด กรุณารอ 1 นาทีแล้วลองใหม่อีกครั้ง',
            ]);
            return;
        }

        $result = $this->model->resumeAttempt(
            $attemptId,
            $userId,
            $accessCode,
            $this->clientIp(),
            $this->clientUserAgent(),
            $confirmReentry
        );

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            if ($accessCode !== null && trim($accessCode) !== '' && str_contains(strtoupper((string)$code), 'CODE')) {
                $this->recordAccessCodeFailure($rateKey, $userId);
            }
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->clearAccessCodeFailures($rateKey, $userId);
        $this->json(200, $result['data'], null);
    }

    // GET /attempts/{id}
    public function show(int|string $id): void
    {
        Security::requirePermission(['attempt.take', 'attempt.view_own']);

        $userId = $this->requireLoggedInUserId();
        if ($userId === null) {
            return;
        }

        $attemptId = $this->parsePositiveId($id);
        if ($attemptId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรอบการสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $attempt = $this->model->findAttemptForUser($attemptId, $userId);
        if (!$attempt) {
            $this->json(404, null, ['code' => 'ATTEMPT_NOT_FOUND', 'message' => 'ไม่พบข้อมูลรอบการสอบ']);
            return;
        }

        $exam = $this->model->findExamById((int)$attempt['exams_id']);
        if (!$exam) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }

        $needCode = ($attempt['status'] === 'in_progress')
            && ((int)$exam['require_exam_code'] === 1)
            && ((int)$exam['require_code_on_resume'] === 1 || (int)$attempt['reentry_required'] === 1);

        if ($needCode) {
            $this->json(403, null, [
                'code'    => 'REENTRY_REQUIRED',
                'message' => 'กรุณายืนยันรหัสเข้าสอบผ่าน /attempts/' . $attemptId . '/resume ก่อนดูข้อสอบ',
            ]);
            return;
        }

        $isFinished = ($attempt['status'] !== 'in_progress');
        $showAnswerMode = (string)($exam['show_answer'] ?? 'never');
        $canShowGrading = false;

        if ($isFinished) {
            if ($showAnswerMode === 'after_submit') {
                $canShowGrading = true;
            } elseif ($showAnswerMode === 'after_close') {
                $nowTs           = time();
                $maxGrantClose   = $this->model->getLatestActiveGrantCloseAt((int)$attempt['exams_id']);
                $maxGrantCloseTs = !empty($maxGrantClose) ? strtotime($maxGrantClose) : false;

                if ($maxGrantCloseTs !== false && $nowTs < $maxGrantCloseTs) {
                    $canShowGrading = false;
                } else {
                    $examCloseTs    = !empty($exam['close_at']) ? strtotime((string)$exam['close_at']) : false;
                    $canShowGrading = ((string)($exam['status'] ?? '') === 'closed')
                        || ($examCloseTs !== false && $nowTs >= $examCloseTs);
                }
            } elseif ($showAnswerMode === 'after_announce') {
                $canShowGrading = in_array((string)($exam['status'] ?? ''), ['closed', 'archived'], true);
            }
        }

        $pendingManualCount = $this->model->countPendingManualAnswers($attemptId);
        $attempt['pending_manual_count'] = $canShowGrading ? $pendingManualCount : null;
        $attempt['pending_manual_grading'] = $canShowGrading ? ($pendingManualCount > 0) : null;

        if (!$canShowGrading) {
            foreach (['score', 'total_score', 'earned_score', 'graded_at'] as $scoreField) {
                if (array_key_exists($scoreField, $attempt)) {
                    $attempt[$scoreField] = null;
                }
            }
        }
        unset(
            $attempt['resume_token_hash'],
            $attempt['ip_address'],
            $attempt['user_agent']
        );

        $this->json(200, [
            'attempt'       => $attempt,
            'questions' => $this->model->getExamQuestionsForPlayer(
                (int)$attempt['exams_id'],
                $attemptId,
                (int)($exam['shuffle_questions'] ?? 0) === 1
            ),
            'saved_answers' => $this->model->getSavedAnswers($attemptId, $canShowGrading),
        ], null);
    }

    private function accessCodeRateLimitFile(string $scopeKey): string
    {
        $dir = dirname(__DIR__, 2) . '/storage/rate_limits';
        if (!is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }
        return $dir . '/code_' . hash('sha256', $scopeKey) . '.json';
    }

    private function checkAccessCodeRateLimit(string $scopeKey, int $userId = 0): bool
    {
        $scoped = $userId > 0 ? "{$scopeKey}:u{$userId}" : $scopeKey;
        $file   = $this->accessCodeRateLimitFile($scoped);
        $now    = time();
        $cutoff = $now - self::CODE_RATE_LIMIT_WINDOW_SEC;

        if (!is_file($file)) {
            return true;
        }

        $history = json_decode((string)@file_get_contents($file), true);
        if (!is_array($history)) {
            return true;
        }

        $recent = array_values(array_filter(
            $history,
            static fn(mixed $ts): bool => is_int($ts) && $ts >= $cutoff
        ));

        if (count($recent) >= self::CODE_RATE_LIMIT_MAX) {
            $waitSec = max(1, ($recent[0] + self::CODE_RATE_LIMIT_WINDOW_SEC) - $now);
            $waitMin = (int)ceil($waitSec / 60);
            $this->json(429, null, [
                'code'    => 'TOO_MANY_ATTEMPTS',
                'message' => "กรอกรหัสเข้าสอบผิดเกินกำหนด กรุณารอประมาณ {$waitMin} นาทีแล้วลองใหม่อีกครั้ง",
            ]);
            return false;
        }

        return true;
    }

    private function recordAccessCodeFailure(string $scopeKey, int $userId = 0): void
    {
        $scoped = $userId > 0 ? "{$scopeKey}:u{$userId}" : $scopeKey;
        $file   = $this->accessCodeRateLimitFile($scoped);
        $now    = time();
        $cutoff = $now - self::CODE_RATE_LIMIT_WINDOW_SEC;

        $fp = @fopen($file, 'c+');
        if ($fp === false) {
            return;
        }
        flock($fp, LOCK_EX);
        $history = json_decode(stream_get_contents($fp) ?: '[]', true);
        $recent  = is_array($history)
            ? array_values(array_filter($history, static fn(mixed $ts): bool => is_int($ts) && $ts >= $cutoff))
            : [];
        $recent[] = $now;
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($recent));
        fflush($fp);
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    private function clearAccessCodeFailures(string $scopeKey, int $userId = 0): void
    {
        $scoped = $userId > 0 ? "{$scopeKey}:u{$userId}" : $scopeKey;
        $file   = $this->accessCodeRateLimitFile($scoped);
        if (is_file($file)) {
            @unlink($file);
        }
    }

    // POST /attempts/{id}/answers (Task 38: Upsert + Autosave + Draft + Event)
    public function saveAnswer(int|string $id): void
    {
        Security::requirePermission('attempt.take');

        $userId = $this->requireLoggedInUserId();
        if ($userId === null) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $attemptId = $this->parsePositiveId($id);
        if ($attemptId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรอบการสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $idemKey = $this->readIdempotencyKey();
        if ($idemKey === '') {
            return; // ตอบ 422 ไปแล้วใน readIdempotencyKey()
        }

        $input = $this->readInput();
        $examQuestionId = $this->parsePositiveId($input['exam_question_id'] ?? '');
        if ($examQuestionId === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ exam_question_id']);
            return;
        }

        $answerText = array_key_exists('answer_text', $input) && $input['answer_text'] !== null
            ? (string)$input['answer_text']
            : null;

        $selectedOptionIds = [];
        if (array_key_exists('selected_option_ids', $input) && $input['selected_option_ids'] !== null) {
            if (!is_array($input['selected_option_ids'])) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'selected_option_ids ต้องเป็นอาร์เรย์']);
                return;
            }
            foreach ($input['selected_option_ids'] as $oid) {
                $pid = $this->parsePositiveId($oid);
                if ($pid === null) {
                    $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รหัสตัวเลือกต้องเป็นจำนวนเต็มบวก']);
                    return;
                }
                $selectedOptionIds[] = $pid;
            }
        }

        $saveMode = trim((string)($input['save_mode'] ?? 'autosave'));
        if (!in_array($saveMode, ['autosave', 'manual_save', 'save'], true)) {
            $saveMode = 'autosave';
        }

        $displayedOrder = isset($input['displayed_order']) && $input['displayed_order'] !== ''
            ? $this->parsePositiveId($input['displayed_order'])
            : null;

        $sequence = isset($input['sequence']) && $input['sequence'] !== ''
            ? $this->parsePositiveId($input['sequence'])
            : null;

        $recordId = 0;
        if ($idemKey !== null) {
            $sortedOpts = $selectedOptionIds;
            sort($sortedOpts);
            $requestHash = hash('sha256', json_encode([
                'exam_question_id'    => $examQuestionId,
                'answer_text'         => $answerText,
                'selected_option_ids' => $sortedOpts,
                'save_mode'           => $saveMode,
                'displayed_order'     => $displayedOrder,
            ], JSON_UNESCAPED_UNICODE));

            $claim = $this->idempotency->claimOrFetch(
                $userId,
                $attemptId,
                'save_answer',
                $idemKey,
                $requestHash
            );

            if (isset($claim['replay'])) {
                $rep = $claim['replay'];
                $this->json($rep['status'], $rep['payload'], $rep['error']);
                return;
            }
            $recordId = (int)($claim['record_id'] ?? 0);
        }

        try {
            $result = $this->model->upsertAnswer(
                $attemptId,
                $userId,
                $examQuestionId,
                $answerText,
                $selectedOptionIds,
                $saveMode,
                $displayedOrder,
                $this->clientIp(),
                $this->clientUserAgent(),
                $sequence
            );

            if (isset($result['error'])) {
                [$status, $code, $message] = $result['error'];
                $errObj = ['code' => $code, 'message' => $message];
                if ($recordId > 0) {
                    $this->idempotency->markCompleted($recordId, $status, null, $errObj);
                }
                $this->json($status, null, $errObj);
                return;
            }

            if ($recordId > 0) {
                $this->idempotency->markCompleted($recordId, 200, $result['data'], null);
            }
            $this->json(200, $result['data'], null);
        } catch (Throwable $e) {
            if ($recordId > 0) {
                $this->idempotency->releaseFailed($recordId);
            }
            throw $e;
        }
    }

    // POST /attempts/{id}/submit (Task 39: Lock & Auto-Grade Objective)
    public function submit(int|string $id): void
    {
        Security::requirePermission('attempt.take');

        $userId = $this->requireLoggedInUserId();
        if ($userId === null) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $attemptId = $this->parsePositiveId($id);
        if ($attemptId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรอบการสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $idemKey = $this->readIdempotencyKey();
        if ($idemKey === '') {
            return; // ตอบ 422 ไปแล้วใน readIdempotencyKey()
        }

        $recordId = 0;
        if ($idemKey !== null) {
            $requestHash = hash('sha256', json_encode([
                'attempt_id' => $attemptId,
                'action'     => 'submit_attempt',
            ], JSON_UNESCAPED_UNICODE));

            $claim = $this->idempotency->claimOrFetch(
                $userId,
                $attemptId,
                'submit_attempt',
                $idemKey,
                $requestHash
            );

            if (isset($claim['replay'])) {
                $rep = $claim['replay'];
                $this->json($rep['status'], $rep['payload'], $rep['error']);
                return;
            }
            $recordId = (int)($claim['record_id'] ?? 0);
        }

        try {
            $result = $this->model->submitAttempt(
                $attemptId,
                $userId,
                $this->clientIp(),
                $this->clientUserAgent()
            );

            if (isset($result['error'])) {
                [$status, $code, $message] = $result['error'];
                $errObj = ['code' => $code, 'message' => $message];
                if ($recordId > 0) {
                    $this->idempotency->markCompleted($recordId, $status, null, $errObj);
                }
                $this->json($status, null, $errObj);
                return;
            }

            if ($recordId > 0) {
                $this->idempotency->markCompleted($recordId, 200, $result['data'], null);
            }
            $this->json(200, $result['data'], null);
        } catch (Throwable $e) {
            if ($recordId > 0) {
                $this->idempotency->releaseFailed($recordId);
            }
            throw $e;
        }
    }

    // GET /exams/{id}/attempts/active (Task 41: ตรวจ attempt ค้างอยู่ก่อนแสดงหน้าเข้าสอบ)
    public function activeAttempt(int|string $id): void
    {
        Security::requirePermission('attempt.take');

        $userId = $this->requireLoggedInUserId();
        if ($userId === null) {
            return;
        }

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $result = $this->model->findActiveAttemptForExam($examId, $userId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    private function requireLoggedInUserId(): ?int
    {
        Security::startSession();
        $uid = $_SESSION['user_id'] ?? $_SESSION['id_users'] ?? $_SESSION['user']['id_users'] ?? null;
        if ($uid === null || (int)$uid <= 0) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return null;
        }
        if (!Security::hasPermission('attempt.take')) {
            $this->json(403, null, ['code' => 'FORBIDDEN', 'message' => 'การเข้าสอบสำหรับนิสิตเท่านั้น']);
            return null;
        }
        return (int)$uid;
    }

    private function readIdempotencyKey(): ?string
    {
        $raw = $_SERVER['HTTP_IDEMPOTENCY_KEY'] ?? null;
        if (($raw === null || $raw === '') && function_exists('getallheaders')) {
            $headers = getallheaders();
            if (is_array($headers)) {
                foreach ($headers as $k => $v) {
                    if (strtolower((string)$k) === 'idempotency-key') {
                        $raw = (string)$v;
                        break;
                    }
                }
            }
        }

        if ($raw === null) {
            return null;
        }

        $key = trim((string)$raw);
        if ($key === '') {
            return null;
        }

        // อนุญาตเฉพาะอักขระปลอดภัย ยาว 1-128 ตัวอักษร
        if (strlen($key) > 128 || !preg_match('/^[A-Za-z0-9._:-]+$/', $key)) {
            $this->json(422, null, [
                'code'    => 'INVALID_IDEMPOTENCY_KEY',
                'message' => 'รูปแบบ Idempotency-Key ไม่ถูกต้อง (อนุญาตเฉพาะ A-Z, a-z, 0-9, ., _, :, - ความยาวไม่เกิน 128 ตัวอักษร)',
            ]);
            return '';
        }

        return $key;
    }

    // POST /attempts/{id}/proctor-events
    public function logProctorEvent(int|string $id): void
    {
        Security::requirePermission('attempt.take');

        $userId = $this->requireLoggedInUserId();
        if ($userId === null) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $attemptId = $this->parsePositiveId($id);
        if ($attemptId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรอบการสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input = $this->readInput();
        $eventType = trim((string)($input['event_type'] ?? ''));
        if ($eventType === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ event_type']);
            return;
        }

        $meta = isset($input['meta']) && is_array($input['meta']) ? $input['meta'] : null;

        $result = $this->model->recordProctorEvent(
            $attemptId,
            $userId,
            $eventType,
            $meta,
            $this->clientIp(),
            $this->clientUserAgent()
        );

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(201, $result['data'], null);
    }

    // GET /attempts/{id}/proctor-status
    public function proctorStatus(int|string $id): void
    {
        Security::requireLogin();

        $userId = $this->authUserId();
        if ($userId === null) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return;
        }

        $attemptId = $this->parsePositiveId($id);
        if ($attemptId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรอบการสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $attempt = $this->model->findAttemptById($attemptId);
        if (!$attempt) {
            $this->json(404, null, ['code' => 'ATTEMPT_NOT_FOUND', 'message' => 'ไม่พบข้อมูลรอบการสอบ']);
            return;
        }

        $isOwner = ((int)$attempt['users_id'] === $userId);
        if (!$isOwner) {
            if (
                !Security::hasAnyRole(['admin', 'super_admin', 'academic_staff'])
                && !Security::hasAnyPermission(['exam.manage', 'report.view'])
            ) {
                $this->json(403, null, ['code' => 'FORBIDDEN', 'message' => 'ไม่มีสิทธิ์ดูข้อมูลคุมสอบของรอบสอบนี้']);
                return;
            }
            if (!$this->assertCanAccessExamId((int)$attempt['exams_id'])) {
                return;
            }
            $isOversight = Security::hasAnyRole(['admin', 'super_admin', 'academic_staff']);
            if (!$isOversight && !$this->assertCanAccessExamId((int)$attempt['exams_id'])) {
                return;
            }
        }

        $summary = $this->model->getProctorSummaryForAttempt($attemptId);

        $awaySeconds  = 0;
        $lastSwitchAt = null;
        $events       = is_array($summary['events'] ?? null) ? $summary['events'] : [];

        foreach ($events as $ev) {
            if (!is_array($ev)) {
                continue;
            }
            $type = (string)($ev['event_type'] ?? '');
            $meta = is_array($ev['meta'] ?? null) ? $ev['meta'] : [];

            if (isset($meta['away_seconds']) && is_numeric($meta['away_seconds'])) {
                $awaySeconds += max(0, (int)$meta['away_seconds']);
            } elseif (isset($meta['duration_seconds']) && is_numeric($meta['duration_seconds'])) {
                $awaySeconds += max(0, (int)$meta['duration_seconds']);
            }

            if (in_array($type, ['tab_switch', 'window_blur', 'visibility_hidden', 'blur', 'switch_tab'], true)) {
                $evTime = $ev['created_at'] ?? $ev['occurred_at'] ?? $ev['logged_at'] ?? null;
                if ($evTime !== null && ($lastSwitchAt === null || strcmp((string)$evTime, (string)$lastSwitchAt) > 0)) {
                    $lastSwitchAt = (string)$evTime;
                }
            }
        }

        $this->json(200, [
            'attempt_id'        => $attemptId,
            'status'            => (string)$attempt['status'],
            'deadline_at'       => $attempt['deadline_at'],
            'remaining_seconds' => $this->model->computeRemainingSeconds($attempt),
            'switch_count'      => $summary['switch_count'],
            'away_seconds'      => $summary['away_seconds'] ?? $awaySeconds,
            'last_switch_at'    => $summary['last_switch_at'] ?? $lastSwitchAt,
            'total_events'      => $summary['total_events'],
            'by_type'           => $summary['by_type'],
            'events'            => $events,
        ], null);
    }
}
