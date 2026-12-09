# API Contract — Exam System (อ้างอิง Routes ปัจจุบัน)

> **สถานะเอกสาร:** ปรับปรุงล่าสุด ณ 9 ธันวาคม 2026 (อัปเดตจาก `code-exam-system/routes/web.php` และ Schema v4)  
> **แหล่งอ้างอิงหลัก:** Route declarations จำนวน **189 routes** ครอบคลุม **34 controllers**. ตารางด้านล่างระบุ Method, Path และ Handler ตามโค้ด ไม่ได้อนุมาน endpoint ที่ไม่มีใน Router.

## 1. Base URL และการเรียกใช้งาน

- Development Base URL: `http://localhost/code-exam-system-starter/code-exam-system/public`
- ส่ง JSON request: `Accept: application/json` (หรือ `X-Requested-With: XMLHttpRequest`). `Security::wantsJson()` ยังพิจารณา URI ที่มี `/api/` ด้วย
- Session-based authentication: ระบบใช้ Session ตาม `Security::isAuthenticated()` / `Security::requireLogin()`; endpoint ที่บังคับ login จะตอบ JSON `401 UNAUTHORIZED` เมื่อ request ถูกจำแนกเป็น JSON มิฉะนั้นอาจ redirect ไปหน้า Login
- Permission/Roles: การตรวจสิทธิ์อยู่ใน Controller และ `Security`; **อย่าถือว่า route ที่มีอยู่แปลว่าผู้ใช้ทุก role เรียกได้**. ตรวจ controller action ก่อนกำหนด permission ให้หน้าจอ
- Request body: Controller ใช้ helper `readInput()` ในแต่ละ action; รูปแบบ JSON/form และชื่อ field ต้องยึดจาก action นั้น ไม่ควรเดาจากชื่อ route
- CSRF: บาง action เรียก `verifyCsrfIfWeb()`; ตรวจ controller ราย action ก่อนสรุปว่าต้องส่ง token หรือไม่
- Idempotency-Key: `POST /attempts/{id}/answers` และ `POST /attempts/{id}/submit` รองรับ Header `Idempotency-Key` เพื่อป้องกันการบันทึกซ้ำจากเครือข่ายหรือการกดซ้ำ (คืน `409 IDEMPOTENCY_KEY_CONFLICT` หากใช้คีย์เดิมกับ Payload ที่ต่างกัน)
- Router ปัจจุบันประกาศรองรับเพียง `GET` และ `POST` (`core/Router.php`). ไม่มีการลงทะเบียน `PUT`, `PATCH`, `DELETE` โดยตรง และ Router ไม่มี method-override dispatch. การลบที่มีอยู่จึงเป็น `POST .../delete`, `POST .../drop`, `POST .../revoke` ฯลฯ ตามตารางจริง
- Response JSON ที่ helper ของ Controller/Security ใช้เป็น envelope `{ "data": ..., "error": ... }`; แต่ payload ภายใน `data`, HTTP status และ error codes แตกต่างกันตาม action. ห้ามนำตัวอย่าง response เดิมไปใช้แทนสัญญาของทุก endpoint
- วันที่/เวลา: ตรวจรูปแบบที่ action/model ใช้จริงก่อนส่ง; อย่าบังคับ timezone/format กลางจากเอกสารนี้หาก action ไม่ได้กำหนด

## 2. JSON Envelope

รูปแบบที่พบใน helper ของระบบ:

**สำเร็จ**
```json
{"data": {"...": "payload ของ action"}, "error": null}
```

**ผิดพลาด**
```json
{"data": null, "error": {"code": "ERROR_CODE", "message": "รายละเอียด"}}
```

ตัวอย่าง status ที่ยืนยันได้จากโค้ดบาง action ได้แก่ `200`, `201`, `400`, `401`, `403`, `404`, `409`, `422`, `429`; ไม่ควรสรุปว่าแต่ละ endpoint ใช้ status เหล่านี้ทั้งหมดโดยไม่อ่าน action นั้น

## 3. Route Inventory — Source of Truth

> รายการต่อไปนี้คัดจาก `routes/web.php` ตามลำดับการประกาศ. `{id}`, `{versionId}`, `{attemptId}` เป็น path parameter ไม่ใช่ชื่อ field ใน body.

