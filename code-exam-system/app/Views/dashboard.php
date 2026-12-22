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
$announcements = (array)($announcements ?? []);
$courses       = array_slice((array)($courses ?? []), 0, 3);
$contents      = array_slice((array)($contents ?? []), 0, 2);
$contentTypes  = ['video' => 'วิดีโอ', 'pdf' => 'ไฟล์ PDF', 'link' => 'ลิงก์', 'file' => 'ไฟล์'];

// ---------- ทางลัด: [ไอคอน, ชื่อ, คำอธิบาย, path หรือ null] ----------
$quick = [
    ['file-plus', 'เพิ่มข้อสอบในคลัง', 'เขียนข้อใหม่ หรือนำเข้าจากไฟล์',      Security::hasPermission('question.manage') ? '/questions/create' : null],
    ['clip',      'สร้างชุดสอบ',      'เลือกข้อ ตั้งเวลา และเปิดให้นิสิตสอบ', Security::hasPermission('exam.manage') ? '/exams/create' : null],
    ['chart',     'ดูผลสอบ',          'คะแนน กราฟ และคุณภาพข้อสอบ',     Security::hasPermission('exam.manage') ? '/exams?view=results' : null],
];

// ---------- ส่วนประกอบ ----------
$empty = fn (string $title, string $hint = 'จะแสดงเมื่อระบบส่วนนี้เปิดใช้งาน'): string =>
    '<div class="empty empty--sm">' . ui_icon('inbox', 32) . '<b>' . Security::escape($title) . '</b><span>' . Security::escape($hint) . '</span></div>';
$more = fn (string $href, string $text): string =>
    '<a class="home-more" href="' . Security::escape($appUrl . $href) . '">' . Security::escape($text) . ui_icon('arrow', 18) . '</a>';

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
$tileIcons = ['users' => 'users', 'instructors' => 'user', 'students' => 'school', 'programs' => 'layers', 'courses' => 'book', 'logins' => 'lock', 'offerings' => 'calendar'];
$tileTone  = ['users' => 'blue', 'instructors' => 'sky', 'students' => 'sun', 'programs' => 'blue', 'courses' => 'sky', 'logins' => 'sun', 'offerings' => 'sun'];
?>
<?php /* ---------- หัวหน้าเพจ ---------- */ ?>
<section class="greet home-head" aria-labelledby="homeTitle">
    <div class="greet__text">
        <h1 id="homeTitle"><?= $isStaffHome ? 'หน้าหลัก' : 'สวัสดี' . ($isStudent ? ' ' : ', ') . Security::escape($name) ?></h1>
        <p><?= $isStaffHome ? 'ภาพรวมระบบ' : ($isStudent ? 'ภาพรวมการสอบของคุณ' : 'ภาพรวมงานสอนของคุณ') ?><span data-current-term><?= $currentTerm !== null ? ' · ภาคการศึกษา ' . Security::escape((string)$currentTerm) : '' ?></span></p>
    </div>
    <?php $headActions = array_values(array_filter($quick, fn ($x) => $x[3] !== null && $x[0] !== 'chart')); ?>
    <?php if ($isTeacher && $headActions): ?>
        <div class="hub-hero__actions">
            <?php foreach ($headActions as $i => [$icon, $label, $desc, $href]): ?>
                <a class="btn <?= $i === count($headActions) - 1 ? 'btn--primary' : 'btn--secondary' ?>" href="<?= Security::escape($appUrl . $href) ?>"><?= ui_icon($icon, 18) ?> <?= Security::escape($label) ?></a>
            <?php endforeach; ?>
        </div>
    <?php endif; ?>
</section>

<?php if ($isStudent): ?>
<?php /* ---------- ตัวเลขสรุป ---------- */ ?>
<ul class="cs-tiles home-stats" aria-label="สรุปการสอบของฉัน">
    <li class="cs-tile"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('clip', 18) ?></span><span class="cs-tile__label">สอบได้ตอนนี้</span></span><b id="shStOpen">—</b><span class="cs-tile__sub" id="shStOpenSub">กำลังโหลด</span></li>
    <li class="cs-tile"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('calendar', 18) ?></span><span class="cs-tile__label">กำลังจะเปิด</span></span><b id="shStSoon">—</b><span class="cs-tile__sub" id="shStSoonSub"></span></li>
    <li class="cs-tile"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('chart', 18) ?></span><span class="cs-tile__label">สอบแล้ว</span></span><b id="shStDone">—</b><span class="cs-tile__sub" id="shStDoneSub"></span></li>
    <li class="cs-tile"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('book', 18) ?></span><span class="cs-tile__label">รายวิชาของฉัน</span></span><b id="shStCourse">—</b><span class="cs-tile__sub" id="shStCourseSub"></span></li>
