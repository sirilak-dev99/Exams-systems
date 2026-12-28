<?php
// ---------- บทบาท ----------
$roles     = (array)($authUser['roles'] ?? []);
$isTeacher = (bool)array_intersect($roles, ['teacher']);
$isAdmin   = in_array('admin', $roles, true);
$isStaff   = $isAdmin || in_array('academic_staff', $roles, true);

// ---------- รายการเมนู: [ชื่อ, ไอคอน, path หรือ null, view, path ของหน้าย่อย] ----------
$catalog = ['/programs', '/course-groups', '/courses', '/academic-terms', '/course-offerings'];
$navGroups = [];
if ($isStaff && !$isTeacher) {
    $navGroups['งานวิชาการ'] = [
        ['หน้าหลัก',           'home',   '/',         'dashboard',      []],
        ['หลักสูตรและรายวิชา', 'school', '/programs', 'programs/index', $catalog],
        ['นิสิต',               'users',  '/admin/students', 'admin/students', []],
        ['อาจารย์',             'user',   '/?view=teachers', 'admin/users', []],
        ['นำเข้าข้อมูล',        'upload', '/import', 'import/index', ['/import/students', '/import/courses']],
        ['ผลสอบ',              'chart',  '/?view=results', 'exams/results', []],
        ['รายงาน',             'list',   '/?view=reports', 'reports/system', []],
        ['ข่าวประกาศ',          'news',   '/admin/news',     'admin/news',     []],
    ];
} else {
    $navGroups[''] = [['หน้าหลัก', 'home', '/', 'dashboard', []]];
    if ($isTeacher) {
        $navGroups[''][] = ['รายวิชา',        'book',  '/courses',          'courses/index',    ['/academic-terms', '/course-offerings']];
        $navGroups[''][] = ['ตารางสอน',       'calendar', '/?view=schedule', 'student/schedule', []];
        $navGroups[''][] = ['คลังข้อสอบ',      'bank',  '/questions',        'questions/index',  ['/questions/create']];
        $navGroups[''][] = ['ชุดสอบ',         'clip',  '/exams',            'exams/create',     ['/exams/create']];
        $navGroups[''][] = ['ผลสอบ',          'chart', '/exams?view=results', 'exams/results', []];
        $navGroups[''][] = ['งานตรวจ',        'pencil', '/exams?view=grading', 'exams/grading', []];
        $navGroups[''][] = ['ข่าวประกาศ', 'news', '/?view=news', 'student/news', []];
    } else {
        $navGroups[''][] = ['รายวิชา',          'book',  '/student/courses', 'student/courses', []];
        $navGroups[''][] = ['ตารางเรียน',        'calendar', '/student/courses?view=schedule', 'student/schedule', []];
        $navGroups[''][] = ['การสอบ',           'clip',  '/student/exams',   'student/exams',   []];
        $navGroups[''][] = ['ผลสอบ',            'chart', '/student/results', 'student/results', []];
        $navGroups[''][] = ['ข่าวประกาศ',        'news',  '/student/news',    'student/news',    []];
    }
}
if ($isAdmin) {
    $navGroups['ระบบ'] = [
        ['ผู้ใช้และสิทธิ์',  'shield', '/admin/users',    'admin/users',    ['/admin/roles']],
        ['บันทึกการใช้งาน', 'log',    '/admin/settings?view=audit', 'admin/audit', []],
        ['ประวัติการเข้าสู่ระบบ', 'lock',   '/admin/settings?view=logins', 'admin/logins', []],
        ['ตั้งค่าระบบ',      'gear',   '/admin/settings', 'admin/settings', []],
    ];
}

// ---------- หน้าปัจจุบัน ----------
$basePath    = (string)(parse_url($appUrl, PHP_URL_PATH) ?: '');
$currentPath = (string)(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
if ($basePath !== '' && str_starts_with($currentPath, $basePath)) {
    $currentPath = substr($currentPath, strlen($basePath)) ?: '/';
}
if ($currentPath === '/admin/settings' && in_array($_GET['view'] ?? '', ['audit', 'logins'], true)) {
    $currentPath = '/admin/settings?view=' . $_GET['view'];
}
if ($currentPath === '/' && in_array($_GET['view'] ?? '', ['news', 'schedule', 'results', 'profile', 'reports', 'teachers'], true)) {
    $currentPath = '/?view=' . $_GET['view'];
}
if ($currentPath === '/student/courses' && ($_GET['view'] ?? '') === 'schedule') {
    $currentPath = '/student/courses?view=schedule';
}
if ($currentPath === '/exams' && ($_GET['view'] ?? '') === 'grading') {
    $currentPath = '/exams?view=grading';
} elseif ($currentPath === '/exams' && (($_GET['view'] ?? '') === 'results' || isset($_GET['report']))) {
    $currentPath = '/exams?view=results';
}
$viewsDir = dirname(__DIR__);
?>
<button class="sidebar-backdrop" type="button" id="sideBackdrop" tabindex="-1" aria-label="ปิดเมนู"></button>
<nav class="sidebar" id="sideNav" aria-label="เมนูหลัก">
    <?php /* ---------- โลโก้ ---------- */ ?>
    <a class="sidebar__brand" href="<?= Security::escape($appUrl) ?>/">
        <img class="brand-logo" src="<?= Security::escape($appUrl) ?>/assets/img/buu-logo.webp" alt="" width="512" height="512">
        <b>ระบบคลังข้อสอบ<br>คณะพยาบาลศาสตร์</b>
        <small>มหาวิทยาลัยบูรพา</small>
    </a>

    <?php /* ---------- เมนู ---------- */ ?>
    <ul class="nav">
        <?php foreach ($navGroups as $group => $items): ?>
            <?php if ($group !== ''): ?><li class="nav__group" aria-hidden="true"><?= Security::escape($group) ?></li><?php endif; ?>
            <?php foreach ($items as [$label, $icon, $href, $view, $match]): ?>
                <li>
                    <?php if ($href !== null && is_file($viewsDir . '/' . $view . '.php')): ?>
                        <a class="nav__link" href="<?= Security::escape($appUrl . $href) ?>"<?= $currentPath === $href ? ' aria-current="page"' : (in_array($currentPath, $match, true) ? ' aria-current="true"' : '') ?>>
                            <?= ui_icon($icon) ?><span><?= Security::escape($label) ?></span>
                        </a>
                    <?php else: ?>
                        <span class="nav__link nav__link--soon" aria-disabled="true" title="เร็วๆ นี้">
                            <?= ui_icon($icon) ?><span><?= Security::escape($label) ?></span><span class="sr-only"> (เร็วๆ นี้)</span>
                        </span>
                    <?php endif; ?>
                </li>
            <?php endforeach; ?>
        <?php endforeach; ?>
    </ul>
</nav>
