<?php

declare(strict_types=1);

final class NotificationModel
{
    private PDO $db;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * 1.1 & 1.2 รวมแจ้งเตือนการส่งคำตอบเป็น 1 รายการต่อชุดสอบ (while unread) พร้อมชื่อชุดสอบและรหัสนิสิต
     */
    public function notifyExamSubmissionAggregated(
        int $examId,
        int $sectionId,
        int $studentUserId,
        int $attemptNo,
        bool $isAutoSubmit = false
    ): void {
        if ($examId <= 0 || $sectionId <= 0 || $studentUserId <= 0) {
            return;
        }

        try {
            $examLabel    = $this->formatExamLabel($examId);
            $studentLabel = $this->formatStudentLabel($studentUserId);
            $staffIds     = $this->getSectionStaffUserIds($sectionId);

            if ($staffIds === []) {
                return;
            }

            $stmtFindUnread = $this->db->prepare("
                SELECT id_notifications, message
                FROM notifications
                WHERE users_id = :uid
                    AND type = 'new_submission'
                    AND ref_table = 'exams'
                    AND ref_id = :eid
                    AND is_read = 0
                ORDER BY id_notifications DESC
                LIMIT 1
            ");

            $stmtUpdate = $this->db->prepare("
                UPDATE notifications
                SET title = :title,
                    message = :message,
                    target_url = :url,
                    created_at = NOW()
                WHERE id_notifications = :nid
            ");

            $stmtInsert = $this->db->prepare("
                INSERT INTO notifications (
                    users_id, type, title, message, target_url, ref_table, ref_id, is_read, created_at
                ) VALUES (
                    :uid, 'new_submission', :title, :message, :url, 'exams', :eid, 0, NOW()
                )
            ");

            $targetUrl = '/exams?view=grading&exam=' . $examId;
            $title     = 'มีการส่งคำตอบ: ' . $examLabel;
            $modeNote  = $isAutoSubmit ? ' (ส่งอัตโนมัติ)' : '';

            foreach ($staffIds as $staffUid) {
                $stmtFindUnread->execute([
                    ':uid' => $staffUid,
                    ':eid' => $examId,
                ]);
                $existing = $stmtFindUnread->fetch();

                if ($existing) {
                    $prevMsg = (string)($existing['message'] ?? '');
                    $count   = 2;
                    if (preg_match('/มีผู้ส่งคำตอบใหม่\s+(\d+)\s+รายการ/u', $prevMsg, $m)) {
                        $count = ((int)$m[1]) + 1;
                    }
                    $newMsg = "มีผู้ส่งคำตอบใหม่ {$count} รายการ (ล่าสุด: {$studentLabel} รอบที่ {$attemptNo}{$modeNote})";
                    $stmtUpdate->execute([
                        ':title'   => mb_substr($title, 0, 200),
                        ':message' => mb_substr($newMsg, 0, 500),
                        ':url'     => $targetUrl,
                        ':nid'     => (int)$existing['id_notifications'],
                    ]);
                } else {
                    $singleMsg = "นิสิต {$studentLabel} ส่งคำตอบรอบที่ {$attemptNo}{$modeNote}";
                    $stmtInsert->execute([
                        ':uid'     => $staffUid,
                        ':title'   => mb_substr($title, 0, 200),
                        ':message' => mb_substr($singleMsg, 0, 500),
                        ':url'     => $targetUrl,
                        ':eid'     => $examId,
                    ]);
                }
            }
        } catch (Throwable $e) {
            error_log('[NotificationModel::notifyExamSubmissionAggregated] ' . $e->getMessage());
        }
    }

    /**
     * 1.4 แจ้งเตือนผู้สอน: ได้รับมอบหมายงานตรวจข้อสอบอัตนัย (รวมต่อชุดสอบ)
     */
    public function notifyGradingAssigned(int $graderUserId, int $examId): void
    {
        if ($graderUserId <= 0 || $examId <= 0) {
            return;
        }

        try {
            $stmtPending = $this->db->prepare("
                SELECT COUNT(*)
                FROM grading_assignments
                WHERE grader_id = :gid
                    AND exams_id = :eid
                    AND status IN ('assigned', 'in_progress')
            ");
            $stmtPending->execute([':gid' => $graderUserId, ':eid' => $examId]);
            $pendingCount = (int)$stmtPending->fetchColumn();

            if ($pendingCount <= 0) {
                $this->resolveGraderExamNotification($graderUserId, $examId);
                return;
            }

            $examLabel = $this->formatExamLabel($examId);
            $title     = 'มีงานตรวจข้อสอบอัตนัย: ' . $examLabel;
            $message   = "คุณได้รับมอบหมายให้ตรวจคำตอบอัตนัยจำนวน {$pendingCount} ข้อในชุดข้อสอบนี้";
            $targetUrl = '/exams?view=grading&exam=' . $examId;

            $this->upsertUnreadNotification(
                $graderUserId,
                'grading_assigned',
                $title,
                $message,
                $targetUrl,
                'exams',
                $examId
            );
        } catch (Throwable $e) {
            error_log('[NotificationModel::notifyGradingAssigned] ' . $e->getMessage());
        }
    }

    /**
     * 1.4 แจ้งเตือนผู้สอน: มีนิสิตสลับหน้าจอผิดปกติระหว่างสอบ (รวมต่อรอบสอบของนิสิต)
     */
    public function notifyProctorAlert(
        int $attemptId,
        int $examId,
        int $sectionId,
        int $studentUserId,
        int $switchCount
    ): void {
        if ($switchCount < 3 || $attemptId <= 0 || $examId <= 0) {
            return;
        }

        try {
            $examLabel    = $this->formatExamLabel($examId);
            $studentLabel = $this->formatStudentLabel($studentUserId);
            $staffIds     = $this->getSectionStaffUserIds($sectionId);

            if ($staffIds === []) {
                return;
            }

            $title     = 'แจ้งเตือนคุมสอบ (สลับหน้าจอ): ' . $examLabel;
            $message   = "นิสิต {$studentLabel} สลับหน้าจอหรือออกจากหน้าต่างสอบแล้ว {$switchCount} ครั้ง";
            $targetUrl = '/exams?exam=' . $examId;

            foreach ($staffIds as $staffUid) {
                // หากไม่มีแจ้งเตือนค้างอยู่ จะแจ้งเตือนซ้ำทุกๆ 3 ครั้ง (3, 6, 9, ...) เพื่อไม่ให้รบกวนถี่เกินไป
                $existingId = $this->findUnreadNotificationId($staffUid, 'proctor_alert', 'attempts', $attemptId);
                if ($existingId === null && ($switchCount % 3 !== 0)) {
                    continue;
                }

                $this->upsertUnreadNotification(
                    $staffUid,
                    'proctor_alert',
                    $title,
                    $message,
                    $targetUrl,
                    'attempts',
                    $attemptId
                );
            }
        } catch (Throwable $e) {
            error_log('[NotificationModel::notifyProctorAlert] ' . $e->getMessage());
        }
    }

    /**
     * 1.4 แจ้งเตือนนิสิต: เผยแพร่ชุดข้อสอบใหม่
     */
    public function notifyNewExamPublished(int $examId): void
    {
        if ($examId <= 0) {
            return;
        }

        try {
            $stmtExam = $this->db->prepare("
                SELECT e.id_exams, e.title, e.open_at, e.close_at, c.code AS course_code
                FROM exams e
                JOIN courses c ON c.id_courses = e.courses_id
                WHERE e.id_exams = :eid
                  AND e.deleted_at IS NULL
                LIMIT 1
            ");
            $stmtExam->execute([':eid' => $examId]);
            $exam = $stmtExam->fetch();
            if (!$exam) {
                return;
            }

            $stmtStudents = $this->db->prepare("
                SELECT DISTINCT ee.users_id
                FROM exam_eligibilities ee
                JOIN users u ON u.id_users = ee.users_id
                WHERE ee.exams_id = :eid
                  AND ee.status = 'eligible'
                  AND u.active = 1
                  AND u.deleted_at IS NULL
            ");
            $stmtStudents->execute([':eid' => $examId]);
            $studentIds = array_map('intval', $stmtStudents->fetchAll(PDO::FETCH_COLUMN));

            if ($studentIds === []) {
                return;
            }

            $examLabel = '[' . $exam['course_code'] . '] ' . $exam['title'];
            $openStr   = date('d/m/Y H:i', strtotime((string)$exam['open_at']));
            $closeStr  = date('d/m/Y H:i', strtotime((string)$exam['close_at']));
            $title     = 'มีชุดข้อสอบใหม่: ' . $examLabel;
            $message   = "เปิดให้เข้าสอบช่วง {$openStr} ถึง {$closeStr}";
            $targetUrl = '/student/exams';

            foreach ($studentIds as $stuId) {
                if ($this->hasAnyNotification($stuId, 'new_exam', 'exams', $examId)) {
                    continue;
                }
                $this->insertNotification($stuId, 'new_exam', $title, $message, $targetUrl, 'exams', $examId);
            }
        } catch (Throwable $e) {
            error_log('[NotificationModel::notifyNewExamPublished] ' . $e->getMessage());
        }
    }

    /**
     * 1.4 แจ้งเตือนนิสิต: ประกาศผลสอบแล้ว (รายบุคคลเมื่อตรวจอัตนัยเสร็จ หรือทั้งชุดเมื่อปิดสอบ)
     */
    public function notifyResultsAnnouncedForAttempt(int $attemptId): void
    {
        if ($attemptId <= 0) {
            return;
        }

        try {
            $stmt = $this->db->prepare("
                SELECT
                    a.id_attempts,
                    a.users_id,
                    a.exams_id,
                    a.status AS attempt_status,
                    e.title AS exam_title,
                    e.show_answer,
                    e.status AS exam_status,
                    e.close_at,
                    c.code AS course_code,
                    (
                        SELECT COUNT(*)
                        FROM attempt_answers aa
                        JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
                        JOIN questions q ON q.id_questions = eq.questions_id
                        WHERE aa.attempts_id = a.id_attempts
                          AND q.type IN ('short_answer', 'essay', 'matching')
                          AND aa.score IS NULL
                          AND TRIM(COALESCE(aa.answer_text, '')) <> ''
                    ) AS pending_manual
                FROM attempts a
                JOIN exams e ON e.id_exams = a.exams_id
                JOIN courses c ON c.id_courses = e.courses_id
                WHERE a.id_attempts = :aid
                LIMIT 1
            ");
            $stmt->execute([':aid' => $attemptId]);
            $row = $stmt->fetch();

            if (!$row || !in_array((string)$row['attempt_status'], ['submitted', 'auto_submitted'], true)) {
                return;
            }
            if ((int)$row['pending_manual'] > 0) {
                return;
            }

            $policy     = (string)($row['show_answer'] ?? 'never');
            $examStatus = (string)($row['exam_status'] ?? '');
            $closeTs    = !empty($row['close_at']) ? strtotime((string)$row['close_at']) : false;

            $canSee = match ($policy) {
                'after_submit'   => true,
                'after_close'    => ($examStatus === 'closed') || ($closeTs !== false && time() >= $closeTs),
                'after_announce' => in_array($examStatus, ['closed', 'archived'], true),
                default          => false,
            };

            if (!$canSee) {
                return;
            }

            $studentId = (int)$row['users_id'];
            if ($this->hasAnyNotification($studentId, 'exam_results_announced', 'attempts', $attemptId)) {
                return;
            }

            $examLabel = '[' . $row['course_code'] . '] ' . $row['exam_title'];
            $this->insertNotification(
                $studentId,
                'exam_results_announced',
                'ประกาศผลสอบแล้ว: ' . $examLabel,
                'สามารถตรวจสอบคะแนนและรายละเอียดผลสอบของชุดข้อสอบนี้ได้แล้ว',
                '/student/results',
                'attempts',
                $attemptId
            );
        } catch (Throwable $e) {
            error_log('[NotificationModel::notifyResultsAnnouncedForAttempt] ' . $e->getMessage());
        }
    }

    public function notifyResultsAnnouncedForExam(int $examId): void
    {
        if ($examId <= 0) {
            return;
        }

        try {
            $stmt = $this->db->prepare("
                SELECT id_attempts
                FROM attempts
                WHERE exams_id = :eid
                  AND status IN ('submitted', 'auto_submitted')
            ");
            $stmt->execute([':eid' => $examId]);
            foreach ($stmt->fetchAll(PDO::FETCH_COLUMN) as $attId) {
                $this->notifyResultsAnnouncedForAttempt((int)$attId);
            }
        } catch (Throwable $e) {
            error_log('[NotificationModel::notifyResultsAnnouncedForExam] ' . $e->getMessage());
        }
    }

    /**
     * 1.4 แจ้งเตือนคำร้องขอสอบซ่อม (ส่งคำร้อง -> แจ้งผู้สอน / พิจารณาแล้ว -> แจ้งนิสิต + ปิดแจ้งเตือนผู้สอน)
     */
    public function notifyMakeUpRequestSubmitted(int $requestId, int $studentUserId): void
    {
        if ($requestId <= 0) {
            return;
        }

        try {
            $stmt = $this->db->prepare("
                SELECT
                    r.id_exam_make_up_requests,
                    ee.exams_id,
                    ee.sections_id,
                    e.title AS exam_title,
                    c.code AS course_code
                FROM exam_make_up_requests r
                JOIN exam_eligibilities ee ON ee.id_exam_eligibilities = r.exam_eligibilities_id
                JOIN exams e ON e.id_exams = ee.exams_id
                JOIN courses c ON c.id_courses = e.courses_id
                WHERE r.id_exam_make_up_requests = :rid
                LIMIT 1
            ");
            $stmt->execute([':rid' => $requestId]);
            $row = $stmt->fetch();
            if (!$row) {
                return;
            }

            $examId       = (int)$row['exams_id'];
            $sectionId    = (int)$row['sections_id'];
            $examLabel    = '[' . $row['course_code'] . '] ' . $row['exam_title'];
            $studentLabel = $this->formatStudentLabel($studentUserId);
            $staffIds     = $this->getSectionStaffUserIds($sectionId);

            foreach ($staffIds as $staffUid) {
                if ($this->hasAnyNotification($staffUid, 'makeup_request', 'exam_make_up_requests', $requestId)) {
                    continue;
                }
                $this->insertNotification(
                    $staffUid,
                    'makeup_request',
                    'คำร้องขอสอบซ่อมใหม่: ' . $examLabel,
                    "นิสิต {$studentLabel} ส่งคำร้องขอสอบซ่อม รอการพิจารณา",
                    '/exams/' . $examId . '/make-up-requests',
                    'exam_make_up_requests',
                    $requestId
                );
            }
        } catch (Throwable $e) {
            error_log('[NotificationModel::notifyMakeUpRequestSubmitted] ' . $e->getMessage());
        }
    }

    public function notifyMakeUpRequestReviewed(int $requestId, string $decision, ?string $reviewNote = null): void
    {
        if ($requestId <= 0) {
            return;
        }

        try {
            // 1.5 ปิดแจ้งเตือนฝั่งผู้สอน/เจ้าหน้าที่ทันทีเมื่อคำร้องถูกพิจารณาแล้ว
            $this->resolveNotificationsByReference('exam_make_up_requests', $requestId);

            $stmt = $this->db->prepare("
                SELECT
                    r.id_exam_make_up_requests,
                    ee.users_id AS student_id,
                    e.title AS exam_title,
                    c.code AS course_code
                FROM exam_make_up_requests r
                JOIN exam_eligibilities ee ON ee.id_exam_eligibilities = r.exam_eligibilities_id
                JOIN exams e ON e.id_exams = ee.exams_id
                JOIN courses c ON c.id_courses = e.courses_id
                WHERE r.id_exam_make_up_requests = :rid
                LIMIT 1
            ");
            $stmt->execute([':rid' => $requestId]);
            $row = $stmt->fetch();
            if (!$row) {
                return;
            }

            $studentId = (int)$row['student_id'];
            $examLabel = '[' . $row['course_code'] . '] ' . $row['exam_title'];
            $statusTh  = $decision === 'approved' ? 'อนุมัติแล้ว' : 'ไม่ได้รับการอนุมัติ';
            $notePart  = ($reviewNote !== null && trim($reviewNote) !== '') ? ' (หมายเหตุ: ' . trim($reviewNote) . ')' : '';

            $this->insertNotification(
                $studentId,
                'makeup_reviewed',
                "ผลการพิจารณาคำร้องขอสอบซ่อม ({$statusTh}): {$examLabel}",
                "คำร้องขอสอบซ่อมของคุณได้รับการพิจารณาเป็น \"{$statusTh}\"{$notePart}",
                '/student/exams',
                'exam_make_up_requests',
                $requestId
            );
        } catch (Throwable $e) {
            error_log('[NotificationModel::notifyMakeUpRequestReviewed] ' . $e->getMessage());
        }
    }

    /**
     * 1.4 แจ้งเตือนประกาศใหม่ตามกลุ่มเป้าหมาย (student / teacher / academic_staff / admin / all)
     */
    public function notifyNewAnnouncement(int $announcementId, string $title, string $targetRole, int $actorUserId): void
    {
        if ($announcementId <= 0) {
            return;
        }

        try {
            $normalizedRole = strtolower(trim($targetRole));

            if ($normalizedRole === 'all' || $normalizedRole === '') {
                $stmt = $this->db->prepare("
                    SELECT id_users
                    FROM users
                    WHERE active = 1
                      AND deleted_at IS NULL
                      AND id_users <> :actor
                ");
                $stmt->execute([':actor' => $actorUserId]);
            } else {
                $rolesToMatch = $normalizedRole === 'teacher' ? ['teacher', 'instructor'] : [$normalizedRole];
                $ph = implode(',', array_fill(0, count($rolesToMatch), '?'));
                $stmt = $this->db->prepare("
                    SELECT DISTINCT u.id_users
                    FROM users u
                    JOIN user_roles ur ON ur.users_id = u.id_users
                    JOIN roles r ON r.id_roles = ur.roles_id
                    WHERE u.active = 1
                      AND u.deleted_at IS NULL
                      AND u.id_users <> ?
                      AND r.name IN ({$ph})
                ");
                $stmt->execute(array_merge([$actorUserId], $rolesToMatch));
            }

            $userIds = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
            if ($userIds === []) {
                return;
            }

            $notifTitle = 'ประกาศใหม่: ' . $title;
            $notifMsg   = 'มีข่าวประกาศใหม่ในระบบ กรุณาตรวจสอบรายละเอียด';

            foreach ($userIds as $uid) {
                if ($this->hasAnyNotification($uid, 'new_announcement', 'announcements', $announcementId)) {
                    continue;
                }
                $targetUrl = $this->isStudentUser($uid) ? '/student/news' : '/announcements';
                $this->insertNotification($uid, 'new_announcement', $notifTitle, $notifMsg, $targetUrl, 'announcements', $announcementId);
            }
        } catch (Throwable $e) {
            error_log('[NotificationModel::notifyNewAnnouncement] ' . $e->getMessage());
        }
    }

    /**
     * 1.4 ตรวจชุดสอบใกล้เปิด/ใกล้ปิด (ภายใน 60 นาที) และผลสอบที่ครบกำหนดเปิดเผยเมื่อดึงแจ้งเตือน
     */
    public function syncTimeBasedNotificationsForUser(int $userId): void
    {
        if ($userId <= 0) {
            return;
        }

        // จำกัดความถี่การตรวจสอบไม่ให้เกิน 1 ครั้งต่อ 60 วินาทีต่อผู้ใช้
        if (session_status() === PHP_SESSION_ACTIVE) {
            $lastSync = (int)($_SESSION['_notif_time_sync_at'] ?? 0);
            if ((time() - $lastSync) < 60) {
                return;
            }
            $_SESSION['_notif_time_sync_at'] = time();
        }

        try {
            // 1) ฝั่งผู้สอน: ชุดสอบที่สอนใกล้เปิดหรือใกล้ปิดใน 60 นาที
            $stmtTeacherExams = $this->db->prepare("
                SELECT DISTINCT
                    e.id_exams,
                    e.title,
                    e.open_at,
                    e.close_at,
                    c.code AS course_code
                FROM exams e
                JOIN courses c ON c.id_courses = e.courses_id
                JOIN exam_sections es ON es.exams_id = e.id_exams
                JOIN section_staff ss ON ss.section_id = es.sections_id
                WHERE ss.user_id = :uid
                    AND e.status = 'published'
                    AND e.deleted_at IS NULL
                    AND (
                        (e.open_at > NOW() AND e.open_at <= DATE_ADD(NOW(), INTERVAL 60 MINUTE))
                        OR (e.close_at > NOW() AND e.close_at <= DATE_ADD(NOW(), INTERVAL 60 MINUTE))
                    )
                ");
            $stmtTeacherExams->execute([':uid' => $userId]);
            $nowTs = time();

            foreach ($stmtTeacherExams->fetchAll() as $ex) {
                $eid       = (int)$ex['id_exams'];
                $examLabel = '[' . $ex['course_code'] . '] ' . $ex['title'];
                $openTs    = strtotime((string)$ex['open_at']);
                $closeTs   = strtotime((string)$ex['close_at']);

                if ($openTs > $nowTs && ($openTs - $nowTs) <= 3600) {
                    if (!$this->hasAnyNotification($userId, 'exam_upcoming', 'exams', $eid)) {
                        $mins = max(1, (int)ceil(($openTs - $nowTs) / 60));
                        $this->insertNotification(
                            $userId,
                            'exam_upcoming',
                            'ชุดข้อสอบใกล้เปิดสอบ: ' . $examLabel,
                            "ชุดข้อสอบจะเปิดให้เข้าสอบในอีกประมาณ {$mins} นาที (" . date('H:i', $openTs) . ' น.)',
                            '/exams?exam=' . $eid,
                            'exams',
                            $eid
                        );
                    }
                }

                if ($closeTs > $nowTs && ($closeTs - $nowTs) <= 3600) {
                    if (!$this->hasAnyNotification($userId, 'exam_closing_soon', 'exams', $eid)) {
                        $mins = max(1, (int)ceil(($closeTs - $nowTs) / 60));
                        $this->insertNotification(
                            $userId,
                            'exam_closing_soon',
                            'ชุดข้อสอบใกล้หมดเวลา: ' . $examLabel,
                            "ชุดข้อสอบจะปิดรับคำตอบในอีกประมาณ {$mins} นาที (" . date('H:i', $closeTs) . ' น.)',
                            '/exams?exam=' . $eid,
                            'exams',
                            $eid
                        );
                    }
                }
            }

            // 2) ฝั่งนิสิต: ชุดสอบที่มีสิทธิ์ใกล้เปิด/ใกล้ปิด (ที่ยังไม่ส่ง) และผลสอบที่ถึงเวลาเปิดเผย
            $stmtStudentExams = $this->db->prepare("
                SELECT
                    e.id_exams,
                    e.title,
                    e.open_at,
                    e.close_at,
                    e.show_answer,
                    e.status AS exam_status,
                    c.code AS course_code,
                    (
                        SELECT COUNT(*)
                        FROM attempts a
                        WHERE a.exams_id = e.id_exams
                          AND a.users_id = :uid_sub
                          AND a.status IN ('submitted', 'auto_submitted')
                    ) AS submitted_count
                FROM exam_eligibilities ee
                JOIN exams e ON e.id_exams = ee.exams_id
                JOIN courses c ON c.id_courses = e.courses_id
                WHERE ee.users_id = :uid
                  AND ee.status = 'eligible'
                  AND e.deleted_at IS NULL
                  AND e.status IN ('published', 'closed')
            ");
            $stmtStudentExams->execute([':uid' => $userId, ':uid_sub' => $userId]);

            foreach ($stmtStudentExams->fetchAll() as $se) {
                $eid       = (int)$se['id_exams'];
                $examLabel = '[' . $se['course_code'] . '] ' . $se['title'];
                $openTs    = strtotime((string)$se['open_at']);
                $closeTs   = strtotime((string)$se['close_at']);
                $submitted = (int)$se['submitted_count'] > 0;

                if ($se['exam_status'] === 'published' && !$submitted) {
                    if ($openTs > $nowTs && ($openTs - $nowTs) <= 3600 && !$this->hasAnyNotification($userId, 'exam_upcoming', 'exams', $eid)) {
                        $mins = max(1, (int)ceil(($openTs - $nowTs) / 60));
                        $this->insertNotification(
                            $userId,
                            'exam_upcoming',
                            'ใกล้ถึงเวลาสอบ: ' . $examLabel,
                            "ชุดข้อสอบจะเปิดให้เข้าสอบในอีกประมาณ {$mins} นาที (" . date('H:i', $openTs) . ' น.)',
                            '/student/exams',
                            'exams',
                            $eid
                        );
                    }

                    if ($closeTs > $nowTs && ($closeTs - $nowTs) <= 3600 && !$this->hasAnyNotification($userId, 'exam_closing_soon', 'exams', $eid)) {
                        $mins = max(1, (int)ceil(($closeTs - $nowTs) / 60));
                        $this->insertNotification(
                            $userId,
                            'exam_closing_soon',
                            'ชุดข้อสอบใกล้ปิดรับคำตอบ: ' . $examLabel,
                            "เหลือเวลาอีกประมาณ {$mins} นาทีก่อนปิดสอบ (" . date('H:i', $closeTs) . ' น.)',
                            '/student/exams',
                            'exams',
                            $eid
                        );
                    }
                }

                // หากชุดสอบปิดเวลาแล้วและตั้งค่า show_answer = after_close ให้แจ้งเตือนผลสอบ
                if ($submitted && (string)$se['show_answer'] === 'after_close' && $closeTs <= $nowTs) {
                    $stmtAtt = $this->db->prepare("
                        SELECT id_attempts
                        FROM attempts
                        WHERE exams_id = :eid
                          AND users_id = :uid
                          AND status IN ('submitted', 'auto_submitted')
                        ORDER BY id_attempts DESC
                        LIMIT 1
                    ");
                    $stmtAtt->execute([':eid' => $eid, ':uid' => $userId]);
                    $attId = (int)$stmtAtt->fetchColumn();
                    if ($attId > 0) {
                        $this->notifyResultsAnnouncedForAttempt($attId);
                    }
                }
            }
        } catch (Throwable $e) {
            error_log('[NotificationModel::syncTimeBasedNotificationsForUser] ' . $e->getMessage());
        }
    }

    /**
     * 1.5 ปิดแจ้งเตือนอัตโนมัติเมื่อเรื่องนั้นจัดการแล้ว
     */
    public function resolveNotificationsByReference(string $refTable, int $refId, ?string $type = null): void
    {
        if ($refTable === '' || $refId <= 0) {
            return;
        }

        try {
            $sql = "
                UPDATE notifications
                SET is_read = 1,
                    read_at = NOW()
                WHERE ref_table = :ref_table
                  AND ref_id = :ref_id
                  AND is_read = 0
            ";
            $params = [
                ':ref_table' => $refTable,
                ':ref_id'    => $refId,
            ];

            if ($type !== null && $type !== '') {
                $sql .= " AND type = :type";
                $params[':type'] = $type;
            }

            $this->db->prepare($sql)->execute($params);
        } catch (Throwable $e) {
            error_log('[NotificationModel::resolveNotificationsByReference] ' . $e->getMessage());
        }
    }

    public function resolveGraderExamNotification(int $graderUserId, int $examId): void
    {
        if ($graderUserId <= 0 || $examId <= 0) {
            return;
        }

        try {
            $stmtLeft = $this->db->prepare("
                SELECT COUNT(*)
                FROM grading_assignments
                WHERE grader_id = :gid
                  AND exams_id = :eid
                  AND status IN ('assigned', 'in_progress')
            ");
            $stmtLeft->execute([':gid' => $graderUserId, ':eid' => $examId]);
            if ((int)$stmtLeft->fetchColumn() === 0) {
                $this->db->prepare("
                    UPDATE notifications
                    SET is_read = 1,
                        read_at = NOW()
                    WHERE users_id = :uid
                      AND type = 'grading_assigned'
                      AND ref_table = 'exams'
                      AND ref_id = :eid
                      AND is_read = 0
                ")->execute([
                    ':uid' => $graderUserId,
                    ':eid' => $examId,
                ]);
            }

            // หากทั้งชุดสอบไม่มีข้ออัตนัยรอตรวจเหลืออยู่แล้ว ให้เคลียร์แจ้งเตือน new_submission ของชุดสอบนี้ด้วย
            $stmtExamPending = $this->db->prepare("
                SELECT COUNT(*)
                FROM attempt_answers aa
                JOIN attempts a ON a.id_attempts = aa.attempts_id
                JOIN exam_questions eq ON eq.id_exam_questions = aa.exam_question_id
                JOIN questions q ON q.id_questions = eq.questions_id
                WHERE aa.exams_id = :eid
                  AND a.status IN ('submitted', 'auto_submitted')
                  AND q.type IN ('short_answer', 'essay', 'matching')
                  AND aa.score IS NULL
                  AND TRIM(COALESCE(aa.answer_text, '')) <> ''
            ");
            $stmtExamPending->execute([':eid' => $examId]);
            if ((int)$stmtExamPending->fetchColumn() === 0) {
                $this->resolveNotificationsByReference('exams', $examId, 'new_submission');
            }
        } catch (Throwable $e) {
            error_log('[NotificationModel::resolveGraderExamNotification] ' . $e->getMessage());
        }
    }

    private function formatExamLabel(int $examId): string
    {
        $stmt = $this->db->prepare("
            SELECT e.title, c.code AS course_code
            FROM exams e
            LEFT JOIN courses c ON c.id_courses = e.courses_id
            WHERE e.id_exams = :eid
            LIMIT 1
        ");
        $stmt->execute([':eid' => $examId]);
        $row = $stmt->fetch();
        if (!$row) {
            return 'ชุดข้อสอบ';
        }
        $code = trim((string)($row['course_code'] ?? ''));
        return $code !== '' ? "[{$code}] {$row['title']}" : (string)$row['title'];
    }

    private function formatStudentLabel(int $userId): string
    {
        $stmt = $this->db->prepare("
            SELECT student_code, display_name
            FROM users
            WHERE id_users = :uid
            LIMIT 1
        ");
        $stmt->execute([':uid' => $userId]);
        $row = $stmt->fetch();
        if (!$row) {
            return 'นิสิต';
        }
        $code = trim((string)($row['student_code'] ?? ''));
        $name = trim((string)($row['display_name'] ?? ''));
        if ($code !== '' && $name !== '') {
            return "{$code} ({$name})";
        }
        return $code !== '' ? $code : ($name !== '' ? $name : 'นิสิต');
    }

    /**
     * @return array<int, int>
     */
    private function getSectionStaffUserIds(int $sectionId): array
    {
        $stmt = $this->db->prepare("
            SELECT DISTINCT ss.user_id
            FROM section_staff ss
            JOIN users u ON u.id_users = ss.user_id
            WHERE ss.section_id = :sid
              AND u.active = 1
              AND u.deleted_at IS NULL
        ");
        $stmt->execute([':sid' => $sectionId]);
        return array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
    }

    private function isStudentUser(int $userId): bool
    {
        $stmt = $this->db->prepare("
            SELECT 1
            FROM user_roles ur
            JOIN roles r ON r.id_roles = ur.roles_id
            WHERE ur.users_id = :uid
              AND r.name = 'student'
            LIMIT 1
        ");
        $stmt->execute([':uid' => $userId]);
        return (bool)$stmt->fetchColumn();
    }

    private function findUnreadNotificationId(int $userId, string $type, string $refTable, int $refId): ?int
    {
        $stmt = $this->db->prepare("
            SELECT id_notifications
            FROM notifications
            WHERE users_id = :uid
              AND type = :type
              AND ref_table = :ref_table
              AND ref_id = :ref_id
              AND is_read = 0
            ORDER BY id_notifications DESC
            LIMIT 1
        ");
        $stmt->execute([
            ':uid'       => $userId,
            ':type'      => $type,
            ':ref_table' => $refTable,
            ':ref_id'    => $refId,
        ]);
        $val = $stmt->fetchColumn();
        return $val !== false ? (int)$val : null;
    }

    private function hasAnyNotification(int $userId, string $type, string $refTable, int $refId): bool
    {
        $stmt = $this->db->prepare("
            SELECT 1
            FROM notifications
            WHERE users_id = :uid
              AND type = :type
              AND ref_table = :ref_table
              AND ref_id = :ref_id
            LIMIT 1
        ");
        $stmt->execute([
            ':uid'       => $userId,
            ':type'      => $type,
            ':ref_table' => $refTable,
            ':ref_id'    => $refId,
        ]);
        return (bool)$stmt->fetchColumn();
    }

    private function upsertUnreadNotification(
        int $userId,
        string $type,
        string $title,
        string $message,
        ?string $targetUrl,
        string $refTable,
        int $refId
    ): void {
        $existingId = $this->findUnreadNotificationId($userId, $type, $refTable, $refId);
        if ($existingId !== null) {
            $this->db->prepare("
                UPDATE notifications
                SET title = :title,
                    message = :message,
                    target_url = :url,
                    created_at = NOW()
                WHERE id_notifications = :nid
            ")->execute([
                ':title'   => mb_substr($title, 0, 200),
                ':message' => mb_substr($message, 0, 500),
                ':url'     => $targetUrl,
                ':nid'     => $existingId,
            ]);
            return;
        }

        $this->insertNotification($userId, $type, $title, $message, $targetUrl, $refTable, $refId);
    }

    private function insertNotification(
        int $userId,
        string $type,
        string $title,
        string $message,
        ?string $targetUrl,
        ?string $refTable,
        ?int $refId
    ): void {
        $this->db->prepare("
            INSERT INTO notifications (
                users_id, type, title, message, target_url, ref_table, ref_id, is_read, created_at
            ) VALUES (
                :uid, :type, :title, :message, :url, :ref_table, :ref_id, 0, NOW()
            )
        ")->execute([
            ':uid'       => $userId,
            ':type'      => $type,
            ':title'     => mb_substr($title, 0, 200),
            ':message'   => mb_substr($message, 0, 500),
            ':url'       => $targetUrl,
            ':ref_table' => $refTable,
            ':ref_id'    => $refId,
        ]);
    }
}
