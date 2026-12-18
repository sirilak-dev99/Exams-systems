<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'จัดการชุดสอบ';
$pageTitle   = 'คุมสอบ';
$pageScripts = ['/js/pages/exam-proctor.js'];
require dirname(__DIR__) . '/includes/header.php';

$examId = (int)($_GET['proctor'] ?? 0);
?>
<div class="pc" id="examProctor" data-exam="<?= $examId ?>">
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/exams">← จัดการชุดสอบ</a> › <span id="pcCrumb">คุมสอบ</span></nav>
    <div class="alert alert--danger" id="pcError" role="alert" hidden><b></b></div>

    <div id="pcBody" hidden>
        <?php /* ---------- แบนเนอร์ ---------- */ ?>
        <section class="greet pc-hero" aria-labelledby="pcTitle">
            <svg class="pc-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
            <span class="pc-hero__icon" aria-hidden="true"><?= ui_icon('shield', 36) ?></span>
            <div class="pc-hero__text">
                <span class="pc-eyebrow">ห้องคุมสอบ <span class="badge" id="pcStatus"></span></span>
                <h1 id="pcTitle">คุมสอบ</h1>
                <ul class="pc-meta" id="pcMeta" aria-label="รายละเอียดการสอบ"></ul>
            </div>
            <div class="pc-clock" id="pcClockBox" role="timer" aria-live="off">
                <span id="pcClockLabel">เวลาสอบ</span>
                <b id="pcClock">—</b>
                <small id="pcWindow"></small>
            </div>
        </section>

        <div class="pc-grid">
            <?php /* ---------- รหัสเข้าสอบ ---------- */ ?>
            <section class="card pc-code" id="pcCodeBox" aria-labelledby="pcCodeTitle">
                <div class="pc-card__head">
                    <span class="pc-card__icon" aria-hidden="true"><?= ui_icon('lock', 22) ?></span>
                    <div class="grow">
                        <h2 id="pcCodeTitle">รหัสเข้าสอบ</h2>
                        <p>แจ้งรหัสนี้ให้นิสิตในห้องสอบ ใช้ทั้งตอนเริ่มสอบและตอนกลับเข้าสอบ</p>
                    </div>
                    <button class="btn btn--primary" type="button" id="pcNewCode"><?= ui_icon('refresh', 18) ?> สร้างรหัสใหม่</button>
                </div>
                <div class="pc-code__list" id="pcCodes" aria-live="polite"></div>
            </section>

            <?php /* ---------- เครื่องมือ ---------- */ ?>
            <section class="card pc-tools-card" aria-labelledby="pcToolsTitle">
                <div class="pc-card__head">
                    <span class="pc-card__icon" aria-hidden="true"><?= ui_icon('gear', 22) ?></span>
                    <h2 id="pcToolsTitle" class="grow">เครื่องมือผู้คุมสอบ</h2>
                </div>
                <div class="pc-tools-list">
                    <button class="pc-tool" type="button" id="pcLink"><?= ui_icon('link', 20) ?><span><b>คัดลอกลิงก์เข้าสอบ</b><small>ส่งให้นิสิตเปิดเข้าห้องสอบ</small></span></button>
                    <button class="pc-tool" type="button" id="pcCtrlOpen"><?= ui_icon('bolt', 20) ?><span><b>สั่งการระหว่างสอบ</b><small>ต่อเวลา พักการสอบ หรือบังคับออก</small></span></button>
                    <button class="pc-tool" type="button" id="pcFixOpen"><?= ui_icon('pencil', 20) ?><span><b>แก้ข้อสอบระหว่างสอบ</b><small>เปลี่ยนเป็นฉบับใหม่ ใช้กับทุกคนทันที</small></span></button>
                    <a class="pc-tool" id="pcDetail" href="#"><?= ui_icon('eye', 20) ?><span><b>รายละเอียดชุดสอบ</b><small>เงื่อนไข ข้อสอบ และสิทธิ์สอบ</small></span></a>
                </div>
                <button class="btn btn--danger btn--block" type="button" id="pcClose"><?= ui_icon('lock', 18) ?> ปิดการสอบ</button>
            </section>
        </div>

        <?php /* ---------- ตัวเลขสรุป ---------- */ ?>
        <section class="card pc-stats" aria-label="สรุปผู้เข้าสอบ">
            <ul class="cs-tiles pc-stats__row">
                <li class="cs-tile cs-tile--blue"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('play', 18) ?></span><span class="cs-tile__label">กำลังทำ</span></span><b id="pcLive">0</b></li>
                <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('check', 18) ?></span><span class="cs-tile__label">ส่งแล้ว</span></span><b id="pcDone">0</b></li>
                <li class="cs-tile cs-tile--sun"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('clip', 18) ?></span><span class="cs-tile__label">ยังไม่เข้าสอบ</span></span><b id="pcWait">0</b></li>
                <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('users', 18) ?></span><span class="cs-tile__label">มีสิทธิ์สอบ</span></span><b id="pcAll">0</b></li>
            </ul>
            <div class="pc-progress">
                <div class="pc-progress__bar" aria-hidden="true"><span class="pc-progress__done" id="pcBarDone"></span><span class="pc-progress__live" id="pcBarLive"></span></div>
                <span id="pcProgressText">ส่งแล้ว 0 จาก 0 คน</span>
            </div>
        </section>

        <?php /* ---------- รายชื่อนิสิต ---------- */ ?>
        <section class="ed-panel ed-panel--flush" aria-labelledby="pcListTitle">
            <div class="ed-panel__head">
                <h2 id="pcListTitle">นิสิตในห้องสอบ</h2>
                <div class="pc-tools">
                    <select class="select" id="pcSection" aria-label="กลุ่มเรียน"><option value="">ทุกกลุ่ม</option></select>
                    <input class="input" type="search" id="pcSearch" placeholder="ค้นหาชื่อหรือรหัสนิสิต" aria-label="ค้นหานิสิต">
                </div>
            </div>
            <div class="qf-chips er-chips" id="pcChips" role="group" aria-label="กรองตามสถานะ"></div>
            <div class="table-wrap">
                <table class="table qb-table">
                    <thead><tr><th scope="col">นิสิต</th><th scope="col">กลุ่ม</th><th scope="col">สถานะ</th><th scope="col">ครั้งที่</th><th scope="col" class="center">ตอบแล้ว</th><th scope="col">เวลา</th><th scope="col" class="center">คะแนน</th><th scope="col"><span class="sr-only">สั่งการ</span></th></tr></thead>
                    <tbody id="pcRows"></tbody>
                </table>
            </div>
            <div class="ex-foot"><span id="pcCount" aria-live="polite"></span><span class="muted" id="pcUpdated"></span></div>
        </section>
        <p class="qf-hint" id="pcFoot">ข้อมูลในหน้านี้อัปเดตเองทุก 10 วินาที</p>

        <?php /* ---------- ประวัติแก้ข้อสอบ ---------- */ ?>
        <section class="ed-panel" aria-labelledby="pcEvTitle">
            <h2 id="pcEvTitle">ประวัติการสั่งการระหว่างสอบ</h2>
            <ul class="er-history" id="pcEvents" aria-live="polite"></ul>
        </section>

        <section class="ed-panel" aria-labelledby="pcRelTitle">
            <h2 id="pcRelTitle">ประวัติการแก้ข้อสอบระหว่างสอบ</h2>
            <ul class="er-history" id="pcReleases"></ul>
        </section>
    </div>
