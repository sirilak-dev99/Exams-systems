<?php /* ---------- พื้นที่ตรวจข้อเขียน ---------- */ ?>
<div class="gr">
    <aside class="ed-panel gr-side" aria-label="ข้อเขียนในชุดนี้">
        <h2>ข้อเขียนในชุดนี้</h2>
        <div class="gr-qs" id="grQs"></div>
        <label class="qf-check"><input type="checkbox" id="grMine"> <span>เฉพาะงานที่มอบหมายให้ฉัน</span></label>
        <div class="gr-graders">
            <b>ผู้ตรวจข้อนี้</b>
            <ul id="grGraders"></ul>
        </div>
        <div class="gr-offline">
            <b>ตรวจนอกระบบ</b>
            <a class="btn btn--secondary btn--sm btn--block" id="grWord" href="#">ดาวน์โหลดคำตอบทั้งหมด (Word)</a>
        </div>
    </aside>
    <div class="gr-main">
        <div class="alert alert--danger" id="grError" role="alert" hidden><b></b></div>
        <div id="grEmpty"></div>
        <div id="grWork" hidden>
            <section class="ed-panel" aria-labelledby="grQHead">
                <span class="muted" id="grQHead"></span>
                <p class="gr-stem" id="grStem"></p>
            </section>
            <section class="ed-panel" aria-label="สถานะคำตอบ">
                <div class="gr-grid-head">
                    <h2 class="gr-grid-head__title">คำตอบของนิสิต <span class="muted" id="grCount"></span></h2>
                    <ul class="gr-legend" id="grLegend" aria-label="สถานะคำตอบ"></ul>
                </div>
                <div class="gr-bar" id="grBar" aria-hidden="true"><i class="gr-bar__done"></i><i class="gr-bar__busy"></i></div>
                <div class="gr-grid" id="grGrid"></div>
            </section>
            <section class="ed-panel" aria-labelledby="grCur">
                <div class="gr-ans-head"><b id="grCur"></b><span class="muted" id="grWho"></span><button class="btn btn--ghost btn--sm" type="button" id="grReassign">เปลี่ยนผู้ตรวจ</button></div>
                <div class="gr-answer" id="grAnswer"></div>
            </section>
            <form class="ed-panel gr-score" id="grForm" novalidate>
                <div class="gr-score__head"><h2>ให้คะแนนตามเกณฑ์</h2><span class="gr-total"><small>คะแนนรวม</small><b id="grSum"></b></span></div>
                <p class="gr-lock" id="grLock" role="status" hidden></p>
                <div class="gr-crit" id="grCrit"></div>
                <button class="gr-add" type="button" id="grAddCrit">+ เพิ่มเกณฑ์การให้คะแนน</button>
                <div class="field"><label class="field__label" for="grComment">ความเห็นถึงนิสิต <span class="muted">(ไม่บังคับ)</span></label><textarea class="textarea" id="grComment" rows="3"></textarea></div>
                <div class="field" id="grReasonBox" hidden><label class="field__label" for="grReason">เหตุผลที่แก้คะแนน <span class="req">*</span></label><input class="input" id="grReason" maxlength="255" aria-describedby="grReasonError"><small class="field__error" id="grReasonError" hidden></small></div>
                <div class="gr-actions"><button class="btn btn--secondary" type="button" id="grPrev">‹ ก่อนหน้า</button><button class="btn btn--primary" type="submit" id="grSave">บันทึก แล้วไปคำตอบถัดไป ›</button></div>
                <p class="qf-hint">กดบันทึกแล้วคะแนนเข้าระบบทันที · แก้ได้ภายหลัง ระบบเก็บประวัติคะแนนเดิมไว้</p>
                <p class="gr-keys" id="grKeys"><span>ทางลัด:</span> <kbd>Ctrl</kbd>+<kbd>Enter</kbd> บันทึก · <kbd>←</kbd> <kbd>→</kbd> คำตอบก่อนหน้า/ถัดไป <span class="muted">(เมื่อไม่ได้พิมพ์ในช่อง)</span></p>
                <details class="er-explain" id="grHistBox" hidden><summary>ประวัติคะแนนของคำตอบนี้</summary><ul class="er-history" id="grHist"></ul></details>
            </form>
        </div>
    </div>
</div>

<?php /* ---------- เปลี่ยนผู้ตรวจ ---------- */ ?>
<div class="modal" id="grModal" role="dialog" aria-modal="true" aria-labelledby="grModalTitle">
    <form class="modal__box" id="grModalForm" novalidate>
        <div class="modal__head"><div class="grow"><h2 id="grModalTitle">เปลี่ยนผู้ตรวจ</h2><p class="muted">คำตอบนี้จะย้ายไปให้ผู้ตรวจที่เลือก · ผู้ตรวจเดิมจะไม่เห็นงานนี้อีก</p></div><button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button></div>
                            <div class="alert alert--danger" id="grModalError" role="alert" hidden><b></b></div>
            <div class="field"><label class="field__label" for="grGrader">ผู้ตรวจ</label><select class="select" id="grGrader"></select></div>
        <div class="modal__foot"><button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button><button class="btn btn--primary" type="submit">มอบหมาย</button></div>
    </form>
</div>
