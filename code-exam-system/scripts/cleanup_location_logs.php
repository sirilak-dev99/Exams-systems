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
require_once $projectRoot . '/core/Logger.php';

$dryRun        = in_array('--dry-run', $argv ?? [], true);
$logFile       = $projectRoot . '/logs/app.log';
$retentionDays = 90;
$cutoffDate    = (new DateTimeImmutable('now'))
    ->modify("-{$retentionDays} days")
    ->format('Y-m-d H:i:s');

$lock = new CronLock('cleanup_location_logs');
if (!$lock->acquire()) {
    echo '[' . date('Y-m-d H:i:s') . "] SKIP: cleanup_location_logs กำลังทำงานอยู่แล้ว\n";
    exit(0);
}

$exitCode = 0;

try {
    $db = Database::getConnection();

    $whereSql = "
        FROM exam_location_logs ell
        JOIN exams e ON e.id_exams = ell.exams_id
        WHERE e.status IN ('closed', 'archived')
          AND e.close_at <= :cutoff
    ";

    $countStmt = $db->prepare("SELECT COUNT(*) {$whereSql}");
    $countStmt->execute([':cutoff' => $cutoffDate]);
    $targetCount = (int)$countStmt->fetchColumn();

    if ($dryRun) {
        echo "[DRY-RUN] Cutoff <= {$cutoffDate} | Matching exam_location_logs: {$targetCount} rows" . PHP_EOL;
    } else {
        $deletedTotal = 0;
        if ($targetCount > 0) {
            $db->beginTransaction();
            $delStmt = $db->prepare("
                DELETE ell
                {$whereSql}
            ");
            $delStmt->execute([':cutoff' => $cutoffDate]);
            $deletedTotal = $delStmt->rowCount();
            $db->commit();
        }

        $summary = "[PDPA GPS CLEANUP] Deleted {$deletedTotal} rows from exam_location_logs (exam closed <= {$cutoffDate})";
        echo $summary . PHP_EOL;

        if (class_exists('Logger')) {
            @file_put_contents($logFile, '[' . date('Y-m-d H:i:s') . '] ' . $summary . PHP_EOL, FILE_APPEND | LOCK_EX);
        }
    }
} catch (Throwable $e) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) {
        $db->rollBack();
    }
    $errMsg = '[PDPA GPS CLEANUP ERROR] ' . $e->getMessage();
    fwrite(STDERR, $errMsg . PHP_EOL);

    if (class_exists('Logger')) {
        @file_put_contents($logFile, '[' . date('Y-m-d H:i:s') . '] ' . $errMsg . PHP_EOL, FILE_APPEND | LOCK_EX);
    }
    $exitCode = 1;
} finally {
    $lock->release();
}

exit($exitCode);