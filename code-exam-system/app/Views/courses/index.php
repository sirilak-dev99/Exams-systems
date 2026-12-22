<?php
// ---------- หน้ารายละเอียดรายวิชา ----------
if (isset($_GET['offering'])) {
    require __DIR__ . '/view.php';
    return;
}

// ---------- หน้าแก้ไขรายวิชา ----------
if (isset($_GET['edit'])) {
    require __DIR__ . '/edit.php';
    return;
}

// ---------- หน้าจัดการรายวิชา ----------
if (!isset($_GET['catalog'])) {
    require __DIR__ . '/mine.php';
    return;
}

// ---------- ค่าพื้นฐาน ----------
$courses     = $courses ?? [];
$crumbTitle  = 'หลักสูตรและรายวิชา';
$pageScripts = ['/js/pages/courses.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- สิทธิ์ ----------
$canManage = Security::hasPermission('course.manage');
$canBind   = Security::hasPermission('program.manage');

// ---------- ตัวกรอง ----------
$groupId = trim((string)($_GET['course_groups_id'] ?? ''));
$query   = trim((string)($_GET['q'] ?? ''));

$groupOptions = [];
foreach ($courses as $c) {
    $groupOptions[(int)$c['course_groups_id']] = (string)$c['course_group_name'];
}
asort($groupOptions);

$courseData = array_map(static fn (array $c): array => [
    'id'         => (int)$c['id_courses'],
    'group_id'   => (int)$c['course_groups_id'],
    'group_name' => (string)$c['course_group_name'],
    'code'       => (string)$c['code'],
    'name'       => (string)$c['name'],
    'creator'    => (string)($c['created_by_name'] ?? ''),
    'created_at' => (string)($c['created_at'] ?? ''),
    'updated_at' => (string)($c['updated_at'] ?? ''),
], $courses);
?>
<?php
$catalogTab = '/courses';
$latest = $courses;
usort($latest, static fn ($x, $y) => strcmp((string)($y['created_at'] ?? ''), (string)($x['created_at'] ?? '')));
$latest = $latest[0] ?? null;
?>
<div class="at-page" id="coursePage" data-can-manage="<?= $canManage ? '1' : '0' ?>" data-can-bind="<?= $canBind ? '1' : '0' ?>">
    <?php /* ---------- สรุป ---------- */ ?>
    <?php $hero = [
        'icon'    => 'book',
        'eyebrow' => 'รายวิชา',
        'title'   => count($courses) . ' รายวิชา',
        'sub'     => 'ผูกกับรุ่นหลักสูตรแล้วจึงเปิดสอนได้',
        'stats'   => [[count($groupOptions), 'กลุ่มวิชาที่ใช้', 'ccStatGroups', 'folder', 'กลุ่มที่มีรายวิชา'], [$latest ? (string)$latest['code'] : '—', 'เพิ่มล่าสุด', null, 'bolt', $latest ? (string)$latest['name'] : 'ยังไม่มีรายวิชา']],
        'add'     => $canManage ? ['courseNewBtn', '+ เพิ่มรายวิชา'] : null,
    ]; require dirname(__DIR__) . '/includes/catalog-hero.php'; ?>

    <?php /* ---------- แท็บและตัวกรอง ---------- */ ?>
    <div class="cat-card">
        <?php $catalogPart = 'tabs'; require dirname(__DIR__) . '/includes/catalog-tabs.php'; ?>

        <?php /* ---------- ตัวกรอง ---------- */ ?>
        <section class="card qb-filters" role="search" aria-label="ตัวกรองรายวิชา">
            <label class="qb-filter" for="fGroup">
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('folder', 22) ?></span>
                <span class="qb-filter__text"><b>กลุ่มวิชา</b><select id="fGroup">
                    <option value="">ทุกกลุ่ม</option>
                    <?php foreach ($groupOptions as $id => $label): ?>
                        <option value="<?= $id ?>"<?= $groupId === (string)$id ? ' selected' : '' ?>><?= Security::escape($label) ?></option>
                    <?php endforeach; ?>
                </select></span>
            </label>
            <label class="qb-filter" for="fProgram">
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('school', 22) ?></span>
                <span class="qb-filter__text"><b>หลักสูตร</b><select id="fProgram">
                    <option value="">ทุกหลักสูตร</option>
                </select></span>
            </label>
            <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหารายวิชา</span><input type="search" id="fQuery" value="<?= Security::escape($query) ?>" placeholder="ค้นหารหัสวิชาหรือชื่อวิชา" autocomplete="off"></label>
        </section>
    </div>

    <?php /* ---------- ตาราง ---------- */ ?>
    <section class="card card--flush" aria-labelledby="courseListTitle">
    <div class="card__head ex-head"><h2 id="courseListTitle"><?= ui_icon('book', 24) ?> รายวิชาทั้งหมด</h2></div>
    <div class="table-wrap">
        <table class="table qb-table">
            <thead>
                <tr>
                    <th scope="col">รหัสวิชา</th>
                    <th scope="col">ชื่อรายวิชา</th>
                    <th scope="col">กลุ่มวิชา</th>
                    <th scope="col">ผู้สร้าง</th>
                    <th scope="col" class="center">จัดการ</th>
                </tr>
            </thead>
            <tbody id="courseRows">
                <?php foreach ($courses as $c): ?>
                    <?php $label = (string)$c['code'] . ' ' . (string)$c['name']; ?>
                    <tr data-id="<?= (int)$c['id_courses'] ?>">
                        <td class="nowrap"><span class="cat-code"><?= Security::escape((string)$c['code']) ?></span></td>
                        <td><b><?= Security::escape((string)$c['name']) ?></b></td>
                        <td><?= Security::escape((string)$c['course_group_name']) ?></td>
                        <td><?= Security::escape((string)($c['created_by_name'] ?? '—')) ?></td>
                        <td class="qb-actions">
                            <button class="qb-act" type="button" data-act="view" aria-label="ดูรายละเอียด <?= Security::escape($label) ?>"><?= ui_icon('eye', 20) ?></button>
                            <?php if ($canManage): ?>
                                <button class="qb-act" type="button" data-act="edit" aria-label="แก้ไข <?= Security::escape($label) ?>"><?= ui_icon('pencil', 20) ?></button>
                            <?php endif; ?>
                            <?php if ($canBind): ?>
                                <button class="qb-act" type="button" data-act="bind" aria-label="ผูก <?= Security::escape($label) ?> กับรุ่นหลักสูตร"><?= ui_icon('link', 20) ?></button>
                            <?php endif; ?>
                            <?php if ($canManage): ?>
                                <button class="qb-act qb-act--danger" type="button" data-act="delete" aria-label="ลบ <?= Security::escape($label) ?>"><?= ui_icon('trash', 20) ?></button>
                            <?php endif; ?>
                        </td>
                    </tr>
                <?php endforeach; ?>
                <tr id="courseEmpty"<?= $courses ? ' hidden' : '' ?>>
                    <td colspan="5"><div class="empty"><?= ui_icon('inbox', 40) ?><b id="courseEmptyText">ยังไม่มีรายวิชา</b></div></td>
                </tr>
            </tbody>
        </table>
    </div>
    <div class="ex-foot"><span id="courseCount" aria-live="polite">ทั้งหมด <?= count($courses) ?> รายวิชา</span></div>
    </section>
</div>

<script type="application/json" id="courseData"><?= json_encode($courseData, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>

<?php /* ---------- รายละเอียดรายวิชา ---------- */ ?>
<div class="modal" id="courseViewModal" role="dialog" aria-modal="true" aria-labelledby="courseViewTitle">
    <div class="modal__box">
        <div class="modal__head">
            <div class="grow">
                <h2 id="courseViewTitle">รายวิชา</h2>
                <p class="muted code" id="courseViewCode"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <dl class="info-list" id="courseViewInfo"></dl>
        <?php if ($canBind): ?>
            <h3 class="h3">หลักสูตรที่ใช้รายวิชานี้</h3>
            <div id="courseViewBindings" aria-live="polite"></div>
        <?php endif; ?>
        <div class="modal__foot">
            <?php if ($canManage): ?><button class="btn btn--secondary" type="button" id="courseViewEdit"><?= ui_icon('pencil', 18) ?> แก้ไข</button><?php endif; ?>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
        </div>
    </div>
</div>

<?php if ($canManage): ?>
<?php /* ---------- ฟอร์มรายวิชา ---------- */ ?>
<div class="modal" id="courseModal" role="dialog" aria-modal="true" aria-labelledby="courseModalTitle">
    <form class="modal__box course-form" id="courseForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="courseModalTitle">เพิ่มรายวิชา</h2>
                <p class="muted" id="courseModalSub">รหัสวิชาต้องไม่ซ้ำกับรายวิชาอื่นในระบบ</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="courseFormError" role="alert" hidden><b></b></div>

        <h3 class="course-form__sec">ข้อมูลรายวิชา <small>ใช้ร่วมกันทุกหลักสูตร</small></h3>
        <div class="form-grid">
            <div class="field">
                <label class="field__label" for="cCode">รหัสวิชา<span class="req">*</span></label>
                <input class="input input--code" id="cCode" maxlength="20" autocomplete="off" placeholder="เช่น NUR101" aria-describedby="cCodeError">
                <span class="field__error" id="cCodeError" hidden></span>
            </div>
            <div class="field">
                <label class="field__label" for="cName">ชื่อวิชา<span class="req">*</span></label>
                <input class="input" id="cName" maxlength="150" autocomplete="off" aria-describedby="cNameError">
                <span class="field__error" id="cNameError" hidden></span>
            </div>
        </div>
        <div class="field">
            <label class="field__label" for="cGroup">กลุ่มวิชา<span class="req">*</span></label>
            <select class="select" id="cGroup" aria-describedby="cGroupError"><option value="">กำลังโหลด…</option></select>
            <span class="field__error" id="cGroupError" hidden></span>
        </div>

        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit">บันทึกรายวิชา</button>
        </div>
    </form>
</div>
<?php endif; ?>

<?php if ($canBind): ?>
<?php /* ---------- ผูกกับรุ่นหลักสูตร ---------- */ ?>
<div class="modal" id="bindModal" role="dialog" aria-modal="true" aria-labelledby="bindModalTitle">
    <form class="modal__box" id="bindForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="bindModalTitle">ผูกรายวิชากับรุ่นหลักสูตร</h2>
                <p class="muted" id="bindModalSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="bindFormError" role="alert" hidden><b></b></div>

        <div class="form-grid">
            <div class="field">
                <label class="field__label" for="bProgram">หลักสูตร<span class="req">*</span></label>
                <select class="select" id="bProgram" aria-describedby="bProgramError"><option value="">กำลังโหลด…</option></select>
                <span class="field__error" id="bProgramError" hidden></span>
            </div>
            <div class="field">
                <label class="field__label" for="bVersion">รุ่นหลักสูตร<span class="req">*</span></label>
                <select class="select" id="bVersion" aria-describedby="bVersionError" disabled><option value="">เลือกหลักสูตรก่อน</option></select>
                <span class="field__error" id="bVersionError" hidden></span>
            </div>
            <div class="field">
                <label class="field__label" for="bYear">ชั้นปี</label>
                <select class="select" id="bYear">
                    <option value="">ไม่ระบุ</option>
                    <?php for ($y = 1; $y <= 6; $y++): ?><option value="<?= $y ?>">ปี <?= $y ?></option><?php endfor; ?>
                </select>
            </div>
            <div class="field">
                <label class="field__label" for="bSemester">ภาคเรียน</label>
                <select class="select" id="bSemester">
                    <option value="">ไม่ระบุ</option>
                    <?php for ($s = 1; $s <= 3; $s++): ?><option value="<?= $s ?>">ภาค <?= $s ?></option><?php endfor; ?>
                </select>
            </div>
        </div>

        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit">ผูกรายวิชา</button>
        </div>
    </form>
</div>
<?php endif; ?>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
