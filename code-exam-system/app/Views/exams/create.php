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
    'never'          => 'ไม่แสดงคะแนน',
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
    ['all',    'clip',   'ชุดสอบทั้งหมด', ''],
    ['live',   'users',  'กำลังสอบ',      'qb-stat--ok'],
    ['ended',  'calendar', 'หมดเวลาสอบ',  ''],
    ['draft',  'pencil', 'ฉบับร่าง',      ''],
    ['closed', 'lock',   'ปิดการสอบ',     ''],
];
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="home-head nw-head" aria-labelledby="exTitle">
    <div class="nw-head__top">
        <div class="home-head__text">
            <h1 id="exTitle">ชุดสอบ</h1>
            <p class="home-head__date"><?= ui_icon('clip', 18) ?><span>สร้าง เปิดสอบ และติดตามการสอบในรายวิชาที่รับผิดชอบ</span></p>
        </div>
        <div class="qbk-actions">
            <a class="btn slc-head__btn" id="examNewBtn" href="<?= Security::escape($appUrl) ?>/exams/create">+ สร้างชุดสอบ</a>
            <button class="btn qbk-ghost" type="button" id="examCopyBtn"><?= ui_icon('copy', 18) ?> คัดลอกจากชุดสอบเดิม</button>
        </div>
    </div>
    <ul class="home-kpis qbk-kpis ex-kpis" aria-label="สรุปจำนวนชุดสอบ · กดเพื่อกรองตามสถานะ">
        <?php foreach ($stats as [$key, $icon, $label, $mod]): ?>
            <li><button class="qbk-kpi <?= $mod ?>" type="button" data-stat-filter="<?= $key === 'all' ? '' : $key ?>">
                <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                <span class="home-kpi__text"><b><span data-stat="<?= $key ?>">—</span> ชุด</b><span><?= Security::escape($label) ?></span></span>
            </button></li>
        <?php endforeach; ?>
    </ul>
</section>

<?php /* ---------- กำลังสอบตอนนี้ ---------- */ ?>
<section class="home-sec ex-live" id="exLive" aria-labelledby="exLiveTitle" hidden>
    <div class="home-sec__head">
        <h2 id="exLiveTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('users', 18) ?></span>กำลังสอบตอนนี้<span class="ex-live__count" id="exLiveCount"></span></h2>
        <button class="btn btn--secondary btn--sm" type="button" id="exLiveAll" hidden></button>
    </div>
    <ul class="ex-live__list" id="exLiveRows"></ul>
</section>

<section class="home-sec qbk-sec" id="exRoundsCard" aria-labelledby="exListTitle">
<div class="home-sec__head">
    <h2 id="exListTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('clip', 18) ?></span>รายการชุดสอบ</h2>
</div>

<?php /* ---------- ตัวกรอง ---------- */ ?>
<div class="card qb-filters qbk-filters" role="search" aria-label="ตัวกรองชุดสอบ">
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
    <button class="btn btn--secondary qb-reset" type="button" id="exReset" hidden><?= ui_icon('refresh', 18) ?> ล้างตัวกรอง</button>
</div>

<?php /* ---------- รายการ ---------- */ ?>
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
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('pencil', 16) ?></i> แก้ไข</span>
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
