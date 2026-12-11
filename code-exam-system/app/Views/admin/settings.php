<?php
// ---------- บันทึกการใช้งาน ----------
if (($_GET['view'] ?? '') === 'audit') {
    require __DIR__ . '/audit.php';
    return;
}
if (($_GET['view'] ?? '') === 'logins') {
    require __DIR__ . '/logins.php';
    return;
}

// ---------- ค่าพื้นฐาน ----------
$crumbTitle = 'ตั้งค่าระบบ';
require dirname(__DIR__) . '/includes/header.php';

// ---------- ค่าที่ระบบใช้อยู่ ----------
$idleMinutes = intdiv(Security::IDLE_TIMEOUT_SECONDS, 60);
$bloomLevels = ['REM' => 'จำ', 'UND' => 'เข้าใจ', 'APP' => 'นำไปใช้', 'ANA' => 'วิเคราะห์', 'EVA' => 'ประเมินค่า', 'CRE' => 'สร้างสรรค์'];
?>
<?php /* ---------- หัวข้อ ---------- */ ?>
<section class="greet hub-hero stu-hero" aria-labelledby="setTitle">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('gear', 34) ?></span>
    <div class="greet__text">
        <h1 id="setTitle"><?= Security::escape($pageTitle) ?></h1>
        <p>ค่าการทำงานที่ระบบใช้อยู่ในขณะนี้</p>
    </div>
</section>

<div class="alert" role="note"><?= ui_icon('lock', 22) ?><div><b>หน้านี้แสดงค่าเพื่อดูอย่างเดียว</b><span>การเปลี่ยนค่าเหล่านี้ทำที่ไฟล์ตั้งค่าของเซิร์ฟเวอร์ ติดต่อผู้ดูแลเซิร์ฟเวอร์ของคณะหากต้องการปรับ</span></div></div>

<?php /* ---------- ระบบ ---------- */ ?>
<section class="card">
    <div class="card__head"><h2>ระบบ</h2></div>
    <dl class="info-list">
        <dt>ชื่อระบบ</dt>
        <dd><?= Security::escape((string)env('APP_NAME', 'Exam System')) ?></dd>
        <dt>ที่อยู่ระบบ</dt>
        <dd class="code"><?= Security::escape($appUrl) ?></dd>
        <dt>เขตเวลา</dt>
        <dd><?= Security::escape(date_default_timezone_get()) ?></dd>
        <dt>ออกจากระบบอัตโนมัติ</dt>
        <dd>เมื่อไม่มีการใช้งาน <?= $idleMinutes ?> นาที</dd>
    </dl>
</section>

<?php /* ---------- ระดับ Bloom ---------- */ ?>
<section class="card card--flush">
    <div class="card__head"><h2>ระดับการเรียนรู้ (Bloom)</h2><p>ใช้จัดหมวดข้อสอบและวิเคราะห์ผลสอบ</p></div>
    <div class="table-wrap">
        <table class="table">
            <thead>
                <tr>
                    <th scope="col" class="num">ลำดับ</th>
                    <th scope="col">ระดับ</th>
                    <th scope="col">รหัส</th>
                </tr>
            </thead>
            <tbody>
                <?php $i = 0; foreach ($bloomLevels as $code => $name): ?>
                    <tr>
                        <td class="num"><?= ++$i ?></td>
                        <td><?= Security::escape($name) ?></td>
                        <td class="code"><?= Security::escape($code) ?></td>
                    </tr>
                <?php endforeach; ?>
            </tbody>
        </table>
    </div>
</section>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
