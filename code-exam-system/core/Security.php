<?php

declare(strict_types=1);

final class Security
{
    public const IDLE_TIMEOUT_SECONDS = 1800; // 30 นาที

    public static function startSession(): void
    {
        self::applySecurityHeaders();

        if (session_status() === PHP_SESSION_ACTIVE) {
            self::enforceIdleTimeout();
            return;
        }

        ini_set('session.use_strict_mode', '1');
        ini_set('session.use_only_cookies', '1');

        $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower((string)$_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https');

        session_set_cookie_params([
            'httponly' => true,
            'secure'   => $isHttps,
            'samesite' => 'Lax',
            'path'     => '/',
        ]);

        session_start();
        self::enforceIdleTimeout();
        self::refreshSessionUser();
    }

    // อ่านบทบาทและสิทธิ์ล่าสุดจากฐานข้อมูลทุกคำขอ ให้การเปลี่ยนสิทธิ์หรือปิดบัญชีมีผลทันที
    private static function refreshSessionUser(): void
    {
        $userId = (int)($_SESSION['user']['id_users'] ?? 0);
        if ($userId <= 0) {
            return;
        }

        try {
            $stmt = Database::getConnection()->prepare("
                SELECT active, deleted_at
                FROM users
                WHERE id_users = :id
                LIMIT 1
            ");
            $stmt->execute([':id' => $userId]);
            $row = $stmt->fetch();

            if (!$row || (int)$row['active'] !== 1 || $row['deleted_at'] !== null) {
                self::destroySessionData();
                return;
            }

            $users = new UserModel();
            $_SESSION['user']['roles']       = $users->getUserRoles($userId);
            $_SESSION['user']['permissions'] = $users->getUserPermissions($userId);
        } catch (Throwable $e) {
            // ใช้ข้อมูลใน session ต่อหากอ่านฐานข้อมูลไม่ได้
        }
    }

    public static function applySecurityHeaders(): void
    {
        if (headers_sent()) {
            return;
        }

        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: SAMEORIGIN');
        header('Referrer-Policy: strict-origin-when-cross-origin');
        header('Permissions-Policy: geolocation=(self), camera=(), microphone=()');

        $isHttps = (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off')
            || (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower((string)$_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https')
            || ((int)($_SERVER['SERVER_PORT'] ?? 0) === 443);

        if ($isHttps) {
            header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
        }
    }

    private static function enforceIdleTimeout(): void
    {
        if (!isset($_SESSION['user']['id_users'])) {
            return;
        }

        $defaultMin = (int)(self::IDLE_TIMEOUT_SECONDS / 60);
        $timeoutMin = class_exists('SystemSettingModel')
            ? SystemSettingModel::getInt('idle_timeout_min', $defaultMin)
            : $defaultMin;
        $timeoutSec = max(60, $timeoutMin * 60);

        $now = time();
        $lastActivity = (int)($_SESSION['_last_activity'] ?? $now);

        if (($now - $lastActivity) > $timeoutSec) {
            self::destroySessionData();
            return;
        }

        $_SESSION['_last_activity'] = $now;
    }

    public static function destroySessionData(): void
    {
        $_SESSION = [];

        if (session_status() === PHP_SESSION_ACTIVE) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                [
                    'expires'  => time() - 3600,
                    'path'     => $params['path'] ?: '/',
                    'domain'   => $params['domain'] ?: '',
                    'secure'   => (bool)$params['secure'],
                    'httponly' => true,
                    'samesite' => $params['samesite'] ?: 'Lax',
                ]
            );
            session_destroy();
        }
    }

    public static function csrfToken(): string
    {
        self::startSession();
        return $_SESSION['_csrf'] ??= bin2hex(random_bytes(32));
    }

    public static function verifyCsrf(?string $token): bool
    {
        self::startSession();
        return is_string($token)
            && isset($_SESSION['_csrf'])
            && hash_equals($_SESSION['_csrf'], $token);
    }

    public static function refreshCsrfToken(): void
    {
        self::startSession();
        $_SESSION['_csrf'] = bin2hex(random_bytes(32));
    }

    public static function isAuthenticated(): bool
    {
        self::startSession();
        return isset($_SESSION['user']['id_users']);
    }

    public static function currentUser(): ?array
    {
        self::startSession();
        return $_SESSION['user'] ?? null;
    }

    public static function wantsJson(): bool
    {
        $accept = strtolower((string)($_SERVER['HTTP_ACCEPT'] ?? ''));
        $xhr    = strtolower((string)($_SERVER['HTTP_X_REQUESTED_WITH'] ?? ''));
        $uri    = (string)($_SERVER['REQUEST_URI'] ?? '');

        return str_contains($accept, 'application/json')
            || $xhr === 'xmlhttprequest'
            || str_contains($uri, '/api/');
    }

    private static function sendJsonError(int $statusCode, string $code, string $message): never
    {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'data'  => null,
            'error' => [
                'code'    => $code,
                'message' => $message,
            ],
        ], JSON_UNESCAPED_UNICODE);

        if (defined('PHPUNIT_COMPOSER_INSTALL') && isset($GLOBALS['__phpunit_exit_handler']) && is_callable($GLOBALS['__phpunit_exit_handler'])) {
            ($GLOBALS['__phpunit_exit_handler'])($statusCode);
        }

        exit;
    }

    public static function requireLogin(?string $redirectTo = null): void
    {
        if (!self::isAuthenticated()) {
            if (self::wantsJson()) {
                self::sendJsonError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนใช้งาน');
            }
            $base = function_exists('env') ? rtrim((string)env('APP_URL', ''), '/') : '';
            $target = $redirectTo ?? ($base !== '' ? $base . '/login' : '/login');
            header('Location: ' . $target);
            exit;
        }
    }

    public static function hasRole(string $role): bool
    {
        $user = self::currentUser();
        return $user !== null && in_array($role, $user['roles'] ?? [], true);
    }

    public static function hasAnyRole(array $roles): bool
    {
        $user = self::currentUser();
        if ($user === null) {
            return false;
        }

        $userRoles = $user['roles'] ?? [];
        foreach ($roles as $role) {
            if (in_array($role, $userRoles, true)) {
                return true;
            }
        }
        return false;
    }

    private static function renderForbiddenPage(string $message): never
    {
        http_response_code(403);
        $errorMessage = $message;
        $errorView = dirname(__DIR__) . '/app/Views/errors/403.php';
        if (is_file($errorView)) {
            require $errorView;
        } else {
            echo '403 Forbidden - ' . self::escape($message);
        }
        exit;
    }

    public static function requireRole(array $roles): void
    {
        self::requireLogin();
        if (!self::hasAnyRole($roles)) {
            if (self::wantsJson()) {
                self::sendJsonError(403, 'FORBIDDEN', 'คุณไม่มีสิทธิ์เข้าถึงส่วนนี้');
            }
            self::renderForbiddenPage('คุณไม่มีสิทธิ์เข้าถึงหน้านี้');
        }
    }

    public static function hasPermission(string $permissionCode): bool
    {
        $user = self::currentUser();
        if ($user === null) {
            return false;
        }

        return in_array($permissionCode, $user['permissions'] ?? [], true);
    }

    public static function hasAnyPermission(array $permissionCodes): bool
    {
        foreach ($permissionCodes as $code) {
            if (self::hasPermission($code)) {
                return true;
            }
        }
        return false;
    }

    public static function requirePermission(string|array $permissions): void
    {
        self::requireLogin();
        $list = is_array($permissions) ? $permissions : [$permissions];

        if (!self::hasAnyPermission($list)) {
            if (self::wantsJson()) {
                self::sendJsonError(403, 'FORBIDDEN', 'บัญชีของคุณไม่ได้รับอนุญาตให้ดำเนินการนี้');
            }
            self::renderForbiddenPage('บัญชีของคุณไม่ได้รับอนุญาตให้ดำเนินการนี้');
        }
    }

    public static function escape(?string $value): string
    {
        return htmlspecialchars($value ?? '', ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    public static function checkRateLimit(string $bucketKey, int $maxAttempts, int $windowSeconds): bool
    {
        $dir = dirname(__DIR__) . '/storage/rate_limits';
        if (!is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }

        $file = $dir . '/' . hash('sha256', $bucketKey) . '.json';
        $now  = time();
        $fp   = @fopen($file, 'c+');
        if ($fp === false) {
            return true; // ไม่บล็อกการทำงานหากเปิดไฟล์ไม่ได้ แต่ควรเช็กสิทธิ์โฟลเดอร์
        }

        flock($fp, LOCK_EX);
        $raw = stream_get_contents($fp);
        $timestamps = json_decode($raw ?: '[]', true);
        if (!is_array($timestamps)) {
            $timestamps = [];
        }

        // เก็บเฉพาะ timestamp ที่ยังอยู่ในช่วงเวลา windowSeconds
        $timestamps = array_values(array_filter(
            $timestamps,
            static fn($ts): bool => is_int($ts) && ($now - $ts) < $windowSeconds
        ));

        if (count($timestamps) >= $maxAttempts) {
            flock($fp, LOCK_UN);
            fclose($fp);
            return false;
        }

        $timestamps[] = $now;
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($timestamps));
        fflush($fp);
        flock($fp, LOCK_UN);
        fclose($fp);

        return true;
    }
}
