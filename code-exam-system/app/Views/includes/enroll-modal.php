<?php /* ---------- ลงทะเบียนนิสิต ---------- */ ?>
<div class="modal" id="enrollModal" role="dialog" aria-modal="true" aria-labelledby="enrollTitle">
    <div class="modal__box modal__box--lg">
        <div class="modal__head">
            <div class="grow">
                <h2 id="enrollTitle">ลงทะเบียนนิสิตในวิชานี้</h2>
                <p class="muted" id="enrollSub">แสดงเฉพาะนิสิตที่กำลังศึกษาในหลักสูตรฉบับเดียวกับรายวิชา</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="enrollError" role="alert" hidden><b></b></div>
        <div class="alert" id="enrollNoPerm" role="note" hidden><?= ui_icon('lock', 22) ?><div><b>ค้นหานิสิตไม่ได้</b><span>การเลือกนิสิตใช้ได้เฉพาะผู้ดูแลระบบและเจ้าหน้าที่วิชาการ กรุณาให้เจ้าหน้าที่วิชาการลงทะเบียนแทน</span></div></div>
        <div id="enrollBody">
            <div class="en-filters">
                <div class="field field--sm">
                    <label class="field__label" for="enrollSection">ลงในกลุ่ม<span class="req">*</span></label>
                    <select class="select" id="enrollSection"></select>
                </div>
                <div class="field field--sm">
                    <label class="field__label" for="enrollYear">ชั้นปี</label>
                    <select class="select" id="enrollYear"><option value="">ทุกชั้นปี</option></select>
                </div>
                <div class="field grow">
                    <label class="field__label" for="enrollSearch">ค้นหา</label>
                    <input class="input" type="search" id="enrollSearch" placeholder="รหัสนิสิต หรือชื่อ" autocomplete="off">
                </div>
            </div>
            <details class="en-paste">
                <summary>วางรายการรหัสนิสิตจาก Excel</summary>
                <div class="field">
                    <label class="field__label" for="enrollCodes">รหัสนิสิต คั่นด้วยขึ้นบรรทัดใหม่ ช่องว่าง หรือจุลภาค</label>
                    <textarea class="textarea" id="enrollCodes" rows="3" placeholder="66160001&#10;66160002"></textarea>
                </div>
                <button class="btn btn--secondary btn--sm" type="button" id="enrollPick">เลือกตามรายการนี้</button>
                <span class="muted small" id="enrollPickMsg" aria-live="polite"></span>
            </details>
            <div class="en-bar">
                <label class="en-all"><input type="checkbox" id="enrollAll"> เลือกทั้งหมดที่แสดง</label>
                <span class="muted" id="enrollCount" aria-live="polite"></span>
            </div>
            <div class="en-list" id="enrollList" aria-live="polite"><p class="muted">กำลังโหลด…</p></div>
        </div>
        <div class="modal__foot">
            <span class="muted grow" id="enrollProgress" aria-live="polite"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
            <button class="btn btn--primary" type="button" id="enrollSave" disabled>ลงทะเบียน</button>
        </div>
    </div>
</div>
