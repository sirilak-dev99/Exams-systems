<?php

declare(strict_types=1);

final class ExamVersionReleaseModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function findExamById(int $examId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT id_exams, courses_id, title, status
            FROM exams
            WHERE id_exams = :id
                AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':id' => $examId]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    public function findExamQuestionRow(int $examId, int $questionId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT id_exam_questions, exams_id, questions_id, question_version_id, courses_id
            FROM exam_questions
            WHERE exams_id = :eid
              AND questions_id = :qid
            LIMIT 1
        ");
        $stmt->execute([':eid' => $examId, ':qid' => $questionId]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    public function versionBelongsToQuestion(int $versionId, int $questionId, int $courseId): bool
    {
        $stmt = $this->db->prepare("
            SELECT 1
            FROM question_versions qv
            JOIN questions q ON q.id_questions = qv.questions_id
            WHERE qv.id_question_versions = :vid
              AND qv.questions_id = :qid
              AND COALESCE(qv.courses_id, q.courses_id) = :cid
              AND q.deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':vid' => $versionId, ':qid' => $questionId, ':cid' => $courseId]);

        return (bool)$stmt->fetchColumn();
    }

    public function listReleasesByExam(int $examId): array
    {
        $stmt = $this->db->prepare("
            SELECT *
            FROM exam_question_version_releases
            WHERE exams_id = :eid
            ORDER BY id_exam_question_version_releases DESC
        ");
        $stmt->execute([':eid' => $examId]);

        return $stmt->fetchAll();
    }

    /**
     * 1. สร้าง release ใน exam_question_version_releases ก่อน (เพื่อให้ผ่าน Trigger 4)
     * 2. อัปเดต exam_questions เป็นเวอร์ชันใหม่
     * 3. อัปเดต attempt_answers ของผู้สอบที่กำลังทำข้อสอบ (attempts.status = 'in_progress')
     */
    public function releaseNewVersion(
        int $examQuestionId,
        int $examId,
        int $questionId,
        int $oldVersionId,
        int $newVersionId,
        string $releaseReason,
        int $releasedBy
    ): array {
        if ($oldVersionId === $newVersionId) {
            return ['error' => [400, 'INVALID_VERSION_TRANSITION', 'เวอร์ชันเดิมและเวอร์ชันใหม่ต้องแตกต่างกัน']];
        }

        $this->db->beginTransaction();
        try {
            // ล็อกแถว exam_questions ก่อน เพื่อกันการ release ชนกันพร้อมกัน
            $stmtLockEq = $this->db->prepare("
                SELECT question_version_id
                FROM exam_questions
                WHERE id_exam_questions = :eq_id
                    AND exams_id = :eid
                    AND questions_id = :qid
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLockEq->execute([
                ':eq_id' => $examQuestionId,
                ':eid'   => $examId,
                ':qid'   => $questionId,
            ]);
            $currentVid = $stmtLockEq->fetchColumn();
            if ($currentVid === false || (int)$currentVid !== $oldVersionId) {
                $this->db->rollBack();
                return ['error' => [409, 'OLD_VERSION_MISMATCH', 'เวอร์ชันปัจจุบันของโจทย์ในชุดข้อสอบถูกเปลี่ยนแปลงไปแล้ว']];
            }

            // 1. สร้าง release ก่อนอัปเดต exam_questions (เพื่อให้ผ่าน Trigger 4)
            $stmtRel = $this->db->prepare("
                INSERT INTO exam_question_version_releases (
                    exam_question_id, exams_id, questions_id,
                    old_question_version_id, new_question_version_id,
                    release_reason, released_by, released_at
                ) VALUES (
                    :eq_id, :eid, :qid,
                    :old_vid, :new_vid,
                    :release_reason, :released_by, NOW()
                )
            ");
            $stmtRel->execute([
                ':eq_id'          => $examQuestionId,
                ':eid'            => $examId,
                ':qid'            => $questionId,
                ':old_vid'        => $oldVersionId,
                ':new_vid'        => $newVersionId,
                ':release_reason' => $releaseReason,
                ':released_by'    => $releasedBy,
            ]);
            $releaseId = (int)$this->db->lastInsertId();

            // 2. อัปเดต exam_questions เป็นเวอร์ชันใหม่
            $stmtEq = $this->db->prepare("
                UPDATE exam_questions
                SET question_version_id = :new_vid
                WHERE id_exam_questions = :eq_id
                    AND exams_id = :eid
                    AND questions_id = :qid
                    AND question_version_id = :old_vid
            ");
            $stmtEq->execute([
                ':new_vid' => $newVersionId,
                ':eq_id'   => $examQuestionId,
                ':eid'     => $examId,
                ':qid'     => $questionId,
                ':old_vid' => $oldVersionId,
            ]);

            // 3. ซิงก์คำตอบและตัวเลือกของผู้สอบที่กำลังทำข้อสอบอยู่ (attempts.status = 'in_progress')
            $syncResult = $this->syncInProgressAttempts(
                $examQuestionId,
                $examId,
                $oldVersionId,
                $newVersionId,
                $releaseId
            );

            $this->db->commit();

            $stmtGet = $this->db->prepare("
                SELECT * FROM exam_question_version_releases
                WHERE id_exam_question_version_releases = :id
                LIMIT 1
            ");
            $stmtGet->execute([':id' => $releaseId]);

            return [
                'release'                 => $stmtGet->fetch(),
                'updated_active_attempts' => $syncResult['updated_attempts'],
                'preserved_options_count' => $syncResult['preserved_options'],
                'cleared_options_count'   => $syncResult['cleared_options'],
            ];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    private function syncInProgressAttempts(
        int $examQuestionId,
        int $examId,
        int $oldVersionId,
        int $newVersionId,
        int $releaseId
    ): array {
        // สร้างแผนที่จับคู่ id_question_options จากเวอร์ชันเก่า -> เวอร์ชันใหม่ (จับคู่จาก label ก่อน แล้วสำรองด้วย sort_order)
        $stmtOldOpts = $this->db->prepare("
            SELECT id_question_options, label, sort_order
            FROM question_options
            WHERE question_versions_id = :old_vid
        ");
        $stmtOldOpts->execute([':old_vid' => $oldVersionId]);
        $oldOpts = $stmtOldOpts->fetchAll();

        $stmtNewOpts = $this->db->prepare("
            SELECT id_question_options, label, sort_order
            FROM question_options
            WHERE question_versions_id = :new_vid
        ");
        $stmtNewOpts->execute([':new_vid' => $newVersionId]);
        $newOpts = $stmtNewOpts->fetchAll();

        $newByLabel = [];
        $newByOrder = [];
        foreach ($newOpts as $no) {
            $lbl = trim((string)($no['label'] ?? ''));
            if ($lbl !== '') {
                $newByLabel[$lbl] = (int)$no['id_question_options'];
            }
            $newByOrder[(int)$no['sort_order']] = (int)$no['id_question_options'];
        }

        $optionMap = [];
        foreach ($oldOpts as $oo) {
            $oldOptId = (int)$oo['id_question_options'];
            $lbl      = trim((string)($oo['label'] ?? ''));
            $order    = (int)$oo['sort_order'];

            if ($lbl !== '' && isset($newByLabel[$lbl])) {
                $optionMap[$oldOptId] = $newByLabel[$lbl];
            } elseif (isset($newByOrder[$order])) {
                $optionMap[$oldOptId] = $newByOrder[$order];
            }
        }

        // ดึงคำตอบและตัวเลือกที่นิสิตกำลังทำอยู่ (in_progress) ของข้อและเวอร์ชันเก่านี้
        $stmtActiveAns = $this->db->prepare("
            SELECT aa.id_attempt_answers
            FROM attempt_answers aa
            JOIN attempts a ON a.id_attempts = aa.attempts_id
            WHERE a.exams_id = :eid
                AND a.status = 'in_progress'
                AND aa.exam_question_id = :eq_id
                AND aa.question_version_id = :old_vid
        ");
        $stmtActiveAns->execute([
            ':eid'     => $examId,
            ':eq_id'   => $examQuestionId,
            ':old_vid' => $oldVersionId,
        ]);
        $answerIds = array_map('intval', $stmtActiveAns->fetchAll(PDO::FETCH_COLUMN));

        $preservedCount = 0;
        $clearedCount   = 0;
        $remappedRows   = [];

        if ($answerIds !== []) {
            $ph = implode(',', array_fill(0, count($answerIds), '?'));
            $stmtSel = $this->db->prepare("
                SELECT id_attempt_answer_options, attempt_answers_id, question_options_id
                FROM attempt_answer_options
                WHERE attempt_answers_id IN ({$ph})
                    AND question_version_id = ?
            ");
            $stmtSel->execute(array_merge($answerIds, [$oldVersionId]));
            foreach ($stmtSel->fetchAll() as $sel) {
                $aaId     = (int)$sel['attempt_answers_id'];
                $oldOptId = (int)$sel['question_options_id'];
                if (isset($optionMap[$oldOptId])) {
                    $remappedRows[] = [
                        'aa_id'      => $aaId,
                        'new_opt_id' => $optionMap[$oldOptId],
                    ];
                    $preservedCount++;
                } else {
                    $clearedCount++;
                }
            }

            // ลบแถวเก่าใน attempt_answer_options ของเวอร์ชันเก่าก่อนอัปเดต attempt_answers
            $this->db->prepare("
                DELETE FROM attempt_answer_options
                WHERE attempt_answers_id IN ({$ph})
                    AND question_version_id = ?
            ")->execute(array_merge($answerIds, [$oldVersionId]));
        }

        // อัปเดต attempt_answers เป็นเวอร์ชันใหม่
        $stmt = $this->db->prepare("
            UPDATE attempt_answers aa
            JOIN attempts a ON a.id_attempts = aa.attempts_id
            SET aa.question_version_id = :new_vid,
                aa.version_release_id = :release_id
            WHERE a.exams_id = :eid
                AND a.status = 'in_progress'
                AND aa.exam_question_id = :eq_id
                AND aa.question_version_id = :old_vid
        ");
        $stmt->execute([
            ':new_vid'    => $newVersionId,
            ':release_id' => $releaseId,
            ':eid'        => $examId,
            ':eq_id'      => $examQuestionId,
            ':old_vid'    => $oldVersionId,
        ]);
        $updatedAttempts = $stmt->rowCount();

        // แทรกตัวเลือกที่จับคู่ได้เข้ากับเวอร์ชันใหม่
        if ($remappedRows !== []) {
            $stmtInsOpt = $this->db->prepare("
                INSERT IGNORE INTO attempt_answer_options (
                    attempt_answers_id, question_options_id, question_version_id
                ) VALUES (:aaid, :oid, :vid)
            ");
            foreach ($remappedRows as $rr) {
                $stmtInsOpt->execute([
                    ':aaid' => $rr['aa_id'],
                    ':oid'  => $rr['new_opt_id'],
                    ':vid'  => $newVersionId,
                ]);
            }
        }

        return [
            'updated_attempts' => $updatedAttempts,
            'preserved_options' => $preservedCount,
            'cleared_options'   => $clearedCount,
        ];
    }

}