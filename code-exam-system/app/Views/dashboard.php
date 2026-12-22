<?php
// ---------- ค่าพื้นฐาน ----------
$user        = $user ?? Security::currentUser() ?? [];
$userRoles   = (array)($user['roles'] ?? []);
$isStaffHome = array_intersect($userRoles, ['admin', 'academic_staff']) && !array_intersect($userRoles, ['teacher']);

// ---------- หน้าย่อย ----------
$homeView = (string)($_GET['view'] ?? '');
if ($homeView === 'news' && array_intersect($userRoles, ['teacher'])) {
    $pageTitle = 'ข่าวประกาศ';
    require __DIR__ . '/student/news.php';
    return;
}
if ($homeView === 'profile' && !in_array('student', $userRoles, true)) {
    require __DIR__ . '/account/profile.php';
    return;
}
if ($homeView === 'reports' && $isStaffHome) {
    require __DIR__ . '/reports/system.php';
    return;
}
if ($homeView === 'teachers' && $isStaffHome) {
    $usersMode = 'teachers';
    require __DIR__ . '/admin/users.php';
    return;
}
if ($homeView === 'ui' && $isStaffHome) {
    require __DIR__ . '/admin/styleguide.php';
    return;
}
if ($homeView === 'results' && $isStaffHome) {
    require __DIR__ . '/reports/tracking.php';
    return;
}

$crumbTitle  = 'หน้าหลัก';
$pageScripts = ['/js/pages/dashboard.js'];
if (!$isStaffHome && !array_intersect($userRoles, ['teacher'])) {
    $pageScripts = ['/js/student.js', '/js/pages/student-home.js'];
}
require __DIR__ . '/includes/header.php';

$name          = (string)($user['display_name'] ?? '');
$isTeacher     = (bool)array_intersect($userRoles, ['teacher']);
$isStudent     = !$isStaffHome && !$isTeacher;
$currentTerm   = $currentTerm ?? null;

// ---------- ข้อมูล Dashboard: [คีย์, ชื่อ, path] ----------
$canUsers    = Security::hasPermission('user.manage');
$canSettings = Security::hasPermission('system.settings');
$canStudents = $canUsers || Security::hasAnyRole(['academic_staff']);
$canUserPage = Security::hasAnyRole(['admin', 'super_admin']);
$tiles = array_values(array_filter([
    $canUsers && $canUserPage ? ['users', 'ผู้ใช้ทั้งหมด', '/admin/users'] : null,
    $canUsers && $canUserPage ? ['instructors', 'อาจารย์', '/admin/users?role=teacher'] : null,
    $canStudents ? ['students', 'นิสิต', '/admin/students'] : null,
    Security::hasPermission('program.manage') ? ['programs', 'หลักสูตร', '/programs'] : null,
    Security::hasPermission('course.view') ? ['courses', 'รายวิชา', '/courses'] : null,
    $canSettings ? ['logins', 'เข้าระบบวันนี้', '/admin/settings?view=logins'] : (Security::hasPermission('course.manage') ? ['offerings', 'เปิดสอนภาคนี้', '/programs'] : null),
]));
?>
<?php
// ---------- วันที่วันนี้ ----------
$thDays   = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
$thMonths = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
$todayText = 'วัน' . $thDays[(int)date('w')] . 'ที่ ' . (int)date('j') . ' ' . $thMonths[(int)date('n') - 1] . ' ' . ((int)date('Y') + 543);
$skel = '<li class="home-skel" aria-hidden="true"></li><li class="home-skel" aria-hidden="true"></li>';

// ---------- ตัวเลขย่อ: [ลิงก์, ไอคอน, แอตทริบิวต์ของตัวเลข, ชื่อ, แอตทริบิวต์ของ li, แอตทริบิวต์คำอธิบาย] ----------
$kpi = fn (string $href, string $icon, string $valueAttr, string $label, string $liAttr = '', string $subAttr = ''): string =>
    '<li' . $liAttr . '><a href="' . Security::escape($href) . '">'
    . '<span class="home-kpi__icon" aria-hidden="true">' . ui_icon($icon, 20) . '</span>'
    . '<span class="home-kpi__text"><b' . $valueAttr . '>—</b><span>' . Security::escape($label) . '</span></span>'
    . ($subAttr !== '' ? '<span class="sr-only"' . $subAttr . '></span>' : '')
    . '<span class="home-kpi__go" aria-hidden="true">' . ui_icon('chev', 16) . '</span></a></li>';
$tileIcons = ['users' => 'users', 'instructors' => 'user', 'students' => 'school', 'programs' => 'layers', 'courses' => 'book', 'logins' => 'lock', 'offerings' => 'calendar'];
$secHead = fn (string $id, string $title, string $moreHref = '', string $moreText = 'ดูทั้งหมด', string $icon = ''): string =>
    '<div class="home-sec__head"><h2 id="' . $id . '">' . ($icon !== '' ? '<span class="home-sec__icon" aria-hidden="true">' . ui_icon($icon, 18) . '</span>' : '') . Security::escape($title) . '</h2>'
    . ($moreHref !== '' ? '<a class="home-more" href="' . Security::escape($moreHref) . '">' . Security::escape($moreText) . ui_icon('arrow', 16) . '</a>' : '') . '</div>';
