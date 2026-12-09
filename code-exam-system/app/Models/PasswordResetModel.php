<?php

declare(strict_types=1);

final class PasswordResetModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * POST /forgot-password
     * สร้างโทเค็นรีเซ็ตรหัสผ่าน (อายุ 30 นาที) หากพบบัญชีผู้ใช้ที่ยังใช้งานอยู่
     */
    public function createResetToken(
        string $identifier,
        ?string $requestIp,
        int $ttlMinutes = 30,
        int $rateWindowMinutes = 15,
        int $maxRequests = 3
    ): array {
        $safeTtl    = max(5, min(1440, $ttlMinutes));
        $safeWindow = max(1, min(60, $rateWindowMinutes));
        $safeMax    = max(1, min(20, $maxRequests));

        $this->db->beginTransaction();
        try {
            // 1. ตรวจ Rate Limit ราย IP ก่อน (กันยิงสุ่มหลายบัญชีจากเครื่องเดียว)
            if ($requestIp !== null && $requestIp !== '') {
                $stmtIp = $this->db->prepare("
                    SELECT COUNT(*)
                    FROM password_reset_tokens
                    WHERE request_ip = :ip
                      AND created_at >= DATE_SUB(NOW(), INTERVAL {$safeWindow} MINUTE)
                ");
                $stmtIp->execute([':ip' => $requestIp]);
                if ((int)$stmtIp->fetchColumn() >= $safeMax) {
                    $this->db->rollBack();
                    return [
                        'error' => [
                            429,
                            'TOO_MANY_REQUESTS',
                            "ขอรีเซ็ตรหัสผ่านบ่อยเกินกำหนด กรุณารอ {$safeWindow} นาทีแล้วลองใหม่",
                        ],
                    ];
                }
            }

            $stmtUser = $this->db->prepare("
                SELECT id_users, email, student_code, display_name, active
                FROM users
                WHERE (LOWER(email) = LOWER(:ident_email) OR student_code = :ident_code)
                  AND deleted_at IS NULL
                LIMIT 1
                FOR UPDATE
            ");
            $stmtUser->execute([
                ':ident_email' => $identifier,
                ':ident_code'  => $identifier,
            ]);
            $user = $stmtUser->fetch();

            if (!$user || (int)$user['active'] !== 1) {
                $this->db->commit();
                return [
                    'data' => [
                        'message' => 'หากบัญชีนี้อยู่ในระบบ ระบบได้ดำเนินการส่งคำแนะนำในการรีเซ็ตรหัสผ่านเรียบร้อยแล้ว',
                    ],
                ];
            }

            $userId = (int)$user['id_users'];

            // 2. ตรวจ Rate Limit รายบัญชีผู้ใช้ (กันยิงอีเมลถล่มบัญชีเดิมจากหลาย IP)
            $stmtUserCount = $this->db->prepare("
                SELECT COUNT(*)
                FROM password_reset_tokens
                WHERE users_id = :uid
                  AND created_at >= DATE_SUB(NOW(), INTERVAL {$safeWindow} MINUTE)
            ");
            $stmtUserCount->execute([':uid' => $userId]);
            if ((int)$stmtUserCount->fetchColumn() >= $safeMax) {
                $this->db->rollBack();
                return [
                    'error' => [
                        429,
                        'TOO_MANY_REQUESTS',
                        "ขอรีเซ็ตรหัสผ่านบ่อยเกินกำหนด กรุณารอ {$safeWindow} นาทีแล้วลองใหม่",
                    ],
                ];
            }

            // ทำให้โทเค็นเก่าที่ยังไม่ถูกใช้หมดอายุทันทีเพื่อลดความเสี่ยงซ้อนทับ
            $this->db->prepare("
                UPDATE password_reset_tokens
                SET expires_at = NOW()
                WHERE users_id = :uid
                  AND used_at IS NULL
                  AND expires_at > NOW()
            ")->execute([':uid' => $userId]);

            $plainToken = bin2hex(random_bytes(32));
            $tokenHash  = hash('sha256', $plainToken);

            $stmtIns = $this->db->prepare("
                INSERT INTO password_reset_tokens (
                    users_id, token_hash, expires_at, used_at, request_ip, created_at
                ) VALUES (
                    :uid, :token_hash, DATE_ADD(NOW(), INTERVAL :ttl MINUTE), NULL, :ip, NOW()
                )
            ");
            $stmtIns->execute([
                ':uid'        => $userId,
                ':token_hash' => $tokenHash,
                ':ttl'        => $safeTtl,
                ':ip'         => $requestIp,
            ]);

            $tokenId = (int)$this->db->lastInsertId();

            $stmtGet = $this->db->prepare("
                SELECT expires_at
                FROM password_reset_tokens
                WHERE id_password_reset_tokens = :tid
                LIMIT 1
            ");
            $stmtGet->execute([':tid' => $tokenId]);
            $expiresAt = (string)$stmtGet->fetchColumn();

            $this->db->commit();

            return [
                'data' => [
                    'message' => 'หากบัญชีนี้อยู่ในระบบ ระบบได้ดำเนินการส่งคำแนะนำในการรีเซ็ตรหัสผ่านเรียบร้อยแล้ว',
                ],
                'mail' => [
                    'email'        => (string)$user['email'],
                    'display_name' => (string)$user['display_name'],
                    'token'        => $plainToken,
                    'expires_at'   => $expiresAt,
                ],
            ];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * POST /reset-password
     * ตรวจสอบโทเค็น อัปเดต password_hash ของผู้ใช้ และทำเครื่องหมาย used_at = NOW()
     */
    public function resetPasswordWithToken(string $plainToken, string $newPassword): array
    {
        $tokenHash = hash('sha256', $plainToken);

        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("
                SELECT
                    prt.id_password_reset_tokens,
                    prt.users_id,
                    prt.expires_at,
                    prt.used_at,
                    u.deleted_at,
                    u.active
                FROM password_reset_tokens prt
                JOIN users u ON u.id_users = prt.users_id
                WHERE prt.token_hash = :hash
                LIMIT 1
                FOR UPDATE
            ");
            $stmt->execute([':hash' => $tokenHash]);
            $row = $stmt->fetch();

            if (!$row) {
                $this->db->rollBack();
                return ['error' => [422, 'INVALID_TOKEN', 'โทเค็นรีเซ็ตรหัสผ่านไม่ถูกต้อง']];
            }

            if ($row['used_at'] !== null) {
                $this->db->rollBack();
                return ['error' => [422, 'TOKEN_ALREADY_USED', 'โทเค็นนี้ถูกใช้งานไปแล้ว กรุณาขอโทเค็นใหม่']];
            }

            if (strtotime((string)$row['expires_at']) <= time()) {
                $this->db->rollBack();
                return ['error' => [422, 'TOKEN_EXPIRED', 'โทเค็นรีเซ็ตรหัสผ่านหมดอายุแล้ว กรุณาขอใหม่อีกครั้ง']];
            }

            if ($row['deleted_at'] !== null || (int)$row['active'] !== 1) {
                $this->db->rollBack();
                return ['error' => [403, 'ACCOUNT_INACTIVE', 'บัญชีผู้ใช้นี้ไม่สามารถรีเซ็ตรหัสผ่านได้']];
            }

            $userId  = (int)$row['users_id'];
            $tokenId = (int)$row['id_password_reset_tokens'];

            $this->db->prepare("
                UPDATE users
                SET password_hash = :hash,
                    updated_at = NOW()
                WHERE id_users = :uid
            ")->execute([
                ':hash' => password_hash($newPassword, PASSWORD_BCRYPT),
                ':uid'  => $userId,
            ]);

            $this->db->prepare("
                UPDATE password_reset_tokens
                SET used_at = NOW()
                WHERE id_password_reset_tokens = :tid
            ")->execute([':tid' => $tokenId]);

            $this->db->commit();

            return [
                'data' => [
                    'reset'   => true,
                    'message' => 'รีเซ็ตรหัสผ่านเรียบร้อยแล้ว สามารถเข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที',
                ],
            ];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }
}
