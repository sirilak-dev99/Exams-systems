<?php

declare(strict_types=1);

final class GradingService
{
    private GradingModel $gradingModel;
    private NotificationModel $notificationModel;

    public function __construct(
        ?GradingModel $gradingModel = null,
        ?NotificationModel $notificationModel = null
    ) {
        $this->gradingModel      = $gradingModel ?? new GradingModel();
        $this->notificationModel = $notificationModel ?? new NotificationModel();
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findExamById(int $examId): ?array
    {
        return $this->gradingModel->findExamById($examId);
    }

    /**
     * @return array<string, mixed>
     */
    public function gradeObjectiveAttempt(int $attemptId, int $graderUserId): array
    {
        return $this->gradingModel->gradeObjectiveAttempt($attemptId, $graderUserId);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listAssignmentsByExam(int $examId, ?int $graderId = null, ?string $status = null): array
    {
        return $this->gradingModel->listAssignmentsByExam($examId, $graderId, $status);
    }

    /**
     * @return array<string, mixed>
     */
    public function assignGrader(
        int $examId,
        int $attemptAnswerId,
        int $graderId,
        int $assignedBy,
        ?string $note
    ): array {
        $result = $this->gradingModel->createGradingAssignment(
            $examId,
            $attemptAnswerId,
            $graderId,
            $assignedBy,
            $note
        );

        if (!isset($result['error'])) {
            $this->notificationModel->notifyGradingAssigned($graderId, $examId);
        }

        return $result;
    }

    /**
     * @return array<string, mixed>
     */
    public function updateAssignmentStatus(
        int $assignmentId,
        string $status,
        ?string $note,
        int $actorUserId,
        int $examId
    ): array {
        $result = $this->gradingModel->updateAssignmentStatus($assignmentId, $status, $note, $actorUserId);

        if (!isset($result['error']) && in_array($status, ['completed', 'cancelled', 'reassigned'], true)) {
            $this->notificationModel->resolveGraderExamNotification($actorUserId, $examId);
        }

        return $result;
    }

    /**
     * @param array<int, array{criterion_name: string, max_score: float, score_given: float, comments: ?string}> $criteria
     * @return array<string, mixed>
     */
    public function saveRubricGrade(
        int $attemptAnswerId,
        int $graderId,
        ?int $gradingAssignmentId,
        array $criteria,
        ?string $reason,
        bool $markCompleted,
        int $examId
    ): array {
        $result = $this->gradingModel->saveRubricGrade(
            $attemptAnswerId,
            $graderId,
            $gradingAssignmentId,
            $criteria,
            $reason,
            $markCompleted
        );

        if (!isset($result['error'])) {
            $this->notificationModel->resolveGraderExamNotification($graderId, $examId);

            $attemptId = $this->gradingModel->findAttemptIdByAnswer($attemptAnswerId);
            if ($attemptId !== null && $attemptId > 0) {
                $this->notificationModel->notifyResultsAnnouncedForAttempt($attemptId);
            }
        }

        return $result;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function getAnswerGradingDetail(int $attemptAnswerId): ?array
    {
        return $this->gradingModel->getAnswerGradingDetail($attemptAnswerId);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listEssayAnswersByExam(int $examId, ?string $statusFilter = null): array
    {
        return $this->gradingModel->listEssayAnswersByExam($examId, $statusFilter);
    }

    /**
     * @return array<string, mixed>
     */
    public function getGradingChanges(int $examId, ?string $since): array
    {
        return $this->gradingModel->getGradingChanges($examId, $since);
    }

    /**
     * @return array{
     *     total_exams_pending: int,
     *     total_pending_answers: int,
     *     total_assigned_to_me: int,
     *     exams: array<int, array<string, mixed>>
     * }
     */
    public function getGradingSummaryForUser(int $userId): array
    {
        $rows = $this->gradingModel->listPendingGradingSummaryByUser($userId);

        $exams               = [];
        $totalPendingAnswers = 0;
        $totalAssignedToMe   = 0;

        foreach ($rows as $r) {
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

        return [
            'total_exams_pending'   => count($exams),
            'total_pending_answers' => $totalPendingAnswers,
            'total_assigned_to_me'  => $totalAssignedToMe,
            'exams'                 => $exams,
        ];
    }
}