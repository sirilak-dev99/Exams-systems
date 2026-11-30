<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คลังข้อสอบ';
$pageTitle   = 'ข้อสอบ';
$pageScripts = ['/js/pages/question-view.js'];
require dirname(__DIR__) . '/includes/header.php';

$questionId = (int)($_GET['view'] ?? 0);
?>
<div class="qv" id="questionView" data-question="<?= $questionId ?>">
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/questions">← คลังข้อสอบ</a> › <span id="qvCrumb">ข้อสอบ</span></nav>
    <div class="alert alert--danger" id="qvError" role="alert" hidden><b></b></div>
    <div class="alert alert--success" id="qvNotice" role="status" hidden><b></b></div>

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
                    <p class="qf-hint" id="qvMedia">ไม่มีรูปภาพประกอบ</p>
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
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
