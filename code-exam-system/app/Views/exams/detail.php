<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ชุดสอบ';
$pageTitle   = 'รายละเอียดชุดสอบ';
$pageScripts = ['/js/pages/exam-detail.js', '/js/pages/exam-codes.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อมูล ----------
$examId = (int)($_GET['exam'] ?? 0);
$bloomLevels = [
    'remember'   => 'จำ',
    'understand' => 'เข้าใจ',
    'apply'      => 'นำไปใช้',
    'analyze'    => 'วิเคราะห์',
    'evaluate'   => 'ประเมินค่า',
    'create'     => 'สร้างสรรค์',
];
$kpis = [
    ['questions', 'edStatQ',      'bank',  'จำนวนข้อสอบ',   ''],
    ['questions', 'edStatScore',  'check', 'คะแนนเต็ม',     'edStatPass'],
    ['overview',  'edStatTime',   'calendar', 'ระยะเวลาสอบ', ''],
    ['people',    'edStatPeople', 'users', 'ผู้มีสิทธิ์สอบ', ''],
];
$tabs = [
    'overview'  => ['ภาพรวม', 'home'],
    'questions' => ['ข้อสอบ', 'bank'],
    'people'    => ['ผู้มีสิทธิ์สอบ', 'users'],
    'special'   => ['สอบซ่อมและสิทธิ์พิเศษ', 'file-plus'],
    'codes'     => ['รหัสเข้าสอบ', 'lock'],
];
?>
<div class="ed cv--teacher" id="examDetail" data-exam="<?= $examId ?>" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>" data-user-name="<?= Security::escape((string)($authUser['display_name'] ?? '')) ?>" data-bloom='<?= Security::escape(json_encode($bloomLevels, JSON_UNESCAPED_UNICODE)) ?>'>
    <?php /* ---------- เส้นทาง ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/exams">← ชุดสอบ</a> › <span id="edCrumb">รายละเอียดชุดสอบ</span></nav>

    <div class="alert alert--danger" id="edError" role="alert" hidden><b></b></div>
    <div class="alert alert--warning" id="edAnnounce" role="status" hidden><?= ui_icon('bell', 22) ?><div><b>หมดเวลาสอบแล้ว แต่นิสิตยังไม่เห็นผลสอบ</b><span>ชุดสอบนี้ตั้งให้แสดงผลเมื่ออาจารย์ประกาศผล กด "ปิดการสอบ" เมื่อพร้อมประกาศผล นิสิตจะเห็นคะแนนทันทีที่ปิด</span></div></div>

    <div id="edBody" hidden>
        <?php /* ---------- แบนเนอร์ ---------- */ ?>
        <header class="home-head cv-hero ed-banner">
            <div class="cv-hero__top">
                <div class="home-head__text">
                    <h1 id="edTitle"></h1>
                    <p class="home-head__date"><span class="badge" id="edStatus"></span> <span id="edMeta"></span></p>
                </div>
                <div class="qbk-actions">
                    <button class="btn slc-head__btn" type="button" id="edPrimary" hidden></button>
                    <a class="btn slc-head__btn" id="edProctor" href="#" hidden><?= ui_icon('users', 18) ?> คุมสอบ</a>
                    <a class="btn slc-head__btn" id="edReport" href="#" hidden><?= ui_icon('chart', 18) ?> ดูผลสอบ</a>
                    <a class="btn qbk-ghost" id="edMakeup" href="#" hidden><?= ui_icon('file-plus', 18) ?> สร้างรอบสอบซ่อม</a>
                    <a class="btn qbk-ghost" id="edEdit" href="#" hidden><?= ui_icon('pencil', 18) ?> แก้ไข</a>
                    <a class="btn qbk-ghost" id="edCopy" href="#"><?= ui_icon('copy', 18) ?> คัดลอก</a>
                </div>
            </div>
            <ul class="home-kpis" aria-label="สรุปชุดสอบ">
                <?php foreach ($kpis as [$goto, $id, $icon, $label, $labelId]): ?>
                    <li><a href="#<?= $goto ?>" data-goto="<?= $goto ?>">
                        <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                        <span class="home-kpi__text"><b id="<?= $id ?>">—</b><span<?= $labelId ? ' id="' . $labelId . '"' : '' ?>><?= Security::escape($label) ?></span></span>
                    </a></li>
                <?php endforeach; ?>
            </ul>
        </header>

        <?php /* ---------- แท็บ ---------- */ ?>
        <div class="card card--flush pg-sheet cv-sheet ed-sheet">
            <div class="cv-tabbar cv-tabbar--line">
                <div class="cv-tabs" role="tablist" aria-label="ข้อมูลชุดสอบ" id="edTabs">
                    <?php foreach ($tabs as $key => [$label, $icon]): ?>
                        <button type="button" role="tab" id="edTab-<?= $key ?>" aria-controls="edPanel-<?= $key ?>" aria-selected="false" tabindex="-1" data-tab="<?= $key ?>"><?= ui_icon($icon, 18) ?><span><?= Security::escape($label) ?></span></button>
                    <?php endforeach; ?>
                </div>
            </div>

            <section class="ed-tab" role="tabpanel" id="edPanel-overview" aria-labelledby="edTab-overview" hidden>
                <?php /* ---------- รายวิชาและเงื่อนไข ---------- */ ?>
                <div class="ed-two">
                    <section class="ed-panel" aria-labelledby="edInfoTitle">
                        <h2 id="edInfoTitle">รายวิชา กลุ่มเรียน และเวลา</h2>
                        <dl class="ed-facts" id="edFacts"></dl>
                    </section>
                    <section class="ed-panel" aria-labelledby="edRuleTitle">
                        <h2 id="edRuleTitle">เงื่อนไขการสอบ</h2>
                        <dl class="ed-rules" id="edRules"></dl>
                    </section>
                </div>
            </section>

            <section class="ed-tab" role="tabpanel" id="edPanel-questions" aria-labelledby="edTab-questions" hidden>
                <?php /* ---------- รายการข้อสอบ ---------- */ ?>
                <section class="ed-panel ed-panel--flush" aria-labelledby="edQTitle">
                    <div class="ed-panel__head">
                        <div>
                            <h2 id="edQTitle">รายการข้อสอบในชุด</h2>
                            <p id="edQSub"></p>
                        </div>
                        <button class="btn btn--secondary" type="button" id="edPrint"><?= ui_icon('file', 18) ?> พิมพ์ชุดข้อสอบ</button>
                    </div>
                    <div class="table-wrap">
                        <table class="table ed-table">
                            <thead><tr><th scope="col">ข้อ</th><th scope="col">รหัส</th><th scope="col">คำถาม</th><th scope="col">บท</th><th scope="col">ระดับ</th><th scope="col" class="center">คะแนน</th></tr></thead>
                            <tbody id="edQuestions"></tbody>
                        </table>
                    </div>
                    <div class="ex-foot">
                        <span id="edQCount" aria-live="polite"></span>
                        <nav class="pager" id="edPager" aria-label="เลือกหน้า"></nav>
                    </div>
                </section>

                <?php /* ---------- ตารางบท × Bloom ---------- */ ?>
                <section class="ed-panel ed-panel--flush" aria-labelledby="edBloomTitle">
                    <div class="ed-panel__head">
                        <div>
                            <h2 id="edBloomTitle">จำนวนข้อตามบทและระดับ Bloom</h2>
                            <p id="edBloomSub">นับจากข้อสอบที่อยู่ในชุดนี้</p>
                        </div>
                    </div>
                    <div class="table-wrap">
                        <table class="table ed-table ed-bloom">
                            <thead><tr><th scope="col">บท</th><?php foreach ($bloomLevels as $label): ?><th scope="col" class="center"><?= Security::escape($label) ?></th><?php endforeach; ?><th scope="col" class="center">รวม</th></tr></thead>
                            <tbody id="edBloom"></tbody>
                        </table>
                    </div>
                </section>
            </section>

            <section class="ed-tab" role="tabpanel" id="edPanel-people" aria-labelledby="edTab-people" hidden>
                <?php /* ---------- ผู้มีสิทธิ์สอบ ---------- */ ?>
                <section class="ed-panel ed-panel--flush" id="elPanel" aria-labelledby="elTitle" hidden>
                    <div class="ed-panel__head">
                        <div>
                            <h2 id="elTitle">รายชื่อผู้มีสิทธิ์สอบ</h2>
                            <p id="elSub"></p>
                        </div>
                        <div class="el-tools">
                            <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="elSearch" placeholder="ค้นหารหัสหรือชื่อ" autocomplete="off"></label>
                            <button class="btn btn--primary" type="button" id="elAddAll" hidden></button>
                        </div>
                    </div>
                    <div class="el-filter" role="radiogroup" aria-label="กรองตามสถานะ" id="elFilter"></div>
                    <div class="table-wrap">
                        <table class="table ed-table">
                            <thead><tr><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-นามสกุล</th><th scope="col">กลุ่ม</th><th scope="col">สถานะ</th><th scope="col" class="center">จัดการ</th></tr></thead>
                            <tbody id="elRows" aria-live="polite"></tbody>
                        </table>
                    </div>
                </section>
            </section>

            <section class="ed-tab" role="tabpanel" id="edPanel-special" aria-labelledby="edTab-special" hidden>
                <?php /* ---------- สิทธิ์สอบพิเศษ ---------- */ ?>
                <section class="ed-panel" id="edMuPanel" aria-labelledby="edMuTitle" hidden>
                    <div class="iq-row-head"><h2 id="edMuTitle">คำร้องขอสอบซ่อม</h2><span class="muted" id="edMuSub"></span></div>
                    <div class="mu-review" id="edMuList" aria-live="polite"></div>
                </section>

                <section class="ed-panel ed-panel--flush" aria-labelledby="edGrantTitle">
                    <div class="ed-panel__head">
                        <div>
                            <h2 id="edGrantTitle">สิทธิ์สอบพิเศษ</h2>
                            <p id="edGrantSub"></p>
                        </div>
                        <button class="btn btn--secondary" type="button" id="edGrantNew">+ ให้สิทธิ์สอบพิเศษ</button>
                    </div>
                    <div class="table-wrap">
                        <table class="table ed-table">
                            <thead><tr><th scope="col">นิสิต</th><th scope="col">ประเภทสิทธิ์</th><th scope="col">ช่วงเวลาสอบ</th><th scope="col">สอบได้</th><th scope="col">เหตุผล · วันที่อนุมัติ</th><th scope="col" class="center">จัดการ</th></tr></thead>
                            <tbody id="edGrants"></tbody>
                        </table>
                    </div>
                </section>
            </section>

            <section class="ed-tab" role="tabpanel" id="edPanel-codes" aria-labelledby="edTab-codes" hidden>
                <?php /* ---------- รหัสเข้าสอบ ---------- */ ?>
                <section class="ed-panel ec" id="ecPanel" aria-labelledby="ecTitle" hidden>
                    <div class="ec-head">
                        <div>
                            <h2 id="ecTitle">รหัสเข้าสอบ</h2>
                            <p class="muted" id="ecSub">นิสิตต้องกรอกรหัส 5 ตัวนี้ก่อนเริ่มทำข้อสอบ · สร้างรหัสใหม่จะยกเลิกรหัสเดิมของกลุ่มเดียวกันทันที</p>
                        </div>
                        <form class="ec-form" id="ecForm" novalidate>
                            <div class="field">
                                <label for="ecSection">ใช้กับ</label>
                                <select class="select" id="ecSection"><option value="">ทุกกลุ่มเรียน</option></select>
                            </div>
                            <div class="field">
                                <label for="ecTtl">อายุรหัส (นาที)</label>
                                <input class="input" type="number" id="ecTtl" min="1" max="600" step="1" inputmode="numeric" aria-describedby="ecTtlError">
                                <small class="field__error" id="ecTtlError" hidden></small>
                            </div>
                            <button class="btn btn--primary" type="submit" id="ecNew">สร้างรหัสใหม่</button>
                        </form>
                    </div>
                    <div class="alert alert--danger" id="ecError" role="alert" hidden><b></b></div>
                    <div class="ec-active" id="ecActive" aria-live="polite"></div>
                    <details class="ec-history">
                        <summary id="ecHistTitle">ประวัติรหัสเข้าสอบ</summary>
                        <div class="table-wrap">
                            <table class="table">
                                <thead><tr><th scope="col">รหัส</th><th scope="col">กลุ่ม</th><th scope="col">ใช้ได้</th><th scope="col">สถานะ</th></tr></thead>
                                <tbody id="ecHistory"></tbody>
                            </table>
                        </div>
                    </details>
                </section>
            </section>
        </div>
    </div>
</div>

<?php /* ---------- ให้สิทธิ์สอบพิเศษ ---------- */ ?>
<div class="modal" id="edMuModal" role="dialog" aria-modal="true" aria-labelledby="edMuModalTitle">
    <form class="modal__box" id="edMuForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="edMuModalTitle">พิจารณาคำร้อง</h2>
                <p class="muted" id="edMuWho"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="edMuError" role="alert" hidden><b></b></div>
        <div id="edMuWindow">
            <p class="muted">กำหนดช่วงเวลาสอบซ่อมให้นิสิตคนนี้ ระบบให้สิทธิ์สอบซ่อม 1 ครั้ง</p>
            <div class="form-grid form-grid--2">
                <div class="field"><label class="field__label" for="muOpen">เปิดให้สอบ<span class="req">*</span></label><input class="input" type="datetime-local" id="muOpen" aria-describedby="muOpenError"><span class="field__error" id="muOpenError" hidden></span></div>
                <div class="field"><label class="field__label" for="muClose">ปิดรับคำตอบ<span class="req">*</span></label><input class="input" type="datetime-local" id="muClose" aria-describedby="muCloseError"><span class="field__error" id="muCloseError" hidden></span></div>
            </div>
            <fieldset class="eb-field" id="muCapField">
            <legend class="field__label">คะแนนสอบซ่อมที่ได้สูงสุด</legend>
            <div class="qf-chips" aria-describedby="muCapHint">
                <label class="qf-chip"><input type="radio" name="muCap" value="full" checked><span>ตามที่ทำได้จริง</span></label>
                <label class="qf-chip"><input type="radio" name="muCap" value="half"><span>ไม่เกินครึ่งของคะแนนเต็ม</span></label>
                <label class="qf-chip"><input type="radio" name="muCap" value="pass_threshold"><span>ไม่เกินเกณฑ์ผ่าน</span></label>
            </div>
            <p class="qf-hint" id="muCapHint" aria-live="polite"></p>
        </fieldset>
        </div>
        <div class="field">
            <label class="field__label" for="muNote" id="muNoteLabel">หมายเหตุถึงนิสิต</label>
            <input class="input" id="muNote" maxlength="255" aria-describedby="muNoteError">
            <span class="field__error" id="muNoteError" hidden></span>
        </div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="muSave">อนุมัติ</button>
        </div>
    </form>
</div>

<div class="modal" id="edGrantModal" role="dialog" aria-modal="true" aria-labelledby="edGrantModalTitle">
    <form class="modal__box" id="edGrantForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="edGrantModalTitle">ให้สิทธิ์สอบพิเศษ</h2>
                <p class="muted">ให้สิทธิ์สอบซ่อม สอบช้า หรือย้อนหลังเป็นรายคน พร้อมเหตุผล</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="edGrantError" role="alert" hidden><b></b></div>
        <div class="field">
            <label class="field__label" for="gStudent">นิสิต<span class="req">*</span></label>
            <select class="select" id="gStudent" aria-describedby="gStudentError"></select>
            <span class="field__error" id="gStudentError" hidden></span>
        </div>
        <fieldset class="eb-field">
            <legend class="field__label">ประเภทสิทธิ์</legend>
            <div class="qf-chips">
                <label class="qf-chip"><input type="radio" name="gType" value="make_up" checked><span>สอบซ่อม</span></label>
                <label class="qf-chip"><input type="radio" name="gType" value="late"><span>สอบช้า</span></label>
                <label class="qf-chip"><input type="radio" name="gType" value="legacy"><span>สอบย้อนหลัง</span></label>
            </div>
        </fieldset>
        <fieldset class="eb-field" id="gCapField">
            <legend class="field__label">คะแนนสอบซ่อมที่ได้สูงสุด</legend>
            <div class="qf-chips" aria-describedby="gCapHint">
                <label class="qf-chip"><input type="radio" name="gCap" value="full" checked><span>ตามที่ทำได้จริง</span></label>
                <label class="qf-chip"><input type="radio" name="gCap" value="half"><span>ไม่เกินครึ่งของคะแนนเต็ม</span></label>
                <label class="qf-chip"><input type="radio" name="gCap" value="pass_threshold"><span>ไม่เกินเกณฑ์ผ่าน</span></label>
            </div>
            <p class="qf-hint" id="gCapHint" aria-live="polite"></p>
        </fieldset>
        <div class="form-grid">
            <div class="field"><label class="field__label" for="gOpen">เปิดให้สอบ</label><input class="input" type="datetime-local" id="gOpen" aria-describedby="gOpenError"><span class="field__error" id="gOpenError" hidden></span></div>
            <div class="field"><label class="field__label" for="gClose">ปิดรับคำตอบ</label><input class="input" type="datetime-local" id="gClose" aria-describedby="gCloseError"><span class="field__error" id="gCloseError" hidden></span></div>
            <div class="field"><label class="field__label" for="gAttempts">สอบได้</label><select class="select" id="gAttempts"><option value="1">1 ครั้ง</option><option value="2">2 ครั้ง</option><option value="3">3 ครั้ง</option></select></div>
            <div class="field"><label class="field__label" for="gGrace">ผ่อนผันหลังหมดเวลา</label><select class="select" id="gGrace"><option value="">ตามชุดสอบ</option><option value="0">0 นาที</option><option value="5">5 นาที</option><option value="10">10 นาที</option></select></div>
        </div>
        <div class="field">
            <label class="field__label" for="gReason">เหตุผล<span class="req">*</span></label>
            <input class="input" id="gReason" maxlength="255" placeholder="เช่น ป่วย มีใบรับรองแพทย์" aria-describedby="gReasonError">
            <span class="field__error" id="gReasonError" hidden></span>
        </div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit">ให้สิทธิ์</button>
        </div>
    </form>
</div>

<?php /* ---------- ดูข้อสอบ ---------- */ ?>
<div class="modal" id="edQModal" role="dialog" aria-modal="true" aria-labelledby="edQModalTitle">
    <div class="modal__box">
        <div class="modal__head">
            <div class="grow">
                <h2 id="edQModalTitle">ข้อสอบ</h2>
                <p class="muted" id="edQModalSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div id="edQModalBody" aria-live="polite"></div>
        <div class="modal__foot"><button class="btn btn--ghost" type="button" data-modal-close>ปิด</button></div>
    </div>
</div>
<?php /* ---------- พิมพ์ชุดข้อสอบ ---------- */ ?>
<div class="modal" id="edPrintModal" role="dialog" aria-modal="true" aria-labelledby="edPrintTitle">
    <form class="modal__box modal__box--sm" id="edPrintForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="edPrintTitle">พิมพ์ชุดข้อสอบ</h2>
                <p class="muted">พิมพ์เฉพาะกระดาษข้อสอบ ไม่รวมหน้าจอระบบ</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="edPrintError" role="alert" hidden><b></b></div>
        <fieldset class="pp-choices">
            <legend class="field__label">เลือกฉบับ</legend>
            <label class="pp-choice">
                <input type="radio" name="ppKind" value="student" checked>
                <span><b>ฉบับนิสิต</b><small>ไม่มีเฉลย มีช่องกรอกชื่อและรหัสนิสิต ใช้แจกในห้องสอบ</small></span>
            </label>
            <label class="pp-choice">
                <input type="radio" name="ppKind" value="key">
                <span><b>ฉบับเฉลย สำหรับอาจารย์</b><small>ทำเครื่องหมายคำตอบที่ถูกในแต่ละข้อ พร้อมคำอธิบาย และตารางเฉลยแยกหน้าท้ายเล่ม</small></span>
            </label>
        </fieldset>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="edPrintGo"><?= ui_icon('file', 18) ?> พิมพ์</button>
        </div>
    </form>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
