<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'จัดการชุดสอบ';
$pageTitle   = 'คุมสอบ';
$pageScripts = ['/js/pages/exam-proctor.js'];
require dirname(__DIR__) . '/includes/header.php';

$examId = (int)($_GET['proctor'] ?? 0);
?>
<div class="pc" id="examProctor" data-exam="<?= $examId ?>" v-cloak>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/exams">← จัดการชุดสอบ</a> › <span>{{ detail ? detail.exam.title : 'คุมสอบ' }}</span></nav>
    <div v-if="error" class="alert alert--danger" role="alert"><b>{{ error }}</b></div>

    <div v-if="detail" id="pcBody">
        <?php /* ---------- แบนเนอร์ ---------- */ ?>
        <section class="greet pc-hero" aria-labelledby="pcTitle">
            <svg class="pc-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
            <span class="pc-hero__icon" aria-hidden="true"><?= ui_icon('shield', 36) ?></span>
            <div class="pc-hero__text">
                <span class="pc-eyebrow">ห้องคุมสอบ <span class="badge" :class="'ex-status--' + (examClass[status] || 'archived')">{{ examLabels[status] || status }}</span></span>
                <h1 id="pcTitle">{{ detail.exam.title }}</h1>
                <ul class="pc-meta" aria-label="รายละเอียดการสอบ">
                    <li v-for="m in meta" :key="m[0]" :class="'pc-meta__' + m[0]">{{ m[1] }}</li>
                </ul>
            </div>
            <div class="pc-clock" :class="'pc-clock--' + status" role="timer" aria-live="off">
                <span>{{ clockLabel }}</span>
                <b v-if="status === 'live' || status === 'before'" id="pcClock" ref="clock" key="cd"></b>
                <b v-else id="pcClock" key="text">{{ status === 'ended' ? 'ยังไม่ได้กดปิดการสอบ' : status === 'draft' ? 'ยังเป็นฉบับร่าง' : 'ปิดการสอบแล้ว' }}</b>
                <small>{{ windowText }}</small>
            </div>
        </section>

        <div class="pc-grid">
            <?php /* ---------- รหัสเข้าสอบ ---------- */ ?>
            <section class="card pc-code" aria-labelledby="pcCodeTitle">
                <div class="pc-card__head">
                    <span class="pc-card__icon" aria-hidden="true"><?= ui_icon('lock', 22) ?></span>
                    <div class="grow">
                        <h2 id="pcCodeTitle">รหัสเข้าสอบ</h2>
                        <p>แจ้งรหัสนี้ให้นิสิตในห้องสอบ ใช้ทั้งตอนเริ่มสอบและตอนกลับเข้าสอบ</p>
                    </div>
                    <button v-if="canEditCodes" class="btn btn--primary" type="button" ref="newCode" :disabled="busy === 'code'" :aria-busy="busy === 'code' ? 'true' : null" @click="newCode"><?= ui_icon('refresh', 18) ?> สร้างรหัสใหม่</button>
                </div>
                <div class="pc-code__list" aria-live="polite">
                    <div v-if="!needCode" class="pc-code__empty"><b>ชุดสอบนี้ไม่ใช้รหัสเข้าสอบ</b><span>นิสิตที่มีสิทธิ์เข้าสอบผ่านลิงก์ได้เลย</span></div>
                    <p v-else-if="!codesLoaded" class="muted">กำลังโหลดรหัสเข้าสอบ…</p>
                    <template v-else>
                        <div v-if="!activeCodes.length" class="pc-code__empty"><b>ยังไม่มีรหัสที่ใช้ได้</b><span>{{ canEditCodes ? 'นิสิตเริ่มสอบหรือกลับเข้าสอบไม่ได้จนกว่าจะกด "สร้างรหัสใหม่"' : 'การสอบนี้ไม่ได้เปิดอยู่' }}</span></div>
                        <div v-for="c in activeCodes" :key="c.id_exam_access_codes" class="pc-code__row" :class="{ 'is-low': codeLeft(c) < 60000 }">
                            <div class="pc-code__top">
                                <span class="pc-code__scope">ใช้กับ{{ sectionName(c.sections_id) }}</span>
                                <span class="pc-code__left">ใช้ได้อีก {{ span(codeLeft(c)) }}</span>
                            </div>
                            <div class="pc-code__main">
                                <div class="pc-code__tiles" role="text" :aria-label="'รหัส ' + c.access_code.split('').join(' ')">
                                    <span v-for="(ch, i) in c.access_code.split('')" :key="i" class="pc-code__tile" aria-hidden="true">{{ ch }}</span>
                                </div>
                                <button v-if="canEditCodes" class="btn btn--danger-outline" type="button" :disabled="busy === 'revoke' + c.id_exam_access_codes" :aria-label="'ปิดรหัส ' + c.access_code + ' ก่อนหมดเวลา'" @click="revoke(c)">ปิดรหัส</button>
                            </div>
                            <div class="pc-code__bar" aria-hidden="true"><span :style="{ width: codeBar(c) + '%' }"></span></div>
                        </div>
                        <div v-if="pastCodes.length" class="pc-past">
                            <span class="pc-past__title">รหัสก่อนหน้า</span>
                            <ul>
                                <li v-for="c in pastCodes" :key="c.id_exam_access_codes">
                                    <b class="pc-past__code">{{ c.access_code }}</b>
                                    <span>{{ sectionName(c.sections_id) }}</span>
                                    <span class="pc-past__st" :class="{ 'is-closed': c.status === 'revoked' }">{{ c.status === 'revoked' ? 'ปิดแล้ว ' + (c.revoked_at ? hmSql(c.revoked_at) + ' น.' : '') : 'หมดอายุ ' + hmSql(c.valid_until) + ' น.' }}</span>
                                </li>
                            </ul>
                        </div>
                    </template>
                </div>
            </section>

            <?php /* ---------- เครื่องมือ ---------- */ ?>
            <section class="card pc-tools-card" aria-labelledby="pcToolsTitle">
                <div class="pc-card__head">
                    <span class="pc-card__icon" aria-hidden="true"><?= ui_icon('gear', 22) ?></span>
                    <h2 id="pcToolsTitle" class="grow">เครื่องมือผู้คุมสอบ</h2>
                </div>
                <div class="pc-tools-list">
                    <button class="pc-tool" type="button" @click="copyLink"><?= ui_icon('link', 20) ?><span><b>คัดลอกลิงก์เข้าสอบ</b><small>ส่งให้นิสิตเปิดเข้าห้องสอบ</small></span></button>
                    <button class="pc-tool" type="button" @click="openCtrl($event.currentTarget, null)"><?= ui_icon('bolt', 20) ?><span><b>สั่งการระหว่างสอบ</b><small>ต่อเวลา พักการสอบ หรือบังคับออก</small></span></button>
                    <button v-if="published" class="pc-tool" type="button" ref="fixOpen" @click="openFix($event.currentTarget, '')"><?= ui_icon('pencil', 20) ?><span><b>แก้ข้อสอบระหว่างสอบ</b><small>เปลี่ยนเป็นฉบับใหม่ ใช้กับทุกคนทันที</small></span></button>
                    <a class="pc-tool" :href="$url('/exams?exam=' + encodeURIComponent(detail.exam.id_exams))"><?= ui_icon('eye', 20) ?><span><b>รายละเอียดชุดสอบ</b><small>เงื่อนไข ข้อสอบ และสิทธิ์สอบ</small></span></a>
                </div>
                <button v-if="published" class="btn btn--danger btn--block" type="button" :disabled="busy === 'close'" @click="closeExam"><?= ui_icon('lock', 18) ?> ปิดการสอบ</button>
            </section>
        </div>

        <?php /* ---------- ตัวเลขสรุป ---------- */ ?>
        <section class="card pc-stats" aria-label="สรุปผู้เข้าสอบ">
            <div class="pc-stats__row">
                <div class="qb-stat pc-stat--live"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('play', 24) ?></span><div><small>กำลังทำ</small><b>{{ count.in_progress }}</b></div></div>
                <div class="qb-stat qb-stat--ok"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('check', 24) ?></span><div><small>ส่งแล้ว</small><b>{{ count.submitted }}</b></div></div>
                <div class="qb-stat pc-stat--wait"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('clip', 24) ?></span><div><small>ยังไม่เข้าสอบ</small><b>{{ count.not_taken }}</b></div></div>
                <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('users', 24) ?></span><div><small>มีสิทธิ์สอบ</small><b>{{ students.length }}</b></div></div>
            </div>
            <div class="pc-progress">
                <div class="pc-progress__bar" aria-hidden="true"><span class="pc-progress__done" :style="{ width: count.submitted / (students.length || 1) * 100 + '%' }"></span><span class="pc-progress__live" :style="{ width: count.in_progress / (students.length || 1) * 100 + '%' }"></span></div>
                <span id="pcProgressText">{{ progressText }}</span>
            </div>
        </section>

        <?php /* ---------- รายชื่อนิสิต ---------- */ ?>
        <section class="ed-panel ed-panel--flush" aria-labelledby="pcListTitle">
            <div class="ed-panel__head">
                <h2 id="pcListTitle">นิสิตในห้องสอบ</h2>
                <div class="pc-tools">
                    <select class="select" id="pcSection" v-model="sec" aria-label="กลุ่มเรียน">
                        <option value="">ทุกกลุ่ม</option>
                        <option v-for="s in detail.sections || []" :key="s.sections_id" :value="String(s.sections_id)">กลุ่ม {{ s.section_no }}</option>
                    </select>
                    <input class="input" type="search" id="pcSearch" v-model="term" placeholder="ค้นหาชื่อหรือรหัสนิสิต" aria-label="ค้นหานิสิต">
                </div>
            </div>
            <div class="qf-chips er-chips" role="group" aria-label="กรองตามสถานะ">
                <button v-for="c in chips" :key="c[0]" class="er-chip" :class="{ 'is-on': filter === c[0] }" type="button" :aria-pressed="String(filter === c[0])" @click="filter = c[0]">{{ c[1] }} {{ c[2] }}</button>
            </div>
            <div class="table-wrap">
                <table class="table qb-table">
                    <thead><tr><th scope="col">นิสิต</th><th scope="col">กลุ่ม</th><th scope="col">สถานะ</th><th scope="col">ครั้งที่</th><th scope="col">ส่งเมื่อ</th><th scope="col" class="center">คะแนน</th><th scope="col"><span class="sr-only">สั่งการ</span></th></tr></thead>
                    <tbody>
                        <tr v-if="!rows.length"><td colspan="7"><div class="empty empty--sm"><b>{{ students.length ? 'ไม่พบนิสิตตามตัวกรอง' : 'ยังไม่มีนิสิตที่มีสิทธิ์สอบชุดนี้' }}</b></div></td></tr>
                        <tr v-for="s in rows" :key="s.user_id || s.student_code" :class="{ 'is-muted': s.participation_status === 'not_taken' }">
                            <td><b class="block">{{ s.display_name }}</b><small class="muted">{{ s.student_code || '' }}</small></td>
                            <td>{{ s.section_no || '—' }}</td>
                            <td><span class="badge" :class="'ex-status--' + stClass[s.participation_status]">{{ stLabels[s.participation_status] }}</span></td>
                            <td class="center">{{ s.attempt_no ? s.attempt_no : '—' }}</td>
                            <td class="nowrap">{{ s.participation_status === 'submitted' ? dayTime(s.submitted_at) : '—' }}</td>
                            <td class="center nowrap">{{ s.participation_status === 'submitted' && s.score !== null ? Number(s.score) + ' / ' + Number(s.max_score) : '—' }}</td>
                            <td class="num nowrap"><button v-if="s.participation_status === 'in_progress' && s.id_attempts" class="link-btn" type="button" :aria-label="'สั่งการเฉพาะ ' + s.display_name" @click="openCtrl($event.currentTarget, s.id_attempts)">สั่งการ</button></td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class="ex-foot"><span aria-live="polite">แสดง {{ rows.length }} จาก {{ students.length }} คน</span><span class="muted">{{ updated }}</span></div>
        </section>
        <p class="qf-hint">ข้อมูลในหน้านี้อัปเดตเองทุก 10 วินาที</p>

        <?php /* ---------- ประวัติแก้ข้อสอบ ---------- */ ?>
        <section class="ed-panel" aria-labelledby="pcEvTitle">
            <h2 id="pcEvTitle">ประวัติการสั่งการระหว่างสอบ</h2>
            <ul class="er-history" aria-live="polite">
                <li v-if="!events.list.length" class="muted">{{ events.ok ? 'ยังไม่มีการสั่งการระหว่างสอบ' : 'โหลดประวัติไม่สำเร็จ' }}</li>
                <li v-for="(ev, i) in events.list" :key="ev.id_exam_control_events || i">
                    <b>{{ ctrlLabels[ev.event_type] || ev.event_type }}</b><span> · {{ ev.sections_id ? 'กลุ่ม ' + (ev.section_no || ev.sections_id) + ' · ' : '' }}มีผล {{ Number(ev.affected_attempts_count || 0) }} คน</span>
                    <small class="block muted">{{ ev.reason }} — {{ ev.triggered_by_name || '' }} · {{ dayTime(ev.triggered_at) }}</small>
                </li>
            </ul>
        </section>

        <section class="ed-panel" aria-labelledby="pcRelTitle">
            <h2 id="pcRelTitle">ประวัติการแก้ข้อสอบระหว่างสอบ</h2>
            <ul class="er-history">
                <li v-if="!releases.length" class="muted">ยังไม่มีการแก้ข้อสอบระหว่างสอบ</li>
                <li v-for="(r, i) in releases" :key="r.id_exam_version_releases || i">
                    <div><b class="block">{{ releaseTitle(r) }} · เปลี่ยนเป็นฉบับใหม่</b><small class="muted">{{ dayTime(r.released_at) }} · {{ r.release_reason }}</small></div>
                </li>
            </ul>
        </section>
    </div>

