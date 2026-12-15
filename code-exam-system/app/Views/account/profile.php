<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle = 'โปรไฟล์ของฉัน';
$pageTitle  = 'โปรไฟล์ของฉัน';
$pageScripts = ['/js/change-password.js', '/js/avatar-upload.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อมูลผู้ใช้ ----------
$user      = $authUser ?? Security::currentUser() ?? [];
$roleNames = ['student' => 'นิสิต', 'teacher' => 'อาจารย์ผู้สอน', 'academic_staff' => 'เจ้าหน้าที่วิชาการ', 'admin' => 'ผู้ดูแลระบบ'];
$roles     = array_values(array_unique(array_map(static fn ($r) => $roleNames[$r] ?? $r, (array)($user['roles'] ?? []))));
$permNames = [
    'user.manage'      => 'จัดการผู้ใช้ บทบาท และสิทธิ์',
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
$canUsers    = Security::hasAnyRole(['admin', 'super_admin']);
$idleMinutes = class_exists('SystemSettingModel') ? SystemSettingModel::getInt('idle_timeout_min', intdiv(Security::IDLE_TIMEOUT_SECONDS, 60)) : intdiv(Security::IDLE_TIMEOUT_SECONDS, 60);
$name        = (string)($user['display_name'] ?? '');
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero stu-hero" aria-labelledby="apTitle">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('user', 34) ?></span>
    <div class="greet__text">
        <h1 id="apTitle">โปรไฟล์ของฉัน</h1>
        <p>ข้อมูลบัญชี สิทธิ์ที่ได้รับ และความปลอดภัยของบัญชี</p>
    </div>
</section>

<div class="ap-grid">
    <?php /* ---------- บัญชี ---------- */ ?>
    <section class="card profile-card" aria-labelledby="apName">
        <div class="profile-card__head">
            <span class="profile-card__avatar" data-my-avatar aria-hidden="true"><?= ui_icon('user', 40) ?></span>
            <div>
                <h2 id="apName"><?= Security::escape($name) ?></h2>
                <p class="muted"><?= Security::escape(implode(' · ', $roles)) ?></p>
            <div class="avatar-edit">
                <input type="file" id="avatarFile" accept="image/jpeg,image/png,image/webp" class="sr-only" tabindex="-1" aria-hidden="true">
                <button type="button" class="btn btn--ghost btn--sm" id="avatarPick" aria-describedby="avatarHint"><?= ui_icon('upload', 18) ?><span>เปลี่ยนรูปโปรไฟล์</span></button>
                <span class="field__hint" id="avatarHint">JPG, PNG หรือ WebP ไม่เกิน 2 MB</span>
                <span class="field__error" id="avatarError" role="alert" hidden></span>
            </div>
            </div>
        </div>
        <dl class="info-list">
            <dt>อีเมล</dt>
            <dd><?= Security::escape((string)($user['email'] ?? '—')) ?></dd>
            <dt>บทบาท</dt>
            <dd><?= Security::escape($roles ? implode(', ', $roles) : '—') ?></dd>
        </dl>
        <?php if ($canUsers): ?>
            <p class="qf-hint">แก้ชื่อหรืออีเมลได้ที่เมนู <a href="<?= Security::escape($appUrl) ?>/admin/users">ผู้ใช้และสิทธิ์</a></p>
        <?php else: ?>
            <p class="qf-hint">ต้องการแก้ชื่อหรืออีเมล ติดต่อผู้ดูแลระบบ</p>
        <?php endif; ?>
    </section>

    <?php /* ---------- ความปลอดภัย ---------- */ ?>
    <section class="card" id="security" aria-labelledby="apSecTitle">
        <div class="card__head"><h2 id="apSecTitle">ความปลอดภัยของบัญชี</h2></div>
        <dl class="info-list">
            <dt>ออกจากระบบอัตโนมัติ</dt>
            <dd>เมื่อไม่ได้ใช้งาน <?= $idleMinutes ?> นาที</dd>
        </dl>
        <h3 class="cp-title">เปลี่ยนรหัสผ่าน</h3>
        <?php require dirname(__DIR__) . '/includes/change-password.php'; ?>
        <p class="qf-hint">ลืมรหัสผ่านปัจจุบัน ให้ออกจากระบบแล้วกด "ลืมรหัสผ่าน?" ที่หน้าเข้าสู่ระบบ</p>
    </section>
</div>

<?php /* ---------- สิทธิ์ ---------- */ ?>
<section class="card" aria-labelledby="apPermTitle">
    <div class="card__head"><h2 id="apPermTitle">สิ่งที่บัญชีนี้ทำได้</h2></div>
    <?php if ($perms): ?>
        <ul class="ap-perms">
            <?php foreach ($perms as $p): ?>
                <li><span class="ap-perms__icon" aria-hidden="true"><?= ui_icon('check', 18) ?></span><?= Security::escape($permNames[$p] ?? $p) ?></li>
            <?php endforeach; ?>
        </ul>
    <?php else: ?>
        <div class="empty empty--sm"><b>ยังไม่ได้รับสิทธิ์ใด</b><span>ติดต่อผู้ดูแลระบบ</span></div>
    <?php endif; ?>
</section>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
