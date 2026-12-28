<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'นำเข้าข้อมูล';
$pageScripts = ['/js/pages/import-students.js'];
require dirname(__DIR__) . '/includes/header.php';
$maxImportMb = class_exists('SystemSettingModel') ? SystemSettingModel::getInt('max_import_file_mb', 10) : 10;

$canManage = Security::hasAnyRole(['admin', 'academic_staff']);

// ---------- รูปแบบไฟล์ (ตาม /api/import/students): [คอลัมน์, ชื่อ, ความหมาย, จำเป็น] ----------
$importColumns = [
    ['student_code',        'รหัสนิสิต',        'ตัวเลข 8 หลัก ไม่ซ้ำกับในระบบ',                            true],
    ['email',               'อีเมล',            'อีเมลที่ถูกรูปแบบ ไม่เกิน 254 ตัวอักษร ไม่ซ้ำกับในระบบ',   true],
    ['display_name',        'ชื่อ-นามสกุล',     '1–100 ตัวอักษร',                                           true],
    ['password',            'รหัสผ่าน',         'อย่างน้อย 6 ตัวอักษร · เว้นว่าง = ระบบสุ่มรหัสผ่านชั่วคราวให้', false],
    ['program_versions_id', 'รหัสฉบับหลักสูตร', 'เลขรหัสฉบับหลักสูตร (ดูด้านล่าง) · เว้นว่าง = ใช้ค่าที่เลือกในขั้นที่ 1', false],
    ['admission_year',      'ปีที่เข้าศึกษา',   'ปี พ.ศ. ตั้งแต่ 2500 · เว้นว่าง = ใช้ค่าเริ่มต้นที่กรอกไว้', false],
    ['current_year_level',  'ชั้นปี',           '1–8 · เว้นว่าง = 1',                                       false],
    ['started_at',          'วันที่เริ่มเรียน', 'เช่น 2023-06-01, 01/06/2023 หรือ 01/06/2566 (วัน/เดือน/ปี) · เว้นว่าง = วันที่นำเข้า', false],
    ['academic_terms_id',   'รหัสภาคการศึกษา',  'ภาคที่จะลงทะเบียนรายวิชา · ต้องใส่คู่กับคอลัมน์ courses',   false],
    ['courses',             'รายวิชา',          'รหัสวิชา:กลุ่ม คั่นด้วย ; เช่น IT401:1;IT402:1 · เว้นว่าง = ไม่ลงรายวิชา', false],
];

