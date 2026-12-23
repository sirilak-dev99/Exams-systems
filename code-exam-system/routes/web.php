<?php

declare(strict_types=1);

/** @var Router $router */
$router->get('/', [HomeController::class, 'index']);
$router->get('/login', [AuthController::class, 'showLogin']);
$router->post('/login', [AuthController::class, 'login']);
$router->post('/logout', [AuthController::class, 'logout']);

// หน้าฟอร์มสร้างคำถามแยก
$router->get('/questions/create', [QuestionController::class, 'create']);

// สร้างชุดข้อสอบ (สำหรับอาจารย์ / แอดมิน)
$router->get('/exams/create', [ExamController::class, 'create']);
$router->post('/exams/create', [ExamController::class, 'store']);

// หลักสูตรและรุ่นหลักสูตร (Programs & Versions)
$router->get('/programs', [ProgramController::class, 'index']);
$router->post('/programs', [ProgramController::class, 'store']);
$router->post('/programs/full', [ProgramController::class, 'storeWithCurriculum']);
$router->post('/programs/{id}', [ProgramController::class, 'update']); // ใช้ยิงอัปเดตหลักสูตร
$router->post('/programs/{id}/delete', [ProgramController::class, 'destroy']); // หรือเรียกผ่าน _method=DELETE ใน update/destroy

$router->get('/programs/{id}/versions', [ProgramController::class, 'versions']);
$router->post('/programs/{id}/versions', [ProgramController::class, 'storeVersion']);

// กลุ่มวิชาและรายวิชา (Course Groups & Courses)
$router->get('/course-groups', [CourseController::class, 'groupIndex']);
$router->post('/course-groups', [CourseController::class, 'groupStore']);
$router->post('/course-groups/{id}', [CourseController::class, 'groupUpdate']);
$router->post('/course-groups/{id}/delete', [CourseController::class, 'groupDestroy']);

$router->get('/courses', [CourseController::class, 'index']);
$router->post('/courses', [CourseController::class, 'store']);
$router->post('/courses/{id}', [CourseController::class, 'update']);
$router->post('/courses/{id}/delete', [CourseController::class, 'destroy']);

// ผูกวิชากับรุ่นหลักสูตร (Program Version Courses)
$router->get('/program-versions/{id}/courses', [ProgramVersionCourseController::class, 'index']);
$router->post('/program-versions/{id}/courses', [ProgramVersionCourseController::class, 'store']);
$router->post('/program-version-courses/{id}', [ProgramVersionCourseController::class, 'update']);
$router->post('/program-version-courses/{id}/delete', [ProgramVersionCourseController::class, 'destroy']);

// ไฟล์เล่มหลักสูตร (ผูกกับ program_versions)
$router->post('/program-versions/{id}/document', [ProgramController::class, 'uploadVersionDocument']);
$router->get('/program-versions/{id}/document', [ProgramController::class, 'viewVersionDocument']);
$router->post('/program-versions/{id}/document/delete', [ProgramController::class, 'deleteVersionDocument']);

// ภาคเรียน (Academic Terms)
$router->get('/academic-terms', [AcademicTermController::class, 'index']);
$router->post('/academic-terms', [AcademicTermController::class, 'store']);
$router->post('/academic-terms/{id}', [AcademicTermController::class, 'update']);
$router->post('/academic-terms/{id}/delete', [AcademicTermController::class, 'destroy']);

// เปิดสอนรายวิชา (Course Offerings) และกลุ่มเรียน (Sections)
$router->get('/course-offerings', [CourseOfferingController::class, 'index']);
$router->post('/course-offerings', [CourseOfferingController::class, 'store']);
$router->post('/course-offerings/{id}', [CourseOfferingController::class, 'update']);
$router->post('/course-offerings/{id}/delete', [CourseOfferingController::class, 'destroy']);