<?php /* ---------- แก้ข้อสอบระหว่างสอบ ---------- */ ?>
<div class="modal" ref="fixModal" role="dialog" aria-modal="true" aria-labelledby="pcFixTitle">
    <form class="modal__box" novalidate @submit.prevent="saveFix">
        <div class="modal__head">
            <div class="grow">
                <h2 id="pcFixTitle">แก้ข้อสอบระหว่างสอบ</h2>
                <p class="muted">เปลี่ยนข้อในชุดสอบเป็นฉบับใหม่ของข้อสอบเดิม ไม่ต้องปิดชุดสอบ · ระบบเก็บฉบับเดิม ผู้แก้ เวลา และเหตุผล</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div v-if="fix.error" class="alert alert--danger" role="alert"><b>{{ fix.error }}</b></div>
        <div class="field">
            <label class="field__label" for="pcFixQ">ข้อที่จะแก้<span class="req">*</span></label>
            <select class="select" id="pcFixQ" ref="fixQ" v-model="fix.q" @change="loadVersions">
                <option v-for="q in (detail ? detail.questions || [] : [])" :key="q.id_exam_questions" :value="String(q.id_exam_questions)">ข้อ {{ q.sort_order }} · {{ shortText(q.text) }}</option>
            </select>
        </div>
        <div class="field">
            <label class="field__label" for="pcFixVer">ใช้ฉบับ<span class="req">*</span></label>
            <select class="select" id="pcFixVer" v-model="fix.ver" :disabled="!fix.newer.length" aria-describedby="pcFixVerHint">
                <option v-for="v in fix.newer" :key="v.id_question_versions" :value="String(v.id_question_versions)">ฉบับที่ {{ v.version_no }} · {{ dayTime(v.created_at) }}{{ v.content_snapshot && v.content_snapshot.note ? ' · ' + v.content_snapshot.note : '' }}</option>
            </select>
            <small class="qf-hint" id="pcFixVerHint">{{ fixHint }}</small>
            <a class="er-link" id="pcFixEdit" :href="fixEditUrl" aria-describedby="pcFixEditHint">แก้ไขข้อสอบเพื่อสร้างฉบับใหม่ →</a>
            <small class="qf-hint" id="pcFixEditHint">บันทึกแล้วระบบพากลับมาที่หน้านี้ให้เลือกฉบับใหม่ต่อได้เลย</small>
        </div>
        <div class="field">
            <label class="field__label" for="pcFixReason">เหตุผล<span class="req">*</span></label>
            <input class="input" id="pcFixReason" ref="fixReason" v-model="fix.reason" maxlength="255" placeholder="เช่น ตัวเลือก ค. พิมพ์หน่วยผิด" aria-describedby="pcFixReasonError" :aria-invalid="fix.reasonError ? 'true' : null">
            <small v-if="fix.reasonError" class="field__error" id="pcFixReasonError">{{ fix.reasonError }}</small>
        </div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" :disabled="fix.busy || !fix.newer.length" :aria-busy="fix.busy ? 'true' : null">ใช้กับทุกคนทันที</button>
        </div>
    </form>
