<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ผลสอบและรายงาน';
$pageTitle   = 'รายงานผลสอบ';
$pageScripts = ['/js/pages/report-charts.js', '/js/pages/exam-report.js', '/js/pages/exam-grading.js'];
require dirname(__DIR__) . '/includes/header.php';

$examId = (int)($_GET['report'] ?? 0);
$bloomLevels = ['remember' => 'จำ', 'understand' => 'เข้าใจ', 'apply' => 'นำไปใช้', 'analyze' => 'วิเคราะห์', 'evaluate' => 'ประเมินค่า', 'create' => 'สร้างสรรค์'];
$tabs = [
    'overview' => ['ภาพรวม', 'home'],
    'students' => ['ผลรายคน', 'users'],
    'topics'   => ['ตามบทและระดับ', 'layers'],
    'analysis' => ['วิเคราะห์ข้อสอบ', 'chart'],
    'grade'    => ['ตรวจข้อเขียน', 'pencil'],
    'export'   => ['ส่งออกรายงาน', 'upload'],
];
?>
<div class="cv er" id="examReport" data-exam="<?= $examId ?>" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>" data-bloom='<?= Security::escape(json_encode($bloomLevels, JSON_UNESCAPED_UNICODE)) ?>'>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/exams?view=results">← ผลสอบและรายงาน</a> › <span id="erCrumb">รายงานผลสอบ</span></nav>
    <div class="alert alert--danger" id="erError" role="alert" hidden><b></b></div>

    <div id="erBody" hidden>
        <?php /* ---------- หัวรายงาน ---------- */ ?>
        <section class="ed-panel cv-hero">
            <div class="ed-hero__top">
                <div class="ed-hero__text">
                    <h1><span id="erTitle"></span> <span class="badge" id="erStatus"></span></h1>
                    <p id="erMeta"></p>
                </div>
                <div class="ed-hero__actions">
                    <a class="btn btn--secondary" id="erDetail" href="#"><?= ui_icon('eye', 18) ?> รายละเอียดชุดสอบ</a>
                    <button class="btn btn--primary" type="button" data-goto="export"><?= ui_icon('upload', 18) ?> ส่งออก</button>
                </div>
            </div>
            <div class="ed-stats er-stats">
                <div><b id="erStatSent">—</b><span id="erStatSentLabel">ส่งคำตอบ</span></div>
                <div><b id="erStatProgress">—</b><span>กำลังทำอยู่</span></div>
                <div><b id="erStatMean">—</b><span id="erStatMeanLabel">คะแนนเฉลี่ย</span></div>
                <div><b id="erStatRange">—</b><span>สูงสุด / ต่ำสุด</span></div>
                <div><b id="erStatPass">—</b><span id="erStatPassLabel">ผ่านเกณฑ์</span></div>
            </div>
            <div class="cv-tabbar" id="erTabbar">
                <button class="cv-tabbar__nav cv-tabbar__nav--prev" type="button" data-scroll="-1" aria-label="เลื่อนแท็บไปทางซ้าย" tabindex="-1" hidden><?= ui_icon('chev', 18) ?></button>
                <div class="cv-tabs" role="tablist" aria-label="รายงานผลสอบ" id="erTabs">
                    <?php foreach ($tabs as $key => [$label, $icon]): ?>
                        <button type="button" role="tab" id="erTab-<?= $key ?>" aria-controls="erPanel-<?= $key ?>" aria-selected="false" tabindex="-1" data-tab="<?= $key ?>"><?= ui_icon($icon, 18) ?><span><?= Security::escape($label) ?></span></button>
                    <?php endforeach; ?>
                </div>
                <button class="cv-tabbar__nav cv-tabbar__nav--next" type="button" data-scroll="1" aria-label="เลื่อนแท็บไปทางขวา" tabindex="-1" hidden><?= ui_icon('chev', 18) ?></button>
            </div>
        </section>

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
                <section class="ed-panel" aria-labelledby="erChTitle"><div class="rh-panel-head"><h2 id="erChTitle">คะแนนเฉลี่ยรายบท</h2><button class="er-link" type="button" data-goto="topics">ดูตามบทและระดับ ›</button></div><div id="erChBars"></div></section>
                <section class="ed-panel" aria-labelledby="erBlTitle"><div class="rh-panel-head"><h2 id="erBlTitle">คะแนนเฉลี่ยตามระดับ Bloom</h2><button class="er-link" type="button" data-goto="analysis">วิเคราะห์ข้อสอบ ›</button></div><div id="erBlBars"></div></section>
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
            <div class="table-wrap"><table class="table"><thead><tr><th scope="col" id="erTopicHead">บท</th><th scope="col" class="center">ข้อสอบ</th><th scope="col">คะแนนเฉลี่ย (เส้นดำ = เกณฑ์)</th><th scope="col" class="center">ร้อยละ</th></tr></thead><tbody id="erTopics"></tbody></table></div>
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
                <div class="ed-panel__head"><h2>คะแนนเฉลี่ย บท × ระดับ Bloom (%) · ช่องสีส้ม = ต่ำกว่าเกณฑ์</h2></div>
                <div class="table-wrap"><table class="table ed-bloom"><thead><tr><th scope="col">บท</th><?php foreach ($bloomLevels as $label): ?><th scope="col" class="center"><?= Security::escape($label) ?></th><?php endforeach; ?></tr></thead><tbody id="erGrid"></tbody></table></div>
            </section>
        </div>

        <?php /* ---------- ตรวจข้อเขียน ---------- */ ?>
        <div role="tabpanel" id="erPanel-grade" aria-labelledby="erTab-grade" class="er-panel" hidden>
            <div class="gr">
                <aside class="ed-panel gr-side" aria-label="ข้อเขียนในชุดนี้">
                    <h2>ข้อเขียนในชุดนี้</h2>
                    <div class="gr-qs" id="grQs"></div>
                    <label class="qf-check"><input type="checkbox" id="grMine"> <span>เฉพาะงานที่มอบหมายให้ฉัน</span></label>
                    <div class="gr-graders">
                        <b>ผู้ตรวจข้อนี้</b>
                        <ul id="grGraders"></ul>
                    </div>
                    <div class="gr-offline">
                        <b>ตรวจนอกระบบ</b>
                        <a class="btn btn--secondary btn--sm btn--block" id="grWord" href="#">ดาวน์โหลดคำตอบทั้งหมด (Word)</a>
                    </div>
                </aside>
                <div class="gr-main">
                    <div class="alert alert--danger" id="grError" role="alert" hidden><b></b></div>
                    <div id="grEmpty"></div>
                    <div id="grWork" hidden>
                        <section class="ed-panel" aria-labelledby="grQHead">
                            <span class="muted" id="grQHead"></span>
                            <p class="gr-stem" id="grStem"></p>
                        </section>
                        <section class="ed-panel" aria-label="สถานะคำตอบ">
                            <div class="gr-grid" id="grGrid"></div>
                            <div class="gr-legend"><span><i class="gr-dot gr-dot--done"></i> ตรวจแล้ว</span><span><i class="gr-dot gr-dot--busy"></i> คนอื่นกำลังตรวจ</span><span><i class="gr-dot gr-dot--wait"></i> รอตรวจ</span></div>
                        </section>
                        <section class="ed-panel" aria-labelledby="grCur">
                            <div class="gr-ans-head"><b id="grCur"></b><span class="muted" id="grWho"></span><button class="btn btn--ghost btn--sm" type="button" id="grReassign">เปลี่ยนผู้ตรวจ</button></div>
                            <div class="gr-answer" id="grAnswer"></div>
                        </section>
                        <form class="ed-panel gr-score" id="grForm" novalidate>
                            <div class="gr-score__head"><h2>ให้คะแนนตามเกณฑ์</h2><b id="grSum"></b></div>
                            <div class="gr-crit" id="grCrit"></div>
                            <button class="er-link" type="button" id="grAddCrit">+ เพิ่มเกณฑ์</button>
                            <div class="field"><label class="field__label" for="grComment">ความเห็นถึงนิสิต <span class="muted">(ไม่บังคับ)</span></label><textarea class="textarea" id="grComment" rows="3"></textarea></div>
                            <div class="field" id="grReasonBox" hidden><label class="field__label" for="grReason">เหตุผลที่แก้คะแนน <span class="req">*</span></label><input class="input" id="grReason" maxlength="255" aria-describedby="grReasonError"><small class="field__error" id="grReasonError" hidden></small></div>
                            <div class="gr-actions"><button class="btn btn--secondary" type="button" id="grPrev">‹ ก่อนหน้า</button><button class="btn btn--primary" type="submit" id="grSave">บันทึก แล้วไปคำตอบถัดไป ›</button></div>
                            <p class="qf-hint">กดบันทึกแล้วคะแนนเข้าระบบทันที · แก้ได้ภายหลัง ระบบเก็บประวัติคะแนนเดิมไว้</p>
                            <details class="er-explain" id="grHistBox" hidden><summary>ประวัติคะแนนของคำตอบนี้</summary><ul class="er-history" id="grHist"></ul></details>
                        </form>
                    </div>
                </div>
            </div>
        </div>

        <div class="modal" id="grModal" role="dialog" aria-modal="true" aria-labelledby="grModalTitle">
            <form class="modal__box" id="grModalForm" novalidate>
                <div class="modal__head"><div class="grow"><h2 id="grModalTitle">เปลี่ยนผู้ตรวจ</h2><p class="muted">คำตอบนี้จะย้ายไปให้ผู้ตรวจที่เลือก · ผู้ตรวจเดิมจะไม่เห็นงานนี้อีก</p></div><button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button></div>
                                    <div class="alert alert--danger" id="grModalError" role="alert" hidden><b></b></div>
                    <div class="field"><label class="field__label" for="grGrader">ผู้ตรวจ</label><select class="select" id="grGrader"></select></div>
                <div class="modal__foot"><button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button><button class="btn btn--primary" type="submit">มอบหมาย</button></div>
            </form>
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
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
