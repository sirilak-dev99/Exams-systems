<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผลสอบ';
$pageTitle   = 'รายงานผลสอบ';
$pageScripts = ['/js/pages/report-charts.js', '/js/pages/exam-report.js', '/js/pages/exam-written.js'];
require dirname(__DIR__) . '/includes/header.php';

$examId = (int)($_GET['report'] ?? 0);
$bloomLevels = ['remember' => 'จำ', 'understand' => 'เข้าใจ', 'apply' => 'นำไปใช้', 'analyze' => 'วิเคราะห์', 'evaluate' => 'ประเมินค่า', 'create' => 'สร้างสรรค์'];
$tabs = [
    'students' => ['ผลสอบ', 'users'],
    'analysis' => ['วิเคราะห์ข้อสอบ', 'chart'],
    'grade'    => ['ข้อเขียน', 'pencil'],
];
$kpis = [
    ['erStatSent',  'ส่งคำตอบ',        'erStatSentLabel'],
    ['erStatMean',  'คะแนนเฉลี่ย',     'erStatMeanLabel'],
    ['erStatRange', 'สูงสุด / ต่ำสุด', ''],
    ['erStatPass',  'ผ่านเกณฑ์',       'erStatPassLabel'],
];
$explain = [
    ['p', 'ความยาก', 'มีคนตอบถูกมากแค่ไหน ยิ่งสูงยิ่งง่าย', [['สูงกว่า 0.80', 'ง่ายเกินไป', 'draft'], ['0.20 – 0.80', 'เหมาะสม', 'published'], ['ต่ำกว่า 0.20', 'ยากเกินไป', 'draft']]],
    ['r', 'อำนาจจำแนก', 'ข้อสอบแยกคนเก่งกับคนอ่อนได้ดีแค่ไหน', [['0.30 ขึ้นไป', 'ดี', 'published'], ['0.20 – 0.29', 'พอใช้', 'published'], ['0 – 0.19', 'ต่ำ', 'draft'], ['ติดลบ', 'อาจเฉลยผิด', 'closed']]],
    ['KR-20', 'ความเชื่อมั่น', 'คะแนนของข้อสอบทั้งชุดเชื่อถือได้แค่ไหน', [['0.70 ขึ้นไป', 'เชื่อถือได้', 'published'], ['ต่ำกว่า 0.70', 'ควรปรับปรุง', 'draft']]],
];
$verdicts = [
    ['ดี', 'published', 'ใช้ต่อได้'],
    ['ควรปรับ', 'draft', 'ง่ายหรือยากเกินไป หรือจำแนกต่ำ'],
    ['ต้องตรวจ', 'closed', 'r ติดลบ ควรตรวจเฉลย'],
    ['ข้อมูลน้อย', 'archived', 'ผู้สอบไม่ถึง 4 คน ดูได้เฉพาะค่า p'],
];
?>
<div class="cv er" id="examReport" data-exam="<?= $examId ?>" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>" data-bloom='<?= Security::escape(json_encode($bloomLevels, JSON_UNESCAPED_UNICODE)) ?>'>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/exams?view=results">← ผลสอบ</a> › <span id="erCrumb">รายงานผลสอบ</span></nav>
    <div class="alert alert--danger" id="erError" role="alert" hidden><b></b></div>

    <div id="erBody" hidden>
        <?php /* ---------- หัวรายงาน ---------- */ ?>
        <header class="home-head cv-hero ed-banner er-banner">
            <div class="cv-hero__top">
                <div class="home-head__text">
                    <h1 id="erTitle"></h1>
                    <p class="home-head__date"><span class="badge" id="erStatus"></span> <span id="erMeta"></span> <a class="er-detail" id="erDetail" href="#">รายละเอียดชุดสอบ ›</a></p>
                </div>
                <div class="qbk-actions">
                    <button class="btn slc-head__btn" type="button" id="erExportOpen"><?= ui_icon('upload', 18) ?> ส่งออกรายงาน</button>
                </div>
            </div>
        </header>

        <?php /* ---------- แถบแท็บ ---------- */ ?>
        <div class="er-dock">
            <div class="cv-tabbar cv-tabbar--line" id="erTabbar">
                <button class="cv-tabbar__nav cv-tabbar__nav--prev" type="button" data-scroll="-1" aria-label="เลื่อนแท็บไปทางซ้าย" tabindex="-1" hidden><?= ui_icon('chev', 18) ?></button>
                <div class="cv-tabs" role="tablist" aria-label="รายงานผลสอบ" id="erTabs">
                    <?php foreach ($tabs as $key => [$label, $icon]): ?>
                        <button type="button" role="tab" id="erTab-<?= $key ?>" aria-controls="erPanel-<?= $key ?>" aria-selected="false" tabindex="-1" data-tab="<?= $key ?>"<?= $key === 'grade' ? ' hidden' : '' ?>><?= ui_icon($icon, 18) ?><span><?= Security::escape($label) ?></span></button>
                    <?php endforeach; ?>
                </div>
                <button class="cv-tabbar__nav cv-tabbar__nav--next" type="button" data-scroll="1" aria-label="เลื่อนแท็บไปทางขวา" tabindex="-1" hidden><?= ui_icon('chev', 18) ?></button>
            </div>
        </div>

        <div class="er-panels">
        <?php /* ---------- ผลสอบ ---------- */ ?>
        <div class="er-panel" role="tabpanel" id="erPanel-students" aria-labelledby="erTab-students" hidden>
            <div class="ed-panel er-strip">
                <?php foreach ($kpis as [$id, $label, $labelId]): ?>
                    <div><span><?= Security::escape($label) ?></span><b id="<?= $id ?>">—</b><small<?= $labelId ? ' id="' . $labelId . '"' : '' ?>></small></div>
                <?php endforeach; ?>
            </div>
            <ul class="er-notes" id="erTodo" aria-label="เรื่องที่ต้องจัดการ"></ul>
            <section class="ed-panel ed-panel--flush" aria-label="รายชื่อนิสิต">
            <div class="ed-panel__head cv-tools">
                <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="erSearch" placeholder="ค้นหานิสิต" autocomplete="off"></label>
                <label class="cv-select"><span>กลุ่ม</span><select class="select" id="erSection"><option value="">ทั้งหมด</option></select></label>
                <span class="grow"></span>
                <label class="cv-select"><span class="sr-only">เรียงลำดับ</span><select class="select" id="erSort"><option value="desc">คะแนน มาก → น้อย</option><option value="asc">คะแนน น้อย → มาก</option><option value="code">รหัสนิสิต</option></select></label>
            </div>
            <div class="qf-chips er-chips" id="erChips" role="group" aria-label="กรองตามผล"></div>
            <div class="table-wrap">
                <table class="table">
                    <thead><tr><th scope="col">นิสิต</th><th scope="col">กลุ่ม</th><th scope="col">ส่งเมื่อ</th><th scope="col" class="center">คะแนน</th><th scope="col">ลำดับ</th><th scope="col">ร้อยละ</th><th scope="col">ผล</th></tr></thead>
                    <tbody id="erStudents"></tbody>
                </table>
            </div>
            <p class="qf-hint cv-note" id="erStudentsNote"></p>
            </section>
            <section class="ed-panel" aria-labelledby="erDistTitle">
                <div class="er-dist__head">
                    <h2 id="erDistTitle">การกระจายคะแนน</h2>
                    <div class="rc-legend"><span><i class="rc-key rc-key--pass"></i> ผ่านเกณฑ์</span><span><i class="rc-key rc-key--low"></i> ต่ำกว่าเกณฑ์</span></div>
                </div>
                <div class="er-dist" id="erDist"></div>
                <p class="er-dist__note" id="erDistNote"></p>
                <div class="er-sections" id="erSections"></div>
            </section>
        </div>


        <?php /* ---------- วิเคราะห์ข้อสอบ ---------- */ ?>
        <div role="tabpanel" id="erPanel-analysis" aria-labelledby="erTab-analysis" class="er-panel" hidden>
            <div class="er-stats-note" data-stats-note hidden></div>
            <div class="ed-panel er-strip er-strip--three">
                <div><span>ความยาก (p) เฉลี่ย</span><b id="erP">—</b><small id="erPNote"></small></div>
                <div><span>อำนาจจำแนก (r) เฉลี่ย</span><b id="erR">—</b><small id="erRNote"></small></div>
                <div><span>ความเชื่อมั่น KR-20</span><b id="erKr">—</b><small id="erKrNote"></small></div>
                <div class="er-basis">
                    <p id="erRunTitle"></p>
                    <button class="btn btn--ghost btn--sm" type="button" id="erSetCurrent" hidden>ใช้ผลนี้เป็นหลัก</button>
                    <button class="btn btn--secondary btn--sm" type="button" id="erCalc">ปรับการคำนวณ</button>
                </div>
            </div>
            <section class="ed-panel ed-panel--flush">
                <div class="ed-panel__head"><h2 id="erItemsTitle">รายข้อ</h2><div class="qf-chips" id="erItemChips" role="group" aria-label="กรองผลรายข้อ"></div></div>
                <div class="table-wrap"><table class="table er-cards"><thead><tr><th scope="col">ข้อ</th><th scope="col">บท · ระดับ Bloom</th><th scope="col" class="center">ความยาก (p)</th><th scope="col" class="center">จำแนก (r)</th><th scope="col">ผล</th><th scope="col"><span class="sr-only">จัดการ</span></th></tr></thead><tbody id="erItems"></tbody></table></div>
            </section>
            <section class="ed-panel ed-panel--flush">
            <div class="ed-panel__head"><h2>ผลตามบทและ Bloom</h2>
                <div class="qf-chips" role="radiogroup" aria-label="มุมมอง">
                    <label class="qf-chip"><input type="radio" name="erTopicMode" value="chapter" checked><span>ตามบท</span></label>
                    <label class="qf-chip"><input type="radio" name="erTopicMode" value="bloom"><span>ตามระดับ Bloom</span></label>
                </div>
            </div>
            <div class="table-wrap"><table class="table er-cards er-topics"><thead><tr><th scope="col" id="erTopicHead">บท</th><th scope="col">อัตราตอบถูก</th><th scope="col" class="er-topics__num">ร้อยละ</th><th scope="col">ผล</th></tr></thead><tbody id="erTopics"></tbody></table></div>
            <p class="qf-hint cv-note" id="erTopicsNote"></p>
            </section>
            <section class="ed-panel ed-panel--flush">
                <div class="ed-panel__head er-mx__head">
                    <div><h2>บท × ระดับ Bloom</h2><p class="muted">แต่ละช่องคือร้อยละที่นิสิตตอบถูกในบทและระดับนั้น</p></div>
                    <div class="rc-legend" id="erGridLegend"><span><i class="er-mx__key"></i> ถึงเกณฑ์</span><span><i class="er-mx__key er-mx__key--low"></i> ต่ำกว่าเกณฑ์</span><span><i class="er-mx__key er-mx__key--none"></i> ไม่มีข้อสอบ</span></div>
                </div>
                <div class="table-wrap"><table class="table er-mx"><thead><tr id="erGridHead"></tr></thead><tbody id="erGrid"></tbody></table></div>
                <p class="qf-hint cv-note" id="erGridNote" hidden></p>
            </section>
            <details class="ed-panel er-explain">
                <summary><span>p, r, KR-20 หมายถึงอะไร</span><?= ui_icon('chev', 18) ?></summary>
                <div class="er-explain__grid">
                    <?php foreach ($explain as [$name, $title, $text, $levels]): ?>
                        <section class="er-explain__card">
                            <h3><b><?= Security::escape($name) ?></b> <?= Security::escape($title) ?></h3>
                            <p><?= Security::escape($text) ?></p>
                            <ul>
                                <?php foreach ($levels as [$range, $label, $tone]): ?>
                                    <li><span><?= Security::escape($range) ?></span><span class="badge ex-status--<?= $tone ?>"><?= Security::escape($label) ?></span></li>
                                <?php endforeach; ?>
                            </ul>
                        </section>
                    <?php endforeach; ?>
                </div>
                <h3 class="er-explain__sub">ป้ายผลรายข้อ</h3>
                <ul class="er-explain__tags">
                    <?php foreach ($verdicts as [$label, $tone, $text]): ?>
                        <li><span class="badge ex-status--<?= $tone ?>"><?= Security::escape($label) ?></span><span><?= Security::escape($text) ?></span></li>
                    <?php endforeach; ?>
                </ul>
                <p class="qf-hint">ค่า r คิดไว้ 2 วิธี คือเทียบกลุ่มคะแนนสูงกับกลุ่มคะแนนต่ำ และ Point-biserial</p>
            </details>
        </div>

        <?php /* ---------- คะแนนข้อเขียน ---------- */ ?>
        <div role="tabpanel" id="erPanel-grade" aria-labelledby="erTab-grade" class="er-panel wr" hidden>
            <section class="ed-panel">
                <div class="wr-head">
                    <div>
                        <h2>คะแนนข้อเขียน</h2>
                        <p class="muted">อัตนัย ตอบสั้น และจับคู่ · ดาวน์โหลดคำตอบเป็น Word ได้ที่ปุ่มส่งออกรายงาน</p>
                        <p class="gq-live wr-live"><span class="gq-live__dot" aria-hidden="true"></span><span id="wrUpdated">กำลังโหลด…</span></p>
                    </div>
                    <div class="wr-head__actions">
                        <a class="btn btn--secondary" id="wrManage" href="#"><?= ui_icon('users', 18) ?> จัดการผู้ตรวจ</a>
                        <a class="btn btn--primary" id="wrGo" href="#"><?= ui_icon('pencil', 18) ?> ไปตรวจข้อเขียน</a>
                    </div>
                </div>
                <div class="alert alert--danger" id="wrError" role="alert" hidden><b></b></div>
                <div class="er-strip wr-stats">
                    <div><span>คำตอบข้อเขียน</span><b id="wrStatAll">—</b></div>
                    <div><span>ตรวจแล้ว</span><b id="wrStatDone">—</b></div>
                    <div><span>รอตรวจ</span><b id="wrStatWait">—</b></div>
                    <div><span>คะแนนเฉลี่ย (ที่ตรวจแล้ว)</span><b id="wrStatMean">—</b></div>
                </div>
            </section>
            <div id="wrEmpty"></div>
            <div id="wrBody" hidden>
                <section class="ed-panel" aria-labelledby="wrQsHead">
                    <h3 id="wrQsHead">แยกตามข้อ</h3>
                    <div class="table-wrap">
                        <table class="table qb-table wr-table er-cards">
                            <thead><tr><th scope="col">ข้อ</th><th scope="col">ประเภท</th><th scope="col" class="num">คะแนนเต็ม</th><th scope="col">ตรวจแล้ว</th><th scope="col" class="num">เฉลี่ย</th><th scope="col" class="num">ต่ำสุด – สูงสุด</th></tr></thead>
                            <tbody id="wrQs"></tbody>
                        </table>
                    </div>
                </section>
                <section class="ed-panel" aria-labelledby="wrGradersHead">
                    <h3 id="wrGradersHead">ความคืบหน้าแยกตามผู้ตรวจ</h3>
                    <div class="table-wrap">
                        <table class="table qb-table wr-table er-cards">
                            <thead><tr><th scope="col">ผู้ตรวจ</th><th scope="col" class="num">ได้รับมอบหมาย</th><th scope="col" class="num">ตรวจแล้ว</th><th scope="col" class="num">ค้าง</th><th scope="col">ความคืบหน้า</th></tr></thead>
                            <tbody id="wrGraders"></tbody>
                        </table>
                    </div>
                </section>
                <section class="ed-panel" aria-labelledby="wrStuHead">
                    <div class="wr-head">
                        <h3 id="wrStuHead">แยกตามนิสิต</h3>
                        <label class="qb-search wr-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="wrSearch" placeholder="ค้นหารหัสหรือชื่อนิสิต" autocomplete="off"></label>
                    </div>
                    <div class="table-wrap">
                        <table class="table qb-table wr-table er-cards">
                            <thead><tr><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ – สกุล</th><th scope="col" class="num">คะแนนข้อเขียน</th><th scope="col">สถานะ</th></tr></thead>
                            <tbody id="wrStudents"></tbody>
                        </table>
                    </div>
                </section>
            </div>
        </div>

        </div>
    </div>
