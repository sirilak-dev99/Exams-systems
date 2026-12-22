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
<?php if ($isStaffHome): ?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet dash-hero" aria-label="หน้าหลัก">
    <span class="dash-hero__icon"><?= ui_icon('home', 56) ?></span>
    <div class="greet__text">
        <h1>หน้าหลัก</h1>
        <p>ภาพรวมระบบ<span data-current-term><?= $currentTerm !== null ? ' · ภาคการศึกษา ' . Security::escape((string)$currentTerm) : '' ?></span></p>
    </div>
    <svg class="dash-hero__art" viewBox="0 0 470 140" aria-hidden="true" focusable="false">
        <path d="M104 22v20M94 32h20M410 14v28M396 28h28" stroke="#C9DBF0" stroke-width="8" stroke-linecap="round"/>
        <path d="M20 128c-8-40 14-70 52-80-4 40-20 64-52 80z" fill="#FFF2B2"/>
        <path d="M42 134c8-34 36-50 68-46-14 30-38 44-68 46z" fill="#C9DBF0"/>
        <rect x="190" y="0" width="96" height="124" rx="10" fill="#FFFFFF"/>
        <path d="M218 38l10 10 20-20M218 76l10 10 20-20" stroke="#7FA8D6" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <rect x="310" y="94" width="20" height="30" rx="3" fill="#C9DBF0"/>
        <rect x="338" y="68" width="20" height="56" rx="3" fill="#7FA8D6"/>
        <rect x="366" y="30" width="20" height="94" rx="3" fill="#7FA8D6"/>
    </svg>
</section>

<?php /* ---------- ตัวเลขสรุป ---------- */ ?>
<ul class="dash-tiles dash-tiles--n<?= count($tiles) ?>" id="adminTiles">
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

<?php /* ---------- การสอบตอนนี้ ---------- */ ?>
<?php if (Security::hasPermission('course.manage')): ?>
<section class="card card--flush dash-live" aria-labelledby="dashLiveTitle" id="dashLive" hidden>
    <div class="card__head ex-head">
        <h2 id="dashLiveTitle"><?= ui_icon('clip', 22) ?> การสอบตอนนี้</h2>
        <a class="dash-card__more" href="<?= Security::escape($appUrl) ?>/?view=results">ติดตามผลการสอบ ›</a>
    </div>
    <div class="dash-live__body">
        <dl class="dash-live__stats">
            <div><span class="dash-live__ico dash-live__ico--blue" aria-hidden="true"><?= ui_icon('users', 20) ?></span><span><dt>กำลังทำข้อสอบ</dt><dd id="dlActive">—</dd></span></div>
            <div><span class="dash-live__ico dash-live__ico--green" aria-hidden="true"><?= ui_icon('play', 20) ?></span><span><dt>ชุดสอบที่เปิดอยู่</dt><dd id="dlOpen">—</dd></span></div>
            <div><span class="dash-live__ico dash-live__ico--sun" aria-hidden="true"><?= ui_icon('file', 20) ?></span><span><dt>ชุดสอบทั้งหมด</dt><dd id="dlExams">—</dd><small id="dlExamsSub"></small></span></div>
            <div><span class="dash-live__ico dash-live__ico--rose" aria-hidden="true"><?= ui_icon('lock', 20) ?></span><span><dt>เข้าระบบไม่สำเร็จ</dt><dd id="dlFailed">—</dd><small>ใน 24 ชั่วโมงล่าสุด</small></span></div>
        </dl>
        <div class="dash-live__cols">
            <div class="dash-live__pane">
                <h3><?= ui_icon('play', 18) ?> ชุดสอบที่เปิดอยู่</h3>
                <ul class="dash-live__list" id="dlList" aria-live="polite"></ul>
            </div>
            <div class="dash-live__pane">
                <h3><?= ui_icon('log', 18) ?> การควบคุมการสอบล่าสุด</h3>
                <ul class="dash-live__events" id="dlEvents" aria-live="polite"></ul>
            </div>
        </div>
    </div>
</section>
<?php endif; ?>

<div class="layout-main layout-main--even dash-lower">
    <?php /* ---------- ประกาศล่าสุด ---------- */ ?>
    <section class="card card--flush dash-panel" aria-labelledby="dashNewsTitle" id="dashNews">
        <div class="card__head ex-head">
            <h2 id="dashNewsTitle"><?= ui_icon('news', 22) ?> ประกาศล่าสุด</h2>
            <?php if ($canSettings || Security::hasAnyRole(['academic_staff'])): ?><a class="dash-card__more" href="<?= Security::escape($appUrl) ?>/admin/news">จัดการประกาศ ›</a><?php endif; ?>
        </div>
        <ul class="dash-list dash-panel__list" id="dashNewsList" aria-live="polite"></ul>
    </section>

    <?php /* ---------- กิจกรรมล่าสุด ---------- */ ?>
    <?php if ($canSettings): ?>
    <section class="card card--flush dash-panel" aria-labelledby="dashLogTitle" id="activityCard">
        <div class="card__head ex-head">
            <h2 id="dashLogTitle"><?= ui_icon('log', 22) ?> กิจกรรมล่าสุดในระบบ</h2>
            <a class="dash-card__more" href="<?= Security::escape($appUrl) ?>/admin/settings?view=audit">ดูบันทึกทั้งหมด ›</a>
        </div>
        <ul class="dash-list dash-list--log dash-panel__list" id="dashLogList" aria-live="polite"></ul>
    </section>
    <?php endif; ?>
