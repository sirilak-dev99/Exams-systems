<?php

declare(strict_types=1);

final class ProgramModel
{
    private PDO $db;

    public const ALLOWED_STATUSES = ['active', 'inactive', 'archived'];
    public const DEFAULT_DURATION_YEARS = 4;

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function getAll(array $filters = []): array
    {
        $sql = "
            SELECT
                p.id_programs,
                p.code,
                p.name,
                p.duration_years,
                p.status,
                COUNT(pv.id_program_versions) AS versions_count
            FROM programs p
            LEFT JOIN program_versions pv ON pv.programs_id = p.id_programs
            WHERE 1=1
        ";
        $params = [];

        if (!empty($filters['status']) && in_array($filters['status'], self::ALLOWED_STATUSES, true)) {
            $sql .= " AND p.status = :status";
            $params[':status'] = $filters['status'];
        }

        if (!empty($filters['q'])) {
            $kw = '%' . trim((string)$filters['q']) . '%';
            $sql .= " AND (p.code LIKE :q_code OR p.name LIKE :q_name)";
            $params[':q_code'] = $kw;
            $params[':q_name'] = $kw;
        }

        $sql .= " GROUP BY p.id_programs, p.code, p.name, p.duration_years, p.status ORDER BY p.id_programs ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        return $stmt->fetchAll();
    }

    public function findById(int $id): ?array
    {
        $sql = "
            SELECT id_programs, code, name, duration_years, status
            FROM programs
            WHERE id_programs = :id
            LIMIT 1
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    public function codeExists(string $code, ?int $excludeId = null): bool
    {
        if (trim($code) === '') {
            return false;
        }

        $sql = "SELECT 1 FROM programs WHERE code = :code";
        $params = [':code' => strtoupper(trim($code))];

        if ($excludeId !== null) {
            $sql .= " AND id_programs <> :exclude_id";
            $params[':exclude_id'] = $excludeId;
        }

        $sql .= " LIMIT 1";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        return (bool)$stmt->fetchColumn();
    }

    public function create(array $data): int
    {
        $durationYears = (isset($data['duration_years']) && $data['duration_years'] !== '')
            ? (int)$data['duration_years']
            : self::DEFAULT_DURATION_YEARS;

        $sql = "
            INSERT INTO programs (code, name, duration_years, status)
            VALUES (:code, :name, :duration_years, :status)
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            ':code' => (isset($data['code']) && trim((string)$data['code']) !== '') ? strtoupper(trim((string)$data['code'])) : null,
            ':name'           => $data['name'],
            ':duration_years' => $durationYears,
            ':status'         => $data['status'] ?? 'active',
        ]);

