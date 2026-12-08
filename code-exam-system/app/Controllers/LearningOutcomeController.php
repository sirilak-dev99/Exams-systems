<?php

declare(strict_types=1);

final class LearningOutcomeController extends Controller
{
    private LearningOutcomeModel $model;

    public function __construct()
    {
        $this->model = new LearningOutcomeModel();
    }

    // GET /courses/{id}/learning-outcomes
    public function index(int|string $id): void
    {
        Security::requirePermission('course.view');

        $courseId = $this->parsePositiveId($id);
        if ($courseId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรายวิชาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $search = isset($_GET['q']) ? trim((string)$_GET['q']) : null;
        $result = $this->model->listByCourse($courseId, $search);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /courses/{id}/learning-outcomes
    public function store(int|string $id): void
    {
<<<<<<< HEAD
        Security::requirePermission(['course.manage', 'course.view']);
=======
>>>>>>> 59d2a2d880b547c2fd2e17000f38ab60d9e5a8f9
        $this->verifyCsrfIfWeb();

        $courseId = $this->parsePositiveId($id);
        if ($courseId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรายวิชาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        if (!$this->canManageCourseContent($courseId)) {
            return;
        }

        $input       = $this->readInput();
        $code        = strtoupper(trim((string)($input['code'] ?? '')));
        $description = trim((string)($input['description'] ?? ''));

        if ($code === '' || mb_strlen($code) > 20) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุรหัสผลการเรียนรู้ (code) ความยาว 1-20 ตัวอักษร']);
            return;
        }

        if ($description === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุคำอธิบายผลการเรียนรู้ (description)']);
            return;
        }

        $result = $this->model->createOutcome($courseId, $code, $description);
        if (isset($result['error'])) {
            [$status, $codeErr, $message] = $result['error'];
            $this->json($status, null, ['code' => $codeErr, 'message' => $message]);
            return;
        }

        $this->json(201, $result['data'], null);
    }

    // POST /learning-outcomes/{id}
    public function update(int|string $id): void
    {
<<<<<<< HEAD
        Security::requirePermission(['course.manage', 'course.view']);
=======
>>>>>>> 59d2a2d880b547c2fd2e17000f38ab60d9e5a8f9
        $this->verifyCsrfIfWeb();

        $outcomeId = $this->parsePositiveId($id);
        if ($outcomeId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสผลการเรียนรู้ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

<<<<<<< HEAD
        if (!$this->canManageOutcome($outcomeId)) {
=======
        $courseId = $this->model->findCourseIdByOutcomeId($outcomeId);
        if ($courseId === null) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลผลการเรียนรู้']);
            return;
        }

        if (!$this->canManageCourseContent($courseId)) {
>>>>>>> 59d2a2d880b547c2fd2e17000f38ab60d9e5a8f9
            return;
        }

        $input   = $this->readInput();
        $payload = [];

        if (array_key_exists('code', $input)) {
            $code = strtoupper(trim((string)$input['code']));
            if ($code === '' || mb_strlen($code) > 20) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'code ต้องมีความยาว 1-20 ตัวอักษร']);
                return;
            }
            $payload['code'] = $code;
        }

        if (array_key_exists('description', $input)) {
            $desc = trim((string)$input['description']);
            if ($desc === '') {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'description ต้องไม่เป็นค่าว่าง']);
                return;
            }
            $payload['description'] = $desc;
        }

        $result = $this->model->updateOutcome($outcomeId, $payload);
        if (isset($result['error'])) {
            [$status, $codeErr, $message] = $result['error'];
            $this->json($status, null, ['code' => $codeErr, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /learning-outcomes/{id}/delete
    public function destroy(int|string $id): void
    {
<<<<<<< HEAD
        Security::requirePermission(['course.manage', 'course.view']);
=======
>>>>>>> 59d2a2d880b547c2fd2e17000f38ab60d9e5a8f9
        $this->verifyCsrfIfWeb();

        $outcomeId = $this->parsePositiveId($id);
        if ($outcomeId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสผลการเรียนรู้ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

<<<<<<< HEAD
        if (!$this->canManageOutcome($outcomeId)) {
=======
        $courseId = $this->model->findCourseIdByOutcomeId($outcomeId);
        if ($courseId === null) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลผลการเรียนรู้']);
            return;
        }

        if (!$this->canManageCourseContent($courseId)) {
>>>>>>> 59d2a2d880b547c2fd2e17000f38ab60d9e5a8f9
            return;
        }

        $result = $this->model->deleteOutcome($outcomeId);
        if (isset($result['error'])) {
            [$status, $codeErr, $message] = $result['error'];
            $this->json($status, null, ['code' => $codeErr, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }


    // GET /questions/{id}/versions/{versionId}/learning-outcomes
    public function getVersionOutcomes(int|string $id, int|string $versionId): void
    {
        Security::requirePermission('course.view');

        $questionId = $this->parsePositiveId($id);
        $verId      = $this->parsePositiveId($versionId);
        if ($questionId === null || $verId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสข้อสอบและรหัสเวอร์ชันต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $result = $this->model->getVersionOutcomes($questionId, $verId);
        if (isset($result['error'])) {
            [$status, $codeErr, $message] = $result['error'];
            $this->json($status, null, ['code' => $codeErr, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /questions/{id}/versions/{versionId}/learning-outcomes
    public function syncVersionOutcomes(int|string $id, int|string $versionId): void
    {
        Security::requirePermission('question.manage');
        $this->verifyCsrfIfWeb();

        $questionId = $this->parsePositiveId($id);
        $verId      = $this->parsePositiveId($versionId);
        if ($questionId === null || $verId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสข้อสอบและรหัสเวอร์ชันต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input      = $this->readInput();
        $outcomeIds = $this->parseIdArray($input['learning_outcome_ids'] ?? null);
        if ($outcomeIds === null) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุ learning_outcome_ids เป็นอาร์เรย์ของจำนวนเต็มบวก',
            ]);
            return;
        }

        $result = $this->model->syncVersionOutcomes($questionId, $verId, $outcomeIds);
        if (isset($result['error'])) {
            [$status, $codeErr, $message] = $result['error'];
            $this->json($status, null, ['code' => $codeErr, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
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
<<<<<<< HEAD
    private function canManageOutcome(int $outcomeId): bool
    {
        $outcome = $this->model->findById($outcomeId);
        if (!$outcome) {
            $this->json(404, null, ['code' => 'LEARNING_OUTCOME_NOT_FOUND', 'message' => 'ไม่พบผลการเรียนรู้']);
            return false;
        }

        return $this->canManageCourseContent((int)$outcome['courses_id']);
=======

    private function currentUserIdForCourseAccess(): ?int
    {
        Security::startSession();
        $user = Security::currentUser();
        $uid = $_SESSION['user_id'] ?? $_SESSION['id_users'] ?? ($user['id_users'] ?? null);

        return ($uid !== null && (int)$uid > 0) ? (int)$uid : null;
>>>>>>> 59d2a2d880b547c2fd2e17000f38ab60d9e5a8f9
    }

    private function canManageCourseContent(int $courseId): bool
    {
<<<<<<< HEAD
        if (Security::hasPermission('course.manage')) {
            return true;
        }

        Security::startSession();
        $user   = Security::currentUser();
        $userId = (int)($_SESSION['user_id'] ?? $_SESSION['id_users'] ?? ($user['id_users'] ?? 0));
        if ($userId > 0 && (new ChapterModel())->userTeachesCourse($userId, $courseId)) {
            return true;
        }

        $this->json(403, null, ['code' => 'FORBIDDEN', 'message' => 'คุณไม่มีสิทธิ์จัดการข้อมูลของรายวิชานี้']);
        return false;
    }
}
=======
        $userId = $this->currentUserIdForCourseAccess();
        if ($userId === null) {
            $this->json(401, null, [
                'code'    => 'UNAUTHORIZED',
                'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน',
            ]);
            return false;
        }

        if ($this->model->userTeachesCourse($userId, $courseId)) {
            return true;
        }

        $this->json(403, null, [
            'code'    => 'FORBIDDEN',
            'message' => 'คุณไม่มีสิทธิ์จัดการข้อมูลของรายวิชานี้',
        ]);
        return false;
    }
}
>>>>>>> 59d2a2d880b547c2fd2e17000f38ab60d9e5a8f9
