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
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero stu-hero" aria-labelledby="spTitle">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('user', 34) ?></span>
    <div class="greet__text">
        <h1 id="spTitle">โปรไฟล์ของฉัน</h1>
        <p>ข้อมูลบัญชีที่ใช้เข้าสู่ระบบ และข้อมูลการศึกษา</p>
    </div>
</section>

<?php /* ---------- บัญชี ---------- */ ?>
<section class="card profile-card">
    <div class="profile-card__head">
        <span class="profile-card__avatar" data-my-avatar aria-hidden="true"><?= ui_icon('user', 40) ?></span>
        <div>
            <h2><?= Security::escape((string)($user['display_name'] ?? '')) ?></h2>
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
        <dt>รหัสนิสิต</dt>
        <dd class="code"><?= Security::escape((string)($user['student_code'] ?? '—')) ?></dd>
        <dt>อีเมล</dt>
        <dd><?= Security::escape((string)($user['email'] ?? '—')) ?></dd>
        <dt>บทบาท</dt>
        <dd><?= Security::escape($roles ? implode(', ', $roles) : '—') ?></dd>
    </dl>
</section>

<?php /* ---------- ข้อมูลการศึกษา ---------- */ ?>
<section class="card">
    <div class="card__head"><h2>ข้อมูลการศึกษา</h2></div>
    <div id="spEdu" aria-live="polite"></div>
</section>

<?php /* ---------- ความปลอดภัย ---------- */ ?>
<section class="card" id="security" aria-labelledby="spSecTitle">
    <div class="card__head"><h2 id="spSecTitle">เปลี่ยนรหัสผ่าน</h2></div>
    <?php require dirname(__DIR__) . '/includes/change-password.php'; ?>
    <p class="qf-hint">ลืมรหัสผ่านปัจจุบัน ให้ออกจากระบบแล้วกด "ลืมรหัสผ่าน?" ที่หน้าเข้าสู่ระบบ</p>
</section>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
