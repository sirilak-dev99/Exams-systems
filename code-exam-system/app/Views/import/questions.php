<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คลังข้อสอบ';
$pageScripts = ['/js/import-file.js', '/js/pages/import-questions.js'];
require dirname(__DIR__) . '/includes/header.php';

$maxImportMb = class_exists('SystemSettingModel') ? SystemSettingModel::getInt('max_import_file_mb', 10) : 10;
$bloomLevels = ['remember' => 'จำ', 'understand' => 'เข้าใจ', 'apply' => 'นำไปใช้', 'analyze' => 'วิเคราะห์', 'evaluate' => 'ประเมินค่า', 'create' => 'สร้างสรรค์'];
$typeLabels  = ['multiple_choice' => 'เลือกตอบ', 'true_false' => 'ถูกผิด', 'short_answer' => 'ตอบสั้น', 'matching' => 'จับคู่', 'essay' => 'เขียนตอบ'];

// ---------- วิธีพิมพ์ใน Word: [ชนิด, วิธีพิมพ์] ----------
$wordRules = [
    ['ทุกข้อ', 'ขึ้นต้นด้วยเลขข้อที่พิมพ์เอง เช่น 1. ไม่ใช้ลำดับเลขอัตโนมัติของ Word'],
    ['เลือกตอบ', 'ตัวเลือก ก. ข. ค. ง. แยกบรรทัด ใส่ * หน้าคำตอบที่ถูก · ถูกหลายข้อใส่หลาย *'],
    ['ถูกผิด', 'ใส่ [ถูกผิด] ท้ายโจทย์ แล้วขึ้นบรรทัดใหม่ เฉลย: ถูก หรือ เฉลย: ผิด'],
    ['ตอบสั้น', 'ใส่ [ตอบสั้น] ท้ายโจทย์ แล้วขึ้นบรรทัดใหม่ เฉลย: คำตอบ · รับได้หลายแบบ คั่นด้วย |'],
    ['จับคู่', 'ใส่ [จับคู่] ท้ายโจทย์ แล้วพิมพ์ตัวเลือกเป็น "ซ้าย = ขวา"'],
    ['เขียนตอบ', 'ไม่ต้องมีตัวเลือกและเฉลย · ใส่ [คะแนน 5] เพื่อกำหนดคะแนนเต็ม'],
    ['ข้อมูลเพิ่มเติม', '[หัวข้อ …] ใส่รหัสแนวคิดของรายวิชา · [ระดับ นำไปใช้] ระดับ Bloom · บรรทัด คำอธิบาย: · ไม่ใส่ก็ได้'],
];

// ---------- คอลัมน์ใน Excel: [คอลัมน์, วิธีกรอก, จำเป็น] ----------
$excelColumns = [
    ['โจทย์', 'หนึ่งแถว = หนึ่งข้อ', true],
    ['ชนิด', 'เลือกตอบ / หลายคำตอบ / ถูกผิด / ตอบสั้น / จับคู่ / เขียนตอบ', false],
    ['ก ข ค ง', 'ตัวเลือก ช่องละหนึ่งตัวเลือก · ข้อจับคู่พิมพ์เป็น "ซ้าย = ขวา"', false],
    ['เฉลย', 'เลือกตอบใส่ ก ข ค หรือ ง · หลายคำตอบใส่ เช่น ก,ค · ถูกผิดใส่ ถูก หรือ ผิด · ตอบสั้นคั่นหลายแบบด้วย |', false],
    ['หัวข้อ', 'รหัสแนวคิดของรายวิชา', false],
    ['ระดับ', 'ระดับ Bloom เช่น เข้าใจ · เว้นว่าง = ระบบแนะนำให้', false],
    ['คำอธิบาย', 'คำอธิบายเฉลย', false],
    ['คะแนน', 'คะแนนเต็มของข้อเขียนตอบ · เว้นว่าง = 1', false],
];

