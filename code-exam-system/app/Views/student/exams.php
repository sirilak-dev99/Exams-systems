<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle = 'การสอบของฉัน';
$examId     = (int)($_GET['exam'] ?? 0);
if ($examId > 0) {
    $pageScripts = ['/js/pages/exam-player.js'];
} else {
    $pageScripts = ['/js/student.js', '/js/pages/student-exams.js'];
}
require dirname(__DIR__) . '/includes/header.php';
?>
<?php if ($examId > 0): ?>
<?php /* ---------- หน้าทำข้อสอบ ---------- */ ?>
<div class="xp" id="examPlayer" data-exam="<?= $examId ?>" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>">
    <nav class="qf-trail" aria-label="ตำแหน่ง" id="xpTrail"><a href="<?= Security::escape($appUrl) ?>/student/exams">← การสอบของฉัน</a> › <span>ชุดสอบหมายเลข <?= $examId ?></span></nav>
    <div class="alert alert--danger" id="xpError" role="alert" hidden><b></b></div>

    <?php /* ---------- กำลังโหลด ---------- */ ?>
    <section class="card xp-intro" id="xpLoading" aria-busy="true">
        <p class="muted">กำลังตรวจสอบสิทธิ์เข้าสอบ…</p>
    </section>

    <?php /* ---------- ก่อนเริ่มสอบ ---------- */ ?>
    <section class="card xp-intro" id="xpIntro" aria-labelledby="xpIntroTitle" hidden>
        <div class="xp-intro__head">
            <span class="xp-intro__icon" aria-hidden="true"><?= ui_icon('clip', 30) ?></span>
            <div>
                <span class="xp-eyebrow" id="xpIntroEyebrow">พร้อมเข้าสอบ</span>
                <h1 id="xpIntroTitle">ชุดสอบหมายเลข <?= $examId ?></h1>
            </div>
        </div>
        <div class="alert" id="xpResumeNote" hidden>
            <?= ui_icon('bolt', 22) ?>
            <div><b>คุณมีรอบสอบที่ยังทำไม่เสร็จ</b><span id="xpResumeText">คำตอบที่บันทึกไว้ยังอยู่ครบ กดทำต่อเพื่อกลับเข้าสอบ</span></div>
        </div>
        <ul class="xp-rules">
            <li>ระบบบันทึกคำตอบให้อัตโนมัติทุกครั้งที่ตอบ ถ้าเน็ตหลุดหรือปิดหน้าไป กลับมาที่ลิงก์นี้เพื่อทำต่อได้</li>
            <li>เวลานับถอยหลังตั้งแต่กดเริ่ม เมื่อหมดเวลา ระบบจะส่งข้อสอบให้ทันที</li>
            <li>กดส่งข้อสอบแล้วจะกลับมาแก้คำตอบไม่ได้</li>
        </ul>
        <form class="xp-start" id="xpStartForm" novalidate>
            <div class="field" id="xpCodeField">
                <label class="field__label" for="xpCode">รหัสเข้าสอบ 5 ตัวอักษร</label>
                <input class="input input--code" id="xpCode" name="code" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ถ้าผู้คุมสอบแจ้งรหัส ให้กรอกที่นี่" aria-describedby="xpCodeHint xpCodeError">
                <span class="field__hint" id="xpCodeHint">ชุดสอบที่ไม่ใช้รหัส เว้นว่างไว้ได้</span>
                <span class="field__error" id="xpCodeError" hidden></span>
            </div>
            <button class="btn btn--primary btn--lg" type="submit" id="xpStartBtn">เริ่มทำข้อสอบ</button>
        </form>
    </section>

    <?php /* ---------- ทำข้อสอบ ---------- */ ?>
    <div class="xp-exam" id="xpExam" hidden>
        <header class="xp-bar">
            <span class="xp-bar__brand" aria-hidden="true"><?= ui_icon('brand', 30) ?></span>
            <div class="xp-bar__title">
                <span class="xp-bar__eyebrow">กำลังทำข้อสอบ</span>
                <b id="xpTitle">ชุดสอบหมายเลข <?= $examId ?></b>
                <span class="xp-save" id="xpSave" role="status" aria-live="polite">พร้อมบันทึก</span>
            </div>
            <div class="xp-bar__who">
                <span class="xp-bar__avatar" aria-hidden="true"><?= ui_icon('user', 20) ?></span>
                <span><b><?= Security::escape((string)($authUser['display_name'] ?? '')) ?></b><small><?= Security::escape((string)($authUser['student_code'] ?? '')) ?></small></span>
            </div>
            <div class="xp-timer" id="xpTimer" role="timer" aria-label="เวลาที่เหลือ">
                <span>เหลือเวลา</span>
                <b id="xpClock">--:--</b>
            </div>
            <button class="xp-bar__tool" type="button" id="xpFull" aria-pressed="false" title="เต็มจอ">
                <svg class="xp-full-on" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>
                <svg class="xp-full-off" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>
                <span class="sr-only" id="xpFullLabel">เต็มจอ</span>
            </button>
            <button class="btn btn--primary" type="button" id="xpSubmitOpen">ส่งข้อสอบ</button>
            <span class="xp-bar__line" aria-hidden="true"><span id="xpTimeLine"></span></span>
        </header>
        <div class="alert alert--danger xp-offline" id="xpOffline" role="alert" hidden>
            <?= ui_icon('bolt', 22) ?>
            <div><b>ยังบันทึกคำตอบไม่ได้</b><span id="xpOfflineText">ตรวจสอบอินเทอร์เน็ต ระบบจะลองบันทึกให้ใหม่อัตโนมัติ อย่าปิดหน้านี้</span></div>
        </div>

        <div class="xp-layout">
            <section class="xp-q card" id="xpQuestion" aria-labelledby="xpQNo" tabindex="-1">
                <div class="xp-q__head">
                    <h2 id="xpQNo">ข้อ 1</h2>
                    <span class="xp-q__meta" id="xpQMeta"></span>
                    <button class="xp-flag" type="button" id="xpFlag" aria-pressed="false">ทบทวนข้อนี้ภายหลัง</button>
                </div>
                <div class="xp-q__text" id="xpQText"></div>
                <div class="xp-q__answer" id="xpQAnswer"></div>
                <div class="xp-q__nav">
                    <button class="btn btn--secondary" type="button" id="xpPrev">← ข้อก่อนหน้า</button>
                    <button class="btn btn--primary" type="button" id="xpNext">ข้อถัดไป →</button>
                </div>
            </section>

            <aside class="xp-side card" aria-labelledby="xpMapTitle">
                <div class="xp-side__head">
                    <h2 id="xpMapTitle">ข้อสอบทั้งหมด</h2>
                    <span id="xpProgress">ตอบแล้ว 0 / 0</span>
                </div>
                <div class="xp-meter" aria-hidden="true"><span id="xpMeter"></span></div>
                <ol class="xp-map" id="xpMap"></ol>
                <ul class="xp-legend" aria-label="ความหมายของสี">
                    <li><i class="xp-key xp-key--done"></i>ตอบแล้ว</li>
                    <li><i class="xp-key"></i>ยังไม่ตอบ</li>
                    <li><i class="xp-key xp-key--flag"></i>ทบทวนภายหลัง</li>
                </ul>
            </aside>
        </div>
    </div>

    <?php /* ---------- ส่งแล้ว ---------- */ ?>
    <section class="card xp-done" id="xpDone" aria-labelledby="xpDoneTitle" tabindex="-1" hidden>
        <span class="xp-done__icon" aria-hidden="true">✓</span>
        <h1 id="xpDoneTitle">ส่งข้อสอบเรียบร้อยแล้ว</h1>
        <p id="xpDoneText"></p>
        <dl class="xp-done__facts" id="xpDoneFacts"></dl>
        <div class="btn-row">
            <a class="btn btn--primary" href="<?= Security::escape($appUrl) ?>/student/results">ดูผลการสอบ</a>
            <a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/student/exams">กลับไปหน้าการสอบของฉัน</a>
        </div>
    </section>
