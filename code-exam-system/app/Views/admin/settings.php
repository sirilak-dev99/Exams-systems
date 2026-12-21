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
<?php $banner = [
    'id' => 'setTitle',
    'icon' => 'gear',
    'title' => $pageTitle,
    'text' => 'ปรับค่าการทำงานของระบบ ทุกการแก้ไขจะถูกบันทึกในบันทึกการใช้งาน',
]; require dirname(__DIR__) . '/includes/page-banner.php'; ?>

<?php /* ---------- สรุป ---------- */ ?>
<ul class="cs-tiles st-tiles" aria-label="สรุปการตั้งค่าระบบ">
    <li class="cs-tile cs-tile--blue"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('gear', 18) ?></span><span class="cs-tile__label">ค่าที่ปรับได้</span></span><b id="stAll">—</b><span class="cs-tile__sub" id="stAllSub">กำลังโหลด</span></li>
    <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('pencil', 18) ?></span><span class="cs-tile__label">ปรับจากค่าเริ่มต้น</span></span><b id="stCustom">—</b><span class="cs-tile__sub" id="stCustomSub"></span></li>
    <li class="cs-tile cs-tile--sun"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('lock', 18) ?></span><span class="cs-tile__label">ออกจากระบบอัตโนมัติ</span></span><b id="stIdle"><?= (int)$idleMinutes ?> นาที</b><span class="cs-tile__sub">เมื่อไม่มีการใช้งาน</span></li>
    <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('log', 18) ?></span><span class="cs-tile__label">แก้ไขล่าสุด</span></span><b id="stLast">—</b><span class="cs-tile__sub" id="stLastSub"></span></li>
</ul>

<div class="st-layout">
<?php /* ---------- ค่าที่ปรับได้ ---------- */ ?>
<form class="as-form" id="asForm" novalidate>
    <div id="asGroups" class="as-form" aria-live="polite"><div class="card"><div class="empty empty--sm"><?= ui_icon('gear', 32) ?><b>กำลังโหลดการตั้งค่า…</b></div></div></div>
    <div class="alert alert--danger" id="asError" role="alert" tabindex="-1" hidden><?= ui_icon('shield', 22) ?><div><b>บันทึกไม่สำเร็จ</b><span id="asErrorText"></span></div></div>
    <section class="card card--flush as-group as-save" id="asSave" aria-labelledby="asSaveTitle" hidden>
        <div class="card__head">
            <h2 id="asSaveTitle"><?= ui_icon('check', 22) ?><span>บันทึกการเปลี่ยนแปลง</span></h2>
            <span class="as-group__count as-save__count" id="asDirty" aria-live="polite">ยังไม่มีการแก้ไข</span>
        </div>
        <div class="as-save__body">
            <div class="field as-save__reason">
                <label class="field__label" for="asReason">เหตุผลการแก้ไข <span class="muted">(ไม่บังคับ)</span></label>
                <input class="input" id="asReason" maxlength="500" placeholder="เช่น ปรับตามมติที่ประชุมคณะ" aria-describedby="asReasonHint">
                <span class="field__hint" id="asReasonHint">เหตุผลจะแสดงคู่กับการแก้ไขในบันทึกการใช้งาน</span>
            </div>
            <div class="as-save__bar">
                <button type="button" class="btn btn--ghost" id="asUndo" disabled>ยกเลิกการแก้ไข</button>
                <button type="submit" class="btn btn--primary" id="asSubmit" disabled>บันทึกการตั้งค่า</button>
            </div>
        </div>
    </section>
</form>

<aside class="st-side" aria-label="ข้อมูลอ้างอิง">
    <?php /* ---------- ระบบ ---------- */ ?>
    <section class="card card--flush" aria-labelledby="stInfoTitle">
        <div class="card__head"><h2 id="stInfoTitle"><?= ui_icon('home', 22) ?><span>ข้อมูลระบบ</span></h2></div>
        <dl class="st-info">
            <div><dt>ชื่อระบบ</dt><dd><?= Security::escape((string)env('APP_NAME', 'Exam System')) ?></dd></div>
            <div><dt>ที่อยู่ระบบ</dt><dd class="st-info__url"><?= Security::escape($appUrl) ?></dd></div>
            <div><dt>เขตเวลา</dt><dd><?= Security::escape(date_default_timezone_get()) ?></dd></div>
        </dl>
    </section>

    <?php /* ---------- ระดับ Bloom ---------- */ ?>
    <section class="card card--flush" aria-labelledby="stBloomTitle">
        <div class="card__head"><h2 id="stBloomTitle"><?= ui_icon('layers', 22) ?><span>ระดับการเรียนรู้ (Bloom)</span></h2></div>
        <p class="st-side__note">ใช้จัดหมวดข้อสอบและวิเคราะห์ผลสอบ เรียงจากระดับพื้นฐานไปขั้นสูง</p>
        <ol class="st-bloom">
            <?php $i = 0; foreach ($bloomLevels as $code => $name): ?>
                <li><span class="st-bloom__no"><?= ++$i ?></span><span class="st-bloom__name"><?= Security::escape($name) ?></span><span class="st-bloom__code"><?= Security::escape($code) ?></span></li>
            <?php endforeach; ?>
        </ol>
    </section>
</aside>
</div>

<template id="asIcons">
    <i data-g="security"><?= ui_icon('shield', 22) ?></i>
    <i data-g="exam_defaults"><?= ui_icon('file', 22) ?></i>
    <i data-g="import"><?= ui_icon('upload', 22) ?></i>
    <i data-g="default"><?= ui_icon('gear', 22) ?></i>
</template>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
