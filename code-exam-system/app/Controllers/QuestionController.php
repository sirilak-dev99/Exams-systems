<?php

declare(strict_types=1);

final class QuestionController extends Controller
{
    private QuestionModel $model;

    public function __construct()
    {
        $this->model = new QuestionModel();
    }

    // GET /questions
    public function index(): void
    {
        Security::requirePermission('question.manage');

        $courseId = isset($_GET['courses_id']) && $_GET['courses_id'] !== ''
            ? $this->parsePositiveId($_GET['courses_id'])
            : null;
        $status = isset($_GET['status']) && trim((string)$_GET['status']) !== ''
            ? trim((string)$_GET['status'])
            : null;

        if ($courseId !== null && !$this->canAccessCourse($courseId)) {
            return;
        }

        $questions = $this->model->listQuestions($courseId, $status);

        if ($courseId === null) {
            $userId = $this->currentUserId();
            if ($userId === null) {
                $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
                return;
            }

            $taughtIds = array_map('intval', $this->model->getTaughtCourseIds($userId));
            $questions = array_values(array_filter(
                $questions,
                static fn(array $q): bool => isset($q['courses_id']) && in_array((int)$q['courses_id'], $taughtIds, true)
            ));
        }

        if (Security::wantsJson()) {
            $this->json(200, ['questions' => $questions], null);
            return;
        }

        $this->view('questions/index', ['pageTitle' => 'คลังข้อสอบ']);
    }

    // GET /questions/create
    public function create(): void
    {
        Security::requirePermission('question.manage');

        if (Security::wantsJson()) {
            $this->json(200, ['page' => 'questions/create'], null);
            return;
        }

        $this->view('questions/create', [
            'pageTitle' => 'สร้างคำถามใหม่',
            'error'     => null,
            'old'       => [],
        ]);
    }

    // GET /questions/{id}
    public function show(int|string $id): void
    {
        Security::requirePermission('question.manage');

        $questionId = $this->parsePositiveId($id);
        if ($questionId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $detail = $this->model->findQuestionWithLatestVersion($questionId);
        if (!$detail) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลข้อสอบ']);
            return;
        }

        $qCourseId = isset($detail['question']['courses_id']) ? (int)$detail['question']['courses_id'] : null;
        if (!$this->canAccessCourse($qCourseId)) {
            return;
        }

        $this->json(200, $detail, null);
    }

    // GET /questions/{id}/versions
    public function versions(int|string $id): void
    {
        Security::requirePermission('question.manage');

        $questionId = $this->parsePositiveId($id);
        if ($questionId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $detail = $this->model->findQuestionWithLatestVersion($questionId);
        if (!$detail) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลข้อสอบ']);
            return;
        }

        $qCourseId = isset($detail['question']['courses_id']) ? (int)$detail['question']['courses_id'] : null;
        if (!$this->canAccessCourse($qCourseId)) {
            return;
        }

        $this->json(200, [
            'questions_id' => $questionId,
            'versions'     => $this->model->getVersionsByQuestion($questionId),
        ], null);
    }

