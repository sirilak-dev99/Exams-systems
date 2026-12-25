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
$tabs = [
    'exams'  => ['รายชุดสอบ', 'file'],
    'course' => ['คะแนนรวมรายวิชา', 'school'],
];
?>
<div class="rh" id="resultsHome">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="home-head nw-head rh-banner" aria-labelledby="rhTitle">
        <div class="home-head__text">
            <h1 id="rhTitle"><?= Security::escape($pageTitle) ?></h1>
            <p class="home-head__date"><?= ui_icon('chart', 18) ?><span>เลือกชุดสอบเพื่อดูคะแนนและคุณภาพข้อสอบ</span></p>
        </div>
    </section>

    <section class="home-sec rh-sheet" aria-labelledby="rhTitle">
        <?php /* ---------- แท็บ ---------- */ ?>
        <div class="cv-tabbar cv-tabbar--line">
            <div class="cv-tabs" role="tablist" aria-label="ผลสอบ">
                <?php foreach ($tabs as $key => [$label, $icon]): ?>
                    <button type="button" role="tab" id="rhTab-<?= $key ?>" aria-controls="rhPanel-<?= $key ?>" aria-selected="<?= $key === 'exams' ? 'true' : 'false' ?>" tabindex="<?= $key === 'exams' ? '0' : '-1' ?>" data-tab="<?= $key ?>"><?= ui_icon($icon, 18) ?><span><?= Security::escape($label) ?></span></button>
                <?php endforeach; ?>
            </div>
        </div>

        <?php /* ---------- รายชุดสอบ ---------- */ ?>
        <div role="tabpanel" id="rhPanel-exams" aria-labelledby="rhTab-exams">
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
                    <thead><tr><th scope="col">ชุดสอบ</th><th scope="col">สถานะ</th><th scope="col" class="center">ส่งแล้ว</th><th scope="col" class="center">เฉลี่ย</th><th scope="col" class="center">ความยาก (p)</th><th scope="col" class="center">จำแนก (r)</th><th scope="col" class="center">KR-20</th><th scope="col"><span class="sr-only">ดูผล</span></th></tr></thead>
                    <tbody id="rhRows"><tr><td colspan="8"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
                </table>
            </div>
            <div class="ex-foot"><span id="rhCount" aria-live="polite"></span><nav class="pager" id="rhPager" aria-label="เลือกหน้า"></nav></div>
            <p class="rh-legend">เกณฑ์: p 0.20–0.80 · r ตั้งแต่ 0.20 · KR-20 ตั้งแต่ 0.70 <span><i class="is-warn"></i> ไม่ถึงเกณฑ์</span> <span><i class="is-mute"></i> ข้อมูลน้อย ยังสรุปไม่ได้</span></p>
        </div>

        <?php /* ---------- คะแนนรวมรายวิชา ---------- */ ?>
        <div role="tabpanel" id="rhPanel-course" aria-labelledby="rhTab-course" hidden>
            <div class="rh-tools">
                <label class="cv-select"><span>รายวิชา</span><select class="select" id="rhCoursePick"></select></label>
                <button class="btn btn--secondary" type="button" id="rhCourseCsv" disabled><?= ui_icon('upload', 18) ?> ดาวน์โหลด CSV</button>
            </div>
            <section class="rh-block" aria-labelledby="rhLineTitle">
                <div class="rh-block__head">
                    <h2 id="rhLineTitle">คะแนนเฉลี่ยแต่ละชุดสอบ (%)</h2>
                    <label class="sr-only" for="rhLineRange">จำนวนชุดสอบที่แสดงในกราฟ</label>
                    <select class="select rh-range" id="rhLineRange" hidden>
                        <option value="recent">7 ชุดล่าสุด</option>
                        <option value="all">ทั้งหมด</option>
                    </select>
                </div>
                <p class="muted" id="rhLineRead"></p>
                <div id="rhLine"></div>
            </section>
            <section aria-labelledby="rhCourseTitle">
                <div class="rh-block__head rh-block__head--table">
                    <h2 id="rhCourseTitle">คะแนนรวมรายคน</h2>
                    <p class="muted" id="rhCourseSub"></p>
                </div>
                <div class="table-wrap">
                    <table class="table qb-table">
                        <thead><tr><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-นามสกุล</th><th scope="col" class="center">สอบแล้ว (ชุด)</th><th scope="col" class="center">คะแนนรวม</th><th scope="col" class="center">ร้อยละ</th></tr></thead>
                        <tbody id="rhCourseRows"></tbody>
                    </table>
                </div>
            </section>
        </div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