### หน้าแรก — `HomeController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/` | `HomeController::index()` |

### Authentication & Session — `AuthController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/login` | `AuthController::showLogin()` |
| `POST` | `/login` | `AuthController::login()` |
| `POST` | `/logout` | `AuthController::logout()` |

### คลังข้อสอบ — `QuestionController`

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

### ชุดข้อสอบ — `ExamController`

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

### หลักสูตรและรุ่นหลักสูตร — `ProgramController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/programs` | `ProgramController::index()` |
| `POST` | `/programs` | `ProgramController::store()` |
| `POST` | `/programs/{id}` | `ProgramController::update()` |
| `POST` | `/programs/{id}/delete` | `ProgramController::destroy()` |
| `GET` | `/programs/{id}/versions` | `ProgramController::versions()` |
| `POST` | `/programs/{id}/versions` | `ProgramController::storeVersion()` |

### กลุ่มวิชาและรายวิชา — `CourseController`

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

### ผูกรายวิชากับรุ่นหลักสูตร — `ProgramVersionCourseController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/program-versions/{id}/courses` | `ProgramVersionCourseController::index()` |
| `POST` | `/program-versions/{id}/courses` | `ProgramVersionCourseController::store()` |
| `POST` | `/program-version-courses/{id}` | `ProgramVersionCourseController::update()` |
| `POST` | `/program-version-courses/{id}/delete` | `ProgramVersionCourseController::destroy()` |

### ภาคเรียน — `AcademicTermController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/academic-terms` | `AcademicTermController::index()` |
| `POST` | `/academic-terms` | `AcademicTermController::store()` |
| `POST` | `/academic-terms/{id}` | `AcademicTermController::update()` |
| `POST` | `/academic-terms/{id}/delete` | `AcademicTermController::destroy()` |

### การเปิดสอนและกลุ่มเรียน — `CourseOfferingController`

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

### สมาชิกนิสิตและบุคลากรประจำกลุ่มเรียน — `SectionMemberController`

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

### บทเรียน — `ChapterController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/courses/{id}/chapters` | `ChapterController::index()` |
| `POST` | `/courses/{id}/chapters` | `ChapterController::store()` |
| `POST` | `/chapters/{id}` | `ChapterController::update()` |

### แนวคิดหลักและแนวคิดย่อย — `ConceptController`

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

### เนื้อหาการเรียน — `LearningContentController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/courses/{id}/learning-contents` | `LearningContentController::index()` |
| `POST` | `/courses/{id}/learning-contents` | `LearningContentController::store()` |
| `GET` | `/learning-contents/{id}` | `LearningContentController::show()` |
| `POST` | `/learning-contents/{id}` | `LearningContentController::update()` |
| `POST` | `/learning-contents/{id}/delete` | `LearningContentController::destroy()` |
| `POST` | `/learning-contents/{id}/upload` | `LearningContentController::uploadFile()` |

### สถานการณ์ข้อสอบและแนวคิดของเวอร์ชันข้อสอบ — `QuestionScenarioController`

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

### Blueprint และการสุ่มข้อสอบ — `ExamBlueprintController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/exams/{id}/blueprint` | `ExamBlueprintController::show()` |
| `POST` | `/exams/{id}/blueprint` | `ExamBlueprintController::store()` |
| `POST` | `/exams/{id}/blueprint/preview` | `ExamBlueprintController::preview()` |
| `POST` | `/exams/{id}/blueprint/generate` | `ExamBlueprintController::generate()` |

### การเผยแพร่เวอร์ชันข้อสอบ — `ExamVersionReleaseController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/exams/{id}/version-releases` | `ExamVersionReleaseController::index()` |
| `POST` | `/exams/{id}/version-releases` | `ExamVersionReleaseController::store()` |

### กำหนดเวลาและเผยแพร่ชุดสอบ — `ExamScheduleController`

| Method | Path | Handler |
|---|---|---|
| `POST` | `/exams/{id}/schedule` | `ExamScheduleController::updateSchedule()` |
| `GET` | `/exams/{id}/publish-checklist` | `ExamScheduleController::checklist()` |
| `POST` | `/exams/{id}/publish` | `ExamScheduleController::publish()` |
| `POST` | `/exams/{id}/close` | `ExamScheduleController::close()` |

