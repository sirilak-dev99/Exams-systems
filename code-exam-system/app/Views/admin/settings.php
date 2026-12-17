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
$pageScripts = ['/js/pages/admin-settings.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ค่าที่ระบบใช้อยู่ ----------
$idleMinutes = class_exists('SystemSettingModel') ? SystemSettingModel::getInt('idle_timeout_min', intdiv(Security::IDLE_TIMEOUT_SECONDS, 60)) : intdiv(Security::IDLE_TIMEOUT_SECONDS, 60);
$bloomLevels = ['REM' => 'จำ', 'UND' => 'เข้าใจ', 'APP' => 'นำไปใช้', 'ANA' => 'วิเคราะห์', 'EVA' => 'ประเมินค่า', 'CRE' => 'สร้างสรรค์'];
?>
<?php /* ---------- หัวข้อ ---------- */ ?>
<div class="rh as-set" id="adminSettings">
<section class="greet hub-hero stu-hero" aria-labelledby="setTitle">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('gear', 34) ?></span>
    <div class="greet__text">
        <h1 id="setTitle"><?= Security::escape($pageTitle) ?></h1>
        <p>ปรับค่าการทำงานของระบบ ทุกการแก้ไขจะถูกบันทึกในบันทึกการใช้งาน</p>
    </div>
</section>

<?php /* ---------- ค่าที่ปรับได้ ---------- */ ?>
<form class="as-form" id="asForm" novalidate>
    <div id="asGroups" aria-live="polite"><div class="card"><div class="empty empty--sm"><?= ui_icon('gear', 32) ?><b>กำลังโหลดการตั้งค่า…</b></div></div></div>
    <div class="alert alert--danger" id="asError" role="alert" tabindex="-1" hidden><?= ui_icon('shield', 22) ?><div><b>บันทึกไม่สำเร็จ</b><span id="asErrorText"></span></div></div>
    <div class="card as-save" id="asSave" hidden>
        <div class="field as-save__reason">
            <label class="field__label" for="asReason">เหตุผลการแก้ไข <span class="muted">(ไม่บังคับ)</span></label>
            <input class="input" id="asReason" maxlength="500" placeholder="เช่น ปรับตามมติที่ประชุมคณะ" aria-describedby="asReasonHint">
            <span class="field__hint" id="asReasonHint">บันทึกไว้ในบันทึกการใช้งาน</span>
        </div>
        <div class="as-save__bar">
            <span class="as-save__count" id="asDirty" aria-live="polite">ยังไม่มีการแก้ไข</span>
            <button type="button" class="btn btn--ghost" id="asUndo" disabled>ยกเลิกการแก้ไข</button>
            <button type="submit" class="btn btn--primary" id="asSubmit" disabled>บันทึกการตั้งค่า</button>
        </div>
    </div>
</form>
<template id="asIcons">
    <i data-g="security"><?= ui_icon('shield', 22) ?></i>
    <i data-g="exam_defaults"><?= ui_icon('file', 22) ?></i>
    <i data-g="import"><?= ui_icon('upload', 22) ?></i>
    <i data-g="default"><?= ui_icon('gear', 22) ?></i>
</template>

<?php /* ---------- ระบบ ---------- */ ?>
<section class="card">
    <div class="card__head"><h2>ข้อมูลระบบ</h2></div>
    <dl class="info-list">
        <dt>ชื่อระบบ</dt>
        <dd><?= Security::escape((string)env('APP_NAME', 'Exam System')) ?></dd>
        <dt>ที่อยู่ระบบ</dt>
        <dd class="code"><?= Security::escape($appUrl) ?></dd>
        <dt>เขตเวลา</dt>
        <dd><?= Security::escape(date_default_timezone_get()) ?></dd>
        <dt>ออกจากระบบอัตโนมัติ</dt>
        <dd id="asIdle">เมื่อไม่มีการใช้งาน <?= $idleMinutes ?> นาที</dd>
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
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