</div>

<?php /* ---------- ยืนยันส่ง ---------- */ ?>
<div class="modal" id="xpSubmitModal" role="dialog" aria-modal="true" aria-labelledby="xpSubmitTitle">
    <div class="modal__box modal__box--sm">
        <div class="modal__head">
            <h2 id="xpSubmitTitle">ส่งข้อสอบเลยไหม</h2>
            <button class="modal__close" type="button" data-close aria-label="ปิด">✕</button>
        </div>
        <p id="xpSubmitSummary"></p>
        <div class="xp-unanswered" id="xpSubmitList" hidden></div>
        <p class="muted small">ส่งแล้วจะกลับมาแก้คำตอบไม่ได้</p>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-close>กลับไปทำต่อ</button>
            <button class="btn btn--primary" type="button" id="xpSubmitConfirm">ยืนยันส่งข้อสอบ</button>
        </div>
    </div>
</div>

<?php /* ---------- ยินยอมตำแหน่ง ---------- */ ?>
<div class="modal" id="xpConsentModal" role="dialog" aria-modal="true" aria-labelledby="xpConsentTitle">
    <div class="modal__box modal__box--sm">
        <div class="modal__head">
            <h2 id="xpConsentTitle">ชุดสอบนี้ขอใช้ตำแหน่งของคุณ</h2>
            <button class="modal__close" type="button" data-close aria-label="ปิด">✕</button>
        </div>
        <p>ระบบจะบันทึกพิกัด GPS เป็นระยะระหว่างทำข้อสอบ เพื่อยืนยันว่าเข้าสอบจากสถานที่สอบ ใช้เฉพาะการสอบครั้งนี้เท่านั้น</p>
        <p class="muted small">เมื่อกดยินยอม เบราว์เซอร์จะถามสิทธิ์เข้าถึงตำแหน่ง ให้กด “อนุญาต”</p>
        <div class="alert alert--danger" id="xpConsentError" role="alert" hidden><b></b></div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-close>ยังไม่เริ่มสอบ</button>
            <button class="btn btn--primary" type="button" id="xpConsentOk">ยินยอมและเริ่มสอบ</button>
        </div>
    </div>
