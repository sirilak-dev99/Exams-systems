<?php
// ---------- ค่าพื้นฐาน ----------
$user        = $user ?? Security::currentUser() ?? [];
$userRoles   = (array)($user['roles'] ?? []);
$isStaffHome = array_intersect($userRoles, ['admin', 'academic_staff']) && !array_intersect($userRoles, ['instructor', 'teacher']);
$crumbTitle  = 'หน้าหลัก';
$pageScripts = ['/js/pages/dashboard.js'];
if (!$isStaffHome && !array_intersect($userRoles, ['instructor', 'teacher'])) {
    $pageScripts = ['/js/student.js', '/js/pages/student-home.js'];
}
require __DIR__ . '/includes/header.php';

$name        = (string)($user['display_name'] ?? '');
$isTeacher   = (bool)array_intersect($userRoles, ['instructor', 'teacher']);
$isStudent   = !$isStaffHome && !$isTeacher;
$currentTerm = $currentTerm ?? null;

// ---------- ทางลัด: [ไอคอน, ชื่อ, คำอธิบาย, path หรือ null] ----------
$quick = [
    ['file-plus', 'เพิ่มข้อสอบในคลัง', 'เขียนข้อใหม่ หรือนำเข้าจากไฟล์',      Security::hasPermission('question.manage') ? '/questions/create' : null],
    ['clip',      'สร้างชุดสอบ',      'เลือกข้อ ตั้งเวลา และเปิดให้นิสิตสอบ', Security::hasPermission('exam.manage') ? '/exams/create' : null],
    ['chart',     'ดูผลสอบ',          'คะแนน กราฟ และคุณภาพข้อสอบ',     Security::hasPermission('exam.manage') ? '/exams?view=results' : null],
];

// ---------- ส่วนประกอบ ----------
$more = fn (string $href, string $text): string =>
    '<a class="home-more" href="' . Security::escape($appUrl . $href) . '">' . Security::escape($text) . ui_icon('arrow', 18) . '</a>';

