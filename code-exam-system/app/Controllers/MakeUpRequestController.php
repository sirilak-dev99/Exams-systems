<?php

declare(strict_types=1);

final class MakeUpRequestController extends Controller
{
    private MakeUpRequestModel $model;

    public function __construct()
    {
        $this->model = new MakeUpRequestModel();
    }

    // GET /me/make-up-requests
    public function myIndex(): void
    {
        if (!$this->requireStudentRole()) {
            return;
        }
        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return;
        }

        $examId = null;
        if (isset($_GET['exams_id']) && $_GET['exams_id'] !== '') {
            $examId = $this->parsePositiveId($_GET['exams_id']);
            if ($examId === null) {
                $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'exams_id ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
        }

        $items = $this->model->listMine($userId, $examId);
        $this->json(200, ['make_up_requests' => $items], null);
    }

    // POST /me/make-up-requests
    public function myStore(): void
    {
        if (!$this->requireStudentRole()) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return;
        }

        $input         = $this->readInput();
        $eligibilityId = isset($input['exam_eligibilities_id']) && $input['exam_eligibilities_id'] !== ''
            ? $this->parsePositiveId($input['exam_eligibilities_id'])
            : null;
        $examId        = isset($input['exams_id']) && $input['exams_id'] !== ''
            ? $this->parsePositiveId($input['exams_id'])
            : null;

