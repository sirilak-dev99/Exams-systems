<?php

declare(strict_types=1);

final class AdminStudentModel
{
    private PDO $db;

    public const ALLOWED_ENROLLMENT_STATUSES = [
        'studying',
        'suspended',
        'resigned',
        'graduated',
        'dismissed',
    ];

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    /**
     * GET /api/admin/students
     * รายชื่อนิสิตพร้อมข้อมูลหลักสูตร ชั้นปี และสถานะการศึกษาล่าสุด
     */
    public function listStudents(
        ?string $search = null,
        ?int $programVersionId = null,
        ?int $yearLevel = null,
        ?string $status = null,
        int $limit = 50,
        int $offset = 0
    ): array {
        $safeLimit  = max(1, min(200, $limit));
        $safeOffset = max(0, $offset);

        $sql = "
            SELECT
                u.id_users,
                u.email,
                u.student_code,
                u.display_name,
                u.active,
                spe.id_enrollments,
                spe.program_versions_id,
                spe.admission_year,
                spe.current_year_level,
                spe.status AS enrollment_status,
                spe.started_at,
                spe.graduated_at,
                pv.version_no,
                p.id_programs,
                p.code AS program_code,
                p.name AS program_name
                p.name AS program_name,
                (
                    SELECT COUNT(*)
                    FROM course_members cm
                    WHERE cm.user_id = u.id_users
                        AND cm.enrollment_status = 'enrolled'
                ) AS course_count
            FROM users u
            JOIN user_roles ur ON ur.users_id = u.id_users
            JOIN roles r ON r.id_roles = ur.roles_id AND r.name = 'student'
            LEFT JOIN student_program_enrollments spe ON spe.id_enrollments = (
                SELECT spe2.id_enrollments
                FROM student_program_enrollments spe2
                WHERE spe2.users_id = u.id_users
                ORDER BY FIELD(spe2.status, 'studying', 'suspended', 'graduated', 'resigned', 'dismissed'),
                            spe2.id_enrollments DESC
                LIMIT 1
            )
            LEFT JOIN program_versions pv ON pv.id_program_versions = spe.program_versions_id
            LEFT JOIN programs p ON p.id_programs = pv.programs_id
            WHERE u.deleted_at IS NULL
        ";

        $params = [];

        if ($search !== null && $search !== '') {
            $sql .= " AND (u.email LIKE :q_email OR u.student_code LIKE :q_code OR u.display_name LIKE :q_name)";
            $like = '%' . $search . '%';
            $params[':q_email'] = $like;
            $params[':q_code']  = $like;
            $params[':q_name']  = $like;
        }

        if ($programVersionId !== null) {
            $sql .= " AND spe.program_versions_id = :pv_id";
            $params[':pv_id'] = $programVersionId;
        }

        if ($yearLevel !== null) {
            $sql .= " AND spe.current_year_level = :year_level";
            $params[':year_level'] = $yearLevel;
        }

        if ($status !== null && $status !== '') {
            $sql .= " AND spe.status = :enr_status";
            $params[':enr_status'] = $status;
        }

        $sql .= " ORDER BY u.student_code ASC, u.id_users DESC LIMIT {$safeLimit} OFFSET {$safeOffset}";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        $result = [];
        foreach ($stmt->fetchAll() as $r) {
            $result[] = [
                'id_users'            => (int)$r['id_users'],
                'email'               => $r['email'],
                'student_code'        => $r['student_code'],
                'display_name'        => $r['display_name'],
                'active'              => (int)$r['active'] === 1,
                'course_count'        => (int)($r['course_count'] ?? 0),
                'enrollment'          => $r['id_enrollments'] !== null ? [
                    'id_enrollments'      => (int)$r['id_enrollments'],
                    'id_programs'         => (int)$r['id_programs'],
                    'program_code'        => $r['program_code'],
                    'program_name'        => $r['program_name'],
                    'program_versions_id' => (int)$r['program_versions_id'],
                    'version_no'          => (int)$r['version_no'],
                    'admission_year'      => (int)$r['admission_year'],
                    'current_year_level'  => (int)$r['current_year_level'],
                    'status'              => $r['enrollment_status'],
                    'started_at'          => $r['started_at'],
                    'graduated_at'        => $r['graduated_at'],
                ] : null,
            ];
        }

        return $result;
    }

