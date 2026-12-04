<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle = 'โปรไฟล์ของฉัน';
$pageTitle  = 'โปรไฟล์ของฉัน';
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อมูลผู้ใช้ ----------
$user      = $authUser ?? Security::currentUser() ?? [];
$roleNames = ['student' => 'นิสิต', 'teacher' => 'อาจารย์ผู้สอน', 'instructor' => 'อาจารย์ผู้สอน', 'academic_staff' => 'เจ้าหน้าที่ฝ่ายวิชาการ', 'admin' => 'ผู้ดูแลระบบ'];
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
$idleMinutes = intdiv(Security::IDLE_TIMEOUT_SECONDS, 60);
$name        = (string)($user['display_name'] ?? '');
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero stu-hero" aria-labelledby="apTitle">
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
            <span class="profile-card__avatar" aria-hidden="true"><?= ui_icon('user', 40) ?></span>
            <div>
                <h2 id="apName"><?= Security::escape($name) ?></h2>
                <p class="muted"><?= Security::escape(implode(' · ', $roles)) ?></p>
            </div>
        </div>
        <dl class="info-list">
            <dt>อีเมล</dt>
            <dd><?= Security::escape((string)($user['email'] ?? '—')) ?></dd>
            <dt>บทบาท</dt>
            <dd><?= Security::escape($roles ? implode(', ', $roles) : '—') ?></dd>
            <dt>รหัสผู้ใช้</dt>
            <dd class="code"><?= Security::escape((string)($user['id_users'] ?? '—')) ?></dd>
        </dl>
        <p class="qf-hint">ต้องการแก้ชื่อหรืออีเมล ติดต่อผู้ดูแลระบบ</p>
    </section>

    <?php /* ---------- ความปลอดภัย ---------- */ ?>
    <section class="card" id="security" aria-labelledby="apSecTitle">
        <div class="card__head"><h2 id="apSecTitle">ความปลอดภัยของบัญชี</h2></div>
        <dl class="info-list">
            <dt>ออกจากระบบอัตโนมัติ</dt>
            <dd>เมื่อไม่ได้ใช้งาน <?= $idleMinutes ?> นาที</dd>
            <dt>รหัสผ่าน</dt>
            <dd>ลืมรหัสผ่านให้กด "ลืมรหัสผ่าน" ที่หน้าเข้าสู่ระบบ</dd>
        </dl>
        <?php $pendingApi = 'การเปลี่ยนรหัสผ่านขณะเข้าสู่ระบบอยู่ต้องมี endpoint เปลี่ยนรหัสผ่านของตัวเอง'; require dirname(__DIR__) . '/includes/api-pending.php'; ?>
        <form class="form-stack ap-pass" aria-label="เปลี่ยนรหัสผ่าน" onsubmit="return false">
            <div class="field">
                <label class="field__label" for="apOld">รหัสผ่านปัจจุบัน</label>
                <input class="input" id="apOld" type="password" autocomplete="current-password" disabled>
            </div>
            <div class="field">
                <label class="field__label" for="apNew">รหัสผ่านใหม่</label>
                <input class="input" id="apNew" type="password" autocomplete="new-password" disabled>
            </div>
            <div class="field">
                <label class="field__label" for="apNew2">ยืนยันรหัสผ่านใหม่</label>
                <input class="input" id="apNew2" type="password" autocomplete="new-password" disabled>
            </div>
            <button class="btn btn--primary" type="submit" disabled>เปลี่ยนรหัสผ่าน</button>
        </form>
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
