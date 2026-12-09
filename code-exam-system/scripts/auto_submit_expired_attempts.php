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
require_once $projectRoot . '/app/Models/ReportStatisticsModel.php';
require_once $projectRoot . '/app/Models/AttemptModel.php';

$dryRun  = in_array('--dry-run', $argv ?? [], true);
$logFile = $projectRoot . '/logs/app.log';

$lock = new CronLock('auto_submit_expired_attempts');
if (!$lock->acquire()) {
    echo '[' . date('Y-m-d H:i:s') . "] SKIP: auto_submit_expired_attempts กำลังทำงานอยู่แล้ว\n";
    exit(0);
}

$exitCode = 0;

try {
    $db = Database::getConnection();

    // ค้นหา attempt ที่ยังค้าง in_progress และเลย deadline_at + grace_period_min แล้ว
    $stmt = $db->query("
        SELECT
            a.id_attempts,
            a.exams_id,
            a.users_id,
            a.deadline_at,
            COALESCE(g.grace_period_min, e.grace_period_min, 0) AS effective_grace_min
        FROM attempts a
        JOIN exams e ON e.id_exams = a.exams_id
        LEFT JOIN exam_eligibility_grants g ON g.id_exam_eligibility_grants = a.exam_eligibility_grant_id
        WHERE a.status = 'in_progress'
          AND NOW() > DATE_ADD(a.deadline_at, INTERVAL COALESCE(g.grace_period_min, e.grace_period_min, 0) MINUTE)
        ORDER BY a.deadline_at ASC, a.id_attempts ASC
    ");
    $expiredAttempts = $stmt->fetchAll();
    $total = count($expiredAttempts);

    if ($dryRun) {
        echo "[DRY-RUN] Found {$total} expired in_progress attempts eligible for auto-submit." . PHP_EOL;
        foreach ($expiredAttempts as $row) {
            echo "  - attempt_id={$row['id_attempts']} | exam_id={$row['exams_id']} | user_id={$row['users_id']} | deadline={$row['deadline_at']} (+{$row['effective_grace_min']}m)" . PHP_EOL;
        }
    } else {
        $attemptModel = new AttemptModel();
        $successCount = 0;
        $failedCount  = 0;

        foreach ($expiredAttempts as $row) {
            $attemptId = (int)$row['id_attempts'];
            $userId    = (int)$row['users_id'];

            try {
                $result = $attemptModel->submitAttempt($attemptId, $userId, '127.0.0.1', 'CLI-AutoSubmit', true);
                if (isset($result['error'])) {
                    $failedCount++;
                    $errLine = "[AUTO-SUBMIT SKIP] attempt_id={$attemptId}: {$result['error'][1]} - {$result['error'][2]}";
                    fwrite(STDERR, $errLine . PHP_EOL);
                    @file_put_contents($logFile, '[' . date('Y-m-d H:i:s') . '] ' . $errLine . PHP_EOL, FILE_APPEND | LOCK_EX);
                    continue;
                }
                $successCount++;
            } catch (Throwable $itemErr) {
                $failedCount++;
                $errLine = "[AUTO-SUBMIT ITEM ERROR] attempt_id={$attemptId}: " . $itemErr->getMessage();
                fwrite(STDERR, $errLine . PHP_EOL);
                @file_put_contents($logFile, '[' . date('Y-m-d H:i:s') . '] ' . $errLine . PHP_EOL, FILE_APPEND | LOCK_EX);
            }
        }

        $summary = "[AUTO-SUBMIT] Processed {$total} expired attempts | success={$successCount}, failed={$failedCount}";
        echo $summary . PHP_EOL;
        @file_put_contents($logFile, '[' . date('Y-m-d H:i:s') . '] ' . $summary . PHP_EOL, FILE_APPEND | LOCK_EX);

        $exitCode = $failedCount > 0 ? 1 : 0;
    }
} catch (Throwable $e) {
    $errMsg = '[AUTO-SUBMIT FATAL] ' . $e->getMessage();
    fwrite(STDERR, $errMsg . PHP_EOL);
    @file_put_contents($logFile, '[' . date('Y-m-d H:i:s') . '] ' . $errMsg . PHP_EOL, FILE_APPEND | LOCK_EX);
    $exitCode = 1;
} finally {
    $lock->release();
}

exit($exitCode);