### สิทธิ์ผู้เข้าสอบและ Grant — `ExamEligibilityController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/exams/{id}/eligibilities/candidates` | `ExamEligibilityController::candidates()` |
| `GET` | `/exams/{id}/eligibilities` | `ExamEligibilityController::index()` |
| `POST` | `/exams/{id}/eligibilities` | `ExamEligibilityController::store()` |
| `POST` | `/eligibilities/{id}/grants` | `ExamEligibilityController::addGrant()` |
| `POST` | `/eligibilities/{id}/revoke` | `ExamEligibilityController::revoke()` |
| `POST` | `/eligibility-grants/{id}/revoke` | `ExamEligibilityController::revokeGrant()` |

### รหัสเข้าสอบ — `ExamAccessCodeController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/exams/{id}/access-codes` | `ExamAccessCodeController::index()` |
| `POST` | `/exams/{id}/access-codes` | `ExamAccessCodeController::store()` |
| `POST` | `/access-codes/{id}/revoke` | `ExamAccessCodeController::revoke()` |

### การเข้าสอบและบันทึกคำตอบ — `AttemptController`

| Method | Path | Handler |
|---|---|---|
| `POST` | `/exams/{id}/attempts/start` | `AttemptController::start()` |
| `GET` | `/attempts/{id}` | `AttemptController::show()` |
| `POST` | `/attempts/{id}/resume` | `AttemptController::resume()` |
| `POST` | `/attempts/{id}/answers` | `AttemptController::saveAnswer()` |
| `POST` | `/attempts/{id}/submit` | `AttemptController::submit()` |
| `GET` | `/exams/{id}/attempts/active` | `AttemptController::activeAttempt()` |

### การตรวจและให้คะแนน — `GradingController`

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

### รายงาน สถิติ และ Audit Logs — `ReportStatisticsController`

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

### หน้าเว็บตามบทบาทและหน้านำเข้าข้อมูล — `PageController`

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

### ความยินยอมและพิกัดระหว่างสอบ — `LocationConsentController`

| Method | Path | Handler |
|---|---|---|
| `POST` | `/exams/{id}/location-consents` | `LocationConsentController::store()` |
| `POST` | `/location-consents/{id}/revoke` | `LocationConsentController::revoke()` |
| `POST` | `/attempts/{id}/locations` | `LocationConsentController::storeLocation()` |

### Student Self-Service — `MeController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/me/courses` | `MeController::courses()` |
| `GET` | `/me/courses/{id}/learning-contents` | `MeController::courseLearningContents()` |
| `GET` | `/me/exams` | `MeController::exams()` |
| `GET` | `/me/results` | `MeController::results()` |
| `GET` | `/me/results/{attemptId}` | `MeController::resultDetail()` |
| `GET` | `/announcements` | `MeController::announcements()` |
| `GET` | `/me/profile` | `MeController::profile()` |

### Admin: ผู้ใช้ บทบาท และสิทธิ์ — `AdminUserRoleController`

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

### Admin: ข่าวประกาศ — `AdminAnnouncementController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/api/admin/announcements` | `AdminAnnouncementController::index()` |
| `GET` | `/api/admin/announcements/{id}` | `AdminAnnouncementController::show()` |
| `POST` | `/api/admin/announcements` | `AdminAnnouncementController::store()` |
| `POST` | `/api/admin/announcements/{id}` | `AdminAnnouncementController::update()` |
| `POST` | `/api/admin/announcements/{id}/delete` | `AdminAnnouncementController::destroy()` |

### Admin: ทะเบียนนิสิตและเลื่อนชั้นปี — `AdminStudentController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/api/admin/students` | `AdminStudentController::index()` |
| `GET` | `/api/admin/students/promotion-batches` | `AdminStudentController::promotionBatches()` |
| `POST` | `/api/admin/students/promote` | `AdminStudentController::promoteBatch()` |
| `GET` | `/api/admin/students/{id}` | `AdminStudentController::show()` |
| `POST` | `/api/admin/students/{id}/enrollments` | `AdminStudentController::storeEnrollment()` |
| `POST` | `/api/admin/enrollments/{id}` | `AdminStudentController::updateEnrollment()` |

