<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'จัดการนิสิต';
$pageScripts = ['/js/pages/admin-students.js', '/js/pages/admin-registry.js'];
require dirname(__DIR__) . '/includes/header.php';
$canManage = Security::hasPermission('user.manage');
?>
<div id="adminStudents" data-manage="<?= $canManage ? '1' : '0' ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero stu-hero" aria-labelledby="asTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('users', 34) ?></span>
        <div class="greet__text">
            <h1 id="asTitle">จัดการนิสิต</h1>
            <p>ทะเบียนนิสิต หลักสูตรที่สังกัด ชั้นปี การเลื่อนชั้นปี การจบการศึกษา และรายชื่อในแต่ละรายวิชา</p>
        </div>
        <div class="hub-hero__actions">
            <?php if ($canManage): ?>
                <button class="btn btn--primary" type="button" id="asPromote"><?= ui_icon('arrow', 20) ?> เลื่อนชั้นปี / จบการศึกษา</button>
            <?php endif; ?>
            <a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/import/students"><?= ui_icon('file-plus', 20) ?> นำเข้าจาก Excel</a>
        </div>
    </section>

    <?php /* ---------- แท็บ ---------- */ ?>
    <div class="tabs as-tabs" role="tablist" aria-label="จัดการนิสิต">
        <?php if ($canManage): ?>
            <button type="button" role="tab" id="tabReg" aria-controls="panelReg" aria-selected="true">ทะเบียนนิสิต</button>
        <?php endif; ?>
        <button type="button" role="tab" id="tabRoster" aria-controls="panelRoster" aria-selected="<?= $canManage ? 'false' : 'true' ?>">รายชื่อตามรายวิชา</button>
        <?php if ($canManage): ?>
            <button type="button" role="tab" id="tabHist" aria-controls="panelHist" aria-selected="false">ประวัติเลื่อนชั้นและจบการศึกษา</button>
        <?php endif; ?>
    </div>

    <?php if ($canManage): ?>
    <?php /* ---------- ทะเบียนนิสิต ---------- */ ?>
    <section id="panelReg" role="tabpanel" aria-labelledby="tabReg" class="as-panel">
        <div class="alert alert--danger" id="arError" role="alert" hidden><b></b></div>
        <div class="card qb-stats au-stats" id="regStats" aria-label="สรุปสถานะนิสิต"></div>
         <?php /* ---------- ตัวกรองทะเบียน ---------- */ ?>
        <section class="card qb-filters" role="search" aria-label="ตัวกรองทะเบียนนิสิต">
            <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="regSearch" placeholder="ชื่อ อีเมล หรือรหัสนิสิต" autocomplete="off"></label>
            <label class="qb-filter" for="regProgram">
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('school', 22) ?></span>
                <span class="qb-filter__text"><b>หลักสูตร</b><select id="regProgram"><option value="">ทุกหลักสูตร</option></select></span>
            </label>
            <label class="qb-filter" for="regYear">
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('layers', 22) ?></span>
                <span class="qb-filter__text"><b>ชั้นปี</b><select id="regYear"><option value="">ทุกชั้นปี</option></select></span>
            </label>
            <label class="qb-filter" for="regStatus">
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('check', 22) ?></span>
                <span class="qb-filter__text"><b>สถานะ</b><select id="regStatus"><option value="">ทุกสถานะ</option></select></span>
            </label>
        </section>
        <div class="card card--flush">
            <div class="table-wrap">
                <table class="table qb-table">
                    <thead>
                        <tr>
                            <th scope="col">นิสิต</th>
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
        </div>
    </section>
    <?php endif; ?>

    <?php /* ---------- รายชื่อตามรายวิชา ---------- */ ?>
    <section id="panelRoster" role="tabpanel" aria-labelledby="tabRoster" class="as-panel" <?= $canManage ? 'hidden' : '' ?>>
        <?php if (!$canManage): ?>
            <p class="as-note"><?= ui_icon('lock', 18) ?> ทะเบียนนิสิตและการเลื่อนชั้นปีต้องใช้สิทธิ์ "จัดการบัญชีผู้ใช้" ติดต่อผู้ดูแลระบบหากต้องการใช้งาน</p>
        <?php endif; ?>
        <?php /* ---------- ตัวกรองรายชื่อ ---------- */ ?>
        <section class="card qb-filters" role="search" aria-label="ตัวกรองรายชื่อตามรายวิชา">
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
        <div class="card card--flush">
             <div class="card__head ex-head">
                <h2><?= ui_icon('users', 24) ?> รายชื่อนิสิตในรายวิชา</h2>
                <?php if (Security::hasPermission('course.manage')): ?>
                    <div class="as-roster-enroll">
                        <a class="btn btn--primary" id="sEnroll" href="#" aria-disabled="true"><?= ui_icon('users', 18) ?> ลงทะเบียนนิสิตเข้ารายวิชา</a>
                    </div>
                <?php endif; ?>
            </div>
            <div id="studentList" aria-live="polite"><div class="empty"><?= ui_icon('users', 40) ?><b>เลือกรายวิชาเพื่อดูรายชื่อนิสิต</b></div></div>
        </div>
    </section>

    <?php if ($canManage): ?>
    <?php /* ---------- ประวัติเลื่อนชั้นและจบการศึกษา ---------- */ ?>
    <section id="panelHist" role="tabpanel" aria-labelledby="tabHist" class="as-panel" hidden>
        <div class="card card--flush">
            <div class="table-wrap">
                <table class="table qb-table">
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
        </div>
    </section>
    <?php endif; ?>