</div>

<?php /* ---------- การเข้าสู่ระบบล่าสุด ---------- */ ?>
<?php if ($canSettings): ?>
<section class="card card--flush dash-panel dlg" aria-labelledby="dashLoginTitle" id="dashLogins">
    <div class="card__head ex-head">
        <h2 id="dashLoginTitle"><?= ui_icon('lock', 22) ?> การเข้าสู่ระบบ <span class="dlg__window">24 ชั่วโมงล่าสุด</span></h2>
        <a class="dash-card__more" href="<?= Security::escape($appUrl) ?>/admin/settings?view=logins">ดูประวัติทั้งหมด ›</a>
    </div>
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
</section>
<?php endif; ?>
<?php else: ?>
<?php /* ---------- ทักทาย ---------- */ ?>
<section class="greet greet--art" aria-label="สวัสดี <?= Security::escape($name) ?>">
    <div class="greet__text">
        <h1>สวัสดี<?= $isStudent ? ' ' : ', ' ?><?= Security::escape($name) ?></h1>
        <?php if ($isStudent): ?>
            <p><?= $currentTerm !== null ? 'ภาค ' . Security::escape((string)$currentTerm) . ' · ' : '' ?>ดูการสอบที่ทำได้ กำหนดสอบ และผลสอบล่าสุดได้ที่นี่</p>
        <?php else: ?>
            <p>ติดตามข่าวสาร รายวิชาที่สอน และเนื้อหาการเรียนได้ที่นี่</p>
            <p<?= $currentTerm === null ? ' hidden' : '' ?> data-term-chip><span class="chip chip--lg chip--term"><?= ui_icon('calendar', 18) ?><span data-term-chip-text>ภาคการศึกษา <?= Security::escape((string)$currentTerm) ?> (ปัจจุบัน)</span></span></p>
        <?php endif; ?>
    </div>
    <svg class="greet__art" viewBox="0 0 390 160" aria-hidden="true" focusable="false">
        <path d="M262 22v20M252 32h20M362 14v30M347 29h30" stroke="#C9DBF0" stroke-width="8" stroke-linecap="round"/>
        <path d="M70 135c-12-40 8-72 46-82-4 40-18 66-46 82z" fill="#C9DBF0"/>
        <path d="M92 140c6-34 34-52 66-48-14 30-36 46-66 48z" fill="#7FA8D6"/>
        <path d="M180 140V88c40-10 70-6 90 10 20-16 50-20 90-10v52c-40-8-70-4-90 10-20-14-50-18-90-10z" fill="#FFFFFF"/>
        <path d="M270 98v50" stroke="#FFF2B2" stroke-width="3"/>
        <path d="M176 142h188" stroke="#FFF2B2" stroke-width="6" stroke-linecap="round"/>
    </svg>
</section>

<?php if ($isStudent): ?>
<?php /* ---------- สรุป ---------- */ ?>
<ul class="cs-tiles sh-tiles" aria-label="สรุปการสอบของฉัน">
    <li class="cs-tile cs-tile--blue"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('clip', 18) ?></span><span class="cs-tile__label">สอบได้ตอนนี้</span></span><b id="shStOpen">—</b><span class="cs-tile__sub" id="shStOpenSub">กำลังโหลด</span></li>
    <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('calendar', 18) ?></span><span class="cs-tile__label">กำลังจะเปิด</span></span><b id="shStSoon">—</b><span class="cs-tile__sub" id="shStSoonSub"></span></li>
    <li class="cs-tile cs-tile--sun"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('chart', 18) ?></span><span class="cs-tile__label">สอบแล้ว</span></span><b id="shStDone">—</b><span class="cs-tile__sub" id="shStDoneSub"></span></li>
    <li class="cs-tile cs-tile--sky"><span class="cs-tile__top"><span class="cs-tile__icon" aria-hidden="true"><?= ui_icon('book', 18) ?></span><span class="cs-tile__label">รายวิชาของฉัน</span></span><b id="shStCourse">—</b><span class="cs-tile__sub" id="shStCourseSub"></span></li>
</ul>

