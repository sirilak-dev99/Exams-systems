<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผลสอบ';
$pageScripts = ['/js/student.js', '/js/pages/student-results.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="stu-page" id="studentResults">
    <?php /* ---------- รายการผลสอบ ---------- */ ?>
    <div class="sr-page" id="srMain">
        <?php $banner = [
            'id' => 'srTitle',
            'icon' => 'chart',
            'title' => 'ผลสอบ',
            'text' => 'ระบบแสดงเฉพาะคะแนนที่ได้และคะแนนเต็ม ตามเวลาที่อาจารย์กำหนด',
        ]; require dirname(__DIR__) . '/includes/page-banner.php'; ?>

        <ul class="cs-tiles sr-tiles" id="srStats" aria-label="สรุปผลการสอบ" hidden>
            <li class="cs-tile cs-tile--blue"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('clip', 18) ?></span><span class="cs-tile__label">ส่งแล้ว</span></span><b id="srCount">—</b><span class="cs-tile__sub" id="srCountSub"></span></li>
            <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('chart', 18) ?></span><span class="cs-tile__label">คะแนนเฉลี่ย</span></span><b id="srAvg">—</b><span class="cs-tile__sub" id="srAvgSub"></span></li>
            <li class="cs-tile cs-tile--sun"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('check', 18) ?></span><span class="cs-tile__label">ผ่านเกณฑ์</span></span><b id="srPass">—</b><span class="cs-tile__sub" id="srPassSub"></span></li>
            <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('lock', 18) ?></span><span class="cs-tile__label">รอผล</span></span><b id="srWait">—</b><span class="cs-tile__sub" id="srWaitSub"></span></li>
        </ul>

        <div class="card card--flush se-filter" id="srFilter" role="search" aria-label="กรองผลการสอบ" hidden>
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

        <div class="alert alert--info sr-ask" role="note">
            <?= ui_icon('lock', 20) ?>
            <div>
                <b>ไม่แสดงคำตอบและเฉลยในระบบ</b>
                <p>หากสงสัยคะแนนหรืออยากตรวจคำตอบของตนเอง ให้ติดต่ออาจารย์ผู้สอนโดยตรง</p>
            </div>
        </div>

        <section aria-label="รายการผลสอบ">
            <div class="stu-list" id="srList" aria-live="polite"></div>
        </section>
    </div>

</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
