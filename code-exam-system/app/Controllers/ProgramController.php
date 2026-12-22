<?php

declare(strict_types=1);

final class ProgramController extends Controller
{
    private ProgramModel $programModel;

    public function __construct()
    {
        $this->programModel = new ProgramModel();
    }

    // GET /programs
    public function index(): void
    {
        Security::requirePermission('program.manage');

        $programs = $this->programModel->getAll([
            'status' => $_GET['status'] ?? null,
            'q'      => $_GET['q'] ?? null,
        ]);

        if (Security::wantsJson()) {
            $this->json(200, ['programs' => $programs], null);
            return;
        }

        $this->view('programs/index', [
            'pageTitle' => 'จัดการหลักสูตร',
            'programs'  => $programs,
        ]);
    }

    // POST /programs
    public function store(): void
    {
        Security::requirePermission('program.manage');
        $this->verifyCsrfIfWeb();

        $input   = $this->readInput();
        $codeRaw = strtoupper(trim((string)($input['code'] ?? '')));
        $code    = $codeRaw !== '' ? $codeRaw : null;
        $name    = trim((string)($input['name'] ?? ''));
        $status  = trim((string)($input['status'] ?? 'active'));

        $durationYears = array_key_exists('duration_years', $input) && $input['duration_years'] !== ''
            ? $this->parsePositiveId($input['duration_years'])
            : 4;

        if ($name === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณากรอกชื่อหลักสูตร']);
            return;
        }

        if ($durationYears === null || $durationYears < 1 || $durationYears > 8) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'duration_years ต้องอยู่ระหว่าง 1 ถึง 8']);
            return;
        }

        if (!in_array($status, ProgramModel::ALLOWED_STATUSES, true)) {
            $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'สถานะต้องเป็น active, inactive หรือ archived']);
            return;
        }

        if ($code !== null && $this->programModel->codeExists($code)) {
            $this->json(409, null, ['code' => 'DUPLICATE_CODE', 'message' => 'รหัสหลักสูตรนี้มีอยู่ในระบบแล้ว']);
            return;
        }

        $newId   = $this->programModel->create([
            'code'           => $code,
            'name'           => $name,
            'duration_years' => $durationYears,
            'status'         => $status,
        ]);
        $program = $this->programModel->findById($newId);

        $this->json(201, ['program' => $program], null);
    }

    // POST /programs/{id} (รองรับ _method=DELETE ด้วย)
    public function update(int|string $id): void
    {
        Security::requirePermission('program.manage');
        $this->verifyCsrfIfWeb();

        $programId = $this->parsePositiveId($id);
        if ($programId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสหลักสูตรต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input  = $this->readInput();
        $method = strtoupper(trim((string)($input['_method'] ?? ($_SERVER['REQUEST_METHOD'] ?? 'POST'))));
        if ($method === 'DELETE') {
            $this->destroy($programId);
            return;
        }

        $existing = $this->programModel->findById($programId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลหลักสูตรที่ต้องการแก้ไข']);
            return;
        }

        $codeRaw = array_key_exists('code', $input)
            ? strtoupper(trim((string)$input['code']))
            : (string)($existing['code'] ?? '');
        $code   = $codeRaw !== '' ? $codeRaw : null;
        $name   = trim((string)($input['name'] ?? $existing['name']));
        $status = trim((string)($input['status'] ?? $existing['status']));

        $hasDurationInput = array_key_exists('duration_years', $input) && $input['duration_years'] !== '';
        $durationYears = $hasDurationInput
            ? $this->parsePositiveId($input['duration_years'])
            : (int)($existing['duration_years'] ?? 4);

        if ($name === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'ชื่อหลักสูตรห้ามว่าง']);
            return;
        }

        if ($durationYears === null || $durationYears < 1 || $durationYears > 8) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'duration_years ต้องอยู่ระหว่าง 1 ถึง 8']);
            return;
        }

        if (!in_array($status, ProgramModel::ALLOWED_STATUSES, true)) {
            $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'สถานะต้องเป็น active, inactive หรือ archived']);
            return;
        }

        if ($code !== null && $this->programModel->codeExists($code, $programId)) {
            $this->json(409, null, ['code' => 'DUPLICATE_CODE', 'message' => 'รหัสหลักสูตรซ้ำกับหลักสูตรอื่น']);
            return;
        }

        $this->programModel->update($programId, [
            'code'           => $code,
            'name'           => $name,
            'duration_years' => $durationYears,
            'status'         => $status,
        ]);

        $this->json(200, ['program' => $this->programModel->findById($programId)], null);
    }

    // POST /programs/{id}/delete หรือเรียกต่อจาก _method=DELETE
    public function destroy(int|string $id): void
    {
        Security::requirePermission('program.manage');
        $this->verifyCsrfIfWeb();

        $programId = $this->parsePositiveId($id);
        if ($programId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสหลักสูตรต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $existing = $this->programModel->findById($programId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลหลักสูตร']);
            return;
        }

        if ($this->programModel->hasDependencies($programId)) {
            $this->json(409, null, [
                'code'    => 'PROGRAM_IN_USE',
                'message' => 'ไม่สามารถลบหลักสูตรได้เนื่องจากมีรุ่นหลักสูตรผูกอยู่ แนะนำให้เปลี่ยนสถานะเป็น inactive หรือ archived แทน',
            ]);
            return;
        }

        $this->programModel->delete($programId);
        $this->json(200, ['deleted_id' => $programId], null);
    }

    // GET /programs/{id}/versions
    public function versions(int|string $id): void
    {
        Security::requirePermission('program.manage');

        $programId = $this->parsePositiveId($id);
        if ($programId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสหลักสูตรต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $program = $this->programModel->findById($programId);
        if (!$program) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลหลักสูตร']);
            return;
        }

        $versions = $this->programModel->getVersionsByProgramId($programId);
        $this->json(200, [
            'program'  => $program,
            'versions' => $versions,
        ], null);
    }

    // POST /programs/{id}/versions
    public function storeVersion(int|string $id): void
    {
        Security::requirePermission('program.manage');
        $this->verifyCsrfIfWeb();

        $programId = $this->parsePositiveId($id);
        if ($programId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสหลักสูตรต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $program = $this->programModel->findById($programId);
        if (!$program) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลหลักสูตร']);
            return;
        }

        $input         = $this->readInput();
        $versionNo     = (int)($input['version_no'] ?? 0);
        $effectiveFrom = !empty($input['effective_from']) ? trim((string)$input['effective_from']) : null;
        $effectiveTo   = !empty($input['effective_to']) ? trim((string)$input['effective_to']) : null;
        $status        = trim((string)($input['status'] ?? 'active'));

        if ($versionNo < 1) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'เลขรุ่นหลักสูตร (version_no) ต้องมากกว่าหรือเท่ากับ 1']);
            return;
        }

        if ($effectiveFrom !== null && $effectiveTo !== null && $effectiveTo < $effectiveFrom) {
            $this->json(422, null, ['code' => 'INVALID_DATE_RANGE', 'message' => 'effective_to ต้องไม่น้อยกว่า effective_from']);
            return;
        }

        if (!in_array($status, ProgramModel::ALLOWED_STATUSES, true)) {
            $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'สถานะต้องเป็น active, inactive หรือ archived']);
            return;
        }

        if ($this->programModel->versionNoExists($programId, $versionNo)) {
            $this->json(409, null, ['code' => 'DUPLICATE_VERSION', 'message' => 'รุ่นหลักสูตรนี้มีอยู่แล้วในหลักสูตรที่เลือก']);
            return;
        }

        $versionId = $this->programModel->createVersion($programId, [
            'version_no'     => $versionNo,
            'effective_from' => $effectiveFrom,
            'effective_to'   => $effectiveTo,
            'status'         => $status,
        ]);

        $this->json(201, [
            'id_program_versions' => $versionId,
            'programs_id'         => $programId,
            'version_no'          => $versionNo,
            'effective_from'      => $effectiveFrom,
            'effective_to'        => $effectiveTo,
            'status'              => $status,
        ], null);
    }

    // POST /program-versions/{id}/document
    public function uploadVersionDocument(int|string $id): void
    {
        Security::requirePermission('program.manage');
        $this->verifyCsrfIfWeb();

        $versionId = $this->parsePositiveId($id);
        if ($versionId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรุ่นหลักสูตรต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $version = $this->programModel->findVersionById($versionId);
        if (!$version) {
            $this->json(404, null, ['code' => 'VERSION_NOT_FOUND', 'message' => 'ไม่พบข้อมูลรุ่นหลักสูตร']);
            return;
        }

        if (!isset($_FILES['document']) || $_FILES['document']['error'] !== UPLOAD_ERR_OK) {
            $this->json(422, null, ['code' => 'FILE_REQUIRED', 'message' => 'กรุณาแนบไฟล์เล่มหลักสูตร (field: document)']);
            return;
        }

        $file     = $_FILES['document'];
        $origName = trim((string)($file['name'] ?? 'document.pdf'));
        $ext      = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        $allowed  = ['pdf', 'doc', 'docx'];

        if (!in_array($ext, $allowed, true)) {
            $this->json(422, null, ['code' => 'INVALID_FILE_TYPE', 'message' => 'รองรับเฉพาะไฟล์ PDF, DOC หรือ DOCX เท่านั้น']);
            return;
        }

        $maxBytes = 20 * 1024 * 1024; // 20MB
        if ((int)$file['size'] > $maxBytes) {
            $this->json(422, null, ['code' => 'FILE_TOO_LARGE', 'message' => 'ขนาดไฟล์ต้องไม่เกิน 20MB']);
            return;
        }

        $uploadDir = __DIR__ . '/../../storage/uploads/program-documents';
        if (!is_dir($uploadDir) && !mkdir($uploadDir, 0775, true) && !is_dir($uploadDir)) {
            $this->json(500, null, ['code' => 'UPLOAD_DIR_ERROR', 'message' => 'ไม่สามารถสร้างโฟลเดอร์เก็บไฟล์ได้']);
            return;
        }

        // ลบไฟล์เดิมถ้ามี
        if (!empty($version['document_file_path'])) {
            $oldFullPath = __DIR__ . '/../../storage/uploads/program-documents/' . basename((string)$version['document_file_path']);
            if (is_file($oldFullPath)) {
                @unlink($oldFullPath);
            }
        }

        $safeName = sprintf('pv_%d_%s_%s.%s', $versionId, date('YmdHis'), bin2hex(random_bytes(4)), $ext);
        $destPath = $uploadDir . '/' . $safeName;

        if (!move_uploaded_file((string)$file['tmp_name'], $destPath)) {
            $this->json(500, null, ['code' => 'UPLOAD_FAILED', 'message' => 'ไม่สามารถบันทึกไฟล์ลงเซิร์ฟเวอร์ได้']);
            return;
        }

        $this->programModel->updateVersionDocument($versionId, $origName, $safeName);
        $updated = $this->programModel->findVersionById($versionId);

        $this->json(200, [
            'program_version' => $updated,
            'document_url'    => '/program-versions/' . $versionId . '/document',
        ], null);
    }

    // GET /program-versions/{id}/document
    public function viewVersionDocument(int|string $id): void
    {
        Security::requirePermission('course.view');

        $versionId = $this->parsePositiveId($id);
        if ($versionId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรุ่นหลักสูตรต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $version = $this->programModel->findVersionById($versionId);
        if (!$version || empty($version['document_file_path'])) {
            $this->json(404, null, ['code' => 'DOCUMENT_NOT_FOUND', 'message' => 'ยังไม่มีไฟล์เล่มหลักสูตรสำหรับรุ่นนี้']);
            return;
        }

        $fullPath = __DIR__ . '/../../storage/uploads/program-documents/' . basename((string)$version['document_file_path']);
        if (!is_file($fullPath)) {
            $this->json(404, null, ['code' => 'FILE_MISSING', 'message' => 'ไม่พบไฟล์บนเซิร์ฟเวอร์']);
            return;
        }

        $ext  = strtolower(pathinfo($fullPath, PATHINFO_EXTENSION));
        $mime = match ($ext) {
            'pdf'  => 'application/pdf',
            'doc'  => 'application/msword',
            'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            default => 'application/octet-stream',
        };
        $downloadName = basename((string)($version['document_file_name'] ?? ('program_v' . $version['version_no'] . '.' . $ext)));

        header('Content-Type: ' . $mime);
        header('Content-Disposition: inline; filename="' . str_replace('"', '', $downloadName) . '"');
        header('Content-Length: ' . filesize($fullPath));
        readfile($fullPath);
    }

    // POST /program-versions/{id}/document/delete
    public function deleteVersionDocument(int|string $id): void
    {
        Security::requirePermission('program.manage');
        $this->verifyCsrfIfWeb();

        $versionId = $this->parsePositiveId($id);
        if ($versionId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรุ่นหลักสูตรต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $version = $this->programModel->findVersionById($versionId);
        if (!$version) {
            $this->json(404, null, ['code' => 'VERSION_NOT_FOUND', 'message' => 'ไม่พบข้อมูลรุ่นหลักสูตร']);
            return;
        }

        if (!empty($version['document_file_path'])) {
            $fullPath = __DIR__ . '/../../storage/uploads/program-documents/' . basename((string)$version['document_file_path']);
            if (is_file($fullPath)) {
                @unlink($fullPath);
            }
        }

        $this->programModel->updateVersionDocument($versionId, null, null);
        $this->json(200, ['deleted_document_for_version_id' => $versionId], null);
    }

    // POST /programs/full (สร้างหลักสูตร + รุ่นหลักสูตร + ผูกรายวิชาทั้งหมดใน transaction เดียว)
    public function storeWithCurriculum(): void
    {
        Security::requirePermission('program.manage');
        $this->verifyCsrfIfWeb();

        Security::startSession();
        $actorId = (int)(
            $_SESSION['user']['id_users']
            ?? $_SESSION['user_id']
            ?? $_SESSION['id_users']
            ?? 0
        );
        if ($actorId <= 0) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return;
        }

        $input   = $this->readInput();
        $program = is_array($input['program'] ?? null) ? $input['program'] : $input;
        $version = is_array($input['version'] ?? null) ? $input['version'] : [];
        $courses = is_array($input['courses'] ?? null) ? $input['courses'] : [];

        $codeRaw       = strtoupper(trim((string)($program['code'] ?? '')));
        $code          = $codeRaw !== '' ? $codeRaw : null;
        $name          = trim((string)($program['name'] ?? ''));
        $status        = trim((string)($program['status'] ?? 'active'));
        $durationYears = array_key_exists('duration_years', $program) && $program['duration_years'] !== ''
            ? $this->parsePositiveId($program['duration_years'])
            : 4;

        if ($name === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณากรอกชื่อหลักสูตร']);
            return;
        }

        if ($durationYears === null || $durationYears < 1 || $durationYears > 8) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'duration_years ต้องอยู่ระหว่าง 1 ถึง 8']);
            return;
        }

        if (!in_array($status, ProgramModel::ALLOWED_STATUSES, true)) {
            $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'สถานะต้องเป็น active, inactive หรือ archived']);
            return;
        }

        if ($code !== null && $this->programModel->codeExists($code)) {
            $this->json(409, null, ['code' => 'DUPLICATE_CODE', 'message' => 'รหัสหลักสูตรนี้มีอยู่ในระบบแล้ว']);
            return;
        }

        $versionNo     = isset($version['version_no']) && $version['version_no'] !== ''
            ? (int)$version['version_no']
            : 1;
        $effectiveFrom = !empty($version['effective_from']) ? trim((string)$version['effective_from']) : null;
        $effectiveTo   = !empty($version['effective_to']) ? trim((string)$version['effective_to']) : null;
        $versionStatus = trim((string)($version['status'] ?? 'active'));

        if ($versionNo < 1) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'version_no ต้องมากกว่าหรือเท่ากับ 1']);
            return;
        }

        if ($effectiveFrom !== null && $effectiveTo !== null && $effectiveTo < $effectiveFrom) {
            $this->json(422, null, ['code' => 'INVALID_DATE_RANGE', 'message' => 'effective_to ต้องไม่น้อยกว่า effective_from']);
            return;
        }

        if (!in_array($versionStatus, ProgramModel::ALLOWED_STATUSES, true)) {
            $this->json(422, null, ['code' => 'INVALID_STATUS', 'message' => 'สถานะรุ่นหลักสูตรต้องเป็น active, inactive หรือ archived']);
            return;
        }

        $result = $this->programModel->createProgramWithVersionAndCourses(
            [
                'code'           => $code,
                'name'           => $name,
                'duration_years' => $durationYears,
                'status'         => $status,
            ],
            [
                'version_no'     => $versionNo,
                'effective_from' => $effectiveFrom,
                'effective_to'   => $effectiveTo,
                'status'         => $versionStatus,
            ],
            $courses,
            $actorId
        );

        if (isset($result['error'])) {
            [$statusCode, $errCode, $errMsg] = $result['error'];
            $this->json($statusCode, null, ['code' => $errCode, 'message' => $errMsg]);
            return;
        }

        $this->json(201, $result['data'], null);
    }
}