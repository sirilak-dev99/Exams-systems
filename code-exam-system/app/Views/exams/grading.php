<?php
// ---------- ค่าพื้นฐาน ----------
$gqTab       = (isset($_GET['manage']) || ($_GET['tab'] ?? '') === 'manage') ? 'manage' : 'mine';
$crumbTitle  = 'งานตรวจ';
$pageTitle   = $crumbTitle;
$pageScripts = [$gqTab === 'manage' ? '/js/pages/grading-manage.js' : '/js/pages/grading-queue.js'];
require dirname(__DIR__) . '/includes/header.php';

$gqStatus = ['wait' => 'รอตรวจ', 'doing' => 'กำลังตรวจ', 'done' => 'ตรวจครบแล้ว', '' => 'ทั้งหมด'];
$gqKpis   = $gqTab === 'manage'
    ? [
        ['gmStatAll',  'file',  'คำตอบข้อเขียน',   null, ''],
        ['gmStatNone', 'users', 'ยังไม่มีผู้ตรวจ', null, ''],
        ['gmStatWait', 'inbox', 'รอตรวจ',          null, ''],
        ['gmStatDone', 'check', 'ตรวจแล้ว',        null, 'qb-stat--ok'],
    ]
    : [
        ['gqWait',  'inbox',  'รอตรวจ',        'wait',  ''],
        ['gqDoing', 'pencil', 'กำลังตรวจ',     'doing', ''],
        ['gqDone',  'check',  'ตรวจแล้ว',      'done',  'qb-stat--ok'],
        ['gqExams', 'clip',   'ชุดสอบที่มีงาน', '',      ''],
    ];