        if ($eligibilityId === null && $examId === null) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุ exam_eligibilities_id หรือ exams_id',
            ]);
            return;
        }

        $format = strtolower(trim((string)($input['requested_format'] ?? 'same')));
        if (!in_array($format, MakeUpRequestModel::ALLOWED_FORMATS, true)) {
            $this->json(422, null, [
                'code'    => 'INVALID_FORMAT',
                'message' => 'requested_format ต้องเป็น same หรือ child',
            ]);
            return;
        }

        $childExamId = null;
        if ($format === 'child') {
            $childExamId = $this->parsePositiveId($input['requested_child_exam_id'] ?? null);
            if ($childExamId === null) {
                $this->json(422, null, [
                    'code'    => 'CHILD_EXAM_REQUIRED',
                    'message' => 'กรุณาระบุ requested_child_exam_id เมื่อเลือก requested_format เป็น child',
                ]);
                return;
            }
        }

        $reason = trim((string)($input['request_reason'] ?? ''));
        if ($reason === '') {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุเหตุผลการขอสอบซ่อม (request_reason)',
            ]);
            return;
        }

        $evidenceFile = null;
        if (isset($input['evidence_file']) && trim((string)$input['evidence_file']) !== '') {
            $rawFile = trim((string)$input['evidence_file']);
            if (mb_strlen($rawFile) > 255 || !$this->isSafeFileUrl($rawFile)) {
                $this->json(422, null, [
                    'code'    => 'INVALID_FILE_URL',
                    'message' => 'evidence_file ไม่ถูกต้องหรือไม่ปลอดภัย (ไม่เกิน 255 ตัวอักษร)',
                ]);
                return;
            }
            $evidenceFile = $rawFile;
        }

        $result = $this->model->createRequest($userId, [
            'exam_eligibilities_id'   => $eligibilityId,
            'exams_id'                => $examId,
            'requested_format'        => $format,
            'requested_child_exam_id' => $childExamId,
            'request_reason'          => $reason,
            'evidence_file'           => $evidenceFile,
        ]);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(201, $result['data'], null);
    }

    // POST /me/make-up-requests/{id}/cancel
    public function myCancel(int|string $id): void
    {
        if (!$this->requireStudentRole()) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return;
        }

        $requestId = $this->parsePositiveId($id);
        if ($requestId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสคำร้องต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $result = $this->model->cancelMine($requestId, $userId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // GET /exams/{id}/make-up-requests
    public function examIndex(int|string $id): void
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

        $status = null;
        if (isset($_GET['status']) && trim((string)$_GET['status']) !== '') {
            $status = strtolower(trim((string)$_GET['status']));
            if (!in_array($status, ['pending', 'approved', 'rejected', 'cancelled'], true)) {
                $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'status ไม่ถูกต้อง']);
                return;
            }
        }

        $items = $this->model->listByExam($examId, $status);
        $this->json(200, ['make_up_requests' => $items], null);
    }

    // POST /make-up-requests/{id}/review
    public function review(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $reviewerId = $this->requireAuthenticatedUserId();
        if ($reviewerId === null) {
            return;
        }

        $requestId = $this->parsePositiveId($id);
        if ($requestId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสคำร้องต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        $examId = $this->findExamIdByMakeUpRequest($requestId);
        if ($examId === null) {
            $this->json(404, null, ['code' => 'REQUEST_NOT_FOUND', 'message' => 'ไม่พบคำร้องขอสอบซ่อมที่ระบุ']);
            return;
        }
        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }

        $input    = $this->readInput();
        $decision = strtolower(trim((string)($input['decision'] ?? ($input['status'] ?? ''))));
        if (!in_array($decision, ['approved', 'rejected'], true)) {
            $this->json(422, null, [
                'code'    => 'INVALID_DECISION',
                'message' => 'decision ต้องเป็น approved หรือ rejected',
            ]);
            return;
        }

        $reviewNote = isset($input['review_note']) && trim((string)$input['review_note']) !== ''
            ? trim((string)$input['review_note'])
            : null;
        if ($reviewNote !== null && mb_strlen($reviewNote) > 255) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'review_note ต้องไม่เกิน 255 ตัวอักษร']);
            return;
        }

        $grantType = isset($input['grant_type']) && trim((string)$input['grant_type']) !== ''
            ? strtolower(trim((string)$input['grant_type']))
            : 'make_up';
        if (!in_array($grantType, MakeUpRequestModel::ALLOWED_GRANT_TYPES, true)) {
            $this->json(422, null, ['code' => 'INVALID_GRANT_TYPE', 'message' => 'grant_type ไม่ถูกต้อง']);
            return;
        }

        $openAt = null;
        if (isset($input['open_at']) && trim((string)$input['open_at']) !== '') {
            $openAt = trim((string)$input['open_at']);
            if (!$this->isValidDateTime($openAt)) {
                $this->json(422, null, ['code' => 'INVALID_DATETIME', 'message' => 'open_at ต้องอยู่ในรูปแบบ YYYY-MM-DD HH:MM:SS']);
                return;
            }
        }

        $closeAt = null;
        if (isset($input['close_at']) && trim((string)$input['close_at']) !== '') {
            $closeAt = trim((string)$input['close_at']);
            if (!$this->isValidDateTime($closeAt)) {
                $this->json(422, null, ['code' => 'INVALID_DATETIME', 'message' => 'close_at ต้องอยู่ในรูปแบบ YYYY-MM-DD HH:MM:SS']);
                return;
            }
        }

        if ($openAt !== null && $closeAt !== null && strtotime($closeAt) <= strtotime($openAt)) {
            $this->json(422, null, ['code' => 'INVALID_DATE_RANGE', 'message' => 'close_at ต้องมากกว่า open_at']);
            return;
        }

        $maxAttempts = 1;
        if (array_key_exists('max_attempts', $input) && $input['max_attempts'] !== null && $input['max_attempts'] !== '') {
            $ma = $this->parsePositiveId($input['max_attempts']);
            if ($ma === null) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'max_attempts ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
            $maxAttempts = $ma;
        }

        $gracePeriodMin = null;
        if (array_key_exists('grace_period_min', $input) && $input['grace_period_min'] !== null && $input['grace_period_min'] !== '') {
            if (!is_numeric($input['grace_period_min']) || (int)$input['grace_period_min'] < 0) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'grace_period_min ต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป']);
                return;
            }
            $gracePeriodMin = (int)$input['grace_period_min'];
        }

        $reason = isset($input['reason']) && trim((string)$input['reason']) !== ''
            ? trim((string)$input['reason'])
            : null;
        if ($reason !== null && mb_strlen($reason) > 255) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'reason ต้องไม่เกิน 255 ตัวอักษร']);
            return;
        }

        $result = $this->model->reviewRequest($requestId, $decision, $reviewerId, [
            'review_note'      => $reviewNote,
            'grant_type'       => $grantType,
            'open_at'          => $openAt,
            'close_at'         => $closeAt,
            'max_attempts'     => $maxAttempts,
            'grace_period_min' => $gracePeriodMin,
            'reason'           => $reason,
        ]);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    private function isSafeFileUrl(string $url): bool
    {
        if (str_starts_with($url, '/')) {
            return !str_starts_with($url, '//') && !str_contains($url, '..');
        }
        if (filter_var($url, FILTER_VALIDATE_URL) === false) {
            return false;
        }
        $scheme = strtolower((string)parse_url($url, PHP_URL_SCHEME));
        return in_array($scheme, ['http', 'https'], true);
    }

    private function isValidDateTime(string $dt): bool
    {
        return strtotime($dt) !== false;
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

    private function requireStudentRole(): bool
    {
        Security::startSession();
        $user = Security::currentUser();
        $roles = is_array($user['roles'] ?? null) ? $user['roles'] : [];

        if (!in_array('student', $roles, true)) {
            $this->json(403, null, [
                'code'    => 'FORBIDDEN',
                'message' => 'เฉพาะนิสิตเท่านั้นที่สามารถใช้งานคำร้องขอสอบซ่อมส่วนตัวได้',
            ]);
            return false;
        }

        return true;
    }

    private function findExamIdByMakeUpRequest(int $requestId): ?int
    {
        $stmt = Database::getConnection()->prepare("
            SELECT e.exams_id
            FROM exam_make_up_requests r
            JOIN exam_eligibilities e ON e.id_exam_eligibilities = r.exam_eligibilities_id
            WHERE r.id_exam_make_up_requests = :id
            LIMIT 1
        ");
        $stmt->execute([':id' => $requestId]);
        $val = $stmt->fetchColumn();
        return $val !== false ? (int)$val : null;
    }
}