$router->get('/course-offerings/{id}/sections', [CourseOfferingController::class, 'sectionIndex']);
$router->post('/course-offerings/{id}/sections', [CourseOfferingController::class, 'sectionStore']);
$router->post('/sections/{id}', [CourseOfferingController::class, 'sectionUpdate']);
$router->post('/sections/{id}/delete', [CourseOfferingController::class, 'sectionDestroy']);

// สมาชิกนิสิตและผู้รับผิดชอบประจำกลุ่มเรียน (Course Members & Section Staff)
$router->get('/sections/{id}/members', [SectionMemberController::class, 'memberIndex']);
$router->post('/sections/{id}/members', [SectionMemberController::class, 'memberStore']);
$router->post('/course-members/{id}', [SectionMemberController::class, 'memberUpdate']);
$router->post('/course-members/{id}/drop', [SectionMemberController::class, 'memberDrop']);
$router->get('/me/notifications', [MeController::class, 'notifications']);
$router->post('/me/notifications/{id}/read', [MeController::class, 'markNotificationRead']);
$router->post('/me/notifications/read-all', [MeController::class, 'markAllNotificationsRead']);
$router->get('/me/grading-summary', [GradingController::class, 'gradingSummary']);

$router->get('/sections/{id}/staff', [SectionMemberController::class, 'staffIndex']);
$router->post('/sections/{id}/staff', [SectionMemberController::class, 'staffStore']);
$router->get('/teachers/search', [SectionMemberController::class, 'searchTeachers']);
$router->post('/section-staff/{id}', [SectionMemberController::class, 'staffUpdate']);
$router->post('/section-staff/{id}/delete', [SectionMemberController::class, 'staffDestroy']);

// บทเรียน (Chapters)
$router->get('/courses/{id}/chapters', [ChapterController::class, 'index']);
$router->post('/courses/{id}/chapters', [ChapterController::class, 'store']);
$router->post('/chapters/{id}', [ChapterController::class, 'update']);

// แนวคิดหลักและแนวคิดย่อย (Main Concepts & Sub Concepts)
$router->get('/courses/{id}/main-concepts', [ConceptController::class, 'mainIndex']);
$router->post('/courses/{id}/main-concepts', [ConceptController::class, 'mainStore']);
$router->post('/main-concepts/{id}', [ConceptController::class, 'mainUpdate']);
$router->post('/main-concepts/{id}/delete', [ConceptController::class, 'mainDestroy']);

$router->get('/main-concepts/{id}/sub-concepts', [ConceptController::class, 'subIndex']);
$router->post('/main-concepts/{id}/sub-concepts', [ConceptController::class, 'subStore']);
$router->post('/sub-concepts/{id}', [ConceptController::class, 'subUpdate']);
$router->post('/sub-concepts/{id}/delete', [ConceptController::class, 'subDestroy']);

// เนื้อหาการเรียนและผูกแนวคิด (Learning Contents - ลำดับ 21)
$router->get('/courses/{id}/learning-contents', [LearningContentController::class, 'index']);
$router->post('/courses/{id}/learning-contents', [LearningContentController::class, 'store']);
$router->get('/learning-contents/{id}', [LearningContentController::class, 'show']);
$router->post('/learning-contents/{id}', [LearningContentController::class, 'update']);
$router->post('/learning-contents/{id}/delete', [LearningContentController::class, 'destroy']);

// คลังข้อสอบและระบบเวอร์ชันข้อสอบ (Questions & Versions - ลำดับ 22-23)
$router->get('/questions', [QuestionController::class, 'index']);
$router->post('/questions', [QuestionController::class, 'store']);
$router->post('/questions/import', [QuestionController::class, 'import']); // นำเข้าข้อสอบจากไฟล์ (ต้องอยู่ก่อน /questions/{id})
$router->get('/uploads/questions/{filename}', [QuestionController::class, 'serveImage']);
$router->post('/questions/upload-image', [QuestionController::class, 'uploadImage']);
$router->get('/questions/{id}', [QuestionController::class, 'show']);
$router->post('/questions/{id}', [QuestionController::class, 'update']);
$router->post('/questions/{id}/image', [QuestionController::class, 'uploadQuestionImage']);
$router->post('/questions/{id}/delete', [QuestionController::class, 'destroy']);
$router->get('/questions/{id}/versions', [QuestionController::class, 'versions']);
$router->post('/questions/{id}/versions/{versionId}', [QuestionController::class, 'deleteVersion']);

