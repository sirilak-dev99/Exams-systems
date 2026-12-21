<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คลังข้อสอบ';
$pageTitle   = 'ข้อสอบ';
$pageScripts = ['/js/question-version.js', '/js/pages/question-view.js'];
require dirname(__DIR__) . '/includes/header.php';

$questionId = (int)($_GET['view'] ?? 0);
?>
<div class="qv" id="questionView" data-question="<?= $questionId ?>">
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/questions">← คลังข้อสอบ</a> › <span id="qvCrumb">ข้อสอบ</span></nav>
    <div class="alert alert--danger" id="qvError" role="alert" hidden><b></b></div>

    <div id="qvBody" hidden>
        <?php /* ---------- หัวข้อสอบ ---------- */ ?>
        <section class="ed-panel">
            <div class="ed-hero__top">
                <div class="ed-hero__text">
                    <h1><span id="qvTitle"></span> <span class="badge" id="qvStatus"></span></h1>
                    <p id="qvMeta"></p>
                </div>
                <div class="ed-hero__actions">
                    <a class="btn btn--secondary" id="qvEdit" href="#"><?= ui_icon('pencil', 18) ?> แก้ไข</a>
                    <button class="btn qv-toggle" type="button" id="qvToggle"></button>
                </div>
            </div>
        </section>

        <div class="qv-layout">
            <div class="qv-main">
                <?php /* ---------- คำถาม ---------- */ ?>
                <section class="ed-panel" aria-labelledby="qvQTitle">
                    <h2 id="qvQTitle">คำถามและตัวเลือก</h2>
                    <p class="qf-preview__scenario" id="qvScenario" hidden></p>
                    <p class="qv-stem" id="qvStem"></p>
                    <figure class="qv-media" id="qvMedia" hidden><img id="qvMediaImg" alt="ภาพประกอบโจทย์"></figure>
                    <ol class="qv-options" id="qvOptions"></ol>
                </section>

                <?php /* ---------- เฉลย ---------- */ ?>
                <section class="ed-panel" aria-labelledby="qvATitle">
                    <h2 id="qvATitle">เฉลยและคำอธิบาย</h2>
                    <p id="qvAnswer"></p>
                    <p class="qv-explain" id="qvExplain"></p>
                    <p class="qf-hint" id="qvVisible"></p>
                </section>

                <?php /* ---------- ประวัติการใช้ ---------- */ ?>
                <section class="ed-panel ed-panel--flush" aria-labelledby="qvUTitle">
                    <div class="ed-panel__head"><h2 id="qvUTitle">ประวัติการใช้งานข้อสอบ</h2></div>
                    <div class="table-wrap">
                        <table class="table">
                            <thead><tr><th scope="col">ชุดสอบ</th><th scope="col">วันที่สอบ</th><th scope="col" class="center">ฉบับ</th><th scope="col" class="center">ผู้สอบ</th><th scope="col" class="center">ตอบถูก</th><th scope="col" class="center">p</th><th scope="col" class="center">r</th></tr></thead>
                            <tbody id="qvUsage"></tbody>
                        </table>
                    </div>
                </section>
            </div>

            <aside class="qv-side">
                <?php /* ---------- ข้อมูลข้อสอบ ---------- */ ?>
                <section class="ed-panel" aria-labelledby="qvInfoTitle">
                    <h2 id="qvInfoTitle">ข้อมูลข้อสอบ</h2>
                    <dl class="cv-facts qv-facts" id="qvFacts"></dl>
                    <div>
                        <span class="qf-hint">แนวคิดหลัก / แนวคิดย่อย</span>
                        <div class="qv-tags" id="qvConcepts"></div>
                    </div>
                    <div>
                        <span class="qf-hint qv-lo-head">ผลการเรียนรู้ (CLO)<?php if (Security::hasPermission('question.manage')): ?> <button class="btn btn--ghost btn--sm" type="button" id="qvLoEdit" hidden>แก้ไข</button><?php endif; ?></span>
                        <div class="qv-tags" id="qvOutcomes"></div>
                    </div>
                </section>

                <?php /* ---------- คุณภาพ ---------- */ ?>
                <section class="ed-panel" aria-labelledby="qvStatTitle">
                    <h2 id="qvStatTitle">คุณภาพข้อสอบ (เฉลี่ยทุกครั้ง)</h2>
                    <div class="qv-stats">
                        <div><b id="qvUsed">—</b><span>ครั้งที่ใช้</span></div>
                        <div><b id="qvP">—</b><span>p ความยาก</span></div>
                        <div><b id="qvR">—</b><span>r อำนาจจำแนก</span></div>
                    </div>
                    <p class="qv-verdict" id="qvVerdict"></p>
                </section>

                <?php /* ---------- ฉบับ ---------- */ ?>
                <section class="ed-panel" aria-labelledby="qvVerTitle">
                    <h2 id="qvVerTitle">ฉบับของข้อสอบ</h2>
                    <ul class="qv-versions" id="qvVersions"></ul>
                </section>
            </aside>
        </div>
    </div>
</div>

<?php /* ---------- ผูกผลการเรียนรู้ ---------- */ ?>
<div class="modal" id="qvLoModal" role="dialog" aria-modal="true" aria-labelledby="qvLoTitle">
    <form class="modal__box modal__box--sm" id="qvLoForm" novalidate>
        <div class="modal__head">
            <div class="grow">
                <h2 id="qvLoTitle">ผลการเรียนรู้ของข้อนี้</h2>
                <p class="muted">ผูกกับฉบับปัจจุบันของข้อสอบ</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="alert alert--danger" id="qvLoError" role="alert" hidden><b></b></div>
        <div id="qvLoList"></div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="submit" id="qvLoSave">บันทึก</button>
        </div>
    </form>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
