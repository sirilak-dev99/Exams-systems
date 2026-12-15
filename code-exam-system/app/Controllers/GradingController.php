<?php

declare(strict_types=1);

final class GradingController extends Controller
{
    private GradingModel $model;

    public function __construct()
    {
        $this->model = new GradingModel();
    }

    // POST /attempts/{id}/grade-objective (Task 42)
    public function gradeObjective(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $attemptId = $this->parsePositiveId($id);
        if ($attemptId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรอบการสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        //ตรวจสอบว่ารอบการสอบนี้อยู่ในชุดข้อสอบที่ผู้ใช้มีสิทธิ์เข้าถึงหรือไม่
        $examId = $this->findExamIdByAttempt($attemptId);
        if ($examId === null) {
            $this->json(404, null, ['code' => 'ATTEMPT_NOT_FOUND', 'message' => 'ไม่พบข้อมูลรอบการสอบ']);
            return;
        }
        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }
        if (!$this->model->findExamById($examId)) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }

        $result = $this->model->gradeObjectiveAttempt($attemptId, $actorId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // GET /exams/{id}/grading-assignments (Task 43)
    public function indexAssignments(int|string $id): void
    {
        Security::requirePermission('exam.manage');

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }
        if (!$this->model->findExamById($examId)) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }

        $graderId = null;
        if (isset($_GET['grader_id']) && $_GET['grader_id'] !== '') {
            if ($this->isSelf($_GET['grader_id'])) {
                $actorId = $this->requireAuthenticatedUserId();
                if ($actorId === null) {
                    return;
                }
                $graderId = $actorId;
            } else {
                $graderId = $this->parsePositiveId($_GET['grader_id']);
            }
        }

        $status = isset($_GET['status']) && trim((string)$_GET['status']) !== ''
            ? trim((string)$_GET['status'])
            : null;

