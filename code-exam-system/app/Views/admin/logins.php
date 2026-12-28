<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ประวัติการเข้าสู่ระบบ';
$pageTitle   = 'ประวัติการเข้าสู่ระบบ';
$pageScripts = ['/js/pages/admin-logins.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ตัวเลขสรุป: [id, id ของชื่อ, ชื่อ, ไอคอน] ----------
$kpis = [
    ['lgStatTotal', '', 'เข้าสู่ระบบทั้งหมด', 'users'],
    ['lgStatOk', 'lgStatOkSub', 'สำเร็จ', 'check'],
    ['lgStatFail', '', 'ไม่สำเร็จ', 'lock'],
    ['lgStatIps', '', 'IP ที่ล็อกอินผิด', 'link'],
];
?>
<div class="at-page" id="adminLogins">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="home-head nw-head cat-head" aria-labelledby="lgTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="lgTitle">ประวัติการเข้าสู่ระบบ</h1>
                <p class="home-head__date"><?= ui_icon('lock', 18) ?><span>ทุกครั้งที่มีการเข้าสู่ระบบ ทั้งสำเร็จและไม่สำเร็จ · ใช้ตรวจการเดารหัสผ่าน</span></p>
            </div>
            <div class="qbk-actions">
                <button class="btn slc-head__btn" type="button" id="lgExport"><?= ui_icon('download', 18) ?> <span id="lgExportText">ส่งออก CSV</span></button>
            </div>
        </div>
        <p class="lg-cap" id="lgSumHint">สรุป 24 ชั่วโมงล่าสุด</p>
        <ul class="home-kpis cat-kpis ad-kpis" aria-labelledby="lgSumHint">
            <?php foreach ($kpis as [$key, $labelId, $label, $icon]): ?>
                <li class="cat-kpi">
                    <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                    <span class="home-kpi__text"><b id="<?= Security::escape($key) ?>">—</b><span<?= $labelId !== '' ? ' id="' . Security::escape($labelId) . '"' : '' ?>><?= Security::escape($label) ?></span></span>
                </li>
            <?php endforeach; ?>
        </ul>
    </section>

    <?php /* ---------- แจ้งเตือนล็อกอินผิดซ้ำ ---------- */ ?>
    <section class="lg-flag" id="lgFlags" role="status" hidden>
        <span class="lg-flag__icon" aria-hidden="true"><?= ui_icon('lock', 20) ?></span>
        <div class="lg-flag__body">
            <b>พบการล็อกอินผิดซ้ำหลายครั้ง</b>
            <ul id="lgFlagList"></ul>
        </div>
    </section>
    <div class="alert alert--danger" id="lgError" role="alert" hidden><b></b></div>

    <?php /* ---------- รายการ ---------- */ ?>
    <section class="home-sec qbk-sec cat-sheet as-sheet lgt" id="lgSheet" aria-labelledby="lgListTitle">
        <div class="home-sec__head ad-head">
            <h2 id="lgListTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('log', 18) ?></span>รายการเข้าสู่ระบบ</h2>
            <span class="ad-range" id="lgTotal" aria-live="polite"></span>
        </div>
        <section class="card qb-filters qbk-filters au-filters ad-filters" aria-label="ตัวกรองประวัติการเข้าสู่ระบบ">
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
            <button class="btn btn--ghost btn--sm ad-clear" type="button" id="lgClear" hidden><?= ui_icon('refresh', 16) ?> ล้างตัวกรอง</button>
        </section>
        <div class="lg-focus" id="lgFocus" role="status" tabindex="-1" hidden>
            <span class="lg-focus__icon" aria-hidden="true"><?= ui_icon('search', 20) ?><?= ui_icon('check', 22) ?></span>
            <span class="lg-focus__text"><small id="lgFocusLabel"></small><b id="lgFocusText"></b><span id="lgFocusFound"></span></span>
            <span class="lg-focus__acts">
                <button class="btn btn--sm lg-focus__alt" type="button" id="lgFocusAlt" hidden></button>
                <button class="btn btn--sm lg-focus__all" type="button" id="lgFocusAll">ดูทั้งหมด</button>
            </span>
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
