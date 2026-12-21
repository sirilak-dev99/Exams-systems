<?php
// ---------- แบนเนอร์และการ์ดสรุปของหน้าหลักสูตรและรายวิชา: icon, eyebrow, title, sub, stats [[ค่า, ชื่อ, id, ไอคอน, คำอธิบาย]], add [id, ชื่อ, แอตทริบิวต์] ----------
$hero = array_merge(['icon' => 'calendar', 'eyebrow' => '', 'title' => '', 'sub' => '', 'stats' => [], 'add' => null], $hero ?? []);
$catalogActions = $hero['add']
    ? '<button class="btn btn--primary" type="button" id="' . Security::escape($hero['add'][0]) . '"' . (!empty($hero['add'][2]) ? ' ' . Security::escape($hero['add'][2]) : '') . '>' . Security::escape($hero['add'][1]) . '</button>'
    : '';
$catalogPart = 'head';
require __DIR__ . '/catalog-tabs.php';
$tones = ['sky', 'sun'];
?>
<ul class="cs-tiles" aria-label="สรุป">
    <li class="cs-tile cs-tile--blue">
        <span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon($hero['icon'], 18) ?></span><span class="cs-tile__label"><?= Security::escape($hero['eyebrow']) ?></span></span>
        <b id="catHeroTitle"><?= Security::escape($hero['title']) ?></b>
        <span class="cs-tile__sub" id="catHeroSub"><?= Security::escape($hero['sub']) ?></span>
    </li>
    <?php foreach ($hero['stats'] as $i => $s): ?>
        <li class="cs-tile cs-tile--<?= $tones[$i % 2] ?>">
            <span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon($s[3] ?? 'check', 18) ?></span><span class="cs-tile__label"><?= Security::escape((string)$s[1]) ?></span></span>
            <b<?= !empty($s[2]) ? ' id="' . Security::escape($s[2]) . '"' : '' ?>><?= Security::escape((string)$s[0]) ?></b>
            <?php if (!empty($s[4])): ?><span class="cs-tile__sub"><?= Security::escape((string)$s[4]) ?></span><?php endif; ?>
        </li>
    <?php endforeach; ?>
</ul>
<?php unset($hero, $tones); ?>
