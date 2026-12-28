<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ชุดสอบ';
$pageTitle   = 'คุมสอบ';
$pageScripts = ['/js/pages/exam-proctor.js'];
require dirname(__DIR__) . '/includes/header.php';

$examId = (int)($_GET['proctor'] ?? 0);
$kpis = [
    ['in_progress', 'pcLive', 'play',  'กำลังทำ',      ''],
    ['submitted',   'pcDone', 'check', 'ส่งแล้ว',      'qb-stat--ok'],
    ['not_taken',   'pcWait', 'clip',  'ยังไม่เข้าสอบ', ''],
    ['',            'pcAll',  'users', 'มีสิทธิ์สอบ',   ''],
    ['watch',       'pcWatch', 'eye',  'ควรจับตา',     ''],
];
?>
<div class="pc" id="examProctor" data-exam="<?= $examId ?>">
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/exams">← ชุดสอบ</a> › <span id="pcCrumb">คุมสอบ</span></nav>
    <div class="alert alert--danger" id="pcError" role="alert" hidden><b></b></div>

    <div id="pcBody" hidden>
        <?php /* ---------- แบนเนอร์ ---------- */ ?>
        <header class="home-head nw-head rh-banner pc-banner" aria-labelledby="pcTitle">
            <div class="nw-head__top">
                <div class="home-head__text">
                    <h1 id="pcTitle">คุมสอบ</h1>
                    <p class="home-head__date"><?= ui_icon('shield', 18) ?><span>ห้องคุมสอบ</span> <span class="badge" id="pcStatus"></span></p>
                    <ul class="pc-meta" id="pcMeta" aria-label="รายละเอียดการสอบ"></ul>
                </div>
                <div class="pc-clock" id="pcClockBox" role="timer" aria-live="off">
                    <span id="pcClockLabel">เวลาสอบ</span>
                    <b id="pcClock">—</b>
                    <small id="pcWindow"></small>
                </div>
            </div>
            <ul class="home-kpis pc-kpis" aria-label="สรุปผู้เข้าสอบ · กดเพื่อกรองรายชื่อ">
                <?php foreach ($kpis as [$st, $id, $icon, $label, $mod]): ?>
                    <li><button class="qbk-kpi <?= $mod ?>" type="button" data-pc-st="<?= $st ?>">
                        <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                        <span class="home-kpi__text"><b id="<?= $id ?>">0</b><span><?= Security::escape($label) ?></span></span>
                    </button></li>
                <?php endforeach; ?>
            </ul>
        </header>

        <div class="pc-grid">
            <?php /* ---------- รหัสเข้าสอบ ---------- */ ?>
            <section class="home-sec pc-code" id="pcCodeBox" aria-labelledby="pcCodeTitle">
                <div class="home-sec__head">
                    <h2 id="pcCodeTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('lock', 18) ?></span>รหัสเข้าสอบ</h2>
                    <button class="btn btn--primary btn--sm" type="button" id="pcNewCode"><?= ui_icon('refresh', 18) ?> สร้างรหัสใหม่</button>
                </div>
                <p class="pc-code__hint">แจ้งรหัสนี้ให้นิสิตในห้องสอบ ใช้ทั้งตอนเริ่มสอบและตอนกลับเข้าสอบ</p>
                <div class="pc-code__list" id="pcCodes" aria-live="polite"></div>
            </section>

            <?php /* ---------- เครื่องมือ ---------- */ ?>
            <section class="home-sec pc-tools-card" aria-labelledby="pcToolsTitle">
                <div class="home-sec__head">
                    <h2 id="pcToolsTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('gear', 18) ?></span>เครื่องมือผู้คุมสอบ</h2>
                    <button class="btn btn--danger btn--sm" type="button" id="pcClose"><?= ui_icon('lock', 18) ?> ปิดการสอบ</button>
                </div>
                <div class="pc-tools-list">
                    <button class="pc-tool" type="button" id="pcLink"><?= ui_icon('link', 20) ?><span><b>คัดลอกลิงก์เข้าสอบ</b><small>ส่งให้นิสิตเปิดเข้าห้องสอบ</small></span></button>
                    <button class="pc-tool" type="button" id="pcCtrlOpen"><?= ui_icon('bolt', 20) ?><span><b>สั่งการระหว่างสอบ</b><small>ต่อเวลา พักการสอบ หรือบังคับออก</small></span></button>
                    <button class="pc-tool" type="button" id="pcFixOpen"><?= ui_icon('pencil', 20) ?><span><b>แก้ข้อสอบระหว่างสอบ</b><small>เปลี่ยนเป็นฉบับใหม่ ใช้กับทุกคนทันที</small></span></button>
                    <a class="pc-tool" id="pcDetail" href="#"><?= ui_icon('eye', 20) ?><span><b>รายละเอียดชุดสอบ</b><small>เงื่อนไข ข้อสอบ และสิทธิ์สอบ</small></span></a>
                </div>
            </section>
        </div>

        <?php /* ---------- รายชื่อนิสิต ---------- */ ?>
        <section class="home-sec qbk-sec" id="pcListCard" aria-labelledby="pcListTitle">
            <div class="home-sec__head">
                <h2 id="pcListTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('users', 18) ?></span>นิสิตในห้องสอบ</h2>
                <div class="pc-tools">
                    <select class="select" id="pcSection" aria-label="กลุ่มเรียน"><option value="">ทุกกลุ่ม</option></select>
                    <select class="select" id="pcSort" aria-label="เรียงลำดับ"><option value="">เรียงตามสถานะ</option><option value="away">ออกนอกหน้าสอบ มาก → น้อย</option></select>
                    <input class="input" type="search" id="pcSearch" placeholder="ค้นหาชื่อหรือรหัสนิสิต" aria-label="ค้นหานิสิต">
                </div>
            </div>
            <div class="pc-progress">
                <div class="pc-progress__bar" aria-hidden="true"><span class="pc-progress__done" id="pcBarDone"></span><span class="pc-progress__live" id="pcBarLive"></span></div>
                <span id="pcProgressText">ส่งแล้ว 0 จาก 0 คน</span>
            </div>
            <div class="qf-chips er-chips" id="pcChips" role="group" aria-label="กรองตามสถานะ"></div>
            <div class="table-wrap">
                <table class="table qb-table">
                    <thead><tr><th scope="col">นิสิต</th><th scope="col">กลุ่ม</th><th scope="col">สถานะ</th><th scope="col">ครั้งที่</th><th scope="col" class="center">ตอบแล้ว</th><th scope="col">ออกนอกหน้าสอบ</th><th scope="col">เวลา</th><th scope="col" class="center">คะแนน</th><th scope="col"><span class="sr-only">สั่งการ</span></th></tr></thead>
                    <tbody id="pcRows"></tbody>
                </table>
            </div>
            <div class="ex-foot"><span id="pcCount" aria-live="polite"></span><span class="muted" id="pcUpdated"></span></div>
        </section>
        <p class="qf-hint" id="pcFoot">ข้อมูลในหน้านี้อัปเดตเองทุก 10 วินาที · ควรจับตา = ออกนอกหน้าสอบ 3 ครั้งขึ้นไป หรือรวมตั้งแต่ 1 นาที</p>

        <?php /* ---------- ประวัติแก้ข้อสอบ ---------- */ ?>
        <div class="pc-grid">
        <section class="home-sec" aria-labelledby="pcEvTitle">
            <div class="home-sec__head"><h2 id="pcEvTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('bolt', 18) ?></span>ประวัติการสั่งการ</h2></div>
            <ul class="er-history" id="pcEvents" aria-live="polite"></ul>
        </section>

        <section class="home-sec" aria-labelledby="pcRelTitle">
            <div class="home-sec__head"><h2 id="pcRelTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('pencil', 18) ?></span>ประวัติการแก้ข้อสอบ</h2></div>
            <ul class="er-history" id="pcReleases"></ul>
        </section>
        </div>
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

