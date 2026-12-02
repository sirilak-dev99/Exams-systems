<?php
// ---------- หน้าข้อสอบ ----------
if (isset($_GET['view'])) {
    require __DIR__ . '/view.php';
    return;
}

// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'คลังข้อสอบ';
$pageScripts = ['/js/pages/questions.js'];
require dirname(__DIR__) . '/includes/header.php';

?>
<?php /* ---------- แบนเนอร์ ---------- */ ?>
<section class="greet hub-hero" aria-label="คลังข้อสอบ">
    <svg class="hub-hero__deco qb-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><ellipse cx="260" cy="70" rx="56" ry="18" fill="#FFFFFF" fill-opacity=".9"/><path d="M204 70v70c0 10 25 18 56 18s56-8 56-18V70c0 10-25 18-56 18s-56-8-56-18z" fill="#FFF2B2"/><path d="M204 104c0 10 25 18 56 18s56-8 56-18" stroke="#FFFFFF" stroke-width="4" fill="none"/><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
    <span class="dash-hero__icon"><?= ui_icon('bank', 64) ?></span>
    <div class="greet__text">
        <h1>คลังข้อสอบ</h1>
        <p>จัดเก็บ ค้นหา และจัดการข้อสอบแยกตามรายวิชาและบท</p>
    </div>
    <div class="hub-hero__actions">
        <a class="btn btn--primary" href="<?= Security::escape($appUrl) ?>/questions/create">+ เพิ่มข้อสอบ</a>
        <a class="btn btn--secondary" href="<?= Security::escape($appUrl) ?>/import/questions"><?= ui_icon('upload', 20) ?> นำเข้าข้อสอบ</a>
    </div>
</section>

<div class="vue-page" id="qbApp" v-cloak>
<?php /* ---------- ตัวกรอง ---------- */ ?>
<section class="card qb-filters" aria-label="ตัวกรองข้อสอบ">
    <label v-for="x in filterDefs" :key="x.key" class="qb-filter" :for="x.id">
        <span class="qb-filter__icon" aria-hidden="true"><ui-icon :name="x.icon" :size="22"></ui-icon></span>
        <span class="qb-filter__text">
            <b>{{ x.label }}</b>
            <select :id="x.id" v-model="f[x.key]" :disabled="x.key === 'chapter' && !chapterOptions.length" @change="filterChanged(x.key)">
                <option value="">ทั้งหมด</option>
                <option v-for="o in options[x.key]" :key="o[0]" :value="o[0]">{{ o[1] }}</option>
            </select>
        </span>
    </label>
    <label class="qb-search">
        <?= ui_icon('search', 20) ?>
        <span class="sr-only">ค้นหาข้อสอบ</span>
        <input type="search" id="qbSearch" ref="search" v-model="f.q" @input="filterChanged('q')" placeholder="ค้นหาด้วยข้อความหรือรหัส" autocomplete="off">
    </label>
    <button v-if="filtersActive" class="btn btn--secondary qb-reset" type="button" @click="resetFilters"><?= ui_icon('refresh', 18) ?> ล้างตัวกรอง</button>
</section>

<?php /* ---------- สรุป ---------- */ ?>
<section class="card qb-stats" aria-label="สรุปจำนวนข้อสอบ">
    <button v-for="s in statDefs" :key="s.key" class="qb-stat" :class="s.mod" type="button" :aria-pressed="String(f.status === s.filter)" :aria-label="'แสดง' + s.label" @click="f.status = s.filter; filterChanged('status')">
        <span class="qb-stat__icon" aria-hidden="true"><ui-icon :name="s.icon" :size="24"></ui-icon></span>
        <span><small>{{ s.label }}</small><b><span>{{ ready ? counts[s.key].toLocaleString('th-TH') : '—' }}</span> ข้อ</b></span>
    </button>
</section>

