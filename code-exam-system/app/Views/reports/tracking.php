<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผลสอบ';
$pageTitle   = 'ผลสอบ';
$pageScripts = ['/js/pages/tracking.js'];
require dirname(__DIR__) . '/includes/header.php';
$canTrack          = Security::hasPermission('student.track');
$canStudentResults = $canTrack && Security::hasAnyRole(['academic_staff']) && !Security::hasAnyRole(['admin', 'super_admin']);

// ---------- ตัวเลขสรุป: [id, ชื่อ, ไอคอน] ----------
$kpis = [
    ['tkAll', 'ชุดสอบทั้งหมด', 'file'],
    ['tkOpen', 'อยู่ในช่วงเปิดสอบ', 'play'],
    ['tkActive', 'คนที่กำลังทำข้อสอบ', 'users'],
    ['tkClosed', 'ปิดสอบแล้ว', 'check'],
];
?>
<div class="at-page tk" id="tracking" data-user-name="<?= Security::escape((string)($authUser['display_name'] ?? '')) ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="home-head nw-head cat-head" aria-labelledby="tkTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="tkTitle">ผลสอบ</h1>
                <p class="home-head__date"><?= ui_icon('chart', 18) ?><span><?= $canTrack ? 'ภาพรวมการสอบของทุกรายวิชา และนิสิตที่ต้องติดตาม · ไม่แสดงคะแนนรายบุคคล' : 'ภาพรวมการสอบของทุกรายวิชา ไม่แสดงรายชื่อหรือคะแนนของนิสิต' ?></span></p>
            </div>
            <div class="qbk-actions tk-update">
                <span id="tkAsOf" aria-live="polite"></span>
                <button class="btn qbk-ghost" type="button" id="tkReload" disabled><?= ui_icon('refresh', 18) ?> อัปเดตข้อมูล</button>
            </div>
        </div>
        <ul class="home-kpis cat-kpis tk-kpis" aria-label="สรุปชุดสอบ">
            <?php foreach ($kpis as [$key, $label, $icon]): ?>
                <li class="cat-kpi">
                    <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                    <span class="home-kpi__text"><b id="<?= Security::escape($key) ?>">—</b><span><?= Security::escape($label) ?></span></span>
                </li>
            <?php endforeach; ?>
        </ul>
    </section>

    <div class="alert alert--danger" id="tkError" role="alert" hidden><b></b></div>

    <?php /* ---------- แท็บ ตัวกรอง และตาราง ---------- */ ?>
    <section class="home-sec qbk-sec cat-sheet as-sheet" id="tkSheet" aria-labelledby="tkSheetTitle">
        <h2 class="sr-only" id="tkSheetTitle">ข้อมูลผลสอบ</h2>
        <div class="cv-tabbar cat-tabbar cat-tabbar--formal">
            <div class="cv-tabs as-tabline" role="tablist" aria-label="ข้อมูลผลสอบ">
                <button type="button" role="tab" id="tabScore" aria-controls="panelScore" aria-selected="true"><?= ui_icon('chart', 18) ?><span>สรุปผลคะแนน</span></button>
                <button type="button" role="tab" id="tabLive" aria-controls="panelLive" aria-selected="false"><?= ui_icon('play', 18) ?><span>กำลังเปิดสอบ</span><small class="tk-num" id="tkLiveCount" hidden></small></button>
                <?php if ($canTrack): ?>
                    <button type="button" role="tab" id="tabRisk" aria-controls="panelRisk" aria-selected="false"><?= ui_icon('users', 18) ?><span>นิสิตต่ำกว่าเกณฑ์</span><small class="tk-num" id="tkRiskCount" hidden></small></button>
                <?php endif; ?>
            </div>
        </div>

        <?php /* ---------- ตัวกรองผลสอบ ---------- */ ?>
        <section class="card qb-filters qbk-filters" data-panel="panelScore panelRisk" aria-label="ตัวกรองผลสอบ">
                <label class="qb-filter" for="tkTerm">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
                    <span class="qb-filter__text"><b>ภาคการศึกษา</b><select id="tkTerm" disabled><option value="">ทุกภาคการศึกษา</option></select></span>
                </label>
                <label class="qb-filter" for="tkCourse">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('book', 22) ?></span>
                    <span class="qb-filter__text"><b>รายวิชา</b><select id="tkCourse" disabled><option value="">ทุกรายวิชา</option></select></span>
                </label>
                <?php if ($canTrack): ?>
                    <label data-panel="panelRisk" hidden class="qb-filter" for="tkRiskYear">
                        <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('layers', 22) ?></span>
                        <span class="qb-filter__text"><b>ชั้นปี</b><select id="tkRiskYear"><option value="">ทุกชั้นปี</option></select></span>
                    </label>
                    <label data-panel="panelRisk" hidden class="qb-filter" for="tkRiskProgram">
                        <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('school', 22) ?></span>
                        <span class="qb-filter__text"><b>หลักสูตร</b><select id="tkRiskProgram"><option value="">ทุกหลักสูตร</option></select></span>
                    </label>
                <?php endif; ?>
                <label class="qb-filter" for="tkAttempt">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('file', 22) ?></span>
                    <span class="qb-filter__text"><b>การสอบ</b><select id="tkAttempt"><option value="all">สอบครั้งแรกและสอบซ่อม</option><option value="first">เฉพาะสอบครั้งแรก</option><option value="retake">เฉพาะสอบซ่อม (ลงเรียนซ้ำ)</option></select></span>
                </label>
                <?php if ($canTrack): ?>
                    <label data-panel="panelRisk" hidden class="qb-filter" for="tkRiskSort">
                        <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('list', 22) ?></span>
                        <span class="qb-filter__text"><b>เรียงตาม</b><select id="tkRiskSort"><option value="count">จำนวนวิชามากก่อน</option><option value="code">รหัสนิสิต</option><option value="year">ชั้นปี</option></select></span>
                    </label>
                    <label data-panel="panelRisk" hidden class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="tkRiskSearch" placeholder="รหัส ชื่อ หรือรหัสวิชา" autocomplete="off"></label>
                <?php endif; ?>
                <button class="btn btn--ghost btn--sm ad-clear" type="button" id="tkClear" hidden><?= ui_icon('refresh', 16) ?> ล้างตัวกรอง</button>
                <button class="btn btn--secondary tk-export" type="button" id="tkScoreExport" data-panel="panelScore" aria-haspopup="dialog" disabled><?= ui_icon('download', 18) ?> ส่งออก</button>
                <?php if ($canTrack): ?>
                    <button class="btn btn--secondary tk-export" type="button" id="tkRiskExport" data-panel="panelRisk" aria-haspopup="dialog" disabled hidden><?= ui_icon('download', 18) ?> ส่งออก</button>
                <?php endif; ?>
        </section>

        <?php /* ---------- ผลคะแนน ---------- */ ?>
        <section id="panelScore" role="tabpanel" aria-labelledby="tabScore" class="as-panel">
            <div class="tk-score-sum" id="tkScoreSum" hidden>
                <div data-tone="blue">
                    <span class="tk-sum__icon" aria-hidden="true"><?= ui_icon('file', 20) ?></span>
                    <div><small>ชุดสอบที่มีผลสอบ</small><b id="tkSumExams">—</b></div>
                </div>
                <div data-tone="sky">
                    <span class="tk-sum__icon" aria-hidden="true"><?= ui_icon('upload', 20) ?></span>
                    <div><small>ส่งคำตอบแล้ว</small><b id="tkSumSent">—</b></div>
                </div>
                <div data-tone="green">
                    <span class="tk-sum__icon" aria-hidden="true"><?= ui_icon('check', 20) ?></span>
                    <div><small>ผ่านเกณฑ์ (จากที่ตรวจแล้ว)</small><b id="tkSumPass">—</b><small class="tk-sum-note" id="tkSumPassNote" hidden></small></div>
                </div>
                <div data-tone="red">
                    <span class="tk-sum__icon" aria-hidden="true"><?= ui_icon('users', 20) ?></span>
                    <div><small>ไม่ผ่านเกณฑ์ แยกตามชั้นปี</small><b id="tkSumYear" class="tk-years">—</b></div>
                </div>
            </div>
            <div class="table-wrap">
                <table class="table qb-table cat-table cat-table--scores">
                    <thead><tr><th scope="col">ชุดสอบ</th><th scope="col" class="center">ผู้มีสิทธิ์</th><th scope="col" class="center">ส่งแล้ว</th><th scope="col" class="center">คะแนนเฉลี่ย</th><th scope="col">ผ่าน / ไม่ผ่านเกณฑ์</th></tr></thead>
                    <tbody id="tkScoreRows"><tr><td colspan="5"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
                </table>
            </div>
            <div class="ex-foot tk-pagefoot" id="tkScoreFoot" hidden><span id="tkScoreRange" aria-live="polite"></span><nav class="pager" id="tkScorePager" aria-label="เลือกหน้าสรุปผลคะแนน"></nav></div>
            <p class="tk-foot muted">ผู้ที่ยังรอตรวจข้อเขียนจะถูกนับจากคะแนนที่ตรวจแล้วเท่านั้น ตัวเลขอาจเปลี่ยนเมื่ออาจารย์ตรวจเสร็จ</p>
        </section>

        <?php /* ---------- ชุดสอบที่เปิดอยู่ ---------- */ ?>
        <section id="panelLive" role="tabpanel" aria-labelledby="tabLive" class="as-panel" hidden>
            <div class="table-wrap">
                <table class="table qb-table cat-table cat-table--live">
                    <thead><tr><th scope="col">ชุดสอบ</th><th scope="col">ปิดสอบ</th><th scope="col" class="center">ผู้มีสิทธิ์</th><th scope="col" class="center">กำลังทำ</th><th scope="col">ส่งแล้ว</th></tr></thead>
                    <tbody id="tkRows"><tr><td colspan="5"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
                </table>
            </div>
        </section>

        <?php if ($canTrack): ?>
        <?php /* ---------- นิสิตต่ำกว่าเกณฑ์ ---------- */ ?>
        <section id="panelRisk" role="tabpanel" aria-labelledby="tabRisk" class="as-panel" hidden>
            <div id="tkRisk" data-results="<?= $canStudentResults ? '1' : '0' ?>">
            <div class="lg-focus" id="tkRiskCourse" role="status" hidden>
                <span class="lg-focus__icon" aria-hidden="true"><?= ui_icon('book', 20) ?></span>
                <span class="lg-focus__text"><small>กำลังดูเฉพาะรายวิชา</small><b id="tkRiskCourseName"></b><span id="tkRiskCourseFound"></span><small>นิสิตบางคนอาจต่ำกว่าเกณฑ์วิชาอื่นด้วย กด "ดูทุกรายวิชา" เพื่อดูให้ครบ</small></span>
                <button class="btn btn--sm lg-focus__all" type="button" id="tkRiskAll">ดูทุกรายวิชา</button>
            </div>
            <p class="tk-shown" id="tkRiskShown" aria-live="polite"></p>
            <div class="table-wrap">
                <table class="table qb-table cat-table cat-table--risk">
                    <thead><tr><th scope="col">นิสิต</th><th scope="col">หลักสูตร</th><th scope="col" class="center">ชั้นปี</th><th scope="col">วิชาที่ต่ำกว่าเกณฑ์</th><?php if ($canStudentResults): ?><th scope="col" class="tk-col-more"><span class="sr-only">ผลสอบรายชุด</span></th><?php endif; ?></tr></thead>
                    <tbody id="tkRiskRows"><tr><td colspan="<?= $canStudentResults ? 5 : 4 ?>"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
                </table>
            </div>
            <div class="ex-foot tk-pagefoot" id="tkRiskFoot" hidden><span id="tkRiskRange" aria-live="polite"></span><nav class="pager" id="tkRiskPager" aria-label="เลือกหน้ารายชื่อนิสิต"></nav></div>
            <p class="tk-foot muted">นับจากครั้งที่ได้คะแนนสูงสุดของแต่ละชุดสอบ เทียบกับเกณฑ์ผ่านของรายวิชา · <?= $canStudentResults ? 'กดแถวเพื่อดูผลรายชุดสอบของนิสิต (อ่านอย่างเดียว ระบบบันทึกการเปิดดูทุกครั้ง)' : 'ไม่แสดงคะแนนรายบุคคล' ?></p>
            </div>
        </section>
        <?php endif; ?>
    </section>
