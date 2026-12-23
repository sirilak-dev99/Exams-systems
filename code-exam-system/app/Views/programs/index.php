<?php
// ---------- ค่าพื้นฐาน ----------
$programs    = $programs ?? [];
if (isset($_GET['new']) && Security::hasPermission('program.manage')) {
    require __DIR__ . '/new.php';
    return;
}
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
$catalogTab = '/programs';
$activePrograms = count(array_filter($programs, static fn ($p) => $p['status'] === 'active'));
?>
<div class="at-page" id="programList">
    <?php $hero = [
        'icon'    => 'school',
        'eyebrow' => 'หลักสูตรทั้งหมด',
        'title'   => count($programs) . ' หลักสูตร',
        'stats'   => [[$activePrograms, 'ใช้งานอยู่', null, 'check'], [array_sum(array_map(static fn ($p) => (int)$p['versions_count'], $programs)), 'ฉบับหลักสูตร', null, 'layers']],
        'add'     => ['programNewBtn', '+ เพิ่มหลักสูตร', 'data-program-new'],
    ]; require dirname(__DIR__) . '/includes/catalog-hero.php'; ?>

    <?php /* ---------- แท็บ ตัวกรอง และตาราง ---------- */ ?>
    <section class="home-sec qbk-sec cat-sheet" aria-labelledby="programListTitle">
        <h2 class="sr-only" id="programListTitle">หลักสูตรทั้งหมด</h2>
        <?php $catalogPart = 'tabs'; require dirname(__DIR__) . '/includes/catalog-tabs.php'; ?>

        <?php if ($programs): ?>
        <?php /* ---------- ตัวกรอง ---------- */ ?>
        <section class="card qb-filters qbk-filters" role="search" aria-label="ตัวกรองหลักสูตร">
            <label class="qb-filter" for="pStatusFilter">
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('tag', 22) ?></span>
                <span class="qb-filter__text"><b>สถานะ</b><select id="pStatusFilter">
                    <option value="">ทุกสถานะ</option>
                    <?php foreach ($statusLabels as $value => $label): ?>
                        <option value="<?= Security::escape($value) ?>"><?= Security::escape($label) ?></option>
                    <?php endforeach; ?>
                </select></span>
            </label>
            <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาหลักสูตร</span><input type="search" id="pSearch" placeholder="ค้นหารหัสหรือชื่อหลักสูตร" autocomplete="off"></label>
        </section>
        <?php endif; ?>
        <?php if (!$programs): ?>
            <div class="empty"><?= ui_icon('inbox', 40) ?><b>ยังไม่มีหลักสูตร</b><span class="muted">กด "+ เพิ่มหลักสูตร" ด้านบนเพื่อเริ่ม</span></div>
        <?php else: ?>
            <div class="table-wrap">
                <table class="table qb-table cat-table cat-table--programs">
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
                    <tbody id="programRows">
                        <?php foreach ($programs as $p): ?>
                            <tr data-program-row="<?= (int)$p['id_programs'] ?>" data-status="<?= Security::escape((string)$p['status']) ?>">
                                <td class="nowrap"><span class="cat-code"><?= Security::escape((string)($p['code'] ?? '') !== '' ? (string)$p['code'] : '—') ?></span></td>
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
            <div class="empty" id="programEmpty" hidden><?= ui_icon('inbox', 40) ?><b>ไม่พบหลักสูตรตามตัวกรอง</b><span class="muted">ลองเปลี่ยนคำค้นหรือกด "ล้างตัวกรอง"</span></div>
        <?php endif; ?>
        <div class="ex-foot"><span id="programCount" aria-live="polite">ทั้งหมด <?= count($programs) ?> หลักสูตร</span></div>
    </section>
