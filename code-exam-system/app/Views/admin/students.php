<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'นิสิต';
$pageScripts = ['/js/enroll-dialog.js', '/js/pages/admin-students.js', '/js/pages/admin-registry.js'];
require dirname(__DIR__) . '/includes/header.php';
$canManage   = Security::hasPermission('user.manage') || Security::hasAnyRole(['academic_staff']);
$canImport   = Security::hasAnyRole(['admin', 'academic_staff']);
$canEnroll   = Security::hasPermission('course.manage');

// ---------- ตัวเลขสรุป: [id, ชื่อ, ไอคอน] ----------
$kpis = [
    ['Total', 'นิสิตทั้งหมด', 'users'],
    ['Studying', 'กำลังศึกษา', 'school'],
    ['Suspended', 'พักการศึกษา', 'calendar'],
    ['Graduated', 'สำเร็จการศึกษา', 'check'],
    ['None', 'ยังไม่มีหลักสูตร', 'inbox'],
];
?>
<div class="at-page" id="adminStudents" data-manage="<?= $canManage ? '1' : '0' ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="home-head nw-head cat-head" aria-labelledby="asTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="asTitle">นิสิต</h1>
                <p class="home-head__date"><?= ui_icon('users', 18) ?><span><?= $canManage ? 'ทะเบียนนิสิต ชั้นปี การจบการศึกษา และรายชื่อในแต่ละรายวิชา' : 'เลือกภาคการศึกษาและรายวิชาเพื่อดูรายชื่อนิสิต' ?></span></p>
            </div>
            <div class="qbk-actions">
                <?php if ($canManage && $canImport): ?>
                    <a class="btn slc-head__btn" data-panel="panelReg" href="<?= Security::escape($appUrl) ?>/import/students"><?= ui_icon('file-plus', 18) ?> นำเข้าจาก Excel</a>
                <?php endif; ?>
                <?php if ($canEnroll): ?>
                    <button class="btn slc-head__btn" type="button" id="sEnroll" data-panel="panelRoster" aria-disabled="true"<?= $canManage ? ' hidden' : '' ?>><?= ui_icon('users', 18) ?> ลงทะเบียนนิสิตเข้ารายวิชา</button>
                <?php endif; ?>
            </div>
        </div>
        <?php if ($canManage): ?>
            <ul class="home-kpis cat-kpis" aria-label="สรุปสถานะนิสิต">
                <?php foreach ($kpis as [$key, $label, $icon]): ?>
                    <li class="cat-kpi"<?= $key === 'None' ? ' id="regNoneCard" hidden' : '' ?>>
                        <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                        <span class="home-kpi__text"><b id="reg<?= Security::escape($key) ?>">—</b><span id="reg<?= Security::escape($key) ?>Label"><?= Security::escape($label) ?></span></span>
                    </li>
                <?php endforeach; ?>
            </ul>
        <?php endif; ?>
    </section>

    <?php /* ---------- แท็บ ตัวกรอง และตาราง ---------- */ ?>
    <section class="home-sec qbk-sec cat-sheet as-sheet" aria-labelledby="asSheetTitle">
        <h2 class="sr-only" id="asSheetTitle">จัดการนิสิต</h2>
        <div class="cv-tabbar cat-tabbar cat-tabbar--formal">
            <div class="cv-tabs as-tabline" role="tablist" aria-label="จัดการนิสิต">
                <?php if ($canManage): ?>
                    <button type="button" role="tab" id="tabReg" aria-controls="panelReg" aria-selected="true"><?= ui_icon('users', 18) ?><span>ทะเบียนนิสิต</span></button>
                <?php endif; ?>
                <button type="button" role="tab" id="tabRoster" aria-controls="panelRoster" aria-selected="<?= $canManage ? 'false' : 'true' ?>"><?= ui_icon('book', 18) ?><span>รายชื่อตามรายวิชา</span></button>
                <?php if ($canManage): ?>
                    <button type="button" role="tab" id="tabHist" aria-controls="panelHist" aria-selected="false"><?= ui_icon('school', 18) ?><span>ประวัติเลื่อนชั้นและจบ</span></button>
                <?php endif; ?>
            </div>
        </div>

        <?php if ($canManage): ?>
            <?php /* ---------- ตัวกรองทะเบียน ---------- */ ?>
            <section class="card qb-filters qbk-filters" data-panel="panelReg" role="search" aria-label="ตัวกรองทะเบียนนิสิต">
                <label class="qb-filter" for="regProgram">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('school', 22) ?></span>
                    <span class="qb-filter__text"><b>หลักสูตร</b><select id="regProgram"><option value="">ทุกหลักสูตร</option></select></span>
                </label>
                <label class="qb-filter" for="regYear">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('layers', 22) ?></span>
                    <span class="qb-filter__text"><b>ชั้นปี</b><select id="regYear"><option value="">ทุกชั้นปี</option></select></span>
                </label>
                <label class="qb-filter" for="regStatus">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('tag', 22) ?></span>
                    <span class="qb-filter__text"><b>สถานะ</b><select id="regStatus"><option value="">ทุกสถานะ</option></select></span>
                </label>
                <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="regSearch" placeholder="ชื่อ อีเมล หรือรหัสนิสิต" autocomplete="off"></label>
            </section>
        <?php endif; ?>

        <?php /* ---------- ตัวกรองรายชื่อ ---------- */ ?>
        <section class="card qb-filters qbk-filters" data-panel="panelRoster" role="search" aria-label="ตัวกรองรายชื่อตามรายวิชา"<?= $canManage ? ' hidden' : '' ?>>
                <label class="qb-filter" for="sTerm">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
                    <span class="qb-filter__text"><b>ภาคการศึกษา</b><select id="sTerm"><option value="">กำลังโหลด…</option></select></span>
                </label>
                <label class="qb-filter" for="sOffering">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('book', 22) ?></span>
                    <span class="qb-filter__text"><b>รายวิชา</b><select id="sOffering" disabled><option value="">เลือกภาคการศึกษาก่อน</option></select></span>
                </label>
                <label class="qb-filter" for="sSection">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('users', 22) ?></span>
                    <span class="qb-filter__text"><b>กลุ่มเรียน</b><select id="sSection" disabled><option value="">ทุกกลุ่ม</option></select></span>
                </label>
            <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิตในรายวิชา</span><input type="search" id="sSearch" placeholder="ชื่อหรือรหัสนิสิต" autocomplete="off"></label>
        </section>

        <?php if ($canManage): ?>
        <?php /* ---------- ทะเบียนนิสิต ---------- */ ?>
        <section id="panelReg" role="tabpanel" aria-labelledby="tabReg" class="as-panel">
            <div class="alert alert--danger" id="arError" role="alert" hidden><b></b></div>
            <div class="qb-bulk" id="regBulk" role="region" aria-label="จัดการหลายคน" hidden>
                <b id="regBulkCount" aria-live="polite"></b>
                <button class="btn qb-bulk__btn" type="button" data-bulk="activate">เปิดบัญชี</button>
                <button class="btn qb-bulk__btn" type="button" data-bulk="deactivate">ปิดบัญชี</button>
                <button class="btn qb-bulk__btn" type="button" id="regBulkClear">ยกเลิกการเลือก</button>
            </div>
            <label class="as-all"><input type="checkbox" id="regAllMobile"> เลือกทุกคนที่แสดง</label>
            <div class="table-wrap">
                <table class="table qb-table cat-table cat-table--students">
                    <thead>
                        <tr>
                            <th scope="col"><label class="as-pick"><input type="checkbox" id="regAll" aria-label="เลือกทุกคนที่แสดง"> นิสิต</label></th>
                            <th scope="col">รหัสนิสิต</th>
                            <th scope="col">หลักสูตร</th>
                            <th scope="col" class="center">ชั้นปี</th>
                            <th scope="col" class="center">ปีที่เข้า</th>
                            <th scope="col">สถานะ</th>
                            <th scope="col" class="center">จัดการ</th>
                        </tr>
                    </thead>
                    <tbody id="regRows" aria-live="polite"></tbody>
                </table>
            </div>
            <div class="ex-foot">
                <span id="regCount"></span>
                <button class="btn btn--secondary btn--sm" type="button" id="regMore" hidden>แสดงเพิ่ม</button>
            </div>
        </section>
        <?php endif; ?>

        <?php /* ---------- รายชื่อตามรายวิชา ---------- */ ?>
        <section id="panelRoster" role="tabpanel" aria-labelledby="tabRoster" class="as-panel" <?= $canManage ? 'hidden' : '' ?>>
            <?php if (!$canManage): ?>
            <p class="as-note"><?= ui_icon('lock', 18) ?> ทะเบียนนิสิตและการเลื่อนชั้นปีใช้ได้เฉพาะผู้ดูแลระบบและเจ้าหน้าที่วิชาการ</p>
            <?php endif; ?>
            <div id="studentList" aria-live="polite"><div class="empty"><?= ui_icon('users', 40) ?><b>เลือกรายวิชาเพื่อดูรายชื่อนิสิต</b></div></div>
        </section>

        <?php if ($canManage): ?>
        <?php /* ---------- ประวัติเลื่อนชั้นและจบการศึกษา ---------- */ ?>
        <section id="panelHist" role="tabpanel" aria-labelledby="tabHist" class="as-panel" hidden>
            <div class="table-wrap">
                <table class="table qb-table cat-table cat-table--history">
                    <thead>
                        <tr>
                            <th scope="col">วันที่บันทึก</th>
                            <th scope="col">หลักสูตร</th>
                            <th scope="col">ภาคเรียนที่มีผล</th>
                            <th scope="col" class="center">การเปลี่ยนแปลง</th>
                            <th scope="col" class="center">จำนวนนิสิต</th>
                            <th scope="col">ผู้ดำเนินการ · หมายเหตุ</th>
                        </tr>
                    </thead>
                    <tbody id="histRows" aria-live="polite"></tbody>
                </table>
            </div>
        </section>
        <?php endif; ?>
    </section>
