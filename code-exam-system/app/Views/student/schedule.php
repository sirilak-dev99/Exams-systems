<?php
// ---------- ค่าพื้นฐาน ----------
$pageTitle   = 'ตารางเรียน';
$crumbTitle  = 'ตารางเรียน';
$pageScripts = ['/js/student.js', '/js/pages/student-schedule.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<?php
$tsKpi = fn (string $id, string $icon, string $label): string =>
    '<li><a href="#tsMain"><span class="home-kpi__icon" aria-hidden="true">' . ui_icon($icon, 20) . '</span>'
    . '<span class="home-kpi__text"><b id="' . $id . '">—</b><span id="' . $id . 'Label">' . Security::escape($label) . '</span></span></a></li>';
?>
<section class="home-head" aria-labelledby="tsTitle">
    <div class="home-head__text">
        <h1 id="tsTitle">ตารางเรียน</h1>
        <p class="home-head__date"><?= ui_icon('calendar', 18) ?><span>วัน เวลา และห้องเรียนของรายวิชาที่ลงทะเบียน</span></p>
    </div>
    <ul class="home-kpis" aria-label="สรุปตารางเรียน">
        <?= $tsKpi('tsNext', 'bell', 'คาบถัดไป') ?>
        <?= $tsKpi('tsCourses', 'book', 'รายวิชาในตาราง') ?>
        <?= $tsKpi('tsPeriods', 'calendar', 'คาบต่อสัปดาห์') ?>
        <?= $tsKpi('tsHours', 'chart', 'ชั่วโมงต่อสัปดาห์') ?>
    </ul>
</section>

<?php /* ---------- ตาราง ---------- */ ?>
<section class="home-sec" id="tsMain" aria-labelledby="tsListTitle">
    <div class="home-sec__head">
        <h2 id="tsListTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('calendar', 18) ?></span><span id="tsListText">ตารางเรียนประจำสัปดาห์</span></h2>
        <div class="stu-tabs sc-terms" id="tsTerms" role="group" aria-label="เลือกภาคการศึกษา" hidden></div>
    </div>
    <div class="sched-body" id="tsBody" aria-live="polite"></div>
</section>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
