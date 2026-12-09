<?php

declare(strict_types=1);

final class CronLock
{
    /** @var resource|null */
    private $handle = null;
    private string $lockFile;

    public function __construct(string $jobName, ?string $lockDir = null)
    {
        $safeName = preg_replace('/[^a-zA-Z0-9._-]/', '_', $jobName) ?: 'cron_job';
        $dir = $lockDir ?? (dirname(__DIR__) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'locks');

        if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
            throw new RuntimeException("ไม่สามารถสร้างโฟลเดอร์ล็อกได้: {$dir}");
        }

        $this->lockFile = $dir . DIRECTORY_SEPARATOR . $safeName . '.lock';
    }

    /**
     * พยายามจองล็อกแบบไม่รอคิว (Non-blocking)
     * คืนค่า true ถ้าได้ล็อก, false ถ้ารอบก่อนหน้ายังรันไม่เสร็จ
     */
    public function acquire(): bool
    {
        $fp = fopen($this->lockFile, 'c+');
        if ($fp === false) {
            throw new RuntimeException("ไม่สามารถเปิดไฟล์ล็อกได้: {$this->lockFile}");
        }

        if (!flock($fp, LOCK_EX | LOCK_NB)) {
            fclose($fp);
            return false;
        }

        // บันทึก PID และเวลาเริ่มรันไว้ดูตอน Debug
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode([
            'pid'        => getmypid(),
            'started_at' => date('c'),
        ], JSON_UNESCAPED_SLASHES) . PHP_EOL);
        fflush($fp);

        $this->handle = $fp;
        return true;
    }

    public function release(): void
    {
        if (is_resource($this->handle)) {
            flock($this->handle, LOCK_UN);
            fclose($this->handle);
            $this->handle = null;
        }
    }

    public function __destruct()
    {
        $this->release();
    }
}