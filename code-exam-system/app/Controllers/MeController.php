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
            'server_time' => date('Y-m-d\TH:i:sP'),
            'exams'       => $exams,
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

        if (Security::hasAnyRole(['admin', 'super_admin'])) {
            $items = $this->model->getAnnouncementsForAdmin($limit);
        } elseif (Security::hasAnyRole(['academic_staff'])) {
            $items = $this->model->getAnnouncementsForAcademicStaff($limit);
        } elseif (Security::hasAnyRole(['teacher'])) {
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
        $userId = $this->requireAuthenticatedUserId(null);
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

    // 7. GET /me/teaching-sections
    public function teachingSections(): void
    {
        $userId = $this->requireAuthenticatedUserId(null);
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

        $sections = $this->model->getMyTeachingSections($userId, $termId, $courseId);

        $this->json(200, [
            'sections' => $sections,
        ], null);
    }

    // 8. POST /me/password
    public function changePassword(): void
    {
        $userId = $this->requireAuthenticatedUserId(null);
        if ($userId === null) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $input           = $this->readInput();
        $currentPassword = (string)($input['current_password'] ?? '');
        $newPassword     = (string)($input['new_password'] ?? '');

        if ($currentPassword === '' || $newPassword === '') {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุ current_password และ new_password',
            ]);
            return;
        }

        if (strlen($newPassword) < 6) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร',
            ]);
            return;
        }

        if (hash_equals($currentPassword, $newPassword)) {
            $this->json(422, null, [
                'code'    => 'SAME_PASSWORD',
                'message' => 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม',
            ]);
            return;
        }

        $result = $this->model->changePassword($userId, $currentPassword, $newPassword);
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

    // 9. GET /me/notifications
    public function notifications(): void
    {
        $userId = $this->requireAuthenticatedUserId(null);
        if ($userId === null) {
            return;
        }

        $unreadOnly = isset($_GET['unread_only'])
            && in_array(strtolower(trim((string)$_GET['unread_only'])), ['1', 'true', 'yes'], true);
        $limit = isset($_GET['limit']) && is_numeric($_GET['limit'])
            ? (int)$_GET['limit']
            : 30;

        $data = $this->model->getMyNotifications($userId, $unreadOnly, $limit);
        $this->json(200, $data, null);
    }

    // 10. POST /me/notifications/{id}/read
    public function markNotificationRead(int|string $id): void
    {
        $userId = $this->requireAuthenticatedUserId(null);
        if ($userId === null) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $notificationId = $this->parsePositiveId($id);
        if ($notificationId === null) {
            $this->json(400, null, [
                'code'    => 'INVALID_ID',
                'message' => 'รหัสการแจ้งเตือนต้องเป็นจำนวนเต็มบวก',
            ]);
            return;
        }

        $result = $this->model->markNotificationRead($userId, $notificationId);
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

    // 10.1 POST /me/notifications/read-all
    public function markAllNotificationsRead(): void
    {
        $userId = $this->requireAuthenticatedUserId(null);
        if ($userId === null) {
            return;
        }
        $this->verifyCsrfIfWeb();

        $data = $this->model->markAllNotificationsRead($userId);
        $this->json(200, $data, null);
    }

    // GET /uploads/avatars/{filename}
    public function serveAvatar(string $filename): void
    {
        Security::requireLogin();

        $safeName = basename($filename);
        if ($safeName === '' || $safeName !== $filename || str_contains($safeName, '..')) {
            http_response_code(400);
            echo 'Invalid filename';
            return;
        }

        $filePath = dirname(__DIR__, 2) . '/storage/uploads/avatars/' . $safeName;
        if (!is_file($filePath) || !is_readable($filePath)) {
            http_response_code(404);
            echo 'Avatar not found';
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

    // POST /me/avatar
    public function uploadAvatar(): void
    {
        Security::requireLogin();
        $this->verifyCsrfIfWeb();

        Security::startSession();
        $user = Security::currentUser();
        $userId = $_SESSION['user_id'] ?? $_SESSION['id_users'] ?? ($user['id_users'] ?? null);
        if ($userId === null || (int)$userId <= 0) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return;
        }
        $userId = (int)$userId;

        $fileKey = isset($_FILES['avatar']) ? 'avatar' : (isset($_FILES['image']) ? 'image' : (isset($_FILES['file']) ? 'file' : null));
        if ($fileKey === null || !is_array($_FILES[$fileKey])) {
            $this->json(422, null, ['code' => 'FILE_REQUIRED', 'message' => 'กรุณาแนบรูปโปรไฟล์ในฟิลด์ avatar, image หรือ file']);
            return;
        }

        $file = $_FILES[$fileKey];
        if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            $this->json(422, null, ['code' => 'UPLOAD_ERROR', 'message' => 'อัปโหลดรูปโปรไฟล์ไม่สำเร็จ']);
            return;
        }

        $tmpName = (string)($file['tmp_name'] ?? '');
        if ($tmpName === '' || !is_file($tmpName) || !is_uploaded_file($tmpName)) {
            $this->json(422, null, ['code' => 'INVALID_UPLOAD_SOURCE', 'message' => 'ไม่พบไฟล์อัปโหลดชั่วคราวที่ถูกต้อง']);
            return;
        }

        $maxBytes = 2 * 1024 * 1024; // 2 MB
        $size = (int)($file['size'] ?? 0);
        if ($size <= 0 || $size > $maxBytes) {
            $this->json(422, null, ['code' => 'INVALID_FILE_SIZE', 'message' => 'ขนาดรูปโปรไฟล์ต้องไม่เกิน 2 MB']);
            return;
        }

        $originalName = basename((string)($file['name'] ?? 'avatar'));
        $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
        $allowedExt = ['jpg', 'jpeg', 'png', 'webp'];
        if ($ext === '' || !in_array($ext, $allowedExt, true)) {
            $this->json(422, null, ['code' => 'INVALID_FILE_TYPE', 'message' => 'รองรับเฉพาะไฟล์รูปภาพ jpg, jpeg, png, webp']);
            return;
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
        ];
        if ($detectedMime === '' || !in_array($detectedMime, $allowedMimes[$ext] ?? [], true)) {
            $this->json(422, null, ['code' => 'MIME_MISMATCH', 'message' => 'เนื้อหาไฟล์ไม่ตรงกับชนิดรูปภาพที่ระบุ']);
            return;
        }

        $uploadDir = dirname(__DIR__, 2) . '/storage/uploads/avatars';
        if (!is_dir($uploadDir) && !mkdir($uploadDir, 0775, true) && !is_dir($uploadDir)) {
            $this->json(500, null, ['code' => 'UPLOAD_DIR_ERROR', 'message' => 'ไม่สามารถสร้างโฟลเดอร์เก็บรูปโปรไฟล์ได้']);
            return;
        }

        $existingProfile = $this->model->getMyProfile($userId);
        $oldAvatarUrl = is_array($existingProfile) ? (string)($existingProfile['user']['avatar_url'] ?? '') : '';

        $storedName = 'avatar_' . $userId . '_' . date('YmdHis') . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
        $targetPath = $uploadDir . '/' . $storedName;

        if (!move_uploaded_file($tmpName, $targetPath)) {
            $this->json(500, null, ['code' => 'MOVE_FILE_FAILED', 'message' => 'บันทึกรูปโปรไฟล์ลงเซิร์ฟเวอร์ไม่สำเร็จ']);
            return;
        }

        $avatarUrl = '/uploads/avatars/' . $storedName;
        if (!$this->model->updateAvatarUrl($userId, $avatarUrl)) {
            @unlink($targetPath);
            $this->json(500, null, ['code' => 'UPDATE_AVATAR_FAILED', 'message' => 'บันทึกข้อมูลรูปโปรไฟล์ไม่สำเร็จ']);
            return;
        }

        if ($oldAvatarUrl !== '' && $oldAvatarUrl !== $avatarUrl) {
            $oldFileName = basename(parse_url($oldAvatarUrl, PHP_URL_PATH) ?: '');
            $realUploadDir = realpath($uploadDir);
            $candidateOldPath = $realUploadDir !== false ? realpath($realUploadDir . '/' . $oldFileName) : false;

            if (
                $oldFileName !== ''
                && $realUploadDir !== false
                && $candidateOldPath !== false
                && $candidateOldPath !== realpath($targetPath)
                && str_starts_with($candidateOldPath, $realUploadDir . DIRECTORY_SEPARATOR)
                && is_file($candidateOldPath)
            ) {
                @unlink($candidateOldPath);
            }
        }

        $this->json(201, [
            'avatar_url' => $avatarUrl,
            'file_name'  => $originalName,
            'file_type'  => $ext,
            'size'       => $size,
        ], null);
    }

    // POST /me/avatar/delete
    public function deleteAvatar(): void
    {
        Security::requireLogin();
        $this->verifyCsrfIfWeb();

        Security::startSession();
        $user = Security::currentUser();
        $userId = $_SESSION['user_id'] ?? $_SESSION['id_users'] ?? ($user['id_users'] ?? null);
        if ($userId === null || (int)$userId <= 0) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return;
        }
        $userId = (int)$userId;

        $profile = $this->model->getMyProfile($userId);
        if (!is_array($profile)) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลผู้ใช้']);
            return;
        }

        $currentAvatarUrl = (string)($profile['user']['avatar_url'] ?? '');
        if ($currentAvatarUrl !== '') {
            $fileName = basename(parse_url($currentAvatarUrl, PHP_URL_PATH) ?: '');
            $uploadDir = dirname(__DIR__, 2) . '/storage/uploads/avatars';
            $realUploadDir = realpath($uploadDir);
            $targetPath = ($fileName !== '' && $fileName !== '.' && $fileName !== '..' && $realUploadDir !== false)
                ? realpath($realUploadDir . '/' . $fileName)
                : false;

            if (
                $realUploadDir !== false
                && $targetPath !== false
                && str_starts_with($targetPath, $realUploadDir . DIRECTORY_SEPARATOR)
                && is_file($targetPath)
            ) {
                @unlink($targetPath);
            }
        }

        if (!$this->model->updateAvatarUrl($userId, null)) {
            $this->json(500, null, ['code' => 'DELETE_AVATAR_FAILED', 'message' => 'ลบรูปโปรไฟล์ไม่สำเร็จ']);
            return;
        }

        $this->json(200, [
            'deleted'    => true,
            'avatar_url' => null,
        ], null);
    }

    // GET /me/progress
    public function progress(): void
    {
        Security::requireLogin();
        Security::startSession();

        $userId = (int)(
            $_SESSION['user']['id_users']
            ?? $_SESSION['user_id']
            ?? $_SESSION['id_users']
            ?? 0
        );

        if ($userId <= 0) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return;
        }

        $service = new AcademicProgressionService();
        $data = $service->getStudentProgress($userId);

        if ($data === null) {
            $this->json(404, null, ['code' => 'ENROLLMENT_NOT_FOUND', 'message' => 'ไม่พบข้อมูลการลงทะเบียนหลักสูตรของคุณ']);
            return;
        }

        $this->json(200, $data, null);
    }
}