        return (int)$this->db->lastInsertId();
    }

    public function update(int $id, array $data): bool
    {
        $durationYears = (isset($data['duration_years']) && $data['duration_years'] !== '')
            ? (int)$data['duration_years']
            : self::DEFAULT_DURATION_YEARS;

        $sql = "
            UPDATE programs
            SET code = :code,
                name = :name,
                duration_years = :duration_years,
                status = :status
            WHERE id_programs = :id
        ";
        $stmt = $this->db->prepare($sql);

        return $stmt->execute([
            ':id'             => $id,
            ':code' => (isset($data['code']) && trim((string)$data['code']) !== '') ? strtoupper(trim((string)$data['code'])) : null,
            ':name'           => $data['name'],
            ':duration_years' => $durationYears,
            ':status'         => $data['status'],
        ]);
    }

    public function hasDependencies(int $programId): bool
    {
        $stmt = $this->db->prepare("SELECT 1 FROM program_versions WHERE programs_id = :id LIMIT 1");
        $stmt->execute([':id' => $programId]);

        return (bool)$stmt->fetchColumn();
    }

    public function delete(int $id): bool
    {
        $stmt = $this->db->prepare("DELETE FROM programs WHERE id_programs = :id");
        return $stmt->execute([':id' => $id]);
    }

    // --- ส่วนของรุ่นหลักสูตร (program_versions) ---

    public function getVersionsByProgramId(int $programId): array
    {
        $sql = "
            SELECT
                id_program_versions,
                programs_id,
                version_no,
                effective_from,
                effective_to,
                status,
                document_file_name,
                document_file_path,
                document_uploaded_at
            FROM program_versions
            WHERE programs_id = :program_id
            ORDER BY version_no DESC
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([':program_id' => $programId]);

        return $stmt->fetchAll();
    }

    public function versionNoExists(int $programId, int $versionNo, ?int $excludeVersionId = null): bool
    {
        $sql = "
            SELECT 1
            FROM program_versions
            WHERE programs_id = :program_id
              AND version_no = :version_no
        ";
        $params = [
            ':program_id' => $programId,
            ':version_no' => $versionNo,
        ];

        if ($excludeVersionId !== null) {
            $sql .= " AND id_program_versions <> :exclude_id";
            $params[':exclude_id'] = $excludeVersionId;
        }

        $sql .= " LIMIT 1";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        return (bool)$stmt->fetchColumn();
    }

    public function createVersion(int $programId, array $data): int
    {
        $sql = "
            INSERT INTO program_versions (
                programs_id,
                version_no,
                effective_from,
                effective_to,
                status
            ) VALUES (
                :programs_id,
                :version_no,
                :effective_from,
                :effective_to,
                :status
            )
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            ':programs_id'    => $programId,
            ':version_no'     => $data['version_no'],
            ':effective_from' => $data['effective_from'] ?: null,
            ':effective_to'   => $data['effective_to'] ?: null,
            ':status'         => $data['status'] ?? 'active',
        ]);

        return (int)$this->db->lastInsertId();
    }

    public function findVersionById(int $versionId): ?array
    {
        $stmt = $this->db->prepare("
            SELECT
                id_program_versions,
                programs_id,
                version_no,
                effective_from,
                effective_to,
                status,
                document_file_name,
                document_file_path,
                document_uploaded_at
            FROM program_versions
            WHERE id_program_versions = :id
            LIMIT 1
        ");
        $stmt->execute([':id' => $versionId]);
        $row = $stmt->fetch();

        return $row ?: null;
    }

    public function updateVersionDocument(int $versionId, ?string $fileName, ?string $filePath): bool
    {
        $stmt = $this->db->prepare("
            UPDATE program_versions
            SET document_file_name = :file_name,
                document_file_path = :file_path,
                document_uploaded_at = " . ($filePath !== null ? 'NOW()' : 'NULL') . "
            WHERE id_program_versions = :id
        ");

        return $stmt->execute([
            ':id'        => $versionId,
            ':file_name' => $fileName,
            ':file_path' => $filePath,
        ]);
    }

    /**
     * สร้างหลักสูตร + รุ่นหลักสูตร + ผูกรายวิชาทั้งหมดใน Transaction เดียว
     * รองรับทั้งส่ง courses_id ที่มีอยู่แล้ว หรือส่ง code + name + course_groups_id เพื่อสร้างวิชาใหม่
     */
    public function createProgramWithVersionAndCourses(
        array $programData,
        array $versionData,
        array $courses,
        int $actorUserId
    ): array {
        $this->db->beginTransaction();
        try {
            
            // 1) เช็ก code หลักสูตรซ้ำ
            if (!empty($programData['code']) && $this->codeExists($programData['code'])) {
                $this->db->rollBack();
                return ['error' => [409, 'DUPLICATE_CODE', 'รหัสหลักสูตรนี้มีอยู่ในระบบแล้ว']];
            }

            // 2) สร้าง programs
            $programId = $this->create($programData);

            // 3) สร้าง program_versions
            $versionId = $this->createVersion($programId, $versionData);

            // 4) เตรียม statement สำหรับ courses และ program_version_courses
            $stmtFindCourseById = $this->db->prepare("
                SELECT id_courses FROM courses WHERE id_courses = :id AND deleted_at IS NULL LIMIT 1
            ");
            $stmtFindCourseByCode = $this->db->prepare("
                SELECT id_courses FROM courses WHERE UPPER(code) = :code AND deleted_at IS NULL LIMIT 1
            ");
            $stmtInsertCourse = $this->db->prepare("
                INSERT INTO courses (course_groups_id, created_by, code, name, created_at, updated_at)
                VALUES (:gid, :created_by, :code, :name, NOW(), NOW())
            ");
            $stmtInsertPvc = $this->db->prepare("
                INSERT INTO program_version_courses (
                    program_versions_id, courses_id, year_level, semester_no, is_required
                ) VALUES (
                    :pv_id, :course_id, :year_level, :semester_no, :is_required
                )
            ");

            $linkedCourses = [];
            $seenCourseIds = [];

            foreach ($courses as $idx => $item) {
                $courseId = null;

                if (!empty($item['courses_id']) && ctype_digit((string)$item['courses_id'])) {
                    $cid = (int)$item['courses_id'];
                    $stmtFindCourseById->execute([':id' => $cid]);
                    if (!$stmtFindCourseById->fetchColumn()) {
                        $this->db->rollBack();
                        return [
                            'error' => [
                                404,
                                'COURSE_NOT_FOUND',
                                "ไม่พบรายวิชา courses_id = {$cid} (รายการที่ " . ($idx + 1) . ")",
                            ],
                        ];
                    }
                    $courseId = $cid;
                } else {
                    $code = strtoupper(trim((string)($item['code'] ?? '')));
                    $name = trim((string)($item['name'] ?? ''));
                    $gid  = isset($item['course_groups_id']) && ctype_digit((string)$item['course_groups_id'])
                        ? (int)$item['course_groups_id']
                        : null;

                    if ($code === '' || $name === '') {
                        $this->db->rollBack();
                        return [
                            'error' => [
                                422,
                                'VALIDATION_ERROR',
                                'รายวิชาที่ ' . ($idx + 1) . ' ต้องระบุ courses_id หรือ (code และ name)',
                            ],
                        ];
                    }

                    // ถ้ามีวิชารหัสนี้อยู่แล้วให้ผูกของเดิม ถ้ายังไม่มีให้สร้างใหม่
                    $stmtFindCourseByCode->execute([':code' => $code]);
                    $foundId = $stmtFindCourseByCode->fetchColumn();
                    if ($foundId !== false) {
                        $courseId = (int)$foundId;
                    } else {
                        if ($gid === null) {
                            $this->db->rollBack();
                            return [
                                'error' => [
                                    422,
                                    'VALIDATION_ERROR',
                                    "รายวิชาใหม่ {$code} ต้องระบุ course_groups_id",
                                ],
                            ];
                        }
                        $stmtInsertCourse->execute([
                            ':gid'        => $gid,
                            ':created_by' => $actorUserId,
                            ':code'       => $code,
                            ':name'       => $name,
                        ]);
                        $courseId = (int)$this->db->lastInsertId();
                    }
                }

                // กันผูกวิชาเดียวกันซ้ำใน request เดียว
                if (isset($seenCourseIds[$courseId])) {
                    $this->db->rollBack();
                    return [
                        'error' => [
                            409,
                            'DUPLICATE_COURSE_IN_PAYLOAD',
                            "พบรายวิชาซ้ำกันในรายการ (courses_id = {$courseId})",
                        ],
                    ];
                }
                $seenCourseIds[$courseId] = true;

                $yearLevel  = isset($item['year_level']) && $item['year_level'] !== '' ? (int)$item['year_level'] : null;
                $semesterNo = isset($item['semester_no']) && $item['semester_no'] !== '' ? (int)$item['semester_no'] : null;
                $isRequired = array_key_exists('is_required', $item) ? ((int)$item['is_required'] === 0 ? 0 : 1) : 1;

                $stmtInsertPvc->execute([
                    ':pv_id'       => $versionId,
                    ':course_id'   => $courseId,
                    ':year_level'  => $yearLevel,
                    ':semester_no' => $semesterNo,
                    ':is_required' => $isRequired,
                ]);

                $linkedCourses[] = [
                    'id_program_version_courses' => (int)$this->db->lastInsertId(),
                    'courses_id'                 => $courseId,
                    'year_level'                 => $yearLevel,
                    'semester_no'                => $semesterNo,
                    'is_required'                => $isRequired,
                ];
            }

            $this->db->commit();

            return [
                'data' => [
                    'program' => $this->findById($programId),
                    'version' => $this->findVersionById($versionId),
                    'courses' => $linkedCourses,
                ],
            ];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }
}