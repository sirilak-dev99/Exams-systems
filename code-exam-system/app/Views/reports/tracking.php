<?php
// ---------- ค่าพื้นฐาน ----------
$crumbTitle  = 'ติดตามผลการสอบ';
$pageTitle   = 'ติดตามผลการสอบ';
$pageScripts = ['/js/pages/tracking.js'];
require dirname(__DIR__) . '/includes/header.php';
?>
<div class="rh tk" id="tracking">
    <?php /* ---------- แบนเนอร์ ---------- */ ?>
    <section class="greet hub-hero" aria-labelledby="tkTitle">
        <svg class="hub-hero__deco" aria-hidden="true" width="240" height="150" viewBox="180 20 280 160"><path d="M418 34h10v12h12v10h-12v12h-10V56h-12V46h12z" fill="#C9DBF0"/><path d="M120 40h7v9h9v7h-9v9h-7v-9h-9v-7h9z" fill="#FFF2B2"/></svg>
        <span class="dash-hero__icon" aria-hidden="true"><svg width="64" height="64" viewBox="0 0 24 24"><rect x="3" y="12" width="4" height="9" rx="1" fill="currentColor"/><rect x="10" y="6" width="4" height="15" rx="1" fill="currentColor"/><rect x="17" y="9" width="4" height="12" rx="1" fill="currentColor"/></svg></span>
        <div class="greet__text">
            <h1 id="tkTitle">ติดตามผลการสอบ</h1>
            <p>ภาพรวมการสอบของทุกรายวิชา ไม่แสดงรายชื่อหรือคะแนนของนิสิต</p>
        </div>
        <div class="hub-hero__actions">
            <button class="btn btn--secondary" type="button" id="tkReload" disabled>โหลดข้อมูลใหม่</button>
        </div>
    </section>

    <div class="alert alert--danger" id="tkError" role="alert" hidden><b></b></div>

    <?php /* ---------- สรุป ---------- */ ?>
    <section class="card qb-stats" aria-label="สรุปชุดสอบ">
        <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('file', 24) ?></span><span><small>ชุดสอบทั้งหมด</small><b id="tkAll">—</b><small class="tk-sub" id="tkAllSub"></small></span></div>
        <div class="qb-stat qb-stat--ok"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('clip', 24) ?></span><span><small>อยู่ในช่วงเปิดสอบ</small><b id="tkOpen">—</b><small class="tk-sub">ชุดสอบ</small></span></div>
        <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('users', 24) ?></span><span><small>กำลังทำข้อสอบ</small><b id="tkActive">—</b><small class="tk-sub">คน</small></span></div>
        <div class="qb-stat"><span class="qb-stat__icon" aria-hidden="true"><?= ui_icon('check', 24) ?></span><span><small>ปิดสอบแล้ว</small><b id="tkClosed">—</b><small class="tk-sub">ชุดสอบ</small></span></div>
    </section>

    <?php /* ---------- ชุดสอบที่เปิดอยู่ ---------- */ ?>
    <section class="card card--flush" aria-labelledby="tkListTitle">
        <div class="card__head ex-head">
            <h2 id="tkListTitle"><?= ui_icon('clip', 24) ?> ชุดสอบที่อยู่ในช่วงเปิดสอบ</h2>
            <span class="muted" id="tkAsOf" aria-live="polite"></span>
        </div>
        <div class="table-wrap">
            <table class="table qb-table">
                <thead><tr><th scope="col">ชุดสอบ</th><th scope="col">ปิดสอบ</th><th scope="col" class="center">ผู้มีสิทธิ์</th><th scope="col" class="center">กำลังทำ</th><th scope="col">ส่งแล้ว</th></tr></thead>
                <tbody id="tkRows"><tr><td colspan="5"><div class="empty"><b>กำลังโหลด…</b></div></td></tr></tbody>
            </table>
        </div>
    </section>

    <?php /* ---------- ผลคะแนน ---------- */ ?>
    <section class="ed-panel" aria-labelledby="tkScoreTitle">
        <div class="rh-panel-head"><h2 class="tk-title" id="tkScoreTitle"><?= ui_icon('chart', 22) ?> สรุปผลคะแนน</h2></div>
        <div class="empty sr-note sr-note--wait">
            <b>รอข้อมูลจากระบบ</b>
            <span>คะแนนเฉลี่ย จำนวนผ่าน/ไม่ผ่านเกณฑ์ และสรุปแยกตามชั้นปี จะแสดงเมื่อระบบส่งตัวเลขสรุปมาให้</span>
        </div>
    </section>
</div>
<?php require dirname(__DIR__) . '/includes/footer.php'; ?>
