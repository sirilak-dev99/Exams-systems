<?php
// ---------- ค่าพื้นฐาน ----------
$academicTerms = $academicTerms ?? [];
$crumbTitle  = 'หลักสูตรและรายวิชา';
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
<?php $catalogTab = '/academic-terms'; require dirname(__DIR__) . '/includes/catalog-tabs.php'; ?>

<section class="card card--flush" id="termPage" data-can-manage="<?= $canManage ? '1' : '0' ?>">
    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <div class="toolbar" role="search">
        <div class="field field--sm">
            <label class="field__label" for="fYear">ปีการศึกษา (พ.ศ.)</label>
            <input class="input" id="fYear" type="number" min="2500" step="1" value="<?= Security::escape($year) ?>" placeholder="เช่น 2569">
        </div>
        <div class="field field--sm">
            <label class="field__label" for="fStatus">สถานะ</label>
            <select class="select" id="fStatus">
                <option value="">ทุกสถานะ</option>
                <?php foreach ($statusLabels as $value => $label): ?>
                    <option value="<?= Security::escape($value) ?>"<?= $status === $value ? ' selected' : '' ?>><?= Security::escape($label) ?></option>
                <?php endforeach; ?>
            </select>
        </div>
        <?php if ($canManage): ?>
            <button class="btn btn--primary" type="button" id="termNewBtn">+ เพิ่มภาคการศึกษา</button>
        <?php endif; ?>
    </div>

    <div class="alert alert--warning at-warn" id="termWarn" role="status" hidden></div>

    <?php /* ---------- ตาราง ---------- */ ?>
    <div class="table-wrap">
        <table class="table">
            <thead>
                <tr>
                    <th scope="col">ภาค/ปีการศึกษา</th>
                    <th scope="col">วันเปิดภาค</th>
                    <th scope="col">วันปิดภาค</th>
                    <th scope="col">ระยะเวลา</th>
                    <th scope="col">สถานะ</th>
                    <?php if ($canManage): ?><th scope="col" class="center">จัดการ</th><?php endif; ?>
                </tr>
            </thead>
            <tbody id="termRows">
                <?php foreach ($academicTerms as $t): ?>
                    <tr>
                        <td class="nowrap"><b>ภาค <?= (int)$t['term_no'] ?>/<?= (int)$t['academic_year'] ?></b></td>
                        <td class="nowrap"><?= Security::escape(thai_date($t['start_date'] ?? null)) ?></td>
                        <td class="nowrap"><?= Security::escape(thai_date($t['end_date'] ?? null)) ?></td>
                        <td></td>
                        <td><span class="badge badge--<?= Security::escape((string)$t['status']) ?>"><?= Security::escape($statusLabels[$t['status']] ?? (string)$t['status']) ?></span></td>
                        <?php if ($canManage): ?><td></td><?php endif; ?>
                    </tr>
                <?php endforeach; ?>
            </tbody>
        </table>
    </div>
    <div class="table-foot" id="termCount" aria-live="polite">ทั้งหมด <?= count($academicTerms) ?> ภาคการศึกษา</div>
</section>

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
