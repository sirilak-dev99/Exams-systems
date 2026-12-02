<?php
// ---------- หน้ารายละเอียดรายวิชา ----------
if (isset($_GET['offering'])) {
    require __DIR__ . '/view.php';
    return;
}

// ---------- หน้าแก้ไขรายวิชา ----------
if (isset($_GET['edit'])) {
    require __DIR__ . '/edit.php';
    return;
}

// ---------- หน้าจัดการรายวิชา ----------
if (!isset($_GET['catalog'])) {
    require __DIR__ . '/mine.php';
    return;
}

// ---------- ค่าพื้นฐาน ----------
$courses     = $courses ?? [];
$crumbTitle  = 'หลักสูตรและรายวิชา';
$pageScripts = ['/js/pages/courses.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- สิทธิ์ ----------
$canManage = Security::hasPermission('course.manage');
$canBind   = Security::hasPermission('program.manage');

$courseData = array_map(static fn (array $c): array => [
    'id'         => (int)$c['id_courses'],
    'group_id'   => (int)$c['course_groups_id'],
    'group_name' => (string)$c['course_group_name'],
    'code'       => (string)$c['code'],
    'name'       => (string)$c['name'],
    'creator'    => (string)($c['created_by_name'] ?? ''),
    'created_at' => (string)($c['created_at'] ?? ''),
    'updated_at' => (string)($c['updated_at'] ?? ''),
], $courses);
?>
<?php $catalogTab = '/courses'; require dirname(__DIR__) . '/includes/catalog-tabs.php'; ?>

<div class="vue-page" id="coursePage" data-can-manage="<?= $canManage ? '1' : '0' ?>" data-can-bind="<?= $canBind ? '1' : '0' ?>" v-cloak>
<section class="card card--flush">
    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <div class="toolbar" role="search">
        <div class="field">
            <label class="field__label" for="fQuery">ค้นหารายวิชา</label>
            <div class="search">
                <?= ui_icon('search', 20) ?>
                <input class="input" type="search" id="fQuery" v-model="q" placeholder="รหัสวิชาหรือชื่อวิชา" autocomplete="off">
            </div>
        </div>
        <div class="field field--sm">
            <label class="field__label" for="fGroup">กลุ่มวิชา</label>
            <select class="select" id="fGroup" v-model="group">
                <option value="">ทุกกลุ่ม</option>
                <option v-for="g in groupOptions" :key="g[0]" :value="g[0]">{{ g[1] }}</option>
            </select>
        </div>
        <button v-if="canManage" class="btn btn--primary" type="button" @click="openForm($event.currentTarget, null)">+ เพิ่มรายวิชา</button>
    </div>

    <?php /* ---------- ตาราง ---------- */ ?>
    <div class="table-wrap">
        <table class="table">
            <thead>
                <tr>
                    <th scope="col">รหัสวิชา</th>
                    <th scope="col">ชื่อรายวิชา</th>
                    <th scope="col">กลุ่มวิชา</th>
                    <th scope="col">ผู้สร้าง</th>
                    <th scope="col" class="center">จัดการ</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="c in shown" :key="c.id">
                    <td class="code nowrap">{{ c.code }}</td>
                    <td>{{ c.name }}</td>
                    <td>{{ c.group_name }}</td>
                    <td>{{ c.creator || '—' }}</td>
                    <td class="qb-actions">
                        <button class="qb-act" type="button" :aria-label="'ดูรายละเอียด ' + label(c)" @click="showCourse(c, $event.currentTarget)"><?= ui_icon('eye', 20) ?></button>
                        <button v-if="canManage" class="qb-act" type="button" :aria-label="'แก้ไข ' + label(c)" @click="openForm($event.currentTarget, c)"><?= ui_icon('pencil', 20) ?></button>
                        <button v-if="canBind" class="qb-act" type="button" :aria-label="'ผูก ' + label(c) + ' กับรุ่นหลักสูตร'" @click="openBind($event.currentTarget, c)"><?= ui_icon('link', 20) ?></button>
                        <button v-if="canManage" class="qb-act qb-act--danger" type="button" :disabled="removing === c.id" :aria-label="'ลบ ' + label(c)" @click="removeCourse(c)"><?= ui_icon('trash', 20) ?></button>
                    </td>
                </tr>
                <tr v-if="!shown.length">
                    <td colspan="5"><div class="empty"><?= ui_icon('inbox', 40) ?><b>{{ courses.length ? 'ไม่พบรายวิชาตามตัวกรอง' : 'ยังไม่มีรายวิชา' }}</b></div></td>
                </tr>
            </tbody>
        </table>
    </div>
    <div class="table-foot" aria-live="polite">{{ shown.length === courses.length ? 'ทั้งหมด ' + courses.length + ' รายวิชา' : 'แสดง ' + shown.length + ' จาก ' + courses.length + ' รายวิชา' }}</div>
</section>

<?php /* ---------- รายละเอียดรายวิชา ---------- */ ?>
<div class="modal" ref="viewModal" role="dialog" aria-modal="true" aria-labelledby="courseViewTitle">
    <div class="modal__box">
        <div class="modal__head">
            <div class="grow">
                <h2 id="courseViewTitle">{{ view.course ? view.course.name : 'รายวิชา' }}</h2>
                <p class="muted code">{{ view.course ? view.course.code : '' }}</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <dl v-if="view.course" class="info-list">
            <dt>กลุ่มวิชา</dt><dd>{{ view.course.group_name }}</dd>
            <dt>ผู้สร้าง</dt><dd>{{ view.course.creator || '—' }}</dd>
            <dt>สร้างเมื่อ</dt><dd>{{ thaiDateTime(view.course.created_at) }}</dd>
            <dt>แก้ไขล่าสุด</dt><dd>{{ thaiDateTime(view.course.updated_at) }}</dd>
        </dl>
        <template v-if="canBind">
            <h3 class="h3">หลักสูตรที่ใช้รายวิชานี้</h3>
            <div aria-live="polite">
                <p v-if="view.state === 'loading'" class="muted">กำลังโหลด…</p>
                <div v-else-if="view.state === 'error'" class="alert alert--danger"><b>{{ view.error }}</b></div>
                <p v-else-if="!view.bindings.length" class="muted">ยังไม่ได้ผูกกับรุ่นหลักสูตรใด</p>
                <ul v-else class="course-bindings">
                    <li v-for="(f, i) in view.bindings" :key="i"><b>{{ f.program.code }} {{ f.program.name }}</b><span class="muted">{{ bindingText(f) }}</span></li>
                </ul>
            </div>
        </template>
        <div class="modal__foot">
            <button v-if="canManage" class="btn btn--secondary" type="button" @click="editFromView"><?= ui_icon('pencil', 18) ?> แก้ไข</button>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
        </div>
    </div>
</div>

<?php /* ---------- ฟอร์มรายวิชา ---------- */ ?>
<div v-if="canManage" class="modal" ref="formModal" role="dialog" aria-modal="true" aria-labelledby="courseModalTitle">
    <form class="modal__box" novalidate @submit.prevent="saveCourse">
        <div class="modal__head">
            <div class="grow">
                <h2 id="courseModalTitle">{{ form.course ? 'แก้ไขรายวิชา' : 'เพิ่มรายวิชา' }}</h2>
                <p class="muted">{{ form.course ? label(form.course) : 'รหัสวิชาต้องไม่ซ้ำกับรายวิชาอื่นในระบบ' }}</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div v-if="form.error" class="alert alert--danger" role="alert"><b>{{ form.error }}</b></div>

        <div class="field">
            <label class="field__label" for="cGroup">กลุ่มวิชา<span class="req">*</span></label>
            <select class="select" id="cGroup" ref="cGroup" v-model="form.group" aria-describedby="cGroupError" :aria-invalid="form.errs.cGroup ? 'true' : 'false'">
                <option value="">{{ groups.state === 'loading' ? 'กำลังโหลด…' : groups.state === 'error' ? 'โหลดกลุ่มวิชาไม่สำเร็จ' : groups.list.length ? 'เลือกกลุ่มวิชา' : 'ยังไม่มีกลุ่มวิชา' }}</option>
                <option v-for="g in groups.list" :key="g.id_course_groups" :value="String(g.id_course_groups)">{{ g.name }}</option>
            </select>
            <span v-if="form.errs.cGroup" class="field__error" id="cGroupError">{{ form.errs.cGroup }}</span>
        </div>
        <div class="form-grid">
            <div class="field">
                <label class="field__label" for="cCode">รหัสวิชา<span class="req">*</span></label>
                <input class="input input--code" id="cCode" ref="cCode" v-model="form.code" maxlength="20" autocomplete="off" placeholder="เช่น NUR101" aria-describedby="cCodeError" :aria-invalid="form.errs.cCode ? 'true' : 'false'">
                <span v-if="form.errs.cCode" class="field__error" id="cCodeError">{{ form.errs.cCode }}</span>
            </div>
            <div class="field">
                <label class="field__label" for="cName">ชื่อวิชา<span class="req">*</span></label>
                <input class="input" id="cName" ref="cName" v-model="form.name" maxlength="150" autocomplete="off" aria-describedby="cNameError" :aria-invalid="form.errs.cName ? 'true' : 'false'">
                <span v-if="form.errs.cName" class="field__error" id="cNameError">{{ form.errs.cName }}</span>
            </div>
        </div>

        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" :disabled="form.busy" :aria-busy="form.busy ? 'true' : null">บันทึกรายวิชา</button>
        </div>
    </form>
</div>

<?php /* ---------- ผูกกับรุ่นหลักสูตร ---------- */ ?>
<div v-if="canBind" class="modal" ref="bindModal" role="dialog" aria-modal="true" aria-labelledby="bindModalTitle">
    <form class="modal__box" novalidate @submit.prevent="saveBind">
        <div class="modal__head">
            <div class="grow">
                <h2 id="bindModalTitle">ผูกรายวิชากับรุ่นหลักสูตร</h2>
                <p class="muted">{{ bind.course ? label(bind.course) : '' }}</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div v-if="bind.error" class="alert alert--danger" role="alert"><b>{{ bind.error }}</b></div>

        <div class="form-grid">
            <div class="field">
                <label class="field__label" for="bProgram">หลักสูตร<span class="req">*</span></label>
                <select class="select" id="bProgram" ref="bProgram" v-model="bind.program" @change="pickProgram" aria-describedby="bProgramError" :aria-invalid="bind.errs.bProgram ? 'true' : 'false'">
                    <option value="">{{ programs.state === 'loading' ? 'กำลังโหลด…' : programs.state === 'error' ? 'โหลดหลักสูตรไม่สำเร็จ' : programs.list.length ? 'เลือกหลักสูตร' : 'ยังไม่มีหลักสูตร' }}</option>
                    <option v-for="p in programs.list" :key="p.id_programs" :value="String(p.id_programs)">{{ p.code }} {{ p.name }}</option>
                </select>
                <span v-if="bind.errs.bProgram" class="field__error" id="bProgramError">{{ bind.errs.bProgram }}</span>
            </div>
            <div class="field">
                <label class="field__label" for="bVersion">รุ่นหลักสูตร<span class="req">*</span></label>
                <select class="select" id="bVersion" ref="bVersion" v-model="bind.version" :disabled="!bindProgram" aria-describedby="bVersionError" :aria-invalid="bind.errs.bVersion ? 'true' : 'false'">
                    <option value="">{{ !bindProgram ? 'เลือกหลักสูตรก่อน' : bindProgram.versions.length ? 'เลือกรุ่นหลักสูตร' : 'หลักสูตรนี้ยังไม่มีรุ่น' }}</option>
                    <option v-for="v in bindProgram ? bindProgram.versions : []" :key="v.id_program_versions" :value="String(v.id_program_versions)">รุ่น {{ v.version_no }}{{ v.status !== 'active' ? ' (ไม่ใช้งาน)' : '' }}</option>
                </select>
                <span v-if="bind.errs.bVersion" class="field__error" id="bVersionError">{{ bind.errs.bVersion }}</span>
            </div>
            <div class="field">
                <label class="field__label" for="bYear">ชั้นปี</label>
                <select class="select" id="bYear" v-model="bind.year">
                    <option value="">ไม่ระบุ</option>
                    <option v-for="y in 6" :key="y" :value="String(y)">ปี {{ y }}</option>
                </select>
            </div>
            <div class="field">
                <label class="field__label" for="bSemester">ภาคเรียน</label>
                <select class="select" id="bSemester" v-model="bind.semester">
                    <option value="">ไม่ระบุ</option>
                    <option v-for="s in 3" :key="s" :value="String(s)">ภาค {{ s }}</option>
                </select>
            </div>
        </div>

        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" :disabled="bind.busy" :aria-busy="bind.busy ? 'true' : null">ผูกรายวิชา</button>
        </div>
    </form>
</div>
</div>

<script type="application/json" id="courseData"><?= json_encode($courseData, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