<?php /* ---------- เลือกหลายข้อ ---------- */ ?>
<div v-if="selectedIds.length" class="qb-bulk" role="region" aria-label="เลือกหลายข้อ">
    <b>เลือกแล้ว {{ selectedIds.length.toLocaleString('th-TH') }} ข้อ</b>
    <button class="btn qb-bulk__btn qb-bulk__btn--solid" type="button" :disabled="bulkBusy" @click="bulk('published')">เผยแพร่</button>
    <button class="btn qb-bulk__btn" type="button" :disabled="bulkBusy" @click="bulk('archived')">เก็บถาวร</button>
    <button class="btn qb-bulk__btn" type="button" :disabled="bulkBusy" @click="selected = {}">ยกเลิกการเลือก</button>
</div>

<div v-if="alert" class="alert alert--danger qb-new-alert" role="alert"><b>{{ alert }}</b></div>

<?php /* ---------- รายการ ---------- */ ?>
<section class="card card--flush">
    <div class="table-wrap">
        <table class="table qb-table">
            <thead>
                <tr>
                    <th scope="col" class="qb-table__check"><input type="checkbox" aria-label="เลือกทั้งหมดในหน้านี้" :checked="shown.length > 0 && shown.every(isSelected)" @change="selectPage($event.target.checked)"></th>
                    <th scope="col">รหัสข้อสอบ</th>
                    <th scope="col">ตัวอย่างข้อความโจทย์</th>
                    <th scope="col">รายวิชา / บท</th>
                    <th scope="col">ประเภท</th>
                    <th scope="col">ระดับ Bloom</th>
                    <th scope="col" class="num">คะแนน</th>
                    <th scope="col">สถานะ</th>
                    <th scope="col" class="center">จัดการ</th>
                </tr>
            </thead>
            <tbody>
                <tr v-if="loadError"><td colspan="9"><div class="alert alert--danger" role="alert"><b>{{ loadError }}</b></div></td></tr>
                <tr v-else-if="!ready"><td colspan="9"><div class="empty"><b>กำลังโหลด…</b></div></td></tr>
                <tr v-else-if="!filtered.length"><td colspan="9"><div class="empty"><b>{{ questions.length ? 'ไม่พบข้อสอบตามตัวกรอง' : 'ยังไม่มีข้อสอบในคลัง' }}</b></div></td></tr>
                <tr v-for="q in shown" :key="q.id_questions" :data-id="q.id_questions" :class="{ 'is-new': String(q.id_questions) === flashId }">
                    <td class="qb-table__check"><input type="checkbox" :checked="isSelected(q)" :aria-label="'เลือก ' + code(q.id_questions)" @change="toggleSelect(q, $event.target.checked)"></td>
                    <td class="qb-code nowrap">{{ code(q.id_questions) }}</td>
                    <td class="qb-table__text">
                        <span v-if="q.scenario_id" class="qb-scenario">สถานการณ์ {{ scenarioCode(q) }} · {{ q.scenario_sort_order || '?' }}/{{ scenarioCount[q.scenario_id] }}</span>
                        <span class="qb-clamp">{{ q.text }}</span>
                    </td>
                    <td class="qb-table__where">
                        <b>{{ courses[q.courses_id] ? courses[q.courses_id].code : 'central' }}</b>
                        <small>{{ whereText(q) }}</small>
                    </td>
                    <td><span class="qb-pill" :class="'qb-pill--' + q.type">{{ typeLabels[q.type] || q.type }}</span></td>
                    <td><span class="qb-pill" :class="'qb-bloom--' + bloomKey(q.bloom_levels_code)">{{ bloomLabels[bloomKey(q.bloom_levels_code)] || q.bloom_levels_code }}</span></td>
                    <td class="center">{{ score(q) }}</td>
                    <td><span class="badge" :class="'ex-status--' + q.status">{{ statusLabels[q.status] || q.status }}</span></td>
                    <td class="qb-actions">
                        <a class="qb-act" :href="$url('/questions?view=' + encodeURIComponent(q.id_questions))" :aria-label="'ดู ' + code(q.id_questions)" title="ดูข้อสอบ"><ui-icon name="eye" :size="20"></ui-icon></a>
                        <a class="qb-act" :href="$url('/questions/create?edit=' + encodeURIComponent(q.id_questions))" :aria-label="'แก้ไข ' + code(q.id_questions)" title="แก้ไข"><ui-icon name="pencil" :size="20"></ui-icon></a>
                        <button class="qb-act" type="button" :aria-label="'เมนูเพิ่มเติม ' + code(q.id_questions)" aria-haspopup="menu" aria-expanded="false" @click="openMenu($event.currentTarget, q)"><ui-icon name="more" :size="20"></ui-icon></button>
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
    <div class="ex-foot">
        <span aria-live="polite">{{ footText }}</span>
        <nav class="pager" aria-label="เลือกหน้า">
            <button class="pager__btn" type="button" :disabled="page <= 1" aria-label="หน้าก่อนหน้า" @click="page--">‹</button>
            <button v-for="i in pages" :key="i" class="pager__btn" :class="{ 'is-current': i === page }" type="button" :aria-current="i === page ? 'page' : null" :aria-label="'หน้า ' + i" @click="page = i">{{ i }}</button>
            <button class="pager__btn" type="button" :disabled="page >= pages" aria-label="หน้าถัดไป" @click="page++">›</button>
        </nav>
    </div>
    <div class="ex-legend">
        <b>ปุ่มในคอลัมน์จัดการ:</b>
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('eye', 16) ?></i> ดูข้อสอบ</span>
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('pencil', 16) ?></i> แก้ไข</span>
        <span><i class="qb-act qb-act--mini" aria-hidden="true"><?= ui_icon('more', 16) ?></i> คัดลอก · เผยแพร่/เก็บถาวร · ประวัติฉบับ</span>
    </div>
