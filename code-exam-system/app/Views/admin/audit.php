<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'บันทึกการใช้งาน';
$pageTitle   = 'บันทึกการใช้งาน';
$pageScripts = ['/js/pages/admin-audit.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="at-page" id="adminAudit">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <?php $banner = [
        'id'      => 'adTitle',
        'icon'    => 'log',
        'title'   => 'บันทึกการใช้งาน',
        'text'    => 'ทุกการทำรายการสำคัญในระบบ · บันทึกได้อย่างเดียว แก้ไขหรือลบไม่ได้',
        'actions' => '<button class="btn btn--primary" type="button" id="auExport">' . ui_icon('upload', 18) . ' ส่งออก CSV</button>',
    ]; require dirname(__DIR__) . '/includes/page-banner.php'; ?>

    <?php /* ---------- สรุป ---------- */ ?>
    <ul class="cs-tiles ad-tiles" aria-label="สรุปบันทึกการใช้งาน">
        <li class="cs-tile cs-tile--blue"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('log', 18) ?></span><span class="cs-tile__label" id="adHeroEyebrow">รายการล่าสุด</span></span><b id="adHeroTitle">—</b><span class="cs-tile__sub" id="adHeroSub">กำลังโหลด</span></li>
        <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('calendar', 18) ?></span><span class="cs-tile__label">วันนี้</span></span><b id="adToday">—</b><span class="cs-tile__sub" id="adTodaySub"></span></li>
        <li class="cs-tile cs-tile--sun"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('chart', 18) ?></span><span class="cs-tile__label">7 วันล่าสุด</span></span><b id="adWeek">—</b><span class="cs-tile__sub" id="adWeekSub"></span></li>
        <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('users', 18) ?></span><span class="cs-tile__label">ผู้ทำรายการ</span></span><b id="adActors">—</b><span class="cs-tile__sub" id="adTypes"></span></li>
    </ul>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters au-filters ad-filters" role="search" aria-label="ตัวกรองบันทึกการใช้งาน">
        <label class="qb-filter" for="auFrom">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
            <span class="qb-filter__text"><b>ตั้งแต่วันที่</b><input type="date" id="auFrom"></span>
        </label>
        <label class="qb-filter" for="auTo">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
            <span class="qb-filter__text"><b>ถึงวันที่</b><input type="date" id="auTo"></span>
        </label>
        <label class="qb-filter" for="auType">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('tag', 22) ?></span>
            <span class="qb-filter__text"><b>ประเภท</b><select id="auType"><option value="">ทุกประเภท</option></select></span>
        </label>
        <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาผู้ทำรายการ</span><input type="search" id="auSearch" placeholder="ชื่อหรืออีเมลผู้ทำรายการ" autocomplete="off"></label>
        <button class="qb-act ad-clear" type="button" id="auClear" title="ล้างตัวกรอง" aria-label="ล้างตัวกรอง" hidden><?= ui_icon('refresh', 20) ?></button>
    </section>
    <div class="alert alert--danger" id="auError" role="alert" hidden><b></b></div>

    <?php /* ---------- ตาราง ---------- */ ?>
    <section class="card card--flush" aria-labelledby="auListTitle">
        <div class="card__head ex-head">
            <h2 id="auListTitle"><?= ui_icon('log', 24) ?> รายการบันทึก</h2>
            <span class="ad-count" id="auTotal" aria-live="polite"></span>
        </div>
        <div class="table-wrap">
            <table class="table qb-table ad-table">
                <thead>
                    <tr>
                        <th scope="col">เวลา</th>
                        <th scope="col">ผู้ทำรายการ</th>
                        <th scope="col">รายการ</th>
                        <th scope="col">รายละเอียดการเปลี่ยนแปลง</th>
                        <th scope="col">เหตุผล</th>
                    </tr>
                </thead>
                <tbody id="auRows"><tr><td colspan="5"><div class="empty empty--sm"><b>กำลังโหลด…</b></div></td></tr></tbody>
            </table>
        </div>
        <div class="ex-foot"><span id="auCount"></span><nav class="pager" id="auPager" aria-label="เลือกหน้า"></nav></div>
    </section>
    <p class="qf-hint ad-note" id="auNote" hidden></p>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
