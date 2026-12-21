<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'จัดการชุดสอบ';
$pageTitle   = 'จัดชุดสอบ';
$pageScripts = ['/js/pages/exam-builder.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- ค่าเริ่มต้นจากตั้งค่าระบบ ----------
$defAttempts = max(1, (int)($defaultSettings['default_max_attempts'] ?? 1));
$defGrace    = max(0, (int)($defaultSettings['default_grace_period_min'] ?? 5));
$attemptOpts = array_unique(array_merge([1, 2, 3], [$defAttempts]));
$graceOpts   = array_unique(array_merge([0, 5, 10], [$defGrace]));
sort($attemptOpts);
sort($graceOpts);

// ---------- ข้อความ ----------
$kindLabels = [
    'quiz'     => 'เก็บคะแนน',
    'midterm'  => 'กลางภาค',
    'final'    => 'ปลายภาค',
    'pre_post' => 'Pre/Post-test',
];
$showAnswerLabels = [
    'after_announce' => 'เมื่ออาจารย์ประกาศผล',
    'after_submit'   => 'ทันทีหลังส่ง',
    'after_close'    => 'หลังปิดการสอบ',
    'never'          => 'ไม่แสดง',
];
$bloomLevels = [
    'remember'   => 'จำ',
    'understand' => 'เข้าใจ',
    'apply'      => 'นำไปใช้',
    'analyze'    => 'วิเคราะห์',
    'evaluate'   => 'ประเมินค่า',
    'create'     => 'สร้างสรรค์',
];
$steps = [
    1 => ['รายวิชาและกลุ่มเรียน', 'เลือกวิชา กลุ่มเรียนที่สอบ และประเภทการสอบ'],
    2 => ['วันและเวลาสอบ', 'กำหนดวันสอบ เวลาเริ่ม เวลาทำข้อสอบ และเวลาปิดรับคำตอบ'],
    3 => ['ผู้มีสิทธิ์สอบ', 'ให้ทุกคนในกลุ่มที่เลือกสอบ หรือเลือกรายคน'],
    4 => ['กติกาการสอบ', 'จำนวนครั้งที่สอบได้ รหัสเข้าสอบ การสลับข้อ และการแสดงเฉลย'],
    5 => ['ชุดสอบและข้อสอบ', 'ตั้งชื่อชุดสอบ แล้วให้ระบบสุ่มหรือเลือกข้อสอบเอง'],
    6 => ['ตรวจและยืนยัน', 'ทบทวนทุกอย่างก่อนบันทึก กด "แก้" เพื่อกลับไปแก้ขั้นนั้น'],
];
?>
<div class="eb" id="examBuilder" data-bloom='<?= Security::escape(json_encode($bloomLevels, JSON_UNESCAPED_UNICODE)) ?>'>
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/exams">← ชุดสอบ</a> › <span id="ebCrumb">จัดชุดสอบ</span></nav>

    <div id="ebMain">
        <section class="ed-panel task-head">
            <div class="ed-hero__top">
                <div class="ed-hero__text">
                    <h1 id="ebHeading">จัดชุดสอบ</h1>
                    <p id="ebIntro">ระบบเตรียมค่าเริ่มต้นจากรายวิชาให้แล้ว · ตรวจทีละขั้นแล้วกด <b>ถัดไป</b> จนถึงหน้าสรุป</p>
                </div>
            </div>
        </section>

        <div class="alert eb-locks" id="ebLocks" role="note" hidden>
            <?= ui_icon('lock', 22) ?>
            <div>
                <b>ส่วนที่แก้ไขไม่ได้แล้ว</b>
                <ul id="ebLockList"></ul>
            </div>
        </div>

        <?php /* ---------- ขั้นตอน ---------- */ ?>
        <nav class="eb-steps" id="ebStepsNav" aria-label="ขั้นตอนการจัดชุดสอบ">
            <ol class="eb-steps__list">
                <?php foreach ($steps as $no => [$stepTitle, $stepDesc]): ?>
                    <li class="eb-steps__item" data-state="<?= $no === 1 ? 'current' : 'todo' ?>" data-desc="<?= Security::escape($stepDesc) ?>">
                        <button class="eb-steps__btn" type="button" data-goto="<?= $no ?>"<?= $no === 1 ? ' aria-current="step"' : ' disabled' ?>>
                            <span class="eb-steps__num" aria-hidden="true"><?= $no ?></span>
                            <span class="eb-steps__text">
                                <b class="eb-steps__name"><?= Security::escape($stepTitle) ?></b>
                                <small class="eb-steps__state"><?= $no === 1 ? 'กำลังทำ' : 'ยังไม่ถึง' ?></small>
                            </span>
                        </button>
                    </li>
                <?php endforeach; ?>
            </ol>
            <div class="eb-steps__bar" aria-hidden="true"><span id="ebStepBar"></span></div>
            <div class="eb-steps__now">
                <h2 id="ebStepNow" tabindex="-1">ขั้นที่ 1 จาก <?= count($steps) ?> · <?= Security::escape($steps[1][0]) ?></h2>
                <p id="ebStepDesc"><?= Security::escape($steps[1][1]) ?></p>
            </div>
        </nav>

        <div class="alert alert--danger" id="ebError" role="alert" hidden><b></b></div>

        <?php /* ---------- 1. รายวิชา กลุ่ม ประเภท ---------- */ ?>
        <div class="eb-stage" data-step="1">
        <section class="eb-panel" aria-labelledby="ebStepNow">
            <div class="eb-top">
                <div class="eb-field">
                    <label class="eb-label" for="ebOffering" id="ebOfferingLabel">รายวิชาที่จะสอบ (เปิดสอนในภาคนี้)</label>
                    <select class="select" id="ebOffering" aria-describedby="ebOfferingError"><option value="">กำลังโหลด…</option></select>
                    <span class="field__error" id="ebOfferingError" hidden></span>
                    <span class="eb-label" id="ebSectionsLabel" hidden>กลุ่มเรียนที่สอบ · กดเพื่อเลือกหรือเอาออก (เลือกได้หลายกลุ่ม)</span>
                    <div class="qf-chips" id="ebSections" role="group" aria-labelledby="ebSectionsLabel"></div>
                </div>
                <fieldset class="eb-field">
                    <legend class="eb-label">ประเภทการสอบ</legend>
                    <div class="qf-chips">
                        <?php foreach ($kindLabels as $value => $label): ?>
                            <label class="qf-chip"><input type="radio" name="kind" value="<?= $value ?>"<?= $value === 'midterm' ? ' checked' : '' ?>><span><?= Security::escape($label) ?></span></label>
                        <?php endforeach; ?>
                    </div>
                </fieldset>
            </div>
        </section>
        </div>

        <?php /* ---------- 2. วันและเวลา ---------- */ ?>
        <div class="eb-stage" data-step="2" hidden>
        <section class="eb-card" id="ebTCard" aria-labelledby="ebTLabel">
            <div class="eb-card__row">
                <span class="eb-card__icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span>
                <div class="eb-card__text">
                    <span id="ebTLabel">วันและเวลาสอบ</span>
                    <b id="ebTValue">—</b>
                    <span>นิสิตเริ่มได้ระหว่างเวลาเปิด-ปิด · เวลาของแต่ละคนนับจากที่กดเริ่ม</span>
                </div>
            </div>
            <div class="eb-card__body" id="ebTBody">
                <div class="eb-row3">
                    <div class="field"><label class="field__label" for="ebDate">วันที่</label><input class="input" type="date" id="ebDate" aria-describedby="ebDateError"><span class="field__error" id="ebDateError" hidden></span></div>
                    <div class="field"><label class="field__label" for="ebStart">เวลาเริ่ม</label><input class="input" type="time" id="ebStart"></div>
                    <div class="field"><label class="field__label" for="ebDuration">เวลาทำข้อสอบ</label>
                        <select class="select" id="ebDuration"><?php foreach ([20, 30, 40, 60, 90, 120, 150, 180] as $m): ?><option value="<?= $m ?>"><?= $m ?> นาที</option><?php endforeach; ?></select>
                    </div>
                </div>
                <span class="qf-hint">เวลาของแต่ละคนนับจากที่กดเริ่ม แต่ระบบปิดรับคำตอบทุกคนเมื่อถึงเวลาปิด</span>
                <div class="eb-examples" id="ebExamples"></div>
                <div class="field eb-close">
                    <label class="field__label" for="ebClose">ปิดรับคำตอบทุกคนเวลา</label>
                    <input class="input" type="time" id="ebClose" aria-describedby="ebCloseHint ebCloseError">
                    <span class="qf-hint" id="ebCloseHint">ค่าเริ่มต้น = เวลาเริ่ม + เวลาทำ + 30 นาที</span>
                    <span class="field__error" id="ebCloseError" hidden></span>
                </div>
            </div>
        </section>

        </div>

        <?php /* ---------- 3. ผู้มีสิทธิ์สอบ ---------- */ ?>
        <div class="eb-stage" data-step="3" hidden>
        <section class="eb-card" id="ebWCard" aria-labelledby="ebWLabel">
            <div class="eb-card__row">
                <span class="eb-card__icon" aria-hidden="true"><?= ui_icon('users', 22) ?></span>
                <div class="eb-card__text">
                    <span id="ebWLabel">ผู้มีสิทธิ์สอบ</span>
                    <b id="ebWValue">—</b>
                    <span>ตัดสิทธิ์รายคนได้ภายหลัง (เช่น ลาป่วย)</span>
                </div>
            </div>
            <div class="eb-card__body" id="ebWBody">
                <div class="qf-chips" role="radiogroup" aria-label="ผู้มีสิทธิ์สอบ">
                    <label class="qf-chip"><input type="radio" name="who" value="all" checked><span>ทุกคนในกลุ่มที่เลือก</span></label>
                    <label class="qf-chip"><input type="radio" name="who" value="some"><span>เลือกรายคน</span></label>
                </div>
                <ul class="eb-pick eb-people" id="ebPeople" hidden></ul>
            </div>
        </section>

        </div>

        <?php /* ---------- 4. กติกาการสอบ ---------- */ ?>
        <div class="eb-stage" data-step="4" hidden>
        <section class="eb-card" aria-labelledby="ebALabel">
            <div class="eb-card__row">
                <span class="eb-card__icon" aria-hidden="true">✓</span>
                <div class="eb-card__text">
                    <span id="ebALabel">กติกาการสอบและการแสดงเฉลย</span>
                    <b id="ebAValue">—</b>
                    <span id="ebANote"></span>
                </div>
            </div>
            <div class="eb-card__body" id="ebABody">
                <fieldset class="eb-field">
                    <legend class="eb-label">แสดงเฉลยให้นิสิต</legend>
                    <div class="qf-chips">
                        <?php foreach ($showAnswerLabels as $value => $label): ?>
                            <label class="qf-chip"><input type="radio" name="show" value="<?= $value ?>"<?= $value === 'after_announce' ? ' checked' : '' ?>><span><?= Security::escape($label) ?></span></label>
                        <?php endforeach; ?>
                    </div>
                    <span class="qf-hint">นิสิตเห็นคะแนนเสมอหลังประกาศผล · ข้อที่ปิด "ให้นิสิตเห็น" จะไม่แสดงเฉลย</span>
                </fieldset>
                <div class="eb-row3">
                    <div class="field"><label class="field__label" for="ebAttempts">สอบได้</label><select class="select" id="ebAttempts"><?php foreach ($attemptOpts as $n): ?><option value="<?= $n ?>"<?= $n === $defAttempts ? ' selected' : '' ?>><?= $n ?> ครั้ง</option><?php endforeach; ?></select></div>
                    <div class="field"><label class="field__label" for="ebGrace">ผ่อนผันหลังหมดเวลา</label><select class="select" id="ebGrace"><?php foreach ($graceOpts as $n): ?><option value="<?= $n ?>"<?= $n === $defGrace ? ' selected' : '' ?>><?= $n ?> นาที</option><?php endforeach; ?></select></div>
                </div>
                <span class="qf-hint">ผ่อนผัน = ส่งคำตอบที่ค้างได้อีกช่วงสั้น ๆ หลังหมดเวลา (เช่น เน็ตช้าตอนกดส่ง)</span>
                <fieldset class="eb-field">
                    <legend class="eb-label">สลับลำดับ</legend>
                    <div class="qf-chips">
                        <label class="qf-chip"><input type="radio" name="shuffle" value="1" checked><span>สลับลำดับข้อ</span></label>
                        <label class="qf-chip"><input type="radio" name="shuffle" value="0"><span>ไม่สลับ</span></label>
                    </div>
                    <span class="qf-hint" id="ebShuffleNote"></span>
                </fieldset>
                <fieldset class="eb-field">
                    <legend class="eb-label">รหัสเข้าสอบ</legend>
                    <div class="qf-chips">
                        <label class="qf-chip"><input type="radio" name="pin" value="1" checked><span>ต้องใช้รหัส</span></label>
                        <label class="qf-chip"><input type="radio" name="pin" value="0"><span>ไม่ใช้รหัส</span></label>
                    </div>
                    <div class="eb-pin" id="ebPinBox">
                        <div class="field"><label class="field__label" for="ebTtl">รหัสหมดอายุใน</label><select class="select" id="ebTtl"><option value="5">5 นาที</option><option value="10" selected>10 นาที</option><option value="15">15 นาที</option><option value="30">30 นาที</option></select></div>
                        <span class="eb-label">หลุดหรือออกจากหน้าสอบ</span>
                        <div class="qf-chips">
                            <label class="qf-chip"><input type="radio" name="resume" value="1" checked><span>ต้องขอรหัสใหม่</span></label>
                            <label class="qf-chip"><input type="radio" name="resume" value="0"><span>เข้าต่อได้เลย</span></label>
                        </div>
                    </div>
                    <span class="qf-hint" id="ebPinNote"></span>
                </fieldset>
                <fieldset class="eb-field">
                    <legend class="eb-label">บันทึกพิกัดระหว่างสอบ</legend>
                    <div class="qf-chips">
                        <label class="qf-chip"><input type="radio" name="loc" value="0" checked><span>ไม่บันทึก</span></label>
                        <label class="qf-chip"><input type="radio" name="loc" value="1"><span>บันทึก (ขอความยินยอม)</span></label>
                    </div>
                    <span class="qf-hint" id="ebLocNote"></span>
                </fieldset>
            </div>
        </section>

        </div>

        <?php /* ---------- 5. ชุดสอบและข้อสอบ ---------- */ ?>
        <div class="eb-stage" data-step="5" hidden>
        <section class="eb-panel eb-q" aria-label="ชุดสอบและข้อสอบ">
            <div class="eb-q__part">
                <label class="eb-q__h" for="ebTitle" id="ebTitleLabel">ชื่อชุดสอบ</label>
                <p class="qf-hint">นิสิตเห็นชื่อนี้ · ระบบตั้งให้แล้ว แก้ได้</p>
                <input class="input eb-title" id="ebTitle" maxlength="150" autocomplete="off" aria-describedby="ebTitleError">
                <span class="field__error" id="ebTitleError" hidden></span>
            </div>

            <div class="eb-q__part" id="ebQBody">
                <h3 class="eb-q__h" id="ebWayTitle">อยากได้ข้อสอบแบบไหน</h3>
                <div class="eb-ways" role="radiogroup" aria-labelledby="ebWayTitle">
                    <label class="eb-way">
                        <input type="radio" name="mode" value="blueprint" checked>
                        <span class="eb-way__body">
                            <b>ให้ระบบสุ่มให้ <span class="eb-way__tag">แนะนำ</span></b>
                            <span>บอกแค่จำนวนข้อ ระบบหยิบจากคลังให้ครบทุกบทเอง</span>
                        </span>
                    </label>
                    <label class="eb-way">
                        <input type="radio" name="mode" value="fixed">
                        <span class="eb-way__body">
                            <b>เลือกข้อเอง</b>
                            <span>ติ๊กเลือกข้อจากคลังทีละข้อ จัดลำดับและคะแนนเองได้</span>
                        </span>
                    </label>
                </div>

                <div id="ebGridBox" class="eb-q__sub">
                    <label class="eb-q__h" for="ebQuickN">ต้องการกี่ข้อ</label>
                    <div class="eb-quick__row">
                        <button class="btn btn--secondary eb-quick__step" type="button" data-quick="-5" aria-label="ลด 5 ข้อ">−5</button>
                        <input class="input eb-quick__n" type="number" id="ebQuickN" min="0" step="1" inputmode="numeric" aria-describedby="ebQuickHint">
                        <button class="btn btn--secondary eb-quick__step" type="button" data-quick="5" aria-label="เพิ่ม 5 ข้อ">+5</button>
                        <span class="eb-quick__hint" id="ebQuickHint"></span>
                    </div>

                    <div class="eb-split">
                        <b class="eb-split__title">ระบบจะหยิบข้อจากแต่ละบทแบบนี้</b>
                        <ul class="eb-split__list" id="ebSplit"></ul>
                    </div>

                    <ol class="eb-how" aria-label="ระบบสุ่มอย่างไร">
                        <li>แบ่งจำนวนข้อให้แต่ละบทและแต่ละระดับ ตามสัดส่วนข้อที่มีในคลัง</li>
                        <li>หยิบข้อจริงจากคลังตอนกด <b>บันทึกเป็นร่าง</b> หรือ <b>เปิดสอบ</b></li>
                        <li>นิสิตทุกคนได้ข้อชุดเดียวกัน ทุกข้อคิด 1 คะแนน</li>
                    </ol>
                    <p class="eb-warn small" id="ebEssayNote" hidden></p>

                    <button class="eb-link eb-quick__more" type="button" id="ebGridToggle" aria-expanded="false" aria-controls="ebGridAdv">ปรับจำนวนรายบทและระดับเอง</button>
                    <div id="ebGridAdv" hidden>
                    <p class="qf-hint">ตัวเลขใหญ่ = จำนวนข้อที่ต้องการ · ตัวเลขเล็ก = ข้อที่มีในคลัง · ถ้าเปลี่ยนจำนวนข้อด้านบน ระบบจะแบ่งใหม่ทั้งตาราง</p>
                    <div class="table-wrap">
                        <table class="eb-grid">
                            <thead><tr><th scope="col">บท</th><?php foreach ($bloomLevels as $label): ?><th scope="col"><?= Security::escape($label) ?></th><?php endforeach; ?><th scope="col">รวม</th></tr></thead>
                            <tbody id="ebGrid"></tbody>
                        </table>
                    </div>
                    <div class="eb-try">
                        <button class="btn btn--secondary btn--sm" type="button" id="ebTryBtn"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="M4 4l5 5"/></svg>ลองสุ่มดูตัวอย่าง</button>
                        <span class="qf-hint" id="ebTryHint">ตรวจกับคลังจริงว่าสุ่มได้ครบ และดูว่าจะได้ข้อไหนบ้าง · ยังไม่บันทึก</span>
                    </div>
                    </div>
                </div>
                <div id="ebPickBox" class="eb-q__sub" hidden>
                    <h3 class="eb-q__h">เลือกข้อจากคลัง</h3>
                    <div class="eb-pick__tools">
                        <label class="qb-search eb-pick__search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาข้อสอบ</span><input type="search" id="ebPickSearch" placeholder="ค้นหาด้วยข้อความหรือรหัส" autocomplete="off"></label>
                        <span class="qf-hint" id="ebPickCount"></span>
                        <button class="btn btn--secondary btn--sm" type="button" id="ebPullBtn"><?= ui_icon('copy', 18) ?> ดึงข้อจากชุดเดิม</button>
                    </div>
                    <ul class="eb-pick" id="ebPickList"></ul>
                    <div class="eb-order" id="ebOrderBox" hidden>
                        <div class="eb-order__head">
                            <b id="ebOrderTitle">ลำดับและคะแนนในชุดสอบ</b>
                            <span class="qf-hint" id="ebOrderSum" aria-live="polite"></span>
                        </div>
                        <p class="qf-hint">ลากที่จุดด้านหน้าหรือใช้ปุ่มลูกศรเพื่อเรียงลำดับข้อ · คะแนนรายข้อใช้เฉพาะชุดสอบนี้ ไม่เปลี่ยนคะแนนในคลัง</p>
                        <ol class="eb-order__list" id="ebOrderList" aria-labelledby="ebOrderTitle"></ol>
                    </div>
                </div>
            </div>

            <div class="eb-q__part eb-q__note" id="ebQNoteBox" role="status" hidden>
                <span id="ebQNote"></span>
                <button class="btn eb-fix" type="button" id="ebFix" hidden>แก้ให้อัตโนมัติ (จำนวนรวมเท่าเดิม)</button>
            </div>
            <span id="ebQValue" hidden></span>
        </section>
        </div>

        <?php /* ---------- 6. ตรวจและยืนยัน ---------- */ ?>
        <div class="eb-stage" data-step="6" hidden>
        <section class="eb-panel eb-review" aria-labelledby="ebReviewTitle">
            <h3 id="ebReviewTitle">สรุปชุดสอบ</h3>
            <dl class="eb-review__list" id="ebReview"></dl>
            <div class="alert eb-review__warn" id="ebReviewWarn" role="note" hidden>
                <span class="eb-review__mark" aria-hidden="true">!</span>
                <div>
                    <b>ต้องแก้ก่อนเปิดสอบ</b>
                    <ul id="ebReviewIssues"></ul>
                </div>
            </div>
            <ul class="eb-review__help">
                <li id="ebHelpDraft"><b>บันทึกเป็นร่าง</b> · นิสิตยังไม่เห็นชุดสอบนี้ กลับมาแก้ต่อได้ภายหลัง</li>
                <li id="ebHelpPublish"><b>เปิดสอบ</b> · นิสิตที่มีสิทธิ์จะเห็นชุดสอบและเข้าสอบได้ตามเวลาที่ตั้งไว้</li>
            </ul>
        </section>
        </div>

        <?php /* ---------- ปุ่ม ---------- */ ?>
        <section class="eb-panel eb-actions">
            <button class="eb-link" type="button" id="ebDraft">บันทึกเป็นร่าง</button>
            <span class="qf-hint grow" id="ebProgress" aria-live="polite"></span>
            <button class="btn btn--secondary btn--lg" type="button" id="ebPrev" hidden>ย้อนกลับ</button>
            <button class="btn btn--primary btn--lg" type="button" id="ebNext">ถัดไป</button>
            <button class="btn btn--primary btn--lg" type="button" id="ebPublish" hidden>เปิดสอบ</button>
        </section>
    </div>

    <?php /* ---------- เสร็จแล้ว ---------- */ ?>
    <section class="eb-panel eb-done" id="ebDone" hidden tabindex="-1" aria-labelledby="ebDoneTitle">
        <span class="eb-done__icon" aria-hidden="true">✓</span>
        <h2 id="ebDoneTitle">เปิดสอบแล้ว</h2>
        <p id="ebDoneText"></p>
        <div class="alert" id="ebDoneNote" hidden><b></b></div>
        <div class="eb-share" id="ebShare" hidden>
            <span class="eb-label">ลิงก์เข้าสอบสำหรับส่งให้นิสิต · นิสิตต้องเปิดด้วยบัญชีของตัวเอง (บัญชีอาจารย์เปิดไม่ได้)</span>
            <div class="eb-share__row">
                <input class="input" id="ebShareLink" readonly aria-label="ลิงก์เข้าสอบ">
                <button class="btn btn--secondary" type="button" id="ebShareCopy">คัดลอกลิงก์</button>
            </div>
        </div>
        <div class="btn-row">
            <a class="btn btn--primary" id="ebDoneDetail" href="<?= Security::escape($appUrl) ?>/exams" hidden>ดูรายละเอียดชุดสอบ</a>
            <a class="btn btn--secondary" id="ebDoneBack" href="<?= Security::escape($appUrl) ?>/exams">กลับไปหน้าชุดสอบ</a>
        </div>
    </section>
</div>

<?php /* ---------- ตัวอย่างการสุ่ม ---------- */ ?>
<div class="modal" id="ebTry" role="dialog" aria-modal="true" aria-labelledby="ebTryTitle">
    <div class="modal__box eb-try__box">
        <div class="modal__head">
            <div class="grow">
                <h2 id="ebTryTitle">ตัวอย่างการสุ่มข้อสอบ</h2>
                <p class="muted" id="ebTrySub">สุ่มจากคลังจริงตามตาราง · ยังไม่บันทึกลงชุดสอบ</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="eb-try__body" id="ebTryBody" aria-live="polite"></div>
        <div class="modal__foot">
            <span class="qf-hint grow">ตอนบันทึก ระบบจะสุ่มใหม่อีกครั้ง ข้อที่ได้จริงอาจไม่ตรงกับตัวอย่างนี้</span>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
            <button class="btn btn--primary" type="button" id="ebTryAgain">สุ่มใหม่</button>
        </div>
    </div>
</div>

<?php /* ---------- ดึงข้อจากชุดเดิม ---------- */ ?>
<div class="modal" id="ebPull" role="dialog" aria-modal="true" aria-labelledby="ebPullTitle">
    <div class="modal__box eb-try__box">
        <div class="modal__head">
            <div class="grow">
                <h2 id="ebPullTitle">ดึงข้อจากชุดเดิม</h2>
                <p class="muted">เลือกชุดสอบเดิมของรายวิชานี้ แล้วเลือกข้อที่ต้องการ · ข้อที่เพิ่มจะต่อท้ายรายการเดิม</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="field">
            <label class="field__label" for="ebPullSource">ชุดต้นทาง</label>
            <select class="select" id="ebPullSource"><option value="">กำลังโหลด…</option></select>
        </div>
        <p class="qf-hint" id="ebPullInfo" aria-live="polite"></p>
        <ul class="eb-pick eb-pull__list" id="ebPullList"></ul>
        <div class="modal__foot">
            <label class="eb-pull__all"><input type="checkbox" id="ebPullAll"><span>เลือกทุกข้อที่เพิ่มได้</span></label>
            <span class="grow"></span>
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="button" id="ebPullOk" disabled>เพิ่มข้อสอบ</button>
        </div>
    </div>
</div>

<?php /* ---------- ยืนยันเปิดสอบ ---------- */ ?>
<div class="modal" id="ebConfirm" role="dialog" aria-modal="true" aria-labelledby="ebConfirmTitle" aria-describedby="ebConfirmLead">
    <div class="modal__box">
        <div class="modal__head">
            <h2 id="ebConfirmTitle">ตรวจอีกครั้งก่อนเปิดสอบ</h2>
            <button class="modal__close" type="button" data-confirm-close aria-label="ปิด">✕</button>
        </div>
        <p id="ebConfirmLead">เมื่อเปิดสอบ นิสิตที่มีสิทธิ์จะเห็นชุดสอบนี้และเข้าสอบได้ตามเวลาที่ตั้งไว้</p>
        <dl class="eb-confirm" id="ebConfirmList"></dl>
        <p class="qf-hint">หลังมีนิสิตเริ่มสอบแล้ว จะเปลี่ยนรายการข้อสอบและกลุ่มเรียนไม่ได้ (เปลี่ยนเวลาและผู้มีสิทธิ์สอบได้)</p>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-confirm-close>กลับไปแก้</button>
            <button class="btn btn--primary" type="button" id="ebConfirmOk">ยืนยันเปิดสอบ</button>
        </div>
    </div>
</div>

<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
