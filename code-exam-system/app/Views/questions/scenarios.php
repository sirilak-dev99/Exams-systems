<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คลังข้อสอบ';
$pageTitle   = 'จัดการสถานการณ์';
$pageScripts = ['/js/pages/question-scenarios.js'];
require dirname(__DIR__) . '/includes/header.php';

$canManage    = Security::hasPermission('question.manage');
$statusLabels = ['draft' => 'ฉบับร่าง', 'published' => 'เผยแพร่', 'archived' => 'เก็บถาวร'];
?>
<div class="sc" id="scenarioPage">
    <nav class="qf-trail" aria-label="ตำแหน่ง">
        <a href="<?= Security::escape($appUrl) ?>/questions">← คลังข้อสอบ</a> › จัดการสถานการณ์
    </nav>

    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-label="จัดการสถานการณ์">
        <span class="dash-hero__icon"><?= ui_icon('file', 64) ?></span>
        <div class="greet__text">
            <h1>จัดการสถานการณ์</h1>
            <p>โจทย์สถานการณ์ที่ใช้ร่วมกันหลายข้อ · แก้ไขโจทย์ เปลี่ยนสถานะ หรือนำข้อออกจากกลุ่ม</p>
        </div>
        <div class="hub-hero__actions">
            <a class="btn btn--primary" href="<?= Security::escape($appUrl) ?>/questions/create?scenario=new">+ สร้างสถานการณ์พร้อมข้อแรก</a>
        </div>
    </section>

    <?php if (!$canManage): ?>
        <div class="alert alert--danger" role="alert"><b>บัญชีของคุณไม่มีสิทธิ์จัดการข้อสอบ</b></div>
    <?php else: ?>
    <div class="alert alert--danger" id="scError" role="alert" hidden><b></b></div>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters" aria-label="ตัวกรองสถานการณ์">
        <label class="qb-filter" for="scCourse">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('school', 22) ?></span>
            <span class="qb-filter__text"><b>รายวิชา</b><select id="scCourse"><option value="">ทั้งหมด</option></select></span>
        </label>
        <label class="qb-filter" for="scStatus">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('tag', 22) ?></span>
            <span class="qb-filter__text">
                <b>สถานะ</b>
                <select id="scStatus">
                    <option value="">ทั้งหมด</option>
                    <?php foreach ($statusLabels as $value => $text): ?>
                        <option value="<?= $value ?>"><?= Security::escape($text) ?></option>
                    <?php endforeach; ?>
                </select>
            </span>
        </label>
        <label class="qb-search">
            <?= ui_icon('search', 20) ?>
            <span class="sr-only">ค้นหาสถานการณ์</span>
            <input type="search" id="scSearch" placeholder="ค้นหาชื่อหรือโจทย์สถานการณ์" autocomplete="off">
        </label>
    </section>

    <?php /* ---------- รายการ ---------- */ ?>
    <p class="muted sc-count" id="scCount" aria-live="polite">กำลังโหลด…</p>
    <div class="sc-list" id="scList"></div>
    <?php endif; ?>
</div>

<?php /* ---------- แบบฟอร์มแก้ไข ---------- */ ?>
<template id="scEditTpl">
    <form class="sc-form" novalidate>
        <div class="field">
            <label class="field__label" data-for="title">ชื่อสถานการณ์ <small>(นิสิตไม่เห็น · ใช้ค้นหาในคลัง)</small></label>
            <input class="input" name="title" maxlength="200" autocomplete="off">
        </div>
        <div class="field">
            <label class="field__label" data-for="content">โจทย์สถานการณ์ <small>(นิสิตเห็นเหนือทุกข้อในกลุ่ม)</small></label>
            <textarea class="textarea" name="content" rows="5"></textarea>
        </div>
        <div class="field sc-form__status">
            <label class="field__label" data-for="status">สถานะ</label>
            <select class="select" name="status">
                <?php foreach ($statusLabels as $value => $text): ?>
                    <option value="<?= $value ?>"><?= Security::escape($text) ?></option>
                <?php endforeach; ?>
            </select>
        </div>
        <span class="field__error" data-error hidden></span>
        <div class="sc-form__actions">
            <button class="btn btn--ghost" type="button" data-cancel>ยกเลิก</button>
            <button class="btn btn--primary" type="submit">บันทึก</button>
        </div>
    </form>
</template>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
