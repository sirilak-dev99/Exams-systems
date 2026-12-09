# API Reference สำหรับทีม Frontend — Exam System

> อัปเดตจาก `code-exam-system/routes/web.php` ณ 9 ธันวาคม 2026 (Schema v4). เอกสารนี้เป็น **route index** พร้อมสรุปการใช้งาน Endpoint อัปเดตงานตรวจแบบเรียลไทม์ (`grading-changes`) และ `Idempotency-Key`. ตรวจ Controller Handler ก่อนผูก field ใน UI.

## การตั้งค่าเรียก API

- Base URL: `http://localhost/code-exam-system-starter/code-exam-system/public`
- Headers สำหรับ JSON: `Accept: application/json`, `Content-Type: application/json` (เมื่อส่ง JSON body)
- Header สำหรับกันบันทึกซ้ำ (Optional แต่แนะนำ): `Idempotency-Key: <unique-key>` ใช้กับ `POST /attempts/{id}/answers` และ `POST /attempts/{id}/submit`
- Session cookie ต้องถูกส่งต่อเนื่องตาม session ของผู้ใช้
- Router รองรับ `GET` และ `POST` เท่านั้น. ห้ามเรียก `PUT`, `PATCH`, `DELETE` เว้นแต่มีการเพิ่ม route และ dispatch รองรับในโค้ดก่อน
- JSON envelope: `{ "data": ..., "error": null }` เมื่อสำเร็จ; `{ "data": null, "error": { "code": "...", "message": "..." } }` เมื่อผิดพลาด. Shape ภายใน `data` ต้องดู Controller action

## การอัปเดตงานตรวจข้อเขียนแบบเรียลไทม์ (`GET /exams/{id}/grading-changes`)

แทนการดึง `essay-answers` และ `grading-assignments` ทั้งชุดซ้ำทุก 20 วินาที ให้เปลี่ยนมาใช้ Delta Polling ดังนี้:

1. **โหลดหน้าครั้งแรก:** ดึงข้อมูลเต็มตามเดิม แล้วเรียก `GET /exams/{id}/grading-changes` (ไม่ส่ง `since`) เพื่อรับค่า `data.server_time` เก็บไว้เป็น `lastSince`
2. **Polling ทุก 10–15 วินาที:** เรียก `GET /exams/{id}/grading-changes?since={lastSince}` แล้วอัปเดต `lastSince = data.server_time`
3. **Merge ข้อมูลเข้า State ของหน้าจอ:**
   - `data.assignments`: อัปเดตสถานะผู้ตรวจ (`assigned`, `in_progress`, `completed`, `reassigned`, `cancelled`) และชื่อผู้ตรวจ (`grader_name`) ตาม `attempt_answer_id`
   - `data.graded_answers`: อัปเดต `score`, `max_score`, `grader_id`, `graded_at` ตาม `attempt_answer_id`
   - `data.new_answers`: เพิ่มรายการคำตอบข้อเขียนใหม่ที่นิสิตเพิ่งส่งเข้ามา (`attempt_answer_id`, `grader_id`, `question_type`, `submitted_at`)
4. **สิทธิ์และความเป็นส่วนตัว:** ใช้สิทธิ์ `exam.manage` + `assertCanAccessExamId` และไม่ส่งชื่อ/รหัสนิสิตใน Response (รองรับ Blind Grading)

## Route Index

**รวม 189 routes / 34 controllers**

### หน้าแรก

| Method | Path | Handler |
|---|---|---|
| `GET` | `/` | `HomeController::index()` |

### Authentication & Session

| Method | Path | Handler |
|---|---|---|
| `GET` | `/login` | `AuthController::showLogin()` |
| `POST` | `/login` | `AuthController::login()` |
| `POST` | `/logout` | `AuthController::logout()` |

### คลังข้อสอบ

| Method | Path | Handler |
|---|---|---|
| `GET` | `/questions/create` | `QuestionController::create()` |
| `GET` | `/questions` | `QuestionController::index()` |
| `POST` | `/questions` | `QuestionController::store()` |
| `GET` | `/questions/{id}` | `QuestionController::show()` |
| `POST` | `/questions/{id}` | `QuestionController::update()` |
| `POST` | `/questions/{id}/delete` | `QuestionController::destroy()` |
| `GET` | `/questions/{id}/versions` | `QuestionController::versions()` |
| `POST` | `/questions/{id}/versions/{versionId}` | `QuestionController::deleteVersion()` |