</div>

<?php /* ---------- แก้ข้อสอบระหว่างสอบ ---------- */ ?>
<div class="modal" id="pcFixModal" role="dialog" aria-modal="true" aria-labelledby="pcFixTitle">
    <form class="modal__box" id="pcFixForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="pcFixTitle">แก้ข้อสอบระหว่างสอบ</h2>
                <p class="muted">เปลี่ยนข้อในชุดสอบเป็นฉบับใหม่ของข้อสอบเดิม ไม่ต้องปิดชุดสอบ · ระบบเก็บฉบับเดิม ผู้แก้ เวลา และเหตุผล</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="pcFixError" role="alert" hidden><b></b></div>
        <div class="field">
            <label class="field__label" for="pcFixQ">ข้อที่จะแก้<span class="req">*</span></label>
            <select class="select" id="pcFixQ"></select>
        </div>
        <div class="field">
            <label class="field__label" for="pcFixVer">ใช้ฉบับ<span class="req">*</span></label>
            <select class="select" id="pcFixVer" aria-describedby="pcFixVerHint"></select>
            <small class="qf-hint" id="pcFixVerHint"></small>
            <a class="er-link" id="pcFixEdit" href="#" aria-describedby="pcFixEditHint">แก้ไขข้อสอบเพื่อสร้างฉบับใหม่ →</a>
            <small class="qf-hint" id="pcFixEditHint">บันทึกแล้วระบบพากลับมาที่หน้านี้ให้เลือกฉบับใหม่ต่อได้เลย</small>
        </div>
        <div class="field">
            <label class="field__label" for="pcFixReason">เหตุผล<span class="req">*</span></label>
            <input class="input" id="pcFixReason" maxlength="255" placeholder="เช่น ตัวเลือก ค. พิมพ์หน่วยผิด" aria-describedby="pcFixReasonError">
            <small class="field__error" id="pcFixReasonError" hidden></small>
        </div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="pcFixSave">ใช้กับทุกคนทันที</button>
        </div>
    </form>