</div>

<?php if ($canManage): ?>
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
            </div>
        </div>
        <div class="as-yearchange" id="enYearChange" hidden>
            <p><b>มีการเปลี่ยนชั้นปี</b> ระบบจะบันทึกลงประวัติชั้นปีของนิสิต</p>
            <div class="form-grid">
                <div class="field">
                    <label class="field__label" for="enTerm">มีผลตั้งแต่ภาคเรียน<span class="req">*</span></label>
                    <select class="select" id="enTerm"></select>
                </div>
                <div class="field">
                    <label class="field__label" for="enReason">เหตุผล</label>
                    <input class="input" id="enReason" maxlength="255" placeholder="เช่น ซ้ำชั้น ลาพักกลับเข้าศึกษา">
                </div>
            </div>
        </div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="enSave">บันทึก</button>
        </div>
    </form>
</div>

<?php /* ---------- เลื่อนชั้นปี / จบการศึกษา ---------- */ ?>
<div class="modal" id="prModal" role="dialog" aria-modal="true" aria-labelledby="prTitle">
    <form class="modal__box as-promote" id="prForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="prTitle">เลื่อนชั้นปี / บันทึกจบการศึกษา</h2>
                <p class="muted">ทำกับนิสิตสถานะ "กำลังศึกษา" ทั้งรุ่นในครั้งเดียว · ชั้นปี 4 ขึ้นไปเลือกได้ว่าจบการศึกษาหรือเรียนต่อปีถัดไป</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="prError" role="alert" hidden><b></b></div>
        <div class="alert alert--success" id="prDone" role="status" hidden><b></b></div>
        <div class="form-grid">
            <div class="field span-2">
                <label class="field__label" for="prProgram">หลักสูตร (รุ่น)<span class="req">*</span></label>
                <select class="select" id="prProgram"></select>
            </div>
            <div class="field">
                <label class="field__label" for="prFrom">นิสิตชั้นปี<span class="req">*</span></label>
                <select class="select" id="prFrom"></select>
            </div>
            <div class="field">
                <label class="field__label" for="prTo">ผลการเลื่อนชั้น<span class="req">*</span></label>
                <select class="select" id="prTo"></select>
            </div>
            <div class="field span-2" id="prTermField">
                <label class="field__label" for="prTerm"><span id="prTermLabel">มีผลตั้งแต่ภาคเรียน</span><span class="req">*</span></label>
                <select class="select" id="prTerm"></select>
            </div>
            <div class="field span-2" id="prDateField" hidden>
                <label class="field__label" for="prDate">วันที่สำเร็จการศึกษา<span class="req">*</span></label>
                <input class="input" type="date" id="prDate" aria-describedby="prDateError">
                <span class="field__error" id="prDateError" hidden></span>
            </div>
        </div>
        <p class="as-rule" id="prRule"><?= ui_icon('school', 18) ?><span></span></p>
        <fieldset class="as-pick">
            <legend class="field__label"><span id="prLegend">นิสิตที่จะเลื่อนชั้น</span> <span id="prCount" class="muted"></span></legend>
            <div class="as-pick__bar">
                <label class="check as-pick__all"><input type="checkbox" id="prAll" checked><span><b>เลือกทั้งหมด</b><small id="prAllHint">เอาเครื่องหมายออกสำหรับนิสิตที่ไม่เลื่อนชั้น</small></span></label>
                <label class="sr-only" for="prAdmission">ปีที่เข้า</label>
                <select class="select as-pick__filter" id="prAdmission"><option value="">ทุกปีที่เข้า</option></select>
            </div>
            <div class="as-pick__list" id="prList" aria-live="polite"></div>
        </fieldset>
        <div class="field" id="prNoteField">
            <label class="field__label" for="prNote">หมายเหตุ</label>
            <input class="input" id="prNote" maxlength="255" placeholder="เช่น เลื่อนชั้นปีประจำปีการศึกษา 2569">
        </div>
        <div class="modal__foot">
            <span class="muted grow" id="prProgress" aria-live="polite"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
            <button class="btn btn--primary" type="submit" id="prSave">เลื่อนชั้นปี</button>
        </div>
    </form>
</div>
<?php endif; ?>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
