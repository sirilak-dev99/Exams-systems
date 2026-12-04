<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'รายงาน';
$pageTitle   = 'รายงาน';
$pageScripts = ['/js/pages/system-reports.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- รายการรายงาน: [คีย์, ชื่อ, สถานะ] ----------
$reports = [
    ['users',      'แสดงรายชื่อผู้ใช้งานทั้งหมด (แยกกลุ่มตามผู้ใช้)', ''],
    ['courses',    'แสดงรายชื่อวิชาทั้งหมด (แยกกลุ่มตามกลุ่มวิชา)', ''],
    ['duplicates', 'รายงานข้อสอบที่ซ้ำกัน', 'teacher'],
    ['q-course',   'จำนวนข้อสอบทั้งหมดแยกตามวิชา', 'pending'],
    ['q-concept',  'จำนวนข้อสอบทั้งหมดแยกตามแนวคิดหลัก', 'pending'],
    ['q-author',   'จำนวนข้อสอบในคลังที่อาจารย์เป็นผู้ออก', 'pending'],
    ['e-author',   'จำนวนชุดสอบวัดผลที่อาจารย์เป็นผู้ออก', 'pending'],
    ['concepts',   'จำนวนแนวคิดหลักที่สร้าง', ''],
    ['usage',      'ประวัติการใช้งาน', ''],
];
$tagLabels = ['pending' => 'รอข้อมูลจากระบบ', 'teacher' => 'ฝั่งอาจารย์'];
?>
<div class="sr" id="systemReports" data-users="<?= Security::hasPermission('user.manage') ? '1' : '0' ?>" data-settings="<?= Security::hasPermission('system.settings') ? '1' : '0' ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-label="รายงาน">
        <span class="dash-hero__icon" aria-hidden="true"><?= ui_icon('list', 64) ?></span>
        <div class="greet__text">
            <h1>รายงาน</h1>
            <p>รายงานภาพรวมของระบบ · ผู้ใช้ รายวิชา คลังข้อสอบ และประวัติการใช้งาน</p>
        </div>
    </section>

    <div class="sr-layout">
        <?php /* ---------- รายการ ---------- */ ?>
        <nav class="card sr-menu" aria-label="รายการรายงาน">
            <h2>รายการรายงาน</h2>
            <ol>
                <?php foreach ($reports as $i => [$key, $label, $tag]): ?>
                    <li><a href="#<?= $key ?>" data-report="<?= $key ?>"><span class="sr-menu__no"><?= $i + 1 ?></span><span class="sr-menu__text"><?= Security::escape($label) ?><?php if ($tag): ?><em class="sr-tag sr-tag--<?= $tag ?>"><?= $tagLabels[$tag] ?></em><?php endif; ?></span></a></li>
                <?php endforeach; ?>
            </ol>
        </nav>

        <?php /* ---------- เนื้อหารายงาน ---------- */ ?>
        <section class="card sr-body" aria-labelledby="srTitle">
            <div class="sr-body__head">
                <div>
                    <h2 id="srTitle">—</h2>
                    <p class="muted" id="srSub"></p>
                </div>
                <div class="sr-body__tools">
                    <label class="qb-search" id="srSearchWrap" hidden><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาในรายงาน</span><input type="search" id="srSearch" placeholder="ค้นหาในรายงาน" autocomplete="off"></label>
                    <button class="btn btn--secondary" type="button" id="srCsv" hidden><?= ui_icon('upload', 18) ?> ส่งออก CSV</button>
                </div>
            </div>
            <div id="srContent" aria-live="polite"><p class="muted">กำลังโหลด…</p></div>
        </section>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
