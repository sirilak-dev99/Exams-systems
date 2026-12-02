<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ข่าวประชาสัมพันธ์';
$pageScripts = ['/js/student.js', '/js/pages/student-news.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero stu-hero" aria-labelledby="snTitle">
    <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="stu-hero__icon" aria-hidden="true"><?= ui_icon('news', 34) ?></span>
    <div class="greet__text">
        <h1 id="snTitle">ข่าวประชาสัมพันธ์</h1>
        <p>ข่าวและประกาศจากคณะ เช่น ตารางสอบ แนวทางการสอบ และการปิดปรับปรุงระบบ</p>
    </div>
</section>

<?php /* ---------- รายการ ---------- */ ?>
<section aria-label="รายการประกาศ" id="snApp" v-cloak>
    <div class="stu-list" aria-live="polite">
        <state-loading v-if="state === 'loading'" rows="3"></state-loading>
        <state-error v-else-if="state === 'error'" :error="error" @retry="load"></state-error>
        <state-empty v-else-if="!items.length" icon="news" title="ยังไม่มีประกาศ" text="ข่าวและประกาศจากคณะจะแสดงที่นี่"></state-empty>
        <template v-else>
            <article v-for="a in items" :key="a.id_announcements" :id="'news-' + a.id_announcements" class="card stu-news" :class="{ 'is-target': a.id_announcements == target }">
                <div class="stu-news__date" aria-hidden="true">
                    <b>{{ a.d ? a.d.getDate() : '—' }}</b>
                    <span>{{ a.d ? months[a.d.getMonth()] + ' ' + String(a.d.getFullYear() + 543).slice(-2) : '' }}</span>
                </div>
                <div class="stu-news__body">
                    <div class="stu-exam__top">
                        <span v-if="a.isNew" class="stu-pill stu-pill--open">ใหม่</span>
                        <span class="stu-pill">{{ a.target_role === 'student' ? 'สำหรับนิสิต' : 'ทุกคน' }}</span>
                    </div>
                    <h2 class="stu-news__title">{{ a.title }}</h2>
                    <p class="stu-news__by">{{ a.by }}</p>
                    <p class="stu-news__content" :class="{ 'is-clamped': a.long && !open[a.id_announcements] }" :id="'news-body-' + a.id_announcements">{{ a.content }}</p>
                    <button v-if="a.long" class="stu-link stu-news__more" type="button" :aria-expanded="String(!!open[a.id_announcements])" :aria-controls="'news-body-' + a.id_announcements" @click="open[a.id_announcements] = !open[a.id_announcements]">{{ open[a.id_announcements] ? 'ย่อ' : 'อ่านต่อ' }}</button>
                    <ul v-if="a.files.length" class="stu-news__files">
                        <li v-for="(f, i) in a.files" :key="i">
                            <a :href="f.href" target="_blank" rel="noopener"><ui-icon name="file" size="18"></ui-icon>{{ f.file_name || 'ไฟล์แนบ' }}</a>
                        </li>
                    </ul>
                </div>
            </article>
        </template>
    </div>
</section>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
