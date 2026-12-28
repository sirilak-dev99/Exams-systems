<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle = 'โปรไฟล์ของฉัน';
$pageTitle  = 'โปรไฟล์ของฉัน';
$pageScripts = ['/js/change-password.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อมูลผู้ใช้ ----------
$user      = $authUser ?? Security::currentUser() ?? [];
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
$profileFacts = [
    ['inbox', 'อีเมล', (string)($user['email'] ?? '')],
];
?>
<div class="sr-page pf">
    <?php require dirname(__DIR__) . '/includes/profile-head.php'; ?>

    <div class="sp-grid">
        <?php /* ---------- สิทธิ์ ---------- */ ?>
        <section class="home-sec pf-card" aria-labelledby="apPermTitle">
            <div class="home-sec__head"><h2 id="apPermTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('shield', 18) ?></span>สิ่งที่บัญชีนี้ทำได้</h2></div>
            <div class="pf-card__grow">
                <?php if ($perms): ?>
                    <ul class="pf-perms">
                        <?php foreach ($perms as $p): ?>
                            <li><span class="pf-perms__icon" aria-hidden="true"><?= ui_icon('check', 16) ?></span><?= Security::escape($permNames[$p] ?? $p) ?></li>
                        <?php endforeach; ?>
                        <?php foreach ($roleAbilities as $a): ?>
                            <li><span class="pf-perms__icon" aria-hidden="true"><?= ui_icon('check', 16) ?></span><?= Security::escape($a) ?></li>
                        <?php endforeach; ?>
                    </ul>
                <?php else: ?>
                    <div class="empty empty--sm"><b>ยังไม่ได้รับสิทธิ์ใด</b><span>ติดต่อผู้ดูแลระบบ</span></div>
                <?php endif; ?>
            </div>
            <?php if ($canUsers): ?>
                <p class="pf-card__note">แก้ชื่อ อีเมล หรือบทบาทได้ที่เมนู <a href="<?= Security::escape($appUrl) ?>/admin/users">ผู้ใช้และสิทธิ์</a></p>
            <?php else: ?>
                <p class="pf-card__note">ต้องการแก้ชื่อ อีเมล หรือสิทธิ์ ติดต่อผู้ดูแลระบบ</p>
            <?php endif; ?>
        </section>

        <?php require dirname(__DIR__) . '/includes/profile-security.php'; ?>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
