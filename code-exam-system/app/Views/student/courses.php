<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'รายวิชาของฉัน';
$pageScripts = ['/js/student.js', '/js/pages/student-courses.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="vue-page" id="scApp" v-cloak>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero stu-hero" aria-labelledby="scTitle">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('book', 34) ?></span>
    <div class="greet__text">
        <h1 id="scTitle">รายวิชาของฉัน</h1>
        <p>รายวิชาที่ลงทะเบียนในแต่ละภาคการศึกษา พร้อมกลุ่มเรียนและอาจารย์ผู้สอน</p>
    </div>
    <div v-if="currentTerm" class="stu-hero__stat">
        <b>{{ activeCount }}</b>
        <span>รายวิชา · ภาค {{ currentTerm.no }}/{{ currentTerm.year }}</span>
    </div>
</section>

<?php /* ---------- ภาคการศึกษา ---------- */ ?>
<div v-if="terms.length > 1" class="stu-tabs" role="group" aria-label="เลือกภาคการศึกษา">
    <button v-for="t in terms" :key="t.key" class="stu-tab" :class="{ 'is-on': t.key === current }" type="button" :aria-pressed="String(t.key === current)" @click="current = t.key">ภาค {{ t.no }}/{{ t.year }}<template v-if="t.active"> (ปัจจุบัน)</template></button>
</div>

<?php /* ---------- รายการ ---------- */ ?>
<section aria-label="รายวิชา">
    <div class="stu-grid" aria-live="polite">
        <state-loading v-if="state === 'loading'" rows="3"></state-loading>
        <state-error v-else-if="state === 'error'" :error="error" @retry="load"></state-error>
        <state-empty v-else-if="!courses.length" icon="book" title="ยังไม่มีรายวิชาที่ลงทะเบียน" text="เมื่อคณะเพิ่มรายชื่อคุณในรายวิชา รายวิชาจะแสดงที่นี่"></state-empty>
        <state-empty v-else-if="!shown.length" icon="book" title="ไม่มีรายวิชาในภาคนี้"></state-empty>
        <template v-else>
            <article v-for="c in shown" :key="c.course_offerings_id + '-' + c.course_code" class="stu-course" :class="{ 'is-dropped': c.enrollment_status === 'dropped' }">
                <div class="stu-course__head">
                    <span class="stu-course__code">{{ c.course_code }}</span>
                    <span class="stu-pill" :class="'stu-pill--' + (c.enrollment_status || 'enrolled')">{{ statusLabels[c.enrollment_status] || c.enrollment_status }}</span>
                </div>
                <h2 class="stu-course__name">{{ c.course_name }}</h2>
                <ul class="stu-course__meta">
                    <li><ui-icon name="users" size="18"></ui-icon><span>กลุ่มเรียน {{ c.section_no || '—' }}</span></li>
                    <li><ui-icon name="school" size="18"></ui-icon><span>{{ teachers(c) }}</span></li>
                </ul>
                <div class="stu-course__foot">
                    <span class="muted">{{ c.exam_count !== null && c.exam_count !== undefined ? 'ชุดสอบ ' + c.exam_count + ' ชุด' : '' }}</span>
                    <a class="stu-link" :href="$url('/student/exams?course=' + encodeURIComponent(c.courses_id))" :aria-label="'ดูการสอบของวิชา ' + c.course_code + ' ' + c.course_name">ดูการสอบ<ui-icon name="arrow" size="18"></ui-icon></a>
                </div>
            </article>
        </template>
    </div>
</section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
