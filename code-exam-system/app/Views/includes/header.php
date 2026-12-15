<?php
require_once __DIR__ . '/helpers.php';

// ---------- ค่าพื้นฐาน ----------
$pageTitle = $pageTitle ?? 'ระบบสอบกลางคณะ';
$appUrl    = rtrim((string)env('APP_URL', ''), '/');
$authUser  = Security::currentUser();
$layout    = $authUser !== null ? 'app' : (!empty($authLayout) ? 'auth' : 'default');

// ---------- เวอร์ชันไฟล์ ----------
$assetsDir = dirname(__DIR__, 3) . '/public/assets';
$assetVer  = static fn (string $path): string => is_file($assetsDir . $path) ? (string)filemtime($assetsDir . $path) : '1';
$cssVer    = $assetVer('/css/app.css');
$scripts   = array_merge(['/js/api.js'], $authUser !== null ? ['/js/topbar.js'] : [], (array)($pageScripts ?? []));
?>
<?php /* ---------- head ---------- */ ?>
<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="app-url" content="<?= Security::escape($appUrl) ?>">
<meta name="csrf-token" content="<?= Security::escape(Security::csrfToken()) ?>">
<?php if ($authUser !== null): ?>
<meta name="user-id" content="<?= (int)($authUser['id_users'] ?? 0) ?>">
<meta name="user-login" content="<?= Security::escape((string)($authUser['email'] ?? '')) ?>">
<?php endif; ?>
<meta name="permissions" content="<?= Security::escape(implode(' ', array_filter(
    ['course.view', 'course.manage', 'program.manage', 'question.manage', 'exam.manage', 'exam.grade', 'report.view', 'user.manage', 'system.settings', 'attempt.take', 'attempt.view_own'],
    static fn (string $code): bool => Security::hasPermission($code)
))) ?>">
<title><?= Security::escape($pageTitle) ?> · ระบบคลังข้อสอบ คณะพยาบาลศาสตร์</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="<?= Security::escape($appUrl) ?>/assets/css/app.css?v=<?= Security::escape($cssVer) ?>">
<?php /* ---------- สคริปต์ ---------- */ ?>
<?php foreach ($scripts as $script): ?>
<script defer src="<?= Security::escape($appUrl) ?>/assets<?= Security::escape($script) ?>?v=<?= Security::escape($assetVer($script)) ?>"></script>
<?php endforeach; ?>
</head>
<body class="layout-<?= $layout ?>">
<a class="skip-link" href="#content">ข้ามไปที่เนื้อหา</a>

