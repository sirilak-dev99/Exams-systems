<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผลสอบและรายงาน';
$pageTitle   = 'ผลสอบและรายงาน';
$pageScripts = ['/js/pages/report-charts.js', '/js/pages/results-home.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="rh" id="resultsHome" v-cloak>
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-label="ผลสอบและรายงาน">
        <svg class="hub-hero__deco cm-hero__deco" aria-hidden="true" width="460" height="180" viewBox="0 0 460 180"><path d="M30 150c-6-40 14-74 52-86-6 38-24 70-52 86z" fill="#FFF2B2"/><path d="M60 156c4-34 30-58 64-60-10 32-34 54-64 60z" fill="#C9DBF0"/><rect x="200" y="20" width="96" height="150" rx="10" fill="#FFFFFF" fill-opacity=".9"/><path d="M226 60l10 10 20-20M226 100l10 10 20-20" stroke="#7FA8D6" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/><rect x="320" y="110" width="20" height="60" rx="3" fill="#C9DBF0"/><rect x="348" y="80" width="20" height="90" rx="3" fill="#7FA8D6"/><rect x="376" y="40" width="20" height="130" rx="3" fill="#7FA8D6"/><path d="M418 14h10v12h12v10h-12v12h-10V36h-12V26h12z" fill="#C9DBF0"/></svg>
        <span class="dash-hero__icon"><svg width="72" height="72" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="12" width="4" height="9" rx="1" fill="currentColor"/><rect x="10" y="6" width="4" height="15" rx="1" fill="currentColor"/><rect x="17" y="9" width="4" height="12" rx="1" fill="currentColor"/></svg></span>
        <div class="greet__text">
            <h1>ผลสอบและรายงาน</h1>
            <p>ติดตามคะแนน วิเคราะห์ผลสอบ และตรวจสอบคุณภาพข้อสอบ</p>
        </div>
    </section>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters" aria-label="ตัวกรองผลสอบ">
        <label v-for="x in filterDefs" :key="x.key" class="qb-filter" :for="x.id">
            <span class="qb-filter__icon" aria-hidden="true"><ui-icon :name="x.icon" :size="22"></ui-icon></span>
            <span class="qb-filter__text"><b>{{ x.label }}</b><select :id="x.id" v-model="f[x.key]" @change="filterChanged(x.key)"><option value="">{{ x.all }}</option><option v-for="o in options[x.key]" :key="o[0]" :value="o[0]">{{ o[1] }}</option></select></span>
        </label>
        <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาชุดสอบ</span><input type="search" v-model="f.q" @input="page = 1" placeholder="ค้นหาชื่อชุดสอบ" autocomplete="off"></label>
    </section>

    <?php /* ---------- สรุป ---------- */ ?>
    <section class="card qb-stats" aria-label="สรุปผลสอบล่าสุด">
        <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('users', 24) ?></span><span><small>ผู้มีสิทธิ์สอบ</small><b>{{ sum ? sum.eligible_count + ' คน' : '—' }}</b></span></div>
        <div class="qb-stat qb-stat--ok"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('check', 24) ?></span><span><small>ส่งข้อสอบแล้ว{{ sum && sum.eligible_count ? ' (' + fmt(100 * sum.submitted_count / sum.eligible_count, 1) + '%)' : '' }}</small><b>{{ sum ? sum.submitted_count + ' คน' : '—' }}</b></span></div>
        <div class="qb-stat rh-stat--warn"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('clip', 24) ?></span><span><small>ยังไม่เข้าสอบ</small><b>{{ sum ? sum.not_taken_count + ' คน' : '—' }}</b></span></div>
        <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('chart', 24) ?></span><span><small>คะแนนเฉลี่ย</small><b>{{ sum && sum.mean_score !== null ? fmt(sum.mean_score, 1) + ' / ' + Number(selected.total_score) : '—' }}</b></span></div>
    </section>
    <p class="qf-hint rh-note">{{ selected ? 'ตัวเลขด้านบนเป็นของชุดสอบ "' + selected.title + '"' + (selected.offering ? ' · ' + selected.offering.course_code : '') : '' }}</p>

    <?php /* ---------- กราฟ ---------- */ ?>
    <div class="rh-two">
        <section class="ed-panel" aria-labelledby="rhDistTitle">
            <div class="rh-panel-head">
                <h2 id="rhDistTitle"><?= ui_icon('chart', 22) ?> การกระจายคะแนน (%)</h2>
                <label class="sr-only" for="rhExam">ชุดสอบที่แสดงกราฟ</label>
                <select class="select rh-exam" id="rhExam" v-model="selectedId" :disabled="!filtered.length">
                    <option v-for="e in filtered" :key="e.id_exams" :value="String(e.id_exams)">{{ e.title + (e.offering ? ' · ' + e.offering.course_code : '') }}</option>
                </select>
            </div>
            <div class="rh-read">
                <template v-if="percents.length">
                    <p>อ่านกราฟนี้: แท่งแต่ละแท่ง = จำนวนนิสิตที่ได้คะแนนในช่วงนั้น · สีฟ้า = ผ่านเกณฑ์{{ selectedPass !== null ? ' ' + selectedPass + '%' : '' }} · สีส้ม = ต่ำกว่าเกณฑ์</p>
                    <p>สรุป: ผ่าน {{ passedCount }} คน ไม่ผ่าน {{ percents.length - passedCount }} คน · นิสิตส่วนใหญ่ได้ {{ topBin }}%</p>
                </template>
            </div>
            <div>
                <rc-histogram v-if="percents.length" :percents="percents" :pass="selectedPass"></rc-histogram>
                <div v-else class="empty empty--sm"><b>{{ selected ? 'ยังไม่มีผู้ส่งข้อสอบในชุดนี้' : 'ยังไม่มีชุดสอบ' }}</b></div>
            </div>
            <div class="rc-legend"><span><i class="rc-key rc-key--pass"></i> ผ่านเกณฑ์</span><span><i class="rc-key rc-key--low"></i> ต่ำกว่าเกณฑ์</span></div>
        </section>
        <section class="ed-panel" aria-labelledby="rhLineTitle">
            <h2 id="rhLineTitle"><?= ui_icon('arrow', 22) ?> คะแนนเฉลี่ยรายชุดสอบ{{ selected && selected.offering ? ' · ' + selected.offering.course_code : '' }}</h2>
            <div class="rh-read"><p v-if="linePoints.length">อ่านกราฟนี้: แต่ละจุด = คะแนนเฉลี่ยของชุดสอบหนึ่งในภาคนี้ เรียงตามวันสอบ · เส้นประ = เกณฑ์ผ่าน</p></div>
            <div>
                <rc-line v-if="linePoints.length" :points="linePoints" :pass="selectedPass"></rc-line>
                <div v-else-if="selected && selected.offering" class="empty empty--sm"><b>ยังไม่มีคะแนนของรายวิชานี้</b></div>
            </div>
        </section>
    </div>

    <?php /* ---------- รายการและคุณภาพ ---------- */ ?>
    <div class="rh-bottom">
        <section class="card card--flush" aria-labelledby="rhListTitle">
            <div class="card__head ex-head"><h2 id="rhListTitle"><?= ui_icon('file', 24) ?> รายการผลสอบ</h2></div>
            <div class="table-wrap">
                <table class="table qb-table">
                    <thead><tr><th scope="col">ชุดสอบ</th><th scope="col" class="center">ผู้สอบ</th><th scope="col" class="center">เฉลี่ย</th><th scope="col">สถานะ</th><th scope="col" class="center">จัดการ</th></tr></thead>
                    <tbody>
                        <tr v-if="!filtered.length"><td colspan="5"><div class="empty"><b>{{ loadError || (loading ? 'กำลังโหลด…' : exams.length ? 'ไม่พบชุดสอบตามตัวกรอง' : 'ยังไม่มีชุดสอบที่เปิดสอบแล้ว') }}</b></div></td></tr>
                        <tr v-for="e in shown" :key="e.id_exams">
                            <td><b class="block">{{ e.title }}</b><small class="muted">{{ examSub(e) }}</small></td>
                            <td class="center nowrap">{{ e.report && e.report.summary ? e.report.summary.submitted_count + ' / ' + e.report.summary.eligible_count : '—' }}</td>
                            <td class="center">{{ avgPercent(e) === null ? '—' : fmt(avgPercent(e)) + '%' }}</td>
                            <td><span class="badge" :class="'ex-status--' + statusOf(e)">{{ statusLabels[statusOf(e)] || statusOf(e) }}</span></td>
                            <td class="center"><a class="btn btn--secondary btn--sm" :href="$url('/exams?report=' + encodeURIComponent(e.id_exams))" :aria-label="'ดูรายงาน ' + e.title">ดูรายงาน</a></td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class="ex-foot">
                <span aria-live="polite">{{ filtered.length ? 'แสดง ' + (start + 1) + ' – ' + (start + shown.length) + ' จาก ' + filtered.length + ' รายการ' : '' }}</span>
                <nav class="pager" aria-label="เลือกหน้า"><template v-if="pages > 1"><button v-for="i in pages" :key="i" class="pager__btn" :class="{ 'is-current': i === current }" type="button" :aria-label="'หน้า ' + i" @click="page = i">{{ i }}</button></template></nav>
            </div>
        </section>
        <section class="ed-panel rh-quality" aria-labelledby="rhQTitle">
            <h2 id="rhQTitle"><?= ui_icon('search', 22) ?> คุณภาพข้อสอบ</h2>
            <p class="muted">{{ selected ? selected.title + (selected.offering ? ' · ' + selected.offering.course_code : '') : '' }}</p>
            <div class="qv-stats">
                <div v-for="m in qualityRows" :key="m.label"><span>{{ m.label }}</span><b>{{ m.value }}</b><small :class="{ 'is-warn': m.warn }">{{ m.tag }}</small></div>
            </div>
            <p class="qf-hint">{{ quality.note }}</p>
            <a class="btn btn--primary btn--block" :href="selected ? $url('/exams?report=' + encodeURIComponent(selected.id_exams) + '#analysis') : '#'"><?= ui_icon('chart', 18) ?> วิเคราะห์ข้อสอบ</a>
            <div class="rh-qbtns">
                <a class="btn btn--secondary" :href="selected ? $url('/exams?report=' + encodeURIComponent(selected.id_exams) + '#export') : '#'"><?= ui_icon('upload', 18) ?> ส่งออกรายงาน</a>
                <button class="btn btn--secondary" type="button" @click="print"><?= ui_icon('file', 18) ?> พิมพ์รายงาน</button>
            </div>
        </section>
    </div>

    <?php /* ---------- คะแนนรวมรายวิชา ---------- */ ?>
    <section v-if="f.course" class="card card--flush" aria-labelledby="rhCourseTitle">
        <div class="card__head ex-head">
            <div class="grow">
                <h2 id="rhCourseTitle"><?= ui_icon('school', 24) ?> คะแนนรวมทั้งรายวิชา</h2>
                <p class="muted">{{ courseSub }}</p>
            </div>
            <button class="btn btn--secondary btn--sm" type="button" :disabled="!course.report" @click="courseCsv"><?= ui_icon('upload', 18) ?> ดาวน์โหลด CSV</button>
        </div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead><tr><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-นามสกุล</th><th scope="col" class="center">สอบแล้ว</th><th scope="col" class="center">คะแนนรวม</th><th scope="col" class="center">ร้อยละ</th></tr></thead>
                <tbody>
                    <tr v-if="course.message"><td colspan="5"><div class="empty">{{ course.message }}</div></td></tr>
                    <tr v-for="s in courseStudents" :key="s.users_id || s.student_code">
                        <td class="code nowrap">{{ s.student_code || '—' }}</td>
                        <td>{{ s.display_name }}</td>
                        <td class="center">{{ s.completed_exams || 0 }}</td>
                        <td class="center nowrap">{{ fmt(s.total_earned_score, 2).replace(/\.00$/, '') }} / {{ fmt(s.total_max_score, 2).replace(/\.00$/, '') }}</td>
                        <td class="center">{{ pct(s) === null ? '—' : fmt(pct(s), 1) + '%' }}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
