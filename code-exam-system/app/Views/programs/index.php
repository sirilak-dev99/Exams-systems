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
$groupSel  = (string)($_GET['group'] ?? '');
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

    <?php /* ---------- แท็บและตัวกรอง ---------- */ ?>
    <div class="cat-card">
        <?php $catalogPart = 'tabs'; require dirname(__DIR__) . '/includes/catalog-tabs.php'; ?>

        <?php if ($programs): ?>
        <?php /* ---------- ตัวกรอง ---------- */ ?>
        <section class="card qb-filters" role="search" aria-label="ตัวกรองหลักสูตร">
            <label class="qb-filter" for="pStatusFilter">
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('tag', 22) ?></span>
                <span class="qb-filter__text"><b>สถานะ</b><select id="pStatusFilter">
                    <option value="">ทุกสถานะ</option>
                    <?php foreach ($statusLabels as $value => $label): ?>
                        <option value="<?= Security::escape($value) ?>"><?= Security::escape($label) ?></option>
                    <?php endforeach; ?>
                </select></span>
            </label>
        </section>
        <?php endif; ?>
    </div>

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
                    <tbody id="programRows">
                        <?php foreach ($programs as $p): ?>
                            <tr data-program-row="<?= (int)$p['id_programs'] ?>" data-status="<?= Security::escape((string)$p['status']) ?>">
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
            <div class="empty" id="programEmpty" hidden><?= ui_icon('inbox', 40) ?><b>ไม่พบหลักสูตรที่มีสถานะนี้</b><span class="muted">เลือก "ทุกสถานะ" เพื่อดูทั้งหมด</span></div>
        <?php endif; ?>
        <div class="ex-foot"><span id="programCount" aria-live="polite">ทั้งหมด <?= count($programs) ?> หลักสูตร</span></div>
    </section>
