<?php
// ---------- หน้าจัดชุดสอบ ----------
if (str_ends_with((string)parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/exams/create')) {
    require __DIR__ . '/builder.php';
    return;
}
if (($_GET['view'] ?? '') === 'grading') {
    require __DIR__ . (isset($_GET['exam']) ? '/grade.php' : '/grading.php');
    return;
}
if (($_GET['view'] ?? '') === 'results') {
    require __DIR__ . '/results.php';
    return;
}
if (isset($_GET['proctor'])) {
    require __DIR__ . '/proctor.php';
    return;
}
if (isset($_GET['report'])) {
    require __DIR__ . '/report.php';
    return;
}
if (isset($_GET['exam'])) {
    require __DIR__ . '/detail.php';
    return;
}

// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ชุดสอบ';
$pageScripts = ['/js/pages/exams.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อความ ----------
$kindLabels = [
    'quiz'     => 'สอบย่อย (Quiz)',
    'midterm'  => 'สอบกลางภาค',
    'final'    => 'สอบปลายภาค',
    'pre_post' => 'สอบก่อน / หลังเรียน',
];
$modeLabels = [
    'fixed'     => ['กำหนดข้อสอบเอง', 'เลือกข้อสอบจากคลังทีละข้อ'],
    'blueprint' => ['สุ่มตามสัดส่วน', 'สุ่มจากคลังตาม Blueprint ที่กำหนด'],
];
$statusFilters = [
    'live'      => 'กำลังสอบ',
    'published' => 'เผยแพร่',
    'ended'     => 'หมดเวลาสอบ',
    'draft'     => 'ฉบับร่าง',
    'closed'    => 'ปิดการสอบ',
    'archived'  => 'เก็บถาวร',
];
$showAnswerLabels = [
    'never'          => 'ไม่แสดงเฉลย',
    'after_submit'   => 'หลังส่งข้อสอบ',
    'after_close'    => 'หลังปิดการสอบ',
    'after_announce' => 'หลังประกาศผล',
];
$filters = [
    ['exCourse', 'school',   'รายวิชา',      []],
    ['exTerm',   'calendar', 'ภาคการศึกษา',  []],
    ['exKind',   'list',     'ประเภทการสอบ', ['quiz' => 'Quiz เก็บคะแนน', 'midterm' => 'กลางภาค', 'final' => 'ปลายภาค', 'pre_post' => 'Pre/Post-test']],
    ['exStatus', 'tag',      'สถานะ',        $statusFilters],
];
$stats = [
    ['all',       'file',   'ชุดสอบทั้งหมด', ''],
    ['draft',     'pencil', 'ฉบับร่าง',      ''],
    ['published', 'check',  'เผยแพร่',       'qb-stat--ok'],
    ['closed',    'lock',   'ปิดการสอบ',     ''],
];
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero" aria-label="ชุดสอบ">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="dash-hero__icon"><svg width="72" height="72" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 2.5h6a1 1 0 0 1 1 1V5h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2V3.5a1 1 0 0 1 1-1z" fill="currentColor"/><path d="m8 13.5 3 3 5-6" stroke="#FFFFFF" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
    <div class="greet__text">
        <h1>ชุดสอบ</h1>
        <p>สร้าง เปิดสอบ และติดตามการสอบในรายวิชาที่รับผิดชอบ · ใช้ "คัดลอกจากชุดสอบเดิม" เพื่อเปิดสอบซ้ำในภาคใหม่</p>
    </div>
    <div class="hub-hero__actions">
        <a class="btn btn--primary" id="examNewBtn" href="<?= Security::escape($appUrl) ?>/exams/create">+ สร้างชุดสอบ</a>
        <button class="btn btn--secondary" type="button" id="examCopyBtn"><?= ui_icon('copy', 20) ?> คัดลอกจากชุดสอบเดิม</button>
    </div>
</section>

<?php /* ---------- ตัวกรอง ---------- */ ?>
<section class="card qb-filters" aria-label="ตัวกรองชุดสอบ">
    <?php foreach ($filters as [$id, $icon, $label, $options]): ?>
        <label class="qb-filter" for="<?= $id ?>">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon($icon, 22) ?></span>
            <span class="qb-filter__text">
                <b><?= Security::escape($label) ?></b>
                <select id="<?= $id ?>">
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
        <span class="sr-only">ค้นหาชุดสอบ</span>
        <input type="search" id="exSearch" placeholder="ค้นหาชื่อชุดสอบ" autocomplete="off">
    </label>
</section>

<?php /* ---------- สรุป ---------- */ ?>
<section class="card qb-stats" aria-label="สรุปจำนวนชุดสอบ">
    <?php foreach ($stats as [$key, $icon, $label, $mod]): ?>
        <div class="qb-stat <?= $mod ?>">
            <span class="qb-stat__icon" aria-hidden="true"><?= ui_icon($icon, 24) ?></span>
            <span><small><?= Security::escape($label) ?></small><b><span data-stat="<?= $key ?>">—</span> ชุด</b></span>
        </div>
    <?php endforeach; ?>
</section>

<?php /* ---------- รายการ ---------- */ ?>
<section class="card card--flush" id="exRoundsCard">
    <div class="card__head ex-head"><h2><?= ui_icon('list', 24) ?> รายการการสอบ</h2></div>
    <div class="table-wrap">
        <table class="table qb-table">
            <thead>
                <tr>
                    <th scope="col">ชื่อชุดสอบ</th>
                    <th scope="col">รายวิชา</th>
                    <th scope="col">ประเภทการสอบ</th>
                    <th scope="col">วันและเวลาเปิดสอบ</th>
                    <th scope="col">ระยะเวลา</th>
                    <th scope="col">สถานะ</th>
                    <th scope="col" class="center">จัดการ</th>
                </tr>
            </thead>
            <tbody id="exRows">
                <tr><td colspan="7"><div class="empty"><b>กำลังโหลด…</b></div></td></tr>
            </tbody>
        </table>
    </div>
    <div class="ex-foot">
        <span id="exCount" aria-live="polite"></span>
        <nav class="pager" id="exPager" aria-label="เลือกหน้า"></nav>
    </div>
    <div class="ex-legend">
        <b>ปุ่มในคอลัมน์จัดการ:</b>
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('eye', 16) ?></i> ดูรายละเอียด</span>
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('pencil', 16) ?></i> แก้ไข (เฉพาะฉบับร่าง)</span>
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('more', 16) ?></i> เผยแพร่ · ปิดการสอบ · ดูผลสอบ · คัดลอก · ลบ</span>
    </div>
</section>

<?php /* ---------- เมนูเพิ่มเติม ---------- */ ?>
<div class="ex-menu" id="exMenu" role="menu" hidden>
    <button type="button" role="menuitem" data-act="publish"><?= ui_icon('check', 18) ?> เผยแพร่ชุดสอบ</button>
    <button type="button" role="menuitem" data-act="close"><?= ui_icon('lock', 18) ?> ปิดการสอบ</button>
    <button type="button" role="menuitem" data-act="makeup"><?= ui_icon('file-plus', 18) ?> สร้างรอบสอบซ่อม</button>
    <button type="button" role="menuitem" data-act="copy"><?= ui_icon('copy', 18) ?> คัดลอกเป็นชุดใหม่</button>
    <button type="button" role="menuitem" data-act="proctor"><?= ui_icon('users', 18) ?> คุมสอบ</button>
    <button type="button" role="menuitem" data-act="results"><?= ui_icon('chart', 18) ?> ดูผลสอบ</button>
    <button type="button" role="menuitem" data-act="delete" class="is-danger" aria-describedby="exMenuDeleteNote"><?= ui_icon('trash', 18) ?> ลบชุดสอบ</button>
    <p class="ex-menu__note" id="exMenuDeleteNote" hidden></p>
</div>

<?php /* ---------- เลือกชุดสอบต้นฉบับ ---------- */ ?>
<div class="modal" id="exCopyModal" role="dialog" aria-modal="true" aria-labelledby="exCopyTitle">
    <form class="modal__box modal__box--sm" id="exCopyForm" novalidate>
        <div class="modal__head">
            <h2 id="exCopyTitle">คัดลอกจากชุดสอบเดิม</h2>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <p class="muted">ระบบคัดลอกการตั้งค่าและรายการข้อสอบ (หรือตารางสุ่ม) ของชุดที่เลือกไปที่หน้าจัดชุดสอบ ข้อที่ไม่ได้เผยแพร่ในคลังแล้วจะไม่ถูกคัดลอก ปรับรายวิชา กลุ่มเรียน และเวลาสอบได้ก่อนบันทึก · ถ้าจะใช้ข้อชุดเดิมซ้ำทุกภาค แนะนำให้เก็บเป็น "ชุดข้อสอบ"</p>
        <div class="field">
            <label class="field__label" for="exCopySource">ชุดสอบต้นฉบับ<span class="req">*</span></label>
            <select class="select" id="exCopySource" aria-describedby="exCopySourceError"><option value="">กำลังโหลด…</option></select>
            <span class="field__error" id="exCopySourceError" hidden></span>
        </div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit">ใช้ชุดสอบนี้</button>
        </div>
    </form>
</div>

<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
