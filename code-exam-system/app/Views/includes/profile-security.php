<?php
// ---------- การ์ดเปลี่ยนรหัสผ่าน ----------
$idleMinutes = class_exists('SystemSettingModel') ? SystemSettingModel::getInt('idle_timeout_min', intdiv(Security::IDLE_TIMEOUT_SECONDS, 60)) : intdiv(Security::IDLE_TIMEOUT_SECONDS, 60);
?>
<section class="home-sec pf-card" id="security" aria-labelledby="pfSecTitle">
    <div class="home-sec__head"><h2 id="pfSecTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('lock', 18) ?></span>เปลี่ยนรหัสผ่าน</h2></div>
    <div class="home-sec__body">
        <?php require __DIR__ . '/change-password.php'; ?>
    </div>
    <p class="pf-card__note">ไม่ได้ใช้งาน <?= (int)$idleMinutes ?> นาที ระบบจะออกจากระบบให้อัตโนมัติ · ลืมรหัสผ่านปัจจุบัน ให้ออกจากระบบแล้วกด "ลืมรหัสผ่าน?" ที่หน้าเข้าสู่ระบบ</p>
</section>
