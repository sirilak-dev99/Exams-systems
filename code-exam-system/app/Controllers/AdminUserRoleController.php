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
        if (!$this->requireUserReadAccess()) {
            return;
        }

        $search     = isset($_GET['q']) ? trim((string)$_GET['q']) : null;
        $roleName   = isset($_GET['role']) && trim((string)$_GET['role']) !== '' ? trim((string)$_GET['role']) : null;
        $department = isset($_GET['department']) && trim((string)$_GET['department']) !== ''
            ? trim((string)$_GET['department'])
            : null;
        $sort       = isset($_GET['sort']) ? trim((string)$_GET['sort']) : 'newest';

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

        $perPage = isset($_GET['per_page']) && is_numeric($_GET['per_page'])
            ? max(1, min(200, (int)$_GET['per_page']))
            : (isset($_GET['limit']) && is_numeric($_GET['limit']) ? max(1, min(200, (int)$_GET['limit'])) : 50);

        $page = isset($_GET['page']) && is_numeric($_GET['page'])
            ? max(1, (int)$_GET['page'])
            : 1;

        $offset = isset($_GET['offset']) && is_numeric($_GET['offset']) && !isset($_GET['page'])
            ? max(0, (int)$_GET['offset'])
            : ($page - 1) * $perPage;

        $users = $this->model->listUsers($search, $roleName, $active, $perPage, $offset, $department, $sort);
        $total = $this->model->countUsers($search, $roleName, $active, $department);

        $this->json(200, [
            'users'    => $users,
            'total'    => $total,
            'page'     => $page,
            'per_page' => $perPage,
        ], null);
    }

    // POST /api/admin/users
    public function userStore(): void
    {
        $isAdmin = Security::hasAnyRole(['admin', 'super_admin']);
        $isStaff = Security::hasAnyRole(['academic_staff']);
        if (!$isAdmin && !$isStaff) {
            Security::requirePermission('user.manage');
            $this->json(403, null, ['code' => 'FORBIDDEN', 'message' => 'อนุญาตเฉพาะผู้ดูแลระบบหรือฝ่ายวิชาการ']);
            return;
        }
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
        $staffCode = isset($input['staff_code']) && trim((string)$input['staff_code']) !== ''
            ? trim((string)$input['staff_code'])
            : null;
        $academicTitle = isset($input['academic_title']) && trim((string)$input['academic_title']) !== ''
            ? trim((string)$input['academic_title'])
            : null;
        $department = isset($input['department']) && trim((string)$input['department']) !== ''
            ? trim((string)$input['department'])
            : null;

        $tempPassword = null;
        if ($password === '') {
            $tempPassword = bin2hex(random_bytes(5)); // สุ่ม 10 ตัวอักษร
            $password = $tempPassword;
        }

        if ($email === '' || mb_strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รูปแบบอีเมลไม่ถูกต้อง']);
            return;
        }

        $existingId = $this->model->findUserIdByEmail($email);
        if ($existingId !== null) {
            $this->json(409, ['existing_user_id' => $existingId], [
                'code'    => 'DUPLICATE_EMAIL',
                'message' => 'อีเมลนี้มีบัญชีอยู่ในระบบแล้ว',
            ]);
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
        if (!$isAdmin && $isStaff) {
            $teacherRoleId = $this->model->getRoleIdByName('teacher');
            if ($teacherRoleId === null) {
                $this->json(500, null, ['code' => 'ROLE_NOT_FOUND', 'message' => 'ไม่พบบทบาท teacher ในระบบ']);
                return;
            }
            if ($roleIds === []) {
                $roleIds = [$teacherRoleId];
            } elseif ($roleIds !== [$teacherRoleId]) {
                $this->json(403, null, [
                    'code'    => 'FORBIDDEN_ROLE',
                    'message' => 'ฝ่ายวิชาการสามารถสร้างบัญชีได้เฉพาะบทบาท teacher เท่านั้น',
                ]);
                return;
            }
        }

        $result = $this->model->createUser([
            'email'          => $email,
            'student_code'   => $studentCode,
            'staff_code'     => $staffCode,
            'display_name'   => $displayName,
            'academic_title' => $academicTitle,
            'department'     => $department,
            'password'       => $password,
            'active'         => $active,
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
                'email'          => $email,
                'student_code'   => $studentCode,
                'staff_code'     => $staffCode,
                'display_name'   => $displayName,
                'academic_title' => $academicTitle,
                'department'     => $department,
                'active'         => $active ? 1 : 0,
                'role_ids'       => $roleIds,
            ],
            'สร้างบัญชีผู้ใช้งานใหม่ในระบบ',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $payload = $result['data'];
        if ($tempPassword !== null) {
            $payload['temporary_password'] = $tempPassword;
        }
        $this->json(201, $payload, null);
    }

    // POST /api/admin/users/{id}
    public function userUpdate(int|string $id): void
    {
        $isAdmin = Security::hasAnyRole(['admin', 'super_admin']);
        $isStaff = Security::hasAnyRole(['academic_staff']);
        if (!$isAdmin && !$isStaff) {
            Security::requirePermission('user.manage');
            $this->json(403, null, ['code' => 'FORBIDDEN', 'message' => 'อนุญาตเฉพาะผู้ดูแลระบบหรือฝ่ายวิชาการ']);
            return;
        }
        $this->verifyCsrfIfWeb();

        $actorId =$this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $userId = $this->parsePositiveId($id);
        if ($userId === null) {$this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสผู้ใช้ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $existing = $this->model->findUserById($userId);
        if (!$existing) {$this->json(404, null, ['code' => 'USER_NOT_FOUND', 'message' => 'ไม่พบข้อมูลผู้ใช้งาน']);
            return;
        }

        if (!$isAdmin && $isStaff && !$this->isTeacherOnly($existing)) {
            $this->json(403, null, [
                'code'    => 'FORBIDDEN',
                'message' => 'ฝ่ายวิชาการสามารถแก้ไขหรือปิดใช้งานได้เฉพาะบัญชีอาจารย์เท่านั้น',
            ]);
            return;
        }

        $input       = $this->readInput();
        $email       = array_key_exists('email', $input) ? strtolower(trim((string)$input['email'])) : $existing['email'];
        $displayName = array_key_exists('display_name', $input) ? trim((string)$input['display_name']) : $existing['display_name'];
        $studentCode = array_key_exists('student_code', $input)
            ? (trim((string)$input['student_code']) !== '' ? trim((string)$input['student_code']) : null)
            : $existing['student_code'];
        $active      = array_key_exists('active', $input) ? (bool)$input['active'] : (bool)$existing['active'];
        $password    = array_key_exists('password', $input) && (string)$input['password'] !== ''
            ? (string)$input['password']
            : null;
        $staffCode = array_key_exists('staff_code', $input)
            ? (trim((string)$input['staff_code']) !== '' ? trim((string)$input['staff_code']) : null)
            : ($existing['staff_code'] ?? null);
        $academicTitle = array_key_exists('academic_title', $input)
            ? (trim((string)$input['academic_title']) !== '' ? trim((string)$input['academic_title']) : null)
            : ($existing['academic_title'] ?? null);
        $department = array_key_exists('department', $input)
            ? (trim((string)$input['department']) !== '' ? trim((string)$input['department']) : null)
            : ($existing['department'] ?? null);

        if ($email === '' || mb_strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รูปแบบอีเมลไม่ถูกต้อง']);
            return;
        }

        if ($displayName === '' || mb_strlen($displayName) > 100) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'ชื่อแสดงผลต้องมีความยาว 1-100 ตัวอักษร']);
            return;
        }

        if ($studentCode !== null && !preg_match('/^[0-9]{8}$/', $studentCode)) {$this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รหัสนิสิตต้องเป็นตัวเลข 8 หลัก']);
            return;
        }

        if ($password !== null && strlen($password) < 6) {$this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร']);
            return;
        }

        $oldValues = [
            'email'          => $existing['email'] ?? null,
            'student_code'   => $existing['student_code'] ?? null,
            'staff_code'     => $existing['staff_code'] ?? null,
            'display_name'   => $existing['display_name'] ?? null,
            'academic_title' => $existing['academic_title'] ?? null,
            'department'     => $existing['department'] ?? null,
            'active'         => isset($existing['active']) ? (int)(bool)$existing['active'] : null,
        ];

        $result = $this->model->updateUser($userId, [
            'email'          => $email,
            'student_code'   => $studentCode,
            'staff_code'     => $staffCode,
            'display_name'   => $displayName,
            'academic_title' => $academicTitle,
            'department'     => $department,
            'active'         => $active,
            'password'       => $password,
        ], $actorId);

        

        if (isset($result['error'])) {
            [$status,$code, $message] =$result['error'];
            $this->json($status, null, ['code' => $code, 'message' =>$message]);
            return;
        }

        $this->auditModel->record($actorId,
            'UPDATE_USER',
            'users',
            $userId,$oldValues,
            [
                'email'            => $email,
                'student_code'     => $studentCode,
                'staff_code'       => $staffCode,
                'display_name'     => $displayName,
                'academic_title'   => $academicTitle,
                'department'       => $department,
                'active'           => $active ? 1 : 0,
                'password_changed' => $password !== null,
            ],
            'แก้ไขข้อมูลผู้ใช้งาน',
            $this->clientIp(),$this->clientUserAgent()
        );

        $this->json(200,$result['data'], null);
    }

    // POST /api/admin/users/{id}/toggle-active
    public function userToggleActive(int|string $id): void
    {
        $isAdmin = Security::hasAnyRole(['admin', 'super_admin']);
        $isStaff = Security::hasAnyRole(['academic_staff']);
        if (!$isAdmin && !$isStaff) {
            Security::requirePermission('user.manage');
            $this->json(403, null, ['code' => 'FORBIDDEN', 'message' => 'อนุญาตเฉพาะผู้ดูแลระบบหรือฝ่ายวิชาการ']);
            return;
        }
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

        $before = $this->model->findUserById($userId);
        if (!$before) {
            $this->json(404, null, ['code' => 'USER_NOT_FOUND', 'message' => 'ไม่พบข้อมูลผู้ใช้งาน']);
            return;
        }
        if (!$isAdmin && $isStaff && !$this->isTeacherOnly($before)) {
            $this->json(403, null, [
                'code'    => 'FORBIDDEN',
                'message' => 'ฝ่ายวิชาการสามารถแก้ไขหรือปิดใช้งานได้เฉพาะบัญชีอาจารย์เท่านั้น',
            ]);
            return;
        }

        $result = $this->model->toggleUserActive($userId, $actorId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $after = $this->model->findUserById($userId);

        $this->auditModel->record(
            $actorId,
            'TOGGLE_USER_ACTIVE',
            'users',
            $userId,
            [
                'email'  => $before['email'] ?? null,
                'active' => isset($before['active']) ? (int)(bool)$before['active'] : null,
            ],
            [
                'email'  => $after['email'] ?? ($before['email'] ?? null),
                'active' => isset($after['active']) ? (int)(bool)$after['active'] : null,
            ],
            'เปลี่ยนสถานะเปิด/ปิดบัญชีผู้ใช้งาน',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(200, $result['data'], null);
    }

    // POST /api/admin/users/{id}/delete
    public function userDestroy(int|string $id): void
    {
        Security::requirePermission('user.manage');
        if (!$this->requireAdminRole()) {
            return;
        }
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

        $before = $this->model->findUserById($userId);

        $result = $this->model->softDeleteUser($userId, $actorId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->auditModel->record(
            $actorId,
            'DELETE_USER',
            'users',
            $userId,
            $before ? [
                'email'        => $before['email'] ?? null,
                'student_code' => $before['student_code'] ?? null,
                'display_name' => $before['display_name'] ?? null,
                'active'       => isset($before['active']) ? (int)(bool)$before['active'] : null,
            ] : null,
            [
                'deleted'    => true,
                'deleted_at' => date('Y-m-d H:i:s'),
            ],
            'ลบผู้ใช้งานออกจากระบบ (Soft Delete)',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(200, $result['data'], null);
    }

    // POST /api/admin/users/{id}/roles
    public function syncUserRoles(int|string $id): void
    {
        Security::requirePermission('user.manage');
        if (!$this->requireAdminRole()) {
            return;
        }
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

        $before = $this->model->findUserById($userId);

        $result = $this->model->syncUserRoles($userId, $roleIds, $actorId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $after = $this->model->findUserById($userId);

        $this->auditModel->record(
            $actorId,
            'SYNC_USER_ROLES',
            'users',
            $userId,
            [
                'email'    => $before['email'] ?? null,
                'roles'    => $before['roles'] ?? null,
                'role_ids' => $before['role_ids'] ?? null,
            ],
            [
                'email'    => $after['email'] ?? ($before['email'] ?? null),
                'roles'    => $after['roles'] ?? ($result['data']['roles'] ?? null),
                'role_ids' => $roleIds,
            ],
            'ปรับปรุงบทบาทของผู้ใช้งาน',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(200, $result['data'], null);
    }

    // GET /api/admin/roles
    public function roleIndex(): void
    {
        if (!$this->requireUserReadAccess()) {
            return;
        }

        $this->json(200, [
            'roles' => $this->model->listRolesWithPermissions(),
        ], null);
    }

    /// GET /api/admin/permissions
    public function permissionIndex(): void
    {
        if (!$this->requireUserReadAccess()) {
            return;
        }

        $this->json(200, [
            'permissions' => $this->model->listPermissions(),
        ], null);
    }

    // POST /api/admin/roles/{id}/permissions
    public function syncRolePermissions(int|string $id): void
    {
        Security::requirePermission('user.manage');
        if (!$this->requireAdminRole()) {
            return;
        }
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

    private function requireAdminRole(): bool
    {
        if (!Security::hasAnyRole(['admin', 'super_admin'])) {
            $this->json(403, null, [
                'code'    => 'FORBIDDEN',
                'message' => 'การดำเนินการนี้สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น',
            ]);
            return false;
        }
        return true;
    }

    private function requireUserReadAccess(): bool
    {
        if ($this->requireAuthenticatedUserId() === null) {
            return false;
        }

        if (Security::hasAnyRole(['admin', 'super_admin', 'academic_staff'])) {
            return true;
        }

        $this->json(403, null, [
            'code'    => 'FORBIDDEN',
            'message' => 'คุณไม่มีสิทธิ์ดูข้อมูลผู้ใช้งานและบทบาท',
        ]);
        return false;
    }

    private function isTeacherOnly(array $user): bool
    {
        $roles = $user['roles'] ?? [];
        if ($roles === []) {
            return false;
        }
        $names = array_map(static fn(array $r): string => (string)($r['name'] ?? ''), $roles);
        return $names === ['teacher'];
    }

}
