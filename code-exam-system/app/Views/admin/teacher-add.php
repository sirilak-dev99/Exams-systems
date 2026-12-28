<?php
// ---------- ค่าพื้นฐาน ----------
$pageTitle   = 'เพิ่มอาจารย์';
$crumbTitle  = 'เพิ่มอาจารย์';
$pageScripts = ['/js/pages/teacher-add.js'];
require dirname(__DIR__) . '/includes/header.php';
$listUrl = $appUrl . '/?view=teachers';

// ---------- ขั้นตอน ----------
$steps = [
    1 => ['กรอกข้อมูล', 'เพิ่มได้ครั้งละหลายคน บังคับแค่ชื่อและอีเมล'],
    2 => ['ตรวจข้อมูล', 'ตรวจชื่อและอีเมลให้ถูกต้องก่อนสร้างบัญชี'],
    3 => ['เสร็จสิ้น', 'ผลการสร้างบัญชีและรหัสผ่านชั่วคราว'],
];
?>
<div class="iq" id="teacherAdd">
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($listUrl) ?>">อาจารย์</a> › <span aria-current="page">เพิ่มอาจารย์</span></nav>
    <section class="home-head nw-head cat-head" aria-labelledby="taTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="taTitle">เพิ่มอาจารย์</h1>
                <p class="home-head__date"><?= ui_icon('user', 18) ?><span>สร้างบัญชีอาจารย์ผู้สอนได้ครั้งละหลายคน · ตรวจก่อนบันทึกทุกครั้ง</span></p>
            </div>
            <div class="qbk-actions">
                <a class="btn qbk-ghost" href="<?= Security::escape($listUrl) ?>"><?= ui_icon('users', 18) ?> กลับไปหน้าอาจารย์</a>
            </div>
        </div>
    </section>

    <div class="home-sec eb-sheet si-sheet">
        <?php /* ---------- ขั้นตอน ---------- */ ?>
        <div class="eb-steps si-steps" id="taSteps">
            <ol class="eb-steps__list" aria-label="ขั้นตอนการเพิ่มอาจารย์">
                <?php foreach ($steps as $no => [$stepTitle, $stepDesc]): ?>
                    <li class="eb-steps__item" data-state="<?= $no === 1 ? 'current' : 'todo' ?>" data-title="<?= Security::escape($stepTitle) ?>" data-desc="<?= Security::escape($stepDesc) ?>"<?= $no === 1 ? ' aria-current="step"' : '' ?>>
                        <div class="eb-steps__btn">
                            <span class="eb-steps__num" aria-hidden="true"><?= $no ?></span>
                            <span class="eb-steps__text">
                                <b class="eb-steps__name"><?= Security::escape($stepTitle) ?></b>
                                <small class="eb-steps__state"><?= $no === 1 ? 'กำลังทำ' : 'ยังไม่ถึง' ?></small>
                            </span>
                        </div>
                    </li>
                <?php endforeach; ?>
            </ol>
            <div class="eb-head">
                <h2 id="taStepNow" tabindex="-1"><span class="eb-head__pill" id="taStepPill">ขั้นที่ 1 จาก <?= count($steps) ?></span><span id="taStepTitle"><?= Security::escape($steps[1][0]) ?></span></h2>
                <p id="taStepDesc"><?= Security::escape($steps[1][1]) ?></p>
            </div>
        </div>

        <div class="alert alert--danger" id="taError" role="alert" hidden><b></b></div>

        <?php /* ---------- ขั้นที่ 1 กรอกข้อมูล ---------- */ ?>
        <form class="eb-form" id="taForm" novalidate>
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">ข้อมูลอาจารย์</span>
                    <span class="eb-set__hint">อีเมลคือสิ่งที่อาจารย์ใช้เข้าสู่ระบบ ตรวจตัวสะกดให้ถูกต้อง</span>
                </div>
                <div class="eb-set__body si-body">
                    <div class="ta-list" id="taList"></div>
                    <button class="btn btn--secondary ta-more" type="button" id="taMore">+ เพิ่มอีกคน</button>
                </div>
            </div>
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name">การเข้าสู่ระบบ</span>
                    <span class="eb-set__hint">ใช้กับทุกคนในรายการนี้</span>
                </div>
                <div class="eb-set__body si-body">
                    <div class="au-seg" role="radiogroup" aria-label="รหัสผ่าน">
                        <label class="au-seg__opt"><input type="radio" name="taPass" value="auto" checked><span>ให้ระบบสุ่มรหัสผ่าน</span></label>
                        <label class="au-seg__opt"><input type="radio" name="taPass" value="set"><span>ตั้งรหัสผ่านเอง</span></label>
                    </div>
                    <p class="field__hint" id="taPassNote"></p>
                    <label class="au-switch">
                        <input type="checkbox" id="taActive" checked>
                        <span class="au-switch__track" aria-hidden="true"></span>
                        <span><b>เปิดใช้งานบัญชีทันที</b><small>ปิดไว้ อาจารย์จะยังเข้าสู่ระบบไม่ได้จนกว่าจะเปิดในหน้าอาจารย์</small></span>
                    </label>
                </div>
            </div>
        </form>

        <?php /* ---------- ขั้นที่ 2 และ 3 ---------- */ ?>
        <div id="taReview" hidden>
            <div class="si-verdict" id="taVerdict" data-tone="ok">
                <span class="si-verdict__icon" id="taVerdictIcon" aria-hidden="true"></span>
                <div class="si-verdict__text">
                    <div class="si-verdict__top"><b id="taVerdictTitle" role="status"></b><span class="si-verdict__pill" id="taVerdictPill"></span></div>
                    <p id="taVerdictText"></p>
                </div>
                <button class="btn btn--secondary" type="button" id="taRest" hidden>แก้ไขคนที่เหลือ</button>
            </div>
            <div class="si-verdict" id="taPassBox" data-tone="bad" hidden>
                <span class="si-verdict__icon" aria-hidden="true"><?= ui_icon('lock', 24) ?></span>
                <div class="si-verdict__text">
                    <div class="si-verdict__top"><b id="taPassTitle"></b><span class="si-verdict__pill" id="taPassPill" role="status"></span></div>
                    <p id="taPassText"></p>
                </div>
                <button class="btn btn--primary" type="button" id="taPasswords"><?= ui_icon('download', 18) ?> <span id="taPasswordsText">ดาวน์โหลดรหัสผ่าน</span></button>
            </div>
            <div class="table-wrap">
                <table class="table qb-table cat-table cat-table--add">
                    <thead><tr><th scope="col">อาจารย์</th><th scope="col">รหัสบุคลากร</th><th scope="col">สาขาวิชา</th><th scope="col">สถานะ</th><th scope="col" class="center" id="taActHead">จัดการ</th><th scope="col" id="taPassHead" hidden>รหัสผ่านชั่วคราว</th></tr></thead>
                    <tbody id="taRows"></tbody>
                </table>
            </div>
        </div>

        <?php /* ---------- ปุ่ม ---------- */ ?>
        <div class="eb-actions">
            <button class="btn btn--secondary btn--lg ta-back" type="button" id="taBack" hidden>ย้อนกลับ</button>
            <span class="qf-hint grow" id="taHint" aria-live="polite"></span>
            <a class="btn btn--primary btn--lg ta-go" id="taToList" href="<?= Security::escape($listUrl) ?>" hidden>ไปที่รายชื่ออาจารย์</a>
            <button class="btn btn--primary btn--lg ta-go" type="submit" form="taForm" id="taNext">ถัดไป: ตรวจข้อมูล</button>
            <button class="btn btn--primary btn--lg ta-go" type="button" id="taSave" hidden>สร้างบัญชี</button>
        </div>
    </div>

    <datalist id="taTitles"><option value="อาจารย์"><option value="ผู้ช่วยศาสตราจารย์"><option value="รองศาสตราจารย์"><option value="ศาสตราจารย์"></datalist>
    <datalist id="taDepts"></datalist>

    <?php /* ---------- การ์ดกรอกข้อมูล ---------- */ ?>
    <template id="taCard">
        <fieldset class="ta-card">
            <legend class="sr-only"></legend>
            <div class="ta-card__head">
                <span class="ta-card__no" aria-hidden="true"></span>
                <b class="ta-card__name"></b>
                <button class="qb-act qb-act--danger" type="button" data-remove><?= ui_icon('trash', 20) ?></button>
            </div>
            <div class="form-grid">
                <div class="field">
                    <label class="field__label" data-for="name">ชื่อ–นามสกุล<span class="req">*</span></label>
                    <input class="input" data-field="name" maxlength="100" autocomplete="off" aria-required="true">
                    <span class="field__error" data-error="name" hidden></span>
                </div>
                <div class="field">
                    <label class="field__label" data-for="email">อีเมล<span class="req">*</span></label>
                    <input class="input" data-field="email" type="email" maxlength="254" autocomplete="off" placeholder="name@go.buu.ac.th" aria-required="true">
                    <span class="field__error" data-error="email" hidden></span>
                </div>
                <div class="field">
                    <label class="field__label" data-for="title">ตำแหน่งวิชาการ</label>
                    <input class="input" data-field="title" maxlength="50" list="taTitles" autocomplete="off" placeholder="เช่น ผู้ช่วยศาสตราจารย์">
                </div>
                <div class="field">
                    <label class="field__label" data-for="staff">รหัสบุคลากร</label>
                    <input class="input" data-field="staff" maxlength="30" autocomplete="off">
                </div>
                <div class="field span-2">
                    <label class="field__label" data-for="dept">สาขาวิชาที่สังกัด</label>
                    <input class="input" data-field="dept" maxlength="120" list="taDepts" autocomplete="off" placeholder="พิมพ์หรือเลือกจากรายการ">
                </div>
                <div class="field span-2" data-pass hidden>
                    <label class="field__label" data-for="pass">รหัสผ่าน<span class="req">*</span></label>
                    <input class="input" data-field="pass" type="password" autocomplete="new-password" placeholder="อย่างน้อย 6 ตัวอักษร">
                    <span class="field__error" data-error="pass" hidden></span>
                </div>
            </div>
        </fieldset>
    </template>
    <template id="taIcons">
        <?php foreach (['ready' => 'check', 'done' => 'check', 'bad' => 'pencil', 'ask' => 'users', 'edit' => 'pencil', 'remove' => 'trash'] as $key => $icon): ?>
            <span data-icon="<?= $key ?>"><?= ui_icon($icon, 20) ?></span>
        <?php endforeach; ?>
    </template>
</div>

<?php /* ---------- สร้างบัญชี: ยืนยัน กำลังบันทึก และผลลัพธ์ ---------- */ ?>
<div class="modal si-save" id="taSaveModal" role="dialog" aria-modal="true" aria-labelledby="taSaveTitle" aria-describedby="taSaveText">
    <div class="modal__box modal__box--sm" id="taSaveBox" data-state="ask">
        <div class="si-save__body">
            <span class="si-save__icon" id="taSaveIcon" aria-hidden="true"></span>
            <h2 id="taSaveTitle" tabindex="-1"></h2>
            <p id="taSaveText" aria-live="polite"></p>
            <dl class="si-save__list" id="taSaveList" hidden></dl>
        </div>
        <div class="modal__foot" id="taSaveFoot">
            <button class="btn btn--ghost" type="button" id="taSaveCancel" data-modal-close></button>
            <button class="btn btn--primary" type="button" id="taSaveOk"></button>
        </div>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
