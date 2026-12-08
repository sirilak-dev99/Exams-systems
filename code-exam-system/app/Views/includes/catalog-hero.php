<?php
// ---------- แถบสรุปของหน้าหลักสูตรและรายวิชา: icon, eyebrow, title, sub, stats [[ค่า, ชื่อ, id]], add [id, ชื่อ, แอตทริบิวต์] ----------
$hero = array_merge(['icon' => 'calendar', 'eyebrow' => '', 'title' => '', 'sub' => '', 'stats' => [], 'add' => null], $hero ?? []);
?>
<section class="at-now cat-hero" aria-labelledby="catHeroTitle">
    <span class="at-now__icon" aria-hidden="true"><?= ui_icon($hero['icon'], 30) ?></span>
    <div class="at-now__main">
        <span class="at-now__eyebrow"><?= Security::escape($hero['eyebrow']) ?></span>
        <h2 id="catHeroTitle"><?= Security::escape($hero['title']) ?></h2>
        <p class="at-now__dates" id="catHeroSub"><?= Security::escape($hero['sub']) ?></p>
    </div>
    <?php if ($hero['stats']): ?>
        <dl class="at-now__progress cat-hero__stats">
            <?php foreach ($hero['stats'] as $s): ?>
                <div><dt><?= Security::escape((string)$s[1]) ?></dt><dd<?= isset($s[2]) ? ' id="' . Security::escape($s[2]) . '"' : '' ?>><?= Security::escape((string)$s[0]) ?></dd></div>
            <?php endforeach; ?>
        </dl>
    <?php endif; ?>
    <?php if ($hero['add']): ?>
        <button class="btn btn--primary at-now__add" type="button" id="<?= Security::escape($hero['add'][0]) ?>"<?= !empty($hero['add'][2]) ? ' ' . Security::escape($hero['add'][2]) : '' ?>><?= Security::escape($hero['add'][1]) ?></button>
    <?php endif; ?>
</section>
<?php unset($hero); ?>
