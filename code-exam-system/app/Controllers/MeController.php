<?php

declare(strict_types=1);

final class MeController extends Controller
{
    private MeModel $model;

    public function __construct()
    {
        $this->model = new MeModel();
    }

    // 1. GET /me/courses
    public function courses(): void
    {
        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return;
        }

        $termId = null;
        if (isset($_GET['academic_terms_id']) && $_GET['academic_terms_id'] !== '') {
            $termId = $this->parsePositiveId($_GET['academic_terms_id']);
            if ($termId === null) {
                $this->json(400, null, [
                    'code'    => 'INVALID_ID',
                    'message' => 'academic_terms_id ต้องเป็นจำนวนเต็มบวก',
                ]);
                return;
            }
        }

        $includeDropped = isset($_GET['include_dropped'])
            && in_array(strtolower(trim((string)$_GET['include_dropped'])), ['1', 'true', 'yes'], true);

        $terms = $this->model->getMyCoursesGroupedByTerm($userId, $termId, $includeDropped);

        $this->json(200, [
            'terms' => $terms,
        ], null);
    }

    // 1.1 GET /me/courses/{id}/learning-contents
    public function courseLearningContents(int|string $id): void
    {
        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return;
        }

        $courseId = $this->parsePositiveId($id);
        if ($courseId === null) {
            $this->json(400, null, [
                'code'    => 'INVALID_ID',
                'message' => 'รหัสรายวิชาต้องเป็นจำนวนเต็มบวก',
            ]);
            return;
        }

        $result = $this->model->getMyCourseLearningContents($userId, $courseId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, [
                'code'    => $code,
                'message' => $message,
            ]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // 2. GET /me/exams
    public function exams(): void
    {
        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return;
        }

        $allowedStatuses = ['open', 'upcoming', 'completed', 'closed'];
        $statusFilter = null;
        if (isset($_GET['status']) && trim((string)$_GET['status']) !== '') {
            $statusFilter = strtolower(trim((string)$_GET['status']));
            if (!in_array($statusFilter, $allowedStatuses, true)) {
                $this->json(422, null, [
                    'code'    => 'INVALID_STATUS',
                    'message' => 'status ต้องเป็น open, upcoming, completed หรือ closed',
                ]);
                return;
            }
        }

        $courseId = null;
        if (isset($_GET['courses_id']) && $_GET['courses_id'] !== '') {
            $courseId = $this->parsePositiveId($_GET['courses_id']);
            if ($courseId === null) {
                $this->json(400, null, [
                    'code'    => 'INVALID_ID',
                    'message' => 'courses_id ต้องเป็นจำนวนเต็มบวก',
                ]);
                return;
            }
        }

        $exams = $this->model->getMyExams($userId, $statusFilter, $courseId);

        $this->json(200, [
            'exams' => $exams,
        ], null);
    }

    // 3. GET /me/results
    public function results(): void
    {
        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return;
        }

        $examId = null;
        if (isset($_GET['exams_id']) && $_GET['exams_id'] !== '') {
            $examId = $this->parsePositiveId($_GET['exams_id']);
            if ($examId === null) {
                $this->json(400, null, [
                    'code'    => 'INVALID_ID',
                    'message' => 'exams_id ต้องเป็นจำนวนเต็มบวก',
                ]);
                return;
            }
        }

        $results = $this->model->getMyResults($userId, $examId);

        $this->json(200, [
            'results' => $results,
        ], null);
    }

    // 4. GET /me/results/{attemptId}
    public function resultDetail(int|string $attemptId): void
    {
        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return;
        }

        $parsedAttemptId = $this->parsePositiveId($attemptId);
        if ($parsedAttemptId === null) {
            $this->json(400, null, [
                'code'    => 'INVALID_ID',
                'message' => 'รหัสรอบการสอบต้องเป็นจำนวนเต็มบวก',
            ]);
            return;
        }

        $result = $this->model->getMyResultDetail($userId, $parsedAttemptId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, [
                'code'    => $code,
                'message' => $message,
            ]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // 5. GET /announcements
    public function announcements(): void
    {
        $userId = $this->requireAuthenticatedUserId(null);
        if ($userId === null) {
            return;
        }

        $limit = isset($_GET['limit']) && is_numeric($_GET['limit'])
            ? (int)$_GET['limit']
            : 20;

        $roles = $_SESSION['user_roles'] ?? [];
        if (!is_array($roles) || $roles === []) {
            $roles = isset($_SESSION['role']) ? [(string)$_SESSION['role']] : [];
        }
        $isTeacher = Security::hasAnyRole(['teacher', 'instructor']);

        if ($isTeacher) {
            $items = $this->model->getAnnouncementsForTeacher($limit);
        } else {
            $items = $this->model->getAnnouncementsForStudent($limit);
        }

        $this->json(200, [
            'announcements' => $items,
        ], null);
    }

    // 6. GET /me/profile
    public function profile(): void
    {
        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return;
        }

        $profile = $this->model->getMyProfile($userId);
        if (!$profile) {
            $this->json(404, null, [
                'code'    => 'USER_NOT_FOUND',
                'message' => 'ไม่พบข้อมูลผู้ใช้งาน',
            ]);
            return;
        }

        $this->json(200, $profile, null);
    }

    private function requireAuthenticatedUserId(?string $permission = 'attempt.view_own'): ?int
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

        if ($permission !== null && !Security::hasPermission($permission)) {
            $this->json(403, null, [
                'code'    => 'FORBIDDEN',
                'message' => 'ข้อมูลส่วนนี้สำหรับนิสิตเท่านั้น',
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

    private function json(int $statusCode, mixed $data, ?array $error): void
    {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'data'  => $data,
            'error' => $error,
        ], JSON_UNESCAPED_UNICODE);
    }
}