</div>
<?php /* ---------- ส่งออกรายงาน ---------- */ ?>
<div class="modal" id="erExportModal" role="dialog" aria-modal="true" aria-labelledby="erExportTitle">
    <div class="modal__box modal__box--md">
        <div class="modal__head">
            <h2 id="erExportTitle">ส่งออกรายงาน</h2>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <fieldset class="eb-field"><legend class="field__label">1. เลือกรายงาน</legend>
            <div class="qf-types er-types">
                <label class="qf-type"><input type="radio" name="erKind" value="scores" checked><span><b>ผลสอบรายบุคคล</b><small>คะแนนรวม ผ่าน/ไม่ผ่าน และสถานะการสอบ</small></span></label>
                <label class="qf-type"><input type="radio" name="erKind" value="essay"><span><b>คำตอบข้อเขียน</b><small>คำตอบอัตนัยของนิสิตทุกคน (Word)</small></span></label>
            </div>
        </fieldset>
        <div class="field"><label class="field__label" for="erExSection">2. กลุ่มเรียน</label><select class="select" id="erExSection"><option value="">ทุกกลุ่ม</option></select></div>
        <fieldset class="eb-field" id="erFormatBox"><legend class="field__label">3. รูปแบบไฟล์</legend>
            <div class="qf-chips">
                <label class="qf-chip"><input type="radio" name="erFormat" value="excel" checked><span>Excel</span></label>
                <label class="qf-chip"><input type="radio" name="erFormat" value="csv"><span>CSV</span></label>
            </div>
        </fieldset>
        <?php if (Security::hasPermission('system.settings')): ?>
        <div class="field">
            <b class="field__label">ไฟล์ที่ส่งออกล่าสุด</b>
            <ul class="er-history" id="erHistory"></ul>
        </div>
        <?php endif; ?>
        <p class="qf-hint">ทุกการส่งออกถูกบันทึกในบันทึกการใช้งาน</p>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <a class="btn btn--primary" id="erDownload" href="#"><?= ui_icon('upload', 18) ?> <span id="erDownloadLabel">ดาวน์โหลด Excel</span></a>
        </div>
    </div>