?>
<?php /* ---------- หัวเพจ ---------- */ ?>
<section class="home-head" aria-labelledby="homeTitle">
    <svg class="home-head__art" viewBox="0 0 320 180" aria-hidden="true" focusable="false">
        <rect x="70" y="138" width="190" height="20" rx="4" fill="#C9DBF0"/>
        <rect x="84" y="116" width="168" height="22" rx="4" fill="#7FA8D6"/>
        <rect x="76" y="94" width="176" height="22" rx="4" fill="#E3ECF7"/>
        <path d="M84 105h160" stroke="#C9DBF0" stroke-width="2"/>
        <rect x="96" y="74" width="140" height="20" rx="4" fill="#2F5F96" opacity=".85"/>
        <path d="M212 22l10 52M228 18l-2 56M244 26l-12 48" stroke="#2F5F96" stroke-width="5" stroke-linecap="round"/>
        <path d="M212 22l-2-8M228 18l1-8M244 26l3-8" stroke="#F2C14E" stroke-width="5" stroke-linecap="round"/>
        <rect x="200" y="60" width="56" height="34" rx="6" fill="#FFFFFF" stroke="#C9DBF0" stroke-width="2"/>
        <circle cx="40" cy="60" r="10" fill="#C9DBF0" opacity=".6"/>
        <circle cx="290" cy="150" r="6" fill="#7FA8D6" opacity=".5"/>
    </svg>
    <div class="home-head__text">
        <h1 id="homeTitle"><?= $isStaffHome ? 'หน้าหลัก' : 'สวัสดี' . ($isStudent ? ' ' : ', ') . Security::escape($name) ?></h1>
        <p class="home-head__date"><?= ui_icon('calendar', 18) ?><span><?= Security::escape($todayText) ?><span data-current-term><?= $currentTerm !== null ? ' · ภาคการศึกษา ' . Security::escape((string)$currentTerm) : '' ?></span></span></p>
    </div>
    <?php if ($isStaffHome): ?>
        <ul class="home-kpis" id="adminKpis" aria-label="ภาพรวมระบบ">
            <?php foreach ($tiles as [$key, $label, $href]): ?>
                <?= $kpi($appUrl . $href, $tileIcons[$key] ?? 'chart', ' data-tile-value="' . Security::escape($key) . '"', $label, ' data-tile="' . Security::escape($key) . '"', ' data-tile-sub="' . Security::escape($key) . '"') ?>
            <?php endforeach; ?>
        </ul>
    <?php elseif ($isStudent): ?>
        <ul class="home-kpis" aria-label="สรุปการสอบของฉัน">
            <?= $kpi($appUrl . '/student/exams', 'clip', ' id="shStOpen"', 'สอบได้ตอนนี้', '', ' id="shStOpenSub"') ?>
            <?= $kpi($appUrl . '/student/exams', 'calendar', ' id="shStSoon"', 'กำลังจะเปิด', '', ' id="shStSoonSub"') ?>
            <?= $kpi($appUrl . '/student/results', 'chart', ' id="shStDone"', 'สอบแล้ว', '', ' id="shStDoneSub"') ?>
            <?= $kpi($appUrl . '/student/courses', 'book', ' id="shStCourse"', 'รายวิชา', '', ' id="shStCourseSub"') ?>
        </ul>
    <?php else: ?>
        <ul class="home-kpis" aria-label="สรุปงาน">
            <?= $kpi($appUrl . '/exams?view=grading', 'file', ' id="kpiGrade"', 'คำตอบรอตรวจ', ' data-kpi="grade"') ?>
            <?= $kpi('#homeExams', 'users', ' id="kpiToday"', 'สอบวันนี้') ?>
            <?= $kpi($appUrl . '/exams', 'clip', ' id="kpiDraft"', 'ชุดสอบฉบับร่าง') ?>
        </ul>
    <?php endif; ?>
</section>