// ---------- ขั้นตอน ----------
$steps = [
    1 => ['เลือกไฟล์', 'เลือกรายวิชาและไฟล์ แล้วดูว่าเป็นข้อสอบที่ต้องการ'],
    2 => ['ตรวจข้อสอบ', 'ตรวจเฉลยและระดับ Bloom แก้ไขได้ในหน้านี้ แล้วกดบันทึก'],
    3 => ['เสร็จสิ้น', 'ผลการนำเข้าข้อสอบ'],
];
?>
<div class="iq qi" id="importQuestions" data-max-mb="<?= (int)$maxImportMb ?>" data-bloom="<?= Security::escape(json_encode($bloomLevels, JSON_UNESCAPED_UNICODE)) ?>" data-types="<?= Security::escape(json_encode($typeLabels, JSON_UNESCAPED_UNICODE)) ?>">
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/questions">คลังข้อสอบ</a> › <span aria-current="page">นำเข้าข้อสอบ</span></nav>
    <section class="home-head nw-head cat-head" aria-labelledby="iqTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="iqTitle">นำเข้าข้อสอบจาก Word / Excel</h1>
                <p class="home-head__date"><?= ui_icon('upload', 18) ?><span>เพิ่มข้อสอบเข้าคลังพร้อมกันหลายข้อ · ตรวจก่อนบันทึกทุกครั้ง</span></p>
            </div>
            <div class="qbk-actions">
                <a class="btn slc-head__btn" href="<?= Security::escape($appUrl) ?>/questions/create"><?= ui_icon('pencil', 18) ?> พิมพ์ทีละข้อ</a>
                <a class="btn qbk-ghost" href="<?= Security::escape($appUrl) ?>/questions"><?= ui_icon('bank', 18) ?> กลับไปคลังข้อสอบ</a>
            </div>
        </div>
    </section>

    <div class="home-sec eb-sheet si-sheet">
        <?php /* ---------- ขั้นตอน ---------- */ ?>
        <div class="eb-steps si-steps" id="iqSteps">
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
                <h2 id="iqStepNow" tabindex="-1"><span class="eb-head__pill" id="iqStepPill">ขั้นที่ 1 จาก <?= count($steps) ?></span><span id="iqStepTitle"><?= Security::escape($steps[1][0]) ?></span></h2>
                <p id="iqStepDesc"><?= Security::escape($steps[1][1]) ?></p>
            </div>
        </div>

        <div class="alert alert--danger" id="iqError" role="alert" hidden><b></b></div>

        <?php /* ---------- ขั้นที่ 1 เลือกไฟล์ ---------- */ ?>
        <div class="eb-form" id="iqPick">
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">รายวิชา</span>
                    <span class="eb-set__hint">ข้อสอบทุกข้อในไฟล์จะเข้าคลังของวิชาและบทนี้</span>
                </div>
                <div class="eb-set__body si-body">
                    <div class="is-defaults ci-defaults">
                        <div class="field">
                            <label class="field__label" for="iqCourse">วิชา<span class="req">*</span></label>
                            <select class="select" id="iqCourse" aria-describedby="iqCourseError iqRemember" aria-required="true"><option value="">กำลังโหลด…</option></select>
                            <span class="field__error" id="iqCourseError" hidden></span>
                            <div class="si-note" id="iqRemember" hidden>เลือกตามครั้งล่าสุดให้แล้ว</div>
                        </div>
                        <div class="field">
                            <label class="field__label" for="iqChapter">บท</label>
                            <select class="select" id="iqChapter" disabled><option value="">เลือกวิชาก่อน</option></select>
                        </div>
                    </div>
                </div>
            </div>
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">เตรียมไฟล์</span>
                    <span class="eb-set__hint">พิมพ์ข้อสอบตามรูปแบบนี้ · รูปภาพในไฟล์ไม่ถูกนำเข้า เพิ่มทีหลังได้ในคลังข้อสอบ</span>
                </div>
                <div class="eb-set__body si-body">
                    <div class="iq-tabs cv-tabbar qi-tabs" role="tablist" aria-label="รูปแบบไฟล์">
                        <button type="button" role="tab" id="iqTabWord" aria-selected="true" aria-controls="iqExWord"><?= ui_icon('file', 18) ?><span>Word</span></button>
                        <button type="button" role="tab" id="iqTabExcel" aria-selected="false" aria-controls="iqExExcel" tabindex="-1"><?= ui_icon('list', 18) ?><span>Excel</span></button>
                    </div>
                    <div class="si-file" id="iqExWord" role="tabpanel" aria-labelledby="iqTabWord">
                        <div class="si-file__head">
                            <span class="si-file__icon" aria-hidden="true"><?= ui_icon('file', 24) ?></span>
                            <div class="si-file__text">
                                <b>แบบฟอร์มข้อสอบ Word</b>
                                <span>ไฟล์ .docx · มีตัวอย่างให้พิมพ์ทับได้เลย</span>
                            </div>
                            <a class="btn btn--secondary si-template" href="<?= Security::escape($appUrl) ?>/assets/templates/question-import-template.docx" download="แบบฟอร์มนำเข้าข้อสอบ.docx"><?= ui_icon('download', 18) ?> ดาวน์โหลด<span class="sr-only">แบบฟอร์มข้อสอบ Word</span></a>
                        </div>
                        <div class="qi-sample">
                            <div><p><b>1.</b> ข้อใดคือค่าความดันโลหิตปกติ <em>[ระดับ จำ]</em></p><p>ก. 90/50</p><p class="is-right">*ข. 120/80</p><p>ค. 150/95</p></div>
                            <div><p><b>2.</b> น้ำเดือดที่ 100 °C เสมอ <em>[ถูกผิด]</em></p><p class="is-right">เฉลย: ผิด</p></div>
                            <div><p><b>3.</b> ผู้ใหญ่หายใจปกติอย่างน้อยกี่ครั้งต่อนาที <em>[ตอบสั้น]</em></p><p class="is-right">เฉลย: 12 | สิบสอง</p></div>
                            <div><p><b>4.</b> อธิบายหลักการล้างมือ <em>[คะแนน 5]</em></p></div>
                        </div>
                        <details class="si-help">
                            <summary><span>วิธีพิมพ์ข้อสอบแต่ละชนิด</span><?= ui_icon('chev', 18) ?></summary>
                            <div class="si-help__body">
                                <table class="si-cols">
                                    <thead><tr><th scope="col">ชนิด</th><th scope="col">วิธีพิมพ์</th></tr></thead>
                                    <tbody>
                                        <?php foreach ($wordRules as [$name, $rule]): ?>
                                            <tr><th scope="row"><b><?= Security::escape($name) ?></b></th><td><?= Security::escape($rule) ?></td></tr>
                                        <?php endforeach; ?>
                                    </tbody>
                                </table>
                            </div>
                        </details>
                    </div>
                    <div class="si-file" id="iqExExcel" role="tabpanel" aria-labelledby="iqTabExcel" hidden>
                        <div class="si-file__head">
                            <span class="si-file__icon" aria-hidden="true"><?= ui_icon('list', 24) ?></span>
                            <div class="si-file__text">
                                <b>แบบฟอร์มข้อสอบ Excel</b>
                                <span>ไฟล์ CSV เปิดด้วย Excel ได้ · แถวแรกเป็นชื่อคอลัมน์ · ใช้ชีตแรก</span>
                            </div>
                            <button class="btn btn--secondary si-template" type="button" id="iqTemplate"><?= ui_icon('download', 18) ?> ดาวน์โหลด<span class="sr-only">แบบฟอร์มข้อสอบ Excel (.csv)</span></button>
                        </div>
                        <div class="si-grid" tabindex="0" role="region" aria-label="ตัวอย่างข้อมูลในไฟล์">
                            <table>
                                <thead><tr><td aria-hidden="true">1</td><?php foreach (['ชนิด', 'โจทย์', 'ก', 'ข', 'ค', 'เฉลย'] as $th): ?><th scope="col"><?= Security::escape($th) ?></th><?php endforeach; ?></tr></thead>
                                <tbody>
                                    <?php foreach ([['เลือกตอบ', 'ข้อใดคือค่าความดันโลหิตปกติ', '90/50', '120/80', '150/95', 'ข'], ['ถูกผิด', 'น้ำเดือดที่ 100 °C เสมอ', '', '', '', 'ผิด']] as $i => $cells): ?>
                                        <tr><td aria-hidden="true"><?= $i + 2 ?></td><?php foreach ($cells as $cell): ?><td><?= Security::escape($cell) ?></td><?php endforeach; ?></tr>
                                    <?php endforeach; ?>
                                </tbody>
                            </table>
                        </div>
                        <details class="si-help">
                            <summary><span>คำอธิบายคอลัมน์ทั้งหมด</span><?= ui_icon('chev', 18) ?></summary>
                            <div class="si-help__body">
                                <table class="si-cols">
                                    <thead><tr><th scope="col">คอลัมน์</th><th scope="col">วิธีกรอก</th></tr></thead>
                                    <tbody>
                                        <?php foreach ($excelColumns as [$name, $rule, $required]): ?>
                                            <tr><th scope="row"><b><?= Security::escape($name) ?><?= $required ? '<span class="si-cols__req">จำเป็น</span>' : '' ?></b></th><td><?= Security::escape($rule) ?></td></tr>
                                        <?php endforeach; ?>
                                    </tbody>
                                </table>
                            </div>
                        </details>
                    </div>
                </div>
            </div>
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">ไฟล์ข้อสอบ</span>
                    <span class="eb-set__hint">เลือกแล้วจะเห็นข้อสอบทันที ยังไม่บันทึกเข้าระบบ</span>
                </div>
                <div class="eb-set__body si-body">
                    <label class="iq-drop" id="iqDrop" for="iqFile">
                        <?= ui_icon('upload', 36) ?>
                        <b>ลากไฟล์มาวางตรงนี้</b>
                        <span class="muted">หรือ</span>
                        <span class="btn btn--primary">เลือกไฟล์จากเครื่อง</span>
                        <span class="field__hint">Word (.docx) หรือ Excel (.xlsx, .csv) · ไม่เกิน <?= (int)$maxImportMb ?> MB · ครั้งละไม่เกิน 500 ข้อ</span>
                        <input type="file" id="iqFile" accept=".docx,.xlsx,.csv" class="sr-only">
                    </label>
                    <div class="si-picked" id="iqPicked" hidden>
                        <span class="si-file__icon" aria-hidden="true"><?= ui_icon('check', 24) ?></span>
                        <div class="si-file__text">
                            <b id="iqPickedName"></b>
                            <span id="iqPickedSize"></span>
                        </div>
                        <button class="btn btn--secondary" type="button" id="iqChange">เปลี่ยนไฟล์</button>
                    </div>
                    <p class="iq-progress" id="iqProgress" aria-live="polite"></p>
                </div>
            </div>
            <section class="si-preview" id="iqPreview" aria-labelledby="iqPreviewTitle" hidden>
                <h3 id="iqPreviewTitle">ข้อสอบที่จะนำเข้า</h3>
                <div class="si-preview__box" tabindex="0" role="region" aria-labelledby="iqPreviewTitle">
                    <table class="table qb-table qi-preview">
                        <thead><tr><th scope="col" class="center">ข้อ</th><th scope="col">โจทย์</th><th scope="col">ชนิด</th><th scope="col">เฉลย</th></tr></thead>
                        <tbody id="iqPreviewRows"></tbody>
                    </table>
                </div>
                <button class="btn btn--secondary btn--sm" type="button" id="iqPreviewMore" hidden></button>
            </section>
        </div>

        <?php /* ---------- ขั้นที่ 2 ตรวจข้อสอบ และขั้นที่ 3 เสร็จสิ้น ---------- */ ?>
        <div id="iqReview" hidden>
            <div class="si-verdict" data-tone="ready" id="iqVerdictBox">
                <span class="si-verdict__icon" id="iqVerdictIcon" aria-hidden="true"></span>
                <div class="si-verdict__text">
                    <div class="si-verdict__top"><b id="iqVerdict" role="status"></b><span class="si-verdict__pill" id="iqPillWait"><?= ui_icon('lock', 14) ?> ยังไม่บันทึกเข้าระบบ</span><span class="si-verdict__pill" id="iqPillDone" hidden><?= ui_icon('check', 14) ?> บันทึกเข้าระบบแล้ว</span></div>
                    <p id="iqVerdictHint"></p>
                    <p class="si-verdict__file"><?= ui_icon('file', 16) ?><span><b id="iqFileName"></b> · <span id="iqTarget"></span></span></p>
                </div>
                <button class="btn btn--secondary btn--sm" type="button" id="iqRestore" hidden></button>
            </div>
            <div class="si-stats" id="iqStats" role="group" aria-label="กรองตามผลการตรวจ"></div>
            <div class="table-wrap">
                <table class="table qb-table cat-table cat-table--import qi-table">
                    <thead><tr><th scope="col" class="center">ข้อ</th><th scope="col">โจทย์และตัวเลือก</th><th scope="col">ชนิด</th><th scope="col">ระดับ Bloom</th><th scope="col">แนวคิด</th><th scope="col">สถานะ</th><th scope="col" class="center" id="iqActHead">จัดการ</th></tr></thead>
                    <tbody id="iqRows"></tbody>
                </table>
            </div>
        </div>

        <?php /* ---------- ปุ่ม ---------- */ ?>
        <div class="eb-actions">
            <button class="btn btn--secondary btn--lg ta-back" type="button" id="iqBack" hidden>ย้อนกลับ</button>
            <span class="qf-hint grow" id="iqSaveHint" aria-live="polite">เลือกไฟล์ข้อสอบก่อน จึงจะไปขั้นถัดไปได้</span>
            <a class="btn btn--secondary btn--lg ta-go" id="iqToExam" href="<?= Security::escape($appUrl) ?>/exams/create" hidden>สร้างชุดสอบ</a>
            <a class="btn btn--primary btn--lg ta-go" id="iqToBank" href="<?= Security::escape($appUrl) ?>/questions" hidden>ดูในคลังข้อสอบ</a>
            <button class="btn btn--primary btn--lg ta-go" type="button" id="iqNext" disabled>ถัดไป: ตรวจข้อสอบ</button>
            <button class="btn btn--primary btn--lg ta-go" type="button" id="iqSave" hidden>บันทึก</button>
        </div>
    </div>

    <template id="iqIcons">
        <?php foreach (['all' => 'list', 'ready' => 'check', 'done' => 'check', 'bad' => 'pencil', 'look' => 'eye', 'ask' => 'upload', 'edit' => 'pencil', 'remove' => 'trash'] as $key => $icon): ?>
            <span data-icon="<?= $key ?>"><?= ui_icon($icon, 20) ?></span>
        <?php endforeach; ?>
    </template>
