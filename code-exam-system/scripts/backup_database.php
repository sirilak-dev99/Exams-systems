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

$dryRun        = in_array('--dry-run', $argv ?? [], true);
$backupDir     = $projectRoot . '/storage/backups';
$logFile       = $projectRoot . '/logs/app.log';
$retentionDays = 14;
$cutoffTs      = time() - ($retentionDays * 86400);

$lock = new CronLock('backup_database');
if (!$lock->acquire()) {
    echo '[' . date('Y-m-d H:i:s') . "] SKIP: backup_database กำลังทำงานอยู่แล้ว\n";
    exit(0);
}

$exitCode = 0;

try {
    $dbHost = (string)($_ENV['DB_HOST'] ?? getenv('DB_HOST') ?: '127.0.0.1');
    $dbPort = (string)($_ENV['DB_PORT'] ?? getenv('DB_PORT') ?: '3307');
    $dbName = (string)($_ENV['DB_NAME'] ?? getenv('DB_NAME') ?: 'exam_system');
    $dbUser = (string)($_ENV['DB_USER'] ?? getenv('DB_USER') ?: 'root');
    $dbPass = (string)($_ENV['DB_PASS'] ?? getenv('DB_PASS') ?: '');

    if (!is_dir($backupDir) && !$dryRun) {
        if (!@mkdir($backupDir, 0775, true) && !is_dir($backupDir)) {
            throw new RuntimeException("ไม่สามารถสร้างโฟลเดอร์ Backup ได้: {$backupDir}");
        }
    }

    // ค้นหาไฟล์ที่หมดอายุ (เก็บย้อนหลังตาม retentionDays)
    $expiredFiles = [];
    if (is_dir($backupDir)) {
        $existingFiles = glob($backupDir . '/' . $dbName . '_*.sql*') ?: [];
        foreach ($existingFiles as $file) {
            if (!is_file($file)) {
                continue;
            }
            $mtime = filemtime($file);
            if ($mtime !== false && $mtime < $cutoffTs) {
                $expiredFiles[] = $file;
            }
        }
    }

    $timestamp = date('Ymd_His');
    $targetFile = $backupDir . "/{$dbName}_{$timestamp}.sql";
    $useGzip    = function_exists('gzencode');
    if ($useGzip) {
        $targetFile .= '.gz';
    }

    if ($dryRun) {
        $modeLabel = $useGzip ? '.sql.gz' : '.sql';
        echo "[DRY-RUN] DB={$dbName}@{$dbHost}:{$dbPort} | Target={$dbName}_{$timestamp}{$modeLabel} | Expired backups (>{$retentionDays}d): " . count($expiredFiles) . " files" . PHP_EOL;
        exit(0);
    }

    // ค้นหา mysqldump (รองรับทั้ง Linux PATH และ XAMPP Windows)
    $candidates = [
        'mysqldump',
        'D:/XAMPP/mysql/bin/mysqldump.exe',
        'C:/xampp/mysql/bin/mysqldump.exe',
    ];
    $dumpBin = null;
    foreach ($candidates as $bin) {
        if ($bin === 'mysqldump') {
            $check = @shell_exec('which mysqldump 2>/dev/null');
            if (is_string($check) && trim($check) !== '') {
                $dumpBin = trim($check);
                break;
            }
        } elseif (is_file($bin)) {
            $dumpBin = $bin;
            break;
        }
    }

    if ($dumpBin === null) {
        throw new RuntimeException('ไม่พบคำสั่ง mysqldump ในระบบ กรุณาเพิ่ม mysqldump ลงใน PATH หรือติดตั้ง mysql-client');
    }

    // ส่งรหัสผ่านผ่าน MYSQL_PWD เพื่อเลี่ยงการแสดงรหัสผ่านบน Command Line
    $envPrefix = '';
    if ($dbPass !== '') {
        if (DIRECTORY_SEPARATOR === '\\') {
            $envPrefix = 'set "MYSQL_PWD=' . str_replace('"', '', $dbPass) . '" && ';
        } else {
            $envPrefix = 'MYSQL_PWD=' . escapeshellarg($dbPass) . ' ';
        }
    }

    $cmd = $envPrefix
        . escapeshellarg($dumpBin)
        . ' --host=' . escapeshellarg($dbHost)
        . ' --port=' . escapeshellarg($dbPort)
        . ' --user=' . escapeshellarg($dbUser)
        . ' --single-transaction --routines --triggers --default-character-set=utf8mb4 '
        . escapeshellarg($dbName);

    if (DIRECTORY_SEPARATOR === '\\') {
        $cmd .= ' 2>NUL';
    } else {
        $cmd .= ' 2>/dev/null';
    }

    $output = [];
    $retVar = 0;
    exec($cmd, $output, $retVar);
    $sqlDump = implode(PHP_EOL, $output);

    if ($retVar !== 0 || trim($sqlDump) === '') {
        throw new RuntimeException("mysqldump ล้มเหลว (exit code={$retVar}) ตรวจสอบการเชื่อมต่อฐานข้อมูลและสิทธิ์ผู้ใช้");
    }

    $contentToWrite = $useGzip ? gzencode($sqlDump . PHP_EOL, 6) : ($sqlDump . PHP_EOL);
    if ($contentToWrite === false || @file_put_contents($targetFile, $contentToWrite, LOCK_EX) === false) {
        throw new RuntimeException("ไม่สามารถบันทึกไฟล์ Backup ลง {$targetFile}");
    }

    $deletedNames = [];
    foreach ($expiredFiles as $oldFile) {
        if (@unlink($oldFile)) {
            $deletedNames[] = basename($oldFile);
        }
    }

    $fileSizeKb = round((filesize($targetFile) ?: 0) / 1024, 1);
    $delInfo    = $deletedNames !== [] ? implode(', ', $deletedNames) : 'none';
    $summary    = "[DB-BACKUP] file=" . basename($targetFile) . " ({$fileSizeKb} KB) | deleted_expired={$delInfo}";
    echo $summary . PHP_EOL;
    @file_put_contents($logFile, '[' . date('Y-m-d H:i:s') . '] ' . $summary . PHP_EOL, FILE_APPEND | LOCK_EX);
} catch (Throwable $e) {
    $errMsg = '[DB-BACKUP ERROR] ' . $e->getMessage();
    fwrite(STDERR, $errMsg . PHP_EOL);
    @file_put_contents($logFile, '[' . date('Y-m-d H:i:s') . '] ' . $errMsg . PHP_EOL, FILE_APPEND | LOCK_EX);
    $exitCode = 1;
} finally {
    $lock->release();
}

exit($exitCode);