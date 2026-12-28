<?php
// ---------- แบนเนอร์โปรไฟล์: ใช้ $user และ $profileFacts [ไอคอน, ชื่อ, ค่า] ----------
$roleNames = ['student' => 'นิสิต', 'teacher' => 'อาจารย์ผู้สอน', 'academic_staff' => 'เจ้าหน้าที่วิชาการ', 'admin' => 'ผู้ดูแลระบบ'];
$roles     = array_values(array_unique(array_map(static fn ($r) => $roleNames[$r] ?? $r, (array)($user['roles'] ?? []))));
?>
<section class="home-head nw-head cat-head pf-head" aria-labelledby="pfTitle">
    <span class="sp-id__avatar pf-head__avatar" data-my-avatar aria-hidden="true"><?= ui_icon('user', 48) ?></span>
    <div class="home-head__text">
        <h1 id="pfTitle"><span class="sr-only">โปรไฟล์ของฉัน: </span><?= Security::escape((string)($user['display_name'] ?? '')) ?></h1>
        <div class="pf-head__roles">
            <?php foreach ($roles as $r): ?><span><?= Security::escape($r) ?></span><?php endforeach; ?>
        </div>
        <dl class="pf-head__facts">
            <?php foreach ($profileFacts as [$icon, $label, $value]): ?>
                <div><dt><?= ui_icon($icon, 18) ?> <?= Security::escape($label) ?></dt><dd><?= Security::escape($value !== '' ? $value : '—') ?></dd></div>
            <?php endforeach; ?>
        </dl>
        <p class="pf-head__note">รูปโปรไฟล์ดึงจากระบบทะเบียนของมหาวิทยาลัย</p>
    </div>
</section>
