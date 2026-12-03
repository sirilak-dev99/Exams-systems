<?php

declare(strict_types=1);

final class AdminAnnouncementController extends Controller
{
    private AdminAnnouncementModel $model;

    public function __construct()
    {
        $this->model = new AdminAnnouncementModel();
    }

    // GET /api/admin/announcements
    public function index(): void
    {
        $this->requireAnnouncementAdminAccess();

        $targetRole = null;
        if (isset($_GET['target_role']) && trim((string)$_GET['target_role']) !== '') {
            $targetRole = strtolower(trim((string)$_GET['target_role']));
            if (!in_array($targetRole, AdminAnnouncementModel::ALLOWED_TARGET_ROLES, true)) {
                $this->json(422, null, [
                    'code'    => 'INVALID_TARGET_ROLE',
                    'message' => 'target_role ต้องเป็น student, teacher, all หรือ admin',
                ]);
                return;
            }
        }

        $search = isset($_GET['q']) ? trim((string)$_GET['q']) : null;
        $limit  = isset($_GET['limit']) && is_numeric($_GET['limit']) ? (int)$_GET['limit'] : 50;
        $offset = isset($_GET['offset']) && is_numeric($_GET['offset']) ? (int)$_GET['offset'] : 0;

        $items = $this->model->listAll($targetRole, $search, $limit, $offset);

        $this->json(200, ['announcements' => $items], null);
    }

    // GET /api/admin/announcements/{id}
    public function show(int|string $id): void
    {
        $this->requireAnnouncementAdminAccess();

        $announcementId = $this->parsePositiveId($id);
        if ($announcementId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสประกาศต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $item = $this->model->findById($announcementId);
        if (!$item) {
            $this->json(404, null, ['code' => 'ANNOUNCEMENT_NOT_FOUND', 'message' => 'ไม่พบข้อมูลข่าวประกาศที่ระบุ']);
            return;
        }

        $this->json(200, ['announcement' => $item], null);
    }

    // POST /api/admin/announcements
    public function store(): void
    {
        $this->requireAnnouncementAdminAccess();
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $input      = $this->readInput();
        $title      = trim((string)($input['title'] ?? ''));
        $content    = trim((string)($input['content'] ?? ''));
        $targetRole = isset($input['target_role']) && trim((string)$input['target_role']) !== ''
            ? strtolower(trim((string)$input['target_role']))
            : 'all';

        if ($title === '' || mb_strlen($title) > 255) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุหัวข้อประกาศ (1-255 ตัวอักษร)']);
            return;
        }

        if ($content === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุเนื้อหาประกาศ']);
            return;
        }

        if (!in_array($targetRole, AdminAnnouncementModel::ALLOWED_TARGET_ROLES, true)) {
            $this->json(422, null, ['code' => 'INVALID_TARGET_ROLE', 'message' => 'target_role ต้องเป็น student, teacher, all หรือ admin']);
            return;
        }

        $parsedAttachments = $this->parseAttachments($input['attachments'] ?? []);
        if (isset($parsedAttachments['error'])) {
            [$status, $code, $message] = $parsedAttachments['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $newId = $this->model->createAnnouncement([
            'title'       => $title,
            'content'     => $content,
            'target_role' => $targetRole,
            'created_by'  => $actorId,
        ], $parsedAttachments['items']);

        $this->json(201, ['announcement' => $this->model->findById($newId)], null);
    }

    // POST /api/admin/announcements/{id} (รองรับ _method=DELETE)
    public function update(int|string $id): void
    {
        $this->requireAnnouncementAdminAccess();
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $announcementId = $this->parsePositiveId($id);
        if ($announcementId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสประกาศต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input  = $this->readInput();
        $method = strtoupper(trim((string)($input['_method'] ?? ($_SERVER['REQUEST_METHOD'] ?? 'POST'))));
        if ($method === 'DELETE') {
            $this->destroy($announcementId);
            return;
        }

        $existing = $this->model->findById($announcementId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'ANNOUNCEMENT_NOT_FOUND', 'message' => 'ไม่พบข้อมูลข่าวประกาศที่ระบุ']);
            return;
        }

