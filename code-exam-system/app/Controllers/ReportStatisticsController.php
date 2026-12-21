<?php

declare(strict_types=1);

final class ReportStatisticsController extends Controller
{
    private ReportStatisticsModel $model;
    private AuditLogModel $auditModel;

    public function __construct()
    {
        $this->model = new ReportStatisticsModel();
        $this->auditModel = new AuditLogModel();
    }

    // GET /reports/exams/{id}/scores (Task 46)
    public function examScores(int|string $id): void
    {
        $this->requireReportReadAccess();
        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        if (!$this->canAccessExam($examId, false)) {
            return;
        }

        $sectionId = isset($_GET['sections_id']) && $_GET['sections_id'] !== ''
            ? $this->parsePositiveId($_GET['sections_id'])
            : null;
        $statusFilter = isset($_GET['status']) && trim((string)$_GET['status']) !== ''
            ? trim((string)$_GET['status'])
            : null;

        $result = $this->model->getExamScoreReport($examId, $sectionId, $statusFilter);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // GET /reports/courses/{id}/scores (Task 46)
    public function courseScores(int|string $id): void
    {
        $this->requireReportReadAccess();

        $courseId = $this->parsePositiveId($id);
        if ($courseId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรายวิชาต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        if (!$this->canAccessCourse($courseId)) {
            return;
        }

        $result = $this->model->getCourseScoreReport($courseId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->json(200, $result['data'], null);
    }

    // POST /exams/{id}/statistics/calculate (Task 47 + Audit Log Task 50)
    public function calculateStatistics(int|string $id): void
    {
        $this->requireStatisticsManageAccess();
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        if (!$this->canAccessExam($examId, false)) {
            return;
        }

        $input = $this->readInput();
        $sectionId = array_key_exists('sections_id', $input) && $input['sections_id'] !== null && $input['sections_id'] !== ''
            ? $this->parsePositiveId($input['sections_id'])
            : null;

        $selectionMode = strtolower(trim((string)($input['attempt_selection_mode'] ?? 'latest')));
        if (!in_array($selectionMode, ReportStatisticsModel::ALLOWED_SELECTION_MODES, true)) {
            $this->json(422, null, ['code' => 'INVALID_SELECTION_MODE', 'message' => 'attempt_selection_mode ไม่ถูกต้อง']);
            return;
        }

        $rMethod = strtolower(trim((string)($input['r_method'] ?? 'both')));
        if (!in_array($rMethod, ReportStatisticsModel::ALLOWED_R_METHODS, true)) {
            $this->json(422, null, ['code' => 'INVALID_R_METHOD', 'message' => 'r_method ต้องเป็น upper_lower, point_biserial หรือ both']);
            return;
        }

        $passPercent = null;
        if (array_key_exists('pass_percent', $input) && $input['pass_percent'] !== null && $input['pass_percent'] !== '') {
            if (!is_numeric($input['pass_percent']) || (float)$input['pass_percent'] < 0 || (float)$input['pass_percent'] > 100) {
                $this->json(422, null, ['code' => 'INVALID_PASS_PERCENT', 'message' => 'pass_percent ต้องอยู่ระหว่าง 0 ถึง 100']);
                return;
            }
            $passPercent = round((float)$input['pass_percent'], 2);
        }

        $result = $this->model->calculateAndStoreStatistics(
            $examId,
            $sectionId,
            $selectionMode,
            $rMethod,
            $passPercent,
            $actorId
        );

        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->auditModel->record(
            $actorId,
            'CALCULATE_EXAM_STATISTICS',
            'exam_statistics',
            $result['data']['current']['id_exam_statistics'] ?? $examId,
            null,
            [
                'exams_id'       => $examId,
                'run_no'         => $result['data']['current']['run_no'] ?? null,
                'sample_size'    => $result['data']['current']['sample_size'] ?? 0,
                'selection_mode' => $selectionMode,
            ],
            'คำนวณสถิติชุดข้อสอบและตั้งเป็นรอบปัจจุบัน',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(201, $result['data'], null);
    }

    // GET /exams/{id}/statistics (Task 47)
    public function showStatistics(int|string $id): void
    {
        $this->requireReportReadAccess();
        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        if (!$this->canAccessExam($examId)) {
            return;
        }

        $examMeta = $this->model->findExamAccessMeta($examId);
        if (!$examMeta) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }

        $statId = isset($_GET['statistics_id']) && $_GET['statistics_id'] !== ''
            ? $this->parsePositiveId($_GET['statistics_id'])
            : null;

        $bundle = $this->model->getStatisticsBundle($examId, $statId);

        $actorId   = $this->requireAuthenticatedUserId();
        $courseId  = isset($examMeta['courses_id']) ? (int)$examMeta['courses_id'] : 0;
        $createdBy = isset($examMeta['created_by']) ? (int)$examMeta['created_by'] : 0;

        $isCourseOwnerOrStaff = $actorId !== null && (
            ($courseId > 0 && $this->model->userTeachesCourse($actorId, $courseId))
            || ($createdBy > 0 && $createdBy === $actorId)
        );

        if (!$isCourseOwnerOrStaff && is_array($bundle)) {
            $bundle = $this->stripQuestionContentFromStats($bundle);
        }

        $this->json(200, $bundle, null);
    }

    private function stripQuestionContentFromStats(array $bundle): array
    {
        $stripItems = static function (array $items): array {
            foreach ($items as &$item) {
                if (is_array($item)) {
                    unset(
                        $item['question_text'],
                        $item['text'],
                        $item['explanation'],
                        $item['options']
                    );
                }
            }
            unset($item);
            return $items;
        };

        if (isset($bundle['item_statistics']) && is_array($bundle['item_statistics'])) {
            $bundle['item_statistics'] = $stripItems($bundle['item_statistics']);
        }
        if (isset($bundle['current']['item_statistics']) && is_array($bundle['current']['item_statistics'])) {
            $bundle['current']['item_statistics'] = $stripItems($bundle['current']['item_statistics']);
        }

        return $bundle;
    }

    // POST /exam-statistics/{id}/set-current (Task 47 + Audit Log Task 50)
    public function setCurrentRun(int|string $id): void
    {
        $this->requireStatisticsManageAccess();
        $this->verifyCsrfIfWeb();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $statId = $this->parsePositiveId($id);
        if ($statId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสรอบสถิติต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        $examId = $this->model->findExamIdByStatisticsId($statId);
        if ($examId === null) {
            $this->json(404, null, ['code' => 'NOT_FOUND', 'message' => 'ไม่พบข้อมูลรอบสถิติที่ระบุ']);
            return;
        }
        if (!$this->canAccessExam($examId, false)) {
            return;
        }

        $result = $this->model->setCurrentRun($statId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $this->auditModel->record(
            $actorId,
            'SET_CURRENT_STATISTICS_RUN',
            'exam_statistics',
            $statId,
            ['is_current' => 0],
            ['is_current' => 1],
            'เปลี่ยนรอบสถิติหลัก (is_current)',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $this->json(200, $result['data'], null);
    }

    // GET /reports/exams/{id}/export (Task 49: ส่งออก CSV และ Excel ตามสิทธิ์และบทบาท)
    public function exportExamScores(int|string $id): void
    {
        $this->requireReportReadAccess();
        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $exam = $this->model->findExamAccessMeta($examId);
        if (!$exam) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return;
        }

        $courseId  = isset($exam['courses_id']) ? (int)$exam['courses_id'] : 0;
        $createdBy = isset($exam['created_by']) ? (int)$exam['created_by'] : 0;

        $isCourseOwnerOrStaff = ($courseId > 0 && $this->model->userTeachesCourse($actorId, $courseId))
            || ($createdBy > 0 && $createdBy === $actorId);
        $isAdmin = Security::hasAnyRole(['admin', 'super_admin']);

        if (!$isCourseOwnerOrStaff && !$isAdmin) {
            $this->json(403, null, [
                'code'    => 'FORBIDDEN',
                'message' => 'คุณไม่มีสิทธิ์เข้าถึงรายงานหรือสถิติของชุดข้อสอบนี้',
            ]);
            return;
        }

        $summaryOnly = (!$isCourseOwnerOrStaff && $isAdmin);

        $sectionId = isset($_GET['sections_id']) && $_GET['sections_id'] !== ''
            ? $this->parsePositiveId($_GET['sections_id'])
            : null;
        $statusFilter = isset($_GET['status']) && trim((string)$_GET['status']) !== ''
            ? trim((string)$_GET['status'])
            : null;

        $report = $this->model->getExamScoreReport($examId, $sectionId, $statusFilter);
        if (isset($report['error'])) {
            [$status, $code, $message] = $report['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $format       = strtolower(trim((string)($_GET['format'] ?? 'csv')));
        $reportData   = $report['data'] ?? [];
        $rows         = $summaryOnly ? [] : ($reportData['students'] ?? []);
        $filenameBase = $summaryOnly
            ? 'exam_' . $examId . '_summary_' . date('Ymd_His')
            : 'exam_' . $examId . '_scores_' . date('Ymd_His');

        $summaryMetrics = $this->buildExportSummaryMetrics($examId, $reportData);

        $this->auditModel->record(
            $actorId,
            'EXPORT_EXAM_SCORES',
            'exams',
            $examId,
            null,
            [
                'format'       => $format,
                'scope'        => $summaryOnly ? 'summary_only' : 'student_detail',
                'sections_id'  => $sectionId,
                'status'       => $statusFilter,
                'exported_row' => $summaryOnly ? count($summaryMetrics) : count($rows),
            ],
            $summaryOnly ? 'ส่งออกรายงานสรุปภาพรวมชุดข้อสอบ (Admin)' : 'ส่งออกรายงานคะแนนรายบุคคลชุดข้อสอบ',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        if ($format === 'excel' || $format === 'xls') {
            header('Content-Type: application/vnd.ms-excel; charset=utf-8');
            header('Content-Disposition: attachment; filename="' . $filenameBase . '.xls"');
            header('Cache-Control: no-store, no-cache, must-revalidate');
            header('Pragma: no-cache');
            echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
            echo '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' . "\n";
            echo '<Worksheet ss:Name="' . ($summaryOnly ? 'Summary' : 'Scores') . '"><Table>' . "\n";

            if ($summaryOnly) {
                $headers = ['metric', 'value'];
                echo '<Row>';
                foreach ($headers as $h) {
                    echo '<Cell><Data ss:Type="String">' . htmlspecialchars($h, ENT_XML1, 'UTF-8') . '</Data></Cell>';
                }
                echo "</Row>\n";

                foreach ($summaryMetrics as $m) {
                    $metricVal = (string)$this->sanitizeCsvCell((string)($m['value'] ?? ''));
                    $type = ($metricVal !== '' && is_numeric($metricVal)) ? 'Number' : 'String';
                    echo '<Row>';
                    echo '<Cell><Data ss:Type="String">' . htmlspecialchars((string)$m['metric'], ENT_XML1, 'UTF-8') . '</Data></Cell>';
                    echo '<Cell><Data ss:Type="' . $type . '">' . htmlspecialchars($metricVal, ENT_XML1, 'UTF-8') . '</Data></Cell>';
                    echo "</Row>\n";
                }
            } else {
                $headers = ['student_code', 'display_name', 'email', 'section_no', 'participation_status', 'score', 'max_score', 'percent'];
                echo '<Row>';
                foreach ($headers as $h) {
                    echo '<Cell><Data ss:Type="String">' . htmlspecialchars($h, ENT_XML1, 'UTF-8') . '</Data></Cell>';
                }
                echo "</Row>\n";

                foreach ($rows as $r) {
                    $cells = [
                        (string)$this->sanitizeCsvCell((string)($r['student_code'] ?? '')),
                        (string)$this->sanitizeCsvCell((string)($r['display_name'] ?? '')),
                        (string)$this->sanitizeCsvCell((string)($r['email'] ?? '')),
                        (string)$this->sanitizeCsvCell((string)($r['section_no'] ?? '')),
                        (string)$this->sanitizeCsvCell((string)($r['participation_status'] ?? '')),
                        $r['score'] !== null ? (string)$r['score'] : '',
                        $r['max_score'] !== null ? (string)$r['max_score'] : '',
                        $r['percent'] !== null ? (string)$r['percent'] : '',
                    ];
                    echo '<Row>';
                    foreach ($cells as $idx => $val) {
                        $type = ($idx >= 5 && $val !== '' && is_numeric($val)) ? 'Number' : 'String';
                        echo '<Cell><Data ss:Type="' . $type . '">' . htmlspecialchars($val, ENT_XML1, 'UTF-8') . '</Data></Cell>';
                    }
                    echo "</Row>\n";
                }
            }

            echo "</Table></Worksheet></Workbook>\n";
            return;
        }

        // ค่าเริ่มต้น: CSV พร้อม UTF-8 BOM และกัน Formula Injection
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="' . $filenameBase . '.csv"');
        header('Cache-Control: no-store, no-cache, must-revalidate');
        header('Pragma: no-cache');
        echo "\xEF\xBB\xBF";

        $out = fopen('php://output', 'w');
        if ($summaryOnly) {
            fputcsv($out, ['metric', 'value']);
            foreach ($summaryMetrics as $m) {
                fputcsv($out, [
                    $this->sanitizeCsvCell((string)$m['metric']),
                    $this->sanitizeCsvCell((string)$m['value']),
                ]);
            }
        } else {
            fputcsv($out, ['student_code', 'display_name', 'email', 'section_no', 'participation_status', 'score', 'max_score', 'percent']);
            foreach ($rows as $r) {
                fputcsv($out, array_map(fn($v) => $this->sanitizeCsvCell($v), [
                    $r['student_code'] ?? '',
                    $r['display_name'] ?? '',
                    $r['email'] ?? '',
                    $r['section_no'] ?? '',
                    $r['participation_status'] ?? '',
                    $r['score'] ?? '',
                    $r['max_score'] ?? '',
                    $r['percent'] ?? '',
                ]));
            }
        }
        fclose($out);
    }

    private function buildExportSummaryMetrics(int $examId, array $reportData): array
    {
        $students = is_array($reportData['students'] ?? null) ? $reportData['students'] : [];
        $summary  = is_array($reportData['summary'] ?? null) ? $reportData['summary'] : [];

        $totalStudents = count($students);
        $submittedCount = 0;
        $scores = [];
        $percents = [];

        foreach ($students as $st) {
            $status = (string)($st['participation_status'] ?? '');
            if (in_array($status, ['submitted', 'auto_submitted'], true)) {
                $submittedCount++;
            }
            if (isset($st['score']) && is_numeric($st['score'])) {
                $scores[] = (float)$st['score'];
            }
            if (isset($st['percent']) && is_numeric($st['percent'])) {
                $percents[] = (float)$st['percent'];
            }
        }

        $avgScore   = $summary['mean_score'] ?? ($scores !== [] ? round(array_sum($scores) / count($scores), 2) : null);
        $maxScore   = $summary['max_score_val'] ?? ($scores !== [] ? round(max($scores), 2) : null);
        $minScore   = $summary['min_score_val'] ?? ($scores !== [] ? round(min($scores), 2) : null);
        $avgPercent = $summary['mean_percent'] ?? ($percents !== [] ? round(array_sum($percents) / count($percents), 2) : null);

        return [
            ['metric' => 'exams_id', 'value' => (string)$examId],
            ['metric' => 'total_students', 'value' => (string)($summary['total_students'] ?? $totalStudents)],
            ['metric' => 'submitted_count', 'value' => (string)($summary['submitted_count'] ?? $submittedCount)],
            ['metric' => 'mean_score', 'value' => $avgScore !== null ? (string)$avgScore : ''],
            ['metric' => 'max_score', 'value' => $maxScore !== null ? (string)$maxScore : ''],
            ['metric' => 'min_score', 'value' => $minScore !== null ? (string)$minScore : ''],
            ['metric' => 'mean_percent', 'value' => $avgPercent !== null ? (string)$avgPercent : ''],
        ];
    }

    // GET /reports/exams/{id}/subjective-export (FR-19: ส่งออกคำตอบอัตนัยเป็นไฟล์ Word)
    public function exportSubjectiveAnswersWord(int|string $id): void
    {
        Security::requireLogin();
        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $examId = $this->parsePositiveId($id);
        if ($examId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสชุดข้อสอบต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        if (!$this->canExportSubjectiveAnswers($examId)) {
            return;
        }

        $sectionId = isset($_GET['sections_id']) && $_GET['sections_id'] !== ''
            ? $this->parsePositiveId($_GET['sections_id'])
            : null;
        $examQuestionId = isset($_GET['exam_question_id']) && $_GET['exam_question_id'] !== ''
            ? $this->parsePositiveId($_GET['exam_question_id'])
            : null;

        $result = $this->model->getSubjectiveAnswersForExport($examId, $sectionId, $examQuestionId);
        if (isset($result['error'])) {
            [$status, $code, $message] = $result['error'];
            $this->json($status, null, ['code' => $code, 'message' => $message]);
            return;
        }

        $exam   = $result['data']['exam'];
        $course = $result['data']['course'];
        $items  = $result['data']['items'];

        $this->auditModel->record(
            $actorId,
            'EXPORT_SUBJECTIVE_WORD',
            'exams',
            $examId,
            null,
            [
                'sections_id'      => $sectionId,
                'exam_question_id' => $examQuestionId,
                'exported_rows'    => count($items),
            ],
            'ส่งออกคำตอบข้อสอบอัตนัยเป็นไฟล์ Word (FR-19)',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $filename = 'exam_' . $examId . '_subjective_answers_' . date('Ymd_His') . '.doc';
        header('Content-Type: application/msword; charset=utf-8');
        header('Content-Disposition: attachment; filename="' . $filename . '"');
        header('Cache-Control: no-store, no-cache, must-revalidate');

        $courseLabel = $course
            ? htmlspecialchars(($course['code'] ?? '') . ' ' . ($course['name'] ?? ''), ENT_QUOTES, 'UTF-8')
            : '-';
        $examTitle = htmlspecialchars((string)($exam['title'] ?? ''), ENT_QUOTES, 'UTF-8');
        $exportedAt = date('d/m/Y H:i');

        echo '<html xmlns:o="urn:schemas-microsoft-com:office:office" ';
        echo 'xmlns:w="urn:schemas-microsoft-com:office:word" ';
        echo 'xmlns="http://www.w3.org/TR/REC-html40">';
        echo '<head><meta charset="utf-8"><title>' . $examTitle . '</title>';
        echo '<style>
            body { font-family: "TH Sarabun New", "Sarabun", Tahoma, sans-serif; font-size: 16pt; line-height: 1.4; }
            h1 { font-size: 20pt; margin-bottom: 4pt; }
            .meta { margin-bottom: 14pt; color: #333; }
            .answer-card { border: 1px solid #999; padding: 10pt; margin-bottom: 14pt; page-break-inside: avoid; }
            .q-header { font-weight: bold; background-color: #f2f2f2; padding: 6pt; border-bottom: 1px solid #ccc; margin-bottom: 8pt; }
            .student-info { font-weight: bold; margin-bottom: 6pt; }
            .answer-box { border: 1px dashed #aaa; padding: 8pt; min-height: 40pt; background-color: #fafafa; margin-bottom: 8pt; white-space: pre-wrap; }
            .grade-box { border-top: 1px solid #ccc; padding-top: 6pt; font-weight: bold; }
        </style></head><body>';

        echo '<h1>เอกสารคำตอบข้อสอบอัตนัยสำหรับตรวจภายนอกระบบ</h1>';
        echo '<div class="meta">';
        echo '<strong>ชุดข้อสอบ:</strong> ' . $examTitle . '<br>';
        echo '<strong>รายวิชา:</strong> ' . $courseLabel . '<br>';
        echo '<strong>วันที่ส่งออก:</strong> ' . $exportedAt . ' | <strong>จำนวนรายการ:</strong> ' . count($items) . ' รายการ';
        echo '</div>';

        if ($items === []) {
            echo '<p>ไม่พบคำตอบข้อสอบอัตนัยสำหรับเงื่อนไขที่เลือก</p>';
        } else {
            foreach ($items as $row) {
                $sortOrder    = (int)$row['sort_order'];
                $maxScore     = number_format((float)$row['item_max_score'], 2);
                $qText        = nl2br(htmlspecialchars((string)($row['question_text'] ?? ''), ENT_QUOTES, 'UTF-8'));
                $studentCode  = htmlspecialchars((string)($row['student_code'] ?? '-'), ENT_QUOTES, 'UTF-8');
                $displayName  = htmlspecialchars((string)($row['display_name'] ?? '-'), ENT_QUOTES, 'UTF-8');
                $sectionNo    = htmlspecialchars((string)($row['section_no'] ?? '-'), ENT_QUOTES, 'UTF-8');
                $attemptNo    = (int)$row['attempt_no'];
                $answerText   = trim((string)($row['answer_text'] ?? ''));
                $answerHtml   = $answerText !== ''
                    ? nl2br(htmlspecialchars($answerText, ENT_QUOTES, 'UTF-8'))
                    : '<em>(ไม่ได้ตอบคำถามข้อนี้)</em>';
                $currentScore = $row['current_score'] !== null ? number_format((float)$row['current_score'], 2) : '..........';

                echo '<div class="answer-card">';
                echo '<div class="q-header">ข้อที่ ' . $sortOrder . ' (คะแนนเต็ม ' . $maxScore . ' คะแนน): ' . $qText . '</div>';
                echo '<div class="student-info">รหัสนิสิต: ' . $studentCode . ' | ชื่อ-สกุล: ' . $displayName . ' | กลุ่มเรียน: ' . $sectionNo . ' | ครั้งที่สอบ: ' . $attemptNo . '</div>';
                echo '<div class="answer-box">' . $answerHtml . '</div>';
                echo '<div class="grade-box">คะแนนที่ได้: ' . $currentScore . ' / ' . $maxScore . ' คะแนน &nbsp;&nbsp;&nbsp; ข้อเสนอแนะ: ........................................................................</div>';
                echo '</div>';
            }
        }

        echo '</body></html>';
    }

    // GET /audit-logs (Task 50: หน้า/API ดูประวัติการทำงานสำหรับ Admin)
    public function indexAuditLogs(): void
    {
        Security::requireLogin();
        if (!Security::hasAnyRole(['admin', 'super_admin'])) {
            $this->json(403, null, [
                'code'    => 'FORBIDDEN',
                'message' => 'อนุญาตเฉพาะผู้ดูแลระบบในการดูประวัติการทำงาน (Audit Logs)',
            ]);
            return;
        }

        $entityTable = isset($_GET['entity_table']) && trim((string)$_GET['entity_table']) !== ''
            ? trim((string)$_GET['entity_table'])
            : null;
        $userId = isset($_GET['users_id']) && $_GET['users_id'] !== ''
            ? $this->parsePositiveId($_GET['users_id'])
            : null;
        $action = isset($_GET['action']) && trim((string)$_GET['action']) !== ''
            ? trim((string)$_GET['action'])
            : null;
        $dateFrom = isset($_GET['date_from']) && trim((string)$_GET['date_from']) !== ''
            ? trim((string)$_GET['date_from'])
            : null;
        $dateTo = isset($_GET['date_to']) && trim((string)$_GET['date_to']) !== ''
            ? trim((string)$_GET['date_to'])
            : null;
        $search = isset($_GET['q']) && trim((string)$_GET['q']) !== ''
            ? trim((string)$_GET['q'])
            : null;

        $datePattern = '/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/';
        if ($dateFrom !== null && !preg_match($datePattern, $dateFrom)) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รูปแบบ date_from ไม่ถูกต้อง (ต้องเป็น YYYY-MM-DD)']);
            return;
        }
        if ($dateTo !== null && !preg_match($datePattern, $dateTo)) {
            $this->json(422, null, ['code' => 'VALIDATION_ERROR', 'message' => 'รูปแบบ date_to ไม่ถูกต้อง (ต้องเป็น YYYY-MM-DD)']);
            return;
        }

        $limit = isset($_GET['limit']) && is_numeric($_GET['limit'])
            ? max(1, min(200, (int)$_GET['limit']))
            : 50;
        $offset = isset($_GET['offset']) && is_numeric($_GET['offset'])
            ? max(0, (int)$_GET['offset'])
            : 0;

        $logs = $this->auditModel->listLogs(
            $entityTable,
            $userId,
            $action,
            $limit,
            null,
            $offset,
            $dateFrom,
            $dateTo,
            $search
        );
        $total = $this->auditModel->countLogs(
            $entityTable,
            $userId,
            $action,
            null,
            $dateFrom,
            $dateTo,
            $search
        );

        $this->json(200, [
            'logs'   => $logs,
            'total'  => $total,
            'limit'  => $limit,
            'offset' => $offset,
        ], null);
    }

    private function requireAuthenticatedUserId(): ?int
    {
        Security::startSession();

        $uid = $_SESSION['user']['id_users']
            ?? $_SESSION['user_id']
            ?? $_SESSION['id_users']
            ?? null;

        if ($uid === null || (int)$uid <= 0) {
            $this->json(401, null, ['code' => 'UNAUTHORIZED', 'message' => 'กรุณาเข้าสู่ระบบก่อนใช้งาน']);
            return null;
        }

        return (int)$uid;
    }

    private function sanitizeCsvCell(mixed $value): mixed
    {
        if (!is_string($value)) {
            return $value;
        }
        $trimmedLeft = ltrim($value);
        if ($trimmedLeft !== '' && in_array($trimmedLeft[0], ['=', '+', '-', '@'], true)) {
            return "'" . $value;
        }
        return $value;
    }

    private function requireReportReadAccess(): void
    {
        Security::requirePermission(['report.view', 'exam.manage']);
    }

    private function requireStatisticsManageAccess(): void
    {
        Security::requirePermission('exam.manage');
    }

    private function canAccessCourse(int $courseId): bool
    {
        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return false;
        }

        if ($this->model->userTeachesCourse($userId, $courseId)) {
            return true;
        }

        $this->json(403, null, [
            'code'    => 'FORBIDDEN',
            'message' => 'คุณไม่มีสิทธิ์เข้าถึงรายงานคะแนนของรายวิชานี้',
        ]);
        return false;
    }

    private function canAccessExam(int $examId, bool $allowReportManager = true): bool
    {
        $exam = $this->model->findExamAccessMeta($examId);
        if (!$exam) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return false;
        }

        if ($allowReportManager && Security::hasPermission('report.view') && Security::hasPermission('course.manage')) {
            return true;
        }

        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return false;
        }

        $courseId = isset($exam['courses_id']) ? (int)$exam['courses_id'] : 0;
        $createdBy = isset($exam['created_by']) ? (int)$exam['created_by'] : 0;

        if (($courseId > 0 && $this->model->userTeachesCourse($userId, $courseId))
            || ($createdBy > 0 && $createdBy === $userId)
        ) {
            return true;
        }

        $this->json(403, null, [
            'code'    => 'FORBIDDEN',
            'message' => 'คุณไม่มีสิทธิ์เข้าถึงรายงานหรือสถิติของชุดข้อสอบนี้',
        ]);
        return false;
    }

    private function canExportSubjectiveAnswers(int $examId): bool
    {
        $exam = $this->model->findExamAccessMeta($examId);
        if (!$exam) {
            $this->json(404, null, ['code' => 'EXAM_NOT_FOUND', 'message' => 'ไม่พบข้อมูลชุดข้อสอบ']);
            return false;
        }

        $userId = $this->requireAuthenticatedUserId();
        if ($userId === null) {
            return false;
        }

        $courseId  = isset($exam['courses_id']) ? (int)$exam['courses_id'] : 0;
        $createdBy = isset($exam['created_by']) ? (int)$exam['created_by'] : 0;

        if (($courseId > 0 && $this->model->userTeachesCourse($userId, $courseId))
            || ($createdBy > 0 && $createdBy === $userId)
        ) {
            return true;
        }

        $this->json(403, null, [
            'code'    => 'FORBIDDEN',
            'message' => 'อนุญาตเฉพาะอาจารย์ประจำวิชาหรือเจ้าของชุดข้อสอบในการส่งออกคำตอบอัตนัย',
        ]);
        return false;
    }

    public function examSummary(): void
    {
        Security::requireRole(['admin', 'super_admin', 'academic_staff', 'teacher']);

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $isAdmin = Security::hasAnyRole(['admin', 'super_admin']);
        $isAcademicStaff = Security::hasAnyRole(['academic_staff']);
        $isTeacher = Security::hasAnyRole(['teacher']);

        $termId = isset($_GET['academic_terms_id']) && $_GET['academic_terms_id'] !== ''
            ? $this->parsePositiveId($_GET['academic_terms_id'])
            : null;
        if (isset($_GET['academic_terms_id']) && $_GET['academic_terms_id'] !== '' && $termId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'academic_terms_id ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $courseId = isset($_GET['courses_id']) && $_GET['courses_id'] !== ''
            ? $this->parsePositiveId($_GET['courses_id'])
            : null;
        if (isset($_GET['courses_id']) && $_GET['courses_id'] !== '' && $courseId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'courses_id ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $courseOfferingId = isset($_GET['course_offerings_id']) && $_GET['course_offerings_id'] !== ''
            ? $this->parsePositiveId($_GET['course_offerings_id'])
            : null;
        if (isset($_GET['course_offerings_id']) && $_GET['course_offerings_id'] !== '' && $courseOfferingId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'course_offerings_id ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $attemptType = strtolower(trim((string)($_GET['attempt_type'] ?? 'all')));
        if (!in_array($attemptType, ['all', 'first', 'retake'], true)) {
            $this->json(422, null, [
                'code'    => 'INVALID_ATTEMPT_TYPE',
                'message' => 'attempt_type ต้องเป็น all, first หรือ retake',
            ]);
            return;
        }

        // ถ้าเป็นอาจารย์อย่างเดียว (ไม่ใช่ admin / academic_staff) ต้องกรองเฉพาะวิชาที่สอน
        $teacherCourseIds = null;
        if ($isTeacher && !$isAdmin && !$isAcademicStaff) {
            $teacherCourseIds = $this->model->getTeacherCourseIds($actorId);
            if ($courseId !== null && !in_array($courseId, $teacherCourseIds, true)) {
                $this->json(403, null, [
                    'code'    => 'FORBIDDEN',
                    'message' => 'คุณไม่มีสิทธิ์ดูสรุปผลสอบของรายวิชาที่ไม่ได้สอน',
                ]);
                return;
            }
        }

        $items = $this->model->getExamSummaryReport($termId, $courseId, $courseOfferingId, $attemptType);
        if ($teacherCourseIds !== null) {
            $items = array_values(array_filter(
                $items,
                static fn(array $row): bool => in_array((int)($row['courses_id'] ?? 0), $teacherCourseIds, true)
            ));
        }

        // สิทธิ์ดูคะแนนรายคน: academic_staff และ teacher ดูได้ / admin ดูได้แค่ภาพรวม
        $canViewIndividualScores = ($isAcademicStaff || $isTeacher) && !($isAdmin && !$isAcademicStaff && !$isTeacher);

        $this->json(200, [
            'academic_terms_id'         => $termId,
            'courses_id'                => $courseId,
            'course_offerings_id'       => $courseOfferingId,
            'can_view_student_scores'   => $canViewIndividualScores,
            'exams'                     => $items,
            'attempt_type'              => $attemptType,
        ], null);
    }

    // GET /api/reports/tracking-courses?academic_terms_id=
    public function trackingCourses(): void
    {
        Security::requireRole(['admin', 'super_admin', 'academic_staff', 'teacher']);

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $termId = isset($_GET['academic_terms_id']) && $_GET['academic_terms_id'] !== ''
            ? $this->parsePositiveId($_GET['academic_terms_id'])
            : null;
        if (isset($_GET['academic_terms_id']) && $_GET['academic_terms_id'] !== '' && $termId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'academic_terms_id ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $isAdminOrStaff = Security::hasAnyRole(['admin', 'super_admin', 'academic_staff']);
        $courses = $this->model->getTrackingCourses(
            $isAdminOrStaff ? null : $actorId,
            $termId
        );

        $this->json(200, [
            'academic_terms_id' => $termId,
            'courses'           => $courses,
        ], null);
    }

    public function atRiskStudents(): void
    {
        Security::requirePermission('student.track');

        $termId = isset($_GET['academic_terms_id']) && $_GET['academic_terms_id'] !== ''
            ? $this->parsePositiveId($_GET['academic_terms_id'])
            : null;
        if (isset($_GET['academic_terms_id']) && $_GET['academic_terms_id'] !== '' && $termId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'academic_terms_id ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $courseId = isset($_GET['courses_id']) && $_GET['courses_id'] !== ''
            ? $this->parsePositiveId($_GET['courses_id'])
            : null;
        if (isset($_GET['courses_id']) && $_GET['courses_id'] !== '' && $courseId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'courses_id ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $courseOfferingId = isset($_GET['course_offerings_id']) && $_GET['course_offerings_id'] !== ''
            ? $this->parsePositiveId($_GET['course_offerings_id'])
            : null;
        if (isset($_GET['course_offerings_id']) && $_GET['course_offerings_id'] !== '' && $courseOfferingId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'course_offerings_id ต้องเป็นจำนวนเต็มบวก']);
            return;
        }
        $attemptType = strtolower(trim((string)($_GET['attempt_type'] ?? 'all')));
        if (!in_array($attemptType, ['all', 'first', 'retake'], true)) {
            $this->json(422, null, [
                'code'    => 'INVALID_ATTEMPT_TYPE',
                'message' => 'attempt_type ต้องเป็น all, first หรือ retake',
            ]);
            return;
        }

        $students = $this->model->getAtRiskStudentsReport($termId, $courseId, $courseOfferingId, $attemptType);
        $this->json(200, [
            'academic_terms_id'   => $termId,
            'courses_id'          => $courseId,
            'course_offerings_id' => $courseOfferingId,
            'attempt_type'        => $attemptType,
            'students'            => $students,
        ], null);
    }

    // GET /api/admin/students/{id}/exam-results?academic_terms_id=
    public function studentExamResults(int|string $id): void
    {
        Security::requireLogin();

        $actorId = $this->requireAuthenticatedUserId();
        if ($actorId === null) {
            return;
        }

        $isAdmin = Security::hasAnyRole(['admin', 'super_admin']);
        if (!$isAdmin && !Security::hasPermission('student.track')) {
            $this->json(403, null, [
                'code'    => 'FORBIDDEN',
                'message' => 'ไม่มีสิทธิ์เข้าถึงผลสอบรายบุคคล',
            ]);
            return;
        }

        $studentId = $this->parsePositiveId($id);
        if ($studentId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'รหัสนิสิตต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $hasTermParam = isset($_GET['academic_terms_id']) && $_GET['academic_terms_id'] !== '';
        $termId = $hasTermParam
            ? $this->parsePositiveId($_GET['academic_terms_id'])
            : null;

        if ($hasTermParam && $termId === null) {
            $this->json(400, null, ['code' => 'INVALID_ID', 'message' => 'academic_terms_id ต้องเป็นจำนวนเต็มบวก']);
            return;
        }

        $data = $this->model->getStudentExamResultsReport($studentId, $termId);
        if ($data === null) {
            $this->json(404, null, ['code' => 'STUDENT_NOT_FOUND', 'message' => 'ไม่พบข้อมูลนิสิต']);
            return;
        }

        $accessMode = $isAdmin ? 'emergency_read_only' : 'read_only';

        // บันทึก Audit Log ทุกครั้งที่เปิดดู (รวมกรณี Admin เปิดดูฉุกเฉิน)
        $this->auditModel->record(
            $actorId,
            'VIEW_STUDENT_EXAM_RESULTS',
            'users',
            $studentId,
            null,
            [
                'academic_terms_id' => $termId,
                'result_count'      => count($data['results'] ?? []),
                'access_mode'       => $accessMode,
            ],
            $isAdmin
                ? 'เปิดดูผลสอบรายชุดของนิสิต (Admin Read-Only ฉุกเฉิน)'
                : 'เปิดดูผลสอบรายชุดของนิสิตที่ต่ำกว่าเกณฑ์',
            $this->clientIp(),
            $this->clientUserAgent()
        );

        $data['read_only']   = true;
        $data['access_mode'] = $accessMode;
        $this->json(200, $data, null);
    }
}
