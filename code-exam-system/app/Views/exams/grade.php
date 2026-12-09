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
    <section class="ed-panel gw-head">
        <span class="gw-head__icon" aria-hidden="true"><?= ui_icon('pencil', 22) ?></span>
        <div class="gw-head__text">
            <h1 id="gwTitle">ตรวจข้อเขียน</h1>
            <p class="muted" id="gwMeta"><span id="gwKind"></span>ดูได้ทุกคำตอบ · แก้คะแนนได้เฉพาะงานที่มอบหมายให้คุณ · ระบบซ่อนชื่อนิสิตระหว่างตรวจ</p>
        </div>
        <div class="gw-head__prog" id="gwProg" hidden>
            <span class="gw-head__count"><b id="gwDone">0</b> / <span id="gwAll">0</span> คำตอบ</span>
            <span class="gq-bar" role="progressbar" aria-label="ความคืบหน้าการตรวจ" aria-valuemin="0" aria-valuemax="100" id="gwBarBox"><span id="gwBar" style="width:0"></span></span>
        </div>
    </section>

    <?php require dirname(__DIR__) . '/includes/grading-panel.php'; ?>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
