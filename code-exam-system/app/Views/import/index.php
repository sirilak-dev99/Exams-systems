<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle = 'นำเข้าข้อมูล';
require dirname(__DIR__) . '/includes/header.php';

// ---------- ประเภทข้อมูล ----------
$roles   = (array)($authUser['roles'] ?? []);
$isStaff     = (bool)array_intersect(['admin', 'academic_staff'], $roles);
$canQuestion = Security::hasPermission('question.manage');
$imports     = [
    ['/import/courses',  'book',  'รายวิชา',     'ไฟล์ Excel · รหัสวิชา ชื่อวิชา และกลุ่มวิชา', $isStaff, 'เฉพาะผู้ดูแลระบบและเจ้าหน้าที่วิชาการ'],
    ['/import/students', 'users', 'รายชื่อนิสิต', 'ไฟล์ Excel · รหัสนิสิต ชื่อ อีเมล และหลักสูตร', Security::hasPermission('user.manage'), 'เฉพาะผู้ดูแลระบบ'],
];
if ($canQuestion) {
    array_unshift($imports, ['/import/questions', 'bank', 'ข้อสอบ', 'ไฟล์ Word หรือ Excel · ตรวจก่อนบันทึกเข้าคลัง', true, '']);
}
?>
<?php /* ---------- หัวข้อ ---------- */ ?>
<section class="greet hub-hero" aria-labelledby="imTitle">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="dash-hero__icon" aria-hidden="true"><?= ui_icon('upload', 64) ?></span>
    <div class="greet__text">
        <h1 id="imTitle">นำเข้าข้อมูล</h1>
        <p><?= $canQuestion ? 'เลือกประเภทข้อมูลที่จะนำเข้า ข้อสอบรับไฟล์ Word หรือ Excel ส่วนรายวิชาและรายชื่อนิสิตใช้ไฟล์ Excel' : 'เลือกประเภทข้อมูลที่จะนำเข้าจากไฟล์ Excel' ?></p>
    </div>
</section>

<?php /* ---------- ประเภท ---------- */ ?>
<div class="tiles">
    <?php foreach ($imports as [$href, $icon, $title, $desc, $allowed, $offText]): ?>
        <?php if ($allowed): ?>
            <a class="tile" href="<?= Security::escape($appUrl . $href) ?>">
                <span class="tile__icon" aria-hidden="true"><?= ui_icon($icon, 26) ?></span>
                <span class="tile__text"><b><?= Security::escape($title) ?></b><span><?= Security::escape($desc) ?></span></span>
            </a>
        <?php else: ?>
            <span class="tile tile--off" aria-disabled="true" title="<?= Security::escape($offText) ?>">
                <span class="tile__icon" aria-hidden="true"><?= ui_icon($icon, 26) ?></span>
                <span class="tile__text"><b><?= Security::escape($title) ?></b><span><?= Security::escape($offText) ?></span></span>
            </span>
        <?php endif; ?>
    <?php endforeach; ?>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
