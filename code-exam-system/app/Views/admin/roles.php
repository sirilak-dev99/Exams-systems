<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผู้ใช้และสิทธิ์';
$pageScripts = ['/js/pages/admin-roles.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- บทบาทและสิทธิ์ ----------
$roles = [
    'student'        => ['นิสิต', 'นิสิตผู้เข้าสอบ'],
    'teacher'        => ['อาจารย์ผู้สอน', 'ผู้สอน ผู้ออกข้อสอบ และผู้ตรวจข้อสอบ'],
    'academic_staff' => ['เจ้าหน้าที่วิชาการ', 'จัดการหลักสูตร รายวิชา และการเปิดสอน'],
    'admin'          => ['ผู้ดูแลระบบ', 'จัดการผู้ใช้ สิทธิ์ ข่าว และตั้งค่าระบบ'],
];
$permissionGroups = [
    'การจัดการระบบและผู้ใช้' => [
        'user.manage'     => 'จัดการบัญชีผู้ใช้และบทบาท',
        'user.view'       => 'ดูรายชื่อผู้ใช้ (อ่านอย่างเดียว)',
        'system.settings' => 'ตั้งค่าระบบ',
    ],
    'ข้อมูลหลักการศึกษา' => [
        'program.manage' => 'จัดการหลักสูตรและฉบับหลักสูตร',
        'course.manage'  => 'จัดการรายวิชา การเปิดสอน และกลุ่มเรียน',
        'course.view'    => 'ดูรายวิชาและรายชื่อในกลุ่มเรียน',
    ],
    'คลังข้อสอบและชุดสอบ' => [
        'question.manage' => 'สร้างและแก้ไขข้อสอบในคลัง',
        'exam.manage'     => 'สร้างและเผยแพร่ชุดสอบ',
        'exam.grade'      => 'ตรวจและให้คะแนนข้อสอบ',
    ],
    'การเข้าสอบของนิสิต' => [
        'attempt.take'     => 'เข้าสอบ บันทึกคำตอบ และส่งข้อสอบ',
        'attempt.view_own' => 'ดูผลสอบของตัวเอง',
    ],
    'รายงานและสถิติ' => [
        'report.view'   => 'ดูรายงานคะแนน สถิติข้อสอบ และส่งออกไฟล์',
        'student.track' => 'ติดตามนิสิตที่ผลสอบต่ำกว่าเกณฑ์',
    ],
];
$groupIcons = [
    'การจัดการระบบและผู้ใช้' => 'shield',
    'ข้อมูลหลักการศึกษา'   => 'school',
    'คลังข้อสอบและชุดสอบ'  => 'bank',
    'การเข้าสอบของนิสิต'    => 'pencil',
    'รายงานและสถิติ'       => 'chart',
    'อื่น ๆ'               => 'more',
];
?>
<?php /* ---------- หัวข้อ ---------- */ ?>
<div class="page-head">
    <div class="page-head__text">
        <h1>ผู้ใช้และสิทธิ์</h1>
        <p>กำหนดว่าแต่ละบทบาททำอะไรในระบบได้บ้าง การเปลี่ยนสิทธิ์มีผลกับผู้ใช้ทุกคนในบทบาทนั้น</p>
    </div>
</div>

<div class="at-page" id="adminRoles" data-roles='<?= Security::escape(json_encode($roles, JSON_UNESCAPED_UNICODE)) ?>' data-groups='<?= Security::escape(json_encode($permissionGroups, JSON_UNESCAPED_UNICODE)) ?>'>
    <?php /* ---------- สรุป ---------- */ ?>
    <section class="at-now cat-hero as-hero au-hero" aria-labelledby="arHeroTitle">
        <span class="at-now__icon" aria-hidden="true"><?= ui_icon('shield', 30) ?></span>
        <div class="at-now__main">
            <span class="at-now__eyebrow">บทบาทในระบบ</span>
            <h2 id="arHeroTitle">— บทบาท</h2>
            <p class="at-now__dates" id="arHeroSub">กำลังโหลดสิทธิ์</p>
        </div>
    </section>

    <?php /* ---------- แท็บ ---------- */ ?>
    <div class="cat-card as-card">
        <nav class="cv-tabbar cat-tabbar cat-tabbar--formal" aria-label="ผู้ใช้และสิทธิ์">
            <div class="cv-tabs cat-tabs">
                <a href="<?= Security::escape($appUrl) ?>/admin/users"><?= ui_icon('users', 18) ?><span>ผู้ใช้</span></a>
                <a href="<?= Security::escape($appUrl) ?>/admin/roles" aria-current="page"><?= ui_icon('shield', 18) ?><span>บทบาทและสิทธิ์</span></a>
            </div>
        </nav>
    </div>

    <div class="alert alert--danger" id="arError" role="alert" hidden><b></b></div>

    <?php /* ---------- บทบาท ---------- */ ?>
    <ul class="ar-tiles" id="arRoles" aria-label="บทบาทในระบบ"></ul>

    <?php /* ---------- สิทธิ์ ---------- */ ?>
    <section class="card card--flush" aria-labelledby="arMatrixTitle">
        <div class="card__head ex-head ar-head">
            <div>
                <h2 id="arMatrixTitle"><?= ui_icon('lock', 24) ?> สิทธิ์ของแต่ละบทบาท</h2>
                <p>ติ๊กช่องเพื่อให้สิทธิ์ แล้วกดบันทึก มีผลกับผู้ใช้ทุกคนในบทบาทนั้นตั้งแต่การใช้งานครั้งถัดไป</p>
            </div>
            <ul class="ar-legend" aria-label="คำอธิบายสัญลักษณ์">
                <li><span class="ar-legend__box is-on" aria-hidden="true"><?= ui_icon('check', 14) ?></span>มีสิทธิ์</li>
                <li><span class="ar-legend__box" aria-hidden="true"></span>ไม่มีสิทธิ์</li>
                <li><span class="ar-legend__box is-lock" aria-hidden="true"><?= ui_icon('lock', 14) ?></span>สิทธิ์จำเป็น แก้ไม่ได้</li>
            </ul>
        </div>
        <template id="arIcons">
            <?php foreach ($groupIcons as $group => $icon): ?>
                <span data-group="<?= Security::escape($group) ?>"><?= ui_icon($icon, 20) ?></span>
            <?php endforeach; ?>
            <span data-group="lock"><?= ui_icon('lock', 16) ?></span>
            <?php foreach ((['admin' => 'shield', 'teacher' => 'user', 'academic_staff' => 'folder', 'student' => 'school']) as $roleName => $icon): ?>
                <span data-group="role-<?= $roleName ?>"><?= ui_icon($icon, 18) ?></span>
            <?php endforeach; ?>
        </template>
        <div class="table-wrap">
            <table class="table ar-matrix" id="arMatrix" aria-describedby="arMatrixTitle"></table>
        </div>
        <div class="ar-bar" id="arBar" hidden>
            <span id="arDirty" aria-live="polite"></span>
            <button class="btn btn--ghost" type="button" id="arReset">ยกเลิกการเปลี่ยนแปลง</button>
            <button class="btn btn--primary" type="button" id="arSave">บันทึกสิทธิ์</button>
        </div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
