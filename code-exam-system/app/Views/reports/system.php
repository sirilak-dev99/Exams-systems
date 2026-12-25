<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'รายงาน';
$pageTitle   = 'รายงาน';
$pageScripts = ['/js/pages/system-reports.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- รายการรายงาน: [หมวด => [[คีย์, ชื่อในเมนู, ชื่อเต็ม, ไอคอน, ดูได้]]] ----------
$canUsers    = Security::hasPermission('user.manage') || Security::hasPermission('user.view');
$canSettings = Security::hasPermission('system.settings');
$canResults  = Security::hasAnyRole(['admin', 'academic_staff']);
$reportGroups = [
    'ภาพรวม' => [
        ['o-term', 'ภาพรวมภาคการศึกษา', 'ภาพรวมภาคการศึกษา', 'home', $canResults],
    ],
    'ผู้ใช้และรายวิชา' => [
        ['users',   'รายชื่อผู้ใช้งาน', 'แสดงรายชื่อผู้ใช้งานทั้งหมด (แยกกลุ่มตามผู้ใช้)', 'users', $canUsers],
        ['courses', 'รายชื่อวิชา',     'แสดงรายชื่อวิชาทั้งหมด (แยกกลุ่มตามกลุ่มวิชา)', 'book', true],
    ],
    'ทะเบียนและการเรียนการสอน' => [
        ['g-students',  'นิสิตแยกตามหลักสูตรและชั้นปี', 'จำนวนนิสิตแยกตามหลักสูตร ชั้นปี และสถานภาพ', 'users', $canResults],
        ['g-offerings', 'การเปิดสอนรายภาค',         'รายวิชาที่เปิดสอน กลุ่มเรียน ผู้สอน และจำนวนนิสิต', 'book', $canResults],
        ['g-batches',   'เลื่อนชั้นปีและจบการศึกษา',  'ประวัติการเลื่อนชั้นปีและการบันทึกจบการศึกษา', 'layers', $canResults],
    ],
    'ผลการสอบ' => [
        ['r-course',  'ผลสอบแยกตามรายวิชา',  'ผลการสอบแยกตามรายวิชา', 'chart', $canResults],
        ['r-program', 'ผลสอบแยกตามหลักสูตร', 'ผลการสอบแยกตามหลักสูตร', 'school', $canResults],
        ['r-year',    'ผลไม่ผ่านแยกตามชั้นปี', 'ผลสอบที่ไม่ผ่านเกณฑ์ แยกตามชั้นปีของนิสิต', 'users', $canResults],
        ['r-absent',  'การขาดสอบ',          'การขาดสอบในชุดสอบที่สิ้นสุดแล้ว', 'clip', $canResults],
    ],
    'คลังข้อสอบ' => [
        ['q-course',   'ข้อสอบแยกตามวิชา',        'จำนวนข้อสอบทั้งหมดแยกตามวิชา', 'chart', true],
        ['q-concept',  'ข้อสอบแยกตามแนวคิดหลัก',  'จำนวนข้อสอบทั้งหมดแยกตามแนวคิดหลัก', 'layers', true],
        ['q-author',   'ข้อสอบที่อาจารย์ออก',      'จำนวนข้อสอบในคลังที่อาจารย์เป็นผู้ออก', 'pencil', true],
        ['duplicates', 'ข้อสอบที่ซ้ำกัน',          'รายงานข้อสอบที่ซ้ำกัน', 'copy', true],
        ['concepts',   'แนวคิดหลักที่สร้าง',       'จำนวนแนวคิดหลักที่สร้าง', 'tag', true],
    ],
    'ชุดสอบ' => [
        ['e-author', 'ชุดสอบที่อาจารย์ออก', 'จำนวนชุดสอบวัดผลที่อาจารย์เป็นผู้ออก', 'clip', true],
    ],
    'ระบบ' => [
        ['usage', 'ประวัติการใช้งาน', 'ประวัติการใช้งาน', 'log', $canSettings],
        ['exports', 'การส่งออกข้อมูลผลสอบ', 'ประวัติการส่งออกข้อมูลผลสอบและคำตอบ', 'upload', $canSettings],
    ],
];
?>
<div class="rh sr" id="systemReports" data-user-name="<?= Security::escape((string)($authUser['display_name'] ?? '')) ?>" data-users="<?= $canUsers ? '1' : '0' ?>" data-settings="<?= $canSettings ? '1' : '0' ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-labelledby="srPageTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="dash-hero__icon" aria-hidden="true"><?= ui_icon('list', 64) ?></span>
        <div class="greet__text">
            <h1 id="srPageTitle">รายงาน</h1>
            <p>รายงานภาพรวมของระบบ · ผู้ใช้ รายวิชา ผลการสอบ คลังข้อสอบ และชุดสอบ · กดแถวเพื่อดูรายละเอียด · รายงานคลังข้อสอบและชุดสอบกรองตามวันที่และสถานะได้ · ส่งออกเป็น Excel หรือ PDF พร้อมเลือกเงื่อนไขได้</p>
        </div>
    </section>

    <div class="sr-layout">
        <?php /* ---------- รายการ ---------- */ ?>
        <nav class="card card--flush sr-menu" aria-label="รายการรายงาน">
            <?php foreach ($reportGroups as $group => $items): ?>
                <?php $items = array_filter($items, fn ($r) => $r[4]); ?>
                <?php if (!$items) { continue; } ?>
                <h2 class="sr-menu__group"><?= Security::escape($group) ?></h2>
                <ul>
                    <?php foreach ($items as [$key, $label, $full, $icon]): ?>
                        <li><a href="#<?= $key ?>" data-report="<?= $key ?>" data-title="<?= Security::escape($full) ?>"><span class="sr-menu__ico" aria-hidden="true"><?= ui_icon($icon, 18) ?></span><span class="sr-menu__text"><?= Security::escape($label) ?></span></a></li>
                    <?php endforeach; ?>
                </ul>
            <?php endforeach; ?>
        </nav>

        <?php /* ---------- เนื้อหารายงาน ---------- */ ?>
        <section class="card card--flush sr-body" aria-labelledby="srHeading">
            <div class="card__head sr-body__head">
                <div>
                    <h2 id="srHeading" tabindex="-1"><?= ui_icon('list', 24) ?><span id="srTitle">—</span></h2>
                    <p class="muted" id="srSub"></p>
                </div>
                <div class="sr-body__tools">
                    <label class="qb-search" id="srSearchWrap" hidden><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาในรายงาน</span><input type="search" id="srSearch" placeholder="ค้นหาในรายงาน" autocomplete="off"></label>
                    <button class="btn btn--secondary" type="button" id="srExportBtn" aria-haspopup="dialog" hidden><?= ui_icon('upload', 18) ?> ส่งออก</button>
                </div>
            </div>
            <?php /* ---------- ตัวกรองข้อมูล ---------- */ ?>
            <form class="sr-filters" id="srFilter" aria-label="ตัวกรองข้อมูลรายงาน" novalidate hidden>
                <div class="sr-filters__field" role="group" aria-labelledby="srFiDateLabel">
                    <span class="sr-filters__label" id="srFiDateLabel"><?= ui_icon('calendar', 18) ?> <span id="srFiDateText">วันที่สร้าง</span></span>
                    <label class="sr-filters__date"><span class="sr-only">ตั้งแต่วันที่</span><input class="input" type="date" id="srFiFrom" aria-describedby="srFiMsg"></label>
                    <span class="sr-filters__to" aria-hidden="true">ถึง</span>
                    <label class="sr-filters__date"><span class="sr-only">ถึงวันที่</span><input class="input" type="date" id="srFiTo" aria-describedby="srFiMsg"></label>
                </div>
                <label class="sr-filters__field" for="srFiStatus">
                    <span class="sr-filters__label"><?= ui_icon('tag', 18) ?> <span id="srFiStatusLabel">สถานะ</span></span>
                    <select class="select" id="srFiStatus"></select>
                </label>
                <button class="btn btn--ghost btn--sm sr-filters__clear" type="button" id="srFiClear" hidden><?= ui_icon('refresh', 16) ?> ล้างตัวกรอง</button>
                <p class="sr-filters__msg" id="srFiMsg" role="alert" hidden></p>
            </form>
            <?php /* ---------- ภาคการศึกษา ---------- */ ?>
            <form class="sr-filters sr-term" id="srTermFilter" aria-label="เลือกภาคการศึกษา" hidden>
                <label class="sr-filters__field" for="srTerm">
                    <span class="sr-filters__label"><?= ui_icon('calendar', 18) ?> ภาคการศึกษา</span>
                    <select class="select" id="srTerm"><option value="">ทุกภาคการศึกษา</option></select>
                </label>
                <a class="sr-term__link" href="<?= Security::escape($appUrl) ?>/?view=results">ดูผลรายชุดสอบและนิสิตที่ต้องติดตาม ›</a>
            </form>
            <div id="srContent" aria-live="polite"><p class="muted">กำลังโหลด…</p></div>
        </section>
    </div>
</div>

<?php /* ---------- หน้าต่างส่งออก ---------- */ ?>
<div class="modal" id="srExport" role="dialog" aria-modal="true" aria-labelledby="srExTitle">
    <form class="modal__box sr-export" id="srExForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="srExTitle">ส่งออกรายงาน</h2>
                <p class="muted" id="srExReport"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <p class="sr-export__filter" id="srExFilter" hidden></p>
        <fieldset class="sr-export__set">
            <legend>รูปแบบไฟล์</legend>
            <div class="sr-export__formats">
                <label class="sr-export__format"><input type="radio" name="format" value="excel" checked><span><b>Excel</b><small>ไฟล์ .csv เปิดด้วย Excel ได้ทันที</small></span></label>
                <label class="sr-export__format"><input type="radio" name="format" value="pdf"><span><b>PDF</b><small>เปิดหน้าต่างพิมพ์ แล้วเลือก "บันทึกเป็น PDF"</small></span></label>
            </div>
        </fieldset>
        <fieldset class="sr-export__set" id="srExLevelSet">
            <legend>ระดับรายละเอียด</legend>
            <label class="sr-export__opt"><input type="radio" name="level" value="summary" checked> สรุปรายการละ 1 แถว</label>
            <label class="sr-export__opt"><input type="radio" name="level" value="detail"> รวมรายละเอียด <span class="muted" id="srExLevelHint"></span></label>
        </fieldset>
        <fieldset class="sr-export__set" id="srExScopeSet">
            <legend>ขอบเขต</legend>
            <label class="sr-export__opt"><input type="radio" name="scope" value="all" checked> <span id="srExAllLabel">ทั้งหมด</span></label>
            <label class="sr-export__opt" id="srExSearchOpt"><input type="radio" name="scope" value="search"> <span id="srExSearchLabel">ตามคำค้น</span></label>
            <label class="sr-export__opt" id="srExPickOpt"><input type="radio" name="scope" value="pick"> <span id="srExPickLabel">เลือกเอง</span></label>
            <div class="sr-export__pick" id="srExPickBox" hidden>
                <div class="sr-export__pickbar"><button class="btn btn--ghost btn--sm" type="button" id="srExPickAll">เลือกทั้งหมด</button><button class="btn btn--ghost btn--sm" type="button" id="srExPickNone">ล้าง</button></div>
                <div class="sr-export__picklist" id="srExPickList" role="group" aria-labelledby="srExPickLabel"></div>
            </div>
        </fieldset>
        <fieldset class="sr-export__set" id="srExRoleSet">
            <legend>กลุ่มผู้ใช้</legend>
            <div class="sr-export__checks" id="srExRoles"></div>
        </fieldset>
        <fieldset class="sr-export__set" id="srExStatusSet">
            <legend>สถานะบัญชี</legend>
            <label class="sr-export__opt"><input type="radio" name="status" value="all" checked> ทุกสถานะ</label>
            <label class="sr-export__opt"><input type="radio" name="status" value="active"> ใช้งานอยู่</label>
            <label class="sr-export__opt"><input type="radio" name="status" value="inactive"> ระงับ</label>
        </fieldset>
        <label class="sr-export__opt sr-export__meta"><input type="checkbox" name="meta" checked> ใส่ชื่อรายงาน เงื่อนไข วันที่ออก และชื่อผู้ออกรายงาน</label>
        <p class="sr-export__count" id="srExCount" aria-live="polite"></p>
        <div class="modal__foot">
            <span class="grow"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="srExGo">ส่งออก</button>
        </div>
    </form>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
