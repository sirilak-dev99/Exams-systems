<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'นำเข้าข้อมูล';
$pageScripts = ['/js/pages/import-students.js'];
require dirname(__DIR__) . '/includes/header.php';
$maxImportMb = class_exists('SystemSettingModel') ? SystemSettingModel::getInt('max_import_file_mb', 10) : 10;

$canManage = Security::hasPermission('user.manage');

// ---------- รูปแบบไฟล์ (ตาม /api/import/students): [คอลัมน์, ชื่อ, ความหมาย, จำเป็น] ----------
$importColumns = [
    ['student_code',        'รหัสนิสิต',        'ตัวเลข 8 หลัก ไม่ซ้ำกับในระบบ',                            true],
    ['email',               'อีเมล',            'อีเมลที่ถูกรูปแบบ ไม่เกิน 254 ตัวอักษร ไม่ซ้ำกับในระบบ',   true],
    ['display_name',        'ชื่อ-นามสกุล',     '1–100 ตัวอักษร',                                           true],
    ['password',            'รหัสผ่าน',         'อย่างน้อย 6 ตัวอักษร · เว้นว่าง = ระบบสุ่มรหัสผ่านชั่วคราวให้', false],
    ['program_versions_id', 'รหัสฉบับหลักสูตร', 'เลขรหัสฉบับหลักสูตร (ดูด้านล่าง) · เว้นว่าง = ใช้ค่าที่เลือกในขั้นที่ 1', false],
    ['admission_year',      'ปีที่เข้าศึกษา',   'ปี พ.ศ. ตั้งแต่ 2500 · เว้นว่าง = ใช้ค่าที่กรอกในขั้นที่ 1', false],
    ['current_year_level',  'ชั้นปี',           '1–8 · เว้นว่าง = 1',                                       false],
    ['started_at',          'วันที่เริ่มเรียน', 'เช่น 2023-06-01, 01/06/2023 หรือ 01/06/2566 (วัน/เดือน/ปี) · เว้นว่าง = วันที่นำเข้า', false],
];
$thisYear = (int)date('Y') + 543;
?>
<div class="iq" id="importStudents" data-max-mb="<?= (int)$maxImportMb ?>">
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/admin/students">← นิสิต</a> › นำเข้ารายชื่อนิสิต</nav>
    <?php $banner = ['id' => 'isTitle', 'icon' => 'upload', 'title' => 'นำเข้ารายชื่อนิสิตจาก Excel', 'text' => 'สร้างบัญชีนิสิตและลงทะเบียนเข้าหลักสูตรครั้งละหลายคน ระบบตรวจไฟล์ก่อนบันทึก อีเมลหรือรหัสนิสิตที่มีอยู่แล้วจะถูกข้าม ไม่ทับข้อมูลเดิม']; require dirname(__DIR__) . '/includes/page-banner.php'; ?>

    <?php if (!$canManage): ?>
        <div class="alert" role="note"><?= ui_icon('lock', 22) ?><div><b>บัญชีนี้ไม่มีสิทธิ์จัดการผู้ใช้</b><span>การนำเข้านิสิตต้องใช้สิทธิ์ "จัดการผู้ใช้" กรุณาติดต่อผู้ดูแลระบบ</span></div></div>
    <?php else: ?>

    <ol class="iq-steps" aria-label="ขั้นตอน">
        <li id="isStep1" class="is-current"><span>1</span> เลือกไฟล์</li>
        <li id="isStep2"><span>2</span> ตรวจแล้วนำเข้า</li>
    </ol>

    <div class="alert alert--danger" id="isError" role="alert" hidden><b></b></div>

    <?php /* ---------- ขั้นที่ 1 ---------- */ ?>
    <div class="iq-layout" id="isPick">
        <section class="ed-panel iq-main">
            <div class="form-section">
            <h3 class="form-section__head"><span class="form-section__num" aria-hidden="true">1</span>ค่าเริ่มต้น</h3>
            <p class="form-section__hint">ใช้กับแถวที่เว้นคอลัมน์นั้นไว้ในไฟล์</p>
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
            <p class="field__hint">ถ้าไม่กรอกปีที่เข้าศึกษา ระบบใช้ปี พ.ศ. ปัจจุบัน · แถวที่ไม่มีหลักสูตรจะสร้างเฉพาะบัญชี ไม่บันทึกปีที่เข้า ชั้นปี และวันที่เริ่มเรียน</p>
            <p class="field__hint">แถวที่เว้นรหัสผ่านไว้ ระบบจะสุ่มรหัสผ่านชั่วคราวให้ และแสดงครั้งเดียวหลังนำเข้าเสร็จ</p>
            </div>
            <div class="form-section">
            <h3 class="form-section__head"><span class="form-section__num" aria-hidden="true">2</span>เลือกไฟล์รายชื่อ</h3>
            <label class="iq-drop" id="isDrop" for="isFile">
                <?= ui_icon('upload', 36) ?>
                <b>ลากไฟล์มาวางตรงนี้</b>
                <span class="muted">หรือ</span>
                <span class="btn btn--secondary">เลือกไฟล์จากเครื่อง</span>
                <span class="field__hint">Excel (.xlsx) หรือ .csv · ใช้ชีตแรก · ไม่เกิน <?= (int)$maxImportMb ?> MB</span>
                <input type="file" id="isFile" accept=".xlsx,.csv" class="sr-only">
            </label>
            <p class="iq-progress" id="isProgress" aria-live="polite"></p>
            </div>
        </section>

        <aside class="ed-panel iq-example" aria-labelledby="isExTitle">
            <h2 id="isExTitle">รูปแบบไฟล์</h2>
            <p class="field__hint">แถวแรกเป็นหัวคอลัมน์ ใช้ชื่อภาษาอังกฤษตามนี้ เริ่มจากไฟล์ตัวอย่างจะง่ายที่สุด</p>
            <a class="btn btn--secondary btn--block" id="isTemplate" href="#"><?= ui_icon('file', 18) ?> ดาวน์โหลดไฟล์ตัวอย่าง (.csv)</a>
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
        </aside>
    </div>

    <?php /* ---------- ขั้นที่ 2 ---------- */ ?>
    <section class="ed-panel ed-panel--flush" id="isReview" hidden aria-labelledby="isReviewTitle">
        <div class="ed-panel__head">
            <div>
                <h2 id="isReviewTitle">ผลการตรวจไฟล์</h2>
                <p id="isReviewSub"></p>
            </div>
            <button class="btn btn--ghost btn--sm" type="button" id="isBack">← เลือกไฟล์ใหม่</button>
        </div>
        <div class="alert alert--success" id="isDone" role="status" tabindex="-1" hidden><b></b><span></span></div>
        <div class="table-wrap">
            <table class="table iq-table">
                <thead><tr><th scope="col">แถว</th><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-นามสกุล / อีเมล</th><th scope="col">หลักสูตร</th><th scope="col">ปีเข้า · ชั้นปี · วันที่เริ่ม</th><th scope="col">ผล</th></tr></thead>
                <tbody id="isRows"></tbody>
            </table>
        </div>
        <div class="iq-save">
            <span class="qf-hint grow" id="isSaveHint" aria-live="polite"></span>
            <button class="btn btn--primary" type="button" id="isPasswords" hidden></button>
            <a class="btn btn--secondary" id="isToList" href="<?= Security::escape($appUrl) ?>/admin/students" hidden>ไปที่ทะเบียนนิสิต</a>
            <button class="btn btn--primary" type="button" id="isSave">นำเข้า</button>
        </div>
    </section>
    <?php endif; ?>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