    /**
     * GET /api/admin/students/{id}
     * ข้อมูลนิสิต รายการลงทะเบียนหลักสูตรทั้งหมด และประวัติการปรับชั้นปี
     */
    public function findStudentDetail(int $userId): ?array
    {
        $stmtUser = $this->db->prepare("
            SELECT id_users, email, student_code, display_name, active, created_at
            FROM users
            WHERE id_users = :uid
                AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmtUser->execute([':uid' => $userId]);
        $user = $stmtUser->fetch();

        if (!$user) {
            return null;
        }

        $stmtEnroll = $this->db->prepare("
            SELECT
                spe.id_enrollments,
                spe.program_versions_id,
                spe.admission_year,
                spe.current_year_level,
                spe.status,
                spe.started_at,
                spe.graduated_at,
                pv.version_no,
                p.id_programs,
                p.code AS program_code,
                p.name AS program_name
            FROM student_program_enrollments spe
            JOIN program_versions pv ON pv.id_program_versions = spe.program_versions_id
            JOIN programs p ON p.id_programs = pv.programs_id
            WHERE spe.users_id = :uid
            ORDER BY FIELD(spe.status, 'studying', 'suspended', 'graduated', 'resigned', 'dismissed'),
                        spe.id_enrollments DESC
        ");
        $stmtEnroll->execute([':uid' => $userId]);
        $enrollRows = $stmtEnroll->fetchAll();

        $enrollments = [];
        $enrollmentIds = [];
        foreach ($enrollRows as $e) {
            $eid = (int)$e['id_enrollments'];
            $enrollmentIds[] = $eid;
            $enrollments[] = [
                'id_enrollments'      => $eid,
                'id_programs'         => (int)$e['id_programs'],
                'program_code'        => $e['program_code'],
                'program_name'        => $e['program_name'],
                'program_versions_id' => (int)$e['program_versions_id'],
                'version_no'          => (int)$e['version_no'],
                'admission_year'      => (int)$e['admission_year'],
                'current_year_level'  => (int)$e['current_year_level'],
                'status'              => $e['status'],
                'started_at'          => $e['started_at'],
                'graduated_at'        => $e['graduated_at'],
            ];
        }

        $histories = [];
        if ($enrollmentIds !== []) {
            $ph = implode(',', array_fill(0, count($enrollmentIds), '?'));
            $stmtHist = $this->db->prepare("
                SELECT
                    h.id_student_year_level_histories,
                    h.enrollments_id,
                    h.promotion_batch_id,
                    h.academic_terms_id,
                    h.from_year_level,
                    h.to_year_level,
                    h.source,
                    h.reason,
                    h.changed_at,
                    u.display_name AS changed_by_name,
                    at.academic_year,
                    at.term_no
                FROM student_year_level_histories h
                LEFT JOIN users u ON u.id_users = h.changed_by
                LEFT JOIN academic_terms at ON at.id_academic_terms = h.academic_terms_id
                WHERE h.enrollments_id IN ({$ph})
                ORDER BY h.changed_at DESC, h.id_student_year_level_histories DESC
            ");
            $stmtHist->execute($enrollmentIds);
            foreach ($stmtHist->fetchAll() as $h) {
                $histories[] = [
                    'id_student_year_level_histories' => (int)$h['id_student_year_level_histories'],
                    'enrollments_id'                  => (int)$h['enrollments_id'],
                    'promotion_batch_id'              => $h['promotion_batch_id'] !== null ? (int)$h['promotion_batch_id'] : null,
                    'academic_terms_id'               => (int)$h['academic_terms_id'],
                    'term_label'                      => $h['term_no'] !== null ? ($h['term_no'] . '/' . $h['academic_year']) : null,
                    'from_year_level'                 => (int)$h['from_year_level'],
                    'to_year_level'                   => (int)$h['to_year_level'],
                    'source'                          => $h['source'] ?? 'manual',
                    'reason'                          => $h['reason'],
                    'changed_by_name'                 => $h['changed_by_name'],
                    'changed_at'                      => $h['changed_at'],
                ];
            }
        }
        $stmtCourses = $this->db->prepare("
            SELECT
                cm.id_course_members,
                cm.course_offerings_id,
                cm.section_id,
                cm.enrollment_status,
                cm.result,
                cm.result_calculated_at,
                cm.enrolled_at,
                cm.dropped_at,
                s.section_no,
                c.id_courses,
                c.code AS course_code,
                c.name AS course_name,
                at.id_academic_terms,
                at.academic_year,
                at.term_no
            FROM course_members cm
            JOIN sections s ON s.id_sections = cm.section_id
            JOIN course_offerings co ON co.id_course_offerings = cm.course_offerings_id
            JOIN courses c ON c.id_courses = co.courses_id
            JOIN academic_terms at ON at.id_academic_terms = co.academic_terms_id
            WHERE cm.user_id = :uid
            ORDER BY at.academic_year DESC, at.term_no DESC, c.code ASC
        ");
        $stmtCourses->execute([':uid' => $userId]);

        $courses = [];
        foreach ($stmtCourses->fetchAll() as $c) {
            $courses[] = [
                'id_course_members'    => (int)$c['id_course_members'],
                'course_offerings_id'  => (int)$c['course_offerings_id'],
                'section_id'           => (int)$c['section_id'],
                'section_no'           => $c['section_no'],
                'id_courses'           => (int)$c['id_courses'],
                'course_code'          => $c['course_code'],
                'course_name'          => $c['course_name'],
                'academic_terms_id'    => (int)$c['id_academic_terms'],
                'term_label'           => $c['term_no'] . '/' . $c['academic_year'],
                'enrollment_status'    => $c['enrollment_status'],
                'result'               => $c['result'] ?? 'pending',
                'result_calculated_at' => $c['result_calculated_at'],
                'enrolled_at'          => $c['enrolled_at'],
                'dropped_at'           => $c['dropped_at'],
            ];
        }

        return [
            'student' => [
                'id_users'     => (int)$user['id_users'],
                'email'        => $user['email'],
                'student_code' => $user['student_code'],
                'display_name' => $user['display_name'],
                'active'       => (int)$user['active'] === 1,
                'created_at'   => $user['created_at'],
            ],
            'enrollments'          => $enrollments,
            'year_level_histories' => $histories,
            'courses' => $courses,
        ];
    }

    /**
     * POST /api/admin/students/{id}/enrollments
     * ลงทะเบียนนิสิตเข้าสู่รุ่นหลักสูตร
     */
    public function createEnrollment(int $userId, array $data): array
    {
        $this->db->beginTransaction();
        try {
            $stmtUser = $this->db->prepare("
                SELECT id_users
                FROM users
                WHERE id_users = :uid
                    AND deleted_at IS NULL
                LIMIT 1
                FOR UPDATE
            ");
            $stmtUser->execute([':uid' => $userId]);
            if (!$stmtUser->fetchColumn()) {
                $this->db->rollBack();
                return ['error' => [404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลนิสิตที่ระบุ']];
            }

            if (!$this->programVersionExists((int)$data['program_versions_id'])) {
                $this->db->rollBack();
                return ['error' => [404, 'PROGRAM_VERSION_NOT_FOUND', 'ไม่พบข้อมูลรุ่นหลักสูตรที่ระบุ']];
            }

            // ป้องกันการสร้างสถานะ studying ซ้ำในรุ่นหลักสูตรเดียวกัน
            if ($data['status'] === 'studying') {
                $stmtDup = $this->db->prepare("
                    SELECT id_enrollments
                    FROM student_program_enrollments
                    WHERE users_id = :uid
                        AND program_versions_id = :pv_id
                        AND status = 'studying'
                    LIMIT 1
                ");
                $stmtDup->execute([
                    ':uid'   => $userId,
                    ':pv_id' => $data['program_versions_id'],
                ]);
                if ($stmtDup->fetchColumn()) {
                    $this->db->rollBack();
                    return ['error' => [409, 'DUPLICATE_ACTIVE_ENROLLMENT', 'นิสิตมีสถานะกำลังศึกษาในรุ่นหลักสูตรนี้อยู่แล้ว']];
                }
            }

            $stmtIns = $this->db->prepare("
                INSERT INTO student_program_enrollments (
                    users_id, program_versions_id, admission_year,
                    current_year_level, status, started_at, graduated_at
                ) VALUES (
                    :uid, :pv_id, :adm_year,
                    :year_level, :status, :started_at, :graduated_at
                )
            ");
            $stmtIns->execute([
                ':uid'          => $userId,
                ':pv_id'        => $data['program_versions_id'],
                ':adm_year'     => $data['admission_year'],
                ':year_level'   => $data['current_year_level'],
                ':status'       => $data['status'],
                ':started_at'   => $data['started_at'],
                ':graduated_at' => $data['graduated_at'],
            ]);

            $enrollmentId = (int)$this->db->lastInsertId();
            $this->db->commit();

            return ['data' => ['enrollment' => $this->findEnrollmentById($enrollmentId)]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * POST /api/admin/enrollments/{id}
     * แก้ไขข้อมูลการลงทะเบียนหลักสูตร และปรับชั้นปีรายบุคคล (พร้อมบันทึกประวัติลง student_year_level_histories)
     */
    public function updateEnrollment(int $enrollmentId, array $data, int $actorUserId): array
    {
        $this->db->beginTransaction();
        try {
            $stmtLock = $this->db->prepare("
                SELECT *
                FROM student_program_enrollments
                WHERE id_enrollments = :eid
                LIMIT 1
                FOR UPDATE
            ");
            $stmtLock->execute([':eid' => $enrollmentId]);
            $existing = $stmtLock->fetch();

            if (!$existing) {
                $this->db->rollBack();
                return ['error' => [404, 'ENROLLMENT_NOT_FOUND', 'ไม่พบข้อมูลการลงทะเบียนหลักสูตรที่ระบุ']];
            }

            $oldYearLevel = (int)$existing['current_year_level'];
            $newYearLevel = $data['current_year_level'] ?? $oldYearLevel;
            $newStatus    = $data['status'] ?? $existing['status'];
            $newAdmYear   = $data['admission_year'] ?? (int)$existing['admission_year'];
            $newStartedAt = $data['started_at'] ?? $existing['started_at'];
            $newGradAt    = array_key_exists('graduated_at', $data) ? $data['graduated_at'] : $existing['graduated_at'];

            if ($newGradAt !== null && $newGradAt < $newStartedAt) {
                $this->db->rollBack();
                return ['error' => [422, 'INVALID_DATES', 'graduated_at ต้องมากกว่าหรือเท่ากับ started_at']];
            }

            $yearChanged = ($newYearLevel !== $oldYearLevel);
            if ($yearChanged) {
                $termId = $data['academic_terms_id'] ?? null;
                if ($termId === null || !$this->academicTermExists((int)$termId)) {
                    $this->db->rollBack();
                    return ['error' => [422, 'ACADEMIC_TERM_REQUIRED', 'กรุณาระบุ academic_terms_id ที่ถูกต้องเมื่อมีการเปลี่ยนชั้นปี']];
                }
            }

            // 1) อัปเดตข้อมูลหลักสูตร/ชั้นปีลง student_program_enrollments ก่อน
            $this->db->prepare("
                UPDATE student_program_enrollments
                SET admission_year = :adm_year,
                    current_year_level = :year_level,
                    status = :status,
                    started_at = :started_at,
                    graduated_at = :graduated_at
                WHERE id_enrollments = :eid
            ")->execute([
                ':adm_year'     => $newAdmYear,
                ':year_level'   => $newYearLevel,
                ':status'       => $newStatus,
                ':started_at'   => $newStartedAt,
                ':graduated_at' => $newGradAt,
                ':eid'          => $enrollmentId,
            ]);

            // 2) ถ้ามีการเปลี่ยนชั้นปี ค่อยบันทึกประวัติลง student_year_level_histories (ระบุ source = 'manual')
            if ($yearChanged) {
                $this->db->prepare("
                    INSERT INTO student_year_level_histories (
                        enrollments_id, promotion_batch_id, academic_terms_id,
                        from_year_level, to_year_level, changed_by, reason, source, changed_at
                    ) VALUES (
                        :eid, NULL, :term_id,
                        :from_yl, :to_yl, :changed_by, :reason, 'manual', NOW()
                    )
                ")->execute([
                    ':eid'        => $enrollmentId,
                    ':term_id'    => (int)$data['academic_terms_id'],
                    ':from_yl'    => $oldYearLevel,
                    ':to_yl'      => $newYearLevel,
                    ':changed_by' => $actorUserId,
                    ':reason'     => $data['reason'] ?? 'ปรับชั้นปีรายบุคคลโดยผู้ดูแลระบบ',
                ]);
            }

            $this->db->commit();

            return ['data' => ['enrollment' => $this->findEnrollmentById($enrollmentId)]];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * POST /api/admin/students/promote
     * เลื่อนชั้นปียกกลุ่มตามรุ่นหลักสูตรและภาคเรียน (บันทึก student_promotion_batches + student_year_level_histories)
     */
    public function promoteBatch(
        int $programVersionId,
        int $academicTermId,
        int $fromYearLevel,
        int $toYearLevel,
        ?string $note,
        ?array $enrollmentIds,
        int $actorUserId
    ): array {
        $this->db->beginTransaction();
        try {
            $durationYears = $this->findProgramDurationYears($programVersionId);
            if ($durationYears === null) {
                $this->db->rollBack();
                return ['error' => [404, 'PROGRAM_VERSION_NOT_FOUND', 'ไม่พบข้อมูลรุ่นหลักสูตรที่ระบุ']];
            }

            if ($toYearLevel > $durationYears) {
                $this->db->rollBack();
                return [
                    'error' => [
                        422,
                        'EXCEEDS_PROGRAM_DURATION',
                        "ไม่สามารถเลื่อนเป็นชั้นปีที่ {$toYearLevel} ได้ เนื่องจากหลักสูตรนี้มีระยะเวลาศึกษา {$durationYears} ปี",
                    ],
                ];
            }

            if (!$this->academicTermExists($academicTermId)) {
                $this->db->rollBack();
                return ['error' => [404, 'ACADEMIC_TERM_NOT_FOUND', 'ไม่พบข้อมูลภาคเรียนที่ระบุ']];
            }

            // ล็อกแถวนิสิตที่เข้าเงื่อนไขทั้งหมดด้วย FOR UPDATE
            $sqlTargets = "
                SELECT id_enrollments, users_id
                FROM student_program_enrollments
                WHERE program_versions_id = ?
                    AND current_year_level = ?
                    AND status = 'studying'
            ";
            $params = [$programVersionId, $fromYearLevel];

            if ($enrollmentIds !== null && $enrollmentIds !== []) {
                $ph = implode(',', array_fill(0, count($enrollmentIds), '?'));
                $sqlTargets .= " AND id_enrollments IN ({$ph})";
                $params = array_merge($params, array_values(array_unique($enrollmentIds)));
            }

            $sqlTargets .= " ORDER BY id_enrollments ASC FOR UPDATE";

            $stmtTargets = $this->db->prepare($sqlTargets);
            $stmtTargets->execute($params);
            $targets = $stmtTargets->fetchAll();

            if ($targets === []) {
                $this->db->rollBack();
                return [
                    'error' => [
                        422,
                        'NO_ELIGIBLE_STUDENTS',
                        'ไม่พบนิสิตสถานะกำลังศึกษาในรุ่นหลักสูตรและชั้นปีที่ระบุสำหรับการเลื่อนชั้นปี',
                    ],
                ];
            }

            $affectedCount = count($targets);

            $stmtBatch = $this->db->prepare("
                INSERT INTO student_promotion_batches (
                    program_versions_id, academic_terms_id,
                    from_year_level, to_year_level,
                    affected_count, note, promoted_by, promoted_at
                ) VALUES (
                    :pv_id, :term_id,
                    :from_yl, :to_yl,
                    :affected, :note, :promoted_by, NOW()
                )
            ");
            $stmtBatch->execute([
                ':pv_id'       => $programVersionId,
                ':term_id'     => $academicTermId,
                ':from_yl'     => $fromYearLevel,
                ':to_yl'       => $toYearLevel,
                ':affected'    => $affectedCount,
                ':note'        => $note,
                ':promoted_by' => $actorUserId,
            ]);
            $batchId = (int)$this->db->lastInsertId();

            $stmtUpd = $this->db->prepare("
                UPDATE student_program_enrollments
                SET current_year_level = :to_yl
                WHERE id_enrollments = :eid
            ");

            $stmtHist = $this->db->prepare("
                INSERT INTO student_year_level_histories (
                    enrollments_id, promotion_batch_id, academic_terms_id,
                    from_year_level, to_year_level, changed_by, reason, source, changed_at
                ) VALUES (
                    :eid, :batch_id, :term_id,
                    :from_yl, :to_yl, :changed_by, :reason, 'manual', NOW()
                )
            ");

            $reasonText = $note !== null && $note !== '' ? $note : 'เลื่อนชั้นปีแบบกลุ่ม';
            $promotedEnrollmentIds = [];

            foreach ($targets as $t) {
                $eid = (int)$t['id_enrollments'];
                $promotedEnrollmentIds[] = $eid;

                $stmtUpd->execute([
                    ':to_yl' => $toYearLevel,
                    ':eid'   => $eid,
                ]);

                $stmtHist->execute([
                    ':eid'        => $eid,
                    ':batch_id'   => $batchId,
                    ':term_id'    => $academicTermId,
                    ':from_yl'    => $fromYearLevel,
                    ':to_yl'      => $toYearLevel,
                    ':changed_by' => $actorUserId,
                    ':reason'     => $reasonText,
                ]);
            }

            $this->db->commit();

            return [
                'data' => [
                    'batch'                  => $this->findPromotionBatchById($batchId),
                    'promoted_enrollment_ids' => $promotedEnrollmentIds,
                ],
            ];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /**
     * GET /api/admin/students/promotion-batches
     * ประวัติการเลื่อนชั้นปีแบบกลุ่มทั้งหมด
     */
    public function listPromotionBatches(int $limit = 30): array
    {
        $safeLimit = max(1, min(100, $limit));

        $stmt = $this->db->prepare("
            SELECT
                b.id_student_promotion_batches,
                b.program_versions_id,
                b.academic_terms_id,
                b.from_year_level,
                b.to_year_level,
                b.affected_count,
                b.note,
                b.promoted_by,
                b.promoted_at,
                u.display_name AS promoted_by_name,
                p.code AS program_code,
                p.name AS program_name,
                pv.version_no,
                at.academic_year,
                at.term_no
            FROM student_promotion_batches b
            LEFT JOIN users u ON u.id_users = b.promoted_by
            JOIN program_versions pv ON pv.id_program_versions = b.program_versions_id
            JOIN programs p ON p.id_programs = pv.programs_id
            JOIN academic_terms at ON at.id_academic_terms = b.academic_terms_id
            ORDER BY b.promoted_at DESC, b.id_student_promotion_batches DESC
            LIMIT {$safeLimit}
        ");
        $stmt->execute();

        $result = [];
        foreach ($stmt->fetchAll() as $b) {
            $result[] = [
                'id_student_promotion_batches' => (int)$b['id_student_promotion_batches'],
                'program_versions_id'          => (int)$b['program_versions_id'],
                'program_code'                 => $b['program_code'],
                'program_name'                 => $b['program_name'],
                'version_no'                   => (int)$b['version_no'],
                'academic_terms_id'            => (int)$b['academic_terms_id'],
                'term_label'                   => $b['term_no'] . '/' . $b['academic_year'],
                'from_year_level'              => (int)$b['from_year_level'],
                'to_year_level'                => (int)$b['to_year_level'],
                'affected_count'               => (int)$b['affected_count'],
                'note'                         => $b['note'],
                'promoted_by'                  => (int)$b['promoted_by'],
                'promoted_by_name'             => $b['promoted_by_name'],
                'promoted_at'                  => $b['promoted_at'],
            ];
        }

        return $result;
    }

    public function findEnrollmentById(int $enrollmentId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT
                spe.id_enrollments,
                spe.users_id,
                spe.program_versions_id,
                spe.admission_year,
                spe.current_year_level,
                spe.status,
                spe.started_at,
                spe.graduated_at,
                pv.version_no,
                p.id_programs,
                p.code AS program_code,
                p.name AS program_name
            FROM student_program_enrollments spe
            JOIN program_versions pv ON pv.id_program_versions = spe.program_versions_id
            JOIN programs p ON p.id_programs = pv.programs_id
            WHERE spe.id_enrollments = :eid
            LIMIT 1
        ");
        $stmt->execute([':eid' => $enrollmentId]);
        $e = $stmt->fetch();

        if (!$e) {
            return null;
        }

        return [
            'id_enrollments'      => (int)$e['id_enrollments'],
            'users_id'            => (int)$e['users_id'],
            'id_programs'         => (int)$e['id_programs'],
            'program_code'        => $e['program_code'],
            'program_name'        => $e['program_name'],
            'program_versions_id' => (int)$e['program_versions_id'],
            'version_no'          => (int)$e['version_no'],
            'admission_year'      => (int)$e['admission_year'],
            'current_year_level'  => (int)$e['current_year_level'],
            'status'              => $e['status'],
            'started_at'          => $e['started_at'],
            'graduated_at'        => $e['graduated_at'],
        ];
    }

    private function findPromotionBatchById(int $batchId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT
                b.*,
                u.display_name AS promoted_by_name,
                p.code AS program_code,
                pv.version_no,
                at.academic_year,
                at.term_no
            FROM student_promotion_batches b
            LEFT JOIN users u ON u.id_users = b.promoted_by
            JOIN program_versions pv ON pv.id_program_versions = b.program_versions_id
            JOIN programs p ON p.id_programs = pv.programs_id
            JOIN academic_terms at ON at.id_academic_terms = b.academic_terms_id
            WHERE b.id_student_promotion_batches = :bid
            LIMIT 1
        ");
        $stmt->execute([':bid' => $batchId]);
        $b = $stmt->fetch();

        if (!$b) {
            return null;
        }

        return [
            'id_student_promotion_batches' => (int)$b['id_student_promotion_batches'],
            'program_versions_id'          => (int)$b['program_versions_id'],
            'program_code'                 => $b['program_code'],
            'version_no'                   => (int)$b['version_no'],
            'academic_terms_id'            => (int)$b['academic_terms_id'],
            'term_label'                   => $b['term_no'] . '/' . $b['academic_year'],
            'from_year_level'              => (int)$b['from_year_level'],
            'to_year_level'                => (int)$b['to_year_level'],
            'affected_count'               => (int)$b['affected_count'],
            'note'                         => $b['note'],
            'promoted_by'                  => (int)$b['promoted_by'],
            'promoted_by_name'             => $b['promoted_by_name'],
            'promoted_at'                  => $b['promoted_at'],
        ];
    }

    private function programVersionExists(int $pvId): bool
    {
        $stmt = $this->db->prepare("SELECT 1 FROM program_versions WHERE id_program_versions = :id LIMIT 1");
        $stmt->execute([':id' => $pvId]);
        return (bool)$stmt->fetchColumn();
    }

    private function academicTermExists(int $termId): bool
    {
        $stmt = $this->db->prepare("SELECT 1 FROM academic_terms WHERE id_academic_terms = :id LIMIT 1");
        $stmt->execute([':id' => $termId]);
        return (bool)$stmt->fetchColumn();
    }

    public function graduateBatch(
        int $academicTermId,
        string $graduatedDate,
        ?int $programVersionId,
        ?string $note,
        ?array $enrollmentIds,
        int $actorUserId
    ): array {
        $this->db->beginTransaction();
        try {
            if ($programVersionId !== null && !$this->programVersionExists($programVersionId)) {
                $this->db->rollBack();
                return ['error' => [404, 'PROGRAM_VERSION_NOT_FOUND', 'ไม่พบข้อมูลรุ่นหลักสูตรที่ระบุ']];
            }

            if (!$this->academicTermExists($academicTermId)) {
                $this->db->rollBack();
                return ['error' => [404, 'ACADEMIC_TERM_NOT_FOUND', 'ไม่พบข้อมูลภาคเรียนที่ระบุ']];
            }

            $sqlTargets = "
                SELECT id_enrollments, users_id, started_at
                FROM student_program_enrollments
                WHERE status = 'studying'
            ";
            $params = [];

            if ($programVersionId !== null) {
                $sqlTargets .= " AND program_versions_id = ?";
                $params[] = $programVersionId;
            }

            if ($enrollmentIds !== null && $enrollmentIds !== []) {
                $uniqueIds = array_values(array_unique($enrollmentIds));
                $ph = implode(',', array_fill(0, count($uniqueIds), '?'));
                $sqlTargets .= " AND id_enrollments IN ({$ph})";
                $params = array_merge($params, $uniqueIds);
            }

            $sqlTargets .= " ORDER BY id_enrollments ASC FOR UPDATE";

            $stmtTargets = $this->db->prepare($sqlTargets);
            $stmtTargets->execute($params);
            $targets = $stmtTargets->fetchAll();

            if ($targets === []) {
                $this->db->rollBack();
                return [
                    'error' => [
                        422,
                        'NO_ELIGIBLE_STUDENTS',
                        'ไม่พบนิสิตสถานะกำลังศึกษาที่ตรงตามเงื่อนไขสำหรับบันทึกจบการศึกษา',
                    ],
                ];
            }

            foreach ($targets as $t) {
                if (!empty($t['started_at']) && $graduatedDate < (string)$t['started_at']) {
                    $this->db->rollBack();
                    return [
                        'error' => [
                            422,
                            'INVALID_GRADUATED_DATE',
                            'graduated_date ต้องไม่น้อยกว่าวันที่เริ่มเข้าศึกษา (started_at) ของนิสิตในรายการ',
                        ],
                    ];
                }
            }

            $affectedCount = count($targets);

            $stmtBatch = $this->db->prepare("
                INSERT INTO student_graduation_batches (
                    program_versions_id, academic_terms_id,
                    graduated_date, affected_count, note,
                    graduated_by, graduated_at
                ) VALUES (
                    :pv_id, :term_id,
                    :grad_date, :affected, :note,
                    :graduated_by, NOW()
                )
            ");
            $stmtBatch->execute([
                ':pv_id'        => $programVersionId,
                ':term_id'      => $academicTermId,
                ':grad_date'    => $graduatedDate,
                ':affected'     => $affectedCount,
                ':note'         => $note,
                ':graduated_by' => $actorUserId,
            ]);
            $batchId = (int)$this->db->lastInsertId();

            $stmtUpd = $this->db->prepare("
                UPDATE student_program_enrollments
                SET status = 'graduated',
                    graduated_at = :grad_date,
                    graduation_batch_id = :batch_id
                WHERE id_enrollments = :eid
            ");

            $graduatedEnrollmentIds = [];
            foreach ($targets as $t) {
                $eid = (int)$t['id_enrollments'];
                $graduatedEnrollmentIds[] = $eid;
                $stmtUpd->execute([
                    ':grad_date' => $graduatedDate,
                    ':batch_id'  => $batchId,
                    ':eid'       => $eid,
                ]);
            }

            $this->db->commit();

            return [
                'data' => [
                    'batch'                    => $this->findGraduationBatchById($batchId),
                    'graduated_enrollment_ids' => $graduatedEnrollmentIds,
                ],
            ];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    public function listGraduationBatches(int $limit = 30): array
    {
        $safeLimit = max(1, min(100, $limit));

        $stmt = $this->db->prepare("
            SELECT
                b.id_student_graduation_batches,
                b.program_versions_id,
                b.academic_terms_id,
                b.graduated_date,
                b.affected_count,
                b.note,
                b.graduated_by,
                b.graduated_at,
                u.display_name AS graduated_by_name,
                p.code AS program_code,
                p.name AS program_name,
                pv.version_no,
                at.academic_year,
                at.term_no
            FROM student_graduation_batches b
            LEFT JOIN users u ON u.id_users = b.graduated_by
            LEFT JOIN program_versions pv ON pv.id_program_versions = b.program_versions_id
            LEFT JOIN programs p ON p.id_programs = pv.programs_id
            JOIN academic_terms at ON at.id_academic_terms = b.academic_terms_id
            ORDER BY b.graduated_at DESC, b.id_student_graduation_batches DESC
            LIMIT {$safeLimit}
        ");
        $stmt->execute();

        $result = [];
        foreach ($stmt->fetchAll() as $b) {
            $result[] = [
                'id_student_graduation_batches' => (int)$b['id_student_graduation_batches'],
                'program_versions_id'            => $b['program_versions_id'] !== null ? (int)$b['program_versions_id'] : null,
                'program_code'                   => $b['program_code'],
                'program_name'                   => $b['program_name'],
                'version_no'                     => $b['version_no'] !== null ? (int)$b['version_no'] : null,
                'academic_terms_id'              => (int)$b['academic_terms_id'],
                'term_label'                     => $b['term_no'] . '/' . $b['academic_year'],
                'graduated_date'                 => $b['graduated_date'],
                'affected_count'                 => (int)$b['affected_count'],
                'note'                           => $b['note'],
                'graduated_by'                   => (int)$b['graduated_by'],
                'graduated_by_name'              => $b['graduated_by_name'],
                'graduated_at'                   => $b['graduated_at'],
            ];
        }

        return $result;
    }

    private function findGraduationBatchById(int $batchId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT
                b.*,
                u.display_name AS graduated_by_name,
                p.code AS program_code,
                pv.version_no,
                at.academic_year,
                at.term_no
            FROM student_graduation_batches b
            LEFT JOIN users u ON u.id_users = b.graduated_by
            LEFT JOIN program_versions pv ON pv.id_program_versions = b.program_versions_id
            LEFT JOIN programs p ON p.id_programs = pv.programs_id
            JOIN academic_terms at ON at.id_academic_terms = b.academic_terms_id
            WHERE b.id_student_graduation_batches = :bid
            LIMIT 1
        ");
        $stmt->execute([':bid' => $batchId]);
        $b = $stmt->fetch();

        if (!$b) {
            return null;
        }

        return [
            'id_student_graduation_batches' => (int)$b['id_student_graduation_batches'],
            'program_versions_id'            => $b['program_versions_id'] !== null ? (int)$b['program_versions_id'] : null,
            'program_code'                   => $b['program_code'],
            'version_no'                     => $b['version_no'] !== null ? (int)$b['version_no'] : null,
            'academic_terms_id'              => (int)$b['academic_terms_id'],
            'term_label'                     => $b['term_no'] . '/' . $b['academic_year'],
            'graduated_date'                 => $b['graduated_date'],
            'affected_count'                 => (int)$b['affected_count'],
            'note'                           => $b['note'],
            'graduated_by'                   => (int)$b['graduated_by'],
            'graduated_by_name'              => $b['graduated_by_name'],
            'graduated_at'                   => $b['graduated_at'],
        ];
    }

    private function findProgramDurationYears(int $pvId): ?int
    {
        $stmt = $this->db->prepare("
            SELECT COALESCE(p.duration_years, 4) AS duration_years
            FROM program_versions pv
            JOIN programs p ON p.id_programs = pv.programs_id
            WHERE pv.id_program_versions = :id
            LIMIT 1
        ");
        $stmt->execute([':id' => $pvId]);
        $val = $stmt->fetchColumn();
        return $val !== false ? (int)$val : null;
    }
}