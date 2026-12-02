<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'จัดการรายวิชา';
$pageTitle   = 'แก้ไขรายวิชา';
$pageScripts = ['/js/pages/course-edit.js'];
require dirname(__DIR__) . '/includes/header.php';

$offeringId = (int)($_GET['edit'] ?? 0);
$canEdit    = Security::hasPermission('course.manage');
?>
<div class="ce" id="courseEdit" data-offering="<?= $offeringId ?>" data-can-edit="<?= $canEdit ? '1' : '0' ?>" v-cloak>
    <nav class="qf-trail" aria-label="ตำแหน่ง">
        <a href="<?= Security::escape($appUrl) ?>/courses">← จัดการรายวิชา</a> ›
        <a :href="$url('/courses?offering=' + offeringId)">{{ offering ? title : 'รายวิชา' }}</a> › แก้ไขรายวิชา
    </nav>

    <div v-if="!canEdit" class="alert alert--danger" role="alert"><b>บัญชีของคุณไม่มีสิทธิ์แก้ไขรายวิชา (ต้องมีสิทธิ์จัดการรายวิชา)</b></div>
    <template v-else>
    <div v-if="error" class="alert alert--danger" role="alert" ref="error"><b>{{ error }}</b></div>

    <div v-if="offering" id="ceBody">
        <?php /* ---------- หัว ---------- */ ?>
        <section class="ed-panel ce-head">
            <div class="ed-hero__top">
                <div class="ed-hero__text">
                    <h1>แก้ไขรายวิชา {{ title }}</h1>
                    <p>{{ meta }}</p>
                </div>
                <div class="ce-head__side">
                    <span class="ce-lock"><?= ui_icon('lock', 16) ?> รหัส ชื่อวิชา และกลุ่มวิชา แก้ได้ที่งานวิชาการ</span>
                    <span class="ce-saved" :class="{ 'is-error': saved.state === 'error', 'is-busy': saved.state === 'busy' }" role="status" aria-live="polite">{{ saved.text }}</span>
                </div>
            </div>
        </section>

        <?php /* ---------- 1. บท ---------- */ ?>
        <section class="ed-panel" aria-labelledby="ceChTitle">
            <div class="ce-sec-head"><span class="form-section__num" aria-hidden="true">1</span><div><h2 id="ceChTitle">บท / หน่วยการเรียนรู้</h2><p class="qf-hint">{{ qCount === null ? 'ข้อสอบทุกข้อต้องอยู่ในบท · ปิดใช้งานบทได้ แต่บทเดิมยังอยู่ในข้อสอบที่ผูกไว้' : 'ข้อสอบทุกข้อต้องอยู่ในบท · บทที่มีข้อสอบแล้วปิดใช้งานไม่ได้' }}</p></div></div>
            <ul class="ce-list">
                <li v-if="!chapters.length" class="qf-hint">ยังไม่มีบท · กด "+ เพิ่มบท"</li>
                <li v-for="c in chapters" :key="c.id_chapters" class="ce-row" :class="{ 'is-off': isOff(c) }">
                    <b class="ce-row__label">บทที่ {{ c.chapters_no }}</b>
                    <input class="input" :value="c.name" maxlength="150" :aria-label="'ชื่อบทที่ ' + c.chapters_no" @change="renameChapter(c, $event.target)">
                    <span class="ce-count" :class="{ 'is-zero': chapterCount(c) === 0 }">{{ chapterCount(c) === null ? '' : chapterCount(c) + ' ข้อ' }}</span>
                    <button v-if="isOff(c)" class="btn btn--secondary btn--sm" type="button" :aria-label="'เปิดใช้บทที่ ' + c.chapters_no" @click="activateChapter(c)">เปิดใช้</button>
                    <button v-else class="ce-x" type="button" :disabled="chapterCount(c) > 0" :title="chapterCount(c) > 0 ? 'บทที่มีข้อสอบแล้วปิดใช้งานไม่ได้' : 'ปิดใช้งาน'" :aria-label="'ปิดใช้งานบทที่ ' + c.chapters_no" @click="deactivateChapter(c)">✕</button>
                </li>
            </ul>
            <button class="qf-add ce-add" type="button" @click="addChapter">+ เพิ่มบท</button>
        </section>

        <?php /* ---------- 2. แนวคิด ---------- */ ?>
        <section class="ed-panel" aria-labelledby="ceCoTitle">
            <div class="ce-sec-head"><span class="form-section__num" aria-hidden="true">2</span><div><h2 id="ceCoTitle">แนวคิดหลัก และแนวคิดย่อย</h2><p class="qf-hint">ใช้ติดป้ายข้อสอบและเนื้อหา และใช้รายงานผ่าน/ไม่ผ่านตามแนวคิด · แนวคิดที่ผูกกับข้อสอบแล้วลบไม่ได้</p></div></div>
            <div class="tree-tools ce-concepts-tools">
                <button type="button" :disabled="!concepts.some(isCollapsed)" @click="foldAll(false)">ขยายทั้งหมด</button>
                <button type="button" :disabled="concepts.every(isCollapsed)" @click="foldAll(true)">ยุบทั้งหมด</button>
            </div>
            <div class="ce-concepts">
                <p v-if="!concepts.length" class="qf-hint">ยังไม่มีแนวคิด · กด "+ เพิ่มแนวคิดหลัก"</p>
                <div v-for="m in concepts" :key="m.id_main_concepts" class="ce-main">
                    <div class="ce-concept ce-concept--main">
                        <button class="tree-toggle" type="button" :aria-expanded="String(!isCollapsed(m))" :aria-controls="'ceSubs-' + m.id_main_concepts" :aria-label="'แสดงหรือซ่อนแนวคิดย่อยของ ' + m.code" @click="toggleFold(m)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>
                        <input class="input ce-code" :value="m.code" maxlength="20" aria-label="รหัสแนวคิดหลัก" @change="saveConcept(m, 'main', $event.target)">
                        <input class="input" :value="m.name" maxlength="150" :aria-label="'ชื่อแนวคิดหลัก ' + m.code" @change="saveConcept(m, 'main', $event.target)">
                        <button class="ce-x" type="button" :aria-label="'ลบ ' + m.code + ' ' + m.name" @click="removeMain(m)">✕</button>
                    </div>
                    <div class="tree-fold" :class="{ 'is-collapsed': isCollapsed(m) }" :id="'ceSubs-' + m.id_main_concepts">
                        <div class="ce-subs">
                            <div v-for="s in m.subs" :key="s.id_sub_concepts" class="ce-concept ce-concept--sub">
                                <input class="input ce-code" :value="s.code" maxlength="20" aria-label="รหัสแนวคิดย่อย" @change="saveConcept(s, 'sub', $event.target)">
                                <input class="input" :value="s.name" maxlength="150" :aria-label="'ชื่อแนวคิดย่อย ' + s.code" @change="saveConcept(s, 'sub', $event.target)">
                                <button class="ce-x" type="button" :aria-label="'ลบ ' + s.code + ' ' + s.name" @click="removeSub(m, s)">✕</button>
                            </div>
                            <button class="qf-add ce-add" type="button" :aria-label="'เพิ่มแนวคิดย่อยใน ' + m.code" @click="addSub(m)">+ เพิ่มแนวคิดย่อย</button>
                        </div>
                    </div>
                </div>
            </div>
            <button class="qf-add ce-add" type="button" @click="addMain">+ เพิ่มแนวคิดหลัก</button>
        </section>

        <?php /* ---------- 3. ผลการเรียนรู้ ---------- */ ?>
        <section class="ed-panel" aria-labelledby="ceLoTitle">
            <div class="ce-sec-head"><span class="form-section__num" aria-hidden="true">3</span><div><h2 id="ceLoTitle">ผลการเรียนรู้ที่คาดหวัง (CLO)</h2><p class="qf-hint">ผูกกับข้อสอบได้ที่หน้าข้อสอบ · ผลการเรียนรู้ที่ผูกกับข้อสอบแล้วลบไม่ได้</p></div></div>
            <ul class="ce-list">
                <li v-if="!sortedOutcomes.length" class="qf-hint">ยังไม่มีผลการเรียนรู้ · กด "+ เพิ่มผลการเรียนรู้"</li>
                <li v-for="lo in sortedOutcomes" :key="lo.id_learning_outcomes" class="ce-row ce-row--lo">
                    <input class="input ce-code" :value="lo.code" maxlength="20" aria-label="รหัสผลการเรียนรู้" @change="saveOutcome(lo, $event.target)">
                    <input class="input" :value="lo.description" :aria-label="'คำอธิบาย ' + lo.code" @change="saveOutcome(lo, $event.target)">
                    <span class="ce-count" :class="{ 'is-zero': loCount(lo) === 0 }">{{ loCount(lo) }} ข้อ</span>
                    <button class="ce-x" type="button" :disabled="loCount(lo) > 0" :title="loCount(lo) > 0 ? 'ผูกกับข้อสอบแล้ว ลบไม่ได้' : 'ลบ'" :aria-label="'ลบ ' + lo.code" @click="removeOutcome(lo)">✕</button>
                </li>
            </ul>
            <button class="qf-add ce-add" type="button" @click="addOutcome">+ เพิ่มผลการเรียนรู้</button>
        </section>

        <?php /* ---------- 4. การเปิดสอน ---------- */ ?>
        <section class="ed-panel" aria-labelledby="ceOfTitle">
            <div class="ce-sec-head"><span class="form-section__num" aria-hidden="true">4</span><div><h2 id="ceOfTitle">การเปิดสอนภาค {{ offering.term_no }}/{{ offering.academic_year }}</h2><p class="qf-hint">เกณฑ์ผ่านและอาจารย์ของแต่ละกลุ่มเรียน · ใช้เฉพาะภาคนี้</p></div></div>
            <div class="ce-pass">
                <label for="cePass">เกณฑ์ผ่านของภาคนี้</label>
                <input class="input" id="cePass" type="number" min="0" max="100" step="1" :value="passValue" aria-describedby="cePassError" @change="savePass($event.target)">
                <span>%</span>
                <span class="qf-hint">ชุดสอบทุกชุดของภาคนี้ใช้ค่านี้</span>
                <span v-if="passError" class="field__error" id="cePassError">{{ passError }}</span>
            </div>
            <div class="ce-groups" id="ceGroups" ref="groups">
                <p v-if="!sections.length" class="qf-hint">ยังไม่มีกลุ่มเรียน</p>
                <div v-for="s in sections" :key="s.id_sections" class="ce-group">
                    <div class="ce-group__head"><b>กลุ่ม {{ s.section_no }}</b><span class="muted"> · นิสิต {{ s.students }} คน</span></div>
                    <div v-for="p in s.staff" :key="p.id_section_staff" class="ce-person">
                        <span class="ce-person__name">{{ p.display_name }}</span>
                        <select class="select ce-role" :class="'ce-role--' + p.staff_role" :value="p.staff_role" :aria-label="'บทบาทของ ' + p.display_name + ' ในกลุ่ม ' + s.section_no" @change="saveRole(p, $event.target)">
                            <option v-for="(label, k) in roleLabels" :key="k" :value="k">{{ label }}</option>
                        </select>
                        <button class="ce-x" type="button" :aria-label="'นำ ' + p.display_name + ' ออกจากกลุ่ม ' + s.section_no" @click="removeStaff(s, p)">✕</button>
                    </div>
                    <select class="select ce-add-person" value="" :disabled="!candidatesFor(s).length" :aria-label="'เพิ่มอาจารย์หรือผู้ช่วยสอนในกลุ่ม ' + s.section_no" @change="addStaff(s, $event.target)">
                        <option value="">+ เพิ่มอาจารย์/ผู้ช่วยสอนในกลุ่มนี้…</option>
                        <option v-for="c in candidatesFor(s)" :key="c.id" :value="c.id">{{ c.name }}{{ c.email ? ' · ' + c.email : '' }}</option>
                    </select>
                </div>
            </div>
        </section>
    </div>
    </template>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
