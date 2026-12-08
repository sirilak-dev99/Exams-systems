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

        if ($this->isCourseManagerOrAdmin()) {
            return true;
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
}