// สถานการณ์ข้อสอบและการผูกแนวคิดกับเวอร์ชันข้อสอบ (ลำดับ 26)
$router->get('/question-scenarios', [QuestionScenarioController::class, 'index']);
$router->post('/question-scenarios', [QuestionScenarioController::class, 'store']);
$router->get('/question-scenarios/{id}', [QuestionScenarioController::class, 'show']);
$router->post('/question-scenarios/{id}', [QuestionScenarioController::class, 'update']);
$router->get('/questions/{id}/versions/{versionId}/concepts', [QuestionScenarioController::class, 'getVersionConcepts']);
$router->post('/questions/{id}/versions/{versionId}/concepts', [QuestionScenarioController::class, 'syncVersionConcepts']);
$router->post('/questions/{id}/scenario', [QuestionScenarioController::class, 'attachScenario']);

// ชุดข้อสอบ (Exams, Exam Sections, Exam Questions - ลำดับ 27)
$router->get('/exams', [ExamController::class, 'index']);
$router->post('/exams', [ExamController::class, 'store']);
$router->get('/exams/{id}', [ExamController::class, 'show']);
$router->post('/exams/{id}', [ExamController::class, 'update']);
$router->post('/exams/{id}/sections', [ExamController::class, 'syncSections']);
$router->post('/exams/{id}/questions', [ExamController::class, 'syncQuestions']);

// Blueprint และการสุ่มข้อสอบ (ลำดับ 29)
$router->get('/exams/{id}/blueprint', [ExamBlueprintController::class, 'show']);
$router->post('/exams/{id}/blueprint', [ExamBlueprintController::class, 'store']);
$router->post('/exams/{id}/blueprint/preview', [ExamBlueprintController::class, 'preview']);
$router->post('/exams/{id}/blueprint/generate', [ExamBlueprintController::class, 'generate']);
$router->post('/courses/{id}/blueprint/preview', [ExamBlueprintController::class, 'previewByCourse']);

// ระบบเปลี่ยนเวอร์ชันข้อสอบระหว่างสอบ (ลำดับ 31)
$router->get('/exams/{id}/version-releases', [ExamVersionReleaseController::class, 'index']);
$router->post('/exams/{id}/version-releases', [ExamVersionReleaseController::class, 'store']);

// กำหนดเวลาและเผยแพร่ชุดสอบ (ลำดับ 32)
$router->post('/exams/{id}/schedule', [ExamScheduleController::class, 'updateSchedule']);
$router->get('/exams/{id}/publish-checklist', [ExamScheduleController::class, 'checklist']);
$router->post('/exams/{id}/publish', [ExamScheduleController::class, 'publish']);
$router->post('/exams/{id}/close', [ExamScheduleController::class, 'close']);

// สิทธิ์ผู้เข้าสอบและโควตา Grant (ลำดับ 34)
$router->get('/exams/{id}/eligibilities/candidates', [ExamEligibilityController::class, 'candidates']);
$router->get('/exams/{id}/eligibilities', [ExamEligibilityController::class, 'index']);
$router->post('/exams/{id}/eligibilities', [ExamEligibilityController::class, 'store']);
$router->post('/eligibilities/{id}/grants', [ExamEligibilityController::class, 'addGrant']);
$router->post('/eligibilities/{id}/revoke', [ExamEligibilityController::class, 'revoke']);
$router->post('/eligibility-grants/{id}/revoke', [ExamEligibilityController::class, 'revokeGrant']);

