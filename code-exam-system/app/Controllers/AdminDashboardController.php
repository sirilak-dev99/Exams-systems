<?php

declare(strict_types=1);

final class AdminDashboardController extends Controller
{
    private AdminDashboardModel $model;

    public function __construct()
    {
        $this->model = new AdminDashboardModel();
    }

    // GET /api/admin/dashboard/overview
    public function overview(): void
    {
        Security::requirePermission('program.manage');

        $data = $this->model->getOverview();
        $this->json(200, $data, null);
    }

    // GET /api/admin/dashboard/question-bank-summary
    public function questionBankSummary(): void
    {
        Security::requireLogin();
        if (!Security::hasAnyPermission(['program.manage', 'course.manage', 'user.manage'])) {
            $this->json(403, null, [
                'code'    => 'FORBIDDEN',
                'message' => 'บัญชีของคุณไม่ได้รับอนุญาตให้ดูรายงานสรุปคลังข้อสอบ',
            ]);
            return;
        }

        try {
            $parsed = $this->parseQuestionBankSummaryFilters($_GET);
        } catch (InvalidArgumentException $e) {
            $this->json(422, null, [
                'code'    => 'INVALID_FILTER',
                'message' => $e->getMessage(),
            ]);
            return;
        }

        if (isset($parsed['error'])) {
            [$status, $code, $message] = $parsed['error'];
            $this->json($status, null, [
                'code'    => $code,
                'message' => $message,
            ]);
            return;
        }

        $data = $this->model->getQuestionBankSummary($parsed['sql_filters']);
        $data['filters'] = $parsed['filters'];

        $this->json(200, $data, null);
    }

    /**
     * ตรวจสอบและแปลงตัวกรองของรายงานสรุปคลังข้อสอบ
     *
     * @throws InvalidArgumentException
     */
    private function parseQuestionBankSummaryFilters(array $query): array
    {
        $allowedQuestionStatuses = ['draft', 'published'];
        $allowedExamStatuses     = ['draft', 'published', 'closed'];

        $dateFrom = $this->normalizeYmdDate($query['date_from'] ?? null, 'date_from');
        $dateTo   = $this->normalizeYmdDate($query['date_to'] ?? null, 'date_to');

        if ($dateFrom !== null && $dateTo !== null && $dateFrom > $dateTo) {
            return [
                'error' => [
                    422,
                    'INVALID_DATE_RANGE',
                    'วันที่เริ่มต้น (date_from) ต้องไม่มาหลังวันที่สิ้นสุด (date_to)',
                ],
            ];
        }

        $examDateFrom = $this->normalizeYmdDate($query['exam_date_from'] ?? null, 'exam_date_from');
        $examDateTo   = $this->normalizeYmdDate($query['exam_date_to'] ?? null, 'exam_date_to');

        if ($examDateFrom !== null && $examDateTo !== null && $examDateFrom > $examDateTo) {
            return [
                'error' => [
                    422,
                    'INVALID_EXAM_DATE_RANGE',
                    'วันที่เริ่มต้นของชุดข้อสอบ (exam_date_from) ต้องไม่มาหลังวันที่สิ้นสุด (exam_date_to)',
                ],
            ];
        }

        $questionStatuses = $this->normalizeStatusList(
            $query['question_status'] ?? null,
            $allowedQuestionStatuses,
            'สถานะข้อสอบ (question_status)'
        );

        $examStatuses = $this->normalizeStatusList(
            $query['exam_status'] ?? null,
            $allowedExamStatuses,
            'สถานะชุดข้อสอบ (exam_status)'
        );

        $examStatusForResponse = null;
        if ($examStatuses !== null) {
            $examStatusForResponse = count($examStatuses) === 1 ? $examStatuses[0] : $examStatuses;
        }

        return [
            'filters' => [
                'date_from'       => $dateFrom,
                'date_to'         => $dateTo,
                'exam_date_from'  => $examDateFrom,
                'exam_date_to'    => $examDateTo,
                'question_status' => $questionStatuses,
                'exam_status'     => $examStatusForResponse,
            ],
            'sql_filters' => [
                'question_date_from' => $dateFrom !== null ? $dateFrom . ' 00:00:00' : null,
                'question_date_to'   => $dateTo !== null ? $dateTo . ' 23:59:59' : null,
                'question_statuses'  => $questionStatuses,
                'exam_statuses'      => $examStatuses,
                'exam_date_from'     => $examDateFrom !== null ? $examDateFrom . ' 00:00:00' : null,
                'exam_date_to'       => $examDateTo !== null ? $examDateTo . ' 23:59:59' : null,
            ],
        ];
    }

    /**
     * @throws InvalidArgumentException
     */
    private function normalizeYmdDate(mixed $raw, string $paramName): ?string
    {
        if ($raw === null || trim((string)$raw) === '') {
            return null;
        }

        $val = trim((string)$raw);
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $val)) {
            throw new InvalidArgumentException("รูปแบบ {$paramName} ไม่ถูกต้อง กรุณาใช้รูปแบบ YYYY-MM-DD");
        }

        [$year, $month, $day] = array_map('intval', explode('-', $val));
        if (!checkdate($month, $day, $year)) {
            throw new InvalidArgumentException("วันที่ใน {$paramName} ไม่มีอยู่จริง ({$val})");
        }

        return $val;
    }

    /**
     * @param string[] $allowed
     * @return string[]|null
     * @throws InvalidArgumentException
     */
    private function normalizeStatusList(mixed $raw, array $allowed, string $labelTh): ?array
    {
        if ($raw === null) {
            return null;
        }

        $items = [];
        if (is_array($raw)) {
            foreach ($raw as $entry) {
                $s = strtolower(trim((string)$entry));
                if ($s !== '') {
                    $items[] = $s;
                }
            }
        } else {
            $str = trim((string)$raw);
            if ($str === '') {
                return null;
            }
            foreach (explode(',', $str) as $part) {
                $s = strtolower(trim($part));
                if ($s !== '') {
                    $items[] = $s;
                }
            }
        }

        if ($items === []) {
            return null;
        }

        $items = array_values(array_unique($items));
        foreach ($items as $status) {
            if (!in_array($status, $allowed, true)) {
                throw new InvalidArgumentException(
                    "ค่า {$labelTh} '{$status}' ไม่ถูกต้อง (อนุญาตเฉพาะ: " . implode(', ', $allowed) . ")"
                );
            }
        }

        return $items;
    }
}