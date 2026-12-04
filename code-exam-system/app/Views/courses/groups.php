<?php
// ---------- ค่าพื้นฐาน ----------
$courseGroups = $courseGroups ?? [];
$crumbTitle  = 'หลักสูตรและรายวิชา';
$pageScripts = ['/js/pages/course-groups.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ตัวกรอง ----------
$q = trim((string)($_GET['q'] ?? ''));

// ---------- ข้อมูลให้ JS ----------
$groupData = array_map(static function (array $g): array {
    return [
        'id_course_groups' => (int)$g['id_course_groups'],
        'name'             => (string)$g['name'],
        'courses_count'    => (int)$g['courses_count'],
        'created_at'       => $g['created_at'] ?? null,
    ];
}, $courseGroups);
?>
<?php $catalogTab = '/course-groups'; require dirname(__DIR__) . '/includes/catalog-tabs.php'; ?>

<section class="card card--flush" id="groupPage">
    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <div class="toolbar" role="search">
        <div class="field">
            <label class="field__label" for="q">ค้นหา</label>
            <div class="search"><?= ui_icon('search', 20) ?><input class="input" id="q" type="search" value="<?= Security::escape($q) ?>" placeholder="ชื่อกลุ่มวิชา" autocomplete="off"></div>
        </div>
        <button class="btn btn--primary" type="button" id="groupNewBtn">+ เพิ่มกลุ่มวิชา</button>
    </div>

    <?php /* ---------- ตาราง ---------- */ ?>
    <div class="table-wrap">
        <table class="table">
            <thead>
                <tr>
                    <th scope="col">ชื่อกลุ่มวิชา</th>
                    <th scope="col" class="num">จำนวนรายวิชา</th>
                    <th scope="col">สร้างเมื่อ</th>
                    <th scope="col" class="center">จัดการ</th>
                </tr>
            </thead>
            <tbody id="groupRows">
                <?php foreach ($courseGroups as $g): ?>
                    <tr>
                        <td><?= Security::escape((string)$g['name']) ?></td>
                        <td class="num"><?= (int)$g['courses_count'] ?></td>
                        <td class="nowrap"><?= Security::escape(thai_date($g['created_at'] ?? null)) ?></td>
                        <td></td>
                    </tr>
                <?php endforeach; ?>
            </tbody>
        </table>
    </div>
    <div class="table-foot" id="groupCount" aria-live="polite">ทั้งหมด <?= count($courseGroups) ?> กลุ่มวิชา</div>
</section>

<script type="application/json" id="groupData"><?= json_encode($groupData, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>

<?php /* ---------- ฟอร์มกลุ่มวิชา ---------- */ ?>
<div class="modal" id="groupModal" role="dialog" aria-modal="true" aria-labelledby="groupModalTitle">
    <form class="modal__box modal__box--sm" id="groupForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="groupModalTitle">เพิ่มกลุ่มวิชา</h2>
                <p class="muted" id="groupModalSub">ใช้จัดหมวดรายวิชา เช่น กลุ่มวิชาการพยาบาลพื้นฐาน</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="groupFormError" role="alert" hidden><b></b></div>

        <div class="field">
            <label class="field__label" for="gName">ชื่อกลุ่มวิชา<span class="req">*</span></label>
            <input class="input" id="gName" maxlength="100" autocomplete="off" aria-describedby="gNameError gNameHint">
            <span class="field__hint" id="gNameHint"><span id="gNameLen">0</span>/100 ตัวอักษร · ต้องไม่ซ้ำกับกลุ่มอื่น</span>
            <span class="field__error" id="gNameError" hidden></span>
        </div>

        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="groupSave">บันทึกกลุ่มวิชา</button>
        </div>
    </form>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
