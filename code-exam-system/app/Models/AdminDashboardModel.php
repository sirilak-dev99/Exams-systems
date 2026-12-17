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

    public function getQuestionBankSummary(array $filters = []): array
    {
        return [
            'by_course'           => $this->getQuestionsByCourse($filters),
            'by_chapter'          => $this->getQuestionsByChapter($filters),
            'by_main_concept'     => $this->getQuestionsByMainConcept($filters),
            'by_creator'          => $this->getCountsByCreator($filters),
            'duplicate_questions' => $this->getDuplicateQuestionsSummary($filters),
        ];
    }

    /**
     * สร้างเงื่อนไข SQL สำหรับตาราง questions (alias $qAlias)
     *
     * @param array<string, mixed> $params
     */
    private function buildQuestionFilterSql(array $filters, string $qAlias, array &$params, string $prefix = 'q'): string
    {
        $sql = " AND {$qAlias}.deleted_at IS NULL";

        $dateFrom = $filters['question_date_from'] ?? null;
        if ($dateFrom !== null && $dateFrom !== '') {
            $ph = ":{$prefix}_from";
            $sql .= " AND {$qAlias}.created_at >= {$ph}";
            $params[$ph] = (string)$dateFrom;
        }

        $dateTo = $filters['question_date_to'] ?? null;
        if ($dateTo !== null && $dateTo !== '') {
            $ph = ":{$prefix}_to";
            $sql .= " AND {$qAlias}.created_at <= {$ph}";
            $params[$ph] = (string)$dateTo;
        }

        $statuses = $filters['question_statuses'] ?? null;
        if (is_array($statuses) && $statuses !== []) {
            $placeholders = [];
            foreach (array_values($statuses) as $idx => $st) {
                $ph = ":{$prefix}_st_{$idx}";
                $placeholders[] = $ph;
                $params[$ph] = (string)$st;
            }
            $sql .= " AND {$qAlias}.status IN (" . implode(', ', $placeholders) . ")";
        }

        return $sql;
    }

    /**
     * สร้างเงื่อนไข SQL สำหรับตาราง exams (alias $eAlias)
     *
     * @param array<string, mixed> $params
     */
    private function buildExamFilterSql(array $filters, string $eAlias, array &$params, string $prefix = 'ex'): string
    {
        $sql = " AND {$eAlias}.deleted_at IS NULL";

        $statuses = $filters['exam_statuses'] ?? null;
        if (is_array($statuses) && $statuses !== []) {
            $placeholders = [];
            foreach (array_values($statuses) as $idx => $st) {
                $ph = ":{$prefix}_st_{$idx}";
                $placeholders[] = $ph;
                $params[$ph] = (string)$st;
            }
            $sql .= " AND {$eAlias}.status IN (" . implode(', ', $placeholders) . ")";
        }

        $examFrom = $filters['exam_date_from'] ?? null;
        if ($examFrom !== null && $examFrom !== '') {
            $ph = ":{$prefix}_from";
            $sql .= " AND {$eAlias}.created_at >= {$ph}";
            $params[$ph] = (string)$examFrom;
        }

        $examTo = $filters['exam_date_to'] ?? null;
        if ($examTo !== null && $examTo !== '') {
            $ph = ":{$prefix}_to";
            $sql .= " AND {$eAlias}.created_at <= {$ph}";
            $params[$ph] = (string)$examTo;
        }

        return $sql;
    }

    private function getQuestionsByMainConcept(array $filters = []): array
    {
        $params = [];
        $qFilter = $this->buildQuestionFilterSql($filters, 'q', $params, 'qmc');

        $sql = "
            SELECT
                mc.id_main_concepts AS main_concepts_id,
                mc.courses_id,
                c.code AS course_code,
                mc.name AS main_concept_name,
                COUNT(DISTINCT q.id_questions) AS question_count
            FROM main_concepts mc
            JOIN courses c
                ON c.id_courses = mc.courses_id
                AND c.deleted_at IS NULL
            LEFT JOIN (
                SELECT qvmc.main_concepts_id, qv.questions_id
                FROM question_version_main_concepts qvmc
                JOIN question_versions qv
                    ON qv.id_question_versions = qvmc.question_version_id
                JOIN (
                    SELECT questions_id, MAX(version_no) AS max_version_no
                    FROM question_versions
                    GROUP BY questions_id
                ) latest_qv
                    ON latest_qv.questions_id = qv.questions_id
                    AND latest_qv.max_version_no = qv.version_no
            ) latest_qmc
                ON latest_qmc.main_concepts_id = mc.id_main_concepts
            LEFT JOIN questions q
                ON q.id_questions = latest_qmc.questions_id
                {$qFilter}
            GROUP BY mc.id_main_concepts, mc.courses_id, c.code, mc.name
            ORDER BY question_count DESC, mc.id_main_concepts ASC
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        return array_map(static fn(array $r): array => [
            'main_concepts_id'  => (int)$r['main_concepts_id'],
            'courses_id'        => (int)$r['courses_id'],
            'course_code'       => (string)$r['course_code'],
            'main_concept_name' => (string)$r['main_concept_name'],
            'question_count'    => (int)$r['question_count'],
        ], $rows);
    }

    private function getQuestionsByCourse(array $filters = []): array
    {
        $params = [];
        $qFilter = $this->buildQuestionFilterSql($filters, 'q', $params, 'qc');

        $sql = "
            SELECT
                c.id_courses AS courses_id,
                c.code AS course_code,
                c.name AS course_name,
                COUNT(q.id_questions) AS question_count
            FROM courses c
            LEFT JOIN questions q
                ON q.courses_id = c.id_courses
                {$qFilter}
            WHERE c.deleted_at IS NULL
            GROUP BY c.id_courses, c.code, c.name
            ORDER BY question_count DESC, c.code ASC
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        return array_map(static fn(array $r): array => [
            'courses_id'     => (int)$r['courses_id'],
            'course_code'    => (string)$r['course_code'],
            'course_name'    => (string)$r['course_name'],
            'question_count' => (int)$r['question_count'],
        ], $rows);
    }

    private function getQuestionsByChapter(array $filters = []): array
    {
        $params = [];
        $qFilter = $this->buildQuestionFilterSql($filters, 'q', $params, 'qch');

        $sql = "
            SELECT
                ch.id_chapters AS chapters_id,
                ch.courses_id,
                c.code AS course_code,
                ch.name AS chapter_title,
                COUNT(q.id_questions) AS question_count
            FROM chapters ch
            JOIN courses c
                ON c.id_courses = ch.courses_id
                AND c.deleted_at IS NULL
            LEFT JOIN questions q
                ON q.chapters_id = ch.id_chapters
                {$qFilter}
            GROUP BY ch.id_chapters, ch.courses_id, c.code, ch.name
            ORDER BY question_count DESC, ch.id_chapters ASC
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        return array_map(static fn(array $r): array => [
            'chapters_id'    => (int)$r['chapters_id'],
            'courses_id'     => (int)$r['courses_id'],
            'course_code'    => (string)$r['course_code'],
            'chapter_title'  => (string)$r['chapter_title'],
            'question_count' => (int)$r['question_count'],
        ], $rows);
    }

    private function getCountsByCreator(array $filters = []): array
    {
        $params = [];
        $qFilter  = $this->buildQuestionFilterSql($filters, 'q', $params, 'qcr');
        $exFilter = $this->buildExamFilterSql($filters, 'e', $params, 'ecr');

        $sql = "
            SELECT
                u.id_users AS user_id,
                u.display_name,
                u.email,
                COALESCE(q_cnt.question_count, 0) AS question_count,
                COALESCE(e_cnt.exam_count, 0) AS exam_count
            FROM users u
            LEFT JOIN (
                SELECT
                    qv.created_by AS user_id,
                    COUNT(DISTINCT qv.questions_id) AS question_count
                FROM question_versions qv
                JOIN questions q
                    ON q.id_questions = qv.questions_id
                    {$qFilter}
                WHERE qv.created_by IS NOT NULL
                GROUP BY qv.created_by
            ) q_cnt ON q_cnt.user_id = u.id_users
            LEFT JOIN (
                SELECT
                    e.created_by AS user_id,
                    COUNT(*) AS exam_count
                FROM exams e
                WHERE e.created_by IS NOT NULL
                    {$exFilter}
                GROUP BY e.created_by
            ) e_cnt ON e_cnt.user_id = u.id_users
            WHERE u.deleted_at IS NULL
              AND (COALESCE(q_cnt.question_count, 0) > 0 OR COALESCE(e_cnt.exam_count, 0) > 0)
            ORDER BY question_count DESC, exam_count DESC, u.id_users ASC
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        return array_map(static fn(array $r): array => [
            'user_id'        => (int)$r['user_id'],
            'display_name'   => (string)$r['display_name'],
            'email'          => (string)$r['email'],
            'question_count' => (int)$r['question_count'],
            'exam_count'     => (int)$r['exam_count'],
        ], $rows);
    }

    private function getDuplicateQuestionsSummary(array $filters = []): array
    {
        $params = [];
        $qFilter = $this->buildQuestionFilterSql($filters, 'q', $params, 'qdp');

        $sql = "
            SELECT
                COUNT(*) AS duplicate_groups_count,
                COALESCE(SUM(dup_cnt - 1), 0) AS duplicate_extra_count
            FROM (
                SELECT
                    COALESCE(q.courses_id, 0) AS course_key,
                    LOWER(TRIM(q.text)) AS norm_text,
                    COUNT(*) AS dup_cnt
                FROM questions q
                WHERE TRIM(COALESCE(q.text, '')) <> ''
                    {$qFilter}
                GROUP BY COALESCE(q.courses_id, 0), LOWER(TRIM(q.text))
                HAVING COUNT(*) > 1
            ) dup
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch() ?: [];

        return [
            'duplicate_groups_count' => (int)($row['duplicate_groups_count'] ?? 0),
            'duplicate_extra_count'  => (int)($row['duplicate_extra_count'] ?? 0),
        ];
    }
}