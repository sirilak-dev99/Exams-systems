<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ประชาสัมพันธ์';
$pageScripts = ['/js/pages/admin-news.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div id="adminNews" v-cloak>
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero stu-hero" aria-labelledby="anTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('news', 34) ?></span>
        <div class="greet__text">
            <h1 id="anTitle">ข่าวประชาสัมพันธ์</h1>
            <p>สร้างและเผยแพร่ข่าวให้นิสิต อาจารย์ หรือทุกคนในระบบ</p>
        </div>
        <div v-if="canManage" class="hub-hero__actions">
            <button class="btn btn--primary" type="button" @click="openForm(null, $event.currentTarget)">+ สร้างข่าว</button>
        </div>
    </section>

    <div v-if="error" class="alert alert--danger" role="alert"><b>{{ error }}</b></div>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <div v-if="canManage" class="an-tools">
        <div class="stu-tabs" role="group" aria-label="กรองตามผู้รับ">
            <button v-for="t in tabs" :key="t[0]" class="stu-tab" :class="{ 'is-on': t[0] === target }" type="button" :aria-pressed="String(t[0] === target)" @click="target = t[0]; load()">{{ t[1] }}</button>
        </div>
        <div class="field an-search">
            <label class="sr-only" for="anSearch">ค้นหาข่าว</label>
            <input class="input" id="anSearch" type="search" v-model="q" @input="searchLater" placeholder="ค้นหาหัวข้อหรือเนื้อหา" autocomplete="off">
        </div>
    </div>

    <?php /* ---------- รายการ ---------- */ ?>
    <section aria-label="รายการข่าว">
        <div class="stu-list" aria-live="polite" :aria-busy="loading ? 'true' : null">
            <div v-if="!canManage" class="empty"><b>บัญชีนี้ยังจัดการข่าวไม่ได้</b><span>การสร้างและแก้ไขข่าวต้องมีสิทธิ์ "ตั้งค่าระบบ" ติดต่อผู้ดูแลระบบเพื่อขอสิทธิ์</span></div>
            <div v-else-if="loaded && !items.length" class="empty"><b>{{ target || q.trim() ? 'ไม่พบข่าวตามที่เลือก' : 'ยังไม่มีข่าวประชาสัมพันธ์' }}</b><span>กด "สร้างข่าว" เพื่อเผยแพร่ข่าวแรก</span></div>
            <article v-for="a in items" :key="a.id_announcements" class="card stu-news an-item">
                <div class="stu-news__date" aria-hidden="true"><b>{{ a._d ? a._d.getDate() : '—' }}</b><span>{{ a._d ? months[a._d.getMonth()] + ' ' + String(a._d.getFullYear() + 543).slice(-2) : '' }}</span></div>
                <div class="stu-news__body">
                    <div class="stu-exam__top"><span class="stu-pill" :class="'an-pill--' + (a.target_role || 'all')">ส่งถึง {{ targetLabels[a.target_role] || 'ทุกคน' }}</span></div>
                    <h2 class="stu-news__title">{{ a.title }}</h2>
                    <p class="stu-news__by">{{ a._by }}</p>
                    <p class="stu-news__content is-clamped">{{ a.content || '' }}</p>
                    <ul v-if="a._files.length" class="stu-news__files">
                        <li v-for="(f, i) in a._files" :key="i"><a :href="fileHref(f.file_url)" target="_blank" rel="noopener"><ui-icon name="file" size="18"></ui-icon>{{ f.file_name || 'ไฟล์แนบ' }}</a></li>
                    </ul>
                </div>
                <div class="an-item__actions">
                    <button class="btn btn--secondary btn--sm" type="button" :aria-label="'แก้ไขข่าว ' + a.title" @click="openForm(a, $event.currentTarget)">แก้ไข</button>
                </div>
            </article>
        </div>
    </section>

    <?php /* ---------- ฟอร์มข่าว ---------- */ ?>
    <div v-if="canManage" class="modal" ref="modal" role="dialog" aria-modal="true" aria-labelledby="anModalTitle">
        <form class="modal__box an-form" novalidate @submit.prevent="save">
            <div class="modal__head">
                <div class="grow">
                    <h2 id="anModalTitle">{{ editing ? 'แก้ไขข่าว' : 'สร้างข่าว' }}</h2>
                    <p class="muted">ข่าวจะแสดงในหน้าข่าวและหน้าหลักของผู้รับทันทีที่บันทึก</p>
                </div>
                <button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button>
            </div>
            <div v-if="form.alert" class="alert alert--danger" role="alert"><b>{{ form.alert }}</b></div>
            <div class="field">
                <label class="field__label" for="nTitle">หัวข้อ<span class="req">*</span></label>
                <input class="input" id="nTitle" ref="title" v-model="form.title" maxlength="255" autocomplete="off" aria-describedby="nTitleError" :aria-invalid="form.titleError ? 'true' : null">
                <span class="field__error" id="nTitleError" v-show="form.titleError">{{ form.titleError }}</span>
            </div>
            <fieldset class="an-target">
                <legend class="field__label">ส่งถึง<span class="req">*</span></legend>
                <div class="qf-chips">
                    <label v-for="t in tabs.slice(1)" :key="t[0]" class="qf-chip"><input type="radio" name="nTarget" :value="t[0]" v-model="form.target"><span>{{ t[1] }}</span></label>
                </div>
            </fieldset>
            <div class="field">
                <label class="field__label" for="nContent">เนื้อหา<span class="req">*</span></label>
                <textarea class="textarea" id="nContent" ref="content" v-model="form.content" rows="7" aria-describedby="nContentHint nContentError" :aria-invalid="form.contentError ? 'true' : null"></textarea>
                <small class="field__hint" id="nContentHint">ขึ้นบรรทัดใหม่ได้ตามต้องการ ระบบแสดงเป็นข้อความธรรมดา</small>
                <span class="field__error" id="nContentError" v-show="form.contentError">{{ form.contentError }}</span>
            </div>
            <fieldset class="an-files">
                <legend class="field__label">ไฟล์แนบ</legend>
                <p class="field__hint">ใส่ลิงก์ที่ขึ้นต้นด้วย https:// หรือ path ในระบบที่ขึ้นต้นด้วย /</p>
                <div class="an-files__list">
                    <div v-for="(f, i) in form.files" :key="f.key" class="an-file">
                        <input class="input an-file__name" :ref="'fname' + f.key" v-model="f.file_name" placeholder="ชื่อไฟล์ที่แสดง" maxlength="255" :aria-label="'ชื่อไฟล์แนบที่ ' + (i + 1)" :aria-invalid="f.badName ? 'true' : null">
                        <input class="input an-file__url" :ref="'furl' + f.key" v-model="f.file_url" placeholder="https://… หรือ /uploads/…" maxlength="255" :aria-label="'ลิงก์ไฟล์แนบที่ ' + (i + 1)" :aria-invalid="f.badUrl ? 'true' : null">
                        <button class="an-file__del" type="button" :aria-label="'ลบไฟล์แนบที่ ' + (i + 1)" @click="removeFile(i)">✕</button>
                    </div>
                </div>
                <button class="btn btn--secondary btn--sm" type="button" ref="addFile" @click="addFile(null, true)">+ เพิ่มไฟล์แนบ</button>
            </fieldset>
            <div class="modal__foot au-foot">
                <button v-if="editing" class="btn btn--danger-outline" type="button" :disabled="form.busy" @click="remove">ลบข่าว</button>
                <span class="grow"></span>
                <button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
                <button class="btn btn--primary" type="submit" :disabled="form.busy" :aria-busy="form.busy ? 'true' : null">{{ editing ? 'บันทึกการแก้ไข' : 'เผยแพร่ข่าว' }}</button>
            </div>
        </form>
    </div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