// ---------- ข้อมูล Dashboard: [คีย์, ชื่อ, path] ----------
$canUsers    = Security::hasPermission('user.manage');
$canSettings = Security::hasPermission('system.settings');
$tiles = array_values(array_filter([
    $canUsers ? ['users', 'ผู้ใช้ทั้งหมด', '/admin/users'] : null,
    $canUsers ? ['instructors', 'อาจารย์', '/admin/users?role=teacher'] : null,
    $canUsers ? ['students', 'นิสิต', '/admin/students'] : null,
    Security::hasPermission('program.manage') ? ['programs', 'หลักสูตร', '/programs'] : null,
    Security::hasPermission('course.view') ? ['courses', 'รายวิชา', '/courses'] : null,
    $canSettings ? ['logins', 'เข้าสู่ระบบวันนี้', '/admin/settings?view=audit'] : (Security::hasPermission('course.manage') ? ['offerings', 'การเปิดสอนภาคนี้', '/course-offerings'] : null),
]));
?>
<?php if ($isStaffHome): ?>
<div class="vue-page" id="dashAdmin" data-tiles="<?= Security::escape(json_encode($tiles, JSON_UNESCAPED_UNICODE)) ?>" v-cloak>
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet dash-hero" aria-label="หน้าหลัก">
        <span class="dash-hero__icon"><?= ui_icon('home', 56) ?></span>
        <div class="greet__text">
            <h1>หน้าหลัก</h1>
            <p>ภาพรวมระบบ<span v-if="termLabel"> · ภาคการศึกษา {{ termLabel }}</span></p>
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
    <ul class="dash-tiles" id="adminTiles">
        <li v-for="t in tiles" :key="t.key" :data-tile="t.key">
            <a class="dash-tile" :href="$url(t.href)">
                <b>{{ t.value }}</b>
                <span class="dash-tile__label">{{ t.label }}</span>
                <span class="dash-tile__sub">{{ t.sub }}</span>
            </a>
        </li>
    </ul>

    <div class="layout-main layout-main--even">
        <?php /* ---------- ประกาศล่าสุด ---------- */ ?>
        <section class="card" aria-labelledby="dashNewsTitle">
            <div class="dash-card__head">
                <h2 id="dashNewsTitle">ประกาศล่าสุด</h2>
                <a v-if="canSettings" class="dash-card__more" :href="$url('/admin/news')">จัดการประกาศ ›</a>
            </div>
            <ul class="dash-list" aria-live="polite">
                <li v-if="news.state !== 'ready'" class="dash-list__empty">{{ news.state === 'loading' ? 'กำลังโหลด…' : 'โหลดประกาศไม่สำเร็จ' }}</li>
                <li v-else-if="!news.items.length" class="dash-list__empty">ยังไม่มีประกาศ</li>
                <li v-for="a in news.items" :key="a.id_announcements || a.title"><b>{{ a.title }}</b><span>{{ newsMeta(a) }}</span></li>
            </ul>
        </section>

        <?php /* ---------- กิจกรรมล่าสุด ---------- */ ?>
        <section v-if="canSettings" class="card" aria-labelledby="dashLogTitle" id="activityCard">
            <div class="dash-card__head">
                <h2 id="dashLogTitle">กิจกรรมล่าสุดในระบบ</h2>
                <a class="dash-card__more" :href="$url('/admin/settings?view=audit')">ดูบันทึกทั้งหมด ›</a>
            </div>
            <ul class="dash-list dash-list--log" aria-live="polite">
                <li v-if="logs.state !== 'ready'" class="dash-list__empty">{{ logs.state === 'loading' ? 'กำลังโหลด…' : 'โหลดกิจกรรมไม่สำเร็จ' }}</li>
                <li v-else-if="!logs.items.length" class="dash-list__empty">ยังไม่มีกิจกรรม</li>
                <li v-for="(l, i) in logs.items" :key="i"><span class="dash-list__time">{{ timeLabel(l.created_at) }}</span><span><b>{{ l.actor_name || 'ระบบ' }}</b> {{ logText(l) }}</span></li>
            </ul>
        </section>
    </div>

    <?php /* ---------- การเข้าสู่ระบบล่าสุด ---------- */ ?>
    <section v-if="canSettings" class="card card--flush" aria-labelledby="dashLoginTitle">
        <div class="card__head">
            <div class="sec-title"><h2 id="dashLoginTitle">การเข้าสู่ระบบล่าสุด</h2></div>
            <span class="muted">{{ logins.total !== null ? 'ทั้งหมด ' + logins.total.toLocaleString('th-TH') + ' ครั้ง' : '' }}</span>
        </div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead><tr><th scope="col">เวลา</th><th scope="col">ผู้ใช้</th><th scope="col">ช่องทาง</th><th scope="col">ผล</th><th scope="col">IP</th></tr></thead>
                <tbody aria-live="polite">
                    <tr v-if="logins.state !== 'ready' || !logins.items.length"><td colspan="5" class="muted">{{ logins.state === 'loading' ? 'กำลังโหลด…' : logins.state === 'error' ? 'โหลดข้อมูลไม่สำเร็จ' : 'ยังไม่มีประวัติการเข้าสู่ระบบ' }}</td></tr>
                    <tr v-for="(l, i) in logins.items" :key="i">
                        <td class="nowrap">{{ timeLabel(l.attempted_at) }}{{ /^\d{2}:\d{2}/.test(timeLabel(l.attempted_at)) ? ' น.' : '' }}</td>
                        <td><b class="block">{{ l.display_name || l.identifier || '—' }}</b><small class="muted">{{ l.user_email || l.identifier || '' }}</small></td>
                        <td>{{ methodLabels[l.login_method] || l.login_method || '—' }}</td>
                        <td><span class="badge" :class="l.is_success ? 'badge--active' : 'badge--closed'">{{ l.is_success ? 'สำเร็จ' : 'ไม่สำเร็จ' }}</span><small v-if="!l.is_success && l.failure_reason" class="muted block">{{ l.failure_reason }}</small></td>
                        <td class="code nowrap">{{ l.ip_address || '—' }}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </section>
