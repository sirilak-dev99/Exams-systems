<?php

declare(strict_types=1);

final class AuditLogModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function record(
        ?int $userId,
        string $action,
        string $entityTable,
        int|string|null $entityId,
        mixed $oldValues,
        mixed $newValues,
        ?string $reason = null,
        ?string $ipAddress = null,
        ?string $userAgent = null
    ): int {
        $stmt = $this->db->prepare("
            INSERT INTO audit_logs (
                users_id, action, entity_table, entity_id,
                old_values, new_values, reason, ip_address, user_agent, created_at
            ) VALUES (
                :users_id, :action, :entity_table, :entity_id,
                :old_values, :new_values, :reason, :ip_address, :user_agent, NOW()
            )
        ");
        $stmt->execute([
            ':users_id'     => $userId,
            ':action'       => mb_substr($action, 0, 150),
            ':entity_table' => mb_substr($entityTable, 0, 255),
            ':entity_id'    => $entityId !== null && is_numeric((string)$entityId) ? (int)$entityId : null,
            ':old_values'   => $oldValues !== null ? json_encode($oldValues, JSON_UNESCAPED_UNICODE) : null,
            ':new_values'   => $newValues !== null ? json_encode($newValues, JSON_UNESCAPED_UNICODE) : null,
            ':reason'       => $reason,
            ':ip_address'   => $ipAddress !== null ? substr($ipAddress, 0, 45) : null,
            ':user_agent'   => $userAgent !== null ? substr($userAgent, 0, 255) : null,
        ]);

        return (int)$this->db->lastInsertId();
    }

    public function listLogs(
        ?string $entityTable = null,
        ?int $userId = null,
        ?string $action = null,
        int $limit = 50,
        ?int $scopeUserId = null,
        int $offset = 0,
        ?string $dateFrom = null,
        ?string $dateTo = null,
        ?string $search = null
    ): array {
        [$whereSql, $params] = $this->buildFilterSql(
            $entityTable,
            $userId,
            $action,
            $scopeUserId,
            $dateFrom,
            $dateTo,
            $search
        );

        $safeLimit  = max(1, min(200, $limit));
        $safeOffset = max(0, $offset);

        $sql = "
            SELECT
                al.*,
                u.display_name AS actor_name,
                u.email AS actor_email
            FROM audit_logs al
            LEFT JOIN users u ON u.id_users = al.users_id
            WHERE 1 = 1
            {$whereSql}
            ORDER BY al.id_audit_logs DESC
            LIMIT {$safeLimit} OFFSET {$safeOffset}
        ";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        foreach ($rows as &$r) {
            if (is_string($r['old_values'])) {
                $decoded = json_decode($r['old_values'], true);
                if (json_last_error() === JSON_ERROR_NONE) {
                    $r['old_values'] = $decoded;
                }
            }
            if (is_string($r['new_values'])) {
                $decoded = json_decode($r['new_values'], true);
                if (json_last_error() === JSON_ERROR_NONE) {
                    $r['new_values'] = $decoded;
                }
            }
        }
        unset($r);

        return $rows;
    }

    public function countLogs(
        ?string $entityTable = null,
        ?int $userId = null,
        ?string $action = null,
        ?int $scopeUserId = null,
        ?string $dateFrom = null,
        ?string $dateTo = null,
        ?string $search = null
    ): int {
        [$whereSql, $params] = $this->buildFilterSql(
            $entityTable,
            $userId,
            $action,
            $scopeUserId,
            $dateFrom,
            $dateTo,
            $search
        );

        $sql = "
            SELECT COUNT(*)
            FROM audit_logs al
            LEFT JOIN users u ON u.id_users = al.users_id
            WHERE 1 = 1
            {$whereSql}
        ";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        return (int)$stmt->fetchColumn();
    }

    /**
     * @return array{0: string, 1: array<string, mixed>}
     */
    private function buildFilterSql(
        ?string $entityTable,
        ?int $userId,
        ?string $action,
        ?int $scopeUserId,
        ?string $dateFrom,
        ?string $dateTo,
        ?string $search
    ): array {
        $sql    = '';
        $params = [];

        // จำกัดให้เห็นเฉพาะงานของตัวเองและชุดสอบในรายวิชาที่สอน
        if ($scopeUserId !== null) {
            $examScope = static fn (string $k): string => "
                SELECT e.id_exams
                FROM exams e
                WHERE e.created_by = :owner_{$k}
                   OR e.course_offerings_id IN (
                        SELECT s.course_offerings_id
                        FROM section_staff ss
                        JOIN sections s ON s.id_sections = ss.section_id
                        WHERE ss.user_id = :staff_{$k}
                   )
            ";
            $sql .= " AND (
                al.users_id = :scope_self
                OR (al.entity_table = 'exams' AND al.entity_id IN (" . $examScope('a') . "))
                OR (al.entity_table = 'exam_statistics' AND al.entity_id IN (
                    SELECT st.id_exam_statistics FROM exam_statistics st WHERE st.exams_id IN (" . $examScope('b') . ")
                ))
            )";
            foreach ([':scope_self', ':owner_a', ':staff_a', ':owner_b', ':staff_b'] as $key) {
                $params[$key] = $scopeUserId;
            }
        }

        if ($entityTable !== null && $entityTable !== '') {
            $sql .= " AND al.entity_table = :entity_table";
            $params[':entity_table'] = $entityTable;
        }
        if ($userId !== null) {
            $sql .= " AND al.users_id = :users_id";
            $params[':users_id'] = $userId;
        }
        if ($action !== null && $action !== '') {
            $sql .= " AND al.action LIKE :action";
            $params[':action'] = '%' . $action . '%';
        }
        if ($dateFrom !== null && $dateFrom !== '') {
            $sql .= " AND al.created_at >= :date_from";
            $params[':date_from'] = strlen($dateFrom) === 10 ? $dateFrom . ' 00:00:00' : $dateFrom;
        }
        if ($dateTo !== null && $dateTo !== '') {
            $sql .= " AND al.created_at <= :date_to";
            $params[':date_to'] = strlen($dateTo) === 10 ? $dateTo . ' 23:59:59' : $dateTo;
        }
        if ($search !== null && $search !== '') {
            $sql .= " AND (u.display_name LIKE :q_name OR u.email LIKE :q_email)";
            $like = '%' . $search . '%';
            $params[':q_name']  = $like;
            $params[':q_email'] = $like;
        }

        return [$sql, $params];
    }
}