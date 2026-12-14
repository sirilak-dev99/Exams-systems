<?php
// ---------- ค่าพื้นฐาน ----------
$authLayout = true;
$pageScripts = ['/js/pages/auth.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
    <?php /* ---------- ฝั่งแบรนด์ ---------- */ ?>
    <section class="auth__brand" aria-label="ระบบคลังข้อสอบ">
        <?= ui_icon('brand', 104) ?>
        <p class="auth__org">คณะพยาบาลศาสตร์ · มหาวิทยาลัยบูรพา</p>
        <h1>ระบบคลังข้อสอบ<br>และทดสอบออนไลน์กลาง</h1>
        <p class="auth__lead">ออกข้อสอบ จัดสอบ และดูผลวิเคราะห์ ในระบบเดียว · สำหรับอาจารย์ นิสิต และงานวิชาการ</p>
    </section>

    <?php /* ---------- ฟอร์มเข้าสู่ระบบ ---------- */ ?>
    <section class="auth__side">
        <div class="auth__card">
            <div id="loginPane">
            <h2>เข้าสู่ระบบ</h2>
            <p class="auth__hint">ใช้อีเมลของมหาวิทยาลัยหรือรหัสนิสิต และรหัสผ่าน</p>

            <?php if (!empty($error)): ?>
                <div class="alert alert--danger" role="alert"><b><?= Security::escape($error) ?></b></div>
            <?php endif; ?>

            <form class="form-stack" method="post" action="<?= Security::escape($appUrl) ?>/login">
                <input type="hidden" name="_csrf" value="<?= Security::escape(Security::csrfToken()) ?>">
                <input type="hidden" name="csrf_token" value="<?= Security::escape(Security::csrfToken()) ?>">
                <div class="field">
                    <label class="field__label" for="identifier">อีเมลหรือรหัสนิสิต</label>
                    <input class="input" id="identifier" name="identifier" type="text" value="<?= Security::escape($identifier ?? '') ?>" autocomplete="username" required<?= !empty($error) ? ' aria-invalid="true"' : '' ?>>
                </div>
                <div class="field">
                    <label class="field__label" for="password">รหัสผ่าน</label>
                    <input class="input" id="password" name="password" type="password" autocomplete="current-password" required<?= !empty($error) ? ' aria-invalid="true"' : '' ?>>
                    <button class="link-btn auth__forgot" type="button" data-auth-show="forgotPane">ลืมรหัสผ่าน?</button>
                </div>
                <button class="btn btn--primary btn--block btn--lg" type="submit">เข้าสู่ระบบ</button>
            </form>

            <div class="auth__domains">
                <p><b>นิสิต</b> ใช้อีเมล @go.buu.ac.th</p>
                <p><b>อาจารย์และบุคลากร</b> ใช้อีเมล @nurse.buu.ac.th</p>
            </div>

            <div class="auth__or" aria-hidden="true"><span>หรือ</span></div>
            <button class="btn btn--ghost btn--block" type="button" disabled>เข้าสู่ระบบด้วย Google <small>เร็วๆ นี้</small></button>

            <p class="auth__help">เข้าไม่ได้? ติดต่อผู้ดูแลระบบของคณะ</p>
            </div>

            <?php /* ---------- ลืมรหัสผ่าน ---------- */ ?>
            <div id="forgotPane" hidden>
                <h2>ลืมรหัสผ่าน</h2>
                <p class="auth__hint">กรอกอีเมลของมหาวิทยาลัยหรือรหัสนิสิต ระบบจะส่งคำขอตั้งรหัสผ่านใหม่ให้</p>
                <div class="alert alert--success" id="forgotDone" role="status" tabindex="-1" hidden><b>ส่งคำขอเรียบร้อยแล้ว</b><span>หากบัญชีนี้มีอยู่ในระบบ จะได้รับลิงก์ตั้งรหัสผ่านใหม่ทางอีเมลมหาวิทยาลัย ลิงก์มีอายุ 30 นาที · ถ้าไม่ได้รับ ติดต่อผู้ดูแลระบบของคณะ</span></div>
                <div class="alert alert--danger" id="forgotError" role="alert" hidden><b></b></div>
                <form class="form-stack" id="forgotForm" novalidate>
                    <div class="field">
                        <label class="field__label" for="forgotId">อีเมลหรือรหัสนิสิต</label>
                        <input class="input" id="forgotId" type="text" autocomplete="username" required aria-describedby="forgotIdError">
                        <span class="field__error" id="forgotIdError" hidden></span>
                    </div>
                    <button class="btn btn--primary btn--block btn--lg" type="submit">ส่งคำขอ</button>
                </form>
                <button class="btn btn--ghost btn--block" type="button" data-auth-show="loginPane">← กลับไปหน้าเข้าสู่ระบบ</button>
            </div>

            <?php /* ---------- ตั้งรหัสผ่านใหม่ ---------- */ ?>
            <div id="resetPane" hidden>
                <h2>ตั้งรหัสผ่านใหม่</h2>
                <p class="auth__hint">รหัสผ่านอย่างน้อย 6 ตัวอักษร · ลิงก์นี้ใช้ได้ครั้งเดียว</p>
                <div class="alert alert--success" id="resetDone" role="status" tabindex="-1" hidden><b>ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว</b><span>เข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที</span></div>
                <div class="alert alert--danger" id="resetError" role="alert" hidden><b></b></div>
                <form class="form-stack" id="resetForm" novalidate>
                    <div class="field">
                        <label class="field__label" for="resetPass">รหัสผ่านใหม่</label>
                        <input class="input" id="resetPass" type="password" autocomplete="new-password" minlength="6" required aria-describedby="resetPassError">
                        <span class="field__error" id="resetPassError" hidden></span>
                    </div>
                    <div class="field">
                        <label class="field__label" for="resetPass2">ยืนยันรหัสผ่านใหม่</label>
                        <input class="input" id="resetPass2" type="password" autocomplete="new-password" required aria-describedby="resetPass2Error">
                        <span class="field__error" id="resetPass2Error" hidden></span>
                    </div>
                    <button class="btn btn--primary btn--block btn--lg" type="submit">บันทึกรหัสผ่านใหม่</button>
                </form>
                <button class="btn btn--ghost btn--block" type="button" data-auth-show="loginPane">← กลับไปหน้าเข้าสู่ระบบ</button>
            </div>
        </div>
    </section>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