    // POST /questions (สร้างโจทย์ + เวอร์ชันแรก + ตัวเลือกใน Transaction เดียว)
    public function store(): void
    {
        Security::requirePermission('question.manage');
        $this->verifyCsrfIfWeb();

        $input = $this->readInput();
        $courseId = array_key_exists('courses_id', $input) && $input['courses_id'] !== null && $input['courses_id'] !== ''
            ? $this->parsePositiveId($input['courses_id'])
            : null;
        $chapterId = array_key_exists('chapters_id', $input) && $input['chapters_id'] !== null && $input['chapters_id'] !== ''
            ? $this->parsePositiveId($input['chapters_id'])
            : null;

        if ($chapterId !== null && $courseId === null) {
            $this->json(422, null, ['code' => 'COURSE_REQUIRED', 'message' => 'ต้องระบุ courses_id เมื่อระบุ chapters_id']);
            return;
        }

        if (!$this->model->courseExists($courseId)) {
            $this->json(404, null, ['code' => 'COURSE_NOT_FOUND', 'message' => 'ไม่พบรายวิชาที่ระบุ']);
            return;
        }
        if (!$this->canAccessCourse($courseId)) {
            return;
        }

        if ($chapterId !== null && !$this->model->chapterBelongsToCourse($chapterId, $courseId)) {
            $this->json(422, null, ['code' => 'CHAPTER_COURSE_MISMATCH', 'message' => 'บทเรียนไม่อยู่ในรายวิชาที่ระบุ']);
            return;
        }

        $bloomCode = strtoupper(trim((string)($input['bloom_levels_code'] ?? '')));
        $type = trim((string)($input['type'] ?? ''));
        $text = trim((string)($input['text'] ?? ''));
        $scoringLogic = strtolower(trim((string)($input['scoring_logic'] ?? 'all_or_nothing')));
        if ($scoringLogic === '' || $scoringLogic === 'partial') {
            $scoringLogic = $scoringLogic === 'partial' ? 'partial_credit' : 'all_or_nothing';
        }
        if (!in_array($scoringLogic, ['all_or_nothing', 'partial_credit'], true)) {
            $this->json(422, null, [
                'code'    => 'INVALID_SCORING_LOGIC',
                'message' => 'scoring_logic ต้องเป็น all_or_nothing หรือ partial_credit',
            ]);
            return;
        }
        $status = trim((string)($input['status'] ?? 'draft'));

        if ($bloomCode === '' || !$this->model->bloomCodeExists($bloomCode)) {
            $this->json(422, null, ['code' => 'INVALID_BLOOM_LEVEL', 'message' => 'bloom_levels_code ไม่ถูกต้องหรือไม่มีในระบบ']);
            return;
        }

        if (!in_array($type, QuestionModel::ALLOWED_TYPES, true)) {
            $this->json(422, null, ['code' => 'INVALID_QUESTION_TYPE', 'message' => 'type ของข้อสอบไม่ถูกต้อง']);
            return;
        }

        if ($text === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุข้อความคำถาม (text)']);
            return;
        }

        if (!in_array($status, QuestionModel::ALLOWED_STATUSES, true)) {
            $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'status ไม่ถูกต้อง']);
            return;
        }

        $options = is_array($input['options'] ?? null) ? $input['options'] : [];
        if (in_array($type, ['multiple_choice', 'true_false', 'matching'], true) && count($options) < 2) {
            $this->json(422, null, ['code' => 'OPTIONS_REQUIRED', 'message' => 'ข้อสอบประเภทนี้ต้องมีตัวเลือกอย่างน้อย 2 ตัวเลือก']);
            return;
        }

        if (in_array($type, ['multiple_choice', 'true_false'], true)) {
            $correctCount = 0;
            foreach ($options as $opt) {
                if (is_array($opt) && !empty($opt['is_correct'])) {
                    $correctCount++;
                }
            }

            if ($type === 'true_false' && $correctCount !== 1) {
                $this->json(422, null, [
                    'code'    => 'INVALID_TRUE_FALSE_KEY',
                    'message' => 'ข้อสอบแบบถูก/ผิด (true_false) ต้องมีตัวเลือกที่ถูกต้องเพียง 1 ข้อเท่านั้น',
                ]);
                return;
            }

            if ($type === 'multiple_choice' && $correctCount < 1) {
                $this->json(422, null, [
                    'code'    => 'MISSING_CORRECT_OPTION',
                    'message' => 'ข้อสอบปรนัย (multiple_choice) ต้องมีตัวเลือกที่ถูกต้องอย่างน้อย 1 ข้อ',
                ]);
                return;
            }
        }

        $imgCheck = $this->validateImageField($input['image'] ?? null);
        if ($imgCheck['error'] !== null) {
            $this->json(422, null, ['code' => 'INVALID_IMAGE', 'message' => $imgCheck['error']]);
            return;
        }

        $qData = [
            'chapters_id'         => $chapterId,
            'courses_id'          => $courseId,
            'scenario_id'         => isset($input['scenario_id']) && $input['scenario_id'] !== '' ? $this->parsePositiveId($input['scenario_id']) : null,
            'scenario_sort_order' => isset($input['scenario_sort_order']) && $input['scenario_sort_order'] !== '' ? $this->parsePositiveId($input['scenario_sort_order']) : null,
            'bloom_levels_code'   => $bloomCode,
            'type'                => $type,
            'text'                => $text,
            'image'               => $imgCheck['value'],
            'explanation'         => isset($input['explanation']) && trim((string)$input['explanation']) !== '' ? trim((string)$input['explanation']) : null,
            'manual_max_score'    => isset($input['manual_max_score']) && $input['manual_max_score'] !== '' ? (float)$input['manual_max_score'] : null,
            'shuffle_options'     => !empty($input['shuffle_options']) ? 1 : 0,
            'student_visible'     => !empty($input['student_visible']) ? 1 : 0,
            'status'              => $status,
            'scoring_logic'       => $scoringLogic !== '' ? $scoringLogic : 'all_or_nothing',
        ];

        $userId = $this->currentUserId();
        $created = $this->model->createQuestionWithInitialVersion($qData, $options, $userId);

        $this->json(201, $created, null);
    }

    // POST /questions/import (แนบไฟล์ = ตรวจอย่างเดียว · ส่ง rows = บันทึกทั้งหมดใน Transaction เดียว)
    public function import(): void
    {
        Security::requirePermission('question.manage');
        $this->verifyCsrfIfWeb();

        $isUpload = isset($_FILES['file']);
        $input = $isUpload ? $_POST : $this->readInput();

        $courseId = $this->parsePositiveId($input['courses_id'] ?? '');
        if ($courseId === null || !$this->model->courseExists($courseId)) {
            $this->json(422, null, ['code' => 'COURSE_REQUIRED', 'message' => 'กรุณาเลือกรายวิชาที่มีอยู่ในระบบ']);
            return;
        }

        if (!$this->canAccessCourse($courseId)) {
            return;
        }

        $chapterId = isset($input['chapters_id']) && $input['chapters_id'] !== '' && $input['chapters_id'] !== null
            ? $this->parsePositiveId($input['chapters_id'])
            : null;
        if ($chapterId !== null && !$this->model->chapterBelongsToCourse($chapterId, $courseId)) {
            $this->json(422, null, ['code' => 'CHAPTER_COURSE_MISMATCH', 'message' => 'บทเรียนไม่อยู่ในรายวิชาที่เลือก']);
            return;
        }

        $parser = new QuestionImportParser();
        $concepts = $this->model->findConceptCodesByCourse($courseId);

        if ($isUpload) {
            $file = $_FILES['file'];
            if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file((string)$file['tmp_name'])) {
                $this->json(422, null, ['code' => 'UPLOAD_FAILED', 'message' => 'อัปโหลดไฟล์ไม่สำเร็จ กรุณาลองใหม่']);
                return;
            }
            $maxMb = class_exists('SystemSettingModel')
                ? max(1, SystemSettingModel::getInt('max_import_file_mb', 10))
                : 10;

            if ((int)$file['size'] > $maxMb * 1024 * 1024) {
                $this->json(422, null, [
                    'code'    => 'FILE_TOO_LARGE',
                    'message' => "ไฟล์ต้องมีขนาดไม่เกิน {$maxMb} MB",
                ]);
                return;
            }
            $parsed = $parser->parseFile((string)$file['tmp_name'], (string)$file['name']);
            if ($parsed['error'] !== null) {
                $this->json(422, null, ['code' => 'INVALID_FILE', 'message' => $parsed['error']]);
                return;
            }
            $rows = array_map(static fn(array $r) => $parser->normalize($r, $concepts), $parsed['rows']);
            $this->json(200, [
                'file_name' => (string)$file['name'],
                'rows'      => $rows,
                'valid'     => count(array_filter($rows, static fn($r) => $r['errors'] === [])),
                'invalid'   => count(array_filter($rows, static fn($r) => $r['errors'] !== [])),
            ], null);
            return;
        }

        $status = trim((string)($input['status'] ?? 'draft'));
        if (!in_array($status, ['draft', 'published'], true)) {
            $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'status ต้องเป็น draft หรือ published']);
            return;
        }
        $rawRows = is_array($input['rows'] ?? null) ? $input['rows'] : [];
        if ($rawRows === [] || count($rawRows) > QuestionImportParser::MAX_ROWS) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'ต้องมีข้อสอบ 1–' . QuestionImportParser::MAX_ROWS . ' ข้อ']);
            return;
        }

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
            if ($row['errors'] !== [] || !$this->model->bloomCodeExists($row['bloom_levels_code'])) {
                $problems[] = ['no' => $row['no'], 'errors' => $row['errors'] ?: ['ระดับ Bloom ไม่ถูกต้อง']];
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
            $this->json(422, null, [
                'code'    => 'IMPORT_ROWS_INVALID',
                'message' => 'มีข้อสอบที่ยังไม่ถูกต้อง ' . count($problems) . ' ข้อ จึงยังไม่บันทึก',
                'details' => $problems,
            ]);
            return;
        }

        $ids = $this->model->importQuestions($items, $this->currentUserId());
        $this->json(201, ['created' => count($ids), 'question_ids' => $ids, 'status' => $status], null);
    }

    // POST /questions/{id} (แก้ไขโจทย์ สร้างเวอร์ชันใหม่เสมอ ไม่ทับของเดิม + รองรับ _method=DELETE)
    public function update(int|string $id): void
    {
        Security::requirePermission('question.manage');
        $this->verifyCsrfIfWeb();

        $questionId = $this->parsePositiveId($id);
        if ($questionId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input = $this->readInput();
        $method = strtoupper(trim((string)($input['_method'] ?? ($_SERVER['REQUEST_METHOD'] ?? 'POST'))));
        if ($method === 'DELETE') {
            $this->destroy($questionId);
            return;
        }

        $existingDetail = $this->model->findQuestionWithLatestVersion($questionId);
        $check = $this->validateExistingQuestionDetail($existingDetail);
        if (!$check['ok']) {
            [$statusCode, $errCode, $errMessage] = $check['error'];
            $this->json($statusCode, null, ['code' => $errCode, 'message' => $errMessage]);
            return;
        }

        /** @var array<string, mixed> $existingQ */
        $existingQ = $check['question'];
        $existingCourseId = $existingQ['courses_id'] !== null ? (int)$existingQ['courses_id'] : null;
        if (!$this->canAccessCourse($existingCourseId)) {
            return;
        }
        $courseId = array_key_exists('courses_id', $input)
            ? ($input['courses_id'] !== null && $input['courses_id'] !== '' ? $this->parsePositiveId($input['courses_id']) : null)
            : ($existingQ['courses_id'] !== null ? (int)$existingQ['courses_id'] : null);
        $chapterId = array_key_exists('chapters_id', $input)
            ? ($input['chapters_id'] !== null && $input['chapters_id'] !== '' ? $this->parsePositiveId($input['chapters_id']) : null)
            : ($existingQ['chapters_id'] !== null ? (int)$existingQ['chapters_id'] : null);

        if ($chapterId !== null && $courseId === null) {
            $this->json(422, null, ['code' => 'COURSE_REQUIRED', 'message' => 'ต้องระบุ courses_id เมื่อระบุ chapters_id']);
            return;
        }

        if (!$this->model->courseExists($courseId)) {
            $this->json(404, null, ['code' => 'COURSE_NOT_FOUND', 'message' => 'ไม่พบรายวิชาที่ระบุ']);
            return;
        }
        if ($courseId !== $existingCourseId && !$this->canAccessCourse($courseId)) {
            return;
        }

        if ($chapterId !== null && !$this->model->chapterBelongsToCourse($chapterId, $courseId)) {
            $this->json(422, null, ['code' => 'CHAPTER_COURSE_MISMATCH', 'message' => 'บทเรียนไม่อยู่ในรายวิชาที่ระบุ']);
            return;
        }

        $bloomCode = array_key_exists('bloom_levels_code', $input)
            ? strtoupper(trim((string)$input['bloom_levels_code']))
            : (string)$existingQ['bloom_levels_code'];
        $type = array_key_exists('type', $input) ? trim((string)$input['type']) : (string)$existingQ['type'];
        $text = array_key_exists('text', $input) ? trim((string)$input['text']) : (string)$existingQ['text'];
        $status = array_key_exists('status', $input) ? trim((string)$input['status']) : (string)$existingQ['status'];
        $scoringLogic = array_key_exists('scoring_logic', $input)
            ? strtolower(trim((string)$input['scoring_logic']))
            : strtolower(trim((string)($existingQ['scoring_logic'] ?? 'all_or_nothing')));
        if ($scoringLogic === '' || $scoringLogic === 'partial') {
            $scoringLogic = $scoringLogic === 'partial' ? 'partial_credit' : 'all_or_nothing';
        }
        if (!in_array($scoringLogic, ['all_or_nothing', 'partial_credit'], true)) {
            $this->json(422, null, [
                'code'    => 'INVALID_SCORING_LOGIC',
                'message' => 'scoring_logic ต้องเป็น all_or_nothing หรือ partial_credit',
            ]);
            return;
        }

        if ($bloomCode === '' || !$this->model->bloomCodeExists($bloomCode)) {
            $this->json(422, null, ['code' => 'INVALID_BLOOM_LEVEL', 'message' => 'bloom_levels_code ไม่ถูกต้อง']);
            return;
        }

        if (!in_array($type, QuestionModel::ALLOWED_TYPES, true)) {
            $this->json(422, null, ['code' => 'INVALID_QUESTION_TYPE', 'message' => 'type ของข้อสอบไม่ถูกต้อง']);
            return;
        }

        if ($text === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุข้อความคำถาม (text)']);
            return;
        }

        if (!in_array($status, QuestionModel::ALLOWED_STATUSES, true)) {
            $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'status ไม่ถูกต้อง']);
            return;
        }

        $options = array_key_exists('options', $input) && is_array($input['options'])
            ? $input['options']
            : null;

        if ($options !== null) {
            if (in_array($type, ['multiple_choice', 'true_false', 'matching'], true) && count($options) < 2) {
                $this->json(422, null, ['code' => 'OPTIONS_REQUIRED', 'message' => 'ข้อสอบประเภทนี้ต้องมีตัวเลือกอย่างน้อย 2 ตัวเลือก']);
                return;
            }

            if (in_array($type, ['multiple_choice', 'true_false'], true)) {
                $correctCount = 0;
                foreach ($options as $opt) {
                    if (is_array($opt) && !empty($opt['is_correct'])) {
                        $correctCount++;
                    }
                }

                if ($type === 'true_false' && $correctCount !== 1) {
                    $this->json(422, null, [
                        'code'    => 'INVALID_TRUE_FALSE_KEY',
                        'message' => 'ข้อสอบแบบถูก/ผิด (true_false) ต้องมีตัวเลือกที่ถูกต้องเพียง 1 ข้อเท่านั้น',
                    ]);
                    return;
                }

                if ($type === 'multiple_choice' && $correctCount < 1) {
                    $this->json(422, null, [
                        'code'    => 'MISSING_CORRECT_OPTION',
                        'message' => 'ข้อสอบปรนัย (multiple_choice) ต้องมีตัวเลือกที่ถูกต้องอย่างน้อย 1 ข้อ',
                    ]);
                    return;
                }
            }
        }

        $imageValue = $existingQ['image'];
        if (array_key_exists('image', $input)) {
            $imgCheck = $this->validateImageField($input['image']);
            if ($imgCheck['error'] !== null) {
                $this->json(422, null, ['code' => 'INVALID_IMAGE', 'message' => $imgCheck['error']]);
                return;
            }
            $imageValue = $imgCheck['value'];
        }

        $qData = [
            'chapters_id'         => $chapterId,
            'courses_id'          => $courseId,
            'scenario_id'         => array_key_exists('scenario_id', $input)
                ? ($input['scenario_id'] !== null && $input['scenario_id'] !== '' ? $this->parsePositiveId($input['scenario_id']) : null)
                : ($existingQ['scenario_id'] !== null ? (int)$existingQ['scenario_id'] : null),
            'scenario_sort_order' => array_key_exists('scenario_sort_order', $input)
                ? ($input['scenario_sort_order'] !== null && $input['scenario_sort_order'] !== '' ? $this->parsePositiveId($input['scenario_sort_order']) : null)
                : ($existingQ['scenario_sort_order'] !== null ? (int)$existingQ['scenario_sort_order'] : null),
            'bloom_levels_code'   => $bloomCode,
            'type'                => $type,
            'text'                => $text,
            'image'               => $imageValue,
            'explanation'         => array_key_exists('explanation', $input)
                ? (trim((string)$input['explanation']) !== '' ? trim((string)$input['explanation']) : null)
                : $existingQ['explanation'],
            'manual_max_score'    => array_key_exists('manual_max_score', $input)
                ? ($input['manual_max_score'] !== null && $input['manual_max_score'] !== '' ? (float)$input['manual_max_score'] : null)
                : ($existingQ['manual_max_score'] !== null ? (float)$existingQ['manual_max_score'] : null),
            'shuffle_options'     => array_key_exists('shuffle_options', $input) ? (!empty($input['shuffle_options']) ? 1 : 0) : (int)$existingQ['shuffle_options'],
            'student_visible'     => array_key_exists('student_visible', $input) ? (!empty($input['student_visible']) ? 1 : 0) : (int)$existingQ['student_visible'],
            'status'              => $status,
            'scoring_logic'       => $scoringLogic !== '' ? $scoringLogic : 'all_or_nothing',
        ];

        $userId = $this->currentUserId();
        $updated = $this->model->updateQuestionCreatingVersion($questionId, $qData, $options, $userId);

        $this->json(201, $updated, null);
    }

    // POST /questions/{id}/versions/{versionId} (รองรับ _method=DELETE เพื่อลบเวอร์ชันที่ยังไม่ถูกใช้ในชุดสอบ)
    public function deleteVersion(int|string $id, int|string $versionId): void
    {
        Security::requirePermission('question.manage');
        $this->verifyCsrfIfWeb();

        $qid = $this->parsePositiveId($id);
        $vid = $this->parsePositiveId($versionId);
        if ($qid === null || $vid === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสข้อสอบและรหัสเวอร์ชันต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input = $this->readInput();
        $method = strtoupper(trim((string)($input['_method'] ?? ($_SERVER['REQUEST_METHOD'] ?? 'POST'))));
        if ($method !== 'DELETE') {
            $this->json(405, null, ['code' => 'METHOD_NOT_ALLOWED', 'message' => 'ต้องระบุ _method=DELETE เพื่อลบเวอร์ชัน']);
            return;
        }

        $version = $this->model->findVersionById($qid, $vid);
        if (!$version) {
            $this->json(404, null, ['code' => 'VERSION_NOT_FOUND', 'message' => 'ไม่พบเวอร์ชันข้อสอบที่ระบุ']);
            return;
        }

        $detail = $this->model->findQuestionWithLatestVersion($qid);
        $qCourseId = isset($detail['question']['courses_id']) ? (int)$detail['question']['courses_id'] : null;
        if (!$this->canAccessCourse($qCourseId)) {
            return;
        }

        if ($this->model->isVersionUsedInExam($qid, $vid)) {
            $this->json(409, null, [
                'code'    => 'VERSION_IN_USE',
                'message' => 'ไม่สามารถลบเวอร์ชันข้อสอบนี้ได้ เนื่องจากถูกใช้งานอยู่ในชุดสอบแล้ว',
            ]);
            return;
        }

        if ($this->model->isLatestVersion($qid, $vid)) {
            $this->json(409, null, [
                'code'    => 'VERSION_IS_LATEST',
                'message' => 'ลบฉบับล่าสุดไม่ได้ เพราะเป็นฉบับที่ข้อสอบใช้อยู่ตอนนี้',
            ]);
            return;
        }

        try {
            $deleted = $this->model->deleteUnusedVersion($qid, $vid);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                $this->json(409, null, [
                    'code'    => 'VERSION_IN_USE',
                    'message' => 'ไม่สามารถลบเวอร์ชันข้อสอบนี้ได้ เนื่องจากมีข้อมูลอ้างอิงในระบบ',
                ]);
                return;
            }
            throw $e;
        }

        if (!$deleted) {
            $this->json(409, null, [
                'code'    => 'VERSION_IN_USE',
                'message' => 'ลบฉบับนี้ไม่สำเร็จ เนื่องจากถูกใช้งานในชุดสอบหรือเป็นฉบับล่าสุด',
            ]);
            return;
        }

        $this->json(200, ['deleted_version_id' => $vid], null);
    }

    // POST /questions/{id}/delete
    public function destroy(int|string $id): void
    {
        Security::requirePermission('question.manage');
        $this->verifyCsrfIfWeb();

        $qid = $this->parsePositiveId($id);
        if ($qid === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $detail = $this->model->findQuestionWithLatestVersion($qid);
        if (!$detail) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลข้อสอบ']);
            return;
        }

        $qCourseId = isset($detail['question']['courses_id']) ? (int)$detail['question']['courses_id'] : null;
        if (!$this->canAccessCourse($qCourseId)) {
            return;
        }

        if ($this->model->isQuestionUsedInExam($qid)) {
            $this->json(409, null, [
                'code'    => 'QUESTION_IN_USE',
                'message' => 'ไม่สามารถลบข้อสอบได้ เนื่องจากถูกใช้งานอยู่ในชุดสอบแล้ว',
            ]);
            return;
        }

        $this->model->softDeleteQuestion($qid);
        $this->json(200, ['deleted_id' => $qid, 'soft_deleted' => true], null);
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

    private function canAccessCourse(?int $courseId): bool
    {
        $userId = $this->currentUserId();
        if ($userId === null) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return false;
        }

        if ($courseId !== null && $this->model->userTeachesCourse($userId, $courseId)) {
            return true;
        }

        $this->json(403, null, [
            'code'    => 'FORBIDDEN',
            'message' => 'คุณไม่มีสิทธิ์เข้าถึงหรือจัดการข้อสอบของรายวิชานี้',
        ]);
        return false;
    }

    /**
     * ตรวจสอบความครบถ้วนของข้อมูลข้อสอบเดิม ($existingDetail) ก่อนนำไปใช้ต่อใน update()
     *
     * @param mixed $existingDetail
     * @return array{ok: bool, error?: array{0: int, 1: string, 2: string}, question?: array<string, mixed>}
     */
    private function validateExistingQuestionDetail(mixed $existingDetail): array
    {
        if (!is_array($existingDetail) || $existingDetail === []) {
            return [
                'ok' => false,
                'error' => [404, 'NOT_FOUND', 'ไม่พบข้อมูลข้อสอบ'],
            ];
        }

        $existingQ = $existingDetail['question'] ?? null;
        if (!is_array($existingQ) || $existingQ === []) {
            return [
                'ok' => false,
                'error' => [422, 'INVALID_EXISTING_QUESTION', 'โครงสร้างข้อมูลข้อสอบเดิมไม่สมบูรณ์'],
            ];
        }

        // คีย์บังคับที่ต้องมี และค่าต้องไม่เป็น null หรือ string ว่าง
        $requiredNonEmptyKeys = [
            'type',
            'text',
            'bloom_levels_code',
            'scoring_logic',
        ];

        foreach ($requiredNonEmptyKeys as $key) {
            if (!array_key_exists($key, $existingQ)) {
                return [
                    'ok' => false,
                    'error' => [422, 'MISSING_EXISTING_KEY', "ข้อมูลข้อสอบเดิมขาดคีย์ที่จำเป็น: {$key}"],
                ];
            }

            $val = $existingQ[$key];
            if ($val === null || (is_string($val) && trim($val) === '')) {
                return [
                    'ok' => false,
                    'error' => [422, 'INVALID_EXISTING_VALUE', "ข้อมูลข้อสอบเดิมในคีย์ {$key} ไม่ถูกต้องหรือเป็นค่าว่าง"],
                ];
            }
        }

        // คีย์ที่ต้องมีโครงสร้างคีย์อยู่เสมอ (ค่าเป็น null ได้ตาม schema)
        $requiredNullableKeys = [
            'chapters_id',
            'courses_id',
            'scenario_id',
            'scenario_sort_order',
            'image',
            'explanation',
            'manual_max_score',
            'shuffle_options',
            'student_visible',
            'status',
        ];

        foreach ($requiredNullableKeys as $key) {
            if (!array_key_exists($key, $existingQ)) {
                return [
                    'ok' => false,
                    'error' => [422, 'MISSING_EXISTING_KEY', "ข้อมูลข้อสอบเดิมขาดคีย์: {$key}"],
                ];
            }
        }

        return [
            'ok' => true,
            'question' => $existingQ,
        ];
    }

    // GET /uploads/questions/{filename}
    public function serveImage(string $filename): void
    {
        Security::requireLogin();

        $safeName = basename($filename);
        if ($safeName === '' || $safeName !== $filename || str_contains($safeName, '..')) {
            http_response_code(400);
            echo 'Invalid filename';
            return;
        }

        $filePath = dirname(__DIR__, 2) . '/storage/uploads/questions/' . $safeName;
        if (!is_file($filePath) || !is_readable($filePath)) {
            http_response_code(404);
            echo 'Image not found';
            return;
        }

        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = $finfo ? (finfo_file($finfo, $filePath) ?: 'application/octet-stream') : 'application/octet-stream';
        if ($finfo) {
            finfo_close($finfo);
        }

        header('Content-Type: ' . $mime);
        header('X-Content-Type-Options: nosniff');
        header('Content-Length: ' . (string)filesize($filePath));
        header('Content-Disposition: inline; filename="' . rawurlencode($safeName) . '"');
        header('Cache-Control: private, max-age=3600');
        readfile($filePath);
    }

    // POST /questions/upload-image (อัปโหลดรูปก่อนสร้างข้อสอบ หรือแนบให้ตัวเลือก)
    public function uploadImage(): void
    {
        Security::requirePermission('question.manage');
        $this->verifyCsrfIfWeb();

        $userId = $this->currentUserId();
        if ($userId === null) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return;
        }

        $uploaded = $this->processImageUpload('q_tmp_' . $userId);
        if ($uploaded === null) {
            return;
        }

        $this->json(201, $uploaded, null);
    }

    // POST /questions/{id}/image (อัปโหลดและอัปเดตรูปให้ข้อสอบพร้อมสร้างเวอร์ชันใหม่)
    public function uploadQuestionImage(int|string $id): void
    {
        Security::requirePermission('question.manage');
        $this->verifyCsrfIfWeb();

        $questionId = $this->parsePositiveId($id);
        if ($questionId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $existingDetail = $this->model->findQuestionWithLatestVersion($questionId);
        $check = $this->validateExistingQuestionDetail($existingDetail);
        if (!$check['ok']) {
            [$statusCode, $errCode, $errMessage] = $check['error'];
            $this->json($statusCode, null, ['code' => $errCode, 'message' => $errMessage]);
            return;
        }

        $existingQ = $check['question'];
        $courseId = $existingQ['courses_id'] !== null ? (int)$existingQ['courses_id'] : null;
        if (!$this->canAccessCourse($courseId)) {
            return;
        }

        $uploaded = $this->processImageUpload('q_' . $questionId);
        if ($uploaded === null) {
            return;
        }

        $qData = [
            'chapters_id'         => $existingQ['chapters_id'] !== null ? (int)$existingQ['chapters_id'] : null,
            'courses_id'          => $courseId,
            'scenario_id'         => $existingQ['scenario_id'] !== null ? (int)$existingQ['scenario_id'] : null,
            'scenario_sort_order' => $existingQ['scenario_sort_order'] !== null ? (int)$existingQ['scenario_sort_order'] : null,
            'bloom_levels_code'   => (string)$existingQ['bloom_levels_code'],
            'type'                => (string)$existingQ['type'],
            'text'                => (string)$existingQ['text'],
            'image'               => $uploaded['image_url'],
            'explanation'         => $existingQ['explanation'],
            'manual_max_score'    => $existingQ['manual_max_score'] !== null ? (float)$existingQ['manual_max_score'] : null,
            'shuffle_options'     => (int)$existingQ['shuffle_options'],
            'student_visible'     => (int)$existingQ['student_visible'],
            'status'              => (string)$existingQ['status'],
            'scoring_logic'       => (string)($existingQ['scoring_logic'] ?? 'all_or_nothing'),
        ];

        $userId = (int)$this->currentUserId();
        $updated = $this->model->updateQuestionCreatingVersion($questionId, $qData, null, $userId);

        $this->json(201, [
            'image_url' => $uploaded['image_url'],
            'file_name' => $uploaded['file_name'],
            'question'  => $updated['question'],
            'version'   => $updated['version'],
        ], null);
    }

    private function processImageUpload(string $prefix): ?array
    {
        $fileKey = isset($_FILES['image']) ? 'image' : (isset($_FILES['file']) ? 'file' : null);
        if ($fileKey === null || !is_array($_FILES[$fileKey])) {
            $this->json(422, null, ['code' => 'FILE_REQUIRED', 'message' => 'กรุณาแนบไฟล์รูปภาพในฟิลด์ image หรือ file']);
            return null;
        }

        $file = $_FILES[$fileKey];
        if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            $this->json(422, null, ['code' => 'UPLOAD_ERROR', 'message' => 'อัปโหลดรูปภาพไม่สำเร็จ']);
            return null;
        }

        $tmpName = (string)($file['tmp_name'] ?? '');
        if ($tmpName === '' || !is_file($tmpName) || !is_uploaded_file($tmpName)) {
            $this->json(422, null, ['code' => 'INVALID_UPLOAD_SOURCE', 'message' => 'ไม่พบไฟล์อัปโหลดชั่วคราวที่ถูกต้อง']);
            return null;
        }

        $maxBytes = 5 * 1024 * 1024; // 5 MB
        $size = (int)($file['size'] ?? 0);
        if ($size <= 0 || $size > $maxBytes) {
            $this->json(422, null, ['code' => 'INVALID_FILE_SIZE', 'message' => 'ขนาดรูปภาพต้องไม่เกิน 5 MB']);
            return null;
        }

        $originalName = basename((string)($file['name'] ?? 'image'));
        $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
        $allowedExt = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
        if ($ext === '' || !in_array($ext, $allowedExt, true)) {
            $this->json(422, null, ['code' => 'INVALID_FILE_TYPE', 'message' => 'รองรับเฉพาะไฟล์รูปภาพ jpg, jpeg, png, webp, gif']);
            return null;
        }

        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $detectedMime = $finfo ? (string)finfo_file($finfo, $tmpName) : '';
        if ($finfo) {
            finfo_close($finfo);
        }

        $allowedMimes = [
            'jpg'  => ['image/jpeg'],
            'jpeg' => ['image/jpeg'],
            'png'  => ['image/png'],
            'webp' => ['image/webp'],
            'gif'  => ['image/gif'],
        ];
        if ($detectedMime === '' || !in_array($detectedMime, $allowedMimes[$ext] ?? [], true)) {
            $this->json(422, null, ['code' => 'MIME_MISMATCH', 'message' => 'เนื้อหาไฟล์ไม่ตรงกับชนิดรูปภาพที่ระบุ']);
            return null;
        }

        $uploadDir = dirname(__DIR__, 2) . '/storage/uploads/questions';
        if (!is_dir($uploadDir) && !mkdir($uploadDir, 0775, true) && !is_dir($uploadDir)) {
            $this->json(500, null, ['code' => 'UPLOAD_DIR_ERROR', 'message' => 'ไม่สามารถสร้างโฟลเดอร์เก็บรูปภาพได้']);
            return null;
        }

        $storedName = $prefix . '_' . date('YmdHis') . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
        $targetPath = $uploadDir . '/' . $storedName;

        if (!move_uploaded_file($tmpName, $targetPath)) {
            $this->json(500, null, ['code' => 'MOVE_FILE_FAILED', 'message' => 'บันทึกรูปภาพลงเซิร์ฟเวอร์ไม่สำเร็จ']);
            return null;
        }

        $imageUrl = '/uploads/questions/' . $storedName;
        return [
            'file_name' => $originalName,
            'image_url' => $imageUrl,
            'file_type' => $ext,
            'size'      => $size,
        ];
    }
}
