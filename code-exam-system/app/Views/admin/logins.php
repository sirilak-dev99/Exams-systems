<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ประวัติการเข้าสู่ระบบ';
$pageTitle   = 'ประวัติการเข้าสู่ระบบ';
$pageScripts = ['/js/pages/admin-logins.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="rh" id="adminLogins">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <?php $banner = [
        'id'      => 'lgTitle',
        'icon'    => 'lock',
        'title'   => 'ประวัติการเข้าสู่ระบบ',
        'text'    => 'ทุกครั้งที่มีการเข้าสู่ระบบ ทั้งสำเร็จและไม่สำเร็จ · ใช้ตรวจการเดารหัสผ่าน',
        'actions' => '<button class="btn btn--primary" type="button" id="lgExport">' . ui_icon('upload', 18) . ' <span id="lgExportText">ส่งออก CSV</span></button>',
    ]; require dirname(__DIR__) . '/includes/page-banner.php'; ?>

    <?php /* ---------- สรุป 24 ชั่วโมง ---------- */ ?>
    <ul class="cs-tiles lg-tiles" aria-label="สรุปการเข้าสู่ระบบ 24 ชั่วโมงล่าสุด">
        <li class="cs-tile cs-tile--blue"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('users', 18) ?></span><span class="cs-tile__label">เข้าสู่ระบบทั้งหมด</span></span><b id="lgStatTotal">—</b><span class="cs-tile__sub" id="lgStatTotalSub">ใน 24 ชั่วโมงล่าสุด</span></li>
        <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('check', 18) ?></span><span class="cs-tile__label">สำเร็จ</span></span><b id="lgStatOk">—</b><span class="cs-tile__sub" id="lgStatOkSub"></span></li>
        <li class="cs-tile cs-tile--sun"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('lock', 18) ?></span><span class="cs-tile__label">ไม่สำเร็จ</span></span><b id="lgStatFail">—</b><span class="cs-tile__sub" id="lgSumHint"></span></li>
        <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('link', 18) ?></span><span class="cs-tile__label">IP ที่ล็อกอินผิด</span></span><b id="lgStatIps">—</b><span class="cs-tile__sub" id="lgStatIpsSub"></span></li>
    </ul>
    <div class="alert alert--warning lg-flag" id="lgFlags" role="status" hidden><b>พบการล็อกอินผิดซ้ำหลายครั้ง</b><ul id="lgFlagList"></ul></div>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters au-filters" aria-label="ตัวกรองประวัติการเข้าสู่ระบบ">
        <label class="qb-filter" for="lgFrom">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
            <span class="qb-filter__text"><b>ตั้งแต่วันที่</b><input type="date" id="lgFrom"></span>
        </label>
        <label class="qb-filter" for="lgTo">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
            <span class="qb-filter__text"><b>ถึงวันที่</b><input type="date" id="lgTo"></span>
        </label>
        <label class="qb-filter" for="lgResult">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('check', 22) ?></span>
            <span class="qb-filter__text"><b>ผลลัพธ์</b><select id="lgResult"><option value="">ทั้งหมด</option><option value="1">สำเร็จ</option><option value="0">ไม่สำเร็จ</option></select></span>
        </label>
        <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาผู้ใช้</span><input type="search" id="lgSearch" placeholder="ชื่อ อีเมล รหัสนิสิต หรือ IP" autocomplete="off"></label>
    </section>
    <div class="alert alert--danger" id="lgError" role="alert" hidden><b></b></div>

    <?php /* ---------- ไทม์ไลน์ ---------- */ ?>
    <section class="card card--flush lgt" aria-labelledby="lgListTitle">
        <div class="card__head ex-head">
            <h2 id="lgListTitle"><?= ui_icon('log', 24) ?> รายการ</h2>
            <span class="lgt__total" id="lgTotal" aria-live="polite"></span>
        </div>
        <div class="lgt__days" id="lgRows" aria-busy="true"><div class="lgt__empty">กำลังโหลด…</div></div>
        <div class="ex-foot lgt__foot">
            <span id="lgCount" aria-live="polite"></span>
            <label class="lgt__size">แสดง <select id="lgSize" aria-label="จำนวนรายการต่อหน้า"><option value="20">20</option><option value="50">50</option><option value="100">100</option></select> ต่อหน้า</label>
            <nav class="pager" id="lgPager" aria-label="เลือกหน้า"></nav>
        </div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