<?php /* ---------- รายละเอียดรายคน ---------- */ ?>
<div class="modal" id="pcSeeModal" role="dialog" aria-modal="true" aria-labelledby="pcSeeTitle">
    <div class="modal__box pc-see">
        <div class="modal__head">
            <div class="grow">
                <h2 id="pcSeeTitle">นิสิต</h2>
                <p class="muted" id="pcSeeSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="pcSeeError" role="alert" hidden><b></b></div>
        <dl class="pc-see__facts" id="pcSeeFacts"></dl>
        <section aria-labelledby="pcSeeLogTitle">
            <h3 id="pcSeeLogTitle">ลำดับเหตุการณ์</h3>
            <ul class="pc-see__types" id="pcSeeTypes"></ul>
            <ol class="pc-see__log" id="pcSeeLog"></ol>
            <p class="muted" id="pcSeeMore" hidden></p>
        </section>
        <p class="pc-see__note">ใช้เป็นข้อสังเกต ไม่ใช่หลักฐานทุจริต · การแจ้งเตือนหรือสายเข้าก็ถูกนับได้ และระบบบันทึกเมื่อนิสิตกลับเข้าหน้าสอบ</p>
        <div class="modal__foot">
            <button class="btn btn--secondary" type="button" id="pcSeeCtrl" hidden>สั่งการรายคน</button>
            <span class="grow"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
        </div>
    </div>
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