### Admin: ประวัติ Login — `AdminLoginLogController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/api/admin/login-logs/summary` | `AdminLoginLogController::summary()` |
| `GET` | `/api/admin/login-logs` | `AdminLoginLogController::index()` |

### Import API — `ImportController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/api/import/courses/template` | `ImportController::coursesTemplate()` |
| `POST` | `/api/import/courses` | `ImportController::importCourses()` |
| `GET` | `/api/import/students/template` | `ImportController::studentsTemplate()` |
| `POST` | `/api/import/students` | `ImportController::importStudents()` |

### คำร้องขอสอบซ่อม — `MakeUpRequestController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/me/make-up-requests` | `MakeUpRequestController::myIndex()` |
| `POST` | `/me/make-up-requests` | `MakeUpRequestController::myStore()` |
| `POST` | `/me/make-up-requests/{id}/cancel` | `MakeUpRequestController::myCancel()` |
| `GET` | `/exams/{id}/make-up-requests` | `MakeUpRequestController::examIndex()` |
| `POST` | `/make-up-requests/{id}/review` | `MakeUpRequestController::review()` |

### เหตุการณ์ควบคุมห้องสอบ — `ExamControlEventController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/exams/{id}/control-events` | `ExamControlEventController::index()` |
| `POST` | `/exams/{id}/control-events` | `ExamControlEventController::store()` |

### ผลการเรียนรู้ — `LearningOutcomeController`

| Method | Path | Handler |
|---|---|---|
| `GET` | `/courses/{id}/learning-outcomes` | `LearningOutcomeController::index()` |
| `POST` | `/courses/{id}/learning-outcomes` | `LearningOutcomeController::store()` |
| `POST` | `/learning-outcomes/{id}` | `LearningOutcomeController::update()` |
| `POST` | `/learning-outcomes/{id}/delete` | `LearningOutcomeController::destroy()` |
| `GET` | `/questions/{id}/versions/{versionId}/learning-outcomes` | `LearningOutcomeController::getVersionOutcomes()` |
| `POST` | `/questions/{id}/versions/{versionId}/learning-outcomes` | `LearningOutcomeController::syncVersionOutcomes()` |

### รีเซ็ตรหัสผ่าน — `PasswordResetController`

| Method | Path | Handler |
|---|---|---|
| `POST` | `/forgot-password` | `PasswordResetController::forgotPassword()` |
| `POST` | `/reset-password` | `PasswordResetController::resetPassword()` |

## 4. รายละเอียด Endpoint ใหม่: `GET /exams/{id}/grading-changes` (Delta Polling)

ใช้สำหรับอัปเดตสถานะงานตรวจข้อเขียนแบบเรียลไทม์ (แนะนำให้ Polling ทุก 10–15 วินาทีขณะเปิดหน้าจัดการผู้ตรวจ, แท็บข้อเขียนในรายงานผล หรือหน้าตรวจข้อเขียน) โดยคืนเฉพาะรายการที่เปลี่ยนแปลงตั้งแต่เวลา `since` และ **ไม่ส่งข้อมูลชื่อ/รหัสนิสิต** (Blind Grading)

- **Permission:** `exam.manage` + `assertCanAccessExamId($examId)`
- **Query Parameter:**
  - `since` (optional): เวลาอ้างอิงในรูปแบบ ISO-8601 (`2026-12-09T14:00:31`) หรือ `Y-m-d H:i:s`
  - หากไม่ส่ง `since` ระบบจะคืน `server_time` ปัจจุบันจากฐานข้อมูลพร้อม array ว่าง เพื่อใช้เป็นค่าเริ่มต้นสำหรับรอบถัดไป
  - หากรูปแบบเวลาไม่ถูกต้อง คืน `422 INVALID_SINCE`
- **เงื่อนไขการดึงข้อมูล:** ใช้ `>= :since` เพื่อไม่ให้พลาดเหตุการณ์ที่เกิดขึ้นภายในวินาทีเดียวกันกับ `server_time` (ฝั่งหน้าเว็บสามารถ merge ทับตาม `attempt_answer_id` ได้ปลอดภัย)