</section>

<?php /* ---------- เมนูเพิ่มเติม ---------- */ ?>
<pop-menu ref="menu">
    <template v-if="menuQ">
        <button type="button" role="menuitem" @click="copy(menuQ)"><?= ui_icon('copy', 18) ?> คัดลอกเป็นข้อใหม่</button>
        <button type="button" role="menuitem" @click="toggleStatus(menuQ)"><?= ui_icon('check', 18) ?> <span>{{ menuQ.status === 'published' ? 'เก็บถาวร' : 'เผยแพร่' }}</span></button>
        <button type="button" role="menuitem" @click="showVersions(menuQ)"><?= ui_icon('log', 18) ?> ดูประวัติฉบับ</button>
        <button type="button" role="menuitem" class="is-danger" @click="remove(menuQ)"><?= ui_icon('trash', 18) ?> ลบข้อสอบ</button>
    </template>
</pop-menu>

<?php /* ---------- ประวัติฉบับ ---------- */ ?>
<div class="modal" ref="versionModal" role="dialog" aria-modal="true" aria-labelledby="qbVersionTitle">
    <div class="modal__box">
        <div class="modal__head">
            <div class="grow">
                <h2 id="qbVersionTitle">ประวัติฉบับ{{ ver.q ? ' · ' + code(ver.q.id_questions) : '' }}</h2>
                <p class="muted">แก้ข้อที่เคยใช้สอบแล้ว ระบบเก็บเป็นฉบับใหม่ ชุดสอบเดิมยังใช้ฉบับเดิม</p>
            </div>
            <button class="modal__close" type="button" ref="versionClose" data-modal-close aria-label="ปิด">✕</button>
        </div>
        <div aria-live="polite">
            <p v-if="ver.state === 'loading'" class="muted">กำลังโหลด…</p>
            <div v-else-if="ver.state === 'error'" class="alert alert--danger"><b>{{ ver.error }}</b></div>
            <p v-else-if="!ver.list.length" class="muted">ยังไม่มีประวัติฉบับ</p>
            <ul v-else class="qb-versions">
                <li v-for="(v, i) in ver.list" :key="v.version_no">
                    <div class="qb-versions__head">
                        <b>ฉบับที่ {{ v.version_no }}</b>
                        <span v-if="i === 0" class="badge ex-status--published">ฉบับล่าสุด</span>
                        <span class="muted">{{ thaiDateTime(v.created_at) }}</span>
                    </div>
                    <span class="muted">{{ versionText(v) }}</span>
                </li>
            </ul>
        </div>
        <div class="modal__foot">
            <a class="btn btn--secondary" :href="ver.q ? $url('/questions/create?edit=' + encodeURIComponent(ver.q.id_questions)) : '#'"><?= ui_icon('pencil', 18) ?> สร้างฉบับใหม่</a>
            <button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>
        </div>
    </div>
</div>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
