<?php

declare(strict_types=1);

final class AdminLoginLogModel
{
    private PDO $db;

    public const ALLOWED_LOGIN_METHODS = ['password', 'google'];

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * GET /api/admin/login-logs
     * ดึงรายการประวัติการเข้าสู่ระบบ พร้อมตัวกรองค้นหา สถานะ วิธีล็อกอิน และช่วงวันที่
     */
    public function listLogs(
        ?string $search = null,
        ?int $isSuccess = null,
        ?string $loginMethod = null,
        ?int $userId = null,
        ?string $dateFrom = null,
        ?string $dateTo = null,
        int $limit = 50,
        int $offset = 0
    ): array {
        $safeLimit  = max(1, min(200, $limit));
        $safeOffset = max(0, $offset);

        $where  = ['1 = 1'];
        $params = [];

        if ($search !== null && $search !== '') {
            $where[] = "(
                l.identifier LIKE :q_ident
                OR l.ip_address LIKE :q_ip
                OR l.failure_reason LIKE :q_reason
                OR u.display_name LIKE :q_name
                OR u.email LIKE :q_email
            )";
            $like = '%' . $search . '%';
            $params[':q_ident']  = $like;
            $params[':q_ip']     = $like;
            $params[':q_reason'] = $like;
            $params[':q_name']   = $like;
            $params[':q_email']  = $like;
        }

        if ($isSuccess !== null) {
            $where[] = "l.is_success = :is_success";
            $params[':is_success'] = $isSuccess;
        }

        if ($loginMethod !== null && $loginMethod !== '') {
            $where[] = "l.login_method = :login_method";
            $params[':login_method'] = $loginMethod;
        }

        if ($userId !== null) {
            $where[] = "l.users_id = :uid";
            $params[':uid'] = $userId;
        }

        if ($dateFrom !== null) {
            $where[] = "l.attempted_at >= :date_from";
            $params[':date_from'] = $dateFrom . ' 00:00:00';
        }

        if ($dateTo !== null) {
            $where[] = "l.attempted_at <= :date_to";
            $params[':date_to'] = $dateTo . ' 23:59:59';
        }

        $whereSql = implode(' AND ', $where);

