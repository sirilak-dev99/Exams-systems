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
        <div class="auth__card" id="authApp" data-error="<?= Security::escape($error ?? '') ?>" data-identifier="<?= Security::escape($identifier ?? '') ?>" v-cloak>
            <div v-if="pane === 'login'" class="auth-pane">
                <h2 ref="loginHead" tabindex="-1">เข้าสู่ระบบ</h2>
                <p class="auth__hint">ใช้อีเมลของมหาวิทยาลัยหรือรหัสนิสิต และรหัสผ่าน</p>
                <div v-if="serverError" class="alert alert--danger" role="alert"><b>{{ serverError }}</b></div>
                <form class="form-stack" method="post" action="<?= Security::escape($appUrl) ?>/login">
                    <input type="hidden" name="_csrf" value="<?= Security::escape(Security::csrfToken()) ?>">
                    <input type="hidden" name="csrf_token" value="<?= Security::escape(Security::csrfToken()) ?>">
                    <div class="field">
                        <label class="field__label" for="identifier">อีเมลหรือรหัสนิสิต</label>
                        <input class="input" id="identifier" name="identifier" type="text" v-model="identifier" autocomplete="username" required :aria-invalid="serverError ? 'true' : null">
                    </div>
                    <div class="field">
                        <label class="field__label" for="password">รหัสผ่าน</label>
                        <input class="input" id="password" name="password" type="password" autocomplete="current-password" required :aria-invalid="serverError ? 'true' : null">
                        <button class="link-btn auth__forgot" type="button" @click="showForgot">ลืมรหัสผ่าน?</button>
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
            <div v-else-if="pane === 'forgot'" class="auth-pane auth-pane--stack">
                <h2 ref="forgotHead" tabindex="-1">ลืมรหัสผ่าน</h2>
                <p class="auth__hint">กรอกอีเมลของมหาวิทยาลัยหรือรหัสนิสิต ระบบจะส่งคำขอตั้งรหัสผ่านใหม่ให้</p>
                <div v-if="forgot.done" ref="forgotDone" class="alert alert--success auth-done" role="status" tabindex="-1"><b>ส่งคำขอเรียบร้อยแล้ว</b><span>หากบัญชีนี้มีอยู่ในระบบ จะได้รับลิงก์ตั้งรหัสผ่านใหม่ทางอีเมลมหาวิทยาลัย ลิงก์มีอายุ 30 นาที · ถ้าไม่ได้รับ ติดต่อผู้ดูแลระบบของคณะ</span></div>
                <div v-if="forgot.alert" class="alert alert--danger" role="alert"><b>{{ forgot.alert }}</b></div>
                <form v-if="!forgot.done" class="form-stack" novalidate @submit.prevent="submitForgot">
                    <div class="field">
                        <label class="field__label" for="forgotId">อีเมลหรือรหัสนิสิต</label>
                        <input class="input" id="forgotId" ref="forgotId" type="text" v-model="forgot.id" autocomplete="username" required aria-describedby="forgotIdError" :aria-invalid="forgot.error ? 'true' : 'false'">
                        <span class="field__error" id="forgotIdError" v-show="forgot.error">{{ forgot.error }}</span>
                    </div>
                    <button class="btn btn--primary btn--block btn--lg" type="submit" :disabled="forgot.busy" :aria-busy="String(forgot.busy)">ส่งคำขอ</button>
                </form>
                <button class="btn btn--ghost btn--block" type="button" @click="show('login')">← กลับไปหน้าเข้าสู่ระบบ</button>
            </div>

            <?php /* ---------- ตั้งรหัสผ่านใหม่ ---------- */ ?>
            <div v-else class="auth-pane auth-pane--stack">
                <h2 ref="resetHead" tabindex="-1">ตั้งรหัสผ่านใหม่</h2>
                <p class="auth__hint">รหัสผ่านอย่างน้อย 6 ตัวอักษร · ลิงก์นี้ใช้ได้ครั้งเดียว</p>
                <div v-if="reset.done" ref="resetDone" class="alert alert--success auth-done" role="status" tabindex="-1"><b>ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว</b><span>เข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที</span></div>
                <div v-if="reset.alert" class="alert alert--danger" role="alert"><b>{{ reset.alert }}</b></div>
                <form v-if="!reset.done" class="form-stack" novalidate @submit.prevent="submitReset">
                    <div class="field">
                        <label class="field__label" for="resetPass">รหัสผ่านใหม่</label>
                        <input class="input" id="resetPass" ref="resetPass" type="password" v-model="reset.p1" autocomplete="new-password" minlength="6" required aria-describedby="resetPassError" :aria-invalid="reset.e1 ? 'true' : 'false'">
                        <span class="field__error" id="resetPassError" v-show="reset.e1">{{ reset.e1 }}</span>
                    </div>
                    <div class="field">
                        <label class="field__label" for="resetPass2">ยืนยันรหัสผ่านใหม่</label>
                        <input class="input" id="resetPass2" ref="resetPass2" type="password" v-model="reset.p2" autocomplete="new-password" required aria-describedby="resetPass2Error" :aria-invalid="reset.e2 ? 'true' : 'false'">
                        <span class="field__error" id="resetPass2Error" v-show="reset.e2">{{ reset.e2 }}</span>
                    </div>
                    <button class="btn btn--primary btn--block btn--lg" type="submit" :disabled="reset.busy" :aria-busy="String(reset.busy)">บันทึกรหัสผ่านใหม่</button>
                </form>
                <button class="btn btn--ghost btn--block" type="button" @click="show('login')">← กลับไปหน้าเข้าสู่ระบบ</button>
            </div>
        </div>
    </section>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
