<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'บันทึกการใช้งาน';
$pageTitle   = 'บันทึกการใช้งาน';
$pageScripts = ['/js/pages/admin-audit.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="rh" id="adminAudit" v-cloak>
    <?php /* ---------- หัวข้อ ---------- */ ?>
    <section class="ed-panel au-head" aria-labelledby="auTitle">
        <div>
            <h1 id="auTitle">บันทึกการใช้งาน</h1>
            <p class="muted">ทุกการทำรายการสำคัญในระบบ · เพิ่มได้อย่างเดียว แก้หรือลบไม่ได้</p>
        </div>
        <button class="btn btn--secondary" type="button" @click="exportCsv"><?= ui_icon('upload', 18) ?> ส่งออก CSV</button>
    </section>

    <?php /* ---------- ตัวกรอง ---------- */ ?>
    <section class="card qb-filters au-filters" aria-label="ตัวกรองบันทึกการใช้งาน">
        <label class="qb-filter" for="auFrom">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
            <span class="qb-filter__text"><b>ตั้งแต่วันที่</b><input type="date" id="auFrom" v-model="f.from"></span>
        </label>
        <label class="qb-filter" for="auTo">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('calendar', 22) ?></span>
            <span class="qb-filter__text"><b>ถึงวันที่</b><input type="date" id="auTo" v-model="f.to"></span>
        </label>
        <label class="qb-filter" for="auType">
            <span class="qb-filter__icon" aria-hidden="true"><?= ui_icon('file', 22) ?></span>
            <span class="qb-filter__text"><b>ประเภท</b><select id="auType" v-model="f.type"><option value="">ทุกประเภท</option><option v-for="t in types" :key="t" :value="t">{{ typeLabel(t) }}</option></select></span>
        </label>
        <label class="qb-search"><?= ui_icon('search', 20) ?><span class="sr-only">ค้นหาผู้ทำรายการ</span><input type="search" v-model="f.term" placeholder="ชื่อหรืออีเมลผู้ทำรายการ" autocomplete="off"></label>
    </section>
    <div v-if="error" class="alert alert--danger" role="alert"><b>{{ error }}</b></div>

    <?php /* ---------- ตาราง ---------- */ ?>
    <section class="card card--flush" aria-labelledby="auListTitle">
        <div class="card__head ex-head"><h2 id="auListTitle"><?= ui_icon('log', 24) ?> รายการ</h2></div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead><tr><th scope="col">เวลา</th><th scope="col">ผู้ทำ</th><th scope="col">ประเภท</th><th scope="col">รายการ</th><th scope="col">ค่าเดิม → ค่าใหม่</th><th scope="col">เหตุผล</th></tr></thead>
                <tbody>
                    <tr v-if="loading"><td colspan="6"><div class="empty"><b>กำลังโหลด…</b></div></td></tr>
                    <tr v-else-if="!filtered.length"><td colspan="6"><div class="empty"><b>{{ logs.length ? 'ไม่พบรายการตามตัวกรอง' : 'ยังไม่มีบันทึกการใช้งาน' }}</b></div></td></tr>
                    <tr v-for="(l, i) in shown" :key="l.id_audit_logs || i">
                        <td class="nowrap">{{ when(l.created_at) }}</td>
                        <td><b class="block">{{ l.actor_name || 'ระบบ' }}</b><small class="muted">{{ l.actor_email || (l.ip_address ? 'IP ' + l.ip_address : '') }}</small></td>
                        <td><span class="au-type">{{ typeLabel(typeOf(l)) }}</span></td>
                        <td>{{ actionText(l) }}</td>
                        <td class="au-diff">{{ changes(l) }}</td>
                        <td :class="{ muted: !l.reason }">{{ l.reason || '–' }}</td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div class="ex-foot">
            <span aria-live="polite">{{ filtered.length ? 'แสดง ' + (start + 1) + ' – ' + (start + shown.length) + ' จาก ' + filtered.length + ' รายการ' : '' }}</span>
            <nav class="pager" aria-label="เลือกหน้า">
                <template v-if="pages > 1">
                    <button v-for="i in pages" :key="i" class="pager__btn" :class="{ 'is-current': i === current }" type="button" :aria-label="'หน้า ' + i" :aria-current="i === current ? 'page' : null" @click="page = i">{{ i }}</button>
                </template>
            </nav>
        </div>
    </section>
    <p class="qf-hint">{{ logs.length >= limit ? 'แสดง ' + limit + ' รายการล่าสุด (จำนวนสูงสุดที่ระบบส่งได้ต่อครั้ง)' : '' }}</p>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
