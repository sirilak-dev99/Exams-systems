<?php

declare(strict_types=1);

final class AdminStudentController extends Controller
{
    private AdminStudentModel $model;
    private AuditLogModel $auditModel;

    public function __construct()
    {
        $this->model = new AdminStudentModel();
        $this->auditModel = new AuditLogModel();
    }

    // GET /api/admin/students
    public function index(): void
    {
        $this->requireStudentAdminAccess();

        $search = isset($_GET['q']) ? trim((string)$_GET['q']) : null;

        $programVersionId = null;
        if (isset($_GET['program_versions_id']) && $_GET['program_versions_id'] !== '') {
            $programVersionId = $this->parsePositiveId($_GET['program_versions_id']);
            if ($programVersionId === null) {
                $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'program_versions_id ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
        }

        $yearLevel = null;
        if (isset($_GET['year_level']) && $_GET['year_level'] !== '') {
            $yearLevel = $this->parsePositiveId($_GET['year_level']);
            if ($yearLevel === null || $yearLevel < 1 || $yearLevel > 8) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'year_level ต้องอยู่ระหว่าง 1 ถึง 8']);
                return;
            }
        }

        $status = null;
        if (isset($_GET['status']) && trim((string)$_GET['status']) !== '') {
            $status = strtolower(trim((string)$_GET['status']));
            if (!in_array($status, AdminStudentModel::ALLOWED_ENROLLMENT_STATUSES, true)) {
                $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'status ไม่ถูกต้อง']);
                return;
            }
        }

        $limit  = isset($_GET['limit']) && is_numeric($_GET['limit']) ? max(1, min(200, (int)$_GET['limit'])) : 50;
        $offset = isset($_GET['offset']) && is_numeric($_GET['offset']) ? max(0, (int)$_GET['offset']) : 0;

        $students = $this->model->listStudents($search, $programVersionId, $yearLevel, $status, $limit, $offset);

        $this->json(200, ['students' => $students], null);
    }

    // GET /api/admin/students/{id}
    public function show(int|string $id): void
    {
        $this->requireStudentAdminAccess();

        $userId = $this->parsePositiveId($id);
        if ($userId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสนิสิต (user_id) ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $detail = $this->model->findStudentDetail($userId);
        if (!$detail) {
            $this->json(404, null, ['code' => 'USER_NOT_FOUND', 'message' => 'ไม่พบข้อมูลนิสิตที่ระบุ']);
            return;
        }

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $this->auditModel->record(
            $actorId,
            'VIEW_STUDENT_DETAIL',
            'users',
            $userId,
            null,
            ['target_user_id' => $userId],
            'เปิดดูรายละเอียดทะเบียนนิสิต',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(200, $detail, null);
    }

    // POST /api/admin/students/{id}/enrollments
    public function storeEnrollment(int|string $id): void
    {
        $this->requireStudentAdminAccess();
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $userId = $this->parsePositiveId($id);
        if ($userId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสผู้ใช้ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input      = $this->readInput();
        $pvId       = $this->parsePositiveId($input['program_versions_id'] ?? null);
        $admYear    = $this->parsePositiveId($input['admission_year'] ?? null);
        $yearLevel  = array_key_exists('current_year_level', $input)
            ? $this->parsePositiveId($input['current_year_level'])
            : 1;
        $status     = isset($input['status']) && trim((string)$input['status']) !== ''
            ? strtolower(trim((string)$input['status']))
            : 'studying';
        $startedAt  = trim((string)($input['started_at'] ?? date('Y-m-d')));
        $gradAtRaw  = isset($input['graduated_at']) && trim((string)$input['graduated_at']) !== ''
            ? trim((string)$input['graduated_at'])
            : null;

        if ($pvId === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ program_versions_id ที่ถูกต้อง']);
            return;
        }

        if ($admYear === null || $admYear < 2500) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'admission_year ต้องเป็นปี พ.ศ. ตั้งแต่ 2500 ขึ้นไป']);
            return;
        }

        if ($yearLevel === null || $yearLevel < 1 || $yearLevel > 8) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'current_year_level ต้องอยู่ระหว่าง 1 ถึง 8']);
            return;
        }

        if (!in_array($status, AdminStudentModel::ALLOWED_ENROLLMENT_STATUSES, true)) {
            $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'status ไม่ถูกต้อง']);
            return;
        }

        if (!$this->isValidDate($startedAt)) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'started_at ต้องอยู่ในรูปแบบ YYYY-MM-DD']);
            return;
        }

        if ($gradAtRaw !== null && (!$this->isValidDate($gradAtRaw) || $gradAtRaw < $startedAt)) {
            $this->json(422, null, ['code' => 'INVALID_DATES', 'message' => 'graduated_at ต้องอยู่ในรูปแบบ YYYY-MM-DD และไม่น้อยกว่า started_at']);
            return;
        }

        $result = $this->model->createEnrollment($userId, [
            'program_versions_id' => $pvId,
            'admission_year'      => $admYear,
            'current_year_level'  => $yearLevel,
            'status'              => $status,
            'started_at'          => $startedAt,
            'graduated_at'        => $gradAtRaw,
        ]);

        if (isset($result['error'])) {
            [$statusCode, $code, $message] = $result['error'];
            $this->json($statusCode, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $enrollmentId = $result['data']['enrollment']['id_enrollments']
            ?? $result['data']['id_enrollments']
            ?? $userId;

        $this->auditModel->record(
            $actorId,
            'CREATE_STUDENT_ENROLLMENT',
            'student_program_enrollments',
            (int)$enrollmentId,
            null,
            [
                'target_user_id'      => $userId,
                'program_versions_id' => $pvId,
                'admission_year'      => $admYear,
                'current_year_level'  => $yearLevel,
                'status'              => $status,
            ],
            'เพิ่มข้อมูลการลงทะเบียนหลักสูตรของนิสิต',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(201, $result['data'], null);
    }

    // POST /api/admin/enrollments/{id}
    public function updateEnrollment(int|string $id): void
    {
        $this->requireStudentAdminAccess();
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $enrollmentId = $this->parsePositiveId($id);
        if ($enrollmentId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสการลงทะเบียนต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input   = $this->readInput();
        $payload = [];

        if (array_key_exists('admission_year', $input)) {
            $admYear = $this->parsePositiveId($input['admission_year']);
            if ($admYear === null || $admYear < 2500) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'admission_year ต้องเป็นปี พ.ศ. ตั้งแต่ 2500 ขึ้นไป']);
                return;
            }
            $payload['admission_year'] = $admYear;
        }

        if (array_key_exists('current_year_level', $input)) {
            $yl = $this->parsePositiveId($input['current_year_level']);
            if ($yl === null || $yl < 1 || $yl > 8) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'current_year_level ต้องอยู่ระหว่าง 1 ถึง 8']);
                return;
            }
            $payload['current_year_level'] = $yl;
        }

        if (array_key_exists('status', $input)) {
            $st = strtolower(trim((string)$input['status']));
            if (!in_array($st, AdminStudentModel::ALLOWED_ENROLLMENT_STATUSES, true)) {
                $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'status ไม่ถูกต้อง']);
                return;
            }
            $payload['status'] = $st;
        }

        if (array_key_exists('started_at', $input)) {
            $sa = trim((string)$input['started_at']);
            if (!$this->isValidDate($sa)) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'started_at ต้องอยู่ในรูปแบบ YYYY-MM-DD']);
                return;
            }
            $payload['started_at'] = $sa;
        }

        if (array_key_exists('graduated_at', $input)) {
            $ga = $input['graduated_at'] !== null ? trim((string)$input['graduated_at']) : '';
            if ($ga === '') {
                $payload['graduated_at'] = null;
            } elseif (!$this->isValidDate($ga)) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'graduated_at ต้องอยู่ในรูปแบบ YYYY-MM-DD']);
                return;
            } else {
                $payload['graduated_at'] = $ga;
            }
        }

        if (array_key_exists('academic_terms_id', $input) && $input['academic_terms_id'] !== null && $input['academic_terms_id'] !== '') {
            $termId = $this->parsePositiveId($input['academic_terms_id']);
            if ($termId === null) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'academic_terms_id ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
            $payload['academic_terms_id'] = $termId;
        }

        if (array_key_exists('reason', $input) && $input['reason'] !== null) {
            $reason = trim((string)$input['reason']);
            if (mb_strlen($reason) > 255) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'reason ต้องไม่เกิน 255 ตัวอักษร']);
                return;
            }
            $payload['reason'] = $reason !== '' ? $reason : null;
        }

        $result = $this->model->updateEnrollment($enrollmentId, $payload, $actorId);
        if (isset($result['error'])) {
            [$statusCode, $code, $message] = $result['error'];
            $this->json($statusCode, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /api/admin/students/promote
    public function promoteBatch(): void
    {
        $this->requireStudentAdminAccess();
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $input    = $this->readInput();
        $pvId     = $this->parsePositiveId($input['program_versions_id'] ?? null);
        $termId   = $this->parsePositiveId($input['academic_terms_id'] ?? null);
        $fromYear = $this->parsePositiveId($input['from_year_level'] ?? null);
        $toYear   = $this->parsePositiveId($input['to_year_level'] ?? null);
        $note     = isset($input['note']) && trim((string)$input['note']) !== ''
            ? trim((string)$input['note'])
            : null;

        if ($pvId === null || $termId === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ program_versions_id และ academic_terms_id']);
            return;
        }

        if ($fromYear === null || $fromYear < 1 || $fromYear > 7) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'from_year_level ต้องอยู่ระหว่าง 1 ถึง 7']);
            return;
        }

        if ($toYear === null || $toYear < 2 || $toYear > 8 || $toYear <= $fromYear) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'to_year_level ต้องอยู่ระหว่าง 2 ถึง 8 และมากกว่า from_year_level']);
            return;
        }

        if ($note !== null && mb_strlen($note) > 255) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'note ต้องไม่เกิน 255 ตัวอักษร']);
            return;
        }

        $enrollmentIds = null;
        if (array_key_exists('enrollment_ids', $input) && $input['enrollment_ids'] !== null) {
            $enrollmentIds = $this->parseIdArray($input['enrollment_ids']);
            if ($enrollmentIds === null || $enrollmentIds === []) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'enrollment_ids ต้องเป็นอาร์เรย์ของจำนวนเต็มบวกที่ไม่ว่าง']);
                return;
            }
        }

        $result = $this->model->promoteBatch(
            $pvId,
            $termId,
            $fromYear,
            $toYear,
            $note,
            $enrollmentIds,
            $actorId
        );

        if (isset($result['error'])) {
            [$statusCode, $code, $message] = $result['error'];
            $this->json($statusCode, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(201, $result['data'], null);
    }

    // GET /api/admin/students/promotion-batches
    public function promotionBatches(): void
    {
        $this->requireStudentAdminAccess();

        $limit = isset($_GET['limit']) && is_numeric($_GET['limit']) ? max(1, min(100, (int)$_GET['limit'])) : 30;
        $batches = $this->model->listPromotionBatches($limit);

        $this->json(200, ['promotion_batches' => $batches], null);
    }

    private function isValidDate(string $date): bool
    {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            return false;
        }
        [$y, $m, $d] = array_map('intval', explode('-', $date));
        return checkdate($m, $d, $y);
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
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'data'  => $data,
            'error' => $error,
        ], JSON_UNESCAPED_UNICODE);
    }

    private function requireStudentAdminAccess(): void
    {
        Security::requireLogin();
        if (Security::hasAnyRole(['admin', 'super_admin', 'academic_staff'])) {
            return;
        }

        Security::requirePermission('user.manage');
    }

    private function clientIp(): ?string
    {
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        return is_string($ip) ? substr($ip, 0, 45) : null;
    }

    private function clientUserAgent(): ?string
    {
        $ua = $_SERVER['HTTP_USER_AGENT'] ?? null;
        return is_string($ua) ? substr($ua, 0, 255) : null;
    }
}
