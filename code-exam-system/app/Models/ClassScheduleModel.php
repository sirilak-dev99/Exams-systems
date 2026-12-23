<?php

declare(strict_types=1);

final class ClassScheduleModel
{
    private PDO $db;

    public const ALLOWED_TYPES = ['lecture', 'lab', 'exam', 'makeup'];

    public function __construct()
    {
        $this->db = Database::getConnection();
    }

    public function getStudentSchedule(int $userId, ?int $termId = null): array
    {
        $sql = "
            SELECT
                cs.id_class_schedules,
                cs.course_offerings_id,
                cs.sections_id,
                cs.day_of_week,
                cs.start_time,
                cs.end_time,
                cs.room,
                cs.building,
                cs.schedule_type,
                cs.note,
                c.code AS course_code,
                c.name AS course_name,
                s.section_no,
                at.id_academic_terms,
                at.academic_year,
                at.term_no
            FROM course_members cm
            JOIN class_schedules cs
              ON cs.sections_id = cm.section_id
             AND cs.course_offerings_id = cm.course_offerings_id
             AND cs.deleted_at IS NULL
            JOIN sections s ON s.id_sections = cs.sections_id
            JOIN course_offerings co ON co.id_course_offerings = cs.course_offerings_id
            JOIN courses c ON c.id_courses = co.courses_id
            JOIN academic_terms at ON at.id_academic_terms = co.academic_terms_id
            WHERE cm.user_id = :uid
              AND cm.enrollment_status <> 'dropped'
              AND c.deleted_at IS NULL
        ";

        $params = [':uid' => $userId];
        if ($termId !== null) {
            $sql .= " AND at.id_academic_terms = :term_id";
            $params[':term_id'] = $termId;
        }

        $sql .= " ORDER BY cs.day_of_week ASC, cs.start_time ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    public function getTeacherSchedule(int $userId, ?int $termId = null): array
    {
        $sql = "
            SELECT
                cs.id_class_schedules,
                cs.course_offerings_id,
                cs.sections_id,
                cs.day_of_week,
                cs.start_time,
                cs.end_time,
                cs.room,
                cs.building,
                cs.schedule_type,
                cs.note,
                c.code AS course_code,
                c.name AS course_name,
                s.section_no,
                at.id_academic_terms,
                at.academic_year,
                at.term_no,
                ss.staff_role
            FROM section_staff ss
            JOIN class_schedules cs
              ON cs.sections_id = ss.section_id
             AND cs.deleted_at IS NULL
            JOIN sections s ON s.id_sections = cs.sections_id
            JOIN course_offerings co ON co.id_course_offerings = cs.course_offerings_id
            JOIN courses c ON c.id_courses = co.courses_id
            JOIN academic_terms at ON at.id_academic_terms = co.academic_terms_id
            WHERE ss.user_id = :uid
              AND c.deleted_at IS NULL
        ";

        $params = [':uid' => $userId];
        if ($termId !== null) {
            $sql .= " AND at.id_academic_terms = :term_id";
            $params[':term_id'] = $termId;
        }

        $sql .= " ORDER BY cs.day_of_week ASC, cs.start_time ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    public function listSchedules(?int $offeringId = null, ?int $sectionId = null): array
    {
        $sql = "
            SELECT
                cs.*,
                c.code AS course_code,
                c.name AS course_name,
                s.section_no
            FROM class_schedules cs
            JOIN course_offerings co ON co.id_course_offerings = cs.course_offerings_id
            JOIN courses c ON c.id_courses = co.courses_id
            JOIN sections s ON s.id_sections = cs.sections_id
            WHERE cs.deleted_at IS NULL
        ";
        $params = [];

        if ($offeringId !== null) {
            $sql .= " AND cs.course_offerings_id = :oid";
            $params[':oid'] = $offeringId;
        }
        if ($sectionId !== null) {
            $sql .= " AND cs.sections_id = :sid";
            $params[':sid'] = $sectionId;
        }

        $sql .= " ORDER BY cs.day_of_week ASC, cs.start_time ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    public function findById(int $id): ?array
    {
        $stmt = $this->db->prepare("
            SELECT *
            FROM class_schedules
            WHERE id_class_schedules = :id
              AND deleted_at IS NULL
            LIMIT 1
        ");
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function hasConflict(
        int $sectionId,
        int $dayOfWeek,
        string $startTime,
        string $endTime,
        ?string $room = null,
        ?string $building = null,
        ?int $academicTermId = null,
        ?int $excludeScheduleId = null
    ): bool {
        $room = ($room !== null && trim($room) !== '') ? trim($room) : null;
        $building = ($building !== null && trim($building) !== '') ? trim($building) : null;

        $sql = "
        SELECT COUNT(*)
        FROM class_schedules cs
        INNER JOIN course_offerings co
            ON co.id_course_offerings = cs.course_offerings_id
        WHERE cs.deleted_at IS NULL
            AND cs.day_of_week = :day_of_week
            AND cs.start_time < :end_time
            AND cs.end_time > :start_time
            AND (
                cs.sections_id = :section_id
    ";

        $params = [
            ':day_of_week' => $dayOfWeek,
            ':start_time'  => $startTime,
            ':end_time'    => $endTime,
            ':section_id'  => $sectionId,
        ];

        if ($room !== null) {
            if ($academicTermId !== null) {
                $sql .= " OR (
                co.academic_terms_id = :academic_term_id
                AND cs.room = :room
                AND (
                    :building IS NULL
                    OR cs.building IS NULL
                    OR TRIM(cs.building) = ''
                    OR cs.building = :building_match
                )
            )";
                $params[':academic_term_id'] = $academicTermId;
            } else {
                $sql .= " OR (
                cs.room = :room
                AND (
                    :building IS NULL
                    OR cs.building IS NULL
                    OR TRIM(cs.building) = ''
                    OR cs.building = :building_match
                )
            )";
            }

            $params[':room']           = $room;
            $params[':building']       = $building;
            $params[':building_match'] = $building;
        }

        $sql .= " )";

        if ($excludeScheduleId !== null) {
            $sql .= " AND cs.id_class_schedules <> :exclude_id";
            $params[':exclude_id'] = $excludeScheduleId;
        }

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        return (int)$stmt->fetchColumn() > 0;
    }

    public function create(array $data): array
    {
        $stmt = $this->db->prepare("
            INSERT INTO class_schedules (
                course_offerings_id, sections_id, day_of_week,
                start_time, end_time, room, building,
                schedule_type, note, created_by, created_at
            ) VALUES (
                :oid, :sid, :dow,
                :start_time, :end_time, :room, :building,
                :type, :note, :created_by, NOW()
            )
        ");
        $stmt->execute([
            ':oid'        => $data['course_offerings_id'],
            ':sid'        => $data['sections_id'],
            ':dow'        => $data['day_of_week'],
            ':start_time' => $data['start_time'],
            ':end_time'   => $data['end_time'],
            ':room'       => $data['room'],
            ':building'   => $data['building'],
            ':type'       => $data['schedule_type'],
            ':note'       => $data['note'],
            ':created_by' => $data['created_by'],
        ]);

        return $this->findById((int)$this->db->lastInsertId()) ?? [];
    }

    public function update(int $id, array $data): ?array
    {
        $stmt = $this->db->prepare("
            UPDATE class_schedules
            SET day_of_week = :dow,
                start_time = :start_time,
                end_time = :end_time,
                room = :room,
                building = :building,
                schedule_type = :type,
                note = :note,
                updated_at = NOW()
            WHERE id_class_schedules = :id
              AND deleted_at IS NULL
        ");
        $stmt->execute([
            ':id'         => $id,
            ':dow'        => $data['day_of_week'],
            ':start_time' => $data['start_time'],
            ':end_time'   => $data['end_time'],
            ':room'       => $data['room'],
            ':building'   => $data['building'],
            ':type'       => $data['schedule_type'],
            ':note'       => $data['note'],
        ]);

        return $this->findById($id);
    }

    public function softDelete(int $id): bool
    {
        $stmt = $this->db->prepare("
            UPDATE class_schedules
            SET deleted_at = NOW()
            WHERE id_class_schedules = :id
              AND deleted_at IS NULL
        ");
        return $stmt->execute([':id' => $id]);
    }

    public function getAcademicTermIdByOffering(int $offeringId): ?int
    {
        $stmt = $this->db->prepare("
        SELECT academic_terms_id
        FROM course_offerings
        WHERE id_course_offerings = :id
        LIMIT 1
    ");
        $stmt->execute([':id' => $offeringId]);
        $val = $stmt->fetchColumn();

        return $val !== false ? (int)$val : null;
    }
}
