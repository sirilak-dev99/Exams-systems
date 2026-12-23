<?php
// ---------- ค่าพื้นฐาน ----------
$isAcademic  = Security::hasPermission('program.manage');
$crumbTitle  = $isAcademic ? 'หลักสูตรและรายวิชา' : 'รายวิชา';
$pageTitle   = 'รายละเอียดรายวิชา';
$pageScripts = ['/js/enroll-dialog.js', '/js/pages/course-view.js'];
require dirname(__DIR__) . '/includes/header.php';

// ---------- แท็บ ----------
$offeringId = (int)($_GET['offering'] ?? 0);
$tabs = [
    'overview' => ['ภาพรวม', 'home'],
    'staff'    => ['ผู้สอน', 'user'],
    'sections' => ['กลุ่มเรียน', 'layers'],
    'students' => ['นิสิต', 'users'],
    'topics'   => ['หัวข้อหลักและหัวข้อรอง', 'list'],
    'contents' => ['เนื้อหาการเรียน', 'file'],
];
if (!$isAcademic) {
    $tabs = [
        'overview' => ['ภาพรวม', 'home'],
        'students' => ['นิสิต', 'users'],
        'sections' => ['กลุ่มเรียนและผู้สอน', 'layers'],
        'topics'   => ['หัวข้อและบทเรียน', 'list'],
        'contents' => ['เนื้อหา', 'file'],
    ];
}
if (Security::hasPermission('question.manage')) {
    $tabs['bank'] = ['ข้อสอบ', 'bank'];
}
if (Security::hasPermission('exam.manage')) {
    $tabs['exams'] = ['ชุดสอบ', 'clip'];
}
?>
<div class="cv<?= $isAcademic ? '' : ' cv--teacher' ?>" id="courseView" data-view="<?= $isAcademic ? 'academic' : 'teacher' ?>" data-offering="<?= $offeringId ?>" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>">
    <nav class="qf-trail" aria-label="ตำแหน่ง"><?php if ($isAcademic): ?><a href="<?= Security::escape($appUrl) ?>/programs">หลักสูตรและรายวิชา</a><span id="cvCrumbPath"></span><?php else: ?><a href="<?= Security::escape($appUrl) ?>/courses">รายวิชา</a><?php endif; ?> › <span id="cvCrumb">รายละเอียดรายวิชา</span></nav>
    <div class="alert alert--danger" id="cvError" role="alert" hidden><b></b></div>

    <div class="alert alert--warning" id="cvOutsider" role="status" hidden>
        <?= ui_icon('lock', 22) ?>
        <div><b>คุณไม่ได้เป็นผู้สอนรายวิชานี้ · ดูได้อย่างเดียว</b><span>หัวข้อรอง ข้อสอบในคลัง และชุดสอบ แสดงเฉพาะผู้สอนรายวิชา หากต้องสอนรายวิชานี้ ให้ติดต่อเจ้าหน้าที่วิชาการเพื่อเพิ่มชื่อเป็นผู้สอน</span></div>
    </div>

    <?php if (!$isAcademic): ?>
        <?php /* ---------- แบนเนอร์ของอาจารย์ ---------- */ ?>
        <?php
        $cvKpi = fn (string $tab, string $id, string $icon, string $label, string $labelId = ''): string =>
            '<li><a href="#' . $tab . '" data-goto="' . $tab . '"><span class="home-kpi__icon" aria-hidden="true">' . ui_icon($icon, 20) . '</span>'
            . '<span class="home-kpi__text"><b id="' . $id . '">—</b><span' . ($labelId !== '' ? ' id="' . $labelId . '"' : '') . '>' . Security::escape($label) . '</span></span></a></li>';
        ?>
        <header class="home-head cv-hero" id="cvHero" hidden>
            <div class="cv-hero__top">
                <div class="home-head__text">
                    <h1 id="cvTitle"></h1>
                    <p class="home-head__date"><span class="badge" id="cvStatus"></span> <span id="cvMeta"></span></p>
                </div>
                <?php if (Security::hasAnyRole(['teacher'])): ?>
                    <a class="btn btn--secondary" id="cvManage" href="<?= Security::escape($appUrl) ?>/courses?edit=<?= $offeringId ?>"><?= ui_icon('pencil', 18) ?> จัดการเนื้อหารายวิชา</a>
                <?php elseif (Security::hasPermission('course.manage')): ?>
                    <a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/courses?edit=<?= $offeringId ?>"><?= ui_icon('list', 18) ?> เกณฑ์ผ่านและเนื้อหา (ดูอย่างเดียว)</a>
                <?php endif; ?>
            </div>
            <ul class="home-kpis" aria-label="สรุปรายวิชา">
                <?= $cvKpi('students', 'cvStatStudents', 'users', 'นิสิต') ?>
                <?= $cvKpi('sections', 'cvStatSections', 'layers', 'กลุ่มเรียน') ?>
                <?= $cvKpi('topics', 'cvStatTopics', 'list', 'หัวข้อหลัก', 'cvStatTopicsLabel') ?>
                <?php if (isset($tabs['bank'])): ?><?= $cvKpi('bank', 'cvStatBank', 'bank', 'ข้อสอบในคลัง') ?><?php endif; ?>
            </ul>
        </header>
    <?php endif; ?>

    <div id="cvBody" class="card card--flush pg-sheet cv-sheet" hidden>
        <?php /* ---------- หัวรายวิชา ---------- */ ?>
        <?php if ($isAcademic): ?>
        <header class="pg-detail">
            <div class="pg-detail__top">
                <a class="pg-detail__back" id="cvBack" href="<?= Security::escape($appUrl) ?><?= $isAcademic ? '/programs' : '/courses' ?>"><?= ui_icon('chev', 18) ?> <span><?= $isAcademic ? 'กลับไปหลักสูตรและรายวิชา' : 'กลับไปจัดการรายวิชา' ?></span></a>
                <span class="pg-detail__kind"><?= ui_icon('file', 16) ?> รายละเอียดรายวิชา</span>
            </div>
            <div class="pg-detail__head">
                <span class="pg-detail__icon" aria-hidden="true"><?= ui_icon('book', 28) ?></span>
                <div class="pg-detail__title">
                    <h1 id="cvTitle"></h1>
                    <p><span class="badge" id="cvStatus"></span> <span id="cvMeta"></span></p>
                </div>
                <?php if (Security::hasAnyRole(['teacher'])): ?>
                    <a class="btn btn--secondary pg-detail__edit" href="<?= Security::escape($appUrl) ?>/courses?edit=<?= $offeringId ?>"><?= ui_icon('list', 18) ?> จัดการเนื้อหารายวิชา</a>
                <?php elseif (Security::hasPermission('course.manage')): ?>
                    <a class="btn btn--secondary pg-detail__edit" href="<?= Security::escape($appUrl) ?>/courses?edit=<?= $offeringId ?>"><?= ui_icon('list', 18) ?> เกณฑ์ผ่านและเนื้อหา (ดูอย่างเดียว)</a>
                <?php endif; ?>
            </div>
            <dl class="pg-facts">
                <div><dt>นิสิต</dt><dd id="cvStatStudents">—</dd></div>
                <div><dt>กลุ่มเรียน</dt><dd id="cvStatSections">—</dd></div>
                <div><dt id="cvStatTopicsLabel">หัวข้อหลัก</dt><dd id="cvStatTopics">—</dd></div>
                <div><dt>ข้อสอบในคลัง</dt><dd id="cvStatBank">—</dd></div>
            </dl>
        </header>
        <?php endif; ?>

        <div class="cv-tabbar cv-tabbar--line" id="cvTabbar">
            <button class="cv-tabbar__nav cv-tabbar__nav--prev" type="button" data-scroll="-1" aria-label="เลื่อนแท็บไปทางซ้าย" tabindex="-1" hidden><?= ui_icon('chev', 18) ?></button>
            <div class="cv-tabs" role="tablist" aria-label="ข้อมูลรายวิชา" id="cvTabs">
                <?php foreach ($tabs as $key => [$label, $icon]): ?>
                    <button type="button" role="tab" id="cvTab-<?= $key ?>" aria-controls="cvPanel-<?= $key ?>" aria-selected="false" tabindex="-1" data-tab="<?= $key ?>"><?= ui_icon($icon, 18) ?><span><?= Security::escape($label) ?></span></button>
                <?php endforeach; ?>
            </div>
            <button class="cv-tabbar__nav cv-tabbar__nav--next" type="button" data-scroll="1" aria-label="เลื่อนแท็บไปทางขวา" tabindex="-1" hidden><?= ui_icon('chev', 18) ?></button>
        </div>

        <?php /* ---------- ภาพรวม ---------- */ ?>
        <section class="ed-panel" role="tabpanel" id="cvPanel-overview" aria-labelledby="cvTab-overview" hidden>
            <?php if (!$isAcademic): ?>
                <div class="cv-quick" id="cvQuick" hidden>
                    <h2>ทางลัด</h2>
                    <div class="cv-quick__list">
                        <a href="#contents" data-quick="cvCNew" data-goto="contents" hidden><?= ui_icon('file', 20) ?><span><b>เพิ่มเนื้อหา</b><small>เอกสาร วิดีโอ หรือลิงก์</small></span></a>
                        <a href="#bank" data-quick="cvBankNew" hidden><?= ui_icon('bank', 20) ?><span><b>เพิ่มข้อสอบ</b><small>ลงคลังข้อสอบของวิชานี้</small></span></a>
                        <a href="#exams" data-quick="cvExamNew" hidden><?= ui_icon('file-plus', 20) ?><span><b>สร้างชุดสอบ</b><small>สำหรับภาคการศึกษานี้</small></span></a>
                    </div>
                </div>
                <h2 class="cv-facts__title">ข้อมูลรายวิชา</h2>
            <?php endif; ?>
            <dl class="cv-facts" id="cvFacts"></dl>
            <p class="qf-hint">รหัส ชื่อ กลุ่มวิชา กลุ่มเรียน และผู้สอน จัดโดยงานวิชาการ · บท หัวข้อ และเนื้อหาการเรียน แก้ได้โดยอาจารย์ผู้สอนวิชานี้</p>
        </section>

        <?php /* ---------- ผู้สอน ---------- */ ?>
        <?php if ($isAcademic): ?>
        <section class="ed-panel ed-panel--flush" role="tabpanel" id="cvPanel-staff" aria-labelledby="cvTab-staff" hidden>
            <div class="ed-panel__head"><h2 id="cvStaffTitle">ผู้สอนในรายวิชา</h2><a class="btn btn--secondary btn--sm" data-manage href="#" hidden>จัดการกลุ่มเรียนและผู้สอน</a></div>
            <div class="table-wrap"><table class="table"><thead><tr><th scope="col">ชื่อ</th><th scope="col">อีเมล</th><th scope="col">กลุ่มเรียน</th><th scope="col">บทบาท</th></tr></thead><tbody id="cvStaff"></tbody></table></div>
        </section>
        <?php endif; ?>

        <?php /* ---------- กลุ่มเรียน ---------- */ ?>
        <section class="ed-panel ed-panel--flush" role="tabpanel" id="cvPanel-sections" aria-labelledby="cvTab-sections" hidden>
            <div class="ed-panel__head"><h2 id="cvSecTitle">กลุ่มเรียน</h2><a class="btn btn--secondary btn--sm" data-manage href="#" hidden>จัดการกลุ่มเรียนและผู้สอน</a></div>
            <div class="table-wrap"><table class="table"><thead><tr><th scope="col">กลุ่มเรียน</th><th scope="col">ผู้สอน</th><th scope="col" class="center">ลงทะเบียน</th><th scope="col" class="center">ถอน</th><th scope="col" class="center">จัดการ</th></tr></thead><tbody id="cvSections"></tbody></table></div>
            <?php if ($isAcademic): ?>
            <p class="qf-hint cv-note">เพิ่มกลุ่มเรียนและผู้สอนที่ "จัดการกลุ่มเรียนและผู้สอน" · ลงทะเบียนนิสิตที่แท็บ "นิสิต" (งานวิชาการหรือแอดมิน)</p>
            <?php else: ?>
            <p class="qf-hint cv-note">งานวิชาการเป็นผู้ลงทะเบียนและถอนนิสิต</p>
            <div class="ed-panel__head cv-staffhead"><h2 id="cvStaffTitle">ผู้สอนในรายวิชา</h2></div>
            <div class="table-wrap"><table class="table"><thead><tr><th scope="col">ชื่อ</th><th scope="col">อีเมล</th><th scope="col">กลุ่มเรียน</th><th scope="col">บทบาท</th></tr></thead><tbody id="cvStaff"></tbody></table></div>
            <?php endif; ?>
        </section>

        <?php /* ---------- นิสิต ---------- */ ?>
        <section class="ed-panel ed-panel--flush" role="tabpanel" id="cvPanel-students" aria-labelledby="cvTab-students" hidden>
            <div class="ed-panel__head cv-tools">
                <button class="btn btn--primary btn--sm cv-enroll" type="button" id="cvEnroll" hidden><?= ui_icon('users', 16) ?> ลงทะเบียนนิสิต</button>
                <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="cvStuSearch" placeholder="ค้นหารหัสหรือชื่อนิสิต" autocomplete="off"></label>
                <label class="cv-select"><span>กลุ่ม</span><select class="select" id="cvStuSection"><option value="">ทุกกลุ่ม</option></select></label>
                <label class="cv-select"><span>สถานะ</span><select class="select" id="cvStuStatus"><option value="">ทั้งหมด</option><option value="enrolled">ลงทะเบียน</option><option value="completed">เรียนจบแล้ว</option><option value="dropped">ถอน</option></select></label>
            </div>
            <div class="table-wrap"><table class="table"><thead><tr><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-สกุล</th><th scope="col">อีเมล</th><th scope="col">กลุ่ม</th><th scope="col">สถานะการลงทะเบียน</th><?php if (Security::hasPermission('course.manage')): ?><th scope="col" class="center">จัดการ</th><?php endif; ?></tr></thead><tbody id="cvStudents"></tbody></table></div>
            <div class="ex-foot"><span id="cvStuCount" aria-live="polite"></span></div>
        </section>

        <?php /* ---------- หัวข้อหลักและหัวข้อรอง ---------- */ ?>
        <?php $topicManager = false; ?>
        <?php $canTopic = $topicManager || Security::hasAnyRole(['teacher']); ?>
        <section class="ed-panel" role="tabpanel" id="cvPanel-topics" aria-labelledby="cvTab-topics" hidden>
            <div class="cv-two">
                <div class="cv-topics">
                    <div class="cv-topics__head">
                        <div>
                            <h2>หัวข้อหลัก และหัวข้อรอง</h2>
                            <p class="qf-hint">ใช้ผูกกับข้อสอบและเนื้อหาการเรียน</p>
                        </div>
                        <?php if ($canTopic): ?>
                            <button class="btn btn--primary btn--sm" type="button" id="cvTopicNew" data-scope="<?= $topicManager ? 'all' : 'staff' ?>"<?= $topicManager ? '' : ' hidden' ?>>+ เพิ่มหัวข้อหลัก</button>
                        <?php endif; ?>
                    </div>
                    <div class="tree-tools cv-topics__tools">
                        <button type="button" data-topic-all="open" disabled>ขยายทั้งหมด</button>
                        <button type="button" data-topic-all="close" disabled>ยุบทั้งหมด</button>
                    </div>
                    <?php if ($canTopic): ?>
                        <form class="cv-topic-form" id="cvTopicForm" novalidate hidden>
                            <h3 id="cvTopicFormTitle">เพิ่มหัวข้อหลัก</h3>
                            <div class="alert alert--danger" id="cvTopicError" role="alert" hidden><b></b></div>
                            <div class="cv-topic-form__grid">
                                <div class="field">
                                    <label class="field__label" for="tCode">รหัสหัวข้อ</label>
                                    <input class="input" id="tCode" maxlength="20" placeholder="เช่น M1 หรือ M1.1" autocomplete="off" aria-describedby="tCodeError">
                                    <span class="field__error" id="tCodeError" hidden></span>
                                </div>
                                <div class="field">
                                    <label class="field__label" for="tName">ชื่อหัวข้อ</label>
                                    <input class="input" id="tName" maxlength="150" placeholder="เช่น การประเมินภาวะสุขภาพ" autocomplete="off" aria-describedby="tNameError">
                                    <span class="field__error" id="tNameError" hidden></span>
                                </div>
                            </div>
                            <div class="field">
                                <label class="field__label" for="tDesc">คำอธิบาย <small>(ไม่บังคับ)</small></label>
                                <input class="input" id="tDesc" autocomplete="off">
                            </div>
                            <div class="qf-actions">
                                <button class="btn btn--ghost" type="button" id="cvTopicCancel">ยกเลิก</button>
                                <button class="btn btn--primary" type="submit" id="cvTopicSave">บันทึกหัวข้อ</button>
                            </div>
                        </form>
                    <?php endif; ?>
                    <ul class="cv-tree" id="cvConcepts"></ul>
                </div>
                <div>
                    <h2>บทเรียน</h2>
                    <p class="qf-hint">ตัวเลขด้านขวา = จำนวนข้อสอบในคลังที่ผูกกับบทนั้น</p>
                    <ul class="cv-tree" id="cvChapters"></ul>
                </div>
            </div>
        </section>

        <?php /* ---------- เนื้อหาการเรียน ---------- */ ?>
        <div role="tabpanel" id="cvPanel-contents" aria-labelledby="cvTab-contents" class="cv-contents" hidden>
        <?php $contentManager = false; ?>
        <?php $canContent = $contentManager || Security::hasAnyRole(['teacher']); ?>
        <?php if ($canContent): ?>
        <form class="ed-panel cv-cform" id="cvCForm" novalidate hidden>
            <h2 id="cvCFormTitle">เพิ่มเนื้อหาการเรียน</h2>
            <div class="alert alert--danger" id="cvCError" role="alert" hidden><b></b></div>
            <div class="field">
                <label class="field__label" for="cTitle">ชื่อเนื้อหา</label>
                <input class="input" id="cTitle" maxlength="255" placeholder="เช่น การประเมินผู้ป่วยที่มีภาวะหายใจลำบาก" aria-describedby="cTitleError">
                <span class="field__error" id="cTitleError" hidden></span>
            </div>
            <fieldset class="eb-field">
                <legend class="field__label">ประเภทเนื้อหา</legend>
                <div class="qf-chips">
                    <?php foreach (['text' => 'ข้อความ', 'file' => 'ไฟล์', 'video' => 'วิดีโอ', 'link' => 'ลิงก์', 'mixed' => 'ผสม'] as $v => $l): ?>
                        <label class="qf-chip"><input type="radio" name="cType" value="<?= $v ?>"<?= $v === 'text' ? ' checked' : '' ?>><span><?= $l ?></span></label>
                    <?php endforeach; ?>
                </div>
            </fieldset>
            <div class="field" id="cBodyField">
                <label class="field__label" for="cBody">เนื้อหา</label>
                <textarea class="textarea" id="cBody" rows="5" placeholder="พิมพ์เนื้อหา"></textarea>
            </div>
            <div class="field" id="cUrlField" hidden>
                <div class="cv-file" id="cFileWrap" hidden>
                    <span class="field__label" id="cFileLabel">อัปโหลดไฟล์</span>
                    <label class="cv-drop" id="cDrop">
                        <input class="sr-only" id="cFile" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.mov" aria-labelledby="cFileLabel cDropText" aria-describedby="cUrlError cFileNow">
                        <span class="cv-drop__icon" aria-hidden="true"><?= ui_icon('upload', 26) ?></span>
                        <span class="cv-drop__text" id="cDropText"><b>ลากไฟล์มาวางที่นี่ หรือ <u>เลือกไฟล์</u></b><small>PDF, Word, PowerPoint, Excel, รูปภาพ, วิดีโอ MP4/WebM/MOV · ไม่เกิน 50 MB</small></span>
                    </label>
                    <div class="cv-picked" id="cPicked" hidden>
                        <span class="cv-picked__icon" aria-hidden="true" id="cPickedExt"></span>
                        <span class="cv-picked__text"><b id="cPickedName"></b><small id="cPickedMeta"></small></span>
                        <button class="btn btn--secondary btn--sm" type="button" id="cPickedChange">เปลี่ยนไฟล์</button>
                        <button class="cv-picked__remove" type="button" id="cPickedClear" aria-label="เอาไฟล์ออก">✕</button>
                    </div>
                    <p class="cv-filenow" id="cFileNow" hidden></p>
                </div>
                <label class="field__label" for="cUrl" id="cUrlLabel">ลิงก์</label>
                <input class="input" id="cUrl" type="text" inputmode="url" placeholder="https://" aria-describedby="cUrlError">
                <span class="field__error" id="cUrlError" hidden></span>
            </div>
            <div class="field">
                <label class="field__label" for="cDesc">คำอธิบายสั้น ๆ <small>(ไม่บังคับ)</small></label>
                <input class="input" id="cDesc" placeholder="นิสิตเห็นข้อความนี้ในรายการเนื้อหา">
            </div>
            <div class="qf-grid">
                <div class="field">
                    <label class="field__label" for="cSub">หัวข้อรอง</label>
                    <select class="select" id="cSub"><option value="">ไม่ระบุ</option></select>
                </div>
                <div class="field">
                    <span class="field__label">หัวข้อหลัก</span>
                    <span class="cv-cmain" id="cMain">—</span>
                    <span class="qf-hint">เลือกให้อัตโนมัติจากหัวข้อรอง</span>
                </div>
            </div>
            <div class="cv-review">
                <b>ตรวจก่อนบันทึก</b>
                <dl id="cReview"></dl>
            </div>
            <div class="qf-actions">
                <button class="btn btn--ghost" type="button" id="cCancel">ยกเลิก</button>
                <button class="btn btn--secondary" type="submit" data-status="draft">บันทึกร่าง</button>
                <button class="btn btn--primary" type="submit" data-status="published">เผยแพร่ให้นิสิต</button>
            </div>
        </form>
        <?php endif; ?>
        <section class="ed-panel ed-panel--flush">
            <div class="ed-panel__head"><div><h2 id="cvContentTitle">เนื้อหาการเรียน</h2><p>นิสิตเห็นเฉพาะที่เผยแพร่แล้ว</p></div><?php if ($canContent): ?><button class="btn btn--primary btn--sm" type="button" id="cvCNew" data-scope="<?= $contentManager ? 'all' : 'staff' ?>"<?= $contentManager ? '' : ' hidden' ?>>+ เพิ่มเนื้อหา</button><?php endif; ?></div>
            <div class="table-wrap"><table class="table"><thead><tr><th scope="col">เนื้อหา</th><th scope="col">ประเภท</th><th scope="col">หัวข้อ</th><th scope="col">สถานะ</th><th scope="col" class="center">จัดการ</th></tr></thead><tbody id="cvContents"></tbody></table></div>
        </section>
        </div>

        <?php if (isset($tabs['bank'])): ?>
        <?php /* ---------- ข้อสอบ ---------- */ ?>
        <section class="ed-panel ed-panel--flush" role="tabpanel" id="cvPanel-bank" aria-labelledby="cvTab-bank" hidden>
            <div class="ed-panel__head cv-tools">
                <label class="cv-select"><span>บท</span><select class="select" id="cvBankChapter"><option value="">ทุกบท</option></select></label>
                <span class="grow"></span>
                <a class="btn btn--secondary btn--sm" id="cvBankAll" href="#">เปิดในคลังข้อสอบ</a>
                <a class="btn btn--primary btn--sm" id="cvBankNew" href="<?= Security::escape($appUrl) ?>/questions/create">+ เพิ่มข้อสอบ</a>
            </div>
            <div class="table-wrap"><table class="table"><thead><tr><th scope="col">รหัส</th><th scope="col">คำถาม</th><th scope="col">บท</th><th scope="col">ระดับ</th><th scope="col">สถานะ</th></tr></thead><tbody id="cvBank"></tbody></table></div>
            <div class="ex-foot"><span id="cvBankCount" aria-live="polite"></span></div>
        </section>
        <?php endif; ?>

        <?php if (isset($tabs['exams'])): ?>
        <?php /* ---------- ชุดสอบ ---------- */ ?>
        <section class="ed-panel ed-panel--flush" role="tabpanel" id="cvPanel-exams" aria-labelledby="cvTab-exams" hidden>
            <div class="ed-panel__head"><span class="muted" id="cvExamSub"></span><a class="btn btn--primary btn--sm" id="cvExamNew" href="#">+ สร้างชุดสอบของวิชานี้</a></div>
            <div class="table-wrap"><table class="table"><thead><tr><th scope="col">ชุดสอบ</th><th scope="col">เปิด–ปิด</th><th scope="col">สถานะ</th><th scope="col" class="center">ส่งคำตอบ</th><th scope="col" class="center">เฉลี่ย</th><th scope="col" class="center">จัดการ</th></tr></thead><tbody id="cvExams"></tbody></table></div>
        </section>
        <?php endif; ?>
    </div>
</div>

<?php if (Security::hasPermission('course.manage')) { require dirname(__DIR__) . '/includes/enroll-modal.php'; } ?>

<?php /* ---------- ดูเนื้อหา ---------- */ ?>
<div class="modal" id="cvContentModal" role="dialog" aria-modal="true" aria-labelledby="cvContentModalTitle">
    <div class="modal__box">
        <div class="modal__head">
            <div class="grow">
                <h2 id="cvContentModalTitle">เนื้อหา</h2>
                <p class="muted" id="cvContentModalSub"></p>
            </div>
            <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div id="cvContentModalBody"></div>
        <div class="modal__foot"><button class="btn btn--ghost" type="button" data-modal-close>ปิด</button></div>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