<div class="home-grid">
    <div class="home-grid__main">
        <?php if ($isStudent): ?>
            <?php /* ---------- นิสิต ---------- */ ?>
            <section class="home-sec" aria-labelledby="hOpen">
                <?= $secHead('hOpen', 'สอบได้ตอนนี้', $appUrl . '/student/exams') ?>
                <div class="home-sec__body"><div class="stu-list" id="shOpen" aria-live="polite"></div></div>
            </section>

            <section class="home-sec" aria-labelledby="hSoon">
                <?= $secHead('hSoon', 'กำลังจะเปิด') ?>
                <ul class="stu-mini" id="shSoon" aria-live="polite"></ul>
            </section>

            <section class="home-sec" aria-labelledby="hResult">
                <?= $secHead('hResult', 'ผลสอบล่าสุด', $appUrl . '/student/results') ?>
                <ul class="stu-mini" id="shResults" aria-live="polite"></ul>
            </section>
        <?php else: ?>
            <?php /* ---------- สิ่งที่ต้องทำ ---------- */ ?>
            <section class="home-sec home-todo" aria-labelledby="homeTodoTitle">
                <?= $secHead('homeTodoTitle', 'สิ่งที่ต้องทำ', $isStaffHome ? '' : $appUrl . '/exams?view=grading', 'งานตรวจทั้งหมด') ?>
                <ul class="home-cards" id="homeTodo" aria-live="polite" aria-busy="true"><?= $skel ?></ul>
            </section>

            <?php if ($isStaffHome): ?>
                <?php if (Security::hasPermission('course.manage')): ?>
                <?php /* ---------- การสอบตอนนี้ ---------- */ ?>
                <section class="home-sec dash-live" aria-labelledby="dashLiveTitle" id="dashLive" hidden>
                    <?= $secHead('dashLiveTitle', 'การสอบตอนนี้', $appUrl . '/?view=results', 'ติดตามผลการสอบ') ?>
                    <div class="dash-live__body">
                        <dl class="dash-live__stats">
                            <div><span class="dash-live__ico dash-live__ico--blue" aria-hidden="true"><?= ui_icon('users', 20) ?></span><span><dt>กำลังทำข้อสอบ</dt><dd id="dlActive">—</dd></span></div>
                            <div><span class="dash-live__ico dash-live__ico--green" aria-hidden="true"><?= ui_icon('play', 20) ?></span><span><dt>ชุดสอบที่เปิดอยู่</dt><dd id="dlOpen">—</dd></span></div>
                            <div><span class="dash-live__ico dash-live__ico--sun" aria-hidden="true"><?= ui_icon('file', 20) ?></span><span><dt>ชุดสอบทั้งหมด</dt><dd id="dlExams">—</dd><small id="dlExamsSub"></small></span></div>
                            <div><span class="dash-live__ico dash-live__ico--rose" aria-hidden="true"><?= ui_icon('lock', 20) ?></span><span><dt>เข้าระบบไม่สำเร็จ</dt><dd id="dlFailed">—</dd><small>ใน 24 ชั่วโมงล่าสุด</small></span></div>
                        </dl>
                        <div class="dash-live__cols">
                            <div class="dash-live__pane">
                                <h3>ชุดสอบที่เปิดอยู่</h3>
                                <ul class="dash-live__list" id="dlList" aria-live="polite"></ul>
                            </div>
                            <div class="dash-live__pane">
                                <h3>การควบคุมการสอบล่าสุด</h3>
                                <ul class="dash-live__events" id="dlEvents" aria-live="polite"></ul>
                            </div>
                        </div>
                    </div>
                </section>
                <?php endif; ?>
            <?php elseif (Security::hasPermission('exam.manage')): ?>
                <?php /* ---------- การสอบ ---------- */ ?>
                <section class="home-sec home-exams" aria-labelledby="homeExamsTitle" id="homeExams">
                    <div class="home-sec__head">
                        <h2 id="homeExamsTitle">การสอบ</h2>
                        <div class="home-tabs" role="tablist" aria-label="ช่วงเวลา" id="homeExamTabs">
                            <button type="button" role="tab" aria-selected="true" data-range="today">วันนี้</button>
                            <button type="button" role="tab" aria-selected="false" tabindex="-1" data-range="week">7 วันข้างหน้า</button>
                        </div>
                    </div>
                    <ol class="home-timeline" id="homeExamList" aria-live="polite"><?= $skel ?></ol>
                </section>
            <?php endif; ?>
        <?php endif; ?>
    </div>

    <div class="home-grid__side">
        <?php /* ---------- ข่าวประกาศ ---------- */ ?>
        <section class="home-sec home-news" aria-labelledby="homeNewsTitle">
            <?php if ($isStaffHome): ?>
                <?= $secHead('homeNewsTitle', 'ข่าวประกาศ', ($canSettings || Security::hasAnyRole(['academic_staff'])) ? $appUrl . '/admin/news' : '', 'จัดการ', 'news') ?>
            <?php else: ?>
                <?= $secHead('homeNewsTitle', 'ข่าวประกาศ', $appUrl . ($isStudent ? '/student/news' : '/?view=news'), 'ดูทั้งหมด', 'news') ?>
            <?php endif; ?>
            <ul class="home-cards home-cards--soft" id="<?= $isStaffHome ? 'dashNewsList' : 'homeNewsList' ?>" aria-live="polite"><?= $skel ?></ul>
        </section>

        <?php if ($isTeacher): ?>
        <?php /* ---------- เนื้อหาการเรียน ---------- */ ?>
        <section class="home-sec home-contents" aria-labelledby="homeContentsTitle">
            <?= $secHead('homeContentsTitle', 'เนื้อหาการเรียน', $appUrl . '/courses', 'รายวิชาทั้งหมด', 'file') ?>
            <ul class="home-cards home-cards--soft" id="homeContentList" aria-live="polite"><?= $skel ?></ul>
        </section>
        <?php endif; ?>
    </div>
</div>
<?php require __DIR__ . '/includes/footer.php'; ?>
