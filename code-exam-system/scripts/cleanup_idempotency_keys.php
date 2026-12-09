<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Forbidden: CLI only\n");
}

$projectRoot = dirname(__DIR__);
require_once $projectRoot . '/core/CronLock.php';
require_once $projectRoot . '/config/env.php';
require_once $projectRoot . '/config/database.php';
require_once $projectRoot . '/core/Database.php';

$dryRun  = in_array('--dry-run', $argv ?? [], true);
$logFile = $projectRoot . '/logs/app.log';

$lock = new CronLock('cleanup_idempotency_keys');
if (!$lock->acquire()) {
    echo '[' . date('Y-m-d H:i:s') . "] SKIP: cleanup_idempotency_keys กำลังทำงานอยู่แล้ว\n";
    exit(0);
}

$exitCode = 0;

try {
    $db = Database::getConnection();

    // นับรายการที่หมดอายุ (expires_at < NOW())
    $countStmt = $db->query("
        SELECT COUNT(*) AS cnt
        FROM idempotency_keys
        WHERE expires_at IS NOT NULL
          AND expires_at < NOW()
    ");
    $expiredCount = (int)($countStmt->fetch()['cnt'] ?? 0);

    if ($dryRun) {
        echo "[DRY-RUN] Found {$expiredCount} expired idempotency_keys rows eligible for deletion." . PHP_EOL;
    } else {
        // ลบทีละชุด (Batch) กันล็อกตารางนานหากข้อมูลสะสมเยอะ
        $batchSize    = 1000;
        $totalDeleted = 0;

        do {
            $delStmt = $db->prepare("
                DELETE FROM idempotency_keys
                WHERE expires_at IS NOT NULL
                  AND expires_at < NOW()
                LIMIT :limit
            ");
            $delStmt->bindValue(':limit', $batchSize, PDO::PARAM_INT);
            $delStmt->execute();

            $deleted = $delStmt->rowCount();
            $totalDeleted += $deleted;
        } while ($deleted === $batchSize);

        $summary = "[CLEANUP-IDEMPOTENCY] Deleted {$totalDeleted} expired rows (found={$expiredCount})";
        echo $summary . PHP_EOL;
        @file_put_contents($logFile, '[' . date('Y-m-d H:i:s') . '] ' . $summary . PHP_EOL, FILE_APPEND | LOCK_EX);
    }
} catch (Throwable $e) {
    $errMsg = '[CLEANUP-IDEMPOTENCY FATAL] ' . $e->getMessage();
    fwrite(STDERR, $errMsg . PHP_EOL);
    @file_put_contents($logFile, '[' . date('Y-m-d H:i:s') . '] ' . $errMsg . PHP_EOL, FILE_APPEND | LOCK_EX);
    $exitCode = 1;
} finally {
    $lock->release();
}

exit($exitCode);