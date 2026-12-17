<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'โปรไฟล์ของฉัน';
$pageTitle   = 'โปรไฟล์ของฉัน';
$pageScripts = ['/js/student.js', '/js/pages/student-profile.js', '/js/change-password.js', '/js/avatar-upload.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อมูลผู้ใช้ ----------
$user      = $user ?? $authUser ?? [];
$roleNames = ['student' => 'นิสิต', 'teacher' => 'อาจารย์ผู้สอน', 'academic_staff' => 'เจ้าหน้าที่วิชาการ', 'admin' => 'ผู้ดูแลระบบ'];
$roles     = array_map(static fn ($r) => $roleNames[$r] ?? $r, (array)($user['roles'] ?? []));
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
        </div>
        <div class="avatar-edit sp-id__photo">
            <input type="file" id="avatarFile" accept="image/jpeg,image/png,image/webp" class="sr-only" tabindex="-1" aria-hidden="true">
            <button type="button" class="btn btn--secondary btn--sm" id="avatarPick" aria-describedby="avatarHint"><?= ui_icon('upload', 18) ?><span>เปลี่ยนรูปโปรไฟล์</span></button>
            <span class="field__hint" id="avatarHint">JPG, PNG หรือ WebP ไม่เกิน 2 MB</span>
            <span class="field__error" id="avatarError" role="alert" hidden></span>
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
            <p class="sp-card__note">ลืมรหัสผ่านปัจจุบัน ให้ออกจากระบบแล้วกด "ลืมรหัสผ่าน?" ที่หน้าเข้าสู่ระบบ</p>
        </section>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