</ul>

<?php /* ---------- สิ่งที่ต้องทำ ---------- */ ?>
<section class="home-sec sh-panel" aria-labelledby="hOpen">
    <div class="home-sec__head">
        <h2 id="hOpen">สิ่งที่ต้องทำ / สอบได้ตอนนี้</h2>
        <a class="home-more" href="<?= Security::escape($appUrl) ?>/student/exams">การสอบทั้งหมด<?= ui_icon('chev', 16) ?></a>
    </div>
    <div class="stu-list" id="shOpen" aria-live="polite"></div>
</section>


<?php /* ---------- เนื้อหาหลัก ---------- */ ?>
<div class="home-grid">
    <div class="home-grid__main">
        <section class="home-sec" aria-labelledby="hSoon">
            <div class="home-sec__head"><h2 id="hSoon">กำลังจะเปิด</h2></div>
            <div class="card card--flush home-sec__body">
                <ul class="stu-mini" id="shSoon" aria-live="polite"></ul>
            </div>
        </section>
        <section class="home-sec" aria-labelledby="hResult">
            <div class="home-sec__head">
                <h2 id="hResult">ผลสอบล่าสุด</h2>
                <a class="home-more" href="<?= Security::escape($appUrl) ?>/student/results">ผลทั้งหมด<?= ui_icon('chev', 16) ?></a>
            </div>
            <div class="card card--flush home-sec__body">
                <ul class="stu-mini" id="shResults" aria-live="polite"></ul>
            </div>
        </section>
    </div>
    <div class="home-grid__side">
        <section class="home-sec home-news" aria-labelledby="shNoticeLabel">
            <div class="home-sec__head">
                <h2 id="shNoticeLabel">ข่าวประกาศ</h2>
                <a class="home-more" href="<?= Security::escape($appUrl) ?>/student/news">ทั้งหมด<?= ui_icon('chev', 16) ?></a>
            </div>
            <div class="card card--flush home-sec__body">
                <p class="home-news__empty" id="shNoticeEmpty">ยังไม่มีประกาศ</p>
                <div class="home-news__one" id="shNotice" hidden>
                    <a class="home-news__title" id="shNoticeTitle" href="<?= Security::escape($appUrl) ?>/student/news"></a>
                    <span class="home-news__meta" id="shNoticeDate"></span>
                </div>
            </div>
        </section>
    </div>
</div>
<?php else: ?>
<?php if ($isStaffHome): ?>
<?php /* ---------- ตัวเลขสรุป ---------- */ ?>
<ul class="dash-tiles dash-tiles--n<?= count($tiles) ?> home-stats" id="adminTiles">
    <?php foreach ($tiles as [$key, $label, $href]): ?>
        <li data-tile="<?= Security::escape($key) ?>">
            <?php $tag = $href !== '' ? 'a' : 'div'; ?>
            <<?= $tag ?> class="dash-tile dash-tile--<?= Security::escape($tileTone[$key] ?? 'blue') ?>"<?php if ($href !== ''): ?> href="<?= Security::escape($appUrl . $href) ?>"<?php endif; ?>>
                <span class="dash-tile__top">
                    <span class="dash-tile__icon" aria-hidden="true"><?= ui_icon($tileIcons[$key] ?? 'chart', 24) ?></span>
                    <span class="dash-tile__label"><?= Security::escape($label) ?></span>
                    <?php if ($href !== ''): ?><span class="dash-tile__go" aria-hidden="true"><?= ui_icon('arrow', 18) ?></span><?php endif; ?>
                </span>
                <b data-tile-value="<?= Security::escape($key) ?>">—</b>
                <span class="dash-tile__sub" data-tile-sub="<?= Security::escape($key) ?>">กำลังโหลด…</span>
            </<?= $tag ?>>
        </li>
    <?php endforeach; ?>
</ul>

