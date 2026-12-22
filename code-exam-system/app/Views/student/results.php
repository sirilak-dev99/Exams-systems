<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผลสอบ';
$pageScripts = ['/js/student.js', '/js/pages/student-results.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="stu-page" id="studentResults">
    <?php /* ---------- รายการผลสอบ ---------- */ ?>
    <div class="sr-page" id="srMain">
        <?php /* ---------- แบนเนอร์ ---------- */ ?>
        <?php
        $srKpi = fn (string $id, string $icon, string $label, string $tab): string =>
            '<li><a href="#srSec" data-kpi="' . $tab . '"><span class="home-kpi__icon" aria-hidden="true">' . ui_icon($icon, 20) . '</span>'
            . '<span class="home-kpi__text"><b id="' . $id . '">—</b><span>' . Security::escape($label) . '</span><small class="home-kpi__sub" id="' . $id . 'Sub"></small></span></a></li>';
        ?>
        <section class="home-head" aria-labelledby="srTitle">
            <div class="home-head__text">
                <h1 id="srTitle">ผลสอบ</h1>
                <p class="home-head__date"><?= ui_icon('chart', 18) ?><span>ระบบแสดงเฉพาะคะแนนที่ได้และคะแนนเต็ม ตามเวลาที่อาจารย์กำหนด</span></p>
            </div>
            <ul class="home-kpis" id="srStats" aria-label="สรุปผลการสอบ">
                <?= $srKpi('srCount', 'clip', 'ชุดสอบที่ส่งแล้ว', 'all') ?>
                <?= $srKpi('srAvg', 'chart', 'คะแนนเฉลี่ย', 'all') ?>
                <?= $srKpi('srPass', 'check', 'ผ่านเกณฑ์', 'pass') ?>
                <?= $srKpi('srWait', 'lock', 'รอผล', 'wait') ?>
            </ul>
        </section>

        <?php /* ---------- รายการผลสอบ ---------- */ ?>
        <section class="home-sec se-sec" id="srSec" aria-labelledby="srListTitle">
            <div class="home-sec__head">
                <h2 id="srListTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('chart', 18) ?></span>รายการผลสอบ</h2>
            </div>
            <div class="se-filter" id="srFilter" role="search" aria-label="กรองผลการสอบ" hidden>
                <div class="stu-tabs se-tabs" id="srTabs" role="group" aria-label="กรองตามผล"></div>
                <div class="qb-filters se-filter__row">
                    <label class="qb-filter" for="srCourse">
                        <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('book', 22) ?></span>
                        <span class="qb-filter__text"><b>รายวิชา</b><select id="srCourse"><option value="">ทุกรายวิชา</option></select></span>
                    </label>
                    <label class="qb-search se-filter__q">
                        <?= ui_icon('search', 20) ?>
                        <span class="sr-only">ค้นหาผลสอบ</span>
                        <input type="search" id="srSearch" placeholder="ชื่อชุดสอบ รหัสวิชา หรือชื่อวิชา" autocomplete="off">
                    </label>
                </div>
            </div>
            <div class="srn-note" role="note">
                <?= ui_icon('lock', 18) ?>
                <span><b>ไม่แสดงคำตอบและเฉลยในระบบ</b> หากสงสัยคะแนนหรืออยากตรวจคำตอบของตนเอง ให้ติดต่ออาจารย์ผู้สอนโดยตรง</span>
            </div>
            <ul class="home-cards se-list" id="srList" aria-live="polite"></ul>
        </section>
    </div>

</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
