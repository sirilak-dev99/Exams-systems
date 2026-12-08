<?php
// ---------- ค่าพื้นฐาน ----------
$programs    = $programs ?? [];
$crumbTitle  = 'หลักสูตรและรายวิชา';
$pageScripts = ['/js/pages/programs.js', '/js/pages/program-cohorts.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ข้อความ ----------
$statusLabels = ['active' => 'ใช้งาน', 'inactive' => 'ปิดใช้งาน', 'archived' => 'จัดเก็บแล้ว'];

// ---------- หลักสูตรที่เลือก ----------
$selectedId = (int)($_GET['program'] ?? 0);
$selected   = null;
foreach ($programs as $p) {
    if ((int)$p['id_programs'] === $selectedId) {
        $selected = $p;
        break;
    }
}
$termId    = (int)($_GET['term'] ?? 0);
$detailUrl = static fn (int $id, string $tab = ''): string => $appUrl . '/programs?' . http_build_query(array_filter(['program' => $id, 'term' => $termId ?: null, 'tab' => $tab ?: null]));
?>
<?php if (!$selected): ?>
<?php /* ---------- รายการหลักสูตร ---------- */ ?>
<?php
$catalogTab = '/programs'; $catalogPart = 'head'; require dirname(__DIR__) . '/includes/catalog-tabs.php';
$activePrograms = count(array_filter($programs, static fn ($p) => $p['status'] === 'active'));
?>
<div class="at-page" id="programList">
    <?php $hero = [
        'icon'    => 'school',
        'eyebrow' => 'หลักสูตร',
        'title'   => count($programs) . ' หลักสูตร',
        'sub'     => 'กดชื่อหลักสูตรเพื่อดูรายวิชา การเปิดสอนแต่ละภาค และนิสิตแต่ละรุ่น',
        'stats'   => [[$activePrograms, 'ใช้งานอยู่'], [array_sum(array_map(static fn ($p) => (int)$p['versions_count'], $programs)), 'ฉบับหลักสูตร']],
        'add'     => ['programNewBtn', '+ เพิ่มหลักสูตร', 'data-program-new'],
    ]; require dirname(__DIR__) . '/includes/catalog-hero.php'; ?>

    <?php $catalogPart = 'tabs'; require dirname(__DIR__) . '/includes/catalog-tabs.php'; ?>

    <section class="card card--flush" aria-labelledby="programListTitle">
        <div class="card__head ex-head"><h2 id="programListTitle"><?= ui_icon('school', 24) ?> หลักสูตรทั้งหมด</h2></div>
        <?php if (!$programs): ?>
            <div class="empty"><?= ui_icon('inbox', 40) ?><b>ยังไม่มีหลักสูตร</b><span class="muted">กด "+ เพิ่มหลักสูตร" ด้านบนเพื่อเริ่ม</span></div>
        <?php else: ?>
            <div class="table-wrap">
                <table class="table qb-table">
                    <thead>
                        <tr>
                            <th scope="col">รหัส</th>
                            <th scope="col">ชื่อหลักสูตร</th>
                            <th scope="col">ฉบับที่ใช้</th>
                            <th scope="col" class="num">รายวิชา</th>
                            <th scope="col">สถานะ</th>
                            <th scope="col" class="center">จัดการ</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach ($programs as $p): ?>
                            <tr data-program-row="<?= (int)$p['id_programs'] ?>">
                                <td class="nowrap"><span class="cat-code"><?= Security::escape((string)$p['code']) ?></span></td>
                                <td class="course-cell"><a class="course-cell__link" href="<?= Security::escape($detailUrl((int)$p['id_programs'])) ?>"><?= Security::escape((string)$p['name']) ?></a><small><?= (int)$p['versions_count'] ?> ฉบับ</small></td>
                                <td class="nowrap" data-cell="version"><?= (int)$p['versions_count'] ? '…' : '<span class="muted">ยังไม่มีฉบับ</span>' ?></td>
                                <td class="num nowrap" data-cell="courses"><?= (int)$p['versions_count'] ? '…' : '—' ?></td>
                                <td><span class="badge badge--<?= $p['status'] === 'active' ? 'active' : Security::escape((string)$p['status']) ?>"><?= Security::escape($statusLabels[$p['status']] ?? (string)$p['status']) ?></span></td>
                                <td class="qb-actions">
                                    <a class="qb-act" href="<?= Security::escape($detailUrl((int)$p['id_programs'])) ?>" title="ดูหลักสูตร" aria-label="ดูหลักสูตร <?= Security::escape((string)$p['name']) ?>"><?= ui_icon('eye', 20) ?></a>
                                    <a class="qb-act" href="<?= Security::escape($detailUrl((int)$p['id_programs'], 'settings')) ?>" title="ตั้งค่าหลักสูตร" aria-label="ตั้งค่าหลักสูตร <?= Security::escape((string)$p['name']) ?>"><?= ui_icon('pencil', 20) ?></a>
                                </td>
                            </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
        <?php endif; ?>
        <div class="ex-foot"><span>ทั้งหมด <?= count($programs) ?> หลักสูตร</span></div>
    </section>
</div>
<?php else: ?>
    <?php /* ---------- เส้นทาง ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง">
        <a href="<?= Security::escape($appUrl) ?>/programs">← หลักสูตรและรายวิชา</a> › <span aria-current="page"><?= Security::escape((string)$selected['name']) ?></span>
    </nav>

    <?php /* ---------- หลักสูตรที่เลือก ---------- */ ?>
    <section class="card panel pg" id="programPanel"
             data-id="<?= (int)$selected['id_programs'] ?>"
             data-code="<?= Security::escape((string)$selected['code']) ?>"
             data-name="<?= Security::escape((string)$selected['name']) ?>"
             data-status="<?= Security::escape((string)$selected['status']) ?>">
        <div class="pg-head">
            <span class="pg-head__icon" aria-hidden="true"><?= ui_icon('school', 28) ?></span>
            <div class="pg-head__text">
                <h1 class="pg-title"><?= Security::escape((string)$selected['name']) ?> <span class="badge badge--<?= $selected['status'] === 'active' ? 'active' : Security::escape((string)$selected['status']) ?>"><?= Security::escape($statusLabels[$selected['status']] ?? (string)$selected['status']) ?></span></h1>
                <p id="programSub">รหัส <?= Security::escape((string)$selected['code']) ?></p>
            </div>
        </div>

        <?php /* ---------- ลำดับงาน ---------- */ ?>
        <ol class="pg-steps" aria-label="ลำดับการจัดรายวิชา">
            <li><b>1</b><span><strong>ใส่รายวิชาในหลักสูตร</strong>วิชาที่หลักสูตรนี้สอน แยกตามชั้นปีและภาค</span></li>
            <li><b>2</b><span><strong>เปิดสอนในภาคการศึกษา</strong>กด "เปิดสอนภาคนี้" ที่รายวิชา</span></li>
            <li><b>3</b><span><strong>จัดกลุ่มเรียนและผู้สอน</strong>กดไอคอน <?= ui_icon('users', 16) ?> แล้วเพิ่มอาจารย์และนิสิต</span></li>
        </ol>

        <div class="subtabs" role="tablist" aria-label="ส่วนของหลักสูตร">
            <button type="button" role="tab" id="tabCourses" aria-controls="paneCourses" aria-selected="true">รายวิชาในหลักสูตร <span id="courseTabCount"></span></button>
            <button type="button" role="tab" id="tabCohorts" aria-controls="paneCohorts" aria-selected="false" tabindex="-1">นิสิตตามรุ่น</button>
            <button type="button" role="tab" id="tabSettings" aria-controls="paneSettings" aria-selected="false" tabindex="-1">ตั้งค่าหลักสูตร</button>
        </div>

        <?php /* ---------- แท็บรายวิชา ---------- */ ?>
        <div role="tabpanel" id="paneCourses" aria-labelledby="tabCourses" class="pg-pane">
            <div class="pg-term">
                <span class="pg-term__label" id="termLabel">ดูการเปิดสอนของภาค</span>
                <div class="pills" role="radiogroup" aria-labelledby="termLabel" id="termPills" data-term="<?= $termId ?: '' ?>">
                    <span class="muted">กำลังโหลด…</span>
                </div>
            </div>
            <div class="ed-stats pg-stats">
                <div><b id="pgStatAll">—</b><span>รายวิชาในหลักสูตร</span></div>
                <div><b id="pgStatOpen">—</b><span>เปิดสอนภาคนี้</span></div>
                <div><b id="pgStatWait">—</b><span>ยังไม่เปิดสอนภาคนี้</span></div>
            </div>
            <div class="panel__bar">
                <div class="row">
                    <label class="sr-only" for="courseYear">ชั้นปี</label>
                    <select class="select" id="courseYear"><option value="">ทุกชั้นปี</option></select>
                    <label class="sr-only" for="courseSearch">ค้นหารายวิชา</label>
                    <input class="input" type="search" id="courseSearch" placeholder="ค้นหารหัสหรือชื่อวิชา">
                </div>
                <div class="btn-row">
                    <?php if (Security::hasPermission('course.manage')): ?><a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/import/courses">นำเข้าจาก Excel</a><?php endif; ?>
                    <button class="btn btn--primary" type="button" id="courseAddBtn" disabled>+ เพิ่มรายวิชาในหลักสูตร</button>
                </div>
            </div>
            <p class="panel__count" id="courseCount" aria-live="polite"></p>
            <div id="courseTable"><p class="muted">กำลังโหลด…</p></div>
            <template id="pgIcons"><span data-i="eye"><?= ui_icon('eye', 20) ?></span><span data-i="users"><?= ui_icon('users', 20) ?></span><span data-i="pencil"><?= ui_icon('pencil', 20) ?></span></template>
        </div>

        <?php /* ---------- แท็บนิสิตตามรุ่น ---------- */ ?>
        <div role="tabpanel" id="paneCohorts" aria-labelledby="tabCohorts" hidden>
            <div class="panel__bar">
                <span class="muted">แต่ละการ์ดคือนิสิต 1 รุ่น (ตามปีที่เข้าศึกษา)</span>
                <div class="btn-row">
                    <?php if (Security::hasPermission('user.manage')): ?><a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/import/students">นำเข้ารายชื่อนิสิต</a><?php endif; ?>
                </div>
            </div>
            <div class="alert alert--danger" id="cohError" role="alert" hidden><b></b></div>
            <div class="coh-grid" id="cohRows" aria-live="polite"><div class="empty"><b>กำลังโหลดรุ่นนิสิต…</b></div></div>
        </div>

        <?php /* ---------- แท็บตั้งค่าหลักสูตร ---------- */ ?>
        <div role="tabpanel" id="paneSettings" aria-labelledby="tabSettings" hidden>
            <form class="settings-form" id="settingsForm" novalidate>
                <div class="alert alert--danger" id="settingsFormError" role="alert" hidden><b></b></div>
                <div class="form-grid form-grid--4">
                    <div class="field">
                        <label class="field__label" for="sName">ชื่อหลักสูตร<span class="req">*</span></label>
                        <input class="input" id="sName" name="name" maxlength="150" required value="<?= Security::escape((string)$selected['name']) ?>" aria-describedby="sNameError">
                        <span class="field__error" id="sNameError" hidden></span>
                    </div>
                    <div class="field">
                        <label class="field__label" for="sCode">รหัสหลักสูตร<span class="req">*</span></label>
                        <input class="input" id="sCode" name="code" maxlength="20" required value="<?= Security::escape((string)$selected['code']) ?>" aria-describedby="sCodeError">
                        <span class="field__error" id="sCodeError" hidden></span>
                    </div>
                    <div class="field">
                        <label class="field__label" for="sStatus">สถานะหลักสูตร</label>
                        <select class="select" id="sStatus" name="status">
                            <?php foreach ($statusLabels as $value => $label): ?>
                                <option value="<?= Security::escape($value) ?>"<?= $selected['status'] === $value ? ' selected' : '' ?>><?= Security::escape($label) ?></option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                    <div class="field">
                        <label class="field__label" for="sVersion">ฉบับหลักสูตร (ฉบับที่)</label>
                        <select class="select" id="sVersion" disabled><option value="">ยังไม่มีฉบับ</option></select>
                        <button class="link-btn link-btn--start" type="button" id="versionAddBtn">+ เพิ่มฉบับใหม่</button>
                    </div>
                </div>
                <div class="btn-row btn-row--end settings-form__foot">
                    <button class="btn btn--ghost" type="reset">คืนค่าเดิม</button>
                    <button class="btn btn--primary" type="submit">บันทึกการเปลี่ยนแปลง</button>
                </div>
            </form>

            <div class="danger-zone">
                <div>
                    <b>ลบหลักสูตร</b>
                    <p>ลบได้เฉพาะหลักสูตรที่ยังไม่มีฉบับหลักสูตร · ถ้ามีแล้วให้เปลี่ยนสถานะเป็น "ปิดใช้งาน" แทน</p>
                    <p class="field__error" id="deleteError" role="alert" hidden></p>
                </div>
                <button class="btn btn--danger-outline" type="button" id="programDeleteBtn">ลบหลักสูตร</button>
            </div>
        </div>
    </section>

    <?php /* ---------- ฟอร์มเพิ่มฉบับ ---------- */ ?>
    <div class="modal" id="versionModal" role="dialog" aria-modal="true" aria-labelledby="versionModalTitle">
        <form class="modal__box" id="versionForm" novalidate>
            <div class="modal__head">
                <div class="grow">
                    <h2 id="versionModalTitle">เพิ่มฉบับหลักสูตร</h2>
                    <p class="muted"><?= Security::escape((string)$selected['name']) ?></p>
                </div>
                <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
            </div>
            <div class="alert alert--danger" id="versionFormError" role="alert" hidden><b></b></div>
            <div id="versionList" aria-live="polite"></div>
            <div class="form-grid">
                <div class="field">
                    <label class="field__label" for="vNo">ฉบับที่<span class="req">*</span></label>
                    <input class="input" id="vNo" name="version_no" type="number" min="1" step="1" required aria-describedby="vNoError">
                    <span class="field__error" id="vNoError" hidden></span>
                </div>
                <div class="field">
                    <label class="field__label" for="vStatus">สถานะ</label>
                    <select class="select" id="vStatus" name="status">
                        <?php foreach ($statusLabels as $value => $label): ?>
                            <option value="<?= Security::escape($value) ?>"><?= Security::escape($label) ?></option>
                        <?php endforeach; ?>
                    </select>
                </div>
                <div class="field">
                    <label class="field__label" for="vFrom">เริ่มใช้</label>
                    <input class="input" id="vFrom" name="effective_from" type="date">
                </div>
                <div class="field">
                    <label class="field__label" for="vTo">สิ้นสุด</label>
                    <input class="input" id="vTo" name="effective_to" type="date" aria-describedby="vToError">
                    <span class="field__error" id="vToError" hidden></span>
                </div>
            </div>
            <div class="modal__foot">
                <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
                <button class="btn btn--primary" type="submit">เพิ่มฉบับ</button>
            </div>
        </form>
    </div>
<?php endif; ?>

<?php /* ---------- ฟอร์มเพิ่มหลักสูตร ---------- */ ?>
<div class="modal" id="programModal" role="dialog" aria-modal="true" aria-labelledby="programModalTitle" aria-describedby="programModalSub">
    <form class="modal__box sheet" id="programForm" novalidate>
        <div class="sheet__head">
            <span class="sheet__icon" aria-hidden="true"><?= ui_icon('school', 28) ?></span>
            <div class="grow">
                <h2 id="programModalTitle">เพิ่มหลักสูตรใหม่</h2>
                <p id="programModalSub">สร้างหลักสูตรพร้อมฉบับแรก แล้วเลือกว่าจะเริ่มรายวิชาอย่างไร</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>

        <div class="sheet__body">
            <div class="alert alert--danger" id="programFormError" role="alert" hidden><b></b></div>

            <?php /* ---------- 1. ข้อมูลหลักสูตร ---------- */ ?>
            <section class="sheet__section" aria-labelledby="pSecInfo">
                <div class="sheet__section-head">
                    <span class="form-section__num" aria-hidden="true">1</span>
                    <h3 id="pSecInfo">ข้อมูลหลักสูตร</h3>
                </div>
                <div class="field">
                    <label class="field__label" for="pName">ชื่อหลักสูตร<span class="req">*</span></label>
                    <input class="input" id="pName" name="name" maxlength="150" required autocomplete="off" placeholder="เช่น หลักสูตรพยาบาลศาสตรบัณฑิต (หลักสูตรปรับปรุง พ.ศ. 2570)" aria-describedby="pNameError">
                    <span class="field__error" id="pNameError" hidden></span>
                </div>
                <div class="sheet__grid">
                    <div class="field">
                        <label class="field__label" for="pCode">รหัสหลักสูตร<span class="req">*</span></label>
                        <input class="input input--code" id="pCode" name="code" maxlength="20" required autocomplete="off" placeholder="เช่น BNS" aria-describedby="pCodeHint pCodeError">
                        <span class="field__hint" id="pCodeHint">ไม่ซ้ำกับหลักสูตรอื่น</span>
                        <span class="field__error" id="pCodeError" hidden></span>
                    </div>
                    <div class="field">
                        <label class="field__label" for="pStatus">สถานะหลักสูตร</label>
                        <select class="select" id="pStatus" name="status">
                            <?php foreach ($statusLabels as $value => $label): ?>
                                <option value="<?= Security::escape($value) ?>"><?= Security::escape($label) ?></option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                    <div class="field">
                        <label class="field__label" for="pVersionNo">ฉบับหลักสูตร (ฉบับที่)<span class="req">*</span></label>
                        <input class="input" id="pVersionNo" name="version_no" type="number" min="1" step="1" value="1" required aria-describedby="pVersionNoError">
                        <span class="field__error" id="pVersionNoError" hidden></span>
                    </div>
                </div>
            </section>

            <?php /* ---------- 2. รายวิชาเริ่มต้น ---------- */ ?>
            <section class="sheet__section" aria-labelledby="pSecCourses">
                <div class="sheet__section-head">
                    <span class="form-section__num" aria-hidden="true">2</span>
                    <h3 id="pSecCourses">รายวิชาเริ่มต้น</h3>
                </div>
                <fieldset class="picks">
                    <legend class="sr-only">รายวิชาเริ่มต้น</legend>
                    <label class="pick">
                        <input type="radio" name="start" value="empty" checked>
                        <span class="pick__icon" aria-hidden="true"><?= ui_icon('file-plus', 24) ?></span>
                        <span class="pick__body">
                            <b>เริ่มจากหลักสูตรว่าง</b>
                            <small>เพิ่มรายวิชาเองทีหลัง หรือนำเข้าจาก Excel</small>
                        </span>
                    </label>
                    <label class="pick">
                        <input type="radio" name="start" value="copy"<?= $programs ? '' : ' disabled' ?>>
                        <span class="pick__icon" aria-hidden="true"><?= ui_icon('layers', 24) ?></span>
                        <span class="pick__body">
                            <b>คัดลอกรายวิชาจากหลักสูตรเดิม</b>
                            <small><?= $programs ? 'เหมาะกับหลักสูตรปรับปรุง · แก้ไขรายวิชาได้ภายหลัง' : 'ยังไม่มีหลักสูตรเดิมให้คัดลอก' ?></small>
                        </span>
                    </label>
                </fieldset>
                <div class="sheet__panel" id="pCopyFields" hidden>
                    <div class="form-grid">
                        <div class="field">
                            <label class="field__label" for="pSrcProgram">คัดลอกจากหลักสูตร<span class="req">*</span></label>
                            <select class="select" id="pSrcProgram" aria-describedby="pSrcProgramError">
                                <option value="">เลือกหลักสูตร</option>
                                <?php foreach ($programs as $p): ?>
                                    <option value="<?= (int)$p['id_programs'] ?>"><?= Security::escape((string)$p['code']) ?> · <?= Security::escape((string)$p['name']) ?></option>
                                <?php endforeach; ?>
                            </select>
                            <span class="field__error" id="pSrcProgramError" hidden></span>
                        </div>
                        <div class="field">
                            <label class="field__label" for="pSrcVersion">ฉบับที่ใช้คัดลอก<span class="req">*</span></label>
                            <select class="select" id="pSrcVersion" disabled aria-describedby="pSrcVersionHint pSrcVersionError">
                                <option value="">เลือกหลักสูตรก่อน</option>
                            </select>
                            <span class="field__error" id="pSrcVersionError" hidden></span>
                        </div>
                    </div>
                    <p class="sheet__note" id="pSrcVersionHint" aria-live="polite"></p>
                </div>
            </section>
        </div>

        <div class="sheet__foot">
            <span class="sheet__req"><span class="req">*</span> จำเป็นต้องกรอก</span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit">บันทึกหลักสูตร</button>
        </div>
    </form>
</div>

<?php /* ---------- ฟอร์มรายวิชา ---------- */ ?>
<div class="modal" id="courseModal" role="dialog" aria-modal="true" aria-labelledby="courseModalTitle">
    <form class="modal__box course-form" id="courseForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="courseModalTitle">เพิ่มรายวิชา</h2>
                <p class="muted" id="courseModalSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="courseFormError" role="alert" hidden><b></b></div>
        <input type="hidden" name="binding_id" value="">
        <input type="hidden" name="course_id" value="">

        <fieldset class="pills" id="courseModeGroup">
            <legend class="sr-only">วิธีเพิ่มรายวิชา</legend>
            <label class="pill"><input type="radio" name="mode" value="new" checked> สร้างรายวิชาใหม่</label>
            <label class="pill"><input type="radio" name="mode" value="existing"> เลือกรายวิชาที่มีในระบบ</label>
        </fieldset>

        <div class="field" id="courseExistingField" hidden>
            <label class="field__label" for="cExisting">รายวิชา<span class="req">*</span></label>
            <select class="select" id="cExisting" name="existing" aria-describedby="cExistingError"></select>
            <span class="field__error" id="cExistingError" hidden></span>
        </div>

        <h3 class="course-form__sec" id="courseInfoHead">ข้อมูลรายวิชา <small>ใช้ร่วมกันทุกหลักสูตร</small></h3>
        <div class="form-grid course-form__top" id="courseNewFields">
            <div class="field">
                <label class="field__label" for="cCode">รหัสวิชา<span class="req">*</span></label>
                <input class="input" id="cCode" name="code" maxlength="20" autocomplete="off" aria-describedby="cCodeError">
                <span class="field__error" id="cCodeError" hidden></span>
            </div>
            <div class="field">
                <label class="field__label" for="cName">ชื่อวิชา<span class="req">*</span></label>
                <input class="input" id="cName" name="name" maxlength="150" autocomplete="off" aria-describedby="cNameError">
                <span class="field__error" id="cNameError" hidden></span>
            </div>
        </div>

        <div class="field" id="courseGroupField">
            <label class="field__label" for="cGroup">กลุ่มวิชา<span class="req">*</span></label>
            <select class="select" id="cGroup" name="course_groups_id" aria-describedby="cGroupError"></select>
            <span class="field__error" id="cGroupError" hidden></span>
        </div>

        <h3 class="course-form__sec">ในหลักสูตรนี้ <small>ชั้นปีและภาคที่เรียนตามแผนการศึกษา</small></h3>
        <div class="form-grid">
            <div class="field">
                <label class="field__label" for="cYear">ชั้นปี</label>
                <select class="select" id="cYear" name="year_level">
                    <option value="">ไม่ระบุ</option>
                    <?php for ($y = 1; $y <= 6; $y++): ?><option value="<?= $y ?>">ปี <?= $y ?></option><?php endfor; ?>
                </select>
            </div>
            <div class="field">
                <label class="field__label" for="cSemester">ภาคเรียน</label>
                <select class="select" id="cSemester" name="semester_no">
                    <option value="">ไม่ระบุ</option>
                    <?php for ($s = 1; $s <= 3; $s++): ?><option value="<?= $s ?>">ภาค <?= $s ?></option><?php endfor; ?>
                </select>
            </div>
        </div>

        <div class="modal__foot modal__foot--split">
            <button class="btn btn--danger-outline" type="button" id="courseRemoveBtn" hidden>นำออกจากหลักสูตร</button>
            <span class="grow"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit">บันทึกรายวิชา</button>
        </div>
    </form>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