<?php /* ---------- เนื้อหาหลัก ---------- */ ?>
<div class="home-grid">
    <div class="home-grid__main">
        <section class="home-sec home-todo" aria-labelledby="homeTodoTitle">
            <div class="home-sec__head"><h2 id="homeTodoTitle">สิ่งที่ต้องทำ / เรื่องที่ควรดูวันนี้</h2></div>
            <ul class="home-cards" id="homeTodo" aria-live="polite" aria-busy="true"><li class="home-todo__wait">กำลังตรวจสอบ…</li></ul>
        </section>
        <?php if (Security::hasPermission('course.manage')): ?>
        <section class="home-sec dash-live" aria-labelledby="dashLiveTitle" id="dashLive" hidden>
            <div class="home-sec__head">
                <h2 id="dashLiveTitle">การสอบตอนนี้</h2>
                <a class="home-more" href="<?= Security::escape($appUrl) ?>/?view=results">ติดตามผลการสอบ<?= ui_icon('chev', 16) ?></a>
            </div>
            <div class="card card--flush home-sec__body">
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
            </div>
        </section>
        <?php endif; ?>

        <?php if ($canSettings): ?>
        <section class="home-sec dash-panel dlg" aria-labelledby="dashLoginTitle" id="dashLogins">
            <div class="home-sec__head">
                <h2 id="dashLoginTitle">การเข้าสู่ระบบ <span class="dlg__window">24 ชั่วโมงล่าสุด</span></h2>
                <a class="home-more" href="<?= Security::escape($appUrl) ?>/admin/settings?view=logins">ดูประวัติทั้งหมด<?= ui_icon('chev', 16) ?></a>
            </div>
            <div class="card card--flush home-sec__body">
                <div class="dlg__body" id="dashLoginBody" aria-busy="true">
                    <div class="dlg__status dlg__status--loading" id="dashLoginStatus" role="status">
                        <span class="dlg__status-ico" aria-hidden="true"><?= ui_icon('shield', 24) ?></span>
                        <div class="dlg__status-text">
                            <b id="dashLoginHead">กำลังตรวจสอบ…</b>
                            <span id="dashLoginStats"></span>
                        </div>
                    </div>
                    <section class="dlg__group" id="dashLoginFailBox" aria-labelledby="dashLoginFailTitle" hidden>
                        <h3 id="dashLoginFailTitle">ต้องตรวจสอบ <span class="dlg__n" id="dashLoginFailN"></span></h3>
                        <ul class="dlg__list" id="dashLoginFails"></ul>
                    </section>
                    <section class="dlg__group" aria-labelledby="dashLoginUserTitle">
                        <h3 id="dashLoginUserTitle">ผู้ใช้ที่เข้าระบบล่าสุด</h3>
                        <ul class="dlg__list" id="dashLoginUsers" aria-live="polite"></ul>
                    </section>
                </div>
            </div>
        </section>
        <?php endif; ?>
    </div>

    <div class="home-grid__side">
        <section class="home-sec dash-panel home-news" aria-labelledby="dashNewsTitle" id="dashNews">
            <div class="home-sec__head">
                <h2 id="dashNewsTitle">ข่าวประกาศ</h2>
                <?php if ($canSettings || Security::hasAnyRole(['academic_staff'])): ?><a class="home-more" href="<?= Security::escape($appUrl) ?>/admin/news">จัดการ<?= ui_icon('chev', 16) ?></a><?php endif; ?>
            </div>
            <div class="card card--flush home-sec__body">
                <ul class="dash-list dash-panel__list" id="dashNewsList" aria-live="polite"></ul>
            </div>
        </section>

        <?php if ($canSettings): ?>
        <section class="home-sec dash-panel" aria-labelledby="dashLogTitle" id="activityCard">
            <div class="home-sec__head">
                <h2 id="dashLogTitle">กิจกรรมล่าสุด</h2>
                <a class="home-more" href="<?= Security::escape($appUrl) ?>/admin/settings?view=audit">ทั้งหมด<?= ui_icon('chev', 16) ?></a>
            </div>
            <div class="card card--flush home-sec__body">
                <ul class="dash-list dash-list--log dash-panel__list" id="dashLogList" aria-live="polite"></ul>
            </div>
        </section>
        <?php endif; ?>
    </div>