</div>
<?php elseif ($isTeacher): ?>
<div class="vue-page" id="teacherHome" data-name="<?= Security::escape($name) ?>" data-user="<?= (int)($user['id_users'] ?? 0) ?>" v-cloak>
    <?php /* ---------- ทักทาย ---------- */ ?>
    <section class="greet greet--art" :aria-label="'สวัสดี ' + name">
        <div class="greet__text">
            <h1>สวัสดี, {{ name }}</h1>
            <p>ติดตามข่าวสาร รายวิชาที่สอน และเนื้อหาการเรียนได้ที่นี่</p>
            <p v-if="termLabel"><span class="chip chip--lg chip--term"><?= ui_icon('calendar', 18) ?><span>ภาคการศึกษา {{ termLabel }} (ปัจจุบัน)</span></span></p>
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

    <?php /* ---------- ประกาศสำคัญ ---------- */ ?>
    <section class="card announce" aria-label="ประกาศสำคัญ">
        <span class="announce__icon"><?= ui_icon('news', 28) ?></span>
        <h2 class="announce__label">ประกาศสำคัญ</h2>
        <template v-if="announce">
            <div class="announce__body">
                <b>{{ announce.title }}</b>
                <span v-if="announce.content">{{ announce.content }}</span>
            </div>
            <span v-if="announce.created_at" class="announce__date"><?= ui_icon('calendar', 18) ?>{{ thDate(announce.created_at) }}</span>
        </template>
        <div v-else class="announce__body"><span>ยังไม่มีประกาศ</span></div>
    </section>

    <div class="layout-main">
        <?php /* ---------- รายวิชาที่สอน ---------- */ ?>
        <section class="card" aria-label="รายวิชาที่สอน">
            <div class="sec-title"><?= ui_icon('book') ?><h2>รายวิชาที่สอน</h2></div>
            <state-loading v-if="teaching.state === 'loading'" rows="2"></state-loading>
            <state-empty v-else-if="!teaching.rows.length" small title="ยังไม่มีข้อมูลรายวิชาที่สอน" text="จะแสดงเมื่อมีการกำหนดผู้สอนในกลุ่มเรียน"></state-empty>
            <ul v-else class="course-cards">
                <li v-for="row in teaching.rows.slice(0, 3)" :key="row.o.id_course_offerings" class="course-card">
                    <div class="course-card__img">
                        <span class="course-card__icon" aria-hidden="true"><?= ui_icon('book', 22) ?></span>
                        <span class="course-card__code">{{ row.o.course_code }}</span>
                    </div>
                    <div class="course-card__body">
                        <b class="course-card__name">{{ row.o.course_name }}</b>
                        <div class="course-card__tags">
                            <span class="tag">กลุ่ม {{ row.sections.join(', ') }}</span>
                            <span v-if="row.current" class="tag tag--warm">ภาคเรียนปัจจุบัน</span>
                        </div>
                        <a class="course-card__link" :href="$url('/courses?offering=' + encodeURIComponent(row.o.id_course_offerings))">เข้าสู่รายวิชา<span class="chev" aria-hidden="true"><?= ui_icon('arrow', 16) ?></span></a>
                    </div>
                </li>
            </ul>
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

    <?php /* ---------- เนื้อหาการเรียนล่าสุด ---------- */ ?>
    <section class="card" aria-label="เนื้อหาการเรียนล่าสุด">
        <div class="sec-title"><?= ui_icon('file') ?><h2>เนื้อหาการเรียนล่าสุด</h2></div>
        <state-loading v-if="contents.state === 'loading'" rows="2"></state-loading>
        <state-empty v-else-if="!contents.items.length" small title="ยังไม่มีเนื้อหาการเรียน" :text="teaching.rows.length ? 'เพิ่มเนื้อหาได้ที่แท็บเนื้อหาในหน้ารายวิชา' : 'จะแสดงเมื่อเพิ่มเนื้อหาในรายวิชาที่สอน'"></state-empty>
        <ul v-else class="content-cards">
            <li v-for="c in contents.items.slice(0, 2)" :key="c.id_learning_contents || c.title" class="content-card" :class="{ 'content-card--video': c.content_type === 'video' }">
                <div class="content-card__img"><span class="content-card__icon" aria-hidden="true"><ui-icon :name="c.content_type === 'video' ? 'play' : 'file'" :size="24"></ui-icon></span></div>
                <div class="content-card__body">
                    <span class="tag">{{ contentTypes[c.content_type] || 'เนื้อหา' }}</span>
                    <b class="content-card__title">{{ c.title }}</b>
                    <span class="muted">{{ c.row.o.course_code }} {{ c.row.o.course_name }}{{ c.created_at ? ' · ' + timeLabel(c.created_at) : '' }}</span>
                    <a class="content-card__link" :href="$url('/courses?offering=' + encodeURIComponent(c.row.o.id_course_offerings) + '#contents')">ดูเนื้อหา<span class="chev" aria-hidden="true"><?= ui_icon('arrow', 16) ?></span></a>
                </div>
            </li>
        </ul>
    </section>
</div>
<?php else: ?>
<?php /* ---------- ทักทาย ---------- */ ?>
<section class="greet greet--art" aria-label="สวัสดี <?= Security::escape($name) ?>">
    <div class="greet__text">
        <h1>สวัสดี <?= Security::escape($name) ?></h1>
        <p><?= $currentTerm !== null ? 'ภาค ' . Security::escape((string)$currentTerm) . ' · ' : '' ?>ดูการสอบที่ทำได้ กำหนดสอบ และผลสอบล่าสุดได้ที่นี่</p>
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

