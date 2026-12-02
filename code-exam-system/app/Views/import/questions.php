<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คลังข้อสอบ';
$pageScripts = ['/js/pages/import-questions.js'];
require dirname(__DIR__) . '/includes/header.php';

$bloomLevels = ['remember' => 'จำ', 'understand' => 'เข้าใจ', 'apply' => 'นำไปใช้', 'analyze' => 'วิเคราะห์', 'evaluate' => 'ประเมินค่า', 'create' => 'สร้างสรรค์'];
?>
<div class="iq" id="importQuestions" data-bloom='<?= Security::escape(json_encode($bloomLevels, JSON_UNESCAPED_UNICODE)) ?>' v-cloak>
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <div class="qf-head">
        <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/questions">คลังข้อสอบ</a> › เพิ่มข้อสอบ</nav>
        <h1>เพิ่มข้อสอบจากไฟล์ Word / Excel</h1>
        <p class="iq-sub">ข้อสอบเข้าคลังเป็น "ร่าง" นิสิตยังไม่เห็น · มีแค่ 1–2 ข้อ? <a href="<?= Security::escape($appUrl) ?>/questions/create">พิมพ์ทีละข้อแทน</a></p>
    </div>

    <ol class="iq-steps" aria-label="ขั้นตอน">
        <li :class="step === 1 ? 'is-current' : 'is-done'"><span>1</span> เลือกไฟล์</li>
        <li :class="step === 2 ? 'is-current' : step === 3 ? 'is-done' : ''"><span>2</span> ตรวจแล้วบันทึก</li>
    </ol>

    <div v-if="error" ref="error" class="alert alert--danger" role="alert"><b>{{ error }}</b></div>

    <?php /* ---------- ขั้นที่ 1 ---------- */ ?>
    <div v-show="step === 1" class="iq-layout">
        <section class="ed-panel iq-main">
            <div class="iq-row-head"><h2>1. ข้อสอบในไฟล์เป็นของวิชาไหน</h2><span v-if="remembered" class="iq-remember">✓ เติมจากครั้งล่าสุดให้แล้ว</span></div>
            <div class="qf-grid">
                <div class="field">
                    <label class="field__label" for="iqCourse">วิชา</label>
                    <select class="select" id="iqCourse" ref="course" v-model="courseId" aria-describedby="iqCourseError" :aria-invalid="courseError ? 'true' : 'false'" @change="courseChanged">
                        <option value="">{{ courses === null ? 'กำลังโหลด…' : courses.length ? 'เลือกวิชา' : 'ยังไม่มีรายวิชา' }}</option>
                        <option v-for="c in courses || []" :key="c.id_courses" :value="String(c.id_courses)">{{ c.code }} {{ c.name }}</option>
                    </select>
                    <span class="field__error" id="iqCourseError" v-show="courseError">{{ courseError }}</span>
                </div>
                <div class="field">
                    <label class="field__label" for="iqChapter">บทหลัก</label>
                    <select class="select" id="iqChapter" v-model="chapterId" :disabled="!chapters || !chapters.length">
                        <option value="">{{ chapterPlaceholder }}</option>
                        <option v-for="c in chapters || []" :key="c.id_chapters" :value="String(c.id_chapters)">บทที่ {{ c.chapters_no }} {{ c.name }}</option>
                    </select>
                </div>
            </div>
            <hr class="iq-hr">
            <h2>2. เลือกไฟล์ข้อสอบ</h2>
            <file-drop ref="drop" input-id="iqFile" accept=".docx,.xlsx,.csv" :busy="!!reading" @pick="upload">
                <?= ui_icon('upload', 36) ?>
                <b>ลากไฟล์มาวางตรงนี้</b>
                <span class="muted">หรือ</span>
                <span class="btn btn--primary">เลือกไฟล์จากเครื่อง</span>
                <span class="qf-hint">ไฟล์ Word (.docx) หรือ Excel (.xlsx) · ไม่เกิน 10 MB · นำเข้าได้ครั้งละไม่เกิน 500 ข้อ</span>
            </file-drop>
            <p class="iq-progress" aria-live="polite">{{ reading ? 'กำลังอ่าน ' + reading + '…' : '' }}</p>
        </section>

        <aside class="ed-panel iq-example" aria-labelledby="iqExTitle">
            <h2 id="iqExTitle">ตัวอย่าง: พิมพ์ข้อสอบในไฟล์แบบนี้</h2>
            <div class="iq-tabs" role="tablist" aria-label="รูปแบบไฟล์">
                <button type="button" role="tab" id="iqTabWord" ref="tab0" :aria-selected="String(sample === 0)" :tabindex="sample === 0 ? 0 : -1" aria-controls="iqExWord" @click="sample = 0" @keydown.right.prevent="flipSample" @keydown.left.prevent="flipSample">Word</button>
                <button type="button" role="tab" id="iqTabExcel" ref="tab1" :aria-selected="String(sample === 1)" :tabindex="sample === 1 ? 0 : -1" aria-controls="iqExExcel" @click="sample = 1" @keydown.right.prevent="flipSample" @keydown.left.prevent="flipSample">Excel</button>
            </div>
            <div v-show="sample === 0" id="iqExWord" role="tabpanel" aria-labelledby="iqTabWord">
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
            <div v-show="sample === 1" id="iqExExcel" role="tabpanel" aria-labelledby="iqTabExcel">
                <div class="table-wrap"><table class="table iq-xl"><thead><tr><th>ชนิด</th><th>หัวข้อ</th><th>ระดับ</th><th>โจทย์</th><th>ก</th><th>ข</th><th>ค</th><th>ง</th><th>เฉลย</th></tr></thead>
                <tbody><tr><td>เลือกตอบ</td><td>1.2</td><td>เข้าใจ</td><td>[โจทย์]</td><td>…</td><td>…</td><td>…</td><td>…</td><td>ค</td></tr><tr><td>ถูกผิด</td><td></td><td></td><td>[ข้อความ]</td><td></td><td></td><td></td><td></td><td>ถูก</td></tr></tbody></table></div>
                <ul class="iq-rules">
                    <li>หนึ่งแถว = หนึ่งข้อ · แถวแรกเป็นหัวคอลัมน์ · ใช้ชีตแรกของไฟล์</li>
                    <li>คอลัมน์ <b>เฉลย</b> ใส่ ก ข ค หรือ ง · หลายคำตอบใส่ เช่น ก,ค</li>
                    <li><b>ชนิด</b>: เลือกตอบ / หลายคำตอบ / ถูกผิด / ตอบสั้น / จับคู่ / เขียนตอบ (เว้นว่าง = เลือกตอบ)</li>
                    <li>เพิ่มคอลัมน์ <b>คำอธิบาย</b> และ <b>คะแนน</b> (ข้อเขียนตอบ) ได้</li>
                </ul>
                <button class="btn btn--secondary btn--block" type="button" @click="downloadTemplate"><?= ui_icon('file', 18) ?> ดาวน์โหลดไฟล์ตัวอย่าง (Excel/CSV)</button>
            </div>
        </aside>
    </div>

    <?php /* ---------- ขั้นที่ 2 ---------- */ ?>
    <section v-if="step === 2" ref="review" class="ed-panel ed-panel--flush" aria-labelledby="iqReviewTitle">
        <div class="ed-panel__head">
            <div>
                <h2 id="iqReviewTitle">ตรวจก่อนบันทึก</h2>
                <p>{{ preview.file_name }} · พบ {{ preview.rows.length }} ข้อ · พร้อมบันทึก {{ okRows.length }} ข้อ<template v-if="badCount"> · มีปัญหา {{ badCount }} ข้อ (จะข้าม)</template></p>
            </div>
            <button class="btn btn--ghost btn--sm" type="button" :disabled="saving" @click="reset">← เลือกไฟล์ใหม่</button>
        </div>
        <div class="table-wrap">
            <table class="table iq-table">
                <thead><tr><th scope="col">ข้อ</th><th scope="col">ชนิด</th><th scope="col">โจทย์และตัวเลือก</th><th scope="col">ระดับ Bloom</th><th scope="col">หัวข้อ</th><th scope="col">ผลตรวจ</th></tr></thead>
                <tbody>
                    <tr v-for="(r, i) in preview.rows" :key="i" :class="{ 'is-bad': r.errors.length }">
                        <td>{{ r.no }}</td>
                        <td><span class="qb-pill" :class="{ 'is-bad': r.errors.length && r.type === 'ordering' }">{{ typeLabels[r.type] || r.type }}</span></td>
                        <td class="iq-q">
                            <b class="block">{{ r.text }}</b>
                            <ul v-if="r.options.length" class="iq-opts">
                                <li v-for="(o, k) in r.options" :key="k" :class="{ 'is-right': o.is_correct }">{{ o.label }}. {{ o.text }}{{ o.is_correct && r.type !== 'matching' && r.type !== 'short_answer' ? ' ✓' : '' }}</li>
                            </ul>
                            <small v-else-if="r.type === 'essay'" class="muted">คะแนนเต็ม {{ r.manual_max_score }}</small>
                        </td>
                        <td>
                            <select class="select iq-level" :aria-label="'ระดับ Bloom ข้อ ' + r.no" v-model="r.bloom_levels_code" :disabled="r.errors.length > 0" @change="r.bloom_suggested = false">
                                <option v-for="(label, k) in bloom" :key="k" :value="k">{{ label }}</option>
                            </select>
                            <small class="iq-suggest">{{ r.bloom_suggested && !r.errors.length ? 'ระบบแนะนำ · ตรวจอีกครั้ง' : '' }}</small>
                        </td>
                        <td class="nowrap">{{ r.topic ? r.topic + (r.sub_concept_id || r.main_concept_id ? '' : ' (ไม่พบ)') : '—' }}</td>
                        <td class="iq-status">
                            <template v-if="r.errors.length">
                                <span v-for="(m, k) in r.errors" :key="'e' + k" class="iq-err">✕ {{ m }}</span>
                                <small class="muted">ข้ามข้อนี้ · แก้ในไฟล์แล้วนำเข้าใหม่</small>
                            </template>
                            <span v-else class="iq-ok">✓ พร้อมบันทึก</span>
                            <span v-for="(m, k) in r.warnings" :key="'w' + k" class="iq-warn">! {{ m }}</span>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div class="iq-save">
            <span class="qf-hint grow">{{ saving ? 'กำลังบันทึก ' + okRows.length + ' ข้อ…' : okRows.length ? 'บันทึก ' + okRows.length + ' ข้อพร้อมกันทั้งหมด ถ้าข้อใดบันทึกไม่ได้ ระบบจะไม่บันทึกเลยสักข้อ' : 'ไม่มีข้อที่บันทึกได้ กรุณาแก้ไฟล์แล้วนำเข้าใหม่' }}</span>
            <button class="btn btn--secondary" type="button" :disabled="!okRows.length || saving" @click="save('draft')">บันทึกเป็นร่าง</button>
            <button class="btn btn--primary" type="button" :disabled="!okRows.length || saving" @click="save('published')">บันทึกและเผยแพร่</button>
        </div>
    </section>

    <?php /* ---------- เสร็จแล้ว ---------- */ ?>
    <section v-if="step === 3" ref="done" class="ed-panel eb-done" tabindex="-1">
        <span class="eb-done__icon" aria-hidden="true">✓</span>
        <h1>บันทึกเรียบร้อยแล้ว</h1>
        <p>{{ doneText }}</p>
        <p v-if="result.skipped" class="iq-skipped">อีก {{ result.skipped }} ข้อมีปัญหาจึงไม่ได้บันทึก แก้ในไฟล์แล้วนำเข้าเฉพาะข้อนั้นได้</p>
        <div v-if="result.status === 'published'" class="alert alert--success"><b>เผยแพร่แล้ว ข้อสอบพร้อมสุ่มลงชุดสอบได้ทันที</b></div>
        <div class="btn-row">
            <a v-if="result.status === 'published' && $can('exam.manage')" class="btn btn--secondary" :href="$url('/exams/create')">จัดชุดสอบจากข้อเหล่านี้</a>
            <a class="btn btn--ghost" :href="$url('/questions?course=' + encodeURIComponent(courseId))">ดูในคลังข้อสอบ</a>
            <button class="btn btn--ghost" type="button" @click="reset">นำเข้าไฟล์อื่น</button>
        </div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