        $this->json(200, [
            'exams_id'    => $examId,
            'grader_id'   => $graderId,
            'assignments' => $this->model->listAssignmentsByExam($examId, $graderId, $status),
        ], null);
    }

    // POST /exams/{id}/grading-assignments (Task 43)
    public function assignGrader(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }
        if (!$this->model->findExamById($examId)) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }

        $input           = $this->readInput();
        $attemptAnswerId = $this->parsePositiveId($input['attempt_answer_id'] ?? '');
        $rawGrader       = $input['grader_id'] ?? '';
        $graderId        = $this->isSelf($rawGrader) ? $actorId : $this->parsePositiveId($rawGrader);
        $note            = isset($input['note']) && trim((string)$input['note']) !== '' ? trim((string)$input['note']) : null;

        if ($attemptAnswerId === null || $graderId === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ attempt_answer_id และ grader_id']);
            return;
        }

        $result = $this->model->createGradingAssignment(
            $examId,
            $attemptAnswerId,
            $graderId,
            $actorId,
            $note
        );

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }
        (new NotificationModel())->notifyGradingAssigned($graderId, $examId);
        $this->json(201, $result['data'], null);
    }

    // POST /grading-assignments/{id}/status (Task 43)
    public function updateAssignmentStatus(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $assignmentId = $this->parsePositiveId($id);
        if ($assignmentId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรายการมอบหมายต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $examId = $this->findExamIdByAssignment($assignmentId);
        if ($examId === null) {
            $this->json(404, null, ['code' => 'ASSIGNMENT_NOT_FOUND', 'message' => 'ไม่พบข้อมูลรายการมอบหมาย']);
            return;
        }
        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }

        $input  = $this->readInput();
        $status = trim((string)($input['status'] ?? ''));
        $note   = isset($input['note']) && trim((string)$input['note']) !== '' ? trim((string)$input['note']) : null;

        if (!in_array($status, GradingModel::ALLOWED_ASSIGNMENT_STATUSES, true)) {
            $this->json(422, null, [
                'code'    => 'INVALID_STATUS',
                'message' => 'status ต้องเป็น assigned, in_progress, completed, reassigned หรือ cancelled',
            ]);
            return;
        }

        $result = $this->model->updateAssignmentStatus($assignmentId, $status, $note, $actorId);
        if (isset($result['error'])) {
            [$codeStatus, $code, $message] = $result['error'];
            $this->json($codeStatus, null, ['code' => $code, 'message' => $message]);
            return;
        }

        if (in_array($status, ['completed', 'cancelled', 'reassigned'], true)) {
            (new NotificationModel())->resolveGraderExamNotification($actorId, $examId);
        }

        $this->json(200, $result['data'], null);
    }

    // POST /attempt-answers/{id}/rubric-grade (Task 45)
    public function rubricGrade(int|string $id): void
    {
        Security::requirePermission('exam.manage');
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $attemptAnswerId = $this->parsePositiveId($id);
        if ($attemptAnswerId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสคำตอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        $examId = $this->findExamIdByAttemptAnswer($attemptAnswerId);
        if ($examId === null) {
            $this->json(404, null, ['code' => 'ATTEMPT_ANSWER_NOT_FOUND', 'message' => 'ไม่พบคำตอบของนิสิตที่ระบุ']);
            return;
        }
        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }

        $input = $this->readInput();
        $rawCriteria = $input['criteria'] ?? null;
        if (!is_array($rawCriteria) || $rawCriteria === []) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุรายการเกณฑ์คะแนน (criteria) อย่างน้อย 1 เกณฑ์']);
            return;
        }

        $criteria = [];
        $seenNames = [];
        foreach ($rawCriteria as $idx => $item) {
            if (!is_array($item)) {
                $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'ข้อมูลเกณฑ์ลำดับที่ ' . ($idx + 1) . ' ไม่ถูกต้อง']);
                return;
            }
            $name       = trim((string)($item['criterion_name'] ?? ''));
            $maxScore   = isset($item['max_score']) && is_numeric($item['max_score']) ? round((float)$item['max_score'], 2) : -1.0;
            $scoreGiven = isset($item['score_given']) && is_numeric($item['score_given']) ? round((float)$item['score_given'], 2) : -1.0;
            $comments   = isset($item['comments']) && trim((string)$item['comments']) !== '' ? trim((string)$item['comments']) : null;

            if ($name === '' || mb_strlen($name) > 155 || $maxScore < 0 || $scoreGiven < 0 || $scoreGiven > $maxScore) {
                $this->json(422, null, [
                    'code'    => 'INVALID_CRITERION',
                    'message' => 'แต่ละเกณฑ์ต้องระบุ criterion_name (1-155 ตัวอักษร), max_score >= 0 และ 0 <= score_given <= max_score',
                ]);
                return;
            }

            $key = mb_strtolower($name);
            if (isset($seenNames[$key])) {
                $this->json(422, null, ['code' => 'DUPLICATE_CRITERION', 'message' => 'พบชื่อเกณฑ์ (criterion_name) ซ้ำกัน']);
                return;
            }
            $seenNames[$key] = true;

            $criteria[] = [
                'criterion_name' => $name,
                'max_score'      => $maxScore,
                'score_given'    => $scoreGiven,
                'comments'       => $comments,
            ];
        }

        $assignmentId = isset($input['grading_assignment_id']) && $input['grading_assignment_id'] !== ''
            ? $this->parsePositiveId($input['grading_assignment_id'])
            : null;
        $reason        = isset($input['reason']) ? (string)$input['reason'] : null;
        $markCompleted = !empty($input['mark_completed']);

        $result = $this->model->saveRubricGrade(
            $attemptAnswerId,
            $actorId,
            $assignmentId,
            $criteria,
            $reason,
            $markCompleted
        );

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $notif = new NotificationModel();
        $notif->resolveGraderExamNotification($actorId, $examId);
        $stmtAtt = Database::getConnection()->prepare("SELECT attempts_id FROM attempt_answers WHERE id_attempt_answers = :id LIMIT 1");
        $stmtAtt->execute([':id' => $attemptAnswerId]);
        $attId = (int)$stmtAtt->fetchColumn();
        if ($attId > 0) {
            $notif->notifyResultsAnnouncedForAttempt($attId);
        }

        $this->json(200, $result['data'], null);
    }

    // GET /attempt-answers/{id}/grading (Task 45)
    public function showGrading(int|string $id): void
    {
        Security::requirePermission('exam.manage');

        $attemptAnswerId = $this->parsePositiveId($id);
        if ($attemptAnswerId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสคำตอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        $examId = $this->findExamIdByAttemptAnswer($attemptAnswerId);
        if ($examId === null) {
            $this->json(404, null, ['code' => 'ATTEMPT_ANSWER_NOT_FOUND', 'message' => 'ไม่พบคำตอบของนิสิตที่ระบุ']);
            return;
        }
        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }

        $detail = $this->model->getAnswerGradingDetail($attemptAnswerId);
        if (!$detail) {
            $this->json(404, null, ['code' => 'ATTEMPT_ANSWER_NOT_FOUND', 'message' => 'ไม่พบคำตอบของนิสิตที่ระบุ']);
            return;
        }

        $this->json(200, $detail, null);
    }

    // GET /exams/{id}/essay-answers
    public function essayAnswers(int|string $id): void
    {
        Security::requirePermission('exam.manage');

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }
        if (!$this->model->findExamById($examId)) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }

        $status = isset($_GET['status']) && trim((string)$_GET['status']) !== ''
            ? trim((string)$_GET['status'])
            : null;

        $this->json(200, [
            'exams_id' => $examId,
            'answers'  => $this->model->listEssayAnswersByExam($examId, $status),
        ], null);
    }

    // GET /exams/{id}/grading-changes?since=2026-12-09T10:42:15
    public function gradingChanges(int|string $id): void
    {
        Security::requirePermission('exam.manage');

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        if (!$this->assertCanAccessExamId($examId)) {
            return;
        }
        if (!$this->model->findExamById($examId)) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }

        $sinceSql = null;
        if (isset($_GET['since']) && trim((string)$_GET['since']) !== '') {
            $rawSince = trim((string)$_GET['since']);
            try {
                $dt = new DateTimeImmutable($rawSince);
                $sinceSql = $dt->format('Y-m-d H:i:s');
            } catch (Throwable) {
                $this->json(422, null, [
                    'code'    => 'INVALID_SINCE',
                    'message' => 'รูปแบบเวลา since ไม่ถูกต้อง (ตัวอย่าง: 2026-12-09T10:42:15)',
                ]);
                return;
            }
        }

        $changes = $this->model->getGradingChanges($examId, $sinceSql);
        $this->json(200, $changes, null);
    }

    private function isSelf(mixed $raw): bool
    {
        return is_string($raw) && strtolower(trim($raw)) === 'self';
    }

    private function requireAuthenticatedUserId(): ?int
    {
        Security::startSession();
        $uid = $_SESSION['user']['id_users']
            ?? $_SESSION['user_id']
            ?? $_SESSION['id_users']
            ?? null;

        if ($uid === null || (int)$uid <= 0) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return null;
        }

        return (int)$uid;
    }

    private function findExamIdByAttempt(int $attemptId): ?int
    {
        $stmt = Database::getConnection()->prepare("SELECT exams_id FROM attempts WHERE id_attempts = :id LIMIT 1");
        $stmt->execute([':id' => $attemptId]);
        $val = $stmt->fetchColumn();
        return $val !== false ? (int)$val : null;
    }

    private function findExamIdByAttemptAnswer(int $attemptAnswerId): ?int
    {
        $stmt = Database::getConnection()->prepare("SELECT exams_id FROM attempt_answers WHERE id_attempt_answers = :id LIMIT 1");
        $stmt->execute([':id' => $attemptAnswerId]);
        $val = $stmt->fetchColumn();
        return $val !== false ? (int)$val : null;
    }

    private function findExamIdByAssignment(int $assignmentId): ?int
    {
        $stmt = Database::getConnection()->prepare("SELECT exams_id FROM grading_assignments WHERE id_grading_assignments = :id LIMIT 1");
        $stmt->execute([':id' => $assignmentId]);
        $val = $stmt->fetchColumn();
        return $val !== false ? (int)$val : null;
    }

    // GET /me/grading-summary
    public function gradingSummary(): void
    {
        Security::requirePermission('exam.manage');

        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return;
        }

        $pdo = Database::getConnection();
        $stmt = $pdo->prepare("
            SELECT
                e.id_exams,
                e.title AS exam_title,
                e.status AS exam_status,
                c.id_courses,
                c.code AS course_code,
                c.name AS course_name,
                COUNT(DISTINCT aa.id_attempt_answers) AS pending_answers_count,
                COUNT(DISTINCT CASE
                    WHEN ga.grader_id = :uid_assigned AND ga.status IN ('assigned', 'in_progress')
                    THEN aa.id_attempt_answers
                END) AS assigned_to_me_count,
                MAX(a.submitted_at) AS latest_submitted_at
            FROM exams e
            JOIN courses c ON c.id_courses = e.courses_id
            JOIN attempts a ON a.exams_id = e.id_exams AND a.status IN ('submitted', 'auto_submitted')
            JOIN attempt_answers aa ON aa.attempts_id = a.id_attempts
            JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
            JOIN questions q ON q.id_questions = eq.questions_id
            LEFT JOIN grading_assignments ga
                ON ga.attempt_answer_id = aa.id_attempt_answers
               AND ga.status IN ('assigned', 'in_progress')
            WHERE e.deleted_at IS NULL
              AND c.deleted_at IS NULL
              AND q.type IN ('short_answer', 'essay', 'matching')
              AND aa.score IS NULL
              AND TRIM(COALESCE(aa.answer_text, '')) <> ''
              AND (
                  e.created_by = :uid_creator
                  OR EXISTS (
                      SELECT 1
                      FROM section_staff ss
                      JOIN sections s ON s.id_sections = ss.section_id
                      WHERE ss.user_id = :uid_staff
                        AND s.course_offerings_id = e.course_offerings_id
                  )
                  OR ga.grader_id = :uid_grader
              )
            GROUP BY e.id_exams
            ORDER BY assigned_to_me_count DESC, pending_answers_count DESC, latest_submitted_at DESC
        ");
        $stmt->execute([
            ':uid_assigned' => $userId,
            ':uid_creator'  => $userId,
            ':uid_staff'    => $userId,
            ':uid_grader'   => $userId,
        ]);

        $exams               = [];
        $totalPendingAnswers = 0;
        $totalAssignedToMe   = 0;

        foreach ($stmt->fetchAll() as $r) {
            $pending    = (int)$r['pending_answers_count'];
            $assignedMe = (int)$r['assigned_to_me_count'];
            $totalPendingAnswers += $pending;
            $totalAssignedToMe   += $assignedMe;

            $exams[] = [
                'id_exams'              => (int)$r['id_exams'],
                'exam_title'            => (string)$r['exam_title'],
                'exam_status'           => (string)$r['exam_status'],
                'id_courses'            => (int)$r['id_courses'],
                'course_code'           => (string)$r['course_code'],
                'course_name'           => (string)$r['course_name'],
                'pending_answers_count' => $pending,
                'assigned_to_me_count'  => $assignedMe,
                'latest_submitted_at'   => $r['latest_submitted_at'],
            ];
        }

        $this->json(200, [
            'total_exams_pending'   => count($exams),
            'total_pending_answers' => $totalPendingAnswers,
            'total_assigned_to_me'  => $totalAssignedToMe,
            'exams'                 => $exams,
        ], null);
    }
}
