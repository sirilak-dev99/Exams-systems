<?php

declare(strict_types=1);
require dirname(__DIR__) . '/core/App.php';
require dirname(__DIR__) . '/config/env.php';
$config = require dirname(__DIR__) . '/config/app.php';
date_default_timezone_set($config['timezone'] ?? 'Asia/Bangkok');
if ($config['debug']) {
    error_reporting(E_ALL);
    ini_set('display_errors', '1');
} else {
    error_reporting(0);
    ini_set('display_errors', '0');
}
try {
    $router = App::boot();
    $router->dispatch($_SERVER['REQUEST_METHOD'] ?? 'GET', $_SERVER['REQUEST_URI'] ?? '/');
} catch (Throwable $e) {
    if (class_exists('Logger')) {
        Logger::error($e);
    }
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    http_response_code(500);

    if (class_exists('Security') && Security::wantsJson()) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'data'  => null,
            'error' => [
                'code'    => 'INTERNAL_SERVER_ERROR',
                'message' => $config['debug'] ? $e->getMessage() : 'เกิดข้อผิดพลาดภายในระบบ',
            ],
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($config['debug']) {
        echo '<h1>Application error</h1><pre>' . htmlspecialchars((string)$e, ENT_QUOTES, 'UTF-8') . '</pre>';
    } else {
        $errorView = dirname(__DIR__) . '/app/Views/errors/500.php';
        if (is_file($errorView)) {
            require $errorView;
        } else {
            echo 'เกิดข้อผิดพลาดภายในระบบ';
        }
    }
}
