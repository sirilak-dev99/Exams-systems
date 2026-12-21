<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ข่าวประชาสัมพันธ์';
$pageScripts = ['/js/student.js', '/js/pages/student-news.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="sr-page">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <?php $banner = [
        'id' => 'snTitle',
        'icon' => 'news',
        'title' => 'ข่าวประชาสัมพันธ์',
        'text' => 'ข่าวและประกาศจากคณะ เช่น ตารางสอบ แนวทางการสอบ และการปิดปรับปรุงระบบ',
    ]; require dirname(__DIR__) . '/includes/page-banner.php'; ?>

    <?php /* ---------- สรุป ---------- */ ?>
    <ul class="cs-tiles sr-tiles" id="snStats" aria-label="สรุปประกาศ" hidden>
        <li class="cs-tile cs-tile--blue"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('news', 18) ?></span><span class="cs-tile__label">ประกาศทั้งหมด</span></span><b id="snAll">—</b><span class="cs-tile__sub">จากคณะและผู้ดูแลระบบ</span></li>
        <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('bolt', 18) ?></span><span class="cs-tile__label">ใหม่ใน 7 วัน</span></span><b id="snNew">—</b><span class="cs-tile__sub" id="snNewSub"></span></li>
        <li class="cs-tile cs-tile--sun"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('clip', 18) ?></span><span class="cs-tile__label">มีไฟล์แนบ</span></span><b id="snFiles">—</b><span class="cs-tile__sub" id="snFilesSub"></span></li>
        <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('calendar', 18) ?></span><span class="cs-tile__label">ประกาศล่าสุด</span></span><b id="snLast">—</b><span class="cs-tile__sub" id="snLastSub"></span></li>
    </ul>

    <?php /* ---------- รายการ ---------- */ ?>
    <section class="card card--flush sn-panel" aria-labelledby="snListTitle">
        <div class="card__head ex-head">
            <h2 id="snListTitle"><?= ui_icon('news', 22) ?> ประกาศทั้งหมด</h2>
            <span class="as-group__count" id="snCount" hidden></span>
        </div>
        <div class="sn-bar" id="snBar" hidden>
            <label class="qb-search sn-search">
                <?= ui_icon('search', 20) ?>
                <span class="sr-only">ค้นหาประกาศ</span>
                <input type="search" id="snSearch" placeholder="ค้นหาหัวข้อหรือเนื้อหาประกาศ" autocomplete="off">
            </label>
        </div>
        <div class="sn-list" id="snList" aria-live="polite"></div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
