<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ประชาสัมพันธ์';
$pageScripts = ['/js/pages/admin-news.js'];
require dirname(__DIR__) . '/includes/header.php';

$canManageNews = Security::hasAnyRole(['admin', 'super_admin', 'academic_staff']) || Security::hasPermission('system.settings');
?>
<div class="rh an-page" id="adminNews" data-manage="<?= $canManageNews ? '1' : '0' ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-labelledby="anTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="dash-hero__icon" aria-hidden="true"><?= ui_icon('news', 64) ?></span>
        <div class="greet__text">
            <h1 id="anTitle">ข่าวประชาสัมพันธ์</h1>
            <p>สร้างและเผยแพร่ข่าวให้นิสิต อาจารย์ หรือทุกคนในระบบ</p>
        </div>
        <div class="hub-hero__actions">
            <button class="btn btn--primary" type="button" id="anNew">+ สร้างข่าว</button>
        </div>
    </section>

    <div class="alert alert--danger" id="anError" role="alert" hidden><b></b></div>

    <?php /* ---------- รายการ ---------- */ ?>
    <section class="card card--flush an-card" aria-labelledby="anListTitle">
        <div class="card__head an-card__head">
            <h2 id="anListTitle"><?= ui_icon('news', 24) ?> รายการข่าว</h2>
            <span class="an-count" id="anCount" aria-live="polite"></span>
        </div>
        <div class="an-tools" id="anTools">
            <div class="an-seg" id="anTabs" role="group" aria-label="กรองตามผู้รับ"></div>
            <label class="qb-search an-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาข่าว</span><input id="anSearch" type="search" placeholder="ค้นหาหัวข้อหรือเนื้อหา" autocomplete="off"></label>
        </div>
        <div class="an-list" id="anList" aria-live="polite"></div>
    </section>
</div>

<?php /* ---------- ฟอร์มข่าว ---------- */ ?>
<div class="modal" id="anModal" role="dialog" aria-modal="true" aria-labelledby="anModalTitle">
    <form class="modal__box an-form" id="anForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="anModalTitle">สร้างข่าว</h2>
                <p class="muted">ข่าวจะแสดงในหน้าข่าวและหน้าหลักของผู้รับทันทีที่บันทึก</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="anFormError" role="alert" hidden><b></b></div>
        <div class="field">
            <label class="field__label" for="nTitle">หัวข้อ<span class="req">*</span></label>
            <input class="input" id="nTitle" maxlength="255" autocomplete="off" aria-describedby="nTitleError">
            <span class="field__error" id="nTitleError" hidden></span>
        </div>
        <fieldset class="an-target">
            <legend class="field__label">ส่งถึง<span class="req">*</span></legend>
            <div class="qf-chips">
                <label class="qf-chip"><input type="radio" name="nTarget" value="all" checked><span>ทุกคน</span></label>
                <label class="qf-chip"><input type="radio" name="nTarget" value="student"><span>นิสิต</span></label>
                <label class="qf-chip"><input type="radio" name="nTarget" value="teacher"><span>อาจารย์</span></label>
                <label class="qf-chip"><input type="radio" name="nTarget" value="academic_staff"><span>เจ้าหน้าที่วิชาการ</span></label>
                <label class="qf-chip"><input type="radio" name="nTarget" value="admin"><span>ผู้ดูแลระบบ</span></label>
            </div>
        </fieldset>
        <div class="field">
            <label class="field__label" for="nContent">เนื้อหา<span class="req">*</span></label>
            <textarea class="textarea" id="nContent" rows="7" aria-describedby="nContentHint nContentError"></textarea>
            <small class="field__hint" id="nContentHint">ขึ้นบรรทัดใหม่ได้ตามต้องการ ระบบแสดงเป็นข้อความธรรมดา</small>
            <span class="field__error" id="nContentError" hidden></span>
        </div>
        <fieldset class="an-files">
            <legend class="field__label">ไฟล์แนบ</legend>
            <p class="field__hint">ใส่ลิงก์ที่ขึ้นต้นด้วย https:// หรือ path ในระบบที่ขึ้นต้นด้วย /</p>
            <div class="an-files__list" id="nFiles"></div>
            <button class="btn btn--secondary btn--sm" type="button" id="nAddFile">+ เพิ่มไฟล์แนบ</button>
        </fieldset>
        <div class="modal__foot au-foot">
            <button class="btn btn--danger-outline" type="button" id="anDelete" hidden>ลบข่าว</button>
            <span class="grow"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="anSave">เผยแพร่ข่าว</button>
        </div>
    </form>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
