<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คลังข้อสอบ';
$pageScripts = ['/js/pages/import-questions.js'];
require dirname(__DIR__) . '/includes/header.php';

$maxImportMb = class_exists('SystemSettingModel') ? SystemSettingModel::getInt('max_import_file_mb', 10) : 10;
$bloomLevels = ['remember' => 'จำ', 'understand' => 'เข้าใจ', 'apply' => 'นำไปใช้', 'analyze' => 'วิเคราะห์', 'evaluate' => 'ประเมินค่า', 'create' => 'สร้างสรรค์'];
?>
<div class="iq" id="importQuestions" data-max-mb="<?= (int)$maxImportMb ?>" data-bloom='<?= Security::escape(json_encode($bloomLevels, JSON_UNESCAPED_UNICODE)) ?>'>
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/questions">← คลังข้อสอบ</a> › เพิ่มข้อสอบจากไฟล์</nav>
    <?php $banner = ['id' => 'iqTitle', 'icon' => 'upload', 'title' => 'เพิ่มข้อสอบจากไฟล์ Word / Excel', 'text' => 'ข้อสอบเข้าคลังเป็นร่าง นิสิตยังไม่เห็น ถ้ามีแค่ 1–2 ข้อ พิมพ์ทีละข้อจะเร็วกว่า', 'actions' => '<a class="btn btn--secondary" href="' . Security::escape($appUrl) . '/questions/create">' . ui_icon('pencil', 18) . ' พิมพ์ทีละข้อ</a>']; require dirname(__DIR__) . '/includes/page-banner.php'; ?>

    <ol class="iq-steps" aria-label="ขั้นตอน">
        <li id="iqStep1" class="is-current"><span>1</span> เลือกไฟล์</li>
        <li id="iqStep2"><span>2</span> ตรวจแล้วบันทึก</li>
    </ol>

    <div class="alert alert--danger" id="iqError" role="alert" hidden><b></b></div>

    <?php /* ---------- ขั้นที่ 1 ---------- */ ?>
    <div class="iq-layout" id="iqPick">
        <section class="ed-panel iq-main">
            <div class="form-section">
            <div class="iq-row-head"><h3 class="form-section__head"><span class="form-section__num" aria-hidden="true">1</span>ข้อสอบในไฟล์เป็นของวิชาไหน</h3><span class="iq-remember" id="iqRemember" hidden>✓ เติมจากครั้งล่าสุดให้แล้ว</span></div>
            <div class="qf-grid">
                <div class="field"><label class="field__label" for="iqCourse">วิชา</label><select class="select" id="iqCourse" aria-describedby="iqCourseError"><option value="">กำลังโหลด…</option></select><span class="field__error" id="iqCourseError" hidden></span></div>
                <div class="field"><label class="field__label" for="iqChapter">บทหลัก</label><select class="select" id="iqChapter" disabled><option value="">เลือกวิชาก่อน</option></select></div>
            </div>
            </div>
            <div class="form-section">
            <h3 class="form-section__head"><span class="form-section__num" aria-hidden="true">2</span>เลือกไฟล์ข้อสอบ</h3>
            <label class="iq-drop" id="iqDrop" for="iqFile">
                <?= ui_icon('upload', 36) ?>
                <b>ลากไฟล์มาวางตรงนี้</b>
                <span class="muted">หรือ</span>
                <span class="btn btn--secondary">เลือกไฟล์จากเครื่อง</span>
                <span class="field__hint">ไฟล์ Word (.docx) หรือ Excel (.xlsx) · ไม่เกิน <?= (int)$maxImportMb ?> MB · นำเข้าได้ครั้งละไม่เกิน 500 ข้อ</span>
                <input type="file" id="iqFile" accept=".docx,.xlsx,.csv" class="sr-only">
            </label>
            <p class="iq-progress" id="iqProgress" aria-live="polite"></p>
            </div>
        </section>

        <aside class="ed-panel iq-example" aria-labelledby="iqExTitle">
            <h2 id="iqExTitle">ตัวอย่าง: พิมพ์ข้อสอบในไฟล์แบบนี้</h2>
            <div class="iq-tabs cv-tabbar" role="tablist" aria-label="รูปแบบไฟล์">
                <button type="button" role="tab" id="iqTabWord" aria-selected="true" aria-controls="iqExWord"><?= ui_icon('file', 18) ?><span>Word</span></button>
                <button type="button" role="tab" id="iqTabExcel" aria-selected="false" aria-controls="iqExExcel" tabindex="-1"><?= ui_icon('list', 18) ?><span>Excel</span></button>
            </div>
            <div id="iqExWord" role="tabpanel" aria-labelledby="iqTabWord">
                <div class="iq-sample">