</div>

<?php /* ---------- ภาพรวมรายชุดสอบ ---------- */ ?>
<div class="modal" id="tkExamModal" role="dialog" aria-modal="true" aria-labelledby="tkExTitle">
    <div class="modal__box tk-ex">
        <div class="modal__head">
            <div class="grow">
                <h2 id="tkExTitle">ภาพรวมชุดสอบ</h2>
                <p class="muted" id="tkExSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="tk-ex__body">
            <section class="tk-ex__sec" aria-labelledby="tkExResTitle">
                <h3 id="tkExResTitle"><?= ui_icon('chart', 20) ?> ผลการสอบ</h3>
                <dl class="tk-ex__grid" id="tkExResult"></dl>
                <div class="tk-ex__pass" id="tkExPass"></div>
            </section>
            <section class="tk-ex__sec" aria-labelledby="tkExQTitle">
                <h3 id="tkExQTitle"><?= ui_icon('file', 20) ?> คุณภาพข้อสอบ</h3>
                <div id="tkExQuality" aria-live="polite"></div>
            </section>
            <p class="tk-ex__note muted">แสดงเฉพาะภาพรวม ไม่แสดงคำตอบ คะแนนรายบุคคล หรือเนื้อหาข้อสอบ</p>
        </div>
        <div class="modal__foot">
            <span class="grow"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
            <?php if ($canTrack): ?>
                <button class="btn btn--primary" type="button" id="tkExRisk" hidden>ดูนิสิตต่ำกว่าเกณฑ์ของวิชานี้</button>
            <?php endif; ?>
        </div>
    </div>
