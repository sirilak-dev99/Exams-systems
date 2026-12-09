<?php

declare(strict_types=1);

final class HomeController extends Controller
{
    public function index(): void
    {
        if (!Security::isAuthenticated()) {
            $this->redirect('/login');
        }

        $this->view('dashboard', [
            'pageTitle' => 'ภาพรวมระบบ',
            'user' => Security::currentUser(),
        ]);
    }

    public function health(): void
    {
        $projectRoot = dirname(__DIR__, 2);
        $checks = [
            'database' => false,
            'logs_writable' => is_dir($projectRoot . '/logs') && is_writable($projectRoot . '/logs'),
            'locks_writable' => is_dir($projectRoot . '/storage/locks') && is_writable($projectRoot . '/storage/locks'),
        ];

        $dbError = null;
        try {
            $db = Database::getConnection();
            $stmt = $db->query('SELECT 1');
            $checks['database'] = ($stmt !== false && (int)$stmt->fetchColumn() === 1);
        } catch (Throwable $e) {
            $checks['database'] = false;
            $dbError = $e->getMessage();
        }

        $allHealthy = $checks['database'] && $checks['logs_writable'] && $checks['locks_writable'];
        $statusCode = $allHealthy ? 200 : 503;

        $payload = [
            'status'    => $allHealthy ? 'ok' : 'degraded',
            'timestamp' => date('c'),
            'php_version' => PHP_VERSION,
            'checks'    => $checks,
        ];

        if (!$allHealthy && $dbError !== null) {
            $payload['db_error'] = $dbError;
        }

        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['data' => $payload, 'error' => $allHealthy ? null : ['code' => 'SERVICE_UNAVAILABLE', 'message' => 'ระบบบางส่วนไม่พร้อมใช้งาน']], JSON_UNESCAPED_UNICODE);
        exit;
    }
}
