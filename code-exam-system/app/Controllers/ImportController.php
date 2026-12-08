<?php

declare(strict_types=1);

final class ImportController extends Controller
{
    private const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
    private ImportModel $model;
    private AuditLogModel $auditModel;

    public function __construct()
    {
        $this->model = new ImportModel();
        $this->auditModel = new AuditLogModel();
    }

    // GET /api/import/courses/template
    public function coursesTemplate(): void
    {
        Security::requirePermission('course.manage');

        $csv = "\xEF\xBB\xBF"
            . "code,name,course_groups_id,course_group_name\r\n"
            . "IT401,Web Engineering,1,\r\n"
            . "IT402,Software Quality Assurance,,กลุ่มวิชาวิศวกรรมซอฟต์แวร์\r\n";

        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="courses_import_template.csv"');
        echo $csv;
    }

    // POST /api/import/courses
    public function importCourses(): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $file = $this->extractUploadedFile();
        if (isset($file['error'])) {
            [$status, $code, $message] = $file['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $defaultGroupId = null;
        if (isset($_POST['course_groups_id']) && $_POST['course_groups_id'] !== '') {
            $defaultGroupId = $this->parsePositiveId($_POST['course_groups_id']);
            if ($defaultGroupId === null) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'course_groups_id ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
        }

        $dryRun = $this->isDryRun();

        $parsed = $this->model->parseTabularFile($file['tmp_name'], $file['extension']);
        if (isset($parsed['error'])) {
            $this->cleanupTempFile($file['tmp_name']);
            [$status, $code, $message] = $parsed['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $result = $this->model->importCourses($parsed['rows'], $actorId, $dryRun, $defaultGroupId);
        $this->cleanupTempFile($file['tmp_name']);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        if (!$dryRun) {
            $this->auditModel->record(
                $actorId,
                'IMPORT_COURSES',
                'courses',
                null,
                null,
                [
                    'file_name'      => basename((string)$file['name']),
                    'total_rows'     => $result['data']['total_rows'] ?? 0,
                    'inserted_count' => $result['data']['inserted_count'] ?? 0,
                    'skipped_count'  => $result['data']['skipped_count'] ?? 0,
                    'error_count'    => $result['data']['error_count'] ?? 0,
                ],
                'นำเข้าข้อมูลรายวิชาผ่านไฟล์',
                $this->clientIp(),
                $this->clientUserAgent()
            );
        }

        $this->json($dryRun ? 200 : 201, $result['data'], null);
    }

    // GET /api/import/students/template
    public function studentsTemplate(): void
    {
        Security::requirePermission('user.manage');

        $csv = "\xEF\xBB\xBF"
            . "student_code,email,display_name,password,program_versions_id,admission_year,current_year_level,started_at\r\n"
            . "66160101,66160101@go.buu.ac.th,นายสมชาย ใจดี,123456,1,2566,4,2023-06-01\r\n"
            . "66160102,66160102@go.buu.ac.th,นางสาวสมหญิง รักเรียน,,1,2566,4,2023-06-01\r\n";

        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="students_import_template.csv"');
        echo $csv;
    }

    // POST /api/import/students
    public function importStudents(): void
    {
        Security::requirePermission('user.manage');
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $file = $this->extractUploadedFile();
        if (isset($file['error'])) {
            [$status, $code, $message] = $file['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $defaultPvId = null;
        if (isset($_POST['program_versions_id']) && $_POST['program_versions_id'] !== '') {
            $defaultPvId = $this->parsePositiveId($_POST['program_versions_id']);
            if ($defaultPvId === null) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'program_versions_id ต้องเป็นจำนวนเต็มบวก']);
                return;
            }
        }

        $defaultAdmYear = null;
        if (isset($_POST['admission_year']) && $_POST['admission_year'] !== '') {
            $defaultAdmYear = $this->parsePositiveId($_POST['admission_year']);
            if ($defaultAdmYear === null || $defaultAdmYear < 2500) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'admission_year ต้องเป็นปี พ.ศ. ตั้งแต่ 2500 ขึ้นไป']);
                return;
            }
        }

