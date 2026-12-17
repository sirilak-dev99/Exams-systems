<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ประวัติการเข้าสู่ระบบ';
$pageTitle   = 'ประวัติการเข้าสู่ระบบ';
$pageScripts = ['/js/pages/admin-logins.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="rh" id="adminLogins">
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <section class="greet hub-hero stu-hero" aria-labelledby="lgTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('lock', 34) ?></span>
        <div class="greet__text">
            <h1 id="lgTitle">ประวัติการเข้าสู่ระบบ</h1>
            <p>ทุกครั้งที่มีการเข้าสู่ระบบ ทั้งสำเร็จและไม่สำเร็จ · ใช้ตรวจการเดารหัสผ่าน</p>
        </div>
        <div class="hub-hero__actions">
            <button class="btn btn--secondary" type="button" id="lgExport"><?= ui_icon('upload', 18) ?> <span id="lgExportText">ส่งออก CSV</span></button>
        </div>
    </section>

    <?php /* ---------- สรุป 24 ชั่วโมง ---------- */ ?>
    <section class="ed-panel" aria-labelledby="lgSumTitle">
        <div class="ed-panel__head"><div><h2 id="lgSumTitle">24 ชั่วโมงล่าสุด</h2><p id="lgSumHint">บัญชีหรือ IP ที่ล็อกอินผิดซ้ำหลายครั้งจะถูกแจ้งเตือนด้านล่าง</p></div></div>
        <div class="ed-stats">
            <div><b id="lgStatTotal">—</b><span>เข้าสู่ระบบทั้งหมด</span></div>
            <div><b id="lgStatOk">—</b><span>สำเร็จ</span></div>
            <div><b id="lgStatFail">—</b><span>ไม่สำเร็จ</span></div>
            <div><b id="lgStatIps">—</b><span>IP ที่ล็อกอินไม่สำเร็จ</span></div>
        </div>
        <div class="alert alert--warning lg-flag" id="lgFlags" role="status" hidden><b>พบการล็อกอินผิดซ้ำหลายครั้ง</b><ul id="lgFlagList"></ul></div>
    </section>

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

    <?php /* ---------- ตาราง ---------- */ ?>
    <section class="card card--flush" aria-labelledby="lgListTitle">
        <div class="card__head ex-head"><h2 id="lgListTitle"><?= ui_icon('log', 24) ?> รายการ</h2></div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead><tr><th scope="col">เวลา</th><th scope="col">ผู้ใช้</th><th scope="col">ผลลัพธ์</th><th scope="col">IP</th><th scope="col">อุปกรณ์</th></tr></thead>
                <tbody id="lgRows"><tr><td colspan="5"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
            </table>
        </div>
        <div class="ex-foot"><span id="lgCount" aria-live="polite"></span><nav class="pager" id="lgPager" aria-label="เลือกหน้า"></nav></div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