</div>
<?php else: ?>
    <?php /* ---------- เส้นทาง ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง">
        <a href="<?= Security::escape($appUrl) ?>/programs">หลักสูตรและรายวิชา</a> ›
        <a id="crumbProgram" href="<?= Security::escape($detailUrl((int)$selected['id_programs'])) ?>"><?= Security::escape((string)$selected['name']) ?></a><span id="crumbGroup" hidden> › <span aria-current="page"></span></span>
    </nav>

    <?php /* ---------- หลักสูตรที่เลือก ---------- */ ?>
    <section class="card card--flush pg-sheet" id="programPanel" aria-labelledby="programTitle" data-years="<?= (int)($selected['duration_years'] ?? 4) ?>"
         data-id="<?= (int)$selected['id_programs'] ?>"
         data-code="<?= Security::escape((string)$selected['code']) ?>"
         data-name="<?= Security::escape((string)$selected['name']) ?>"
         data-status="<?= Security::escape((string)$selected['status']) ?>">
        <header class="pg-detail">
            <div id="programHead">
            <div class="pg-detail__top">
                <a class="pg-detail__back" href="<?= Security::escape($appUrl) ?>/programs"><?= ui_icon('chev', 18) ?> กลับไปรายการหลักสูตร</a>
                <span class="pg-detail__kind"><?= ui_icon('file', 16) ?> รายละเอียดหลักสูตร</span>
            </div>
            <div class="pg-detail__head">
                <span class="pg-detail__icon" aria-hidden="true"><?= ui_icon('school', 28) ?></span>
                <div class="pg-detail__title">
                    <h1 id="programTitle"><?= Security::escape((string)$selected['name']) ?></h1>
                    <p><span class="badge badge--<?= $selected['status'] === 'active' ? 'active' : Security::escape((string)$selected['status']) ?>"><?= Security::escape($statusLabels[$selected['status']] ?? (string)$selected['status']) ?></span> รหัสหลักสูตร <b><?= Security::escape((string)$selected['code']) ?></b></p>
                </div>
                <button class="btn btn--secondary pg-detail__edit" type="button" id="programEditBtn"><?= ui_icon('pencil', 18) ?> แก้ไขหลักสูตร</button>
            </div>
            </div>
            <div id="groupHead" hidden>
                <div class="pg-detail__top">
                    <a class="pg-detail__back" href="<?= Security::escape($detailUrl((int)$selected['id_programs'])) ?>" data-group=""><?= ui_icon('chev', 18) ?> กลับไปหลักสูตร <?= Security::escape((string)$selected['code']) ?></a>
                    <span class="pg-detail__kind"><?= ui_icon('folder', 16) ?> รายละเอียดกลุ่มวิชา</span>
                </div>
                <div class="pg-detail__head">
                    <span class="pg-detail__icon" aria-hidden="true"><?= ui_icon('folder', 28) ?></span>
                    <div class="pg-detail__title">
                        <h1 id="groupHeadTitle">กลุ่มวิชา</h1>
                        <p>ในหลักสูตร <b><?= Security::escape((string)$selected['name']) ?></b></p>
                    </div>
                    <button class="btn btn--secondary pg-detail__edit" type="button" id="groupEditBtn"><?= ui_icon('pencil', 18) ?> แก้ไขกลุ่มวิชา</button>
                </div>
            </div>
            <dl class="pg-facts">
                <div><dt>ฉบับที่ใช้</dt><dd id="programSub">—</dd></div>
                <div><dt id="pgStatAllLabel">รายวิชาในหลักสูตร</dt><dd id="pgStatAll">—</dd></div>
                <div><dt id="pgStatOpenLabel">เปิดสอนภาคนี้</dt><dd id="pgStatOpen">—</dd></div>
                <div><dt>ยังไม่เปิดสอน</dt><dd id="pgStatWait">—</dd></div>
            </dl>
        </header>

        <?php /* ---------- แท็บ ---------- */ ?>
        <div class="pg-tabs">
            <div class="pg-tabs__list" role="tablist" aria-label="ส่วนของหลักสูตร">
                <button type="button" role="tab" id="tabCourses" aria-controls="paneCourses" aria-selected="true"><?= ui_icon('folder', 18) ?><span><span id="courseTabLabel">กลุ่มวิชาและรายวิชา</span> <span id="courseTabCount"></span></span></button>
                <button type="button" role="tab" id="tabCohorts" aria-controls="paneCohorts" aria-selected="false" tabindex="-1"><?= ui_icon('users', 18) ?><span>นิสิตตามรุ่น</span></button>
                <button type="button" role="tab" id="tabSettings" aria-controls="paneSettings" aria-selected="false" tabindex="-1"><?= ui_icon('pencil', 18) ?><span>ตั้งค่าหลักสูตร</span></button>
                <button type="button" role="tab" id="tabGroupSettings" aria-controls="paneGroupSettings" aria-selected="false" tabindex="-1" hidden><?= ui_icon('pencil', 18) ?><span>ตั้งค่ากลุ่มวิชา</span></button>
            </div>
        </div>

        <?php /* ---------- แท็บรายวิชา ---------- */ ?>
        <div role="tabpanel" id="paneCourses" aria-labelledby="tabCourses" class="pg-pane">
            <div class="pg-termbar">
                <label class="pg-termbar__label" for="termSelect"><?= ui_icon('calendar', 20) ?> ดูการเปิดสอนของภาค</label>
                <select class="select pg-termbar__select" id="termSelect" data-term="<?= $termId ?: '' ?>"><option value="">กำลังโหลด…</option></select>
                <p class="pg-termbar__hint"><span><b>1</b> ใส่รายวิชา</span> <span><b>2</b> เปิดสอนภาคนี้</span> <span><b>3</b> เพิ่มผู้สอนและนิสิต</span></p>
            </div>

            <?php /* ---------- กลุ่มวิชา ---------- */ ?>
            <div id="groupView"<?= $groupSel !== '' ? ' hidden' : '' ?>>
                <div class="panel__bar">
                    <h2 class="pg-sec"><?= ui_icon('folder', 22) ?> กลุ่มวิชาในหลักสูตรนี้</h2>
                    <div class="btn-row">
                        <a class="btn btn--secondary" id="groupAllLink" href="<?= Security::escape($detailUrl((int)$selected['id_programs']) . '&group=all') ?>" data-group="all">ดูรายวิชาทั้งหมด</a>
                        <button class="btn btn--primary" type="button" id="groupAddBtn">+ เพิ่มกลุ่มวิชา</button>
                    </div>
                </div>
                <div class="pg-groups" id="groupCards" aria-live="polite"><p class="muted">กำลังโหลด…</p></div>
                <div id="emptyGroupWrap" hidden>
                    <h3 class="pg-sub">กลุ่มที่ยังไม่มีรายวิชา <small>ยังไม่ผูกกับหลักสูตรใด · กดเข้าไปเพิ่มรายวิชาแรก</small></h3>
                    <div class="pg-groups" id="emptyGroupCards"></div>
                </div>
            </div>

            <?php /* ---------- รายวิชาในกลุ่ม ---------- */ ?>
            <div id="courseView"<?= $groupSel === '' ? ' hidden' : '' ?>>
            <div class="pg-grouphead">
                <a class="btn btn--ghost btn--sm" id="groupBackBtn" href="<?= Security::escape($detailUrl((int)$selected['id_programs'])) ?>" data-group="">← กลุ่มวิชาทั้งหมด</a>
                <h2 class="pg-sec" id="groupTitle"><?= ui_icon('folder', 22) ?> <span></span></h2>
                <div class="btn-row pg-grouphead__acts">
                    <?php if (Security::hasPermission('course.manage')): ?><a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/import/courses">นำเข้าจาก Excel</a><?php endif; ?>
                    <button class="btn btn--primary" type="button" id="courseAddBtn" data-course-add disabled>+ เพิ่มรายวิชาในหลักสูตร</button>
                </div>
            </div>
            <div class="pg-filters">
                    <label class="sr-only" for="courseGroup">กลุ่มวิชา</label>
                    <select class="select" id="courseGroup"><option value="all">ทุกกลุ่มวิชา</option></select>
                    <label class="sr-only" for="courseYear">ชั้นปี</label>
                    <select class="select" id="courseYear"><option value="">ทุกชั้นปี</option></select>
                    <label class="sr-only" for="courseSearch">ค้นหารายวิชา</label>
                    <input class="input" type="search" id="courseSearch" placeholder="ค้นหารหัสหรือชื่อวิชา">
                    <p class="panel__count" id="courseCount" aria-live="polite"></p>
            </div>
            <div id="courseTable"><p class="muted">กำลังโหลด…</p></div>
            </div>
            <template id="pgIcons"><span data-i="eye"><?= ui_icon('eye', 20) ?></span><span data-i="users"><?= ui_icon('users', 20) ?></span><span data-i="pencil"><?= ui_icon('pencil', 20) ?></span><span data-i="folder"><?= ui_icon('folder', 24) ?></span><span data-i="chev"><?= ui_icon('chev', 20) ?></span><span data-i="plus"><?= ui_icon('file-plus', 24) ?></span><span data-i="school"><?= ui_icon('school', 20) ?></span></template>
        </div>

        <?php /* ---------- แท็บตั้งค่ากลุ่มวิชา ---------- */ ?>
        <div role="tabpanel" id="paneGroupSettings" aria-labelledby="tabGroupSettings" class="pg-pane" hidden>
            <div class="pg-set">
                <section class="pg-set__sec" aria-labelledby="gsInfoTitle">
                    <div class="pg-set__head">
                        <span class="pg-set__icon" aria-hidden="true"><?= ui_icon('folder', 22) ?></span>
                        <div><h3 id="gsInfoTitle">ข้อมูลกลุ่มวิชา</h3><p>ชื่อกลุ่มต้องไม่ซ้ำกับกลุ่มอื่นในระบบ</p></div>
                    </div>
                    <form class="pg-set__form" id="groupEditForm" novalidate>
                        <div class="alert alert--danger" id="groupEditFormError" role="alert" hidden><b></b></div>
                        <div class="field">
                            <label class="field__label" for="gsName">ชื่อกลุ่มวิชา<span class="req">*</span></label>
                            <input class="input" id="gsName" maxlength="100" autocomplete="off" aria-describedby="gsNameError">
                            <span class="field__error" id="gsNameError" hidden></span>
                        </div>
                        <div class="pg-set__foot">
                            <button class="btn btn--ghost" type="reset">คืนค่าเดิม</button>
                            <button class="btn btn--primary" type="submit">บันทึกการเปลี่ยนแปลง</button>
                        </div>
                    </form>
                </section>
                <section class="pg-set__sec" aria-labelledby="gsUseTitle">
                    <div class="pg-set__head">
                        <span class="pg-set__icon" aria-hidden="true"><?= ui_icon('school', 22) ?></span>
                        <div><h3 id="gsUseTitle">หลักสูตรที่ใช้กลุ่มนี้</h3><p>กลุ่มวิชาใช้ร่วมกันได้หลายหลักสูตร</p></div>
                    </div>
                    <ul class="pg-versions" id="groupUsage" aria-live="polite"><li class="pg-versions__empty">กำลังโหลด…</li></ul>
                    <p class="pg-set__note" id="groupUsageNote" hidden><?= ui_icon('lock', 16) ?> แก้ชื่อแล้ว ชื่อจะเปลี่ยนในทุกหลักสูตรที่ใช้กลุ่มนี้</p>
                </section>
            </div>
            <div class="pg-delete">
                <span class="pg-delete__icon" aria-hidden="true"><?= ui_icon('trash', 20) ?></span>
                <div class="pg-delete__text">
                    <b>ลบกลุ่มวิชา</b>
                    <p id="groupDeleteHint">ลบแล้วกู้คืนไม่ได้</p>
                    <p class="field__error" id="groupDeleteError" role="alert" hidden></p>
                </div>
                <button class="btn btn--danger-outline btn--sm" type="button" id="groupDeleteBtn">ลบกลุ่มวิชา</button>
            </div>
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
                                <label class="field__label" for="sCode">รหัสหลักสูตร<span class="req">*</span></label>
                                <input class="input input--code" id="sCode" name="code" maxlength="20" required value="<?= Security::escape((string)$selected['code']) ?>" aria-describedby="sCodeHint sCodeError">
                                <span class="field__hint" id="sCodeHint">ไม่ซ้ำกับหลักสูตรอื่น</span>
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
    </section>

    <?php /* ---------- ฟอร์มเพิ่มกลุ่มวิชา ---------- */ ?>
    <div class="modal" id="groupNewModal" role="dialog" aria-modal="true" aria-labelledby="groupNewTitle">
        <form class="modal__box modal__box--sm" id="groupNewForm" novalidate>
            <div class="modal__head">
                <div class="grow">
                    <h2 id="groupNewTitle">เพิ่มกลุ่มวิชา</h2>
                    <p class="muted">บันทึกแล้วจะพาเข้าไปในกลุ่ม เพื่อเพิ่มรายวิชาต่อ</p>
                </div>
                <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
            </div>
            <div class="alert alert--danger" id="groupNewFormError" role="alert" hidden><b></b></div>
            <div class="field">
                <label class="field__label" for="gNewName">ชื่อกลุ่มวิชา<span class="req">*</span></label>
                <input class="input" id="gNewName" maxlength="100" autocomplete="off" placeholder="เช่น กลุ่มวิชาการพยาบาลพื้นฐาน" aria-describedby="gNewNameError">
                <span class="field__error" id="gNewNameError" hidden></span>
            </div>
            <div class="modal__foot">
                <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
                <button class="btn btn--primary" type="submit">สร้างกลุ่มแล้วเข้าไปเพิ่มรายวิชา</button>
            </div>
        </form>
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
                <a class="btn btn--primary" id="cohGraduate" hidden>บันทึกจบการศึกษา</a>
                <a class="btn btn--primary" id="cohPromote" hidden></a>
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
                    <div class="field">
                        <label class="field__label" for="pDuration">ระยะเวลาหลักสูตร (ปี)<span class="req">*</span></label>
                        <input class="input" id="pDuration" name="duration_years" type="number" min="1" max="8" step="1" value="4" required aria-describedby="pDurationError">
                        <span class="field__error" id="pDurationError" hidden></span>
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
