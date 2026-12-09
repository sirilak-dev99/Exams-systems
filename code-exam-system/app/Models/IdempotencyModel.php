<?php

declare(strict_types=1);

final class IdempotencyModel
{
    private PDO $db;
    private const TTL_HOURS = 24;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * คืน ['replay' => array{status:int, payload:mixed, error:mixed}] หากทำเสร็จแล้วหรือกำลังทำอยู่
     * หรือคืน ['record_id' => int] หากจองคีย์ใหม่สำเร็จ
     */
    public function claimOrFetch(
        int $userId,
        int $attemptId,
        string $actionType,
        string $idempotencyKey,
        string $requestHash
    ): array {
        $nowStr     = date('Y-m-d H:i:s');
        $expiresStr = date('Y-m-d H:i:s', time() + (self::TTL_HOURS * 3600));

        // ล้างคีย์ที่หมดอายุแล้วเฉพาะของ scope นี้ก่อน เพื่อกันค้าง
        $this->db->prepare("
            DELETE FROM idempotency_keys
            WHERE users_id = :uid
              AND attempts_id = :aid
              AND action_type = :act
              AND idempotency_key = :ikey
              AND expires_at <= :now_exp
        ")->execute([
            ':uid'     => $userId,
            ':aid'     => $attemptId,
            ':act'     => $actionType,
            ':ikey'    => $idempotencyKey,
            ':now_exp' => $nowStr,
        ]);

        try {
            $stmt = $this->db->prepare("
                INSERT INTO idempotency_keys (
                    users_id, attempts_id, action_type, idempotency_key,
                    request_hash, status, expires_at
                ) VALUES (
                    :uid, :aid, :act, :ikey,
                    :rhash, 'processing', :exp_at
                )
            ");
            $stmt->execute([
                ':uid'   => $userId,
                ':aid'   => $attemptId,
                ':act'   => $actionType,
                ':ikey'  => $idempotencyKey,
                ':rhash' => $requestHash,
                ':exp_at' => $expiresStr,
            ]);

            return ['record_id' => (int)$this->db->lastInsertId()];
        } catch (PDOException $e) {
            if ((string)$e->getCode() !== '23000') {
                throw $e;
            }
        }

        // กรณีมีคีย์อยู่แล้ว: ดึงมาตรวจ hash และสถานะ
        $sel = $this->db->prepare("
            SELECT id_idempotency_keys, request_hash, status, http_status, response_body
            FROM idempotency_keys
            WHERE users_id = :uid
              AND attempts_id = :aid
              AND action_type = :act
              AND idempotency_key = :ikey
            LIMIT 1
        ");
        $sel->execute([
            ':uid'  => $userId,
            ':aid'  => $attemptId,
            ':act'  => $actionType,
            ':ikey' => $idempotencyKey,
        ]);
        $row = $sel->fetch();

        if (!$row) {
            return ['record_id' => 0];
        }

        if (!hash_equals((string)$row['request_hash'], $requestHash)) {
            return [
                'replay' => [
                    'status'  => 409,
                    'payload' => null,
                    'error'   => [
                        'code'    => 'IDEMPOTENCY_KEY_CONFLICT',
                        'message' => 'Idempotency-Key นี้ถูกใช้กับข้อมูลคำขออื่นไปแล้ว',
                    ],
                ],
            ];
        }

        if ($row['status'] === 'completed' && $row['response_body'] !== null) {
            $decoded = json_decode((string)$row['response_body'], true);
            return [
                'replay' => [
                    'status'  => (int)($row['http_status'] ?? 200),
                    'payload' => is_array($decoded) && array_key_exists('data', $decoded) ? $decoded['data'] : null,
                    'error'   => is_array($decoded) && array_key_exists('error', $decoded) ? $decoded['error'] : null,
                ],
            ];
        }

        if ($row['status'] === 'processing') {
            return [
                'replay' => [
                    'status'  => 409,
                    'payload' => null,
                    'error'   => [
                        'code'    => 'IDEMPOTENCY_IN_PROGRESS',
                        'message' => 'คำขอเดิมที่มี Idempotency-Key นี้กำลังประมวลผลอยู่',
                    ],
                ],
            ];
        }

        // กรณี status = 'failed' ให้ยึดคีย์กลับมาทำใหม่ได้
        $this->db->prepare("
            UPDATE idempotency_keys
            SET status = 'processing', request_hash = :rhash, expires_at = :exp_at
            WHERE id_idempotency_keys = :id
        ")->execute([
            ':rhash'  => $requestHash,
            ':exp_at' => $expiresStr,
            ':id'     => (int)$row['id_idempotency_keys'],
        ]);

        return ['record_id' => (int)$row['id_idempotency_keys']];
    }

    public function markCompleted(int $recordId, int $httpStatus, mixed $data, mixed $error): void
    {
        if ($recordId <= 0) {
            return;
        }
        $body = json_encode(['data' => $data, 'error' => $error], JSON_UNESCAPED_UNICODE);
        $this->db->prepare("
            UPDATE idempotency_keys
            SET status = 'completed',
                http_status = :code,
                response_body = :body
            WHERE id_idempotency_keys = :id
        ")->execute([
            ':code' => $httpStatus,
            ':body' => $body,
            ':id'   => $recordId,
        ]);
    }

    public function releaseFailed(int $recordId): void
    {
        if ($recordId <= 0) {
            return;
        }
        $this->db->prepare("
            UPDATE idempotency_keys
            SET status = 'failed'
            WHERE id_idempotency_keys = :id
        ")->execute([':id' => $recordId]);
    }
}