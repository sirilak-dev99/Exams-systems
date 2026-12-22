<?php

declare(strict_types=1);

final class ExamController extends Controller
{
    private ExamModel $model;

    public function __construct()
    {
        $this->model = new ExamModel();
    }

    // GET /exams
    // GET /exams
    public function index(): void
    {
        Security::requirePermission('exam.manage');

        $courseId = isset($_GET['courses_id']) && $_GET['courses_id'] !== ''
            ? $this->parsePositiveId($_GET['courses_id'])
            : null;
        $offeringId = isset($_GET['course_offerings_id']) && $_GET['course_offerings_id'] !== ''
            ? $this->parsePositiveId($_GET['course_offerings_id'])
            : null;
        $sectionId = isset($_GET['section_id']) && $_GET['section_id'] !== ''
            ? $this->parsePositiveId($_GET['section_id'])
            : null;
        $search = isset($_GET['q']) ? trim((string)$_GET['q']) : null;
        $status = isset($_GET['status']) && trim((string)$_GET['status']) !== ''
            ? strtolower(trim((string)$_GET['status']))
            : null;

        $allExams = array_values(array_filter(
            $this->model->listExams($courseId, $offeringId, $search, $status, $sectionId),
            fn(array $exam): bool => $this->canAccessExam($exam)
        ));

        $total   = count($allExams);
        $page    = isset($_GET['page']) && is_numeric($_GET['page']) ? max(1, (int)$_GET['page']) : 1;
        $perPage = isset($_GET['per_page']) && is_numeric($_GET['per_page'])
            ? max(1, min(200, (int)$_GET['per_page']))
            : $total;
        $offset  = ($page - 1) * max(1, $perPage);
        $exams   = $total > 0 ? array_slice($allExams, $offset, $perPage) : [];

        $meta = [
            'page'        => $page,
            'per_page'    => $perPage > 0 ? $perPage : 0,
            'total'       => $total,
            'total_pages' => $perPage > 0 ? (int)ceil($total / $perPage) : 1,
        ];

        if (Security::wantsJson()) {
            $this->json(200, ['exams' => $exams, 'meta' => $meta], null);
            return;
        }

        $this->view('exams/create', [
            'pageTitle' => 'จัดการชุดข้อสอบ',
            'exams'     => $exams,
            'meta'      => $meta,
            'error'     => null,
            'old'       => [],
        ]);
    }

    // GET /exams/create
    public function create(): void
    {
        Security::requirePermission('exam.manage');

        $exams = array_values(array_filter(
            $this->model->listExams(),
            fn(array $exam): bool => $this->canAccessExam($exam)
        ));

        $defaultSettings = class_exists('SystemSettingModel') ? [
            'default_pass_percent'     => SystemSettingModel::getFloat('default_pass_percent', 50.0),
            'default_max_attempts'     => SystemSettingModel::getInt('default_max_attempts', 1),
            'default_grace_period_min' => SystemSettingModel::getInt('default_grace_period_min', 5),
        ] : [
            'default_pass_percent'     => 50.0,
            'default_max_attempts'     => 1,
            'default_grace_period_min' => 5,
        ];

        if (Security::wantsJson()) {
            $this->json(200, [
                'exams'            => $exams,
                'default_settings' => $defaultSettings,
            ], null);
            return;
        }

        $this->view('exams/create', [
            'pageTitle'       => 'สร้างชุดข้อสอบ',
            'exams'           => $exams,
            'defaultSettings' => $defaultSettings,
            'error'           => null,
            'old'             => [],
        ]);
    }

    // GET /exams/{id}
    public function show(int|string $id): void
    {
        Security::requirePermission('exam.manage');

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $detail = $this->model->findExamDetail($examId);
        if (!$detail) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }

        if (!$this->assertCanAccessExam($detail)) {
            return;
        }

