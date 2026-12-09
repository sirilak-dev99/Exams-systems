<?php

declare(strict_types=1);

final class AttemptController extends Controller
{
    private AttemptModel $model;
    private const CODE_RATE_LIMIT_MAX        = 5;   // กรอกผิดได้สูงสุด 5 ครั้ง
    private const CODE_RATE_LIMIT_WINDOW_SEC = 300; // ภายใน 5 นาที (300 วินาที)

    public function __construct()
    {
        $this->model = new AttemptModel();
    }

    // POST /exams/{id}/attempts/start (Task 37)
    public function start(int|string $id): void
    {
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
        if (!$this->checkAccessCodeRateLimit($rateKey)) {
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
                $this->recordAccessCodeFailure($rateKey);
            }
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->clearAccessCodeFailures($rateKey);
        $this->json(201, $result['data'], null);
    }

    // POST /attempts/{id}/resume (Task 37)
    public function resume(int|string $id): void
    {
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

        $rateKey = 'resume:' . $attemptId;
        if (!$this->checkAccessCodeRateLimit($rateKey)) {
            return;
        }

        $result = $this->model->resumeAttempt(
            $attemptId,
            $userId,
            $accessCode,
            $this->clientIp(),
            $this->clientUserAgent()
        );

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            if ($accessCode !== null && trim($accessCode) !== '' && str_contains(strtoupper((string)$code), 'CODE')) {
                $this->recordAccessCodeFailure($rateKey);
            }
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->clearAccessCodeFailures($rateKey);
        $this->json(200, $result['data'], null);
    }

    // GET /attempts/{id}
    public function show(int|string $id): void
    {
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
            } elseif ($showAnswerMode === 'after_close' && !empty($exam['close_at'])) {
                $canShowGrading = (time() >= strtotime((string)$exam['close_at']));
            } elseif ($showAnswerMode === 'after_announce') {
                $canShowGrading = in_array((string)($exam['status'] ?? ''), ['closed', 'archived'], true);
            }
        }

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

    private function checkAccessCodeRateLimit(string $scopeKey): bool
    {
        Security::startSession();
        $now    = time();
        $cutoff = $now - self::CODE_RATE_LIMIT_WINDOW_SEC;

        $history = $_SESSION['_exam_code_rate_limit'][$scopeKey] ?? [];
        if (!is_array($history)) {
            $history = [];
        }

        $recent = array_values(array_filter(
            $history,
            static fn(mixed $ts): bool => is_int($ts) && $ts >= $cutoff
        ));
        $_SESSION['_exam_code_rate_limit'][$scopeKey] = $recent;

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

    private function recordAccessCodeFailure(string $scopeKey): void
    {
        Security::startSession();
        $_SESSION['_exam_code_rate_limit'][$scopeKey][] = time();
    }

    private function clearAccessCodeFailures(string $scopeKey): void
    {
        Security::startSession();
        unset($_SESSION['_exam_code_rate_limit'][$scopeKey]);
    }

    // POST /attempts/{id}/answers (Task 38: Upsert + Autosave + Draft + Event)
    public function saveAnswer(int|string $id): void
    {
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

        $result = $this->model->upsertAnswer(
            $attemptId,
            $userId,
            $examQuestionId,
            $answerText,
            $selectedOptionIds,
            $saveMode,
            $displayedOrder,
            $this->clientIp(),
            $this->clientUserAgent()
        );

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /attempts/{id}/submit (Task 39: Lock & Auto-Grade Objective)
    public function submit(int|string $id): void
    {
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

        $result = $this->model->submitAttempt(
            $attemptId,
            $userId,
            $this->clientIp(),
            $this->clientUserAgent()
        );

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // GET /exams/{id}/attempts/active (Task 41: ตรวจ attempt ค้างอยู่ก่อนแสดงหน้าเข้าสอบ)
    public function activeAttempt(int|string $id): void
    {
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
        return (int)$uid;
    }
}
