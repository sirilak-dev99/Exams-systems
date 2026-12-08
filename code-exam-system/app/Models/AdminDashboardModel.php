<?php

declare(strict_types=1);

final class AdminDashboardModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function getOverview(): array
    {
        return [
            'summary' => [
                'users_by_role' => $this->getUsersByRole(),
                'courses'       => $this->getCourseSummary(),
                'exams'         => $this->getExamSummary(),
            ],
            'live_exams'            => $this->getLiveExams(),
            'security'              => $this->getSecuritySummary(),
            'recent_control_events' => $this->getRecentControlEvents(5),
        ];
    }

    private function getUsersByRole(): array
    {
        $sql = "
            SELECT r.name AS role_name, COUNT(DISTINCT u.id_users) AS total
            FROM roles r
            LEFT JOIN user_roles ur ON ur.roles_id = r.id_roles
            LEFT JOIN users u ON u.id_users = ur.users_id AND u.deleted_at IS NULL AND u.active = 1
            GROUP BY r.id_roles, r.name
            ORDER BY r.id_roles ASC
        ";
        $rows = $this->db->query($sql)->fetchAll();
        $result = ['total_active' => 0];
        foreach ($rows as $row) {
            $count = (int)$row['total'];
            $result[(string)$row['role_name']] = $count;
            $result['total_active'] += $count;
        }
        return $result;
    }

    private function getCourseSummary(): array
    {
        $totalCourses = (int)$this->db->query("
            SELECT COUNT(*) FROM courses WHERE deleted_at IS NULL
        ")->fetchColumn();

        $openOfferings = (int)$this->db->query("
            SELECT COUNT(*) FROM course_offerings WHERE status = 'open'
        ")->fetchColumn();

        return [
            'total_courses'  => $totalCourses,
            'open_offerings' => $openOfferings,
        ];
    }

    private function getExamSummary(): array
    {
        $sql = "
            SELECT status, COUNT(*) AS total
            FROM exams
            WHERE deleted_at IS NULL
            GROUP BY status
        ";
        $rows = $this->db->query($sql)->fetchAll();
        $counts = ['draft' => 0, 'published' => 0, 'closed' => 0, 'archived' => 0];
        foreach ($rows as $row) {
            $counts[(string)$row['status']] = (int)$row['total'];
        }
        return $counts;
    }

    private function getLiveExams(): array
    {
        $sql = "
            SELECT
                e.id_exams,
                e.title AS exam_title,
                e.kind,
                e.open_at,
                e.close_at,
                c.code AS course_code,
                c.name AS course_name,
                (
                    SELECT COUNT(*)
                    FROM exam_eligibilities ee
                    WHERE ee.exams_id = e.id_exams AND ee.status = 'eligible'
                ) AS eligible_count,
                (
                    SELECT COUNT(DISTINCT a.users_id)
                    FROM attempts a
                    WHERE a.exams_id = e.id_exams AND a.status = 'in_progress'
                ) AS in_progress_count,
                (
                    SELECT COUNT(DISTINCT a.users_id)
                    FROM attempts a
                    WHERE a.exams_id = e.id_exams AND a.status IN ('submitted', 'auto_submitted')
                ) AS submitted_count
            FROM exams e
            JOIN courses c ON c.id_courses = e.courses_id
            WHERE e.deleted_at IS NULL
              AND e.status = 'published'
              AND NOW() BETWEEN e.open_at AND e.close_at
            ORDER BY e.close_at ASC
        ";
        return $this->db->query($sql)->fetchAll();
    }

    private function getSecuritySummary(): array
    {
        $failedLast24h = (int)$this->db->query("
            SELECT COUNT(*)
            FROM login_attempt_logs
            WHERE is_success = 0
              AND attempted_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
        ")->fetchColumn();

        $activeAttemptsNow = (int)$this->db->query("
            SELECT COUNT(*)
            FROM attempts
            WHERE status = 'in_progress'
        ")->fetchColumn();

        return [
            'failed_logins_24h'   => $failedLast24h,
            'active_attempts_now' => $activeAttemptsNow,
        ];
    }

    private function getRecentControlEvents(int $limit = 5): array
    {
        $stmt = $this->db->prepare("
            SELECT
                ece.id_exam_control_events,
                ece.exams_id,
                e.title AS exam_title,
                ece.event_type,
                ece.minutes,
                ece.reason,
                ece.affected_attempts_count,
                u.display_name AS triggered_by_name,
                ece.triggered_at
            FROM exam_control_events ece
            JOIN exams e ON e.id_exams = ece.exams_id
            JOIN users u ON u.id_users = ece.triggered_by
            ORDER BY ece.triggered_at DESC
            LIMIT :lim
        ");
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }
}