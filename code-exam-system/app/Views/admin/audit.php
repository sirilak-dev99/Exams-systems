<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'บันทึกการใช้งาน';
$pageTitle   = 'บันทึกการใช้งาน';
$pageScripts = ['/js/pages/admin-audit.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="rh" id="adminAudit">
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <section class="ed-panel au-head" aria-labelledby="auTitle">
        <div>
            <h1 id="auTitle">บันทึกการใช้งาน</h1>
            <p class="muted">ทุกการทำรายการสำคัญในระบบ · เพิ่มได้อย่างเดียว แก้หรือลบไม่ได้</p>
        </div>
        <button class="btn btn--secondary" type="button" id="auExport"><?= ui_icon('upload', 18) ?> ส่งออก CSV</button>
    </section>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters au-filters" aria-label="ตัวกรองบันทึกการใช้งาน">
        <label class="qb-filter" for="auFrom">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
            <span class="qb-filter__text"><b>ตั้งแต่วันที่</b><input type="date" id="auFrom"></span>
        </label>
        <label class="qb-filter" for="auTo">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
            <span class="qb-filter__text"><b>ถึงวันที่</b><input type="date" id="auTo"></span>
        </label>
        <label class="qb-filter" for="auType">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('file', 22) ?></span>
            <span class="qb-filter__text"><b>ประเภท</b><select id="auType"><option value="">ทุกประเภท</option></select></span>
        </label>
        <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาผู้ทำรายการ</span><input type="search" id="auSearch" placeholder="ชื่อหรืออีเมลผู้ทำรายการ" autocomplete="off"></label>
    </section>
    <div class="alert alert--danger" id="auError" role="alert" hidden><b></b></div>

    <?php /* ---------- ตาราง ---------- */ ?>
    <section class="card card--flush" aria-labelledby="auListTitle">
        <div class="card__head ex-head"><h2 id="auListTitle"><?= ui_icon('log', 24) ?> รายการ</h2></div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead><tr><th scope="col">เวลา</th><th scope="col">ผู้ทำ</th><th scope="col">ประเภท</th><th scope="col">รายการ</th><th scope="col">ค่าเดิม → ค่าใหม่</th><th scope="col">เหตุผล</th></tr></thead>
                <tbody id="auRows"><tr><td colspan="6"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
            </table>
        </div>
        <div class="ex-foot"><span id="auCount" aria-live="polite"></span><nav class="pager" id="auPager" aria-label="เลือกหน้า"></nav></div>
    </section>
    <p class="qf-hint" id="auNote"></p>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
