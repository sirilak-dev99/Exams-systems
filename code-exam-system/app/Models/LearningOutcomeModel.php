<?php

declare(strict_types=1);

final class LearningOutcomeModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * GET /courses/{id}/learning-outcomes
     * ดึงรายการผลการเรียนรู้ (LO) ของรายวิชา พร้อมจำนวนข้อสอบที่ผูกไว้
     */
    public function listByCourse(int $courseId, ?string $search = null): array
    {
        if (!$this->courseExists($courseId)) {
            return ['error' => [404, 'COURSE_NOT_FOUND', 'ไม่พบรายวิชาที่ระบุ']];
        }

        $sql = "
            SELECT
                lo.id_learning_outcomes,
                lo.courses_id,
                lo.code,
                lo.description,
                COUNT(DISTINCT qlo.question_version_id) AS mapped_question_versions_count
            FROM learning_outcomes lo
            LEFT JOIN question_learning_outcomes qlo
              ON qlo.learning_outcomes_id = lo.id_learning_outcomes
             AND qlo.courses_id = lo.courses_id
            WHERE lo.courses_id = :cid
        ";

        $params = [':cid' => $courseId];

        if ($search !== null && $search !== '') {
            $sql .= " AND (lo.code LIKE :q_code OR lo.description LIKE :q_desc)";
            $like = '%' . $search . '%';
            $params[':q_code'] = $like;
            $params[':q_desc'] = $like;
        }

        $sql .= " GROUP BY lo.id_learning_outcomes, lo.courses_id, lo.code, lo.description
                  ORDER BY lo.code ASC, lo.id_learning_outcomes ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        $items = [];
        foreach ($stmt->fetchAll() as $r) {
            $items[] = [
                'id_learning_outcomes'           => (int)$r['id_learning_outcomes'],
                'courses_id'                     => (int)$r['courses_id'],
                'code'                           => $r['code'],
                'description'                    => $r['description'],
                'mapped_question_versions_count' => (int)$r['mapped_question_versions_count'],
            ];
        }

        return ['data' => ['learning_outcomes' => $items]];
    }

    /**
     * POST /courses/{id}/learning-outcomes
     * สร้างผลการเรียนรู้ใหม่ในรายวิชา
     */
    public function createOutcome(int $courseId, string $code, string $description): array
    {
        $this->db->beginTransaction();
        try {
            if (!$this->courseExists($courseId)) {
                $this->db->rollBack();
                return ['error' => [404, 'COURSE_NOT_FOUND', 'ไม่พบรายวิชาที่ระบุ']];
            }

            $stmtDup = $this->db->prepare("
                SELECT id_learning_outcomes
                FROM learning_outcomes
                WHERE courses_id = :cid
                  AND UPPER(code) = UPPER(:code)
                LIMIT 1
            ");
            $stmtDup->execute([':cid' => $courseId, ':code' => $code]);
            if ($stmtDup->fetchColumn()) {
                $this->db->rollBack();
                return ['error' => [409, 'DUPLICATE_LO_CODE', 'รหัสผลการเรียนรู้ (code) ซ้ำในรายวิชานี้']];
            }

            $stmtIns = $this->db->prepare("
                INSERT INTO learning_outcomes (courses_id, code, description)
                VALUES (:cid, :code, :description)
            ");
            $stmtIns->execute([
                ':cid'         => $courseId,
                ':code'        => $code,
                ':description' => $description,
            ]);

            $newId = (int)$this->db->lastInsertId();
            $this->db->commit();

            return ['data' => ['learning_outcome' => $this->findById($newId)]];
        } catch (PDOException $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            if ($e->getCode() === '23000') {
                return ['error' => [409, 'DUPLICATE_LO_CODE', 'รหัสผลการเรียนรู้ซ้ำในรายวิชานี้']];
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
     * POST /learning-outcomes/{id}
     * แก้ไขผลการเรียนรู้ พร้อมล็อกแถว FOR UPDATE
     */
    public function updateOutcome(int $outcomeId, array $data): array
    {
        $this->db->beginTransaction();
        try {
            $stmtLock = $this->db->prepare("
                SELECT id_learning_outcomes, courses_id, code, description
                FROM learning_outcomes
                WHERE id_learning_outcomes = :id
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLock->execute([':id' => $outcomeId]);
            $existing = $stmtLock->fetch();

            if (!$existing) {
                $this->db->rollBack();
                return ['error' => [404, 'LEARNING_OUTCOME_NOT_FOUND', 'ไม่พบข้อมูลผลการเรียนรู้ที่ระบุ']];
            }

            $courseId       = (int)$existing['courses_id'];
            $newCode        = array_key_exists('code', $data) ? $data['code'] : (string)$existing['code'];
            $newDescription = array_key_exists('description', $data) ? $data['description'] : (string)$existing['description'];

            $stmtDup = $this->db->prepare("
                SELECT id_learning_outcomes
                FROM learning_outcomes
                WHERE courses_id = :cid
                  AND UPPER(code) = UPPER(:code)
                  AND id_learning_outcomes <> :id
                LIMIT 1
            ");
            $stmtDup->execute([
                ':cid'  => $courseId,
                ':code' => $newCode,
                ':id'   => $outcomeId,
            ]);
            if ($stmtDup->fetchColumn()) {
                $this->db->rollBack();
                return ['error' => [409, 'DUPLICATE_LO_CODE', 'รหัสผลการเรียนรู้ (code) ซ้ำในรายวิชานี้']];
            }

            $this->db->prepare("
                UPDATE learning_outcomes
                SET code = :code,
                    description = :description
                WHERE id_learning_outcomes = :id
            ")->execute([
                ':code'        => $newCode,
                ':description' => $newDescription,
                ':id'          => $outcomeId,
            ]);

            $this->db->commit();

            return ['data' => ['learning_outcome' => $this->findById($outcomeId)]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * POST /learning-outcomes/{id}/delete
     * ลบผลการเรียนรู้ พร้อมล็อกแถว FOR UPDATE
     */
    public function deleteOutcome(int $outcomeId): array
    {
        $this->db->beginTransaction();
        try {
            $stmtLock = $this->db->prepare("
                SELECT id_learning_outcomes
                FROM learning_outcomes
                WHERE id_learning_outcomes = :id
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLock->execute([':id' => $outcomeId]);
            if (!$stmtLock->fetchColumn()) {
                $this->db->rollBack();
                return ['error' => [404, 'LEARNING_OUTCOME_NOT_FOUND', 'ไม่พบข้อมูลผลการเรียนรู้ที่ระบุ']];
            }

            $this->db->prepare("DELETE FROM learning_outcomes WHERE id_learning_outcomes = :id")
                ->execute([':id' => $outcomeId]);

            $this->db->commit();

            return ['data' => ['deleted_id' => $outcomeId]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * GET /questions/{id}/versions/{versionId}/learning-outcomes
     * ดึงรายการผลการเรียนรู้ที่ผูกกับเวอร์ชันข้อสอบ
     */
    public function getVersionOutcomes(int $questionId, int $versionId): array
    {
        $ver = $this->findQuestionVersion($questionId, $versionId);
        if (!$ver) {
            return ['error' => [404, 'QUESTION_VERSION_NOT_FOUND', 'ไม่พบเวอร์ชันข้อสอบที่ระบุ']];
        }

        $stmt = $this->db->prepare("
            SELECT
                lo.id_learning_outcomes,
                lo.courses_id,
                lo.code,
                lo.description
            FROM question_learning_outcomes qlo
            JOIN learning_outcomes lo ON lo.id_learning_outcomes = qlo.learning_outcomes_id
            WHERE qlo.question_version_id = :vid
              AND qlo.questions_id = :qid
            ORDER BY lo.code ASC, lo.id_learning_outcomes ASC
        ");
        $stmt->execute([
            ':vid' => $versionId,
            ':qid' => $questionId,
        ]);

        $items = [];
        foreach ($stmt->fetchAll() as $r) {
            $items[] = [
                'id_learning_outcomes' => (int)$r['id_learning_outcomes'],
                'courses_id'           => (int)$r['courses_id'],
                'code'                 => $r['code'],
                'description'          => $r['description'],
            ];
        }

        return [
            'data' => [
                'questions_id'         => $questionId,
                'question_version_id'  => $versionId,
                'learning_outcomes'    => $items,
            ],
        ];
    }

    /**
     * POST /questions/{id}/versions/{versionId}/learning-outcomes
     * ซิงก์ผลการเรียนรู้กับเวอร์ชันข้อสอบ (ต้องเป็น LO ของรายวิชาเดียวกันกับเวอร์ชันข้อสอบ)
     */
    public function syncVersionOutcomes(int $questionId, int $versionId, array $outcomeIds): array
    {
        $this->db->beginTransaction();
        try {
            $ver = $this->findQuestionVersionForUpdate($questionId, $versionId);
            if (!$ver) {
                $this->db->rollBack();
                return ['error' => [404, 'QUESTION_VERSION_NOT_FOUND', 'ไม่พบเวอร์ชันข้อสอบที่ระบุ']];
            }

            $courseId = $ver['courses_id'] !== null ? (int)$ver['courses_id'] : null;
            $uniqueIds = array_values(array_unique($outcomeIds));

            if ($uniqueIds !== []) {
                if ($courseId === null) {
                    $this->db->rollBack();
                    return [
                        'error' => [
                            422,
                            'COURSE_REQUIRED_FOR_LO',
                            'ข้อสอบคลังกลางที่ยังไม่ผูกกับรายวิชา (courses_id เป็น NULL) ไม่สามารถผูกผลการเรียนรู้รายวิชาได้',
                        ],
                    ];
                }

                $ph = implode(',', array_fill(0, count($uniqueIds), '?'));
                $params = array_merge([$courseId], $uniqueIds);
                $stmtValid = $this->db->prepare("
                    SELECT id_learning_outcomes
                    FROM learning_outcomes
                    WHERE courses_id = ?
                      AND id_learning_outcomes IN ({$ph})
                ");
                $stmtValid->execute($params);
                $validIds = array_map('intval', $stmtValid->fetchAll(PDO::FETCH_COLUMN));

                $invalid = array_values(array_diff($uniqueIds, $validIds));
                if ($invalid !== []) {
                    $this->db->rollBack();
                    return [
                        'error' => [
                            422,
                            'INVALID_LEARNING_OUTCOME',
                            'พบผลการเรียนรู้ที่ไม่มีอยู่หรือไม่สังกัดรายวิชาของข้อสอบนี้: ' . implode(',', $invalid),
                        ],
                    ];
                }
            }

            $this->db->prepare("
                DELETE FROM question_learning_outcomes
                WHERE question_version_id = :vid
                  AND questions_id = :qid
            ")->execute([
                ':vid' => $versionId,
                ':qid' => $questionId,
            ]);

            if ($uniqueIds !== []) {
                $stmtIns = $this->db->prepare("
                    INSERT INTO question_learning_outcomes (
                        question_version_id, learning_outcomes_id, questions_id, courses_id
                    ) VALUES (
                        :vid, :lo_id, :qid, :cid
                    )
                ");
                foreach ($uniqueIds as $loId) {
                    $stmtIns->execute([
                        ':vid'   => $versionId,
                        ':lo_id' => $loId,
                        ':qid'   => $questionId,
                        ':cid'   => $courseId,
                    ]);
                }
            }

            $this->db->commit();

            return $this->getVersionOutcomes($questionId, $versionId);
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    public function findById(int $outcomeId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT id_learning_outcomes, courses_id, code, description
            FROM learning_outcomes
            WHERE id_learning_outcomes = :id
            LIMIT 1
        ");
        $stmt->execute([':id' => $outcomeId]);
        $r = $stmt->fetch();

        if (!$r) {
            return null;
        }

        return [
            'id_learning_outcomes' => (int)$r['id_learning_outcomes'],
            'courses_id'           => (int)$r['courses_id'],
            'code'                 => $r['code'],
            'description'          => $r['description'],
        ];
    }

    public function findCourseIdByOutcomeId(int $outcomeId): ?int
    {
        $stmt = $this->db->prepare("
            SELECT courses_id
            FROM learning_outcomes
            WHERE id_learning_outcomes = :id
            LIMIT 1
        ");
        $stmt->execute([':id' => $outcomeId]);
        $courseId = $stmt->fetchColumn();

        return $courseId !== false ? (int)$courseId : null;
    }

    public function userTeachesCourse(int $userId, int $courseId): bool
    {
        if ($userId <= 0 || $courseId <= 0) {
            return false;
        }

        $stmt = $this->db->prepare("
            SELECT 1
            FROM section_staff ss
            JOIN sections s ON s.id_sections = ss.section_id
            JOIN course_offerings co ON co.id_course_offerings = s.course_offerings_id
            WHERE ss.user_id = :user_id
            AND co.courses_id = :course_id
            LIMIT 1
        ");
        $stmt->execute([
            ':user_id'   => $userId,
            ':course_id' => $courseId,
        ]);

        return (bool)$stmt->fetchColumn();
    }

    private function courseExists(int $courseId): bool
    {
        $stmt = $this->db->prepare("
            SELECT 1
            FROM courses
            WHERE id_courses = :cid
              AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':cid' => $courseId]);
        return (bool)$stmt->fetchColumn();
    }

    private function findQuestionVersion(int $questionId, int $versionId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT qv.id_question_versions, qv.questions_id, COALESCE(qv.courses_id, q.courses_id) AS courses_id
            FROM question_versions qv
            JOIN questions q ON q.id_questions = qv.questions_id
            WHERE qv.id_question_versions = :vid
              AND qv.questions_id = :qid
              AND q.deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':vid' => $versionId, ':qid' => $questionId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    private function findQuestionVersionForUpdate(int $questionId, int $versionId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT qv.id_question_versions, qv.questions_id, COALESCE(qv.courses_id, q.courses_id) AS courses_id
            FROM question_versions qv
            JOIN questions q ON q.id_questions = qv.questions_id
            WHERE qv.id_question_versions = :vid
                AND qv.questions_id = :qid
                AND q.deleted_at IS NULL
            LIMIT 1
            FOR UPDATE
        ");
        $stmt->execute([':vid' => $versionId, ':qid' => $questionId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findCourseIdByQuestionVersion(int $questionId, int $versionId): ?int
    {
        $ver = $this->findQuestionVersion($questionId, $versionId);
        if (!$ver || $ver['courses_id'] === null) {
            return null;
        }
        return (int)$ver['courses_id'];
    }
}