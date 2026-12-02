<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'นำเข้าข้อมูล';
$pageScripts = ['/js/pages/import-courses.js'];
require dirname(__DIR__) . '/includes/header.php';

$canManage = Security::hasPermission('course.manage');

// ---------- รูปแบบไฟล์: [คอลัมน์, ความหมาย, จำเป็น] ----------
$importColumns = [
    ['code',              'รหัสวิชา ไม่ซ้ำ ไม่เกิน 20 ตัวอักษร',                    true],
    ['name',              'ชื่อวิชา ไม่เกิน 150 ตัวอักษร',                          true],
    ['course_groups_id',  'เลขที่กลุ่มวิชาในระบบ (ใส่ช่องนี้หรือช่องถัดไป)',          false],
    ['course_group_name', 'ชื่อกลุ่มวิชา ถ้ายังไม่มีในระบบจะสร้างกลุ่มใหม่ให้',        false],
];
?>
<div class="iq" id="importCourses" v-cloak>
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <div class="qf-head">
        <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/import">นำเข้าข้อมูล</a> › นำเข้ารายวิชา</nav>
        <h1>นำเข้ารายวิชาจาก Excel</h1>
        <p class="iq-sub">เพิ่มรายวิชาหลายรายการพร้อมกัน · รหัสวิชาที่มีอยู่แล้วจะถูกข้าม ไม่ทับข้อมูลเดิม</p>
    </div>

    <?php if (!$canManage): ?>
        <div class="alert" role="note"><?= ui_icon('lock', 22) ?><div><b>บัญชีนี้ไม่มีสิทธิ์จัดการรายวิชา</b><span>การนำเข้ารายวิชาต้องใช้สิทธิ์ "จัดการรายวิชา" กรุณาติดต่อผู้ดูแลระบบ</span></div></div>
    <?php else: ?>

    <ol class="iq-steps" aria-label="ขั้นตอน">
        <li :class="step === 1 ? 'is-current' : 'is-done'"><span>1</span> เลือกไฟล์</li>
        <li :class="{ 'is-current': step === 2 }"><span>2</span> ตรวจแล้วนำเข้า</li>
    </ol>

    <div v-if="error" ref="error" class="alert alert--danger" role="alert"><b>{{ error }}</b></div>

    <?php /* ---------- ขั้นที่ 1 ---------- */ ?>
    <div v-show="step === 1" class="iq-layout">
        <section class="ed-panel iq-main">
            <h2>1. กลุ่มวิชาเริ่มต้น</h2>
            <div class="field">
                <label class="field__label" for="icGroup">ใช้กับแถวที่ไม่ได้ระบุกลุ่มวิชา</label>
                <select class="select" id="icGroup" v-model="groupId"><option value="">ไม่กำหนด (ทุกแถวต้องระบุกลุ่มวิชาเอง)</option><option v-for="g in groups" :key="g.id_course_groups" :value="String(g.id_course_groups)">{{ g.name }}</option></select>
            </div>
            <hr class="iq-hr">
            <h2>2. เลือกไฟล์รายวิชา</h2>
            <file-drop ref="drop" input-id="icFile" accept=".xlsx,.csv" :busy="checking" @pick="pick">
                <?= ui_icon('upload', 36) ?>
                <b>ลากไฟล์มาวางตรงนี้</b>
                <span class="muted">หรือ</span>
                <span class="btn btn--primary">เลือกไฟล์จากเครื่อง</span>
                <span class="qf-hint">Excel (.xlsx) หรือ .csv · ใช้ชีตแรก · ไม่เกิน 5 MB</span>
            </file-drop>
            <p class="iq-progress" aria-live="polite">{{ checking ? 'กำลังตรวจ ' + file.name + '…' : '' }}</p>
        </section>
        <aside class="ed-panel iq-example" aria-labelledby="icExTitle">
            <h2 id="icExTitle">รูปแบบคอลัมน์ในไฟล์</h2>
            <p class="muted">แถวแรกเป็นหัวคอลัมน์ ใช้ชื่อภาษาอังกฤษตามนี้</p>
            <div class="table-wrap">
                <table class="table is-cols">
                    <thead><tr><th scope="col">หัวคอลัมน์</th><th scope="col">ความหมาย</th></tr></thead>
                    <tbody>
                        <?php foreach ($importColumns as [$col, $label, $required]): ?>
                            <tr>
                                <td class="nowrap"><b class="code"><?= Security::escape($col) ?></b><?= $required ? '<span class="req">*</span>' : '' ?></td>
                                <td><?= Security::escape($label) ?></td>
                            </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
            <a class="btn btn--secondary btn--block" href="<?= Security::escape($appUrl) ?>/api/import/courses/template" download><?= ui_icon('file', 18) ?> ดาวน์โหลดไฟล์ตัวอย่าง (.csv)</a>
        </aside>
    </div>

    <?php /* ---------- ขั้นที่ 2 ---------- */ ?>
    <section v-if="step === 2" ref="review" class="ed-panel ed-panel--flush" aria-labelledby="icReviewTitle">
        <div class="ed-panel__head">
            <div>
                <h2 id="icReviewTitle">ตรวจก่อนนำเข้า</h2>
                <p>{{ reviewSub }}</p>
            </div>
            <button class="btn btn--ghost btn--sm" type="button" :disabled="saving" @click="back">← เลือกไฟล์ใหม่</button>
        </div>
        <div v-if="done" ref="done" class="alert" :class="done.count ? 'alert--success' : 'alert--danger'" role="status" tabindex="-1"><b>{{ done.title }}</b><span>{{ done.text }}</span></div>
        <div class="table-wrap">
            <table class="table iq-table">
                <thead><tr><th scope="col">แถว</th><th scope="col">รหัสวิชา</th><th scope="col">ชื่อวิชา</th><th scope="col">กลุ่มวิชา</th><th scope="col">ผล</th></tr></thead>
                <tbody>
                    <tr v-for="(r, i) in rows" :key="i" :class="{ 'is-bad': r.state === 'bad' }">
                        <td>{{ r.line }}</td>
                        <td class="code nowrap">{{ r.code || '—' }}</td>
                        <td>{{ r.name || '—' }}</td>
                        <td>{{ r.group || '—' }}</td>
                        <td><span :class="stateBadge[r.state][0]">{{ stateBadge[r.state][1] }}</span><small v-for="(m, k) in r.msgs" :key="k" class="block is-msg">{{ m }}</small></td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div class="iq-save">
            <span class="qf-hint grow" aria-live="polite">{{ hint }}</span>
            <a v-if="done" class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/courses?catalog=1">ไปที่รายวิชา</a>
            <button v-else class="btn btn--primary" type="button" :disabled="!good || saving" :aria-busy="saving ? 'true' : null" @click="save">นำเข้า {{ num(good) }} วิชา</button>
        </div>
    </section>
    <?php endif; ?>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
