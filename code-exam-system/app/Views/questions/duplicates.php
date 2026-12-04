<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คลังข้อสอบ';
$pageTitle   = 'ตรวจข้อสอบซ้ำ';
$pageScripts = ['/js/pages/question-duplicates.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="qd" id="dupPage">
    <nav class="qf-trail" aria-label="ตำแหน่ง">
        <a href="<?= Security::escape($appUrl) ?>/questions">← คลังข้อสอบ</a> › ตรวจข้อสอบซ้ำ
    </nav>

    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-label="ตรวจข้อสอบซ้ำ">
        <span class="dash-hero__icon"><?= ui_icon('copy', 64) ?></span>
        <div class="greet__text">
            <h1>ตรวจข้อสอบซ้ำ</h1>
            <p>หาข้อสอบที่โจทย์เหมือนหรือคล้ายกันในวิชาเดียวกัน · เทียบจากข้อความโจทย์</p>
        </div>
    </section>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qd-tools" aria-label="ตัวเลือกการตรวจ">
        <label class="field">
            <span class="field__label">รายวิชา</span>
            <select class="select" id="qdCourse"><option value="">ทุกวิชาที่สอน</option></select>
        </label>
        <label class="field">
            <span class="field__label">ความคล้ายตั้งแต่ <b id="qdLevelText">85%</b></span>
            <input type="range" id="qdLevel" min="60" max="100" step="5" value="85">
        </label>
        <label class="check"><input type="checkbox" id="qdArchived"> รวมข้อที่เก็บถาวร</label>
    </section>

    <?php /* ---------- ผลการตรวจ ---------- */ ?>
    <section class="card" aria-labelledby="qdTitle">
        <div class="dash-card__head">
            <h2 id="qdTitle">ผลการตรวจ</h2>
            <span class="muted" id="qdSum" aria-live="polite">กำลังโหลด…</span>
        </div>
        <div id="qdList" class="qd-list"></div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
