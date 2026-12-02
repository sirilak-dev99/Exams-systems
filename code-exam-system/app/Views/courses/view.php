<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'จัดการรายวิชา';
$pageTitle   = 'รายละเอียดรายวิชา';
$pageScripts = ['/vendor/vue/vue.global.prod.js', '/js/pages/course-topics.js', '/js/pages/course-view.js'];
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
if (Security::hasPermission('question.manage')) {
    $tabs['bank'] = ['ข้อสอบ', 'bank'];
}
if (Security::hasPermission('exam.manage')) {
    $tabs['exams'] = ['ชุดสอบ', 'clip'];
}
?>
<div class="cv" id="courseView" data-offering="<?= $offeringId ?>" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>">
    <nav class="qf-trail" aria-label="ตำแหน่ง"><a href="<?= Security::escape($appUrl) ?>/courses">← จัดการรายวิชา</a> › <span id="cvCrumb">รายละเอียดรายวิชา</span></nav>
    <div class="alert alert--danger" id="cvError" role="alert" hidden><b></b></div>

    <div id="cvBody" hidden>
        <?php /* ---------- หัวรายวิชา ---------- */ ?>
        <section class="ed-panel cv-hero">
            <div class="ed-hero__top">
                <div class="ed-hero__text">
                    <h1><span id="cvTitle"></span> <span class="badge" id="cvStatus"></span></h1>
                    <p id="cvMeta"></p>
                </div>
                <?php if (Security::hasPermission('course.manage')): ?>
                    <div class="ed-hero__actions"><a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/courses?edit=<?= $offeringId ?>"><?= ui_icon('pencil', 18) ?> แก้ไขรายวิชา</a></div>
                <?php endif; ?>
            </div>
            <div class="ed-stats">
                <div><b id="cvStatStudents">—</b><span>นิสิต</span></div>
                <div><b id="cvStatSections">—</b><span>กลุ่มเรียน</span></div>
                <div><b id="cvStatTopics">—</b><span id="cvStatTopicsLabel">หัวข้อหลัก</span></div>
                <div><b id="cvStatBank">—</b><span>ข้อสอบในคลัง</span></div>
            </div>
            <div class="cv-tabbar" id="cvTabbar">
                <button class="cv-tabbar__nav cv-tabbar__nav--prev" type="button" data-scroll="-1" aria-label="เลื่อนแท็บไปทางซ้าย" tabindex="-1" hidden><?= ui_icon('chev', 18) ?></button>
                <div class="cv-tabs" role="tablist" aria-label="ข้อมูลรายวิชา" id="cvTabs">
                    <?php foreach ($tabs as $key => [$label, $icon]): ?>
                        <button type="button" role="tab" id="cvTab-<?= $key ?>" aria-controls="cvPanel-<?= $key ?>" aria-selected="false" tabindex="-1" data-tab="<?= $key ?>"><?= ui_icon($icon, 18) ?><span><?= Security::escape($label) ?></span></button>
                    <?php endforeach; ?>
                </div>
                <button class="cv-tabbar__nav cv-tabbar__nav--next" type="button" data-scroll="1" aria-label="เลื่อนแท็บไปทางขวา" tabindex="-1" hidden><?= ui_icon('chev', 18) ?></button>
            </div>
        </section>

        <?php /* ---------- ภาพรวม ---------- */ ?>
        <section class="ed-panel" role="tabpanel" id="cvPanel-overview" aria-labelledby="cvTab-overview" hidden>
            <dl class="cv-facts" id="cvFacts"></dl>
            <p class="qf-hint">รหัส ชื่อ และกลุ่มวิชาแก้ได้ที่งานวิชาการ · บท หัวข้อ เนื้อหา และผู้สอนแก้ได้โดยผู้มีสิทธิ์จัดการรายวิชา</p>
        </section>

        <?php /* ---------- ผู้สอน ---------- */ ?>
        <section class="ed-panel ed-panel--flush" role="tabpanel" id="cvPanel-staff" aria-labelledby="cvTab-staff" hidden>
            <div class="ed-panel__head"><h2 id="cvStaffTitle">ผู้สอนในรายวิชา</h2><a class="btn btn--secondary btn--sm" data-manage="edit" href="#" hidden>จัดการผู้สอน</a></div>
            <div class="table-wrap"><table class="table"><thead><tr><th scope="col">ชื่อ</th><th scope="col">อีเมล</th><th scope="col">กลุ่มเรียน</th><th scope="col">บทบาท</th></tr></thead><tbody id="cvStaff"></tbody></table></div>
        </section>

        <?php /* ---------- กลุ่มเรียน ---------- */ ?>
        <section class="ed-panel ed-panel--flush" role="tabpanel" id="cvPanel-sections" aria-labelledby="cvTab-sections" hidden>
            <div class="ed-panel__head"><h2 id="cvSecTitle">กลุ่มเรียน</h2><a class="btn btn--secondary btn--sm" data-manage href="#" hidden>จัดการกลุ่มเรียน</a></div>
            <div class="table-wrap"><table class="table"><thead><tr><th scope="col">กลุ่มเรียน</th><th scope="col">ผู้สอน</th><th scope="col" class="center">ลงทะเบียน</th><th scope="col" class="center">ถอน</th><th scope="col" class="center">จัดการ</th></tr></thead><tbody id="cvSections"></tbody></table></div>
            <p class="qf-hint cv-note">นิสิตเข้ากลุ่มเรียนโดยงานวิชาการหรือแอดมิน</p>
        </section>

        <?php /* ---------- นิสิต ---------- */ ?>
        <section class="ed-panel ed-panel--flush" role="tabpanel" id="cvPanel-students" aria-labelledby="cvTab-students" hidden>
            <div class="ed-panel__head cv-tools">
                <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหานิสิต</span><input type="search" id="cvStuSearch" placeholder="ค้นหารหัสหรือชื่อนิสิต" autocomplete="off"></label>
                <label class="cv-select"><span>กลุ่ม</span><select class="select" id="cvStuSection"><option value="">ทุกกลุ่ม</option></select></label>
                <label class="cv-select"><span>สถานะ</span><select class="select" id="cvStuStatus"><option value="">ทั้งหมด</option><option value="enrolled">ลงทะเบียน</option><option value="dropped">ถอน</option></select></label>
            </div>
            <div class="table-wrap"><table class="table"><thead><tr><th scope="col">รหัสนิสิต</th><th scope="col">ชื่อ-สกุล</th><th scope="col">อีเมล</th><th scope="col">กลุ่ม</th><th scope="col">สถานะการลงทะเบียน</th></tr></thead><tbody id="cvStudents"></tbody></table></div>
            <div class="ex-foot"><span id="cvStuCount" aria-live="polite"></span></div>
        </section>

        <?php /* ---------- หัวข้อหลักและหัวข้อรอง ---------- */ ?>
        <?php $topicManager = Security::hasPermission('course.manage'); ?>
        <?php $canTopic = $topicManager || Security::hasAnyRole(['teacher', 'instructor']); ?>
        <section class="ed-panel" role="tabpanel" id="cvPanel-topics" aria-labelledby="cvTab-topics" hidden>
            <div class="cv-two">
                <?php /* ---------- Vue: course-topics.js ---------- */ ?>
                <div class="cv-topics" id="cvTopicsApp" data-scope="<?= $topicManager ? 'all' : ($canTopic ? 'staff' : 'none') ?>" v-cloak>
                    <div class="cv-topics__head">
                        <div>
                            <h2>หัวข้อหลัก และหัวข้อรอง</h2>
                            <p class="qf-hint">ใช้ผูกกับข้อสอบและเนื้อหาการเรียน</p>
                        </div>
                        <button v-if="canAdd" ref="newBtn" class="btn btn--primary btn--sm" type="button" @click="openForm(null)">+ เพิ่มหัวข้อหลัก</button>
                    </div>

                    <div class="tree-tools cv-topics__tools">
                        <button type="button" :disabled="!anyClosed" @click="setAll(true)">ขยายทั้งหมด</button>
                        <button type="button" :disabled="!anyOpen" @click="setAll(false)">ยุบทั้งหมด</button>
                    </div>

                    <form v-if="form.open" ref="form" class="cv-topic-form" novalidate @submit.prevent="submit">
                        <h3>{{ form.parent ? 'เพิ่มหัวข้อรองใต้ ' + form.parent.code + ' ' + form.parent.name : 'เพิ่มหัวข้อหลัก' }}</h3>
                        <div v-if="form.alert" class="alert alert--danger" role="alert"><b>{{ form.alert }}</b></div>
                        <div class="cv-topic-form__grid">
                            <div class="field">
                                <label class="field__label" for="tCode">รหัสหัวข้อ</label>
                                <input class="input" id="tCode" ref="code" v-model.trim="form.code" maxlength="20" placeholder="เช่น M1 หรือ M1.1" autocomplete="off" aria-describedby="tCodeError" :aria-invalid="form.errors.code ? 'true' : null">
                                <span v-if="form.errors.code" class="field__error" id="tCodeError">{{ form.errors.code }}</span>
                            </div>
                            <div class="field">
                                <label class="field__label" for="tName">ชื่อหัวข้อ</label>
                                <input class="input" id="tName" ref="name" v-model.trim="form.name" maxlength="150" placeholder="เช่น การประเมินภาวะสุขภาพ" autocomplete="off" aria-describedby="tNameError" :aria-invalid="form.errors.name ? 'true' : null">
                                <span v-if="form.errors.name" class="field__error" id="tNameError">{{ form.errors.name }}</span>
                            </div>
                        </div>
                        <div class="field">
                            <label class="field__label" for="tDesc">คำอธิบาย <small>(ไม่บังคับ)</small></label>
                            <input class="input" id="tDesc" v-model.trim="form.desc" autocomplete="off">
                        </div>
                        <div class="qf-actions">
                            <button class="btn btn--ghost" type="button" @click="closeForm">ยกเลิก</button>
                            <button class="btn btn--primary" type="submit" :disabled="form.saving">{{ form.saving ? 'กำลังบันทึก…' : 'บันทึกหัวข้อ' }}</button>
                        </div>
                    </form>

                    <ul class="cv-tree">
                        <li v-if="!concepts.length" class="qf-hint">ยังไม่มีหัวข้อ<template v-if="canAdd"> กด “+ เพิ่มหัวข้อหลัก” เพื่อเริ่ม</template></li>
                        <li v-for="m in concepts" :key="m.id_main_concepts" class="cv-tree__group">
                            <div class="cv-tree__main cv-tree__row">
                                <button class="tree-toggle" type="button" :disabled="!m.subs.length" :aria-expanded="String(isOpen(m))" :aria-controls="'cvSubs-' + m.id_main_concepts" :aria-label="'แสดงหรือซ่อนหัวข้อรองของ ' + m.code + ' ' + m.name" @click="toggle(m)">
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
                                </button>
                                <div class="cv-tree__text">
                                    <b><span class="cv-tree__code">{{ m.code }}</span> {{ m.name }}</b>
                                    <span class="muted">{{ m.subs.length }} หัวข้อรอง</span>
                                </div>
                                <button v-if="canAdd" class="btn btn--secondary btn--sm" type="button" :aria-label="'เพิ่มหัวข้อรองใต้ ' + m.code + ' ' + m.name" @click="openForm(m)">+ หัวข้อรอง</button>
                            </div>
                            <div class="tree-fold" :class="{ 'is-collapsed': !isOpen(m) }" :id="'cvSubs-' + m.id_main_concepts">
                                <ul class="cv-tree__subs">
                                    <li v-for="s in m.subs" :key="s.id_sub_concepts" class="cv-tree__sub">
                                        <span><span class="cv-tree__code cv-tree__code--sub">{{ s.code }}</span> {{ s.name }}</span>
                                    </li>
                                </ul>
                            </div>
                        </li>
                    </ul>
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
        <?php if (Security::hasPermission('course.manage')): ?>
        <form class="ed-panel cv-cform" id="cvCForm" novalidate hidden>
            <h2>เพิ่มเนื้อหาการเรียน</h2>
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
                <label class="field__label" for="cUrl" id="cUrlLabel">ลิงก์</label>
                <input class="input" id="cUrl" type="url" placeholder="https://" aria-describedby="cUrlError">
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
            <div class="ed-panel__head"><div><h2 id="cvContentTitle">เนื้อหาการเรียน</h2><p>นิสิตเห็นเฉพาะที่เผยแพร่แล้ว</p></div><?php if (Security::hasPermission('course.manage')): ?><button class="btn btn--primary btn--sm" type="button" id="cvCNew">+ เพิ่มเนื้อหา</button><?php endif; ?></div>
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
