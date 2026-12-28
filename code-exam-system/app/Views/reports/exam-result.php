<?php
// ---------- ค่าพื้นฐาน ----------
$examId      = (int)$_GET['exam'];
$crumbTitle  = 'รายละเอียดผลสอบ';
$pageTitle   = 'รายละเอียดผลสอบ';
$pageScripts = ['/js/pages/exam-result.js'];
require dirname(__DIR__) . '/includes/header.php';
$canTrack = Security::hasPermission('student.track');
$listUrl  = $appUrl . '/?view=results';

// ---------- ตัวเลขสรุป: [id, ชื่อ, ไอคอน] ----------
$kpis = [
    ['xrAll', 'ผู้มีสิทธิ์สอบ', 'users'],
    ['xrSent', 'ส่งคำตอบแล้ว', 'upload'],
    ['xrWait', 'รอตรวจ', 'pencil'],
    ['xrMiss', 'ขาดสอบ', 'calendar'],
];

// ---------- ผลคะแนน: [id, ชื่อ, ไอคอน, สี] ----------
$scores = [
    ['xrMean', 'คะแนนเฉลี่ย', 'chart', 'blue'],
    ['xrMax', 'คะแนนสูงสุด', 'arrow', 'sky'],
    ['xrPass', 'ผ่านเกณฑ์', 'check', 'green'],
    ['xrFail', 'ไม่ผ่านเกณฑ์', 'user', 'red'],
];

