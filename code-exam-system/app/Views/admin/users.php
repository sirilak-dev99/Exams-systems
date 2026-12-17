<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผู้ใช้และสิทธิ์';
$pageScripts = ['/js/pages/admin-users.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<?php /* ---------- หัวข้อ ---------- */ ?>
<div class="page-head">
    <div class="page-head__text">
        <h1>ผู้ใช้และสิทธิ์</h1>
        <p>บัญชีผู้ใช้ บทบาท และการเปิดหรือปิดการใช้งาน</p>
    </div>
</div>

<div class="at-page" id="adminUsers" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>">
    <?php /* ---------- สรุป ---------- */ ?>
    <section class="at-now cat-hero as-hero au-hero" aria-labelledby="auHeroTitle">
        <span class="at-now__icon" aria-hidden="true"><?= ui_icon('shield', 30) ?></span>
        <div class="at-now__main">
            <span class="at-now__eyebrow">ผู้ใช้ทั้งหมด</span>
            <h2 id="auHeroTitle">— คน</h2>
            <p class="at-now__dates" id="auHeroSub">กำลังนับจำนวนผู้ใช้</p>
        </div>
        <dl class="at-now__progress cat-hero__stats" id="auStats" aria-label="จำนวนผู้ใช้ตามบทบาท"></dl>
        <button class="btn btn--primary at-now__add" type="button" id="auNew">+ เพิ่มผู้ใช้</button>
    </section>

    <?php /* ---------- แท็บและตัวกรอง ---------- */ ?>
    <div class="cat-card as-card">
        <nav class="cv-tabbar cat-tabbar cat-tabbar--formal" aria-label="ผู้ใช้และสิทธิ์">
            <div class="cv-tabs cat-tabs">
                <a href="<?= Security::escape($appUrl) ?>/admin/users" aria-current="page"><?= ui_icon('users', 18) ?><span>ผู้ใช้</span></a>
                <a href="<?= Security::escape($appUrl) ?>/admin/roles"><?= ui_icon('shield', 18) ?><span>บทบาทและสิทธิ์</span></a>
            </div>
        </nav>
        <section class="card qb-filters" role="search" aria-label="ตัวกรองผู้ใช้">
            <label class="qb-filter" for="auRole">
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
            <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาผู้ใช้</span><input type="search" id="auSearch" placeholder="ชื่อ อีเมล หรือรหัสนิสิต" autocomplete="off"></label>
        </section>
    </div>

    <div class="alert alert--danger" id="auError" role="alert" hidden><b></b></div>

    <?php /* ---------- รายการ ---------- */ ?>
    <section class="card card--flush" aria-labelledby="auListTitle">
        <div class="card__head ex-head">
            <h2 id="auListTitle"><?= ui_icon('users', 24) ?> รายชื่อผู้ใช้</h2>
        </div>
        <div class="table-wrap">
            <table class="table qb-table au-table">
                <thead>
                    <tr>
                        <th scope="col">ผู้ใช้</th>
                        <th scope="col">รหัสนิสิต</th>
                        <th scope="col">บทบาท</th>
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
            <button class="btn btn--secondary btn--sm" type="button" id="auMore" hidden>แสดงเพิ่ม</button>
        </div>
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
        <div class="form-grid">
            <div class="field span-2">
                <label class="field__label" for="fName">ชื่อ–นามสกุล<span class="req">*</span></label>
                <input class="input" id="fName" maxlength="100" autocomplete="off" aria-describedby="fNameError">
                <span class="field__error" id="fNameError" hidden></span>
            </div>
            <div class="field">
                <label class="field__label" for="fEmail">อีเมล<span class="req">*</span></label>
                <input class="input" id="fEmail" type="email" maxlength="254" autocomplete="off" placeholder="name@go.buu.ac.th" aria-describedby="fEmailError">
                <span class="field__error" id="fEmailError" hidden></span>
            </div>
            <div class="field">
                <label class="field__label" for="fCode">รหัสนิสิต</label>
                <input class="input" id="fCode" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="ตัวเลข 8 หลัก" aria-describedby="fCodeHint fCodeError">
                <small class="field__hint" id="fCodeHint">เว้นว่างสำหรับอาจารย์และเจ้าหน้าที่</small>
                <span class="field__error" id="fCodeError" hidden></span>
            </div>
            <div class="field span-2">
                <label class="field__label" for="fPass">รหัสผ่าน<span class="req" id="fPassReq">*</span></label>
                <input class="input" id="fPass" type="password" autocomplete="new-password" aria-describedby="fPassHint fPassError">
                <small class="field__hint" id="fPassHint">อย่างน้อย 6 ตัวอักษร</small>
                <span class="field__error" id="fPassError" hidden></span>
            </div>
        </div>
        <fieldset class="au-roles" aria-describedby="fRolesError">
            <legend class="field__label">บทบาท<span class="req">*</span></legend>
            <div class="au-roles__list" id="fRoles"></div>
            <span class="field__error" id="fRolesError" hidden></span>
        </fieldset>
        <label class="check au-active">
            <input type="checkbox" id="fActive" checked>
            <span><b>เปิดใช้งานบัญชี</b><small>ปิดไว้ ผู้ใช้จะเข้าสู่ระบบไม่ได้ แต่ข้อมูลเดิมยังอยู่</small></span>
        </label>
        <div class="modal__foot au-foot">
            <button class="btn btn--danger-outline" type="button" id="auDelete" hidden>ลบผู้ใช้</button>
            <span class="grow"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="auSave">บันทึก</button>
        </div>
    </form>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
