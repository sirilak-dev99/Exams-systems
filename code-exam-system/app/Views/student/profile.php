<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'โปรไฟล์ของฉัน';
$pageTitle   = 'โปรไฟล์ของฉัน';
$pageScripts = ['/js/student.js', '/js/pages/student-profile.js', '/js/change-password.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อมูลผู้ใช้ ----------
$user      = $user ?? $authUser ?? [];
$profileFacts = [
    ['tag', 'รหัสนิสิต', (string)($user['student_code'] ?? '')],
    ['inbox', 'อีเมล', (string)($user['email'] ?? '')],
];
?>
<div class="sr-page pf">
    <?php require dirname(__DIR__) . '/includes/profile-head.php'; ?>

    <div class="sp-grid">
        <?php /* ---------- ข้อมูลการศึกษา ---------- */ ?>
        <section class="home-sec pf-card" aria-labelledby="spEduTitle">
            <div class="home-sec__head"><h2 id="spEduTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('school', 18) ?></span>ข้อมูลการศึกษา</h2></div>
            <div class="pf-card__grow" id="spEdu" aria-live="polite"></div>
            <p class="pf-card__note">ข้อมูลไม่ถูกต้อง ติดต่องานทะเบียนของคณะ</p>
        </section>

        <?php require dirname(__DIR__) . '/includes/profile-security.php'; ?>
    </div>

    <?php /* ---------- ความคืบหน้าตามแผนการเรียน ---------- */ ?>
    <section class="home-sec pf-card" id="progress" aria-labelledby="spProgTitle">
        <div class="home-sec__head"><h2 id="spProgTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('chart', 18) ?></span>ความคืบหน้าตามแผนการเรียน</h2></div>
        <div class="pf-card__grow" id="spProg" aria-live="polite"></div>
        <p class="pf-card__note">ผ่าน/ไม่ผ่านคิดจากคะแนนสอบในระบบคลังข้อสอบของคณะ ใช้ติดตามเท่านั้น ไม่ใช่เกรดทางการ · ผลทางการดูที่ระบบทะเบียนของมหาวิทยาลัย</p>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
