<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'โปรไฟล์ของฉัน';
$pageTitle   = 'โปรไฟล์ของฉัน';
$pageScripts = ['/js/student.js', '/js/pages/student-profile.js', '/js/change-password.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อมูลผู้ใช้ ----------
$user      = $user ?? $authUser ?? [];
$roleNames = ['student' => 'นิสิต', 'teacher' => 'อาจารย์ผู้สอน', 'academic_staff' => 'เจ้าหน้าที่วิชาการ', 'admin' => 'ผู้ดูแลระบบ'];
$roles     = array_values(array_unique(array_map(static fn ($r) => $roleNames[$r] ?? $r, (array)($user['roles'] ?? []))));
$idleMinutes = class_exists('SystemSettingModel') ? SystemSettingModel::getInt('idle_timeout_min', intdiv(Security::IDLE_TIMEOUT_SECONDS, 60)) : intdiv(Security::IDLE_TIMEOUT_SECONDS, 60);
?>
<div class="sr-page">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <?php $banner = [
        'id' => 'spTitle',
        'icon' => 'user',
        'title' => 'โปรไฟล์ของฉัน',
        'text' => 'ข้อมูลบัญชีที่ใช้เข้าสู่ระบบ ข้อมูลการศึกษา และการเปลี่ยนรหัสผ่าน',
    ]; require dirname(__DIR__) . '/includes/page-banner.php'; ?>

    <?php /* ---------- บัญชี ---------- */ ?>
    <section class="card sp-id" aria-label="ข้อมูลบัญชี">
        <span class="sp-id__avatar" data-my-avatar aria-hidden="true"><?= ui_icon('user', 48) ?></span>
        <div class="sp-id__text">
            <h2><?= Security::escape((string)($user['display_name'] ?? '')) ?></h2>
            <div class="sp-id__roles">
                <?php foreach ($roles as $r): ?><span class="sp-role"><?= Security::escape($r) ?></span><?php endforeach; ?>
            </div>
            <dl class="sp-id__facts">
                <div><dt><?= ui_icon('tag', 18) ?> รหัสนิสิต</dt><dd class="code"><?= Security::escape((string)($user['student_code'] ?? '—')) ?></dd></div>
                <div><dt><?= ui_icon('inbox', 18) ?> อีเมล</dt><dd><?= Security::escape((string)($user['email'] ?? '—')) ?></dd></div>
            </dl>
            <p class="avatar-note"><?= ui_icon('user', 16) ?> รูปโปรไฟล์ดึงจากระบบทะเบียนของมหาวิทยาลัย</p>
        </div>
    </section>

    <div class="sp-grid">
        <?php /* ---------- ข้อมูลการศึกษา ---------- */ ?>
        <section class="card card--flush sp-card" aria-labelledby="spEduTitle">
            <div class="card__head ex-head"><h2 id="spEduTitle"><?= ui_icon('school', 22) ?> ข้อมูลการศึกษา</h2></div>
            <div class="sp-card__body" id="spEdu" aria-live="polite"></div>
            <p class="sp-card__note">ข้อมูลไม่ถูกต้อง ติดต่องานทะเบียนของคณะ</p>
        </section>

        <?php /* ---------- ความปลอดภัย ---------- */ ?>
        <section class="card card--flush sp-card" id="security" aria-labelledby="spSecTitle">
            <div class="card__head ex-head"><h2 id="spSecTitle"><?= ui_icon('lock', 22) ?> เปลี่ยนรหัสผ่าน</h2></div>
            <div class="sp-card__body">
                <?php require dirname(__DIR__) . '/includes/change-password.php'; ?>
            </div>
            <p class="sp-card__note">ระบบออกจากระบบให้อัตโนมัติเมื่อไม่ได้ใช้งาน <?= (int)$idleMinutes ?> นาที · ลืมรหัสผ่านปัจจุบัน ให้ออกจากระบบแล้วกด "ลืมรหัสผ่าน?" ที่หน้าเข้าสู่ระบบ</p>
        </section>
    </div>

    <?php /* ---------- ความคืบหน้าตามแผนการเรียน ---------- */ ?>
    <section class="card card--flush sp-card" id="progress" aria-labelledby="spProgTitle">
        <div class="card__head ex-head"><h2 id="spProgTitle"><?= ui_icon('chart', 22) ?> ความคืบหน้าตามแผนการเรียน</h2></div>
        <div class="sp-card__body" id="spProg" aria-live="polite"></div>
        <p class="sp-card__note">ผ่าน/ไม่ผ่านคิดจากคะแนนสอบในระบบคลังข้อสอบของคณะ ใช้ติดตามเท่านั้น ไม่ใช่เกรดทางการ · ผลทางการดูที่ระบบทะเบียนของมหาวิทยาลัย</p>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