<?php if ($layout === 'app'): ?>
<div class="app">
    <?php /* ---------- เมนูซ้าย ---------- */ ?>
    <?php require __DIR__ . '/navbar.php'; ?>

    <div class="main">
        <?php /* ---------- แถบบน ---------- */ ?>
        <header class="topbar">
            <button class="menu-toggle" type="button" id="menuToggle" aria-controls="sideNav" aria-expanded="false" aria-label="เปิดเมนู"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
            <a class="crumbs" href="<?= Security::escape($appUrl) ?>/"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 11h2.5v9.5h5.5v-6h3v6H19V11h2.5z" fill="currentColor"/></svg><b><?= Security::escape($crumbTitle ?? $pageTitle) ?></b></a>
            <?php /* ---------- ค้นหา ---------- */ ?>
            <div class="topbar__search" id="topSearch">
                <?= ui_icon('search', 22) ?>
                <input type="search" id="topSearchInput" placeholder="ค้นหาเมนูหรือหน้าที่ต้องการ..." aria-label="ค้นหาเมนู" role="combobox" aria-expanded="false" aria-controls="topSearchList" aria-autocomplete="list" autocomplete="off">
                <ul class="top-search__list" id="topSearchList" role="listbox" aria-label="ผลการค้นหา" hidden></ul>
            </div>
            <?php /* ---------- การแจ้งเตือน ---------- */ ?>
            <details class="profile top-bell" id="topBell" data-grading="<?= Security::hasPermission('exam.manage') ? '1' : '0' ?>">
                <summary class="topbar__bell" aria-label="การแจ้งเตือน" id="topBellBtn"><?= ui_icon('bell', 26) ?><span class="top-bell__n" id="topBellN" hidden></span></summary>
                <div class="profile__menu top-bell__menu">
                    <div class="profile__head top-bell__head"><b>การแจ้งเตือน <span class="top-bell__new" id="topBellNew" hidden></span></b><button type="button" class="link-btn top-bell__readall" id="topBellReadAll" hidden>อ่านทั้งหมด</button></div>
                    <div id="topBellBody"><div class="empty empty--sm"><?= ui_icon('inbox', 32) ?><b>กำลังโหลด…</b></div></div>
                </div>
                <template id="topBellIcons">
                    <i data-type="new_submission"><?= ui_icon('clip', 18) ?></i>
                    <i data-type="makeup_request"><?= ui_icon('refresh', 18) ?></i>
                    <i data-type="makeup_reviewed"><?= ui_icon('refresh', 18) ?></i>
                    <i data-type="grading"><?= ui_icon('pencil', 18) ?></i>
                    <i data-type="grading_assigned"><?= ui_icon('pencil', 18) ?></i>
                    <i data-type="proctor_alert"><?= ui_icon('eye', 18) ?></i>
                    <i data-type="new_exam"><?= ui_icon('file-plus', 18) ?></i>
                    <i data-type="exam_upcoming"><?= ui_icon('calendar', 18) ?></i>
                    <i data-type="exam_closing_soon"><?= ui_icon('bolt', 18) ?></i>
                    <i data-type="exam_results_announced"><?= ui_icon('check', 18) ?></i>
                    <i data-type="new_announcement"><?= ui_icon('news', 18) ?></i>
                    <i data-type="default"><?= ui_icon('bell', 18) ?></i>
                </template>
            </details>
            <span class="topbar__sep" aria-hidden="true"></span>
            <?php /* ---------- เมนูโปรไฟล์ ---------- */ ?>
            <details class="profile">
                <summary class="user" aria-label="เมนูผู้ใช้">
                    <span class="user__avatar" aria-hidden="true"><?= ui_icon('user', 22) ?></span>
                    <span class="user__name"><b><?= Security::escape((string)($authUser['display_name'] ?? '')) ?></b></span>
                    <span class="user__caret"><?= ui_icon('chev', 18) ?></span>
                </summary>
                <div class="profile__menu">
                    <div class="profile__head">
                        <b><?= Security::escape((string)($authUser['display_name'] ?? '')) ?></b>
                        <span><?= Security::escape((string)($authUser['student_code'] ?? $authUser['email'] ?? '')) ?></span>
                    </div>
                    <div class="profile__sep" role="separator"></div>
                    <?php if (in_array('student', (array)($authUser['roles'] ?? []), true)): ?>
                        <?php $onProfile = str_ends_with(rtrim((string)parse_url((string)($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH), '/'), '/student/profile'); ?>
                        <a class="profile__item<?= $onProfile ? ' is-current' : '' ?>" href="<?= Security::escape($appUrl) ?>/student/profile"<?= $onProfile ? ' aria-current="page"' : '' ?>><?= ui_icon('user', 20) ?>โปรไฟล์ของฉัน</a>
                    <?php else: ?>
                        <?php $onProfile = ($_GET['view'] ?? '') === 'profile'; ?>
                        <a class="profile__item<?= $onProfile ? ' is-current' : '' ?>" href="<?= Security::escape($appUrl) ?>/?view=profile"<?= $onProfile ? ' aria-current="page"' : '' ?>><?= ui_icon('user', 20) ?>โปรไฟล์ของฉัน</a>
                    <?php endif; ?>
                    <span class="profile__item profile__item--soon" aria-disabled="true"><?= ui_icon('gear', 20) ?>ตั้งค่า<small>เร็วๆ นี้</small></span>
                    <div class="profile__sep" role="separator"></div>
                    <form method="post" action="<?= Security::escape($appUrl) ?>/logout" data-logout>
                        <input type="hidden" name="_csrf" value="<?= Security::escape(Security::csrfToken()) ?>">
                        <button type="submit" class="profile__item"><?= ui_icon('logout', 20) ?>ออกจากระบบ</button>
                    </form>
                </div>
            </details>
        </header>

        <?php /* ---------- เนื้อหา ---------- */ ?>
        <main id="content" class="content">
<?php elseif ($layout === 'auth'): ?>
<?php /* ---------- เนื้อหา (หน้าเข้าสู่ระบบ) ---------- */ ?>
<main id="content" class="auth">
<?php else: ?>
<?php /* ---------- แถบบน (ยังไม่เข้าสู่ระบบ) ---------- */ ?>
<header class="site-header">
    <a href="<?= Security::escape($appUrl) ?>/">ระบบสอบกลางคณะ</a>
    <a href="<?= Security::escape($appUrl) ?>/login">เข้าสู่ระบบ</a>
</header>

<?php /* ---------- เนื้อหา ---------- */ ?>
<main id="content" class="container">
<?php endif; ?>