</div>
<?php /* ---------- เข้าสู่ระบบอีกครั้ง ---------- */ ?>
<div class="modal" id="xpLoginModal" role="dialog" aria-modal="true" aria-labelledby="xpLoginTitle" aria-describedby="xpLoginText" data-locked>
    <form class="modal__box modal__box--sm xp-relogin" id="xpLoginForm" novalidate>
        <span class="xp-relogin__icon" aria-hidden="true"><?= ui_icon('lock', 28) ?></span>
        <h2 id="xpLoginTitle">หมดเวลาเข้าสู่ระบบ</h2>
        <p id="xpLoginText">ไม่มีการใช้งานนานเกินไป ระบบจึงออกจากระบบให้เพื่อความปลอดภัย <b>คำตอบที่ทำไว้ยังอยู่ครบ</b> ใส่รหัสผ่านเพื่อทำข้อสอบต่อจากเดิม</p>
        <div class="alert alert--danger" id="xpLoginError" role="alert" hidden><b></b></div>
        <div class="field">
            <label class="field__label" for="xpLoginId">อีเมลหรือรหัสนิสิต</label>
            <input class="input" id="xpLoginId" type="text" autocomplete="username" value="<?= Security::escape((string)($authUser['student_code'] ?? $authUser['email'] ?? '')) ?>" readonly>
        </div>
        <div class="field">
            <label class="field__label" for="xpLoginPw">รหัสผ่าน</label>
            <input class="input" id="xpLoginPw" type="password" autocomplete="current-password" required aria-describedby="xpLoginError">
        </div>
        <button class="btn btn--primary btn--block btn--lg" type="submit" id="xpLoginGo">เข้าสู่ระบบและทำข้อสอบต่อ</button>
        <p class="xp-relogin__alt">ไม่ใช่บัญชีนี้? <a href="<?= Security::escape($appUrl) ?>/login">ไปหน้าเข้าสู่ระบบ</a></p>
    </form>