</div>
<?php else: ?>
    <?php /* ---------- เส้นทาง ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง">
        <a href="<?= Security::escape($appUrl) ?>/programs">หลักสูตรและรายวิชา</a> ›
        <a id="crumbProgram" href="<?= Security::escape($detailUrl((int)$selected['id_programs'])) ?>" aria-current="page"><?= Security::escape((string)$selected['name']) ?></a>
    </nav>

    <?php /* ---------- หลักสูตรที่เลือก ---------- */ ?>
    <section class="pg-page" id="programPanel" aria-labelledby="programTitle" data-years="<?= (int)($selected['duration_years'] ?? 4) ?>"
         data-id="<?= (int)$selected['id_programs'] ?>"
         data-code="<?= Security::escape((string)$selected['code']) ?>"
         data-name="<?= Security::escape((string)$selected['name']) ?>"
         data-status="<?= Security::escape((string)$selected['status']) ?>">
        <?php /* ---------- แบนเนอร์ ---------- */ ?>
        <div class="home-head nw-head cat-head">
            <div class="nw-head__top" id="programHead">
                <div class="home-head__text">
                    <h1 id="programTitle"><?= Security::escape((string)$selected['name']) ?></h1>
                    <p class="home-head__date cat-head__meta"><span class="badge badge--<?= $selected['status'] === 'active' ? 'active' : Security::escape((string)$selected['status']) ?>"><?= Security::escape($statusLabels[$selected['status']] ?? (string)$selected['status']) ?></span><?php if ((string)($selected['code'] ?? '') !== ''): ?><span>รหัสหลักสูตร <b><?= Security::escape((string)$selected['code']) ?></b></span><?php endif; ?></p>
                </div>
                <div class="qbk-actions">
                    <a class="btn qbk-ghost" id="programDoc" href="#" target="_blank" rel="noopener" hidden><?= ui_icon('file', 18) ?> เล่มหลักสูตร</a>
                    <button class="btn qbk-ghost" type="button" id="programEditBtn"><?= ui_icon('pencil', 18) ?> แก้ไขหลักสูตร</button>
                </div>
            </div>
            <ul class="home-kpis cat-kpis" aria-label="สรุปหลักสูตร">
                <li class="cat-kpi"><span class="home-kpi__icon" aria-hidden="true"><?= ui_icon('layers', 20) ?></span><span class="home-kpi__text"><b id="programSub">—</b><span>ฉบับที่แสดง</span></span></li>
                <li class="cat-kpi"><span class="home-kpi__icon" aria-hidden="true"><?= ui_icon('book', 20) ?></span><span class="home-kpi__text"><b id="pgStatAll">—</b><span id="pgStatAllLabel">รายวิชาในหลักสูตร</span></span></li>
                <li class="cat-kpi"><span class="home-kpi__icon" aria-hidden="true"><?= ui_icon('check', 20) ?></span><span class="home-kpi__text"><b id="pgStatOpen">—</b><span id="pgStatOpenLabel">เปิดสอนภาคนี้</span></span></li>
                <li class="cat-kpi"><span class="home-kpi__icon" aria-hidden="true"><?= ui_icon('calendar', 20) ?></span><span class="home-kpi__text"><b id="pgStatWait">—</b><span>ยังไม่เปิดสอน</span></span></li>
            </ul>
        </div>

        <div class="card card--flush pg-sheet">

        <?php /* ---------- แท็บ ---------- */ ?>
        <div class="pg-tabs">
            <div class="pg-tabs__list" role="tablist" aria-label="ส่วนของหลักสูตร">
                <button type="button" role="tab" id="tabCourses" aria-controls="paneCourses" aria-selected="true"><?= ui_icon('book', 18) ?><span><span id="courseTabLabel">รายวิชาในหลักสูตร</span> <span id="courseTabCount"></span></span></button>
                <button type="button" role="tab" id="tabCohorts" aria-controls="paneCohorts" aria-selected="false" tabindex="-1"><?= ui_icon('users', 18) ?><span>นิสิตตามรุ่น</span></button>
                <button type="button" role="tab" id="tabSettings" aria-controls="paneSettings" aria-selected="false" tabindex="-1"><?= ui_icon('pencil', 18) ?><span>ตั้งค่าหลักสูตร</span></button>
            </div>
        </div>

        <?php /* ---------- แท็บรายวิชา ---------- */ ?>
        <div role="tabpanel" id="paneCourses" aria-labelledby="tabCourses" class="pg-pane">
            <div class="pg-termbar">
                <label class="pg-termbar__label" for="termSelect"><?= ui_icon('calendar', 20) ?> ดูการเปิดสอนของภาค</label>
                <select class="select pg-termbar__select" id="termSelect" data-term="<?= $termId ?: '' ?>"><option value="">กำลังโหลด…</option></select>
                <p class="pg-termbar__hint"><span><b>1</b> ใส่รายวิชา</span> <span><b>2</b> เปิดสอนภาคนี้</span> <span><b>3</b> เพิ่มผู้สอนและนิสิต</span></p>
            </div>

            <?php /* ---------- รายวิชา ---------- */ ?>
            <div class="pg-grouphead">
                <h2 class="pg-sec"><?= ui_icon('book', 22) ?> รายวิชาในหลักสูตร</h2>
                <div class="btn-row pg-grouphead__acts">
                    <?php if (Security::hasPermission('course.manage')): ?>
                        <button class="btn btn--secondary" type="button" id="groupManageBtn"><?= ui_icon('folder', 18) ?> จัดการกลุ่มวิชา</button>
                        <a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/import/courses">นำเข้าจาก Excel</a>
                    <?php endif; ?>
                    <button class="btn btn--primary" type="button" id="courseAddBtn" data-course-add disabled>+ เพิ่มรายวิชาในหลักสูตร</button>
                </div>
            </div>
            <div class="pg-gchips" id="groupChips" role="group" aria-label="กรองตามกลุ่มวิชา" hidden></div>
            <div class="pg-filters">
                <div class="pg-seg" role="group" aria-label="จัดกลุ่มตาราง">
                    <span class="pg-seg__label" aria-hidden="true">จัดกลุ่มตาม</span>
                    <button type="button" data-by="year" aria-pressed="true">ชั้นปี · ภาค</button>
                    <button type="button" data-by="group" aria-pressed="false">กลุ่มวิชา</button>
                </div>
                <label class="sr-only" for="courseYear">ชั้นปี</label>
                <select class="select" id="courseYear"><option value="">ทุกชั้นปี</option></select>
                <label class="sr-only" for="courseSearch">ค้นหารายวิชา</label>
                <input class="input" type="search" id="courseSearch" placeholder="ค้นหารหัส ชื่อวิชา หรือกลุ่มวิชา">
                <p class="panel__count" id="courseCount" aria-live="polite"></p>
            </div>
            <div id="courseTable"><p class="muted">กำลังโหลด…</p></div>
            <template id="pgIcons"><span data-i="file"><?= ui_icon('file', 20) ?></span><span data-i="trash"><?= ui_icon('trash', 20) ?></span><span data-i="upload"><?= ui_icon('upload', 18) ?></span><span data-i="eye"><?= ui_icon('eye', 20) ?></span><span data-i="users"><?= ui_icon('users', 20) ?></span><span data-i="pencil"><?= ui_icon('pencil', 20) ?></span><span data-i="folder"><?= ui_icon('folder', 24) ?></span><span data-i="chev"><?= ui_icon('chev', 20) ?></span><span data-i="plus"><?= ui_icon('file-plus', 24) ?></span><span data-i="school"><?= ui_icon('school', 20) ?></span></template>
        </div>

        <?php /* ---------- แท็บนิสิตตามรุ่น ---------- */ ?>
        <div role="tabpanel" id="paneCohorts" aria-labelledby="tabCohorts" class="pg-pane" hidden>
            <div class="panel__bar">
                <div>
                    <h2 class="pg-sec"><?= ui_icon('users', 22) ?> นิสิตแต่ละรุ่น</h2>
                    <p class="pg-sec__sub">แบ่งตามปีที่เข้าศึกษา · กด "ดูรายชื่อ" เพื่อเปิดรายชื่อนิสิตของรุ่นนั้น</p>
                </div>
                <div class="btn-row">
                    <?php if (Security::hasPermission('user.manage')): ?><a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/import/students">นำเข้ารายชื่อนิสิต</a><?php endif; ?>
                </div>
            </div>
            <template id="cohIcons"><span data-i="users"><?= ui_icon('users', 24) ?></span><span data-i="chev"><?= ui_icon('chev', 20) ?></span></template>
            <div class="alert alert--danger" id="cohError" role="alert" hidden><b></b></div>
            <div class="coh-grid" id="cohRows" aria-live="polite"><div class="empty"><b>กำลังโหลดรุ่นนิสิต…</b></div></div>
        </div>

        <?php /* ---------- แท็บตั้งค่าหลักสูตร ---------- */ ?>
        <div role="tabpanel" id="paneSettings" aria-labelledby="tabSettings" class="pg-pane" hidden>
            <div class="pg-set">
                <?php /* ---------- ข้อมูลหลักสูตร ---------- */ ?>
                <section class="pg-set__sec" aria-labelledby="setInfoTitle">
                    <div class="pg-set__head">
                        <span class="pg-set__icon" aria-hidden="true"><?= ui_icon('school', 22) ?></span>
                        <div><h3 id="setInfoTitle">ข้อมูลหลักสูตร</h3><p>ชื่อ รหัส และสถานะที่แสดงทั่วทั้งระบบ</p></div>
                    </div>
                    <form class="pg-set__form" id="settingsForm" novalidate>
                        <div class="alert alert--danger" id="settingsFormError" role="alert" hidden><b></b></div>
                        <div class="field">
                            <label class="field__label" for="sName">ชื่อหลักสูตร<span class="req">*</span></label>
                            <input class="input" id="sName" name="name" maxlength="150" required value="<?= Security::escape((string)$selected['name']) ?>" aria-describedby="sNameError">
                            <span class="field__error" id="sNameError" hidden></span>
                        </div>
                        <div class="form-grid">
                            <div class="field">
                                <label class="field__label" for="sCode">รหัสหลักสูตร <small>(ไม่บังคับ)</small></label>
                                <input class="input input--code" id="sCode" name="code" maxlength="20" value="<?= Security::escape((string)$selected['code']) ?>" aria-describedby="sCodeHint sCodeError">
                                <span class="field__hint" id="sCodeHint">เว้นว่างได้ ถ้ากรอกต้องไม่ซ้ำกับหลักสูตรอื่น</span>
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
                                <label class="field__label" for="sDuration">ระยะเวลาหลักสูตร (ปี)<span class="req">*</span></label>
                                <input class="input" id="sDuration" name="duration_years" type="number" min="1" max="8" step="1" required value="<?= (int)($selected['duration_years'] ?? 4) ?>" aria-describedby="sDurationHint sDurationError">
                                <span class="field__hint" id="sDurationHint">ใช้กำหนดชั้นปีที่บันทึกจบการศึกษาได้</span>
                                <span class="field__error" id="sDurationError" hidden></span>
                            </div>
                        </div>
                        <div class="pg-set__foot">
                            <button class="btn btn--ghost" type="reset">คืนค่าเดิม</button>
                            <button class="btn btn--primary" type="submit">บันทึกการเปลี่ยนแปลง</button>
                        </div>
                    </form>
                </section>

                <?php /* ---------- ฉบับหลักสูตร ---------- */ ?>
                <section class="pg-set__sec" aria-labelledby="setVerTitle">
                    <div class="pg-set__head">
                        <span class="pg-set__icon" aria-hidden="true"><?= ui_icon('layers', 22) ?></span>
                        <div><h3 id="setVerTitle">ฉบับหลักสูตร</h3><p>หลักสูตรปรับปรุงให้เพิ่มเป็นฉบับใหม่</p></div>
                        <button class="btn btn--secondary btn--sm pg-set__add" type="button" id="versionAddBtn">+ เพิ่มฉบับ</button>
                    </div>
                    <div class="field">
                        <label class="field__label" for="sVersion">ฉบับที่แสดงในหน้านี้</label>
                        <select class="select" id="sVersion" disabled><option value="">ยังไม่มีฉบับ</option></select>
                    </div>
                    <ul class="pg-versions" id="settingsVersions" aria-live="polite"></ul>
                    <p class="pg-dochint">เล่มหลักสูตร (มคอ.2) แนบได้ฉบับละ 1 ไฟล์ · PDF หรือ Word ไม่เกิน 20 MB</p>
                    <input class="sr-only" type="file" id="versionDoc" accept=".pdf,.doc,.docx" tabindex="-1" aria-label="เลือกไฟล์เล่มหลักสูตร">
                </section>
            </div>

            <?php /* ---------- ลบหลักสูตร ---------- */ ?>
            <div class="pg-delete">
                <span class="pg-delete__icon" aria-hidden="true"><?= ui_icon('trash', 20) ?></span>
                <div class="pg-delete__text">
                    <b>ลบหลักสูตร</b>
                    <p id="deleteHint">ลบแล้วกู้คืนไม่ได้</p>
                    <p class="field__error" id="deleteError" role="alert" hidden></p>
                </div>
                <button class="btn btn--danger-outline btn--sm" type="button" id="programDeleteBtn">ลบหลักสูตร</button>
            </div>
        </div>
        </div>
    </section>

    <?php /* ---------- จัดการกลุ่มวิชา ---------- */ ?>
    <div class="modal" id="groupManageModal" role="dialog" aria-modal="true" aria-labelledby="groupManageTitle">
        <div class="modal__box modal__box--sm">
            <div class="modal__head">
                <div class="grow">
                    <h2 id="groupManageTitle">จัดการกลุ่มวิชา</h2>
                    <p class="muted">กลุ่มวิชาใช้ร่วมกันทุกหลักสูตร · แก้ชื่อแล้วจะเปลี่ยนทุกที่</p>
                </div>
                <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
            </div>
            <form class="pg-gadd" id="groupNewForm" novalidate>
                <label class="sr-only" for="gNewName">ชื่อกลุ่มวิชาใหม่</label>
                <input class="input" id="gNewName" maxlength="100" autocomplete="off" placeholder="ชื่อกลุ่มใหม่ เช่น กลุ่มวิชาชีพ" aria-describedby="gNewNameError">
                <button class="btn btn--primary" type="submit">+ เพิ่มกลุ่ม</button>
                <span class="field__error" id="gNewNameError" hidden></span>
            </form>
            <div class="alert alert--danger" id="groupManageError" role="alert" hidden><b></b></div>
            <ul class="pg-glist" id="groupList" aria-live="polite"></ul>
            <p class="pg-glist__note">ลบได้เฉพาะกลุ่มที่ยังไม่มีรายวิชา · ย้ายรายวิชาไปกลุ่มอื่นได้จากปุ่มแก้ไขรายวิชา</p>
            <div class="modal__foot">
                <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
            </div>
        </div>
    </div>

    <?php /* ---------- รายชื่อนิสิตในรุ่น ---------- */ ?>
    <div class="modal" id="cohModal" role="dialog" aria-modal="true" aria-labelledby="cohModalTitle">
        <div class="modal__box coh-modal">
            <div class="modal__head">
                <div class="grow">
                    <h2 id="cohModalTitle">รายชื่อนิสิต</h2>
                    <p class="muted" id="cohModalSub"></p>
                </div>
                <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
            </div>
            <div class="coh-modal__bar">
                <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="cohSearch" placeholder="ค้นหารหัสหรือชื่อนิสิต" autocomplete="off"></label>
                <label class="sr-only" for="cohStatus">สถานะ</label>
                <select class="select" id="cohStatus"><option value="">ทุกสถานะ</option></select>
            </div>
            <p class="panel__count" id="cohCount" aria-live="polite"></p>
            <div class="table-wrap coh-modal__list">
                <table class="table">
                    <thead><tr><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-สกุล</th><th scope="col" class="center">ชั้นปี</th><th scope="col">สถานะ</th></tr></thead>
                    <tbody id="cohMembers"></tbody>
                </table>
            </div>
            <div class="modal__foot">
                <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
            </div>
        </div>
    </div>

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
