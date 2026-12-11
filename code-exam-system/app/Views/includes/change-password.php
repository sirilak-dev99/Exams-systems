<?php /* ---------- เปลี่ยนรหัสผ่าน ---------- */ ?>
<form class="form-stack cp-form" id="cpForm" novalidate>
    <div class="alert alert--success" id="cpDone" role="status" tabindex="-1" hidden><b>เปลี่ยนรหัสผ่านเรียบร้อยแล้ว</b><span>ครั้งต่อไปให้เข้าสู่ระบบด้วยรหัสผ่านใหม่</span></div>
    <div class="alert alert--danger" id="cpError" role="alert" hidden><b></b></div>
    <div class="field">
        <label class="field__label" for="cpCurrent">รหัสผ่านปัจจุบัน<span class="req">*</span></label>
        <input class="input" id="cpCurrent" type="password" autocomplete="current-password" required aria-describedby="cpCurrentError">
        <span class="field__error" id="cpCurrentError" hidden></span>
    </div>
    <div class="field">
        <label class="field__label" for="cpNew">รหัสผ่านใหม่<span class="req">*</span></label>
        <input class="input" id="cpNew" type="password" autocomplete="new-password" minlength="6" required aria-describedby="cpNewHint cpNewError">
        <span class="field__hint" id="cpNewHint">อย่างน้อย 6 ตัวอักษร และไม่ซ้ำกับรหัสผ่านเดิม</span>
        <span class="field__error" id="cpNewError" hidden></span>
    </div>
    <div class="field">
        <label class="field__label" for="cpNew2">ยืนยันรหัสผ่านใหม่<span class="req">*</span></label>
        <input class="input" id="cpNew2" type="password" autocomplete="new-password" required aria-describedby="cpNew2Error">
        <span class="field__error" id="cpNew2Error" hidden></span>
    </div>
    <div>
        <button class="btn btn--primary" type="submit">เปลี่ยนรหัสผ่าน</button>
    </div>
</form>
