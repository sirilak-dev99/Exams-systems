<?php

declare(strict_types=1);

final class ClassScheduleController extends Controller
{
    private ClassScheduleModel $model;

    public function __construct()
    {
        $this->model = new ClassScheduleModel();
    }

    // GET /me/schedule
    public function mySchedule(): void
    {
        Security::requireLogin();
        $userId = $this->currentUserId();
        $termId = isset($_GET['term_id']) && is_numeric((string)$_GET['term_id'])
            ? (int)$_GET['term_id']
            : null;

        $this->json(200, [
            'schedules' => $this->model->getStudentSchedule($userId, $termId),
        ], null);
    }

    // GET /me/teaching-schedule
    public function myTeachingSchedule(): void
    {
        Security::requireLogin();

        if (session_status() !== PHP_SESSION_ACTIVE) {
            @session_start();
        }
        $roles = $_SESSION['roles'] ?? $_SESSION['user']['roles'] ?? [];
        if (!in_array('teacher', $roles, true)) {
            $this->json(403, null, ['code' => 'FORBIDDEN', 'message' => 'อนุญาตเฉพาะอาจารย์ผู้สอนเท่านั้น']);
            return;
        }

        $userId = $this->currentUserId();
        $termId = isset($_GET['term_id']) && is_numeric((string)$_GET['term_id'])
            ? (int)$_GET['term_id']
            : null;

        $this->json(200, [
            'schedules' => $this->model->getTeacherSchedule($userId, $termId),
        ], null);
    }

    // GET /api/schedules
    public function index(): void
    {
        Security::requirePermission('course.manage');
        $offeringId = isset($_GET['offering_id']) && is_numeric((string)$_GET['offering_id'])
            ? (int)$_GET['offering_id']
            : null;
        $sectionId = isset($_GET['section_id']) && is_numeric((string)$_GET['section_id'])
            ? (int)$_GET['section_id']
            : null;

        $this->json(200, [
            'schedules' => $this->model->listSchedules($offeringId, $sectionId),
        ], null);
    }

    // POST /api/schedules
    public function store(): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();
        $input = $this->readInput();

        $offeringId = $this->parsePositiveId($input['course_offerings_id'] ?? '');
        $sectionId  = $this->parsePositiveId($input['sections_id'] ?? '');
        $dayOfWeek  = isset($input['day_of_week']) ? (int)$input['day_of_week'] : 0;
        $startTime  = trim((string)($input['start_time'] ?? ''));
        $endTime    = trim((string)($input['end_time'] ?? ''));
        $type       = trim((string)($input['schedule_type'] ?? 'lecture'));
        $room       = isset($input['room']) && trim((string)$input['room']) !== '' ? trim((string)$input['room']) : null;
        $building   = isset($input['building']) && trim((string)$input['building']) !== '' ? trim((string)$input['building']) : null;
        $note       = isset($input['note']) && trim((string)$input['note']) !== '' ? trim((string)$input['note']) : null;

        if ($offeringId === null || $sectionId === null || $dayOfWeek < 1 || $dayOfWeek > 7 || $startTime === '' || $endTime === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุข้อมูลตารางเรียนให้ครบถ้วน']);
            return;
        }
        if (strtotime($endTime) <= strtotime($startTime)) {
            $this->json(422, null, ['code' => 'INVALID_TIME_RANGE', 'message' => 'เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น']);
            return;
        }
        if (!in_array($type, ClassScheduleModel::ALLOWED_TYPES, true)) {
            $this->json(422, null, ['code' => 'INVALID_SCHEDULE_TYPE', 'message' => 'schedule_type ไม่ถูกต้อง']);
            return;
        }
        $termId = $this->model->getAcademicTermIdByOffering($offeringId);
        if ($termId === null) {
            $this->json(404, null, ['code' => 'OFFERING_NOT_FOUND', 'message' => 'ไม่พบรายวิชาที่เปิดสอน']);
            return;
        }

