<?php

declare(strict_types=1);

final class ExamControlEventModel
{
    private PDO $db;

    public const ALLOWED_EVENT_TYPES = [
        'force_exit',
        'pause',
        'resume',
        'extend_time',
        'close_early',
    ];

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * GET /exams/{id}/control-events
     * ดึงประวัติเหตุการณ์ควบคุมห้องสอบของชุดข้อสอบที่ระบุ
     */
    public function listByExam(int $examId, ?int $sectionId = null, ?string $eventType = null, int $limit = 50): array
    {
        $safeLimit = max(1, min(200, $limit));

        $sql = "
            SELECT
                ece.id_exam_control_events,
                ece.exams_id,
                ece.sections_id,
                ece.event_type,
                ece.minutes,
                ece.reason,
                ece.affected_attempts_count,
                ece.triggered_by,
                ece.triggered_at,
                u.display_name AS triggered_by_name,
                u.email AS triggered_by_email,
                s.section_no
            FROM exam_control_events ece
            LEFT JOIN users u ON u.id_users = ece.triggered_by
            LEFT JOIN sections s ON s.id_sections = ece.sections_id
            WHERE ece.exams_id = :eid
        ";

        $params = [':eid' => $examId];

        if ($sectionId !== null) {
            $sql .= " AND ece.sections_id = :sid";
            $params[':sid'] = $sectionId;
        }

        if ($eventType !== null && $eventType !== '') {
            $sql .= " AND ece.event_type = :etype";
            $params[':etype'] = $eventType;
        }

        $sql .= " ORDER BY ece.triggered_at DESC, ece.id_exam_control_events DESC LIMIT {$safeLimit}";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        $events = [];
        foreach ($stmt->fetchAll() as $r) {
            $events[] = [
                'id_exam_control_events'  => (int)$r['id_exam_control_events'],
                'exams_id'                => (int)$r['exams_id'],
                'sections_id'             => $r['sections_id'] !== null ? (int)$r['sections_id'] : null,
                'section_no'              => $r['section_no'],
                'event_type'              => $r['event_type'],
                'minutes'                 => $r['minutes'] !== null ? (int)$r['minutes'] : null,
                'reason'                  => $r['reason'],
                'affected_attempts_count' => (int)$r['affected_attempts_count'],
                'triggered_by'            => (int)$r['triggered_by'],
                'triggered_by_name'       => $r['triggered_by_name'],
                'triggered_by_email'      => $r['triggered_by_email'],
                'triggered_at'            => $r['triggered_at'],
            ];
        }

        return $events;
    }