<div class="vue-page" id="shApp" v-cloak>
<?php /* ---------- ประกาศจากคณะ ---------- */ ?>
<section v-if="notice" class="notice-box" aria-label="ประกาศจากคณะ">
    <p class="notice-box__label"><?= ui_icon('news', 20) ?>ประกาศจากคณะ</p>
    <a class="notice-box__title" :href="notice.href">{{ notice.title }}</a>
    <p class="notice-box__date">{{ notice.date }}</p>
</section>

<div class="student-home">
    <?php /* ---------- สอบได้ตอนนี้ ---------- */ ?>
    <section aria-labelledby="hOpen">
        <div class="student-home__bar"><h2 class="student-home__title" id="hOpen">สอบได้ตอนนี้</h2><?= $more('/student/exams', 'การสอบทั้งหมด') ?></div>
        <div class="stu-list" aria-live="polite">
            <state-loading v-if="exams.state === 'loading'" rows="1"></state-loading>
            <state-error v-else-if="exams.state === 'error'" :error="exams.error" @retry="loadExams"></state-error>
            <div v-else-if="!exams.open.length" class="card"><state-empty small icon="clip" title="ยังไม่มีชุดสอบที่เปิดให้ทำ" text="เมื่ออาจารย์เปิดสอบ ชุดสอบจะแสดงที่นี่"></state-empty></div>
            <template v-else>
                <article v-for="x in exams.open" :key="x.id_exams" class="stu-exam stu-exam--home" :class="'stu-exam--' + x._state">
                    <div class="stu-exam__body">
                        <div class="stu-exam__top">
                            <span class="stu-pill" :class="'stu-pill--' + x._state">{{ labels[x._state] }}</span>
                            <span v-if="Number(x.require_exam_code) === 1" class="stu-pill stu-pill--flag">ใช้รหัสเข้าสอบ</span>
                        </div>
                        <h3 class="stu-exam__title">{{ x.title }}</h3>
                        <p class="stu-exam__course">{{ [x.course_code, x.course_name].filter(Boolean).join(' ') }}</p>
                        <p v-if="x._due" class="stu-exam__due">{{ x._due }}</p>
                    </div>
                    <div class="stu-exam__side">
                        <a class="btn btn--primary" :href="$url('/student/exams?exam=' + encodeURIComponent(x.id_exams))" :aria-label="x._action + ' ' + x.title">{{ x._action }}</a>
                    </div>
                </article>
            </template>
        </div>
    </section>
    <div class="student-home__side">
        <?php /* ---------- กำลังจะเปิด ---------- */ ?>
        <section aria-labelledby="hSoon">
            <h2 class="student-home__title" id="hSoon">กำลังจะเปิด</h2>
            <div class="card card--flush">
                <state-loading v-if="exams.state === 'loading'" rows="2"></state-loading>
                <ul v-else-if="exams.state === 'ready'" class="stu-mini" aria-live="polite">
                    <li v-if="!exams.soon.length" class="stu-mini__empty">ยังไม่มีกำหนดสอบ</li>
                    <li v-for="x in exams.soon" :key="x.id_exams" class="stu-mini__row">
                        <span class="stu-mini__date"><b>{{ x._day }}</b><span>{{ x._month }}</span></span>
                        <div class="stu-mini__text"><b>{{ x.title }}</b><span>{{ x._when }}</span></div>
                    </li>
                </ul>
            </div>
        </section>
        <?php /* ---------- ผลสอบล่าสุด ---------- */ ?>
        <section aria-labelledby="hResult">
            <div class="student-home__bar"><h2 class="student-home__title" id="hResult">ผลสอบล่าสุด</h2><?= $more('/student/results', 'ผลทั้งหมด') ?></div>
            <div class="card card--flush">
                <state-loading v-if="results === null" rows="2"></state-loading>
                <ul v-else class="stu-mini" aria-live="polite">
                    <li v-if="!results.length" class="stu-mini__empty">ยังไม่มีผลสอบ</li>
                    <li v-for="(x, i) in results" :key="i" class="stu-mini__row">
                        <div class="stu-mini__text"><b>{{ x.exam_title }}</b><span>{{ x._meta }}</span></div>
                        <span class="stu-mini__score" :class="{ 'is-wait': !x._visible }">{{ x._score }}</span>
                    </li>
                </ul>
            </div>
        </section>
    </div>
</div>
</div>
<?php endif; ?>
<?php require __DIR__ . '/includes/footer.php'; ?>
