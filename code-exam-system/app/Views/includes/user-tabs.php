<?php
// ---------- แท็บผู้ใช้และสิทธิ์: [คีย์, ชื่อ, ไอคอน, ลิงก์] ----------
$userTabs = [
    ['', 'ทั้งหมด', 'users', '/admin/users'],
    ['teacher', 'อาจารย์', 'user', '/admin/users?role=teacher'],
    ['academic_staff', 'นักวิชาการ', 'user', '/admin/users?role=academic_staff'],
    ['student', 'นิสิต', 'school', '/admin/users?role=student'],
    ['admin', 'ผู้ดูแลระบบ', 'shield', '/admin/users?role=admin'],
    ['roles', 'บทบาทและสิทธิ์', 'lock', '/admin/roles'],
];
?>
<nav class="cv-tabbar cat-tabbar cat-tabbar--formal" aria-label="ผู้ใช้และสิทธิ์">
    <div class="cv-tabs cat-tabs">
        <?php foreach ($userTabs as [$key, $label, $icon, $path]): ?>
            <a href="<?= Security::escape($appUrl . $path) ?>"<?= $key === $userTab ? ' aria-current="page"' : '' ?>><?= ui_icon($icon, 18) ?><span><?= Security::escape($label) ?></span></a>
        <?php endforeach; ?>
    </div>
</nav>
