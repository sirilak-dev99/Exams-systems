<?php

declare(strict_types=1);
abstract class Controller
{
    protected function view(string $name, array $data = []): void
    {
        $file = dirname(__DIR__) . '/app/Views/' . $name . '.php';
        if (!is_file($file)) {
            http_response_code(404);
            echo 'ไม่พบหน้าที่ต้องการ';
            return;
        }
        extract($data, EXTR_SKIP);
        require $file;
    }
    protected function redirect(string $path): never
    {
        header('Location: ' . rtrim((string)env('APP_URL', ''), '/') . '/' . ltrim($path, '/'));
        exit;
    }
    protected function authUserId(): ?int
    {
        if (session_status() !== PHP_SESSION_ACTIVE) {
            @session_start();
        }
        $uid = $_SESSION['user']['id_users'] ?? $_SESSION['user_id'] ?? $_SESSION['id_users'] ?? null;
        if ($uid === null || !is_numeric((string)$uid) || (int)$uid <= 0) {
            return null;
        }
        return (int)$uid;
    }

    protected function isCourseManagerOrAdmin(): bool
    {
        return Security::hasAnyRole(['admin', 'super_admin', 'academic_staff'])
            || Security::hasPermission('course.manage');
    }

    protected function userTeachesCourseId(int $userId, int $courseId): bool
    {
        if ($userId <= 0 || $courseId <= 0) {
            return false;
        }
        $db = Database::getConnection();
        $stmt = $db->prepare("
            SELECT 1
            FROM section_staff ss
            JOIN sections s ON s.id_sections = ss.section_id
            JOIN course_offerings co ON co.id_course_offerings = s.course_offerings_id
            WHERE ss.user_id = :user_id
              AND co.courses_id = :course_id
            LIMIT 1
        ");
        $stmt->execute([':user_id' => $userId, ':course_id' => $courseId]);
        return (bool)$stmt->fetchColumn();
    }

    protected function assertCanAccessCourse(int $courseId): bool
    {
        if ($this->isCourseManagerOrAdmin()) {
            return true;
        }

        $userId = $this->authUserId();
        if ($userId !== null && $this->userTeachesCourseId($userId, $courseId)) {
            return true;
        }

        $this->sendForbiddenJson('คุณไม่มีสิทธิ์เข้าถึงหรือจัดการข้อมูลของรายวิชานี้');
        return false;
    }

    protected function assertCanAccessExamId(int $examId): bool
    {
        $db = Database::getConnection();
        $stmt = $db->prepare("
            SELECT id_exams, courses_id, created_by
            FROM exams
            WHERE id_exams = :id
              AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':id' => $examId]);
        $exam = $stmt->fetch();

        if (!$exam) {
            http_response_code(404);
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode([
                'data'  => null,
                'error' => ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ'],
            ], JSON_UNESCAPED_UNICODE);
            return false;
        }

        $userId = $this->authUserId();
        $courseId = isset($exam['courses_id']) ? (int)$exam['courses_id'] : 0;
        $createdBy = isset($exam['created_by']) ? (int)$exam['created_by'] : 0;

        if ($userId !== null && (
            ($createdBy > 0 && $createdBy === $userId)
            || ($courseId > 0 && $this->userTeachesCourseId($userId, $courseId))
        )) {
            return true;
        }

        $this->sendForbiddenJson('คุณไม่มีสิทธิ์เข้าถึงหรือแก้ไขชุดข้อสอบนี้');
        return false;
    }