// ---------- ขั้นตอน ----------
$steps = [
    1 => ['เลือกไฟล์', 'ตั้งค่าเริ่มต้น แล้วเลือกไฟล์รายชื่อนิสิต'],
    2 => ['ตรวจข้อมูล', 'ดูว่าแถวไหนพร้อมนำเข้า แถวไหนต้องแก้ก่อน'],
    3 => ['เสร็จสิ้น', 'ผลการนำเข้าและรหัสผ่านชั่วคราว'],
];
$thisYear = (int)date('Y') + 543;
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
                    <span class="eb-set__name">ไฟล์ตัวอย่าง</span>
                    <span class="eb-set__hint">ยังไม่มีไฟล์ ให้เริ่มจากไฟล์นี้</span>
                </div>
                <div class="eb-set__body si-body">
                    <a class="btn btn--secondary si-template" id="isTemplate" href="#"><?= ui_icon('download', 18) ?> ดาวน์โหลดไฟล์ตัวอย่าง (.csv)</a>
                    <details class="si-help">
                        <summary><?= ui_icon('list', 18) ?><span>ดูว่าแต่ละคอลัมน์ใส่อะไร</span></summary>
                        <div class="si-help__body">
                            <p class="field__hint">แถวแรกเป็นหัวคอลัมน์ ใช้ชื่อภาษาอังกฤษตามนี้</p>
                            <dl class="iq-cols">
                                <?php foreach ($importColumns as [$col, $th, $label, $required]): ?>
                                    <div>
                                        <dt><code><?= Security::escape($col) ?></code><?= $required ? '<span class="iq-cols__req">จำเป็น</span>' : '' ?><span class="iq-cols__th"><?= Security::escape($th) ?></span></dt>
                                        <dd><?= Security::escape($label) ?></dd>
                                    </div>
                                <?php endforeach; ?>
                            </dl>
                            <h3 class="is-pv-title">รหัสฉบับหลักสูตร (program_versions_id)</h3>
                            <ul class="is-pv-list" id="isPvList" aria-live="polite"><li class="muted">กำลังโหลด…</li></ul>
                        </div>
                    </details>
                </div>
            </div>
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">ค่าเริ่มต้น</span>
                    <span class="eb-set__hint">ใช้กับแถวที่เว้นคอลัมน์นั้นไว้ในไฟล์</span>
                </div>
                <div class="eb-set__body si-body">
                    <div class="is-defaults">
                        <div class="field">
                            <label class="field__label" for="isPv">หลักสูตร</label>
                            <select class="select" id="isPv"><option value="">ไม่ลงทะเบียนหลักสูตร (ระบุในไฟล์แทน)</option></select>
                        </div>
                        <div class="field">
                            <label class="field__label" for="isYear">ปีที่เข้าศึกษา (พ.ศ.)</label>
                            <input class="input" type="number" id="isYear" min="2500" max="2700" step="1" inputmode="numeric" value="<?= $thisYear ?>">
                        </div>
                    </div>
                    <p class="field__hint">แถวที่ไม่มีหลักสูตรจะสร้างเฉพาะบัญชี ไม่บันทึกปีที่เข้าและชั้นปี</p>
                </div>
            </div>
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">ไฟล์รายชื่อ</span>
                    <span class="eb-set__hint">เลือกแล้วระบบตรวจให้ทันที ยังไม่บันทึก</span>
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
                    <p class="iq-progress" id="isProgress" aria-live="polite"></p>
                </div>
            </div>
        </div>

        <?php /* ---------- ขั้นที่ 2 ตรวจข้อมูล และขั้นที่ 3 เสร็จสิ้น ---------- */ ?>
        <div id="isReview" hidden>
            <div class="si-done" id="isDone" role="status" hidden>
                <span class="eb-done__icon" id="isDoneIcon" aria-hidden="true"></span>
                <div>
                    <b id="isDoneTitle"></b>
                    <p id="isDoneText"></p>
                </div>
            </div>
            <div class="si-pass" id="isPassBox" hidden>
                <?= ui_icon('lock', 24) ?>
                <div class="grow">
                    <b id="isPassTitle"></b>
                    <span id="isPassText">แสดงครั้งเดียว ถ้าออกจากหน้านี้แล้วจะเปิดดูอีกไม่ได้</span>
                </div>
                <button class="btn btn--primary" type="button" id="isPasswords"><?= ui_icon('download', 18) ?> <span id="isPasswordsText">ดาวน์โหลดรหัสผ่าน</span></button>
            </div>
            <div class="si-pending" id="isPending"><?= ui_icon('lock', 18) ?><span>ยังไม่ได้บันทึกเข้าระบบ · ไฟล์ <b id="isFileName"></b></span></div>
            <div class="si-stats" id="isStats" role="group" aria-label="กรองตามผลการตรวจ"></div>
            <div class="table-wrap">
                <table class="table qb-table cat-table cat-table--import">
                    <thead><tr><th scope="col" class="center">แถว</th><th scope="col">นิสิต</th><th scope="col">รหัสนิสิต</th><th scope="col">หลักสูตร</th><th scope="col">ปีที่เข้า · ชั้นปี</th><th scope="col">สถานะ</th></tr></thead>
                    <tbody id="isRows"></tbody>
                </table>
            </div>
        </div>

        <?php /* ---------- ปุ่ม ---------- */ ?>
        <div class="eb-actions" id="isActions" hidden>
            <button class="btn btn--secondary btn--lg" type="button" id="isBack">เลือกไฟล์ใหม่</button>
            <span class="qf-hint grow" id="isSaveHint" aria-live="polite"></span>
            <a class="btn btn--primary btn--lg" id="isToList" href="<?= Security::escape($appUrl) ?>/admin/students" hidden>ไปที่ทะเบียนนิสิต</a>
            <button class="btn btn--primary btn--lg" type="button" id="isSave">นำเข้า</button>
        </div>
    </div>
    <?php endif; ?>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
