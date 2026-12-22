<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'นำเข้าข้อมูล';
$pageScripts = ['/js/pages/import-courses.js'];
require dirname(__DIR__) . '/includes/header.php';
$maxImportMb = class_exists('SystemSettingModel') ? SystemSettingModel::getInt('max_import_file_mb', 10) : 10;

$canManage = Security::hasPermission('course.manage');

// ---------- รูปแบบไฟล์: [คอลัมน์, ความหมาย, จำเป็น] ----------
$importColumns = [
    ['code',              'รหัสวิชา ไม่ซ้ำ ไม่เกิน 20 ตัวอักษร',                    true],
    ['name',              'ชื่อวิชา ไม่เกิน 150 ตัวอักษร',                          true],
    ['course_groups_id',  'เลขที่กลุ่มวิชาในระบบ (ใส่ช่องนี้หรือช่องถัดไป)',          false],
    ['course_group_name', 'ชื่อกลุ่มวิชา ถ้ายังไม่มีในระบบจะสร้างกลุ่มใหม่ให้',        false],
    ['program_versions_id', 'รหัสฉบับหลักสูตรที่จะผูกวิชาเข้าไป (ดูด้านล่าง) · เว้นว่าง = ใช้ค่าที่เลือกในขั้นที่ 1', false],
    ['year_level',        'ชั้นปีที่เรียนในหลักสูตร 1–8',                           false],
    ['semester_no',       'ภาคเรียนที่ 1–3',                                        false],
    ['is_required',       '1 = วิชาบังคับ · 0 = วิชาเลือก · เว้นว่าง = วิชาบังคับ',  false],
];
?>
<div class="iq" id="importCourses" data-max-mb="<?= (int)$maxImportMb ?>">
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/import">← นำเข้าข้อมูล</a> › นำเข้ารายวิชา</nav>
    <?php $banner = ['id' => 'icTitle', 'icon' => 'upload', 'title' => 'นำเข้ารายวิชาจาก Excel', 'text' => 'เพิ่มรายวิชาหลายรายการพร้อมกันและผูกเข้าแผนการเรียนของหลักสูตรได้ในไฟล์เดียว รหัสวิชาที่มีอยู่แล้วจะไม่ถูกทับ']; require dirname(__DIR__) . '/includes/page-banner.php'; ?>

    <?php if (!$canManage): ?>
        <div class="alert" role="note"><?= ui_icon('lock', 22) ?><div><b>บัญชีนี้ไม่มีสิทธิ์จัดการรายวิชา</b><span>การนำเข้ารายวิชาต้องใช้สิทธิ์ "จัดการรายวิชา" กรุณาติดต่อผู้ดูแลระบบ</span></div></div>
    <?php else: ?>

    <ol class="iq-steps" aria-label="ขั้นตอน">
        <li id="icStep1" class="is-current"><span>1</span> เลือกไฟล์</li>
        <li id="icStep2"><span>2</span> ตรวจแล้วนำเข้า</li>
    </ol>

    <div class="alert alert--danger" id="icError" role="alert" hidden><b></b></div>

    <?php /* ---------- ขั้นที่ 1 ---------- */ ?>
    <div class="iq-layout" id="icPick">
        <section class="ed-panel iq-main">
            <div class="form-section">
            <h3 class="form-section__head"><span class="form-section__num" aria-hidden="true">1</span>ค่าเริ่มต้น</h3>
            <p class="form-section__hint">ใช้กับแถวที่เว้นคอลัมน์นั้นไว้ในไฟล์</p>
            <div class="is-defaults">
                <div class="field">
                    <label class="field__label" for="icPv">หลักสูตร</label>
                    <select class="select" id="icPv"><option value="">ไม่ผูกหลักสูตร (ระบุในไฟล์แทน)</option></select>
                </div>
                <div class="field">
                    <label class="field__label" for="icGroup">กลุ่มวิชา</label>
                    <select class="select" id="icGroup"><option value="">ไม่กำหนด (ระบุในไฟล์)</option></select>
                </div>
            </div>
            <p class="field__hint">แถวที่ไม่มีหลักสูตรจะสร้างเฉพาะรายวิชา ไม่ผูกแผนการเรียน และรหัสวิชาที่มีอยู่แล้วจะถูกข้าม</p>
            </div>
            <div class="form-section">
            <h3 class="form-section__head"><span class="form-section__num" aria-hidden="true">2</span>เลือกไฟล์รายวิชา</h3>
            <label class="iq-drop" id="icDrop" for="icFile">
                <?= ui_icon('upload', 36) ?>
                <b>ลากไฟล์มาวางตรงนี้</b>
                <span class="muted">หรือ</span>
                <span class="btn btn--secondary">เลือกไฟล์จากเครื่อง</span>
                <span class="field__hint">Excel (.xlsx) หรือ .csv · ใช้ชีตแรก · ไม่เกิน <?= (int)$maxImportMb ?> MB</span>
                <input type="file" id="icFile" accept=".xlsx,.csv" class="sr-only">
            </label>
            <p class="iq-progress" id="icProgress" aria-live="polite"></p>
            </div>
        </section>

        <aside class="ed-panel iq-example" aria-labelledby="icExTitle">
            <h2 id="icExTitle">รูปแบบไฟล์</h2>
            <p class="field__hint">แถวแรกเป็นหัวคอลัมน์ ใช้ชื่อภาษาอังกฤษตามนี้ เริ่มจากไฟล์ตัวอย่างจะง่ายที่สุด</p>
            <a class="btn btn--secondary btn--block" href="<?= Security::escape($appUrl) ?>/api/import/courses/template" download><?= ui_icon('file', 18) ?> ดาวน์โหลดไฟล์ตัวอย่าง (.csv)</a>
            <dl class="iq-cols">
                <?php foreach ($importColumns as [$col, $label, $required]): ?>
                    <div>
                        <dt><code><?= Security::escape($col) ?></code><?= $required ? '<span class="iq-cols__req">จำเป็น</span>' : '' ?></dt>
                        <dd><?= Security::escape($label) ?></dd>
                    </div>
                <?php endforeach; ?>
            </dl>
            <h3 class="is-pv-title">รหัสฉบับหลักสูตร (program_versions_id)</h3>
            <ul class="is-pv-list" id="icPvList" aria-live="polite"><li class="muted">กำลังโหลด…</li></ul>
        </aside>
    </div>

    <?php /* ---------- ขั้นที่ 2 ---------- */ ?>
    <section class="ed-panel ed-panel--flush" id="icReview" hidden aria-labelledby="icReviewTitle">
        <div class="ed-panel__head">
            <div>
                <h2 id="icReviewTitle">ผลการตรวจไฟล์</h2>
                <p id="icReviewSub"></p>
            </div>
            <button class="btn btn--ghost btn--sm" type="button" id="icBack">← เลือกไฟล์ใหม่</button>
        </div>
        <div class="alert alert--success" id="icDone" role="status" tabindex="-1" hidden><b></b><span></span></div>
        <div class="table-wrap">
            <table class="table iq-table">
                <thead><tr><th scope="col">แถว</th><th scope="col">รหัสวิชา</th><th scope="col">ชื่อวิชา</th><th scope="col">กลุ่มวิชา</th><th scope="col">หลักสูตร · ชั้นปี · ภาค</th><th scope="col">ผล</th></tr></thead>
                <tbody id="icRows"></tbody>
            </table>
        </div>
        <div class="iq-save">
            <span class="qf-hint grow" id="icSaveHint" aria-live="polite"></span>
            <a class="btn btn--secondary" id="icToList" href="<?= Security::escape($appUrl) ?>/courses?catalog=1" hidden>ไปที่รายวิชา</a>
            <button class="btn btn--primary" type="button" id="icSave">นำเข้า</button>
        </div>
    </section>
    <?php endif; ?>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