<?php /* ---------- ประกาศจากคณะ ---------- */ ?>
<section class="card sh-notice" id="shNotice" aria-labelledby="shNoticeLabel" hidden>
    <span class="sh-notice__icon" aria-hidden="true"><?= ui_icon('news', 24) ?></span>
    <div class="sh-notice__text">
        <p class="sh-notice__label" id="shNoticeLabel">ประกาศจากคณะ</p>
        <a class="sh-notice__title" id="shNoticeTitle" href="<?= Security::escape($appUrl) ?>/student/news"></a>
        <p class="sh-notice__date" id="shNoticeDate"></p>
    </div>
    <a class="dash-card__more sh-notice__all" href="<?= Security::escape($appUrl) ?>/student/news">ประกาศทั้งหมด ›</a>
</section>

<div class="student-home">
    <?php /* ---------- สอบได้ตอนนี้ ---------- */ ?>
    <section class="card card--flush sh-panel" aria-labelledby="hOpen">
        <div class="card__head ex-head">
            <h2 id="hOpen"><?= ui_icon('clip', 22) ?> สอบได้ตอนนี้</h2>
            <a class="dash-card__more" href="<?= Security::escape($appUrl) ?>/student/exams">การสอบทั้งหมด ›</a>
        </div>
        <div class="stu-list sh-panel__body" id="shOpen" aria-live="polite"></div>
    </section>
    <div class="student-home__side">
        <?php /* ---------- กำลังจะเปิด ---------- */ ?>
        <section class="card card--flush sh-panel" aria-labelledby="hSoon">
            <div class="card__head ex-head">
                <h2 id="hSoon"><?= ui_icon('calendar', 22) ?> กำลังจะเปิด</h2>
            </div>
            <ul class="stu-mini" id="shSoon" aria-live="polite"></ul>
        </section>
        <?php /* ---------- ผลสอบล่าสุด ---------- */ ?>
        <section class="card card--flush sh-panel" aria-labelledby="hResult">
            <div class="card__head ex-head">
                <h2 id="hResult"><?= ui_icon('chart', 22) ?> ผลสอบล่าสุด</h2>
                <a class="dash-card__more" href="<?= Security::escape($appUrl) ?>/student/results">ผลทั้งหมด ›</a>
            </div>
            <ul class="stu-mini" id="shResults" aria-live="polite"></ul>
        </section>
    </div>
</div>
<?php else: ?>
<?php /* ---------- ประกาศสำคัญ ---------- */ ?>
<section class="card announce" aria-label="ประกาศสำคัญ" id="homeAnnounce"<?= $announcements ? ' data-filled="1"' : '' ?>>
    <span class="announce__icon"><?= ui_icon('news', 28) ?></span>
    <h2 class="announce__label">ประกาศสำคัญ</h2>
    <?php if ($announcements): $a = $announcements[0]; ?>
        <div class="announce__body">
            <b><?= Security::escape((string)($a['title'] ?? '')) ?></b>
            <?php if (!empty($a['detail'])): ?><span><?= Security::escape((string)$a['detail']) ?></span><?php endif; ?>
        </div>
        <?php if (!empty($a['date'])): ?><span class="announce__date"><?= ui_icon('calendar', 18) ?><?= Security::escape(thai_date((string)$a['date'])) ?></span><?php endif; ?>
    <?php else: ?>
        <div class="announce__body"><span>ยังไม่มีประกาศ</span></div>
    <?php endif; ?>
</section>

