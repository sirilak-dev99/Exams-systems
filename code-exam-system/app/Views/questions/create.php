<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คลังข้อสอบ';
$pageScripts = ['/js/pages/question-create.js'];
require dirname(__DIR__) . '/includes/header.php';

$authorName = (string)($authUser['display_name'] ?? '');
?>
<div class="vue-page" id="qfApp" data-author="<?= Security::escape($authorName !== '' ? $authorName : '—') ?>" v-cloak>
<?php /* ---------- หัวข้อ ---------- */ ?>
<div class="qf-head">
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a :href="returnTo ? $url(returnTo) : $url('/questions')">{{ returnTo ? '← กลับไปหน้าคุมสอบ' : 'คลังข้อสอบ' }}</a> › <span>{{ editId ? 'แก้ไข ' + editLabel : 'เพิ่มข้อสอบ' }}</span></nav>
    <h1>{{ editId ? 'แก้ไขข้อสอบ ' + editLabel : 'เพิ่มข้อสอบ · พิมพ์ทีละข้อ' }}</h1>
    <span class="qf-dest">{{ editId ? 'บันทึกเป็นฉบับใหม่ · ชุดสอบเดิมยังใช้ฉบับเดิม' : 'ปลายทาง: คลังข้อสอบ · นิสิตยังไม่เห็น' }}</span>
    <a href="<?= Security::escape($appUrl) ?>/import/questions">มีหลายข้อในไฟล์? เพิ่มจากไฟล์ Word / Excel แทน</a>
</div>

