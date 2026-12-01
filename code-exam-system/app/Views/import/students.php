<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'นำเข้าข้อมูล';
$pageScripts = ['/js/pages/import-students.js'];
require dirname(__DIR__) . '/includes/header.php';

$canManage = Security::hasPermission('user.manage');

// ---------- รูปแบบไฟล์: [คอลัมน์, หัวภาษาไทย, ความหมาย, จำเป็น, ตัวอย่าง] ----------
$importColumns = [
    ['student_code',   'รหัสนิสิต',      'รหัสนิสิต 8 หลัก (ไม่ซ้ำ)',           true,  '66160001'],
    ['display_name',   'ชื่อ-นามสกุล',   'ไม่เกิน 100 ตัวอักษร',                true,  'นางสาวกมลวรรณ ศรีสุข'],
    ['email',          'อีเมล',          'อีเมลมหาวิทยาลัย (ไม่ซ้ำ)',            true,  '66160001@go.buu.ac.th'],
    ['program_code',   'รหัสหลักสูตร',   'รหัสหลักสูตรที่มีในระบบ',              true,  'BNS'],
    ['version_no',     'ฉบับหลักสูตร',   'ฉบับที่ของหลักสูตร',                   true,  '2'],
    ['admission_year', 'ปีที่เข้าศึกษา', 'ปี พ.ศ.',                              true,  '2566'],
    ['year_level',     'ชั้นปี',         'ชั้นปีปัจจุบัน 1–8 (เว้นว่าง = 1)',     false, '1'],
];
?>
<div class="iq" id="importStudents" data-columns='<?= Security::escape(json_encode(array_map(static fn (array $c): array => [$c[0], $c[1], $c[3], $c[4]], $importColumns), JSON_UNESCAPED_UNICODE)) ?>'>
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <div class="qf-head">
        <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/admin/students">จัดการนิสิต</a> › นำเข้ารายชื่อนิสิต</nav>
        <h1>นำเข้ารายชื่อนิสิตจาก Excel</h1>
        <p class="iq-sub">สร้างบัญชีนิสิตและลงทะเบียนเข้าหลักสูตรครั้งละหลายคน · นิสิตที่มีบัญชีอยู่แล้วจะถูกข้าม ไม่ทับข้อมูลเดิม</p>
    </div>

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
            <h2>1. รหัสผ่านเริ่มต้นของบัญชีใหม่</h2>
            <div class="is-pass" role="radiogroup" aria-label="รหัสผ่านเริ่มต้น">
                <label class="is-radio"><input type="radio" name="isPassMode" value="code" checked> ใช้รหัสนิสิตเป็นรหัสผ่าน</label>
                <label class="is-radio"><input type="radio" name="isPassMode" value="fixed"> กำหนดรหัสเดียวกันทุกคน</label>
                <div class="field" id="isPassField" hidden>
                    <label class="field__label" for="isPass">รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)</label>
                    <input class="input" type="text" id="isPass" minlength="6" autocomplete="off" aria-describedby="isPassError">
                    <span class="field__error" id="isPassError" hidden></span>
                </div>
            </div>
            <hr class="iq-hr">
            <h2>2. เลือกไฟล์รายชื่อ</h2>
            <label class="iq-drop" id="isDrop" for="isFile">
                <?= ui_icon('upload', 36) ?>
                <b>ลากไฟล์มาวางตรงนี้</b>
                <span class="muted">หรือ</span>
                <span class="btn btn--primary">เลือกไฟล์จากเครื่อง</span>
                <span class="qf-hint">Excel (.xlsx) หรือ .csv · ใช้ชีตแรก · ครั้งละไม่เกิน 1,000 คน</span>
                <input type="file" id="isFile" accept=".xlsx,.csv" class="sr-only">
            </label>
            <p class="iq-progress" id="isProgress" aria-live="polite"></p>
        </section>

        <aside class="ed-panel iq-example" aria-labelledby="isExTitle">
            <h2 id="isExTitle">รูปแบบคอลัมน์ในไฟล์</h2>
            <p class="muted">แถวแรกเป็นหัวคอลัมน์ ใช้ชื่อภาษาไทยหรืออังกฤษก็ได้</p>
            <div class="table-wrap">
                <table class="table is-cols">
                    <thead><tr><th scope="col">หัวคอลัมน์</th><th scope="col">ความหมาย</th></tr></thead>
                    <tbody>
                        <?php foreach ($importColumns as [$col, $th, $label, $required]): ?>
                            <tr>
                                <td class="nowrap"><b><?= Security::escape($th) ?></b><?= $required ? '<span class="req">*</span>' : '' ?><small class="block muted code"><?= Security::escape($col) ?></small></td>
                                <td><?= Security::escape($label) ?></td>
                            </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
            <p class="qf-hint" id="isPrograms" aria-live="polite">กำลังโหลดรหัสหลักสูตร…</p>
            <button class="btn btn--secondary btn--block" type="button" id="isTemplate"><?= ui_icon('file', 18) ?> ดาวน์โหลดไฟล์ตัวอย่าง (.csv)</button>
        </aside>
    </div>

    <?php /* ---------- ขั้นที่ 2 ---------- */ ?>
    <section class="ed-panel ed-panel--flush" id="isReview" hidden aria-labelledby="isReviewTitle">
        <div class="ed-panel__head">
            <div>
                <h2 id="isReviewTitle">ตรวจก่อนนำเข้า</h2>
                <p id="isReviewSub"></p>
            </div>
            <button class="btn btn--ghost btn--sm" type="button" id="isBack">← เลือกไฟล์ใหม่</button>
        </div>
        <div class="alert alert--success" id="isDone" role="status" tabindex="-1" hidden><b></b><span></span></div>
        <div class="table-wrap">
            <table class="table iq-table">
                <thead><tr><th scope="col">แถว</th><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-นามสกุล / อีเมล</th><th scope="col">หลักสูตร</th><th scope="col">ปีเข้า · ชั้นปี</th><th scope="col">ผล</th></tr></thead>
                <tbody id="isRows"></tbody>
            </table>
        </div>
        <div class="iq-save">
            <span class="qf-hint grow" id="isSaveHint" aria-live="polite"></span>
            <a class="btn btn--secondary" id="isToList" href="<?= Security::escape($appUrl) ?>/admin/students" hidden>ไปที่ทะเบียนนิสิต</a>
            <button class="btn btn--primary" type="button" id="isSave">นำเข้า</button>
        </div>
    </section>
    <?php endif; ?>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
