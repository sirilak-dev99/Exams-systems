<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'นำเข้าข้อมูล';
$pageScripts = ['/js/import-file.js', '/js/pages/import-courses.js'];
require dirname(__DIR__) . '/includes/header.php';
$maxImportMb = class_exists('SystemSettingModel') ? SystemSettingModel::getInt('max_import_file_mb', 10) : 10;

$canManage = Security::hasPermission('course.manage');

// ---------- รูปแบบไฟล์ (ตาม /api/import/courses): [คอลัมน์, ชื่อ, ความหมาย, จำเป็น] ----------
$importColumns = [
    ['code',                'รหัสวิชา',          'ไม่เกิน 20 ตัวอักษร · รหัสที่มีในระบบแล้วจะไม่ถูกสร้างซ้ำ', true],
    ['name',                'ชื่อวิชา',          'ไม่เกิน 150 ตัวอักษร', true],
    ['course_group_name',   'ชื่อกลุ่มวิชา',     'ถ้ายังไม่มีในระบบจะสร้างกลุ่มใหม่ให้ · เว้นว่าง = ใช้กลุ่มวิชาที่เลือกในหน้านี้', false],
    ['course_groups_id',    'เลขที่กลุ่มวิชา',   'ใช้แทนชื่อกลุ่มวิชาได้ · ถ้าใส่ทั้งสองช่อง ระบบใช้เลขที่', false],
    ['program_versions_id', 'รหัสฉบับหลักสูตร',  'เลขรหัสฉบับหลักสูตร (ดูด้านล่าง) · เว้นว่าง = ใช้หลักสูตรที่เลือกในหน้านี้', false],
    ['year_level',          'ชั้นปี',            'ชั้นปีที่เรียนในหลักสูตร 1–8', false],
    ['semester_no',         'ภาคเรียน',          'ภาคเรียนที่ 1–3', false],
    ['is_required',         'ประเภทวิชา',        '1 = วิชาบังคับ · 0 = วิชาเลือก · เว้นว่าง = วิชาบังคับ', false],
];

// ---------- ตัวอย่างในหน้า ----------
$sampleColumns = array_slice($importColumns, 0, 3);
$sampleRows = [
    ['IT401', 'Web Engineering', 'กลุ่มวิชาเทคโนโลยีเว็บและซอฟต์แวร์'],
    ['IT402', 'Software Quality Assurance', 'กลุ่มวิชาวิศวกรรมซอฟต์แวร์'],
];

