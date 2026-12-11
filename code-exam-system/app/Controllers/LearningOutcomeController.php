<?php

declare(strict_types=1);

final class LearningOutcomeController extends Controller
{
    private LearningOutcomeModel $model;

    public function __construct()
    {
        $this->model = new LearningOutcomeModel();
    }

    // GET /courses/{id}/learning-outcomes
    public function index(int|string $id): void
    {
        Security::requirePermission('course.view');

        $courseId = $this->parsePositiveId($id);
        if ($courseId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรายวิชาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $search = isset($_GET['q']) ? trim((string)$_GET['q']) : null;
        $result = $this->model->listByCourse($courseId, $search);

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /courses/{id}/learning-outcomes
    public function store(int|string $id): void
    {
        $this->verifyCsrfIfWeb();

        $courseId = $this->parsePositiveId($id);
        if ($courseId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรายวิชาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        if (!$this->canManageCourseContent($courseId)) {
            return;
        }

        $input       = $this->readInput();
        $code        = strtoupper(trim((string)($input['code'] ?? '')));
        $description = trim((string)($input['description'] ?? ''));

        if ($code === '' || mb_strlen($code) > 20) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุรหัสผลการเรียนรู้ (code) ความยาว 1-20 ตัวอักษร']);
            return;
        }

        if ($description === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุคำอธิบายผลการเรียนรู้ (description)']);
            return;
        }

        $result = $this->model->createOutcome($courseId, $code, $description);
        if (isset($result['error'])) {
            [$status, $codeErr, $message] = $result['error'];
            $this->json($status, null, ['code' => $codeErr, 'message' => $message]);
            return;
        }

        $this->json(201, $result['data'], null);
    }

    // POST /learning-outcomes/{id}
    public function update(int|string $id): void
    {
        $this->verifyCsrfIfWeb();

        $outcomeId = $this->parsePositiveId($id);
        if ($outcomeId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสผลการเรียนรู้ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $courseId = $this->model->findCourseIdByOutcomeId($outcomeId);
        if ($courseId === null) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลผลการเรียนรู้']);
            return;
        }

        if (!$this->canManageCourseContent($courseId)) {
            return;
        }

        $input   = $this->readInput();
        $payload = [];

        if (array_key_exists('code', $input)) {
            $code = strtoupper(trim((string)$input['code']));
            if ($code === '' || mb_strlen($code) > 20) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'code ต้องมีความยาว 1-20 ตัวอักษร']);
                return;
            }
            $payload['code'] = $code;
        }

        if (array_key_exists('description', $input)) {
            $desc = trim((string)$input['description']);
            if ($desc === '') {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'description ต้องไม่เป็นค่าว่าง']);
                return;
            }
            $payload['description'] = $desc;
        }

        $result = $this->model->updateOutcome($outcomeId, $payload);
        if (isset($result['error'])) {
            [$status, $codeErr, $message] = $result['error'];
            $this->json($status, null, ['code' => $codeErr, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /learning-outcomes/{id}/delete
    public function destroy(int|string $id): void
    {
        $this->verifyCsrfIfWeb();

        $outcomeId = $this->parsePositiveId($id);
        if ($outcomeId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสผลการเรียนรู้ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $courseId = $this->model->findCourseIdByOutcomeId($outcomeId);
        if ($courseId === null) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลผลการเรียนรู้']);
            return;
        }

        if (!$this->canManageCourseContent($courseId)) {
            return;
        }

        $result = $this->model->deleteOutcome($outcomeId);
        if (isset($result['error'])) {
            [$status, $codeErr, $message] = $result['error'];
            $this->json($status, null, ['code' => $codeErr, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }


    // GET /questions/{id}/versions/{versionId}/learning-outcomes
    public function getVersionOutcomes(int|string $id, int|string $versionId): void
    {
        Security::requirePermission('course.view');

        $questionId = $this->parsePositiveId($id);
        $verId      = $this->parsePositiveId($versionId);
        if ($questionId === null || $verId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสข้อสอบและรหัสเวอร์ชันต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $result = $this->model->getVersionOutcomes($questionId, $verId);
        if (isset($result['error'])) {
            [$status, $codeErr, $message] = $result['error'];
            $this->json($status, null, ['code' => $codeErr, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /questions/{id}/versions/{versionId}/learning-outcomes
    public function syncVersionOutcomes(int|string $id, int|string $versionId): void
    {
        Security::requirePermission('question.manage');
        $this->verifyCsrfIfWeb();

        $questionId = $this->parsePositiveId($id);
        $verId      = $this->parsePositiveId($versionId);
        if ($questionId === null || $verId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสข้อสอบและรหัสเวอร์ชันต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        $courseId = $this->model->findCourseIdByQuestionVersion($questionId, $verId);
        if ($courseId === null) {
            $this->json(404, null, [
                'code'    => 'QUESTION_VERSION_NOT_FOUND',
                'message' => 'ไม่พบเวอร์ชันข้อสอบ หรือข้อสอบยังไม่ได้ผูกกับรายวิชา',
            ]);
            return;
        }

        if (!$this->canManageCourseContent($courseId)) {
            return;
        }

        $input      = $this->readInput();
        $outcomeIds = $this->parseIdArray($input['learning_outcome_ids'] ?? null);
        if ($outcomeIds === null) {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุ learning_outcome_ids เป็นอาร์เรย์ของจำนวนเต็มบวก',
            ]);
            return;
        }

        $result = $this->model->syncVersionOutcomes($questionId, $verId, $outcomeIds);
        if (isset($result['error'])) {
            [$status, $codeErr, $message] = $result['error'];
            $this->json($status, null, ['code' => $codeErr, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    private function currentUserIdForCourseAccess(): ?int
    {
        Security::startSession();
        $user = Security::currentUser();
        $uid = $_SESSION['user_id'] ?? $_SESSION['id_users'] ?? ($user['id_users'] ?? null);

        return ($uid !== null && (int)$uid > 0) ? (int)$uid : null;
    }

    private function canManageCourseContent(int $courseId): bool
    {
        $userId = $this->currentUserIdForCourseAccess();
        if ($userId === null) {
            $this->json(401, null, [
                'code'    => 'UNAUTHORIZED',
                'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน',
            ]);
            return false;
        }

        if ($this->model->userTeachesCourse($userId, $courseId)) {
            return true;
        }

        $this->json(403, null, [
            'code'    => 'FORBIDDEN',
            'message' => 'คุณไม่มีสิทธิ์จัดการข้อมูลของรายวิชานี้',
        ]);
        return false;
    }
}