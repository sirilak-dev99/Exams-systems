<?php

declare(strict_types=1);

final class AdminUserRoleModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * 1. GET /api/admin/users
     * ดึงรายชื่อผู้ใช้ทั้งหมดที่ยังไม่ถูกลบ พร้อมค้นหา กรองตาม role / active
     */
    public function listUsers(
        ?string $search = null,
        ?string $roleName = null,
        ?int $active = null,
        int $limit = 50,
        int $offset = 0,
        ?string $department = null,
        string $sort = 'newest',
        ?array $allowedRoles = null
    ): array {
        $safeLimit  = max(1, min(200, $limit));
        $safeOffset = max(0, $offset);

        $sql = "
            SELECT DISTINCT
                u.id_users,
                u.email,
                u.student_code,
                u.staff_code,
                u.display_name,
                u.academic_title,
                u.department,
                u.active,
                u.created_at,
                u.updated_at
            FROM users u
            LEFT JOIN user_roles ur ON ur.users_id = u.id_users
            LEFT JOIN roles r ON r.id_roles = ur.roles_id
            WHERE u.deleted_at IS NULL
        ";

        $params = [];

        if ($allowedRoles !== null && $allowedRoles !== []) {
            $inParts = [];
            foreach (array_values($allowedRoles) as $idx => $ar) {
                $key = ':allowed_role_' . $idx;
                $inParts[] = $key;
                $params[$key] = $ar;
            }
            $sql .= " AND r.name IN (" . implode(',', $inParts) . ")";
        }

        if ($search !== null && $search !== '') {
            $sql .= " AND (u.email LIKE :q_email OR u.student_code LIKE :q_code OR u.staff_code LIKE :q_staff OR u.display_name LIKE :q_name)";
            $like = '%' . $search . '%';
            $params[':q_email'] = $like;
            $params[':q_code']  = $like;
            $params[':q_staff'] = $like;
            $params[':q_name']  = $like;
        }

        if ($roleName !== null && $roleName !== '') {
            $sql .= " AND r.name = :role_name";
            $params[':role_name'] = $roleName;
        }

        if ($active !== null) {
            $sql .= " AND u.active = :active";
            $params[':active'] = $active;
        }

        if ($department !== null && $department !== '') {
            $sql .= " AND u.department = :department";
            $params[':department'] = $department;
        }

        $orderBy = match (strtolower(trim($sort))) {
            'oldest'    => 'u.id_users ASC',
            'name_asc'  => 'u.display_name ASC, u.id_users DESC',
            'name_desc' => 'u.display_name DESC, u.id_users DESC',
            'email_asc' => 'u.email ASC, u.id_users DESC',
            default     => 'u.id_users DESC',
        };

        $sql .= " ORDER BY {$orderBy} LIMIT {$safeLimit} OFFSET {$safeOffset}";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        if ($rows === []) {
            return [];
        }

        $userIds  = array_map(static fn(array $r): int => (int)$r['id_users'], $rows);
        $rolesMap = $this->getRolesByUserIds($userIds);

        $result = [];
        foreach ($rows as $r) {
            $uid = (int)$r['id_users'];
            $result[] = [
                'id_users'       => $uid,
                'email'          => $r['email'],
                'student_code'   => $r['student_code'],
                'staff_code'     => $r['staff_code'] ?? null,
                'display_name'   => $r['display_name'],
                'academic_title' => $r['academic_title'] ?? null,
                'department'     => $r['department'] ?? null,
                'active'         => (int)$r['active'] === 1,
                'roles'          => $rolesMap[$uid] ?? [],
                'created_at'     => $r['created_at'],
                'updated_at'     => $r['updated_at'],
            ];
        }

        return $result;
    }

    public function countUsers(
        ?string $search = null,
        ?string $roleName = null,
        ?int $active = null,
        ?string $department = null,
        ?array $allowedRoles = null
    ): int {
        $sql = "
            SELECT COUNT(DISTINCT u.id_users)
            FROM users u
            LEFT JOIN user_roles ur ON ur.users_id = u.id_users
            LEFT JOIN roles r ON r.id_roles = ur.roles_id
            WHERE u.deleted_at IS NULL
        ";

        $params = [];

        if ($allowedRoles !== null && $allowedRoles !== []) {
            $inParts = [];
            foreach (array_values($allowedRoles) as $idx => $ar) {
                $key = ':allowed_role_' . $idx;
                $inParts[] = $key;
                $params[$key] = $ar;
            }
            $sql .= " AND r.name IN (" . implode(',', $inParts) . ")";
        }

        if ($search !== null && $search !== '') {
            $sql .= " AND (u.email LIKE :q_email OR u.student_code LIKE :q_code OR u.staff_code LIKE :q_staff OR u.display_name LIKE :q_name)";
            $like = '%' . $search . '%';
            $params[':q_email'] = $like;
            $params[':q_code']  = $like;
            $params[':q_staff'] = $like;
            $params[':q_name']  = $like;
        }

        if ($roleName !== null && $roleName !== '') {
            $sql .= " AND r.name = :role_name";
            $params[':role_name'] = $roleName;
        }

        if ($active !== null) {
            $sql .= " AND u.active = :active";
            $params[':active'] = $active;
        }

        if ($department !== null && $department !== '') {
            $sql .= " AND u.department = :department";
            $params[':department'] = $department;
        }

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        return (int)$stmt->fetchColumn();
    }

    public function findUserById(int $userId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT
                id_users,
                email,
                student_code,
                staff_code,
                display_name,
                academic_title,
                department,
                active,
                created_at,
                updated_at
            FROM users
            WHERE id_users = :id
                AND deleted_at IS NULL
            LIMIT 1
        ");
        
        $stmt->execute([':id' => $userId]);
        $row = $stmt->fetch();

        if (!$row) {
            return null;
        }

        $rolesMap = $this->getRolesByUserIds([$userId]);

        return [
            'id_users'     => (int)$row['id_users'],
            'email'        => $row['email'],
            'student_code'   => $row['student_code'],
            'staff_code'     => $row['staff_code'] ?? null,
            'display_name'   => $row['display_name'],
            'academic_title' => $row['academic_title'] ?? null,
            'department'     => $row['department'] ?? null,
            'active'       => (int)$row['active'] === 1,
            'roles'        => $rolesMap[$userId] ?? [],
            'created_at'   => $row['created_at'],
            'updated_at'   => $row['updated_at'],
        ];
    }

    /**
     * 2. POST /api/admin/users
     * สร้างผู้ใช้ใหม่พร้อมผูกบทบาท
     */
    public function createUser(array $data, array $roleIds): array
    {
        $this->db->beginTransaction();
        try {
            $invalidRoles = $this->findInvalidRoleIds($roleIds);
            if ($invalidRoles !== []) {
                $this->db->rollBack();
                return ['error' => [422, 'INVALID_ROLE_ID', 'พบรหัสบทบาทที่ไม่มีอยู่ในระบบ: ' . implode(',', $invalidRoles)]];
            }
            $adminRoleId = $this->findRoleIdByName('admin');
            if ($adminRoleId !== null && in_array($adminRoleId, $roleIds, true) && !Security::hasRole('admin')) {
                $this->db->rollBack();
                return ['error' => [403, 'FORBIDDEN_ADMIN_ROLE', 'เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่สามารถกำหนดบทบาท admin ได้']];
            }

            $stmt = $this->db->prepare("
                INSERT INTO users (
                    email, student_code, staff_code, display_name, academic_title, department, active, password_hash, created_at, updated_at
                ) VALUES (
                    :email, :student_code, :staff_code, :display_name, :academic_title, :department, :active, :password_hash, NOW(), NOW()
                )
            ");
            $stmt->execute([
                ':email'          => $data['email'],
                ':student_code'   => $data['student_code'],
                ':staff_code'     => $data['staff_code'] ?? null,
                ':display_name'   => $data['display_name'],
                ':academic_title' => $data['academic_title'] ?? null,
                ':department'     => $data['department'] ?? null,
                ':active'         => $data['active'] ? 1 : 0,
                ':password_hash'  => password_hash($data['password'], PASSWORD_BCRYPT),
            ]);

            $newUserId = (int)$this->db->lastInsertId();

            if ($roleIds !== []) {
                $stmtRole = $this->db->prepare("
                    INSERT INTO user_roles (users_id, roles_id)
                    VALUES (:uid, :rid)
                ");
                foreach (array_unique($roleIds) as $rid) {
                    $stmtRole->execute([':uid' => $newUserId, ':rid' => $rid]);
                }
            }

            $this->db->commit();

            return ['data' => ['user' => $this->findUserById($newUserId)]];
        } catch (PDOException $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            if ($e->getCode() === '23000') {
                return ['error' => [409, 'DUPLICATE_USER', 'อีเมลหรือรหัสนิสิตนี้มีอยู่ในระบบแล้ว']];
            }
            throw $e;
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * 3. POST /api/admin/users/{id}
     * แก้ไขข้อมูลผู้ใช้ (และอัปเดตรหัสผ่านหากส่งมา)
     */
    public function updateUser(int $userId, array $data, int $actorUserId): array
    {
        $this->db->beginTransaction();
        try {
            $stmtLock = $this->db->prepare("
                SELECT id_users, email, student_code, display_name, active
                FROM users
                WHERE id_users = :id
                    AND deleted_at IS NULL
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLock->execute([':id' => $userId]);
            $existing = $stmtLock->fetch();

            if (!$existing) {
                $this->db->rollBack();
                return ['error' => [404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน']];
            }

            if ($userId === $actorUserId && isset($data['active']) && $data['active'] === false) {
                $this->db->rollBack();
                return ['error' => [422, 'CANNOT_DEACTIVATE_SELF', 'ไม่สามารถปิดการใช้งานบัญชีของตนเองได้']];
            }

            $sql = "
                UPDATE users
                SET email = :email,
                    student_code = :student_code,
                    staff_code = :staff_code,
                    display_name = :display_name,
                    academic_title = :academic_title,
                    department = :department,
                    active = :active,
                    updated_at = NOW()
            ";
            $params = [
                ':id'             => $userId,
                ':email'          => $data['email'],
                ':student_code'   => $data['student_code'],
                ':staff_code'     => $data['staff_code'] ?? null,
                ':display_name'   => $data['display_name'],
                ':academic_title' => $data['academic_title'] ?? null,
                ':department'     => $data['department'] ?? null,
                ':active'         => $data['active'] ? 1 : 0,
            ];

            if (!empty($data['password'])) {
                $sql .= ", password_hash = :password_hash";
                $params[':password_hash'] = password_hash($data['password'], PASSWORD_BCRYPT);
            }

            $sql .= " WHERE id_users = :id";

            $this->db->prepare($sql)->execute($params);
            $this->db->commit();

            return ['data' => ['user' => $this->findUserById($userId)]];
        } catch (PDOException $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            if ($e->getCode() === '23000') {
                return ['error' => [409, 'DUPLICATE_USER', 'อีเมลหรือรหัสนิสิตนี้ถูกใช้งานแล้ว']];
            }
            throw $e;
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * 4. POST /api/admin/users/{id}/toggle-active
     * สลับสถานะเปิด/ปิดการใช้งานบัญชี
     */
    public function toggleUserActive(int $userId, int $actorUserId): array
    {
        if ($userId === $actorUserId) {
            return ['error' => [422, 'CANNOT_DEACTIVATE_SELF', 'ไม่สามารถปิดการใช้งานบัญชีของตนเองได้']];
        }

        $this->db->beginTransaction();
        try {
            $stmtLock = $this->db->prepare("
                SELECT id_users, active
                FROM users
                WHERE id_users = :id
                  AND deleted_at IS NULL
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLock->execute([':id' => $userId]);
            $existing = $stmtLock->fetch();

            if (!$existing) {
                $this->db->rollBack();
                return ['error' => [404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน']];
            }

            $newActive = ((int)$existing['active'] === 1) ? 0 : 1;

            $this->db->prepare("
                UPDATE users
                SET active = :active,
                    updated_at = NOW()
                WHERE id_users = :id
            ")->execute([
                ':active' => $newActive,
                ':id'     => $userId,
            ]);

            $this->db->commit();

            return ['data' => ['user' => $this->findUserById($userId)]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * 5. POST /api/admin/users/{id}/delete
     * ลบผู้ใช้แบบ Soft Delete (ตั้ง deleted_at = NOW(), active = 0)
     */
    public function softDeleteUser(int $userId, int $actorUserId): array
    {
        if ($userId === $actorUserId) {
            return ['error' => [422, 'CANNOT_DELETE_SELF', 'ไม่สามารถลบบัญชีของตนเองได้']];
        }

        $this->db->beginTransaction();
        try {
            $stmtLock = $this->db->prepare("
                SELECT id_users
                FROM users
                WHERE id_users = :id
                  AND deleted_at IS NULL
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLock->execute([':id' => $userId]);
            if (!$stmtLock->fetchColumn()) {
                $this->db->rollBack();
                return ['error' => [404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน']];
            }

            $this->db->prepare(" UPDATE users SET active = 0, deleted_at = NOW(), updated_at = NOW() WHERE id_users = :id ")->execute([':id' => $userId]);

            $this->db->commit();

            return ['data' => ['deleted_id' => $userId]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * 6. POST /api/admin/users/{id}/roles
     * ซิงก์บทบาททั้งหมดของผู้ใช้
     */
    public function syncUserRoles(int $userId, array $roleIds, int $actorUserId): array
    {
        $startedTx = false;
        if (!$this->db->inTransaction()) {
            $this->db->beginTransaction();
            $startedTx = true;
        }

        try {
            $stmtLock = $this->db->prepare("
                SELECT id_users
                FROM users
                WHERE id_users = :id
                    AND deleted_at IS NULL
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLock->execute([':id' => $userId]);
            if (!$stmtLock->fetchColumn()) {
                if ($startedTx && $this->db->inTransaction()) {
                    $this->db->rollBack();
                }
                return ['error' => [404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน']];
            }

            $uniqueRoleIds = array_values(array_unique($roleIds));
            $invalidRoles = $this->findInvalidRoleIds($uniqueRoleIds);
            if ($invalidRoles !== []) {
                if ($startedTx && $this->db->inTransaction()) {
                    $this->db->rollBack();
                }
                return ['error' => [422, 'INVALID_ROLE_ID', 'พบรหัสบทบาทที่ไม่มีอยู่ในระบบ: ' . implode(',', $invalidRoles)]];
            }
            $adminRoleId = $this->findRoleIdByName('admin');
            if ($adminRoleId !== null && !Security::hasRole('admin')) {
                $currentRoles   = $this->getRolesByUserIds([$userId])[$userId] ?? [];
                $currentRoleIds = array_map(static fn(array $r): int => (int)$r['id_roles'], $currentRoles);
                $hadAdmin       = in_array($adminRoleId, $currentRoleIds, true);
                $wantsAdmin     = in_array($adminRoleId, $uniqueRoleIds, true);

                if ($hadAdmin || $wantsAdmin) {
                    if ($startedTx && $this->db->inTransaction()) {
                        $this->db->rollBack();
                    }
                    return ['error' => [403, 'FORBIDDEN_ADMIN_ROLE', 'เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่สามารถจัดการบทบาท admin ได้']];
                }
            }

            // ป้องกันแอดมินถอดบทบาท admin ออกจากตัวเอง
            if ($userId === $actorUserId) {
                $adminRoleId = $this->findRoleIdByName('admin');
                if ($adminRoleId !== null && !in_array($adminRoleId, $uniqueRoleIds, true)) {
                    if ($startedTx && $this->db->inTransaction()) {
                        $this->db->rollBack();
                    }
                    return ['error' => [422, 'CANNOT_REMOVE_OWN_ADMIN_ROLE', 'ไม่สามารถถอดบทบาท admin ออกจากบัญชีของตนเองได้']];
                }
            }

            $this->db->prepare("DELETE FROM user_roles WHERE users_id = :uid")
                ->execute([':uid' => $userId]);

            if ($uniqueRoleIds !== []) {
                $stmtIns = $this->db->prepare("
                    INSERT INTO user_roles (users_id, roles_id)
                    VALUES (:uid, :rid)
                ");
                foreach ($uniqueRoleIds as $rid) {
                    $stmtIns->execute([':uid' => $userId, ':rid' => $rid]);
                }
            }

            if ($startedTx && $this->db->inTransaction()) {
                $this->db->commit();
            }

            return ['data' => ['user' => $this->findUserById($userId)]];
        } catch (Throwable $e) {
            if ($startedTx && $this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * 7. GET /api/admin/roles
     * ดึงรายการบทบาททั้งหมด พร้อมสิทธิ์ที่ผูกไว้และจำนวนผู้ใช้
     */
    public function listRolesWithPermissions(): array
    {
        $stmtRoles = $this->db->prepare("
            SELECT
                r.id_roles,
                r.name,
                COUNT(DISTINCT CASE WHEN u.deleted_at IS NULL THEN ur.users_id END) AS user_count
            FROM roles r
            LEFT JOIN user_roles ur ON ur.roles_id = r.id_roles
            LEFT JOIN users u ON u.id_users = ur.users_id
            GROUP BY r.id_roles, r.name
            ORDER BY r.id_roles ASC
        ");
        $stmtRoles->execute();
        $roles = $stmtRoles->fetchAll();

        if ($roles === []) {
            return [];
        }

        $stmtPerms = $this->db->prepare("
            SELECT
                rp.roles_id,
                p.id_permissions,
                p.code,
                p.description
            FROM role_permissions rp
            JOIN permissions p ON p.id_permissions = rp.permissions_id
            ORDER BY p.id_permissions ASC
        ");
        $stmtPerms->execute();

        $permMap = [];
        foreach ($stmtPerms->fetchAll() as $p) {
            $rid = (int)$p['roles_id'];
            $permMap[$rid][] = [
                'id_permissions' => (int)$p['id_permissions'],
                'code'           => $p['code'],
                'description'    => $p['description'],
            ];
        }

        $result = [];
        foreach ($roles as $r) {
            $rid = (int)$r['id_roles'];
            $result[] = [
                'id_roles'    => $rid,
                'name'        => $r['name'],
                'user_count'  => (int)$r['user_count'],
                'permissions' => $permMap[$rid] ?? [],
            ];
        }

        return $result;
    }

    /**
     * 8. GET /api/admin/permissions
     * ดึงรายการสิทธิ์ (Permissions) ทั้งหมดในระบบ
     */
    public function listPermissions(): array
    {
        $stmt = $this->db->prepare("
            SELECT id_permissions, code, description
            FROM permissions
            ORDER BY id_permissions ASC
        ");
        $stmt->execute();

        $result = [];
        foreach ($stmt->fetchAll() as $row) {
            $result[] = [
                'id_permissions' => (int)$row['id_permissions'],
                'code'           => $row['code'],
                'description'    => $row['description'],
            ];
        }

        return $result;
    }

    /**
     * 9. POST /api/admin/roles/{id}/permissions
     * ซิงก์สิทธิ์ของบทบาทที่ระบุ (พร้อมล็อกแถว roles ด้วย FOR UPDATE)
     */
    public function syncRolePermissions(int $roleId, array $permissionIds): array
    {
        $this->db->beginTransaction();
        try {
            $stmtLock = $this->db->prepare("
                SELECT id_roles, name
                FROM roles
                WHERE id_roles = :rid
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLock->execute([':rid' => $roleId]);
            $role = $stmtLock->fetch();

            if (!$role) {
                $this->db->rollBack();
                return ['error' => [404, 'ROLE_NOT_FOUND', 'ไม่พบข้อมูลบทบาทที่ระบุ']];
            }
            if ($role['name'] === 'admin' && !Security::hasRole('admin')) {
                $this->db->rollBack();
                return ['error' => [403, 'FORBIDDEN_ADMIN_ROLE', 'เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่สามารถแก้ไขสิทธิ์ของบทบาท admin ได้']];
            }

            $uniquePermIds = array_values(array_unique($permissionIds));
            $invalidPerms = $this->findInvalidPermissionIds($uniquePermIds);
            if ($invalidPerms !== []) {
                $this->db->rollBack();
                return ['error' => [422, 'INVALID_PERMISSION_ID', 'พบรหัสสิทธิ์ที่ไม่มีอยู่ในระบบ: ' . implode(',', $invalidPerms)]];
            }

            // ป้องกันการถอดสิทธิ์ user.manage ออกจากบทบาท admin จนล็อกระบบตัวเอง
            if ($role['name'] === 'admin') {
                $userManagePermId = $this->findPermissionIdByCode('user.manage');
                if ($userManagePermId !== null && !in_array($userManagePermId, $uniquePermIds, true)) {
                    $this->db->rollBack();
                    return ['error' => [422, 'CANNOT_REMOVE_ADMIN_USER_MANAGE', 'บทบาท admin ต้องคงสิทธิ์ user.manage ไว้เสมอ']];
                }
            }

            $this->db->prepare("DELETE FROM role_permissions WHERE roles_id = :rid")
                ->execute([':rid' => $roleId]);

            if ($uniquePermIds !== []) {
                $stmtIns = $this->db->prepare("
                    INSERT INTO role_permissions (roles_id, permissions_id)
                    VALUES (:rid, :pid)
                ");
                foreach ($uniquePermIds as $pid) {
                    $stmtIns->execute([':rid' => $roleId, ':pid' => $pid]);
                }
            }

            $this->db->commit();

            // คืนข้อมูลบทบาทล่าสุด
            $allRoles = $this->listRolesWithPermissions();
            $updatedRole = null;
            foreach ($allRoles as $r) {
                if ($r['id_roles'] === $roleId) {
                    $updatedRole = $r;
                    break;
                }
            }

            return ['data' => ['role' => $updatedRole]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * นับจำนวนผู้ใช้แยกตามบทบาทสำหรับแสดงตัวเลขบนแท็บ
     * ถ้าระบุ $allowedRoles จะคืนเฉพาะบทบาทที่อนุญาต (เช่น academic_staff เห็นเฉพาะ teacher/student)
     */
    public function countUsersByRole(?array $allowedRoles = null): array
    {
        $sql = "
            SELECT r.name, COUNT(DISTINCT u.id_users) AS cnt
            FROM roles r
            LEFT JOIN user_roles ur ON ur.roles_id = r.id_roles
            LEFT JOIN users u ON u.id_users = ur.users_id AND u.deleted_at IS NULL
        ";
        $params = [];
        if ($allowedRoles !== null && $allowedRoles !== []) {
            $ph = implode(',', array_fill(0, count($allowedRoles), '?'));
            $sql .= " WHERE r.name IN ({$ph})";
            $params = array_values($allowedRoles);
        }
        $sql .= " GROUP BY r.id_roles, r.name ORDER BY r.id_roles ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        $counts = [];
        foreach ($stmt->fetchAll() as $row) {
            $counts[(string)$row['name']] = (int)$row['cnt'];
        }
        return $counts;
    }

    /**
     * นับจำนวน admin/super_admin ที่ยัง active และไม่ถูกลบ
     */
    public function countActiveAdmins(?int $excludeUserId = null): int
    {
        $sql = "
            SELECT COUNT(DISTINCT u.id_users)
            FROM users u
            JOIN user_roles ur ON ur.users_id = u.id_users
            JOIN roles r ON r.id_roles = ur.roles_id
            WHERE u.deleted_at IS NULL
              AND u.active = 1
              AND r.name IN ('admin', 'super_admin')
        ";
        $params = [];
        if ($excludeUserId !== null) {
            $sql .= " AND u.id_users <> :exclude_id";
            $params[':exclude_id'] = $excludeUserId;
        }
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        return (int)$stmt->fetchColumn();
    }

    /**
     * ดึงข้อมูลผลกระทบก่อนเปลี่ยนบทบาทผู้ใช้
     */
    public function getRoleChangeImpact(int $userId): ?array
    {
        $user = $this->findUserById($userId);
        if (!$user) {
            return null;
        }

        $countQuery = function (string $sql) use ($userId): int {
            $stmt = $this->db->prepare($sql);
            $stmt->execute([':uid' => $userId]);
            return (int)$stmt->fetchColumn();
        };

        $impact = [
            'teaching_sections'  => $countQuery("SELECT COUNT(*) FROM section_staff WHERE user_id = :uid"),
            'created_exams'      => $countQuery("SELECT COUNT(*) FROM exams WHERE created_by = :uid AND deleted_at IS NULL"),
            'created_questions'  => $countQuery("SELECT COUNT(DISTINCT questions_id) FROM question_versions WHERE created_by = :uid"),
            'grading_assignments'=> $countQuery("SELECT COUNT(*) FROM grading_assignments WHERE grader_id = :uid"),
            'enrollments'        => $countQuery("SELECT COUNT(*) FROM student_program_enrollments WHERE users_id = :uid"),
            'course_memberships' => $countQuery("SELECT COUNT(*) FROM course_members WHERE user_id = :uid"),
            'attempts'           => $countQuery("SELECT COUNT(*) FROM attempts WHERE users_id = :uid"),
        ];

        $roleNames = array_map(static fn(array $r): string => (string)$r['name'], $user['roles']);
        $isAdmin = in_array('admin', $roleNames, true) || in_array('super_admin', $roleNames, true);
        $impact['is_last_active_admin'] = $isAdmin && ($this->countActiveAdmins($userId) === 0);

        return [
            'user'   => $user,
            'impact' => $impact,
        ];
    }

    /**
     * รีเซ็ตรหัสผ่านผู้ใช้โดยแอดมิน/นักวิชาการ
     */
    public function resetUserPassword(int $userId, string $plainPassword): bool
    {
        $stmt = $this->db->prepare("
            UPDATE users
            SET password_hash = :hash,
                updated_at = NOW()
            WHERE id_users = :id
                AND deleted_at IS NULL
        ");
        return $stmt->execute([
            ':hash' => password_hash($plainPassword, PASSWORD_BCRYPT),
            ':id'   => $userId,
        ]);
    }

    private function getRolesByUserIds(array $userIds): array
    {
        if ($userIds === []) {
            return [];
        }

        $ph = implode(',', array_fill(0, count($userIds), '?'));
        $stmt = $this->db->prepare("
            SELECT ur.users_id, r.id_roles, r.name
            FROM user_roles ur
            JOIN roles r ON r.id_roles = ur.roles_id
            WHERE ur.users_id IN ({$ph})
            ORDER BY r.id_roles ASC
        ");
        $stmt->execute($userIds);

        $map = [];
        foreach ($stmt->fetchAll() as $row) {
            $uid = (int)$row['users_id'];
            $map[$uid][] = [
                'id_roles' => (int)$row['id_roles'],
                'name'     => $row['name'],
            ];
        }

        return $map;
    }

    private function findInvalidRoleIds(array $roleIds): array
    {
        if ($roleIds === []) {
            return [];
        }

        $ph = implode(',', array_fill(0, count($roleIds), '?'));
        $stmt = $this->db->prepare("SELECT id_roles FROM roles WHERE id_roles IN ({$ph})");
        $stmt->execute($roleIds);
        $valid = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));

        return array_values(array_diff($roleIds, $valid));
    }

    private function findInvalidPermissionIds(array $permissionIds): array
    {
        if ($permissionIds === []) {
            return [];
        }

        $ph = implode(',', array_fill(0, count($permissionIds), '?'));
        $stmt = $this->db->prepare("SELECT id_permissions FROM permissions WHERE id_permissions IN ({$ph})");
        $stmt->execute($permissionIds);
        $valid = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));

        return array_values(array_diff($permissionIds, $valid));
    }

    private function findRoleIdByName(string $name): ?int
    {
        $stmt = $this->db->prepare("SELECT id_roles FROM roles WHERE name = :name LIMIT 1");
        $stmt->execute([':name' => $name]);
        $val = $stmt->fetchColumn();
        return $val !== false ? (int)$val : null;
    }

    private function findPermissionIdByCode(string $code): ?int
    {
        $stmt = $this->db->prepare("SELECT id_permissions FROM permissions WHERE code = :code LIMIT 1");
        $stmt->execute([':code' => $code]);
        $val = $stmt->fetchColumn();
        return $val !== false ? (int)$val : null;
    }

    public function findUserIdByEmail(string $email): ?int
    {
        $stmt = $this->db->prepare("
            SELECT id_users
            FROM users
            WHERE email = :email
                AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':email' => $email]);
        $val = $stmt->fetchColumn();
        return $val !== false ? (int)$val : null;
    }

    public function getRoleIdByName(string $name): ?int
    {
        return $this->findRoleIdByName($name);
    }
}