</div>

<?php if ($canEnroll) { require dirname(__DIR__) . '/includes/enroll-modal.php'; } ?>

<?php if ($canManage): ?>
<template id="asEye"><?= ui_icon('eye', 20) ?></template>
<?php /* ---------- รายละเอียดนิสิต ---------- */ ?>
<div class="modal" id="stModal" role="dialog" aria-modal="true" aria-labelledby="stTitle">
    <div class="modal__box as-detail">
        <div class="modal__head">
            <div class="au-user grow">
                <span class="au-avatar" id="stAvatar" aria-hidden="true"></span>
                <div>
                    <h2 id="stTitle">นิสิต</h2>
                    <p class="muted" id="stSub"></p>
                </div>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="stError" role="alert" hidden><b></b></div>
        <div id="stBody" aria-live="polite"></div>
        <div class="modal__foot">
            <button class="btn btn--secondary" type="button" id="stAddEnroll">+ เพิ่มการลงทะเบียนหลักสูตร</button>
            <span class="grow"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
        </div>
    </div>
</div>

<?php /* ---------- ฟอร์มลงทะเบียนหลักสูตร ---------- */ ?>
<div class="modal" id="enModal" role="dialog" aria-modal="true" aria-labelledby="enTitle">
    <form class="modal__box" id="enForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="enTitle">แก้ไขการลงทะเบียน</h2>
                <p class="muted" id="enSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="enError" role="alert" hidden><b></b></div>
        <div class="form-grid">
            <div class="field span-2" id="enProgramField">
                <label class="field__label" for="enProgram">หลักสูตร (รุ่น)<span class="req">*</span></label>
                <select class="select" id="enProgram"></select>
            </div>
            <div class="field">
                <label class="field__label" for="enYear">ชั้นปีปัจจุบัน<span class="req">*</span></label>
                <select class="select" id="enYear"></select>
                <span class="field__hint" id="enYearHint" hidden>ชั้นปีนับตามปีที่เข้าศึกษา ระบบเลื่อนให้อัตโนมัติเมื่อปิดภาค 2 ของทุกปีการศึกษา</span>
            </div>
            <div class="field">
                <label class="field__label" for="enStatus">สถานะ<span class="req">*</span></label>
                <select class="select" id="enStatus"></select>
            </div>
            <div class="field">
                <label class="field__label" for="enAdmission">ปีที่เข้าศึกษา (พ.ศ.)<span class="req">*</span></label>
                <input class="input" id="enAdmission" type="number" min="2500" max="2700" inputmode="numeric">
            </div>
            <div class="field">
                <label class="field__label" for="enStarted">วันที่เริ่มศึกษา</label>
                <input class="input" id="enStarted" type="date">
            </div>
            <div class="field" id="enGradField">
                <label class="field__label" for="enGraduated">วันที่สำเร็จการศึกษา</label>
                <input class="input" id="enGraduated" type="date">
                <span class="field__hint">บันทึกตามผลจากงานทะเบียนมหาวิทยาลัย</span>
            </div>
        </div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="enSave">บันทึก</button>
        </div>
    </form>
