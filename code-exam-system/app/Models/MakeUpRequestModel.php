<?php

declare(strict_types=1);

final class MakeUpRequestModel
{
    private PDO $db;

    public const ALLOWED_FORMATS    = ['same', 'child'];
    public const ALLOWED_GRANT_TYPES = ['normal', 'make_up', 'late', 'legacy'];

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * GET /me/make-up-requests
     * รายการคำร้องขอสอบซ่อมของนิสิตที่ล็อกอินอยู่
     */
    public function listMine(int $userId, ?int $examId = null): array
    {
        $sql = "
            SELECT
                mur.id_exam_make_up_requests,
                mur.exam_eligibilities_id,
                mur.requested_format,
                mur.requested_child_exam_id,
                mur.request_reason,
                mur.evidence_file,
                mur.status,
                mur.reviewed_by,
                mur.reviewed_at,
                mur.review_note,
                mur.resulting_eligibility_id,
                mur.resulting_grant_id,
                mur.created_at,
                mur.updated_at,
                ee.exams_id,
                ee.sections_id,
                ee.course_offerings_id,
                e.title AS exam_title,
                e.kind AS exam_kind,
                e.courses_id,
                c.code AS course_code,
                c.name AS course_name,
                s.section_no,
                ce.title AS child_exam_title,
                rev.display_name AS reviewer_name
            FROM exam_make_up_requests mur
            JOIN exam_eligibilities ee ON ee.id_exam_eligibilities = mur.exam_eligibilities_id
            JOIN exams e ON e.id_exams = ee.exams_id
            JOIN courses c ON c.id_courses = e.courses_id
            JOIN sections s ON s.id_sections = ee.sections_id
            LEFT JOIN exams ce ON ce.id_exams = mur.requested_child_exam_id
            LEFT JOIN users rev ON rev.id_users = mur.reviewed_by
            WHERE ee.users_id = :uid
        ";

        $params = [':uid' => $userId];

        if ($examId !== null) {
            $sql .= " AND ee.exams_id = :eid";
            $params[':eid'] = $examId;
        }

        $sql .= " ORDER BY mur.created_at DESC, mur.id_exam_make_up_requests DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        $items = [];
        foreach ($stmt->fetchAll() as $r) {
            $items[] = [
                'id_exam_make_up_requests' => (int)$r['id_exam_make_up_requests'],
                'exam_eligibilities_id'    => (int)$r['exam_eligibilities_id'],
                'exams_id'                 => (int)$r['exams_id'],
                'exam_title'               => $r['exam_title'],
                'exam_kind'                => $r['exam_kind'],
                'courses_id'               => (int)$r['courses_id'],
                'course_code'              => $r['course_code'],
                'course_name'              => $r['course_name'],
                'sections_id'              => (int)$r['sections_id'],
                'section_no'               => $r['section_no'],
                'requested_format'         => $r['requested_format'],
                'requested_child_exam_id'  => $r['requested_child_exam_id'] !== null ? (int)$r['requested_child_exam_id'] : null,
                'child_exam_title'         => $r['child_exam_title'],
                'request_reason'           => $r['request_reason'],
                'evidence_file'            => $r['evidence_file'],
                'status'                   => $r['status'],
                'reviewed_by'              => $r['reviewed_by'] !== null ? (int)$r['reviewed_by'] : null,
                'reviewer_name'            => $r['reviewer_name'],
                'reviewed_at'              => $r['reviewed_at'],
                'review_note'              => $r['review_note'],
                'resulting_eligibility_id' => $r['resulting_eligibility_id'] !== null ? (int)$r['resulting_eligibility_id'] : null,
                'resulting_grant_id'       => $r['resulting_grant_id'] !== null ? (int)$r['resulting_grant_id'] : null,
                'created_at'               => $r['created_at'],
                'updated_at'               => $r['updated_at'],
            ];
        }

        return $items;
    }
    /**
     * POST /me/make-up-requests
     * นิสิตยื่นคำร้องขอสอบซ่อม (รองรับทั้งส่ง eligibility_id หรือ exams_id)
     */
    public function createRequest(int $userId, array $data): array
    {
        $this->db->beginTransaction();
        try {
            if (!empty($data['exam_eligibilities_id'])) {
                $stmtElig = $this->db->prepare("
                    SELECT ee.id_exam_eligibilities, ee.exams_id, ee.sections_id, ee.course_offerings_id, ee.status
                    FROM exam_eligibilities ee
                    WHERE ee.id_exam_eligibilities = :elig_id
                      AND ee.users_id = :uid
                    LIMIT 1
                    FOR UPDATE
                ");
                $stmtElig->execute([
                    ':elig_id' => (int)$data['exam_eligibilities_id'],
                    ':uid'     => $userId,
                ]);
            } else {
                $stmtElig = $this->db->prepare("
                    SELECT ee.id_exam_eligibilities, ee.exams_id, ee.sections_id, ee.course_offerings_id, ee.status
                    FROM exam_eligibilities ee
                    WHERE ee.exams_id = :eid
                      AND ee.users_id = :uid
                    LIMIT 1
                    FOR UPDATE
                ");
                $stmtElig->execute([
                    ':eid' => (int)$data['exams_id'],
                    ':uid' => $userId,
                ]);
            }

            $elig = $stmtElig->fetch();
            if (!$elig) {
                $this->db->rollBack();
                return ['error' => [404, 'ELIGIBILITY_NOT_FOUND', 'ไม่พบสิทธิ์การเข้าสอบของนิสิตในชุดข้อสอบที่ระบุ']];
            }

            if ((string)$elig['status'] !== 'eligible') {
                $this->db->rollBack();
                return ['error' => [422, 'ELIGIBILITY_REVOKED', 'สิทธิ์การเข้าสอบนี้ถูกเพิกถอนแล้ว ไม่สามารถยื่นคำร้องสอบซ่อมได้']];
            }

            $eligibilityId = (int)$elig['id_exam_eligibilities'];
            $parentExamId  = (int)$elig['exams_id'];
            $sectionId     = $elig['sections_id'] !== null ? (int)$elig['sections_id'] : null;

            // ตรวจคำร้อง pending ซ้ำ
            $stmtPending = $this->db->prepare("
                SELECT id_exam_make_up_requests
                FROM exam_make_up_requests
                WHERE exam_eligibilities_id = :elig_id
                  AND status = 'pending'
                LIMIT 1
            ");
            $stmtPending->execute([':elig_id' => $eligibilityId]);
            if ($stmtPending->fetchColumn()) {
                $this->db->rollBack();
                return ['error' => [409, 'PENDING_REQUEST_EXISTS', 'มีคำร้องขอสอบซ่อมที่อยู่ระหว่างรอพิจารณาอยู่แล้ว']];
            }

            $format       = (string)$data['requested_format'];
            $childExamId  = $data['requested_child_exam_id'] ?? null;

            if ($format === 'child') {
                $stmtChild = $this->db->prepare("
                    SELECT id_exams, parent_exam_id
                    FROM exams
                    WHERE id_exams = :cid
                      AND deleted_at IS NULL
                    LIMIT 1
                ");
                $stmtChild->execute([':cid' => (int)$childExamId]);
                $childExam = $stmtChild->fetch();
                if (!$childExam) {
                    $this->db->rollBack();
                    return ['error' => [404, 'CHILD_EXAM_NOT_FOUND', 'ไม่พบชุดข้อสอบสำรอง/ชุดลูกที่ระบุ']];
                }
            } else {
                $childExamId = null;
            }

            $stmtIns = $this->db->prepare("
                INSERT INTO exam_make_up_requests (
                    exam_eligibilities_id, requested_format, requested_child_exam_id,
                    request_reason, evidence_file, status,
                    created_at, updated_at
                ) VALUES (
                    :elig_id, :format, :child_exam_id,
                    :reason, :evidence_file, 'pending',
                    NOW(), NOW()
                )
            ");
            $stmtIns->execute([
                ':elig_id'       => $eligibilityId,
                ':format'        => $format,
                ':child_exam_id' => $childExamId,
                ':reason'        => $data['request_reason'],
                ':evidence_file' => $data['evidence_file'],
            ]);

            $newId = (int)$this->db->lastInsertId();

            // ดึงรายชื่อผู้สอนประจำกลุ่มเรียน (section_staff) ของ sections_id ก่อน commit
            $staffUserIds = [];
            if ($sectionId !== null && $sectionId > 0) {
                $stmtStaff = $this->db->prepare("
                    SELECT DISTINCT ss.user_id
                    FROM section_staff ss
                    JOIN users u ON u.id_users = ss.user_id
                    WHERE ss.section_id = :sid
                      AND u.deleted_at IS NULL
                      AND u.active = 1
                ");
                $stmtStaff->execute([':sid' => $sectionId]);
                $staffUserIds = array_map('intval', $stmtStaff->fetchAll(PDO::FETCH_COLUMN));
            }

            $this->db->commit();

            // ส่งแจ้งเตือนประเภท makeup_request ให้ผู้สอนประจำกลุ่มเรียนหลัง commit สำเร็จ
            if ($staffUserIds !== []) {
                $meModel = new MeModel();
                foreach ($staffUserIds as $staffUserId) {
                    if ($staffUserId > 0) {
                        $meModel->createNotification(
                            $staffUserId,
                            'makeup_request',
                            'มีคำร้องขอสอบซ่อมใหม่',
                            "มีคำร้องขอสอบซ่อม #{$newId} สำหรับชุดข้อสอบ #{$parentExamId} รอการพิจารณา",
                            "/exams/{$parentExamId}/make-up-requests",
                            'exam_make_up_requests',
                            $newId
                        );
                    }
                }
            }

            return ['data' => ['make_up_request' => $this->findById($newId)]];
        } catch (PDOException $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            if ($e->getCode() === '23000') {
                return ['error' => [409, 'PENDING_REQUEST_EXISTS', 'มีคำร้องขอสอบซ่อมที่อยู่ระหว่างรอพิจารณาอยู่แล้ว']];
            }
            if ($e->getCode() === '45000') {
                return ['error' => [422, 'TRIGGER_VALIDATION_FAILED', $e->getMessage()]];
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
     * POST /me/make-up-requests/{id}/cancel
     * นิสิตยกเลิกคำร้องของตนเองเฉพาะที่ยังเป็น pending
     */
    public function cancelMine(int $requestId, int $userId): array
    {
        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("
                SELECT mur.id_exam_make_up_requests, mur.status, ee.users_id
                FROM exam_make_up_requests mur
                JOIN exam_eligibilities ee ON ee.id_exam_eligibilities = mur.exam_eligibilities_id
                WHERE mur.id_exam_make_up_requests = :rid
                LIMIT 1
                FOR UPDATE
            ");
            $stmt->execute([':rid' => $requestId]);
            $row = $stmt->fetch();

            if (!$row) {
                $this->db->rollBack();
                return ['error' => [404, 'REQUEST_NOT_FOUND', 'ไม่พบคำร้องขอสอบซ่อมที่ระบุ']];
            }

            if ((int)$row['users_id'] !== $userId) {
                $this->db->rollBack();
                return ['error' => [403, 'FORBIDDEN', 'ไม่มีสิทธิ์ยกเลิกคำร้องของผู้อื่น']];
            }

            if ((string)$row['status'] !== 'pending') {
                $this->db->rollBack();
                return ['error' => [422, 'INVALID_STATUS_TRANSITION', 'ยกเลิกได้เฉพาะคำร้องที่อยู่ระหว่างรอพิจารณา (pending) เท่านั้น']];
            }

            $this->db->prepare("
                UPDATE exam_make_up_requests
                SET status = 'cancelled',
                    updated_at = NOW()
                WHERE id_exam_make_up_requests = :rid
            ")->execute([':rid' => $requestId]);

            $this->db->commit();

            return ['data' => ['make_up_request' => $this->findById($requestId)]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * GET /exams/{id}/make-up-requests
     * รายการคำร้องขอสอบซ่อมของชุดข้อสอบ (สำหรับอาจารย์/แอดมิน)
     */
    public function listByExam(int $examId, ?string $status = null): array
    {
        $sql = "
            SELECT
                mur.id_exam_make_up_requests,
                mur.exam_eligibilities_id,
                mur.requested_format,
                mur.requested_child_exam_id,
                mur.request_reason,
                mur.evidence_file,
                mur.status,
                mur.reviewed_by,
                mur.reviewed_at,
                mur.review_note,
                mur.resulting_eligibility_id,
                mur.resulting_grant_id,
                mur.created_at,
                mur.updated_at,
                ee.exams_id,
                ee.sections_id,
                ee.course_offerings_id,
                s.section_no,
                u.id_users AS student_id,
                u.student_code,
                u.display_name AS student_name,
                u.email AS student_email,
                ce.title AS child_exam_title,
                rev.display_name AS reviewer_name
            FROM exam_make_up_requests mur
            JOIN exam_eligibilities ee ON ee.id_exam_eligibilities = mur.exam_eligibilities_id
            JOIN users u ON u.id_users = ee.users_id
            JOIN sections s ON s.id_sections = ee.sections_id
            LEFT JOIN exams ce ON ce.id_exams = mur.requested_child_exam_id
            LEFT JOIN users rev ON rev.id_users = mur.reviewed_by
            WHERE ee.exams_id = :eid
        ";

        $params = [':eid' => $examId];

        if ($status !== null && $status !== '') {
            $sql .= " AND mur.status = :status";
            $params[':status'] = $status;
        }

        $sql .= " ORDER BY FIELD(mur.status, 'pending', 'approved', 'rejected', 'cancelled'), mur.created_at DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        $items = [];
        foreach ($stmt->fetchAll() as $r) {
            $items[] = [
                'id_exam_make_up_requests' => (int)$r['id_exam_make_up_requests'],
                'exam_eligibilities_id'    => (int)$r['exam_eligibilities_id'],
                'exams_id'                 => (int)$r['exams_id'],
                'sections_id'              => (int)$r['sections_id'],
                'section_no'               => $r['section_no'],
                'student'                  => [
                    'id_users'     => (int)$r['student_id'],
                    'student_code' => $r['student_code'],
                    'display_name' => $r['student_name'],
                    'email'        => $r['student_email'],
                ],
                'requested_format'         => $r['requested_format'],
                'requested_child_exam_id'  => $r['requested_child_exam_id'] !== null ? (int)$r['requested_child_exam_id'] : null,
                'child_exam_title'         => $r['child_exam_title'],
                'request_reason'           => $r['request_reason'],
                'evidence_file'            => $r['evidence_file'],
                'status'                   => $r['status'],
                'reviewed_by'              => $r['reviewed_by'] !== null ? (int)$r['reviewed_by'] : null,
                'reviewer_name'            => $r['reviewer_name'],
                'reviewed_at'              => $r['reviewed_at'],
                'review_note'              => $r['review_note'],
                'resulting_eligibility_id' => $r['resulting_eligibility_id'] !== null ? (int)$r['resulting_eligibility_id'] : null,
                'resulting_grant_id'       => $r['resulting_grant_id'] !== null ? (int)$r['resulting_grant_id'] : null,
                'created_at'               => $r['created_at'],
                'updated_at'               => $r['updated_at'],
            ];
        }

        return $items;
    }

    /**
     * POST /make-up-requests/{id}/review
     * พิจารณาอนุมัติหรือปฏิเสธคำร้องขอสอบซ่อม (เมื่ออนุมัติจะสร้าง Grant ใน exam_eligibility_grants อัตโนมัติ)
     */
    public function reviewRequest(int $requestId, string $decision, int $reviewerId, array $grantOptions = []): array
    {
        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("
                SELECT
                    mur.*,
                    ee.users_id,
                    ee.exams_id,
                    ee.sections_id,
                    ee.course_offerings_id,
                    ee.status AS eligibility_status
                FROM exam_make_up_requests mur
                JOIN exam_eligibilities ee ON ee.id_exam_eligibilities = mur.exam_eligibilities_id
                WHERE mur.id_exam_make_up_requests = :rid
                LIMIT 1
                FOR UPDATE
            ");
            $stmt->execute([':rid' => $requestId]);
            $req = $stmt->fetch();

            if (!$req) {
                $this->db->rollBack();
                return ['error' => [404, 'REQUEST_NOT_FOUND', 'ไม่พบคำร้องขอสอบซ่อมที่ระบุ']];
            }

            if ((string)$req['status'] !== 'pending') {
                $this->db->rollBack();
                return ['error' => [422, 'REQUEST_ALREADY_REVIEWED', 'คำร้องนี้ได้รับการพิจารณาไปแล้ว']];
            }

            $reviewNote = $grantOptions['review_note'] ?? null;

            if ($decision === 'rejected') {
                $this->db->prepare("
                    UPDATE exam_make_up_requests
                    SET status = 'rejected',
                        reviewed_by = :rev_by,
                        reviewed_at = NOW(),
                        review_note = :note,
                        resulting_eligibility_id = NULL,
                        resulting_grant_id = NULL,
                        updated_at = NOW()
                    WHERE id_exam_make_up_requests = :rid
                ")->execute([
                    ':rev_by' => $reviewerId,
                    ':note'   => $reviewNote,
                    ':rid'    => $requestId,
                ]);

                $this->db->commit();
                return ['data' => ['make_up_request' => $this->findById($requestId)]];
            }

            // กรณี approved: กำหนด eligibility เป้าหมาย (ชุดเดิมหรือชุดลูก)
            $targetEligibilityId = (int)$req['exam_eligibilities_id'];
            if ((string)$req['requested_format'] === 'child' && $req['requested_child_exam_id'] !== null) {
                $childExamId = (int)$req['requested_child_exam_id'];
                $targetEligibilityId = $this->ensureChildEligibility(
                    $childExamId,
                    (int)$req['users_id'],
                    (int)$req['sections_id'],
                    (int)$req['course_offerings_id'],
                    $reviewNote
                );
            } else {
                if ((string)$req['eligibility_status'] !== 'eligible') {
                    $this->db->prepare("
                        UPDATE exam_eligibilities
                        SET status = 'eligible'
                        WHERE id_exam_eligibilities = :eid
                    ")->execute([':eid' => $targetEligibilityId]);
                }
            }

            $grantType      = $grantOptions['grant_type'] ?? 'make_up';
            $openAt         = $grantOptions['open_at'] ?? null;
            $closeAt        = $grantOptions['close_at'] ?? null;
            $maxAttempts    = $grantOptions['max_attempts'] ?? 1;
            $gracePeriodMin = $grantOptions['grace_period_min'] ?? null;
            $reason         = $grantOptions['reason'] ?? ($reviewNote ?: 'อนุมัติคำร้องขอสอบซ่อม #' . $requestId);

            $stmtGrant = $this->db->prepare("
                INSERT INTO exam_eligibility_grants (
                    exam_eligibilities_id, grant_type, status,
                    open_at, close_at, max_attempts, grace_period_min,
                    grant_source, reason, approved_by, approved_at, created_at
                ) VALUES (
                    :elig_id, :grant_type, 'active',
                    :open_at, :close_at, :max_attempts, :grace_min,
                    'request', :reason, :approved_by, NOW(), NOW()
                )
            ");
            $stmtGrant->execute([
                ':elig_id'     => $targetEligibilityId,
                ':grant_type'  => $grantType,
                ':open_at'     => $openAt,
                ':close_at'    => $closeAt,
                ':max_attempts' => $maxAttempts,
                ':grace_min'   => $gracePeriodMin,
                ':reason'      => $reason,
                ':approved_by' => $reviewerId,
            ]);

            $grantId = (int)$this->db->lastInsertId();

            $this->db->prepare("
                UPDATE exam_make_up_requests
                SET status = 'approved',
                    reviewed_by = :rev_by,
                    reviewed_at = NOW(),
                    review_note = :note,
                    resulting_eligibility_id = :res_elig_id,
                    resulting_grant_id = :res_grant_id,
                    updated_at = NOW()
                WHERE id_exam_make_up_requests = :rid
            ")->execute([
                ':rev_by'       => $reviewerId,
                ':note'         => $reviewNote,
                ':res_elig_id'  => $targetEligibilityId,
                ':res_grant_id' => $grantId,
                ':rid'          => $requestId,
            ]);

            $this->db->commit();

            return [
                'data' => [
                    'make_up_request' => $this->findById($requestId),
                    'grant'           => $this->findGrantById($grantId),
                ],
            ];
        } catch (PDOException $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            if ($e->getCode() === '45000') {
                return ['error' => [422, 'TRIGGER_VALIDATION_FAILED', $e->getMessage()]];
            }
            throw $e;
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    private function ensureChildEligibility(
        int $childExamId,
        int $userId,
        int $sectionId,
        int $courseOfferingId,
        ?string $note
    ): int {
        // ตรวจสอบว่าชุดข้อสอบลูกผูกกับ section นี้ใน exam_sections แล้วหรือยัง
        $stmtEs = $this->db->prepare("
            SELECT 1
            FROM exam_sections
            WHERE exams_id = :eid
              AND sections_id = :sid
            LIMIT 1
        ");
        $stmtEs->execute([':eid' => $childExamId, ':sid' => $sectionId]);
        if (!$stmtEs->fetchColumn()) {
            $this->db->prepare("
                INSERT IGNORE INTO exam_sections (exams_id, sections_id, course_offerings_id)
                VALUES (:eid, :sid, :co_id)
            ")->execute([
                ':eid'   => $childExamId,
                ':sid'   => $sectionId,
                ':co_id' => $courseOfferingId,
            ]);
        }

        $stmtFind = $this->db->prepare("
            SELECT id_exam_eligibilities
            FROM exam_eligibilities
            WHERE exams_id = :eid
              AND users_id = :uid
            LIMIT 1
            FOR UPDATE
        ");
        $stmtFind->execute([':eid' => $childExamId, ':uid' => $userId]);
        $existingId = $stmtFind->fetchColumn();

        if ($existingId !== false) {
            $eid = (int)$existingId;
            $this->db->prepare("
                UPDATE exam_eligibilities
                SET status = 'eligible'
                WHERE id_exam_eligibilities = :id
            ")->execute([':id' => $eid]);
            return $eid;
        }

        $this->db->prepare("
            INSERT INTO exam_eligibilities (
                exams_id, users_id, sections_id, course_offerings_id,
                status, custom_open_at, custom_close_at, note, created_at
            ) VALUES (
                :eid, :uid, :sid, :co_id,
                'eligible', NULL, NULL, :note, NOW()
            )
        ")->execute([
            ':eid'   => $childExamId,
            ':uid'   => $userId,
            ':sid'   => $sectionId,
            ':co_id' => $courseOfferingId,
            ':note'  => $note ?: 'สร้างสิทธิ์สอบซ่อมจากคำร้องขอสอบซ่อม',
        ]);

        return (int)$this->db->lastInsertId();
    }

    public function findById(int $requestId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT
                mur.*,
                ee.exams_id,
                ee.users_id,
                ee.sections_id,
                e.title AS exam_title,
                ce.title AS child_exam_title,
                rev.display_name AS reviewer_name
            FROM exam_make_up_requests mur
            JOIN exam_eligibilities ee ON ee.id_exam_eligibilities = mur.exam_eligibilities_id
            JOIN exams e ON e.id_exams = ee.exams_id
            LEFT JOIN exams ce ON ce.id_exams = mur.requested_child_exam_id
            LEFT JOIN users rev ON rev.id_users = mur.reviewed_by
            WHERE mur.id_exam_make_up_requests = :rid
            LIMIT 1
        ");
        $stmt->execute([':rid' => $requestId]);
        $r = $stmt->fetch();

        if (!$r) {
            return null;
        }

        return [
            'id_exam_make_up_requests' => (int)$r['id_exam_make_up_requests'],
            'exam_eligibilities_id'    => (int)$r['exam_eligibilities_id'],
            'exams_id'                 => (int)$r['exams_id'],
            'exam_title'               => $r['exam_title'],
            'users_id'                 => (int)$r['users_id'],
            'sections_id'              => (int)$r['sections_id'],
            'requested_format'         => $r['requested_format'],
            'requested_child_exam_id'  => $r['requested_child_exam_id'] !== null ? (int)$r['requested_child_exam_id'] : null,
            'child_exam_title'         => $r['child_exam_title'],
            'request_reason'           => $r['request_reason'],
            'evidence_file'            => $r['evidence_file'],
            'status'                   => $r['status'],
            'reviewed_by'              => $r['reviewed_by'] !== null ? (int)$r['reviewed_by'] : null,
            'reviewer_name'            => $r['reviewer_name'],
            'reviewed_at'              => $r['reviewed_at'],
            'review_note'              => $r['review_note'],
            'resulting_eligibility_id' => $r['resulting_eligibility_id'] !== null ? (int)$r['resulting_eligibility_id'] : null,
            'resulting_grant_id'       => $r['resulting_grant_id'] !== null ? (int)$r['resulting_grant_id'] : null,
            'created_at'               => $r['created_at'],
            'updated_at'               => $r['updated_at'],
        ];
    }

    private function findGrantById(int $grantId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT *
            FROM exam_eligibility_grants
            WHERE id_exam_eligibility_grants = :gid
            LIMIT 1
        ");
        $stmt->execute([':gid' => $grantId]);
        $g = $stmt->fetch();

        if (!$g) {
            return null;
        }

        return [
            'id_exam_eligibility_grants' => (int)$g['id_exam_eligibility_grants'],
            'exam_eligibilities_id'      => (int)$g['exam_eligibilities_id'],
            'grant_type'                 => $g['grant_type'],
            'status'                     => $g['status'],
            'open_at'                    => $g['open_at'],
            'close_at'                   => $g['close_at'],
            'max_attempts'               => $g['max_attempts'] !== null ? (int)$g['max_attempts'] : null,
            'grace_period_min'           => $g['grace_period_min'] !== null ? (int)$g['grace_period_min'] : null,
            'grant_source'               => $g['grant_source'],
            'reason'                     => $g['reason'],
            'approved_by'                => $g['approved_by'] !== null ? (int)$g['approved_by'] : null,
            'approved_at'                => $g['approved_at'],
        ];
    }
}