</div>
<?php else: ?>
<div class="vue-page" id="seApp" v-cloak>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero stu-hero" aria-labelledby="seTitle">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('clip', 34) ?></span>
    <div class="greet__text">
        <h1 id="seTitle">การสอบของฉัน</h1>
        <p>ชุดสอบในรายวิชาที่ลงทะเบียน ทั้งที่เปิดให้เข้าสอบ กำหนดการที่จะมาถึง และการสอบที่ทำไปแล้ว</p>
    </div>
</section>

<div class="stu-layout">
    <?php /* ---------- รายการ ---------- */ ?>
    <section class="stu-layout__main" aria-labelledby="seListTitle">
        <h2 class="sr-only" id="seListTitle">รายการชุดสอบ</h2>
        <div v-if="exams.length" class="card stu-filter" role="search" aria-label="ค้นหาการสอบ">
            <div class="field">
                <label class="field__label" for="seCourse">รายวิชาที่ลงทะเบียน</label>
                <select class="select" id="seCourse" ref="course" v-model="course"><option value="">ทุกรายวิชา</option><option v-for="o in courseOptions" :key="o.key" :value="o.key">{{ o.text }}</option></select>
            </div>
            <div class="field stu-filter__q">
                <label class="field__label" for="seSearch">ค้นหาการสอบ</label>
                <input class="input" type="search" id="seSearch" v-model="q" placeholder="ชื่อชุดสอบ รหัสวิชา หรือชื่อวิชา" autocomplete="off">
            </div>
        </div>
        <div v-if="exams.length" class="stu-tabs" role="group" aria-label="กรองตามสถานะ">
            <button v-for="t in tabs" :key="t[0]" class="stu-tab" :class="{ 'is-on': t[0] === tab }" type="button" :aria-pressed="String(t[0] === tab)" @click="tab = t[0]"><span>{{ t[1] }}</span><span class="stu-tab__n">{{ counts[t[0]] }}</span></button>
        </div>
        <div class="stu-list" aria-live="polite">
            <state-loading v-if="state === 'loading'" rows="3"></state-loading>
            <state-error v-else-if="state === 'error'" :error="error" @retry="load"></state-error>
            <state-empty v-else-if="!exams.length" icon="clip" title="ยังไม่มีชุดสอบของคุณ" text="เมื่ออาจารย์เปิดสอบในรายวิชาที่คุณลงทะเบียน ชุดสอบจะแสดงที่นี่" href="/student/courses" link-text="ดูรายวิชาของฉัน"></state-empty>
            <state-empty v-else-if="!shown.length" small icon="clip" :title="emptyTitle" :text="filteredOut ? 'ลองเลือกแท็บอื่น หรือล้างตัวกรอง' : ''">
                <button v-if="filteredOut" class="btn btn--secondary btn--sm stu-empty__btn" type="button" @click="clearFilters">ล้างตัวกรอง</button>
            </state-empty>
            <article v-for="x in shown" :key="x.id_exams" class="stu-exam" :class="'stu-exam--' + x._state">
                <div class="stu-exam__body">
                    <div class="stu-exam__top">
                        <span class="stu-pill" :class="'stu-pill--' + x._state">{{ $stu.examLabels[x._state] }}</span>
                        <span v-if="x.kind" class="stu-pill">{{ $stu.kindLabels[x.kind] || x.kind }}</span>
                        <span v-if="x.grant && grantLabels[x.grant.grant_type]" class="stu-pill stu-pill--grant">{{ grantLabels[x.grant.grant_type] }}</span>
                    </div>
                    <h3 class="stu-exam__title">{{ x.title }}</h3>
                    <p class="stu-exam__course">{{ courseText(x) }}{{ x.section_no ? ' · กลุ่ม ' + x.section_no : '' }}</p>
                    <ul class="stu-exam__meta">
                        <li><ui-icon name="calendar" :size="18"></ui-icon><span>{{ $stu.rangeText(x.open_at, x.close_at) }}</span></li>
                        <li><ui-icon name="clip" :size="18"></ui-icon><span>{{ facts(x) }}</span></li>
                    </ul>
                    <div v-if="Number(x.require_exam_code) === 1 || Number(x.require_location_consent) === 1" class="stu-exam__flags">
                        <span v-if="Number(x.require_exam_code) === 1" class="stu-pill stu-pill--flag"><ui-icon name="lock" :size="14"></ui-icon>ใช้รหัสเข้าสอบจากผู้คุมสอบ</span>
                        <span v-if="Number(x.require_location_consent) === 1" class="stu-pill stu-pill--flag">ขอใช้ตำแหน่ง GPS ระหว่างสอบ</span>
                    </div>
                </div>
                <div class="stu-exam__side">
                    <a v-if="x._state === 'in_progress' || x._state === 'open'" class="btn btn--primary" :href="$url('/student/exams?exam=' + encodeURIComponent(x.id_exams))" :aria-label="(x._state === 'in_progress' ? 'ทำข้อสอบต่อ' : 'เข้าสอบ') + ' ' + x.title">{{ x._state === 'in_progress' ? 'ทำข้อสอบต่อ' : 'เข้าสอบ' }}</a>
                    <div v-else-if="x._state === 'upcoming'" class="stu-exam__wait">
                        <span class="stu-exam__wait-label">เปิดให้สอบในอีก</span>
                        <count-down class="cd--soon" :ms="$stu.parseSql(x.open_at) - clock"></count-down>
                    </div>
                    <a v-else-if="x._state === 'done'" class="btn btn--secondary" :href="$url('/student/results')" :aria-label="'ดูผลสอบ ' + x.title">ดูผลสอบ</a>
                    <div v-else class="mu-side">
                        <span class="stu-exam__note">หมดเวลาสอบแล้ว</span>
                        <span v-if="reqFor(x) && reqFor(x).status === 'pending'" class="stu-pill stu-pill--grant">ส่งคำร้องขอสอบซ่อมแล้ว · รอพิจารณา</span>
                        <span v-else-if="reqFor(x) && reqFor(x).status === 'approved'" class="stu-pill stu-pill--grant">อนุมัติสอบซ่อมแล้ว</span>
                        <button v-else-if="Number(x.attempts_used) === 0" class="btn btn--secondary" type="button" :aria-label="'ขอสอบซ่อม ' + x.title" @click="openReq($event.currentTarget, x)">{{ reqFor(x) ? 'ขอสอบซ่อมอีกครั้ง' : 'ขอสอบซ่อม' }}</button>
                    </div>
                </div>
            </article>
        </div>

        <?php /* ---------- คำร้องขอสอบซ่อม ---------- */ ?>
        <section v-if="requests.length" class="card mu-card" aria-labelledby="seReqTitle">
            <h2 id="seReqTitle">คำร้องขอสอบซ่อมของฉัน</h2>
            <ul class="mu-list" aria-live="polite">
                <li v-for="r in requests" :key="r.id_exam_make_up_requests" class="mu-item">
                    <div class="mu-item__head"><span class="stu-pill" :class="reqStatus(r)[1] ? 'stu-pill--' + reqStatus(r)[1] : ''">{{ reqStatus(r)[0] }}</span><b>{{ r.exam_title }}</b></div>
                    <span class="muted">{{ [r.course_code, r.course_name].filter(Boolean).join(' ') }} · ยื่นเมื่อ {{ $stu.dateText(r.created_at) }}</span>
                    <p class="mu-item__reason">{{ r.request_reason }}</p>
                    <p v-if="r.review_note" class="mu-item__note">อาจารย์: {{ r.review_note }}</p>
                    <p v-if="r.status === 'approved'" class="mu-item__note">ชุดสอบซ่อมจะแสดงในแท็บ "สอบได้ตอนนี้" หรือ "กำลังจะเปิด" ตามเวลาที่อาจารย์กำหนด</p>
                    <button v-if="r.status === 'pending'" class="link-btn link-btn--danger" type="button" :aria-label="'ยกเลิกคำร้อง ' + r.exam_title" @click="cancelReq(r)">ยกเลิกคำร้อง</button>
                </li>
            </ul>
        </section>
    </section>

    <?php /* ---------- ขั้นตอนเข้าสอบ ---------- */ ?>
    <aside class="card stu-steps" aria-labelledby="seStepsTitle">
        <h2 id="seStepsTitle">ก่อนเข้าสอบ</h2>
        <ol class="steps">
            <li><b>ตรวจช่วงเวลาสอบ</b><span>เข้าสอบได้เฉพาะช่วงเวลาที่อาจารย์เปิดไว้</span></li>
            <li><b>รับรหัสเข้าสอบ 5 ตัวอักษร</b><span>ชุดสอบที่มีป้าย "ใช้รหัสเข้าสอบ" ต้องใช้รหัสจากผู้คุมสอบ</span></li>
            <li><b>ทำข้อสอบและส่ง</b><span>ระบบบันทึกคำตอบอัตโนมัติ หากหลุดการเชื่อมต่อกลับมาทำต่อได้</span></li>
        </ol>
    </aside>
