<?php
// ---------- ค่าพื้นฐาน ----------
$courseOfferings = $courseOfferings ?? [];
$crumbTitle  = Security::hasPermission('program.manage') ? 'หลักสูตรและรายวิชา' : 'รายวิชา';
$pageScripts = ['/js/pages/course-offerings.js', '/js/pages/offering-manage.js', '/js/pages/offering-schedule.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- รายวิชาที่เลือก ----------
$offeringId = (int)($_GET['offering'] ?? 0);
$detail     = null;
foreach ($courseOfferings as $o) {
    if ((int)$o['id_course_offerings'] === $offeringId) {
        $detail = $o;
        break;
    }
}
$canManage = Security::hasPermission('course.manage');

// ---------- ตัวกรอง ----------
$termId   = trim((string)($_GET['academic_terms_id'] ?? ''));
$courseId = trim((string)($_GET['courses_id'] ?? ''));
$status   = (string)($_GET['status'] ?? '');
$filtered = $termId !== '' || $courseId !== '' || $status !== '';

$termOptions   = [];
$courseOptions = [];
foreach ($courseOfferings as $o) {
    $termOptions[(int)$o['academic_terms_id']] = (int)$o['term_no'] . '/' . (int)$o['academic_year'];
    $courseOptions[(int)$o['courses_id']]      = $o['course_code'] . ' ' . $o['course_name'];
}
asort($courseOptions);

// ---------- ข้อความ ----------
$statusLabels  = ['open' => 'เปิดสอน', 'completed' => 'สิ้นสุดภาค', 'closed' => 'ปิดแล้ว', 'archived' => 'จัดเก็บแล้ว'];
$statusFilters = ['open' => 'เปิดสอน', 'closed' => 'ปิดแล้ว'];
$percent = function ($value): string {
    if ($value === null || $value === '') {
        return '—';
    }
    return rtrim(rtrim(number_format((float)$value, 2, '.', ''), '0'), '.') . '%';
};
?>
<?php if ($detail): ?>
<?php /* ---------- เส้นทาง ---------- */ ?>
<?php $courseUrl = $appUrl . '/courses?offering=' . (int)$detail['id_course_offerings']; ?>
<nav class="qf-trail" aria-label="ตำแหน่ง">
    <?php if (Security::hasPermission('program.manage')): ?>
        <a href="<?= Security::escape($appUrl) ?>/programs">หลักสูตรและรายวิชา</a> ›
    <?php else: ?>
        <a href="<?= Security::escape($appUrl) ?>/courses">รายวิชา</a> ›
    <?php endif; ?>
    <a href="<?= Security::escape($courseUrl) ?>"><?= Security::escape((string)$detail['course_code'] . ' ' . (string)$detail['course_name']) ?></a> ›
    <span aria-current="page">กลุ่มเรียน ผู้สอน และตารางเรียน</span>
</nav>

<?php /* ---------- หัวรายวิชา ---------- */ ?>
<section class="pg-page" id="groupsPanel" aria-labelledby="coTitle" data-offering="<?= (int)$detail['id_course_offerings'] ?>" data-can-manage="<?= $canManage ? '1' : '0' ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <div class="home-head nw-head cat-head">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="coTitle"><?= Security::escape((string)$detail['course_code']) ?> <?= Security::escape((string)$detail['course_name']) ?></h1>
                <p class="home-head__date cat-head__meta"><span class="badge badge--offering-<?= Security::escape((string)$detail['status']) ?>"><?= Security::escape($statusLabels[$detail['status']] ?? (string)$detail['status']) ?></span><span>กลุ่มเรียน ผู้สอน และตารางเรียน</span></p>
            </div>
            <?php if ($canManage): ?>
                <div class="qbk-actions">
                    <button class="btn slc-head__btn" type="button" id="sectionAddBtn">+ เพิ่มกลุ่มเรียน</button>
                </div>
            <?php endif; ?>
        </div>
        <ul class="home-kpis cat-kpis" aria-label="สรุปการเปิดสอน">
            <li class="cat-kpi"><span class="home-kpi__icon" aria-hidden="true"><?= ui_icon('calendar', 20) ?></span><span class="home-kpi__text"><b><?= (int)$detail['term_no'] ?>/<?= (int)$detail['academic_year'] ?></b><span>ภาคการศึกษา</span></span></li>
            <li class="cat-kpi"><span class="home-kpi__icon" aria-hidden="true"><?= ui_icon('layers', 20) ?></span><span class="home-kpi__text"><b id="coStatSections">—</b><span>กลุ่มเรียน</span></span></li>
            <li class="cat-kpi"><span class="home-kpi__icon" aria-hidden="true"><?= ui_icon('users', 20) ?></span><span class="home-kpi__text"><b id="coStatStaff">—</b><span>ผู้สอน</span></span></li>
        </ul>
    </div>

    <div class="card card--flush pg-sheet co-sheet">

    <div class="co-layout">
        <?php /* ---------- กลุ่มเรียนและผู้สอน ---------- */ ?>
        <section class="co-main" aria-label="กลุ่มเรียนและผู้สอน">
            <div class="alert alert--danger" id="groupsError" role="alert" hidden><b></b></div>
            <div id="groupsTable" aria-live="polite"><p class="muted">กำลังโหลด…</p></div>
        </section>

        <?php /* ---------- ผู้ประสานงาน ---------- */ ?>
        <aside class="co-side" aria-labelledby="coordTitle">
            <h2 id="coordTitle">ผู้ประสานงานรายวิชา</h2>
            <div class="co-side__person" id="coordPerson" aria-live="polite"></div>
            <div class="field" id="coordField" hidden>
                <label class="field__label" for="coordSelect">เลือกจากผู้สอนในกลุ่มเรียน</label>
                <select class="select" id="coordSelect" disabled><option value="">กำลังโหลด…</option></select>
                <span class="field__error" id="coordError" role="alert" hidden></span>
            </div>
            <p class="co-side__note">ผู้สอนทุกคนจัดหัวข้อ ออกข้อสอบ และดูผลสอบของรายวิชานี้ได้</p>
        </aside>
    </div>
    </div>
    <template id="coIcons"><span data-i="pencil"><?= ui_icon('pencil', 20) ?></span><span data-i="trash"><?= ui_icon('trash', 20) ?></span></template>
</section>

<?php /* ---------- ตารางเรียน ---------- */ ?>
<?php if ($canManage): ?>
<section class="home-sec sched-panel" id="schedPanel" aria-labelledby="schedTitle" data-offering="<?= (int)$detail['id_course_offerings'] ?>">
    <div class="home-sec__head">
        <h2 id="schedTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('calendar', 18) ?></span>ตารางเรียน</h2>
        <span class="sched-panel__count" id="schedCount" aria-live="polite"></span>
        <button class="btn btn--primary btn--sm" type="button" id="schedAdd">+ เพิ่มคาบเรียน</button>
    </div>
    <div class="sched-body" id="schedList" aria-live="polite"><p class="muted">กำลังโหลด…</p></div>
    <template id="schedIcons"><span data-i="pencil"><?= ui_icon('pencil', 20) ?></span><span data-i="trash"><?= ui_icon('trash', 20) ?></span></template>
</section>

<?php /* ---------- ฟอร์มคาบเรียน ---------- */ ?>
<div class="modal" id="schedModal" role="dialog" aria-modal="true" aria-labelledby="schedModalTitle">
    <form class="modal__box" id="schedForm" novalidate>
        <div class="modal__head">
            <h2 id="schedModalTitle">เพิ่มคาบเรียน</h2>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="schedFormError" role="alert" hidden><b></b></div>
        <div class="field">
            <label class="field__label" for="schedSection">กลุ่มเรียน<span class="req">*</span></label>
            <select class="select" id="schedSection" aria-describedby="schedSectionError"></select>
            <span class="field__error" id="schedSectionError" hidden></span>
        </div>
        <fieldset class="field sched-choice" id="schedDay" aria-describedby="schedDayError">
            <legend class="field__label">วันเรียน<span class="req">*</span></legend>
            <div class="sched-choice__list">
                <label class="qf-chip"><input type="radio" name="day" value="1"><span>จันทร์</span></label>
                <label class="qf-chip"><input type="radio" name="day" value="2"><span>อังคาร</span></label>
                <label class="qf-chip"><input type="radio" name="day" value="3"><span>พุธ</span></label>
                <label class="qf-chip"><input type="radio" name="day" value="4"><span>พฤหัสบดี</span></label>
                <label class="qf-chip"><input type="radio" name="day" value="5"><span>ศุกร์</span></label>
                <label class="qf-chip"><input type="radio" name="day" value="6"><span>เสาร์</span></label>
                <label class="qf-chip"><input type="radio" name="day" value="7"><span>อาทิตย์</span></label>
            </div>
            <span class="field__error" id="schedDayError" hidden></span>
        </fieldset>
        <div class="form-grid">
            <div class="field">
                <label class="field__label" for="schedStart">เวลาเริ่ม<span class="req">*</span></label>
                <input class="input" type="time" id="schedStart" aria-describedby="schedStartError">
                <span class="field__error" id="schedStartError" hidden></span>
            </div>
            <div class="field">
                <label class="field__label" for="schedEnd">เวลาสิ้นสุด<span class="req">*</span></label>
                <input class="input" type="time" id="schedEnd" aria-describedby="schedEndError">
                <span class="field__error" id="schedEndError" hidden></span>
            </div>
            <div class="field">
                <label class="field__label" for="schedRoom">ห้อง</label>
                <input class="input" type="text" id="schedRoom" maxlength="100" autocomplete="off" placeholder="เช่น 301">
            </div>
            <div class="field">
                <label class="field__label" for="schedBuilding">อาคาร</label>
                <input class="input" type="text" id="schedBuilding" maxlength="100" autocomplete="off">
            </div>
        </div>
        <fieldset class="field sched-choice">
            <legend class="field__label">ประเภท</legend>
            <div class="sched-choice__list">
                <label class="qf-chip"><input type="radio" name="stype" value="lecture"><span>บรรยาย</span></label>
                <label class="qf-chip"><input type="radio" name="stype" value="lab"><span>ปฏิบัติ</span></label>
                <label class="qf-chip"><input type="radio" name="stype" value="exam"><span>สอบ</span></label>
                <label class="qf-chip"><input type="radio" name="stype" value="makeup"><span>ชดเชย</span></label>
            </div>
        </fieldset>
        <div class="field">
            <label class="field__label" for="schedNote">หมายเหตุ</label>
            <input class="input" type="text" id="schedNote" maxlength="255" autocomplete="off" placeholder="นิสิตเห็นข้อความนี้ในตารางเรียน">
        </div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="schedSave">เพิ่มคาบเรียน</button>
        </div>
    </form>
</div>
<?php endif; ?>

<?php /* ---------- เพิ่มผู้สอน ---------- */ ?>
<div class="modal" id="staffModal" role="dialog" aria-modal="true" aria-labelledby="staffModalTitle">
    <form class="modal__box" id="staffForm" novalidate>
        <div class="modal__head">
            <h2 id="staffModalTitle">เพิ่มผู้สอน</h2>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="staffError" role="alert" hidden><b></b></div>
        <div class="en-filters">
            <div class="field grow">
                <label class="field__label" for="staffSearch">ค้นหา</label>
                <input class="input" type="search" id="staffSearch" placeholder="ชื่อหรืออีเมล" autocomplete="off">
            </div>
            <div class="field field--sm">
                <label class="field__label" for="staffRole">บทบาท</label>
                <select class="select" id="staffRole"><option value="teacher">ผู้สอน</option><option value="assistant">ผู้ช่วยสอน</option></select>
            </div>
        </div>
        <label class="co-allsec" id="staffAllBox" hidden><input type="checkbox" id="staffAll"> <span>เพิ่มในทุกกลุ่มเรียนของรายวิชานี้</span></label>
        <div class="en-list co-pick" id="staffList" aria-live="polite"></div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="staffSave" disabled>เพิ่มผู้สอน</button>
        </div>
    </form>
</div>

<?php /* ---------- ฟอร์มกลุ่มเรียน ---------- */ ?>
<div class="modal" id="sectionModal" role="dialog" aria-modal="true" aria-labelledby="sectionModalTitle">
    <form class="modal__box modal__box--sm" id="sectionForm" novalidate>
        <div class="modal__head">
            <h2 id="sectionModalTitle" data-title-new="เพิ่มกลุ่มเรียน" data-title-edit="แก้ไขกลุ่มเรียน">เพิ่มกลุ่มเรียน</h2>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="sectionFormError" role="alert" hidden><b></b></div>
        <input type="hidden" name="id" value="">
        <div class="field">
            <label class="field__label" for="sectionNo">เลขกลุ่ม<span class="req">*</span></label>
            <input class="input" id="sectionNo" name="section_no" maxlength="10" autocomplete="off" placeholder="เช่น 01" aria-describedby="sectionNoError">
            <span class="field__error" id="sectionNoError" hidden></span>
        </div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit">บันทึก</button>
        </div>
    </form>
</div>

<?php else: ?>
<?php
$catalogTab = '/course-offerings';
$heroTerm = $termId !== '' && isset($termOptions[(int)$termId]) ? $termOptions[(int)$termId] : null;
if ($heroTerm === null && $courseOfferings) {
    $latestTerm = $courseOfferings;
    usort($latestTerm, static fn ($x, $y) => [(int)$y['academic_year'], (int)$y['term_no']] <=> [(int)$x['academic_year'], (int)$x['term_no']]);
    $heroTerm = (int)$latestTerm[0]['term_no'] . '/' . (int)$latestTerm[0]['academic_year'];
}
$heroRows = array_values(array_filter($courseOfferings, static fn ($o) => $heroTerm === null || ((int)$o['term_no'] . '/' . (int)$o['academic_year']) === $heroTerm));
$heroOpen = count(array_filter($heroRows, static fn ($o) => $o['status'] === 'open'));
$heroSecs = array_sum(array_map(static fn ($o) => (int)$o['sections_count'], $heroRows));
$heroNoSec = count(array_filter($heroRows, static fn ($o) => (int)$o['sections_count'] === 0));
?>
<div class="at-page" id="offeringPage" data-can-manage="<?= $canManage ? '1' : '0' ?>">
    <?php /* ---------- สรุป ---------- */ ?>
    <?php $hero = [
        'icon'    => 'layers',
        'eyebrow' => $heroTerm ? 'เปิดสอนในภาค' : 'เปิดสอนรายวิชา',
        'title'   => $heroTerm ? 'ภาค ' . $heroTerm : ($filtered ? 'ไม่พบตามตัวกรอง' : 'ยังไม่มีการเปิดสอน'),
        'stats'   => $heroTerm ? [[$heroSecs, 'กลุ่มเรียนทั้งหมด', null, 'users', 'ในภาคนี้'], [$heroNoSec, 'วิชาที่ยังไม่มีกลุ่มเรียน', null, 'tag', $heroNoSec ? 'ควรเพิ่มกลุ่มเรียน' : 'ทุกวิชามีกลุ่มเรียนแล้ว']] : [],
        'add'     => $canManage ? ['offeringNewBtn', '+ เปิดสอนรายวิชา'] : null,
    ]; require dirname(__DIR__) . '/includes/catalog-hero.php'; ?>

    <?php /* ---------- แท็บ ตัวกรอง และตาราง ---------- */ ?>
    <section class="home-sec qbk-sec cat-sheet" aria-labelledby="offeringListTitle">
    <h2 class="sr-only" id="offeringListTitle">รายวิชาที่เปิดสอน</h2>
    <?php $catalogPart = 'tabs'; require dirname(__DIR__) . '/includes/catalog-tabs.php'; ?>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <form class="card qb-filters qbk-filters" method="get" action="<?= Security::escape($appUrl) ?>/course-offerings" role="search" aria-label="ตัวกรองการเปิดสอน" id="offeringFilters">
        <label class="qb-filter" for="fTerm">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
            <span class="qb-filter__text"><b>ภาคการศึกษา</b><select id="fTerm" name="academic_terms_id">
                <option value="">ทุกภาค</option>
                <?php foreach ($termOptions as $id => $label): ?>
                    <option value="<?= $id ?>"<?= $termId === (string)$id ? ' selected' : '' ?>><?= Security::escape($label) ?></option>
                <?php endforeach; ?>
            </select></span>
        </label>
        <label class="qb-filter cat-filter--wide" for="fCourse">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('book', 22) ?></span>
            <span class="qb-filter__text"><b>รายวิชา</b><select id="fCourse" name="courses_id">
                <option value="">ทุกรายวิชา</option>
                <?php foreach ($courseOptions as $id => $label): ?>
                    <option value="<?= $id ?>"<?= $courseId === (string)$id ? ' selected' : '' ?>><?= Security::escape($label) ?></option>
                <?php endforeach; ?>
            </select></span>
        </label>
        <label class="qb-filter" for="fStatus">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('tag', 22) ?></span>
            <span class="qb-filter__text"><b>สถานะ</b><select id="fStatus" name="status">
                <option value="">ทุกสถานะ</option>
                <?php foreach ($statusFilters as $value => $label): ?>
                    <option value="<?= Security::escape($value) ?>"<?= $status === $value ? ' selected' : '' ?>><?= Security::escape($label) ?></option>
                <?php endforeach; ?>
            </select></span>
        </label>
        <noscript><button class="btn btn--primary" type="submit">ค้นหา</button></noscript>
        <?php if ($filtered): ?><a class="btn btn--ghost" href="<?= Security::escape($appUrl) ?>/course-offerings">ล้างตัวกรอง</a><?php endif; ?>
    </form>

    <?php /* ---------- ตาราง ---------- */ ?>
    <?php if (!$courseOfferings): ?>
        <div class="empty"><?= ui_icon('inbox', 40) ?><b><?= $filtered ? 'ไม่พบรายวิชาที่เปิดสอนตามเงื่อนไข' : 'ยังไม่มีรายวิชาที่เปิดสอน' ?></b></div>
    <?php else: ?>
        <div class="table-wrap">
            <table class="table qb-table cat-table cat-table--offerings">
                <thead>
                    <tr>
                        <th scope="col">รหัสวิชา</th>
                        <th scope="col">ชื่อรายวิชา</th>
                        <th scope="col">ภาค/ปี</th>
                        <th scope="col" class="num">เกณฑ์ผ่าน</th>
                        <th scope="col" class="num">กลุ่มเรียน</th>
                        <th scope="col">สถานะ</th>
                        <th scope="col" class="center">จัดการ</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ($courseOfferings as $o): ?>
                        <tr>
                            <td class="nowrap"><span class="cat-code"><?= Security::escape((string)$o['course_code']) ?></span></td>
                            <td><b><?= Security::escape((string)$o['course_name']) ?></b></td>
                            <td class="nowrap"><?= (int)$o['term_no'] ?>/<?= (int)$o['academic_year'] ?></td>
                            <td class="num"><?= Security::escape($percent($o['pass_percent'] ?? null)) ?></td>
                            <td class="num"><?= (int)$o['sections_count'] ?></td>
                            <td><span class="badge badge--offering-<?= Security::escape((string)$o['status']) ?>"><?= Security::escape($statusLabels[$o['status']] ?? (string)$o['status']) ?></span></td>
                            <td class="qb-actions">
                                <a class="qb-act" href="<?= Security::escape($appUrl) ?>/courses?offering=<?= (int)$o['id_course_offerings'] ?>" title="ดูรายวิชา" aria-label="ดูรายวิชา <?= Security::escape((string)$o['course_name']) ?>"><?= ui_icon('eye', 20) ?></a>
                                <a class="qb-act" href="<?= Security::escape($appUrl) ?>/course-offerings?offering=<?= (int)$o['id_course_offerings'] ?>" title="กลุ่มเรียน ผู้สอน และตารางเรียน" aria-label="กลุ่มเรียน ผู้สอน และตารางเรียนของ <?= Security::escape((string)$o['course_name']) ?>"><?= ui_icon('users', 20) ?></a>
                                <?php if ($canManage): ?>
                                    <?php $coLabel = (string)$o['course_code'] . ' ภาค ' . (int)$o['term_no'] . '/' . (int)$o['academic_year']; ?>
                                    <button class="qb-act qb-act--danger" type="button" data-offering-del="<?= (int)$o['id_course_offerings'] ?>" data-label="<?= Security::escape($coLabel) ?>" data-sections="<?= (int)$o['sections_count'] ?>"
                                        aria-label="ลบการเปิดสอน <?= Security::escape($coLabel) ?>" title="<?= (int)$o['sections_count'] > 0 ? 'มีกลุ่มเรียนอยู่ · ลบกลุ่มเรียนก่อน' : 'ลบการเปิดสอน' ?>"><?= ui_icon('trash', 20) ?></button>
                                <?php endif; ?>
                            </td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        </div>
        <div class="ex-foot"><span>ทั้งหมด <?= count($courseOfferings) ?> รายการ</span></div>
    <?php endif; ?>
    </section>
</div>

<?php if ($canManage): ?>
<?php /* ---------- ฟอร์มเปิดสอน ---------- */ ?>
<div class="modal" id="offeringModal" role="dialog" aria-modal="true" aria-labelledby="offeringModalTitle">
    <form class="modal__box" id="offeringForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="offeringModalTitle">เปิดสอนรายวิชา</h2>
                <p class="muted">เลือกภาคการศึกษาและรายวิชาจากหลักสูตร · เปิดแล้วค่อยเพิ่มกลุ่มเรียนและผู้สอน</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="offeringFormError" role="alert" hidden><b></b></div>

        <div class="field">
            <label class="field__label" for="oTerm">ภาคการศึกษา<span class="req">*</span></label>
            <select class="select" id="oTerm" aria-describedby="oTermError"><option value="">กำลังโหลด…</option></select>
            <span class="field__error" id="oTermError" hidden></span>
        </div>
        <div class="form-grid">
            <div class="field">
                <label class="field__label" for="oProgram">หลักสูตร<span class="req">*</span></label>
                <select class="select" id="oProgram"><option value="">กำลังโหลด…</option></select>
            </div>
            <div class="field">
                <label class="field__label" for="oVersion">รุ่นหลักสูตร<span class="req">*</span></label>
                <select class="select" id="oVersion" disabled><option value="">เลือกหลักสูตรก่อน</option></select>
            </div>
        </div>
        <div class="field">
            <label class="field__label" for="oCourse">รายวิชา<span class="req">*</span></label>
            <select class="select" id="oCourse" disabled aria-describedby="oCourseError oCourseHint"><option value="">เลือกรุ่นหลักสูตรก่อน</option></select>
            <span class="field__hint" id="oCourseHint">แสดงเฉพาะรายวิชาที่ผูกกับรุ่นหลักสูตรนี้ · วิชาที่ตรงกับภาคเรียนขึ้นก่อน</span>
            <span class="field__error" id="oCourseError" hidden></span>
        </div>
        <div class="form-grid">
            <div class="field">
                <label class="field__label" for="oPass">เกณฑ์ผ่าน (%)</label>
                <input class="input" id="oPass" type="number" min="0" max="100" step="0.01" inputmode="decimal" placeholder="เช่น 60 · เว้นว่างได้" aria-describedby="oPassError">
                <span class="field__error" id="oPassError" hidden></span>
            </div>
            <div class="field">
                <label class="field__label" for="oStatus">สถานะ</label>
                <select class="select" id="oStatus">
                    <option value="open">เปิดสอน</option>
                    <option value="closed">ปิดแล้ว</option>
                </select>
            </div>
        </div>

        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="offeringSave">เปิดสอนและไปเพิ่มกลุ่มเรียน</button>
        </div>
    </form>
</div>
<?php endif; ?>
<?php endif; ?>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
