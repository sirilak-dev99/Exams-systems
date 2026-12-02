<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'จัดการรายวิชา';
$pageTitle   = 'จัดการรายวิชา';
$pageScripts = ['/js/pages/courses-mine.js'];
require dirname(__DIR__) . '/includes/header.php';

$scopeAll = Security::hasAnyRole(['admin', 'academic_staff']);
?>
<div id="myCourses" data-user="<?= (int)($authUser['id_users'] ?? 0) ?>" data-scope="<?= $scopeAll ? 'all' : 'mine' ?>" v-cloak>
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-label="จัดการรายวิชา">
        <svg class="hub-hero__deco cm-hero__deco" aria-hidden="true" width="460" height="180" viewBox="0 0 460 180"><path d="M30 150c-6-40 14-74 52-86-6 38-24 70-52 86z" fill="#FFF2B2"/><path d="M60 156c4-34 30-58 64-60-10 32-34 54-64 60z" fill="#C9DBF0"/><path d="M150 120c40-14 80-14 110 4v34c-30-16-70-16-110-4z" fill="#FFFFFF" fill-opacity=".85"/><path d="M370 120c-40-14-80-14-110 4v34c30-16 70-16 110-4z" fill="#FFFFFF" fill-opacity=".85"/><path d="M146 156c40-12 80-12 114 6 34-18 74-18 114-6v8H146z" fill="#C9DBF0"/><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="dash-hero__icon"><svg width="72" height="72" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 5c2.9-1.6 6-1.6 9 .3V20.5c-3-1.9-6.1-1.9-9-.3z" fill="currentColor"/><path d="M21.5 5c-2.9-1.6-6-1.6-9 .3V20.5c3-1.9 6.1-1.9 9-.3z" fill="currentColor"/></svg></span>
        <div class="greet__text">
            <h1>จัดการรายวิชา</h1>
            <p><?= $scopeAll ? 'ดูแลรายวิชาที่เปิดสอนทั้งหมด และจัดการข้อมูลที่เกี่ยวข้อง' : 'ดูแลรายวิชาที่ท่านรับผิดชอบ และจัดการข้อมูลที่เกี่ยวข้อง' ?></p>
        </div>
    </section>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters cm-filters" aria-label="ตัวกรองรายวิชา">
        <label class="qb-search">
            <?= ui_icon('search', 20) ?>
            <span class="sr-only">ค้นหารายวิชา</span>
            <input type="search" id="cmSearch" ref="search" v-model="f.q" @input="page = 1" placeholder="ค้นหารหัสวิชาหรือชื่อรายวิชา" autocomplete="off">
        </label>
        <label v-for="x in filterDefs" :key="x.key" v-show="x.key !== 'program' || showProgram" class="qb-filter" :for="x.id">
            <span class="qb-filter__icon" aria-hidden="true"><ui-icon :name="x.icon" :size="22"></ui-icon></span>
            <span class="qb-filter__text">
                <b>{{ x.label }}</b>
                <select :id="x.id" v-model="f[x.key]" @change="page = 1"><option value="">ทั้งหมด</option><option v-for="o in options[x.key]" :key="o[0]" :value="o[0]">{{ o[1] }}</option></select>
            </span>
        </label>
        <button class="btn btn--secondary cm-reset" type="button" @click="reset"><?= ui_icon('refresh', 18) ?> ล้างตัวกรอง</button>
    </section>

    <?php /* ---------- รายการ ---------- */ ?>
    <section class="card card--flush">
        <div class="card__head ex-head cm-head">
            <h2><?= ui_icon('school', 24) ?> {{ scopeAll ? 'รายการรายวิชาที่เปิดสอน' : 'รายการรายวิชาของอาจารย์' }}</h2>
            <span class="muted" aria-live="polite">{{ loading ? '' : 'พบทั้งหมด ' + rows.length + ' รายวิชา' }}</span>
        </div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead>
                    <tr>
                        <th scope="col">รหัสวิชา</th>
                        <th scope="col">ชื่อรายวิชา</th>
                        <th v-if="showProgram" scope="col">หลักสูตร</th>
                        <th scope="col">ปีการศึกษา / ภาค</th>
                        <th scope="col">กลุ่มเรียน</th>
                        <th scope="col" class="center">จำนวนนิสิต</th>
                        <th scope="col">สถานะ</th>
                        <th scope="col" class="center">จัดการ</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-if="!filtered.length"><td colspan="8"><div :class="error ? 'alert alert--danger' : 'empty'"><b>{{ emptyText }}</b></div></td></tr>
                    <tr v-for="r in shown" :key="r.offering.id_course_offerings">
                        <td class="cm-code"><span class="cm-code__chip">{{ r.offering.course_code }}</span></td>
                        <td class="cm-name"><span class="block">{{ r.offering.course_name }}</span><small v-if="r.role" class="muted">{{ roleLabels[r.role] || r.role }}</small></td>
                        <td v-if="showProgram">{{ r.program || '—' }}</td>
                        <td class="nowrap">{{ r.offering.term_no }}/{{ r.offering.academic_year }}</td>
                        <td class="cm-secs"><span v-for="s in r.sections" :key="s.id_sections" class="cm-sec-chip">กลุ่ม {{ s.section_no }}</span><template v-if="!r.sections.length">—</template></td>
                        <td class="center"><span class="cm-count">{{ r.students }}</span></td>
                        <td><span class="badge" :class="'ex-status--' + (statusClass[r.offering.status] || 'archived')">{{ statusLabels[r.offering.status] || r.offering.status }}</span></td>
                        <td class="qb-actions">
                            <a class="qb-act" :href="offeringUrl(r)" :aria-label="'ดูรายละเอียด ' + label(r)" title="ดูรายละเอียด"><ui-icon name="eye" :size="20"></ui-icon></a>
                            <a class="qb-act" :href="offeringUrl(r) + '#students'" :aria-label="'รายชื่อนิสิต ' + label(r)" title="รายชื่อนิสิต"><ui-icon name="users" :size="20"></ui-icon></a>
                            <a v-if="canEdit" class="qb-act" :href="$url('/courses?edit=' + encodeURIComponent(r.offering.id_course_offerings))" :aria-label="'แก้ไขรายวิชา ' + label(r)" title="แก้ไขรายวิชา"><ui-icon name="gear" :size="20"></ui-icon></a>
                            <button v-else class="qb-act" type="button" disabled :aria-label="'แก้ไขรายวิชา ' + label(r) + ' (เฉพาะเจ้าหน้าที่วิชาการ)'" title="แก้ไขรายวิชาได้เฉพาะเจ้าหน้าที่วิชาการ"><ui-icon name="gear" :size="20"></ui-icon></button>
                            <button class="qb-act" type="button" :aria-label="'เมนูเพิ่มเติม ' + label(r)" aria-haspopup="menu" aria-expanded="false" @click="openMenu($event.currentTarget, r)"><ui-icon name="more" :size="20"></ui-icon></button>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div class="ex-foot">
            <span aria-live="polite">{{ filtered.length ? 'แสดง ' + (start + 1) + ' – ' + (start + shown.length) + ' จาก ' + filtered.length + ' รายการ' : '' }}</span>
            <nav class="pager" aria-label="เลือกหน้า" v-if="!loading">
                <button class="pager__btn" type="button" :disabled="current <= 1" aria-label="หน้าก่อนหน้า" @click="page = current - 1">‹</button>
                <button v-for="i in pages" :key="i" class="pager__btn" :class="{ 'is-current': i === current }" type="button" :aria-label="'หน้า ' + i" :aria-current="i === current ? 'page' : null" @click="page = i">{{ i }}</button>
                <button class="pager__btn" type="button" :disabled="current >= pages" aria-label="หน้าถัดไป" @click="page = current + 1">›</button>
            </nav>
        </div>
        <div class="ex-legend">
            <b>ปุ่มในคอลัมน์จัดการ:</b>
            <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('eye', 16) ?></i> ดูรายละเอียด</span>
            <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('users', 16) ?></i> รายชื่อนิสิต</span>
            <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('gear', 16) ?></i> แก้ไขรายวิชา</span>
            <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('more', 16) ?></i> เมนูอื่น ๆ</span>
        </div>
    </section>

    <?php /* ---------- เมนูเพิ่มเติม ---------- */ ?>
    <pop-menu ref="menu">
        <template v-if="menuRow">
            <a role="menuitem" :href="$url('/questions?course=' + encodeURIComponent(menuRow.offering.courses_id))"><?= ui_icon('bank', 18) ?> ข้อสอบของวิชานี้</a>
            <a role="menuitem" :href="$url('/exams?course=' + encodeURIComponent(menuRow.offering.courses_id))"><?= ui_icon('clip', 18) ?> ชุดสอบของวิชานี้</a>
            <a role="menuitem" :href="offeringUrl(menuRow) + '#contents'"><?= ui_icon('file', 18) ?> เนื้อหาการเรียน</a>
            <a role="menuitem" href="#" data-go="export" @click.prevent="exportStudents(menuRow)"><?= ui_icon('users', 18) ?> ส่งออกรายชื่อนิสิต (CSV)</a>
            <a v-if="menuRow.offering.status === 'open' && $can('exam.manage')" role="menuitem" :href="$url('/exams/create?offering=' + encodeURIComponent(menuRow.offering.id_course_offerings))"><?= ui_icon('file-plus', 18) ?> สร้างชุดสอบให้วิชานี้</a>
        </template>
    </pop-menu>
</div>

<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
