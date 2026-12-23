<?php
// ---------- แท็บ: [path, ชื่อ, ไอคอน, สิทธิ์] ----------
$catalogTabs = [
    ['/programs',         'หลักสูตร',       'school',   Security::hasPermission('program.manage')],
    ['/courses',          'รายวิชา',        'book',     Security::hasPermission('course.view')],
    ['/academic-terms',   'ภาคการศึกษา',    'calendar', Security::hasPermission('course.view')],
    ['/course-offerings', 'เปิดสอนรายวิชา', 'layers',   Security::hasPermission('course.view') && !Security::hasPermission('program.manage')],
];
$catalogTab  = $catalogTab ?? '';
$catalogPart = $catalogPart ?? 'all';
$catalogOn   = $catalogTab;
foreach ($catalogTabs as [$href, , , $can]) {
    if ($href === $catalogTab && !$can) {
        $catalogOn = '/programs';
    }
}
?>
<?php if ($catalogPart !== 'tabs'): ?>
<?php /* ---------- หัวข้อ ---------- */ ?>
<?php $catalogAll = Security::hasPermission('program.manage'); ?>
<section class="home-head nw-head cat-head" aria-labelledby="catTitle">
    <div class="nw-head__top">
        <div class="home-head__text">
            <h1 id="catTitle"><?= $catalogAll ? 'หลักสูตรและรายวิชา' : 'รายวิชา' ?></h1>
            <p class="home-head__date"><?= ui_icon($catalogAll ? 'school' : 'book', 18) ?><span><?= $catalogAll ? 'จัดหลักสูตร รายวิชา ภาคการศึกษา กลุ่มเรียน และผู้สอนของคณะ' : 'ภาคการศึกษา และรายวิชาที่เปิดสอนในแต่ละภาค' ?></span></p>
        </div>
        <?php if (!empty($catalogActions)): ?><div class="qbk-actions"><?= $catalogActions ?></div><?php endif; ?>
    </div>
    <?= $catalogStats ?? '' ?>
</section>
<?php unset($catalogActions, $catalogStats, $catalogAll); ?>
<?php endif; ?>

<?php if ($catalogPart !== 'head'): ?>
<?php /* ---------- แท็บ ---------- */ ?>
<nav class="cv-tabbar cat-tabbar cat-tabbar--formal" aria-label="หลักสูตรและรายวิชา">
    <div class="cv-tabs cat-tabs">
        <?php foreach ($catalogTabs as [$href, $label, $icon, $can]): ?>
            <?php if (!$can) { continue; } ?>
            <a href="<?= Security::escape($appUrl . $href . ($href === '/courses' ? '?catalog=1' : '')) ?>"<?= $catalogOn === $href ? ' aria-current="page"' : '' ?>><?= ui_icon($icon, 18) ?><span><?= Security::escape($label) ?></span></a>
        <?php endforeach; ?>
    </div>
</nav>
<?php endif; ?>
<?php $catalogPart = 'all'; ?>
