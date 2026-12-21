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
<?php $banner = Security::hasPermission('program.manage')
    ? ['id' => 'catTitle', 'icon' => 'school', 'title' => 'หลักสูตรและรายวิชา', 'text' => 'ทุกหลักสูตรของคณะ · เปิดภาคการศึกษา จัดรายวิชา กลุ่มเรียน และผู้สอน']
    : ['id' => 'catTitle', 'icon' => 'book', 'title' => 'จัดการรายวิชา', 'text' => 'ภาคการศึกษา และรายวิชาที่เปิดสอนในแต่ละภาค'];
$banner['actions'] = $catalogActions ?? '';
require __DIR__ . '/page-banner.php';
unset($catalogActions); ?>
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
