<?php
// ---------- สรุปผู้ใช้ตามบทบาท: [id, ชื่อ, ไอคอน] ----------
$userKpis = [
    ['usAll', 'ผู้ใช้ทั้งหมด', 'users'],
    ['usTeacher', 'อาจารย์ผู้สอน', 'user'],
    ['usStudent', 'นิสิต', 'school'],
    ['usStaff', 'ผู้ดูแลและเจ้าหน้าที่', 'shield'],
    ['usOff', 'ปิดใช้งาน', 'lock'],
];
?>
<ul class="home-kpis cat-kpis au-kpis au-kpis--users" id="userSummary" aria-label="สรุปผู้ใช้ตามบทบาท">
    <?php foreach ($userKpis as [$key, $label, $icon]): ?>
        <li class="cat-kpi">
            <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
            <span class="home-kpi__text"><b id="<?= Security::escape($key) ?>">—</b><span><?= Security::escape($label) ?></span></span>
        </li>
    <?php endforeach; ?>
</ul>