<div class="qf-layout">
    <form class="qf-form" id="questionForm" novalidate @submit.prevent="submit('draft', 'list')" @input="markDirty" @change="markDirty">
        <div v-if="formError" class="alert alert--danger" role="alert" ref="formError"><b>{{ formError }}</b></div>

        <?php /* ---------- 1. ชนิดข้อสอบ ---------- */ ?>
        <fieldset class="qf-block">
            <legend class="qf-label">1. ข้อสอบชนิดไหน?</legend>
            <div class="qf-types">
                <label v-for="t in typeDefs" :key="t[0]" class="qf-type">
                    <input type="radio" name="type" :value="t[0]" v-model="type" @change="resetOptions">
                    <span><b>{{ t[1] }}</b><small>{{ t[2] }}</small></span>
                </label>
            </div>
            <span class="qf-hint">ทุกข้อคิด 1 คะแนน ไม่ต้องตั้งเอง · ยกเว้นอัตนัยที่ตั้งคะแนนเต็มได้</span>
        </fieldset>

        <?php /* ---------- วางจาก Word ---------- */ ?>
        <details v-if="!editId" class="qf-paste" :open="pasteOpen" @toggle="pasteOpen = $event.target.open">
            <summary>มีข้อสอบใน Word อยู่แล้ว? วางทั้งข้อตรงนี้ ระบบแยกให้เอง</summary>
            <textarea class="textarea" id="qPaste" rows="5" v-model="paste" aria-label="วางข้อสอบทั้งข้อ" placeholder="1. [โจทย์]&#10;ก. [ตัวเลือก]&#10;*ข. [ตัวเลือกที่ถูก]&#10;ค. [ตัวเลือก]&#10;ง. [ตัวเลือก]"></textarea>
            <div class="qf-paste__foot">
                <span class="qf-hint">ใส่ * หน้าคำตอบที่ถูก (หลายคำตอบใส่ได้หลายข้อ) · ระบบเติมโจทย์ ตัวเลือก และเฉลยด้านล่างให้</span>
                <button class="btn btn--secondary btn--sm" type="button" @click="applyPaste">แยกข้อสอบ</button>
            </div>
        </details>

        <?php /* ---------- 2. รายวิชาและหัวข้อ ---------- */ ?>
        <div class="qf-grid">
            <div class="field">
                <label class="qf-label" for="qCourse">2. รายวิชา</label>
                <select class="select" id="qCourse" v-model="course" required aria-describedby="qCourseError qCourseHint" :aria-invalid="errs.qCourse ? 'true' : 'false'" @change="loadCourse">
                    <option value="">{{ coursesState === 'loading' ? 'กำลังโหลด…' : coursesState === 'error' ? 'โหลดรายวิชาไม่สำเร็จ' : courses.length ? 'เลือกรายวิชา' : 'ยังไม่มีรายวิชา' }}</option>
                    <option v-for="c in courses" :key="c.id_courses" :value="String(c.id_courses)">{{ c.code }} {{ c.name }}</option>
                </select>
                <span class="qf-hint" id="qCourseHint">จำค่าล่าสุดให้</span>
                <span v-if="errs.qCourse" class="field__error" id="qCourseError">{{ errs.qCourse }}</span>
            </div>
            <div class="field">
                <label class="qf-label" for="qChapter">หัวข้อหลัก <small>(บท)</small></label>
                <select class="select" id="qChapter" v-model="chapter" :disabled="!chapters.length">
                    <option value="">{{ placeholder(chapters, 'ไม่ระบุ', 'รายวิชานี้ยังไม่มีบท') }}</option>
                    <option v-for="c in chapters" :key="c.id_chapters" :value="String(c.id_chapters)">บทที่ {{ c.chapters_no }} {{ c.name }}</option>
                </select>
            </div>
        </div>
        <div class="qf-grid">
            <div class="field">
                <label class="qf-label" for="qMain">แนวคิดหลัก</label>
                <select class="select" id="qMain" v-model="main" :disabled="!mains.length" @change="mainChanged">
                    <option value="">{{ placeholder(mains, 'ไม่ระบุ', 'รายวิชานี้ยังไม่มีแนวคิด') }}</option>
                    <option v-for="m in mains" :key="m.id_main_concepts" :value="String(m.id_main_concepts)">{{ m.code }} {{ m.name }}</option>
                </select>
            </div>
            <div class="field">
                <label class="qf-label" for="qSub">แนวคิดย่อย <small>(เลือกแล้วแนวคิดหลักมาเอง)</small></label>
                <select class="select" id="qSub" v-model="sub" :disabled="!hasSubs" @change="subChanged">
                    <option value="">{{ placeholder(mains, 'ไม่ระบุ', 'รายวิชานี้ยังไม่มีแนวคิด') }}</option>
                    <template v-for="g in subGroups" :key="g.main.id_main_concepts">
                        <optgroup v-if="g.subs.length" :label="g.main.code + ' ' + g.main.name">
                            <option v-for="s in g.subs" :key="s.id_sub_concepts" :value="String(s.id_sub_concepts)">{{ s.code }} {{ s.name }}</option>
                        </optgroup>
                    </template>
                </select>
            </div>
        </div>

        <?php /* ---------- 3. ระดับการวัด ---------- */ ?>
        <fieldset class="qf-block" aria-describedby="qBloomHint qBloomError">
            <legend class="qf-label">3. ระดับการวัด</legend>
            <div class="qf-chips" id="qBloom">
                <label v-for="b in bloomDefs" :key="b[0]" class="qf-chip"><input type="radio" name="bloom" :value="b[0]" v-model="bloom" @change="errs.qBloom = ''"><span>{{ b[1] }}</span></label>
            </div>
            <span class="qf-hint" id="qBloomHint">{{ bloomHint }}</span>
            <span v-if="errs.qBloom" class="field__error" id="qBloomError">{{ errs.qBloom }}</span>
            <div v-if="bloomSuggest" class="qf-suggest">
                <span>ระบบแนะนำ "{{ bloomLabel(bloomSuggest.code) }}" จากคำว่า "{{ bloomSuggest.word }}" ในโจทย์ · อาจารย์เป็นคนตัดสินสุดท้าย</span>
                <button class="btn btn--secondary btn--sm" type="button" @click="useSuggest">ใช้ระดับนี้</button>
            </div>
        </fieldset>

        <?php /* ---------- สถานการณ์ ---------- */ ?>
        <fieldset class="qf-block">
            <legend class="qf-label qf-label--lg">ข้อนี้ใช้โจทย์สถานการณ์ร่วมกับข้ออื่นไหม?</legend>
            <div class="qf-chips">
                <label class="qf-chip"><input type="radio" name="scenarioMode" value="none" v-model="scMode"><span>ข้อเดี่ยว</span></label>
                <label class="qf-chip"><input type="radio" name="scenarioMode" value="new" v-model="scMode"><span>สร้างกลุ่มสถานการณ์ใหม่</span></label>
                <label class="qf-chip"><input type="radio" name="scenarioMode" value="old" v-model="scMode"><span>ต่อในกลุ่มเดิม</span></label>
            </div>
            <div v-if="scMode === 'new'" class="qf-scenario">
                <div class="field">
                    <label class="field__label" for="qScTitle">ชื่อสถานการณ์ <small>(นิสิตไม่เห็น · ใช้ค้นหาในคลัง)</small></label>
                    <input class="input" id="qScTitle" v-model="scTitle" maxlength="200" autocomplete="off" placeholder="เช่น ผู้ป่วยชาย 68 ปี หอบเหนื่อย" aria-describedby="qScTitleError" :aria-invalid="errs.qScTitle ? 'true' : 'false'">
                    <span v-if="errs.qScTitle" class="field__error" id="qScTitleError">{{ errs.qScTitle }}</span>
                </div>
                <div class="field">
                    <label class="field__label" for="qScContent">โจทย์สถานการณ์ <small>(นิสิตเห็นเหนือทุกข้อในกลุ่ม)</small></label>
                    <textarea class="textarea" id="qScContent" v-model="scContent" rows="4" aria-describedby="qScContentError" :aria-invalid="errs.qScContent ? 'true' : 'false'"></textarea>
                    <span v-if="errs.qScContent" class="field__error" id="qScContentError">{{ errs.qScContent }}</span>
                </div>
                <span class="qf-note">กลุ่มหนึ่งมีข้อย่อย 2–5 ข้อ · ข้อนี้จะเป็นข้อที่ 1 ของกลุ่ม</span>
            </div>
            <div v-if="scMode === 'old'" class="qf-scenario">
                <div class="field">
                    <label class="field__label" for="qScPick">กลุ่มสถานการณ์</label>
                    <select class="select" id="qScPick" v-model="scPick" :disabled="!scenarios.length" aria-describedby="qScPickError" :aria-invalid="errs.qScPick ? 'true' : 'false'" @change="errs.qScPick = ''">
                        <option value="">{{ placeholder(scenarios, 'เลือกกลุ่มสถานการณ์', 'รายวิชานี้ยังไม่มีกลุ่มสถานการณ์') }}</option>
                        <option v-for="s in scenarios" :key="s.id_question_scenarios" :value="String(s.id_question_scenarios)">{{ s.title }}</option>
                    </select>
                    <span v-if="errs.qScPick" class="field__error" id="qScPickError">{{ errs.qScPick }}</span>
                </div>
                <span class="qf-note">{{ scenarioNote }}</span>
            </div>
        </fieldset>

        <?php /* ---------- 4. โจทย์ ---------- */ ?>
        <div class="field">
            <label class="qf-label" for="qText">4. โจทย์</label>
            <textarea class="textarea" id="qText" ref="text" v-model="text" rows="4" required placeholder="พิมพ์โจทย์ เช่น ผู้ป่วยหลังผ่าตัด 6 ชั่วโมง ชีพจร 120 ครั้ง/นาที พยาบาลควรทำสิ่งใดก่อน" aria-describedby="qTextError" :aria-invalid="errs.qText ? 'true' : 'false'"></textarea>
            <span v-if="errs.qText" class="field__error" id="qTextError">{{ errs.qText }}</span>
        </div>

        <?php /* ---------- 5. ตัวเลือก ---------- */ ?>
        <div v-if="withRows[type]" class="qf-block" id="qOptionsCard">
            <span class="qf-label">5. ตัวเลือก</span>
            <span class="qf-hint">{{ optionHints[type] }}</span>
            <div v-if="optionsError" class="alert alert--danger" role="alert"><b>{{ optionsError }}</b></div>
            <ol class="qf-options" ref="options">
                <li v-for="(o, i) in options" :key="o.key" class="qf-option" :class="{ 'is-correct': withMarks[type] && o.correct }">
                    <label v-if="withMarks[type]" class="qf-option__mark"><input :type="type === 'multiple_choice' ? 'checkbox' : 'radio'" name="correct" :checked="o.correct" :aria-label="'ตั้ง ' + labels.charAt(i) + ' เป็นคำตอบที่ถูก'" @change="setCorrect(o, $event.target.checked)"><span>{{ o.correct ? '✓ ถูก' : 'ถูก?' }}</span></label>
                    <span v-else class="qf-option__tick">✓</span>
                    <b class="qf-option__label">{{ labels.charAt(i) }}</b>
                    <input class="input qf-option__text" type="text" v-model="o.text" :readonly="type === 'true_false'" :aria-label="'ตัวเลือก ' + labels.charAt(i)" :placeholder="optionPlaceholder(i)">
                    <button class="qf-option__remove" type="button" :hidden="!canRemove" :aria-label="'ลบตัวเลือก ' + labels.charAt(i)" @click="removeOption(i)">✕</button>
                </li>
            </ol>
            <button v-if="type !== 'true_false' && options.length < labels.length" class="qf-add" type="button" id="qOptionAdd" ref="optionAdd" @click="addOptionAndFocus">+ เพิ่มตัวเลือก</button>
            <div v-if="type === 'multiple_choice'" class="field">
                <label class="field__label" for="qScoring">ให้คะแนนอย่างไร</label>
                <select class="select" id="qScoring" v-model="scoring">
                    <option value="all_or_nothing">ต้องเลือกถูกครบทุกข้อ ถึงได้ 1 คะแนน</option>
                    <option value="partial_credit">ได้คะแนนตามสัดส่วนที่เลือกถูก (เต็ม 1 คะแนน)</option>
                </select>
            </div>
        </div>

        <div v-if="type === 'essay'" class="qf-block">
            <span class="qf-label">5. การให้คะแนน</span>
            <div class="qf-score">
                <div class="field">
                    <label class="field__label" for="qMaxScore">คะแนนเต็มของข้อนี้</label>
                    <input class="input qf-score__input" id="qMaxScore" v-model="maxScore" type="number" min="0" step="0.5" aria-describedby="qMaxScoreError" :aria-invalid="errs.qMaxScore ? 'true' : 'false'">
                    <span v-if="errs.qMaxScore" class="field__error" id="qMaxScoreError">{{ errs.qMaxScore }}</span>
                </div>
                <span class="qf-hint">นิสิตพิมพ์คำตอบเอง อาจารย์ให้คะแนนตามเกณฑ์ในหน้า "ตรวจข้อเขียน" หลังปิดสอบ</span>
            </div>
            <span class="qf-hint">เกณฑ์ให้คะแนน (rubric) ตั้งในหน้าตรวจข้อเขียน · ใส่แนวคำตอบไว้ในคำอธิบายเฉลยได้</span>
        </div>

        <?php /* ---------- 6. คำอธิบายเฉลย ---------- */ ?>
        <div class="field">
            <label class="qf-label" for="qExplain">6. คำอธิบายเฉลย <small>(ไม่บังคับ)</small></label>
            <textarea class="textarea" id="qExplain" v-model="explain" rows="2" placeholder="ทำไมข้อนี้ถึงถูก"></textarea>
        </div>

        <?php /* ---------- ตัวเลือกเพิ่มเติม ---------- */ ?>
        <div class="qf-checks">
            <label v-if="type === 'multiple_choice' || type === 'matching'" class="qf-check"><input type="checkbox" id="qShuffle" v-model="shuffle">สลับลำดับตัวเลือกให้นิสิตแต่ละคน</label>
            <label class="qf-check"><input type="checkbox" id="qVisible" v-model="visible">ให้นิสิตเห็นข้อนี้และคำอธิบายเฉลยได้ (ตามการแสดงเฉลยที่ตั้งในชุดสอบ)</label>
        </div>

        <?php /* ---------- ปุ่ม ---------- */ ?>
        <div class="qf-actions">
            <button class="btn btn--ghost" type="button" :disabled="busy || !ready" :aria-busy="busy ? 'true' : null" @click="submit('draft', 'list')">บันทึกเป็นร่าง</button>
            <button v-if="!editId" class="btn btn--secondary" type="button" :disabled="busy || !ready" :aria-busy="busy ? 'true' : null" @click="submit('draft', 'next')">บันทึก แล้วเพิ่มข้อต่อ</button>
            <button class="btn btn--primary" type="button" :disabled="busy || !ready" :aria-busy="busy ? 'true' : null" @click="submit('published', 'list')">บันทึกและเผยแพร่</button>
        </div>
        <p class="qf-actions__note">"บันทึกเป็นร่าง" = ยังไม่สุ่มลงชุดสอบ · "บันทึกและเผยแพร่" = พร้อมใช้ทันที</p>
    </form>

    <aside class="qf-side">
        <?php /* ---------- ตัวอย่าง ---------- */ ?>
        <section class="qf-panel" aria-labelledby="qPreviewTitle">
            <h2 id="qPreviewTitle">นิสิตจะเห็นแบบนี้</h2>
            <p v-if="previewScenario" class="qf-preview__scenario">{{ previewScenario }}</p>
            <p class="qf-preview__stem">{{ text.trim() || '[โจทย์]' }}</p>
            <span class="qf-hint">{{ previewHint }}</span>
            <div class="qf-preview__options">
                <span v-if="type === 'essay' || type === 'short_answer'" class="qf-preview__answer">[ช่องพิมพ์คำตอบ]</span>
                <span v-else v-for="(o, i) in options" :key="o.key" class="qf-preview__option">{{ previewOption(o, i) }}</span>
            </div>
        </section>

        <?php /* ---------- ข้อมูลข้อสอบ ---------- */ ?>
        <section class="qf-panel qf-info" aria-labelledby="qInfoTitle">
            <h2 id="qInfoTitle">ข้อมูลข้อสอบ</h2>
            <div><span>ผู้ออกข้อสอบ</span><span>{{ author }} (อัตโนมัติ)</span></div>
            <div><span>สถานะ</span><span>{{ statusText }}</span></div>
            <div><span>ฉบับที่</span><span>{{ versionText }}</span></div>
            <div><span>ความยาก · อำนาจจำแนก</span><span>คำนวณเองหลังใช้สอบ</span></div>
            <p>แก้ข้อที่เคยใช้สอบแล้ว ระบบเก็บเป็นฉบับใหม่ ชุดสอบเดิมยังใช้ฉบับเดิม คะแนนและสถิติเดิมไม่เปลี่ยน</p>
        </section>
    </aside>
</div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