// รหัสเข้าสอบ 5 ตัวอักษร (ลำดับ 35)
$router->get('/exams/{id}/access-codes', [ExamAccessCodeController::class, 'index']);
$router->post('/exams/{id}/access-codes', [ExamAccessCodeController::class, 'store']);
$router->post('/access-codes/{id}/revoke', [ExamAccessCodeController::class, 'revoke']);

// การเข้าสอบ บันทึกคำตอบ และส่งข้อสอบของนิสิต (ลำดับ 37, 38, 39)
$router->post('/exams/{id}/attempts/start', [AttemptController::class, 'start']);
$router->get('/attempts/{id}', [AttemptController::class, 'show']);
$router->post('/attempts/{id}/resume', [AttemptController::class, 'resume']);
$router->post('/attempts/{id}/answers', [AttemptController::class, 'saveAnswer']);
$router->post('/attempts/{id}/submit', [AttemptController::class, 'submit']);

// กู้คืนเมื่อหลุดการเชื่อมต่อ (ลำดับ 41)
$router->get('/exams/{id}/attempts/active', [AttemptController::class, 'activeAttempt']);

// เวลาที่เหลือและการสลับหน้าจอในหน้าคุมสอบ
$router->post('/attempts/{id}/proctor-events', [AttemptController::class, 'logProctorEvent']);
$router->get('/attempts/{id}/proctor-status', [AttemptController::class, 'proctorStatus']);

// ตรวจปรนัย มอบหมายงานตรวจอัตนัย ให้คะแนน Rubric และประวัติแก้คะแนน (ลำดับ 42, 43, 45)
$router->post('/attempts/{id}/grade-objective', [GradingController::class, 'gradeObjective']);
$router->get('/exams/{id}/grading-assignments', [GradingController::class, 'indexAssignments']);
$router->get('/exams/{id}/grading-changes', [GradingController::class, 'gradingChanges']);
$router->post('/exams/{id}/grading-assignments', [GradingController::class, 'assignGrader']);
$router->post('/grading-assignments/{id}/status', [GradingController::class, 'updateAssignmentStatus']);
$router->post('/attempt-answers/{id}/rubric-grade', [GradingController::class, 'rubricGrade']);
$router->get('/attempt-answers/{id}/grading', [GradingController::class, 'showGrading']);
$router->get('/exams/{id}/essay-answers', [GradingController::class, 'essayAnswers']);

// รายงานคะแนนรายบุคคลและรายวิชา (ลำดับ 46)
$router->get('/reports/exams/{id}/scores', [ReportStatisticsController::class, 'examScores']);
$router->get('/reports/courses/{id}/scores', [ReportStatisticsController::class, 'courseScores']);

// สถิติข้อสอบและรอบ run (ลำดับ 47)
$router->post('/exams/{id}/statistics/calculate', [ReportStatisticsController::class, 'calculateStatistics']);
$router->get('/exams/{id}/statistics', [ReportStatisticsController::class, 'showStatistics']);
$router->post('/exam-statistics/{id}/set-current', [ReportStatisticsController::class, 'setCurrentRun']);

// ส่งออกรายงานเป็น CSV และ Excel (ลำดับ 49)
$router->get('/reports/exams/{id}/export', [ReportStatisticsController::class, 'exportExamScores']);

// ส่งออกคำตอบข้อสอบอัตนัยเป็นไฟล์ Word (FR-19)
$router->get('/reports/exams/{id}/subjective-export', [ReportStatisticsController::class, 'exportSubjectiveAnswersWord']);

// รายงานสรุปผลสอบและรายชื่อนิสิตต่ำกว่าเกณฑ์ (Admin & Academic Staff Reports)
$router->get('/api/admin/reports/exam-summary', [ReportStatisticsController::class, 'examSummary']);
$router->get('/api/admin/reports/at-risk-students', [ReportStatisticsController::class, 'atRiskStudents']);
$router->get('/api/reports/tracking-courses', [ReportStatisticsController::class, 'trackingCourses']);
$router->get('/api/admin/students/{id}/exam-results', [ReportStatisticsController::class, 'studentExamResults']);

