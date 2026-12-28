<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'นำเข้าข้อมูล';
$pageScripts = ['/js/import-file.js', '/js/pages/import-students.js'];
require dirname(__DIR__) . '/includes/header.php';
$maxImportMb = class_exists('SystemSettingModel') ? SystemSettingModel::getInt('max_import_file_mb', 10) : 10;

$canManage = Security::hasAnyRole(['admin', 'academic_staff']);

// ---------- รูปแบบไฟล์ (ตาม /api/import/students): [คอลัมน์, ชื่อ, ความหมาย, จำเป็น] ----------
$importColumns = [
    ['student_code',        'รหัสนิสิต',        'ตัวเลข 8 หลัก ไม่ซ้ำกับในระบบ',                            true],
    ['email',               'อีเมล',            'อีเมลที่ถูกรูปแบบ ไม่เกิน 254 ตัวอักษร ไม่ซ้ำกับในระบบ',   true],
    ['display_name',        'ชื่อ-นามสกุล',     '1–100 ตัวอักษร',                                           true],
    ['password',            'รหัสผ่าน',         'อย่างน้อย 6 ตัวอักษร · เว้นว่าง = ระบบสุ่มรหัสผ่านชั่วคราวให้', false],
    ['program_versions_id', 'รหัสฉบับหลักสูตร', 'เลขรหัสฉบับหลักสูตร (ดูด้านล่าง) · เว้นว่าง = ใช้หลักสูตรที่เลือกในหน้านี้', false],
    ['admission_year',      'ปีที่เข้าศึกษา',   'ปี พ.ศ. ตั้งแต่ 2500 · เว้นว่าง = อ่านจากรหัสนิสิต 2 ตัวแรก', false],
    ['current_year_level',  'ชั้นปี',           '1–8 · เว้นว่าง = คำนวณจากปีที่เข้า',                                       false],
    ['started_at',          'วันที่เริ่มเรียน', 'เช่น 2023-06-01, 01/06/2023 หรือ 01/06/2566 (วัน/เดือน/ปี) · เว้นว่าง = วันที่นำเข้า', false],
    ['academic_terms_id',   'รหัสภาคการศึกษา',  'ภาคที่จะลงทะเบียนรายวิชา · ต้องใส่คู่กับคอลัมน์ courses',   false],
    ['courses',             'รายวิชา',          'รหัสวิชา:กลุ่ม คั่นด้วย ; เช่น IT401:1;IT402:1 · เว้นว่าง = ไม่ลงรายวิชา', false],
];

// ---------- ตัวอย่างในหน้า ----------
$requiredColumns = array_values(array_filter($importColumns, static fn ($c) => $c[3]));
$sampleRows = [
    ['66160101', '66160101@go.buu.ac.th', 'นายสมชาย ใจดี'],
    ['66160102', '66160102@go.buu.ac.th', 'นางสาวสมหญิง รักเรียน'],
];

