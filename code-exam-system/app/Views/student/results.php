<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผลการสอบ';
$pageScripts = ['/js/student.js', '/js/pages/student-results.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="stu-page" id="studentResults" v-cloak>
    <template v-if="!attemptId">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero stu-hero" aria-labelledby="srTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('chart', 34) ?></span>
        <div class="greet__text">
            <h1 id="srTitle">ผลการสอบ</h1>
            <p>คะแนนของการสอบที่ส่งแล้ว คะแนนและเฉลยจะแสดงตามเวลาที่อาจารย์กำหนด</p>
        </div>
        <div v-if="results.length" class="stu-hero__stats">
            <div class="stu-hero__stat"><b>{{ results.length }}</b><span>ชุดที่ส่งแล้ว</span></div>
            <div class="stu-hero__stat"><b>{{ average }}</b><span>คะแนนเฉลี่ย</span></div>
        </div>
    </section>

    <?php /* ---------- รายการ ---------- */ ?>
    <section aria-label="รายการผลสอบ">
        <div class="stu-list" aria-live="polite">
            <state-loading v-if="state === 'loading'" rows="3"></state-loading>
            <state-error v-else-if="state === 'error'" :error="error" @retry="loadList"></state-error>
            <state-empty v-else-if="!results.length" icon="chart" title="ยังไม่มีผลการสอบ" text="เมื่อส่งข้อสอบแล้ว ผลจะแสดงที่นี่ตามเวลาที่อาจารย์กำหนด" href="/student/exams" link-text="ไปที่การสอบของฉัน"></state-empty>
            <template v-else>
                <article v-for="x in results" :key="x.id_attempts" class="stu-result">
                    <div class="stu-result__body">
                        <div class="stu-exam__top">
                            <span v-if="x.kind" class="stu-pill">{{ kindLabels[x.kind] || x.kind }}</span>
                            <span v-if="Number(x.attempt_no) > 1" class="stu-pill">ครั้งที่ {{ x.attempt_no }}</span>
                        </div>
                        <h3 class="stu-exam__title">{{ x.exam_title }}</h3>
                        <p class="stu-exam__course">{{ [x.course_code, x.course_name].filter(Boolean).join(' ') }}</p>
                        <p class="stu-result__when">ส่งเมื่อ {{ when(x.submitted_at) }}</p>
                    </div>
                    <div v-if="x._shown" class="stu-score" :class="x._pass === false ? 'is-fail' : 'is-pass'">
                        <div class="stu-score__ring" :style="{ '--p': Math.max(0, Math.min(100, x._pct)) }" role="img" :aria-label="'ได้ ' + num(x._pct) + ' เปอร์เซ็นต์'"><b>{{ Math.round(x._pct) }}%</b></div>
                        <div class="stu-score__text">
                            <b>{{ num(x.total_score) }} / {{ num(x.max_score) }}</b>
                            <span>คะแนน</span>
                            <span v-if="x._pass !== null" class="stu-pill" :class="x._pass ? 'stu-pill--done' : 'stu-pill--missed'">{{ x._pass ? 'ผ่านเกณฑ์' : 'ยังไม่ผ่านเกณฑ์' }}</span>
                            <small v-if="x.pending_manual" class="stu-score__note">รอตรวจข้ออัตนัย คะแนนอาจเปลี่ยน</small>
                        </div>
                    </div>
                    <div v-else class="stu-score is-wait">
                        <ui-icon name="lock" size="26"></ui-icon>
                        <div class="stu-score__text">
                            <b>{{ x.show_answer === 'never' ? 'ไม่แสดงคะแนน' : 'รอประกาศผล' }}</b>
                            <span>{{ x.release_note || showLabels[x.show_answer] || '' }}</span>
                        </div>
                    </div>
                    <div class="stu-exam__side">
                        <a v-if="x.answers_visible" class="btn btn--secondary" :href="$url('/student/results?attempt=' + encodeURIComponent(x.id_attempts))" :aria-label="'ดูผลรายข้อ ' + x.exam_title">ดูรายข้อ</a>
                        <span v-else class="stu-exam__note">{{ x.show_answer === 'never' ? 'ไม่มีเฉลยรายข้อ' : 'เฉลยยังไม่เปิด' }}</span>
                    </div>
                </article>
            </template>
        </div>
    </section>
    </template>

    <?php /* ---------- ผลรายข้อ ---------- */ ?>
    <section v-else class="stu-detail" aria-labelledby="srDetailTitle">
        <a class="stu-back" href="<?= Security::escape($appUrl) ?>/student/results">← กลับไปผลการสอบทั้งหมด</a>
        <div class="card stu-detail__head">
            <template v-if="head">
                <div class="grow">
                    <span class="stu-eyebrow">{{ [head.course_code, head.course_name].filter(Boolean).join(' ') }}</span>
                    <h2 id="srDetailTitle">{{ head.exam_title || 'ผลรายข้อ' }}</h2>
                    <p class="muted">ส่งเมื่อ {{ when(head.submitted_at) }}</p>
                </div>
                <div v-if="head.total_score !== null && head.total_score !== undefined" class="stu-detail__score">
                    <b>{{ num(head.total_score) }} / {{ num(head.max_score) }}</b>
                    <span>คะแนนรวม</span>
                </div>
            </template>
            <h2 v-else id="srDetailTitle">ผลรายข้อ</h2>
        </div>
        <div class="stu-list" aria-live="polite">
            <state-loading v-if="state === 'loading'" rows="3"></state-loading>
            <state-error v-else-if="state === 'error'" :error="error" @retry="loadDetail"></state-error>
            <state-empty v-else-if="!items" icon="lock" title="ยังดูผลรายข้อของการสอบนี้ไม่ได้" text="เฉลยรายข้อจะเปิดตามเวลาที่อาจารย์กำหนด"></state-empty>
            <template v-else>
                <article v-for="(it, i) in items" :key="i" class="card stu-item" :class="'stu-item--' + it._state">
                    <div class="stu-item__head">
                        <b class="stu-item__no">ข้อ {{ it.sort_order || i + 1 }}</b>
                        <span class="stu-pill">{{ typeLabels[it.type] || it.type }}</span>
                        <span class="stu-item__mark">{{ it._state === 'wait' ? 'รอตรวจ' : num(it.earned) + ' / ' + num(it.score) + ' คะแนน' }}</span>
                    </div>
                    <p class="stu-item__text">{{ it.text }}</p>
                    <template v-if="it._choice">
                        <ul class="stu-item__opts">
                            <li v-for="(o, k) in it.options" :key="k" :class="o._cls">
                                <b class="stu-item__lbl">{{ o.label || 'กขคดจฉชซ'.charAt(k) }}</b>
                                <span>{{ o.text }}</span>
                                <small v-if="o._note">{{ o._note }}</small>
                            </li>
                        </ul>
                        <p v-if="!it._chosen.length" class="stu-item__none">ไม่ได้ตอบข้อนี้</p>
                    </template>
                    <template v-else>
                        <div class="stu-item__answer">
                            <span>คำตอบของคุณ</span>
                            <p>{{ it.answer_text && String(it.answer_text).trim() ? it.answer_text : 'ไม่ได้ตอบข้อนี้' }}</p>
                        </div>
                        <div v-if="it._right" class="stu-item__answer stu-item__answer--right">
                            <span>{{ it.type === 'matching' ? 'คู่ที่ถูก' : 'คำตอบที่ยอมรับ' }}</span>
                            <p>{{ it._right }}</p>
                        </div>
                    </template>
                    <div v-if="it.explanation" class="stu-item__note"><b>คำอธิบาย</b><p>{{ it.explanation }}</p></div>
                    <div v-if="it.feedback" class="stu-item__note stu-item__note--fb"><b>ความเห็นจากผู้ตรวจ</b><p>{{ it.feedback }}</p></div>
                </article>
            </template>
        </div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