// ---------- ขั้นตอน ----------
$steps = [
    1 => ['เลือกไฟล์', 'เลือกไฟล์ แล้วดูว่าเป็นรายวิชาที่ต้องการ'],
    2 => ['ตรวจข้อมูล', 'แก้ไขแถวที่ผิดได้ในตาราง แล้วกดนำเข้า'],
    3 => ['เสร็จสิ้น', 'ผลการนำเข้ารายวิชา'],
];
?>
<div class="iq" id="importCourses" data-max-mb="<?= (int)$maxImportMb ?>">
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/courses?catalog=1">รายวิชา</a> › <span aria-current="page">นำเข้ารายวิชา</span></nav>
    <section class="home-head nw-head cat-head" aria-labelledby="icTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="icTitle">นำเข้ารายวิชาจาก Excel</h1>
                <p class="home-head__date"><?= ui_icon('upload', 18) ?><span>เพิ่มรายวิชาและผูกเข้าแผนการเรียนพร้อมกันหลายวิชา · ตรวจก่อนบันทึกทุกครั้ง</span></p>
            </div>
            <div class="qbk-actions">
                <a class="btn qbk-ghost" href="<?= Security::escape($appUrl) ?>/courses?catalog=1"><?= ui_icon('book', 18) ?> กลับไปหน้ารายวิชา</a>
            </div>
        </div>
    </section>

    <?php if (!$canManage): ?>
        <div class="alert" role="note"><?= ui_icon('lock', 22) ?><div><b>บัญชีนี้ไม่มีสิทธิ์จัดการรายวิชา</b><span>การนำเข้ารายวิชาต้องใช้สิทธิ์ "จัดการรายวิชา" กรุณาติดต่อผู้ดูแลระบบ</span></div></div>
    <?php else: ?>

    <div class="home-sec eb-sheet si-sheet">
        <?php /* ---------- ขั้นตอน ---------- */ ?>
        <div class="eb-steps si-steps" id="icSteps">
            <ol class="eb-steps__list" aria-label="ขั้นตอนการนำเข้า">
                <?php foreach ($steps as $no => [$stepTitle, $stepDesc]): ?>
                    <li class="eb-steps__item" data-state="<?= $no === 1 ? 'current' : 'todo' ?>" data-title="<?= Security::escape($stepTitle) ?>" data-desc="<?= Security::escape($stepDesc) ?>"<?= $no === 1 ? ' aria-current="step"' : '' ?>>
                        <div class="eb-steps__btn">
                            <span class="eb-steps__num" aria-hidden="true"><?= $no ?></span>
                            <span class="eb-steps__text">
                                <b class="eb-steps__name"><?= Security::escape($stepTitle) ?></b>
                                <small class="eb-steps__state"><?= $no === 1 ? 'กำลังทำ' : 'ยังไม่ถึง' ?></small>
                            </span>
                        </div>
                    </li>
                <?php endforeach; ?>
            </ol>
            <div class="eb-head">
                <h2 id="icStepNow" tabindex="-1"><span class="eb-head__pill" id="icStepPill">ขั้นที่ 1 จาก <?= count($steps) ?></span><span id="icStepTitle"><?= Security::escape($steps[1][0]) ?></span></h2>
                <p id="icStepDesc"><?= Security::escape($steps[1][1]) ?></p>
            </div>
        </div>

        <div class="alert alert--danger" id="icError" role="alert" hidden><b></b></div>

        <?php /* ---------- ขั้นที่ 1 เลือกไฟล์ ---------- */ ?>
        <div class="eb-form" id="icPick">
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">เตรียมไฟล์</span>
                    <span class="eb-set__hint">กรอกรายวิชาตามแบบฟอร์มนี้ แล้วนำมาเลือกด้านล่าง</span>
                </div>
                <div class="eb-set__body si-body">
                    <div class="si-file">
                        <div class="si-file__head">
                            <span class="si-file__icon" aria-hidden="true"><?= ui_icon('file', 24) ?></span>
                            <div class="si-file__text">
                                <b>แบบฟอร์มรายวิชา</b>
                                <span>ไฟล์ CSV เปิดด้วย Excel ได้ · <?= count($importColumns) ?> คอลัมน์ จำเป็น <?= count(array_filter($importColumns, static fn ($c) => $c[3])) ?> คอลัมน์</span>
                            </div>
                            <a class="btn btn--secondary si-template" href="<?= Security::escape($appUrl) ?>/api/import/courses/template"><?= ui_icon('download', 18) ?> ดาวน์โหลด<span class="sr-only">แบบฟอร์มรายวิชา (.csv)</span></a>
                        </div>
                        <div class="si-grid" tabindex="0" role="region" aria-label="ตัวอย่างข้อมูลในไฟล์">
                            <table>
                                <thead>
                                    <tr>
                                        <td aria-hidden="true">1</td>
                                        <?php foreach ($sampleColumns as [$col, $th]): ?>
                                            <th scope="col"><?= Security::escape($col) ?><small><?= Security::escape($th) ?></small></th>
                                        <?php endforeach; ?>
                                        <th scope="col" class="si-grid__more">+<?= count($importColumns) - count($sampleColumns) ?> คอลัมน์<small>ไม่บังคับ</small></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <?php foreach ($sampleRows as $i => $cells): ?>
                                        <tr>
                                            <td aria-hidden="true"><?= $i + 2 ?></td>
                                            <?php foreach ($cells as $cell): ?>
                                                <td><?= Security::escape($cell) ?></td>
                                            <?php endforeach; ?>
                                            <td class="si-grid__more">…</td>
                                        </tr>
                                    <?php endforeach; ?>
                                </tbody>
                            </table>
                        </div>
                        <details class="si-help">
                            <summary><span>คำอธิบายคอลัมน์ทั้งหมด</span><?= ui_icon('chev', 18) ?></summary>
                            <div class="si-help__body">
                                <table class="si-cols">
                                    <thead><tr><th scope="col">คอลัมน์</th><th scope="col">วิธีกรอก</th></tr></thead>
                                    <tbody>
                                        <?php foreach ($importColumns as [$col, $th, $label, $required]): ?>
                                            <tr>
                                                <th scope="row"><b><?= Security::escape($th) ?><?= $required ? '<span class="si-cols__req">จำเป็น</span>' : '' ?></b><code><?= Security::escape($col) ?></code></th>
                                                <td><?= Security::escape($label) ?></td>
                                            </tr>
                                        <?php endforeach; ?>
                                    </tbody>
                                </table>
                                <div class="si-codes">
                                    <h3>รหัสฉบับหลักสูตรที่ใช้ในไฟล์</h3>
                                    <ul class="is-pv-list" id="icPvList" aria-live="polite"><li class="muted">กำลังโหลด…</li></ul>
                                </div>
                            </div>
                        </details>
                    </div>
                </div>
            </div>
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">ค่าที่ใช้ร่วมกัน</span>
                    <span class="eb-set__hint" id="icSharedHint">ไม่บังคับ · ใช้เฉพาะวิชาที่ไฟล์ไม่ได้ระบุไว้</span>
                </div>
                <div class="eb-set__body si-body">
                    <div class="is-defaults ci-defaults">
                        <div class="field">
                            <label class="field__label" for="icGroup">กลุ่มวิชา</label>
                            <select class="select" id="icGroup" aria-describedby="icSharedHint icGroupNote"><option value="">ใช้ตามที่ระบุในไฟล์</option></select>
                            <div class="si-note" id="icGroupNote" aria-live="polite" hidden></div>
                        </div>
                        <div class="field">
                            <label class="field__label" for="icPv">ผูกเข้าหลักสูตร (ฉบับ)</label>
                            <select class="select" id="icPv" aria-describedby="icSharedHint icPvNote"><option value="">ใช้ตามที่ระบุในไฟล์</option></select>
                            <div class="si-note" id="icPvNote" aria-live="polite" hidden></div>
                        </div>
                    </div>
                </div>
            </div>
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">ไฟล์รายวิชา</span>
                    <span class="eb-set__hint">เลือกแล้วจะเห็นรายวิชาทันที ยังไม่บันทึกเข้าระบบ</span>
                </div>
                <div class="eb-set__body si-body">
                    <label class="iq-drop" id="icDrop" for="icFile">
                        <?= ui_icon('upload', 36) ?>
                        <b>ลากไฟล์มาวางตรงนี้</b>
                        <span class="muted">หรือ</span>
                        <span class="btn btn--primary">เลือกไฟล์จากเครื่อง</span>
                        <span class="field__hint">Excel (.xlsx) หรือ .csv · ใช้ชีตแรก · ไม่เกิน <?= (int)$maxImportMb ?> MB</span>
                        <input type="file" id="icFile" accept=".xlsx,.csv" class="sr-only">
                    </label>
                    <div class="si-picked" id="icPicked" hidden>
                        <span class="si-file__icon" aria-hidden="true"><?= ui_icon('check', 24) ?></span>
                        <div class="si-file__text">
                            <b id="icPickedName"></b>
                            <span id="icPickedSize"></span>
                        </div>
                        <button class="btn btn--secondary" type="button" id="icChange">เปลี่ยนไฟล์</button>
                    </div>
                    <p class="iq-progress" id="icProgress" aria-live="polite"></p>
                </div>
            </div>
            <section class="si-preview" id="icPreview" aria-labelledby="icPreviewTitle" hidden>
                <h3 id="icPreviewTitle">รายวิชาที่จะนำเข้า</h3>
                <p class="muted" id="icPreviewNote"></p>
                <div class="si-preview__box" id="icPreviewTable" tabindex="0" role="region" aria-labelledby="icPreviewTitle">
                    <table class="table qb-table ci-preview">
                        <thead><tr><th scope="col" class="center">แถว</th><th scope="col">รหัสวิชา</th><th scope="col">ชื่อวิชา</th><th scope="col">กลุ่มวิชา</th><th scope="col">หลักสูตร · แผนการเรียน</th></tr></thead>
                        <tbody id="icPreviewRows"></tbody>
                    </table>
                </div>
                <button class="btn btn--secondary btn--sm" type="button" id="icPreviewMore" hidden></button>
            </section>
        </div>

        <?php /* ---------- ขั้นที่ 2 ตรวจข้อมูล และขั้นที่ 3 เสร็จสิ้น ---------- */ ?>
        <div id="icReview" hidden>
            <div class="si-verdict" id="icPending" data-tone="ready">
                <span class="si-verdict__icon" id="icVerdictIcon" aria-hidden="true"></span>
                <div class="si-verdict__text">
                    <div class="si-verdict__top"><b id="icVerdict" role="status"></b><span class="si-verdict__pill" id="icPillWait"><?= ui_icon('lock', 14) ?> ยังไม่บันทึกเข้าระบบ</span><span class="si-verdict__pill" id="icPillDone" hidden><?= ui_icon('check', 14) ?> บันทึกเข้าระบบแล้ว</span></div>
                    <p id="icVerdictHint"></p>
                    <p class="si-verdict__file"><?= ui_icon('file', 16) ?><span><b id="icFileName"></b><span id="icFileNote"> · การแก้ไขในหน้านี้ไม่เปลี่ยนไฟล์ต้นฉบับ</span></span></p>
                </div>
                <button class="btn btn--secondary btn--sm" type="button" id="icRestore" hidden></button>
            </div>
            <div class="si-stats" id="icStats" role="group" aria-label="กรองตามผลการตรวจ"></div>
            <div class="table-wrap">
                <table class="table qb-table cat-table cat-table--import">
                    <thead><tr><th scope="col" class="center">แถว</th><th scope="col">ชื่อวิชา</th><th scope="col">รหัสวิชา</th><th scope="col">กลุ่มวิชา</th><th scope="col">หลักสูตร · แผนการเรียน</th><th scope="col">สถานะ</th><th scope="col" class="center" id="icActHead">จัดการ</th></tr></thead>
                    <tbody id="icRows"></tbody>
                </table>
            </div>
        </div>

        <?php /* ---------- ปุ่ม ---------- */ ?>
        <div class="eb-actions">
            <button class="btn btn--secondary btn--lg ta-back" type="button" id="icBack" hidden>ย้อนกลับ</button>
            <span class="qf-hint grow" id="icSaveHint" aria-live="polite">เลือกไฟล์รายวิชาก่อน จึงจะไปขั้นถัดไปได้</span>
            <a class="btn btn--primary btn--lg ta-go" id="icToList" href="<?= Security::escape($appUrl) ?>/courses?catalog=1" hidden>ไปที่รายวิชา</a>
            <button class="btn btn--primary btn--lg ta-go" type="button" id="icNext" disabled>ถัดไป: ตรวจข้อมูล</button>
            <button class="btn btn--primary btn--lg ta-go" type="button" id="icSave" hidden>นำเข้า</button>
        </div>
    </div>

    <template id="icIcons">
        <?php foreach (['all' => 'book', 'ready' => 'check', 'done' => 'check', 'bad' => 'pencil', 'skip' => 'copy', 'ask' => 'upload', 'edit' => 'pencil', 'remove' => 'trash'] as $key => $icon): ?>
            <span data-icon="<?= $key ?>"><?= ui_icon($icon, 20) ?></span>
        <?php endforeach; ?>
    </template>
    <?php endif; ?>