</div>

<?php /* ---------- ตั้งค่าการคำนวณสถิติ ---------- */ ?>
<div class="modal" id="erCalcModal" role="dialog" aria-modal="true" aria-labelledby="erCalcTitle">
    <form class="modal__box modal__box--md" id="erCalcForm" novalidate>
        <div class="modal__head">
            <h2 id="erCalcTitle">ปรับการคำนวณ</h2>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <fieldset class="field">
            <legend class="field__label">ถ้าสอบหลายครั้ง ใช้คะแนนครั้งไหน</legend>
            <div class="choice-cards er-calc__modes">
                <label class="choice-card"><input type="radio" name="erMode" value="latest" checked><span><b>ครั้งล่าสุด</b><small>นิสิตที่สอบซ่อม ใช้ผลสอบซ่อม</small></span></label>
                <label class="choice-card"><input type="radio" name="erMode" value="first"><span><b>ครั้งแรก</b><small>ไม่นับผลสอบซ่อม ใช้ผลรอบแรกของทุกคน</small></span></label>
                <label class="choice-card"><input type="radio" name="erMode" value="highest_score"><span><b>ครั้งที่คะแนนสูงสุด</b><small>เลือกครั้งที่ดีที่สุดของแต่ละคน</small></span></label>
                <label class="choice-card"><input type="radio" name="erMode" value="all"><span><b>ทุกครั้งที่สอบ</b><small>นับรอบแรกและรอบสอบซ่อมรวมกัน</small></span></label>
            </div>
        </fieldset>
        <div class="field">
            <label class="field__label" for="erCalcSection">กลุ่มเรียน</label>
            <select class="select" id="erCalcSection"><option value="">ทุกกลุ่มรวมกัน</option></select>
        </div>
        <p class="qf-hint">ปรับคะแนนสอบซ่อม (เช่น ให้ครึ่งหนึ่ง หรือไม่เกินเกณฑ์ผ่าน) · รอข้อมูลจากระบบ</p>
        <div class="er-calc__other">
            <div id="erRunBox">
                <label for="erRun"><b>ดูผลที่เคยคำนวณ</b></label>
                <select class="select" id="erRun"></select>
            </div>
            <div>
                <span><b>แก้เฉลยหลังมีคนส่งแล้ว?</b><small>ตรวจข้อปรนัยของทุกคนใหม่ตามเฉลยปัจจุบัน</small></span>
                <button class="btn btn--secondary btn--sm" type="button" id="erRegrade">ให้ตรวจใหม่</button>
            </div>
        </div>
        <p class="field__error" id="erCalcError" role="alert" hidden></p>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="erCalcGo">คำนวณใหม่</button>
        </div>
    </form>
</div>

<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
