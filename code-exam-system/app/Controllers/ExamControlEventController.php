<?php

declare(strict_types=1);

final class ExamControlEventController extends Controller
{
    private ExamControlEventModel $model;

    public function __construct()
    {
        $this->model = new ExamControlEventModel();
    }

    // GET /exams/{id}/control-events
    public function index(int|string $id): void
    {
        Security::requirePermission('exam.manage');

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }

        $sectionId = null;
        if (isset($_GET['sections_id']) && $_GET['sections_id'] !== '') {
            $sectionId = $this->parsePositiveId($_GET['sections_id']);
            if ($sectionId === null) {
                $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'sections_id ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
        }

        $eventType = null;
        if (isset($_GET['event_type']) && trim((string)$_GET['event_type']) !== '') {
            $eventType = strtolower(trim((string)$_GET['event_type']));
            if (!in_array($eventType, ExamControlEventModel::ALLOWED_EVENT_TYPES, true)) {
                $this->json(422, null, ['code' => 'INVALID_EVENT_TYPE', 'message' => 'event_type ไม่ถูกต้อง']);
                return;
            }
        }

        $limit  = isset($_GET['limit']) && is_numeric($_GET['limit']) ? (int)$_GET['limit'] : 50;
        $events = $this->model->listByExam($examId, $sectionId, $eventType, $limit);

        $this->json(200, ['control_events' => $events], null);
    }

    // POST /exams/{id}/control-events
    public function store(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }

        $input     = $this->readInput();
        $eventType = strtolower(trim((string)($input['event_type'] ?? '')));
        if (!in_array($eventType, ExamControlEventModel::ALLOWED_EVENT_TYPES, true)) {
            $this->json(422, null, [
                'code'    => 'INVALID_EVENT_TYPE',
                'message' => 'event_type ต้องเป็น force_exit, pause, resume, extend_time หรือ close_early',
            ]);
            return;
        }

        $reason = trim((string)($input['reason'] ?? ''));
        if ($reason === '' || mb_strlen($reason) > 255) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุเหตุผล (reason) ความยาว 1-255 ตัวอักษร',
            ]);
            return;
        }

        $sectionId = null;
        if (array_key_exists('sections_id', $input) && $input['sections_id'] !== null && $input['sections_id'] !== '') {
            $sectionId = $this->parsePositiveId($input['sections_id']);
            if ($sectionId === null) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'sections_id ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
        }

        $minutes = null;
        if (in_array($eventType, ['extend_time', 'pause'], true)) {
            $rawMinutes = $input['minutes'] ?? ($input['extra_minutes'] ?? null);
            if ($rawMinutes !== null && $rawMinutes !== '') {
                $parsedMin = $this->parsePositiveId($rawMinutes);
                if ($parsedMin === null || $parsedMin > 600) {
                    $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'minutes ต้องอยู่ระหว่าง 1 ถึง 600 นาที']);
                    return;
                }
                $minutes = $parsedMin;
            } elseif ($eventType === 'extend_time') {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุจำนวนนาทีที่ต้องการขยายเวลา (minutes)']);
                return;
            }
        }

        $attemptIds = null;
        if (array_key_exists('attempt_ids', $input) && $input['attempt_ids'] !== null) {
            $attemptIds = $this->parseIdArray($input['attempt_ids']);
            if ($attemptIds === null || $attemptIds === []) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'attempt_ids ต้องเป็นอาร์เรย์ของจำนวนเต็มบวกที่ไม่ว่าง']);
                return;
            }
        }

        $result = $this->model->triggerEvent(
            $examId,
            $sectionId,
            $eventType,
            $reason,
            $actorId,
            $minutes,
            $attemptIds
        );

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(201, $result['data'], null);
    }

    private function parseIdArray(mixed $raw): ?array
    {
        if (!is_array($raw)) {
            return null;
        }
        $result = [];
        foreach ($raw as $v) {
            $pid = $this->parsePositiveId($v);
            if ($pid === null) {
                return null;
            }
            $result[] = $pid;
        }
        return $result;
    }

    private function requireAuthenticatedUserId(): ?int
    {
        Security::startSession();

        $uid = $_SESSION['user']['id_users']
            ?? $_SESSION['user_id']
            ?? $_SESSION['id_users']
            ?? null;

        if ($uid === null || (int)$uid <= 0) {
            $this->json(401, null, [
                'code'    => 'UNAUTHORIZED',
                'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน',
            ]);
            return null;
        }

        return (int)$uid;
    }

    private function parsePositiveId(mixed $raw): ?int
    {
        if (is_int($raw)) {
            return $raw > 0 ? $raw : null;
        }
        if (!is_string($raw) && !is_numeric($raw)) {
            return null;
        }
        $trimmed = trim((string)$raw);
        if ($trimmed === '' || !ctype_digit($trimmed)) {
            return null;
        }
        $val = (int)$trimmed;
        return $val > 0 ? $val : null;
    }

    private function readInput(): array
    {
        $raw = file_get_contents('php://input');
        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }
        return $_POST;
    }

    private function verifyCsrfIfWeb(): void
    {
        if (Security::wantsJson()) {
            return;
        }
        $token = $_POST['csrf_token'] ?? $_POST['_csrf'] ?? null;
        if (!Security::verifyCsrf(is_string($token) ? $token : null)) {
            http_response_code(419);
            echo '419 Page Expired - Invalid CSRF token';
            exit;
        }
    }

    private function json(int $statusCode, mixed $data, ?array $error): void
    {
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'data'  => $data,
            'error' => $error,
        ], JSON_UNESCAPED_UNICODE);
    }
}