</div>

<?php /* ---------- แก้ไขข้อสอบ ---------- */ ?>
<div class="modal si-edit" id="iqEditModal" role="dialog" aria-modal="true" aria-labelledby="iqEditTitle">
    <form class="modal__box" id="iqEditForm" novalidate>
        <div class="modal__head si-edit__head">
            <span class="si-edit__icon" aria-hidden="true"><?= ui_icon('pencil', 24) ?></span>
            <div class="grow">
                <h2 id="iqEditTitle">แก้ไขข้อสอบ</h2>
                <p class="muted" id="iqEditSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="si-edit__body">
            <div class="alert alert--warning si-reasons" id="iqEditError" role="alert" tabindex="-1" hidden><ul id="iqEditReasons"></ul></div>
            <section class="si-edit__part" aria-labelledby="qePartText">
                <h3 id="qePartText">โจทย์และคำตอบ</h3>
                <div class="form-grid">
                    <div class="field span-2">
                        <label class="field__label" for="qeType">ชนิดข้อสอบ</label>
                        <select class="select" id="qeType"><?php foreach ($typeLabels as $value => $label): ?><option value="<?= $value ?>"><?= Security::escape($label) ?></option><?php endforeach; ?></select>
                    </div>
                    <div class="field span-2">
                        <label class="field__label" for="qeText">โจทย์<span class="req">*</span></label>
                        <textarea class="textarea" id="qeText" rows="4" aria-required="true"></textarea>
                    </div>
                    <fieldset class="qi-opts span-2" id="qeOptsBox">
                        <legend class="field__label" id="qeOptsTitle"></legend>
                        <p class="field__hint" id="qeOptsHint"></p>
                        <div id="qeOpts"></div>
                        <button class="btn btn--secondary btn--sm" type="button" id="qeAdd"></button>
                    </fieldset>
                    <fieldset class="qi-opts span-2" id="qeTruthBox">
                        <legend class="field__label">เฉลย</legend>
                        <div class="au-seg">
                            <label class="au-seg__opt"><input type="radio" name="qeTruth" value="1"><span>ถูก</span></label>
                            <label class="au-seg__opt"><input type="radio" name="qeTruth" value="0"><span>ผิด</span></label>
                        </div>
                    </fieldset>
                    <div class="field" id="qeScoreBox">
                        <label class="field__label" for="qeScore">คะแนนเต็ม<span class="req">*</span></label>
                        <input class="input" id="qeScore" type="number" min="0" step="0.5" inputmode="decimal">
                    </div>
                </div>
            </section>
            <section class="si-edit__part" aria-labelledby="qePartMore">
                <h3 id="qePartMore">รายละเอียด</h3>
                <div class="form-grid">
                    <div class="field">
                        <label class="field__label" for="qeBloom">ระดับ Bloom</label>
                        <select class="select" id="qeBloom"><?php foreach ($bloomLevels as $value => $label): ?><option value="<?= $value ?>"><?= Security::escape($label) ?></option><?php endforeach; ?></select>
                    </div>
                    <div class="field">
                        <label class="field__label" for="qeTopic">แนวคิด</label>
                        <select class="select" id="qeTopic"></select>
                    </div>
                    <div class="field span-2">
                        <label class="field__label" for="qeExp">คำอธิบายเฉลย</label>
                        <textarea class="textarea" id="qeExp" rows="2"></textarea>
                    </div>
                </div>
            </section>
        </div>
        <div class="modal__foot si-edit__foot">
            <span class="field__hint grow">ไม่เปลี่ยนไฟล์ต้นฉบับ</span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit">ใช้การแก้ไขนี้</button>
        </div>
    </form>
