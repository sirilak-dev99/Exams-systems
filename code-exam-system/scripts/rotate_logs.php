<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Forbidden: CLI only\n");
}

$projectRoot = dirname(__DIR__);
require_once $projectRoot . '/core/CronLock.php';

$dryRun        = in_array('--dry-run', $argv ?? [], true);
$logDir        = $projectRoot . '/logs';
$mainLogFile   = $logDir . '/app.log';
$maxBytes      = 5 * 1024 * 1024; // 5 MB
$retentionDays = 30;
$cutoffTs      = time() - ($retentionDays * 86400);

$lock = new CronLock('rotate_logs');
if (!$lock->acquire()) {
    echo '[' . date('Y-m-d H:i:s') . "] SKIP: rotate_logs กำลังทำงานอยู่แล้ว\n";
    exit(0);
}

$exitCode = 0;

try {
    if (!is_dir($logDir)) {
        echo "[LOG-ROTATE] Directory logs/ not found, nothing to rotate." . PHP_EOL;
        exit(0);
    }

    $rotatedTo = null;
    if (is_file($mainLogFile)) {
        $size = filesize($mainLogFile);
        if (is_int($size) && $size >= $maxBytes) {
            $stamp = date('Ymd_His');
            $rotatedTo = $logDir . "/app-{$stamp}.log";
            if (!$dryRun) {
                if (!rename($mainLogFile, $rotatedTo)) {
                    throw new RuntimeException("ไม่สามารถย้ายไฟล์ {$mainLogFile} ไปยัง {$rotatedTo}");
                }
                @file_put_contents($mainLogFile, '', FILE_APPEND | LOCK_EX);
            }
        }
    }

    $deletedFiles = [];
    $files = glob($logDir . '/app-*.log') ?: [];
    foreach ($files as $file) {
        if (!is_file($file)) {
            continue;
        }
        $mtime = filemtime($file);
        if ($mtime !== false && $mtime < $cutoffTs) {
            if (!$dryRun) {
                if (@unlink($file)) {
                    $deletedFiles[] = basename($file);
                }
            } else {
                $deletedFiles[] = basename($file);
            }
        }
    }

    if ($dryRun) {
        $rotInfo = $rotatedTo !== null ? basename($rotatedTo) : 'none';
        echo "[DRY-RUN] Rotate target: {$rotInfo} | Expired archives (>{$retentionDays}d): " . count($deletedFiles) . " files" . PHP_EOL;
    } else {
        $rotInfo = $rotatedTo !== null ? basename($rotatedTo) : 'not-needed';
        $delInfo = $deletedFiles !== [] ? implode(', ', $deletedFiles) : 'none';
        $summary = "[LOG-ROTATE] rotated={$rotInfo} | deleted={$delInfo}";
        echo $summary . PHP_EOL;
        @file_put_contents($mainLogFile, '[' . date('Y-m-d H:i:s') . '] ' . $summary . PHP_EOL, FILE_APPEND | LOCK_EX);
    }
} catch (Throwable $e) {
    $errMsg = '[LOG-ROTATE FATAL] ' . $e->getMessage();
    fwrite(STDERR, $errMsg . PHP_EOL);
    @file_put_contents($mainLogFile, '[' . date('Y-m-d H:i:s') . '] ' . $errMsg . PHP_EOL, FILE_APPEND | LOCK_EX);
    $exitCode = 1;
} finally {
    $lock->release();
}

exit($exitCode);