</div>
<?php else: ?>
<?php /* ---------- ตัวเลขสรุป ---------- */ ?>
<ul class="cs-tiles home-stats" aria-label="สรุปงานสอน">
    <li class="cs-tile"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('book', 18) ?></span><span class="cs-tile__label">รายวิชาที่สอน</span></span><b id="thStCourse">—</b><span class="cs-tile__sub" id="thStCourseSub">กำลังโหลด</span></li>
    <li class="cs-tile"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('clip', 18) ?></span><span class="cs-tile__label">ชุดสอบ</span></span><b id="thStExam">—</b><span class="cs-tile__sub" id="thStExamSub"></span></li>
    <li class="cs-tile"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('calendar', 18) ?></span><span class="cs-tile__label">สอบใน 7 วัน</span></span><b id="thStSoon">—</b><span class="cs-tile__sub" id="thStSoonSub"></span></li>
    <li class="cs-tile"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('pencil', 18) ?></span><span class="cs-tile__label">งานตรวจค้าง</span></span><b id="thStGrade">—</b><span class="cs-tile__sub" id="thStGradeSub"></span></li>
</ul>

<?php /* ---------- เนื้อหาหลัก ---------- */ ?>
<div class="home-grid">
    <div class="home-grid__main">
        <section class="home-sec home-todo" aria-labelledby="homeTodoTitle">
            <div class="home-sec__head"><h2 id="homeTodoTitle">สิ่งที่ต้องทำ / งานที่รอคุณอยู่</h2></div>
            <ul class="home-cards" id="homeTodo" aria-live="polite" aria-busy="true"><li class="home-todo__wait">กำลังตรวจสอบ…</li></ul>
        </section>
        <?php if (Security::hasPermission('exam.manage')): ?>
        <section class="home-sec home-exams" aria-labelledby="homeExamsTitle" id="homeExams">
            <div class="home-sec__head">
                <h2 id="homeExamsTitle">การสอบวันนี้และที่ใกล้ถึง</h2>
                <a class="home-more" href="<?= Security::escape($appUrl) ?>/exams">ชุดสอบทั้งหมด<?= ui_icon('chev', 16) ?></a>
            </div>
            <ul class="home-cards" id="homeExamList"><li class="home-todo__wait">กำลังโหลด…</li></ul>
        </section>
        <?php endif; ?>
    </div>

    <div class="home-grid__side">
        <section class="home-sec home-courses" aria-labelledby="homeCoursesTitle" id="homeCourses" data-user="<?= (int)($user['id_users'] ?? 0) ?>">
            <div class="home-sec__head">
                <h2 id="homeCoursesTitle">รายวิชาที่สอน</h2>
                <a class="home-more" href="<?= Security::escape($appUrl) ?>/courses">รายวิชาทั้งหมด<?= ui_icon('chev', 16) ?></a>
            </div>
            <?= $empty('กำลังโหลด…', '') ?>
        </section>

        <section class="home-sec home-contents" aria-labelledby="homeContentsTitle" id="homeContents">
            <div class="home-sec__head"><h2 id="homeContentsTitle">เนื้อหาการเรียนล่าสุด</h2></div>
            <?= $empty('ยังไม่มีเนื้อหาการเรียน') ?>
        </section>

        <section class="home-sec home-news" aria-labelledby="homeNewsTitle">
            <div class="home-sec__head">
                <h2 id="homeNewsTitle">ข่าวประกาศ</h2>
                <a class="home-more" href="<?= Security::escape($appUrl) ?>/?view=news">ทั้งหมด<?= ui_icon('chev', 16) ?></a>
            </div>
            <ul class="home-cards" id="homeNewsList" aria-live="polite"><li class="home-todo__wait">กำลังโหลด…</li></ul>
        </section>
    </div>
</div>

<?php /* ---------- ดูเนื้อหา ---------- */ ?>
<div class="modal" id="hcModal" role="dialog" aria-modal="true" aria-labelledby="hcTitle">
    <div class="modal__box modal__box--lg">
        <div class="modal__head">
            <div class="grow">
                <h2 id="hcTitle">เนื้อหาการเรียน</h2>
                <p class="muted" id="hcSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="hc-body" id="hcBody"></div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
            <a class="btn btn--primary" id="hcGo" href="#">ไปที่เนื้อหาในหน้ารายวิชา</a>
        </div>
    </div>
</div>
<?php endif; ?>
<?php endif; ?>
<?php require __DIR__ . '/includes/footer.php'; ?>