### ชุดข้อสอบ

| Method | Path | Handler |
|---|---|---|
| `GET` | `/exams/create` | `ExamController::create()` |
| `POST` | `/exams/create` | `ExamController::store()` |
| `GET` | `/exams` | `ExamController::index()` |
| `POST` | `/exams` | `ExamController::store()` |
| `GET` | `/exams/{id}` | `ExamController::show()` |
| `POST` | `/exams/{id}` | `ExamController::update()` |
| `POST` | `/exams/{id}/sections` | `ExamController::syncSections()` |
| `POST` | `/exams/{id}/questions` | `ExamController::syncQuestions()` |
| `POST` | `/exams/{id}/delete` | `ExamController::destroy()` |

### หลักสูตรและรุ่นหลักสูตร

| Method | Path | Handler |
|---|---|---|
| `GET` | `/programs` | `ProgramController::index()` |
| `POST` | `/programs` | `ProgramController::store()` |
| `POST` | `/programs/{id}` | `ProgramController::update()` |
| `POST` | `/programs/{id}/delete` | `ProgramController::destroy()` |
| `GET` | `/programs/{id}/versions` | `ProgramController::versions()` |
| `POST` | `/programs/{id}/versions` | `ProgramController::storeVersion()` |

### กลุ่มวิชาและรายวิชา

| Method | Path | Handler |
|---|---|---|
| `GET` | `/course-groups` | `CourseController::groupIndex()` |
| `POST` | `/course-groups` | `CourseController::groupStore()` |
| `POST` | `/course-groups/{id}` | `CourseController::groupUpdate()` |
| `POST` | `/course-groups/{id}/delete` | `CourseController::groupDestroy()` |
| `GET` | `/courses` | `CourseController::index()` |
| `POST` | `/courses` | `CourseController::store()` |
| `POST` | `/courses/{id}` | `CourseController::update()` |
| `POST` | `/courses/{id}/delete` | `CourseController::destroy()` |

### ผูกรายวิชากับรุ่นหลักสูตร

| Method | Path | Handler |
|---|---|---|
| `GET` | `/program-versions/{id}/courses` | `ProgramVersionCourseController::index()` |
| `POST` | `/program-versions/{id}/courses` | `ProgramVersionCourseController::store()` |
| `POST` | `/program-version-courses/{id}` | `ProgramVersionCourseController::update()` |
| `POST` | `/program-version-courses/{id}/delete` | `ProgramVersionCourseController::destroy()` |

### ภาคเรียน

| Method | Path | Handler |
|---|---|---|
| `GET` | `/academic-terms` | `AcademicTermController::index()` |
| `POST` | `/academic-terms` | `AcademicTermController::store()` |
| `POST` | `/academic-terms/{id}` | `AcademicTermController::update()` |
| `POST` | `/academic-terms/{id}/delete` | `AcademicTermController::destroy()` |

### การเปิดสอนและกลุ่มเรียน

| Method | Path | Handler |
|---|---|---|
| `GET` | `/course-offerings` | `CourseOfferingController::index()` |
| `POST` | `/course-offerings` | `CourseOfferingController::store()` |
| `POST` | `/course-offerings/{id}` | `CourseOfferingController::update()` |
| `POST` | `/course-offerings/{id}/delete` | `CourseOfferingController::destroy()` |
| `GET` | `/course-offerings/{id}/sections` | `CourseOfferingController::sectionIndex()` |
| `POST` | `/course-offerings/{id}/sections` | `CourseOfferingController::sectionStore()` |
| `POST` | `/sections/{id}` | `CourseOfferingController::sectionUpdate()` |
| `POST` | `/sections/{id}/delete` | `CourseOfferingController::sectionDestroy()` |

### สมาชิกนิสิตและบุคลากรประจำกลุ่มเรียน