// ---------- ค่าสถิติ: [id, ชื่อ, ไอคอน] ----------
$stats = [
    ['xrItems', 'จำนวนข้อ', 'list'],
    ['xrSd', 'ส่วนเบี่ยงเบนมาตรฐาน (SD)', 'chart'],
    ['xrKr', 'ความเชื่อมั่น KR-20', 'shield'],
    ['xrAlpha', 'Cronbach’s alpha', 'shield'],
];
?>
<div class="at-page tk xr" id="examResult" data-id="<?= $examId ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($listUrl) ?>" data-back>ผลสอบ</a> › <span aria-current="page">รายละเอียดผลสอบ</span></nav>
    <section class="home-head nw-head cat-head" aria-labelledby="xrTitle">
        <a class="xr-back" href="<?= Security::escape($listUrl) ?>" data-back><?= ui_icon('arrow', 20) ?> กลับไปหน้าผลสอบ</a>
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="xrTitle">กำลังโหลด…</h1>
                <p class="home-head__date"><?= ui_icon('book', 18) ?><span id="xrSub">รายละเอียดผลสอบ</span></p>
            </div>
        </div>
        <ul class="home-kpis cat-kpis tk-kpis" aria-label="สรุปผู้เข้าสอบ">
            <?php foreach ($kpis as [$key, $label, $icon]): ?>
                <li class="cat-kpi">
                    <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                    <span class="home-kpi__text"><b id="<?= Security::escape($key) ?>">—</b><span><?= Security::escape($label) ?></span></span>
                </li>
            <?php endforeach; ?>
        </ul>
    </section>

    <div class="alert alert--danger" id="xrError" role="alert" hidden><b></b></div>

    <?php /* ---------- ผลการสอบ ---------- */ ?>
    <section class="home-sec qbk-sec cat-sheet as-sheet" id="xrResult" aria-labelledby="xrResultTitle">
        <div class="home-sec__head">
            <h2 id="xrResultTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('chart', 18) ?></span> ผลการสอบ</h2>
            <span class="tag" id="xrAttempt" hidden></span>
        </div>
        <div class="empty" id="xrNone" role="status"><b id="xrNoneTitle">กำลังโหลด…</b><p id="xrNoneText"></p></div>
        <div id="xrHas" hidden>
            <div class="tk-score-sum">
                <?php foreach ($scores as [$key, $label, $icon, $tone]): ?>
                    <div data-tone="<?= Security::escape($tone) ?>">
                        <span class="tk-sum__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                        <div><small><?= Security::escape($label) ?></small><b id="<?= Security::escape($key) ?>">—</b><small id="<?= Security::escape($key) ?>Note"></small></div>
                    </div>
                <?php endforeach; ?>
            </div>
            <div class="table-wrap" id="xrYears" hidden>
                <table class="table qb-table cat-table xr-years">
                    <caption class="sr-only">ผลผ่านเกณฑ์แยกตามชั้นปี</caption>
                    <thead><tr><th scope="col">ชั้นปี</th><th scope="col" class="center">ตรวจแล้ว</th><th scope="col" class="center">ผ่าน</th><th scope="col" class="center">ไม่ผ่าน</th><th scope="col">อัตราผ่าน</th></tr></thead>
                    <tbody id="xrYearRows"></tbody>
                </table>
            </div>
        </div>
        <?php if ($canTrack): ?>
            <div class="xr-next" id="xrRisk" hidden>
                <span id="xrRiskText"></span>
                <a class="btn btn--primary" id="xrRiskLink" href="<?= Security::escape($listUrl) ?>&amp;tab=risk"><?= ui_icon('users', 18) ?> ดูรายชื่อ</a>
            </div>
        <?php endif; ?>
    </section>

    <?php /* ---------- คุณภาพข้อสอบ ---------- */ ?>
    <section class="home-sec qbk-sec cat-sheet as-sheet" id="xrQuality" aria-labelledby="xrQualityTitle">
        <div class="home-sec__head">
            <h2 id="xrQualityTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('file', 18) ?></span> คุณภาพข้อสอบ</h2>
            <span class="muted" id="xrWhen"></span>
        </div>
        <div class="empty" id="xrNoStat" role="status"><b id="xrNoStatTitle">กำลังโหลด…</b><p id="xrNoStatText"></p></div>
        <div id="xrStat" hidden>
            <div class="tk-score-sum">
                <?php foreach ($stats as [$key, $label, $icon]): ?>
                    <div>
                        <span class="tk-sum__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                        <div><small><?= Security::escape($label) ?></small><b id="<?= Security::escape($key) ?>">—</b><small id="<?= Security::escape($key) ?>Note"></small></div>
                    </div>
                <?php endforeach; ?>
            </div>
            <div class="xr-dists" id="xrDists"></div>
            <div id="xrItemBox" hidden>
                <section class="card qb-filters qbk-filters" aria-label="ตัวกรองรายข้อ">
                    <label class="qb-filter" for="xrShow">
                        <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('search', 22) ?></span>
                        <span class="qb-filter__text"><b>แสดง</b><select id="xrShow"><option value="">ทุกข้อ</option><option value="check">ข้อที่ควรตรวจสอบ</option></select></span>
                    </label>
                    <label class="qb-filter" for="xrSort">
                        <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('list', 22) ?></span>
                        <span class="qb-filter__text"><b>เรียงตาม</b><select id="xrSort"><option value="no">ลำดับข้อ</option><option value="hard">ข้อยากก่อน</option><option value="disc">อำนาจจำแนกต่ำก่อน</option></select></span>
                    </label>
                </section>
                <div class="table-wrap">
                    <table class="table qb-table cat-table xr-items">
                        <caption class="sr-only">ค่าสถิติรายข้อ</caption>
                        <thead><tr><th scope="col">ข้อ</th><th scope="col">ประเภท</th><th scope="col">ระดับ Bloom</th><th scope="col" class="center">ได้คะแนนเต็มข้อ</th><th scope="col">ความยาก (p)</th><th scope="col">อำนาจจำแนก (r)</th></tr></thead>
                        <tbody id="xrItemRows"></tbody>
                    </table>
                </div>
                <div class="ex-foot tk-pagefoot" id="xrFoot" hidden><span id="xrRange" aria-live="polite"></span><nav class="pager" id="xrPager" aria-label="เลือกหน้ารายข้อ"></nav></div>
            </div>
            <p class="tk-foot muted">ข้อที่ควรตรวจสอบ คือข้อที่ง่ายมาก (p เกิน 0.80) ยากมาก (p ต่ำกว่า 0.20) หรืออำนาจจำแนกต่ำกว่า 0.20</p>
        </div>
    </section>
    <div class="xr-end">
        <p class="muted">แสดงเฉพาะภาพรวม ไม่แสดงคำตอบ คะแนนรายบุคคล หรือเนื้อหาข้อสอบ</p>
        <a class="xr-back xr-back--end" href="<?= Security::escape($listUrl) ?>" data-back><?= ui_icon('arrow', 20) ?> กลับไปหน้าผลสอบ</a>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
