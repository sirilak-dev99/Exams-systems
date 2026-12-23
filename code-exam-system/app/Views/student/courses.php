<?php
// ---------- หน้าย่อย ----------
if (($_GET['view'] ?? '') === 'schedule') {
    require __DIR__ . '/schedule.php';
    return;
}

// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'รายวิชา';
$pageScripts = ['/js/student.js', '/js/pages/student-courses.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<?php
$scKpi = fn (string $id, string $icon, string $label): string =>
    '<li><a href="#scMain"><span class="home-kpi__icon" aria-hidden="true">' . ui_icon($icon, 20) . '</span>'
    . '<span class="home-kpi__text"><b id="' . $id . '">—</b><span id="' . $id . 'Label">' . Security::escape($label) . '</span></span></a></li>';
?>
<section class="home-head" id="scHero" aria-labelledby="scTitle">
    <div class="home-head__text">
        <h1 id="scTitle">รายวิชา</h1>
        <p class="home-head__date"><?= ui_icon('book', 18) ?><span>รายวิชาที่ลงทะเบียนในแต่ละภาคการศึกษา พร้อมกลุ่มเรียนและอาจารย์ผู้สอน</span></p>
    </div>
    <ul class="home-kpis" aria-label="สรุปรายวิชา">
        <?= $scKpi('scKpiTerm', 'calendar', 'รายวิชาในภาคนี้') ?>
        <?= $scKpi('scKpiStudying', 'book', 'กำลังเรียน') ?>
        <?= $scKpi('scKpiDone', 'check', 'เรียนจบแล้ว') ?>
        <?= $scKpi('scKpiTerms', 'layers', 'ภาคการศึกษา') ?>
    </ul>
</section>

<?php /* ---------- รายการ ---------- */ ?>
<section class="home-sec scc-list" id="scMain" aria-labelledby="scListTitle">
    <div class="home-sec__head">
        <h2 id="scListTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('book', 18) ?></span>รายวิชาของฉัน</h2>
        <div class="stu-tabs sc-terms" id="scTerms" role="group" aria-label="เลือกภาคการศึกษา" hidden></div>
    </div>
    <ul class="home-cards" id="scList" aria-live="polite"></ul>
</section>

<?php /* ---------- เนื้อหาบทเรียน ---------- */ ?>
<section class="stu-detail slc" id="scDetail" aria-labelledby="slcTitle" hidden>
    <a class="stu-back" href="<?= Security::escape($appUrl) ?>/student/courses">← กลับไปรายวิชาของฉัน</a>
    <section class="home-head slc-head" aria-labelledby="slcTitle">
        <div class="home-head__text">
            <span class="slc-head__code" id="slcCode"></span>
            <h1 id="slcTitle">เนื้อหาบทเรียน</h1>
            <p class="home-head__date"><?= ui_icon('users', 18) ?><span id="slcMeta"></span></p>
        </div>
        <div class="slc-head__actions">
            <a class="btn slc-head__btn" id="slcExams" href="#"><?= ui_icon('clip', 18) ?><span>ดูการสอบของวิชานี้</span></a>
        </div>
    </section>

    <ul class="cs-tiles slc-tiles" id="slcStats" aria-label="สรุปเนื้อหาบทเรียน" hidden>
        <li class="cs-tile cs-tile--blue"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('book', 18) ?></span><span class="cs-tile__label">เนื้อหาทั้งหมด</span></span><b id="slcStAll">—</b><span class="cs-tile__sub" id="slcStAllSub"></span></li>
        <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('file', 18) ?></span><span class="cs-tile__label">เอกสารและไฟล์</span></span><b id="slcStDoc">—</b><span class="cs-tile__sub" id="slcStDocSub"></span></li>
        <li class="cs-tile cs-tile--sun"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('play', 18) ?></span><span class="cs-tile__label">วิดีโอ</span></span><b id="slcStVideo">—</b><span class="cs-tile__sub">เปิดดูได้ในหน้านี้</span></li>
        <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('link', 18) ?></span><span class="cs-tile__label">ลิงก์ภายนอก</span></span><b id="slcStLink">—</b><span class="cs-tile__sub">เปิดในแท็บใหม่</span></li>
    </ul>

    <section class="card card--flush slc-panel" aria-labelledby="slcListTitle">
        <div class="card__head ex-head">
            <h2 id="slcListTitle"><?= ui_icon('layers', 22) ?> เนื้อหาบทเรียน</h2>
            <span class="as-group__count" id="slcCount" hidden></span>
        </div>
        <div class="slc__bar" id="slcBar" hidden>
            <div class="stu-tabs" id="slcTypes" role="group" aria-label="กรองตามประเภทเนื้อหา"></div>
            <label class="qb-search slc__search">
                <?= ui_icon('search', 20) ?>
                <span class="sr-only">ค้นหาเนื้อหา</span>
                <input type="search" id="slcSearch" placeholder="ค้นหาชื่อเนื้อหา" autocomplete="off">
            </label>
        </div>
        <div class="slc__list" id="slcList" aria-live="polite"></div>
    </section>
</section>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
