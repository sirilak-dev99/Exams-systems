<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ติดตามผลการสอบ';
$pageTitle   = 'ติดตามผลการสอบ';
$pageScripts = ['/js/pages/report-charts.js', '/js/pages/tracking-data.js', '/js/pages/tracking.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="rh tk" id="tracking">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-labelledby="tkTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="dash-hero__icon" aria-hidden="true"><svg width="64" height="64" viewBox="0 0 24 24"><rect x="3" y="12" width="4" height="9" rx="1" fill="currentColor"/><rect x="10" y="6" width="4" height="15" rx="1" fill="currentColor"/><rect x="17" y="9" width="4" height="12" rx="1" fill="currentColor"/></svg></span>
        <div class="greet__text">
            <h1 id="tkTitle">ติดตามผลการสอบ</h1>
            <p>คะแนนสอบในระบบ เทียบกับเกณฑ์ผ่านของแต่ละรายวิชา<span id="tkAsOf"></span></p>
        </div>
        <div class="hub-hero__actions tk-noprint">
            <button class="btn btn--secondary" type="button" id="tkCsv" disabled><?= ui_icon('upload', 18) ?> ส่งออก Excel</button>
            <button class="btn btn--secondary" type="button" id="tkPrint" disabled><?= ui_icon('file', 18) ?> ส่งออก PDF</button>
        </div>
    </section>

    <?php $trackTab = 'students'; require __DIR__ . '/tabs.php'; ?>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters tk-noprint" aria-label="ตัวกรอง">
        <label class="qb-filter" for="tkTerm">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
            <span class="qb-filter__text"><b>ภาคการศึกษา</b><select id="tkTerm"><option value="">กำลังโหลด…</option></select></span>
        </label>
        <label class="qb-filter" for="tkProgram">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('school', 22) ?></span>
            <span class="qb-filter__text"><b>หลักสูตร</b><select id="tkProgram"><option value="">ทุกหลักสูตร</option></select></span>
        </label>
        <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="tkSearch" placeholder="ค้นหารหัสหรือชื่อนิสิต" autocomplete="off"></label>
    </section>

    <div class="alert alert--danger" id="tkError" role="alert" hidden><b></b></div>
    <p class="qf-hint tk-progress" id="tkProgress" aria-live="polite"></p>

    <?php /* ---------- สรุป ---------- */ ?>
    <section class="card qb-stats" aria-label="สรุปผล">
        <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('users', 24) ?></span><span><small>นิสิตทั้งหมด</small><b id="tkTotal">—</b><small class="tk-sub" id="tkTotalSub"></small></span></div>
        <div class="qb-stat qb-stat--ok"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('check', 24) ?></span><span><small>สอบแล้วภาคนี้</small><b id="tkTaken">—</b><small class="tk-sub" id="tkTakenSub"></small></span></div>
        <div class="qb-stat rh-stat--warn"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('clip', 24) ?></span><span><small>ต่ำกว่าเกณฑ์</small><b id="tkLow">—</b><small class="tk-sub" id="tkLowSub"></small></span></div>
        <div class="qb-stat tk-stat--danger"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('bell', 24) ?></span><span><small>ติดตามเร่งด่วน</small><b id="tkUrgent">—</b><small class="tk-sub">2 วิชาขึ้นไป</small></span></div>
    </section>

    <?php /* ---------- แยกตามชั้นปี ---------- */ ?>
    <section class="ed-panel ed-panel--flush" aria-labelledby="tkYearTitle">
        <div class="ed-panel__head">
            <div>
                <h2 id="tkYearTitle"><?= ui_icon('chart', 22) ?> นิสิตที่ต่ำกว่าเกณฑ์ แยกตามชั้นปี</h2>
                <p class="tk-noprint">กดที่ชั้นปีเพื่อกรองรายชื่อด้านล่าง กดซ้ำเพื่อยกเลิก</p>
            </div>
        </div>
        <div class="tk-years" id="tkYears"></div>
    </section>

    <?php /* ---------- รายชื่อ ---------- */ ?>
    <section class="card card--flush" aria-labelledby="tkListTitle">
        <div class="card__head ex-head">
            <h2 id="tkListTitle"><?= ui_icon('list', 24) ?> <span id="tkListText">นิสิตที่ต่ำกว่าเกณฑ์</span></h2>
            <div class="tk-chips tk-noprint" role="radiogroup" aria-label="แสดงเฉพาะ">
                <button class="pill" type="button" role="radio" aria-checked="true" data-show="low">ต่ำกว่าเกณฑ์</button>
                <button class="pill" type="button" role="radio" aria-checked="false" data-show="urgent">ติดตามเร่งด่วน</button>
                <button class="pill" type="button" role="radio" aria-checked="false" data-show="all">ทั้งหมด</button>
            </div>
        </div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead><tr><th scope="col">นิสิต</th><th scope="col">หลักสูตร · ชั้นปี</th><th scope="col">วิชาที่ต่ำกว่าเกณฑ์</th><th scope="col" class="center">คะแนนเฉลี่ย</th><th scope="col">สถานะ</th><th scope="col" class="center tk-noprint">จัดการ</th></tr></thead>
                <tbody id="tkRows"><tr><td colspan="6"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
            </table>
        </div>
        <div class="ex-foot tk-noprint"><span id="tkCount" aria-live="polite"></span><nav class="pager" id="tkPager" aria-label="เลือกหน้า"></nav></div>
        <p class="qf-hint tk-note">ต่ำกว่าเกณฑ์ = คะแนนรวมของวิชาในภาคนี้ต่ำกว่าเกณฑ์ผ่านของรายวิชา (ถ้าไม่ได้ตั้งไว้ใช้ 60%) · คิดเฉพาะชุดสอบที่ส่งแล้ว · ติดตามเร่งด่วน = ต่ำกว่าเกณฑ์ตั้งแต่ 2 วิชาขึ้นไป</p>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
