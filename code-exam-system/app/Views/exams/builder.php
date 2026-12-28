<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ชุดสอบ';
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
    1 => ['รายวิชาและกลุ่มผู้เข้าสอบ', 'เลือกวิชา ประเภทการสอบ และกลุ่มเรียนที่จะสอบ'],
    2 => ['วันและเวลาสอบ', 'กำหนดวันสอบ เวลาเริ่ม เวลาทำข้อสอบ และเวลาปิดรับคำตอบ'],
    3 => ['ผู้มีสิทธิ์สอบ', 'ให้ทุกคนในกลุ่มที่เลือกสอบ หรือเลือกรายคน'],
    4 => ['กติกาการสอบ', 'จำนวนครั้งที่สอบได้ รหัสเข้าสอบ การสลับข้อ และการแสดงคะแนน'],
    5 => ['ข้อสอบในชุด', 'ให้ระบบสุ่มจากคลัง หรือเลือกข้อสอบเอง'],
    6 => ['รายละเอียดชุดสอบและยืนยัน', 'ตั้งชื่อชุดสอบ แล้วทบทวนทุกอย่างก่อนบันทึก กด "แก้" เพื่อกลับไปแก้ขั้นนั้น'],
];
?>
<div class="eb" id="examBuilder" data-bloom='<?= Security::escape(json_encode($bloomLevels, JSON_UNESCAPED_UNICODE)) ?>'>
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/exams">← ชุดสอบ</a> › <span id="ebCrumb">จัดชุดสอบ</span></nav>

    <div id="ebMain">
        <section class="home-head nw-head" aria-labelledby="ebHeading">
            <div class="nw-head__top">
                <div class="home-head__text">
                    <h1 id="ebHeading">จัดชุดสอบ</h1>
                    <p class="home-head__date"><?= ui_icon('clip', 18) ?><span id="ebIntro">ระบบเตรียมค่าเริ่มต้นจากรายวิชาให้แล้ว · ตรวจทีละขั้นแล้วกด ถัดไป จนถึงหน้าสรุป</span></p>
                    <div class="eb-name" id="ebName" hidden>
                        <span class="eb-name__label">ชื่อชุดสอบ</span>
                        <b id="ebNameText"></b>
                        <button class="btn qbk-ghost btn--sm" type="button" id="ebNameEdit"><?= ui_icon('pencil', 16) ?> แก้ชื่อ</button>
                    </div>
                </div>
                <div class="qbk-actions">
                    <a class="btn qbk-ghost" href="<?= Security::escape($appUrl) ?>/exams"><?= ui_icon('clip', 18) ?> กลับไปหน้าชุดสอบ</a>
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
        <div class="home-sec eb-sheet">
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
            <div class="eb-head">
                <h2 id="ebStepNow" tabindex="-1"><span class="eb-head__pill">ขั้นที่ 1 จาก <?= count($steps) ?></span><span><?= Security::escape($steps[1][0]) ?></span></h2>
                <p id="ebStepDesc"><?= Security::escape($steps[1][1]) ?></p>
            </div>
        </nav>

        <div class="alert alert--danger" id="ebError" role="alert" hidden><b></b></div>

        <?php /* ---------- 1. รายวิชา กลุ่ม ประเภท ---------- */ ?>
        <div class="eb-stage" data-step="1">
        <section class="eb-panel eb-form" aria-labelledby="ebStepNow">
            <div class="eb-set">
                <div class="eb-set__label">
                    <label class="eb-set__name" for="ebOffering" id="ebOfferingLabel">รายวิชาที่จะสอบ</label>
                    <span class="eb-set__hint">แสดงเฉพาะวิชาที่เปิดสอนในภาคนี้</span>
                </div>
                <div class="eb-set__ctl">
                    <select class="select" id="ebOffering" aria-describedby="ebOfferingError"><option value="">กำลังโหลด…</option></select>
                    <span class="field__error" id="ebOfferingError" hidden></span>
                </div>
            </div>
            <div class="eb-set">
                <div class="eb-set__label">
                    <span class="eb-set__name" id="ebKindName">ประเภทการสอบ</span>
                    <span class="eb-set__hint">ระบบเติมเวลาและจำนวนข้อให้ก่อน แก้เองได้ในขั้นถัดไป</span>
                </div>
                <div class="eb-set__ctl">
                    <div class="eb-kinds" role="radiogroup" aria-labelledby="ebKindName">
                        <?php foreach ($kindLabels as $value => $label): ?>
                            <label class="eb-kind"><input type="radio" name="kind" value="<?= $value ?>"<?= $value === 'quiz' ? ' checked' : '' ?>><span class="eb-kind__box"><b><?= Security::escape($label) ?></b><small data-kind-default="<?= $value ?>"></small></span></label>
                        <?php endforeach; ?>
                    </div>
                </div>
            </div>
            <div class="eb-set" id="ebSectionsLabel" hidden>
                <div class="eb-set__label">
                    <span class="eb-set__name" id="ebSectionsName">กลุ่มเรียนที่สอบ</span>
                    <span class="eb-set__hint">เลือกได้หลายกลุ่ม</span>
                </div>
                <div class="eb-set__ctl">
                    <div class="qf-chips eb-secs" id="ebSections" role="group" aria-labelledby="ebSectionsName"></div>
                </div>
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
                <div class="eb-set">
                    <div class="eb-set__label">
                        <span class="eb-set__name">วันและเวลาเริ่ม</span>
                        <span class="eb-set__hint">นิสิตกดเริ่มสอบได้ตั้งแต่เวลานี้</span>
                    </div>
                    <div class="eb-set__ctl">
                        <div class="eb-set__pair">
                            <div class="field"><label class="field__label" for="ebDate">วันที่</label><input class="input" type="date" id="ebDate" aria-describedby="ebDateError"><span class="field__error" id="ebDateError" hidden></span></div>
                            <div class="field"><label class="field__label" for="ebStart">เวลาเริ่ม</label><input class="input" type="time" id="ebStart"></div>
                        </div>
                    </div>
                </div>
                <div class="eb-set">
                    <div class="eb-set__label">
                        <label class="eb-set__name" for="ebDuration">เวลาทำข้อสอบ</label>
                        <span class="eb-set__hint">นับจากที่นิสิตแต่ละคนกดเริ่ม</span>
                    </div>
                    <div class="eb-set__ctl">
                        <select class="select" id="ebDuration"><?php foreach ([20, 30, 40, 60, 90, 120, 150, 180] as $m): ?><option value="<?= $m ?>"><?= $m ?> นาที</option><?php endforeach; ?></select>
                    </div>
                </div>
                <div class="eb-set">
                    <div class="eb-set__label">
                        <label class="eb-set__name" for="ebClose">ปิดรับคำตอบ</label>
                        <span class="eb-set__hint">ทุกคนส่งได้ไม่เกินเวลานี้</span>
                    </div>
                    <div class="eb-set__ctl">
                        <input class="input eb-set__time" type="time" id="ebClose" aria-describedby="ebCloseHint ebCloseError">
                        <span class="qf-hint" id="ebCloseHint">ค่าเริ่มต้น = เวลาเริ่ม + เวลาทำ + 30 นาที</span>
                        <span class="field__error" id="ebCloseError" hidden></span>
                    </div>
                </div>
                <div class="eb-set">
                    <div class="eb-set__label">
                        <span class="eb-set__name">ตัวอย่างเวลาของนิสิต</span>
                        <span class="eb-set__hint">ถ้าเข้าสอบช้า เวลาทำจะถูกตัดที่เวลาปิด</span>
                    </div>
                    <div class="eb-set__ctl">
                        <div class="eb-examples" id="ebExamples"></div>
                    </div>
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
                    <span>นิสิตที่ไม่มีสิทธิ์จะไม่เห็นชุดสอบนี้</span>
                </div>
            </div>
            <div class="eb-card__body" id="ebWBody">
                <div class="eb-set">
                    <div class="eb-set__label">
                        <span class="eb-set__name" id="ebWhoName">ใครสอบได้บ้าง</span>
                        <span class="eb-set__hint">ตัดสิทธิ์รายคนได้ภายหลัง เช่น ลาป่วย</span>
                    </div>
                    <div class="eb-set__ctl">
                        <div class="eb-kinds eb-kinds--two" role="radiogroup" aria-labelledby="ebWhoName">
                            <label class="eb-kind"><input type="radio" name="who" value="all" checked><span class="eb-kind__box"><b>ทุกคนในกลุ่มที่เลือก</b><small>ให้สิทธิ์ทั้งกลุ่มเรียน</small></span></label>
                            <label class="eb-kind"><input type="radio" name="who" value="some"><span class="eb-kind__box"><b>เลือกรายคน</b><small>ติ๊กเลือกจากรายชื่อนิสิต</small></span></label>
                        </div>
                        <div class="eb-roster" id="ebPeopleBox" hidden>
                            <div class="eb-roster__bar">
                                <b class="eb-roster__count" id="ebPeopleCount" aria-live="polite"></b>
                                <label class="qb-search eb-roster__search"><?= ui_icon('search', 18) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="ebPeopleSearch" placeholder="ค้นหาชื่อหรือรหัสนิสิต" autocomplete="off"></label>
                                <button class="btn btn--secondary btn--sm" type="button" id="ebPeopleAll">เลือกทั้งหมด</button>
                                <button class="btn btn--secondary btn--sm" type="button" id="ebPeopleNone">ไม่เลือกเลย</button>
                            </div>
                            <ul class="eb-roster__list" id="ebPeople" aria-label="รายชื่อนิสิต"></ul>
                            <p class="eb-roster__empty" id="ebPeopleEmpty" hidden>ไม่พบนิสิตที่ค้นหา</p>
                        </div>
                    </div>
                </div>
                <div class="eb-set" id="ebCapSet" hidden>
                    <div class="eb-set__label">
                        <span class="eb-set__name" id="ebCapName">คะแนนสอบซ่อมที่ได้สูงสุด</span>
                        <span class="eb-set__hint">ใช้กับนิสิตทุกคนในรอบสอบซ่อมนี้</span>
                    </div>
                    <div class="eb-set__ctl">
                        <div class="qf-chips" role="radiogroup" aria-labelledby="ebCapName" aria-describedby="ebCapHint">
                            <label class="qf-chip"><input type="radio" name="cap" value="full" checked><span>ตามที่ทำได้จริง</span></label>
                            <label class="qf-chip"><input type="radio" name="cap" value="half"><span>ไม่เกินครึ่งของคะแนนเต็ม</span></label>
                            <label class="qf-chip"><input type="radio" name="cap" value="pass_threshold"><span>ไม่เกินเกณฑ์ผ่าน</span></label>
                        </div>
                        <span class="qf-hint" id="ebCapHint" aria-live="polite"></span>
                    </div>
                </div>
            </div>
        </section>

        </div>

        <?php /* ---------- 4. กติกาการสอบ ---------- */ ?>
        <div class="eb-stage" data-step="4" hidden>
        <section class="eb-card" aria-labelledby="ebALabel">
            <div class="eb-card__row">
                <span class="eb-card__icon" aria-hidden="true">✓</span>
                <div class="eb-card__text">
                    <span id="ebALabel">กติกาการสอบและการแสดงคะแนน</span>
                    <b id="ebAValue">—</b>
                    <span id="ebANote"></span>
                </div>
            </div>
            <div class="eb-card__body" id="ebABody">
                <h3 class="eb-group">การเข้าสอบ</h3>
                <div class="eb-set">
                    <div class="eb-set__label">
                        <label class="eb-set__name" for="ebAttempts">สอบได้</label>
                        <span class="eb-set__hint">จำนวนครั้งที่นิสิตแต่ละคนเริ่มสอบได้</span>
                    </div>
                    <div class="eb-set__ctl">
                        <select class="select" id="ebAttempts"><?php foreach ($attemptOpts as $n): ?><option value="<?= $n ?>"<?= $n === $defAttempts ? ' selected' : '' ?>><?= $n ?> ครั้ง</option><?php endforeach; ?></select>
                    </div>
                </div>
                <div class="eb-set">
                    <div class="eb-set__label">
                        <span class="eb-set__name" id="ebPinName">รหัสเข้าสอบ</span>
                        <span class="eb-set__hint">ผู้คุมสอบบอกรหัสในห้องตอนเริ่มสอบ</span>
                    </div>
                    <div class="eb-set__ctl">
                        <div class="qf-chips" role="radiogroup" aria-labelledby="ebPinName">
                            <label class="qf-chip"><input type="radio" name="pin" value="1" checked><span>ต้องใช้รหัส</span></label>
                            <label class="qf-chip"><input type="radio" name="pin" value="0"><span>ไม่ใช้รหัส</span></label>
                        </div>
                        <span class="qf-hint" id="ebPinNote"></span>
                        <div class="eb-pin" id="ebPinBox">
                            <div class="field"><label class="field__label" for="ebTtl">รหัสหมดอายุใน</label><select class="select" id="ebTtl"><option value="5">5 นาที</option><option value="10" selected>10 นาที</option><option value="15">15 นาที</option><option value="30">30 นาที</option></select></div>
                            <span class="eb-label" id="ebResumeName">หลุดหรือออกจากหน้าสอบ</span>
                            <div class="qf-chips" role="radiogroup" aria-labelledby="ebResumeName">
                                <label class="qf-chip"><input type="radio" name="resume" value="1" checked><span>ต้องขอรหัสใหม่</span></label>
                                <label class="qf-chip"><input type="radio" name="resume" value="0"><span>เข้าต่อได้เลย</span></label>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="eb-set">
                    <div class="eb-set__label">
                        <label class="eb-set__name" for="ebGrace">ผ่อนผันหลังหมดเวลา</label>
                        <span class="eb-set__hint">ส่งคำตอบที่ค้างได้อีกช่วงสั้น ๆ เช่น เน็ตช้าตอนกดส่ง</span>
                    </div>
                    <div class="eb-set__ctl">
                        <select class="select" id="ebGrace"><?php foreach ($graceOpts as $n): ?><option value="<?= $n ?>"<?= $n === $defGrace ? ' selected' : '' ?>><?= $n ?> นาที</option><?php endforeach; ?></select>
                    </div>
                </div>

                <h3 class="eb-group">ระหว่างสอบ</h3>
                <div class="eb-set">
                    <div class="eb-set__label">
                        <span class="eb-set__name" id="ebShuffleName">ลำดับข้อ</span>
                    </div>
                    <div class="eb-set__ctl">
                        <div class="qf-chips" role="radiogroup" aria-labelledby="ebShuffleName">
                            <label class="qf-chip"><input type="radio" name="shuffle" value="1" checked><span>สลับลำดับข้อ</span></label>
                            <label class="qf-chip"><input type="radio" name="shuffle" value="0"><span>ไม่สลับ</span></label>
                        </div>
                        <span class="qf-hint" id="ebShuffleNote"></span>
                    </div>
                </div>
                <div class="eb-set">
                    <div class="eb-set__label">
                        <span class="eb-set__name" id="ebLocName">บันทึกพิกัด</span>
                    </div>
                    <div class="eb-set__ctl">
                        <div class="qf-chips" role="radiogroup" aria-labelledby="ebLocName">
                            <label class="qf-chip"><input type="radio" name="loc" value="0" checked><span>ไม่บันทึก</span></label>
                            <label class="qf-chip"><input type="radio" name="loc" value="1"><span>บันทึก (ขอความยินยอม)</span></label>
                        </div>
                        <span class="qf-hint" id="ebLocNote"></span>
                    </div>
                </div>

                <h3 class="eb-group">หลังสอบ</h3>
                <div class="eb-set">
                    <div class="eb-set__label">
                        <span class="eb-set__name" id="ebShowName">แสดงคะแนนให้นิสิต</span>
                        <span class="eb-set__hint">นิสิตเห็นเฉพาะคะแนนที่ได้และคะแนนเต็ม ไม่เห็นคำตอบหรือเฉลย</span>
                    </div>
                    <div class="eb-set__ctl">
                        <div class="qf-chips" role="radiogroup" aria-labelledby="ebShowName">
                            <?php foreach ($showAnswerLabels as $value => $label): ?>
                                <label class="qf-chip"><input type="radio" name="show" value="<?= $value ?>"<?= $value === 'after_announce' ? ' checked' : '' ?>><span><?= Security::escape($label) ?></span></label>
                            <?php endforeach; ?>
                        </div>
                    </div>
                </div>
            </div>
        </section>

        </div>

        <?php /* ---------- 5. ชุดสอบและข้อสอบ ---------- */ ?>
        <div class="eb-stage" data-step="5" hidden>
        <section class="eb-panel eb-form eb-q" aria-label="ชุดสอบและข้อสอบ">
            <div class="eb-q__body" id="ebQBody">
                <div class="eb-mode">
                    <span class="eb-set__name" id="ebWayTitle">วิธีได้ข้อสอบ</span>
                    <div class="eb-mode__tabs" role="radiogroup" aria-labelledby="ebWayTitle">
                        <label class="eb-mode__tab">
                            <input class="eb-way__input" type="radio" name="mode" value="blueprint" checked>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="M4 4l5 5"/></svg>
                            <span>ให้ระบบสุ่มให้</span>
                            <span class="eb-way__tag">แนะนำ</span>
                        </label>
                        <label class="eb-mode__tab">
                            <input class="eb-way__input" type="radio" name="mode" value="fixed">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 6 2 2 3-3"/><path d="m3 13 2 2 3-3"/><path d="M11 7h10"/><path d="M11 14h10"/><path d="M11 20h10"/></svg>
                            <span>เลือกข้อเอง</span>
                        </label>
                    </div>
                    <p class="eb-mode__desc eb-mode__desc--auto">บอกแค่จำนวนข้อ ระบบหยิบจากคลังให้ครบทุกบทเอง</p>
                    <p class="eb-mode__desc eb-mode__desc--own">ติ๊กเลือกข้อจากคลังทีละข้อ จัดลำดับและคะแนนเองได้</p>
                </div>

                <div id="ebGridBox" class="eb-q__sub">
                    <div class="eb-amount">
                    <div class="eb-amount__part">
                    <label class="eb-q__h" for="ebQuickN">ต้องการกี่ข้อ</label>
                    <div class="eb-quick__row">
                        <button class="btn btn--secondary eb-quick__step" type="button" data-quick="-1" aria-label="ลด 1 ข้อ">−</button>
                        <input class="input eb-quick__n" type="number" id="ebQuickN" min="0" step="1" inputmode="numeric" aria-describedby="ebQuickHint">
                        <button class="btn btn--secondary eb-quick__step" type="button" data-quick="1" aria-label="เพิ่ม 1 ข้อ">+</button>
                        <span class="eb-quick__hint" id="ebQuickHint"></span>
                    </div>
                    </div>
                    <div class="eb-amount__part">
                        <label class="eb-q__h" for="ebPerScore">ข้อละกี่คะแนน</label>
                        <div class="eb-quick__row">
                            <input class="input eb-quick__n" type="number" id="ebPerScore" min="0.5" max="100" step="0.5" value="1" inputmode="decimal" aria-describedby="ebPerTotal">
                            <span class="eb-quick__hint" id="ebPerTotal" aria-live="polite"></span>
                        </div>
                    </div>
                    </div>
                    <div class="eb-presets" id="ebPresets" role="group" aria-label="เลือกจำนวนข้อแบบเร็ว">
                        <?php foreach ([10, 20, 30, 50] as $preset): ?>
                            <button class="eb-preset" type="button" data-preset="<?= $preset ?>"><?= $preset ?> ข้อ</button>
                        <?php endforeach; ?>
                        <button class="eb-preset" type="button" data-preset="all">ทั้งหมดในคลัง</button>
                    </div>

                    <div id="ebGridAdv" class="eb-plan">
                    <div class="eb-plan__head">
                        <h3 class="eb-q__h" id="ebPlanTitle">จำนวนข้อแยกตามบทและระดับ Bloom</h3>
                        <span class="qf-hint">ระบบแบ่งให้แล้ว กด − / + เพื่อปรับได้ · ตัวเลขเล็ก = ข้อที่มีในคลัง</span>
                    </div>
                    <div class="table-wrap eb-plan__wrap">
                        <table class="eb-grid" aria-labelledby="ebPlanTitle">
                            <thead><tr><th scope="col">บท</th><?php foreach ($bloomLevels as $label): ?><th scope="col"><?= Security::escape($label) ?></th><?php endforeach; ?><th scope="col">รวม</th></tr></thead>
                            <tbody id="ebGrid"></tbody>
                            <tfoot id="ebGridFoot"></tfoot>
                        </table>
                    </div>
                    <div class="eb-check" id="ebCheck" role="status" aria-live="polite" hidden>
                        <span class="eb-check__icon" aria-hidden="true"></span>
                        <div class="eb-check__text"><b id="ebCheckTitle"></b><span id="ebCheckText"></span></div>
                        <button class="btn btn--secondary btn--sm" type="button" id="ebCheckFix" hidden>แก้ให้อัตโนมัติ</button>
                        <button class="btn btn--secondary btn--sm" type="button" id="ebTryBtn"><?= ui_icon('eye', 18) ?> ดูตัวอย่างข้อสอบ</button>
                    </div>
                    <p class="eb-plan__foot">ระบบแบ่งข้อให้ทุกบทตามสัดส่วนที่มีในคลังเอง · นิสิตทุกคนได้ข้อชุดเดียวกัน · ทุกข้อคะแนนเท่ากัน</p>
                    <p class="eb-warn small" id="ebEssayNote" hidden></p>
                    </div>
                </div>
                <div id="ebPickBox" class="eb-q__sub" hidden>
                    <section class="home-sec eb-own" aria-labelledby="ebOwnTitle">
                        <div class="home-sec__head">
                            <h2 id="ebOwnTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('bank', 18) ?></span>เลือกข้อจากคลัง</h2>
                            <button class="btn btn--secondary btn--sm" type="button" id="ebPullBtn"><?= ui_icon('copy', 18) ?> ดึงข้อจากชุดเดิม</button>
                        </div>
                        <div class="eb-own__filters">
                            <label class="qb-search eb-pick__search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาข้อสอบ</span><input type="search" id="ebPickSearch" placeholder="ค้นหาด้วยข้อความหรือรหัส" autocomplete="off"></label>
                            <select class="select" id="ebPickChapter" aria-label="กรองตามบท"><option value="">ทุกบท</option></select>
                            <select class="select" id="ebPickBloom" aria-label="กรองตามระดับ Bloom">
                                <option value="">ทุกระดับ Bloom</option>
                                <?php foreach ($bloomLevels as $key => $label): ?>
                                    <option value="<?= Security::escape($key) ?>"><?= Security::escape($label) ?></option>
                                <?php endforeach; ?>
                            </select>
                            <select class="select" id="ebPickType" aria-label="กรองตามชนิดข้อสอบ">
                                <option value="">ทุกชนิด</option>
                                <?php foreach (['multiple_choice' => 'ปรนัย', 'true_false' => 'ถูก/ผิด', 'short_answer' => 'ตอบสั้น', 'matching' => 'จับคู่', 'essay' => 'อัตนัย'] as $key => $label): ?>
                                    <option value="<?= $key ?>"><?= $label ?></option>
                                <?php endforeach; ?>
                            </select>
                        </div>
                        <p class="eb-own__count"><b id="ebPickCount" aria-live="polite"></b><span id="ebPickShown"></span></p>
                        <ul class="eb-pick" id="ebPickList"></ul>
                    </section>
                    <section class="home-sec eb-own eb-order" id="ebOrderBox" aria-labelledby="ebOrderTitle">
                        <div class="home-sec__head">
                            <h2 id="ebOrderTitle"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('list', 18) ?></span>ลำดับและคะแนนในชุดสอบ</h2>
                            <b class="eb-own__sum" id="ebOrderSum" aria-live="polite"></b>
                        </div>
                        <p class="eb-own__hint" id="ebOrderHint">ลากจุดด้านหน้าหรือกดลูกศรเพื่อเรียงข้อ · คะแนนที่แก้ใช้เฉพาะชุดสอบนี้</p>
                        <ol class="eb-order__list" id="ebOrderList" aria-labelledby="ebOrderTitle"></ol>
                    </section>
                </div>
            </div>

            <div class="eb-q__note" id="ebQNoteBox" role="status" hidden>
                <span id="ebQNote"></span>
                <button class="btn eb-fix" type="button" id="ebFix" hidden>แก้ให้อัตโนมัติ (จำนวนรวมเท่าเดิม)</button>
            </div>
            <span id="ebQValue" hidden></span>
        </section>
        </div>

        <?php /* ---------- 6. ตรวจและยืนยัน ---------- */ ?>
        <div class="eb-stage" data-step="6" hidden>
        <section class="eb-panel eb-form" aria-label="รายละเอียดชุดสอบ">
            <div class="eb-set">
                <div class="eb-set__label">
                    <label class="eb-set__name" for="ebTitle" id="ebTitleLabel">ชื่อชุดสอบ</label>
                    <span class="eb-set__hint">ระบบตั้งให้จากวิชา ประเภท และกลุ่ม · แก้ได้ · นิสิตเห็นชื่อนี้</span>
                </div>
                <div class="eb-set__ctl">
                    <input class="input eb-title" id="ebTitle" maxlength="150" autocomplete="off" aria-describedby="ebTitleError">
                    <span class="field__error" id="ebTitleError" hidden></span>
                </div>
            </div>
        </section>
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
        <section class="eb-actions" aria-label="ดำเนินการ">
            <button class="btn btn--secondary btn--lg" type="button" id="ebDraft">บันทึกเป็นร่าง</button>
            <span class="qf-hint grow" id="ebProgress" aria-live="polite"></span>
            <button class="btn btn--secondary btn--lg" type="button" id="ebPrev" hidden>ย้อนกลับ</button>
            <button class="btn btn--primary btn--lg" type="button" id="ebNext">ถัดไป</button>
            <button class="btn btn--primary btn--lg" type="button" id="ebPublish" hidden>เปิดสอบ</button>
        </section>
        </div>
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