**ตัวอย่าง Response (`200 OK`)**
```json
{
  "data": {
    "exams_id": 25,
    "server_time": "2026-12-09T14:04:58",
    "assignments": [
      {
        "id_grading_assignments": 10,
        "attempt_answer_id": 21,
        "grader_id": 2,
        "grader_name": "ผศ.ดร.ทดสอบ",
        "status": "in_progress",
        "updated_at": "2026-12-09 14:04:55"
      }
    ],
    "graded_answers": [
      {
        "attempt_answer_id": 21,
        "score": "1.00",
        "max_score": "10.00",
        "grader_id": 2,
        "graded_at": "2026-12-09 14:04:57"
      }
    ],
    "new_answers": [
      {
        "attempt_answer_id": 25,
        "grader_id": null,
        "question_type": "essay",
        "submitted_at": "2026-12-09 14:04:56"
      }
    ]
  },
  "error": null
}
```

## 5. จุดที่เอกสารเดิมต้องแก้ (Breaking Documentation Mismatches)

รายการต่อไปนี้เป็นความต่างที่ตรวจพบระหว่างเอกสาร API Frontend เดิมกับ `routes/web.php`:

1. เริ่มสอบใช้ `POST /exams/{id}/attempts/start` ไม่ใช่ `POST /exams/{id}/attempts`.
2. บันทึกคำตอบใช้ `POST /attempts/{id}/answers` ไม่ใช่ `PUT`.
3. การ resume ใช้ `POST /attempts/{id}/resume` และดู attempt ใช้ `GET /attempts/{id}`.
4. ไม่มี `GET /exams/{id}/submissions`; รายการตรวจที่ประกาศจริงคือ `GET /exams/{id}/grading-assignments`, `GET /exams/{id}/essay-answers` และ `GET /exams/{id}/grading-changes`.
5. ไม่มี `PATCH /attempt-answers/{id}/score`; ใช้ `POST /attempt-answers/{id}/rubric-grade` และ `GET /attempt-answers/{id}/grading`.
6. การลบ Exam ใช้ `POST /exams/{id}/delete` หรือ `POST /exams/{id}` ตาม action update (ห้ามอ้าง `_method` ว่า Router รองรับ เพราะ Router ไม่มี method override).
7. `/forgot-password` และ `/reset-password` เป็น POST routes จริง.
8. มีโมดูลที่เอกสารเดิมยังไม่ครอบคลุมครบ เช่น Location Consent/Locations, Make-up Requests, Exam Control Events, Learning Outcomes, Admin Users/Roles/Permissions, Admin Students/Promotion, Admin Login Logs, Import API และ Version Releases.
9. `/questions/create` เป็น `GET` route จริง; `/exams/create` เป็น `GET` และ `POST` route จริง.

## 6. วิธีใช้งานเอกสารนี้กับ Frontend

- ใช้ตาราง Route Inventory เป็นรายการ endpoint ที่เรียกได้จริงใน branch นี้
- ก่อน implement แต่ละ endpoint ให้เปิด action ที่ระบุในคอลัมน์ Handler แล้วตรวจ: `readInput()`/`$_GET`, validation, permission, model call, status code, `data` shape และ error codes
- อย่าใช้ HTTP verb แบบ REST ที่คาดเดาเอง: ให้ใช้ Method ที่ระบุในตาราง
- หากแก้ route หรือเปลี่ยน action ต้องอัปเดตเอกสารนี้พร้อม commit เดียวกัน
- ถ้าต้องการ OpenAPI/Swagger ที่ระบุ schema request/response ครบ ต้องทำรอบถัดไปโดยไล่ตรวจ Controller + Model ทีละ action; route file เพียงอย่างเดียวไม่สามารถยืนยัน schema เหล่านั้นได้

## 7. ไฟล์อ้างอิงในโครงการ

- `code-exam-system/routes/web.php` — route declarations
- `code-exam-system/core/Router.php` — วิธี dispatch และ HTTP methods ที่รองรับ
- `code-exam-system/core/Security.php` — JSON negotiation, authentication และ permission helpers
- `code-exam-system/app/Controllers/*.php` — request validation, authorization, response payload และ error codes ราย action