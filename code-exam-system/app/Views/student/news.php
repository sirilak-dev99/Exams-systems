<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ข่าวประกาศ';
$pageScripts = ['/js/student.js', '/js/pages/student-news.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="sr-page">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <?php
    $snKpi = fn (string $id, string $icon, string $label): string =>
        '<li><a href="#snSec"><span class="home-kpi__icon" aria-hidden="true">' . ui_icon($icon, 20) . '</span>'
        . '<span class="home-kpi__text"><b id="' . $id . '">—</b><span>' . Security::escape($label) . '</span><small class="home-kpi__sub" id="' . $id . 'Sub"></small></span></a></li>';
    ?>
    <section class="home-head" aria-labelledby="snTitle">
        <div class="home-head__text">
            <h1 id="snTitle">ข่าวประกาศ</h1>
            <p class="home-head__date"><?= ui_icon('news', 18) ?><span>ข่าวและประกาศจากคณะ เช่น ตารางสอบ แนวทางการสอบ และการปิดปรับปรุงระบบ</span></p>
        </div>
        <ul class="home-kpis" id="snStats" aria-label="สรุปประกาศ">
            <?= $snKpi('snAll', 'news', 'ประกาศทั้งหมด') ?>
            <?= $snKpi('snNew', 'bolt', 'ใหม่ใน 7 วัน') ?>
            <?= $snKpi('snFiles', 'clip', 'มีไฟล์แนบ') ?>
            <?= $snKpi('snLast', 'calendar', 'ประกาศล่าสุด') ?>
        </ul>
    </section>

    <?php /* ---------- รายการ ---------- */ ?>
    <section class="home-sec nw-sec" id="snSec" aria-labelledby="snListTitle">
        <div class="home-sec__head">
            <h2 id="snListTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('news', 18) ?></span>ประกาศทั้งหมด</h2>
            <span class="muted" id="snCount" hidden></span>
        </div>
        <div class="nw-bar" id="snBar" hidden>
            <label class="qb-search nw-search">
                <?= ui_icon('search', 20) ?>
                <span class="sr-only">ค้นหาประกาศ</span>
                <input type="search" id="snSearch" placeholder="ค้นหาหัวข้อหรือเนื้อหาประกาศ" autocomplete="off">
            </label>
        </div>
        <div class="nw-list" id="snList" aria-live="polite"></div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