| Method | Path | Handler |
|---|---|---|
| `GET` | `/sections/{id}/members` | `SectionMemberController::memberIndex()` |
| `POST` | `/sections/{id}/members` | `SectionMemberController::memberStore()` |
| `POST` | `/course-members/{id}` | `SectionMemberController::memberUpdate()` |
| `POST` | `/course-members/{id}/drop` | `SectionMemberController::memberDrop()` |
| `GET` | `/sections/{id}/staff` | `SectionMemberController::staffIndex()` |
| `POST` | `/sections/{id}/staff` | `SectionMemberController::staffStore()` |
| `POST` | `/section-staff/{id}` | `SectionMemberController::staffUpdate()` |
| `POST` | `/section-staff/{id}/delete` | `SectionMemberController::staffDestroy()` |

### บทเรียน

| Method | Path | Handler |
|---|---|---|
| `GET` | `/courses/{id}/chapters` | `ChapterController::index()` |
| `POST` | `/courses/{id}/chapters` | `ChapterController::store()` |
| `POST` | `/chapters/{id}` | `ChapterController::update()` |

### แนวคิดหลักและแนวคิดย่อย

| Method | Path | Handler |
|---|---|---|
| `GET` | `/courses/{id}/main-concepts` | `ConceptController::mainIndex()` |
| `POST` | `/courses/{id}/main-concepts` | `ConceptController::mainStore()` |
| `POST` | `/main-concepts/{id}` | `ConceptController::mainUpdate()` |
| `POST` | `/main-concepts/{id}/delete` | `ConceptController::mainDestroy()` |
| `GET` | `/main-concepts/{id}/sub-concepts` | `ConceptController::subIndex()` |
| `POST` | `/main-concepts/{id}/sub-concepts` | `ConceptController::subStore()` |
| `POST` | `/sub-concepts/{id}` | `ConceptController::subUpdate()` |
| `POST` | `/sub-concepts/{id}/delete` | `ConceptController::subDestroy()` |

### เนื้อหาการเรียน

| Method | Path | Handler |
|---|---|---|
| `GET` | `/courses/{id}/learning-contents` | `LearningContentController::index()` |
| `POST` | `/courses/{id}/learning-contents` | `LearningContentController::store()` |
| `GET` | `/learning-contents/{id}` | `LearningContentController::show()` |
| `POST` | `/learning-contents/{id}` | `LearningContentController::update()` |
| `POST` | `/learning-contents/{id}/delete` | `LearningContentController::destroy()` |
| `POST` | `/learning-contents/{id}/upload` | `LearningContentController::uploadFile()` |

### สถานการณ์ข้อสอบและแนวคิดของเวอร์ชันข้อสอบ

| Method | Path | Handler |
|---|---|---|
| `GET` | `/question-scenarios` | `QuestionScenarioController::index()` |
| `POST` | `/question-scenarios` | `QuestionScenarioController::store()` |
| `GET` | `/question-scenarios/{id}` | `QuestionScenarioController::show()` |
| `POST` | `/question-scenarios/{id}` | `QuestionScenarioController::update()` |
| `GET` | `/questions/{id}/versions/{versionId}/concepts` | `QuestionScenarioController::getVersionConcepts()` |
| `POST` | `/questions/{id}/versions/{versionId}/concepts` | `QuestionScenarioController::syncVersionConcepts()` |
| `POST` | `/questions/{id}/scenario` | `QuestionScenarioController::attachScenario()` |
| `POST` | `/question-scenarios/{id}/delete` | `QuestionScenarioController::destroy()` |

### Blueprint และการสุ่มข้อสอบ

| Method | Path | Handler |
|---|---|---|
| `GET` | `/exams/{id}/blueprint` | `ExamBlueprintController::show()` |
| `POST` | `/exams/{id}/blueprint` | `ExamBlueprintController::store()` |
| `POST` | `/exams/{id}/blueprint/preview` | `ExamBlueprintController::preview()` |
| `POST` | `/exams/{id}/blueprint/generate` | `ExamBlueprintController::generate()` |

### การเผยแพร่เวอร์ชันข้อสอบ

| Method | Path | Handler |
|---|---|---|
| `GET` | `/exams/{id}/version-releases` | `ExamVersionReleaseController::index()` |
| `POST` | `/exams/{id}/version-releases` | `ExamVersionReleaseController::store()` |

