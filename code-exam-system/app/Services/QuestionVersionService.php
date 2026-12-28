<?php

declare(strict_types=1);

final class QuestionVersionService
{
    private QuestionModel $questionModel;

    public function __construct(?QuestionModel $questionModel = null)
    {
        $this->questionModel = $questionModel ?? new QuestionModel();
    }

    /**
     * @param array<int, int> $taughtCourseIds
     * @return array<int, array<string, mixed>>
     */
    public function listQuestionsForUser(
        ?int $courseId,
        ?string $status,
        ?int $userId,
        array $taughtCourseIds
    ): array {
        $questions = $this->questionModel->listQuestions($courseId, $status);

        if ($courseId === null) {
            if ($userId === null) {
                return [];
            }

            return array_values(array_filter(
                $questions,
                static fn(array $q): bool => isset($q['courses_id'])
                    && in_array((int)$q['courses_id'], $taughtCourseIds, true)
            ));
        }

        return $questions;
    }

    /**
     * @param array<string, mixed> $qData
     * @param array<int, array<string, mixed>> $options
     * @return array<string, mixed>
     */
    public function createQuestion(array $qData, array $options, int $userId): array
    {
        return $this->questionModel->createQuestionWithInitialVersion($qData, $options, $userId);
    }

    /**
     * @param array<int, mixed> $rawRows
     * @param array<string, array{sub_id: ?int, main_id: int}> $concepts
     * @return array<string, mixed>
     */
    public function importQuestions(
        QuestionImportParser $parser,
        array $rawRows,
        array $concepts,
        ?int $chapterId,
        int $courseId,
        string $status,
        int $userId
    ): array {
        $items = [];
        $problems = [];

        foreach ($rawRows as $raw) {
            if (!is_array($raw)) {
                continue;
            }
            $level = (string)($raw['bloom_levels_code'] ?? '');
            $row = $parser->normalize([
                'no'          => $raw['no'] ?? 0,
                'type'        => $raw['type'] ?? '',
                'text'        => $raw['text'] ?? '',
                'options'     => is_array($raw['options'] ?? null) ? $raw['options'] : [],
                'answer'      => '',
                'explanation' => $raw['explanation'] ?? '',
                'level'       => $level,
                'topic'       => $raw['topic'] ?? '',
                'score'       => $raw['manual_max_score'] ?? '',
            ], $concepts);

            if ($row['errors'] !== [] || !$this->questionModel->bloomCodeExists((string)$row['bloom_levels_code'])) {
                $problems[] = [
                    'no'     => $row['no'],
                    'errors' => $row['errors'] ?: ['ระดับ Bloom ไม่ถูกต้อง'],
                ];
                continue;
            }

            $items[] = [
                'q' => [
                    'chapters_id'         => $chapterId,
                    'courses_id'          => $courseId,
                    'scenario_id'         => null,
                    'scenario_sort_order' => null,
                    'bloom_levels_code'   => $row['bloom_levels_code'],
                    'type'                => $row['type'],
                    'text'                => $row['text'],
                    'image'               => null,
                    'explanation'         => $row['explanation'] !== '' ? $row['explanation'] : null,
                    'manual_max_score'    => $row['manual_max_score'],
                    'shuffle_options'     => $row['type'] === 'multiple_choice' || $row['type'] === 'matching' ? 1 : 0,
                    'student_visible'     => 1,
                    'status'              => $status,
                    'scoring_logic'       => $row['scoring_logic'],
                ],
                'options'         => $row['options'],
                'main_concept_id' => $row['main_concept_id'],
                'sub_concept_id'  => $row['sub_concept_id'],
            ];
        }

        if ($problems !== []) {
            return [
                'error' => [
                    422,
                    'IMPORT_ROWS_INVALID',
                    'มีข้อสอบที่ยังไม่ถูกต้อง ' . count($problems) . ' ข้อ จึงยังไม่บันทึก',
                    $problems,
                ],
            ];
        }

        $ids = $this->questionModel->importQuestions($items, $userId);

        return ['data' => ['created' => count($ids), 'question_ids' => $ids, 'status' => $status]];
    }

    /**
     * @param array<string, mixed> $qData
     * @param array<int, array<string, mixed>>|null $options
     * @return array<string, mixed>
     */
    public function updateCreatingVersion(int $questionId, array $qData, ?array $options, int $userId): array
    {
        return $this->questionModel->updateQuestionCreatingVersion($questionId, $qData, $options, $userId);
    }

    /**
     * @return array<string, mixed>
     */
    public function deleteVersion(int $questionId, int $versionId): array
    {
        $version = $this->questionModel->findVersionById($questionId, $versionId);
        if (!$version) {
            return ['error' => [404, 'VERSION_NOT_FOUND', 'ไม่พบเวอร์ชันข้อสอบที่ระบุ']];
        }

        if ($this->questionModel->isVersionUsedInExam($questionId, $versionId)) {
            return [
                'error' => [
                    409,
                    'VERSION_IN_USE',
                    'ไม่สามารถลบเวอร์ชันข้อสอบนี้ได้ เนื่องจากถูกใช้งานอยู่ในชุดสอบแล้ว',
                ],
            ];
        }

        if ($this->questionModel->isLatestVersion($questionId, $versionId)) {
            return [
                'error' => [
                    409,
                    'VERSION_IS_LATEST',
                    'ลบฉบับล่าสุดไม่ได้ เพราะเป็นฉบับที่ข้อสอบใช้อยู่ตอนนี้',
                ],
            ];
        }

        try {
            $deleted = $this->questionModel->deleteUnusedVersion($questionId, $versionId);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                return [
                    'error' => [
                        409,
                        'VERSION_IN_USE',
                        'ไม่สามารถลบเวอร์ชันข้อสอบนี้ได้ เนื่องจากมีข้อมูลอ้างอิงในระบบ',
                    ],
                ];
            }
            throw $e;
        }

        if (!$deleted) {
            return [
                'error' => [
                    409,
                    'VERSION_IN_USE',
                    'ลบฉบับนี้ไม่สำเร็จ เนื่องจากถูกใช้งานในชุดสอบหรือเป็นฉบับล่าสุด',
                ],
            ];
        }

        return ['data' => ['deleted_version_id' => $versionId]];
    }

    /**
     * @return array<string, mixed>
     */
    public function deleteQuestion(int $questionId): array
    {
        if ($this->questionModel->isQuestionUsedInExam($questionId)) {
            return [
                'error' => [
                    409,
                    'QUESTION_IN_USE',
                    'ไม่สามารถลบข้อสอบได้ เนื่องจากถูกใช้งานอยู่ในชุดสอบแล้ว',
                ],
            ];
        }

        $this->questionModel->softDeleteQuestion($questionId);

        return ['data' => ['deleted_id' => $questionId, 'soft_deleted' => true]];
    }
}