<?php if ($isTeacher): ?>
<div class="layout-main">
    <?php /* ---------- รายวิชาที่สอน ---------- */ ?>
    <section class="card" aria-label="รายวิชาที่สอน" id="homeCourses" data-user="<?= (int)($user['id_users'] ?? 0) ?>"<?= $courses ? ' data-filled="1"' : '' ?>>
        <div class="sec-title home-head"><?= ui_icon('book') ?><h2>รายวิชาที่สอน</h2><a class="home-more" href="<?= Security::escape($appUrl) ?>/courses">รายวิชาทั้งหมด<?= ui_icon('arrow', 18) ?></a></div>
        <?php if ($courses): ?>
            <ul class="course-cards">
                <?php foreach ($courses as $c): ?>
                    <li class="course-card">
                        <div class="course-card__img">
                            <span class="course-card__icon" aria-hidden="true"><?= ui_icon('book', 22) ?></span>
                            <span class="course-card__code"><?= Security::escape((string)($c['code'] ?? '')) ?></span>
                        </div>
                        <div class="course-card__body">
                            <b class="course-card__name"><?= Security::escape((string)($c['name'] ?? '')) ?></b>
                            <div class="course-card__tags">
                                <?php if (!empty($c['sections'])): ?><span class="tag">กลุ่ม <?= Security::escape((string)$c['sections']) ?></span><?php endif; ?>
                                <?php if (!empty($c['is_current'])): ?><span class="tag tag--warm">ภาคเรียนปัจจุบัน</span><?php endif; ?>
                            </div>
                            <?php if (!empty($c['href'])): ?>
                                <a class="course-card__link" href="<?= Security::escape($appUrl . $c['href']) ?>">เข้าสู่รายวิชา<span class="chev" aria-hidden="true"><?= ui_icon('arrow', 16) ?></span></a>
                            <?php endif; ?>
                        </div>
                    </li>
                <?php endforeach; ?>
            </ul>
        <?php else: ?>
            <?= $empty('ยังไม่มีรายวิชาที่สอน', 'เมื่อเจ้าหน้าที่วิชาการเพิ่มคุณเป็นผู้สอนในกลุ่มเรียน รายวิชาจะแสดงที่นี่') ?>
        <?php endif; ?>
    </section>

    <?php /* ---------- ทางลัด ---------- */ ?>
    <section class="card shortcuts shortcuts--big" aria-label="ทางลัด">
        <div class="shortcuts__head"><span class="shortcuts__badge" aria-hidden="true"><?= ui_icon('bolt') ?></span><div><h2>ทางลัด</h2><small>งานที่ใช้บ่อย</small></div></div>
        <ul>
            <?php foreach ($quick as [$icon, $label, $desc, $href]): ?>
                <li>
                    <?php if ($href !== null): ?>
                        <a href="<?= Security::escape($appUrl . $href) ?>"><span class="quick__icon"><?= ui_icon($icon) ?></span><span class="quick__text"><b><?= Security::escape($label) ?></b><small><?= Security::escape($desc) ?></small></span><span class="chev"><?= ui_icon('chev', 18) ?></span></a>
                    <?php else: ?>
                        <span class="is-soon" title="เร็วๆ นี้"><span class="quick__icon"><?= ui_icon($icon) ?></span><span class="quick__text"><b><?= Security::escape($label) ?></b><small>เร็วๆ นี้</small></span><span class="chev"><?= ui_icon('chev', 18) ?></span></span>
                    <?php endif; ?>
                </li>
            <?php endforeach; ?>
        </ul>
    </section>
</div>

<?php /* ---------- การสอบวันนี้และที่ใกล้ถึง ---------- */ ?>
<?php if (Security::hasPermission('exam.manage')): ?>
<section class="card home-exams" aria-label="การสอบวันนี้และที่ใกล้ถึง" id="homeExams">
    <div class="sec-title home-exams__head">
        <?= ui_icon('clip') ?><h2>การสอบวันนี้และที่ใกล้ถึง</h2>
        <a class="home-more" href="<?= Security::escape($appUrl) ?>/exams">ชุดสอบทั้งหมด<?= ui_icon('arrow', 18) ?></a>
    </div>
    <ul class="home-exams__list" id="homeExamList"><li class="muted">กำลังโหลด…</li></ul>
</section>
<?php endif; ?>

<?php /* ---------- เนื้อหาการเรียนล่าสุด ---------- */ ?>
<section class="card" aria-label="เนื้อหาการเรียนล่าสุด" id="homeContents"<?= $contents ? ' data-filled="1"' : '' ?>>
    <div class="sec-title"><?= ui_icon('file') ?><h2>เนื้อหาการเรียนล่าสุด</h2></div>
    <?php if ($contents): ?>
        <ul class="content-cards">
            <?php foreach ($contents as $ct): ?>
                <?php $isVideo = ($ct['type'] ?? '') === 'video'; ?>
                <li class="content-card<?= $isVideo ? ' content-card--video' : '' ?>">
                    <div class="content-card__img"><span class="content-card__icon" aria-hidden="true"><?= ui_icon($isVideo ? 'play' : 'file', 24) ?></span></div>
                    <div class="content-card__body">
                        <span class="tag"><?= Security::escape($contentTypes[$ct['type'] ?? ''] ?? 'เนื้อหา') ?></span>
                        <b class="content-card__title"><?= Security::escape((string)($ct['title'] ?? '')) ?></b>
                        <span class="muted"><?= Security::escape((string)($ct['course'] ?? '')) ?><?= !empty($ct['date']) ? ' · ' . Security::escape(thai_date((string)$ct['date'])) : '' ?></span>
                        <?php if (!empty($ct['href'])): ?><a class="content-card__link" href="<?= Security::escape($appUrl . $ct['href']) ?>">ดูเนื้อหา<span class="chev" aria-hidden="true"><?= ui_icon('arrow', 16) ?></span></a><?php endif; ?>
                    </div>
                </li>
            <?php endforeach; ?>
        </ul>
    <?php else: ?>
        <?= $empty('ยังไม่มีเนื้อหาการเรียน') ?>
    <?php endif; ?>
</section>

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
<?php endif; ?>
<?php require __DIR__ . '/includes/footer.php'; ?>