</div>

<?php /* ---------- รายวิชาที่ลงเรียน ---------- */ ?>
<template id="asTrash"><?= ui_icon('trash', 18) ?></template>
<div class="modal" id="cyModal" role="dialog" aria-modal="true" aria-labelledby="cyTitle">
    <div class="modal__box cy">
        <div class="modal__head">
            <div class="grow">
                <h2 id="cyTitle">จัดรายวิชาที่ลงเรียน</h2>
                <p class="muted" id="cySub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="cyError" role="alert" hidden><b></b></div>
        <div class="field">
            <label class="field__label" for="cyTerm">ภาคการศึกษา</label>
            <select class="select" id="cyTerm"></select>
        </div>
        <ul class="cy-list" id="cyList" aria-live="polite" aria-label="รายวิชาในภาคนี้"></ul>
        <fieldset class="cy-add" id="cyAdd">
            <legend>เพิ่มรายวิชา</legend>
            <div class="field">
                <label class="field__label" for="cyCourse">รายวิชาที่เปิดสอน</label>
                <select class="select" id="cyCourse"></select>
            </div>
            <div class="field">
                <label class="field__label" for="cySection">กลุ่ม</label>
                <select class="select" id="cySection" disabled></select>
            </div>
            <button class="btn btn--secondary" type="button" id="cyPut" disabled>เพิ่ม</button>
        </fieldset>
        <div class="modal__foot">
            <span class="muted grow" id="cySum" aria-live="polite"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="button" id="cySave" disabled>บันทึก</button>
        </div>
    </div>
</div>
<?php endif; ?>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