        if ($this->model->hasConflict($sectionId, $dayOfWeek, $startTime, $endTime, $room, $building, $termId)) {
            $this->json(409, null, ['code' => 'SCHEDULE_CONFLICT', 'message' => 'เวลาเรียนชนกับคาบอื่นในกลุ่มเรียนหรือห้องเดียวกัน']);
            return;
        }

        $created = $this->model->create([
            'course_offerings_id' => $offeringId,
            'sections_id'         => $sectionId,
            'day_of_week'         => $dayOfWeek,
            'start_time'          => $startTime,
            'end_time'            => $endTime,
            'room'                => $room,
            'building'            => $building,
            'schedule_type'       => $type,
            'note'                => $note,
            'created_by'          => $this->currentUserId(),
        ]);

        $this->json(201, ['schedule' => $created], null);
    }

    // POST /api/schedules/{id}
    public function update(int|string $id): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();

        $scheduleId = $this->parsePositiveId($id);
        if ($scheduleId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสตารางเรียนไม่ถูกต้อง']);
            return;
        }
        $existing = $this->model->findById($scheduleId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'SCHEDULE_NOT_FOUND', 'message' => 'ไม่พบตารางเรียนที่ระบุ']);
            return;
        }

        $input     = $this->readInput();
        $dayOfWeek = isset($input['day_of_week']) ? (int)$input['day_of_week'] : (int)$existing['day_of_week'];
        $startTime = trim((string)($input['start_time'] ?? $existing['start_time']));
        $endTime   = trim((string)($input['end_time'] ?? $existing['end_time']));
        $type      = trim((string)($input['schedule_type'] ?? $existing['schedule_type']));
        $room      = array_key_exists('room', $input) ? (trim((string)$input['room']) ?: null) : $existing['room'];
        $building  = array_key_exists('building', $input) ? (trim((string)$input['building']) ?: null) : $existing['building'];
        $note      = array_key_exists('note', $input) ? (trim((string)$input['note']) ?: null) : $existing['note'];

        if ($dayOfWeek < 1 || $dayOfWeek > 7 || strtotime($endTime) <= strtotime($startTime)) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'วันหรือช่วงเวลาไม่ถูกต้อง']);
            return;
        }
        if (!in_array($type, ClassScheduleModel::ALLOWED_TYPES, true)) {
            $this->json(422, null, ['code' => 'INVALID_SCHEDULE_TYPE', 'message' => 'schedule_type ไม่ถูกต้อง']);
            return;
        }
        $termId = isset($existing['academic_terms_id'])
            ? (int)$existing['academic_terms_id']
            : $this->model->getAcademicTermIdByOffering((int)$existing['course_offerings_id']);

        if ($this->model->hasConflict((int)$existing['sections_id'], $dayOfWeek, $startTime, $endTime, $room, $building, $termId, $scheduleId)) {
            $this->json(409, null, ['code' => 'SCHEDULE_CONFLICT', 'message' => 'เวลาเรียนชนกับคาบอื่น']);
            return;
        }

        $updated = $this->model->update($scheduleId, [
            'day_of_week'   => $dayOfWeek,
            'start_time'    => $startTime,
            'end_time'      => $endTime,
            'room'          => $room,
            'building'      => $building,
            'schedule_type' => $type,
            'note'          => $note,
        ]);

        $this->json(200, ['schedule' => $updated], null);
    }

    // POST /api/schedules/{id}/delete
    public function destroy(int|string $id): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();

        $scheduleId = $this->parsePositiveId($id);
        if ($scheduleId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสตารางเรียนไม่ถูกต้อง']);
            return;
        }
        if (!$this->model->findById($scheduleId)) {
            $this->json(404, null, ['code' => 'SCHEDULE_NOT_FOUND', 'message' => 'ไม่พบตารางเรียนที่ระบุ']);
            return;
        }

        $this->model->softDelete($scheduleId);
        $this->json(200, ['deleted' => true, 'id_class_schedules' => $scheduleId], null);
    }

    private function currentUserId(): int
    {
        if (session_status() !== PHP_SESSION_ACTIVE) {
            @session_start();
        }
        return (int)($_SESSION['user_id'] ?? $_SESSION['id_users'] ?? $_SESSION['user']['id_users'] ?? 0);
    }
}