</div>

<?php /* ---------- ยื่นคำร้องขอสอบซ่อม ---------- */ ?>
<div class="modal" ref="reqModal" role="dialog" aria-modal="true" aria-labelledby="seReqModalTitle">
    <form class="modal__box" novalidate @submit.prevent="saveReq">
        <div class="modal__head">
            <div class="grow">
                <h2 id="seReqModalTitle">ขอสอบซ่อม</h2>
                <p class="muted">{{ req.exam ? req.exam.title + ' · ' + courseText(req.exam) : '' }}</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div v-if="req.error" class="alert alert--danger" role="alert"><b>{{ req.error }}</b></div>
        <div class="field">
            <label class="field__label" for="seReqReason">เหตุผลที่ขาดสอบ<span class="req">*</span></label>
            <textarea class="textarea" id="seReqReason" ref="reason" v-model="req.reason" rows="4" maxlength="1000" placeholder="เช่น ป่วยเข้าโรงพยาบาลวันที่ 30 พ.ย." aria-describedby="seReqReasonError" :aria-invalid="req.reasonError ? 'true' : 'false'"></textarea>
            <span v-if="req.reasonError" class="field__error" id="seReqReasonError">{{ req.reasonError }}</span>
        </div>
        <div class="field">
            <label class="field__label" for="seReqFile">ลิงก์หลักฐาน <span class="muted">(ไม่บังคับ)</span></label>
            <input class="input" id="seReqFile" ref="file" v-model="req.file" type="url" maxlength="255" placeholder="https://… เช่น ใบรับรองแพทย์ใน Google Drive" aria-describedby="seReqFileHint seReqFileError" :aria-invalid="req.fileError ? 'true' : 'false'">
            <span class="field__hint" id="seReqFileHint">แชร์ไฟล์ให้อาจารย์เปิดดูได้ก่อนส่งลิงก์</span>
            <span v-if="req.fileError" class="field__error" id="seReqFileError">{{ req.fileError }}</span>
        </div>
        <p class="muted small">อาจารย์จะพิจารณาและกำหนดวันสอบซ่อมให้ ติดตามผลได้ที่หน้านี้</p>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" :disabled="req.busy" :aria-busy="req.busy ? 'true' : null">ส่งคำร้อง</button>
        </div>
    </form>
</div>
</div>
<?php endif; ?>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
