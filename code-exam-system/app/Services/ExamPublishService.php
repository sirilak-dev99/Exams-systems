<?php

declare(strict_types=1);

final class ExamPublishService
{
    private ExamModel $examModel;

    public function __construct(?ExamModel $examModel = null)
    {
        $this->examModel = $examModel ?? new ExamModel();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listExams(
        ?int $courseId = null,
        ?int $offeringId = null,
        ?string $search = null,
        ?string $status = null,
        ?int $sectionId = null
    ): array {
        return $this->examModel->listExams($courseId, $offeringId, $search, $status, $sectionId);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function getExamDetail(int $examId): ?array
    {
        return $this->examModel->findExamDetail($examId);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findCourseOffering(int $offeringId): ?array
    {
        return $this->examModel->findCourseOffering($offeringId);
    }

    /**
     * @param array<int, int> $sectionIds
     * @return array<int, int>
     */
    public function findInvalidSectionIds(int $offeringId, array $sectionIds): array
    {
        return $this->examModel->findInvalidSectionIds($offeringId, $sectionIds);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findQuestionVersionWithCourse(int $versionId): ?array
    {
        return $this->examModel->findQuestionVersionWithCourse($versionId);
    }

    /**
     * @param array<string, mixed> $data
     * @param array<int, int> $sectionIds
     * @return array<string, mixed>|null
     */
    public function createExam(array $data, array $sectionIds): ?array
    {
        $examId = $this->examModel->createExam($data, $sectionIds);

        return $this->examModel->findExamDetail($examId);
    }

    /**
     * @return array<string, mixed>
     */
    public function deleteDraftExam(int $examId): array
    {
        $detail = $this->examModel->findExamDetail($examId);
        if (!$detail) {
            return ['error' => [404, 'NOT_FOUND', 'ไม่พบข้อมูลชุดข้อสอบ']];
        }

        $exam = is_array($detail['exam'] ?? null) ? $detail['exam'] : [];
        if ((string)($exam['status'] ?? '') !== 'draft') {
            return [
                'error' => [
                    409,
                    'EXAM_NOT_DRAFT',
                    'สามารถลบชุดข้อสอบได้เฉพาะสถานะ draft เท่านั้น',
                ],
            ];
        }

        if ($this->examModel->countExamAttempts($examId) > 0) {
            return [
                'error' => [
                    409,
                    'EXAM_HAS_ATTEMPTS',
                    'ไม่สามารถลบชุดข้อสอบได้เนื่องจากมีผู้เข้าสอบหรือประวัติการสอบในระบบแล้ว',
                ],
            ];
        }

        $this->examModel->softDeleteExam($examId);

        return ['data' => ['deleted_id' => $examId]];
    }

    /**
     * @param array<int, int> $sectionIds
     * @return array<string, mixed>
     */
    public function syncSections(int $examId, int $offeringId, array $sectionIds): array
    {
        $this->examModel->syncExamSections($examId, $offeringId, $sectionIds);

        return ['data' => $this->examModel->findExamDetail($examId)];
    }

    /**
     * @param array<int, array{questions_id: int, question_version_id: int, sort_order: int, score: float}> $items
     * @return array<string, mixed>
     */
    public function syncQuestions(int $examId, int $courseId, array $items): array
    {
        try {
            $this->examModel->syncExamQuestions($examId, $courseId, $items);
        } catch (PDOException $e) {
            if ($e->getCode() === '45000') {
                return ['error' => [409, 'EXAM_IN_PROGRESS', $e->getMessage()]];
            }
            throw $e;
        }

        return ['data' => $this->examModel->findExamDetail($examId)];
    }
}