</div>
<?php /* ---------- หน้าต่างส่งออก ---------- */ ?>
<div class="modal" id="tkExport" role="dialog" aria-modal="true" aria-labelledby="tkXTitle">
    <form class="modal__box sr-export" id="tkXForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="tkXTitle">ส่งออกรายงาน</h2>
                <p class="muted" id="tkXSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <fieldset class="sr-export__set">
            <legend>รูปแบบไฟล์</legend>
            <div class="sr-export__formats">
                <label class="sr-export__format"><input type="radio" name="format" value="excel" checked><span><b>Excel</b><small>ไฟล์ .csv เปิดด้วย Excel ได้ทันที</small></span></label>
                <label class="sr-export__format"><input type="radio" name="format" value="pdf"><span><b>PDF</b><small>เปิดหน้าต่างพิมพ์ แล้วเลือก "บันทึกเป็น PDF"</small></span></label>
            </div>
        </fieldset>
        <div class="sr-export__dyn" id="tkXBody"></div>
        <label class="sr-export__opt sr-export__meta"><input type="checkbox" name="meta" checked> ใส่ชื่อรายงาน เงื่อนไข วันที่ออก และชื่อผู้ออกรายงาน</label>
        <p class="sr-export__count" id="tkXCount" aria-live="polite"></p>
        <div class="modal__foot">
            <span class="grow"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="tkXGo">ส่งออก</button>
        </div>
    </form>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
