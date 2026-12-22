<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle = 'โปรไฟล์ของฉัน';
$pageTitle  = 'โปรไฟล์ของฉัน';
$pageScripts = ['/js/change-password.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อมูลผู้ใช้ ----------
$user      = $authUser ?? Security::currentUser() ?? [];
$roleNames = ['student' => 'นิสิต', 'teacher' => 'อาจารย์ผู้สอน', 'academic_staff' => 'เจ้าหน้าที่วิชาการ', 'admin' => 'ผู้ดูแลระบบ'];
$roles     = array_values(array_unique(array_map(static fn ($r) => $roleNames[$r] ?? $r, (array)($user['roles'] ?? []))));
$permNames = [
    'user.manage'      => 'จัดการผู้ใช้ บทบาท และสิทธิ์',
    'user.view'        => 'ดูรายชื่อผู้ใช้ (อ่านอย่างเดียว)',
    'student.track'    => 'ติดตามผลการสอบและนิสิตที่ต่ำกว่าเกณฑ์',
    'system.settings'  => 'ตั้งค่าระบบ ข่าวประกาศ และประวัติการเข้าสู่ระบบ',
    'program.manage'   => 'จัดการหลักสูตร รุ่นหลักสูตร และภาคการศึกษา',
    'course.manage'    => 'จัดการรายวิชา การเปิดสอน กลุ่มเรียน และสมาชิก',
    'course.view'      => 'ดูรายวิชา การเปิดสอน และเนื้อหา',
    'question.manage'  => 'จัดการคลังข้อสอบ',
    'exam.manage'      => 'สร้างชุดสอบ กำหนดสิทธิ์ และคุมสอบ',
    'exam.grade'       => 'ตรวจและให้คะแนนข้อเขียน',
    'attempt.take'     => 'เข้าทำข้อสอบ',
    'attempt.view_own' => 'ดูผลสอบของตนเอง',
    'report.view'      => 'ดูรายงานและสถิติข้อสอบ',
];
$perms       = (array)($user['permissions'] ?? []);
$roleAbilities = Security::hasAnyRole(['academic_staff']) && !in_array('user.manage', $perms, true) ? ['ดูและจัดการทะเบียนนิสิต การลงทะเบียนหลักสูตร และรายชื่อในรายวิชา'] : [];
$canUsers    = Security::hasAnyRole(['admin', 'super_admin']);
$idleMinutes = class_exists('SystemSettingModel') ? SystemSettingModel::getInt('idle_timeout_min', intdiv(Security::IDLE_TIMEOUT_SECONDS, 60)) : intdiv(Security::IDLE_TIMEOUT_SECONDS, 60);
$name        = (string)($user['display_name'] ?? '');
?>
<div class="sr-page">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <?php $banner = [
        'id' => 'apTitle',
        'icon' => 'user',
        'title' => 'โปรไฟล์ของฉัน',
        'text' => 'ข้อมูลบัญชีที่ใช้เข้าสู่ระบบ สิทธิ์ที่ได้รับ และการเปลี่ยนรหัสผ่าน',
    ]; require dirname(__DIR__) . '/includes/page-banner.php'; ?>

    <?php /* ---------- บัญชี ---------- */ ?>
    <section class="card sp-id" aria-label="ข้อมูลบัญชี">
        <span class="sp-id__avatar" data-my-avatar aria-hidden="true"><?= ui_icon('user', 48) ?></span>
        <div class="sp-id__text">
            <h2><?= Security::escape($name) ?></h2>
            <div class="sp-id__roles">
                <?php foreach ($roles as $r): ?><span class="sp-role"><?= Security::escape($r) ?></span><?php endforeach; ?>
            </div>
            <dl class="sp-id__facts">
                <div><dt><?= ui_icon('inbox', 18) ?> อีเมล</dt><dd><?= Security::escape((string)($user['email'] ?? '—')) ?></dd></div>
            </dl>
            <p class="avatar-note"><?= ui_icon('user', 16) ?> รูปโปรไฟล์ดึงจากระบบทะเบียนของมหาวิทยาลัย</p>
        </div>
    </section>

    <div class="sp-grid">
        <?php /* ---------- สิทธิ์ ---------- */ ?>
        <section class="card card--flush sp-card" aria-labelledby="apPermTitle">
            <div class="card__head ex-head"><h2 id="apPermTitle"><?= ui_icon('shield', 22) ?> สิ่งที่บัญชีนี้ทำได้</h2></div>
            <div class="sp-card__body">
                <?php if ($perms): ?>
                    <ul class="sp-perms">
                        <?php foreach ($perms as $p): ?>
                            <li><span class="sp-perms__icon" aria-hidden="true"><?= ui_icon('check', 16) ?></span><?= Security::escape($permNames[$p] ?? $p) ?></li>
                        <?php endforeach; ?>
                        <?php foreach ($roleAbilities as $a): ?>
                            <li><span class="sp-perms__icon" aria-hidden="true"><?= ui_icon('check', 16) ?></span><?= Security::escape($a) ?></li>
                        <?php endforeach; ?>
                    </ul>
                <?php else: ?>
                    <div class="empty empty--sm"><b>ยังไม่ได้รับสิทธิ์ใด</b><span>ติดต่อผู้ดูแลระบบ</span></div>
                <?php endif; ?>
            </div>
            <?php if ($canUsers): ?>
                <p class="sp-card__note">แก้ชื่อ อีเมล หรือบทบาทได้ที่เมนู <a href="<?= Security::escape($appUrl) ?>/admin/users">ผู้ใช้และสิทธิ์</a></p>
            <?php else: ?>
                <p class="sp-card__note">ต้องการแก้ชื่อ อีเมล หรือสิทธิ์ ติดต่อผู้ดูแลระบบ</p>
            <?php endif; ?>
        </section>

        <?php /* ---------- ความปลอดภัย ---------- */ ?>
        <section class="card card--flush sp-card" id="security" aria-labelledby="apSecTitle">
            <div class="card__head ex-head"><h2 id="apSecTitle"><?= ui_icon('lock', 22) ?> เปลี่ยนรหัสผ่าน</h2></div>
            <div class="sp-card__body">
                <?php require dirname(__DIR__) . '/includes/change-password.php'; ?>
            </div>
            <p class="sp-card__note">ระบบออกจากระบบให้อัตโนมัติเมื่อไม่ได้ใช้งาน <?= (int)$idleMinutes ?> นาที · ลืมรหัสผ่านปัจจุบัน ให้ออกจากระบบแล้วกด "ลืมรหัสผ่าน?" ที่หน้าเข้าสู่ระบบ</p>
        </section>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
