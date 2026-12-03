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
    <div class="card slc__head">
        <span class="slc__icon" aria-hidden="true"><?= ui_icon('book', 30) ?></span>
        <div class="grow">
            <span class="slc__code" id="slcCode"></span>
            <h2 id="slcTitle">เนื้อหาบทเรียน</h2>
            <p class="slc__meta" id="slcMeta"></p>
        </div>
        <a class="btn btn--secondary" id="slcExams" href="#">ดูการสอบของวิชานี้</a>
    </div>
    <div class="slc__bar" id="slcBar" hidden>
        <div class="stu-tabs" id="slcTypes" role="group" aria-label="กรองตามประเภทเนื้อหา"></div>
        <label class="slc__search">
            <span class="sr-only">ค้นหาเนื้อหา</span>
            <input class="input" type="search" id="slcSearch" placeholder="ค้นหาชื่อเนื้อหา…" autocomplete="off">
        </label>
    </div>
    <div class="slc__list" id="slcList" aria-live="polite"></div>
</section>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
