<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผู้ใช้และสิทธิ์';
$pageScripts = ['/js/pages/admin-roles.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- บทบาทและสิทธิ์ ----------
$roles = [
    'student'        => ['นิสิต', 'นิสิตผู้เข้าสอบ'],
    'teacher'        => ['อาจารย์ผู้สอน', 'ผู้สอน ผู้ออกข้อสอบ และผู้ตรวจข้อสอบ'],
    'instructor'     => ['อาจารย์ผู้สอน (เดิม)', 'บทบาทเดิม สิทธิ์เหมือนอาจารย์ผู้สอน'],
    'academic_staff' => ['เจ้าหน้าที่ฝ่ายวิชาการ', 'จัดการหลักสูตร รายวิชา และการเปิดสอน'],
    'admin'          => ['ผู้ดูแลระบบ', 'จัดการผู้ใช้ สิทธิ์ ข่าว และตั้งค่าระบบ ใช้สิทธิ์ตามที่ติ๊กไว้ด้านล่างเท่านั้น'],
];
$permissionGroups = [
    'การจัดการระบบและผู้ใช้' => [
        'user.manage'     => 'จัดการบัญชีผู้ใช้และบทบาท',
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
        'report.view' => 'ดูรายงานคะแนน สถิติข้อสอบ และส่งออกไฟล์',
    ],
];
?>
<div id="adminRoles" data-roles='<?= Security::escape(json_encode($roles, JSON_UNESCAPED_UNICODE)) ?>' data-groups='<?= Security::escape(json_encode($permissionGroups, JSON_UNESCAPED_UNICODE)) ?>' v-cloak>
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero stu-hero" aria-labelledby="arTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('shield', 34) ?></span>
        <div class="greet__text">
            <h1 id="arTitle">ผู้ใช้และสิทธิ์</h1>
            <p>กำหนดว่าแต่ละบทบาททำอะไรในระบบได้บ้าง การเปลี่ยนสิทธิ์มีผลกับผู้ใช้ทุกคนในบทบาทนั้น</p>
        </div>
    </section>

    <?php /* ---------- แท็บ ---------- */ ?>
    <nav class="tabs" aria-label="ผู้ใช้และสิทธิ์">
        <a href="<?= Security::escape($appUrl) ?>/admin/users">ผู้ใช้</a>
        <a href="<?= Security::escape($appUrl) ?>/admin/roles" aria-current="page">บทบาทและสิทธิ์</a>
    </nav>

    <div v-if="error" class="alert alert--danger" role="alert"><b>{{ error }}</b></div>

    <?php /* ---------- บทบาท ---------- */ ?>
    <section class="ar-roles" aria-label="บทบาทในระบบ">
        <article v-for="role in roles" :key="role.id_roles" class="card ar-role" :class="'ar-role--' + role.name">
            <div class="ar-role__head"><h3>{{ label(role.name) }}</h3><span class="code">{{ role.name }}</span></div>
            <p class="muted">{{ roleInfo[role.name] ? roleInfo[role.name][1] : '' }}</p>
            <div class="ar-role__foot">
                <span class="ar-role__count"><b>{{ role.user_count || 0 }}</b> ผู้ใช้ · {{ (saved[role.id_roles] || []).length }} สิทธิ์</span>
                <a class="home-more" :href="$url('/admin/users?role=' + encodeURIComponent(role.name))">ดูผู้ใช้</a>
            </div>
        </article>
    </section>

    <?php /* ---------- สิทธิ์ ---------- */ ?>
    <section class="card card--flush" aria-labelledby="arMatrixTitle">
        <div class="card__head">
            <div>
                <h2 id="arMatrixTitle">สิทธิ์ของแต่ละบทบาท</h2>
                <p>ติ๊กเพื่อให้สิทธิ์ ระบบตรวจสิทธิ์จากรหัสเหล่านี้ทุกครั้งที่เข้าถึงข้อมูล</p>
            </div>
        </div>
        <div class="table-wrap">
            <table class="table ar-matrix" aria-describedby="arMatrixTitle">
                <thead v-if="roles.length">
                    <tr><th scope="col">สิทธิ์</th><th v-for="role in roles" :key="role.id_roles" scope="col" class="center">{{ label(role.name) }}</th></tr>
                </thead>
                <tbody v-for="g in matrix" :key="g.name">
                    <tr class="table__group"><th scope="rowgroup" :colspan="roles.length + 1">{{ g.name }}</th></tr>
                    <tr v-for="p in g.perms" :key="p.id_permissions">
                        <th scope="row" class="ar-perm"><b class="block">{{ p._label }}</b><small class="code">{{ p.code }}</small></th>
                        <td v-for="role in roles" :key="role.id_roles" class="center" :class="{ 'is-changed': isChanged(role, p) }">
                            <input class="ar-check" type="checkbox" :checked="has(draft, role, p)" :disabled="isLocked(role, p)" :title="isLocked(role, p) ? 'ผู้ดูแลระบบต้องมีสิทธิ์นี้เสมอ' : null" :aria-label="label(role.name) + ' · ' + p.code" @change="toggle(role, p, $event.target.checked)">
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div v-if="changed.length" class="ar-bar">
            <span aria-live="polite">เปลี่ยน {{ changeCount }} จุด ใน {{ changedNames }} · ยังไม่ได้บันทึก</span>
            <button class="btn btn--ghost" type="button" :disabled="saving" @click="reset">ยกเลิกการเปลี่ยนแปลง</button>
            <button class="btn btn--primary" type="button" :disabled="saving" :aria-busy="saving ? 'true' : null" @click="save">บันทึกสิทธิ์</button>
        </div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
