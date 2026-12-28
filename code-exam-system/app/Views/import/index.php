<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle = 'นำเข้าข้อมูล';
require dirname(__DIR__) . '/includes/header.php';

// ---------- ประเภทข้อมูล: [path, ไอคอน, ชื่อ, รายละเอียด, ไฟล์ที่รับ, ปุ่ม] ----------
$imports = [];
if (Security::hasPermission('question.manage')) {
    $imports[] = ['/import/questions', 'bank', 'ข้อสอบ', 'เพิ่มข้อสอบเข้าคลังของวิชาที่สอนพร้อมกันหลายข้อ', 'Word (.docx) · Excel · CSV', 'นำเข้าข้อสอบ'];
}
if (array_intersect(['admin', 'academic_staff'], (array)($authUser['roles'] ?? []))) {
    $imports[] = ['/import/students', 'users', 'รายชื่อนิสิต', 'สร้างบัญชีนิสิตและลงทะเบียนหลักสูตรพร้อมกันหลายคน', 'Excel · CSV', 'นำเข้านิสิต'];
    if (Security::hasPermission('course.manage')) {
        $imports[] = ['/import/courses', 'book', 'รายวิชา', 'เพิ่มรายวิชาและผูกเข้าแผนการเรียนของหลักสูตร', 'Excel · CSV', 'นำเข้ารายวิชา'];
    }
}
$steps = ['เลือกไฟล์', 'ตรวจและแก้ไข', 'ยืนยันนำเข้า'];
?>
<div class="im-hub">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="home-head nw-head cat-head" aria-labelledby="imTitle">
        <div class="home-head__text">
            <h1 id="imTitle">นำเข้าข้อมูล</h1>
            <p class="home-head__date"><?= ui_icon('upload', 18) ?><span>เลือกประเภทข้อมูลที่จะนำเข้า · ตรวจและแก้ไขได้ก่อนบันทึกทุกครั้ง</span></p>
        </div>
    </section>

    <?php /* ---------- ประเภท ---------- */ ?>
    <ul class="im-hub__list">
        <?php foreach ($imports as [$href, $icon, $title, $desc, $files, $action]): ?>
            <li class="home-sec im-card">
                <div class="home-sec__head"><h2><span class="home-sec__icon" aria-hidden="true"><?= ui_icon($icon, 18) ?></span><?= Security::escape($title) ?></h2></div>
                <div class="home-sec__body im-card__body">
                    <p><?= Security::escape($desc) ?></p>
                    <dl><dt>ไฟล์ที่รับ</dt><dd><?= Security::escape($files) ?></dd></dl>
                    <ol aria-label="ขั้นตอน">
                        <?php foreach ($steps as $step): ?><li><?= Security::escape($step) ?></li><?php endforeach; ?>
                    </ol>
                    <a class="btn btn--primary" href="<?= Security::escape($appUrl . $href) ?>"><?= ui_icon('upload', 18) ?> <?= Security::escape($action) ?></a>
                </div>
            </li>
        <?php endforeach; ?>
    </ul>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
