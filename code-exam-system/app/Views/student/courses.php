<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'รายวิชาของฉัน';
$pageScripts = ['/js/student.js', '/js/pages/student-courses.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero stu-hero" aria-labelledby="scTitle">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('book', 34) ?></span>
    <div class="greet__text">
        <h1 id="scTitle">รายวิชาของฉัน</h1>
        <p>รายวิชาที่ลงทะเบียนในแต่ละภาคการศึกษา พร้อมกลุ่มเรียนและอาจารย์ผู้สอน</p>
    </div>
    <div class="stu-hero__stat" id="scSummary" hidden>
        <b id="scCount">0</b>
        <span id="scCountLabel">รายวิชาในภาคนี้</span>
    </div>
</section>

<?php /* ---------- ภาคการศึกษา ---------- */ ?>
<div class="stu-tabs" id="scTerms" role="group" aria-label="เลือกภาคการศึกษา" hidden></div>

<?php /* ---------- รายการ ---------- */ ?>
<section aria-label="รายวิชา" id="scMain">
    <div class="stu-grid" id="scList" aria-live="polite"></div>
</section>

<?php /* ---------- เนื้อหาบทเรียน ---------- */ ?>
<section class="stu-detail slc" id="scDetail" aria-labelledby="slcTitle" hidden>
    <a class="stu-back" href="<?= Security::escape($appUrl) ?>/student/courses">← กลับไปรายวิชาของฉัน</a>
    <section class="greet hub-hero slc-hero" aria-labelledby="slcTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="dash-hero__icon" aria-hidden="true"><?= ui_icon('book', 64) ?></span>
        <div class="greet__text">
            <span class="slc-hero__code" id="slcCode"></span>
            <h1 id="slcTitle">เนื้อหาบทเรียน</h1>
            <p id="slcMeta"></p>
        </div>
        <div class="hub-hero__actions">
            <a class="btn btn--primary" id="slcExams" href="#"><?= ui_icon('clip', 18) ?><span>ดูการสอบของวิชานี้</span></a>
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
