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
?>
<?php /* ---------- หัวเพจ ---------- */ ?>
<section class="home-head" aria-labelledby="homeTitle">
    <div class="home-head__text">
        <h1 id="homeTitle"><?= $isStaffHome ? 'หน้าหลัก' : 'สวัสดี' . ($isStudent ? ' ' : ', ') . Security::escape($name) ?></h1>
        <p><?= Security::escape($todayText) ?><span data-current-term><?= $currentTerm !== null ? ' · ภาคการศึกษา ' . Security::escape((string)$currentTerm) : '' ?></span></p>
        <?php if ($isStaffHome): ?>
            <ul class="home-kpis" id="adminKpis" aria-label="ภาพรวมระบบ">
                <?php foreach ($tiles as [$key, $label, $href]): ?>
                    <li data-tile="<?= Security::escape($key) ?>"><a href="<?= Security::escape($appUrl . $href) ?>"><b data-tile-value="<?= Security::escape($key) ?>">—</b><span><?= Security::escape($label) ?></span><span class="sr-only" data-tile-sub="<?= Security::escape($key) ?>"></span></a></li>
                <?php endforeach; ?>
            </ul>
        <?php elseif ($isStudent): ?>
            <ul class="home-kpis" aria-label="สรุปการสอบของฉัน">
                <li><a href="<?= Security::escape($appUrl) ?>/student/exams"><b id="shStOpen">—</b><span>สอบได้ตอนนี้</span><span class="sr-only" id="shStOpenSub"></span></a></li>
                <li><a href="<?= Security::escape($appUrl) ?>/student/exams"><b id="shStSoon">—</b><span>กำลังจะเปิด</span><span class="sr-only" id="shStSoonSub"></span></a></li>
                <li><a href="<?= Security::escape($appUrl) ?>/student/results"><b id="shStDone">—</b><span>สอบแล้ว</span><span class="sr-only" id="shStDoneSub"></span></a></li>
                <li><a href="<?= Security::escape($appUrl) ?>/student/courses"><b id="shStCourse">—</b><span>รายวิชา</span><span class="sr-only" id="shStCourseSub"></span></a></li>
            </ul>
        <?php else: ?>
            <ul class="home-kpis" aria-label="สรุปงาน">
                <li data-kpi="grade"><a href="<?= Security::escape($appUrl) ?>/exams?view=grading"><b id="kpiGrade">—</b><span>คำตอบรอตรวจ</span></a></li>
                <li><a href="#homeExams"><b id="kpiToday">—</b><span>สอบวันนี้</span></a></li>
                <li><a href="<?= Security::escape($appUrl) ?>/exams"><b id="kpiDraft">—</b><span>ชุดสอบฉบับร่าง</span></a></li>
            </ul>
        <?php endif; ?>
    </div>
    <?php if ($isTeacher && Security::hasPermission('exam.manage')): ?>
        <div class="home-head__actions">
            <a class="btn btn--primary" href="<?= Security::escape($appUrl) ?>/exams/create"><?= ui_icon('clip', 18) ?> สร้างชุดสอบ</a>
        </div>
    <?php endif; ?>
</section>

<div class="home-grid">
    <div class="home-grid__main">
        <?php if ($isStudent): ?>
            <?php /* ---------- นิสิต: สอบได้ตอนนี้ ---------- */ ?>
            <section class="home-sec" aria-labelledby="hOpen">
                <div class="home-sec__head">
                    <h2 id="hOpen">สอบได้ตอนนี้</h2>
                    <a class="home-more" href="<?= Security::escape($appUrl) ?>/student/exams">การสอบทั้งหมด<?= ui_icon('chev', 16) ?></a>
                </div>
                <div class="stu-list" id="shOpen" aria-live="polite"></div>
            </section>

            <section class="home-sec" aria-labelledby="hSoon">
                <div class="home-sec__head"><h2 id="hSoon">กำลังจะเปิด</h2></div>
                <div class="home-panel"><ul class="stu-mini" id="shSoon" aria-live="polite"></ul></div>
            </section>

            <section class="home-sec" aria-labelledby="hResult">
                <div class="home-sec__head">
                    <h2 id="hResult">ผลสอบล่าสุด</h2>
                    <a class="home-more" href="<?= Security::escape($appUrl) ?>/student/results">ผลทั้งหมด<?= ui_icon('chev', 16) ?></a>
                </div>
                <div class="home-panel"><ul class="stu-mini" id="shResults" aria-live="polite"></ul></div>
            </section>
        <?php else: ?>
            <?php /* ---------- สิ่งที่ต้องทำ ---------- */ ?>
            <section class="home-sec home-todo" aria-labelledby="homeTodoTitle">
                <div class="home-sec__head"><h2 id="homeTodoTitle">สิ่งที่ต้องทำ</h2></div>
                <ul class="home-cards" id="homeTodo" aria-live="polite" aria-busy="true"><?= $skel ?></ul>
            </section>

            <?php if ($isStaffHome): ?>
                <?php if (Security::hasPermission('course.manage')): ?>
                <?php /* ---------- การสอบตอนนี้ ---------- */ ?>
                <section class="home-sec dash-live" aria-labelledby="dashLiveTitle" id="dashLive" hidden>
                    <div class="home-sec__head">
                        <h2 id="dashLiveTitle">การสอบตอนนี้</h2>
                        <a class="home-more" href="<?= Security::escape($appUrl) ?>/?view=results">ติดตามผลการสอบ<?= ui_icon('chev', 16) ?></a>
                    </div>
                    <div class="home-panel dash-live__body">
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

    <?php /* ---------- ข่าวประกาศ ---------- */ ?>
    <div class="home-grid__side">
        <section class="home-sec home-news" aria-labelledby="homeNewsTitle">
            <div class="home-sec__head">
                <h2 id="homeNewsTitle">ข่าวประกาศ</h2>
                <?php if ($isStaffHome): ?>
                    <?php if ($canSettings || Security::hasAnyRole(['academic_staff'])): ?><a class="home-more" href="<?= Security::escape($appUrl) ?>/admin/news">จัดการ<?= ui_icon('chev', 16) ?></a><?php endif; ?>
                <?php else: ?>
                    <a class="home-more" href="<?= Security::escape($appUrl) . ($isStudent ? '/student/news' : '/?view=news') ?>">ทั้งหมด<?= ui_icon('chev', 16) ?></a>
                <?php endif; ?>
            </div>
            <ul class="home-cards home-cards--flat" id="<?= $isStaffHome ? 'dashNewsList' : 'homeNewsList' ?>" aria-live="polite"><?= $skel ?></ul>
        </section>
    </div>
</div>
<?php require __DIR__ . '/includes/footer.php'; ?>
