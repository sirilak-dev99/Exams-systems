<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คลังข้อสอบ';
$pageScripts = ['/js/pages/question-create.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อความ ----------
$typeLabels = [
    'multiple_choice' => ['ปรนัย', 'ถูก 1 ข้อหรือหลายข้อ'],
    'true_false'      => ['ถูก / ผิด', 'มี 2 ตัวเลือก'],
    'short_answer'    => ['ตอบสั้น', 'เติมคำ ตรวจอัตโนมัติ'],
    'essay'           => ['อัตนัย', 'อาจารย์ตรวจเอง'],
    'matching'        => ['จับคู่', 'จับคู่ซ้าย-ขวา'],
];
$bloomLevels = [
    'remember'   => ['จำ', 'ท่องจำ บอกค่าปกติ'],
    'understand' => ['เข้าใจ', 'อธิบายเหตุผลได้'],
    'apply'      => ['นำไปใช้', 'ใช้กับสถานการณ์ผู้ป่วย'],
    'analyze'    => ['วิเคราะห์', 'แยกแยะ จัดลำดับความสำคัญ'],
    'evaluate'   => ['ประเมินค่า', 'ตัดสินเลือกทางที่ดีที่สุด'],
    'create'     => ['สร้างสรรค์', 'วางแผน ออกแบบแนวทางใหม่'],
];
$authorName = (string)($authUser['display_name'] ?? '');
$scenarioNew = ($_GET['scenario'] ?? '') === 'new' && empty($_GET['edit']);
?>
<?php /* ---------- หัวข้อ ---------- */ ?>
<nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/questions">← คลังข้อสอบ</a> › <span id="qfCrumb">เพิ่มข้อสอบ</span></nav>
<section class="ed-panel task-head">
    <div class="ed-hero__top">
        <div class="ed-hero__text">
            <h1 id="qfTitle">เพิ่มข้อสอบ · พิมพ์ทีละข้อ</h1>
            <span class="qf-dest" id="qfDest">ปลายทาง: คลังข้อสอบ · นิสิตยังไม่เห็น</span>
        </div>
        <div class="ed-hero__actions">
            <a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/import/questions"><?= ui_icon('upload', 18) ?> เพิ่มจากไฟล์ Word / Excel</a>
        </div>
    </div>
</section>

<div class="qf-layout">
    <form class="qf-form" id="questionForm" novalidate>
        <div class="alert alert--danger" id="questionFormError" role="alert" hidden><b></b></div>

        <?php /* ---------- 1. ชนิดข้อสอบ ---------- */ ?>
        <fieldset class="qf-block">
            <legend class="qf-label">1. ข้อสอบชนิดไหน?</legend>
            <div class="qf-types">
                <?php foreach ($typeLabels as $value => [$label, $desc]): ?>
                    <label class="qf-type">
                        <input type="radio" name="type" value="<?= Security::escape($value) ?>"<?= $value === 'multiple_choice' ? ' checked' : '' ?>>
                        <span><b><?= Security::escape($label) ?></b><small><?= Security::escape($desc) ?></small></span>
                    </label>
                <?php endforeach; ?>
            </div>
            <span class="qf-hint">ทุกข้อคิด 1 คะแนน ไม่ต้องตั้งเอง · ยกเว้นอัตนัยที่ตั้งคะแนนเต็มได้</span>
        </fieldset>

        <?php /* ---------- วางจาก Word ---------- */ ?>
        <details class="qf-paste" id="qPasteBox">
            <summary>มีข้อสอบใน Word อยู่แล้ว? วางทั้งข้อตรงนี้ ระบบแยกให้เอง</summary>
            <textarea class="textarea" id="qPaste" rows="5" aria-label="วางข้อสอบทั้งข้อ" placeholder="1. [โจทย์]&#10;ก. [ตัวเลือก]&#10;*ข. [ตัวเลือกที่ถูก]&#10;ค. [ตัวเลือก]&#10;ง. [ตัวเลือก]"></textarea>
            <div class="qf-paste__foot">
                <span class="qf-hint">ใส่ * หน้าคำตอบที่ถูก (หลายคำตอบใส่ได้หลายข้อ) · ระบบเติมโจทย์ ตัวเลือก และเฉลยด้านล่างให้</span>
                <button class="btn btn--secondary btn--sm" type="button" id="qPasteApply">แยกข้อสอบ</button>
            </div>
        </details>

        <?php /* ---------- 2. รายวิชาและหัวข้อ ---------- */ ?>
        <div class="qf-grid">
            <div class="field">
                <label class="qf-label" for="qCourse">2. รายวิชา</label>
                <select class="select" id="qCourse" required aria-describedby="qCourseError qCourseHint"><option value="">กำลังโหลด…</option></select>
                <span class="qf-hint" id="qCourseHint">จำค่าล่าสุดให้</span>
                <span class="field__error" id="qCourseError" hidden></span>
            </div>
            <div class="field">
                <label class="qf-label" for="qChapter">หัวข้อหลัก <small>(บท)</small></label>
                <select class="select" id="qChapter" disabled><option value="">เลือกรายวิชาก่อน</option></select>
            </div>
        </div>
        <div class="qf-grid">
            <div class="field">
                <label class="qf-label" for="qMain">แนวคิดหลัก</label>
                <select class="select" id="qMain" disabled><option value="">เลือกรายวิชาก่อน</option></select>
            </div>
            <div class="field">
                <label class="qf-label" for="qSub">แนวคิดย่อย <small>(เลือกแล้วแนวคิดหลักมาเอง)</small></label>
                <select class="select" id="qSub" disabled><option value="">เลือกรายวิชาก่อน</option></select>
            </div>
        </div>

        <?php /* ---------- 3. ระดับการวัด ---------- */ ?>
        <fieldset class="qf-block" aria-describedby="qBloomHint qBloomError">
            <legend class="qf-label">3. ระดับการวัด</legend>
            <div class="qf-chips" id="qBloom">
                <?php foreach ($bloomLevels as $code => [$label, $desc]): ?>
                    <label class="qf-chip"><input type="radio" name="bloom" value="<?= Security::escape($code) ?>" data-desc="<?= Security::escape($desc) ?>"<?= $code === 'understand' ? ' checked' : '' ?>><span><?= Security::escape($label) ?></span></label>
                <?php endforeach; ?>
            </div>
            <span class="qf-hint" id="qBloomHint"></span>
            <span class="field__error" id="qBloomError" hidden></span>
            <div class="qf-suggest" id="qBloomSuggest" hidden>
                <span id="qBloomSuggestText"></span>
                <button class="btn btn--secondary btn--sm" type="button" id="qBloomSuggestUse">ใช้ระดับนี้</button>
            </div>
        </fieldset>

        <?php /* ---------- สถานการณ์ ---------- */ ?>
        <fieldset class="qf-block">
            <legend class="qf-label qf-label--lg">ข้อนี้ใช้โจทย์สถานการณ์ร่วมกับข้ออื่นไหม?</legend>
            <div class="qf-chips">
                <label class="qf-chip"><input type="radio" name="scenarioMode" value="none"<?= $scenarioNew ? '' : ' checked' ?>><span>ข้อเดี่ยว</span></label>
                <label class="qf-chip"><input type="radio" name="scenarioMode" value="new"<?= $scenarioNew ? ' checked' : '' ?>><span>สร้างกลุ่มสถานการณ์ใหม่</span></label>
                <label class="qf-chip"><input type="radio" name="scenarioMode" value="old"><span>ต่อในกลุ่มเดิม</span></label>
            </div>
            <div class="qf-scenario" id="qScenarioNew" hidden>
                <div class="field">
                    <label class="field__label" for="qScTitle">ชื่อสถานการณ์ <small>(นิสิตไม่เห็น · ใช้ค้นหาในคลัง)</small></label>
                    <input class="input" id="qScTitle" maxlength="200" autocomplete="off" placeholder="เช่น ผู้ป่วยชาย 68 ปี หอบเหนื่อย" aria-describedby="qScTitleError">
                    <span class="field__error" id="qScTitleError" hidden></span>
                </div>
                <div class="field">
                    <label class="field__label" for="qScContent">โจทย์สถานการณ์ <small>(นิสิตเห็นเหนือทุกข้อในกลุ่ม)</small></label>
                    <textarea class="textarea" id="qScContent" rows="4" aria-describedby="qScContentError"></textarea>
                    <span class="field__error" id="qScContentError" hidden></span>
                </div>
                <span class="qf-note">กลุ่มหนึ่งมีข้อย่อย 2–5 ข้อ · ข้อนี้จะเป็นข้อที่ 1 ของกลุ่ม</span>
            </div>
            <div class="qf-scenario" id="qScenarioOld" hidden>
                <div class="field">
                    <label class="field__label" for="qScPick">กลุ่มสถานการณ์</label>
                    <select class="select" id="qScPick" aria-describedby="qScPickError"><option value="">เลือกรายวิชาก่อน</option></select>
                    <span class="field__error" id="qScPickError" hidden></span>
                </div>
                <span class="qf-note" id="qScPickNote"></span>
            </div>
        </fieldset>

        <?php /* ---------- 4. โจทย์ ---------- */ ?>
        <div class="field">
            <label class="qf-label" for="qText">4. โจทย์</label>
            <textarea class="textarea" id="qText" rows="4" required placeholder="พิมพ์โจทย์ เช่น ผู้ป่วยหลังผ่าตัด 6 ชั่วโมง ชีพจร 120 ครั้ง/นาที พยาบาลควรทำสิ่งใดก่อน" aria-describedby="qTextError"></textarea>
            <span class="field__error" id="qTextError" hidden></span>
        </div>

        <?php /* ---------- ภาพประกอบโจทย์ ---------- */ ?>
        <div class="field qf-image" role="group" aria-labelledby="qImageLabel">
            <span class="qf-label" id="qImageLabel">ภาพประกอบโจทย์ <small>(ไม่บังคับ)</small></span>
            <figure class="qf-image__preview" id="qImagePreview" hidden>
                <img id="qImageImg" alt="ภาพประกอบโจทย์">
            </figure>
            <div class="qf-image__actions">
                <input type="file" id="qImageFile" accept="image/jpeg,image/png,image/webp,image/gif" class="sr-only" aria-label="เลือกไฟล์รูปประกอบโจทย์" tabindex="-1" aria-hidden="true">
                <button type="button" class="btn btn--ghost btn--sm" id="qImagePick" aria-describedby="qImageHint"><?= ui_icon('upload', 18) ?><span>แนบรูปภาพ</span></button>
                <button type="button" class="btn btn--ghost btn--sm qf-image__remove" id="qImageRemove" hidden><?= ui_icon('trash', 18) ?><span>ลบรูป</span></button>
                <span class="field__hint" id="qImageHint">JPG, PNG, WebP หรือ GIF ไม่เกิน 5 MB</span>
            </div>
            <span class="field__error" id="qImageError" role="alert" hidden></span>
        </div>

        <?php /* ---------- 5. ตัวเลือก ---------- */ ?>
        <div class="qf-block" id="qOptionsCard">
            <span class="qf-label">5. ตัวเลือก</span>
            <span class="qf-hint" id="qOptionsHint"></span>
            <div class="alert alert--danger" id="qOptionsError" role="alert" hidden><b></b></div>
            <ol class="qf-options" id="qOptions"></ol>
            <p class="alert alert--warning qf-multi" id="qMultiNote" role="status" hidden></p>
            <button class="qf-add" type="button" id="qOptionAdd">+ เพิ่มตัวเลือก</button>
            <div class="field" id="qScoringField">
                <label class="field__label" for="qScoring">ให้คะแนนอย่างไร</label>
                <select class="select" id="qScoring">
                    <option value="all_or_nothing">ต้องเลือกถูกครบทุกตัวและไม่เลือกผิด จึงได้คะแนนเต็มของข้อ</option>
                    <option value="partial_credit">ได้คะแนนตามจำนวนตัวที่เลือกถูก หักตัวที่เลือกผิด (ไม่ติดลบ)</option>
                </select>
            </div>
        </div>

        <div class="qf-block" id="qManualCard" hidden>
            <span class="qf-label">5. การให้คะแนน</span>
            <div class="qf-score">
                <div class="field">
                    <label class="field__label" for="qMaxScore">คะแนนเต็มของข้อนี้</label>
                    <input class="input qf-score__input" id="qMaxScore" type="number" min="0" step="0.5" value="5" aria-describedby="qMaxScoreError">
                    <span class="field__error" id="qMaxScoreError" hidden></span>
                </div>
                <span class="qf-hint">นิสิตพิมพ์คำตอบเอง อาจารย์ให้คะแนนตามเกณฑ์ในหน้า "ตรวจข้อเขียน" หลังปิดสอบ</span>
            </div>
            <span class="qf-hint">เกณฑ์ให้คะแนน (rubric) ตั้งในหน้าตรวจข้อเขียน · ใส่แนวคำตอบไว้ในคำอธิบายเฉลยได้</span>
        </div>

        <?php /* ---------- 6. คำอธิบายเฉลย ---------- */ ?>
        <div class="field">
            <label class="qf-label" for="qExplain">6. คำอธิบายเฉลย <small>(ไม่บังคับ)</small></label>
            <textarea class="textarea" id="qExplain" rows="2" placeholder="ทำไมข้อนี้ถึงถูก"></textarea>
        </div>

        <?php /* ---------- ตัวเลือกเพิ่มเติม ---------- */ ?>
        <div class="qf-checks">
            <label class="qf-check" id="qShuffleField"><input type="checkbox" id="qShuffle" checked>สลับลำดับตัวเลือกให้นิสิตแต่ละคน</label>
            <label class="qf-check"><input type="checkbox" id="qVisible" checked>ให้นิสิตเห็นข้อนี้และคำอธิบายเฉลยได้ (ตามการแสดงเฉลยที่ตั้งในชุดสอบ)</label>
        </div>

        <?php /* ---------- ปุ่ม ---------- */ ?>
        <div class="qf-actions">
            <button class="btn btn--ghost" type="submit" data-status="draft" data-after="list">บันทึกเป็นร่าง</button>
            <button class="btn btn--secondary" type="submit" data-status="draft" data-after="next">บันทึก แล้วเพิ่มข้อต่อ</button>
            <button class="btn btn--primary" type="submit" data-status="published" data-after="list">บันทึกและเผยแพร่</button>
        </div>
        <p class="qf-actions__note">"บันทึกเป็นร่าง" = ยังไม่สุ่มลงชุดสอบ · "บันทึกและเผยแพร่" = พร้อมใช้ทันที</p>
    </form>

    <aside class="qf-side">
        <?php /* ---------- ตัวอย่าง ---------- */ ?>
        <section class="qf-panel" aria-labelledby="qPreviewTitle">
            <h2 id="qPreviewTitle">นิสิตจะเห็นแบบนี้</h2>
            <p class="qf-preview__scenario" id="qPreviewScenario" hidden></p>
            <p class="qf-preview__stem" id="qPreviewStem">[โจทย์]</p>
            <img class="qf-preview__img" id="qPreviewImg" alt="ภาพประกอบโจทย์" hidden>
            <span class="qf-hint" id="qPreviewHint"></span>
            <div class="qf-preview__options" id="qPreviewOptions"></div>
        </section>

        <?php /* ---------- ข้อมูลข้อสอบ ---------- */ ?>
        <section class="qf-panel qf-info" aria-labelledby="qInfoTitle">
            <h2 id="qInfoTitle">ข้อมูลข้อสอบ</h2>
            <div><span>ผู้ออกข้อสอบ</span><span><?= Security::escape($authorName !== '' ? $authorName : '—') ?> (อัตโนมัติ)</span></div>
            <div><span>สถานะ</span><span id="qfStatus">ตามปุ่มที่กดบันทึก</span></div>
            <div><span>ฉบับที่</span><span id="qfVersion">1</span></div>
            <div><span>ความยาก · อำนาจจำแนก</span><span>คำนวณเองหลังใช้สอบ</span></div>
            <p>แก้ข้อที่เคยใช้สอบแล้ว ระบบเก็บเป็นฉบับใหม่ ชุดสอบเดิมยังใช้ฉบับเดิม คะแนนและสถิติเดิมไม่เปลี่ยน</p>
        </section>
    </aside>
</div>

<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
