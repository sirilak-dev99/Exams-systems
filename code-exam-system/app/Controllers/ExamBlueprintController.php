<?php

declare(strict_types=1);

final class ExamBlueprintController extends Controller
{
    private ExamBlueprintModel $model;

    public function __construct()
    {
        $this->model = new ExamBlueprintModel();
    }

    // GET /exams/{id}/blueprint
    public function show(int|string $id): void
    {
        Security::requirePermission('exam.manage');

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }

        if (!$this->model->findExamById($examId)) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }

        $bp = $this->model->findBlueprintByExam($examId);
        if (!$bp) {
            $this->json(404, null, ['code' => 'BLUEPRINT_NOT_FOUND', 'message' => 'ยังไม่มี Blueprint สำหรับชุดสอบนี้']);
            return;
        }

        $this->json(200, $bp, null);
    }

    // POST /exams/{id}/blueprint
    public function store(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }

        $exam = $this->model->findExamById($examId);
        if (!$exam) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }
        if (($exam['status'] ?? '') !== 'draft') {
            $this->json(409, null, [
                'code'    => 'EXAM_NOT_DRAFT',
                'message' => 'สามารถแก้ไข Blueprint หรือสุ่มข้อสอบได้เฉพาะชุดสอบสถานะ draft เท่านั้น',
            ]);
            return;
        }

        $input = $this->readInput();
        $title = trim((string)($input['title'] ?? $input['name'] ?? ('Blueprint - ' . $exam['title'])));
        $rules = $this->parseRules($input['rules'] ?? null);

        if ($title === '' || $rules === null || $rules === []) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุชื่อ Blueprint และรายการ rules อย่างน้อย 1 กติกา (question_count >= 1, score_per_question >= 0)',
            ]);
            return;
        }

        $this->model->saveBlueprintWithRules($examId, $title, $rules, $this->currentUserId());
        $this->json(201, $this->model->findBlueprintByExam($examId), null);
    }

    // POST /exams/{id}/blueprint/preview (สุ่มตัวอย่างโดยไม่บันทึก)
    public function preview(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }

        $exam = $this->model->findExamById($examId);
        if (!$exam) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }

        $input = $this->readInput();
        if (array_key_exists('rules', $input)) {
            $rules = $this->parseRules($input['rules']);
            if ($rules === null || $rules === []) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รูปแบบ rules ไม่ถูกต้อง']);
                return;
            }
        } else {
            $bp = $this->model->findBlueprintByExam($examId);
            if (!$bp || $bp['rules'] === []) {
                $this->json(404, null, ['code' => 'BLUEPRINT_NOT_FOUND', 'message' => 'ไม่พบ Blueprint หรือกติกาการสุ่ม']);
                return;
            }
            $rules = $bp['rules'];
        }

        $result = $this->model->sampleQuestionsByRules((int)$exam['courses_id'], $rules);
        if (!$result['ok']) {
            $this->json(422, null, [
                'code'      => 'INSUFFICIENT_QUESTION_BANK',
                'message'   => 'คลังข้อสอบมีจำนวนข้อไม่เพียงพอตามกติกา Blueprint',
                'shortages' => $result['shortages'],
            ]);
            return;
        }

        $this->json(200, [
            'preview'         => true,
            'total_questions' => $result['total_questions'],
            'total_score'     => $result['total_score'],
            'rule_summaries'  => $result['rule_summaries'],
            'questions'       => $result['selected'],
        ], null);
    }

    // POST /courses/{id}/blueprint/preview (สุ่มตัวอย่างตามรายวิชาก่อนสร้างชุดสอบ)
    public function previewByCourse(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $courseId = $this->parsePositiveId($id);
        if ($courseId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรายวิชาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $userId = $this->currentUserId();
        if ($userId === null) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return;
        }

        if (!$this->userTeachesCourseId($userId, $courseId)) {
            $this->json(403, null, [
                'code'    => 'FORBIDDEN',
                'message' => 'คุณไม่มีสิทธิ์เข้าถึงคลังข้อสอบของรายวิชานี้',
            ]);
            return;
        }

        $input = $this->readInput();
        $rules = $this->parseRules($input['rules'] ?? null);
        if ($rules === null || $rules === []) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุรายการ rules อย่างน้อย 1 กติกา (question_count >= 1, score_per_question >= 0)',
            ]);
            return;
        }

        $result = $this->model->sampleQuestionsByRules($courseId, $rules);
        if (!$result['ok']) {
            $this->json(422, null, [
                'code'      => 'INSUFFICIENT_QUESTION_BANK',
                'message'   => 'คลังข้อสอบมีจำนวนข้อไม่เพียงพอตามกติกา Blueprint',
                'shortages' => $result['shortages'],
            ]);
            return;
        }

        $this->json(200, [
            'preview'         => true,
            'total_questions' => $result['total_questions'],
            'total_score'     => $result['total_score'],
            'rule_summaries'  => $result['rule_summaries'],
            'questions'       => $result['selected'],
        ], null);
    }

    // POST /exams/{id}/blueprint/generate (สุ่มจริงและบันทึกลง exam_questions)
    public function generate(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }

        $exam = $this->model->findExamById($examId);
        if (!$exam) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }
        if (($exam['status'] ?? '') !== 'draft') {
            $this->json(409, null, [
                'code'    => 'EXAM_NOT_DRAFT',
                'message' => 'สามารถแก้ไข Blueprint หรือสุ่มข้อสอบได้เฉพาะชุดสอบสถานะ draft เท่านั้น',
            ]);
            return;
        }

        $bp = $this->model->findBlueprintByExam($examId);
        if (!$bp || $bp['rules'] === []) {
            $this->json(404, null, ['code' => 'BLUEPRINT_NOT_FOUND', 'message' => 'กรุณาสร้าง Blueprint ก่อนสั่งสุ่มข้อสอบ']);
            return;
        }

        $result = $this->model->sampleQuestionsByRules((int)$exam['courses_id'], $bp['rules']);
        if (!$result['ok']) {
            $this->json(422, null, [
                'code'      => 'INSUFFICIENT_QUESTION_BANK',
                'message'   => 'คลังข้อสอบไม่เพียงพอ ไม่สามารถสร้างชุดข้อสอบตาม Blueprint ได้',
                'shortages' => $result['shortages'],
            ]);
            return;
        }

        $this->model->applyGeneratedQuestions($examId, (int)$exam['courses_id'], $result['selected']);
        $this->json(200, [
            'exams_id'        => $examId,
            'total_questions' => $result['total_questions'],
            'total_score'     => $result['total_score'],
            'questions'       => $result['selected'],
        ], null);
    }

    private function parseRules(mixed $raw): ?array
    {
        if (!is_array($raw)) {
            return null;
        }
        $clean = [];
        foreach ($raw as $item) {
            if (!is_array($item)) {
                return null;
            }
            $count = $this->parsePositiveId($item['question_count'] ?? '');
            $score = isset($item['score_per_question']) && is_numeric($item['score_per_question'])
                ? (float)$item['score_per_question']
                : -1.0;

            if ($count === null || $score < 0) {
                return null;
            }

            $clean[] = [
                'chapters_id'        => isset($item['chapters_id']) && $item['chapters_id'] !== '' ? $this->parsePositiveId($item['chapters_id']) : null,
                'main_concepts_id'   => isset($item['main_concepts_id']) && $item['main_concepts_id'] !== '' ? $this->parsePositiveId($item['main_concepts_id']) : null,
                'sub_concepts_id'    => isset($item['sub_concepts_id']) && $item['sub_concepts_id'] !== '' ? $this->parsePositiveId($item['sub_concepts_id']) : null,
                'bloom_levels_code'  => isset($item['bloom_levels_code']) && trim((string)$item['bloom_levels_code']) !== ''
                    ? strtoupper(trim((string)$item['bloom_levels_code']))
                    : null,
                'question_count'     => $count,
                'score_per_question' => round($score, 2),
            ];
        }
        return $clean;
    }

    private function currentUserId(): ?int
    {
        if (session_status() !== PHP_SESSION_ACTIVE) {
            @session_start();
        }
        $uid = $_SESSION['user_id'] ?? $_SESSION['id_users'] ?? $_SESSION['user']['id_users'] ?? null;
        if ($uid === null || !is_numeric((string)$uid) || (int)$uid <= 0) {
            return null;
        }
        return (int)$uid;
    }

}
