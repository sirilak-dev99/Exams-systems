<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ติดตามผลการสอบ';
$pageTitle   = 'ผลสอบรายนิสิต';
$pageScripts = ['/js/pages/report-charts.js', '/js/pages/tracking-data.js', '/js/pages/tracking-student.js'];
require dirname(__DIR__) . '/includes/header.php';
$studentId = (int)($_GET['student'] ?? 0);
?>
<div class="rh tk" id="trackStudent" data-student="<?= $studentId ?>">
    <nav class="qf-trail tk-noprint" aria-label="ตำแหน่งปัจจุบัน"><a href="<?= Security::escape($appUrl) ?>/?view=results" id="tsBack">ติดตามผลการสอบ</a> › <strong id="tsCrumb">นิสิตรายคน</strong></nav>

    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-labelledby="tsName">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="dash-hero__icon ts-avatar" id="tsAvatar" aria-hidden="true"><?= ui_icon('user', 40) ?></span>
        <div class="greet__text">
            <div class="ts-title"><h1 id="tsName">กำลังโหลด…</h1><span id="tsStatus"></span></div>
            <p id="tsMeta"></p>
        </div>
        <div class="hub-hero__actions tk-noprint">
            <button class="btn btn--secondary" type="button" id="tsPrint" disabled><?= ui_icon('file', 18) ?> ส่งออก PDF</button>
        </div>
    </section>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters ts-filters tk-noprint" aria-label="ตัวกรอง">
        <label class="qb-filter" for="tsTerm">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
            <span class="qb-filter__text"><b>ภาคการศึกษา</b><select id="tsTerm"><option value="">กำลังโหลด…</option></select></span>
        </label>
    </section>

    <div class="alert alert--danger" id="tsError" role="alert" hidden><b></b></div>
    <p class="qf-hint tk-progress" id="tsProgress" aria-live="polite"></p>

    <?php /* ---------- สรุป ---------- */ ?>
    <section class="card qb-stats" aria-label="สรุปผลภาคนี้">
        <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('book', 24) ?></span><span><small>วิชาที่สอบภาคนี้</small><b id="tsCourses">—</b></span></div>
        <div class="qb-stat tk-stat--danger"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('bell', 24) ?></span><span><small>ต่ำกว่าเกณฑ์</small><b id="tsLow">—</b></span></div>
        <div class="qb-stat rh-stat--warn"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('chart', 24) ?></span><span><small>คะแนนเฉลี่ย</small><b id="tsAvg">—</b></span></div>
        <div class="qb-stat qb-stat--ok"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('check', 24) ?></span><span><small>สอบแล้ว</small><b id="tsTaken">—</b></span></div>
    </section>

    <?php /* ---------- ผลรายวิชา ---------- */ ?>
    <section class="ed-panel ed-panel--flush" aria-labelledby="tsCourseTitle">
        <div class="ed-panel__head">
            <div>
                <h2><?= ui_icon('book', 22) ?> <span id="tsCourseTitle">ผลรายวิชา</span></h2>
                <p class="tk-noprint">กดที่วิชาเพื่อดูชุดสอบแต่ละครั้ง · เส้นแนวตั้ง = เกณฑ์ผ่านของวิชา</p>
            </div>
        </div>
        <div class="ts-courses" id="tsCourseList"></div>
    </section>

    <?php /* ---------- ชั้นปี ---------- */ ?>
    <section class="ed-panel ed-panel--flush" aria-labelledby="tsYearTitle">
        <div class="ed-panel__head">
            <div>
                <h2 id="tsYearTitle"><?= ui_icon('calendar', 22) ?> ชั้นปีและสถานะการศึกษา</h2>
                <p id="tsYearNow"></p>
            </div>
        </div>
        <ul class="ts-history" id="tsHistory"></ul>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