<?php /* ---------- แก้ชื่อชุดสอบ ---------- */ ?>
<div class="modal" id="ebNameModal" role="dialog" aria-modal="true" aria-labelledby="ebNameTitle">
    <div class="modal__box">
        <div class="modal__head">
            <div class="grow">
                <h2 id="ebNameTitle">แก้ชื่อชุดสอบ</h2>
                <p class="muted">นิสิตเห็นชื่อนี้ตอนเข้าสอบ</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="field">
            <label class="field__label" for="ebNameInput">ชื่อชุดสอบ</label>
            <input class="input" id="ebNameInput" maxlength="150" autocomplete="off" aria-describedby="ebNameInputError">
            <span class="field__error" id="ebNameInputError" hidden></span>
        </div>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
            <button class="btn btn--primary" type="button" id="ebNameOk">ใช้ชื่อนี้</button>
        </div>
    </div>
</div>

<?php /* ---------- ตัวอย่างการสุ่ม ---------- */ ?>
<div class="modal" id="ebTry" role="dialog" aria-modal="true" aria-labelledby="ebTryTitle">
    <div class="modal__box eb-try__box">
        <div class="modal__head">
            <span class="home-sec__icon" aria-hidden="true"><?= ui_icon('eye', 18) ?></span>
            <div class="grow">
                <h2 id="ebTryTitle">ตัวอย่างข้อสอบ</h2>
                <p class="muted" id="ebTrySub">สุ่มจากคลังจริงตามตาราง · ยังไม่บันทึกลงชุดสอบ</p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div class="eb-try__body" id="ebTryBody" aria-live="polite"></div>
        <div class="modal__foot">
            <span class="qf-hint grow">ตอนบันทึกระบบจะสุ่มใหม่ ข้อที่ได้จริงอาจต่างจากนี้</span>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
            <button class="btn btn--primary" type="button" id="ebTryAgain"><?= ui_icon('refresh', 18) ?> <span id="ebTryAgainText">สุ่มใหม่</span></button>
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
        <p class="qf-hint">หลังมีนิสิตเริ่มสอบแล้ว จะเปลี่ยนรายการข้อสอบและกลุ่มเรียนไม่ได้ (หากต้องเปลี่ยนเวลา ให้ปิดการสอบก่อน)</p>
        <div class="modal__foot">
            <button class="btn btn--ghost" type="button" data-confirm-close>กลับไปแก้</button>
            <button class="btn btn--primary" type="button" id="ebConfirmOk">ยืนยันเปิดสอบ</button>
        </div>
    </div>
</div>

<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
