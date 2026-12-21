<?php

declare(strict_types=1);

final class LocationConsentModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * บันทึกความยินยอมก่อนเริ่มสอบ หรือระหว่างสอบ
     */
    public function giveConsent(
        int $examId,
        int $userId,
        ?int $attemptId,
        string $consentVersion,
        ?string $ipAddress,
        ?string $userAgent
    ): array {
        $this->db->beginTransaction();
        try {
            $stmtExam = $this->db->prepare("
                SELECT id_exams, status, require_location_consent
                FROM exams
                WHERE id_exams = :eid
                    AND deleted_at IS NULL
                LIMIT 1
            ");
            $stmtExam->execute([':eid' => $examId]);
            $exam = $stmtExam->fetch();
            if (!$exam) {
                $this->db->rollBack();
                return ['error' => [404, 'EXAM_NOT_FOUND', 'ไม่พบข้อมูลชุดข้อสอบ']];
            }
            if ($exam['status'] !== 'published') {
                $this->db->rollBack();
                return ['error' => [422, 'EXAM_NOT_PUBLISHED', 'ชุดข้อสอบนี้ไม่ได้เปิดให้เข้าสอบ']];
            }
            if ((int)$exam['require_location_consent'] !== 1) {
                $this->db->rollBack();
                return ['error' => [422, 'LOCATION_NOT_REQUIRED', 'ชุดข้อสอบนี้ไม่จำเป็นต้องเก็บข้อมูลตำแหน่ง (GPS)']];
            }

            // ตรวจสิทธิ์และล็อกแถว exam_eligibilities เพื่อกัน race condition ตอนสร้าง Consent ครั้งแรกซ้อนกัน
            $stmtElig = $this->db->prepare("
                SELECT 1
                FROM exam_eligibilities
                WHERE exams_id = :eid
                    AND users_id = :uid
                    AND status = 'eligible'
                LIMIT 1
                FOR UPDATE
            ");
            $stmtElig->execute([':eid' => $examId, ':uid' => $userId]);
            if (!$stmtElig->fetchColumn()) {
                $this->db->rollBack();
                return ['error' => [403, 'NOT_ELIGIBLE', 'คุณไม่มีสิทธิ์เข้าสอบชุดข้อสอบนี้']];
            }

            if ($attemptId !== null) {
                $stmtAtt = $this->db->prepare("
                    SELECT id_attempts, status
                    FROM attempts
                    WHERE id_attempts = :aid
                        AND exams_id = :eid
                        AND users_id = :uid
                    LIMIT 1
                    FOR UPDATE
                ");
                $stmtAtt->execute([':aid' => $attemptId, ':eid' => $examId, ':uid' => $userId]);
                $att = $stmtAtt->fetch();
                if (!$att) {
                    $this->db->rollBack();
                    return ['error' => [404, 'ATTEMPT_NOT_FOUND', 'ไม่พบข้อมูลรอบการสอบ']];
                }
                if ($att['status'] !== 'in_progress') {
                    $this->db->rollBack();
                    return ['error' => [409, 'ATTEMPT_NOT_IN_PROGRESS', 'รอบการสอบสิ้นสุดแล้ว']];
                }
            }

            // ล็อกรายการยินยอมที่ยังใช้งานอยู่ (ถ้ามี) เพื่อป้องกันสร้างซ้ำซ้อน
            $stmtExist = $this->db->prepare("
                SELECT id_exam_location_consents
                FROM exam_location_consents
                WHERE exams_id = :eid
                    AND users_id = :uid
                    AND consent_given = 1
                    AND revoked_at IS NULL
                    AND (attempts_id <=> :aid)
                ORDER BY id_exam_location_consents DESC
                LIMIT 1
                FOR UPDATE
            ");
            $stmtExist->execute([':eid' => $examId, ':uid' => $userId, ':aid' => $attemptId]);
            $existingId = $stmtExist->fetchColumn();

            if ($existingId !== false) {
                $this->db->commit();
                return ['data' => ['consent' => $this->findConsentById((int)$existingId)]];
            }

            $safeVersion   = trim($consentVersion) !== '' ? mb_substr(trim($consentVersion), 0, 20) : 'v1';
            $safeUserAgent = $userAgent !== null ? mb_substr($userAgent, 0, 255) : null;

            $stmtIns = $this->db->prepare("
                INSERT INTO exam_location_consents (
                    exams_id, users_id, attempts_id, consent_version,
                    consent_given, consented_at, ip_address, user_agent
                ) VALUES (
                    :eid, :uid, :aid, :ver,
                    1, NOW(), :ip, :ua
                )
            ");
            $stmtIns->execute([
                ':eid' => $examId,
                ':uid' => $userId,
                ':aid' => $attemptId,
                ':ver' => $safeVersion,
                ':ip'  => $ipAddress,
                ':ua'  => $safeUserAgent,
            ]);

            $consentId = (int)$this->db->lastInsertId();
            $this->db->commit();

            return ['data' => ['consent' => $this->findConsentById($consentId)]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * เพิกถอนความยินยอม (ล็อกแถวด้วย FOR UPDATE และไม่เขียนทับ revoked_at เดิม)
     */
    public function revokeConsent(int $consentId, int $userId): array
    {
        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("
                SELECT id_exam_location_consents, revoked_at
                FROM exam_location_consents
                WHERE id_exam_location_consents = :cid
                  AND users_id = :uid
                LIMIT 1
                FOR UPDATE
            ");
            $stmt->execute([':cid' => $consentId, ':uid' => $userId]);
            $consent = $stmt->fetch();

            if (!$consent) {
                $this->db->rollBack();
                return ['error' => [404, 'CONSENT_NOT_FOUND', 'ไม่พบข้อมูลการให้ความยินยอม']];
            }

            if ($consent['revoked_at'] !== null) {
                $this->db->rollBack();
                return ['error' => [409, 'CONSENT_ALREADY_REVOKED', 'รายการนี้ถูกเพิกถอนความยินยอมไปแล้ว']];
            }

            $this->db->prepare("
                UPDATE exam_location_consents
                SET revoked_at = NOW()
                WHERE id_exam_location_consents = :cid
                  AND users_id = :uid
                  AND revoked_at IS NULL
            ")->execute([
                ':cid' => $consentId,
                ':uid' => $userId,
            ]);

            $this->db->commit();

            return ['data' => ['consent' => $this->findConsentById($consentId)]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * บันทึกพิกัดระหว่างสอบ (ล็อกแถว Attempt และ Consent ใน Transaction เดียวกัน)
     */
    public function logLocation(
        int $attemptId,
        int $userId,
        int $consentId,
        float $latitude,
        float $longitude,
        ?float $accuracyMeters,
        ?string $ipAddress
    ): array {
        if (
            !is_finite($latitude) || !is_finite($longitude)
            || $latitude < -90.0 || $latitude > 90.0
            || $longitude < -180.0 || $longitude > 180.0
        ) {
            return ['error' => [422, 'INVALID_COORDINATES', 'ค่าพิกัดละติจูดหรือลองจิจูดไม่ถูกต้อง']];
        }
        if ($accuracyMeters !== null && (!is_finite($accuracyMeters) || $accuracyMeters < 0.0 || $accuracyMeters > 100000.0)) {
            return ['error' => [422, 'INVALID_ACCURACY', 'ค่าความคลาดเคลื่อนต้องอยู่ระหว่าง 0 ถึง 100000 เมตร']];
        }

        $this->db->beginTransaction();
        try {
            $stmtAtt = $this->db->prepare("
                SELECT id_attempts, exams_id, users_id, status
                FROM attempts
                WHERE id_attempts = :aid
                    AND users_id = :uid
                LIMIT 1
                FOR UPDATE
            ");
            $stmtAtt->execute([':aid' => $attemptId, ':uid' => $userId]);
            $attempt = $stmtAtt->fetch();

            if (!$attempt) {
                $this->db->rollBack();
                return ['error' => [404, 'ATTEMPT_NOT_FOUND', 'ไม่พบข้อมูลรอบการสอบ']];
            }
            if ($attempt['status'] !== 'in_progress') {
                $this->db->rollBack();
                return ['error' => [409, 'ATTEMPT_NOT_IN_PROGRESS', 'รอบการสอบสิ้นสุดแล้ว ไม่สามารถบันทึกพิกัดได้']];
            }

            $examId = (int)$attempt['exams_id'];

            // ล็อกแถว Consent แถวเดียวกันกับเส้นทาง revokeConsent เพื่อกัน Race Condition
            $stmtConsent = $this->db->prepare("
                SELECT id_exam_location_consents, attempts_id, consent_given, revoked_at
                FROM exam_location_consents
                WHERE id_exam_location_consents = :cid
                    AND users_id = :uid
                    AND exams_id = :eid
                LIMIT 1
                FOR UPDATE
            ");
            $stmtConsent->execute([
                ':cid' => $consentId,
                ':uid' => $userId,
                ':eid' => $examId,
            ]);
            $consent = $stmtConsent->fetch();

            if (!$consent || (int)$consent['consent_given'] !== 1 || $consent['revoked_at'] !== null) {
                $this->db->rollBack();
                return ['error' => [403, 'CONSENT_INVALID_OR_REVOKED', 'ไม่พบสิทธิ์ยินยอมที่ใช้งานได้ หรือถูกเพิกถอนแล้ว']];
            }

            if ($consent['attempts_id'] !== null && (int)$consent['attempts_id'] !== $attemptId) {
                $this->db->rollBack();
                return ['error' => [422, 'CONSENT_ATTEMPT_MISMATCH', 'รหัสความยินยอมไม่ตรงกับรอบการสอบปัจจุบัน']];
            }

            // กันยิงพิกัดซ้ำถี่เกินไป (อย่างน้อยต้องห่างกัน 5 วินาทีต่อรอบสอบ)
            $stmtRecent = $this->db->prepare("
                SELECT 1
                FROM exam_location_logs
                WHERE attempts_id = :aid
                  AND captured_at >= DATE_SUB(NOW(), INTERVAL 5 SECOND)
                LIMIT 1
            ");
            $stmtRecent->execute([':aid' => $attemptId]);
            if ($stmtRecent->fetchColumn()) {
                $this->db->rollBack();
                return ['error' => [429, 'TOO_MANY_REQUESTS', 'ส่งข้อมูลตำแหน่งถี่เกินไป กรุณารอสักครู่']];
            }

            $stmtIns = $this->db->prepare("
                INSERT INTO exam_location_logs (
                    attempts_id, exams_id, users_id, consent_id,
                    latitude, longitude, accuracy_meters, ip_address, captured_at
                ) VALUES (
                    :aid, :eid, :uid, :cid,
                    :lat, :lng, :acc, :ip, NOW()
                )
            ");
            $stmtIns->execute([
                ':aid' => $attemptId,
                ':eid' => $examId,
                ':uid' => $userId,
                ':cid' => $consentId,
                ':lat' => round($latitude, 7),
                ':lng' => round($longitude, 7),
                ':acc' => $accuracyMeters !== null ? round($accuracyMeters, 2) : null,
                ':ip'  => $ipAddress,
            ]);

            $logId = (int)$this->db->lastInsertId();

            $stmtCap = $this->db->prepare("
                SELECT captured_at
                FROM exam_location_logs
                WHERE id_exam_location_logs = :id
                LIMIT 1
            ");
            $stmtCap->execute([':id' => $logId]);
            $capturedAt = (string)$stmtCap->fetchColumn();

            $this->db->commit();

            return ['data' => ['log_id' => $logId, 'captured_at' => $capturedAt]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    private function findConsentById(int $consentId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT
                id_exam_location_consents,
                exams_id,
                users_id,
                attempts_id,
                consent_version,
                consent_given,
                consented_at,
                revoked_at
            FROM exam_location_consents
            WHERE id_exam_location_consents = :cid
            LIMIT 1
        ");
        $stmt->execute([':cid' => $consentId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }
}