// ---------- ขั้นตอน ----------
$steps = [
    1 => ['เลือกไฟล์', 'เลือกหลักสูตรและไฟล์ แล้วดูว่าเป็นรายชื่อที่ต้องการ'],
    2 => ['ตรวจข้อมูล', 'แก้ไขแถวที่ผิดได้ในตาราง แล้วกดนำเข้า'],
    3 => ['เสร็จสิ้น', 'ผลการนำเข้าและรหัสผ่านชั่วคราว'],
];
?>
<div class="iq" id="importStudents" data-max-mb="<?= (int)$maxImportMb ?>">
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/admin/students">นิสิต</a> › <span aria-current="page">นำเข้ารายชื่อนิสิต</span></nav>
    <section class="home-head nw-head cat-head" aria-labelledby="isTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="isTitle">นำเข้ารายชื่อนิสิตจาก Excel</h1>
                <p class="home-head__date"><?= ui_icon('upload', 18) ?><span>สร้างบัญชีนิสิตและลงทะเบียนหลักสูตรพร้อมกันหลายคน · ตรวจก่อนบันทึกทุกครั้ง</span></p>
            </div>
            <div class="qbk-actions">
                <a class="btn qbk-ghost" href="<?= Security::escape($appUrl) ?>/admin/students"><?= ui_icon('users', 18) ?> กลับไปหน้านิสิต</a>
            </div>
        </div>
    </section>

    <?php if (!$canManage): ?>
        <div class="alert" role="note"><?= ui_icon('lock', 22) ?><div><b>บัญชีนี้นำเข้านิสิตไม่ได้</b><span>ใช้ได้เฉพาะผู้ดูแลระบบและนักวิชาการ</span></div></div>
    <?php else: ?>

    <div class="home-sec eb-sheet si-sheet">
        <?php /* ---------- ขั้นตอน ---------- */ ?>
        <div class="eb-steps si-steps" id="isSteps">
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
                <h2 id="isStepNow" tabindex="-1"><span class="eb-head__pill" id="isStepPill">ขั้นที่ 1 จาก <?= count($steps) ?></span><span id="isStepTitle"><?= Security::escape($steps[1][0]) ?></span></h2>
                <p id="isStepDesc"><?= Security::escape($steps[1][1]) ?></p>
            </div>
        </div>

        <div class="alert alert--danger" id="isError" role="alert" hidden><b></b></div>

        <?php /* ---------- ขั้นที่ 1 เลือกไฟล์ ---------- */ ?>
        <div class="eb-form" id="isPick">
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">เตรียมไฟล์</span>
                    <span class="eb-set__hint">กรอกรายชื่อตามแบบฟอร์มนี้ แล้วนำมาเลือกด้านล่าง</span>
                </div>
                <div class="eb-set__body si-body">
                    <div class="si-file">
                        <div class="si-file__head">
                            <span class="si-file__icon" aria-hidden="true"><?= ui_icon('file', 24) ?></span>
                            <div class="si-file__text">
                                <b>แบบฟอร์มรายชื่อนิสิต</b>
                                <span>ไฟล์ CSV เปิดด้วย Excel ได้ · <?= count($importColumns) ?> คอลัมน์ จำเป็น <?= count($requiredColumns) ?> คอลัมน์</span>
                            </div>
                            <a class="btn btn--secondary si-template" id="isTemplate" href="#"><?= ui_icon('download', 18) ?> ดาวน์โหลด<span class="sr-only">แบบฟอร์มรายชื่อนิสิต (.csv)</span></a>
                        </div>
                        <div class="si-grid" tabindex="0" role="region" aria-label="ตัวอย่างข้อมูลในไฟล์">
                            <table>
                                <thead>
                                    <tr>
                                        <td aria-hidden="true">1</td>
                                        <?php foreach ($requiredColumns as [$col, $th]): ?>
                                            <th scope="col"><?= Security::escape($col) ?><small><?= Security::escape($th) ?></small></th>
                                        <?php endforeach; ?>
                                        <th scope="col" class="si-grid__more">+<?= count($importColumns) - count($requiredColumns) ?> คอลัมน์<small>ไม่บังคับ</small></th>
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
                                    <ul class="is-pv-list" id="isPvList" aria-live="polite"><li class="muted">กำลังโหลด…</li></ul>
                                </div>
                            </div>
                        </details>
                    </div>
                </div>
            </div>
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">หลักสูตรของนิสิต</span>
                    <span class="eb-set__hint" id="isPvHint">ใช้กับทุกคนในไฟล์ · ปีที่เข้าอ่านจากรหัสนิสิต และชั้นปีคำนวณให้</span>
                </div>
                <div class="eb-set__body si-body">
                    <div class="is-defaults">
                        <div class="field">
                            <label class="field__label" for="isPv">หลักสูตร (ฉบับ)<span class="req">*</span></label>
                            <select class="select" id="isPv" aria-describedby="isPvError isPvHint"><option value="">เลือกหลักสูตร</option></select>
                            <span class="field__error" id="isPvError" role="alert" hidden></span>
                            <div class="si-note" id="isPvNote" aria-live="polite" hidden></div>
                        </div>
                        <div class="field">
                            <label class="field__label" for="isYear">ปีที่เข้าศึกษา (พ.ศ.)</label>
                            <input class="input" type="number" id="isYear" min="2500" max="2700" step="1" inputmode="numeric" placeholder="อ่านจากรหัสนิสิต" aria-describedby="isYearError">
                            <span class="field__error" id="isYearError" role="alert" hidden></span>
                            <div class="si-note" id="isYearNote" aria-live="polite" hidden></div>
                        </div>
                    </div>
                </div>
            </div>
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">ไฟล์รายชื่อ</span>
                    <span class="eb-set__hint">เลือกแล้วจะเห็นรายชื่อทันที ยังไม่บันทึกเข้าระบบ</span>
                </div>
                <div class="eb-set__body si-body">
                    <label class="iq-drop" id="isDrop" for="isFile">
                        <?= ui_icon('upload', 36) ?>
                        <b>ลากไฟล์มาวางตรงนี้</b>
                        <span class="muted">หรือ</span>
                        <span class="btn btn--primary">เลือกไฟล์จากเครื่อง</span>
                        <span class="field__hint">Excel (.xlsx) หรือ .csv · ใช้ชีตแรก · ไม่เกิน <?= (int)$maxImportMb ?> MB</span>
                        <input type="file" id="isFile" accept=".xlsx,.csv" class="sr-only">
                    </label>
                    <div class="si-picked" id="isPicked" hidden>
                        <span class="si-file__icon" aria-hidden="true"><?= ui_icon('check', 24) ?></span>
                        <div class="si-file__text">
                            <b id="isPickedName"></b>
                            <span id="isPickedSize"></span>
                        </div>
                        <button class="btn btn--secondary" type="button" id="isChange">เปลี่ยนไฟล์</button>
                    </div>
                    <p class="iq-progress" id="isProgress" aria-live="polite"></p>
                </div>
            </div>
            <section class="si-preview" id="isPreview" aria-labelledby="isPreviewTitle" hidden>
                <h3 id="isPreviewTitle">รายชื่อที่จะนำเข้า</h3>
                <p class="muted" id="isPreviewNote"></p>
                <div class="si-preview__box" id="isPreviewTable" tabindex="0" role="region" aria-labelledby="isPreviewTitle">
                    <table class="table qb-table">
                        <thead><tr><th scope="col" class="center">แถว</th><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-นามสกุล</th><th scope="col">อีเมล</th><th scope="col">หลักสูตร</th><th scope="col">ปีที่เข้า · ชั้นปี</th></tr></thead>
                        <tbody id="isPreviewRows"></tbody>
                    </table>
                </div>
                <button class="btn btn--secondary btn--sm" type="button" id="isPreviewMore" hidden></button>
            </section>
        </div>

        <?php /* ---------- ขั้นที่ 2 ตรวจข้อมูล และขั้นที่ 3 เสร็จสิ้น ---------- */ ?>
        <div id="isReview" hidden>
            <div class="si-verdict" id="isDone" data-tone="ready" hidden>
                <span class="si-verdict__icon" id="isDoneIcon" aria-hidden="true"></span>
                <div class="si-verdict__text">
                    <div class="si-verdict__top"><b id="isDoneTitle" role="status"></b><span class="si-verdict__pill" id="isDonePill"><?= ui_icon('check', 14) ?> บันทึกเข้าระบบแล้ว</span></div>
                    <p id="isDoneText"></p>
                    <p class="si-verdict__file"><?= ui_icon('file', 16) ?><span><b id="isDoneFile"></b></span></p>
                </div>
            </div>
            <div class="si-verdict" id="isPassBox" data-tone="bad" hidden>
                <span class="si-verdict__icon" aria-hidden="true"><?= ui_icon('lock', 24) ?></span>
                <div class="si-verdict__text">
                    <div class="si-verdict__top"><b id="isPassTitle"></b><span class="si-verdict__pill" id="isPassPill" role="status"></span></div>
                    <p id="isPassText"></p>
                </div>
                <button class="btn btn--primary" type="button" id="isPasswords"><?= ui_icon('download', 18) ?> <span id="isPasswordsText">ดาวน์โหลดรหัสผ่าน</span></button>
            </div>
            <div class="si-verdict" id="isPending" data-tone="ok">
                <span class="si-verdict__icon" id="isVerdictIcon" aria-hidden="true"></span>
                <div class="si-verdict__text">
                    <div class="si-verdict__top"><b id="isVerdict" role="status"></b><span class="si-verdict__pill"><?= ui_icon('lock', 14) ?> ยังไม่บันทึกเข้าระบบ</span></div>
                    <p id="isVerdictHint"></p>
                    <p class="si-verdict__file"><?= ui_icon('file', 16) ?><span><b id="isFileName"></b> · การแก้ไขในหน้านี้ไม่เปลี่ยนไฟล์ต้นฉบับ</span></p>
                </div>
                <button class="btn btn--secondary btn--sm" type="button" id="isRestore" hidden></button>
            </div>
            <div class="si-stats" id="isStats" role="group" aria-label="กรองตามผลการตรวจ"></div>
            <div class="table-wrap">
                <table class="table qb-table cat-table cat-table--import">
                    <thead><tr><th scope="col" class="center">แถว</th><th scope="col">นิสิต</th><th scope="col">รหัสนิสิต</th><th scope="col">หลักสูตร</th><th scope="col">ปีที่เข้า · ชั้นปี</th><th scope="col">สถานะ</th><th scope="col" class="center" id="isActHead">จัดการ</th><th scope="col" id="isPassHead" hidden>รหัสผ่านชั่วคราว</th></tr></thead>
                    <tbody id="isRows"></tbody>
                </table>
            </div>
        </div>

        <?php /* ---------- ปุ่ม ---------- */ ?>
        <div class="eb-actions" id="isActions">
            <button class="btn btn--secondary btn--lg" type="button" id="isBack" hidden>ย้อนกลับ</button>
            <span class="qf-hint grow" id="isSaveHint" aria-live="polite">เลือกไฟล์รายชื่อก่อน จึงจะไปขั้นถัดไปได้</span>
            <a class="btn btn--primary btn--lg" id="isToList" href="<?= Security::escape($appUrl) ?>/admin/students" hidden>ไปที่ทะเบียนนิสิต</a>
            <button class="btn btn--primary btn--lg" type="button" id="isNext" disabled>ถัดไป: ตรวจข้อมูล</button>
            <button class="btn btn--primary btn--lg" type="button" id="isSave" hidden>นำเข้า</button>
        </div>
    </div>

    <template id="isIcons">
        <?php foreach (['all' => 'users', 'ready' => 'check', 'done' => 'check', 'bad' => 'pencil', 'skip' => 'copy', 'ask' => 'upload'] as $key => $icon): ?>
            <span data-icon="<?= $key ?>"><?= ui_icon($icon, 20) ?></span>
        <?php endforeach; ?>
    </template>
    <template id="isPencil"><?= ui_icon('pencil', 20) ?></template>
    <template id="isTrash"><?= ui_icon('trash', 20) ?></template>
    <?php endif; ?>
