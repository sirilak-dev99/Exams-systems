<?php

declare(strict_types=1);

final class AdminStudentController extends Controller
{
    private AdminStudentModel $model;
    private AuditLogModel $auditModel;

    public function __construct()
    {
        $this->model = new AdminStudentModel();
        $this->auditModel = new AuditLogModel();
    }

    // GET /api/admin/students
    public function index(): void
    {
        $this->requireStudentAdminAccess();

        $search = isset($_GET['q']) ? trim((string)$_GET['q']) : null;

        $programVersionId = null;
        if (isset($_GET['program_versions_id']) && $_GET['program_versions_id'] !== '') {
            $programVersionId = $this->parsePositiveId($_GET['program_versions_id']);
            if ($programVersionId === null) {
                $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'program_versions_id ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
        }

        $yearLevel = null;
        if (isset($_GET['year_level']) && $_GET['year_level'] !== '') {
            $yearLevel = $this->parsePositiveId($_GET['year_level']);
            if ($yearLevel === null || $yearLevel < 1 || $yearLevel > 8) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'year_level ต้องอยู่ระหว่าง 1 ถึง 8']);
                return;
            }
        }

        $status = null;
        if (isset($_GET['status']) && trim((string)$_GET['status']) !== '') {
            $status = strtolower(trim((string)$_GET['status']));
            if (!in_array($status, AdminStudentModel::ALLOWED_ENROLLMENT_STATUSES, true)) {
                $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'status ไม่ถูกต้อง']);
                return;
            }
        }

        $limit  = isset($_GET['limit']) && is_numeric($_GET['limit']) ? max(1, min(200, (int)$_GET['limit'])) : 50;
        $offset = isset($_GET['offset']) && is_numeric($_GET['offset']) ? max(0, (int)$_GET['offset']) : 0;

        $students = $this->model->listStudents($search, $programVersionId, $yearLevel, $status, $limit, $offset);

        $this->json(200, ['students' => $students], null);
    }

    // GET /api/admin/students/{id}
    public function show(int|string $id): void
    {
        $this->requireStudentAdminAccess();

        $userId = $this->parsePositiveId($id);
        if ($userId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสนิสิต (user_id) ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $detail = $this->model->findStudentDetail($userId);
        if (!$detail) {
            $this->json(404, null, ['code' => 'USER_NOT_FOUND', 'message' => 'ไม่พบข้อมูลนิสิตที่ระบุ']);
            return;
        }

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $this->auditModel->record(
            $actorId,
            'VIEW_STUDENT_DETAIL',
            'users',
            $userId,
            null,
            ['target_user_id' => $userId],
            'เปิดดูรายละเอียดทะเบียนนิสิต',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(200, $detail, null);
    }

    // POST /api/admin/students/{id}/enrollments
    public function storeEnrollment(int|string $id): void
    {
        $this->requireStudentAdminAccess();
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $userId = $this->parsePositiveId($id);
        if ($userId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสผู้ใช้ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input      = $this->readInput();
        $pvId       = $this->parsePositiveId($input['program_versions_id'] ?? null);
        $admYear    = $this->parsePositiveId($input['admission_year'] ?? null);
        $yearLevel  = array_key_exists('current_year_level', $input)
            ? $this->parsePositiveId($input['current_year_level'])
            : 1;
        $status     = isset($input['status']) && trim((string)$input['status']) !== ''
            ? strtolower(trim((string)$input['status']))
            : 'studying';
        $startedAt  = trim((string)($input['started_at'] ?? date('Y-m-d')));
        $gradAtRaw  = isset($input['graduated_at']) && trim((string)$input['graduated_at']) !== ''
            ? trim((string)$input['graduated_at'])
            : null;

        if ($pvId === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ program_versions_id ที่ถูกต้อง']);
            return;
        }

        if ($admYear === null || $admYear < 2500) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'admission_year ต้องเป็นปี พ.ศ. ตั้งแต่ 2500 ขึ้นไป']);
            return;
        }

        if ($yearLevel === null || $yearLevel < 1 || $yearLevel > 8) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'current_year_level ต้องอยู่ระหว่าง 1 ถึง 8']);
            return;
        }

        if (!in_array($status, AdminStudentModel::ALLOWED_ENROLLMENT_STATUSES, true)) {
            $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'status ไม่ถูกต้อง']);
            return;
        }

        if (!$this->isValidDate($startedAt)) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'started_at ต้องอยู่ในรูปแบบ YYYY-MM-DD']);
            return;
        }

        if ($gradAtRaw !== null && (!$this->isValidDate($gradAtRaw) || $gradAtRaw < $startedAt)) {
            $this->json(422, null, ['code' => 'INVALID_DATES', 'message' => 'graduated_at ต้องอยู่ในรูปแบบ YYYY-MM-DD และไม่น้อยกว่า started_at']);
            return;
        }

        $result = $this->model->createEnrollment($userId, [
            'program_versions_id' => $pvId,
            'admission_year'      => $admYear,
            'current_year_level'  => $yearLevel,
            'status'              => $status,
            'started_at'          => $startedAt,
            'graduated_at'        => $gradAtRaw,
        ]);

        if (isset($result['error'])) {
            [$statusCode, $code, $message] = $result['error'];
            $this->json($statusCode, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $enrollmentId = $result['data']['enrollment']['id_enrollments']
            ?? $result['data']['id_enrollments']
            ?? $userId;

        $this->auditModel->record(
            $actorId,
            'CREATE_STUDENT_ENROLLMENT',
            'student_program_enrollments',
            (int)$enrollmentId,
            null,
            [
                'target_user_id'      => $userId,
                'program_versions_id' => $pvId,
                'admission_year'      => $admYear,
                'current_year_level'  => $yearLevel,
                'status'              => $status,
            ],
            'เพิ่มข้อมูลการลงทะเบียนหลักสูตรของนิสิต',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(201, $result['data'], null);
    }

    // POST /api/admin/enrollments/{id}
    public function updateEnrollment(int|string $id): void
    {
        $this->requireStudentAdminAccess();
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $enrollmentId = $this->parsePositiveId($id);
        if ($enrollmentId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสการลงทะเบียนต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input   = $this->readInput();
        $payload = [];

        if (array_key_exists('admission_year', $input)) {
            $admYear = $this->parsePositiveId($input['admission_year']);
            if ($admYear === null || $admYear < 2500) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'admission_year ต้องเป็นปี พ.ศ. ตั้งแต่ 2500 ขึ้นไป']);
                return;
            }
            $payload['admission_year'] = $admYear;
        }

        if (array_key_exists('current_year_level', $input)) {
            $yl = $this->parsePositiveId($input['current_year_level']);
            if ($yl === null || $yl < 1 || $yl > 8) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'current_year_level ต้องอยู่ระหว่าง 1 ถึง 8']);
                return;
            }
            $payload['current_year_level'] = $yl;
        }

        if (array_key_exists('status', $input)) {
            $st = strtolower(trim((string)$input['status']));
            if (!in_array($st, AdminStudentModel::ALLOWED_ENROLLMENT_STATUSES, true)) {
                $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'status ไม่ถูกต้อง']);
                return;
            }
            $payload['status'] = $st;
        }

        if (array_key_exists('started_at', $input)) {
            $sa = trim((string)$input['started_at']);
            if (!$this->isValidDate($sa)) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'started_at ต้องอยู่ในรูปแบบ YYYY-MM-DD']);
                return;
            }
            $payload['started_at'] = $sa;
        }

        if (array_key_exists('graduated_at', $input)) {
            $ga = $input['graduated_at'] !== null ? trim((string)$input['graduated_at']) : '';
            if ($ga === '') {
                $payload['graduated_at'] = null;
            } elseif (!$this->isValidDate($ga)) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'graduated_at ต้องอยู่ในรูปแบบ YYYY-MM-DD']);
                return;
            } else {
                $payload['graduated_at'] = $ga;
            }
        }

        if (array_key_exists('academic_terms_id', $input) && $input['academic_terms_id'] !== null && $input['academic_terms_id'] !== '') {
            $termId = $this->parsePositiveId($input['academic_terms_id']);
            if ($termId === null) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'academic_terms_id ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
            $payload['academic_terms_id'] = $termId;
        }

        if (array_key_exists('reason', $input) && $input['reason'] !== null) {
            $reason = trim((string)$input['reason']);
            if (mb_strlen($reason) > 255) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'reason ต้องไม่เกิน 255 ตัวอักษร']);
                return;
            }
            $payload['reason'] = $reason !== '' ? $reason : null;
        }

        $result = $this->model->updateEnrollment($enrollmentId, $payload, $actorId);
        if (isset($result['error'])) {
            [$statusCode, $code, $message] = $result['error'];
            $this->json($statusCode, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /api/admin/students/promote
    public function promoteBatch(): void
    {
        if (!$this->requireAdminOnly()) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $input    = $this->readInput();
        $pvId     = $this->parsePositiveId($input['program_versions_id'] ?? null);
        $termId   = $this->parsePositiveId($input['academic_terms_id'] ?? null);
        $fromYear = $this->parsePositiveId($input['from_year_level'] ?? null);
        $toYear   = $this->parsePositiveId($input['to_year_level'] ?? null);

        $note = trim((string)($input['note'] ?? ''));
        if ($note === '') {
            $this->json(422, null, [
                'code'    => 'REASON_REQUIRED',
                'message' => 'กรุณาระบุเหตุผล (note) สำหรับการเลื่อนชั้นปีแบบ Manual',
            ]);
            return;
        }

        if ($pvId === null || $termId === null) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุ program_versions_id และ academic_terms_id',
            ]);
            return;
        }

        if ($fromYear === null || $fromYear < 1 || $fromYear > 7) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'from_year_level ต้องอยู่ระหว่าง 1 ถึง 7',
            ]);
            return;
        }

        if ($toYear === null || $toYear < 2 || $toYear > 8 || $toYear <= $fromYear) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'to_year_level ต้องอยู่ระหว่าง 2 ถึง 8 และมากกว่า from_year_level',
            ]);
            return;
        }

        if (mb_strlen($note) > 255) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'note ต้องไม่เกิน 255 ตัวอักษร',
            ]);
            return;
        }

        $enrollmentIds = null;
        if (array_key_exists('enrollment_ids', $input) && $input['enrollment_ids'] !== null) {
            $parsedIds = $this->parseIdArray($input['enrollment_ids']);
            if ($parsedIds === null || $parsedIds === []) {
                $this->json(422, null, [
                    'code'    => 'VALIDATION_ERROR',
                    'message' => 'enrollment_ids ต้องเป็นอาร์เรย์ของจำนวนเต็มบวกที่ไม่ว่าง',
                ]);
                return;
            }
            $enrollmentIds = array_values(array_unique($parsedIds));
        }

        $result = $this->model->promoteBatch(
            $pvId,
            $termId,
            $fromYear,
            $toYear,
            $note,
            $enrollmentIds,
            $actorId
        );

        if (isset($result['error'])) {
            [$statusCode, $code, $message] = $result['error'];
            $this->json($statusCode, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(201, $result['data'], null);
    }

    // GET /api/admin/students/promotion-batches
    public function promotionBatches(): void
    {
        $this->requireStudentAdminAccess();

        $limit = isset($_GET['limit']) && is_numeric($_GET['limit']) ? max(1, min(100, (int)$_GET['limit'])) : 30;
        $batches = $this->model->listPromotionBatches($limit);

        $this->json(200, ['promotion_batches' => $batches], null);
    }

    private function isValidDate(string $date): bool
    {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            return false;
        }
        [$y, $m, $d] = array_map('intval', explode('-', $date));
        return checkdate($m, $d, $y);
    }

    private function requireAuthenticatedUserId(): ?int
    {
        Security::startSession();

        $uid = $_SESSION['user']['id_users']
            ?? $_SESSION['user_id']
            ?? $_SESSION['id_users']
            ?? null;

        if ($uid === null || (int)$uid <= 0) {
            $this->json(401, null, [
                'code'    => 'UNAUTHORIZED',
                'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน',
            ]);
            return null;
        }

        return (int)$uid;
    }

    private function requireStudentAdminAccess(): void
    {
        Security::requireLogin();
        if (Security::hasAnyRole(['admin', 'super_admin', 'academic_staff'])) {
            return;
        }

        Security::requirePermission('user.manage');
    }

    // POST /api/admin/students/graduate
    public function graduateBatch(): void
    {
        if (!$this->requireAdminOnly()) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $input = $this->readInput();
        $termId = $this->parsePositiveId($input['academic_terms_id'] ?? null);
        $gradDate = isset($input['graduated_date']) && trim((string)$input['graduated_date']) !== ''
            ? trim((string)$input['graduated_date'])
            : date('Y-m-d');

        $pvId = null;
        if (array_key_exists('program_versions_id', $input) && $input['program_versions_id'] !== null && $input['program_versions_id'] !== '') {
            $pvId = $this->parsePositiveId($input['program_versions_id']);
            if ($pvId === null) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'program_versions_id ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
        }

        $note = trim((string)($input['note'] ?? ''));
        if ($note === '') {
            $this->json(422, null, [
                'code'    => 'REASON_REQUIRED',
                'message' => 'กรุณาระบุเหตุผล (note) สำหรับการบันทึกจบการศึกษาแบบ Manual',
            ]);
            return;
        }

        if ($termId === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ academic_terms_id']);
            return;
        }

        if (!$this->isValidDate($gradDate)) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'graduated_date ต้องอยู่ในรูปแบบ YYYY-MM-DD']);
            return;
        }

        if (mb_strlen($note) > 255) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'note ต้องไม่เกิน 255 ตัวอักษร']);
            return;
        }

        $enrollmentIds = null;
        if (array_key_exists('enrollment_ids', $input) && $input['enrollment_ids'] !== null) {
            $parsedIds = $this->parseIdArray($input['enrollment_ids']);
            if ($parsedIds === null || $parsedIds === []) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'enrollment_ids ต้องเป็นอาร์เรย์ของจำนวนเต็มบวกที่ไม่ว่าง']);
                return;
            }
            $enrollmentIds = array_values(array_unique($parsedIds));
        }

        $result = $this->model->graduateBatch(
            $termId,
            $gradDate,
            $pvId,
            $note,
            $enrollmentIds,
            $actorId
        );

        if (isset($result['error'])) {
            [$statusCode, $code, $message] = $result['error'];
            $this->json($statusCode, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $batch = $result['data']['batch'] ?? [];
        $batchId = $batch['id_student_graduation_batches'] ?? null;
        $graduatedIds = array_values(array_unique($result['data']['graduated_enrollment_ids'] ?? []));

        $this->auditModel->record(
            $actorId,
            'GRADUATE_STUDENTS_BATCH',
            'student_graduation_batches',
            $batchId !== null ? (int)$batchId : null,
            null,
            [
                'program_versions_id' => $pvId,
                'academic_terms_id'   => $termId,
                'graduated_date'      => $gradDate,
                'note'                => $note,
                'affected_count'      => $batch['affected_count'] ?? count($graduatedIds),
                'enrollment_ids'      => $graduatedIds,
            ],
            'บันทึกการจบการศึกษาของนิสิตแบบกลุ่ม',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(201, $result['data'], null);
    }

    // GET /api/admin/students/graduation-batches
    public function graduationBatches(): void
    {
        $this->requireStudentAdminAccess();

        $limit = isset($_GET['limit']) && is_numeric($_GET['limit']) ? max(1, min(100, (int)$_GET['limit'])) : 30;
        $batches = $this->model->listGraduationBatches($limit);

        $this->json(200, ['graduation_batches' => $batches], null);
    }

    private function requireAdminOnly(): bool
    {
        Security::requireLogin();
        if (Security::hasAnyRole(['admin', 'super_admin'])) {
            return true;
        }
        $this->json(403, null, [
            'code'    => 'FORBIDDEN',
            'message' => 'การปรับชั้นปีหรือบันทึกจบการศึกษาแบบ Manual สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น',
        ]);
        return false;
    }

    // GET /api/admin/students/{id}/progress
    public function progress(int|string $id): void
    {
        $this->requireStudentAdminAccess();

        $userId = $this->parsePositiveId($id);
        if ($userId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสนิสิตต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $service = new AcademicProgressionService();
        $data = $service->getStudentProgress($userId);

        if ($data === null) {
            $this->json(404, null, ['code' => 'ENROLLMENT_NOT_FOUND', 'message' => 'ไม่พบข้อมูลการลงทะเบียนหลักสูตรของนิสิต']);
            return;
        }

        $this->json(200, $data, null);
    }

    // GET /api/admin/students/lookup?student_code=66160157&academic_terms_id=1
    public function lookup(): void
    {
        $this->requireStudentAdminAccess();

        $studentCode = trim((string)($_GET['student_code'] ?? ''));
        $termId = isset($_GET['academic_terms_id']) && $_GET['academic_terms_id'] !== ''
            ? $this->parsePositiveId($_GET['academic_terms_id'])
            : null;

        $service = new StudentRegistryService();
        $result  = $service->lookupByStudentCode($studentCode, $termId);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /api/admin/students/{id}/sync-courses
    public function syncCourses(int|string $id): void
    {
        $this->requireStudentAdminAccess();
        $this->verifyCsrfIfWeb();

        $userId = $this->parsePositiveId($id);
        if ($userId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสนิสิตต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input        = $this->readInput();
        $enrollmentId = $this->parsePositiveId($input['enrollments_id'] ?? null);
        $termId       = $this->parsePositiveId($input['academic_terms_id'] ?? null);
        $courses      = is_array($input['courses'] ?? null) ? $input['courses'] : [];
        $dryRun       = array_key_exists('dry_run', $input) ? (bool)$input['dry_run'] : true;

        if ($enrollmentId === null || $termId === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ enrollments_id และ academic_terms_id']);
            return;
        }

        $service = new StudentRegistryService();
        $result  = $service->syncCourses($userId, $enrollmentId, $termId, $courses, $dryRun);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /api/admin/students/bulk-action
    public function bulkAction(): void
    {
        $this->requireStudentAdminAccess();
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $input   = $this->readInput();
        $action  = strtolower(trim((string)($input['action'] ?? '')));
        $userIds = $this->parseIdArray($input['user_ids'] ?? null);

        if (!in_array($action, ['deactivate', 'activate', 'change_year_level'], true)) {
            $this->json(422, null, [
                'code'    => 'INVALID_ACTION',
                'message' => 'action ต้องเป็น deactivate, activate หรือ change_year_level',
            ]);
            return;
        }

        if ($userIds === null || $userIds === []) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุ user_ids อย่างน้อย 1 คน',
            ]);
            return;
        }

        $userIds      = array_values(array_unique($userIds));
        $db           = Database::getConnection();
        $placeholders = implode(',', array_fill(0, count($userIds), '?'));
        $affected     = 0;
        $auditMeta    = ['user_ids' => $userIds];

        if ($action === 'deactivate' || $action === 'activate') {
            $activeVal = $action === 'activate' ? 1 : 0;
            $stmt = $db->prepare("
                UPDATE users
                SET active = ?
                WHERE id_users IN ({$placeholders})
                    AND deleted_at IS NULL
            ");
            $stmt->execute(array_merge([$activeVal], $userIds));
            $affected = $stmt->rowCount();
        } elseif ($action === 'change_year_level') {
            $targetYear = $this->parsePositiveId($input['to_year_level'] ?? null);
            if ($targetYear === null || $targetYear < 1 || $targetYear > 8) {
                $this->json(422, null, [
                    'code'    => 'VALIDATION_ERROR',
                    'message' => 'to_year_level ต้องอยู่ระหว่าง 1 ถึง 8',
                ]);
                return;
            }
            $stmt = $db->prepare("
                UPDATE student_program_enrollments
                SET current_year_level = ?
                WHERE users_id IN ({$placeholders})
                    AND status = 'studying'
            ");
            $stmt->execute(array_merge([$targetYear], $userIds));
            $affected = $stmt->rowCount();
            $auditMeta['to_year_level'] = $targetYear;
        }

        $auditMeta['affected_count'] = $affected;

        $this->auditModel->record(
            $actorId,
            'BULK_STUDENT_' . strtoupper($action),
            'users',
            null,
            null,
            $auditMeta,
            'จัดการข้อมูลนิสิตแบบหลายคน (' . $action . ')',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(200, [
            'action'         => $action,
            'affected_count' => $affected,
            'user_ids'       => $userIds,
        ], null);
    }

}
