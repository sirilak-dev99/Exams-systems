<?php
// ---------- แท็บ: [path, ชื่อ, ไอคอน, สิทธิ์] ----------
$catalogTabs = [
    ['/programs',         'หลักสูตร',       'school',   Security::hasPermission('program.manage')],
    ['/course-groups',    'กลุ่มวิชา',       'folder',   Security::hasPermission('course.manage')],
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
<div class="page-head">
    <div class="page-head__text">
        <?php if (Security::hasPermission('program.manage')): ?>
            <h1>หลักสูตรและรายวิชา</h1>
            <p>ทุกหลักสูตรของคณะ · เปิดภาคการศึกษา จัดรายวิชา กลุ่มเรียน และผู้สอน</p>
        <?php else: ?>
            <h1>จัดการรายวิชา</h1>
            <p>ภาคการศึกษา และรายวิชาที่เปิดสอนในแต่ละภาค</p>
        <?php endif; ?>
    </div>
</div>
<?php endif; ?>

<?php if ($catalogPart !== 'head'): ?>
<?php /* ---------- แท็บ ---------- */ ?>
<nav class="cv-tabbar cat-tabbar<?= Security::hasPermission('program.manage') ? ' cat-tabbar--formal' : '' ?>" aria-label="หลักสูตรและรายวิชา">
    <div class="cv-tabs cat-tabs">
        <?php foreach ($catalogTabs as [$href, $label, $icon, $can]): ?>
            <?php if (!$can) { continue; } ?>
            <a href="<?= Security::escape($appUrl . $href . ($href === '/courses' ? '?catalog=1' : '')) ?>"<?= $catalogOn === $href ? ' aria-current="page"' : '' ?>><?= ui_icon($icon, 18) ?><span><?= Security::escape($label) ?></span></a>
        <?php endforeach; ?>
    </div>
</nav>
<?php endif; ?>
<?php $catalogPart = 'all'; ?>