<p><b>1.</b> [โจทย์เลือกตอบ] <em>[หัวข้อ 1.2] [ระดับ นำไปใช้]</em></p>
<p>ก. [ตัวเลือก]</p><p>ข. [ตัวเลือก]</p><p class="is-right">*ค. [ตัวเลือกที่ถูก]</p><p>ง. [ตัวเลือก]</p>
<p>คำอธิบาย: [ไม่ใส่ก็ได้]</p>
<p><b>2.</b> [ข้อความให้ตัดสินถูกหรือผิด] <em>[ถูกผิด]</em></p><p class="is-right">เฉลย: ผิด</p>
<p><b>3.</b> [โจทย์เติมคำ] <em>[ตอบสั้น]</em></p><p class="is-right">เฉลย: 20 | ยี่สิบ</p>
<p><b>4.</b> [โจทย์ให้เขียนตอบ] <em>[คะแนน 5]</em></p>
                </div>
                <ul class="iq-rules">
                    <li>เลือกตอบ: ใส่ <b>*</b> หน้าคำตอบที่ถูก ถูกหลายข้อใส่หลาย *</li>
                    <li>ถูกผิด / ตอบสั้น: ใส่ป้ายท้ายโจทย์ แล้วบรรทัด <b>เฉลย:</b> · ตอบสั้นรับได้หลายแบบ คั่นด้วย |</li>
                    <li>จับคู่: ใส่ <b>[จับคู่]</b> แล้วพิมพ์ตัวเลือกเป็น "ซ้าย = ขวา"</li>
                    <li><b>[หัวข้อ 1.2]</b> = รหัสแนวคิดของรายวิชา (เช่น MC1.2) และ <b>[ระดับ …]</b> ไม่ใส่ก็ได้ ระบบแนะนำระดับ Bloom ให้ตรวจในขั้นถัดไป</li>
                    <li>ข้อที่ไม่มีตัวเลือกและไม่มีเฉลย = เขียนตอบ (ใส่ [คะแนน 5] เพื่อกำหนดคะแนนเต็ม) · ข้ออื่นคิด 1 คะแนน</li>
                    <li>ยังไม่รองรับชนิดเรียงลำดับ</li>
                </ul>
                <a class="btn btn--secondary btn--block" href="<?= Security::escape($appUrl) ?>/assets/templates/question-import-template.docx" download="แบบฟอร์มนำเข้าข้อสอบ.docx"><?= ui_icon('file', 18) ?> ดาวน์โหลดไฟล์ตัวอย่าง (Word)</a>
            </div>
            <div id="iqExExcel" role="tabpanel" aria-labelledby="iqTabExcel" hidden>
                <div class="table-wrap"><table class="table iq-xl"><thead><tr><th>ชนิด</th><th>หัวข้อ</th><th>ระดับ</th><th>โจทย์</th><th>ก</th><th>ข</th><th>ค</th><th>ง</th><th>เฉลย</th></tr></thead>
                <tbody><tr><td>เลือกตอบ</td><td>1.2</td><td>เข้าใจ</td><td>[โจทย์]</td><td>…</td><td>…</td><td>…</td><td>…</td><td>ค</td></tr><tr><td>ถูกผิด</td><td></td><td></td><td>[ข้อความ]</td><td></td><td></td><td></td><td></td><td>ถูก</td></tr></tbody></table></div>
                <ul class="iq-rules">
                    <li>หนึ่งแถว = หนึ่งข้อ · แถวแรกเป็นหัวคอลัมน์ · ใช้ชีตแรกของไฟล์</li>
                    <li>คอลัมน์ <b>เฉลย</b> ใส่ ก ข ค หรือ ง · หลายคำตอบใส่ เช่น ก,ค</li>
                    <li><b>ชนิด</b>: เลือกตอบ / หลายคำตอบ / ถูกผิด / ตอบสั้น / จับคู่ / เขียนตอบ (เว้นว่าง = เลือกตอบ)</li>
                    <li>เพิ่มคอลัมน์ <b>คำอธิบาย</b> และ <b>คะแนน</b> (ข้อเขียนตอบ) ได้</li>
                </ul>
                <button class="btn btn--secondary btn--block" type="button" id="iqTemplate"><?= ui_icon('file', 18) ?> ดาวน์โหลดไฟล์ตัวอย่าง (Excel/CSV)</button>
            </div>
        </aside>
    </div>

    <?php /* ---------- ขั้นที่ 2 ---------- */ ?>
    <section class="ed-panel ed-panel--flush" id="iqReview" hidden aria-labelledby="iqReviewTitle">
        <div class="ed-panel__head">
            <div>
                <h2 id="iqReviewTitle">ผลการตรวจไฟล์</h2>
                <p id="iqReviewSub"></p>
            </div>
            <button class="btn btn--ghost btn--sm" type="button" id="iqBack">← เลือกไฟล์ใหม่</button>
        </div>
        <div class="table-wrap">
            <table class="table iq-table">
                <thead><tr><th scope="col">ข้อ</th><th scope="col">ชนิด</th><th scope="col">โจทย์และตัวเลือก</th><th scope="col">ระดับ Bloom</th><th scope="col">หัวข้อ</th><th scope="col">ผลตรวจ</th></tr></thead>
                <tbody id="iqRows"></tbody>
            </table>
        </div>
        <div class="iq-save">
            <span class="qf-hint grow" id="iqSaveHint"></span>
            <button class="btn btn--secondary" type="button" data-status="draft" id="iqSaveDraft">บันทึกเป็นร่าง</button>
            <button class="btn btn--primary" type="button" data-status="published" id="iqSavePub">บันทึกและเผยแพร่</button>
        </div>
    </section>

    <?php /* ---------- เสร็จแล้ว ---------- */ ?>
    <section class="ed-panel eb-done" id="iqDone" hidden tabindex="-1">
        <span class="eb-done__icon" aria-hidden="true">✓</span>
        <h2>บันทึกเรียบร้อยแล้ว</h2>
        <p id="iqDoneText"></p>
        <p class="iq-skipped" id="iqDoneSkip" hidden></p>
        <div class="alert alert--success" id="iqDonePub" hidden><b>เผยแพร่แล้ว ข้อสอบพร้อมสุ่มลงชุดสอบได้ทันที</b></div>
        <div class="btn-row">
            <a class="btn btn--secondary" id="iqToExam" href="#">จัดชุดสอบจากข้อเหล่านี้</a>
            <a class="btn btn--ghost" id="iqToBank" href="#">ดูในคลังข้อสอบ</a>
            <button class="btn btn--ghost" type="button" id="iqAgain">นำเข้าไฟล์อื่น</button>
        </div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