// ประวัติการทำงาน audit_logs (ลำดับ 50)
$router->get('/audit-logs', [ReportStatisticsController::class, 'indexAuditLogs']);

// 1. กลุ่มหน้าแอดมิน (Admin)
$router->get('/admin/users',    [PageController::class, 'adminUsers']);
$router->get('/admin/roles',    [PageController::class, 'adminRoles']);
$router->get('/admin/students', [PageController::class, 'adminStudents']);
$router->get('/admin/news',     [PageController::class, 'adminNews']);
$router->get('/admin/settings', [PageController::class, 'adminSettings']);

// 2. กลุ่มหน้านิสิต (Student)
$router->get('/student/courses', [PageController::class, 'studentCourses']);
$router->get('/student/exams',   [PageController::class, 'studentExams']);
$router->get('/student/results', [PageController::class, 'studentResults']);
$router->get('/student/news',    [PageController::class, 'studentNews']);
$router->get('/student/profile', [PageController::class, 'studentProfile']);


// 4. กลุ่มหน้านำเข้าข้อมูลจาก Excel
$router->get('/import',          [PageController::class, 'importIndex']);
$router->get('/import/courses',  [PageController::class, 'importCourses']);
$router->get('/import/students', [PageController::class, 'importStudents']);
$router->get('/import/questions', [PageController::class, 'importQuestions']);

// ความยินยอมและบันทึกพิกัดระหว่างสอบ (FR-04)
$router->post('/exams/{id}/location-consents', [LocationConsentController::class, 'store']);
$router->post('/location-consents/{id}/revoke', [LocationConsentController::class, 'revoke']);
$router->post('/attempts/{id}/locations', [LocationConsentController::class, 'storeLocation']);

// ข้อมูลส่วนตัวของผู้ใช้ที่ล็อกอินอยู่ (Self-Service / Me API)
$router->get('/me/courses', [MeController::class, 'courses']);
$router->get('/me/courses/{id}/learning-contents', [MeController::class, 'courseLearningContents']);
$router->get('/me/exams', [MeController::class, 'exams']);
$router->get('/me/results', [MeController::class, 'results']);
$router->get('/me/results/{attemptId}', [MeController::class, 'resultDetail']);
$router->get('/announcements', [MeController::class, 'announcements']);
$router->get('/me/profile', [MeController::class, 'profile']);
$router->get('/me/teaching-sections', [MeController::class, 'teachingSections']);
$router->post('/me/password', [MeController::class, 'changePassword']);
$router->get('/uploads/avatars/{filename}', [MeController::class, 'serveAvatar']);
$router->post('/me/avatar', [MeController::class, 'uploadAvatar']);
$router->post('/me/avatar/delete', [MeController::class, 'deleteAvatar']);

// กลุ่ม API จัดการผู้ใช้ บทบาท และสิทธิ์ฝั่งแอดมิน (Admin Users & Roles API)
$router->get('/api/admin/users', [AdminUserRoleController::class, 'userIndex']);
$router->post('/api/admin/users', [AdminUserRoleController::class, 'userStore']);
$router->post('/api/admin/users/bulk-action', [AdminUserRoleController::class, 'bulkAction']);
$router->get('/api/admin/users/{id}/role-impact', [AdminUserRoleController::class, 'roleImpact']);
$router->post('/api/admin/users/{id}/reset-password', [AdminUserRoleController::class, 'resetPassword']);
$router->post('/api/admin/users/{id}', [AdminUserRoleController::class, 'userUpdate']);
$router->post('/api/admin/users/{id}/toggle-active', [AdminUserRoleController::class, 'userToggleActive']);
$router->post('/api/admin/users/{id}/delete', [AdminUserRoleController::class, 'userDestroy']);
$router->post('/api/admin/users/{id}/roles', [AdminUserRoleController::class, 'syncUserRoles']);
$router->get('/api/admin/students/graduation-batches', [AdminStudentController::class, 'graduationBatches']);
$router->post('/api/admin/students/graduate', [AdminStudentController::class, 'graduateBatch']);
$router->post('/api/admin/students/bulk-action', [AdminStudentController::class, 'bulkAction']);

