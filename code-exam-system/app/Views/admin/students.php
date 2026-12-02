<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'จัดการนิสิต';
$pageScripts = ['/js/pages/admin-students.js'];
require dirname(__DIR__) . '/includes/header.php';
$canManage = Security::hasPermission('user.manage');
?>
<div id="adminStudents" data-manage="<?= $canManage ? '1' : '0' ?>" v-cloak>
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero stu-hero" aria-labelledby="asTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('users', 34) ?></span>
        <div class="greet__text">
            <h1 id="asTitle">จัดการนิสิต</h1>
            <p>ทะเบียนนิสิต หลักสูตรที่สังกัด ชั้นปี การเลื่อนชั้นปี และรายชื่อในแต่ละรายวิชา</p>
        </div>
        <div class="hub-hero__actions">
            <button v-if="manage" class="btn btn--primary" type="button" @click="openPromote($event.currentTarget)"><?= ui_icon('arrow', 20) ?> เลื่อนชั้นปี</button>
            <a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/import/students"><?= ui_icon('file-plus', 20) ?> นำเข้าจาก Excel</a>
        </div>
    </section>

    <?php /* ---------- แท็บ ---------- */ ?>
    <div class="tabs as-tabs" role="tablist" aria-label="จัดการนิสิต">
        <button v-for="(t, i) in tabs" :key="t.id" type="button" role="tab" :id="'tab-' + t.id" :aria-controls="'panel-' + t.id" :aria-selected="String(tab === t.id)" :tabindex="tab === t.id ? 0 : -1" @click="selectTab(t.id)" @keydown.right.prevent="moveTab(i, 1)" @keydown.left.prevent="moveTab(i, -1)">{{ t.label }}</button>
    </div>

    <?php /* ---------- ทะเบียนนิสิต ---------- */ ?>
    <section v-if="manage" v-show="tab === 'reg'" id="panel-reg" role="tabpanel" aria-labelledby="tab-reg" class="as-panel">
        <div v-if="reg.error" class="alert alert--danger" role="alert"><b>{{ reg.error }}</b></div>
        <div class="card qb-stats au-stats" aria-label="สรุปสถานะนิสิต">
            <div v-for="c in regStats" :key="c.key" class="qb-stat" :class="'as-stat--' + c.key"><div><small>{{ c.label }}</small><b>{{ c.count }}</b></div></div>
        </div>
        <div class="card card--flush">
            <div class="toolbar" role="search">
                <div class="field">
                    <label class="field__label" for="regSearch">ค้นหา</label>
                    <input class="input" id="regSearch" type="search" v-model="reg.q" @input="searchLater" placeholder="ชื่อ อีเมล หรือรหัสนิสิต" autocomplete="off">
                </div>
                <div class="field field--sm">
                    <label class="field__label" for="regProgram">หลักสูตร</label>
                    <select class="select" id="regProgram" v-model="reg.program" @change="loadStudents(false)"><option value="">ทุกหลักสูตร</option><option v-for="v in versions" :key="v.id" :value="String(v.id)">{{ versionLabel(v) }}</option></select>
                </div>
                <div class="field field--sm">
                    <label class="field__label" for="regYear">ชั้นปี</label>
                    <select class="select" id="regYear" v-model="reg.year" @change="loadStudents(false)"><option value="">ทุกชั้นปี</option><option v-for="y in 8" :key="y" :value="String(y)">ปี {{ y }}</option></select>
                </div>
                <div class="field field--sm">
                    <label class="field__label" for="regStatus">สถานะ</label>
                    <select class="select" id="regStatus" v-model="reg.status" @change="loadStudents(false)"><option value="">ทุกสถานะ</option><option v-for="(label, k) in statusLabels" :key="k" :value="k">{{ label }}</option></select>
                </div>
            </div>
            <div class="table-wrap">
                <table class="table qb-table">
                    <thead>
                        <tr>
                            <th scope="col">นิสิต</th>
                            <th scope="col">รหัสนิสิต</th>
                            <th scope="col">หลักสูตร</th>
                            <th scope="col" class="center">ชั้นปี</th>
                            <th scope="col" class="center">ปีที่เข้า</th>
                            <th scope="col">สถานะ</th>
                            <th scope="col" class="center">จัดการ</th>
                        </tr>
                    </thead>
                    <tbody aria-live="polite" :aria-busy="reg.busy ? 'true' : null">
                        <tr v-if="reg.loaded && !reg.list.length"><td colspan="7"><div class="empty empty--sm"><b>ไม่พบนิสิตตามที่เลือก</b></div></td></tr>
                        <tr v-for="s in reg.list" :key="s.id_users" :class="{ 'is-muted': !s.active }">
                            <td><div class="au-user"><span class="au-avatar">{{ initials(s.display_name) }}</span><div><b class="block">{{ s.display_name }}</b><small class="muted">{{ s.email }}</small></div></div></td>
                            <td class="code nowrap">{{ s.student_code || '—' }}</td>
                            <td>{{ s.enrollment ? s.enrollment.program_code + ' · ฉบับ ' + s.enrollment.version_no : 'ยังไม่ลงทะเบียน' }}</td>
                            <td class="center">{{ s.enrollment && s.enrollment.current_year_level ? s.enrollment.current_year_level : '—' }}</td>
                            <td class="center">{{ s.enrollment && s.enrollment.admission_year ? s.enrollment.admission_year : '—' }}</td>
                            <td><span v-if="s.enrollment" class="badge" :class="'badge--' + (statusBadge[s.enrollment.status] || 'archived')">{{ statusLabels[s.enrollment.status] || s.enrollment.status }}</span><span v-else class="muted">—</span></td>
                            <td class="center"><button class="btn btn--secondary btn--sm" type="button" :aria-label="'ดูรายละเอียด ' + s.display_name" @click="openStudent(s.id_users, $event.currentTarget)">ดูรายละเอียด</button></td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class="ex-foot">
                <span>{{ reg.list.length ? 'แสดง ' + reg.list.length + ' คน' + (reg.more ? ' · ยังมีอีก' : '') : '' }}</span>
                <button v-if="reg.more" class="btn btn--secondary btn--sm" type="button" @click="loadStudents(true)">แสดงเพิ่ม</button>
            </div>
        </div>
    </section>

    <?php /* ---------- รายชื่อตามรายวิชา ---------- */ ?>
    <section v-show="tab === 'roster'" id="panel-roster" role="tabpanel" aria-labelledby="tab-roster" class="as-panel">
        <p v-if="!manage" class="as-note"><?= ui_icon('lock', 18) ?> ทะเบียนนิสิตและการเลื่อนชั้นปีต้องใช้สิทธิ์ "จัดการบัญชีผู้ใช้" ติดต่อผู้ดูแลระบบหากต้องการใช้งาน</p>
        <div class="card card--flush">
            <div class="toolbar">
                <div class="field field--sm">
                    <label class="field__label" for="sTerm">ภาคการศึกษา</label>
                    <select class="select" id="sTerm" v-model="roster.termId" @change="loadOfferings">
                        <option v-if="!roster.terms.length" value="">{{ roster.termMsg }}</option>
                        <option v-for="t in roster.terms" :key="t.id_academic_terms" :value="String(t.id_academic_terms)">{{ t.term_no }}/{{ t.academic_year }}</option>
                    </select>
                </div>
                <div class="field">
                    <label class="field__label" for="sOffering">รายวิชา</label>
                    <select class="select" id="sOffering" v-model="roster.offeringId" :disabled="!roster.offerings.length" @change="loadSections">
                        <option value="">{{ roster.offeringMsg }}</option>
                        <option v-for="o in roster.offerings" :key="o.id_course_offerings" :value="String(o.id_course_offerings)">{{ o.course_code }} {{ o.course_name }}</option>
                    </select>
                </div>
                <div class="field field--sm">
                    <label class="field__label" for="sSection">กลุ่มเรียน</label>
                    <select class="select" id="sSection" v-model="roster.sectionId" :disabled="!roster.sections.length" @change="loadMembers">
                        <option value="">ทุกกลุ่ม</option>
                        <option v-for="s in roster.sections" :key="s.id_sections" :value="String(s.id_sections)">กลุ่ม {{ s.section_no }}</option>
                    </select>
                </div>
                <div class="field field--sm">
                    <label class="field__label" for="sSearch">ค้นหา</label>
                    <input class="input" id="sSearch" type="search" v-model="roster.q" placeholder="ชื่อหรือรหัสนิสิต" autocomplete="off">
                </div>
            </div>
            <div aria-live="polite">
                <div v-if="roster.error" class="card__body"><div class="alert alert--danger" role="alert"><b>{{ roster.error }}</b></div></div>
                <div v-else-if="rosterMessage" class="empty"><ui-icon v-if="!roster.offeringId" name="users" size="40"></ui-icon><b>{{ rosterMessage }}</b></div>
                <template v-else>
                    <div class="table-wrap">
                        <table class="table">
                            <thead><tr><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-นามสกุล</th><th scope="col">อีเมล</th><th scope="col">กลุ่ม</th><th scope="col">สถานะ</th><th scope="col">ลงทะเบียนเมื่อ</th></tr></thead>
                            <tbody>
                                <tr v-for="(m, i) in rosterRows" :key="i">
                                    <td class="code nowrap">{{ m.student_code || '—' }}</td>
                                    <td>{{ m.display_name }}</td>
                                    <td>{{ m.email || '—' }}</td>
                                    <td class="nowrap">{{ sectionNo[m.section_id] || '—' }}</td>
                                    <td><span class="badge" :class="'badge--' + (memberBadge[m.enrollment_status] || 'archived')">{{ memberStatus[m.enrollment_status] || m.enrollment_status }}</span></td>
                                    <td class="nowrap">{{ shortDate(m.enrolled_at) }}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <div class="table-foot">ทั้งหมด {{ rosterRows.length }} คน</div>
                </template>
            </div>
        </div>
    </section>

    <?php /* ---------- ประวัติการเลื่อนชั้นปี ---------- */ ?>
    <section v-if="manage" v-show="tab === 'hist'" id="panel-hist" role="tabpanel" aria-labelledby="tab-hist" class="as-panel">
        <div class="card card--flush">
            <div class="table-wrap">
                <table class="table qb-table">
                    <thead>
                        <tr>
                            <th scope="col">วันที่เลื่อน</th>
                            <th scope="col">หลักสูตร</th>
                            <th scope="col">ภาคเรียนที่มีผล</th>
                            <th scope="col" class="center">ชั้นปี</th>
                            <th scope="col" class="center">จำนวนนิสิต</th>
                            <th scope="col">ผู้ดำเนินการ · หมายเหตุ</th>
                        </tr>
                    </thead>
                    <tbody aria-live="polite" :aria-busy="hist.loading ? 'true' : null">
                        <tr v-if="hist.done && !hist.list.length"><td colspan="6"><div class="empty empty--sm"><b>{{ hist.error || 'ยังไม่เคยเลื่อนชั้นปีทั้งรุ่น' }}</b><span v-if="!hist.error">ใช้ปุ่ม "เลื่อนชั้นปี" ด้านบนเมื่อสิ้นปีการศึกษา</span></div></td></tr>
                        <tr v-for="(b, i) in hist.list" :key="i">
                            <td class="nowrap">{{ dateText(b.promoted_at, true) }}</td>
                            <td>{{ b.program_code }} {{ b.program_name }} · ฉบับ {{ b.version_no }}</td>
                            <td class="nowrap">{{ b.term_label ? 'ภาค ' + b.term_label : '—' }}</td>
                            <td class="center nowrap">ปี {{ b.from_year_level }} → ปี {{ b.to_year_level }}</td>
                            <td class="center">{{ b.affected_count }}</td>
                            <td><span class="block">{{ b.promoted_by_name || '—' }}</span><small v-if="b.note" class="muted">{{ b.note }}</small></td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    </section>

    <template v-if="manage">
    <?php /* ---------- รายละเอียดนิสิต ---------- */ ?>
    <div class="modal" ref="stModal" role="dialog" aria-modal="true" aria-labelledby="stTitle">
        <div class="modal__box as-detail">
            <div class="modal__head">
                <div class="au-user grow">
                    <span class="au-avatar" aria-hidden="true">{{ detail.data ? initials(detail.data.student.display_name) : '' }}</span>
                    <div>
                        <h2 id="stTitle">{{ detail.data ? detail.data.student.display_name : 'นิสิต' }}</h2>
                        <p class="muted">{{ detailSub }}</p>
                    </div>
                </div>
                <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
            </div>
            <div v-if="detail.error" class="alert alert--danger" role="alert"><b>{{ detail.error }}</b></div>
            <div id="stBody" aria-live="polite">
                <p v-if="detail.loading" class="muted">กำลังโหลด…</p>
                <template v-else-if="detail.data">
                    <h3 class="as-h">หลักสูตรที่ลงทะเบียน</h3>
                    <p v-if="!(detail.data.enrollments || []).length" class="as-empty">ยังไม่ได้ลงทะเบียนหลักสูตร กด "เพิ่มการลงทะเบียนหลักสูตร" ด้านล่าง</p>
                    <article v-for="e in detail.data.enrollments || []" :key="e.id_enrollments" class="as-enroll">
                        <div class="as-enroll__head">
                            <div><b class="block">{{ e.program_code }} {{ e.program_name }}</b><small class="muted">ฉบับที่ {{ e.version_no }} · เข้าศึกษาปี {{ e.admission_year }}</small></div>
                            <span class="badge" :class="'badge--' + (statusBadge[e.status] || 'archived')">{{ statusLabels[e.status] || e.status }}</span>
                        </div>
                        <dl class="as-enroll__facts">
                            <div><dt>ชั้นปี</dt><dd>{{ e.current_year_level ? 'ปี ' + e.current_year_level : '—' }}</dd></div>
                            <div><dt>เริ่มศึกษา</dt><dd>{{ dateText(e.started_at) }}</dd></div>
                            <div><dt>สำเร็จการศึกษา</dt><dd>{{ e.graduated_at ? dateText(e.graduated_at) : '—' }}</dd></div>
                        </dl>
                        <button class="btn btn--secondary btn--sm" type="button" :aria-label="'แก้ไขการลงทะเบียน ' + e.program_code" @click="openEnroll(e, $event.currentTarget)">แก้ไข</button>
                    </article>
                    <h3 class="as-h">ประวัติชั้นปี</h3>
                    <p v-if="!(detail.data.year_level_histories || []).length" class="as-empty">ยังไม่มีการเปลี่ยนชั้นปี</p>
                    <ol v-else class="as-timeline">
                        <li v-for="(h, i) in detail.data.year_level_histories" :key="i">
                            <b>ปี {{ h.from_year_level }} → ปี {{ h.to_year_level }}</b>
                            <span>{{ [h.term_label ? 'ภาค ' + h.term_label : null, h.promotion_batch_id ? 'เลื่อนชั้นทั้งรุ่น' : h.reason].filter(Boolean).join(' · ') }}</span>
                            <small class="muted">{{ dateText(h.changed_at, true) + (h.changed_by_name ? ' · ' + h.changed_by_name : '') }}</small>
                        </li>
                    </ol>
                </template>
            </div>
            <div class="modal__foot">
                <button class="btn btn--secondary" type="button" :disabled="!detail.data" @click="openEnroll(null, $event.currentTarget)">+ เพิ่มการลงทะเบียนหลักสูตร</button>
                <span class="grow"></span>
                <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
            </div>
        </div>
    </div>

    <?php /* ---------- ฟอร์มลงทะเบียนหลักสูตร ---------- */ ?>
    <div class="modal" ref="enModal" role="dialog" aria-modal="true" aria-labelledby="enTitle">
        <form class="modal__box" novalidate @submit.prevent="saveEnroll">
            <div class="modal__head">
                <div class="grow">
                    <h2 id="enTitle">{{ en.editing ? 'แก้ไขการลงทะเบียน' : 'เพิ่มการลงทะเบียนหลักสูตร' }}</h2>
                    <p class="muted">{{ enSub }}</p>
                </div>
                <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
            </div>
            <div v-if="en.error" class="alert alert--danger" role="alert"><b>{{ en.error }}</b></div>
            <div class="form-grid">
                <div v-if="!en.editing" class="field span-2">
                    <label class="field__label" for="enProgram">หลักสูตร (รุ่น)<span class="req">*</span></label>
                    <select class="select" id="enProgram" ref="enProgram" v-model="en.program"><option v-for="v in versions" :key="v.id" :value="String(v.id)">{{ versionLabel(v) }}</option></select>
                </div>
                <div class="field">
                    <label class="field__label" for="enYear">ชั้นปีปัจจุบัน<span class="req">*</span></label>
                    <select class="select" id="enYear" ref="enYear" v-model="en.year"><option v-for="y in 8" :key="y" :value="String(y)">ปี {{ y }}</option></select>
                </div>
                <div class="field">
                    <label class="field__label" for="enStatus">สถานะ<span class="req">*</span></label>
                    <select class="select" id="enStatus" v-model="en.status"><option v-for="(label, k) in statusLabels" :key="k" :value="k">{{ label }}</option></select>
                </div>
                <div class="field">
                    <label class="field__label" for="enAdmission">ปีที่เข้าศึกษา (พ.ศ.)<span class="req">*</span></label>
                    <input class="input" id="enAdmission" ref="enAdmission" v-model="en.admission" type="number" min="2500" max="2700" inputmode="numeric">
                </div>
                <div class="field">
                    <label class="field__label" for="enStarted">วันที่เริ่มศึกษา</label>
                    <input class="input" id="enStarted" v-model="en.started" type="date">
                </div>
                <div v-if="en.status === 'graduated'" class="field">
                    <label class="field__label" for="enGraduated">วันที่สำเร็จการศึกษา</label>
                    <input class="input" id="enGraduated" ref="enGraduated" v-model="en.graduated" type="date">
                </div>
            </div>
            <div v-if="yearChanged" class="as-yearchange">
                <p><b>มีการเปลี่ยนชั้นปี</b> ระบบจะบันทึกลงประวัติชั้นปีของนิสิต</p>
                <div class="form-grid">
                    <div class="field">
                        <label class="field__label" for="enTerm">มีผลตั้งแต่ภาคเรียน<span class="req">*</span></label>
                        <select class="select" id="enTerm" v-model="en.term"><option v-for="t in terms" :key="t.id_academic_terms" :value="String(t.id_academic_terms)">{{ termLabel(t) }}</option></select>
                    </div>
                    <div class="field">
                        <label class="field__label" for="enReason">เหตุผล</label>
                        <input class="input" id="enReason" v-model="en.reason" maxlength="255" placeholder="เช่น ซ้ำชั้น ลาพักกลับเข้าศึกษา">
                    </div>
                </div>
            </div>
            <div class="modal__foot">
                <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
                <button class="btn btn--primary" type="submit" :disabled="en.busy" :aria-busy="en.busy ? 'true' : null">บันทึก</button>
            </div>
        </form>
    </div>

    <?php /* ---------- เลื่อนชั้นปี ---------- */ ?>
    <div class="modal" ref="prModal" role="dialog" aria-modal="true" aria-labelledby="prTitle">
        <form class="modal__box as-promote" novalidate @submit.prevent="savePromote">
            <div class="modal__head">
                <div class="grow">
                    <h2 id="prTitle">เลื่อนชั้นปีนิสิต</h2>
                    <p class="muted">เลื่อนชั้นปีนิสิตสถานะ "กำลังศึกษา" ทั้งรุ่นในครั้งเดียว ระบบเก็บประวัติไว้ทุกครั้ง</p>
                </div>
                <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
            </div>
            <div v-if="pr.error" class="alert alert--danger" role="alert"><b>{{ pr.error }}</b></div>
            <div class="form-grid">
                <div class="field span-2">
                    <label class="field__label" for="prProgram">หลักสูตร (รุ่น)<span class="req">*</span></label>
                    <select class="select" id="prProgram" ref="prProgram" v-model="pr.program" @change="loadTargets"><option v-for="v in versions" :key="v.id" :value="String(v.id)">{{ versionLabel(v) }}</option></select>
                </div>
                <div class="field">
                    <label class="field__label" for="prFrom">จากชั้นปี<span class="req">*</span></label>
                    <select class="select" id="prFrom" v-model="pr.from" @change="fromChanged"><option v-for="y in 7" :key="y" :value="String(y)">ปี {{ y }}</option></select>
                </div>
                <div class="field">
                    <label class="field__label" for="prTo">เป็นชั้นปี<span class="req">*</span></label>
                    <select class="select" id="prTo" v-model="pr.to"><option v-for="y in toYears" :key="y" :value="String(y)">ปี {{ y }}</option></select>
                </div>
                <div class="field span-2">
                    <label class="field__label" for="prTerm">มีผลตั้งแต่ภาคเรียน<span class="req">*</span></label>
                    <select class="select" id="prTerm" v-model="pr.term"><option v-for="t in terms" :key="t.id_academic_terms" :value="String(t.id_academic_terms)">{{ termLabel(t) }}</option></select>
                </div>
            </div>
            <fieldset class="as-pick">
                <legend class="field__label">นิสิตที่จะเลื่อนชั้น <span class="muted">{{ pr.targets.length ? '(เลือก ' + pickedIds.length + ' จาก ' + pr.targets.length + ' คน)' : '' }}</span></legend>
                <label class="check as-pick__all"><input type="checkbox" :checked="allPicked" :indeterminate.prop="pickedIds.length > 0 && !allPicked" :disabled="!pr.targets.length" @change="pickAll($event.target.checked)"><span><b>เลือกทั้งหมด</b><small>เอาเครื่องหมายออกสำหรับนิสิตที่ไม่เลื่อนชั้น เช่น ซ้ำชั้น</small></span></label>
                <div class="as-pick__list" aria-live="polite">
                    <p v-if="pr.loading" class="muted">กำลังโหลดรายชื่อ…</p>
                    <p v-else-if="!pr.targets.length" class="as-empty">ไม่มีนิสิตสถานะกำลังศึกษาในชั้นปีนี้ของหลักสูตรรุ่นนี้</p>
                    <label v-for="s in pr.targets" :key="s.enrollment.id_enrollments" class="as-pick__item"><input type="checkbox" v-model="pr.picked[s.enrollment.id_enrollments]"><span class="code">{{ s.student_code || '' }}</span><span>{{ s.display_name }}</span></label>
                </div>
            </fieldset>
            <div class="field">
                <label class="field__label" for="prNote">หมายเหตุ</label>
                <input class="input" id="prNote" v-model="pr.note" maxlength="255" placeholder="เช่น เลื่อนชั้นปีประจำปีการศึกษา 2569">
            </div>
            <div class="modal__foot">
                <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
                <button class="btn btn--primary" type="submit" :disabled="!pickedIds.length || pr.busy" :aria-busy="pr.busy ? 'true' : null">{{ pickedIds.length ? 'เลื่อนชั้นปี ' + pickedIds.length + ' คน' : 'เลื่อนชั้นปี' }}</button>
            </div>
        </form>
    </div>
    </template>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
