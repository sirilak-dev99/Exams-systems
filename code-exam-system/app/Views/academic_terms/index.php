<?php
// ---------- ค่าพื้นฐาน ----------
$academicTerms = $academicTerms ?? [];
$crumbTitle  = Security::hasPermission('program.manage') ? 'หลักสูตรและรายวิชา' : 'จัดการรายวิชา';
$pageScripts = ['/js/pages/academic-terms.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- สิทธิ์ ----------
$canManage = Security::hasPermission('program.manage');

// ---------- ตัวกรอง ----------
$year   = trim((string)($_GET['academic_year'] ?? ''));
$status = (string)($_GET['status'] ?? '');

// ---------- ข้อความ ----------
$statusLabels = ['active' => 'ภาคปัจจุบัน', 'upcoming' => 'ภาคถัดไป', 'inactive' => 'ปิดใช้งาน', 'archived' => 'จัดเก็บแล้ว'];
$termData = array_map(static function (array $t): array {
    return [
        'id_academic_terms' => (int)$t['id_academic_terms'],
        'academic_year'     => (int)$t['academic_year'],
        'term_no'           => (int)$t['term_no'],
        'start_date'        => $t['start_date'] ?? null,
        'end_date'          => $t['end_date'] ?? null,
        'status'            => (string)$t['status'],
    ];
}, $academicTerms);
?>
<?php $catalogTab = '/academic-terms'; $catalogPart = 'head'; require dirname(__DIR__) . '/includes/catalog-tabs.php'; ?>

<div class="at-page" id="termPage" data-can-manage="<?= $canManage ? '1' : '0' ?>">
    <?php /* ---------- ภาคปัจจุบัน ---------- */ ?>
    <section class="at-now" id="termNow" aria-labelledby="termNowTitle">
        <span class="at-now__icon" aria-hidden="true"><?= ui_icon('calendar', 30) ?></span>
        <div class="at-now__main">
            <span class="at-now__eyebrow" id="termNowEyebrow">ภาคปัจจุบัน</span>
            <h2 id="termNowTitle">—</h2>
            <p class="at-now__dates" id="termNowDates"></p>
        </div>
        <div class="at-now__progress" id="termNowProgress" hidden>
            <div class="at-now__row"><b id="termNowWeek"></b><span id="termNowLeft"></span></div>
            <div class="at-bar" role="progressbar" aria-labelledby="termNowWeek" aria-valuemin="0" aria-valuemax="100" id="termNowBar"><span></span></div>
        </div>
        <?php if ($canManage): ?>
            <button class="btn btn--primary at-now__add" type="button" id="termNewBtn">+ เพิ่มภาคการศึกษา</button>
        <?php endif; ?>
    </section>

    <div class="alert alert--warning" id="termWarn" role="status" hidden></div>

    <?php /* ---------- แท็บและตัวกรอง ---------- */ ?>
    <div class="cat-card">
        <?php $catalogPart = 'tabs'; require dirname(__DIR__) . '/includes/catalog-tabs.php'; ?>

        <?php /* ---------- ตัวกรอง ---------- */ ?>
        <section class="card qb-filters" aria-label="ตัวกรองภาคการศึกษา">
            <label class="qb-filter" for="fYear">
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
                <span class="qb-filter__text"><b>ปีการศึกษา</b><select id="fYear" data-value="<?= Security::escape($year) ?>"><option value="">ทุกปี</option></select></span>
            </label>
            <label class="qb-filter" for="fStatus">
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('tag', 22) ?></span>
                <span class="qb-filter__text"><b>สถานะ</b><select id="fStatus">
                    <option value="">ทุกสถานะ</option>
                    <?php foreach ($statusLabels as $value => $label): ?>
                        <option value="<?= Security::escape($value) ?>"<?= $status === $value ? ' selected' : '' ?>><?= Security::escape($label) ?></option>
                    <?php endforeach; ?>
                </select></span>
            </label>
            <div class="at-chips" id="termChips" aria-live="polite"></div>
        </section>
    </div>

    <?php /* ---------- ตาราง ---------- */ ?>
    <section class="card card--flush" aria-labelledby="termListTitle">
        <div class="card__head ex-head"><h2 id="termListTitle"><?= ui_icon('list', 24) ?> ภาคการศึกษาทั้งหมด</h2></div>
        <div class="table-wrap">
            <table class="table qb-table at-table">
                <thead>
                    <tr>
                        <th scope="col">ภาคการศึกษา</th>
                        <th scope="col">ช่วงเวลา</th>
                        <th scope="col" class="center">ระยะเวลา</th>
                        <th scope="col">สถานะ</th>
                        <?php if ($canManage): ?><th scope="col" class="center">จัดการ</th><?php endif; ?>
                    </tr>
                </thead>
                <tbody id="termRows">
                    <tr><td colspan="<?= $canManage ? 5 : 4 ?>"><div class="empty"><b>กำลังโหลด…</b></div></td></tr>
                </tbody>
            </table>
        </div>
        <div class="ex-foot"><span id="termCount" aria-live="polite"></span></div>
    </section>
</div>

<script type="application/json" id="termData"><?= json_encode($termData, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>

<?php if ($canManage): ?>
<?php /* ---------- ฟอร์มภาคการศึกษา ---------- */ ?>
<div class="modal" id="termModal" role="dialog" aria-modal="true" aria-labelledby="termModalTitle">
    <form class="modal__box" id="termForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="termModalTitle">เพิ่มภาคการศึกษา</h2>
                <p class="muted" id="termModalSub">ปีการศึกษาและภาคเรียนต้องไม่ซ้ำกับภาคที่มีอยู่</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="termFormError" role="alert" hidden><b></b></div>

        <div class="form-grid">
            <div class="field">
                <label class="field__label" for="tYear">ปีการศึกษา (พ.ศ.)<span class="req">*</span></label>
                <input class="input" id="tYear" type="number" min="2500" max="2700" step="1" inputmode="numeric" placeholder="เช่น 2569" aria-describedby="tYearError">
                <span class="field__error" id="tYearError" hidden></span>
            </div>
            <fieldset class="field at-terms">
                <legend class="field__label">ภาคเรียน<span class="req">*</span></legend>
                <div class="at-seg" role="radiogroup">
                    <label><input type="radio" name="tTerm" value="1" checked><span>ภาค 1</span></label>
                    <label><input type="radio" name="tTerm" value="2"><span>ภาค 2</span></label>
                    <label><input type="radio" name="tTerm" value="3"><span>ฤดูร้อน</span></label>
                </div>
            </fieldset>
        </div>
        <div class="form-grid">
            <div class="field">
                <label class="field__label" for="tStart">วันเปิดภาค<span class="req">*</span></label>
                <input class="input" id="tStart" type="date" aria-describedby="tStartError">
                <span class="field__error" id="tStartError" hidden></span>
            </div>
            <div class="field">
                <label class="field__label" for="tEnd">วันปิดภาค<span class="req">*</span></label>
                <input class="input" id="tEnd" type="date" aria-describedby="tEndError">
                <span class="field__error" id="tEndError" hidden></span>
            </div>
        </div>
        <div class="field">
            <label class="field__label" for="tStatus">สถานะ<span class="req">*</span></label>
            <select class="select" id="tStatus" aria-describedby="tStatusHint">
                <?php foreach ($statusLabels as $value => $label): ?>
                    <option value="<?= Security::escape($value) ?>"><?= Security::escape($label) ?></option>
                <?php endforeach; ?>
            </select>
            <span class="field__hint" id="tStatusHint">ภาคปัจจุบันใช้เป็นค่าเริ่มต้นของการเปิดสอนและหน้าหลัก ควรมีเพียงภาคเดียว</span>
        </div>

        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="termSave">บันทึกภาคการศึกษา</button>
        </div>
    </form>
</div>
<?php endif; ?>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