        $stmtCount = $this->db->prepare("
            SELECT COUNT(*)
            FROM login_attempt_logs l
            LEFT JOIN users u ON u.id_users = l.users_id
            WHERE {$whereSql}
        ");
        $stmtCount->execute($params);
        $total = (int)$stmtCount->fetchColumn();

        $stmt = $this->db->prepare("
            SELECT
                l.id_login_attempt_logs,
                l.users_id,
                l.identifier,
                l.exams_id,
                l.attempts_id,
                l.login_method,
                l.is_success,
                l.failure_reason,
                l.ip_address,
                l.user_agent,
                l.attempted_at,
                u.display_name,
                u.email AS user_email,
                u.student_code
            FROM login_attempt_logs l
            LEFT JOIN users u ON u.id_users = l.users_id
            WHERE {$whereSql}
            ORDER BY l.attempted_at DESC, l.id_login_attempt_logs DESC
            LIMIT {$safeLimit} OFFSET {$safeOffset}
        ");
        $stmt->execute($params);

        $logs = [];
        foreach ($stmt->fetchAll() as $r) {
            $logs[] = [
                'id_login_attempt_logs' => (int)$r['id_login_attempt_logs'],
                'users_id'              => $r['users_id'] !== null ? (int)$r['users_id'] : null,
                'display_name'          => $r['display_name'],
                'user_email'            => $r['user_email'],
                'student_code'          => $r['student_code'],
                'identifier'            => $r['identifier'],
                'exams_id'              => $r['exams_id'] !== null ? (int)$r['exams_id'] : null,
                'attempts_id'           => $r['attempts_id'] !== null ? (int)$r['attempts_id'] : null,
                'login_method'          => $r['login_method'],
                'is_success'            => (int)$r['is_success'] === 1,
                'failure_reason'        => $r['failure_reason'],
                'ip_address'            => $r['ip_address'],
                'user_agent'            => $r['user_agent'],
                'attempted_at'          => $r['attempted_at'],
            ];
        }

        return [
            'total'  => $total,
            'limit'  => $safeLimit,
            'offset' => $safeOffset,
            'logs'   => $logs,
        ];
    }

    /**
     * GET /api/admin/login-logs/summary
     * สรุปสถิติการล็อกอินและรายการบัญชี/IP ที่ล็อกอินผิดพลาดถึงเกณฑ์ Rate Limit ในช่วงเวลาที่กำหนด
     */
    public function getSummary(int $windowMinutes = 15, int $failedThreshold = 5): array
    {
        $safeWindow    = max(1, min(10080, $windowMinutes)); // สูงสุด 7 วัน
        $safeThreshold = max(1, min(100, $failedThreshold));

        $stmtOverview = $this->db->prepare("
            SELECT
                COUNT(*) AS total_attempts,
                COALESCE(SUM(CASE WHEN is_success = 1 THEN 1 ELSE 0 END), 0) AS success_count,
                COALESCE(SUM(CASE WHEN is_success = 0 THEN 1 ELSE 0 END), 0) AS failed_count,
                COUNT(DISTINCT CASE WHEN is_success = 0 THEN identifier END) AS unique_failed_identifiers,
                COUNT(DISTINCT CASE WHEN is_success = 0 THEN ip_address END) AS unique_failed_ips
            FROM login_attempt_logs
            WHERE attempted_at >= (NOW() - INTERVAL {$safeWindow} MINUTE)
        ");
        $stmtOverview->execute();
        $ov = $stmtOverview->fetch() ?: [];

        $stmtFlaggedIdent = $this->db->prepare("
            SELECT
                identifier,
                COUNT(*) AS failed_attempts,
                COUNT(DISTINCT ip_address) AS distinct_ips,
                MAX(attempted_at) AS last_attempt_at
            FROM login_attempt_logs
            WHERE is_success = 0
              AND attempted_at >= (NOW() - INTERVAL {$safeWindow} MINUTE)
            GROUP BY identifier
            HAVING COUNT(*) >= {$safeThreshold}
            ORDER BY failed_attempts DESC, last_attempt_at DESC
            LIMIT 50
        ");
        $stmtFlaggedIdent->execute();

        $flaggedIdentifiers = [];
        foreach ($stmtFlaggedIdent->fetchAll() as $row) {
            $flaggedIdentifiers[] = [
                'identifier'      => $row['identifier'],
                'failed_attempts' => (int)$row['failed_attempts'],
                'distinct_ips'    => (int)$row['distinct_ips'],
                'last_attempt_at' => $row['last_attempt_at'],
            ];
        }

        $stmtFlaggedIps = $this->db->prepare("
            SELECT
                ip_address,
                COUNT(*) AS failed_attempts,
                COUNT(DISTINCT identifier) AS distinct_identifiers,
                MAX(attempted_at) AS last_attempt_at
            FROM login_attempt_logs
            WHERE is_success = 0
              AND ip_address IS NOT NULL
              AND ip_address <> ''
              AND attempted_at >= (NOW() - INTERVAL {$safeWindow} MINUTE)
            GROUP BY ip_address
            HAVING COUNT(*) >= {$safeThreshold}
            ORDER BY failed_attempts DESC, last_attempt_at DESC
            LIMIT 50
        ");
        $stmtFlaggedIps->execute();

        $flaggedIps = [];
        foreach ($stmtFlaggedIps->fetchAll() as $row) {
            $flaggedIps[] = [
                'ip_address'           => $row['ip_address'],
                'failed_attempts'      => (int)$row['failed_attempts'],
                'distinct_identifiers' => (int)$row['distinct_identifiers'],
                'last_attempt_at'      => $row['last_attempt_at'],
            ];
        }

        $stmtReasons = $this->db->prepare("
            SELECT
                COALESCE(failure_reason, 'unknown') AS failure_reason,
                COUNT(*) AS count
            FROM login_attempt_logs
            WHERE is_success = 0
              AND attempted_at >= (NOW() - INTERVAL {$safeWindow} MINUTE)
            GROUP BY COALESCE(failure_reason, 'unknown')
            ORDER BY count DESC
        ");
        $stmtReasons->execute();

        $reasons = [];
        foreach ($stmtReasons->fetchAll() as $row) {
            $reasons[] = [
                'failure_reason' => $row['failure_reason'],
                'count'          => (int)$row['count'],
            ];
        }

        return [
            'window_minutes'   => $safeWindow,
            'failed_threshold' => $safeThreshold,
            'overview'         => [
                'total_attempts'            => (int)($ov['total_attempts'] ?? 0),
                'success_count'             => (int)($ov['success_count'] ?? 0),
                'failed_count'              => (int)($ov['failed_count'] ?? 0),
                'unique_failed_identifiers' => (int)($ov['unique_failed_identifiers'] ?? 0),
                'unique_failed_ips'         => (int)($ov['unique_failed_ips'] ?? 0),
            ],
            'flagged_identifiers' => $flaggedIdentifiers,
            'flagged_ips'         => $flaggedIps,
            'failure_reasons'     => $reasons,
        ];
    }
}