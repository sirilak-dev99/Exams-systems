<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Forbidden: CLI only\n");
}

$projectRoot = dirname(__DIR__);
$envFile     = $projectRoot . '/.env';

if (is_file($projectRoot . '/config/env.php')) {
    require_once $projectRoot . '/config/env.php';
}
if (is_file($projectRoot . '/config/database.php')) {
    require_once $projectRoot . '/config/database.php';
}

$failures = 0;
$warnings = 0;

$pass = static function (string $label, string $detail = ''): void {
    $suffix = $detail !== '' ? " ({$detail})" : '';
    echo "[PASS] {$label}{$suffix}" . PHP_EOL;
};

$warn = static function (string $label, string $detail = '') use (&$warnings): void {
    $warnings++;
    $suffix = $detail !== '' ? " ({$detail})" : '';
    echo "[WARN] {$label}{$suffix}" . PHP_EOL;
};

$fail = static function (string $label, string $detail = '') use (&$failures): void {
    $failures++;
    $suffix = $detail !== '' ? " ({$detail})" : '';
    echo "[FAIL] {$label}{$suffix}" . PHP_EOL;
};

echo "=== Exam System Preflight Check ===" . PHP_EOL;

// 1. PHP Version & Extensions
if (version_compare(PHP_VERSION, '8.1.0', '>=')) {
    $pass('PHP Version', PHP_VERSION);
} else {
    $fail('PHP Version', 'ต้องใช้ PHP >= 8.1.0 แต่พบ ' . PHP_VERSION);
}

foreach (['pdo_mysql', 'mbstring', 'json', 'openssl'] as $ext) {
    if (extension_loaded($ext)) {
        $pass("Extension: {$ext}");
    } else {
        $fail("Extension: {$ext}", 'ยังไม่ได้เปิดใช้งาน');
    }
}

// 2. .env & Environment Settings
if (is_file($envFile)) {
    $pass('.env file exists');
} else {
    $warn('.env file not found', 'กำลังใช้ค่าเริ่มต้นหรือ Environment Variables ของระบบ');
}

$appEnv  = (string)($_ENV['APP_ENV'] ?? getenv('APP_ENV') ?: 'development');
$appDebug = strtolower((string)($_ENV['APP_DEBUG'] ?? getenv('APP_DEBUG') ?: 'true'));
$appTz   = (string)($_ENV['APP_TIMEZONE'] ?? getenv('APP_TIMEZONE') ?: 'Asia/Bangkok');

echo "[INFO] APP_ENV={$appEnv}, APP_DEBUG={$appDebug}, APP_TIMEZONE={$appTz}" . PHP_EOL;

if ($appEnv === 'production' && in_array($appDebug, ['1', 'true', 'yes', 'on'], true)) {
    $warn('APP_DEBUG is enabled in production', 'ควรตั้ง APP_DEBUG=false เมื่อขึ้นใช้งานจริง');
} else {
    $pass('Debug mode check');
}

// 3. Writable Directories
$writableDirs = [
    'logs'                             => $projectRoot . '/logs',
    'storage/locks'                    => $projectRoot . '/storage/locks',
    'storage/backups'                  => $projectRoot . '/storage/backups',
    'storage/rate_limits'              => $projectRoot . '/storage/rate_limits',
    'storage/uploads/learning-contents' => $projectRoot . '/storage/uploads/learning-contents',
];

foreach ($writableDirs as $label => $dir) {
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    if (is_dir($dir) && is_writable($dir)) {
        $pass("Writable dir: {$label}");
    } else {
        $fail("Writable dir: {$label}", "ไม่สามารถเขียนไฟล์ได้: {$dir}");
    }
}

// 4. Required CLI Scripts
$requiredScripts = [
    'scripts/auto_submit_expired_attempts.php',
    'scripts/cleanup_location_logs.php',
    'scripts/cleanup_idempotency_keys.php',
    'scripts/rotate_logs.php',
    'scripts/backup_database.php',
];

foreach ($requiredScripts as $relScript) {
    $fullScript = $projectRoot . '/' . $relScript;
    if (is_file($fullScript)) {
        $pass("CLI script: {$relScript}");
    } else {
        $warn("CLI script missing: {$relScript}", 'ไม่พบไฟล์สคริปต์');
    }
}

// 5. Database Connection & Schema v4 Checks
$dbHost = (string)($_ENV['DB_HOST'] ?? getenv('DB_HOST') ?: '127.0.0.1');
$dbPort = (string)($_ENV['DB_PORT'] ?? getenv('DB_PORT') ?: '3307');
$dbName = (string)($_ENV['DB_NAME'] ?? getenv('DB_NAME') ?: 'exam_system');
$dbUser = (string)($_ENV['DB_USER'] ?? getenv('DB_USER') ?: 'root');
$dbPass = (string)($_ENV['DB_PASS'] ?? getenv('DB_PASS') ?: '');

try {
    $dsn = "mysql:host={$dbHost};port={$dbPort};dbname={$dbName};charset=utf8mb4";
    $pdo = new PDO($dsn, $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pass('Database connection', "{$dbUser}@{$dbHost}:{$dbPort}/{$dbName}");

    $expectedTables = [
        'users',
        'roles',
        'permissions',
        'exams',
        'attempts',
        'attempt_answers',
        'grading_assignments',
        'grading_details',
        'score_versions',
        'idempotency_keys',
    ];

    $stmtTables = $pdo->prepare("
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = :dbname
    ");
    $stmtTables->execute([':dbname' => $dbName]);
    $existingTables = array_map(
        static fn(array $r): string => (string)($r['table_name'] ?? $r['TABLE_NAME'] ?? ''),
        $stmtTables->fetchAll()
    );
    $tableSet = array_flip($existingTables);

    $missingTables = [];
    foreach ($expectedTables as $tbl) {
        if (!isset($tableSet[$tbl])) {
            $missingTables[] = $tbl;
        }
    }

    if ($missingTables === []) {
        $pass('Schema v4 core tables', count($expectedTables) . '/' . count($expectedTables) . ' verified');
    } else {
        $fail('Schema v4 core tables', 'ขาดตาราง: ' . implode(', ', $missingTables));
    }

    // ตรวจคอลัมน์ attempt_answers.updated_at ที่ใช้กับ grading-changes
    $stmtCol = $pdo->prepare("
        SELECT COUNT(*)
        FROM information_schema.columns
        WHERE table_schema = :dbname
          AND table_name = 'attempt_answers'
          AND column_name = 'updated_at'
    ");
    $stmtCol->execute([':dbname' => $dbName]);
    if ((int)$stmtCol->fetchColumn() > 0) {
        $pass('Column check: attempt_answers.updated_at');
    } else {
        $fail('Column check: attempt_answers.updated_at', 'ยังไม่มีคอลัมน์ updated_at ใน attempt_answers');
    }
} catch (Throwable $e) {
    $fail('Database connection & schema check', $e->getMessage());
}

echo "-----------------------------------" . PHP_EOL;
echo "Summary: PASS checks completed | Warnings={$warnings} | Failures={$failures}" . PHP_EOL;

exit($failures > 0 ? 1 : 0);