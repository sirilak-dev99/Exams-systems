<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ติดตามผลการสอบ';
$pageTitle   = 'ติดตามผลการสอบ';
$pageScripts = ['/js/pages/tracking.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="rh tk" id="tracking" data-user-name="<?= Security::escape((string)($authUser['display_name'] ?? '')) ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-labelledby="tkTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="dash-hero__icon" aria-hidden="true"><svg width="64" height="64" viewBox="0 0 24 24"><rect x="3" y="12" width="4" height="9" rx="1" fill="currentColor"/><rect x="10" y="6" width="4" height="15" rx="1" fill="currentColor"/><rect x="17" y="9" width="4" height="12" rx="1" fill="currentColor"/></svg></span>
        <div class="greet__text">
            <h1 id="tkTitle">ติดตามผลการสอบ</h1>
            <p><?= Security::hasPermission('student.track') ? 'ภาพรวมการสอบของทุกรายวิชา และรายชื่อนิสิตที่ต้องติดตาม · ไม่แสดงคะแนนรายบุคคล' : 'ภาพรวมการสอบของทุกรายวิชา ไม่แสดงรายชื่อหรือคะแนนของนิสิต' ?></p>
        </div>
    </section>

    <div class="alert alert--danger" id="tkError" role="alert" hidden><b></b></div>

    <?php /* ---------- สรุป ---------- */ ?>
    <section aria-label="สรุปชุดสอบ">
        <ul class="cs-tiles tk-tiles">
            <li class="cs-tile cs-tile--blue"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('file', 18) ?></span><span class="cs-tile__label">ชุดสอบทั้งหมด</span></span><b id="tkAll">—</b><span class="cs-tile__sub" id="tkAllSub">กำลังโหลด</span></li>
            <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('play', 18) ?></span><span class="cs-tile__label">อยู่ในช่วงเปิดสอบ</span></span><b id="tkOpen">—</b><span class="cs-tile__sub">ชุดสอบที่เข้าสอบได้ตอนนี้</span></li>
            <li class="cs-tile cs-tile--sun"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('users', 18) ?></span><span class="cs-tile__label">กำลังทำข้อสอบ</span></span><b id="tkActive">—</b><span class="cs-tile__sub">คนที่กำลังสอบอยู่ตอนนี้</span></li>
            <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('check', 18) ?></span><span class="cs-tile__label">ปิดสอบแล้ว</span></span><b id="tkClosed">—</b><span class="cs-tile__sub">ชุดสอบที่สอบเสร็จแล้ว</span></li>
        </ul>
    </section>

    <?php /* ---------- ชุดสอบที่เปิดอยู่ ---------- */ ?>
    <section class="card card--flush tk-card" aria-labelledby="tkListTitle">
        <div class="card__head ex-head">
            <h2 id="tkListTitle"><?= ui_icon('clip', 24) ?> ชุดสอบที่อยู่ในช่วงเปิดสอบ</h2>
            <div class="tk-asof">
                <span class="muted" id="tkAsOf" aria-live="polite"></span>
                <button class="icon-btn tk-asof__btn" type="button" id="tkReload" aria-label="อัปเดตข้อมูล" title="อัปเดตข้อมูล" disabled><?= ui_icon('refresh', 18) ?></button>
            </div>
        </div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead><tr><th scope="col">ชุดสอบ</th><th scope="col">ปิดสอบ</th><th scope="col" class="center">ผู้มีสิทธิ์</th><th scope="col" class="center">กำลังทำ</th><th scope="col">ส่งแล้ว</th></tr></thead>
                <tbody id="tkRows"><tr><td colspan="5"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
            </table>
        </div>
    </section>

    <?php /* ---------- ผลคะแนน ---------- */ ?>
    <section class="card card--flush tk-card" aria-labelledby="tkScoreTitle">
        <div class="card__head ex-head tk-score-head">
            <h2 class="tk-title" id="tkScoreTitle"><?= ui_icon('chart', 22) ?> สรุปผลคะแนน</h2>
            <div class="tk-tools">
                <label class="tk-term"><span class="sr-only">ภาคการศึกษา</span><select class="select" id="tkTerm" disabled><option value="">ทุกภาคการศึกษา</option></select></label>
                <label class="tk-term"><span class="sr-only">รายวิชา</span><select class="select" id="tkCourse" disabled><option value="">ทุกรายวิชา</option></select></label>
                <label class="tk-term"><span class="sr-only">การสอบ</span><select class="select" id="tkAttempt"><option value="all">สอบครั้งแรกและสอบซ่อม</option><option value="first">เฉพาะสอบครั้งแรก</option><option value="retake">เฉพาะสอบซ่อม (ลงเรียนซ้ำ)</option></select></label>
                <button class="btn btn--secondary" type="button" id="tkScoreExport" aria-haspopup="dialog" disabled><?= ui_icon('upload', 18) ?> ส่งออก</button>
            </div>
        </div>
        <div class="tk-score-sum" id="tkScoreSum" hidden>
            <div><small>ชุดสอบที่มีผลสอบ</small><b id="tkSumExams">—</b></div>
            <div><small>ส่งคำตอบแล้ว</small><b id="tkSumSent">—</b></div>
            <div><small>ผ่านเกณฑ์ (จากที่ตรวจแล้ว)</small><b id="tkSumPass">—</b><small class="tk-sum-note" id="tkSumPassNote" hidden></small></div>
            <div><small>ไม่ผ่านเกณฑ์ แยกตามชั้นปี</small><b id="tkSumYear" class="tk-years">—</b></div>
        </div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead><tr><th scope="col">ชุดสอบ</th><th scope="col" class="center">ผู้มีสิทธิ์</th><th scope="col" class="center">ส่งแล้ว</th><th scope="col" class="center">คะแนนเฉลี่ย</th><th scope="col">ผ่าน / ไม่ผ่านเกณฑ์</th></tr></thead>
                <tbody id="tkScoreRows"><tr><td colspan="5"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
            </table>
        </div>
        <div class="ex-foot tk-pagefoot" id="tkScoreFoot" hidden><span id="tkScoreRange" aria-live="polite"></span><nav class="pager" id="tkScorePager" aria-label="เลือกหน้าสรุปผลคะแนน"></nav></div>
        <p class="tk-foot muted">ผู้ที่ยังรอตรวจข้อเขียนจะถูกนับจากคะแนนที่ตรวจแล้วเท่านั้น ตัวเลขอาจเปลี่ยนเมื่ออาจารย์ตรวจเสร็จ</p>
    </section>

    <?php if (Security::hasPermission('student.track')): ?>
    <?php $canStudentResults = Security::hasAnyRole(['academic_staff']) && !Security::hasAnyRole(['admin', 'super_admin']); ?>
    <?php /* ---------- นิสิตต่ำกว่าเกณฑ์ ---------- */ ?>
    <section class="card card--flush tk-card" aria-labelledby="tkRiskTitle" id="tkRisk" data-results="<?= $canStudentResults ? '1' : '0' ?>">
        <div class="card__head ex-head tk-score-head">
            <h2 class="tk-title" id="tkRiskTitle"><?= ui_icon('users', 22) ?> นิสิตที่ผลสอบต่ำกว่าเกณฑ์ <span class="badge" id="tkRiskCount" hidden></span></h2>
            <button class="btn btn--secondary" type="button" id="tkRiskExport" aria-haspopup="dialog" disabled><?= ui_icon('upload', 18) ?> ส่งออก</button>
        </div>
        <div class="tk-filters" role="group" aria-label="กรองรายชื่อนิสิต">
            <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="tkRiskSearch" placeholder="ค้นหารหัส ชื่อ หรือรหัสวิชา" autocomplete="off"></label>
            <label class="tk-filter"><span>ชั้นปี</span><select class="select" id="tkRiskYear"><option value="">ทุกชั้นปี</option></select></label>
            <label class="tk-filter"><span>หลักสูตร</span><select class="select" id="tkRiskProgram"><option value="">ทุกหลักสูตร</option></select></label>
            <label class="tk-filter"><span>เรียงตาม</span><select class="select" id="tkRiskSort"><option value="count">ต่ำกว่าเกณฑ์หลายวิชาก่อน</option><option value="code">รหัสนิสิต</option><option value="year">ชั้นปี</option></select></label>
            <span class="muted tk-filters__shown" id="tkRiskShown" aria-live="polite"></span>
        </div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead><tr><th scope="col">นิสิต</th><th scope="col">หลักสูตร</th><th scope="col" class="center">ชั้นปี</th><th scope="col">วิชาที่ต่ำกว่าเกณฑ์</th><?php if ($canStudentResults): ?><th scope="col" class="tk-col-more"><span class="sr-only">ผลสอบรายชุด</span></th><?php endif; ?></tr></thead>
                <tbody id="tkRiskRows"><tr><td colspan="<?= $canStudentResults ? 5 : 4 ?>"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
            </table>
        </div>
        <div class="ex-foot tk-pagefoot" id="tkRiskFoot" hidden><span id="tkRiskRange" aria-live="polite"></span><nav class="pager" id="tkRiskPager" aria-label="เลือกหน้ารายชื่อนิสิต"></nav></div>
        <p class="tk-foot muted">นับจากครั้งที่ได้คะแนนสูงสุดของแต่ละชุดสอบ เทียบกับเกณฑ์ผ่านของรายวิชา · <?= $canStudentResults ? 'กดแถวเพื่อดูผลรายชุดสอบของนิสิต (อ่านอย่างเดียว ระบบบันทึกการเปิดดูทุกครั้ง)' : 'ไม่แสดงคะแนนรายบุคคล' ?></p>
    </section>
    <?php endif; ?>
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
            <?php if (Security::hasPermission('student.track')): ?>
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
