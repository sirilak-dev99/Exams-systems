<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ข่าวประกาศ';
$pageScripts = ['/js/pages/admin-news.js'];
require dirname(__DIR__) . '/includes/header.php';

$canManageNews = Security::hasAnyRole(['admin', 'super_admin', 'academic_staff']) || Security::hasPermission('system.settings');
?>
<div class="rh an-page" id="adminNews" data-manage="<?= $canManageNews ? '1' : '0' ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <?php
    $anKpi = fn (string $id, string $icon, string $label): string =>
        '<li><a href="#anSec"><span class="home-kpi__icon" aria-hidden="true">' . ui_icon($icon, 20) . '</span>'
        . '<span class="home-kpi__text"><b id="' . $id . '">—</b><span>' . Security::escape($label) . '</span><small class="home-kpi__sub" id="' . $id . 'Sub"></small></span></a></li>';
    ?>
    <section class="home-head nw-head" aria-labelledby="anTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="anTitle">ข่าวประกาศ</h1>
                <p class="home-head__date"><?= ui_icon('news', 18) ?><span>สร้างและเผยแพร่ข่าวให้นิสิต อาจารย์ หรือทุกคนในระบบ</span></p>
            </div>
            <button class="btn slc-head__btn nw-head__btn" type="button" id="anNew">+ สร้างข่าว</button>
        </div>
        <ul class="home-kpis" aria-label="สรุปข่าว">
            <?= $anKpi('anKpiAll', 'news', 'ข่าวทั้งหมด') ?>
            <?= $anKpi('anKpiStudent', 'school', 'ส่งถึงนิสิต') ?>
            <?= $anKpi('anKpiTeacher', 'users', 'ส่งถึงอาจารย์') ?>
            <?= $anKpi('anKpiLast', 'calendar', 'ข่าวล่าสุด') ?>
        </ul>
    </section>

    <div class="alert alert--danger" id="anError" role="alert" hidden><b></b></div>

    <?php /* ---------- รายการ ---------- */ ?>
    <section class="home-sec nw-sec an-card" id="anSec" aria-labelledby="anListTitle">
        <div class="home-sec__head">
            <h2 id="anListTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('news', 18) ?></span>รายการข่าว</h2>
            <span class="muted" id="anCount" aria-live="polite"></span>
        </div>
        <div class="an-tools nw-bar" id="anTools">
            <div class="an-seg" id="anTabs" role="group" aria-label="กรองตามผู้รับ"></div>
            <label class="qb-search an-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาข่าว</span><input id="anSearch" type="search" placeholder="ค้นหาหัวข้อหรือเนื้อหา" autocomplete="off"></label>
        </div>
        <div class="an-list nw-list" id="anList" aria-live="polite"></div>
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
