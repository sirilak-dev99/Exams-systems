<?php

declare(strict_types=1);

final class SectionMemberController extends Controller
{
    private SectionMemberModel $model;
    private AuditLogModel $auditModel;

    public function __construct()
    {
        $this->model = new SectionMemberModel();
        $this->auditModel = new AuditLogModel();
    }

    // --- สมาชิกนิสิตในกลุ่มเรียน (course_members) ---

    // GET /sections/{id}/members
    public function memberIndex(int|string $id): void
    {
        Security::requirePermission('course.view');

        $sectionId = $this->parsePositiveId($id);
        if ($sectionId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสกลุ่มเรียนต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        if (!$this->model->findSectionContext($sectionId)) {
            $this->json(404, null, ['code' => 'SECTION_NOT_FOUND', 'message' => 'ไม่พบข้อมูลกลุ่มเรียน']);
            return;
        }

        if (!$this->assertCanViewSection($sectionId)) {
            return;
        }

        $members = $this->model->getMembersBySection($sectionId, $_GET['enrollment_status'] ?? null);
        $this->json(200, ['section_id' => $sectionId, 'members' => $members], null);
    }

    // POST /sections/{id}/members
    // รองรับทั้งเพิ่มรายบุคคล (user_id) และเพิ่มทีละหลายคน (user_ids หรือ members)
    public function memberStore(int|string $id): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();

        $sectionId = $this->parsePositiveId($id);
        if ($sectionId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสกลุ่มเรียนต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $section = $this->model->findSectionContext($sectionId);
        if (!$section) {
            $this->json(404, null, ['code' => 'SECTION_NOT_FOUND', 'message' => 'ไม่พบข้อมูลกลุ่มเรียน']);
            return;
        }

        $input      = $this->readInput();
        $pvId       = (int)$section['program_versions_id'];
        $offeringId = (int)$section['course_offerings_id'];

        // โหมดเพิ่มทีละหลายคน (Bulk): รองรับทั้ง user_ids: [1, 2] และ members: [{user_id, enrollments_id?}]
        if (isset($input['user_ids']) || isset($input['members'])) {
            $rawItems = isset($input['members']) ? $input['members'] : $input['user_ids'];
            if (!is_array($rawItems) || $rawItems === []) {
                $this->json(422, null, [
                    'code'    => 'VALIDATION_ERROR',
                    'message' => 'กรุณาระบุรายการนิสิต (user_ids หรือ members) อย่างน้อย 1 คน',
                ]);
                return;
            }

            $added   = [];
            $skipped = [];
            $failed  = [];
            $seenIds = [];

            foreach ($rawItems as $idx => $item) {
                $rawUid = is_array($item) ? ($item['user_id'] ?? '') : $item;
                $rawEid = is_array($item) ? ($item['enrollments_id'] ?? '') : '';

                $uid = $this->parsePositiveId($rawUid);
                if ($uid === null) {
                    $failed[] = [
                        'index'   => $idx,
                        'user_id' => $rawUid,
                        'code'    => 'VALIDATION_ERROR',
                        'message' => 'user_id ไม่ถูกต้อง',
                    ];
                    continue;
                }

                if (isset($seenIds[$uid])) {
                    $skipped[] = [
                        'user_id' => $uid,
                        'code'    => 'DUPLICATE_IN_REQUEST',
                        'message' => 'รหัสนิสิตซ้ำในรายการที่ส่งมา',
                    ];
                    continue;
                }
                $seenIds[$uid] = true;

                $eid = ($rawEid !== '' && $rawEid !== null) ? $this->parsePositiveId($rawEid) : null;

                $user = $this->model->findActiveUser($uid);
                if (!$user || (int)$user['active'] !== 1) {
                    $failed[] = [
                        'user_id' => $uid,
                        'code'    => 'USER_NOT_FOUND',
                        'message' => 'ไม่พบบัญชีนิสิต หรือบัญชีถูกระงับการใช้งาน',
                    ];
                    continue;
                }

                $enrollment = $this->model->findStudentEnrollment($uid, $pvId, $eid);
                if (!$enrollment) {
                    $failed[] = [
                        'user_id'      => $uid,
                        'student_code' => $user['student_code'] ?? null,
                        'code'         => 'ENROLLMENT_REQUIRED',
                        'message'      => 'นิสิตยังไม่มีข้อมูล student_program_enrollments ในรุ่นหลักสูตรของรายวิชานี้',
                    ];
                    continue;
                }

                if ($enrollment['status'] !== 'studying') {
                    $failed[] = [
                        'user_id'      => $uid,
                        'student_code' => $user['student_code'] ?? null,
                        'code'         => 'ENROLLMENT_NOT_STUDYING',
                        'message'      => 'สถานะการลงทะเบียนหลักสูตรของนิสิตไม่ใช่ studying',
                    ];
                    continue;
                }

                $existingMember = $this->model->findMemberByUserOffering($uid, $offeringId);
                if ($existingMember) {
                    $skipped[] = [
                        'user_id'      => $uid,
                        'student_code' => $user['student_code'] ?? null,
                        'code'         => 'DUPLICATE_MEMBER',
                        'message'      => 'นิสิตคนนี้มีประวัติอยู่ในรายวิชาที่เปิดสอนนี้แล้ว',
                    ];
                    continue;
                }

                $newId = $this->model->addMember([
                    'user_id'             => $uid,
                    'enrollments_id'      => (int)$enrollment['id_enrollments'],
                    'program_versions_id' => $pvId,
                    'section_id'          => $sectionId,
                    'course_offerings_id' => $offeringId,
                ]);

                $added[] = $this->model->findMemberById($newId);
            }

            $statusCode = count($added) > 0 ? 201 : 200;
            $this->json($statusCode, [
                'summary' => [
                    'requested' => count($rawItems),
                    'added'     => count($added),
                    'skipped'   => count($skipped),
                    'failed'    => count($failed),
                ],
                'members' => $added,
                'skipped' => $skipped,
                'failed'  => $failed,
            ], null);
            return;
        }

        // โหมดเพิ่มรายบุคคลแบบเดิม (Backward Compatible)
        $userId       = $this->parsePositiveId($input['user_id'] ?? '');
        $enrollmentId = isset($input['enrollments_id']) && $input['enrollments_id'] !== ''
            ? $this->parsePositiveId($input['enrollments_id'])
            : null;

        if ($userId === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ user_id ของนิสิต']);
            return;
        }

        $user = $this->model->findActiveUser($userId);
        if (!$user || (int)$user['active'] !== 1) {
            $this->json(404, null, ['code' => 'USER_NOT_FOUND', 'message' => 'ไม่พบบัญชีนิสิต หรือบัญชีถูกระงับการใช้งาน']);
            return;
        }

        $enrollment = $this->model->findStudentEnrollment($userId, $pvId, $enrollmentId);
        if (!$enrollment) {
            $this->json(422, null, [
                'code'    => 'ENROLLMENT_REQUIRED',
                'message' => 'นิสิตยังไม่มีข้อมูล student_program_enrollments ในรุ่นหลักสูตรของรายวิชานี้',
            ]);
            return;
        }

        if ($enrollment['status'] !== 'studying') {
            $this->json(422, null, [
                'code'    => 'ENROLLMENT_NOT_STUDYING',
                'message' => 'สถานะการลงทะเบียนหลักสูตรของนิสิตไม่ใช่ studying',
            ]);
            return;
        }

        $existingMember = $this->model->findMemberByUserOffering($userId, $offeringId);
        if ($existingMember) {
            $this->json(409, null, [
                'code'    => 'DUPLICATE_MEMBER',
                'message' => 'นิสิตคนนี้มีประวัติอยู่ในรายวิชาที่เปิดสอนนี้แล้ว (หากเคยถอนออกให้ใช้อัปเดตสถานะเป็น enrolled แทน)',
            ]);
            return;
        }

        $newId = $this->model->addMember([
            'user_id'             => $userId,
            'enrollments_id'      => (int)$enrollment['id_enrollments'],
            'program_versions_id' => $pvId,
            'section_id'          => $sectionId,
            'course_offerings_id' => $offeringId,
        ]);

        $this->json(201, ['member' => $this->model->findMemberById($newId)], null);
    }

    // POST /course-members/{id} (รองรับย้ายกลุ่ม, เปลี่ยนสถานะ และ _method=DELETE เพื่อถอนออกโดยเก็บประวัติ)
    public function memberUpdate(int|string $id): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();

        $memberId = $this->parsePositiveId($id);
        if ($memberId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสสมาชิกต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input  = $this->readInput();
        $method = strtoupper(trim((string)($input['_method'] ?? ($_SERVER['REQUEST_METHOD'] ?? 'POST'))));
        if ($method === 'DELETE') {
            $this->memberDrop($memberId);
            return;
        }

        $existing = $this->model->findMemberById($memberId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลสมาชิกในกลุ่มเรียน']);
            return;
        }

        $newSectionId = isset($input['section_id'])
            ? $this->parsePositiveId($input['section_id'])
            : (int)$existing['section_id'];

        if ($newSectionId === null) {
            $this->json(422, null, ['code' => 'INVALID_SECTION', 'message' => 'section_id ไม่ถูกต้อง']);
            return;
        }

        if ($newSectionId !== (int)$existing['section_id']) {
            $targetSection = $this->model->findSectionContext($newSectionId);
            if (!$targetSection || (int)$targetSection['course_offerings_id'] !== (int)$existing['course_offerings_id']) {
                $this->json(422, null, [
                    'code'    => 'SECTION_OFFERING_MISMATCH',
                    'message' => 'กลุ่มเรียนปลายทางต้องอยู่ในการเปิดสอน (course_offerings) เดียวกัน',
                ]);
                return;
            }
        }

        $status = trim((string)($input['enrollment_status'] ?? $existing['enrollment_status']));
        if (!in_array($status, SectionMemberModel::ALLOWED_MEMBER_STATUSES, true)) {
            $this->json(422, null, [
                'code'    => 'INVALID_STATUS',
                'message' => 'enrollment_status ต้องเป็น enrolled, dropped หรือ completed',
            ]);
            return;
        }

        $this->model->updateMember($memberId, $newSectionId, $status);
        $this->json(200, ['member' => $this->model->findMemberById($memberId)], null);
    }

    // POST /course-members/{id}/drop (นำนิสิตออกจากกลุ่มโดยไม่ลบประวัติ)
    public function memberDrop(int|string $id): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();

        $memberId = $this->parsePositiveId($id);
        if ($memberId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสสมาชิกต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $existing = $this->model->findMemberById($memberId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลสมาชิกในกลุ่มเรียน']);
            return;
        }

        if ($existing['enrollment_status'] === 'dropped') {
            $this->json(409, null, ['code' => 'ALREADY_DROPPED', 'message' => 'นิสิตคนนี้ถูกนำออกจากกลุ่มเรียนไปแล้ว']);
            return;
        }

        $this->model->dropMember($memberId);
        $this->json(200, ['member' => $this->model->findMemberById($memberId)], null);
    }

    // --- ผู้รับผิดชอบ / ผู้สอนประจำกลุ่มเรียน (section_staff) ---

    // GET /sections/{id}/staff
    public function staffIndex(int|string $id): void
    {
        Security::requirePermission('course.view');

        $sectionId = $this->parsePositiveId($id);
        if ($sectionId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสกลุ่มเรียนต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        if (!$this->model->findSectionContext($sectionId)) {
            $this->json(404, null, ['code' => 'SECTION_NOT_FOUND', 'message' => 'ไม่พบข้อมูลกลุ่มเรียน']);
            return;
        }

        if (!$this->assertCanViewSection($sectionId)) {
            return;
        }

        $staff = $this->model->getStaffBySection($sectionId);
        $this->json(200, ['section_id' => $sectionId, 'staff' => $staff], null);
    }

    // POST /sections/{id}/staff
    public function staffStore(int|string $id): void
    {
        Security::requireLogin();
        $this->verifyCsrfIfWeb();

        $sectionId = $this->parsePositiveId($id);
        if ($sectionId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสกลุ่มเรียนต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $section = $this->model->findSectionContext($sectionId);
        if (!$section) {
            $this->json(404, null, ['code' => 'SECTION_NOT_FOUND', 'message' => 'ไม่พบข้อมูลกลุ่มเรียน']);
            return;
        }

        if (!$this->assertCanManageSectionStaff($sectionId)) {
            return;
        }

        $input        = $this->readInput();
        $userId       = $this->parsePositiveId($input['user_id'] ?? '');
        $role         = trim((string)($input['staff_role'] ?? 'teacher'));
        $applyAll     = filter_var($input['apply_to_all_sections'] ?? false, FILTER_VALIDATE_BOOLEAN);

        if ($userId === null) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณาระบุ user_id ของผู้สอน/ผู้ช่วยสอน']);
            return;
        }

        if (!in_array($role, SectionMemberModel::ALLOWED_STAFF_ROLES, true)) {
            $this->json(422, null, [
                'code'    => 'INVALID_STAFF_ROLE',
                'message' => 'staff_role ต้องเป็น teacher, assistant หรือ coordinator',
            ]);
            return;
        }

        $user = $this->model->findActiveUser($userId);
        if (!$user || (int)$user['active'] !== 1) {
            $this->json(404, null, ['code' => 'USER_NOT_FOUND', 'message' => 'ไม่พบบัญชีผู้ใช้ หรือบัญชีถูกระงับการใช้งาน']);
            return;
        }

        // กรณีเลือก "ใช้กับทุกกลุ่มเรียนของรายวิชานี้"
        if ($applyAll) {
            $targetSectionIds = $this->model->getSectionIdsByOffering((int)$section['course_offerings_id']);
            $added = [];
            foreach ($targetSectionIds as $targetSecId) {
                if (!$this->model->staffExists($userId, $targetSecId)) {
                    $newId = $this->model->addStaff($userId, $targetSecId, $role);
                    $added[] = $this->model->findStaffById($newId);
                    $actorId = $this->currentActorId();
                    if ($actorId !== null) {
                        $this->auditModel->record(
                            $actorId,
                            'ADD_SECTION_STAFF',
                            'section_staff',
                            $newId,
                            null,
                            ['section_id' => $targetSecId, 'user_id' => $userId, 'staff_role' => $role],
                            'เพิ่มผู้สอนประจำกลุ่มเรียน (ทุกกลุ่ม)',
                            $this->clientIp(),
                            $this->clientUserAgent()
                        );
                    }
                }
            }
            $this->json(201, [
                'staff'         => $added[0] ?? null,
                'added_count'   => count($added),
                'added_records' => $added,
            ], null);
            return;
        }

        if ($this->model->staffExists($userId, $sectionId)) {
            $this->json(409, null, ['code' => 'DUPLICATE_STAFF', 'message' => 'ผู้ใช้นี้เป็นผู้รับผิดชอบในกลุ่มเรียนนี้อยู่แล้ว']);
            return;
        }

        $newId = $this->model->addStaff($userId, $sectionId, $role);
        $actorId = $this->currentActorId();
        if ($actorId !== null) {
            $this->auditModel->record(
                $actorId,
                'ADD_SECTION_STAFF',
                'section_staff',
                $newId,
                null,
                ['section_id' => $sectionId, 'user_id' => $userId, 'staff_role' => $role],
                'เพิ่มผู้สอนประจำกลุ่มเรียน',
                $this->clientIp(),
                $this->clientUserAgent()
            );
        }
        $this->json(201, ['staff' => $this->model->findStaffById($newId)], null);
    }

    // POST /section-staff/{id} (รองรับ _method=DELETE)
    public function staffUpdate(int|string $id): void
    {
        Security::requireLogin();
        $this->verifyCsrfIfWeb();

        $staffId = $this->parsePositiveId($id);
        if ($staffId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสผู้รับผิดชอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input  = $this->readInput();
        $method = strtoupper(trim((string)($input['_method'] ?? ($_SERVER['REQUEST_METHOD'] ?? 'POST'))));
        if ($method === 'DELETE') {
            $this->staffDestroy($staffId);
            return;
        }

        $existing = $this->model->findStaffById($staffId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลผู้รับผิดชอบในกลุ่มเรียน']);
            return;
        }

        $sectionId = (int)$existing['section_id'];
        if (!$this->assertCanManageSectionStaff($sectionId)) {
            return;
        }

        $role = trim((string)($input['staff_role'] ?? $existing['staff_role']));
        if (!in_array($role, SectionMemberModel::ALLOWED_STAFF_ROLES, true)) {
            $this->json(422, null, [
                'code'    => 'INVALID_STAFF_ROLE',
                'message' => 'staff_role ต้องเป็น teacher, assistant หรือ coordinator',
            ]);
            return;
        }

        // กันลดตำแหน่งหัวหน้ารายวิชาคนสุดท้าย
        if ($existing['staff_role'] === 'coordinator' && $role !== 'coordinator') {
            if ($this->model->countCoordinatorsInSection($sectionId) <= 1) {
                $this->json(409, null, [
                    'code'    => 'LAST_COORDINATOR',
                    'message' => 'ต้องมีหัวหน้ารายวิชา (coordinator) อย่างน้อย 1 คนเสมอ ไม่สามารถเปลี่ยนบทบาทคนสุดท้ายได้',
                ]);
                return;
            }
        }

        $this->model->updateStaffRole($staffId, $role);
        $actorId = $this->currentActorId();
        if ($actorId !== null) {
            $this->auditModel->record(
                $actorId,
                'UPDATE_SECTION_STAFF_ROLE',
                'section_staff',
                $staffId,
                ['section_id' => $sectionId, 'staff_role' => $existing['staff_role']],
                ['section_id' => $sectionId, 'staff_role' => $role],
                'เปลี่ยนบทบาทผู้สอนประจำกลุ่มเรียน',
                $this->clientIp(),
                $this->clientUserAgent()
            );
        }
        $this->json(200, ['staff' => $this->model->findStaffById($staffId)], null);
    }

    // POST /section-staff/{id}/delete
    public function staffDestroy(int|string $id): void
    {
        Security::requireLogin();
        $this->verifyCsrfIfWeb();

        $staffId = $this->parsePositiveId($id);
        if ($staffId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสผู้รับผิดชอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $existing = $this->model->findStaffById($staffId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลผู้รับผิดชอบในกลุ่มเรียน']);
            return;
        }

        $sectionId = (int)$existing['section_id'];
        if (!$this->assertCanManageSectionStaff($sectionId)) {
            return;
        }

        // กันลบหัวหน้ารายวิชาคนสุดท้าย
        if ($existing['staff_role'] === 'coordinator' && $this->model->countCoordinatorsInSection($sectionId) <= 1) {
            $this->json(409, null, [
                'code'    => 'LAST_COORDINATOR',
                'message' => 'ต้องมีหัวหน้ารายวิชา (coordinator) อย่างน้อย 1 คนเสมอ ไม่สามารถลบหัวหน้ารายวิชาคนสุดท้ายได้',
            ]);
            return;
        }

        $this->model->deleteStaff($staffId);
        $actorId = $this->currentActorId();
        if ($actorId !== null) {
            $this->auditModel->record(
                $actorId,
                'DELETE_SECTION_STAFF',
                'section_staff',
                $staffId,
                ['section_id' => $sectionId, 'user_id' => (int)$existing['user_id'], 'staff_role' => $existing['staff_role']],
                null,
                'ลบผู้สอนประจำกลุ่มเรียน',
                $this->clientIp(),
                $this->clientUserAgent()
            );
        }
        $this->json(200, ['deleted_id' => $staffId], null);
    }

    // GET /teachers/search?q=
    public function searchTeachers(): void
    {
        Security::requireLogin();

        $userId = $this->currentActorId();
        if ($userId === null) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return;
        }

        if (!Security::hasPermission('course.manage') && !$this->model->isAnyCoordinator($userId)) {
            $this->json(403, null, ['code' => 'FORBIDDEN', 'message' => 'อนุญาตเฉพาะหัวหน้ารายวิชาหรือผู้ดูแลระบบ']);
            return;
        }

        $q = trim((string)($_GET['q'] ?? ''));
        if ($q === '') {
            $this->json(200, ['teachers' => []], null);
            return;
        }

        $teachers = $this->model->searchTeachers($q);
        $this->json(200, ['teachers' => $teachers], null);
    }

    private function assertCanViewSection(int $sectionId): bool
    {
        // Admin หรือฝ่ายวิชาการที่มีสิทธิ์ course.manage ดูได้ทั้งหมด
        if (Security::hasPermission('course.manage')) {
            return true;
        }

        Security::startSession();
        $userId = $_SESSION['user']['id_users']
            ?? $_SESSION['user_id']
            ?? $_SESSION['id_users']
            ?? null;

        if ($userId === null || (int)$userId <= 0) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return false;
        }
        $userId = (int)$userId;

        $pdo = Database::getConnection();

        // 1. ตรวจว่ามีชื่อใน section_staff ของกลุ่มเรียนนี้หรือไม่
        $stmtStaff = $pdo->prepare("
            SELECT 1
            FROM section_staff
            WHERE section_id = :section_id AND user_id = :user_id
            LIMIT 1
        ");
        $stmtStaff->execute([
            ':section_id' => $sectionId,
            ':user_id'    => $userId,
        ]);
        if ($stmtStaff->fetchColumn() !== false) {
            return true;
        }

        // 2. ตรวจว่าเป็นผู้สอนรายวิชาเดียวกันผ่าน userTeachesCourseId()
        $stmtCourse = $pdo->prepare("
            SELECT co.courses_id
            FROM sections s
            JOIN course_offerings co ON co.id_course_offerings = s.course_offerings_id
            WHERE s.id_sections = :section_id
            LIMIT 1
        ");
        $stmtCourse->execute([':section_id' => $sectionId]);
        $courseId = $stmtCourse->fetchColumn();

        if ($courseId !== false && $this->userTeachesCourseId($userId, (int)$courseId)) {
            return true;
        }

        $this->json(403, null, [
            'code'    => 'FORBIDDEN',
            'message' => 'คุณไม่มีสิทธิ์ดูข้อมูลสมาชิกหรือผู้สอนของกลุ่มเรียนนี้',
        ]);
        return false;
    }

    private function assertCanManageSectionStaff(int $sectionId): bool
    {
        // Admin หรือฝ่ายวิชาการที่มีสิทธิ์ course.manage จัดการได้ทั้งหมด
        if (Security::hasPermission('course.manage')) {
            return true;
        }

        Security::startSession();
        $userId = $_SESSION['user']['id_users']
            ?? $_SESSION['user_id']
            ?? $_SESSION['id_users']
            ?? null;

        if ($userId === null || (int)$userId <= 0) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return false;
        }

        if ($this->model->isSectionCoordinator((int)$userId, $sectionId)) {
            return true;
        }

        $this->json(403, null, [
            'code'    => 'FORBIDDEN',
            'message' => 'อนุญาตเฉพาะหัวหน้ารายวิชา ผู้ดูแลระบบ หรือฝ่ายวิชาการในการจัดการผู้สอนของกลุ่มเรียนนี้',
        ]);
        return false;
    }

    private function currentActorId(): ?int
    {
        Security::startSession();
        $uid = $_SESSION['user']['id_users']
            ?? $_SESSION['user_id']
            ?? $_SESSION['id_users']
            ?? null;
        return ($uid !== null && (int)$uid > 0) ? (int)$uid : null;
    }
}
