<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผลสอบ';
$pageTitle   = $crumbTitle;
$pageScripts = ['/js/pages/report-charts.js', '/js/pages/results-home.js'];
require dirname(__DIR__) . '/includes/header.php';

$filters = [
    ['rhCourse',  'school',   'รายวิชา',     'ทุกรายวิชา'],
    ['rhTerm',    'calendar', 'ภาคการศึกษา', 'ทั้งหมด'],
    ['rhStatus',  'file',     'สถานะผล',     'ทั้งหมด'],
    ['rhSection', 'users',    'กลุ่มเรียน',  'ทั้งหมด'],
];
$kpis = [
    ['rhEligible',  'users', 'ผู้มีสิทธิ์สอบ', ''],
    ['rhSubmitted', 'check', 'ส่งข้อสอบแล้ว', 'rhSubmittedLabel'],
    ['rhNotTaken',  'clip',  'ยังไม่เข้าสอบ', ''],
    ['rhMean',      'chart', 'คะแนนเฉลี่ย',   ''],
];
?>
<div class="rh" id="resultsHome">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="home-head nw-head rh-banner" aria-labelledby="rhTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="rhTitle"><?= Security::escape($pageTitle) ?></h1>
                <p class="home-head__date"><?= ui_icon('chart', 18) ?><span>ติดตามคะแนน วิเคราะห์ผลสอบ และตรวจสอบคุณภาพข้อสอบ</span></p>
            </div>
            <div class="rh-pick">
                <label for="rhExam">ชุดสอบที่แสดงผล</label>
                <div class="rh-pick__row">
                    <select class="select" id="rhExam"></select>
                    <a class="btn slc-head__btn" id="rhOpen" href="#" hidden><?= ui_icon('chart', 18) ?> ดูรายงาน</a>
                </div>
            </div>
        </div>
        <ul class="home-kpis" aria-label="สรุปผลของชุดสอบที่เลือก">
            <?php foreach ($kpis as [$id, $icon, $label, $labelId]): ?>
                <li><div class="qbk-kpi rh-kpi">
                    <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                    <span class="home-kpi__text"><b id="<?= $id ?>">—</b><span<?= $labelId ? ' id="' . $labelId . '"' : '' ?>><?= Security::escape($label) ?></span></span>
                </div></li>
            <?php endforeach; ?>
        </ul>
        <p class="rh-note" id="rhNote"></p>
    </section>

    <?php /* ---------- รายการ ---------- */ ?>
    <section class="home-sec qbk-sec" id="rhListCard" aria-labelledby="rhListTitle">
        <div class="home-sec__head">
            <h2 id="rhListTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('file', 18) ?></span>รายการผลสอบ</h2>
        </div>
        <div class="card qb-filters qbk-filters" role="search" aria-label="ตัวกรองผลสอบ">
            <?php foreach ($filters as [$id, $icon, $label, $all]): ?>
                <label class="qb-filter" for="<?= $id ?>">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon($icon, 22) ?></span>
                    <span class="qb-filter__text"><b><?= Security::escape($label) ?></b><select id="<?= $id ?>"><option value=""><?= Security::escape($all) ?></option></select></span>
                </label>
            <?php endforeach; ?>
            <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาชุดสอบ</span><input type="search" id="rhSearch" placeholder="ค้นหาชื่อชุดสอบ" autocomplete="off"></label>
            <button class="btn btn--secondary qb-reset" type="button" id="rhReset" hidden><?= ui_icon('refresh', 18) ?> ล้างตัวกรอง</button>
        </div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead><tr><th scope="col">ชุดสอบ</th><th scope="col" class="center">ผู้สอบ</th><th scope="col" class="center">เฉลี่ย</th><th scope="col">สถานะ</th><th scope="col" class="center">จัดการ</th></tr></thead>
                <tbody id="rhRows"><tr><td colspan="5"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
            </table>
        </div>
        <div class="ex-foot"><span id="rhCount" aria-live="polite"></span><nav class="pager" id="rhPager" aria-label="เลือกหน้า"></nav></div>
    </section>

    <?php /* ---------- กราฟ ---------- */ ?>
    <div class="rh-two">
        <section class="home-sec" aria-labelledby="rhDistTitle">
            <div class="home-sec__head">
                <h2 id="rhDistTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('chart', 18) ?></span>การกระจายคะแนน (%)</h2>
            </div>
            <div class="home-sec__body rh-body">
                <div class="rh-read" id="rhDistRead"></div>
                <div id="rhDist"></div>
                <div class="rc-legend"><span><i class="rc-key rc-key--pass"></i> ผ่านเกณฑ์</span><span><i class="rc-key rc-key--low"></i> ต่ำกว่าเกณฑ์</span></div>
            </div>
        </section>
        <section class="home-sec" aria-labelledby="rhLineTitle">
            <div class="home-sec__head">
                <h2 id="rhLineTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('chart', 18) ?></span>คะแนนเฉลี่ยรายชุดสอบ</h2>
                <label class="sr-only" for="rhLineRange">จำนวนชุดสอบที่แสดงในกราฟ</label>
                <select class="select rh-range" id="rhLineRange" hidden>
                    <option value="recent">7 ชุดล่าสุด</option>
                    <option value="all">ทั้งหมด</option>
                </select>
            </div>
            <div class="home-sec__body rh-body">
                <div class="rh-read" id="rhLineRead"></div>
                <div id="rhLine"></div>
            </div>
        </section>
    </div>

    <?php /* ---------- คุณภาพข้อสอบ ---------- */ ?>
    <section class="home-sec rh-quality" aria-labelledby="rhQTitle">
        <div class="home-sec__head">
            <h2 id="rhQTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('search', 18) ?></span>คุณภาพข้อสอบ</h2>
            <div class="rh-qbtns">
                <a class="btn btn--primary btn--sm" id="rhAnalyze" href="#"><?= ui_icon('chart', 18) ?> วิเคราะห์ข้อสอบ</a>
                <a class="btn btn--secondary btn--sm" id="rhExport" href="#"><?= ui_icon('upload', 18) ?> ส่งออกรายงาน</a>
                <button class="btn btn--secondary btn--sm" type="button" id="rhPrint"><?= ui_icon('file', 18) ?> พิมพ์รายงาน</button>
            </div>
        </div>
        <div class="home-sec__body rh-body">
            <p class="muted" id="rhQExam"></p>
            <div class="qv-stats">
                <div><span>ความยาก (p)</span><b id="rhP">—</b><small id="rhPTag"></small></div>
                <div><span>อำนาจจำแนก (r)</span><b id="rhR">—</b><small id="rhRTag"></small></div>
                <div><span>KR-20</span><b id="rhKr">—</b><small id="rhKrTag"></small></div>
            </div>
            <p class="qf-hint" id="rhQNote"></p>
        </div>
    </section>

    <?php /* ---------- คะแนนรวมรายวิชา ---------- */ ?>
    <section class="home-sec qbk-sec" id="rhCoursePanel" aria-labelledby="rhCourseTitle" hidden>
        <div class="home-sec__head">
            <div>
                <h2 id="rhCourseTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('school', 18) ?></span>คะแนนรวมทั้งรายวิชา</h2>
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