$router->get('/api/admin/roles', [AdminUserRoleController::class, 'roleIndex']);
$router->get('/api/admin/permissions', [AdminUserRoleController::class, 'permissionIndex']);
$router->post('/api/admin/roles/{id}/permissions', [AdminUserRoleController::class, 'syncRolePermissions']);

// กลุ่ม API จัดการข่าวประกาศฝั่งแอดมิน (Admin Announcements API)
$router->get('/api/admin/announcements', [AdminAnnouncementController::class, 'index']);
$router->get('/api/admin/announcements/{id}', [AdminAnnouncementController::class, 'show']);
$router->post('/api/admin/announcements', [AdminAnnouncementController::class, 'store']);
$router->post('/api/admin/announcements/{id}', [AdminAnnouncementController::class, 'update']);
$router->post('/api/admin/announcements/{id}/delete', [AdminAnnouncementController::class, 'destroy']);

// กลุ่ม API ทะเบียนนิสิตและการเลื่อนชั้นปีฝั่งแอดมิน (Admin Students & Promotion API)
$router->get('/api/admin/students', [AdminStudentController::class, 'index']);
$router->get('/api/admin/students/lookup', [AdminStudentController::class, 'lookup']); // <--- วางตรงนี้
$router->get('/api/admin/students/promotion-batches', [AdminStudentController::class, 'promotionBatches']);
$router->post('/api/admin/students/promote', [AdminStudentController::class, 'promoteBatch']);
$router->post('/api/admin/students/bulk-action', [AdminStudentController::class, 'bulkAction']);
$router->get('/api/admin/students/{id}', [AdminStudentController::class, 'show']);
$router->post('/api/admin/students/{id}/sync-courses', [AdminStudentController::class, 'syncCourses']); // <--- วางตรงนี้
$router->post('/api/admin/students/{id}/enrollments', [AdminStudentController::class, 'storeEnrollment']);
$router->post('/api/admin/enrollments/{id}', [AdminStudentController::class, 'updateEnrollment']);

// กลุ่ม API ประวัติการเข้าสู่ระบบและเฝ้าระวัง Rate Limit ฝั่งแอดมิน (Admin Login Logs API)
$router->get('/api/admin/login-logs/summary', [AdminLoginLogController::class, 'summary']);
$router->get('/api/admin/login-logs', [AdminLoginLogController::class, 'index']);

// กลุ่ม API นำเข้ารายวิชาและนิสิตจากไฟล์ CSV / Excel (Import API)
$router->get('/api/import/courses/template', [ImportController::class, 'coursesTemplate']);
$router->post('/api/import/courses', [ImportController::class, 'importCourses']);
$router->get('/api/import/students/template', [ImportController::class, 'studentsTemplate']);
$router->post('/api/import/students', [ImportController::class, 'importStudents']);

// กลุ่ม API คำร้องขอสอบซ่อม (Exam Make-Up Requests API)
$router->get('/me/make-up-requests', [MakeUpRequestController::class, 'myIndex']);
$router->post('/me/make-up-requests', [MakeUpRequestController::class, 'myStore']);
$router->post('/me/make-up-requests/{id}/cancel', [MakeUpRequestController::class, 'myCancel']);

$router->get('/exams/{id}/make-up-requests', [MakeUpRequestController::class, 'examIndex']);
$router->post('/make-up-requests/{id}/review', [MakeUpRequestController::class, 'review']);

// กลุ่ม API ควบคุมห้องสอบระหว่างดำเนินการ (Exam Control Events API - FR-14)
$router->get('/exams/{id}/control-events', [ExamControlEventController::class, 'index']);
$router->post('/exams/{id}/control-events', [ExamControlEventController::class, 'store']);

