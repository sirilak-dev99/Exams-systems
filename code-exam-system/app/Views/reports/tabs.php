<?php
// ---------- แท็บติดตามผลการสอบ ----------
$trackTab = $trackTab ?? 'students';
?>
<nav class="tabs tk-noprint" aria-label="มุมมองการติดตามผล">
    <a href="<?= Security::escape($appUrl) ?>/?view=results"<?= $trackTab === 'students' ? ' aria-current="page"' : '' ?>><?= ui_icon('users', 20) ?> รายนิสิต</a>
    <a href="<?= Security::escape($appUrl) ?>/?view=results&amp;tab=exams"<?= $trackTab === 'exams' ? ' aria-current="page"' : '' ?>><?= ui_icon('file', 20) ?> รายชุดสอบ</a>
</nav>