        $dryRun = $this->isDryRun();
        $parsed = $this->model->parseTabularFile($file['tmp_name'], $file['extension']);
        if (isset($parsed['error'])) {
            $this->cleanupTempFile($file['tmp_name']);
            [$status, $code, $message] = $parsed['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $result = $this->model->importStudents($parsed['rows'], $dryRun, $defaultPvId, $defaultAdmYear);
        $this->cleanupTempFile($file['tmp_name']);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        if (!$dryRun) {
            $this->auditModel->record(
                $actorId,
                'IMPORT_STUDENTS',
                'users',
                null,
                null,
                [
                    'file_name'      => basename((string)$file['name']),
                    'total_rows'     => $result['data']['total_rows'] ?? 0,
                    'inserted_count' => $result['data']['inserted_count'] ?? 0,
                    'skipped_count'  => $result['data']['skipped_count'] ?? 0,
                    'error_count'    => $result['data']['error_count'] ?? 0,
                ],
                'นำเข้าข้อมูลนิสิตผ่านไฟล์',
                $this->clientIp(),
                $this->clientUserAgent()
            );
        }

        $this->json($dryRun ? 200 : 201, $result['data'], null);
    }

    /**
     * ตรวจสอบไฟล์อัปโหลดจาก multipart/form-data (ฟิลด์ชื่อ file)
     */
    private function extractUploadedFile(): array
    {
        if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
            return ['error' => [422, 'FILE_REQUIRED', 'กรุณาแนบไฟล์ในฟิลด์ file (.csv หรือ .xlsx)']];
        }

        $f = $_FILES['file'];
        if (($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            return ['error' => [422, 'UPLOAD_FAILED', 'การอัปโหลดไฟล์ไม่สำเร็จ (รหัสข้อผิดพลาด: ' . (int)($f['error'] ?? -1) . ')']];
        }

        $size = (int)($f['size'] ?? 0);
        if ($size <= 0 || $size > self::MAX_FILE_SIZE_BYTES) {
            return ['error' => [422, 'FILE_TOO_LARGE', 'ขนาดไฟล์ต้องมากกว่า 0 และไม่เกิน 5 MB']];
        }

        $originalName = (string)($f['name'] ?? '');
        $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
        if (!in_array($ext, ['csv', 'xlsx'], true)) {
            return ['error' => [422, 'UNSUPPORTED_FILE_TYPE', 'รองรับเฉพาะไฟล์ .csv และ .xlsx เท่านั้น']];
        }
        $tmpName = (string)($f['tmp_name'] ?? '');
        if ($tmpName === '' || !is_file($tmpName)) {
            return ['error' => [400, 'FILE_NOT_FOUND', 'ไม่พบไฟล์ชั่วคราวที่อัปโหลด']];
        }
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $detectedMime = $finfo ? (string)finfo_file($finfo, $tmpName) : '';
        if ($finfo) {
            finfo_close($finfo);
        }

        $allowedImportMimes = $ext === 'csv'
            ? ['text/plain', 'text/csv', 'application/csv', 'application/vnd.ms-excel']
            : ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip', 'application/octet-stream'];

        if ($detectedMime === '' || !in_array($detectedMime, $allowedImportMimes, true)) {
            return ['error' => [422, 'MIME_MISMATCH', 'เนื้อหาไฟล์ไม่ตรงกับรูปแบบ .' . $ext]];
        }

        return [
            'tmp_name'  => $tmpName,
            'name'      => $originalName,
            'extension' => $ext,
            'size'      => $size,
        ];
    }

    private function isDryRun(): bool
    {
        $raw = $_POST['dry_run'] ?? $_GET['dry_run'] ?? $_POST['mode'] ?? $_GET['mode'] ?? '';
        $val = strtolower(trim((string)$raw));
        return in_array($val, ['1', 'true', 'yes', 'preview'], true);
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

    private function parsePositiveId(mixed $raw): ?int
    {
        if (is_int($raw)) {
            return $raw > 0 ? $raw : null;
        }
        if (!is_string($raw) && !is_numeric($raw)) {
            return null;
        }
        $trimmed = trim((string)$raw);
        if ($trimmed === '' || !ctype_digit($trimmed)) {
            return null;
        }
        $val = (int)$trimmed;
        return $val > 0 ? $val : null;
    }

    private function verifyCsrfIfWeb(): void
    {
        if (Security::wantsJson()) {
            return;
        }
        $token = $_POST['csrf_token'] ?? $_POST['_csrf'] ?? null;
        if (!Security::verifyCsrf(is_string($token) ? $token : null)) {
            http_response_code(419);
            echo '419 Page Expired - Invalid CSRF token';
            exit;
        }
    }

    private function json(int $statusCode, mixed $data, ?array $error): void
    {
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'data'  => $data,
            'error' => $error,
        ], JSON_UNESCAPED_UNICODE);
    }

    private function cleanupTempFile(?string $tmpPath): void
    {
        if ($tmpPath !== null && $tmpPath !== '' && is_file($tmpPath)) {
            @unlink($tmpPath);
        }
    }

    private function clientIp(): ?string
    {
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        return is_string($ip) ? substr($ip, 0, 45) : null;
    }

    private function clientUserAgent(): ?string
    {
        $ua = $_SERVER['HTTP_USER_AGENT'] ?? null;
        return is_string($ua) ? substr($ua, 0, 255) : null;
    }
}
