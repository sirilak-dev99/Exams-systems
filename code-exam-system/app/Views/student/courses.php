<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'รายวิชาของฉัน';
$pageScripts = ['/js/student-preview.js', '/js/student.js', '/js/pages/student-courses.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero stu-hero" aria-labelledby="scTitle">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#CDB9F0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#D8C8F4"/></svg>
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
<section aria-label="รายวิชา">
    <div class="stu-grid" id="scList" aria-live="polite"></div>
</section>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