### กำหนดเวลาและเผยแพร่ชุดสอบ

| Method | Path | Handler |
|---|---|---|
| `POST` | `/exams/{id}/schedule` | `ExamScheduleController::updateSchedule()` |
| `GET` | `/exams/{id}/publish-checklist` | `ExamScheduleController::checklist()` |
| `POST` | `/exams/{id}/publish` | `ExamScheduleController::publish()` |
| `POST` | `/exams/{id}/close` | `ExamScheduleController::close()` |

### สิทธิ์ผู้เข้าสอบและ Grant

| Method | Path | Handler |
|---|---|---|
| `GET` | `/exams/{id}/eligibilities/candidates` | `ExamEligibilityController::candidates()` |
| `GET` | `/exams/{id}/eligibilities` | `ExamEligibilityController::index()` |
| `POST` | `/exams/{id}/eligibilities` | `ExamEligibilityController::store()` |
| `POST` | `/eligibilities/{id}/grants` | `ExamEligibilityController::addGrant()` |
| `POST` | `/eligibilities/{id}/revoke` | `ExamEligibilityController::revoke()` |
| `POST` | `/eligibility-grants/{id}/revoke` | `ExamEligibilityController::revokeGrant()` |

### รหัสเข้าสอบ

| Method | Path | Handler |
|---|---|---|
| `GET` | `/exams/{id}/access-codes` | `ExamAccessCodeController::index()` |
| `POST` | `/exams/{id}/access-codes` | `ExamAccessCodeController::store()` |
| `POST` | `/access-codes/{id}/revoke` | `ExamAccessCodeController::revoke()` |

### การเข้าสอบและบันทึกคำตอบ

| Method | Path | Handler |
|---|---|---|
| `POST` | `/exams/{id}/attempts/start` | `AttemptController::start()` |
| `GET` | `/attempts/{id}` | `AttemptController::show()` |
| `POST` | `/attempts/{id}/resume` | `AttemptController::resume()` |
| `POST` | `/attempts/{id}/answers` | `AttemptController::saveAnswer()` |
| `POST` | `/attempts/{id}/submit` | `AttemptController::submit()` |
| `GET` | `/exams/{id}/attempts/active` | `AttemptController::activeAttempt()` |

### การตรวจและให้คะแนน

| Method | Path | Handler |
|---|---|---|
| `POST` | `/attempts/{id}/grade-objective` | `GradingController::gradeObjective()` |
| `GET` | `/exams/{id}/grading-assignments` | `GradingController::indexAssignments()` |
| `POST` | `/exams/{id}/grading-assignments` | `GradingController::assignGrader()` |
| `POST` | `/grading-assignments/{id}/status` | `GradingController::updateAssignmentStatus()` |
| `POST` | `/attempt-answers/{id}/rubric-grade` | `GradingController::rubricGrade()` |
| `GET` | `/attempt-answers/{id}/grading` | `GradingController::showGrading()` |
| `GET` | `/exams/{id}/essay-answers` | `GradingController::essayAnswers()` |
| `GET` | `/exams/{id}/grading-changes` | `GradingController::gradingChanges()` |

### รายงาน สถิติ และ Audit Logs

| Method | Path | Handler |
|---|---|---|
| `GET` | `/reports/exams/{id}/scores` | `ReportStatisticsController::examScores()` |
| `GET` | `/reports/courses/{id}/scores` | `ReportStatisticsController::courseScores()` |
| `POST` | `/exams/{id}/statistics/calculate` | `ReportStatisticsController::calculateStatistics()` |
| `GET` | `/exams/{id}/statistics` | `ReportStatisticsController::showStatistics()` |
| `POST` | `/exam-statistics/{id}/set-current` | `ReportStatisticsController::setCurrentRun()` |
| `GET` | `/reports/exams/{id}/export` | `ReportStatisticsController::exportExamScores()` |
| `GET` | `/reports/exams/{id}/subjective-export` | `ReportStatisticsController::exportSubjectiveAnswersWord()` |
| `GET` | `/audit-logs` | `ReportStatisticsController::indexAuditLogs()` |

