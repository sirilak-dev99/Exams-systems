<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'งานตรวจของฉัน';
$pageTitle   = $crumbTitle;
$pageScripts = ['/js/pages/grading-queue.js'];
require dirname(__DIR__) . '/includes/header.php';

$gqFilters = ['wait' => ['รอตรวจ', 'inbox'], 'doing' => ['กำลังตรวจ', 'pencil'], 'done' => ['ตรวจแล้ว', 'check'], '' => ['ทั้งหมด', 'list']];
?>
<div class="gq" id="gradingQueue" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-label="<?= Security::escape($pageTitle) ?>">
        <span class="dash-hero__icon" aria-hidden="true"><?= ui_icon('pencil', 64) ?></span>
        <div class="greet__text">
            <h1><?= Security::escape($pageTitle) ?></h1>
            <p>คำตอบข้อเขียนที่ได้รับมอบหมายให้ตรวจ จากทุกชุดสอบ · ระบบซ่อนชื่อนิสิตระหว่างตรวจ</p>
        </div>
    </section>

    <?php /* ---------- สรุป ---------- */ ?>
    <section class="card qb-stats" aria-label="สรุปงานตรวจ">
        <div class="qb-stat rh-stat--warn"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('inbox', 24) ?></span><span><small>รอตรวจ</small><b id="gqWait">—</b></span></div>
        <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('pencil', 24) ?></span><span><small>กำลังตรวจ</small><b id="gqDoing">—</b></span></div>
        <div class="qb-stat qb-stat--ok"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('check', 24) ?></span><span><small>ตรวจแล้ว</small><b id="gqDone">—</b></span></div>
        <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('clip', 24) ?></span><span><small>ชุดสอบที่มีงาน</small><b id="gqExams">—</b></span></div>
    </section>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters" aria-label="ตัวกรองงานตรวจ">
        <div class="gq-seg cv-tabbar" role="radiogroup" aria-label="สถานะงานตรวจ">
            <?php foreach ($gqFilters as $value => [$label, $icon]): ?>
                <label><input type="radio" name="gqStatus" value="<?= $value ?>"<?= $value === 'wait' ? ' checked' : '' ?>><span><?= ui_icon($icon, 18) ?><?= $label ?> <em data-count="<?= $value ?>"></em></span></label>
            <?php endforeach; ?>
        </div>
        <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาชุดสอบหรือโจทย์</span><input type="search" id="gqSearch" placeholder="ค้นหาชุดสอบหรือโจทย์" autocomplete="off"></label>
    </section>

    <div class="alert alert--danger" id="gqError" role="alert" hidden><b></b></div>
    <p class="muted" id="gqProgress" aria-live="polite">กำลังโหลดงานตรวจ…</p>
    <div class="gq-list" id="gqList" aria-live="polite"></div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
