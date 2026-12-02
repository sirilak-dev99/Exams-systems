<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'โปรไฟล์';
$pageScripts = ['/js/student.js', '/js/pages/student-profile.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อมูลผู้ใช้ ----------
$user      = $user ?? $authUser ?? [];
$roleNames = ['student' => 'นิสิต', 'teacher' => 'อาจารย์ผู้สอน', 'instructor' => 'อาจารย์ผู้สอน', 'academic_staff' => 'เจ้าหน้าที่ฝ่ายวิชาการ', 'admin' => 'ผู้ดูแลระบบ'];
$roles     = array_map(static fn ($r) => $roleNames[$r] ?? $r, (array)($user['roles'] ?? []));
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero stu-hero" aria-labelledby="spTitle">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('user', 34) ?></span>
    <div class="greet__text">
        <h1 id="spTitle">โปรไฟล์</h1>
        <p>ข้อมูลบัญชีที่ใช้เข้าสู่ระบบ และข้อมูลการศึกษา</p>
    </div>
</section>

<?php /* ---------- บัญชี ---------- */ ?>
<section class="card profile-card">
    <div class="profile-card__head">
        <span class="profile-card__avatar" aria-hidden="true"><?= ui_icon('user', 40) ?></span>
        <div>
            <h2><?= Security::escape((string)($user['display_name'] ?? '')) ?></h2>
            <p class="muted"><?= Security::escape(implode(' · ', $roles)) ?></p>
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
<section class="card" id="spEdu" v-cloak>
    <div class="card__head"><h2>ข้อมูลการศึกษา</h2></div>
    <div aria-live="polite">
        <state-loading v-if="state === 'loading'" rows="2"></state-loading>
        <state-error v-else-if="state === 'error'" :error="error" @retry="load"></state-error>
        <state-empty v-else-if="!edu" small icon="school" title="ยังไม่มีข้อมูลการศึกษา" text="หากข้อมูลหลักสูตรหรือชั้นปีไม่ถูกต้อง ติดต่องานทะเบียนของคณะ"></state-empty>
        <dl v-else class="info-list">
            <dt>หลักสูตร</dt>
            <dd>{{ program }}</dd>
            <dt>ชั้นปี</dt>
            <dd>{{ edu.current_year_level ? 'ปี ' + edu.current_year_level : '—' }}</dd>
            <dt>ปีที่เข้าศึกษา</dt>
            <dd>{{ edu.admission_year || '—' }}</dd>
            <dt>สถานะ</dt>
            <dd><span class="stu-pill" :class="'stu-pill--' + statusTone">{{ statusLabels[edu.status] || edu.status || '—' }}</span></dd>
        </dl>
    </div>
</section>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