    /**
     * POST /exams/{id}/control-events
     * สั่งควบคุมห้องสอบภายใต้ Transaction + FOR UPDATE และบันทึกเหตุการณ์ลง exam_control_events
     */
    public function triggerEvent(
        int $examId,
        ?int $sectionId,
        string $eventType,
        string $reason,
        int $actorUserId,
        ?int $minutes = null,
        ?array $attemptIds = null
    ): array {
        $this->db->beginTransaction();
        try {
            // ล็อกชุดข้อสอบเพื่อป้องกันการสั่งการพร้อมกันซ้อนทับ
            $stmtExam = $this->db->prepare("
                SELECT id_exams, status
                FROM exams
                WHERE id_exams = :eid
                    AND deleted_at IS NULL
                LIMIT 1
                FOR UPDATE
            ");
            $stmtExam->execute([':eid' => $examId]);
            $exam = $stmtExam->fetch();

            if (!$exam) {
                $this->db->rollBack();
                return ['error' => [404, 'EXAM_NOT_FOUND', 'ไม่พบชุดข้อสอบที่ระบุ']];
            }
            if ($exam['status'] !== 'published') {
                $this->db->rollBack();
                return ['error' => [422, 'EXAM_NOT_PUBLISHED', 'สามารถสั่งควบคุมห้องสอบได้เฉพาะชุดข้อสอบที่เปิดเผยแพร่แล้วเท่านั้น']];
            }

            if ($eventType === 'pause' && $minutes === null) {
                $minutes = 15;
            }

            if ($sectionId !== null) {
                $stmtSec = $this->db->prepare("
                    SELECT 1
                    FROM exam_sections
                    WHERE exams_id = :eid
                        AND sections_id = :sid
                    LIMIT 1
                ");
                $stmtSec->execute([':eid' => $examId, ':sid' => $sectionId]);
                if (!$stmtSec->fetchColumn()) {
                    $this->db->rollBack();
                    return ['error' => [404, 'EXAM_SECTION_NOT_FOUND', 'กลุ่มเรียนนี้ไม่ได้ผูกกับชุดข้อสอบที่ระบุ']];
                }
            }

            // ค้นหาและล็อก Attempt เป้าหมายที่กำลังทำอยู่ (in_progress)
            $sqlAtt = "
                SELECT
                    id_attempts,
                    exams_id,
                    users_id,
                    sections_id,
                    course_offerings_id,
                    exam_eligibilities_id,
                    exam_eligibility_grant_id,
                    attempt_no,
                    status,
                    deadline_at
                FROM attempts
                WHERE exams_id = ?
                    AND status = 'in_progress'
            ";
            $params = [$examId];

            if ($sectionId !== null) {
                $sqlAtt .= " AND sections_id = ?";
                $params[] = $sectionId;
            }

            if ($attemptIds !== null && $attemptIds !== []) {
                $ph = implode(',', array_fill(0, count($attemptIds), '?'));
                $sqlAtt .= " AND id_attempts IN ({$ph})";
                $params = array_merge($params, array_values(array_unique($attemptIds)));
            }

            $sqlAtt .= " ORDER BY id_attempts ASC FOR UPDATE";

            $stmtAtt = $this->db->prepare($sqlAtt);
            $stmtAtt->execute($params);
            $targets = $stmtAtt->fetchAll();

            $affectedCount = count($targets);

            // บันทึกเหตุการณ์ลง exam_control_events ก่อนเพื่อให้ได้ eventId ที่ Trigger ตรวจสอบได้
            $stmtEv = $this->db->prepare("
                INSERT INTO exam_control_events (
                    exams_id, sections_id, event_type, minutes, reason,
                    affected_attempts_count, triggered_by, triggered_at
                ) VALUES (
                    :eid, :sid, :etype, :minutes, :reason,
                    :count, :by_user, NOW()
                )
            ");
            $stmtEv->execute([
                ':eid'     => $examId,
                ':sid'     => $sectionId,
                ':etype'   => $eventType,
                ':minutes' => $minutes,
                ':reason'  => $reason,
                ':count'   => $affectedCount,
                ':by_user' => $actorUserId,
            ]);
            $eventId = (int)$this->db->lastInsertId();

            $attemptModel = $eventType === 'close_early' ? new AttemptModel() : null;

            $affectedAttemptIds = [];
            foreach ($targets as $t) {
                $aid = (int)$t['id_attempts'];
                $affectedAttemptIds[] = $aid;

                if ($eventType === 'force_exit') {
                    $this->db->prepare("
                        UPDATE attempts
                        SET reentry_required = 1,
                            forced_out_at = NOW(),
                            control_event_id = :ev_id
                        WHERE id_attempts = :aid
                    ")->execute([
                        ':ev_id' => $eventId,
                        ':aid'   => $aid,
                    ]);
                } elseif ($eventType === 'pause') {
                    $pauseMins = max(1, $minutes ?? 15);
                    $this->db->prepare("
                        UPDATE attempts
                        SET locked_until = DATE_ADD(NOW(), INTERVAL :mins_lock MINUTE),
                            deadline_at = DATE_ADD(deadline_at, INTERVAL :mins_deadline MINUTE),
                            control_event_id = :ev_id
                        WHERE id_attempts = :aid
                            AND (locked_until IS NULL OR locked_until <= NOW())
                    ")->execute([
                        ':mins_lock'     => $pauseMins,
                        ':mins_deadline' => $pauseMins,
                        ':ev_id'         => $eventId,
                        ':aid'           => $aid,
                    ]);
                } elseif ($eventType === 'resume') {
                    $this->db->prepare("
                    UPDATE attempts
                    SET deadline_at = CASE
                            WHEN locked_until IS NOT NULL AND locked_until > NOW()
                            THEN GREATEST(
                                started_at,
                                DATE_SUB(deadline_at, INTERVAL TIMESTAMPDIFF(SECOND, NOW(), locked_until) SECOND)
                            )
                            ELSE deadline_at
                        END,
                        locked_until = NULL,
                        control_event_id = :ev_id
                    WHERE id_attempts = :aid
                    ")->execute([
                        ':ev_id' => $eventId,
                        ':aid'   => $aid,
                    ]);
                } elseif ($eventType === 'extend_time') {
                    $extraMins = max(1, $minutes ?? 10);
                    $this->db->prepare("
                        UPDATE attempts
                        SET deadline_at = DATE_ADD(deadline_at, INTERVAL :mins MINUTE),
                            control_event_id = :ev_id
                        WHERE id_attempts = :aid
                    ")->execute([
                        ':mins'  => $extraMins,
                        ':ev_id' => $eventId,
                        ':aid'   => $aid,
                    ]);
                } elseif ($eventType === 'close_early') {
                    $res = $attemptModel->finalizeAttemptSubmission(
                        $t,
                        true,
                        null,
                        null,
                        $actorUserId,
                        true
                    );
                    if (isset($res['error'])) {
                        $this->db->rollBack();
                        return $res;
                    }

                    $this->db->prepare("
                        UPDATE attempts
                        SET control_event_id = :ev_id
                        WHERE id_attempts = :aid
                    ")->execute([
                        ':ev_id' => $eventId,
                        ':aid'   => $aid,
                    ]);
                }
            }

