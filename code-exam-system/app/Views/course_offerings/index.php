<?php
// ---------- ค่าพื้นฐาน ----------
$courseOfferings = $courseOfferings ?? [];
$crumbTitle  = 'หลักสูตรและรายวิชา';
$pageScripts = ['/js/pages/course-offerings.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- รายวิชาที่เลือก ----------
$offeringId = (int)($_GET['offering'] ?? 0);
$detail     = null;
foreach ($courseOfferings as $o) {
    if ((int)$o['id_course_offerings'] === $offeringId) {
        $detail = $o;
        break;
    }
}
$canManage = Security::hasPermission('course.manage');

// ---------- ตัวกรอง ----------
$termId   = trim((string)($_GET['academic_terms_id'] ?? ''));
$courseId = trim((string)($_GET['courses_id'] ?? ''));
$status   = (string)($_GET['status'] ?? '');
$filtered = $termId !== '' || $courseId !== '' || $status !== '';

$termOptions   = [];
$courseOptions = [];
foreach ($courseOfferings as $o) {
    $termOptions[(int)$o['academic_terms_id']] = (int)$o['term_no'] . '/' . (int)$o['academic_year'];
    $courseOptions[(int)$o['courses_id']]      = $o['course_code'] . ' ' . $o['course_name'];
}
asort($courseOptions);

// ---------- ข้อความ ----------
$statusLabels  = ['open' => 'เปิดสอน', 'completed' => 'สิ้นสุดภาค', 'closed' => 'ปิดแล้ว'];
$statusFilters = ['open' => 'เปิดสอน', 'closed' => 'ปิดแล้ว'];
$percent = function ($value): string {
    if ($value === null || $value === '') {
        return '—';
    }
    return rtrim(rtrim(number_format((float)$value, 2, '.', ''), '0'), '.') . '%';
};
?>
<?php if ($detail): ?>
<?php /* ---------- เส้นทาง ---------- */ ?>
<nav class="trail" aria-label="ตำแหน่งของหน้า">
    <a class="trail__back" href="<?= Security::escape($appUrl) ?>/course-offerings?<?= Security::escape(http_build_query(['academic_terms_id' => (int)$detail['academic_terms_id']])) ?>">← กลับ</a>
    <a href="<?= Security::escape($appUrl) ?>/programs">หลักสูตรและรายวิชา</a>
    <span aria-hidden="true">›</span>
    <a href="<?= Security::escape($appUrl) ?>/course-offerings?<?= Security::escape(http_build_query(['academic_terms_id' => (int)$detail['academic_terms_id']])) ?>">เปิดสอน <?= (int)$detail['term_no'] ?>/<?= (int)$detail['academic_year'] ?></a>
    <span aria-hidden="true">›</span>
    <b aria-current="page">กลุ่มเรียนและผู้สอน</b>
</nav>

<?php /* ---------- หัวข้อ ---------- */ ?>
<div class="page-title">
    <h1><?= Security::escape((string)$detail['course_code']) ?> <?= Security::escape((string)$detail['course_name']) ?></h1>
    <p>ภาคการศึกษา <?= (int)$detail['term_no'] ?>/<?= (int)$detail['academic_year'] ?> · <?= Security::escape($statusLabels[$detail['status']] ?? (string)$detail['status']) ?> · ผู้สอนเห็นข้อสอบและผลสอบเฉพาะกลุ่มของตัวเอง</p>
</div>

<?php /* ---------- กลุ่มเรียนและผู้สอน ---------- */ ?>
<div class="vue-page" id="groupsApp" data-offering="<?= (int)$detail['id_course_offerings'] ?>" data-can-manage="<?= $canManage ? '1' : '0' ?>" data-pv="<?= (int)($detail['program_versions_id'] ?? 0) ?>" data-course="<?= (int)($detail['courses_id'] ?? 0) ?>" v-cloak>
<section class="card groups" id="groupsPanel">
    <div class="field groups__coord">
        <label class="field__label" for="coordSelect">ผู้ประสานงานรายวิชา</label>
        <select class="select" id="coordSelect" :value="coord.current" :disabled="!loaded || coord.busy || !canManage || !staffNames.length" aria-describedby="coordError" @change="setCoordinator($event.target.value)">
            <option v-if="!loaded" value="">กำลังโหลด…</option>
            <option v-else value="">{{ staffNames.length ? 'ยังไม่กำหนด' : 'ยังไม่มีผู้สอนในวิชานี้' }}</option>
            <option v-for="p in staffNames" :key="p[0]" :value="p[0]">{{ p[1] }}</option>
        </select>
        <span class="field__hint">ผู้ประสานงานจัดหัวข้อ ออกข้อสอบ และเห็นผลสอบทุกกลุ่ม</span>
        <span v-if="coord.error" class="field__error" id="coordError" role="alert">{{ coord.error }}</span>
    </div>

    <div v-if="error" class="alert alert--danger" role="alert"><b>{{ error }}</b></div>
    <div id="groupsTable" aria-live="polite">
        <p v-if="!loaded && !error" class="muted">กำลังโหลด…</p>
        <div v-else-if="loaded && !sections.length" class="empty"><b>ยังไม่มีกลุ่มเรียน</b><span class="muted">{{ canManage ? 'กด "+ เพิ่มกลุ่มเรียน" เพื่อเริ่ม' : 'รอเจ้าหน้าที่เพิ่มกลุ่มเรียน' }}</span></div>
        <div v-else-if="loaded" class="table-wrap">
            <table class="table">
                <thead><tr><th scope="col">กลุ่มเรียน</th><th scope="col">ผู้สอน</th><th scope="col" class="num">นิสิต</th><th scope="col"><span class="sr-only">จัดการ</span></th></tr></thead>
                <tbody>
                    <tr v-for="s in sections" :key="s.id_sections">
                        <td class="nowrap" style="font-weight: 700">กลุ่ม {{ s.section_no }}</td>
                        <td>
                            <div class="person-chips">
                                <span v-for="p in staffOf(s)" :key="p.id_section_staff" class="person-chip" :class="{ 'person-chip--lead': p.staff_role === 'coordinator' }">
                                    <span>{{ p.display_name }}</span>
                                    <small v-if="p.staff_role !== 'teacher'">{{ roleLabels[p.staff_role] || p.staff_role }}</small>
                                    <button v-if="canManage" class="person-chip__remove" type="button" :disabled="busy === 'staff' + p.id_section_staff" :aria-busy="busy === 'staff' + p.id_section_staff ? 'true' : null" :aria-label="'นำ ' + p.display_name + ' ออกจากกลุ่ม'" @click="removeStaff(p)">✕</button>
                                </span>
                                <select v-if="canManage" class="select select--inline" value="" :disabled="busy === 'add' + s.id_sections || !addable(s).length" :aria-label="'เพิ่มผู้สอนในกลุ่ม ' + s.section_no" @change="addStaff(s, $event.target)">
                                    <option value="">+ เพิ่มผู้สอน</option>
                                    <option v-for="p in addable(s)" :key="p[0]" :value="p[0]">{{ p[1] }}</option>
                                </select>
                                <span v-else-if="!staffOf(s).length" class="muted">ยังไม่มีผู้สอน</span>
                            </div>
                        </td>
                        <td class="num nowrap">{{ activeCount(s) }} คน · <button class="link-btn" type="button" :aria-label="'ดูรายชื่อนิสิตกลุ่ม ' + s.section_no" @click="openMembers($event.currentTarget, s)">ดูรายชื่อ</button></td>
                        <td class="nowrap num">
                            <template v-if="canManage">
                                <button class="link-btn" type="button" :aria-label="'แก้ไขกลุ่ม ' + s.section_no" @click="openSection($event.currentTarget, s)">แก้ไข</button>
                                <button class="link-btn link-btn--danger" type="button" :disabled="busy === 'sec' + s.id_sections" :aria-busy="busy === 'sec' + s.id_sections ? 'true' : null" :aria-label="'ลบกลุ่ม ' + s.section_no" @click="removeSection(s)">ลบกลุ่ม</button>
                            </template>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>

    <div v-if="canManage" class="btn-row">
        <button class="btn btn--secondary" type="button" @click="openSection($event.currentTarget, null)">+ เพิ่มกลุ่มเรียน</button>
        <button class="btn btn--primary" type="button" @click="openEnroll($event.currentTarget)">ลงทะเบียนนิสิตในวิชานี้</button>
    </div>
</section>

<?php /* ---------- ฟอร์มกลุ่มเรียน ---------- */ ?>
<div class="modal" ref="sectionModal" role="dialog" aria-modal="true" aria-labelledby="sectionModalTitle">
    <form class="modal__box modal__box--sm" novalidate @submit.prevent="saveSection">
        <div class="modal__head">
            <h2 id="sectionModalTitle">{{ form.section ? 'แก้ไขกลุ่มเรียน' : 'เพิ่มกลุ่มเรียน' }}</h2>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div v-if="form.error" class="alert alert--danger" role="alert"><b>{{ form.error }}</b></div>
        <div class="field">
            <label class="field__label" for="sectionNo">เลขกลุ่ม<span class="req">*</span></label>
            <input class="input" id="sectionNo" ref="sectionNo" v-model="form.no" maxlength="10" autocomplete="off" placeholder="เช่น 01" aria-describedby="sectionNoError" :aria-invalid="form.fieldError ? 'true' : 'false'">
            <span v-if="form.fieldError" class="field__error" id="sectionNoError">{{ form.fieldError }}</span>
        </div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" :disabled="form.busy" :aria-busy="form.busy ? 'true' : null">บันทึก</button>
        </div>
    </form>
</div>

<?php /* ---------- รายชื่อนิสิต ---------- */ ?>
<div class="modal" ref="membersModal" role="dialog" aria-modal="true" aria-labelledby="membersModalTitle">
    <div class="modal__box modal__box--lg">
        <div class="modal__head">
            <div class="grow">
                <h2 id="membersModalTitle">รายชื่อนิสิต{{ members.section ? ' กลุ่ม ' + members.section.section_no : '' }}</h2>
                <p class="muted">{{ members.section ? 'กำลังเรียน ' + activeCount(members.section) + ' คน' : '' }}</p>
            </div>
            <button class="modal__close" type="button" ref="membersClose" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div v-if="members.error" class="alert alert--danger" role="alert"><b>{{ members.error }}</b></div>
        <div aria-live="polite">
            <template v-if="members.section">
                <div v-if="!membersOf(members.section).length" class="empty empty--sm"><b>ยังไม่มีนิสิตในกลุ่มนี้</b></div>
                <div v-else class="table-wrap">
                    <table class="table">
                        <thead><tr><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-สกุล</th><th scope="col">สถานะ</th><th scope="col"><span class="sr-only">จัดการ</span></th></tr></thead>
                        <tbody>
                            <tr v-for="m in membersOf(members.section)" :key="m.id_course_members">
                                <td class="code nowrap">{{ m.student_code || '—' }}</td>
                                <td>{{ m.display_name }}</td>
                                <td><span class="badge" :class="m.enrollment_status === 'enrolled' ? 'badge--active' : 'badge--archived'">{{ memberStatus[m.enrollment_status] || m.enrollment_status }}</span></td>
                                <td class="num nowrap">
                                    <select v-if="canManage && m.enrollment_status === 'enrolled' && sections.length > 1" class="select select--sm" value="" :disabled="busy === 'mv' + m.id_course_members" :aria-label="'ย้าย ' + m.display_name + ' ไปกลุ่มอื่น'" @change="moveMember(m, $event.target)">
                                        <option value="">ย้ายกลุ่ม…</option>
                                        <option v-for="x in otherSections(members.section)" :key="x.id_sections" :value="x.id_sections">ไปกลุ่ม {{ x.section_no }}</option>
                                    </select>
                                    <button v-if="canManage && m.enrollment_status !== 'dropped'" class="link-btn link-btn--danger" type="button" :disabled="busy === 'drop' + m.id_course_members" :aria-busy="busy === 'drop' + m.id_course_members ? 'true' : null" :aria-label="'นำ ' + m.display_name + ' ออกจากกลุ่ม'" @click="dropMember(m)">นำออกจากกลุ่ม</button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </template>
        </div>
        <p class="muted small">นิสิตที่นำออกยังเห็นผลสอบเดิมของตัวเอง</p>
    </div>
</div>

<?php /* ---------- ลงทะเบียนนิสิต ---------- */ ?>
<div v-if="canManage" class="modal" ref="enrollModal" role="dialog" aria-modal="true" aria-labelledby="enrollTitle">
    <div class="modal__box modal__box--lg">
        <div class="modal__head">
            <div class="grow">
                <h2 id="enrollTitle">ลงทะเบียนนิสิตในวิชานี้</h2>
                <p class="muted">แสดงเฉพาะนิสิตที่กำลังศึกษาในหลักสูตรฉบับเดียวกับรายวิชา</p>
            </div>
            <button class="modal__close" type="button" ref="enrollClose" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div v-if="en.error" class="alert alert--danger" role="alert"><b>{{ en.error }}</b></div>
        <div v-if="en.noPerm" class="alert" role="note"><?= ui_icon('lock', 22) ?><div><b>ค้นหานิสิตไม่ได้</b><span>การเลือกนิสิตต้องใช้สิทธิ์ "จัดการผู้ใช้" กรุณาให้ผู้ดูแลระบบลงทะเบียนแทน</span></div></div>
        <div v-if="!en.noPerm && sections.length">
            <div class="en-filters">
                <div class="field field--sm">
                    <label class="field__label" for="enSection">ลงในกลุ่ม<span class="req">*</span></label>
                    <select class="select" id="enSection" ref="enSection" v-model="en.section">
                        <option v-for="s in sections" :key="s.id_sections" :value="String(s.id_sections)">กลุ่ม {{ s.section_no }}</option>
                    </select>
                </div>
                <div class="field field--sm">
                    <label class="field__label" for="enYear">ชั้นปี</label>
                    <select class="select" id="enYear" v-model="en.year">
                        <option value="">ทุกชั้นปี</option>
                        <option v-for="y in enYears" :key="y" :value="y">ปี {{ y }}</option>
                    </select>
                </div>
                <div class="field grow">
                    <label class="field__label" for="enSearch">ค้นหา</label>
                    <input class="input" type="search" id="enSearch" v-model="en.q" placeholder="รหัสนิสิต หรือชื่อ" autocomplete="off">
                </div>
            </div>
            <details class="en-paste">
                <summary>วางรายการรหัสนิสิตจาก Excel</summary>
                <div class="field">
                    <label class="field__label" for="enCodes">รหัสนิสิต คั่นด้วยขึ้นบรรทัดใหม่ ช่องว่าง หรือจุลภาค</label>
                    <textarea class="textarea" id="enCodes" rows="3" v-model="en.codes" placeholder="66160001&#10;66160002"></textarea>
                </div>
                <button class="btn btn--secondary btn--sm" type="button" @click="pickCodes">เลือกตามรายการนี้</button>
                <span class="muted small" aria-live="polite">{{ en.pickMsg }}</span>
            </details>
            <div class="en-bar">
                <label class="en-all"><input type="checkbox" :checked="enOpen.length > 0 && enOpen.every(isPicked)" :disabled="!enOpen.length" @change="pickAll($event.target.checked)"> เลือกทั้งหมดที่แสดง</label>
                <span class="muted" aria-live="polite">{{ en.state === 'ready' ? 'แสดง ' + enShown.length + ' คน · ลงได้ ' + enOpen.length + ' คน' : '' }}</span>
            </div>
            <div class="en-list" aria-live="polite">
                <p v-if="en.state === 'loading'" class="muted">กำลังโหลดรายชื่อนิสิต…</p>
                <div v-else-if="!enShown.length" class="empty empty--sm"><b>{{ en.list.length ? 'ไม่พบนิสิตตามตัวกรอง' : 'ไม่มีนิสิตที่กำลังศึกษาในหลักสูตรฉบับนี้' }}</b><span class="muted">นิสิตต้องลงทะเบียนหลักสูตรฉบับเดียวกับรายวิชาก่อน ที่หน้าจัดการนิสิต</span></div>
                <ul v-else class="en-items">
                    <li v-for="c in enShown" :key="c.id_users" :class="{ 'is-in': isInside(c) }">
                        <label>
                            <input type="checkbox" :disabled="isInside(c)" :checked="isPicked(c)" @change="togglePick(c, $event.target.checked)">
                            <span class="code">{{ c.student_code || '—' }}</span>
                            <b class="grow">{{ c.display_name }}</b>
                            <span class="muted nowrap">ปี {{ c.enrollment.current_year_level }}</span>
                            <span v-if="isInside(c)" class="badge badge--active">อยู่กลุ่ม {{ offeringMembers[c.id_users].section_no }}</span>
                            <span v-else-if="offeringMembers[c.id_users]" class="badge badge--archived">เคยถูกนำออก · รับกลับได้</span>
                        </label>
                    </li>
                </ul>
            </div>
        </div>
        <div class="modal__foot">
            <span class="muted grow" aria-live="polite">{{ en.progress }}</span>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
            <button v-if="!en.noPerm && sections.length" class="btn btn--primary" type="button" :disabled="en.busy || !pickedCount" :aria-busy="en.busy ? 'true' : null" @click="enrollSave">{{ pickedCount ? 'ลงทะเบียน ' + pickedCount + ' คน' : 'ลงทะเบียน' }}</button>
        </div>
    </div>
</div>
</div>
<?php else: ?>
<?php $catalogTab = '/course-offerings'; require dirname(__DIR__) . '/includes/catalog-tabs.php'; ?>

<section class="card card--flush">
    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <form class="toolbar" method="get" action="<?= Security::escape($appUrl) ?>/course-offerings" role="search">
        <div class="field field--sm">
            <label class="field__label" for="fTerm">ภาคการศึกษา</label>
            <select class="select" id="fTerm" name="academic_terms_id">
                <option value="">ทุกภาค</option>
                <?php foreach ($termOptions as $id => $label): ?>
                    <option value="<?= $id ?>"<?= $termId === (string)$id ? ' selected' : '' ?>><?= Security::escape($label) ?></option>
                <?php endforeach; ?>
            </select>
        </div>
        <div class="field">
            <label class="field__label" for="fCourse">รายวิชา</label>
            <select class="select" id="fCourse" name="courses_id">
                <option value="">ทุกรายวิชา</option>
                <?php foreach ($courseOptions as $id => $label): ?>
                    <option value="<?= $id ?>"<?= $courseId === (string)$id ? ' selected' : '' ?>><?= Security::escape($label) ?></option>
                <?php endforeach; ?>
            </select>
        </div>
        <div class="field field--sm">
            <label class="field__label" for="fStatus">สถานะ</label>
            <select class="select" id="fStatus" name="status">
                <option value="">ทุกสถานะ</option>
                <?php foreach ($statusFilters as $value => $label): ?>
                    <option value="<?= Security::escape($value) ?>"<?= $status === $value ? ' selected' : '' ?>><?= Security::escape($label) ?></option>
                <?php endforeach; ?>
            </select>
        </div>
        <div class="btn-row">
            <button class="btn btn--primary" type="submit">ค้นหา</button>
            <?php if ($filtered): ?><a class="btn btn--ghost" href="<?= Security::escape($appUrl) ?>/course-offerings">ล้างตัวกรอง</a><?php endif; ?>
        </div>
    </form>

    <?php /* ---------- ตาราง ---------- */ ?>
    <?php if (!$courseOfferings): ?>
        <div class="empty"><?= ui_icon('inbox', 40) ?><b><?= $filtered ? 'ไม่พบรายวิชาที่เปิดสอนตามเงื่อนไข' : 'ยังไม่มีรายวิชาที่เปิดสอน' ?></b></div>
    <?php else: ?>
        <div class="table-wrap">
            <table class="table">
                <thead>
                    <tr>
                        <th scope="col">รหัสวิชา</th>
                        <th scope="col">ชื่อรายวิชา</th>
                        <th scope="col">ภาค/ปี</th>
                        <th scope="col" class="num">เกณฑ์ผ่าน</th>
                        <th scope="col" class="num">กลุ่มเรียน</th>
                        <th scope="col">สถานะ</th>
                        <th scope="col"><span class="sr-only">จัดการ</span></th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ($courseOfferings as $o): ?>
                        <tr>
                            <td class="code nowrap"><?= Security::escape((string)$o['course_code']) ?></td>
                            <td><?= Security::escape((string)$o['course_name']) ?></td>
                            <td class="nowrap"><?= (int)$o['term_no'] ?>/<?= (int)$o['academic_year'] ?></td>
                            <td class="num"><?= Security::escape($percent($o['pass_percent'] ?? null)) ?></td>
                            <td class="num"><?= (int)$o['sections_count'] ?></td>
                            <td><span class="badge badge--offering-<?= Security::escape((string)$o['status']) ?>"><?= Security::escape($statusLabels[$o['status']] ?? (string)$o['status']) ?></span></td>
                            <td class="nowrap"><a class="btn btn--secondary btn--sm" href="<?= Security::escape($appUrl) ?>/course-offerings?offering=<?= (int)$o['id_course_offerings'] ?>" aria-label="กลุ่มเรียนและผู้สอนของ <?= Security::escape((string)$o['course_name']) ?>">กลุ่มเรียน · ผู้สอน</a></td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        </div>
        <div class="table-foot">ทั้งหมด <?= count($courseOfferings) ?> รายการ</div>
    <?php endif; ?>
</section>
<?php endif; ?>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
