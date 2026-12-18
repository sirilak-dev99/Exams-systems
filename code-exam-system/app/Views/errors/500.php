<?php
// ---------- ค่าพื้นฐาน (ไม่พึ่ง header เพราะระบบอาจพังอยู่) ----------
$base = rtrim(str_replace('\\', '/', dirname((string)($_SERVER['SCRIPT_NAME'] ?? '/'))), '/');
$esc  = static fn (string $v): string => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');
$ref  = date('YmdHis');
?>
<!DOCTYPE html>
<html lang="th">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>เกิดข้อผิดพลาดในระบบ</title>
    <link rel="icon" type="image/svg+xml" href="<?= $esc($base) ?>/assets/img/favicon.svg">
    <link rel="stylesheet" href="<?= $esc($base) ?>/assets/css/app.css">
</head>
<body class="error-page">
    <main class="error-page__main">
        <?php /* ---------- ข้อความ ---------- */ ?>
        <section class="card error-card">
            <span class="error-card__code">500</span>
            <h1>ระบบขัดข้องชั่วคราว</h1>
            <p class="muted">ข้อมูลที่บันทึกไว้แล้วยังอยู่ครบ ลองโหลดหน้านี้ใหม่อีกครั้งในอีกสักครู่</p>
            <p class="muted">ถ้ายังเกิดซ้ำ แจ้งผู้ดูแลระบบพร้อมรหัสอ้างอิง <b class="code"><?= $esc($ref) ?></b></p>
            <div class="btn-row">
                <button class="btn btn--primary" type="button" onclick="location.reload()">ลองอีกครั้ง</button>
                <a class="btn btn--secondary" href="<?= $esc($base) ?>/">กลับหน้าหลัก</a>
            </div>
        </section>
    </main>
</body>
</html>
