<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผลสอบ';
$pageTitle   = 'รายงานผลสอบ';
$pageScripts = ['/js/pages/report-charts.js', '/js/pages/exam-report.js', '/js/pages/exam-written.js'];
require dirname(__DIR__) . '/includes/header.php';

$examId = (int)($_GET['report'] ?? 0);
$bloomLevels = ['remember' => 'จำ', 'understand' => 'เข้าใจ', 'apply' => 'นำไปใช้', 'analyze' => 'วิเคราะห์', 'evaluate' => 'ประเมินค่า', 'create' => 'สร้างสรรค์'];
$tabs = [
    'overview' => ['ภาพรวม', 'home'],
    'students' => ['ผลรายคน', 'users'],
    'topics'   => ['ตามบทและระดับ', 'layers'],
    'analysis' => ['วิเคราะห์ข้อสอบ', 'chart'],
    'grade'    => ['ข้อเขียน', 'pencil'],
    'export'   => ['ส่งออกรายงาน', 'upload'],
];
$kpis = [
    ['erStatSent',     'check',    'ส่งคำตอบ',        'erStatSentLabel'],
    ['erStatProgress', 'users',    'กำลังทำอยู่',     ''],
    ['erStatMean',     'chart',    'คะแนนเฉลี่ย',     'erStatMeanLabel'],
    ['erStatRange',    'list',     'สูงสุด / ต่ำสุด', ''],
    ['erStatPass',     'school',   'ผ่านเกณฑ์',       'erStatPassLabel'],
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
                    <p class="home-head__date"><span class="badge" id="erStatus"></span> <span id="erMeta"></span></p>
                </div>
                <div class="qbk-actions">
                    <button class="btn slc-head__btn" type="button" data-goto="export"><?= ui_icon('upload', 18) ?> ส่งออก</button>
                    <a class="btn qbk-ghost" id="erDetail" href="#"><?= ui_icon('eye', 18) ?> รายละเอียดชุดสอบ</a>
                </div>
            </div>
            <ul class="home-kpis" aria-label="สรุปผลสอบ">
                <?php foreach ($kpis as [$id, $icon, $label, $labelId]): ?>
                    <li><div class="qbk-kpi rh-kpi">
                        <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                        <span class="home-kpi__text"><b id="<?= $id ?>">—</b><span<?= $labelId ? ' id="' . $labelId . '"' : '' ?>><?= Security::escape($label) ?></span></span>
                    </div></li>
                <?php endforeach; ?>
            </ul>
        </header>

        <?php /* ---------- แถบแท็บ ติดด้านบน ---------- */ ?>
        <div class="er-dock" id="erDock">
            <div class="cv-tabbar cv-tabbar--line" id="erTabbar">
                <button class="cv-tabbar__nav cv-tabbar__nav--prev" type="button" data-scroll="-1" aria-label="เลื่อนแท็บไปทางซ้าย" tabindex="-1" hidden><?= ui_icon('chev', 18) ?></button>
                <div class="cv-tabs" role="tablist" aria-label="รายงานผลสอบ" id="erTabs">
                    <?php foreach ($tabs as $key => [$label, $icon]): ?>
                        <button type="button" role="tab" id="erTab-<?= $key ?>" aria-controls="erPanel-<?= $key ?>" aria-selected="false" tabindex="-1" data-tab="<?= $key ?>"><?= ui_icon($icon, 18) ?><span><?= Security::escape($label) ?></span></button>
                    <?php endforeach; ?>
                </div>
                <button class="cv-tabbar__nav cv-tabbar__nav--next" type="button" data-scroll="1" aria-label="เลื่อนแท็บไปทางขวา" tabindex="-1" hidden><?= ui_icon('chev', 18) ?></button>
            </div>
        </div>

        <?php /* ---------- ภาพรวม ---------- */ ?>
        <div role="tabpanel" id="erPanel-overview" aria-labelledby="erTab-overview" class="er-panel" hidden>
            <section class="ed-panel" aria-labelledby="erTodoTitle">
                <h2 id="erTodoTitle">ต้องจัดการ</h2>
                <ul class="er-todo" id="erTodo"></ul>
            </section>
            <div class="rh-two">
                <section class="ed-panel" aria-labelledby="erDistTitle">
                    <h2 id="erDistTitle">การกระจายคะแนน</h2>
                    <div id="erDist"></div>
                    <div class="rc-legend"><span><i class="rc-key rc-key--pass"></i> ผ่านเกณฑ์</span><span><i class="rc-key rc-key--low"></i> ต่ำกว่าเกณฑ์</span><span class="muted" id="erDistNote"></span></div>
                </section>
                <section class="ed-panel" aria-labelledby="erPassTitle">
                    <h2 id="erPassTitle">ผ่าน / ไม่ผ่าน</h2>
                    <div class="er-stack" id="erStack" role="img"></div>
                    <ul class="er-stack-legend" id="erStackLegend"></ul>
                    <div class="er-sections" id="erSections"></div>
                    <button class="btn btn--secondary btn--block" type="button" data-goto="students" data-filter="fail">ดูรายชื่อคนไม่ผ่าน</button>
                </section>
            </div>
            <div class="rh-two">
                <section class="ed-panel" aria-labelledby="erChTitle"><div class="rh-panel-head"><h2 id="erChTitle">อัตราตอบถูกรายบท</h2><button class="er-link" type="button" data-goto="topics">ดูตามบทและระดับ ›</button></div><div id="erChBars"></div></section>
                <section class="ed-panel" aria-labelledby="erBlTitle"><div class="rh-panel-head"><h2 id="erBlTitle">อัตราตอบถูกตามระดับ Bloom</h2><button class="er-link" type="button" data-goto="analysis">วิเคราะห์ข้อสอบ ›</button></div><div id="erBlBars"></div></section>
            </div>
        </div>

        <?php /* ---------- ผลรายคน ---------- */ ?>
        <section class="ed-panel ed-panel--flush er-panel" role="tabpanel" id="erPanel-students" aria-labelledby="erTab-students" hidden>
            <div class="ed-panel__head cv-tools">
                <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="erSearch" placeholder="ค้นหานิสิต" autocomplete="off"></label>
                <label class="cv-select"><span>กลุ่ม</span><select class="select" id="erSection"><option value="">ทั้งหมด</option></select></label>
                <span class="grow"></span>
                <label class="cv-select"><span class="sr-only">เรียงลำดับ</span><select class="select" id="erSort"><option value="desc">คะแนน มาก → น้อย</option><option value="asc">คะแนน น้อย → มาก</option><option value="code">รหัสนิสิต</option></select></label>
            </div>
            <div class="qf-chips er-chips" id="erChips" role="group" aria-label="กรองตามผล"></div>
            <div class="table-wrap">
                <table class="table">
                    <thead><tr><th scope="col">นิสิต</th><th scope="col">กลุ่ม</th><th scope="col">ส่งเมื่อ</th><th scope="col" class="center">คะแนน</th><th scope="col">ลำดับ · กลุ่ม</th><th scope="col">ร้อยละ</th><th scope="col">ผล</th></tr></thead>
                    <tbody id="erStudents"></tbody>
                </table>
            </div>
            <p class="qf-hint cv-note" id="erStudentsNote"></p>
        </section>

        <?php /* ---------- ตามบทและระดับ ---------- */ ?>
        <section class="ed-panel ed-panel--flush er-panel" role="tabpanel" id="erPanel-topics" aria-labelledby="erTab-topics" hidden>
            <div class="ed-panel__head">
                <div class="qf-chips" role="radiogroup" aria-label="มุมมอง">
                    <label class="qf-chip"><input type="radio" name="erTopicMode" value="chapter" checked><span>ตามบท</span></label>
                    <label class="qf-chip"><input type="radio" name="erTopicMode" value="bloom"><span>ตามระดับ Bloom</span></label>
                </div>
            </div>
            <div class="er-stats-note" data-stats-note hidden></div>
            <div class="table-wrap"><table class="table"><thead><tr><th scope="col" id="erTopicHead">บท</th><th scope="col" class="center">ข้อสอบ</th><th scope="col">อัตราตอบถูก (เส้นดำ = เกณฑ์)</th><th scope="col" class="center">ร้อยละ</th></tr></thead><tbody id="erTopics"></tbody></table></div>
            <p class="qf-hint cv-note" id="erTopicsNote"></p>
        </section>

        <?php /* ---------- วิเคราะห์ข้อสอบ ---------- */ ?>
        <div role="tabpanel" id="erPanel-analysis" aria-labelledby="erTab-analysis" class="er-panel" hidden>
            <section class="ed-panel er-run">
                <div><b id="erRunTitle">ยังไม่ได้คำนวณสถิติ</b><p class="muted" id="erRunMeta"></p></div>
                <div class="er-run__tools">
                    <label class="sr-only" for="erRun">รอบคำนวณที่แสดง</label>
                    <select class="select" id="erRun" hidden></select>
                    <button class="btn btn--ghost" type="button" id="erSetCurrent" hidden>ใช้เป็นรอบหลัก</button>
                    <button class="btn btn--ghost" type="button" id="erRegrade" title="ใช้เมื่อแก้เฉลยหรือเปลี่ยนฉบับข้อสอบหลังมีคนส่งแล้ว">ตรวจปรนัยใหม่</button>
                    <button class="btn btn--secondary" type="button" id="erCalc">คำนวณสถิติ</button>
                </div>
            </section>
            <div class="er-stats-note" data-stats-note hidden></div>
            <div class="er-kpis">
                <section class="ed-panel"><span class="muted">ความเชื่อมั่น KR-20</span><b id="erKr">—</b><small id="erKrNote"></small></section>
                <section class="ed-panel"><span class="muted">ข้อดี</span><b class="is-good" id="erGood">—</b><small>ใช้ต่อได้</small></section>
                <section class="ed-panel"><span class="muted">ควรปรับ</span><b class="is-warn" id="erAdjust">—</b><small>ง่าย/ยากเกินไป หรือจำแนกต่ำ</small></section>
                <section class="ed-panel"><span class="muted">ต้องตรวจ</span><b class="is-bad" id="erCheck">—</b><small>r ติดลบ · อาจเฉลยผิด</small></section>
            </div>
            <details class="ed-panel er-explain">
                <summary>ค่าเหล่านี้หมายถึงอะไร (อ่าน 30 วินาที)</summary>
                <ul class="iq-rules">
                    <li><b>p (ความยาก)</b> = สัดส่วนคนตอบถูก · 0.20–0.80 เหมาะสม · ต่ำกว่า = ยากเกินไป · สูงกว่า = ง่ายเกินไป</li>
                    <li><b>r (อำนาจจำแนก)</b> = คนเก่งตอบถูกมากกว่าคนอ่อนแค่ไหน · ≥ 0.20 ใช้ได้ · ติดลบ = คนเก่งตอบผิดมากกว่า อาจเฉลยผิด</li>
                    <li><b>KR-20</b> = ความเชื่อมั่นของทั้งชุด · ≥ 0.70 เชื่อถือได้</li>
                </ul>
            </details>
            <section class="ed-panel ed-panel--flush">
                <div class="ed-panel__head"><h2 id="erItemsTitle">รายข้อ</h2><div class="qf-chips" id="erItemChips" role="group" aria-label="กรองผลรายข้อ"></div></div>
                <div class="table-wrap"><table class="table"><thead><tr><th scope="col">ข้อ</th><th scope="col">บท · ระดับ Bloom</th><th scope="col" class="center">p</th><th scope="col" class="center">r</th><th scope="col" class="center">ตอบถูก</th><th scope="col">ผล</th><th scope="col" class="center">จัดการ</th></tr></thead><tbody id="erItems"></tbody></table></div>
            </section>
            <section class="ed-panel ed-panel--flush">
                <div class="ed-panel__head"><h2>อัตราตอบถูก บท × ระดับ Bloom (%) · ช่องสีส้ม = ต่ำกว่าเกณฑ์</h2></div>
                <div class="table-wrap"><table class="table ed-bloom"><thead><tr><th scope="col">บท</th><?php foreach ($bloomLevels as $label): ?><th scope="col" class="center"><?= Security::escape($label) ?></th><?php endforeach; ?></tr></thead><tbody id="erGrid"></tbody></table></div>
            </section>
        </div>

        <?php /* ---------- คะแนนข้อเขียน ---------- */ ?>
        <div role="tabpanel" id="erPanel-grade" aria-labelledby="erTab-grade" class="er-panel wr" hidden>
            <section class="ed-panel">
                <div class="wr-head">
                    <div>
                        <h2>คะแนนข้อเขียน</h2>
                        <p class="muted">คำตอบอัตนัย ตอบสั้น และจับคู่ของชุดสอบนี้ · ตรวจและมอบหมายผู้ตรวจได้ที่เมนูงานตรวจของฉัน</p>
                        <p class="gq-live wr-live"><span class="gq-live__dot" aria-hidden="true"></span><span id="wrUpdated">กำลังโหลด…</span></p>
                    </div>
                    <div class="wr-head__actions">
                        <a class="btn btn--secondary" id="wrManage" href="#"><?= ui_icon('users', 18) ?> จัดการผู้ตรวจ</a>
                        <a class="btn btn--primary" id="wrWord" href="#"><?= ui_icon('upload', 18) ?> ดาวน์โหลดคำตอบ (Word)</a>
                    </div>
                </div>
                <div class="alert alert--danger" id="wrError" role="alert" hidden><b></b></div>
                <div class="ed-stats wr-stats">
                    <div><b id="wrStatAll">—</b><span>คำตอบข้อเขียน</span></div>
                    <div><b id="wrStatDone">—</b><span>ตรวจแล้ว</span></div>
                    <div><b id="wrStatWait">—</b><span>รอตรวจ</span></div>
                    <div><b id="wrStatMean">—</b><span>คะแนนเฉลี่ย (ที่ตรวจแล้ว)</span></div>
                </div>
            </section>
            <div id="wrEmpty"></div>
            <div id="wrBody" hidden>
                <section class="ed-panel" aria-labelledby="wrQsHead">
                    <h3 id="wrQsHead">แยกตามข้อ</h3>
                    <div class="table-wrap">
                        <table class="table qb-table wr-table">
                            <thead><tr><th scope="col">ข้อ</th><th scope="col">ประเภท</th><th scope="col" class="num">คะแนนเต็ม</th><th scope="col">ตรวจแล้ว</th><th scope="col" class="num">เฉลี่ย</th><th scope="col" class="num">ต่ำสุด – สูงสุด</th></tr></thead>
                            <tbody id="wrQs"></tbody>
                        </table>
                    </div>
                </section>
                <section class="ed-panel" aria-labelledby="wrGradersHead">
                    <h3 id="wrGradersHead">ความคืบหน้าแยกตามผู้ตรวจ</h3>
                    <div class="table-wrap">
                        <table class="table qb-table wr-table">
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
                        <table class="table qb-table wr-table">
                            <thead><tr><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ – สกุล</th><th scope="col" class="num">คะแนนข้อเขียน</th><th scope="col">สถานะ</th></tr></thead>
                            <tbody id="wrStudents"></tbody>
                        </table>
                    </div>
                </section>
            </div>
        </div>

        <?php /* ---------- ส่งออก ---------- */ ?>
        <div role="tabpanel" id="erPanel-export" aria-labelledby="erTab-export" class="er-panel er-export<?= Security::hasPermission('system.settings') ? '' : ' er-export--solo' ?>" hidden>
            <section class="ed-panel">
                <h2>สร้างไฟล์รายงาน</h2>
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
                <a class="btn btn--primary btn--lg btn--block" id="erDownload" href="#"><?= ui_icon('upload', 20) ?> <span id="erDownloadLabel">สร้างไฟล์ Excel</span></a>
                <p class="qf-hint">ทุกการส่งออกถูกบันทึกในบันทึกการใช้งาน</p>
            </section>
            <?php if (Security::hasPermission('system.settings')): ?>
            <section class="ed-panel">
                <h2>ไฟล์ที่ส่งออกล่าสุด</h2>
                <ul class="er-history" id="erHistory"></ul>
            </section>
            <?php endif; ?>
        </div>
    </div>
</div>
<?php /* ---------- ตั้งค่าการคำนวณสถิติ ---------- */ ?>
<div class="modal" id="erCalcModal" role="dialog" aria-modal="true" aria-labelledby="erCalcTitle">
    <form class="modal__box modal__box--md" id="erCalcForm" novalidate>
        <div class="modal__head">
            <h2 id="erCalcTitle">คำนวณสถิติข้อสอบ (P, R, KR-20)</h2>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <fieldset class="field">
            <legend class="field__label">นับครั้งไหนของนิสิตแต่ละคน</legend>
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
        <div class="er-calc__makeup">
            <b>ผลสอบซ่อม</b>
            <p>ระบบนำผลสอบซ่อมมาคำนวณร่วมกับผลรอบแรกเสมอ ยกเว้นเลือก "ครั้งแรก"</p>
            <p class="er-calc__wait">ปรับคะแนนสอบซ่อม (เช่น ให้ครึ่งหนึ่ง หรือไม่เกินเกณฑ์ผ่าน) · รอข้อมูลจากระบบ</p>
        </div>
        <p class="field__error" id="erCalcError" role="alert" hidden></p>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="erCalcGo">คำนวณ</button>
        </div>
    </form>
</div>

<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
