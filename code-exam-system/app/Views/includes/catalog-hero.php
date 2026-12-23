<?php
// ---------- แบนเนอร์และตัวเลขสรุปของหน้าหลักสูตรและรายวิชา: icon, eyebrow, title, stats [[ค่า, ชื่อ, id, ไอคอน]], add [id, ชื่อ, แอตทริบิวต์] ----------
$hero = array_merge(['icon' => 'calendar', 'eyebrow' => '', 'title' => '', 'stats' => [], 'add' => null], $hero ?? []);
$catalogActions = $hero['add']
    ? '<button class="btn slc-head__btn" type="button" id="' . Security::escape($hero['add'][0]) . '"' . (!empty($hero['add'][2]) ? ' ' . Security::escape($hero['add'][2]) : '') . '>' . Security::escape($hero['add'][1]) . '</button>'
    : '';
ob_start();
?>
<ul class="home-kpis cat-kpis" aria-label="สรุป">
    <?php foreach (array_merge([[$hero['title'], $hero['eyebrow'], 'catHeroTitle', $hero['icon']]], $hero['stats']) as $s): ?>
        <li class="cat-kpi">
            <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($s[3] ?? 'check', 20) ?></span>
            <span class="home-kpi__text"><b<?= !empty($s[2]) ? ' id="' . Security::escape($s[2]) . '"' : '' ?>><?= Security::escape((string)$s[0]) ?></b><span><?= Security::escape((string)$s[1]) ?></span></span>
        </li>
    <?php endforeach; ?>
</ul>
<?php
$catalogStats = ob_get_clean();
$catalogPart  = 'head';
require __DIR__ . '/catalog-tabs.php';
unset($hero);
?>
