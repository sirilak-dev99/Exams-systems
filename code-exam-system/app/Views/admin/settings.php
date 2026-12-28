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

// ---------- ตัวเลขสรุป: [id, ค่า, ชื่อ, ไอคอน] ----------
$kpis = [
    ['stAll', '—', 'ค่าที่ปรับได้', 'gear'],
    ['stCustom', '—', 'ต่างจากค่าเริ่มต้น', 'pencil'],
    ['stIdle', (int)$idleMinutes . ' นาที', 'ออกจากระบบอัตโนมัติ', 'lock'],
    ['stLast', '—', 'แก้ไขล่าสุด', 'calendar'],
];
?>
<div class="at-page" id="adminSettings">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="home-head nw-head cat-head" aria-labelledby="setTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="setTitle"><?= Security::escape($pageTitle) ?></h1>
                <p class="home-head__date"><?= ui_icon('gear', 18) ?><span>ปรับค่าการทำงานของระบบ ทุกการแก้ไขจะถูกบันทึกในบันทึกการใช้งาน</span></p>
            </div>
            <div class="qbk-actions">
                <a class="btn slc-head__btn" href="<?= Security::escape($appUrl) ?>/admin/settings?view=audit"><?= ui_icon('log', 18) ?> ดูประวัติการแก้ไข</a>
            </div>
        </div>
        <ul class="home-kpis cat-kpis ad-kpis" aria-label="สรุปการตั้งค่าระบบ">
            <?php foreach ($kpis as [$key, $value, $label, $icon]): ?>
                <li class="cat-kpi">
                    <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                    <span class="home-kpi__text"><b id="<?= Security::escape($key) ?>"><?= Security::escape($value) ?></b><span><?= Security::escape($label) ?></span></span>
                </li>
            <?php endforeach; ?>
        </ul>
    </section>

    <div class="st-layout">
        <?php /* ---------- ค่าที่ปรับได้ ---------- */ ?>
        <form class="st-form" id="asForm" novalidate>
            <div id="asGroups" class="st-form" aria-live="polite"><div class="home-sec cat-sheet"><div class="empty empty--sm"><b>กำลังโหลดการตั้งค่า…</b></div></div></div>
            <div class="alert alert--danger" id="asError" role="alert" tabindex="-1" hidden><?= ui_icon('shield', 22) ?><div><b>บันทึกไม่สำเร็จ</b><span id="asErrorText"></span></div></div>
            <section class="st-save" id="asSave" aria-label="บันทึกการเปลี่ยนแปลง" hidden>
                <b class="st-save__count" id="asDirty" aria-live="polite"></b>
                <label class="st-save__reason" for="asReason">
                    <span>เหตุผลการแก้ไข (ไม่บังคับ)</span>
                    <input class="input" id="asReason" maxlength="500" placeholder="เช่น ปรับตามมติที่ประชุมคณะ" autocomplete="off">
                </label>
                <div class="st-save__bar">
                    <button type="button" class="btn btn--ghost" id="asUndo">ยกเลิก</button>
                    <button type="submit" class="btn btn--primary" id="asSubmit">บันทึกการตั้งค่า</button>
                </div>
            </section>
        </form>

        <aside class="st-side" aria-label="ข้อมูลอ้างอิง">
            <?php /* ---------- ข้อมูลระบบ ---------- */ ?>
            <section class="home-sec cat-sheet" aria-labelledby="stInfoTitle">
                <div class="home-sec__head"><h2 id="stInfoTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('home', 18) ?></span>ข้อมูลระบบ</h2></div>
                <dl class="st-info">
                    <div><dt>ชื่อระบบ</dt><dd><?= Security::escape((string)env('APP_NAME', 'Exam System')) ?></dd></div>
                    <div><dt>ที่อยู่ระบบ</dt><dd><?= Security::escape($appUrl) ?></dd></div>
                    <div><dt>เขตเวลา</dt><dd><?= Security::escape(date_default_timezone_get()) ?></dd></div>
                </dl>
            </section>

            <?php /* ---------- ระดับ Bloom ---------- */ ?>
            <section class="home-sec cat-sheet" aria-labelledby="stBloomTitle">
                <div class="home-sec__head"><h2 id="stBloomTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('layers', 18) ?></span>ระดับการเรียนรู้ (Bloom)</h2></div>
                <p class="st-side__note">ใช้จัดหมวดข้อสอบและวิเคราะห์ผลสอบ เรียงจากระดับพื้นฐานไปขั้นสูง · แก้ไขไม่ได้</p>
                <ol class="st-bloom">
                    <?php $i = 0; foreach ($bloomLevels as $code => $name): ?>
                        <li><span class="st-bloom__no"><?= ++$i ?></span><b><?= Security::escape($name) ?></b><span class="st-bloom__code"><?= Security::escape($code) ?></span></li>
                    <?php endforeach; ?>
                </ol>
            </section>
        </aside>
    </div>

    <template id="asIcons">
        <i data-g="security"><?= ui_icon('shield', 18) ?></i>
        <i data-g="exam_defaults"><?= ui_icon('file', 18) ?></i>
        <i data-g="import"><?= ui_icon('upload', 18) ?></i>
        <i data-g="default"><?= ui_icon('gear', 18) ?></i>
    </template>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
