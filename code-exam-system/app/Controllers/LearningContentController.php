<?php

declare(strict_types=1);

final class LearningContentController extends Controller
{
    private LearningContentModel $model;

    public function __construct()
    {
        $this->model = new LearningContentModel();
    }

    // GET /courses/{id}/learning-contents
    public function index(int|string $id): void
    {
        Security::requirePermission('course.view');

        $courseId = $this->parsePositiveId($id);
        if ($courseId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรายวิชาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        if (!$this->model->activeCourseExists($courseId)) {
            $this->json(404, null, ['code' => 'COURSE_NOT_FOUND', 'message' => 'ไม่พบรายวิชาที่ระบุ']);
            return;
        }

        $this->json(200, [
            'courses_id'        => $courseId,
            'learning_contents' => $this->model->getByCourse($courseId),
        ], null);
    }

    // GET /files/learning-contents/{filename}
    public function serveFile(string $filename): void
    {
        Security::requireLogin();

        $safeName = basename($filename);
        if ($safeName === '' || $safeName !== $filename || str_contains($safeName, '..')) {
            http_response_code(400);
            echo 'Invalid filename';
            return;
        }

        $filePath = dirname(__DIR__, 2) . '/public/uploads/learning-contents/' . $safeName;
        if (!is_file($filePath) || !is_readable($filePath)) {
            http_response_code(404);
            echo 'File not found';
            return;
        }

        $mime = mime_content_type($filePath) ?: 'application/octet-stream';
        header('Content-Type: ' . $mime);
        header('Content-Length: ' . (string)filesize($filePath));
        header('Content-Disposition: inline; filename="' . $safeName . '"');
        header('Cache-Control: private, max-age=3600');
        readfile($filePath);
    }

    // GET /learning-contents/{id}
    public function show(int|string $id): void
    {
        Security::requirePermission('course.view');

        $contentId = $this->parsePositiveId($id);
        if ($contentId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสเนื้อหาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $item = $this->model->findById($contentId);
        if (!$item) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลเนื้อหาการเรียน']);
            return;
        }

        $this->json(200, ['learning_content' => $item], null);
    }

    // POST /courses/{id}/learning-contents
    public function store(int|string $id): void
    {
        $this->verifyCsrfIfWeb();

        $courseId = $this->parsePositiveId($id);
        if ($courseId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรายวิชาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        if (!$this->canManageCourseContent($courseId)) { return; }

        if (!$this->model->activeCourseExists($courseId)) {
            $this->json(404, null, ['code' => 'COURSE_NOT_FOUND', 'message' => 'ไม่พบรายวิชาที่ระบุ']);
            return;
        }

        $input       = $this->readInput();
        $title       = trim((string)($input['title'] ?? ''));
        $contentType = trim((string)($input['content_type'] ?? 'text'));
        $contentBody = array_key_exists('content_body', $input) && $input['content_body'] !== null
            ? (string)$input['content_body']
            : null;
        $sourceUrl   = isset($input['source_url']) && trim((string)$input['source_url']) !== ''
            ? trim((string)$input['source_url'])
            : null;
        $description = isset($input['description']) && trim((string)$input['description']) !== ''
            ? trim((string)$input['description'])
            : null;
        $status      = trim((string)($input['status'] ?? 'draft'));

        if ($title === '' || mb_strlen($title) > 255) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุชื่อเนื้อหา (1-255 ตัวอักษร)']);
            return;
        }

        if (!in_array($contentType, LearningContentModel::ALLOWED_TYPES, true)) {
            $this->json(422, null, ['code' => 'INVALID_CONTENT_TYPE', 'message' => 'content_type ไม่ถูกต้อง']);
            return;
        }

        if (!in_array($status, LearningContentModel::ALLOWED_STATUSES, true)) {
            $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'status ไม่ถูกต้อง']);
            return;
        }

