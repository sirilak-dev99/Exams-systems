<?php
// ---------- หน้าจัดชุดสอบ ----------
if (str_ends_with((string)parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/exams/create')) {
    require __DIR__ . '/builder.php';
    return;
}

// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'จัดการชุดสอบ';
$pageScripts = ['/js/pages/exams.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อความ ----------
$kindLabels = [
    'quiz'     => 'สอบย่อย (Quiz)',
    'midterm'  => 'สอบกลางภาค',
    'final'    => 'สอบปลายภาค',
    'pre_post' => 'สอบก่อน / หลังเรียน',
];
$modeLabels = [
    'fixed'     => ['กำหนดข้อสอบเอง', 'เลือกข้อสอบจากคลังทีละข้อ'],
    'blueprint' => ['สุ่มตามสัดส่วน', 'สุ่มจากคลังตาม Blueprint ที่กำหนด'],
];
$statusFilters = [
    'live'      => 'กำลังสอบ',
    'published' => 'เผยแพร่',
    'draft'     => 'ฉบับร่าง',
    'closed'    => 'ปิดการสอบ',
    'archived'  => 'เก็บถาวร',
];
$showAnswerLabels = [
    'never'          => 'ไม่แสดงเฉลย',
    'after_submit'   => 'หลังส่งข้อสอบ',
    'after_close'    => 'หลังปิดการสอบ',
    'after_announce' => 'หลังประกาศผล',
];
$filters = [
    ['exCourse', 'school',   'รายวิชา',      []],
    ['exTerm',   'calendar', 'ภาคการศึกษา',  []],
    ['exKind',   'list',     'ประเภทการสอบ', ['quiz' => 'Quiz เก็บคะแนน', 'midterm' => 'กลางภาค', 'final' => 'ปลายภาค', 'pre_post' => 'Pre/Post-test']],
    ['exStatus', 'tag',      'สถานะ',        $statusFilters],
];
$stats = [
    ['all',       'file',   'ชุดสอบทั้งหมด', ''],
    ['draft',     'pencil', 'ฉบับร่าง',      ''],
    ['published', 'check',  'เผยแพร่',       'qb-stat--ok'],
    ['closed',    'lock',   'ปิดการสอบ',     ''],
];
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero" aria-label="จัดการชุดสอบ">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#CDB9F0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#D8C8F4"/></svg>
    <span class="dash-hero__icon"><svg width="72" height="72" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 2.5h6a1 1 0 0 1 1 1V5h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2V3.5a1 1 0 0 1 1-1z" fill="currentColor"/><path d="m8 13.5 3 3 5-6" stroke="#FFFFFF" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
    <div class="greet__text">
        <h1>จัดการชุดสอบ</h1>
        <p>สร้าง กำหนดเวลา และติดตามการสอบในรายวิชาที่รับผิดชอบ</p>
    </div>
    <div class="hub-hero__actions">
        <a class="btn btn--primary" id="examNewBtn" href="<?= Security::escape($appUrl) ?>/exams/create">+ สร้างชุดสอบ</a>
        <button class="btn btn--secondary" type="button" id="examCopyBtn"><?= ui_icon('copy', 20) ?> คัดลอกจากชุดสอบเดิม</button>
    </div>
</section>

<?php /* ---------- ตัวกรอง ---------- */ ?>
<section class="card qb-filters" aria-label="ตัวกรองชุดสอบ">
    <?php foreach ($filters as [$id, $icon, $label, $options]): ?>
        <label class="qb-filter" for="<?= $id ?>">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon($icon, 22) ?></span>
            <span class="qb-filter__text">
                <b><?= Security::escape($label) ?></b>
                <select id="<?= $id ?>">
                    <option value="">ทั้งหมด</option>
                    <?php foreach ($options as $value => $text): ?>
                        <option value="<?= Security::escape($value) ?>"><?= Security::escape($text) ?></option>
                    <?php endforeach; ?>
                </select>
            </span>
        </label>
    <?php endforeach; ?>
    <label class="qb-search">
        <?= ui_icon('search', 20) ?>
        <span class="sr-only">ค้นหาชุดสอบ</span>
        <input type="search" id="exSearch" placeholder="ค้นหาชื่อชุดสอบ" autocomplete="off">
    </label>
</section>

<?php /* ---------- สรุป ---------- */ ?>
<section class="card qb-stats" aria-label="สรุปจำนวนชุดสอบ">
    <?php foreach ($stats as [$key, $icon, $label, $mod]): ?>
        <div class="qb-stat <?= $mod ?>">
            <span class="qb-stat__icon" aria-hidden="true"><?= ui_icon($icon, 24) ?></span>
            <span><small><?= Security::escape($label) ?></small><b><span data-stat="<?= $key ?>">—</span> ชุด</b></span>
        </div>
    <?php endforeach; ?>
</section>

<?php /* ---------- รายการ ---------- */ ?>
<section class="card card--flush">
    <div class="card__head ex-head"><h2><?= ui_icon('list', 24) ?> รายการชุดสอบ</h2></div>
    <div class="table-wrap">
        <table class="table qb-table">
            <thead>
                <tr>
                    <th scope="col">ชื่อชุดสอบ</th>
                    <th scope="col">รายวิชา</th>
                    <th scope="col">ประเภทการสอบ</th>
                    <th scope="col">วันและเวลาเปิดสอบ</th>
                    <th scope="col">ระยะเวลา</th>
                    <th scope="col">สถานะ</th>
                    <th scope="col" class="center">จัดการ</th>
                </tr>
            </thead>
            <tbody id="exRows">
                <tr><td colspan="7"><div class="empty"><b>กำลังโหลด…</b></div></td></tr>
            </tbody>
        </table>
    </div>
    <div class="ex-foot">
        <span id="exCount" aria-live="polite"></span>
        <nav class="pager" id="exPager" aria-label="เลือกหน้า"></nav>
    </div>
    <div class="ex-legend">
        <b>ปุ่มในคอลัมน์จัดการ:</b>
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('eye', 16) ?></i> ดูรายละเอียด</span>
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('pencil', 16) ?></i> แก้ไข (เฉพาะฉบับร่าง)</span>
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('more', 16) ?></i> เผยแพร่ · ปิดการสอบ · ดูผลสอบ · คัดลอก · ลบ</span>
    </div>
</section>

<?php /* ---------- เมนูเพิ่มเติม ---------- */ ?>
<div class="ex-menu" id="exMenu" role="menu" hidden>
    <button type="button" role="menuitem" data-act="publish"><?= ui_icon('check', 18) ?> เผยแพร่ชุดสอบ</button>
    <button type="button" role="menuitem" data-act="close"><?= ui_icon('lock', 18) ?> ปิดการสอบ</button>
    <button type="button" role="menuitem" data-act="copy"><?= ui_icon('copy', 18) ?> คัดลอกเป็นชุดใหม่</button>
    <button type="button" role="menuitem" data-act="results"><?= ui_icon('chart', 18) ?> ดูผลสอบ</button>
    <button type="button" role="menuitem" data-act="delete" class="is-danger"><?= ui_icon('trash', 18) ?> ลบชุดสอบ</button>
</div>

<?php /* ---------- รายละเอียดชุดสอบ ---------- */ ?>
<div class="modal" id="exViewModal" role="dialog" aria-modal="true" aria-labelledby="exViewTitle">
    <div class="modal__box sheet">
        <div class="sheet__head">
            <span class="sheet__icon" aria-hidden="true"><?= ui_icon('clip', 28) ?></span>
            <div class="grow">
                <h2 id="exViewTitle">ชุดสอบ</h2>
                <p id="exViewSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="sheet__body" id="exViewBody" aria-live="polite"></div>
        <div class="sheet__foot">
            <span class="sheet__req"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
        </div>
    </div>
</div>

<?php /* ---------- ผลสอบ ---------- */ ?>
<div class="modal" id="exResultModal" role="dialog" aria-modal="true" aria-labelledby="exResultTitle">
    <div class="modal__box sheet">
        <div class="sheet__head">
            <span class="sheet__icon" aria-hidden="true"><?= ui_icon('chart', 28) ?></span>
            <div class="grow">
                <h2 id="exResultTitle">ผลสอบ</h2>
                <p id="exResultSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="sheet__body">
            <div class="ex-result__stats" id="exResultStats" aria-live="polite"></div>
            <div class="ex-result__tools">
                <div class="field field--sm">
                    <label class="field__label" for="exResultSection">กลุ่มเรียน</label>
                    <select class="select" id="exResultSection"><option value="">ทุกกลุ่ม</option></select>
                </div>
                <div class="field field--sm">
                    <label class="field__label" for="exResultStatus">สถานะการสอบ</label>
                    <select class="select" id="exResultStatus">
                        <option value="">ทั้งหมด</option>
                        <option value="submitted">ส่งแล้ว</option>
                        <option value="in_progress">กำลังทำ</option>
                        <option value="not_taken">ยังไม่สอบ</option>
                    </select>
                </div>
                <span class="grow"></span>
                <a class="btn btn--secondary btn--sm" id="exExportCsv" href="#"><?= ui_icon('file', 18) ?> CSV</a>
                <a class="btn btn--secondary btn--sm" id="exExportXls" href="#"><?= ui_icon('file', 18) ?> Excel</a>
            </div>
            <div class="table-wrap">
                <table class="table">
                    <thead>
                        <tr>
                            <th scope="col">รหัสนิสิต</th>
                            <th scope="col">ชื่อ-นามสกุล</th>
                            <th scope="col">กลุ่ม</th>
                            <th scope="col">สถานะ</th>
                            <th scope="col" class="num">คะแนน</th>
                            <th scope="col" class="num">ร้อยละ</th>
                        </tr>
                    </thead>
                    <tbody id="exResultRows"></tbody>
                </table>
            </div>
        </div>
        <div class="sheet__foot">
            <span class="sheet__req" id="exResultCount" aria-live="polite"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
        </div>
    </div>
</div>

<?php /* ---------- เลือกชุดสอบต้นฉบับ ---------- */ ?>
<div class="modal" id="exCopyModal" role="dialog" aria-modal="true" aria-labelledby="exCopyTitle">
    <form class="modal__box modal__box--sm" id="exCopyForm" novalidate>
        <div class="modal__head">
            <h2 id="exCopyTitle">คัดลอกจากชุดสอบเดิม</h2>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <p class="muted">ระบบจะคัดลอกเฉพาะการตั้งค่าของชุดสอบที่เลือกลงในฟอร์ม ข้อสอบในชุดต้องเพิ่มใหม่หลังบันทึก ปรับรายวิชา กลุ่มเรียน และเวลาสอบได้ก่อนบันทึก</p>
        <div class="field">
            <label class="field__label" for="exCopySource">ชุดสอบต้นฉบับ<span class="req">*</span></label>
            <select class="select" id="exCopySource" aria-describedby="exCopySourceError"><option value="">กำลังโหลด…</option></select>
            <span class="field__error" id="exCopySourceError" hidden></span>
        </div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit">ใช้ชุดสอบนี้</button>
        </div>
    </form>
</div>

<?php /* ---------- ฟอร์มสร้างชุดสอบ ---------- */ ?>
<div class="modal" id="examModal" role="dialog" aria-modal="true" aria-labelledby="examModalTitle" aria-describedby="examModalSub">
    <form class="modal__box sheet" id="examForm" novalidate>
        <div class="sheet__head">
            <span class="sheet__icon" aria-hidden="true"><?= ui_icon('clip', 28) ?></span>
            <div class="grow">
                <h2 id="examModalTitle">สร้างชุดสอบ</h2>
                <p id="examModalSub">บันทึกเป็นฉบับร่างก่อน แล้วค่อยเพิ่มข้อสอบและเผยแพร่ภายหลัง</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>

        <div class="sheet__body">
            <div class="alert alert--danger" id="examFormError" role="alert" hidden><b></b></div>

            <?php /* ---------- 1. รายวิชา ---------- */ ?>
            <section class="sheet__section" aria-labelledby="eSecCourse">
                <div class="sheet__section-head">
                    <span class="form-section__num" aria-hidden="true">1</span>
                    <h3 id="eSecCourse">รายวิชาและกลุ่มเรียน</h3>
                </div>
                <div class="field">
                    <label class="field__label" for="eOffering">รายวิชาที่เปิดสอน<span class="req">*</span></label>
                    <select class="select" id="eOffering" required aria-describedby="eOfferingError"><option value="">กำลังโหลด…</option></select>
                    <span class="field__error" id="eOfferingError" hidden></span>
                </div>
                <fieldset class="field" id="eSections" hidden>
                    <legend class="field__label">กลุ่มเรียนที่เข้าสอบ</legend>
                    <div class="choices" id="eSectionList"></div>
                    <span class="field__hint">ไม่เลือกก็ได้ เพิ่มกลุ่มเรียนภายหลังได้</span>
                </fieldset>
            </section>

            <?php /* ---------- 2. ข้อมูลชุดสอบ ---------- */ ?>
            <section class="sheet__section" aria-labelledby="eSecInfo">
                <div class="sheet__section-head">
                    <span class="form-section__num" aria-hidden="true">2</span>
                    <h3 id="eSecInfo">ข้อมูลชุดสอบ</h3>
                </div>
                <div class="field">
                    <label class="field__label" for="eTitle">ชื่อชุดสอบ<span class="req">*</span></label>
                    <input class="input" id="eTitle" maxlength="150" required autocomplete="off" placeholder="เช่น สอบกลางภาค การพยาบาลพื้นฐาน" aria-describedby="eTitleError">
                    <span class="field__error" id="eTitleError" hidden></span>
                </div>
                <fieldset class="choices">
                    <legend>ประเภทการสอบ</legend>
                    <?php foreach ($kindLabels as $value => $label): ?>
                        <label class="choice"><input type="radio" name="kind" value="<?= Security::escape($value) ?>"<?= $value === 'quiz' ? ' checked' : '' ?>><span><?= Security::escape($label) ?></span></label>
                    <?php endforeach; ?>
                </fieldset>
                <fieldset class="picks">
                    <legend class="sr-only">รูปแบบการเลือกข้อสอบ</legend>
                    <?php foreach ($modeLabels as $value => [$label, $desc]): ?>
                        <label class="pick">
                            <input type="radio" name="mode" value="<?= Security::escape($value) ?>"<?= $value === 'fixed' ? ' checked' : '' ?>>
                            <span class="pick__icon" aria-hidden="true"><?= ui_icon($value === 'fixed' ? 'clip' : 'layers', 24) ?></span>
                            <span class="pick__body"><b><?= Security::escape($label) ?></b><small><?= Security::escape($desc) ?></small></span>
                        </label>
                    <?php endforeach; ?>
                </fieldset>
            </section>

            <?php /* ---------- 3. เวลาและการเข้าสอบ ---------- */ ?>
            <section class="sheet__section" aria-labelledby="eSecTime">
                <div class="sheet__section-head">
                    <span class="form-section__num" aria-hidden="true">3</span>
                    <h3 id="eSecTime">เวลาและการเข้าสอบ</h3>
                </div>
                <div class="form-grid">
                    <div class="field">
                        <label class="field__label" for="eOpen">เปิดให้เข้าสอบ<span class="req">*</span></label>
                        <input class="input" id="eOpen" type="datetime-local" required aria-describedby="eOpenError">
                        <span class="field__error" id="eOpenError" hidden></span>
                    </div>
                    <div class="field">
                        <label class="field__label" for="eClose">ปิดการสอบ<span class="req">*</span></label>
                        <input class="input" id="eClose" type="datetime-local" required aria-describedby="eCloseError">
                        <span class="field__error" id="eCloseError" hidden></span>
                    </div>
                </div>
                <div class="sheet__grid">
                    <div class="field">
                        <label class="field__label" for="eDuration">เวลาทำข้อสอบ (นาที)<span class="req">*</span></label>
                        <input class="input" id="eDuration" type="number" min="1" step="1" value="60" required aria-describedby="eDurationError">
                        <span class="field__error" id="eDurationError" hidden></span>
                    </div>
                    <div class="field">
                        <label class="field__label" for="eAttempts">จำนวนครั้งที่สอบได้<span class="req">*</span></label>
                        <input class="input" id="eAttempts" type="number" min="1" step="1" value="1" required aria-describedby="eAttemptsError">
                        <span class="field__error" id="eAttemptsError" hidden></span>
                    </div>
                    <div class="field">
                        <label class="field__label" for="eGrace">เวลาผ่อนผัน (นาที)</label>
                        <input class="input" id="eGrace" type="number" min="0" step="1" value="5">
                    </div>
                </div>
                <div class="form-grid">
                    <div class="field">
                        <label class="field__label" for="eShowAnswer">การแสดงเฉลย</label>
                        <select class="select" id="eShowAnswer">
                            <?php foreach ($showAnswerLabels as $value => $label): ?>
                                <option value="<?= Security::escape($value) ?>"<?= $value === 'after_announce' ? ' selected' : '' ?>><?= Security::escape($label) ?></option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                </div>
                <div class="checks">
                    <label class="check"><input type="checkbox" id="eShuffle"><span>สลับลำดับข้อสอบ<small>นิสิตแต่ละคนเห็นข้อสอบไม่เรียงกัน</small></span></label>
                    <label class="check"><input type="checkbox" id="eCode"><span>ต้องใช้รหัสเข้าสอบ<small>ผู้คุมสอบออกรหัส 5 ตัวอักษรให้ก่อนเริ่มสอบ</small></span></label>
                    <div class="field field--sm" id="eTtlField" hidden>
                        <label class="field__label" for="eTtl">รหัสใช้ได้นาน (นาที)</label>
                        <input class="input" id="eTtl" type="number" min="1" step="1" value="10">
                    </div>
                    <label class="check" id="eResumeField" hidden><input type="checkbox" id="eResume" checked><span>ขอรหัสอีกครั้งเมื่อกลับเข้าสอบต่อ</span></label>
                    <label class="check"><input type="checkbox" id="eLocation"><span>ขอความยินยอมเก็บตำแหน่ง<small>ใช้ตรวจสอบว่าสอบในสถานที่ที่กำหนด</small></span></label>
                </div>
            </section>
        </div>

        <div class="sheet__foot">
            <span class="sheet__req"><span class="req">*</span> จำเป็นต้องกรอก</span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="examSubmit">บันทึกชุดสอบ</button>
        </div>
    </form>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
