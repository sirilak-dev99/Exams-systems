<?php

declare(strict_types=1);

final class AdminLoginLogController extends Controller
{
    private AdminLoginLogModel $model;

    public function __construct()
    {
        $this->model = new AdminLoginLogModel();
    }

    // GET /api/admin/login-logs
    public function index(): void
    {
        Security::requireRole(['admin']);
        Security::requirePermission('system.settings');

        $search = isset($_GET['q']) ? trim((string)$_GET['q']) : null;

        $isSuccess = null;
        if (isset($_GET['is_success']) && $_GET['is_success'] !== '') {
            $raw = strtolower(trim((string)$_GET['is_success']));
            if (in_array($raw, ['1', 'true'], true)) {
                $isSuccess = 1;
            } elseif (in_array($raw, ['0', 'false'], true)) {
                $isSuccess = 0;
            } else {
                $this->json(422, null, [
                    'code'    => 'VALIDATION_ERROR',
                    'message' => 'is_success ต้องเป็น 0, 1, true หรือ false',
                ]);
                return;
            }
        }

        $loginMethod = null;
        if (isset($_GET['login_method']) && trim((string)$_GET['login_method']) !== '') {
            $loginMethod = strtolower(trim((string)$_GET['login_method']));
            if (!in_array($loginMethod, AdminLoginLogModel::ALLOWED_LOGIN_METHODS, true)) {
                $this->json(422, null, [
                    'code'    => 'INVALID_LOGIN_METHOD',
                    'message' => 'login_method ต้องเป็น password หรือ google',
                ]);
                return;
            }
        }

        $userId = null;
        if (isset($_GET['users_id']) && $_GET['users_id'] !== '') {
            $userId = $this->parsePositiveId($_GET['users_id']);
            if ($userId === null) {
                $this->json(400, null, [
                    'code'    => 'INVALID_ID',
                    'message' => 'users_id ต้องเป็นจำนวนเต็มบวก',
                ]);
                return;
            }
        }

        $dateFrom = null;
        if (isset($_GET['date_from']) && trim((string)$_GET['date_from']) !== '') {
            $dateFrom = trim((string)$_GET['date_from']);
            if (!$this->isValidDate($dateFrom)) {
                $this->json(422, null, [
                    'code'    => 'INVALID_DATE',
                    'message' => 'date_from ต้องอยู่ในรูปแบบ YYYY-MM-DD',
                ]);
                return;
            }
        }

        $dateTo = null;
        if (isset($_GET['date_to']) && trim((string)$_GET['date_to']) !== '') {
            $dateTo = trim((string)$_GET['date_to']);
            if (!$this->isValidDate($dateTo)) {
                $this->json(422, null, [
                    'code'    => 'INVALID_DATE',
                    'message' => 'date_to ต้องอยู่ในรูปแบบ YYYY-MM-DD',
                ]);
                return;
            }
        }

        if ($dateFrom !== null && $dateTo !== null && $dateTo < $dateFrom) {
            $this->json(422, null, [
                'code'    => 'INVALID_DATE_RANGE',
                'message' => 'date_to ต้องมากกว่าหรือเท่ากับ date_from',
            ]);
            return;
        }

        $limit  = isset($_GET['limit']) && is_numeric($_GET['limit']) ? (int)$_GET['limit'] : 50;
        $offset = isset($_GET['offset']) && is_numeric($_GET['offset']) ? (int)$_GET['offset'] : 0;

        $result = $this->model->listLogs(
            $search,
            $isSuccess,
            $loginMethod,
            $userId,
            $dateFrom,
            $dateTo,
            $limit,
            $offset
        );

        $this->json(200, $result, null);
    }

    // GET /api/admin/login-logs/summary
    public function summary(): void
    {
        Security::requireRole(['admin']);
        Security::requirePermission('system.settings');

        $windowMin = 15;
        if (isset($_GET['window_min']) && $_GET['window_min'] !== '') {
            $parsed = $this->parsePositiveId($_GET['window_min']);
            if ($parsed === null || $parsed > 10080) {
                $this->json(422, null, [
                    'code'    => 'VALIDATION_ERROR',
                    'message' => 'window_min ต้องอยู่ระหว่าง 1 ถึง 10080 นาที',
                ]);
                return;
            }
            $windowMin = $parsed;
        }

        $threshold = 5;
        if (isset($_GET['threshold']) && $_GET['threshold'] !== '') {
            $parsed = $this->parsePositiveId($_GET['threshold']);
            if ($parsed === null || $parsed > 100) {
                $this->json(422, null, [
                    'code'    => 'VALIDATION_ERROR',
                    'message' => 'threshold ต้องอยู่ระหว่าง 1 ถึง 100',
                ]);
                return;
            }
            $threshold = $parsed;
        }

        $summary = $this->model->getSummary($windowMin, $threshold);

        $this->json(200, $summary, null);
    }

    private function isValidDate(string $date): bool
    {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            return false;
        }
        [$y, $m, $d] = array_map('intval', explode('-', $date));
        return checkdate($m, $d, $y);
    }

    private function parsePositiveId(mixed $raw): ?int
    {
        if (is_int($raw)) {
            return $raw > 0 ? $raw : null;
        }
        if (!is_string($raw) && !is_numeric($raw)) {
            return null;
        }
        $trimmed = trim((string)$raw);
        if ($trimmed === '' || !ctype_digit($trimmed)) {
            return null;
        }
        $val = (int)$trimmed;
        return $val > 0 ? $val : null;
    }

    private function json(int $statusCode, mixed $data, ?array $error): void
    {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'data'  => $data,
            'error' => $error,
        ], JSON_UNESCAPED_UNICODE);
    }
}