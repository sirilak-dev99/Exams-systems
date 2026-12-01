<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ข่าวประชาสัมพันธ์';
$pageScripts = ['/js/student-preview.js', '/js/student.js', '/js/pages/student-news.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero stu-hero" aria-labelledby="snTitle">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#CDB9F0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#D8C8F4"/></svg>
    <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('news', 34) ?></span>
    <div class="greet__text">
        <h1 id="snTitle">ข่าวประชาสัมพันธ์</h1>
        <p>ข่าวและประกาศจากคณะ เช่น ตารางสอบ แนวทางการสอบ และการปิดปรับปรุงระบบ</p>
    </div>
</section>

<?php /* ---------- รายการ ---------- */ ?>
<section aria-label="รายการประกาศ">
    <div class="stu-list" id="snList" aria-live="polite"></div>
</section>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