// กลุ่ม API ผลการเรียนรู้ (Learning Outcomes API)
$router->get('/courses/{id}/learning-outcomes', [LearningOutcomeController::class, 'index']);
$router->post('/courses/{id}/learning-outcomes', [LearningOutcomeController::class, 'store']);
$router->post('/learning-outcomes/{id}', [LearningOutcomeController::class, 'update']);
$router->post('/learning-outcomes/{id}/delete', [LearningOutcomeController::class, 'destroy']);

$router->get('/questions/{id}/versions/{versionId}/learning-outcomes', [LearningOutcomeController::class, 'getVersionOutcomes']);
$router->post('/questions/{id}/versions/{versionId}/learning-outcomes', [LearningOutcomeController::class, 'syncVersionOutcomes']);

// กลุ่ม API รีเซ็ตรหัสผ่าน (Password Reset API)
$router->post('/forgot-password', [PasswordResetController::class, 'forgotPassword']);
$router->post('/reset-password', [PasswordResetController::class, 'resetPassword']);
$router->get('/reset-password', [PasswordResetController::class, 'redirectResetPage']);

// ลบชุดข้อสอบ (รองรับเรียกตรงผ่าน /exams/{id}/delete หรือส่ง _method=DELETE มาที่ /exams/{id})
$router->post('/exams/{id}/delete', [ExamController::class, 'destroy']);

// ลบสถานการณ์ข้อสอบ (รองรับเรียกตรงผ่าน /question-scenarios/{id}/delete   หรือส่ง _method=DELETE มาที่ /question-scenarios/{id})
$router->post('/question-scenarios/{id}/delete', [QuestionScenarioController::class, 'destroy']);

// อัปโหลดไฟล์เนื้อหาการเรียน (ข้อ 20)
$router->get('/uploads/learning-contents/{filename}', [LearningContentController::class, 'serveFile']);
$router->post('/learning-contents/{id}/upload', [LearningContentController::class, 'uploadFile']);

// กลุ่ม API ภาพรวมระบบสำหรับหน้า Dashboard แอดมิน
$router->get('/api/admin/dashboard/overview', [AdminDashboardController::class, 'overview']);
$router->get('/api/admin/dashboard/question-bank-summary', [AdminDashboardController::class, 'questionBankSummary']);

// กลุ่ม API ตั้งค่าระบบฝั่งแอดมิน (Admin System Settings API)
$router->get('/api/admin/settings', [AdminSettingController::class, 'index']);
$router->post('/api/admin/settings', [AdminSettingController::class, 'update']);

// health check endpoint สำหรับตรวจสอบสถานะของระบบ (FR-20)
$router->get('/health', [HomeController::class, 'health']);

//เส้นทางดูความคืบหน้าทางการเรียน/หลักสูตร
$router->get('/api/admin/students/{id}/progress', [AdminStudentController::class, 'progress']);
$router->get('/me/progress', [MeController::class, 'progress']);

// เส้นทางจัดการตารางเรียน
// ดูตารางเรียนของผู้ใช้ที่เข้าสู่ระบบ
$router->get('/me/schedule', [ClassScheduleController::class, 'mySchedule']);
// ดึงรายการตารางเรียนทั้งหมด
$router->get('/api/schedules', [ClassScheduleController::class, 'index']);
// เพิ่มรายการตารางเรียนใหม่
$router->post('/api/schedules', [ClassScheduleController::class, 'store']);
// แก้ไขรายการตารางเรียนตามรหัส
$router->post('/api/schedules/{id}', [ClassScheduleController::class, 'update']);
// ลบรายการตารางเรียนตามรหัส
$router->post('/api/schedules/{id}/delete', [ClassScheduleController::class, 'destroy']);
// ดูตารางสอนของอาจารย์ที่เข้าสู่ระบบ (อ่านอย่างเดียว)
$router->get('/me/teaching-schedule', [ClassScheduleController::class, 'myTeachingSchedule']);