    protected function sendForbiddenJson(string $message): void
    {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'data'  => null,
            'error' => ['code' => 'FORBIDDEN', 'message' => $message],
        ], JSON_UNESCAPED_UNICODE);
    }

    protected function json(int $statusCode, mixed $data, ?array $error = null): void
    {
        if (!defined('PHPUNIT_COMPOSER_INSTALL')) {
            while (ob_get_level() > 0) {
                ob_end_clean();
            }
        }
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'data'  => $data,
            'error' => $error,
        ], JSON_UNESCAPED_UNICODE);
    }

    protected function parsePositiveId(mixed $raw): ?int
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

    protected function parseIdArray(mixed $raw): ?array
    {
        if (!is_array($raw)) {
            return null;
        }
        $result = [];
        foreach ($raw as $v) {
            $pid = $this->parsePositiveId($v);
            if ($pid === null) {
                return null;
            }
            $result[] = $pid;
        }
        return $result;
    }

    protected function readInput(): array
    {
        if (defined('PHPUNIT_COMPOSER_INSTALL') && isset($GLOBALS['__phpunit_json_input']) && is_string($GLOBALS['__phpunit_json_input'])) {
            $decoded = json_decode($GLOBALS['__phpunit_json_input'], true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }

        $raw = file_get_contents('php://input');
        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }
        return $_POST;
    }

    protected function verifyCsrfIfWeb(): void
    {
        $secFetchSite = strtolower(trim((string)($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '')));
        if ($secFetchSite === 'cross-site') {
            $this->rejectCsrf('คำขอข้ามโดเมนไม่ได้รับอนุญาต (Cross-Site Blocked)');
        }

        $origin  = trim((string)($_SERVER['HTTP_ORIGIN'] ?? ''));
        $referer = trim((string)($_SERVER['HTTP_REFERER'] ?? ''));
        $host    = strtolower((string)($_SERVER['HTTP_HOST'] ?? ''));

        foreach ([$origin, $referer] as $sourceUrl) {
            if ($sourceUrl === '' || $host === '') {
                continue;
            }
            $parsedHost = strtolower((string)(parse_url($sourceUrl, PHP_URL_HOST) ?? ''));
            $parsedPort = parse_url($sourceUrl, PHP_URL_PORT);
            $sourceHostPort = $parsedPort !== null ? "{$parsedHost}:{$parsedPort}" : $parsedHost;

            if ($parsedHost !== '' && $sourceHostPort !== $host && $parsedHost !== explode(':', $host)[0]) {
                $this->rejectCsrf('แหล่งที่มาของคำขอไม่ตรงกับโดเมนของระบบ');
            }
        }

        // รองรับ Non-browser API client (เช่น Postman / CLI) ที่ไม่มี Origin/Referer/Sec-Fetch-Site
        // ทั้งแบบ JSON และแบบอัปโหลดไฟล์ (multipart/form-data) ที่ระบุ Accept: application/json
        $contentType = strtolower((string)($_SERVER['CONTENT_TYPE'] ?? ''));
        $accept      = strtolower((string)($_SERVER['HTTP_ACCEPT'] ?? ''));
        $isBrowserRequest = ($origin !== '' || $referer !== '' || $secFetchSite !== '');
        if (
            !$isBrowserRequest && (
                str_contains($contentType, 'application/json')
                || (str_contains($contentType, 'multipart/form-data') && str_contains($accept, 'application/json'))
            )
        ) {
            return;
        }

        // ดึง CSRF token จาก Header (X-CSRF-Token), POST form หรือ JSON body
        $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? $_POST['csrf_token'] ?? $_POST['_csrf'] ?? null;
        if (!is_string($token) || $token === '') {
            $input = $this->readInput();
            $token = $input['csrf_token'] ?? $input['_csrf'] ?? null;
        }

        if (!Security::verifyCsrf(is_string($token) ? $token : null)) {
            $this->rejectCsrf('เซสชันฟอร์มหมดอายุหรือไม่ถูกต้อง กรุณารีเฟรชแล้วลองใหม่');
        }
    }

    private function rejectCsrf(string $message): never
    {
        if (Security::wantsJson()) {
            $this->json(403, null, [
                'code'    => 'CSRF_TOKEN_MISMATCH',
                'message' => $message,
            ]);
            if (
                defined('PHPUNIT_COMPOSER_INSTALL')
                && isset($GLOBALS['__phpunit_exit_handler'])
                && is_callable($GLOBALS['__phpunit_exit_handler'])
            ) {
                ($GLOBALS['__phpunit_exit_handler'])(403);
            }
            exit;
        }
        http_response_code(403);
        echo '403 Forbidden - Invalid CSRF token';
        exit;
    }

    protected function clientIp(): ?string
    {
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        return is_string($ip) ? substr($ip, 0, 45) : null;
    }

    protected function clientUserAgent(): ?string
    {
        $ua = $_SERVER['HTTP_USER_AGENT'] ?? null;
        return is_string($ua) ? substr($ua, 0, 255) : null;
    }

    /**
     * ตรวจสอบความปลอดภัยของฟิลด์ image (URL หรือ Path)
     * คืนค่า ['value' => ?string, 'error' => ?string]
     */
    protected function validateImageField(mixed $raw): array
    {
        if ($raw === null) {
            return ['value' => null, 'error' => null];
        }

        $val = trim((string)$raw);
        if ($val === '') {
            return ['value' => null, 'error' => null];
        }

        if (mb_strlen($val) > 255) {
            return ['value' => null, 'error' => 'ความยาวของ image ต้องไม่เกิน 255 ตัวอักษร'];
        }

        // กัน control characters, ช่องว่างแปลกปลอม, Path Traversal และ backslash
        if (preg_match('/[\x00-\x1F\x7F\s\\\\]/', $val) || str_contains($val, '..')) {
            return ['value' => null, 'error' => 'รูปแบบ path หรือ URL ของ image ไม่ปลอดภัย'];
        }

        // กรณีเป็น URL เต็ม: อนุญาตเฉพาะ http / https
        if (preg_match('/^[a-zA-Z][a-zA-Z0-9+.-]*:/', $val)) {
            $scheme = strtolower((string)parse_url($val, PHP_URL_SCHEME));
            if (!in_array($scheme, ['http', 'https'], true) || filter_var($val, FILTER_VALIDATE_URL) === false) {
                return ['value' => null, 'error' => 'URL ของ image ต้องเป็น http หรือ https ที่ถูกต้องเท่านั้น'];
            }
            return ['value' => $val, 'error' => null];
        }

        // กรณีเป็น Relative Path: ต้องเป็นอักขระปลอดภัยและนามสกุลรูปภาพที่อนุญาต
        if (!preg_match('/^[a-zA-Z0-9\/._-]+\.(jpg|jpeg|png|gif|webp)$/i', $val)) {
            return ['value' => null, 'error' => 'รองรับเฉพาะไฟล์รูปภาพนามสกุล .jpg, .jpeg, .png, .gif หรือ .webp เท่านั้น'];
        }

        return ['value' => $val, 'error' => null];
    }
}
