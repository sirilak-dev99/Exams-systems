<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'นำเข้าข้อมูล';
$pageScripts = ['/js/pages/import-students.js'];
require dirname(__DIR__) . '/includes/header.php';

$canManage = Security::hasPermission('user.manage');

// ---------- รูปแบบไฟล์: [คอลัมน์, หัวภาษาไทย, ความหมาย, จำเป็น, ตัวอย่าง] ----------
$importColumns = [
    ['student_code',   'รหัสนิสิต',      'รหัสนิสิต 8 หลัก (ไม่ซ้ำ)',           true,  '66160001'],
    ['display_name',   'ชื่อ-นามสกุล',   'ไม่เกิน 100 ตัวอักษร',                true,  'นางสาวกมลวรรณ ศรีสุข'],
    ['email',          'อีเมล',          'อีเมลมหาวิทยาลัย (ไม่ซ้ำ)',            true,  '66160001@go.buu.ac.th'],
    ['program_code',   'รหัสหลักสูตร',   'รหัสหลักสูตรที่มีในระบบ',              true,  'BNS'],
    ['version_no',     'ฉบับหลักสูตร',   'ฉบับที่ของหลักสูตร',                   true,  '2'],
    ['admission_year', 'ปีที่เข้าศึกษา', 'ปี พ.ศ.',                              true,  '2566'],
    ['year_level',     'ชั้นปี',         'ชั้นปีปัจจุบัน 1–8 (เว้นว่าง = 1)',     false, '1'],
];
?>
<div class="iq" id="importStudents" data-columns='<?= Security::escape(json_encode(array_map(static fn (array $c): array => [$c[0], $c[1], $c[3], $c[4], $c[2]], $importColumns), JSON_UNESCAPED_UNICODE)) ?>'>
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <div class="qf-head">
        <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/admin/students">จัดการนิสิต</a> › นำเข้ารายชื่อนิสิต</nav>
        <h1>นำเข้ารายชื่อนิสิตจาก Excel</h1>
        <p class="iq-sub">สร้างบัญชีนิสิตและลงทะเบียนเข้าหลักสูตรครั้งละหลายคน · นิสิตที่มีบัญชีอยู่แล้วจะถูกข้าม ไม่ทับข้อมูลเดิม</p>
    </div>

    <?php if (!$canManage): ?>
        <div class="alert" role="note"><?= ui_icon('lock', 22) ?><div><b>บัญชีนี้ไม่มีสิทธิ์จัดการผู้ใช้</b><span>การนำเข้านิสิตต้องใช้สิทธิ์ "จัดการผู้ใช้" กรุณาติดต่อผู้ดูแลระบบ</span></div></div>
    <?php else: ?>
    <div class="vue-page" id="isApp" v-cloak>
    <ol class="iq-steps" aria-label="ขั้นตอน">
        <li :class="step === 1 ? 'is-current' : 'is-done'"><span>1</span> เลือกไฟล์</li>
        <li :class="{ 'is-current': step === 2 }"><span>2</span> ตรวจแล้วนำเข้า</li>
    </ol>

    <div v-if="error" class="alert alert--danger" role="alert" ref="error"><b>{{ error }}</b></div>

    <?php /* ---------- ขั้นที่ 1 ---------- */ ?>
    <div v-if="step === 1" class="iq-layout">
        <section class="ed-panel iq-main">
            <h2>1. รหัสผ่านเริ่มต้นของบัญชีใหม่</h2>
            <div class="is-pass" role="radiogroup" aria-label="รหัสผ่านเริ่มต้น">
                <label class="is-radio"><input type="radio" name="isPassMode" value="code" v-model="passMode"> ใช้รหัสนิสิตเป็นรหัสผ่าน</label>
                <label class="is-radio"><input type="radio" name="isPassMode" value="fixed" v-model="passMode" @change="focusPass"> กำหนดรหัสเดียวกันทุกคน</label>
                <div v-if="passMode === 'fixed'" class="field">
                    <label class="field__label" for="isPass">รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)</label>
                    <input class="input" type="text" id="isPass" ref="pass" v-model="pass" minlength="6" autocomplete="off" aria-describedby="isPassError" :aria-invalid="passError ? 'true' : 'false'">
                    <span v-if="passError" class="field__error" id="isPassError">{{ passError }}</span>
                </div>
            </div>
            <hr class="iq-hr">
            <h2>2. เลือกไฟล์รายชื่อ</h2>
            <file-drop ref="drop" input-id="isFile" accept=".xlsx,.csv" :busy="reading" @pick="readFile">
                <?= ui_icon('upload', 36) ?>
                <b>ลากไฟล์มาวางตรงนี้</b>
                <span class="muted">หรือ</span>
                <span class="btn btn--primary">เลือกไฟล์จากเครื่อง</span>
                <span class="qf-hint">Excel (.xlsx) หรือ .csv · ใช้ชีตแรก · ครั้งละไม่เกิน 1,000 คน</span>
            </file-drop>
            <p class="iq-progress" aria-live="polite">{{ progress }}</p>
        </section>

        <aside class="ed-panel iq-example" aria-labelledby="isExTitle">
            <h2 id="isExTitle">รูปแบบคอลัมน์ในไฟล์</h2>
            <p class="muted">แถวแรกเป็นหัวคอลัมน์ ใช้ชื่อภาษาไทยหรืออังกฤษก็ได้</p>
            <div class="table-wrap">
                <table class="table is-cols">
                    <thead><tr><th scope="col">หัวคอลัมน์</th><th scope="col">ความหมาย</th></tr></thead>
                    <tbody>
                        <tr v-for="c in columns" :key="c[0]">
                            <td class="nowrap"><b>{{ c[1] }}</b><span v-if="c[2]" class="req">*</span><small class="block muted code">{{ c[0] }}</small></td>
                            <td>{{ c[4] }}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <p class="qf-hint" aria-live="polite">{{ programsHint }}</p>
            <button class="btn btn--secondary btn--block" type="button" @click="downloadTemplate"><?= ui_icon('file', 18) ?> ดาวน์โหลดไฟล์ตัวอย่าง (.csv)</button>
        </aside>
    </div>

    <?php /* ---------- ขั้นที่ 2 ---------- */ ?>
    <section v-else class="ed-panel ed-panel--flush" ref="review" aria-labelledby="isReviewTitle">
        <div class="ed-panel__head">
            <div>
                <h2 id="isReviewTitle">ตรวจก่อนนำเข้า</h2>
                <p>{{ reviewSub }}</p>
            </div>
            <button class="btn btn--ghost btn--sm" type="button" :disabled="saving" @click="back">← เลือกไฟล์ใหม่</button>
        </div>
        <div v-if="done" class="alert" :class="done.count ? 'alert--success' : 'alert--danger'" role="status" tabindex="-1" ref="done"><b>{{ done.count ? 'นำเข้าเรียบร้อย ' + done.count.toLocaleString('th-TH') + ' คน' : 'ไม่มีรายชื่อที่นำเข้าได้' }}</b><span>{{ done.parts.length ? ' · ' + done.parts.join(' · ') : '' }}</span></div>
        <div class="table-wrap">
            <table class="table iq-table">
                <thead><tr><th scope="col">แถว</th><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-นามสกุล / อีเมล</th><th scope="col">หลักสูตร</th><th scope="col">ปีเข้า · ชั้นปี</th><th scope="col">ผล</th></tr></thead>
                <tbody>
                    <tr v-for="it in items" :key="it.line" :class="{ 'is-bad': it.errors.length }">
                        <td>{{ it.line }}</td>
                        <td class="code nowrap">{{ it.code || '—' }}</td>
                        <td><b class="block">{{ it.name || '—' }}</b><small class="muted">{{ it.email }}</small></td>
                        <td class="nowrap">{{ it.pv ? it.pv.label : (it.program || '—') + ' / ' + (it.version || '—') }}</td>
                        <td class="nowrap">{{ it.year || '—' }} · ปี {{ it.level || '—' }}</td>
                        <td><span :class="stateBadge[it.state][0]">{{ stateBadge[it.state][1] }}</span><small v-for="(m, i) in it.errors" :key="i" class="block is-msg">{{ m }}</small></td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div class="iq-save">
            <span class="qf-hint grow" aria-live="polite">{{ saveHint }}</span>
            <a v-if="done" class="btn btn--secondary" :href="$url('/admin/students')">ไปที่ทะเบียนนิสิต</a>
            <button v-else class="btn btn--primary" type="button" :disabled="saving || !goodCount" @click="save">นำเข้า {{ goodCount.toLocaleString('th-TH') }} คน</button>
        </div>
    </section>
    </div>
    <?php endif; ?>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
