<?php
// ---------- ค่าพื้นฐาน ----------
$isAcademic  = Security::hasPermission('program.manage');
$crumbTitle  = $isAcademic ? 'หลักสูตรและรายวิชา' : 'จัดการรายวิชา';
$pageTitle   = 'จัดการเนื้อหารายวิชา';
$pageScripts = ['/js/pages/course-edit.js'];
require dirname(__DIR__) . '/includes/header.php';

$offeringId = (int)($_GET['edit'] ?? 0);
$canManage  = Security::hasPermission('course.manage');
$canEdit    = $canManage || Security::hasPermission('course.view');
?>
<div class="ce" id="courseEdit" data-offering="<?= $offeringId ?>" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>" data-manage="<?= $canManage ? '1' : '0' ?>">
    <nav class="qf-trail" aria-label="ตำแหน่ง">
        <?php if ($isAcademic): ?><a href="<?= Security::escape($appUrl) ?>/programs">← หลักสูตรและรายวิชา</a> › <a href="<?= Security::escape($appUrl) ?>/course-offerings">เปิดสอนรายวิชา</a> ›<?php else: ?><a href="<?= Security::escape($appUrl) ?>/courses">← จัดการรายวิชา</a> ›<?php endif; ?>
        <a id="ceCrumbCourse" href="<?= Security::escape($appUrl) ?>/courses?offering=<?= $offeringId ?>">รายวิชา</a> › จัดการเนื้อหารายวิชา
    </nav>

    <?php if (!$canEdit): ?>
        <div class="alert alert--danger" role="alert"><b>บัญชีของคุณไม่มีสิทธิ์แก้ไขรายวิชา (ต้องมีสิทธิ์จัดการรายวิชา)</b></div>
    <?php else: ?>
    <div class="alert alert--danger" id="ceError" role="alert" hidden><b></b></div>

    <div id="ceBody" hidden>
        <?php /* ---------- หัว ---------- */ ?>
        <section class="ed-panel ce-head">
            <div class="ed-hero__top">
                <div class="ed-hero__text">
                    <h1 id="ceTitle">จัดการเนื้อหารายวิชา</h1>
                    <p id="ceMeta"></p>
                </div>
                <div class="ce-head__side">
                    <span class="ce-lock"><?= ui_icon('lock', 16) ?> <?= $canManage ? 'รหัส ชื่อวิชา และกลุ่มวิชา แก้ได้ที่งานวิชาการ' : 'เกณฑ์ผ่าน และอาจารย์ในกลุ่ม แก้ได้ที่งานวิชาการ' ?></span>
                    <span class="ce-saved" id="ceSaved" role="status" aria-live="polite">✓ บันทึกอัตโนมัติ</span>
                </div>
            </div>
        </section>

        <?php /* ---------- 1. บท ---------- */ ?>
        <section class="ed-panel" aria-labelledby="ceChTitle">
            <div class="ce-sec-head"><span class="form-section__num" aria-hidden="true">1</span><div><h2 id="ceChTitle">บท / หน่วยการเรียนรู้</h2><p class="qf-hint" id="ceChHint">ข้อสอบทุกข้อต้องอยู่ในบท · บทที่มีข้อสอบแล้วลบไม่ได้</p></div></div>
            <ul class="ce-list" id="ceChapters"></ul>
            <button class="qf-add ce-add" type="button" id="ceAddChapter">+ เพิ่มบท</button>
        </section>

        <?php /* ---------- 2. แนวคิด ---------- */ ?>
        <section class="ed-panel" aria-labelledby="ceCoTitle">
            <div class="ce-sec-head"><span class="form-section__num" aria-hidden="true">2</span><div><h2 id="ceCoTitle">แนวคิดหลัก และแนวคิดย่อย</h2><p class="qf-hint">ใช้ติดป้ายข้อสอบและเนื้อหา และใช้รายงานผ่าน/ไม่ผ่านตามแนวคิด · แนวคิดที่ผูกกับข้อสอบแล้วลบไม่ได้</p></div></div>
            <div class="tree-tools ce-concepts-tools">
                <button type="button" id="ceConceptsOpen" disabled>ขยายทั้งหมด</button>
                <button type="button" id="ceConceptsClose" disabled>ยุบทั้งหมด</button>
            </div>
            <div class="ce-concepts" id="ceConcepts"></div>
            <button class="qf-add ce-add" type="button" id="ceAddMain">+ เพิ่มแนวคิดหลัก</button>
        </section>

        <?php /* ---------- 3. ผลการเรียนรู้ ---------- */ ?>
        <section class="ed-panel" aria-labelledby="ceLoTitle">
            <div class="ce-sec-head"><span class="form-section__num" aria-hidden="true">3</span><div><h2 id="ceLoTitle">ผลการเรียนรู้ที่คาดหวัง (CLO)</h2><p class="qf-hint" id="ceLoHint">ผูกกับข้อสอบได้ที่หน้าข้อสอบ · ผลการเรียนรู้ที่ผูกกับข้อสอบแล้วลบไม่ได้</p></div></div>
            <ul class="ce-list" id="ceOutcomes"></ul>
            <button class="qf-add ce-add" type="button" id="ceAddOutcome">+ เพิ่มผลการเรียนรู้</button>
        </section>

        <?php /* ---------- 4. การเปิดสอน ---------- */ ?>
        <section class="ed-panel" aria-labelledby="ceOfTitle">
            <div class="ce-sec-head ce-sec-head--split"><span class="form-section__num" aria-hidden="true">4</span><div class="grow"><h2 id="ceOfTitle">การเปิดสอนภาค</h2><p class="qf-hint" id="ceOfHint">เกณฑ์ผ่านและผู้สอนของแต่ละกลุ่มเรียน · ใช้เฉพาะภาคนี้</p></div><?php if ($canManage): ?><a class="btn btn--secondary btn--sm" href="<?= Security::escape($appUrl) ?>/course-offerings?offering=<?= $offeringId ?>"><?= ui_icon('users', 16) ?> จัดการกลุ่มเรียนและผู้สอน</a><?php endif; ?></div>
            <div class="ce-pass">
                <label for="cePass">เกณฑ์ผ่านของภาคนี้</label>
                <input class="input" id="cePass" type="number" min="0" max="100" step="1" aria-describedby="cePassError">
                <span>%</span>
                <span class="qf-hint">ชุดสอบทุกชุดของภาคนี้ใช้ค่านี้</span>
                <span class="field__error" id="cePassError" hidden></span>
            </div>
            <div class="ce-groups" id="ceGroups"></div>
        </section>
    </div>
    <?php endif; ?>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
