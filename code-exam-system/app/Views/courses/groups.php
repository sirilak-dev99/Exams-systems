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
<?php
$catalogTab = '/course-groups'; $catalogPart = 'head'; require dirname(__DIR__) . '/includes/catalog-tabs.php';
$courseTotal = array_sum(array_map(static fn ($g) => (int)$g['courses_count'], $courseGroups));
$emptyGroups = count(array_filter($courseGroups, static fn ($g) => (int)$g['courses_count'] === 0));
?>
<div class="at-page" id="groupPage">
    <?php /* ---------- สรุป ---------- */ ?>
    <?php $hero = [
        'icon'    => 'folder',
        'eyebrow' => 'กลุ่มวิชา',
        'title'   => count($courseGroups) . ' กลุ่มวิชา',
        'sub'     => 'กดหลักสูตรของกลุ่มเพื่อดูรายวิชาในกลุ่มนั้น',
        'stats'   => [[$courseTotal, 'รายวิชาทั้งหมด', 'cgStatCourses'], [$emptyGroups, 'กลุ่มที่ยังไม่มีวิชา', 'cgStatEmpty']],
        'add'     => ['groupNewBtn', '+ เพิ่มกลุ่มวิชา'],
    ]; require dirname(__DIR__) . '/includes/catalog-hero.php'; ?>

    <?php /* ---------- แท็บและตัวกรอง ---------- */ ?>
    <div class="cat-card">
        <?php $catalogPart = 'tabs'; require dirname(__DIR__) . '/includes/catalog-tabs.php'; ?>

        <?php /* ---------- ตัวกรอง ---------- */ ?>
        <section class="card qb-filters" role="search" aria-label="ค้นหากลุ่มวิชา">
            <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหากลุ่มวิชา</span><input type="search" id="q" value="<?= Security::escape($q) ?>" placeholder="ค้นหาชื่อกลุ่มวิชา" autocomplete="off"></label>
        </section>
    </div>

    <?php /* ---------- ตาราง ---------- */ ?>
    <section class="card card--flush" aria-labelledby="groupListTitle">
        <div class="card__head ex-head"><h2 id="groupListTitle"><?= ui_icon('folder', 24) ?> กลุ่มวิชาทั้งหมด</h2></div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead>
                    <tr>
                        <th scope="col">ชื่อกลุ่มวิชา</th>
                        <th scope="col">หลักสูตร</th>
                        <th scope="col" class="center">จำนวนรายวิชา</th>
                        <th scope="col">สร้างเมื่อ</th>
                        <th scope="col" class="center">จัดการ</th>
                    </tr>
                </thead>
                <tbody id="groupRows">
                    <tr><td colspan="5"><div class="empty"><b>กำลังโหลด…</b></div></td></tr>
                </tbody>
            </table>
        </div>
        <div class="ex-foot"><span id="groupCount" aria-live="polite"></span></div>
    </section>
</div>

<script type="application/json" id="groupData"><?= json_encode($groupData, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>

<?php /* ---------- เลือกหลักสูตร ---------- */ ?>
<div class="modal" id="pickModal" role="dialog" aria-modal="true" aria-labelledby="pickTitle">
    <div class="modal__box modal__box--sm">
        <div class="modal__head">
            <div class="grow">
                <h2 id="pickTitle">เลือกหลักสูตร</h2>
                <p class="muted" id="pickSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <ul class="pg-versions cg-pick" id="pickList"></ul>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
        </div>
    </div>
</div>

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
