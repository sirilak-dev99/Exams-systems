<?php

declare(strict_types=1);

final class CourseController extends Controller
{
    private CourseModel $courseModel;

    public function __construct()
    {
        $this->courseModel = new CourseModel();
    }

    // --- กลุ่มวิชา ---

    // GET /course-groups
    public function groupIndex(): void
    {
        Security::requirePermission('course.manage');

        $groups = $this->courseModel->getAllGroups($_GET['q'] ?? null);

        if (Security::wantsJson()) {
            $this->json(200, ['course_groups' => $groups], null);
            return;
        }

        $this->view('courses/groups', [
            'pageTitle'    => 'จัดการกลุ่มวิชา',
            'courseGroups' => $groups,
        ]);
    }

    // POST /course-groups
    public function groupStore(): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();

        $input = $this->readInput();
        $name  = trim((string)($input['name'] ?? ''));

        if ($name === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'กรุณากรอกชื่อกลุ่มวิชา']);
            return;
        }

        if ($this->courseModel->groupNameExists($name)) {
            $this->json(409, null, ['code' => 'DUPLICATE_GROUP', 'message' => 'ชื่อกลุ่มวิชานี้มีอยู่ในระบบแล้ว']);
            return;
        }

        $newId = $this->courseModel->createGroup($name);
        $this->json(201, ['course_group' => $this->courseModel->findGroupById($newId)], null);
    }

    // POST /course-groups/{id}
    public function groupUpdate(int|string $id): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();

        $groupId = $this->parsePositiveId($id);
        if ($groupId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสกลุ่มวิชาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input  = $this->readInput();
        $method = strtoupper(trim((string)($input['_method'] ?? ($_SERVER['REQUEST_METHOD'] ?? 'POST'))));
        if ($method === 'DELETE') {
            $this->groupDestroy($groupId);
            return;
        }

        $existing = $this->courseModel->findGroupById($groupId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลกลุ่มวิชา']);
            return;
        }

        $name = trim((string)($input['name'] ?? $existing['name']));
        if ($name === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'ชื่อกลุ่มวิชาห้ามว่าง']);
            return;
        }

        if ($this->courseModel->groupNameExists($name, $groupId)) {
            $this->json(409, null, ['code' => 'DUPLICATE_GROUP', 'message' => 'ชื่อกลุ่มวิชาซ้ำกับรายการอื่น']);
            return;
        }

        $this->courseModel->updateGroup($groupId, $name);
        $this->json(200, ['course_group' => $this->courseModel->findGroupById($groupId)], null);
    }

    // POST /course-groups/{id}/delete หรือ _method=DELETE
    public function groupDestroy(int|string $id): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();

        $groupId = $this->parsePositiveId($id);
        if ($groupId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสกลุ่มวิชาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        if (!$this->courseModel->findGroupById($groupId)) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลกลุ่มวิชา']);
            return;
        }

        if ($this->courseModel->groupHasCourses($groupId)) {
            $this->json(409, null, [
                'code'    => 'GROUP_IN_USE',
                'message' => 'ไม่สามารถลบกลุ่มวิชาได้เนื่องจากมีรายวิชาที่ใช้งานอยู่',
            ]);
            return;
        }

        $this->courseModel->deleteGroup($groupId);
        $this->json(200, ['deleted_id' => $groupId], null);
    }

    // --- รายวิชา ---

    // GET /courses
    public function index(): void
    {
        Security::requirePermission('course.view');

        $allCourses = $this->courseModel->getAllCourses([
            'course_groups_id'    => $_GET['course_groups_id'] ?? null,
            'program_versions_id' => $_GET['program_versions_id'] ?? null,
            'q'                   => $_GET['q'] ?? null,
        ]);

        $total   = count($allCourses);
        $page    = isset($_GET['page']) && is_numeric($_GET['page']) ? max(1, (int)$_GET['page']) : 1;
        $perPage = isset($_GET['per_page']) && is_numeric($_GET['per_page'])
            ? max(1, min(200, (int)$_GET['per_page']))
            : $total;
        $offset  = ($page - 1) * max(1, $perPage);
        $courses = $total > 0 ? array_slice($allCourses, $offset, $perPage) : [];

        $meta = [
            'page'        => $page,
            'per_page'    => $perPage > 0 ? $perPage : 0,
            'total'       => $total,
            'total_pages' => $perPage > 0 ? (int)ceil($total / $perPage) : 1,
        ];

        if (Security::wantsJson()) {
            $this->json(200, ['courses' => $courses, 'meta' => $meta], null);
            return;
        }

        $this->view('courses/index', [
            'pageTitle' => 'จัดการรายวิชา',
            'courses'   => $courses,
            'meta'      => $meta,
        ]);
    }

    // POST /courses
    public function store(): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();

        $input   = $this->readInput();
        $groupId = $this->parsePositiveId($input['course_groups_id'] ?? '');
        $code    = strtoupper(trim((string)($input['code'] ?? '')));
        $name    = trim((string)($input['name'] ?? ''));

        if ($groupId === null || $code === '' || $name === '') {
            $this->json(422, null, [
                'code'    => 'VALIDATION_ERROR',
                'message' => 'กรุณาระบุกลุ่มวิชา (course_groups_id), รหัสวิชา (code) และชื่อวิชา (name)',
            ]);
            return;
        }

        if (!$this->courseModel->findGroupById($groupId)) {
            $this->json(404, null, ['code' => 'GROUP_NOT_FOUND', 'message' => 'ไม่พบกลุ่มวิชาที่ระบุ']);
            return;
        }

        $creatorId = $this->resolveCreatorId($input);
        if ($creatorId === null || !$this->courseModel->userExists($creatorId)) {
            $this->json(422, null, ['code' => 'INVALID_CREATOR', 'message' => 'ไม่พบข้อมูลผู้สร้างรายวิชา (created_by) ในระบบ']);
            return;
        }

        $result = $this->courseModel->createOrRestoreCourse([
            'course_groups_id' => $groupId,
            'created_by'       => $creatorId,
            'code'             => $code,
            'name'             => $name,
        ]);

        if (isset($result['error'])) {
            [$status, $errCode, $errMsg] = $result['error'];
            $this->json($status, null, [
                'code'    => $errCode === 'COURSE_CODE_EXISTS' ? 'DUPLICATE_COURSE_CODE' : $errCode,
                'message' => $errMsg,
            ]);
            return;
        }

        $courseId = (int)$result['id_courses'];
        $this->json(201, [
            'course'   => $this->courseModel->findCourseById($courseId),
            'restored' => (bool)$result['restored'],
        ], null);
    }

    // POST /courses/{id}
    public function update(int|string $id): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();

        $courseId = $this->parsePositiveId($id);
        if ($courseId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรายวิชาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $input  = $this->readInput();
        $method = strtoupper(trim((string)($input['_method'] ?? ($_SERVER['REQUEST_METHOD'] ?? 'POST'))));
        if ($method === 'DELETE') {
            $this->destroy($courseId);
            return;
        }

        $existing = $this->courseModel->findCourseById($courseId);
        if (!$existing) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลรายวิชา']);
            return;
        }

        $groupId = isset($input['course_groups_id'])
            ? $this->parsePositiveId($input['course_groups_id'])
            : (int)$existing['course_groups_id'];
        $code    = strtoupper(trim((string)($input['code'] ?? $existing['code'])));
        $name    = trim((string)($input['name'] ?? $existing['name']));

        if ($groupId === null || $code === '' || $name === '') {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'ข้อมูลกลุ่มวิชา รหัสวิชา และชื่อวิชาต้องครบถ้วน']);
            return;
        }

        if (!$this->courseModel->findGroupById($groupId)) {
            $this->json(404, null, ['code' => 'GROUP_NOT_FOUND', 'message' => 'ไม่พบกลุ่มวิชาที่ระบุ']);
            return;
        }

        if ($this->courseModel->courseCodeExists($code, $courseId)) {
            $this->json(409, null, ['code' => 'DUPLICATE_COURSE_CODE', 'message' => 'รหัสวิชาซ้ำกับรายวิชาอื่น']);
            return;
        }

        $this->courseModel->updateCourse($courseId, [
            'course_groups_id' => $groupId,
            'code'             => $code,
            'name'             => $name,
        ]);

        $this->json(200, ['course' => $this->courseModel->findCourseById($courseId)], null);
    }

    // POST /courses/{id}/delete หรือ _method=DELETE (Soft Delete)
    public function destroy(int|string $id): void
    {
        Security::requirePermission('course.manage');
        $this->verifyCsrfIfWeb();

        $courseId = $this->parsePositiveId($id);
        if ($courseId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรายวิชาต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        if (!$this->courseModel->findCourseById($courseId)) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลรายวิชา']);
            return;
        }

        if ($this->courseModel->courseHasDependencies($courseId)) {
            $this->json(409, null, [
                'code'    => 'COURSE_IN_USE',
                'message' => 'ไม่สามารถลบรายวิชาได้ เนื่องจากมีการเปิดสอนหรือชุดข้อสอบผูกอยู่',
            ]);
            return;
        }

        $this->courseModel->softDeleteCourse($courseId);
        $this->json(200, ['deleted_id' => $courseId, 'soft_deleted' => true], null);
    }

    private function resolveCreatorId(array $input): ?int
    {
        $sessionUserId = $_SESSION['user']['id_users']
            ?? $_SESSION['user']['id']
            ?? $_SESSION['user_id']
            ?? null;

        if ($sessionUserId !== null) {
            return $this->parsePositiveId($sessionUserId);
        }

        return null;
    }
}