</div>

<?php /* ---------- สั่งการระหว่างสอบ ---------- */ ?>
<div class="modal" id="pcCtrlModal" role="dialog" aria-modal="true" aria-labelledby="pcCtrlTitle">
    <form class="modal__box" id="pcCtrlForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="pcCtrlTitle">สั่งการระหว่างสอบ</h2>
                <p class="muted" id="pcCtrlSub">มีผลเฉพาะนิสิตที่กำลังทำข้อสอบอยู่</p>
            </div>
            <button class="modal__close" type="button" data-ctrl-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="pcCtrlError" role="alert" hidden><b></b></div>
        <fieldset class="pc-acts">
            <legend class="field__label">ต้องการทำอะไร</legend>
            <label class="pc-act"><input type="radio" name="pcAct" value="extend_time" checked><span><b>ต่อเวลา</b><small>เพิ่มเวลาสอบให้นิสิต</small></span></label>
            <label class="pc-act"><input type="radio" name="pcAct" value="pause"><span><b>พักการสอบ</b><small>ล็อกหน้าข้อสอบชั่วคราวตามจำนวนนาที</small></span></label>
            <label class="pc-act"><input type="radio" name="pcAct" value="resume"><span><b>ให้สอบต่อ</b><small>ปลดล็อกที่พักไว้ทันที</small></span></label>
            <label class="pc-act"><input type="radio" name="pcAct" value="force_exit"><span><b>บังคับออก</b><small>นิสิตต้องกรอกรหัสเข้าสอบใหม่เพื่อกลับเข้า คำตอบเดิมยังอยู่</small></span></label>
            <label class="pc-act pc-act--danger"><input type="radio" name="pcAct" value="close_early"><span><b>ส่งข้อสอบทันที</b><small>ส่งคำตอบที่ทำไว้แทนนิสิต ทำต่อไม่ได้</small></span></label>
        </fieldset>
        <div class="form-grid form-grid--2">
            <div class="field">
                <label class="field__label" for="pcCtrlScope">ใช้กับ</label>
                <select class="select" id="pcCtrlScope"></select>
            </div>
            <div class="field" id="pcCtrlMinWrap">
                <label class="field__label" for="pcCtrlMin">จำนวนนาที<span class="req">*</span></label>
                <input class="input" id="pcCtrlMin" type="number" min="1" max="600" step="1" value="10" inputmode="numeric" aria-describedby="pcCtrlMinError">
                <span class="field__error" id="pcCtrlMinError" hidden></span>
            </div>
        </div>
        <div class="field">
            <label class="field__label" for="pcCtrlReason">เหตุผล<span class="req">*</span></label>
            <input class="input" id="pcCtrlReason" maxlength="255" placeholder="เช่น ไฟดับในห้องสอบ 10 นาที" aria-describedby="pcCtrlReasonError">
            <span class="field__error" id="pcCtrlReasonError" hidden></span>
        </div>
        <p class="pc-ctrl-sum" id="pcCtrlSum" aria-live="polite"></p>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-ctrl-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="pcCtrlSave">ยืนยัน</button>
        </div>
    </form>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