        $this->json(200, $detail, null);
    }

    // POST /exams
    public function store(): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $input = $this->readInput();
        $offeringId = $this->parsePositiveId($input['course_offerings_id'] ?? '');
        if ($offeringId === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ course_offerings_id']);
            return;
        }

        $offering = $this->model->findCourseOffering($offeringId);
        if (!$offering) {
            $this->json(404, null, ['code' => 'OFFERING_NOT_FOUND', 'message' => 'ไม่พบการเปิดสอนรายวิชา (course_offerings)']);
            return;
        }

        $courseId = (int)$offering['courses_id'];
        $currentUserId = $this->currentUserId();
        if ($currentUserId === null || !$this->userTeachesCourseId($currentUserId, $courseId)) {
            $this->sendForbiddenJson('คุณไม่มีสิทธิ์สร้างชุดข้อสอบในรายวิชาที่ไม่ได้สอน');
            return;
        }
        if (array_key_exists('courses_id', $input) && $input['courses_id'] !== '' && $input['courses_id'] !== null) {
            $inputCourseId = $this->parsePositiveId($input['courses_id']);
            if ($inputCourseId !== $courseId) {
                $this->json(422, null, [
                    'code'    => 'OFFERING_COURSE_MISMATCH',
                    'message' => 'courses_id ไม่ตรงกับรายวิชาของ course_offerings ที่ระบุ',
                ]);
                return;
            }
        }

        $defaultMaxAttempts = class_exists('SystemSettingModel')
            ? SystemSettingModel::getInt('default_max_attempts', 1)
            : 1;
        $defaultGraceMin = class_exists('SystemSettingModel')
            ? SystemSettingModel::getInt('default_grace_period_min', 5)
            : 5;

        $kind        = trim((string)($input['kind'] ?? 'quiz'));
        $title       = trim((string)($input['title'] ?? ''));
        $mode        = trim((string)($input['mode'] ?? 'fixed'));
        $durationMin = $this->parsePositiveId($input['duration_min'] ?? '');
        $maxAttempts = $this->parsePositiveId($input['max_attempts'] ?? $defaultMaxAttempts);
        $openAt      = trim((string)($input['open_at'] ?? ''));
        $closeAt     = trim((string)($input['close_at'] ?? ''));
        $status      = 'draft';

        // เพิ่มตรวจ parent_exam_id ก่อนเรียก $this->model->createExam(...)
        $parentExamId = null;
        if (array_key_exists('parent_exam_id', $input) && $input['parent_exam_id'] !== null && $input['parent_exam_id'] !== '') {
            $parentExamId = $this->parsePositiveId($input['parent_exam_id']);
            if ($parentExamId === null) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'parent_exam_id ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
            $parentDetail = $this->model->findExamDetail($parentExamId);
            if (!$parentDetail) {
                $this->json(404, null, ['code' => 'PARENT_EXAM_NOT_FOUND', 'message' => 'ไม่พบชุดข้อสอบหลัก (parent_exam_id) ที่ระบุ']);
                return;
            }
            if ((int)$parentDetail['exam']['courses_id'] !== $courseId) {
                $this->json(422, null, [
                    'code'    => 'PARENT_EXAM_COURSE_MISMATCH',
                    'message' => 'ชุดข้อสอบหลัก (parent_exam_id) ต้องอยู่ในรายวิชาเดียวกัน',
                ]);
                return;
            }
        }

        $showAnswer  = isset($input['show_answer']) && trim((string)$input['show_answer']) !== ''
            ? trim((string)$input['show_answer'])
            : null;

        if (
            !in_array($kind, ExamModel::ALLOWED_KINDS, true)
            || !in_array($mode, ExamModel::ALLOWED_MODES, true)
            || !in_array($status, ExamModel::ALLOWED_STATUSES, true)
            || ($showAnswer !== null && !in_array($showAnswer, ExamModel::ALLOWED_SHOW_ANSWER, true))
        ) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'ค่า kind, mode, status หรือ show_answer ไม่ถูกต้อง']);
            return;
        }

        if ($title === '' || mb_strlen($title) > 150 || $durationMin === null || $maxAttempts === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ title, duration_min (>0) และ max_attempts (>0)']);
            return;
        }

        if ($openAt === '' || $closeAt === '' || strtotime($closeAt) <= strtotime($openAt)) {
            $this->json(422, null, ['code' => 'INVALID_TIME_WINDOW', 'message' => 'close_at ต้องมากกว่า open_at']);
            return;
        }

        $sectionIds = $this->parseIdArray($input['section_ids'] ?? []);
        if ($sectionIds === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'section_ids ต้องเป็นอาร์เรย์ของจำนวนเต็มบวก']);
            return;
        }

        $invalidSections = $this->model->findInvalidSectionIds($offeringId, $sectionIds);
        if ($invalidSections !== []) {
            $this->json(422, null, [
                'code'    => 'SECTION_OFFERING_MISMATCH',
                'message' => 'พบกลุ่มเรียนที่ไม่ได้อยู่ใน course_offerings นี้: ' . implode(',', $invalidSections),
            ]);
            return;
        }

        $examId = $this->model->createExam([
            'course_offerings_id'      => $offeringId,
            'courses_id'               => $courseId,
            'parent_exam_id'           => $parentExamId,
            'created_by'               => $this->currentUserId(),
            'kind'                     => $kind,
            'title'                    => $title,
            'mode'                     => $mode,
            'duration_min'             => $durationMin,
            'grace_period_min' => isset($input['grace_period_min']) && $input['grace_period_min'] !== ''
                ? max(0, (int)$input['grace_period_min'])
                : $defaultGraceMin,
            'max_attempts'             => $maxAttempts,
            'open_at'                  => $openAt,
            'close_at'                 => $closeAt,
            'show_answer'              => $showAnswer,
            'shuffle_questions'        => !empty($input['shuffle_questions']) ? 1 : 0,
            'require_exam_code'        => !empty($input['require_exam_code']) ? 1 : 0,
            'access_code_ttl_min'      => isset($input['access_code_ttl_min']) ? max(1, (int)$input['access_code_ttl_min']) : 10,
            'require_code_on_resume'   => array_key_exists('require_code_on_resume', $input) ? (!empty($input['require_code_on_resume']) ? 1 : 0) : 1,
            'require_location_consent' => !empty($input['require_location_consent']) ? 1 : 0,
            'status'                   => $status,
        ], $sectionIds);

        $this->json(201, $this->model->findExamDetail($examId), null);
    }

    // POST /exams/{id} (รองรับ _method=DELETE)
    public function update(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input = $this->readInput();
        $method = strtoupper(trim((string)($input['_method'] ?? ($_SERVER['REQUEST_METHOD'] ?? 'POST'))));
        if ($method === 'DELETE') {
            $this->destroy($examId);
            return;
        }

        $this->json(405, null, ['code' => 'METHOD_NOT_ALLOWED', 'message' => 'ใช้ _method=DELETE หรือ endpoint /sections และ /questions']);
    }

    // POST /exams/{id}/delete
    public function destroy(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $detail = $this->model->findExamDetail($examId);
        if (!$detail) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }
        if (!$this->assertCanAccessExam($detail)) {
            return;
        }
        $examStatus = (string)($detail['exam']['status'] ?? '');
        if ($examStatus !== 'draft') {
            $this->json(409, null, [
                'code'    => 'EXAM_NOT_DRAFT',
                'message' => 'สามารถลบชุดข้อสอบได้เฉพาะสถานะ draft เท่านั้น',
            ]);
            return;
        }

        if ($this->model->countExamAttempts($examId) > 0) {
            $this->json(409, null, [
                'code'    => 'EXAM_HAS_ATTEMPTS',
                'message' => 'ไม่สามารถลบชุดข้อสอบได้เนื่องจากมีผู้เข้าสอบหรือประวัติการสอบในระบบแล้ว',
            ]);
            return;
        }

        $this->model->softDeleteExam($examId);
        $this->json(200, ['deleted_id' => $examId], null);
    }

    // POST /exams/{id}/sections
    public function syncSections(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $detail = $this->model->findExamDetail($examId);
        if (!$detail) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }
        if (!$this->assertCanAccessExam($detail)) {
            return;
        }
        if (($detail['exam']['status'] ?? '') !== 'draft') {
            $this->json(409, null, [
                'code'    => 'EXAM_NOT_DRAFT',
                'message' => 'สามารถแก้ไขกลุ่มเรียนหรือข้อสอบในชุดสอบได้เฉพาะสถานะ draft เท่านั้น',
            ]);
            return;
        }

        $input = $this->readInput();
        $sectionIds = $this->parseIdArray($input['section_ids'] ?? []);
        if ($sectionIds === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'section_ids ต้องเป็นอาร์เรย์ของจำนวนเต็มบวก']);
            return;
        }

        $offeringId = (int)$detail['exam']['course_offerings_id'];
        $invalidSections = $this->model->findInvalidSectionIds($offeringId, $sectionIds);
        if ($invalidSections !== []) {
            $this->json(422, null, [
                'code'    => 'SECTION_OFFERING_MISMATCH',
                'message' => 'พบกลุ่มเรียนที่ไม่ได้อยู่ใน course_offerings ของชุดสอบนี้: ' . implode(',', $invalidSections),
            ]);
            return;
        }

        $this->model->syncExamSections($examId, $offeringId, $sectionIds);
        $this->json(200, $this->model->findExamDetail($examId), null);
    }

    // POST /exams/{id}/questions
    public function syncQuestions(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $detail = $this->model->findExamDetail($examId);
        if (!$detail) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }
        if (!$this->assertCanAccessExam($detail)) {
            return;
        }
        if (($detail['exam']['status'] ?? '') !== 'draft') {
            $this->json(409, null, [
                'code'    => 'EXAM_NOT_DRAFT',
                'message' => 'สามารถแก้ไขกลุ่มเรียนหรือข้อสอบในชุดสอบได้เฉพาะสถานะ draft เท่านั้น',
            ]);
            return;
        }

        $input = $this->readInput();
        $rawQuestions = $input['questions'] ?? null;
        if (!is_array($rawQuestions)) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาส่งรายการ questions เป็นอาร์เรย์']);
            return;
        }

        $examCourseId = (int)$detail['exam']['courses_id'];
        $prepared = [];
        $seenVersions = [];
        $seenOrders   = [];

        foreach ($rawQuestions as $idx => $item) {
            if (!is_array($item)) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'ข้อมูลข้อสอบในลำดับที่ ' . ($idx + 1) . ' ไม่ถูกต้อง']);
                return;
            }

            $versionId = $this->parsePositiveId($item['question_version_id'] ?? '');
            $sortOrder = isset($item['sort_order']) ? $this->parsePositiveId($item['sort_order']) : ($idx + 1);
            $score     = isset($item['score']) && is_numeric($item['score']) ? (float)$item['score'] : -1.0;

            if ($versionId === null || $sortOrder === null || $score < 0) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ question_version_id, sort_order (>=1) และ score (>=0) ให้ถูกต้อง']);
                return;
            }

            if (isset($seenVersions[$versionId])) {
                $this->json(422, null, ['code' => 'DUPLICATE_QUESTION_VERSION', 'message' => 'พบ question_version_id ซ้ำในชุดสอบเดียวกัน']);
                return;
            }
            if (isset($seenOrders[$sortOrder])) {
                $this->json(422, null, ['code' => 'DUPLICATE_SORT_ORDER', 'message' => 'พบลำดับข้อ (sort_order) ซ้ำในชุดสอบเดียวกัน']);
                return;
            }

            $qv = $this->model->findQuestionVersionWithCourse($versionId);
            if (!$qv || $qv['courses_id'] === null || (int)$qv['courses_id'] !== $examCourseId) {
                $this->json(422, null, [
                    'code'    => 'QUESTION_VERSION_COURSE_MISMATCH',
                    'message' => "question_version_id {$versionId} ไม่มีอยู่จริงหรือไม่ได้อยู่ในรายวิชาเดียวกับชุดข้อสอบ",
                ]);
                return;
            }

            $seenVersions[$versionId] = true;
            $seenOrders[$sortOrder]   = true;
            $prepared[] = [
                'questions_id'        => (int)$qv['questions_id'],
                'question_version_id' => $versionId,
                'sort_order'          => $sortOrder,
                'score'               => round($score, 2),
            ];
        }

        try {
            $this->model->syncExamQuestions($examId, $examCourseId, $prepared);
        } catch (PDOException $e) {
            if ($e->getCode() === '45000') {
                $this->json(409, null, ['code' => 'EXAM_IN_PROGRESS', 'message' => $e->getMessage()]);
                return;
            }
            throw $e;
        }

        $this->json(200, $this->model->findExamDetail($examId), null);
    }

    private function canAccessExam(array $examDetail): bool
    {
        $currentUserId = $this->currentUserId();
        if ($currentUserId === null) {
            return false;
        }

        $exam = $examDetail['exam'] ?? $examDetail;
        $createdBy = isset($exam['created_by']) ? (int)$exam['created_by'] : 0;
        $courseId  = isset($exam['courses_id']) ? (int)$exam['courses_id'] : 0;

        return ($createdBy > 0 && $createdBy === $currentUserId)
            || ($courseId > 0 && $this->userTeachesCourseId($currentUserId, $courseId));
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

    private function assertCanAccessExam(array $examDetail): bool
    {
        if (!$this->canAccessExam($examDetail)) {
            $this->json(403, null, [
                'code'    => 'FORBIDDEN',
                'message' => 'คุณไม่มีสิทธิ์เข้าถึงหรือแก้ไขชุดข้อสอบของผู้อื่น',
            ]);
            return false;
        }

        return true;
    }
}