$gmShow   = ['all' => 'ทั้งหมด', 'open' => 'ยังไม่ได้ตรวจ', 'none' => 'ยังไม่มีผู้ตรวจ'];
?>
<div class="gq" id="gradingQueue" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>" data-admin="<?= in_array('admin', (array)($authUser['roles'] ?? []), true) ? 1 : 0 ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="home-head nw-head rh-banner" aria-labelledby="gqTitle">
        <div class="nw-head__top">
            <div class="home-head__text">
                <h1 id="gqTitle"><?= Security::escape($pageTitle) ?></h1>
                <p class="home-head__date"><?= ui_icon('pencil', 18) ?><span>ตรวจคำตอบข้อเขียนที่ได้รับมอบหมาย และแบ่งงานตรวจให้อาจารย์ในรายวิชา · ระบบซ่อนชื่อนิสิตระหว่างตรวจ</span></p>
            </div>
        </div>
        <ul class="home-kpis" aria-label="<?= $gqTab === 'manage' ? 'สรุปงานตรวจของชุดสอบ' : 'สรุปงานตรวจของฉัน · กดเพื่อกรองตามสถานะ' ?>">
            <?php foreach ($gqKpis as [$id, $icon, $label, $filter, $mod]): ?>
                <li>
                    <?php if ($filter === null): ?>
                        <div class="qbk-kpi rh-kpi <?= $mod ?>">
                    <?php else: ?>
                        <button class="qbk-kpi <?= $mod ?>" type="button" data-gq-status="<?= $filter ?>">
                    <?php endif; ?>
                        <span class="home-kpi__icon" aria-hidden="true"><?= ui_icon($icon, 20) ?></span>
                        <span class="home-kpi__text"><b id="<?= $id ?>">—</b><span><?= Security::escape($label) ?></span></span>
                    <?= $filter === null ? '</div>' : '</button>' ?>
                </li>
            <?php endforeach; ?>
        </ul>
    </section>

    <?php if ($gqTab === 'mine'): ?>
        <?php /* ---------- งานที่ยังไม่มีผู้ตรวจ ---------- */ ?>
        <section class="gq-free" id="gqFree" aria-labelledby="gqFreeTitle" hidden>
            <span class="gq-free__icon" aria-hidden="true"><?= ui_icon('users', 20) ?></span>
            <div class="gq-free__body">
                <h2 id="gqFreeTitle"></h2>
                <ul id="gqFreeList"></ul>
            </div>
        </section>
    <?php endif; ?>

    <?php /* ---------- แท็บและตัวกรอง ---------- */ ?>
    <section class="home-sec qbk-sec gq-toolbar" id="gqSheet" aria-label="<?= $gqTab === 'manage' ? 'จัดการผู้ตรวจ' : 'งานตรวจของฉัน' ?>">
        <nav class="cv-tabbar cat-tabbar gq-toolbar__tabs" aria-label="มุมมองงานตรวจ">
            <div class="cv-tabs cat-tabs">
                <a href="<?= Security::escape($appUrl) ?>/exams?view=grading"<?= $gqTab === 'mine' ? ' aria-current="page"' : '' ?>><?= ui_icon('inbox', 18) ?><span>งานของฉัน</span></a>
                <a href="<?= Security::escape($appUrl) ?>/exams?view=grading&amp;tab=manage"<?= $gqTab === 'manage' ? ' aria-current="page"' : '' ?>><?= ui_icon('users', 18) ?><span>จัดการผู้ตรวจ</span></a>
            </div>
        </nav>

        <?php if ($gqTab === 'mine'): ?>
            <div class="qb-filters gq-toolbar__filters" role="group" aria-label="ตัวกรองงานตรวจ">
                <label class="qb-filter" for="gqStatus">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('check', 22) ?></span>
                    <span class="qb-filter__text"><b>สถานะ</b><select id="gqStatus">
                        <?php foreach ($gqStatus as $value => $label): ?>
                            <option value="<?= $value ?>"<?= $value === 'wait' ? ' selected' : '' ?>><?= $label ?></option>
                        <?php endforeach; ?>
                    </select></span>
                </label>
                <label class="qb-filter" for="gqCourse">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('school', 22) ?></span>
                    <span class="qb-filter__text"><b>รายวิชา</b><select id="gqCourse"><option value="">ทุกรายวิชา</option></select></span>
                </label>
                <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาชุดสอบหรือโจทย์</span><input type="search" id="gqSearch" placeholder="ค้นหาชุดสอบหรือโจทย์" autocomplete="off"></label>
            </div>
            <div class="alert alert--danger" id="gqError" role="alert" hidden><b></b></div>

            <?php /* ---------- รายการงาน ---------- */ ?>
            <div class="table-wrap">
                <table class="table qb-table gq-table gq-mine">
                    <thead>
                        <tr>
                            <th scope="col">ชุดสอบ</th>
                            <th scope="col">ความคืบหน้า</th>
                            <th scope="col" class="center">ค้างตรวจ</th>
                            <th scope="col">รอมาแล้ว</th>
                            <th scope="col">สถานะ</th>
                            <th scope="col" class="center">จัดการ</th>
                        </tr>
                    </thead>
                    <tbody id="gqRows"><tr><td colspan="6"><div class="empty"><b id="gqProgress">กำลังโหลดงานตรวจ…</b></div></td></tr></tbody>
                </table>
            </div>
            <div class="ex-foot"><span id="gqCount" aria-live="polite"></span><span class="muted">ระบบสร้างงานตรวจเมื่อนิสิตส่งข้อสอบที่มีข้ออัตนัย ตอบสั้น หรือจับคู่</span></div>
        <?php else: ?>
            <div class="qb-filters gq-toolbar__filters" role="group" aria-label="เลือกชุดสอบ">
                <label class="qb-filter gm-exam" for="gmExam">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('clip', 22) ?></span>
                    <span class="qb-filter__text"><b>ชุดสอบ</b><select id="gmExam"><option value="">กำลังโหลดชุดสอบ…</option></select></span>
                </label>
                <label class="qb-filter" for="gmQ">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('list', 22) ?></span>
                    <span class="qb-filter__text"><b>ข้อ</b><select id="gmQ" disabled><option value="">ทุกข้อ</option></select></span>
                </label>
                <label class="qb-filter" for="gmShow">
                    <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('check', 22) ?></span>
                    <span class="qb-filter__text"><b>แสดงคำตอบ</b><select id="gmShow" disabled>
                        <?php foreach ($gmShow as $value => $label): ?>
                            <option value="<?= $value ?>" data-label="<?= $label ?>"><?= $label ?></option>
                        <?php endforeach; ?>
                    </select></span>
                </label>
            </div>
        <?php endif; ?>
    </section>

    <?php if ($gqTab === 'mine'): ?>
        <?php /* ---------- หน้าต่างรายละเอียดงานตรวจ ---------- */ ?>
        <div class="modal" id="gdModal" role="dialog" aria-modal="true" aria-labelledby="gdTitle">
            <div class="modal__box modal__box--lg">
                <div class="modal__head">
                    <div class="grow">
                        <h2 id="gdTitle">รายละเอียดงานตรวจ</h2>
                        <p class="muted" id="gdSub"></p>
                    </div>
                    <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
                </div>
                <div class="gd-sum" id="gdSum"></div>
                <div class="table-wrap">
                    <table class="table qb-table gd-table">
                        <caption class="sr-only">คำตอบที่มอบหมายให้คุณในชุดสอบนี้</caption>
                        <thead>
                            <tr>
                                <th scope="col">คำตอบ</th>
                                <th scope="col">ข้อ</th>
                                <th scope="col">สถานะ</th>
                                <th scope="col" class="center">คะแนน</th>
                                <th scope="col">ตรวจเมื่อ</th>
                                <th scope="col" class="center">รายละเอียด</th>
                            </tr>
                        </thead>
                        <tbody id="gdRows"></tbody>
                    </table>
                </div>
                <div class="modal__foot">
                    <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
                    <a class="btn btn--primary" id="gdGo" href="#">ไปหน้าตรวจ</a>
                </div>
            </div>
        </div>
    <?php else: ?>
        <div class="alert alert--danger" id="gmError" role="alert" hidden><b></b></div>
        <div id="gmEmpty"></div>

        <div class="gm-body" id="gmBody" hidden>
            <?php /* ---------- ผู้ตรวจ ---------- */ ?>
            <section class="home-sec qbk-sec" aria-labelledby="gmGradersHead">
                <div class="home-sec__head"><h2 id="gmGradersHead"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('users', 18) ?></span>ความคืบหน้าแยกตามผู้ตรวจ</h2></div>
                <div class="table-wrap">
                    <table class="table qb-table gq-table">
                        <thead><tr><th scope="col">ผู้ตรวจ</th><th scope="col" class="center">ทั้งหมด</th><th scope="col" class="center">ตรวจแล้ว</th><th scope="col" class="center">ค้างตรวจ</th><th scope="col">ความคืบหน้า</th><th scope="col"><span class="sr-only">จัดการ</span></th></tr></thead>
                        <tbody id="gmGraders"></tbody>
                    </table>
                </div>
            </section>

            <?php /* ---------- คำตอบ ---------- */ ?>
            <section class="home-sec qbk-sec" aria-labelledby="gmAnsHead">
                <div class="home-sec__head gm-ans-head">
                    <div>
                        <h2 id="gmAnsHead"><span class="home-sec__icon" aria-hidden="true"><?= ui_icon('file', 18) ?></span>คำตอบข้อเขียน</h2>
                        <p class="muted" id="gmCount" aria-live="polite">ติ๊กเลือกคำตอบที่ต้องการ แล้วกดมอบหมายผู้ตรวจ</p>
                    </div>
                    <div class="gm-ans-head__actions">
                        <button class="btn btn--ghost" type="button" id="gmClear" hidden>ล้างที่เลือก</button>
                        <button class="btn btn--secondary" type="button" id="gmMove" hidden><?= ui_icon('users', 18) ?> โอนงาน</button>
                        <button class="btn btn--primary" type="button" id="gmOpen" disabled><?= ui_icon('users', 18) ?> มอบหมายผู้ตรวจ</button>
                    </div>
                </div>
                <div class="gm-done" id="gmDone" role="status" hidden>
                    <span class="gm-done__icon" aria-hidden="true"><?= ui_icon('check', 20) ?></span>
                    <div><b>ตรวจครบทุกคำตอบแล้ว</b><span>ไม่มีงานให้มอบหมาย กดที่คะแนนเพื่อดูรายละเอียด</span></div>
                </div>
                <div class="table-wrap">
                    <table class="table qb-table gq-table">
                        <thead>
                            <tr>
                                <th scope="col" class="qb-table__check"><input type="checkbox" id="gmAll" aria-label="เลือกทั้งหมดที่แสดง"></th>
                                <th scope="col">รหัสนิสิต</th>
                                <th scope="col">ข้อ</th>
                                <th scope="col">ผู้ตรวจปัจจุบัน</th>
                                <th scope="col">สถานะ</th>
                                <th scope="col" class="center">คะแนน</th>
                            </tr>
                        </thead>
                        <tbody id="gmRows"></tbody>
                    </table>
                </div>
                <div class="ex-foot"><span id="gmCountShown" aria-live="polite"></span><span class="gq-live"><span class="gq-live__dot" aria-hidden="true"></span><span id="gmUpdated"></span><button class="btn btn--ghost btn--sm" type="button" id="gmRefresh"><?= ui_icon('refresh', 16) ?> รีเฟรช</button></span></div>
            </section>
        </div>

        <?php /* ---------- หน้าต่างดูคะแนน ---------- */ ?>
        <div class="modal" id="gsModal" role="dialog" aria-modal="true" aria-labelledby="gsTitle">
            <div class="modal__box">
                <div class="modal__head">
                    <div class="grow">
                        <h2 id="gsTitle">รายละเอียดคะแนน</h2>
                        <p class="muted" id="gsSub"></p>
                    </div>
                    <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
                </div>
                <div id="gsBody" aria-live="polite"></div>
                <div class="modal__foot"><button class="btn btn--ghost" type="button" data-modal-close>ปิด</button></div>
            </div>
        </div>

        <?php /* ---------- หน้าต่างมอบหมายผู้ตรวจ ---------- */ ?>
        <div class="modal" id="gmModal" role="dialog" aria-modal="true" aria-labelledby="gmModalTitle">
            <form class="modal__box" id="gmForm" novalidate>
                <div class="modal__head">
                    <div class="grow">
                        <h2 id="gmModalTitle">มอบหมายผู้ตรวจ</h2>
                        <p class="muted" id="gmModalSub"></p>
                    </div>
                    <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
                </div>
                <div class="alert alert--danger" id="gmModalError" role="alert" hidden><b></b></div>

                <div class="gm-sel">
                    <b class="field__label" id="gmSelLabel">คำตอบที่เลือก</b>
                    <ul class="gm-sel__list" id="gmSel"></ul>
                </div>
                <div class="alert alert--warning" id="gmMoveNote" hidden><b></b></div>

                <fieldset class="pp-choices gm-to">
                    <legend class="field__label">ผู้ตรวจ<span class="req">*</span> <span class="muted">เลือกได้หลายคน</span></legend>
                    <div class="gm-to__list" id="gmToList"></div>
                    <span class="field__error" id="gmToError" hidden>เลือกผู้ตรวจอย่างน้อย 1 คน</span>
                </fieldset>
                <fieldset class="pp-choices gm-mode" id="gmMode" hidden>
                    <legend class="field__label">วิธีแบ่งงาน</legend>
                    <div class="gm-mode__list">
                        <label class="pp-choice"><input type="radio" name="gmMode" value="question" checked><span><b>แบ่งตามข้อ</b><small>แต่ละข้อมีผู้ตรวจคนเดียว ใช้เกณฑ์เดียวกัน</small></span></label>
                        <label class="pp-choice"><input type="radio" name="gmMode" value="even"><span><b>เกลี่ยจำนวนเท่ากัน</b><small>ข้อเดียวกันอาจมีผู้ตรวจหลายคน</small></span></label>
                    </div>
                </fieldset>
                <div class="gm-sel gm-plan" id="gmPlan" hidden></div>

                <div class="field">
                    <label class="field__label" for="gmNote"><span id="gmNoteLabel">หมายเหตุถึงผู้ตรวจ</span> <span class="req" id="gmNoteReq" hidden>*</span><span class="muted" id="gmNoteOpt">(ไม่บังคับ)</span></label>
                    <textarea class="textarea" id="gmNote" rows="2" maxlength="180" aria-describedby="gmNoteHint"></textarea>
                    <span class="field__hint" id="gmNoteHint">แสดงในหน้างานตรวจของผู้ตรวจ เช่น ช่วยตรวจให้เสร็จภายในวันศุกร์</span>
                    <span class="field__error" id="gmNoteError" hidden>ใส่เหตุผลที่โอน เพราะมีคนกำลังตรวจอยู่</span>
                </div>

                <div class="modal__foot">
                    <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
                    <button class="btn btn--primary" type="submit" id="gmAssign">มอบหมาย</button>
                </div>
            </form>
        </div>
    <?php endif; ?>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