</div>

<?php /* ---------- บันทึก: ยืนยัน กำลังบันทึก และผลลัพธ์ ---------- */ ?>
<div class="modal si-save" id="iqSaveModal" role="dialog" aria-modal="true" aria-labelledby="iqSaveTitle" aria-describedby="iqSaveText">
    <div class="modal__box modal__box--sm" id="iqSaveBox" data-state="ask">
        <div class="si-save__body">
            <span class="si-save__icon" id="iqSaveIcon" aria-hidden="true"></span>
            <h2 id="iqSaveTitle" tabindex="-1"></h2>
            <p id="iqSaveText" aria-live="polite"></p>
            <fieldset class="qi-status" id="iqStatus" hidden>
                <legend class="sr-only">สถานะของข้อสอบ</legend>
                <label><input type="radio" name="iqStatus" value="draft" checked><span><b>เก็บเป็นฉบับร่าง</b><small>ตรวจต่อในคลังก่อน แล้วค่อยเผยแพร่</small></span></label>
                <label><input type="radio" name="iqStatus" value="published"><span><b>เผยแพร่ทันที</b><small>พร้อมใช้จัดชุดสอบ</small></span></label>
            </fieldset>
            <dl class="si-save__list" id="iqSaveList" hidden></dl>
        </div>
        <div class="modal__foot" id="iqSaveFoot">
            <button class="btn btn--ghost" type="button" id="iqSaveCancel" data-modal-close></button>
            <button class="btn btn--primary" type="button" id="iqSaveOk"></button>
        </div>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
