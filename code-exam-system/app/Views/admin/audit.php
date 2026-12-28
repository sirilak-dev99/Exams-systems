<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'บันทึกการใช้งาน';
$pageTitle   = 'บันทึกการใช้งาน';
$pageScripts = ['/js/pages/admin-audit.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ตัวเลขสรุป: [id, id ของชื่อ, ชื่อ, ไอคอน] ----------
$kpis = [
    ['adHeroTitle', 'adHeroEyebrow', 'รายการทั้งหมด', 'log'],
    ['adToday', '', 'รายการวันนี้', 'calendar'],
    ['adWeek', '', 'รายการใน 7 วันล่าสุด', 'chart'],
    ['adActors', '', 'ผู้ทำรายการ', 'users'],
];
?>
<div class="at-page" id="adminAudit">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="home-head nw-head cat-head" aria-labelledby="adTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="adTitle">บันทึกการใช้งาน</h1>
                <p class="home-head__date"><?= ui_icon('log', 18) ?><span>ทุกการทำรายการสำคัญในระบบ · บันทึกได้อย่างเดียว แก้ไขหรือลบไม่ได้</span></p>
            </div>
            <div class="qbk-actions">
                <button class="btn slc-head__btn" type="button" id="auExport"><?= ui_icon('download', 18) ?> ส่งออก CSV</button>
            </div>
        </div>
        <ul class="home-kpis cat-kpis ad-kpis" aria-label="สรุปบันทึกการใช้งาน">
            <?php foreach ($kpis as [$key, $labelId, $label, $icon]): ?>
                <li class="cat-kpi">
                    <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                    <span class="home-kpi__text"><b id="<?= Security::escape($key) ?>">—</b><span<?= $labelId !== '' ? ' id="' . Security::escape($labelId) . '"' : '' ?>><?= Security::escape($label) ?></span></span>
                </li>
            <?php endforeach; ?>
        </ul>
    </section>

    <div class="alert alert--danger" id="auError" role="alert" hidden><b></b></div>

    <?php /* ---------- รายการบันทึก ---------- */ ?>
    <section class="home-sec qbk-sec cat-sheet as-sheet" id="auSheet" aria-labelledby="auListTitle">
        <div class="home-sec__head ad-head">
            <h2 id="auListTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('log', 18) ?></span>รายการบันทึก</h2>
            <span class="ad-range" id="auTotal" aria-live="polite"></span>
        </div>
        <section class="card qb-filters qbk-filters au-filters ad-filters" aria-label="ตัวกรองบันทึกการใช้งาน">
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
            <button class="btn btn--ghost btn--sm ad-clear" type="button" id="auClear" hidden><?= ui_icon('refresh', 16) ?> ล้างตัวกรอง</button>
        </section>
        <p class="ad-note" id="auNote" hidden></p>
        <div class="table-wrap">
            <table class="table qb-table cat-table ad-table">
                <thead>
                    <tr>
                        <th scope="col">เวลา</th>
                        <th scope="col">ผู้ทำรายการ</th>
                        <th scope="col">รายการ</th>
                        <th scope="col">รายละเอียด</th>
                    </tr>
                </thead>
                <tbody id="auRows"><tr><td colspan="4"><div class="empty empty--sm"><b>กำลังโหลด…</b></div></td></tr></tbody>
            </table>
        </div>
        <div class="ex-foot ad-foot"><span id="auCount" aria-live="polite"></span><nav class="pager" id="auPager" aria-label="เลือกหน้า"></nav></div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