        $title      = array_key_exists('title', $input) ? trim((string)$input['title']) : (string)$existing['title'];
        $content    = array_key_exists('content', $input) ? trim((string)$input['content']) : (string)$existing['content'];
        $targetRole = array_key_exists('target_role', $input)
            ? (trim((string)$input['target_role']) !== '' ? strtolower(trim((string)$input['target_role'])) : 'all')
            : (string)$existing['target_role'];

        if ($title === '' || mb_strlen($title) > 255) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'หัวข้อประกาศต้องมีความยาว 1-255 ตัวอักษร']);
            return;
        }

        if ($content === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'เนื้อหาประกาศต้องไม่เป็นค่าว่าง']);
            return;
        }

        if (!in_array($targetRole, AdminAnnouncementModel::ALLOWED_TARGET_ROLES, true)) {
            $this->json(422, null, ['code' => 'INVALID_TARGET_ROLE', 'message' => 'target_role ต้องเป็น student, teacher, all หรือ admin']);
            return;
        }

        $attachments = null;
        if (array_key_exists('attachments', $input)) {
            $parsedAttachments = $this->parseAttachments($input['attachments']);
            if (isset($parsedAttachments['error'])) {
                [$status, $code, $message] = $parsedAttachments['error'];
                $this->json($status, null, ['code' => $code, 'message' => $message]);
                return;
            }
            $attachments = $parsedAttachments['items'];
        }

        $result = $this->model->updateAnnouncement($announcementId, [
            'title'       => $title,
            'content'     => $content,
            'target_role' => $targetRole,
        ], $attachments);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /api/admin/announcements/{id}/delete
    public function destroy(int|string $id): void
    {
        $this->requireAnnouncementAdminAccess();
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $announcementId = $this->parsePositiveId($id);
        if ($announcementId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสประกาศต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $result = $this->model->deleteAnnouncement($announcementId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    private function parseAttachments(mixed $raw): array
    {
        if (!is_array($raw)) {
            return ['error' => [422, 'VALIDATION_ERROR', 'attachments ต้องเป็นอาร์เรย์']];
        }

        $items = [];
        foreach ($raw as $idx => $entry) {
            if (!is_array($entry)) {
                return ['error' => [422, 'VALIDATION_ERROR', "รูปแบบไฟล์แนบลำดับที่ " . ($idx + 1) . " ไม่ถูกต้อง"]];
            }

            $fileName = trim((string)($entry['file_name'] ?? ''));
            $fileUrl  = trim((string)($entry['file_url'] ?? ''));

            if ($fileName === '' || mb_strlen($fileName) > 255) {
                return ['error' => [422, 'VALIDATION_ERROR', 'file_name ของไฟล์แนบต้องมีความยาว 1-255 ตัวอักษร']];
            }

            if ($fileUrl === '' || !$this->isValidFileUrl($fileUrl)) {
                return ['error' => [422, 'INVALID_FILE_URL', 'file_url ต้องเป็น URL (http/https) หรือ path ภายในระบบที่ปลอดภัย (ไม่เกิน 255 ตัวอักษร)']];
            }

            $items[] = [
                'file_name' => $fileName,
                'file_url'  => $fileUrl,
            ];
        }

        return ['items' => $items];
    }

    private function isValidFileUrl(string $url): bool
    {
        if (mb_strlen($url) > 255) {
            return false;
        }

        if (str_starts_with($url, '/')) {
            return !str_starts_with($url, '//') && !str_contains($url, '..');
        }

        if (filter_var($url, FILTER_VALIDATE_URL) === false) {
            return false;
        }

        $scheme = strtolower((string)parse_url($url, PHP_URL_SCHEME));
        return in_array($scheme, ['http', 'https'], true);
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
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'data'  => $data,
            'error' => $error,
        ], JSON_UNESCAPED_UNICODE);
    }

    private function requireAnnouncementAdminAccess(): void
    {
        Security::startSession();
        $roles = $_SESSION['user_roles'] ?? [];
        if (!is_array($roles) || $roles === []) {
            $roles = isset($_SESSION['role']) ? [(string)$_SESSION['role']] : [];
        }

        if (array_intersect(['admin', 'super_admin', 'academic_staff'], $roles) !== []) {
            return;
        }

        Security::requirePermission('system.settings');
    }
}
