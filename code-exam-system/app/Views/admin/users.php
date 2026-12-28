<?php
// ---------- ค่าพื้นฐาน ----------
$teachersMode = ($usersMode ?? '') === 'teachers';
$crumbTitle  = $teachersMode ? 'อาจารย์' : 'ผู้ใช้และสิทธิ์';
if ($teachersMode) {
    $pageTitle = 'อาจารย์';
}
$pageScripts = $teachersMode ? ['/js/pages/admin-users.js'] : ['/js/user-summary.js', '/js/pages/admin-users.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- หมวดผู้ใช้: [role, ชื่อ] ----------
$roleTabs = [
    ''               => 'ทั้งหมด',
    'teacher'        => 'อาจารย์',
    'academic_staff' => 'นักวิชาการ',
    'student'        => 'นิสิต',
    'admin'          => 'ผู้ดูแลระบบ',
];
$roleTab = (string)($_GET['role'] ?? '');
if (!array_key_exists($roleTab, $roleTabs)) {
    $roleTab = '';
}
$secNo = $teachersMode ? 0 : 1;

// ---------- ตัวเลขสรุปอาจารย์: [id, ชื่อ, ไอคอน] ----------
$kpis = [
    ['auKpiTotal', 'อาจารย์ทั้งหมด', 'users'],
    ['auKpiOn', 'ใช้งานอยู่', 'check'],
    ['auKpiOff', 'ปิดใช้งาน', 'lock'],
];
?>
<div class="at-page" id="adminUsers" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>" data-mode="<?= $teachersMode ? 'teachers' : '' ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <?php if ($teachersMode): ?>
    <section class="home-head nw-head cat-head" aria-labelledby="auTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="auTitle">อาจารย์</h1>
                <p class="home-head__date"><?= ui_icon('user', 18) ?><span>ทะเบียนอาจารย์ผู้สอน ข้อมูลสังกัด และการเปิดหรือปิดใช้งานบัญชี</span></p>
            </div>
            <div class="qbk-actions">
                <button class="btn slc-head__btn" type="button" id="auNew"><?= ui_icon('file-plus', 18) ?> เพิ่มอาจารย์</button>
            </div>
        </div>
        <ul class="home-kpis cat-kpis au-kpis" aria-label="สรุปบัญชีอาจารย์">
            <?php foreach ($kpis as [$key, $label, $icon]): ?>
                <li class="cat-kpi">
                    <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                    <span class="home-kpi__text"><b id="<?= Security::escape($key) ?>">—</b><span><?= Security::escape($label) ?></span></span>
                </li>
            <?php endforeach; ?>
        </ul>
    </section>
    <?php else: ?>
    <?php $banner = [
        'id'      => 'auTitle',
        'icon'    => 'shield',
        'title'   => 'ผู้ใช้และสิทธิ์',
        'text'    => 'บัญชีผู้ใช้ทุกบทบาท แยกตามหมวด อาจารย์ นักวิชาการ และนิสิต',
        'actions' => '<button class="btn btn--primary" type="button" id="auNew">+ เพิ่มผู้ใช้</button>',
    ]; require dirname(__DIR__) . '/includes/page-banner.php'; ?>
        <?php require dirname(__DIR__) . '/includes/user-summary.php'; ?>
    <?php endif; ?>

    <?php /* ---------- แท็บและตัวกรอง ---------- */ ?>
    <?php if ($teachersMode): ?>
    <section class="home-sec qbk-sec cat-sheet as-sheet" aria-labelledby="auListTitle">
        <div class="home-sec__head">
            <h2 id="auListTitle">รายชื่ออาจารย์</h2>
        </div>
    <?php else: ?>
    <div class="cat-card as-card">
        <nav class="cv-tabbar cat-tabbar cat-tabbar--formal" aria-label="หมวดผู้ใช้">
            <div class="cv-tabs cat-tabs">
                <?php foreach ($roleTabs as $key => $label): ?>
                    <a href="<?= Security::escape($appUrl . '/admin/users' . ($key !== '' ? '?role=' . $key : '')) ?>"<?= $key === $roleTab ? ' aria-current="page"' : '' ?>><?= ui_icon($key === '' ? 'users' : ($key === 'student' ? 'school' : ($key === 'admin' ? 'shield' : 'user')), 18) ?><span><?= Security::escape($label) ?></span></a>
                <?php endforeach; ?>
                <a href="<?= Security::escape($appUrl) ?>/admin/roles"><?= ui_icon('shield', 18) ?><span>บทบาทและสิทธิ์</span></a>
            </div>
        </nav>
        <?php endif; ?>
        <section class="card qb-filters<?= $teachersMode ? ' qbk-filters' : '' ?>" role="search" aria-label="<?= $teachersMode ? 'ตัวกรองอาจารย์' : 'ตัวกรองผู้ใช้' ?>">
            <label class="qb-filter" for="auRole" hidden>
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('shield', 22) ?></span>
                <span class="qb-filter__text"><b>บทบาท</b><select id="auRole"><option value="">ทุกบทบาท</option></select></span>
            </label>
            <label class="qb-filter" for="auActive">
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('check', 22) ?></span>
                <span class="qb-filter__text"><b>สถานะ</b><select id="auActive">
                    <option value="">ทุกสถานะ</option>
                    <option value="1">ใช้งานอยู่</option>
                    <option value="0">ปิดใช้งาน</option>
                </select></span>
            </label>
            <label class="qb-filter" for="auDept" id="auDeptBox" hidden>
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('book', 22) ?></span>
                <span class="qb-filter__text"><b>สาขาวิชา</b><select id="auDept"><option value="">ทุกสาขา</option></select></span>
            </label>
            <label class="qb-filter" for="auSort">
                <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('list', 22) ?></span>
                <span class="qb-filter__text"><b>เรียงตาม</b><select id="auSort">
                    <option value="newest">เพิ่มล่าสุดก่อน</option>
                    <option value="oldest">เพิ่มก่อนสุดก่อน</option>
                    <option value="name_asc">ชื่อ ก → ฮ</option>
                    <option value="name_desc">ชื่อ ฮ → ก</option>
                    <option value="email_asc">อีเมล A → Z</option>
                </select></span>
            </label>
            <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only"><?= $teachersMode ? 'ค้นหาอาจารย์' : 'ค้นหาผู้ใช้' ?></span><input type="search" id="auSearch" placeholder="<?= $teachersMode ? 'ชื่อ อีเมล หรือรหัสบุคลากร' : 'ชื่อ อีเมล หรือรหัส' ?>" autocomplete="off"></label>
        </section>
    <?php if ($teachersMode): ?>
        <div class="as-panel">
    <?php else: ?>
    </div>
    <?php endif; ?>

    <div class="alert alert--danger au-alert" id="auError" role="alert" hidden><b></b><button class="btn btn--secondary btn--sm" type="button" id="auRetry" hidden>ลองอีกครั้ง</button></div>

    <?php /* ---------- รายการ ---------- */ ?>
    <?php if (!$teachersMode): ?>
    <section class="card card--flush" aria-labelledby="auListTitle">
        <div class="card__head ex-head">
            <h2 id="auListTitle"><?= ui_icon('users', 24) ?> รายชื่อผู้ใช้</h2>
        </div>
    <?php endif; ?>
        <div class="table-wrap">
            <table class="table qb-table au-table<?= $teachersMode ? ' cat-table cat-table--teachers' : '' ?>">
                <thead>
                    <tr>
                        <th scope="col"><?= $teachersMode ? 'อาจารย์' : 'ผู้ใช้' ?></th>
                        <th scope="col"><?= $teachersMode ? 'รหัสบุคลากร' : 'รหัส' ?></th>
                        <th scope="col"><?= $teachersMode ? 'สาขาวิชา' : 'บทบาท' ?></th>
                        <th scope="col">สถานะ</th>
                        <th scope="col">สร้างเมื่อ</th>
                        <th scope="col" class="center">จัดการ</th>
                    </tr>
                </thead>
                <tbody id="auRows" aria-live="polite"></tbody>
            </table>
        </div>
        <div class="ex-foot">
            <span id="auCount"></span>
            <nav class="pager" id="auPager" aria-label="เลือกหน้า"></nav>
        </div>
    <?php if ($teachersMode): ?>
        </div>
    <?php endif; ?>
    </section>
</div>

<?php /* ---------- ฟอร์มผู้ใช้ ---------- */ ?>
<div class="modal" id="auModal" role="dialog" aria-modal="true" aria-labelledby="auModalTitle">
    <form class="modal__box" id="auForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="auModalTitle">เพิ่มผู้ใช้</h2>
                <p class="muted" id="auModalSub">สร้างบัญชีและกำหนดบทบาทในระบบ</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="auFormError" role="alert" hidden><b></b></div>
        <?php /* ---------- บทบาท ---------- */ ?>
        <fieldset class="au-sec" aria-describedby="fRolesError"<?= $teachersMode ? ' hidden' : '' ?>>
            <legend class="au-sec__title"><span class="au-sec__no" aria-hidden="true">1</span>บทบาท<span class="req">*</span></legend>
            <p class="au-sec__hint">เลือกได้มากกว่า 1 บทบาท · ช่องที่ต้องกรอกจะเปลี่ยนตามบทบาท</p>
            <div class="au-roles__list" id="fRoles"></div>
            <span class="field__error" id="fRolesError" hidden></span>
        </fieldset>
        <?php /* ---------- ข้อมูลบัญชี ---------- */ ?>
        <fieldset class="au-sec">
            <legend class="au-sec__title"><span class="au-sec__no" aria-hidden="true"><?= $secNo + 1 ?></span>ข้อมูลบัญชี</legend>
            <div class="form-grid">
                <div class="field span-2">
                    <label class="field__label" for="fName">ชื่อ–นามสกุล<span class="req">*</span></label>
                    <input class="input" id="fName" maxlength="100" autocomplete="off" aria-describedby="fNameError">
                    <span class="field__error" id="fNameError" hidden></span>
                </div>
                <div class="field span-2">
                    <label class="field__label" for="fEmail">อีเมล<span class="req">*</span></label>
                    <input class="input" id="fEmail" type="email" maxlength="254" autocomplete="off" placeholder="name@go.buu.ac.th" aria-describedby="fEmailHint fEmailError">
                    <small class="field__hint" id="fEmailHint">ใช้อีเมลนี้เข้าสู่ระบบ</small>
                    <span class="field__error" id="fEmailError" hidden></span>
                </div>
                <div class="field span-2" id="fCodeBox" hidden>
                    <label class="field__label" for="fCode">รหัสนิสิต</label>
                    <input class="input" id="fCode" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="ตัวเลข 8 หลัก" aria-describedby="fCodeError">
                    <span class="field__error" id="fCodeError" hidden></span>
                </div>
            </div>
            <div class="form-grid au-staff" id="fStaffBox" hidden>
                <div class="field">
                    <label class="field__label" for="fTitle">ตำแหน่งวิชาการ</label>
                    <input class="input" id="fTitle" maxlength="50" list="fTitleList" autocomplete="off" placeholder="เช่น ผู้ช่วยศาสตราจารย์">
                    <datalist id="fTitleList"><option value="อาจารย์"><option value="ผู้ช่วยศาสตราจารย์"><option value="รองศาสตราจารย์"><option value="ศาสตราจารย์"></datalist>
                </div>
                <div class="field">
                    <label class="field__label" for="fStaff">รหัสบุคลากร</label>
                    <input class="input" id="fStaff" maxlength="30" autocomplete="off">
                </div>
                <div class="field span-2">
                    <label class="field__label" for="fDept">สาขาวิชาที่สังกัด</label>
                    <input class="input" id="fDept" maxlength="120" list="fDeptList" autocomplete="off" placeholder="พิมพ์หรือเลือกจากรายการ">
                    <datalist id="fDeptList"></datalist>
                </div>
            </div>
        </fieldset>
        <?php /* ---------- การเข้าสู่ระบบ ---------- */ ?>
        <fieldset class="au-sec">
            <legend class="au-sec__title"><span class="au-sec__no" aria-hidden="true"><?= $secNo + 2 ?></span>การเข้าสู่ระบบ</legend>
            <div class="au-seg" role="radiogroup" aria-label="รหัสผ่าน">
                <label class="au-seg__opt"><input type="radio" name="passMode" value="auto" checked><span id="fPassAutoText">ให้ระบบสุ่มรหัสผ่าน</span></label>
                <label class="au-seg__opt"><input type="radio" name="passMode" value="set"><span id="fPassSetText">ตั้งรหัสผ่านเอง</span></label>
            </div>
            <div class="field" id="fPassBox" hidden>
                <label class="field__label" for="fPass">รหัสผ่าน</label>
                <input class="input" id="fPass" type="password" autocomplete="new-password" aria-describedby="fPassHint fPassError">
                <small class="field__hint" id="fPassHint">อย่างน้อย 6 ตัวอักษร</small>
                <span class="field__error" id="fPassError" hidden></span>
            </div>
            <p class="au-sec__hint" id="fPassNote">ระบบจะแสดงรหัสผ่านชั่วคราวให้คัดลอกหลังบันทึก</p>
            <label class="au-switch">
                <input type="checkbox" id="fActive" checked>
                <span class="au-switch__track" aria-hidden="true"></span>
                <span><b>เปิดใช้งานบัญชี</b><small>ปิดไว้ ผู้ใช้จะเข้าสู่ระบบไม่ได้ แต่ข้อมูลเดิมยังอยู่</small></span>
            </label>
        </fieldset>
        <div class="modal__foot au-foot">
            <button class="btn btn--danger-outline" type="button" id="auDelete" hidden><?= $teachersMode ? 'ลบอาจารย์' : 'ลบผู้ใช้' ?></button>
            <span class="grow"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="auSave">บันทึก</button>
        </div>
    </form>
</div>
<?php /* ---------- รหัสผ่านชั่วคราว ---------- */ ?>
<div class="modal" id="auPassModal" role="dialog" aria-modal="true" aria-labelledby="auPassTitle">
    <div class="modal__box modal__box--sm">
        <div class="modal__head">
            <div class="grow">
                <h2 id="auPassTitle">สร้างบัญชีแล้ว</h2>
                <p class="muted" id="auPassWho"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <p class="au-pass__label">รหัสผ่านชั่วคราว</p>
        <div class="au-pass">
            <code id="auPassCode"></code>
            <button class="btn btn--secondary btn--sm" type="button" id="auPassCopy">คัดลอก</button>
        </div>
        <p class="au-pass__note">ระบบแสดงรหัสนี้ครั้งเดียว ส่งให้เจ้าของบัญชีแล้วแนะนำให้เปลี่ยนรหัสผ่านหลังเข้าสู่ระบบ</p>
        <div class="modal__foot">
            <button class="btn btn--primary" type="button" data-modal-close>เสร็จแล้ว</button>
        </div>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
