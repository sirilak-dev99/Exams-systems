<?php

declare(strict_types=1);

final class AdminUserRoleController extends Controller
{
    private AdminUserRoleModel $model;
    private AuditLogModel $auditModel;

    public function __construct()
    {
        $this->model = new AdminUserRoleModel();
        $this->auditModel = new AuditLogModel();
    }

    // GET /api/admin/users
    public function userIndex(): void
    {
        Security::requirePermission('user.manage');

        $search   = isset($_GET['q']) ? trim((string)$_GET['q']) : null;
        $roleName = isset($_GET['role']) && trim((string)$_GET['role']) !== '' ? trim((string)$_GET['role']) : null;

        $active = null;
        if (isset($_GET['active']) && $_GET['active'] !== '') {
            $rawActive = strtolower(trim((string)$_GET['active']));
            if (in_array($rawActive, ['1', 'true'], true)) {
                $active = 1;
            } elseif (in_array($rawActive, ['0', 'false'], true)) {
                $active = 0;
            } else {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'active ต้องเป็น 0 หรือ 1']);
                return;
            }
        }

        $limit  = isset($_GET['limit']) && is_numeric($_GET['limit']) ? max(1, min(200, (int)$_GET['limit'])) : 50;
        $offset = isset($_GET['offset']) && is_numeric($_GET['offset']) ? max(0, (int)$_GET['offset']) : 0;

        $users = $this->model->listUsers($search, $roleName, $active, $limit, $offset);

        $this->json(200, ['users' => $users], null);
    }

    // POST /api/admin/users
    public function userStore(): void
    {
        Security::requirePermission('user.manage');
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $input       = $this->readInput();
        $email       = strtolower(trim((string)($input['email'] ?? '')));
        $displayName = trim((string)($input['display_name'] ?? ''));
        $password    = (string)($input['password'] ?? '');
        $studentCode = isset($input['student_code']) && trim((string)$input['student_code']) !== ''
            ? trim((string)$input['student_code'])
            : null;
        $active      = array_key_exists('active', $input) ? (bool)$input['active'] : true;

        if ($email === '' || mb_strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รูปแบบอีเมลไม่ถูกต้อง']);
            return;
        }

        if ($displayName === '' || mb_strlen($displayName) > 100) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุชื่อแสดงผล (1-100 ตัวอักษร)']);
            return;
        }

        if (strlen($password) < 6) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร']);
            return;
        }

        if ($studentCode !== null && !preg_match('/^[0-9]{8}$/', $studentCode)) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รหัสนิสิตต้องเป็นตัวเลข 8 หลัก']);
            return;
        }

        $roleIds = $this->parseIdArray($input['role_ids'] ?? []);
        if ($roleIds === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'role_ids ต้องเป็นอาร์เรย์ของจำนวนเต็มบวก']);
            return;
        }

        $result = $this->model->createUser([
            'email'        => $email,
            'student_code' => $studentCode,
            'display_name' => $displayName,
            'password'     => $password,
            'active'       => $active,
        ], $roleIds);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $createdUserId = $result['data']['user']['id_users']
            ?? $result['data']['id_users']
            ?? null;

        $this->auditModel->record(
            $actorId,
            'CREATE_USER',
            'users',
            $createdUserId !== null ? (int)$createdUserId : null,
            null,
            [
                'email'        => $email,
                'student_code' => $studentCode,
                'display_name' => $displayName,
                'active'       => $active ? 1 : 0,
                'role_ids'     => $roleIds,
            ],
            'สร้างบัญชีผู้ใช้งานใหม่ในระบบ',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(201, $result['data'], null);
    }

    // POST /api/admin/users/{id}
    public function userUpdate(int|string $id): void
    {
        Security::requirePermission('user.manage');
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

        $existing = $this->model->findUserById($userId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'USER_NOT_FOUND', 'message' => 'ไม่พบข้อมูลผู้ใช้งาน']);
            return;
        }

        $input       = $this->readInput();
        $email       = array_key_exists('email', $input) ? strtolower(trim((string)$input['email'])) : $existing['email'];
        $displayName = array_key_exists('display_name', $input) ? trim((string)$input['display_name']) : $existing['display_name'];
        $studentCode = array_key_exists('student_code', $input)
            ? (trim((string)$input['student_code']) !== '' ? trim((string)$input['student_code']) : null)
            : $existing['student_code'];
        $active      = array_key_exists('active', $input) ? (bool)$input['active'] : $existing['active'];
        $password    = array_key_exists('password', $input) && (string)$input['password'] !== ''
            ? (string)$input['password']
            : null;

        if ($email === '' || mb_strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รูปแบบอีเมลไม่ถูกต้อง']);
            return;
        }

        if ($displayName === '' || mb_strlen($displayName) > 100) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'ชื่อแสดงผลต้องมีความยาว 1-100 ตัวอักษร']);
            return;
        }

        if ($studentCode !== null && !preg_match('/^[0-9]{8}$/', $studentCode)) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รหัสนิสิตต้องเป็นตัวเลข 8 หลัก']);
            return;
        }

        if ($password !== null && strlen($password) < 6) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร']);
            return;
        }

        $result = $this->model->updateUser($userId, [
            'email'        => $email,
            'student_code' => $studentCode,
            'display_name' => $displayName,
            'active'       => $active,
            'password'     => $password,
        ], $actorId);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /api/admin/users/{id}/toggle-active
    public function userToggleActive(int|string $id): void
    {
        Security::requirePermission('user.manage');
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

        $result = $this->model->toggleUserActive($userId, $actorId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /api/admin/users/{id}/delete
    public function userDestroy(int|string $id): void
    {
        Security::requirePermission('user.manage');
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

        $result = $this->model->softDeleteUser($userId, $actorId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /api/admin/users/{id}/roles
    public function syncUserRoles(int|string $id): void
    {
        Security::requirePermission('user.manage');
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

        $input = $this->readInput();
        $roleIds = $this->parseIdArray($input['role_ids'] ?? null);
        if ($roleIds === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ role_ids เป็นอาร์เรย์ของจำนวนเต็มบวก']);
            return;
        }

        if ($userId === $actorId && $roleIds === []) {
            $this->json(422, null, [
                'code'    => 'SELF_ROLE_LOCKOUT',
                'message' => 'ไม่สามารถล้างบทบาททั้งหมดของบัญชีตนเองได้',
            ]);
            return;
        }

        $result = $this->model->syncUserRoles($userId, $roleIds, $actorId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // GET /api/admin/roles
    public function roleIndex(): void
    {
        Security::requirePermission('user.manage');

        $this->json(200, [
            'roles' => $this->model->listRolesWithPermissions(),
        ], null);
    }

    // GET /api/admin/permissions
    public function permissionIndex(): void
    {
        Security::requirePermission('user.manage');

        $this->json(200, [
            'permissions' => $this->model->listPermissions(),
        ], null);
    }

    // POST /api/admin/roles/{id}/permissions
    public function syncRolePermissions(int|string $id): void
    {
        Security::requirePermission('user.manage');
        $this->verifyCsrfIfWeb();

        $roleId = $this->parsePositiveId($id);
        if ($roleId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสบทบาทต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input = $this->readInput();
        $permissionIds = $this->parseIdArray($input['permission_ids'] ?? null);
        if ($permissionIds === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ permission_ids เป็นอาร์เรย์ของจำนวนเต็มบวก']);
            return;
        }
        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $result = $this->model->syncRolePermissions($roleId, $permissionIds);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }
        $this->auditModel->record(
            $actorId,
            'SYNC_ROLE_PERMISSIONS',
            'roles',
            $roleId,
            null,
            [
                'roles_id'       => $roleId,
                'permission_ids' => $permissionIds,
            ],
            'ปรับปรุงรายการสิทธิ์ของบทบาท',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(200, $result['data'], null);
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
