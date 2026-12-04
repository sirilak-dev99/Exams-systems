<?php
// ---------- หน้าข้อสอบ ----------
if (isset($_GET['view'])) {
    require __DIR__ . '/view.php';
    return;
}

// ---------- ตรวจข้อสอบซ้ำ ----------
if (isset($_GET['duplicates'])) {
    require __DIR__ . '/duplicates.php';
    return;
}

// ---------- จัดการสถานการณ์ ----------
if (isset($_GET['scenarios'])) {
    require __DIR__ . '/scenarios.php';
    return;
}

// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คลังข้อสอบ';
$pageScripts = ['/js/question-version.js', '/js/pages/questions.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อความ ----------
$typeLabels = [
    'multiple_choice' => 'ปรนัย',
    'true_false'      => 'ถูก/ผิด',
    'short_answer'    => 'ตอบสั้น',
    'essay'           => 'อัตนัย',
    'matching'        => 'จับคู่',
];
$bloomLevels = [
    'remember'   => 'จำ',
    'understand' => 'เข้าใจ',
    'apply'      => 'นำไปใช้',
    'analyze'    => 'วิเคราะห์',
    'evaluate'   => 'ประเมินค่า',
    'create'     => 'สร้างสรรค์',
];
$statusLabels = ['draft' => 'ฉบับร่าง', 'published' => 'เผยแพร่', 'archived' => 'เก็บถาวร'];
$filters = [
    ['qbCourse',  'school', 'รายวิชา',   []],
    ['qbChapter', 'book',   'บท',        []],
    ['qbType',    'list',   'ประเภท',    $typeLabels],
    ['qbBloom',   'chart',  'ระดับ Bloom', $bloomLevels],
    ['qbStatus',  'tag',    'สถานะ',     $statusLabels],
];
$stats = [
    ['all',       'bank',    'ข้อสอบทั้งหมด', ''],
    ['draft',     'pencil',  'ฉบับร่าง',      ''],
    ['published', 'check',   'เผยแพร่',       'qb-stat--ok'],
    ['archived',  'archive', 'เก็บถาวร',      ''],
];
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero" aria-label="คลังข้อสอบ">
    <svg class="hub-hero__deco qb-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><ellipse cx="260" cy="70" rx="56" ry="18" fill="#FFFFFF" fill-opacity=".9"/><path d="M204 70v70c0 10 25 18 56 18s56-8 56-18V70c0 10-25 18-56 18s-56-8-56-18z" fill="#FFF2B2"/><path d="M204 104c0 10 25 18 56 18s56-8 56-18" stroke="#FFFFFF" stroke-width="4" fill="none"/><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="dash-hero__icon"><?= ui_icon('bank', 64) ?></span>
    <div class="greet__text">
        <h1>คลังข้อสอบ</h1>
        <p>จัดเก็บ ค้นหา และจัดการข้อสอบแยกตามรายวิชาและบท</p>
    </div>
    <div class="hub-hero__actions">
        <a class="btn btn--primary" href="<?= Security::escape($appUrl) ?>/questions/create">+ เพิ่มข้อสอบ</a>
        <a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/import/questions"><?= ui_icon('upload', 20) ?> นำเข้าข้อสอบ</a>
        <a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/questions?scenarios=1"><?= ui_icon('file', 20) ?> จัดการสถานการณ์</a>
        <a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/questions?duplicates=1"><?= ui_icon('copy', 20) ?> ตรวจข้อสอบซ้ำ</a>
    </div>
</section>

<?php /* ---------- ตัวกรอง ---------- */ ?>
<section class="card qb-filters" aria-label="ตัวกรองข้อสอบ">
    <?php foreach ($filters as [$id, $icon, $label, $options]): ?>
        <label class="qb-filter" for="<?= $id ?>">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon($icon, 22) ?></span>
            <span class="qb-filter__text">
                <b><?= Security::escape($label) ?></b>
                <select id="<?= $id ?>"<?= $id === 'qbChapter' ? ' disabled' : '' ?>>
                    <option value="">ทั้งหมด</option>
                    <?php foreach ($options as $value => $text): ?>
                        <option value="<?= Security::escape($value) ?>"><?= Security::escape($text) ?></option>
                    <?php endforeach; ?>
                </select>
            </span>
        </label>
    <?php endforeach; ?>
    <label class="qb-search">
        <?= ui_icon('search', 20) ?>
        <span class="sr-only">ค้นหาข้อสอบ</span>
        <input type="search" id="qbSearch" placeholder="ค้นหาด้วยข้อความหรือรหัส" autocomplete="off">
    </label>
    <button class="btn btn--secondary qb-reset" type="button" id="qbReset" hidden><?= ui_icon('refresh', 18) ?> ล้างตัวกรอง</button>
</section>

<?php /* ---------- สรุป ---------- */ ?>
<section class="card qb-stats" aria-label="สรุปจำนวนข้อสอบ">
    <?php foreach ($stats as [$key, $icon, $label, $mod]): ?>
        <button class="qb-stat <?= $mod ?>" type="button" data-stat-filter="<?= $key === 'all' ? '' : $key ?>" aria-label="แสดง<?= Security::escape($label) ?>">
            <span class="qb-stat__icon" aria-hidden="true"><?= ui_icon($icon, 24) ?></span>
            <span><small><?= Security::escape($label) ?></small><b><span data-stat="<?= $key ?>">—</span> ข้อ</b></span>
        </button>
    <?php endforeach; ?>
</section>

<?php /* ---------- เลือกหลายข้อ ---------- */ ?>
<div class="qb-bulk" id="qbBulk" role="region" aria-label="เลือกหลายข้อ" hidden>
    <b id="qbBulkCount">เลือกแล้ว 0 ข้อ</b>
    <button class="btn qb-bulk__btn qb-bulk__btn--solid" type="button" data-bulk="published">เผยแพร่</button>
    <button class="btn qb-bulk__btn" type="button" data-bulk="archived">เก็บถาวร</button>
    <button class="btn qb-bulk__btn" type="button" id="qbBulkClear">ยกเลิกการเลือก</button>
</div>

<?php /* ---------- รายการ ---------- */ ?>
<section class="card card--flush">
    <div class="table-wrap">
        <table class="table qb-table">
            <thead>
                <tr>
                    <th scope="col" class="qb-table__check"><input type="checkbox" id="qbAll" aria-label="เลือกทั้งหมดในหน้านี้"></th>
                    <th scope="col">รหัสข้อสอบ</th>
                    <th scope="col">ตัวอย่างข้อความโจทย์</th>
                    <th scope="col">รายวิชา / บท</th>
                    <th scope="col">ประเภท</th>
                    <th scope="col">ระดับ Bloom</th>
                    <th scope="col" class="num">คะแนน</th>
                    <th scope="col">สถานะ</th>
                    <th scope="col" class="center">จัดการ</th>
                </tr>
            </thead>
            <tbody id="qbRows">
                <tr><td colspan="9"><div class="empty"><b>กำลังโหลด…</b></div></td></tr>
            </tbody>
        </table>
    </div>
    <div class="ex-foot">
        <span id="qbFoot" aria-live="polite"></span>
        <nav class="pager" id="qbPager" aria-label="เลือกหน้า"></nav>
    </div>
    <div class="ex-legend">
        <b>ปุ่มในคอลัมน์จัดการ:</b>
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('eye', 16) ?></i> ดูข้อสอบ</span>
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('pencil', 16) ?></i> แก้ไข</span>
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('more', 16) ?></i> คัดลอก · เผยแพร่/เก็บถาวร · ประวัติฉบับ</span>
    </div>
</section>

<?php /* ---------- เมนูเพิ่มเติม ---------- */ ?>
<div class="ex-menu" id="qbMenu" role="menu" hidden>
    <button type="button" role="menuitem" data-act="copy"><?= ui_icon('copy', 18) ?> คัดลอกเป็นข้อใหม่</button>
    <button type="button" role="menuitem" data-act="status"><?= ui_icon('check', 18) ?> <span id="qbMenuStatus">เผยแพร่</span></button>
    <button type="button" role="menuitem" data-act="versions"><?= ui_icon('log', 18) ?> ดูประวัติฉบับ</button>
    <button type="button" role="menuitem" data-act="delete" class="is-danger"><?= ui_icon('trash', 18) ?> ลบข้อสอบ</button>
</div>

<?php /* ---------- ประวัติฉบับ ---------- */ ?>
<div class="modal" id="qbVersionModal" role="dialog" aria-modal="true" aria-labelledby="qbVersionTitle">
    <div class="modal__box qvh">
        <div class="qver__head">
            <span class="qver__icon" aria-hidden="true"><?= ui_icon('log', 26) ?></span>
            <div class="grow">
                <div class="qver__titlerow"><h2 id="qbVersionTitle">ประวัติฉบับ</h2><span class="badge qver__badge--old" id="qbVersionCount" hidden></span></div>
                <p class="qver__meta" id="qbVersionSub">แก้ข้อที่เคยใช้สอบแล้ว ระบบเก็บเป็นฉบับใหม่ ชุดสอบเดิมยังใช้ฉบับเดิม</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="qvh__body" id="qbVersionBody" aria-live="polite"></div>
        <div class="qver__foot">
            <p class="qver__hint">ชุดสอบที่สร้างแล้วยังใช้ฉบับเดิม · ลบได้เฉพาะฉบับเก่าที่ไม่มีชุดสอบใช้</p>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
            <a class="btn btn--primary" id="qbVersionEdit" href="#"><?= ui_icon('pencil', 18) ?> สร้างฉบับใหม่</a>
        </div>
    </div>
</div>

<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
