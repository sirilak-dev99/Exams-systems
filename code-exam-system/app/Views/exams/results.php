<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผลสอบและรายงาน';
$pageTitle   = $crumbTitle;
$pageScripts = ['/js/pages/report-charts.js', '/js/pages/results-home.js'];
require dirname(__DIR__) . '/includes/header.php';

$filters = [
    ['rhCourse',  'school',   'รายวิชา',     'ทุกรายวิชา'],
    ['rhTerm',    'calendar', 'ภาคการศึกษา', 'ทั้งหมด'],
    ['rhStatus',  'file',     'สถานะผล',     'ทั้งหมด'],
    ['rhSection', 'users',    'กลุ่มเรียน',  'ทั้งหมด'],
];
?>
<div class="rh" id="resultsHome">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-label="<?= Security::escape($pageTitle) ?>">
        <svg class="hub-hero__deco cm-hero__deco" aria-hidden="true" width="460" height="180" viewBox="0 0 460 180"><path d="M30 150c-6-40 14-74 52-86-6 38-24 70-52 86z" fill="#FFF2B2"/><path d="M60 156c4-34 30-58 64-60-10 32-34 54-64 60z" fill="#C9DBF0"/><rect x="200" y="20" width="96" height="150" rx="10" fill="#FFFFFF" fill-opacity=".9"/><path d="M226 60l10 10 20-20M226 100l10 10 20-20" stroke="#7FA8D6" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="320" y="110" width="20" height="60" rx="3" fill="#C9DBF0"/><rect x="348" y="80" width="20" height="90" rx="3" fill="#7FA8D6"/><rect x="376" y="40" width="20" height="130" rx="3" fill="#7FA8D6"/><path d="M418 14h10v12h12v10h-12v12h-10V36h-12V26h12z" fill="#C9DBF0"/></svg>
        <span class="dash-hero__icon"><svg width="72" height="72" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="12" width="4" height="9" rx="1" fill="currentColor"/><rect x="10" y="6" width="4" height="15" rx="1" fill="currentColor"/><rect x="17" y="9" width="4" height="12" rx="1" fill="currentColor"/></svg></span>
        <div class="greet__text">
            <h1><?= Security::escape($pageTitle) ?></h1>
            <p>ติดตามคะแนน วิเคราะห์ผลสอบ และตรวจสอบคุณภาพข้อสอบ</p>
        </div>
    </section>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters" aria-label="ตัวกรองผลสอบ">
        <?php foreach ($filters as [$id, $icon, $label, $all]): ?>
            <label class="qb-filter" for="<?= $id ?>">
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon($icon, 22) ?></span>
                <span class="qb-filter__text"><b><?= Security::escape($label) ?></b><select id="<?= $id ?>"><option value=""><?= Security::escape($all) ?></option></select></span>
            </label>
        <?php endforeach; ?>
        <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาชุดสอบ</span><input type="search" id="rhSearch" placeholder="ค้นหาชื่อชุดสอบ" autocomplete="off"></label>
    </section>

    <?php /* ---------- สรุป ---------- */ ?>
    <section class="card qb-stats" aria-label="สรุปผลสอบล่าสุด">
        <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('users', 24) ?></span><span><small>ผู้มีสิทธิ์สอบ</small><b id="rhEligible">—</b></span></div>
        <div class="qb-stat qb-stat--ok"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('check', 24) ?></span><span><small id="rhSubmittedLabel">ส่งข้อสอบแล้ว</small><b id="rhSubmitted">—</b></span></div>
        <div class="qb-stat rh-stat--warn"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('clip', 24) ?></span><span><small>ยังไม่เข้าสอบ</small><b id="rhNotTaken">—</b></span></div>
        <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('chart', 24) ?></span><span><small>คะแนนเฉลี่ย</small><b id="rhMean">—</b></span></div>
    </section>
    <p class="qf-hint rh-note" id="rhNote"></p>

    <?php /* ---------- กราฟ ---------- */ ?>
    <div class="rh-two">
        <section class="ed-panel" aria-labelledby="rhDistTitle">
            <div class="rh-panel-head">
                <h2 id="rhDistTitle"><?= ui_icon('chart', 22) ?> การกระจายคะแนน (%)</h2>
                <label class="sr-only" for="rhExam">ชุดสอบที่แสดงกราฟ</label>
                <select class="select rh-exam" id="rhExam"></select>
            </div>
            <div class="rh-read" id="rhDistRead"></div>
            <div id="rhDist"></div>
            <div class="rc-legend"><span><i class="rc-key rc-key--pass"></i> ผ่านเกณฑ์</span><span><i class="rc-key rc-key--low"></i> ต่ำกว่าเกณฑ์</span></div>
        </section>
        <section class="ed-panel" aria-labelledby="rhLineTitle">
            <div class="rh-panel-head">
                <h2 id="rhLineTitle"><?= ui_icon('chart', 22) ?> คะแนนเฉลี่ยรายชุดสอบ</h2>
                <label class="sr-only" for="rhLineRange">จำนวนชุดสอบที่แสดงในกราฟ</label>
                <select class="select rh-range" id="rhLineRange" hidden>
                    <option value="recent">7 ชุดล่าสุด</option>
                    <option value="all">ทั้งหมด</option>
                </select>
            </div>
            <div class="rh-read" id="rhLineRead"></div>
            <div id="rhLine"></div>
        </section>
    </div>

    <?php /* ---------- รายการและคุณภาพ ---------- */ ?>
    <div class="rh-bottom">
        <section class="card card--flush" aria-labelledby="rhListTitle">
            <div class="card__head ex-head"><h2 id="rhListTitle"><?= ui_icon('file', 24) ?> รายการผลสอบ</h2></div>
            <div class="table-wrap">
                <table class="table qb-table">
                    <thead><tr><th scope="col">ชุดสอบ</th><th scope="col" class="center">ผู้สอบ</th><th scope="col" class="center">เฉลี่ย</th><th scope="col">สถานะ</th><th scope="col" class="center">จัดการ</th></tr></thead>
                    <tbody id="rhRows"><tr><td colspan="5"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
                </table>
            </div>
            <div class="ex-foot"><span id="rhCount" aria-live="polite"></span><nav class="pager" id="rhPager" aria-label="เลือกหน้า"></nav></div>
        </section>
        <section class="ed-panel rh-quality" aria-labelledby="rhQTitle">
            <h2 id="rhQTitle"><?= ui_icon('search', 22) ?> คุณภาพข้อสอบ</h2>
            <p class="muted" id="rhQExam"></p>
            <div class="qv-stats">
                <div><span>ความยาก (p)</span><b id="rhP">—</b><small id="rhPTag"></small></div>
                <div><span>อำนาจจำแนก (r)</span><b id="rhR">—</b><small id="rhRTag"></small></div>
                <div><span>KR-20</span><b id="rhKr">—</b><small id="rhKrTag"></small></div>
            </div>
            <p class="qf-hint" id="rhQNote"></p>
            <a class="btn btn--primary btn--block" id="rhAnalyze" href="#"><?= ui_icon('chart', 18) ?> วิเคราะห์ข้อสอบ</a>
            <div class="rh-qbtns">
                <a class="btn btn--secondary" id="rhExport" href="#"><?= ui_icon('upload', 18) ?> ส่งออกรายงาน</a>
                <button class="btn btn--secondary" type="button" id="rhPrint"><?= ui_icon('file', 18) ?> พิมพ์รายงาน</button>
            </div>
        </section>
    </div>

    <?php /* ---------- คะแนนรวมรายวิชา ---------- */ ?>
    <section class="card card--flush" id="rhCoursePanel" aria-labelledby="rhCourseTitle" hidden>
        <div class="card__head ex-head">
            <div class="grow">
                <h2 id="rhCourseTitle"><?= ui_icon('school', 24) ?> คะแนนรวมทั้งรายวิชา</h2>
                <p class="muted" id="rhCourseSub"></p>
            </div>
            <button class="btn btn--secondary btn--sm" type="button" id="rhCourseCsv" disabled><?= ui_icon('upload', 18) ?> ดาวน์โหลด CSV</button>
        </div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead><tr><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-นามสกุล</th><th scope="col" class="center">สอบแล้ว</th><th scope="col" class="center">คะแนนรวม</th><th scope="col" class="center">ร้อยละ</th></tr></thead>
                <tbody id="rhCourseRows"></tbody>
            </table>
        </div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