### หน้าเว็บตามบทบาทและหน้านำเข้าข้อมูล

| Method | Path | Handler |
|---|---|---|
| `GET` | `/admin/users` | `PageController::adminUsers()` |
| `GET` | `/admin/roles` | `PageController::adminRoles()` |
| `GET` | `/admin/students` | `PageController::adminStudents()` |
| `GET` | `/admin/news` | `PageController::adminNews()` |
| `GET` | `/admin/settings` | `PageController::adminSettings()` |
| `GET` | `/student/courses` | `PageController::studentCourses()` |
| `GET` | `/student/exams` | `PageController::studentExams()` |
| `GET` | `/student/results` | `PageController::studentResults()` |
| `GET` | `/student/news` | `PageController::studentNews()` |
| `GET` | `/student/profile` | `PageController::studentProfile()` |
| `GET` | `/import` | `PageController::importIndex()` |
| `GET` | `/import/courses` | `PageController::importCourses()` |
| `GET` | `/import/students` | `PageController::importStudents()` |

### ความยินยอมและพิกัดระหว่างสอบ

| Method | Path | Handler |
|---|---|---|
| `POST` | `/exams/{id}/location-consents` | `LocationConsentController::store()` |
| `POST` | `/location-consents/{id}/revoke` | `LocationConsentController::revoke()` |
| `POST` | `/attempts/{id}/locations` | `LocationConsentController::storeLocation()` |

### Student Self-Service

| Method | Path | Handler |
|---|---|---|
| `GET` | `/me/courses` | `MeController::courses()` |
| `GET` | `/me/courses/{id}/learning-contents` | `MeController::courseLearningContents()` |
| `GET` | `/me/exams` | `MeController::exams()` |
| `GET` | `/me/results` | `MeController::results()` |
| `GET` | `/me/results/{attemptId}` | `MeController::resultDetail()` |
| `GET` | `/announcements` | `MeController::announcements()` |
| `GET` | `/me/profile` | `MeController::profile()` |

### Admin: ผู้ใช้ บทบาท และสิทธิ์

| Method | Path | Handler |
|---|---|---|
| `GET` | `/api/admin/users` | `AdminUserRoleController::userIndex()` |
| `POST` | `/api/admin/users` | `AdminUserRoleController::userStore()` |
| `POST` | `/api/admin/users/{id}` | `AdminUserRoleController::userUpdate()` |
| `POST` | `/api/admin/users/{id}/toggle-active` | `AdminUserRoleController::userToggleActive()` |
| `POST` | `/api/admin/users/{id}/delete` | `AdminUserRoleController::userDestroy()` |
| `POST` | `/api/admin/users/{id}/roles` | `AdminUserRoleController::syncUserRoles()` |
| `GET` | `/api/admin/roles` | `AdminUserRoleController::roleIndex()` |
| `GET` | `/api/admin/permissions` | `AdminUserRoleController::permissionIndex()` |
| `POST` | `/api/admin/roles/{id}/permissions` | `AdminUserRoleController::syncRolePermissions()` |

### Admin: ข่าวประกาศ

| Method | Path | Handler |
|---|---|---|
| `GET` | `/api/admin/announcements` | `AdminAnnouncementController::index()` |
| `GET` | `/api/admin/announcements/{id}` | `AdminAnnouncementController::show()` |
| `POST` | `/api/admin/announcements` | `AdminAnnouncementController::store()` |
| `POST` | `/api/admin/announcements/{id}` | `AdminAnnouncementController::update()` |
| `POST` | `/api/admin/announcements/{id}/delete` | `AdminAnnouncementController::destroy()` |

### Admin: ทะเบียนนิสิตและเลื่อนชั้นปี

| Method | Path | Handler |
|---|---|---|
| `GET` | `/api/admin/students` | `AdminStudentController::index()` |
| `GET` | `/api/admin/students/promotion-batches` | `AdminStudentController::promotionBatches()` |
| `POST` | `/api/admin/students/promote` | `AdminStudentController::promoteBatch()` |
| `GET` | `/api/admin/students/{id}` | `AdminStudentController::show()` |
| `POST` | `/api/admin/students/{id}/enrollments` | `AdminStudentController::storeEnrollment()` |
| `POST` | `/api/admin/enrollments/{id}` | `AdminStudentController::updateEnrollment()` |

