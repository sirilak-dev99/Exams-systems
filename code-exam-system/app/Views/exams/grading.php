<?php
// ---------- ค่าพื้นฐาน ----------
$gqTab       = (isset($_GET['manage']) || ($_GET['tab'] ?? '') === 'manage') ? 'manage' : 'mine';
$crumbTitle  = 'งานตรวจของฉัน';
$pageTitle   = $crumbTitle;
$pageScripts = [$gqTab === 'manage' ? '/js/pages/grading-manage.js' : '/js/pages/grading-queue.js'];
require dirname(__DIR__) . '/includes/header.php';

$gqStatus = ['wait' => 'รอตรวจ', 'doing' => 'กำลังตรวจ', 'done' => 'ตรวจครบแล้ว', '' => 'ทั้งหมด'];
$gmShow   = ['all' => 'ทั้งหมด', 'open' => 'ยังไม่ได้ตรวจ', 'none' => 'ยังไม่มีผู้ตรวจ'];
?>
<div class="gq" id="gradingQueue" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-label="<?= Security::escape($pageTitle) ?>">
        <svg class="hub-hero__deco cm-hero__deco" aria-hidden="true" width="460" height="180" viewBox="0 0 460 180"><path d="M30 150c-6-40 14-74 52-86-6 38-24 70-52 86z" fill="#FFF2B2"/><path d="M60 156c4-34 30-58 64-60-10 32-34 54-64 60z" fill="#C9DBF0"/><rect x="196" y="22" width="104" height="148" rx="10" fill="#FFFFFF" fill-opacity=".92"/><path d="M216 52h64M216 72h64M216 92h40" stroke="#C9DBF0" stroke-width="6" stroke-linecap="round"/><path d="M220 124l10 10 22-22" stroke="#7FA8D6" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M330 150l70-70 18 18-70 70h-18z" fill="#7FA8D6"/><path d="M400 80l12-12 18 18-12 12z" fill="#FFF2B2"/><path d="M418 14h10v12h12v10h-12v12h-10V36h-12V26h12z" fill="#C9DBF0"/></svg>
        <span class="dash-hero__icon" aria-hidden="true"><?= ui_icon('pencil', 64) ?></span>
        <div class="greet__text">
            <h1><?= Security::escape($pageTitle) ?></h1>
            <p>ตรวจคำตอบข้อเขียนที่ได้รับมอบหมาย และแบ่งงานตรวจให้อาจารย์ในรายวิชา · ระบบซ่อนชื่อนิสิตระหว่างตรวจ</p>
        </div>
    </section>

    <?php /* ---------- แท็บและตัวกรอง ---------- */ ?>
    <section class="card gq-toolbar" aria-label="มุมมองและตัวกรองงานตรวจ">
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
        <?php /* ---------- สรุป ---------- */ ?>
        <section class="card qb-stats" aria-label="สรุปงานตรวจของฉัน">
            <div class="qb-stat rh-stat--warn"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('inbox', 24) ?></span><span><small>รอตรวจ</small><b id="gqWait">—</b></span></div>
            <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('pencil', 24) ?></span><span><small>กำลังตรวจ</small><b id="gqDoing">—</b></span></div>
            <div class="qb-stat qb-stat--ok"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('check', 24) ?></span><span><small>ตรวจแล้ว</small><b id="gqDone">—</b></span></div>
            <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('clip', 24) ?></span><span><small>ชุดสอบที่มีงาน</small><b id="gqExams">—</b></span></div>
        </section>

        <div class="alert alert--danger" id="gqError" role="alert" hidden><b></b></div>

        <?php /* ---------- รายการงาน ---------- */ ?>
        <section class="card card--flush" aria-labelledby="gqListTitle">
            <div class="card__head ex-head"><h2 id="gqListTitle"><?= ui_icon('file', 24) ?> รายการงานตรวจ</h2></div>
            <div class="table-wrap">
                <table class="table qb-table gq-table">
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
        </section>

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
        <?php /* ---------- สรุป ---------- */ ?>
        <section class="card qb-stats" aria-label="สรุปงานตรวจของชุดสอบ">
            <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('file', 24) ?></span><span><small>คำตอบข้อเขียน</small><b id="gmStatAll">—</b></span></div>
            <div class="qb-stat rh-stat--warn"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('users', 24) ?></span><span><small>ยังไม่มีผู้ตรวจ</small><b id="gmStatNone">—</b></span></div>
            <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('inbox', 24) ?></span><span><small>รอตรวจ</small><b id="gmStatWait">—</b></span></div>
            <div class="qb-stat qb-stat--ok"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('check', 24) ?></span><span><small>ตรวจแล้ว</small><b id="gmStatDone">—</b></span></div>
        </section>

        <div class="alert alert--danger" id="gmError" role="alert" hidden><b></b></div>
        <div id="gmEmpty"></div>

        <div class="gm-body" id="gmBody" hidden>
            <?php /* ---------- ผู้ตรวจ ---------- */ ?>
            <section class="card card--flush" aria-labelledby="gmGradersHead">
                <div class="card__head ex-head"><h2 id="gmGradersHead"><?= ui_icon('users', 24) ?> ความคืบหน้าแยกตามผู้ตรวจ</h2></div>
                <div class="table-wrap">
                    <table class="table qb-table gq-table">
                        <thead><tr><th scope="col">ผู้ตรวจ</th><th scope="col" class="center">ได้รับมอบหมาย</th><th scope="col" class="center">ตรวจแล้ว</th><th scope="col" class="center">ค้างตรวจ</th><th scope="col">ความคืบหน้า</th></tr></thead>
                        <tbody id="gmGraders"></tbody>
                    </table>
                </div>
            </section>

            <?php /* ---------- คำตอบ ---------- */ ?>
            <section class="card card--flush" aria-labelledby="gmAnsHead">
                <div class="card__head ex-head gm-ans-head">
                    <div>
                        <h2 id="gmAnsHead"><?= ui_icon('file', 24) ?> คำตอบข้อเขียน</h2>
                        <p class="muted" id="gmCount" aria-live="polite">ติ๊กเลือกคำตอบที่ต้องการ แล้วกดมอบหมายผู้ตรวจ · คำตอบที่ตรวจแล้วเลือกไม่ได้</p>
                    </div>
                    <div class="gm-ans-head__actions">
                        <button class="btn btn--ghost" type="button" id="gmClear" hidden>ล้างที่เลือก</button>
                        <button class="btn btn--primary" type="button" id="gmOpen" disabled><?= ui_icon('users', 18) ?> มอบหมายผู้ตรวจ</button>
                    </div>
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
                    <b class="field__label">คำตอบที่เลือก</b>
                    <ul class="gm-sel__list" id="gmSel"></ul>
                </div>
                <div class="alert alert--warning" id="gmMoveNote" hidden><b></b></div>

                <fieldset class="pp-choices gm-to">
                    <legend class="field__label">ผู้ตรวจ<span class="req">*</span> <span class="muted">เลือกได้หลายคน ระบบแบ่งคำตอบให้ใกล้เคียงกัน</span></legend>
                    <div class="gm-to__list" id="gmToList"></div>
                    <span class="field__error" id="gmToError" hidden>เลือกผู้ตรวจอย่างน้อย 1 คน</span>
                </fieldset>
                <div class="gm-sel gm-plan" id="gmPlan" aria-live="polite" hidden></div>

                <div class="field">
                    <label class="field__label" for="gmNote">หมายเหตุถึงผู้ตรวจ <span class="muted">(ไม่บังคับ)</span></label>
                    <textarea class="textarea" id="gmNote" rows="2" maxlength="255" aria-describedby="gmNoteHint"></textarea>
                    <span class="field__hint" id="gmNoteHint">แสดงในหน้างานตรวจของผู้ตรวจ เช่น ช่วยตรวจให้เสร็จภายในวันศุกร์</span>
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
