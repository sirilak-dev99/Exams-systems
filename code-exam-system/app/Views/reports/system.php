<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'รายงาน';
$pageTitle   = 'รายงาน';
$pageScripts = ['/js/pages/system-reports.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- รายการรายงาน: [หมวด => [[คีย์, ชื่อในเมนู, ชื่อเต็ม, ไอคอน, ดูได้]]] ----------
$canUsers    = Security::hasPermission('user.manage');
$canSettings = Security::hasPermission('system.settings');
$reportGroups = [
    'ผู้ใช้และรายวิชา' => [
        ['users',   'รายชื่อผู้ใช้งาน', 'แสดงรายชื่อผู้ใช้งานทั้งหมด (แยกกลุ่มตามผู้ใช้)', 'users', $canUsers],
        ['courses', 'รายชื่อวิชา',     'แสดงรายชื่อวิชาทั้งหมด (แยกกลุ่มตามกลุ่มวิชา)', 'book', true],
    ],
    'คลังข้อสอบ' => [
        ['q-course',   'ข้อสอบแยกตามวิชา',        'จำนวนข้อสอบทั้งหมดแยกตามวิชา', 'chart', true],
        ['q-concept',  'ข้อสอบแยกตามแนวคิดหลัก',  'จำนวนข้อสอบทั้งหมดแยกตามแนวคิดหลัก', 'layers', true],
        ['q-author',   'ข้อสอบที่อาจารย์ออก',      'จำนวนข้อสอบในคลังที่อาจารย์เป็นผู้ออก', 'pencil', true],
        ['duplicates', 'ข้อสอบที่ซ้ำกัน',          'รายงานข้อสอบที่ซ้ำกัน', 'copy', true],
        ['concepts',   'แนวคิดหลักที่สร้าง',       'จำนวนแนวคิดหลักที่สร้าง', 'tag', true],
    ],
    'ชุดสอบ' => [
        ['e-author', 'ชุดสอบที่อาจารย์ออก', 'จำนวนชุดสอบวัดผลที่อาจารย์เป็นผู้ออก', 'clip', true],
    ],
    'ระบบ' => [
        ['usage', 'ประวัติการใช้งาน', 'ประวัติการใช้งาน', 'log', $canSettings],
    ],
];
?>
<div class="rh sr" id="systemReports" data-users="<?= $canUsers ? '1' : '0' ?>" data-settings="<?= $canSettings ? '1' : '0' ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-labelledby="srPageTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="dash-hero__icon" aria-hidden="true"><?= ui_icon('list', 64) ?></span>
        <div class="greet__text">
            <h1 id="srPageTitle">รายงาน</h1>
            <p>รายงานภาพรวมของระบบ · ผู้ใช้ รายวิชา คลังข้อสอบ และชุดสอบ · ส่งออกเป็น CSV ได้ทุกรายงาน</p>
        </div>
    </section>

    <div class="sr-layout">
        <?php /* ---------- รายการ ---------- */ ?>
        <nav class="card card--flush sr-menu" aria-label="รายการรายงาน">
            <?php foreach ($reportGroups as $group => $items): ?>
                <?php $items = array_filter($items, fn ($r) => $r[4]); ?>
                <?php if (!$items) { continue; } ?>
                <h2 class="sr-menu__group"><?= Security::escape($group) ?></h2>
                <ul>
                    <?php foreach ($items as [$key, $label, $full, $icon]): ?>
                        <li><a href="#<?= $key ?>" data-report="<?= $key ?>" data-title="<?= Security::escape($full) ?>"><span class="sr-menu__ico" aria-hidden="true"><?= ui_icon($icon, 18) ?></span><span class="sr-menu__text"><?= Security::escape($label) ?></span></a></li>
                    <?php endforeach; ?>
                </ul>
            <?php endforeach; ?>
        </nav>

        <?php /* ---------- เนื้อหารายงาน ---------- */ ?>
        <section class="card card--flush sr-body" aria-labelledby="srHeading">
            <div class="card__head sr-body__head">
                <div>
                    <h2 id="srHeading" tabindex="-1"><?= ui_icon('list', 24) ?><span id="srTitle">—</span></h2>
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
