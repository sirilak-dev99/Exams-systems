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
        <?php /* ---------- หัวคุมสอบ ---------- */ ?>
        <section class="pc-hero" aria-labelledby="pcClock">
            <div class="pc-hero__main">
                <span class="pc-hero__sub" id="pcSub"></span>
                <h1 id="pcClock"></h1>
                <span class="pc-hero__meta" id="pcMeta"></span>
            </div>
            <div class="pc-hero__side">
                <div class="pc-code" id="pcCodeBox" hidden>
                    <div>
                        <span id="pcCodeScope">รหัสเข้าสอบ</span>
                        <b id="pcCode">—</b>
                        <span id="pcCodeLeft"></span>
                    </div>
                    <button class="btn btn--secondary btn--sm" type="button" id="pcNewCode">สร้างรหัสใหม่</button>
                </div>
                <div class="pc-actions">
                    <button class="btn btn--ghost-light" type="button" id="pcLink">คัดลอกลิงก์เข้าสอบ</button>
                    <button class="btn btn--ghost-light" type="button" id="pcFixOpen">แก้ข้อสอบระหว่างสอบ</button>
                    <a class="btn btn--ghost-light" id="pcDetail" href="#">รายละเอียดชุดสอบ</a>
                    <button class="btn btn--danger" type="button" id="pcClose">ปิดการสอบ</button>
                </div>
            </div>
        </section>

        <?php /* ---------- ตัวเลขสรุป ---------- */ ?>
        <section class="pc-stats" aria-label="สรุปผู้เข้าสอบ">
            <div class="pc-stat pc-stat--live"><span>กำลังทำ</span><b id="pcLive">0</b></div>
            <div class="pc-stat pc-stat--done"><span>ส่งแล้ว</span><b id="pcDone">0</b></div>
            <div class="pc-stat pc-stat--wait"><span>ยังไม่เข้าสอบ</span><b id="pcWait">0</b></div>
            <div class="pc-stat"><span>มีสิทธิ์สอบ</span><b id="pcAll">0</b></div>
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
                <table class="table">
                    <thead><tr><th scope="col">นิสิต</th><th scope="col">กลุ่ม</th><th scope="col">สถานะ</th><th scope="col">ครั้งที่</th><th scope="col">ส่งเมื่อ</th><th scope="col" class="center">คะแนน</th></tr></thead>
                    <tbody id="pcRows"></tbody>
                </table>
            </div>
            <div class="ex-foot"><span id="pcCount" aria-live="polite"></span><span class="muted" id="pcUpdated"></span></div>
        </section>
        <p class="qf-hint" id="pcFoot">นิสิตที่หลุดหรือออกจากหน้าสอบ กลับเข้าด้วยรหัสเข้าสอบที่แสดงด้านบน · สร้างรหัสใหม่แล้วรหัสเดิมใช้ไม่ได้ทันที · ข้อมูลอัปเดตทุก 10 วินาที</p>

        <?php /* ---------- ประวัติแก้ข้อสอบ ---------- */ ?>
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
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
