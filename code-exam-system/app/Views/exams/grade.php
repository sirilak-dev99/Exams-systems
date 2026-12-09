<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'งานตรวจของฉัน';
$pageTitle   = 'ตรวจข้อเขียน';
$pageScripts = ['/js/pages/exam-grading.js'];
require dirname(__DIR__) . '/includes/header.php';

$examId = (int)($_GET['exam'] ?? 0);
?>
<div class="cv gw" id="gradeWork" data-exam="<?= $examId ?>" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>">
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/exams?view=grading">← งานตรวจของฉัน</a> › <span id="gwCrumb">ตรวจข้อเขียน</span></nav>

    <?php /* ---------- หัวหน้า ---------- */ ?>
    <section class="ed-panel cv-hero">
        <div class="ed-hero__text">
            <h1 id="gwTitle">ตรวจข้อเขียน</h1>
            <p class="muted" id="gwMeta">แสดงเฉพาะคำตอบที่มอบหมายให้คุณ · ระบบซ่อนชื่อนิสิตระหว่างตรวจ</p>
        </div>
    </section>

    <?php require dirname(__DIR__) . '/includes/grading-panel.php'; ?>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
