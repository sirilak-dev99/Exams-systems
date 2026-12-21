<?php /* ---------- สรุปผู้ใช้ตามบทบาท ---------- */ ?>
<ul class="cs-tiles au-tiles" id="userSummary" aria-label="สรุปผู้ใช้ตามบทบาท">
    <li class="cs-tile cs-tile--blue"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('users', 18) ?></span><span class="cs-tile__label">ผู้ใช้ทั้งหมด</span></span><b id="usAll">—</b><span class="cs-tile__sub" id="usAllSub">กำลังนับ</span></li>
    <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('user', 18) ?></span><span class="cs-tile__label">อาจารย์ผู้สอน</span></span><b id="usTeacher">—</b><span class="cs-tile__sub" id="usTeacherSub"></span></li>
    <li class="cs-tile cs-tile--sun"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('school', 18) ?></span><span class="cs-tile__label">นิสิต</span></span><b id="usStudent">—</b><span class="cs-tile__sub" id="usStudentSub"></span></li>
    <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('shield', 18) ?></span><span class="cs-tile__label">ผู้ดูแลและเจ้าหน้าที่</span></span><b id="usStaff">—</b><span class="cs-tile__sub" id="usStaffSub"></span></li>
</ul>