</div>

<?php if ($canManage): ?>
<?php /* ---------- แก้ไขแถว ---------- */ ?>
<div class="modal si-edit" id="isEditModal" role="dialog" aria-modal="true" aria-labelledby="isEditTitle">
    <form class="modal__box" id="isEditForm" novalidate>
        <div class="modal__head si-edit__head">
            <span class="si-edit__icon" aria-hidden="true"><?= ui_icon('user', 24) ?></span>
            <div class="grow">
                <h2 id="isEditTitle">แก้ไขข้อมูลนิสิต</h2>
                <p class="muted" id="isEditSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="si-edit__body">
            <div class="alert alert--warning si-reasons" id="isEditError" role="alert" hidden><ul id="isEditReasons"></ul></div>
            <section class="si-edit__part" aria-labelledby="iePartUser">
                <h3 id="iePartUser">ข้อมูลนิสิต</h3>
                <div class="form-grid">
                <div class="field">
                    <label class="field__label" for="ieCode">รหัสนิสิต<span class="req">*</span></label>
                    <input class="input" id="ieCode" type="text" inputmode="numeric" maxlength="8" autocomplete="off" aria-describedby="ieCodeError ieCodeHint" aria-required="true">
                    <span class="field__error" id="ieCodeError" hidden></span>
                    <span class="field__hint" id="ieCodeHint">ตัวเลข 8 หลัก</span>
                </div>
                <div class="field">
                    <label class="field__label" for="ieName">ชื่อ-นามสกุล<span class="req">*</span></label>
                    <input class="input" id="ieName" type="text" maxlength="100" autocomplete="off" aria-describedby="ieNameError" aria-required="true">
                    <span class="field__error" id="ieNameError" hidden></span>
                </div>
                <div class="field span-2">
                    <label class="field__label" for="ieEmail">อีเมล<span class="req">*</span></label>
                    <input class="input" id="ieEmail" type="email" maxlength="254" autocomplete="off" aria-describedby="ieEmailError" aria-required="true">
                    <span class="field__error" id="ieEmailError" hidden></span>
                </div>
                </div>
            </section>
            <section class="si-edit__part" aria-labelledby="iePartProgram">
                <h3 id="iePartProgram">หลักสูตร</h3>
                <div class="form-grid">
                <div class="field span-2">
                    <label class="field__label" for="iePv">หลักสูตร (ฉบับ)<span class="req">*</span></label>
                    <select class="select" id="iePv" aria-describedby="iePvError"></select>
                    <span class="field__error" id="iePvError" hidden></span>
                </div>
                <div class="field">
                    <label class="field__label" for="ieYear">ปีที่เข้าศึกษา (พ.ศ.)<span class="req">*</span></label>
                    <input class="input" id="ieYear" type="text" inputmode="numeric" maxlength="4" autocomplete="off" aria-describedby="ieYearError">
                    <span class="field__error" id="ieYearError" hidden></span>
                </div>
                <div class="field">
                    <label class="field__label" for="ieLevel">ชั้นปี</label>
                    <select class="select" id="ieLevel" aria-describedby="ieLevelError"></select>
                    <span class="field__error" id="ieLevelError" hidden></span>
                </div>
                </div>
            </section>
            <details class="si-help si-edit__more" id="ieMore">
                <summary><span>ข้อมูลเพิ่มเติม <small>ไม่บังคับ</small></span><?= ui_icon('chev', 18) ?></summary>
                <div class="form-grid">
                <div class="field">
                    <label class="field__label" for="ieStarted">วันที่เริ่มเรียน</label>
                    <input class="input" id="ieStarted" type="text" placeholder="01/06/2569" autocomplete="off" aria-describedby="ieStartedError ieStartedHint">
                    <span class="field__error" id="ieStartedError" hidden></span>
                    <span class="field__hint" id="ieStartedHint">เว้นว่างเพื่อใช้วันที่นำเข้า</span>
                </div>
                <div class="field">
                    <label class="field__label" for="iePassword">รหัสผ่าน</label>
                    <input class="input" id="iePassword" type="text" autocomplete="off" aria-describedby="iePasswordError iePasswordHint">
                    <span class="field__error" id="iePasswordError" hidden></span>
                    <span class="field__hint" id="iePasswordHint">อย่างน้อย 6 ตัว · เว้นว่างให้ระบบสุ่ม</span>
                </div>
                <div class="field">
                    <label class="field__label" for="ieTerm">ภาคการศึกษา</label>
                    <select class="select" id="ieTerm" aria-describedby="ieTermError ieTermHint"></select>
                    <span class="field__error" id="ieTermError" hidden></span>
                    <span class="field__hint" id="ieTermHint">เลือกคู่กับรายวิชาที่จะลงทะเบียน</span>
                </div>
                <div class="field">
                    <label class="field__label" for="ieCourses">รายวิชา</label>
                    <input class="input" id="ieCourses" type="text" placeholder="IT401:1;IT402:1" autocomplete="off" aria-describedby="ieCoursesError ieCoursesHint">
                    <span class="field__error" id="ieCoursesError" hidden></span>
                    <span class="field__hint" id="ieCoursesHint">รหัสวิชา:กลุ่ม คั่นหลายวิชาด้วย ;</span>
                </div>
                </div>
            </details>
        </div>
        <div class="modal__foot si-edit__foot">
            <span class="field__hint grow">ไม่เปลี่ยนไฟล์ต้นฉบับ</span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="isEditSave">บันทึกการแก้ไข</button>
        </div>
    </form>
</div>

<?php /* ---------- นำเข้า: ยืนยัน กำลังบันทึก และผลลัพธ์ ---------- */ ?>
<div class="modal si-save" id="isSaveModal" role="dialog" aria-modal="true" aria-labelledby="isSaveTitle" aria-describedby="isSaveText">
    <div class="modal__box modal__box--sm" id="isSaveBox" data-state="ask">
        <div class="si-save__body">
            <span class="si-save__icon" id="isSaveIcon" aria-hidden="true"></span>
            <h2 id="isSaveTitle" tabindex="-1"></h2>
            <p id="isSaveText" aria-live="polite"></p>
            <dl class="si-save__list" id="isSaveList" hidden></dl>
        </div>
        <div class="modal__foot" id="isSaveFoot">
            <button class="btn btn--ghost" type="button" id="isSaveCancel" data-modal-close></button>
            <button class="btn btn--primary" type="button" id="isSaveOk"></button>
        </div>
    </div>
</div>
<?php endif; ?>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
