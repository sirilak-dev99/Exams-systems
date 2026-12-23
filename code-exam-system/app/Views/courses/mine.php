<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'รายวิชา';
$pageTitle   = 'รายวิชา';
$pageScripts = ['/js/pages/courses-mine.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ตัวกรอง ----------
$filters = [
    ['cmProgram', 'school',   'หลักสูตร'],
    ['cmYear',    'calendar', 'ปีการศึกษา'],
    ['cmTerm',    'calendar', 'ภาคการศึกษา'],
    ['cmSection', 'users',    'กลุ่มเรียน'],
];
?>
<?php $scopeAll = Security::hasAnyRole(['admin', 'academic_staff']); ?>
<div id="myCourses" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>" data-scope="<?= $scopeAll ? 'all' : 'mine' ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <?php
    $cmKpi = fn (string $id, string $icon, string $label): string =>
        '<li><a href="#cmList"><span class="home-kpi__icon" aria-hidden="true">' . ui_icon($icon, 20) . '</span>'
        . '<span class="home-kpi__text"><b id="' . $id . '">—</b><span>' . Security::escape($label) . '</span></span></a></li>';
    ?>
    <section class="home-head cm-hero" aria-labelledby="cmTitle">
        <div class="home-head__text">
            <h1 id="cmTitle">รายวิชา</h1>
            <p class="home-head__date"><?= ui_icon('book', 18) ?><span><?= $scopeAll ? 'ดูแลรายวิชาที่เปิดสอนทั้งหมด และจัดการข้อมูลที่เกี่ยวข้อง' : 'รายวิชาที่ท่านรับผิดชอบ · เปิดดูรายชื่อนิสิต เนื้อหา และชุดสอบของแต่ละวิชา' ?></span></p>
        </div>
        <ul class="home-kpis" aria-label="สรุปรายวิชา">
            <?= $cmKpi('cmKpiOpen', 'calendar', 'เปิดสอนภาคนี้') ?>
            <?= $cmKpi('cmKpiCourses', 'book', 'รายวิชาทั้งหมด') ?>
            <?= $cmKpi('cmKpiSections', 'layers', 'กลุ่มเรียน') ?>
            <?= $cmKpi('cmKpiStudents', 'users', 'นิสิต') ?>
        </ul>
    </section>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters cm-filters" aria-label="ตัวกรองรายวิชา">
        <?php foreach ($filters as [$id, $icon, $label]): ?>
            <label class="qb-filter" for="<?= $id ?>"<?= $id === 'cmProgram' ? ' id="cmProgramWrap" hidden' : '' ?>>
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon($icon, 22) ?></span>
                <span class="qb-filter__text">
                    <b><?= Security::escape($label) ?></b>
                    <select id="<?= $id ?>"><option value="">ทั้งหมด</option></select>
                </span>
            </label>
        <?php endforeach; ?>
        <label class="qb-search">
            <?= ui_icon('search', 20) ?>
            <span class="sr-only">ค้นหารายวิชา</span>
            <input type="search" id="cmSearch" placeholder="ค้นหารหัสวิชาหรือชื่อรายวิชา" autocomplete="off">
        </label>
        <button class="btn btn--secondary cm-reset" type="button" id="cmReset"><?= ui_icon('refresh', 18) ?> ล้างตัวกรอง</button>
    </section>

    <?php /* ---------- รายการ ---------- */ ?>
    <section class="home-sec cm-list" id="cmList" aria-labelledby="cmListTitle">
        <div class="home-sec__head">
            <h2 id="cmListTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('book', 18) ?></span><?= $scopeAll ? 'รายวิชาที่เปิดสอน' : 'รายวิชาของฉัน' ?></h2>
            <span class="muted" id="cmTotal" aria-live="polite"></span>
        </div>
        <ul class="home-cards" id="cmRows" aria-live="polite"><li class="home-skel" aria-hidden="true"></li><li class="home-skel" aria-hidden="true"></li></ul>
        <div class="ex-foot">
            <span id="cmCount" aria-live="polite"></span>
            <nav class="pager" id="cmPager" aria-label="เลือกหน้า"></nav>
        </div>
    </section>
</div>

<?php /* ---------- เมนูจัดการ ---------- */ ?>
<div class="ex-menu cm-menu" id="cmMenu" role="menu" aria-label="จัดการรายวิชา" hidden>
    <div class="cm-menu__group" role="group" aria-labelledby="cmMenuStudents">
        <span class="cm-menu__title" id="cmMenuStudents">นิสิต</span>
        <a role="menuitem" data-go="students" href="#"><?= ui_icon('users', 18) ?> รายชื่อนิสิต</a>
        <a role="menuitem" data-go="export" href="#"><?= ui_icon('download', 18) ?> ส่งออกรายชื่อ (CSV)</a>
    </div>
    <div class="cm-menu__group" role="group" aria-labelledby="cmMenuContents">
        <span class="cm-menu__title" id="cmMenuContents">เนื้อหา</span>
        <a role="menuitem" data-go="contents" href="#"><?= ui_icon('file', 18) ?> ดูเนื้อหาการเรียน</a>
        <a role="menuitem" data-go="edit" href="#"><?= ui_icon('pencil', 18) ?> จัดการเนื้อหารายวิชา</a>
    </div>
    <div class="cm-menu__group" role="group" aria-labelledby="cmMenuExams">
        <span class="cm-menu__title" id="cmMenuExams">การสอบ</span>
        <a role="menuitem" data-go="bank" href="#"><?= ui_icon('bank', 18) ?> ข้อสอบของวิชานี้</a>
        <a role="menuitem" data-go="exams" href="#"><?= ui_icon('clip', 18) ?> ชุดสอบของวิชานี้</a>
        <a role="menuitem" data-go="create" href="#"><?= ui_icon('file-plus', 18) ?> สร้างชุดสอบ</a>
    </div>
</div>

<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