### Admin: ประวัติ Login

| Method | Path | Handler |
|---|---|---|
| `GET` | `/api/admin/login-logs/summary` | `AdminLoginLogController::summary()` |
| `GET` | `/api/admin/login-logs` | `AdminLoginLogController::index()` |

### Import API

| Method | Path | Handler |
|---|---|---|
| `GET` | `/api/import/courses/template` | `ImportController::coursesTemplate()` |
| `POST` | `/api/import/courses` | `ImportController::importCourses()` |
| `GET` | `/api/import/students/template` | `ImportController::studentsTemplate()` |
| `POST` | `/api/import/students` | `ImportController::importStudents()` |

### คำร้องขอสอบซ่อม

| Method | Path | Handler |
|---|---|---|
| `GET` | `/me/make-up-requests` | `MakeUpRequestController::myIndex()` |
| `POST` | `/me/make-up-requests` | `MakeUpRequestController::myStore()` |
| `POST` | `/me/make-up-requests/{id}/cancel` | `MakeUpRequestController::myCancel()` |
| `GET` | `/exams/{id}/make-up-requests` | `MakeUpRequestController::examIndex()` |
| `POST` | `/make-up-requests/{id}/review` | `MakeUpRequestController::review()` |

### เหตุการณ์ควบคุมห้องสอบ

| Method | Path | Handler |
|---|---|---|
| `GET` | `/exams/{id}/control-events` | `ExamControlEventController::index()` |
| `POST` | `/exams/{id}/control-events` | `ExamControlEventController::store()` |

### ผลการเรียนรู้

| Method | Path | Handler |
|---|---|---|
| `GET` | `/courses/{id}/learning-outcomes` | `LearningOutcomeController::index()` |
| `POST` | `/courses/{id}/learning-outcomes` | `LearningOutcomeController::store()` |
| `POST` | `/learning-outcomes/{id}` | `LearningOutcomeController::update()` |
| `POST` | `/learning-outcomes/{id}/delete` | `LearningOutcomeController::destroy()` |
| `GET` | `/questions/{id}/versions/{versionId}/learning-outcomes` | `LearningOutcomeController::getVersionOutcomes()` |
| `POST` | `/questions/{id}/versions/{versionId}/learning-outcomes` | `LearningOutcomeController::syncVersionOutcomes()` |

### รีเซ็ตรหัสผ่าน

| Method | Path | Handler |
|---|---|---|
| `POST` | `/forgot-password` | `PasswordResetController::forgotPassword()` |
| `POST` | `/reset-password` | `PasswordResetController::resetPassword()` |

## ข้อผิดพลาดในคู่มือเดิมที่แก้แล้ว

| เดิม (ไม่ตรงกับ Routes) | ใช้ตามโค้ดปัจจุบัน |
|---|---|
| `POST /exams/{id}/attempts` | `POST /exams/{id}/attempts/start` |
| `PUT /attempts/{id}/answers` | `POST /attempts/{id}/answers` |
| `GET /exams/{id}/submissions` | ไม่พบ route นี้; ใช้ `GET /exams/{id}/grading-assignments`, `GET /exams/{id}/essay-answers` และ `GET /exams/{id}/grading-changes` |
| `PATCH /attempt-answers/{id}/score` | `POST /attempt-answers/{id}/rubric-grade` |
| ใช้ `_method=DELETE` | Router ไม่รองรับ method override; ใช้ POST endpoint ที่ระบุ เช่น `/delete`, `/drop`, `/revoke` |

## Checklist ก่อนเชื่อมหน้าจอ

1. เปิด Controller action ของ endpoint นั้น แล้วตรวจชื่อ request fields และ query parameters
2. ตรวจ permission/role ภายใน action (อย่าอนุมานจากชื่อหน้า)
3. ตรวจ response `data` และ error codes จาก action จริง
4. ส่ง Session cookie และ CSRF token เมื่อ action กำหนดให้ตรวจ
5. หาก API เปลี่ยน ให้แก้ route, controller และเอกสารใน commit เดียวกัน