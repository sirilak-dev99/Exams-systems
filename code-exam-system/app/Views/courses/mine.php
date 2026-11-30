<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'จัดการรายวิชา';
$pageTitle   = 'จัดการรายวิชา';
$pageScripts = ['/js/pages/courses-mine.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ตัวกรอง ----------
$filters = [
    ['cmProgram', 'school',   'หลักสูตร'],
    ['cmYear',    'calendar', 'ปีการศึกษา'],
    ['cmTerm',    'calendar', 'ภาคการศึกษา'],
    ['cmSection', 'users',    'กลุ่มเรียน'],
];
?>
<?php $scopeAll = Security::hasAnyRole(['admin', 'academic_staff']); ?>
<div id="myCourses" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>" data-scope="<?= $scopeAll ? 'all' : 'mine' ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-label="จัดการรายวิชา">
        <svg class="hub-hero__deco cm-hero__deco" aria-hidden="true" width="460" height="180" viewBox="0 0 460 180"><path d="M30 150c-6-40 14-74 52-86-6 38-24 70-52 86z" fill="#D8C8F4"/><path d="M60 156c4-34 30-58 64-60-10 32-34 54-64 60z" fill="#CDB9F0"/><path d="M150 120c40-14 80-14 110 4v34c-30-16-70-16-110-4z" fill="#FFFFFF" fill-opacity=".85"/><path d="M370 120c-40-14-80-14-110 4v34c30-16 70-16 110-4z" fill="#FFFFFF" fill-opacity=".85"/><path d="M146 156c40-12 80-12 114 6 34-18 74-18 114-6v8H146z" fill="#BFA6EC"/><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#CDB9F0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#D8C8F4"/></svg>
        <span class="dash-hero__icon"><svg width="72" height="72" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 5c2.9-1.6 6-1.6 9 .3V20.5c-3-1.9-6.1-1.9-9-.3z" fill="currentColor"/><path d="M21.5 5c-2.9-1.6-6-1.6-9 .3V20.5c3-1.9 6.1-1.9 9-.3z" fill="currentColor"/></svg></span>
        <div class="greet__text">
            <h1>จัดการรายวิชา</h1>
            <p><?= $scopeAll ? 'ดูแลรายวิชาที่เปิดสอนทั้งหมด และจัดการข้อมูลที่เกี่ยวข้อง' : 'ดูแลรายวิชาที่ท่านรับผิดชอบ และจัดการข้อมูลที่เกี่ยวข้อง' ?></p>
        </div>
    </section>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters cm-filters" aria-label="ตัวกรองรายวิชา">
        <label class="qb-search">
            <?= ui_icon('search', 20) ?>
            <span class="sr-only">ค้นหารายวิชา</span>
            <input type="search" id="cmSearch" placeholder="ค้นหารหัสวิชาหรือชื่อรายวิชา" autocomplete="off">
        </label>
        <?php foreach ($filters as [$id, $icon, $label]): ?>
            <label class="qb-filter" for="<?= $id ?>"<?= $id === 'cmProgram' ? ' id="cmProgramWrap" hidden' : '' ?>>
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon($icon, 22) ?></span>
                <span class="qb-filter__text">
                    <b><?= Security::escape($label) ?></b>
                    <select id="<?= $id ?>"><option value="">ทั้งหมด</option></select>
                </span>
            </label>
        <?php endforeach; ?>
        <button class="btn btn--secondary cm-reset" type="button" id="cmReset"><?= ui_icon('refresh', 18) ?> ล้างตัวกรอง</button>
    </section>

    <?php /* ---------- รายการ ---------- */ ?>
    <section class="card card--flush">
        <div class="card__head ex-head cm-head">
            <h2><?= ui_icon('school', 24) ?> <?= $scopeAll ? 'รายการรายวิชาที่เปิดสอน' : 'รายการรายวิชาของอาจารย์' ?></h2>
            <span class="muted" id="cmTotal" aria-live="polite"></span>
        </div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead>
                    <tr>
                        <th scope="col">รหัสวิชา</th>
                        <th scope="col">ชื่อรายวิชา</th>
                        <th scope="col" data-col="program" hidden>หลักสูตร</th>
                        <th scope="col">ปีการศึกษา / ภาค</th>
                        <th scope="col">กลุ่มเรียน</th>
                        <th scope="col" class="center">จำนวนนิสิต</th>
                        <th scope="col">สถานะ</th>
                        <th scope="col" class="center">จัดการ</th>
                    </tr>
                </thead>
                <tbody id="cmRows">
                    <tr><td colspan="8"><div class="empty"><b>กำลังโหลด…</b></div></td></tr>
                </tbody>
            </table>
        </div>
        <div class="ex-foot">
            <span id="cmCount" aria-live="polite"></span>
            <nav class="pager" id="cmPager" aria-label="เลือกหน้า"></nav>
        </div>
        <div class="ex-legend">
            <b>ปุ่มในคอลัมน์จัดการ:</b>
            <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('eye', 16) ?></i> ดูรายละเอียด</span>
            <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('users', 16) ?></i> รายชื่อนิสิต</span>
            <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('gear', 16) ?></i> แก้ไขรายวิชา</span>
            <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('more', 16) ?></i> เมนูอื่น ๆ</span>
        </div>
    </section>
</div>

<?php /* ---------- เมนูเพิ่มเติม ---------- */ ?>
<div class="ex-menu" id="cmMenu" role="menu" hidden>
    <a role="menuitem" data-go="bank" href="#"><?= ui_icon('bank', 18) ?> ข้อสอบของวิชานี้</a>
    <a role="menuitem" data-go="exams" href="#"><?= ui_icon('clip', 18) ?> ชุดสอบของวิชานี้</a>
    <a role="menuitem" data-go="contents" href="#"><?= ui_icon('file', 18) ?> เนื้อหาการเรียน</a>
    <a role="menuitem" data-go="export" href="#"><?= ui_icon('users', 18) ?> ส่งออกรายชื่อนิสิต (CSV)</a>
    <a role="menuitem" data-go="create" href="#"><?= ui_icon('file-plus', 18) ?> สร้างชุดสอบให้วิชานี้</a>
</div>

<?php /* ---------- รายชื่อนิสิต ---------- */ ?>
<div class="modal" id="cmStudents" role="dialog" aria-modal="true" aria-labelledby="cmStudentsTitle">
    <div class="modal__box modal__box--lg">
        <div class="modal__head">
            <div class="grow">
                <h2 id="cmStudentsTitle">รายชื่อนิสิต</h2>
                <p class="muted" id="cmStudentsSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div id="cmStudentsBody" aria-live="polite"></div>
        <div class="modal__foot">
            <a class="btn btn--secondary" id="cmStudentsMore" href="#">ดูกลุ่มเรียนและผู้สอน</a>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
        </div>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