</div>

<?php if ($canManage): ?>
<?php /* ---------- แก้ไขแถว ---------- */ ?>
<div class="modal si-edit" id="icEditModal" role="dialog" aria-modal="true" aria-labelledby="icEditTitle">
    <form class="modal__box" id="icEditForm" novalidate>
        <div class="modal__head si-edit__head">
            <span class="si-edit__icon" aria-hidden="true"><?= ui_icon('book', 24) ?></span>
            <div class="grow">
                <h2 id="icEditTitle">แก้ไขข้อมูลรายวิชา</h2>
                <p class="muted" id="icEditSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="si-edit__body">
            <div class="alert alert--warning si-reasons" id="icEditError" role="alert" hidden><ul id="icEditReasons"></ul></div>
            <section class="si-edit__part" aria-labelledby="cePartCourse">
                <h3 id="cePartCourse">ข้อมูลรายวิชา</h3>
                <div class="form-grid">
                    <div class="field">
                        <label class="field__label" for="ceCode">รหัสวิชา<span class="req">*</span></label>
                        <input class="input" id="ceCode" type="text" maxlength="20" autocomplete="off" aria-describedby="ceCodeError" aria-required="true">
                        <span class="field__error" id="ceCodeError" hidden></span>
                    </div>
                    <div class="field">
                        <label class="field__label" for="ceName">ชื่อวิชา<span class="req">*</span></label>
                        <input class="input" id="ceName" type="text" maxlength="150" autocomplete="off" aria-describedby="ceNameError" aria-required="true">
                        <span class="field__error" id="ceNameError" hidden></span>
                    </div>
                    <div class="field span-2">
                        <label class="field__label" for="ceGroup">กลุ่มวิชา<span class="req">*</span></label>
                        <select class="select" id="ceGroup" aria-describedby="ceGroupError"></select>
                        <span class="field__error" id="ceGroupError" hidden></span>
                    </div>
                    <div class="field span-2" id="ceNewBox" hidden>
                        <label class="field__label" for="ceNew">ชื่อกลุ่มวิชาใหม่<span class="req">*</span></label>
                        <input class="input" id="ceNew" type="text" maxlength="100" autocomplete="off" aria-describedby="ceNewError ceNewHint">
                        <span class="field__error" id="ceNewError" hidden></span>
                        <span class="field__hint" id="ceNewHint">ระบบจะสร้างกลุ่มนี้ให้ตอนนำเข้า</span>
                    </div>
                </div>
            </section>
            <section class="si-edit__part" aria-labelledby="cePartPlan">
                <h3 id="cePartPlan">แผนการเรียน</h3>
                <div class="form-grid">
                    <div class="field span-2">
                        <label class="field__label" for="cePv">หลักสูตร (ฉบับ)</label>
                        <select class="select" id="cePv" aria-describedby="cePvError"></select>
                        <span class="field__error" id="cePvError" hidden></span>
                    </div>
                    <div class="field" data-plan>
                        <label class="field__label" for="ceYear">ชั้นปี</label>
                        <select class="select" id="ceYear" aria-describedby="ceYearError"></select>
                        <span class="field__error" id="ceYearError" hidden></span>
                    </div>
                    <div class="field" data-plan>
                        <label class="field__label" for="ceTerm">ภาคเรียน</label>
                        <select class="select" id="ceTerm" aria-describedby="ceTermError"></select>
                        <span class="field__error" id="ceTermError" hidden></span>
                    </div>
                    <div class="field span-2" data-plan>
                        <label class="field__label" for="ceReq">ประเภทวิชา</label>
                        <select class="select" id="ceReq" aria-describedby="ceReqError"></select>
                        <span class="field__error" id="ceReqError" hidden></span>
                    </div>
                </div>
            </section>
        </div>
        <div class="modal__foot si-edit__foot">
            <span class="field__hint grow">ไม่เปลี่ยนไฟล์ต้นฉบับ</span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="icEditSave">บันทึกการแก้ไข</button>
        </div>
    </form>
</div>

<?php /* ---------- นำเข้า: ยืนยัน กำลังบันทึก และผลลัพธ์ ---------- */ ?>
<div class="modal si-save" id="icSaveModal" role="dialog" aria-modal="true" aria-labelledby="icSaveTitle" aria-describedby="icSaveText">
    <div class="modal__box modal__box--sm" id="icSaveBox" data-state="ask">
        <div class="si-save__body">
            <span class="si-save__icon" id="icSaveIcon" aria-hidden="true"></span>
            <h2 id="icSaveTitle" tabindex="-1"></h2>
            <p id="icSaveText" aria-live="polite"></p>
            <dl class="si-save__list" id="icSaveList" hidden></dl>
        </div>
        <div class="modal__foot" id="icSaveFoot">
            <button class="btn btn--ghost" type="button" id="icSaveCancel" data-modal-close></button>
            <button class="btn btn--primary" type="button" id="icSaveOk"></button>
        </div>
    </div>
</div>
<?php endif; ?>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
