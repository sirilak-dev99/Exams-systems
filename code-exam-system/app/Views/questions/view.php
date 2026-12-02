<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คลังข้อสอบ';
$pageTitle   = 'ข้อสอบ';
$pageScripts = ['/js/pages/question-view.js'];
require dirname(__DIR__) . '/includes/header.php';

$questionId = (int)($_GET['view'] ?? 0);
?>
<div class="qv" id="questionView" data-question="<?= $questionId ?>" data-manage="<?= Security::hasPermission('question.manage') ? '1' : '0' ?>" v-cloak>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/questions">← คลังข้อสอบ</a> › <span>{{ q ? code(q.id_questions) : 'ข้อสอบ' }}</span></nav>
    <div v-if="error" class="alert alert--danger" role="alert"><b>{{ error }}</b></div>

    <div v-if="q" id="qvBody">
        <?php /* ---------- หัวข้อสอบ ---------- */ ?>
        <section class="ed-panel">
            <div class="ed-hero__top">
                <div class="ed-hero__text">
                    <h1><span>ข้อสอบ {{ code(q.id_questions) }}</span> <span class="badge" :class="'ex-status--' + q.status">{{ statusLabels[q.status] || q.status }}</span></h1>
                    <p>{{ meta }}</p>
                </div>
                <div class="ed-hero__actions">
                    <a class="btn btn--secondary" :href="$url('/questions/create?edit=' + encodeURIComponent(q.id_questions))"><?= ui_icon('pencil', 18) ?> แก้ไข</a>
                    <button class="btn qv-toggle" :class="q.status === 'published' ? 'btn--danger-outline' : 'btn--primary'" type="button" :disabled="toggling" @click="toggleStatus">{{ q.status === 'published' ? 'เก็บถาวร' : 'เผยแพร่' }}</button>
                </div>
            </div>
        </section>

        <div class="qv-layout">
            <div class="qv-main">
                <?php /* ---------- คำถาม ---------- */ ?>
                <section class="ed-panel" aria-labelledby="qvQTitle">
                    <h2 id="qvQTitle">คำถามและตัวเลือก</h2>
                    <p v-if="ctx.scenario && ctx.scenario.content" class="qf-preview__scenario">{{ ctx.scenario.content }}</p>
                    <p class="qv-stem">{{ q.text }}</p>
                    <p v-if="!q.image" class="qf-hint">ไม่มีรูปภาพประกอบ</p>
                    <ol class="qv-options">
                        <li v-for="(o, i) in options" :key="i" :class="{ 'is-correct': showRight(o) }"><b>{{ o.label }}.</b><span>{{ o.text }}</span><small v-if="showRight(o)">✓ เฉลย</small></li>
                        <li v-if="!options.length" class="qv-answerbox">{{ q.type === 'essay' ? '[นิสิตพิมพ์คำตอบในช่องข้อความ · อาจารย์ตรวจเอง]' : '[ช่องพิมพ์คำตอบ]' }}</li>
                    </ol>
                </section>

                <?php /* ---------- เฉลย ---------- */ ?>
                <section class="ed-panel" aria-labelledby="qvATitle">
                    <h2 id="qvATitle">เฉลยและคำอธิบาย</h2>
                    <p><b>{{ answerLabel }}</b>{{ answerText }}</p>
                    <p class="qv-explain">{{ q.explanation || 'ยังไม่มีคำอธิบายเฉลย' }}</p>
                    <p class="qf-hint">ให้นิสิตเห็นข้อนี้และคำอธิบาย: {{ Number(q.student_visible) === 1 ? 'เปิด · นิสิตเห็นเมื่อถึงเวลาแสดงเฉลยที่ตั้งในชุดสอบ' : 'ปิด' }}</p>
                </section>

                <?php /* ---------- ประวัติการใช้ ---------- */ ?>
                <section class="ed-panel ed-panel--flush" aria-labelledby="qvUTitle">
                    <div class="ed-panel__head"><h2 id="qvUTitle">ประวัติการใช้งานข้อสอบ</h2></div>
                    <div class="table-wrap">
                        <table class="table">
                            <thead><tr><th scope="col">ชุดสอบ</th><th scope="col">วันที่สอบ</th><th scope="col" class="center">ฉบับ</th><th scope="col" class="center">ผู้สอบ</th><th scope="col" class="center">ตอบถูก</th><th scope="col" class="center">p</th><th scope="col" class="center">r</th></tr></thead>
                            <tbody>
                                <tr v-if="!ctx.usage.length"><td colspan="7"><div class="empty empty--sm"><b>{{ $can('exam.manage') ? 'ยังไม่เคยใช้ในชุดสอบ' : 'ไม่มีสิทธิ์ดูชุดสอบ' }}</b></div></td></tr>
                                <tr v-for="u in ctx.usage" :key="u.exam.id_exams">
                                    <td><a :href="$url('/exams?exam=' + encodeURIComponent(u.exam.id_exams))">{{ u.exam.title }}</a></td>
                                    <td class="nowrap">{{ thaiDate(u.exam.open_at) }}</td>
                                    <td class="center">{{ u.eq.version_no }}</td>
                                    <td class="center">{{ u.stat ? u.stat.answered_count : (u.takers !== null ? u.takers : '—') }}</td>
                                    <td class="center">{{ u.stat && Number(u.stat.answered_count) ? Math.round(100 * u.stat.correct_count / u.stat.answered_count) + '%' : '—' }}</td>
                                    <td class="center">{{ u.stat ? num(u.stat.p_value, 2) : '—' }}</td>
                                    <td class="center">{{ u.stat ? num(u.stat.r_value, 2) : '—' }}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            <aside class="qv-side">
                <?php /* ---------- ข้อมูลข้อสอบ ---------- */ ?>
                <section class="ed-panel" aria-labelledby="qvInfoTitle">
                    <h2 id="qvInfoTitle">ข้อมูลข้อสอบ</h2>
                    <dl class="cv-facts qv-facts">
                        <div><dt>รายวิชา</dt><dd>{{ courseText }}</dd></div>
                        <div><dt>ชนิด</dt><dd>{{ (typeLabels[q.type] || q.type) + (q.type === 'multiple_choice' ? ' · ถูก ' + rightCount + ' ข้อ' : '') }}</dd></div>
                        <div><dt>บท</dt><dd>{{ ctx.chapter ? 'บทที่ ' + ctx.chapter.chapters_no + ' ' + ctx.chapter.name : 'ไม่ระบุบท' }}</dd></div>
                        <div><dt>การให้คะแนน</dt><dd>{{ (scoringLabels[q.scoring_logic] || q.scoring_logic || '—') + (q.manual_max_score ? ' · เต็ม ' + Number(q.manual_max_score) : '') }}</dd></div>
                        <div><dt>ระดับ Bloom</dt><dd><span class="qb-pill" :class="'qb-bloom--' + bloomKey">{{ bloom[bloomKey] || q.bloom_levels_code }}</span></dd></div>
                        <div><dt>สลับตัวเลือก</dt><dd>{{ Number(q.shuffle_options) === 1 ? 'สลับให้แต่ละคน' : 'ไม่สลับ' }}</dd></div>
                    </dl>
                    <div>
                        <span class="qf-hint">แนวคิดหลัก / แนวคิดย่อย</span>
                        <div class="qv-tags">
                            <span v-for="(t, i) in conceptTags" :key="i" class="qv-tag">{{ t }}</span>
                            <span v-if="!conceptTags.length" class="muted">ยังไม่ได้ผูกแนวคิด</span>
                        </div>
                    </div>
                    <div>
                        <span class="qf-hint qv-lo-head">ผลการเรียนรู้ (CLO) <button v-if="manage && version && outcomes.all.length" class="btn btn--ghost btn--sm" type="button" @click="openLo($event.currentTarget)">แก้ไข</button></span>
                        <div class="qv-tags">
                            <span v-for="lo in outcomes.mine" :key="lo.id_learning_outcomes" class="qv-tag" :title="lo.description">{{ lo.code }}</span>
                            <span v-if="!outcomes.mine.length" class="muted">{{ outcomes.all.length ? 'ยังไม่ได้ผูกผลการเรียนรู้' : 'รายวิชานี้ยังไม่มีผลการเรียนรู้' }}</span>
                        </div>
                    </div>
                </section>

                <?php /* ---------- คุณภาพ ---------- */ ?>
                <section class="ed-panel" aria-labelledby="qvStatTitle">
                    <h2 id="qvStatTitle">คุณภาพข้อสอบ (เฉลี่ยทุกครั้ง)</h2>
                    <div class="qv-stats">
                        <div><b>{{ ctx.usage.length }}</b><span>ครั้งที่ใช้</span></div>
                        <div><b>{{ quality.n ? quality.p.toFixed(2) : '—' }}</b><span>p ความยาก</span></div>
                        <div><b>{{ quality.n ? quality.r.toFixed(2) : '—' }}</b><span>r อำนาจจำแนก</span></div>
                    </div>
                    <p class="qv-verdict" :class="quality.cls">{{ quality.text }}</p>
                </section>

                <?php /* ---------- ฉบับ ---------- */ ?>
                <section class="ed-panel" aria-labelledby="qvVerTitle">
                    <h2 id="qvVerTitle">ฉบับของข้อสอบ</h2>
                    <ul class="qv-versions">
                        <li v-for="(ver, i) in versions" :key="ver.version_no"><b>ฉบับที่ {{ ver.version_no }}{{ i === 0 ? ' (ปัจจุบัน)' : '' }}{{ ver.parent_version_id ? ' · แก้ไขจากฉบับก่อน' : ' · สร้างข้อสอบ' }}</b><span class="muted">{{ thaiDate(ver.created_at) }}{{ i === 0 ? ' · ชุดสอบใหม่ใช้ฉบับนี้' : ' · ชุดสอบเดิมยังใช้ฉบับนี้ได้' }}</span></li>
                        <li v-if="!versions.length" class="muted">ฉบับที่ {{ (version && version.version_no) || 1 }}</li>
                    </ul>
                </section>
            </aside>
        </div>
    </div>

    <?php /* ---------- ผูกผลการเรียนรู้ ---------- */ ?>
    <div v-if="manage" class="modal" ref="loModal" role="dialog" aria-modal="true" aria-labelledby="qvLoTitle">
        <form class="modal__box modal__box--sm" novalidate @submit.prevent="saveLo">
            <div class="modal__head">
                <div class="grow">
                    <h2 id="qvLoTitle">ผลการเรียนรู้ของข้อนี้</h2>
                    <p class="muted">ผูกกับฉบับปัจจุบันของข้อสอบ</p>
                </div>
                <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
            </div>
            <div v-if="lo.error" class="alert alert--danger" role="alert"><b>{{ lo.error }}</b></div>
            <div id="qvLoList">
                <label v-for="o in outcomes.all" :key="o.id_learning_outcomes" class="check"><input type="checkbox" :value="Number(o.id_learning_outcomes)" v-model="lo.picked"><span>{{ o.code }}<small>{{ o.description }}</small></span></label>
            </div>
            <div class="modal__foot">
                <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
                <button class="btn btn--primary" type="submit" :disabled="lo.busy" :aria-busy="lo.busy ? 'true' : null">บันทึก</button>
            </div>
        </form>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