</div>

<?php /* ---------- สั่งการระหว่างสอบ ---------- */ ?>
<div class="modal" ref="ctrlModal" role="dialog" aria-modal="true" aria-labelledby="pcCtrlTitle">
    <form class="modal__box" id="pcCtrlForm" novalidate @submit.prevent="saveCtrl">
        <div class="modal__head">
            <div class="grow">
                <h2 id="pcCtrlTitle">สั่งการระหว่างสอบ</h2>
                <p class="muted">มีผลเฉพาะนิสิตที่กำลังทำข้อสอบอยู่</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div v-if="ctrl.error" class="alert alert--danger" role="alert"><b>{{ ctrl.error }}</b></div>
        <fieldset class="pc-acts">
            <legend class="field__label">ต้องการทำอะไร</legend>
            <label v-for="a in ctrlActs" :key="a[0]" class="pc-act" :class="{ 'pc-act--danger': a[0] === 'close_early' }"><input type="radio" name="pcAct" :value="a[0]" v-model="ctrl.act"><span><b>{{ ctrlLabels[a[0]] }}</b><small>{{ a[1] }}</small></span></label>
        </fieldset>
        <div class="form-grid form-grid--2">
            <div class="field">
                <label class="field__label" for="pcCtrlScope">ใช้กับ</label>
                <select class="select" id="pcCtrlScope" v-model="ctrl.scope">
                    <option value="">ทุกคนที่กำลังทำ ({{ live.length }} คน)</option>
                    <option v-for="sec in (detail ? detail.sections || [] : [])" :key="'s' + sec.sections_id" :value="'s:' + sec.sections_id">เฉพาะกลุ่ม {{ sec.section_no }} ({{ liveIn(sec) }} คน)</option>
                    <option v-for="s in live" :key="'a' + s.id_attempts" :value="'a:' + s.id_attempts">{{ s.student_code }} {{ s.display_name }}</option>
                </select>
            </div>
            <div v-if="ctrlNeedMin[ctrl.act]" class="field">
                <label class="field__label" for="pcCtrlMin">{{ ctrl.act === 'pause' ? 'พักนานกี่นาที' : 'ต่อเวลากี่นาที' }}<span class="req">*</span></label>
                <input class="input" id="pcCtrlMin" ref="ctrlMin" v-model="ctrl.min" type="number" min="1" max="600" step="1" inputmode="numeric" aria-describedby="pcCtrlMinError" :aria-invalid="ctrl.minError ? 'true' : 'false'">
                <span v-if="ctrl.minError" class="field__error" id="pcCtrlMinError">{{ ctrl.minError }}</span>
            </div>
        </div>
        <div class="field">
            <label class="field__label" for="pcCtrlReason">เหตุผล<span class="req">*</span></label>
            <input class="input" id="pcCtrlReason" ref="ctrlReason" v-model="ctrl.reason" @input="ctrl.reasonError = ''" maxlength="255" placeholder="เช่น ไฟดับในห้องสอบ 10 นาที" aria-describedby="pcCtrlReasonError" :aria-invalid="ctrl.reasonError ? 'true' : 'false'">
            <span v-if="ctrl.reasonError" class="field__error" id="pcCtrlReasonError">{{ ctrl.reasonError }}</span>
        </div>
        <p class="pc-ctrl-sum" :class="{ 'is-danger': ctrlDanger }" aria-live="polite">{{ ctrlSummary }}</p>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn" :class="ctrlDanger ? 'btn--danger' : 'btn--primary'" type="submit" :disabled="ctrl.busy || !ctrlTargets.length" :aria-busy="ctrl.busy ? 'true' : null">ยืนยัน{{ ctrlLabels[ctrl.act] }}</button>
        </div>
    </form>
</div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
