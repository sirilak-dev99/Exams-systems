<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คู่มือชิ้นส่วน';
$pageTitle   = 'คู่มือชิ้นส่วน';
$pageScripts = ['/js/pages/styleguide.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="sg">
    <?php /* ---------- หัวหน้าเพจ ---------- */ ?>
    <?php $banner = [
        'id' => 'sgTitle',
        'icon' => 'layers',
        'title' => 'คู่มือชิ้นส่วน',
        'text' => 'ชิ้นส่วนมาตรฐานที่ทุกหน้าใช้ร่วมกัน ทำหน้าใหม่ให้เลือกจากหน้านี้ก่อนเขียนคลาสเอง',
        'actions' => '<button class="btn btn--secondary" type="button" data-sg-toast>ลองแจ้งเตือน</button><button class="btn btn--primary" type="button" data-sg-open="sgModalMd">+ ปุ่มหลัก</button>',
    ]; require dirname(__DIR__) . '/includes/page-banner.php'; ?>

    <?php /* ---------- ปุ่ม ---------- */ ?>
    <section class="card" aria-labelledby="sgBtn">
        <div class="card__head"><h2 id="sgBtn">ปุ่ม</h2></div>
        <p class="field__hint">ปุ่มหลัก 1 ปุ่มต่อหน้าหรือต่อ popup · ปุ่มรองใช้กับคำสั่งอื่น · ปุ่มโปร่งใช้กับ "ยกเลิก" · ปุ่มแดงใช้กับการลบเท่านั้น</p>
        <div class="sg-row">
            <button class="btn btn--primary" type="button">บันทึก</button>
            <button class="btn btn--secondary" type="button"><?= ui_icon('copy', 18) ?> คัดลอก</button>
            <button class="btn btn--ghost" type="button">ยกเลิก</button>
            <button class="btn btn--danger" type="button">ลบ</button>
            <button class="btn btn--primary" type="button" disabled>ปิดใช้งาน</button>
            <button class="btn btn--secondary btn--sm" type="button">ปุ่มเล็ก</button>
        </div>
    </section>

    <?php /* ---------- ฟอร์ม ---------- */ ?>
    <section class="card" aria-labelledby="sgForm">
        <div class="card__head"><h2 id="sgForm">ฟอร์ม</h2></div>
        <div class="form-section">
            <h3 class="form-section__head"><span class="form-section__num" aria-hidden="true">1</span>ข้อมูลทั่วไป</h3>
            <p class="form-section__hint">หัวข้อย่อยใช้เมื่อฟอร์มยาวเกิน 6 ช่อง</p>
            <div class="form-grid">
                <div class="field">
                    <label class="field__label" for="sgName">ชื่อชุดสอบ<span class="req">*</span></label>
                    <input class="input" id="sgName" placeholder="เช่น สอบกลางภาค" aria-describedby="sgNameHint">
                    <span class="field__hint" id="sgNameHint">ไม่เกิน 150 ตัวอักษร</span>
                </div>
                <div class="field">
                    <label class="field__label" for="sgKind">ประเภท</label>
                    <select class="select" id="sgKind"><option>สอบกลางภาค</option><option>สอบปลายภาค</option></select>
                </div>
                <div class="field">
                    <label class="field__label" for="sgBad">รหัสวิชา<span class="req">*</span></label>
                    <input class="input" id="sgBad" value="NU" aria-invalid="true" aria-describedby="sgBadError">
                    <span class="field__error" id="sgBadError">รหัสวิชาต้องมีอย่างน้อย 5 ตัวอักษร</span>
                </div>
                <div class="field">
                    <label class="field__label" for="sgRo">ปีการศึกษา</label>
                    <input class="input" id="sgRo" value="2569" readonly>
                </div>
                <div class="field span-2">
                    <label class="field__label" for="sgNote">หมายเหตุ</label>
                    <textarea class="input textarea" id="sgNote" rows="3"></textarea>
                </div>
            </div>
        </div>
        <div class="form-section">
            <h3 class="form-section__head"><span class="form-section__num" aria-hidden="true">2</span>การ์ดตัวเลือก</h3>
            <div class="choice-cards" role="radiogroup" aria-label="วิธีได้ข้อสอบ">
                <label class="choice-card"><input type="radio" name="sgWay" checked><span><b>ให้ระบบสุ่มให้</b><small>บอกแค่จำนวนข้อ</small></span></label>
                <label class="choice-card"><input type="radio" name="sgWay"><span><b>เลือกข้อเอง</b><small>ติ๊กเลือกจากคลังทีละข้อ</small></span></label>
                <label class="choice-card"><input type="checkbox"><span><b>สลับลำดับข้อ</b><small>แบบเลือกได้หลายข้อ</small></span></label>
            </div>
        </div>
    </section>

    <?php /* ---------- ตัวเลขสรุปและป้ายสถานะ ---------- */ ?>
    <section class="card" aria-labelledby="sgStat">
        <div class="card__head"><h2 id="sgStat">ตัวเลขสรุปและป้ายสถานะ</h2></div>
        <ul class="cs-tiles" aria-label="ตัวอย่างตัวเลขสรุป">
            <li class="cs-tile"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('clip', 18) ?></span><span class="cs-tile__label">ชุดสอบทั้งหมด</span></span><b>8 ชุด</b><span class="cs-tile__sub">เผยแพร่ 2 · ฉบับร่าง 0</span></li>
            <li class="cs-tile"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('users', 18) ?></span><span class="cs-tile__label">นิสิต</span></span><b>12 คน</b><span class="cs-tile__sub">กำลังศึกษา 12</span></li>
            <li class="cs-tile"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('check', 18) ?></span><span class="cs-tile__label">ตรวจแล้ว</span></span><b>3</b><span class="cs-tile__sub is-warn">ค้างตรวจ 2</span></li>
        </ul>
        <div class="sg-row">
            <span class="badge badge--active">ใช้งาน</span>
            <span class="badge badge--published">เผยแพร่</span>
            <span class="badge badge--closed">ปิดการสอบ</span>
            <span class="badge badge--draft">ฉบับร่าง</span>
            <span class="badge badge--plain">ป้ายธรรมดา</span>
        </div>
    </section>

    <?php /* ---------- ข้อความแจ้ง ---------- */ ?>
    <section class="card" aria-labelledby="sgAlert">
        <div class="card__head"><h2 id="sgAlert">ข้อความแจ้งและสถานะว่าง</h2></div>
        <div class="alert" role="status"><b>บันทึกแบบร่างแล้ว</b> ยังไม่เผยแพร่ให้นิสิต</div>
        <div class="alert alert--warning" role="status"><b>ข้อสอบในคลังไม่พอ</b> 2 ช่องมีข้อไม่ครบ</div>
        <div class="alert alert--danger" role="alert"><b>บันทึกไม่สำเร็จ</b> ลองใหม่อีกครั้ง</div>
        <p class="as-empty">ข้อความว่างแบบสั้น ใช้ในกล่องเล็กหรือในฟอร์ม</p>
        <div class="empty"><?= ui_icon('inbox', 32) ?><b>ยังไม่มีชุดสอบ</b><span>กด "สร้างชุดสอบ" เพื่อเริ่ม</span></div>
    </section>

    <?php /* ---------- ตารางและแท็บ ---------- */ ?>
    <section class="card card--flush" aria-labelledby="sgTable">
        <div class="card__head"><h2 id="sgTable">ตารางในกล่องแบบชิดขอบ</h2></div>
        <div class="cv-tabbar cv-tabbar--line">
            <div class="cv-tabs" role="tablist" aria-label="ตัวอย่างแท็บ">
                <button type="button" role="tab" aria-selected="true"><?= ui_icon('home', 18) ?><span>ภาพรวม</span></button>
                <button type="button" role="tab" aria-selected="false" tabindex="-1"><?= ui_icon('users', 18) ?><span>นิสิต</span></button>
                <button type="button" role="tab" aria-selected="false" tabindex="-1"><?= ui_icon('chart', 18) ?><span>ผลสอบ</span></button>
            </div>
        </div>
        <div class="table-wrap">
            <table class="table">
                <thead><tr><th scope="col">ชื่อชุดสอบ</th><th scope="col">รายวิชา</th><th scope="col">สถานะ</th><th scope="col"><span class="sr-only">จัดการ</span></th></tr></thead>
                <tbody>
                    <tr><td><b>สอบกลางภาค</b></td><td>NU101</td><td><span class="badge badge--published">เผยแพร่</span></td><td class="num"><button class="btn btn--secondary btn--sm" type="button">เปิด</button></td></tr>
                    <tr><td><b>สอบปลายภาค</b></td><td>NU101</td><td><span class="badge badge--draft">ฉบับร่าง</span></td><td class="num"><button class="btn btn--secondary btn--sm" type="button">เปิด</button></td></tr>
                </tbody>
            </table>
        </div>
    </section>

    <?php /* ---------- popup ---------- */ ?>
    <section class="card" aria-labelledby="sgModal">
        <div class="card__head"><h2 id="sgModal">popup</h2></div>
        <p class="field__hint">ทุก popup มีหัวพร้อมปุ่มปิด เนื้อหาเลื่อนได้ และแถบปุ่มติดด้านล่าง ปุ่มหลักอยู่ขวาสุด · เล็ก 460 · กลาง 600 · ใหญ่ 880</p>
        <div class="sg-row">
            <button class="btn btn--secondary" type="button" data-sg-open="sgModalSm">popup เล็ก</button>
            <button class="btn btn--secondary" type="button" data-sg-open="sgModalMd">popup กลาง (ฟอร์ม)</button>
            <button class="btn btn--secondary" type="button" data-sg-open="sgModalLg">popup ใหญ่</button>
            <button class="btn btn--secondary" type="button" data-sg-confirm>กล่องยืนยัน</button>
            <button class="btn btn--secondary" type="button" data-sg-confirm="danger">กล่องยืนยันการลบ</button>
            <button class="btn btn--secondary" type="button" data-sg-prompt>กล่องกรอกข้อความ</button>
        </div>
    </section>
</div>

<?php /* ---------- popup ตัวอย่าง ---------- */ ?>
<div class="modal" id="sgModalSm" role="dialog" aria-modal="true" aria-labelledby="sgModalSmTitle">
    <div class="modal__box modal__box--sm">
        <div class="modal__head"><div class="grow"><h2 id="sgModalSmTitle">เปลี่ยนชื่อกลุ่มเรียน</h2><p>ชื่อนี้นิสิตจะเห็นในหน้ารายวิชา</p></div><button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button></div>
        <div class="field"><label class="field__label" for="sgSmName">ชื่อกลุ่ม</label><input class="input" id="sgSmName" value="กลุ่ม 01"></div>
        <div class="modal__foot"><button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button><button class="btn btn--primary" type="button" data-modal-close>บันทึก</button></div>
    </div>
</div>

<div class="modal" id="sgModalMd" role="dialog" aria-modal="true" aria-labelledby="sgModalMdTitle">
    <form class="modal__box" novalidate>
        <div class="modal__head"><div class="grow"><h2 id="sgModalMdTitle">เพิ่มภาคการศึกษา</h2><p>ปีการศึกษาและภาคเรียนต้องไม่ซ้ำกับภาคที่มีอยู่</p></div><button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button></div>
        <div class="form-section">
            <h3 class="form-section__head"><span class="form-section__num" aria-hidden="true">1</span>ภาคเรียน</h3>
            <div class="form-grid">
                <div class="field"><label class="field__label" for="sgMdYear">ปีการศึกษา (พ.ศ.)<span class="req">*</span></label><input class="input" id="sgMdYear" placeholder="เช่น 2569"></div>
                <div class="field"><label class="field__label" for="sgMdTerm">ภาคเรียน<span class="req">*</span></label><select class="select" id="sgMdTerm"><option>ภาค 1</option><option>ภาค 2</option><option>ฤดูร้อน</option></select></div>
            </div>
        </div>
        <div class="form-section">
            <h3 class="form-section__head"><span class="form-section__num" aria-hidden="true">2</span>สถานะ</h3>
            <div class="choice-cards">
                <label class="choice-card"><input type="radio" name="sgMdSt" checked><span><b>ภาคปัจจุบัน</b><small>ใช้เป็นค่าเริ่มต้นของทุกหน้า</small></span></label>
                <label class="choice-card"><input type="radio" name="sgMdSt"><span><b>ภาคถัดไป</b><small>เตรียมเปิดสอนล่วงหน้า</small></span></label>
            </div>
        </div>
        <div class="modal__foot"><button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button><button class="btn btn--primary" type="button" data-modal-close>บันทึกภาคการศึกษา</button></div>
    </form>
</div>

<div class="modal" id="sgModalLg" role="dialog" aria-modal="true" aria-labelledby="sgModalLgTitle">
    <div class="modal__box modal__box--lg">
        <div class="modal__head"><div class="grow"><h2 id="sgModalLgTitle">รายละเอียดนิสิต</h2><p>popup ใหญ่ใช้กับข้อมูลหลายส่วนหรือตาราง</p></div><button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button></div>
        <div class="table-wrap">
            <table class="table">
                <thead><tr><th scope="col">รายวิชา</th><th scope="col">ภาค</th><th scope="col">สถานะ</th></tr></thead>
                <tbody>
                    <tr><td>NU101 การพยาบาลพื้นฐาน</td><td>1/2569</td><td><span class="badge badge--published">ผ่าน</span></td></tr>
                    <tr><td>NU102 กายวิภาคศาสตร์</td><td>1/2569</td><td><span class="badge badge--closed">ไม่ผ่าน</span></td></tr>
                </tbody>
            </table>
        </div>
        <div class="modal__foot"><button class="btn btn--primary" type="button" data-modal-close>ปิด</button></div>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
