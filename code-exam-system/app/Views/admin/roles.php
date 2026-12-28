<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผู้ใช้และสิทธิ์';
$pageTitle   = 'บทบาทและสิทธิ์';
$userTab     = 'roles';
$pageScripts = ['/js/user-summary.js', '/js/pages/admin-roles.js'];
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
<div class="at-page" id="adminRoles" data-roles='<?= Security::escape(json_encode($roles, JSON_UNESCAPED_UNICODE)) ?>' data-groups='<?= Security::escape(json_encode($permissionGroups, JSON_UNESCAPED_UNICODE)) ?>'>
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="home-head nw-head cat-head" aria-labelledby="arTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="arTitle">ผู้ใช้และสิทธิ์</h1>
                <p class="home-head__date"><?= ui_icon('shield', 18) ?><span>กำหนดว่าแต่ละบทบาททำอะไรในระบบได้บ้าง</span></p>
            </div>
        </div>
        <?php require dirname(__DIR__) . '/includes/user-summary.php'; ?>
    </section>

    <?php /* ---------- แท็บและสิทธิ์ ---------- */ ?>
    <section class="home-sec qbk-sec cat-sheet as-sheet" aria-labelledby="arMatrixTitle">
        <?php require dirname(__DIR__) . '/includes/user-tabs.php'; ?>
        <div class="as-panel">
        <div class="alert alert--danger" id="arError" role="alert" hidden><b></b></div>
        <div class="home-sec__head ar-head">
            <div>
                <h2 id="arMatrixTitle">สิทธิ์ของแต่ละบทบาท</h2>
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
        </template>
        <div class="table-wrap">
            <table class="table ar-matrix" id="arMatrix" aria-describedby="arMatrixTitle"></table>
        </div>
        <div class="ar-bar" id="arBar" hidden>
            <span id="arDirty" aria-live="polite"></span>
            <button class="btn btn--ghost" type="button" id="arReset">ยกเลิกการเปลี่ยนแปลง</button>
            <button class="btn btn--primary" type="button" id="arSave">บันทึกสิทธิ์</button>
        </div>
        </div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