        $mainIds = $this->parseIdArray($input['main_concept_ids'] ?? []);
        $subIds  = $this->parseIdArray($input['sub_concept_ids'] ?? []);
        if ($mainIds === null || $subIds === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'main_concept_ids และ sub_concept_ids ต้องเป็นอาร์เรย์ของจำนวนเต็มบวก']);
            return;
        }

        $invalidMain = $this->model->findInvalidMainConceptIds($courseId, $mainIds);
        if ($invalidMain !== []) {
            $this->json(422, null, [
                'code'    => 'CONCEPT_COURSE_MISMATCH',
                'message' => 'พบ main_concepts_id ที่ไม่มีอยู่หรือไม่ได้อยู่ในรายวิชานี้: ' . implode(',', $invalidMain),
            ]);
            return;
        }

        $invalidSub = $this->model->findInvalidSubConceptIds($courseId, $subIds, $mainIds);
        if ($invalidSub !== []) {
            $this->json(422, null, [
                'code'    => 'CONCEPT_COURSE_MISMATCH',
                'message' => 'พบ sub_concepts_id ที่ไม่อยู่ในรายวิชาเดียวกันหรือไม่ได้อยู่ใต้ main_concept ที่เลือก: ' . implode(',', $invalidSub),
            ]);
            return;
        }

        if ($sourceUrl !== null && !$this->isValidSourceUrl($sourceUrl)) {
            $this->json(422, null, [
                'code'    => 'INVALID_SOURCE_URL',
                'message' => 'source_url ต้องเป็น URL ที่ขึ้นต้นด้วย http://, https:// หรือ path ภายในระบบที่ถูกต้อง',
            ]);
            return;
        }

        $newId = $this->model->createWithConcepts([
            'courses_id'   => $courseId,
            'title'        => $title,
            'content_type' => $contentType,
            'content_body' => $contentBody,
            'source_url'   => $sourceUrl,
            'description'  => $description,
            'status'       => $status,
        ], $mainIds, $subIds);

        $this->json(201, ['learning_content' => $this->model->findById($newId)], null);
    }

    // POST /learning-contents/{id} (รองรับ _method=DELETE)
    public function update(int|string $id): void
    {
        $this->verifyCsrfIfWeb();

        $contentId = $this->parsePositiveId($id);
        if ($contentId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสเนื้อหาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input  = $this->readInput();
        $method = strtoupper(trim((string)($input['_method'] ?? ($_SERVER['REQUEST_METHOD'] ?? 'POST'))));
        if ($method === 'DELETE') {
            $this->destroy($contentId);
            return;
        }

        $existing = $this->model->findById($contentId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลเนื้อหาการเรียน']);
            return;
        }
        if (!$this->canManageCourseContent((int)$existing['courses_id'])) { return; }

        $courseId    = (int)$existing['courses_id'];
        $title       = array_key_exists('title', $input) ? trim((string)$input['title']) : (string)$existing['title'];
        $contentType = trim((string)($input['content_type'] ?? $existing['content_type']));
        $contentBody = array_key_exists('content_body', $input)
            ? ($input['content_body'] !== null ? (string)$input['content_body'] : null)
            : $existing['content_body'];
        $sourceUrl   = array_key_exists('source_url', $input)
            ? (trim((string)$input['source_url']) !== '' ? trim((string)$input['source_url']) : null)
            : $existing['source_url'];
        $description = array_key_exists('description', $input)
            ? (trim((string)$input['description']) !== '' ? trim((string)$input['description']) : null)
            : $existing['description'];
        $status      = trim((string)($input['status'] ?? $existing['status']));

        if ($title === '' || mb_strlen($title) > 255) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'ชื่อเนื้อหาต้องมีความยาว 1-255 ตัวอักษร']);
            return;
        }

        if (!in_array($contentType, LearningContentModel::ALLOWED_TYPES, true)) {
            $this->json(422, null, ['code' => 'INVALID_CONTENT_TYPE', 'message' => 'content_type ไม่ถูกต้อง']);
            return;
        }

        if (!in_array($status, LearningContentModel::ALLOWED_STATUSES, true)) {
            $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'status ไม่ถูกต้อง']);
            return;
        }

        $mainIds = array_key_exists('main_concept_ids', $input)
            ? $this->parseIdArray($input['main_concept_ids'])
            : null;
        $subIds = array_key_exists('sub_concept_ids', $input)
            ? $this->parseIdArray($input['sub_concept_ids'])
            : null;

        if ((array_key_exists('main_concept_ids', $input) && $mainIds === null)
            || (array_key_exists('sub_concept_ids', $input) && $subIds === null)
        ) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รูปแบบ main_concept_ids หรือ sub_concept_ids ไม่ถูกต้อง']);
            return;
        }

        if ($mainIds !== null) {
            $invalidMain = $this->model->findInvalidMainConceptIds($courseId, $mainIds);
            if ($invalidMain !== []) {
                $this->json(422, null, ['code' => 'CONCEPT_COURSE_MISMATCH', 'message' => 'main_concepts_id บางรายการไม่ได้อยู่ในรายวิชานี้']);
                return;
            }
        }


        if ($sourceUrl !== null && !$this->isValidSourceUrl($sourceUrl)) {
            $this->json(422, null, [
                'code'    => 'INVALID_SOURCE_URL',
                'message' => 'source_url ต้องเป็น URL ที่ขึ้นต้นด้วย http://, https:// หรือ path ภายในระบบที่ถูกต้อง',
            ]);
            return;
        }

        if ($subIds !== null) {
            $checkMain = $mainIds ?? $existing['main_concept_ids'];
            $invalidSub = $this->model->findInvalidSubConceptIds($courseId, $subIds, $checkMain);
            if ($invalidSub !== []) {
                $this->json(422, null, ['code' => 'CONCEPT_COURSE_MISMATCH', 'message' => 'sub_concepts_id บางรายการไม่อยู่ในรายวิชาหรือแนวคิดหลักเดียวกัน']);
                return;
            }
        } elseif ($mainIds !== null && $existing['sub_concept_ids'] !== []) {
            $invalidExistingSub = $this->model->findInvalidSubConceptIds($courseId, $existing['sub_concept_ids'], $mainIds);
            if ($invalidExistingSub !== []) {
                $this->json(422, null, ['code' => 'CONCEPT_COURSE_MISMATCH', 'message' => 'ไม่สามารถเปลี่ยน main_concept_ids ได้เนื่องจากมี sub_concept เดิมที่ไม่อยู่ใต้แนวคิดหลักใหม่']);
                return;
            }
        }

        $this->model->updateWithConcepts($contentId, $courseId, [
            'title'        => $title,
            'content_type' => $contentType,
            'content_body' => $contentBody,
            'source_url'   => $sourceUrl,
            'description'  => $description,
            'status'       => $status,
        ], $mainIds, $subIds);

        $this->json(200, ['learning_content' => $this->model->findById($contentId)], null);
    }

    // POST /learning-contents/{id}/upload
    public function uploadFile(int|string $id): void
    {
        $this->verifyCsrfIfWeb();

        $contentId = $this->parsePositiveId($id);
        if ($contentId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสเนื้อหาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $existing = $this->model->findById($contentId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลเนื้อหาการเรียน']);
            return;
        }

        if (!$this->canManageCourseContent((int)$existing['courses_id'])) {
            return;
        }

        if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
            $this->json(422, null, ['code' => 'FILE_REQUIRED', 'message' => 'กรุณาแนบไฟล์ในฟิลด์ file']);
            return;
        }

        $file = $_FILES['file'];
        if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            $this->json(422, null, ['code' => 'UPLOAD_ERROR', 'message' => 'อัปโหลดไฟล์ไม่สำเร็จ (error code: ' . ($file['error'] ?? -1) . ')']);
            return;
        }

        $maxBytes = 50 * 1024 * 1024; // 50 MB
        $size = (int)($file['size'] ?? 0);
        if ($size <= 0 || $size > $maxBytes) {
            $this->json(422, null, ['code' => 'INVALID_FILE_SIZE', 'message' => 'ขนาดไฟล์ต้องมากกว่า 0 และไม่เกิน 50 MB']);
            return;
        }

        $originalName = basename((string)($file['name'] ?? 'upload'));
        $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
        $allowedExt = [
            'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx',
            'jpg', 'jpeg', 'png', 'webp', 'gif',
            'mp4', 'webm', 'mov',
        ];
        if ($ext === '' || !in_array($ext, $allowedExt, true)) {
            $this->json(422, null, ['code' => 'INVALID_FILE_TYPE', 'message' => 'ชนิดไฟล์ไม่รองรับ']);
            return;
        }

        $uploadDir = dirname(__DIR__, 2) . '/public/uploads/learning-contents';
        if (!is_dir($uploadDir) && !mkdir($uploadDir, 0775, true) && !is_dir($uploadDir)) {
            $this->json(500, null, ['code' => 'UPLOAD_DIR_ERROR', 'message' => 'ไม่สามารถสร้างโฟลเดอร์เก็บไฟล์ได้']);
            return;
        }

        $storedName = 'lc_' . $contentId . '_' . date('YmdHis') . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
        $targetPath = $uploadDir . '/' . $storedName;

        if (!move_uploaded_file((string)$file['tmp_name'], $targetPath)) {
            $this->json(500, null, ['code' => 'MOVE_FILE_FAILED', 'message' => 'บันทึกไฟล์ลงเซิร์ฟเวอร์ไม่สำเร็จ']);
            return;
        }

        $oldSourceUrl = is_string($existing['source_url'] ?? null) ? $existing['source_url'] : null;
        $fileUrl = '/uploads/learning-contents/' . $storedName;

        $this->model->updateSourceUrl($contentId, $fileUrl);
        $this->deleteManagedUploadIfExists($oldSourceUrl);

        $this->json(201, [
            'file_name' => $originalName,
            'file_url'  => $fileUrl,
            'file_type' => $ext,
            'size'      => $size,
        ], null);
    }

    // POST /learning-contents/{id}/delete
    public function destroy(int|string $id): void
    {
        $this->verifyCsrfIfWeb();

        $contentId = $this->parsePositiveId($id);
        if ($contentId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสเนื้อหาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $item = $this->model->findById($contentId);
        if (!$item) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลเนื้อหาการเรียน']);
            return;
        }

        if (!$this->canManageCourseContent((int)$item['courses_id'])) {
            return;
        }

        $oldSourceUrl = is_string($item['source_url'] ?? null) ? $item['source_url'] : null;

        $this->model->deleteContent($contentId);
        $this->deleteManagedUploadIfExists($oldSourceUrl);

        $this->json(200, ['deleted_id' => $contentId], null);
    }

    private function deleteManagedUploadIfExists(?string $sourceUrl): void
    {
        if ($sourceUrl === null || $sourceUrl === '') {
            return;
        }

        $path = (string)(parse_url($sourceUrl, PHP_URL_PATH) ?? '');
        $prefix = '/uploads/learning-contents/';
        if (!str_starts_with($path, $prefix)) {
            return;
        }

        $fileName = basename($path);
        if ($fileName === '' || $fileName === '.' || $fileName === '..') {
            return;
        }

        $baseDir = realpath(dirname(__DIR__, 2) . '/public/uploads/learning-contents');
        if ($baseDir === false) {
            return;
        }

        $fullPath = realpath($baseDir . DIRECTORY_SEPARATOR . $fileName);
        if ($fullPath === false) {
            return;
        }

        if (str_starts_with($fullPath, $baseDir . DIRECTORY_SEPARATOR) && is_file($fullPath)) {
            @unlink($fullPath);
        }
    }

    private function isValidSourceUrl(string $url): bool
    {
        if (mb_strlen($url) > 2048) {
            return false;
        }

        // อนุญาต relative path ภายในระบบที่ปลอดภัย (ห้ามมี .. หรือ //)
        if (str_starts_with($url, '/')) {
            return !str_starts_with($url, '//') && !str_contains($url, '..');
        }

        if (filter_var($url, FILTER_VALIDATE_URL) === false) {
            return false;
        }

        $scheme = strtolower((string)parse_url($url, PHP_URL_SCHEME));
        return in_array($scheme, ['http', 'https'], true);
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

    private function currentUserIdForCourseAccess(): ?int
    {
        Security::startSession();
        $user = Security::currentUser();
        $uid = $_SESSION['user_id'] ?? $_SESSION['id_users'] ?? ($user['id_users'] ?? null);

        return ($uid !== null && (int)$uid > 0) ? (int)$uid : null;
    }

    private function canManageCourseContent(int $courseId): bool
    {
        if (Security::hasPermission('course.manage')) {
            return true;
        }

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