            $shouldRecalcStats = false;
            if ($eventType === 'close_early' && $sectionId === null && $attemptIds === null) {
                $stmtCloseExam = $this->db->prepare("
                    UPDATE exams
                    SET status = 'closed',
                        updated_at = NOW()
                    WHERE id_exams = :eid
                      AND status = 'published'
                ");
                $stmtCloseExam->execute([':eid' => $examId]);
                $shouldRecalcStats = $stmtCloseExam->rowCount() > 0;
            }

            $this->db->commit();

            if ($shouldRecalcStats) {
                (new ReportStatisticsModel())->recalculateAutoStatistics($examId, $actorUserId);
            }

            return [
                'data' => [
                    'control_event'        => $this->findById($eventId),
                    'affected_attempt_ids' => $affectedAttemptIds,
                ],
            ];
        } catch (PDOException $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            if ($e->getCode() === '45000') {
                return ['error' => [422, 'CONTROL_EVENT_REJECTED', $e->getMessage()]];
            }
            throw $e;
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    public function findById(int $eventId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT
                ece.*,
                u.display_name AS triggered_by_name,
                u.email AS triggered_by_email,
                s.section_no
            FROM exam_control_events ece
            LEFT JOIN users u ON u.id_users = ece.triggered_by
            LEFT JOIN sections s ON s.id_sections = ece.sections_id
            WHERE ece.id_exam_control_events = :id
            LIMIT 1
        ");
        $stmt->execute([':id' => $eventId]);
        $r = $stmt->fetch();

        if (!$r) {
            return null;
        }

        return [
            'id_exam_control_events'  => (int)$r['id_exam_control_events'],
            'exams_id'                => (int)$r['exams_id'],
            'sections_id'             => $r['sections_id'] !== null ? (int)$r['sections_id'] : null,
            'section_no'              => $r['section_no'],
            'event_type'              => $r['event_type'],
            'minutes'                 => $r['minutes'] !== null ? (int)$r['minutes'] : null,
            'reason'                  => $r['reason'],
            'affected_attempts_count' => (int)$r['affected_attempts_count'],
            'triggered_by'            => (int)$r['triggered_by'],
            'triggered_by_name'       => $r['triggered_by_name'],
            'triggered_by_email'      => $r['triggered_by_email'],
            'triggered_at'            => $r['triggered_at'],
        ];
    }
}
