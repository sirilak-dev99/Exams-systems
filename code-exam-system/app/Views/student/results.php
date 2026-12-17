<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผลการสอบ';
$pageScripts = ['/js/student.js', '/js/pages/student-results.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="stu-page" id="studentResults">
    <?php /* ---------- รายการผลสอบ ---------- */ ?>
    <div class="sr-page" id="srMain">
        <?php $banner = [
            'id' => 'srTitle',
            'icon' => 'chart',
            'title' => 'ผลการสอบ',
            'text' => 'คะแนนของการสอบที่ส่งแล้ว คะแนนและเฉลยจะแสดงตามเวลาที่อาจารย์กำหนด',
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

        <section aria-label="รายการผลสอบ">
            <div class="stu-list" id="srList" aria-live="polite"></div>
        </section>
    </div>

    <?php /* ---------- ผลรายข้อ ---------- */ ?>
    <section class="stu-detail sr-page" id="srDetail" aria-labelledby="srDetailTitle" hidden>
        <a class="stu-back" id="srBack" href="<?= Security::escape($appUrl) ?>/student/results">← กลับไปผลการสอบทั้งหมด</a>
        <section class="greet hub-hero slc-hero" aria-labelledby="srDetailTitle">
            <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
            <span class="dash-hero__icon" aria-hidden="true"><?= ui_icon('chart', 64) ?></span>
            <div class="greet__text">
                <span class="slc-hero__code" id="srDetailCode"></span>
                <h1 id="srDetailTitle">ผลรายข้อ</h1>
                <p id="srDetailWhen"></p>
            </div>
        </section>
        <ul class="cs-tiles sr-tiles" id="srDetailStats" aria-label="สรุปผลรายข้อ" hidden>
            <li class="cs-tile cs-tile--blue"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('chart', 18) ?></span><span class="cs-tile__label">คะแนนรวม</span></span><b id="srdScore">—</b><span class="cs-tile__sub" id="srdScoreSub"></span></li>
            <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('check', 18) ?></span><span class="cs-tile__label">ตอบถูก</span></span><b id="srdOk">—</b><span class="cs-tile__sub" id="srdOkSub"></span></li>
            <li class="cs-tile cs-tile--sun"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('refresh', 18) ?></span><span class="cs-tile__label">ควรทบทวน</span></span><b id="srdNo">—</b><span class="cs-tile__sub" id="srdNoSub"></span></li>
            <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('clip', 18) ?></span><span class="cs-tile__label">รอตรวจ</span></span><b id="srdWait">—</b><span class="cs-tile__sub" id="srdWaitSub"></span></li>
        </ul>
        <div class="stu-list" id="srItems" aria-live="polite"></div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
