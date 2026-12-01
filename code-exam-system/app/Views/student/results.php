<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผลการสอบ';
$pageScripts = ['/js/student-preview.js', '/js/student.js', '/js/pages/student-results.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div id="studentResults">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero stu-hero" aria-labelledby="srTitle" id="srHero">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#CDB9F0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#D8C8F4"/></svg>
        <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('chart', 34) ?></span>
        <div class="greet__text">
            <h1 id="srTitle">ผลการสอบ</h1>
            <p>คะแนนของการสอบที่ส่งแล้ว คะแนนและเฉลยจะแสดงตามเวลาที่อาจารย์กำหนด</p>
        </div>
        <div class="stu-hero__stats" id="srStats" hidden>
            <div class="stu-hero__stat"><b id="srCount">0</b><span>ชุดที่ส่งแล้ว</span></div>
            <div class="stu-hero__stat"><b id="srAvg">—</b><span>คะแนนเฉลี่ย</span></div>
        </div>
    </section>

    <?php /* ---------- รายการ ---------- */ ?>
    <section aria-label="รายการผลสอบ" id="srMain">
        <div class="stu-list" id="srList" aria-live="polite"></div>
    </section>

    <?php /* ---------- ผลรายข้อ ---------- */ ?>
    <section class="stu-detail" id="srDetail" aria-labelledby="srDetailTitle" hidden>
        <a class="stu-back" id="srBack" href="<?= Security::escape($appUrl) ?>/student/results">← กลับไปผลการสอบทั้งหมด</a>
        <div class="card stu-detail__head" id="srDetailHead">
            <h2 id="srDetailTitle">ผลรายข้อ</h2>
        </div>
        <div class="stu-list" id="srItems" aria-live="polite"></div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
