<?php
// ---------- ค่าพื้นฐาน ----------
$programs    = $programs ?? [];
$crumbTitle  = 'หลักสูตรและรายวิชา';
$pageScripts = ['/js/pages/program-new.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อความ ----------
$statusLabels = ['active' => 'ใช้งาน', 'inactive' => 'ปิดใช้งาน', 'archived' => 'จัดเก็บแล้ว'];
$steps = [
    1 => ['รายละเอียดหลักสูตร', 'ชื่อ รหัส และฉบับแรกของหลักสูตร'],
    2 => ['กลุ่มวิชา', 'หลักสูตรนี้แบ่งรายวิชาเป็นกลุ่มอะไรบ้าง'],
    3 => ['รายวิชา', 'ใส่รายวิชาของแต่ละกลุ่ม พร้อมชั้นปีและภาคที่เรียน'],
    4 => ['ตรวจและบันทึก', 'ตรวจสิ่งที่จะสร้างก่อนบันทึก'],
];
?>
<?php /* ---------- เส้นทาง ---------- */ ?>
<nav class="qf-trail" aria-label="ตำแหน่ง">
    <a href="<?= Security::escape($appUrl) ?>/programs">หลักสูตรและรายวิชา</a> ›
    <span aria-current="page">เพิ่มหลักสูตรใหม่</span>
</nav>

<form class="pn" id="pnForm" novalidate>
    <?php /* ---------- หัวหน้าและขั้นตอน ---------- */ ?>
    <section class="home-head nw-head cat-head" aria-labelledby="pnTitle">
        <div class="home-head__text">
            <h1 id="pnTitle">เพิ่มหลักสูตรใหม่</h1>
            <p class="home-head__date"><?= ui_icon('school', 18) ?><span>ทำทีละขั้น ข้อมูลจะยังไม่ถูกบันทึกจนกว่าจะกดบันทึกในขั้นสุดท้าย</span></p>
        </div>
    </section>

    <header class="card pn-head pn-head--steps">
        <nav class="eb-steps pn-steps" id="pnSteps" aria-label="ขั้นตอนการเพิ่มหลักสูตร">
            <ol class="eb-steps__list">
                <?php foreach ($steps as $no => [$label, $desc]): ?>
                    <li class="eb-steps__item" data-state="<?= $no === 1 ? 'current' : 'todo' ?>" data-desc="<?= Security::escape($desc) ?>">
                        <button class="eb-steps__btn" type="button" data-go="<?= $no ?>"<?= $no === 1 ? ' aria-current="step"' : ' disabled' ?>>
                            <span class="eb-steps__num" aria-hidden="true"><?= $no ?></span>
                            <span class="eb-steps__text">
                                <b class="eb-steps__name"><?= Security::escape($label) ?></b>
                                <small class="eb-steps__state"><?= $no === 1 ? 'กำลังทำ' : 'ยังไม่ถึง' ?></small>
                            </span>
                        </button>
                    </li>
                <?php endforeach; ?>
            </ol>
            <div class="eb-head">
                <h2 id="pnStepTitle" tabindex="-1"><span class="eb-head__pill" id="pnStepOf">ขั้นที่ 1 จาก <?= count($steps) ?></span><span id="pnStepName"><?= Security::escape($steps[1][0]) ?></span></h2>
                <p id="pnStepSub"><?= Security::escape($steps[1][1]) ?></p>
            </div>
        </nav>
    </header>

    <div class="alert alert--danger" id="pnError" role="alert" hidden><b></b></div>

    <section class="card pn-sec" aria-labelledby="pnStepTitle">

        <?php /* ---------- 1. รายละเอียดหลักสูตร ---------- */ ?>
        <div class="pn-step" data-step="1">
            <div class="field">
                <label class="field__label" for="pName">ชื่อหลักสูตร<span class="req">*</span></label>
                <input class="input" id="pName" maxlength="150" autocomplete="off" placeholder="เช่น หลักสูตรพยาบาลศาสตรบัณฑิต (หลักสูตรปรับปรุง พ.ศ. 2570)" aria-describedby="pNameError">
                <span class="field__error" id="pNameError" hidden></span>
            </div>
            <div class="pn-grid">
                <div class="field">
                    <label class="field__label" for="pCode">รหัสหลักสูตร <small>(ไม่บังคับ)</small></label>
                    <input class="input input--code" id="pCode" maxlength="20" autocomplete="off" placeholder="เช่น BNS" aria-describedby="pCodeHint pCodeError">
                    <span class="field__hint" id="pCodeHint">เว้นว่างได้ ถ้ากรอกต้องไม่ซ้ำกับหลักสูตรอื่น</span>
                    <span class="field__error" id="pCodeError" hidden></span>
                </div>
                <div class="field">
                    <label class="field__label" for="pStatus">สถานะ</label>
                    <select class="select" id="pStatus">
                        <?php foreach ($statusLabels as $value => $label): ?>
                            <option value="<?= Security::escape($value) ?>"><?= Security::escape($label) ?></option>
                        <?php endforeach; ?>
                    </select>
                </div>
                <div class="field">
                    <label class="field__label" for="pDuration">ระยะเวลา (ปี)<span class="req">*</span></label>
                    <input class="input" id="pDuration" type="number" min="1" max="8" step="1" value="4" aria-describedby="pDurationError">
                    <span class="field__error" id="pDurationError" hidden></span>
                </div>
                <div class="field">
                    <label class="field__label" for="pVersionNo">ฉบับที่<span class="req">*</span></label>
                    <input class="input" id="pVersionNo" type="number" min="1" step="1" value="1" aria-describedby="pVersionNoError">
                    <span class="field__error" id="pVersionNoError" hidden></span>
                </div>
                <div class="field">
                    <label class="field__label" for="pFrom">เริ่มใช้ตั้งแต่</label>
                    <input class="input" id="pFrom" type="date">
                </div>
            </div>
            <div class="field">
                <span class="field__label" id="pDocLabel">ไฟล์เล่มหลักสูตร (มคอ.2) <small>(ไม่บังคับ)</small></span>
                <div class="pn-file" id="pDocBox">
                    <span class="pn-file__icon" aria-hidden="true"><?= ui_icon('file', 22) ?></span>
                    <span class="pn-file__text" aria-live="polite"><b id="pDocName">ยังไม่ได้เลือกไฟล์</b><small id="pDocHint">PDF หรือ Word ไม่เกิน 20 MB · แนบภายหลังได้ที่แท็บตั้งค่าหลักสูตร</small></span>
                    <span class="pn-file__acts">
                        <button class="btn btn--ghost btn--sm" type="button" id="pDocClear" hidden>เอาออก</button>
                        <button class="btn btn--secondary btn--sm" type="button" id="pDocPick" aria-describedby="pDocLabel pDocError">เลือกไฟล์</button>
                    </span>
                    <input class="sr-only" type="file" id="pDoc" accept=".pdf,.doc,.docx" tabindex="-1" aria-labelledby="pDocLabel">
                </div>
                <span class="field__error" id="pDocError" role="alert" hidden></span>
            </div>
        </div>

        <?php /* ---------- 2. กลุ่มวิชา ---------- */ ?>
        <div class="pn-step" data-step="2" hidden>
            <div class="pn-gplan">
                <div class="pn-gplan__head">
                    <h3 class="pn-sub">กลุ่มวิชาของหลักสูตรนี้</h3>
                    <span class="pn-gplan__count" id="pnOrderCount">ยังไม่มีกลุ่ม</span>
                </div>
                <ol class="pn-order" id="pnOrder" aria-live="polite"></ol>
                <p class="field__error" id="pnOrderError" role="alert" hidden></p>
            </div>

            <div class="pn-gadd">
                <label class="pn-sub" for="pnGroupNew">เพิ่มกลุ่มวิชา</label>
                <div class="pn-gadd__bar">
                    <span class="pn-gadd__icon" aria-hidden="true"><?= ui_icon('search', 18) ?></span>
                    <input class="input" id="pnGroupNew" maxlength="100" autocomplete="off" placeholder="พิมพ์ชื่อกลุ่มเพื่อค้นหา หรือสร้างกลุ่มใหม่" aria-describedby="pnGroupNewError" aria-controls="pnGroupPick">
                    <button class="btn btn--primary" type="button" id="pnGroupNewBtn" hidden></button>
                </div>
                <span class="field__error" id="pnGroupNewError" hidden></span>
                <p class="pn-gadd__label" id="pnGroupPickLabel">กลุ่มที่มีในระบบ · กดเพื่อเพิ่ม</p>
                <div class="pn-gsug" id="pnGroupPick" role="group" aria-labelledby="pnGroupPickLabel"><p class="muted">กำลังโหลด…</p></div>
            </div>
        </div>

        <?php /* ---------- 3. รายวิชา ---------- */ ?>
        <div class="pn-step" data-step="3" hidden>
            <div class="pn-tools">
                <button class="btn btn--primary" type="button" id="pnRowAdd">+ เพิ่มรายวิชา</button>
                <button class="btn btn--secondary" type="button" id="pnPasteBtn" aria-expanded="false" aria-controls="pnPaste"><?= ui_icon('file-plus', 18) ?> วางรายวิชาจากเล่มหลักสูตร</button>
                <?php if ($programs): ?>
                    <button class="btn btn--secondary" type="button" id="pnCopyBtn" aria-expanded="false" aria-controls="pnCopy"><?= ui_icon('layers', 18) ?> คัดลอกจากหลักสูตรเดิม</button>
                <?php endif; ?>
            </div>

            <div class="pn-panel" id="pnPaste" hidden>
                <div class="field">
                    <label class="field__label" for="pnPasteGroup">วางลงกลุ่ม</label>
                    <select class="select" id="pnPasteGroup"></select>
                </div>
                <div class="field pn-panel__wide">
                    <label class="field__label" for="pnPasteText">คัดลอกตารางรายวิชาจากเล่มหลักสูตรมาวาง</label>
                    <textarea class="input pn-paste" id="pnPasteText" rows="6" placeholder="หนึ่งวิชาต่อบรรทัด เช่น&#10;NU101  กายวิภาคศาสตร์  3(3-0-6)&#10;NU102  สรีรวิทยา  3(3-0-6)" aria-describedby="pnPasteHint"></textarea>
                    <span class="field__hint" id="pnPasteHint">ระบบอ่านรหัสวิชาและชื่อวิชาจากแต่ละบรรทัด หน่วยกิตท้ายบรรทัดจะถูกตัดออก</span>
                </div>
                <div class="pn-panel__foot">
                    <span class="pn-panel__msg" id="pnPasteMsg" aria-live="polite"></span>
                    <button class="btn btn--primary" type="button" id="pnPasteRun">เพิ่มรายวิชาที่วาง</button>
                </div>
            </div>

            <?php if ($programs): ?>
            <div class="pn-panel" id="pnCopy" hidden>
                <div class="field">
                    <label class="field__label" for="pnSrcProgram">หลักสูตรต้นทาง</label>
                    <select class="select" id="pnSrcProgram">
                        <option value="">เลือกหลักสูตร</option>
                        <?php foreach ($programs as $p): ?>
                            <option value="<?= (int)$p['id_programs'] ?>"><?= Security::escape(implode(' · ', array_filter([(string)($p['code'] ?? ''), (string)$p['name']], 'strlen'))) ?></option>
                        <?php endforeach; ?>
                    </select>
                </div>
                <div class="field">
                    <label class="field__label" for="pnSrcVersion">ฉบับ</label>
                    <select class="select" id="pnSrcVersion" disabled><option value="">เลือกหลักสูตรก่อน</option></select>
                </div>
                <div class="pn-panel__foot">
                    <span class="pn-panel__msg" id="pnSrcHint" aria-live="polite">วิชาที่ซ้ำจะข้ามให้ · กลุ่มของวิชาที่คัดลอกจะเพิ่มเข้าหลักสูตรให้เอง</span>
                    <button class="btn btn--primary" type="button" id="pnCopyRun" disabled>คัดลอกรายวิชา</button>
                </div>
            </div>
            <?php endif; ?>

            <datalist id="pnCourseList"></datalist>
            <div class="pn-groups" id="pnGroups"></div>
            <p class="pn-note">พิมพ์รหัสวิชาที่มีในระบบแล้ว ชื่อและกลุ่มจะขึ้นให้เอง · การนำเข้าแผนการเรียนจาก Excel จะเปิดให้ใช้เมื่อระบบรองรับ</p>
        </div>

        <?php /* ---------- 4. ตรวจและบันทึก ---------- */ ?>
        <div class="pn-step" data-step="4" hidden>
            <dl class="pn-sum">
                <div><dt>หลักสูตร</dt><dd class="pn-sum__text" id="pnSumName">—</dd></div>
                <div><dt>ไฟล์เล่มหลักสูตร</dt><dd class="pn-sum__text" id="pnSumDoc">—</dd></div>
                <div><dt>รายวิชาทั้งหมด</dt><dd id="pnSumRows">0</dd></div>
                <div><dt>วิชาใหม่ที่จะสร้าง</dt><dd id="pnSumNew">0</dd></div>
                <div><dt>ยังไม่ระบุชั้นปี</dt><dd id="pnSumNoYear">0</dd></div>
            </dl>
            <div class="table-wrap">
                <table class="table pn-table">
                    <thead><tr><th scope="col">กลุ่มวิชา</th><th scope="col" class="num">รายวิชา</th><th scope="col" class="num">วิชาใหม่</th></tr></thead>
                    <tbody id="pnSumGroups"></tbody>
                </table>
            </div>
            <ul class="pn-issues" id="pnIssues" aria-live="polite"></ul>
        </div>
    </section>

    <?php /* ---------- ปุ่ม ---------- */ ?>
    <div class="pn-bar">
        <span class="pn-bar__status" id="pnProgress" aria-live="polite"></span>
        <a class="btn btn--ghost" href="<?= Security::escape($appUrl) ?>/programs" id="pnCancel">ยกเลิก</a>
        <button class="btn btn--secondary" type="button" id="pnBack" hidden>← ย้อนกลับ</button>
        <button class="btn btn--primary" type="button" id="pnNext">ถัดไป →</button>
        <button class="btn btn--primary" type="submit" id="pnSave" hidden>บันทึกหลักสูตร</button>
    </div>
</form>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
